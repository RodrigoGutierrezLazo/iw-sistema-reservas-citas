import { dayjs, getIsoWeekday, intervalsOverlap, parseTenantDateTime, toTenantTime } from './date.js';

export function professionalScheduleKey(tenantId, professionalUuid) {
  return `${tenantId}:${professionalUuid}`;
}

export function workingIntervalsForDate(schedules, date, timezone) {
  const dayOfWeek = getIsoWeekday(dayjs.tz(date, 'YYYY-MM-DD', timezone));
  const intervals = (schedules || [])
    .filter((schedule) => schedule.enabled && schedule.dayOfWeek === dayOfWeek)
    .map((schedule) => ({
      startAt: parseTenantDateTime(date, schedule.startTime, timezone).toDate(),
      endAt: parseTenantDateTime(date, schedule.endTime, timezone).toDate(),
    }))
    .sort((a, b) => a.startAt - b.startAt);

  const workingIntervals = [];
  for (const interval of intervals) {
    const previous = workingIntervals.at(-1);
    if (previous && interval.startAt <= previous.endAt) {
      if (interval.endAt > previous.endAt) previous.endAt = interval.endAt;
    } else {
      workingIntervals.push(interval);
    }
  }
  return workingIntervals;
}

export function fitsWorkingHours(schedules, startAt, endAt, timezone) {
  const date = toTenantTime(startAt, timezone).format('YYYY-MM-DD');
  return workingIntervalsForDate(schedules, date, timezone).some(
    (interval) => interval.startAt <= startAt && endAt <= interval.endAt,
  );
}

export function overlapsAnyInterval(startAt, endAt, intervals) {
  return intervals.some((interval) => intervalsOverlap(startAt, endAt, interval.startAt, interval.endAt));
}
