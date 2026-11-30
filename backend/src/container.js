import { AppointmentController } from './controllers/AppointmentController.js';
import { AuthController } from './controllers/AuthController.js';
import { AvailabilityController } from './controllers/AvailabilityController.js';
import { ClientController } from './controllers/ClientController.js';
import { DashboardController } from './controllers/DashboardController.js';
import { NotificationController } from './controllers/NotificationController.js';
import { ProfessionalController } from './controllers/ProfessionalController.js';
import { ServiceController } from './controllers/ServiceController.js';
import { UserRoleController } from './controllers/UserRoleController.js';
import { createAuthMiddleware } from './middlewares/authMiddleware.js';
import { AuthorizationPolicy } from './policies/AuthorizationPolicy.js';
import { AppointmentRepository } from './repositories/AppointmentRepository.js';
import { ClientRepository } from './repositories/ClientRepository.js';
import { NotificationRepository } from './repositories/NotificationRepository.js';
import { OrganizationRepository } from './repositories/OrganizationRepository.js';
import { ProfessionalRepository } from './repositories/ProfessionalRepository.js';
import { RolePolicyRepository } from './repositories/RolePolicyRepository.js';
import { ServiceRepository } from './repositories/ServiceRepository.js';
import { UserRepository } from './repositories/UserRepository.js';
import { AppointmentService } from './services/AppointmentService.js';
import { AuthService } from './services/AuthService.js';
import { AvailabilityService } from './services/AvailabilityService.js';
import { ClientService } from './services/ClientService.js';
import { DashboardService } from './services/DashboardService.js';
import { NotificationService } from './services/NotificationService.js';
import { ProfessionalService } from './services/ProfessionalService.js';
import { ServiceCatalogService } from './services/ServiceCatalogService.js';
import { UserRoleService } from './services/UserRoleService.js';
import { KeyedMutex } from './utils/mutex.js';

const scheduleMutex = new KeyedMutex();

export function buildContainer() {
  const organizationRepo = new OrganizationRepository();
  const rolePolicyRepo = new RolePolicyRepository();
  const userRepo = new UserRepository();
  const clientRepo = new ClientRepository();
  const professionalRepo = new ProfessionalRepository();
  const serviceRepo = new ServiceRepository();
  const appointmentRepo = new AppointmentRepository();
  const notificationRepo = new NotificationRepository();

  const authorizationPolicy = new AuthorizationPolicy(rolePolicyRepo);

  const notificationService = new NotificationService({
    notificationRepo,
    userRepo,
    authorizationPolicy,
  });

  const authService = new AuthService({
    organizationRepo,
    userRepo,
    authorizationPolicy,
    notificationRepo,
  });
  const authMiddleware = createAuthMiddleware(authService);

  const clientService = new ClientService({
    clientRepo,
    appointmentRepo,
    authorizationPolicy,
  });

  const professionalService = new ProfessionalService({
    organizationRepo,
    professionalRepo,
    appointmentRepo,
    authorizationPolicy,
    scheduleMutex,
  });

  const serviceCatalogService = new ServiceCatalogService({
    serviceRepo,
    authorizationPolicy,
  });

  const appointmentService = new AppointmentService({
    organizationRepo,
    clientRepo,
    professionalRepo,
    serviceRepo,
    appointmentRepo,
    authorizationPolicy,
    notificationService,
    scheduleMutex,
  });

  const availabilityService = new AvailabilityService({
    organizationRepo,
    professionalRepo,
    serviceRepo,
    appointmentRepo,
    appointmentService,
    authorizationPolicy,
  });

  const dashboardService = new DashboardService({
    organizationRepo,
    appointmentRepo,
    serviceRepo,
    clientRepo,
    authorizationPolicy,
  });

  const userRoleService = new UserRoleService({
    userRepo,
    rolePolicyRepo,
    clientRepo,
    professionalRepo,
    authorizationPolicy,
  });

  return {
    repositories: {
      organizationRepo,
      rolePolicyRepo,
      userRepo,
      clientRepo,
      professionalRepo,
      serviceRepo,
      appointmentRepo,
      notificationRepo,
    },
    authorizationPolicy,
    authMiddleware,
    services: {
      authService,
      clientService,
      professionalService,
      serviceCatalogService,
      availabilityService,
      appointmentService,
      dashboardService,
      userRoleService,
      notificationService,
    },
    controllers: {
      authController: new AuthController(authService),
      clientController: new ClientController(clientService),
      professionalController: new ProfessionalController(professionalService),
      serviceController: new ServiceController(serviceCatalogService),
      availabilityController: new AvailabilityController(availabilityService),
      appointmentController: new AppointmentController(appointmentService),
      dashboardController: new DashboardController(dashboardService),
      userRoleController: new UserRoleController(userRoleService),
      notificationController: new NotificationController(notificationService),
    },
  };
}
