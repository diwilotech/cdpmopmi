// Inicio = módulo Dashboard de Diwilo Modulos (saludo con la marca, alertas, accesos y agentes). Aquí se registra el
// DASHBOARD GENERAL DE LA PMO: estado de los proyectos, presupuesto, avance, desempeño (salud) y alertas, con accesos a los cinco bloques.
window.DwSinFigura = true;    // sin «Así funciona tu negocio» (la línea Gestión de proyectos aún no tiene figura isométrica)
window.DwSinComoVa = true;    // sin las tarjetas genéricas de «Cómo va»: este tablero las reemplaza
(window.DwDashboard = window.DwDashboard || []).push({
  id: 'pmo',
  titulo: 'Dashboard general de la PMO',
  async mount(host, { me }) {
    const { api, esc } = window.App;
    const C = window.App.Crud;
    const V = await PM.viz();
    const BLOQUES = [['estrategia', '1. Dirección estratégica', 'Objetivos · Portafolios · Programas · Priorización', 'bi-bullseye'],
      ['planificacion', '2. Planificación', 'Alcance · Tiempo · Costos · Recursos', 'bi-calendar-range'], ['ejecucion', '3. Ejecución', 'Tareas · Equipos · Entregables · Calidad', 'bi-play-circle'],
      ['control', '4. Control', 'Indicadores · Riesgos · Cambios · Auditorías', 'bi-speedometer2'], ['cierre', '5. Cierre y mejora', 'Resultados · Lecciones aprendidas · Beneficios', 'bi-flag']];
    const activos = new Set(me.modules.map((m) => m.id));
    host.innerHTML = `<style>.pm-bl{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:16px}
      .pm-bl a{display:flex;gap:10px;align-items:flex-start;padding:12px;border-radius:14px;border:1px solid var(--bs-border-color);color:inherit;text-decoration:none;background:var(--bs-body-bg);transition:transform .12s,border-color .12s}
      .pm-bl a:hover{transform:translateY(-2px);border-color:var(--dw-p)}.pm-bl a.top{grid-column:1/-1;background:color-mix(in srgb,var(--dw-p) 10%,var(--bs-body-bg));border-color:color-mix(in srgb,var(--dw-p) 45%,transparent)}
      .pm-bl i{font-size:1.3rem;color:var(--dw-p)}.pm-bl b{display:block}.pm-bl small{color:var(--bs-secondary-color)}</style>
      <div class="pm-bl">${BLOQUES.filter(([id]) => activos.has(id)).map(([id, t, s, ic], i) => `<a class="${i === 0 ? 'top' : ''}" href="/staff/${id}.html"><i class="bi ${ic}"></i><span><b>${t}</b><small>${s}</small></span></a>`).join('')}</div>
      <div data-cuerpo></div>`;
    const cuerpo = host.querySelector('[data-cuerpo]');
    V?.esqueleto(cuerpo, 3);
    let t;
    try { t = await api('/api/proyectos/tablero'); } catch (x) { cuerpo.innerHTML = `<p class="text-danger small">${esc(x.message)}</p>`; return; }
    const k = t.kpis;
    if (!k.total) {
      cuerpo.innerHTML = '<div data-v></div>';
      return V.vacio(cuerpo.querySelector('[data-v]'), { icono: 'bi-kanban', titulo: 'Tu PMO está lista', texto: 'Empieza por los objetivos estratégicos y crea el primer proyecto: la metodología se copia sola como entregables.', accion: { texto: 'Crear el primer proyecto', hacer: () => { location.href = '/staff/proyectos.html'; } } });
    }
    cuerpo.innerHTML = `${t.sugerencias.length ? `<div class="mb-3">${PM.sugerenciasHtml(t.sugerencias)}</div>` : ''}<div data-k></div>
      <div class="dv-g"><div class="dv-p"><h3>Estado de los proyectos</h3><div class="sub">${k.total} en el portafolio</div><div data-est></div></div>
        <div class="dv-p"><h3>Desempeño</h3><div class="sub">Semáforo de salud de los activos</div><div data-sem></div></div></div>
      <div class="dv-g"><div class="dv-p"><h3>Presupuesto</h3><div class="sub">Planeado vs. ejecutado acumulado</div><div data-cur></div></div>
        <div class="dv-p"><h3>Alertas</h3><div class="sub">${t.alertas.length} por atender</div><div data-al></div></div></div>
      <div class="dv-p mb-3"><h3>Avance por proyecto</h3><div class="sub">Real vs. planeado a hoy (activos)</div><div data-av></div></div>`;
    V.kpis(cuerpo.querySelector('[data-k]'), [
      { titulo: 'Proyectos activos', valor: String(k.activos), detalle: `${k.propuestas} propuestas · ${k.cerrados} cerrados`, icono: 'bi-kanban', ruta: '/staff/proyectos.html' },
      { titulo: 'Presupuesto', valor: PM.money(k.presupuesto), detalle: `Ejecutado ${PM.money(k.ejecutado)}${k.presupuesto ? ` (${Math.round((k.ejecutado / k.presupuesto) * 100)}%)` : ''}`, icono: 'bi-cash-stack', ruta: '/staff/planificacion.html#t=costos', tono: k.ejecutado > k.presupuesto ? 'mal' : undefined },
      { titulo: 'Avance', valor: PM.pct(k.avance), detalle: `SPI ${PM.ratio(k.spi)} · CPI ${PM.ratio(k.cpi)}`, icono: 'bi-bar-chart-steps', ruta: '/staff/control.html', tono: (k.spi != null && k.spi < 0.9) || (k.cpi != null && k.cpi < 0.9) ? 'aviso' : 'ok' },
      { titulo: 'Alertas', valor: String(k.alertas), detalle: `${k.semaforo.rojo} proyecto(s) en rojo`, icono: 'bi-bell', tono: k.semaforo.rojo ? 'mal' : k.alertas ? 'aviso' : 'ok' }]);
    V.embudo(cuerpo.querySelector('[data-est]'), t.por_estado.filter((e) => e.n).map((e) => ({ nombre: PM.ESTADOS[e.estado][0], valor: e.n })), { fmt: String });
    V.dona(cuerpo.querySelector('[data-sem]'), [{ nombre: 'En regla', valor: k.semaforo.verde, color: '#16a34a' }, { nombre: 'Atención', valor: k.semaforo.amarillo, color: '#d97706' }, { nombre: 'En riesgo', valor: k.semaforo.rojo, color: '#dc2626' }], { centro: 'Activos', fmt: String });
    if (t.curva.length) V.linea(cuerpo.querySelector('[data-cur]'), { etiquetas: t.curva.map((c) => C.monthName(c.mes)), series: [{ nombre: 'Planeado', datos: t.curva.map((c) => c.plan) }, { nombre: 'Ejecutado', datos: t.curva.map((c) => c.real), color: '#F472B6' }], fmt: PM.money });
    else cuerpo.querySelector('[data-cur]').innerHTML = '<p class="small text-body-secondary">Reparte el presupuesto por mes en Planificación → Costos para ver la curva.</p>';
    cuerpo.querySelector('[data-al]').innerHTML = PM.alertasHtml(t.alertas.slice(0, 6));
    const act = t.proyectos.filter((p) => p.avance_real != null && ['aprobado', 'en_ejecucion', 'en_pausa'].includes(p.estado)).slice(0, 12);
    if (act.length) V.barras(cuerpo.querySelector('[data-av]'), { etiquetas: act.map((p) => p.codigo), series: [{ nombre: 'Planeado', datos: act.map((p) => p.avance_plan || 0), color: '#94a3b8' }, { nombre: 'Real', datos: act.map((p) => p.avance_real) }], fmt: (v) => `${v}%` });
    else cuerpo.querySelector('[data-av]').innerHTML = '<p class="small text-body-secondary">Arma el cronograma de los proyectos para medir el avance.</p>';
  },
});
