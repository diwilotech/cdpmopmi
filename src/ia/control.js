// Control total de la PMO por IA: los cinco bloques. Cada herramienta llama a la MISMA ruta de la API (ver interno.js),
// así respeta roles, PM de cada proyecto, módulos activos, suscripción vencida y bitácora. Las de escritura piden confirmación.
import { herramienta as H, crudHerramientas as CRUD } from './interno.js';

const id = (d) => ({ type: 'integer', ...(d ? { description: d } : {}) });
const txt = (d) => ({ type: 'string', ...(d ? { description: d } : {}) });
const num = (d) => ({ type: 'number', ...(d ? { description: d } : {}) });
const bool = (d) => ({ type: 'boolean', ...(d ? { description: d } : {}) });
const en = (vals, d) => ({ type: 'string', enum: vals, ...(d ? { description: d } : {}) });
const fecha = (d = 'AAAA-MM-DD') => txt(d);
const P = id('Id del proyecto (proyectos.listar_proyectos)');
const FASE = en(['inicio', 'planificacion', 'ejecucion', 'control', 'cierre']);
const FP = { proyecto_id: 'Id del proyecto' };

export default [
  // ───────── Proyectos y dashboard ─────────
  H({ name: 'proyectos.tablero', modulo: 'proyectos', tipo: 'lectura', description: 'Dashboard general de la PMO: proyectos por estado, presupuesto y ejecutado, avance, SPI/CPI, semáforo de salud, curva S, alertas y sugerencias de qué hacer hoy.', ruta: ['GET', '/api/proyectos/tablero'] }),
  ...CRUD({ modulo: 'proyectos', base: 'proyectos', entidad: 'proyectos', singular: 'proyecto', plural: 'proyectos', required: ['codigo', 'nombre'], filtros: { estado: 'propuesta, aprobado, en_ejecucion, en_pausa, cerrado o cancelado', fase: 'inicio, planificacion, ejecucion, control o cierre' },
    props: { codigo: txt('Código corto único, p. ej. PRY-001'), nombre: txt(), estado: en(['propuesta', 'aprobado', 'en_ejecucion', 'en_pausa', 'cerrado', 'cancelado']), fase: FASE,
      portafolio_id: id(), programa_id: id(), objetivo_id: id('Objetivo estratégico'), plataforma_id: id(), area_id: id(), tipo_inversion_id: id(), sponsor: txt(), cliente: txt(),
      descripcion: txt(), objetivo_general: txt(), objetivos_especificos: txt(), alcance: txt(), incluye: txt(), excluye: txt(), supuestos: txt(), restricciones: txt(), criterios_exito: txt(),
      fecha_inicio: fecha(), fecha_fin: fecha(), presupuesto: num('Pesos'), peso_tiempo: id('0-100'), peso_costo: id('0-100'), peso_metodo: id('0-100') } }),
  H({ name: 'proyectos.ficha', modulo: 'proyectos', tipo: 'lectura', description: 'Ficha 360 de un proyecto: datos, PM, indicadores, tareas, costos, equipo, entregables, riesgos, cambios, auditorías, lecciones, beneficios, evaluaciones e historial.', props: { id: P }, required: ['id'], ruta: ['GET', '/api/proyectos/:id/ficha'] }),
  H({ name: 'proyectos.personas', modulo: 'proyectos', tipo: 'lectura', description: 'Personas del negocio (ids para asignar PM).', ruta: ['GET', '/api/proyectos/personas'] }),
  H({ name: 'proyectos.asignar_pms', modulo: 'proyectos', tipo: 'escritura', description: 'Define los PM del proyecto (un proyecto puede tener varios). Reemplaza la lista completa.', props: { id: P, user_ids: { type: 'array', items: txt(), description: 'Ids de usuario (proyectos.personas)' } }, required: ['id', 'user_ids'], ruta: ['PUT', '/api/proyectos/:id/pms'] }),
  // ───────── 1. Dirección estratégica ─────────
  H({ name: 'estrategia.tablero', modulo: 'estrategia', tipo: 'lectura', description: 'Objetivos estratégicos con sus proyectos, portafolios y programas con presupuesto comprometido y ranking de priorización.', ruta: ['GET', '/api/estrategia/tablero'] }),
  ...CRUD({ modulo: 'estrategia', base: 'estrategia', entidad: 'objetivos', singular: 'objetivo', plural: 'objetivos', escribe: 'admin', required: ['nombre'],
    props: { nombre: txt(), descripcion: txt(), perspectiva: en(['financiera', 'clientes', 'procesos', 'aprendizaje', 'sostenibilidad']), indicador: txt(), meta: txt(), periodo: txt(), avance: id('0-100'), estado: en(['activo', 'logrado', 'pausado', 'descartado']), responsable: txt() } }),
  ...CRUD({ modulo: 'estrategia', base: 'estrategia', entidad: 'portafolios', singular: 'portafolio', plural: 'portafolios', escribe: 'admin', required: ['nombre'], filtros: { tipo: 'portafolio o programa' },
    props: { tipo: en(['portafolio', 'programa']), padre_id: id('Portafolio al que pertenece el programa'), objetivo_id: id(), nombre: txt(), descripcion: txt(), responsable: txt(), presupuesto: num(), estado: en(['activo', 'cerrado']) } }),
  H({ name: 'estrategia.priorizar', modulo: 'estrategia', rol: 'admin', tipo: 'escritura', description: 'Califica un proyecto de 0 a 5 en cada criterio de priorización (ids en estrategia.tablero → criterios); calcula su puntaje ponderado.', props: { id: P, puntajes: { type: 'object', description: '{ "criterio_id": 0..5 }' } }, required: ['id', 'puntajes'], ruta: ['PUT', '/api/estrategia/priorizar/:id'] }),
  // ───────── 2. Planificación ─────────
  H({ name: 'planificacion.tablero', modulo: 'planificacion', tipo: 'lectura', description: 'Curva S (presupuesto vs. ejecutado acumulado), costos CAPEX/OPEX y carga de las personas en el portafolio (sobreasignación).', props: { proyecto: id('Opcional: un proyecto') }, ruta: ['GET', '/api/planificacion/tablero'] }),
  ...CRUD({ modulo: 'planificacion', base: 'planificacion', entidad: 'tareas', singular: 'tarea', plural: 'tareas', required: ['proyecto_id', 'nombre'], borra: 'staff', filtros: { ...FP, estado: 'pendiente, en_curso, bloqueada o hecha' },
    props: { proyecto_id: P, grupo: txt('Fase o paquete de trabajo'), nombre: txt(), descripcion: txt(), inicio: fecha(), fin: fecha(), avance: id('0-100'), estado: en(['pendiente', 'en_curso', 'bloqueada', 'hecha']), hito: bool(), depende_de: id('Tarea predecesora'), responsable: txt(), horas_plan: id(), horas_real: id(), orden: id() } }),
  ...CRUD({ modulo: 'planificacion', base: 'planificacion', entidad: 'costos', singular: 'costo', plural: 'costos', required: ['proyecto_id', 'mes'], borra: 'staff', filtros: FP,
    props: { proyecto_id: P, mes: txt('AAAA-MM'), tipo: en(['capex', 'opex']), rubro: txt(), presupuesto: num('Pesos'), ejecutado: num('Pesos'), nota: txt() } }),
  ...CRUD({ modulo: 'planificacion', base: 'planificacion', entidad: 'recursos', singular: 'recurso', plural: 'recursos', required: ['proyecto_id', 'nombre'], borra: 'staff', filtros: FP,
    props: { proyecto_id: P, nombre: txt(), rol: txt(), tipo: en(['interno', 'externo', 'proveedor']), correo: txt(), dedicacion: id('% de dedicación'), desde: fecha(), hasta: fecha(), costo_hora: num() } }),
  // ───────── 3. Ejecución ─────────
  H({ name: 'ejecucion.tablero', modulo: 'ejecucion', tipo: 'lectura', description: 'Tareas por estado, tareas vencidas y próximas, entregables por fase y calidad.', props: { proyecto: id('Opcional') }, ruta: ['GET', '/api/ejecucion/tablero'] }),
  ...CRUD({ modulo: 'ejecucion', base: 'ejecucion', entidad: 'entregables', singular: 'entregable', plural: 'entregables', required: ['proyecto_id', 'nombre'], borra: 'staff', filtros: { ...FP, fase: 'inicio, planificacion, ejecucion, control o cierre', estado: 'pendiente, en_curso, en_revision, aprobado, rechazado o no_aplica' },
    props: { proyecto_id: P, fase: FASE, nombre: txt(), descripcion: txt(), responsable: txt(), fecha_compromiso: fecha(), estado: en(['pendiente', 'en_curso', 'en_revision', 'aprobado', 'rechazado', 'no_aplica']), criterios: txt('Criterios de aceptación (calidad)') } }),
  H({ name: 'ejecucion.revisar_calidad', modulo: 'ejecucion', tipo: 'escritura', description: 'Revisión de calidad de un entregable contra sus criterios. «cumple» con aprobar=true lo aprueba; «no_cumple» lo rechaza (exige nota).', props: { id: id('Id del entregable'), calidad: en(['cumple', 'no_cumple', 'sin_revisar']), nota: txt(), aprobar: bool() }, required: ['id', 'calidad'], ruta: ['POST', '/api/ejecucion/entregables/:id/calidad'] }),
  // ───────── 4. Control ─────────
  H({ name: 'control.tablero', modulo: 'control', tipo: 'lectura', description: 'Indicadores por proyecto (avance real vs. plan, PV, EV, AC, SPI, CPI, EAC, salud), matriz de riesgos 5×5, cambios y auditorías por estado y alertas.', props: { proyecto: id('Opcional') }, ruta: ['GET', '/api/control/tablero'] }),
  ...CRUD({ modulo: 'control', base: 'control', entidad: 'riesgos', singular: 'riesgo', plural: 'riesgos', required: ['proyecto_id', 'descripcion'], borra: 'staff', filtros: { ...FP, estado: 'identificado, en_tratamiento, materializado o cerrado' },
    props: { proyecto_id: P, tipo: en(['amenaza', 'oportunidad']), categoria: txt(), descripcion: txt(), causa: txt(), efecto: txt(), probabilidad: id('1-5'), impacto: id('1-5'), estrategia: en(['mitigar', 'evitar', 'transferir', 'aceptar', 'explotar', 'mejorar', 'compartir', 'escalar']), plan: txt('Acciones de respuesta'), responsable: txt(), fecha_revision: fecha(), estado: en(['identificado', 'en_tratamiento', 'materializado', 'cerrado']), prob_residual: id('1-5'), imp_residual: id('1-5'), impacto_costo: num() } }),
  ...CRUD({ modulo: 'control', base: 'control', entidad: 'cambios', singular: 'cambio', plural: 'cambios', required: ['proyecto_id', 'titulo'], borra: 'staff', filtros: { ...FP, estado: 'solicitado, en_analisis, aprobado, rechazado o implementado' },
    props: { proyecto_id: P, titulo: txt(), descripcion: txt(), motivo: txt(), solicitado_por: txt(), fecha: fecha(), impacto_dias: id('Días que suma (o resta) al cronograma'), impacto_costo: num('Pesos que suma (o resta) al presupuesto'), impacto_alcance: txt(), estado: en(['solicitado', 'en_analisis']) } }),
  H({ name: 'control.decidir_cambio', modulo: 'control', rol: 'admin', tipo: 'escritura', description: 'Comité de cambios: aprueba, rechaza (con nota) o marca implementada una solicitud. Con aplicar=true al aprobar, suma el impacto a la fecha de fin y al presupuesto.', props: { id: id('Id del cambio'), decision: en(['aprobado', 'rechazado', 'implementado']), nota: txt(), aplicar: bool() }, required: ['id', 'decision'], ruta: ['POST', '/api/control/cambios/:id/decidir'] }),
  ...CRUD({ modulo: 'control', base: 'control', entidad: 'auditorias', singular: 'auditoria', plural: 'auditorias', required: ['proyecto_id'], borra: 'staff', filtros: FP,
    props: { proyecto_id: P, fecha: fecha(), tipo: en(['calidad', 'proceso', 'financiera', 'cumplimiento', 'tecnica']), auditor: txt(), alcance: txt(), hallazgos: txt(), acciones: txt(), calificacion: id('0-100'), estado: en(['planeada', 'en_curso', 'con_hallazgos', 'cerrada']), fecha_cierre: fecha() } }),
  // ───────── 5. Cierre y mejora ─────────
  H({ name: 'cierre.tablero', modulo: 'cierre', tipo: 'lectura', description: 'Beneficios esperados vs. logrados, lecciones por categoría, proyectos cerrados con su cumplimiento y evaluaciones financieras.', ruta: ['GET', '/api/cierre/tablero'] }),
  H({ name: 'cierre.cerrar_proyecto', modulo: 'cierre', tipo: 'escritura', description: 'Registra el acta de cierre (resultado, % de cumplimiento, satisfacción, quién acepta). Si lo hace el propietario o un administrador, el proyecto queda cerrado.', props: { id: P, cierre_fecha: fecha(), cierre_resultado: txt(), cierre_cumplimiento: id('0-100'), cierre_satisfaccion: id('0-100'), cierre_aceptado_por: txt() }, required: ['id', 'cierre_resultado'], ruta: ['POST', '/api/cierre/cerrar/:id'] }),
  ...CRUD({ modulo: 'cierre', base: 'cierre', entidad: 'lecciones', singular: 'leccion', plural: 'lecciones', required: ['proyecto_id', 'situacion'], borra: 'staff', filtros: { ...FP, tipo: 'acierto o mejora' },
    props: { proyecto_id: P, fecha: fecha(), fase: FASE, categoria: txt(), tipo: en(['acierto', 'mejora']), situacion: txt(), aprendizaje: txt(), recomendacion: txt() } }),
  ...CRUD({ modulo: 'cierre', base: 'cierre', entidad: 'beneficios', singular: 'beneficio', plural: 'beneficios', required: ['proyecto_id', 'nombre'], borra: 'staff', filtros: FP,
    props: { proyecto_id: P, nombre: txt(), tipo: en(['financiero', 'operativo', 'estrategico', 'cliente', 'social']), indicador: txt(), linea_base: txt(), meta: txt(), resultado: txt(), valor_esperado: num(), valor_real: num(), fecha_medicion: fecha(), estado: en(['esperado', 'en_medicion', 'logrado', 'parcial', 'no_logrado']) } }),
  ...CRUD({ modulo: 'cierre', base: 'cierre', entidad: 'evaluaciones', singular: 'evaluacion', plural: 'evaluaciones', required: ['proyecto_id', 'nombre'], borra: 'staff', filtros: FP,
    props: { proyecto_id: P, nombre: txt(), fecha: fecha(), inversion: num('Inversión inicial en pesos'), tasa: num('Tasa de descuento anual %'), flujos: { type: 'array', items: { type: 'number' }, description: 'Flujo neto de cada año' }, comentario: txt() } }),
];
