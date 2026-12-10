import { getRequestMeta } from '../../utils/http.js';
import { ticketsService } from './tickets.service.js';

export const ticketsController = {
  async list(req, res, next) {
    try {
      const result = await ticketsService.list(req.query, req.user);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async create(req, res, next) {
    try {
      const ticket = await ticketsService.create(req.body, req.user);
      return res.status(201).json({ ticket });
    } catch (err) {
      return next(err);
    }
  },

  async getById(req, res, next) {
    try {
      const ticket = await ticketsService.getById(req.params.id, req.user);
      return res.status(200).json({ ticket });
    } catch (err) {
      return next(err);
    }
  },

  async updateStatus(req, res, next) {
    try {
      const ticket = await ticketsService.updateStatus(
        req.params.id,
        req.body.status,
        req.user,
        getRequestMeta(req)
      );
      return res.status(200).json({ ticket });
    } catch (err) {
      return next(err);
    }
  },

  async updatePriority(req, res, next) {
    try {
      const ticket = await ticketsService.updatePriority(
        req.params.id,
        req.body.priority,
        req.user
      );
      return res.status(200).json({ ticket });
    } catch (err) {
      return next(err);
    }
  },

  async assign(req, res, next) {
    try {
      const ticket = await ticketsService.assign(
        req.params.id,
        req.body.technicianId,
        req.user,
        getRequestMeta(req)
      );
      return res.status(200).json({ ticket });
    } catch (err) {
      return next(err);
    }
  },

  async claim(req, res, next) {
    try {
      const ticket = await ticketsService.claim(req.params.id, req.user);
      return res.status(200).json({ ticket });
    } catch (err) {
      return next(err);
    }
  },

  async addRelation(req, res, next) {
    try {
      const data = await ticketsService.addRelation(
        req.params.id,
        req.body,
        req.user,
        getRequestMeta(req)
      );
      return res.status(201).json({ data });
    } catch (err) {
      return next(err);
    }
  },

  async removeRelation(req, res, next) {
    try {
      const data = await ticketsService.removeRelation(
        req.params.id,
        req.params.relationId,
        req.user,
        getRequestMeta(req)
      );
      return res.status(200).json(data);
    } catch (err) {
      return next(err);
    }
  },

  async decideApproval(req, res, next) {
    try {
      const ticket = await ticketsService.decideApproval(
        req.params.id,
        req.body,
        req.user,
        getRequestMeta(req)
      );
      return res.status(200).json({ ticket });
    } catch (err) {
      return next(err);
    }
  },

  async merge(req, res, next) {
    try {
      const ticket = await ticketsService.mergeTicket(
        req.params.id,
        req.body.targetTicketId,
        req.user,
        getRequestMeta(req)
      );
      return res.status(200).json({ ticket });
    } catch (err) {
      return next(err);
    }
  },
};

export default ticketsController;
