// Aprobación por etapa (va dentro de cada sección del módulo documental de la ficha): qué lleva cada etapa (Borrador → Ideación → Factibilidad → Desarrollo → Cierre → Terminado),
// qué no aplica (lo define la PMO al abrirlo, con motivo) y las puertas para pasar de etapa (las aprueba la PMO en la Central).
// La puerta avisa lo que falta pero no bloquea: la PMO decide.
import { HttpError } from './http.js';
import { one, all } from './crud.js';
import { estadoFlujo, ESTADOS_FLUJO, parse, historial, exigirAprobar, anotarDecision } from './pmo.js';

export const RUTA = ['borrador', 'ideacion', 'factibilidad', 'desarrollo', 'cierre', 'terminado'];
export const ETAPA_NOMBRE = { borrador: 'Borrador', ideacion: 'Ideación', factibilidad: 'Factibilidad', desarrollo: 'Desarrollo', cierre: 'Cierre', terminado: 'Terminado' };
// k, etapa, nombre, sección de la ficha, ¿la PMO puede marcarlo «No aplica»?
export const ITEMS = [
  ['datos', 'borrador', 'Datos del proyecto (descripción, objetivos, plataforma, objetivo estratégico y PM)', 'info', false],
  ['ponderacion', 'borrador', 'Ponderación de método, costo y tiempo', 'info', true],
  ['docs_ideacion', 'ideacion', 'Documentos requeridos de ideación', 'ideacion', true],
  ['docs_factibilidad', 'factibilidad', 'Documentos requeridos de factibilidad', 'factibilidad', true],
  ['financiera', 'factibilidad', 'Evaluación financiera (VPN, TIR, payback)', 'financiera', true],
  ['oportunidad', 'factibilidad', 'Riesgo de oportunidad perdida', 'financiera', true],
  ['docs_desarrollo', 'desarrollo', 'Documentos requeridos de desarrollo', 'desarrollo', true],
  ['costo', 'desarrollo', 'Costo general (presupuesto CAPEX/GCAPEX/OPEX por mes)', 'costo', true],
  ['ordenes', 'desarrollo', 'Órdenes internas aprobadas', 'ordenes', true],
  ['planeacion', 'desarrollo', 'Planeación (cronograma)', 'planeacion', true],
  ['avance', 'desarrollo', 'Kanban: tareas terminadas', 'kanban', true],
  ['riesgo', 'desarrollo', 'Gestión de riesgos', 'riesgo', true],
  ['cambios', 'desarrollo', 'Control de cambios sin pendientes', 'cambios', true],
  ['equipo', 'desarrollo', 'Equipo asignado', 'equipo', true],
  ['entregables', 'desarrollo', 'Entregables aprobados', 'desarrollo', true],
  ['docs_cierre', 'cierre', 'Documentos requeridos de cierre', 'cierre', true],
  ['acta', 'cierre', 'Borrador del acta de cierre', 'cierre', false],
  ['beneficios', 'cierre', 'Beneficios medidos', 'cierre', true],
  ['lecciones', 'cierre', 'Lecciones aprendidas', 'cierre', true],
];
const ITEM = Object.fromEntries(ITEMS.map((x) => [x[0], x]));
const siguiente = (e) => { const i = RUTA.indexOf(e); return i >= 0 && i < RUTA.length - 1 ? RUTA[i + 1] : null; };

export async function ruta(c, pid) {
  const B = c.businessId;
  const p = await one(c.env, 'SELECT * FROM pm_proyectos WHERE id = ? AND business_id = ?', Number(pid) || 0, B);
  if (!p) throw new HttpError(404, 'Proyecto no encontrado');
  const q = (sql) => one(c.env, sql, B, p.id).then((r) => r || {});
  const [met, req, pms, op, fin, cos, rie, tar, rec, ord, ent, cam, ben, les, puertas] = await Promise.all([
    all(c.env, 'SELECT linea, LOWER(nombre) n FROM pm_metodo WHERE business_id = ? AND proyecto_id = ?', B, p.id),
    all(c.env, "SELECT fase, nombre, detalle, LOWER(nombre) n FROM pm_catalogos WHERE business_id = ? AND tipo = 'documento_req' AND activo = 1 ORDER BY orden, id", B),
    q('SELECT COUNT(*) n FROM pm_proyecto_pms WHERE business_id = ? AND proyecto_id = ?'),
    q('SELECT COUNT(*) n FROM pm_oportunidad WHERE business_id = ? AND proyecto_id = ?'),
    q('SELECT COUNT(*) n FROM pm_financiera WHERE business_id = ? AND proyecto_id = ?'),
    q('SELECT COALESCE(SUM(presupuesto), 0) n FROM pm_costos WHERE business_id = ? AND proyecto_id = ?'),
    q('SELECT COUNT(*) n FROM pm_riesgos WHERE business_id = ? AND proyecto_id = ?'),
    q("SELECT COUNT(*) n, SUM(CASE WHEN avance >= 100 OR estado = 'hecha' THEN 1 ELSE 0 END) h FROM pm_tareas WHERE business_id = ? AND proyecto_id = ?"),
    q('SELECT COUNT(*) n FROM pm_recursos WHERE business_id = ? AND proyecto_id = ?'),
    q("SELECT COUNT(*) n, SUM(CASE WHEN estado IN ('aprobada','en_ejecucion','completada') THEN 1 ELSE 0 END) a FROM pm_ordenes WHERE business_id = ? AND proyecto_id = ?"),
    q("SELECT SUM(CASE WHEN estado <> 'no_aplica' THEN 1 ELSE 0 END) n, SUM(CASE WHEN estado = 'aprobado' THEN 1 ELSE 0 END) a FROM pm_entregables WHERE business_id = ? AND proyecto_id = ?"),
    q("SELECT COUNT(*) n, SUM(CASE WHEN estado IN ('solicitado','en_analisis') THEN 1 ELSE 0 END) pend FROM pm_cambios WHERE business_id = ? AND proyecto_id = ?"),
    q('SELECT COUNT(*) n FROM pm_beneficios WHERE business_id = ? AND proyecto_id = ?'),
    q('SELECT COUNT(*) n FROM pm_lecciones WHERE business_id = ? AND proyecto_id = ?'),
    all(c.env, 'SELECT * FROM pm_puertas WHERE business_id = ? AND proyecto_id = ? ORDER BY id DESC', B, p.id),
  ]);
  const faltan = {};
  const docs = (linea) => {
    const tiene = new Set(met.filter((m) => m.linea === linea).map((m) => m.n)), pide = req.filter((r) => r.fase === linea);
    faltan[`docs_${linea}`] = pide.filter((r) => !tiene.has(r.n)).map((r) => ({ nombre: r.nombre, tipo: r.detalle || 'DOC' }));
    if (pide.length) { const k = pide.length - faltan[`docs_${linea}`].length; return [k === pide.length, `${k} de ${pide.length} documentos requeridos`]; }
    return [tiene.size > 0, tiene.size ? `${tiene.size} documento(s)` : 'Sin documentos'];
  };
  const cuenta = (n, txt) => [n > 0, n ? `${n} ${txt}` : 'Sin registrar'];
  const estado = {
    datos: (() => { const falta = [!p.descripcion && 'descripción', !p.objetivo_general && 'objetivo general', !p.plataforma_id && 'plataforma', !p.distribucion && 'objetivo estratégico', !pms.n && 'PM'].filter(Boolean); return [!falta.length, falta.length ? `Falta: ${falta.join(', ')}` : 'Completos']; })(),
    ponderacion: [(p.peso_tiempo || 0) + (p.peso_costo || 0) + (p.peso_metodo || 0) === 100, `Tiempo ${p.peso_tiempo || 0}% · Costo ${p.peso_costo || 0}% · Método ${p.peso_metodo || 0}%`],
    docs_ideacion: docs('ideacion'), docs_factibilidad: docs('factibilidad'), docs_desarrollo: docs('desarrollo'), docs_cierre: docs('cierre'),
    oportunidad: cuenta(op.n, 'registro(s)'), financiera: cuenta(fin.n, 'evaluación(es)'),
    costo: [cos.n > 0, cos.n ? `Presupuesto $${Math.round(cos.n).toLocaleString('es-CO')}` : 'Sin presupuesto por mes'],
    riesgo: cuenta(rie.n, 'riesgo(s)'), planeacion: cuenta(tar.n, 'tarea(s)'), equipo: cuenta(rec.n, 'persona(s)'),
    ordenes: [ord.a > 0, ord.n ? `${ord.a || 0} de ${ord.n} aprobadas` : 'Sin órdenes'],
    avance: [tar.n > 0 && tar.h === tar.n, tar.n ? `${tar.h || 0} de ${tar.n} terminadas` : 'Sin cronograma'],
    entregables: [ent.n > 0 && ent.a === ent.n, ent.n ? `${ent.a || 0} de ${ent.n} aprobados` : 'Sin entregables'],
    cambios: [!cam.pend, cam.pend ? `${cam.pend} cambio(s) por decidir` : cam.n ? `${cam.n} cambio(s) decididos` : 'Sin cambios'],
    acta: [!!p.cierre_resultado, p.cierre_resultado ? 'Registrada' : 'Sin acta'],
    beneficios: cuenta(ben.n, 'beneficio(s)'), lecciones: cuenta(les.n, 'lección(es)'),
  };
  const no = parse(p.no_aplica, {});
  const actual = estadoFlujo(p);
  const etapas = RUTA.filter((e) => e !== 'terminado').map((e) => {
    const items = ITEMS.filter((x) => x[1] === e).map(([k, , nombre, seccion, opcional]) => ({ k, nombre, seccion, opcional, aplica: !(opcional && no[k] != null), motivo: no[k] ?? null, ok: estado[k][0], detalle: estado[k][1], faltan: faltan[k] || null }));
    const cuentan = items.filter((x) => x.aplica);
    return { etapa: e, nombre: ETAPA_NOMBRE[e], items, completos: cuentan.filter((x) => x.ok).length, total: cuentan.length };
  });
  const pendiente = puertas.find((x) => x.estado === 'pendiente') || null;
  return {
    proyecto: { id: p.id, codigo: p.codigo, nombre: p.nombre }, actual, actual_nombre: ESTADOS_FLUJO[actual]?.label || actual,
    en_ruta: RUTA.includes(actual), siguiente: RUTA.includes(actual) ? siguiente(actual) : null, etapas, no_aplica: no,
    pendiente: pendiente && { ...pendiente, resumen: parse(pendiente.resumen, null) },
    puertas: puertas.map((x) => ({ ...x, resumen: parse(x.resumen, null) })), nombres: ETAPA_NOMBRE,
  };
}

// La PMO define qué no aplica: { clave: motivo }. Lo obligatorio (datos, acta) no se puede quitar.
export async function definirAplica(c, pid, noAplica) {
  await exigirAprobar(c, 'qué aplica en un proyecto');
  const limpio = {};
  for (const [k, v] of Object.entries(noAplica || {})) {
    if (!ITEM[k]) throw new HttpError(400, `Ítem no válido: ${k}`);
    if (!ITEM[k][4]) throw new HttpError(400, `«${ITEM[k][2]}» siempre aplica`);
    limpio[k] = String(v || '').trim().slice(0, 300) || 'No aplica';
  }
  const p = await one(c.env, 'SELECT id, no_aplica FROM pm_proyectos WHERE id = ? AND business_id = ?', Number(pid) || 0, c.businessId);
  if (!p) throw new HttpError(404, 'Proyecto no encontrado');
  await c.env.DB.prepare('UPDATE pm_proyectos SET no_aplica = ?, updated_at = ? WHERE id = ? AND business_id = ?').bind(JSON.stringify(limpio), Date.now(), p.id, c.businessId).run();
  const antes = parse(p.no_aplica, {});
  const cambios = ITEMS.filter(([k]) => (k in antes) !== (k in limpio)).map(([k, , n]) => `${n}: ${k in limpio ? 'no aplica' : 'aplica'}`);
  if (cambios.length) await historial(c, p.id, `Definió qué aplica — ${cambios.join('; ')}`, 'bi-ui-checks');
  return limpio;
}

// El PM (o la PMO) pide pasar a la siguiente etapa; queda el resumen de lo que lleva la etapa en ese momento.
// anexos: claves de lo ya registrado en otras partes del proyecto (evaluación financiera, riesgos, planeación…) que el PM ancla a la solicitud
export async function solicitarPuerta(c, pid, nota, anexos = []) {
  const r = await ruta(c, pid);
  if (!r.siguiente) throw new HttpError(400, 'El proyecto está en pausa, cancelado o terminado: no hay etapa por aprobar');
  if (r.pendiente) throw new HttpError(409, `Ya hay una solicitud de paso a ${ETAPA_NOMBRE[r.pendiente.hacia]} esperando a la PMO`);
  const et = r.etapas.find((e) => e.etapa === r.actual);
  const todos = r.etapas.flatMap((e) => e.items);
  const ax = [...new Set(Array.isArray(anexos) ? anexos.map(String) : [])].map((k) => todos.find((x) => x.k === k)).filter((x) => x && x.aplica && x.ok)
    .map(({ k, nombre, detalle, seccion }) => ({ k, nombre, detalle, seccion }));
  const resumen = { completos: et.completos, total: et.total, items: et.items.map(({ k, nombre, aplica, motivo, ok, detalle }) => ({ k, nombre, aplica, motivo, ok, detalle })), anexos: ax };
  const t = Date.now(), autor = c.session?.name || c.session?.email || null;
  const x = await c.env.DB.prepare('INSERT INTO pm_puertas (business_id, proyecto_id, desde, hacia, estado, resumen, nota, solicitado_por, solicitado_nombre, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .bind(c.businessId, r.proyecto.id, r.actual, r.siguiente, 'pendiente', JSON.stringify(resumen), String(nota || '').trim().slice(0, 2000) || null, c.session?.user_id || null, autor, t, t).run();
  await historial(c, r.proyecto.id, `Solicitó pasar de ${ETAPA_NOMBRE[r.actual]} a ${ETAPA_NOMBRE[r.siguiente]} (${et.completos} de ${et.total} listos)`, 'bi-signpost-split');
  return { id: x.meta.last_row_id, desde: r.actual, hacia: r.siguiente, ...resumen };
}

// La PMO decide la puerta: si aprueba, el proyecto pasa de etapa (y al aprobar la solicitud puede dejar definido qué no aplica).
export async function decidirPuerta(c, id, { decision, nota, no_aplica }) {
  await exigirAprobar(c, 'el paso de etapa de un proyecto');
  const g = await one(c.env, 'SELECT * FROM pm_puertas WHERE id = ? AND business_id = ?', Number(id) || 0, c.businessId);
  if (!g) throw new HttpError(404, 'Solicitud de paso no encontrada');
  if (g.estado !== 'pendiente') throw new HttpError(400, 'Esta solicitud ya fue decidida');
  const p = await one(c.env, 'SELECT * FROM pm_proyectos WHERE id = ? AND business_id = ?', g.proyecto_id, c.businessId);
  if (estadoFlujo(p) !== g.desde) {
    await c.env.DB.prepare("UPDATE pm_puertas SET estado = 'anulada', updated_at = ? WHERE id = ?").bind(Date.now(), g.id).run();
    throw new HttpError(409, 'El proyecto ya cambió de etapa; la solicitud quedó anulada');
  }
  if (no_aplica && typeof no_aplica === 'object') await definirAplica(c, p.id, no_aplica);
  const t = Date.now(), quien = c.session?.name || c.session?.email || (c.origin === 'mcp' ? 'IA' : null);
  const stmts = [c.env.DB.prepare('UPDATE pm_puertas SET estado = ?, decision_por = ?, decision_en = ?, decision_nota = ?, updated_at = ? WHERE id = ?').bind(decision, quien, new Date(t).toISOString().slice(0, 10), nota, t, g.id)];
  if (decision === 'aprobado') {
    const dest = ESTADOS_FLUJO[g.hacia];
    const fase = { ideacion: 'inicio', factibilidad: 'planificacion', desarrollo: 'ejecucion', cierre: 'cierre', terminado: 'cierre' }[g.hacia];
    stmts.push(c.env.DB.prepare('UPDATE pm_proyectos SET estado = ?, etapa = COALESCE(?, etapa), fase = COALESCE(?, fase), updated_at = ? WHERE id = ? AND business_id = ?').bind(dest.estado, dest.etapa || null, fase, t, p.id, c.businessId));
  }
  await c.env.DB.batch(stmts);
  const txt = `${ETAPA_NOMBRE[g.desde]} → ${ETAPA_NOMBRE[g.hacia]}`;
  await historial(c, p.id, decision === 'aprobado' ? `La PMO aprobó el paso ${txt}${nota ? ` — ${nota}` : ''}` : `La PMO no aprobó el paso ${txt}: ${nota}`, decision === 'aprobado' ? 'bi-check2-circle' : 'bi-x-circle');
  await anotarDecision(c, { tipo: 'puerta', ref_id: g.id, proyecto_id: p.id, titulo: `${p.codigo} · ${p.nombre}: ${txt}`, decision, nota });
  return { titulo: `${p.codigo} · ${p.nombre}: ${txt}`, proyecto: p.id };
}

export async function puertasPendientes(c) {
  const rows = await all(c.env, "SELECT g.*, p.codigo, p.nombre FROM pm_puertas g JOIN pm_proyectos p ON p.id = g.proyecto_id AND p.business_id = g.business_id WHERE g.business_id = ? AND g.estado = 'pendiente'", c.businessId);
  return rows.map((g) => { const r = parse(g.resumen, { completos: 0, total: 0, items: [] }); const falta = r.items.filter((x) => x.aplica && !x.ok).map((x) => x.nombre.split(' (')[0]);
    return { tipo: 'puerta', id: g.id, proyecto_id: g.proyecto_id, codigo: g.codigo, titulo: g.desde === 'borrador' ? 'Solicitud del proyecto (pasa a Ideación)' : `Aprobación de ${ETAPA_NOMBRE[g.desde]} (pasa a ${ETAPA_NOMBRE[g.hacia]})`, detalle: `${r.completos} de ${r.total} listos${falta.length ? ` · falta: ${falta.join(', ')}` : ''}${r.anexos?.length ? ` · anexa: ${r.anexos.map((a) => a.nombre.split(' (')[0]).join(', ')}` : ''}${g.solicitado_nombre ? ` · pidió ${g.solicitado_nombre}` : ''}${g.nota ? ` · «${g.nota.slice(0, 120)}»` : ''}`,
      fecha: g.created_at ? new Date(g.created_at).toISOString().slice(0, 10) : null, desde: g.desde, hacia: g.hacia, resumen: r };
  });
}
