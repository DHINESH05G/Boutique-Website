import axios from 'axios';

export const TOKEN_KEY = 'btq_token';

const api = axios.create({
  baseURL: '/api',
  timeout: 20000,
});

// Attach the JWT to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Normalise errors and broadcast session expiry
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const data = error.response?.data;
    const normalised = {
      status: error.response?.status || 0,
      message:
        data?.message ||
        (error.code === 'ECONNABORTED'
          ? 'The request timed out. Please try again.'
          : 'Unable to reach the server. Check that the backend is running.'),
      code: data?.code,
      details: data?.details || null,
    };

    if (
      normalised.status === 401 &&
      ['SESSION_EXPIRED', 'UNAUTHENTICATED'].includes(normalised.code) &&
      localStorage.getItem(TOKEN_KEY)
    ) {
      window.dispatchEvent(new CustomEvent('auth:expired'));
    }
    return Promise.reject(normalised);
  },
);

export default api;
