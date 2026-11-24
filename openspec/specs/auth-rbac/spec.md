# Spec: Autenticación y Control de Acceso Basado en Roles (RBAC)

Trazabilidad: `HU-041`, `HU-042`, `HU-043`, `HU-044`, `HU-045`, `HU-056`, `RD-03`, `RF-09`, `RNF-04`, `S-05`.

## Requisitos
- Contraseñas almacenadas con `bcryptjs` (cost 12).
- Sesiones mediante JWT (`sub`, `tenantId`, `role`, `tv`) emitido en cookie `HttpOnly; SameSite=Lax; Path=/` (más soporte auxiliar `Authorization: Bearer` para herramientas API).
- Cierre de sesión revoca sesión incrementando `tokenVersion` y enviando cabecera `Clear-Site-Data: "cookies", "storage", "cache"`.
- Política RBAC centralizada en `AuthorizationPolicy` evaluada en capa de rutas y obligatoriamente dentro de la capa de servicios (denegación por defecto).
- Roles configurados por organización: `admin`, `recepcionista`, `profesional`, `cliente`.
- Protección de integridad administrativa: se impide retirar o desactivar al último `admin` activo del inquilino (`409`).

## Escenarios Clave
- **Dado que** un usuario envía credenciales válidas de su organización **Cuando** solicita `POST /api/v1/auth/login` **Entonces** recibe código `200`, cookie `HttpOnly` y su DTO público sin `passwordHash` ni `_id`.
- **Dado que** un cliente intenta acceder a `GET /api/v1/dashboard/summary` **Cuando** la capa de servicio evalúa `AuthorizationPolicy` **Entonces** devuelve `403 Forbidden`.
