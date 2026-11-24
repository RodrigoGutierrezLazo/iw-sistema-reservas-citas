# Guía de Sustentación — Sistema Web de Reservas de Citas (SaaS Multi-Inquilino)

**Asignatura:** Ingeniería Web (IW) — Evaluación Final  
**Grupo:** `G0208` | **Proyecto N.°:** `2`  
**Integrantes:**
- **Rodrigo Gutiérrez Lazo**
- **Luis Antonio Vila Meza**
- **Grecia Kyara Vila Navarro**

---

## 1. Alineamiento con la Rúbrica de Evaluación (Meta: 21/21 puntos)

| Criterio | Peso | Qué demostramos en el proyecto | Evidencia en el repositorio |
| :--- | :---: | :--- | :--- |
| **1. Funcionalidad Completa e Impacto** | 6 | Flujo completo SaaS multi-inquilino end-to-end: autenticación por cookies `HttpOnly`, 2 organizaciones independientes, catálogo de servicios y profesionales con horarios/ausencias, cálculo dinámico de slots en zona horaria del inquilino (`America/Lima`), wizard de reserva en 3 pasos, máquina de estados de cita, panel analítico con Chart.js, calendario FullCalendar y bandeja de notificaciones. Persistencia dual: **MongoDB Atlas** por `MONGODB_URI` o motor local persistente **WiredTiger** en desarrollo (`backend/.local-mongo-data/`). | [db.js](../backend/src/config/db.js), [AppointmentService.js](../backend/src/services/AppointmentService.js), [BookingWizardPage.jsx](../frontend/src/pages/BookingWizardPage.jsx) |
| **2. Aplicación de Principios SOLID y Arquitectura** | 6 | Capas estrictamente separadas (`Route -> Middleware -> Controller -> Service -> Repository -> Model`), DTO mappers que ocultan `_id` y `passwordHash` exponiendo solo `uuid`, contenedor de composición explícito (`buildContainer()`), política RBAC centralizada (`AuthorizationPolicy`) y aislamiento multi-inquilino en `BaseTenantRepository`. | [container.js](../backend/src/container.js), [BaseTenantRepository.js](../backend/src/repositories/BaseTenantRepository.js), [AuthorizationPolicy.js](../backend/src/policies/AuthorizationPolicy.js) |
| **3. Reglas de Negocio y Seguridad** | 4 | Prevención matemática de solapamiento en intervalos semiabiertos `[startA, endA)` y `[startB, endB)` (`a0 < b1 && b0 < a1`), serialización de concurrencia con `KeyedMutex` por profesional/fecha, `Idempotency-Key`, zona horaria con Day.js (`dayjs/plugin/timezone`), RBAC con 4 roles (`admin`, `recepcionista`, `profesional`, `cliente`) y denegación por defecto, `UUID` v4 público, CSP/Helmet, Fetch Metadata CSRF, rate limiting, `sanitizeNoSql` y bcryptjs (factor 12). | [date.js](../backend/src/utils/date.js), [mutex.js](../backend/src/utils/mutex.js), [apiRoutes.js](../backend/src/routes/apiRoutes.js) |
| **4. Calidad Técnica y Librerías** | 3 | Stack limpio y sin código muerto: backend Express + Mongoose + Day.js + Validator + Bcryptjs + Helmet + JSON Web Token; frontend React 18 + Vite 6 + FullCalendar + Chart.js + Lucide + `@tanstack/react-table`; pruebas de integración automatizadas con `node:test` + Supertest cubriendo auth, RBAC, solapamiento, concurrencia, aislamiento cross-tenant y máquina de estados; diseño accesible WCAG con CSS Grid, Container Queries (`@container`), `<dialog>` nativo y paleta OKLCH. | [api.test.js](../backend/src/tests/api.test.js), [tokens.css](../frontend/src/styles/tokens.css), [primitives.css](../frontend/src/styles/primitives.css) |
| **5. Trabajo en Equipo (Git Flow & SDD)** | 2 | Metodología **OpenSpec SDD** (`openspec/specs/` con 7 dominios derivados de las 59 historias de usuario y 236 escenarios Gherkin de la Fase C1, más cambio archivado en `openspec/changes/archive/2026-11-24-mvp-reservas-saas/`), archivo rector `AGENTS.md`, estándar de diseño `.impeccable.md`, documentación de trazabilidad y commits estructurados bajo Conventional Commits. | [AGENTS.md](../AGENTS.md), [.impeccable.md](../.impeccable.md), [openspec/config.yaml](../openspec/config.yaml) |

---

## 2. Arquitectura y Flujo de Peticiones

```text
Cliente (React + Vite)
   │  Cookie HttpOnly (iw_session / __Host-session) + Cabeceras Fetch Metadata
   ▼
Express App (backend/src/app.js)
   ├─ securityHeaders (Helmet + CSP sin unsafe-inline scripts)
   ├─ fetchMetadataCsrf (Sec-Fetch-Site / Origin check)
   ├─ sanitizeNoSql (bloquea operadores $ y keys con punto)
   ├─ apiRoutes.js
   │    ├─ authMiddleware (verifica JWT + tokenVersion contra UserRepository)
   │    ├─ tenantGuard (valida Organization activa e inyecta req.tenant)
   │    └─ createRequirePermission(...) -> AuthorizationPolicy
   ▼
Controllers (HTTP -> parseo DTO / status code, sin lógica de negocio)
   ▼
Services (AppointmentService, AvailabilityService, AuthService, DashboardService, ...)
   ├─ Reglas S-01..S-11, ALLOWED_TRANSITIONS, KeyedMutex, AuthorizationPolicy.assert(...)
   ▼
Repositories (BaseTenantRepository + repositorios especializados)
   ├─ scopedFilter(tenantId, ...) -> INYECTA tenantId OBLIGATORIO en toda consulta
   └─ dto/mappers.js -> elimina _id y passwordHash; expone uuid v4
   ▼
Mongoose Models / MongoDB (Atlas o WiredTiger local)
```

---

## 3. Aplicación Concreta de los 5 Principios SOLID

1. **SRP (Single Responsibility Principle):**
   - Los *controllers* (`backend/src/controllers/*`) solo traducen HTTP (`req.params`, `req.query`, `req.body`, `res.status`).
   - Las utilidades de tiempo y solapamiento viven aisladas en `backend/src/utils/date.js`.
   - El mapeo hacia respuestas públicas seguras vive en `backend/src/dtos/mappers.js`.
   - Cada módulo en `frontend/src/pages/` y `frontend/src/components/` tiene una sola responsabilidad visual/interactiva.
2. **OCP (Open/Closed Principle):**
   - `ALLOWED_TRANSITIONS` en `AppointmentService.js` y `DEFAULT_ROLE_PERMISSIONS` en `AuthorizationPolicy.js` permiten extender permisos o transiciones declarativamente sin reescribir condicionales dispersos.
   - `BaseTenantRepository` encapsula paginación, proyección segura (`-_id`) y scoping por inquilino; cada repositorio hijo hereda ese comportamiento sin duplicarlo.
3. **LSP (Liskov Substitution Principle):**
   - Todos los repositorios de entidades multi-inquilino (`ClientRepository`, `ProfessionalRepository`, `ServiceRepository`, `AppointmentRepository`, `NotificationRepository`, `UserRepository`, `RolePolicyRepository`) extienden `BaseTenantRepository` respetando el contrato de `tenantId` obligatorio y retorno mediante `uuid`.
4. **ISP (Interface Segregation Principle):**
   - La matriz de permisos granular (`appointments:read:all` vs `appointments:read:own`, `appointments:create` vs `appointments:create:own`, `appointments:confirm`, `appointments:complete`, `appointments:no_show`, `appointments:cancel` vs `appointments:cancel:own`) separa exactamente lo que cada rol necesita en UI y API.
5. **DIP (Dependency Inversion Principle):**
   - `backend/src/container.js` (`buildContainer()`) instancia repositorios, políticas, servicios y controladores inyectando dependencias por constructor. Ningún servicio instancia directamente modelos de Mongoose ni depende de `req`/`res`.

---

## 4. Lógica Crítica de Negocio y Seguridad

### A. Prevención de Solapamiento y Concurrencia (`S-01`, `S-02`)
En `backend/src/utils/date.js`:
```js
export function intervalsOverlap(startA, endA, startB, endB) {
  const a0 = new Date(startA).getTime();
  const a1 = new Date(endA).getTime();
  const b0 = new Date(startB).getTime();
  const b1 = new Date(endB).getTime();
  return a0 < b1 && b0 < a1;
}
```
- **Intervalo semiabierto `[start, end)`:** Si una cita termina a las `10:00` (`endA`) y otra comienza a las `10:00` (`startB`), `a0 < b1 && b0 < a1` evalúa `false` -> las citas contiguas están permitidas.
- **Exclusión mutua (`KeyedMutex`):** Ante dos solicitudes simultáneas (`Promise.all`) para el mismo profesional y fecha, `AppointmentService` serializa la sección crítica con `this.mutex.runExclusive(...)`, garantizando que solo la primera reserva se concrete y la segunda responda `409 Conflict`.
- **Idempotencia:** La cabecera opcional `Idempotency-Key` evita duplicar reservas ante reintentos de red.

### B. Multi-Tenancy Estricto (`S-08`)
- Cada usuario pertenece a una `Organization` (`tenantId`).
- El JWT firmado contiene `tenantId`, pero `tenantGuard` verifica en base de datos que la organización siga activa.
- Toda operación pasa `actor.tenantId` a repositorios que heredan `BaseTenantRepository.scopedFilter(tenantId, filter)`. Incluso si un atacante conoce el `uuid` exacto de una cita o cliente de otra empresa (`Clínica Aurora` vs `Barbería Nórdica`), el repositorio filtra por `{ uuid, tenantId }` y devuelve `404 Not Found`.

### C. Zona Horaria del Inquilino (`America/Lima`)
- Toda conversión desde entrada del usuario (`YYYY-MM-DD` + `HH:mm`) se interpreta explícitamente en `org.timezone` con `parseTenantDateTime(dateStr, timeStr, tz)` y se almacena como `Date` UTC en MongoDB.
- El cálculo de disponibilidad (`AvailabilityService`) evalúa jornada semanal ISO (`1 = lunes .. 7 = domingo`), bloques de ausencia (`absences`), citas activas (`programada`, `confirmada`) y regla de no agendar en el pasado.

---

## 5. Guion de Demostración en Vivo (5–7 minutos)

1. **Autenticación y Acceso Multi-Inquilino (`/login`):**
   - Mostrar el selector de organización (`clinica-aurora` y `barberia-nordica`) y botones de acceso rápido demo.
   - Iniciar sesión como `admin@aurora.pe` / `Demo2026!`. Señalar en DevTools que no existen tokens en `localStorage`: la sesión viaja por cookie `HttpOnly` + `SameSite=Lax`.
2. **Dashboard Analítico (`/`):**
   - Mostrar KPIs operacionales (`Citas hoy`, `Confirmadas`, `Pendientes`, `Completadas`, `Ingresos`), los 3 gráficos de Chart.js (citas por estado, citas por día y top servicios) y la tabla de clientes frecuentes.
3. **Agenda Visual y Wizard de Reserva (`/agenda` y `/reservar`):**
   - Abrir FullCalendar en vistas Día / Semana / Mes con citas reales del día.
   - Ir a `/reservar`: seleccionar servicio -> seleccionar profesional -> elegir fecha y ver horarios libres calculados dinámicamente -> seleccionar cliente -> confirmar reserva.
   - Explicar que el backend calcula `endAt = startAt + service.durationMin` y protege contra doble reserva simultánea.
4. **Máquina de Estados y Notificaciones (`/citas` + Drawer):**
   - Confirmar / completar / cancelar una cita mostrando las transiciones permitidas (`programada -> confirmada -> completada` o `cancelada` / `no_asistio`).
   - Abrir la campana de notificaciones para ver las alertas generadas por los eventos de cita.
5. **Seguridad RBAC y Aislamiento Cross-Tenant:**
   - Cambiar de organización cerrando sesión e ingresando con `admin@nordica.pe` (`Barbería Nórdica`). Mostrar que el catálogo, calendario y clientes son completamente distintos e inaccesibles desde `Clínica Aurora`.
   - Iniciar sesión con `lucia.paredes@correo.pe` (rol `cliente`) para mostrar cómo el menú lateral y la API restringen la vista únicamente a sus propias citas y reservas (`appointments:read:own`, `appointments:create:own`).
6. **Pruebas Automatizadas en Terminal:**
   - Ejecutar `npm test` y mostrar los 6 escenarios de integración superados en vivo.

---

## 6. Posibles Preguntas del Jurado y Respuestas Clave

| Pregunta probable | Cómo responder con precisión técnica |
| :--- | :--- |
| **¿Cómo evitan que dos recepcionistas reserven la misma hora al mismo segundo?** | Combinamos validación matemática `[startA, endA) ∩ [startB, endB)` (`a0 < b1 && b0 < a1`) dentro de una sección crítica serializada por `KeyedMutex` por profesional y fecha, además de soportar `Idempotency-Key`. |
| **¿Cómo garantizan que una empresa no vea datos de otra si comparten la misma base de datos?** | Patrón **Tenant-Scoped Repository**: `BaseTenantRepository` exige `tenantId` no vacío en todo método (`scopedFilter`, `create`, `updateByUuid`, `aggregate`) y sobrescribe cualquier `tenantId` malicioso en filtros. Se valida en el test de integración `cross-tenant`. |
| **¿Por qué usan UUID en URLs en lugar del `_id` de MongoDB?** | Para prevenir enumeración/adivinación secuencial (IDOR) y desacoplar el contrato REST del motor de persistencia. Los mappers (`dtos/mappers.js`) omiten `_id` y `__v` en todas las respuestas. |
| **¿Qué aporta OpenSpec / SDD en este proyecto?** | Las reglas y requisitos (59 historias de usuario y 236 escenarios Gherkin) se formalizaron en especificaciones por dominio (`openspec/specs/`) antes de programar, asegurando trazabilidad directa entre especificación, código y tests. |
| **¿Cómo funciona la persistencia sin obligar credenciales Atlas en la máquina evaluadora?** | `backend/src/config/db.js` prioriza `MONGODB_URI` (MongoDB Atlas o MongoDB externo) y, si no está definido en desarrollo, levanta automáticamente un servidor MongoDB real con motor **WiredTiger** persistente en `backend/.local-mongo-data/` con *seed* idempotente. |

---

## 7. Distribución Sugerida para la Exposición (Grupo G0208)

- **Rodrigo Gutiérrez Lazo:** Arquitectura SaaS multi-inquilino, flujo Backend (`Controller–Service–Repository`, `Container`, `OpenSpec SDD`), seguridad (`JWT HttpOnly`, `AuthorizationPolicy`, `tenantGuard`) y demostración de pruebas automatizadas (`npm test`).
- **Luis Antonio Vila Meza:** Motor de disponibilidad horaria (`Day.js` + zona horaria), lógica de solapamiento (`intervalsOverlap` + `KeyedMutex`), máquina de estados de cita y catálogo de profesionales/servicios.
- **Grecia Kyara Vila Navarro:** Diseño UI/UX (`OKLCH`, modo claro/oscuro, diseño responsivo con `@container` queries, `<dialog>` nativo), Agenda FullCalendar, Wizard de reserva en 3 pasos, Dashboard analítico con Chart.js y pruebas RBAC multi-rol.
