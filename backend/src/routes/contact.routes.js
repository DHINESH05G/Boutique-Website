import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { createContactMessage, contactSchema } from '../controllers/contact.controller.js';

const router = Router();
router.post('/', validate(contactSchema), createContactMessage);

export default router;
