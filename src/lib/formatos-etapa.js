// Formatos de la PMO para los documentos requeridos de cada etapa (Ideación, Factibilidad, Desarrollo, Cierre y Control de cambios).
// Solo documentos de texto y presentaciones: los Excel (XLSX) no llevan formato, se suben como archivo.
// Al crear en la app un documento que falta, se parte de su formato (si la PMO no cargó una plantilla propia con el mismo nombre).
// Mismo formato de texto que documentos-pmi.js (# título, ## encabezado, - lista, > nota, | tabla |). Lo de [corchetes] se reemplaza.

const ACTA_REUNION = `
# Acta de reunión
| Campo | Detalle |
|---|---|
| Proyecto | [Proyecto] |
| Etapa | [Etapa] |
| Fecha y hora | [Fecha] · [Hora] |
| Lugar o enlace | [Lugar] |
| Tipo | [Seguimiento / Presentación ante la PMO / Comité / Técnica] |
| Convoca | [Nombre — rol] |
## Asistentes
| Nombre | Rol | Área o empresa | Asistió |
|---|---|---|---|
[Asistentes]
## Objetivo de la reunión
[Para qué se reunió el equipo.]
## Temas tratados
[Temas]
## Decisiones
| # | Decisión | Quién decide |
|---|---|---|
| 1 | [ ] | [ ] |
## Compromisos
| # | Acción | Responsable | Fecha |
|---|---|---|---|
| 1 | [ ] | [ ] | [ ] |
## Riesgos o temas abiertos
- [ ]
## Próxima reunión
[Fecha, hora y temas.]
> Esta acta se adjunta a la etapa y cuenta para su aprobación. Guárdala el mismo día de la reunión.
`;

const presentacion = (titulo, diapositivas) => `
# ${titulo}
> Formato de presentación: cada encabezado es una diapositiva. Escribe aquí el contenido o adjunta el archivo PPT final.
${diapositivas.map(([t, items], i) => `## Diapositiva ${i + 1} · ${t}\n${items.map((x) => `- ${x}`).join('\n')}`).join('\n')}
`;

export const FORMATOS_ETAPA = [
  // ---------- Ideación ----------
  { linea: 'ideacion', titulo: 'Acta de reunión', md: ACTA_REUNION },
  { linea: 'ideacion', titulo: 'Presentación puerta 1', md: presentacion('Presentación puerta 1 — [Proyecto]', [
    ['Portada', ['Nombre del proyecto, plataforma y PM', 'Objetivo estratégico: Fortalecer / Crecer / Transformar', 'Fecha de presentación']],
    ['El problema o la oportunidad', ['Qué pasa hoy (con datos)', 'A quién afecta y cuánto cuesta no hacer nada']],
    ['La propuesta', ['Qué se va a hacer', 'Alcance: qué entra y qué no']],
    ['Beneficios esperados', ['Ahorro, capacidad, calidad o seguridad', 'Indicador y meta']],
    ['Inversión y tiempo estimados', ['CAPEX / GCAPEX / OPEX preliminar', 'Duración e hitos']],
    ['Riesgos principales', ['Los 3 riesgos más altos y cómo se manejan']],
    ['Lo que se pide a la PMO', ['Aprobación para pasar a Factibilidad', 'Recursos o apoyo requerido']]]) },
  { linea: 'ideacion', titulo: 'Plan de proyecto', md: `
# Plan de proyecto — [Proyecto]
## Resumen
[Qué se hará, para qué y en cuánto tiempo.]
## Objetivo general
[ ]
## Objetivos específicos
1. [ ]
## Alcance preliminar
- Incluye: [ ]
- No incluye: [ ]
## Fases e hitos
| Fase | Hito | Fecha estimada |
|---|---|---|
| Ideación | Aprobación puerta 1 | [ ] |
| Factibilidad | Caso de negocio aprobado | [ ] |
| Desarrollo | Puesta en marcha | [ ] |
| Cierre | Entrega a operación | [ ] |
## Equipo
| Rol | Nombre | Dedicación |
|---|---|---|
| PM | [ ] | [ ] |
## Supuestos y restricciones
- [ ]
` },
  { linea: 'ideacion', titulo: 'Documento de alcance', md: `
# Documento de alcance — [Proyecto]
## Descripción del producto o servicio
[ ]
## Entregables
| # | Entregable | Criterio de aceptación |
|---|---|---|
| 1 | [ ] | [ ] |
## Fuera del alcance
- [ ]
## Supuestos
- [ ]
## Restricciones
- [Presupuesto, fechas, normas, paradas de planta]
## Aprobación del alcance
| Nombre | Rol | Fecha |
|---|---|---|
| [ ] | Sponsor | [ ] |
` },
  { linea: 'ideacion', titulo: 'Mapa de actores', md: `
# Mapa de actores (interesados) — [Proyecto]
| Actor | Rol o área | Interés | Influencia | Estrategia |
|---|---|---|---|---|
| [ ] | [ ] | Alto / Medio / Bajo | Alta / Media / Baja | Gestionar de cerca / Mantener satisfecho / Informar / Monitorear |
## Cómo se comunicará cada grupo
- [Actor]: [medio y frecuencia]
> Alto interés y alta influencia: gestionarlos de cerca e incluirlos en las reuniones de cada puerta.
` },
  { linea: 'ideacion', titulo: 'Gestión de riesgos', md: `
# Gestión de riesgos — [Proyecto]
## Riesgos identificados
| # | Riesgo | Causa | Probabilidad (%) | Impacto (%) | Respuesta | Responsable |
|---|---|---|---|---|---|---|
| 1 | [ ] | [ ] | [ ] | [ ] | Evitar / Mitigar / Transferir / Aceptar | [ ] |
## Plan de respuesta de los riesgos altos
- [ ]
> Registra también cada riesgo en Gestión → Riesgo del proyecto para que entre en la matriz.
` },
  // ---------- Factibilidad ----------
  { linea: 'factibilidad', titulo: 'Acta de reunión', md: ACTA_REUNION },
  { linea: 'factibilidad', titulo: 'Estudio de viabilidad técnica', md: `
# Estudio de viabilidad técnica — [Proyecto]
## Situación actual
[Equipos, capacidad, condiciones de la planta.]
## Alternativas evaluadas
| Alternativa | Descripción | Ventajas | Desventajas | Costo estimado |
|---|---|---|---|---|
| A | [ ] | [ ] | [ ] | [ ] |
| B | [ ] | [ ] | [ ] | [ ] |
## Requisitos técnicos
- Espacio, energía, servicios industriales: [ ]
- Normas e inocuidad: [ ]
- Integración con líneas existentes: [ ]
## Proveedores consultados
| Proveedor | Oferta | Tiempo de entrega |
|---|---|---|
| [ ] | [ ] | [ ] |
## Conclusión técnica
[Alternativa recomendada y por qué.]
` },
  { linea: 'factibilidad', titulo: 'Informe de factibilidad', md: `
# Informe de factibilidad — [Proyecto]
## Resumen ejecutivo
[Recomendación: hacer / no hacer / hacer con ajustes.]
## Factibilidad técnica
[ ]
## Factibilidad económica
| Indicador | Valor |
|---|---|
| Inversión total | [ ] |
| Ahorro o beneficio mensual | [ ] |
| VPN | [ ] |
| TIR | [ ] |
| Payback (meses) | [ ] |
## Factibilidad operativa
[Impacto en producción, personal y mantenimiento.]
## Riesgos principales
- [ ]
## Recomendación a la PMO
[ ]
> Las cifras deben coincidir con la Evaluación financiera del proyecto.
` },
  { linea: 'factibilidad', titulo: 'Evaluación de riesgos', md: `
# Evaluación de riesgos — [Proyecto]
| # | Riesgo | Probabilidad (%) | Impacto (%) | Nivel | Respuesta | Riesgo residual |
|---|---|---|---|---|---|---|
| 1 | [ ] | [ ] | [ ] | Alto / Medio / Bajo | [ ] | [ ] |
## Riesgo de oportunidad perdida
[Qué se pierde si el proyecto no se hace o se retrasa.]
## Reserva de contingencia
[Monto o porcentaje y cómo se usará.]
` },
  { linea: 'factibilidad', titulo: 'Presentación a stakeholders', md: presentacion('Presentación a stakeholders — [Proyecto]', [
    ['Portada', ['Proyecto, plataforma, PM y fecha']],
    ['Recordatorio de puerta 1', ['Problema, propuesta y lo aprobado en ideación']],
    ['Alternativa recomendada', ['Por qué esta y no las otras']],
    ['Números del proyecto', ['Inversión CAPEX / GCAPEX / OPEX', 'VPN, TIR y payback']],
    ['Cronograma', ['Fases, hitos y paradas de planta requeridas']],
    ['Riesgos y mitigación', ['Riesgos altos y su respuesta']],
    ['Decisión requerida', ['Aprobación para pasar a Desarrollo']]]) },
  // ---------- Desarrollo ----------
  { linea: 'desarrollo', titulo: 'Acta de reunión', md: ACTA_REUNION },
  { linea: 'desarrollo', titulo: 'Especificaciones detalladas', md: `
# Especificaciones detalladas — [Proyecto]
## Alcance técnico
[ ]
## Especificaciones
| Ítem | Especificación | Norma o referencia | Responsable |
|---|---|---|---|
| [Equipo / sistema] | [ ] | [ ] | [ ] |
## Planos e ingeniería de detalle
- [Plano o documento — versión]
## Interfaces con lo existente
- [Mecánicas, eléctricas, de control]
## Criterios de aceptación
- [ ]
` },
  { linea: 'desarrollo', titulo: 'Plan de pruebas', md: `
# Plan de pruebas — [Proyecto]
## Tipo de pruebas
- FAT (en fábrica del proveedor): [ ]
- SAT (en sitio): [ ]
- Pruebas con producto: [ ]
## Casos de prueba
| # | Prueba | Criterio de aceptación | Resultado | Fecha | Responsable |
|---|---|---|---|---|---|
| 1 | [ ] | [ ] | Cumple / No cumple | [ ] | [ ] |
## Hallazgos y acciones
- [ ]
## Aprobación de las pruebas
| Nombre | Rol | Firma / fecha |
|---|---|---|
| [ ] | Producción | [ ] |
| [ ] | Mantenimiento | [ ] |
` },
  { linea: 'desarrollo', titulo: 'Manual de usuario', md: `
# Manual de usuario — [Equipo o sistema]
## Para qué sirve
[ ]
## Seguridad
> [Elementos de protección, bloqueos y riesgos del equipo.]
## Arranque
1. [ ]
## Operación normal
1. [ ]
## Paro y limpieza
1. [ ]
## Fallas frecuentes
| Falla | Causa probable | Qué hacer |
|---|---|---|
| [ ] | [ ] | [ ] |
## Mantenimiento básico
| Actividad | Frecuencia | Responsable |
|---|---|---|
| [ ] | [ ] | [ ] |
` },
  { linea: 'desarrollo', titulo: 'Presentación de avance', md: presentacion('Presentación de avance — [Proyecto]', [
    ['Portada', ['Proyecto, PM y fecha de corte']],
    ['Avance general', ['% real vs. planeado', 'Hitos logrados']],
    ['Costos', ['Presupuesto vs. ejecutado (CAPEX / GCAPEX / OPEX)', 'Órdenes internas']],
    ['Cronograma', ['Lo que viene y fechas críticas']],
    ['Riesgos y cambios', ['Riesgos activos', 'Cambios solicitados o aprobados']],
    ['Decisiones requeridas', ['Lo que se necesita de la PMO o del comité']]]) },
  // ---------- Cierre ----------
  { linea: 'cierre', titulo: 'Acta de reunión', md: ACTA_REUNION },
  { linea: 'cierre', titulo: 'Acta de cierre', md: `
# Acta de cierre — [Proyecto]
| Campo | Detalle |
|---|---|
| Fecha de cierre | [ ] |
| PM | [ ] |
| Sponsor | [ ] |
## Resultado del proyecto
[Qué se logró frente al objetivo.]
## Cumplimiento
| Aspecto | Planeado | Real | Cumplimiento |
|---|---|---|---|
| Alcance | [ ] | [ ] | [ ]% |
| Costo | [ ] | [ ] | [ ]% |
| Tiempo | [ ] | [ ] | [ ]% |
## Entregables recibidos
- [ ]
## Pendientes que pasan a operación
| Pendiente | Responsable | Fecha |
|---|---|---|
| [ ] | [ ] | [ ] |
## Aprobación
| Nombre | Rol | Firma / fecha |
|---|---|---|
| [ ] | Sponsor | [ ] |
| [ ] | PMO | [ ] |
` },
  { linea: 'cierre', titulo: 'Informe de cierre', md: `
# Informe de cierre — [Proyecto]
## Resumen
[ ]
## Resultados frente a los objetivos
| Objetivo | Indicador | Meta | Resultado |
|---|---|---|---|
| [ ] | [ ] | [ ] | [ ] |
## Costo final
| Tipo | Presupuesto | Ejecutado | Diferencia |
|---|---|---|---|
| CAPEX | [ ] | [ ] | [ ] |
| GCAPEX | [ ] | [ ] | [ ] |
| OPEX | [ ] | [ ] | [ ] |
## Tiempo
[Fecha planeada vs. real y causas de la diferencia.]
## Beneficios
[Cómo y cuándo se medirán.]
` },
  { linea: 'cierre', titulo: 'Lecciones aprendidas', md: `
# Lecciones aprendidas — [Proyecto]
| # | Situación | Qué funcionó | Qué mejorar | Recomendación | Categoría |
|---|---|---|---|---|---|
| 1 | [ ] | [ ] | [ ] | [ ] | Técnica / Proveedores / Costos / Tiempos / Equipo |
> Regístralas también en Cierre → Lecciones aprendidas para que queden en la base de conocimiento de la PMO.
` },
  { linea: 'cierre', titulo: 'Acta de entrega a operación', md: `
# Acta de entrega a operación — [Proyecto]
| Campo | Detalle |
|---|---|
| Fecha | [ ] |
| Entrega | [PM — Proyectos] |
| Recibe | [Jefe de producción / mantenimiento] |
## Qué se entrega
| Equipo o sistema | Estado | Observaciones |
|---|---|---|
| [ ] | Operando / Con pendientes | [ ] |
## Documentación entregada
- Manuales de usuario y de mantenimiento
- Planos actualizados
- Repuestos críticos y garantías
## Capacitación realizada
| Tema | Personas | Fecha |
|---|---|---|
| [ ] | [ ] | [ ] |
## Firmas
| Nombre | Rol | Firma / fecha |
|---|---|---|
| [ ] | Entrega | [ ] |
| [ ] | Recibe | [ ] |
` },
  // ---------- Control de cambios ----------
  { linea: 'cambios', titulo: 'Gestión del cambio', md: `
# Gestión del cambio — [Proyecto]
| Campo | Detalle |
|---|---|
| Cambio solicitado | [ ] |
| Solicitado por | [ ] |
| Fecha | [ ] |
## Motivo
[ ]
## Impacto
| Aspecto | Impacto |
|---|---|
| Alcance | [ ] |
| Tiempo (días) | [ ] |
| Costo | [ ] |
| Riesgos | [ ] |
## Decisión
[Aprobado / Rechazado — por quién y cuándo.]
> Registra el cambio en Gestión → Control de cambios para que la PMO lo decida en la Central.
` },
];

const LLAVE = (linea, titulo) => `${linea}|${String(titulo).toLowerCase()}`;
const POR_LLAVE = new Map(FORMATOS_ETAPA.map((f) => [LLAVE(f.linea, f.titulo), f]));
// Formato para un documento requerido de una etapa (o null si no tiene, p. ej. los Excel).
export const formatoDe = (linea, titulo) => POR_LLAVE.get(LLAVE(linea, titulo)) || null;
