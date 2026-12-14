import { getRequestMeta } from '../../utils/http.js';
import { usersService } from './users.service.js';

export const usersController = {
  async list(req, res, next) {
    try {
      const result = await usersService.list(req.query);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async listTechnicians(_req, res, next) {
    try {
      const technicians = await usersService.listTechnicians();
      return res.status(200).json({ data: technicians });
    } catch (err) {
      return next(err);
    }
  },

  async getById(req, res, next) {
    try {
      const user = await usersService.getById(req.params.id);
      return res.status(200).json({ user });
    } catch (err) {
      return next(err);
    }
  },

  async create(req, res, next) {
    try {
      const user = await usersService.create(
        req.body,
        req.user.id,
        getRequestMeta(req)
      );
      return res.status(201).json({ user });
    } catch (err) {
      return next(err);
    }
  },

  async update(req, res, next) {
    try {
      const user = await usersService.update(
        req.params.id,
        req.body,
        req.user.id,
        getRequestMeta(req)
      );
      return res.status(200).json({ user });
    } catch (err) {
      return next(err);
    }
  },

  async setStatus(req, res, next) {
    try {
      const user = await usersService.setStatus(
        req.params.id,
        req.body.active,
        req.user.id,
        getRequestMeta(req)
      );
      return res.status(200).json({ user });
    } catch (err) {
      return next(err);
    }
  },

  async updateMyAvailability(req, res, next) {
    try {
      const user = await usersService.updateAvailability(req.user.id, req.body);
      return res.status(200).json({ user });
    } catch (err) {
      return next(err);
    }
  },

  async importCsv(req, res, next) {
    try {
      const data = await usersService.importCsv(
        req.body.csv,
        req.user.id,
        getRequestMeta(req)
      );
      return res.status(200).json({ data });
    } catch (err) {
      return next(err);
    }
  },

  async exportGdpr(req, res, next) {
    try {
      const data = await usersService.exportGdprData(req.params.id);
      return res.status(200).json({ data });
    } catch (err) {
      return next(err);
    }
  },

  async anonymize(req, res, next) {
    try {
      const user = await usersService.anonymizeUser(
        req.params.id,
        req.user.id,
        getRequestMeta(req)
      );
      return res.status(200).json({ user });
    } catch (err) {
      return next(err);
    }
  },
};

export default usersController;
