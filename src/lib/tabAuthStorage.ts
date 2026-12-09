'use client'

import { normalizeRole } from '@/lib/roleUtils'
import { UserType } from '@/types'

const TAB_TOKEN_KEY = 'naafic_tab_token'
const TAB_USER_KEY = 'naafic_tab_user'
const TAB_ORIGINAL_USER_KEY = 'naafic_tab_original_user'
const PORTAL_SESSIONS_KEY = 'naafic_portal_sessions'

export type PortalKey =
  | 'admin'
  | 'reception'
  | 'doctor'
  | 'nurse'
  | 'lab'
  | 'radiology'
  | 'pharmacy'
  | 'role'

interface StoredPortalSession {
  token: string
  user: UserType
  updatedAt: number
}

function normalizeUserObj(u: any): UserType | null {
  if (!u || typeof u !== 'object') return null
  const displayName = u.full_name || u.name || ''
  return {
    ...u,
    full_name: displayName,
    name: displayName
  }
}

export function getPortalKeyFromRole(role?: string | null, isSuperuser?: boolean): PortalKey {
  if (isSuperuser) return 'admin'
  const r = normalizeRole(role)
  if (r === 'ADMIN' || r === 'SUPER_ADMIN') return 'admin'
  if (r === 'RECEPTIONIST') return 'reception'
  if (r === 'DOCTOR') return 'doctor'
  if (r === 'NURSE' || r === 'NURSE_SUPERVISOR') return 'nurse'
  if (r === 'LAB_TECHNICIAN') return 'lab'
  if (r === 'RADIOLOGIST' || r.includes('RADIO') || r.includes('XRAY')) return 'radiology'
  if (r === 'PHARMACIST') return 'pharmacy'
  return 'role'
}

export function getPortalKeyFromPath(pathname?: string | null): PortalKey | null {
  const path = (pathname || (typeof window !== 'undefined' ? window.location.pathname : '') || '').toLowerCase()
  if (path.startsWith('/admin')) return 'admin'
  if (path.startsWith('/reception')) return 'reception'
  if (path.startsWith('/doctor')) return 'doctor'
  if (path.startsWith('/nurse')) return 'nurse'
  if (path.startsWith('/lab')) return 'lab'
  if (path.startsWith('/radiology') || path.startsWith('/xray')) return 'radiology'
  if (path.startsWith('/pharmacy')) return 'pharmacy'
  if (path.startsWith('/role')) return 'role'
  return null
}

function readPortalSessionsMap(): Partial<Record<PortalKey, StoredPortalSession>> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(PORTAL_SESSIONS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writePortalSessionsMap(map: Partial<Record<PortalKey, StoredPortalSession>>): void {
  if (typeof window === 'undefined') return
  try {
    if (Object.keys(map).length === 0) {
      localStorage.removeItem(PORTAL_SESSIONS_KEY)
    } else {
      localStorage.setItem(PORTAL_SESSIONS_KEY, JSON.stringify(map))
    }
  } catch {}
}

function setFallbackAuthCookie(token: string | null): void {
  if (typeof window === 'undefined') return
  try {
    if (token) {
      document.cookie = `token=${token}; path=/; max-age=${30 * 24 * 60 * 60}; SameSite=Lax`
    } else {
      document.cookie = `token=; expires=${new Date(0).toUTCString()}; path=/; SameSite=Lax`
      document.cookie = `hms_auth_token=; expires=${new Date(0).toUTCString()}; path=/; SameSite=Lax`
    }
  } catch {}
}

function isValidTokenString(t: string | null | undefined): t is string {
  return Boolean(t && t !== 'undefined' && t !== 'null' && t.trim().length > 0)
}

/**
 * Hydrates THIS tab's sessionStorage once from the matching portal session
 * (for newly opened tabs via bookmarks or Ctrl+Click, or legacy localStorage migration),
 * without ever letting a DIFFERENT role/portal hijack this tab.
 */
function ensureTabSessionHydrated(): void {
  if (typeof window === 'undefined') return
  try {
    const existingTabToken = sessionStorage.getItem(TAB_TOKEN_KEY)
    if (isValidTokenString(existingTabToken)) {
      return
    }

    const pathname = window.location.pathname || ''
    // Never auto-hydrate onto auth pages so users can freely sign into another account in a new tab
    if (
      pathname === '/login' ||
      pathname === '/register' ||
      pathname.startsWith('/forgot-password') ||
      pathname.startsWith('/reset-password') ||
      pathname.startsWith('/setup-password') ||
      pathname.startsWith('/verify-email')
    ) {
      return
    }

    const routePortal = getPortalKeyFromPath(pathname)
    const portalMap = readPortalSessionsMap()

    // 1. Exact matching portal session (e.g. opened /admin/inventory in a new tab -> gets Admin session)
    if (routePortal && portalMap[routePortal]?.token && portalMap[routePortal]?.user) {
      const entry = portalMap[routePortal]!
      sessionStorage.setItem(TAB_TOKEN_KEY, entry.token)
      sessionStorage.setItem(TAB_USER_KEY, JSON.stringify(entry.user))
      return
    }

    // 2. One-time migration from legacy global localStorage ONLY if it belongs to this portal (or non-portal route)
    const legacyToken = localStorage.getItem('token')
    const legacyUserRaw = localStorage.getItem('user')
    if (isValidTokenString(legacyToken) && legacyUserRaw) {
      try {
        const legacyUser = normalizeUserObj(JSON.parse(legacyUserRaw))
        if (legacyUser) {
          const legacyPortal = getPortalKeyFromRole(legacyUser.role, legacyUser.is_superuser)
          const matchesRoute =
            !routePortal ||
            legacyPortal === routePortal ||
            (legacyPortal === 'admin' && routePortal !== 'admin')

          if (matchesRoute) {
            sessionStorage.setItem(TAB_TOKEN_KEY, legacyToken)
            sessionStorage.setItem(TAB_USER_KEY, JSON.stringify(legacyUser))
            portalMap[legacyPortal] = {
              token: legacyToken,
              user: legacyUser,
              updatedAt: Date.now()
            }
            writePortalSessionsMap(portalMap)
            return
          }
        }
      } catch {}
    }
  } catch {}
}

export function getTabToken(): string | null {
  if (typeof window === 'undefined') return null
  try {
    ensureTabSessionHydrated()
    const t = sessionStorage.getItem(TAB_TOKEN_KEY)
    return isValidTokenString(t) ? t : null
  } catch {
    return null
  }
}

export function getTabUser(): UserType | null {
  if (typeof window === 'undefined') return null
  try {
    ensureTabSessionHydrated()
    const raw = sessionStorage.getItem(TAB_USER_KEY)
    if (!raw || raw === 'undefined' || raw === 'null') return null
    return normalizeUserObj(JSON.parse(raw))
  } catch {
    try {
      sessionStorage.removeItem(TAB_USER_KEY)
    } catch {}
    return null
  }
}

export function getTabOriginalUser(): UserType | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(TAB_ORIGINAL_USER_KEY)
    if (!raw || raw === 'undefined' || raw === 'null') return null
    return normalizeUserObj(JSON.parse(raw))
  } catch {
    try {
      sessionStorage.removeItem(TAB_ORIGINAL_USER_KEY)
    } catch {}
    return null
  }
}

export function saveTabSession(accessToken: string, rawUser: UserType): void {
  if (typeof window === 'undefined') return
  const user = normalizeUserObj(rawUser) || rawUser
  const portalKey = getPortalKeyFromRole(user.role, user.is_superuser)

  try {
    // 1. Isolated per-tab storage (NEVER touched by any other tab!)
    sessionStorage.setItem(TAB_TOKEN_KEY, accessToken)
    sessionStorage.setItem(TAB_USER_KEY, JSON.stringify(user))
    sessionStorage.removeItem(TAB_ORIGINAL_USER_KEY)

    // 2. Per-portal map so opening a new tab of the SAME portal inherits the right role
    const portalMap = readPortalSessionsMap()
    portalMap[portalKey] = {
      token: accessToken,
      user,
      updatedAt: Date.now()
    }
    writePortalSessionsMap(portalMap)

    // 3. Remove legacy shared localStorage keys so no legacy fallback can bleed across portals
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    localStorage.removeItem('original_user')

    // 4. Maintain a valid fallback cookie for EventSource SSE streams (API calls always use Authorization header)
    setFallbackAuthCookie(accessToken)
  } catch {}
}

export function updateTabUser(rawUser: UserType): void {
  if (typeof window === 'undefined') return
  const user = normalizeUserObj(rawUser) || rawUser
  try {
    sessionStorage.setItem(TAB_USER_KEY, JSON.stringify(user))

    // Also update matching portal backup if token matches
    const tabToken = sessionStorage.getItem(TAB_TOKEN_KEY)
    if (isValidTokenString(tabToken)) {
      const portalKey = getPortalKeyFromRole(user.role, user.is_superuser)
      const portalMap = readPortalSessionsMap()
      if (!portalMap[portalKey] || portalMap[portalKey]?.token === tabToken) {
        portalMap[portalKey] = {
          token: tabToken,
          user,
          updatedAt: Date.now()
        }
        writePortalSessionsMap(portalMap)
      }
    }
  } catch {}
}

export function saveTabOriginalUser(rawUser: UserType): void {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.setItem(TAB_ORIGINAL_USER_KEY, JSON.stringify(normalizeUserObj(rawUser) || rawUser))
  } catch {}
}

export function clearTabOriginalUser(): void {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.removeItem(TAB_ORIGINAL_USER_KEY)
  } catch {}
}

/**
 * Signs out ONLY THIS TAB (and its own portal entry if it matches this tab's token),
 * keeping other open tabs (e.g., Admin, Doctor, Reception) completely logged in and untouched!
 */
export function clearTabSession(): void {
  if (typeof window === 'undefined') return
  try {
    const currentToken = sessionStorage.getItem(TAB_TOKEN_KEY)
    const currentUser = getTabUser()
    const currentPortal = currentUser
      ? getPortalKeyFromRole(currentUser.role, currentUser.is_superuser)
      : getPortalKeyFromPath(window.location.pathname)

    // 1. Clear THIS tab's sessionStorage
    sessionStorage.removeItem(TAB_TOKEN_KEY)
    sessionStorage.removeItem(TAB_USER_KEY)
    sessionStorage.removeItem(TAB_ORIGINAL_USER_KEY)

    // 2. Remove ONLY this portal's entry from the per-portal map (if it belongs to this token)
    const portalMap = readPortalSessionsMap()
    if (currentPortal && portalMap[currentPortal]) {
      if (!currentToken || portalMap[currentPortal]?.token === currentToken) {
        delete portalMap[currentPortal]
      }
    }
    writePortalSessionsMap(portalMap)

    // 3. Clear legacy global keys
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    localStorage.removeItem('original_user')

    // 4. Preserve SSE cookie if another tab's portal session is still active; otherwise clear cookie
    const remainingSessions = Object.values(portalMap).filter(
      (s): s is StoredPortalSession => Boolean(s && isValidTokenString(s.token))
    )
    if (remainingSessions.length > 0) {
      setFallbackAuthCookie(remainingSessions[0].token)
    } else {
      setFallbackAuthCookie(null)
    }
  } catch {}
}

/**
 * Global per-tab fetch interceptor:
 * Ensures EVERY raw fetch('/api/v1/...') anywhere in the app automatically carries
 * THIS TAB'S exact `Authorization: Bearer <tabToken>` header, preventing the shared
 * browser cookie from leaking another tab's role into this tab's API requests.
 */
export function installTabFetchInterceptor(): void {
  if (typeof window === 'undefined') return
  const w = window as any
  if (w.__naaficTabFetchInstalled) return
  w.__naaficTabFetchInstalled = true

  const nativeFetch = window.fetch.bind(window)
  window.fetch = function tabAwareFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    try {
      const urlStr =
        typeof input === 'string'
          ? input
          : input instanceof URL
          ? input.toString()
          : input?.url || ''

      const isSameOriginApi =
        urlStr.startsWith('/api/v1/') ||
        urlStr.startsWith(`${window.location.origin}/api/v1/`)

      const isPublicAuthEndpoint =
        urlStr.includes('/api/v1/auth/login') ||
        urlStr.includes('/api/v1/auth/register') ||
        urlStr.includes('/api/v1/auth/forgot-password') ||
        urlStr.includes('/api/v1/auth/reset-password') ||
        urlStr.includes('/api/v1/auth/setup-password') ||
        urlStr.includes('/api/v1/public/')

      if (isSameOriginApi && !isPublicAuthEndpoint) {
        const tabToken = getTabToken()
        if (tabToken) {
          const headers = new Headers(
            init?.headers || (typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined)
          )
          headers.set('Authorization', `Bearer ${tabToken}`)
          return nativeFetch(input, { ...init, headers })
        }
      }
    } catch {}

    return nativeFetch(input, init)
  }
}
