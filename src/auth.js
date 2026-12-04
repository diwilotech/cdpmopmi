import { getCookie, HttpError } from './http.js';
import { isExpired, todayColombia, uuid } from './db.js';

export const SESSION_COOKIE = 'pmopmi_sid';
const SESSION_HOURS = 12;
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
const ITERATIONS = 100000;
const encoder = new TextEncoder();

const toHex = (value) => [...new Uint8Array(value)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
const fromHex = (value) => new Uint8Array(value.match(/../g).map((part) => Number.parseInt(part, 16)));

export async function sha256(value) {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
}

function randomHex(bytes) {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}

async function passwordHash(password, salt = randomHex(16)) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(salt), iterations: ITERATIONS },
    key,
    256,
  );
  return { hash: toHex(bits), salt };
}

export async function createInvite(env, userId) {
  const token = randomHex(32);
  await env.DB.prepare('UPDATE users SET invite_hash = ? WHERE id = ?').bind(await sha256(token), userId).run();
  return token;
}

export async function inviteUser(env, token) {
  if (!/^[0-9a-f]{64}$/.test(String(token || ''))) return null;
  return env.DB.prepare('SELECT id, email, name, pin_hash FROM users WHERE invite_hash = ?')
    .bind(await sha256(token)).first();
}

export async function setPassword(env, userId, password) {
  const value = String(password || '');
  if (value.length < 8 || value.length > 200) {
    throw new HttpError(400, 'La contraseña debe tener entre 8 y 200 caracteres.');
  }
  const { hash, salt } = await passwordHash(value);
  await env.DB.prepare(
    'UPDATE users SET pin_hash = ?, pin_salt = ?, failed_pins = 0, locked_until = NULL, invite_hash = NULL WHERE id = ?',
  ).bind(hash, salt, userId).run();
}

export async function consumeInvite(env, userId, token, password) {
  const value = String(password || '');
  if (value.length < 8 || value.length > 200) {
    throw new HttpError(400, 'La contraseña debe tener entre 8 y 200 caracteres.');
  }
  const [{ hash, salt }, inviteHash] = await Promise.all([passwordHash(value), sha256(token)]);
  const result = await env.DB.prepare(
    `UPDATE users SET pin_hash = ?, pin_salt = ?, failed_pins = 0, locked_until = NULL, invite_hash = NULL
      WHERE id = ? AND invite_hash = ?`,
  ).bind(hash, salt, userId, inviteHash).run();
  if (!result.meta.changes) throw new HttpError(404, 'Este link ya no es válido. Pide uno nuevo.');
}

export async function authenticatePassword(env, user, password) {
  const input = String(password || '');
  if (!user || !user.pin_hash) {
    await passwordHash(input);
    return false;
  }
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  if (user.locked_until && user.locked_until > now) return false;
  const { hash } = await passwordHash(input, user.pin_salt);
  if (safeEqual(hash, user.pin_hash)) {
    if (user.failed_pins || user.locked_until) {
      await env.DB.prepare('UPDATE users SET failed_pins = 0, locked_until = NULL WHERE id = ?').bind(user.id).run();
    }
    return true;
  }
  const failures = (user.failed_pins || 0) + 1;
  if (failures >= MAX_FAILS) {
    const until = new Date(Date.now() + LOCK_MINUTES * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');
    await env.DB.prepare('UPDATE users SET failed_pins = 0, locked_until = ? WHERE id = ?').bind(until, user.id).run();
  } else {
    await env.DB.prepare('UPDATE users SET failed_pins = ? WHERE id = ?').bind(failures, user.id).run();
  }
  return false;
}

export async function createSession(env, user, businessId) {
  const token = randomHex(32);
  const expires = new Date(Date.now() + SESSION_HOURS * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');
  await env.DB.prepare(
    'INSERT INTO sessions (id, user_id, email, business_id, expires_at) VALUES (?, ?, ?, ?, ?)',
  ).bind(await sha256(token), user.id, user.email, businessId, expires).run();
  return token;
}

export function sessionCookie(token, request) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${token || ''}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? SESSION_HOURS * 3600 : 0}${secure}`;
}

export async function loadSession(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const session = await env.DB.prepare(
    `SELECT s.id AS session_id, u.id AS user_id, u.email, u.name, s.business_id,
            m.role, m.modulos, b.name AS business_name, b.slug AS business_slug,
            b.status AS business_status, b.paid_until, b.archived_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       JOIN memberships m ON m.user_id = u.id AND m.business_id = s.business_id
       JOIN businesses b ON b.id = s.business_id
      WHERE s.id = ? AND s.expires_at > ? AND b.archived_at IS NULL`,
  ).bind(await sha256(token), now).first();
  if (!session) return null;
  session.read_only = isExpired(session.paid_until);
  try {
    session.modulos = session.modulos ? JSON.parse(session.modulos) : null;
  } catch {
    session.modulos = null;
  }
  return session;
}

export async function requireSession(request, env, { writable = false } = {}) {
  const session = await loadSession(request, env);
  if (!session) throw new HttpError(401, 'Inicia sesión para continuar.');
  if (session.business_status !== 'active') throw new HttpError(403, 'El negocio está suspendido.');
  if (writable && session.read_only) {
    throw new HttpError(402, 'La suscripción del negocio está vencida: solo lectura.');
  }
  return session;
}

export async function loginBusinesses(env, userId) {
  const result = await env.DB.prepare(
    `SELECT b.id, b.name, b.slug, m.role
       FROM memberships m JOIN businesses b ON b.id = m.business_id
      WHERE m.user_id = ? AND b.status = 'active' AND b.archived_at IS NULL ORDER BY b.name`,
  ).bind(userId).all();
  return result.results || [];
}

export const dateToday = todayColombia;
export const newId = uuid;
