/* Axios API client with JWT interceptor */
import axios from 'axios';
import { clearAuthTokens, getAccessToken } from './authTokens';

const API_BASE_URL = '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor — attach JWT token
api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor — handle 401s
api.interceptors.response.use(
  (response) => {
    const responseType = response.config.responseType;
    if (response.status !== 204 && responseType !== 'blob' && responseType !== 'arraybuffer') {
      const contentType = String(response.headers['content-type'] || '').toLowerCase();
      if (!contentType.includes('json')) {
        return Promise.reject(new Error('The API returned an unexpected response format.'));
      }
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      clearAuthTokens();
      const path = window.location.pathname;
      const isPublicPage = path === '/login' || path === '/register' || path.startsWith('/trace/');
      if (!isPublicPage) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
