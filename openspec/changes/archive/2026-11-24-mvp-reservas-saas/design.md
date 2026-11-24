# Diseño Técnico: Sistema Web de Reservas de Citas (MERN + SOLID)

## 1. Flujo por Capas
`Express Router -> Security/CSRF/RateLimit/Auth/TenantGuard Middlewares -> Controller -> Service (AuthorizationPolicy + Reglas de Negocio + Validator.js) -> BaseTenantRepository -> Mongoose Model -> DTO`.

## 2. Decisiones Clave
- **Identificadores Públicos (`UUID`):** Todas las entidades generan `uuid` con `crypto.randomUUID()` en Mongoose. Ningún DTO ni endpoint expone `_id` ni `passwordHash`.
- **Aislamiento Multiinquilino:** `BaseTenantRepository` exige `tenantId` en toda lectura, conteo, agregación o mutación. Los intentos de enviar `tenantId` distinto al JWT se bloquean en `tenantGuard` (`403`), y consultar un `uuid` de otro inquilino responde `404`.
- **Disponibilidad y Solapamientos (`S-04`, `HU-026`):** Cálculos en zona horaria IANA del inquilino con Day.js (`utc` + `timezone`). Intervalos `[startAt, endAt)` se validan mediante `startA < endB && startB < endA`, serializados por mutex en `${tenantId}:${professionalUuid}` y revalidación en BD.
- **Autenticación y CSRF (`app-performance-security`):** Hash `bcryptjs` (cost 12), JWT en cookie `HttpOnly; SameSite=Lax`, revocación mediante `tokenVersion`, validación Fetch Metadata (`Sec-Fetch-Site`) antes de autenticar, y `Clear-Site-Data` al cerrar sesión.
- **UI Moderna (`impeccable` + `modern-web-guidance`):** Tokens OKLCH, `<dialog>` nativo con `showModal()` y `overscroll-behavior: contain`, validación progresiva `:user-invalid` + ARIA sync, tablas responsivas con `@container (width < 600px)`.
