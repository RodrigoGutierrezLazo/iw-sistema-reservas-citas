import validator from 'validator';
import { AppError } from '../utils/AppError.js';
import { dayjs } from '../utils/date.js';

export function cleanString(val) {
  return typeof val === 'string' ? val.trim() : '';
}

export function validateDateRange({ from, to }) {
  const start = from == null || from === '' ? null : validateYmdDateString(from, 'from');
  const end = to == null || to === '' ? null : validateYmdDateString(to, 'to');
  if (start && end && start > end) {
    throw AppError.unprocessable('La fecha Desde debe ser anterior o igual a la fecha Hasta', { field: 'to' });
  }
  return { from: start, to: end };
}

export function assertUuid(val, fieldName = 'uuid') {
  const str = cleanString(val);
  if (!validator.isUUID(str, 4)) {
    throw AppError.unprocessable(`El campo ${fieldName} debe ser un UUID v4 válido`, { field: fieldName });
  }
  return str;
}

export function assertEmailOptional(val, fieldName = 'email') {
  const str = cleanString(val).toLowerCase();
  if (!str) return '';
  if (!validator.isEmail(str)) {
    throw AppError.unprocessable(`El correo electrónico en ${fieldName} no tiene un formato válido`, {
      field: fieldName,
    });
  }
  return str;
}

export function assertPhoneOptional(val, fieldName = 'phone') {
  const str = cleanString(val);
  if (!str) return '';
  const compact = str.replace(/[\s\-()+]/g, '');
  if (!validator.isNumeric(compact) || compact.length < 6 || compact.length > 15) {
    throw AppError.unprocessable(`El teléfono en ${fieldName} debe tener entre 6 y 15 dígitos válidos`, {
      field: fieldName,
    });
  }
  return str;
}

export function assertNonEmptyName(val, fieldName = 'name', max = 120) {
  const str = cleanString(val);
  if (!validator.isLength(str, { min: 2, max })) {
    throw AppError.unprocessable(`El campo ${fieldName} debe tener entre 2 y ${max} caracteres`, {
      field: fieldName,
    });
  }
  return str;
}

export function validatePersonContact({ name, email, phone }) {
  const cleanName = assertNonEmptyName(name, 'name');
  const cleanEmail = assertEmailOptional(email, 'email');
  const cleanPhone = assertPhoneOptional(phone, 'phone');
  if (!cleanEmail && !cleanPhone) {
    throw AppError.unprocessable('Debes proporcionar al menos un correo electrónico o un teléfono válido', {
      field: 'contact',
    });
  }
  return { name: cleanName, email: cleanEmail, phone: cleanPhone };
}

export function validateServicePayload(payload, { partial = false } = {}) {
  const out = {};
  if (!partial || payload.name !== undefined) {
    out.name = assertNonEmptyName(payload.name, 'name', 120);
  }
  if (payload.description !== undefined) {
    const desc = cleanString(payload.description);
    if (!validator.isLength(desc, { min: 0, max: 500 })) {
      throw AppError.unprocessable('La descripción no puede superar 500 caracteres', { field: 'description' });
    }
    out.description = desc;
  }
  if (payload.category !== undefined) {
    out.category = assertNonEmptyName(payload.category || 'General', 'category', 80);
  }
  if (!partial || payload.durationMinutes !== undefined) {
    const num = Number(payload.durationMinutes);
    if (!Number.isInteger(num) || num < 5 || num > 480) {
      throw AppError.unprocessable('La duración debe ser un número entero entre 5 y 480 minutos', {
        field: 'durationMinutes',
      });
    }
    out.durationMinutes = num;
  }
  if (!partial || payload.price !== undefined) {
    const price = Number(payload.price);
    if (!Number.isFinite(price) || price < 0 || price > 100000) {
      throw AppError.unprocessable('El costo debe ser un número mayor o igual a 0', { field: 'price' });
    }
    out.price = Math.round(price * 100) / 100;
  }
  if (payload.active !== undefined) {
    out.active = Boolean(payload.active);
  }
  return out;
}

export function validateScheduleList(schedules) {
  if (!Array.isArray(schedules) || schedules.length === 0) {
    throw AppError.unprocessable('Debes enviar la lista de jornadas semanales');
  }
  const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
  const validated = schedules.map((item) => {
    if (!item || typeof item !== 'object') {
      throw AppError.unprocessable('Cada tramo de jornada debe indicar un día y sus horas');
    }
    const dayOfWeek = Number(item.dayOfWeek);
    if (!Number.isInteger(dayOfWeek) || dayOfWeek < 1 || dayOfWeek > 7) {
      throw AppError.unprocessable('El día de la semana debe estar entre 1 (lunes) y 7 (domingo)');
    }
    const startTime = cleanString(item.startTime);
    const endTime = cleanString(item.endTime);
    if (!timeRegex.test(startTime) || !timeRegex.test(endTime)) {
      throw AppError.unprocessable('Las horas de jornada deben usar formato HH:mm (24h)');
    }
    if (item.enabled !== false && startTime >= endTime) {
      throw AppError.unprocessable(`La hora de inicio (${startTime}) debe ser menor que la de fin (${endTime})`);
    }
    return {
      dayOfWeek,
      startTime,
      endTime,
      enabled: item.enabled !== false,
    };
  });

  const enabled = validated.filter((schedule) => schedule.enabled)
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
  for (let index = 1; index < enabled.length; index += 1) {
    const previous = enabled[index - 1];
    const current = enabled[index];
    if (previous.dayOfWeek === current.dayOfWeek && current.startTime < previous.endTime) {
      throw AppError.unprocessable(`Los tramos del día ${current.dayOfWeek} se solapan`);
    }
  }
  return validated;
}

export function validateIsoDateString(val, fieldName = 'date') {
  const str = cleanString(val);
  const parsed = dayjs(str);
  if (!str || !parsed.isValid()) {
    throw AppError.unprocessable(`La fecha u hora en ${fieldName} no es válida`, { field: fieldName });
  }
  return parsed.toDate();
}

export function validateYmdDateString(val, fieldName = 'date') {
  const str = cleanString(val);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str) || !dayjs(str, 'YYYY-MM-DD', true).isValid()) {
    throw AppError.unprocessable(`El campo ${fieldName} debe tener formato YYYY-MM-DD`, { field: fieldName });
  }
  return str;
}
