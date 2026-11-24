import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
import isSameOrBefore from 'dayjs/plugin/isSameOrBefore.js';
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter.js';
import customParseFormat from 'dayjs/plugin/customParseFormat.js';

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(isSameOrBefore);
dayjs.extend(isSameOrAfter);
dayjs.extend(customParseFormat);

export { dayjs };

/**
 * Convierte una fecha YYYY-MM-DD y hora HH:mm en la zona horaria del inquilino a Date UTC.
 */
export function parseTenantDateTime(dateStr, timeStr, tz = 'America/Lima') {
  return dayjs.tz(`${dateStr} ${timeStr}`, 'YYYY-MM-DD HH:mm', tz);
}

/**
 * Convierte un ISO string o Date a Day.js en la zona horaria del inquilino.
 */
export function toTenantTime(value, tz = 'America/Lima') {
  return dayjs(value).tz(tz);
}

/**
 * Convierte día ISO de Day.js (0=domingo..6=sábado) al estándar 1=lunes..7=domingo (S-04).
 */
export function getIsoWeekday(dayjsObj) {
  const day = dayjsObj.day();
  return day === 0 ? 7 : day;
}

/**
 * Evalúa solapamiento en intervalos semiabiertos [startA, endA) y [startB, endB).
 * Citas contiguas (endA === startB) NO se solapan.
 */
export function intervalsOverlap(startA, endA, startB, endB) {
  const a0 = new Date(startA).getTime();
  const a1 = new Date(endA).getTime();
  const b0 = new Date(startB).getTime();
  const b1 = new Date(endB).getTime();
  return a0 < b1 && b0 < a1;
}
