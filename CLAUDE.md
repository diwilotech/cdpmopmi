# CD PMO PMI — guía rápida

Responde en español. Modo económico: sin capturas salvo que se pidan; de las pruebas mostrar solo el resumen. Ver también `AGENTS.md`.

## Qué es
App `cdpmopmi` (cdpmopmi.diwilo.com): oficina de proyectos (PMO) con buenas prácticas PMI. Cloudflare Workers + D1 `cdpmopmi` + R2 `cdpmopmi-files`.
Publica sola con Workers Builds al hacer push a `main` (aplica migraciones). Repo diwilotech/cdpmopmi.
La versión anterior (Copilot, FastAPI/Flask) quedó en la rama `respaldo-copilot`; `original/` es solo referencia local (ignorada).

## Mapa
- Estructura PMO = módulos (cada uno `src/api/<m>.js`, `public/staff/<m>.html`, `public/js/pages/<m>.js`):
  - Menú: Dirección (`estrategia`) · Proyectos · Seguimiento (`ejecucion`) · Desempeño · Costos · Oficina PMO. Ocultos (`menu.oculto`, siguen activos): planificacion, control, cierre, documentos, pmo.
  1. `estrategia` (Dirección) una sola pantalla de tarjetas con cuántos proyectos hay en cada una: 1. Objetivos estratégicos = Fortalecer · Crecer · Transformar (fijos, la estrategia de todos los negocios = `distribucion` del proyecto) · 2. Plataformas (empresas, catálogo; se crean y editan aquí) · 3. Tipos de inversión (catálogo, aquí) · 4. Priorización 100 % automática, mostrada como 3 rankings (Fortalecer, Crecer, Transformar) + ranking general compacto (Retorno financiero, Urgencia, Riesgo y Capacidad se califican solos con `puntajesAuto()` en `src/lib/pmo.js` según el nombre del criterio; los criterios manuales no cuentan, «Alineación estratégica» se desactivó en la migración 0008; el puntaje se guarda en `pm_proyectos.prioridad` al abrir el tablero) · 5. Configuración de la PMO (`configuracion-pmo.js`, `window.PMConfig`: metodología, áreas, categorías de riesgo; los criterios de priorización ya no se editan). `pm_objetivos`, `pm_portafolios` y `pm_catalogos.objetivo_id` siguen en la API pero no se muestran. Solo propietario/admin (la PMO) editan; los PM (staff) solo ven: `pmo` lo puede leer siempre el staff (`moduleAllowed`). Nuevo/editar proyecto = `modalProyecto()` en `pmo.js`: modal grande con pestañas 1 Proyecto (plataforma, PM, nombre, descripción, objetivos) · 2 Objetivo estratégico · 3 Tipo de inversión · 4 Método, costo y tiempo (`PONDERACION` del original → peso_tiempo/costo/metodo). Sin código se asigna PRY-0001… (prepareBody 'AUTO').
  2. `planificacion` oculto en el menú (`menu.oculto`); su API la usa la ficha (Planeación, Costo general, Equipo).
  3–5. Seguimiento (`public/js/pages/areas.js`, `window.PMAreas`): filtros plataforma/año/PM/búsqueda y cuatro vistas: Avance (gráfica del año presupuestado vs. ejecutado; proyectos agrupados por PM — un proyecto puede tener VARIOS PM y sale con cada uno), Equipo, Entregables (entregables + documentos de la metodología por etapa que faltan) y Calidad (calificación 0–100 de los documentos + entregables que no cumplen; Revisar si < 80). Datos: `/api/proyectos/listado`, `/flujo-caja`, `/api/ejecucion/resumen`. Las páginas ocultas control/cierre/documentos abren la misma vista; la Biblioteca PMI se abre en una ventana.
  - `oficina` central de aprobaciones (lista de proyectos con pendientes y los filtros de Proyectos; modal por proyecto para leer cada documento y decidir; `GET /api/oficina/documento/:id`) (`src/lib/aprobar.js`), órdenes internas (aprueban el gasto) y solicitudes de OI (suman CAPEX/GCAPEX/OPEX al presupuesto), roles PMO, tipo de PMO, bitácora. `documentos` biblioteca tipo notas (editor de Academia: `doc-editor.js`, `doc-lectura.js`, `documentos-ui.js`), plantillas PMI en `src/lib/documentos-pmi.js`.
  - Gantt interactivo `public/js/pages/gantt.js` (`window.PMGantt`). Datos de prueba (solo local): `scripts/seed-ejemplo.mjs` + `scripts/demo-*.mjs`.
  - `desempeno` y `costos`: módulos propios del menú (solo página, `public/js/pages/estadisticas.js`, `window.PMEstad`): método/costo/tiempo/global por plataforma y PM, distribuciones; flujo de caja CAPEX/GCAPEX/OPEX por mes/trimestre/semestre/año con `/api/proyectos/flujo-caja`); la evaluación la maneja la oficina PMO.
  - `proyectos` = flujo del programa original (el PM maneja el método). Lista con filtros Borrador/Activos/Pausa/Cancelado/Terminado, PM (iniciales), plataforma y año; el estado se cambia en el encabezado de la ficha (`/api/proyectos/listado`, `PUT /api/proyectos/:id/estado`; salir de Borrador o ir a Terminado/Cancelado exige aprobador). Ficha `#p=<id>` en `public/js/pages/ficha.js` (`window.PMFicha`): Ideación/Factibilidad/Desarrollo/Cierre (documentos por etapa), Costo general, Órdenes internas, Evaluación financiera (ahorro mensual × periodo en meses, inversión y tasa → VPN, TIR y payback calculados en `flujo.js`, migración 0006), Planeación (Gantt + avance de la tarea), Kanban 0–100 %, Riesgo (matriz del original en %), Control de cambios, Info. API propia en `src/api/flujo.js` (migración 0004). Estado = `estado` + `etapa` (`ESTADOS_FLUJO` en `src/lib/pmo.js`). `pmo` = Configuración (catálogos, metodología, criterios; solo admin).
- Inicio = Dashboard central (`/m/dashboard.js`); lo propio en `public/js/pages/inicio.js` («Dashboard general de la PMO»: estado, presupuesto, avance, desempeño, alertas).
- Lógica común: `src/lib/pmo.js` (permisos `puedeEditar`/`exigirEditar`, `hija()` para entidades del proyecto, `indicadores()`, `alertas()`, `finanzas()`, `historial()`). UI común: `public/js/pages/pmo.js` (`window.PM`).
- `src/index.js` rutas; `src/api/platform.js` + `src/lib/platform-rpc.js` = contrato con Diwilo (NO tocar). `src/lib/central.js` = puente a Diwilo Modulos (marca, ai, dashboard).
- Panel: `/<slug>` con `#dw-frame`; `/staff/*` directo redirige a `/<slug>?go=…`. Cookie `cdpmo_sid`.
- Turnstile: `TURNSTILE_SITE_KEY` en wrangler, secreto `TURNSTILE_SECRET_KEY` (sin él el login falla cerrado).

## Comandos
- `npm run db:migrate:local && npm test` → "Todo bien". `DEV_LOG=1 npm test` muestra errores del Worker.

## Reglas
- Toda consulta filtra por negocio. Roles owner/admin/staff; staff edita solo proyectos donde es PM. Vencida = solo lectura.
- Migraciones nuevas: solo agregar, preservar datos.
- Negocios: solo desde diwilo.com/admin o el MCP diwilo-admin.
