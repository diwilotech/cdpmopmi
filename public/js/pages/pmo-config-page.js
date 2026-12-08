// Configuración PMO (página directa, oculta del menú): la misma vista que la sección 4 de Dirección estratégica.
DW.ready.then((me) => { if (me.pageAllowed) PMConfig.montar(document.querySelector('[data-view]'), me); });
