// 1. Dirección estratégica en una sola pantalla, de arriba abajo:
//   Objetivos estratégicos → Portafolios (y dentro sus programas, y dentro sus proyectos) → Priorización ponderada.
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
  async function formPortafolio(x, { tipo = 'portafolio', padre = null } = {}) {
    const esProg = (x?.tipo || tipo) === 'programa';
    const ports = t.portafolios.filter((p) => p.tipo === 'portafolio' && p.id !== x?.id);
    const out = await C.form({ title: x ? `Editar ${esProg ? 'programa' : 'portafolio'}` : esProg ? 'Nuevo programa' : 'Nuevo portafolio',
      values: x ? { ...x, padre_id: x.padre_id ?? '', objetivo_id: x.objetivo_id ?? '' } : { padre_id: padre ?? '', estado: 'activo' },
      onDelete: x ? () => api(`/api/estrategia/portafolios/${x.id}`, { method: 'DELETE' }) : undefined,
      fields: [{ k: 'nombre', label: 'Nombre', required: true },
        ...(esProg ? [{ k: 'padre_id', label: 'Portafolio al que pertenece', type: 'select', options: [['', '— Sin portafolio —'], ...ports.map((p) => [p.id, p.nombre])] }] : []),
        { k: 'objetivo_id', label: 'Objetivo estratégico', type: 'select', options: [['', '—'], ...t.objetivos.map((o) => [o.id, o.nombre])] },
        { k: 'responsable', label: 'Responsable' }, { k: 'presupuesto', label: 'Presupuesto asignado', type: 'money' },
        { k: 'estado', label: 'Estado', type: 'select', options: [['activo', 'Activo'], ['cerrado', 'Cerrado']] }, { k: 'descripcion', label: 'Descripción', type: 'long' }] });
    if (out === 'deleted') { toast('Borrado'); return pintar(); }
    if (!out) return;
    const body = { ...out, tipo: x?.tipo || tipo, padre_id: esProg && out.padre_id ? Number(out.padre_id) : null, objetivo_id: out.objetivo_id ? Number(out.objetivo_id) : null, presupuesto: Number(out.presupuesto) || 0 };
    await guardar(() => api(x ? `/api/estrategia/portafolios/${x.id}` : '/api/estrategia/portafolios', { method: x ? 'PATCH' : 'POST', body }), esProg ? 'Programa guardado' : 'Portafolio guardado');
  }

  async function pintar() {
    if (!t) { view.innerHTML = '<div data-sk></div>'; V?.esqueleto(view.querySelector('[data-sk]'), 3); }
    t = await api('/api/estrategia/tablero');
    const proys = t.ranking;
    const objN = new Map(t.objetivos.map((o) => [o.id, o.nombre]));
    const ports = t.portafolios.filter((p) => p.tipo === 'portafolio');
    const progs = t.portafolios.filter((p) => p.tipo === 'programa');
    const resumen = (x) => `<div class="pe-mini">${x.proyectos} proyecto(s) · avance ${PM.pct(x.avance_proyectos)} · salud ${x.salud != null ? `${x.salud}%` : '—'}</div>${C.meter(x.ejecutado, x.comprometido || x.presupuesto)}<div class="pe-mini mt-1">Ejecutado ${PM.money(x.ejecutado)} de ${PM.money(x.comprometido || x.presupuesto)}</div>`;
    const btnEd = (attr) => (RO ? '' : `<button class="btn btn-sm btn-link p-0 ms-auto" ${attr} title="Editar" aria-label="Editar"><i class="bi bi-pencil"></i></button>`);
    const programa = (g) => {
      const ps = proys.filter((p) => p.programa_id === g.id);
      return `<div class="pe-prog"><div class="d-flex align-items-center gap-2 mb-1"><i class="bi bi-diagram-3 text-primary"></i><h4>${esc(g.nombre)}</h4>${btnEd(`data-ep="${g.id}"`)}</div>
        ${g.responsable ? `<div class="pe-mini mb-1">Responsable: ${esc(g.responsable)}</div>` : ''}${resumen(g)}
        <div class="mt-2">${ps.map(proyLink).join('') || '<div class="pe-mini">Sin proyectos. Asígnalos desde «Editar proyecto».</div>'}</div></div>`;
    };
    const sueltosDe = (pid) => proys.filter((p) => p.portafolio_id === pid && !progs.some((g) => g.id === p.programa_id));
    const portafolio = (x) => {
      const hijos = progs.filter((g) => g.padre_id === x.id), sueltos = sueltosDe(x.id);
      return `<div class="pe-port"><div class="top"><i class="bi bi-collection ic"></i><div class="flex-grow-1"><div class="d-flex align-items-center gap-2"><h3 class="h6 mb-0">${esc(x.nombre)}</h3><span class="badge text-bg-light">Portafolio</span>${x.estado === 'cerrado' ? '<span class="badge text-bg-secondary">Cerrado</span>' : ''}${btnEd(`data-ep="${x.id}"`)}</div>
          <div class="pe-mini">${x.objetivo_id ? `<i class="bi bi-bullseye me-1"></i>${esc(objN.get(x.objetivo_id) || '')} · ` : ''}${hijos.length} programa(s)${x.responsable ? ` · ${esc(x.responsable)}` : ''}</div></div><div style="min-width:200px">${resumen(x)}</div></div>
        <div class="bd">${hijos.map(programa).join('')}
          ${sueltos.length ? `<div class="pe-prog" style="border-left-color:#94a3b8"><div class="d-flex align-items-center gap-2 mb-1"><i class="bi bi-folder2-open text-body-secondary"></i><h4>Proyectos sin programa</h4></div>${sueltos.map(proyLink).join('')}</div>` : ''}
          ${RO ? '' : `<button class="pe-add" data-np="${x.id}"><span><i class="bi bi-plus-lg me-1"></i>Agregar programa</span></button>`}</div></div>`;
    };
    const huerfanos = progs.filter((g) => !ports.some((p) => p.id === g.padre_id));
    const sinNada = proys.filter((p) => !p.portafolio_id && !p.programa_id);

    view.innerHTML = `
      <section class="pe-sec"><div class="hd"><span class="n">1</span><h2>Objetivos estratégicos</h2>${RO ? '' : '<button class="btn btn-sm btn-primary ms-auto" data-no><i class="bi bi-plus-lg me-1"></i>Nuevo objetivo</button>'}
        <p>Qué quiere lograr la organización. Cada portafolio y cada proyecto debería aportar a uno.${t.sin_objetivo ? ` <span class="text-warning-emphasis"><i class="bi bi-exclamation-triangle"></i> ${t.sin_objetivo} proyecto(s) sin objetivo.</span>` : ''}</p></div>
        <div class="pe-obj">${t.objetivos.map((o) => `<div class="pe-card ${RO ? '' : 'click'}" data-eo="${o.id}"><div class="d-flex gap-2 align-items-start"><i class="bi bi-bullseye text-primary"></i><b class="flex-grow-1">${esc(o.nombre)}</b><span class="badge rounded-pill text-bg-${EST_OBJ[o.estado]?.[1] || 'light'}">${EST_OBJ[o.estado]?.[0] || esc(o.estado)}</span></div>
          <div class="pe-mini my-1">${esc(PERSP.find(([k]) => k === o.perspectiva)?.[1] || '')}${o.indicador ? ` · ${esc(o.indicador)}` : ''}${o.meta ? ` · meta ${esc(o.meta)}` : ''}</div>
          <div class="d-flex small"><span class="flex-grow-1">Avance</span><b>${o.avance || 0}%</b></div>${C.meter(o.avance || 0, 100)}
          <div class="pe-mini mt-1">${o.proyectos} proyecto(s) · ${PM.money(o.presupuesto)} · avance de sus proyectos ${PM.pct(o.avance_proyectos)}</div></div>`).join('')
          || '<div class="pe-card pe-mini">Aún no hay objetivos estratégicos.</div>'}</div></section>

      <section class="pe-sec"><div class="hd"><span class="n">2</span><h2>Portafolios y programas</h2>${RO ? '' : '<button class="btn btn-sm btn-primary ms-auto" data-npf><i class="bi bi-plus-lg me-1"></i>Nuevo portafolio</button>'}
        <p>Un portafolio agrupa programas; cada programa agrupa proyectos relacionados. El color del punto es la salud del proyecto.</p></div>
        ${ports.map(portafolio).join('') || '<div class="pe-card pe-mini mb-3">Aún no hay portafolios. Crea uno y agrega dentro sus programas.</div>'}
        ${huerfanos.length || sinNada.length ? `<div class="pe-port" style="border-style:dashed;border-color:var(--bs-border-color);background:none"><div class="top"><i class="bi bi-inbox ic text-body-secondary"></i><div><h3 class="h6 mb-0">Sin portafolio</h3><div class="pe-mini">Programas y proyectos que aún no están en ningún portafolio</div></div></div>
          <div class="bd">${huerfanos.map(programa).join('')}${sinNada.length ? `<div class="pe-prog" style="border-left-color:#94a3b8"><h4 class="mb-1">Proyectos sueltos</h4>${sinNada.map(proyLink).join('')}</div>` : ''}</div></div>` : ''}</section>

      <section class="pe-sec"><div class="hd"><span class="n">3</span><h2>Priorización</h2><p>Califica cada proyecto de 0 a 5 en los criterios; el puntaje ponderado (0–100) los ordena.</p></div><div data-prio></div></section>

      <section class="pe-sec"><div class="hd"><span class="n">4</span><h2>Configuración de la PMO</h2><p>Metodología, criterios de priorización y catálogos. ${RO ? 'Solo la PMO (propietario y administradores) la cambia; tú puedes consultarla.' : 'Solo la PMO la cambia; los PM la ven.'}</p></div><div data-cfg></div></section>`;

    view.querySelector('[data-no]')?.addEventListener('click', () => formObjetivo(null));
    view.querySelector('[data-npf]')?.addEventListener('click', () => formPortafolio(null));
    if (!RO) {
      view.querySelectorAll('[data-eo]').forEach((el) => el.addEventListener('click', () => formObjetivo(t.objetivos.find((o) => o.id === Number(el.dataset.eo)))));
      view.querySelectorAll('[data-ep]').forEach((b) => b.addEventListener('click', () => formPortafolio(t.portafolios.find((p) => p.id === Number(b.dataset.ep)))));
      view.querySelectorAll('[data-np]').forEach((b) => b.addEventListener('click', () => formPortafolio(null, { tipo: 'programa', padre: Number(b.dataset.np) })));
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
