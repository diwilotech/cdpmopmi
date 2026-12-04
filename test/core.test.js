import test from 'node:test';
import assert from 'node:assert/strict';
import { isExpired, todayColombia } from '../src/db.js';
import { HttpError, validDate } from '../src/http.js';
import { handlePlatform, makePlatformRequest } from '../src/platform.js';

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

test('el RPC crea el negocio y entrega un link con token no persistido en claro', async () => {
  const statements = [];
  const env = {
    DB: {
      prepare(sql) {
        return {
          sql,
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() { return null; },
        };
      },
      async batch(batch) { statements.push(...batch); },
    },
  };
  const request = makePlatformRequest('POST', '/businesses', {
    name: 'PMO de prueba',
    owner_email: 'owner@example.com',
    paid_until: null,
  }, 'https://diwilo.com');
  const response = await handlePlatform(request, env, 'POST', '/businesses');
  const result = await response.json();
  assert.equal(response.status, 201);
  assert.match(result.invite_path, /^\/#invite=[0-9a-f]{64}$/);
  const userInsert = statements.find((statement) => statement.sql.startsWith('INSERT INTO users'));
  assert.ok(userInsert);
  assert.equal(userInsert.values[3].length, 64);
  assert.notEqual(userInsert.values[3], result.invite_path.slice(9));
});
