import assert from 'node:assert/strict';
import { fork, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { after, before, describe, it, mock } from 'node:test';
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
  let container;

  before(async () => {
    const { mode, dbName } = await connectDatabase();
    assert.equal(mode, 'memory-test');
    assert.equal(dbName, 'reservas_saas_test');
    await seedDatabase();
    const built = createApp();
    app = built.app;
    container = built.container;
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

  async function schedulingFixture() {
    const admin = await loginAs('clinica-aurora', 'admin@aurora.pe');
    const [clients, services] = await Promise.all([
      request(app).get('/api/v1/clients?search=Lucía').set('Cookie', admin.cookie).expect(200),
      request(app).get('/api/v1/services').set('Cookie', admin.cookie).expect(200),
    ]);
    const clientUuid = clients.body.data[0].uuid;
    const serviceUuid = services.body.data.find((service) => service.durationMinutes === 30).uuid;
    const date = dayjs().tz('America/Lima').add(49, 'day').day(1).format('YYYY-MM-DD');
    const interval = (startTime, endTime) => ({ dayOfWeek: 1, startTime, endTime, enabled: true });
    const at = (time) => parseTenantDateTime(date, time, 'America/Lima').toISOString();
    const addProfessional = async () => {
      const response = await request(app).post('/api/v1/professionals').set('Cookie', admin.cookie).send({
        name: 'Profesional de prueba', email: `${crypto.randomUUID()}@prueba.pe`, schedules: [interval('09:00', '18:00')],
      }).expect(201);
      return response.body.data.uuid;
    };
    const book = (professionalUuid, time, service = serviceUuid) => request(app).post('/api/v1/appointments')
      .set('Cookie', admin.cookie).send({ clientUuid, professionalUuid, serviceUuid: service, startAt: at(time) });
    const available = (professionalUuid, options = {}) => request(app).get('/api/v1/availability')
      .set('Cookie', admin.cookie).query({ professionalUuid, date, serviceUuid, ...options });
    const setSchedule = (professionalUuid, schedules) => request(app).put(`/api/v1/professionals/${professionalUuid}/schedules`)
      .set('Cookie', admin.cookie).send({ schedules });
    const addAbsence = (professionalUuid, start, end) => request(app).post(`/api/v1/professionals/${professionalUuid}/absences`)
      .set('Cookie', admin.cookie).send({ startAt: at(start), endAt: at(end), reason: 'Ausencia de prueba' });
    return { admin, clientUuid, serviceUuid, date, interval, at, addProfessional, book, available, setSchedule, addAbsence };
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
    await request(app).patch(`/api/v1/appointments/${contiguous1.body.data.uuid}`)
      .set('Cookie', admin.cookie).send({ notes: 'No aplica a una cita cancelada' }).expect(409);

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

    // Profesional ve solo sus citas y solo puede completarlas desde su inicio.
    const profAppts = await request(app).get('/api/v1/appointments').set('Cookie', prof.cookie);
    assert.equal(profAppts.status, 200);
    assert.ok(profAppts.body.data.every((a) => a.professionalUuid === dra.uuid));

    const earlyCompletion = await request(app)
      .patch(`/api/v1/appointments/${apptUuid}/status`)
      .set('Cookie', prof.cookie)
      .send({ status: 'completada' });
    assert.equal(earlyCompletion.status, 409);
    assert.equal(earlyCompletion.body.code, 'APPOINTMENT_NOT_STARTED');

    const started = dayjs().subtract(1, 'minute');
    await Appointment.updateOne({ tenantId: admin.organization.uuid, uuid: apptUuid }, {
      startAt: started.toDate(),
      endAt: started.add(bookRes.body.data.agreedDurationMinutes, 'minute').toDate(),
    });
    const completeRes = await request(app)
      .patch(`/api/v1/appointments/${apptUuid}/status`)
      .set('Cookie', prof.cookie)
      .send({ status: 'completada' });
    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.body.data.status, 'completada');
    await request(app).patch(`/api/v1/appointments/${apptUuid}`)
      .set('Cookie', admin.cookie).send({ notes: 'No aplica a una cita completada' }).expect(409);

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

  it('ofrece jornadas partidas y conserva la jornada si el cambio deja fuera una cita', async () => {
    const { addProfessional, available, book, interval, setSchedule, admin } = await schedulingFixture();
    const professionalUuid = await addProfessional();
    const morning = interval('09:00', '12:00');
    const afternoon = interval('14:00', '18:00');
    await setSchedule(professionalUuid, [morning, afternoon]).expect(200);

    const initial = await available(professionalUuid).expect(200);
    const starts = initial.body.data.slots.map((slot) => slot.startTime);
    assert.ok(starts.includes('11:30') && starts.includes('14:00'));
    assert.equal(starts.some((start) => start > '11:30' && start < '14:00'), false);
    assert.equal((await book(professionalUuid, '11:45').expect(409)).body.code, 'OUTSIDE_SCHEDULE');
    await book(professionalUuid, '11:30').expect(201);

    await setSchedule(professionalUuid, [interval('13:00', '09:00'), afternoon]).expect(422);
    await setSchedule(professionalUuid, [morning, interval('11:45', '14:00')]).expect(422);
    const conflict = await setSchedule(professionalUuid, [interval('09:00', '11:45'), afternoon]).expect(409);
    assert.equal(conflict.body.code, 'SCHEDULE_CONFLICTS_WITH_APPOINTMENT');
    const saved = await request(app).get(`/api/v1/professionals/${professionalUuid}`).set('Cookie', admin.cookie).expect(200);
    assert.deepEqual(saved.body.data.schedules, [morning, afternoon]);
    await setSchedule(professionalUuid, [interval('09:00', '11:45'), interval('11:45', '12:00'), afternoon]).expect(200);
  });

  it('rechaza ausencias que se cruzan y devuelve los turnos al retirar un bloqueo', async () => {
    const { addProfessional, available, book, addAbsence, admin } = await schedulingFixture();
    const professionalUuid = await addProfessional();
    const appointment = await book(professionalUuid, '10:00').expect(201);
    const overlap = await addAbsence(professionalUuid, '10:15', '11:00').expect(409);
    assert.equal(overlap.body.code, 'ABSENCE_CONFLICTS_WITH_APPOINTMENT');
    const afterConflict = await request(app).get(`/api/v1/appointments/${appointment.body.data.uuid}`)
      .set('Cookie', admin.cookie).expect(200);
    assert.equal(afterConflict.body.data.status, 'programada');

    const blocked = await addAbsence(professionalUuid, '10:30', '11:00').expect(201);
    assert.equal(blocked.body.data.absences.length, 1);
    const absenceUuid = blocked.body.data.absences[0].uuid;
    const beforeRemoval = await available(professionalUuid).expect(200);
    assert.equal(beforeRemoval.body.data.slots.some((slot) => slot.startTime === '10:30'), false);
    assert.ok(beforeRemoval.body.data.slots.some((slot) => slot.startTime === '11:00'));
    assert.equal((await book(professionalUuid, '10:30').expect(409)).body.code, 'PROFESSIONAL_ABSENCE');

    await request(app).delete(`/api/v1/professionals/${professionalUuid}/absences/${absenceUuid}`)
      .set('Cookie', admin.cookie).expect(200);
    assert.ok((await available(professionalUuid).expect(200)).body.data.slots.some((slot) => slot.startTime === '10:30'));
    await book(professionalUuid, '10:30').expect(201);
    const freeProfessional = await addProfessional();
    await addAbsence(freeProfessional, '09:00', '18:00').expect(201);
    assert.deepEqual((await available(freeProfessional).expect(200)).body.data.slots, []);
  });

  it('reprograma con el precio y duración acordados y conserva la reserva si el destino está ocupado', async () => {
    const { addProfessional, available, at, book, date, interval, setSchedule, admin } = await schedulingFixture();
    const [source, destination] = await Promise.all([addProfessional(), addProfessional()]);
    const service = await request(app).post('/api/v1/services').set('Cookie', admin.cookie)
      .send({ name: 'Servicio para reprogramación', durationMinutes: 30, price: 75 }).expect(201);
    const serviceUuid = service.body.data.uuid;
    const original = (await book(source, '09:00', serviceUuid).expect(201)).body.data;
    await setSchedule(destination, [interval('09:00', '12:00')]).expect(200);
    await book(destination, '10:00').expect(201);
    await request(app).patch(`/api/v1/services/${serviceUuid}`).set('Cookie', admin.cookie)
      .send({ durationMinutes: 60, price: 120 }).expect(200);
    const normalSlots = await available(destination, { serviceUuid }).expect(200);
    assert.equal(normalSlots.body.data.slots.some((slot) => slot.startTime === '11:30'), false);
    await request(app).patch(`/api/v1/services/${serviceUuid}/status`).set('Cookie', admin.cookie)
      .send({ active: false }).expect(200);
    await available(destination, { serviceUuid }).expect(404);
    await book(destination, '09:00', serviceUuid).expect(404);

    const sameSlot = await available(source, { excludeAppointmentUuid: original.uuid }).expect(200);
    assert.ok(sameSlot.body.data.slots.some((slot) => slot.startTime === '09:00'));
    const movingSlots = await available(destination, { excludeAppointmentUuid: original.uuid }).expect(200);
    assert.equal(movingSlots.body.data.durationMinutes, 30);
    assert.ok(movingSlots.body.data.slots.some((slot) => slot.startTime === '11:30'));
    assert.equal(movingSlots.body.data.slots.some((slot) => slot.startTime === '10:00'), false);

    const otherTenant = await loginAs('barberia-nordica', 'admin@nordica.pe');
    await request(app).get('/api/v1/availability').set('Cookie', otherTenant.cookie)
      .query({ date, professionalUuid: destination, excludeAppointmentUuid: original.uuid }).expect(404);
    const customer = await loginAs('clinica-aurora', 'lucia.paredes@correo.pe');
    await request(app).get('/api/v1/availability').set('Cookie', customer.cookie)
      .query({ date, professionalUuid: source, excludeAppointmentUuid: original.uuid }).expect(200);
    const allAppointments = await request(app).get('/api/v1/appointments?limit=100').set('Cookie', admin.cookie).expect(200);
    const unrelated = allAppointments.body.data.find((appointment) => appointment.clientUuid !== customer.user.clientUuid);
    assert.ok(unrelated);
    await request(app).get('/api/v1/availability').set('Cookie', customer.cookie)
      .query({ date, professionalUuid: destination, excludeAppointmentUuid: unrelated.uuid }).expect(403);

    const appointmentPath = `/api/v1/appointments/${original.uuid}`;
    const move = (time) => request(app).patch(`${appointmentPath}/reschedule`).set('Cookie', admin.cookie)
      .send({ professionalUuid: destination, startAt: at(time) });
    assert.equal((await move('10:00').expect(409)).body.code, 'APPOINTMENT_OVERLAP');
    const unchanged = await request(app).get(appointmentPath).set('Cookie', admin.cookie).expect(200);
    assert.deepEqual(unchanged.body.data, original);
    const updated = (await move('11:30').expect(200)).body.data;
    assert.equal(updated.uuid, original.uuid);
    assert.equal(updated.professionalUuid, destination);
    assert.equal(updated.agreedDurationMinutes, 30);
    assert.equal(updated.agreedPrice, 75);
    assert.equal(updated.endAt, at('12:00'));
    await book(source, '09:00').expect(201);
  });

  it('solo registra inasistencia desde el fin y protege las citas terminales', async () => {
    const { admin, clientUuid, serviceUuid } = await schedulingFixture();
    const professional = await loginAs('clinica-aurora', 'dra.mendoza@aurora.pe');
    const started = dayjs().subtract(1, 'minute');
    const appointment = await Appointment.create({
      tenantId: admin.organization.uuid, clientUuid, serviceUuid, professionalUuid: professional.user.professionalUuid,
      startAt: started.toDate(), endAt: started.add(30, 'minute').toDate(), agreedDurationMinutes: 30,
      agreedPrice: 75, currency: 'PEN', status: 'programada', createdByUuid: admin.user.uuid,
    });
    const appointmentPath = `/api/v1/appointments/${appointment.uuid}`;
    const confirm = () => request(app).patch(`${appointmentPath}/status`).set('Cookie', admin.cookie)
      .send({ status: 'confirmada' });
    assert.equal((await confirm().expect(200)).body.data.status, 'confirmada');
    await confirm().expect(200);
    const notifications = await request(app).get('/api/v1/notifications').set('Cookie', professional.cookie).expect(200);
    assert.equal(notifications.body.data.items.filter((item) => item.appointmentUuid === appointment.uuid).length, 1);
    const reportAbsence = () => request(app).patch(`${appointmentPath}/status`).set('Cookie', professional.cookie)
      .send({ status: 'no_asistio' });
    const early = await reportAbsence().expect(409);
    assert.equal(early.body.code, 'APPOINTMENT_NOT_ENDED');

    await Appointment.updateOne({ tenantId: admin.organization.uuid, uuid: appointment.uuid }, {
      startAt: started.subtract(30, 'minute').toDate(), endAt: started.toDate(),
    });
    assert.equal((await reportAbsence().expect(200)).body.data.status, 'no_asistio');
    await request(app).patch(appointmentPath).set('Cookie', admin.cookie).send({ notes: 'Cambio indebido' }).expect(409);
    await request(app).patch(`${appointmentPath}/reschedule`).set('Cookie', admin.cookie)
      .send({ startAt: dayjs().add(1, 'day').toISOString() }).expect(409);
    await request(app).patch(`${appointmentPath}/status`).set('Cookie', admin.cookie).send({ status: 'cancelada' }).expect(409);
  });

  it('serializa una reserva y un bloqueo concurrentes que compiten por el mismo turno', async () => {
    const { addProfessional, book, addAbsence, admin } = await schedulingFixture();
    const professionalUuid = await addProfessional();
    const [appointment, absence] = await Promise.all([
      book(professionalUuid, '10:00'),
      addAbsence(professionalUuid, '10:00', '11:00'),
    ]);
    assert.deepEqual([appointment.status, absence.status].sort(), [201, 409]);
    const saved = await request(app).get(`/api/v1/professionals/${professionalUuid}`).set('Cookie', admin.cookie).expect(200);
    assert.equal(saved.body.data.absences.length, absence.status === 201 ? 1 : 0);
    assert.equal(await Appointment.countDocuments({ tenantId: admin.organization.uuid, professionalUuid }), appointment.status === 201 ? 1 : 0);
  });

  it('acota el rango a días de la organización y pagina más de 200 citas sin repetir IDs', async () => {
    const { admin, clientUuid, serviceUuid, addProfessional } = await schedulingFixture();
    const professionalUuid = await addProfessional();
    const date = '2040-03-10';
    const midnight = parseTenantDateTime(date, '00:00', admin.organization.timezone);
    const base = {
      tenantId: admin.organization.uuid, clientUuid, professionalUuid, serviceUuid,
      agreedDurationMinutes: 15, agreedPrice: 30, createdByUuid: admin.user.uuid,
    };
    const at = (minute) => ({
      ...base, startAt: midnight.add(minute, 'minute').toDate(), endAt: midnight.add(minute + 15, 'minute').toDate(),
    });
    const [previous, ...rows] = await Appointment.insertMany([
      at(-1), ...Array.from({ length: 203 }, (_, index) => at(index)), at(1440),
    ]);
    const last = rows.pop();
    const list = (query) => request(app).get('/api/v1/appointments').set('Cookie', admin.cookie)
      .query({ from: date, to: date, professionalUuid, limit: 200, ...query });
    const [first, second] = await Promise.all([list({ page: 1 }).expect(200), list({ page: 2 }).expect(200)]);
    const ids = [...first.body.data, ...second.body.data].map(({ uuid }) => uuid);
    assert.equal(first.body.pagination.totalPages, 2);
    assert.equal(first.body.data.length, 200);
    assert.equal(second.body.data.length, 3);
    assert.deepEqual(ids, rows.map(({ uuid }) => uuid));
    assert.ok(!ids.includes(previous.uuid) && !ids.includes(last.uuid));
    await list({ from: '2040-03-11' }).expect(422);
  });

  it('combina búsqueda, IDs, servicio inactivo, estado y fechas sin exponer citas ajenas', async () => {
    const { admin, clientUuid, addProfessional, at, date } = await schedulingFixture();
    const professionalUuid = await addProfessional();
    const { serviceRepo, clientRepo } = container.repositories;
    const { uuid: tenantId } = admin.organization;
    const otherClient = await clientRepo.findOne(tenantId, { uuid: { $ne: clientUuid } });
    const hiddenService = await serviceRepo.create(tenantId, {
      name: 'Servicio histórico de prueba', durationMinutes: 30, price: 35, active: false,
    });
    const unrelatedService = await serviceRepo.create(tenantId, {
      name: 'Servicio histórico ajeno', durationMinutes: 30, price: 35, active: false,
    });
    const base = {
      tenantId, clientUuid, professionalUuid, serviceUuid: hiddenService.uuid, startAt: at('09:00'),
      endAt: at('09:30'), agreedDurationMinutes: 30, agreedPrice: 35, createdByUuid: admin.user.uuid,
    };
    const [target] = await Appointment.insertMany([
      { ...base, status: 'confirmada' },
      { ...base, serviceUuid: unrelatedService.uuid, clientUuid: otherClient.uuid, status: 'confirmada' },
    ]);
    const reception = await loginAs('clinica-aurora', 'recepcion@aurora.pe');
    const list = (overrides) => request(app).get('/api/v1/appointments').set('Cookie', reception.cookie)
      .query({ professionalUuid, clientUuid, serviceUuid: hiddenService.uuid, search: 'Lucía', status: 'confirmada', from: date, to: date, ...overrides });
    assert.deepEqual((await list({}).expect(200)).body.data.map(({ uuid }) => uuid), [target.uuid]);
    assert.deepEqual((await list({ clientUuid: otherClient.uuid }).expect(200)).body.data, []);
    assert.deepEqual((await list({ status: 'cancelada' }).expect(200)).body.data, []);
    const customer = await loginAs('clinica-aurora', 'lucia.paredes@correo.pe');
    const otherTenant = await loginAs('barberia-nordica', 'admin@nordica.pe');
    for (const session of [reception, customer, otherTenant]) {
      const response = await request(app).get('/api/v1/appointments/filter-services').set('Cookie', session.cookie).expect(200);
      assertNoInternalIds(response.body.data);
      const ids = response.body.data.map(({ uuid }) => uuid);
      assert.equal(ids.includes(hiddenService.uuid), session !== otherTenant);
      assert.equal(ids.includes(unrelatedService.uuid), session === reception);
    }
    await request(app).get('/api/v1/appointments').set('Cookie', customer.cookie)
      .query({ clientUuid: otherClient.uuid }).expect(403);
  });

  it('calcula indicadores por tenant y día local e incluye los días sin actividad', async () => {
    const { admin, clientUuid, serviceUuid, addProfessional } = await schedulingFixture();
    const professionalUuid = await addProfessional();
    const { uuid: tenantId, timezone } = admin.organization;
    const otherTenant = await loginAs('barberia-nordica', 'admin@nordica.pe');
    const at = (date, time) => parseTenantDateTime(date, time, timezone).toDate();
    const daily = (date, time, status, overrides = {}) => {
      const startAt = at(date, time);
      return {
        tenantId, clientUuid, professionalUuid, serviceUuid, status, startAt,
        endAt: new Date(+startAt + 1800000), agreedDurationMinutes: 30, agreedPrice: 20,
        createdByUuid: admin.user.uuid, ...overrides,
      };
    };
    await Appointment.insertMany([
      daily('2040-07-10', '23:30', 'programada'),
      daily('2040-07-12', '08:00', 'completada'),
      daily('2040-07-12', '08:30', 'no_asistio'),
      daily('2040-07-12', '09:00', 'cancelada'),
      daily('2040-07-13', '00:00', 'programada'),
      daily('2040-07-11', '09:00', 'programada', { tenantId: otherTenant.organization.uuid }),
    ]);
    const summary = (query = {}) => request(app).get('/api/v1/dashboard/summary').set('Cookie', admin.cookie)
      .query({ from: '2040-07-10', to: '2040-07-12', ...query });
    const { data } = (await summary().expect(200)).body;
    assert.equal(data.kpis.scheduledCount, 1);
    assert.equal(data.kpis.totalAppointments, 4);
    assert.equal(data.kpis.attendanceRate, 50);
    assert.equal(data.topServices[0].count, 3);
    assert.equal(data.frequentClients[0].clientUuid, clientUuid);
    assert.deepEqual(data.dailySeries.map(({ date, total }) => [date, total]), [
      ['2040-07-10', 1], ['2040-07-11', 0], ['2040-07-12', 3],
    ]);
    const empty = (await summary({ from: '2040-07-11', to: '2040-07-11' }).expect(200)).body.data;
    assert.equal(empty.kpis.attendanceRate, null);
    assert.equal(empty.dailySeries[0].total, 0);
    await summary({ from: '2040-07-13' }).expect(422);
    await summary({ to: '2041-07-11' }).expect(422);
  });

  it('conserva la reserva ante un fallo parcial de avisos sin duplicarlos al reintentar', async () => {
    const { admin, clientUuid, serviceUuid, at } = await schedulingFixture();
    const professional = await loginAs('clinica-aurora', 'dra.mendoza@aurora.pe');
    const customer = await loginAs('clinica-aurora', 'lucia.paredes@correo.pe');
    const { appointmentRepo, notificationRepo, professionalRepo } = container.repositories;
    const professionalUuid = professional.user.professionalUuid;
    const { uuid: tenantId } = admin.organization;
    const dayOfWeek = dayjs(at('15:00')).tz(admin.organization.timezone).day() || 7;
    await professionalRepo.updateByUuid(tenantId, professionalUuid, {
      schedules: [{ dayOfWeek, startTime: '09:00', endTime: '18:00', enabled: true }],
    });
    const originalCreate = notificationRepo.create.bind(notificationRepo);
    const fault = mock.method(notificationRepo, 'create', async (tenant, payload) => {
      if (payload.recipientUserUuid === customer.user.uuid) throw new Error('Falla de persistencia simulada');
      return originalCreate(tenant, payload);
    });
    const warning = mock.method(console, 'warn', () => {});
    const key = crypto.randomUUID();
    const save = () => request(app).post('/api/v1/appointments').set('Cookie', admin.cookie).set('Idempotency-Key', key)
      .send({ clientUuid, serviceUuid, professionalUuid, startAt: at('15:00') }).expect(201);
    try {
      const first = (await save()).body.data;
      const retry = (await save()).body.data;
      assert.equal(first.uuid, retry.uuid);
      assert.equal(await appointmentRepo.count(tenantId, { idempotencyKey: key }), 1);
      assert.equal(await notificationRepo.count(tenantId, { appointmentUuid: first.uuid, eventType: 'created' }), 1);
      assert.equal(fault.mock.callCount(), 2);
      assert.equal(warning.mock.callCount(), 1);
      const reschedule = () => request(app).patch(`/api/v1/appointments/${first.uuid}/reschedule`).set('Cookie', admin.cookie)
        .send({ startAt: at('16:00') }).expect(200);
      await reschedule();
      await reschedule();
      assert.equal(await notificationRepo.count(tenantId, { appointmentUuid: first.uuid, eventType: 'rescheduled' }), 1);
      assert.equal(fault.mock.callCount(), 4);
      assert.equal(warning.mock.callCount(), 2);
    } finally {
      warning.mock.restore();
      fault.mock.restore();
    }
  });
});
