// Lógica común de PMO PMI: permisos por proyecto (varios PM), indicadores (valor ganado y salud tiempo·costo·método),
// alertas del portafolio, evaluación financiera (VPN, TIR, payback) e historial de cada proyecto.
import { HttpError } from './http.js';
import { all, one, today } from './crud.js';

export const ESTADOS = ['propuesta', 'aprobado', 'en_ejecucion', 'en_pausa', 'cerrado', 'cancelado'];
export const FASES = ['inicio', 'planificacion', 'ejecucion', 'control', 'cierre'];
export const ACTIVOS = ['aprobado', 'en_ejecucion', 'en_pausa'];
// Flujo del programa original: un proyecto activo va por etapas (puertas); cada una pide su documentación
export const ETAPAS = ['ideacion', 'factibilidad', 'desarrollo', 'escalamiento', 'cierre'];
export const LINEAS = ['ideacion', 'factibilidad', 'desarrollo', 'cierre', 'cambios'];
export const DISTRIBUCION = ['Fortalecer', 'Crecer', 'Transformar'];
// Estado que se ve y se elige en la lista (como el original) ↔ estado + etapa guardados
export const ESTADOS_FLUJO = {
  borrador: { estado: 'propuesta', label: 'Borrador' },
  ideacion: { estado: 'en_ejecucion', etapa: 'ideacion', label: 'Ideación' },
  factibilidad: { estado: 'en_ejecucion', etapa: 'factibilidad', label: 'Factibilidad' },
  desarrollo: { estado: 'en_ejecucion', etapa: 'desarrollo', label: 'Desarrollo' },
  escalamiento: { estado: 'en_ejecucion', etapa: 'escalamiento', label: 'Escalamiento' },
  cierre: { estado: 'en_ejecucion', etapa: 'cierre', label: 'Cierre' },
  pausa: { estado: 'en_pausa', label: 'Pausa' },
  cancelado: { estado: 'cancelado', label: 'Cancelado' },
  terminado: { estado: 'cerrado', label: 'Terminado' },
};
export function estadoFlujo(p) {
  if (p.estado === 'propuesta') return 'borrador';
  if (p.estado === 'en_pausa') return 'pausa';
  if (p.estado === 'cancelado') return 'cancelado';
  if (p.estado === 'cerrado') return 'terminado';
  return ETAPAS.includes(p.etapa) ? p.etapa : 'ideacion';
}
export const esManager = (c) => ['owner', 'admin'].includes(c.role);
export const parse = (s, d) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };
const r1 = (n) => Math.round(n * 10) / 10;
const dias = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);

// ---------- permisos ----------
// El propietario y los administradores editan todo. El personal (PM) edita los proyectos donde figura como PM;
// un PM puede sumar a otro PM a su proyecto (así un proyecto tiene varios PM).
export async function esPM(c, proyectoId) {
  return !!(await one(c.env, 'SELECT 1 FROM pm_proyecto_pms WHERE business_id = ? AND proyecto_id = ? AND user_id = ?', c.businessId, proyectoId, c.session?.user_id));
}
export async function puedeEditar(c, proyectoId) {
  if (esManager(c)) return true;
  return esPM(c, proyectoId);
}
export async function exigirEditar(c, proyectoId) {
  const p = await one(c.env, 'SELECT id, nombre FROM pm_proyectos WHERE id = ? AND business_id = ?', Number(proyectoId) || 0, c.businessId);
  if (!p) throw new HttpError(404, 'Proyecto no encontrado');
  if (!(await puedeEditar(c, p.id))) throw new HttpError(403, 'Solo los PM de este proyecto, el propietario o un administrador pueden cambiarlo');
  return p;
}
// Ids de los proyectos que esta persona puede editar (null = todos)
export async function editables(c) {
  if (esManager(c)) return null;
  return new Set((await all(c.env, 'SELECT proyecto_id FROM pm_proyecto_pms WHERE business_id = ? AND user_id = ?', c.businessId, c.session?.user_id)).map((r) => r.proyecto_id));
}

// ---------- roles de la Oficina PMO ----------
// Además del acceso (propietario / administrador / personal), cada persona tiene un rol PMO. Los roles de gobierno
// (aprueban en la central) deciden proyectos, órdenes de ejecución, cambios, entregables, documentos y cierres.
export const ROLES_PMO = {
  sponsor: 'Patrocinador (sponsor)', comite: 'Comité directivo', director_pmo: 'Director de la PMO', gerente_portafolio: 'Gerente de portafolio',
  gerente_programa: 'Gerente de programa', pm: 'Gerente de proyecto (PM)', coordinador: 'Coordinador de proyecto', analista_pmo: 'Analista PMO',
  administrador_pmo: 'Administrador PMO', planificador: 'Planificador (scheduler)', calidad: 'Responsable de calidad', duenio_producto: 'Dueño de producto',
  scrum_master: 'Scrum master / facilitador', miembro_equipo: 'Miembro del equipo', interesado: 'Interesado (stakeholder)',
};
export const APROBADORES = ['sponsor', 'comite', 'director_pmo', 'gerente_portafolio', 'gerente_programa'];
export async function rolPmo(c) {
  if (!c.session?.user_id) return null;
  if (c._rolPmo !== undefined) return c._rolPmo;
  return (c._rolPmo = (await one(c.env, 'SELECT rol FROM pm_miembros WHERE business_id = ? AND user_id = ?', c.businessId, c.session.user_id))?.rol || null);
}
export async function puedeAprobar(c) { return esManager(c) || APROBADORES.includes(await rolPmo(c)); }
export async function exigirAprobar(c, que = 'esto') {
  if (!(await puedeAprobar(c))) throw new HttpError(403, `Aprobar ${que} es de la dirección de la PMO: propietario, administrador, sponsor, comité, director de la PMO o gerente de portafolio/programa`);
}
// Deja la decisión en la bitácora de la central de aprobaciones
export async function anotarDecision(c, { tipo, ref_id, proyecto_id = null, titulo, decision, nota = null }) {
  try {
    await c.env.DB.prepare('INSERT INTO pm_aprobaciones (business_id, tipo, ref_id, proyecto_id, titulo, decision, nota, user_id, autor, rol, ts) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .bind(c.businessId, tipo, ref_id, proyecto_id, String(titulo || '').slice(0, 200), decision, nota, c.session?.user_id || null, c.session?.name || c.session?.email || (c.origin === 'mcp' ? 'IA' : null),
        esManager(c) ? c.role : await rolPmo(c), Date.now()).run();
  } catch (e) { console.error('aprobaciones', e.message); }
}

// ---------- historial (línea de tiempo de la ficha 360) ----------
export async function historial(c, proyectoId, texto, icono = 'bi-dot') {
  try {
    await c.env.DB.prepare('INSERT INTO pm_historial (business_id, proyecto_id, ts, user_id, autor, icono, texto) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(c.businessId, proyectoId, Date.now(), c.session?.user_id || null, c.session?.name || c.session?.email || (c.origin === 'mcp' ? 'IA' : null), icono, String(texto).slice(0, 300)).run();
  } catch (e) { console.error('historial', e.message); }
}

// Entidad hija de un proyecto para lib/crud.js: solo los PM del proyecto (o owner/admin) crean, editan y borran;
// cada cambio queda en la línea de tiempo del proyecto.
export function hija(def) {
  const titulo = (row) => (def.title && row?.[def.title] ? ` «${String(row[def.title]).slice(0, 60)}»` : '');
  return {
    ...def,
    refs: { proyecto_id: 'pm_proyectos', ...(def.refs || {}) },
    crear: 'tenant', borrar: 'tenant',
    async beforeCreate(c, row, body) { await exigirEditar(c, row.proyecto_id); await def.beforeCreate?.(c, row, body); },
    async afterCreate(c, id, row) { await historial(c, row.proyecto_id, `Agregó ${def.label}${titulo(row)}`, def.icono); await def.afterCreate?.(c, id, row); },
    async beforeUpdate(c, row, before) {
      await exigirEditar(c, before.proyecto_id);
      if (row.proyecto_id && row.proyecto_id !== before.proyecto_id) await exigirEditar(c, row.proyecto_id);
      await def.beforeUpdate?.(c, row, before);
    },
    async afterUpdate(c, id, row, before) {
      const cambio = row.estado && row.estado !== before.estado ? ` → ${String(row.estado).replace(/_/g, ' ')}` : '';
      await historial(c, before.proyecto_id, `Actualizó ${def.label}${titulo({ ...before, ...row })}${cambio}`, def.icono);
      await def.afterUpdate?.(c, id, row, before);
    },
    async beforeDelete(c, before) { await exigirEditar(c, before.proyecto_id); await def.beforeDelete?.(c, before); },
    async afterDelete(c, before) { await historial(c, before.proyecto_id, `Borró ${def.label}${titulo(before)}`, 'bi-trash'); await def.afterDelete?.(c, before); },
  };
}

// ---------- evaluación financiera ----------
export function finanzas(inversion, tasaPct, flujos) {
  const r = Number(tasaPct) / 100, f = (flujos || []).map(Number).filter((x) => Number.isFinite(x));
  const vpnA = (tasa) => -inversion + f.reduce((s, x, i) => s + x / (1 + tasa) ** (i + 1), 0);
  const vpn = Math.round(vpnA(r));
  // TIR por bisección (si hay cambio de signo)
  let tir = null;
  if (inversion > 0 && f.some((x) => x > 0)) {
    let lo = -0.99, hi = 10;
    if (vpnA(lo) * vpnA(hi) < 0) {
      for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (vpnA(lo) * vpnA(mid) <= 0) hi = mid; else lo = mid; }
      tir = r1(((lo + hi) / 2) * 100);
    }
  }
  // Payback simple en años (con fracción)
  let payback = null, acum = -inversion;
  for (let i = 0; i < f.length; i++) {
    const antes = acum; acum += f[i];
    if (acum >= 0 && f[i] > 0) { payback = r1(i + (-antes) / f[i]); break; }
  }
  if (inversion <= 0) payback = 0;
  const vpBeneficios = f.reduce((s, x, i) => s + x / (1 + r) ** (i + 1), 0);
  return { vpn, tir, payback, beneficio_costo: inversion > 0 ? Math.round((vpBeneficios / inversion) * 100) / 100 : null };
}

// ---------- indicadores ----------
// Por proyecto: avance real (tareas ponderadas por duración) contra planeado a hoy, valor ganado (PV, EV, AC, SPI, CPI),
// cumplimiento de la metodología (entregables aprobados), salud ponderada (tiempo·costo·método) y semáforo.
export async function indicadores(env, businessId, soloId = null) {
  const hoy = today(), mesHoy = hoy.slice(0, 7);
  const w = soloId ? ' AND proyecto_id = ?' : '';
  const a = soloId ? [businessId, soloId] : [businessId];
  const [proys, tareas, costos, ents, riesgos, cambios, auds, mets] = await Promise.all([
    all(env, `SELECT * FROM pm_proyectos WHERE business_id = ?${soloId ? ' AND id = ?' : ''}`, ...a),
    all(env, `SELECT proyecto_id, nombre, inicio, fin, avance, estado, hito FROM pm_tareas WHERE business_id = ?${w}`, ...a),
    all(env, `SELECT proyecto_id, mes, SUM(presupuesto) p, SUM(ejecutado) e FROM pm_costos WHERE business_id = ?${w} GROUP BY proyecto_id, mes`, ...a),
    all(env, `SELECT proyecto_id, estado, calidad, fecha_compromiso FROM pm_entregables WHERE business_id = ?${w}`, ...a),
    all(env, `SELECT proyecto_id, probabilidad, impacto, estado FROM pm_riesgos WHERE business_id = ?${w}`, ...a),
    all(env, `SELECT proyecto_id, estado FROM pm_cambios WHERE business_id = ?${w}`, ...a),
    all(env, `SELECT proyecto_id, estado FROM pm_auditorias WHERE business_id = ?${w}`, ...a),
    all(env, `SELECT proyecto_id, AVG(calificacion) prom, COUNT(*) n FROM pm_metodo WHERE business_id = ?${w} GROUP BY proyecto_id`, ...a),
  ]);
  const MET = new Map(mets.map((m) => [m.proyecto_id, m]));
  const by = (rows) => { const m = new Map(); for (const r of rows) { if (!m.has(r.proyecto_id)) m.set(r.proyecto_id, []); m.get(r.proyecto_id).push(r); } return m; };
  const T = by(tareas), C = by(costos), E = by(ents), R = by(riesgos), K = by(cambios), A = by(auds);
  const out = new Map();
  for (const p of proys) {
    const ts = (T.get(p.id) || []).filter((t) => t.inicio && t.fin);
    let peso = 0, real = 0, plan = 0;
    for (const t of ts) {
      const d = Math.max(1, dias(t.inicio, t.fin) + 1);
      const trans = hoy < t.inicio ? 0 : hoy >= t.fin ? 1 : (dias(t.inicio, hoy) + 1) / d;
      peso += d; real += d * (t.estado === 'hecha' ? 100 : t.avance) / 100; plan += d * trans;
    }
    let avReal = peso ? real / peso : null, avPlan = peso ? plan / peso : null;
    if (avPlan == null && p.fecha_inicio && p.fecha_fin) {
      const d = Math.max(1, dias(p.fecha_inicio, p.fecha_fin));
      avPlan = hoy < p.fecha_inicio ? 0 : hoy >= p.fecha_fin ? 1 : dias(p.fecha_inicio, hoy) / d;
    }
    const cs = C.get(p.id) || [];
    const presPlan = cs.reduce((s, x) => s + x.p, 0);
    const bac = presPlan || p.presupuesto || 0;
    const ac = cs.reduce((s, x) => s + x.e, 0);
    const pv = presPlan ? cs.filter((x) => x.mes <= mesHoy).reduce((s, x) => s + x.p, 0) : bac * (avPlan ?? 0);
    const ev = bac * (avReal ?? 0);
    const spi = avPlan ? (avReal ?? 0) / avPlan : null;
    const cpi = ac > 0 ? ev / ac : null;
    const es = (E.get(p.id) || []).filter((x) => x.estado !== 'no_aplica');
    const aprob = es.filter((x) => x.estado === 'aprobado').length;
    // Método: con documentos por etapa (flujo del original) es el promedio de su calificación; si no, la proporción de entregables aprobados
    const met = MET.get(p.id);
    const metodo = met?.n ? met.prom / 100 : es.length ? aprob / es.length : null;
    const sTiempo = spi == null ? 100 : Math.min(1, spi) * 100;
    const sCosto = cpi == null ? (bac && ac > bac ? 60 : 100) : Math.min(1, cpi) * 100;
    const sMetodo = metodo == null ? 100 : Math.min(100, (metodo / Math.max(0.05, avPlan ?? 1)) * 100);
    const pesos = (p.peso_tiempo || 0) + (p.peso_costo || 0) + (p.peso_metodo || 0) || 100;
    const salud = Math.round((sTiempo * p.peso_tiempo + sCosto * p.peso_costo + sMetodo * p.peso_metodo) / pesos);
    const rs = R.get(p.id) || [];
    const riesgosAltos = rs.filter((x) => x.estado !== 'cerrado' && x.probabilidad * x.impacto >= 15).length;
    const tareasVencidas = (T.get(p.id) || []).filter((t) => t.fin && t.fin < hoy && t.estado !== 'hecha').length;
    const entVencidos = (E.get(p.id) || []).filter((x) => x.fecha_compromiso && x.fecha_compromiso < hoy && !['aprobado', 'no_aplica'].includes(x.estado)).length;
    const cambiosPend = (K.get(p.id) || []).filter((x) => ['solicitado', 'en_analisis'].includes(x.estado)).length;
    const audAbiertas = (A.get(p.id) || []).filter((x) => x.estado === 'con_hallazgos').length;
    const activo = ACTIVOS.includes(p.estado);
    out.set(p.id, {
      avance_real: avReal == null ? null : Math.round(avReal * 100), avance_plan: avPlan == null ? null : Math.round(avPlan * 100),
      bac: Math.round(bac), pv: Math.round(pv), ev: Math.round(ev), ac: Math.round(ac),
      spi: spi == null ? null : Math.round(spi * 100) / 100, cpi: cpi == null ? null : Math.round(cpi * 100) / 100,
      eac: cpi ? Math.round(bac / cpi) : Math.round(bac), metodo: metodo == null ? null : Math.round(metodo * 100),
      // Desempeño como en el original: % de método, costo y tiempo; el global (calificación del proyecto y de su PM) pondera los tres
      // con la ponderación que se escogió al crear el proyecto (p. ej. Tiempo 30 · Costo 30 · Método 40). «Ninguno» = no se califica.
      p_metodo: metodo == null ? null : Math.round(Math.min(1, metodo) * 100), p_costo: Math.round(sCosto), p_tiempo: Math.round(sTiempo),
      p_global: (() => { const w = (p.peso_tiempo || 0) + (p.peso_costo || 0) + (p.peso_metodo || 0); if (!w) return null; const pm = metodo == null ? sMetodo : Math.min(1, metodo) * 100; return Math.round((pm * (p.peso_metodo || 0) + sCosto * (p.peso_costo || 0) + sTiempo * (p.peso_tiempo || 0)) / w); })(),
      pesos: { tiempo: p.peso_tiempo || 0, costo: p.peso_costo || 0, metodo: p.peso_metodo || 0 },
      medible: (T.get(p.id) || []).length > 0 || cs.length > 0 || !!met?.n,
      entregables: es.length, aprobados: aprob,
      salud: activo ? salud : null, semaforo: !activo ? 'gris' : salud >= 90 ? 'verde' : salud >= 70 ? 'amarillo' : 'rojo',
      riesgos_abiertos: rs.filter((x) => x.estado !== 'cerrado').length, riesgos_altos: riesgosAltos,
      tareas_vencidas: tareasVencidas, entregables_vencidos: entVencidos, cambios_pendientes: cambiosPend, auditorias_abiertas: audAbiertas,
      sobrecosto: bac > 0 && ac > bac,
    });
  }
  return out;
}

// Alertas del portafolio: lo que necesita atención hoy (para el tablero, el Inicio y la IA)
export function alertas(proys, ind) {
  const out = [];
  for (const p of proys) {
    const i = ind.get(p.id);
    if (!i || !ACTIVOS.includes(p.estado)) continue;
    const ruta = `/staff/proyectos.html#p=${p.id}`;
    if (i.semaforo === 'rojo') out.push({ nivel: 'urgente', icono: 'bi-exclamation-octagon', texto: `${p.codigo} · salud ${i.salud}%: revisa tiempo, costo y entregables`, ruta, proyecto_id: p.id });
    if (i.sobrecosto) out.push({ nivel: 'urgente', icono: 'bi-cash-stack', texto: `${p.codigo} superó su presupuesto`, ruta, proyecto_id: p.id });
    if (i.riesgos_altos) out.push({ nivel: 'urgente', icono: 'bi-shield-exclamation', texto: `${p.codigo}: ${i.riesgos_altos} riesgo(s) alto(s) sin cerrar`, ruta: `/staff/control.html#p=${p.id}`, proyecto_id: p.id });
    if (i.tareas_vencidas) out.push({ nivel: 'aviso', icono: 'bi-calendar-x', texto: `${p.codigo}: ${i.tareas_vencidas} tarea(s) vencida(s)`, ruta: `/staff/ejecucion.html#p=${p.id}`, proyecto_id: p.id });
    if (i.entregables_vencidos) out.push({ nivel: 'aviso', icono: 'bi-file-earmark-x', texto: `${p.codigo}: ${i.entregables_vencidos} entregable(s) atrasado(s)`, ruta: `/staff/ejecucion.html#p=${p.id}`, proyecto_id: p.id });
    if (i.cambios_pendientes) out.push({ nivel: 'aviso', icono: 'bi-arrow-left-right', texto: `${p.codigo}: ${i.cambios_pendientes} solicitud(es) de cambio por decidir`, ruta: `/staff/control.html#p=${p.id}`, proyecto_id: p.id });
    if (i.auditorias_abiertas) out.push({ nivel: 'aviso', icono: 'bi-clipboard-check', texto: `${p.codigo}: auditoría con hallazgos abiertos`, ruta: `/staff/control.html#p=${p.id}`, proyecto_id: p.id });
    if (p.fecha_fin && p.fecha_fin < today()) out.push({ nivel: 'aviso', icono: 'bi-hourglass-bottom', texto: `${p.codigo} pasó su fecha de fin (${p.fecha_fin}) y sigue abierto`, ruta, proyecto_id: p.id });
  }
  return out.sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === 'urgente' ? -1 : 1));
}

// Puntaje de priorización 0..100 con los criterios de Configuración (peso %) y puntajes 1..5 del proyecto
export function prioridad(criterios, puntajes) {
  const cs = criterios.filter((c) => c.activo);
  const total = cs.reduce((s, c) => s + (c.peso || 0), 0);
  if (!total) return null;
  return Math.round(cs.reduce((s, c) => s + (c.peso || 0) * (Number(puntajes?.[c.id]) || 0) / 5, 0) / total * 1000) / 10;
}

// Catálogos iniciales de la PMO (se crean la primera vez que el negocio abre la app)
export const CATALOGO_INICIAL = [
  ['plataforma', 'Operaciones'], ['plataforma', 'Tecnología'], ['plataforma', 'Comercial'],
  ['area', 'Ingeniería'], ['area', 'Finanzas'], ['area', 'Talento humano'],
  ['tipo_inversion', 'Productividad o mejora', 'Eficiencia y productividad'], ['tipo_inversion', 'Inversión radical', 'Nuevo negocio, producto o tecnología'],
  ['tipo_inversion', 'Capacidad vs. demanda', 'Amplía capacidad para atender la demanda'], ['tipo_inversion', 'Sostenimiento de negocio', 'Mantiene la operación'],
  ['categoria_riesgo', 'Técnico'], ['categoria_riesgo', 'Financiero'], ['categoria_riesgo', 'Cronograma'],
  ['categoria_riesgo', 'Proveedores'], ['categoria_riesgo', 'Legal y regulatorio'], ['categoria_riesgo', 'Personas'],
  ['criterio', 'Retorno financiero', null, 35], ['criterio', 'Urgencia', null, 25],
  ['criterio', 'Riesgo (menor es mejor)', null, 20], ['criterio', 'Capacidad para ejecutarlo', null, 20],
  ['plantilla', 'Acta de constitución (Project Charter)', null, null, 'inicio'], ['plantilla', 'Registro de interesados', null, null, 'inicio'],
  ['plantilla', 'Plan de gestión del proyecto', null, null, 'planificacion'], ['plantilla', 'EDT / alcance detallado', null, null, 'planificacion'],
  ['plantilla', 'Cronograma línea base', null, null, 'planificacion'], ['plantilla', 'Presupuesto línea base', null, null, 'planificacion'],
  ['plantilla', 'Matriz de riesgos', null, null, 'planificacion'], ['plantilla', 'Plan de comunicaciones', null, null, 'planificacion'],
  ['plantilla', 'Informe de avance', null, null, 'ejecucion'], ['plantilla', 'Actas de reunión', null, null, 'ejecucion'],
  ['plantilla', 'Control de cambios', null, null, 'control'], ['plantilla', 'Informe de desempeño', null, null, 'control'],
  ['plantilla', 'Acta de cierre y aceptación', null, null, 'cierre'], ['plantilla', 'Lecciones aprendidas', null, null, 'cierre'],
];
// Documentación necesaria por etapa (como en el programa original) y tipos de riesgo «Durante el proyecto»: se agregan también a negocios que ya existían
export const CATALOGO_FLUJO = [
  ['documento_req', 'Acta de reunión', 'DOC', null, 'ideacion'],
  ['documento_req', 'Acta de reunión', 'DOC', null, 'factibilidad'],
  ['documento_req', 'Acta de reunión', 'DOC', null, 'desarrollo'],
  ['documento_req', 'Acta de reunión', 'DOC', null, 'cierre'],
  ['documento_req', 'Presentación puerta 1', 'PPT', null, 'ideacion'],
  ['documento_req', 'Plan de proyecto', 'DOC', null, 'ideacion'],
  ['documento_req', 'Documento de alcance', 'DOC', null, 'ideacion'],
  ['documento_req', 'Mapa de actores', 'DOC', null, 'ideacion'],
  ['documento_req', 'Gestión de riesgos', 'DOC', null, 'ideacion'],
  ['documento_req', 'Presupuesto preliminar', 'XLSX', null, 'ideacion'],
  ['documento_req', 'Análisis de mercado', 'XLSX', null, 'ideacion'],
  ['documento_req', 'Estudio de viabilidad técnica', 'DOC', null, 'factibilidad'],
  ['documento_req', 'Informe de factibilidad', 'DOC', null, 'factibilidad'],
  ['documento_req', 'Evaluación de riesgos', 'DOC', null, 'factibilidad'],
  ['documento_req', 'Proyección financiera', 'XLSX', null, 'factibilidad'],
  ['documento_req', 'Análisis de costos', 'XLSX', null, 'factibilidad'],
  ['documento_req', 'Presentación a stakeholders', 'PPT', null, 'factibilidad'],
  ['documento_req', 'Especificaciones detalladas', 'DOC', null, 'desarrollo'],
  ['documento_req', 'Cronograma de desarrollo', 'XLSX', null, 'desarrollo'],
  ['documento_req', 'Plan de pruebas', 'DOC', null, 'desarrollo'],
  ['documento_req', 'Manual de usuario', 'DOC', null, 'desarrollo'],
  ['documento_req', 'Presentación de avance', 'PPT', null, 'desarrollo'],
  ['documento_req', 'Reporte de incidencias', 'XLSX', null, 'desarrollo'],
  ['documento_req', 'Acta de cierre', 'DOC', null, 'cierre'],
  ['documento_req', 'Informe de cierre', 'DOC', null, 'cierre'],
  ['documento_req', 'Lecciones aprendidas', 'DOC', null, 'cierre'],
  ['documento_req', 'Acta de entrega a operación', 'DOC', null, 'cierre'],
  ['documento_req', 'Gestión del cambio', 'DOC', null, 'cambios'],
  ['tipo_riesgo', 'Los ejecutivos no apoyan el proyecto', 'Apoyo Ejecutivo'],
  ['tipo_riesgo', 'Los ejecutivos no están comprometidos con el proyecto', 'Apoyo Ejecutivo'],
  ['tipo_riesgo', 'El conflicto entre los ejecutivos interesados interrumpe/afecta el proyecto', 'Apoyo Ejecutivo'],
  ['tipo_riesgo', 'La rotación de ejetuctivos afecta el proyecto', 'Apoyo Ejecutivo'],
  ['tipo_riesgo', 'El alcance está mal definido', 'Alcance'],
  ['tipo_riesgo', 'El arrastre/aumento del alcance infla el alcance', 'Alcance'],
  ['tipo_riesgo', 'El Project Manager infla el alcance del proyecto', 'Alcance'],
  ['tipo_riesgo', 'Las estimaciones son inexactas', 'Alcance'],
  ['tipo_riesgo', 'Las dependencias son inexactas', 'Alcance'],
  ['tipo_riesgo', 'Las actividades están faltando desde el alcance', 'Alcance'],
  ['tipo_riesgo', 'Los presupuestos del costo son inexactos', 'Gestión del Costo'],
  ['tipo_riesgo', 'Precios de materia prima variables', 'Gestión del Costo'],
  ['tipo_riesgo', 'Tasa de cambio variable', 'Gestión del Costo'],
  ['tipo_riesgo', 'Sobrecarga en la Gestión de Cambios', 'Gestión del Costo'],
  ['tipo_riesgo', 'Conflicto de los interesados sobre los cambios propuestos', 'Gestión del Costo'],
  ['tipo_riesgo', 'Percepciones de que un proyecto falló debido a cambios', 'Gestión del Costo'],
  ['tipo_riesgo', 'Falta de un sistema de Gestión de Cambio', 'Gestión del Costo'],
  ['tipo_riesgo', 'Falta de un proceso de Gestión de Cambio', 'Gestión del Costo'],
  ['tipo_riesgo', 'Falta de un Comité de Gestión de Cambios', 'Gestión del Costo'],
  ['tipo_riesgo', 'Prioridades de cambio incorrectas', 'Gestión del Costo'],
  ['tipo_riesgo', 'Baja calidad de las solicitudes de cambio', 'Gestión del Costo'],
  ['tipo_riesgo', 'Las solicitudes de cambio entran en conflicto con los requisitos', 'Gestión del Costo'],
  ['tipo_riesgo', 'Los interesados no están comprometidos', 'Partes interesadas'],
  ['tipo_riesgo', 'Los interesados tienen expectativas imprecisas o no están bien definidas', 'Partes interesadas'],
  ['tipo_riesgo', 'Rotación de las partes interesadas', 'Partes interesadas'],
  ['tipo_riesgo', 'Las partes interesadas no apoyan el proyecto', 'Partes interesadas'],
  ['tipo_riesgo', 'Conflicto de partes interesadas', 'Partes interesadas'],
  ['tipo_riesgo', 'Las entradas del proceso son de baja calidad', 'Partes interesadas'],
  ['tipo_riesgo', 'El equipo del proyecto entiende mal los requisitos', 'Comunicación'],
  ['tipo_riesgo', 'Elevada comunicación', 'Comunicación'],
  ['tipo_riesgo', 'Baja comunicación', 'Comunicación'],
  ['tipo_riesgo', 'Los usuarios tienen expectativas imprecisas', 'Comunicación'],
  ['tipo_riesgo', 'Las personas afectadas no se mantienen informadas', 'Comunicación'],
];
export async function asegurarCatalogo(env, businessId) {
  const tipos = new Set((await all(env, 'SELECT DISTINCT tipo FROM pm_catalogos WHERE business_id = ?', businessId)).map((x) => x.tipo));
  const faltan = [...(tipos.size ? [] : CATALOGO_INICIAL), ...CATALOGO_FLUJO.filter(([tipo]) => !tipos.has(tipo))];
  if (!faltan.length) return;
  const t = Date.now();
  await env.DB.batch(faltan.map(([tipo, nombre, detalle = null, peso = null, fase = null], i) =>
    env.DB.prepare('INSERT INTO pm_catalogos (business_id, tipo, nombre, detalle, peso, fase, orden, activo, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)')
      .bind(businessId, tipo, nombre, detalle, peso, fase, i, t, t)));
}

// ---------- Priorización automática ----------
// Cuatro criterios se califican solos (0–5) con la información del proyecto; los demás (p. ej. Alineación estratégica) los califica la PMO.
//   Retorno financiero  ← última evaluación financiera (TIR anual; payback más largo que el periodo = 1)
//   Urgencia            ← riesgo de oportunidad perdida más alto (nivel 0–100 = probabilidad × impacto)
//   Riesgo (menor mejor)← riesgos abiertos y riesgos altos del proyecto
//   Capacidad           ← tiene PM, carga de sus PM (proyectos activos), equipo o cronograma y si va atrasado (SPI)
export const CRITERIOS_AUTO = [['retorno', /retorno|financ/i], ['urgencia', /urgen/i], ['riesgo', /riesgo/i], ['capacidad', /capacidad|ejecu/i]];
export const autoDe = (nombre) => CRITERIOS_AUTO.find(([, re]) => re.test(nombre || ''))?.[0] || null;

export async function puntajesAuto(env, businessId, proys, ind) {
  const B = businessId;
  const [fin, opo, pms, rec, tar] = await Promise.all([
    all(env, 'SELECT proyecto_id, tir, vpn, payback_meses, periodo_meses FROM pm_financiera WHERE business_id = ? ORDER BY fecha DESC, id DESC', B),
    all(env, 'SELECT proyecto_id, MAX(nivel) nivel FROM pm_oportunidad WHERE business_id = ? GROUP BY proyecto_id', B),
    all(env, 'SELECT proyecto_id, user_id FROM pm_proyecto_pms WHERE business_id = ?', B),
    all(env, 'SELECT proyecto_id, COUNT(*) n FROM pm_recursos WHERE business_id = ? GROUP BY proyecto_id', B),
    all(env, 'SELECT proyecto_id, COUNT(*) n FROM pm_tareas WHERE business_id = ? GROUP BY proyecto_id', B),
  ]);
  const F = new Map(); for (const f of fin) if (!F.has(f.proyecto_id)) F.set(f.proyecto_id, f);
  const O = new Map(opo.map((x) => [x.proyecto_id, x.nivel]));
  const R = new Map(rec.map((x) => [x.proyecto_id, x.n])), T = new Map(tar.map((x) => [x.proyecto_id, x.n]));
  const activos = new Set(proys.filter((p) => ACTIVOS.includes(p.estado) || p.estado === 'propuesta').map((p) => p.id));
  const carga = new Map(); for (const x of pms) if (activos.has(x.proyecto_id)) carga.set(x.user_id, (carga.get(x.user_id) || 0) + 1);
  const pmsDe = new Map(); for (const x of pms) { if (!pmsDe.has(x.proyecto_id)) pmsDe.set(x.proyecto_id, []); pmsDe.get(x.proyecto_id).push(x.user_id); }
  const out = new Map();
  for (const p of proys) {
    const r = {};
    const f = F.get(p.id);
    if (f) {
      const v = f.payback_meses && f.periodo_meses && f.payback_meses > f.periodo_meses ? 1 : f.tir == null ? (f.vpn > 0 ? 2 : 1) : f.tir >= 50 ? 5 : f.tir >= 30 ? 4 : f.tir >= 15 ? 3 : f.tir > 0 ? 2 : 1;
      r.retorno = [v, `TIR ${f.tir ?? '—'}% · payback ${f.payback_meses ?? '—'} de ${f.periodo_meses ?? '—'} meses`];
    } else r.retorno = [null, 'Sin evaluación financiera'];
    const n = O.get(p.id);
    r.urgencia = n == null ? [null, 'Sin riesgo de oportunidad perdida'] : [n >= 60 ? 5 : n >= 40 ? 4 : n >= 20 ? 3 : n > 0 ? 2 : 1, `Oportunidad perdida: nivel ${n}`];
    const i = ind.get(p.id) || {}, ab = i.riesgos_abiertos || 0, al = i.riesgos_altos || 0;
    r.riesgo = [al >= 2 ? 1 : al === 1 ? 2 : ab >= 5 ? 3 : ab >= 1 ? 4 : 5, ab ? `${ab} riesgo(s) abierto(s), ${al} alto(s)` : 'Sin riesgos abiertos'];
    const us = pmsDe.get(p.id) || [];
    if (!us.length) r.capacidad = [1, 'Sin PM asignado'];
    else {
      const c = Math.min(...us.map((u) => carga.get(u) || 0)), motivos = [`PM con ${c} proyecto(s) activos`];
      let v = 5;
      if (c > 8) v -= 2; else if (c > 5) v -= 1;
      if (!R.get(p.id) && !T.get(p.id)) { v -= 1; motivos.push('sin equipo ni cronograma'); }
      if (i.spi != null && i.spi < 0.9) { v -= 1; motivos.push(`atrasado (SPI ${i.spi})`); }
      r.capacidad = [Math.max(1, v), motivos.join(' · ')];
    }
    out.set(p.id, r);
  }
  return out;
}

// Iniciales de 3 letras: las guardadas en Equipo (pm_miembros.iniciales) o, si no hay, de su nombre
//   «Isabella Posada Uribe» → IPU · «Felipe Mejía» → FME · «Ana» → ANA
export function iniciales3(nombre) {
  const w = String(nombre || '').split('@')[0].normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  if (!w.length) return '???';
  if (w.length >= 3) return w[0][0] + w[1][0] + w[2][0];
  if (w.length === 2) return (w[0][0] + w[1].slice(0, 2)).padEnd(3, 'X');
  return w[0].slice(0, 3).padEnd(3, 'X');
}
export const INICIALES_SQL = '(SELECT iniciales FROM pm_miembros mm WHERE mm.business_id = ? AND mm.user_id = u.id)';
