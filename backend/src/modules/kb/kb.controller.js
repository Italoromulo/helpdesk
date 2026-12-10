import { getRequestMeta } from '../../utils/http.js';
import { kbService } from './kb.service.js';

export const kbController = {
  async list(req, res, next) {
    try {
      const result = await kbService.list(req.query, req.user);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },

  async getById(req, res, next) {
    try {
      const data = await kbService.getById(req.params.id, req.user);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  },

  async create(req, res, next) {
    try {
      const data = await kbService.create(req.body, req.user, getRequestMeta(req));
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  },

  async update(req, res, next) {
    try {
      const data = await kbService.update(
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

  async setStatus(req, res, next) {
    try {
      const data = await kbService.setStatus(
        req.params.id,
        req.body.status,
        req.user,
        getRequestMeta(req)
      );
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  },

  async linkToTicket(req, res, next) {
    try {
      const data = await kbService.linkToTicket(
        req.params.id,
        req.body.articleId,
        req.user
      );
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  },

  async unlinkFromTicket(req, res, next) {
    try {
      const data = await kbService.unlinkFromTicket(
        req.params.id,
        req.params.articleId,
        req.user
      );
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  },
};
