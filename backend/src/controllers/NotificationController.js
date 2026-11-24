import { asyncHandler } from '../utils/asyncHandler.js';

export class NotificationController {
  constructor(notificationService) {
    this.notificationService = notificationService;
  }

  listMine = asyncHandler(async (req, res) => {
    const data = await this.notificationService.listMine(req.auth);
    res.status(200).json({ status: 'ok', data });
  });

  markRead = asyncHandler(async (req, res) => {
    const data = await this.notificationService.markRead(req.auth, req.params.uuid);
    res.status(200).json({ status: 'ok', data });
  });

  markAllRead = asyncHandler(async (req, res) => {
    const data = await this.notificationService.markAllRead(req.auth);
    res.status(200).json({ status: 'ok', data });
  });
}
