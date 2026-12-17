import api from './api.js';

export const cartService = {
  async getCart() {
    const { data } = await api.get('/cart');
    return data.data.cart;
  },
  async addItem(variantId, quantity = 1) {
    const { data } = await api.post('/cart/items', { variantId, quantity });
    return data.data.cart;
  },
  async updateItem(itemId, quantity) {
    const { data } = await api.patch(`/cart/items/${itemId}`, { quantity });
    return data.data.cart;
  },
  async removeItem(itemId) {
    const { data } = await api.delete(`/cart/items/${itemId}`);
    return data.data.cart;
  },
  async clear() {
    const { data } = await api.delete('/cart');
    return data.data.cart;
  },
};

export const wishlistService = {
  async list() {
    const { data } = await api.get('/wishlist');
    return data.data.items;
  },
  async add(productId) {
    const { data } = await api.post('/wishlist', { productId });
    return data.data;
  },
  async remove(productId) {
    const { data } = await api.delete(`/wishlist/${productId}`);
    return data.data;
  },
};
