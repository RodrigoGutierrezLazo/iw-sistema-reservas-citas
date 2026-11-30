export function toOrganizationDto(doc) {
  if (!doc) return null;
  return {
    uuid: doc.uuid,
    slug: doc.slug,
    name: doc.name,
    industry: doc.industry,
    timezone: doc.timezone,
    currency: doc.currency,
    active: Boolean(doc.active),
  };
}

export function toUserDto(doc) {
  if (!doc) return null;
  return {
    uuid: doc.uuid,
    tenantId: doc.tenantId,
    name: doc.name,
    email: doc.email,
    phone: doc.phone || '',
    role: doc.role,
    professionalUuid: doc.professionalUuid || null,
    clientUuid: doc.clientUuid || null,
    active: Boolean(doc.active),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
  };
}

export function toClientContactDto(doc) {
  return {
    uuid: doc.uuid,
    name: doc.name,
    email: doc.email || '',
    phone: doc.phone || '',
  };
}

export function toClientDto(doc) {
  if (!doc) return null;
  return {
    ...toClientContactDto(doc),
    tenantId: doc.tenantId,
    notes: doc.notes || '',
    active: Boolean(doc.active),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
  };
}

export function toProfessionalDto(doc) {
  if (!doc) return null;
  return {
    ...toProfessionalCatalogDto(doc),
    tenantId: doc.tenantId,
    email: doc.email || '',
    phone: doc.phone || '',
    schedules: (doc.schedules || []).map((item) => ({
      dayOfWeek: item.dayOfWeek,
      startTime: item.startTime,
      endTime: item.endTime,
      enabled: Boolean(item.enabled),
    })),
    absences: (doc.absences || []).map((abs) => ({
      uuid: abs.uuid,
      startAt: new Date(abs.startAt).toISOString(),
      endAt: new Date(abs.endAt).toISOString(),
      reason: abs.reason || '',
    })),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
  };
}

export function toProfessionalCatalogDto(doc) {
  return {
    uuid: doc.uuid,
    name: doc.name,
    specialty: doc.specialty || '',
    active: Boolean(doc.active),
  };
}

export function toServiceDto(doc) {
  if (!doc) return null;
  return {
    uuid: doc.uuid,
    tenantId: doc.tenantId,
    name: doc.name,
    description: doc.description || '',
    category: doc.category || 'General',
    durationMinutes: Number(doc.durationMinutes),
    price: Number(doc.price),
    active: Boolean(doc.active),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
  };
}

export function toAppointmentDto(doc, lookups = {}) {
  if (!doc) return null;
  const client = lookups.clientsByUuid?.get(doc.clientUuid) || null;
  const professional = lookups.professionalsByUuid?.get(doc.professionalUuid) || null;
  const service = lookups.servicesByUuid?.get(doc.serviceUuid) || null;

  return {
    uuid: doc.uuid,
    tenantId: doc.tenantId,
    clientUuid: doc.clientUuid,
    professionalUuid: doc.professionalUuid,
    serviceUuid: doc.serviceUuid,
    client: client ? toClientContactDto(client) : undefined,
    professional: professional
      ? { uuid: professional.uuid, name: professional.name, specialty: professional.specialty || '' }
      : undefined,
    service: service
      ? { uuid: service.uuid, name: service.name, category: service.category || 'General' }
      : undefined,
    startAt: new Date(doc.startAt).toISOString(),
    endAt: new Date(doc.endAt).toISOString(),
    agreedDurationMinutes: Number(doc.agreedDurationMinutes),
    agreedPrice: Number(doc.agreedPrice),
    currency: doc.currency || 'PEN',
    status: doc.status,
    notes: doc.notes || '',
    cancelReason: doc.cancelReason || '',
    createdByUuid: doc.createdByUuid,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
  };
}

export function toNotificationDto(doc) {
  if (!doc) return null;
  return {
    uuid: doc.uuid,
    tenantId: doc.tenantId,
    recipientUserUuid: doc.recipientUserUuid,
    appointmentUuid: doc.appointmentUuid || null,
    eventType: doc.eventType,
    title: doc.title,
    message: doc.message,
    read: Boolean(doc.read),
    readAt: doc.readAt ? new Date(doc.readAt).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
  };
}

export function toRolePolicyDto(doc) {
  if (!doc) return null;
  return {
    uuid: doc.uuid,
    tenantId: doc.tenantId,
    role: doc.role,
    permissions: [...(doc.permissions || [])],
  };
}
