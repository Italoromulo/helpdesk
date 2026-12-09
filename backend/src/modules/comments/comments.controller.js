import { commentsService } from './comments.service.js';

export const commentsController = {
  /**
   * Handle POST /api/tickets/:id/comments
   */
  async create(req, res, next) {
    try {
      const comment = await commentsService.create(req.params.id, req.body, req.user);
      return res.status(201).json({ comment });
    } catch (err) {
      return next(err);
    }
  },
};

export default commentsController;
