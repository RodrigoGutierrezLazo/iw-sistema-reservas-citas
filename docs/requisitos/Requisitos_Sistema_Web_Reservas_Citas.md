# Requisitos del Sistema Web de Reservas de Citas

## 1. Alcance y fuentes

Especificación documental para una aplicación de reservas multiinquilino (SaaS), con clientes, profesionales, servicios, calendario, indicadores y control de acceso por roles (RBAC). El análisis corresponde al proyecto de citas de la carpeta Documentos. El contenido sobre AprendeOnline de la guía del repositorio no define el alcance de este proyecto.

Fuentes revisadas completas:

| Código | Archivo y localización | Uso |
|---|---|---|
| P1 | Proyecto - Sistema Web de Reservas de Citas.pdf, página 1 | Propósito, arquitectura y mínimos a–i |
| P2 | Mismo PDF, página 2 | Mínimos j–l, tecnologías, buenas prácticas y aceptación final |
| R1 | Rúbrica de evaluación historias de usuario y criterios de aceptación.pdf, página 1 | Criterios y pesos de evaluación |
| H1 | Guía Pedagógica y Práctica - Historias de Usuario y Gherkin.html, secciones 1, 2 y 4 | INVEST, campos, Gherkin y cuatro escenarios obligatorios |
| H2 | Práctica Calificada - Historias de Usuario y Criterios de Aceptación.html, Proyecto 2 y evaluación | Reserva en línea, notificaciones y gestión del especialista; entrega |
| X1 | Plantilla historias usuario y criterios de aceptación.xlsx, hoja Historias de Usuario, A1:I17 | Nueve columnas, cuatro escenarios por historia y bloques combinados |

Los documentos se usan como fuentes de requisitos y criterios de elaboración. Sus ejemplos de Mercado Libre y finanzas no son funcionalidades del sistema de citas. Sus instrucciones de entrega no autorizan enviar archivos al aula virtual.

### Clasificación

- **Explícito:** obligación que aparece en el PDF del proyecto.
- **Derivado:** comportamiento necesario o política propuesta para hacer verificable la obligación; no es una cita textual del PDF.
- **Complementario HTML:** alcance mencionado en la práctica del proyecto 2, separado del mínimo del PDF.
- **Recomendación técnica:** opción recomendada, sin convertir una biblioteca concreta en obligación cuando el texto no lo hace.
- **Supuesto S-xx:** decisión operativa propuesta y visible. Los escenarios que la usan deben ajustarse si el equipo acuerda otra política.

No se ha auditado ni modificado la implementación del repositorio. Los escenarios son especificaciones de aceptación, no pruebas ejecutadas contra una aplicación.

## 2. Catálogo y trazabilidad de requisitos

Las historias funcionales se separan por objetivo de usuario. Las obligaciones de arquitectura, calidad y proceso se conservan como requisitos técnicos y, cuando corresponde, como historias habilitadoras identificadas en el índice. No se presenta una decisión tecnológica como necesidad de un cliente final.

| ID | Tipo | Requisito verificable | Fuente | Naturaleza | Historias |
|---|---|---|---|---|---|
| RF-01 | Funcional | CRUD completo de clientes: crear, consultar, actualizar y eliminar. | P1 a | Explícito | HU-001, HU-002, HU-003, HU-004 |
| RF-02 | Funcional | Gestionar empleados o profesionales responsables de atención. | P1 b | Explícito | HU-005, HU-006, HU-007, HU-008 |
| RF-03 | Funcional | Gestionar servicios incluyendo duración y costo. | P1 c | Explícito | HU-009, HU-010, HU-011, HU-012 |
| RF-04 | Funcional | Registrar, consultar, modificar, cancelar y reprogramar citas. | P1 descripción y d | Explícito | HU-016, HU-017, HU-018, HU-019, HU-020, HU-021, HU-024, HU-025 |
| RF-05 | Funcional | Consultar disponibilidad de horarios por empleado y fecha. | P1 e | Explícito | HU-013, HU-014, HU-015 |
| RF-06 | Funcional | Calendario interactivo con vistas diaria, semanal y mensual. | P1 f | Explícito | HU-027, HU-028, HU-029, HU-030 |
| RF-07 | Regla de negocio | Evitar reservas duplicadas y conflictos para el mismo empleado y horario. | P1 g y descripción | Explícito | HU-026 |
| RF-08 | Funcional | Mostrar estados programada, confirmada, completada, cancelada y no asistió. | P1 h | Explícito | HU-018, HU-021, HU-023, HU-031, HU-032, HU-033 |
| RF-09 | Seguridad funcional | RBAC con perfiles y permisos específicos: crear, leer, actualizar y eliminar citas, gestionar empleados y acceder al panel, entre otros. Cada usuario accede solo a recursos autorizados. | P1 i; P2 cierre | Explícito | HU-022, HU-023, HU-024, HU-025, HU-030, HU-041, HU-042, HU-043, HU-044, HU-045 |
| RF-10 | Funcional | Buscar y filtrar citas por cliente, empleado, servicio o rango de fechas. | P2 j | Explícito | HU-034, HU-035, HU-036, HU-037 |
| RF-11 | Funcional | Panel con número de citas programadas, servicios más solicitados y clientes frecuentes. | P2 k | Explícito | HU-038, HU-039, HU-040 |
| RF-12 | SaaS | Múltiples organizaciones utilizan una misma instancia de forma aislada y segura. | P1 propósito; P2 cierre | Explícito | HU-046, HU-047 |
| RF-13 | Calidad funcional | Validar los datos ingresados. | P2 l | Explícito | HU-048 |
| RF-14 | Calidad funcional | Gestionar adecuadamente los errores del sistema. | P2 l | Explícito | HU-049 |
| RNF-01 | Usabilidad | Interfaz moderna, intuitiva y responsiva para administrar el proceso de reservas. | P1 descripción; P2 cierre | Explícito | HU-050 |
| RNF-02 | Arquitectura | Arquitectura cliente-servidor. El frontend consume correctamente una API REST desarrollada con Node.js y Express. | P1 arquitectura; P2 cierre | Explícito | HU-054 |
| RNF-03 | Persistencia | Almacenar y recuperar la información mediante SQLite. | P1 arquitectura; P2 cierre | Explícito | HU-053 |
| RNF-04 | Seguridad técnica | Seguridad por defecto y validación de permisos en cada capa de servicio. | P2 buenas prácticas | Explícito | HU-045, HU-056 |
| RNF-05 | Seguridad técnica | Aislamiento de datos por inquilino en el nivel de repositorio, en lectura y escritura. | P2 buenas prácticas | Explícito | HU-047 |
| RNF-06 | Arquitectura | Arquitectura Controller–Service–Repository y políticas de autorización centralizadas en servicios mediante middlewares. | P2 buenas prácticas | Explícito | HU-055, HU-056 |
| RNF-07 | Mantenibilidad | Aplicar principios SOLID. | P2 buenas prácticas | Explícito | HU-057 |
| RNF-08 | Aceptación del producto | Sistema completamente funcional que evidencie SaaS y RBAC en el proceso completo. | P2 cierre | Explícito | HU-059 |
| RNF-09 | Calidad | Administración eficiente, confiable y escalable de reservas. La fuente no fija tiempos, carga o disponibilidad porcentual. | P2 cierre | Explícito cualitativo | HU-053, HU-059 |
| RP-01 | Proceso | Seguir el enfoque Software-Driven Development (SDD), denominación textual del documento, usando OpenCode y Visual Studio Code. | P1 arquitectura | Explícito | HU-058 |
| RD-01 | Disponibilidad | Definir jornadas y ausencias que permitan calcular disponibilidad verificable. | Derivado de P1 e y g | Derivado propuesto | HU-013, HU-014 |
| RD-02 | Seguridad funcional | Disponer de eliminación de citas controlada por permiso; la política de qué citas se eliminan se propone en S-06. | Derivado de P1 i | Derivado del ejemplo RBAC | HU-022 |
| RD-03 | Identidad | Autenticar cuentas y gestionar sesiones para asociar usuario, rol y organización. | Derivado de P1 i y P2 recomendaciones k | Derivado necesario | HU-041, HU-042 |
| RC-01 | Complementario | Selección de servicios y reserva en línea con consulta y gestión de reservas propias. | H2 Proyecto 2 | Complementario HTML | HU-010, HU-017, HU-023, HU-024, HU-025 |
| RC-02 | Complementario | Notificaciones automáticas sobre reservas. Canal, eventos y entrega se delimitan en S-11. | H2 Proyecto 2 | Complementario HTML | HU-051, HU-052 |
| RC-03 | Complementario | Gestión de citas del especialista mediante agenda propia y registro de atención. | H2 Proyecto 2 | Complementario HTML | HU-030, HU-032, HU-033 |

## 3. Tecnologías recomendadas y restricciones obligatorias

P2 introduce esta lista como recomendaciones. Node.js, Express y SQLite sí son obligatorios porque P1 los prescribe expresamente. La capacidad REST, el aislamiento y RBAC siguen siendo obligatorios aunque una biblioteca recomendada sea sustituida. No requieren historias independientes por cada biblioteca.

| ID | Tecnología | Aplicación |
|---|---|---|
| RT-01 | HTML5, CSS3 y JavaScript ES2023 | Frontend |
| RT-02 | Node.js y Express | También obligatorios por P1, cubiertos en RNF-02 |
| RT-03 | SQLite | También obligatorio por P1, cubierto en RNF-03 |
| RT-04 | Vite | Herramienta de desarrollo |
| RT-05 | FullCalendar | Calendario interactivo |
| RT-06 | Day.js | Manejo de fechas |
| RT-07 | SweetAlert2 | Alertas y confirmaciones |
| RT-08 | Toastify | Notificaciones visuales |
| RT-09 | Validator.js | Validaciones |
| RT-10 | UUID | Identificadores |
| RT-11 | JWT y express-jwt o passport-jwt | Autenticación, sesiones y protección de rutas |
| RT-12 | tenantId y middleware por organización | Implementación sugerida del aislamiento multiinquilino |

## 4. Reglas propuestas y decisiones pendientes de ratificación

Estas decisiones completan vacíos de las fuentes para producir criterios objetivos. Los ejemplos numéricos en escenarios son datos de prueba, no límites generales del producto.

### S-01. Datos mínimos

Para clientes y profesionales: nombre no vacío y al menos teléfono o correo válido. Correo opcional si hay teléfono. No se impone unicidad de nombres ni se inventan DNI u otros documentos obligatorios.

### S-02. Retiro e integridad

Clientes sin citas pueden eliminarse. Con cualquier historial, se bloquea su eliminación. Profesionales se desactivan y requieren resolver primero citas futuras pendientes. Servicios se desactivan conservando reservas existentes. El PDF no prescribe eliminación física o lógica de empleados y servicios.

### S-03. Servicios y reserva

Duración entera positiva en minutos y costo numérico no negativo. Un servicio, un cliente y un profesional por cita. Se conserva duración y costo acordados en la cita; editar el catálogo no altera reservas anteriores. La moneda debe definirla la organización, no se presupone una divisa del PDF.

### S-04. Tiempo y disponibilidad

Zona horaria única configurada para cada organización; no está fijada por la fuente. Pruebas usan hora local de esa organización. Intervalos [inicio, fin): se solapan si inicioA < finB e inicioB < finA. Citas contiguas son válidas. Duración completa dentro de jornada y fuera de ausencias. Estados no cancelados ocupan su intervalo; canceladas lo liberan. No se crean reservas en el pasado. Semana de lunes a domingo y rango de fechas por inicio de cita, inclusivo en días. No se fija paso del selector ni duración máxima.

### S-05. Cuentas y permisos

Se propone una cuenta activa vinculada a una organización y un rol; perfiles cliente y profesional se vinculan a su ficha. Cuentas iniciales pueden aprovisionarse para demostración, sin exigir registro público. Autorización se reevalúa con permisos vigentes en cada solicitud y se deniega por defecto. Se impide retirar al último administrador. Duración de sesión configurable, aún por acordar. Cierre invalida esa sesión. Matriz inicial propuesta abajo.

### S-06. Ciclo de vida

Alta en programada. Programada pasa a confirmada, completada, cancelada o no asistió; confirmada pasa a completada, cancelada o no asistió. Completada y no asistió son terminales; cancelada es terminal salvo eliminación autorizada. Completar desde el inicio y no asistió desde el fin. Solo programadas/confirmadas se editan o reprograman. Cliente puede cancelar o reprogramar solo antes del inicio, sin ventana adicional ni penalidad inventada. Recepción gestiona pendientes. Repetir confirmación o cancelación no duplica efectos. Administrador puede eliminar una cancelada por error. No se contempla restauración automática.

### S-07. Indicadores

Período explícito de fechas por inicio local de cita. Programadas cuenta únicamente ese estado. Servicios más solicitados cuenta citas no canceladas, agrupadas por servicio. Clientes frecuentes cuenta completadas, agrupadas por cliente. Orden descendente por cantidad y desempate por nombre e ID. Estas fórmulas no están definidas en el PDF y deben ratificarse.

### S-08. Contexto de organización

La organización se obtiene del contexto autenticado, no de un identificador libre del cliente. tenantId contradictorio se rechaza; referencias relacionadas deben pertenecer al mismo inquilino. Respuestas ajenas no revelan existencia ni contenido del recurso.

### S-09. Fallos y reintentos

Se propone identificar cada solicitud de creación para recuperar un resultado tras pérdida de respuesta sin duplicarlo. Se preservan datos válidos del formulario y no se muestran detalles técnicos sensibles. Reprogramación atómica: cambia todo o conserva todo.

### S-10. Responsividad

Tamaños 1366×768, 390×844 y ancho 320 px son ejemplos de aceptación propuestos; no dimensiones exigidas por el PDF. Se verifican reserva, consulta, calendario, formularios y mensajes en pantallas pequeñas y grandes.

### S-11. Notificaciones

Se propone bandeja interna persistente y aviso visible al crear, reprogramar o cancelar; un aviso por evento y destinatario, solo después de persistir el cambio. El HTML no define canal. Correo, SMS, WhatsApp, recordatorios programados y tiempo máximo de entrega no son obligatorios establecidos. Toastify puede mostrar avisos, pero por sí solo no entrega notificaciones fuera de sesión. Esta propuesta permite recuperar avisos al volver a entrar.

### Matriz inicial de permisos propuesta (S-05)

La fuente da ejemplos de perfiles, pero no asigna una matriz exacta. Esta matriz es una configuración inicial, modificable mediante la política central. Cualquier permiso sigue limitado a la organización y a los recursos propios cuando corresponda.

| Operación | Administrador | Recepcionista | Profesional | Cliente |
|---|---|---|---|---|
| Crear, leer y actualizar clientes | Sí | Sí | Solo datos necesarios de clientes de sus citas | Solo identidad asociada para su reserva |
| Eliminar clientes | Sí, sujeto a historial | No | No | No |
| Gestionar empleados y servicios | Sí | Lectura | Lectura necesaria para su agenda | Catálogo activo al reservar |
| Definir jornadas y ausencias | Sí | No | No | No |
| Crear citas | Sí | Sí | No | Propias |
| Consultar citas y calendario | Organización | Organización | Asignadas a él | Propias |
| Modificar cliente o servicio de cita | Sí | Sí | No | No |
| Reprogramar y cancelar pendientes | Sí | Sí | No | Propias antes del inicio |
| Confirmar citas | Sí | Sí | No | No |
| Completar o marcar no asistió | Sí | No | Asignadas a él | No |
| Eliminar citas canceladas por error | Sí | No | No | No |
| Buscar y filtrar agenda de organización | Sí | Sí | Solo agenda propia | Solo consultas propias |
| Ver panel | Sí | No inicialmente | No | No |
| Asignar roles y definir permisos | Sí | No | No | No |
| Leer avisos de cliente | No por defecto | No | No | Propios |

**Dependencias de datos:** una reserva necesita cliente, profesional, servicio y disponibilidad preparados. Esto no obliga a desarrollar todo en el mismo sprint: cada historia puede probarse con datos de preparación. Roles, organización y sesión son precondiciones compartidas. Independencia INVEST significa minimizar acoplamiento funcional, no ignorar relaciones del dominio.

## 5. Modelo de información mínimo derivado

No impone nombres físicos de tablas salvo SQLite como almacenamiento. `tenantId` es la estrategia sugerida por P2; se requiere aislamiento efectivo con independencia del nombre usado.

| Entidad | Información mínima propuesta | Relación y regla |
|---|---|---|
| Organización | ID, nombre, zona horaria configurada | Contexto de separación de datos |
| Cuenta | ID, organización, identidad de acceso, estado, rol | Profesional/cliente vinculado a ficha cuando corresponda |
| Rol y permiso | Perfil, operación autorizada, alcance | Políticas centrales; denegación por defecto |
| Cliente | ID, organización, nombre, contacto | Una persona puede tener varias citas |
| Profesional | ID, organización, nombre, contacto, activo | Tiene jornadas, ausencias y citas |
| Servicio | ID, organización, nombre, duración, costo, activo | Duración positiva; costo no negativo |
| Jornada/ausencia | ID, organización, profesional, fecha o regla temporal, inicio, fin | Intervalos de disponibilidad y exclusión |
| Cita | ID, organización, cliente, profesional, servicio, inicio, fin, duración y costo acordados, estado | Referencias del mismo inquilino; sin solapamiento del profesional |
| Notificación | ID, organización, destinatario, cita, evento, contenido, lectura | Extensión H2/S-11; un aviso por evento y destinatario |

Credenciales y sesiones deben almacenarse o manejarse sin exponer secretos al cliente. La fuente no exige entidades de facturación, pagos o suscripciones SaaS. No se deriva una pasarela de pagos del costo de un servicio.

## 6. Criterios de evaluación documental

| ID | Criterio | Peso | Evidencia preparada y verificación |
|---|---|---|---|
| EV-01 | Sintaxis y estructura Gherkin | 40% | Cada escenario tiene contexto Dado que, acción Cuando y resultado Entonces. Se separan éxito, alternativa, error y borde por historia. |
| EV-02 | Coherencia y valor de negocio | 35% | Rol específico, funcionalidad delimitada y beneficio en columnas B–D. Índice vincula historias con requisitos y supuestos. |
| EV-03 | Completitud y plantilla | 25% | Se preservan las nueve columnas de X1 y se amplían bloques de cuatro escenarios con los nueve campos lógicos completos. |
| EV-04 | Entrega oportuna por equipo | Incluida en EV-03 | Representante debe subir el archivo al buzón oficial en Consignas de Evaluación, Semana 05, antes del plazo del aula virtual. Plazo y equipo no aparecen en los archivos: pendientes de comprobar por el representante. |
| EV-05 | Calidad INVEST | Guía H1 | Objetivos delimitados, negociables y valiosos; precondiciones preparables, alcance estimable y pequeño; criterios comprobables. Estimaciones y selección por sprint corresponden al equipo. |

La rúbrica califica de 0 a 3 por criterio. La media ponderada sería `(Gherkin × 0.40) + (Coherencia × 0.35) + (Completitud × 0.25)`, en escala 0–3. No se asigna una nota ni se afirma haber cumplido la entrega oportuna: corresponden al docente y al representante.

## 7. Condiciones transversales de aceptación

1. Toda lectura, búsqueda, calendario, indicador y escritura se restringe a organización y permisos vigentes. Se prueba tanto por interfaz como por solicitudes directas.
2. Las referencias de una cita pertenecen al mismo inquilino. No puede alterarse el contexto confiando en datos enviados por el navegador.
3. Disponibilidad y no solapamiento se verifican otra vez al guardar. Dos solicitudes concurrentes para el mismo turno producen una sola reserva.
4. Crear, editar, cancelar o reprogramar actualiza las consultas posteriores. Un fallo de persistencia no se anuncia como éxito.
5. Estados y reglas de tiempo se aplican según S-04 y S-06. No se inventan restricciones como cancelación con 24 horas de anticipación.
6. Los indicadores se reconcilian con citas del período y organización, usando las definiciones S-07. Cero real y error de carga son estados diferentes.
7. La interfaz permite completar las operaciones en móvil y escritorio, con mensajes visibles y controles utilizables. Se comprueban fechas de fin de mes, cambio de año y año bisiesto.
8. Se demuestra el sistema con al menos dos organizaciones y los cuatro perfiles propuestos. El PDF no especifica un límite máximo de organizaciones.
9. La eficiencia y escalabilidad de P2 son cualitativas. Antes de afirmar un objetivo de rendimiento se debe acordar carga de usuarios, volumen de citas, percentil de latencia y entorno de medición. No se inventa un SLA.
10. Arquitectura y SOLID requieren revisión de código además de pruebas de comportamiento. Este documento no certifica su implementación.

### Evidencia concreta de SOLID (RNF-07)

| Principio | Evidencia de aceptación técnica |
|---|---|
| Responsabilidad única | Controladores traducen HTTP, servicios deciden reglas y repositorios persisten; la misma clase no mezcla las tres responsabilidades. |
| Abierto/cerrado | Una variación de proveedor o política se incorpora mediante un contrato o extensión, sin duplicar o reescribir el flujo central de reservas. |
| Sustitución de Liskov | Implementaciones intercambiables del repositorio pasan el mismo contrato de resultados, errores y aislamiento de organización. |
| Segregación de interfaces | Cada consumidor depende solo de las operaciones que necesita; una consulta no obliga a implementar funciones administrativas ajenas. |
| Inversión de dependencias | Las reglas de negocio dependen de contratos de persistencia y autorización; es posible sustituir infraestructura en pruebas sin modificar esas reglas. |

## 8. Índice completo de historias de usuario

La hoja mantiene el formato oficial: A–D combinadas por historia; E–I con cuatro filas de escenarios. Las filas separadoras son deliberadas y no representan campos pendientes. Cada historia tiene exactamente cuatro escenarios; además, las condiciones transversales amplían la revisión del sistema.

**Total: 59 historias y 236 escenarios.**

| Historia | Objetivo | Tipo | Requisitos | Supuestos | Filas Excel |
|---|---|---|---|---|---|
| HU-001 | Registrar clientes | Funcional | RF-01 | S-01 | 4–7 |
| HU-002 | Consultar clientes | Funcional | RF-01 | Reglas transversales | 9–12 |
| HU-003 | Actualizar clientes | Funcional | RF-01 | S-01 | 14–17 |
| HU-004 | Eliminar clientes | Funcional | RF-01 | S-02 | 19–22 |
| HU-005 | Registrar profesionales | Funcional | RF-02 | S-01 | 24–27 |
| HU-006 | Consultar profesionales | Funcional | RF-02 | S-02 | 29–32 |
| HU-007 | Actualizar profesionales | Funcional | RF-02 | S-01 | 34–37 |
| HU-008 | Retirar profesionales | Funcional | RF-02 | S-02 | 39–42 |
| HU-009 | Registrar servicios | Funcional | RF-03 | S-03 | 44–47 |
| HU-010 | Consultar y seleccionar servicios | Funcional | RF-03, RC-01 | S-02 S-03 | 49–52 |
| HU-011 | Actualizar servicios | Funcional | RF-03 | S-03 | 54–57 |
| HU-012 | Retirar servicios | Funcional | RF-03 | S-02 S-03 | 59–62 |
| HU-013 | Definir horarios de atención | Funcional | RD-01, RF-05 | S-04 | 64–67 |
| HU-014 | Bloquear ausencias | Funcional | RD-01, RF-05 | S-04 | 69–72 |
| HU-015 | Consultar disponibilidad | Funcional | RF-05 | S-04 | 74–77 |
| HU-016 | Registrar citas en recepción | Funcional | RF-04 | S-03 S-04 | 79–82 |
| HU-017 | Reservar en línea | Funcional | RC-01, RF-04 | S-05 | 84–87 |
| HU-018 | Consultar detalle de citas | Funcional | RF-04, RF-08 | S-03 S-06 | 89–92 |
| HU-019 | Modificar datos de una cita | Funcional | RF-04 | S-03 S-06 | 94–97 |
| HU-020 | Reprogramar citas | Funcional | RF-04 | S-06 | 99–102 |
| HU-021 | Cancelar citas | Funcional | RF-04, RF-08 | S-06 | 104–107 |
| HU-022 | Eliminar una cita registrada por error | Funcional | RD-02, RF-09 | S-06 | 109–112 |
| HU-023 | Consultar mis citas | Funcional | RC-01, RF-08, RF-09 | S-05 | 114–117 |
| HU-024 | Reprogramar mi cita | Funcional | RC-01, RF-04, RF-09 | S-05 S-06 | 119–122 |
| HU-025 | Cancelar mi cita | Funcional | RC-01, RF-04, RF-09 | S-05 S-06 | 124–127 |
| HU-026 | Evitar reservas en conflicto | Funcional | RF-07 | S-04 | 129–132 |
| HU-027 | Consultar agenda diaria | Funcional | RF-06 | Reglas transversales | 134–137 |
| HU-028 | Consultar agenda semanal | Funcional | RF-06 | S-04 | 139–142 |
| HU-029 | Consultar agenda mensual | Funcional | RF-06 | S-04 | 144–147 |
| HU-030 | Consultar agenda del especialista | Funcional | RC-03, RF-06, RF-09 | S-05 | 149–152 |
| HU-031 | Confirmar citas | Funcional | RF-08 | S-06 | 154–157 |
| HU-032 | Completar atenciones | Funcional | RF-08, RC-03 | S-05 S-06 | 159–162 |
| HU-033 | Registrar inasistencias | Funcional | RF-08, RC-03 | S-06 | 164–167 |
| HU-034 | Buscar citas por cliente | Funcional | RF-10 | Reglas transversales | 169–172 |
| HU-035 | Filtrar citas por profesional | Funcional | RF-10 | Reglas transversales | 174–177 |
| HU-036 | Filtrar citas por servicio | Funcional | RF-10 | S-02 | 179–182 |
| HU-037 | Filtrar por fechas y combinar criterios | Funcional | RF-10 | S-04 | 184–187 |
| HU-038 | Contar citas programadas | Funcional | RF-11 | S-07 | 189–192 |
| HU-039 | Consultar servicios más solicitados | Funcional | RF-11 | S-07 | 194–197 |
| HU-040 | Consultar clientes frecuentes | Funcional | RF-11 | S-07 | 199–202 |
| HU-041 | Iniciar sesión | Funcional | RD-03, RF-09 | S-05 | 204–207 |
| HU-042 | Cerrar y caducar sesiones | Funcional | RD-03, RF-09 | S-05 | 209–212 |
| HU-043 | Asignar perfiles de acceso | Funcional | RF-09 | S-05 | 214–217 |
| HU-044 | Definir permisos por perfil | Funcional | RF-09 | S-05 | 219–222 |
| HU-045 | Aplicar permisos a cada operación | Funcional | RF-09, RNF-04 | S-05 | 224–227 |
| HU-046 | Separar organizaciones en la misma aplicación | Funcional | RF-12 | Reglas transversales | 229–232 |
| HU-047 | Impedir acceso cruzado entre organizaciones | Funcional | RF-12, RNF-05 | S-08 | 234–237 |
| HU-048 | Validar formularios y solicitudes | Funcional | RF-13 | S-01 S-03 | 239–242 |
| HU-049 | Recibir errores recuperables | Funcional | RF-14 | S-09 | 244–247 |
| HU-050 | Usar la aplicación en móvil y escritorio | Funcional | RNF-01 | S-10 | 249–252 |
| HU-051 | Recibir notificaciones automáticas | Funcional | RC-02 | S-11 | 254–257 |
| HU-052 | Consultar mis notificaciones | Funcional | RC-02 | S-11 | 259–262 |
| HU-053 | Conservar datos entre sesiones | Funcional | RNF-03, RNF-09 | Reglas transversales | 264–267 |
| HU-054 | Consumir una API REST cliente-servidor | Habilitadora técnica | RNF-02 | Reglas transversales | 269–272 |
| HU-055 | Separar responsabilidades por capas | Habilitadora técnica | RNF-06 | Reglas transversales | 274–277 |
| HU-056 | Centralizar políticas de autorización | Habilitadora técnica | RNF-04, RNF-06 | S-05 | 279–282 |
| HU-057 | Mantener diseño conforme a SOLID | Habilitadora técnica | RNF-07 | Reglas transversales | 284–287 |
| HU-058 | Mantener especificaciones y evidencias SDD | Habilitadora de proceso | RP-01 | Reglas transversales | 289–292 |
| HU-059 | Verificar el proceso completo de reservas | Habilitadora de aceptación | RNF-08, RNF-09 | Reglas transversales | 294–297 |

### Enunciados completos

- **HU-001 — Registrar clientes:** Como recepcionista, quiero registrar un cliente de mi organización, para identificar a la persona atendida y asociarle sus reservas.
- **HU-002 — Consultar clientes:** Como recepcionista, quiero consultar el listado y la ficha de clientes, para recuperar los datos correctos antes de agendar.
- **HU-003 — Actualizar clientes:** Como recepcionista, quiero corregir los datos de un cliente, para mantener información de contacto vigente.
- **HU-004 — Eliminar clientes:** Como administrador de organización, quiero eliminar fichas de clientes sin reservas asociadas, para retirar registros que ya no se necesitan sin perder el historial de citas.
- **HU-005 — Registrar profesionales:** Como administrador de organización, quiero registrar un empleado o profesional, para disponer de responsables identificados para la atención.
- **HU-006 — Consultar profesionales:** Como recepcionista, quiero consultar los profesionales de mi organización, para elegir al responsable correcto para una cita.
- **HU-007 — Actualizar profesionales:** Como administrador de organización, quiero modificar los datos de un profesional, para mantener actualizado al responsable de las reservas.
- **HU-008 — Retirar profesionales:** Como administrador de organización, quiero retirar de futuras reservas a un profesional, para evitar asignaciones a personal que dejó de atender.
- **HU-009 — Registrar servicios:** Como administrador de organización, quiero crear servicios con duración y costo, para ofrecer atenciones con tiempo y precio definidos.
- **HU-010 — Consultar y seleccionar servicios:** Como cliente autenticado, quiero consultar y seleccionar un servicio ofrecido, para conocer el tiempo y costo de la atención antes de reservar.
- **HU-011 — Actualizar servicios:** Como administrador de organización, quiero modificar nombre, duración y costo de un servicio, para mantener vigente la oferta sin alterar reservas ya acordadas.
- **HU-012 — Retirar servicios:** Como administrador de organización, quiero desactivar un servicio, para evitar nuevas reservas de prestaciones que ya no se ofrecen.
- **HU-013 — Definir horarios de atención:** Como administrador de organización, quiero definir los intervalos de atención de un profesional, para publicar disponibilidad acorde con su jornada.
- **HU-014 — Bloquear ausencias:** Como administrador de organización, quiero bloquear intervalos de ausencia de un profesional, para impedir reservas durante descansos o indisponibilidad.
- **HU-015 — Consultar disponibilidad:** Como recepcionista, quiero consultar horarios por profesional, fecha y duración del servicio, para proponer horas que puedan atenderse sin conflictos.
- **HU-016 — Registrar citas en recepción:** Como recepcionista, quiero registrar una cita para un cliente, para asegurar un turno de atención con servicio y profesional definidos.
- **HU-017 — Reservar en línea:** Como cliente autenticado, quiero reservar una cita para mí desde la web, para obtener un turno sin intervención de recepción.
- **HU-018 — Consultar detalle de citas:** Como recepcionista, quiero abrir el detalle de una reserva, para comprobar a quién atender, cuándo y en qué estado está la cita.
- **HU-019 — Modificar datos de una cita:** Como recepcionista, quiero corregir el cliente o servicio de una cita pendiente, para ajustar una reserva sin crear un registro duplicado.
- **HU-020 — Reprogramar citas:** Como recepcionista, quiero cambiar la fecha, hora o profesional de una cita pendiente, para atender cambios de disponibilidad conservando la reserva.
- **HU-021 — Cancelar citas:** Como recepcionista, quiero cancelar una reserva pendiente, para liberar el turno y conservar constancia de la cancelación.
- **HU-022 — Eliminar una cita registrada por error:** Como administrador de organización, quiero eliminar una cita cancelada registrada por error, para depurar registros erróneos mediante un permiso específico.
- **HU-023 — Consultar mis citas:** Como cliente autenticado, quiero consultar mis reservas y sus estados, para conocer mis próximas atenciones y mi historial.
- **HU-024 — Reprogramar mi cita:** Como cliente autenticado, quiero reprogramar una cita pendiente propia, para adaptar mi atención a un nuevo horario.
- **HU-025 — Cancelar mi cita:** Como cliente autenticado, quiero cancelar una cita pendiente propia, para liberar una atención a la que no podré asistir.
- **HU-026 — Evitar reservas en conflicto:** Como recepcionista, quiero que se rechacen citas solapadas de un mismo profesional, para evitar que dos clientes reciban el mismo turno.
- **HU-027 — Consultar agenda diaria:** Como recepcionista, quiero visualizar las citas de un día en un calendario interactivo, para organizar las atenciones de la jornada.
- **HU-028 — Consultar agenda semanal:** Como recepcionista, quiero visualizar una semana y navegar entre semanas, para distribuir la atención a lo largo de varios días.
- **HU-029 — Consultar agenda mensual:** Como recepcionista, quiero visualizar el mes y navegar entre meses, para anticipar la carga de reservas mensual.
- **HU-030 — Consultar agenda del especialista:** Como profesional autenticado, quiero visualizar las citas asignadas a mí, para preparar mis atenciones sin acceder a agendas ajenas.
- **HU-031 — Confirmar citas:** Como recepcionista, quiero marcar como confirmada una cita programada, para distinguir las atenciones ratificadas.
- **HU-032 — Completar atenciones:** Como profesional autenticado, quiero marcar una cita propia como completada, para registrar las atenciones realizadas.
- **HU-033 — Registrar inasistencias:** Como profesional autenticado, quiero marcar una cita propia como no asistió, para distinguir las ausencias de las atenciones realizadas.
- **HU-034 — Buscar citas por cliente:** Como recepcionista, quiero buscar las citas de un cliente, para localizar las reservas de la persona que solicita atención.
- **HU-035 — Filtrar citas por profesional:** Como recepcionista, quiero filtrar las citas de un empleado, para revisar la carga del responsable de atención.
- **HU-036 — Filtrar citas por servicio:** Como recepcionista, quiero filtrar las reservas de un servicio, para localizar la demanda de una prestación.
- **HU-037 — Filtrar por fechas y combinar criterios:** Como recepcionista, quiero combinar cliente, profesional, servicio y rango de fechas, para encontrar las reservas que cumplen todos los criterios solicitados.
- **HU-038 — Contar citas programadas:** Como administrador de organización, quiero ver el número de citas programadas de un período, para cuantificar las reservas pendientes de confirmación.
- **HU-039 — Consultar servicios más solicitados:** Como administrador de organización, quiero ver los servicios ordenados por cantidad de reservas, para identificar qué prestaciones concentran demanda.
- **HU-040 — Consultar clientes frecuentes:** Como administrador de organización, quiero ver clientes ordenados por atenciones completadas, para reconocer a quienes recurren con mayor frecuencia a la organización.
- **HU-041 — Iniciar sesión:** Como integrante de una organización, quiero autenticarme con mi cuenta de organización, para acceder a las operaciones permitidas a mi perfil.
- **HU-042 — Cerrar y caducar sesiones:** Como integrante autenticado de una organización, quiero finalizar mi sesión y volver a identificarme cuando caduque, para evitar operaciones con una sesión que ya no es válida.
- **HU-043 — Asignar perfiles de acceso:** Como administrador de organización, quiero asignar un rol a una cuenta de mi organización, para otorgar a cada persona las funciones que necesita.
- **HU-044 — Definir permisos por perfil:** Como administrador de organización, quiero definir permisos explícitos para los perfiles, para controlar quién crea, lee, actualiza o elimina citas y gestiona el negocio.
- **HU-045 — Aplicar permisos a cada operación:** Como administrador de organización, quiero que los permisos se apliquen también a solicitudes directas, para impedir que se eludan restricciones de la interfaz.
- **HU-046 — Separar organizaciones en la misma aplicación:** Como administrador de organización, quiero operar en un espacio de datos exclusivo dentro de la instancia saas, para administrar mi negocio sin mezclarlo con otros.
- **HU-047 — Impedir acceso cruzado entre organizaciones:** Como administrador de organización, quiero que se rechacen referencias y cambios dirigidos a otro inquilino, para proteger los datos de mi organización ante solicitudes manipuladas.
- **HU-048 — Validar formularios y solicitudes:** Como recepcionista, quiero recibir validaciones de datos antes de que se guarden, para evitar fichas y reservas con información inválida.
- **HU-049 — Recibir errores recuperables:** Como recepcionista, quiero comprender los errores y reintentar sin duplicar reservas, para continuar el trabajo sin asumir que una operación fallida se completó.
- **HU-050 — Usar la aplicación en móvil y escritorio:** Como cliente autenticado, quiero consultar y reservar desde distintos tamaños de pantalla, para completar mi reserva desde el dispositivo disponible.
- **HU-051 — Recibir notificaciones automáticas:** Como cliente autenticado, quiero recibir avisos automáticos al crear, reprogramar o cancelar mi cita, para conocer el estado vigente de mi reserva sin consultar a recepción.
- **HU-052 — Consultar mis notificaciones:** Como cliente autenticado, quiero consultar los avisos de mis citas, para recuperar cambios ocurridos mientras no estaba conectado.
- **HU-053 — Conservar datos entre sesiones:** Como administrador de organización, quiero recuperar los registros guardados después de reiniciar el sistema, para continuar la operación sin perder reservas ni configuraciones.
- **HU-054 — Consumir una API REST cliente-servidor:** Como responsable técnico del sistema, quiero integrar la interfaz con una api rest en node.js y express, para mantener las operaciones del negocio disponibles desde un cliente web.
- **HU-055 — Separar responsabilidades por capas:** Como mantenedor del sistema, quiero disponer de controller, service y repository con responsabilidades delimitadas, para cambiar una regla de reserva sin duplicarla entre rutas y acceso a datos.
- **HU-056 — Centralizar políticas de autorización:** Como responsable de seguridad del sistema, quiero mantener una política de permisos compartida por los servicios, para evitar resultados de autorización contradictorios entre operaciones.
- **HU-057 — Mantener diseño conforme a SOLID:** Como mantenedor del sistema, quiero disponer de componentes con responsabilidades e interfaces delimitadas, para modificar validaciones o persistencia con impacto localizado.
- **HU-058 — Mantener especificaciones y evidencias SDD:** Como integrante del equipo de desarrollo, quiero trazar requisitos, historias, implementación y pruebas usando el enfoque sdd indicado, para justificar que el producto construido corresponde a la especificación.
- **HU-059 — Verificar el proceso completo de reservas:** Como responsable de aceptación del sistema, quiero ejecutar una demostración integral con dos organizaciones y distintos roles, para comprobar que el sistema final es funcional y conserva aislamiento y permisos.


## 9. Cobertura de cada literal del proyecto

| Elemento de fuente | Cobertura |
|---|---|
| P1 a | RF-01, CRUD de clientes |
| P1 b | RF-02, gestión de profesionales |
| P1 c | RF-03, servicios con duración y costo |
| P1 d | RF-04, alta, edición, cancelación y reprogramación |
| P1 e | RF-05 y RD-01, disponibilidad y preparación de horarios |
| P1 f | RF-06, tres vistas del calendario |
| P1 g | RF-07, solapamientos y concurrencia |
| P1 h | RF-08, los cinco estados y consulta |
| P1 i | RF-09, RD-02 y RD-03, roles, permisos, eliminación y sesiones |
| P2 j | RF-10, cuatro filtros y combinación |
| P2 k | RF-11, los tres indicadores |
| P2 l | RF-13 y RF-14, validaciones y errores |
| P1 propósito SaaS | RF-12, separación por organización |
| P1 arquitectura y herramientas | RNF-02, RNF-03 y RP-01 |
| P2 recomendaciones a–l | RT-01 a RT-12 |
| P2 buenas prácticas | RNF-04 a RNF-07 |
| P2 aceptación final | RNF-01, RNF-08, RNF-09 y demostración de RF-09/RF-12 |
| H2 Proyecto 2 | RC-01 a RC-03 |
| R1 y H1 | EV-01 a EV-05 y cuatro escenarios por historia |

## 10. Alcance excluido y asuntos abiertos

No se exigen por estas fuentes: pagos en línea, facturación, cobro de suscripciones SaaS, expedientes clínicos, videollamadas, inventarios, múltiples sedes, lista de espera, citas recurrentes, reservas grupales, exportación PDF/Excel, integración con calendarios externos, registro público de organizaciones, recuperación de contraseña o mensajería SMS/WhatsApp. Pueden acordarse como ampliaciones, pero no se presentan como obligaciones documentales.

Debe ratificarse la matriz de permisos, los campos mínimos, moneda, zona horaria, horarios de atención, gestión de cuentas, políticas de eliminación y estados, fórmulas de indicadores y canal de notificación. Deben acordarse metas cuantitativas de rendimiento si se van a evaluar. La fecha y ruta concreta del buzón deben verificarse en el aula virtual.

El archivo Excel es una copia completada de la plantilla original. Los archivos fuente se conservan. La cobertura declarada corresponde a las obligaciones identificables en las cinco fuentes revisadas; no pretende enumerar ampliaciones ilimitadas ajenas a su alcance.
