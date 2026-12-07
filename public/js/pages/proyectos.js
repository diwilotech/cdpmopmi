// Proyectos: tablero del portafolio, lista con semáforo, kanban por estado y la ficha 360 (#p=<id>).
DW.ready.then(async (me) => {
  if (!me.pageAllowed) return;
  const { api, esc, toast } = window.App;
  const C = window.App.Crud;
  const view = document.querySelector('[data-view]'), seg = document.querySelector('[data-seg]'), acc = document.querySelector('[data-acciones]');
  const V = await PM.viz();
  const RO = me.business.readOnly;
  let modo = 'tablero';

  acc.innerHTML = `<button class="btn btn-outline-secondary btn-sm" data-csv><i class="bi bi-filetype-csv me-1"></i>CSV</button>${RO ? '' : '<button class="btn btn-primary btn-sm" data-nuevo><i class="bi bi-plus-lg me-1"></i>Nuevo proyecto</button>'}`;
  if (!RO && ['owner', 'admin'].includes(me.role)) acc.insertAdjacentHTML('afterbegin', '<button class="btn btn-outline-primary btn-sm" data-ejemplo title="Crea un proyecto PMI completo de ejemplo: cronograma, costos, riesgos, órdenes y documentos diligenciados"><i class="bi bi-stars me-1"></i>Proyecto de ejemplo</button>');
  acc.querySelector('[data-ejemplo]')?.addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true; b.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Creando…';
    try { const r = await api('/api/pmo/ejemplo', { method: 'POST' }); toast(r.existia ? 'El proyecto de ejemplo ya existe' : 'Proyecto de ejemplo creado'); abrir(r.id); }
    catch (x) { toast(x.message, false); } finally { b.disabled = false; b.innerHTML = '<i class="bi bi-stars me-1"></i>Proyecto de ejemplo'; }
  });
  acc.querySelector('[data-csv]').onclick = () => C.download('/api/proyectos/csv', 'portafolio.csv').catch((x) => toast(x.message, false));
  acc.querySelector('[data-nuevo]')?.addEventListener('click', async () => { const id = await PM.formProyecto(null); if (id) abrir(id); });

  const abrir = (id) => { PM.setP(id); route(); };
  // Demo por pasos cortos (cada petición del plan gratuito tiene un tope de consultas)
  async function cargarDemo(btn, prog) {
    btn.disabled = true;
    const paso = (t) => { prog.textContent = t; };
    try {
      paso('Preparando objetivos, portafolio y biblioteca PMI…');
      const { ctx, total } = await api('/api/pmo/demo', { method: 'POST', body: { paso: 'base' } });
      for (let n = 0; n < total; n++) { paso(`Creando proyecto ${n + 1} de ${total}…`); await api('/api/pmo/demo', { method: 'POST', body: { paso: 'proyecto', n, ctx } }); }
      paso('Creando el proyecto de ejemplo PMI con sus documentos…'); await api('/api/pmo/ejemplo', { method: 'POST' });
      paso('Aplicando la documentación PMI a los proyectos…'); await api('/api/documentos/aplicar-todos', { method: 'POST' });
      paso('Registrando cambios, auditorías, cierre y órdenes…'); await api('/api/pmo/demo', { method: 'POST', body: { paso: 'cierre' } });
      toast('Demo cargada'); pintar();
    } catch (x) { toast(x.message, false); paso('Se detuvo: puedes volver a intentarlo, continúa donde quedó.'); btn.disabled = false; }
  }
  async function route() {
    const id = PM.getP();
    if (id) { seg.hidden = true; acc.hidden = true; return PM.ficha(view, id, { volver: () => { PM.setP(null); route(); } }); }
    acc.hidden = false;
    C.seg(seg, [['tablero', 'Tablero'], ['lista', 'Portafolio'], ['kanban', 'Por estado']], (k) => { modo = k; pintar(); }, modo);
    pintar();
  }
  addEventListener('hashchange', route);

  async function pintar() {
    view.innerHTML = '<div data-sk></div>'; V?.esqueleto(view.querySelector('[data-sk]'), 3);
    const t = await api('/api/proyectos/tablero');
    if (!t.kpis.total) {
      view.innerHTML = '<div data-v></div>';
      V?.vacio(view.querySelector('[data-v]'), { icono: 'bi-kanban', titulo: 'Aún no hay proyectos', texto: 'Crea el primero: la metodología de la PMO se copia sola como entregables y quedas como su PM.', accion: RO ? undefined : { texto: 'Nuevo proyecto', hacer: async () => { const id = await PM.formProyecto(null); if (id) abrir(id); } } });
      if (!RO && ['owner', 'admin'].includes(me.role)) {
        view.insertAdjacentHTML('beforeend', `<div class="dw-card mt-3 d-flex flex-wrap align-items-center gap-3"><i class="bi bi-stars fs-3 text-primary"></i><div class="flex-grow-1"><div class="fw-semibold">¿Quieres verla funcionando?</div><div class="small text-body-secondary">Carga una PMO de demostración: objetivos, portafolio, 7 proyectos en distintos estados, órdenes, aprobaciones pendientes y la documentación PMI diligenciada. Puedes borrarla después.</div><div class="small mt-1" data-prog></div></div><button class="btn btn-primary" data-demo><i class="bi bi-magic me-1"></i>Cargar demo de la PMO</button></div>`);
        view.querySelector('[data-demo]').onclick = (e) => cargarDemo(e.currentTarget, view.querySelector('[data-prog]'));
      }
      return;
    }
    if (modo === 'tablero') return tablero(t);
    if (modo === 'kanban') return kanban(t);
    return listaP();
  }

  function tablero(t) {
    const k = t.kpis;
    view.innerHTML = `${t.sugerencias.length ? `<div class="mb-3">${PM.sugerenciasHtml(t.sugerencias)}</div>` : ''}<div data-k></div>
      <div class="dv-g"><div class="dv-p"><h3>Salud de los proyectos activos</h3><div class="sub">Tiempo, costo y metodología ponderados</div><div data-sem></div></div>
        <div class="dv-p"><h3>Proyectos por estado</h3><div class="sub">Embudo del portafolio</div><div data-est></div></div></div>
      <div class="dv-g"><div class="dv-p"><h3>Curva S del portafolio</h3><div class="sub">Presupuesto vs. ejecutado acumulado</div><div data-curva></div></div>
        <div class="dv-p"><h3>Lo que necesita atención</h3><div class="sub">${t.alertas.length} alerta(s)</div><div data-al></div></div></div>
      <div class="dv-g"><div class="dv-p"><h3>Presupuesto por plataforma</h3><div class="sub">Proyectos activos</div><div data-plat></div></div>
        <div class="dv-p"><h3>Peor salud primero</h3><div class="sub">Toca uno para ver su progreso</div><div data-rk></div></div></div>`;
    V.kpis(view.querySelector('[data-k]'), [
      { titulo: 'Proyectos activos', valor: String(k.activos), detalle: `${k.propuestas} propuestas · ${k.cerrados} cerrados`, icono: 'bi-kanban' },
      { titulo: 'Presupuesto activo', valor: PM.money(k.presupuesto), detalle: `Ejecutado ${PM.money(k.ejecutado)}`, icono: 'bi-cash-stack', tono: k.ejecutado > k.presupuesto ? 'mal' : undefined },
      { titulo: 'Avance del portafolio', valor: PM.pct(k.avance), detalle: `SPI ${PM.ratio(k.spi)} · CPI ${PM.ratio(k.cpi)}`, icono: 'bi-bar-chart-steps', tono: k.spi != null && k.spi < 0.9 ? 'aviso' : 'ok' },
      { titulo: 'Alertas', valor: String(k.alertas), detalle: `${k.semaforo.rojo} en rojo · ${k.semaforo.amarillo} en amarillo`, icono: 'bi-bell', tono: k.semaforo.rojo ? 'mal' : k.alertas ? 'aviso' : 'ok' }]);
    V.dona(view.querySelector('[data-sem]'), [{ nombre: 'En regla (≥90%)', valor: k.semaforo.verde, color: '#16a34a' }, { nombre: 'Atención (70–89%)', valor: k.semaforo.amarillo, color: '#d97706' }, { nombre: 'En riesgo (<70%)', valor: k.semaforo.rojo, color: '#dc2626' }], { centro: 'Activos', fmt: String });
    V.embudo(view.querySelector('[data-est]'), t.por_estado.filter((e) => e.n).map((e) => ({ nombre: PM.ESTADOS[e.estado][0], valor: e.n })), { fmt: String });
    if (t.curva.length) V.linea(view.querySelector('[data-curva]'), { etiquetas: t.curva.map((c) => C.monthName(c.mes)), series: [{ nombre: 'Presupuesto', datos: t.curva.map((c) => c.plan) }, { nombre: 'Ejecutado', datos: t.curva.map((c) => c.real), color: '#F472B6' }], fmt: PM.money });
    else V.vacio(view.querySelector('[data-curva]'), { icono: 'bi-graph-up', titulo: 'Sin costos por mes', texto: 'En Planificación → Costos reparte el presupuesto por mes.' });
    view.querySelector('[data-al]').innerHTML = PM.alertasHtml(t.alertas.slice(0, 8));
    if (t.por_plataforma.length) V.ranking(view.querySelector('[data-plat]'), t.por_plataforma.map((x) => ({ nombre: x.nombre, valor: x.valor })), { fmt: PM.money });
    else view.querySelector('[data-plat]').innerHTML = '<p class="small text-body-secondary">Sin proyectos activos.</p>';
    const act = t.proyectos.filter((p) => p.salud != null).sort((a, b) => a.salud - b.salud).slice(0, 8);
    const rk = view.querySelector('[data-rk]');
    rk.innerHTML = act.length ? act.map((p) => `<button class="pm-al w-100 text-start bg-transparent" data-p="${p.id}">${PM.semaforo(p)}<span><b>${esc(p.codigo)}</b> ${esc(p.nombre)}<span class="small text-body-secondary d-block">Avance ${PM.pct(p.avance_real)} (plan ${PM.pct(p.avance_plan)}) · ejecutado ${PM.money(p.ac)} de ${PM.money(p.bac)}</span></span></button>`).join('') : '<p class="small text-body-secondary">Sin proyectos activos.</p>';
    rk.onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) PM.progreso(Number(b.dataset.p), { abrir }); };
  }

  function kanban(t) {
    view.innerHTML = '<p class="small text-body-secondary">Arrastra un proyecto para cambiar su estado. Aprobar o cancelar es del propietario o un administrador.</p><div data-k></div>';
    V.kanban(view.querySelector('[data-k]'), {
      columnas: Object.entries(PM.ESTADOS).map(([e, [l]]) => ({ id: e, titulo: l, items: t.proyectos.filter((p) => p.estado === e).map((p) => ({ id: String(p.id), titulo: `${p.codigo} · ${p.nombre}`, detalle: `${p.pms.join(', ') || 'Sin PM'}${p.fecha_fin ? ` · fin ${C.day(p.fecha_fin)}` : ''}`, valor: p.bac, etiqueta: p.salud != null ? `Salud ${p.salud}%` : undefined })) })),
      fmt: PM.money,
      mover: RO ? undefined : async (id, desde, hasta) => { try { await api(`/api/proyectos/proyectos/${id}`, { method: 'PATCH', body: { estado: hasta } }); toast('Estado actualizado'); } catch (x) { toast(x.message, false); } pintar(); },
      abrir: (id) => PM.progreso(Number(id), { abrir }) });
  }

  async function listaP() {
    view.innerHTML = '<div data-t></div>';
    const tb = C.table({ el: view.querySelector('[data-t]'), base: '/api/proyectos', entity: 'proyectos', title: 'proyecto', readOnly: true, emptyIcon: 'bi-kanban', empty: 'Sin proyectos.',
      filters: [{ k: 'estado', options: [['', 'Todos los estados'], ...PM.opts(PM.ESTADOS)] }, { k: 'fase', options: [['', 'Todas las fases'], ...PM.opts(PM.FASES)] }],
      columns: [{ label: 'Proyecto', main: true, html: (r) => `<b>${esc(r.codigo)}</b> ${esc(r.nombre)}<div class="small text-body-secondary fw-normal">${esc(r.pms.map((x) => x.nombre).join(', ') || 'Sin PM')}</div>` },
        { label: 'Estado', html: (r) => `${PM.estado(r.estado)}<div class="small text-body-secondary">${esc(PM.FASES[r.fase])}</div>` }, { label: 'Salud', html: (r) => PM.semaforo(r.ind) },
        { label: 'Avance', html: (r) => C.meter(r.ind?.avance_real || 0, 100) }, { label: 'Ejecutado', html: (r) => `<span class="small">${PM.money(r.ind?.ac)} / ${PM.money(r.ind?.bac)}</span>` },
        { label: 'Fin', html: (r) => C.day(r.fecha_fin) }, { label: 'Prioridad', html: (r) => (r.prioridad != null ? String(r.prioridad).replace('.', ',') : '—') }],
      rowActions: () => '<button class="btn btn-sm btn-outline-secondary" data-act="progreso" title="Progreso del proyecto" aria-label="Progreso del proyecto"><i class="bi bi-eye"></i></button>',
      onAction: (a, r) => { if (a === 'progreso') PM.progreso(r.id, { abrir }); },
      onOpen: (r) => abrir(r.id) });
    await tb.load();
  }

  route();
});
