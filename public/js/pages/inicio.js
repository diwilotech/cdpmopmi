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
    // Como en la imagen de la arquitectura PMO: cinco bloques con sus partes y el Dashboard general
    const BLOQUES = [
      ['estrategia', '1. Dirección estratégica', 'bi-bullseye', '/staff/estrategia.html', ['Objetivos', 'Portafolios', 'Programas', 'Priorización']],
      ['planificacion', '2. Planificación', 'bi-calendar-range', '/staff/proyectos.html', ['Alcance', 'Tiempo', 'Costos', 'Recursos']],
      ['ejecucion', '3. Ejecución', 'bi-play-circle', '/staff/ejecucion.html', ['Tareas', 'Equipos', 'Entregables', 'Calidad']],
      ['control', '4. Control', 'bi-speedometer2', '/staff/control.html', ['Indicadores', 'Riesgos', 'Cambios', 'Auditorías']],
      ['cierre', '5. Cierre y mejora', 'bi-flag', '/staff/cierre.html', ['Resultados', 'Lecciones aprendidas', 'Beneficios']]];
    const DASH = [['Estado de proyectos', 'pm-d-est', 'bi-kanban'], ['Presupuesto', 'pm-d-cur', 'bi-cash-stack'], ['Avance', 'pm-d-av', 'bi-bar-chart-steps'], ['Desempeño', 'pm-d-sem', 'bi-heart-pulse'], ['Alertas', 'pm-d-al', 'bi-bell']];
    const activos = new Set(me.modules.map((m) => m.id));
    host.innerHTML = `<style>.pm-arq{border:1px solid var(--bs-border-color);border-radius:16px;padding:14px;margin-bottom:14px;background:var(--bs-body-bg)}
      .pm-arq>h3{font-size:1.05rem;margin:0 0 12px}.pm-arq .g{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media(max-width:600px){.pm-arq .g{grid-template-columns:1fr}}
      .pm-arq a.b{display:block;text-align:center;padding:14px 12px;border-radius:12px;text-decoration:none;color:inherit;background:rgba(var(--bs-body-color-rgb),.045);border:1px solid transparent;transition:border-color .12s,transform .12s}
      .pm-arq a.b:hover{border-color:var(--dw-p);transform:translateY(-1px)}.pm-arq a.b b{display:block;text-transform:uppercase;letter-spacing:.02em;font-size:.98rem;margin-bottom:3px}.pm-arq a.b small{color:var(--bs-secondary-color);font-size:.82rem}
      .pm-arq a.b.top{background:var(--dw-p);color:#fff}.pm-arq a.b.top small{color:rgba(255,255,255,.85)}
      .pm-arq a.b.dash{background:color-mix(in srgb,#16a34a 9%,var(--bs-body-bg))}.pm-arq .fl{text-align:center;color:var(--bs-secondary-color);margin:6px 0}
      .pm-arq .s{color:inherit;text-decoration:none}.pm-arq .s:hover{text-decoration:underline}
      .pm-bl2{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;margin-bottom:16px}.pm-bl2 a{display:flex;gap:12px;align-items:center;padding:12px 14px;border-radius:14px;border:1px solid color-mix(in srgb,var(--dw-p) 40%,transparent);background:color-mix(in srgb,var(--dw-p) 8%,var(--bs-body-bg));color:inherit;text-decoration:none}.pm-bl2 a:hover{border-color:var(--dw-p)}.pm-bl2 i{font-size:1.4rem;color:var(--dw-p)}.pm-bl2 .n{margin-left:auto;font-weight:700;font-size:1.1rem}</style>
      <div class="pm-arq"><h3>Arquitectura funcional de una PMO</h3>${(() => {
        const caja = ([, t, , ruta, items], cls = '') => `<a class="b ${cls}" href="${ruta}"><b>${t}</b><small>${items.join(' · ')}</small></a>`;
        const [b1, ...resto] = BLOQUES.filter(([id]) => activos.has(id));
        return `${b1 ? `${caja(b1, 'top')}<div class="fl" aria-hidden="true">↓</div>` : ''}<div class="g">${resto.map((x) => caja(x)).join('')}</div>
          <a class="b dash mt-2" href="#pm-d-est" data-ancla="pm-d-est"><b>Dashboard general de la PMO</b><small>${DASH.map(([x, ancla]) => `<span class="s" data-ancla="${ancla}" role="link" tabindex="0">${x}</span>`).join(' · ')}</small></a>`;
      })()}</div>
      <div class="pm-bl2">${activos.has('oficina') ? '<a href="/staff/oficina.html"><i class="bi bi-building-check"></i><span><b>Oficina PMO · Central de aprobaciones</b><small class="d-block text-body-secondary">Órdenes internas, aprobaciones, roles y tipo de PMO</small></span><span class="n" data-pend></span></a>' : ''}
        ${activos.has('documentos') ? '<a href="/staff/documentos.html"><i class="bi bi-journal-richtext"></i><span><b>Documentación</b><small class="d-block text-body-secondary">Oficina PMO, plantillas PMI y documentos de cada proyecto</small></span></a>' : ''}</div>
      <div data-cuerpo></div>`;
    const cuerpo = host.querySelector('[data-cuerpo]');
    host.querySelectorAll('[data-ancla]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); host.querySelector(`#${a.dataset.ancla}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
    if (activos.has('oficina')) api('/api/oficina/pendientes').then((d) => { const n = d.items.length, e = host.querySelector('[data-pend]'); if (e) e.innerHTML = n ? `<span class="badge rounded-pill text-bg-${d.puede_aprobar ? 'danger' : 'secondary'}" title="${d.puede_aprobar ? 'Pendientes de tu aprobación' : 'Pendientes de aprobación'}">${n}</span>` : '<i class="bi bi-check2-circle text-success fs-5"></i>'; }).catch(() => {});
    V?.esqueleto(cuerpo, 3);
    let t;
    try { t = await api('/api/proyectos/tablero'); } catch (x) { cuerpo.innerHTML = `<p class="text-danger small">${esc(x.message)}</p>`; return; }
    const k = t.kpis;
    if (!k.total) {
      cuerpo.innerHTML = '<div data-v></div>';
      return V.vacio(cuerpo.querySelector('[data-v]'), { icono: 'bi-kanban', titulo: 'Tu PMO está lista', texto: 'Empieza por los objetivos estratégicos y crea el primer proyecto: la metodología se copia sola como entregables.', accion: { texto: 'Crear el primer proyecto', hacer: () => { location.href = '/staff/proyectos.html'; } } });
    }
    cuerpo.innerHTML = `${t.sugerencias.length ? `<div class="mb-3">${PM.sugerenciasHtml(t.sugerencias)}</div>` : ''}
      <div class="dv-g"><div class="dv-p" id="pm-d-est"><h3>Estado de los proyectos</h3><div class="sub">${k.total} en el portafolio</div><div data-est></div></div>
        <div class="dv-p" id="pm-d-sem"><h3>Desempeño</h3><div class="sub">Semáforo de salud de los activos</div><div data-sem></div></div></div>
      <div class="dv-g"><div class="dv-p" id="pm-d-cur"><h3>Presupuesto</h3><div class="sub">Planeado vs. ejecutado acumulado</div><div data-cur></div></div>
        <div class="dv-p" id="pm-d-al"><h3>Alertas</h3><div class="sub">${t.alertas.length} por atender</div><div data-al></div></div></div>
      <div class="dv-p mb-3" id="pm-d-av"><h3>Avance por proyecto</h3><div class="sub">Real vs. planeado a hoy (activos)</div><div data-av></div></div>`;
    V.embudo(cuerpo.querySelector('[data-est]'), t.por_estado.filter((e) => e.n).map((e) => ({ nombre: PM.ESTADOS[e.estado][0], valor: e.n })), { fmt: String });
    V.dona(cuerpo.querySelector('[data-sem]'), [{ nombre: 'En regla', valor: k.semaforo.verde, color: '#16a34a' }, { nombre: 'Atención', valor: k.semaforo.amarillo, color: '#d97706' }, { nombre: 'En riesgo', valor: k.semaforo.rojo, color: '#dc2626' }], { centro: 'Activos', fmt: String });
    if (t.curva.length) V.linea(cuerpo.querySelector('[data-cur]'), { etiquetas: t.curva.map((c) => C.monthName(c.mes)), series: [{ nombre: 'Planeado', datos: t.curva.map((c) => c.plan) }, { nombre: 'Ejecutado', datos: t.curva.map((c) => c.real), color: '#F472B6' }], fmt: PM.money });
    else cuerpo.querySelector('[data-cur]').innerHTML = '<p class="small text-body-secondary">Reparte el presupuesto por mes en el Costo general de cada proyecto para ver la curva.</p>';
    cuerpo.querySelector('[data-al]').innerHTML = PM.alertasHtml(t.alertas.slice(0, 6));
    const act = t.proyectos.filter((p) => p.avance_real != null && ['aprobado', 'en_ejecucion', 'en_pausa'].includes(p.estado)).slice(0, 12);
    if (act.length) V.barras(cuerpo.querySelector('[data-av]'), { etiquetas: act.map((p) => p.codigo), series: [{ nombre: 'Planeado', datos: act.map((p) => p.avance_plan || 0), color: '#94a3b8' }, { nombre: 'Real', datos: act.map((p) => p.avance_real) }], fmt: (v) => `${v}%` });
    else cuerpo.querySelector('[data-av]').innerHTML = '<p class="small text-body-secondary">Arma el cronograma de los proyectos para medir el avance.</p>';
  },
});
