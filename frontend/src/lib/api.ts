import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json', 'X-HerdScan-Request': '1' },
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

      const path = window.location.pathname;
      const isPublicPage = path === '/login' || path === '/register' || path.startsWith('/trace/');
      if (!isPublicPage && error.config?.url !== '/auth/me') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
