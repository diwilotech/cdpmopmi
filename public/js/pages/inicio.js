// Inicio = módulo Dashboard de Diwilo Modulos (saludo con la marca, alertas, accesos y agentes). Aquí se registra el
// DASHBOARD GENERAL DE LA PMO: estado de los proyectos, desempeño (salud) y alertas (a lo ancho), con accesos a los cinco bloques.
window.DwSinFigura = true;    // sin «Así funciona tu negocio» (la línea Gestión de proyectos aún no tiene figura isométrica)
window.DwSinComoVa = true;    // sin las tarjetas genéricas de «Cómo va»: este tablero las reemplaza
(window.DwDashboard = window.DwDashboard || []).push({
  id: 'pmo',
  titulo: 'Dashboard general de la PMO',
  async mount(host, { me }) {
    const { api, esc } = window.App;
    const C = window.App.Crud;
    const V = await PM.viz();
    // Arquitectura funcional: los módulos de la PMO como las tarjetas comunes del Inicio de Diwilo (dw-card + dsh-kpi,
    // color del tema, sin colores propios). Dirección primero; el Dashboard general queda abajo (anclas a cada bloque).
    const BLOQUES = [
      ['estrategia', 'Dirección', 'bi-compass', '/staff/estrategia.html', ['Objetivos estratégicos', 'Plataformas', 'Tipos de inversión', 'Priorización']],
      ['proyectos', 'Proyectos', 'bi-kanban', '/staff/proyectos.html', ['Ideación', 'Factibilidad', 'Desarrollo', 'Cierre']],
      ['ejecucion', 'Seguimiento', 'bi-activity', '/staff/ejecucion.html', ['Avance', 'Equipo', 'Entregables', 'Calidad']],
      ['desempeno', 'Desempeño', 'bi-speedometer2', '/staff/desempeno.html', ['Método', 'Costo', 'Tiempo', 'Calificación PM']],
      ['costos', 'Costos', 'bi-cash-coin', '/staff/costos.html', ['CAPEX', 'GCAPEX', 'OPEX', 'Flujo de caja']],
      ['oficina', 'Oficina PMO', 'bi-building-check', '/staff/oficina.html', ['Aprobaciones', 'Tipo de PMO', 'Bitácora']]];
    const DASH = [['Estado de proyectos', 'pm-d-est'], ['Desempeño', 'pm-d-sem'], ['Alertas', 'pm-d-al']];
    const activos = new Set(me.modules.map((m) => m.id));
    const chips = (items, ancla) => `<div class="d d-flex flex-wrap gap-1 mt-2">${items.map(([x, a]) => `<span class="badge rounded-pill text-bg-light border fw-normal"${ancla ? ` data-ancla="${a}" role="link" tabindex="0" style="cursor:pointer"` : ''}>${x}</span>`).join('')}</div>`;
    const caja = ([id, t, ic, ruta, items]) => `<a class="dw-card dsh-kpi position-relative" href="${ruta}"><div class="ico"><i class="bi ${ic}"></i></div>
      <div class="fw-semibold" style="font-size:1rem">${t}</div>${chips(items.map((x) => [x]))}${id === 'oficina' ? '<span class="position-absolute top-0 end-0 m-3" data-pend></span>' : ''}</a>`;
    // Estructura fija (la arquitectura de la PMO): Dirección grande arriba → módulos del ciclo en el medio → Dashboard general grande abajo.
    const ancha = (ic, t, sub, chipsHtml, attrs) => `<a class="dw-card dsh-kpi pm-ancha" ${attrs}><div class="ico"><i class="bi ${ic}"></i></div>
      <div class="flex-grow-1"><div class="fw-semibold" style="font-size:1.1rem">${t}</div><div class="t">${sub}</div>${chipsHtml}</div></a>`;
    const [b1, ...resto] = BLOQUES.filter(([id]) => activos.has(id));
    host.innerHTML = `<style>.pm-ancha{display:flex!important;align-items:center;gap:14px;border-color:color-mix(in srgb,var(--dw-p) 40%,var(--dw-borde,var(--bs-border-color)))}
      .pm-ancha .ico{margin:0;flex:none;width:48px;height:48px;font-size:1.35rem;background:var(--dw-p);color:#fff}
      .pm-fl{display:flex;justify-content:center;height:14px}.pm-fl::before{content:"";width:2px;background:var(--dw-borde,var(--bs-border-color))}</style>
      <div class="dsh-h" style="margin-top:4px">Arquitectura funcional de la PMO</div>
      ${b1 ? `${ancha(b1[2], b1[1], 'Rumbo de la PMO', chips(b1[4].map((x) => [x])), `href="${b1[3]}"`)}<div class="pm-fl" aria-hidden="true"></div>` : ''}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px">${resto.map(caja).join('')}</div>
      <div class="pm-fl" aria-hidden="true"></div>
      ${ancha('bi-grid-1x2', 'Dashboard general de la PMO', 'Estado, desempeño y alertas de todo el portafolio', chips(DASH, true), 'href="#pm-d-est" data-ancla="pm-d-est"')}
      <div data-cuerpo style="margin-top:18px"></div>`;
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
      <div class="dv-p mb-3" id="pm-d-al"><h3 class="fs-5">Alertas</h3><div class="sub">${t.alertas.length} por atender</div><div data-al></div></div>`;
    V.embudo(cuerpo.querySelector('[data-est]'), t.por_estado.filter((e) => e.n).map((e) => ({ nombre: PM.ESTADOS[e.estado][0], valor: e.n })), { fmt: String });
    V.dona(cuerpo.querySelector('[data-sem]'), [{ nombre: 'En regla', valor: k.semaforo.verde, color: '#16a34a' }, { nombre: 'Atención', valor: k.semaforo.amarillo, color: '#d97706' }, { nombre: 'En riesgo', valor: k.semaforo.rojo, color: '#dc2626' }], { centro: 'Activos', fmt: String });
    cuerpo.querySelector('[data-al]').innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:8px 16px;font-size:1rem">${PM.alertasHtml(t.alertas.slice(0, 20))}</div>`;
  },
});
