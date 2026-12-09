import { reportsService } from './reports.service.js';

export const reportsController = {
  async getReport(req, res, next) {
    try {
      const data = await reportsService.generate(req.query);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  },

  async exportReport(req, res, next) {
    try {
      const { format = 'csv', ...filters } = req.query;
      const report = await reportsService.generate(filters);
      const stamp = new Date().toISOString().slice(0, 10);

      res.setHeader('X-Content-Type-Options', 'nosniff');

      if (format === 'xlsx') {
        const buffer = await reportsService.toXlsxBuffer(report);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="supportdesk-relatorio-${stamp}.xlsx"`
        );
        return res.status(200).send(buffer);
      }

      const buffer = reportsService.toCsvBuffer(report);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="supportdesk-relatorio-${stamp}.csv"`
      );
      return res.status(200).send(buffer);
    } catch (err) {
      next(err);
    }
  },
};
