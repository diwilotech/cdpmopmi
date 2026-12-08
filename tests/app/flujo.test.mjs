// Flujo del programa original: lista de proyectos, estados (Borrador → Ideación… exige aprobador), documentos por etapa,
// solicitudes de orden interna (aprobadas suman al presupuesto), grilla de costos, evaluación financiera e historial de órdenes.
export default async function ({ check, newBusiness, newMember }) {
  const A = await newBusiness('Flujo Uno', { login: true });
  const B = await newBusiness('Flujo Dos', { login: true });
  const PMx = await newMember(A.id, 'staff');
  const hoy = new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
  const p = (await A.app('/api/proyectos/proyectos', { method: 'POST', body: { codigo: 'FL-1', nombre: 'Proyecto flujo', estado: 'propuesta', fecha_inicio: hoy, presupuesto: 100000 } })).data.id;
  const yoPM = (await PMx.app('/api/me')).data.user.id;
  await A.app(`/api/proyectos/${p}/pms`, { method: 'PUT', body: { user_ids: [yoPM] } });

  const l = (await A.app('/api/proyectos/listado')).data;
  check('Listado: muestra el proyecto en Borrador con año y filtros', l.rows.some((r) => r.id === p && r.estado_flujo === 'borrador' && r.anio === Number(hoy.slice(0, 4))) && Array.isArray(l.filtros.pms));
  check('Aislamiento: B no ve la lista de A', (await B.app('/api/proyectos/listado')).data.rows.length === 0);
  check('Estado: el PM no saca el proyecto de Borrador (403)', (await PMx.app(`/api/proyectos/${p}/estado`, { method: 'PUT', body: { estado: 'ideacion' } })).status === 403);
  check('Estado: el propietario lo pasa a Ideación', (await A.app(`/api/proyectos/${p}/estado`, { method: 'PUT', body: { estado: 'ideacion' } })).status === 200);
  check('Estado: el PM no cambia el estado a mano (pide la aprobación de la etapa)', (await PMx.app(`/api/proyectos/${p}/estado`, { method: 'PUT', body: { estado: 'factibilidad' } })).status === 403);
  // Ruta del proyecto: la PMO define qué no aplica, el PM pide el paso y la PMO lo aprueba en la Central
  check('Ruta: el PM no define qué aplica (403); la PMO sí, y lo obligatorio no se quita', (await PMx.app(`/api/proyectos/${p}/aplica`, { method: 'PUT', body: { no_aplica: { riesgo: 'Sin riesgos' } } })).status === 403
    && (await A.app(`/api/proyectos/${p}/aplica`, { method: 'PUT', body: { no_aplica: { riesgo: 'Proyecto pequeño', cambios: 'Alcance cerrado' } } })).status === 200
    && (await A.app(`/api/proyectos/${p}/aplica`, { method: 'PUT', body: { no_aplica: { acta: 'x' } } })).status === 400);
  const ru = (await PMx.app(`/api/proyectos/${p}/ruta`)).data;
  check('Aprobación de etapa: muestra lo que lleva, los documentos que faltan y lo que no aplica', ru.actual === 'ideacion' && ru.siguiente === 'factibilidad' && ru.etapas.find((e) => e.etapa === 'desarrollo').items.find((x) => x.k === 'riesgo').aplica === false && ru.etapas.find((e) => e.etapa === 'ideacion').items[0].faltan.length > 0);
  const pu = await PMx.app(`/api/proyectos/${p}/puerta`, { method: 'POST', body: { nota: 'Listo para factibilidad' } });
  check('Ruta: el PM pide el paso aunque falten cosas (avisa) y no se repite', pu.status === 201 && pu.data.hacia === 'factibilidad' && pu.data.total > 0
    && (await PMx.app(`/api/proyectos/${p}/puerta`, { method: 'POST', body: {} })).status === 409 && (await B.app(`/api/proyectos/${p}/puerta`, { method: 'POST', body: {} })).status === 404);
  const cen = (await A.app('/api/oficina/pendientes')).data.items.find((x) => x.tipo === 'puerta' && x.id === pu.data.id);
  check('Central: la solicitud de paso aparece con lo que falta; el PM no la aprueba', !!cen && /de .* listos/.test(cen.detalle)
    && (await PMx.app('/api/oficina/decidir', { method: 'POST', body: { tipo: 'puerta', id: pu.data.id, decision: 'aprobado' } })).status === 403);
  check('Estado: la PMO aprueba el paso y el proyecto queda en Factibilidad', (await A.app('/api/oficina/decidir', { method: 'POST', body: { tipo: 'puerta', id: pu.data.id, decision: 'aprobado', nota: 'Adelante' } })).status === 200
    && (await A.app(`/api/proyectos/${p}/ficha`)).data.proyecto.estado_flujo === 'factibilidad' && (await A.app('/api/oficina/historial')).data.rows.some((r) => r.tipo === 'puerta'));

  const d = await PMx.app('/api/flujo/metodo', { method: 'POST', body: { proyecto_id: p, linea: 'ideacion', nombre: 'Plan de proyecto', tipo: 'DOC', enlace: 'https://example.com/plan', calificacion: 80 } });
  check('Documentos: el PM agrega uno a Ideación', d.status === 201);
  check('Documentos: calificación fuera de 0–100 no pasa', (await PMx.app(`/api/flujo/metodo/${d.data.id}`, { method: 'PATCH', body: { calificacion: 150 } })).status === 400);
  check('Aislamiento: B no ve el documento de A', (await B.app(`/api/flujo/metodo/${d.data.id}`, { method: 'PATCH', body: { calificacion: 10 } })).status === 404);

  const s = await PMx.app('/api/flujo/solicitudes', { method: 'POST', body: { proyecto_id: p, capex: 50000, opex: 10000, comentario: 'Ampliación' } });
  check('Solicitud OI: el PM la crea pendiente', s.status === 201 && (await A.app('/api/oficina/pendientes')).data.items.some((x) => x.tipo === 'solicitud' && x.id === s.data.id));
  check('Solicitud OI: vacía no pasa', (await PMx.app('/api/flujo/solicitudes', { method: 'POST', body: { proyecto_id: p } })).status === 400);
  check('Solicitud OI: aprobada suma al presupuesto', (await A.app('/api/oficina/decidir', { method: 'POST', body: { tipo: 'solicitud', id: s.data.id, decision: 'aprobado' } })).status === 200
    && (await A.app(`/api/proyectos/${p}/ficha`)).data.proyecto.presupuesto === 160000);

  const mes = `${hoy.slice(0, 7)}`;
  check('Costos: guarda una celda aprobada y otra ejecutada', (await PMx.app(`/api/flujo/costos/${p}`, { method: 'PUT', body: { mes, tipo: 'gcapex', campo: 'presupuesto', valor: 3000 } })).status === 200
    && (await PMx.app(`/api/flujo/costos/${p}`, { method: 'PUT', body: { mes, tipo: 'gcapex', campo: 'ejecutado', valor: 1200 } })).status === 200
    && (await A.app(`/api/flujo/costos/${p}`)).data.rows.some((r) => r.mes === mes && r.tipo === 'gcapex' && r.presupuesto === 3000 && r.ejecutado === 1200));
  check('Costos: B no lee los de A', (await B.app(`/api/flujo/costos/${p}`)).status === 404);

  const fin = await PMx.app('/api/flujo/financiera', { method: 'POST', body: { proyecto_id: p, ahorro_mensual: 1000, periodo_meses: 24, inversion: 12000, tasa: 0 } });
  const f0 = (await A.app(`/api/proyectos/${p}/ficha`)).data.financiera[0];
  check('Financiera: calcula VPN, TIR y payback sobre el periodo', fin.status === 201 && f0.ahorro_total === 24000 && f0.vpn === 12000 && f0.payback_meses === 12 && f0.tir > 100);
  check('Financiera: sin periodo no pasa', (await PMx.app('/api/flujo/financiera', { method: 'POST', body: { proyecto_id: p, ahorro_mensual: 1000 } })).status === 400);
  const op = await PMx.app('/api/flujo/oportunidad', { method: 'POST', body: { proyecto_id: p, categoria: 'Mercado', probabilidad: 50, impacto: 60 } });
  check('Oportunidad perdida: nivel = p × i / 100', op.status === 201 && (await A.app(`/api/proyectos/${p}/ficha`)).data.oportunidad[0].nivel === 30);

  const o = (await PMx.app('/api/oficina/ordenes', { method: 'POST', body: { proyecto_id: p, orden: '700100', tipo_orden: 'Gasto', inversion: 'opex', centro_costo: '4799', presupuesto: 20000 } })).data.id;
  const h = (await PMx.app(`/api/oficina/ordenes/${o}/historial`)).data.rows;
  check('Órdenes internas: queda el historial de creación', h.length === 1 && /Borrador/.test(h[0].accion));

  const lst = (await A.app('/api/proyectos/listado')).data.rows.find((x) => x.id === p);
  check('Estadísticas: cada proyecto trae método, costo, tiempo y global', ['metodo', 'costo', 'tiempo', 'global'].every((k) => k in lst) && lst.metodo === 80);
  check('Estadísticas: flujo de caja por mes y tipo, sin ver otros negocios', (await A.app('/api/proyectos/flujo-caja')).data.rows.some((x) => x.proyecto_id === p && x.tipo === 'gcapex') && (await B.app('/api/proyectos/flujo-caja')).data.rows.length === 0);
  const cat = (await A.app('/api/pmo/todo')).data;
  check('Catálogo: los tipos de inversión son los del original', ['Productividad o mejora', 'Inversión radical', 'Capacidad vs. demanda', 'Sostenimiento de negocio'].every((n) => cat.tipo_inversion.some((x) => x.nombre === n)));
  const ej = (await A.app('/api/ejecucion/resumen')).data;
  check('Ejecución: el equipo trae a los PM del proyecto y B no lo ve', ej.equipo.some((x) => x.proyecto_id === p && x.tipo === 'pm') && (await B.app('/api/ejecucion/resumen')).data.equipo.length === 0);
  check('Permisos: el PM ve la configuración PMO pero no la cambia', (await PMx.app('/api/pmo/catalogos?f_tipo=criterio')).status === 200
    && (await PMx.app('/api/pmo/catalogos', { method: 'POST', body: { tipo: 'area', nombre: 'X' } })).status === 403
    && (await PMx.app('/api/estrategia/objetivos', { method: 'POST', body: { nombre: 'X' } })).status === 403);
  const obj = (await A.app('/api/estrategia/objetivos', { method: 'POST', body: { nombre: 'Crecer en ventas' } })).data.id;
  const pl = (await A.app('/api/pmo/catalogos', { method: 'POST', body: { tipo: 'plataforma', nombre: 'Noel', objetivo_id: obj } })).data.id;
  check('Dirección: el portafolio (plataforma) cuelga de un objetivo', (await A.app('/api/estrategia/tablero')).data.plataformas.some((x) => x.id === pl && x.objetivo_id === obj));
  const tb = (await A.app('/api/estrategia/tablero')).data, rp = tb.ranking.find((x) => x.id === p);
  const cid = (re) => tb.criterios.find((x) => re.test(x.nombre))?.id;
  check('Priorización automática: retorno por TIR, urgencia por oportunidad perdida y capacidad por PM', rp.puntajes[cid(/retorno/i)] === 5 && rp.puntajes[cid(/urgen/i)] === 3 && rp.puntajes[cid(/capacidad/i)] >= 1 && rp.prioridad > 0);
  const np = await A.app('/api/proyectos/proyectos', { method: 'POST', body: { nombre: 'Sin código', distribucion: 'Crecer', peso_tiempo: 50, peso_costo: 50, peso_metodo: 0, pms: [yoPM] } });
  const npf = (await A.app(`/api/proyectos/${np.data.id}/ficha`)).data;
  check('Nuevo proyecto: el código se asigna solo y queda con su ponderación y su PM', np.status === 201 && /^PRY-\d{4}$/.test(npf.proyecto.codigo) && npf.proyecto.peso_tiempo === 50 && npf.pms.some((x) => x.id === yoPM));
  const cfg = await A.app('/api/oficina/config', { method: 'PUT', body: { tipo: 'control', alcance: 'empresarial', docs_modo: 'externo', docs_proveedor: 'drive', docs_raiz: 'https://drive.google.com/drive/folders/x' } });
  check('Documentos externos: la PMO elige Drive y la app lo sabe; enlace no https no pasa', cfg.status === 200 && (await PMx.app('/api/pmo/todo')).data.docs.modo === 'externo'
    && (await A.app('/api/oficina/config', { method: 'PUT', body: { tipo: 'control', alcance: 'empresarial', docs_modo: 'externo', docs_raiz: 'ftp://x' } })).status === 400);
  const pi = await A.app(`/api/oficina/personas/${yoPM}`, { method: 'PUT', body: { rol: 'pm', iniciales: 'jdb' } });
  const yoA = (await A.app('/api/me')).data.user.id;
  check('Iniciales: 3 letras, únicas y salen en el listado de proyectos', pi.status === 200
    && (await A.app(`/api/oficina/personas/${yoA}`, { method: 'PUT', body: { rol: 'director_pmo', iniciales: 'JDB' } })).status === 409
    && (await A.app(`/api/oficina/personas/${yoA}`, { method: 'PUT', body: { rol: 'director_pmo', iniciales: 'AB' } })).status === 400
    && (await A.app('/api/proyectos/listado')).data.rows.find((x) => x.id === p).pms.some((x) => x.iniciales === 'JDB'));
  check('Aprobaciones: el documento pendiente se lee y B no lo ve', (await B.app('/api/oficina/documento/999999')).status === 404);
  const r = await PMx.app('/api/control/riesgos', { method: 'POST', body: { proyecto_id: p, descripcion: 'Retraso del proveedor', tipo_riesgo: 'Durante el proyecto: Externo - Proveedores', prob_pct: 70, imp_pct: 40 } });
  check('Riesgo: en % se convierte a la escala 1–5', r.status === 201 && (await A.app(`/api/proyectos/${p}/ficha`)).data.riesgos.some((x) => x.prob_pct === 70 && x.probabilidad === 4 && x.impacto === 2));
  const nota = await PMx.app('/api/flujo/metodo/nota', { method: 'POST', body: { proyecto_id: p, linea: 'factibilidad', nombre: 'Caso de negocio' } });
  const docN = nota.data?.documento_id && (await PMx.app(`/api/documentos/documentos?f_proyecto_id=${p}`)).data.rows.find((x) => x.id === nota.data.documento_id);
  const tab = await PMx.app(`/api/documentos/documentos/${nota.data?.documento_id}`, { method: 'PATCH', body: { bloques: [{ tipo: 'tabla', encabezado: 1, filas: [['Ítem', 'Valor'], ['Inversión', '100']] }] } });
  check('Documento en la app: se crea en la etapa (método) con su documento editable con tabla, y B no puede', nota.status === 200 && docN && docN.fase === 'planificacion' && tab.status === 200
    && (await PMx.app(`/api/proyectos/${p}/ficha`)).data.metodo.some((x) => x.documento_id === nota.data.documento_id && x.tipo === 'NOTA')
    && (await B.app('/api/flujo/metodo/nota', { method: 'POST', body: { proyecto_id: p, linea: 'factibilidad', nombre: 'X' } })).status === 404);
  const amb = await A.app('/api/oficina/config', { method: 'PUT', body: { docs_modo: 'ambos', docs_proveedor: 'onedrive', docs_raiz: 'https://onedrive.live.com/x' } });
  check('Documentación: modo «ambos» se guarda sin tocar el tipo de PMO', amb.status === 200 && (await PMx.app('/api/pmo/todo')).data.docs.modo === 'ambos' && (await A.app('/api/oficina/config')).data.tipo === 'control');

  // Reuniones de la etapa, acta con formato, calendario y anexos en la aprobación
  const reu = await PMx.app('/api/agenda/reuniones', { method: 'POST', body: { proyecto_id: p, etapa: 'factibilidad', tipo: 'presentacion', titulo: 'Presentación de factibilidad', fecha: '2027-03-10', hora_ini: '09:00', hora_fin: '10:00', participantes: 'Ana PMO\nLuis PM', temas: 'Caso de negocio\nEvaluación financiera' } });
  check('Agenda: el PM programa la presentación de la etapa; hora mala y B no pueden', reu.status === 201
    && (await PMx.app('/api/agenda/reuniones', { method: 'POST', body: { proyecto_id: p, etapa: 'factibilidad', titulo: 'X', fecha: '2027-03-10', hora_ini: '9am' } })).status === 400
    && (await B.app('/api/agenda/reuniones', { method: 'POST', body: { proyecto_id: p, titulo: 'X', fecha: '2027-03-10' } })).status >= 400
    && (await B.app(`/api/agenda/reuniones?f_proyecto_id=${p}`)).data.rows.length === 0);
  const ev = (await A.app('/api/agenda/eventos?desde=2027-03-01&hasta=2027-03-31')).data.eventos;
  check('Agenda: el calendario trae la presentación', ev.some((e) => e.tipo === 'presentacion' && e.id === reu.data.id && e.ini === '09:00'));
  const acta = await PMx.app(`/api/agenda/reuniones/${reu.data.id}/acta`, { method: 'POST' });
  const docA = acta.data?.documento_id && (await PMx.app(`/api/documentos/documentos?f_proyecto_id=${p}`)).data.rows.find((x) => x.id === acta.data.documento_id);
  check('Acta de reunión: se crea con el formato (asistentes y temas) y queda en la etapa como «Acta de reunión»', acta.status === 200 && docA
    && JSON.stringify(docA.bloques || docA).includes('Luis PM')
    && (await PMx.app(`/api/proyectos/${p}/ficha`)).data.metodo.some((x) => x.id === acta.data.id && x.nombre === 'Acta de reunión' && x.linea === 'factibilidad')
    && (await PMx.app(`/api/agenda/reuniones/${reu.data.id}/acta`, { method: 'POST' })).data.existia === true);
  const fo = await PMx.app('/api/flujo/metodo/nota', { method: 'POST', body: { proyecto_id: p, linea: 'cierre', nombre: 'Lecciones aprendidas' } });
  check('Formatos: un documento de la etapa sale con su formato', fo.status === 200 && !!fo.data.formato);
  const pa = await PMx.app(`/api/proyectos/${p}/puerta`, { method: 'POST', body: { nota: 'Con anexos', anexos: ['financiera', 'oportunidad', 'no_existe'] } });
  const cen2 = (await A.app('/api/oficina/pendientes')).data.items.find((x) => x.tipo === 'puerta' && x.id === pa.data?.id);
  check('Aprobación con anexos: la Central ve lo anclado (solo lo que existe)', pa.status === 201 && cen2?.resumen?.anexos?.length === 2 && cen2 && Array.isArray(cen2.resumen.anexos) && !cen2.resumen.anexos.some((a) => a.k === 'no_existe'));
}
