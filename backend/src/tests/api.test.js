import assert from 'node:assert/strict';
import { fork, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import request from 'supertest';
import { dayjs, parseTenantDateTime } from '../utils/date.js';

process.env.NODE_ENV = 'test';

const { createApp } = await import('../app.js');
const { connectDatabase, disconnectDatabase } = await import('../config/db.js');
const { env } = await import('../config/env.js');
const { Appointment } = await import('../models/Appointment.js');
const { Organization } = await import('../models/Organization.js');
const { RolePolicy } = await import('../models/RolePolicy.js');
const { seedDatabase } = await import('../seeds/seed.js');

function assertNoInternalIds(payload) {
  if (Array.isArray(payload)) {
    payload.forEach(assertNoInternalIds);
    return;
  }
  if (payload && typeof payload === 'object') {
    assert.equal('_id' in payload, false, 'No debe exponerse _id en DTOs');
    assert.equal('passwordHash' in payload, false, 'No debe exponerse passwordHash en DTOs');
    Object.values(payload).forEach(assertNoInternalIds);
  }
}

describe('Sistema Web de Reservas de Citas - API Integration Suite', () => {
  let app;

  before(async () => {
    const { mode, dbName } = await connectDatabase();
    assert.equal(mode, 'memory-test');
    assert.equal(dbName, 'reservas_saas_test');
    await seedDatabase();
    const built = createApp();
    app = built.app;
  });

  after(async () => {
    await disconnectDatabase();
  });

  async function loginAs(organizationSlug, email, password = 'Demo2026!') {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ organizationSlug, email, password });
    assert.equal(res.status, 200);
    assert.equal(Object.hasOwn(res.body.data, 'token'), false);
    const cookie = res.headers['set-cookie'];
    return {
      cookie,
      token: cookie[0].split(';')[0].split('=')[1],
      user: res.body.data.user,
      organization: res.body.data.organization,
      permissions: res.body.data.permissions,
    };
  }

  it('verifica salud, cabeceras de seguridad y bloqueo CSRF Fetch Metadata', async () => {
    const health = await request(app).get('/api/v1/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.status, 'ok');
    assert.equal(health.body.database.state, 'connected');
    assert.equal(health.headers['x-content-type-options'], 'nosniff');
    assert.equal(health.headers['x-frame-options'], 'DENY');
    assert.equal(health.headers['cross-origin-resource-policy'], 'same-origin');
    assert.match(health.headers['vary'] || '', /Sec-Fetch-Site/i);

    const csrfBlocked = await request(app)
      .post('/api/v1/auth/login')
      .set('Sec-Fetch-Site', 'cross-site')
      .send({ organizationSlug: 'clinica-aurora', email: 'admin@aurora.pe', password: 'Demo2026!' });
    assert.equal(csrfBlocked.status, 403);
    assert.equal(csrfBlocked.body.code, 'CSRF_BLOCKED');
  });

  it('autentica con cookie HttpOnly, evita exposición de secretos y revoca token al cerrar sesión', async () => {
    env.demoEnabled = true;
    let tenantsRes;
    try {
      tenantsRes = await request(app).get('/api/v1/auth/demo-tenants');
    } finally {
      env.demoEnabled = false;
    }
    assert.equal(tenantsRes.status, 200);
    assert.equal(tenantsRes.body.data.length, 2);
    assertNoInternalIds(tenantsRes.body.data);

    const badLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ organizationSlug: 'clinica-aurora', email: 'admin@aurora.pe', password: 'WrongPassword' });
    assert.equal(badLogin.status, 401);

    const session = await loginAs('clinica-aurora', 'admin@aurora.pe');
    assertNoInternalIds(session.user);
    assert.ok(session.cookie.some((c) => c.includes('HttpOnly') && c.includes('SameSite=Lax')));

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', session.cookie);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.organization.slug, 'clinica-aurora');
    assertNoInternalIds(meRes.body.data);

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', session.cookie);
    assert.equal(logoutRes.status, 200);
    assert.match(logoutRes.headers['clear-site-data'] || '', /"cookies"/);

    // El token previo queda revocado inmediatamente por tokenVersion
    const afterLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${session.token}`);
    assert.equal(afterLogout.status, 401);
  });

  it('ejecuta CRUD de clientes con validación estricta e integridad referencial (S-01 / S-02)', async () => {
    const recep = await loginAs('clinica-aurora', 'recepcion@aurora.pe');
    const admin = await loginAs('clinica-aurora', 'admin@aurora.pe');

    // Validación: sin correo ni teléfono -> 422
    const invalidClient = await request(app)
      .post('/api/v1/clients')
      .set('Cookie', recep.cookie)
      .send({ name: 'Sin Contacto' });
    assert.equal(invalidClient.status, 422);

    // Crear cliente válido
    const createRes = await request(app)
      .post('/api/v1/clients')
      .set('Cookie', recep.cookie)
      .send({ name: 'Elena Quispe Prueba', email: 'elena.prueba@correo.pe', phone: '+51 999 888 777' });
    assert.equal(createRes.status, 201);
    assertNoInternalIds(createRes.body.data);
    const clientUuid = createRes.body.data.uuid;

    // Actualizar cliente
    const patchRes = await request(app)
      .patch(`/api/v1/clients/${clientUuid}`)
      .set('Cookie', recep.cookie)
      .send({ notes: 'Actualizado en test' });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.data.notes, 'Actualizado en test');

    // Eliminar cliente sin citas -> permitido para admin
    const delRes = await request(app)
      .delete(`/api/v1/clients/${clientUuid}`)
      .set('Cookie', admin.cookie);
    assert.equal(delRes.status, 200);

    // Intentar eliminar cliente con historial de citas -> 409 Conflict
    const listClients = await request(app)
      .get('/api/v1/clients?search=Lucía')
      .set('Cookie', admin.cookie);
    assert.equal(listClients.status, 200);
    const luciaUuid = listClients.body.data[0].uuid;

    const delBlocked = await request(app)
      .delete(`/api/v1/clients/${luciaUuid}`)
      .set('Cookie', admin.cookie);
    assert.equal(delBlocked.status, 409);
    assert.equal(delBlocked.body.code, 'CLIENT_HAS_APPOINTMENTS');
  });

  it('previene solapamientos, soporta citas contiguas, concurrencia e idempotencia (HU-026 / S-04 / S-09)', async () => {
    const recep = await loginAs('clinica-aurora', 'recepcion@aurora.pe');
    const admin = await loginAs('clinica-aurora', 'admin@aurora.pe');

    const [clientsRes, profsRes, servicesRes] = await Promise.all([
      request(app).get('/api/v1/clients').set('Cookie', recep.cookie),
      request(app).get('/api/v1/professionals').set('Cookie', recep.cookie),
      request(app).get('/api/v1/services').set('Cookie', recep.cookie),
    ]);

    const clientA = clientsRes.body.data[0];
    const clientB = clientsRes.body.data[1];
    // Dra. Valeria Mendoza tiene horario FULL_WEEK_SCHEDULES (incluye domingo)
    const prof = profsRes.body.data.find((p) => p.email === 'dra.mendoza@aurora.pe');
    const srv30 = servicesRes.body.data.find((s) => s.durationMinutes === 30);
    assert.ok(prof && srv30);

    const futureDate = dayjs().tz('America/Lima').add(10, 'day').format('YYYY-MM-DD');

    // Consultar disponibilidad inicial
    const availRes = await request(app)
      .get(`/api/v1/availability?professionalUuid=${prof.uuid}&date=${futureDate}&serviceUuid=${srv30.uuid}`)
      .set('Cookie', recep.cookie);
    assert.equal(availRes.status, 200);
    assert.ok(availRes.body.data.slots.length > 0);

    const slot0900 = parseTenantDateTime(futureDate, '09:00', 'America/Lima').toISOString();
    const slot0915 = parseTenantDateTime(futureDate, '09:15', 'America/Lima').toISOString();
    const slot0930 = parseTenantDateTime(futureDate, '09:30', 'America/Lima').toISOString();

    // Dos reservas concurrentes exactas al mismo horario -> 1 gana (201) y 1 falla por solapamiento (409)
    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/v1/appointments')
        .set('Cookie', recep.cookie)
        .send({ clientUuid: clientA.uuid, professionalUuid: prof.uuid, serviceUuid: srv30.uuid, startAt: slot0900 }),
      request(app)
        .post('/api/v1/appointments')
        .set('Cookie', recep.cookie)
        .send({ clientUuid: clientB.uuid, professionalUuid: prof.uuid, serviceUuid: srv30.uuid, startAt: slot0900 }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    // Cita solapada parcialmente (09:15 cuando hay 09:00-09:30) -> 409
    const partialOverlap = await request(app)
      .post('/api/v1/appointments')
      .set('Cookie', recep.cookie)
      .send({ clientUuid: clientB.uuid, professionalUuid: prof.uuid, serviceUuid: srv30.uuid, startAt: slot0915 });
    assert.equal(partialOverlap.status, 409);
    assert.equal(partialOverlap.body.code, 'APPOINTMENT_OVERLAP');

    // Cita contigua exacta (09:30 justo al terminar 09:00-09:30) -> 201 + Idempotency-Key
    const idemKey = crypto.randomUUID();
    const contiguous1 = await request(app)
      .post('/api/v1/appointments')
      .set('Cookie', recep.cookie)
      .set('Idempotency-Key', idemKey)
      .send({ clientUuid: clientB.uuid, professionalUuid: prof.uuid, serviceUuid: srv30.uuid, startAt: slot0930 });
    assert.equal(contiguous1.status, 201);

    const contiguousRetry = await request(app)
      .post('/api/v1/appointments')
      .set('Cookie', recep.cookie)
      .set('Idempotency-Key', idemKey)
      .send({ clientUuid: clientB.uuid, professionalUuid: prof.uuid, serviceUuid: srv30.uuid, startAt: slot0930 });
    assert.equal(contiguousRetry.status, 201);
    assert.equal(contiguousRetry.body.data.uuid, contiguous1.body.data.uuid);

    // Cancelar libera el horario y luego admin puede eliminar la cancelada (HU-022)
    const cancelRes = await request(app)
      .patch(`/api/v1/appointments/${contiguous1.body.data.uuid}/status`)
      .set('Cookie', recep.cookie)
      .send({ status: 'cancelada', cancelReason: 'Prueba liberación de horario' });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.status, 'cancelada');

    // Reutilizar el horario liberado (09:30) debe permitirse
    const rebookFreed = await request(app)
      .post('/api/v1/appointments')
      .set('Cookie', recep.cookie)
      .send({ clientUuid: clientB.uuid, professionalUuid: prof.uuid, serviceUuid: srv30.uuid, startAt: slot0930 });
    assert.equal(rebookFreed.status, 201);

    // Solo admin elimina citas canceladas
    const recepDelete = await request(app)
      .delete(`/api/v1/appointments/${contiguous1.body.data.uuid}`)
      .set('Cookie', recep.cookie);
    assert.equal(recepDelete.status, 403);

    const adminDelete = await request(app)
      .delete(`/api/v1/appointments/${contiguous1.body.data.uuid}`)
      .set('Cookie', admin.cookie);
    assert.equal(adminDelete.status, 200);
  });

  it('aplica máquina de estados, RBAC por perfil, notificaciones y protección de último admin', async () => {
    const admin = await loginAs('clinica-aurora', 'admin@aurora.pe');
    const prof = await loginAs('clinica-aurora', 'dra.mendoza@aurora.pe');
    const client = await loginAs('clinica-aurora', 'lucia.paredes@correo.pe');

    // Cliente no ve dashboard ni puede crear clientes
    const cliDash = await request(app).get('/api/v1/dashboard/summary').set('Cookie', client.cookie);
    assert.equal(cliDash.status, 403);

    const cliCreateClient = await request(app)
      .post('/api/v1/clients')
      .set('Cookie', client.cookie)
      .send({ name: 'Intruso', email: 'intruso@x.pe' });
    assert.equal(cliCreateClient.status, 403);

    // Cliente reserva en línea para sí mismo en día futuro
    const profsRes = await request(app).get('/api/v1/professionals').set('Cookie', client.cookie);
    const servicesRes = await request(app).get('/api/v1/services').set('Cookie', client.cookie);
    const dra = profsRes.body.data.find((p) => p.uuid === prof.user.professionalUuid);
    const srv = servicesRes.body.data[0];
    const futureDate = dayjs().tz('America/Lima').add(12, 'day').format('YYYY-MM-DD');
    const slot = parseTenantDateTime(futureDate, '10:00', 'America/Lima').toISOString();

    const bookRes = await request(app)
      .post('/api/v1/appointments')
      .set('Cookie', client.cookie)
      .send({ professionalUuid: dra.uuid, serviceUuid: srv.uuid, startAt: slot });
    assert.equal(bookRes.status, 201);
    const apptUuid = bookRes.body.data.uuid;

    // Cliente y profesional recibieron notificación persistente
    const cliNotifs = await request(app).get('/api/v1/notifications').set('Cookie', client.cookie);
    assert.equal(cliNotifs.status, 200);
    assert.ok(cliNotifs.body.data.items.some((n) => n.appointmentUuid === apptUuid));

    // Profesional ve solo sus citas y puede completarla; luego queda terminal (409 si intenta cancelar)
    const profAppts = await request(app).get('/api/v1/appointments').set('Cookie', prof.cookie);
    assert.equal(profAppts.status, 200);
    assert.ok(profAppts.body.data.every((a) => a.professionalUuid === dra.uuid));

    const completeRes = await request(app)
      .patch(`/api/v1/appointments/${apptUuid}/status`)
      .set('Cookie', prof.cookie)
      .send({ status: 'completada' });
    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.body.data.status, 'completada');

    const cancelAfterComplete = await request(app)
      .patch(`/api/v1/appointments/${apptUuid}/status`)
      .set('Cookie', admin.cookie)
      .send({ status: 'cancelada' });
    assert.equal(cancelAfterComplete.status, 409);

    // Protección último admin activo (S-05)
    const downgradeLastAdmin = await request(app)
      .patch(`/api/v1/users/${admin.user.uuid}/role`)
      .set('Cookie', admin.cookie)
      .send({ role: 'recepcionista' });
    assert.equal(downgradeLastAdmin.status, 409);
    assert.equal(downgradeLastAdmin.body.code, 'LAST_ADMIN_PROTECTED');
  });

  it('garantiza aislamiento multiinquilino estricto entre organizaciones (tenantId)', async () => {
    const auroraAdmin = await loginAs('clinica-aurora', 'admin@aurora.pe');
    const nordicaAdmin = await loginAs('barberia-nordica', 'admin@nordica.pe');

    const [auroraAppts, nordicaAppts, auroraClients] = await Promise.all([
      request(app).get('/api/v1/appointments?limit=100').set('Cookie', auroraAdmin.cookie),
      request(app).get('/api/v1/appointments?limit=100').set('Cookie', nordicaAdmin.cookie),
      request(app).get('/api/v1/clients?limit=100').set('Cookie', auroraAdmin.cookie),
    ]);

    assert.ok(auroraAppts.body.data.every((a) => a.tenantId === auroraAdmin.organization.uuid));
    assert.ok(nordicaAppts.body.data.every((a) => a.tenantId === nordicaAdmin.organization.uuid));

    const nordicaSampleAppt = nordicaAppts.body.data[0].uuid;
    const auroraSampleClient = auroraClients.body.data[0].uuid;

    // Consulta cruzada por UUID devuelve 404 sin filtrar existencia
    const crossRead = await request(app)
      .get(`/api/v1/appointments/${nordicaSampleAppt}`)
      .set('Cookie', auroraAdmin.cookie);
    assert.equal(crossRead.status, 404);

    // Manipular tenantId en query/body/header devuelve 403 TENANT_MISMATCH
    const tamperedHeader = await request(app)
      .get('/api/v1/clients')
      .set('Cookie', auroraAdmin.cookie)
      .set('X-Tenant-Id', nordicaAdmin.organization.uuid);
    assert.equal(tamperedHeader.status, 403);
    assert.equal(tamperedHeader.body.code, 'TENANT_MISMATCH');

    // Referenciar un cliente de Aurora desde Nórdica falla con 404
    const nordicaProfs = await request(app).get('/api/v1/professionals').set('Cookie', nordicaAdmin.cookie);
    const nordicaServs = await request(app).get('/api/v1/services').set('Cookie', nordicaAdmin.cookie);
    const futureDate = dayjs().tz('America/Lima').add(14, 'day').format('YYYY-MM-DD');
    const slot = parseTenantDateTime(futureDate, '11:00', 'America/Lima').toISOString();

    const crossRefCreate = await request(app)
      .post('/api/v1/appointments')
      .set('Cookie', nordicaAdmin.cookie)
      .send({
        clientUuid: auroraSampleClient,
        professionalUuid: nordicaProfs.body.data[0].uuid,
        serviceUuid: nordicaServs.body.data[0].uuid,
        startAt: slot,
      });
    assert.equal(crossRefCreate.status, 404);

    // Dashboard solo computa métricas del propio tenant
    const dashAurora = await request(app).get('/api/v1/dashboard/summary').set('Cookie', auroraAdmin.cookie);
    assert.equal(dashAurora.status, 200);
    assert.ok(dashAurora.body.data.topServices.every((s) => !s.name.includes('Barba')));
  });

  it('solo anuncia la demo local explícita y valida el secreto efectivo de producción', async () => {
    const aurora = await loginAs('clinica-aurora', 'admin@aurora.pe');
    const realAccount = await request(app).post('/api/v1/users').set('Cookie', aurora.cookie).send({
      name: 'Cuenta Privada de Prueba', email: 'privada@aurora.pe', password: crypto.randomUUID(), role: 'recepcionista',
    });
    assert.equal(realAccount.status, 201);

    const disabled = await request(app).get('/api/v1/auth/demo-tenants').expect(200);
    assert.deepEqual(disabled.body, { status: 'ok', data: [] });
    env.demoEnabled = true;
    try {
      const demo = await request(app).get('/api/v1/auth/demo-tenants').expect(200);
      assert.equal(demo.body.demoPassword, 'Demo2026!');
      const published = demo.body.data.flatMap((org) => org.demoAccounts);
      assert.equal(published.length, 8);
      assert.ok(published.every((account) => Object.keys(account).sort().join(',') === 'email,role'));
      assert.equal(published.some((account) => account.email === realAccount.body.data.email), false);
      for (const organization of demo.body.data) {
        for (const account of organization.demoAccounts) {
          const session = await loginAs(organization.slug, account.email, demo.body.demoPassword);
          assert.equal(session.user.role, account.role);
          assert.equal(session.organization.slug, organization.slug);
        }
      }
    } finally {
      env.demoEnabled = false;
    }

    const configUrl = new URL('../config/env.js', import.meta.url).href;
    const readConfig = (overrides) => spawnSync(process.execPath, [
      '--input-type=module', '-e',
      `const { env } = await import(${JSON.stringify(configUrl)}); console.log(env.demoEnabled);`,
    ], {
      encoding: 'utf8',
      env: { ...process.env, DEMO_MODE: 'true', MONGODB_URI: '', JWT_SECRET: '', ...overrides },
    });
    assert.equal(readConfig({ NODE_ENV: 'development' }).stdout.trim(), 'true');
    assert.equal(readConfig({ NODE_ENV: 'development', DEMO_MODE: 'false' }).stdout.trim(), 'false');
    assert.equal(readConfig({ NODE_ENV: 'development', MONGODB_URI: 'ignored-by-this-check' }).stdout.trim(), 'false');
    for (const secret of [' '.repeat(32), 'corto'.padEnd(32), 'reemplazar_por_secreto_largo_aleatorio_minimo_32_bytes']) {
      const rejected = readConfig({ NODE_ENV: 'production', MONGODB_URI: 'ignored-by-this-check', JWT_SECRET: secret });
      assert.equal(rejected.status, 1);
      assert.match(rejected.stderr, /JWT_SECRET/);
    }
  });

  it('arranca producción con una base vacía, omite demo y entrega cookies Secure', async () => {
    assert.equal(mongoose.connection.host, '127.0.0.1');
    const prodDbName = 'reservas_production_test';
    const prodDb = mongoose.connection.getClient().db(prodDbName);
    const preload = `
      import http from 'node:http';
      const listen = http.Server.prototype.listen;
      http.Server.prototype.listen = function (port, callback) {
        return listen.call(this, port, '127.0.0.1', callback);
      };
      process.once('message', () => process.emit('SIGTERM'));
    `;
    const child = fork(fileURLToPath(new URL('../server.js', import.meta.url)), [], {
      silent: true,
      execArgv: ['--import', `data:text/javascript,${encodeURIComponent(preload)}`],
      env: {
        ...process.env,
        NODE_ENV: 'production',
        DEMO_MODE: 'true',
        PORT: '0',
        MONGODB_URI: `mongodb://127.0.0.1:${mongoose.connection.port}/${prodDbName}`,
        JWT_SECRET: crypto.randomBytes(32).toString('hex'),
        JWT_EXPIRES_IN: '8h',
      },
    });
    const exited = once(child, 'exit');
    let logs = '';
    child.stderr.on('data', (chunk) => { logs += chunk; });
    const listening = new Promise((resolve) => {
      child.stdout.on('data', (chunk) => {
        logs += chunk;
        const address = /localhost:(\d+)\/api\/v1/.exec(logs);
        if (address) resolve(address[1]);
      });
    });
    try {
      const port = await Promise.race([
        listening,
        exited.then(() => { throw new Error(`El servidor no inició: ${logs}`); }),
        delay(15000, null, { ref: false }).then(() => { throw new Error(`Tiempo de arranque excedido: ${logs}`); }),
      ]);
      const api = request(`http://127.0.0.1:${port}`);
      await api.get('/api/v1/health').expect(200);
      assert.equal(await prodDb.collection('organizations').countDocuments(), 0);
      assert.equal(await prodDb.collection('users').countDocuments(), 0);
      await api.get('/api/v1/auth/demo-tenants').expect(200, { status: 'ok', data: [] });

      const tenantId = crypto.randomUUID();
      const productionPassword = crypto.randomUUID();
      await prodDb.collection('organizations').insertOne({ uuid: tenantId, slug: 'clinica-aurora', name: 'Prueba', active: true });
      await prodDb.collection('users').insertMany([
        { uuid: crypto.randomUUID(), tenantId, active: true, role: 'admin', email: 'admin@aurora.pe', passwordHash: await bcrypt.hash('Demo2026!', 12) },
        { uuid: crypto.randomUUID(), tenantId, active: true, role: 'admin', email: 'produccion@prueba.pe', passwordHash: await bcrypt.hash(productionPassword, 12) },
      ]);
      await api.post('/api/v1/auth/login').send({ organizationSlug: 'clinica-aurora', email: 'admin@aurora.pe', password: 'Demo2026!' }).expect(401);
      const login = await api.post('/api/v1/auth/login').send({
        organizationSlug: 'clinica-aurora', email: 'produccion@prueba.pe', password: productionPassword,
      }).expect(200);
      assert.equal(Object.hasOwn(login.body.data, 'token'), false);
      const [cookieNameValue, ...attributes] = login.headers['set-cookie'][0].split('; ');
      assert.match(cookieNameValue, /^__Host-session=/);
      for (const attribute of ['Max-Age=28800', 'Path=/', 'HttpOnly', 'Secure', 'SameSite=Lax']) {
        assert.ok(attributes.includes(attribute), `Falta el atributo ${attribute}`);
      }
      await api.get('/api/v1/auth/demo-tenants').expect(200, { status: 'ok', data: [] });
    } finally {
      const stopTimeout = setTimeout(() => child.kill(), 5000);
      try {
        if (child.connected) child.send('stop', () => {});
        const [exitCode] = await exited;
        assert.equal(exitCode, 0);
      } finally {
        clearTimeout(stopTimeout);
      }
    }
  });

  it('hace caducar la sesión y bloquea sesiones de cuentas u organizaciones desactivadas', async () => {
    const previousExpiration = env.jwtExpiresIn;
    try {
      env.jwtExpiresIn = '1s';
      const shortSession = await loginAs('clinica-aurora', 'recepcion@aurora.pe');
      assert.match(shortSession.cookie[0], /Max-Age=1;/);
      await delay(1100);
      const expired = await request(app).get('/api/v1/auth/me').set('Cookie', shortSession.cookie).expect(401);
      assert.equal(expired.body.code, 'TOKEN_INVALID');
    } finally {
      env.jwtExpiresIn = previousExpiration;
    }

    const administrator = await loginAs('barberia-nordica', 'admin@nordica.pe');
    const reception = await loginAs('barberia-nordica', 'recepcion@nordica.pe');
    const statusUrl = `/api/v1/users/${reception.user.uuid}/status`;
    await request(app).patch(statusUrl).set('Cookie', administrator.cookie).send({ active: false }).expect(200);
    await request(app).get('/api/v1/appointments').set('Cookie', reception.cookie).expect(401);
    await request(app).patch(statusUrl).set('Cookie', administrator.cookie).send({ active: true }).expect(200);
    await request(app).get('/api/v1/auth/me').set('Cookie', reception.cookie).expect(401);

    const organizationFilter = { uuid: administrator.organization.uuid };
    await Organization.updateOne(organizationFilter, { active: false });
    try {
      await request(app).get('/api/v1/appointments').set('Cookie', administrator.cookie).expect(401);
      const session = await request(app).get('/api/v1/auth/session').set('Cookie', administrator.cookie).expect(200);
      assert.equal(session.body.data.authenticated, false);
    } finally {
      await Organization.updateOne(organizationFilter, { active: true });
    }
  });

  it('reintenta solo la misma reserva del mismo autor y conserva el índice por organización', async () => {
    const customer = await loginAs('clinica-aurora', 'lucia.paredes@correo.pe');
    const reception = await loginAs('clinica-aurora', 'recepcion@aurora.pe');
    const otherTenant = await loginAs('barberia-nordica', 'diego.salazar@correo.pe');
    const date = dayjs().tz('America/Lima').add(35, 'day').day(1).format('YYYY-MM-DD');
    const startAt = parseTenantDateTime(date, '10:00', 'America/Lima').toISOString();
    async function bookingFor(session) {
      const [professionals, services] = await Promise.all([
        request(app).get('/api/v1/professionals').set('Cookie', session.cookie).expect(200),
        request(app).get('/api/v1/services').set('Cookie', session.cookie).expect(200),
      ]);
      assert.equal(Object.hasOwn(professionals.body.data[0], 'email'), false);
      assert.equal(Object.hasOwn(professionals.body.data[0], 'absences'), false);
      return { professionalUuid: professionals.body.data[0].uuid, serviceUuid: services.body.data[0].uuid, startAt };
    }
    const key = crypto.randomUUID();
    const booking = await bookingFor(customer);
    const create = (session, data) => request(app).post('/api/v1/appointments')
      .set('Cookie', session.cookie).set('Idempotency-Key', key).send(data);
    const [first, repeated] = await Promise.all([create(customer, booking), create(customer, booking)]);
    assert.equal(first.status, 201);
    assert.equal(repeated.status, 201);
    const uuid = first.body.data.uuid;
    assert.equal(repeated.body.data.uuid, uuid);
    const avisos = await request(app).get('/api/v1/notifications').set('Cookie', customer.cookie).expect(200);
    assert.equal(avisos.body.data.items.filter((item) => item.appointmentUuid === uuid).length, 1);

    const changed = await create(customer, { ...booking, notes: 'Datos distintos' }).expect(409);
    const differentAuthor = await create(reception, { ...booking, clientUuid: customer.user.clientUuid }).expect(409);
    assert.equal(changed.body.code, 'IDEMPOTENCY_CONFLICT');
    assert.deepEqual(differentAuthor.body, changed.body);
    const independent = await create(otherTenant, await bookingFor(otherTenant)).expect(201);
    assert.notEqual(independent.body.data.uuid, uuid);

    const indexes = await Appointment.collection.indexes();
    assert.ok(indexes.some(({ key: fields, unique }) => fields.tenantId === 1 && fields.idempotencyKey === 1 && unique));
    const filter = { uuid, tenantId: customer.organization.uuid };
    await Appointment.updateOne(filter, { $unset: { idempotencyFingerprint: 1 } }, { timestamps: false });
    assert.equal((await create(customer, booking).expect(201)).body.data.uuid, uuid);
    await Appointment.updateOne(filter, { $set: { notes: 'Cita histórica editada' } });
    await create(customer, booking).expect(409);
    assert.equal(await Appointment.countDocuments({ idempotencyKey: key }), 2);
  });

  it('limita fichas, citas y escrituras al rol, al propietario y a la organización', async () => {
    const [admin, reception, professional, customer, otherTenant] = await Promise.all([
      loginAs('clinica-aurora', 'admin@aurora.pe'),
      loginAs('clinica-aurora', 'recepcion@aurora.pe'),
      loginAs('clinica-aurora', 'dra.mendoza@aurora.pe'),
      loginAs('clinica-aurora', 'lucia.paredes@correo.pe'),
      loginAs('barberia-nordica', 'admin@nordica.pe'),
    ]);
    const newClient = await request(app).post('/api/v1/clients').set('Cookie', reception.cookie)
      .send({ name: 'Ficha sin citas asignadas', email: 'sin-citas@prueba.pe', notes: 'Dato interno' }).expect(201);
    const unrelated = newClient.body.data.uuid;
    await request(app).get(`/api/v1/clients/${unrelated}`).set('Cookie', professional.cookie).expect(404);
    await request(app).get(`/api/v1/clients/${unrelated}`).set('Cookie', customer.cookie).expect(404);
    const related = await request(app).get(`/api/v1/clients/${customer.user.clientUuid}`).set('Cookie', professional.cookie).expect(200);
    assert.deepEqual(Object.keys(related.body.data).sort(), ['email', 'name', 'phone', 'uuid']);
    const list = await request(app).get('/api/v1/clients').set('Cookie', professional.cookie).expect(200);
    assert.ok(list.body.data.some((client) => client.uuid === customer.user.clientUuid));
    assert.ok(list.body.data.every((client) => client.uuid !== unrelated && !Object.hasOwn(client, 'notes')));

    const clinicAppointments = await request(app).get('/api/v1/appointments?limit=100').set('Cookie', admin.cookie).expect(200);
    const otherAppointment = clinicAppointments.body.data.find((item) => item.clientUuid !== customer.user.clientUuid);
    assert.ok(otherAppointment);
    await request(app).get(`/api/v1/appointments/${otherAppointment.uuid}`).set('Cookie', customer.cookie).expect(403);
    await request(app).get('/api/v1/users').set('Cookie', reception.cookie).expect(403);
    await request(app).patch(`/api/v1/clients/${unrelated}`).set('Cookie', otherTenant.cookie)
      .send({ notes: 'Cambio de prueba' }).expect(404);
    await request(app).post('/api/v1/clients').set('Cookie', reception.cookie)
      .send({ name: 'Cliente de prueba', email: 'otro@prueba.pe', tenantId: otherTenant.organization.uuid }).expect(403);
    await request(app).get('/api/v1/clients').set('Cookie', reception.cookie)
      .query({ tenantId: otherTenant.organization.uuid }).expect(403);
    await request(app).get('/api/v1/appointments').expect(401);
  });

  it('verifica las fichas al crear o cambiar el rol de una cuenta', async () => {
    const [admin, otherProfessional, otherCustomer] = await Promise.all([
      loginAs('clinica-aurora', 'admin@aurora.pe'),
      loginAs('barberia-nordica', 'mateo.vega@nordica.pe'),
      loginAs('barberia-nordica', 'diego.salazar@correo.pe'),
    ]);
    const data = { name: 'Cuenta para cambiar rol', email: 'cambio-rol@aurora.pe', password: crypto.randomUUID() };
    const create = (details) => request(app).post('/api/v1/users').set('Cookie', admin.cookie).send({ ...data, ...details });
    await create({ role: 'profesional', professionalUuid: otherProfessional.user.professionalUuid }).expect(404);
    await create({ role: 'cliente', clientUuid: otherCustomer.user.clientUuid }).expect(404);
    await create({ role: 'recepcionista', clientUuid: otherCustomer.user.clientUuid }).expect(422);
    const account = await create({ role: 'recepcionista' }).expect(201);
    const roleUrl = `/api/v1/users/${account.body.data.uuid}/role`;
    const update = (details) => request(app).patch(roleUrl).set('Cookie', admin.cookie).send(details);
    await update({ role: 'cliente', clientUuid: otherCustomer.user.clientUuid }).expect(404);
    const professional = await update({ role: 'profesional' }).expect(200);
    assert.ok(professional.body.data.professionalUuid);
    assert.equal(professional.body.data.clientUuid, null);
    assert.equal((await update({ role: 'profesional' }).expect(200)).body.data.professionalUuid, professional.body.data.professionalUuid);
    const customer = await update({ role: 'cliente' }).expect(200);
    assert.ok(customer.body.data.clientUuid);
    assert.equal(customer.body.data.professionalUuid, null);
    const reception = await update({ role: 'recepcionista' }).expect(200);
    assert.equal(reception.body.data.clientUuid, null);
    assert.equal(reception.body.data.professionalUuid, null);
  });

  it('deniega permisos sin política y rechaza concesiones inválidas sin cambiar las vigentes', async () => {
    const [admin, reception, customer] = await Promise.all([
      loginAs('clinica-aurora', 'admin@aurora.pe'),
      loginAs('clinica-aurora', 'recepcion@aurora.pe'),
      loginAs('clinica-aurora', 'lucia.paredes@correo.pe'),
    ]);
    const setPermissions = (role, permissions) => request(app).put(`/api/v1/roles/${role}/permissions`)
      .set('Cookie', admin.cookie).send({ permissions });
    await setPermissions('recepcionista', ['permiso:desconocido']).expect(422);
    await setPermissions('recepcionista', ['users:manage']).expect(422);
    await setPermissions('cliente', ['appointments:read:all']).expect(422);
    await request(app).get('/api/v1/clients').set('Cookie', reception.cookie).expect(200);

    const customerFilter = { tenantId: admin.organization.uuid, role: 'cliente' };
    await RolePolicy.updateOne(customerFilter, { $addToSet: { permissions: 'appointments:read:all' } });
    try {
      const appointments = await request(app).get('/api/v1/appointments').set('Cookie', customer.cookie).expect(200);
      assert.ok(appointments.body.data.length > 0);
      assert.ok(appointments.body.data.every((item) => item.clientUuid === customer.user.clientUuid));
    } finally {
      await RolePolicy.updateOne(customerFilter, { $pull: { permissions: 'appointments:read:all' } });
    }

    const stored = await RolePolicy.findOneAndDelete({ tenantId: admin.organization.uuid, role: 'recepcionista' }).lean();
    assert.ok(stored);
    try {
      await request(app).get('/api/v1/clients').set('Cookie', reception.cookie).expect(403);
    } finally {
      await RolePolicy.create(stored);
    }
  });
});
