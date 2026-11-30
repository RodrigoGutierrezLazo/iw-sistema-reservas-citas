# AGENTS.md — Sistema Web de Reservas de Citas (SaaS Multiinquilino)

> **Proyecto N.° 2 — Ingeniería Web (Grupo G0208)**
> **Integrantes:** Rodrigo Gutiérrez Lazo · Luis Antonio Vila Meza · Grecia Kyara Vila Navarro
> **Repositorio:** https://github.com/RodrigoGutierrezLazo/iw-sistema-reservas-citas

---

## 1. Propósito y Alcance del Sistema

Aplicación web **Software como Servicio (SaaS) multiinquilino** construida sobre el **stack MERN** (*MongoDB Atlas, Express, React, Node.js*) para gestionar de forma aislada y segura la programación, disponibilidad, seguimiento y analítica de citas en organizaciones de atención programada (clínicas, consultorios, barberías, estudios, talleres y asesorías).

Trazabilidad completa de **59 Historias de Usuario y 236 escenarios Gherkin** (`HU-001` a `HU-059`) y supuestos funcionales (`S-01` a `S-11`) documentados en:
- [docs/requisitos/Requisitos_Sistema_Web_Reservas_Citas.md](docs/requisitos/Requisitos_Sistema_Web_Reservas_Citas.md)
- [docs/requisitos/Historias_Usuario_Reservas_Citas_Completada.xlsx](docs/requisitos/Historias_Usuario_Reservas_Citas_Completada.xlsx)
- [docs/evaluacion/Rubrica-evaluacion-final.html](docs/evaluacion/Rubrica-evaluacion-final.html)

---

## 2. Arquitectura por Capas y Principios SOLID

El backend sigue estrictamente el flujo unidireccional **`Route → Middleware → Controller → Service → Repository → Model`** con inyección de dependencias en un contenedor de composición (`backend/src/container.js`):

```text
IW-FINAL - Sistema reservas citas/
├── AGENTS.md                       # Guía técnica del proyecto, arquitectura y reglas
├── .impeccable.md                  # Contexto de diseño visual y reglas de UI/UX
├── package.json                    # Scripts de orquestación monorepo (dev, test, seed, build)
├── docs/
│   ├── requisitos/                 # XLSX (59 HUs / 236 escenarios) y especificación de requisitos
│   ├── evaluacion/                 # Rúbrica oficial de evaluación final (21 pts)
│   └── GUIA_SUSTENTACION.md        # Guion de defensa oral, arquitectura y demo multi-tenant
├── openspec/                       # Trazabilidad SDD (Spec-Driven Development)
│   ├── config.yaml
│   ├── specs/                      # Especificaciones vivas por dominio
│   └── changes/archive/            # Propuestas, design.md y tasks.md completados
├── backend/                        # API REST Node.js + Express + Mongoose (ES Modules)
│   └── src/
│       ├── config/                 # env validado, db (Atlas + WiredTiger local), dayjs UTC/IANA
│       ├── middlewares/            # securityHeaders, fetchMetadataCsrf, sanitizeNoSql,
│       │                           # rateLimiter, authMiddleware, tenantGuard, errorHandler
│       ├── policies/               # AuthorizationPolicy.js (RBAC centralizado en servicios)
│       ├── models/                 # Schemas Mongoose con uuid público + tenantId + índices
│       ├── dtos/                   # Mappers públicos (exponen uuid, ocultan _id y secretos)
│       ├── repositories/           # BaseTenantRepository (aislamiento obligatorio) + repos
│       ├── validators/             # Validaciones estrictas con Validator.js
│       ├── services/               # Reglas de negocio (disponibilidad, solapamiento, estados, KPIs)
│       ├── controllers/            # Traducción HTTP pura (sin Mongoose ni reglas de negocio)
│       ├── routes/                 # Endpoints REST /api/v1/*
│       ├── seeds/                  # Seed idempotente multi-tenant (2 organizaciones × 4 roles)
│       ├── utils/                  # AppError, date.js (Day.js), mutex.js, asyncHandler.js
│       └── tests/                  # Suite automatizada node --test + supertest
└── frontend/                       # SPA React + Vite + CSS Tokens OKLCH
    └── src/
        ├── styles/                 # tokens.css (OKLCH), primitives.css (<dialog>, forms, tables)
        ├── context/                # AuthContext, ThemeContext
        ├── services/               # Cliente fetch con cookies HttpOnly e Idempotency-Key
        ├── hooks/                  # useFormValidation (blur/input/submit + ARIA sync)
        ├── components/             # AppShell, NativeDialog, ResponsiveTable, ValidatedField,
        │                           # StatusBadge, NotificationDrawer, Skeleton, EmptyState
        └── pages/                  # Login, Dashboard (Chart.js), Agenda (FullCalendar), Citas,
                                    # ReservarOnline (Wizard), Clientes, Profesionales,
                                    # Servicios, UsuariosRBAC
```

### Reglas arquitectónicas inviolables
1. **Controladores finos (`SRP`)**: solo parsean `req.params`/`req.query`/`req.body`/`req.auth`, invocan al Service y responden JSON con el código HTTP estándar (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `422`, `429`). Nunca importan modelos Mongoose.
2. **Servicios desacoplados (`DIP` + `OCP`)**: reciben repositorios y `AuthorizationPolicy` por constructor. Toda regla de negocio (solapamiento, estados, disponibilidad, permisos y validaciones cruzadas) vive aquí.
3. **Aislamiento multiinquilino en Repositorio (`RNF-05`)**: todo repositorio de entidad de negocio extiende `BaseTenantRepository`, que exige `tenantId` válido en **toda** lectura, conteo, agregación o escritura. Jamás se expone `_id` ni `passwordHash` fuera del servidor; los endpoints usan **`uuid` (`crypto.randomUUID()`)**.
4. **Citas y Prevención de Solapamientos (`S-04`, `S-06`, `HU-026`)**:
   - Intervalos semiabiertos `[inicio, fin)`: conflicto si `inicioA < finB && inicioB < finA`. Citas contiguas (`finA === inicioB`) están permitidas; citas `cancelada` liberan el horario.
   - El mutex por `${tenantId}:${professionalUuid}` protege la consulta de solapamientos y la escritura en un proceso de Express. El índice compuesto `{ tenantId, professionalUuid, startAt, endAt }` ayuda a consultar los intervalos.
   - Soporte de cabecera `Idempotency-Key` en creación para evitar duplicados ante reintentos.
   - Duración y precio quedan acordados en la cita. Se conservan al editar el catálogo o reprogramar. Cambiar el servicio de una cita pendiente vuelve a validar el intervalo y actualiza los valores pactados.

---

## 3. Seguridad, RBAC y Rendimiento (`app-performance-security` + `modern-web-guidance`)

- **Autenticación y Sesión**: contraseñas con `bcryptjs` (cost 12); JWT firmado (`jsonwebtoken`) entregado en cookie `HttpOnly; SameSite=Lax; Path=/` (cero tokens en `localStorage`). Se acepta `Authorization: Bearer` únicamente como canal auxiliar para pruebas API/Postman. Al cerrar sesión se incrementa `tokenVersion` en BD y se envía `Clear-Site-Data: "cookies", "storage", "cache"`.
- **RBAC Centralizado**: `AuthorizationPolicy` evalúa rol + propiedad del recurso (`admin`, `recepcionista`, `profesional`, `cliente`) dentro de cada método del servicio y también como guardián temprano en rutas. Denegación por defecto.
- **Anti-CSRF y Cabeceras HTTP**: validación **Fetch Metadata** (`Sec-Fetch-Site` bloqueando mutaciones `cross-site` antes de autenticar + `Vary: Sec-Fetch-Dest, Sec-Fetch-Mode, Sec-Fetch-Site`), Helmet, CSP estricta, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `COOP`, `CORP`, rate limiting y sanitización anti-NoSQLi (`$` / `.`).
- **Primitivas Web Modernas**: `<dialog>` nativo (`showModal()`, `overscroll-behavior: contain`, `closedby="any"` + fallback), formularios con validación `blur`/`input`/`submit` + `:user-invalid` + sincronización `aria-invalid`/`aria-describedby`, tablas responsivas con `position: sticky` + `@container (width < 600px)`, lazy-loading por ruta y `Promise.all` en Dashboard.

---

## 4. Diseño Visual (`impeccable` + `ui-ux-pro-max`)

- Consultar siempre [.impeccable.md](.impeccable.md) antes de editar estilos o componentes visuales.
- Paleta OKLCH **Petróleo Profundo & Alabastro** con neutros tintados (`hue: 196`), tema claro operativo por defecto y modo oscuro calibrado.
- Tipografía: `Bricolage Grotesque` (display), `Source Sans 3` (cuerpo/UI con `tabular-nums`), `JetBrains Mono` (solo identificadores UUID).
- Prohibido: `border-left` / `border-right > 1px` decorativos en tarjetas o alertas, texto degradado (`background-clip: text`), emojis como iconos de UI (usar `lucide-react`) y animaciones elásticas/rebote.

---

## 5. Convención de Ramas Git Flow

- `main`: rama estable lista para sustentación.
- `docs/<tema>`: documentación, OpenSpec, `AGENTS.md`.
- `feature/<modulo>`: nuevas funcionalidades de backend o frontend.
- `test/<alcance>`: pruebas unitarias, integración y E2E.
- `fix/<incidencia>`: corrección de errores.

---

## 6. Modos de Base de Datos y Comandos de Ejecución

### Persistencia (MongoDB Atlas + Fallback local persistente)
- **Con MongoDB Atlas (producción / sustentación):** define `MONGODB_URI` en `backend/.env` (ver `backend/.env.example`). El servidor se conecta directamente al clúster Atlas con pool configurado.
- **Sin `MONGODB_URI` configurado:** en desarrollo, `backend/src/config/db.js` abre MongoDB local persistente con WiredTiger en `backend/.local-mongo-data/`. La carga de las organizaciones de demostración requiere `DEMO_MODE=true` en una copia de uso local.
- **Pruebas automatizadas:** `NODE_ENV=test` inicia una instancia temporal propia e ignora la URI externa.

### Comandos principales (desde la raíz del proyecto)
```powershell
npm run install:all     # Instala dependencias de raíz, backend y frontend
npm run dev             # Levanta backend (:5000) y frontend Vite (:5173) en paralelo
npm run seed            # Ejecuta seed idempotente (2 organizaciones × 4 roles)
npm test                # Ejecuta integración de API y pruebas de frontend
npm run build           # Compila bundle de producción del frontend
```

### Cuentas Demo Sembradas (contraseña común: `Demo2026!`)
| Organización (`slug`) | Admin | Recepcionista | Profesional | Cliente |
|---|---|---|---|---|
| **Clínica Dental Aurora** (`clinica-aurora`) | `admin@aurora.pe` | `recepcion@aurora.pe` | `dra.mendoza@aurora.pe` | `lucia.paredes@correo.pe` |
| **Barbería Nórdica Studio** (`barberia-nordica`) | `admin@nordica.pe` | `recepcion@nordica.pe` | `mateo.vega@nordica.pe` | `diego.salazar@correo.pe` |
