/**
 * AUTRAIL Authenticated API Client
 * Attaches the server-issued Bearer token to all protected /api/* requests.
 */
import { storageService } from './storageService';

const TOKEN_KEY = 'autrail_api_token_v1';

export const apiClient = {
  setToken(token) {
    if (token) {
      storageService.setItem(TOKEN_KEY, token);
    } else {
      storageService.removeItem(TOKEN_KEY);
    }
  },

  getToken() {
    return storageService.getItem(TOKEN_KEY, null);
  },

  clearToken() {
    storageService.removeItem(TOKEN_KEY);
  },

  async request(path, options = {}) {
    const token = this.getToken();
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(path, {
      ...options,
      headers
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }
};

export default apiClient;
