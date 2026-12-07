// 5. Cierre y mejora: resultados (acta de cierre), lecciones aprendidas (repositorio de toda la PMO), beneficios (esperado vs. real)
// y evaluación financiera (VPN, TIR, payback, beneficio/costo).
//   CRUD /api/cierre/lecciones · beneficios · evaluaciones (?f_proyecto_id=)
//   POST /api/cierre/cerrar/:id    { cierre_fecha, cierre_resultado, cierre_cumplimiento, cierre_satisfaccion, cierre_aceptado_por } cierra el proyecto
//   GET  /api/cierre/tablero       beneficios, lecciones por categoría, proyectos cerrados y su cumplimiento
import { json, readJson, HttpError } from '../lib/http.js';
import { crud, all, one, today } from '../lib/crud.js';
import { audit } from '../lib/audit.js';
import { hija, historial, exigirEditar, finanzas, parse, FASES, puedeAprobar, anotarDecision } from '../lib/pmo.js';

const MOD = 'cierre';

function calcular(c, row, before = {}) {
  const inv = row.inversion ?? before.inversion ?? 0, tasa = row.tasa ?? before.tasa ?? 12;
  let flujos = row.flujos ?? parse(before.flujos, []);
  // Desde la app llegan como texto «40.000.000; 50.000.000» (uno por año, separados por punto y coma o salto de línea); desde la IA, como lista
  if (typeof flujos === 'string') flujos = flujos.trim().startsWith('[') ? parse(flujos, null) : flujos.split(/[;\n]+/).map((x) => x.trim()).filter(Boolean).map((x) => Number(x.replace(/[^\d-]/g, '')));
  if (!Array.isArray(flujos) || flujos.length > 30 || flujos.some((x) => !Number.isFinite(Number(x)))) throw new HttpError(400, 'Los flujos son una lista de valores por año (máx. 30)');
  if (tasa < 0 || tasa > 100) throw new HttpError(400, 'La tasa de descuento va de 0 a 100 %');
  row.flujos = JSON.stringify(flujos.map((x) => Math.round(Number(x))));
  Object.assign(row, finanzas(inv, tasa, flujos));
  row.fecha ||= before.fecha || today();
}

export const ENTITIES = {
  lecciones: hija({ table: 'pm_lecciones', label: 'la lección aprendida', title: 'situacion', icono: 'bi-lightbulb', search: ['situacion', 'aprendizaje', 'recomendacion', 'categoria'], order: 'id DESC',
    fields: { proyecto_id: 'int!', fecha: 'date', fase: FASES, categoria: 'text', tipo: ['acierto', 'mejora'], situacion: 'text!', aprendizaje: 'long', recomendacion: 'long', autor: 'text' },
    beforeCreate: (c, row) => { row.fecha ||= today(); row.autor ||= c.session.name || c.session.email; } }),
  beneficios: hija({ table: 'pm_beneficios', label: 'el beneficio', title: 'nombre', icono: 'bi-graph-up-arrow', search: ['nombre', 'indicador'], order: 'proyecto_id, id',
    fields: { proyecto_id: 'int!', nombre: 'text!', tipo: ['financiero', 'operativo', 'estrategico', 'cliente', 'social'], indicador: 'text', linea_base: 'text', meta: 'text', resultado: 'text',
      valor_esperado: 'money', valor_real: 'money', fecha_medicion: 'date', estado: ['esperado', 'en_medicion', 'logrado', 'parcial', 'no_logrado'] } }),
  evaluaciones: hija({ table: 'pm_evaluaciones', label: 'la evaluación financiera', title: 'nombre', icono: 'bi-calculator', search: ['nombre', 'comentario'], order: 'proyecto_id, id DESC',
    fields: { proyecto_id: 'int!', nombre: 'text!', fecha: 'date', inversion: 'money', tasa: 'num', flujos: 'doc', comentario: 'long' },
    beforeCreate: (c, row) => calcular(c, row), beforeUpdate: (c, row, before) => calcular(c, row, before),
    decorate: (c, rows) => rows.map((e) => { const l = parse(e.flujos, []); return { ...e, flujos: l.join('; '), flujos_lista: l }; }) }),
};

export function routes(r) {
  crud(r, { base: '/api/cierre', modulo: MOD, entities: ENTITIES });

  r.post('/api/cierre/cerrar/:id', `tenant:${MOD}`, async (c) => {
    const p = await exigirEditar(c, c.params.id);
    const full = await one(c.env, 'SELECT estado FROM pm_proyectos WHERE id = ? AND business_id = ?', p.id, c.businessId);
    const b = await readJson(c.req);
    const resultado = String(b.cierre_resultado || '').trim().slice(0, 5000);
    if (!resultado) throw new HttpError(400, 'Escribe el resultado del proyecto');
    const n = (v) => (v === '' || v == null ? null : Math.max(0, Math.min(100, Math.round(Number(v)) || 0)));
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(b.cierre_fecha || '') ? b.cierre_fecha : today();
    // El PM documenta el cierre; el estado «cerrado» lo pone la dirección de la PMO (si no, queda en la Central de aprobaciones)
    const aprueba = await puedeAprobar(c) && b.cerrar !== false;
    const estado = aprueba ? 'cerrado' : full.estado;
    await c.env.DB.prepare(`UPDATE pm_proyectos SET cierre_fecha = ?, cierre_resultado = ?, cierre_cumplimiento = ?, cierre_satisfaccion = ?, cierre_aceptado_por = ?, fase = 'cierre', estado = ?, updated_at = ? WHERE id = ? AND business_id = ?`)
      .bind(fecha, resultado, n(b.cierre_cumplimiento), n(b.cierre_satisfaccion), String(b.cierre_aceptado_por || '').slice(0, 200) || null, estado, Date.now(), p.id, c.businessId).run();
    await historial(c, p.id, estado === 'cerrado' ? 'Cerró el proyecto con su acta de resultados' : 'Registró el acta de cierre (queda en la Central de aprobaciones)', 'bi-flag-fill');
    if (aprueba) await anotarDecision(c, { tipo: 'cierre', ref_id: p.id, proyecto_id: p.id, titulo: p.nombre, decision: 'aprobado' });
    await audit(c, `Acta de cierre de «${p.nombre}»`, { modulo: MOD });
    return json({ ok: true, estado });
  });

  r.get('/api/cierre/tablero', `tenant:${MOD}`, async (c) => {
    const [ben, lec, cerr, evs] = await Promise.all([
      all(c.env, 'SELECT tipo, estado, COUNT(*) n, SUM(COALESCE(valor_esperado,0)) esperado, SUM(COALESCE(valor_real,0)) real FROM pm_beneficios WHERE business_id = ? GROUP BY tipo, estado', c.businessId),
      all(c.env, "SELECT COALESCE(NULLIF(categoria,''),'General') categoria, tipo, COUNT(*) n FROM pm_lecciones WHERE business_id = ? GROUP BY 1, 2", c.businessId),
      all(c.env, "SELECT id, codigo, nombre, cierre_fecha, cierre_cumplimiento, cierre_satisfaccion, cierre_resultado, presupuesto FROM pm_proyectos WHERE business_id = ? AND (estado = 'cerrado' OR cierre_resultado IS NOT NULL) ORDER BY cierre_fecha DESC", c.businessId),
      all(c.env, 'SELECT e.id, e.nombre, e.vpn, e.tir, e.payback, e.beneficio_costo, p.codigo FROM pm_evaluaciones e JOIN pm_proyectos p ON p.id = e.proyecto_id AND p.business_id = e.business_id WHERE e.business_id = ? ORDER BY e.vpn DESC', c.businessId),
    ]);
    const sinLecciones = (await all(c.env, "SELECT p.codigo FROM pm_proyectos p WHERE p.business_id = ? AND p.estado = 'cerrado' AND NOT EXISTS (SELECT 1 FROM pm_lecciones l WHERE l.business_id = p.business_id AND l.proyecto_id = p.id)", c.businessId)).map((x) => x.codigo);
    return json({ beneficios: ben, lecciones: lec, cerrados: cerr, evaluaciones: evs, sin_lecciones: sinLecciones });
  });
}
