// Oficina PMO y Documentación: aislamiento, roles PMO que aprueban, órdenes de ejecución, central de aprobaciones y biblioteca PMI.
export default async function ({ check, newBusiness, newMember }) {
  const A = await newBusiness('Oficina Uno', { login: true });
  const B = await newBusiness('Oficina Dos', { login: true });
  const PMx = await newMember(A.id, 'staff');
  const SP = await newMember(A.id, 'staff');
  const hoy = new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
  const p = (await A.app('/api/proyectos/proyectos', { method: 'POST', body: { codigo: 'OF-1', nombre: 'Proyecto oficina', estado: 'en_ejecucion', fecha_inicio: hoy, presupuesto: 500000 } })).data.id;
  const yoPM = (await PMx.app('/api/me')).data.user.id, yoSP = (await SP.app('/api/me')).data.user.id;
  await A.app(`/api/proyectos/${p}/pms`, { method: 'PUT', body: { user_ids: [yoPM] } });

  // Órdenes de ejecución
  const o = await PMx.app('/api/oficina/ordenes', { method: 'POST', body: { proyecto_id: p, titulo: 'Instalar servidores', presupuesto: 200000 } });
  check('Órdenes: el PM crea una orden en borrador con número OE-0001', o.status === 201 && (await A.app('/api/oficina/ordenes')).data.rows[0].numero === 'OE-0001');
  check('Órdenes: no se envía incompleta', (await PMx.app(`/api/oficina/ordenes/${o.data.id}/solicitar`, { method: 'POST' })).status === 400);
  await PMx.app(`/api/oficina/ordenes/${o.data.id}`, { method: 'PATCH', body: { alcance: 'Rack y cableado', responsable: 'Carlos', fecha_inicio: hoy } });
  check('Órdenes: el PM la envía a aprobación', (await PMx.app(`/api/oficina/ordenes/${o.data.id}/solicitar`, { method: 'POST' })).data.estado === 'pendiente');
  check('Órdenes: enviada, su presupuesto ya no cambia', (await PMx.app(`/api/oficina/ordenes/${o.data.id}`, { method: 'PATCH', body: { presupuesto: 900000 } })).status === 400);
  check('Aislamiento: B no ve las órdenes ni la central de A', (await B.app('/api/oficina/ordenes')).data.rows.length === 0 && (await B.app('/api/oficina/pendientes')).data.items.length === 0);

  // Central de aprobaciones y roles PMO
  const pend = (await A.app('/api/oficina/pendientes')).data;
  check('Central: la orden aparece pendiente', pend.items.some((x) => x.tipo === 'orden' && x.id === o.data.id) && pend.puede_aprobar === true);
  check('Central: el PM (sin rol de dirección) no aprueba (403)', (await PMx.app('/api/oficina/decidir', { method: 'POST', body: { tipo: 'orden', id: o.data.id, decision: 'aprobado' } })).status === 403);
  check('Roles: el personal no asigna roles PMO (403)', (await PMx.app(`/api/oficina/personas/${yoSP}`, { method: 'PUT', body: { rol: 'sponsor' } })).status === 403);
  check('Roles: el propietario hace sponsor a una persona', (await A.app(`/api/oficina/personas/${yoSP}`, { method: 'PUT', body: { rol: 'sponsor', certificaciones: ['PMP'] } })).status === 200
    && (await A.app('/api/oficina/personas')).data.personas.find((x) => x.id === yoSP)?.aprobador === true);
  check('Central: rechazar exige una nota', (await SP.app('/api/oficina/decidir', { method: 'POST', body: { tipo: 'orden', id: o.data.id, decision: 'rechazado' } })).status === 400);
  check('Central: el sponsor aprueba la orden', (await SP.app('/api/oficina/decidir', { method: 'POST', body: { tipo: 'orden', id: o.data.id, decision: 'aprobado', nota: 'Adelante' } })).status === 200);
  check('Órdenes: el PM la inicia y la completa', (await PMx.app(`/api/oficina/ordenes/${o.data.id}/avanzar`, { method: 'POST', body: { estado: 'en_ejecucion' } })).status === 200
    && (await PMx.app(`/api/oficina/ordenes/${o.data.id}/avanzar`, { method: 'POST', body: { estado: 'completada' } })).status === 200);
  check('Bitácora: queda quién aprobó', (await A.app('/api/oficina/historial')).data.rows.some((r) => r.tipo === 'orden' && r.decision === 'aprobado' && r.rol === 'sponsor'));
  check('Aislamiento: B no puede decidir algo de A', (await B.app('/api/oficina/decidir', { method: 'POST', body: { tipo: 'orden', id: o.data.id, decision: 'aprobado' } })).status === 404);
  // Umbral: por debajo se aprueba sola
  await A.app('/api/oficina/config', { method: 'PUT', body: { tipo: 'control', alcance: 'empresarial', umbral_orden: 100000 } });
  const o2 = (await PMx.app('/api/oficina/ordenes', { method: 'POST', body: { proyecto_id: p, titulo: 'Compra menor', alcance: 'Cables', responsable: 'Ana', fecha_inicio: hoy, presupuesto: 50000 } })).data.id;
  check('Órdenes: bajo el umbral de la PMO se aprueba sola', (await PMx.app(`/api/oficina/ordenes/${o2}/solicitar`, { method: 'POST' })).data.estado === 'aprobada');
  // Cambio decidido desde la central por el sponsor (antes solo propietario/admin)
  const k = (await PMx.app('/api/control/cambios', { method: 'POST', body: { proyecto_id: p, titulo: 'Más alcance', impacto_costo: 1000 } })).data.id;
  check('Central: el sponsor decide un cambio y se aplica al presupuesto', (await SP.app('/api/oficina/decidir', { method: 'POST', body: { tipo: 'cambio', id: k, decision: 'aprobado', aplicar: true } })).status === 200
    && (await A.app(`/api/proyectos/${p}/ficha`)).data.proyecto.presupuesto === 501000);

  // Documentación
  check('Documentos: el personal no carga la biblioteca (403)', (await PMx.app('/api/documentos/plantillas', { method: 'POST' })).status === 403);
  const carga = await A.app('/api/documentos/plantillas', { method: 'POST' });
  const pl = (await A.app('/api/documentos/documentos?f_plantilla=1')).data.rows, ofi = (await A.app('/api/documentos/documentos?f_carpeta=Oficina%20PMO')).data.rows;
  check('Documentos: la biblioteca PMI trae el apartado Oficina PMO y las plantillas por fase', carga.status === 201 && ofi.filter((d) => !d.plantilla && d.estado === 'aprobado').length >= 5 && pl.some((d) => d.titulo === 'Acta de constitución del proyecto'));
  check('Documentos: cargarla otra vez no repite', (await A.app('/api/documentos/plantillas', { method: 'POST' })).data.creados === 0);
  const ap = await PMx.app(`/api/documentos/aplicar/${p}`, { method: 'POST' });
  const delP = (await PMx.app(`/api/documentos/documentos?f_proyecto_id=${p}`)).data.rows;
  check('Documentos: el PM aplica la documentación PMI a su proyecto', ap.status === 201 && delP.length === ap.data.creados && delP.every((d) => d.estado === 'borrador' && d.editable));
  check('Documentos: el personal sin rol PMO no escribe documentos de la PMO (403)', (await PMx.app('/api/documentos/documentos', { method: 'POST', body: { titulo: 'Política', bloques: [{ tipo: 'texto', texto: 'x' }] } })).status === 403);
  const d = delP[0];
  check('Documentos: no se aprueba editando el estado', (await PMx.app(`/api/documentos/documentos/${d.id}`, { method: 'PATCH', body: { estado: 'aprobado' } })).status === 400);
  check('Documentos: el PM lo envía a revisión', (await PMx.app(`/api/documentos/documentos/${d.id}/enviar`, { method: 'POST' })).status === 200);
  check('Central: el documento aparece y el sponsor lo aprueba', (await A.app('/api/oficina/pendientes')).data.items.some((x) => x.tipo === 'documento' && x.id === d.id)
    && (await SP.app('/api/oficina/decidir', { method: 'POST', body: { tipo: 'documento', id: d.id, decision: 'aprobado' } })).status === 200);
  const ed = await PMx.app(`/api/documentos/documentos/${d.id}`, { method: 'PATCH', body: { bloques: [{ tipo: 'titulo', texto: 'Nueva versión' }] } });
  const d2 = (await PMx.app(`/api/documentos/documentos?f_proyecto_id=${p}`)).data.rows.find((x) => x.id === d.id);
  check('Documentos: editar uno aprobado abre la versión 2 en borrador', ed.status === 200 && d2.version === 2 && d2.estado === 'borrador');
  check('Documentos: un bloque con un archivo de otro negocio se rechaza', (await PMx.app(`/api/documentos/documentos/${d.id}`, { method: 'PATCH', body: { bloques: [{ tipo: 'archivo', key: `${B.id}/docs/x.pdf` }] } })).status === 400);
  check('Aislamiento: B no ve los documentos de A', (await B.app('/api/documentos/documentos')).data.rows.length === 0);

  // Proyecto de ejemplo PMI
  check('Ejemplo: el personal no lo carga (403)', (await PMx.app('/api/pmo/ejemplo', { method: 'POST' })).status === 403);
  const ej = await A.app('/api/pmo/ejemplo', { method: 'POST' });
  const fe = ej.status === 201 ? (await A.app(`/api/proyectos/${ej.data.id}/ficha`)).data : null;
  const docsEj = (await A.app(`/api/documentos/documentos?f_proyecto_id=${ej.data?.id}`)).data.rows || [];
  const ordEj = (await A.app(`/api/oficina/ordenes?f_proyecto_id=${ej.data?.id}`)).data.rows || [];
  check('Ejemplo: crea el proyecto con documentos aprobados y en revisión, y órdenes en varios estados', !!fe && docsEj.some((d) => d.estado === 'aprobado') && docsEj.some((d) => d.estado === 'en_revision')
    && ['completada', 'en_ejecucion', 'pendiente', 'borrador'].every((e) => ordEj.some((o) => o.estado === e)));
  check('Ejemplo: cargarlo otra vez no lo repite', (await A.app('/api/pmo/ejemplo', { method: 'POST' })).data.existia === true);
  const at = await A.app('/api/documentos/aplicar-todos', { method: 'POST' });
  check('Documentos: aplicar a todos los proyectos (solo admin)', at.status === 201 && at.data.proyectos >= 2 && (await PMx.app('/api/documentos/aplicar-todos', { method: 'POST' })).status === 403);

  // PMO de demostración por pasos (en un negocio sin proyectos)
  check('Demo: no se carga en un negocio con proyectos propios (409)', (await A.app('/api/pmo/demo', { method: 'POST', body: { paso: 'base' } })).status === 409);
  const D = await newBusiness('Demo PMO', { login: true });
  const base = (await D.app('/api/pmo/demo', { method: 'POST', body: { paso: 'base' } })).data;
  for (let n = 0; n < base.total; n++) await D.app('/api/pmo/demo', { method: 'POST', body: { paso: 'proyecto', n, ctx: base.ctx } });
  await D.app('/api/pmo/ejemplo', { method: 'POST' }); await D.app('/api/documentos/aplicar-todos', { method: 'POST' });
  const fin = await D.app('/api/pmo/demo', { method: 'POST', body: { paso: 'cierre' } });
  const lista = (await D.app('/api/proyectos/proyectos')).data.rows;
  check('Demo: carga 7 proyectos, uno cerrado, y deja pendientes en la central', fin.status === 200 && lista.length === 7 && lista.some((p) => p.estado === 'cerrado') && (await D.app('/api/oficina/pendientes')).data.items.length > 3);
  check('Demo: repetir un paso no duplica', (await D.app('/api/pmo/demo', { method: 'POST', body: { paso: 'proyecto', n: 0, ctx: base.ctx } })).status === 200 && (await D.app('/api/proyectos/proyectos')).data.rows.length === 7);
}
