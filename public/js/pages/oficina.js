// Oficina PMO: Central de aprobaciones (proyectos con algo por decidir), tipo de PMO (y dónde viven los documentos) y bitácora.
// Las órdenes internas se manejan en la ficha de cada proyecto; las personas y sus roles PMO, en Equipo.
DW.ready.then(async (me) => {
  if (!me.pageAllowed) return;
  const { api, esc, toast, modal } = window.App;
  const C = window.App.Crud;
  const view = document.querySelector('[data-view]'), seg = document.querySelector('[data-seg]'), acc = document.querySelector('[data-acciones]');
  const V = await PM.viz();
  const RO = me.business.readOnly;
  const TIPOS = { puerta: ['Aprobación de etapa', 'bi-patch-check', 'Aprobación de etapa'], proyecto: ['Proyectos', 'bi-kanban', 'Proyecto en propuesta'], orden: ['Órdenes internas', 'bi-clipboard2-check', 'Orden interna'], solicitud: ['Solicitudes de OI', 'bi-cash-coin', 'Solicitud de orden interna'], cambio: ['Cambios', 'bi-arrow-left-right', 'Solicitud de cambio'],
    entregable: ['Entregables', 'bi-file-earmark-check', 'Entregable en revisión'], documento: ['Documentos', 'bi-journal-text', 'Documento en revisión'], cierre: ['Cierres', 'bi-flag', 'Acta de cierre'] };
  const DESC_PMO = { apoyo: 'Da plantillas, buenas prácticas, capacitación y lecciones aprendidas. Los proyectos deciden si las usan. Control bajo.',
    control: 'Apoya y además exige cumplimiento: metodología, informes, revisiones de fase y auditorías. Control medio (el más común).',
    directiva: 'Dirige los proyectos: los PM dependen de la PMO y le reportan. Control alto, típico de sectores regulados.' };
  let modo = new URLSearchParams(location.hash.slice(1)).get('v') || 'aprobaciones';
  if (!['aprobaciones', 'tipo', 'documentacion', 'bitacora'].includes(modo)) modo = 'aprobaciones';

  C.seg(seg, [['aprobaciones', 'Central de aprobaciones'], ['tipo', 'Tipo de PMO'], ['documentacion', 'Documentación'], ['bitacora', 'Bitácora']], (k) => { modo = k; history.replaceState(null, '', `#v=${k}`); pintar(); }, modo);

  async function pintar() {
    acc.innerHTML = '';
    view.innerHTML = '<div data-sk></div>'; V?.esqueleto(view.querySelector('[data-sk]'), 3);
    try {
      if (modo === 'aprobaciones') await aprobaciones();
      else if (modo === 'tipo') await tipo();
      else if (modo === 'documentacion') await documentacion();
      else await bitacora();
    } catch (x) { view.innerHTML = `<div class="dw-card text-danger">${esc(x.message)}</div>`; }
  }

  // ---------- central de aprobaciones ----------
  // Proyectos con algo por decidir (mismos filtros de Proyectos); al abrir uno, un modal con cada elemento: se lee ahí y se aprueba o rechaza.
  const GRUPOS = [['borrador', 'Borrador', 'bi-pencil-square', 'dark'], ['activos', 'Desarrollo', 'bi-play-circle', 'primary'], ['pausa', 'Pausa', 'bi-pause-circle', 'warning'], ['cancelado', 'Cancelado', 'bi-x-circle', 'danger'], ['terminado', 'Terminado', 'bi-check-circle', 'success']];
  const TONO = { borrador: 'secondary', ideacion: 'info', factibilidad: 'primary', desarrollo: 'primary', escalamiento: 'primary', cierre: 'primary', pausa: 'warning', cancelado: 'danger', terminado: 'success' };
  const grupoDe = (e) => (['borrador', 'pausa', 'cancelado', 'terminado'].includes(e) ? e : 'activos');
  const ini = (n) => { const w = String(n || '').split('@')[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean); return !w.length ? '???' : w.length >= 3 ? w[0][0] + w[1][0] + w[2][0] : w.length === 2 ? (w[0][0] + w[1].slice(0, 2)).padEnd(3, 'X') : w[0].slice(0, 3).padEnd(3, 'X'); };
  const fA = JSON.parse(sessionStorage.getItem('pm_aprob') || 'null') || { grupos: [], pm: '', plat: '', anio: '', q: '' };
  for (const k of ['pm', 'plat', 'anio']) fA[k] = PM.arr(fA[k]);
  let A = null; // { d: pendientes, L: listado }

  async function aprobaciones() {
    const [d, L] = await Promise.all([api('/api/oficina/pendientes'), api('/api/proyectos/listado')]);
    A = { d, L };
    view.innerHTML = `${!d.puede_aprobar ? '<div class="alert alert-light small"><i class="bi bi-info-circle me-1"></i>Puedes ver lo que está pendiente. Deciden el propietario, los administradores y los roles de dirección de la PMO.</div>' : ''}
      <div class="dw-card mb-3"><div class="d-flex flex-wrap gap-2 align-items-center justify-content-center">
        <div class="btn-group btn-group-sm flex-wrap" role="group" aria-label="Estado del proyecto">${GRUPOS.map(([k, l, i, t]) => `<button type="button" class="btn btn-outline-${t}" data-g="${k}"><i class="bi ${i} me-1"></i>${l} <span class="badge rounded-pill text-bg-light ms-1" data-n="${k}"></span></button>`).join('')}</div>
        ${PM.multi('pm', 'bi-person', 'PMs', 'Todos', L.filtros.pms.map((p) => [p.id, p.nombre]), fA.pm)}
        ${PM.multi('plat', 'bi-diagram-3', 'Plataformas', 'Todas', L.filtros.plataformas.map((p) => [p.id, p.nombre]), fA.plat)}
        ${PM.multi('anio', 'bi-calendar', 'Años', 'Todos', L.filtros.anios.map((a) => [a, a]), fA.anio)}
        <div class="input-group input-group-sm" style="max-width:220px"><span class="input-group-text"><i class="bi bi-search"></i></span><input class="form-control" data-f="q" placeholder="Buscar proyecto" aria-label="Buscar proyecto"></div>
      </div></div>
      <div data-lista></div>`;
    view.querySelectorAll('[data-f]').forEach((el) => { el.value = fA[el.dataset.f] || ''; el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', () => { fA[el.dataset.f] = el.value; lista(); }); });
    PM.multiBind(view, (k, v) => { fA[k] = v; lista(); });
    view.querySelectorAll('[data-g]').forEach((b) => b.onclick = () => { fA.grupos = fA.grupos.includes(b.dataset.g) ? fA.grupos.filter((x) => x !== b.dataset.g) : [...fA.grupos, b.dataset.g]; lista(); });
    lista();
  }

  function lista() {
    const { d, L } = A, lst = view.querySelector('[data-lista]');
    if (!lst) return;
    sessionStorage.setItem('pm_aprob', JSON.stringify(fA));
    view.querySelectorAll('[data-g]').forEach((b) => { const on = fA.grupos.includes(b.dataset.g); b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
    const P = new Map(L.rows.map((r) => [r.id, r]));
    const por = new Map();
    for (const x of d.items) { const k = P.has(x.proyecto_id) ? x.proyecto_id : 0; if (!por.has(k)) por.set(k, []); por.get(k).push(x); }
    const q = (fA.q || '').toLowerCase();
    const pasa = (r) => (!fA.pm.length || r.pms.some((p) => fA.pm.includes(String(p.id)))) && PM.enSel(fA.plat, r.plataforma_id) && PM.enSel(fA.anio, r.anio) && (!q || `${r.codigo} ${r.nombre}`.toLowerCase().includes(q));
    const base = [...por.keys()].filter((k) => k && pasa(P.get(k)));
    for (const [k] of GRUPOS) view.querySelector(`[data-n="${k}"]`).textContent = base.filter((id) => grupoDe(P.get(id).estado_flujo) === k).length;
    const ids = base.filter((id) => !fA.grupos.length || fA.grupos.includes(grupoDe(P.get(id).estado_flujo)));
    const sinProy = por.has(0) && !fA.pm.length && !fA.plat.length && !fA.anio.length && !q && !fA.grupos.length;
    if (!ids.length && !sinProy) return V.vacio(lst, { icono: 'bi-check2-circle', titulo: d.items.length ? 'Ningún proyecto con pendientes en estos filtros' : 'Nada pendiente', texto: 'Cuando un PM envíe una orden, un cambio, un entregable, un documento o un acta de cierre, su proyecto aparecerá aquí.' });
    const fila = (id, r) => {
      const its = por.get(id), viejo = its.map((x) => x.fecha).filter(Boolean).sort()[0];
      const chips = Object.keys(TIPOS).filter((t) => its.some((x) => x.tipo === t)).map((t) => `<span class="badge rounded-pill text-bg-light border me-1" title="${TIPOS[t][0]}"><i class="bi ${TIPOS[t][1]} me-1"></i>${its.filter((x) => x.tipo === t).length} ${TIPOS[t][0].toLowerCase()}</span>`).join('');
      return `<tr data-pid="${id}" style="cursor:pointer"><td>${r ? PM.proyCelda(r, { link: false }) : '<span class="text-body-secondary">Sin proyecto (documentos generales)</span>'}</td>
        <td>${esc(r?.plataforma || '—')}</td><td>${r ? (r.pms.map((p) => `<span class="badge rounded-pill text-bg-light border" title="${esc(p.nombre)}">${esc(p.iniciales || ini(p.nombre))}</span>`).join(' ') || '—') : '—'}</td>
        <td>${r ? `<span class="badge rounded-pill text-bg-${TONO[r.estado_flujo]}">${esc(L.estados[r.estado_flujo])}</span>` : ''}</td>
        <td>${chips}</td><td class="small text-nowrap" data-order="${esc(viejo || '')}">${viejo ? C.day(viejo) : '—'}</td>
        <td><button class="btn btn-sm btn-primary text-nowrap"><i class="bi bi-eye me-1"></i>Revisar</button></td></tr>`;
    };
    lst.innerHTML = `<div class="dw-card p-0"><div class="table-responsive-md"><table class="table dw-table align-middle mb-0"><thead><tr><th>Proyecto</th><th>Plataforma</th><th>PM</th><th>Estado</th><th>Qué espera decisión</th><th>Solicitado el</th><th></th></tr></thead>
      <tbody>${ids.sort((a, b) => String(por.get(a).map((x) => x.fecha).filter(Boolean).sort()[0] || '9').localeCompare(String(por.get(b).map((x) => x.fecha).filter(Boolean).sort()[0] || '9'))).map((id) => fila(id, P.get(id))).join('')}${sinProy ? fila(0, null) : ''}</tbody></table></div></div>`;
    lst.querySelector('tbody').onclick = (e) => { const tr = e.target.closest('[data-pid]'); if (tr) revisar(Number(tr.dataset.pid)); };
  }

  // Modal del proyecto: cada pendiente con su contenido, abrir el documento y decidir ahí mismo
  function revisar(pid) {
    const { d, L } = A, r = L.rows.find((x) => x.id === pid);
    const its = () => A.d.items.filter((x) => (pid ? x.proyecto_id === pid : !L.rows.some((y) => y.id === x.proyecto_id)));
    const puede = d.puede_aprobar && !RO;
    const { el, m } = modal(`<div class="modal-header border-0 pb-0"><div class="min-w-0"><div class="small text-body-secondary">${r ? `${esc(r.plataforma || 'Sin plataforma')} · PM ${esc(r.pms.map((p) => p.nombre).join(', ') || '—')}` : 'Documentos generales'}</div>
        <h2 class="modal-title h5 mb-0">${r ? `${esc(r.nombre)}<div class="small fw-normal text-body-secondary">${PM.proyMeta(r).map(esc).join(' · ')}</div>` : 'Sin proyecto'}</h2>${r ? `<span class="badge rounded-pill text-bg-${TONO[r.estado_flujo]}">${esc(L.estados[r.estado_flujo])}</span> <a class="small ms-2" href="/staff/proyectos.html#p=${pid}">Abrir la ficha del proyecto</a>` : ''}</div>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div>
      <div class="modal-body" data-items></div>`, { size: 'modal-xl modal-dialog-scrollable' });
    const host = el.querySelector('[data-items]');
    const pintarItems = () => {
      const xs = its();
      if (!xs.length) { m.hide(); return; }
      host.innerHTML = xs.map((x) => `<div class="dw-card mb-2" data-it="${x.tipo}:${x.id}">
        <div class="d-flex flex-wrap gap-3 align-items-start">
          <i class="bi ${TIPOS[x.tipo][1]} fs-4" style="color:var(--dw-p)"></i>
          <div class="flex-grow-1" style="min-width:220px"><span class="badge text-bg-light border">${TIPOS[x.tipo][2]}</span>${x.fecha ? ` <span class="small text-body-secondary">· ${esc(x.fecha)}</span>` : ''}
            <div class="fw-semibold mt-1">${esc(x.titulo)}</div><div class="small text-body-secondary" style="white-space:pre-line">${esc(x.detalle || '')}</div>
            ${x.tipo === 'puerta' && x.resumen?.items ? `<ul class="list-unstyled small mb-0 mt-2">${x.resumen.items.map((i) => `<li class="${i.aplica ? '' : 'text-body-secondary'}"><i class="bi ${!i.aplica ? 'bi-dash-circle' : i.ok ? 'bi-check-circle-fill text-success' : 'bi-circle text-warning'} me-1"></i>${esc(i.nombre)} <span class="text-body-secondary">· ${esc(i.aplica ? i.detalle : `No aplica: ${i.motivo || ''}`)}</span></li>`).join('')}</ul>` : ''}${x.tipo === 'puerta' && x.resumen?.anexos?.length ? `<div class="small mt-2"><i class="bi bi-paperclip me-1"></i><b>Anexos:</b> ${x.resumen.anexos.map((a) => `<a href="/staff/proyectos.html#p=${x.proyecto_id}&t=${esc(a.seccion)}">${esc(a.nombre.split(' (')[0])}</a> <span class="text-body-secondary">(${esc(a.detalle || '')})</span>`).join(' · ')}</div>` : ''}</div>
          ${x.monto ? `<div class="text-end"><div class="small text-body-secondary">${x.tipo === 'cambio' ? 'Impacto' : 'Monto'}</div><b>${PM.money(x.monto)}</b></div>` : ''}
          <div class="d-flex flex-wrap gap-1">
            ${x.tipo === 'documento' ? '<button class="btn btn-sm btn-outline-primary" data-leer><i class="bi bi-file-text me-1"></i>Leer documento</button>' : ''}
            ${x.archivo ? `<a class="btn btn-sm btn-outline-primary" href="${x.archivo}" target="_blank" rel="noopener"><i class="bi bi-paperclip me-1"></i>Abrir archivo</a>` : ''}
            ${['puerta', 'orden', 'cambio', 'entregable', 'solicitud', 'proyecto', 'cierre'].includes(x.tipo) ? '<button class="btn btn-sm btn-outline-secondary" data-ver><i class="bi bi-box-arrow-up-right me-1"></i>Ver en el proyecto</button>' : ''}
            ${puede ? '<button class="btn btn-sm btn-success" data-d="aprobado"><i class="bi bi-check2 me-1"></i>Aprobar</button><button class="btn btn-sm btn-outline-danger" data-d="rechazado">Rechazar</button>' : ''}</div>
        </div>
        <div data-doc hidden class="mt-2 doc-fondo rounded" style="max-height:60vh;overflow:auto"></div>
        <form data-dec hidden class="mt-2 border-top pt-2"></form></div>`).join('');
    };
    pintarItems();
    host.addEventListener('click', async (e) => {
      const card = e.target.closest('[data-it]'); if (!card) return;
      const [tipo, id] = card.dataset.it.split(':'); const x = A.d.items.find((y) => y.tipo === tipo && String(y.id) === id); if (!x) return;
      if (e.target.closest('[data-ver]')) { m.hide(); return ver(x); }
      if (e.target.closest('[data-leer]')) {
        const box = card.querySelector('[data-doc]');
        if (!box.hidden) { box.hidden = true; return; }
        box.hidden = false; box.innerHTML = '<div class="p-3 text-body-secondary">Cargando…</div>';
        try {
          await PMDocs.asegurar();
          const doc = await api(`/api/oficina/documento/${x.id}`);
          box.innerHTML = `<div class="doc-papel" data-papel>${window.PMDoc.html(doc.bloques)}</div>`;
          box.querySelector('[data-papel]').addEventListener('click', (ev) => window.PMDoc.click(ev, (i) => doc.bloques[+i]));
        } catch (y) { box.innerHTML = `<div class="p-3 text-danger">${esc(y.message)}</div>`; }
        return;
      }
      const b = e.target.closest('[data-d]'); if (!b) return;
      const rech = b.dataset.d === 'rechazado', f = card.querySelector('[data-dec]');
      f.hidden = false;
      f.innerHTML = `${!rech && x.tipo === 'cambio' && (x.impacto_dias || x.impacto_costo) ? `<label class="form-check mb-2"><input class="form-check-input" type="checkbox" name="aplicar" checked> Sumar el impacto al proyecto</label>` : ''}
        ${!rech && x.tipo === 'cierre' ? '<div class="alert alert-light small py-2">Al aprobar, el proyecto queda <b>cerrado</b>.</div>' : ''}
        <textarea class="form-control form-control-sm" name="nota" rows="2" ${rech ? 'required' : ''} placeholder="${rech ? 'Explica por qué se rechaza (obligatorio)' : 'Nota de la aprobación (opcional)'}"></textarea>
        <div class="d-flex gap-2 justify-content-end mt-2"><span class="small text-danger me-auto" data-err></span><button type="button" class="btn btn-sm btn-light" data-x>Cancelar</button><button class="btn btn-sm ${rech ? 'btn-danger' : 'btn-success'}">${rech ? 'Rechazar' : 'Aprobar'}</button></div>`;
      f.querySelector('[data-x]').onclick = () => { f.hidden = true; };
      f.onsubmit = async (ev) => {
        ev.preventDefault();
        try {
          await api('/api/oficina/decidir', { method: 'POST', body: { tipo: x.tipo, id: x.id, decision: b.dataset.d, nota: f.nota.value, aplicar: !!f.aplicar?.checked } });
          toast(rech ? 'Rechazado' : 'Aprobado');
          A.d = await api('/api/oficina/pendientes'); pintarItems();
        } catch (y) { f.querySelector('[data-err]').textContent = y.message; }
      };
      f.nota.focus();
    });
    el.addEventListener('hidden.bs.modal', () => aprobaciones(), { once: true });
  }
  function ver(x) {
    if (x.tipo === 'documento') { location.href = `/staff/documentos.html#d=${x.id}`; return; }
    if (x.tipo === 'puerta') { location.href = `/staff/proyectos.html#p=${x.proyecto_id}&t=${x.desde === 'borrador' ? 'ideacion' : x.desde}`; return; }
    if (x.tipo === 'proyecto' || x.tipo === 'cierre') { location.href = `/staff/proyectos.html#p=${x.proyecto_id}`; return; }
    const tab = { orden: 'ordenes', cambio: 'cambios', entregable: 'entregables', solicitud: 'ordenes' }[x.tipo];
    location.href = `/staff/proyectos.html#p=${x.proyecto_id}&t=${tab}`;
  }

  // ---------- tipo de PMO ----------
  async function tipo() {
    const c = await api('/api/oficina/config');
    const ed = me.canManage && !RO;
    view.innerHTML = `<form class="dw-card" data-form><h3 class="h6">¿Qué tipo de PMO es la tuya?</h3><p class="small text-body-secondary">Según el grado de control sobre los proyectos (PMI). Define también cuánto se exige en la app.</p>
      <div class="row g-2 mb-3">${Object.entries(c.tipos).map(([k, l]) => `<div class="col-md-4"><label class="border rounded-3 p-3 h-100 d-block ${c.tipo === k ? 'border-primary' : ''}" style="cursor:${ed ? 'pointer' : 'default'}"><input class="form-check-input me-2" type="radio" name="tipo" value="${k}" ${c.tipo === k ? 'checked' : ''} ${ed ? '' : 'disabled'}><b>${esc(l)}</b><div class="small text-body-secondary mt-1">${esc(DESC_PMO[k])}</div></label></div>`).join('')}</div>
      <div class="row g-3"><div class="col-md-4"><label class="form-label">Alcance de la PMO</label><select class="form-select" name="alcance" ${ed ? '' : 'disabled'}>${Object.entries(c.alcances).map(([k, l]) => `<option value="${k}" ${c.alcance === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
        <div class="col-md-4"><label class="form-label">Responsable de la PMO</label><input class="form-control" name="responsable" value="${esc(c.responsable || '')}" ${ed ? '' : 'disabled'} placeholder="Director de la PMO"></div>
        <div class="col-md-4"><label class="form-label">Órdenes que se aprueban solas</label><div class="input-group"><span class="input-group-text">hasta $</span><input class="form-control" name="umbral" inputmode="numeric" value="${c.umbral_orden ?? ''}" ${ed ? '' : 'disabled'} placeholder="vacío = todas pasan por aprobación"></div><div class="form-text">Por debajo de este monto la orden queda aprobada al enviarla.</div></div>
        <div class="col-12"><label class="form-label">Misión de la PMO</label><textarea class="form-control" name="mision" rows="3" ${ed ? '' : 'disabled'} placeholder="Para qué existe la oficina de proyectos en tu organización">${esc(c.mision || '')}</textarea></div></div>
      ${ed ? '<div class="text-end mt-3"><button class="btn btn-primary">Guardar</button></div>' : ''}</form>`;
    if (!ed) return;
    view.querySelector('[data-form]').onsubmit = async (e) => {
      e.preventDefault(); const f = e.target;
      try { await api('/api/oficina/config', { method: 'PUT', body: { tipo: f.tipo.value, alcance: f.alcance.value, responsable: f.responsable.value, mision: f.mision.value, umbral_orden: f.umbral.value.replace(/\D/g, '') } }); PM.todo(true); toast('PMO guardada'); tipo(); }
      catch (x) { toast(x.message, false); }
    };
  }

  // ---------- documentación: dónde se trabajan los documentos de las etapas (ideación, factibilidad, desarrollo, cierre) ----------
  async function documentacion() {
    const c = await api('/api/oficina/config');
    const ed = me.canManage && !RO;
    const modo = c.docs_modo || 'app';
    const MODOS = [
      ['app', 'Documentos creados en la app', 'bi-journal-richtext', '#0ea5e9', 'Cada etapa tiene sus documentos escritos aquí mismo, como una nota: títulos, texto, listas, fotos, tablas, PDF y enlaces. Se pueden partir de las plantillas PMI y pasan por la Central de aprobaciones. También se pueden subir archivos.'],
      ['externo', 'Carpeta externa', 'bi-folder-symlink', '#f59e0b', 'Los documentos viven en Google Drive, Google Docs, OneDrive o SharePoint. Al crear un proyecto se abre la carpeta principal para crear la suya; cada etapa muestra «Abrir en …» y se registra el enlace de cada documento.'],
      ['ambos', 'Ambos', 'bi-intersect', '#8b5cf6', 'El proyecto tiene su carpeta externa y, además, en cada etapa se pueden crear documentos en la app o subir archivos. Útil mientras el equipo se pasa a trabajar en la app.']];
    const plant = await api('/api/documentos/documentos?f_plantilla=1').then((x) => x.rows).catch(() => []);
    const porFase = (k) => plant.filter((p) => p.fase === k).length;
    view.innerHTML = `<form class="dw-card" data-form><h3 class="h6">¿Dónde se trabajan los documentos de los proyectos?</h3>
      <p class="small text-body-secondary">Aplica a la documentación de cada etapa: <b>Ideación · Factibilidad · Desarrollo · Cierre</b> (y control de cambios). Cada documento se califica en la etapa y cuenta para el <b>método</b> del PM.</p>
      <div class="row g-3 mb-3">${MODOS.map(([k, l, i, col, d]) => `<div class="col-md-4"><label class="border rounded-4 p-3 h-100 d-block position-relative ${modo === k ? 'border-2' : ''}" style="cursor:${ed ? 'pointer' : 'default'};${modo === k ? `border-color:${col}!important;background:color-mix(in srgb,${col} 6%,transparent)` : ''}">
        <input class="form-check-input position-absolute" style="top:14px;right:14px" type="radio" name="docs_modo" value="${k}" ${modo === k ? 'checked' : ''} ${ed ? '' : 'disabled'}>
        <span class="d-inline-grid rounded-3 mb-2" style="width:42px;height:42px;place-items:center;background:${col};color:#fff;font-size:1.2rem"><i class="bi ${i}"></i></span>
        <b class="d-block">${l}</b><div class="small text-body-secondary mt-1">${d}</div></label></div>`).join('')}</div>
      <div class="row g-3" data-ext ${modo === 'app' ? 'hidden' : ''}><div class="col-md-4"><label class="form-label">Servicio de la carpeta</label><select class="form-select" name="docs_proveedor" ${ed ? '' : 'disabled'}>${Object.entries(c.proveedores).map(([k, l]) => `<option value="${k}" ${c.docs_proveedor === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="col-md-8"><label class="form-label">Enlace de la carpeta principal de proyectos</label><input class="form-control" type="url" name="docs_raiz" value="${esc(c.docs_raiz || '')}" placeholder="https://drive.google.com/drive/folders/…" ${ed ? '' : 'disabled'}><div class="form-text">Ahí se crea una carpeta por proyecto; su enlace queda guardado en el proyecto.</div></div></div>
      <div data-app ${modo === 'externo' ? 'hidden' : ''}><hr class="my-4"><h3 class="h6">Plantillas para los documentos de la app</h3>
        <p class="small text-body-secondary mb-2">Al crear un documento en una etapa se puede partir de una plantilla PMI de esa fase.</p>
        <div class="d-flex flex-wrap gap-2 mb-2">${[['inicio', 'Ideación'], ['planificacion', 'Factibilidad'], ['ejecucion', 'Desarrollo'], ['cierre', 'Cierre'], ['control', 'Control de cambios']].map(([k, l]) => `<span class="badge rounded-pill text-bg-light border fw-normal p-2">${l} · <b>${porFase(k)}</b> plantilla(s)</span>`).join('')}</div>
        ${ed ? `<button type="button" class="btn btn-sm btn-outline-primary" data-cargar><i class="bi bi-download me-1"></i>${plant.length ? 'Completar' : 'Cargar'} plantillas PMI</button> ` : ''}<a class="btn btn-sm btn-outline-secondary" href="/staff/documentos.html"><i class="bi bi-journal-richtext me-1"></i>Ver la biblioteca de documentos</a></div>
      ${ed ? '<div class="text-end mt-3"><button class="btn btn-primary">Guardar</button></div>' : ''}</form>`;
    const sync = () => { const v = view.querySelector('[name=docs_modo]:checked')?.value || 'app'; view.querySelector('[data-ext]').hidden = v === 'app'; view.querySelector('[data-app]').hidden = v === 'externo'; };
    view.querySelectorAll('[name=docs_modo]').forEach((r) => r.addEventListener('change', sync));
    if (!ed) return;
    view.querySelector('[data-cargar]')?.addEventListener('click', async () => { try { await api('/api/documentos/plantillas', { method: 'POST' }); toast('Plantillas PMI cargadas'); documentacion(); } catch (x) { toast(x.message, false); } });
    view.querySelector('[data-form]').onsubmit = async (e) => {
      e.preventDefault(); const f = e.target;
      try { await api('/api/oficina/config', { method: 'PUT', body: { docs_modo: f.querySelector('[name=docs_modo]:checked')?.value || 'app', docs_proveedor: f.docs_proveedor.value, docs_raiz: f.docs_raiz.value.trim() } }); PM.todo(true); toast('Documentación guardada'); documentacion(); }
      catch (x) { toast(x.message, false); }
    };
  }

  // ---------- bitácora ----------
  async function bitacora() {
    const { rows } = await api('/api/oficina/historial');
    view.innerHTML = '<div class="dw-card" data-tl></div>';
    if (!rows.length) return V.vacio(view.querySelector('[data-tl]'), { icono: 'bi-journal-check', titulo: 'Sin decisiones todavía', texto: 'Cada aprobación o rechazo queda aquí con quién, cuándo y por qué.' });
    V.linea_de_tiempo(view.querySelector('[data-tl]'), rows.map((r) => ({ fecha: new Date(r.ts).toISOString(), titulo: `${r.decision === 'rechazado' ? 'Rechazó' : r.decision === 'implementado' ? 'Implementó' : 'Aprobó'} ${TIPOS[r.tipo]?.[2].toLowerCase() || r.tipo}: ${r.codigo ? `${r.codigo} · ` : ''}${r.titulo || ''}`,
      detalle: `${r.autor || ''}${r.nota ? ` — ${r.nota}` : ''}`, icono: r.decision === 'rechazado' ? 'bi-x-circle' : 'bi-check2-circle' })));
  }

  pintar();
});
