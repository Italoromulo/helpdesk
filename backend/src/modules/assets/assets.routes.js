import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import {
  assetIdParamsSchema,
  createAssetSchema,
  importAssetsCsvSchema,
  listAssetsQuerySchema,
  updateAssetSchema,
} from './assets.schemas.js';
import { assetsController } from './assets.controller.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  validate({ query: listAssetsQuerySchema }),
  assetsController.list
);

router.post(
  '/import',
  requireRole('ADMIN'),
  validate({ body: importAssetsCsvSchema }),
  assetsController.importCsv
);

router.get(
  '/:id/custody-pdf',
  validate({ params: assetIdParamsSchema }),
  assetsController.downloadCustodyPdf
);

router.get(
  '/:id',
  validate({ params: assetIdParamsSchema }),
  assetsController.getById
);

router.post(
  '/',
  requireRole('TECHNICIAN', 'ADMIN'),
  validate({ body: createAssetSchema }),
  assetsController.create
);

router.patch(
  '/:id',
  requireRole('TECHNICIAN', 'ADMIN'),
  validate({ params: assetIdParamsSchema, body: updateAssetSchema }),
  assetsController.update
);

router.post(
  '/:id/accept-custody',
  validate({ params: assetIdParamsSchema }),
  assetsController.acceptCustody
);

export default router;
