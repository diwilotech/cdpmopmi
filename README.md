# CD PMO PMI

App de Diwilo para oficinas de proyectos (PMO) con buenas prácticas PMI. Dominio `cdpmopmi.diwilo.com`, Worker `cdpmopmi`.

> **Reglas:** Fábrica de Apps Diwilo, skill `diwilo-nueva-app` · **Estado:** Revisión · Reconstruida sobre la base de las apps Diwilo el 2026-12-07 (la versión de Copilot está en la rama `respaldo-copilot`).

## Módulos

| Bloque | Módulo | Qué hace |
|---|---|---|
| 1. Dirección estratégica | `estrategia` | Objetivos, portafolios y programas, priorización con criterios ponderados (0–5). |
| 2. Planificación | `planificacion` | Alcance, tareas con Gantt, costos con curva S, recursos con sobrecarga. |
| 3. Ejecución | `ejecucion` | Tareas, equipo, entregables con archivo y control de calidad. |
| 4. Control | `control` | Valor ganado (SPI, CPI, EAC), salud y semáforo, riesgos 5×5, cambios, auditorías. |
| 5. Cierre y mejora | `cierre` | Acta de cierre, lecciones aprendidas, beneficios, VPN/TIR/payback. |
| Proyectos | `proyectos` | Portafolio, ficha 360, varios PM por proyecto, CSV e informe imprimible. |
| Configuración | `pmo` | Metodología (entregables por fase), criterios, plataformas, áreas, tipos de inversión, categorías de riesgo. |

Inicio: «Dashboard general de la PMO» (estado de proyectos, presupuesto, avance, desempeño, alertas). Centrales: marca, ai, dashboard.

## Permisos
- Propietario y administradores: todo (aprobar, cancelar, decidir cambios, configurar).
- Equipo (staff): edita los proyectos donde es PM; un proyecto puede tener varios PM y un PM puede sumar a otro.

## Pendientes
- Figura isométrica «Así funciona tu negocio» para la línea de gestión de proyectos (hoy oculta con `DwSinFigura`).
- Registro de instalaciones PWA (`app_instalaciones`).
- Secreto `TURNSTILE_SECRET_KEY` en el Worker de producción.
