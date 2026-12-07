// 5. Cierre y mejora: resultados (actas), lecciones aprendidas, beneficios y evaluación financiera.
DW.ready.then(async (me) => {
  if (!me.pageAllowed) return;
  const { api, esc } = window.App;
  const C = window.App.Crud;
  const view = document.querySelector('[data-view]'), seg = document.querySelector('[data-seg]');
  const V = await PM.viz();
  let modo = 'resultados';
  view.innerHTML = '<div data-sel></div><div data-cuerpo></div>';
  const cuerpo = view.querySelector('[data-cuerpo]');
  let pid = await PM.selector(view.querySelector('[data-sel]'), { todos: true, onChange: (id) => { pid = id; pintar(); } });
  C.seg(seg, [['resultados', 'Resultados'], ['lecciones', 'Lecciones aprendidas'], ['beneficios', 'Beneficios'], ['evaluaciones', 'Evaluación financiera']], (k) => { modo = k; pintar(); }, modo);

  async function pintar() {
    cuerpo.innerHTML = '<div data-sk></div>'; V?.esqueleto(cuerpo.querySelector('[data-sk]'), 3);
    const L = await PM.lista();
    const P = pid ? L.proyectos.find((p) => p.id === pid) : null;
    const opt = { proyectoId: pid, editable: !!P?.editable && !me.business.readOnly, onChanged: pintar };
    const t = await api('/api/cierre/tablero');
    if (modo === 'resultados') {
      const cer = pid ? t.cerrados.filter((x) => x.id === pid) : t.cerrados;
      const prom = (k) => { const v = cer.map((x) => x[k]).filter((x) => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
      cuerpo.innerHTML = `<div data-k></div>${t.sin_lecciones.length ? `<div class="pm-sug"><i class="bi bi-lightbulb fs-5" style="color:var(--dw-p)"></i><span>${t.sin_lecciones.length} proyecto(s) cerrado(s) sin lecciones aprendidas: ${esc(t.sin_lecciones.slice(0, 5).join(', '))}.</span></div>` : ''}
        ${P && P.estado !== 'cerrado' && opt.editable ? '<div class="mb-3"><button class="btn btn-success btn-sm" data-acta><i class="bi bi-flag me-1"></i>Registrar el acta de cierre</button></div>' : ''}
        <div data-l></div>`;
      V.kpis(cuerpo.querySelector('[data-k]'), [{ titulo: 'Proyectos cerrados', valor: String(cer.length), icono: 'bi-flag-fill' },
        { titulo: 'Cumplimiento promedio', valor: PM.pct(prom('cierre_cumplimiento')), icono: 'bi-bullseye' }, { titulo: 'Satisfacción promedio', valor: PM.pct(prom('cierre_satisfaccion')), icono: 'bi-emoji-smile' }]);
      cuerpo.querySelector('[data-acta]')?.addEventListener('click', async () => PM.actaCierre(await api(`/api/proyectos/${pid}/ficha`), () => { PM.lista(true); pintar(); }));
      const l = cuerpo.querySelector('[data-l]');
      if (!cer.length) return V.vacio(l, { icono: 'bi-flag', titulo: 'Aún no hay actas de cierre', texto: 'Desde la ficha del proyecto (botón «Cerrar») o aquí, eligiendo el proyecto, se registra el resultado y la aceptación.' });
      l.innerHTML = cer.map((x) => V.tarjeta(`<a class="text-decoration-none" href="/staff/proyectos.html#p=${x.id}">${esc(x.codigo)}</a> · ${esc(x.nombre)}`,
        `<p class="small mb-2" style="white-space:pre-wrap">${esc(x.cierre_resultado || 'Sin resultado escrito')}</p><div class="small text-body-secondary">Cumplimiento ${PM.pct(x.cierre_cumplimiento)} · satisfacción ${PM.pct(x.cierre_satisfaccion)}</div>`, { sub: C.day(x.cierre_fecha) })).join('<div class="mb-3"></div>');
    } else if (modo === 'lecciones') {
      cuerpo.innerHTML = '<div class="dv-g"><div class="dv-p"><h3>Lecciones por categoría</h3><div class="sub">Repositorio de toda la PMO</div><div data-r></div></div></div><div data-t></div>';
      const m = new Map(); for (const x of t.lecciones) m.set(x.categoria, (m.get(x.categoria) || 0) + x.n);
      if (m.size) V.ranking(cuerpo.querySelector('[data-r]'), [...m].map(([nombre, valor]) => ({ nombre, valor })).sort((a, b) => b.valor - a.valor), { fmt: String });
      else cuerpo.querySelector('[data-r]').innerHTML = '<p class="small text-body-secondary">Registra lo que funcionó y lo que se debe mejorar; se consulta al planear el siguiente proyecto.</p>';
      await PM.tabla(cuerpo.querySelector('[data-t]'), 'lecciones', opt);
    } else if (modo === 'beneficios') {
      const esp = t.beneficios.reduce((a, x) => a + x.esperado, 0), real = t.beneficios.reduce((a, x) => a + x.real, 0);
      cuerpo.innerHTML = '<div data-k></div><div class="dv-g"><div class="dv-p"><h3>Beneficios por estado</h3><div class="sub">¿Se lograron?</div><div data-d></div></div></div><div data-t></div>';
      V.kpis(cuerpo.querySelector('[data-k]'), [{ titulo: 'Valor esperado', valor: PM.money(esp), icono: 'bi-graph-up' }, { titulo: 'Valor logrado', valor: PM.money(real), detalle: esp ? `${Math.round((real / esp) * 100)}% de lo esperado` : '', icono: 'bi-graph-up-arrow', tono: esp && real < esp * 0.8 ? 'aviso' : 'ok' }]);
      const por = Object.keys(PM.T_BEN).map((e) => ({ nombre: PM.T_BEN[e][0], valor: t.beneficios.filter((x) => x.estado === e).reduce((a, x) => a + x.n, 0) })).filter((x) => x.valor);
      if (por.length) V.dona(cuerpo.querySelector('[data-d]'), por, { centro: 'Beneficios', fmt: String }); else cuerpo.querySelector('[data-d]').innerHTML = '<p class="small text-body-secondary">Define los beneficios esperados de cada proyecto.</p>';
      await PM.tabla(cuerpo.querySelector('[data-t]'), 'beneficios', opt);
    } else {
      cuerpo.innerHTML = '<div class="dv-g"><div class="dv-p"><h3>VPN por escenario</h3><div class="sub">Valor presente neto de cada evaluación</div><div data-r></div></div></div><div data-t></div>';
      const ev = pid ? t.evaluaciones.filter((x) => x.codigo === P?.codigo) : t.evaluaciones;
      if (ev.length) V.ranking(cuerpo.querySelector('[data-r]'), ev.slice(0, 10).map((x) => ({ nombre: `${x.codigo} · ${x.nombre}`, valor: x.vpn, detalle: `TIR ${x.tir != null ? `${String(x.tir).replace('.', ',')}%` : '—'} · payback ${x.payback != null ? `${String(x.payback).replace('.', ',')} años` : '—'}`, color: x.vpn < 0 ? '#dc2626' : undefined })), { fmt: PM.money });
      else cuerpo.querySelector('[data-r]').innerHTML = '<p class="small text-body-secondary">Crea un escenario con la inversión, la tasa de descuento y los flujos por año.</p>';
      await PM.tabla(cuerpo.querySelector('[data-t]'), 'evaluaciones', opt);
    }
  }
  pintar();
});
