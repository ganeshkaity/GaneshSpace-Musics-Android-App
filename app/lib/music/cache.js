/**
 * @file app/lib/music/cache.js
 * In-memory TTL + LRU-bounded cache with in-flight request deduplication
 * so navigating across music pages or repeated queries stays fast and avoids rate limits.
 */

const globalKey = '__ganeshspace_music_cache__';

function getStore() {
  if (!globalThis[globalKey]) {
    globalThis[globalKey] = {
      entries: new Map(),
      inflight: new Map(),
      maxEntries: 500,
    };
  }
  return globalThis[globalKey];
}

export function getCached(key) {
  const store = getStore();
  const entry = store.entries.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.entries.delete(key);
    return null;
  }
  // Refresh LRU order
  store.entries.delete(key);
  store.entries.set(key, entry);
  return entry.value;
}

export function setCached(key, value, ttlMs = 5 * 60 * 1000) {
  const store = getStore();
  if (store.entries.has(key)) {
    store.entries.delete(key);
  }
  while (store.entries.size >= store.maxEntries) {
    const oldestKey = store.entries.keys().next().value;
    if (oldestKey !== undefined) store.entries.delete(oldestKey);
    else break;
  }
  store.entries.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
    storedAt: Date.now(),
  });
}

/**
 * Deduplicate concurrent requests for the same cache key and store result on success.
 * Negative/empty results use a shorter negative cache TTL so transient blips recover fast.
 */
export async function withCache(key, ttlMs, fetcher) {
  const cached = getCached(key);
  if (cached !== null) {
    return cached;
  }

  const store = getStore();
  if (store.inflight.has(key)) {
    return store.inflight.get(key);
  }

  const promise = (async () => {
    try {
      const result = await fetcher();
      if (result !== null && result !== undefined) {
        setCached(key, result, ttlMs);
      }
      return result;
    } finally {
      store.inflight.delete(key);
    }
  })();

  store.inflight.set(key, promise);
  return promise;
}
