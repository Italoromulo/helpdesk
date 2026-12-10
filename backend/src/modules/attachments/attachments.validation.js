import path from 'node:path';
import { z } from 'zod';
import { AppError } from '../../errors/AppError.js';

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_FILES_PER_REQUEST = 5;

export const ALLOWED_MIME_BY_EXT = {
  '.png': ['image/png'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.webp': ['image/webp'],
  '.pdf': ['application/pdf'],
  '.txt': ['text/plain'],
  '.log': ['text/plain', 'text/x-log', 'application/octet-stream'],
  '.csv': ['text/csv', 'application/csv', 'text/plain', 'application/vnd.ms-excel'],
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  '.xlsx': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
};

const hasPrefix = (buffer, bytes) =>
  buffer.length >= bytes.length && bytes.every((byte, idx) => buffer[idx] === byte);

const MAGIC_BYTE_VALIDATORS = {
  '.png': (buf) => hasPrefix(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  '.jpg': (buf) => hasPrefix(buf, [0xff, 0xd8, 0xff]),
  '.jpeg': (buf) => hasPrefix(buf, [0xff, 0xd8, 0xff]),
  '.webp': (buf) =>
    buf.length >= 12 &&
    hasPrefix(buf, [0x52, 0x49, 0x46, 0x46]) &&
    buf.subarray(8, 12).equals(Buffer.from('WEBP')),
  '.pdf': (buf) => hasPrefix(buf, [0x25, 0x50, 0x44, 0x46]),
  '.docx': (buf) => hasPrefix(buf, [0x50, 0x4b, 0x03, 0x04]),
  '.xlsx': (buf) => hasPrefix(buf, [0x50, 0x4b, 0x03, 0x04]),
};

export const uploadAttachmentsSchema = {
  params: z.object({
    id: z.string().uuid('Invalid ticket ID'),
  }),
};

export const downloadAttachmentSchema = {
  params: z.object({
    attachmentId: z.string().uuid('Invalid attachment ID'),
  }),
};

/**
 * Validate a single uploaded file against extension, MIME type, size, and binary magic bytes.
 * @param {Express.Multer.File} file
 */
export function validateUploadedFile(file) {
  if (!file || !file.buffer) {
    throw new AppError('Invalid uploaded file', 400, 'INVALID_FILE');
  }

  if (file.size === 0 || file.buffer.length === 0) {
    throw new AppError('Empty files are not allowed', 400, 'EMPTY_FILE');
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new AppError('File exceeds maximum allowed size of 5MB', 400, 'FILE_TOO_LARGE');
  }

  const ext = path.extname(file.originalname || '').toLowerCase();
  const allowedMimes = ALLOWED_MIME_BY_EXT[ext];

  if (!allowedMimes) {
    throw new AppError(`File extension "${ext || 'none'}" is not allowed`, 400, 'INVALID_FILE_TYPE');
  }

  const normalizedMime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
  if (!allowedMimes.includes(normalizedMime)) {
    throw new AppError(
      `MIME type "${normalizedMime || 'unknown'}" is not allowed for ${ext} files`,
      400,
      'INVALID_FILE_TYPE'
    );
  }

  const magicValidator = MAGIC_BYTE_VALIDATORS[ext];
  if (magicValidator) {
    if (!magicValidator(file.buffer)) {
      throw new AppError(
        `File content does not match expected ${ext} signature`,
        400,
        'INVALID_FILE_SIGNATURE'
      );
    }
  } else if (file.buffer.includes(0x00)) {
    throw new AppError('Text-based attachment contains invalid binary content', 400, 'INVALID_FILE_SIGNATURE');
  }
}

/**
 * Validate the array of uploaded files.
 * @param {Express.Multer.File[] | undefined} files
 */
export function validateUploadedFiles(files) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new AppError('At least one file is required', 400, 'NO_FILES_UPLOADED');
  }
  if (files.length > MAX_FILES_PER_REQUEST) {
    throw new AppError(`Maximum of ${MAX_FILES_PER_REQUEST} files allowed per upload`, 400, 'TOO_MANY_FILES');
  }
  for (const file of files) {
    validateUploadedFile(file);
  }
}
