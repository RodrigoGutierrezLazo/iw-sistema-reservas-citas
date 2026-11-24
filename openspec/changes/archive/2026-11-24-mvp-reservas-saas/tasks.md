# Lista de Tareas (SDD) — MVP Sistema Web de Reservas de Citas

- [x] **1. Fundación y SDD:** Migrar repositorio, importar requisitos C1 (`59 HUs`), crear `AGENTS.md`, `.impeccable.md` y especificaciones `openspec/`.
- [x] **2. Persistencia y Modelos:** Implementar conexión Atlas + fallback WiredTiger persistente y 8 modelos Mongoose con `uuid`, `tenantId` e índices compuestos.
- [x] **3. Repositorios y Política RBAC:** Implementar `BaseTenantRepository` con aislamiento obligatorio y `AuthorizationPolicy` centralizada para 4 roles.
- [x] **4. Servicios y Controladores:** Implementar servicios con inyección de dependencias (Auth, Clientes, Profesionales/Turnos/Ausencias, Servicios, Disponibilidad, Citas con mutex/idempotencia/estados, Dashboard KPIs, Usuarios/Roles, Notificaciones) y controladores finos.
- [x] **5. Seguridad HTTP:** Configurar cabeceras de seguridad, Fetch Metadata anti-CSRF, sanitización NoSQL, rate limiter y manejo uniforme de errores.
- [x] **6. Pruebas Automatizadas:** Verificar CRUD, solapamientos/concurrencia, RBAC, aislamiento multi-tenant, DTOs sin `_id` y seguridad HTTP con `node --test` + `supertest`.
- [x] **7. Frontend React:** Construir UI con tokens OKLCH, primitivas nativas, Login con selector demo, Dashboard Chart.js, Agenda FullCalendar, Citas con filtros combinados, Booking Wizard, CRUDs, RBAC y Bandeja de Notificaciones.
- [x] **8. Verificación Final:** Compilar producción, inspeccionar en navegador real escritorio y móvil, redactar guía de sustentación y publicar en GitHub.
