import { asyncHandler } from '../utils/asyncHandler.js';

export class ProfessionalController {
  constructor(professionalService) {
    this.professionalService = professionalService;
  }

  list = asyncHandler(async (req, res) => {
    const includeInactive = req.query.includeInactive === 'true';
    const data = await this.professionalService.list(req.auth, { includeInactive });
    res.status(200).json({ status: 'ok', data });
  });

  getByUuid = asyncHandler(async (req, res) => {
    const data = await this.professionalService.getByUuid(req.auth, req.params.uuid);
    res.status(200).json({ status: 'ok', data });
  });

  create = asyncHandler(async (req, res) => {
    const data = await this.professionalService.create(req.auth, req.body || {});
    res.status(201).json({ status: 'ok', data });
  });

  update = asyncHandler(async (req, res) => {
    const data = await this.professionalService.update(req.auth, req.params.uuid, req.body || {});
    res.status(200).json({ status: 'ok', data });
  });

  updateSchedules = asyncHandler(async (req, res) => {
    const data = await this.professionalService.updateSchedules(
      req.auth,
      req.params.uuid,
      req.body?.schedules,
    );
    res.status(200).json({ status: 'ok', data });
  });

  addAbsence = asyncHandler(async (req, res) => {
    const data = await this.professionalService.addAbsence(req.auth, req.params.uuid, req.body || {});
    res.status(201).json({ status: 'ok', data });
  });

  removeAbsence = asyncHandler(async (req, res) => {
    const data = await this.professionalService.removeAbsence(
      req.auth,
      req.params.uuid,
      req.params.absenceUuid,
    );
    res.status(200).json({ status: 'ok', data });
  });

  setActive = asyncHandler(async (req, res) => {
    const data = await this.professionalService.setActive(
      req.auth,
      req.params.uuid,
      req.body?.active,
    );
    res.status(200).json({ status: 'ok', data });
  });
}
