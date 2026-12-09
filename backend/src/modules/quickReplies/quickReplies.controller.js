import { getRequestMeta } from '../../utils/http.js';
import { quickRepliesService } from './quickReplies.service.js';

export const quickRepliesController = {
  async list(req, res, next) {
    try {
      const data = await quickRepliesService.list(req.query, req.user);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  },

  async create(req, res, next) {
    try {
      const data = await quickRepliesService.create(
        req.body,
        req.user,
        getRequestMeta(req)
      );
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  },

  async update(req, res, next) {
    try {
      const data = await quickRepliesService.update(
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
      const data = await quickRepliesService.setStatus(
        req.params.id,
        req.body.active,
        req.user,
        getRequestMeta(req)
      );
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  },
};
