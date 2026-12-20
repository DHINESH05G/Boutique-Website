import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uploadProductImages, uploadCategoryImage } from '../middleware/upload.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

import { getDashboard } from '../controllers/admin/dashboard.controller.js';
import { getSalesReport } from '../controllers/admin/report.controller.js';

import {
  listAdminCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  categoryCreateSchema,
  categoryUpdateSchema,
} from '../controllers/admin/category.controller.js';

import {
  listAdminProducts,
  getAdminProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  createProductSchema,
  updateProductSchema,
} from '../controllers/admin/product.controller.js';

import {
  listInventory,
  updateInventory,
  inventoryUpdateSchema,
} from '../controllers/admin/inventory.controller.js';

import {
  listAdminOrders,
  getAdminOrder,
  updateAdminOrderStatus,
  updateOrderStatusSchema,
} from '../controllers/admin/order.controller.js';

import {
  listCustomers,
  getCustomer,
  updateCustomer,
  updateCustomerSchema,
} from '../controllers/admin/customer.controller.js';

import {
  listCoupons,
  createCoupon,
  updateCoupon,
  deleteCoupon,
  createCouponSchema,
  updateCouponSchema,
} from '../controllers/admin/coupon.controller.js';

import {
  listStaff,
  createStaff,
  updateStaff,
  createStaffSchema,
  updateStaffSchema,
} from '../controllers/admin/staff.controller.js';

const router = Router();

// Every admin endpoint requires a signed-in owner or staff member.
router.use(authenticate, requireRole('owner', 'staff'));
const ownerOnly = requireRole('owner');

/* ------------------------------------------------------------- dashboard */
router.get('/dashboard', getDashboard);
router.get('/reports/sales', getSalesReport);

/* ------------------------------------------------------------ categories */
router.get('/categories', listAdminCategories);
router.post('/categories', ownerOnly, validate(categoryCreateSchema), createCategory);
router.patch('/categories/:id', ownerOnly, validate(categoryUpdateSchema), updateCategory);
router.delete('/categories/:id', ownerOnly, deleteCategory);

/* ------------------------------------------------------- image uploads */
router.post(
  '/uploads',
  uploadProductImages,
  asyncHandler(async (req, res) => {
    const files = req.files || [];
    if (!files.length) {
      throw new ApiError(400, 'Choose at least one image to upload.', null, 'NO_FILES');
    }
    res.status(201).json({
      success: true,
      message: `${files.length} image${files.length === 1 ? '' : 's'} uploaded.`,
      data: {
        images: files.map((f) => ({
          url: `/uploads/products/${f.filename}`,
          filename: f.filename,
          size: f.size,
        })),
      },
    });
  }),
);

router.post(
  '/uploads/category',
  ownerOnly,
  uploadCategoryImage,
  asyncHandler(async (req, res) => {
    const file = req.file;
    if (!file) {
      throw new ApiError(400, 'Choose a photo to upload.', null, 'NO_FILES');
    }
    res.status(201).json({
      success: true,
      message: 'Category photo uploaded.',
      data: {
        image: {
          url: `/uploads/categories/${file.filename}`,
          filename: file.filename,
          size: file.size,
        },
      },
    });
  }),
);

/* -------------------------------------------------------------- products */
router.get('/products', listAdminProducts);
router.get('/products/:id', getAdminProduct);
router.post('/products', validate(createProductSchema), createProduct);
router.patch('/products/:id', validate(updateProductSchema), updateProduct);
router.delete('/products/:id', deleteProduct);

/* ------------------------------------------------------------- inventory */
router.get('/inventory', listInventory);
router.patch('/inventory/:variantId', validate(inventoryUpdateSchema), updateInventory);

/* ---------------------------------------------------------------- orders */
router.get('/orders', listAdminOrders);
router.get('/orders/:id', getAdminOrder);
router.patch('/orders/:id/status', validate(updateOrderStatusSchema), updateAdminOrderStatus);

/* ------------------------------------------------------------- customers */
router.get('/customers', ownerOnly, listCustomers);
router.get('/customers/:id', ownerOnly, getCustomer);
router.patch('/customers/:id', ownerOnly, validate(updateCustomerSchema), updateCustomer);

/* --------------------------------------------------------------- coupons */
router.get('/coupons', ownerOnly, listCoupons);
router.post('/coupons', ownerOnly, validate(createCouponSchema), createCoupon);
router.patch('/coupons/:id', ownerOnly, validate(updateCouponSchema), updateCoupon);
router.delete('/coupons/:id', ownerOnly, deleteCoupon);

/* ----------------------------------------------------------------- staff */
router.get('/staff', ownerOnly, listStaff);
router.post('/staff', ownerOnly, validate(createStaffSchema), createStaff);
router.patch('/staff/:id', ownerOnly, validate(updateStaffSchema), updateStaff);

export default router;
