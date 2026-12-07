// 4. Control: indicadores (valor ganado y salud), riesgos (matriz), control de cambios y auditorías.
DW.ready.then(async (me) => {
  if (!me.pageAllowed) return;
  const { api, esc } = window.App;
  const C = window.App.Crud;
  const view = document.querySelector('[data-view]'), seg = document.querySelector('[data-seg]');
  const V = await PM.viz();
  let modo = 'indicadores';
  view.innerHTML = '<div data-sel></div><div data-cuerpo></div>';
  const cuerpo = view.querySelector('[data-cuerpo]');
  let pid = await PM.selector(view.querySelector('[data-sel]'), { todos: true, onChange: (id) => { pid = id; pintar(); } });
  C.seg(seg, [['indicadores', 'Indicadores'], ['riesgos', 'Riesgos'], ['cambios', 'Cambios'], ['auditorias', 'Auditorías']], (k) => { modo = k; pintar(); }, modo);

  async function pintar() {
    cuerpo.innerHTML = '<div data-sk></div>'; V?.esqueleto(cuerpo.querySelector('[data-sk]'), 3);
    const L = await PM.lista();
    const P = pid ? L.proyectos.find((p) => p.id === pid) : null;
    const opt = { proyectoId: pid, editable: !!P?.editable && !me.business.readOnly, onChanged: pintar };
    const t = await api(`/api/control/tablero${pid ? `?proyecto=${pid}` : ''}`);
    if (modo === 'indicadores') {
      const act = t.indicadores.filter((x) => ['aprobado', 'en_ejecucion', 'en_pausa'].includes(x.estado));
      const s = (f) => act.reduce((a, x) => a + (x[f] || 0), 0);
      const pv = s('pv'), ev = s('ev'), ac = s('ac');
      cuerpo.innerHTML = `<div data-k></div><div class="dv-g"><div class="dv-p"><h3>Valor ganado</h3><div class="sub">PV planeado · EV ganado · AC costo real, a hoy</div><div data-b></div></div>
        <div class="dv-p"><h3>Alertas de control</h3><div class="sub">${t.alertas.length} alerta(s)</div><div data-al></div></div></div>
        <div class="dw-card p-0 p-md-2"><div class="table-responsive-md"><table class="table dw-table align-middle mb-0"><thead><tr><th>Proyecto</th><th>Salud</th><th>Avance real / plan</th><th>SPI</th><th>CPI</th><th>Ejecutado / BAC</th><th>EAC</th><th>Riesgos altos</th></tr></thead>
        <tbody>${t.indicadores.map((x) => `<tr><td class="dw-td-main" data-label="Proyecto"><a class="text-decoration-none" href="/staff/proyectos.html#p=${x.id}"><b>${esc(x.codigo)}</b></a> ${esc(x.nombre)}</td><td data-label="Salud">${PM.semaforo(x)}</td>
          <td data-label="Avance">${PM.pct(x.avance_real)} / ${PM.pct(x.avance_plan)}</td><td data-label="SPI" class="${x.spi != null && x.spi < 0.9 ? 'text-danger fw-semibold' : ''}">${PM.ratio(x.spi)}</td><td data-label="CPI" class="${x.cpi != null && x.cpi < 0.9 ? 'text-danger fw-semibold' : ''}">${PM.ratio(x.cpi)}</td>
          <td data-label="Ejecutado">${PM.money(x.ac)} / ${PM.money(x.bac)}</td><td data-label="EAC">${PM.money(x.eac)}</td><td data-label="Riesgos altos">${x.riesgos_altos || 0}</td></tr>`).join('')}</tbody></table></div></div>
        <p class="small text-body-secondary mt-2">SPI = avance real ÷ avance planeado (menos de 1 = atrasado). CPI = valor ganado ÷ costo real (menos de 1 = sobrecosto). EAC = costo estimado al terminar.</p>`;
      V.kpis(cuerpo.querySelector('[data-k]'), [{ titulo: 'SPI del portafolio', valor: PM.ratio(pv ? ev / pv : null), detalle: 'Cronograma', icono: 'bi-clock-history', tono: pv && ev / pv < 0.9 ? 'mal' : 'ok' },
        { titulo: 'CPI del portafolio', valor: PM.ratio(ac ? ev / ac : null), detalle: 'Costo', icono: 'bi-cash-coin', tono: ac && ev / ac < 0.9 ? 'mal' : 'ok' },
        { titulo: 'Cambios por decidir', valor: String(t.cambios.filter((x) => ['solicitado', 'en_analisis'].includes(x.estado)).reduce((a, x) => a + x.n, 0)), icono: 'bi-arrow-left-right' },
        { titulo: 'Auditorías con hallazgos', valor: String(t.auditorias.find((x) => x.estado === 'con_hallazgos')?.n || 0), icono: 'bi-clipboard-check' }]);
      V.barras(cuerpo.querySelector('[data-b]'), { etiquetas: ['PV planeado', 'EV ganado', 'AC real'], series: [{ nombre: 'Valor', datos: [pv, ev, ac] }], fmt: PM.money });
      cuerpo.querySelector('[data-al]').innerHTML = PM.alertasHtml(t.alertas.slice(0, 10));
    } else if (modo === 'riesgos') {
      cuerpo.innerHTML = `<div class="dv-g"><div class="dv-p"><h3>Matriz de riesgos</h3><div class="sub">Amenazas abiertas por probabilidad e impacto</div><div data-m></div></div>
        <div class="dv-p"><h3>Riesgos por estado</h3><div class="sub">Ciclo de tratamiento</div><div data-e></div></div></div><div data-t></div>`;
      PM.matriz(cuerpo.querySelector('[data-m]'), t.matriz);
      V.dona(cuerpo.querySelector('[data-e]'), t.riesgos_por_estado.map((x, i) => ({ nombre: PM.T_RIESGO[x.estado][0], valor: x.n, color: ['#94a3b8', '#4f46e5', '#dc2626', '#16a34a'][i] })), { centro: 'Riesgos', fmt: String });
      await PM.tabla(cuerpo.querySelector('[data-t]'), 'riesgos', opt);
    } else if (modo === 'cambios') {
      const tot = (e) => t.cambios.find((x) => x.estado === e) || { n: 0, costo: 0, dias: 0 };
      cuerpo.innerHTML = '<div data-k></div><div data-t></div>';
      V.kpis(cuerpo.querySelector('[data-k]'), [{ titulo: 'Por decidir', valor: String(tot('solicitado').n + tot('en_analisis').n), icono: 'bi-hourglass-split', tono: 'aviso' },
        { titulo: 'Aprobados', valor: String(tot('aprobado').n + tot('implementado').n), detalle: `${PM.money(tot('aprobado').costo + tot('implementado').costo)} · ${tot('aprobado').dias + tot('implementado').dias} días`, icono: 'bi-check2-circle' },
        { titulo: 'Rechazados', valor: String(tot('rechazado').n), icono: 'bi-x-circle' }]);
      await PM.tabla(cuerpo.querySelector('[data-t]'), 'cambios', opt);
      if (!me.canManage) cuerpo.insertAdjacentHTML('afterbegin', '<p class="small text-body-secondary">El PM solicita el cambio; el propietario o un administrador (comité de cambios) lo aprueba o rechaza.</p>');
    } else await PM.tabla(cuerpo, 'auditorias', opt);
  }
  pintar();
});
