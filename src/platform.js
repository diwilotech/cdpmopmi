import { HttpError, email, json, readJson, text, validDate } from './http.js';
import { uuid } from './db.js';
import { createInvite, sha256 } from './auth.js';

const trustedRequests = new WeakSet();

export function invitePath(token) {
  return `/#invite=${token}`;
}

async function businesses(env, id = null) {
  const rows = id
    ? await env.DB.prepare('SELECT id, name, slug, created_at, paid_until, status FROM businesses WHERE id = ?').bind(id).all()
    : await env.DB.prepare('SELECT id, name, slug, created_at, paid_until, status FROM businesses ORDER BY created_at').all();
  const result = [];
  for (const business of rows.results || []) {
    const users = await env.DB.prepare(
      `SELECT u.id, u.email, u.name, m.role, u.pin_hash
         FROM memberships m JOIN users u ON u.id = m.user_id
        WHERE m.business_id = ? ORDER BY m.role, u.email`,
    ).bind(business.id).all();
    result.push({
      id: business.id,
      name: business.name,
      slug: business.slug || null,
      created_at: business.created_at.includes('T') ? business.created_at : `${business.created_at.replace(' ', 'T')}Z`,
      paid_until: business.paid_until || null,
      read_only: Boolean(business.paid_until && business.paid_until < new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10)),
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
  return result;
}

async function addMember(env, businessId, mail, name, role) {
  const db = env.DB;
  let user = await db.prepare('SELECT id FROM users WHERE email = ?').bind(mail).first();
  const userId = user?.id || uuid();
  if (!user) {
    await db.prepare('INSERT INTO users (id, email, name) VALUES (?, ?, ?)').bind(userId, mail, name || null).run();
  } else if (name) {
    await db.prepare('UPDATE users SET name = ? WHERE id = ?').bind(name, userId).run();
  }
  const existing = await db.prepare('SELECT role FROM memberships WHERE business_id = ? AND user_id = ?')
    .bind(businessId, userId).first();
  if (existing?.role === 'owner' && role !== 'owner') {
    throw new HttpError(409, 'Es el propietario: asigna primero otro propietario.');
  }
  const statements = [];
  if (role === 'owner') {
    statements.push(db.prepare("UPDATE memberships SET role = 'admin' WHERE business_id = ? AND role = 'owner' AND user_id <> ?")
      .bind(businessId, userId));
  }
  statements.push(db.prepare(
    `INSERT INTO memberships (user_id, business_id, role) VALUES (?, ?, ?)
     ON CONFLICT (user_id, business_id) DO UPDATE SET role = excluded.role`,
  ).bind(userId, businessId, role));
  await db.batch(statements);
  const token = await createInvite(env, userId);
  return { id: userId, invite_path: invitePath(token) };
}

async function platformRoute(request, env, method, path) {
  const db = env.DB;

  if (method === 'GET' && path === '/businesses') {
    return json({ businesses: await businesses(env) });
  }

  if (method === 'POST' && path === '/businesses') {
    const body = await readJson(request);
    const name = text(body.name, { required: true, max: 120, label: 'Nombre' });
    const ownerEmail = email(body.owner_email, { required: true });
    const ownerName = text(body.owner_name, { max: 100 });
    const paidUntil = validDate(body.paid_until ?? null);
    const slug = body.slug ? text(body.slug, { max: 40 }).toLowerCase() : null;
    if (slug && !/^[a-z0-9-]{3,40}$/.test(slug)) throw new HttpError(400, 'El identificador no es válido.');
    if (slug === 'platform') throw new HttpError(409, 'Ese identificador está reservado.');
    if (slug && await db.prepare('SELECT id FROM businesses WHERE slug = ?').bind(slug).first()) {
      throw new HttpError(409, 'Ese identificador ya existe.');
    }
    const id = uuid();
    const existingUser = await db.prepare('SELECT id FROM users WHERE email = ?').bind(ownerEmail).first();
    const userId = existingUser?.id || uuid();
    const token = crypto.getRandomValues(new Uint8Array(32));
    const inviteToken = [...token].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    const inviteHash = await sha256(inviteToken);
    const statements = [
      db.prepare('INSERT INTO businesses (id, name, slug, email, paid_until) VALUES (?, ?, ?, ?, ?)')
        .bind(id, name, slug, ownerEmail, paidUntil),
    ];
    statements.push(existingUser
      ? db.prepare('UPDATE users SET name = COALESCE(?, name), invite_hash = ? WHERE id = ?')
        .bind(ownerName || null, inviteHash, userId)
      : db.prepare('INSERT INTO users (id, email, name, invite_hash) VALUES (?, ?, ?, ?)')
        .bind(userId, ownerEmail, ownerName || null, inviteHash));
    statements.push(db.prepare("INSERT INTO memberships (user_id, business_id, role) VALUES (?, ?, 'owner')")
      .bind(userId, id));
    await db.batch(statements);
    return json({ id, slug, invite_path: invitePath(inviteToken) }, 201);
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
      if (body.paid_until !== undefined) {
        statements.push(db.prepare("UPDATE businesses SET paid_until = ?, updated_at = datetime('now') WHERE id = ?")
          .bind(validDate(body.paid_until), id));
      }
      if (statements.length) await db.batch(statements);
      return json({ ok: true });
    }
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

  const memberDelete = path.match(/^\/businesses\/([^/]+)\/users\/([^/]+)$/);
  if (method === 'DELETE' && memberDelete) {
    const [, businessId, userId] = memberDelete.map(decodeURIComponent);
    const member = await db.prepare('SELECT role FROM memberships WHERE business_id = ? AND user_id = ?')
      .bind(businessId, userId).first();
    if (!member) throw new HttpError(404, 'El usuario no pertenece a este negocio.');
    if (member.role === 'owner') throw new HttpError(409, 'No se puede quitar al propietario.');
    await db.batch([
      db.prepare('DELETE FROM memberships WHERE business_id = ? AND user_id = ?').bind(businessId, userId),
      db.prepare('DELETE FROM sessions WHERE business_id = ? AND user_id = ?').bind(businessId, userId),
    ]);
    return json({ ok: true });
  }

  throw new HttpError(404, 'Ruta de plataforma no encontrada.');
}

export function makePlatformRequest(method, path, body, origin) {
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
  return platformRoute(request, env, method, path);
}
