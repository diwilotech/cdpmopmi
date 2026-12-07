// Equipo: personas con acceso a la app (rol, módulos que abre el personal, de qué proyectos es PM), invitar, enlace nuevo y quitar.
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
  function editar(u) {
    const { el, m } = modal(`<form><div class="modal-header border-0 pb-0"><h2 class="modal-title h5">${esc(u.name || u.email)}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div>
      <div class="modal-body d-grid gap-2"><label class="small">Nombre<input class="form-control" name="name" value="${esc(u.name || '')}" maxlength="100" required></label>
        <label class="small">Rol<select class="form-select" name="role"><option value="staff" ${u.role === 'staff' ? 'selected' : ''}>Personal (PM)</option><option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Administrador</option></select></label>
        <div data-modbox ${u.role === 'staff' ? '' : 'hidden'}><div class="form-label small mb-1">Módulos que puede abrir</div><div class="row g-1">${cajas(u.modulos)}</div></div>
        <div class="small text-body-secondary">PM de: ${u.pm_de.length ? esc(u.pm_de.join(', ')) : 'ningún proyecto activo'}</div></div>
      <div class="modal-footer border-0 pt-0 justify-content-between"><span><button type="button" class="btn btn-sm btn-outline-danger" data-quitar><i class="bi bi-person-x me-1"></i>Quitar</button> <button type="button" class="btn btn-sm btn-outline-secondary" data-enlace><i class="bi bi-link-45deg me-1"></i>Enlace nuevo</button></span>
        <span><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancelar</button> <button class="btn btn-primary">Guardar</button></span></div></form>`);
    const f = el.querySelector('form');
    f.role.onchange = () => { el.querySelector('[data-modbox]').hidden = f.role.value !== 'staff'; };
    el.querySelector('[data-enlace]').onclick = async () => { try { const r = await api(`/api/team/${u.id}/invite`, { method: 'POST' }); m.hide(); mostrarEnlace(r.invite_url, u.email); } catch (x) { toast(x.message, false); } };
    el.querySelector('[data-quitar]').onclick = async () => {
      if (!(await confirm({ title: `¿Quitar a ${u.name || u.email}?`, text: 'Pierde el acceso a este negocio y deja de ser PM de sus proyectos. Lo que hizo se conserva.', ok: 'Quitar' }))) return;
      try { await api(`/api/team/${u.id}`, { method: 'DELETE' }); m.hide(); toast('Quitado del equipo'); cargar(); } catch (x) { toast(x.message, false); }
    };
    f.onsubmit = async (e) => {
      e.preventDefault();
      try { await api(`/api/team/${u.id}`, { method: 'PATCH', body: { name: f.name.value, role: f.role.value, ...(f.role.value === 'staff' ? { modulos: marcados(el) } : {}) } }); m.hide(); toast('Guardado'); cargar(); } catch (x) { toast(x.message, false); }
    };
  }
  async function cargar() {
    data = await api('/api/team');
    const V = await PM.viz();
    host.innerHTML = '<div data-k></div><div class="dw-card p-0 p-md-2" data-t></div>';
    V?.kpis(host.querySelector('[data-k]'), [{ titulo: 'Personas', valor: String(data.users.length), detalle: `${data.users.filter((u) => u.status === 'invited').length} con invitación pendiente`, icono: 'bi-people' },
      { titulo: 'PM con proyectos', valor: String(data.users.filter((u) => u.pm_de.length).length), icono: 'bi-person-workspace' },
      { titulo: 'Administradores', valor: String(data.users.filter((u) => u.role !== 'staff').length), icono: 'bi-shield-check' }]);
    host.querySelector('[data-t]').innerHTML = `<div class="table-responsive-md"><table class="table dw-table align-middle mb-0 ${puede ? 'dw-clickable' : ''}"><thead><tr><th>Persona</th><th>Rol</th><th>PM de</th><th>Estado</th></tr></thead><tbody>
      ${data.users.map((u) => `<tr data-id="${esc(u.id)}"><td class="dw-td-main" data-label="Persona">${esc(u.name || u.email)}<div class="small text-body-secondary fw-normal">${esc(u.email)}</div></td><td data-label="Rol">${ROL[u.role] || esc(u.role)}</td>
        <td data-label="PM de"><span class="small">${u.pm_de.length ? esc(u.pm_de.join(', ')) : '—'}</span></td><td data-label="Estado">${u.status === 'active' ? C.chip('ok', 'Activo') : C.chip('soon', 'Invitado')}</td></tr>`).join('')}</tbody></table></div>`;
    host.querySelector('tbody').onclick = (e) => { const tr = e.target.closest('tr[data-id]'); const u = data.users.find((x) => x.id === tr?.dataset.id); if (u && puede && u.role !== 'owner') editar(u); };
  }
  cargar();
});
