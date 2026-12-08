// Piezas comunes de PMO PMI para todas las páginas: listas (catálogos, proyectos, personas), chips de estado y semáforo,
// selector de proyecto (#p=<id>), tablas de cada entidad (con sus campos), Gantt, matriz de riesgos, informe imprimible
// y la ficha 360 del proyecto (todo lo de los cinco bloques en pestañas). Usa App.Crud (tablas y formularios) y /m/dwviz.js (gráficas).
(function () {
  const { api, esc, toast, confirm, modal } = window.App;
  const C = window.App.Crud;
  const money = C.money, day = C.day;

  // ---------- catálogos de valores ----------
  const ESTADOS = { propuesta: ['Propuesta', 'secondary'], aprobado: ['Aprobado', 'info'], en_ejecucion: ['En ejecución', 'primary'], en_pausa: ['En pausa', 'warning'], cerrado: ['Cerrado', 'success'], cancelado: ['Cancelado', 'dark'] };
  const FASES = { inicio: 'Inicio', planificacion: 'Planificación', ejecucion: 'Ejecución', control: 'Monitoreo y control', cierre: 'Cierre' };
  const T_TAREA = { pendiente: ['Pendiente', 'secondary'], en_curso: ['En curso', 'primary'], bloqueada: ['Bloqueada', 'danger'], hecha: ['Hecha', 'success'] };
  const T_ENT = { pendiente: ['Pendiente', 'secondary'], en_curso: ['En curso', 'primary'], en_revision: ['En revisión', 'warning'], aprobado: ['Aprobado', 'success'], rechazado: ['Rechazado', 'danger'], no_aplica: ['No aplica', 'light'] };
  const T_CAL = { sin_revisar: ['Sin revisar', 'light'], cumple: ['Cumple', 'success'], no_cumple: ['No cumple', 'danger'] };
  const T_RIESGO = { identificado: ['Identificado', 'secondary'], en_tratamiento: ['En tratamiento', 'primary'], materializado: ['Materializado', 'danger'], cerrado: ['Cerrado', 'success'] };
  const T_CAMBIO = { solicitado: ['Solicitado', 'secondary'], en_analisis: ['En análisis', 'warning'], aprobado: ['Aprobado', 'success'], rechazado: ['Rechazado', 'danger'], implementado: ['Implementado', 'info'] };
  const T_AUD = { planeada: ['Planeada', 'secondary'], en_curso: ['En curso', 'primary'], con_hallazgos: ['Con hallazgos', 'warning'], cerrada: ['Cerrada', 'success'] };
  const T_BEN = { esperado: ['Esperado', 'secondary'], en_medicion: ['En medición', 'primary'], logrado: ['Logrado', 'success'], parcial: ['Parcial', 'warning'], no_logrado: ['No logrado', 'danger'] };
  const T_ORDEN = { borrador: ['Borrador', 'secondary'], pendiente: ['Pendiente de aprobación', 'warning'], aprobada: ['Aprobada', 'info'], rechazada: ['Rechazada', 'danger'], en_ejecucion: ['En ejecución', 'primary'], completada: ['Cerrada', 'success'], anulada: ['Anulada', 'light'] };
  const PRIORIDAD = { baja: ['Baja', 'light'], media: ['Media', 'secondary'], alta: ['Alta', 'warning'], urgente: ['Urgente', 'danger'] };
  const opts = (o) => Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]);
  const chip = (map, k) => { const [l, t] = map[k] || [k || '—', 'light']; return `<span class="badge rounded-pill text-bg-${t}">${esc(l)}</span>`; };
  const estado = (e) => chip(ESTADOS, e);
  const nivel = (p, i) => { const n = (p || 0) * (i || 0); return n >= 15 ? ['Alto', 'danger', n] : n >= 8 ? ['Medio', 'warning', n] : ['Bajo', 'success', n]; };
  const nivelChip = (p, i) => { const [l, t, n] = nivel(p, i); return `<span class="badge text-bg-${t}">${l} · ${n}</span>`; };
  const SEM = { verde: ['#16a34a', 'En regla'], amarillo: ['#d97706', 'Atención'], rojo: ['#dc2626', 'En riesgo'], gris: ['#94a3b8', 'Sin seguimiento'] };
  const semaforo = (ind) => { const s = ind?.semaforo || 'gris'; const [c, l] = SEM[s]; return `<span class="pm-sem" title="${esc(l)}"><i style="background:${c}"></i>${ind?.salud != null ? `${ind.salud}%` : esc(l)}</span>`; };
  const pct = (v) => (v == null ? '—' : `${v}%`);
  const ratio = (v) => (v == null ? '—' : Number(v).toFixed(2).replace('.', ','));

  const st = document.createElement('style');
  st.textContent = `.pm-sem{display:inline-flex;align-items:center;gap:6px;font-weight:600;font-size:.85rem}.pm-sem i{width:11px;height:11px;border-radius:50%;display:inline-block}
.pm-modal-ancho{max-width:min(1500px,96vw)}
.pm-modal-proy{max-width:min(1320px,96vw);width:min(1320px,96vw)}.pm-modal-proy .nav-tabs{flex-wrap:nowrap}.pm-modal-proy .nav-tabs .nav-item{display:flex}.pm-modal-proy .nav-tabs .nav-link{display:flex;align-items:center;justify-content:center;gap:4px;height:100%;min-height:48px;line-height:1.2;text-align:center}.pm-modal-proy .modal-content{max-height:calc(100vh - 2rem)}
.pm-gantt{display:grid;grid-template-columns:minmax(140px,32%) 1fr;font-size:.82rem;border:1px solid var(--bs-border-color);border-radius:12px;overflow:hidden}
.pm-gantt .h{background:rgba(var(--bs-body-color-rgb),.04);padding:6px 10px;font-weight:600;border-bottom:1px solid var(--bs-border-color)}
.pm-gantt .g{grid-column:1/-1;padding:6px 10px;font-weight:600;background:rgba(var(--bs-body-color-rgb),.03);border-bottom:1px solid var(--bs-border-color)}
.pm-gantt .n{padding:6px 10px;border-bottom:1px solid var(--bs-border-color);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
.pm-gantt .b{position:relative;border-bottom:1px solid var(--bs-border-color);border-left:1px solid var(--bs-border-color);min-height:30px}
.pm-gantt .bar{position:absolute;top:7px;height:16px;border-radius:6px;background:color-mix(in srgb,var(--dw-p,#4f46e5) 28%,transparent);overflow:hidden;cursor:pointer}
.pm-gantt .bar i{display:block;height:100%;background:var(--dw-p,#4f46e5)}.pm-gantt .bar.late{outline:2px solid #dc2626}
.pm-gantt .hito{position:absolute;top:8px;width:14px;height:14px;transform:rotate(45deg);background:#d97706;margin-left:-7px}
.pm-gantt .hoy{position:absolute;top:0;bottom:0;width:2px;background:#dc2626;opacity:.6}
.pm-mat{display:grid;grid-template-columns:28px repeat(5,1fr);gap:4px;font-size:.78rem;max-width:420px}
.pm-mat .c{aspect-ratio:1.4;border-radius:8px;display:grid;place-items:center;font-weight:700;color:#fff}
.pm-mat .l{display:grid;place-items:center;color:var(--bs-secondary-color)}
.pm-head{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-start;justify-content:space-between;margin-bottom:12px}
.pm-head h2{font-size:1.25rem;margin:0}.pm-head .meta{font-size:.85rem;color:var(--bs-secondary-color)}
.pm-tabs{display:flex;gap:6px;overflow-x:auto;padding-bottom:6px;margin-bottom:12px}.pm-tabs .btn{white-space:nowrap}
.pm-dl{display:grid;grid-template-columns:minmax(120px,38%) 1fr;gap:6px 12px;font-size:.88rem}.pm-dl dt{color:var(--bs-secondary-color);font-weight:500}.pm-dl dd{margin:0;white-space:pre-wrap}
.pm-sug{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border-radius:12px;border:1px dashed var(--dw-p,#4f46e5);margin-bottom:8px;font-size:.9rem;background:color-mix(in srgb,var(--dw-p,#4f46e5) 6%,transparent)}
.pm-al{display:flex;gap:8px;align-items:center;padding:8px 10px;border-radius:10px;border:1px solid var(--bs-border-color);margin-bottom:6px;font-size:.88rem;color:inherit;text-decoration:none}
.pm-al.urgente{border-color:#dc2626}.pm-al i{font-size:1.05rem}.pm-al.urgente i{color:#dc2626}.pm-al.aviso i{color:#d97706}
@media print{.dw-shell,#dw-shell,.pm-noprint,.dw-topbar,.dw-side{display:none!important}}`;
  document.head.appendChild(st);

  // ---------- datos compartidos ----------
  let _todo, _lista, _personas;
  const todo = (f) => ((!_todo || f) ? (_todo = api('/api/pmo/todo')) : _todo);
  const lista = (f) => ((!_lista || f) ? (_lista = api('/api/proyectos/lista')) : _lista);
  const personas = () => (_personas ||= api('/api/proyectos/personas').then((d) => d.personas).catch(() => []));
  const viz = () => (window.DwViz ? Promise.resolve(window.DwViz) : new Promise((ok) => { const s = document.createElement('script'); s.src = '/m/dwviz.js'; s.onload = () => ok(window.DwViz); s.onerror = () => ok(null); document.head.appendChild(s); }));
  const nombreP = (L, id) => { const p = L.proyectos.find((x) => x.id === id); return p ? `<a href="/staff/proyectos.html#p=${p.id}" class="text-decoration-none fw-semibold">${esc(p.codigo)}</a>` : `#${id}`; };

  // Proyecto elegido en la dirección (#p=<id>)
  const getP = () => Number(new URLSearchParams(location.hash.slice(1)).get('p')) || null;
  const setP = (id) => { const h = new URLSearchParams(location.hash.slice(1)); if (id) h.set('p', id); else h.delete('p'); history.replaceState(null, '', `${location.pathname}${location.search}${h.toString() ? `#${h}` : ''}`); };

  // Selector de proyecto: «Todos» o uno. onChange(id|null)
  async function selector(el, { todos = true, onChange }) {
    const L = await lista();
    const cur = getP();
    el.innerHTML = `<div class="d-flex align-items-center gap-2 mb-3 pm-noprint"><i class="bi bi-kanban text-body-secondary"></i>
      <select class="form-select" style="max-width:420px" aria-label="Proyecto">${todos ? '<option value="">Todos los proyectos</option>' : ''}
      ${L.proyectos.map((p) => `<option value="${p.id}" ${p.id === cur ? 'selected' : ''}>${esc(p.codigo)} · ${esc(p.nombre)}${['cerrado', 'cancelado'].includes(p.estado) ? ` (${ESTADOS[p.estado][0].toLowerCase()})` : ''}</option>`).join('')}</select></div>`;
    const s = el.querySelector('select');
    if (!todos && !cur && L.proyectos[0]) { s.value = L.proyectos[0].id; setP(L.proyectos[0].id); }
    s.onchange = () => { setP(Number(s.value) || null); onChange(Number(s.value) || null); };
    return Number(s.value) || null;
  }

  // ---------- campos de cada entidad (formularios de App.Crud) ----------
  const P = (L) => ({ k: 'proyecto_id', label: 'Proyecto', type: 'select', required: true, options: [['', 'Elige…'], ...L.proyectos.filter((p) => p.editable && !['cerrado', 'cancelado'].includes(p.estado)).map((p) => [p.id, `${p.codigo} · ${p.nombre}`])] });
  const catOpts = (arr, vacio = '—') => [['', vacio], ...(arr || []).filter((x) => x.activo !== 0).map((x) => [x.id, x.nombre])];
  const escala = (k, label) => ({ k, label, type: 'select', options: [['', '—'], ['1', '1 · Muy bajo'], ['2', '2 · Bajo'], ['3', '3 · Medio'], ['4', '4 · Alto'], ['5', '5 · Muy alto']] });
  const CAMPOS = {
    ordenes: (L) => [P(L), { k: 'orden', label: 'Orden (número interno)', placeholder: '618876' }, { k: 'tipo_orden', label: 'Tipo orden', type: 'select', options: [['Gasto', 'Gasto'], ['Activo', 'Activo']] },
      { k: 'inversion', label: 'Tipo de inversión', type: 'select', options: [['capex', 'Capex'], ['gcapex', 'Gcapex'], ['opex', 'Opex']] }, { k: 'centro_costo', label: 'Centro costo', required: true },
      { k: 'activo_fijo', label: 'Activo fijo curso' }, { k: 'tipo_activo', label: 'Tipo de activo' }, { k: 'presupuesto', label: 'Presupuesto', type: 'money', required: true },
      { k: 'activo_productivo', label: 'Activo real productivo', type: 'bool' }, { k: 'responsable', label: 'Responsable' }, { k: 'alcance', label: 'Comentario / alcance', type: 'long' }],
    tareas: (L, X) => [P(L), { k: 'nombre', label: 'Tarea', required: true }, { k: 'grupo', label: 'Grupo o paquete de trabajo', placeholder: 'Diseño, Construcción…' },
      { k: 'responsable', label: 'Responsable' }, { k: 'inicio', label: 'Inicio', type: 'date' }, { k: 'fin', label: 'Fin', type: 'date' },
      { k: 'avance', label: 'Avance %', type: 'int', default: 0 }, { k: 'estado', label: 'Estado', type: 'select', options: opts(T_TAREA) },
      { k: 'depende_de', label: 'Depende de', type: 'select', options: [['', 'Ninguna'], ...(X.tareas || []).map((t) => [t.id, t.nombre])] },
      { k: 'hito', label: 'Hito', type: 'bool', check: 'Es un hito (entrega o decisión clave)' },
      { k: 'horas_plan', label: 'Horas plan', type: 'int' }, { k: 'horas_real', label: 'Horas reales', type: 'int' }, { k: 'orden', label: 'Orden', type: 'int' }, { k: 'descripcion', label: 'Descripción', type: 'long' }],
    costos: (L) => [P(L), { k: 'mes', label: 'Mes', type: 'month', required: true }, { k: 'tipo', label: 'Tipo', type: 'select', options: [['capex', 'CAPEX (inversión)'], ['opex', 'OPEX (gasto)']] },
      { k: 'rubro', label: 'Rubro', placeholder: 'Licencias, mano de obra…' }, { k: 'presupuesto', label: 'Presupuesto', type: 'money' }, { k: 'ejecutado', label: 'Ejecutado', type: 'money' }, { k: 'nota', label: 'Nota', type: 'long' }],
    recursos: (L) => [P(L), { k: 'nombre', label: 'Nombre', required: true }, { k: 'rol', label: 'Rol en el proyecto' }, { k: 'tipo', label: 'Tipo', type: 'select', options: [['interno', 'Interno'], ['externo', 'Externo'], ['proveedor', 'Proveedor']] },
      { k: 'correo', label: 'Correo', type: 'email', hint: 'une su carga entre proyectos' }, { k: 'dedicacion', label: 'Dedicación %', type: 'int', default: 100 }, { k: 'desde', label: 'Desde', type: 'date' }, { k: 'hasta', label: 'Hasta', type: 'date' }, { k: 'costo_hora', label: 'Costo por hora', type: 'money' }],
    entregables: (L) => [P(L), { k: 'nombre', label: 'Entregable', required: true }, { k: 'fase', label: 'Fase', type: 'select', options: opts(FASES) },
      { k: 'responsable', label: 'Responsable' }, { k: 'fecha_compromiso', label: 'Fecha compromiso', type: 'date' }, { k: 'estado', label: 'Estado', type: 'select', options: opts(T_ENT) },
      { k: 'descripcion', label: 'Descripción', type: 'long' }, { k: 'criterios', label: 'Criterios de aceptación (calidad)', type: 'long' }],
    riesgos: (L, X) => [P(L), { k: 'descripcion', label: 'Riesgo', required: true, full: true }, { k: 'tipo', label: 'Tipo', type: 'select', options: [['amenaza', 'Amenaza'], ['oportunidad', 'Oportunidad']] },
      { k: 'categoria', label: 'Categoría', type: 'select', options: [['', '—'], ...(X.cat?.categoria_riesgo || []).map((c) => [c.nombre, c.nombre])] },
      escala('probabilidad', 'Probabilidad'), escala('impacto', 'Impacto'),
      { k: 'estrategia', label: 'Estrategia', type: 'select', options: [['mitigar', 'Mitigar'], ['evitar', 'Evitar'], ['transferir', 'Transferir'], ['aceptar', 'Aceptar'], ['escalar', 'Escalar'], ['explotar', 'Explotar (oportunidad)'], ['mejorar', 'Mejorar (oportunidad)'], ['compartir', 'Compartir (oportunidad)']] },
      { k: 'estado', label: 'Estado', type: 'select', options: opts(T_RIESGO) }, { k: 'responsable', label: 'Responsable' }, { k: 'fecha_revision', label: 'Próxima revisión', type: 'date' },
      { k: 'impacto_costo', label: 'Impacto en costo', type: 'money' }, escala('prob_residual', 'Probabilidad residual'), escala('imp_residual', 'Impacto residual'),
      { k: 'causa', label: 'Causa', type: 'long' }, { k: 'efecto', label: 'Efecto', type: 'long' }, { k: 'plan', label: 'Plan de respuesta', type: 'long' }],
    cambios: (L) => [P(L), { k: 'titulo', label: 'Cambio solicitado', required: true, full: true }, { k: 'solicitado_por', label: 'Solicitado por' }, { k: 'fecha', label: 'Fecha', type: 'date' },
      { k: 'impacto_dias', label: 'Impacto en días', type: 'int', hint: 'negativo si reduce' }, { k: 'impacto_costo', label: 'Impacto en costo', type: 'int', hint: 'pesos' },
      { k: 'estado', label: 'Estado', type: 'select', options: [['solicitado', 'Solicitado'], ['en_analisis', 'En análisis']] },
      { k: 'descripcion', label: 'Descripción', type: 'long' }, { k: 'motivo', label: 'Justificación', type: 'long' }, { k: 'impacto_alcance', label: 'Impacto en alcance y calidad', type: 'long' }],
    auditorias: (L) => [P(L), { k: 'tipo', label: 'Tipo', type: 'select', options: [['calidad', 'Calidad'], ['proceso', 'Proceso'], ['financiera', 'Financiera'], ['cumplimiento', 'Cumplimiento'], ['tecnica', 'Técnica']] },
      { k: 'fecha', label: 'Fecha', type: 'date' }, { k: 'auditor', label: 'Auditor' }, { k: 'estado', label: 'Estado', type: 'select', options: opts(T_AUD) }, { k: 'calificacion', label: 'Calificación (0-100)', type: 'int' },
      { k: 'fecha_cierre', label: 'Fecha de cierre', type: 'date' }, { k: 'alcance', label: 'Alcance', type: 'long' }, { k: 'hallazgos', label: 'Hallazgos', type: 'long' }, { k: 'acciones', label: 'Acciones correctivas', type: 'long' }],
    lecciones: (L) => [P(L), { k: 'situacion', label: 'Qué pasó', required: true, full: true }, { k: 'tipo', label: 'Tipo', type: 'select', options: [['mejora', 'Oportunidad de mejora'], ['acierto', 'Acierto (repetirlo)']] },
      { k: 'categoria', label: 'Categoría', placeholder: 'Proveedores, alcance, comunicación…' }, { k: 'fase', label: 'Fase', type: 'select', options: [['', '—'], ...opts(FASES)] }, { k: 'fecha', label: 'Fecha', type: 'date' },
      { k: 'aprendizaje', label: 'Qué aprendimos', type: 'long' }, { k: 'recomendacion', label: 'Recomendación para próximos proyectos', type: 'long' }],
    beneficios: (L) => [P(L), { k: 'nombre', label: 'Beneficio', required: true }, { k: 'tipo', label: 'Tipo', type: 'select', options: [['financiero', 'Financiero'], ['operativo', 'Operativo'], ['estrategico', 'Estratégico'], ['cliente', 'Cliente'], ['social', 'Social']] },
      { k: 'indicador', label: 'Indicador' }, { k: 'estado', label: 'Estado', type: 'select', options: opts(T_BEN) }, { k: 'linea_base', label: 'Línea base' }, { k: 'meta', label: 'Meta' },
      { k: 'resultado', label: 'Resultado medido' }, { k: 'fecha_medicion', label: 'Fecha de medición', type: 'date' }, { k: 'valor_esperado', label: 'Valor esperado ($)', type: 'money' }, { k: 'valor_real', label: 'Valor real ($)', type: 'money' }],
    evaluaciones: (L) => [P(L), { k: 'nombre', label: 'Escenario', required: true, placeholder: 'Caso base' }, { k: 'fecha', label: 'Fecha', type: 'date' },
      { k: 'inversion', label: 'Inversión inicial', type: 'money' }, { k: 'tasa', label: 'Tasa de descuento anual %', default: 12 },
      { k: 'flujos', label: 'Flujo neto por año', type: 'long', hint: 'uno por año, separados por ; o en líneas', placeholder: '40.000.000; 55.000.000; 60.000.000' }, { k: 'comentario', label: 'Comentario', type: 'long' }],
  };

  // ---------- columnas y acciones de cada entidad ----------
  const BASE = { ordenes: 'oficina', tareas: 'planificacion', costos: 'planificacion', recursos: 'planificacion', entregables: 'ejecucion', riesgos: 'control', cambios: 'control', auditorias: 'control', lecciones: 'cierre', beneficios: 'cierre', evaluaciones: 'cierre' };
  const DEF = {
    ordenes: { title: 'orden interna', newText: 'Nueva orden', icon: 'bi-clipboard2-check', empty: 'Sin órdenes internas. Una orden interna aprueba el gasto del dinero (CAPEX, GCAPEX u OPEX) con su centro de costo; se decide en la Central de aprobaciones.',
      columns: () => [{ label: 'Orden', main: true, html: (r) => `<b>${esc(r.orden || r.numero)}</b> ${esc(r.tipo_orden || '')}<div class="small text-body-secondary fw-normal">${esc(r.centro_costo || r.titulo || '')}</div>` },
        { label: 'Inversión', html: (r) => esc((r.inversion || '').toUpperCase() || '—') }, { label: 'Presupuesto', cls: 'text-end', html: (r) => money(r.presupuesto) },
        { label: 'Activo productivo', html: (r) => (r.activo_productivo ? 'Sí' : 'No') },
        { label: 'Estado', html: (r) => chip(T_ORDEN, r.estado) + (r.decision_por ? `<div class="small text-body-secondary">${esc(r.decision_por)} · ${day(r.decision_en)}</div>` : '') + (r.decision_nota && r.estado === 'rechazada' ? `<div class="small text-danger">${esc(r.decision_nota)}</div>` : '') }],
      filters: [{ k: 'estado', options: [['', 'Todos los estados'], ...opts(T_ORDEN)] }],
      acciones: (r, ed) => `<button class="btn btn-sm btn-outline-secondary" data-act="imprimirOrden" title="Imprimir la orden"><i class="bi bi-printer"></i></button>${ed && !window.DW?.me?.business?.readOnly ? ({
        borrador: '<button class="btn btn-sm btn-outline-warning" data-act="solicitar">Enviar a aprobación</button>', rechazada: '<button class="btn btn-sm btn-outline-warning" data-act="solicitar">Reenviar</button>',
        aprobada: '<button class="btn btn-sm btn-outline-primary" data-act="ejecutar">Iniciar</button>', en_ejecucion: '<button class="btn btn-sm btn-outline-success" data-act="completar">Cerrar</button>' }[r.estado] || '')
        + (['completada', 'anulada'].includes(r.estado) ? '' : ' <button class="btn btn-sm btn-outline-danger" data-act="anular" title="Anular"><i class="bi bi-x-circle"></i></button>') : ''}` },
    tareas: { title: 'tarea', newText: 'Nueva tarea', icon: 'bi-list-check', empty: 'Aún no hay tareas. Arma el cronograma con fechas e hitos.',
      columns: (L) => [{ label: 'Tarea', main: true, html: (r) => `${r.hito ? '<i class="bi bi-diamond-fill text-warning me-1" title="Hito"></i>' : ''}${esc(r.nombre)}${r.grupo ? `<div class="small text-body-secondary fw-normal">${esc(r.grupo)}</div>` : ''}` },
        { label: 'Fechas', html: (r) => `<span class="small">${day(r.inicio)} → ${day(r.fin)}</span>` }, { label: 'Avance', html: (r) => C.meter(r.avance, 100) },
        { label: 'Estado', html: (r) => chip(T_TAREA, r.estado) + (r.fin && r.fin < C.todayCo() && r.estado !== 'hecha' ? ' <span class="badge text-bg-danger">Vencida</span>' : '') }, { label: 'Responsable', html: (r) => esc(r.responsable || '—') }],
      filters: [{ k: 'estado', options: [['', 'Todos los estados'], ...opts(T_TAREA)] }] },
    costos: { title: 'línea de costo', newText: 'Nueva línea', icon: 'bi-cash-coin', empty: 'Aún no hay costos. Reparte el presupuesto por mes (CAPEX u OPEX) y registra lo ejecutado.',
      columns: () => [{ label: 'Mes', main: true, html: (r) => `${esc(C.monthName(r.mes))}<div class="small text-body-secondary fw-normal">${esc(r.rubro || '')}</div>` }, { label: 'Tipo', html: (r) => `<span class="badge text-bg-light">${r.tipo.toUpperCase()}</span>` },
        { label: 'Presupuesto', cls: 'text-end', html: (r) => money(r.presupuesto) }, { label: 'Ejecutado', cls: 'text-end', html: (r) => money(r.ejecutado) }, { label: 'Uso', html: (r) => C.meter(r.ejecutado, r.presupuesto) }],
      filters: [{ k: 'tipo', options: [['', 'CAPEX y OPEX'], ['capex', 'CAPEX'], ['opex', 'OPEX']] }] },
    recursos: { title: 'persona', newText: 'Agregar persona', icon: 'bi-people', empty: 'Aún no hay equipo. Agrega a las personas con su rol y dedicación.',
      columns: () => [{ label: 'Persona', main: true, html: (r) => `${esc(r.nombre)}<div class="small text-body-secondary fw-normal">${esc(r.rol || '')}</div>` }, { label: 'Tipo', html: (r) => esc(r.tipo) },
        { label: 'Dedicación', html: (r) => `${r.dedicacion}%` }, { label: 'Periodo', html: (r) => `<span class="small">${r.desde ? day(r.desde) : '—'} → ${r.hasta ? day(r.hasta) : '—'}</span>` }] },
    entregables: { title: 'entregable', newText: 'Nuevo entregable', icon: 'bi-file-earmark-check', empty: 'Aún no hay entregables. La metodología de Configuración PMO se copia a cada proyecto nuevo.',
      columns: () => [{ label: 'Entregable', main: true, html: (r) => `${esc(r.nombre)}<div class="small text-body-secondary fw-normal">${esc(FASES[r.fase] || r.fase)}${r.responsable ? ` · ${esc(r.responsable)}` : ''}</div>` },
        { label: 'Compromiso', html: (r) => (r.fecha_compromiso ? `<span class="small ${r.fecha_compromiso < C.todayCo() && !['aprobado', 'no_aplica'].includes(r.estado) ? 'text-danger fw-semibold' : ''}">${day(r.fecha_compromiso)}</span>` : '—') },
        { label: 'Estado', html: (r) => chip(T_ENT, r.estado) }, { label: 'Calidad', html: (r) => (r.criterios ? chip(T_CAL, r.calidad) : '<span class="small text-body-secondary">sin criterios</span>') },
        { label: 'Documento', html: (r) => (r.archivo_key ? `<a href="/api/ejecucion/entregables/${r.id}/archivo" target="_blank" rel="noopener" data-stop><i class="bi bi-paperclip"></i> ${esc(r.archivo_nombre || 'Abrir')}</a>` : '<span class="small text-body-secondary">—</span>') }],
      filters: [{ k: 'fase', options: [['', 'Todas las fases'], ...opts(FASES)] }, { k: 'estado', options: [['', 'Todos los estados'], ...opts(T_ENT)] }],
      acciones: (r, ed) => (ed ? `<button class="btn btn-sm btn-outline-secondary" data-act="subir" title="Subir documento"><i class="bi bi-upload"></i></button> <button class="btn btn-sm btn-outline-primary" data-act="calidad" title="Revisión de calidad"><i class="bi bi-patch-check"></i></button>` : '') },
    riesgos: { title: 'riesgo', newText: 'Nuevo riesgo', icon: 'bi-shield-exclamation', empty: 'Aún no hay riesgos. Identifícalos con su probabilidad, impacto y plan de respuesta.',
      columns: () => [{ label: 'Riesgo', main: true, html: (r) => `${r.tipo === 'oportunidad' ? '<i class="bi bi-stars text-success me-1" title="Oportunidad"></i>' : ''}${esc(r.descripcion)}<div class="small text-body-secondary fw-normal">${esc(r.categoria || '')}${r.responsable ? ` · ${esc(r.responsable)}` : ''}</div>` },
        { label: 'Nivel', html: (r) => nivelChip(r.probabilidad, r.impacto) }, { label: 'Residual', html: (r) => (r.prob_residual && r.imp_residual ? nivelChip(r.prob_residual, r.imp_residual) : '—') },
        { label: 'Estrategia', html: (r) => esc(r.estrategia) }, { label: 'Estado', html: (r) => chip(T_RIESGO, r.estado) }],
      filters: [{ k: 'estado', options: [['', 'Todos los estados'], ...opts(T_RIESGO)] }] },
    cambios: { title: 'solicitud de cambio', newText: 'Solicitar cambio', icon: 'bi-arrow-left-right', empty: 'Sin solicitudes de cambio. Todo cambio de alcance, tiempo o costo pasa por aquí.',
      columns: () => [{ label: 'Cambio', main: true, html: (r) => `${esc(r.titulo)}<div class="small text-body-secondary fw-normal">${day(r.fecha)}${r.solicitado_por ? ` · ${esc(r.solicitado_por)}` : ''}</div>` },
        { label: 'Impacto', html: (r) => `<span class="small">${r.impacto_dias ? `${r.impacto_dias > 0 ? '+' : ''}${r.impacto_dias} días` : ''}${r.impacto_dias && r.impacto_costo ? ' · ' : ''}${r.impacto_costo ? `${r.impacto_costo > 0 ? '+' : ''}${money(r.impacto_costo)}` : ''}${!r.impacto_dias && !r.impacto_costo ? '—' : ''}</span>` },
        { label: 'Estado', html: (r) => chip(T_CAMBIO, r.estado) + (r.decision_por ? `<div class="small text-body-secondary">${esc(r.decision_por)} · ${day(r.decision_en)}</div>` : '') }],
      filters: [{ k: 'estado', options: [['', 'Todos los estados'], ...opts(T_CAMBIO)] }],
      acciones: (r) => (window.DW?.me?.canManage && ['solicitado', 'en_analisis', 'aprobado'].includes(r.estado) ? `<button class="btn btn-sm btn-outline-primary" data-act="decidir">${r.estado === 'aprobado' ? 'Implementado' : 'Decidir'}</button>` : '') },
    auditorias: { title: 'auditoría', newText: 'Nueva auditoría', icon: 'bi-clipboard-check', empty: 'Sin auditorías. Programa revisiones de calidad, proceso o cumplimiento.',
      columns: () => [{ label: 'Auditoría', main: true, html: (r) => `${esc(r.tipo)}<div class="small text-body-secondary fw-normal">${day(r.fecha)}${r.auditor ? ` · ${esc(r.auditor)}` : ''}</div>` },
        { label: 'Calificación', html: (r) => (r.calificacion == null ? '—' : C.meter(r.calificacion, 100)) }, { label: 'Estado', html: (r) => chip(T_AUD, r.estado) }, { label: 'Hallazgos', html: (r) => `<span class="small">${esc((r.hallazgos || '—').slice(0, 90))}</span>` }] },
    lecciones: { title: 'lección aprendida', newText: 'Nueva lección', icon: 'bi-lightbulb', empty: 'Aún no hay lecciones aprendidas. Regístralas durante el proyecto, no solo al final.',
      columns: () => [{ label: 'Lección', main: true, html: (r) => `${r.tipo === 'acierto' ? '<i class="bi bi-hand-thumbs-up text-success me-1" title="Acierto"></i>' : '<i class="bi bi-arrow-repeat text-warning me-1" title="Mejora"></i>'}${esc(r.situacion)}<div class="small text-body-secondary fw-normal">${esc(r.recomendacion || r.aprendizaje || '')}</div>` },
        { label: 'Categoría', html: (r) => esc(r.categoria || '—') }, { label: 'Fase', html: (r) => esc(FASES[r.fase] || '—') }, { label: 'Fecha', html: (r) => day(r.fecha) }],
      filters: [{ k: 'tipo', options: [['', 'Aciertos y mejoras'], ['acierto', 'Aciertos'], ['mejora', 'Mejoras']] }] },
    beneficios: { title: 'beneficio', newText: 'Nuevo beneficio', icon: 'bi-graph-up-arrow', empty: 'Aún no hay beneficios. Define qué debe lograr el proyecto y mídelo después del cierre.',
      columns: () => [{ label: 'Beneficio', main: true, html: (r) => `${esc(r.nombre)}<div class="small text-body-secondary fw-normal">${esc(r.indicador || '')}${r.meta ? ` · meta ${esc(r.meta)}` : ''}</div>` },
        { label: 'Esperado', cls: 'text-end', html: (r) => (r.valor_esperado ? money(r.valor_esperado) : '—') }, { label: 'Real', cls: 'text-end', html: (r) => (r.valor_real ? money(r.valor_real) : esc(r.resultado || '—')) }, { label: 'Estado', html: (r) => chip(T_BEN, r.estado) }] },
    evaluaciones: { title: 'evaluación financiera', newText: 'Nueva evaluación', icon: 'bi-calculator', empty: 'Sin evaluaciones. Con la inversión, la tasa y los flujos por año se calculan VPN, TIR y payback.',
      columns: () => [{ label: 'Escenario', main: true, html: (r) => `${esc(r.nombre)}<div class="small text-body-secondary fw-normal">Inversión ${money(r.inversion)} · tasa ${String(r.tasa).replace('.', ',')}%</div>` },
        { label: 'VPN', cls: 'text-end', html: (r) => `<span class="${r.vpn >= 0 ? 'text-success' : 'text-danger'} fw-semibold">${money(r.vpn)}</span>` }, { label: 'TIR', html: (r) => (r.tir == null ? '—' : `${String(r.tir).replace('.', ',')}%`) },
        { label: 'Payback', html: (r) => (r.payback == null ? 'No se recupera' : `${String(r.payback).replace('.', ',')} años`) }, { label: 'B/C', html: (r) => ratio(r.beneficio_costo) }] },
  };

  // Tabla de una entidad: de un proyecto (fija proyecto_id) o de todo el portafolio (con columna de proyecto).
  async function tabla(el, ent, { proyectoId = null, editable = true, onChanged, extra = {} } = {}) {
    const [L, cat] = await Promise.all([lista(), todo()]);
    const d = DEF[ent], base = `/api/${BASE[ent]}`;
    const me = window.DW?.me || {};
    const algunoEditable = L.proyectos.some((p) => p.editable && !['cerrado', 'cancelado'].includes(p.estado));
    const ro = proyectoId ? !editable : !algunoEditable;
    const X = { cat, ...extra };
    const columnas = [...(proyectoId ? [] : [{ label: 'Proyecto', html: (r) => nombreP(L, r.proyecto_id) }]), ...d.columns(L)];
    const t = C.table({ el, base, entity: ent, title: d.title, newText: d.newText, readOnly: ro || me.business?.readOnly, canDelete: !ro, emptyIcon: d.icon, empty: d.empty,
      fields: CAMPOS[ent](L, X).filter((f) => !(proyectoId && f.k === 'proyecto_id')), columns: columnas, filters: d.filters,
      fixed: proyectoId ? { proyecto_id: proyectoId } : undefined,
      defaults: () => ({ proyecto_id: proyectoId || '' }),
      rowActions: d.acciones ? (r) => d.acciones(r, proyectoId ? editable : !!L.proyectos.find((p) => p.id === r.proyecto_id)?.editable) : undefined,
      onAction: (a, r) => accion(a, r, () => { t.load(); onChanged?.(); }),
      onChanged });
    // En modo solo lectura de la tabla, abrir la fila lleva a la ficha del proyecto
    if (ro) el.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-id]'); if (tr && !e.target.closest('a,button')) { const r = t.rows().find((x) => String(x.id) === tr.dataset.id); if (r && !proyectoId) location.href = `/staff/proyectos.html#p=${r.proyecto_id}`; } });
    await t.load();
    return t;
  }

  // Acciones de fila: subir documento, revisión de calidad, decidir un cambio
  async function accion(a, r, listo) {
    if (a === 'solicitar') { try { const x = await api(`/api/oficina/ordenes/${r.id}/solicitar`, { method: 'POST' }); toast(x.estado === 'aprobada' ? 'Orden aprobada (no supera el umbral de la PMO)' : 'Enviada a la Central de aprobaciones'); listo(); } catch (x) { toast(x.message, false); } return; }
    if (a === 'ejecutar' || a === 'completar') { try { await api(`/api/oficina/ordenes/${r.id}/avanzar`, { method: 'POST', body: { estado: a === 'ejecutar' ? 'en_ejecucion' : 'completada' } }); toast(a === 'ejecutar' ? 'Orden en ejecución' : 'Orden cerrada'); listo(); } catch (x) { toast(x.message, false); } return; }
    if (a === 'anular') {
      const { el, m } = modal(`<form><div class="modal-header border-0 pb-0"><h2 class="modal-title h5">Anular ${esc(r.numero)}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div><div class="modal-body"><textarea class="form-control" name="nota" rows="3" required placeholder="¿Por qué se anula?"></textarea><div class="small text-danger mt-2" data-err></div></div><div class="modal-footer border-0 pt-0"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancelar</button><button class="btn btn-danger">Anular orden</button></div></form>`);
      el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); try { await api(`/api/oficina/ordenes/${r.id}/avanzar`, { method: 'POST', body: { estado: 'anulada', nota: e.target.nota.value } }); m.hide(); toast('Orden anulada'); listo(); } catch (x) { el.querySelector('[data-err]').textContent = x.message; } };
      return;
    }
    if (a === 'imprimirOrden') return imprimirOrden(r);
    if (a === 'subir') {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx,.pptx';
      inp.onchange = async () => {
        const f = inp.files[0]; if (!f) return;
        if (f.size > 10 * 1048576) return toast('El archivo pesa más de 10 MB', false);
        const res = await fetch(`/api/ejecucion/entregables/${r.id}/archivo?nombre=${encodeURIComponent(f.name)}`, { method: 'POST', credentials: 'same-origin', headers: { 'x-app': '1', 'content-type': f.type || 'application/octet-stream' }, body: f });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) return toast(d.error || 'No se pudo subir', false);
        toast('Documento guardado'); listo();
      };
      inp.click();
    }
    if (a === 'calidad') {
      const { el, m } = modal(`<form><div class="modal-header border-0 pb-0"><h2 class="modal-title h5">Revisión de calidad</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div>
        <div class="modal-body"><p class="fw-semibold mb-1">${esc(r.nombre)}</p><p class="small text-body-secondary" style="white-space:pre-wrap">${esc(r.criterios || 'Sin criterios de aceptación: edita el entregable para agregarlos.')}</p>
        <div class="d-flex gap-3 mb-2"><label class="form-check"><input class="form-check-input" type="radio" name="cal" value="cumple" ${r.calidad === 'cumple' ? 'checked' : ''}> Cumple</label>
        <label class="form-check"><input class="form-check-input" type="radio" name="cal" value="no_cumple" ${r.calidad === 'no_cumple' ? 'checked' : ''}> No cumple</label>
        <label class="form-check"><input class="form-check-input" type="radio" name="cal" value="sin_revisar" ${r.calidad === 'sin_revisar' ? 'checked' : ''}> Sin revisar</label></div>
        <textarea class="form-control mb-2" name="nota" rows="3" placeholder="Observaciones (obligatorias si no cumple)">${esc(r.calidad_nota || '')}</textarea>
        <label class="form-check"><input class="form-check-input" type="checkbox" name="aprobar" checked> Si cumple, aprobar el entregable</label><div class="small text-danger mt-2" data-err></div></div>
        <div class="modal-footer border-0 pt-0"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancelar</button><button class="btn btn-primary">Guardar revisión</button></div></form>`);
      el.querySelector('form').onsubmit = async (e) => {
        e.preventDefault(); const f = e.target;
        try { await api(`/api/ejecucion/entregables/${r.id}/calidad`, { method: 'POST', body: { calidad: f.cal.value, nota: f.nota.value, aprobar: f.aprobar.checked } }); m.hide(); toast('Revisión guardada'); listo(); } catch (x) { el.querySelector('[data-err]').textContent = x.message; }
      };
    }
    if (a === 'decidir') {
      const impl = r.estado === 'aprobado';
      const { el, m } = modal(`<form><div class="modal-header border-0 pb-0"><h2 class="modal-title h5">${impl ? 'Marcar como implementado' : 'Decidir el cambio'}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div>
        <div class="modal-body"><p class="fw-semibold mb-1">${esc(r.titulo)}</p><p class="small text-body-secondary">${esc(r.descripcion || '')}</p>
        ${impl ? '<input type="hidden" name="d" value="implementado">' : `<div class="d-flex gap-3 mb-2"><label class="form-check"><input class="form-check-input" type="radio" name="d" value="aprobado" checked> Aprobar</label><label class="form-check"><input class="form-check-input" type="radio" name="d" value="rechazado"> Rechazar</label></div>
        ${r.impacto_dias || r.impacto_costo ? `<label class="form-check mb-2"><input class="form-check-input" type="checkbox" name="aplicar" checked> Al aprobar, sumar el impacto al proyecto (${r.impacto_dias ? `${r.impacto_dias} días a la fecha de fin` : ''}${r.impacto_dias && r.impacto_costo ? ' y ' : ''}${r.impacto_costo ? `${money(r.impacto_costo)} al presupuesto` : ''})</label>` : ''}`}
        <textarea class="form-control" name="nota" rows="2" placeholder="Nota de la decisión (obligatoria si se rechaza)"></textarea><div class="small text-danger mt-2" data-err></div></div>
        <div class="modal-footer border-0 pt-0"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancelar</button><button class="btn btn-primary">Guardar</button></div></form>`);
      el.querySelector('form').onsubmit = async (e) => {
        e.preventDefault(); const f = e.target;
        try { await api(`/api/control/cambios/${r.id}/decidir`, { method: 'POST', body: { decision: f.d.value, nota: f.nota.value, aplicar: !!f.aplicar?.checked } }); m.hide(); toast('Decisión guardada'); listo(); } catch (x) { el.querySelector('[data-err]').textContent = x.message; }
      };
    }
  }

  // ---------- Gantt (HTML, sin librerías) ----------
  // Gantt interactivo (public/js/pages/gantt.js): mover, estirar, avance y dependencias arrastrando
  function gantt(el, tareas, opts = {}) { return window.PMGantt(el, tareas, opts); }

  // ---------- matriz de riesgos 5×5 (filas: impacto 5→1; columnas: probabilidad 1→5) ----------
  function matriz(el, m) {
    const color = (p, i) => { const n = p * i; return n >= 15 ? '#dc2626' : n >= 8 ? '#d97706' : '#16a34a'; };
    let h = '';
    for (let r = 0; r < 5; r++) {
      const imp = 5 - r;
      h += `<div class="l">${imp}</div>` + [1, 2, 3, 4, 5].map((p) => `<div class="c" style="background:${color(p, imp)};opacity:${m[r][p - 1] ? 1 : 0.35}" title="Probabilidad ${p} · Impacto ${imp}: ${m[r][p - 1]} riesgo(s)">${m[r][p - 1] || ''}</div>`).join('');
    }
    h += '<div></div>' + [1, 2, 3, 4, 5].map((p) => `<div class="l">${p}</div>`).join('');
    el.innerHTML = `<div class="d-flex gap-2 align-items-center"><div class="small text-body-secondary" style="writing-mode:vertical-rl;transform:rotate(180deg)">Impacto</div><div class="flex-grow-1"><div class="pm-mat">${h}</div><div class="small text-body-secondary text-center mt-1" style="max-width:420px">Probabilidad</div></div></div>
      <div class="small text-body-secondary mt-2"><span class="badge text-bg-danger">Alto ≥ 15</span> <span class="badge text-bg-warning">Medio 8–14</span> <span class="badge text-bg-success">Bajo &lt; 8</span> · solo amenazas abiertas</div>`;
  }

  const matrizDe = (riesgos) => { const m = Array.from({ length: 5 }, () => Array(5).fill(0)); for (const x of riesgos) if (x.estado !== 'cerrado' && x.tipo !== 'oportunidad') m[5 - x.impacto][x.probabilidad - 1]++; return m; };

  // Alertas y sugerencias (dashboard y páginas de los bloques)
  const alertasHtml = (al) => (al.length ? al.map((a) => `<a class="pm-al ${a.nivel}" href="${esc(a.ruta)}"><i class="bi ${esc(a.icono)}"></i><span>${esc(a.texto)}</span></a>`).join('') : '<p class="small text-body-secondary mb-0"><i class="bi bi-check2-circle text-success me-1"></i>Nada urgente por ahora.</p>');
  const sugerenciasHtml = (s) => s.map((x) => `<a class="pm-sug text-decoration-none text-body" href="${esc(x.ruta)}"><i class="bi ${esc(x.icono)} fs-5" style="color:var(--dw-p)"></i><span>${esc(x.texto)}</span></a>`).join('');

  // ---------- formulario del proyecto ----------
  // Nuevo / editar proyecto: modal grande con pestañas como el programa original
  //   1 Proyecto (plataforma, PM, nombre, descripción, objetivos) · 2 Objetivo estratégico · 3 Tipo de inversión · 4 Método, costo y tiempo
  const ESTRATEGIAS = [['Fortalecer', 'No genera ingresos futuros directos, pero es vital para mitigar riesgos y mejorar operaciones.', 'bi-shield-check', '#64748b'],
    ['Crecer', 'Fortalece el portafolio generando ingresos adicionales y valor a largo plazo.', 'bi-graph-up-arrow', '#16a34a'],
    ['Transformar', 'Innovación radical que transforma el negocio y crea nuevo valor (proyectos H2 y H3).', 'bi-stars', '#556B2F']];
  const PONDERACION = [['Tiempo 30 % · Costo 30 % · Método 40 %', 30, 30, 40], ['Tiempo 100 %', 100, 0, 0], ['Costo 100 %', 0, 100, 0], ['Método 100 %', 0, 0, 100],
    ['Tiempo 50 % · Costo 50 %', 50, 50, 0], ['Tiempo 40 % · Método 60 %', 40, 0, 60], ['Costo 60 % · Método 40 %', 0, 60, 40], ['Ninguno (no se califica)', 0, 0, 0]];
  async function modalProyecto(row) {
    const [cat, gente, me] = await Promise.all([todo(), personas(), DW.ready]);
    const v = row ? { ...row } : {};
    const yo = me?.user?.id;
    const TABS = [['p', '1. Proyecto', 'bi-kanban'], ['e', '2. Objetivo estratégico', 'bi-bullseye'], ['i', '3. Tipo de inversión', 'bi-piggy-bank'], ['m', '4. Método, costo y tiempo', 'bi-sliders']];
    const pondAct = PONDERACION.findIndex(([, t, c, m]) => row && t === (row.peso_tiempo || 0) && c === (row.peso_costo || 0) && m === (row.peso_metodo || 0));
    const sel = (k, arr) => `<select class="form-select" name="${k}"><option value="">Seleccione…</option>${(arr || []).filter((x) => x.activo !== 0).map((x) => `<option value="${x.id}" ${String(v[k] ?? '') === String(x.id) ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select>`;
    const area = (k, label, req, rows = 8) => `<label class="form-label fw-semibold">${label}${req ? ' <span class="text-danger">*</span>' : ''}</label><textarea class="form-control" name="${k}" rows="${rows}" ${req ? 'required' : ''}>${esc(v[k] ?? '')}</textarea>`;
    const inp = (k, label, { req = false, type = 'text', ph = '' } = {}) => `<label class="form-label fw-semibold">${label}${req ? ' <span class="text-danger">*</span>' : ''}</label><input type="${type}" class="form-control" name="${k}" value="${esc(v[k] ?? '')}" placeholder="${ph}" ${type === 'number' ? 'min="0" step="1"' : ''}>`;
    const pmsSel = row ? '' : `<label class="form-label fw-semibold">Seleccionar PM <span class="text-body-secondary fw-normal small">(puede tener varios)</span></label>
      <div class="dropdown"><button type="button" class="form-select text-start" data-bs-toggle="dropdown" data-bs-auto-close="outside" aria-expanded="false" data-pmtxt>Seleccionar PM</button>
      <div class="dropdown-menu w-100 p-2" style="max-height:260px;overflow:auto">${gente.map((p) => `<label class="dropdown-item d-flex gap-2 align-items-center rounded"><input type="checkbox" class="form-check-input m-0" name="pms" value="${esc(p.id)}" ${p.id === yo ? 'checked' : ''}>${esc(p.nombre)}</label>`).join('') || '<span class="small text-body-secondary px-2">Quien crea el proyecto queda como PM.</span>'}</div></div>`;
    const { el, m } = modal(`<form novalidate class="d-flex flex-column" style="max-height:100%;min-height:0">
      <div class="modal-header d-flex flex-column align-items-stretch p-4 pb-0">
        <div class="d-flex justify-content-between align-items-center w-100 mb-3"><h2 class="modal-title fs-4 fw-bold mb-0">${row ? `Editar ${esc(row.codigo)}` : 'Crear nuevo proyecto'}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div>
        <ul class="nav nav-tabs nav-justified w-100" role="tablist" style="margin-bottom:-1px">${TABS.map(([k, l, i], n) => `<li class="nav-item" role="presentation"><button type="button" class="nav-link w-100 ${n ? '' : 'active'}" data-tab="${k}" role="tab"><i class="bi ${i} me-1"></i>${l}</button></li>`).join('')}</ul></div>
      <div class="modal-body p-4" style="overflow-y:auto;min-height:460px">
        <div data-pane="p"><h3 class="h5 mb-4 text-primary">Información inicial del proyecto</h3>
          <div class="row g-3 mb-3"><div class="col-md-4"><label class="form-label fw-semibold">Plataforma <span class="text-danger">*</span></label>${sel('plataforma_id', cat.plataforma)}</div>
            <div class="col-md-4">${pmsSel || `<label class="form-label fw-semibold">Área</label>${sel('area_id', cat.area)}`}</div>
            <div class="col-md-4">${pmsSel ? `<label class="form-label fw-semibold">Área</label>${sel('area_id', cat.area)}` : inp('codigo', 'Código')}</div></div>
          <div class="row g-3 mb-3"><div class="col-md-${row ? 12 : 9}">${inp('nombre', 'Nombre del proyecto', { req: true })}</div>${row ? '' : `<div class="col-md-3">${inp('codigo', 'Código', { ph: 'Se asigna solo' })}</div>`}</div>
          <div class="row g-3 mb-3"><div class="col-md-6">${area('descripcion', 'Descripción corta', true)}</div><div class="col-md-6">${area('objetivo_general', 'Objetivo general', true)}</div></div>
          <div class="row g-3 mb-3"><div class="col-md-12">${area('objetivos_especificos', 'Objetivos específicos', false, 6)}</div></div>
          <div class="row g-3"><div class="col-md-3">${inp('fecha_inicio', 'Inicio', { type: 'date' })}</div><div class="col-md-3">${inp('fecha_fin', 'Fin', { type: 'date' })}</div>
            <div class="col-md-3">${inp('presupuesto', 'Presupuesto', { type: 'number' })}</div><div class="col-md-3">${inp('sponsor', 'Sponsor')}</div>
</div></div>
        <div data-pane="e" hidden><h3 class="h5 mb-4 text-primary">Objetivo estratégico: ¿qué busca el proyecto?</h3><div class="row g-4">${ESTRATEGIAS.map(([n, d, i, col]) => `<div class="col-md-4"><label class="card h-100 p-4 shadow-sm" style="cursor:pointer;border-top:5px solid ${col}">
          <div class="d-flex align-items-center gap-2"><input class="form-check-input m-0" type="radio" name="distribucion" value="${n}" ${v.distribucion === n ? 'checked' : ''}><i class="bi ${i} fs-3" style="color:${col}"></i><b class="fs-5">${n}</b></div><p class="text-body-secondary mt-3 mb-0">${d}</p></label></div>`).join('')}</div></div>
        <div data-pane="i" hidden><h3 class="h5 mb-4 text-primary">Clasificación por tipo de inversión</h3><div class="row row-cols-1 row-cols-md-2 g-4">${(cat.tipo_inversion || []).filter((x) => x.activo !== 0).map((x) => `<div class="col"><label class="card h-100 p-4 shadow-sm" style="cursor:pointer">
          <div class="d-flex align-items-center gap-2"><input class="form-check-input m-0" type="radio" name="tipo_inversion_id" value="${x.id}" ${String(v.tipo_inversion_id) === String(x.id) ? 'checked' : ''}><i class="bi bi-piggy-bank fs-4 text-primary"></i><b class="fs-6">${esc(x.nombre)}</b></div>${x.detalle ? `<p class="text-body-secondary mt-3 mb-0">${esc(x.detalle)}</p>` : ''}</label></div>`).join('')}</div></div>
        <div data-pane="m" hidden><h3 class="h5 mb-2 text-primary">Ponderación: con qué se califica al PM</h3><p class="small text-body-secondary mb-4">El desempeño del proyecto (y del PM) se mide con estos pesos de tiempo, costo y método.</p>
          <div class="table-responsive"><table class="table table-bordered table-striped table-hover align-middle"><thead class="table-light"><tr><th style="width:48px"></th><th>Tipo de medición</th><th class="text-center">Tiempo</th><th class="text-center">Costo</th><th class="text-center">Método</th><th class="text-center">Total</th></tr></thead>
          <tbody>${PONDERACION.map(([n, t, c, mm], k) => `<tr style="cursor:pointer" data-pond="${k}"><td class="text-center"><input class="form-check-input" type="radio" name="pond" value="${k}" ${k === pondAct ? 'checked' : ''} aria-label="${esc(n)}"></td><td class="fw-semibold">${n}</td>${[t, c, mm].map((x) => `<td class="text-center">${x ? `${x}%` : '—'}</td>`).join('')}<td class="text-center">${t + c + mm}%</td></tr>`).join('')}</tbody></table></div></div>
      </div>
      <div class="modal-footer d-flex flex-column align-items-stretch p-3 bg-body-tertiary">
        <div class="alert alert-info text-center mb-2 py-2 small" role="alert"><i class="bi bi-exclamation-circle-fill me-2"></i>Llena cada pestaña antes de ${row ? 'guardar' : 'enviar el proyecto'}. <span class="text-danger fw-semibold" data-err></span></div>
        <div class="d-flex gap-2"><button type="button" class="btn btn-light" data-prev>Anterior</button><button type="button" class="btn btn-outline-primary" data-next>Siguiente</button>
          <button class="btn btn-primary btn-lg flex-grow-1 shadow-sm" data-ok><i class="bi bi-send-fill me-2"></i>${row ? 'Guardar cambios' : 'Enviar proyecto'}</button></div></div></form>`, { size: 'modal-xl pm-modal-proy' });
    const pmTxt = () => { const b = el.querySelector('[data-pmtxt]'); if (!b) return; const n = [...el.querySelectorAll('[name=pms]:checked')].map((x) => x.parentElement.textContent.trim()); b.textContent = n.length ? n.join(', ') : 'Seleccionar PM'; };
    el.addEventListener('change', (e) => { if (e.target.name === 'pms') pmTxt(); }); pmTxt();
    const f = el.querySelector('form');
    let tab = 'p';
    const ir = (k) => { tab = k; el.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === k)); el.querySelectorAll('[data-pane]').forEach((x) => { x.hidden = x.dataset.pane !== k; });
      const n = TABS.findIndex(([x]) => x === k); el.querySelector('[data-prev]').hidden = n === 0; el.querySelector('[data-next]').hidden = n === TABS.length - 1; };
    ir('p');
    el.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => ir(b.dataset.tab));
    const paso = (d) => ir(TABS[Math.max(0, Math.min(TABS.length - 1, TABS.findIndex(([x]) => x === tab) + d))][0]);
    el.querySelector('[data-prev]').onclick = () => paso(-1);
    el.querySelector('[data-next]').onclick = () => paso(1);
    el.querySelectorAll('[data-pond]').forEach((tr) => tr.onclick = () => { tr.querySelector('input').checked = true; });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const err = el.querySelector('[data-err]'); err.textContent = '';
      const falta = [['p', !f.plataforma_id.value, 'la plataforma'], ['p', !f.nombre.value.trim(), 'el nombre'], ['p', !f.descripcion.value.trim(), 'la descripción'], ['p', !f.objetivo_general.value.trim(), 'el objetivo general'],
        ['e', !f.querySelector('[name=distribucion]:checked'), 'el objetivo estratégico'], ['i', !f.querySelector('[name=tipo_inversion_id]:checked'), 'el tipo de inversión'], ['m', !f.querySelector('[name=pond]:checked'), 'la ponderación de método, costo y tiempo']].find(([, x]) => x);
      if (falta) { ir(falta[0]); err.textContent = `Falta ${falta[2]}.`; return; }
      const [, t, c, mm] = PONDERACION[Number(f.querySelector('[name=pond]:checked').value)];
      const num = (x) => (x === '' ? null : Number(x));
      const body = { plataforma_id: num(f.plataforma_id.value), area_id: num(f.area_id.value), nombre: f.nombre.value.trim(), descripcion: f.descripcion.value.trim(), objetivo_general: f.objetivo_general.value.trim(),
        objetivos_especificos: f.objetivos_especificos.value.trim(), fecha_inicio: f.fecha_inicio.value || null, fecha_fin: f.fecha_fin.value || null, presupuesto: num(f.presupuesto.value), sponsor: f.sponsor.value.trim() || null,
        distribucion: f.querySelector('[name=distribucion]:checked').value, tipo_inversion_id: Number(f.querySelector('[name=tipo_inversion_id]:checked').value),
        peso_tiempo: t, peso_costo: c, peso_metodo: mm };
      if (f.codigo.value.trim() || row) body.codigo = f.codigo.value.trim();
      if (!row) Object.assign(body, { estado: 'propuesta', fase: 'inicio', pms: [...f.querySelectorAll('[name=pms]:checked')].map((x) => x.value) });
      try {
        const r = await api(row ? `/api/proyectos/proyectos/${row.id}` : '/api/proyectos/proyectos', { method: row ? 'PATCH' : 'POST', body });
        m.hide(); toast(row ? 'Guardado' : `Proyecto ${r.codigo || ''} creado`); await lista(true);
        if (!row && ['externo', 'ambos'].includes(cat.docs?.modo)) await carpetaExterna(r.id, cat.docs);
        done(row ? row.id : r.id);
      } catch (x) { err.textContent = x.message; }
    };
    let done; const res = new Promise((ok) => { done = ok; });
    el.addEventListener('hidden.bs.modal', () => done(null), { once: true });
    return res;
  }

  // Documentos en una fuente externa (Drive, OneDrive…): al crear el proyecto se abre la carpeta principal para crear la del proyecto y se guarda su enlace
  const PROV_DOCS = { drive: 'Google Drive', docs: 'Google Docs', onedrive: 'OneDrive', sharepoint: 'SharePoint', otro: 'la carpeta externa' };
  async function carpetaExterna(id, docs) {
    const p = (await api(`/api/proyectos/${id}/ficha`)).proyecto;
    const prov = PROV_DOCS[docs.proveedor] || PROV_DOCS.otro, nombre = `${p.codigo} - ${p.nombre}`;
    const { el, m } = modal(`<form><div class="modal-header"><h2 class="modal-title h5"><i class="bi bi-folder2-open me-1"></i>Carpeta del proyecto en ${esc(prov)}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div>
      <div class="modal-body"><p>Los documentos de los proyectos se manejan en <b>${esc(prov)}</b>. Crea allí la carpeta del proyecto con subcarpetas por etapa (Ideación, Factibilidad, Desarrollo, Cierre) y pega aquí su enlace.</p>
        <div class="mb-3"><label class="form-label fw-semibold">Nombre sugerido</label><div class="input-group"><input class="form-control" value="${esc(nombre)}" readonly data-nom><button type="button" class="btn btn-outline-secondary" data-copiar><i class="bi bi-clipboard"></i> Copiar</button></div></div>
        ${docs.raiz ? `<a class="btn btn-primary mb-3" href="${esc(docs.raiz)}" target="_blank" rel="noopener"><i class="bi bi-box-arrow-up-right me-1"></i>Abrir la carpeta principal en ${esc(prov)}</a>` : '<p class="small text-warning-emphasis">La PMO aún no puso el enlace de la carpeta principal (Oficina PMO → Tipo de PMO).</p>'}
        <label class="form-label fw-semibold">Enlace de la carpeta del proyecto</label><input class="form-control" type="url" name="enlace" placeholder="https://…" required><div class="small text-danger mt-2" data-err></div></div>
      <div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Después</button><button class="btn btn-primary">Guardar enlace</button></div></form>`);
    el.querySelector('[data-copiar]').onclick = () => { navigator.clipboard?.writeText(nombre); toast('Nombre copiado'); };
    el.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      try { await api(`/api/proyectos/proyectos/${id}`, { method: 'PATCH', body: { enlace_doc: e.target.enlace.value.trim() } }); toast('Enlace guardado'); m.hide(); } catch (x) { el.querySelector('[data-err]').textContent = x.message; }
    };
    return new Promise((ok) => el.addEventListener('hidden.bs.modal', ok, { once: true }));
  }

  async function formProyecto(row, { alcance = false } = {}) {
    if (!alcance) return modalProyecto(row);
    const cat = await todo();
    const fields = alcance ? [
      { k: 'alcance', label: 'Alcance del proyecto', type: 'long' }, { k: 'incluye', label: 'Incluye', type: 'long' }, { k: 'excluye', label: 'No incluye (exclusiones)', type: 'long' },
      { k: 'supuestos', label: 'Supuestos', type: 'long' }, { k: 'restricciones', label: 'Restricciones', type: 'long' }, { k: 'criterios_exito', label: 'Criterios de éxito', type: 'long' }]
      : [{ k: 'codigo', label: 'Código', required: true, placeholder: 'PRY-001' }, { k: 'nombre', label: 'Nombre del proyecto', required: true },
        { k: 'fecha_inicio', label: 'Inicio', type: 'date' }, { k: 'fecha_fin', label: 'Fin', type: 'date' }, { k: 'presupuesto', label: 'Presupuesto total', type: 'money' },
        { k: 'sponsor', label: 'Sponsor' }, { k: 'cliente', label: 'Cliente o área usuaria' },
        { k: 'objetivo_id', label: 'Objetivo estratégico', type: 'select', options: catOpts(cat.objetivos) }, { k: 'portafolio_id', label: 'Portafolio', type: 'select', options: catOpts(cat.portafolios) },
        { k: 'programa_id', label: 'Programa', type: 'select', options: catOpts(cat.programas) }, { k: 'plataforma_id', label: 'Plataforma', type: 'select', options: catOpts(cat.plataforma) },
        { k: 'area_id', label: 'Área', type: 'select', options: catOpts(cat.area) }, { k: 'tipo_inversion_id', label: 'Tipo de inversión', type: 'select', options: catOpts(cat.tipo_inversion) },
        { k: 'distribucion', label: 'Distribución estratégica', type: 'select', options: [['', '—'], ['Fortalecer', 'Fortalecer'], ['Crecer', 'Crecer'], ['Transformar', 'Transformar']] }, { k: 'enlace_doc', label: 'Enlace al documento del proyecto', type: 'url', placeholder: 'https://' },
        { k: 'peso_tiempo', label: 'Peso del tiempo %', type: 'int', default: 40 }, { k: 'peso_costo', label: 'Peso del costo %', type: 'int', default: 40 }, { k: 'peso_metodo', label: 'Peso del método %', type: 'int', default: 20 },
        { k: 'descripcion', label: 'Descripción', type: 'long' }, { k: 'objetivo_general', label: 'Objetivo general', type: 'long' }, { k: 'objetivos_especificos', label: 'Objetivos específicos', type: 'long' }];
    const out = await C.form({ title: alcance ? 'Alcance del proyecto' : row ? `Editar ${row.codigo}` : 'Nuevo proyecto', fields, values: row ? { ...row } : {}, base: '/api/proyectos' });
    if (!out) return null;
    try {
      const r = await api(row ? `/api/proyectos/proyectos/${row.id}` : '/api/proyectos/proyectos', { method: row ? 'PATCH' : 'POST', body: row ? out : { ...out, estado: 'propuesta', fase: 'inicio' } });
      toast(row ? 'Guardado' : 'Proyecto creado'); await lista(true);
      return row ? row.id : r.id;
    } catch (x) { toast(x.message, false); return null; }
  }

  // PM del proyecto (varios)
  async function editarPMs(f, listo) {
    const gente = await personas();
    const ids = new Set(f.pms.map((p) => p.id));
    const { el, m } = modal(`<form><div class="modal-header border-0 pb-0"><h2 class="modal-title h5">PM de ${esc(f.proyecto.codigo)}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div>
      <div class="modal-body"><p class="small text-body-secondary">Un proyecto puede tener varios PM. Cada PM edita el proyecto y puede sumar a otro PM. ¿Falta alguien? Invítalo desde Equipo.</p>
      <div class="list-group">${gente.map((p) => `<label class="list-group-item d-flex gap-2 align-items-center"><input class="form-check-input m-0" type="checkbox" value="${esc(p.id)}" ${ids.has(p.id) ? 'checked' : ''}><span>${esc(p.nombre)}<span class="small text-body-secondary d-block">${esc(p.email)} · ${esc(p.role)}</span></span></label>`).join('')}</div>
      <div class="small text-danger mt-2" data-err></div></div>
      <div class="modal-footer border-0 pt-0"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancelar</button><button class="btn btn-primary">Guardar</button></div></form>`);
    el.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      const sel = [...el.querySelectorAll('input:checked')].map((x) => x.value);
      try { await api(`/api/proyectos/${f.proyecto.id}/pms`, { method: 'PUT', body: { user_ids: sel } }); m.hide(); toast('PM actualizados'); await lista(true); listo(); } catch (x) { el.querySelector('[data-err]').textContent = x.message; }
    };
  }

  // Acta de cierre
  async function actaCierre(f, listo) {
    const p = f.proyecto;
    const out = await C.form({ title: `Acta de cierre · ${p.codigo}`, values: { cierre_fecha: p.cierre_fecha || C.todayCo(), ...p }, base: '/api/cierre', okText: window.DW?.me?.canManage ? 'Cerrar el proyecto' : 'Guardar el acta',
      fields: [{ k: 'cierre_fecha', label: 'Fecha de cierre', type: 'date' }, { k: 'cierre_aceptado_por', label: 'Aceptado por (sponsor o cliente)' },
        { k: 'cierre_cumplimiento', label: 'Cumplimiento de objetivos %', type: 'int' }, { k: 'cierre_satisfaccion', label: 'Satisfacción del cliente %', type: 'int' },
        { k: 'cierre_resultado', label: 'Resultado del proyecto', type: 'long', required: true }] });
    if (!out) return;
    try { const r = await api(`/api/cierre/cerrar/${p.id}`, { method: 'POST', body: out }); toast(r.estado === 'cerrado' ? 'Proyecto cerrado' : 'Acta guardada: un administrador debe cerrarlo'); await lista(true); listo(); } catch (x) { toast(x.message, false); }
  }

  // ---------- informe imprimible (PDF desde el navegador) ----------
  function informe(f) {
    const p = f.proyecto, i = f.ind || {};
    const w = window.open('', '_blank');
    if (!w) return toast('Permite las ventanas emergentes para ver el informe', false);
    const fila = (a, b) => `<tr><th>${esc(a)}</th><td>${b}</td></tr>`;
    const lst = (arr, f2) => (arr.length ? `<ul>${arr.map(f2).join('')}</ul>` : '<p class="m">—</p>');
    w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Informe ${esc(p.codigo)}</title><style>
      body{font-family:system-ui,Segoe UI,Roboto,sans-serif;color:#1f2937;margin:32px;font-size:13px}h1{font-size:22px;margin:0}h2{font-size:15px;margin:22px 0 6px;border-bottom:2px solid #4f46e5;padding-bottom:3px;color:#3730a3}
      .m{color:#6b7280}table{border-collapse:collapse;width:100%}th,td{border:1px solid #e5e7eb;padding:5px 8px;text-align:left;vertical-align:top}th{background:#f3f4f6;width:32%}
      .k{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px}.k div{border:1px solid #e5e7eb;border-radius:10px;padding:8px}.k b{display:block;font-size:18px}
      ul{margin:4px 0;padding-left:18px}@media print{body{margin:12mm}}</style></head><body>
      <p class="m">${esc(window.DW?.me?.business?.name || '')} · Informe del proyecto · ${esc(C.day(C.todayCo()))}</p><h1>${esc(p.codigo)} · ${esc(p.nombre)}</h1>
      <p class="m">${esc(ESTADOS[p.estado]?.[0] || p.estado)} · fase ${esc(FASES[p.fase] || p.fase)} · PM: ${esc(f.pms.map((x) => x.nombre).join(', ') || '—')}</p>
      <div class="k"><div>Salud<b>${i.salud ?? '—'}%</b></div><div>Avance real / plan<b>${pct(i.avance_real)} / ${pct(i.avance_plan)}</b></div><div>Ejecutado / presupuesto<b>${money(i.ac)} / ${money(i.bac)}</b></div><div>SPI · CPI<b>${ratio(i.spi)} · ${ratio(i.cpi)}</b></div></div>
      <h2>Datos generales</h2><table>${fila('Sponsor', esc(p.sponsor || '—'))}${fila('Fechas', `${day(p.fecha_inicio)} → ${day(p.fecha_fin)}`)}${fila('Objetivo estratégico', esc(p.objetivo || '—'))}${fila('Portafolio / programa', esc([p.portafolio, p.programa].filter(Boolean).join(' / ') || '—'))}${fila('Objetivo general', esc(p.objetivo_general || '—'))}${fila('Alcance', esc(p.alcance || '—'))}${fila('Exclusiones', esc(p.excluye || '—'))}</table>
      <h2>Cronograma (${f.tareas.length} tareas)</h2>${lst(f.tareas.filter((t) => t.hito || (t.fin && t.fin < C.todayCo() && t.estado !== 'hecha')), (t) => `<li>${t.hito ? '◆ ' : '⚠ '}${esc(t.nombre)} · ${day(t.fin)} · ${t.estado === 'hecha' ? 100 : t.avance}%</li>`)}
      <h2>Riesgos abiertos</h2>${lst(f.riesgos.filter((r) => r.estado !== 'cerrado'), (r) => `<li><b>${nivel(r.probabilidad, r.impacto)[0]}</b> · ${esc(r.descripcion)} — ${esc(r.estrategia)}: ${esc(r.plan || '')}</li>`)}
      <h2>Cambios</h2>${lst(f.cambios, (k) => `<li>${esc(k.titulo)} · ${esc(T_CAMBIO[k.estado]?.[0] || k.estado)}</li>`)}
      <h2>Entregables (${f.ind?.aprobados || 0} de ${f.ind?.entregables || 0} aprobados)</h2>${lst(f.entregables.filter((e) => e.estado !== 'no_aplica'), (e) => `<li>${esc(FASES[e.fase])}: ${esc(e.nombre)} · ${esc(T_ENT[e.estado]?.[0])}</li>`)}
      ${p.cierre_resultado ? `<h2>Cierre</h2><table>${fila('Resultado', esc(p.cierre_resultado))}${fila('Cumplimiento', pct(p.cierre_cumplimiento))}${fila('Satisfacción', pct(p.cierre_satisfaccion))}${fila('Aceptado por', esc(p.cierre_aceptado_por || '—'))}</table>` : ''}
      ${f.lecciones.length ? `<h2>Lecciones aprendidas</h2>${lst(f.lecciones, (l) => `<li>${esc(l.situacion)}${l.recomendacion ? ` → ${esc(l.recomendacion)}` : ''}</li>`)}` : ''}
      <script>setTimeout(()=>print(),300)<\/script></body></html>`);
    w.document.close();
  }

  // ---------- ficha 360 ----------
  async function ficha(host, id, { volver } = {}) {
    const V = await viz();
    const me = window.DW?.me || {};
    const activos = new Set(me.modules.map((m) => m.id));
    let tab = new URLSearchParams(location.hash.slice(1)).get('t') || 'resumen';
    host.innerHTML = '<div data-sk></div>'; V?.esqueleto(host.querySelector('[data-sk]'), 4);
    let f;
    try { f = await api(`/api/proyectos/${id}/ficha`); } catch (x) { host.innerHTML = `<div class="dw-card text-danger">${esc(x.message)}</div>`; return; }
    const p = f.proyecto, i = f.ind || {}, ed = f.editable && !me.business?.readOnly;
    const recargar = () => ficha(host, id, { volver });
    const TABS = [['resumen', 'Resumen', true], ['alcance', 'Alcance', true], ['cronograma', 'Cronograma', activos.has('planificacion')], ['costos', 'Costos', activos.has('planificacion')],
      ['equipo', 'Equipo', activos.has('planificacion')], ['tareas', 'Tareas', activos.has('ejecucion')], ['entregables', 'Entregables y calidad', activos.has('ejecucion')],
      ['riesgos', 'Riesgos', activos.has('control')], ['cambios', 'Cambios', activos.has('control')], ['auditorias', 'Auditorías', activos.has('control')],
      ['cierre', 'Cierre y beneficios', activos.has('cierre')], ['ordenes', 'Órdenes internas', activos.has('oficina')], ['documentos', 'Documentos', activos.has('documentos')], ['historial', 'Historial', true]].filter((t) => t[2]);
    if (!TABS.some((t) => t[0] === tab)) tab = 'resumen';
    host.innerHTML = `<div class="pm-head"><div><div class="d-flex flex-wrap align-items-center gap-2">${volver ? '<button class="btn btn-sm btn-light pm-noprint" data-volver><i class="bi bi-arrow-left"></i></button>' : ''}<h2>${esc(p.codigo)} · ${esc(p.nombre)}</h2>${estado(p.estado)}${semaforo(i)}</div>
        <div class="meta mt-1">Fase de ${esc(FASES[p.fase] || p.fase)} · ${day(p.fecha_inicio)} → ${day(p.fecha_fin)} · PM: ${f.pms.length ? f.pms.map((x) => esc(x.nombre)).join(', ') : '<span class="text-danger">sin PM</span>'}${p.sponsor ? ` · Sponsor: ${esc(p.sponsor)}` : ''}</div></div>
      <div class="d-flex flex-wrap gap-2 pm-noprint">${ed ? '<button class="btn btn-sm btn-outline-secondary" data-pms><i class="bi bi-people me-1"></i>PM</button><button class="btn btn-sm btn-outline-secondary" data-editar><i class="bi bi-pencil me-1"></i>Editar</button>' : ''}
        ${ed && activos.has('cierre') && p.estado !== 'cerrado' ? '<button class="btn btn-sm btn-outline-success" data-cerrar><i class="bi bi-flag me-1"></i>Cerrar</button>' : ''}
        <button class="btn btn-sm btn-outline-primary" data-informe><i class="bi bi-printer me-1"></i>Informe</button></div></div>
      ${!f.editable ? '<div class="alert alert-light small py-2"><i class="bi bi-eye me-1"></i>Puedes ver este proyecto. Para cambiarlo, pide a uno de sus PM o a un administrador que te agregue como PM.</div>' : ''}
      <div data-kpis></div>
      <div class="pm-tabs pm-noprint">${TABS.map(([k, l]) => `<button class="btn btn-sm ${k === tab ? 'btn-primary' : 'btn-outline-secondary'}" data-tab="${k}">${l}</button>`).join('')}</div>
      <div data-cuerpo></div>`;
    V?.kpis(host.querySelector('[data-kpis]'), [
      { titulo: 'Avance real vs. plan', valor: pct(i.avance_real), detalle: `Plan a hoy: ${pct(i.avance_plan)} · SPI ${ratio(i.spi)}`, icono: 'bi-bar-chart-steps', tono: i.spi != null && i.spi < 0.9 ? 'mal' : 'ok' },
      { titulo: 'Ejecutado', valor: money(i.ac), detalle: `de ${money(i.bac)} · CPI ${ratio(i.cpi)} · EAC ${money(i.eac)}`, icono: 'bi-cash-stack', tono: i.sobrecosto || (i.cpi != null && i.cpi < 0.9) ? 'mal' : 'ok' },
      { titulo: 'Metodología', valor: pct(i.metodo), detalle: `${i.aprobados || 0} de ${i.entregables || 0} entregables aprobados`, icono: 'bi-file-earmark-check' },
      { titulo: 'Riesgos abiertos', valor: String(i.riesgos_abiertos ?? 0), detalle: `${i.riesgos_altos || 0} altos · ${i.cambios_pendientes || 0} cambios por decidir`, icono: 'bi-shield-exclamation', tono: i.riesgos_altos ? 'mal' : undefined }]);
    host.querySelector('[data-volver]')?.addEventListener('click', volver);
    host.querySelector('[data-pms]')?.addEventListener('click', () => editarPMs(f, recargar));
    host.querySelector('[data-editar]')?.addEventListener('click', async () => { if (await formProyecto(p)) recargar(); });
    host.querySelector('[data-cerrar]')?.addEventListener('click', () => actaCierre(f, recargar));
    host.querySelector('[data-informe]').addEventListener('click', () => informe(f));
    host.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { const h = new URLSearchParams(location.hash.slice(1)); h.set('t', b.dataset.tab); history.replaceState(null, '', `#${h}`); recargarTab(b.dataset.tab); }));
    const cuerpo = host.querySelector('[data-cuerpo]');
    const dl = (pares) => `<dl class="pm-dl">${pares.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${b || '<span class="text-body-secondary">—</span>'}</dd>`).join('')}</dl>`;
    const ent = (e, extra) => tabla(cuerpo, e, { proyectoId: id, editable: ed, onChanged: () => { lista(true); }, extra });

    async function recargarTab(k) {
      tab = k;
      host.querySelectorAll('[data-tab]').forEach((b) => { b.classList.toggle('btn-primary', b.dataset.tab === k); b.classList.toggle('btn-outline-secondary', b.dataset.tab !== k); });
      if (k === 'resumen') {
        cuerpo.innerHTML = `<div class="dv-g"><div class="dv-p"><h3>Datos del proyecto</h3><div class="sub">Identificación y dirección estratégica</div>${dl([
          ['Objetivo estratégico', esc(p.objetivo)], ['Portafolio / programa', esc([p.portafolio, p.programa].filter(Boolean).join(' / '))], ['Plataforma · área', esc([p.plataforma, p.area].filter(Boolean).join(' · '))],
          ['Tipo de inversión', esc(p.tipo_inversion)], ['Presupuesto', money(p.presupuesto)], ['Prioridad', p.prioridad != null ? `${String(p.prioridad).replace('.', ',')} pts` : ''], ['Cliente', esc(p.cliente)],
          ['Objetivo general', esc(p.objetivo_general)], ['Descripción', esc(p.descripcion)]])}</div>
          <div class="dv-p"><h3>Riesgos del proyecto</h3><div class="sub">Probabilidad × impacto</div><div data-mat></div></div></div>
          <div class="dv-g"><div class="dv-p"><h3>Cronograma</h3><div class="sub">Tareas, hitos y avance</div><div data-gantt></div></div><div class="dv-p"><h3>Lo último</h3><div class="sub">Línea de tiempo</div><div data-tl></div></div></div>`;
        matriz(cuerpo.querySelector('[data-mat]'), matrizDe(f.riesgos));
        gantt(cuerpo.querySelector('[data-gantt]'), f.tareas, { onOpen: () => recargarTab('cronograma') });
        const tl = cuerpo.querySelector('[data-tl]');
        if (V && f.historial.length) V.linea_de_tiempo(tl, f.historial.slice(0, 8).map((h) => ({ fecha: new Date(h.ts).toISOString(), titulo: h.texto, detalle: h.autor || '', icono: h.icono })));
        else tl.innerHTML = '<p class="small text-body-secondary">Sin movimientos.</p>';
      } else if (k === 'alcance') {
        cuerpo.innerHTML = `<div class="dw-card">${ed ? '<div class="text-end mb-2"><button class="btn btn-sm btn-primary" data-alc><i class="bi bi-pencil me-1"></i>Editar alcance</button></div>' : ''}${dl([['Alcance', esc(p.alcance)], ['Incluye', esc(p.incluye)], ['No incluye', esc(p.excluye)], ['Supuestos', esc(p.supuestos)], ['Restricciones', esc(p.restricciones)], ['Criterios de éxito', esc(p.criterios_exito)], ['Objetivos específicos', esc(p.objetivos_especificos)]])}</div>`;
        cuerpo.querySelector('[data-alc]')?.addEventListener('click', async () => { if (await formProyecto(p, { alcance: true })) recargar(); });
      } else if (k === 'cronograma') {
        cuerpo.innerHTML = '<div class="mb-3" data-g></div><div data-t></div>';
        const tt = await tabla(cuerpo.querySelector('[data-t]'), 'tareas', { proyectoId: id, editable: ed, onChanged: recargar, extra: { tareas: f.tareas } });
        gantt(cuerpo.querySelector('[data-g]'), f.tareas, { editable: ed, onOpen: (x) => ed && tt.edit(x), onChanged: () => { tt.load(); lista(true); } });
      } else if (k === 'costos') {
        cuerpo.innerHTML = '<div class="dv-p mb-3"><h3>Curva S del proyecto</h3><div class="sub">Presupuesto vs. ejecutado acumulado</div><div data-c></div></div><div data-t></div>';
        const meses = [...new Set(f.costos.map((c) => c.mes))].sort();
        let a = 0, b = 0;
        const plan = meses.map((m) => (a += f.costos.filter((c) => c.mes === m).reduce((s, c) => s + c.presupuesto, 0)));
        const real = meses.map((m) => (m <= C.todayCo().slice(0, 7) ? (b += f.costos.filter((c) => c.mes === m).reduce((s, c) => s + c.ejecutado, 0)) : null));
        if (V && meses.length) V.linea(cuerpo.querySelector('[data-c]'), { etiquetas: meses.map(C.monthName), series: [{ nombre: 'Presupuesto acumulado', datos: plan }, { nombre: 'Ejecutado acumulado', datos: real, color: '#F472B6' }], fmt: money });
        else cuerpo.querySelector('[data-c]').innerHTML = '<p class="small text-body-secondary">Reparte el presupuesto por mes para ver la curva S.</p>';
        await tabla(cuerpo.querySelector('[data-t]'), 'costos', { proyectoId: id, editable: ed, onChanged: recargar });
      } else if (k === 'equipo') await ent('recursos');
      else if (k === 'tareas') {
        cuerpo.innerHTML = '<div data-k></div>';
        const cols = Object.entries(T_TAREA).map(([e, [l]]) => ({ id: e, titulo: l, items: f.tareas.filter((t) => t.estado === e).map((t) => ({ id: String(t.id), titulo: t.nombre, detalle: `${t.responsable || 'Sin responsable'} · ${day(t.fin)}`, etiqueta: `${t.estado === 'hecha' ? 100 : t.avance}%` })) }));
        V?.kanban(cuerpo.querySelector('[data-k]'), { columnas: cols, mover: ed ? async (tid, desde, hasta) => { try { await api(`/api/ejecucion/tareas/${tid}`, { method: 'PATCH', body: { estado: hasta } }); toast('Tarea movida'); } catch (x) { toast(x.message, false); } recargar(); } : undefined });
      } else if (k === 'entregables') await ent('entregables');
      else if (k === 'riesgos') {
        cuerpo.innerHTML = '<div class="dv-p mb-3"><div data-m></div></div><div data-t></div>';
        matriz(cuerpo.querySelector('[data-m]'), matrizDe(f.riesgos));
        await tabla(cuerpo.querySelector('[data-t]'), 'riesgos', { proyectoId: id, editable: ed, onChanged: recargar });
      } else if (k === 'cambios') await ent('cambios');
      else if (k === 'auditorias') await ent('auditorias');
      else if (k === 'cierre') {
        cuerpo.innerHTML = `<div class="dw-card mb-3"><h3 class="h6">Acta de cierre</h3>${p.cierre_resultado ? dl([['Fecha', day(p.cierre_fecha)], ['Resultado', esc(p.cierre_resultado)], ['Cumplimiento', pct(p.cierre_cumplimiento)], ['Satisfacción', pct(p.cierre_satisfaccion)], ['Aceptado por', esc(p.cierre_aceptado_por)]])
          : `<p class="small text-body-secondary mb-2">Aún sin acta de cierre.</p>${ed ? '<button class="btn btn-sm btn-success" data-acta><i class="bi bi-flag me-1"></i>Registrar el acta</button>' : ''}`}</div>
          <h3 class="h6">Beneficios</h3><div data-b class="mb-3"></div><h3 class="h6">Lecciones aprendidas</h3><div data-l class="mb-3"></div><h3 class="h6">Evaluación financiera</h3><div data-e></div>`;
        cuerpo.querySelector('[data-acta]')?.addEventListener('click', () => actaCierre(f, recargar));
        await Promise.all([tabla(cuerpo.querySelector('[data-b]'), 'beneficios', { proyectoId: id, editable: ed }), tabla(cuerpo.querySelector('[data-l]'), 'lecciones', { proyectoId: id, editable: ed }), tabla(cuerpo.querySelector('[data-e]'), 'evaluaciones', { proyectoId: id, editable: ed })]);
      } else if (k === 'ordenes') await ent('ordenes');
      else if (k === 'documentos') {
        await window.PMDocs.asegurar();
        cuerpo.innerHTML = '<div></div>';   // contenedor nuevo: la biblioteca pone sus propios eventos
        await window.PMDocs.biblioteca(cuerpo.firstElementChild, { me, proyectoId: id });
      } else if (k === 'historial') {
        cuerpo.innerHTML = '<div class="dw-card" data-tl></div>';
        if (V && f.historial.length) V.linea_de_tiempo(cuerpo.querySelector('[data-tl]'), f.historial.map((h) => ({ fecha: new Date(h.ts).toISOString(), titulo: h.texto, detalle: h.autor || '', icono: h.icono })));
        else cuerpo.querySelector('[data-tl]').innerHTML = '<p class="small text-body-secondary mb-0">Sin movimientos.</p>';
      }
    }
    await recargarTab(tab);
  }

  // Orden interna lista para imprimir o guardar como PDF
  async function imprimirOrden(o) {
    const L = await lista(), p = L.proyectos.find((x) => x.id === o.proyecto_id) || {};
    const w = window.open('', '_blank'); if (!w) return toast('Permite las ventanas emergentes para imprimir', false);
    const fila = (a, b) => `<tr><th style="width:30%">${a}</th><td style="white-space:pre-wrap">${b || '—'}</td></tr>`;
    w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(o.numero)}</title><link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet"><style>body{padding:36px;max-width:860px;margin:auto}th{color:#555;font-weight:600}</style></head><body>
      <div class="d-flex justify-content-between align-items-start border-bottom pb-2 mb-3"><div><div class="small text-secondary">${esc(window.DW?.me?.business?.name || '')} · Oficina de proyectos</div><h1 class="h3 mb-0">Orden interna ${esc(o.numero)}</h1></div><div class="text-end small">${esc(T_ORDEN[o.estado]?.[0] || o.estado)}<br>Prioridad ${esc(o.prioridad)}</div></div>
      <table class="table table-sm">${fila('Proyecto', `${esc(p.codigo || '')} · ${esc(p.nombre || '')}`)}${fila('Trabajo autorizado', esc(o.titulo))}${fila('Alcance', esc(o.alcance))}${fila('Entregables esperados', esc(o.entregables))}${fila('Responsable', esc(o.responsable))}
      ${fila('Fechas', `${day(o.fecha_inicio)} → ${day(o.fecha_fin)}`)}${fila('Presupuesto autorizado', money(o.presupuesto))}${fila('Solicitada por', `${esc(o.solicitado_por || '')} ${o.solicitado_en ? `· ${day(o.solicitado_en)}` : ''}`)}${fila('Decisión', o.decision_por ? `${esc(T_ORDEN[o.estado]?.[0] || '')} por ${esc(o.decision_por)} · ${day(o.decision_en)}${o.decision_nota ? `<br>${esc(o.decision_nota)}` : ''}` : 'Pendiente')}</table>
      <div class="row mt-5 text-center small"><div class="col">______________________<br>Solicita (PM)</div><div class="col">______________________<br>Aprueba (dirección PMO)</div><div class="col">______________________<br>Responsable</div></div>
      <script>setTimeout(()=>print(),400)<\/script></body></html>`);
    w.document.close();
  }

  // ---------- ventana «Progreso del proyecto» (vista rápida, como en la versión original) ----------
  async function progreso(id, { abrir } = {}) {
    const { el, m } = modal('<div class="modal-header"><h2 class="modal-title h5" data-t>Progreso del proyecto</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div><div class="modal-body" data-b><div class="text-body-secondary">Cargando…</div></div><div class="modal-footer" data-pie></div>', { size: 'modal-xl modal-dialog-scrollable pm-modal-ancho' });
    let f;
    try { f = await api(`/api/proyectos/${id}/ficha`); } catch (x) { el.querySelector('[data-b]').innerHTML = `<div class="text-danger">${esc(x.message)}</div>`; return; }
    const p = f.proyecto, i = f.ind || {}, hoy = C.todayCo();
    const barra = (v, color) => `<div class="progress mt-3" style="height:12px"><div class="progress-bar" style="width:${Math.max(0, Math.min(100, v || 0))}%;background:${color}"></div></div>`;
    const card = (icono, color, titulo, lineas, v, pie) => `<div class="col-12 col-md-6 col-xl-4"><div class="dw-card h-100 d-flex flex-column"><h3 class="h6 mb-2"><i class="bi ${icono} me-2" style="color:${color}"></i>${titulo}</h3>
      <ul class="list-unstyled small mb-auto">${lineas.map(([a, b]) => `<li class="d-flex justify-content-between gap-3 py-1 border-bottom"><span class="text-body-secondary">${a}</span><b class="text-end">${b}</b></li>`).join('')}</ul>${barra(v, color)}<div class="small text-body-secondary mt-1">${pie}</div></div></div>`;
    const ent = f.entregables.filter((e) => e.estado !== 'no_aplica'), apr = ent.filter((e) => e.estado === 'aprobado').length;
    const porFase = Object.entries(FASES).map(([k, l]) => { const x = ent.filter((e) => e.fase === k); return x.length ? `${l}: ${x.filter((e) => e.estado === 'aprobado').length}/${x.length}` : null; }).filter(Boolean).join(' · ');
    const vencidas = f.tareas.filter((t) => t.fin && t.fin < hoy && t.estado !== 'hecha').length;
    const restan = p.fecha_fin ? Math.round((Date.parse(p.fecha_fin) - Date.parse(hoy)) / 86400000) : null;
    const rAb = f.riesgos.filter((r) => r.estado !== 'cerrado' && r.tipo !== 'oportunidad'), rAltos = rAb.filter((r) => r.probabilidad * r.impacto >= 15);
    const expo = rAb.reduce((s, r) => s + (r.impacto_costo || 0) * (r.probabilidad / 5), 0);
    const oport = f.riesgos.filter((r) => r.tipo === 'oportunidad' && r.estado !== 'cerrado');
    el.querySelector('[data-t]').innerHTML = `${esc(p.codigo)} · ${esc(p.nombre)} ${estado(p.estado)} ${semaforo(i)}`;
    el.querySelector('[data-b]').innerHTML = `<div class="row g-3">
      ${card('bi-gear-fill', '#4f46e5', 'Método', [['Entregables aprobados', `${apr} de ${ent.length}`], ['En revisión', ent.filter((e) => e.estado === 'en_revision').length], ['Fase actual', esc(FASES[p.fase] || p.fase)]], i.metodo, porFase || 'Sin entregables')}
      ${card('bi-cash-coin', '#16a34a', 'Costo', [['Presupuesto (BAC)', money(i.bac)], ['Ejecutado (AC)', money(i.ac)], ['Proyección al final (EAC)', money(i.eac)], ['CPI', ratio(i.cpi)]], i.bac ? (i.ac / i.bac) * 100 : 0, i.bac ? `${Math.round((i.ac / i.bac) * 100)}% ejecutado${i.sobrecosto ? ' · <span class="text-danger">sobrecosto</span>' : ''}` : 'Sin presupuesto por mes')}
      ${card('bi-clock-fill', '#d97706', 'Tiempo', [['Avance real', pct(i.avance_real)], ['Plan a hoy', pct(i.avance_plan)], ['SPI', ratio(i.spi)], ['Tareas vencidas', vencidas], ['Fin', `${day(p.fecha_fin)}${restan != null ? ` (${restan >= 0 ? `faltan ${restan} días` : `hace ${-restan} días`})` : ''}`]], i.avance_real, `${pct(i.avance_real)} completado`)}
      ${card('bi-shield-exclamation', '#dc2626', 'Riesgo y ahorro', [['Riesgos abiertos', rAb.length], ['Riesgos altos', rAltos.length], ['Exposición en costo', money(Math.round(expo))], ['Oportunidades', oport.length], ['Cambios por decidir', i.cambios_pendientes || 0]], rAb.length ? (rAltos.length / rAb.length) * 100 : 0, rAltos.length ? `${rAltos.length} riesgo(s) alto(s)` : 'Sin riesgos altos')}
      ${card('bi-heart-pulse-fill', SEM[i.semaforo || 'gris'][0], 'Salud del proyecto', [['Tiempo', `${p.peso_tiempo ?? 40}%`], ['Costo', `${p.peso_costo ?? 40}%`], ['Método', `${p.peso_metodo ?? 20}%`], ['Estado', SEM[i.semaforo || 'gris'][1]]], i.salud, i.salud != null ? `${i.salud}% de salud ponderada` : 'Sin datos suficientes')}
      <div class="col-12 col-md-6 col-xl-4"><div class="dw-card h-100"><h3 class="h6 mb-2"><i class="bi bi-people-fill me-2 text-primary"></i>Equipo y gobierno</h3><div class="small">${dlMini([['PM', f.pms.map((x) => esc(x.nombre)).join(', ') || '—'], ['Sponsor', esc(p.sponsor || '—')], ['Inicio', day(p.fecha_inicio)], ['Tareas', `${f.tareas.filter((t) => t.estado === 'hecha').length} de ${f.tareas.length} hechas`]])}</div>
        <div class="mt-2" data-gm></div></div></div></div>`;
    el.querySelector('[data-pie]').innerHTML = `<button type="button" class="btn btn-light" data-bs-dismiss="modal">Cerrar</button><button type="button" class="btn btn-primary" data-abrir><i class="bi bi-box-arrow-up-right me-1"></i>Abrir ficha</button>`;
    el.querySelector('[data-abrir]').onclick = () => { m.hide(); if (abrir) abrir(id); else location.href = `/staff/proyectos.html#p=${id}`; };
  }
  const dlMini = (pares) => `<ul class="list-unstyled mb-0">${pares.map(([a, b]) => `<li class="d-flex justify-content-between gap-3 py-1 border-bottom"><span class="text-body-secondary">${esc(a)}</span><b class="text-end">${b}</b></li>`).join('')}</ul>`;

  // Filtro de selección múltiple (plataformas, años, PMs): valores como texto; [] = todos.
  const arr = (v) => (Array.isArray(v) ? v.map(String) : v ? [String(v)] : []);
  const enSel = (sel, v) => !sel?.length || sel.includes(String(v));
  const multi = (k, icono, label, todos, opciones, sel = []) => {
    const s = new Set(arr(sel));
    return `<div class="dropdown pm-multi" data-multi="${k}"><button type="button" class="btn btn-sm btn-outline-secondary dropdown-toggle text-start text-truncate" style="max-width:280px" data-bs-toggle="dropdown" data-bs-auto-close="outside" aria-expanded="false"><i class="bi ${icono} me-1"></i>${esc(label)}: <span data-txt></span></button>
      <div class="dropdown-menu p-2 shadow-sm" style="max-height:340px;overflow:auto;min-width:230px"><button type="button" class="btn btn-link btn-sm p-0 mb-1 text-decoration-none" data-todos>${esc(todos)}</button>
      ${opciones.map(([v, t]) => `<label class="dropdown-item d-flex gap-2 align-items-center rounded small"><input type="checkbox" class="form-check-input m-0" value="${esc(v)}" ${s.has(String(v)) ? 'checked' : ''}>${esc(t)}</label>`).join('')}</div></div>`;
  };
  // Conecta los filtros múltiples de root; onChange(k, valores[]).
  const multiBind = (root, onChange) => root.querySelectorAll('[data-multi]').forEach((d) => {
    const todos = d.querySelector('[data-todos]').textContent;
    const marcados = () => [...d.querySelectorAll('input:checked')];
    const txt = () => { const v = marcados(); d.querySelector('[data-txt]').textContent = !v.length ? todos : v.length <= 2 ? v.map((i) => i.parentElement.textContent.trim()).join(', ') : `${v.length} seleccionados`; const b = d.querySelector('button'); b.classList.toggle('btn-outline-primary', v.length > 0); b.classList.toggle('btn-outline-secondary', !v.length); };
    txt();
    d.addEventListener('change', () => { txt(); onChange(d.dataset.multi, marcados().map((i) => i.value)); });
    d.querySelector('[data-todos]').onclick = () => { d.querySelectorAll('input').forEach((i) => { i.checked = false; }); txt(); onChange(d.dataset.multi, []); };
  });

  // Estándar de cómo se muestra un proyecto en cualquier tabla o lista: nombre completo arriba y debajo año · creado · código.
  const proyMeta = (r) => {
    const cr = r.creado ? String(r.creado).slice(0, 10) : r.created_at ? new Date(r.created_at - 5 * 3600000).toISOString().slice(0, 10) : '';
    const anio = r.anio || String(r.fecha_inicio || cr || '').slice(0, 4);
    return [anio, cr ? `Creado ${day(cr)}` : '', r.codigo].filter(Boolean);
  };
  const proyCelda = (r, { href, attrs = '', link = true } = {}) => {
    const nom = link ? `<a href="${href ?? `/staff/proyectos.html#p=${r.id}`}" class="fw-semibold text-decoration-none" ${attrs}>${esc(r.nombre)}</a>` : `<span class="fw-semibold">${esc(r.nombre)}</span>`;
    return `<div class="pm-proy" style="min-width:220px">${nom}<div class="small text-body-secondary">${proyMeta(r).map(esc).join(' · ')}</div></div>`;
  };

  // ---------- Reuniones, presentaciones y plazos (Agenda y cada etapa del módulo documental) ----------
  const T_REU = { reunion: ['Reunión', 'bi-people', '#0ea5e9'], presentacion: ['Presentación ante la PMO', 'bi-easel', '#8b5cf6'], plazo: ['Plazo de entrega', 'bi-alarm', '#ef4444'], hito: ['Hito del cronograma', 'bi-flag', '#f59e0b'], fin: ['Fin del proyecto', 'bi-flag-fill', '#16a34a'] };
  const ETAPAS_DOC = { ideacion: 'Ideación', factibilidad: 'Factibilidad', desarrollo: 'Desarrollo', cierre: 'Cierre' };
  // Formulario de reunión: con proyecto fijo (etapa del proyecto) o eligiendo proyecto (Agenda). Devuelve el id o null.
  async function formReunion(row, { proyectoId = null, etapa = null, proyectos = null } = {}) {
    const v = { tipo: 'reunion', estado: 'programada', proyecto_id: proyectoId, etapa, fecha: new Date().toISOString().slice(0, 10), ...(row || {}) };
    const nueva = !row?.id;   // sin id = valores iniciales de una reunión nueva
    const fields = [
      { k: 'tipo', label: 'Tipo', type: 'select', options: Object.entries(T_REU).filter(([k]) => !['hito', 'fin'].includes(k)).map(([k, [l]]) => [k, l]) },
      { k: 'titulo', label: 'Título', required: true, placeholder: 'Ej.: Presentación de factibilidad al comité' },
      ...(proyectos ? [{ k: 'proyecto_id', label: 'Proyecto', type: 'select', options: [['', 'General de la PMO'], ...proyectos.map((p) => [p.id, `${p.codigo} · ${p.nombre}`])] }] : []),
      { k: 'etapa', label: 'Etapa', type: 'select', options: [['', '—'], ...Object.entries(ETAPAS_DOC)] },
      { k: 'fecha', label: 'Fecha', type: 'date', required: true }, { k: 'estado', label: 'Estado', type: 'select', options: [['programada', 'Programada'], ['realizada', 'Realizada'], ['cancelada', 'Cancelada']] },
      { k: 'hora_ini', label: 'Hora de inicio', type: 'time' }, { k: 'hora_fin', label: 'Hora de fin', type: 'time' },
      { k: 'lugar', label: 'Lugar' }, { k: 'enlace', label: 'Enlace de la videollamada', type: 'url', placeholder: 'https://' },
      { k: 'participantes', label: 'Participantes (uno por línea)', type: 'long' }, { k: 'temas', label: 'Temas o agenda (uno por línea)', type: 'long' }];
    const out = await C.form({ title: !nueva ? 'Editar reunión' : 'Programar reunión, presentación o plazo', fields, values: v });
    if (!out) return null;
    const body = { ...out, proyecto_id: proyectos ? (out.proyecto_id ? Number(out.proyecto_id) : null) : (v.proyecto_id || null), etapa: out.etapa || null, enlace: out.enlace || null, hora_ini: out.hora_ini || null, hora_fin: out.hora_fin || null };
    try {
      const r = !nueva ? await api(`/api/agenda/reuniones/${row.id}`, { method: 'PATCH', body }) : await api('/api/agenda/reuniones', { method: 'POST', body });
      toast(!nueva ? 'Reunión actualizada' : 'Reunión programada'); return !nueva ? row.id : r.id;
    } catch (x) { toast(x.message, false); return null; }
  }
  // Acta de la reunión: la crea con el formato de la PMO y la abre en el editor
  async function actaReunion(x, { abrirDoc } = {}) {
    try {
      const r = await api(`/api/agenda/reuniones/${x.id}/acta`, { method: 'POST' });
      toast(r.existia ? 'Abriendo el acta' : 'Acta creada con el formato de la PMO');
      if (abrirDoc && r.documento_id) await abrirDoc(r.documento_id, true);
      return r;
    } catch (e) { toast(e.message, false); return null; }
  }
  const fechaCorta = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const reunionHtml = (x, { editable = false, conProyecto = false } = {}) => { const [l, ic, col] = T_REU[x.tipo] || T_REU.reunion; const hoy = new Date().toISOString().slice(0, 10);
    return `<div class="d-flex flex-wrap align-items-start gap-2 py-2 border-bottom" data-reu="${x.id}">
      <span class="d-inline-grid rounded-3 flex-shrink-0" style="width:36px;height:36px;place-items:center;background:${col}1f;color:${col}"><i class="bi ${ic}"></i></span>
      <div class="flex-grow-1" style="min-width:200px"><div class="fw-semibold ${x.estado === 'cancelada' ? 'text-decoration-line-through text-body-secondary' : ''}">${esc(x.titulo)}</div>
        <div class="small text-body-secondary">${esc(l)} · ${esc(fechaCorta(x.fecha))}${x.hora_ini ? ` · ${esc(x.hora_ini)}${x.hora_fin ? `–${esc(x.hora_fin)}` : ''}` : ''}${x.lugar ? ` · ${esc(x.lugar)}` : ''}${conProyecto && x.proyecto ? ` · ${esc(x.proyecto.codigo)} ${esc(x.proyecto.nombre)}` : ''}${x.etapa ? ` · ${esc(ETAPAS_DOC[x.etapa] || x.etapa)}` : ''}</div>
        ${x.estado === 'programada' && x.fecha < hoy ? '<span class="badge text-bg-warning">Pasó la fecha</span>' : x.estado !== 'programada' ? `<span class="badge text-bg-${x.estado === 'realizada' ? 'success' : 'secondary'}">${x.estado === 'realizada' ? 'Realizada' : 'Cancelada'}</span>` : ''}
        ${x.acta ? ' <span class="badge text-bg-light border"><i class="bi bi-journal-check me-1"></i>Con acta</span>' : ''}</div>
      <div class="d-flex flex-wrap gap-1">${x.enlace ? `<a class="btn btn-sm btn-outline-primary" href="${esc(x.enlace)}" target="_blank" rel="noopener"><i class="bi bi-camera-video me-1"></i>Unirse</a>` : ''}
        ${x.tipo !== 'plazo' && x.proyecto_id && x.etapa && (editable || x.acta) ? `<button class="btn btn-sm btn-outline-success" data-ra="acta"><i class="bi bi-journal-text me-1"></i>${x.acta ? 'Ver acta' : 'Crear acta'}</button>` : ''}
        ${editable ? '<button class="btn btn-sm btn-outline-secondary" data-ra="editar" aria-label="Editar"><i class="bi bi-pencil"></i></button><button class="btn btn-sm btn-outline-danger" data-ra="borrar" aria-label="Borrar"><i class="bi bi-trash"></i></button>' : ''}</div></div>`; };

  window.PM = { T_REU, ETAPAS_DOC, formReunion, actaReunion, reunionHtml, fechaCorta, proyCelda, proyMeta, arr, enSel, multi, multiBind, carpetaExterna, PROV_DOCS, progreso, imprimirOrden, T_ORDEN, PRIORIDAD, ESTADOS, FASES, T_TAREA, T_ENT, T_RIESGO, T_CAMBIO, T_AUD, T_BEN, opts, chip, estado, semaforo, nivel, nivelChip, pct, ratio, money,
    todo, lista, personas, viz, getP, setP, selector, tabla, accion, gantt, matriz, matrizDe, alertasHtml, sugerenciasHtml, formProyecto, editarPMs, actaCierre, informe, ficha, nombreP };
})();
