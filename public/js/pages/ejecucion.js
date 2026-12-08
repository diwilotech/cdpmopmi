// Seguimiento de proyectos (entrada del menú): Avance · Equipo · Entregables · Calidad (areas.js). La biblioteca PMI se abre en una ventana.
DW.ready.then(async (me) => {
  if (!me.pageAllowed) return;
  const acc = document.querySelector('[data-acciones]');
  if (acc && me.modules.some((m) => m.id === 'documentos')) {
    acc.innerHTML = '<button class="btn btn-sm btn-outline-secondary" data-bib><i class="bi bi-journal-richtext me-1"></i>Biblioteca PMI</button>';
    acc.querySelector('[data-bib]').onclick = async () => {
      const { el } = window.App.modal('<div class="modal-header border-0 pb-0"><h2 class="modal-title h5">Biblioteca PMI</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div><div class="modal-body" data-b></div>', { size: 'modal-xl modal-dialog-scrollable' });
      await PMDocs.biblioteca(el.querySelector('[data-b]'), { me });
    };
  }
  PMAreas.montar(me);
});
