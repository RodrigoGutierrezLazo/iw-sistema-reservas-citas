# Spec: Panel Analítico (KPIs y Gráficos Dinámicos)

Trazabilidad: `HU-038`, `HU-039`, `HU-040`, `RF-11`, `S-07`.

## Requisitos
- Cálculos estrictamente aislados al `tenantId` del administrador y acotados por rango de fechas `[from, to]`.
- Indicadores (`S-07`):
  - Total de citas programadas (estado `programada`), confirmadas, completadas y canceladas.
  - Ingresos realizados (suma de `agreedPrice` en citas `completada`) e ingresos proyectados (citas activas no canceladas).
  - Ranking de servicios más solicitados (citas no canceladas agrupadas por servicio, orden descendente + desempate por nombre/uuid).
  - Ranking de clientes frecuentes (citas `completada` agrupadas por cliente).
  - Serie temporal diaria para `Chart.js`, con cero en los días sin citas. Los extremos son días locales inclusivos. El panel admite hasta 366 días.
  - La tasa de asistencia divide las citas completadas entre completadas más inasistencias. Se devuelve `null` si el denominador es cero.
- Ejecución concurrente en servidor mediante `Promise.all`.

## Escenarios Clave
- **Dado que** existen citas en dos organizaciones distintas **Cuando** el administrador de la organización A consulta `/api/v1/dashboard/summary` **Entonces** todos los KPIs y gráficos reflejan exclusivamente citas de la organización A.
