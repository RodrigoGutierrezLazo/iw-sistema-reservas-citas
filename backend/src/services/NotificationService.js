import { toNotificationDto } from '../dtos/mappers.js';
import { AppError } from '../utils/AppError.js';
import { toTenantTime } from '../utils/date.js';
import { assertUuid } from '../validators/domainValidators.js';

export class NotificationService {
  constructor({ notificationRepo, userRepo, authorizationPolicy }) {
    this.notificationRepo = notificationRepo;
    this.userRepo = userRepo;
    this.authorizationPolicy = authorizationPolicy;
  }

  async notifyAppointmentEvent(tenantId, appointmentDto, eventType, timezone = 'America/Lima') {
    const [clientUsers, profUsers] = await Promise.all([
      this.userRepo.findUsersLinkedToClient(tenantId, appointmentDto.clientUuid),
      this.userRepo.findUsersLinkedToProfessional(tenantId, appointmentDto.professionalUuid),
    ]);

    const recipients = new Set([
      ...clientUsers.map((u) => u.uuid),
      ...profUsers.map((u) => u.uuid),
    ]);

    if (!recipients.size) return;

    const formattedWhen = toTenantTime(appointmentDto.startAt, timezone).format('DD/MM/YYYY HH:mm');
    const serviceName = appointmentDto.service?.name || 'Servicio';
    const profName = appointmentDto.professional?.name || 'Profesional';
    const clientName = appointmentDto.client?.name || 'Cliente';

    const copyMap = {
      created: {
        title: 'Nueva cita programada',
        message: `${serviceName} con ${profName} para ${clientName} el ${formattedWhen}.`,
      },
      confirmed: {
        title: 'Cita confirmada',
        message: `La cita de ${serviceName} (${formattedWhen}) con ${profName} ha sido confirmada.`,
      },
      rescheduled: {
        title: 'Cita reprogramada',
        message: `Nuevo horario para ${serviceName} con ${profName}: ${formattedWhen}.`,
      },
      cancelled: {
        title: 'Cita cancelada',
        message: `Se canceló la cita de ${serviceName} (${formattedWhen}) con ${profName}.`,
      },
      completed: {
        title: 'Atención completada',
        message: `Se completó la atención de ${serviceName} (${formattedWhen}).`,
      },
      no_show: {
        title: 'Inasistencia registrada',
        message: `La cita de ${serviceName} (${formattedWhen}) fue marcada como no asistió.`,
      },
    };

    const copy = copyMap[eventType] || {
      title: 'Actualización de cita',
      message: `La cita de ${serviceName} (${formattedWhen}) fue actualizada.`,
    };

    const results = await Promise.allSettled(
      [...recipients].map((recipientUserUuid) =>
        this.notificationRepo.create(tenantId, {
          recipientUserUuid,
          appointmentUuid: appointmentDto.uuid,
          eventType,
          title: copy.title,
          message: copy.message,
          read: false,
        }),
      ),
    );
    if (results.some((result) => result.status === 'rejected')) {
      throw new Error('Uno o más avisos de la cita no pudieron guardarse');
    }
  }

  async listMine(actor) {
    await this.authorizationPolicy.authorize(actor, 'notifications:read:own');
    const [items, unreadCount] = await Promise.all([
      this.notificationRepo.findForUser(actor.tenantId, actor.userUuid),
      this.notificationRepo.countUnreadForUser(actor.tenantId, actor.userUuid),
    ]);

    return {
      items: items.map(toNotificationDto),
      unreadCount,
    };
  }

  async markRead(actor, uuid) {
    await this.authorizationPolicy.authorize(actor, 'notifications:read:own');
    const cleanUuid = assertUuid(uuid, 'notificationUuid');
    const updated = await this.notificationRepo.markReadForUser(actor.tenantId, cleanUuid, actor.userUuid);
    if (!updated) {
      throw AppError.notFound('Notificación no encontrada');
    }
    return toNotificationDto(updated);
  }

  async markAllRead(actor) {
    await this.authorizationPolicy.authorize(actor, 'notifications:read:own');
    const modifiedCount = await this.notificationRepo.markAllReadForUser(actor.tenantId, actor.userUuid);
    return { updated: modifiedCount };
  }
}
