import test from 'node:test';
import assert from 'node:assert/strict';
import { isExpired, todayColombia } from '../src/db.js';
import { HttpError, validDate } from '../src/http.js';
import { handlePlatform, makePlatformRequest } from '../src/platform.js';
import { visibleModules, requireModule } from '../src/lib/modules.js';
import { centralPublic } from '../src/lib/central.js';

test('la fecha de suscripción se interpreta como inclusiva', () => {
  const today = todayColombia();
  assert.equal(isExpired(today), false);
  assert.equal(isExpired('2000-01-01'), true);
  assert.equal(isExpired(null), false);
});

test('la fecha colombiana tiene formato ISO de día', () => {
  assert.match(todayColombia(), /^\d{4}-\d{2}-\d{2}$/);
});

test('paid_until solo acepta fechas reales YYYY-MM-DD o null', () => {
  assert.equal(validDate('2026-12-04'), '2026-12-04');
  assert.equal(validDate(null), null);
  assert.throws(() => validDate('2026-02-31'), (error) => error instanceof HttpError && error.status === 400);
  assert.throws(() => validDate('04/12/2026'), (error) => error instanceof HttpError && error.status === 400);
});

test('las rutas de plataforma rechazan solicitudes que no vienen del RPC', async () => {
  await assert.rejects(
    handlePlatform(new Request('https://cdpmopmi.diwilo.com/api/platform/businesses'), {}, 'GET', '/businesses'),
    (error) => error instanceof HttpError && error.status === 401,
  );
});

test('el RPC reserva las rutas centrales y entrega un link con token no persistido en claro', async () => {
  const statements = [];
  const env = {
    DB: {
      prepare(sql) {
        return {
          sql,
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() { return null; },
          async run() { statements.push(this); return { meta: { changes: 1 } }; },
        };
      },
      async batch(batch) { statements.push(...batch); },
    },
  };
  const request = makePlatformRequest('POST', '/businesses', {
    name: 'Chat',
    owner_email: 'owner@example.com',
    paid_until: null,
  }, 'https://diwilo.com');
  const response = await handlePlatform(request, env, 'POST', '/businesses');
  const result = await response.json();
  assert.equal(response.status, 201);
  assert.notEqual(result.slug, 'chat');
  assert.match(result.invite_path, /^\/#invite=[0-9a-f]{64}$/);
  const inviteHash = statements.find((statement) => statement.sql.startsWith('UPDATE users SET invite_hash'));
  assert.ok(inviteHash);
  assert.match(inviteHash.values[0], /^[0-9a-f]{64}$/);
  assert.notEqual(inviteHash.values[0], result.invite_path.slice(9));
});

test('el catálogo aplica permisos por rol y sincronización del negocio', async () => {
  const env = {
    MODULOS: {
      async catalog() {
        return [
          { id: 'finanzas', nombre: 'Finanzas', permisos: { ver: 'admin' }, menu: { ruta: '/staff/finanzas.html' } },
          { id: 'marca', nombre: 'Marca', permisos: { ver: 'staff' }, menu: { ruta: '/staff/marca.html' } },
          { id: 'ai', nombre: 'IA', permisos: { ver: 'staff' }, menu: { ruta: '/staff/ai.html' } },
          { id: 'dashboard', nombre: 'Dashboard', permisos: { ver: 'staff' }, menu: { ruta: '/staff/dashboard.html' } },
          { id: 'marketing', nombre: 'Marketing', permisos: { ver: 'admin' }, menu: { ruta: '/staff/marketing.html' } },
        ];
      },
    },
    DB: {
      prepare(sql) {
        return {
          bind() { return this; },
          async all() {
            return sql.includes('business_modules') ? { results: [{ modulo: 'proyectos', activo: 1 }] } : { results: [] };
          },
          async first() {
            return sql.includes('business_modules_sync') ? { version: 'v1' } : null;
          },
        };
      },
    },
  };
  const modules = await visibleModules(env, 'business-1', 'staff');
  assert.ok(modules.some((module) => module.id === 'proyectos'));
  assert.ok(modules.some((module) => module.id === 'ai'));
  assert.ok(!modules.some((module) => module.id === 'finanzas'));
  assert.ok(!modules.some((module) => module.id === 'marketing'));
  await assert.rejects(
    requireModule({ env, session: { business_id: 'business-1', role: 'staff', modulos: null } }, 'finanzas'),
    (error) => error instanceof HttpError && error.status === 403,
  );
});

test('los enlaces de Marketing registran el clic y redirigen bajo el negocio', async () => {
  const clicked = [];
  const env = {
    MODULOS: {
      async catalog() {
        return [
          { id: 'ai', nombre: 'IA' },
          { id: 'dashboard', nombre: 'Dashboard' },
          { id: 'marca', nombre: 'Marca' },
          { id: 'marketing', nombre: 'Marketing' },
          { id: 'finanzas', nombre: 'Finanzas' },
        ];
      },
      async link() {
        return { id: 'link-1', business_id: 'business-1', url: '/inicio' };
      },
      async click(_app, id) { clicked.push(id); },
    },
    DB: {
      prepare(sql) {
        return {
          bind() { return this; },
          async all() { return { results: [] }; },
          async first() {
            return sql.includes('SELECT slug FROM businesses') ? { slug: 'acme' } : null;
          },
        };
      },
    },
  };
  const response = await centralPublic(
    env,
    new URL('https://pmo.example/l/campana'),
    new Request('https://pmo.example/l/campana'),
  );
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), 'https://pmo.example/acme/inicio');
  assert.deepEqual(clicked, ['link-1']);
});
