// Oficina PMO: Central de aprobaciones (todo lo que espera una decisión, en un solo lugar), órdenes internas,
// personas con su rol PMO, tipo de PMO y bitácora de decisiones.
DW.ready.then(async (me) => {
  if (!me.pageAllowed) return;
  const { api, esc, toast, modal } = window.App;
  const C = window.App.Crud;
  const view = document.querySelector('[data-view]'), seg = document.querySelector('[data-seg]'), acc = document.querySelector('[data-acciones]');
  const V = await PM.viz();
  const RO = me.business.readOnly;
  const TIPOS = { proyecto: ['Proyectos', 'bi-kanban', 'Proyecto en propuesta'], orden: ['Órdenes internas', 'bi-clipboard2-check', 'Orden interna'], solicitud: ['Solicitudes de OI', 'bi-cash-coin', 'Solicitud de orden interna'], cambio: ['Cambios', 'bi-arrow-left-right', 'Solicitud de cambio'],
    entregable: ['Entregables', 'bi-file-earmark-check', 'Entregable en revisión'], documento: ['Documentos', 'bi-journal-text', 'Documento en revisión'], cierre: ['Cierres', 'bi-flag', 'Acta de cierre'] };
  const DESC_PMO = { apoyo: 'Da plantillas, buenas prácticas, capacitación y lecciones aprendidas. Los proyectos deciden si las usan. Control bajo.',
    control: 'Apoya y además exige cumplimiento: metodología, informes, revisiones de fase y auditorías. Control medio (el más común).',
    directiva: 'Dirige los proyectos: los PM dependen de la PMO y le reportan. Control alto, típico de sectores regulados.' };
  let modo = new URLSearchParams(location.hash.slice(1)).get('v') || 'aprobaciones';

  C.seg(seg, [['aprobaciones', 'Central de aprobaciones'], ['ordenes', 'Órdenes internas'], ['personas', 'Personas y roles'], ['tipo', 'Tipo de PMO'], ['bitacora', 'Bitácora']], (k) => { modo = k; history.replaceState(null, '', `#v=${k}`); pintar(); }, modo);

  async function pintar() {
    acc.innerHTML = '';
    view.innerHTML = '<div data-sk></div>'; V?.esqueleto(view.querySelector('[data-sk]'), 3);
    try {
      if (modo === 'aprobaciones') await aprobaciones();
      else if (modo === 'ordenes') await ordenes();
      else if (modo === 'personas') await personas();
      else if (modo === 'tipo') await tipo();
      else await bitacora();
    } catch (x) { view.innerHTML = `<div class="dw-card text-danger">${esc(x.message)}</div>`; }
  }

  // ---------- central de aprobaciones ----------
  // Proyectos con algo por decidir (mismos filtros de Proyectos); al abrir uno, un modal con cada elemento: se lee ahí y se aprueba o rechaza.
  const GRUPOS = [['borrador', 'Borrador', 'bi-pencil-square', 'dark'], ['activos', 'Activos', 'bi-play-circle', 'primary'], ['pausa', 'Pausa', 'bi-pause-circle', 'warning'], ['cancelado', 'Cancelado', 'bi-x-circle', 'danger'], ['terminado', 'Terminado', 'bi-check-circle', 'success']];
  const TONO = { borrador: 'secondary', ideacion: 'info', factibilidad: 'primary', desarrollo: 'primary', escalamiento: 'primary', cierre: 'primary', pausa: 'warning', cancelado: 'danger', terminado: 'success' };
  const grupoDe = (e) => (['borrador', 'pausa', 'cancelado', 'terminado'].includes(e) ? e : 'activos');
  const ini = (n) => String(n || '').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join('');
  const fA = JSON.parse(sessionStorage.getItem('pm_aprob') || 'null') || { grupos: [], pm: '', plat: '', anio: '', q: '' };
  let A = null; // { d: pendientes, L: listado }

  async function aprobaciones() {
    const [d, L] = await Promise.all([api('/api/oficina/pendientes'), api('/api/proyectos/listado')]);
    A = { d, L };
    view.innerHTML = `${!d.puede_aprobar ? '<div class="alert alert-light small"><i class="bi bi-info-circle me-1"></i>Puedes ver lo que está pendiente. Deciden el propietario, los administradores y los roles de dirección de la PMO.</div>' : ''}
      <div data-k></div>
      <div class="dw-card mb-3"><div class="d-flex flex-wrap gap-2 align-items-center justify-content-center">
        <div class="btn-group btn-group-sm flex-wrap" role="group" aria-label="Estado del proyecto">${GRUPOS.map(([k, l, i, t]) => `<button type="button" class="btn btn-outline-${t}" data-g="${k}"><i class="bi ${i} me-1"></i>${l} <span class="badge rounded-pill text-bg-light ms-1" data-n="${k}"></span></button>`).join('')}</div>
        <div class="input-group input-group-sm" style="max-width:220px"><span class="input-group-text"><i class="bi bi-person me-1"></i>PM</span><select class="form-select" data-f="pm"><option value="">Todos los PMs</option>${L.filtros.pms.map((p) => `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('')}</select></div>
        <div class="input-group input-group-sm" style="max-width:240px"><span class="input-group-text"><i class="bi bi-diagram-3 me-1"></i>Plataforma</span><select class="form-select" data-f="plat"><option value="">Todas</option>${L.filtros.plataformas.map((p) => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}</select></div>
        <div class="input-group input-group-sm" style="max-width:170px"><span class="input-group-text"><i class="bi bi-calendar me-1"></i>Año</span><select class="form-select" data-f="anio"><option value="">Todos</option>${L.filtros.anios.map((a) => `<option>${a}</option>`).join('')}</select></div>
        <div class="input-group input-group-sm" style="max-width:220px"><span class="input-group-text"><i class="bi bi-search"></i></span><input class="form-control" data-f="q" placeholder="Buscar proyecto" aria-label="Buscar proyecto"></div>
      </div></div>
      <div data-lista></div>`;
    V.kpis(view.querySelector('[data-k]'), [
      { titulo: 'Esperan decisión', valor: String(d.items.length), detalle: d.puede_aprobar ? 'Tú puedes decidirlos' : 'Los decide la dirección de la PMO', icono: 'bi-inbox', tono: d.items.length ? 'aviso' : 'ok' },
      { titulo: 'Proyectos con pendientes', valor: String(new Set(d.items.map((x) => x.proyecto_id || 0)).size), detalle: 'Ábrelos para revisar', icono: 'bi-kanban' },
      { titulo: 'Órdenes y solicitudes', valor: String(d.por_tipo.orden + d.por_tipo.solicitud), detalle: PM.money(d.items.filter((x) => ['orden', 'solicitud'].includes(x.tipo)).reduce((s, x) => s + (x.monto || 0), 0)), icono: 'bi-clipboard2-check' },
      { titulo: 'Cambios, entregables y documentos', valor: String(d.por_tipo.cambio + d.por_tipo.entregable + d.por_tipo.documento), detalle: `${d.por_tipo.cierre} cierres · ${d.por_tipo.proyecto} propuestas`, icono: 'bi-file-earmark-check' }]);
    view.querySelectorAll('[data-f]').forEach((el) => { el.value = fA[el.dataset.f] || ''; el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', () => { fA[el.dataset.f] = el.value; lista(); }); });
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
    const pasa = (r) => (!fA.pm || r.pms.some((p) => p.id === fA.pm)) && (!fA.plat || String(r.plataforma_id) === fA.plat) && (!fA.anio || String(r.anio) === fA.anio) && (!q || `${r.codigo} ${r.nombre}`.toLowerCase().includes(q));
    const base = [...por.keys()].filter((k) => k && pasa(P.get(k)));
    for (const [k] of GRUPOS) view.querySelector(`[data-n="${k}"]`).textContent = base.filter((id) => grupoDe(P.get(id).estado_flujo) === k).length;
    const ids = base.filter((id) => !fA.grupos.length || fA.grupos.includes(grupoDe(P.get(id).estado_flujo)));
    const sinProy = por.has(0) && !fA.pm && !fA.plat && !fA.anio && !q && !fA.grupos.length;
    if (!ids.length && !sinProy) return V.vacio(lst, { icono: 'bi-check2-circle', titulo: d.items.length ? 'Ningún proyecto con pendientes en estos filtros' : 'Nada pendiente', texto: 'Cuando un PM envíe una orden, un cambio, un entregable, un documento o un acta de cierre, su proyecto aparecerá aquí.' });
    const fila = (id, r) => {
      const its = por.get(id), viejo = its.map((x) => x.fecha).filter(Boolean).sort()[0];
      const chips = Object.keys(TIPOS).filter((t) => its.some((x) => x.tipo === t)).map((t) => `<span class="badge rounded-pill text-bg-light border me-1" title="${TIPOS[t][0]}"><i class="bi ${TIPOS[t][1]} me-1"></i>${its.filter((x) => x.tipo === t).length} ${TIPOS[t][0].toLowerCase()}</span>`).join('');
      const monto = its.reduce((s, x) => s + (x.monto || 0), 0);
      return `<tr data-pid="${id}" style="cursor:pointer"><td>${r ? `<b>${esc(r.codigo)}</b> <span class="small">${esc(r.nombre)}</span>` : '<span class="text-body-secondary">Sin proyecto (documentos generales)</span>'}</td>
        <td>${esc(r?.plataforma || '—')}</td><td>${r ? (r.pms.map((p) => `<span class="badge rounded-pill text-bg-light border" title="${esc(p.nombre)}">${esc(ini(p.nombre))}</span>`).join(' ') || '—') : '—'}</td>
        <td>${r ? `<span class="badge rounded-pill text-bg-${TONO[r.estado_flujo]}">${esc(L.estados[r.estado_flujo])}</span>` : ''}</td>
        <td>${chips}</td><td class="text-end" data-order="${its.length}"><b>${its.length}</b></td><td class="text-end" data-order="${monto}">${monto ? PM.money(monto) : '—'}</td><td class="small text-nowrap">${esc(viejo || '—')}</td>
        <td><button class="btn btn-sm btn-primary text-nowrap"><i class="bi bi-eye me-1"></i>Revisar</button></td></tr>`;
    };
    lst.innerHTML = `<div class="dw-card p-0"><div class="table-responsive-md"><table class="table dw-table align-middle mb-0"><thead><tr><th>Proyecto</th><th>Plataforma</th><th>PM</th><th>Estado</th><th>Qué espera decisión</th><th class="text-end">Total</th><th class="text-end">Monto</th><th>Desde</th><th></th></tr></thead>
      <tbody>${ids.sort((a, b) => por.get(b).length - por.get(a).length).map((id) => fila(id, P.get(id))).join('')}${sinProy ? fila(0, null) : ''}</tbody></table></div></div>`;
    lst.querySelector('tbody').onclick = (e) => { const tr = e.target.closest('[data-pid]'); if (tr) revisar(Number(tr.dataset.pid)); };
  }

  // Modal del proyecto: cada pendiente con su contenido, abrir el documento y decidir ahí mismo
  function revisar(pid) {
    const { d, L } = A, r = L.rows.find((x) => x.id === pid);
    const its = () => A.d.items.filter((x) => (pid ? x.proyecto_id === pid : !L.rows.some((y) => y.id === x.proyecto_id)));
    const puede = d.puede_aprobar && !RO;
    const { el, m } = modal(`<div class="modal-header border-0 pb-0"><div class="min-w-0"><div class="small text-body-secondary">${r ? `${esc(r.plataforma || 'Sin plataforma')} · PM ${esc(r.pms.map((p) => p.nombre).join(', ') || '—')}` : 'Documentos generales'}</div>
        <h2 class="modal-title h5 mb-0">${r ? `${esc(r.codigo)} · ${esc(r.nombre)}` : 'Sin proyecto'}</h2>${r ? `<span class="badge rounded-pill text-bg-${TONO[r.estado_flujo]}">${esc(L.estados[r.estado_flujo])}</span> <a class="small ms-2" href="/staff/proyectos.html#p=${pid}">Abrir la ficha del proyecto</a>` : ''}</div>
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
            <div class="fw-semibold mt-1">${esc(x.titulo)}</div><div class="small text-body-secondary" style="white-space:pre-line">${esc(x.detalle || '')}</div></div>
          ${x.monto ? `<div class="text-end"><div class="small text-body-secondary">${x.tipo === 'cambio' ? 'Impacto' : 'Monto'}</div><b>${PM.money(x.monto)}</b></div>` : ''}
          <div class="d-flex flex-wrap gap-1">
            ${x.tipo === 'documento' ? '<button class="btn btn-sm btn-outline-primary" data-leer><i class="bi bi-file-text me-1"></i>Leer documento</button>' : ''}
            ${x.archivo ? `<a class="btn btn-sm btn-outline-primary" href="${x.archivo}" target="_blank" rel="noopener"><i class="bi bi-paperclip me-1"></i>Abrir archivo</a>` : ''}
            ${['orden', 'cambio', 'entregable', 'solicitud', 'proyecto', 'cierre'].includes(x.tipo) ? '<button class="btn btn-sm btn-outline-secondary" data-ver><i class="bi bi-box-arrow-up-right me-1"></i>Ver en el proyecto</button>' : ''}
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
    if (x.tipo === 'proyecto' || x.tipo === 'cierre') { location.href = `/staff/proyectos.html#p=${x.proyecto_id}`; return; }
    const tab = { orden: 'ordenes', cambio: 'cambios', entregable: 'entregables', solicitud: 'ordenes' }[x.tipo];
    location.href = `/staff/proyectos.html#p=${x.proyecto_id}&t=${tab}`;
  }

  // ---------- órdenes internas ----------
  async function ordenes() {
    const { rows } = await api('/api/oficina/ordenes?limit=1000');
    const n = (e) => rows.filter((r) => r.estado === e).length;
    view.innerHTML = '<div data-k></div><div class="dv-g"><div class="dv-p"><h3>Órdenes por estado</h3><div class="sub">Del borrador a cerrada</div><div data-e></div></div><div class="dv-p"><h3>Presupuesto autorizado</h3><div class="sub">Órdenes aprobadas, en ejecución y completadas, por proyecto</div><div data-p></div></div></div><div data-t></div>';
    const autorizadas = rows.filter((r) => ['aprobada', 'en_ejecucion', 'completada'].includes(r.estado));
    V.kpis(view.querySelector('[data-k]'), [
      { titulo: 'Pendientes de aprobación', valor: String(n('pendiente')), detalle: PM.money(rows.filter((r) => r.estado === 'pendiente').reduce((s, r) => s + r.presupuesto, 0)), icono: 'bi-hourglass-split', tono: n('pendiente') ? 'aviso' : 'ok' },
      { titulo: 'En ejecución', valor: String(n('en_ejecucion')), detalle: `${n('aprobada')} aprobadas por iniciar`, icono: 'bi-play-circle' },
      { titulo: 'Presupuesto autorizado', valor: PM.money(autorizadas.reduce((s, r) => s + r.presupuesto, 0)), detalle: `${autorizadas.length} órdenes`, icono: 'bi-cash-stack' },
      { titulo: 'Cerradas', valor: String(n('completada')), detalle: `${n('rechazada')} rechazadas · ${n('anulada')} anuladas`, icono: 'bi-check2-circle', tono: 'ok' }]);
    const est = Object.entries(PM.T_ORDEN).map(([k, [l]]) => ({ nombre: l, valor: n(k) })).filter((x) => x.valor);
    if (est.length) V.barras(view.querySelector('[data-e]'), est, { fmt: String }); else view.querySelector('[data-e]').innerHTML = '<p class="small text-body-secondary">Sin órdenes todavía.</p>';
    const L = await PM.lista(), porP = {};
    autorizadas.forEach((r) => { const p = L.proyectos.find((x) => x.id === r.proyecto_id); const k = p ? p.codigo : '—'; porP[k] = (porP[k] || 0) + r.presupuesto; });
    if (Object.keys(porP).length) V.ranking(view.querySelector('[data-p]'), Object.entries(porP).map(([nombre, valor]) => ({ nombre, valor })), { fmt: PM.money }); else view.querySelector('[data-p]').innerHTML = '<p class="small text-body-secondary">Aún no hay órdenes aprobadas.</p>';
    await PM.tabla(view.querySelector('[data-t]'), 'ordenes', { onChanged: () => ordenes() });
  }

  // ---------- personas y roles PMO ----------
  async function personas() {
    const d = await api('/api/oficina/personas');
    const porRol = {}; d.personas.forEach((p) => { porRol[p.rol] = (porRol[p.rol] || 0) + 1; });
    view.innerHTML = `<div data-k></div><div class="dv-g"><div class="dv-p"><h3>Equipo de la PMO</h3><div class="sub">${d.puede_editar ? 'Toca una persona para asignarle su rol PMO, cargo y certificaciones' : 'Rol de cada persona en la gestión de proyectos'}</div><div data-t></div></div>
      <div class="dv-p"><h3>Personas por rol</h3><div class="sub">Roles PMO</div><div data-r></div></div></div>
      <div class="dv-p"><h3>Los roles de la Oficina PMO</h3><div class="sub">Quién hace qué · los marcados con <i class="bi bi-patch-check-fill text-success"></i> aprueban en la Central de aprobaciones. <a href="/staff/documentos.html#c=Oficina%20PMO">Ver la guía completa en Documentación</a></div><div class="row g-2 mt-1" data-roles></div></div>`;
    V.kpis(view.querySelector('[data-k]'), [{ titulo: 'Personas', valor: String(d.personas.length), icono: 'bi-people' }, { titulo: 'Aprueban', valor: String(d.personas.filter((p) => p.aprobador).length), detalle: 'propietario, administradores y dirección PMO', icono: 'bi-patch-check' },
      { titulo: 'Gerentes de proyecto', valor: String(porRol.pm || 0), icono: 'bi-person-workspace' }, { titulo: 'Certificados PMI', valor: String(d.personas.filter((p) => p.certificaciones.length).length), detalle: [...new Set(d.personas.flatMap((p) => p.certificaciones))].slice(0, 4).join(' · '), icono: 'bi-award' }]);
    const ACCESO = { owner: 'Propietario', admin: 'Administrador', staff: 'Personal' };
    view.querySelector('[data-t]').innerHTML = `<div class="table-responsive"><table class="table table-sm align-middle mb-0"><thead><tr><th>Persona</th><th>Rol PMO</th><th>Proyectos</th></tr></thead><tbody>${d.personas.map((p) => `<tr data-u="${esc(p.id)}" style="${d.puede_editar ? 'cursor:pointer' : ''}">
      <td><b>${esc(p.name || p.email)}</b><div class="small text-body-secondary">${esc(p.cargo || p.email)} · ${ACCESO[p.role] || p.role}</div>${p.certificaciones.length ? `<div>${p.certificaciones.map((c) => `<span class="badge text-bg-light border me-1">${esc(c)}</span>`).join('')}</div>` : ''}</td>
      <td>${p.aprobador ? '<i class="bi bi-patch-check-fill text-success me-1" title="Aprueba"></i>' : ''}${esc(d.roles[p.rol] || p.rol)}${p.rol_definido ? '' : ' <span class="small text-body-secondary">(sugerido)</span>'}</td><td>${p.proyectos}</td></tr>`).join('')}</tbody></table></div>`;
    V.ranking(view.querySelector('[data-r]'), Object.entries(porRol).map(([k, v]) => ({ nombre: d.roles[k] || k, valor: v })), { fmt: String });
    const DESC = { sponsor: 'Financia el proyecto y responde por sus beneficios; aprueba acta, órdenes y cierre.', comite: 'Prioriza el portafolio y decide los cambios mayores.', director_pmo: 'Lidera la PMO: metodología, gobierno e indicadores.',
      gerente_portafolio: 'Elige y equilibra los proyectos para maximizar el valor estratégico.', gerente_programa: 'Coordina proyectos relacionados y sus beneficios.', pm: 'Logra los objetivos del proyecto: planifica, ejecuta, controla y cierra.',
      coordinador: 'Apoya al PM: seguimiento, actas, agenda y documentos.', analista_pmo: 'Consolida indicadores, informes y tableros; revisa el uso de la metodología.', administrador_pmo: 'Mantiene herramientas, plantillas y el repositorio documental.',
      planificador: 'Construye y actualiza el cronograma y la ruta crítica.', calidad: 'Define criterios de aceptación y revisa los entregables.', duenio_producto: 'En lo ágil, prioriza el trabajo por valor.', scrum_master: 'Facilita el método ágil y quita impedimentos.',
      miembro_equipo: 'Ejecuta tareas y produce los entregables.', interesado: 'Afectado por el proyecto: se le informa y se gestionan sus expectativas.' };
    view.querySelector('[data-roles]').innerHTML = Object.entries(d.roles).map(([k, l]) => `<div class="col-md-6 col-xl-4"><div class="border rounded-3 p-2 h-100"><b>${d.aprobadores.includes(k) ? '<i class="bi bi-patch-check-fill text-success me-1"></i>' : ''}${esc(l)}</b> <span class="badge text-bg-light border">${porRol[k] || 0}</span><div class="small text-body-secondary">${esc(DESC[k] || '')}</div></div></div>`).join('');
    if (!d.puede_editar) return;
    view.querySelector('[data-t]').addEventListener('click', (e) => {
      const tr = e.target.closest('[data-u]'); if (!tr) return;
      const p = d.personas.find((x) => x.id === tr.dataset.u);
      const { el, m } = modal(`<form><div class="modal-header border-0 pb-0"><h2 class="modal-title h5">${esc(p.name || p.email)}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div><div class="modal-body">
        <label class="form-label">Rol PMO</label><select class="form-select mb-1" name="rol">${Object.entries(d.roles).map(([k, l]) => `<option value="${k}" ${p.rol === k ? 'selected' : ''}>${esc(l)}${d.aprobadores.includes(k) ? ' · aprueba' : ''}</option>`).join('')}</select>
        <div class="small text-body-secondary mb-3" data-desc></div>
        <div class="row g-2"><div class="col-md-6"><label class="form-label">Cargo</label><input class="form-control" name="cargo" value="${esc(p.cargo || '')}" maxlength="120"></div><div class="col-md-6"><label class="form-label">Área</label><input class="form-control" name="area" value="${esc(p.area || '')}" maxlength="120"></div></div>
        <label class="form-label mt-3">Certificaciones</label><div class="d-flex flex-wrap gap-2">${d.certificaciones.map((c) => `<label class="form-check form-check-inline small me-0"><input class="form-check-input" type="checkbox" name="cert" value="${esc(c)}" ${p.certificaciones.includes(c) ? 'checked' : ''}> ${esc(c)}</label>`).join('')}</div>
        <div class="small text-body-secondary mt-2">El acceso a la app (propietario, administrador o personal) se cambia en Equipo.</div><div class="small text-danger mt-2" data-err></div></div>
        <div class="modal-footer border-0 pt-0"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancelar</button><button class="btn btn-primary">Guardar</button></div></form>`);
      const f = el.querySelector('form'), desc = () => { el.querySelector('[data-desc]').textContent = DESC[f.rol.value] || ''; }; desc(); f.rol.onchange = desc;
      f.onsubmit = async (ev) => {
        ev.preventDefault();
        try { await api(`/api/oficina/personas/${encodeURIComponent(p.id)}`, { method: 'PUT', body: { rol: f.rol.value, cargo: f.cargo.value, area: f.area.value, certificaciones: [...f.querySelectorAll('[name=cert]:checked')].map((c) => c.value) } }); m.hide(); toast('Rol guardado'); personas(); }
        catch (x) { el.querySelector('[data-err]').textContent = x.message; }
      };
    });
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
      <hr class="my-4"><h3 class="h6">¿Dónde se manejan los documentos de los proyectos?</h3><p class="small text-body-secondary">En la app (se suben los archivos en cada etapa) o en una fuente externa como Google Drive u OneDrive: al crear un proyecto se abre la carpeta principal para crear la suya y su enlace queda en el proyecto.</p>
      <div class="row g-2 mb-3">${[['app', 'En la aplicación', 'Los documentos se suben a cada etapa del proyecto.', 'bi-cloud-arrow-up'], ['externo', 'En una fuente externa', 'Google Drive, OneDrive, SharePoint… Cada proyecto tiene el enlace a su carpeta.', 'bi-folder-symlink']].map(([k, l, d, i]) => `<div class="col-md-6"><label class="border rounded-3 p-3 h-100 d-block ${(c.docs_modo || 'app') === k ? 'border-primary' : ''}" style="cursor:${ed ? 'pointer' : 'default'}"><input class="form-check-input me-2" type="radio" name="docs_modo" value="${k}" ${(c.docs_modo || 'app') === k ? 'checked' : ''} ${ed ? '' : 'disabled'}><i class="bi ${i} me-1"></i><b>${l}</b><div class="small text-body-secondary mt-1">${d}</div></label></div>`).join('')}</div>
      <div class="row g-3" data-ext ${(c.docs_modo || 'app') === 'externo' ? '' : 'hidden'}><div class="col-md-4"><label class="form-label">Servicio</label><select class="form-select" name="docs_proveedor" ${ed ? '' : 'disabled'}>${Object.entries(c.proveedores).map(([k, l]) => `<option value="${k}" ${c.docs_proveedor === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="col-md-8"><label class="form-label">Enlace de la carpeta principal de proyectos</label><input class="form-control" type="url" name="docs_raiz" value="${esc(c.docs_raiz || '')}" placeholder="https://drive.google.com/drive/folders/…" ${ed ? '' : 'disabled'}></div></div>
      ${ed ? '<div class="text-end mt-3"><button class="btn btn-primary">Guardar</button></div>' : ''}</form>`;
    view.querySelectorAll('[name=docs_modo]').forEach((r) => r.addEventListener('change', () => { view.querySelector('[data-ext]').hidden = view.querySelector('[name=docs_modo]:checked').value !== 'externo'; }));
    if (!ed) return;
    view.querySelector('[data-form]').onsubmit = async (e) => {
      e.preventDefault(); const f = e.target;
      try { await api('/api/oficina/config', { method: 'PUT', body: { tipo: f.tipo.value, alcance: f.alcance.value, responsable: f.responsable.value, mision: f.mision.value, umbral_orden: f.umbral.value.replace(/\D/g, ''), docs_modo: f.querySelector('[name=docs_modo]:checked')?.value || 'app', docs_proveedor: f.docs_proveedor.value, docs_raiz: f.docs_raiz.value.trim() } }); PM.todo(true); toast('PMO guardada'); tipo(); }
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
