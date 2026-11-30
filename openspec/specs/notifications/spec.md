# Spec: Notificaciones Internas y Avisos Visuales

Trazabilidad: `HU-051`, `HU-052`, `RC-02`, `S-11`.

## Requisitos
- Tras guardar una creación, confirmación, reprogramación o cancelación, se intenta registrar un aviso interno (`Notification`) por cuenta vinculada dentro del mismo `tenantId`. Los demás cambios terminales también generan avisos.
- Si un destinatario falla, se conservan los otros avisos y la respuesta de la cita sigue indicando el resultado guardado. El fallo se registra en el servidor. La recuperación automática queda pendiente.
- Cada usuario autenticado consulta únicamente sus propias notificaciones (`recipientUserUuid === req.auth.userUuid`), puede marcar una o todas como leídas.
- Retroalimentación inmediata en interfaz mediante `react-toastify` y confirmaciones críticas mediante `SweetAlert2`.

## Escenarios Clave
- **Dado que** recepción reprograma la cita de un cliente autenticado **Cuando** el cliente inicia sesión después **Entonces** visualiza la notificación persistente en su bandeja de avisos con fecha y nuevo horario.
