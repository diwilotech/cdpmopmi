// 2. Planificación: alcance, tiempo (Gantt), costos (curva S) y recursos (carga en todo el portafolio).
DW.ready.then(async (me) => {
  if (!me.pageAllowed) return;
  const { api, esc } = window.App;
  const C = window.App.Crud;
  const view = document.querySelector('[data-view]'), seg = document.querySelector('[data-seg]');
  const V = await PM.viz();
  let modo = new URLSearchParams(location.hash.slice(1)).get('t') || 'tiempo';
  view.innerHTML = '<div data-sel></div><div data-cuerpo></div>';
  const cuerpo = view.querySelector('[data-cuerpo]');
  let pid = await PM.selector(view.querySelector('[data-sel]'), { todos: true, onChange: (id) => { pid = id; pintar(); } });
  C.seg(seg, [['alcance', 'Alcance'], ['tiempo', 'Tiempo'], ['costos', 'Costos'], ['recursos', 'Recursos']], (k) => { modo = k; pintar(); }, modo);

  async function pintar() {
    cuerpo.innerHTML = '<div data-sk></div>'; V?.esqueleto(cuerpo.querySelector('[data-sk]'), 3);
    const L = await PM.lista();
    const P = pid ? L.proyectos.find((p) => p.id === pid) : null;
    const opt = { proyectoId: pid, editable: !!P?.editable && !me.business.readOnly, onChanged: pintar };
    if (modo === 'alcance') {
      if (!pid) { cuerpo.innerHTML = '<div data-v></div>'; return V.vacio(cuerpo.querySelector('[data-v]'), { icono: 'bi-bounding-box', titulo: 'Elige un proyecto', texto: 'El alcance (incluye, excluye, supuestos, restricciones y criterios de éxito) es de cada proyecto.' }); }
      const f = await api(`/api/proyectos/${pid}/ficha`), p = f.proyecto;
      const dl = (pares) => `<dl class="pm-dl">${pares.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b || '—')}</dd>`).join('')}</dl>`;
      cuerpo.innerHTML = `<div class="dw-card">${opt.editable ? '<div class="text-end mb-2"><button class="btn btn-sm btn-primary" data-e><i class="bi bi-pencil me-1"></i>Editar alcance</button></div>' : ''}${dl([['Alcance', p.alcance], ['Incluye', p.incluye], ['No incluye', p.excluye], ['Supuestos', p.supuestos], ['Restricciones', p.restricciones], ['Criterios de éxito', p.criterios_exito], ['Objetivos específicos', p.objetivos_especificos]])}</div>`;
      cuerpo.querySelector('[data-e]')?.addEventListener('click', async () => { if (await PM.formProyecto(p, { alcance: true })) pintar(); });
      return;
    }
    const t = await api(`/api/planificacion/tablero${pid ? `?proyecto=${pid}` : ''}`);
    if (modo === 'tiempo') {
      const tareas = (await api(`/api/planificacion/tareas${pid ? `?f_proyecto_id=${pid}` : ''}`)).rows;
      const n = (e) => t.tareas.find((x) => x.estado === e)?.n || 0;
      cuerpo.innerHTML = `<div data-k></div>${pid ? '<div class="dv-p mb-3"><h3>Cronograma</h3><div class="sub">Arrastra las barras para mover fechas, estira sus bordes para cambiar la duración y une tareas con el punto ●</div><div data-g></div></div>' : ''}<div data-t></div>`;
      V.kpis(cuerpo.querySelector('[data-k]'), [{ titulo: 'Tareas', valor: String(tareas.length), detalle: `${n('hecha')} hechas · ${n('en_curso')} en curso`, icono: 'bi-list-check' },
        { titulo: 'Vencidas', valor: String(tareas.filter((x) => x.fin && x.fin < C.todayCo() && x.estado !== 'hecha').length), icono: 'bi-calendar-x', tono: 'mal' },
        { titulo: 'Hitos', valor: String(tareas.filter((x) => x.hito).length), detalle: `${tareas.filter((x) => x.hito && x.estado === 'hecha').length} cumplidos`, icono: 'bi-diamond' }]);
      const tb = await PM.tabla(cuerpo.querySelector('[data-t]'), 'tareas', { ...opt, extra: { tareas } });
      if (pid) PM.gantt(cuerpo.querySelector('[data-g]'), tareas, { editable: !!opt.editable && !me.business.readOnly, onOpen: (x) => opt.editable && tb.edit(x), onChanged: () => tb.load() });
    } else if (modo === 'costos') {
      cuerpo.innerHTML = `<div data-k></div><div class="dv-g"><div class="dv-p"><h3>Curva S</h3><div class="sub">Presupuesto vs. ejecutado acumulado por mes</div><div data-c></div></div>
        <div class="dv-p"><h3>Por mes</h3><div class="sub">Presupuesto y ejecutado</div><div data-b></div></div></div><div data-t></div>`;
      const tt = t.totales, cap = t.por_tipo.find((x) => x.tipo === 'capex') || {}, op = t.por_tipo.find((x) => x.tipo === 'opex') || {};
      V.kpis(cuerpo.querySelector('[data-k]'), [{ titulo: 'Presupuesto planificado', valor: PM.money(tt.presupuesto), icono: 'bi-cash' },
        { titulo: 'Ejecutado', valor: PM.money(tt.ejecutado), detalle: tt.presupuesto ? `${Math.round((tt.ejecutado / tt.presupuesto) * 100)}% del presupuesto` : '', icono: 'bi-cash-stack', tono: tt.ejecutado > tt.presupuesto ? 'mal' : 'ok' },
        { titulo: 'CAPEX', valor: PM.money(cap.p || 0), detalle: `ejecutado ${PM.money(cap.e || 0)}`, icono: 'bi-building' }, { titulo: 'OPEX', valor: PM.money(op.p || 0), detalle: `ejecutado ${PM.money(op.e || 0)}`, icono: 'bi-receipt' }]);
      if (t.curva.length) {
        V.linea(cuerpo.querySelector('[data-c]'), { etiquetas: t.curva.map((x) => C.monthName(x.mes)), series: [{ nombre: 'Presupuesto', datos: t.curva.map((x) => x.plan_acum) }, { nombre: 'Ejecutado', datos: t.curva.map((x) => x.real_acum), color: '#F472B6' }], fmt: PM.money });
        V.barras(cuerpo.querySelector('[data-b]'), { etiquetas: t.curva.map((x) => C.monthName(x.mes)), series: [{ nombre: 'Presupuesto', datos: t.curva.map((x) => x.presupuesto) }, { nombre: 'Ejecutado', datos: t.curva.map((x) => x.ejecutado), color: '#F472B6' }], fmt: PM.money });
      } else ['[data-c]', '[data-b]'].forEach((s) => { cuerpo.querySelector(s).innerHTML = '<p class="small text-body-secondary">Agrega líneas de costo por mes para ver la curva.</p>'; });
      await PM.tabla(cuerpo.querySelector('[data-t]'), 'costos', opt);
    } else {
      cuerpo.innerHTML = `<div class="dv-g"><div class="dv-p"><h3>Carga de las personas</h3><div class="sub">Suma de dedicación hoy en todos los proyectos activos (más de 100% = sobreasignada)</div><div data-c></div></div></div><div data-t></div>`;
      if (t.carga.length) V.ranking(cuerpo.querySelector('[data-c]'), t.carga.map((x) => ({ nombre: `${x.nombre}${x.sobreasignado ? ' ⚠' : ''}`, valor: x.dedicacion, detalle: x.codigos, color: x.sobreasignado ? '#dc2626' : undefined })), { fmt: (v) => `${v}%` });
      else cuerpo.querySelector('[data-c]').innerHTML = '<p class="small text-body-secondary">Agrega el equipo de cada proyecto con su dedicación.</p>';
      await PM.tabla(cuerpo.querySelector('[data-t]'), 'recursos', opt);
    }
  }
  pintar();
});
