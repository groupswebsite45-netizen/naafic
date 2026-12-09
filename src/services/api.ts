import axios, { AxiosRequestConfig, AxiosResponse } from 'axios'
import { getTabToken, clearTabSession } from '@/lib/tabAuthStorage'

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
})

// ── Fast Admin In-Memory GET Cache & In-Flight Deduplication ─────────────────
// Keeps Admin portal route switches instant (< 100ms) while auto-invalidating
// immediately on any POST/PUT/PATCH/DELETE mutation.
const ADMIN_GET_CACHE_TTL_MS = 15000
const adminGetCache = new Map<string, { response: AxiosResponse; timestamp: number }>()
const adminInFlight = new Map<string, Promise<AxiosResponse>>()

function isOnAdminRoute(): boolean {
  if (typeof window === 'undefined') return false
  return window.location.pathname.startsWith('/admin')
}

function buildCacheKey(url: string, config?: AxiosRequestConfig): string {
  const params = config?.params ? { ...config.params } : {}
  delete (params as any)._t
  const paramStr = Object.keys(params)
    .sort()
    .map(k => `${k}=${JSON.stringify((params as any)[k])}`)
    .join('&')
  return `${url}?${paramStr}`
}

export function clearAdminApiCache() {
  adminGetCache.clear()
}

// Wrap api.get with fast Admin caching + in-flight deduplication
const originalGet = api.get.bind(api)
api.get = function cachedGet<T = any, R = AxiosResponse<T>, D = any>(
  url: string,
  config?: AxiosRequestConfig<D>
): Promise<R> {
  const bypass =
    !isOnAdminRoute() ||
    url.includes('/realtime') ||
    (config?.headers && (config.headers as any)['x-no-cache'])

  if (bypass) {
    return originalGet(url, config) as Promise<R>
  }

  const key = buildCacheKey(url, config)
  const cached = adminGetCache.get(key)
  if (cached && Date.now() - cached.timestamp < ADMIN_GET_CACHE_TTL_MS) {
    return Promise.resolve(cached.response as unknown as R)
  }

  const pending = adminInFlight.get(key)
  if (pending) {
    return pending as unknown as Promise<R>
  }

  const req = (originalGet(url, config) as Promise<R>)
    .then((res) => {
      adminGetCache.set(key, { response: res as unknown as AxiosResponse, timestamp: Date.now() })
      adminInFlight.delete(key)
      return res
    })
    .catch((err) => {
      adminInFlight.delete(key)
      throw err
    })

  adminInFlight.set(key, req as unknown as Promise<AxiosResponse>)
  return req
} as typeof api.get

// Request interceptor to attach JWT token and prevent stale browser/proxy caching
api.interceptors.request.use(
  (config) => {
    if (typeof window !== 'undefined') {
      const token = getTabToken()
      if (token) {
        config.headers.Authorization = `Bearer ${token}`
      }
    }

    const method = (config.method || 'get').toLowerCase()
    if (method !== 'get') {
      // Any mutation immediately invalidates cached Admin GET responses
      adminGetCache.clear()
    }

    // Prevent browser & proxy HTTP caching
    config.headers['Cache-Control'] = 'no-cache, no-store, must-revalidate'
    config.headers['Pragma'] = 'no-cache'
    config.headers['Expires'] = '0'

    if (method === 'get') {
      config.params = {
        ...config.params,
        _t: Date.now()
      }
    }

    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

// Response interceptor for global 401 handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (typeof window !== 'undefined' && error.response && error.response.status === 401) {
      clearTabSession()
      adminGetCache.clear()
      if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

export default api
