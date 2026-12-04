const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const tableBody = $('#projects-table');
const projectDialog = $('#project-dialog');
const detailDialog = $('#detail-dialog');
const projectForm = $('#project-form');
const toast = $('#toast');
let projects = [];
let currentProject = null;
let activeDetailTab = 'overview';
let toastTimer;

async function api(path, options = {}) {
  const method = options.method || 'GET';
  const headers = { ...(options.body ? { 'content-type': 'application/json' } : {}), ...(method !== 'GET' ? { 'x-app': '1' } : {}), ...options.headers };
  const response = await fetch(path, { ...options, method, headers });
  if (response.status === 401) {
    location.replace('/admin/login');
    throw new Error('Inicia sesión para continuar.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || data.mensaje || 'No se pudo completar la solicitud.');
  return data;
}

function notify(message) {
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 3200);
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function renderMetrics(metrics) {
  const cards = [
    ['Proyectos', metrics.total || 0],
    ['En ejecución', metrics.activos || 0],
    ['Terminados', metrics.terminados || 0],
    ['Presupuesto registrado', new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(metrics.presupuesto || 0)],
  ];
  $('#metrics').innerHTML = cards.map(([label, value]) => `<article class="metric"><span>${label}</span><strong>${esc(value)}</strong></article>`).join('');
}

function renderProjects() {
  const search = $('#search').value.trim().toLowerCase();
  const status = $('#status-filter').value;
  const year = $('#year-filter').value;
  const list = projects.filter((project) =>
    (!search || `${project.NombreProyecto} ${project.codigo} ${project.PMEncargado}`.toLowerCase().includes(search))
    && (!status || status === 'Activos'
      ? (!status || !['Borrador', 'Pausa', 'Cancelado', 'Terminado'].includes(project.Estado))
      : project.Estado === status)
    && (!year || String(project['Año']) === year));
  if (!list.length) {
    tableBody.innerHTML = `<tr><td colspan="7" class="empty-state">${projects.length ? 'No hay proyectos que coincidan con los filtros.' : 'Todavía no hay proyectos. Crea el primero para comenzar.'}</td></tr>`;
    return;
  }
  tableBody.innerHTML = list.map((project) => {
    const progress = Math.max(0, Math.min(100, Number(project.PorcentajeTiempo) || 0));
    const active = !['Borrador', 'Pausa', 'Cancelado', 'Terminado'].includes(project.Estado);
    return `<tr>
      <td>${esc(project.NombreProyecto)}<small class="muted"><br>${esc(project['Año'] || '')}</small></td>
      <td>${esc(project.codigo)}</td><td>${esc(project.Plataforma)}</td><td>${esc(project.PMEncargado)}</td>
      <td><span class="status-pill ${active ? 'active' : ''}">${esc(project.Estado)}</span></td>
      <td><span class="progress-track"><span style="width:${progress}%"></span></span>${progress.toFixed(0)}%</td>
      <td><button class="table-action" data-open-project="${esc(project.codigo)}">Abrir</button></td>
    </tr>`;
  }).join('');
}

async function load() {
  const [me, summary, data, config] = await Promise.all([
    api('/api/me'),
    api('/api/dashboard'),
    api('/api/projects'),
    api('/api/config'),
  ]);
  $('#user-name').textContent = me.name || me.email;
  $('#business-name').textContent = me.business.name;
  $('#read-only-banner').hidden = !me.readOnly;
  $('#new-project-button').disabled = Boolean(me.readOnly);
  renderMetrics(summary);
  projects = data;
  const years = $('#year-filter');
  for (const year of config.anos || []) {
    const option = document.createElement('option');
    option.value = year;
    option.textContent = year;
    years.append(option);
  }
  renderProjects();
}

function projectPayload(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  data['Año'] = Number(data['Año']);
  data.Presupuesto = Number(data.Presupuesto || 0);
  return data;
}

async function createProject(event) {
  event.preventDefault();
  const error = $('#project-form-error');
  error.hidden = true;
  $('#save-project').disabled = true;
  try {
    const result = await api('/api/projects', { method: 'POST', body: JSON.stringify(projectPayload(projectForm)) });
    projectDialog.close();
    projectForm.reset();
    notify(result.mensaje);
    await load();
    await openProject(result.codigo);
  } catch (problem) {
    error.textContent = problem.message;
    error.hidden = false;
  } finally {
    $('#save-project').disabled = false;
  }
}

function field(label, value) {
  return `<div class="detail-field"><small>${esc(label)}</small><p>${esc(value || '—')}</p></div>`;
}

function showOverview(project) {
  $('#detail-content').innerHTML = `<div class="detail-grid">
    ${field('Estado', project.Estado)}${field('Presupuesto', new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' }).format(project.Presupuesto || 0))}
    ${field('Plataforma', project.Plataforma)}${field('PM encargado', project.PMEncargado)}
    ${field('Distribución estratégica', project['DistribuciónEstratégica'])}${field('Tipo de inversión', project['TipoInversión'])}
    ${field('Descripción', project['Descripción'])}${field('Objetivo general', project.ObjetivoGeneral)}
    ${field('Objetivos específicos', project['ObjetivosEspecíficos'])}
  </div>
  <div class="dialog-actions"><button class="button button-quiet" id="delete-project">Eliminar proyecto</button></div>`;
  $('#delete-project').addEventListener('click', deleteCurrentProject);
}

function rowsTable(rows, columns) {
  if (!rows.length) return '<p class="muted">Aún no hay registros.</p>';
  return `<div class="table-wrap"><table class="mini-table"><thead><tr>${columns.map(([, title]) => `<th>${esc(title)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${columns.map(([key]) => `<td>${esc(row[key])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

async function renderDetailTab() {
  if (!currentProject) return;
  $$('.detail-tab').forEach((tab) => tab.classList.toggle('is-active', tab.dataset.tab === activeDetailTab));
  const code = encodeURIComponent(currentProject.codigo);
  if (activeDetailTab === 'overview') return showOverview(currentProject);
  let data;
  if (activeDetailTab === 'time') {
    data = await api(`/api/projects/${code}/time`);
    $('#detail-content').innerHTML = `<div class="detail-content-header"><h3>Cronograma y tareas</h3><button class="button button-primary" id="add-item">＋ Agregar tarea</button></div>${rowsTable(data.tareas, [['text', 'Tarea'], ['start_date', 'Inicio'], ['duration', 'Duración'], ['progress', 'Avance']])}`;
    $('#add-item').addEventListener('click', addTask);
  } else if (activeDetailTab === 'methods') {
    data = await api(`/api/projects/${code}/methods`);
    const methods = Object.values(data.metodos).flat();
    $('#detail-content').innerHTML = `<div class="detail-content-header"><h3>Documentación y método</h3><button class="button button-primary" id="add-item">＋ Agregar documento</button></div>${rowsTable(methods, [['linea', 'Línea'], ['tipo', 'Tipo'], ['descripcion', 'Descripción'], ['estado', 'Estado']])}`;
    $('#add-item').addEventListener('click', addMethod);
  } else if (activeDetailTab === 'risks') {
    data = await api(`/api/projects/${code}/risks`);
    $('#detail-content').innerHTML = `<div class="detail-content-header"><h3>Riesgos del proyecto</h3><button class="button button-primary" id="add-item">＋ Agregar riesgo</button></div>${rowsTable(data.riesgos, [['tipo', 'Tipo'], ['descripcion_riesgo', 'Riesgo'], ['descripcion_causa', 'Causa'], ['descripcion_impacto', 'Impacto']])}`;
    $('#add-item').addEventListener('click', addRisk);
  } else {
    data = await api(`/api/projects/${code}/costs`);
    $('#detail-content').innerHTML = `<div class="detail-content-header"><h3>Costos mensuales</h3><button class="button button-primary" id="add-item">＋ Agregar costo</button></div>${rowsTable(data.costo, [['anio', 'Año'], ['mes', 'Mes'], ['tipo', 'Tipo'], ['valor_presupuesto', 'Presupuesto'], ['valor_ejecutado', 'Ejecutado']])}`;
    $('#add-item').addEventListener('click', addCost);
  }
}

async function openProject(code) {
  currentProject = await api(`/api/projects/${encodeURIComponent(code)}`);
  activeDetailTab = 'overview';
  $('#detail-title').textContent = currentProject.NombreProyecto;
  $('#detail-subtitle').textContent = `${currentProject.codigo} · ${currentProject['Año'] || ''}`;
  await renderDetailTab();
  detailDialog.showModal();
}

async function addTask() {
  const text = prompt('Nombre de la tarea');
  if (!text?.trim()) return;
  const today = new Date().toISOString().slice(0, 10);
  await api(`/api/projects/${encodeURIComponent(currentProject.codigo)}/tasks`, {
    method: 'POST',
    body: JSON.stringify({ text, start_date: today, duration: 1, progress: 0 }),
  });
  notify('Tarea agregada.');
  await renderDetailTab();
  await load();
}

async function addMethod() {
  const descripcion = prompt('Descripción del documento');
  if (!descripcion?.trim()) return;
  const linea = prompt('Línea (Ideación, Factibilidad, Desarrollo o Cambios)', 'Desarrollo');
  if (!linea?.trim()) return;
  await api(`/api/projects/${encodeURIComponent(currentProject.codigo)}/methods`, {
    method: 'POST',
    body: JSON.stringify({ linea, tipo: 'Documento', descripcion }),
  });
  notify('Documento agregado.');
  await renderDetailTab();
  await load();
}

async function addRisk() {
  const descripcion = prompt('Describe el riesgo');
  if (!descripcion?.trim()) return;
  await api(`/api/projects/${encodeURIComponent(currentProject.codigo)}/risks`, {
    method: 'POST',
    body: JSON.stringify({ tipo: 'General', descripcion_riesgo: descripcion, descripcion_causa: '', descripcion_impacto: '' }),
  });
  notify('Riesgo agregado.');
  await renderDetailTab();
}

async function addCost() {
  const type = prompt('Concepto o tipo de costo');
  if (!type?.trim()) return;
  const budget = Number(prompt('Presupuesto del mes', '0'));
  const actual = Number(prompt('Valor ejecutado', '0'));
  if (![budget, actual].every(Number.isFinite)) return notify('Ingresa valores numéricos.');
  const now = new Date();
  await api(`/api/projects/${encodeURIComponent(currentProject.codigo)}/costs`, {
    method: 'POST',
    body: JSON.stringify({ anio: now.getFullYear(), mes: new Intl.DateTimeFormat('es', { month: 'long' }).format(now), tipo: type, valor_presupuesto: budget, valor_ejecutado: actual }),
  });
  notify('Costo agregado.');
  await renderDetailTab();
  await load();
}

async function deleteCurrentProject() {
  if (!confirm(`¿Eliminar ${currentProject.NombreProyecto} y todos sus registros? Esta acción no se puede deshacer.`)) return;
  await api(`/api/projects/${encodeURIComponent(currentProject.codigo)}`, { method: 'DELETE' });
  detailDialog.close();
  notify('Proyecto eliminado.');
  await load();
}

$('#logout-button').addEventListener('click', async () => {
  await api('/api/auth/logout', { method: 'POST' });
  location.replace('/admin/login');
});
$('#new-project-button').addEventListener('click', () => projectDialog.showModal());
projectForm.addEventListener('submit', createProject);
$('#close-detail').addEventListener('click', () => detailDialog.close());
tableBody.addEventListener('click', (event) => {
  const button = event.target.closest('[data-open-project]');
  if (button) openProject(button.dataset.openProject).catch((error) => notify(error.message));
});
$('#search').addEventListener('input', renderProjects);
$('#status-filter').addEventListener('change', renderProjects);
$('#year-filter').addEventListener('change', renderProjects);
$$('.detail-tab').forEach((tab) => tab.addEventListener('click', () => {
  activeDetailTab = tab.dataset.tab;
  renderDetailTab().catch((error) => notify(error.message));
}));

load().catch((error) => notify(error.message));
