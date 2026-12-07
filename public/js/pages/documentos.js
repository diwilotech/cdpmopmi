// Documentación: biblioteca tipo Notas en carpetas (Oficina PMO, fases del proyecto y las que cree el negocio) con plantillas PMI.
DW.ready.then(async (me) => {
  if (!me.pageAllowed) return;
  await PMDocs.biblioteca(document.querySelector('[data-view]'), { me, acciones: document.querySelector('[data-acciones]') });
});
