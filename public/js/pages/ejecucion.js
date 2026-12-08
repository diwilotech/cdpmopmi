// Seguimiento de proyectos (la entrada del menú): análisis por áreas (areas.js) con las pestañas Ejecución · Control · Cierre · Documentación.
// Control, Cierre y Documentación quedan ocultas en el menú y abren su pestaña. La biblioteca PMI sigue a un clic con el botón de arriba.
DW.ready.then(async (me) => {
  if (!me.pageAllowed) return;
  const acc = document.querySelector('[data-acciones]');
  if (acc) {
    acc.innerHTML = '<button class="btn btn-sm btn-outline-secondary" data-bib><i class="bi bi-journal-richtext me-1"></i>Biblioteca PMI</button>';
    acc.querySelector('[data-bib]').onclick = async () => { document.querySelector('[data-seg]').querySelectorAll('.btn').forEach((b) => b.classList.remove('active')); acc.innerHTML = ''; await PMDocs.biblioteca(document.querySelector('[data-view]'), { me, acciones: acc }); };
  }
  PMAreas.montar(me, new URLSearchParams(location.hash.slice(1)).get('a') || 'ejecucion');
});
