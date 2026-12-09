import { getRequestMeta } from '../../utils/http.js';
import { ratingsService } from './ratings.service.js';

export const ratingsController = {
  async create(req, res, next) {
    try {
      const data = await ratingsService.create(
        req.params.id,
        req.body,
        req.user,
        getRequestMeta(req)
      );
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  },

  async list(req, res, next) {
    try {
      const result = await ratingsService.list(req.query);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },
};
