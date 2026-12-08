// Biblioteca de Documentación (como Notas): carpetas a la izquierda, tarjetas con filtros, lector, editor y flujo de revisión.
// La usan la página Documentación y la pestaña Documentos de la ficha del proyecto.
//   PMDocs.biblioteca(host, { me, proyectoId, acciones })   acciones = contenedor de botones de la cabecera (opcional)
window.PMDocs = (function () {
  const { api, esc, toast, confirm, modal } = window.App;
  const D = () => window.PMDoc;
  const T_DOC = { borrador: ['Borrador', 'secondary'], en_revision: ['En revisión', 'warning'], aprobado: ['Aprobado', 'success'], obsoleto: ['Obsoleto', 'light'] };
  const ICONO = (c) => (c === 'Oficina PMO' ? 'bi-building-check' : /^1\./.test(c) ? 'bi-rocket-takeoff' : /^2\./.test(c) ? 'bi-calendar-range' : /^3\./.test(c) ? 'bi-play-circle' : /^4\./.test(c) ? 'bi-speedometer2' : /^5\./.test(c) ? 'bi-flag' : 'bi-folder2');
  const fecha = (ms) => (ms ? new Date(ms).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

  async function biblioteca(host, { me, proyectoId = null, acciones = null } = {}) {
    const RO = me.business.readOnly;
    const L = await PM.lista();
    const proyectos = L.proyectos;
    let todos = [], resumen = {};
    const st = { carpeta: proyectoId ? '' : (new URLSearchParams(location.hash.slice(1)).get('c') || ''), q: '', proyecto: proyectoId ? String(proyectoId) : '', estado: '', vista: proyectoId ? 'docs' : 'docs' };
    const carpetas = () => [...new Set([...(resumen.carpetas_pmi || []), ...todos.map((d) => d.carpeta)])];
    const editor = () => window.PMDocEditor({ me, proyectos, carpetas: carpetas() });
    const P = proyectoId ? proyectos.find((p) => p.id === proyectoId) : null;

    const botones = () => {
      const b = [];
      if (!RO && resumen.puede_plantillas && !resumen.plantillas && !proyectoId) b.push('<button class="btn btn-outline-primary btn-sm" data-cargar><i class="bi bi-magic me-1"></i>Cargar biblioteca PMI</button>');
      if (!RO && resumen.puede_plantillas && resumen.plantillas && !proyectoId) b.push('<button class="btn btn-outline-primary btn-sm" data-todos title="Copia las plantillas de cada fase como borradores a todos los proyectos activos"><i class="bi bi-journal-plus me-1"></i>Aplicar a todos los proyectos</button>');
      if (!RO && proyectoId && P?.editable) b.push('<button class="btn btn-outline-primary btn-sm" data-aplicar title="Copia al proyecto las plantillas de cada fase como borradores"><i class="bi bi-journal-plus me-1"></i>Aplicar documentación PMI</button>');
      if (!RO && (proyectoId ? P?.editable : true)) b.push('<button class="btn btn-primary btn-sm" data-nuevo><i class="bi bi-plus-lg me-1"></i>Nuevo documento</button>');
      return b.join('');
    };
    const pintarBotones = () => { const box = acciones || host.querySelector('[data-acc]'); if (box) box.innerHTML = botones(); };

    host.innerHTML = `${acciones ? '' : '<div class="d-flex flex-wrap gap-2 justify-content-end mb-2" data-acc></div>'}
      <div class="row g-3"><div class="col-lg-3" data-side></div><div class="col-lg-9"><div class="d-flex flex-wrap gap-2 mb-2 align-items-center">
        <input class="form-control" data-q placeholder="Buscar en títulos y contenido…" style="max-width:260px" aria-label="Buscar">
        ${proyectoId ? '' : `<select class="form-select w-auto" data-f-p aria-label="Proyecto"><option value="">Todos los documentos</option><option value="_pmo">Solo de la PMO</option>${proyectos.map((p) => `<option value="${p.id}">${esc(p.codigo)} · ${esc(p.nombre)}</option>`).join('')}</select>`}
        <select class="form-select w-auto" data-f-e aria-label="Estado"><option value="">Todos los estados</option>${Object.entries(T_DOC).map(([k, [l]]) => `<option value="${k}">${l}</option>`).join('')}</select>
        <span class="small text-body-secondary ms-auto" data-cont></span></div><div class="row g-3" data-grid></div></div></div>`;
    const grid = host.querySelector('[data-grid]');

    async function cargar() {
      const qs = proyectoId ? `?f_proyecto_id=${proyectoId}&limit=1000` : '?limit=1000';
      const [{ rows }, r] = await Promise.all([api(`/api/documentos/documentos${qs}`), api('/api/documentos/resumen')]);
      todos = rows; resumen = r;
      pintarBotones(); lateral(); pintar();
    }
    function lateral() {
      const side = host.querySelector('[data-side]');
      const docs = todos.filter((d) => !d.plantilla), pl = todos.filter((d) => d.plantilla);
      const n = (c) => docs.filter((d) => d.carpeta === c).length;
      const lista = carpetas().filter((c) => n(c) || !proyectoId);
      side.innerHTML = `<div class="dw-card p-2"><div class="doc-carpetas">
        <button data-c="" class="${st.carpeta === '' ? 'activo' : ''}"><i class="bi bi-collection"></i>Todos<span class="n">${docs.length}</span></button>
        ${lista.map((c) => `<button data-c="${esc(c)}" class="${st.carpeta === c ? 'activo' : ''}"><i class="bi ${ICONO(c)}"></i><span class="text-truncate">${esc(c)}</span><span class="n">${n(c)}</span></button>`).join('')}
        ${!proyectoId ? `<hr class="my-1"><button data-c="_plantillas" class="${st.carpeta === '_plantillas' ? 'activo' : ''}"><i class="bi bi-files"></i>Plantillas PMI<span class="n">${pl.length}</span></button>` : ''}
        ${docs.some((d) => d.estado === 'en_revision') ? `<button data-c="_revision" class="${st.carpeta === '_revision' ? 'activo' : ''}"><i class="bi bi-hourglass-split"></i>En revisión<span class="n">${docs.filter((d) => d.estado === 'en_revision').length}</span></button>` : ''}
      </div></div>${!proyectoId && !pl.length ? `<div class="small text-body-secondary mt-2 px-1">${resumen.puede_plantillas ? 'Carga la biblioteca PMI: trae el apartado Oficina PMO (tipos de PMO, roles, certificaciones, RACI, gobierno) y una plantilla por cada documento de las cinco fases.' : 'Un administrador puede cargar la biblioteca PMI con los documentos de la Oficina PMO y las plantillas de cada fase.'}</div>` : ''}`;
    }
    function filtrados() {
      const q = st.q.toLowerCase();
      return todos.filter((d) => {
        if (st.carpeta === '_plantillas') { if (!d.plantilla) return false; }
        else if (d.plantilla) return false;
        if (st.carpeta === '_revision' ? d.estado !== 'en_revision' : st.carpeta && st.carpeta !== '_plantillas' && d.carpeta !== st.carpeta) return false;
        if (st.proyecto === '_pmo' ? d.proyecto_id : st.proyecto && String(d.proyecto_id) !== st.proyecto) return false;
        if (st.estado && d.estado !== st.estado) return false;
        if (q && ![d.titulo, d.descripcion, d.carpeta, ...d.bloques.map((b) => b.texto || b.nombre || '')].join(' ').toLowerCase().includes(q)) return false;
        return true;
      });
    }
    function pintar() {
      const lista = filtrados();
      host.querySelector('[data-cont]').textContent = `${lista.length} ${lista.length === 1 ? 'documento' : 'documentos'}`;
      const temas = (d) => d.bloques.filter((b) => b.tipo === 'titulo' || b.tipo === 'subtitulo').map((b) => (b.texto || '').replace(/[*^~]+/g, '')).filter(Boolean);
      grid.innerHTML = lista.map((d) => {
        const tm = temas(d), arch = d.bloques.filter((b) => b.tipo === 'archivo').length, [el, tono] = T_DOC[d.estado] || [d.estado, 'light'];
        return `<div class="col-md-6 col-xl-4"><div class="dw-card h-100 d-flex flex-column doc-card" data-id="${d.id}">
          <div class="d-flex justify-content-between align-items-start gap-2 mb-1"><span class="badge text-bg-light border badge-carpeta"><i class="bi ${ICONO(d.carpeta)} me-1"></i>${esc(d.carpeta)}</span>${d.plantilla ? '<span class="badge text-bg-info">Plantilla</span>' : `<span class="badge rounded-pill text-bg-${tono}">${el}</span>`}</div>
          <h3 class="h6 mb-1">${esc(d.titulo)}</h3>
          ${d.descripcion ? `<p class="small text-body-secondary mb-2" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(d.descripcion)}</p>` : ''}
          ${tm.length ? `<div class="small mb-2 flex-grow-1">${tm.slice(1, 5).map((t) => `<div class="text-truncate"><i class="bi bi-dot"></i>${esc(t)}</div>`).join('')}${tm.length > 5 ? `<div class="text-body-secondary">+${tm.length - 5} más</div>` : ''}</div>` : '<div class="flex-grow-1"></div>'}
          <div class="small text-body-secondary d-flex flex-wrap gap-2">${d.proyecto ? `<span><i class="bi bi-kanban"></i> ${esc(d.proyecto.codigo)}</span>` : (d.plantilla ? '' : '<span><i class="bi bi-building"></i> PMO</span>')}${d.fase ? `<span>${esc(PM.FASES[d.fase] || d.fase)}</span>` : ''}${arch ? `<span><i class="bi bi-paperclip"></i>${arch}</span>` : ''}<span class="ms-auto">v${d.version} · ${fecha(d.updated_at)}</span></div></div></div>`;
      }).join('') || `<div class="col-12"><div class="dw-card text-body-secondary small">${todos.length ? 'Ningún documento coincide con los filtros.' : proyectoId ? 'Este proyecto aún no tiene documentos. Usa «Aplicar documentación PMI» para copiar las plantillas de cada fase, o crea uno nuevo.' : 'Aún no hay documentos.'}</div></div>`;
    }

    // Lector con acciones según el estado y los permisos
    function leer(d) {
      const [el, tono] = T_DOC[d.estado] || [d.estado, 'light'];
      const editables = proyectos.filter((p) => p.editable && !['cerrado', 'cancelado'].includes(p.estado));
      const acc = [];
      if (!RO && d.editable) acc.push('<button class="btn btn-sm btn-primary" data-a="editar"><i class="bi bi-pencil me-1"></i>Editar</button>');
      if (!RO && d.editable && !d.plantilla && d.estado === 'borrador') acc.push('<button class="btn btn-sm btn-outline-warning" data-a="enviar"><i class="bi bi-send me-1"></i>Enviar a revisión</button>');
      if (!RO && editables.length && (d.plantilla || !d.proyecto_id)) acc.push('<button class="btn btn-sm btn-outline-primary" data-a="usar"><i class="bi bi-box-arrow-in-down-right me-1"></i>Usar en un proyecto</button>');
      if (!RO && !d.plantilla && d.editable) acc.push('<button class="btn btn-sm btn-outline-secondary" data-a="duplicar"><i class="bi bi-copy me-1"></i>Duplicar</button>');
      if (!RO && d.editable && !d.plantilla && d.estado === 'aprobado') acc.push('<button class="btn btn-sm btn-outline-secondary" data-a="obsoleto"><i class="bi bi-archive me-1"></i>Marcar obsoleto</button>');
      acc.push('<button class="btn btn-sm btn-outline-secondary" data-a="imprimir"><i class="bi bi-printer me-1"></i>Imprimir / PDF</button>');
      const { el: m, m: mm } = modal(`<div class="modal-header border-0 pb-0"><div class="min-w-0"><div class="small text-body-secondary mb-1"><i class="bi ${ICONO(d.carpeta)} me-1"></i>${esc(d.carpeta)}${d.proyecto ? ` · ${esc(d.proyecto.codigo)} ${esc(d.proyecto.nombre)}` : ''}${d.fase ? ` · ${esc(PM.FASES[d.fase])}` : ''}</div>
          <h2 class="modal-title h4 mb-0">${esc(d.titulo)}</h2><div class="small mt-1">${d.plantilla ? '<span class="badge text-bg-info">Plantilla PMI</span>' : `<span class="badge rounded-pill text-bg-${tono}">${el}</span>`} <span class="text-body-secondary">versión ${d.version} · ${esc(d.actualizado_por || d.autor || '')} · ${fecha(d.updated_at)}</span>${d.decision_por ? ` <span class="text-body-secondary">· ${d.estado === 'aprobado' ? 'aprobado' : 'revisado'} por ${esc(d.decision_por)}</span>` : ''}</div>
          ${d.decision_nota && d.estado === 'borrador' ? `<div class="alert alert-warning small py-1 px-2 mt-2 mb-0"><b>Observaciones:</b> ${esc(d.decision_nota)}</div>` : ''}</div><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div>
        <div class="d-flex flex-wrap gap-2 px-3 pt-2">${acc.join('')}</div>
        <div class="modal-body doc-fondo"><div class="doc-papel" data-papel>${D().html(d.bloques)}</div></div>`, { size: 'modal-xl modal-dialog-scrollable modal-fullscreen-lg-down pm-doc-grande' });
      m.querySelector('[data-papel]').addEventListener('click', (e) => D().click(e, (i) => d.bloques[+i]));
      m.addEventListener('click', async (e) => {
        const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
        try {
          if (a === 'editar') { mm.hide(); editor()(d, () => cargar()); }
          else if (a === 'enviar') { await api(`/api/documentos/documentos/${d.id}/enviar`, { method: 'POST' }); mm.hide(); toast('Enviado a revisión: queda en la Central de aprobaciones'); cargar(); }
          else if (a === 'obsoleto') { await api(`/api/documentos/documentos/${d.id}`, { method: 'PATCH', body: { estado: 'obsoleto' } }); mm.hide(); toast('Marcado como obsoleto'); cargar(); }
          else if (a === 'duplicar') { const r = await api('/api/documentos/documentos', { method: 'POST', body: { titulo: `${d.titulo} (copia)`, carpeta: d.carpeta, fase: d.fase || '', proyecto_id: d.proyecto_id || '', descripcion: d.descripcion, bloques: d.bloques } }); mm.hide(); toast('Documento duplicado'); await cargar(); const n = todos.find((x) => x.id === r.id); if (n) editor()(n, () => cargar()); }
          else if (a === 'usar') usar(d, mm);
          else if (a === 'imprimir') imprimir(d);
        } catch (x) { toast(x.message, false); }
      });
    }
    function usar(d, mm) {
      const editables = proyectos.filter((p) => p.editable && !['cerrado', 'cancelado'].includes(p.estado));
      const { el, m } = modal(`<form><div class="modal-header border-0 pb-0"><h2 class="modal-title h5">Usar «${esc(d.titulo)}» en un proyecto</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div>
        <div class="modal-body"><select class="form-select" name="p" required><option value="">Elige el proyecto…</option>${editables.map((p) => `<option value="${p.id}" ${String(p.id) === String(proyectoId) ? 'selected' : ''}>${esc(p.codigo)} · ${esc(p.nombre)}</option>`).join('')}</select>
        <div class="small text-body-secondary mt-2">Se crea una copia en borrador dentro del proyecto; la plantilla no cambia.</div></div>
        <div class="modal-footer border-0 pt-0"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancelar</button><button class="btn btn-primary">Copiar al proyecto</button></div></form>`);
      el.querySelector('form').onsubmit = async (e) => {
        e.preventDefault();
        try { const r = await api(`/api/documentos/documentos/${d.id}/usar`, { method: 'POST', body: { proyecto_id: Number(e.target.p.value) } }); m.hide(); mm?.hide(); toast('Documento copiado al proyecto'); await cargar(); const n = todos.find((x) => x.id === r.id); if (n) editor()(n, () => cargar()); else if (!proyectoId) toast('Lo encuentras filtrando por el proyecto'); }
        catch (x) { toast(x.message, false); }
      };
    }
    function imprimir(d) {
      const w = window.open('', '_blank'); if (!w) return toast('Permite las ventanas emergentes para imprimir', false);
      const css = [...document.querySelectorAll('link[rel=stylesheet]')].map((l) => `<link rel="stylesheet" href="${l.href}">`).join('');
      w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(d.titulo)}</title>${css}<style>body{padding:32px;max-width:860px;margin:auto}.doc-barra .btn,[data-embed]{display:none}</style></head><body>
        <div class="small text-body-secondary">${esc(me.business.name || '')} · ${esc(d.carpeta)}${d.proyecto ? ` · ${esc(d.proyecto.codigo)} ${esc(d.proyecto.nombre)}` : ''} · versión ${d.version} · ${T_DOC[d.estado]?.[0] || ''}</div><h1 class="h3 mt-1 mb-3">${esc(d.titulo)}</h1>${D().html(d.bloques)}
        <script>setTimeout(()=>print(),400)<\/script></body></html>`);
      w.document.close();
    }

    // Eventos
    host.addEventListener('click', async (e) => {
      const c = e.target.closest('[data-c]');
      if (c && host.contains(c) && c.closest('[data-side]')) { st.carpeta = c.dataset.c; lateral(); pintar(); if (!proyectoId) history.replaceState(null, '', st.carpeta ? `#c=${encodeURIComponent(st.carpeta)}` : location.pathname + location.search); return; }
      const card = e.target.closest('.doc-card'); if (card) { const d = todos.find((x) => String(x.id) === card.dataset.id); if (d) leer(d); }
    });
    const acc = acciones || host;
    acc.addEventListener('click', async (e) => {
      try {
        if (e.target.closest('[data-cargar]')) { const r = await api('/api/documentos/plantillas', { method: 'POST' }); toast(`${r.creados} documentos PMI cargados`); st.carpeta = 'Oficina PMO'; await cargar(); }
        else if (e.target.closest('[data-todos]')) {
          if (!confirm('¿Copiar la documentación PMI (en borrador) a todos los proyectos activos? Los documentos que un proyecto ya tiene no se repiten.')) return;
          const r = await api('/api/documentos/aplicar-todos', { method: 'POST' }); toast(`${r.creados} documentos en borrador en ${r.proyectos} proyectos`); await cargar();
        }
        else if (e.target.closest('[data-aplicar]')) { const r = await api(`/api/documentos/aplicar/${proyectoId}`, { method: 'POST' }); toast(r.creados ? `${r.creados} documentos en borrador` : 'El proyecto ya tenía todas las plantillas'); await cargar(); }
        else if (e.target.closest('[data-nuevo]')) {
          const enPlantillas = st.carpeta === '_plantillas';
          const carpeta = st.carpeta && !st.carpeta.startsWith('_') ? st.carpeta : (proyectoId ? '1. Inicio' : 'General');
          editor()(null, () => cargar(), { carpeta, proyecto_id: proyectoId || (st.proyecto && st.proyecto !== '_pmo' ? Number(st.proyecto) : null), plantilla: enPlantillas && resumen.puede_plantillas });
        }
      } catch (x) { toast(x.message, false); }
    });
    let tq;
    host.querySelector('[data-q]').addEventListener('input', (e) => { clearTimeout(tq); tq = setTimeout(() => { st.q = e.target.value.trim(); pintar(); }, 200); });
    host.querySelector('[data-f-p]')?.addEventListener('change', (e) => { st.proyecto = e.target.value; pintar(); });
    host.querySelector('[data-f-e]').addEventListener('change', (e) => { st.estado = e.target.value; pintar(); });
    await cargar().catch((x) => { grid.innerHTML = `<div class="col-12 text-danger">${esc(x.message)}</div>`; });
    const abrir = Number(new URLSearchParams(location.hash.slice(1)).get('d'));
    if (abrir) { const d = todos.find((x) => x.id === abrir); if (d) leer(d); }
  }

  // Carga los scripts y estilos de documentos donde no están (ficha del proyecto)
  async function asegurar() {
    if (!document.querySelector('link[href="/css/documentos.css"]')) document.head.insertAdjacentHTML('beforeend', '<link href="/css/documentos.css" rel="stylesheet">');
    for (const s of ['/js/pages/doc-lectura.js', '/js/pages/doc-editor.js']) {
      if (document.querySelector(`script[src="${s}"]`)) continue;
      await new Promise((ok, ko) => { const x = document.createElement('script'); x.src = s; x.onload = ok; x.onerror = ko; document.head.appendChild(x); });
    }
  }
  return { biblioteca, asegurar, T_DOC };
})();
