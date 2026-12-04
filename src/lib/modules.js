import appManifest from '../../modulos.app.json' with { type: 'json' };
import { HttpError } from '../http.js';
import { todayColombia } from '../db.js';

export const APP = {
  id: appManifest.app,
  nombre: appManifest.nombre,
  tema: appManifest.tema || 'azul',
};
export const CENTRALES = appManifest.centrales || [];
export const BASE_CENTRALES = CENTRALES.filter((id) => ['ai', 'dashboard', 'marca'].includes(id));

const OWN = (appManifest.modulos || []).map((module) => ({ ...module, tipo: 'propio' }));
const RANK = { staff: 1, admin: 2, owner: 3 };
const byOrder = (a, b) => (a.menu?.orden ?? 99) - (b.menu?.orden ?? 99);

let centralModules;
let centralModulesAt = 0;

async function getCentralModules(env) {
  if (!CENTRALES.length) return [];
  if (centralModules && Date.now() - centralModulesAt < 300000) return centralModules;
  try {
    if (!env.MODULOS) throw new Error('Falta el service binding MODULOS');
    const catalog = await env.MODULOS.catalog();
    centralModules = CENTRALES.map((id) => catalog.find((module) => module.id === id))
      .filter(Boolean)
      .map((module) => ({ ...module, tipo: 'compartido', central: true }));
    centralModulesAt = Date.now();
  } catch (error) {
    console.error('No se pudo cargar el catálogo de Diwilo Modulos:', error.message);
    if (!centralModules) {
      centralModules = CENTRALES.map((id) => ({
        id,
        nombre: id.charAt(0).toUpperCase() + id.slice(1),
        tipo: 'compartido',
        central: true,
        permisos: { ver: ['ai', 'dashboard', 'marca'].includes(id) ? 'staff' : 'admin' },
        menu: { ruta: `/staff/${id}.html`, orden: 90 },
      }));
    }
  }
  return centralModules;
}

export async function allModules(env) {
  return [...OWN, ...(await getCentralModules(env))].sort(byOrder);
}

export async function activeModuleIds(env, businessId) {
  const [modules, rows, sync] = await Promise.all([
    allModules(env),
    env.DB.prepare('SELECT modulo, activo, desde, hasta FROM business_modules WHERE business_id = ?')
      .bind(businessId).all(),
    env.DB.prepare('SELECT 1 FROM business_modules_sync WHERE business_id = ?')
      .bind(businessId).first(),
  ]);
  if (!rows.results?.length && !sync) return modules.map((module) => module.id);
  const today = todayColombia();
  const active = new Set((rows.results || [])
    .filter((row) => row.activo && (!row.desde || row.desde <= today) && (!row.hasta || row.hasta >= today))
    .map((row) => row.modulo));
  return modules.filter((module) => active.has(module.id) || BASE_CENTRALES.includes(module.id))
    .map((module) => module.id);
}

export function roleReaches(role, minimum = 'staff') {
  return (RANK[role] || 0) >= (RANK[minimum] || 1);
}

export function parseMemberModules(raw) {
  if (Array.isArray(raw)) return raw.filter((id) => typeof id === 'string');
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function visibleModules(env, businessId, role, memberModules = null) {
  const active = new Set(await activeModuleIds(env, businessId));
  const all = await allModules(env);
  return all.filter((module) => active.has(module.id)
    && roleReaches(role, module.permisos?.ver || 'staff')
    && (role !== 'staff' || BASE_CENTRALES.includes(module.id)
      || (memberModules ? memberModules.includes(module.id) : (module.permisos?.ver || 'staff') === 'staff')));
}

export async function requireModule(context, id) {
  const module = (await allModules(context.env)).find((candidate) => candidate.id === id);
  if (!module) throw new HttpError(500, `Módulo desconocido: ${id}`);
  if (!(await activeModuleIds(context.env, context.session.business_id)).includes(id)) {
    throw new HttpError(403, `El módulo ${module.nombre} no está activo para este negocio.`);
  }
  if (!roleReaches(context.session.role, module.permisos?.ver || 'staff')
    || (context.session.role === 'staff' && !BASE_CENTRALES.includes(id)
      && (context.session.modulos ? !context.session.modulos.includes(id) : (module.permisos?.ver || 'staff') !== 'staff'))) {
    throw new HttpError(403, `Tu rol no tiene acceso a ${module.nombre}.`);
  }
}
