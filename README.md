# Sistema Web de Reservas de Citas — SaaS Multi-Inquilino (MERN + RBAC + SDD)

Plataforma web full-stack para la gestión integral de reservas de citas bajo arquitectura **SaaS Multi-Inquilino** con control de acceso basado en roles (**RBAC**), prevención de solapamiento de horarios bajo concurrencia, diseño accesible en paleta **OKLCH** y desarrollo guiado por especificaciones (**OpenSpec SDD**).

**Curso:** Ingeniería Web (IW) — Proyecto Final  
**Grupo:** `G0208` | **Proyecto N.°:** `2`  
**Integrantes:**
- Rodrigo Gutiérrez Lazo
- Luis Antonio Vila Meza
- Grecia Kyara Vila Navarro

---

## Características Principales

- **Multi-Tenancy Estricto (`S-08`):** Aislamiento lógico obligatorio por `tenantId` en `BaseTenantRepository`, con dos organizaciones de demostración independientes (**Clínica Dental Aurora** y **Barbería Nórdica Studio**).
- **RBAC con Denegación por Defecto (`AuthorizationPolicy`):** 4 roles configurables por organización (`admin`, `recepcionista`, `profesional`, `cliente`) aplicados tanto en middleware/rutas como en la capa de servicios e interfaz.
- **Motor de Disponibilidad y Antisolapamiento (`S-01`..`S-04`):** Cálculo de slots en zona horaria del inquilino (`America/Lima` con Day.js), validación en intervalos semiabiertos `[start, end)` (`a0 < b1 && b0 < a1`), serialización de concurrencia con `KeyedMutex` e idempotencia (`Idempotency-Key`).
- **Máquina de Estados de Cita (`S-05`):** Transiciones controladas entre `programada`, `confirmada`, `completada`, `cancelada` y `no_asistio`, con notificaciones automáticas en tiempo de ejecución.
- **Seguridad Moderna:** Sesión vía cookie `HttpOnly; SameSite=Lax` (`iw_session` en HTTP local / `__Host-session` en HTTPS producción) sin tokens en `localStorage`, protección Fetch Metadata CSRF, Helmet + CSP estricta, rate limiting, sanitización anti-NoSQL injection, contraseñas con `bcryptjs` (factor 12) y exposición pública únicamente mediante `UUID` v4.
- **Interfaz Moderna y Accesible:** React 18 + Vite 6 + FullCalendar + Chart.js + Lucide + TanStack Table, modales `<dialog>` nativos, tablas responsivas con `@container` queries, modo claro/oscuro OKLCH y diseño adaptable para escritorio y móvil (`390px+`).

---

## Arquitectura y Estructura del Repositorio

```text
├── AGENTS.md                       # Contrato técnico y estándares de ingeniería
├── .impeccable.md                  # Sistema de diseño visual OKLCH y reglas UI
├── package.json                    # Scripts unificados del monorepo
├── scripts/dev.mjs                 # Arranque concurrente backend + frontend
├── openspec/                       # Especificaciones SDD por dominio y cambio archivado
│   ├── config.yaml
│   ├── specs/                      # 7 especificaciones de dominio (Auth, Tenancies, Citas...)
│   └── changes/archive/            # Propuesta, diseño y tareas del MVP
├── docs/
│   ├── GUIA_SUSTENTACION.md        # Guía completa para exposición técnica y Q&A
│   ├── requisitos/                 # 59 Historias de Usuario (XLSX) y 236 escenarios Gherkin
│   └── evaluacion/                 # Rúbrica oficial de evaluación final
├── backend/                        # API REST Express + Mongoose (Clean Layers + DI Container)
│   └── src/
│       ├── config/                 # Variables de entorno y conexión dual (Atlas / WiredTiger local)
│       ├── controllers/            # Adaptadores HTTP finos
│       ├── dtos/                   # Mappers que ocultan _id y campos sensibles
│       ├── middlewares/            # Auth JWT, TenantGuard, Helmet, CSRF, RateLimit, NoSQL Sanitizer
│       ├── models/                 # Esquemas Mongoose con UUID e índices compuestos
│       ├── policies/               # Matriz y motor RBAC centralizado
│       ├── repositories/           # BaseTenantRepository + repositorios especializados
│       ├── routes/                 # Enrutamiento /api/v1 con permisos declarativos
│       ├── seeds/                  # Seed idempotente (2 inquilinos × 4 roles, citas y catálogo)
│       ├── services/               # Reglas de negocio, disponibilidad, concurrencia y KPIs
│       ├── tests/                  # Suite de integración con node:test + Supertest
│       ├── utils/                  # AppError, Day.js timezone, KeyedMutex, asyncHandler
│       └── validators/             # Validación explícita con validator
└── frontend/                       # SPA React 18 + Vite 6 + CSS moderno
    └── src/
        ├── components/             # AppShell, NotificationDrawer, NativeDialog, ResponsiveTable...
        ├── context/                # AuthContext y ThemeContext
        ├── hooks/                  # Validación accesible tras interacción (useFormValidation)
        ├── pages/                  # Login, Dashboard, Agenda, Wizard de Reserva, Citas, Catálogos, RBAC
        ├── services/               # Cliente fetch con cookies e idempotencia
        ├── styles/                 # Tokens OKLCH, base, primitivas, layout y FullCalendar
        └── utils/                  # Formateadores de fecha/moneda y alertas con SweetAlert2
```

---

## Requisitos Previos e Instalación

- **Node.js** >= `20.0.0` (recomendado Node `20` o `22` LTS) y **npm** >= `10`.
- **Base de datos (dos modos disponibles):**
  - **Modo Producción / Atlas:** Configurar `MONGODB_URI` en `backend/.env` apuntando a su clúster de MongoDB Atlas.
  - **Modo desarrollo local:** Con `NODE_ENV=development` y `MONGODB_URI` vacío, se inicia MongoDB con **WiredTiger** en `backend/.local-mongo-data/`. Los datos demo requieren `DEMO_MODE=true`.

### 1. Instalar dependencias

```bash
npm run install:all
```

### 2. Configurar variables de entorno del backend

Cree `backend/.env` a partir de `backend/.env.example`:

```bash
cp backend/.env.example backend/.env
```

En producción, defina `MONGODB_URI` y un `JWT_SECRET` aleatorio de al menos 32 caracteres. Cada rol necesita una política persistida para conceder permisos. En desarrollo local, un secreto vacío genera una clave temporal que cambia al reiniciar.

### 3. Habilitar la demostración local (opcional)

Configure estos valores en `backend/.env` para habilitar el acceso rápido y cargar las dos organizaciones cuando la base local esté vacía:

```dotenv
NODE_ENV=development
MONGODB_URI=
DEMO_MODE=true
```

`npm run seed` permite ejecutar la misma carga de forma explícita antes de arrancar el servidor.

### 4. Ejecutar en modo desarrollo (Backend + Frontend)

```bash
npm run dev
```

- **Frontend (Vite):** `http://localhost:5173` (proxy `/api` hacia `:5000`)
- **Backend (API v1):** `http://localhost:5000/api/v1/health`

---

## Cuentas de Demostración

La contraseña para todas las cuentas de prueba es **`Demo2026!`**.

| Organización (`tenant`) | Rol | Correo |
| :--- | :--- | :--- |
| **Clínica Dental Aurora** (`clinica-aurora`) | Administrador | `admin@aurora.pe` |
| Clínica Dental Aurora | Recepcionista | `recepcion@aurora.pe` |
| Clínica Dental Aurora | Profesional | `dra.mendoza@aurora.pe` |
| Clínica Dental Aurora | Cliente | `lucia.paredes@correo.pe` |
| **Barbería Nórdica Studio** (`barberia-nordica`) | Administrador | `admin@nordica.pe` |
| Barbería Nórdica Studio | Recepcionista | `recepcion@nordica.pe` |
| Barbería Nórdica Studio | Profesional | `mateo.vega@nordica.pe` |
| Barbería Nórdica Studio | Cliente | `diego.salazar@correo.pe` |

---

## Comandos Útiles

| Comando | Descripción |
| :--- | :--- |
| `npm run install:all` | Instala dependencias en raíz, `backend` y `frontend` |
| `npm run dev` | Inicia API Express (`:5000`) y Vite (`:5173`) en paralelo |
| `npm run seed` | Siembra la demo con `DEMO_MODE=true` en desarrollo local |
| `npm test` | Ejecuta las pruebas de integración del backend (`node:test`) |
| `npm run build` | Compila el bundle de producción del frontend en `frontend/dist` |
| `npm start` | Inicia únicamente el servidor backend |

---

## Documentación Complementaria

- [Guía de Sustentación y Defensa](docs/GUIA_SUSTENTACION.md)
- [Estándares del Repositorio (AGENTS.md)](AGENTS.md)
- [Sistema de Diseño (.impeccable.md)](.impeccable.md)
- [Especificaciones de Requisitos (Fase C1)](docs/requisitos/Requisitos_Sistema_Web_Reservas_Citas.md)
- [Especificaciones OpenSpec por Dominio](openspec/specs)
