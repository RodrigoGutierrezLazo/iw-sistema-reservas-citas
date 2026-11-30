import { asyncHandler } from '../utils/asyncHandler.js';

export class AppointmentController {
  constructor(appointmentService) {
    this.appointmentService = appointmentService;
  }

  list = asyncHandler(async (req, res) => {
    const data = await this.appointmentService.list(req.auth, req.query);
    res.status(200).json({ status: 'ok', data: data.items, pagination: data.pagination });
  });

  listFilterServices = asyncHandler(async (req, res) => {
    const data = await this.appointmentService.getFilterServices(req.auth);
    res.status(200).json({ status: 'ok', data });
  });

  getByUuid = asyncHandler(async (req, res) => {
    const data = await this.appointmentService.getByUuid(req.auth, req.params.uuid);
    res.status(200).json({ status: 'ok', data });
  });

  create = asyncHandler(async (req, res) => {
    const idempotencyKey = req.get('idempotency-key') || req.body?.idempotencyKey || null;
    const data = await this.appointmentService.create(req.auth, req.body || {}, { idempotencyKey });
    res.status(201).json({ status: 'ok', data });
  });

  updateDetails = asyncHandler(async (req, res) => {
    const data = await this.appointmentService.updateDetails(
      req.auth,
      req.params.uuid,
      req.body || {},
    );
    res.status(200).json({ status: 'ok', data });
  });

  reschedule = asyncHandler(async (req, res) => {
    const data = await this.appointmentService.reschedule(req.auth, req.params.uuid, req.body || {});
    res.status(200).json({ status: 'ok', data });
  });

  transitionStatus = asyncHandler(async (req, res) => {
    const data = await this.appointmentService.transitionStatus(
      req.auth,
      req.params.uuid,
      req.body || {},
    );
    res.status(200).json({ status: 'ok', data });
  });

  removeCancelled = asyncHandler(async (req, res) => {
    const data = await this.appointmentService.removeCancelled(req.auth, req.params.uuid);
    res.status(200).json({ status: 'ok', data });
  });
}
