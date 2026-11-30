# Verificación final y trazabilidad

La auditoría parte de `27730d7` en `mejoras-rubrica-final` e incluye la regresión de exportación CSV de la fase 5. El entorno comprobado fue Windows con Node.js 20.16.0, npm 10.8.1, MongoDB 7.0.24 y Chrome en modo sin interfaz.

## Rúbrica y consigna

La rúbrica MERN proporcionada para esta evaluación exige MongoDB expresamente y dedica el criterio de peso 3 a frontend y experiencia de usuario. La rúbrica de analítica y agenda habla de persistencia real en el criterio 1 y dedica el peso 3 a indicadores, filtros y agenda o exportación según el proyecto. Ambas usan los pesos 6, 6, 4, 3 y 2, y la escala 0–3. La nota de este informe sigue la versión MERN con criterio de UX. [Rúbrica MERN y UI/UX](evaluacion/Rubrica-final-MERN-UI-UX.html) · [Rúbrica original de analítica y agenda](evaluacion/Rubrica-evaluacion-final.html)

El [requisito C1 RNF-03](requisitos/Requisitos_Sistema_Web_Reservas_Citas.md) y los escenarios de HU-053 mencionan SQLite como almacenamiento obligatorio de la consigna original. Esta implementación usa **MongoDB** con Mongoose, compatible con la evaluación final MERN. Confirma con el docente si la rúbrica final prevalece sobre RNF-03 y qué redacción del cuarto criterio se aplicará. El documento C1 también menciona OpenCode y VS Code en RP-01. Git y OpenSpec documentan el trabajo por especificaciones. La evidencia del repositorio cubre esa trazabilidad, mientras el docente puede pedir evidencia adicional del uso de las herramientas.

## Matriz de cumplimiento

El [libro de historias](requisitos/Historias_Usuario_Reservas_Citas_Completada.xlsx) contiene 59 IDs y 236 escenarios. La matriz agrupa historias por comportamiento. **API** identifica pruebas ejecutadas con Supertest y MongoDB temporal. **Chrome** identifica operaciones en la SPA o solicitudes comprobadas en su contexto. **Código** indica revisión estática. La cobertura se refiere a los casos descritos en cada fila.

| Requisito | Historias | Módulo | Evidencia ejecutada y alcance |
|---|---|---|---|
| RF-01 Clientes | HU-001–004 | `ClientService`, `ClientsPage` | Chrome B, alta, edición, búsqueda y baja de cliente de prueba. API, validación y bloqueo de eliminación si hay citas. |
| RF-02 Profesionales | HU-005–008 | `ProfessionalService`, `ProfessionalsPage` | Chrome C, alta, consulta y edición. Retiro y reactivación presentes en código. |
| RF-03 Servicios, RC-01 catálogo | HU-009–012 | `ServiceCatalogService`, `ServicesPage` | Chrome D, alta, edición, costo y duración. API, baja lógica y reprogramación de citas históricas. |
| RF-05 y RD-01 Jornadas, ausencias y disponibilidad | HU-013–015 | `ProfessionalService`, `AvailabilityService` | API, jornadas partidas, ausencia que cruza una cita, límites contiguos, liberación y concurrencia. Chrome E–G, cambio de jornada y ausencia del profesional de prueba. |
| RF-04 Operación de citas y RC-01 reserva propia | HU-016–021, HU-024–025 | `AppointmentService`, `BookingWizardPage`, `AppointmentActionDialog` | API, creación, permiso propio, reprogramación con duración histórica y rechazo de destinos ocupados. Chrome H–K, alta, confirmación, reprogramación y cancelación. |
| RD-02 Eliminación controlada, RF-08 historial propio | HU-022–023 | `AppointmentService.removeCancelled`, `getReadScope` | API y Chrome por HTTP, eliminación autorizada de cita sintética cancelada. API, denegación a recepción. Chrome, consulta de citas propias bajo sesión cliente. |
| RF-07 Solapamientos | HU-026 | `assertBookableInterval`, `findOverlappingForProfessional` | API, peticiones simultáneas en un proceso `201/409`, contigüidad e idempotencia. Chrome, el formulario muestra el conflicto si otra solicitud ocupa el turno antes de confirmar y permite reintentar cuando se libera. |
| RF-06 Calendario, RC-03 agenda del especialista | HU-027–030 | `AgendaPage`, `calendar.js` | Chrome N, tres vistas y visualización Lima con Chrome en Tokio. API y pruebas de frontend, rango local, paginación de 203 citas y cancelación de consultas anteriores. |
| RF-08 y RC-03 Estados y atenciones | HU-018, HU-021, HU-023, HU-031–033 | `AppointmentService.transitionStatus`, `AppointmentActionDialog` | API, estados terminales, límites temporales y permisos. Chrome K–M, confirmación, finalización e inasistencia con datos preparados. |
| RF-10 Filtros | HU-034–037 | `AppointmentService.list`, `AppointmentsPage` | API, combinación de búsqueda, profesional, servicio histórico, estado y fechas. Chrome O, búsqueda tardía descartada y fecha invertida señalada. |
| RF-11 Indicadores | HU-038–040 | `DashboardService.getSummary`, `DashboardPage` | API, tres indicadores, días sin registros y asistencia sin denominador. Chrome P, gráficos y reintento ante fallo. Prueba de exportación de texto CSV. |
| RF-09, RD-03, RNF-04 y RNF-06 Permisos e identidad | HU-022–025, HU-030, HU-041–045, HU-055–056 | `AuthService`, `AuthorizationPolicy`, `apiRoutes`, `AuthContext` | API, cookie, caducidad, revocación, asignación de roles y denegación por defecto. Chrome A, R y T, login, falta de permiso y regreso al login tras invalidar la sesión. |
| RF-12 y RNF-05 SaaS | HU-046–047 | `tenantGuard`, `BaseTenantRepository.scopedFilter` | API, dos organizaciones y denegación de recursos ajenos. Chrome S, cambio de organización y `404` al pedir una cita del otro tenant. |
| RF-13 y RF-14 Validaciones y errores | HU-048–049 | `domainValidators`, `errorHandler`, `useLatestQuery` | API, entradas inválidas e integridad. Chrome, error de carga, reintento y conflicto de reserva. |
| RNF-01 UX | HU-050 | `ResponsiveTable`, `NativeDialog`, CSS | Chrome, 8 pantallas en 3 tamaños, menú y diálogo con Escape y reserva completa a 320 px. |
| RC-02 Notificaciones | HU-051–052 | `NotificationService`, `NotificationDrawer` | API, filtrado por destinatario y fallo parcial sin duplicados. Chrome Q, bandeja del cliente y marcado como leído. |
| RNF-03 y RNF-09 Persistencia | HU-053 | `db.js`, MongoDB WiredTiger | En una copia desechable, se creó una ficha sintética por HTTP y se recuperó el mismo UUID después de reiniciar. La tecnología SQLite de C1 queda en conflicto con MERN. Sin medición multinstancia ni SLA. |
| RNF-02 REST | HU-054 | `frontend/src/services/api.js`, `backend/src/app.js` | API y Chrome, llamadas reales a Express y respuestas HTTP. El proxy de Vite enlaza los puertos 5173 y 5000. |
| RNF-07 SOLID | HU-057 | `container.js`, controllers, services y repositories | Código e integración. Responsabilidades separadas y dependencias inyectadas. Contratos intercambiables y tamaño de módulos sujetos a observaciones abajo. |
| RP-01 Proceso SDD | HU-058 | `openspec/config.yaml`, specs y archivo del MVP | Git, historia del cambio y trazas hacia código y pruebas. Evidencia instrumental parcial. |
| RNF-08 y RNF-09 Validación integral | HU-059 | SPA, API, MongoDB, suite | Recorrido local y pruebas de regresión. Aceptación oral y despliegue remoto corresponden a la evaluación y al entorno elegido. |

Resultados de `npm test` y `npm run build` se registran en el [informe de verificación](#verificaciones). Los detalles del recorrido se pueden repetir con la [guía](GUIA_SUSTENTACION.md).

## Evidencia SDD y Clean Code

Git conserva `65a56c8` con [configuración](../openspec/config.yaml), siete especificaciones y el [cambio archivado del MVP](../openspec/changes/archive/2026-11-24-mvp-reservas-saas), seguido por `75d5a16` (API) y `970e877` (SPA). La regla de HU-026 se puede seguir desde [disponibilidad](../openspec/specs/availability-scheduling/spec.md), a `assertBookableInterval` en [AppointmentService](../backend/src/services/AppointmentService.js), a la consulta [AppointmentRepository](../backend/src/repositories/AppointmentRepository.js), y a la prueba de [solapamientos e idempotencia](../backend/src/tests/api.test.js#L204). La fase final concilia las especificaciones vivas con los límites observados. El archivo del MVP conserva la evidencia de la propuesta original.

| Principio | Evidencia y oportunidad |
|---|---|
| SRP | `AppointmentController` traduce HTTP y `AppointmentRepository` consulta MongoDB. `AppointmentService` acumula calendario, estados, visibilidad y coordinación de avisos. Mantener esos métodos localizados facilita el estudio. |
| OCP | Se pueden variar permisos autorizados por organización mediante `AuthorizationPolicy`. Los roles y las transiciones del dominio siguen definidos explícitamente en código. |
| LSP | Los repositorios de negocio mantienen el contrato base de aislamiento. Las pruebas verifican su comportamiento con MongoDB. Falta una suite de contrato con implementaciones alternativas. |
| ISP | Los consumidores utilizan operaciones concretas, por ejemplo `findOverlappingForProfessional` o `findForUser`. La API del repositorio base incluye operaciones que algunos servicios nunca invocan. |
| DIP | `buildContainer` inyecta repositorios y política por constructor. El servicio de citas importa constantes de estado desde el módulo Mongoose, un acoplamiento localizado. |
| Clean Code y DRY | `appointmentSchedule.js` comparte la regla temporal y React reutiliza diálogos, tablas y el estado de consulta. Se conservan UUID públicos, DTO y conversiones entre UTC y zona IANA. El CSV extrae el formateo de celda a una función comprobada. |

## Evaluación provisional sobre 20

| Criterio | Peso | Nivel | Evidencia y qué demostrar para alcanzar 3 |
|---|---:|---:|---|
| Demostración funcional MERN | 6 | 3 | React y Express ejecutados con MongoDB. Muestra altas, modificaciones, baja, validación, un `409` de reserva y persistencia. Repite los flujos en el equipo de aula. |
| Arquitectura, dominio y SDD | 6 | 2 | Capas, reglas y trazabilidad verificables. El nivel 3 depende de explicar en vivo un flujo completo con funciones reales, la condición de solapamiento y el vínculo de HU-026 con su prueba. |
| Seguridad JWT, RBAC y SaaS | 4 | 3 | Cookie, revocación, cuatro roles, acceso propio y dos tenants. Para defender el nivel, muestra la denegación por permiso y el filtro de repositorio con dos sesiones. |
| Frontend y experiencia de usuario | 3 | 2 | Agenda, indicadores, carga y controles adaptables en tres tamaños. Algunos catálogos todavía manejan los fallos de carga con avisos temporales y pueden quedar en una vista vacía. Para alcanzar 3 muestra validación, enfoque con teclado y recuperación en tareas principales. |
| Calidad, SOLID y buenas prácticas | 2 | 2 | Los DTO, UUID, zonas horarias y responsabilidades principales son consistentes. Para aspirar a 3 justifica las dependencias y localiza funciones de negocio, muestra pruebas y explica los acoplamientos restantes. |

`(6×3 + 6×2 + 4×3 + 3×2 + 2×2) / 63 × 20 = 16,51/20`. Es una estimación de auditoría. La evaluación oral y la prioridad documental corresponden al docente.

## Verificaciones

- `npm test` — 30 aprobadas, 0 fallidas, 0 omitidas. 22 de integración y 8 de frontend. La prueba nueva comprueba que el CSV trata nombres como texto y conserva valores numéricos.
- `npm run build` — Vite 6.4.6 compiló 1.876 módulos en 3,70 s. Se usó un directorio temporal para la salida.
- `npm run dev` — en una copia desechable, API en 5000, Vite en 5173, MongoDB local WiredTiger y dos organizaciones con cuatro cuentas de cada una. El mismo cliente sintético se recuperó tras reiniciar.
- Chrome — 24 combinaciones de pantalla y tamaño (1366 × 768, 390 × 844 y 320 × 844), con reserva, teclado y diálogos en 320 px. El recorrido final registró cero desbordamientos horizontales y cero errores de aplicación capturados. Las mutaciones en el recorrido usaron MongoDB temporal.
- **Casos comprobados solo en la suite.** Dos escrituras concurrentes, caducidad real por tiempo, producción con base vacía, permisos al reasignar roles, denegación de eliminación a recepción y fallo parcial de notificaciones. Chrome comprobó la reacción visual a una sesión revocada.
- `git diff --check` — revisión de espacios del cambio.

## Limitaciones y prioridad

Los flujos centrales se ejecutaron sin fallos críticos en los entornos comprobados.

- **Confirmación académica.** La elección de MongoDB está sustentada por MERN. Si el docente mantiene SQLite como requisito independiente, la discrepancia afecta la aceptación de RNF-03.
- **Riesgo condicionado al despliegue.** El mutex protege a un único proceso de Express. Varias réplicas que escriban en la misma agenda pueden generar solapamientos. La demo arranca un proceso.
- **Limitaciones del alcance.** Si falla un destinatario, el aviso se registra como fallo en el servidor y los demás avisos se conservan. Queda pendiente su recuperación automática. El panel acota la serie diaria a 366 días. Producción requiere MongoDB externo, aprovisionamiento de usuarios y políticas, un secreto propio y HTTPS.
- **Mejoras opcionales.** Probar navegadores y dispositivos adicionales y formalizar pruebas de contrato si se incorpora otro proveedor. La agenda cubre la visualización operativa y el panel ofrece CSV.
