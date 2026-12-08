// Oficina PMO: central de aprobaciones, órdenes internas (aprueban el gasto del dinero), roles PMO de las personas y tipo de PMO.
//   GET  /api/oficina/pendientes                  todo lo que espera decisión (proyectos, órdenes, cambios, entregables, documentos, cierres)
//   POST /api/oficina/decidir                     { tipo, id, decision: aprobado|rechazado|implementado, nota, aplicar }   (aprobadores)
//   POST /api/oficina/decidir-varios              { items: [{tipo,id}], decision, nota }   aprobación en bloque
//   GET  /api/oficina/historial?tipo=             bitácora de decisiones
//   CRUD /api/oficina/ordenes                     órdenes internas (las crean y editan los PM del proyecto mientras están en borrador)
//   GET  /api/oficina/ordenes/:id/historial       quién la creó, la envió, la aprobó o la cerró
//   POST /api/oficina/ordenes/:id/solicitar       borrador → pendiente (o aprobada sola si no supera el umbral)
//   POST /api/oficina/ordenes/:id/avanzar         { estado: en_ejecucion|completada (cerrada)|anulada, nota }
//   GET  /api/oficina/personas                    equipo con su rol PMO, cargo y certificaciones
//   PUT  /api/oficina/personas/:user_id           { rol, cargo, area, certificaciones }   (propietario o admin)
//   GET  /api/oficina/config · PUT /api/oficina/config   tipo y alcance de la PMO, misión, umbral de las órdenes
import { json, readJson, HttpError } from '../lib/http.js';
import { crud, all, one, today } from '../lib/crud.js';
import { audit } from '../lib/audit.js';
import { hija, historial, exigirEditar, esManager, puedeAprobar, rolPmo, anotarDecision, ROLES_PMO, APROBADORES, iniciales3 } from '../lib/pmo.js';
import { decidir, pendientes, TIPOS_APROBACION, histOrden, ordenNombre, ESTADO_OI } from '../lib/aprobar.js';

const MOD = 'oficina';
export const PROVEEDORES_DOCS = { drive: 'Google Drive', docs: 'Google Docs', onedrive: 'OneDrive', sharepoint: 'SharePoint', otro: 'Otra' };
export const TIPOS_PMO = { apoyo: 'De apoyo (supportive)', control: 'De control (controlling)', directiva: 'Directiva (directive)' };
export const ALCANCES_PMO = { empresarial: 'Empresarial (EPMO)', departamental: 'Departamental', programa: 'De programa', proyecto: 'De proyecto', centro_excelencia: 'Centro de excelencia', agil: 'Ágil (VMO / LACE)' };
export const CERTIFICACIONES = ['CAPM', 'PMP', 'PgMP', 'PfMP', 'PMI-ACP', 'PMI-RMP', 'PMI-SP', 'PMI-PBA', 'PMI-CP', 'PMI-PMOCP', 'DASM', 'DASSM', 'PRINCE2', 'Scrum Master', 'Product Owner'];
const ESTADOS_ORDEN = ['borrador', 'pendiente', 'aprobada', 'rechazada', 'en_ejecucion', 'completada', 'anulada'];
const quien = (c) => c.session?.name || c.session?.email || (c.origin === 'mcp' ? 'IA' : null);

async function config(env, businessId) {
  return (await one(env, 'SELECT tipo, alcance, mision, responsable, umbral_orden, docs_modo, docs_proveedor, docs_raiz FROM pm_oficina WHERE business_id = ?', businessId))
    || { tipo: 'control', alcance: 'empresarial', mision: null, responsable: null, umbral_orden: null, docs_modo: 'app', docs_proveedor: null, docs_raiz: null };
}
async function siguienteNumero(c) {
  const r = await one(c.env, "SELECT MAX(CAST(SUBSTR(numero, 4) AS INTEGER)) n FROM pm_ordenes WHERE business_id = ? AND numero LIKE 'OE-%'", c.businessId);
  return `OE-${String((r?.n || 0) + 1).padStart(4, '0')}`;
}
const validarOrden = (c, row) => {
  if (row.presupuesto != null && row.presupuesto < 0) throw new HttpError(400, 'El presupuesto no puede ser negativo');
  if (row.fecha_inicio && row.fecha_fin && row.fecha_fin < row.fecha_inicio) throw new HttpError(400, 'La fecha de fin es anterior a la de inicio');
};

export const ENTITIES = {
  ordenes: hija({ table: 'pm_ordenes', label: 'la orden interna', title: 'titulo', icono: 'bi-clipboard2-check', search: ['numero', 'orden', 'titulo', 'centro_costo', 'responsable', 'alcance'],
    order: "CASE estado WHEN 'pendiente' THEN 0 WHEN 'aprobada' THEN 1 WHEN 'en_ejecucion' THEN 2 WHEN 'borrador' THEN 3 ELSE 4 END, id DESC",
    fields: { proyecto_id: 'int!', titulo: 'text', orden: 'text', tipo_orden: ['Gasto', 'Activo'], inversion: ['capex', 'gcapex', 'opex'], centro_costo: 'text', activo_fijo: 'text', tipo_activo: 'text', activo_productivo: 'bool', alcance: 'long', entregables: 'long', responsable: 'text', fecha_inicio: 'date', fecha_fin: 'date', presupuesto: 'money',
      prioridad: ['baja', 'media', 'alta', 'urgente'], numero: 'text', estado: ESTADOS_ORDEN },
    async beforeCreate(c, row, body) {
      validarOrden(c, row); if (!body.prioridad) row.prioridad = 'media'; row.numero = await siguienteNumero(c); row.estado = 'borrador';
      row.titulo ||= [row.tipo_orden === 'Activo' ? 'Activo' : 'Gasto', row.inversion?.toUpperCase(), row.centro_costo].filter(Boolean).join(' · ');
    },
    async afterCreate(c, id, row) { await histOrden(c, { ...row, id }, 'Creó la orden en Borrador'); },
    // Mientras está en borrador se edita libremente; el estado solo cambia con solicitar, decidir y avanzar (queda quién y cuándo)
    beforeUpdate(c, row, before) {
      if ('estado' in row && row.estado !== before.estado) throw new HttpError(400, 'Usa «Solicitar aprobación», la Central de aprobaciones o «Avanzar» para cambiar el estado');
      if ('numero' in row && row.numero !== before.numero) throw new HttpError(400, 'El número de la orden no se cambia');
      if (!['borrador', 'rechazada'].includes(before.estado) && Object.keys(row).some((k) => ['alcance', 'presupuesto', 'fecha_inicio', 'fecha_fin', 'titulo', 'entregables', 'proyecto_id', 'orden', 'tipo_orden', 'inversion', 'centro_costo', 'activo_fijo', 'tipo_activo'].includes(k) && row[k] !== before[k]))
        throw new HttpError(400, 'La orden ya se envió a aprobación: sus datos y su presupuesto no se cambian. Anúlala y crea otra.');
      validarOrden(c, { ...before, ...row });
    },
    beforeDelete(c, before) { if (!['borrador', 'rechazada', 'anulada'].includes(before.estado)) throw new HttpError(400, 'Solo se borra una orden en borrador, rechazada o anulada'); } }),
};

export function routes(r) {
  crud(r, { base: '/api/oficina', modulo: MOD, entities: ENTITIES });

  // ---------- central de aprobaciones ----------
  r.get('/api/oficina/pendientes', `tenant:${MOD}`, async (c) => {
    const items = await pendientes(c);
    const por = Object.fromEntries(TIPOS_APROBACION.map((t) => [t, items.filter((x) => x.tipo === t).length]));
    return json({ items, por_tipo: por, puede_aprobar: await puedeAprobar(c), rol: esManager(c) ? c.role : await rolPmo(c) });
  });
  // Documento en revisión para leerlo desde la Central de aprobaciones
  r.get('/api/oficina/documento/:id', `tenant:${MOD}`, async (c) => {
    const d = await one(c.env, 'SELECT id, titulo, carpeta, autor, bloques, proyecto_id FROM pm_documentos WHERE id = ? AND business_id = ?', Number(c.params.id) || 0, c.businessId);
    if (!d) throw new HttpError(404, 'Documento no encontrado');
    let bloques = []; try { bloques = JSON.parse(d.bloques || '[]'); } catch { /* vacío */ }
    return json({ ...d, bloques });
  });
  r.post('/api/oficina/decidir', `tenant:${MOD}`, async (c) => {
    const b = await readJson(c.req);
    return json(await decidir(c, b.tipo, b.id, b));
  });
  r.post('/api/oficina/decidir-varios', `tenant:${MOD}`, async (c) => {
    const b = await readJson(c.req);
    if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50) throw new HttpError(400, 'Elige entre 1 y 50 elementos');
    const res = [];
    for (const it of b.items) {
      try { await decidir(c, it.tipo, it.id, { decision: b.decision, nota: b.nota, aplicar: b.aplicar }); res.push({ ...it, ok: true }); }
      catch (e) { if (e.status === 403) throw e; res.push({ ...it, ok: false, error: e.message }); }
    }
    return json({ hechos: res.filter((x) => x.ok).length, resultados: res });
  });
  r.get('/api/oficina/historial', `tenant:${MOD}`, async (c) => {
    const tipo = c.url.searchParams.get('tipo');
    const filas = await all(c.env, `SELECT a.*, p.codigo FROM pm_aprobaciones a LEFT JOIN pm_proyectos p ON p.id = a.proyecto_id AND p.business_id = a.business_id
      WHERE a.business_id = ?${TIPOS_APROBACION.includes(tipo) ? ' AND a.tipo = ?' : ''} ORDER BY a.ts DESC LIMIT 300`, c.businessId, ...(TIPOS_APROBACION.includes(tipo) ? [tipo] : []));
    return json({ rows: filas });
  });

  // ---------- órdenes internas ----------
  const orden = async (c) => {
    const o = await one(c.env, 'SELECT * FROM pm_ordenes WHERE id = ? AND business_id = ?', Number(c.params.id) || 0, c.businessId);
    if (!o) throw new HttpError(404, 'Orden no encontrada');
    return o;
  };
  r.post('/api/oficina/ordenes/:id/solicitar', `tenant:${MOD}`, async (c) => {
    const o = await orden(c);
    await exigirEditar(c, o.proyecto_id);
    if (!['borrador', 'rechazada'].includes(o.estado)) throw new HttpError(400, 'Esta orden ya se envió a aprobación');
    if (!(o.presupuesto > 0) || !o.centro_costo) throw new HttpError(400, 'Antes de enviarla a aprobación completa el centro de costo y el presupuesto');
    const cfg = await config(c.env, c.businessId);
    // Por debajo del umbral de la PMO la orden queda aprobada sola (si hay umbral)
    const auto = cfg.umbral_orden != null && (o.presupuesto || 0) <= cfg.umbral_orden;
    await c.env.DB.prepare('UPDATE pm_ordenes SET estado = ?, solicitado_por = ?, solicitado_en = ?, decision_por = ?, decision_en = ?, decision_nota = ?, updated_at = ? WHERE id = ? AND business_id = ?')
      .bind(auto ? 'aprobada' : 'pendiente', quien(c), today(), auto ? 'Regla de la PMO' : null, auto ? today() : null, auto ? `Aprobada sola: no supera el umbral de ${cfg.umbral_orden}` : null, Date.now(), o.id, c.businessId).run();
    await histOrden(c, o, `Cambia de ${ESTADO_OI[o.estado]} a ${auto ? 'Aprobada' : 'Pendiente'}`, auto ? `Aprobada sola: no supera el umbral de la PMO` : 'Se inicia proceso de aprobación');
    await historial(c, o.proyecto_id, auto ? `${ordenNombre(o)} aprobada por regla (bajo el umbral)` : `Envió a aprobación la ${ordenNombre(o)}`, 'bi-send');
    if (auto) await anotarDecision(c, { tipo: 'orden', ref_id: o.id, proyecto_id: o.proyecto_id, titulo: `${ordenNombre(o)} · ${o.titulo}`, decision: 'aprobado', nota: 'Bajo el umbral de la PMO' });
    return json({ ok: true, estado: auto ? 'aprobada' : 'pendiente' });
  });
  r.post('/api/oficina/ordenes/:id/avanzar', `tenant:${MOD}`, async (c) => {
    const o = await orden(c);
    await exigirEditar(c, o.proyecto_id);
    const b = await readJson(c.req);
    const paso = { en_ejecucion: ['aprobada'], completada: ['en_ejecucion', 'aprobada'], anulada: ['borrador', 'pendiente', 'aprobada', 'rechazada', 'en_ejecucion'] }[b.estado];
    if (!paso) throw new HttpError(400, 'Estado no válido');
    if (!paso.includes(o.estado)) throw new HttpError(400, b.estado === 'en_ejecucion' ? 'Solo se ejecuta una orden aprobada' : `Una orden ${ESTADO_OI[o.estado].toLowerCase()} no puede pasar a ${ESTADO_OI[b.estado].toLowerCase()}`);
    const nota = String(b.nota || '').trim().slice(0, 2000) || null;
    if (b.estado === 'anulada' && !nota) throw new HttpError(400, 'Explica por qué se anula');
    await c.env.DB.prepare('UPDATE pm_ordenes SET estado = ?, cierre_nota = COALESCE(?, cierre_nota), updated_at = ? WHERE id = ? AND business_id = ?').bind(b.estado, nota, Date.now(), o.id, c.businessId).run();
    await histOrden(c, o, `Cambia de ${ESTADO_OI[o.estado]} a ${ESTADO_OI[b.estado]}`, nota);
    await historial(c, o.proyecto_id, `${ordenNombre(o)}: ${ESTADO_OI[b.estado].toLowerCase()}${nota ? ` — ${nota}` : ''}`, 'bi-clipboard2-check');
    return json({ ok: true });
  });

  r.get('/api/oficina/ordenes/:id/historial', `tenant:${MOD}`, async (c) => {
    const o = await orden(c);
    return json({ rows: await all(c.env, 'SELECT ts, autor, accion, comentario FROM pm_ordenes_hist WHERE business_id = ? AND orden_id = ? ORDER BY ts DESC', c.businessId, o.id) });
  });

  // ---------- personas y roles PMO ----------
  r.get('/api/oficina/personas', `tenant:${MOD}`, async (c) => {
    const filas = await all(c.env, `SELECT u.id, u.name, u.email, m.role, x.rol, x.cargo, x.area, x.certificaciones, x.iniciales,
        (SELECT COUNT(*) FROM pm_proyecto_pms k JOIN pm_proyectos p ON p.id = k.proyecto_id AND p.business_id = k.business_id WHERE k.business_id = m.business_id AND k.user_id = u.id AND p.estado NOT IN ('cerrado','cancelado')) AS proyectos
      FROM memberships m JOIN users u ON u.id = m.user_id LEFT JOIN pm_miembros x ON x.business_id = m.business_id AND x.user_id = m.user_id
      WHERE m.business_id = ? ORDER BY u.name, u.email`, c.businessId);
    return json({ personas: filas.map((p) => ({ ...p, iniciales: p.iniciales || iniciales3(p.name || p.email), iniciales_definidas: !!p.iniciales, rol: p.rol || (p.role === 'owner' ? 'director_pmo' : p.proyectos ? 'pm' : 'miembro_equipo'), rol_definido: !!p.rol,
      certificaciones: (() => { try { return JSON.parse(p.certificaciones || '[]'); } catch { return []; } })(), aprobador: ['owner', 'admin'].includes(p.role) || APROBADORES.includes(p.rol) })),
    roles: ROLES_PMO, aprobadores: APROBADORES, certificaciones: CERTIFICACIONES, puede_editar: esManager(c) && !c.readOnly });
  });
  r.put('/api/oficina/personas/:user_id', `manager:${MOD}`, async (c) => {
    const uid = c.params.user_id;
    const m = await one(c.env, 'SELECT u.name, u.email FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.business_id = ? AND m.user_id = ?', c.businessId, uid);
    if (!m) throw new HttpError(404, 'Esa persona no está en el equipo');
    const b = await readJson(c.req);
    if (!ROLES_PMO[b.rol]) throw new HttpError(400, 'Rol PMO no válido');
    // Iniciales: 3 letras, únicas en el negocio
    let ini = null;
    if (b.iniciales != null && String(b.iniciales).trim()) {
      ini = String(b.iniciales).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (ini.length !== 3) throw new HttpError(400, 'Las iniciales son 3 letras');
      const otro = await one(c.env, 'SELECT user_id FROM pm_miembros WHERE business_id = ? AND iniciales = ? AND user_id <> ?', c.businessId, ini, uid);
      if (otro) throw new HttpError(409, `Las iniciales ${ini} ya son de otra persona`);
    }
    const certs = Array.isArray(b.certificaciones) ? [...new Set(b.certificaciones.map((x) => String(x).trim().slice(0, 40)).filter(Boolean))].slice(0, 20) : [];
    await c.env.DB.prepare(`INSERT INTO pm_miembros (business_id, user_id, rol, cargo, area, certificaciones, iniciales, updated_at) VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT (business_id, user_id) DO UPDATE SET rol = excluded.rol, cargo = excluded.cargo, area = excluded.area, certificaciones = excluded.certificaciones, iniciales = excluded.iniciales, updated_at = excluded.updated_at`)
      .bind(c.businessId, uid, b.rol, String(b.cargo || '').trim().slice(0, 120) || null, String(b.area || '').trim().slice(0, 120) || null, JSON.stringify(certs), ini, Date.now()).run();
    await audit(c, `Asignó el rol PMO «${ROLES_PMO[b.rol]}» a ${m.name || m.email}`, { modulo: MOD });
    return json({ ok: true });
  });

  // ---------- tipo de PMO ----------
  r.get('/api/oficina/config', `tenant:${MOD}`, async (c) => json({ ...(await config(c.env, c.businessId)), proveedores: PROVEEDORES_DOCS, tipos: TIPOS_PMO, alcances: ALCANCES_PMO }));
  r.put('/api/oficina/config', `manager:${MOD}`, async (c) => {
    // Se guarda por partes (Tipo de PMO y Documentación): lo que no llega se conserva
    const b = { ...(await config(c.env, c.businessId)), ...(await readJson(c.req)) };
    if (!TIPOS_PMO[b.tipo] || !ALCANCES_PMO[b.alcance]) throw new HttpError(400, 'Tipo o alcance de PMO no válido');
    const umbral = b.umbral_orden === '' || b.umbral_orden == null ? null : Math.round(Number(b.umbral_orden));
    if (umbral != null && !(umbral >= 0)) throw new HttpError(400, 'El umbral es un monto mayor o igual a cero');
    const modo = ['externo', 'ambos'].includes(b.docs_modo) ? b.docs_modo : 'app';
    const prov = modo !== 'app' ? (PROVEEDORES_DOCS[b.docs_proveedor] ? b.docs_proveedor : 'otro') : null;
    const raiz = modo !== 'app' ? String(b.docs_raiz || '').trim() || null : null;
    if (raiz && (!/^https:\/\//i.test(raiz) || raiz.length > 500)) throw new HttpError(400, 'El enlace de la carpeta debe empezar por https://');
    await c.env.DB.prepare(`INSERT INTO pm_oficina (business_id, tipo, alcance, mision, responsable, umbral_orden, docs_modo, docs_proveedor, docs_raiz, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT (business_id) DO UPDATE SET tipo = excluded.tipo, alcance = excluded.alcance, mision = excluded.mision, responsable = excluded.responsable, umbral_orden = excluded.umbral_orden, docs_modo = excluded.docs_modo, docs_proveedor = excluded.docs_proveedor, docs_raiz = excluded.docs_raiz, updated_at = excluded.updated_at`)
      .bind(c.businessId, b.tipo, b.alcance, String(b.mision || '').trim().slice(0, 3000) || null, String(b.responsable || '').trim().slice(0, 120) || null, umbral, modo, prov, raiz, Date.now()).run();
    await audit(c, `Definió la PMO como ${TIPOS_PMO[b.tipo]} · ${ALCANCES_PMO[b.alcance]}`, { modulo: MOD });
    return json({ ok: true });
  });
}
