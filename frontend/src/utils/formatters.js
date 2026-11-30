import dayjs from 'dayjs';
import 'dayjs/locale/es.js';
import timezone from 'dayjs/plugin/timezone.js';
import utc from 'dayjs/plugin/utc.js';
import customParseFormat from 'dayjs/plugin/customParseFormat.js';

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);
dayjs.locale('es');

export { dayjs };

export const STATUS_META = {
  programada: { label: 'Programada', className: 'status-programada' },
  confirmada: { label: 'Confirmada', className: 'status-confirmada' },
  completada: { label: 'Completada', className: 'status-completada' },
  cancelada: { label: 'Cancelada', className: 'status-cancelada' },
  no_asistio: { label: 'No asistió', className: 'status-no_asistio' },
};

export const ROLE_LABELS = {
  admin: 'Administrador',
  recepcionista: 'Recepcionista',
  profesional: 'Profesional',
  cliente: 'Cliente',
};

export const WEEKDAY_NAMES = {
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
  7: 'Domingo',
};

export function formatDateTime(iso, tz = 'America/Lima', fmt = 'DD MMM YYYY · HH:mm') {
  if (!iso) return '—';
  return dayjs(iso).tz(tz).format(fmt);
}

export function formatTime(iso, tz = 'America/Lima') {
  if (!iso) return '—';
  return dayjs(iso).tz(tz).format('HH:mm');
}

export function formatDateInput(iso, tz = 'America/Lima') {
  if (!iso) return dayjs().tz(tz).format('YYYY-MM-DD');
  return dayjs(iso).tz(tz).format('YYYY-MM-DD');
}

export function formatCurrency(amount, currency = 'PEN') {
  const num = Number(amount || 0);
  try {
    return new Intl.NumberFormat('es-PE', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
    }).format(num);
  } catch {
    return `${currency} ${num.toFixed(2)}`;
  }
}

export function formatCsvCell(value) {
  const text = String(value ?? '');
  const literal = typeof value === 'string' && /^\s*[=+@-]/.test(text) ? `'${text}` : text;
  return `"${literal.replaceAll('"', '""')}"`;
}

export function shortUuid(uuid) {
  if (!uuid) return '—';
  return uuid.slice(0, 8);
}
