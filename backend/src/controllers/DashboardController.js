import { asyncHandler } from '../utils/asyncHandler.js';

export class DashboardController {
  constructor(dashboardService) {
    this.dashboardService = dashboardService;
  }

  getSummary = asyncHandler(async (req, res) => {
    const data = await this.dashboardService.getSummary(req.auth, {
      from: req.query.from,
      to: req.query.to,
    });
    res.status(200).json({ status: 'ok', data });
  });
}
