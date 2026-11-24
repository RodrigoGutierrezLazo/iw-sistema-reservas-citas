# Spec: Notificaciones Internas y Avisos Visuales

Trazabilidad: `HU-051`, `HU-052`, `RC-02`, `S-11`.

## Requisitos
- Toda creación, confirmación, reprogramación o cancelación persistida genera automáticamente una notificación interna (`Notification`) dirigida a las cuentas vinculadas al cliente y al profesional (si aplica) dentro del mismo `tenantId`.
- Cada usuario autenticado consulta únicamente sus propias notificaciones (`recipientUserUuid === req.auth.userUuid`), puede marcar una o todas como leídas.
- Retroalimentación inmediata en interfaz mediante `react-toastify` y confirmaciones críticas mediante `SweetAlert2`.

## Escenarios Clave
- **Dado que** recepción reprograma la cita de un cliente autenticado **Cuando** el cliente inicia sesión después **Entonces** visualiza la notificación persistente en su bandeja de avisos con fecha y nuevo horario.
