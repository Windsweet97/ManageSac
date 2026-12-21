import axios from 'axios';
import { useAuthStore } from '@/store/auth';

export const api = axios.create({ baseURL: '/api', timeout: 15000 });
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = 'Bearer ' + token;
  return config;
});
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const session = useAuthStore.getState();
    if (
      error.response?.status === 401 &&
      session.accessToken &&
      error.config?.headers?.Authorization === 'Bearer ' + session.accessToken
    )
      session.clear();
    return Promise.reject(error);
  },
);
