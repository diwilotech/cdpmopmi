// Equipo: personas con sus iniciales (3 letras, únicas), cargo, área, rol en la PMO y certificaciones; acceso a la app (rol y módulos),
// invitar, enlace nuevo y quitar. Lo de personas que antes estaba en Oficina PMO vive aquí.
DW.ready.then(async (me) => {
  if (!me.pageAllowed) return;
  const { api, esc, toast, confirm, modal } = window.App;
  const C = window.App.Crud;
  const host = document.querySelector('[data-list]');
  const puede = me.canManage && !me.business.readOnly;
  const ROL = { owner: 'Propietario', admin: 'Administrador', staff: 'Personal (PM)' };
  let data = { users: [], catalogo: [] };
  const inv = document.querySelector('[data-invite]');
  if (puede) { inv.hidden = false; inv.onclick = () => invitar(); }

  const cajas = (sel) => data.catalogo.map((m) => `<div class="col-sm-6"><label class="form-check small"><input class="form-check-input" type="checkbox" value="${esc(m.id)}" ${(sel ? sel.includes(m.id) : m.defecto) ? 'checked' : ''}> ${esc(m.nombre)}</label></div>`).join('');
  const marcados = (el) => [...el.querySelectorAll('[data-modbox] input:checked')].map((x) => x.value);
  function mostrarEnlace(url, mail) {
    const { el } = modal(`<div class="modal-header border-0 pb-0"><h2 class="modal-title h5">Enlace de invitación</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div>
      <div class="modal-body"><p class="small text-body-secondary">Envíaselo a ${esc(mail)}. Con él crea su contraseña y entra. Sirve una sola vez.</p><div class="input-group"><input class="form-control" readonly value="${esc(url)}"><button class="btn btn-outline-primary" data-copiar>Copiar</button></div></div>`);
    el.querySelector('[data-copiar]').onclick = () => navigator.clipboard.writeText(url).then(() => toast('Enlace copiado'));
  }
  function invitar() {
    const { el, m } = modal(`<form class="needs-validation" novalidate><div class="modal-header border-0 pb-0"><h2 class="modal-title h5">Invitar a alguien</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div>
      <div class="modal-body d-grid gap-2"><input class="form-control" type="email" name="email" placeholder="Correo" required><input class="form-control" name="name" placeholder="Nombre" maxlength="100">
        <select class="form-select" name="role" aria-label="Rol"><option value="staff">Personal (PM)</option><option value="admin">Administrador</option></select>
        <div data-modbox><div class="form-label small mb-1">Módulos que puede abrir</div><div class="row g-1">${cajas()}</div></div></div>
      <div class="modal-footer border-0 pt-0"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancelar</button><button class="btn btn-primary">Invitar</button></div></form>`);
    const f = el.querySelector('form'), box = el.querySelector('[data-modbox]');
    f.role.onchange = () => { box.hidden = f.role.value !== 'staff'; };
    f.onsubmit = async (e) => {
      e.preventDefault(); f.classList.add('was-validated'); if (!f.checkValidity()) return;
      try { const r = await api('/api/team', { method: 'POST', body: { email: f.email.value, name: f.name.value, role: f.role.value, modulos: marcados(el) } }); m.hide(); await cargar(); mostrarEnlace(r.invite_url, f.email.value); } catch (x) { toast(x.message, false); }
    };
  }
  const DESC = { sponsor: 'Financia el proyecto y responde por sus beneficios; aprueba acta, órdenes y cierre.', comite: 'Prioriza el portafolio y decide los cambios mayores.', director_pmo: 'Lidera la PMO: metodología, gobierno e indicadores.',
    gerente_portafolio: 'Elige y equilibra los proyectos para maximizar el valor estratégico.', gerente_programa: 'Coordina proyectos relacionados y sus beneficios.', pm: 'Logra los objetivos del proyecto: planifica, ejecuta, controla y cierra.',
    coordinador: 'Apoya al PM: seguimiento, actas, agenda y documentos.', analista_pmo: 'Consolida indicadores, informes y tableros; revisa el uso de la metodología.', administrador_pmo: 'Mantiene herramientas, plantillas y el repositorio documental.',
    planificador: 'Construye y actualiza el cronograma y la ruta crítica.', calidad: 'Define criterios de aceptación y revisa los entregables.', duenio_producto: 'En lo ágil, prioriza el trabajo por valor.', scrum_master: 'Facilita el método ágil y quita impedimentos.',
    miembro_equipo: 'Ejecuta tareas y produce los entregables.', interesado: 'Afectado por el proyecto: se le informa y se gestionan sus expectativas.' };
  // Editar: datos de la persona (iniciales, cargo, área, rol PMO, certificaciones) y su acceso (rol y módulos)
  function editar(u) {
    const p = per.get(u.id) || { iniciales: '', rol: 'miembro_equipo', cargo: '', area: '', certificaciones: [] };
    const esDueno = u.role === 'owner';
    const { el, m } = modal(`<form><div class="modal-header border-0 pb-0"><h2 class="modal-title h5">${esc(u.name || u.email)}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div>
      <div class="modal-body"><div class="row g-3">
        <div class="col-md-6"><label class="form-label">Nombre</label><input class="form-control" name="name" value="${esc(u.name || '')}" maxlength="100" required ${esDueno ? 'disabled' : ''}></div>
        <div class="col-md-2"><label class="form-label">Iniciales</label><input class="form-control text-uppercase fw-bold" name="iniciales" value="${esc(p.iniciales || '')}" maxlength="3" minlength="3" pattern="[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]{3}" required></div>
        <div class="col-md-4"><label class="form-label">Correo</label><input class="form-control" value="${esc(u.email)}" disabled></div>
        <div class="col-md-6"><label class="form-label">Cargo</label><input class="form-control" name="cargo" value="${esc(p.cargo || '')}" maxlength="120"></div>
        <div class="col-md-6"><label class="form-label">Área</label><input class="form-control" name="area" value="${esc(p.area || '')}" maxlength="120"></div>
        ${roles ? `<div class="col-md-12"><label class="form-label">Rol en la PMO</label><select class="form-select" name="rol">${Object.entries(roles.roles).map(([k, l]) => `<option value="${k}" ${p.rol === k ? 'selected' : ''}>${esc(l)}${roles.aprobadores.includes(k) ? ' · aprueba' : ''}</option>`).join('')}</select><div class="small text-body-secondary mt-1" data-desc></div></div>
        <div class="col-md-12"><label class="form-label">Certificaciones</label><div class="d-flex flex-wrap gap-2">${roles.certificaciones.map((c) => `<label class="form-check form-check-inline small me-0"><input class="form-check-input" type="checkbox" name="cert" value="${esc(c)}" ${p.certificaciones.includes(c) ? 'checked' : ''}> ${esc(c)}</label>`).join('')}</div></div>` : ''}
        <div class="col-md-12"><hr class="my-1"><label class="form-label">Acceso a la app</label>${esDueno ? '<div class="small text-body-secondary">Propietario: tiene acceso a todo.</div>' : `<select class="form-select" name="role"><option value="staff" ${u.role === 'staff' ? 'selected' : ''}>Personal (PM)</option><option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Administrador</option></select>
          <div data-modbox class="mt-2" ${u.role === 'staff' ? '' : 'hidden'}><div class="form-label small mb-1">Módulos que puede abrir</div><div class="row g-1">${cajas(u.modulos)}</div></div>`}</div>
      </div><div class="small text-danger mt-2" data-err></div></div>
      <div class="modal-footer border-0 pt-0 justify-content-between"><span>${esDueno ? '' : '<button type="button" class="btn btn-sm btn-outline-danger" data-quitar><i class="bi bi-person-x me-1"></i>Quitar</button> <button type="button" class="btn btn-sm btn-outline-secondary" data-enlace><i class="bi bi-link-45deg me-1"></i>Enlace nuevo</button>'}</span>
        <span><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancelar</button> <button class="btn btn-primary">Guardar</button></span></div></form>`, { size: 'modal-lg' });
    const f = el.querySelector('form');
    if (f.rol) { const d = () => { el.querySelector('[data-desc]').textContent = DESC[f.rol.value] || ''; }; d(); f.rol.onchange = d; }
    if (f.role) f.role.onchange = () => { el.querySelector('[data-modbox]').hidden = f.role.value !== 'staff'; };
    el.querySelector('[data-enlace]')?.addEventListener('click', async () => { try { const r = await api(`/api/team/${u.id}/invite`, { method: 'POST' }); m.hide(); mostrarEnlace(r.invite_url, u.email); } catch (x) { toast(x.message, false); } });
    el.querySelector('[data-quitar]')?.addEventListener('click', async () => {
      if (!(await confirm({ title: `¿Quitar a ${u.name || u.email}?`, text: 'Pierde el acceso a este negocio y deja de ser PM de sus proyectos. Lo que hizo se conserva.', ok: 'Quitar' }))) return;
      try { await api(`/api/team/${u.id}`, { method: 'DELETE' }); m.hide(); toast('Quitado del equipo'); cargar(); } catch (x) { toast(x.message, false); }
    });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const err = el.querySelector('[data-err]'); err.textContent = '';
      if (!/^[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]{3}$/.test(f.iniciales.value.trim())) { err.textContent = 'Las iniciales son 3 letras.'; return; }
      try {
        if (!esDueno) await api(`/api/team/${u.id}`, { method: 'PATCH', body: { name: f.name.value, role: f.role.value, ...(f.role.value === 'staff' ? { modulos: marcados(el) } : {}) } });
        if (roles) await api(`/api/oficina/personas/${encodeURIComponent(u.id)}`, { method: 'PUT', body: { rol: f.rol.value, cargo: f.cargo.value, area: f.area.value, iniciales: f.iniciales.value, certificaciones: [...f.querySelectorAll('[name=cert]:checked')].map((c) => c.value) } });
        m.hide(); toast('Guardado'); cargar();
      } catch (x) { err.textContent = x.message; }
    };
  }
  let per = new Map(), roles = null;
  async function cargar() {
    const [t, o] = await Promise.all([api('/api/team'), api('/api/oficina/personas').catch(() => null)]);
    data = t; roles = o; per = new Map((o?.personas || []).map((p) => [p.id, p]));
    host.innerHTML = '<div class="dw-card p-0 p-md-2" data-t></div>';
    host.querySelector('[data-t]').innerHTML = `<div class="table-responsive-md"><table class="table dw-table align-middle mb-0 ${puede ? 'dw-clickable' : ''}"><thead><tr><th>Iniciales</th><th>Persona</th><th>Cargo · Área</th>${roles ? '<th>Rol en la PMO</th>' : ''}<th>Acceso</th><th>Estado</th></tr></thead><tbody>
      ${data.users.map((u) => { const p = per.get(u.id) || {}; return `<tr data-id="${esc(u.id)}">
        <td data-label="Iniciales"><span class="badge rounded-pill text-bg-primary fs-6" style="min-width:52px;letter-spacing:.05em" title="${p.iniciales_definidas ? 'Iniciales definidas' : 'Sugeridas: tócalo para confirmarlas'}">${esc(p.iniciales || '—')}</span>${p.iniciales && !p.iniciales_definidas ? '<div class="small text-body-secondary">sugeridas</div>' : ''}</td>
        <td class="dw-td-main" data-label="Persona">${esc(u.name || u.email)}<div class="small text-body-secondary fw-normal">${esc(u.email)}</div></td>
        <td data-label="Cargo · Área" class="small">${esc([p.cargo, p.area].filter(Boolean).join(' · ') || '—')}${p.certificaciones?.length ? `<div>${p.certificaciones.map((c) => `<span class="badge text-bg-light border me-1">${esc(c)}</span>`).join('')}</div>` : ''}</td>
        ${roles ? `<td data-label="Rol en la PMO" class="small">${p.aprobador ? '<i class="bi bi-patch-check-fill text-success me-1" title="Aprueba en la Central de aprobaciones"></i>' : ''}${esc(roles.roles[p.rol] || p.rol || '—')}</td>` : ''}
        <td data-label="Acceso">${ROL[u.role] || esc(u.role)}</td><td data-label="Estado">${u.status === 'active' ? C.chip('ok', 'Activo') : C.chip('soon', 'Invitado')}</td></tr>`; }).join('')}</tbody></table></div>`;
    host.querySelector('tbody').onclick = (e) => { const tr = e.target.closest('tr[data-id]'); const u = data.users.find((x) => x.id === tr?.dataset.id); if (u && puede) editar(u); };
  }
  cargar();
});
