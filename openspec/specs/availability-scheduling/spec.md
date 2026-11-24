# Spec: Disponibilidad, Jornadas y Prevención de Solapamientos

Trazabilidad: `HU-013`, `HU-014`, `HU-015`, `HU-026`, `RF-05`, `RF-07`, `RD-01`, `S-04`.

## Requisitos
- Cálculos temporales ejecutados con **Day.js** en la zona horaria IANA de la organización (`timezone`).
- Jornadas semanales configurables por día (`1..7`, hora inicio `<` hora fin) y bloqueos de ausencia con intervalo `[startAt, endAt)`.
- Regla matemática de conflicto en intervalos semiabiertos: `inicioA < finB && inicioB < finA`.
- Citas contiguas (`finA === inicioB`) son válidas. Citas en estado `cancelada` liberan su intervalo.
- Prohibido crear o reprogramar citas en el pasado respecto al reloj actual de la organización.
- Serialización concurrente mediante mutex por clave `${tenantId}:${professionalUuid}` más verificación atómica en repositorio (`409 Conflict`).

## Escenarios Clave
- **Dado que** el profesional tiene una cita de `09:00` a `09:45` **Cuando** dos usuarios intentan reservar simultáneamente el mismo horario de `09:30` a `10:15` **Entonces** una solicitud obtiene `201` (o `409` si solapa con la de `09:00–09:45`) y la segunda recibe `409 Conflict`.
- **Dado que** la cita existente termina a `09:45` **Cuando** se reserva de `09:45` a `10:15` dentro de la jornada **Entonces** la cita contigua se registra con éxito (`201`).
