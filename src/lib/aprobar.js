// Decisiones de la PMO en un solo lugar: las usan la Central de aprobaciones (Oficina PMO), las pantallas de cada módulo y la IA.
// Cada una exige ser aprobador (lib/pmo.js → puedeAprobar), deja la nota, el historial del proyecto y la bitácora de aprobaciones.
//   tipo: proyecto | orden | cambio | entregable | documento | cierre      decision: aprobado | rechazado (| implementado en cambios)
import { HttpError } from './http.js';
import { one, all, addDays, today } from './crud.js';
import { audit } from './audit.js';
import { historial, exigirAprobar, anotarDecision } from './pmo.js';

const quien = (c) => c.session?.name || c.session?.email || (c.origin === 'mcp' ? 'IA' : 'Sistema');
const fila = async (c, tabla, id, que) => {
  const r = await one(c.env, `SELECT * FROM ${tabla} WHERE id = ? AND business_id = ?`, Number(id) || 0, c.businessId);
  if (!r) throw new HttpError(404, `${que} no encontrado`);
  return r;
};
const exigirNota = (decision, nota) => { if (decision === 'rechazado' && !nota) throw new HttpError(400, 'Explica por qué se rechaza'); };

export const TIPOS_APROBACION = ['proyecto', 'orden', 'solicitud', 'cambio', 'entregable', 'documento', 'cierre'];
const money = (n) => `$${Math.round(n || 0).toLocaleString('es-CO')}`;

// Historial de cada orden interna (quién, cuándo, qué cambió y por qué), como en el original
export async function histOrden(c, o, accion, comentario = null) {
  await c.env.DB.prepare('INSERT INTO pm_ordenes_hist (business_id, proyecto_id, orden_id, ts, autor, accion, comentario) VALUES (?,?,?,?,?,?,?)')
    .bind(c.businessId, o.proyecto_id, o.id, Date.now(), quien(c), accion, comentario).run();
}
export const ordenNombre = (o) => `Orden ${o.orden || o.numero}${o.tipo_orden ? ` (${o.tipo_orden})` : ''}`;
export const ESTADO_OI = { borrador: 'Borrador', pendiente: 'Pendiente', aprobada: 'Aprobada', rechazada: 'Rechazada', en_ejecucion: 'En ejecución', completada: 'Cerrada', anulada: 'Anulada' };

export async function decidir(c, tipo, id, b = {}) {
  if (!TIPOS_APROBACION.includes(tipo)) throw new HttpError(400, 'Tipo de aprobación no válido');
  const decision = b.decision;
  if (!['aprobado', 'rechazado', 'implementado'].includes(decision) || (decision === 'implementado' && tipo !== 'cambio')) throw new HttpError(400, 'Decisión no válida');
  const nota = String(b.nota || '').trim().slice(0, 2000) || null;
  exigirNota(decision, nota);
  const ahora = Date.now(), hoy = today();
  let titulo, proyecto, extra = '';

  if (tipo === 'proyecto') {
    await exigirAprobar(c, 'proyectos');
    const p = await fila(c, 'pm_proyectos', id, 'Proyecto');
    if (p.estado !== 'propuesta') throw new HttpError(400, 'Solo se decide un proyecto en propuesta');
    await c.env.DB.prepare('UPDATE pm_proyectos SET estado = ?, updated_at = ? WHERE id = ? AND business_id = ?').bind(decision === 'aprobado' ? 'aprobado' : 'cancelado', ahora, p.id, c.businessId).run();
    titulo = `${p.codigo} · ${p.nombre}`; proyecto = p.id;
    await historial(c, p.id, decision === 'aprobado' ? `Proyecto aprobado${nota ? `: ${nota}` : ''}` : `Proyecto rechazado: ${nota}`, decision === 'aprobado' ? 'bi-check2-circle' : 'bi-x-circle');
  } else if (tipo === 'cambio') {
    await exigirAprobar(c, 'cambios (comité de cambios)');
    const k = await fila(c, 'pm_cambios', id, 'Cambio');
    if (decision === 'implementado' ? k.estado !== 'aprobado' : !['solicitado', 'en_analisis'].includes(k.estado)) throw new HttpError(400, decision === 'implementado' ? 'Solo se implementa un cambio aprobado' : 'Este cambio ya fue decidido');
    const stmts = [c.env.DB.prepare('UPDATE pm_cambios SET estado = ?, decision_por = ?, decision_en = ?, decision_nota = COALESCE(?, decision_nota), updated_at = ? WHERE id = ? AND business_id = ?')
      .bind(decision, quien(c), hoy, nota, ahora, k.id, c.businessId)];
    if (decision === 'aprobado' && b.aplicar && (k.impacto_dias || k.impacto_costo)) {
      const p = await one(c.env, 'SELECT fecha_fin, presupuesto FROM pm_proyectos WHERE id = ? AND business_id = ?', k.proyecto_id, c.businessId);
      const fin = k.impacto_dias && p.fecha_fin ? addDays(p.fecha_fin, k.impacto_dias) : p.fecha_fin;
      const pres = Math.max(0, (p.presupuesto || 0) + (k.impacto_costo || 0));
      stmts.push(c.env.DB.prepare('UPDATE pm_proyectos SET fecha_fin = ?, presupuesto = ?, updated_at = ? WHERE id = ? AND business_id = ?').bind(fin, pres, ahora, k.proyecto_id, c.businessId));
      extra = ` (se ajustó ${k.impacto_dias ? `la fecha de fin a ${fin}` : ''}${k.impacto_dias && k.impacto_costo ? ' y ' : ''}${k.impacto_costo ? 'el presupuesto' : ''})`;
    }
    await c.env.DB.batch(stmts);
    titulo = k.titulo; proyecto = k.proyecto_id;
    await historial(c, k.proyecto_id, `Cambio «${k.titulo}»: ${decision}${extra}`, 'bi-arrow-left-right');
  } else if (tipo === 'entregable') {
    await exigirAprobar(c, 'entregables');
    const e = await fila(c, 'pm_entregables', id, 'Entregable');
    if (['aprobado', 'no_aplica'].includes(e.estado)) throw new HttpError(400, 'Este entregable ya está cerrado');
    await c.env.DB.prepare('UPDATE pm_entregables SET estado = ?, calidad = ?, calidad_nota = COALESCE(?, calidad_nota), revisado_por = ?, revisado_en = ?, updated_at = ? WHERE id = ? AND business_id = ?')
      .bind(decision, decision === 'aprobado' ? 'cumple' : 'no_cumple', nota, quien(c), hoy, ahora, e.id, c.businessId).run();
    titulo = e.nombre; proyecto = e.proyecto_id;
    await historial(c, e.proyecto_id, `Entregable «${e.nombre}»: ${decision}${nota ? ` — ${nota}` : ''}`, 'bi-patch-check');
  } else if (tipo === 'cierre') {
    await exigirAprobar(c, 'el cierre de proyectos');
    const p = await fila(c, 'pm_proyectos', id, 'Proyecto');
    if (!p.cierre_resultado || ['cerrado', 'cancelado'].includes(p.estado)) throw new HttpError(400, 'Este proyecto no tiene un acta de cierre por aprobar');
    if (decision === 'aprobado') await c.env.DB.prepare("UPDATE pm_proyectos SET estado = 'cerrado', fase = 'cierre', cierre_aceptado_por = COALESCE(cierre_aceptado_por, ?), updated_at = ? WHERE id = ? AND business_id = ?").bind(quien(c), ahora, p.id, c.businessId).run();
    else await c.env.DB.prepare('UPDATE pm_proyectos SET cierre_resultado = NULL, updated_at = ? WHERE id = ? AND business_id = ?').bind(ahora, p.id, c.businessId).run();
    titulo = `${p.codigo} · ${p.nombre}`; proyecto = p.id;
    await historial(c, p.id, decision === 'aprobado' ? 'Cierre aprobado: proyecto cerrado' : `Acta de cierre devuelta: ${nota}`, 'bi-flag-fill');
  } else if (tipo === 'orden') {
    await exigirAprobar(c, 'órdenes internas');
    const o = await fila(c, 'pm_ordenes', id, 'Orden');
    if (o.estado !== 'pendiente') throw new HttpError(400, 'Solo se decide una orden pendiente de aprobación');
    await c.env.DB.prepare('UPDATE pm_ordenes SET estado = ?, decision_por = ?, decision_en = ?, decision_nota = ?, updated_at = ? WHERE id = ? AND business_id = ?')
      .bind(decision === 'aprobado' ? 'aprobada' : 'rechazada', quien(c), hoy, nota, ahora, o.id, c.businessId).run();
    titulo = `${ordenNombre(o)} · ${o.titulo}`; proyecto = o.proyecto_id;
    await histOrden(c, o, `Cambia de Pendiente a ${decision === 'aprobado' ? 'Aprobada' : 'Rechazada'}`, nota);
    await historial(c, o.proyecto_id, `${ordenNombre(o)}: ${decision === 'aprobado' ? 'aprobada' : 'rechazada'}${nota ? ` — ${nota}` : ''}`, 'bi-clipboard2-check');
  } else if (tipo === 'solicitud') {
    await exigirAprobar(c, 'solicitudes de orden interna');
    const k = await fila(c, 'pm_solicitudes_oi', id, 'Solicitud');
    if (k.estado !== 'pendiente') throw new HttpError(400, 'Esta solicitud ya fue decidida');
    const total = (k.capex || 0) + (k.gcapex || 0) + (k.opex || 0);
    const stmts = [c.env.DB.prepare('UPDATE pm_solicitudes_oi SET estado = ?, decision_por = ?, decision_en = ?, decision_nota = ?, updated_at = ? WHERE id = ? AND business_id = ?')
      .bind(decision === 'aprobado' ? 'aprobada' : 'rechazada', quien(c), hoy, nota, ahora, k.id, c.businessId)];
    // Aprobada: el nuevo CAPEX, GCAPEX u OPEX se suma al presupuesto del proyecto
    if (decision === 'aprobado') stmts.push(c.env.DB.prepare('UPDATE pm_proyectos SET presupuesto = presupuesto + ?, updated_at = ? WHERE id = ? AND business_id = ?').bind(total, ahora, k.proyecto_id, c.businessId));
    await c.env.DB.batch(stmts);
    titulo = `Solicitud de orden interna ${money(total)}`; proyecto = k.proyecto_id;
    extra = [k.capex ? `CAPEX ${money(k.capex)}` : '', k.gcapex ? `GCAPEX ${money(k.gcapex)}` : '', k.opex ? `OPEX ${money(k.opex)}` : ''].filter(Boolean).join(' · ');
    await historial(c, k.proyecto_id, decision === 'aprobado' ? `Solicitud de orden interna aprobada (${extra}): se sumó al presupuesto` : `Solicitud de orden interna rechazada: ${nota}`, 'bi-cash-coin');
  } else if (tipo === 'documento') {
    await exigirAprobar(c, 'documentos');
    const d = await fila(c, 'pm_documentos', id, 'Documento');
    if (d.estado !== 'en_revision') throw new HttpError(400, 'Solo se decide un documento en revisión');
    await c.env.DB.prepare('UPDATE pm_documentos SET estado = ?, decision_por = ?, decision_en = ?, decision_nota = ?, updated_at = ? WHERE id = ? AND business_id = ?')
      .bind(decision === 'aprobado' ? 'aprobado' : 'borrador', quien(c), hoy, nota, ahora, d.id, c.businessId).run();
    titulo = d.titulo; proyecto = d.proyecto_id;
    if (d.proyecto_id) await historial(c, d.proyecto_id, `Documento «${d.titulo}»: ${decision === 'aprobado' ? 'aprobado' : 'devuelto con observaciones'}`, 'bi-journal-check');
  }
  await anotarDecision(c, { tipo, ref_id: Number(id), proyecto_id: proyecto, titulo, decision, nota });
  await audit(c, `Decidió ${tipo} «${String(titulo).slice(0, 80)}»: ${decision}`, { modulo: 'oficina' });
  return { ok: true, tipo, decision };
}

// Bandeja de la central: todo lo que espera una decisión, con su contexto
export async function pendientes(c) {
  const B = c.businessId;
  const [proys, ordenes, cambios, entregables, documentos, cierres, solicitudes] = await Promise.all([
    all(c.env, "SELECT id, codigo, nombre, presupuesto, fecha_inicio, fecha_fin, sponsor, prioridad, updated_at FROM pm_proyectos WHERE business_id = ? AND estado = 'propuesta'", B),
    all(c.env, "SELECT o.*, p.codigo FROM pm_ordenes o JOIN pm_proyectos p ON p.id = o.proyecto_id AND p.business_id = o.business_id WHERE o.business_id = ? AND o.estado = 'pendiente'", B),
    all(c.env, "SELECT k.*, p.codigo FROM pm_cambios k JOIN pm_proyectos p ON p.id = k.proyecto_id AND p.business_id = k.business_id WHERE k.business_id = ? AND k.estado IN ('solicitado','en_analisis')", B),
    all(c.env, "SELECT e.*, p.codigo FROM pm_entregables e JOIN pm_proyectos p ON p.id = e.proyecto_id AND p.business_id = e.business_id WHERE e.business_id = ? AND e.estado = 'en_revision'", B),
    all(c.env, "SELECT d.id, d.titulo, d.carpeta, d.proyecto_id, d.autor, d.updated_at, p.codigo FROM pm_documentos d LEFT JOIN pm_proyectos p ON p.id = d.proyecto_id AND p.business_id = d.business_id WHERE d.business_id = ? AND d.estado = 'en_revision'", B),
    all(c.env, "SELECT id, codigo, nombre, cierre_fecha, cierre_resultado, cierre_cumplimiento, updated_at FROM pm_proyectos WHERE business_id = ? AND cierre_resultado IS NOT NULL AND estado NOT IN ('cerrado','cancelado')", B),
    all(c.env, "SELECT k.*, p.codigo FROM pm_solicitudes_oi k JOIN pm_proyectos p ON p.id = k.proyecto_id AND p.business_id = k.business_id WHERE k.business_id = ? AND k.estado = 'pendiente'", B),
  ]);
  const t = (ms) => (ms ? new Date(ms).toISOString().slice(0, 10) : null);
  const items = [
    ...proys.map((p) => ({ tipo: 'proyecto', id: p.id, proyecto_id: p.id, codigo: p.codigo, titulo: p.nombre, detalle: `Propuesta${p.sponsor ? ` · sponsor ${p.sponsor}` : ''}${p.prioridad != null ? ` · ${p.prioridad} pts` : ''}`, monto: p.presupuesto, fecha: t(p.updated_at) })),
    ...ordenes.map((o) => ({ tipo: 'orden', id: o.id, proyecto_id: o.proyecto_id, codigo: o.codigo, titulo: `${ordenNombre(o)} · ${o.titulo}`, detalle: `${o.responsable ? `Responsable ${o.responsable} · ` : ''}${o.fecha_inicio || ''}${o.fecha_fin ? ` → ${o.fecha_fin}` : ''} · prioridad ${o.prioridad}`, monto: o.presupuesto, fecha: o.solicitado_en, por: o.solicitado_por, prioridad: o.prioridad })),
    ...solicitudes.map((k) => ({ tipo: 'solicitud', id: k.id, proyecto_id: k.proyecto_id, codigo: k.codigo, titulo: 'Solicitud de orden interna', detalle: [k.capex ? `CAPEX ${money(k.capex)}` : '', k.gcapex ? `GCAPEX ${money(k.gcapex)}` : '', k.opex ? `OPEX ${money(k.opex)}` : '', k.autor ? `por ${k.autor}` : '', k.comentario || ''].filter(Boolean).join(' · '), monto: (k.capex || 0) + (k.gcapex || 0) + (k.opex || 0), fecha: k.fecha })),
    ...cambios.map((k) => ({ tipo: 'cambio', id: k.id, proyecto_id: k.proyecto_id, codigo: k.codigo, titulo: k.titulo, detalle: [k.impacto_dias ? `${k.impacto_dias > 0 ? '+' : ''}${k.impacto_dias} días` : '', k.motivo || k.descripcion || ''].filter(Boolean).join(' · ').slice(0, 200), monto: k.impacto_costo, fecha: k.fecha, por: k.solicitado_por, impacto_dias: k.impacto_dias, impacto_costo: k.impacto_costo })),
    ...entregables.map((e) => ({ tipo: 'entregable', id: e.id, proyecto_id: e.proyecto_id, codigo: e.codigo, titulo: e.nombre, detalle: `${e.fase}${e.responsable ? ` · ${e.responsable}` : ''}${e.criterios ? ` · criterios: ${e.criterios.slice(0, 120)}` : ''}`, fecha: e.fecha_compromiso, archivo: e.archivo_key ? `/api/ejecucion/entregables/${e.id}/archivo` : null })),
    ...documentos.map((d) => ({ tipo: 'documento', id: d.id, proyecto_id: d.proyecto_id, codigo: d.codigo, titulo: d.titulo, detalle: `${d.carpeta}${d.autor ? ` · ${d.autor}` : ''}`, fecha: t(d.updated_at) })),
    ...cierres.map((p) => ({ tipo: 'cierre', id: p.id, proyecto_id: p.id, codigo: p.codigo, titulo: `Cierre de ${p.nombre}`, detalle: `${p.cierre_cumplimiento != null ? `Cumplimiento ${p.cierre_cumplimiento}% · ` : ''}${(p.cierre_resultado || '').slice(0, 160)}`, fecha: p.cierre_fecha })),
  ];
  return items.sort((a, b) => String(a.fecha || '').localeCompare(String(b.fecha || '')));
}
