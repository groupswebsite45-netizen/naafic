'use client'

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import { normalizeRole, getRoleRoute } from '@/lib/roleUtils'
import { getTabToken } from '@/lib/tabAuthStorage'

interface PortalPrivacyGuardProps {
  allowedRoles: string[]
  portalName: string
  children: React.ReactNode
}

/**
 * Custom Hook for Portal Privacy Enforcement.
 * Checks authentication & ensures the logged-in user has access.
 */
export function usePortalPrivacy(allowedRoles: string[], portalName: string = 'Workstation') {
  const { user, isAuthenticated, fetchCurrentUser } = useAuth()
  const router = useRouter()
  const [mounted, setMounted] = useState<boolean>(false)
  const [isAuthorized, setIsAuthorized] = useState<boolean>(true)
  const [deniedMessage, setDeniedMessage] = useState<string | null>(null)

  useEffect(() => {
    setMounted(true)

    try {
      const storedToken = typeof window !== 'undefined' ? getTabToken() : null
      const hasToken = !!(storedToken && storedToken !== 'null' && storedToken !== 'undefined')

      // If not authenticated, redirect to login
      if (!hasToken && !isAuthenticated) {
        setIsAuthorized(false)
        router.replace('/login')
        return
      }

      // If user profile is available, check role authorization
      if (user && allowedRoles && allowedRoles.length > 0) {
        const userRole = normalizeRole(user.role)
        const normalizedAllowed = allowedRoles.map(r => normalizeRole(r))

        const isSuperUser = !!user.is_superuser || userRole === 'SUPER_ADMIN'
        const hasDirectRole = normalizedAllowed.includes(userRole)

        // Special handling for admin portal: strictly require admin or superadmin
        if (normalizedAllowed.includes('ADMIN') || normalizedAllowed.includes('SUPER_ADMIN')) {
          if (!isSuperUser && userRole !== 'ADMIN') {
            console.warn(`Unauthorized access to ${portalName} by ${user.email} (${userRole}). Redirecting...`)
            setIsAuthorized(false)
            setDeniedMessage(`Access restricted. Your account (${user.full_name || user.email}) does not have Administrator privileges.`)
            const correctRoute = getRoleRoute(user.role)
            router.replace(correctRoute || '/login')
            return
          }
        } else if (!isSuperUser && !hasDirectRole) {
          // Other portals: allow admin/superuser or matching role
          setIsAuthorized(false)
          setDeniedMessage(`Access restricted to ${portalName}. Redirecting to your assigned workspace...`)
          const correctRoute = getRoleRoute(user.role)
          router.replace(correctRoute || '/login')
          return
        }
      }

      setIsAuthorized(true)
      setDeniedMessage(null)
    } catch (err) {
      setIsAuthorized(true)
    }
  }, [user, isAuthenticated, allowedRoles, portalName, router])

  return { isAuthorized, user, deniedMessage, mounted }
}

/**
 * PortalPrivacyGuard Wrapper Component
 * Encloses page content so unauthorized users cannot see any dashboard data.
 */
export default function PortalPrivacyGuard({
  allowedRoles,
  portalName,
  children
}: PortalPrivacyGuardProps) {
  const { isAuthorized, deniedMessage, mounted } = usePortalPrivacy(allowedRoles, portalName)

  if (!mounted) {
    return <>{children}</>
  }

  if (isAuthorized === false) {
    return (
      <div className="min-h-screen w-screen flex flex-col items-center justify-center bg-[#FAF5F8] text-slate-800 font-sans select-none p-4">
        <div className="p-7 rounded-3xl bg-white border border-rose-200 shadow-2xl flex flex-col items-center text-center max-w-md space-y-4">
          <div className="w-16 h-16 rounded-3xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center text-3xl font-bold shadow-sm">
            🔒
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-black text-slate-900">Portal Security Guard</h3>
            <p className="text-xs text-slate-600 font-medium">
              {deniedMessage || `Access to the ${portalName} is restricted. Redirecting...`}
            </p>
          </div>
          <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
            <div className="h-full bg-[#E11D48] rounded-full animate-[pulse_1s_ease-in-out_infinite] w-3/4"></div>
          </div>
        </div>
      </div>
    )
  }

  return <>{children}</>
}


