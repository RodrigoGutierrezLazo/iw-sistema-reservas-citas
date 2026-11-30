import assert from 'node:assert/strict';
import test from 'node:test';
import { calendarDateRange, calendarTimeZonePlugin, loadCalendarAppointments } from './calendar.js';

test('convierte el fin exclusivo de FullCalendar y presenta instantes en la zona del tenant', () => {
  assert.deepEqual(calendarDateRange({
    startStr: '2026-11-30T00:00:00-05:00',
    endStr: '2026-12-01T00:00:00-05:00',
  }), { from: '2026-11-30', to: '2026-11-30' });
  const TimeZone = calendarTimeZonePlugin.namedTimeZonedImpl;
  const lima = new TimeZone('America/Lima');
  const newYork = new TimeZone('America/New_York');
  assert.deepEqual(lima.timestampToArray(Date.parse('2026-12-01T01:15:00Z')), [2026, 10, 30, 20, 15, 0, 0]);
  assert.equal(newYork.offsetForArray([2026, 0, 1, 12, 0, 0, 0]), -300);
  assert.equal(newYork.offsetForArray([2026, 6, 1, 12, 0, 0, 0]), -240);
});

test('carga todas las páginas del rango y respeta la cancelación de una consulta anterior', async (t) => {
  const dates = { from: '2026-11-23', to: '2026-11-29', professionalUuid: 'profesional', status: 'programada' };
  const controller = new AbortController();
  const requests = [];
  const firstPage = Array.from({ length: 200 }, (_, index) => ({ uuid: String(index) }));
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    const { searchParams } = new URL(url, 'http://localhost');
    for (const [name, value] of Object.entries(dates)) assert.equal(searchParams.get(name), value);
    const page = searchParams.get('page');
    requests.push(page);
    if (signal) controller.abort();
    const data = page === '1' ? firstPage : [{ uuid: '199' }, { uuid: '200' }];
    return Response.json({ data, pagination: { totalPages: 2 } });
  });

  const appointments = await loadCalendarAppointments(dates);
  assert.deepEqual(requests, ['1', '2']);
  assert.equal(appointments.length, 201);
  await assert.rejects(loadCalendarAppointments(dates, controller.signal), { name: 'AbortError' });
  assert.deepEqual(requests, ['1', '2', '1']);
});
