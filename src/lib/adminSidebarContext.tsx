'use client'

import React, { createContext, useContext, useState, useCallback, useEffect, ReactNode } from 'react'

export interface AdminSidebarContextType {
  mobileOpen: boolean
  setMobileOpen: (open: boolean) => void
  toggleMobile: () => void
  closeMobile: () => void
  collapsed: boolean
  setCollapsed: (collapsed: boolean) => void
  toggleCollapsed: () => void
}

const AdminSidebarContext = createContext<AdminSidebarContextType>({
  mobileOpen: false,
  setMobileOpen: () => {},
  toggleMobile: () => {},
  closeMobile: () => {},
  collapsed: false,
  setCollapsed: () => {},
  toggleCollapsed: () => {},
})

export const useAdminSidebar = () => useContext(AdminSidebarContext)

export function AdminSidebarProvider({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsedState] = useState(false)

  useEffect(() => {
    try {
      const saved = localStorage.getItem('naafic_admin_sidebar_collapsed')
      if (saved === 'true') setCollapsedState(true)
    } catch {}
  }, [])

  const setCollapsed = useCallback((val: boolean) => {
    setCollapsedState(val)
    try {
      localStorage.setItem('naafic_admin_sidebar_collapsed', val ? 'true' : 'false')
    } catch {}
  }, [])

  const toggleCollapsed = useCallback(() => {
    setCollapsedState(prev => {
      const next = !prev
      try {
        localStorage.setItem('naafic_admin_sidebar_collapsed', next ? 'true' : 'false')
      } catch {}
      return next
    })
  }, [])

  const toggleMobile = useCallback(() => setMobileOpen(prev => !prev), [])
  const closeMobile = useCallback(() => setMobileOpen(false), [])

  return (
    <AdminSidebarContext.Provider
      value={{
        mobileOpen,
        setMobileOpen,
        toggleMobile,
        closeMobile,
        collapsed,
        setCollapsed,
        toggleCollapsed,
      }}
    >
      {children}
    </AdminSidebarContext.Provider>
  )
}
