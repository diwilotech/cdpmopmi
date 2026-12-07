// Datos de la PMO de demostración, por pasos cortos (en el plan gratuito de Workers cada petición tiene un tope de consultas y CPU).
// La usan el botón «Cargar demo» (src/api/ejemplo.js, con llamar()) y el seed local (scripts/seed-ejemplo.mjs, por HTTP).
// api(ruta, metodo, cuerpo) → respuesta JSON. Pasos: 'base' → 'proyecto' (0..5, con el contexto de base) → 'cierre'.
export const PROYECTOS_DEMO = [
  { codigo: 'PRY-001', nombre: 'Implementación ERP financiero', estado: 'en_ejecucion', fase: 'ejecucion', ini: -75, fin: 60, pres: 420000000, ob: 0, pg: true, plat: 0, sobre: 1.18 },
  { codigo: 'PRY-002', nombre: 'Automatización de bodega', estado: 'en_ejecucion', fase: 'planificacion', ini: -20, fin: 120, pres: 250000000, ob: 1, pg: null, plat: 0, sobre: 0.9 },
  { codigo: 'PRY-003', nombre: 'App de autoservicio para clientes', estado: 'en_ejecucion', fase: 'control', ini: -120, fin: 20, pres: 180000000, ob: 0, pg: null, plat: 1, sobre: 1 },
  { codigo: 'PRY-004', nombre: 'Renovación de red y seguridad', estado: 'aprobado', fase: 'inicio', ini: 10, fin: 150, pres: 150000000, ob: 1, pg: null, plat: 1, sobre: 0 },
  { codigo: 'PRY-005', nombre: 'Tablero comercial en tiempo real', estado: 'propuesta', fase: 'inicio', ini: 40, fin: 130, pres: 90000000, ob: 0, pg: null, plat: 2, sobre: 0 },
  { codigo: 'PRY-006', nombre: 'Migración de correo a la nube', estado: 'cerrado', fase: 'cierre', ini: -200, fin: -40, pres: 60000000, ob: 0, pg: null, plat: 1, sobre: 0.95 },
];

export const fechas = (hoy) => ({
  dia: (n) => new Date(Date.parse(hoy + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10),
  mes: (n) => { const d = new Date(Date.parse(hoy.slice(0, 7) + '-15T12:00:00Z')); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); },
});

// Objetivos, portafolio y programa, tipo de PMO y biblioteca PMI. Devuelve los ids que usan los demás pasos.
export async function demoBase(api) {
  const ob1 = await api('/api/estrategia/objetivos', 'POST', { nombre: 'Digitalizar la operación', perspectiva: 'procesos', indicador: '% de procesos digitales', meta: '80%', periodo: '2026-2027', avance: 45 });
  const ob2 = await api('/api/estrategia/objetivos', 'POST', { nombre: 'Reducir costos operativos 15%', perspectiva: 'financiera', indicador: 'Costo operativo', meta: '-15%', periodo: '2026', avance: 30 });
  const pf = await api('/api/estrategia/portafolios', 'POST', { nombre: 'Transformación digital', tipo: 'portafolio', presupuesto: 900000000, objetivo_id: ob1.id });
  const pg = await api('/api/estrategia/portafolios', 'POST', { nombre: 'Programa ERP', tipo: 'programa', padre_id: pf.id, presupuesto: 600000000 });
  await api('/api/oficina/config', 'PUT', { tipo: 'control', alcance: 'empresarial', responsable: 'Dirección de la PMO', umbral_orden: 10000000, mision: 'Asegurar que los proyectos entreguen valor con un método común, control del portafolio y decisiones a tiempo.' });
  await api('/api/documentos/plantillas', 'POST');
  return { ob1: ob1.id, ob2: ob2.id, pf: pf.id, pg: pg.id };
}

// Un proyecto del portafolio con su cronograma, costos, equipo, entregables y riesgos.
export async function demoProyecto(api, n, ctx, hoy) {
  const { dia, mes } = fechas(hoy);
  const cat = await api('/api/pmo/todo');
  const pf = { id: ctx.pf };
  const x = { ...PROYECTOS_DEMO[n], ob: [ctx.ob1, ctx.ob2][PROYECTOS_DEMO[n].ob], pg: PROYECTOS_DEMO[n].pg ? ctx.pg : null };
  const p = await api('/api/proyectos/proyectos', 'POST', { codigo: x.codigo, nombre: x.nombre, estado: x.estado === 'cerrado' ? 'en_ejecucion' : x.estado, fase: x.fase, fecha_inicio: dia(x.ini), fecha_fin: dia(x.fin), presupuesto: x.pres,
    objetivo_id: x.ob, portafolio_id: pf.id, programa_id: x.pg, plataforma_id: cat.plataforma[x.plat].id, tipo_inversion_id: cat.tipo_inversion[x.plat % 4].id, sponsor: 'Gerencia general',
    objetivo_general: `Lograr ${x.nombre.toLowerCase()} dentro del tiempo y el presupuesto aprobados.`, alcance: 'Diseño, construcción, pruebas y puesta en marcha.', excluye: 'Soporte posterior a 3 meses.' });
  x.id = p.id;
  await api(`/api/estrategia/priorizar/${p.id}`, 'PUT', { puntajes: Object.fromEntries(cat.criterio.map((c, i) => [c.id, ((x.pres / 1e7 + i) % 5) + 1])) });
  if (x.estado === 'propuesta' || x.estado === 'aprobado') return p.id;
  const dur = x.fin - x.ini, f = (a) => dia(x.ini + Math.round(dur * a));
  const grupos = [['Diseño', 0, 0.25], ['Construcción', 0.25, 0.7], ['Pruebas', 0.7, 0.9], ['Puesta en marcha', 0.9, 1]];
  let prev = null;
  for (const [g, a, b] of grupos) {
    const trans = Math.max(0, Math.min(1, (0 - x.ini - dur * a) / (dur * (b - a))));
    const av = x.estado === 'cerrado' ? 100 : Math.round(trans * 100 * (x.codigo === 'PRY-001' ? 0.7 : 1));
    const t = await api('/api/planificacion/tareas', 'POST', { proyecto_id: p.id, grupo: g, nombre: `${g}: ${x.nombre.split(' ')[0].toLowerCase()}`, inicio: f(a), fin: f(b), avance: av, estado: av >= 100 ? 'hecha' : av > 0 ? 'en_curso' : 'pendiente', responsable: ['Ana', 'Luis', 'Marta', 'Jorge'][grupos.findIndex((y) => y[0] === g)], depende_de: prev });
    prev = t.id;
  }
  await api('/api/planificacion/tareas', 'POST', { proyecto_id: p.id, grupo: 'Puesta en marcha', nombre: 'Salida en vivo', inicio: f(1), fin: f(1), hito: true, estado: x.estado === 'cerrado' ? 'hecha' : 'pendiente' });
  const meses = Math.max(2, Math.round(dur / 30));
  for (let i = 0; i < meses; i++) {
    const m = mes(Math.round(x.ini / 30) + i), presM = Math.round(x.pres / meses);
    await api('/api/planificacion/costos', 'POST', { proyecto_id: p.id, mes: m, tipo: i % 3 === 2 ? 'opex' : 'capex', rubro: ['Licencias', 'Consultoría', 'Soporte'][i % 3], presupuesto: presM, ejecutado: m <= hoy.slice(0, 7) ? Math.round(presM * x.sobre) : 0 });
  }
  await api('/api/planificacion/recursos', 'POST', { proyecto_id: p.id, nombre: 'Ana Gómez', correo: 'ana@ejemplo.com', rol: 'Analista funcional', dedicacion: x.codigo === 'PRY-001' ? 70 : 50 });
  await api('/api/planificacion/recursos', 'POST', { proyecto_id: p.id, nombre: 'Proveedor TI', tipo: 'proveedor', rol: 'Implementador', dedicacion: 100 });
  const ents = (await api(`/api/ejecucion/entregables?f_proyecto_id=${p.id}`)).rows;
  for (const [i, e] of ents.entries()) {
    const ok = x.estado === 'cerrado' || (e.fase === 'inicio') || (e.fase === 'planificacion' && i % 2 === 0 && x.fase !== 'planificacion');
    await api(`/api/ejecucion/entregables/${e.id}`, 'PATCH', { estado: ok ? 'aprobado' : e.fase === 'planificacion' ? 'en_revision' : 'pendiente', responsable: 'Ana Gómez', fecha_compromiso: f({ inicio: 0.1, planificacion: 0.3, ejecucion: 0.7, control: 0.85, cierre: 1 }[e.fase]) });
  }
  await api('/api/control/riesgos', 'POST', { proyecto_id: p.id, descripcion: 'Retraso del proveedor en la entrega', categoria: 'Proveedores', probabilidad: x.codigo === 'PRY-001' ? 4 : 3, impacto: 4, estrategia: 'mitigar', plan: 'Penalidades en contrato y seguimiento semanal', estado: 'en_tratamiento', responsable: 'PM' });
  await api('/api/control/riesgos', 'POST', { proyecto_id: p.id, descripcion: 'Resistencia al cambio de los usuarios', categoria: 'Personas', probabilidad: 3, impacto: 3, estrategia: 'mitigar', plan: 'Plan de gestión del cambio y capacitación' });
  await api('/api/control/riesgos', 'POST', { proyecto_id: p.id, tipo: 'oportunidad', descripcion: 'Descuento por pago anticipado de licencias', categoria: 'Financiero', probabilidad: 2, impacto: 3, estrategia: 'explotar' });
  return p.id;
}

// Riesgos, cambios, auditorías, evaluaciones, beneficios, lecciones, cierre de PRY-006 y una orden pendiente.
export async function demoCierre(api, ids, hoy) {
  const { dia } = fechas(hoy);
  const [p1, p2, p3, , , p6] = ids.map((id) => ({ id }));
  await api('/api/control/riesgos', 'POST', { proyecto_id: p1.id, descripcion: 'Integración con el sistema de nómina falla', categoria: 'Técnico', probabilidad: 4, impacto: 5, estrategia: 'evitar', plan: 'Prueba de concepto antes de construir' });
  const k1 = await api('/api/control/cambios', 'POST', { proyecto_id: p1.id, titulo: 'Agregar módulo de activos fijos', solicitado_por: 'Gerencia financiera', impacto_dias: 20, impacto_costo: 35000000, motivo: 'Requisito de auditoría externa' });
  await api('/api/control/cambios', 'POST', { proyecto_id: p2.id, titulo: 'Cambiar proveedor de lectores', solicitado_por: 'Logística', impacto_costo: -5000000, estado: 'en_analisis' });
  await api(`/api/control/cambios/${k1.id}/decidir`, 'POST', { decision: 'aprobado', aplicar: true, nota: 'Aprobado en comité' });
  await api('/api/control/cambios', 'POST', { proyecto_id: p1.id, titulo: 'Reportes adicionales de tesorería', solicitado_por: 'Tesorería', impacto_dias: 8, impacto_costo: 12000000 });
  await api('/api/control/auditorias', 'POST', { proyecto_id: p1.id, fecha: dia(-10), tipo: 'calidad', auditor: 'Control interno', estado: 'con_hallazgos', calificacion: 72, hallazgos: 'Faltan actas firmadas de dos reuniones de seguimiento', acciones: 'Recoger firmas y subirlas' });
  await api('/api/control/auditorias', 'POST', { proyecto_id: p3.id, fecha: dia(-30), tipo: 'proceso', auditor: 'PMO', estado: 'cerrada', calificacion: 91 });
  await api('/api/cierre/evaluaciones', 'POST', { proyecto_id: p1.id, nombre: 'Caso base', inversion: 420000000, tasa: 12, flujos: [120000000, 160000000, 180000000, 180000000] });
  await api('/api/cierre/evaluaciones', 'POST', { proyecto_id: p2.id, nombre: 'Caso base', inversion: 250000000, tasa: 12, flujos: [60000000, 90000000, 100000000, 100000000] });
  await api('/api/cierre/beneficios', 'POST', { proyecto_id: p6.id, nombre: 'Ahorro en servidores de correo', tipo: 'financiero', indicador: 'Costo anual de correo', valor_esperado: 40000000, valor_real: 36000000, estado: 'logrado' });
  await api('/api/cierre/beneficios', 'POST', { proyecto_id: p1.id, nombre: 'Cierre contable en 3 días', tipo: 'operativo', indicador: 'Días de cierre', linea_base: '8 días', meta: '3 días', estado: 'esperado', valor_esperado: 80000000 });
  await api('/api/cierre/lecciones', 'POST', { proyecto_id: p6.id, situacion: 'La migración por grupos evitó caídas', tipo: 'acierto', categoria: 'Planificación', recomendacion: 'Migrar por oleadas pequeñas' });
  await api('/api/cierre/lecciones', 'POST', { proyecto_id: p6.id, situacion: 'Los usuarios no sabían configurar el celular', tipo: 'mejora', categoria: 'Gestión del cambio', recomendacion: 'Guía visual y mesa de ayuda la primera semana' });
  await api(`/api/cierre/cerrar/${p6.id}`, 'POST', { cierre_resultado: 'Se migraron 320 buzones sin pérdida de información.', cierre_cumplimiento: 95, cierre_satisfaccion: 88, cierre_aceptado_por: 'Gerencia general' });
  const o = await api('/api/oficina/ordenes', 'POST', { proyecto_id: p1.id, titulo: 'Contratar capacitación en el ERP', alcance: '4 talleres para el área contable', responsable: 'Talento humano', fecha_inicio: dia(5), presupuesto: 18000000, prioridad: 'alta' });
  await api(`/api/oficina/ordenes/${o.id}/solicitar`, 'POST');
}
