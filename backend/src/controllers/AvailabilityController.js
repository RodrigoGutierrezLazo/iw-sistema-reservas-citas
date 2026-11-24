import { asyncHandler } from '../utils/asyncHandler.js';

export class AvailabilityController {
  constructor(availabilityService) {
    this.availabilityService = availabilityService;
  }

  getSlots = asyncHandler(async (req, res) => {
    const data = await this.availabilityService.getAvailableSlots(req.auth, {
      professionalUuid: req.query.professionalUuid,
      date: req.query.date,
      serviceUuid: req.query.serviceUuid,
      excludeAppointmentUuid: req.query.excludeAppointmentUuid || null,
    });
    res.status(200).json({ status: 'ok', data });
  });
}
