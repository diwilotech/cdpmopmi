// 1. Dirección estratégica: objetivos, portafolios y programas, y priorización ponderada de los proyectos.
DW.ready.then(async (me) => {
  if (!me.pageAllowed) return;
  const { api, esc, toast, modal } = window.App;
  const C = window.App.Crud;
  const view = document.querySelector('[data-view]'), seg = document.querySelector('[data-seg]');
  const V = await PM.viz();
  const RO = me.business.readOnly || !me.canManage;
  let modo = 'objetivos';
  C.seg(seg, [['objetivos', 'Objetivos'], ['portafolios', 'Portafolios y programas'], ['priorizacion', 'Priorización']], (k) => { modo = k; pintar(); }, modo);

  async function pintar() {
    view.innerHTML = '<div data-sk></div>'; V?.esqueleto(view.querySelector('[data-sk]'), 3);
    const t = await api('/api/estrategia/tablero');
    if (modo === 'objetivos') {
      view.innerHTML = `<div data-k></div><div class="dv-g"><div class="dv-p"><h3>Presupuesto por objetivo</h3><div class="sub">Proyectos alineados a cada objetivo</div><div data-r></div></div>
        <div class="dv-p"><h3>Avance de los objetivos</h3><div class="sub">Avance declarado vs. avance de sus proyectos</div><div data-a></div></div></div><div data-t></div>`;
      V.kpis(view.querySelector('[data-k]'), [
        { titulo: 'Objetivos activos', valor: String(t.objetivos.filter((o) => o.estado === 'activo').length), detalle: `${t.objetivos.filter((o) => o.estado === 'logrado').length} logrados`, icono: 'bi-bullseye' },
        { titulo: 'Proyectos sin objetivo', valor: String(t.sin_objetivo), detalle: 'Todo proyecto debería aportar a un objetivo', icono: 'bi-signpost', tono: t.sin_objetivo ? 'aviso' : 'ok' },
        { titulo: 'Objetivos sin proyectos', valor: String(t.objetivos.filter((o) => o.estado === 'activo' && !o.proyectos).length), detalle: 'Estrategia sin ejecución', icono: 'bi-exclamation-diamond' }]);
      const ob = t.objetivos.filter((o) => o.estado !== 'descartado');
      if (ob.length) {
        V.ranking(view.querySelector('[data-r]'), ob.map((o) => ({ nombre: o.nombre, valor: o.presupuesto, detalle: `${o.proyectos} proyecto(s)` })), { fmt: PM.money });
        view.querySelector('[data-a]').innerHTML = ob.map((o) => `<div class="mb-2"><div class="d-flex small"><span class="flex-grow-1">${esc(o.nombre)}</span><b>${o.avance}%</b></div>${C.meter(o.avance, 100)}<div class="small text-body-secondary">Sus proyectos: ${PM.pct(o.avance_proyectos)}</div></div>`).join('');
      } else { view.querySelector('[data-r]').innerHTML = '<p class="small text-body-secondary">Define los objetivos estratégicos de la organización.</p>'; view.querySelector('[data-a]').innerHTML = ''; }
      const tb = C.table({ el: view.querySelector('[data-t]'), base: '/api/estrategia', entity: 'objetivos', title: 'objetivo', newText: 'Nuevo objetivo', readOnly: RO, emptyIcon: 'bi-bullseye', empty: 'Aún no hay objetivos estratégicos.', onChanged: pintar,
        fields: [{ k: 'nombre', label: 'Objetivo', required: true, full: true }, { k: 'perspectiva', label: 'Perspectiva', type: 'select', options: [['financiera', 'Financiera'], ['clientes', 'Clientes'], ['procesos', 'Procesos internos'], ['aprendizaje', 'Aprendizaje y crecimiento'], ['sostenibilidad', 'Sostenibilidad']] },
          { k: 'periodo', label: 'Periodo', placeholder: '2026-2027' }, { k: 'indicador', label: 'Indicador (KPI)' }, { k: 'meta', label: 'Meta' }, { k: 'avance', label: 'Avance %', type: 'int', default: 0 },
          { k: 'estado', label: 'Estado', type: 'select', options: [['activo', 'Activo'], ['logrado', 'Logrado'], ['pausado', 'Pausado'], ['descartado', 'Descartado']] }, { k: 'responsable', label: 'Responsable' }, { k: 'descripcion', label: 'Descripción', type: 'long' }],
        columns: [{ label: 'Objetivo', main: true, html: (r) => `${esc(r.nombre)}<div class="small text-body-secondary fw-normal">${esc(r.indicador || '')}${r.meta ? ` · meta ${esc(r.meta)}` : ''}</div>` },
          { label: 'Perspectiva', html: (r) => esc(r.perspectiva) }, { label: 'Avance', html: (r) => C.meter(r.avance, 100) }, { label: 'Estado', html: (r) => esc(r.estado) }] });
      tb.load();
    } else if (modo === 'portafolios') {
      view.innerHTML = '<div class="dv-g" data-cards></div><div data-t></div>';
      view.querySelector('[data-cards]').innerHTML = t.portafolios.length ? t.portafolios.map((x) => V.tarjeta(`${x.tipo === 'programa' ? '<i class="bi bi-diagram-3 me-1"></i>' : '<i class="bi bi-collection me-1"></i>'}${esc(x.nombre)}`,
        `<div class="small mb-2">${x.proyectos} proyecto(s) · salud ${x.salud != null ? `${x.salud}%` : '—'} · avance ${PM.pct(x.avance_proyectos)}</div>${C.meter(x.ejecutado, x.comprometido || x.presupuesto)}<div class="small text-body-secondary mt-1">Ejecutado ${PM.money(x.ejecutado)} · comprometido ${PM.money(x.comprometido)}${x.presupuesto ? ` · asignado ${PM.money(x.presupuesto)}` : ''}</div>`,
        { sub: x.tipo === 'programa' ? 'Programa' : 'Portafolio' })).join('') : '';
      const cat = await PM.todo(true);
      const tb = C.table({ el: view.querySelector('[data-t]'), base: '/api/estrategia', entity: 'portafolios', title: 'portafolio o programa', newText: 'Nuevo portafolio o programa', readOnly: RO, emptyIcon: 'bi-collection', empty: 'Agrupa los proyectos en portafolios y programas.', onChanged: pintar,
        fields: [{ k: 'nombre', label: 'Nombre', required: true }, { k: 'tipo', label: 'Tipo', type: 'select', options: [['portafolio', 'Portafolio'], ['programa', 'Programa']] },
          { k: 'padre_id', label: 'Portafolio al que pertenece (si es programa)', type: 'select', options: [['', '—'], ...cat.portafolios.map((x) => [x.id, x.nombre])] },
          { k: 'objetivo_id', label: 'Objetivo estratégico', type: 'select', options: [['', '—'], ...cat.objetivos.map((x) => [x.id, x.nombre])] },
          { k: 'responsable', label: 'Responsable' }, { k: 'presupuesto', label: 'Presupuesto asignado', type: 'money' }, { k: 'estado', label: 'Estado', type: 'select', options: [['activo', 'Activo'], ['cerrado', 'Cerrado']] }, { k: 'descripcion', label: 'Descripción', type: 'long' }],
        columns: [{ label: 'Nombre', main: true, html: (r) => esc(r.nombre) }, { label: 'Tipo', html: (r) => esc(r.tipo) }, { label: 'Responsable', html: (r) => esc(r.responsable || '—') }, { label: 'Presupuesto', cls: 'text-end', html: (r) => PM.money(r.presupuesto) }] });
      tb.load();
    } else {
      const crit = t.criterios.filter((c) => c.activo);
      view.innerHTML = `<div class="dv-g"><div class="dv-p"><h3>Ranking de priorización</h3><div class="sub">Puntaje ponderado 0–100 con los criterios de Configuración PMO</div><div data-r></div></div>
        <div class="dv-p"><h3>Criterios y pesos</h3><div class="sub">Se editan en Configuración PMO</div>${crit.map((c) => `<div class="d-flex small mb-1"><span class="flex-grow-1">${esc(c.nombre)}</span><b>${c.peso || 0}%</b></div>`).join('') || '<p class="small">Sin criterios.</p>'}</div></div>
        <div class="dw-card p-0 p-md-2"><div class="table-responsive-md"><table class="table dw-table align-middle mb-0"><thead><tr><th>Proyecto</th><th>Estado</th><th>Presupuesto</th>${crit.map((c) => `<th class="small">${esc(c.nombre)}</th>`).join('')}<th>Puntaje</th><th></th></tr></thead>
        <tbody>${t.ranking.map((p) => `<tr data-id="${p.id}"><td data-label="Proyecto" class="dw-td-main"><a href="/staff/proyectos.html#p=${p.id}" class="text-decoration-none"><b>${esc(p.codigo)}</b></a> ${esc(p.nombre)}</td><td data-label="Estado">${PM.estado(p.estado)}</td><td data-label="Presupuesto">${PM.money(p.presupuesto)}</td>
          ${crit.map((c) => `<td data-label="${esc(c.nombre)}">${RO ? (p.puntajes[c.id] ?? '—') : `<select class="form-select form-select-sm" data-c="${c.id}" style="width:70px">${['', 0, 1, 2, 3, 4, 5].map((v) => `<option ${String(p.puntajes[c.id] ?? '') === String(v) ? 'selected' : ''}>${v}</option>`).join('')}</select>`}</td>`).join('')}
          <td data-label="Puntaje"><b>${p.prioridad != null ? String(p.prioridad).replace('.', ',') : '—'}</b></td><td>${RO ? '' : '<button class="btn btn-sm btn-primary" data-g>Guardar</button>'}</td></tr>`).join('')}</tbody></table></div></div>`;
      const rk = t.ranking.filter((p) => p.prioridad != null).slice(0, 10);
      if (rk.length) V.ranking(view.querySelector('[data-r]'), rk.map((p) => ({ nombre: `${p.codigo} · ${p.nombre}`, valor: p.prioridad, detalle: PM.ESTADOS[p.estado][0] })), { fmt: (v) => `${String(v).replace('.', ',')} pts` });
      else view.querySelector('[data-r]').innerHTML = '<p class="small text-body-secondary">Califica los proyectos de 0 a 5 en cada criterio (abajo) para ordenarlos.</p>';
      view.onclick = async (e) => {
        const b = e.target.closest('[data-g]'); if (!b) return;
        const tr = b.closest('tr'), puntajes = {};
        tr.querySelectorAll('[data-c]').forEach((s) => { if (s.value !== '') puntajes[s.dataset.c] = Number(s.value); });
        try { const r = await api(`/api/estrategia/priorizar/${tr.dataset.id}`, { method: 'PUT', body: { puntajes } }); toast(`Puntaje: ${r.prioridad ?? '—'}`); pintar(); } catch (x) { toast(x.message, false); }
      };
    }
  }
  pintar();
});
