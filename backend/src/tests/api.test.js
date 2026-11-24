process.env.NODE_ENV = 'test';

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { seedDatabase } from '../seeds/seed.js';
import { dayjs, parseTenantDateTime } from '../utils/date.js';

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
    await connectDatabase();
    await seedDatabase({ forceReset: true });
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
    return {
      cookie: res.headers['set-cookie'],
      token: res.body.data.token,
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
    const tenantsRes = await request(app).get('/api/v1/auth/demo-tenants');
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
    const dra = profsRes.body.data.find((p) => p.email === 'dra.mendoza@aurora.pe');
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
});
