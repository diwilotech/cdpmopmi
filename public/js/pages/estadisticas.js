// Estadísticas de la PMO (como el «Panel de control» y la vista de PMs del programa original), dentro de Proyectos:
//   Desempeño: método, costo y tiempo por plataforma y por PM, desempeño global, distribución por plataforma,
//              distribución estratégica (Transformar · Fortalecer · Crecer) y por tipo de inversión.
//   Costos:    flujo de caja del CAPEX, GCAPEX y OPEX (presupuesto vs. ejecutado) por mes, trimestre, semestre o año.
(function () {
  const { api, esc } = window.App;
  const C = window.App.Crud;
  const TIPOS = [['capex', 'CAPEX', '#F59E0B'], ['gcapex', 'GCAPEX', '#14B8A6'], ['opex', 'OPEX', '#8B5CF6']];
  const PALETA = ['#0047AB', '#DC143C', '#E0B000', '#38BDF8', '#228B22', '#86EFAC', '#7C3AED', '#F472B6'];
  const COL_DIST = { Transformar: '#556B2F', Fortalecer: '#64748b', Crecer: '#16a34a' };
  const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const filtros = JSON.parse(sessionStorage.getItem('pm_estad') || 'null') || { anio: String(new Date().getFullYear()), pm: '', plat: '', periodo: 'trimestre' };
  for (const k of ['anio', 'pm', 'plat']) filtros[k] = PM.arr(filtros[k]);
  const guardarF = () => sessionStorage.setItem('pm_estad', JSON.stringify(filtros));
  const prom = (arr) => { const v = arr.filter((x) => x != null); return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null; };
  const pct = (v) => (v == null ? '—' : `${v}%`);
  const tono = (v) => (v == null ? '' : v >= 90 ? 'text-success' : v >= 70 ? 'text-warning-emphasis' : 'text-danger');
  const st = document.createElement('style');
  st.textContent = `.pe-f{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center}.pe-f .input-group{width:auto}
.pe-g3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:12px}@media(max-width:900px){.pe-g3{grid-template-columns:1fr}}`;
  document.head.appendChild(st);

  async function base(view, extra = '') {
    const V = await PM.viz();
    view.innerHTML = '<div data-sk></div>'; V?.esqueleto(view.querySelector('[data-sk]'), 3);
    const d = await api('/api/proyectos/listado');
    const anios = [...new Set([...d.filtros.anios, new Date().getFullYear()])].sort((a, b) => b - a);
    view.innerHTML = `<div class="dw-card mb-3"><div class="pe-f">
      ${PM.multi('anio', 'bi-calendar', 'Años', 'Todos', anios.map((a) => [a, a]), filtros.anio)}
      ${PM.multi('pm', 'bi-person', 'PMs', 'Todos', d.filtros.pms.map((p) => [p.id, p.nombre]), filtros.pm)}
      ${PM.multi('plat', 'bi-diagram-3', 'Plataformas', 'Todas', d.filtros.plataformas.map((p) => [p.id, p.nombre]), filtros.plat)}
      ${extra}</div></div><div data-c></div>`;
    for (const k of ['periodo']) { const el = view.querySelector(`[data-f="${k}"]`); if (el) el.value = filtros[k] || ''; }
    return { V, d, cuerpo: view.querySelector('[data-c]') };
  }
  const filtrar = (rows) => rows.filter((r) => PM.enSel(filtros.anio, r.anio) && pmOk(r) && PM.enSel(filtros.plat, r.plataforma_id));
  const pmOk = (r) => !filtros.pm.length || r.pms.some((p) => filtros.pm.includes(String(p.id)));
  const alCambiar = (view, fn) => { view.querySelectorAll('[data-f]').forEach((s) => s.addEventListener('change', () => { filtros[s.dataset.f] = s.value; guardarF(); fn(); })); PM.multiBind(view, (k, v) => { filtros[k] = v; guardarF(); fn(); }); };

  // ---------- Desempeño ----------
  async function desempeno(view) {
    const { V, d, cuerpo } = await base(view);
    const pintar = () => {
      const todos = filtrar(d.rows).filter((r) => r.estado_flujo !== 'cancelado');
      const med = todos.filter((r) => r.medible);   // solo los que ya tienen cronograma, costos o documentos
      const grupo = (clave) => { const m = new Map(); for (const r of med) for (const k of clave(r)) { if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return [...m].map(([k, rs]) => ({ k, n: rs.length, metodo: prom(rs.map((r) => r.metodo)), costo: prom(rs.map((r) => r.costo)), tiempo: prom(rs.map((r) => r.tiempo)), global: prom(rs.map((r) => r.global)) })).sort((a, b) => (b.global ?? -1) - (a.global ?? -1)); };
      const porPlat = grupo((r) => [r.plataforma || 'Sin plataforma']);
      const pmInfo = new Map([['', { ini: '—', nombre: 'Sin PM' }]]);
      for (const r of med) for (const p of r.pms) pmInfo.set(p.id, { ini: p.iniciales || p.nombre.slice(0, 3).toUpperCase(), nombre: p.nombre });
      const porPM = grupo((r) => (r.pms.length ? r.pms.map((p) => p.id) : ['']));
      const dist = (campo) => { const m = new Map(); for (const r of todos) { const k = r[campo] || 'Sin dato'; m.set(k, (m.get(k) || 0) + 1); } return [...m].map(([nombre, valor]) => ({ nombre, valor })); };
      if (!todos.length) { cuerpo.innerHTML = '<div data-v></div>'; return V.vacio(cuerpo.querySelector('[data-v]'), { icono: 'bi-graph-up', titulo: 'Sin proyectos con estos filtros', texto: 'Cambia el año, el PM o la plataforma.' }); }
      const ACT = ['ideacion', 'factibilidad', 'desarrollo', 'escalamiento', 'cierre'];
      const fichaPlat = porPlat.map((x) => {
        const rs = todos.filter((r) => (r.plataforma || 'Sin plataforma') === x.k), ms = rs.filter((r) => r.medible && r.global != null);
        const bac = rs.reduce((t, r) => t + (r.bac || 0), 0), ac = rs.reduce((t, r) => t + (r.ac || 0), 0);
        const mejor = ms.slice().sort((p, q) => q.global - p.global)[0], peor = ms.length > 1 ? ms.slice().sort((p, q) => p.global - q.global)[0] : null;
        return { ...x, total: rs.length, act: rs.filter((r) => ACT.includes(r.estado_flujo)).length, ter: rs.filter((r) => r.estado_flujo === 'terminado').length, bor: rs.filter((r) => r.estado_flujo === 'borrador').length,
          bac, ac, avance: prom(rs.filter((r) => ACT.includes(r.estado_flujo)).map((r) => r.avance)), altos: rs.reduce((t, r) => t + (r.riesgos_altos || 0), 0), sobre: rs.filter((r) => r.sobrecosto).length,
          pms: [...new Map(rs.flatMap((r) => r.pms).map((p) => [p.id, p])).values()], mejor, peor };
      });
      const barra = (v) => `<div class="progress mt-1" style="height:6px"><div class="progress-bar ${v == null ? '' : v >= 90 ? 'bg-success' : v >= 70 ? 'bg-warning' : 'bg-danger'}" style="width:${v || 0}%"></div></div>`;
      cuerpo.innerHTML = `<div class="dv-g"><div class="dv-p"><h3>Desempeño por plataforma</h3><div class="sub">Método, costo y tiempo (promedio de sus proyectos)</div><div data-g1></div></div>
          <div class="dv-p"><h3>Desempeño global por plataforma</h3><div class="sub">Calificación ponderada de sus proyectos</div><div data-g2></div></div></div>
        <div class="dsh-h" style="margin:4px 0 10px;font-size:.8rem;text-transform:uppercase;letter-spacing:.05em;color:var(--bs-secondary-color)">Calificación por plataforma <i class="bi bi-info-circle ms-1" title="Una tarjeta por plataforma: calificación global, método/costo/tiempo, dinero, avance y riesgos. Pasa el mouse por cada dato para ver el detalle."></i></div>
        <style>.pe-plat{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px;margin-bottom:16px}
          .pe-pc .mct{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:10px 0}.pe-pc .mct>div{border:1px solid var(--dw-borde,var(--bs-border-color));border-radius:10px;padding:4px 6px;text-align:center;line-height:1.2}
          .pe-pc .mct small{display:block;font-size:.7rem;color:var(--bs-secondary-color)}.pe-pc .fila{display:flex;justify-content:space-between;gap:8px;font-size:.82rem;margin-top:6px}
          .pe-pc .fila span:first-child{color:var(--bs-secondary-color)}.pe-pc [title]{cursor:help}.pe-pc .pie{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}</style>
        <div class="pe-plat">${fichaPlat.map((x) => {
          const ej = x.bac ? Math.round((x.ac / x.bac) * 100) : 0;
          const proy = (p, ic, cls, t) => `<a href="/staff/proyectos.html#p=${p.id}" class="badge rounded-pill text-bg-light border text-decoration-none fw-normal text-truncate" style="max-width:100%" title="${t}: ${esc(p.nombre)} · ${pct(p.global)}"><i class="bi ${ic} ${cls} me-1"></i>${esc(p.nombre.length > 22 ? p.nombre.slice(0, 21) + '…' : p.nombre)} <b>${pct(p.global)}</b></a>`;
          return `<div class="dw-card pe-pc">
            <div class="d-flex justify-content-between align-items-start gap-2"><div style="min-width:0"><div class="fw-semibold text-truncate" title="${esc(x.k)}">${esc(x.k)}</div>
              <div class="small text-body-secondary" title="${x.act} en desarrollo · ${x.ter} terminados${x.bor ? ` · ${x.bor} en borrador` : ''}">${x.total} proyectos · ${x.n} calificados</div></div>
              <div class="text-end" title="Calificación global ponderada de sus proyectos"><div class="fs-4 fw-bold lh-1 ${tono(x.global)}">${pct(x.global)}</div><small class="text-body-secondary">global</small></div></div>
            ${barra(x.global)}
            <div class="mct"><div title="Método: documentos y entregables de la metodología"><small>Método</small><b class="${tono(x.metodo)}">${pct(x.metodo)}</b></div>
              <div title="Costo: ejecutado frente a lo presupuestado"><small>Costo</small><b class="${tono(x.costo)}">${pct(x.costo)}</b></div>
              <div title="Tiempo: avance frente al plan"><small>Tiempo</small><b class="${tono(x.tiempo)}">${pct(x.tiempo)}</b></div></div>
            <div class="fila" title="Presupuesto ${C.money(x.bac)} · ejecutado ${C.money(x.ac)}"><span>Ejecutado</span><b>${C.money(x.ac)} <span class="fw-normal text-body-secondary">(${ej}%)</span></b></div>
            <div class="fila" title="Avance promedio de los proyectos activos"><span>Avance activos</span><b>${pct(x.avance)}</b></div>
            <div class="fila"><span>Riesgos</span>${x.altos ? `<b class="text-danger" title="Riesgos altos abiertos">${x.altos} alto${x.altos > 1 ? 's' : ''}</b>` : '<b class="text-success">Sin altos</b>'}</div>
            ${x.sobre ? `<div class="fila"><span>Sobrecosto</span><b class="text-warning-emphasis">${x.sobre} proyecto${x.sobre > 1 ? 's' : ''}</b></div>` : ''}
            <div class="pie">${x.mejor ? proy(x.mejor, 'bi-trophy', 'text-success', 'Mejor') : ''}${x.peor ? proy(x.peor, 'bi-arrow-down-circle', 'text-danger', 'Por mejorar') : ''}</div>
            ${x.pms.length ? `<div class="d-flex flex-wrap gap-1 mt-2" title="PMs de la plataforma">${x.pms.map((p) => `<span class="badge rounded-pill text-bg-secondary fw-normal" title="${esc(p.nombre)}">${esc(p.iniciales || p.nombre.slice(0, 3).toUpperCase())}</span>`).join('')}</div>` : ''}
          </div>`;
        }).join('')}</div>
        <div class="dv-p mb-3"><h3>Desempeño por PM</h3><div class="sub">Método, costo, tiempo y calificación de los proyectos de cada PM</div><div data-g3></div>
          <table class="table table-sm mb-0 mt-2" data-dt="off"><thead><tr><th>Iniciales</th><th>PM</th><th class="text-end">Proyectos calificados</th><th class="text-end">Calificación del PM</th></tr></thead><tbody>${porPM.map((x) => `<tr><td><span class="badge text-bg-secondary">${esc(pmInfo.get(x.k).ini)}</span></td><td>${esc(pmInfo.get(x.k).nombre)}</td><td class="text-end">${x.n}</td><td class="text-end fw-semibold ${tono(x.global)}">${pct(x.global)}</td></tr>`).join('')}</tbody></table>
          <div class="small text-body-secondary mt-2"><i class="bi bi-info-circle me-1"></i>La calificación de cada proyecto pondera método, costo y tiempo con lo que se escogió al crearlo (p. ej. Tiempo 30 % · Costo 30 % · Método 40 %); la del PM es el promedio de sus proyectos. Los proyectos con «Ninguno» no se califican.</div></div>
        <div class="pe-g3"><div class="dv-p"><h3>Distribución por plataforma</h3><div class="sub">Proyectos</div><div data-d1></div></div>
          <div class="dv-p"><h3>Distribución estratégica</h3><div class="sub">Transformar · Fortalecer · Crecer</div><div data-d2></div></div>
          <div class="dv-p"><h3>Distribución por tipo de inversión</h3><div class="sub">Productividad, radical, capacidad, sostenimiento</div><div data-d3></div></div></div>
        <div class="dw-card p-0"><div class="table-responsive-md"><table class="table dw-table align-middle mb-0"><thead><tr><th>Proyecto</th><th>PMs</th><th>Plataforma · estado</th><th>Ponderación<div class="small fw-normal text-body-secondary">Real obtenido</div></th><th class="text-end">Calificación</th></tr></thead>
          <tbody>${med.map((r) => `<tr><td>${PM.proyCelda(r)}</td><td class="small">${esc(r.pms.map((p) => p.iniciales || p.nombre).join(', ') || '—')}</td><td class="small"><div class="fw-semibold">${esc(r.plataforma || '—')}</div>${esc(d.estados[r.estado_flujo])}</td>
            <td class="small text-nowrap"><div class="fw-semibold">${r.pesos ? ['metodo', 'costo', 'tiempo'].filter((k) => r.pesos[k]).map((k) => `${{ tiempo: 'Tiempo', costo: 'Costo', metodo: 'Método' }[k]} ${r.pesos[k]}%`).join(' · ') || 'No se califica' : '—'}</div><div class="text-body-secondary">Método ${pct(r.metodo)} · Costo ${pct(r.costo)} · Tiempo ${pct(r.tiempo)}</div></td><td class="text-end fw-semibold ${tono(r.global)}">${pct(r.global)}</td></tr>`).join('')}</tbody></table></div></div>`;
      const mct = (arr) => [{ nombre: 'Método', datos: arr.map((x) => x.metodo || 0), color: '#3B82F6' }, { nombre: 'Costo', datos: arr.map((x) => x.costo || 0), color: '#F59E0B' }, { nombre: 'Tiempo', datos: arr.map((x) => x.tiempo || 0), color: '#14B8A6' }];
      const fmt = (v) => `${v}%`;
      V.barras(cuerpo.querySelector('[data-g1]'), { etiquetas: porPlat.map((x) => x.k), series: mct(porPlat), fmt });
      V.barras(cuerpo.querySelector('[data-g2]'), { etiquetas: porPlat.map((x) => x.k), series: [{ nombre: 'Desempeño global', datos: porPlat.map((x) => x.global || 0), color: '#F43F5E' }], fmt });
      V.barras(cuerpo.querySelector('[data-g3]'), { etiquetas: porPM.map((x) => pmInfo.get(x.k).ini), series: [...mct(porPM), { nombre: 'Global', datos: porPM.map((x) => x.global || 0), color: '#F43F5E' }], fmt });
      V.dona(cuerpo.querySelector('[data-d1]'), dist('plataforma').map((x, i) => ({ ...x, color: PALETA[i % PALETA.length] })), { centro: 'Proyectos', fmt: String });
      V.dona(cuerpo.querySelector('[data-d2]'), dist('distribucion').map((x, i) => ({ ...x, color: COL_DIST[x.nombre] || PALETA[(i + 4) % PALETA.length] })), { centro: 'Proyectos', fmt: String });
      V.dona(cuerpo.querySelector('[data-d3]'), dist('tipo_inversion').map((x, i) => ({ ...x, color: ['#008080', '#3CB371', '#E0A800', '#9370DB', '#FF69B4', '#2F4F4F'][i % 6] })), { centro: 'Proyectos', fmt: String });
    };
    alCambiar(view, pintar);
    pintar();
  }

  // ---------- Costos: flujo de caja por periodo ----------
  async function costos(view) {
    const { V, d, cuerpo } = await base(view, `<div class="input-group input-group-sm"><span class="input-group-text"><i class="bi bi-calendar-range me-1"></i>Ver por</span><select class="form-select" data-f="periodo"><option value="mes">Mes</option><option value="trimestre">Trimestre</option><option value="semestre">Semestre</option><option value="anio">Año</option></select></div>`);
    const fc = (await api('/api/proyectos/flujo-caja')).rows;
    const pintar = () => {
      // En costos el año filtra los meses del flujo de caja, no el año de inicio del proyecto
      const ids = new Set(d.rows.filter((r) => pmOk(r) && PM.enSel(filtros.plat, r.plataforma_id)).map((r) => r.id));
      const rows = fc.filter((x) => ids.has(x.proyecto_id) && PM.enSel(filtros.anio, x.mes.slice(0, 4)));
      const per = filtros.periodo || 'trimestre', uno = filtros.anio.length === 1 ? filtros.anio[0] : '';
      const clave = (mes) => { const a = mes.slice(0, 4), m = Number(mes.slice(5, 7)); return per === 'mes' ? mes : per === 'trimestre' ? `${a}-T${Math.ceil(m / 3)}` : per === 'semestre' ? `${a}-S${m <= 6 ? 1 : 2}` : a; };
      const nombre = (k) => (per === 'mes' ? `${MESES[Number(k.slice(5, 7)) - 1]}${uno ? '' : ` ${k.slice(2, 4)}`}` : per === 'anio' ? k : uno ? k.slice(5) : k.replace('-', ' '));
      let claves = [...new Set(rows.map((x) => clave(x.mes)))].sort();
      if (uno && per !== 'anio') claves = per === 'mes' ? MESES.map((_, i) => `${uno}-${String(i + 1).padStart(2, '0')}`) : per === 'trimestre' ? [1, 2, 3, 4].map((q) => `${uno}-T${q}`) : [`${uno}-S1`, `${uno}-S2`];
      const sum = (k, t, campo) => rows.filter((x) => clave(x.mes) === k && (!t || x.tipo === t)).reduce((s, x) => s + (x[campo] || 0), 0);
      const P = claves.map((k) => sum(k, null, 'presupuesto')), E = claves.map((k) => sum(k, null, 'ejecutado'));
      const totP = P.reduce((s, x) => s + x, 0), totE = E.reduce((s, x) => s + x, 0);
      if (!rows.length) { cuerpo.innerHTML = '<div data-v></div>'; return V.vacio(cuerpo.querySelector('[data-v]'), { icono: 'bi-cash-stack', titulo: 'Sin costos registrados con estos filtros', texto: 'Los valores se escriben en el Costo general de cada proyecto (aprobado y ejecutado por mes y tipo de inversión).' }); }
      let acP = 0, acE = 0;
      const platN = new Map(d.rows.map((r) => [r.id, r.plataforma || 'Sin plataforma']));
      const porPlat = [...new Set([...ids].map((i) => platN.get(i)))].map((pl) => ({ pl, p: rows.filter((x) => platN.get(x.proyecto_id) === pl).reduce((s, x) => s + x.presupuesto, 0), e: rows.filter((x) => platN.get(x.proyecto_id) === pl).reduce((s, x) => s + x.ejecutado, 0) })).filter((x) => x.p || x.e);
      cuerpo.innerHTML = `<div class="dv-g"><div class="dv-p"><h3>Flujo de caja · presupuesto vs. ejecutado</h3><div class="sub">${filtros.anio.length ? `${filtros.anio.length > 1 ? 'Años' : 'Año'} ${[...filtros.anio].sort().join(', ')}` : 'Todos los años'} · ejecutado ${C.money(totE)} de ${C.money(totP)} (${totP ? Math.round((totE / totP) * 100) : 0}%)</div><div data-g1></div></div>
          <div class="dv-p"><h3>Acumulado</h3><div class="sub">Cómo avanza el gasto frente a lo aprobado</div><div data-g2></div></div></div>
        <div class="dv-g"><div class="dv-p"><h3>Ejecutado por tipo de inversión</h3><div class="sub">CAPEX · GCAPEX · OPEX</div><div data-g3></div></div>
          <div class="dv-p"><h3>Presupuesto por tipo de inversión</h3><div class="sub">Lo aprobado en cada periodo</div><div data-g4></div></div></div>
        ${porPlat.length > 1 ? '<div class="dv-p mb-3"><h3>Por plataforma</h3><div class="sub">Presupuesto vs. ejecutado del periodo</div><div data-g5></div></div>' : ''}
        <div class="dw-card p-0"><div class="table-responsive"><table class="table table-sm table-bordered align-middle mb-0" data-dt="off"><thead class="table-light"><tr><th rowspan="2">Periodo</th>${TIPOS.map(([, l]) => `<th colspan="2" class="text-center">${l}</th>`).join('')}<th colspan="2" class="text-center">Total</th><th rowspan="2" class="text-end">% Ejec.</th></tr>
          <tr>${[...TIPOS, ['t']].map(() => '<th class="text-end small">Presup.</th><th class="text-end small">Ejec.</th>').join('')}</tr></thead>
          <tbody>${claves.map((k, i) => `<tr><td>${esc(nombre(k))}</td>${TIPOS.map(([t]) => `<td class="text-end">${C.money(sum(k, t, 'presupuesto'))}</td><td class="text-end">${C.money(sum(k, t, 'ejecutado'))}</td>`).join('')}<td class="text-end fw-semibold">${C.money(P[i])}</td><td class="text-end fw-semibold">${C.money(E[i])}</td><td class="text-end">${P[i] ? Math.round((E[i] / P[i]) * 100) : 0}%</td></tr>`).join('')}
            <tr class="fw-bold"><td>Total</td>${TIPOS.map(([t]) => `<td class="text-end">${C.money(rows.filter((x) => x.tipo === t).reduce((s, x) => s + x.presupuesto, 0))}</td><td class="text-end">${C.money(rows.filter((x) => x.tipo === t).reduce((s, x) => s + x.ejecutado, 0))}</td>`).join('')}<td class="text-end">${C.money(totP)}</td><td class="text-end">${C.money(totE)}</td><td class="text-end">${totP ? Math.round((totE / totP) * 100) : 0}%</td></tr></tbody></table></div></div>`;
      const et = claves.map(nombre);
      V.barras(cuerpo.querySelector('[data-g1]'), { etiquetas: et, series: [{ nombre: 'Presupuesto', datos: P }, { nombre: 'Ejecutado', datos: E, color: '#F472B6' }], fmt: C.money });
      V.linea(cuerpo.querySelector('[data-g2]'), { etiquetas: et, series: [{ nombre: 'Presupuesto acumulado', datos: P.map((v) => (acP += v)) }, { nombre: 'Ejecutado acumulado', datos: E.map((v) => (acE += v)), color: '#F472B6' }], fmt: C.money, area: true });
      V.barras(cuerpo.querySelector('[data-g3]'), { etiquetas: et, series: TIPOS.map(([t, l, c]) => ({ nombre: l, datos: claves.map((k) => sum(k, t, 'ejecutado')), color: c })), fmt: C.money, apiladas: true });
      V.barras(cuerpo.querySelector('[data-g4]'), { etiquetas: et, series: TIPOS.map(([t, l, c]) => ({ nombre: l, datos: claves.map((k) => sum(k, t, 'presupuesto')), color: c })), fmt: C.money, apiladas: true });
      if (porPlat.length > 1) V.barras(cuerpo.querySelector('[data-g5]'), { etiquetas: porPlat.map((x) => x.pl), series: [{ nombre: 'Presupuesto', datos: porPlat.map((x) => x.p) }, { nombre: 'Ejecutado', datos: porPlat.map((x) => x.e), color: '#F472B6' }], fmt: C.money });
    };
    alCambiar(view, pintar);
    pintar();
  }

  window.PMEstad = { desempeno, costos };
})();
