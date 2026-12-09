import { notificationsService } from './notifications.service.js';

export const notificationsController = {
  async list(req, res, next) {
    try {
      const result = await notificationsService.list(req.user.id, req.query);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },

  async unreadCount(req, res, next) {
    try {
      const result = await notificationsService.getUnreadCount(req.user.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },

  async markAsRead(req, res, next) {
    try {
      const data = await notificationsService.markAsRead(req.params.id, req.user.id);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  },

  async markAllAsRead(req, res, next) {
    try {
      const result = await notificationsService.markAllAsRead(req.user.id);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  },

  async getPreferences(req, res, next) {
    try {
      const data = await notificationsService.getPreferences(req.user.id);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  },

  async updatePreferences(req, res, next) {
    try {
      const data = await notificationsService.updatePreferences(req.user.id, req.body);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  },
};
