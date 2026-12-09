import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { attachmentsController } from './attachments.controller.js';
import {
  MAX_FILE_SIZE_BYTES,
  MAX_FILES_PER_REQUEST,
  uploadAttachmentsSchema,
  downloadAttachmentSchema,
} from './attachments.validation.js';

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_FILES_PER_REQUEST,
  },
});

export const ticketAttachmentsRouter = Router({ mergeParams: true });
ticketAttachmentsRouter.use(authenticate);
ticketAttachmentsRouter.post(
  '/',
  validate(uploadAttachmentsSchema),
  uploadMiddleware.array('files', MAX_FILES_PER_REQUEST),
  attachmentsController.upload
);

export const attachmentsRouter = Router();
attachmentsRouter.use(authenticate);
attachmentsRouter.get(
  '/:attachmentId/download',
  validate(downloadAttachmentSchema),
  attachmentsController.download
);

export default attachmentsRouter;
