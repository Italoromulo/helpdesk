import { getRequestMeta } from '../../utils/http.js';
import { automationsService } from './automations.service.js';

export const automationsController = {
  async listRules(_req, res, next) {
    try {
      const data = await automationsService.listRules();
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  },

  async createRule(req, res, next) {
    try {
      const data = await automationsService.createRule(
        req.body,
        req.user,
        getRequestMeta(req)
      );
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  },

  async updateRule(req, res, next) {
    try {
      const data = await automationsService.updateRule(
        req.params.id,
        req.body,
        req.user,
        getRequestMeta(req)
      );
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  },

  async deleteRule(req, res, next) {
    try {
      const result = await automationsService.deleteRule(
        req.params.id,
        req.user,
        getRequestMeta(req)
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },

  async listExecutions(req, res, next) {
    try {
      const data = await automationsService.listExecutions(req.query.limit);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  },

  async runSlaCheck(req, res, next) {
    try {
      const result = await automationsService.runSlaCheck(req.user.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },
};
