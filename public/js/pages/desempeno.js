// Desempeño de la PMO (estadisticas.js, window.PMEstad): módulo propio en el menú, fuera de Proyectos.
DW.ready.then((me) => { if (me.pageAllowed) PMEstad.desempeno(document.querySelector('[data-view]')); });
