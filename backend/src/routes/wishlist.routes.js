import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  listWishlist,
  addWishlistItem,
  removeWishlistItem,
  addWishlistSchema,
} from '../controllers/wishlist.controller.js';

const router = Router();
router.use(authenticate);

router.get('/', listWishlist);
router.post('/', validate(addWishlistSchema), addWishlistItem);
router.delete('/:productId', removeWishlistItem);

export default router;
