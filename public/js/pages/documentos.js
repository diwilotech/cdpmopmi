// Documentación: abre el análisis por áreas (areas.js) en su pestaña. La biblioteca PMI (plantillas y documentos de la
// Oficina PMO) sigue a un clic con el botón de arriba; la de cada proyecto está en su ficha.
DW.ready.then(async (me) => {
  if (!me.pageAllowed) return;
  const acc = document.querySelector('[data-acciones]');
  if (acc) {
    acc.innerHTML = '<button class="btn btn-sm btn-outline-secondary" data-bib><i class="bi bi-journal-richtext me-1"></i>Biblioteca PMI</button>';
    acc.querySelector('[data-bib]').onclick = async () => { document.querySelector('[data-seg]').querySelectorAll('.btn').forEach((b) => b.classList.remove('active')); acc.innerHTML = ''; await PMDocs.biblioteca(document.querySelector('[data-view]'), { me, acciones: acc }); };
  }
  PMAreas.montar(me, new URLSearchParams(location.hash.slice(1)).get('a') || 'documentacion');
});
