// PMO: aislamiento entre negocios, varios PM por proyecto, los cinco bloques, indicadores, cambios, evaluación financiera y cierre.
export default async function ({ check, newBusiness, newMember }) {
  const A = await newBusiness('PMO Uno', { login: true });
  const B = await newBusiness('PMO Dos', { login: true });
  const S1 = await newMember(A.id, 'staff');
  const S2 = await newMember(A.id, 'staff');
  const hoy = new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
  const dia = (n) => new Date(Date.parse(hoy + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const mes = hoy.slice(0, 7);

  // Catálogos iniciales y proyecto
  const cat = (await A.app('/api/pmo/todo')).data;
  check('PMO: el negocio nace con catálogos, criterios y metodología', cat.criterio?.length === 5 && cat.plantilla?.length >= 10 && cat.plataforma?.length >= 1);
  const p = await A.app('/api/proyectos/proyectos', { method: 'POST', body: { codigo: 'pry 1', nombre: 'Migración ERP', estado: 'en_ejecucion', fecha_inicio: dia(-30), fecha_fin: dia(60), presupuesto: 1000000, plataforma_id: cat.plataforma[0].id } });
  check('Proyectos: crea el proyecto (código normalizado)', p.status === 201);
  const dup = await A.app('/api/proyectos/proyectos', { method: 'POST', body: { codigo: 'PRY-1', nombre: 'Otro' } });
  check('Proyectos: el código no se repite en el negocio', dup.status === 409);
  check('Proyectos: otro negocio puede usar el mismo código', (await B.app('/api/proyectos/proyectos', { method: 'POST', body: { codigo: 'PRY-1', nombre: 'De B' } })).status === 201);
  const pid = p.data.id;
  let f = (await A.app(`/api/proyectos/${pid}/ficha`)).data;
  check('Proyectos: la metodología se copia como entregables', f.entregables.length === cat.plantilla.length && f.historial.length >= 1);
  check('Aislamiento: B no ve la ficha ni los proyectos de A', (await B.app(`/api/proyectos/${pid}/ficha`)).status === 404 && (await B.app('/api/proyectos/proyectos')).data.rows.length === 1);
  check('Aislamiento: B no puede colgar tareas del proyecto de A', (await B.app('/api/planificacion/tareas', { method: 'POST', body: { proyecto_id: pid, nombre: 'Intrusa' } })).status === 400);

  // Varios PM: S1 no es PM → no edita; al sumarlo, sí; S1 suma a S2
  check('PM: el personal que no es PM no edita el proyecto (403)', (await S1.app(`/api/proyectos/proyectos/${pid}`, { method: 'PATCH', body: { nombre: 'X' } })).status === 403);
  const yo1 = (await S1.app('/api/me')).data.user.id, yo2 = (await S2.app('/api/me')).data.user.id;
  check('PM: el propietario asigna un PM', (await A.app(`/api/proyectos/${pid}/pms`, { method: 'PUT', body: { user_ids: [yo1] } })).status === 200);
  check('PM: el PM ya edita su proyecto', (await S1.app(`/api/proyectos/proyectos/${pid}`, { method: 'PATCH', body: { alcance: 'Finanzas y compras' } })).status === 200);
  check('PM: el PM suma a otro PM (proyecto con varios PM)', (await S1.app(`/api/proyectos/${pid}/pms`, { method: 'PUT', body: { user_ids: [yo1, yo2] } })).status === 200
    && (await A.app(`/api/proyectos/${pid}/ficha`)).data.pms.length === 2);
  check('PM: el segundo PM también edita', (await S2.app('/api/planificacion/tareas', { method: 'POST', body: { proyecto_id: pid, nombre: 'Diseño', inicio: dia(-30), fin: dia(-1), avance: 50 } })).status === 201);
  check('PM: un PM no aprueba ni cancela proyectos (403)', (await S1.app(`/api/proyectos/proyectos/${pid}`, { method: 'PATCH', body: { estado: 'cancelado' } })).status === 403);
  const sp = await S1.app('/api/proyectos/proyectos', { method: 'POST', body: { codigo: 'PRY-S1', nombre: 'Del PM' } });
  check('PM: quien crea un proyecto queda como su PM', sp.status === 201 && (await S1.app('/api/proyectos/lista')).data.proyectos.find((x) => x.id === sp.data.id)?.editable === true);

  // Planificación y ejecución
  await A.app('/api/planificacion/tareas', { method: 'POST', body: { proyecto_id: pid, nombre: 'Construcción', inicio: dia(0), fin: dia(30) } });
  await A.app('/api/planificacion/costos', { method: 'POST', body: { proyecto_id: pid, mes, tipo: 'capex', presupuesto: 400000, ejecutado: 500000 } });
  await A.app('/api/planificacion/recursos', { method: 'POST', body: { proyecto_id: pid, nombre: 'Ana', correo: 'ana@ejemplo.com', dedicacion: 80 } });
  await A.app('/api/planificacion/recursos', { method: 'POST', body: { proyecto_id: sp.data.id, nombre: 'Ana', correo: 'ana@ejemplo.com', dedicacion: 50 } });
  await A.app(`/api/proyectos/proyectos/${sp.data.id}`, { method: 'PATCH', body: { estado: 'aprobado' } });
  const pl = (await A.app('/api/planificacion/tablero')).data;
  check('Planificación: la curva S acumula y la carga avisa la sobreasignación', pl.curva.length === 1 && pl.carga.find((x) => x.nombre === 'Ana')?.sobreasignado === true, JSON.stringify(pl.carga));
  const e1 = f.entregables[0];
  await A.app(`/api/ejecucion/entregables/${e1.id}`, { method: 'PATCH', body: { criterios: 'Firmado por el sponsor' } });
  check('Calidad: no se aprueba un entregable con criterios sin revisión', (await A.app(`/api/ejecucion/entregables/${e1.id}`, { method: 'PATCH', body: { estado: 'aprobado' } })).status === 400);
  check('Calidad: «no cumple» exige explicar', (await A.app(`/api/ejecucion/entregables/${e1.id}/calidad`, { method: 'POST', body: { calidad: 'no_cumple' } })).status === 400);
  const q = await A.app(`/api/ejecucion/entregables/${e1.id}/calidad`, { method: 'POST', body: { calidad: 'cumple', aprobar: true } });
  check('Calidad: «cumple» con aprobar lo aprueba', q.status === 200 && q.data.estado === 'aprobado');

  // Control: indicadores, riesgos, cambios
  await A.app('/api/control/riesgos', { method: 'POST', body: { proyecto_id: pid, descripcion: 'Retraso del proveedor', probabilidad: 4, impacto: 5 } });
  check('Control: probabilidad fuera de 1..5 se rechaza', (await A.app('/api/control/riesgos', { method: 'POST', body: { proyecto_id: pid, descripcion: 'x', probabilidad: 9 } })).status === 400);
  const ct = (await A.app(`/api/control/tablero?proyecto=${pid}`)).data;
  const ind = ct.indicadores[0];
  check('Control: indicadores de valor ganado', ind.ac === 500000 && ind.bac === 400000 && ind.cpi != null && ind.spi != null && ind.riesgos_altos === 1 && ind.sobrecosto === true, JSON.stringify(ind));
  check('Control: la matriz cuenta el riesgo en su celda', ct.matriz[0][3] === 1);
  check('Control: hay alertas (sobrecosto y riesgo alto)', ct.alertas.some((a) => /presupuesto/.test(a.texto)) && ct.alertas.some((a) => /riesgo/.test(a.texto)));
  const k = await S1.app('/api/control/cambios', { method: 'POST', body: { proyecto_id: pid, titulo: 'Agregar módulo de nómina', impacto_dias: 10, impacto_costo: 200000 } });
  check('Cambios: el PM no decide el cambio (403)', (await S1.app(`/api/control/cambios/${k.data.id}/decidir`, { method: 'POST', body: { decision: 'aprobado' } })).status === 403);
  const dc = await A.app(`/api/control/cambios/${k.data.id}/decidir`, { method: 'POST', body: { decision: 'aprobado', aplicar: true } });
  f = (await A.app(`/api/proyectos/${pid}/ficha`)).data;
  check('Cambios: aprobar y aplicar ajusta fecha de fin y presupuesto', dc.status === 200 && f.proyecto.fecha_fin === dia(70) && f.proyecto.presupuesto === 1200000, JSON.stringify([f.proyecto.fecha_fin, f.proyecto.presupuesto]));
  check('Auditorías: se registra una auditoría', (await A.app('/api/control/auditorias', { method: 'POST', body: { proyecto_id: pid, tipo: 'calidad', estado: 'con_hallazgos', hallazgos: 'Faltan actas' } })).status === 201);

  // Estrategia
  const ob = await A.app('/api/estrategia/objetivos', { method: 'POST', body: { nombre: 'Digitalizar la operación' } });
  check('Estrategia: el personal no crea objetivos (403)', (await S1.app('/api/estrategia/objetivos', { method: 'POST', body: { nombre: 'x' } })).status === 403);
  await A.app(`/api/proyectos/proyectos/${pid}`, { method: 'PATCH', body: { objetivo_id: ob.data.id } });
  const pr = await A.app(`/api/estrategia/priorizar/${pid}`, { method: 'PUT', body: { puntajes: Object.fromEntries(cat.criterio.map((c) => [c.id, 5])) } });
  const et = (await A.app('/api/estrategia/tablero')).data;
  check('Estrategia: priorización ponderada y objetivo con su proyecto', pr.data.prioridad > 0 && et.ranking.find((x) => x.id === pid)?.puntajes[cat.criterio.find((c) => /alineaci/i.test(c.nombre)).id] === 5 && et.objetivos[0].proyectos === 1);

  // Cierre: evaluación financiera, beneficios, lecciones, acta
  const ev = await A.app('/api/cierre/evaluaciones', { method: 'POST', body: { proyecto_id: pid, nombre: 'Caso base', inversion: 1000, tasa: 10, flujos: [500, 500, 500] } });
  const evr = (await A.app(`/api/cierre/evaluaciones?f_proyecto_id=${pid}`)).data.rows[0];
  check('Cierre: VPN, TIR y payback calculados', ev.status === 201 && evr.vpn === 243 && Math.abs(evr.tir - 23.4) < 0.2 && evr.payback === 2, JSON.stringify(evr));
  await A.app('/api/cierre/beneficios', { method: 'POST', body: { proyecto_id: pid, nombre: 'Ahorro en licencias', valor_esperado: 300, valor_real: 250, estado: 'parcial' } });
  await A.app('/api/cierre/lecciones', { method: 'POST', body: { proyecto_id: pid, situacion: 'El proveedor tardó', tipo: 'mejora', categoria: 'Proveedores' } });
  const ce = await S1.app(`/api/cierre/cerrar/${pid}`, { method: 'POST', body: { cierre_resultado: 'Se implementó', cierre_cumplimiento: 90 } });
  check('Cierre: el PM documenta el acta pero no cierra', ce.status === 200 && ce.data.estado !== 'cerrado');
  const ca = await A.app(`/api/cierre/cerrar/${pid}`, { method: 'POST', body: { cierre_resultado: 'Se implementó', cierre_cumplimiento: 90 } });
  const cb = (await A.app('/api/cierre/tablero')).data;
  check('Cierre: el administrador cierra y el tablero lo refleja', ca.data.estado === 'cerrado' && cb.cerrados.some((x) => x.id === pid) && cb.lecciones.length === 1);

  // Dashboard general
  const t = (await A.app('/api/proyectos/tablero')).data;
  check('Dashboard: KPIs, estados, curva y alertas', t.kpis.total === 2 && t.por_estado.length === 6 && Array.isArray(t.alertas) && Array.isArray(t.sugerencias));
  check('Historial: la ficha guarda la línea de tiempo', (await A.app(`/api/proyectos/${pid}/ficha`)).data.historial.length >= 8);
  check('Proyectos: el PM no borra el proyecto (403); el propietario sí', (await S1.app(`/api/proyectos/proyectos/${sp.data.id}`, { method: 'DELETE' })).status === 403 && (await A.app(`/api/proyectos/proyectos/${sp.data.id}`, { method: 'DELETE' })).status === 200);
}
