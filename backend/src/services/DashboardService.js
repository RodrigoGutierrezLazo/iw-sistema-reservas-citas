import { dayjs, toTenantTime } from '../utils/date.js';
import { validateYmdDateString } from '../validators/domainValidators.js';

export class DashboardService {
  constructor({
    organizationRepo,
    appointmentRepo,
    serviceRepo,
    clientRepo,
    authorizationPolicy,
  }) {
    this.organizationRepo = organizationRepo;
    this.appointmentRepo = appointmentRepo;
    this.serviceRepo = serviceRepo;
    this.clientRepo = clientRepo;
    this.authorizationPolicy = authorizationPolicy;
  }

  async getSummary(actor, { from, to } = {}) {
    await this.authorizationPolicy.authorize(actor, 'dashboard:read');

    const org = await this.organizationRepo.findByUuid(actor.tenantId);
    const tz = org?.timezone || 'America/Lima';

    const defaultFrom = toTenantTime(new Date(), tz).subtract(29, 'day').format('YYYY-MM-DD');
    const defaultTo = toTenantTime(new Date(), tz).add(30, 'day').format('YYYY-MM-DD');

    const fromYmd = from ? validateYmdDateString(from, 'from') : defaultFrom;
    const toYmd = to ? validateYmdDateString(to, 'to') : defaultTo;

    const rangeStart = dayjs.tz(fromYmd, 'YYYY-MM-DD', tz).startOf('day').toDate();
    const rangeEnd = dayjs.tz(toYmd, 'YYYY-MM-DD', tz).endOf('day').toDate();

    const dateMatch = { startAt: { $gte: rangeStart, $lte: rangeEnd } };

    const [
      statusBuckets,
      topServicesAgg,
      topClientsAgg,
      allAppointmentsInRange,
      servicesList,
      clientsList,
    ] = await Promise.all([
      this.appointmentRepo.aggregate(actor.tenantId, [
        { $match: dateMatch },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            revenue: { $sum: '$agreedPrice' },
          },
        },
      ]),
      this.appointmentRepo.aggregate(actor.tenantId, [
        { $match: { ...dateMatch, status: { $ne: 'cancelada' } } },
        {
          $group: {
            _id: '$serviceUuid',
            count: { $sum: 1 },
            revenue: { $sum: '$agreedPrice' },
          },
        },
        { $sort: { count: -1 } },
      ]),
      this.appointmentRepo.aggregate(actor.tenantId, [
        { $match: { ...dateMatch, status: 'completada' } },
        {
          $group: {
            _id: '$clientUuid',
            completedCount: { $sum: 1 },
            totalSpent: { $sum: '$agreedPrice' },
          },
        },
        { $sort: { completedCount: -1 } },
      ]),
      this.appointmentRepo.findMany(actor.tenantId, dateMatch, {
        select: '-_id startAt status agreedPrice',
        sort: { startAt: 1 },
      }),
      this.serviceRepo.findMany(actor.tenantId, {}, { select: '-_id uuid name category' }),
      this.clientRepo.findMany(actor.tenantId, {}, { select: '-_id uuid name email phone' }),
    ]);

    const statusCounts = {
      programada: 0,
      confirmada: 0,
      completada: 0,
      cancelada: 0,
      no_asistio: 0,
    };
    let realizedRevenue = 0;
    let projectedRevenue = 0;

    for (const bucket of statusBuckets) {
      if (bucket._id in statusCounts) {
        statusCounts[bucket._id] = bucket.count;
      }
      if (bucket._id === 'completada') {
        realizedRevenue += Number(bucket.revenue || 0);
      }
      if (bucket._id !== 'cancelada' && bucket._id !== 'no_asistio') {
        projectedRevenue += Number(bucket.revenue || 0);
      }
    }

    const totalAppointments = Object.values(statusCounts).reduce((acc, n) => acc + n, 0);
    const attendedDenominator = statusCounts.completada + statusCounts.no_asistio;
    const attendanceRate =
      attendedDenominator > 0
        ? Math.round((statusCounts.completada / attendedDenominator) * 1000) / 10
        : 100;

    const servicesByUuid = new Map(servicesList.map((s) => [s.uuid, s]));
    const clientsByUuid = new Map(clientsList.map((c) => [c.uuid, c]));

    const topServices = topServicesAgg
      .map((row) => {
        const svc = servicesByUuid.get(row._id);
        return {
          serviceUuid: row._id,
          name: svc?.name || 'Servicio',
          category: svc?.category || 'General',
          count: row.count,
          revenue: Math.round(Number(row.revenue || 0) * 100) / 100,
        };
      })
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name) || a.serviceUuid.localeCompare(b.serviceUuid))
      .slice(0, 8);

    const frequentClients = topClientsAgg
      .map((row) => {
        const cli = clientsByUuid.get(row._id);
        return {
          clientUuid: row._id,
          name: cli?.name || 'Cliente',
          email: cli?.email || '',
          phone: cli?.phone || '',
          completedCount: row.completedCount,
          totalSpent: Math.round(Number(row.totalSpent || 0) * 100) / 100,
        };
      })
      .sort(
        (a, b) =>
          b.completedCount - a.completedCount ||
          a.name.localeCompare(b.name) ||
          a.clientUuid.localeCompare(b.clientUuid),
      )
      .slice(0, 8);

    const dailyMap = new Map();
    for (const appt of allAppointmentsInRange) {
      const dateKey = toTenantTime(appt.startAt, tz).format('YYYY-MM-DD');
      if (!dailyMap.has(dateKey)) {
        dailyMap.set(dateKey, { date: dateKey, total: 0, completed: 0, scheduled: 0, cancelled: 0 });
      }
      const entry = dailyMap.get(dateKey);
      entry.total += 1;
      if (appt.status === 'completada') entry.completed += 1;
      else if (appt.status === 'cancelada') entry.cancelled += 1;
      else if (appt.status === 'programada' || appt.status === 'confirmada') entry.scheduled += 1;
    }

    return {
      range: { from: fromYmd, to: toYmd, timezone: tz },
      currency: org?.currency || 'PEN',
      kpis: {
        totalAppointments,
        scheduledCount: statusCounts.programada,
        confirmedCount: statusCounts.confirmada,
        completedCount: statusCounts.completada,
        cancelledCount: statusCounts.cancelada,
        noShowCount: statusCounts.no_asistio,
        attendanceRate,
        realizedRevenue: Math.round(realizedRevenue * 100) / 100,
        projectedRevenue: Math.round(projectedRevenue * 100) / 100,
      },
      statusBreakdown: statusCounts,
      topServices,
      frequentClients,
      dailySeries: [...dailyMap.values()],
    };
  }
}
