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

      <section class="pe-sec"><div class="hd"><span class="n">4</span><h2>Priorización</h2><p>Califica cada proyecto de 0 a 5 en los criterios; el puntaje ponderado (0–100) los ordena.</p></div><div data-prio></div></section>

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

  function priorizacion(el) {
    const crit = t.criterios.filter((c) => c.activo), manuales = crit.filter((c) => !c.auto);
    const celda = (p, c) => {
      const v = p.puntajes[c.id];
      if (c.auto) return `<td data-label="${esc(c.nombre)}" class="text-center" title="${esc(p.auto[c.id] || '')}">${v != null ? `<span class="badge rounded-pill text-bg-${v >= 4 ? 'success' : v >= 3 ? 'warning' : 'danger'}">${v}</span>` : '<span class="small text-body-secondary">sin datos</span>'}<div class="pe-mini text-truncate" style="max-width:150px">${esc(p.auto[c.id] || '')}</div></td>`;
      return `<td data-label="${esc(c.nombre)}">${RO ? (v ?? '—') : `<select class="form-select form-select-sm" data-c="${c.id}" style="width:70px">${['', 0, 1, 2, 3, 4, 5].map((x) => `<option ${String(v ?? '') === String(x) ? 'selected' : ''}>${x}</option>`).join('')}</select>`}</td>`;
    };
    el.innerHTML = `<div class="dv-g"><div class="dv-p"><h3>Ranking de priorización</h3><div class="sub">Puntaje ponderado 0–100</div><div data-r></div></div>
      <div class="dv-p"><h3>Criterios y pesos</h3><div class="sub">Los marcados <span class="badge text-bg-info">auto</span> se calculan solos con la información de cada proyecto</div>
        ${crit.map((c) => `<div class="d-flex small mb-1 gap-1"><span class="flex-grow-1">${esc(c.nombre)} ${c.auto ? '<span class="badge text-bg-info">auto</span>' : ''}</span><b>${c.peso || 0}%</b></div>`).join('') || '<p class="small">Sin criterios: agrégalos en la sección 5.</p>'}
        <div class="pe-mini mt-2"><b>Retorno financiero:</b> TIR y payback de la evaluación financiera · <b>Urgencia:</b> riesgo de oportunidad perdida · <b>Riesgo:</b> riesgos abiertos y altos (menos riesgo, más puntos) · <b>Capacidad:</b> PM asignado, su carga de proyectos, equipo o cronograma y si va atrasado.${manuales.length ? ` Los demás (${manuales.map((c) => esc(c.nombre)).join(', ')}) los califica la PMO.` : ''}</div></div></div>
      <div class="dw-card p-0 p-md-2"><div class="table-responsive-md"><table class="table dw-table align-middle mb-0" data-dt="off"><thead><tr><th>#</th><th>Proyecto</th><th>Estado</th>${crit.map((c) => `<th class="small">${esc(c.nombre)}${c.auto ? ' <span class="badge text-bg-info">auto</span>' : ''}</th>`).join('')}<th>Puntaje</th>${RO || !manuales.length ? '' : '<th></th>'}</tr></thead>
      <tbody>${t.ranking.map((p, n) => `<tr data-id="${p.id}"><td class="text-body-secondary">${p.prioridad != null ? n + 1 : ''}</td><td data-label="Proyecto" class="dw-td-main"><a href="/staff/proyectos.html#p=${p.id}" class="text-decoration-none"><b>${esc(p.codigo)}</b></a> ${esc(p.nombre)}</td><td data-label="Estado">${PM.estado(p.estado)}</td>
        ${crit.map((c) => celda(p, c)).join('')}
        <td data-label="Puntaje"><b>${p.prioridad != null ? String(p.prioridad).replace('.', ',') : '—'}</b></td>${RO || !manuales.length ? '' : '<td><button class="btn btn-sm btn-primary" data-g>Guardar</button></td>'}</tr>`).join('')}</tbody></table></div></div>`;
    const rk = t.ranking.filter((p) => p.prioridad != null).slice(0, 10);
    if (rk.length) V.ranking(el.querySelector('[data-r]'), rk.map((p) => ({ nombre: `${p.codigo} · ${p.nombre}`, valor: p.prioridad, detalle: PM.ESTADOS[p.estado][0] })), { fmt: (v) => `${String(v).replace('.', ',')} pts` });
    else el.querySelector('[data-r]').innerHTML = '<p class="small text-body-secondary">Sin puntajes todavía: agrega la evaluación financiera, los riesgos y el PM de los proyectos.</p>';
    el.onclick = async (e) => {
      const b = e.target.closest('[data-g]'); if (!b) return;
      const tr = b.closest('tr'), puntajes = {};
      tr.querySelectorAll('[data-c]').forEach((s) => { if (s.value !== '') puntajes[s.dataset.c] = Number(s.value); });
      try { const r = await api(`/api/estrategia/priorizar/${tr.dataset.id}`, { method: 'PUT', body: { puntajes } }); toast(`Puntaje: ${r.prioridad ?? '—'}`); pintar(); } catch (x) { toast(x.message, false); }
    };
  }
  pintar();
});
