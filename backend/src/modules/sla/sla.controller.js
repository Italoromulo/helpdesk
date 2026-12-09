import { getRequestMeta } from '../../utils/http.js';
import { slaService } from './sla.service.js';

export const slaController = {
  async getConfig(_req, res, next) {
    try {
      const { policies, calendar, holidays } = await slaService.getConfig();
      res.status(200).json({ data: { policies, calendar, holidays } });
    } catch (err) {
      next(err);
    }
  },

  async updatePolicy(req, res, next) {
    try {
      const policy = await slaService.updatePolicy(
        req.params.priority,
        req.body,
        req.user,
        getRequestMeta(req)
      );
      res.status(200).json({ data: policy });
    } catch (err) {
      next(err);
    }
  },

  async updateCalendar(req, res, next) {
    try {
      const calendar = await slaService.updateCalendar(
        req.body,
        req.user,
        getRequestMeta(req)
      );
      res.status(200).json({ data: calendar });
    } catch (err) {
      next(err);
    }
  },

  async createHoliday(req, res, next) {
    try {
      const holiday = await slaService.createHoliday(
        req.body,
        req.user,
        getRequestMeta(req)
      );
      res.status(201).json({ data: holiday });
    } catch (err) {
      next(err);
    }
  },

  async deleteHoliday(req, res, next) {
    try {
      const result = await slaService.deleteHoliday(
        req.params.id,
        req.user,
        getRequestMeta(req)
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  },
};
