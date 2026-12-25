// ============================================================================
// AUTRAIL Persistent Browser Cache (localStorage with TTL & size bounds)
// ============================================================================

const PREFIX = 'autrail_cache:';

/**
 * Retrieve a cached item if it exists and has not expired.
 * @param {string} key
 * @returns {any|null}
 */
export function getCachedItem(key) {
  try {
    const raw = localStorage.getItem(`${PREFIX}${key}`);
    if (!raw) return null;

    const entry = JSON.parse(raw);
    if (!entry || typeof entry !== 'object') return null;

    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      localStorage.removeItem(`${PREFIX}${key}`);
      return null;
    }

    return entry.value;
  } catch {
    return null;
  }
}

/**
 * Store a value in localStorage with an optional TTL in milliseconds.
 * Evicts expired/oldest autrail_cache entries if storage quota is reached.
 * @param {string} key
 * @param {any} value
 * @param {number} ttlMs - Default 24 hours
 */
export function setCachedItem(key, value, ttlMs = 24 * 60 * 60 * 1000) {
  const payload = JSON.stringify({
    value,
    createdAt: Date.now(),
    expiresAt: ttlMs > 0 ? Date.now() + ttlMs : null,
  });

  try {
    localStorage.setItem(`${PREFIX}${key}`, payload);
  } catch {
    // Evict expired or oldest autrail_cache entries on QuotaExceededError
    try {
      const keys = Object.keys(localStorage).filter((k) => k.startsWith(PREFIX));
      for (const k of keys.slice(0, Math.max(1, Math.ceil(keys.length / 2)))) {
        localStorage.removeItem(k);
      }
      localStorage.setItem(`${PREFIX}${key}`, payload);
    } catch {
      // Ignore if storage is disabled or still full
    }
  }
}

/**
 * Remove a specific cached item.
 * @param {string} key
 */
export function removeCachedItem(key) {
  try {
    localStorage.removeItem(`${PREFIX}${key}`);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Clear all cached items matching an optional key prefix.
 * @param {string} subPrefix
 */
export function clearCachePrefix(subPrefix = '') {
  try {
    const fullPrefix = `${PREFIX}${subPrefix}`;
    Object.keys(localStorage)
      .filter((k) => k.startsWith(fullPrefix))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}
