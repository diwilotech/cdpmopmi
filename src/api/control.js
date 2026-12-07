// 4. Control: indicadores (valor ganado, SPI, CPI, salud), riesgos (matriz probabilidad × impacto), control de cambios y auditorías.
//   CRUD /api/control/riesgos · cambios · auditorias (?f_proyecto_id=)
//   POST /api/control/cambios/:id/decidir   { decision: aprobado|rechazado|implementado, nota, aplicar } (propietario o admin)
//          Al aprobar con «aplicar», el impacto en días y costo se suma a la fecha de fin y al presupuesto del proyecto.
//   GET  /api/control/tablero?proyecto=      indicadores por proyecto, matriz de riesgos, cambios y auditorías por estado
import { json, readJson, HttpError } from '../lib/http.js';
import { crud, all, one, addDays, today } from '../lib/crud.js';
import { audit } from '../lib/audit.js';
import { hija, historial, indicadores, alertas, esManager } from '../lib/pmo.js';

const MOD = 'control';
const escala = (c, row) => {
  for (const k of ['probabilidad', 'impacto', 'prob_residual', 'imp_residual']) if (row[k] != null && (row[k] < 1 || row[k] > 5)) throw new HttpError(400, 'Probabilidad e impacto van de 1 a 5');
};

export const ENTITIES = {
  riesgos: hija({ table: 'pm_riesgos', label: 'el riesgo', title: 'descripcion', icono: 'bi-shield-exclamation', search: ['descripcion', 'causa', 'categoria', 'responsable'], order: 'proyecto_id, probabilidad * impacto DESC',
    fields: { proyecto_id: 'int!', tipo: ['amenaza', 'oportunidad'], categoria: 'text', descripcion: 'text!', causa: 'long', efecto: 'long', probabilidad: 'int', impacto: 'int',
      estrategia: ['mitigar', 'evitar', 'transferir', 'aceptar', 'explotar', 'mejorar', 'compartir', 'escalar'], plan: 'long', responsable: 'text', fecha_revision: 'date',
      estado: ['identificado', 'en_tratamiento', 'materializado', 'cerrado'], prob_residual: 'int', imp_residual: 'int', impacto_costo: 'money' },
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

  r.post('/api/control/cambios/:id/decidir', `tenant:${MOD}`, async (c) => {
    if (!esManager(c)) throw new HttpError(403, 'Aprobar o rechazar cambios es del propietario o un administrador (comité de cambios)');
    const k = await one(c.env, 'SELECT * FROM pm_cambios WHERE id = ? AND business_id = ?', Number(c.params.id) || 0, c.businessId);
    if (!k) throw new HttpError(404, 'Solicitud no encontrada');
    const b = await readJson(c.req);
    if (!['aprobado', 'rechazado', 'implementado'].includes(b.decision)) throw new HttpError(400, 'Decisión no válida');
    if (b.decision === 'implementado' && k.estado !== 'aprobado') throw new HttpError(400, 'Solo se implementa un cambio aprobado');
    const nota = String(b.nota || '').trim().slice(0, 2000) || null;
    if (b.decision === 'rechazado' && !nota) throw new HttpError(400, 'Explica por qué se rechaza');
    const stmts = [c.env.DB.prepare('UPDATE pm_cambios SET estado = ?, decision_por = ?, decision_en = ?, decision_nota = COALESCE(?, decision_nota), updated_at = ? WHERE id = ? AND business_id = ?')
      .bind(b.decision, c.session.name || c.session.email, today(), nota, Date.now(), k.id, c.businessId)];
    let aplicado = '';
    if (b.decision === 'aprobado' && b.aplicar && (k.impacto_dias || k.impacto_costo)) {
      const p = await one(c.env, 'SELECT fecha_fin, presupuesto FROM pm_proyectos WHERE id = ? AND business_id = ?', k.proyecto_id, c.businessId);
      const fin = k.impacto_dias && p.fecha_fin ? addDays(p.fecha_fin, k.impacto_dias) : p.fecha_fin;
      const pres = Math.max(0, (p.presupuesto || 0) + (k.impacto_costo || 0));
      stmts.push(c.env.DB.prepare('UPDATE pm_proyectos SET fecha_fin = ?, presupuesto = ?, updated_at = ? WHERE id = ? AND business_id = ?').bind(fin, pres, Date.now(), k.proyecto_id, c.businessId));
      aplicado = ` (se ajustó ${k.impacto_dias ? `la fecha de fin a ${fin}` : ''}${k.impacto_dias && k.impacto_costo ? ' y ' : ''}${k.impacto_costo ? 'el presupuesto' : ''})`;
    }
    await c.env.DB.batch(stmts);
    await historial(c, k.proyecto_id, `Cambio «${k.titulo}»: ${b.decision}${aplicado}`, 'bi-arrow-left-right');
    await audit(c, `Decidió el cambio «${k.titulo}»: ${b.decision}`, { modulo: MOD });
    return json({ ok: true });
  });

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
