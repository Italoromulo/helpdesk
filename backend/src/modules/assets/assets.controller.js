import { getRequestMeta } from '../../utils/http.js';
import { assetsService } from './assets.service.js';

export const assetsController = {
  async list(req, res, next) {
    try {
      const result = await assetsService.list(req.query, req.user);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },

  async getById(req, res, next) {
    try {
      const data = await assetsService.getById(req.params.id, req.user);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  },

  async create(req, res, next) {
    try {
      const data = await assetsService.create(req.body, req.user, getRequestMeta(req));
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  },

  async update(req, res, next) {
    try {
      const data = await assetsService.update(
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

  async acceptCustody(req, res, next) {
    try {
      const data = await assetsService.acceptCustody(
        req.params.id,
        req.user,
        getRequestMeta(req)
      );
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  },
};
