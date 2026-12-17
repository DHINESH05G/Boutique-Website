import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  getOrderQuote,
  validateCoupon,
  placeOrder,
  listMyOrders,
  getMyOrder,
  cancelMyOrder,
  placeOrderSchema,
  validateCouponSchema,
} from '../controllers/order.controller.js';

const router = Router();
router.use(authenticate);

// Static paths must come before /:id
router.get('/quote', getOrderQuote);
router.post('/validate-coupon', validate(validateCouponSchema), validateCoupon);

router.post('/', validate(placeOrderSchema), placeOrder);
router.get('/', listMyOrders);
router.get('/:id', getMyOrder);
router.post('/:id/cancel', cancelMyOrder);

export default router;
