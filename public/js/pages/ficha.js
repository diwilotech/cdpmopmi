// Ficha del proyecto con el flujo del programa original: menú a la izquierda, encabezado con los datos del proyecto
// e historial de aprobaciones a la derecha.
//   Módulos del proyecto: Ideación · Factibilidad · Desarrollo · Cierre (documentación necesaria de cada etapa)
//   Costos: Costo general (presupuesto vs. ejecutado por mes, por tipo y por años) · Órdenes internas (solicitudes y órdenes) · Evaluación financiera
//   Tiempos: Planeación (Gantt; al elegir una tarea se avanza desde el encabezado) · Kanban por % de avance
//   Gestión: Riesgo (matriz del original) · Control de cambios     General: Info del proyecto     Más: equipo, auditorías, cierre, documentación PMI, historial
(function () {
  const { api, esc, toast, confirm } = window.App;
  const C = window.App.Crud;
  const money = (n) => C.money(n || 0);
  const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const TIPOS = [['capex', 'Capex', '#F59E0B'], ['gcapex', 'Gcapex', '#14B8A6'], ['opex', 'Opex', '#8B5CF6']];
  const ETAPA_TXT = {
    ideacion: ['bi-lightbulb', 'Ideación del proyecto', 'Explora las fases iniciales de concepción y desarrollo de ideas para el proyecto. Aquí se documentan las sesiones de lluvia de ideas, los prototipos iniciales y la definición del problema a resolver.'],
    factibilidad: ['bi-check2-circle', 'Factibilidad del proyecto', 'Evalúa si el proyecto es viable técnica, financiera y operativamente antes de invertir en su desarrollo.'],
    desarrollo: ['bi-code-slash', 'Desarrollo del proyecto', 'Documenta la construcción, las pruebas y el avance del proyecto hasta su puesta en marcha.'],
    cierre: ['bi-flag', 'Cierre del proyecto', 'Formaliza la entrega, el acta de cierre y las lecciones aprendidas.'],
    cambios: ['bi-arrow-left-right', 'Control de cambios', 'Documenta y aprueba cualquier modificación al alcance, cronograma o presupuesto del proyecto, de manera estructurada y evitando desviaciones inesperadas.'],
  };
  const MENU = [
    ['Módulo documental', [['ideacion', 'Ideación', 'bi-lightbulb'], ['factibilidad', 'Factibilidad', 'bi-check2-circle'], ['desarrollo', 'Desarrollo', 'bi-code-slash'], ['cierre', 'Cierre', 'bi-flag']]],
    ['Costos', [['costo', 'Costo general', 'bi-currency-dollar', 'planificacion'], ['ordenes', 'Órdenes internas', 'bi-file-earmark-text', 'oficina'], ['financiera', 'Evaluación financiera', 'bi-graph-up-arrow']]],
    ['Tiempos', [['planeacion', 'Planeación', 'bi-calendar3', 'planificacion'], ['kanban', 'Kanban', 'bi-kanban', 'planificacion']]],
    ['Gestión', [['riesgo', 'Riesgo', 'bi-exclamation-triangle', 'control'], ['cambios', 'Control de cambios', 'bi-arrow-left-right']]],
    ['General', [['info', 'Info del proyecto', 'bi-info-circle']]],
    ['Más', [['equipo', 'Equipo', 'bi-people', 'planificacion'], ['auditorias', 'Revisión PMO', 'bi-clipboard-check', 'control'], ['historial', 'Historial', 'bi-clock-history']]],
  ];
  const T_SOL = { pendiente: ['Pendiente', 'warning'], aprobada: ['Aprobada', 'success'], rechazada: ['Rechazada', 'danger'] };
  const T_OI = { borrador: ['Borrador', 'secondary'], pendiente: ['Pendiente', 'warning'], aprobada: ['Aprobada', 'success'], rechazada: ['Rechazada', 'danger'], en_ejecucion: ['En ejecución', 'primary'], completada: ['Cerrada', 'dark'], anulada: ['Anulada', 'light'] };
  const T_APR = { proyecto: 'Solicitud/Aprobación', orden: 'Orden interna', solicitud: 'Solicitud de orden interna', cambio: 'Control de cambios', entregable: 'Entregable', documento: 'Documento', cierre: 'Cierre' };
  const ESTRATEGIAS = [['evitar', 'Evitar'], ['mitigar', 'Mitigar'], ['transferir', 'Transferir'], ['aceptar', 'Aceptar'], ['escalar', 'Escalar'], ['explotar', 'Explotar'], ['mejorar', 'Mejorar'], ['compartir', 'Compartir']];
  const EST_ACC = ['Por hacer', 'En progreso', 'Listo'];
  const pctOpts = (v) => Array.from({ length: 11 }, (_, i) => i * 10).map((n) => `<option value="${n}" ${Number(v) === n ? 'selected' : ''}>${n}%</option>`).join('');
  const colorNivel = (n) => (n == null ? '' : n >= 50 ? 'background:#fecaca' : n >= 25 ? 'background:#fde68a' : 'background:#bbf7d0');
  const chip = (map, k) => { const [l, t] = map[k] || [k || '—', 'light']; return `<span class="badge rounded-pill text-bg-${t}">${esc(l)}</span>`; };
  const fecha = (ms) => (ms ? new Date(ms - 5 * 3600000).toISOString().slice(0, 16).replace('T', ' ') : '');
  const durDias = (t) => (t.inicio && t.fin ? Math.round((Date.parse(t.fin) - Date.parse(t.inicio)) / 86400000) + 1 : 0);

  const st = document.createElement('style');
  st.textContent = `.pmf{display:grid;grid-template-columns:210px minmax(0,1fr);gap:14px;align-items:start}
.pmf-nav{position:sticky;top:8px;background:var(--bs-body-bg);border:1px solid var(--bs-border-color);border-radius:14px;padding:8px}
.pmf-nav .g{font-size:.7rem;text-transform:uppercase;letter-spacing:.06em;color:var(--bs-secondary-color);font-weight:700;margin:10px 8px 4px}
.pmf-nav button{display:flex;gap:8px;align-items:center;width:100%;border:0;background:none;text-align:left;padding:6px 10px;border-radius:9px;font-size:.88rem;color:inherit}
.pmf-nav button:hover{background:rgba(var(--bs-body-color-rgb),.05)}.pmf-nav button.on{background:var(--dw-p,#4f46e5);color:#fff}
.pmf-info{display:grid;grid-template-columns:1fr 1fr;gap:2px 20px;font-size:.84rem;margin:6px 0 12px}.pmf-info span{color:var(--bs-secondary-color)}
.pmf-sec{font-size:.86rem;color:var(--bs-secondary-color);margin-bottom:12px}.pmf-sec h3{font-size:1rem;color:var(--bs-body-color);margin:0 0 4px}
.pmf-card{border:1px solid var(--bs-border-color);border-radius:12px;margin-bottom:14px;overflow:hidden;background:var(--bs-body-bg)}
.pmf-card>.hd{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:9px 12px;color:#fff;background:var(--pmf-c,#5b8def)}
.pmf-card>.hd h4{font-size:.98rem;margin:0}.pmf-card>.bd{padding:10px 12px}.pmf-card>.ft{padding:6px 12px;font-size:.78rem;color:var(--bs-secondary-color);border-top:1px solid var(--bs-border-color)}
.pmf-req{columns:3 200px;font-size:.8rem;color:var(--bs-secondary-color);margin:0 0 10px;padding-left:1rem}.pmf-req .ok{color:#16a34a}
.pmf-grid input{min-width:92px;font-size:.78rem;padding:2px 6px;text-align:right}.pmf-grid th,.pmf-grid td{white-space:nowrap;font-size:.78rem;padding:4px}
.pmf-tarea{border:1px solid var(--bs-border-color);border-radius:12px;padding:10px 12px;margin-bottom:12px;background:color-mix(in srgb,var(--dw-p,#4f46e5) 5%,transparent)}
.pmf-steps{display:flex;gap:6px;flex-wrap:wrap}.pmf-steps .btn{min-width:74px}
.pmf-kb{display:grid;grid-template-columns:repeat(6,minmax(140px,1fr));gap:8px;overflow-x:auto}.pmf-kb .col{background:rgba(var(--bs-body-color-rgb),.03);border:1px dashed var(--bs-border-color);border-radius:12px;padding:6px;min-height:160px}
.pmf-kb .ch{background:var(--dw-p,#4f46e5);color:#fff;border-radius:8px;text-align:center;font-weight:700;font-size:.85rem;padding:4px;margin-bottom:6px}
.pmf-kb .card{border-left:4px solid var(--dw-p,#4f46e5);padding:6px 8px;font-size:.78rem;margin-bottom:6px;cursor:grab}.pmf-kb .col.sobre{outline:2px solid var(--dw-p,#4f46e5)}
.pmf-flujo{display:flex;flex-wrap:wrap;gap:10px;align-items:stretch}.pmf-flujo .paso{flex:1 1 180px;border:1px solid var(--bs-border-color);border-radius:10px;padding:8px 10px;font-size:.8rem}
.pmf-flujo .paso b{display:block;margin-bottom:4px;color:var(--dw-p,#4f46e5)}.pmf-flujo .paso div{display:flex;gap:6px;align-items:center}
.pmf-rg textarea{font-size:.78rem}.pmf-rg td{vertical-align:top;font-size:.78rem}.pmf-rg .input-group-text{font-size:.72rem;min-width:84px}

@media(max-width:767px){.pmf{grid-template-columns:1fr}.pmf-nav{position:static;display:flex;gap:4px;overflow-x:auto;padding:6px}.pmf-nav .g{display:none}.pmf-nav button{white-space:nowrap;width:auto}.pmf-info{grid-template-columns:1fr}}`;
  document.head.appendChild(st);

  async function ficha(host, id, { volver } = {}) {
    const V = await PM.viz();
    const me = window.DW?.me || {};
    const activos = new Set(me.modules.map((m) => m.id));
    let sec = new URLSearchParams(location.hash.slice(1)).get('t') || '';
    host.innerHTML = '<div data-sk></div>'; V?.esqueleto(host.querySelector('[data-sk]'), 4);
    let f, cat;
    const cargar = async () => { [f, cat] = await Promise.all([api(`/api/proyectos/${id}/ficha`), PM.todo()]); };
    try { await cargar(); } catch (x) { host.innerHTML = `<div class="dw-card text-danger">${esc(x.message)}</div>`; return; }
    const ed = () => f.editable && !me.business?.readOnly;
    // Lo que la PMO marcó «No aplica» en la ruta del proyecto no se muestra en el menú
    const SEC_NO = { riesgo: ['riesgo'], cambios: ['cambios'], ordenes: ['ordenes'], equipo: ['equipo'], planeacion: ['planeacion'], kanban: ['avance'], costo: ['costo'], financiera: ['financiera', 'oportunidad'] };
    const oculta = (k) => { const no = (() => { try { return JSON.parse(f.proyecto.no_aplica || '{}'); } catch { return {}; } })(); return !!SEC_NO[k] && SEC_NO[k].every((x) => x in no); };
    let menu;
    const armarMenu = () => { menu = MENU.map(([g, items]) => [g, items.filter((x) => (!x[3] || activos.has(x[3])) && !oculta(x[0]))]).filter(([, items]) => items.length); if (!menu.some(([, items]) => items.some((x) => x[0] === sec))) sec = ['ideacion', 'factibilidad', 'desarrollo', 'cierre'].includes(f.proyecto.estado_flujo) ? f.proyecto.estado_flujo : f.proyecto.estado_flujo === 'terminado' ? 'cierre' : 'ideacion'; };
    armarMenu();

    function pintarMarco() {
      armarMenu();
      const p = f.proyecto;
      host.innerHTML = `<div class="pmf">
        <nav class="pmf-nav pm-noprint" aria-label="Módulos del proyecto">${menu.map(([g, items]) => `<div class="g">${esc(g)}</div>${items.map(([k, l, i]) => `<button type="button" data-sec="${k}" class="${k === sec ? 'on' : ''}"><i class="bi ${i}"></i>${esc(l)}</button>`).join('')}`).join('')}</nav>
        <div class="pmf-main">
          <div class="pm-head mb-1"><div class="d-flex flex-wrap align-items-center gap-2">${volver ? '<button class="btn btn-sm btn-light pm-noprint" data-volver aria-label="Volver a la lista"><i class="bi bi-arrow-left"></i></button>' : ''}<div><h2 class="mb-0">${esc(p.nombre)}</h2><div class="small text-body-secondary">${PM.proyMeta(p).map(esc).join(' · ')}</div></div>
            ${ed() && f.puede_aprobar ? `<div class="input-group input-group-sm w-auto pm-noprint" title="Cambio manual de la PMO (el PM pide la aprobación en cada etapa)"><span class="input-group-text">Estado</span><select class="form-select form-select-sm" data-estado aria-label="Estado del proyecto">${Object.entries(f.estados).map(([k, l]) => `<option value="${k}" ${k === p.estado_flujo ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><button class="btn btn-outline-primary" data-g-estado title="Guardar estado" aria-label="Guardar estado"><i class="bi bi-save"></i></button></div>` : `<span class="badge rounded-pill text-bg-primary">${esc(f.estados[p.estado_flujo])}</span>`}${PM.semaforo(f.ind)}</div>
            <div class="d-flex flex-wrap gap-2 pm-noprint">${ed() ? '<button class="btn btn-sm btn-outline-secondary" data-pms><i class="bi bi-people me-1"></i>PM</button><button class="btn btn-sm btn-outline-secondary" data-editar><i class="bi bi-pencil me-1"></i>Editar</button>' : ''}
              <button class="btn btn-sm btn-outline-success" data-prog><i class="bi bi-bar-chart-line me-1"></i>Progreso</button><button class="btn btn-sm btn-outline-primary" data-informe><i class="bi bi-printer me-1"></i>Informe</button></div></div>
          <div class="pmf-info"><div><span>Plataforma:</span> ${esc(p.plataforma || '—')}</div><div><span>Distribución estratégica:</span> ${esc(p.distribucion || '—')}</div>
            <div><span>Año:</span> ${esc(String(p.fecha_inicio || '').slice(0, 4) || '—')}</div><div><span>Método / Costo / Tiempo:</span> ${p.peso_metodo}% / ${p.peso_costo}% / ${p.peso_tiempo}%</div>
            <div><span>PM:</span> ${f.pms.length ? f.pms.map((x) => esc(x.nombre)).join(', ') : '<span class="text-danger">sin PM</span>'}</div><div><span>Tipo de inversión:</span> ${esc(p.tipo_inversion || '—')}</div></div>
          ${!f.editable ? '<div class="alert alert-light small py-2"><i class="bi bi-eye me-1"></i>Puedes ver este proyecto. Para cambiarlo, pide a uno de sus PM o a un administrador que te agregue como PM.</div>' : ''}
          <div data-cuerpo></div></div></div>`;
      host.querySelector('[data-volver]')?.addEventListener('click', volver);
      host.querySelector('[data-g-estado]')?.addEventListener('click', async () => {
        const nuevo = host.querySelector('[data-estado]').value;
        if (nuevo === p.estado_flujo) return toast('El proyecto ya está en ese estado');
        try { await api(`/api/proyectos/${id}/estado`, { method: 'PUT', body: { estado: nuevo } }); toast(`Estado: ${f.estados[nuevo]}`); await refrescar(); }
        catch (x) { toast(x.message, false); host.querySelector('[data-estado]').value = p.estado_flujo; }
      });
      host.querySelector('[data-pms]')?.addEventListener('click', () => PM.editarPMs(f, refrescar));
      host.querySelector('[data-editar]')?.addEventListener('click', async () => { if (await PM.formProyecto(f.proyecto)) refrescar(); });
      host.querySelector('[data-prog]').addEventListener('click', () => PM.progreso(id));
      host.querySelector('[data-informe]').addEventListener('click', () => PM.informe(f));
      host.querySelectorAll('[data-sec]').forEach((b) => b.addEventListener('click', () => ir(b.dataset.sec)));
    }
    async function refrescar() { await cargar(); await PM.lista(true); pintarMarco(); await seccion(sec); }
    function ir(k) {
      sec = k;
      const h = new URLSearchParams(location.hash.slice(1)); h.set('t', k); history.replaceState(null, '', `#${h}`);
      host.querySelectorAll('[data-sec]').forEach((b) => b.classList.toggle('on', b.dataset.sec === k));
      seccion(k);
    }
    const tarjeta = (titulo, color, cuerpo, { botones = '', pie = '' } = {}) => `<div class="pmf-card" style="--pmf-c:${color}"><div class="hd"><h4>${titulo}</h4><div class="d-flex gap-2">${botones}</div></div><div class="bd">${cuerpo}</div>${pie ? `<div class="ft"><i class="bi bi-info-circle me-1"></i>${pie}</div>` : ''}</div>`;
    // Documentos en fuente externa (Oficina PMO): botón a la carpeta del proyecto (o para crearla y guardar su enlace)
    // Documentación (Oficina PMO): en la app (editor tipo notas y archivos), en una carpeta externa o en ambos
    const externo = () => ['externo', 'ambos'].includes(cat?.docs?.modo);
    const enApp = () => cat?.docs?.modo !== 'externo';
    const provDocs = () => PM.PROV_DOCS[cat?.docs?.proveedor] || 'la carpeta externa';
    const carpetaBtn = () => (!externo() ? '' : f.proyecto.enlace_doc
      ? `<a class="btn btn-sm btn-primary" href="${esc(f.proyecto.enlace_doc)}" target="_blank" rel="noopener"><i class="bi bi-folder2-open me-1"></i>Abrir en ${esc(provDocs())}</a>`
      : (ed() ? `<button class="btn btn-sm btn-outline-primary" data-carpeta><i class="bi bi-folder-plus me-1"></i>Crear carpeta en ${esc(provDocs())}</button>` : ''));
    host.onclick = async (e) => { if (!e.target.closest('[data-carpeta]')) return; await PM.carpetaExterna(id, cat.docs); refrescar(); };
    // Historial: cada movimiento con el ícono y el nombre del módulo del proyecto donde se hizo
    const MODS = Object.fromEntries(MENU.flatMap(([, xs]) => xs.map(([k, l, i]) => [k, [l, i]])));
    const moduloDe = (h) => {
      const t = `${h.texto} ${h.icono}`.toLowerCase();
      const k = /orden|solicitud de oi|solicitud de orden/.test(t) ? 'ordenes' : /costo|capex|opex|presupuesto/.test(t) ? 'costo' : /financier|ahorro|vpn|tir|oportunidad/.test(t) ? 'financiera'
        : /tarea|cronograma|gantt|grupo/.test(t) ? 'planeacion' : /riesgo/.test(t) ? 'riesgo' : /cambio/.test(t) ? 'cambios' : /auditor|revisión pmo|hallazgo/.test(t) ? 'auditorias'
        : /recurso|equipo|integrante/.test(t) ? 'equipo' : /acta|cierre|lecci|beneficio/.test(t) ? 'cierre' : /ideaci/.test(t) ? 'ideacion' : /factibilidad/.test(t) ? 'factibilidad' : /desarrollo|escalamiento/.test(t) ? 'desarrollo'
        : /documento|entregable|archivo|calificaci/.test(t) ? 'ideacion' : 'info';
      const [l, i] = MODS[k] || ['Info del proyecto', 'bi-info-circle'];
      return [k === 'ideacion' && /documento|entregable|archivo|calificaci/.test(t) && !/ideaci/.test(t) ? 'Documentación' : l, i];
    };
    const cab = (icono, titulo, texto) => `<div class="pmf-sec"><h3><i class="bi ${icono} me-1"></i>${esc(titulo)}</h3>${esc(texto)}</div>`;
    const btnH = (attr, icono, texto) => (ed() ? `<button class="btn btn-sm btn-light" ${attr}><i class="bi ${icono} me-1"></i>${texto}</button>` : '');
    const guardar = async (fn, ok = 'Guardado') => { try { const r = await fn(); if (ok) toast(ok); await refrescar(); return r; } catch (x) { toast(x.message, false); return null; } };

    async function seccion(k) {
      const cuerpo = host.querySelector('[data-cuerpo]');
      const p = f.proyecto;
      if (ETAPA_TXT[k]) return etapa(cuerpo, k);
      if (k === 'costo') return costo(cuerpo);
      if (k === 'ordenes') return ordenes(cuerpo);
      if (k === 'financiera') return financiera(cuerpo);
      if (k === 'planeacion') return planeacion(cuerpo);
      if (k === 'kanban') return kanban(cuerpo);
      if (k === 'riesgo') return riesgo(cuerpo);
      if (k === 'info') return info(cuerpo);
      if (k === 'equipo') { cuerpo.innerHTML = cab('bi-people', 'Equipo del proyecto', 'Personas, rol, dedicación y fechas.') + '<div data-t></div>'; return PM.tabla(cuerpo.querySelector('[data-t]'), 'recursos', { proyectoId: id, editable: ed(), onChanged: refrescar }); }
      if (k === 'auditorias') { cuerpo.innerHTML = cab('bi-clipboard-check', 'Revisión PMO (auditoría)', 'Revisiones de la PMO al proyecto: calidad, proceso o cumplimiento de la metodología, con sus hallazgos.') + '<div data-t></div>'; return PM.tabla(cuerpo.querySelector('[data-t]'), 'auditorias', { proyectoId: id, editable: ed(), onChanged: refrescar }); }
      if (k === 'historial') {
        cuerpo.innerHTML = cab('bi-clock-history', 'Historial', 'Todo lo que pasó en el proyecto.') + '<div class="dw-card" data-tl></div>';
        if (V && f.historial.length) V.linea_de_tiempo(cuerpo.querySelector('[data-tl]'), f.historial.map((h) => { const [mod, ic] = moduloDe(h); return { fecha: new Date(h.ts).toISOString(), titulo: `${mod} · ${h.texto}`, detalle: h.autor || '', icono: ic }; }));
        else cuerpo.querySelector('[data-tl]').innerHTML = '<p class="small text-body-secondary mb-0">Sin movimientos.</p>';
      }
    }

    // ---------- Ideación · Factibilidad · Desarrollo · Cierre · Cambios: documentación necesaria ----------
    // ---------- Reuniones, presentación ante la PMO y plazos de la etapa (con su acta) ----------
    async function reunionesEtapa(box, linea) {
      const rows = (await api(`/api/agenda/reuniones?f_proyecto_id=${id}&f_etapa=${linea}`).catch(() => ({ rows: [] }))).rows.sort((a, b) => `${a.fecha}${a.hora_ini || ''}`.localeCompare(`${b.fecha}${b.hora_ini || ''}`));
      const hoy = new Date().toISOString().slice(0, 10), nombre = PM.ETAPAS_DOC[linea];
      const pres = rows.find((x) => x.tipo === 'presentacion' && x.estado === 'programada' && x.fecha >= hoy), plazo = rows.find((x) => x.tipo === 'plazo' && x.estado === 'programada' && x.fecha >= hoy);
      box.innerHTML = tarjeta(`<i class="bi bi-calendar-event me-1"></i>Reuniones y presentación de ${esc(nombre)}`, '#8b5cf6',
        `${pres || plazo ? `<div class="d-flex flex-wrap gap-2 mb-2">${pres ? `<span class="badge rounded-pill text-bg-light border p-2" style="border-color:#8b5cf6!important"><i class="bi bi-easel me-1" style="color:#8b5cf6"></i>Presentación ante la PMO: <b>${esc(PM.fechaCorta(pres.fecha))}${pres.hora_ini ? ` ${esc(pres.hora_ini)}` : ''}</b></span>` : ''}${plazo ? `<span class="badge rounded-pill text-bg-light border p-2" style="border-color:#ef4444!important"><i class="bi bi-alarm me-1 text-danger"></i>Plazo: <b>${esc(PM.fechaCorta(plazo.fecha))}</b> · ${esc(plazo.titulo)}</span>` : ''}</div>` : ''}
        ${rows.length ? rows.map((x) => PM.reunionHtml(x, { editable: ed() })).join('') : `<p class="small text-body-secondary mb-0">Sin reuniones en esta etapa.${ed() ? ' Programa la reunión de la etapa: al terminarla, «Crear acta» deja el acta de reunión con el formato de la PMO.' : ''}</p>`}`,
        { botones: btnH('data-nreu="reunion"', 'bi-calendar-plus', 'Programar reunión') + btnH('data-nreu="presentacion"', 'bi-easel', 'Fecha de presentación') + btnH('data-nreu="plazo"', 'bi-alarm', 'Plazo'), pie: 'También se ven en la Agenda de la PMO.' });
      box.querySelectorAll('[data-nreu]').forEach((b) => b.addEventListener('click', async () => {
        const t = b.dataset.nreu, tit = { reunion: `Reunión de ${nombre}`, presentacion: `Presentación de ${nombre} ante la PMO`, plazo: `Entrega de los documentos de ${nombre}` }[t];
        if (await PM.formReunion({ tipo: t, titulo: tit, proyecto_id: id, etapa: linea }, { proyectoId: id, etapa: linea })) refrescar();
      }));
      box.addEventListener('click', async (e) => {
        const a = e.target.closest('[data-ra]'); if (!a) return;
        const x = rows.find((y) => y.id === Number(a.closest('[data-reu]').dataset.reu)); if (!x) return;
        if (a.dataset.ra === 'acta') { if (x.acta?.documento_id) return docApp(x.acta.documento_id, false); const r = await PM.actaReunion(x, { abrirDoc: docApp }); if (r) refrescar(); }
        else if (a.dataset.ra === 'editar') { if (await PM.formReunion(x)) refrescar(); }
        else if (a.dataset.ra === 'borrar' && await confirm({ title: '¿Borrar esta reunión?', text: 'Si tiene acta, el acta se queda en la etapa.' })) await guardar(() => api(`/api/agenda/reuniones/${x.id}`, { method: 'DELETE' }), 'Reunión borrada');
      });
    }

    // ---------- Aprobación de la etapa (dentro de Ideación, Factibilidad, Desarrollo y Cierre) ----------
    // Lo que falta para aprobar la etapa (documentos requeridos y, en desarrollo, planeación, kanban, costo, riesgos…),
    // lo que la PMO marca «No aplica» y la solicitud de aprobación que llega a la Central.
    const COL_ET = { borrador: '#64748b', ideacion: '#0ea5e9', factibilidad: '#6366f1', desarrollo: '#14b8a6', cierre: '#f59e0b', terminado: '#16a34a' };
    async function aprobacionEtapa(box, linea, { subir } = {}) {
      let r;
      try { r = await api(`/api/proyectos/${id}/ruta`); } catch (x) { box.innerHTML = ''; return; }
      const pmo = r.puede_aprobar && !me.business?.readOnly, puede = r.editable && !me.business?.readOnly;
      const et = r.etapas.find((e) => e.etapa === linea), sol = linea === 'ideacion' ? r.etapas.find((e) => e.etapa === 'borrador') : null;
      const esActual = r.actual === linea || (linea === 'ideacion' && r.actual === 'borrador');
      const orden = ['borrador', 'ideacion', 'factibilidad', 'desarrollo', 'cierre', 'terminado'];
      const superada = orden.indexOf(r.actual) > orden.indexOf(linea) && r.en_ruta;
      const fila = (x) => `<li class="list-group-item ${x.aplica ? '' : 'text-body-secondary'}"><div class="d-flex align-items-start gap-2">
          <i class="bi ${!x.aplica ? 'bi-dash-circle' : x.ok ? 'bi-check-circle-fill text-success' : 'bi-circle text-warning'} mt-1"></i>
          <div class="flex-grow-1">${x.seccion !== linea && !oculta(x.seccion) ? `<a href="#" class="text-reset" data-ir="${x.seccion}">${esc(x.nombre)}</a>` : esc(x.nombre)}
            <div class="small text-body-secondary">${x.aplica ? esc(x.detalle) : `No aplica — ${esc(x.motivo || '')}`}</div>
            ${x.aplica && x.faltan?.length ? `<div class="d-flex flex-wrap gap-1 mt-1">${x.faltan.map((d) => `<span class="badge rounded-pill text-bg-light border fw-normal d-inline-flex align-items-center gap-1 py-1">${esc(d.nombre)} <span class="text-body-secondary">(${esc(d.tipo)})</span>${puede ? `<button type="button" class="btn btn-sm btn-link p-0 ms-1" data-crear="${esc(d.nombre)}" data-tipo="${esc(d.tipo)}" title="Crear o registrar este documento" aria-label="Crear ${esc(d.nombre)}"><i class="bi bi-plus-circle"></i></button>` : ''}</span>`).join('')}</div>` : ''}</div>
          ${pmo && x.opcional ? `<div class="form-check form-switch m-0" title="¿Aplica en este proyecto?"><input class="form-check-input" type="checkbox" data-aplica="${x.k}" ${x.aplica ? 'checked' : ''} aria-label="Aplica"></div>` : ''}</div></li>`;
      const pen = r.pendiente && (r.pendiente.desde === linea || (linea === 'ideacion' && r.pendiente.desde === 'borrador')) ? r.pendiente : null;
      const grupo = (e, titulo) => `<div class="px-3 pt-2 small fw-semibold text-body-secondary">${titulo} · ${e.completos} de ${e.total} listos</div><ul class="list-group list-group-flush">${e.items.map(fila).join('')}</ul>`;
      const desde = r.actual === 'borrador' && linea === 'ideacion' ? 'borrador' : linea;
      const hacia = orden[orden.indexOf(desde) + 1];
      const nomPaso = desde === 'borrador' ? 'Enviar la solicitud del proyecto (pasa a Ideación)' : `Solicitar aprobación de ${r.nombres[linea]} (pasa a ${r.nombres[hacia]})`;
      const pie = pen ? `<div class="alert alert-warning m-3 mb-3 d-flex flex-wrap align-items-center gap-2"><i class="bi bi-hourglass-split"></i><div class="flex-grow-1"><b>Esperando aprobación de la PMO</b> desde el ${esc(new Date(pen.created_at).toISOString().slice(0, 10))}${pen.solicitado_nombre ? ` · pidió ${esc(pen.solicitado_nombre)}` : ''} · ${pen.resumen?.completos ?? 0} de ${pen.resumen?.total ?? 0} listos${pen.nota ? `<div class="small">«${esc(pen.nota)}»</div>` : ''}${pen.resumen?.anexos?.length ? `<div class="small mt-1"><i class="bi bi-paperclip me-1"></i>Anexos: ${pen.resumen.anexos.map((a) => `<a href="#" data-ir="${a.seccion}">${esc(a.nombre.split(' (')[0])}</a>`).join(' · ')}</div>` : ''}</div>
            ${pmo ? '<button class="btn btn-sm btn-success" data-dec="aprobado"><i class="bi bi-check2 me-1"></i>Aprobar</button><button class="btn btn-sm btn-outline-danger" data-dec="rechazado">No aprobar</button>' : ''}</div>`
        : esActual && puede && r.siguiente ? `<div class="d-flex flex-wrap align-items-center gap-2 px-3 py-2 border-top"><div class="small text-body-secondary flex-grow-1">Se envía a la Central de aprobaciones con lo que está listo y lo que falta; la PMO decide.</div><button class="btn btn-sm btn-primary" data-pedir><i class="bi bi-send me-1"></i>${esc(nomPaso)}</button></div>`
        : superada ? '<div class="px-3 py-2 border-top small text-success"><i class="bi bi-check2-circle me-1"></i>Etapa aprobada.</div>' : '';
      const hist = r.puertas.filter((x) => x.estado !== 'pendiente' && (x.desde === linea || (linea === 'ideacion' && x.desde === 'borrador')));
      box.innerHTML = `<div class="dw-card p-0 mb-3" style="border-left:4px solid ${COL_ET[linea]}">
        <div class="d-flex flex-wrap align-items-center gap-2 px-3 py-2 border-bottom"><i class="bi bi-patch-check" style="color:${COL_ET[linea]}"></i><b class="flex-grow-1">Para aprobar ${esc(r.nombres[linea])}</b>
          ${esActual ? '<span class="badge text-bg-primary">Etapa actual</span>' : superada ? '<span class="badge text-bg-success">Aprobada</span>' : '<span class="badge text-bg-light border">Próxima</span>'}
          <div class="progress" style="width:110px;height:6px" title="${et.completos} de ${et.total}"><div class="progress-bar" style="width:${et.total ? Math.round((et.completos / et.total) * 100) : 100}%;background:${COL_ET[linea]}"></div></div></div>
        ${sol && r.actual === 'borrador' ? grupo(sol, 'Solicitud del proyecto') : ''}${grupo(et, sol && r.actual === 'borrador' ? 'Ideación' : 'Lo que lleva')}
        ${pmo ? '<div class="px-3 pb-2 small text-body-secondary"><i class="bi bi-toggles me-1"></i>PMO: apaga lo que no aplica en este proyecto (sale del menú y no cuenta).</div>' : ''}
        ${pie}${hist.length ? `<div class="px-3 pb-2 small">${hist.map((x) => `<div><i class="bi ${x.estado === 'aprobado' ? 'bi-check2-circle text-success' : x.estado === 'anulada' ? 'bi-slash-circle' : 'bi-x-circle text-danger'} me-1"></i>${x.estado === 'aprobado' ? 'Aprobada' : x.estado === 'anulada' ? 'Anulada' : 'No aprobada'}${x.decision_por ? ` por ${esc(x.decision_por)}` : ''}${x.decision_en ? ` el ${esc(x.decision_en)}` : ''}${x.decision_nota ? ` — ${esc(x.decision_nota)}` : ''}</div>`).join('')}</div>` : ''}</div>`;
      box.querySelectorAll('[data-ir]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); ir(a.dataset.ir); }));
      box.querySelectorAll('[data-aplica]').forEach((sw) => sw.addEventListener('change', async () => {
        const no = { ...r.no_aplica };
        if (sw.checked) delete no[sw.dataset.aplica];
        else { const out = await C.form({ title: 'No aplica en este proyecto', fields: [{ k: 'motivo', label: '¿Por qué no aplica?', required: true, full: true }] }); if (!out) { sw.checked = true; return; } no[sw.dataset.aplica] = out.motivo; }
        await guardar(() => api(`/api/proyectos/${id}/aplica`, { method: 'PUT', body: { no_aplica: no } }), 'Actualizado');
      }));
      // Crear el documento requerido que falta: en la app (editor) o registrarlo con su enlace (carpeta externa)
      box.querySelectorAll('[data-crear]').forEach((b) => b.addEventListener('click', async () => {
        const nombre = b.dataset.crear, tipo = { PPT: 'PPT', XLSX: 'XLSX', PDF: 'PDF', DOC: 'DOC' }[b.dataset.tipo] || 'DOC';
        if (tipo === 'XLSX' && enApp()) { subir?.(nombre); return; }   // los Excel no llevan formato: se sube el archivo
        if (enApp()) {
          const rr = await guardar(() => api('/api/flujo/metodo/nota', { method: 'POST', body: { proyecto_id: id, linea, nombre } }), 'Documento creado');
          if (rr?.documento_id) await docApp(rr.documento_id, true);
        } else {
          const out = await C.form({ title: `Registrar · ${nombre}`, fields: [{ k: 'enlace', label: `Enlace en ${provDocs()}`, type: 'url', placeholder: 'https://', required: true, full: true }] });
          if (out) await guardar(() => api('/api/flujo/metodo', { method: 'POST', body: { proyecto_id: id, linea, nombre, tipo, enlace: out.enlace } }), 'Documento registrado');
        }
      }));
      box.querySelector('[data-pedir]')?.addEventListener('click', async () => {
        const falta = [...(sol && r.actual === 'borrador' ? sol.items : et.items)].filter((x) => x.aplica && !x.ok);
        // Anclar a la solicitud lo que ya está registrado en otras partes del proyecto (evaluación financiera, oportunidad perdida, planeación, riesgos…)
        const propios = new Set([...(sol && r.actual === 'borrador' ? sol.items : []), ...et.items].map((x) => x.k));
        const anexables = r.etapas.flatMap((e) => e.items).filter((x) => x.aplica && x.ok && !propios.has(x.k) && !['datos', 'ponderacion'].includes(x.k));
        const out = await C.form({ title: nomPaso, fields: [
          { k: 'nota', label: falta.length ? `Faltan ${falta.length}: ${falta.map((x) => x.nombre.split(' (')[0]).join(', ')}. Nota para la PMO (opcional)` : 'Todo listo. Nota para la PMO (opcional)', type: 'long', full: true },
          ...anexables.map((x) => ({ k: `ax_${x.k}`, label: anexables[0] === x ? 'Anclar a la solicitud (lo que la PMO verá junto con la etapa)' : '\u00a0', type: 'bool', check: `${x.nombre.split(' (')[0]} — ${x.detalle}`, full: true }))] });
        if (out) await guardar(() => api(`/api/proyectos/${id}/puerta`, { method: 'POST', body: { nota: out.nota, anexos: anexables.filter((x) => out[`ax_${x.k}`]).map((x) => x.k) } }), 'Solicitud enviada a la Central de aprobaciones');
      });
      box.querySelectorAll('[data-dec]').forEach((b) => b.addEventListener('click', async () => {
        const no = b.dataset.dec === 'rechazado';
        const out = await C.form({ title: no ? 'No aprobar' : `Aprobar ${r.nombres[pen.desde]}`, fields: [{ k: 'nota', label: no ? '¿Qué debe completar?' : 'Nota (opcional)', type: 'long', required: no, full: true }] });
        if (out) await guardar(() => api('/api/oficina/decidir', { method: 'POST', body: { tipo: 'puerta', id: pen.id, decision: b.dataset.dec, nota: out.nota } }), no ? 'No aprobado' : 'Aprobado');
      }));
    }

    // Documento de la app (editor tipo notas: texto, fotos, tablas, archivos): leerlo o editarlo
    async function docApp(docId, editar) {
      await PMDocs.asegurar();
      const d = (await api(`/api/documentos/documentos?f_proyecto_id=${id}`)).rows.find((x) => x.id === docId);
      if (!d) return toast('Ese documento ya no existe', false);
      if (editar && ed()) return window.PMDocEditor({ me, proyectos: [{ id, codigo: f.proyecto.codigo, nombre: f.proyecto.nombre, editable: true }], carpetas: [d.carpeta] })(d, () => refrescar());
      const { el } = window.App.modal(`<div class="modal-header"><div><h2 class="modal-title h5 mb-0">${esc(d.titulo)}</h2><div class="small text-body-secondary">${esc(d.carpeta)} · versión ${d.version || 1} · ${esc(d.autor || '')}</div></div>
        <div class="ms-auto d-flex gap-2">${ed() ? '<button class="btn btn-sm btn-outline-primary" data-e><i class="bi bi-pencil me-1"></i>Editar</button>' : ''}<button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div></div>
        <div class="modal-body doc-fondo"><div class="doc-papel">${PMDoc.html(d.bloques)}</div></div>`, { size: 'modal-xl modal-dialog-scrollable modal-fullscreen-lg-down pm-doc-grande' });
      el.addEventListener('click', (e) => PMDoc.click(e, (k) => d.bloques[k]));
      el.querySelector('[data-e]')?.addEventListener('click', () => { bootstrap.Modal.getInstance(el)?.hide(); docApp(docId, true); });
    }
    async function etapa(cuerpo, linea) {
      const [icono, titulo, texto] = ETAPA_TXT[linea];
      const req = (cat.documento_req || []).filter((x) => x.fase === linea && x.activo !== 0);
      const docs = f.metodo.filter((d) => d.linea === linea);
      const tiene = new Set(docs.map((d) => d.nombre.toLowerCase()));
      const prom = docs.length ? Math.round(docs.reduce((s, d) => s + (d.calificacion || 0), 0) / docs.length) : 0;
      const nombreEtapa = linea === 'cambios' ? 'Control de Cambios' : titulo.replace(' del proyecto', '');
      const conAprob = ['ideacion', 'factibilidad', 'desarrollo', 'cierre'].includes(linea);
      cuerpo.innerHTML = cab(icono, titulo, texto) + (conAprob ? '<div data-aprob></div>' : '') + (!conAprob && req.length ? `<ul class="pmf-req">${req.map((x) => `<li class="${tiene.has(x.nombre.toLowerCase()) ? 'ok' : ''}">(${esc(x.detalle || 'DOC')}) ${esc(x.nombre)}${tiene.has(x.nombre.toLowerCase()) ? ' <i class="bi bi-check2"></i>' : ''}</li>`).join('')}</ul>` : '')
        + tarjeta(`<i class="bi ${icono} me-1"></i>Tabla de ${esc(nombreEtapa)} para gestionar el Método <span class="badge text-bg-light ms-2">${prom}%</span>`, '#5b8def',
          docs.length ? `<div class="table-responsive"><table class="table table-sm align-middle mb-0" data-dt="off"><thead><tr><th>Documento</th><th>Descripción</th><th>Observaciones</th><th style="width:220px">Estado/Calificación</th></tr></thead><tbody>${docs.map((d) => `<tr data-id="${d.id}">
            <td class="text-nowrap">${d.documento_id ? `<button type="button" class="btn btn-link btn-sm p-0 text-decoration-none" data-a="leer"><i class="bi bi-journal-text"></i> Documento de la app</button>` : d.archivo_key ? `<a href="/api/flujo/metodo/${d.id}/archivo" target="_blank" rel="noopener"><i class="bi bi-paperclip"></i> ${esc(d.archivo_nombre || 'Archivo')}</a>` : d.enlace ? `<a href="${esc(d.enlace)}" target="_blank" rel="noopener noreferrer"><i class="bi bi-link-45deg"></i> Link ${esc(d.tipo)}</a>` : `<span class="text-body-secondary small">Sin enlace (${esc(d.tipo)})</span>`}</td>
            <td><input class="form-control form-control-sm" data-k="nombre" value="${esc(d.nombre)}" ${ed() ? '' : 'disabled'} aria-label="Descripción"></td>
            <td><input class="form-control form-control-sm" data-k="observaciones" value="${esc(d.observaciones || '')}" placeholder="Observaciones" ${ed() ? '' : 'disabled'} aria-label="Observaciones"></td>
            <td><div class="d-flex gap-1"><select class="form-select form-select-sm" data-k="calificacion" ${ed() ? '' : 'disabled'} aria-label="Calificación">${pctOpts(d.calificacion)}</select>${ed() ? `<button class="btn btn-sm btn-outline-primary" data-a="guardar" title="Guardar" aria-label="Guardar"><i class="bi bi-save"></i></button>${d.documento_id ? '<button class="btn btn-sm btn-outline-secondary" data-a="editar" title="Editar el documento" aria-label="Editar el documento"><i class="bi bi-pencil"></i></button>' : '<button class="btn btn-sm btn-outline-secondary" data-a="subir" title="Subir archivo" aria-label="Subir archivo"><i class="bi bi-upload"></i></button>'}<button class="btn btn-sm btn-outline-danger" data-a="borrar" title="Borrar" aria-label="Borrar"><i class="bi bi-trash"></i></button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>`
            : `<p class="small text-body-secondary mb-0">Aún no hay documentos en esta etapa.${ed() ? ' Usa «Crear documento», «Añadir enlace» o «Subir archivo».' : ''}</p>`,
          { botones: carpetaBtn() + (enApp() && ed() ? btnH('data-nota', 'bi-journal-plus', 'Crear documento') : '') + btnH('data-add', 'bi-file-earmark-plus', 'Añadir enlace') + (enApp() ? btnH('data-up', 'bi-upload', 'Subir archivo') : ''), pie: `Registra y consulta la documentación clave de la etapa de ${esc(nombreEtapa.toLowerCase())}.` })
        + '<input type="file" hidden data-file accept=".pdf,.docx,.xlsx,.pptx,image/*">'
        + (linea === 'cambios' && activos.has('control') ? `<h3 class="h6 mt-3">Solicitudes de cambio</h3><div data-cambios></div>` : '');
      let nombreReq = null;   // documento requerido (Excel) que se sube desde «Para aprobar»
      if (conAprob) {
        await aprobacionEtapa(cuerpo.querySelector('[data-aprob]'), linea, { subir: (nombre) => { nombreReq = nombre; destino = null; file.click(); } });
        const rb = document.createElement('div'); cuerpo.querySelector('[data-aprob]').after(rb); await reunionesEtapa(rb, linea);
      }
      const file = cuerpo.querySelector('[data-file]');
      let destino = null;
      const subir = async (docId, archivo) => {
        if (archivo.size > 10 * 1024 * 1024) return toast('El archivo pesa más de 10 MB', false);
        const r = await fetch(`/api/flujo/metodo/${docId}/archivo?nombre=${encodeURIComponent(archivo.name)}`, { method: 'POST', body: archivo, credentials: 'same-origin', headers: { 'x-app': '1' } });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se pudo subir');
      };
      file.addEventListener('change', async () => {
        const a = file.files[0]; file.value = ''; if (!a) return;
        await guardar(async () => {
          let docId = destino;
          if (!docId) {
            const ext = (a.name.split('.').pop() || '').toUpperCase();
            const tipo = { DOCX: 'DOC', DOC: 'DOC', XLSX: 'XLSX', PPTX: 'PPT', PDF: 'PDF' }[ext] || 'DOC';
            docId = (await api('/api/flujo/metodo', { method: 'POST', body: { proyecto_id: id, linea, tipo, nombre: nombreReq || a.name.replace(/\.[^.]+$/, '') } })).id;
            nombreReq = null;
          }
          await subir(docId, a);
        }, 'Archivo subido');
      });
      cuerpo.querySelector('[data-up]')?.addEventListener('click', () => { destino = null; file.click(); });
      // Crear documento en la app (en blanco o desde una plantilla PMI de la fase) y abrirlo en el editor
      cuerpo.querySelector('[data-nota]')?.addEventListener('click', async () => {
        const pl = (await api(`/api/flujo/plantillas?linea=${linea}`).catch(() => ({ rows: [] }))).rows;
        const out = await C.form({ title: `Crear documento · ${nombreEtapa}`, fields: [
          { k: 'nombre', label: 'Documento', type: 'select', options: [...req.filter((x) => !tiene.has(x.nombre.toLowerCase())).map((x) => [x.nombre, x.nombre]), ['__otro', 'Otro documento…']], required: true },
          { k: 'otro', label: 'Nombre (si es otro documento)' },
          { k: 'plantilla_id', label: 'Partir de', type: 'select', options: [['', 'Documento en blanco'], ...pl.map((x) => [x.id, `Plantilla · ${x.titulo}`])], full: true }] });
        if (!out) return;
        const nombre = out.nombre === '__otro' ? (out.otro || '').trim() : out.nombre;
        if (!nombre) return toast('Escribe el nombre del documento', false);
        const r = await guardar(() => api('/api/flujo/metodo/nota', { method: 'POST', body: { proyecto_id: id, linea, nombre, plantilla_id: out.plantilla_id ? Number(out.plantilla_id) : null } }), 'Documento creado');
        if (r?.documento_id) await docApp(r.documento_id, true);
      });
      cuerpo.querySelector('[data-add]')?.addEventListener('click', async () => {
        const out = await C.form({ title: `Añadir documentación · ${nombreEtapa}`, fields: [
          { k: 'nombre', label: 'Documento', type: 'select', options: [...req.map((x) => [x.nombre, `(${x.detalle || 'DOC'}) ${x.nombre}`]), ['__otro', 'Otro documento…']], required: true },
          { k: 'otro', label: 'Nombre (si es otro documento)' }, { k: 'tipo', label: 'Tipo', type: 'select', options: [['DOC', 'DOC'], ['PPT', 'PPT'], ['XLSX', 'XLSX'], ['PDF', 'PDF'], ['LINK', 'Enlace']] },
          { k: 'enlace', label: 'Enlace (Drive, SharePoint…)', type: 'url', placeholder: 'https://', full: true }, { k: 'observaciones', label: 'Observaciones', type: 'long' },
          { k: 'calificacion', label: 'Estado/Calificación', type: 'select', options: Array.from({ length: 11 }, (_, i) => [i * 10, `${i * 10}%`]) }], values: { tipo: 'DOC', calificacion: 0 } });
        if (!out) return;
        const nombre = out.nombre === '__otro' ? out.otro : out.nombre;
        if (!nombre) return toast('Escribe el nombre del documento', false);
        const tipo = out.nombre === '__otro' ? out.tipo : (req.find((x) => x.nombre === out.nombre)?.detalle || out.tipo);
        await guardar(() => api('/api/flujo/metodo', { method: 'POST', body: { proyecto_id: id, linea, nombre, tipo, enlace: out.enlace || null, observaciones: out.observaciones, calificacion: Number(out.calificacion) } }), 'Documento agregado');
      });
      cuerpo.querySelector('tbody')?.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-a]'); if (!b) return;
        const tr = b.closest('tr'), did = Number(tr.dataset.id);
        if (b.dataset.a === 'guardar') await guardar(() => api(`/api/flujo/metodo/${did}`, { method: 'PATCH', body: { nombre: tr.querySelector('[data-k=nombre]').value, observaciones: tr.querySelector('[data-k=observaciones]').value, calificacion: Number(tr.querySelector('[data-k=calificacion]').value) } }));
        else if (b.dataset.a === 'subir') { destino = did; file.click(); }
        else if (b.dataset.a === 'leer' || b.dataset.a === 'editar') { const d = docs.find((x) => x.id === did); if (d?.documento_id) await docApp(d.documento_id, b.dataset.a === 'editar'); }
        else if (b.dataset.a === 'borrar' && await confirm({ title: '¿Borrar este documento?', text: 'Se quita de la etapa y su archivo. Queda en la bitácora.' })) await guardar(() => api(`/api/flujo/metodo/${did}`, { method: 'DELETE' }), 'Documento borrado');
      });
      if (cuerpo.querySelector('[data-cambios]')) await PM.tabla(cuerpo.querySelector('[data-cambios]'), 'cambios', { proyectoId: id, editable: ed(), onChanged: refrescar });
      // Cierre: el acta, los beneficios y las lecciones van con los documentos de cierre
      if (linea === 'cierre') {
        const box = document.createElement('div'); cuerpo.appendChild(box);
        const p = f.proyecto;
        box.innerHTML = `<h3 class="h6 mt-4"><i class="bi bi-journal-check me-1"></i>Acta de cierre, beneficios y lecciones aprendidas</h3><div class="dw-card mb-3">${p.cierre_resultado ? `<div class="small"><b>Resultado:</b> ${esc(p.cierre_resultado)}<br><b>Cumplimiento:</b> ${PM.pct(p.cierre_cumplimiento)} · <b>Satisfacción:</b> ${PM.pct(p.cierre_satisfaccion)} · <b>Aceptado por:</b> ${esc(p.cierre_aceptado_por || '—')}</div>`
          : `<p class="small text-body-secondary mb-2">Aún sin acta de cierre.</p>${ed() ? '<button class="btn btn-sm btn-success" data-acta><i class="bi bi-flag me-1"></i>Registrar el acta</button>' : ''}`}</div><h3 class="h6">Beneficios</h3><div data-b class="mb-3"></div><h3 class="h6">Lecciones aprendidas</h3><div data-l></div>`;
        box.querySelector('[data-acta]')?.addEventListener('click', () => PM.actaCierre(f, refrescar));
        await Promise.all([PM.tabla(box.querySelector('[data-b]'), 'beneficios', { proyectoId: id, editable: ed() }), PM.tabla(box.querySelector('[data-l]'), 'lecciones', { proyectoId: id, editable: ed() })]);
      }
    }

    // ---------- Costo general: presupuesto vs. ejecutado por mes, por tipo de inversión y por años ----------
    async function costo(cuerpo) {
      const d = await api(`/api/flujo/costos/${id}`);
      const hoyA = new Date().getFullYear();
      let anio = d.anios.includes(Number(sessionStorage.getItem(`pm_anio_${id}`))) ? Number(sessionStorage.getItem(`pm_anio_${id}`)) : (d.anios.includes(hoyA) ? hoyA : d.anios[d.anios.length - 1]);
      const val = (a, m, t, campo) => d.rows.filter((r) => r.mes === `${a}-${String(m + 1).padStart(2, '0')}` && r.tipo === t).reduce((s, r) => s + (r[campo] || 0), 0);
      const pintar = () => {
        sessionStorage.setItem(`pm_anio_${id}`, anio);
        const totP = MESES.map((_, m) => TIPOS.reduce((s, [t]) => s + val(anio, m, t, 'presupuesto'), 0));
        const totE = MESES.map((_, m) => TIPOS.reduce((s, [t]) => s + val(anio, m, t, 'ejecutado'), 0));
        const resumen = TIPOS.map(([t, l]) => { const p = MESES.reduce((s, _, m) => s + val(anio, m, t, 'presupuesto'), 0), e = MESES.reduce((s, _, m) => s + val(anio, m, t, 'ejecutado'), 0); return { l, p, e }; });
        const porAnio = d.anios.map((a) => ({ a, ...Object.fromEntries(TIPOS.flatMap(([t]) => [[`${t}_p`, MESES.reduce((s, _, m) => s + val(a, m, t, 'presupuesto'), 0)], [`${t}_e`, MESES.reduce((s, _, m) => s + val(a, m, t, 'ejecutado'), 0)]])) }));
        cuerpo.innerHTML = cab('bi-currency-dollar', 'Costo general del proyecto', 'Visión completa de la inversión total del proyecto, desde su inicio hasta su finalización: presupuesto asignado, gastos incurridos y proyecciones.')
          + `<div class="d-flex align-items-center gap-2 mb-3"><label class="small" for="pmf-anio">Selecciona el año:</label><select id="pmf-anio" class="form-select form-select-sm w-auto">${d.anios.map((a) => `<option ${a === anio ? 'selected' : ''}>${a}</option>`).join('')}</select>
            ${ed() ? '<button class="btn btn-sm btn-outline-secondary" data-nuevo-anio><i class="bi bi-plus me-1"></i>Agregar año</button>' : ''}</div>
          <div class="row g-3 mb-3"><div class="col-lg-6">${tarjeta('<i class="bi bi-bar-chart me-1"></i>Presupuesto vs Ejecutado (Total)', '#5b8def', '<div data-g1></div>', { pie: 'Comparación global entre presupuesto y ejecutado del proyecto.' })}</div>
            <div class="col-lg-6">${tarjeta('<i class="bi bi-pie-chart me-1"></i>Presupuesto vs Ejecutado por Tipo de Inversión', '#6b7280', '<div data-g2></div>', { pie: 'Presupuesto y ejecución desglosados por tipo de inversión.' })}</div></div>
          ${tarjeta(`<i class="bi bi-table me-1"></i>Resumen anual por tipo de inversión · ${anio}`, '#16a34a', `<div class="table-responsive"><table class="table table-sm mb-0 dw-table" data-dt="off"><thead><tr><th>Tipo de inversión</th><th class="text-end">Presupuesto año</th><th class="text-end">Ejecutado año</th><th class="text-end">Diferencia</th><th class="text-end">% Ejecución</th></tr></thead><tbody>
            ${resumen.map((r) => `<tr><td>${r.l}</td><td class="text-end">${money(r.p)}</td><td class="text-end">${money(r.e)}</td><td class="text-end ${r.p - r.e < 0 ? 'text-danger' : ''}">${money(r.p - r.e)}</td><td class="text-end">${r.p ? ((r.e / r.p) * 100).toFixed(1) : '0.0'}%</td></tr>`).join('')}
            <tr class="fw-semibold"><td>Total</td><td class="text-end">${money(resumen.reduce((s, r) => s + r.p, 0))}</td><td class="text-end">${money(resumen.reduce((s, r) => s + r.e, 0))}</td><td class="text-end">${money(resumen.reduce((s, r) => s + r.p - r.e, 0))}</td><td class="text-end">${(() => { const P = resumen.reduce((s, r) => s + r.p, 0), E = resumen.reduce((s, r) => s + r.e, 0); return P ? ((E / P) * 100).toFixed(1) : '0.0'; })()}%</td></tr></tbody></table></div>`)}
          ${tarjeta(`<i class="bi bi-grid-3x3 me-1"></i>Datos mensuales · ${anio}`, '#0ea5e9', `<div class="table-responsive pmf-grid"><table class="table table-sm table-bordered mb-0" data-dt="off"><thead><tr><th rowspan="2">Concepto</th>${MESES.map((m) => `<th colspan="2" class="text-center">${m}</th>`).join('')}<th colspan="2" class="text-center">Total</th></tr><tr>${MESES.map(() => '<th>Aprobado</th><th>Ejecutado</th>').join('')}<th>Aprobado</th><th>Ejecutado</th></tr></thead><tbody>
            ${TIPOS.map(([t, l]) => `<tr><th>${l}</th>${MESES.map((_, m) => ['presupuesto', 'ejecutado'].map((campo) => `<td><input type="number" min="0" step="1" class="form-control form-control-sm" value="${val(anio, m, t, campo) || ''}" placeholder="0" data-t="${t}" data-m="${m}" data-c="${campo}" ${ed() ? '' : 'disabled'} aria-label="${l} ${MESES[m]} ${campo === 'presupuesto' ? 'aprobado' : 'ejecutado'}"></td>`).join('')).join('')}
              <td class="text-end fw-semibold">${money(MESES.reduce((s, _, m) => s + val(anio, m, t, 'presupuesto'), 0))}</td><td class="text-end fw-semibold">${money(MESES.reduce((s, _, m) => s + val(anio, m, t, 'ejecutado'), 0))}</td></tr>`).join('')}</tbody></table></div>`,
            { pie: 'Escribe el valor aprobado y ejecutado de cada mes; se guarda al salir de la casilla.' })}
          ${tarjeta('<i class="bi bi-calendar-range me-1"></i>Presupuesto vs ejecutado durante los años del proyecto', '#7c3aed', `<div data-g3 class="mb-2"></div><div class="table-responsive"><table class="table table-sm mb-0 dw-table" data-dt="off"><thead><tr><th>Año</th>${TIPOS.map(([, l]) => `<th class="text-end">${l} presup.</th><th class="text-end">${l} ejec.</th>`).join('')}<th class="text-end">Total presup.</th><th class="text-end">Total ejec.</th></tr></thead><tbody>
            ${porAnio.map((r) => `<tr><td>${r.a}</td>${TIPOS.map(([t]) => `<td class="text-end">${money(r[`${t}_p`])}</td><td class="text-end">${money(r[`${t}_e`])}</td>`).join('')}<td class="text-end fw-semibold">${money(TIPOS.reduce((s, [t]) => s + r[`${t}_p`], 0))}</td><td class="text-end fw-semibold">${money(TIPOS.reduce((s, [t]) => s + r[`${t}_e`], 0))}</td></tr>`).join('')}</tbody></table></div>`)}`;
        if (V) {
          V.barras(cuerpo.querySelector('[data-g1]'), { etiquetas: MESES, series: [{ nombre: 'Total presupuesto', datos: totP }, { nombre: 'Total ejecutado', datos: totE, color: '#F472B6' }], fmt: money });
          V.barras(cuerpo.querySelector('[data-g2]'), { etiquetas: MESES, series: TIPOS.flatMap(([t, l, c]) => [{ nombre: `${l} presupuesto`, datos: MESES.map((_, m) => val(anio, m, t, 'presupuesto')), color: c }, { nombre: `${l} ejecutado`, datos: MESES.map((_, m) => val(anio, m, t, 'ejecutado')), color: `${c}88` }]), fmt: money });
          V.barras(cuerpo.querySelector('[data-g3]'), { etiquetas: porAnio.map((r) => String(r.a)), series: [{ nombre: 'Presupuesto', datos: porAnio.map((r) => TIPOS.reduce((s, [t]) => s + r[`${t}_p`], 0)) }, { nombre: 'Ejecutado', datos: porAnio.map((r) => TIPOS.reduce((s, [t]) => s + r[`${t}_e`], 0)), color: '#F472B6' }], fmt: money });
        }
        cuerpo.querySelector('#pmf-anio').addEventListener('change', (e) => { anio = Number(e.target.value); pintar(); });
        cuerpo.querySelector('[data-nuevo-anio]')?.addEventListener('click', () => { const a = Math.max(...d.anios) + 1; d.anios.push(a); anio = a; pintar(); });
        cuerpo.querySelectorAll('.pmf-grid input').forEach((inp) => inp.addEventListener('change', async () => {
          const mes = `${anio}-${String(Number(inp.dataset.m) + 1).padStart(2, '0')}`, valor = Math.max(0, Math.round(Number(inp.value) || 0));
          try {
            await api(`/api/flujo/costos/${id}`, { method: 'PUT', body: { mes, tipo: inp.dataset.t, campo: inp.dataset.c, valor } });
            const fila = d.rows.filter((r) => r.mes === mes && r.tipo === inp.dataset.t);
            if (fila.length) { fila[0][inp.dataset.c] = valor; fila.slice(1).forEach((x) => { fila[0][inp.dataset.c === 'presupuesto' ? 'ejecutado' : 'presupuesto'] += x[inp.dataset.c === 'presupuesto' ? 'ejecutado' : 'presupuesto'] || 0; d.rows.splice(d.rows.indexOf(x), 1); }); }
            else d.rows.push({ mes, tipo: inp.dataset.t, presupuesto: inp.dataset.c === 'presupuesto' ? valor : 0, ejecutado: inp.dataset.c === 'ejecutado' ? valor : 0 });
            toast('Guardado'); pintar();
          } catch (x) { toast(x.message, false); }
        }));
      };
      pintar();
    }

    // ---------- Órdenes internas: totales, solicitudes (nuevo CAPEX/GCAPEX/OPEX), órdenes generadas e historial ----------
    async function ordenes(cuerpo) {
      const d = await api(`/api/flujo/costos/${id}`);
      const tot = TIPOS.map(([t, l]) => ({ l, p: d.rows.filter((r) => r.tipo === t).reduce((s, r) => s + r.presupuesto, 0), e: d.rows.filter((r) => r.tipo === t).reduce((s, r) => s + r.ejecutado, 0) }));
      const apr = f.puede_aprobar && !me.business?.readOnly;
      const sol = f.solicitudes, ords = f.ordenes;
      const nombreOrden = new Map(ords.map((o) => [o.id, o.orden || o.numero]));
      cuerpo.innerHTML = cab('bi-file-earmark-text', 'Gestión de órdenes internas', 'Administra las solicitudes de nuevo CAPEX, GCAPEX u OPEX, las órdenes internas que aprueban el gasto del dinero y su historial de control.')
        + tarjeta('Totales globales por tipo de inversión', '#16a34a', `<table class="table table-sm mb-0" data-dt="off"><thead><tr><th>Tipo de inversión</th><th>Presupuesto global</th><th>Ejecutado global</th></tr></thead><tbody>${tot.map((r) => `<tr><td>${r.l}</td><td><span class="badge text-bg-primary">${money(r.p)}</span></td><td><span class="badge text-bg-success">${money(r.e)}</span></td></tr>`).join('')}</tbody></table>`)
        + tarjeta('<i class="bi bi-file-earmark-plus me-1"></i>Solicitud de orden interna', '#16a34a', sol.length ? `<div class="table-responsive"><table class="table table-sm align-middle mb-0" data-dt="off"><thead><tr><th>Fecha</th><th>Autor</th><th class="text-end">Capex</th><th class="text-end">Gcapex</th><th class="text-end">Opex</th><th>Comentario</th><th>Estado</th><th></th></tr></thead><tbody>${sol.map((s) => `<tr data-id="${s.id}"><td class="text-nowrap">${esc(s.fecha || '')}</td><td>${esc(s.autor || '')}</td><td class="text-end">${money(s.capex)}</td><td class="text-end">${money(s.gcapex)}</td><td class="text-end">${money(s.opex)}</td><td class="small">${esc(s.comentario || '')}${s.decision_nota ? `<div class="text-body-secondary">Decisión: ${esc(s.decision_nota)}</div>` : ''}</td><td>${chip(T_SOL, s.estado)}</td>
            <td class="text-end text-nowrap">${s.estado === 'pendiente' && apr ? '<button class="btn btn-sm btn-success" data-sol="aprobado" title="Aprobar" aria-label="Aprobar"><i class="bi bi-check-lg"></i></button> <button class="btn btn-sm btn-outline-danger" data-sol="rechazado" title="Rechazar" aria-label="Rechazar"><i class="bi bi-x-lg"></i></button>' : ''}${s.estado !== 'aprobada' && ed() ? ' <button class="btn btn-sm btn-outline-secondary" data-sol="borrar" title="Borrar" aria-label="Borrar"><i class="bi bi-trash"></i></button>' : ''}</td></tr>`).join('')}</tbody></table></div>`
          : '<p class="small text-body-secondary mb-0">Sin solicitudes. Una solicitud pide nuevo CAPEX, GCAPEX u OPEX para el proyecto; al aprobarse en la Central se suma al presupuesto.</p>',
        { botones: btnH('data-nueva-sol', 'bi-plus-lg', 'Añadir solicitud'), pie: 'Solicitudes de orden interna para gestionar el presupuesto del proyecto. Se aprueban en la Central de aprobaciones.' })
        + tarjeta('<i class="bi bi-receipt me-1"></i>Órdenes internas generadas', '#16a34a', ords.length ? `<div class="table-responsive"><table class="table table-sm align-middle mb-0" data-dt="off"><thead><tr><th>Orden</th><th>Tipo orden</th><th>Inversión</th><th>Centro costo</th><th>Activo fijo curso</th><th>Tipo de activo</th><th class="text-end">Presupuesto</th><th>Activo real productivo</th><th>Estado</th><th>Ver</th></tr></thead><tbody>${ords.map((o) => `<tr data-id="${o.id}"><td class="fw-semibold">${esc(o.orden || o.numero)}</td><td>${esc(o.tipo_orden || '—')}</td><td>${esc((o.inversion || '').toUpperCase() || '—')}</td><td class="small">${esc(o.centro_costo || '—')}</td><td>${esc(o.activo_fijo || '—')}</td><td class="small">${esc(o.tipo_activo || '—')}</td><td class="text-end">${money(o.presupuesto)}</td><td>${o.activo_productivo ? 'Sí' : 'No'}</td><td>${chip(T_OI, o.estado)}</td>
            <td class="text-nowrap"><button class="btn btn-sm btn-outline-secondary" data-oi="historial"><i class="bi bi-clock-history me-1"></i>Historial</button> <div class="btn-group"><button class="btn btn-sm btn-outline-primary dropdown-toggle" data-bs-toggle="dropdown" aria-expanded="false">Estado</button><ul class="dropdown-menu dropdown-menu-end">${accionesOI(o, apr).map(([a, l]) => `<li><button class="dropdown-item" data-oi="${a}">${l}</button></li>`).join('') || '<li><span class="dropdown-item-text small text-body-secondary">Sin acciones</span></li>'}</ul></div></td></tr>`).join('')}</tbody></table></div>`
          : '<p class="small text-body-secondary mb-0">Sin órdenes internas.</p>',
        { botones: btnH('data-nueva-oi', 'bi-plus-lg', 'Añadir orden interna'), pie: 'Las órdenes internas aprueban el gasto del dinero. Se envían a aprobación y se deciden en la Central.' })
        + tarjeta('<i class="bi bi-clock-history me-1"></i>Historial', '#6b7280', f.ordenes_hist.length ? `<div class="table-responsive"><table class="table table-sm mb-0 dw-table"><thead><tr><th>Orden</th><th>Fecha</th><th>Autor</th><th>Acción</th><th>Comentario</th></tr></thead><tbody>${f.ordenes_hist.map((h) => `<tr><td>${esc(nombreOrden.get(h.orden_id) || '')}</td><td class="text-nowrap" data-order="${h.ts}">${esc(fecha(h.ts))}</td><td>${esc(h.autor || '')}</td><td>${esc(h.accion)}</td><td class="small">${esc(h.comentario || '')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="small text-body-secondary mb-0">Sin movimientos.</p>');
      cuerpo.querySelector('[data-nueva-sol]')?.addEventListener('click', async () => {
        const out = await C.form({ title: 'Solicitud de orden interna', fields: [{ k: 'capex', label: 'Capex', type: 'money' }, { k: 'gcapex', label: 'Gcapex', type: 'money' }, { k: 'opex', label: 'Opex', type: 'money' }, { k: 'comentario', label: 'Comentario adicional', type: 'long' }], okText: 'Enviar solicitud' });
        if (out) await guardar(() => api('/api/flujo/solicitudes', { method: 'POST', body: { proyecto_id: id, capex: Number(out.capex) || 0, gcapex: Number(out.gcapex) || 0, opex: Number(out.opex) || 0, comentario: out.comentario } }), 'Solicitud enviada a la Central de aprobaciones');
      });
      cuerpo.querySelector('[data-nueva-oi]')?.addEventListener('click', () => formOI(null));
      cuerpo.addEventListener('click', async (e) => {
        const bs = e.target.closest('[data-sol]'), bo = e.target.closest('[data-oi]');
        if (bs) {
          const sid = Number(bs.closest('tr').dataset.id);
          if (bs.dataset.sol === 'borrar') { if (await confirm({ title: '¿Borrar la solicitud?' })) await guardar(() => api(`/api/flujo/solicitudes/${sid}`, { method: 'DELETE' }), 'Solicitud borrada'); return; }
          const nota = bs.dataset.sol === 'rechazado' ? window.prompt('¿Por qué se rechaza?') : '';
          if (bs.dataset.sol === 'rechazado' && !nota) return;
          await guardar(() => api('/api/oficina/decidir', { method: 'POST', body: { tipo: 'solicitud', id: sid, decision: bs.dataset.sol, nota } }), bs.dataset.sol === 'aprobado' ? 'Solicitud aprobada: se sumó al presupuesto' : 'Solicitud rechazada');
        } else if (bo) {
          const o = ords.find((x) => x.id === Number(bo.closest('tr').dataset.id));
          const a = bo.dataset.oi;
          if (a === 'historial') return verHistorialOI(o);
          if (a === 'editar') return formOI(o);
          if (a === 'borrar') { if (await confirm({ title: '¿Borrar la orden interna?' })) await guardar(() => api(`/api/oficina/ordenes/${o.id}`, { method: 'DELETE' }), 'Orden borrada'); return; }
          if (a === 'solicitar') return guardar(() => api(`/api/oficina/ordenes/${o.id}/solicitar`, { method: 'POST' }), 'Enviada a aprobación');
          if (a === 'aprobado' || a === 'rechazado') { const nota = window.prompt(a === 'rechazado' ? '¿Por qué se rechaza?' : 'Comentario (opcional)') ?? null; if (nota === null || (a === 'rechazado' && !nota)) return; return guardar(() => api('/api/oficina/decidir', { method: 'POST', body: { tipo: 'orden', id: o.id, decision: a, nota } }), a === 'aprobado' ? 'Orden aprobada' : 'Orden rechazada'); }
          if (a === 'completada' || a === 'anulada') { const nota = window.prompt(a === 'anulada' ? '¿Por qué se anula?' : 'Comentario de cierre (opcional)') ?? null; if (nota === null || (a === 'anulada' && !nota)) return; return guardar(() => api(`/api/oficina/ordenes/${o.id}/avanzar`, { method: 'POST', body: { estado: a, nota } }), a === 'completada' ? 'Orden cerrada' : 'Orden anulada'); }
        }
      });
    }
    function accionesOI(o, apr) {
      const a = [];
      if (ed() && ['borrador', 'rechazada'].includes(o.estado)) a.push(['editar', 'Editar'], ['solicitar', 'Enviar a aprobación']);
      if (apr && o.estado === 'pendiente') a.push(['aprobado', 'Aprobar'], ['rechazado', 'Rechazar']);
      if (ed() && ['aprobada', 'en_ejecucion'].includes(o.estado)) a.push(['completada', 'Cerrar orden']);
      if (ed() && !['completada', 'anulada'].includes(o.estado)) a.push(['anulada', 'Anular']);
      if (ed() && ['borrador', 'rechazada', 'anulada'].includes(o.estado)) a.push(['borrar', 'Borrar']);
      return a;
    }
    async function formOI(o) {
      const out = await C.form({ title: o ? `Orden interna ${o.orden || o.numero}` : 'Añadir orden interna', fields: [
        { k: 'orden', label: 'Orden (número interno)', placeholder: '618876' }, { k: 'tipo_orden', label: 'Tipo orden', type: 'select', options: [['Gasto', 'Gasto'], ['Activo', 'Activo']] },
        { k: 'inversion', label: 'Tipo de inversión', type: 'select', options: TIPOS.map(([t, l]) => [t, l]) }, { k: 'centro_costo', label: 'Centro costo', required: true, placeholder: '47992769 - Project Manufactura' },
        { k: 'activo_fijo', label: 'Activo fijo curso' }, { k: 'tipo_activo', label: 'Tipo de activo', placeholder: '50-Inversión Reemplazo' },
        { k: 'presupuesto', label: 'Presupuesto', type: 'money', required: true }, { k: 'activo_productivo', label: 'Activo real productivo', type: 'select', options: [['0', 'No'], ['1', 'Sí']] },
        { k: 'alcance', label: 'Comentario / alcance', type: 'long' }], values: o ? { ...o, activo_productivo: o.activo_productivo ? '1' : '0' } : { tipo_orden: 'Gasto', inversion: 'capex', activo_productivo: '0' } });
      if (!out) return;
      const body = { ...out, presupuesto: Number(out.presupuesto) || 0, activo_productivo: out.activo_productivo === '1' };
      await guardar(() => (o ? api(`/api/oficina/ordenes/${o.id}`, { method: 'PATCH', body }) : api('/api/oficina/ordenes', { method: 'POST', body: { ...body, proyecto_id: id } })), o ? 'Orden guardada' : 'Orden creada en borrador');
    }
    async function verHistorialOI(o) {
      const h = await api(`/api/oficina/ordenes/${o.id}/historial`);
      window.App.modal(`<div class="modal-header"><h2 class="modal-title h5">Historial · Orden ${esc(o.orden || o.numero)}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div>
        <div class="modal-body">${h.rows.length ? `<table class="table table-sm mb-0" data-dt="off"><thead><tr><th>Fecha</th><th>Autor</th><th>Acción</th><th>Comentario</th></tr></thead><tbody>${h.rows.map((x) => `<tr><td class="text-nowrap">${esc(fecha(x.ts))}</td><td>${esc(x.autor || '')}</td><td>${esc(x.accion)}</td><td class="small">${esc(x.comentario || '')}</td></tr>`).join('')}</tbody></table>` : '<p class="text-body-secondary mb-0">Sin movimientos.</p>'}</div>`, { size: 'modal-lg' });
    }

    // ---------- Evaluación financiera: indicadores (VPN, TIR, payback, comentarios) y riesgo de oportunidad perdida ----------
    async function financiera(cuerpo) {
      const fin = f.financiera, op = f.oportunidad;
      const CATS = ['Técnico', 'Financiero', 'Operativo', 'Regulatorio', 'De mercado', 'Reputación', 'Estratégico'];
      const num = (v, d = 1) => (v == null ? '—' : String(Math.round(v * 10 ** d) / 10 ** d).replace('.', ','));
      cuerpo.innerHTML = cab('bi-graph-up-arrow', 'Evaluación financiera detallada', 'Escribe el ahorro mensual, el periodo a evaluar (12, 24, 36… meses), la inversión y la tasa de descuento: el VPN, la TIR y el payback se calculan solos.')
        + tarjeta('<i class="bi bi-bar-chart me-1"></i>Indicadores financieros', '#16a34a', fin.length ? `<div class="table-responsive"><table class="table table-sm align-middle mb-0 dw-table"><thead><tr><th>Fecha</th><th class="text-end">Ahorro mensual</th><th class="text-end">Periodo</th><th class="text-end">Ahorro en el periodo</th><th class="text-end">Inversión</th><th class="text-end">Tasa</th><th class="text-end">VPN</th><th class="text-end">TIR (anual)</th><th class="text-end">Payback</th><th>Comentario</th><th></th></tr></thead><tbody>${fin.map((x) => {
            const ok = x.periodo_meses != null;
            return `<tr data-id="${x.id}"><td class="text-nowrap">${esc(x.fecha || '')}</td><td class="text-end">${money(x.ahorro_mensual)}</td><td class="text-end">${ok ? `${x.periodo_meses} meses` : '—'}</td><td class="text-end">${ok ? money(x.ahorro_total) : '—'}</td><td class="text-end">${ok ? money(x.inversion) : '—'}</td><td class="text-end">${ok ? `${num(x.tasa)}%` : '—'}</td>
            <td class="text-end fw-semibold ${x.vpn < 0 ? 'text-danger' : 'text-success'}">${x.vpn != null ? money(x.vpn) : '—'}</td><td class="text-end">${x.tir != null ? `${num(x.tir)}%` : '—'}</td>
            <td class="text-end ${x.payback_meses != null && ok && x.payback_meses > x.periodo_meses ? 'text-danger' : ''}" title="${x.payback_meses != null && ok && x.payback_meses > x.periodo_meses ? 'No se recupera dentro del periodo' : ''}">${x.payback_meses != null ? `${num(x.payback_meses)} meses` : '—'}</td><td class="small">${esc(x.comentario || '')}</td>
            <td class="text-end text-nowrap">${ed() ? '<button class="btn btn-sm btn-outline-secondary" data-fin="editar" aria-label="Editar"><i class="bi bi-pencil"></i></button> <button class="btn btn-sm btn-outline-danger" data-fin="borrar" aria-label="Borrar"><i class="bi bi-trash"></i></button>' : ''}</td></tr>`; }).join('')}</tbody></table></div>`
          : '<p class="small text-body-secondary mb-0 text-center">No hay datos financieros.</p>', { botones: btnH('data-nuevo-fin', 'bi-plus-lg', 'Añadir indicador'), pie: 'VPN = valor presente del ahorro de cada mes (a la tasa de descuento) menos la inversión. TIR = tasa que deja el VPN en cero. Payback = meses para recuperar la inversión con el ahorro mensual.' })
        + '<p class="small text-body-secondary">Evalúa los posibles riesgos del proyecto cuantificando su impacto financiero y probabilidad, para anticipar pérdidas y tomar acciones que protejan el valor y los objetivos del proyecto.</p>'
        + tarjeta('<i class="bi bi-exclamation-triangle me-1"></i>Riesgo de oportunidad perdida', '#e46f7a', op.length ? `<div class="table-responsive"><table class="table table-sm align-middle mb-0 dw-table"><thead><tr><th>Fecha</th><th>Categoría</th><th class="text-end">Probabilidad</th><th class="text-end">Impacto</th><th>Impacto detallado</th><th class="text-end">Nivel de riesgo</th><th></th></tr></thead><tbody>${[...op].sort((a, b) => (b.nivel ?? 0) - (a.nivel ?? 0)).map((x) => `<tr data-id="${x.id}"><td class="text-nowrap">${esc(x.fecha || '')}</td><td><span class="badge text-bg-light border">${esc(x.categoria || '—')}</span></td><td class="text-end">${x.probabilidad ?? '—'}%</td><td class="text-end">${x.impacto ?? '—'}%</td><td class="small">${esc(x.impacto_detallado || '')}</td><td class="text-end fw-semibold" style="${colorNivel(x.nivel)}">${x.nivel ?? '—'}%</td>
            <td class="text-end text-nowrap">${ed() ? '<button class="btn btn-sm btn-outline-secondary" data-op="editar" aria-label="Editar"><i class="bi bi-pencil"></i></button> <button class="btn btn-sm btn-outline-danger" data-op="borrar" aria-label="Borrar"><i class="bi bi-trash"></i></button>' : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="small text-body-secondary mb-0">Sin riesgos de oportunidad registrados.</p>', { botones: btnH('data-nuevo-op', 'bi-plus-lg', 'Añadir riesgo'), pie: 'Nivel de riesgo = probabilidad × impacto. Ordenados del más alto al más bajo.' });
      const n = (v) => (v === '' || v == null ? null : Number(String(v).replace(',', '.')));
      const formFin = async (x) => {
        const out = await C.form({ title: x ? 'Editar indicador financiero' : 'Añadir indicador financiero', fields: [
          { k: 'fecha', label: 'Fecha', type: 'date' }, { k: 'ahorro_mensual', label: 'Ahorro mensual', type: 'money', required: true },
          { k: 'periodo_meses', label: 'Periodo a evaluar (meses)', type: 'int', required: true, placeholder: '12, 24, 36…' },
          { k: 'inversion', label: 'Inversión', type: 'money', hint: 'vacío = presupuesto del proyecto' }, { k: 'tasa', label: 'Tasa de descuento anual %', placeholder: '12' },
          { k: 'comentario', label: 'Comentarios', type: 'long' }], values: x ? { ...x } : { fecha: C.todayCo(), periodo_meses: 12, tasa: 12, inversion: f.proyecto.presupuesto || '' } });
        if (!out) return;
        const body = { fecha: out.fecha || null, ahorro_mensual: n(out.ahorro_mensual), periodo_meses: n(out.periodo_meses), inversion: n(out.inversion), tasa: n(out.tasa), comentario: out.comentario };
        await guardar(() => (x ? api(`/api/flujo/financiera/${x.id}`, { method: 'PATCH', body }) : api('/api/flujo/financiera', { method: 'POST', body: { ...body, proyecto_id: id } })), 'Indicador calculado');
      };
      const formOp = async (x) => {
        const pcts = Array.from({ length: 11 }, (_, i) => [i * 10, `${i * 10}%`]);
        const out = await C.form({ title: x ? 'Editar riesgo de oportunidad perdida' : 'Riesgo de oportunidad perdida', fields: [{ k: 'categoria', label: 'Categoría', type: 'select', required: true, options: [['', 'Elige…'], ...CATS.map((c) => [c, c])] }, { k: 'fecha', label: 'Fecha', type: 'date' },
          { k: 'probabilidad', label: 'Probabilidad', type: 'select', options: pcts }, { k: 'impacto', label: 'Impacto', type: 'select', options: pcts },
          { k: 'impacto_detallado', label: 'Impacto detallado', type: 'long' }], values: x || { fecha: C.todayCo(), probabilidad: 50, impacto: 50 } });
        if (!out) return;
        const body = { ...out, probabilidad: Number(out.probabilidad), impacto: Number(out.impacto) };
        await guardar(() => (x ? api(`/api/flujo/oportunidad/${x.id}`, { method: 'PATCH', body }) : api('/api/flujo/oportunidad', { method: 'POST', body: { ...body, proyecto_id: id } })), 'Riesgo guardado');
      };
      cuerpo.querySelector('[data-nuevo-fin]')?.addEventListener('click', () => formFin(null));
      cuerpo.querySelector('[data-nuevo-op]')?.addEventListener('click', () => formOp(null));
      cuerpo.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-fin],[data-op]'); if (!b) return;
        const rid = Number(b.closest('tr').dataset.id);
        if (b.dataset.fin === 'editar') return formFin(fin.find((x) => x.id === rid));
        if (b.dataset.op === 'editar') return formOp(op.find((x) => x.id === rid));
        if (await confirm({ title: '¿Borrar este registro?' })) await guardar(() => api(`/api/flujo/${b.dataset.fin ? 'financiera' : 'oportunidad'}/${rid}`, { method: 'DELETE' }), 'Borrado');
      });
    }

    // ---------- Planeación: Gantt; al elegir una tarea se abre su ventana para editarla ----------
    const PASOS = [[0, 'Inbox'], [20, '20%'], [40, '40%'], [60, '60%'], [80, '80%'], [100, 'Finalizado']];
    async function planeacion(cuerpo) {
      cuerpo.innerHTML = cab('bi-calendar3', 'Planeación y cronograma', 'Visualiza el cronograma completo del proyecto, los hitos clave y la asignación de recursos. Establece fechas límite, dependencias entre tareas y responsables para que el proyecto avance según lo previsto.')
        + tarjeta('<i class="bi bi-bar-chart-steps me-1"></i>Gráfico de Gantt · Planificación', '#1f2937', '<div data-g></div>', { botones: btnH('data-nueva-t', 'bi-plus-lg', 'Nueva tarea') + btnH('data-agrupar', 'bi-folder-plus', 'Agrupar'), pie: 'Arrastra las barras para mover, estira sus bordes, une tareas con el punto y haz clic en una tarea para editarla.' })
        + '<div data-t hidden></div>';
      // La tabla de tareas no se muestra: solo da la ventana de crear y editar
      const tt = await PM.tabla(cuerpo.querySelector('[data-t]'), 'tareas', { proyectoId: id, editable: ed(), onChanged: refrescar, extra: { tareas: f.tareas } });
      cuerpo.querySelector('[data-nueva-t]')?.addEventListener('click', () => tt.edit(null));
      cuerpo.querySelector('[data-agrupar]')?.addEventListener('click', agrupar);
      PM.gantt(cuerpo.querySelector('[data-g]'), f.tareas, { editable: ed(), onOpen: (x) => { if (ed()) tt.edit(x); }, onChanged: async () => { await cargar(); } });
    }
    // Agrupar: se eligen varias tareas y se les pone un título (carpeta en el Gantt)
    function agrupar() {
      if (!f.tareas.length) return toast('Primero crea las tareas', false);
      const grupos = [...new Set(f.tareas.map((t) => t.grupo).filter(Boolean))];
      const orden = [...f.tareas].sort((a, b) => (a.grupo || '').localeCompare(b.grupo || '') || String(a.inicio).localeCompare(String(b.inicio)));
      const { el, m } = window.App.modal(`<form><div class="modal-header"><h2 class="modal-title h5"><i class="bi bi-folder-plus me-1"></i>Agrupar tareas</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div>
        <div class="modal-body"><label class="form-label small mb-1" for="pmf-grupo">Título del grupo</label>
          <input class="form-control mb-1" id="pmf-grupo" list="pmf-grupos" required placeholder="Diseño, Construcción, Pruebas…"><datalist id="pmf-grupos">${grupos.map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
          <div class="small text-body-secondary mb-2">Escribe un título nuevo o elige uno que ya existe.</div>
          <div class="d-flex justify-content-between align-items-center mb-1"><b class="small">Tareas</b><span class="small"><a href="#" data-todas>Todas</a> · <a href="#" data-ninguna>Ninguna</a></span></div>
          <div class="border rounded" style="max-height:50vh;overflow:auto">${orden.map((t) => `<label class="d-flex gap-2 align-items-center px-2 py-1 border-bottom small"><input type="checkbox" class="form-check-input m-0" value="${t.id}"><span class="flex-grow-1">${t.hito ? '◆ ' : ''}${esc(t.nombre)}</span><span class="text-body-secondary">${t.grupo ? `<i class="bi bi-folder2"></i> ${esc(t.grupo)}` : 'Sin grupo'}</span></label>`).join('')}</div>
          <div class="small text-danger mt-2" data-err></div></div>
        <div class="modal-footer justify-content-between"><button type="button" class="btn btn-outline-secondary btn-sm" data-quitar>Sacar del grupo</button><span><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancelar</button> <button class="btn btn-primary">Agrupar</button></span></div></form>`);
      const marcadas = () => [...el.querySelectorAll('input[type=checkbox]:checked')].map((x) => Number(x.value));
      el.querySelector('[data-todas]').onclick = (e) => { e.preventDefault(); el.querySelectorAll('input[type=checkbox]').forEach((x) => { x.checked = true; }); };
      el.querySelector('[data-ninguna]').onclick = (e) => { e.preventDefault(); el.querySelectorAll('input[type=checkbox]').forEach((x) => { x.checked = false; }); };
      const aplicar = async (grupo) => {
        const ids = marcadas();
        if (!ids.length) { el.querySelector('[data-err]').textContent = 'Marca al menos una tarea'; return; }
        try {
          for (const tid of ids) await api(`/api/planificacion/tareas/${tid}`, { method: 'PATCH', body: { grupo } });
          m.hide(); toast(grupo ? `${ids.length} tarea(s) en «${grupo}»` : `${ids.length} tarea(s) sin grupo`); await refrescar();
        } catch (x) { el.querySelector('[data-err]').textContent = x.message; }
      };
      el.querySelector('form').onsubmit = (e) => { e.preventDefault(); const g = el.querySelector('#pmf-grupo').value.trim(); if (!g) { el.querySelector('[data-err]').textContent = 'Escribe el título del grupo'; return; } aplicar(g); };
      el.querySelector('[data-quitar]').onclick = () => aplicar(null);
    }
    async function avanzar(t, v) {
      await guardar(() => api(`/api/planificacion/tareas/${t.id}`, { method: 'PATCH', body: { avance: v, estado: v >= 100 ? 'hecha' : v > 0 ? 'en_curso' : 'pendiente' } }), `Avance: ${v}%`);
    }

    // ---------- Kanban por porcentaje de avance (Inbox · 20 · 40 · 60 · 80 · Finalizado) ----------
    async function kanban(cuerpo) {
      const col = (t) => { const av = t.estado === 'hecha' ? 100 : t.avance || 0; return av >= 100 ? 100 : Math.floor(av / 20) * 20; };
      cuerpo.innerHTML = cab('bi-kanban', 'Tablero Kanban', 'Herramienta visual para monitorear el flujo de trabajo, las tareas en curso y las pendientes. Arrastra una tarjeta a otra columna para cambiar su avance.')
        + `<div class="d-none d-md-grid mb-1" style="grid-template-columns:1fr 4fr 1fr;gap:8px;text-align:center;font-weight:600;font-size:.85rem"><div>Inbox</div><div>Porcentaje de avance</div><div>Finalizado</div></div>
          <div class="pmf-kb">${PASOS.map(([v]) => `<div class="col" data-col="${v}"><div class="ch">${v}%</div>${f.tareas.filter((t) => col(t) === v).map((t) => `<div class="card shadow-sm" draggable="${ed()}" data-id="${t.id}" tabindex="0"><b>${esc(t.nombre)}</b><div class="text-body-secondary">Duración: ${durDias(t)} días<br>Inicio: ${esc(t.inicio || '—')}<br>Avance: ${t.estado === 'hecha' ? 100 : t.avance || 0}%</div></div>`).join('') || '<div class="small text-body-secondary text-center mt-3">Vacío</div>'}</div>`).join('')}</div>`;
      if (!ed()) return;
      let arrastrado = null;
      cuerpo.querySelectorAll('.pmf-kb .card').forEach((c) => c.addEventListener('dragstart', (e) => { arrastrado = Number(c.dataset.id); e.dataTransfer.setData('text/plain', c.dataset.id); }));
      cuerpo.querySelectorAll('.pmf-kb .col').forEach((c) => {
        c.addEventListener('dragover', (e) => { e.preventDefault(); c.classList.add('sobre'); });
        c.addEventListener('dragleave', () => c.classList.remove('sobre'));
        c.addEventListener('drop', (e) => { e.preventDefault(); c.classList.remove('sobre'); const t = f.tareas.find((x) => x.id === (arrastrado || Number(e.dataTransfer.getData('text/plain')))); if (t && col(t) !== Number(c.dataset.col)) avanzar(t, Number(c.dataset.col)); });
      });
      // Teclado y celular: Enter abre un menú para elegir la columna
      cuerpo.querySelectorAll('.pmf-kb .card').forEach((c) => c.addEventListener('keydown', async (e) => {
        if (e.key !== 'Enter') return;
        const t = f.tareas.find((x) => x.id === Number(c.dataset.id));
        const out = await C.form({ title: t.nombre, fields: [{ k: 'avance', label: 'Mover a', type: 'select', options: PASOS.map(([v, l]) => [v, l]) }], values: { avance: col(t) }, okText: 'Mover' });
        if (out) avanzar(t, Number(out.avance));
      }));
    }

    // ---------- Riesgo: crear como en el original y matriz con evaluación, estrategia, post-plan y correctivas ----------
    async function riesgo(cuerpo) {
      const tipos = cat.tipo_riesgo || [];
      const grupos = [...new Set(tipos.map((x) => x.detalle || 'General'))];
      const optTipos = (v) => `<option value="">Tipo de riesgo…</option>${grupos.map((g) => `<optgroup label="Durante el proyecto: ${esc(g)}">${tipos.filter((x) => (x.detalle || 'General') === g).map((x) => { const val = `Durante el proyecto: ${g} - ${x.nombre}`; return `<option value="${esc(val)}" ${val === v ? 'selected' : ''}>${esc(x.nombre)}</option>`; }).join('')}</optgroup>`).join('')}`;
      const rs = [...f.riesgos].sort((a, b) => a.id - b.id);
      const nivelDe = (p, i) => (p != null && i != null ? Math.round((p * i) / 100) : null);
      const pp = (r) => r.prob_pct ?? (r.probabilidad ? r.probabilidad * 20 : null), ip = (r) => r.imp_pct ?? (r.impacto ? r.impacto * 20 : null);
      const sel = (k, opts, v, dis) => `<select class="form-select form-select-sm" data-k="${k}" ${dis}>${opts}</select>`;
      const dis = ed() ? '' : 'disabled';
      cuerpo.innerHTML = cab('bi-exclamation-triangle', 'Identificación y gestión de riesgos', 'Proceso proactivo para anticipar, evaluar y mitigar posibles problemas que puedan afectar el proyecto. Registra los riesgos identificados, su probabilidad, impacto y las estrategias de respuesta.')
        + (ed() ? tarjeta('<i class="bi bi-plus-circle me-1"></i>Añadir riesgo', '#e46f7a', `<form data-nuevo class="row g-2"><div class="col-12"><select class="form-select form-select-sm" name="tipo_riesgo" required aria-label="Tipo de riesgo">${optTipos('')}</select></div>
            <div class="col-md-4"><label class="form-label small mb-1">Descripción del riesgo</label><textarea class="form-control form-control-sm" name="descripcion" rows="3" required placeholder="Describe el evento no deseado…"></textarea></div>
            <div class="col-md-4"><label class="form-label small mb-1">Causa</label><textarea class="form-control form-control-sm" name="causa" rows="3" placeholder="Condición, supuesto o restricción…"></textarea></div>
            <div class="col-md-4"><label class="form-label small mb-1">Impacto</label><textarea class="form-control form-control-sm" name="efecto" rows="3" placeholder="Consecuencias en tiempo, costo, etc…"></textarea></div>
            <div class="col-12 text-end"><button class="btn btn-sm btn-danger"><i class="bi bi-save me-1"></i>Guardar</button></div></form>`) : '')
        + tarjeta('<i class="bi bi-table me-1"></i>Matriz de riesgos del proyecto', '#e46f7a', rs.length ? `<div class="table-responsive pmf-rg"><table class="table table-sm table-bordered mb-0" data-dt="off"><thead class="table-secondary"><tr><th>ID</th><th>Fecha</th><th style="min-width:520px">Descripción del riesgo<div class="small fw-normal">Tipo, riesgo, causa, impacto</div></th><th style="min-width:200px">Evaluación</th><th style="min-width:260px">Estrategia</th><th style="min-width:200px">Post-plan</th><th style="min-width:240px">Correctivas</th><th></th></tr></thead><tbody>${rs.map((r, i) => {
            const n1 = nivelDe(pp(r), ip(r)), n2 = nivelDe(r.prob_post_pct, r.imp_post_pct);
            return `<tr data-id="${r.id}"><td>${i + 1}</td><td class="text-nowrap">${esc(String(r.created_at ? fecha(r.created_at) : '').slice(0, 10))}</td>
            <td><div class="input-group input-group-sm mb-1"><span class="input-group-text">Tipo</span>${sel('tipo_riesgo', optTipos(r.tipo_riesgo || ''), r.tipo_riesgo, dis)}</div>
              <div class="row g-1"><div class="col"><div class="input-group input-group-sm"><span class="input-group-text">Riesgo</span><textarea class="form-control" rows="4" data-k="descripcion" ${dis}>${esc(r.descripcion || '')}</textarea></div></div>
              <div class="col"><div class="input-group input-group-sm"><span class="input-group-text">Causa</span><textarea class="form-control" rows="4" data-k="causa" ${dis}>${esc(r.causa || '')}</textarea></div></div>
              <div class="col"><div class="input-group input-group-sm"><span class="input-group-text">Impacto</span><textarea class="form-control" rows="4" data-k="efecto" ${dis}>${esc(r.efecto || '')}</textarea></div></div></div></td>
            <td><div class="input-group input-group-sm mb-1"><span class="input-group-text">Probabilidad</span>${sel('prob_pct', pctOpts(pp(r)), 0, dis)}</div><div class="input-group input-group-sm mb-1"><span class="input-group-text">Impacto</span>${sel('imp_pct', pctOpts(ip(r)), 0, dis)}</div>
              <div class="input-group input-group-sm"><span class="input-group-text">Nivel</span><input class="form-control" readonly tabindex="-1" data-n1 value="${n1 ?? ''}${n1 != null ? ' %' : ''}" style="${colorNivel(n1)}"></div></td>
            <td><div class="input-group input-group-sm mb-1"><span class="input-group-text">Estrategia</span>${sel('estrategia', ESTRATEGIAS.map(([k, l]) => `<option value="${k}" ${r.estrategia === k ? 'selected' : ''}>${l}</option>`).join(''), 0, dis)}</div>
              <div class="input-group input-group-sm mb-1"><span class="input-group-text">Estado</span>${sel('estado_preventivas', EST_ACC.map((x) => `<option ${(r.estado_preventivas || 'Por hacer') === x ? 'selected' : ''}>${x}</option>`).join(''), 0, dis)}</div>
              <div class="input-group input-group-sm"><span class="input-group-text">Acci/Preven</span><textarea class="form-control" rows="3" data-k="plan" ${dis}>${esc(r.plan || '')}</textarea></div></td>
            <td><div class="input-group input-group-sm mb-1"><span class="input-group-text">Probabilidad</span>${sel('prob_post_pct', `<option value="">—</option>${pctOpts(r.prob_post_pct)}`, 0, dis)}</div><div class="input-group input-group-sm mb-1"><span class="input-group-text">Impacto</span>${sel('imp_post_pct', `<option value="">—</option>${pctOpts(r.imp_post_pct)}`, 0, dis)}</div>
              <div class="input-group input-group-sm"><span class="input-group-text">Amenaza</span><input class="form-control" readonly tabindex="-1" data-n2 value="${n2 ?? ''}${n2 != null ? ' %' : ''}" style="${colorNivel(n2)}"></div></td>
            <td><div class="input-group input-group-sm mb-1"><span class="input-group-text">Estado</span>${sel('estado_correctivas', EST_ACC.map((x) => `<option ${(r.estado_correctivas || 'Por hacer') === x ? 'selected' : ''}>${x}</option>`).join(''), 0, dis)}</div>
              <div class="input-group input-group-sm"><span class="input-group-text">Descripción</span><textarea class="form-control" rows="4" data-k="correctivas" ${dis}>${esc(r.correctivas || '')}</textarea></div></td>
            <td class="text-nowrap">${ed() ? '<button class="btn btn-sm btn-primary mb-1" data-r="guardar" title="Guardar" aria-label="Guardar"><i class="bi bi-save"></i></button><br><button class="btn btn-sm btn-outline-danger" data-r="borrar" title="Borrar" aria-label="Borrar"><i class="bi bi-trash"></i></button>' : ''}</td></tr>`;
          }).join('')}</tbody></table></div>` : '<p class="small text-body-secondary mb-0">No se encontraron riesgos para este proyecto.</p>', { pie: 'Esta matriz permite identificar, evaluar y gestionar los riesgos del proyecto. El nivel es probabilidad × impacto.' })
        + tarjeta('<i class="bi bi-grid-3x3 me-1"></i>Mapa de calor (probabilidad × impacto)', '#6b7280', '<div data-m></div>');
      PM.matriz(cuerpo.querySelector('[data-m]'), PM.matrizDe(f.riesgos));
      cuerpo.querySelector('[data-nuevo]')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target));
        const g = tipos.find((x) => fd.tipo_riesgo.endsWith(` - ${x.nombre}`));
        await guardar(() => api('/api/control/riesgos', { method: 'POST', body: { proyecto_id: id, tipo_riesgo: fd.tipo_riesgo, categoria: g?.detalle || null, descripcion: fd.descripcion, causa: fd.causa, efecto: fd.efecto, prob_pct: 50, imp_pct: 50, estrategia: 'mitigar', estado_preventivas: 'Por hacer', estado_correctivas: 'Por hacer' } }), 'Riesgo agregado');
      });
      const tb = cuerpo.querySelector('.pmf-rg tbody');
      tb?.addEventListener('change', (e) => {
        const tr = e.target.closest('tr'); if (!tr) return;
        const v = (k) => { const x = tr.querySelector(`[data-k="${k}"]`).value; return x === '' ? null : Number(x); };
        const n1 = nivelDe(v('prob_pct'), v('imp_pct')), n2 = nivelDe(v('prob_post_pct'), v('imp_post_pct'));
        const a = tr.querySelector('[data-n1]'), b = tr.querySelector('[data-n2]');
        a.value = n1 != null ? `${n1} %` : ''; a.style.cssText = colorNivel(n1); b.value = n2 != null ? `${n2} %` : ''; b.style.cssText = colorNivel(n2);
      });
      tb?.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-r]'); if (!b) return;
        const tr = b.closest('tr'), rid = Number(tr.dataset.id);
        if (b.dataset.r === 'borrar') { if (await confirm({ title: '¿Borrar este riesgo?' })) await guardar(() => api(`/api/control/riesgos/${rid}`, { method: 'DELETE' }), 'Riesgo borrado'); return; }
        const val = (k) => tr.querySelector(`[data-k="${k}"]`).value;
        const num = (k) => (val(k) === '' ? null : Number(val(k)));
        const tr2 = val('tipo_riesgo'); const g = tipos.find((x) => tr2.endsWith(` - ${x.nombre}`));
        if (!val('descripcion').trim()) return toast('Describe el riesgo', false);
        await guardar(() => api(`/api/control/riesgos/${rid}`, { method: 'PATCH', body: { tipo_riesgo: tr2 || null, categoria: g?.detalle || undefined, descripcion: val('descripcion'), causa: val('causa'), efecto: val('efecto'), prob_pct: num('prob_pct'), imp_pct: num('imp_pct'),
          estrategia: val('estrategia'), estado_preventivas: val('estado_preventivas'), plan: val('plan'), prob_post_pct: num('prob_post_pct'), imp_post_pct: num('imp_post_pct'), estado_correctivas: val('estado_correctivas'), correctivas: val('correctivas'),
          estado: val('estado_correctivas') === 'Listo' && val('estado_preventivas') === 'Listo' ? 'cerrado' : 'en_tratamiento' } }), 'Riesgo guardado');
      });
    }

    // ---------- Info del proyecto: flujo de aprobación, enlace al documento y datos ----------
    async function info(cuerpo) {
      const p = f.proyecto, e = p.estado_flujo;
      const salio = e !== 'borrador', term = e === 'terminado', vivo = salio && e !== 'cancelado';
      const ords = f.ordenes, sols = f.solicitudes;
      const actaCierre = f.metodo.some((d) => d.linea === 'cierre' && /acta de cierre/i.test(d.nombre) && d.calificacion >= 100);
      const paso = (ok, l, pend) => `<div><i class="bi ${ok ? 'bi-check-circle-fill text-success' : pend ? 'bi-circle-half text-warning' : 'bi-circle text-body-secondary'}"></i>${esc(l)}</div>`;
      const pasos = [
        ['bi-file-earmark-text', 'Solicitud/Aprobación', [[true, 'Borrador PMO'], [salio, 'Pendiente PMO', !salio], [vivo, 'Dirección PMO'], [vivo, 'Aprobadores y Presidencia']]],
        ['bi-gear', 'Control gestión', [[sols.length > 0, 'Solicitud de órdenes internas'], [sols.some((s) => s.estado !== 'pendiente'), 'Análisis de control gestión', sols.some((s) => s.estado === 'pendiente')], [ords.length > 0, 'Grupo de órdenes internas'], [ords.some((o) => ['aprobada', 'en_ejecucion', 'completada'].includes(o.estado)), 'Órdenes internas', ords.some((o) => o.estado === 'pendiente')]]],
        ['bi-flag', 'Cierre', [[!!p.cierre_resultado || term, 'Borrador acta de cierre'], [!!p.cierre_resultado || term, 'Pendiente PMO', !!p.cierre_resultado && !term], [term, 'Análisis de control'], [term && ords.every((o) => ['completada', 'anulada', 'rechazada'].includes(o.estado)), 'Administración activos fijos']]],
        ['bi-file-earmark-check', 'Doc final', [[term, 'Dirección PMO'], [term, 'Aprobadores y Presidencia'], [actaCierre, 'Documentación (acta de cierre)'], [term && actaCierre, 'Visto bueno final']]],
      ];
      cuerpo.innerHTML = cab('bi-info-circle', 'Información general del proyecto', 'Consulta los detalles esenciales del proyecto, incluyendo su descripción, objetivos y equipo. Sirve como referencia rápida para cualquier persona que necesite comprender el propósito y los participantes clave.')
        + tarjeta('<i class="bi bi-diagram-3 me-1"></i>Flujo de aprobación del proyecto', '#4b5563', `<p class="small text-body-secondary">Consulta el estado de aprobación del proyecto y los detalles relacionados:</p><div class="pmf-flujo">${pasos.map(([i, t, items]) => `<div class="paso"><b><i class="bi ${i} me-1"></i>${t}</b>${items.map(([ok, l, pend]) => paso(ok, l, pend)).join('')}</div>`).join('')}</div>`, { pie: 'Revisa el estado de aprobación y los comentarios para garantizar el cumplimiento de los requisitos.' })
        + tarjeta(externo() ? `<i class="bi bi-folder2-open me-1"></i>Carpeta del proyecto en ${esc(provDocs())}` : '<i class="bi bi-info-circle me-1"></i>Datos del proyecto', '#5b8def', `${externo() ? `<p class="small mb-1">Los documentos de este proyecto viven en ${esc(provDocs())}. Este es el enlace a su carpeta:</p>
          <div class="input-group input-group-sm mb-2"><input class="form-control" type="url" data-enlace value="${esc(p.enlace_doc || '')}" placeholder="https://drive.google.com/…" ${ed() ? '' : 'disabled'} aria-label="Enlace al documento">${p.enlace_doc ? `<a class="btn btn-outline-primary" href="${esc(p.enlace_doc)}" target="_blank" rel="noopener noreferrer"><i class="bi bi-box-arrow-up-right"></i> Abrir</a>` : ''}${ed() ? '<button class="btn btn-primary" data-g-enlace>Guardar</button>' : ''}</div>
          ` : ''}<ul class="small mb-0"><li><b>Código:</b> ${esc(p.codigo)}</li><li><b>Descripción:</b> ${esc(p.descripcion || '—')}</li><li><b>Objetivo general:</b> ${esc(p.objetivo_general || '—')}</li><li><b>Objetivos específicos:</b> ${esc(p.objetivos_especificos || '—')}</li><li><b>Estado:</b> ${esc(f.estados[e])}</li>
            <li><b>Inicio · fin:</b> ${C.day(p.fecha_inicio)} → ${C.day(p.fecha_fin)}</li><li><b>Presupuesto:</b> ${money(p.presupuesto)}</li><li><b>Sponsor:</b> ${esc(p.sponsor || '—')}</li><li><b>Alcance:</b> ${esc(p.alcance || '—')}</li></ul>`,
          { botones: ed() ? '<button class="btn btn-sm btn-light" data-alc><i class="bi bi-pencil me-1"></i>Editar alcance</button>' : '', pie: 'Consulta el enlace y los detalles del proyecto para obtener información clave.' });
      cuerpo.querySelector('[data-g-enlace]')?.addEventListener('click', () => { const v = cuerpo.querySelector('[data-enlace]').value.trim(); guardar(() => api(`/api/proyectos/proyectos/${id}`, { method: 'PATCH', body: { enlace_doc: v || null } }), 'Enlace guardado'); });
      cuerpo.querySelector('[data-alc]')?.addEventListener('click', async () => { if (await PM.formProyecto(p, { alcance: true })) refrescar(); });
    }

    pintarMarco();
    await seccion(sec);
  }

  window.PMFicha = { ficha, asegurar: () => Promise.resolve() };
})();
