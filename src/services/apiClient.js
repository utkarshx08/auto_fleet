/**
 * AUTRAIL Authenticated API Client
 * Attaches the server-issued Bearer token to all protected /api/* requests
 * and provides short-TTL browser caching + in-flight deduplication for GETs.
 */
import { storageService } from './storageService';
import { getCachedItem, setCachedItem, clearCachePrefix } from '../utils/browserCache';

const TOKEN_KEY = 'autrail_api_token_v1';
const API_CACHE_TTL_MS = 30 * 1000;
const inFlightGets = new Map();

function tokenScope(token) {
  if (!token) return 'anon';
  return token.slice(-10);
}

export const apiClient = {
  setToken(token) {
    clearCachePrefix('api:');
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
    clearCachePrefix('api:');
    storageService.removeItem(TOKEN_KEY);
  },

  async request(path, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const token = this.getToken();
    const useCache = method === 'GET' && options.cache !== false;
    const cacheKey = `api:${tokenScope(token)}:${path}`;

    if (useCache) {
      const cached = getCachedItem(cacheKey);
      if (cached) return cached;
      if (inFlightGets.has(cacheKey)) {
        return inFlightGets.get(cacheKey);
      }
    }

    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const exec = async () => {
      const res = await fetch(path, {
        ...options,
        method,
        headers
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || `HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }

      if (useCache) {
        setCachedItem(cacheKey, data, options.cacheTtlMs ?? API_CACHE_TTL_MS);
      } else if (method !== 'GET') {
        clearCachePrefix('api:');
      }

      return data;
    };

    if (useCache) {
      const promise = exec().finally(() => {
        inFlightGets.delete(cacheKey);
      });
      inFlightGets.set(cacheKey, promise);
      return promise;
    }

    return exec();
  }
};

export default apiClient;
