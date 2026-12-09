'use client'

import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode } from 'react'
import api from '@/services/api'
import { normalizeRole, getRoleRoute } from '@/lib/roleUtils'
import {
  getTabToken,
  getTabUser,
  getTabOriginalUser,
  saveTabSession,
  updateTabUser,
  saveTabOriginalUser,
  clearTabOriginalUser,
  clearTabSession,
  installTabFetchInterceptor
} from '@/lib/tabAuthStorage'
import { UserType } from '@/types'

// Install per-tab fetch interceptor immediately on client so raw fetch('/api/v1/...')
// calls always send THIS tab's Authorization token instead of the shared browser cookie.
if (typeof window !== 'undefined') {
  installTabFetchInterceptor()
}

interface AuthContextType {
  token: string | null
  user: UserType | null
  originalUser: UserType | null
  loading: boolean
  error: string | null
  isAuthenticated: boolean
  isImpersonating: boolean
  isAdmin: boolean
  isReceptionist: boolean
  isDoctor: boolean
  isLabTechnician: boolean
  isRadiologist: boolean
  login: (email: string, password: string) => Promise<UserType>
  fetchCurrentUser: () => Promise<UserType | null>
  impersonateUser: (targetUser: any) => void
  updateUserProfile: (updatedData: Partial<UserType>) => void
  stopImpersonating: () => void
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

function normalizeUserProfile(u: any): UserType | null {
  if (!u) return null
  const displayName = u.full_name || u.name || ''
  return {
    ...u,
    full_name: displayName,
    name: displayName
  }
}

function getStoredToken(): string | null {
  return getTabToken()
}

function getStoredUser(): UserType | null {
  return getTabUser()
}

function getStoredOriginalUser(): UserType | null {
  return getTabOriginalUser()
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // Synchronously initialize from localStorage on the client to avoid 1-tick unauthenticated state on page refresh
  const [token, setToken] = useState<string | null>(getStoredToken)
  const [user, setUser] = useState<UserType | null>(getStoredUser)
  const [originalUser, setOriginalUser] = useState<UserType | null>(getStoredOriginalUser)
  const [loading, setLoading] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)

  // Hydrate from localStorage after mount (client-only, avoids SSR mismatch)
  useEffect(() => {
    const storedToken = getStoredToken()
    const storedUser = getStoredUser()
    const storedOriginal = getStoredOriginalUser()
    if (storedToken) setToken(storedToken)
    if (storedUser) setUser(storedUser)
    if (storedOriginal) setOriginalUser(storedOriginal)
  }, [])

  const isAuthenticated = useMemo(() => {
    if (token) return true
    if (typeof window !== 'undefined') {
      return !!getStoredToken()
    }
    return false
  }, [token])
  const isImpersonating = useMemo(() => !!originalUser, [originalUser])

  const isAdmin = useMemo(() => {
    if (!user) return false
    const r = normalizeRole(user.role)
    return r === 'ADMIN' || r === 'SUPER_ADMIN' || !!user.is_superuser
  }, [user])

  const isReceptionist = useMemo(() => {
    if (!user) return false
    const r = normalizeRole(user.role)
    return r === 'RECEPTIONIST'
  }, [user])

  const isDoctor = useMemo(() => {
    if (!user) return false
    const r = normalizeRole(user.role)
    return r === 'DOCTOR'
  }, [user])

  const isLabTechnician = useMemo(() => {
    if (!user) return false
    const r = normalizeRole(user.role)
    return r === 'LAB_TECHNICIAN'
  }, [user])

  const isRadiologist = useMemo(() => {
    if (!user) return false
    const r = normalizeRole(user.role)
    return r === 'RADIOLOGIST'
  }, [user])

  const logout = () => {
    setToken(null)
    setUser(null)
    setOriginalUser(null)
    setError(null)
    if (typeof window !== 'undefined') {
      try {
        clearTabSession()
      } catch (e) {
        console.error('Error during logout:', e)
      }
      // Instant redirect to login page (only for THIS tab)
      window.location.href = '/login'
    }
  }

  const fetchCurrentUser = async (): Promise<UserType | null> => {
    const currentToken = token || getStoredToken()
    if (!currentToken) return null
    if (isImpersonating && user) {
      return user
    }
    try {
      const response = await api.get('/auth/me')
      const fetchedUser = normalizeUserProfile(response.data)
      if (fetchedUser) {
        setUser(fetchedUser)
        updateTabUser(fetchedUser)
      }
      return fetchedUser
    } catch (err: any) {
      // ONLY log out if the backend explicitly returned 401 Unauthorized (token invalid/expired)
      if (err?.response?.status === 401) {
        console.warn('Session expired (401), logging out...')
        logout()
        return null
      }
      // For network errors or temporary glitches, keep the cached user intact!
      return user || getStoredUser()
    }
  }

  const login = async (email: string, password: string): Promise<UserType> => {
    setLoading(true)
    setError(null)
    try {
      const response = await api.post('/auth/login', { email: email.trim().toLowerCase(), password })
      const accessToken = response.data.access_token
      const loggedUser = normalizeUserProfile(response.data.user)!
      setToken(accessToken)
      setUser(loggedUser)
      setOriginalUser(null)
      saveTabSession(accessToken, loggedUser)
      return loggedUser
    } catch (err: any) {
      const errMsg = err.response?.data?.detail || 'Authentication failed. Please check your credentials.'
      setError(errMsg)
      throw errMsg
    } finally {
      setLoading(false)
    }
  }

  const impersonateUser = (targetUser: any) => {
    if (!originalUser && user) {
      setOriginalUser({ ...user })
      saveTabOriginalUser(user)
    }

    const roleCode = normalizeRole(targetUser.role)
    const impersonatedProfile: UserType = {
      id: targetUser.id,
      full_name: targetUser.name || targetUser.full_name || 'Hospital User',
      email: targetUser.email,
      role: roleCode,
      department: targetUser.department || 'Administration',
      phone: targetUser.phone || '',
      avatar_url: targetUser.avatar_url || '',
      status: targetUser.status || 'Active',
      is_active: targetUser.status === 'Active' || targetUser.is_active !== false,
      is_superuser: roleCode === 'SUPER_ADMIN' || roleCode === 'ADMIN',
      is_impersonating: true
    }

    setUser(impersonatedProfile)
    updateTabUser(impersonatedProfile)
  }

  const updateUserProfile = (updatedData: Partial<UserType>) => {
    if (user) {
      const updatedProfile: UserType = {
        ...user,
        full_name: updatedData.full_name || updatedData.name || user.full_name,
        email: updatedData.email || user.email,
        avatar_url: updatedData.avatar_url !== undefined ? updatedData.avatar_url : user.avatar_url,
        phone: updatedData.phone || user.phone,
        department: updatedData.department || user.department,
        role: updatedData.role || user.role
      }
      setUser(updatedProfile)
      updateTabUser(updatedProfile)
    }
  }

  const stopImpersonating = () => {
    if (originalUser) {
      setUser({ ...originalUser })
      updateTabUser(originalUser)
      clearTabOriginalUser()
      setOriginalUser(null)
    }
  }

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        originalUser,
        loading,
        error,
        isAuthenticated,
        isImpersonating,
        isAdmin,
        isReceptionist,
        isDoctor,
        isLabTechnician,
        isRadiologist,
        login,
        fetchCurrentUser,
        impersonateUser,
        updateUserProfile,
        stopImpersonating,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
