// 1. Dirección en una sola pantalla, de arriba abajo:
//   Objetivos estratégicos → sus portafolios (las plataformas o empresas) → proyectos por estrategia (Transformar · Fortalecer · Crecer)
//   y tipo de inversión · Tipos de inversión · Priorización ponderada · Configuración de la PMO (metodología, criterios, áreas, riesgos).
DW.ready.then(async (me) => {
  if (!me.pageAllowed) return;
  const { api, esc, toast } = window.App;
  const C = window.App.Crud;
  const view = document.querySelector('[data-view]'), seg = document.querySelector('[data-seg]');
  if (seg) seg.hidden = true;
  const V = await PM.viz();
  const RO = me.business.readOnly || !me.canManage;
  const PERSP = [['financiera', 'Financiera'], ['clientes', 'Clientes'], ['procesos', 'Procesos internos'], ['aprendizaje', 'Aprendizaje y crecimiento'], ['sostenibilidad', 'Sostenibilidad']];
  const EST_OBJ = { activo: ['Activo', 'primary'], logrado: ['Logrado', 'success'], pausado: ['Pausado', 'warning'], descartado: ['Descartado', 'secondary'] };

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
  const SEM = { verde: '#16a34a', amarillo: '#d97706', rojo: '#dc2626' };
  const colorSalud = (s) => (s == null ? '#94a3b8' : s >= 80 ? SEM.verde : s >= 60 ? SEM.amarillo : SEM.rojo);
  const proyLink = (p) => `<a class="pe-proy" href="/staff/proyectos.html#p=${p.id}" title="Salud ${p.salud ?? '—'}%"><span class="dot" style="background:${colorSalud(p.salud)}"></span><b>${esc(p.codigo)}</b> <span class="text-truncate">${esc(p.nombre)}</span><span class="ms-auto pe-mini">${p.avance != null ? `${p.avance}%` : ''}</span></a>`;
  const guardar = async (fn, ok) => { try { await fn(); toast(ok); await pintar(); } catch (x) { toast(x.message, false); } };

  async function formObjetivo(o) {
    const out = await C.form({ title: o ? 'Editar objetivo' : 'Nuevo objetivo estratégico', values: o || { perspectiva: 'financiera', estado: 'activo', avance: 0 },
      onDelete: o ? () => api(`/api/estrategia/objetivos/${o.id}`, { method: 'DELETE' }) : undefined,
      fields: [{ k: 'nombre', label: 'Objetivo', required: true, full: true }, { k: 'perspectiva', label: 'Perspectiva', type: 'select', options: PERSP }, { k: 'periodo', label: 'Periodo', placeholder: '2026-2027' },
        { k: 'indicador', label: 'Indicador (KPI)' }, { k: 'meta', label: 'Meta' }, { k: 'avance', label: 'Avance %', type: 'int' },
        { k: 'estado', label: 'Estado', type: 'select', options: Object.entries(EST_OBJ).map(([k, [l]]) => [k, l]) }, { k: 'responsable', label: 'Responsable' }, { k: 'descripcion', label: 'Descripción', type: 'long' }] });
    if (out === 'deleted') { toast('Objetivo borrado'); return pintar(); }
    if (!out) return;
    const body = { ...out, avance: Number(out.avance) || 0 };
    await guardar(() => api(o ? `/api/estrategia/objetivos/${o.id}` : '/api/estrategia/objetivos', { method: o ? 'PATCH' : 'POST', body }), 'Objetivo guardado');
  }
  const ESTR = [['Transformar', '#556B2F'], ['Fortalecer', '#64748b'], ['Crecer', '#16a34a']];
  async function formPlataforma(x, objetivo = null) {
    const out = await C.form({ title: x ? 'Editar portafolio' : 'Nuevo portafolio (plataforma o empresa)',
      values: x ? { ...x, objetivo_id: x.objetivo_id ?? '', color: x.color || '' } : { objetivo_id: objetivo ?? '', activo: true },
      onDelete: x ? () => api(`/api/pmo/catalogos/${x.id}`, { method: 'DELETE' }) : undefined,
      fields: [{ k: 'nombre', label: 'Nombre (empresa o plataforma)', required: true },
        { k: 'objetivo_id', label: 'Objetivo estratégico', type: 'select', options: [['', '— Sin objetivo —'], ...t.objetivos.map((o) => [o.id, o.nombre])] },
        { k: 'color', label: 'Color (#rrggbb)', placeholder: '#0047AB' }, { k: 'activo', label: 'Activo', type: 'bool', check: 'En uso', default: true },
        { k: 'detalle', label: 'Descripción', type: 'long' }] });
    if (out === 'deleted') { toast('Portafolio borrado'); return pintar(); }
    if (!out) return;
    const body = { ...out, tipo: 'plataforma', objetivo_id: out.objetivo_id ? Number(out.objetivo_id) : null, color: out.color || null };
    await guardar(() => api(x ? `/api/pmo/catalogos/${x.id}` : '/api/pmo/catalogos', { method: x ? 'PATCH' : 'POST', body }), 'Portafolio guardado').then(() => PM.todo(true));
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
    const btnEd = (attr) => (RO ? '' : `<button class="btn btn-sm btn-link p-0" ${attr} title="Editar" aria-label="Editar"><i class="bi bi-pencil"></i></button>`);
    const prom = (xs) => { const v = xs.map((p) => p.salud).filter((x) => x != null); return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null; };
    // Un portafolio: sus proyectos repartidos por estrategia y, dentro, por tipo de inversión
    const portafolio = (x) => {
      const ps = proys.filter((p) => p.plataforma_id === x.id);
      const cols = [...ESTR, ...(ps.some((p) => !ESTR.some(([e]) => e === p.distribucion)) ? [['', '#94a3b8']] : [])];
      return `<div class="pe-port" style="${x.color ? `border-color:${esc(x.color)}55` : ''}${x.activo ? '' : ';opacity:.6'}"><div class="top"><i class="bi bi-buildings ic" style="${x.color ? `color:${esc(x.color)}` : ''}"></i>
          <div class="flex-grow-1"><div class="d-flex align-items-center gap-2"><h3 class="h6 mb-0">${esc(x.nombre)}</h3><span class="badge text-bg-light">Portafolio</span>${x.activo ? '' : '<span class="badge text-bg-secondary">Inactivo</span>'}${btnEd(`data-epl="${x.id}"`)}</div>
          <div class="pe-mini">${ps.length} proyecto(s) · ${PM.money(ps.reduce((s, p) => s + (p.presupuesto || 0), 0))} · salud ${prom(ps) != null ? `${prom(ps)}%` : '—'}${x.detalle ? ` · ${esc(x.detalle)}` : ''}</div></div></div>
        <div class="bd">${ps.length ? cols.map(([e, col]) => {
          const pe = ps.filter((p) => (e ? p.distribucion === e : !ESTR.some(([k]) => k === p.distribucion)));
          const grupos = [...tipos.map((ti) => [ti.nombre, pe.filter((p) => p.tipo_inversion_id === ti.id)]), ['Sin tipo de inversión', pe.filter((p) => !tipos.some((ti) => ti.id === p.tipo_inversion_id))]].filter(([, xs]) => xs.length);
          return `<div class="pe-prog" style="border-left-color:${col}"><div class="d-flex align-items-center gap-2 mb-1"><h4>${e || 'Sin estrategia'}</h4><span class="badge rounded-pill text-bg-light border ms-auto">${pe.length}</span></div>
            ${grupos.map(([n, xs]) => `<div class="pe-mini fw-semibold mt-2">${esc(n)}</div>${xs.map(proyLink).join('')}`).join('') || '<div class="pe-mini">Sin proyectos.</div>'}</div>`;
        }).join('') : '<div class="pe-mini">Aún sin proyectos. Al crear un proyecto se escoge su plataforma, su estrategia y su tipo de inversión.</div>'}</div></div>`;
    };
    const objetivo = (o) => {
      const ps = plats.filter((x) => x.objetivo_id === o.id);
      return `<div class="pe-sec-obj mb-3"><div class="pe-card ${RO ? '' : 'click'} mb-2" data-eo="${o.id}"><div class="d-flex gap-2 align-items-start flex-wrap"><i class="bi bi-bullseye text-primary fs-5"></i>
          <div class="flex-grow-1" style="min-width:220px"><b>${esc(o.nombre)}</b> <span class="badge rounded-pill text-bg-${EST_OBJ[o.estado]?.[1] || 'light'}">${EST_OBJ[o.estado]?.[0] || esc(o.estado)}</span>
          <div class="pe-mini">${esc(PERSP.find(([k]) => k === o.perspectiva)?.[1] || '')}${o.indicador ? ` · ${esc(o.indicador)}` : ''}${o.meta ? ` · meta ${esc(o.meta)}` : ''} · ${ps.length} portafolio(s) · ${o.proyectos} proyecto(s)</div></div>
          <div style="min-width:180px"><div class="d-flex small"><span class="flex-grow-1">Avance</span><b>${o.avance || 0}%</b></div>${C.meter(o.avance || 0, 100)}</div>
          ${RO ? '' : `<button class="btn btn-sm btn-outline-primary" data-npl="${o.id}"><i class="bi bi-plus-lg me-1"></i>Portafolio</button>`}</div></div>
        <div class="ms-md-4">${ps.map(portafolio).join('') || '<div class="pe-mini mb-2">Sin portafolios todavía.</div>'}</div></div>`;
    };
    const sinObj = plats.filter((x) => !t.objetivos.some((o) => o.id === x.objetivo_id));

    view.innerHTML = `
      <section class="pe-sec"><div class="hd"><span class="n">1</span><h2>Objetivos estratégicos y portafolios</h2>${RO ? '' : '<button class="btn btn-sm btn-primary ms-auto" data-no><i class="bi bi-plus-lg me-1"></i>Nuevo objetivo</button>'}
        <p>Cada objetivo tiene sus portafolios (las plataformas o empresas). En cada portafolio, los proyectos se reparten por estrategia (Transformar · Fortalecer · Crecer) y por tipo de inversión. El color del punto es la salud del proyecto.</p></div>
        ${t.objetivos.map(objetivo).join('') || '<div class="pe-card pe-mini mb-3">Aún no hay objetivos estratégicos.</div>'}
        ${sinObj.length ? `<div class="pe-sec-obj mb-3"><div class="pe-card mb-2"><b class="text-body-secondary"><i class="bi bi-inbox me-1"></i>Portafolios sin objetivo</b><div class="pe-mini">Edítalos para ubicarlos en un objetivo.</div></div><div class="ms-md-4">${sinObj.map(portafolio).join('')}</div></div>` : ''}
        ${RO ? '' : '<button class="btn btn-sm btn-outline-primary" data-npl=""><i class="bi bi-plus-lg me-1"></i>Nuevo portafolio</button>'}</section>

      <section class="pe-sec"><div class="hd"><span class="n">2</span><h2>Tipos de inversión</h2>${RO ? '' : '<button class="btn btn-sm btn-outline-primary ms-auto" data-nti><i class="bi bi-plus-lg me-1"></i>Tipo de inversión</button>'}
        <p>Cómo se distribuye la inversión de cada estrategia dentro del portafolio.</p></div>
        <div class="d-flex flex-wrap gap-2">${tipos.map((ti) => `<span class="badge rounded-pill text-bg-light border fs-6 fw-normal ${ti.activo ? '' : 'opacity-50'}">${esc(ti.nombre)} <span class="text-body-secondary small">· ${proys.filter((p) => p.tipo_inversion_id === ti.id).length}</span> ${btnEd(`data-eti="${ti.id}"`)}</span>`).join('')}</div></section>

      <section class="pe-sec"><div class="hd"><span class="n">3</span><h2>Priorización</h2><p>Califica cada proyecto de 0 a 5 en los criterios; el puntaje ponderado (0–100) los ordena.</p></div><div data-prio></div></section>

      <section class="pe-sec"><div class="hd"><span class="n">4</span><h2>Configuración de la PMO</h2><p>Metodología, criterios de priorización, áreas y categorías de riesgo. ${RO ? 'Solo la PMO (propietario y administradores) la cambia; tú puedes consultarla.' : 'Solo la PMO la cambia; los PM la ven.'}</p></div><div data-cfg></div></section>`;

    if (!RO) {
      view.querySelector('[data-no]')?.addEventListener('click', () => formObjetivo(null));
      view.querySelectorAll('[data-eo]').forEach((el) => el.addEventListener('click', (e) => { if (e.target.closest('[data-npl]')) return; formObjetivo(t.objetivos.find((o) => o.id === Number(el.dataset.eo))); }));
      view.querySelectorAll('[data-npl]').forEach((b) => b.addEventListener('click', () => formPlataforma(null, b.dataset.npl ? Number(b.dataset.npl) : null)));
      view.querySelectorAll('[data-epl]').forEach((b) => b.addEventListener('click', () => formPlataforma(plats.find((x) => x.id === Number(b.dataset.epl)))));
      view.querySelector('[data-nti]')?.addEventListener('click', () => formTipo(null));
      view.querySelectorAll('[data-eti]').forEach((b) => b.addEventListener('click', () => formTipo(tipos.find((x) => x.id === Number(b.dataset.eti)))));
    }
    priorizacion(view.querySelector('[data-prio]'));
    PMConfig.montar(view.querySelector('[data-cfg]'), me, { onChanged: () => pintar() });
  }

  function priorizacion(el) {
    const crit = t.criterios.filter((c) => c.activo);
    el.innerHTML = `<div class="dv-g"><div class="dv-p"><h3>Ranking de priorización</h3><div class="sub">Puntaje ponderado 0–100 con los criterios de la sección 4</div><div data-r></div></div>
      <div class="dv-p"><h3>Criterios y pesos</h3><div class="sub">Se editan en la sección 4</div>${crit.map((c) => `<div class="d-flex small mb-1"><span class="flex-grow-1">${esc(c.nombre)}</span><b>${c.peso || 0}%</b></div>`).join('') || '<p class="small">Sin criterios.</p>'}</div></div>
      <div class="dw-card p-0 p-md-2"><div class="table-responsive-md"><table class="table dw-table align-middle mb-0" data-dt="off"><thead><tr><th>Proyecto</th><th>Estado</th><th>Presupuesto</th>${crit.map((c) => `<th class="small">${esc(c.nombre)}</th>`).join('')}<th>Puntaje</th><th></th></tr></thead>
      <tbody>${t.ranking.map((p) => `<tr data-id="${p.id}"><td data-label="Proyecto" class="dw-td-main"><a href="/staff/proyectos.html#p=${p.id}" class="text-decoration-none"><b>${esc(p.codigo)}</b></a> ${esc(p.nombre)}</td><td data-label="Estado">${PM.estado(p.estado)}</td><td data-label="Presupuesto">${PM.money(p.presupuesto)}</td>
        ${crit.map((c) => `<td data-label="${esc(c.nombre)}">${RO ? (p.puntajes[c.id] ?? '—') : `<select class="form-select form-select-sm" data-c="${c.id}" style="width:70px">${['', 0, 1, 2, 3, 4, 5].map((v) => `<option ${String(p.puntajes[c.id] ?? '') === String(v) ? 'selected' : ''}>${v}</option>`).join('')}</select>`}</td>`).join('')}
        <td data-label="Puntaje"><b>${p.prioridad != null ? String(p.prioridad).replace('.', ',') : '—'}</b></td><td>${RO ? '' : '<button class="btn btn-sm btn-primary" data-g>Guardar</button>'}</td></tr>`).join('')}</tbody></table></div></div>`;
    const rk = t.ranking.filter((p) => p.prioridad != null).slice(0, 10);
    if (rk.length) V.ranking(el.querySelector('[data-r]'), rk.map((p) => ({ nombre: `${p.codigo} · ${p.nombre}`, valor: p.prioridad, detalle: PM.ESTADOS[p.estado][0] })), { fmt: (v) => `${String(v).replace('.', ',')} pts` });
    else el.querySelector('[data-r]').innerHTML = '<p class="small text-body-secondary">Califica los proyectos de 0 a 5 en cada criterio (abajo) para ordenarlos.</p>';
    el.onclick = async (e) => {
      const b = e.target.closest('[data-g]'); if (!b) return;
      const tr = b.closest('tr'), puntajes = {};
      tr.querySelectorAll('[data-c]').forEach((s) => { if (s.value !== '') puntajes[s.dataset.c] = Number(s.value); });
      try { const r = await api(`/api/estrategia/priorizar/${tr.dataset.id}`, { method: 'PUT', body: { puntajes } }); toast(`Puntaje: ${r.prioridad ?? '—'}`); pintar(); } catch (x) { toast(x.message, false); }
    };
  }
  pintar();
});
