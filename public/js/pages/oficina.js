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
  let modo = new URLSearchParams(location.hash.slice(1)).get('v') || 'aprobaciones', filtro = '';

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
  async function aprobaciones() {
    const d = await api('/api/oficina/pendientes');
    const puede = d.puede_aprobar && !RO;
    const items = d.items.filter((x) => !filtro || x.tipo === filtro);
    view.innerHTML = `${!d.puede_aprobar ? '<div class="alert alert-light small"><i class="bi bi-info-circle me-1"></i>Puedes ver lo que está pendiente. Deciden el propietario, los administradores y los roles de dirección de la PMO (sponsor, comité directivo, director de la PMO, gerente de portafolio o de programa).</div>' : ''}
      <div data-k></div>
      <div class="d-flex flex-wrap gap-2 align-items-center mb-2"><div class="d-flex flex-wrap gap-1"><button class="btn btn-sm ${!filtro ? 'btn-primary' : 'btn-outline-secondary'}" data-f="">Todo · ${d.items.length}</button>${Object.entries(TIPOS).map(([k, [l, ic]]) => `<button class="btn btn-sm ${filtro === k ? 'btn-primary' : 'btn-outline-secondary'}" data-f="${k}" ${d.por_tipo[k] ? '' : 'disabled'}><i class="bi ${ic} me-1"></i>${l} · ${d.por_tipo[k]}</button>`).join('')}</div>
        ${puede && items.length ? '<div class="ms-auto d-flex gap-2 align-items-center"><label class="small"><input type="checkbox" class="form-check-input me-1" data-todos>Todos</label><button class="btn btn-sm btn-success" data-masivo="aprobado" disabled><i class="bi bi-check2-all me-1"></i>Aprobar seleccionados</button></div>' : ''}</div>
      <div data-lista></div>`;
    V.kpis(view.querySelector('[data-k]'), [
      { titulo: 'Esperan decisión', valor: String(d.items.length), detalle: d.puede_aprobar ? 'Tú puedes decidirlos' : 'Los decide la dirección de la PMO', icono: 'bi-inbox', tono: d.items.length ? 'aviso' : 'ok' },
      { titulo: 'Órdenes por aprobar', valor: String(d.por_tipo.orden), detalle: PM.money(d.items.filter((x) => x.tipo === 'orden').reduce((s, x) => s + (x.monto || 0), 0)), icono: 'bi-clipboard2-check' },
      { titulo: 'Cambios por decidir', valor: String(d.por_tipo.cambio), detalle: `${PM.money(d.items.filter((x) => x.tipo === 'cambio').reduce((s, x) => s + (x.impacto_costo || 0), 0))} de impacto`, icono: 'bi-arrow-left-right' },
      { titulo: 'Proyectos y cierres', valor: String(d.por_tipo.proyecto + d.por_tipo.cierre), detalle: `${d.por_tipo.proyecto} propuestas · ${d.por_tipo.cierre} cierres`, icono: 'bi-kanban' }]);
    const lst = view.querySelector('[data-lista]');
    if (!items.length) return V.vacio(lst, { icono: 'bi-check2-circle', titulo: 'Nada pendiente', texto: 'Cuando un PM envíe una orden, un cambio, un entregable, un documento o un acta de cierre, aparecerá aquí para decidir.' });
    lst.innerHTML = items.map((x) => `<div class="dw-card mb-2 d-flex flex-wrap gap-3 align-items-start" data-it="${x.tipo}:${x.id}">
      ${puede ? `<input type="checkbox" class="form-check-input mt-1" data-sel aria-label="Seleccionar">` : ''}
      <i class="bi ${TIPOS[x.tipo][1]} fs-4" style="color:var(--dw-p)"></i>
      <div class="flex-grow-1 min-w-0" style="min-width:220px"><div class="small text-body-secondary">${TIPOS[x.tipo][2]}${x.codigo ? ` · <a href="/staff/proyectos.html#p=${x.proyecto_id}" class="text-decoration-none">${esc(x.codigo)}</a>` : ' · PMO'}${x.fecha ? ` · ${C.day(x.fecha)}` : ''}${x.por ? ` · pide ${esc(x.por)}` : ''}</div>
        <div class="fw-semibold">${esc(x.titulo)}</div><div class="small text-body-secondary">${esc(x.detalle || '')}</div></div>
      ${x.monto ? `<div class="text-end"><div class="small text-body-secondary">${x.tipo === 'cambio' ? 'Impacto' : 'Monto'}</div><b>${PM.money(x.monto)}</b></div>` : ''}
      <div class="d-flex flex-wrap gap-1"><button class="btn btn-sm btn-outline-secondary" data-ver title="Ver el detalle"><i class="bi bi-eye"></i></button>${x.archivo ? `<a class="btn btn-sm btn-outline-secondary" href="${x.archivo}" target="_blank" rel="noopener" title="Abrir el documento"><i class="bi bi-paperclip"></i></a>` : ''}
        ${puede ? '<button class="btn btn-sm btn-success" data-d="aprobado"><i class="bi bi-check2 me-1"></i>Aprobar</button><button class="btn btn-sm btn-outline-danger" data-d="rechazado">Rechazar</button>' : ''}</div></div>`).join('');
    const masivo = view.querySelector('[data-masivo]');
    const sel = () => [...lst.querySelectorAll('[data-sel]:checked')].map((c) => { const [tipo, id] = c.closest('[data-it]').dataset.it.split(':'); return { tipo, id: Number(id) }; });
    view.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { filtro = b.dataset.f; aprobaciones(); });
    view.querySelector('[data-todos]')?.addEventListener('change', (e) => { lst.querySelectorAll('[data-sel]').forEach((c) => { c.checked = e.target.checked; }); masivo.disabled = !sel().length; });
    lst.addEventListener('change', (e) => { if (e.target.matches('[data-sel]')) masivo.disabled = !sel().length; });
    masivo?.addEventListener('click', async () => {
      const s = sel(); if (!s.length) return;
      if (!(await window.App.confirm({ title: `¿Aprobar ${s.length} elemento(s)?`, text: 'Cada decisión queda en el historial del proyecto y en la bitácora.', ok: 'Aprobar', danger: false }))) return;
      try { const r = await api('/api/oficina/decidir-varios', { method: 'POST', body: { items: s, decision: 'aprobado' } }); const mal = r.resultados.filter((x) => !x.ok); toast(`${r.hechos} aprobado(s)${mal.length ? ` · ${mal.length} no: ${mal[0].error}` : ''}`, !mal.length); aprobaciones(); } catch (x) { toast(x.message, false); }
    });
    lst.addEventListener('click', (e) => {
      const card = e.target.closest('[data-it]'); if (!card) return;
      const [tipo, id] = card.dataset.it.split(':'); const x = items.find((y) => y.tipo === tipo && String(y.id) === id);
      if (e.target.closest('[data-ver]')) return ver(x);
      const b = e.target.closest('[data-d]'); if (b) decidir(x, b.dataset.d);
    });
  }
  function ver(x) {
    if (x.tipo === 'proyecto' || x.tipo === 'cierre') return PM.progreso(x.proyecto_id);
    if (x.tipo === 'documento') { location.href = `/staff/documentos.html#d=${x.id}`; return; }
    const tab = { orden: 'ordenes', cambio: 'cambios', entregable: 'entregables' }[x.tipo];
    location.href = `/staff/proyectos.html#p=${x.proyecto_id}&t=${tab}`;
  }
  function decidir(x, decision) {
    const rech = decision === 'rechazado';
    const { el, m } = modal(`<form><div class="modal-header border-0 pb-0"><h2 class="modal-title h5">${rech ? 'Rechazar' : 'Aprobar'}: ${esc(TIPOS[x.tipo][2].toLowerCase())}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div>
      <div class="modal-body"><p class="fw-semibold mb-1">${x.codigo ? `${esc(x.codigo)} · ` : ''}${esc(x.titulo)}</p><p class="small text-body-secondary">${esc(x.detalle || '')}</p>
      ${!rech && x.tipo === 'cambio' && (x.impacto_dias || x.impacto_costo) ? `<label class="form-check mb-2"><input class="form-check-input" type="checkbox" name="aplicar" checked> Sumar el impacto al proyecto (${x.impacto_dias ? `${x.impacto_dias} días a la fecha de fin` : ''}${x.impacto_dias && x.impacto_costo ? ' y ' : ''}${x.impacto_costo ? `${PM.money(x.impacto_costo)} al presupuesto` : ''})</label>` : ''}
      ${!rech && x.tipo === 'cierre' ? '<div class="alert alert-light small py-2">Al aprobar, el proyecto queda <b>cerrado</b>.</div>' : ''}
      <textarea class="form-control" name="nota" rows="3" ${rech ? 'required' : ''} placeholder="${rech ? 'Explica por qué se rechaza (obligatorio)' : 'Nota de la aprobación (opcional)'}"></textarea><div class="small text-danger mt-2" data-err></div></div>
      <div class="modal-footer border-0 pt-0"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancelar</button><button class="btn ${rech ? 'btn-danger' : 'btn-success'}">${rech ? 'Rechazar' : 'Aprobar'}</button></div></form>`);
    el.querySelector('form').onsubmit = async (e) => {
      e.preventDefault(); const f = e.target;
      try { await api('/api/oficina/decidir', { method: 'POST', body: { tipo: x.tipo, id: x.id, decision, nota: f.nota.value, aplicar: !!f.aplicar?.checked } }); m.hide(); toast(rech ? 'Rechazado' : 'Aprobado'); aprobaciones(); }
      catch (y) { el.querySelector('[data-err]').textContent = y.message; }
    };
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
      ${ed ? '<div class="text-end mt-3"><button class="btn btn-primary">Guardar</button></div>' : ''}</form>`;
    if (!ed) return;
    view.querySelector('[data-form]').onsubmit = async (e) => {
      e.preventDefault(); const f = e.target;
      try { await api('/api/oficina/config', { method: 'PUT', body: { tipo: f.tipo.value, alcance: f.alcance.value, responsable: f.responsable.value, mision: f.mision.value, umbral_orden: f.umbral.value.replace(/\D/g, '') } }); toast('PMO guardada'); tipo(); }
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
