import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
  addToCartSchema,
  updateCartItemSchema,
} from '../controllers/cart.controller.js';

const router = Router();
router.use(authenticate);

router.get('/', getCart);
router.post('/items', validate(addToCartSchema), addCartItem);
router.patch('/items/:itemId', validate(updateCartItemSchema), updateCartItem);
router.delete('/items/:itemId', removeCartItem);
router.delete('/', clearCart);

export default router;
