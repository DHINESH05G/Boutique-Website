import api from './api.js';

export const addressService = {
  async list() {
    const { data } = await api.get('/addresses');
    return data.data.addresses;
  },
  async create(payload) {
    const { data } = await api.post('/addresses', payload);
    return data.data.address;
  },
  async update(id, payload) {
    const { data } = await api.patch(`/addresses/${id}`, payload);
    return data.data.address;
  },
  async remove(id) {
    await api.delete(`/addresses/${id}`);
  },
};

export const orderService = {
  /** Price breakdown for the current bag (optional coupon code). */
  async getQuote(code = '') {
    const { data } = await api.get('/orders/quote', {
      params: code ? { code } : {},
    });
    return data.data; // { items, pricing }
  },

  /** Validates a coupon against the current bag; returns pricing with the coupon applied. */
  async validateCoupon(code) {
    const { data } = await api.post('/orders/validate-coupon', { code });
    return data.data.pricing;
  },

  async place(payload) {
    const { data } = await api.post('/orders', payload);
    return data.data.order;
  },

  async list() {
    const { data } = await api.get('/orders');
    return data.data.orders;
  },

  async get(id) {
    const { data } = await api.get(`/orders/${id}`);
    return data.data.order;
  },

  async cancel(id) {
    const { data } = await api.post(`/orders/${id}/cancel`);
    return data.data.order;
  },
};
