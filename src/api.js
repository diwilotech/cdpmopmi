import { HttpError, email, json, readJson, text } from './http.js';
import { all, projectExists, uuid } from './db.js';
import {
  authenticatePassword,
  consumeInvite,
  createInvite,
  createSession,
  dateToday,
  inviteUser,
  loginBusinesses,
  newId,
  requireSession,
  setPassword,
  sessionCookie,
} from './auth.js';
import { invitePath } from './platform.js';
import { APP, parseMemberModules, visibleModules, requireModule } from './lib/modules.js';
import { verifyTurnstile } from './lib/turnstile.js';

const routes = [];
const add = (method, pattern, access, handler) => routes.push({ method, pattern, access, handler });

const normalizeEmail = (value) => email(value, { required: true });

async function login(c) {
  const body = await readJson(c.req);
  await verifyTurnstile(c.req, c.env, body.turnstile);
  const mail = normalizeEmail(body.email);
  const user = await c.env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(mail).first();
  const ok = await authenticatePassword(c.env, user, body.password);
  if (!ok) throw new HttpError(401, 'Correo o contraseña incorrectos.');
  const memberships = await loginBusinesses(c.env, user.id);
  if (!memberships.length) throw new HttpError(403, 'Tu cuenta no tiene acceso a un negocio.');
  const selected = memberships.find((business) => business.id === body.business_id);
  if (memberships.length > 1 && !selected) return json({ businesses: memberships });
  const business = selected || memberships[0];
  const token = await createSession(c.env, user, business.id);
  return json({ ok: true, business: { id: business.id, name: business.name } }, 200, {
    'set-cookie': sessionCookie(token, c.req),
    'cache-control': 'no-store',
  });
}

async function acceptInvite(c) {
  const body = await readJson(c.req);
  await verifyTurnstile(c.req, c.env, body.turnstile);
  const user = await inviteUser(c.env, body.token);
  if (!user) throw new HttpError(404, 'Este link ya no es válido. Pide uno nuevo.');
  const memberships = await loginBusinesses(c.env, user.id);
  if (!memberships.length) throw new HttpError(404, 'Este link ya no es válido. Pide uno nuevo.');
  await consumeInvite(c.env, user.id, body.token, body.password);
  await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id).run();
  const businessId = memberships.find((business) => business.id === body.business_id)?.id || memberships[0].id;
  const token = await createSession(c.env, { ...user, email: user.email }, businessId);
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(token, c.req), 'cache-control': 'no-store' });
}

async function addMember(c) {
  const body = await readJson(c.req);
  const role = ['admin', 'staff'].includes(body.role) ? body.role : 'staff';
  const mail = normalizeEmail(body.email);
  const name = text(body.name, { max: 100 });
  let user = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(mail).first();
  if (!user) {
    user = { id: newId() };
    await c.env.DB.prepare('INSERT INTO users (id, email, name) VALUES (?, ?, ?)')
      .bind(user.id, mail, name || null).run();
  }
  const existing = await c.env.DB.prepare('SELECT role FROM memberships WHERE business_id = ? AND user_id = ?')
    .bind(c.session.business_id, user.id).first();
  if (existing?.role === 'owner') throw new HttpError(409, 'El propietario no se puede degradar desde el equipo.');
  await c.env.DB.prepare(
    `INSERT INTO memberships (user_id, business_id, role) VALUES (?, ?, ?)
     ON CONFLICT (user_id, business_id) DO UPDATE SET role = excluded.role`,
  ).bind(user.id, c.session.business_id, role).run();
  const token = await createInvite(c.env, user.id);
  return json({ id: user.id, invite_path: invitePath(token) }, 201);
}

const PROJECT_COLUMNS = {
  codigo: 'codigo',
  NombreProyecto: 'NombreProyecto',
  Fecha: 'Fecha',
  Año: '"Año"',
  Estado: 'Estado',
  'Descripción': '"Descripción"',
  ObjetivoGeneral: 'ObjetivoGeneral',
  'ObjetivosEspecíficos': '"ObjetivosEspecíficos"',
  Plataforma: 'Plataforma',
  PMEncargado: 'PMEncargado',
  'DistribuciónEstratégica': '"DistribuciónEstratégica"',
  'PonderaciónMCT': '"PonderaciónMCT"',
  'TipoInversión': '"TipoInversión"',
  Presupuesto: 'Presupuesto',
  Cambios: 'Cambios',
  Riesgos: 'Riesgos',
};

async function listProjects(c) {
  const params = new URL(c.req.url).searchParams;
  let query = `SELECT ID, Fecha, "Año", codigo, NombreProyecto, "Descripción", ObjetivoGeneral,
      "ObjetivosEspecíficos", Plataforma, PMEncargado, Estado, "DistribuciónEstratégica",
      "PonderaciónMCT", "TipoInversión", "PorcentajeMétodo", ArchivosMetodo, PorcentajeCosto,
      Presupuesto, Riesgos, Cambios, PorcentajeTiempo, InicioFinTiempo, DiasTiempo,
      CalificacionTiempo, horaslaborableTiempo, diaslaborableTiempo
    FROM Projects WHERE business_id = ?`;
  const values = [c.session.business_id];
  const filters = [
    ['estado', (v) => {
      if (v === 'Activos') query += " AND Estado NOT IN ('Borrador','Pausa','Cancelado','Terminado')";
      else { query += ' AND Estado = ?'; values.push(v); }
    }],
    ['plataforma', (v) => { query += ' AND Plataforma = ?'; values.push(v); }],
    ['pm', (v) => { query += ' AND PMEncargado = ?'; values.push(v); }],
    ['ano', (v) => { query += ' AND "Año" = ?'; values.push(v); }],
  ];
  for (const [key, apply] of filters) {
    const value = params.get(key);
    if (value) apply(value);
  }
  query += ' ORDER BY "Año" DESC, ID DESC';
  return json(await all(c.env, query, ...values));
}

async function createProject(c) {
  const body = await readJson(c.req);
  const name = text(body.NombreProyecto, { required: true, max: 200, label: 'Nombre del proyecto' });
  const year = Number(body['Año']);
  if (!Number.isInteger(year) || year < 1900 || year > 2100) throw new HttpError(400, 'El año debe estar entre 1900 y 2100.');
  const required = ['Plataforma', 'PMEncargado', 'Descripción', 'ObjetivoGeneral', 'ObjetivosEspecíficos', 'DistribuciónEstratégica', 'PonderaciónMCT', 'TipoInversión'];
  for (const field of required) if (!text(body[field], { required: true, max: 2000, label: field })) throw new HttpError(400, `${field} es requerido.`);
  const businessId = c.session.business_id;
  let code = text(body.codigo || 'Borrador', { max: 80 });
  if (code === 'Borrador') {
    const drafts = await all(c.env, "SELECT codigo FROM Projects WHERE business_id = ? AND codigo LIKE 'Borrador%'", businessId);
    const latest = drafts.reduce((value, row) => Math.max(value, Number(row.codigo.replace('Borrador', '')) || 0), 0);
    code = `Borrador${String(latest + 1).padStart(4, '0')}`;
  }
  if (await projectExists(c.env, businessId, code)) throw new HttpError(409, 'Ya existe un proyecto con ese código.');
  await c.env.DB.prepare(
    `INSERT INTO Projects (
      business_id, Fecha, "Año", codigo, NombreProyecto, "Descripción", ObjetivoGeneral,
      "ObjetivosEspecíficos", Plataforma, PMEncargado, Estado, "DistribuciónEstratégica",
      "PonderaciónMCT", "TipoInversión", PorcentajeTiempo, PorcentajeCosto, "PorcentajeMétodo",
      Presupuesto, Riesgos, Cambios, ArchivosMetodo, horaslaborableTiempo
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 8)`,
  ).bind(
    businessId, new Date().toISOString().slice(0, 16).replace('T', ' '), year, code, name,
    body['Descripción'], body.ObjetivoGeneral, body['ObjetivosEspecíficos'], body.Plataforma, body.PMEncargado,
    body.Estado || 'Borrador', body['DistribuciónEstratégica'], body['PonderaciónMCT'], body['TipoInversión'],
    Number(body.PorcentajeTiempo) || 0, Number(body.PorcentajeCosto) || 0, Number(body['PorcentajeMétodo']) || 0,
    Number(body.Presupuesto) || 0, Number(body.Riesgos) || 0, Number(body.Cambios) || 0,
  ).run();
  return json({ ok: true, codigo: code, mensaje: `Proyecto añadido correctamente con código ${code}.` }, 201);
}

async function updateProject(c, code) {
  const body = await readJson(c.req);
  const fields = Object.keys(body).filter((key) => key in PROJECT_COLUMNS && key !== 'codigo');
  if (!fields.length) throw new HttpError(400, 'No se proporcionaron campos para actualizar.');
  if (!await projectExists(c.env, c.session.business_id, code)) throw new HttpError(404, 'Proyecto no encontrado.');
  if (body['Año'] !== undefined && (!Number.isInteger(Number(body['Año'])) || Number(body['Año']) < 1900 || Number(body['Año']) > 2100)) {
    throw new HttpError(400, 'El año del proyecto no es válido.');
  }
  const set = fields.map((field) => `${PROJECT_COLUMNS[field]} = ?`).join(', ');
  const values = fields.map((field) => body[field]);
  await c.env.DB.prepare(`UPDATE Projects SET ${set} WHERE business_id = ? AND codigo = ?`)
    .bind(...values, c.session.business_id, code).run();
  return json({ ok: true, mensaje: 'Proyecto actualizado correctamente.' });
}

async function deleteProject(c, code) {
  if (!await projectExists(c.env, c.session.business_id, code)) throw new HttpError(404, 'Proyecto no encontrado.');
  const businessId = c.session.business_id;
  const tables = ['tiempo_enlaces', 'tiempo_tareas', 'riesgos', 'metodo', 'costo', 'costo_solicitud', 'costo_riesgo',
    'costo_financiera', 'costo_ordenes_historial', 'costo_ordenes'];
  await c.env.DB.batch([
    ...tables.map((table) => c.env.DB.prepare(`DELETE FROM ${table} WHERE business_id = ? AND codigo = ?`).bind(businessId, code)),
    c.env.DB.prepare('DELETE FROM Projects WHERE business_id = ? AND codigo = ?').bind(businessId, code),
  ]);
  return json({ ok: true, mensaje: 'Proyecto y sus registros relacionados fueron eliminados.' });
}

async function getProject(c, code) {
  const businessId = c.session.business_id;
  const project = await c.env.DB.prepare('SELECT * FROM Projects WHERE business_id = ? AND codigo = ?')
    .bind(businessId, code).first();
  if (!project) throw new HttpError(404, 'Proyecto no encontrado.');
  const [tasks, links, risks, methods, costs, requests, financials] = await Promise.all([
    all(c.env, 'SELECT * FROM tiempo_tareas WHERE business_id = ? AND codigo = ? ORDER BY start_date', businessId, code),
    all(c.env, 'SELECT * FROM tiempo_enlaces WHERE business_id = ? AND codigo = ?', businessId, code),
    all(c.env, 'SELECT * FROM riesgos WHERE business_id = ? AND codigo = ? ORDER BY id', businessId, code),
    all(c.env, 'SELECT * FROM metodo WHERE business_id = ? AND codigo = ? ORDER BY linea, id', businessId, code),
    all(c.env, 'SELECT * FROM costo WHERE business_id = ? AND codigo = ? ORDER BY anio, mes', businessId, code),
    all(c.env, 'SELECT * FROM costo_solicitud WHERE business_id = ? AND codigo = ? ORDER BY fecha DESC', businessId, code),
    all(c.env, 'SELECT * FROM costo_financiera WHERE business_id = ? AND codigo = ? ORDER BY id DESC', businessId, code),
  ]);
  return json({ ...project, tiempo_tareas: tasks, tiempo_enlaces: links, riesgos: risks, metodo: methods, costos: costs, solicitudes: requests, financieras: financials });
}

async function updateTimeMetrics(env, businessId, code) {
  const [tasks, methods] = await Promise.all([
    all(env, 'SELECT start_date, end_date, duration, progress FROM tiempo_tareas WHERE business_id = ? AND codigo = ?', businessId, code),
    all(env, 'SELECT estado FROM metodo WHERE business_id = ? AND codigo = ?', businessId, code),
  ]);
  const average = tasks.length ? tasks.reduce((sum, task) => sum + Number(task.progress || 0), 0) / tasks.length * 100 : 0;
  const startDates = tasks.map((task) => task.start_date).filter(Boolean).sort();
  const endDates = tasks.map((task) => task.end_date).filter(Boolean).sort();
  const duration = tasks.reduce((sum, task) => sum + Number(task.duration || 0), 0);
  const done = methods.filter((method) => Number(method.estado) > 0).length;
  await env.DB.prepare(
    `UPDATE Projects SET PorcentajeTiempo = ?, InicioFinTiempo = ?, DiasTiempo = ?, CalificacionTiempo = ?,
      "PorcentajeMétodo" = ?, ArchivosMetodo = ? WHERE business_id = ? AND codigo = ?`,
  ).bind(
    Math.round(average * 100) / 100,
    startDates.length && endDates.length ? Math.max(0, Math.ceil((Date.parse(endDates.at(-1)) - Date.parse(startDates[0])) / 86400000)) : 0,
    duration,
    duration * 8,
    methods.length ? Math.round((done / methods.length) * 10000) / 100 : 0,
    methods.length,
    businessId,
    code,
  ).run();
}

async function projectChild(c, code) {
  if (!await projectExists(c.env, c.session.business_id, code)) throw new HttpError(404, 'Proyecto no encontrado.');
  return { businessId: c.session.business_id, code };
}

async function projectTime(c, code) {
  const { businessId } = await projectChild(c, code);
  const [tasks, links] = await Promise.all([
    all(c.env, 'SELECT id, text, start_date, duration, progress, parent, open, end_date FROM tiempo_tareas WHERE business_id = ? AND codigo = ?', businessId, code),
    all(c.env, 'SELECT id, source, target, type FROM tiempo_enlaces WHERE business_id = ? AND codigo = ?', businessId, code),
  ]);
  return json({ tareas: tasks, enlaces: links });
}

async function saveTask(c, code, id = null) {
  const { businessId } = await projectChild(c, code);
  const body = await readJson(c.req);
  const taskId = id || text(body.id || uuid(), { required: true, max: 100, label: 'ID de tarea' });
  const name = text(body.text, { required: true, max: 300, label: 'Tarea' });
  const start = text(body.start_date, { required: true, max: 40, label: 'Fecha de inicio' });
  const duration = Number(body.duration);
  if (!Number.isFinite(duration) || duration < 0) throw new HttpError(400, 'La duración no es válida.');
  const progress = Math.max(0, Math.min(1, Number(body.progress) || 0));
  if (id) {
    const result = await c.env.DB.prepare(
      `UPDATE tiempo_tareas SET text = ?, start_date = ?, duration = ?, progress = ?, parent = ?, open = ?, end_date = ?
        WHERE business_id = ? AND codigo = ? AND id = ?`,
    ).bind(name, start, duration, progress, body.parent || null, body.open === false ? 0 : 1, body.end_date || null, businessId, code, id).run();
    if (!result.meta.changes) throw new HttpError(404, 'Tarea no encontrada.');
  } else {
    await c.env.DB.prepare(
      'INSERT INTO tiempo_tareas (id, business_id, codigo, text, start_date, duration, progress, parent, open, end_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(taskId, businessId, code, name, start, duration, progress, body.parent || null, body.open === false ? 0 : 1, body.end_date || null).run();
  }
  await updateTimeMetrics(c.env, businessId, code);
  return json({ ok: true, id: taskId }, id ? 200 : 201);
}

async function saveLink(c, code, id = null) {
  const { businessId } = await projectChild(c, code);
  const body = await readJson(c.req);
  const linkId = id || text(body.id || uuid(), { required: true, max: 100, label: 'ID del enlace' });
  const source = text(body.source, { required: true, max: 100, label: 'Tarea de origen' });
  const target = text(body.target, { required: true, max: 100, label: 'Tarea de destino' });
  const type = text(body.type, { required: true, max: 10, label: 'Tipo de enlace' });
  const tasks = await all(c.env,
    'SELECT id FROM tiempo_tareas WHERE business_id = ? AND codigo = ? AND id IN (?, ?)',
    businessId, code, source, target);
  if (tasks.length !== 2) throw new HttpError(400, 'Las dos tareas del enlace deben pertenecer al proyecto.');
  if (id) {
    const result = await c.env.DB.prepare(
      'UPDATE tiempo_enlaces SET source = ?, target = ?, type = ? WHERE business_id = ? AND codigo = ? AND id = ?',
    ).bind(source, target, type, businessId, code, id).run();
    if (!result.meta.changes) throw new HttpError(404, 'Enlace no encontrado.');
  } else {
    await c.env.DB.prepare(
      'INSERT INTO tiempo_enlaces (id, business_id, codigo, source, target, type) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(linkId, businessId, code, source, target, type).run();
  }
  return json({ ok: true, id: linkId }, id ? 200 : 201);
}

async function projectMethods(c, code) {
  const { businessId } = await projectChild(c, code);
  return json({
    metodos: await all(c.env, 'SELECT * FROM metodo WHERE business_id = ? AND codigo = ? ORDER BY linea, id', businessId, code),
    documentacion_necesaria: {},
  });
}

async function saveMethod(c, code, id = null) {
  const { businessId } = await projectChild(c, code);
  const body = await readJson(c.req);
  if (id) {
    const fields = ['tipo', 'linea', 'documento', 'descripcion', 'estado', 'observaciones'].filter((field) => body[field] !== undefined);
    if (!fields.length) throw new HttpError(400, 'No hay campos para actualizar.');
    const sql = fields.map((field) => `${field} = ?`).join(', ');
    const result = await c.env.DB.prepare(`UPDATE metodo SET ${sql} WHERE business_id = ? AND codigo = ? AND id = ?`)
      .bind(...fields.map((field) => body[field]), businessId, code, id).run();
    if (!result.meta.changes) throw new HttpError(404, 'Documento de método no encontrado.');
  } else {
    await c.env.DB.prepare(
      'INSERT INTO metodo (business_id, codigo, tipo, linea, documento, descripcion, estado) VALUES (?, ?, ?, ?, ?, ?, 0)',
    ).bind(businessId, code, text(body.tipo, { required: true, max: 40, label: 'Tipo' }),
      text(body.linea, { required: true, max: 80, label: 'Línea' }), body.documento || null,
      text(body.descripcion, { required: true, max: 1000, label: 'Descripción' })).run();
  }
  await updateTimeMetrics(c.env, businessId, code);
  return json({ ok: true });
}

async function projectRisks(c, code) {
  const { businessId } = await projectChild(c, code);
  return json({
    riesgos: await all(c.env, 'SELECT * FROM riesgos WHERE business_id = ? AND codigo = ? ORDER BY id', businessId, code),
    riesgo_tipo: await all(c.env, 'SELECT id, categoria, subcategoria, riesgo FROM riesgo_tipo WHERE business_id = ?', businessId),
  });
}

async function saveRisk(c, code, id = null) {
  const { businessId } = await projectChild(c, code);
  const body = await readJson(c.req);
  const fields = ['tipo', 'descripcion_riesgo', 'descripcion_causa', 'descripcion_impacto',
    'evalucion_probabilidad', 'evalucion_impacto', 'evalucion_nivel', 'estrategia_estrategia',
    'estrategia_preventivas', 'estrategia_estado', 'postplan_probabilidad', 'postplan_impacto',
    'postplan_amenaza', 'correctivas_descripcion', 'correctivas_estado'];
  if (id) {
    const present = fields.filter((field) => body[field] !== undefined);
    if (!present.length) throw new HttpError(400, 'No hay campos para actualizar.');
    const result = await c.env.DB.prepare(
      `UPDATE riesgos SET ${present.map((field) => `${field} = ?`).join(', ')} WHERE business_id = ? AND codigo = ? AND id = ?`,
    ).bind(...present.map((field) => body[field]), businessId, code, id).run();
    if (!result.meta.changes) throw new HttpError(404, 'Riesgo no encontrado.');
  } else {
    await c.env.DB.prepare(
      `INSERT INTO riesgos (business_id, codigo, fecha, ${fields.join(', ')})
       VALUES (?, ?, ?, ${fields.map(() => '?').join(', ')})`,
    ).bind(businessId, code, new Date().toISOString().slice(0, 19).replace('T', ' '), ...fields.map((field) => body[field] ?? null)).run();
  }
  return json({ ok: true });
}

async function projectCosts(c, code) {
  const { businessId } = await projectChild(c, code);
  const [costs, requests, orders, financials, risks] = await Promise.all([
    all(c.env, 'SELECT * FROM costo WHERE business_id = ? AND codigo = ? ORDER BY anio, mes', businessId, code),
    all(c.env, 'SELECT * FROM costo_solicitud WHERE business_id = ? AND codigo = ? ORDER BY fecha DESC', businessId, code),
    all(c.env, 'SELECT * FROM costo_ordenes WHERE business_id = ? AND codigo = ? ORDER BY id DESC', businessId, code),
    all(c.env, 'SELECT * FROM costo_financiera WHERE business_id = ? AND codigo = ? ORDER BY id DESC', businessId, code),
    all(c.env, 'SELECT * FROM costo_riesgo WHERE business_id = ? AND codigo = ? ORDER BY fecha DESC', businessId, code),
  ]);
  return json({ costo: costs, costo_solicitud: requests, costo_ordenes: orders, costo_financiera: financials, costo_riesgos: risks });
}

async function saveCost(c, code, id = null) {
  const { businessId } = await projectChild(c, code);
  const body = await readJson(c.req);
  if (id) {
    const values = ['valor_presupuesto', 'valor_ejecutado'].map((field) => body[field]);
    if (values.some((value) => value === undefined || !Number.isFinite(Number(value)))) {
      throw new HttpError(400, 'El presupuesto y el valor ejecutado deben ser números.');
    }
    const result = await c.env.DB.prepare(
      'UPDATE costo SET valor_presupuesto = ?, valor_ejecutado = ? WHERE business_id = ? AND codigo = ? AND id = ?',
    ).bind(...values.map(Number), businessId, code, id).run();
    if (!result.meta.changes) throw new HttpError(404, 'Registro de costo no encontrado.');
    return json({ ok: true });
  }
  const year = Number(body.anio);
  if (!Number.isInteger(year) || !body.mes || !body.tipo) throw new HttpError(400, 'Año, mes y tipo son obligatorios.');
  const result = await c.env.DB.prepare(
    'INSERT INTO costo (business_id, codigo, anio, mes, valor_presupuesto, valor_ejecutado, tipo) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).bind(businessId, code, year, text(body.mes, { max: 30 }), Number(body.valor_presupuesto) || 0,
    Number(body.valor_ejecutado) || 0, text(body.tipo, { required: true, max: 100 })).run();
  return json({ ok: true, id: result.meta.last_row_id }, 201);
}

async function deleteCost(c, code, id) {
  const { businessId } = await projectChild(c, code);
  const result = await c.env.DB.prepare('DELETE FROM costo WHERE business_id = ? AND codigo = ? AND id = ?')
    .bind(businessId, code, id).run();
  if (!result.meta.changes) throw new HttpError(404, 'Registro de costo no encontrado.');
  return json({ ok: true });
}

async function saveFinancial(c, code) {
  const { businessId } = await projectChild(c, code);
  const body = await readJson(c.req);
  const annual = Number(body.ahorro_anual ?? body.Anual);
  if (!Number.isFinite(annual) || annual === 0) throw new HttpError(400, 'El ahorro anual debe ser un número distinto de cero.');
  const result = await c.env.DB.prepare(
    `INSERT INTO costo_financiera
      (business_id, codigo, fecha, ahorro_mensual, ahorro_anual, vpn, tir, payback, comentario)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    businessId, code, body.fecha || new Date().toISOString().slice(0, 16).replace('T', ' '),
    body.ahorro_mensual ?? body.Mensual ?? 0, annual, body.vpn ?? body.VPN ?? 0,
    body.tir ?? body.TIR ?? 0, body.payback ?? body.Payback ?? 0, body.comentario ?? body.Comentario ?? '',
  ).run();
  return json({ ok: true, id: result.meta.last_row_id }, 201);
}

async function saveCostRisk(c, code) {
  const { businessId } = await projectChild(c, code);
  const body = await readJson(c.req);
  const probability = Number(body.probabilidad);
  const impact = Number(body.impacto ?? body.impacto_cuantificado);
  if (!Number.isFinite(probability) || !Number.isFinite(impact) || probability < 0 || probability > 100) {
    throw new HttpError(400, 'La probabilidad debe estar entre 0 y 100 y el impacto debe ser numérico.');
  }
  const level = Math.round((probability / 100) * impact * 100) / 100;
  const result = await c.env.DB.prepare(
    `INSERT INTO costo_riesgo
      (business_id, codigo, fecha, categoria, probabilidad, impacto, impactodetallado, nivelderiesgo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    businessId, code, body.fecha || new Date().toISOString().slice(0, 16).replace('T', ' '),
    text(body.categoria, { required: true, max: 100, label: 'Categoría' }), probability, impact,
    text(body.impactodetallado ?? body.impacto_detallado, { max: 1000 }), String(level),
  ).run();
  return json({ ok: true, id: result.meta.last_row_id, nivelderiesgo: level }, 201);
}

async function saveCostRequest(c, code) {
  const { businessId } = await projectChild(c, code);
  const body = await readJson(c.req);
  const result = await c.env.DB.prepare(
    `INSERT INTO costo_solicitud (business_id, codigo, fecha, autor, capex, gcapex, opex, comentario)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    businessId, code, body.fecha || new Date().toISOString().slice(0, 16).replace('T', ' '),
    text(body.autor, { max: 100 }), Number(body.capex) || 0, Number(body.gcapex) || 0,
    Number(body.opex) || 0, text(body.comentario, { max: 1000 }),
  ).run();
  return json({ ok: true, id: result.meta.last_row_id }, 201);
}

const CONFIG_TABLES = {
  plataformas: { table: 'Plataforma', fields: ['nombre', 'color'] },
  responsables: { table: 'responsables', fields: ['siglas', 'nombre', 'plataforma', 'area'] },
  distribuciones: { table: 'DistribucionEstrategica', fields: ['categoria', 'subtitulo', 'puntos_clave'] },
  inversiones: { table: 'TipoInversion', fields: ['nombre', 'descripcion', 'icono'] },
  ponderaciones: { table: 'PonderacionMCT', fields: ['tipo', 'tiempo', 'costo', 'metodo', 'total'] },
};

async function getConfig(c) {
  const output = {};
  for (const [key, config] of Object.entries(CONFIG_TABLES)) {
    output[key] = await all(c.env, `SELECT * FROM ${config.table} WHERE business_id = ? ORDER BY id`, c.session.business_id);
  }
  output.anos = (await all(c.env, 'SELECT DISTINCT "Año" AS year FROM Projects WHERE business_id = ? AND "Año" IS NOT NULL ORDER BY "Año" DESC', c.session.business_id))
    .map((row) => row.year);
  return json(output);
}

async function addConfig(c, key) {
  const config = CONFIG_TABLES[key];
  if (!config) throw new HttpError(404, 'Configuración no encontrada.');
  const body = await readJson(c.req);
  for (const field of config.fields) {
    if (field !== 'color' && !text(body[field], { required: true, max: 1000, label: field })) {
      throw new HttpError(400, `${field} es requerido.`);
    }
  }
  const values = config.fields.map((field) => {
    if (field === 'puntos_clave' && Array.isArray(body[field])) return body[field].join('|');
    return body[field] ?? null;
  });
  const result = await c.env.DB.prepare(
    `INSERT INTO ${config.table} (business_id, ${config.fields.join(', ')}) VALUES (?, ${config.fields.map(() => '?').join(', ')})`,
  ).bind(c.session.business_id, ...values).run();
  return json({ ok: true, id: result.meta.last_row_id }, 201);
}

add('GET', /^\/api\/auth\/invite$/, 'public', async (c) => {
  const token = new URL(c.req.url).searchParams.get('token');
  const user = await inviteUser(c.env, token);
  if (!user) throw new HttpError(404, 'Este link ya no es válido. Pide uno nuevo.');
  return json({ email: user.email, name: user.name, reset: Boolean(user.pin_hash) }, 200, { 'cache-control': 'no-store' });
});
add('GET', /^\/api\/public\/config$/, 'public', async (c) => json({
  app: APP.nombre,
  turnstileSiteKey: c.env.TURNSTILE_SITE_KEY || null,
}));
add('POST', /^\/api\/auth\/login$/, 'public', login);
add('POST', /^\/api\/auth\/invite$/, 'public', acceptInvite);
add('POST', /^\/api\/auth\/logout$/, 'session', async (c) => {
  await c.env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(c.session.session_id).run();
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', c.req) });
});
add('POST', /^\/api\/auth\/business$/, 'session', async (c) => {
  const body = await readJson(c.req);
  const business = (await loginBusinesses(c.env, c.session.user_id))
    .find((item) => item.id === body.businessId);
  if (!business) throw new HttpError(403, 'No tienes acceso a ese negocio.');
  await c.env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(c.session.session_id).run();
  const token = await createSession(c.env, c.session, business.id);
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(token, c.req), 'cache-control': 'no-store' });
});
add('POST', /^\/api\/auth\/password$/, 'session', async (c) => {
  const body = await readJson(c.req);
  const user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(c.session.user_id).first();
  if (!await authenticatePassword(c.env, user, body.current)) {
    throw new HttpError(401, 'La contraseña actual no es correcta.');
  }
  await setPassword(c.env, user.id, body.password);
  await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id).run();
  const token = await createSession(c.env, user, c.session.business_id);
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(token, c.req), 'cache-control': 'no-store' });
});
add('GET', /^\/api\/me$/, 'session', async (c) => {
  const modules = await visibleModules(
    c.env,
    c.session.business_id,
    c.session.role,
    parseMemberModules(c.session.modulos),
  );
  const settings = await c.env.DB.prepare(
    'SELECT tema, modo, logo_key FROM business_settings WHERE business_id = ?',
  ).bind(c.session.business_id).first();
  return json({
    app: APP,
    user: { id: c.session.user_id, email: c.session.email, name: c.session.name },
    role: c.session.role,
    business: {
      id: c.session.business_id,
      name: c.session.business_name,
      slug: c.session.business_slug,
      readOnly: c.session.read_only,
      paidUntil: c.session.paid_until || null,
    },
    businesses: await loginBusinesses(c.env, c.session.user_id),
    modules: modules.map((module) => ({
      id: module.id,
      nombre: module.nombre,
      version: module.version || null,
      icono: module.icono || 'bi-grid',
      descripcion: module.descripcion || null,
      ruta: module.menu?.ruta || `/staff/${module.id}.html`,
      orden: module.menu?.orden ?? 99,
      permisos: module.permisos || {},
      tipo: module.tipo,
    })),
    settings: {
      tema: settings?.tema || APP.tema,
      modo: settings?.modo === 'dark' ? 'dark' : 'light',
      logo: settings?.logo_key ? '/api/settings/logo' : null,
    },
  });
});
add('GET', /^\/api\/team$/, 'manager', async (c) => {
  const members = await all(c.env,
    `SELECT u.id, u.email, u.name, m.role, (u.pin_hash IS NOT NULL) AS has_password
       FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.business_id = ? ORDER BY m.role, u.email`,
    c.session.business_id);
  return json({ items: members.map((member) => ({
    id: member.id, email: member.email, name: member.name, role: member.role,
    status: member.has_password ? 'active' : 'invited',
  })) });
});
add('POST', /^\/api\/team$/, 'manager-write', addMember);
add('GET', /^\/api\/config$/, 'tenant', getConfig);
add('POST', /^\/api\/config\/([^/]+)$/, 'manager-write', (c, match) => addConfig(c, decodeURIComponent(match[1])));
add('GET', /^\/api\/projects$/, 'tenant', listProjects);
add('POST', /^\/api\/projects$/, 'tenant-write', createProject);
add('GET', /^\/api\/projects\/([^/]+)$/, 'tenant', (c, match) => getProject(c, decodeURIComponent(match[1])));
add('PATCH', /^\/api\/projects\/([^/]+)$/, 'tenant-write', (c, match) => updateProject(c, decodeURIComponent(match[1])));
add('DELETE', /^\/api\/projects\/([^/]+)$/, 'tenant-write', (c, match) => deleteProject(c, decodeURIComponent(match[1])));
add('GET', /^\/api\/projects\/([^/]+)\/time$/, 'tenant', (c, match) => projectTime(c, decodeURIComponent(match[1])));
add('POST', /^\/api\/projects\/([^/]+)\/tasks$/, 'tenant-write', (c, match) => saveTask(c, decodeURIComponent(match[1])));
add('PATCH', /^\/api\/projects\/([^/]+)\/tasks\/([^/]+)$/, 'tenant-write', (c, match) =>
  saveTask(c, decodeURIComponent(match[1]), decodeURIComponent(match[2])));
add('DELETE', /^\/api\/projects\/([^/]+)\/tasks\/([^/]+)$/, 'tenant-write', async (c, match) => {
  const code = decodeURIComponent(match[1]);
  const id = decodeURIComponent(match[2]);
  const { businessId } = await projectChild(c, code);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM tiempo_enlaces WHERE business_id = ? AND codigo = ? AND (source = ? OR target = ?)')
      .bind(businessId, code, id, id),
    c.env.DB.prepare('DELETE FROM tiempo_tareas WHERE business_id = ? AND codigo = ? AND id = ?').bind(businessId, code, id),
  ]);
  await updateTimeMetrics(c.env, businessId, code);
  return json({ ok: true });
});
add('POST', /^\/api\/projects\/([^/]+)\/links$/, 'tenant-write', (c, match) => saveLink(c, decodeURIComponent(match[1])));
add('PATCH', /^\/api\/projects\/([^/]+)\/links\/([^/]+)$/, 'tenant-write', (c, match) =>
  saveLink(c, decodeURIComponent(match[1]), decodeURIComponent(match[2])));
add('DELETE', /^\/api\/projects\/([^/]+)\/links\/([^/]+)$/, 'tenant-write', async (c, match) => {
  const code = decodeURIComponent(match[1]);
  const { businessId } = await projectChild(c, code);
  const result = await c.env.DB.prepare('DELETE FROM tiempo_enlaces WHERE business_id = ? AND codigo = ? AND id = ?')
    .bind(businessId, code, decodeURIComponent(match[2])).run();
  if (!result.meta.changes) throw new HttpError(404, 'Enlace no encontrado.');
  return json({ ok: true });
});
add('GET', /^\/api\/projects\/([^/]+)\/methods$/, 'tenant', (c, match) => projectMethods(c, decodeURIComponent(match[1])));
add('POST', /^\/api\/projects\/([^/]+)\/methods$/, 'tenant-write', (c, match) => saveMethod(c, decodeURIComponent(match[1])));
add('PATCH', /^\/api\/projects\/([^/]+)\/methods\/(\d+)$/, 'tenant-write', (c, match) =>
  saveMethod(c, decodeURIComponent(match[1]), Number(match[2])));
add('DELETE', /^\/api\/projects\/([^/]+)\/methods\/(\d+)$/, 'tenant-write', async (c, match) => {
  const code = decodeURIComponent(match[1]);
  const { businessId } = await projectChild(c, code);
  const result = await c.env.DB.prepare('DELETE FROM metodo WHERE business_id = ? AND codigo = ? AND id = ?')
    .bind(businessId, code, Number(match[2])).run();
  if (!result.meta.changes) throw new HttpError(404, 'Documento de método no encontrado.');
  await updateTimeMetrics(c.env, businessId, code);
  return json({ ok: true });
});
add('GET', /^\/api\/projects\/([^/]+)\/risks$/, 'tenant', (c, match) => projectRisks(c, decodeURIComponent(match[1])));
add('POST', /^\/api\/projects\/([^/]+)\/risks$/, 'tenant-write', (c, match) => saveRisk(c, decodeURIComponent(match[1])));
add('PATCH', /^\/api\/projects\/([^/]+)\/risks\/(\d+)$/, 'tenant-write', (c, match) =>
  saveRisk(c, decodeURIComponent(match[1]), Number(match[2])));
add('DELETE', /^\/api\/projects\/([^/]+)\/risks\/(\d+)$/, 'tenant-write', async (c, match) => {
  const { businessId } = await projectChild(c, decodeURIComponent(match[1]));
  const result = await c.env.DB.prepare('DELETE FROM riesgos WHERE business_id = ? AND codigo = ? AND id = ?')
    .bind(businessId, decodeURIComponent(match[1]), Number(match[2])).run();
  if (!result.meta.changes) throw new HttpError(404, 'Riesgo no encontrado.');
  return json({ ok: true });
});
add('GET', /^\/api\/projects\/([^/]+)\/costs$/, 'tenant', (c, match) => projectCosts(c, decodeURIComponent(match[1])));
add('POST', /^\/api\/projects\/([^/]+)\/costs$/, 'tenant-write', (c, match) => saveCost(c, decodeURIComponent(match[1])));
add('PATCH', /^\/api\/projects\/([^/]+)\/costs\/(\d+)$/, 'tenant-write', (c, match) =>
  saveCost(c, decodeURIComponent(match[1]), Number(match[2])));
add('DELETE', /^\/api\/projects\/([^/]+)\/costs\/(\d+)$/, 'tenant-write', (c, match) =>
  deleteCost(c, decodeURIComponent(match[1]), Number(match[2])));
add('POST', /^\/api\/projects\/([^/]+)\/financials$/, 'tenant-write', (c, match) =>
  saveFinancial(c, decodeURIComponent(match[1])));
add('POST', /^\/api\/projects\/([^/]+)\/cost-risks$/, 'tenant-write', (c, match) =>
  saveCostRisk(c, decodeURIComponent(match[1])));
add('POST', /^\/api\/projects\/([^/]+)\/cost-requests$/, 'tenant-write', (c, match) =>
  saveCostRequest(c, decodeURIComponent(match[1])));
add('GET', /^\/api\/proyectos\/dashboard$/, 'tenant', async (c) => {
  const businessId = c.session.business_id;
  const result = await c.env.DB.prepare(
    `SELECT COUNT(*) AS total,
      SUM(CASE WHEN Estado NOT IN ('Borrador','Pausa','Cancelado','Terminado') THEN 1 ELSE 0 END) AS activos,
      SUM(CASE WHEN Estado = 'Terminado' THEN 1 ELSE 0 END) AS terminados,
      COALESCE(SUM(Presupuesto), 0) AS presupuesto
     FROM Projects WHERE business_id = ?`,
  ).bind(businessId).first();
  return json({ ...result, anio_actual: Number(dateToday().slice(0, 4)) });
});

export async function dispatchApi(request, env) {
  const url = new URL(request.url);
  for (const route of routes) {
    const match = route.pattern.exec(url.pathname);
    if (!match) continue;
    if (route.method !== request.method) continue;
    const c = { req: request, env, url, session: null };
    if (route.access === 'session') c.session = await requireSession(request, env);
    if (route.access === 'tenant' || route.access === 'manager') c.session = await requireSession(request, env);
    if (route.access === 'tenant-write') c.session = await requireSession(request, env, { writable: true });
    if (route.access === 'manager-write') c.session = await requireSession(request, env, { writable: true });
    if (['manager', 'manager-write'].includes(route.access) && !['owner', 'admin'].includes(c.session.role)) {
      throw new HttpError(403, 'Requiere rol de administrador del negocio.');
    }
    if (c.session && (url.pathname.startsWith('/api/projects/') || url.pathname === '/api/projects'
      || url.pathname.startsWith('/api/proyectos/'))) {
      await requireModule(c, 'proyectos');
    }
    return route.handler(c, match);
  }
  throw new HttpError(404, 'Ruta no encontrada.');
}
