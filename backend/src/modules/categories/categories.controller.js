import { getRequestMeta } from '../../utils/http.js';
import { categoriesService } from './categories.service.js';

export const categoriesController = {
  async list(req, res, next) {
    try {
      const includeInactive =
        req.user.role === 'ADMIN' && req.query.includeInactive === true;
      const categories = await categoriesService.list({ includeInactive });
      return res.status(200).json({ data: categories });
    } catch (err) {
      return next(err);
    }
  },

  async create(req, res, next) {
    try {
      const category = await categoriesService.create(
        req.body,
        req.user.id,
        getRequestMeta(req)
      );
      return res.status(201).json({ category });
    } catch (err) {
      return next(err);
    }
  },

  async update(req, res, next) {
    try {
      const category = await categoriesService.update(
        req.params.id,
        req.body,
        req.user.id,
        getRequestMeta(req)
      );
      return res.status(200).json({ category });
    } catch (err) {
      return next(err);
    }
  },
};

export default categoriesController;
