import { Router } from 'express';
import { query } from '../config/db.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import authRoutes from './auth.routes.js';
import { categoryRouter, productRouter } from './catalog.routes.js';
import contactRoutes from './contact.routes.js';
import cartRoutes from './cart.routes.js';
import wishlistRoutes from './wishlist.routes.js';
import addressRoutes from './address.routes.js';
import orderRoutes from './order.routes.js';
import adminRoutes from './admin.routes.js';

const router = Router();

router.get(
  '/health',
  asyncHandler(async (req, res) => {
    await query('SELECT 1');
    res.json({
      success: true,
      data: { status: 'ok', database: 'connected', timestamp: new Date().toISOString() },
    });
  }),
);

router.use('/auth', authRoutes);
router.use('/categories', categoryRouter);
router.use('/products', productRouter);
router.use('/contact', contactRoutes);
router.use('/cart', cartRoutes);
router.use('/wishlist', wishlistRoutes);
router.use('/addresses', addressRoutes);
router.use('/orders', orderRoutes);
router.use('/admin', adminRoutes);

export default router;
