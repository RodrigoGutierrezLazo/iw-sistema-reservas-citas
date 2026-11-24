# Propuesta de Cambio: MVP SaaS Sistema Web de Reservas de Citas

- **ID:** `2026-11-24-mvp-reservas-saas`
- **Estado:** Archivado (Implementado y verificado)
- **Trazabilidad:** `HU-001`..`HU-059`, `RF-01`..`RF-14`, `RNF-01`..`RNF-09`, `RC-01`..`RC-03`, `RP-01`.

## Motivación
Construir la primera versión integral y productiva del **Sistema Web de Reservas de Citas** bajo arquitectura MERN en capas (`Controller–Service–Repository`), cumpliendo al 100% los cinco criterios de evaluación final de Ingeniería Web: flujo CRUD completo y validado, trazabilidad SDD y prevención de solapamientos, seguridad JWT/RBAC y aislamiento multiinquilino (`tenantId`), analítica KPI + agenda interactiva, y calidad de código con UUID públicos, Day.js y diseño UI/UX accesible y responsivo.

## Alcance
- Backend Express + Mongoose preparado para MongoDB Atlas (y persistencia local WiredTiger automática en desarrollo si `MONGODB_URI` está vacío).
- 8 entidades con `uuid` público y `tenantId` aislado en repositorio.
- Frontend React + Vite con tokens OKLCH, primitivas modernas (`<dialog>`, `:user-invalid`, tablas `@container`), FullCalendar y Chart.js.
- Seed de 2 organizaciones con 4 perfiles RBAC cada una y suite de pruebas automatizadas.
