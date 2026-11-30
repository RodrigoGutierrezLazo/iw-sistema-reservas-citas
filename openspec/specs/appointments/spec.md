# Spec: Gestión y Ciclo de Vida de Citas

Trazabilidad: `HU-016`..`HU-025`, `HU-027`..`HU-037`, `RF-04`, `RF-06`, `RF-08`, `RF-10`, `RC-01`, `RC-03`, `RD-02`, `S-06`, `S-09`.

## Requisitos
- Cada cita guarda `agreedDurationMinutes`, `agreedPrice` y `currency` al crearla. Editar el catálogo conserva esos valores. Cambiar el servicio de una cita pendiente vuelve a validar el intervalo y actualiza duración y precio acordados.
- Estados permitidos: `programada`, `confirmada`, `completada`, `cancelada`, `no_asistio`.
- Transiciones válidas (`S-06`):
  - `programada` → `confirmada | completada | cancelada | no_asistio`
  - `confirmada` → `completada | cancelada | no_asistio`
  - `completada`, `cancelada` y `no_asistio` son terminales (solo `admin` puede eliminar físicamente una `cancelada` por error).
- Reprogramar conserva UUID, duración y precio acordados. El servicio valida el destino antes de actualizar el documento de la cita. Si hay conflicto, conserva los datos originales.
- Se permite completar desde la hora de inicio y registrar inasistencia desde la hora de fin.
- Cliente autenticado solo crea, consulta, reprograma o cancela sus citas propias antes de la hora de inicio.
- Búsqueda y filtros combinados por texto de cliente, `professionalUuid`, `serviceUuid`, `status` y rango `from`/`to` con paginación.
- Vistas diaria, semanal y mensual mediante `FullCalendar`. Se consultan todas las páginas del intervalo visible en la zona de la organización.

## Escenarios Clave
- **Dado que** una cita está en estado `completada` **Cuando** se solicita cambiarla a `cancelada` **Entonces** el servicio rechaza la transición con `409 Conflict`.
