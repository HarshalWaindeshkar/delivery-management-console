import axios from 'axios';

export const API_ORIGIN = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');
export const TOKEN_KEY = 'dmc_token';

export const api = axios.create({ baseURL: `${API_ORIGIN}/api`, timeout: 20000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const code = error.response?.data?.error?.code;
    if (error.response?.status === 401 && !error.config.url.includes('/auth/login') && ['TOKEN_EXPIRED', 'INVALID_TOKEN', 'NO_TOKEN'].includes(code)) {
      window.dispatchEvent(new CustomEvent('auth:expired', { detail: code }));
    }
    return Promise.reject(error);
  }
);

export const errorMessage = (e) => e?.response?.data?.error?.message || (e?.code === 'ERR_NETWORK' ? 'Cannot reach the server. Check your connection.' : e?.message) || 'Something went wrong';
export const errorCode = (e) => e?.response?.data?.error?.code;

export const get = async (url, params) => (await api.get(url, { params })).data;
