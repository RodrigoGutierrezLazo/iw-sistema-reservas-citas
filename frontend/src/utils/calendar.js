import { createPlugin } from '@fullcalendar/core';
import { dayjs } from './formatters.js';
import { api } from '../services/api.js';

class CalendarTimeZone {
  constructor(timeZone) {
    this.timeZone = timeZone;
  }

  timestampToArray(timestamp) {
    const date = dayjs(timestamp).tz(this.timeZone);
    return [date.year(), date.month(), date.date(), date.hour(), date.minute(), date.second(), date.millisecond()];
  }

  offsetForArray(parts) {
    const localIso = new Date(Date.UTC(...parts)).toISOString().slice(0, -1);
    return dayjs.tz(localIso, this.timeZone).utcOffset();
  }
}

export const calendarTimeZonePlugin = createPlugin({
  name: 'organizacion-timezone',
  namedTimeZonedImpl: CalendarTimeZone,
});

export function calendarDateRange({ startStr, endStr }) {
  return {
    from: startStr.slice(0, 10),
    to: dayjs.utc(endStr.slice(0, 10)).subtract(1, 'day').format('YYYY-MM-DD'),
  };
}

export async function loadCalendarAppointments({ from, to, professionalUuid, status }, signal) {
  const params = new URLSearchParams({ from, to, limit: '200' });
  if (professionalUuid) params.set('professionalUuid', professionalUuid);
  if (status) params.set('status', status);
  const appointments = new Map();
  let page = 1;
  let totalPages;
  do {
    signal?.throwIfAborted();
    params.set('page', String(page));
    const result = await api.get(`/appointments?${params}`, { signal });
    for (const appointment of result.data) appointments.set(appointment.uuid, appointment);
    totalPages = result.pagination.totalPages;
    page += 1;
  } while (page <= totalPages);
  return [...appointments.values()];
}
