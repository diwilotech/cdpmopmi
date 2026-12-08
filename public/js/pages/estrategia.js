// 1. Dirección en una sola pantalla, de arriba abajo:
//   Objetivos estratégicos (la estrategia de todos los negocios: Fortalecer · Crecer · Transformar = campo `distribucion` del proyecto)
//   · Plataformas (empresas) · Tipos de inversión — tarjetas con cuántos proyectos hay en cada uno —
//   · Priorización ponderada · Configuración de la PMO (metodología, criterios, áreas, riesgos).
DW.ready.then(async (me) => {
  if (!me.pageAllowed) return;
  const { api, esc, toast } = window.App;
  const C = window.App.Crud;
  const view = document.querySelector('[data-view]'), seg = document.querySelector('[data-seg]');
  if (seg) seg.hidden = true;
  const V = await PM.viz();
  const RO = me.business.readOnly || !me.canManage;

  const st = document.createElement('style');
  st.textContent = `.pe-sec{margin-bottom:22px}.pe-sec>.hd{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}.pe-sec>.hd h2{font-size:1.05rem;margin:0}
.pe-sec>.hd .n{width:28px;height:28px;border-radius:50%;background:var(--dw-p);color:#fff;display:grid;place-items:center;font-weight:700;font-size:.85rem}
.pe-sec>.hd p{margin:0;font-size:.82rem;color:var(--bs-secondary-color);flex-basis:100%}
.pe-obj{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}
.pe-card{border:1px solid var(--bs-border-color);border-radius:14px;padding:12px;background:var(--bs-body-bg)}
.pe-card.click{cursor:pointer}.pe-card.click:hover{border-color:var(--dw-p)}
.pe-port{border:2px solid color-mix(in srgb,var(--dw-p) 45%,transparent);border-radius:16px;margin-bottom:14px;background:color-mix(in srgb,var(--dw-p) 4%,var(--bs-body-bg))}
.pe-port>.top{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border-bottom:1px solid var(--bs-border-color)}
.pe-port>.top .ic{font-size:1.5rem;color:var(--dw-p)}.pe-port>.bd{padding:12px 14px;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px}
.pe-prog{border:1px solid var(--bs-border-color);border-left:4px solid var(--dw-p);border-radius:12px;padding:10px;background:var(--bs-body-bg)}
.pe-prog h4{font-size:.92rem;margin:0}.pe-proy{display:flex;gap:6px;align-items:center;font-size:.8rem;padding:4px 6px;border-radius:8px;text-decoration:none;color:inherit}
.pe-proy:hover{background:rgba(var(--bs-body-color-rgb),.05)}.pe-proy .dot{width:8px;height:8px;border-radius:50%;flex:none}
.pe-add{border:1px dashed var(--bs-border-color);border-radius:12px;display:grid;place-items:center;min-height:90px;color:var(--bs-secondary-color);background:none;font-size:.85rem}
.pe-add:hover{border-color:var(--dw-p);color:var(--dw-p)}.pe-mini{font-size:.78rem;color:var(--bs-secondary-color)}`;
  document.head.appendChild(st);

  let t, cat;
  const guardar = async (fn, ok) => { try { await fn(); toast(ok); await pintar(); } catch (x) { toast(x.message, false); } };

  const ESTR = [['Fortalecer', '#64748b', 'bi-shield-check', 'Consolidar lo que ya funciona'], ['Crecer', '#16a34a', 'bi-graph-up-arrow', 'Ganar más mercado, capacidad o ventas'], ['Transformar', '#556B2F', 'bi-stars', 'Cambiar el modelo, la tecnología o la forma de operar']];
  async function formPlataforma(x) {
    const out = await C.form({ title: x ? 'Editar plataforma' : 'Nueva plataforma (empresa)',
      values: x ? { ...x, color: x.color || '' } : { activo: true },
      onDelete: x ? () => api(`/api/pmo/catalogos/${x.id}`, { method: 'DELETE' }) : undefined,
      fields: [{ k: 'nombre', label: 'Nombre (empresa o plataforma)', required: true },
        { k: 'color', label: 'Color (#rrggbb)', placeholder: '#0047AB' }, { k: 'activo', label: 'Activo', type: 'bool', check: 'En uso', default: true },
        { k: 'detalle', label: 'Descripción', type: 'long' }] });
    if (out === 'deleted') { toast('Plataforma borrada'); return pintar(); }
    if (!out) return;
    const body = { ...out, tipo: 'plataforma', color: out.color || null };
    await guardar(() => api(x ? `/api/pmo/catalogos/${x.id}` : '/api/pmo/catalogos', { method: x ? 'PATCH' : 'POST', body }), 'Plataforma guardada').then(() => PM.todo(true));
  }
  async function formTipo(x) {
    const out = await C.form({ title: x ? 'Editar tipo de inversión' : 'Nuevo tipo de inversión', values: x || { activo: true },
      onDelete: x ? () => api(`/api/pmo/catalogos/${x.id}`, { method: 'DELETE' }) : undefined,
      fields: [{ k: 'nombre', label: 'Tipo de inversión', required: true }, { k: 'activo', label: 'Activo', type: 'bool', check: 'En uso', default: true }, { k: 'detalle', label: 'Descripción', type: 'long' }] });
    if (out === 'deleted') { toast('Tipo borrado'); return pintar(); }
    if (!out) return;
    await guardar(() => api(x ? `/api/pmo/catalogos/${x.id}` : '/api/pmo/catalogos', { method: x ? 'PATCH' : 'POST', body: { ...out, tipo: 'tipo_inversion' } }), 'Tipo guardado').then(() => PM.todo(true));
  }

  async function pintar() {
    if (!t) { view.innerHTML = '<div data-sk></div>'; V?.esqueleto(view.querySelector('[data-sk]'), 3); }
    t = await api('/api/estrategia/tablero');
    const proys = t.ranking, tipos = t.tipos_inversion, plats = t.plataformas;
    // Tarjeta con el conteo de proyectos (y su presupuesto); editable si se pasa attr
    const tarjeta = ({ nombre, icono, color, ps, nota, attr, inactivo }) => `<div class="pe-card ${attr && !RO ? 'click' : ''} ${inactivo ? 'opacity-50' : ''}" ${RO ? '' : attr || ''} style="border-top:4px solid ${color || 'var(--dw-p)'}">
        <div class="d-flex align-items-center gap-2"><i class="bi ${icono} fs-5" style="color:${color || 'var(--dw-p)'}"></i><b class="flex-grow-1">${esc(nombre)}</b>${inactivo ? '<span class="badge text-bg-secondary">Inactivo</span>' : ''}</div>
        <div class="d-flex align-items-baseline gap-2 mt-2"><span class="fs-3 fw-bold">${ps.length}</span><span class="pe-mini">proyecto(s)</span><span class="pe-mini ms-auto">${PM.money(ps.reduce((s, p) => s + (p.presupuesto || 0), 0))}</span></div>
        ${nota ? `<div class="pe-mini mt-1">${esc(nota)}</div>` : ''}</div>`;
    const sinEstr = proys.filter((p) => !ESTR.some(([e]) => e === p.distribucion));
    const sinPlat = proys.filter((p) => !plats.some((x) => x.id === p.plataforma_id));
    const sinTipo = proys.filter((p) => !tipos.some((x) => x.id === p.tipo_inversion_id));
    const pendiente = (ps, txt) => (ps.length ? `<div class="pe-mini mt-2"><i class="bi bi-exclamation-triangle text-warning me-1"></i>${ps.length} proyecto(s) ${txt}</div>` : '');

    view.innerHTML = `
      <section class="pe-sec"><div class="hd"><span class="n">1</span><h2>Objetivos estratégicos</h2>
        <p>La estrategia de todos los negocios. Cada plataforma hace proyectos para fortalecer, crecer o transformar.</p></div>
        <div class="pe-obj">${ESTR.map(([e, color, icono, nota]) => tarjeta({ nombre: e, icono, color, nota, ps: proys.filter((p) => p.distribucion === e) })).join('')}</div>${pendiente(sinEstr, 'sin objetivo estratégico')}</section>

      <section class="pe-sec"><div class="hd"><span class="n">2</span><h2>Plataformas</h2>${RO ? '' : '<button class="btn btn-sm btn-outline-primary ms-auto" data-npl><i class="bi bi-plus-lg me-1"></i>Plataforma</button>'}
        <p>Las empresas o áreas del grupo. ${RO ? '' : 'Toca una para editarla.'}</p></div>
        <div class="pe-obj">${plats.map((x) => tarjeta({ nombre: x.nombre, icono: 'bi-buildings', color: x.color, nota: x.detalle, ps: proys.filter((p) => p.plataforma_id === x.id), attr: `data-epl="${x.id}"`, inactivo: !x.activo })).join('') || '<div class="pe-card pe-mini">Aún no hay plataformas.</div>'}</div>${pendiente(sinPlat, 'sin plataforma')}</section>

      <section class="pe-sec"><div class="hd"><span class="n">3</span><h2>Tipos de inversión</h2>${RO ? '' : '<button class="btn btn-sm btn-outline-primary ms-auto" data-nti><i class="bi bi-plus-lg me-1"></i>Tipo de inversión</button>'}
        <p>Cómo se invierte en cada proyecto. ${RO ? '' : 'Toca uno para editarlo.'}</p></div>
        <div class="pe-obj">${tipos.map((x) => tarjeta({ nombre: x.nombre, icono: 'bi-piggy-bank', nota: x.detalle, ps: proys.filter((p) => p.tipo_inversion_id === x.id), attr: `data-eti="${x.id}"`, inactivo: !x.activo })).join('')}</div>${pendiente(sinTipo, 'sin tipo de inversión')}</section>

      <section class="pe-sec"><div class="hd"><span class="n">4</span><h2>Priorización</h2><p>Un ranking por objetivo estratégico (puntaje 0–100) y, abajo, el ranking general.</p></div><div data-prio></div></section>

      <section class="pe-sec"><div class="hd"><span class="n">5</span><h2>Configuración de la PMO</h2><p>Metodología, criterios de priorización, áreas y categorías de riesgo. ${RO ? 'Solo la PMO (propietario y administradores) la cambia; tú puedes consultarla.' : 'Solo la PMO la cambia; los PM la ven.'}</p></div><div data-cfg></div></section>`;

    if (!RO) {
      view.querySelector('[data-npl]')?.addEventListener('click', () => formPlataforma(null));
      view.querySelectorAll('[data-epl]').forEach((b) => b.addEventListener('click', () => formPlataforma(plats.find((x) => x.id === Number(b.dataset.epl)))));
      view.querySelector('[data-nti]')?.addEventListener('click', () => formTipo(null));
      view.querySelectorAll('[data-eti]').forEach((b) => b.addEventListener('click', () => formTipo(tipos.find((x) => x.id === Number(b.dataset.eti)))));
    }
    priorizacion(view.querySelector('[data-prio]'));
    PMConfig.montar(view.querySelector('[data-cfg]'), me, { onChanged: () => pintar() });
  }

  // Priorización: un ranking por objetivo estratégico y, debajo, la línea completa de todos los proyectos. Cada proyecto muestra lo que sacó en cada criterio.
  function priorizacion(el) {
    const crit = t.criterios.filter((c) => c.activo);
    const CORTO = (n) => (/retorno|financ/i.test(n) ? 'Retorno' : /urgen/i.test(n) ? 'Urgencia' : /riesgo/i.test(n) ? 'Riesgo' : /capacidad|ejecu/i.test(n) ? 'Capacidad' : n);
    const tonoP = (v) => (v == null ? 'light border text-body-secondary' : v >= 4 ? 'success' : v >= 3 ? 'warning' : 'danger');
    const chips = (p) => crit.map((c) => { const v = p.puntajes[c.id]; return `<span class="badge rounded-pill text-bg-${tonoP(v)} fw-normal" title="${esc(c.nombre)}: ${esc(p.auto?.[c.id] || '')}">${CORTO(c.nombre)} ${v ?? '—'}</span>`; }).join(' ');
    const pts = (v) => (v != null ? String(v).replace('.', ',') : '—');
    const ord = t.ranking.slice().sort((a, b) => (b.prioridad ?? -1) - (a.prioridad ?? -1));
    const grupos = [...ESTR, ...(ord.some((p) => !ESTR.some(([e]) => e === p.distribucion)) ? [['', '#94a3b8', 'bi-question-circle']] : [])];
    const item = (p, n) => `<a class="d-block text-decoration-none text-reset py-2 ${n ? 'border-top' : ''}" href="/staff/proyectos.html#p=${p.id}">
        <div class="d-flex align-items-center gap-2"><span class="badge rounded-pill text-bg-dark" style="min-width:26px">${n + 1}</span><b class="small">${esc(p.codigo)}</b><span class="small text-truncate flex-grow-1">${esc(p.nombre)}</span><b class="text-nowrap">${pts(p.prioridad)}</b></div>
        <div class="progress my-1" style="height:5px"><div class="progress-bar" style="width:${p.prioridad || 0}%"></div></div>
        <div class="d-flex flex-wrap gap-1">${chips(p)}</div></a>`;
    el.innerHTML = `<p class="pe-mini mb-2">Se califica solo con la información de cada proyecto: <b>Retorno</b> (TIR y payback de la evaluación financiera) · <b>Urgencia</b> (riesgo de oportunidad perdida) · <b>Riesgo</b> (riesgos abiertos y altos; menos riesgo, más puntos) · <b>Capacidad</b> (PM, su carga, equipo o cronograma y atraso). Pesos: ${crit.map((c) => `${CORTO(c.nombre)} ${c.peso || 0}%`).join(' · ')}. Pasa el mouse por cada puntaje para ver de dónde salió.</p>
      <div class="pe-obj mb-3">${grupos.map(([e, color, icono]) => { const ps = ord.filter((p) => (e ? p.distribucion === e : !ESTR.some(([k]) => k === p.distribucion))); return `<div class="pe-card" style="border-top:4px solid ${color}">
        <div class="d-flex align-items-center gap-2 mb-1"><i class="bi ${icono}" style="color:${color}"></i><b class="flex-grow-1">${e || 'Sin objetivo'}</b><span class="pe-mini">${ps.length} proyecto(s)</span></div>
        <div style="max-height:420px;overflow:auto">${ps.map(item).join('') || '<div class="pe-mini py-2">Sin proyectos.</div>'}</div></div>`; }).join('')}</div>
      <div class="dw-card p-0"><div class="px-3 py-2 border-bottom"><b>Ranking general</b> <span class="pe-mini">todos los proyectos</span></div><div class="table-responsive-md"><table class="table dw-table table-sm align-middle mb-0" data-dt="off"><thead><tr><th>#</th><th>Proyecto</th><th>Objetivo</th>${crit.map((c) => `<th class="text-center">${CORTO(c.nombre)}</th>`).join('')}<th>Puntaje</th></tr></thead>
        <tbody>${ord.map((p, n) => `<tr><td class="text-body-secondary">${n + 1}</td><td><a href="/staff/proyectos.html#p=${p.id}" class="text-decoration-none"><b>${esc(p.codigo)}</b></a> <span class="small">${esc(p.nombre)}</span></td>
          <td class="small">${esc(p.distribucion || '—')}</td>${crit.map((c) => { const v = p.puntajes[c.id]; return `<td class="text-center" title="${esc(p.auto?.[c.id] || '')}"><span class="badge rounded-pill text-bg-${tonoP(v)}">${v ?? '—'}</span></td>`; }).join('')}
          <td style="min-width:130px"><div class="d-flex gap-2 align-items-center"><div class="progress flex-grow-1" style="height:6px"><div class="progress-bar" style="width:${p.prioridad || 0}%"></div></div><b class="small">${pts(p.prioridad)}</b></div></td></tr>`).join('')}</tbody></table></div></div>`;
  }

  pintar();
});
