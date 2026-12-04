import { HttpError, email, json, readJson, text, validDate } from './http.js';
import { uuid } from './db.js';
import { createInvite, createSession, sessionCookie, sha256 } from './auth.js';
import { APP, allModules } from './lib/modules.js';

const trustedRequests = new WeakSet();
const RESERVED = new Set([
  'admin', 'api', 'app', 'assets', 'c', 'chat', 'icons', 'js', 'l', 'login',
  'm', 'platform', 'staff', 'v1', 'validar', 'css',
]);
const TABLE_NAME = /^[A-Za-z][A-Za-z0-9_]{1,40}$/;

export function invitePath(token) {
  return `/#invite=${token}`;
}

const slugify = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'negocio';

async function uniqueSlug(env, wanted) {
  const base = slugify(wanted);
  for (let attempt = 0; attempt < 8; attempt++) {
    const slug = attempt ? `${base}-${crypto.randomUUID().slice(0, 4)}` : base;
    if (!RESERVED.has(slug)
      && !await env.DB.prepare('SELECT 1 FROM businesses WHERE slug = ?').bind(slug).first()) return slug;
  }
  throw new HttpError(409, 'No se pudo generar una dirección única.');
}

async function businesses(env, id = null, archived = false) {
  const statement = env.DB.prepare(
    `SELECT id, name, slug, email, created_at, paid_until, status, archived_at
       FROM businesses
      WHERE ${id ? 'id = ?' : `archived_at IS ${archived ? 'NOT NULL' : 'NULL'}`}
      ORDER BY created_at DESC`,
  );
  const result = await (id ? statement.bind(id) : statement).all();
  const rows = result.results || [];
  const output = [];
  for (const business of rows) {
    const users = await env.DB.prepare(
      `SELECT u.id, u.email, u.name, u.pin_hash, m.role
         FROM memberships m JOIN users u ON u.id = m.user_id
        WHERE m.business_id = ?
        ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.email`,
    ).bind(business.id).all();
    const archivedAt = business.archived_at || null;
    const createdAt = String(business.created_at || '');
    const paidUntil = business.paid_until || null;
    output.push({
      id: business.id,
      name: business.name,
      slug: business.slug || null,
      created_at: createdAt.includes('T') ? createdAt : `${createdAt.replace(' ', 'T')}Z`,
      paid_until: paidUntil,
      read_only: Boolean(paidUntil && paidUntil < new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10)),
      archived_at: archivedAt,
      purge_on: archivedAt
        ? new Date(Date.parse(archivedAt.endsWith('Z') ? archivedAt : `${archivedAt}Z`) + 20 * 86400000).toISOString().slice(0, 10)
        : null,
      users: (users.results || []).map((user) => ({
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        status: user.pin_hash ? 'active' : 'invited',
        invite_path: null,
      })),
    });
  }
  return output;
}

async function addMember(env, businessId, mail, name, role) {
  const db = env.DB;
  let user = await db.prepare('SELECT id FROM users WHERE email = ?').bind(mail).first();
  const userId = user?.id || uuid();
  const statements = [];
  if (!user) {
    statements.push(db.prepare('INSERT INTO users (id, email, name) VALUES (?, ?, ?)')
      .bind(userId, mail, name || mail.split('@')[0]));
  } else if (name) {
    statements.push(db.prepare('UPDATE users SET name = ? WHERE id = ?').bind(name, userId));
  }
  if (role === 'owner') {
    statements.push(db.prepare("UPDATE memberships SET role = 'admin' WHERE business_id = ? AND role = 'owner' AND user_id <> ?")
      .bind(businessId, userId));
  }
  statements.push(db.prepare(
    `INSERT INTO memberships (user_id, business_id, role) VALUES (?, ?, ?)
     ON CONFLICT (user_id, business_id) DO UPDATE SET role = excluded.role`,
  ).bind(userId, businessId, role));
  await db.batch(statements);
  return { id: userId, invite_path: invitePath(await createInvite(env, userId)) };
}

async function moduleUsage(env, businessId) {
  const usage = {};
  const modules = await allModules(env);
  for (const module of modules.filter((item) => item.tipo === 'propio')) {
    let count = 0;
    for (const table of module.tablas || []) {
      if (!TABLE_NAME.test(table)) continue;
      const row = await env.DB.prepare(`SELECT COUNT(*) AS count FROM "${table}" WHERE business_id = ?`)
        .bind(businessId).first();
      count += Number(row?.count || 0);
    }
    usage[module.id] = count;
  }
  if (modules.some((item) => item.central)) {
    if (!env.MODULOS) throw new HttpError(503, 'Falta la conexión con Diwilo Modulos.');
    const central = await env.MODULOS.uso(APP.id, businessId);
    for (const module of modules.filter((item) => item.central)) usage[module.id] = central[module.id] ?? 0;
  }
  return usage;
}

async function platformRoute(request, env, method, path) {
  const db = env.DB;
  const url = new URL(request.url);

  if (method === 'GET' && path === '/modules') {
    const modules = await allModules(env);
    return json({
      app: APP.id,
      nombre: APP.nombre,
      modulos: modules.map((module) => ({
        id: module.id,
        nombre: module.nombre,
        version: module.version || null,
        icono: module.icono || null,
        descripcion: module.descripcion || null,
        tipo: module.tipo,
        depende_de: module.depende_de || [],
        permisos: module.permisos || {},
        orden: module.menu?.orden ?? 99,
      })),
    });
  }

  if (method === 'GET' && path === '/modules/sync') {
    const rows = await db.prepare('SELECT business_id, version, synced_at FROM business_modules_sync').all();
    return json({ rows: rows.results || [] });
  }

  if (method === 'GET' && path === '/businesses') {
    return json({ businesses: await businesses(env, null, url.searchParams.get('archived') === '1') });
  }

  if (method === 'POST' && path === '/businesses') {
    const body = await readJson(request);
    const name = text(body.name, { required: true, max: 120, label: 'Nombre' });
    const ownerEmail = email(body.owner_email, { required: true });
    const ownerName = text(body.owner_name, { max: 100 });
    const paidUntil = validDate(body.paid_until ?? null);
    const id = uuid();
    const slug = await uniqueSlug(env, body.slug || name);
    await db.prepare('INSERT INTO businesses (id, name, slug, email, paid_until) VALUES (?, ?, ?, ?, ?)')
      .bind(id, name, slug, ownerEmail, paidUntil).run();
    const owner = await addMember(env, id, ownerEmail, ownerName, 'owner');
    return json({ id, slug, invite_path: owner.invite_path }, 201);
  }

  const moduleBusiness = path.match(/^\/businesses\/([^/]+)\/modules$/);
  if (moduleBusiness) {
    const businessId = decodeURIComponent(moduleBusiness[1]);
    if (method === 'GET') {
      const rows = await db.prepare(
        'SELECT modulo, activo, desde, hasta, synced_at FROM business_modules WHERE business_id = ? ORDER BY modulo',
      ).bind(businessId).all();
      const sync = await db.prepare('SELECT version FROM business_modules_sync WHERE business_id = ?')
        .bind(businessId).first();
      return json({
        modules: rows.results || [],
        managed: Boolean(sync),
        version: sync?.version || null,
        default: !sync && !(rows.results || []).length,
        uso: await moduleUsage(env, businessId),
      });
    }
    if (method === 'PUT') {
      if (!await db.prepare('SELECT 1 FROM businesses WHERE id = ?').bind(businessId).first()) {
        throw new HttpError(404, 'Negocio no encontrado.');
      }
      const body = await readJson(request);
      if (!Array.isArray(body.modules)) throw new HttpError(400, 'modules debe ser una lista.');
      const catalogue = await allModules(env);
      const normalized = body.modules.map((item) => {
        if (!catalogue.some((module) => module.id === item.modulo)) {
          throw new HttpError(400, `Módulo desconocido: ${item.modulo}`);
        }
        return {
          modulo: item.modulo,
          activo: item.activo === false ? 0 : 1,
          desde: validDate(item.desde) ?? null,
          hasta: validDate(item.hasta) ?? null,
        };
      });
      const enabled = new Set(normalized.filter((item) => item.activo).map((item) => item.modulo));
      for (const item of normalized.filter((row) => row.activo)) {
        const module = catalogue.find((candidate) => candidate.id === item.modulo);
        for (const dependency of module.depende_de || []) {
          if (!enabled.has(dependency)) throw new HttpError(409, `${module.nombre} necesita el módulo ${dependency}.`);
        }
      }
      const version = body.version == null ? null : String(body.version).slice(0, 64);
      const statements = [
        db.prepare('DELETE FROM business_modules WHERE business_id = ?').bind(businessId),
        ...normalized.map((item) => db.prepare(
          'INSERT INTO business_modules (business_id, modulo, activo, desde, hasta) VALUES (?, ?, ?, ?, ?)',
        ).bind(businessId, item.modulo, item.activo, item.desde, item.hasta)),
        version
          ? db.prepare(`INSERT INTO business_modules_sync (business_id, version, synced_at)
              VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
              ON CONFLICT(business_id) DO UPDATE SET version = excluded.version, synced_at = excluded.synced_at`)
            .bind(businessId, version)
          : db.prepare('DELETE FROM business_modules_sync WHERE business_id = ?').bind(businessId),
        db.prepare(`INSERT INTO audit_log (business_id, origen, modulo, accion, detalle)
          VALUES (?, 'diwilo', 'modulos', 'Diwilo actualizó los módulos', ?)`)
          .bind(businessId, JSON.stringify(normalized)),
      ];
      await db.batch(statements);
      return json({ ok: true, modules: normalized, version });
    }
  }

  const businessMatch = path.match(/^\/businesses\/([^/]+)$/);
  if (businessMatch) {
    const id = decodeURIComponent(businessMatch[1]);
    if (method === 'GET') {
      const [business] = await businesses(env, id);
      if (!business) throw new HttpError(404, 'Negocio no encontrado.');
      return json(business);
    }
    if (method === 'PATCH') {
      const body = await readJson(request);
      const current = await db.prepare('SELECT id FROM businesses WHERE id = ?').bind(id).first();
      if (!current) throw new HttpError(404, 'Negocio no encontrado.');
      const statements = [];
      if (body.name !== undefined) {
        statements.push(db.prepare("UPDATE businesses SET name = ?, updated_at = datetime('now') WHERE id = ?")
          .bind(text(body.name, { required: true, max: 120, label: 'Nombre' }), id));
      }
      if (body.slug !== undefined) {
        const slug = slugify(text(body.slug, { required: true, max: 40, label: 'Dirección' }));
        if (slug.length < 3 || RESERVED.has(slug)
          || await db.prepare('SELECT id FROM businesses WHERE slug = ? AND id <> ?').bind(slug, id).first()) {
          throw new HttpError(409, 'La dirección no es válida o ya está en uso.');
        }
        statements.push(db.prepare("UPDATE businesses SET slug = ?, updated_at = datetime('now') WHERE id = ?").bind(slug, id));
      }
      if (body.paid_until !== undefined) {
        statements.push(db.prepare("UPDATE businesses SET paid_until = ?, updated_at = datetime('now') WHERE id = ?")
          .bind(validDate(body.paid_until), id));
      }
      if (statements.length) await db.batch(statements);
      return json({ ok: true });
    }
    if (method === 'DELETE') {
      const archivedAt = new Date().toISOString();
      await db.batch([
        db.prepare('UPDATE businesses SET archived_at = ? WHERE id = ?').bind(archivedAt, id),
        db.prepare('DELETE FROM sessions WHERE business_id = ?').bind(id),
      ]);
      return json({ ok: true, archived_at: archivedAt });
    }
  }

  const restore = path.match(/^\/businesses\/([^/]+)\/restore$/);
  if (method === 'POST' && restore) {
    const result = await db.prepare('UPDATE businesses SET archived_at = NULL WHERE id = ? AND archived_at IS NOT NULL')
      .bind(decodeURIComponent(restore[1])).run();
    if (!result.meta.changes) throw new HttpError(404, 'El negocio no está archivado.');
    return json({ ok: true });
  }

  const memberCreate = path.match(/^\/businesses\/([^/]+)\/users$/);
  if (method === 'POST' && memberCreate) {
    const id = decodeURIComponent(memberCreate[1]);
    if (!await db.prepare('SELECT id FROM businesses WHERE id = ?').bind(id).first()) {
      throw new HttpError(404, 'Negocio no encontrado.');
    }
    const body = await readJson(request);
    const role = ['owner', 'admin', 'staff'].includes(body.role) ? body.role : null;
    if (!role) throw new HttpError(400, 'El rol debe ser owner, admin o staff.');
    return json(await addMember(env, id, email(body.email, { required: true }), text(body.name, { max: 100 }), role), 201);
  }

  const member = path.match(/^\/businesses\/([^/]+)\/users\/([^/]+)$/);
  if (member) {
    const [, businessId, userId] = member.map(decodeURIComponent);
    if (method === 'PATCH') {
      const body = await readJson(request);
      const current = await db.prepare(
        'SELECT m.role, u.email FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.business_id = ? AND m.user_id = ?',
      ).bind(businessId, userId).first();
      if (!current) throw new HttpError(404, 'El usuario no pertenece a este negocio.');
      const statements = [];
      if (body.email !== undefined) {
        const nextEmail = email(body.email, { required: true });
        if (await db.prepare('SELECT id FROM users WHERE email = ? AND id <> ?').bind(nextEmail, userId).first()) {
          throw new HttpError(409, 'Ese correo ya tiene otra cuenta en la app.');
        }
        statements.push(db.prepare('UPDATE users SET email = ? WHERE id = ?').bind(nextEmail, userId));
      }
      if (body.role !== undefined) {
        const role = ['owner', 'admin', 'staff'].includes(body.role) ? body.role : null;
        if (!role) throw new HttpError(400, 'El rol debe ser owner, admin o staff.');
        if (current.role === 'owner' && role !== 'owner') throw new HttpError(409, 'Asigna primero otro propietario.');
        if (role === 'owner') {
          statements.push(db.prepare("UPDATE memberships SET role = 'admin' WHERE business_id = ? AND role = 'owner'")
            .bind(businessId));
        }
        statements.push(db.prepare('UPDATE memberships SET role = ? WHERE business_id = ? AND user_id = ?')
          .bind(role, businessId, userId));
      }
      await db.batch(statements);
      return json({ ok: true });
    }
    if (method === 'DELETE') {
      const current = await db.prepare('SELECT role FROM memberships WHERE business_id = ? AND user_id = ?')
        .bind(businessId, userId).first();
      if (!current) throw new HttpError(404, 'El usuario no pertenece a este negocio.');
      if (current.role === 'owner') throw new HttpError(409, 'No se puede quitar al propietario.');
      await db.batch([
        db.prepare('DELETE FROM memberships WHERE business_id = ? AND user_id = ?').bind(businessId, userId),
        db.prepare('DELETE FROM sessions WHERE business_id = ? AND user_id = ?').bind(businessId, userId),
      ]);
      return json({ ok: true });
    }
  }

  const sso = path.match(/^\/businesses\/([^/]+)\/sso$/);
  if (method === 'POST' && sso) {
    const id = decodeURIComponent(sso[1]);
    const owner = await db.prepare(
      `SELECT u.id, b.slug FROM memberships m JOIN users u ON u.id = m.user_id
        JOIN businesses b ON b.id = m.business_id
       WHERE m.business_id = ? AND m.role = 'owner' AND b.archived_at IS NULL`,
    ).bind(id).first();
    if (!owner) throw new HttpError(404, 'El negocio no tiene propietario o está archivado.');
    const ticket = [...crypto.getRandomValues(new Uint8Array(32))]
      .map((byte) => byte.toString(16).padStart(2, '0')).join('');
    await db.prepare('INSERT INTO sso_tickets (id, business_id, user_id, expires_at) VALUES (?, ?, ?, ?)')
      .bind(await sha256(ticket), id, owner.id, new Date(Date.now() + 120000).toISOString().slice(0, 19).replace('T', ' ')).run();
    return json({ path: `/api/sso?t=${ticket}` });
  }

  if (method === 'POST' && path === '/purge') {
    const body = await readJson(request);
    const days = Math.max(1, Math.min(365, Number(body.days) || 20));
    const cutoff = new Date(Date.now() - days * 86400000).toISOString();
    const expired = await db.prepare('SELECT id FROM businesses WHERE archived_at IS NOT NULL AND archived_at < ?')
      .bind(cutoff).all();
    if (expired.results?.length) {
      await db.batch(expired.results.map((row) => db.prepare('DELETE FROM businesses WHERE id = ?').bind(row.id)));
      await db.prepare('DELETE FROM users WHERE id NOT IN (SELECT user_id FROM memberships)').run();
    }
    return json({ deleted: expired.results?.length || 0 });
  }

  throw new HttpError(404, 'Ruta de plataforma no encontrada.');
}

export function makePlatformRequest(method, path, body, origin) {
  if (typeof path !== 'string' || !path.startsWith('/')) throw new HttpError(400, 'Ruta inválida.');
  const base = /^https:\/\/[a-z0-9.-]+$/i.test(origin || '') ? origin : 'https://platform.internal';
  const request = new Request(`${base}/api/platform${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined || method === 'GET' ? undefined : JSON.stringify(body),
  });
  trustedRequests.add(request);
  return request;
}

export async function handlePlatform(request, env, method, path) {
  if (!trustedRequests.has(request)) throw new HttpError(401, 'No autorizado.');
  return platformRoute(request, env, method, path.split('?')[0]);
}

export async function handleSso(request, env) {
  const ticket = new URL(request.url).searchParams.get('t') || '';
  if (!/^[a-f0-9]{64}$/.test(ticket)) throw new HttpError(410, 'Este acceso ya se usó o venció.');
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const entry = await env.DB.prepare(
    'DELETE FROM sso_tickets WHERE id = ? AND expires_at > ? RETURNING business_id, user_id',
  ).bind(await sha256(ticket), now).first();
  if (!entry) throw new HttpError(410, 'Este acceso ya se usó o venció.');
  const owner = await env.DB.prepare(
    `SELECT u.id, u.email, b.slug FROM memberships m JOIN users u ON u.id = m.user_id
      JOIN businesses b ON b.id = m.business_id
     WHERE m.business_id = ? AND m.user_id = ? AND m.role = 'owner'
       AND b.status = 'active' AND b.archived_at IS NULL`,
  ).bind(entry.business_id, entry.user_id).first();
  if (!owner) throw new HttpError(410, 'Este acceso ya no es válido.');
  const token = await createSession(env, owner, entry.business_id);
  return new Response(null, {
    status: 302,
    headers: { location: `/${owner.slug}`, 'set-cookie': sessionCookie(token, request), 'cache-control': 'no-store' },
  });
}
