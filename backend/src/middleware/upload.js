import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Root folder for locally stored uploads (served at /uploads). */
export const uploadsRoot = path.resolve(__dirname, '../../uploads');
export const productUploadsDir = path.join(uploadsRoot, 'products');
export const categoryUploadsDir = path.join(uploadsRoot, 'categories');
fs.mkdirSync(productUploadsDir, { recursive: true });
fs.mkdirSync(categoryUploadsDir, { recursive: true });

const EXT_BY_MIME = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/avif', '.avif'],
  ['image/gif', '.gif'],
]);

function storageFor(destination, prefix) {
  return multer.diskStorage({
    destination: (req, file, cb) => cb(null, destination),
    filename: (req, file, cb) => {
      const ext = EXT_BY_MIME.get(file.mimetype) || '.jpg';
      const stamp = Date.now().toString(36);
      const rand = crypto.randomBytes(6).toString('hex');
      cb(null, `${prefix}-${stamp}-${rand}${ext}`);
    },
  });
}

function imageFilter(req, file, cb) {
  if (!EXT_BY_MIME.has(file.mimetype)) {
    return cb(new ApiError(400, 'Only JPG, PNG, WEBP, AVIF or GIF images can be uploaded.', null, 'INVALID_FILE_TYPE'));
  }
  return cb(null, true);
}

/** Accepts up to 8 product images (5 MB each) in a multipart field named "images". */
export const uploadProductImages = multer({
  storage: storageFor(productUploadsDir, 'p'),
  fileFilter: imageFilter,
  limits: { fileSize: 5 * 1024 * 1024, files: 8 },
}).array('images', 8);

/** Accepts a single category photo (5 MB) in a multipart field named "image". */
export const uploadCategoryImage = multer({
  storage: storageFor(categoryUploadsDir, 'c'),
  fileFilter: imageFilter,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
}).single('image');
