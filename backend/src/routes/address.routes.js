import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  listAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
  addressSchema,
  updateAddressSchema,
} from '../controllers/address.controller.js';

const router = Router();
router.use(authenticate);

router.get('/', listAddresses);
router.post('/', validate(addressSchema), createAddress);
router.patch('/:id', validate(updateAddressSchema), updateAddress);
router.delete('/:id', deleteAddress);

export default router;
