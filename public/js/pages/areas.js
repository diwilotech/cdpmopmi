// Seguimiento de proyectos: una sola vista con filtros (plataforma, año, PM, búsqueda) y cuatro vistas:
//   Avance (presupuestado vs. ejecutado del año; proyectos agrupados por PM — un proyecto puede tener varios PM y sale con cada uno)
//   Equipo (PM, internos, externos y proveedores en el año) · Entregables (entregables y documentos que faltan)
//   Calidad (calificación de los documentos 0–100 y revisión de los entregables contra sus criterios de aceptación).
// Las páginas ocultas de Control, Cierre y Documentación abren esta misma vista.
(function () {
  const { api, esc } = window.App;
  const C = window.App.Crud;
  const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const ETAPAS = [['ideacion', 'Ideación'], ['factibilidad', 'Factibilidad'], ['desarrollo', 'Desarrollo'], ['cierre', 'Cierre']];
  const TONO = { borrador: 'secondary', ideacion: 'info', factibilidad: 'primary', desarrollo: 'primary', escalamiento: 'primary', cierre: 'warning', pausa: 'warning', cancelado: 'danger', terminado: 'success' };
  const f = JSON.parse(sessionStorage.getItem('pm_areas') || 'null') || { anio: String(new Date().getFullYear()), plat: '', pm: '', q: '' };
  const barra = (v, color = 'var(--dw-p)') => `<div class="progress" style="height:7px;min-width:70px" role="progressbar" aria-valuenow="${v ?? 0}" aria-valuemin="0" aria-valuemax="100"><div class="progress-bar" style="width:${Math.min(100, v ?? 0)}%;background:${color}"></div></div>`;
  const pct = (v) => (v == null ? '—' : `${v}%`);
  const tono = (v) => (v == null ? '' : v >= 90 ? 'text-success' : v >= 70 ? 'text-warning-emphasis' : 'text-danger');
  const ini = (n) => { const w = String(n || '').split('@')[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean); return !w.length ? '???' : w.length >= 3 ? w[0][0] + w[1][0] + w[2][0] : w.length === 2 ? (w[0][0] + w[1].slice(0, 2)).padEnd(3, 'X') : w[0].slice(0, 3).padEnd(3, 'X'); };
  const pms = (r) => (r.pms.length ? r.pms.map((p) => `<span class="badge rounded-pill text-bg-light border" title="${esc(p.nombre)}">${esc(p.iniciales || ini(p.nombre))}</span>`).join(' ') : '<span class="text-danger small">Sin PM</span>');
  const proy = (r) => `<a href="/staff/proyectos.html#p=${r.id}" class="text-decoration-none"><b>${esc(r.codigo)}</b></a> <span class="small">${esc(r.nombre)}</span>`;
  // Un proyecto cuenta en un año si ese año está entre su inicio y su fin (o es su año)
  const enAnio = (r, a) => { if (!a) return true; const y = Number(a), i = Number(String(r.fecha_inicio || '').slice(0, 4)) || r.anio, fn = Number(String(r.fecha_fin || '').slice(0, 4)) || i; return i ? i <= y && y <= fn : r.anio === y; };

  async function montar(me) {
    const view = document.querySelector('[data-view]'), seg = document.querySelector('[data-seg]');
    const activos = new Set(me.modules.map((m) => m.id));
    const V = await PM.viz();
    view.innerHTML = '<div data-sk></div>'; V?.esqueleto(view.querySelector('[data-sk]'), 3);
    const [d, fc, ej] = await Promise.all([api('/api/proyectos/listado'), api('/api/proyectos/flujo-caja').then((x) => x.rows).catch(() => []),
      activos.has('ejecucion') ? api('/api/ejecucion/resumen').catch(() => null) : null]);
    let sub = sessionStorage.getItem('pm_areas_sub') || 'avance';
    const plataEstado = (r) => `<div class="small fw-semibold">${esc(r.plataforma || 'Sin plataforma')}</div><span class="badge rounded-pill text-bg-${TONO[r.estado_flujo]}">${esc(d.estados[r.estado_flujo])}</span>`;
    const anios = [...new Set([...d.filtros.anios, new Date().getFullYear()])].sort((a, b) => b - a);
    if (seg) seg.hidden = true;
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
      const estado = (r) => `<span class="badge rounded-pill text-bg-${TONO[r.estado_flujo]}">${esc(d.estados[r.estado_flujo])}</span>`;
      const anio = f.anio || String(new Date().getFullYear());

      const subEl = view.querySelector('[data-sub]');
      subEl.hidden = !ej;
      if (!subEl.hidden) {
        subEl.innerHTML = [['avance', 'Avance', 'bi-graph-up'], ['equipo', 'Equipo', 'bi-people'], ['entregables', 'Entregables', 'bi-file-earmark-check'], ['calidad', 'Calidad', 'bi-patch-check']]
          .map(([k, l, i]) => `<button type="button" class="btn btn-sm ${sub === k ? 'btn-primary' : 'btn-outline-primary'}" data-s="${k}" aria-pressed="${sub === k}"><i class="bi ${i} me-1"></i>${l}</button>`).join('');
        subEl.onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; sub = b.dataset.s; sessionStorage.setItem('pm_areas_sub', sub); pintar(); };
      }
      if (ej && sub !== 'avance') return ejecucionSub(base, anio, { g, t, gt, gs, estado });
      // Avance: gráfica del año para todos los proyectos filtrados y, debajo, los proyectos agrupados por PM
      const rs = base.filter((r) => r.estado_flujo !== 'borrador');
      const ids = new Set(rs.map((r) => r.id)), mes = (m, campo) => fc.filter((x) => ids.has(x.proyecto_id) && x.mes === `${anio}-${String(m + 1).padStart(2, '0')}`).reduce((s, x) => s + (x[campo] || 0), 0);
      const P = MESES.map((_, m) => mes(m, 'presupuesto')), E = MESES.map((_, m) => mes(m, 'ejecutado'));
      const tp = P.reduce((s, x) => s + x, 0), te = E.reduce((s, x) => s + x, 0);
      gt.textContent = `Avance ${anio}: presupuestado vs. ejecutado`; gs.textContent = `Ejecutado ${C.money(te)} de ${C.money(tp)} presupuestado (${tp ? Math.round((te / tp) * 100) : 0}%) · ${rs.length} proyecto(s)`;
      V.barras(g, { etiquetas: MESES, series: [{ nombre: 'Presupuestado', datos: P }, { nombre: 'Ejecutado', datos: E, color: '#F472B6' }], fmt: C.money });
      t.innerHTML = porPM(rs, (r, pm) => {
        const pe = r.bac ? Math.round((r.ac / r.bac) * 100) : 0, otros = r.pms.filter((p) => p.id !== pm);
        return `<tr><td>${proy(r)}${otros.length ? `<div class="small text-body-secondary">con ${otros.map((p) => esc(p.iniciales || p.nombre)).join(', ')}</div>` : ''}</td>
          <td>${plataEstado(r)}</td>
          <td class="text-end text-nowrap"><div>${C.money(r.bac)}</div><div class="small ${r.sobrecosto ? 'text-danger fw-semibold' : 'text-body-secondary'}">${C.money(r.ac)} ejecutado</div></td>
          <td style="min-width:170px"><div class="d-flex gap-2 align-items-center">${barra(pe, pe > 100 ? '#dc2626' : '#F472B6')}<span class="small">${pe}%</span></div>
            <div class="small text-body-secondary mt-1">Avance real ${pct(r.avance)} · plan ${pct(r.avance_plan)}</div></td></tr>`;
      }, ['Proyecto', 'Plataforma · estado', '>Presupuesto · ejecutado', 'Ejecución del presupuesto · avance'],
      (xs) => { const b = xs.reduce((s, r) => s + (r.bac || 0), 0), a = xs.reduce((s, r) => s + (r.ac || 0), 0); return `${C.money(a)} de ${C.money(b)} ejecutado`; });
    }

    // Tarjeta por PM con sus proyectos (un proyecto con varios PM aparece con cada uno); al final, los que no tienen PM
    function porPM(rs, fila, cab, resumen) {
      if (!rs.length) return '<div class="dw-card text-center text-body-secondary py-4">Ningún proyecto con estos filtros.</div>';
      const grupos = new Map();
      for (const r of rs) for (const p of (r.pms.length ? r.pms : [{ id: '', nombre: 'Sin PM' }])) {
        if (f.pm && p.id !== f.pm) continue;
        if (!grupos.has(p.id)) grupos.set(p.id, { nombre: p.nombre, iniciales: p.iniciales, rows: [] });
        grupos.get(p.id).rows.push(r);
      }
      return [...grupos.entries()].sort((a, b) => (a[0] === '' ? 1 : 0) - (b[0] === '' ? 1 : 0) || b[1].rows.length - a[1].rows.length).map(([id, gr]) => `<div class="dw-card p-0 mb-3">
        <div class="d-flex flex-wrap align-items-center gap-2 px-3 py-2 border-bottom"><span class="badge rounded-pill ${id ? 'text-bg-primary' : 'text-bg-danger'}" style="min-width:38px">${esc(id ? gr.iniciales || ini(gr.nombre) : '—')}</span>
          <b>${esc(gr.nombre)}</b><span class="small text-body-secondary">${gr.rows.length} proyecto(s)</span><span class="small ms-auto">${resumen(gr.rows)}</span></div>
        <div class="table-responsive-md"><table class="table dw-table align-middle mb-0" data-dt="off"><thead><tr>${cab.map((x) => `<th${x.startsWith('>') ? ' class="text-end"' : ''}>${x.replace(/^>/, '')}</th>`).join('')}</tr></thead>
        <tbody>${gr.rows.map((r) => fila(r, id)).join('')}</tbody></table></div></div>`).join('');
    }
    // ---------- Ejecución: Equipo · Entregables · Calidad ----------
    function ejecucionSub(base, anio, { g, t, gt, gs, estado }) {
      const tabla = (cab, filas) => (filas.length ? `<div class="dw-card p-0"><div class="table-responsive-md"><table class="table dw-table align-middle mb-0"><thead><tr>${cab.map((x) => `<th${x.startsWith('>') ? ' class="text-end"' : ''}>${x.replace(/^>/, '')}</th>`).join('')}</tr></thead><tbody>${filas.join('')}</tbody></table></div></div>`
        : '<div class="dw-card text-center text-body-secondary py-4">Ningún proyecto con estos filtros.</div>');
      const ids = new Set(base.map((r) => r.id)), P = new Map(d.rows.map((r) => [r.id, r]));
      if (sub === 'equipo') {
        // Una fila por persona: PM (usuario de la app) o integrante del equipo (interno, externo o proveedor), con sus asignaciones del año
        const TIPO = { pm: ['PM interno', 'primary'], interno: ['Interno', 'info'], externo: ['Externo', 'warning'], proveedor: ['Proveedor', 'secondary'] };
        // Un PM que además figura en el equipo del proyecto es una sola persona (se une por correo o nombre)
        const norm = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        const pmKey = new Map(); for (const x of ej.equipo) if (x.tipo === 'pm') { if (x.correo) pmKey.set(norm(x.correo), x.user_id); pmKey.set(norm(x.nombre), x.user_id); }
        const personas = new Map();
        for (const x of ej.equipo.filter((y) => ids.has(y.proyecto_id))) {
          const uid = x.tipo === 'pm' ? x.user_id : pmKey.get(norm(x.correo)) || pmKey.get(norm(x.nombre));
          const k = uid ? `pm:${uid}` : `r:${norm(x.correo || x.nombre)}`;
          if (!personas.has(k)) personas.set(k, { nombre: x.nombre, iniciales: x.iniciales, tipo: uid ? 'pm' : x.tipo, roles: new Set(), asig: [] });
          if (x.iniciales) personas.get(k).iniciales = x.iniciales;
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
        t.innerHTML = tabla(['Persona', 'Tipo', 'Rol', `Asignación ${anio} (Ene → Dic)`], lista.map((pe) => `<tr><td>${esc(pe.nombre)}</td>
          <td><span class="badge text-bg-${TIPO[pe.tipo][1]}">${TIPO[pe.tipo][0]}</span><div class="small fw-bold mt-1" style="letter-spacing:.05em">${esc(pe.iniciales || ini(pe.nombre))}</div></td>
          <td class="small">${esc([...pe.roles].join(', ') || (pe.tipo === 'pm' ? 'PM' : '—'))}</td><td>${linea(pe)}</td></tr>`));
        return;
      }
      const ents = ej.entregables.filter((x) => ids.has(x.proyecto_id));
      const porP = new Map();
      for (const x of ents) { if (!porP.has(x.proyecto_id)) porP.set(x.proyecto_id, { total: 0, aprob: 0, cumple: 0, no: 0, sin: 0 }); const o = porP.get(x.proyecto_id); o.total += x.n; if (x.estado === 'aprobado') o.aprob += x.n; if (x.calidad === 'cumple') o.cumple += x.n; else if (x.calidad === 'no_cumple') o.no += x.n; else o.sin += x.n; }
      const suma = (fn) => ents.filter(fn).reduce((s, x) => s + x.n, 0);
      // Documentos de la metodología por etapa (lo que antes era «Documentación»): requeridos por la PMO vs. cargados
      const lineas = ETAPAS.map(([k]) => k);
      const docReq = (r) => lineas.reduce((s, k) => s + (d.requeridos[k] || 0), 0), docN = (r) => lineas.reduce((s, k) => s + Math.min(r.docs[k]?.n || 0, d.requeridos[k] || Infinity), 0);
      if (sub === 'entregables') {
        gt.textContent = 'Entregables por fase: total vs. aprobados'; gs.textContent = `${suma(() => true)} entregables · ${suma((x) => x.estado === 'aprobado')} aprobados · ${suma((x) => x.estado === 'en_revision')} en revisión · documentos de la metodología: ${base.reduce((s, r) => s + docN(r), 0)} de ${base.reduce((s, r) => s + docReq(r), 0)}`;
        V.barras(g, { etiquetas: Object.values(PM.FASES), series: [{ nombre: 'Total', datos: Object.keys(PM.FASES).map((fz) => suma((x) => x.fase === fz)), color: '#94a3b8' }, { nombre: 'Aprobados', datos: Object.keys(PM.FASES).map((fz) => suma((x) => x.fase === fz && x.estado === 'aprobado')), color: '#16a34a' }], fmt: String });
        const faltan = base.map((r) => { const o = porP.get(r.id) || { total: 0, aprob: 0 }; const fe = o.total - o.aprob, fd = Math.max(0, docReq(r) - docN(r)); return { r, o, fe, fd, n: fe + fd }; }).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
        t.innerHTML = '<h3 class="h6">Proyectos a los que les faltan entregables o documentos</h3>' + tabla(['Proyecto', 'PM', 'Plataforma · estado', 'Documentos por etapa · entregables aprobados', 'Le faltan'], faltan.map(({ r, o, fe, fd, n }) => `<tr><td>${proy(r)}</td><td>${pms(r)}</td><td>${plataEstado(r)}</td>
          <td><div class="small text-nowrap">${ETAPAS.map(([k, l]) => { const req = d.requeridos[k] || 0, nn = Math.min(r.docs[k]?.n || 0, req); return req ? `<span class="badge ${nn >= req ? 'text-bg-success' : 'text-bg-light border'} me-1" title="${l}">${l.slice(0, 3)} ${nn}/${req}</span>` : ''; }).join('')}</div>
            ${o.total ? `<div class="d-flex gap-2 align-items-center mt-1" title="Entregables aprobados">${barra(Math.round((o.aprob / o.total) * 100), '#16a34a')}<span class="small text-nowrap">${o.aprob}/${o.total} entregables</span></div>` : '<div class="small text-body-secondary mt-1">Sin entregables</div>'}</td>
          <td data-order="${n}"><span class="badge rounded-pill text-bg-${n >= 3 ? 'danger' : n === 2 ? 'warning' : 'secondary'}" title="${fe} entregable(s) · ${fd} documento(s)">${n === 1 ? 'Le falta 1' : `Le faltan ${n}`}</span></td></tr>`));
        return;
      }
      // Calidad (PMI «Controlar la calidad»): revisar que lo entregado cumpla sus criterios de aceptación.
      // Aquí: la calificación (0–100) que la PMO da a cada documento de la metodología y la revisión de los entregables (cumple / no cumple).
      const banda = (v) => (v == null ? 'sin' : v >= 80 ? 'buena' : v >= 60 ? 'media' : 'baja');
      const filas = base.map((r) => { const o = porP.get(r.id) || { cumple: 0, no: 0, sin: 0 }; const cal = r.metodo ?? null; const ndocs = lineas.reduce((s, k) => s + (r.docs[k]?.n || 0), 0); return { r, o, cal, ndocs }; })
        .filter((x) => x.ndocs || x.o.cumple || x.o.no);
      gt.textContent = 'Calidad: calificación de los documentos y revisión de los entregables';
      gs.textContent = 'Calidad = que lo entregado cumpla lo que se pidió (criterios de aceptación). Buena ≥ 80 · Media 60–79 · Baja < 60';
      V.dona(g, [['buena', 'Buena (≥ 80)', '#16a34a'], ['media', 'Media (60–79)', '#d97706'], ['baja', 'Baja (< 60)', '#dc2626'], ['sin', 'Sin calificar', '#94a3b8']].map(([k, nombre, color]) => ({ nombre, color, valor: filas.filter((x) => banda(x.cal) === k).length })), { centro: 'Proyectos', fmt: String });
      t.innerHTML = tabla(['Proyecto', 'PM', 'Plataforma · estado', 'Calificación por etapa', 'Calificación · revisión'], filas.sort((a, b) => (a.cal ?? 101) - (b.cal ?? 101)).map(({ r, o, cal }) => {
        const revisar = (cal != null && cal < 80) || o.no > 0;
        return `<tr><td>${proy(r)}</td><td>${pms(r)}</td><td>${plataEstado(r)}</td>
          <td><div class="small text-nowrap">${ETAPAS.map(([k, l]) => { const x = r.docs[k]; return `<span class="badge ${x ? (x.prom >= 80 ? 'text-bg-success' : x.prom >= 60 ? 'text-bg-warning' : 'text-bg-danger') : 'text-bg-light border text-body-secondary'} me-1" title="${l}">${l.slice(0, 3)} ${x ? `${x.prom}%` : '—'}</span>`; }).join('')}</div>
            ${o.no ? `<div class="small text-danger fw-semibold mt-1">${o.no} entregable(s) no cumplen</div>` : ''}</td>
          <td data-order="${cal ?? -1}" style="min-width:160px">${cal != null ? `<div class="d-flex gap-2 align-items-center">${barra(cal, cal >= 80 ? '#16a34a' : cal >= 60 ? '#d97706' : '#dc2626')}<span class="small">${cal}%</span></div>` : '<span class="small text-body-secondary">Sin calificar</span>'}
            <div class="mt-1">${revisar ? '<span class="badge text-bg-danger">Revisar</span>' : cal != null ? '<span class="badge text-bg-success">Buena</span>' : '<span class="badge text-bg-light border">Pendiente</span>'}</div></td></tr>`; }));
    }
    pintar();
  }
  window.PMAreas = { montar };
})();
