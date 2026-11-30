import express from 'express';
import { getDatabaseStatus } from '../config/db.js';
import { createRequirePermission } from '../middlewares/authMiddleware.js';
import { loginRateLimiter } from '../middlewares/rateLimiter.js';
import { tenantGuard } from '../middlewares/tenantGuard.js';

export function createApiRouter(container) {
  const router = express.Router();
  const {
    authMiddleware,
    authorizationPolicy,
    controllers: {
      authController,
      clientController,
      professionalController,
      serviceController,
      availabilityController,
      appointmentController,
      dashboardController,
      userRoleController,
      notificationController,
    },
  } = container;

  const can = (...perms) => createRequirePermission(authorizationPolicy, ...perms);

  // Health & CSP report endpoint
  router.get('/health', (_req, res) => {
    const db = getDatabaseStatus();
    res.status(db.state === 'connected' ? 200 : 503).json({
      status: db.state === 'connected' ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      database: db,
    });
  });

  router.post('/csp-reports', (_req, res) => {
    res.status(204).end();
  });

  // Auth
  router.get('/auth/demo-tenants', authController.demoTenants);
  router.get('/auth/session', authController.session);
  router.post('/auth/login', loginRateLimiter, authController.login);
  router.post('/auth/logout', authMiddleware, authController.logout);
  router.get('/auth/me', authMiddleware, tenantGuard, authController.me);

  // Todas las rutas siguientes requieren JWT válido y contexto de inquilino íntegro
  router.use(authMiddleware, tenantGuard);

  // Clients
  router.get('/clients', can('clients:read'), clientController.list);
  router.get('/clients/:uuid', can('clients:read', 'appointments:read:own'), clientController.getByUuid);
  router.post('/clients', can('clients:create'), clientController.create);
  router.patch('/clients/:uuid', can('clients:update'), clientController.update);
  router.delete('/clients/:uuid', can('clients:delete'), clientController.remove);

  // Professionals
  router.get('/professionals', can('professionals:read'), professionalController.list);
  router.get('/professionals/:uuid', can('professionals:read'), professionalController.getByUuid);
  router.post('/professionals', can('professionals:manage'), professionalController.create);
  router.patch('/professionals/:uuid', can('professionals:manage'), professionalController.update);
  router.put(
    '/professionals/:uuid/schedules',
    can('schedules:manage'),
    professionalController.updateSchedules,
  );
  router.post(
    '/professionals/:uuid/absences',
    can('schedules:manage'),
    professionalController.addAbsence,
  );
  router.delete(
    '/professionals/:uuid/absences/:absenceUuid',
    can('schedules:manage'),
    professionalController.removeAbsence,
  );
  router.patch('/professionals/:uuid/status', can('professionals:manage'), professionalController.setActive);

  // Services
  router.get('/services', can('services:read'), serviceController.list);
  router.get('/services/:uuid', can('services:read'), serviceController.getByUuid);
  router.post('/services', can('services:manage'), serviceController.create);
  router.patch('/services/:uuid', can('services:manage'), serviceController.update);
  router.patch('/services/:uuid/status', can('services:manage'), serviceController.setActive);

  // Availability
  router.get('/availability', can('availability:read'), availabilityController.getSlots);

  // Appointments
  router.get(
    '/appointments',
    can('appointments:read:all', 'appointments:read:own'),
    appointmentController.list,
  );
  router.get(
    '/appointments/filter-services',
    can('appointments:read:all', 'appointments:read:own'),
    appointmentController.listFilterServices,
  );
  router.get(
    '/appointments/:uuid',
    can('appointments:read:all', 'appointments:read:own'),
    appointmentController.getByUuid,
  );
  router.post(
    '/appointments',
    can('appointments:create', 'appointments:create:own'),
    appointmentController.create,
  );
  router.patch('/appointments/:uuid', can('appointments:update'), appointmentController.updateDetails);
  router.patch(
    '/appointments/:uuid/reschedule',
    can('appointments:reschedule', 'appointments:reschedule:own'),
    appointmentController.reschedule,
  );
  router.patch(
    '/appointments/:uuid/status',
    can(
      'appointments:confirm',
      'appointments:complete',
      'appointments:no_show',
      'appointments:cancel',
      'appointments:cancel:own',
    ),
    appointmentController.transitionStatus,
  );
  router.delete('/appointments/:uuid', can('appointments:delete'), appointmentController.removeCancelled);

  // Dashboard
  router.get('/dashboard/summary', can('dashboard:read'), dashboardController.getSummary);

  // Users & RBAC
  router.get('/users', can('users:manage'), userRoleController.listUsers);
  router.post('/users', can('users:manage'), userRoleController.createUser);
  router.patch('/users/:uuid/role', can('users:manage'), userRoleController.updateUserRole);
  router.patch('/users/:uuid/status', can('users:manage'), userRoleController.updateUserStatus);
  router.get('/roles', can('roles:manage'), userRoleController.listRoles);
  router.put('/roles/:role/permissions', can('roles:manage'), userRoleController.updateRolePermissions);

  // Notifications
  router.get('/notifications', can('notifications:read:own'), notificationController.listMine);
  router.patch('/notifications/read-all', can('notifications:read:own'), notificationController.markAllRead);
  router.patch('/notifications/:uuid/read', can('notifications:read:own'), notificationController.markRead);

  return router;
}
