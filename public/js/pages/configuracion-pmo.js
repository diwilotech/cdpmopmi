// Configuración PMO: catálogos, criterios de priorización (peso %) y metodología (entregables por fase que se copian a cada proyecto nuevo).
// window.PMConfig.montar(host, me, { onChanged }): la usa Dirección estratégica (sección «Configuración de la PMO»).
// Solo el propietario y los administradores (la PMO) la editan; los PM la ven.
window.PMConfig = { montar(host, me, { onChanged } = {}) {
  const { esc } = window.App;
  const C = window.App.Crud;
  host.innerHTML = '<ul class="mb-2" data-cseg></ul><div data-cview></div>';
  const view = host.querySelector('[data-cview]'), seg = host.querySelector('[data-cseg]');
  const RO = me.business.readOnly || !me.canManage;
  const TIPOS = [['plantilla', 'Metodología'], ['criterio', 'Criterios de priorización'], ['area', 'Áreas'], ['categoria_riesgo', 'Categorías de riesgo']];
  const AYUDA = {
    plantilla: 'Entregables que pide la metodología en cada fase. Se copian como entregables a cada proyecto nuevo; luego cada proyecto los ajusta (o marca «no aplica").',
    criterio: 'Con qué se prioriza un proyecto. Cada criterio se califica solo de 0 a 5 con la información del proyecto y el puntaje se pondera con estos pesos (lo ideal es que sumen 100%). Cuentan los que tienen en su nombre «retorno», «urgencia», «riesgo» o «capacidad».',
    plataforma: 'Líneas o plataformas de la organización a las que pertenece cada proyecto.', area: 'Áreas o gerencias responsables.',
    tipo_inversion: 'Clasificación de la inversión (crecimiento, sostenimiento, cumplimiento…).', categoria_riesgo: 'Categorías para clasificar los riesgos (RBS).' };
  let tipo = sessionStorage.getItem('pm_cfg') || 'plantilla';
  C.seg(seg, TIPOS, (k) => { tipo = k; sessionStorage.setItem('pm_cfg', k); pintar(); }, tipo);
  function pintar() {
    view.innerHTML = `<p class="small text-body-secondary">${esc(AYUDA[tipo])}</p><div data-t></div>`;
    const campos = [{ k: 'nombre', label: tipo === 'plantilla' ? 'Entregable' : 'Nombre', required: true }];
    if (tipo === 'plantilla') campos.push({ k: 'fase', label: 'Fase', type: 'select', options: PM.opts(PM.FASES) });
    if (tipo === 'criterio') campos.push({ k: 'peso', label: 'Peso %', type: 'usd' });
    campos.push({ k: 'orden', label: 'Orden', type: 'int' }, { k: 'activo', label: 'Activo', type: 'bool', check: 'En uso', default: true }, { k: 'detalle', label: 'Descripción', type: 'long' });
    const tb = C.table({ el: view.querySelector('[data-t]'), base: '/api/pmo', entity: 'catalogos', title: TIPOS.find((x) => x[0] === tipo)[1].toLowerCase(), newText: 'Agregar', readOnly: RO, canDelete: !RO, fixed: { tipo },
      emptyIcon: 'bi-sliders', empty: 'Sin elementos todavía.', fields: campos, defaults: () => ({ activo: true, fase: 'inicio' }), onChanged: () => { PM.todo(true); if (tipo === 'criterio') onChanged?.(); },
      columns: [{ label: 'Nombre', main: true, html: (r) => `${esc(r.nombre)}${r.detalle ? `<div class="small text-body-secondary fw-normal">${esc(r.detalle)}</div>` : ''}` },
        ...(tipo === 'plantilla' ? [{ label: 'Fase', html: (r) => esc(PM.FASES[r.fase] || '—') }] : []), ...(tipo === 'criterio' ? [{ label: 'Peso', html: (r) => `${r.peso || 0}%` }] : []),
        { label: 'Estado', html: (r) => (r.activo ? C.chip('ok', 'Activo') : C.chip('free', 'Inactivo')) }] });
    tb.load().then(() => {
      if (tipo === 'criterio') { const s = tb.rows().filter((r) => r.activo).reduce((a, r) => a + (r.peso || 0), 0); view.querySelector('[data-t]').insertAdjacentHTML('beforeend', `<p class="small mt-2 ${Math.round(s) === 100 ? 'text-success' : 'text-warning'}">Los pesos activos suman ${s}%${Math.round(s) === 100 ? '' : ' (lo ideal es 100%)'}.</p>`); }
    });
  }
  pintar();
} };
