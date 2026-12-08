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
    host.innerHTML = `<style>.pm-bl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:12px}@media(max-width:900px){.pm-bl{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:520px){.pm-bl{grid-template-columns:1fr}}
      .pm-box{border:1px solid var(--bs-border-color);border-radius:16px;background:var(--bs-body-bg);overflow:hidden;display:flex;flex-direction:column}
      .pm-box>a.hd{display:flex;gap:10px;align-items:center;padding:12px 14px;background:color-mix(in srgb,var(--dw-p) 10%,var(--bs-body-bg));color:inherit;text-decoration:none;border-bottom:1px solid var(--bs-border-color)}
      .pm-box>a.hd:hover{background:color-mix(in srgb,var(--dw-p) 18%,var(--bs-body-bg))}.pm-box>a.hd i{font-size:1.35rem;color:var(--dw-p)}.pm-box>a.hd b{font-size:.98rem}
      .pm-box ul{list-style:none;margin:0;padding:8px 10px;display:grid;gap:6px}.pm-box li a{display:flex;gap:8px;align-items:center;padding:7px 10px;border-radius:10px;border:1px solid var(--bs-border-color);color:inherit;text-decoration:none;font-size:.88rem}
      .pm-box li a:hover{border-color:var(--dw-p);color:var(--dw-p)}.pm-box li i{color:var(--dw-p)}
      .pm-box.dash{border:2px solid var(--dw-p)}.pm-box.dash>a.hd{background:var(--dw-p);color:#fff}.pm-box.dash>a.hd i{color:#fff}
      .pm-bl2{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;margin-bottom:16px}.pm-bl2 a{display:flex;gap:12px;align-items:center;padding:12px 14px;border-radius:14px;border:1px solid color-mix(in srgb,var(--dw-p) 40%,transparent);background:color-mix(in srgb,var(--dw-p) 8%,var(--bs-body-bg));color:inherit;text-decoration:none}.pm-bl2 a:hover{border-color:var(--dw-p)}.pm-bl2 i{font-size:1.4rem;color:var(--dw-p)}.pm-bl2 .n{margin-left:auto;font-weight:700;font-size:1.1rem}</style>
      <div class="pm-bl">${BLOQUES.filter(([id]) => activos.has(id)).map(([, t, ic, ruta, items]) => `<div class="pm-box"><a class="hd" href="${ruta}"><i class="bi ${ic}"></i><b>${t}</b></a><ul>${items.map((x) => `<li><a href="${ruta}"><i class="bi bi-check2-square"></i>${x}</a></li>`).join('')}</ul></div>`).join('')}
        <div class="pm-box dash"><a class="hd" href="#pm-d-est"><i class="bi bi-speedometer"></i><b>Dashboard general de la PMO</b></a><ul>${DASH.map(([x, ancla, ic]) => `<li><a href="#${ancla}" data-ancla="${ancla}"><i class="bi ${ic}"></i>${x}</a></li>`).join('')}</ul></div></div>
      <div class="pm-bl2">${activos.has('oficina') ? '<a href="/staff/oficina.html"><i class="bi bi-building-check"></i><span><b>Oficina PMO · Central de aprobaciones</b><small class="d-block text-body-secondary">Órdenes internas, aprobaciones, roles y tipo de PMO</small></span><span class="n" data-pend></span></a>' : ''}
        ${activos.has('documentos') ? '<a href="/staff/documentos.html"><i class="bi bi-journal-richtext"></i><span><b>Documentación</b><small class="d-block text-body-secondary">Oficina PMO, plantillas PMI y documentos de cada proyecto</small></span></a>' : ''}</div>
      <div data-cuerpo></div>`;
    const cuerpo = host.querySelector('[data-cuerpo]');
    host.querySelectorAll('[data-ancla]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); host.querySelector(`#${a.dataset.ancla}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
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
