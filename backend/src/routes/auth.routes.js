import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import {
  requestOtp,
  verifyOtp,
  getMe,
  updateMe,
  requestOtpSchema,
  verifyOtpSchema,
  updateMeSchema,
} from '../controllers/auth.controller.js';

const router = Router();

router.post('/request-otp', validate(requestOtpSchema), requestOtp);
router.post('/verify-otp', validate(verifyOtpSchema), verifyOtp);
router.get('/me', authenticate, getMe);
router.patch('/me', authenticate, validate(updateMeSchema), updateMe);

export default router;
