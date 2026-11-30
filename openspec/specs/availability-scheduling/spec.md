# Spec: Disponibilidad, Jornadas y Prevención de Solapamientos

Trazabilidad: `HU-013`, `HU-014`, `HU-015`, `HU-026`, `RF-05`, `RF-07`, `RD-01`, `S-04`.

## Requisitos
- Cálculos temporales ejecutados con **Day.js** en la zona horaria IANA de la organización (`timezone`).
- Jornadas semanales configurables por día (`1..7`, hora inicio `<` hora fin) y bloqueos de ausencia con intervalo `[startAt, endAt)`.
- Regla matemática de conflicto en intervalos semiabiertos: `inicioA < finB && inicioB < finA`.
- Citas contiguas (`finA === inicioB`) son válidas. Citas en estado `cancelada` liberan su intervalo.
- Prohibido crear o reprogramar citas en el pasado respecto al reloj actual de la organización.
- Un proceso de Express coordina reservas, jornadas y ausencias con el mismo mutex por `${tenantId}:${professionalUuid}`. El servicio vuelve a consultar solapamientos en MongoDB antes de escribir. Las reservas en procesos distintos requieren coordinación compartida.
- La duración completa debe caber en la jornada. Se admiten varios tramos por día, incluidos tramos contiguos. Si un cambio deja fuera una cita pendiente vigente o una ausencia se cruza con ella, devuelve `409 Conflict` y conserva la configuración anterior.

## Escenarios Clave
- **Dado que** el tramo `09:30–10:15` está libre **Cuando** dos usuarios solicitan ese mismo tramo en la misma instancia de Express **Entonces** una solicitud obtiene `201 Created` y la otra `409 Conflict`.
- **Dado que** la cita existente termina a `09:45` **Cuando** se reserva de `09:45` a `10:15` dentro de la jornada **Entonces** la cita contigua se registra con éxito (`201`).
