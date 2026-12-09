import { auditService } from '../../services/audit.service.js';

export const auditController = {
  /**
   * Handle GET /api/audit-logs
   */
  async list(req, res, next) {
    try {
      const result = await auditService.list(req.query);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },
};

export default auditController;
