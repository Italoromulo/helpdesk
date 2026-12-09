import { attachmentsService } from './attachments.service.js';

export const attachmentsController = {
  /**
   * Handle POST /api/tickets/:id/attachments
   */
  async upload(req, res, next) {
    try {
      const attachments = await attachmentsService.upload(req.params.id, req.files, req.user);
      return res.status(201).json({ attachments });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * Handle GET /api/attachments/:attachmentId/download
   */
  async download(req, res, next) {
    try {
      const { attachment, stream } = await attachmentsService.download(
        req.params.attachmentId,
        req.user
      );

      const safeFallbackName = (attachment.originalName || 'download')
        .replace(/["\\\r\n]/g, '_')
        .replace(/[^\x20-\x7e]/g, '_');

      res.setHeader('Content-Type', attachment.mimeType || 'application/octet-stream');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeFallbackName}"; filename*=UTF-8''${encodeURIComponent(attachment.originalName)}`
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');

      stream.on('error', (streamErr) => next(streamErr));
      return stream.pipe(res);
    } catch (err) {
      return next(err);
    }
  },
};

export default attachmentsController;
