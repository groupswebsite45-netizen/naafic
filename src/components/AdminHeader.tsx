'use client'

import React, { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import { useAdminSidebar } from '@/lib/adminSidebarContext'
import HospitalNotificationCenter from '@/components/HospitalNotificationCenter'
import UserAvatar from '@/components/UserAvatar'
import UserProfileSettingsModal from '@/components/UserProfileSettingsModal'
import {
  Search,
  ChevronDown,
  Users,
  LogOut,
  Settings,
  Bell,
  X,
  Calendar,
  Menu,
  PanelLeftOpen,
  PanelLeftClose,
  User,
  KeyRound
} from 'lucide-react'

interface AdminHeaderProps {
  title: string
  subtitle?: string
  badgeText?: string
  showSearch?: boolean
  searchPlaceholder?: string
  onSearch?: (query: string) => void
}

export default function AdminHeader({
  title,
  subtitle = 'NAAFIC HOSPITAL Control System',
  badgeText,
  showSearch = false,
  searchPlaceholder = 'Search records, patients, drugs...',
  onSearch
}: AdminHeaderProps) {
  const { user, logout } = useAuth()
  const router = useRouter()
  const { toggleMobile, collapsed, toggleCollapsed } = useAdminSidebar()

  const [dateString, setDateString] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [showProfileMenu, setShowProfileMenu] = useState(false)
  const [showProfileModal, setShowProfileModal] = useState(false)
  const [profileModalTab, setProfileModalTab] = useState<'profile' | 'password'>('profile')
  const profileMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const now = new Date()
    setDateString(
      now.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      })
    )
  }, [])

  // Close profile dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setShowProfileMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('touchstart', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
    }
  }, [])

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const q = searchQuery.trim()
    if (!q) return

    if (onSearch) {
      onSearch(q)
    } else {
      router.push(`/admin/patients?search=${encodeURIComponent(q)}`)
    }
  }

  const isAdminRole = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN' || user?.is_superuser
  const adminName = isAdminRole
    ? user?.full_name || user?.name || 'System Administrator'
    : 'System Administrator'
  const adminRole = isAdminRole
    ? (user?.role || 'SUPER_ADMIN').toString().replace('_', ' ')
    : 'SUPER ADMIN'

  return (
    <>
    <header
      style={{
        background: 'linear-gradient(90deg, rgba(6, 27, 58, 0.94) 0%, rgba(10, 36, 77, 0.92) 55%, rgba(6, 27, 58, 0.95) 100%)',
        backdropFilter: 'blur(18px)',
        WebkitBackdropFilter: 'blur(18px)'
      }}
      className="sticky top-0 z-30 w-full border-b border-white/10 px-3 sm:px-5 lg:px-8 py-2.5 sm:py-3 flex items-center justify-between shadow-[0_8px_32px_rgba(6,27,58,0.22)] shrink-0 font-poppins select-none relative"
    >
      {/* Razor Hot-Pink Accent Hairline Along Bottom Edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#F50078]/70 to-transparent"
      />

      {/* Left: Mobile Drawer Toggle, Desktop Sidebar Toggle & Page Title */}
      <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
        <button
          type="button"
          onClick={toggleMobile}
          aria-label="Open Navigation"
          className="lg:hidden p-2 rounded-xl bg-white/10 text-white hover:bg-[#F50078] border border-white/15 shrink-0 transition-all duration-150 shadow-xs cursor-pointer active:scale-95"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          className="hidden lg:inline-flex p-2 rounded-xl bg-white/5 hover:bg-[#F50078]/20 text-white/75 hover:text-white border border-white/10 hover:border-[#F50078]/40 shrink-0 transition-all duration-200 cursor-pointer active:scale-95"
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>

        <div className="min-w-0 flex flex-col justify-center">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-sm sm:text-base lg:text-lg font-extrabold text-white tracking-tight leading-snug truncate">
              {title}
            </h1>
            {badgeText && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white border border-white/25 shrink-0 shadow-[0_4px_14px_rgba(245,0,120,0.4)]">
                <span className="w-1.5 h-1.5 rounded-full bg-white" />
                <span>{badgeText}</span>
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-[11px] sm:text-xs text-white/65 font-medium hidden sm:block truncate mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {/* Middle: Integrated Quick Search Bar (Optional) */}
      {showSearch && (
        <div className="hidden md:flex items-center mx-3 max-w-xs lg:max-w-sm w-full">
          <form onSubmit={handleSearchSubmit} className="relative w-full">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#F50078]">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={searchPlaceholder}
              style={{
                backgroundColor: 'rgba(4, 18, 41, 0.72)',
                color: '#FFFFFF',
                borderColor: 'rgba(255, 255, 255, 0.16)'
              }}
              className="w-full pl-9 pr-8 py-1.5 text-xs font-semibold rounded-xl placeholder:text-white/50 focus:outline-none transition-all shadow-sm font-poppins"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-white/60 hover:text-[#F50078] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>
        </div>
      )}

      {/* Right Controls: Live Status, Date, Notifications & Administrator Profile */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Intercom / Live Status Pill */}
        <div className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-white text-xs font-semibold backdrop-blur-md hover:border-[#F50078]/50 transition-colors">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F50078] opacity-80" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#F50078]" />
          </span>
          <span className="text-[11px] font-bold tracking-wide text-white/95">Intercom Live</span>
        </div>

        {/* Date Display */}
        <div className="hidden xl:inline-flex items-center gap-1.5 text-xs text-white/90 font-semibold px-3 py-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-md">
          <Calendar className="w-3.5 h-3.5 text-[#F50078]" />
          <span suppressHydrationWarning className="text-[11px] font-semibold tracking-tight">
            {dateString || 'Today'}
          </span>
        </div>

        {/* Notification Center */}
        <HospitalNotificationCenter
          portalRole="ADMIN"
          userEmail={user?.email}
          userDepartment={user?.department}
          buttonClassName="!bg-white/10 hover:!bg-[#F50078] !text-white !border-white/15 hover:!border-[#F50078] !rounded-xl !p-2 transition-all shadow-xs"
        />

        {/* Vertical Divider */}
        <div className="hidden sm:block h-6 w-px bg-white/15 mx-0.5" />

        {/* Profile Dropdown */}
        <div className="relative" ref={profileMenuRef}>
          <button
            type="button"
            onClick={() => setShowProfileMenu(prev => !prev)}
            aria-expanded={showProfileMenu}
            aria-label="User profile menu"
            className="flex items-center gap-2 sm:gap-2.5 p-1 sm:px-2.5 sm:py-1.5 rounded-xl bg-white/5 hover:bg-white/15 active:bg-white/20 transition-all cursor-pointer group border border-white/10 hover:border-[#F50078]/50"
          >
            <div className="ring-2 ring-[#F50078]/60 rounded-full">
              <UserAvatar
                name={adminName}
                src={user?.avatar_url || '/avatars/admin_avatar_1.jpg'}
                role="ADMIN"
                size="sm"
              />
            </div>
            <div className="hidden md:block text-left">
              <div className="flex items-center gap-1.5">
                <span
                  suppressHydrationWarning
                  className="text-xs font-bold text-white truncate max-w-[115px] lg:max-w-[145px] leading-tight"
                >
                  {adminName}
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
              </div>
              <div
                suppressHydrationWarning
                className="text-[9.5px] font-extrabold text-[#FF5CAA] tracking-wider uppercase leading-tight mt-0.5"
              >
                {adminRole}
              </div>
            </div>
            <ChevronDown
              className={`w-3.5 h-3.5 text-white/70 group-hover:text-[#F50078] transition-transform duration-200 ${
                showProfileMenu ? 'rotate-180 text-[#F50078]' : ''
              }`}
            />
          </button>

          {/* Profile Dropdown Menu (Navy • White • Hot Pink) */}
          {showProfileMenu && (
            <div className="absolute right-0 mt-2.5 w-64 max-w-[calc(100vw-24px)] bg-white border border-[#061B3A]/15 rounded-2xl shadow-[0_20px_50px_rgba(6,27,58,0.22)] p-2 z-50 text-xs text-[#061B3A] animate-in fade-in slide-in-from-top-2 duration-150 font-poppins">
              <div className="px-3 py-2.5 border-b border-[#061B3A]/10 mb-1.5 bg-[#061B3A] rounded-xl text-white">
                <div suppressHydrationWarning className="font-extrabold text-white truncate text-[13px]">
                  {adminName}
                </div>
                <div suppressHydrationWarning className="text-[11px] text-white/70 truncate mt-0.5 font-normal">
                  {user?.email || 'admin@naafichospital.so'}
                </div>
                <div className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-0.5 rounded-full bg-[#F50078] text-white text-[9.5px] font-black uppercase tracking-wider shadow-xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  {adminRole}
                </div>
              </div>

              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setProfileModalTab('profile')
                    setShowProfileMenu(false)
                    setShowProfileModal(true)
                  }}
                  className="w-full px-3 py-2 text-left rounded-xl hover:bg-[#FFF0F7] font-bold text-[#061B3A] flex items-center gap-2.5 cursor-pointer transition-colors group"
                >
                  <User className="w-4 h-4 text-[#061B3A] group-hover:text-[#F50078] shrink-0 transition-colors" />
                  <span>Edit Profile</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setProfileModalTab('password')
                    setShowProfileMenu(false)
                    setShowProfileModal(true)
                  }}
                  className="w-full px-3 py-2 text-left rounded-xl hover:bg-[#FFF0F7] font-bold text-[#061B3A] flex items-center gap-2.5 cursor-pointer transition-colors group"
                >
                  <KeyRound className="w-4 h-4 text-[#F50078] shrink-0" />
                  <span>Change Password</span>
                </button>

                <div className="border-t border-[#061B3A]/10 my-1" />

                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false)
                    router.push('/admin/users')
                  }}
                  className="w-full px-3 py-2 text-left rounded-xl hover:bg-[#FFF0F7] font-bold text-[#061B3A] flex items-center gap-2.5 cursor-pointer transition-colors group"
                >
                  <Users className="w-4 h-4 text-[#061B3A] group-hover:text-[#F50078] shrink-0 transition-colors" />
                  <span>Manage Users</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false)
                    router.push('/admin/notifications')
                  }}
                  className="w-full px-3 py-2 text-left rounded-xl hover:bg-[#FFF0F7] font-bold text-[#061B3A] flex items-center gap-2.5 cursor-pointer transition-colors group"
                >
                  <Bell className="w-4 h-4 text-[#F50078] shrink-0" />
                  <span>Alerts &amp; Notifications</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false)
                    router.push('/admin/settings')
                  }}
                  className="w-full px-3 py-2 text-left rounded-xl hover:bg-[#FFF0F7] font-bold text-[#061B3A] flex items-center gap-2.5 cursor-pointer transition-colors group"
                >
                  <Settings className="w-4 h-4 text-[#061B3A] group-hover:text-[#F50078] shrink-0 transition-colors" />
                  <span>System Settings</span>
                </button>
              </div>

              <div className="border-t border-[#061B3A]/10 my-1.5" />

              <button
                type="button"
                onClick={() => {
                  setShowProfileMenu(false)
                  logout()
                  router.push('/login')
                }}
                className="w-full px-3 py-2 text-left rounded-xl bg-[#FFF0F7] hover:bg-[#F50078] font-extrabold text-[#F50078] hover:text-white flex items-center gap-2.5 cursor-pointer transition-all"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>

    <UserProfileSettingsModal
      isOpen={showProfileModal}
      onClose={() => setShowProfileModal(false)}
      initialTab={profileModalTab}
      userRoleHint="ADMIN"
      portalName="Administration Portal"
    />
    </>
  )
}
