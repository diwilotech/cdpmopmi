// 3. Ejecución: tareas en kanban, equipo, entregables (con documentos) y calidad.
DW.ready.then(async (me) => {
  if (!me.pageAllowed) return;
  const { api, esc, toast } = window.App;
  const C = window.App.Crud;
  const view = document.querySelector('[data-view]'), seg = document.querySelector('[data-seg]');
  const V = await PM.viz();
  let modo = 'tareas';
  view.innerHTML = '<div data-sel></div><div data-cuerpo></div>';
  const cuerpo = view.querySelector('[data-cuerpo]');
  let pid = await PM.selector(view.querySelector('[data-sel]'), { todos: true, onChange: (id) => { pid = id; pintar(); } });
  C.seg(seg, [['tareas', 'Tareas'], ['equipo', 'Equipo'], ['entregables', 'Entregables'], ['calidad', 'Calidad']], (k) => { modo = k; pintar(); }, modo);

  async function pintar() {
    cuerpo.innerHTML = '<div data-sk></div>'; V?.esqueleto(cuerpo.querySelector('[data-sk]'), 3);
    const L = await PM.lista();
    const P = pid ? L.proyectos.find((p) => p.id === pid) : null;
    const opt = { proyectoId: pid, editable: !!P?.editable && !me.business.readOnly, onChanged: pintar };
    const q = pid ? `?proyecto=${pid}` : '';
    const t = await api(`/api/ejecucion/tablero${q}`);
    if (modo === 'tareas') {
      const tareas = (await api(`/api/ejecucion/tareas${pid ? `?f_proyecto_id=${pid}` : ''}`)).rows.filter((x) => pid || !['cerrado', 'cancelado'].includes(L.proyectos.find((p) => p.id === x.proyecto_id)?.estado));
      cuerpo.innerHTML = `<div class="dv-g"><div class="dv-p"><h3>Vencidas</h3><div class="sub">Tareas con fecha pasada sin terminar</div><div data-v></div></div><div class="dv-p"><h3>Próximas</h3><div class="sub">Lo que viene</div><div data-p></div></div></div>
        <p class="small text-body-secondary">Arrastra una tarea para cambiar su estado.</p><div data-k></div>`;
      const fila = (x) => `<div class="d-flex small mb-1 gap-2"><span class="badge text-bg-light">${esc(x.codigo)}</span><span class="flex-grow-1">${x.hito ? '◆ ' : ''}${esc(x.nombre)}${x.responsable ? ` · ${esc(x.responsable)}` : ''}</span><b>${C.day(x.fin)}</b></div>`;
      cuerpo.querySelector('[data-v]').innerHTML = t.vencidas.map(fila).join('') || '<p class="small text-body-secondary mb-0"><i class="bi bi-check2-circle text-success"></i> Nada vencido.</p>';
      cuerpo.querySelector('[data-p]').innerHTML = t.proximas.map(fila).join('') || '<p class="small text-body-secondary mb-0">Sin tareas próximas.</p>';
      const cod = (id) => L.proyectos.find((p) => p.id === id)?.codigo || '';
      const puede = (x) => !me.business.readOnly && !!L.proyectos.find((p) => p.id === x)?.editable;
      if (!tareas.length) return V.vacio(cuerpo.querySelector('[data-k]'), { icono: 'bi-list-check', titulo: 'Sin tareas', texto: 'Las tareas se crean en Planificación → Tiempo o en la ficha del proyecto.' });
      V.kanban(cuerpo.querySelector('[data-k]'), {
        columnas: Object.entries(PM.T_TAREA).map(([e, [l]]) => ({ id: e, titulo: l, items: tareas.filter((x) => x.estado === e).map((x) => ({ id: String(x.id), titulo: x.nombre, detalle: `${pid ? '' : `${cod(x.proyecto_id)} · `}${x.responsable || 'Sin responsable'}${x.fin ? ` · ${C.day(x.fin)}` : ''}`, etiqueta: `${x.estado === 'hecha' ? 100 : x.avance}%` })) })),
        mover: async (id, desde, hasta) => {
          const x = tareas.find((y) => String(y.id) === id);
          if (!puede(x.proyecto_id)) { toast('Solo los PM del proyecto pueden mover sus tareas', false); return pintar(); }
          try { await api(`/api/ejecucion/tareas/${id}`, { method: 'PATCH', body: { estado: hasta } }); toast('Tarea movida'); } catch (err) { toast(err.message, false); } pintar();
        },
        abrir: (id) => { const x = tareas.find((y) => String(y.id) === id); if (x) location.href = `/staff/proyectos.html#p=${x.proyecto_id}&t=cronograma`; } });
    } else if (modo === 'equipo') await PM.tabla(cuerpo, 'recursos', opt);
    else {
      const ents = t.entregables;
      const suma = (f) => ents.filter(f).reduce((s, x) => s + x.n, 0);
      const vivos = suma((x) => x.estado !== 'no_aplica');
      cuerpo.innerHTML = `<div data-k></div><div class="dv-g"><div class="dv-p"><h3>${modo === 'calidad' ? 'Resultado de calidad' : 'Entregables por fase'}</h3><div class="sub">${modo === 'calidad' ? 'Revisión contra criterios de aceptación' : 'Aprobados vs. total de la metodología'}</div><div data-g></div></div></div><div data-t></div>`;
      V.kpis(cuerpo.querySelector('[data-k]'), [{ titulo: 'Entregables', valor: String(vivos), detalle: `${suma((x) => x.estado === 'aprobado')} aprobados`, icono: 'bi-file-earmark-check' },
        { titulo: 'En revisión', valor: String(suma((x) => x.estado === 'en_revision')), icono: 'bi-hourglass-split', tono: 'aviso' },
        { titulo: 'Cumplen calidad', valor: String(suma((x) => x.calidad === 'cumple')), detalle: `${suma((x) => x.calidad === 'no_cumple')} no cumplen`, icono: 'bi-patch-check', tono: suma((x) => x.calidad === 'no_cumple') ? 'mal' : 'ok' }]);
      if (modo === 'calidad') V.dona(cuerpo.querySelector('[data-g]'), [{ nombre: 'Cumple', valor: suma((x) => x.calidad === 'cumple'), color: '#16a34a' }, { nombre: 'No cumple', valor: suma((x) => x.calidad === 'no_cumple'), color: '#dc2626' }, { nombre: 'Sin revisar', valor: suma((x) => x.calidad === 'sin_revisar' && x.estado !== 'no_aplica'), color: '#94a3b8' }], { centro: 'Entregables', fmt: String });
      else V.barras(cuerpo.querySelector('[data-g]'), { etiquetas: Object.values(PM.FASES), series: [{ nombre: 'Total', datos: Object.keys(PM.FASES).map((f) => suma((x) => x.fase === f && x.estado !== 'no_aplica')) }, { nombre: 'Aprobados', datos: Object.keys(PM.FASES).map((f) => suma((x) => x.fase === f && x.estado === 'aprobado')), color: '#16a34a' }], fmt: String });
      await PM.tabla(cuerpo.querySelector('[data-t]'), 'entregables', opt);
    }
  }
  pintar();
});
