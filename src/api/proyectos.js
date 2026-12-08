// Proyectos: el portafolio y la ficha 360 de cada proyecto (todo lo de los cinco bloques en un solo lugar).
//   CRUD /api/proyectos/proyectos            (crear: cualquiera del equipo, queda como PM; editar: sus PM, propietario o admin; borrar: propietario o admin)
//   GET  /api/proyectos/lista                 selector de proyectos para todas las páginas (con «editable»)
//   GET  /api/proyectos/personas              personas del negocio (para elegir PM y responsables)
//   GET  /api/proyectos/tablero               dashboard general de la PMO (KPIs, estados, salud, presupuesto, alertas, sugerencias)
//   GET  /api/proyectos/:id/ficha             ficha 360
//   PUT  /api/proyectos/:id/pms               PM del proyecto { user_ids: [...] }
//   GET  /api/proyectos/csv                   portafolio en CSV
import { json, readJson, HttpError } from '../lib/http.js';
import { crud, all, one, today } from '../lib/crud.js';
import { audit } from '../lib/audit.js';
import { ESTADOS, FASES, ACTIVOS, ETAPAS, DISTRIBUCION, ESTADOS_FLUJO, estadoFlujo, parse, esManager, puedeEditar, exigirEditar, editables, historial, indicadores, alertas, prioridad, asegurarCatalogo, exigirAprobar, anotarDecision, puedeAprobar, iniciales3, INICIALES_SQL } from '../lib/pmo.js';
import { ruta, definirAplica, solicitarPuerta } from '../lib/ruta.js';

const MOD = 'proyectos';
const CODIGO = /^[A-Z0-9][A-Z0-9._-]{0,29}$/;

async function validar(c, row, before = {}) {
  if (row.distribucion && !DISTRIBUCION.includes(row.distribucion)) throw new HttpError(400, 'Distribución estratégica no válida');
  if ('codigo' in row) {
    row.codigo = String(row.codigo || '').trim().toUpperCase().replace(/\s+/g, '-');
    if (!CODIGO.test(row.codigo)) throw new HttpError(400, 'El código usa letras, números, guion o punto (máx. 30)');
    const otro = await one(c.env, 'SELECT id FROM pm_proyectos WHERE business_id = ? AND codigo = ? AND id <> ?', c.businessId, row.codigo, before.id || 0);
    if (otro) throw new HttpError(409, `Ya existe un proyecto con el código ${row.codigo}`);
  }
  const ini = row.fecha_inicio ?? before.fecha_inicio, fin = row.fecha_fin ?? before.fecha_fin;
  if (ini && fin && fin < ini) throw new HttpError(400, 'La fecha de fin no puede ser antes del inicio');
  for (const k of ['peso_tiempo', 'peso_costo', 'peso_metodo']) if (k in row && row[k] != null && (row[k] < 0 || row[k] > 100)) throw new HttpError(400, 'Los pesos van de 0 a 100');
  for (const k of ['cierre_cumplimiento', 'cierre_satisfaccion']) if (k in row && row[k] != null && (row[k] < 0 || row[k] > 100)) throw new HttpError(400, 'Los porcentajes van de 0 a 100');
  if ('puntajes' in row && row.puntajes != null) {
    const p = parse(row.puntajes, null);
    if (!p || typeof p !== 'object' || Array.isArray(p)) throw new HttpError(400, 'Puntajes no válidos');
    const limpio = {};
    for (const [k, v] of Object.entries(p)) { const n = Number(v); if (!(n >= 0 && n <= 5)) throw new HttpError(400, 'Cada puntaje va de 0 a 5'); limpio[Number(k)] = n; }
    row.puntajes = JSON.stringify(limpio);
    const crit = await all(c.env, "SELECT id, peso, activo FROM pm_catalogos WHERE business_id = ? AND tipo = 'criterio'", c.businessId);
    row.prioridad = prioridad(crit, limpio);
  }
}

async function miembros(c) {
  return all(c.env, `SELECT u.id, COALESCE(NULLIF(u.name, ''), u.email) AS nombre, u.email, m.role FROM memberships m JOIN users u ON u.id = m.user_id
    WHERE m.business_id = ? ORDER BY nombre`, c.businessId);
}

async function ponerPMs(c, proyectoId, ids) {
  const validos = new Set((await miembros(c)).map((m) => m.id));
  const lista = [...new Set((Array.isArray(ids) ? ids : []).map(String))].slice(0, 20);
  for (const id of lista) if (!validos.has(id)) throw new HttpError(400, 'Uno de los PM no pertenece a este negocio');
  const t = Date.now();
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM pm_proyecto_pms WHERE business_id = ? AND proyecto_id = ?').bind(c.businessId, proyectoId),
    ...lista.map((u) => c.env.DB.prepare('INSERT INTO pm_proyecto_pms (business_id, proyecto_id, user_id, agregado_por, created_at) VALUES (?, ?, ?, ?, ?)').bind(c.businessId, proyectoId, u, c.session.user_id, t)),
  ]);
  return lista;
}

async function pmsDe(c) {
  const rows = await all(c.env, `SELECT p.proyecto_id, u.id, COALESCE(NULLIF(u.name, ''), u.email) AS nombre, ${INICIALES_SQL} AS ini FROM pm_proyecto_pms p JOIN users u ON u.id = p.user_id WHERE p.business_id = ?`, c.businessId, c.businessId);
  const m = new Map();
  for (const r of rows) { if (!m.has(r.proyecto_id)) m.set(r.proyecto_id, []); m.get(r.proyecto_id).push({ id: r.id, nombre: r.nombre, iniciales: r.ini || iniciales3(r.nombre) }); }
  return m;
}

export const ENTITIES = {
  proyectos: {
    table: 'pm_proyectos', label: 'el proyecto', title: 'nombre', search: ['codigo', 'nombre', 'sponsor', 'cliente'], order: 'CASE estado WHEN \'cerrado\' THEN 2 WHEN \'cancelado\' THEN 3 ELSE 1 END, prioridad DESC, codigo',
    crear: 'tenant', borrar: 'manager',
    refs: { portafolio_id: 'pm_portafolios', programa_id: 'pm_portafolios', objetivo_id: 'pm_objetivos', plataforma_id: 'pm_catalogos', area_id: 'pm_catalogos', tipo_inversion_id: 'pm_catalogos' },
    fields: {
      codigo: 'text!', nombre: 'text!', estado: ESTADOS, fase: FASES,
      portafolio_id: 'int', programa_id: 'int', objetivo_id: 'int', plataforma_id: 'int', area_id: 'int', tipo_inversion_id: 'int',
      sponsor: 'text', cliente: 'text', descripcion: 'long', objetivo_general: 'long', objetivos_especificos: 'long',
      alcance: 'long', incluye: 'long', excluye: 'long', supuestos: 'long', restricciones: 'long', criterios_exito: 'long',
      fecha_inicio: 'date', fecha_fin: 'date', presupuesto: 'money', puntajes: 'doc',
      peso_tiempo: 'int', peso_costo: 'int', peso_metodo: 'int',
      cierre_fecha: 'date', cierre_resultado: 'long', cierre_cumplimiento: 'int', cierre_satisfaccion: 'int', cierre_aceptado_por: 'text',
      etapa: ETAPAS, distribucion: 'text', enlace_doc: 'url',
    },
    // Sin código: se asigna solo (PRY-0001, PRY-0002…)
    prepareBody: (b) => (b && !String(b.codigo || '').trim() ? { ...b, codigo: 'AUTO' } : b),
    async beforeCreate(c, row) {
      if (row.codigo === 'AUTO') {
        const r = await one(c.env, "SELECT MAX(CAST(SUBSTR(codigo, 5) AS INTEGER)) n FROM pm_proyectos WHERE business_id = ? AND codigo LIKE 'PRY-%'", c.businessId);
        row.codigo = `PRY-${String((r?.n || 0) + 1).padStart(4, '0')}`;
      }
      await validar(c, row); row.creado_por = c.session.user_id;
    },
    async afterCreate(c, id, row, body) {
      // PM: los que se eligieron; si no, quien lo crea
      const pms = Array.isArray(c._body?.pms) && c._body.pms.length ? c._body.pms : [c.session.user_id];
      await ponerPMs(c, id, esManager(c) ? pms : [...new Set([c.session.user_id, ...pms])]);
      // La metodología del negocio se copia como entregables del proyecto
      const plant = await all(c.env, "SELECT nombre, fase, detalle FROM pm_catalogos WHERE business_id = ? AND tipo = 'plantilla' AND activo = 1 ORDER BY orden", c.businessId);
      if (plant.length) {
        const t = Date.now();
        await c.env.DB.batch(plant.map((x) => c.env.DB.prepare('INSERT INTO pm_entregables (business_id, proyecto_id, fase, nombre, descripcion, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(c.businessId, id, FASES.includes(x.fase) ? x.fase : 'inicio', x.nombre, x.detalle, t, t)));
      }
      await historial(c, id, `Creó el proyecto ${row.codigo}`, 'bi-flag');
    },
    async beforeUpdate(c, row, before) {
      await exigirEditar(c, before.id);
      // Aprobar o cancelar un proyecto es de la dirección de la PMO (propietario, administrador o rol aprobador)
      if (row.estado && row.estado !== before.estado && ['aprobado', 'cancelado'].includes(row.estado)) await exigirAprobar(c, 'o cancelar proyectos');
      await validar(c, row, before);
    },
    async afterUpdate(c, id, row, before) {
      if (row.estado && row.estado !== before.estado) {
        await historial(c, id, `Cambió el estado a ${row.estado.replace(/_/g, ' ')}`, 'bi-signpost');
        if (before.estado === 'propuesta' && ['aprobado', 'cancelado'].includes(row.estado)) await anotarDecision(c, { tipo: 'proyecto', ref_id: id, proyecto_id: id, titulo: `${before.codigo} · ${before.nombre}`, decision: row.estado === 'aprobado' ? 'aprobado' : 'rechazado' });
      }
      else if (row.fase && row.fase !== before.fase) await historial(c, id, `Pasó a la fase de ${row.fase}`, 'bi-signpost-split');
      else await historial(c, id, 'Actualizó la ficha del proyecto', 'bi-pencil');
    },
    async beforeDelete(c, before) {
      const hijos = ['pm_puertas', 'pm_reuniones', 'pm_tareas', 'pm_costos', 'pm_recursos', 'pm_entregables', 'pm_riesgos', 'pm_cambios', 'pm_auditorias', 'pm_lecciones', 'pm_beneficios', 'pm_evaluaciones', 'pm_historial', 'pm_proyecto_pms', 'pm_ordenes', 'pm_documentos', 'pm_metodo', 'pm_solicitudes_oi', 'pm_ordenes_hist', 'pm_financiera', 'pm_oportunidad'];
      const keys = await all(c.env, 'SELECT archivo_key FROM pm_entregables WHERE business_id = ? AND proyecto_id = ? AND archivo_key IS NOT NULL', c.businessId, before.id);
      for (const m of await all(c.env, 'SELECT archivo_key FROM pm_metodo WHERE business_id = ? AND proyecto_id = ? AND archivo_key IS NOT NULL', c.businessId, before.id)) keys.push(m);
      // Archivos de los documentos del proyecto que no usa otro documento
      for (const d of await all(c.env, 'SELECT id, bloques FROM pm_documentos WHERE business_id = ? AND proyecto_id = ?', c.businessId, before.id))
        for (const b of parse(d.bloques, [])) if (b.tipo === 'archivo' && b.key?.startsWith(`${c.businessId}/docs/`) && !(await one(c.env, 'SELECT 1 FROM pm_documentos WHERE business_id = ? AND (proyecto_id IS NULL OR proyecto_id <> ?) AND bloques LIKE ?', c.businessId, before.id, `%${b.key}%`))) keys.push({ archivo_key: b.key });
      await c.env.DB.batch(hijos.map((t) => c.env.DB.prepare(`DELETE FROM ${t} WHERE business_id = ? AND proyecto_id = ?`).bind(c.businessId, before.id)));
      if (c.env.FILES) for (const k of keys) await c.env.FILES.delete(k.archivo_key).catch(() => {});
    },
    async decorate(c, rows) {
      const [ind, pms, ed] = await Promise.all([indicadores(c.env, c.businessId), pmsDe(c), editables(c)]);
      return rows.map((p) => ({ ...p, puntajes: parse(p.puntajes, {}), pms: pms.get(p.id) || [], editable: !ed || ed.has(p.id), ind: ind.get(p.id) || null }));
    },
  },
};

const csvCell = (v) => { const s = v == null ? '' : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export async function tablero(c) {
  await asegurarCatalogo(c.env, c.businessId);
  const [proys, ind, pms, cat, costosMes] = await Promise.all([
    all(c.env, 'SELECT * FROM pm_proyectos WHERE business_id = ?', c.businessId),
    indicadores(c.env, c.businessId), pmsDe(c),
    all(c.env, "SELECT id, tipo, nombre FROM pm_catalogos WHERE business_id = ? AND tipo IN ('plataforma','area','tipo_inversion')", c.businessId),
    all(c.env, 'SELECT mes, SUM(presupuesto) p, SUM(ejecutado) e FROM pm_costos WHERE business_id = ? GROUP BY mes ORDER BY mes', c.businessId),
  ]);
  const nombreCat = new Map(cat.map((x) => [x.id, x.nombre]));
  const activos = proys.filter((p) => ACTIVOS.includes(p.estado));
  const I = (p) => ind.get(p.id) || {};
  const sum = (arr, f) => arr.reduce((s, x) => s + (f(x) || 0), 0);
  const bac = sum(activos, (p) => I(p).bac), ac = sum(activos, (p) => I(p).ac), ev = sum(activos, (p) => I(p).ev), pv = sum(activos, (p) => I(p).pv);
  const conAvance = activos.filter((p) => I(p).avance_real != null);
  const avance = conAvance.length ? Math.round(sum(conAvance, (p) => I(p).avance_real * (I(p).bac || 1)) / sum(conAvance, (p) => I(p).bac || 1)) : null;
  const sem = { verde: 0, amarillo: 0, rojo: 0 };
  for (const p of activos) if (sem[I(p).semaforo] != null) sem[I(p).semaforo]++;
  const al = alertas(proys, ind);
  // Sugerencias proactivas (qué hacer hoy y por qué)
  const sug = [];
  const peor = activos.filter((p) => I(p).salud != null).sort((a, b) => I(a).salud - I(b).salud)[0];
  if (peor && I(peor).salud < 90) sug.push({ icono: 'bi-lightbulb', texto: `Revisa ${peor.codigo} (${peor.nombre}): salud ${I(peor).salud}%. ${I(peor).spi != null && I(peor).spi < 0.9 ? 'Va atrasado frente al plan; ajusta el cronograma o suma recursos.' : I(peor).cpi != null && I(peor).cpi < 0.9 ? 'Gasta más de lo que avanza; revisa los costos.' : 'Tiene entregables de la metodología sin aprobar.'}`, ruta: `/staff/proyectos.html#p=${peor.id}` });
  const sinPM = activos.filter((p) => !(pms.get(p.id) || []).length);
  if (sinPM.length) sug.push({ icono: 'bi-person-plus', texto: `${sinPM.length} proyecto(s) activo(s) sin PM asignado: ${sinPM.slice(0, 3).map((p) => p.codigo).join(', ')}.`, ruta: '/staff/proyectos.html' });
  const propuestas = proys.filter((p) => p.estado === 'propuesta').sort((a, b) => (b.prioridad || 0) - (a.prioridad || 0));
  if (propuestas.length) sug.push({ icono: 'bi-sort-down', texto: `Hay ${propuestas.length} propuesta(s) por decidir; la de mayor prioridad es ${propuestas[0].codigo}${propuestas[0].prioridad != null ? ` (${propuestas[0].prioridad} pts)` : ''}.`, ruta: '/staff/estrategia.html' });
  const sinCierre = proys.filter((p) => p.estado === 'cerrado' && !p.cierre_resultado);
  if (sinCierre.length) sug.push({ icono: 'bi-journal-check', texto: `${sinCierre.length} proyecto(s) cerrado(s) sin acta de resultados ni lecciones.`, ruta: '/staff/cierre.html' });
  const porEstado = ESTADOS.map((e) => ({ estado: e, n: proys.filter((p) => p.estado === e).length, presupuesto: sum(proys.filter((p) => p.estado === e), (p) => I(p).bac) }));
  const agrupar = (campo) => { const m = new Map(); for (const p of activos) { const k = nombreCat.get(p[campo]) || 'Sin definir'; m.set(k, (m.get(k) || 0) + (I(p).bac || 0)); } return [...m].map(([nombre, valor]) => ({ nombre, valor })).sort((a, b) => b.valor - a.valor); };
  // Curva S del portafolio: presupuesto vs. ejecutado acumulado por mes
  let ap = 0, ae = 0;
  const curva = costosMes.map((m) => ({ mes: m.mes, plan: (ap += m.p), real: m.mes <= today().slice(0, 7) ? (ae += m.e) : null }));
  return {
    kpis: { total: proys.length, activos: activos.length, propuestas: propuestas.length, cerrados: proys.filter((p) => p.estado === 'cerrado').length,
      presupuesto: bac, ejecutado: ac, valor_ganado: ev, valor_planeado: pv, avance, spi: pv ? Math.round((ev / pv) * 100) / 100 : null, cpi: ac ? Math.round((ev / ac) * 100) / 100 : null,
      semaforo: sem, alertas: al.length },
    por_estado: porEstado, por_plataforma: agrupar('plataforma_id'), por_tipo: agrupar('tipo_inversion_id'),
    proyectos: proys.map((p) => ({ id: p.id, codigo: p.codigo, nombre: p.nombre, estado: p.estado, fase: p.fase, prioridad: p.prioridad, fecha_fin: p.fecha_fin, pms: (pms.get(p.id) || []).map((x) => x.nombre), ...I(p) })),
    curva, alertas: al.slice(0, 30), sugerencias: sug,
  };
}

export async function ficha(c, id) {
  const p = await one(c.env, 'SELECT * FROM pm_proyectos WHERE id = ? AND business_id = ?', id, c.businessId);
  if (!p) throw new HttpError(404, 'Proyecto no encontrado');
  const q = (t, order = 'id') => all(c.env, `SELECT * FROM ${t} WHERE business_id = ? AND proyecto_id = ? ORDER BY ${order}`, c.businessId, id);
  const [ind, pms, tareas, costos, recursos, entregables, riesgos, cambios, auditorias, lecciones, beneficios, evaluaciones, hist, cat, port, objs] = await Promise.all([
    indicadores(c.env, c.businessId, id),
    all(c.env, 'SELECT u.id, COALESCE(NULLIF(u.name, \'\'), u.email) AS nombre, u.email FROM pm_proyecto_pms p JOIN users u ON u.id = p.user_id WHERE p.business_id = ? AND p.proyecto_id = ?', c.businessId, id),
    q('pm_tareas', 'orden, inicio, id'), q('pm_costos', 'mes, tipo'), q('pm_recursos', 'nombre'), q('pm_entregables', "CASE fase WHEN 'inicio' THEN 1 WHEN 'planificacion' THEN 2 WHEN 'ejecucion' THEN 3 WHEN 'control' THEN 4 ELSE 5 END, id"),
    q('pm_riesgos', 'probabilidad * impacto DESC'), q('pm_cambios', 'id DESC'), q('pm_auditorias', 'fecha DESC'), q('pm_lecciones', 'id DESC'), q('pm_beneficios', 'id'), q('pm_evaluaciones', 'id DESC'),
    all(c.env, 'SELECT ts, autor, icono, texto FROM pm_historial WHERE business_id = ? AND proyecto_id = ? ORDER BY ts DESC LIMIT 80', c.businessId, id),
    all(c.env, 'SELECT id, tipo, nombre FROM pm_catalogos WHERE business_id = ?', c.businessId),
    all(c.env, 'SELECT id, tipo, nombre FROM pm_portafolios WHERE business_id = ?', c.businessId),
    all(c.env, 'SELECT id, nombre FROM pm_objetivos WHERE business_id = ?', c.businessId),
  ]);
  const [metodo, solicitudes, ordenes, ordenesHist, financiera, oportunidad, aprobaciones] = await Promise.all([
    q('pm_metodo', 'linea, id'), q('pm_solicitudes_oi', 'id DESC'), q('pm_ordenes', 'id DESC'), q('pm_ordenes_hist', 'ts DESC'), q('pm_financiera', 'fecha DESC, id DESC'), q('pm_oportunidad', 'id DESC'),
    all(c.env, 'SELECT tipo, titulo, decision, nota, autor, rol, ts FROM pm_aprobaciones WHERE business_id = ? AND proyecto_id = ? ORDER BY ts DESC LIMIT 40', c.businessId, id),
  ]);
  const nom = (arr, x) => arr.find((r) => r.id === x)?.nombre || null;
  return {
    proyecto: { ...p, puntajes: parse(p.puntajes, {}), plataforma: nom(cat, p.plataforma_id), area: nom(cat, p.area_id), tipo_inversion: nom(cat, p.tipo_inversion_id),
      portafolio: nom(port, p.portafolio_id), programa: nom(port, p.programa_id), objetivo: nom(objs, p.objetivo_id), estado_flujo: estadoFlujo(p) },
    estados: Object.fromEntries(Object.entries(ESTADOS_FLUJO).map(([k, v]) => [k, v.label])), puede_aprobar: await puedeAprobar(c),
    metodo, solicitudes, ordenes, ordenes_hist: ordenesHist, financiera, oportunidad, aprobaciones,
    editable: await puedeEditar(c, id), ind: ind.get(id), pms,
    tareas, costos, recursos, entregables, riesgos, cambios, auditorias, lecciones, beneficios,
    evaluaciones: evaluaciones.map((e) => ({ ...e, flujos: parse(e.flujos, []) })), historial: hist,
  };
}

export function routes(r) {
  const api = crud(r, { base: '/api/proyectos', modulo: MOD, entities: ENTITIES });
  // El POST necesita ver «pms» del cuerpo (lib/crud no lo pasa a afterCreate): se guarda en c._body
  const post = r.routes.find((x) => x.method === 'POST' && x.re.test('/api/proyectos/proyectos'));
  post.handler = async (c) => { c._body = await readJson(c.req); return json(await api.create(c, 'proyectos', c._body), 201); };

  r.get('/api/proyectos/lista', 'tenant', async (c) => {
    await asegurarCatalogo(c.env, c.businessId);
    const ed = await editables(c);
    const rows = await all(c.env, "SELECT id, codigo, nombre, estado, fase, fecha_inicio, fecha_fin FROM pm_proyectos WHERE business_id = ? ORDER BY CASE WHEN estado IN ('cerrado','cancelado') THEN 1 ELSE 0 END, codigo", c.businessId);
    return json({ proyectos: rows.map((p) => ({ ...p, editable: !ed || ed.has(p.id) })), puede_crear: !c.readOnly, es_manager: esManager(c), puede_aprobar: await puedeAprobar(c) });
  });
  // Lista de proyectos como el original: fecha de creación, año, nombre, código, plataforma, PM y estado, con sus filtros
  r.get('/api/proyectos/listado', `tenant:${MOD}`, async (c) => {
    await asegurarCatalogo(c.env, c.businessId);
    const [proys, pms, cat, ed, ind] = await Promise.all([
      all(c.env, 'SELECT id, codigo, nombre, estado, etapa, fase, plataforma_id, tipo_inversion_id, distribucion, fecha_inicio, fecha_fin, presupuesto, cierre_fecha, cierre_resultado, created_at FROM pm_proyectos WHERE business_id = ? ORDER BY created_at DESC, id DESC', c.businessId),
      pmsDe(c), all(c.env, "SELECT id, tipo, nombre FROM pm_catalogos WHERE business_id = ? AND tipo IN ('plataforma','tipo_inversion')", c.businessId), editables(c), indicadores(c.env, c.businessId),
    ]);
    const nom = new Map(cat.map((x) => [x.id, x.nombre]));
    // Documentación por etapa (como en el original): documentos cargados, su calificación promedio y cuántos se exigen
    const [docs, req, les] = await Promise.all([
      all(c.env, 'SELECT proyecto_id, linea, COUNT(*) n, AVG(calificacion) prom FROM pm_metodo WHERE business_id = ? GROUP BY proyecto_id, linea', c.businessId),
      all(c.env, "SELECT fase, COUNT(*) n FROM pm_catalogos WHERE business_id = ? AND tipo = 'documento_req' AND activo = 1 GROUP BY fase", c.businessId),
      all(c.env, 'SELECT proyecto_id, COUNT(*) n FROM pm_lecciones WHERE business_id = ? GROUP BY proyecto_id', c.businessId).catch(() => []),
    ]);
    const D = new Map(); for (const d of docs) { if (!D.has(d.proyecto_id)) D.set(d.proyecto_id, {}); D.get(d.proyecto_id)[d.linea] = { n: d.n, prom: Math.round(d.prom || 0) }; }
    const L = new Map(les.map((x) => [x.proyecto_id, x.n]));
    const rows = proys.map((p) => {
      const creado = p.created_at ? new Date(p.created_at - 5 * 3600000).toISOString().slice(0, 16).replace('T', ' ') : p.fecha_inicio;
      const i = ind.get(p.id) || {};
      return { id: p.id, codigo: p.codigo, nombre: p.nombre, creado, anio: Number(String(p.fecha_inicio || creado || '').slice(0, 4)) || null,
        plataforma_id: p.plataforma_id, plataforma: nom.get(p.plataforma_id) || null, tipo_inversion: nom.get(p.tipo_inversion_id) || null, distribucion: p.distribucion,
        pms: pms.get(p.id) || [], estado_flujo: estadoFlujo(p), estado: p.estado, editable: !ed || ed.has(p.id), presupuesto: p.presupuesto,
        avance: i.avance_real ?? null, salud: i.salud ?? null, semaforo: i.semaforo ?? null,
        metodo: i.p_metodo ?? null, costo: i.p_costo ?? null, tiempo: i.p_tiempo ?? null, global: i.p_global ?? null, pesos: i.pesos || null, medible: !!i.medible,
        avance_plan: i.avance_plan ?? null, spi: i.spi ?? null, cpi: i.cpi ?? null, eac: i.eac ?? null, riesgos_abiertos: i.riesgos_abiertos || 0, riesgos_altos: i.riesgos_altos || 0,
        cambios_pendientes: i.cambios_pendientes || 0, tareas_vencidas: i.tareas_vencidas || 0, sobrecosto: !!i.sobrecosto,
        fecha_inicio: p.fecha_inicio, fecha_fin: p.fecha_fin, cierre_fecha: p.cierre_fecha, acta: !!p.cierre_resultado, lecciones: L.get(p.id) || 0, docs: D.get(p.id) || {}, bac: i.bac ?? 0, ac: i.ac ?? 0 };
    });
    const personas = new Map(); for (const r of rows) for (const x of r.pms) personas.set(x.id, x);
    return json({ rows, requeridos: Object.fromEntries(req.map((x) => [x.fase, x.n])), estados: Object.fromEntries(Object.entries(ESTADOS_FLUJO).map(([k, v]) => [k, v.label])),
      filtros: { pms: [...personas.values()].map(({ id, nombre, iniciales }) => ({ id, nombre, iniciales })).sort((a, b) => a.nombre.localeCompare(b.nombre)), plataformas: cat.filter((x) => x.tipo === 'plataforma').map((x) => ({ id: x.id, nombre: x.nombre })),
        anios: [...new Set(rows.map((r) => r.anio).filter(Boolean))].sort((a, b) => b - a) },
      puede_aprobar: await puedeAprobar(c) });
  });
  // Flujo de caja de todos los proyectos por mes y tipo de inversión (CAPEX, GCAPEX, OPEX) para Estadísticas → Costos
  r.get('/api/proyectos/flujo-caja', `tenant:${MOD}`, async (c) => {
    const rows = await all(c.env, "SELECT proyecto_id, mes, COALESCE(tipo, 'capex') tipo, SUM(presupuesto) presupuesto, SUM(ejecutado) ejecutado FROM pm_costos WHERE business_id = ? GROUP BY proyecto_id, mes, COALESCE(tipo, 'capex') ORDER BY mes", c.businessId);
    return json({ rows });
  });
  // Cambiar el estado como en el original (Borrador → Ideación → Factibilidad → Desarrollo → Escalamiento → Cierre · Pausa · Cancelado · Terminado)
  r.put('/api/proyectos/:id/estado', `tenant:${MOD}`, async (c) => {
    await exigirEditar(c, c.params.id);
    const p = await one(c.env, 'SELECT * FROM pm_proyectos WHERE id = ? AND business_id = ?', Number(c.params.id), c.businessId);
    const b = await readJson(c.req);
    const dest = ESTADOS_FLUJO[b.estado];
    if (!dest) throw new HttpError(400, 'Estado no válido');
    const desde = estadoFlujo(p);
    if (desde === b.estado) return json({ ok: true, estado: b.estado });
    // Cambiar el estado a mano es de la dirección de la PMO; el PM pide el paso de etapa con la ruta del proyecto (puertas)
    const decision = true;
    await exigirAprobar(c, 'cambiar el estado de un proyecto (el PM lo pide en «Ruta del proyecto»)');
    await c.env.DB.prepare("UPDATE pm_puertas SET estado = 'anulada', updated_at = ? WHERE business_id = ? AND proyecto_id = ? AND estado = 'pendiente'").bind(Date.now(), c.businessId, p.id).run();
    const nota = String(b.nota || '').trim().slice(0, 1000) || null;
    const fase = { ideacion: 'inicio', factibilidad: 'planificacion', desarrollo: 'ejecucion', escalamiento: 'control', cierre: 'cierre', terminado: 'cierre' }[b.estado];
    await c.env.DB.prepare('UPDATE pm_proyectos SET estado = ?, etapa = COALESCE(?, etapa), fase = COALESCE(?, fase), updated_at = ? WHERE id = ? AND business_id = ?')
      .bind(dest.estado, dest.etapa || null, fase || null, Date.now(), p.id, c.businessId).run();
    await historial(c, p.id, `Cambió el estado de ${ESTADOS_FLUJO[desde].label} a ${dest.label}${nota ? ` — ${nota}` : ''}`, 'bi-signpost');
    if (decision) await anotarDecision(c, { tipo: 'proyecto', ref_id: p.id, proyecto_id: p.id, titulo: `${p.codigo} · ${p.nombre}: ${ESTADOS_FLUJO[desde].label} → ${dest.label}`, decision: b.estado === 'cancelado' ? 'rechazado' : 'aprobado', nota });
    await audit(c, `Cambió el estado de «${p.nombre}» a ${dest.label}`, { modulo: MOD });
    return json({ ok: true, estado: b.estado });
  });
  // Ruta del proyecto: qué lleva cada etapa, qué no aplica (PMO) y puertas de paso (se aprueban en la Central)
  r.get('/api/proyectos/:id/ruta', `tenant:${MOD}`, async (c) => {
    const x = await ruta(c, c.params.id);
    return json({ ...x, puede_aprobar: await puedeAprobar(c), editable: await puedeEditar(c, x.proyecto.id) });
  });
  r.put('/api/proyectos/:id/aplica', `tenant:${MOD}`, async (c) => json({ no_aplica: await definirAplica(c, c.params.id, (await readJson(c.req)).no_aplica) }));
  r.post('/api/proyectos/:id/puerta', `tenant:${MOD}`, async (c) => {
    await exigirEditar(c, c.params.id);
    const b = await readJson(c.req);
    const g = await solicitarPuerta(c, c.params.id, b.nota, b.anexos);
    await audit(c, `Solicitó el paso de etapa ${g.desde} → ${g.hacia}`, { modulo: MOD });
    return json(g, 201);
  });
  r.get('/api/proyectos/personas', 'tenant', async (c) => json({ personas: await miembros(c) }));
  r.get('/api/proyectos/tablero', `tenant:${MOD}`, async (c) => json(await tablero(c)));
  r.get('/api/proyectos/csv', `tenant:${MOD}`, async (c) => {
    const [proys, ind, pms] = await Promise.all([all(c.env, 'SELECT * FROM pm_proyectos WHERE business_id = ? ORDER BY codigo', c.businessId), indicadores(c.env, c.businessId), pmsDe(c)]);
    const head = ['Código', 'Proyecto', 'Estado', 'Fase', 'PM', 'Inicio', 'Fin', 'Presupuesto', 'Ejecutado', 'Avance real %', 'Avance plan %', 'SPI', 'CPI', 'Metodología %', 'Salud %', 'Prioridad', 'Riesgos abiertos'];
    const lines = [head, ...proys.map((p) => { const i = ind.get(p.id) || {}; return [p.codigo, p.nombre, p.estado, p.fase, (pms.get(p.id) || []).map((x) => x.nombre).join(' / '), p.fecha_inicio, p.fecha_fin, i.bac, i.ac, i.avance_real, i.avance_plan, i.spi, i.cpi, i.metodo, i.salud, p.prioridad, i.riesgos_abiertos]; })];
    await audit(c, 'Exportó el portafolio en CSV', { modulo: MOD });
    return new Response('﻿' + lines.map((l) => l.map(csvCell).join(';')).join('\n'), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="portafolio-${today()}.csv"` } });
  });
  r.get('/api/proyectos/:id/ficha', `tenant:${MOD}`, async (c) => json(await ficha(c, Number(c.params.id) || 0)));
  r.put('/api/proyectos/:id/pms', `tenant:${MOD}`, async (c) => {
    const p = await exigirEditar(c, c.params.id);
    const body = await readJson(c.req);
    let ids = Array.isArray(body.user_ids) ? body.user_ids : [];
    // Un PM no se puede quitar a sí mismo de la lista si no es administrador (no perdería el acceso sin querer)
    if (!esManager(c) && !ids.includes(c.session.user_id)) ids = [c.session.user_id, ...ids];
    if (!ids.length) throw new HttpError(400, 'El proyecto necesita al menos un PM');
    const lista = await ponerPMs(c, p.id, ids);
    await historial(c, p.id, `Actualizó los PM del proyecto (${lista.length})`, 'bi-people');
    await audit(c, `Cambió los PM de «${p.nombre}»`, { modulo: MOD });
    return json({ ok: true });
  });
}
