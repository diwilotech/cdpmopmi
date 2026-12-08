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
    // Arquitectura funcional: Dirección arriba, los módulos del ciclo en tarjetas de color y el Dashboard general abajo
    const BLOQUES = [
      ['estrategia', 'Dirección', 'bi-compass', '/staff/estrategia.html', ['Objetivos estratégicos', 'Plataformas', 'Tipos de inversión', 'Priorización'], '#6366f1'],
      ['proyectos', 'Proyectos', 'bi-kanban', '/staff/proyectos.html', ['Ideación', 'Factibilidad', 'Desarrollo', 'Cierre'], '#0ea5e9'],
      ['ejecucion', 'Seguimiento', 'bi-activity', '/staff/ejecucion.html', ['Avance', 'Equipo', 'Entregables', 'Calidad'], '#14b8a6'],
      ['desempeno', 'Desempeño', 'bi-speedometer2', '/staff/desempeno.html', ['Método', 'Costo', 'Tiempo', 'Calificación PM'], '#f59e0b'],
      ['costos', 'Costos', 'bi-cash-coin', '/staff/costos.html', ['CAPEX', 'GCAPEX', 'OPEX', 'Flujo de caja'], '#ec4899'],
      ['oficina', 'Oficina PMO', 'bi-building-check', '/staff/oficina.html', ['Aprobaciones', 'Tipo de PMO', 'Bitácora'], '#8b5cf6']];
    const DASH = [['Estado de proyectos', 'pm-d-est', 'bi-kanban'], ['Desempeño', 'pm-d-sem', 'bi-heart-pulse'], ['Alertas', 'pm-d-al', 'bi-bell']];
    const activos = new Set(me.modules.map((m) => m.id));
    host.innerHTML = `<style>
      .pm-arq{position:relative;border-radius:22px;padding:20px;margin-bottom:18px;overflow:hidden;background:radial-gradient(1200px 300px at 0% 0%,color-mix(in srgb,#6366f1 10%,transparent),transparent 60%),radial-gradient(900px 300px at 100% 100%,color-mix(in srgb,#14b8a6 10%,transparent),transparent 60%),var(--bs-body-bg);border:1px solid color-mix(in srgb,var(--bs-border-color) 70%,transparent);box-shadow:0 10px 30px -18px rgba(15,23,42,.35)}
      .pm-arq .hd{display:flex;align-items:center;gap:10px;margin-bottom:16px}.pm-arq .hd h3{font-size:1.1rem;font-weight:700;margin:0;letter-spacing:-.01em}.pm-arq .hd span{font-size:.8rem;color:var(--bs-secondary-color)}
      .pm-arq .k{--c:var(--dw-p);position:relative;display:flex;flex-direction:column;gap:8px;align-items:center;text-align:center;padding:16px 14px;border-radius:16px;text-decoration:none;color:inherit;background:color-mix(in srgb,var(--c) 4%,var(--bs-body-bg));border:1px solid color-mix(in srgb,var(--c) 16%,transparent);transition:transform .15s,box-shadow .15s,border-color .15s}
      .pm-arq .k:hover{transform:translateY(-2px);border-color:var(--c);box-shadow:0 12px 24px -16px var(--c)}
      .pm-arq .k .ic{flex:0 0 42px;width:42px;height:42px;border-radius:12px;display:grid;place-items:center;font-size:1.25rem;color:#fff;background:linear-gradient(135deg,var(--c),color-mix(in srgb,var(--c) 60%,#000));box-shadow:0 6px 14px -8px var(--c)}
      .pm-arq .k b{display:block;font-size:.98rem;margin-bottom:6px}.pm-arq .k .ch{display:flex;flex-wrap:wrap;gap:4px;justify-content:center}
      .pm-arq .k .ch i{font-style:normal;font-size:.72rem;padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--c) 12%,transparent);color:color-mix(in srgb,var(--c) 70%,var(--bs-body-color))}
      .pm-arq .k .n{position:absolute;top:10px;right:12px}.pm-arq .hd{justify-content:center;flex-wrap:wrap}
      .pm-arq .top,.pm-arq .dash{flex-direction:row;justify-content:center;background:var(--c);border:0;color:#fff}.pm-arq .top:hover,.pm-arq .dash:hover{border:0}.pm-arq .top>.flex-grow-1,.pm-arq .dash>.flex-grow-1{flex-grow:0!important}.pm-arq .top .ic,.pm-arq .dash .ic{background:rgba(255,255,255,.2);box-shadow:none}.pm-arq .top .ch i,.pm-arq .dash .ch i{background:rgba(255,255,255,.2);color:#fff}.pm-arq .top b,.pm-arq .dash b{font-size:1.1rem}
      .pm-arq .g{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}
      .pm-arq .fl{display:flex;justify-content:center;margin:6px 0}.pm-arq .fl::before{content:"";width:2px;height:16px;border-radius:2px;background:linear-gradient(var(--bs-border-color),transparent)}
      .pm-arq .dash{--c:#16a34a;margin-top:12px}.pm-arq .s{cursor:pointer}.pm-arq .s:hover{text-decoration:underline}
    </style>
      <div class="pm-arq"><div class="hd"><h3>Arquitectura funcional de la PMO</h3><span>Toca un bloque para entrar</span></div>${(() => {
        const caja = ([id, t, ic, ruta, items, c], cls = '') => `<a class="k ${cls}" style="--c:${c}" href="${ruta}"><span class="ic"><i class="bi ${ic}"></i></span><span class="flex-grow-1"><b>${t}</b><span class="ch">${items.map((x) => `<i>${x}</i>`).join('')}</span></span>${id === 'oficina' ? '<span class="n" data-pend></span>' : ''}</a>`;
        const [b1, ...resto] = BLOQUES.filter(([id]) => activos.has(id));
        return `${b1 ? `${caja(b1, 'top')}<div class="fl" aria-hidden="true"></div>` : ''}<div class="g">${resto.map((x) => caja(x)).join('')}</div>
          <a class="k dash" href="#pm-d-est" data-ancla="pm-d-est"><span class="ic"><i class="bi bi-grid-1x2"></i></span><span class="flex-grow-1"><b>Dashboard general de la PMO</b><span class="ch">${DASH.map(([x, ancla]) => `<i class="s" data-ancla="${ancla}" role="link" tabindex="0">${x}</i>`).join('')}</span></span></a>`;
      })()}</div>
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
      <div class="dv-p mb-3" id="pm-d-al"><h3 class="fs-5">Alertas</h3><div class="sub">${t.alertas.length} por atender</div><div data-al></div></div>`;
    V.embudo(cuerpo.querySelector('[data-est]'), t.por_estado.filter((e) => e.n).map((e) => ({ nombre: PM.ESTADOS[e.estado][0], valor: e.n })), { fmt: String });
    V.dona(cuerpo.querySelector('[data-sem]'), [{ nombre: 'En regla', valor: k.semaforo.verde, color: '#16a34a' }, { nombre: 'Atención', valor: k.semaforo.amarillo, color: '#d97706' }, { nombre: 'En riesgo', valor: k.semaforo.rojo, color: '#dc2626' }], { centro: 'Activos', fmt: String });
    cuerpo.querySelector('[data-al]').innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:8px 16px;font-size:1rem">${PM.alertasHtml(t.alertas.slice(0, 20))}</div>`;
  },
});
