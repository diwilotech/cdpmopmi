// 4. Control: indicadores (valor ganado, SPI, CPI, salud), riesgos (matriz probabilidad × impacto), control de cambios y auditorías.
//   CRUD /api/control/riesgos · cambios · auditorias (?f_proyecto_id=)
//   POST /api/control/cambios/:id/decidir   { decision: aprobado|rechazado|implementado, nota, aplicar } (dirección de la PMO)
//          Al aprobar con «aplicar», el impacto en días y costo se suma a la fecha de fin y al presupuesto del proyecto.
//   GET  /api/control/tablero?proyecto=      indicadores por proyecto, matriz de riesgos, cambios y auditorías por estado
import { json, readJson, HttpError } from '../lib/http.js';
import { crud, all, one, addDays, today } from '../lib/crud.js';
import { audit } from '../lib/audit.js';
import { hija, indicadores, alertas } from '../lib/pmo.js';
import { decidir } from '../lib/aprobar.js';

const MOD = 'control';
// La matriz del original va en porcentajes (0–100 %, de 10 en 10); la escala 1–5 se calcula sola para el semáforo, las alertas y la matriz 5×5
const a5 = (pct) => Math.min(5, Math.max(1, Math.ceil((pct || 0) / 20)));
const escala = (c, row) => {
  for (const k of ['prob_pct', 'imp_pct', 'prob_post_pct', 'imp_post_pct']) if (row[k] != null && (row[k] < 0 || row[k] > 100)) throw new HttpError(400, 'Probabilidad e impacto van de 0 a 100 %');
  if (row.prob_pct != null) row.probabilidad = a5(row.prob_pct);
  if (row.imp_pct != null) row.impacto = a5(row.imp_pct);
  if (row.prob_post_pct != null) row.prob_residual = a5(row.prob_post_pct);
  if (row.imp_post_pct != null) row.imp_residual = a5(row.imp_post_pct);
  for (const k of ['probabilidad', 'impacto', 'prob_residual', 'imp_residual']) if (row[k] != null && (row[k] < 1 || row[k] > 5)) throw new HttpError(400, 'Probabilidad e impacto van de 1 a 5');
  for (const k of ['estado_preventivas', 'estado_correctivas']) if (row[k] && !['Por hacer', 'En progreso', 'Listo'].includes(row[k])) throw new HttpError(400, 'Estado no válido');
};

export const ENTITIES = {
  riesgos: hija({ table: 'pm_riesgos', label: 'el riesgo', title: 'descripcion', icono: 'bi-shield-exclamation', search: ['descripcion', 'causa', 'categoria', 'responsable'], order: 'proyecto_id, probabilidad * impacto DESC',
    fields: { proyecto_id: 'int!', tipo: ['amenaza', 'oportunidad'], categoria: 'text', descripcion: 'text!', causa: 'long', efecto: 'long', probabilidad: 'int', impacto: 'int',
      estrategia: ['mitigar', 'evitar', 'transferir', 'aceptar', 'explotar', 'mejorar', 'compartir', 'escalar'], plan: 'long', responsable: 'text', fecha_revision: 'date',
      estado: ['identificado', 'en_tratamiento', 'materializado', 'cerrado'], prob_residual: 'int', imp_residual: 'int', impacto_costo: 'money',
      tipo_riesgo: 'text', prob_pct: 'int', imp_pct: 'int', prob_post_pct: 'int', imp_post_pct: 'int', estado_preventivas: 'text', correctivas: 'long', estado_correctivas: 'text' },
    beforeCreate: escala, beforeUpdate: escala }),
  cambios: hija({ table: 'pm_cambios', label: 'la solicitud de cambio', title: 'titulo', icono: 'bi-arrow-left-right', search: ['titulo', 'descripcion', 'solicitado_por'], order: 'proyecto_id, id DESC',
    fields: { proyecto_id: 'int!', titulo: 'text!', descripcion: 'long', motivo: 'long', solicitado_por: 'text', fecha: 'date', impacto_dias: 'int', impacto_costo: 'int', impacto_alcance: 'long',
      estado: ['solicitado', 'en_analisis', 'aprobado', 'rechazado', 'implementado'] },
    beforeCreate: (c, row) => { row.fecha ||= today(); if (row.estado && !['solicitado', 'en_analisis'].includes(row.estado)) row.estado = 'solicitado'; },
    // Aprobar o rechazar pasa por «decidir» (queda quién y cuándo)
    beforeUpdate: (c, row, before) => { if (row.estado && row.estado !== before.estado && ['aprobado', 'rechazado'].includes(row.estado)) throw new HttpError(400, 'Usa «Decidir» para aprobar o rechazar el cambio'); } }),
  auditorias: hija({ table: 'pm_auditorias', label: 'la auditoría', title: 'tipo', icono: 'bi-clipboard-check', search: ['auditor', 'hallazgos', 'alcance'], order: 'proyecto_id, fecha DESC',
    fields: { proyecto_id: 'int!', fecha: 'date', tipo: ['calidad', 'proceso', 'financiera', 'cumplimiento', 'tecnica'], auditor: 'text', alcance: 'long', hallazgos: 'long', acciones: 'long',
      calificacion: 'int', estado: ['planeada', 'en_curso', 'con_hallazgos', 'cerrada'], fecha_cierre: 'date' },
    beforeUpdate: (c, row) => { if (row.calificacion != null && (row.calificacion < 0 || row.calificacion > 100)) throw new HttpError(400, 'La calificación va de 0 a 100'); if (row.estado === 'cerrada' && !row.fecha_cierre) row.fecha_cierre = today(); } }),
};

export function routes(r) {
  crud(r, { base: '/api/control', modulo: MOD, entities: ENTITIES });

  // Aprobar o rechazar: dirección de la PMO (propietario, administrador o rol aprobador). Misma lógica que la Central de aprobaciones.
  r.post('/api/control/cambios/:id/decidir', `tenant:${MOD}`, async (c) => json(await decidir(c, 'cambio', c.params.id, await readJson(c.req))));
  r.get('/api/control/tablero', `tenant:${MOD}`, async (c) => {
    const pid = Number(c.url.searchParams.get('proyecto')) || null;
    const w = pid ? ' AND proyecto_id = ?' : '', a = pid ? [c.businessId, pid] : [c.businessId];
    const [proys, ind, riesgos, cambios, auds] = await Promise.all([
      all(c.env, `SELECT id, codigo, nombre, estado, fecha_fin FROM pm_proyectos WHERE business_id = ?${pid ? ' AND id = ?' : ''}`, ...a),
      indicadores(c.env, c.businessId, pid),
      all(c.env, `SELECT probabilidad, impacto, estado, tipo FROM pm_riesgos WHERE business_id = ?${w}`, ...a),
      all(c.env, `SELECT estado, COUNT(*) n, SUM(COALESCE(impacto_costo,0)) costo, SUM(COALESCE(impacto_dias,0)) dias FROM pm_cambios WHERE business_id = ?${w} GROUP BY estado`, ...a),
      all(c.env, `SELECT estado, COUNT(*) n, AVG(calificacion) promedio FROM pm_auditorias WHERE business_id = ?${w} GROUP BY estado`, ...a),
    ]);
    const matriz = Array.from({ length: 5 }, () => Array(5).fill(0));
    for (const x of riesgos) if (x.estado !== 'cerrado' && x.tipo !== 'oportunidad') matriz[5 - x.impacto][x.probabilidad - 1]++;
    return json({
      indicadores: proys.map((p) => ({ id: p.id, codigo: p.codigo, nombre: p.nombre, estado: p.estado, ...(ind.get(p.id) || {}) })),
      matriz, riesgos_por_estado: ['identificado', 'en_tratamiento', 'materializado', 'cerrado'].map((e) => ({ estado: e, n: riesgos.filter((x) => x.estado === e).length })),
      cambios, auditorias: auds.map((x) => ({ ...x, promedio: x.promedio == null ? null : Math.round(x.promedio) })), alertas: alertas(proys, ind),
    });
  });
}
