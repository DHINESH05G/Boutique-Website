import api from './api.js';

export const authService = {
  async requestOtp(phone) {
    const { data } = await api.post('/auth/request-otp', { phone });
    return data.data; // { phone, isNewUser, expiresInSeconds, devCode? }
  },

  async verifyOtp({ phone, code, fullName }) {
    const { data } = await api.post('/auth/verify-otp', { phone, code, fullName });
    return data.data; // { token, user, isNewUser }
  },

  async getMe() {
    const { data } = await api.get('/auth/me');
    return data.data.user;
  },

  async updateMe(payload) {
    const { data } = await api.patch('/auth/me', payload);
    return data.data.user;
  },
};

export const contactService = {
  async send(payload) {
    const { data } = await api.post('/contact', payload);
    return data;
  },
};
