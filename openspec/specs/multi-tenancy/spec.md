# Spec: Aislamiento Multiinquilino (SaaS)

Trazabilidad: `HU-046`, `HU-047`, `HU-059`, `RF-12`, `RNF-05`, `S-08`.

## Requisitos
- Cada organización (`Organization`) posee `uuid`, `slug`, `timezone` IANA y `currency`.
- Todas las entidades del negocio incluyen `tenantId` indexado y `uuid` público único.
- `BaseTenantRepository` exige `tenantId` explícito en todas las operaciones de lectura, conteo, agregación, creación, actualización y borrado.
- El `tenantId` efectivo proviene exclusivamente del contexto autenticado (`req.auth.tenantId`).
- Cualquier `tenantId` forjado en body, query o cabecera que difiera del token se rechaza con `403`.
- Toda referencia por `uuid` hacia otro inquilino responde `404` sin revelar existencia del recurso.

## Escenarios Clave
- **Dado que** un administrador de `clinica-aurora` consulta un UUID perteneciente a `barberia-nordica` **Cuando** solicita `GET /api/v1/appointments/:uuid` **Entonces** el repositorio filtra por `tenantId` y responde `404`.
- **Dado que** un usuario intenta crear una cita enviando `professionalUuid` de otro inquilino **Cuando** el servicio valida referencias **Entonces** rechaza la operación sin persistir datos cruzados.
