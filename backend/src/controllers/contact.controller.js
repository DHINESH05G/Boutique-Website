import { z } from 'zod';
import { query } from '../config/db.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const contactSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').max(120),
  email: z.string().trim().email('Enter a valid email address.').max(160),
  phone: z
    .union([z.literal(''), z.string().trim().max(20)])
    .optional(),
  subject: z.string().trim().min(2, 'Please enter a subject.').max(160),
  message: z.string().trim().min(10, 'Message must be at least 10 characters.').max(2000),
});

/** POST /api/contact */
export const createContactMessage = asyncHandler(async (req, res) => {
  const { name, email, phone, subject, message } = req.body;
  await query(
    `INSERT INTO contact_messages (name, email, phone, subject, message) VALUES (?, ?, ?, ?, ?)`,
    [name, email.toLowerCase(), phone || null, subject, message],
  );
  res.status(201).json({
    success: true,
    message: 'Thanks for reaching out! Our team will get back to you within 24 hours.',
  });
});
