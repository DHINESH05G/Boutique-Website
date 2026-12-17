import { Router } from 'express';
import { authenticate, optionalAuthenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  listCategories,
  listProducts,
  getProductMeta,
  getProductBySlug,
  createReview,
  productQuerySchema,
  productMetaQuerySchema,
  reviewSchema,
} from '../controllers/catalog.controller.js';

/* ---------- /api/categories ---------- */
export const categoryRouter = Router();
categoryRouter.get('/', listCategories);

/* ---------- /api/products ---------- */
export const productRouter = Router();
// Static segments must be declared before the dynamic :slug route.
productRouter.get('/', validate(productQuerySchema, 'query'), listProducts);
productRouter.get('/meta', validate(productMetaQuerySchema, 'query'), getProductMeta);
productRouter.get('/:slug', optionalAuthenticate, getProductBySlug);
productRouter.post(
  '/:slug/reviews',
  authenticate,
  requireRole('customer'),
  validate(reviewSchema),
  createReview,
);
