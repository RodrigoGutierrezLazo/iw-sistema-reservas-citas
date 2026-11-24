import { asyncHandler } from '../utils/asyncHandler.js';

export class ServiceController {
  constructor(serviceCatalogService) {
    this.serviceCatalogService = serviceCatalogService;
  }

  list = asyncHandler(async (req, res) => {
    const includeInactive = req.query.includeInactive === 'true';
    const data = await this.serviceCatalogService.list(req.auth, { includeInactive });
    res.status(200).json({ status: 'ok', data });
  });

  getByUuid = asyncHandler(async (req, res) => {
    const data = await this.serviceCatalogService.getByUuid(req.auth, req.params.uuid);
    res.status(200).json({ status: 'ok', data });
  });

  create = asyncHandler(async (req, res) => {
    const data = await this.serviceCatalogService.create(req.auth, req.body || {});
    res.status(201).json({ status: 'ok', data });
  });

  update = asyncHandler(async (req, res) => {
    const data = await this.serviceCatalogService.update(req.auth, req.params.uuid, req.body || {});
    res.status(200).json({ status: 'ok', data });
  });

  setActive = asyncHandler(async (req, res) => {
    const data = await this.serviceCatalogService.setActive(
      req.auth,
      req.params.uuid,
      req.body?.active,
    );
    res.status(200).json({ status: 'ok', data });
  });
}
