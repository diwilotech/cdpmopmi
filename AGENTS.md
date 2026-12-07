# AGENTS.md — CD PMO PMI
Stack: Worker + D1 (`cdpmopmi`) + R2 (`cdpmopmi-files`), JS sin framework, Bootstrap 5. Reglas completas: skill `diwilo-nueva-app`.
Multi-tenant: toda consulta lleva `WHERE business_id = ?`.
Contrato Diwilo (no tocar): `platform.js`, `platform-rpc.js`, clase `Platform`, roles, invitación, `paid_until`.
Módulos: centrales (marca, ai, dashboard) vienen de Diwilo Modulos; propios en `modulos.app.json`.
IA: herramientas en `src/ia/control.js` (llaman a las mismas rutas con `llamar()`) + bloque `mcp`; llaves nunca en la app.
Pruebas: `npm run db:migrate:local && npm test` → «Todo bien». Ejemplo con datos: `node scripts/seed-ejemplo.mjs`.
Trampas: nunca cachear `/staff/*` ni `/api/*`; Turnstile se verifica en el Worker; secrets nunca en el código; en móvil el menú va a la derecha.
Permisos de proyecto: owner/admin editan todo; staff solo los proyectos donde es PM (`pm_proyecto_pms`, varios PM por proyecto) — usar `exigirEditar` de `src/lib/pmo.js`.
Aprobaciones: toda decisión pasa por `decidir()` de `src/lib/aprobar.js` (quién puede: `puedeAprobar`; roles PMO en `pm_miembros`). Documentos: bloques validados en `src/api/documentos.js`; biblioteca PMI en `src/lib/documentos-pmi.js`. Migración 0003 = oficina y documentos.
Estado: versión de reglas, fecha y pendientes en el README.
