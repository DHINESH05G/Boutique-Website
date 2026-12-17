import api from './api.js';

export const catalogService = {
  async getCategories() {
    const { data } = await api.get('/categories');
    return data.data.categories;
  },

  async getProducts(params = {}) {
    const { data } = await api.get('/products', { params });
    return data.data; // { products, pagination }
  },

  async getProductMeta(params = {}) {
    const { data } = await api.get('/products/meta', { params });
    return data.data; // { sizes, colors, min_price, max_price }
  },

  async getProduct(slug) {
    const { data } = await api.get(`/products/${slug}`);
    return data.data; // { product, related }
  },

  async createReview(slug, payload) {
    const { data } = await api.post(`/products/${slug}/reviews`, payload);
    return data; // { message, data: { review } }
  },
};
