import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '../config/env.js';

/**
 * Abstract storage service contract.
 */
export class StorageService {
  /**
   * @param {{ buffer: Buffer, originalName: string, mimeType: string }} _file
   * @returns {Promise<{ storageKey: string, storedName: string }>}
   */
  async save(_file) {
    throw new Error('StorageService.save() must be implemented');
  }

  /**
   * @param {string} _storageKey
   * @returns {import('node:fs').ReadStream}
   */
  getStream(_storageKey) {
    throw new Error('StorageService.getStream() must be implemented');
  }

  /**
   * @param {string} _storageKey
   * @returns {Promise<void>}
   */
  async remove(_storageKey) {
    throw new Error('StorageService.remove() must be implemented');
  }
}

/**
 * Local disk storage implementation using env.UPLOAD_DIR.
 */
export class LocalStorageService extends StorageService {
  /**
   * @param {string} [uploadDir]
   */
  constructor(uploadDir = env.UPLOAD_DIR) {
    super();
    this.baseDir = path.resolve(uploadDir);
  }

  /**
   * Resolve a storageKey within baseDir, preventing path traversal.
   * @param {string} storageKey
   * @returns {string}
   */
  resolveSafePath(storageKey) {
    if (!storageKey || typeof storageKey !== 'string') {
      throw new Error('Invalid storage key');
    }
    const resolved = path.resolve(this.baseDir, storageKey);
    const baseWithSep = this.baseDir.endsWith(path.sep)
      ? this.baseDir
      : `${this.baseDir}${path.sep}`;
    if (!resolved.startsWith(baseWithSep)) {
      throw new Error('Invalid storage key path');
    }
    return resolved;
  }

  /**
   * Save buffer to local disk with a server-generated UUID filename.
   * @param {{ buffer: Buffer, originalName: string, mimeType: string }} file
   * @returns {Promise<{ storageKey: string, storedName: string }>}
   */
  async save({ buffer, originalName }) {
    await fsp.mkdir(this.baseDir, { recursive: true });

    const ext = path.extname(originalName || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
    const storedName = `${crypto.randomUUID()}${ext}`;
    const storageKey = storedName;
    const targetPath = this.resolveSafePath(storageKey);

    await fsp.writeFile(targetPath, buffer);

    return { storageKey, storedName };
  }

  /**
   * Check whether a stored file exists and is readable.
   * @param {string} storageKey
   * @returns {Promise<boolean>}
   */
  async exists(storageKey) {
    try {
      const targetPath = this.resolveSafePath(storageKey);
      await fsp.access(targetPath, fs.constants.R_OK);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Open a readable stream for the given storageKey.
   * @param {string} storageKey
   * @returns {import('node:fs').ReadStream}
   */
  getStream(storageKey) {
    const targetPath = this.resolveSafePath(storageKey);
    return fs.createReadStream(targetPath);
  }

  /**
   * Delete a stored file if it exists.
   * @param {string} storageKey
   * @returns {Promise<void>}
   */
  async remove(storageKey) {
    try {
      const targetPath = this.resolveSafePath(storageKey);
      await fsp.unlink(targetPath);
    } catch (err) {
      if (err?.code !== 'ENOENT') {
        throw err;
      }
    }
  }
}

export const storageService = new LocalStorageService();
export default storageService;
