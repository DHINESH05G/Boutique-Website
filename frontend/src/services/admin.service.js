import api from './api.js';

/** Drops empty-string / undefined params so URLs stay clean. */
function clean(params = {}) {
  const out = {};
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    out[key] = value;
  });
  return out;
}

export const adminService = {
  /* ------------------------------------------------------------ overview */
  async getDashboard() {
    const { data } = await api.get('/admin/dashboard');
    return data.data;
  },

  async getSalesReport(params = {}) {
    const { data } = await api.get('/admin/reports/sales', { params: clean(params) });
    return data.data;
  },

  /* ---------------------------------------------------------- categories */
  async listCategories() {
    const { data } = await api.get('/admin/categories');
    return data.data; // { categories, can_edit }
  },
  async createCategory(payload) {
    const { data } = await api.post('/admin/categories', payload);
    return data;
  },
  async updateCategory(id, payload) {
    const { data } = await api.patch(`/admin/categories/${id}`, payload);
    return data;
  },
  async deleteCategory(id) {
    const { data } = await api.delete(`/admin/categories/${id}`);
    return data;
  },

  /* ------------------------------------------------------------ products */
  async listProducts(params = {}) {
    const { data } = await api.get('/admin/products', { params: clean(params) });
    return data.data; // { products, meta }
  },
  async getProduct(id) {
    const { data } = await api.get(`/admin/products/${id}`);
    return data.data.product;
  },
  async createProduct(payload) {
    const { data } = await api.post('/admin/products', payload);
    return data;
  },
  async updateProduct(id, payload) {
    const { data } = await api.patch(`/admin/products/${id}`, payload);
    return data;
  },
  async deleteProduct(id) {
    const { data } = await api.delete(`/admin/products/${id}`);
    return data;
  },

  /** Uploads one or more image files; returns [{ url, filename, size }]. */
  async uploadImages(files) {
    const form = new FormData();
    Array.from(files).forEach((file) => form.append('images', file));
    const { data } = await api.post('/admin/uploads', form, { timeout: 60000 });
    return data.data.images;
  },

  /** Uploads a single category photo; returns { url, filename, size }. */
  async uploadCategoryImage(file) {
    const form = new FormData();
    form.append('image', file);
    const { data } = await api.post('/admin/uploads/category', form, { timeout: 60000 });
    return data.data.image;
  },

  /* ----------------------------------------------------------- inventory */
  async listInventory(params = {}) {
    const { data } = await api.get('/admin/inventory', { params: clean(params) });
    return data.data; // { items, meta, summary }
  },
  async updateInventory(variantId, payload) {
    const { data } = await api.patch(`/admin/inventory/${variantId}`, payload);
    return data;
  },

  /* -------------------------------------------------------------- orders */
  async listOrders(params = {}) {
    const { data } = await api.get('/admin/orders', { params: clean(params) });
    return data.data; // { orders, meta: { ..., counts } }
  },
  async getOrder(id) {
    const { data } = await api.get(`/admin/orders/${id}`);
    return data.data.order;
  },
  async updateOrderStatus(id, status) {
    const { data } = await api.patch(`/admin/orders/${id}/status`, { status });
    return data;
  },

  /* ----------------------------------------------------------- customers */
  async listCustomers(params = {}) {
    const { data } = await api.get('/admin/customers', { params: clean(params) });
    return data.data; // { customers, meta }
  },
  async getCustomer(id) {
    const { data } = await api.get(`/admin/customers/${id}`);
    return data.data; // { customer, orders }
  },
  async updateCustomer(id, isActive) {
    const { data } = await api.patch(`/admin/customers/${id}`, { isActive });
    return data;
  },

  /* ------------------------------------------------------------- coupons */
  async listCoupons() {
    const { data } = await api.get('/admin/coupons');
    return data.data.coupons;
  },
  async createCoupon(payload) {
    const { data } = await api.post('/admin/coupons', payload);
    return data;
  },
  async updateCoupon(id, payload) {
    const { data } = await api.patch(`/admin/coupons/${id}`, payload);
    return data;
  },
  async deleteCoupon(id) {
    const { data } = await api.delete(`/admin/coupons/${id}`);
    return data;
  },

  /* --------------------------------------------------------------- staff */
  async listStaff() {
    const { data } = await api.get('/admin/staff');
    return data.data.staff;
  },
  async createStaff(payload) {
    const { data } = await api.post('/admin/staff', payload);
    return data;
  },
  async updateStaff(id, payload) {
    const { data } = await api.patch(`/admin/staff/${id}`, payload);
    return data;
  },
};
