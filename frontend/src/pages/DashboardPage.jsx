import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { CalendarClock, CheckCircle2, Download, TrendingUp, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { QueryError } from '../components/ui/QueryError.jsx';
import { ResponsiveTable } from '../components/ui/ResponsiveTable.jsx';
import { PageSkeleton } from '../components/ui/Skeleton.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useLatestQuery } from '../hooks/useLatestQuery.js';
import { api } from '../services/api.js';
import { notifySuccess } from '../utils/alerts.js';
import { dayjs, formatCurrency } from '../utils/formatters.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler,
);

export default function DashboardPage() {
  const { organization, refreshMe } = useAuth();
  const { theme } = useTheme();
  const tz = organization?.timezone || 'America/Lima';

  const [from, setFrom] = useState(() => dayjs().tz(tz).subtract(29, 'day').format('YYYY-MM-DD'));
  const [to, setTo] = useState(() => dayjs().tz(tz).add(30, 'day').format('YYYY-MM-DD'));
  const [range, setRange] = useState({ from, to });
  const invalidRange = !from || !to || from > to
    ? 'Selecciona un período válido. Desde debe ser anterior o igual a Hasta.'
    : dayjs.utc(to).diff(dayjs.utc(from), 'day') >= 366 ? 'El período del panel puede abarcar hasta 366 días.' : '';

  useEffect(() => {
    document.title = `Panel Analítico | ${organization?.name || 'AgendaSaaS'}`;
  }, [organization]);

  const loadSummary = useCallback(async (signal) => {
    const params = new URLSearchParams(range);
    const res = await api.get(`/dashboard/summary?${params}`, { signal });
    return res.data;
  }, [range]);
  const { data: summary, loading, error, reload } = useLatestQuery(loadSummary);

  useEffect(() => {
    const refreshSummary = async () => {
      if (await refreshMe()) reload();
    };
    window.addEventListener('focus', refreshSummary);
    return () => window.removeEventListener('focus', refreshSummary);
  }, [refreshMe, reload]);

  const applyPreset = (daysBack, daysForward = 0) => {
    const today = dayjs().tz(tz);
    const next = { from: today.subtract(daysBack, 'day').format('YYYY-MM-DD'), to: today.add(daysForward, 'day').format('YYYY-MM-DD') };
    setFrom(next.from);
    setTo(next.to);
    setRange(next);
  };

  const applyRange = (event) => {
    event.preventDefault();
    if (invalidRange) return;
    if (from === range.from && to === range.to) reload();
    else setRange({ from, to });
  };

  const exportCsv = () => {
    if (!summary) return;
    const rows = [
      ['Organización', organization?.name || ''],
      ['Período', `${summary.range.from} a ${summary.range.to}`],
      [],
      ['Indicador', 'Valor'],
      ['Total citas', summary.kpis.totalAppointments],
      ['Citas programadas', summary.kpis.scheduledCount],
      ['Citas confirmadas', summary.kpis.confirmedCount],
      ['Citas completadas', summary.kpis.completedCount],
      ['Citas canceladas', summary.kpis.cancelledCount],
      ['Inasistencias', summary.kpis.noShowCount],
      ['Tasa de asistencia (%)', summary.kpis.attendanceRate ?? 'No aplica'],
      ['Ingresos completados', summary.kpis.realizedRevenue],
      [],
      ['Servicios más solicitados', 'Reservas', 'Ingresos'],
      ...summary.topServices.map((s) => [s.name, s.count, s.revenue]),
      [],
      ['Clientes frecuentes', 'Atenciones completadas', 'Monto acumulado'],
      ...summary.frequentClients.map((c) => [c.name, c.completedCount, c.totalSpent]),
    ];

    const csv = rows
      .map((line) => line.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reporte-${organization?.slug || 'agenda'}-${summary.range.from}_${summary.range.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notifySuccess('Reporte CSV exportado correctamente');
  };

  const chartInk = theme === 'dark' ? '#cbd5e1' : '#334155';
  const gridColor = theme === 'dark' ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)';

  const topServicesData = useMemo(() => {
    const list = summary?.topServices || [];
    return {
      labels: list.map((s) => s.name),
      datasets: [
        {
          label: 'Reservas no canceladas',
          data: list.map((s) => s.count),
          backgroundColor: theme === 'dark' ? '#38bdf8' : '#0f6a77',
          borderRadius: 6,
          barThickness: 22,
        },
      ],
    };
  }, [summary, theme]);

  const statusData = useMemo(() => {
    const b = summary?.statusBreakdown || {};
    return {
      labels: ['Programadas', 'Confirmadas', 'Completadas', 'Canceladas', 'No asistió'],
      datasets: [
        {
          data: [
            b.programada || 0,
            b.confirmada || 0,
            b.completada || 0,
            b.cancelada || 0,
            b.no_asistio || 0,
          ],
          backgroundColor: ['#d97706', '#0d9488', '#3b5ccc', '#dc2626', '#7e4a87'],
          borderWidth: 1,
          borderColor: theme === 'dark' ? '#1e293b' : '#ffffff',
        },
      ],
    };
  }, [summary, theme]);

  const dailySeriesData = useMemo(() => {
    const series = summary?.dailySeries || [];
    return {
      labels: series.map((d) => dayjs(d.date).format('DD MMM')),
      datasets: [
        {
          label: 'Total citas',
          data: series.map((d) => d.total),
          borderColor: theme === 'dark' ? '#38bdf8' : '#0f6a77',
          backgroundColor: theme === 'dark' ? 'rgba(56, 189, 248, 0.18)' : 'rgba(15, 106, 119, 0.12)',
          fill: true,
          tension: 0.25,
        },
        {
          label: 'Completadas',
          data: series.map((d) => d.completed),
          borderColor: '#0d9488',
          backgroundColor: 'transparent',
          tension: 0.25,
        },
      ],
    };
  }, [summary, theme]);

  const currency = summary?.currency || organization?.currency || 'PEN';
  const kpis = summary?.kpis || {};

  return (
    <div style={{ display: 'grid', gap: 'var(--space-lg)' }}>
      <header className="page-header">
        <div className="page-header-copy">
          <span className="page-eyebrow">Analítica operativa · {organization?.name}</span>
          <h1>Panel de Control</h1>
          <p className="page-subtitle">
            Indicadores de tu organización del {range.from} al {range.to} ({tz}).
          </p>
        </div>

        <div className="page-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyPreset(0, 0)}>
            Hoy
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyPreset(6, 7)}>
            14 días
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyPreset(29, 30)}>
            60 días
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={exportCsv} disabled={!summary}>
            <Download size={15} aria-hidden="true" />
            Exportar CSV
          </button>
        </div>
      </header>

      <form className="surface-panel filter-bar" aria-label="Filtro por rango de fechas" onSubmit={applyRange}>
        <div className="field">
          <label htmlFor="dash-from" className="field-label">
            Desde
          </label>
          <input
            id="dash-from"
            type="date"
            className="field-control"
            value={from}
            aria-invalid={Boolean(invalidRange)}
            aria-describedby={invalidRange ? 'dashboard-range-error' : undefined}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="dash-to" className="field-label">
            Hasta
          </label>
          <input
            id="dash-to"
            type="date"
            className="field-control"
            value={to}
            aria-invalid={Boolean(invalidRange)}
            aria-describedby={invalidRange ? 'dashboard-range-error' : undefined}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-secondary" disabled={Boolean(invalidRange)}>
          Aplicar período
        </button>
      </form>
      {invalidRange ? <p id="dashboard-range-error" className="field-error" role="alert">{invalidRange}</p> : null}
      {error ? <QueryError message={error} onRetry={reload} /> : null}
      {loading ? <div role="status" aria-label="Cargando indicadores"><PageSkeleton /></div> : null}

      {summary ? <div className="dashboard-results">
      <section className="kpi-bento" aria-label="Indicadores clave de rendimiento">
        <article className="kpi-featured">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <span className="kpi-label">Citas programadas (pendientes)</span>
            <CalendarClock size={18} aria-hidden="true" style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
          </div>
          <div className="kpi-value">{kpis.scheduledCount ?? 0}</div>
          <span className="kpi-meta">
            Confirmadas: <strong>{kpis.confirmedCount ?? 0}</strong> · Total período:{' '}
            <strong>{kpis.totalAppointments ?? 0}</strong>
          </span>
        </article>

        <article className="kpi-tile">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <span className="kpi-label">Atenciones completadas</span>
            <CheckCircle2 size={18} aria-hidden="true" style={{ color: 'var(--success-ink)', flexShrink: 0 }} />
          </div>
          <div className="kpi-value">{kpis.completedCount ?? 0}</div>
          <span className="kpi-meta">
            Asistencia efectiva:{' '}
            <strong className="tabular">{kpis.attendanceRate == null ? 'Sin atenciones evaluables' : `${kpis.attendanceRate}%`}</strong>
          </span>
        </article>

        <article className="kpi-tile">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <span className="kpi-label">Ingresos realizados</span>
            <TrendingUp size={18} aria-hidden="true" style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
          </div>
          <div className="kpi-value">{formatCurrency(kpis.realizedRevenue, currency)}</div>
          <span className="kpi-meta">
            Proyectado activo: <strong className="tabular">{formatCurrency(kpis.projectedRevenue, currency)}</strong>
          </span>
        </article>

        <article className="kpi-tile">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <span className="kpi-label">Canceladas / No asistió</span>
            <Users size={18} aria-hidden="true" style={{ color: 'var(--danger-ink)', flexShrink: 0 }} />
          </div>
          <div className="kpi-value">
            {(kpis.cancelledCount ?? 0) + (kpis.noShowCount ?? 0)}
          </div>
          <span className="kpi-meta">
            Canceladas: {kpis.cancelledCount ?? 0} · Inasistencias: {kpis.noShowCount ?? 0}
          </span>
        </article>
      </section>

      <section className="charts-layout" aria-label="Gráficos dinámicos de demanda y estado">
        <figure className="surface-panel chart-card" style={{ margin: 0 }}>
          <figcaption>
            <h2 style={{ fontSize: 'var(--text-lg)' }}>Servicios más solicitados</h2>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
              Citas no canceladas agrupadas por prestación (regla S-07)
            </p>
          </figcaption>
          <div className="chart-canvas-box">
            {summary?.topServices?.length ? (
              <Bar
                data={topServicesData}
                options={{
                  indexAxis: 'y',
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { display: false } },
                  scales: {
                    x: { ticks: { color: chartInk, stepSize: 1 }, grid: { color: gridColor } },
                    y: { ticks: { color: chartInk }, grid: { display: false } },
                  },
                }}
              />
            ) : (
              <p style={{ color: 'var(--ink-muted)', fontSize: 'var(--text-sm)' }}>Sin datos en este rango.</p>
            )}
          </div>
        </figure>

        <figure className="surface-panel chart-card" style={{ margin: 0 }}>
          <figcaption>
            <h2 style={{ fontSize: 'var(--text-lg)' }}>Distribución por estado</h2>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
              Proporción de los 5 estados del ciclo de vida de citas
            </p>
          </figcaption>
          <div className="chart-canvas-box">
            {kpis.totalAppointments > 0 ? (
              <Doughnut
                data={statusData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  cutout: '62%',
                  plugins: {
                    legend: {
                      position: 'bottom',
                      labels: { color: chartInk, boxWidth: 12, padding: 14 },
                    },
                  },
                }}
              />
            ) : (
              <p style={{ color: 'var(--ink-muted)', fontSize: 'var(--text-sm)' }}>Sin citas en este período.</p>
            )}
          </div>
        </figure>
      </section>

      <section className="charts-layout" aria-label="Evolución temporal y clientes frecuentes">
        <figure className="surface-panel chart-card" style={{ margin: 0 }}>
          <figcaption>
            <h2 style={{ fontSize: 'var(--text-lg)' }}>Evolución diaria de citas</h2>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
              Comparativa de reservas registradas frente a atenciones completadas
            </p>
          </figcaption>
          <div className="chart-canvas-box">
            {summary?.dailySeries?.length ? (
              <Line
                data={dailySeriesData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { labels: { color: chartInk } } },
                  scales: {
                    x: { ticks: { color: chartInk }, grid: { color: gridColor } },
                    y: { ticks: { color: chartInk, stepSize: 1 }, grid: { color: gridColor }, beginAtZero: true },
                  },
                }}
              />
            ) : (
              <p style={{ color: 'var(--ink-muted)', fontSize: 'var(--text-sm)' }}>Sin actividad diaria registrada.</p>
            )}
          </div>
        </figure>

        <ResponsiveTable
          caption="Clientes frecuentes (por atenciones completadas)"
          rowKey={(r) => r.clientUuid}
          rows={summary?.frequentClients || []}
          empty={
            <EmptyState
              icon={Users}
              title="Sin clientes frecuentes aún"
              description="Cuando se completen atenciones dentro del rango seleccionado, aparecerán aquí ordenadas."
            />
          }
          columns={[
            { key: 'name', label: 'Cliente' },
            {
              key: 'completedCount',
              label: 'Completadas',
              render: (r) => <strong className="tabular">{r.completedCount}</strong>,
            },
            {
              key: 'totalSpent',
              label: 'Acumulado',
              render: (r) => <span className="tabular">{formatCurrency(r.totalSpent, currency)}</span>,
            },
          ]}
        />
      </section>
      </div> : null}
    </div>
  );
}
