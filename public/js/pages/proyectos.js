// Proyectos (como el programa original): solo la lista de proyectos con sus filtros — Borrador · Activos · Pausa · Cancelado · Terminado,
// PM, plataforma y año — y por fila: fecha de creación, año, proyecto, código, plataforma, PM, estado (se cambia ahí) y acciones.
// Al abrir un proyecto (#p=<id>) se ve su ficha con el flujo del original (ficha.js).
DW.ready.then(async (me) => {
  if (!me.pageAllowed) return;
  const { api, esc, toast } = window.App;
  const C = window.App.Crud;
  const view = document.querySelector('[data-view]'), seg = document.querySelector('[data-seg]'), acc = document.querySelector('[data-acciones]');
  const RO = me.business.readOnly;
  const GRUPOS = [['borrador', 'Borrador', 'bi-pencil-square', 'dark'], ['activos', 'Activos', 'bi-play-circle', 'primary'], ['pausa', 'Pausa', 'bi-pause-circle', 'warning'], ['cancelado', 'Cancelado', 'bi-x-circle', 'danger'], ['terminado', 'Terminado', 'bi-check2-circle', 'success']];
  const ACTIVOS = ['ideacion', 'factibilidad', 'desarrollo', 'escalamiento', 'cierre'];
  const TONO = { borrador: 'secondary', ideacion: 'info', factibilidad: 'primary', desarrollo: 'primary', escalamiento: 'primary', cierre: 'primary', pausa: 'warning', cancelado: 'danger', terminado: 'success' };
  const guardado = JSON.parse(sessionStorage.getItem('pm_filtros') || 'null') || { grupos: ['borrador', 'activos'], pm: '', plat: '', anio: '', q: '' };
  const f = { ...guardado };
  let datos = null;

  acc.innerHTML = `<button class="btn btn-outline-secondary btn-sm" data-csv><i class="bi bi-file-earmark-excel me-1"></i>Exportar</button>${RO ? '' : '<button class="btn btn-primary btn-sm" data-nuevo><i class="bi bi-plus-lg me-1"></i>Añadir nuevo proyecto</button>'}`;
  acc.querySelector('[data-csv]').onclick = () => C.download('/api/proyectos/csv', 'portafolio.csv').catch((x) => toast(x.message, false));
  acc.querySelector('[data-nuevo]')?.addEventListener('click', async () => { const id = await PM.formProyecto(null); if (id) abrir(id); });

  const abrir = (id) => { PM.setP(id); route(); };
  async function route() {
    const id = PM.getP();
    if (id) { seg.hidden = true; acc.hidden = true; await PMFicha.asegurar(); return PMFicha.ficha(view, id, { volver: () => { PM.setP(null); route(); } }); }
    seg.hidden = true; acc.hidden = false;
    await cargar();
  }
  addEventListener('hashchange', route);

  async function cargar() {
    const V = await PM.viz();
    view.innerHTML = '<div data-sk></div>'; V?.esqueleto(view.querySelector('[data-sk]'), 3);
    datos = await api('/api/proyectos/listado');
    view.innerHTML = `<div class="dw-card mb-3 pm-filtros">
        <div class="d-flex flex-wrap gap-2 align-items-center justify-content-center">
          <div class="btn-group btn-group-sm flex-wrap" role="group" aria-label="Estado">${GRUPOS.map(([k, l, i, t]) => `<button type="button" class="btn btn-outline-${t}" data-g="${k}"><i class="bi ${i} me-1"></i>${l} <span class="badge rounded-pill text-bg-light ms-1" data-n="${k}"></span></button>`).join('')}</div>
          <div class="input-group input-group-sm" style="max-width:240px"><span class="input-group-text"><i class="bi bi-person me-1"></i>PM</span><select class="form-select" data-f="pm"><option value="">Todos los PMs</option>${datos.filtros.pms.map((p) => `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('')}</select></div>
          <div class="input-group input-group-sm" style="max-width:260px"><span class="input-group-text"><i class="bi bi-diagram-3 me-1"></i>Plataforma</span><select class="form-select" data-f="plat"><option value="">Todas las plataformas</option>${datos.filtros.plataformas.map((p) => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}</select></div>
          <div class="input-group input-group-sm" style="max-width:190px"><span class="input-group-text"><i class="bi bi-calendar me-1"></i>Año</span><select class="form-select" data-f="anio"><option value="">Todos los años</option>${datos.filtros.anios.map((a) => `<option>${a}</option>`).join('')}</select></div>
          <input class="form-control form-control-sm" style="max-width:220px" data-q placeholder="Buscar proyecto o código" aria-label="Buscar">
        </div></div>
      <div data-tabla></div>`;
    for (const [k, v] of Object.entries({ pm: f.pm, plat: f.plat, anio: f.anio })) view.querySelector(`[data-f="${k}"]`).value = v || '';
    view.querySelector('[data-q]').value = f.q || '';
    view.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => {
      f.grupos = f.grupos.includes(b.dataset.g) ? f.grupos.filter((x) => x !== b.dataset.g) : [...f.grupos, b.dataset.g];
      pintar();
    }));
    view.querySelectorAll('[data-f]').forEach((s) => s.addEventListener('change', () => { f[s.dataset.f] = s.value; pintar(); }));
    view.querySelector('[data-q]').addEventListener('input', (e) => { f.q = e.target.value; pintar(); });
    pintar();
  }

  const grupoDe = (e) => (ACTIVOS.includes(e) ? 'activos' : e);
  function pintar() {
    sessionStorage.setItem('pm_filtros', JSON.stringify(f));
    view.querySelectorAll('[data-g]').forEach((b) => { const on = f.grupos.includes(b.dataset.g); b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
    const base = datos.rows.filter((r) => (!f.pm || r.pms.some((p) => p.id === f.pm)) && (!f.plat || String(r.plataforma_id) === f.plat) && (!f.anio || String(r.anio) === f.anio));
    for (const [k] of GRUPOS) view.querySelector(`[data-n="${k}"]`).textContent = base.filter((r) => grupoDe(r.estado_flujo) === k).length;
    const q = (f.q || '').toLowerCase();
    const rows = base.filter((r) => (!f.grupos.length || f.grupos.includes(grupoDe(r.estado_flujo))) && (!q || `${r.nombre} ${r.codigo}`.toLowerCase().includes(q)));
    const host = view.querySelector('[data-tabla]');
    if (!rows.length) { host.innerHTML = `<div class="dw-card text-center text-body-secondary py-4"><i class="bi bi-kanban fs-2 d-block mb-2"></i>${datos.rows.length ? 'Ningún proyecto coincide con los filtros.' : 'Aún no hay proyectos. Usa «Añadir nuevo proyecto».'}</div>`; return; }
    const opciones = (r) => Object.entries(datos.estados).map(([k, l]) => `<option value="${k}" ${k === r.estado_flujo ? 'selected' : ''}>${l}</option>`).join('');
    host.innerHTML = `<div class="dw-card p-0"><div class="table-responsive-md"><table class="table dw-table align-middle mb-0 pm-lista">
      <thead><tr><th>Fecha creación</th><th>Año</th><th>Proyecto</th><th>Código</th><th>Plataforma</th><th>PM</th><th>Estado</th><th class="text-end">Acciones</th></tr></thead>
      <tbody>${rows.map((r) => `<tr data-id="${r.id}">
        <td class="small text-nowrap" data-order="${esc(r.creado || '')}">${esc(r.creado || '—')}</td><td>${r.anio || '—'}</td>
        <td><a href="#p=${r.id}" class="fw-semibold text-decoration-none" data-ir>${esc(r.nombre)}</a></td><td class="small">${esc(r.codigo)}</td>
        <td>${esc(r.plataforma || '—')}</td><td class="small">${r.pms.length ? r.pms.map((p) => esc(p.nombre)).join(', ') : '<span class="text-danger">Sin PM</span>'}</td>
        <td data-order="${esc(datos.estados[r.estado_flujo])}">${r.editable && !RO ? `<div class="input-group input-group-sm flex-nowrap" style="min-width:190px"><select class="form-select form-select-sm" data-estado aria-label="Estado de ${esc(r.codigo)}">${opciones(r)}</select><button class="btn btn-outline-primary" data-guardar title="Guardar estado" aria-label="Guardar estado"><i class="bi bi-save"></i></button></div>`
          : `<span class="badge rounded-pill text-bg-${TONO[r.estado_flujo]}">${esc(datos.estados[r.estado_flujo])}</span>`}</td>
        <td class="text-end text-nowrap">${r.editable && !RO ? '<button class="btn btn-sm btn-outline-info" data-editar title="Ver o editar proyecto" aria-label="Editar"><i class="bi bi-pencil-square"></i></button> ' : ''}<button class="btn btn-sm btn-outline-success" data-progreso title="Ver progreso del proyecto" aria-label="Progreso"><i class="bi bi-bar-chart-line"></i></button> <button class="btn btn-sm btn-outline-secondary" data-ir title="Ir al proyecto" aria-label="Ir al proyecto"><i class="bi bi-box-arrow-up-right"></i></button></td></tr>`).join('')}</tbody></table></div></div>`;
    host.querySelector('tbody').addEventListener('click', async (e) => {
      const tr = e.target.closest('tr[data-id]'); if (!tr) return;
      const id = Number(tr.dataset.id), r = datos.rows.find((x) => x.id === id);
      if (e.target.closest('[data-ir]')) { e.preventDefault(); abrir(id); }
      else if (e.target.closest('[data-progreso]')) PM.progreso(id, { abrir: () => abrir(id) });
      else if (e.target.closest('[data-editar]')) { const f2 = await api(`/api/proyectos/${id}/ficha`); if (await PM.formProyecto(f2.proyecto)) cargar(); }
      else if (e.target.closest('[data-guardar]')) {
        const nuevo = tr.querySelector('[data-estado]').value;
        if (nuevo === r.estado_flujo) return toast('El proyecto ya está en ese estado');
        try { await api(`/api/proyectos/${id}/estado`, { method: 'PUT', body: { estado: nuevo } }); toast(`Estado: ${datos.estados[nuevo]}`); cargar(); }
        catch (x) { toast(x.message, false); tr.querySelector('[data-estado]').value = r.estado_flujo; }
      }
    });
  }

  route();
});
