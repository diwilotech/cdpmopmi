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
    const [d, fc, ej] = await Promise.all([api('/api/proyectos/listado'), api('/api/proyectos/flujo-caja').then((x) => x.rows).catch(() => []),
      activos.has('ejecucion') ? api('/api/ejecucion/resumen').catch(() => null) : null]);
    let sub = sessionStorage.getItem('pm_areas_sub') || 'avance';
    const anios = [...new Set([...d.filtros.anios, new Date().getFullYear()])].sort((a, b) => b - a);
    C.seg(seg, tabs.map(([k, l]) => [k, l]), (k) => { history.replaceState(null, '', `#a=${k}`); if (!view.querySelector('[data-g]')) return montar(me, k); actual = k; pintar(); }, actual);
    view.innerHTML = `<div class="dw-card mb-3"><div class="d-flex flex-wrap gap-2 align-items-center justify-content-center">
        <div class="input-group input-group-sm w-auto"><span class="input-group-text"><i class="bi bi-diagram-3 me-1"></i>Plataforma</span><select class="form-select" data-f="plat"><option value="">Todas</option>${d.filtros.plataformas.map((p) => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}</select></div>
        <div class="input-group input-group-sm w-auto"><span class="input-group-text"><i class="bi bi-calendar me-1"></i>Año</span><select class="form-select" data-f="anio"><option value="">Todos</option>${anios.map((a) => `<option>${a}</option>`).join('')}</select></div>
        <div class="input-group input-group-sm w-auto"><span class="input-group-text"><i class="bi bi-person me-1"></i>PM</span><select class="form-select" data-f="pm"><option value="">Todos</option>${d.filtros.pms.map((p) => `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('')}</select></div>
        <input class="form-control form-control-sm" style="max-width:220px" data-f="q" placeholder="Buscar proyecto o código" aria-label="Buscar"></div></div>
      <div class="d-flex flex-wrap gap-1 mb-2" data-sub role="group" aria-label="Vista de ejecución"></div>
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

      const subEl = view.querySelector('[data-sub]');
      subEl.hidden = actual !== 'ejecucion' || !ej;
      if (!subEl.hidden) {
        subEl.innerHTML = [['avance', 'Avance', 'bi-graph-up'], ['equipo', 'Equipo', 'bi-people'], ['entregables', 'Entregables', 'bi-file-earmark-check'], ['calidad', 'Calidad', 'bi-patch-check']]
          .map(([k, l, i]) => `<button type="button" class="btn btn-sm ${sub === k ? 'btn-primary' : 'btn-outline-primary'}" data-s="${k}" aria-pressed="${sub === k}"><i class="bi ${i} me-1"></i>${l}</button>`).join('');
        subEl.onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; sub = b.dataset.s; sessionStorage.setItem('pm_areas_sub', sub); pintar(); };
      }
      if (actual === 'ejecucion' && ej && sub !== 'avance') return ejecucionSub(base, anio, { g, t, gt, gs, tabla, estado });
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
    // ---------- Ejecución: Equipo · Entregables · Calidad ----------
    function ejecucionSub(base, anio, { g, t, gt, gs, tabla, estado }) {
      const ids = new Set(base.map((r) => r.id)), P = new Map(d.rows.map((r) => [r.id, r]));
      if (sub === 'equipo') {
        // Una fila por persona: PM (usuario de la app) o integrante del equipo (interno, externo o proveedor), con sus asignaciones del año
        const TIPO = { pm: ['PM', 'primary'], interno: ['Interno', 'info'], externo: ['Externo', 'warning'], proveedor: ['Proveedor', 'secondary'] };
        const personas = new Map();
        for (const x of ej.equipo.filter((y) => ids.has(y.proyecto_id))) {
          const k = x.tipo === 'pm' ? `pm:${x.user_id}` : `r:${(x.correo || x.nombre).toLowerCase().trim()}`;
          if (!personas.has(k)) personas.set(k, { nombre: x.nombre, tipo: x.tipo, roles: new Set(), asig: [] });
          const pe = personas.get(k); if (x.rol) pe.roles.add(x.rol); pe.asig.push(x);
        }
        const y = Number(anio), y0 = `${y}-01-01`, y1 = `${y}-12-31`;
        const lista = [...personas.values()].map((pe) => ({ ...pe, del: pe.asig.filter((a) => (!a.desde || a.desde <= y1) && (!a.hasta || a.hasta >= y0)) })).filter((pe) => pe.del.length)
          .sort((a, b) => (a.tipo === 'pm' ? 0 : 1) - (b.tipo === 'pm' ? 0 : 1) || a.nombre.localeCompare(b.nombre));
        const pos = (fecha, def) => { if (!fecha) return def; const dt = new Date(`${fecha}T12:00:00Z`); if (fecha < y0) return 0; if (fecha > y1) return 100; return ((dt - new Date(`${y0}T00:00:00Z`)) / (365 * 864e5)) * 100; };
        const linea = (pe) => `<div class="position-relative" style="height:${Math.max(18, pe.del.length * 9 + 4)}px;min-width:260px;background:repeating-linear-gradient(90deg,transparent 0,transparent calc(100%/12 - 1px),var(--bs-border-color) calc(100%/12 - 1px),var(--bs-border-color) calc(100%/12));border-radius:6px">
          ${pe.del.map((a, i) => { const l = pos(a.desde, 0), r = pos(a.hasta, 100); return `<div title="${esc(P.get(a.proyecto_id)?.codigo || '')} · ${esc(a.desde || '…')} → ${esc(a.hasta || '…')}" style="position:absolute;top:${2 + i * 9}px;left:${l}%;width:${Math.max(1.5, r - l)}%;height:7px;border-radius:4px;background:var(--bs-${TIPO[pe.tipo][1]})"></div>`; }).join('')}</div>
          ${pe.del.some((a) => a.desde && a.desde < y0) || pe.del.some((a) => a.hasta && a.hasta > y1) ? `<div class="small text-body-secondary d-flex justify-content-between">${pe.del.some((a) => a.desde && a.desde < y0) ? `<span>← desde ${Math.min(...pe.del.filter((a) => a.desde).map((a) => Number(a.desde.slice(0, 4))))}</span>` : '<span></span>'}${pe.del.some((a) => a.hasta && a.hasta > y1) ? `<span>sigue hasta ${Math.max(...pe.del.filter((a) => a.hasta).map((a) => Number(a.hasta.slice(0, 4))))} →</span>` : ''}</div>` : ''}`;
        gt.textContent = `Equipo ${anio}`; gs.textContent = `${lista.length} persona(s) · ${lista.filter((p) => p.tipo === 'pm').length} PM · ${lista.filter((p) => p.tipo === 'externo').length} externos · ${lista.filter((p) => p.tipo === 'proveedor').length} proveedores`;
        const cuenta = Object.keys(TIPO).map((k) => lista.filter((p) => p.tipo === k).length);
        V.barras(g, { etiquetas: Object.values(TIPO).map(([l]) => l), series: [{ nombre: 'Personas', datos: cuenta }], fmt: String });
        t.innerHTML = tabla(['', 'Persona', 'Tipo', 'Rol', 'Proyectos', `Asignación ${anio} (Ene → Dic)`], lista.map((pe) => `<tr><td><span class="badge rounded-pill text-bg-${TIPO[pe.tipo][1]}" style="min-width:38px">${esc(ini(pe.nombre))}</span></td><td>${esc(pe.nombre)}</td>
          <td><span class="badge text-bg-${TIPO[pe.tipo][1]} bg-opacity-75">${TIPO[pe.tipo][0]}</span></td><td class="small">${esc([...pe.roles].join(', ') || '—')}</td>
          <td class="small">${[...new Set(pe.del.map((a) => a.proyecto_id))].map((id) => `<a href="/staff/proyectos.html#p=${id}" class="badge text-bg-light border text-decoration-none">${esc(P.get(id)?.codigo || '')}</a>`).join(' ')}</td><td>${linea(pe)}</td></tr>`));
        return;
      }
      const ents = ej.entregables.filter((x) => ids.has(x.proyecto_id));
      const porP = new Map();
      for (const x of ents) { if (!porP.has(x.proyecto_id)) porP.set(x.proyecto_id, { total: 0, aprob: 0, cumple: 0, no: 0, sin: 0 }); const o = porP.get(x.proyecto_id); o.total += x.n; if (x.estado === 'aprobado') o.aprob += x.n; if (x.calidad === 'cumple') o.cumple += x.n; else if (x.calidad === 'no_cumple') o.no += x.n; else o.sin += x.n; }
      const suma = (fn) => ents.filter(fn).reduce((s, x) => s + x.n, 0);
      if (sub === 'entregables') {
        gt.textContent = 'Entregables por fase: total vs. aprobados'; gs.textContent = `${suma(() => true)} entregables · ${suma((x) => x.estado === 'aprobado')} aprobados · ${suma((x) => x.estado === 'en_revision')} en revisión`;
        V.barras(g, { etiquetas: Object.values(PM.FASES), series: [{ nombre: 'Total', datos: Object.keys(PM.FASES).map((fz) => suma((x) => x.fase === fz)), color: '#94a3b8' }, { nombre: 'Aprobados', datos: Object.keys(PM.FASES).map((fz) => suma((x) => x.fase === fz && x.estado === 'aprobado')), color: '#16a34a' }], fmt: String });
        const faltan = base.map((r) => ({ r, o: porP.get(r.id) })).filter((x) => x.o && x.o.total > x.o.aprob).sort((a, b) => (b.o.total - b.o.aprob) - (a.o.total - a.o.aprob));
        t.innerHTML = '<h3 class="h6">Proyectos a los que les faltan entregables</h3>' + tabla(['Proyecto', 'Plataforma', 'PM', 'Estado', 'Aprobados', 'Le faltan'], faltan.map(({ r, o }) => { const n = o.total - o.aprob; return `<tr><td>${proy(r)}</td><td>${esc(r.plataforma || '—')}</td><td>${pms(r)}</td><td>${estado(r)}</td>
          <td data-order="${o.aprob / o.total}"><div class="d-flex gap-2 align-items-center">${barra(Math.round((o.aprob / o.total) * 100), '#16a34a')}<span class="small text-nowrap">${o.aprob}/${o.total}</span></div></td>
          <td data-order="${n}"><span class="badge rounded-pill text-bg-${n >= 3 ? 'danger' : n === 2 ? 'warning' : 'secondary'}">${n === 1 ? 'Le falta 1' : `Le faltan ${n}`}</span></td></tr>`; }));
        return;
      }
      // Calidad
      gt.textContent = 'Calidad de los entregables'; gs.textContent = 'Revisión contra los criterios de aceptación';
      V.dona(g, [{ nombre: 'Cumple', valor: suma((x) => x.calidad === 'cumple'), color: '#16a34a' }, { nombre: 'No cumple', valor: suma((x) => x.calidad === 'no_cumple'), color: '#dc2626' }, { nombre: 'Sin revisar', valor: suma((x) => !['cumple', 'no_cumple'].includes(x.calidad)), color: '#94a3b8' }], { centro: 'Entregables', fmt: String });
      const filas = base.map((r) => ({ r, o: porP.get(r.id) })).filter((x) => x.o && (x.o.cumple || x.o.no)).map((x) => ({ ...x, cal: Math.round((x.o.cumple / (x.o.cumple + x.o.no)) * 100) })).sort((a, b) => a.cal - b.cal);
      t.innerHTML = tabla(['Proyecto', 'Plataforma', 'PM', 'Estado', '>Cumplen', '>No cumplen', '>Sin revisar', 'Calificación', 'Revisión'], filas.map(({ r, o, cal }) => `<tr><td>${proy(r)}</td><td>${esc(r.plataforma || '—')}</td><td>${pms(r)}</td><td>${estado(r)}</td>
        <td class="text-end text-success">${o.cumple}</td><td class="text-end ${o.no ? 'text-danger fw-semibold' : ''}">${o.no}</td><td class="text-end text-body-secondary">${o.sin}</td>
        <td data-order="${cal}"><div class="d-flex gap-2 align-items-center">${barra(cal, cal >= 80 ? '#16a34a' : cal >= 60 ? '#d97706' : '#dc2626')}<span class="small">${cal}%</span></div></td>
        <td>${cal >= 80 && !o.no ? '<span class="badge text-bg-success">Buena</span>' : '<span class="badge text-bg-danger">Revisar</span>'}</td></tr>`));
    }
    pintar();
  }
  window.PMAreas = { montar };
})();
