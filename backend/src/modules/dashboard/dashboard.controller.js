import { dashboardService } from './dashboard.service.js';

export const dashboardController = {
  /**
   * Handle GET /api/dashboard/summary
   */
  async getSummary(_req, res, next) {
    try {
      const summary = await dashboardService.getSummary();
      return res.status(200).json(summary);
    } catch (err) {
      return next(err);
    }
  },

  async getWallboard(_req, res, next) {
    try {
      const data = await dashboardService.getWallboard();
      return res.status(200).json({ data });
    } catch (err) {
      return next(err);
    }
  },
};

export default dashboardController;
