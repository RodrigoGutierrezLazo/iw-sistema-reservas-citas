import assert from 'node:assert/strict';
import test from 'node:test';
import { api, getIdempotentAttempt, onSessionRevalidation } from './api.js';

test('reutiliza la clave al repetir la misma reserva y crea otra si cambia la solicitud', () => {
  const first = getIdempotentAttempt(null, { notes: 'Primera consulta' });
  assert.equal(getIdempotentAttempt(first, { notes: 'Primera consulta' }), first);
  assert.notEqual(getIdempotentAttempt(first, { notes: 'Otro motivo' }).key, first.key);
});

test('solicita reconciliar la sesión en un 401 protegido o un 403 de RBAC', async (t) => {
  let status = 401;
  let code = 'UNAUTHORIZED';
  let revalidations = 0;
  const unsubscribe = onSessionRevalidation(() => { revalidations += 1; });
  t.after(unsubscribe);
  t.mock.method(globalThis, 'fetch', async () => Response.json({ code }, { status }));

  await assert.rejects(api.post('/auth/login', {}), { status: 401 });
  assert.equal(revalidations, 0);
  await assert.rejects(api.get('/appointments'), { status: 401 });
  assert.equal(revalidations, 1);

  status = 403;
  code = 'RBAC_FORBIDDEN';
  await assert.rejects(api.get('/dashboard/summary'), { status, code });
  assert.equal(revalidations, 2);

  code = 'TENANT_MISMATCH';
  await assert.rejects(api.get('/dashboard/summary'), { status, code });
  assert.equal(revalidations, 2);
});

test('distingue fallas de carga de respuestas correctas y conserva una solicitud cancelada', async (t) => {
  const controller = new AbortController();
  let revalidations = 0;
  t.after(onSessionRevalidation(() => { revalidations += 1; }));
  t.mock.method(globalThis, 'fetch', async (path, { signal }) => {
    if (path.endsWith('/error')) return Response.json({ message: 'No disponible' }, { status: 503 });
    if (path.endsWith('/invalid')) return new Response('<!DOCTYPE html>');
    if (path.endsWith('/abort')) {
      assert.equal(signal, controller.signal);
      controller.abort();
      return Response.json({ code: 'UNAUTHORIZED' }, { status: 401 });
    }
    throw new TypeError('Failed to fetch');
  });

  await assert.rejects(api.get('/error'), { status: 503, message: 'No disponible' });
  await assert.rejects(api.get('/invalid'), { code: 'INVALID_RESPONSE' });
  await assert.rejects(api.get('/offline'), { status: 0, code: 'NETWORK_ERROR' });
  await assert.rejects(api.get('/abort', { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(revalidations, 0);
});
