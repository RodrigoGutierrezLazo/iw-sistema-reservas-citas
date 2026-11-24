# Spec: Catálogos (Clientes, Profesionales y Servicios)

Trazabilidad: `HU-001`..`HU-012`, `RF-01`, `RF-02`, `RF-03`, `RC-01`, `S-01`, `S-02`, `S-03`.

## Requisitos
- **Clientes (`S-01`, `S-02`):** nombre obligatorio no vacío y al menos teléfono o correo electrónico válido (`Validator.js`). No se permite eliminar un cliente que tenga citas registradas (`409 Conflict`).
- **Profesionales (`S-01`, `S-02`):** nombre, especialidad, contacto, estado activo. No se permite desactivar un profesional si posee citas futuras en estado `programada` o `confirmada` (`409 Conflict`).
- **Servicios (`S-03`):** nombre obligatorio, duración entera positiva en minutos (`> 0`), costo numérico no negativo (`>= 0`). Desactivar un servicio preserva las citas existentes.

## Escenarios Clave
- **Dado que** un cliente tiene una cita histórica **Cuando** el administrador solicita `DELETE /api/v1/clients/:uuid` **Entonces** el sistema bloquea la eliminación con `409` preservando la integridad referencial.
