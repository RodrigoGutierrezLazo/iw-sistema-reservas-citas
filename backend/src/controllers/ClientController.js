import { asyncHandler } from '../utils/asyncHandler.js';

export class ClientController {
  constructor(clientService) {
    this.clientService = clientService;
  }

  list = asyncHandler(async (req, res) => {
    const data = await this.clientService.list(req.auth, req.query);
    res.status(200).json({ status: 'ok', data: data.items, pagination: data.pagination });
  });

  getByUuid = asyncHandler(async (req, res) => {
    const data = await this.clientService.getByUuid(req.auth, req.params.uuid);
    res.status(200).json({ status: 'ok', data });
  });

  create = asyncHandler(async (req, res) => {
    const data = await this.clientService.create(req.auth, req.body || {});
    res.status(201).json({ status: 'ok', data });
  });

  update = asyncHandler(async (req, res) => {
    const data = await this.clientService.update(req.auth, req.params.uuid, req.body || {});
    res.status(200).json({ status: 'ok', data });
  });

  remove = asyncHandler(async (req, res) => {
    const data = await this.clientService.delete(req.auth, req.params.uuid);
    res.status(200).json({ status: 'ok', data });
  });
}
