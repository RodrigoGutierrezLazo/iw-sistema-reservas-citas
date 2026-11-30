import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { DEMO_ORGANIZATIONS, DEMO_PASSWORD } from '../config/demo.js';
import { getDatabaseStatus } from '../config/db.js';
import { env } from '../config/env.js';
import { Appointment } from '../models/Appointment.js';
import { Client } from '../models/Client.js';
import { Notification } from '../models/Notification.js';
import { Organization } from '../models/Organization.js';
import { Professional } from '../models/Professional.js';
import { RolePolicy } from '../models/RolePolicy.js';
import { Service } from '../models/Service.js';
import { User } from '../models/User.js';
import { DEFAULT_ROLE_PERMISSIONS, ROLES } from '../policies/AuthorizationPolicy.js';
import { dayjs, parseTenantDateTime } from '../utils/date.js';

const FULL_WEEK_SCHEDULES = [
  { dayOfWeek: 1, startTime: '08:00', endTime: '20:00', enabled: true },
  { dayOfWeek: 2, startTime: '08:00', endTime: '20:00', enabled: true },
  { dayOfWeek: 3, startTime: '08:00', endTime: '20:00', enabled: true },
  { dayOfWeek: 4, startTime: '08:00', endTime: '20:00', enabled: true },
  { dayOfWeek: 5, startTime: '08:00', endTime: '20:00', enabled: true },
  { dayOfWeek: 6, startTime: '09:00', endTime: '17:00', enabled: true },
  { dayOfWeek: 7, startTime: '09:00', endTime: '14:00', enabled: true },
];

const WEEKDAY_SCHEDULES = [
  { dayOfWeek: 1, startTime: '09:00', endTime: '19:00', enabled: true },
  { dayOfWeek: 2, startTime: '09:00', endTime: '19:00', enabled: true },
  { dayOfWeek: 3, startTime: '09:00', endTime: '19:00', enabled: true },
  { dayOfWeek: 4, startTime: '09:00', endTime: '19:00', enabled: true },
  { dayOfWeek: 5, startTime: '09:00', endTime: '19:00', enabled: true },
  { dayOfWeek: 6, startTime: '09:00', endTime: '15:00', enabled: true },
  { dayOfWeek: 7, startTime: '09:00', endTime: '13:00', enabled: false },
];

function ymdOffset(tz, daysOffset) {
  return dayjs().tz(tz).add(daysOffset, 'day').format('YYYY-MM-DD');
}

export async function seedDatabase({ forceReset = false } = {}) {
  const { mode } = getDatabaseStatus();
  const isLocalDemo = env.demoEnabled && mode === 'local-wiredtiger';
  const isTemporaryTest = env.nodeEnv === 'test' && mode === 'memory-test';
  if (!isLocalDemo && !isTemporaryTest) {
    throw new Error('El sembrado de demostración está deshabilitado en este entorno');
  }
  const existingOrgs = await Organization.countDocuments();
  if (existingOrgs > 0 && !forceReset) {
    return { skipped: true, organizations: existingOrgs };
  }

  if (forceReset) {
    await Promise.all([
      Organization.deleteMany({}),
      RolePolicy.deleteMany({}),
      User.deleteMany({}),
      Client.deleteMany({}),
      Professional.deleteMany({}),
      Service.deleteMany({}),
      Appointment.deleteMany({}),
      Notification.deleteMany({}),
    ]);
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const [{ accounts: auroraAccounts, ...auroraInfo }, { accounts: nordicaAccounts, ...nordicaInfo }] =
    DEMO_ORGANIZATIONS;

  // =========================================================================
  // INQUILINO 1: CLÍNICA DENTAL AURORA
  // =========================================================================
  const aurora = await Organization.create({
    ...auroraInfo,
    active: true,
  });

  await RolePolicy.insertMany(
    ROLES.map((role) => ({
      tenantId: aurora.uuid,
      role,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[role]],
    })),
  );

  const [draMendoza, drSalas, draVargas] = await Professional.insertMany([
    {
      tenantId: aurora.uuid,
      name: 'Dra. Valeria Mendoza',
      specialty: 'Odontología Estética y Rehabilitación',
      email: 'dra.mendoza@aurora.pe',
      phone: '+51 984 112 201',
      active: true,
      schedules: FULL_WEEK_SCHEDULES,
      absences: [
        {
          uuid: crypto.randomUUID(),
          startAt: parseTenantDateTime(ymdOffset('America/Lima', 3), '13:00', 'America/Lima').toDate(),
          endAt: parseTenantDateTime(ymdOffset('America/Lima', 3), '15:00', 'America/Lima').toDate(),
          reason: 'Comité clínico semanal',
        },
      ],
    },
    {
      tenantId: aurora.uuid,
      name: 'Dr. Sebastián Salas',
      specialty: 'Ortodoncia y Endodoncia',
      email: 'dr.salas@aurora.pe',
      phone: '+51 984 112 202',
      active: true,
      schedules: WEEKDAY_SCHEDULES,
      absences: [],
    },
    {
      tenantId: aurora.uuid,
      name: 'Dra. Camila Vargas',
      specialty: 'Periodoncia e Higiene Dental',
      email: 'dra.vargas@aurora.pe',
      phone: '+51 984 112 203',
      active: true,
      schedules: FULL_WEEK_SCHEDULES,
      absences: [],
    },
  ]);

  const [srvEval, srvLimp, srvOrto, srvBlanq] = await Service.insertMany([
    {
      tenantId: aurora.uuid,
      name: 'Evaluación Integral y Diagnóstico 3D',
      description: 'Consulta inicial con radiografía panorámica y plan de tratamiento.',
      category: 'Diagnóstico',
      durationMinutes: 30,
      price: 80,
      active: true,
    },
    {
      tenantId: aurora.uuid,
      name: 'Profilaxis y Destartraje Ultrasónico',
      description: 'Limpieza profunda con pulido fluorado y control gingival.',
      category: 'Prevención',
      durationMinutes: 45,
      price: 130,
      active: true,
    },
    {
      tenantId: aurora.uuid,
      name: 'Control Mensual de Ortodoncia',
      description: 'Ajuste de arcos, cambio de ligas y seguimiento digital.',
      category: 'Ortodoncia',
      durationMinutes: 30,
      price: 110,
      active: true,
    },
    {
      tenantId: aurora.uuid,
      name: 'Blanqueamiento LED Clínico',
      description: 'Sesión de aclaramiento dental asistido con protección gingival.',
      category: 'Estética',
      durationMinutes: 60,
      price: 360,
      active: true,
    },
  ]);

  const [cliLucia, cliMateo, cliSof, cliDiegoA, cliRenata] = await Client.insertMany([
    {
      tenantId: aurora.uuid,
      name: 'Lucía Paredes Quispe',
      email: 'lucia.paredes@correo.pe',
      phone: '+51 991 200 101',
      notes: 'Paciente recurrente con ortodoncia.',
      active: true,
    },
    {
      tenantId: aurora.uuid,
      name: 'Álvaro Huamán Torres',
      email: 'alvaro.huaman@correo.pe',
      phone: '+51 991 200 102',
      notes: 'Sensibilidad dental leve.',
      active: true,
    },
    {
      tenantId: aurora.uuid,
      name: 'Sofía Castro Medina',
      email: 'sofia.castro@correo.pe',
      phone: '+51 991 200 103',
      notes: 'Prefiere horarios de mañana.',
      active: true,
    },
    {
      tenantId: aurora.uuid,
      name: 'Andrés Benítez Flores',
      email: 'andres.benitez@correo.pe',
      phone: '+51 991 200 104',
      notes: '',
      active: true,
    },
    {
      tenantId: aurora.uuid,
      name: 'Renata Córdova Díaz',
      email: 'renata.cordova@correo.pe',
      phone: '+51 991 200 105',
      notes: '',
      active: true,
    },
  ]);

  const [auroraAdmin, auroraRecep, auroraProfUser, auroraClientUser] = await User.insertMany([
    {
      tenantId: aurora.uuid,
      name: 'Rodrigo Gutiérrez (Admin Aurora)',
      email: auroraAccounts.admin,
      phone: '+51 984 000 001',
      passwordHash,
      role: 'admin',
      active: true,
    },
    {
      tenantId: aurora.uuid,
      name: 'Grecia Vila (Recepción Aurora)',
      email: auroraAccounts.recepcionista,
      phone: '+51 984 000 002',
      passwordHash,
      role: 'recepcionista',
      active: true,
    },
    {
      tenantId: aurora.uuid,
      name: 'Dra. Valeria Mendoza',
      email: auroraAccounts.profesional,
      phone: '+51 984 112 201',
      passwordHash,
      role: 'profesional',
      professionalUuid: draMendoza.uuid,
      active: true,
    },
    {
      tenantId: aurora.uuid,
      name: 'Lucía Paredes Quispe',
      email: auroraAccounts.cliente,
      phone: '+51 991 200 101',
      passwordHash,
      role: 'cliente',
      clientUuid: cliLucia.uuid,
      active: true,
    },
  ]);

  const auroraApptsSeed = [
    { cli: cliLucia, prof: draMendoza, srv: srvLimp, offset: -12, time: '09:00', status: 'completada' },
    { cli: cliLucia, prof: drSalas, srv: srvOrto, offset: -9, time: '10:30', status: 'completada' },
    { cli: cliLucia, prof: draMendoza, srv: srvBlanq, offset: -5, time: '15:00', status: 'completada' },
    { cli: cliSof, prof: draVargas, srv: srvLimp, offset: -8, time: '11:00', status: 'completada' },
    { cli: cliSof, prof: draMendoza, srv: srvEval, offset: -4, time: '16:30', status: 'completada' },
    { cli: cliMateo, prof: drSalas, srv: srvOrto, offset: -6, time: '09:30', status: 'completada' },
    { cli: cliDiegoA, prof: draVargas, srv: srvEval, offset: -3, time: '10:00', status: 'no_asistio' },
    { cli: cliRenata, prof: draMendoza, srv: srvLimp, offset: -2, time: '12:00', status: 'cancelada', cancelReason: 'Reprogramación solicitada por viaje' },
    { cli: cliMateo, prof: draMendoza, srv: srvBlanq, offset: -1, time: '17:00', status: 'completada' },
    { cli: cliLucia, prof: draMendoza, srv: srvLimp, offset: 0, time: '11:00', status: 'confirmada' },
    { cli: cliSof, prof: drSalas, srv: srvEval, offset: 0, time: '15:30', status: 'programada' },
    { cli: cliLucia, prof: draMendoza, srv: srvOrto, offset: 1, time: '09:30', status: 'confirmada' },
    { cli: cliSof, prof: draVargas, srv: srvLimp, offset: 1, time: '11:00', status: 'programada' },
    { cli: cliMateo, prof: drSalas, srv: srvEval, offset: 2, time: '10:00', status: 'programada' },
    { cli: cliDiegoA, prof: draMendoza, srv: srvBlanq, offset: 2, time: '15:30', status: 'confirmada' },
    { cli: cliRenata, prof: draVargas, srv: srvLimp, offset: 3, time: '09:00', status: 'programada' },
    { cli: cliLucia, prof: draMendoza, srv: srvEval, offset: 4, time: '16:00', status: 'programada' },
    { cli: cliSof, prof: draMendoza, srv: srvLimp, offset: 5, time: '10:30', status: 'confirmada' },
  ];

  const auroraApptsDocs = auroraApptsSeed.map((item) => {
    const start = parseTenantDateTime(ymdOffset('America/Lima', item.offset), item.time, 'America/Lima');
    const end = start.add(item.srv.durationMinutes, 'minute');
    return {
      tenantId: aurora.uuid,
      clientUuid: item.cli.uuid,
      professionalUuid: item.prof.uuid,
      serviceUuid: item.srv.uuid,
      startAt: start.toDate(),
      endAt: end.toDate(),
      agreedDurationMinutes: item.srv.durationMinutes,
      agreedPrice: item.srv.price,
      currency: 'PEN',
      status: item.status,
      notes: 'Cita de demostración inicial',
      cancelReason: item.cancelReason || '',
      createdByUuid: auroraRecep.uuid,
    };
  });

  const createdAuroraAppts = await Appointment.insertMany(auroraApptsDocs);

  await Notification.insertMany([
    {
      tenantId: aurora.uuid,
      recipientUserUuid: auroraClientUser.uuid,
      appointmentUuid: createdAuroraAppts[9].uuid,
      eventType: 'confirmed',
      title: 'Cita confirmada',
      message: `Tu cita de Control Mensual de Ortodoncia con Dra. Valeria Mendoza fue confirmada para mañana a las 09:30.`,
      read: false,
    },
    {
      tenantId: aurora.uuid,
      recipientUserUuid: auroraProfUser.uuid,
      appointmentUuid: createdAuroraAppts[9].uuid,
      eventType: 'created',
      title: 'Agenda actualizada',
      message: `Tienes una cita confirmada con Lucía Paredes Quispe (${ymdOffset('America/Lima', 1)} 09:30).`,
      read: false,
    },
  ]);

  // =========================================================================
  // INQUILINO 2: BARBERÍA NÓRDICA STUDIO (AISLAMIENTO MULTI-TENANT)
  // =========================================================================
  const nordica = await Organization.create({
    ...nordicaInfo,
    active: true,
  });

  await RolePolicy.insertMany(
    ROLES.map((role) => ({
      tenantId: nordica.uuid,
      role,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[role]],
    })),
  );

  const [barMateo, barBruno] = await Professional.insertMany([
    {
      tenantId: nordica.uuid,
      name: 'Mateo Vega',
      specialty: 'Master Barber & Fade',
      email: 'mateo.vega@nordica.pe',
      phone: '+51 977 330 401',
      active: true,
      schedules: FULL_WEEK_SCHEDULES,
      absences: [],
    },
    {
      tenantId: nordica.uuid,
      name: 'Bruno Alarcón',
      specialty: 'Diseño de Barba y Ritual Toalla Caliente',
      email: 'bruno.alarcon@nordica.pe',
      phone: '+51 977 330 402',
      active: true,
      schedules: WEEKDAY_SCHEDULES,
      absences: [],
    },
  ]);

  const [srvCorte, srvBarba, srvCombo] = await Service.insertMany([
    {
      tenantId: nordica.uuid,
      name: 'Corte Clásico & Skin Fade',
      description: 'Asesoría de visagismo, corte de precisión y lavado energizante.',
      category: 'Cabello',
      durationMinutes: 45,
      price: 55,
      active: true,
    },
    {
      tenantId: nordica.uuid,
      name: 'Perfilado de Barba con Toalla Caliente',
      description: 'Afeitado tradicional con aceites esenciales y bálsamo hidratante.',
      category: 'Barba',
      durationMinutes: 30,
      price: 40,
      active: true,
    },
    {
      tenantId: nordica.uuid,
      name: 'Ritual Nórdico Completo (Corte + Barba)',
      description: 'Experiencia integral de corte, barba, vapor ozono y mascarilla negra.',
      category: 'Premium',
      durationMinutes: 75,
      price: 90,
      active: true,
    },
  ]);

  const [cliDiegoN, cliCarlosN, cliHugoN] = await Client.insertMany([
    {
      tenantId: nordica.uuid,
      name: 'Diego Salazar Ramos',
      email: 'diego.salazar@correo.pe',
      phone: '+51 966 410 801',
      notes: 'Corte taper fade medio.',
      active: true,
    },
    {
      tenantId: nordica.uuid,
      name: 'Carlos Navarro Peña',
      email: 'carlos.navarro@correo.pe',
      phone: '+51 966 410 802',
      notes: '',
      active: true,
    },
    {
      tenantId: nordica.uuid,
      name: 'Hugo Méndez León',
      email: 'hugo.mendez@correo.pe',
      phone: '+51 966 410 803',
      notes: '',
      active: true,
    },
  ]);

  const [nordicaAdmin, nordicaRecep, nordicaProfUser, nordicaClientUser] = await User.insertMany([
    {
      tenantId: nordica.uuid,
      name: 'Luis Vila (Admin Nórdica)',
      email: nordicaAccounts.admin,
      phone: '+51 977 000 001',
      passwordHash,
      role: 'admin',
      active: true,
    },
    {
      tenantId: nordica.uuid,
      name: 'Valeria Rojas (Recepción Nórdica)',
      email: nordicaAccounts.recepcionista,
      phone: '+51 977 000 002',
      passwordHash,
      role: 'recepcionista',
      active: true,
    },
    {
      tenantId: nordica.uuid,
      name: 'Mateo Vega',
      email: nordicaAccounts.profesional,
      phone: '+51 977 330 401',
      passwordHash,
      role: 'profesional',
      professionalUuid: barMateo.uuid,
      active: true,
    },
    {
      tenantId: nordica.uuid,
      name: 'Diego Salazar Ramos',
      email: nordicaAccounts.cliente,
      phone: '+51 966 410 801',
      passwordHash,
      role: 'cliente',
      clientUuid: cliDiegoN.uuid,
      active: true,
    },
  ]);

  const nordicaApptsSeed = [
    { cli: cliDiegoN, prof: barMateo, srv: srvCombo, offset: -7, time: '16:00', status: 'completada' },
    { cli: cliDiegoN, prof: barMateo, srv: srvCorte, offset: -2, time: '18:00', status: 'completada' },
    { cli: cliCarlosN, prof: barBruno, srv: srvBarba, offset: -4, time: '15:00', status: 'completada' },
    { cli: cliHugoN, prof: barMateo, srv: srvCorte, offset: -1, time: '14:00', status: 'no_asistio' },
    { cli: cliCarlosN, prof: barMateo, srv: srvCorte, offset: 0, time: '15:00', status: 'confirmada' },
    { cli: cliDiegoN, prof: barMateo, srv: srvCombo, offset: 1, time: '17:00', status: 'confirmada' },
    { cli: cliCarlosN, prof: barBruno, srv: srvBarba, offset: 2, time: '11:30', status: 'programada' },
    { cli: cliHugoN, prof: barMateo, srv: srvCorte, offset: 3, time: '10:00', status: 'programada' },
  ];

  const nordicaApptsDocs = nordicaApptsSeed.map((item) => {
    const start = parseTenantDateTime(ymdOffset('America/Lima', item.offset), item.time, 'America/Lima');
    const end = start.add(item.srv.durationMinutes, 'minute');
    return {
      tenantId: nordica.uuid,
      clientUuid: item.cli.uuid,
      professionalUuid: item.prof.uuid,
      serviceUuid: item.srv.uuid,
      startAt: start.toDate(),
      endAt: end.toDate(),
      agreedDurationMinutes: item.srv.durationMinutes,
      agreedPrice: item.srv.price,
      currency: 'PEN',
      status: item.status,
      notes: 'Reserva inicial Barbería Nórdica',
      cancelReason: '',
      createdByUuid: nordicaRecep.uuid,
    };
  });

  const createdNordicaAppts = await Appointment.insertMany(nordicaApptsDocs);

  await Notification.insertMany([
    {
      tenantId: nordica.uuid,
      recipientUserUuid: nordicaClientUser.uuid,
      appointmentUuid: createdNordicaAppts[4].uuid,
      eventType: 'confirmed',
      title: 'Cita confirmada en Barbería Nórdica',
      message: 'Te esperamos mañana a las 17:00 para tu Ritual Nórdico Completo con Mateo Vega.',
      read: false,
    },
    {
      tenantId: nordica.uuid,
      recipientUserUuid: nordicaProfUser.uuid,
      appointmentUuid: createdNordicaAppts[4].uuid,
      eventType: 'created',
      title: 'Nueva reserva asignada',
      message: 'Diego Salazar Ramos reservó Ritual Nórdico Completo para mañana a las 17:00.',
      read: false,
    },
  ]);

  return {
    skipped: false,
    organizations: 2,
    appointments: createdAuroraAppts.length + createdNordicaAppts.length,
    auroraAdminUuid: auroraAdmin.uuid,
    nordicaAdminUuid: nordicaAdmin.uuid,
  };
}
