/**
 * In-memory client-side cache for Admin pages (SWR pattern)
 * Keeps admin navigation instant (0ms perceived delay)
 */

type CacheEntry<T> = {
  data: T
  timestamp: number
}

const memoryCache = new Map<string, CacheEntry<any>>()

export const adminCache = {
  get<T>(key: string, maxAgeMs = 60000): T | null {
    const entry = memoryCache.get(key)
    if (!entry) return null
    if (Date.now() - entry.timestamp > maxAgeMs) {
      return null
    }
    return entry.data as T
  },

  getAny<T>(key: string): T | null {
    const entry = memoryCache.get(key)
    return entry ? (entry.data as T) : null
  },

  set<T>(key: string, data: T, _ttlMs?: number): void {
    memoryCache.set(key, {
      data,
      timestamp: Date.now()
    })
  },

  invalidate(key: string): void {
    memoryCache.delete(key)
  },

  clear(): void {
    memoryCache.clear()
  }
}

export default adminCache
