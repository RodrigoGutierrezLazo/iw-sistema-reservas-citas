# Guía de sustentación · 12 a 14 minutos

## Preparación

Usa la copia local de demostración y los comandos del [README](../README.md). Verifica `/api/v1/health` y prueba el acceso de Aurora y Nórdica antes de exponer. Deja Chrome abierto en el login y VS Code en `backend/src/controllers/AppointmentController.js`. Espera a que termine la primera descarga de MongoDB antes de entrar al aula.

Durante el recorrido se crearán **Servicio de sustentación** (30 minutos y S/ 45) y **Profesional de sustentación** con el administrador de Aurora. Para el profesional basta un nombre, una especialidad y un correo de prueba como `sustentacion-profesional@prueba.example`. Usa a Lucía Paredes del catálogo demo como cliente. Elige el próximo lunes en la zona de la organización, desde las 09:00. Prepara dos pestañas con sesión de Aurora y un perfil separado de Chrome para Nórdica.

## Recorrido práctico

| Tiempo | Pantalla y acción | Resultado y explicación | Archivo en VS Code | Si falla |
|---|---|---|---|---|
| 1 min | Login. Explica cómo dos negocios comparten la aplicación y mantienen sus agendas separadas. | React presenta la interfaz. Express recibe peticiones y MongoDB conserva las citas. | [README](../README.md), [app.js](../backend/src/app.js) | Abre `/api/v1/health` y comprueba el proxy y la conexión. |
| 1 min | Acceso rápido de Aurora → **Administrador** → entrar. Abre Network en el navegador. | El servidor autentica contra la organización y envía una cookie `HttpOnly`. Muestra el estado y los atributos de la cookie con el valor oculto. | [AuthController.js](../backend/src/controllers/AuthController.js), [AuthService.js](../backend/src/services/AuthService.js) | Si falta el botón demo, verifica `NODE_ENV`, `DEMO_MODE` y que la URI esté vacía en la copia local. |
| 1 min | **Servicios → Nuevo servicio** y **Profesionales y Turnos → Nuevo profesional**. | Se muestran el servicio de 30 minutos y el profesional activo. En **Turnos** revisa que ese lunes esté habilitado. | [ServiceCatalogService.js](../backend/src/services/ServiceCatalogService.js), [ProfessionalService.js](../backend/src/services/ProfessionalService.js) | Si falta contacto o duración, corrige el campo indicado y guarda de nuevo. |
| 1 min | **Reservar Cita**. Elige Lucía y el servicio de sustentación. Selecciona el profesional, el lunes y las 09:00. Deja ambas pestañas en la pantalla de confirmación antes de guardar. | Los turnos salen de jornada, duración, ausencias y citas. La segunda pestaña reproduce el caso de una disponibilidad que cambió mientras alguien reservaba. | [AvailabilityService.js](../backend/src/services/AvailabilityService.js) | Si el día ya pasó, usa el siguiente lunes. Si falta un horario, revisa jornada, ausencias y citas. |
| 2 min | Confirma en la primera pestaña. Confirma el mismo horario en la segunda y abre **Gestión de Citas**. | Primera solicitud `201` y segunda `409`. Sigue el flujo controller → service → repository. El mutex por organización y profesional protege la comprobación y escritura en ese proceso de Express. | [AppointmentController.js](../backend/src/controllers/AppointmentController.js), [AppointmentService.js](../backend/src/services/AppointmentService.js), [AppointmentRepository.js](../backend/src/repositories/AppointmentRepository.js) | Si la segunda pestaña se actualizó, consulta de nuevo la disponibilidad y muestra la prueba de concurrencia con `npm test`. |
| 1,5 min | Gestiona la cita, confirma y reprograma para las 10:00. Después cancélala. | El UUID, la duración y el precio se conservan al reprogramar. Después de cancelar, el turno vuelve a estar libre. | [AppointmentService.js](../backend/src/services/AppointmentService.js), [AppointmentActionDialog.jsx](../frontend/src/components/appointments/AppointmentActionDialog.jsx) | Si 10:00 está ocupado, elige otro turno libre. Busca por cliente, servicio y fecha si la cita dejó la página visible. |
| 1 min | **Agenda Interactiva**. Abre día, semana y mes. En **Panel Analítico**, aplica un período que contenga la cita. | La agenda pide las páginas del rango visible. El panel agrupa las citas por organización y día local. Una cancelada permanece en el historial y sale del ranking de servicios. | [AgendaPage.jsx](../frontend/src/pages/AgendaPage.jsx), [DashboardService.js](../backend/src/services/DashboardService.js) | Si el gráfico está vacío, aplica 60 días para mostrar los datos del seed y verifica las fechas. |
| 1 min | Entra como **Cliente** de Aurora, abre **Mis Citas** y **Avisos**. Intenta abrir `/dashboard`. | Se ven sus citas y sus avisos. React redirige si falta permiso y la API responde `403` al consultar el indicador. Recepción gestiona la operación diaria y el profesional registra atenciones en su agenda. | [AuthorizationPolicy.js](../backend/src/policies/AuthorizationPolicy.js), [NotificationService.js](../backend/src/services/NotificationService.js) | Si no llega un aviso, comprueba que la cita quedó a nombre de Lucía. Muestra la prueba de fallo parcial si la reserva existe y falta un aviso. |
| 1 min | Abre Nórdica como administrador en el otro perfil. Busca el servicio de Aurora y compara agenda y datos. | Nórdica tiene otro catálogo. La API devuelve `404` para el UUID de una cita de Aurora consultada con sesión de Nórdica. | [tenantGuard.js](../backend/src/middlewares/tenantGuard.js), [BaseTenantRepository.js](../backend/src/repositories/BaseTenantRepository.js) | Confirma el nombre de la organización en la cabecera. Usa la prueba de aislamiento si los perfiles del navegador comparten cookies. |
| 1,5 min | Abre el escenario HU-026 en OpenSpec y su prueba, luego ejecuta `npm test`. | Une requisito, regla de intervalos, consulta MongoDB y prueba. Explica las limitaciones del mutex y de las notificaciones. | [Spec de disponibilidad](../openspec/specs/availability-scheduling/spec.md), [api.test.js](../backend/src/tests/api.test.js), [matriz](VERIFICACION_FINAL.md) | Si MongoDB aún se descarga, muestra el resultado de la verificación y la prueba en VS Code mientras termina. |

Para un turno más corto, muestra una reserva, su conflicto y su reprogramación, y conserva la demostración de dos organizaciones. Cierra explicando cómo cada negocio puede operar su agenda en una sola aplicación, con acceso por rol y validaciones al guardar.

## 25 preguntas probables

1. **¿Qué problema resuelve?** Organiza la atención por citas y reduce choques de horario entre reservas para el mismo profesional.
2. **¿Qué es SaaS aquí?** Varias organizaciones usan la misma aplicación y servicio de base de datos. Cada una opera sobre sus propios recursos.
3. **¿Qué significa MERN?** MongoDB almacena, Express recibe peticiones, React presenta la interfaz y Node.js ejecuta el backend.
4. **¿Cómo se conecta React?** `api.js` llama a rutas relativas `/api/v1` con Fetch y cookies de sesión. En desarrollo, Vite reenvía las peticiones a Express.
5. **¿Qué hace un controller?** Lee parámetros y datos de la petición, invoca al servicio y devuelve HTTP y JSON.
6. **¿Qué hace un service?** Decide si la operación es válida y coordina repositorios. Por ejemplo, calcula el fin y verifica el turno antes de crear una cita.
7. **¿Qué hace un repository?** Construye consultas o escrituras sobre Mongoose. El repositorio base aplica el filtro de organización.
8. **¿Qué es JWT?** Un conjunto firmado de datos de sesión. El servidor verifica la firma y caducidad antes de consultar la cuenta y su organización.
9. **¿Cómo se guarda y revoca la sesión?** En cookie `HttpOnly` con `SameSite=Lax`. Producción usa `Secure`. Cerrar sesión incrementa `tokenVersion` y limpia la cookie.
10. **¿Se cifran las contraseñas?** Se almacena un hash con bcryptjs de costo 12. El login compara el texto ingresado contra ese hash.
11. **¿Qué significa RBAC?** Cada rol tiene permisos persistidos para su organización. La API comprueba el permiso y, para operaciones propias, comprueba la asignación de la cita.
12. **¿Qué puede hacer cada perfil?** El administrador gestiona catálogo, permisos e indicadores. Recepción registra y gestiona citas. El profesional ve su agenda y registra atenciones. El cliente gestiona sus propias reservas.
13. **¿Qué es `tenantId`?** El UUID de la organización obtenido de la sesión autenticada. Se agrega a cada filtro del repositorio de negocio.
14. **¿Qué sucede con un UUID de otro tenant?** El repositorio busca por UUID y organización. La cita queda fuera de la consulta y la API responde `404`.
15. **¿Cómo se calcula disponibilidad?** Se generan inicios dentro de los tramos de trabajo y se descartan los que no dejan espacio para toda la duración o cruzan citas y ausencias.
16. **¿Cómo se reconoce un solapamiento?** Se usa `inicioA < finB && inicioB < finA`. Dos citas donde una termina al comenzar la otra son válidas.
17. **¿Qué pasa con dos solicitudes simultáneas?** El mutex permite que una escritura termine antes de validar la siguiente en el mismo proceso. La segunda ve el horario ocupado.
18. **¿Qué aporta la idempotencia?** Una repetición con la misma clave, autor y datos recupera la cita existente. Una clave incompatible devuelve `409`.
19. **¿Qué se preserva al reprogramar?** El mismo UUID, duración y precio pactados. El servidor valida primero el destino y conserva la cita ante un conflicto.
20. **¿Cuáles son los estados y sus límites?** Programada o confirmada pueden terminar como completada, cancelada o no asistió. Completar se permite desde el inicio e inasistencia desde el fin.
21. **¿Cómo carga FullCalendar?** Su evento `datesSet` entrega el rango de la vista. React solicita todas las páginas de ese rango y cancela consultas obsoletas.
22. **¿Cómo se calculan los indicadores?** MongoDB cuenta programadas, agrupa las citas no canceladas por servicio y agrupa las completadas por cliente, en el período y tenant autenticados.
23. **¿Qué evidencia hay de SDD?** El commit `65a56c8` contiene propuesta, diseño, tareas y especificaciones antes de los commits de backend y frontend. HU-026 une regla, código y prueba.
24. **¿Dónde se ve SOLID?** En la separación de responsabilidades y los repositorios inyectados por constructor. Servicios como el de citas aún importan constantes de modelos y tienen acoplamiento que puede describirse.
25. **¿Qué se probó y cuáles son los límites?** La suite usa MongoDB temporal y el recorrido Chrome cubre la operación principal con datos de prueba. El mutex es por proceso, el panel llega a 366 días y los avisos fallidos se registran sin reenvío automático. Consulta la [verificación final](VERIFICACION_FINAL.md).

## Archivos para estudiar

| Archivo | Funciones y relación que debes poder explicar |
|---|---|
| [frontend/src/services/api.js](../frontend/src/services/api.js) | `request` envía cookies y traduce errores. `getIdempotentAttempt` conserva la clave al reintentar la misma reserva. |
| [frontend/src/pages/BookingWizardPage.jsx](../frontend/src/pages/BookingWizardPage.jsx) | `loadSlots` y `handleConfirm` conectan selección de turno y alta con la API. La validación decisiva ocurre en el backend. |
| [frontend/src/pages/AgendaPage.jsx](../frontend/src/pages/AgendaPage.jsx) | `handleDatesSet` actualiza rango. Delega paginación y zona a `calendar.js`. |
| [backend/src/routes/apiRoutes.js](../backend/src/routes/apiRoutes.js) | `createApiRouter` combina autenticación, guardia de tenant, permisos y controllers. |
| [backend/src/controllers/AppointmentController.js](../backend/src/controllers/AppointmentController.js) | `create`, `reschedule` y `transitionStatus` adaptan HTTP y delegan decisiones al servicio. |
| [backend/src/services/AppointmentService.js](../backend/src/services/AppointmentService.js) | `assertBookableInterval`, `create`, `reschedule` y `transitionStatus`. Explica el orden de validación, mutex, escritura y aviso. |
| [backend/src/services/AvailabilityService.js](../backend/src/services/AvailabilityService.js) | `getAvailableSlots` combina jornadas y ausencias con citas obtenidas del repositorio. En reprogramación usa la duración pactada. |
| [backend/src/repositories/AppointmentRepository.js](../backend/src/repositories/AppointmentRepository.js) | `findOverlappingForProfessional` traduce la condición semiabierta a MongoDB. `findByIdempotencyKey` busca la repetición en el tenant. |
| [backend/src/repositories/BaseTenantRepository.js](../backend/src/repositories/BaseTenantRepository.js) | `scopedFilter`, `findPaginated` y `aggregate` preservan el filtro por organización. |
| [backend/src/services/AuthService.js](../backend/src/services/AuthService.js) | `login`, `authenticate` y `logout`. Explica firma, cuenta activa, expiración y versión de sesión. |
| [backend/src/policies/AuthorizationPolicy.js](../backend/src/policies/AuthorizationPolicy.js) | `getPermissionsForRole`, `authorize` y `authorizeAny` aplican permisos persistidos en rutas y servicios. |
| [backend/src/services/DashboardService.js](../backend/src/services/DashboardService.js) | `getSummary` reúne agregaciones MongoDB y completa días sin registros antes de responder a React. |
| [backend/src/container.js](../backend/src/container.js) | `buildContainer` conecta repositorios, servicios y controllers mediante inyección de constructor y comparte el mutex. |
| [backend/src/tests/api.test.js](../backend/src/tests/api.test.js) | Inicializa su MongoDB temporal y comprueba los contratos HTTP. Ubica los casos de reserva, aislamiento e indicadores. |
| [openspec/specs/availability-scheduling/spec.md](../openspec/specs/availability-scheduling/spec.md) | HU-026 y escenarios de conflicto y límites. Señala el vínculo con `AppointmentService` y la prueba de concurrencia. |
