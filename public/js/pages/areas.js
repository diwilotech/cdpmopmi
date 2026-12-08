// Análisis de la PMO por área, en una sola vista con pestañas arriba: Ejecución · Control · Cierre · Documentación.
// Se entra por cualquiera de las cuatro opciones del menú lateral (abre su pestaña) y se pasa entre ellas sin salir.
// Cada pestaña: filtros (plataforma, año, PM, búsqueda) · una gráfica del año (proyectado vs. ejecutado) · lista de proyectos con cómo van en esa área.
(function () {
  const { api, esc } = window.App;
  const C = window.App.Crud;
  const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const ETAPAS = [['ideacion', 'Ideación'], ['factibilidad', 'Factibilidad'], ['desarrollo', 'Desarrollo'], ['cierre', 'Cierre']];
  const AREAS = [['ejecucion', 'Ejecución', 'ejecucion'], ['control', 'Control', 'control'], ['cierre', 'Cierre', 'cierre'], ['documentacion', 'Documentación', 'documentos']];
  const TONO = { borrador: 'secondary', ideacion: 'info', factibilidad: 'primary', desarrollo: 'primary', escalamiento: 'primary', cierre: 'warning', pausa: 'warning', cancelado: 'danger', terminado: 'success' };
  const f = JSON.parse(sessionStorage.getItem('pm_areas') || 'null') || { anio: String(new Date().getFullYear()), plat: '', pm: '', q: '' };
  const barra = (v, color = 'var(--dw-p)') => `<div class="progress" style="height:7px;min-width:70px" role="progressbar" aria-valuenow="${v ?? 0}" aria-valuemin="0" aria-valuemax="100"><div class="progress-bar" style="width:${Math.min(100, v ?? 0)}%;background:${color}"></div></div>`;
  const pct = (v) => (v == null ? '—' : `${v}%`);
  const tono = (v) => (v == null ? '' : v >= 90 ? 'text-success' : v >= 70 ? 'text-warning-emphasis' : 'text-danger');
  const ini = (n) => String(n || '').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join('');
  const pms = (r) => (r.pms.length ? r.pms.map((p) => `<span class="badge rounded-pill text-bg-light border" title="${esc(p.nombre)}">${esc(ini(p.nombre))}</span>`).join(' ') : '<span class="text-danger small">Sin PM</span>');
  const proy = (r) => `<a href="/staff/proyectos.html#p=${r.id}" class="text-decoration-none"><b>${esc(r.codigo)}</b></a> <span class="small">${esc(r.nombre)}</span>`;
  // Un proyecto cuenta en un año si ese año está entre su inicio y su fin (o es su año)
  const enAnio = (r, a) => { if (!a) return true; const y = Number(a), i = Number(String(r.fecha_inicio || '').slice(0, 4)) || r.anio, fn = Number(String(r.fecha_fin || '').slice(0, 4)) || i; return i ? i <= y && y <= fn : r.anio === y; };

  async function montar(me, area) {
    const view = document.querySelector('[data-view]'), seg = document.querySelector('[data-seg]');
    const activos = new Set(me.modules.map((m) => m.id));
    const tabs = AREAS.filter(([, , mod]) => activos.has(mod));
    let actual = area;
    const V = await PM.viz();
    view.innerHTML = '<div data-sk></div>'; V?.esqueleto(view.querySelector('[data-sk]'), 3);
    const [d, fc] = await Promise.all([api('/api/proyectos/listado'), api('/api/proyectos/flujo-caja').then((x) => x.rows).catch(() => [])]);
    const anios = [...new Set([...d.filtros.anios, new Date().getFullYear()])].sort((a, b) => b - a);
    C.seg(seg, tabs.map(([k, l]) => [k, l]), (k) => { history.replaceState(null, '', `#a=${k}`); if (!view.querySelector('[data-g]')) return montar(me, k); actual = k; pintar(); }, actual);
    view.innerHTML = `<div class="dw-card mb-3"><div class="d-flex flex-wrap gap-2 align-items-center justify-content-center">
        <div class="input-group input-group-sm w-auto"><span class="input-group-text"><i class="bi bi-diagram-3 me-1"></i>Plataforma</span><select class="form-select" data-f="plat"><option value="">Todas</option>${d.filtros.plataformas.map((p) => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}</select></div>
        <div class="input-group input-group-sm w-auto"><span class="input-group-text"><i class="bi bi-calendar me-1"></i>Año</span><select class="form-select" data-f="anio"><option value="">Todos</option>${anios.map((a) => `<option>${a}</option>`).join('')}</select></div>
        <div class="input-group input-group-sm w-auto"><span class="input-group-text"><i class="bi bi-person me-1"></i>PM</span><select class="form-select" data-f="pm"><option value="">Todos</option>${d.filtros.pms.map((p) => `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('')}</select></div>
        <input class="form-control form-control-sm" style="max-width:220px" data-f="q" placeholder="Buscar proyecto o código" aria-label="Buscar"></div></div>
      <div class="dv-p mb-3"><h3 data-gt></h3><div class="sub" data-gs></div><div data-g></div></div><div data-t></div>`;
    view.querySelectorAll('[data-f]').forEach((el) => { el.value = f[el.dataset.f] || ''; el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', () => { f[el.dataset.f] = el.value; sessionStorage.setItem('pm_areas', JSON.stringify(f)); pintar(); }); });

    function pintar() {
      const q = (f.q || '').toLowerCase();
      const base = d.rows.filter((r) => r.estado_flujo !== 'cancelado' && enAnio(r, f.anio) && (!f.plat || String(r.plataforma_id) === f.plat) && (!f.pm || r.pms.some((p) => p.id === f.pm)) && (!q || `${r.codigo} ${r.nombre}`.toLowerCase().includes(q)));
      const g = view.querySelector('[data-g]'), t = view.querySelector('[data-t]'), gt = view.querySelector('[data-gt]'), gs = view.querySelector('[data-gs]');
      const tabla = (cab, filas) => (filas.length ? `<div class="dw-card p-0"><div class="table-responsive-md"><table class="table dw-table align-middle mb-0"><thead><tr>${cab.map((x) => `<th${x.startsWith('>') ? ' class="text-end"' : ''}>${x.replace(/^>/, '')}</th>`).join('')}</tr></thead><tbody>${filas.join('')}</tbody></table></div></div>`
        : '<div class="dw-card text-center text-body-secondary py-4">Ningún proyecto con estos filtros.</div>');
      const estado = (r) => `<span class="badge rounded-pill text-bg-${TONO[r.estado_flujo]}">${esc(d.estados[r.estado_flujo])}</span>`;
      const anio = f.anio || String(new Date().getFullYear());

      if (actual === 'ejecucion') {
        const rs = base.filter((r) => r.estado_flujo !== 'borrador');
        const ids = new Set(rs.map((r) => r.id)), mes = (m, campo) => fc.filter((x) => ids.has(x.proyecto_id) && x.mes === `${anio}-${String(m + 1).padStart(2, '0')}`).reduce((s, x) => s + (x[campo] || 0), 0);
        const P = MESES.map((_, m) => mes(m, 'presupuesto')), E = MESES.map((_, m) => mes(m, 'ejecutado'));
        const tp = P.reduce((s, x) => s + x, 0), te = E.reduce((s, x) => s + x, 0);
        gt.textContent = `Ejecución ${anio}: presupuestado vs. ejecutado`; gs.textContent = `Ejecutado ${C.money(te)} de ${C.money(tp)} presupuestado (${tp ? Math.round((te / tp) * 100) : 0}%) · ${rs.length} proyecto(s)`;
        V.barras(g, { etiquetas: MESES, series: [{ nombre: 'Presupuestado', datos: P }, { nombre: 'Ejecutado', datos: E, color: '#F472B6' }], fmt: C.money });
        t.innerHTML = tabla(['Proyecto', 'Plataforma', 'PM', 'Estado', '>Presupuesto', '>Ejecutado', '% ejecución', 'Avance real / plan'], rs.map((r) => {
          const pe = r.bac ? Math.round((r.ac / r.bac) * 100) : 0;
          return `<tr><td>${proy(r)}</td><td>${esc(r.plataforma || '—')}</td><td>${pms(r)}</td><td>${estado(r)}</td><td class="text-end">${C.money(r.bac)}</td><td class="text-end ${r.sobrecosto ? 'text-danger fw-semibold' : ''}">${C.money(r.ac)}</td>
            <td data-order="${pe}"><div class="d-flex gap-2 align-items-center">${barra(pe, pe > 100 ? '#dc2626' : '#F472B6')}<span class="small">${pe}%</span></div></td>
            <td data-order="${r.avance ?? -1}"><div class="d-flex gap-2 align-items-center">${barra(r.avance)}<span class="small text-nowrap">${pct(r.avance)} / ${pct(r.avance_plan)}</span></div></td></tr>`; }));
      } else if (actual === 'control') {
        const rs = base.filter((r) => r.medible);
        gt.textContent = 'Control: avance planeado vs. real por proyecto'; gs.textContent = `${rs.length} proyecto(s) con datos · ${rs.filter((r) => r.semaforo === 'rojo').length} en rojo · ${rs.reduce((s, r) => s + r.riesgos_altos, 0)} riesgo(s) altos`;
        const top = rs.slice(0, 20);
        if (top.length) V.barras(g, { etiquetas: top.map((r) => r.codigo), series: [{ nombre: 'Planeado', datos: top.map((r) => r.avance_plan || 0), color: '#94a3b8' }, { nombre: 'Real', datos: top.map((r) => r.avance || 0) }], fmt: (v) => `${v}%` });
        else g.innerHTML = '<p class="small text-body-secondary mb-0">Sin proyectos con cronograma o costos.</p>';
        t.innerHTML = tabla(['Proyecto', 'Plataforma', 'PM', 'Estado', '>Método', '>Costo', '>Tiempo', '>Global', '>SPI', '>CPI', '>Riesgos', '>Cambios', '>Vencidas'], rs.map((r) => `<tr><td>${proy(r)}</td><td>${esc(r.plataforma || '—')}</td><td>${pms(r)}</td><td>${estado(r)}</td>
          <td class="text-end">${pct(r.metodo)}</td><td class="text-end">${pct(r.costo)}</td><td class="text-end">${pct(r.tiempo)}</td><td class="text-end fw-semibold ${tono(r.global)}">${pct(r.global)}</td>
          <td class="text-end ${r.spi != null && r.spi < 0.9 ? 'text-danger' : ''}">${r.spi ?? '—'}</td><td class="text-end ${r.cpi != null && r.cpi < 0.9 ? 'text-danger' : ''}">${r.cpi ?? '—'}</td>
          <td class="text-end">${r.riesgos_abiertos}${r.riesgos_altos ? ` <span class="badge text-bg-danger">${r.riesgos_altos} altos</span>` : ''}</td><td class="text-end">${r.cambios_pendientes || '—'}</td><td class="text-end ${r.tareas_vencidas ? 'text-danger' : ''}">${r.tareas_vencidas || '—'}</td></tr>`));
      } else if (actual === 'cierre') {
        const rs = base.filter((r) => ['cierre', 'terminado'].includes(r.estado_flujo) || (r.fecha_fin && r.fecha_fin.startsWith(anio)));
        const plan = MESES.map((_, m) => rs.filter((r) => String(r.fecha_fin || '').startsWith(`${anio}-${String(m + 1).padStart(2, '0')}`)).length);
        const real = MESES.map((_, m) => rs.filter((r) => r.estado_flujo === 'terminado' && String(r.cierre_fecha || r.fecha_fin || '').startsWith(`${anio}-${String(m + 1).padStart(2, '0')}`)).length);
        gt.textContent = `Cierre ${anio}: proyectados a cerrar vs. cerrados`; gs.textContent = `${rs.filter((r) => r.estado_flujo === 'cierre').length} en cierre · ${rs.filter((r) => r.estado_flujo === 'terminado').length} terminados`;
        V.barras(g, { etiquetas: MESES, series: [{ nombre: 'Proyectados a cerrar', datos: plan, color: '#94a3b8' }, { nombre: 'Cerrados', datos: real, color: '#16a34a' }], fmt: String });
        const req = d.requeridos.cierre || 0;
        t.innerHTML = tabla(['Proyecto', 'Plataforma', 'PM', 'Estado', 'Fin planeado', 'Cierre real', 'Documentos de cierre', 'Acta', '>Lecciones', '>Presupuesto vs. ejecutado'], rs.map((r) => {
          const dc = r.docs.cierre || { n: 0, prom: 0 };
          return `<tr><td>${proy(r)}</td><td>${esc(r.plataforma || '—')}</td><td>${pms(r)}</td><td>${estado(r)}</td><td class="small text-nowrap">${C.day(r.fecha_fin)}</td><td class="small text-nowrap">${r.cierre_fecha ? C.day(r.cierre_fecha) : '—'}</td>
            <td data-order="${dc.prom}"><div class="d-flex gap-2 align-items-center">${barra(dc.prom, '#16a34a')}<span class="small text-nowrap">${dc.n}/${req || '—'} · ${dc.prom}%</span></div></td>
            <td>${r.acta ? '<i class="bi bi-check-circle-fill text-success"></i>' : '<i class="bi bi-circle text-body-secondary"></i>'}</td><td class="text-end">${r.lecciones || '—'}</td><td class="text-end small text-nowrap">${C.money(r.ac)} / ${C.money(r.bac)}</td></tr>`; }));
      } else {
        const rs = base;
        const lineas = ETAPAS.map(([k]) => k);
        const reqTot = lineas.map((k) => (d.requeridos[k] || 0) * rs.length), carg = lineas.map((k) => rs.reduce((s, r) => s + (r.docs[k]?.n || 0), 0));
        gt.textContent = 'Documentación: documentos requeridos vs. cargados por etapa'; gs.textContent = `${rs.length} proyecto(s) · ${carg.reduce((s, x) => s + x, 0)} documentos cargados de ${reqTot.reduce((s, x) => s + x, 0)} requeridos`;
        V.barras(g, { etiquetas: ETAPAS.map(([, l]) => l), series: [{ nombre: 'Requeridos', datos: reqTot, color: '#94a3b8' }, { nombre: 'Cargados', datos: carg }], fmt: String });
        t.innerHTML = tabla(['Proyecto', 'Plataforma', 'PM', 'Estado', ...ETAPAS.map(([, l]) => l), '>Método'], rs.map((r) => `<tr><td>${proy(r)}</td><td>${esc(r.plataforma || '—')}</td><td>${pms(r)}</td><td>${estado(r)}</td>
          ${lineas.map((k) => { const x = r.docs[k] || { n: 0, prom: 0 }; return `<td data-order="${x.prom}"><div class="d-flex gap-2 align-items-center">${barra(x.prom)}<span class="small text-nowrap">${x.n}/${d.requeridos[k] || '—'}</span></div></td>`; }).join('')}
          <td class="text-end fw-semibold ${tono(r.metodo)}">${pct(r.metodo)}</td></tr>`));
      }
    }
    pintar();
  }
  window.PMAreas = { montar };
})();
