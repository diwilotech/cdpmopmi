// Biblioteca PMI de ejemplo para Documentación: el apartado «Oficina PMO» (tipos de PMO, roles, certificaciones, RACI, gobierno)
// y una plantilla por cada documento clave de las fases (inicio, planificación, ejecución, control y cierre).
// Se escriben como texto con atajos (# título, ## encabezado, - lista, 1. numerada, > nota, --- separador, | tabla | con | barras |) y se convierten a bloques.
// Referencia: PMBOK® (PMI) y prácticas comunes de PMO. Los textos entre [corchetes] son para reemplazar en cada proyecto.

export function aBloques(md) {
  const out = [];
  let lista = null, tabla = null;
  const cerrar = () => {
    if (lista) { out.push({ tipo: lista.tipo, texto: lista.items.join('\n') }); lista = null; }
    if (tabla) { out.push({ tipo: 'tabla', encabezado: 1, filas: tabla }); tabla = null; }
  };
  for (const raw of md.trim().split('\n')) {
    const l = raw.trim();
    if (!l) { cerrar(); continue; }
    let m;
    if (l.startsWith('|')) {   // tabla: | a | b |  (la fila |---|---| se ignora)
      if (lista) { out.push({ tipo: lista.tipo, texto: lista.items.join('\n') }); lista = null; }
      if (/^\|[\s:|-]+\|$/.test(l)) continue;
      (tabla ||= []).push(l.replace(/^\||\|$/g, '').split('|').map((x) => x.trim()));
      continue;
    }
    if (tabla) { out.push({ tipo: 'tabla', encabezado: 1, filas: tabla }); tabla = null; }
    if (l === '---') { cerrar(); out.push({ tipo: 'separador' }); }
    else if ((m = l.match(/^##\s+(.*)/))) { cerrar(); out.push({ tipo: 'subtitulo', texto: m[1] }); }
    else if ((m = l.match(/^#\s+(.*)/))) { cerrar(); out.push({ tipo: 'titulo', texto: m[1] }); }
    else if ((m = l.match(/^>\s+(.*)/))) { cerrar(); out.push({ tipo: 'destacado', texto: m[1] }); }
    else if ((m = l.match(/^[-*]\s+(.*)/)) || (m = l.match(/^\d+\.\s+(.*)/))) {
      const tipo = /^\d/.test(l) ? 'numerada' : 'lista';
      if (lista && lista.tipo !== tipo) cerrar();
      (lista ||= { tipo, items: [] }).items.push(m[1]);
    } else { cerrar(); out.push({ tipo: 'texto', texto: l }); }
  }
  cerrar();
  return out;
}

const OFICINA = 'Oficina PMO';
const F = { inicio: '1. Inicio', planificacion: '2. Planificación', ejecucion: '3. Ejecución', control: '4. Monitoreo y control', cierre: '5. Cierre' };
export const CARPETAS_PMI = [OFICINA, ...Object.values(F)];

export const DOCUMENTOS_PMI = [
  // ======================= OFICINA PMO =======================
  { carpeta: OFICINA, titulo: 'Qué es la Oficina PMO y sus tipos', descripcion: 'La PMO, sus tres tipos según el grado de control y sus variantes por alcance.', md: `
# La Oficina de Gestión de Proyectos (PMO)
La PMO es el área que **estandariza el gobierno de los proyectos** y facilita que se compartan recursos, metodologías, herramientas y técnicas. Su razón de ser: que la organización haga **los proyectos correctos** (alineados a la estrategia) y los haga **bien** (a tiempo, en costo y con calidad).
> En esta app, la PMO se configura en Oficina PMO → Tipo de PMO. El tipo elegido define cuánto control se ejerce (por ejemplo, el umbral de las órdenes de ejecución).
## Tipos de PMO según su grado de control (PMI)
- **De apoyo (supportive) — control bajo.** Actúa como consultora: ofrece plantillas, buenas prácticas, capacitación y lecciones aprendidas. Los proyectos deciden si las usan. Ideal cuando la organización empieza o los proyectos ya funcionan bien.
- **De control (controlling) — control medio.** Da apoyo y además **exige cumplimiento**: uso de la metodología y plantillas, informes periódicos, revisiones de fase (gates) y auditorías. Es el modelo más común.
- **Directiva (directive) — control alto.** **Dirige los proyectos**: los gerentes de proyecto dependen de la PMO y le reportan. Frecuente en sectores muy regulados o de alto riesgo.
## Tipos de PMO según su alcance
- **PMO empresarial (EPMO):** gobierna todo el portafolio de la organización; reporta a la alta dirección.
- **PMO departamental o de unidad de negocio:** atiende los proyectos de un área (TI, ingeniería, marketing…).
- **PMO de programa:** coordina los proyectos relacionados de un programa y sus beneficios conjuntos.
- **PMO de proyecto (project office):** apoyo administrativo a un proyecto grande o crítico; se disuelve al cerrarlo.
- **Centro de excelencia (CoE):** dueño de la metodología, la formación y la madurez en gestión de proyectos.
- **PMO ágil (VMO / LACE):** orienta el flujo de valor en organizaciones ágiles (por ejemplo, con SAFe).
## Funciones típicas de una PMO
1. Definir y mantener la metodología, plantillas y herramientas.
2. Priorizar y seleccionar proyectos según la estrategia (gestión del portafolio).
3. Hacer seguimiento: tablero, indicadores (SPI, CPI), riesgos y alertas.
4. Administrar el gobierno: aprobaciones, órdenes de ejecución, control de cambios y revisiones de fase.
5. Asignar y balancear recursos entre proyectos.
6. Formar a los gerentes de proyecto y gestionar el conocimiento (lecciones aprendidas).
7. Asegurar la calidad mediante auditorías y revisiones.
` },
  { carpeta: OFICINA, titulo: 'Roles y responsabilidades de la PMO', descripcion: 'Quién es quién: sponsor, comité, director de la PMO, gerentes de portafolio, programa y proyecto, analistas y equipo.', md: `
# Roles y responsabilidades
Cada persona del equipo tiene un **rol de acceso** a la app (propietario, administrador o personal) y un **rol PMO** que describe su responsabilidad en la gestión de proyectos. El rol PMO se asigna en Oficina PMO → Personas y roles.
> Aprueban en la Central de aprobaciones: el propietario, los administradores y los roles de dirección (sponsor, comité directivo, director de la PMO, gerente de portafolio y gerente de programa).
## Dirección y gobierno
- **Patrocinador (sponsor):** ejecutivo que financia el proyecto y responde por sus beneficios. Aprueba el acta de constitución, las órdenes de ejecución y el cierre; resuelve lo que escala el PM.
- **Comité directivo (steering committee):** grupo de directivos que prioriza el portafolio, aprueba o cancela proyectos y decide los cambios mayores (comité de control de cambios).
- **Director de la PMO:** lidera la oficina; define la metodología, el gobierno y los indicadores; informa a la alta dirección del estado del portafolio.
- **Gerente de portafolio:** selecciona y equilibra el conjunto de proyectos y programas para maximizar el valor estratégico con los recursos disponibles.
- **Gerente de programa:** coordina proyectos relacionados para lograr beneficios que no se obtendrían por separado; gestiona sus dependencias.
## Gestión de proyectos
- **Gerente de proyecto (PM):** responsable de lograr los objetivos del proyecto: planifica, ejecuta, controla y cierra. En la app edita sus proyectos (un proyecto puede tener varios PM).
- **Coordinador de proyecto:** apoya al PM en el seguimiento de tareas, actas, agendas y documentación.
- **Planificador (scheduler):** construye y actualiza el cronograma, la línea base y la ruta crítica.
- **Responsable de calidad:** define los criterios de aceptación y revisa los entregables.
## Soporte de la PMO
- **Analista PMO:** consolida indicadores, prepara informes y tableros, revisa que los proyectos usen la metodología.
- **Administrador PMO:** mantiene las herramientas, plantillas, el repositorio documental y la información de los proyectos.
## Equipo y entorno
- **Dueño de producto (product owner):** en proyectos ágiles, prioriza el trabajo según el valor para el negocio.
- **Scrum master / facilitador:** facilita el método ágil y quita impedimentos al equipo.
- **Miembro del equipo:** ejecuta las tareas y produce los entregables.
- **Interesado (stakeholder):** persona o grupo afectado por el proyecto; se le informa y se gestionan sus expectativas.
` },
  { carpeta: OFICINA, titulo: 'Certificaciones PMI', descripcion: 'Las certificaciones del Project Management Institute y para qué rol sirve cada una.', md: `
# Certificaciones del PMI
El Project Management Institute (PMI) certifica a los profesionales según su rol y experiencia. En Personas y roles puedes registrar las certificaciones de cada persona.
## Gestión de proyectos, programas y portafolios
- **CAPM (Certified Associate in Project Management):** nivel de entrada; para quien empieza o apoya proyectos (coordinadores, analistas).
- **PMP (Project Management Professional):** la certificación de referencia para gerentes de proyecto con experiencia.
- **PgMP (Program Management Professional):** para gerentes de programa.
- **PfMP (Portfolio Management Professional):** para gerentes de portafolio y directivos de la PMO.
## Especialidades
- **PMI-ACP (Agile Certified Practitioner):** prácticas ágiles (Scrum, Kanban, Lean, XP).
- **PMI-RMP (Risk Management Professional):** gestión de riesgos.
- **PMI-SP (Scheduling Professional):** planificación y cronogramas.
- **PMI-PBA (Professional in Business Analysis):** análisis de negocio y requisitos.
- **PMI-CP (Construction Professional):** gestión de proyectos de construcción.
- **PMI-PMOCP (PMO Certified Practitioner):** para quienes trabajan en una PMO.
## Disciplined Agile
- **DASM / DASSM:** Disciplined Agile Scrum Master y Senior Scrum Master.
> Verifica siempre los requisitos vigentes en pmi.org: cambian con el tiempo.
` },
  { carpeta: OFICINA, titulo: 'Matriz RACI de la PMO', descripcion: 'Quién es Responsable, quién Aprueba, a quién se Consulta y a quién se Informa en cada proceso.', md: `
# Matriz RACI de la PMO
**R** = responsable (lo hace) · **A** = aprueba (rinde cuentas) · **C** = consultado · **I** = informado.
## Selección y aprobación de proyectos
- Caso de negocio: R PM · A sponsor · C gerente de portafolio · I director PMO
- Priorización del portafolio: R gerente de portafolio · A comité directivo · C director PMO · I PM
- Acta de constitución: R PM · A sponsor · C director PMO · I equipo e interesados
## Planificación
- Plan de gestión del proyecto: R PM · A sponsor · C director PMO, planificador · I equipo
- Cronograma y presupuesto (línea base): R planificador, PM · A sponsor · C analista PMO · I equipo
## Ejecución
- Orden de ejecución: R PM · A sponsor o director PMO · C gerente de programa · I equipo
- Entregables: R miembro del equipo · A PM / responsable de calidad · C dueño de producto · I sponsor
## Monitoreo y control
- Informe de estado: R PM · A director PMO · C analista PMO · I sponsor, comité
- Solicitud de cambio: R PM · A comité de cambios · C sponsor · I equipo
- Auditoría: R analista PMO / calidad · A director PMO · C PM · I sponsor
## Cierre
- Acta de cierre y aceptación: R PM · A sponsor · C director PMO · I interesados
- Lecciones aprendidas: R PM y equipo · A director PMO · C analista PMO · I toda la organización
` },
  { carpeta: OFICINA, titulo: 'Gobierno, aprobaciones y órdenes de ejecución', descripcion: 'Cómo fluye cada decisión por la Central de aprobaciones.', md: `
# Gobierno de la PMO
Toda decisión importante pasa por la **Central de aprobaciones** (Oficina PMO → Aprobaciones): allí la dirección ve en un solo lugar lo que espera su firma y lo aprueba o rechaza con una nota. Cada decisión queda en el historial del proyecto y en la bitácora de aprobaciones.
## Qué se aprueba
1. **Proyectos en propuesta:** pasan a aprobados o se cancelan.
2. **Órdenes de ejecución:** autorizan iniciar un trabajo con alcance, responsable, fechas y presupuesto.
3. **Solicitudes de cambio:** al aprobarlas se puede sumar su impacto a la fecha de fin y al presupuesto.
4. **Entregables en revisión:** se aceptan (calidad «cumple») o se devuelven.
5. **Documentos en revisión:** se aprueban o vuelven a borrador con observaciones.
6. **Actas de cierre:** al aprobarlas el proyecto queda cerrado.
## Ciclo de una orden de ejecución
1. El PM la crea en **borrador** con alcance, entregables, responsable, fechas y presupuesto.
2. La envía: queda **pendiente** en la central (si la PMO definió un umbral y la orden no lo supera, se aprueba sola).
3. Un aprobador la **aprueba** o la **rechaza** con una nota (si se rechaza, el PM la corrige y la vuelve a enviar).
4. El PM la pone **en ejecución** y, al terminar, la marca **completada**. Puede anularla explicando por qué.
> Una orden enviada ya no cambia su alcance, fechas ni presupuesto: si algo cambia, se anula y se crea otra. Así la orden aprobada es la que se cumple.
` },
  { carpeta: OFICINA, titulo: 'Metodología de gestión de proyectos', descripcion: 'Las cinco fases (grupos de procesos) y los documentos que pide la PMO en cada una.', md: `
# Metodología de la PMO
La metodología sigue los cinco grupos de procesos del PMBOK. Cada fase termina con una revisión (gate) en la que la dirección decide si el proyecto continúa.
## 1. Inicio
Se justifica y autoriza el proyecto. Documentos: caso de negocio, acta de constitución, registro de interesados.
## 2. Planificación
Se define cómo se hará: alcance y EDT, cronograma, costos, calidad, recursos, comunicaciones, riesgos y adquisiciones. Documentos: plan de gestión del proyecto, enunciado del alcance, plan de comunicaciones, plan de riesgos, plan de calidad.
## 3. Ejecución
Se hace el trabajo con órdenes de ejecución aprobadas. Documentos: órdenes de ejecución, actas de reunión, informes de estado.
## 4. Monitoreo y control
Se mide contra la línea base (SPI, CPI), se gestionan riesgos y cambios y se audita. Documentos: informe de desempeño, solicitudes de cambio, informes de auditoría.
## 5. Cierre
Se entregan los resultados, se aceptan formalmente y se aprende. Documentos: acta de aceptación de entregables, acta de cierre, lecciones aprendidas.
> Usa «Aplicar documentación PMI» en un proyecto para copiar estas plantillas como borradores del proyecto.
` },

  // ======================= INICIO =======================
  { carpeta: F.inicio, fase: 'inicio', titulo: 'Caso de negocio', descripcion: 'Justifica la inversión: problema, alternativas, costos, beneficios y riesgos.', md: `
# Caso de negocio — [Nombre del proyecto]
## 1. Problema u oportunidad
[Qué situación se quiere resolver y qué pasa si no se hace nada.]
## 2. Alineación estratégica
[Objetivo estratégico al que aporta y cómo.]
## 3. Alternativas evaluadas
1. [Alternativa A] — ventajas, desventajas, costo aproximado.
2. [Alternativa B] — ventajas, desventajas, costo aproximado.
3. No hacer nada — consecuencias.
## 4. Solución recomendada
[Alternativa elegida y por qué.]
## 5. Costos y beneficios
- Inversión estimada: [$]
- Beneficios esperados por año: [$ / indicadores]
- VPN, TIR y payback: [ver Cierre → Evaluación financiera]
## 6. Riesgos principales
- [Riesgo] — probabilidad, impacto, respuesta.
## 7. Decisión solicitada
> [Aprobación para pasar a constituir el proyecto con un presupuesto de $… y un plazo de … meses.]
` },
  { carpeta: F.inicio, fase: 'inicio', titulo: 'Acta de constitución del proyecto', descripcion: 'Autoriza formalmente el proyecto y da autoridad al PM.', md: `
# Acta de constitución — [Nombre del proyecto]
**Código:** [PRY-000] · **Sponsor:** [nombre] · **Gerente de proyecto:** [nombre] · **Fecha:** [aaaa-mm-dd]
## Propósito y justificación
[Por qué se hace el proyecto.]
## Objetivos medibles
- [Objetivo 1 — indicador y meta]
- [Objetivo 2 — indicador y meta]
## Descripción de alto nivel y límites
[Qué incluye y qué no incluye.]
## Requisitos de alto nivel
- [Requisito]
## Hitos principales
- [Hito] — [fecha]
## Presupuesto resumido
[$ total, fuente de financiación.]
## Riesgos iniciales
- [Riesgo]
## Interesados clave
- [Nombre — rol — interés]
## Criterios de éxito y de aprobación
[Quién da por exitoso el proyecto y con qué criterios.]
## Autoridad del gerente de proyecto
[Decisiones de equipo, presupuesto y cambios que puede tomar sin escalar.]
---
**Aprobación:** Sponsor [firma] · Director PMO [firma]
` },
  { carpeta: F.inicio, fase: 'inicio', titulo: 'Registro de interesados', descripcion: 'Quiénes son, qué esperan, su poder e interés y cómo gestionarlos.', md: `
# Registro de interesados — [Nombre del proyecto]
Para cada interesado anota: nombre, cargo u organización, rol en el proyecto, expectativas, poder (alto/bajo), interés (alto/bajo) y estrategia.
## Matriz poder / interés
- **Poder alto, interés alto:** gestionar de cerca (reuniones, decisiones conjuntas).
- **Poder alto, interés bajo:** mantener satisfecho (informes ejecutivos).
- **Poder bajo, interés alto:** mantener informado (boletines, demos).
- **Poder bajo, interés bajo:** monitorear.
## Interesados
- [Nombre] — [cargo] — [expectativa] — poder [ ] / interés [ ] — [estrategia]
- [Nombre] — [cargo] — [expectativa] — poder [ ] / interés [ ] — [estrategia]
` },

  // ======================= PLANIFICACIÓN =======================
  { carpeta: F.planificacion, fase: 'planificacion', titulo: 'Plan de gestión del proyecto', descripcion: 'Documento maestro: cómo se gestionarán alcance, tiempo, costo, calidad, recursos, comunicaciones, riesgos y cambios.', md: `
# Plan de gestión del proyecto — [Nombre del proyecto]
## Líneas base
- **Alcance:** enunciado del alcance + EDT (ver documento del alcance).
- **Cronograma:** tareas e hitos en Planificación → Tiempo.
- **Costos:** presupuesto por mes en Planificación → Costos (curva S).
## Planes subsidiarios
1. Gestión del alcance: cómo se define, valida y controla.
2. Gestión del cronograma: herramienta, frecuencia de actualización, umbral de alerta (SPI < 0,9).
3. Gestión de costos: moneda, nivel de precisión, umbral de alerta (CPI < 0,9).
4. Gestión de la calidad: ver Plan de calidad.
5. Gestión de recursos: roles, dedicación, cómo se liberan.
6. Gestión de comunicaciones: ver Plan de comunicaciones.
7. Gestión de riesgos: ver Plan de gestión de riesgos.
8. Gestión de adquisiciones: qué se compra, tipo de contrato, cómo se elige proveedor.
9. Gestión de interesados: ver Registro de interesados.
## Control de cambios
Todo cambio a una línea base se registra como solicitud de cambio en Control → Cambios y se decide en la Central de aprobaciones.
## Revisiones de fase
[Fechas y criterios de cada gate.]
` },
  { carpeta: F.planificacion, fase: 'planificacion', titulo: 'Enunciado del alcance y EDT', descripcion: 'Qué se entrega, criterios de aceptación, exclusiones y la estructura de desglose del trabajo.', md: `
# Enunciado del alcance — [Nombre del proyecto]
## Descripción del producto o servicio
[Qué se va a entregar.]
## Entregables
- [Entregable] — criterios de aceptación: [ ]
## Exclusiones (lo que NO incluye)
- [ ]
## Supuestos
- [ ]
## Restricciones
- [Fecha, presupuesto, normativa…]
## Estructura de desglose del trabajo (EDT)
1. Gestión del proyecto
2. [Paquete de trabajo 1]
3. [Paquete de trabajo 2]
4. Cierre
> Cada paquete de trabajo se vuelve un «grupo» de tareas en el cronograma.
` },
  { carpeta: F.planificacion, fase: 'planificacion', titulo: 'Plan de comunicaciones', descripcion: 'Qué se informa, a quién, cada cuánto, por qué medio y quién lo hace.', md: `
# Plan de comunicaciones — [Nombre del proyecto]
## Matriz de comunicaciones
- **Informe de estado** — para sponsor y PMO — semanal — correo / tablero — responsable: PM
- **Comité directivo** — para comité — mensual — reunión — responsable: PM y director PMO
- **Reunión de seguimiento** — para el equipo — semanal — reunión — responsable: PM
- **Boletín a interesados** — para interesados — mensual — correo — responsable: coordinador
## Escalamiento
1. Equipo → PM (24 h)
2. PM → sponsor / director PMO (48 h)
3. Sponsor → comité directivo
## Glosario y convenciones
[Siglas, nombres de archivos, dónde se guarda cada cosa.]
` },
  { carpeta: F.planificacion, fase: 'planificacion', titulo: 'Plan de gestión de riesgos', descripcion: 'Metodología, escalas de probabilidad e impacto, roles y respuestas.', md: `
# Plan de gestión de riesgos — [Nombre del proyecto]
## Metodología
Se identifican riesgos en cada fase, se califican de 1 a 5 en probabilidad e impacto y se ubican en la matriz 5×5 (Control → Riesgos).
## Escalas
- **Probabilidad:** 1 muy baja (<10 %) · 2 baja · 3 media · 4 alta · 5 muy alta (>70 %)
- **Impacto:** 1 muy bajo · 2 bajo · 3 medio · 4 alto · 5 muy alto (afecta objetivos)
- **Nivel:** probabilidad × impacto. Alto ≥ 15 · medio 8–14 · bajo < 8.
## Estrategias de respuesta
- Amenazas: evitar, transferir, mitigar, aceptar, escalar.
- Oportunidades: explotar, compartir, mejorar, aceptar.
## Roles
- PM: dueño del proceso · Responsable del riesgo: ejecuta la respuesta · PMO: revisa los riesgos altos cada mes.
## Reserva de contingencia
[$ o % del presupuesto y quién la autoriza.]
` },
  { carpeta: F.planificacion, fase: 'planificacion', titulo: 'Plan de calidad', descripcion: 'Estándares, métricas, criterios de aceptación y cómo se revisan los entregables.', md: `
# Plan de calidad — [Nombre del proyecto]
## Estándares que aplican
- [Norma, política interna, requisito del cliente]
## Métricas de calidad
- [Métrica] — meta — cómo se mide — frecuencia
## Aseguramiento (procesos)
- Revisiones por pares, auditorías de proceso (Control → Auditorías).
## Control (entregables)
Cada entregable tiene criterios de aceptación. Antes de aprobarlo se hace la revisión de calidad: **cumple** o **no cumple** con observaciones.
> Un entregable con criterios no se aprueba sin una revisión que diga «cumple».
` },

  // ======================= EJECUCIÓN =======================
  { carpeta: F.ejecucion, fase: 'ejecucion', titulo: 'Orden de ejecución (formato)', descripcion: 'Formato de la orden que autoriza iniciar un trabajo.', md: `
# Orden de ejecución N.º [OE-0000]
**Proyecto:** [código y nombre] · **Fecha:** [aaaa-mm-dd] · **Prioridad:** [baja / media / alta / urgente]
## Trabajo autorizado
[Descripción del alcance que se autoriza.]
## Entregables esperados
- [ ]
## Responsable y equipo
[Nombre del responsable; personas o proveedor que ejecutan.]
## Fechas
Inicio [ ] · Fin [ ]
## Presupuesto autorizado
[$] — rubro / centro de costo [ ]
## Condiciones
[Criterios de aceptación, restricciones, permisos necesarios.]
---
**Solicita:** [PM] · **Aprueba:** [sponsor / director PMO]
> En la app las órdenes se crean en Oficina PMO → Órdenes de ejecución o en la ficha del proyecto, y se aprueban en la Central de aprobaciones.
` },
  { carpeta: F.ejecucion, fase: 'ejecucion', titulo: 'Acta de reunión', descripcion: 'Asistentes, temas, decisiones y compromisos con responsable y fecha.', md: `
# Acta de reunión — [Proyecto] — [aaaa-mm-dd]
**Tipo:** [seguimiento / comité / técnica] · **Lugar:** [ ] · **Hora:** [ ]
## Asistentes
- [Nombre — rol]
## Temas tratados
1. [ ]
## Decisiones
- [ ]
## Compromisos
- [Acción] — responsable [ ] — fecha [ ]
## Próxima reunión
[Fecha y temas.]
` },
  { carpeta: F.ejecucion, fase: 'ejecucion', titulo: 'Informe de estado semanal', descripcion: 'Avance, semáforo, logros, próximos pasos, riesgos y decisiones requeridas.', md: `
# Informe de estado — [Proyecto] — semana [n]
## Semáforo
Tiempo [verde/amarillo/rojo] · Costo [ ] · Alcance [ ] · Calidad [ ]
> Los indicadores (avance real vs. plan, SPI, CPI y salud) salen de la ficha del proyecto: usa el botón «Informe» para imprimirlos.
## Logros de la semana
- [ ]
## Próximos pasos
- [ ]
## Riesgos e incidentes
- [ ]
## Decisiones o apoyo que se necesita
- [ ]
` },

  // ======================= MONITOREO Y CONTROL =======================
  { carpeta: F.control, fase: 'control', titulo: 'Solicitud de cambio (formato)', descripcion: 'Qué se quiere cambiar, por qué y su impacto en alcance, tiempo y costo.', md: `
# Solicitud de cambio — [Proyecto]
**Solicitado por:** [ ] · **Fecha:** [ ]
## Descripción del cambio
[ ]
## Motivo
[ ]
## Impacto
- Alcance: [ ]
- Tiempo: [+/- días]
- Costo: [+/- $]
- Calidad y riesgos: [ ]
## Alternativas
[ ]
## Decisión del comité de cambios
Aprobado / Rechazado — [nota] — [fecha]
> En la app: Control → Cambios → «Solicitar cambio». La decisión se toma en la Central de aprobaciones.
` },
  { carpeta: F.control, fase: 'control', titulo: 'Informe de desempeño (valor ganado)', descripcion: 'Cómo leer PV, EV, AC, SPI, CPI y EAC.', md: `
# Informe de desempeño — valor ganado
## Conceptos
- **PV (valor planificado):** cuánto trabajo debía estar hecho hoy, en dinero.
- **EV (valor ganado):** cuánto trabajo está hecho, en dinero del presupuesto.
- **AC (costo real):** cuánto se ha gastado.
- **SPI = EV / PV:** menor que 1 = atrasado.
- **CPI = EV / AC:** menor que 1 = gastando más de lo que se avanza.
- **EAC = BAC / CPI:** cuánto costará al final si sigue igual.
## Lectura del semáforo de la app
La salud combina tiempo (SPI), costo (CPI) y metodología (entregables aprobados) con los pesos de cada proyecto. Verde ≥ 90 %, amarillo 75–89 %, rojo < 75 %.
## Análisis y acciones
[Causas de las desviaciones y acciones correctivas.]
` },
  { carpeta: F.control, fase: 'control', titulo: 'Lista de verificación de auditoría', descripcion: 'Puntos que revisa la PMO en una auditoría de proyecto.', md: `
# Auditoría de proyecto — lista de verificación
1. ¿Tiene acta de constitución aprobada?
2. ¿El cronograma y el presupuesto tienen línea base y están actualizados?
3. ¿Los riesgos altos tienen responsable y plan de respuesta?
4. ¿Todo cambio de alcance, tiempo o costo pasó por una solicitud de cambio?
5. ¿Los entregables aprobados tienen revisión de calidad «cumple»?
6. ¿El trabajo en curso tiene órdenes de ejecución aprobadas?
7. ¿Se envía el informe de estado con la frecuencia acordada?
8. ¿Se registran lecciones aprendidas durante el proyecto?
## Resultado
Calificación [0–100] · Hallazgos [ ] · Acciones [ ] · Fecha de cierre [ ]
` },

  // ======================= CIERRE =======================
  { carpeta: F.cierre, fase: 'cierre', titulo: 'Acta de aceptación de entregables', descripcion: 'Aceptación formal del cliente o sponsor.', md: `
# Acta de aceptación — [Proyecto]
## Entregables recibidos
- [Entregable] — cumple los criterios: sí / no — observaciones
## Pendientes acordados
- [ ] — fecha
## Declaración
Quien firma declara recibir a satisfacción los entregables listados.
---
**Recibe:** [nombre, cargo] · **Entrega:** [PM] · **Fecha:** [ ]
` },
  { carpeta: F.cierre, fase: 'cierre', titulo: 'Acta de cierre del proyecto', descripcion: 'Resultado final, cumplimiento de objetivos, costos y tiempos reales.', md: `
# Acta de cierre — [Proyecto]
## Resultado
[Qué se logró.]
## Cumplimiento de objetivos
- [Objetivo] — meta — resultado
## Desempeño final
- Fecha de fin planificada vs. real: [ ]
- Presupuesto vs. costo real: [ ]
- Satisfacción del cliente: [ %]
## Transferencia
[A quién se entrega la operación y el soporte.]
## Liberación de recursos y contratos
[ ]
> En la app el PM registra el acta con «Cerrar» en la ficha y la dirección de la PMO la aprueba en la Central de aprobaciones.
` },
  { carpeta: F.cierre, fase: 'cierre', titulo: 'Lecciones aprendidas (formato)', descripcion: 'Qué funcionó, qué mejorar y la recomendación para próximos proyectos.', md: `
# Lecciones aprendidas — [Proyecto]
Para cada lección: situación, qué se aprendió, recomendación, fase y categoría.
## Lo que funcionó (aciertos)
- [ ]
## Lo que hay que mejorar
- [ ]
## Recomendaciones para la PMO
- [Cambio a la metodología o plantillas]
> Regístralas también en Cierre → Lecciones: así quedan en la base de conocimiento de la PMO.
` },
];
