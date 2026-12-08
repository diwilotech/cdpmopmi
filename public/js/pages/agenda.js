// Agenda de la PMO: calendario de la semana (calendario común de Diwilo) con reuniones, presentaciones ante la PMO, plazos,
// hitos del cronograma y fin de los proyectos; debajo, lo próximo. Las reuniones de un proyecto se abren en su etapa (ficha).
DW.ready.then(async (me) => {
  if (!me.pageAllowed) return;
  const { api, esc, toast } = window.App;
  const view = document.querySelector('[data-view]'), acc = document.querySelector('[data-acciones]');
  const RO = me.business.readOnly;
  const hoyISO = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);   // hora de Colombia
  const masDias = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  let proyectos = null, reuniones = new Map();
  const listaProyectos = async () => proyectos || (proyectos = ((await api('/api/proyectos/listado')).rows || []).filter((p) => !['cancelado', 'cerrado'].includes(p.estado)));
  const fichaDe = (pid, etapa) => `/staff/proyectos.html#p=${pid}${etapa ? `&t=${etapa}` : ''}`;
  const ir = (url) => { window.location.href = url; };

  if (!RO) {
    acc.innerHTML = '<button class="btn btn-primary btn-sm" data-nueva><i class="bi bi-calendar-plus me-1"></i>Nueva reunión, presentación o plazo</button>';
    acc.querySelector('[data-nueva]').addEventListener('click', async () => { if (await PM.formReunion(null, { proyectos: await listaProyectos() })) pintar(); });
  }

  view.innerHTML = `<div class="d-flex flex-wrap gap-2 mb-3 small">${Object.entries(PM.T_REU).map(([, [l, ic, col]]) => `<span class="badge rounded-pill text-bg-light border"><i class="bi ${ic} me-1" style="color:${col}"></i>${esc(l)}</span>`).join('')}</div>
    <div data-cal></div>
    <div class="pmf-card mt-4" style="--pmf-c:#8b5cf6"><div class="hd"><h4><i class="bi bi-list-check me-1"></i>Próximos 60 días</h4></div><div class="bd" data-prox><span class="text-body-secondary small">Cargando…</span></div></div>`;

  const evento = (e) => { const [, ic, col] = PM.T_REU[e.tipo] || PM.T_REU.reunion;
    return { fecha: e.fecha, ini: e.ini || null, fin: e.fin || null, titulo: e.titulo, detalle: e.detalle, color: col, icono: ic, destacado: e.tipo === 'presentacion' || e.tipo === 'plazo',
      ruta: e.tipo === 'hito' || e.tipo === 'fin' || e.proyecto_id ? `p:${e.proyecto_id}:${e.etapa || ''}` : `r:${e.id}` }; };
  const abrir = async (ruta) => {
    const [t, a, b] = ruta.split(':');
    if (t === 'p') return ir(fichaDe(a, b));
    const x = reuniones.get(Number(a)); if (!x) return;
    if (!RO && await PM.formReunion(x, { proyectos: await listaProyectos() })) pintar();
  };

  async function pintar() {
    const rs = (await api('/api/agenda/reuniones?limit=1000').catch(() => ({ rows: [] }))).rows;
    reuniones = new Map(rs.map((x) => [x.id, x]));
    DwCalendario.semana(view.querySelector('[data-cal]'), { hoy: hoyISO(), abrir, vacio: 'No hay reuniones, presentaciones ni plazos esta semana.',
      cargar: async (desde, hasta) => (await api(`/api/agenda/eventos?desde=${desde}&hasta=${hasta}`)).eventos.filter((e) => e.estado !== 'cancelada').map(evento) });
    const hoy = hoyISO(), fin = masDias(hoy, 60);
    const ev = (await api(`/api/agenda/eventos?desde=${hoy}&hasta=${fin}`)).eventos.filter((e) => e.estado !== 'cancelada' && e.estado !== 'realizada')
      .sort((a, b) => `${a.fecha}${a.ini || ''}`.localeCompare(`${b.fecha}${b.ini || ''}`));
    const box = view.querySelector('[data-prox]');
    box.innerHTML = ev.length ? ev.map((e) => {
      const x = reuniones.get(e.id);
      if (x && ['reunion', 'presentacion', 'plazo'].includes(e.tipo)) return PM.reunionHtml(x, { editable: !RO && !x.proyecto_id, conProyecto: true }).replace('<div class="d-flex flex-wrap gap-1">', `<div class="d-flex flex-wrap gap-1">${x.proyecto_id ? `<a class="btn btn-sm btn-outline-secondary" href="${fichaDe(x.proyecto_id, x.etapa)}"><i class="bi bi-box-arrow-up-right me-1"></i>Ver en la etapa</a>` : ''}`);
      const [l, ic, col] = PM.T_REU[e.tipo];
      return `<div class="d-flex flex-wrap align-items-start gap-2 py-2 border-bottom"><span class="d-inline-grid rounded-3 flex-shrink-0" style="width:36px;height:36px;place-items:center;background:${col}1f;color:${col}"><i class="bi ${ic}"></i></span>
        <div class="flex-grow-1"><div class="fw-semibold">${esc(e.titulo)}</div><div class="small text-body-secondary">${esc(l)} · ${esc(PM.fechaCorta(e.fecha))} · ${esc(e.detalle || '')}</div></div>
        <a class="btn btn-sm btn-outline-secondary" href="${fichaDe(e.proyecto_id, e.tipo === 'hito' ? 'planeacion' : '')}"><i class="bi bi-box-arrow-up-right me-1"></i>Abrir</a></div>`;
    }).join('') : '<p class="small text-body-secondary mb-0">Nada en los próximos 60 días. Programa las reuniones de cada etapa desde la ficha del proyecto o con «Nueva reunión».</p>';
  }

  view.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-ra]'); if (!a) return;
    const x = reuniones.get(Number(a.closest('[data-reu]')?.dataset.reu)); if (!x) return;
    if (a.dataset.ra === 'editar') { if (await PM.formReunion(x, { proyectos: await listaProyectos() })) pintar(); }
    else if (a.dataset.ra === 'borrar' && window.confirm('¿Borrar esta reunión?')) { try { await api(`/api/agenda/reuniones/${x.id}`, { method: 'DELETE' }); toast('Reunión borrada'); pintar(); } catch (er) { toast(er.message, false); } }
    else if (a.dataset.ra === 'acta') ir(fichaDe(x.proyecto_id, x.etapa));
  });
  pintar().catch((x) => { view.innerHTML = `<div class="dw-card text-danger">${esc(x.message)}</div>`; });
});
