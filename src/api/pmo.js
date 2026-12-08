// Configuración PMO: catálogos (plataformas, áreas, tipos de inversión, categorías de riesgo), criterios de priorización con su peso
// y la metodología (entregables por fase que se copian a cada proyecto nuevo).
//   CRUD /api/pmo/catalogos (?f_tipo=)  ·  ver: todo el equipo; cambiar: propietario o admin
import { json } from '../lib/http.js';
import { crud, all } from '../lib/crud.js';
import { HttpError } from '../lib/http.js';
import { FASES, asegurarCatalogo } from '../lib/pmo.js';

const MOD = 'pmo';
export const TIPOS = ['plataforma', 'area', 'tipo_inversion', 'categoria_riesgo', 'criterio', 'plantilla'];
const validar = (c, row) => {
  if (row.peso != null && (row.peso < 0 || row.peso > 100)) throw new HttpError(400, 'El peso va de 0 a 100');
  if (row.fase && !FASES.includes(row.fase)) throw new HttpError(400, 'Fase no válida');
  if (row.color && !/^#[0-9a-f]{6}$/i.test(row.color)) throw new HttpError(400, 'Color no válido (#rrggbb)');
};

export const ENTITIES = {
  catalogos: { table: 'pm_catalogos', label: 'el elemento del catálogo', title: 'nombre', search: ['nombre', 'detalle'], order: 'tipo, orden, nombre', crear: 'manager', leer: 'tenant',
    fields: { tipo: TIPOS, nombre: 'text!', detalle: 'long', color: 'text', peso: 'num', fase: 'text', orden: 'int', activo: 'bool+', objetivo_id: 'int' },
    beforeCreate: (c, row, body) => { if (!body.tipo) throw new HttpError(400, 'Falta el tipo'); validar(c, row); },
    beforeUpdate: validar,
    beforeDelete: async (c, b) => {
      const col = { plataforma: 'plataforma_id', area: 'area_id', tipo_inversion: 'tipo_inversion_id' }[b.tipo];
      if (col) await c.env.DB.prepare(`UPDATE pm_proyectos SET ${col} = NULL WHERE business_id = ? AND ${col} = ?`).bind(c.businessId, b.id).run();
    } },
};

export function routes(r) {
  // Los catálogos se leen desde todos los módulos (selectores): la lectura no exige el módulo de configuración
  r.get('/api/pmo/todo', 'tenant', async (c) => {
    await asegurarCatalogo(c.env, c.businessId);
    const [cat, ports, objs, ofi] = await Promise.all([
      all(c.env, 'SELECT id, tipo, nombre, detalle, color, peso, fase, orden, activo, objetivo_id FROM pm_catalogos WHERE business_id = ? ORDER BY tipo, orden, nombre', c.businessId),
      all(c.env, 'SELECT id, tipo, nombre, padre_id FROM pm_portafolios WHERE business_id = ? ORDER BY nombre', c.businessId),
      all(c.env, "SELECT id, nombre FROM pm_objetivos WHERE business_id = ? AND estado <> 'descartado' ORDER BY nombre", c.businessId),
      c.env.DB.prepare('SELECT docs_modo, docs_proveedor, docs_raiz FROM pm_oficina WHERE business_id = ?').bind(c.businessId).first(),
    ]);
    const por = Object.fromEntries(TIPOS.map((t) => [t, cat.filter((x) => x.tipo === t)]));
    return json({ ...por, portafolios: ports.filter((x) => x.tipo === 'portafolio'), programas: ports.filter((x) => x.tipo === 'programa'), objetivos: objs,
      docs: { modo: ['externo', 'ambos'].includes(ofi?.docs_modo) ? ofi.docs_modo : 'app', proveedor: ofi?.docs_proveedor || null, raiz: ofi?.docs_raiz || null } });
  });
  crud(r, { base: '/api/pmo', modulo: MOD, entities: ENTITIES });
}
