'use client'

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  FlaskConical,
  Activity,
  Pill,
  Clock,
  Bed,
  User,
  Package,
  CreditCard,
  MessageSquare,
  Settings,
  ShieldAlert,
  ArrowRight,
  ExternalLink,
  RefreshCw,
  X,
  Stethoscope,
  Trash2
} from 'lucide-react'
import notificationService, { HospitalNotification } from '@/services/notificationService'

// Module-level short cache so switching Admin pages never blocks or hammers /api/v1/notifications
const notifMemoryCache = new Map<string, { notifications: HospitalNotification[]; unreadCount: number; ts: number }>()
const NOTIF_CACHE_TTL_MS = 20000

interface HospitalNotificationCenterProps {
  // Optional callback if parent page handles in-page tab navigation (e.g. Doctor dashboard setActiveMenu)
  onNavigateTab?: (targetRoute: string, entityId?: string | null, patientId?: string | null) => boolean | void
  buttonClassName?: string
  align?: 'right' | 'left'
  portalName?: string
  portalRole?: string
  userEmail?: string
  userDepartment?: string
}

// Format human-friendly timestamps
function formatTimeAgo(dateInput: string | Date | undefined): string {
  if (!dateInput) return 'Just now'
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  if (isNaN(date.getTime())) return 'Just now'

  const now = new Date()
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000)

  if (seconds < 45) return 'Just now'
  if (seconds < 3600) {
    const mins = Math.max(1, Math.floor(seconds / 60))
    return `${mins}m ago`
  }
  if (seconds < 86400) {
    const hours = Math.floor(seconds / 3600)
    return `${hours}h ago`
  }
  if (seconds < 172800) {
    return 'Yesterday'
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

// Get icon component & styling based on notification type
function getTypeBadge(type: string, priority: string) {
  const t = (type || '').toUpperCase()
  const p = (priority || '').toUpperCase()

  if (p === 'CRITICAL' || p === 'HIGH' || t.includes('ALERT') || t.includes('INCIDENT')) {
    return {
      Icon: ShieldAlert,
      iconColor: 'text-rose-400',
      bg: 'bg-rose-50 border-rose-200 text-rose-700',
      boxBg: 'bg-rose-500/10 border-rose-500/20 text-rose-600',
      label: 'URGENT'
    }
  }

  switch (t) {
    case 'QUEUE':
      return { Icon: Activity, iconColor: 'text-emerald-500', bg: 'bg-emerald-50 border-emerald-200 text-emerald-700', boxBg: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600', label: 'QUEUE' }
    case 'LAB':
    case 'LAB_RESULT':
      return { Icon: FlaskConical, iconColor: 'text-purple-500', bg: 'bg-purple-50 border-purple-200 text-purple-700', boxBg: 'bg-purple-500/10 border-purple-500/20 text-purple-600', label: 'LAB' }
    case 'RADIOLOGY':
    case 'XRAY':
      return { Icon: Activity, iconColor: 'text-sky-500', bg: 'bg-sky-50 border-sky-200 text-sky-700', boxBg: 'bg-sky-500/10 border-sky-500/20 text-sky-600', label: 'X-RAY' }
    case 'PHARMACY':
    case 'PRESCRIPTION':
      return { Icon: Pill, iconColor: 'text-teal-500', bg: 'bg-teal-50 border-teal-200 text-teal-700', boxBg: 'bg-teal-500/10 border-teal-500/20 text-teal-600', label: 'PHARMACY' }
    case 'DEBT_REMINDER':
      return { Icon: Clock, iconColor: 'text-amber-500', bg: 'bg-amber-50 border-amber-200 text-amber-700', boxBg: 'bg-amber-500/10 border-amber-500/20 text-amber-600', label: 'DEBT' }
    case 'INPATIENT':
    case 'ADMISSION':
      return { Icon: Bed, iconColor: 'text-indigo-500', bg: 'bg-indigo-50 border-indigo-200 text-indigo-700', boxBg: 'bg-indigo-500/10 border-indigo-500/20 text-indigo-600', label: 'WARD' }
    case 'PATIENT':
      return { Icon: User, iconColor: 'text-blue-500', bg: 'bg-blue-50 border-blue-200 text-blue-700', boxBg: 'bg-blue-500/10 border-blue-500/20 text-blue-600', label: 'PATIENT' }
    case 'VITALS':
      return { Icon: Activity, iconColor: 'text-rose-500', bg: 'bg-rose-50 border-rose-200 text-rose-700', boxBg: 'bg-rose-500/10 border-rose-500/20 text-rose-600', label: 'VITALS' }
    case 'INVENTORY':
      return { Icon: Package, iconColor: 'text-amber-500', bg: 'bg-amber-50 border-amber-200 text-amber-700', boxBg: 'bg-amber-500/10 border-amber-500/20 text-amber-600', label: 'STOCK' }
    case 'PAYMENT':
      return { Icon: CreditCard, iconColor: 'text-emerald-500', bg: 'bg-emerald-50 border-emerald-200 text-emerald-700', boxBg: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600', label: 'BILLING' }
    case 'MESSAGE':
      return { Icon: MessageSquare, iconColor: 'text-cyan-500', bg: 'bg-cyan-50 border-cyan-200 text-cyan-700', boxBg: 'bg-cyan-500/10 border-cyan-500/20 text-cyan-600', label: 'MESSAGE' }
    case 'SYSTEM':
      return { Icon: Settings, iconColor: 'text-slate-500', bg: 'bg-slate-100 border-slate-200 text-slate-700', boxBg: 'bg-slate-500/10 border-slate-500/20 text-slate-600', label: 'SYSTEM' }
    default:
      return { Icon: Bell, iconColor: 'text-sky-500', bg: 'bg-slate-50 border-slate-200 text-slate-700', boxBg: 'bg-sky-500/10 border-sky-500/20 text-sky-600', label: 'NOTICE' }
  }
}

export default function HospitalNotificationCenter({
  onNavigateTab,
  buttonClassName = '',
  align = 'right',
  portalName,
  portalRole,
  userEmail,
  userDepartment
}: HospitalNotificationCenterProps) {
  const router = useRouter()
  const cacheKey = `${portalRole || 'ALL'}::${(userEmail || '').toLowerCase().trim()}`
  const cachedInit = notifMemoryCache.get(cacheKey)
  const [isOpen, setIsOpen] = useState(false)
  const [notifications, setNotifications] = useState<HospitalNotification[]>(cachedInit?.notifications || [])
  const [unreadCount, setUnreadCount] = useState(cachedInit?.unreadCount || 0)
  const [loading, setLoading] = useState(false)
  const [markingAll, setMarkingAll] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const displayPortalName = portalName || (
    portalRole === 'ADMIN' ? 'Admin' :
    portalRole === 'RECEPTIONIST' || portalRole === 'RECEPTION' ? 'Reception' :
    portalRole === 'DOCTOR' ? 'Doctor' :
    portalRole === 'NURSE' ? 'Nurse' :
    portalRole === 'LABORATORY' || portalRole === 'LAB' ? 'Laboratory' :
    portalRole === 'PHARMACY' || portalRole === 'PHARMACIST' ? 'Pharmacy' :
    portalRole === 'RADIOLOGY' || portalRole === 'RADIOLOGIST' ? 'Radiology' :
    'Hospital'
  )

  // View filter tab: 'unread' (default) vs 'all'
  const [filterMode, setFilterMode] = useState<'unread' | 'all'>('unread')

  const dropdownRef = useRef<HTMLDivElement>(null)
  const bellButtonRef = useRef<HTMLButtonElement>(null)

  // Fetch notifications from server
  const loadNotifications = useCallback(async (showLoader = false, force = false) => {
    const existing = notifMemoryCache.get(cacheKey)
    if (!force && existing && Date.now() - existing.ts < NOTIF_CACHE_TTL_MS) {
      setNotifications(existing.notifications)
      setUnreadCount(existing.unreadCount)
      return
    }
    if (showLoader && !existing) setLoading(true)
    setError(null)
    try {
      const data = await notificationService.getNotifications('ALL', 'ALL', 30, portalRole)
      const list = data.notifications || []
      const unread = data.unreadCount || 0
      notifMemoryCache.set(cacheKey, { notifications: list, unreadCount: unread, ts: Date.now() })
      setNotifications(list)
      setUnreadCount(unread)
    } catch (err: any) {
      setError('Failed to load notifications')
    } finally {
      if (showLoader) setLoading(false)
    }
  }, [portalRole, cacheKey])

  // Initial load and periodic soft sync (every 25 seconds, skipped if tab hidden)
  useEffect(() => {
    loadNotifications(true, false)
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        loadNotifications(false, true)
      }
    }, 25000)
    return () => clearInterval(interval)
  }, [loadNotifications])

  // Filter notifications specifically by portal role when provided & eliminate duplicates
  const roleFilteredNotifications = useMemo(() => {
    let list = notifications
    if (portalRole && portalRole !== 'ALL' && portalRole !== 'ADMIN') {
      const r = portalRole.toUpperCase()
      list = notifications.filter(n => {
        const t = (n.type || '').toUpperCase()
        const recRole = (n.recipientRole || '').toUpperCase()
        const entity = (n.relatedEntity || '').toUpperCase()
        
        if (r === 'RADIOLOGY' || r === 'RADIOLOGIST' || r === 'XRAY') {
          return t === 'RADIOLOGY' || t === 'XRAY' || entity.includes('RADIOLOGY') || recRole.includes('RADIO') || recRole.includes('XRAY') || (recRole === 'ALL' && (t === 'SYSTEM' || t === 'ALERT'))
        }
        if (r === 'LABORATORY' || r === 'LAB') {
          return t === 'LAB' || t === 'LAB_RESULT' || entity.includes('LAB') || recRole.includes('LAB') || (recRole === 'ALL' && (t === 'SYSTEM' || t === 'ALERT'))
        }
        if (r === 'DOCTOR') {
          return t === 'LAB_RESULT' || t === 'LAB' || t === 'RADIOLOGY' || t === 'QUEUE' || t === 'PRESCRIPTION' || t === 'PHARMACY' || recRole.includes('DOC') || (recRole === 'ALL' && (t === 'SYSTEM' || t === 'ALERT'))
        }
        if (r === 'NURSE') {
          return t === 'INPATIENT' || t === 'VITALS' || t === 'ADMISSION' || t === 'ADMISSION_REQUEST' || t === 'DISCHARGE' || recRole.includes('NURSE') || (recRole === 'HOSPITAL_WIDE' && (t === 'SYSTEM' || t === 'ALERT'))
        }
        if (r === 'PHARMACY' || r === 'PHARMACIST') {
          return t === 'PHARMACY' || t === 'PRESCRIPTION' || t === 'DEBT_REMINDER' || recRole.includes('PHARM') || (recRole === 'HOSPITAL_WIDE' && (t === 'SYSTEM' || t === 'ALERT'))
        }
        if (r === 'RECEPTION' || r === 'RECEPTIONIST') {
          return t === 'QUEUE' || t === 'PAYMENT' || t === 'PATIENT' || t === 'ADMISSION_REQUEST' || t === 'ADMISSION' || t === 'DISCHARGE' || t === 'PRESCRIPTION' || recRole.includes('RECEPT') || (recRole === 'HOSPITAL_WIDE' && (t === 'SYSTEM' || t === 'ALERT'))
        }
        return true
      })
    }

    // Deduplicate by semantic content (Title + Message excerpt + Patient + Entity)
    const seen = new Set<string>()
    return list.filter(n => {
      const normTitle = (n.title || '').trim().toLowerCase()
      const normMsg = (n.message || '').slice(0, 50).trim().toLowerCase()
      const normPid = (n.patientId || '').trim().toLowerCase()
      const normEntity = (n.relatedEntity || '').trim().toUpperCase()
      const normEntityId = (n.relatedEntityId || '').trim()

      const sig1 = `${normTitle}|${normPid}|${normMsg}`
      const sig2 = normEntity && normEntityId ? `${normEntity}|${normEntityId}` : ''

      if (seen.has(sig1) || (sig2 && seen.has(sig2))) {
        return false
      }
      seen.add(sig1)
      if (sig2) seen.add(sig2)
      return true
    })
  }, [notifications, portalRole])

  const effectiveUnreadCount = useMemo(() => {
    return roleFilteredNotifications.filter(n => !n.isRead).length
  }, [roleFilteredNotifications])

  // Items displayed in popover based on active tab ('unread' vs 'all')
  const displayedNotifications = useMemo(() => {
    if (filterMode === 'unread') {
      return roleFilteredNotifications.filter(n => !n.isRead)
    }
    return roleFilteredNotifications
  }, [roleFilteredNotifications, filterMode])

  // Handle outside click & Escape key
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node) &&
        bellButtonRef.current &&
        !bellButtonRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false)
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      document.addEventListener('touchstart', handleClickOutside)
      document.addEventListener('keydown', handleKeyDown)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  // Individual Dismiss / Mark as Read without navigating away
  const handleDismiss = async (e: React.MouseEvent, notif: HospitalNotification) => {
    e.stopPropagation()
    // Optimistically mark as read
    setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, isRead: true } : n))
    setUnreadCount(prev => Math.max(0, prev - 1))
    // Persist in database
    notificationService.markAsRead(notif.id).catch(() => {})
  }

  // Individual Delete / Dismiss permanently
  const handleDeleteNotification = async (e: React.MouseEvent, notif: HospitalNotification) => {
    e.stopPropagation()
    setNotifications(prev => prev.filter(n => n.id !== notif.id))
    if (!notif.isRead) {
      setUnreadCount(prev => Math.max(0, prev - 1))
    }
    notificationService.deleteNotification(notif.id).catch(() => {})
  }

  // Mark single item as read and navigate to exact entity route
  const handleItemClick = async (notif: HospitalNotification) => {
    // 1. Optimistic UI update
    if (!notif.isRead) {
      setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, isRead: true } : n))
      setUnreadCount(prev => Math.max(0, prev - 1))
      // 2. Persist in database
      notificationService.markAsRead(notif.id).catch(() => {})
    }

    // 3. Close panel
    setIsOpen(false)

    // 4. Handle navigation
    if (notif.targetRoute) {
      // Check if parent component wants to handle in-page tab change
      if (onNavigateTab) {
        const handled = onNavigateTab(notif.targetRoute, notif.relatedEntityId, notif.patientId)
        if (handled) return
      }

      router.push(notif.targetRoute)
    }
  }

  // Mark all notifications as read
  const handleMarkAllRead = async () => {
    if (effectiveUnreadCount === 0 || markingAll) return
    setMarkingAll(true)
    try {
      await notificationService.markAllAsRead(portalRole)
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })))
      setUnreadCount(0)
    } catch (err) {
      console.warn('Failed to mark all as read:', err)
    } finally {
      setMarkingAll(false)
    }
  }

  return (
    <div className="relative inline-block text-left">
      {/* ================= NOTIFICATION BELL TRIGGER BUTTON ================= */}
      <button
        ref={bellButtonRef}
        type="button"
        onClick={() => {
          setIsOpen(prev => !prev)
          if (!isOpen) {
            loadNotifications(false)
          }
        }}
        aria-label="Hospital Notifications"
        aria-expanded={isOpen}
        title="Hospital Notifications"
        className={`relative p-2 sm:p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 border border-slate-200 transition-all cursor-pointer flex items-center justify-center shrink-0 ${buttonClassName}`}
      >
        <svg className="w-4 h-4 sm:w-5 sm:h-5 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
          />
        </svg>

        {/* Real Unread Count Badge */}
        {effectiveUnreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D32F2F] text-white text-[9.5px] font-black flex items-center justify-center shadow-md animate-pulse">
            {effectiveUnreadCount > 99 ? '99+' : effectiveUnreadCount}
          </span>
        )}
      </button>

      {/* ================= NOTIFICATION POPUP PANEL / DROPDOWN ================= */}
      {isOpen && (
        <>
          {/* Mobile Overlay Backdrop */}
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs z-40 sm:hidden"
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
          />

          <div
            ref={dropdownRef}
            role="dialog"
            aria-label="Notification Center"
            className={`
              fixed sm:absolute
              top-14 sm:top-auto sm:mt-2.5
              left-1/2 -translate-x-1/2 sm:translate-x-0
              ${align === 'right' ? 'sm:left-auto sm:right-0' : 'sm:left-0 sm:right-auto'}
              w-[94vw] sm:w-[440px] max-w-[460px]
              bg-white border border-slate-200/90
              rounded-3xl
              shadow-2xl z-50
              flex flex-col
              max-h-[82vh] sm:max-h-[85vh]
              text-slate-900
              animate-in fade-in zoom-in-95 duration-150
              overflow-hidden
            `}
          >
            {/* ================= PANEL HEADER WITH HOSPITAL BRAND GRADIENT ================= */}
            <div className="bg-gradient-to-r from-[#0a192f] via-[#0f2d59] to-[#1e40af] text-white shrink-0 border-b border-cyan-500/20 relative overflow-hidden">
              <div className="absolute -right-8 -top-8 w-28 h-28 bg-cyan-500/10 rounded-full blur-xl pointer-events-none" />
              
              {/* Row 1: Brand Title, Unread Status, See All & Close */}
              <div className="px-4 sm:px-5 pt-3.5 pb-2.5 flex items-center justify-between gap-2 relative z-10">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center text-cyan-300 shrink-0 shadow-inner">
                    <Bell className="w-4 h-4 text-cyan-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm text-white tracking-tight truncate">
                        {displayPortalName ? `${displayPortalName} Notifications` : 'Notifications'}
                      </span>
                      {effectiveUnreadCount > 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/80 text-white text-[10px] font-black border border-rose-300/40 shadow-xs shrink-0">
                          {effectiveUnreadCount} New
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 text-[10px] font-bold border border-emerald-300/30 shrink-0">
                          Caught up
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false)
                      if (onNavigateTab) {
                        const handled = onNavigateTab('/notifications')
                        if (handled) return
                      }
                      router.push(portalRole === 'ADMIN' || portalRole === 'SUPER_ADMIN' ? '/admin/notifications' : '/notifications')
                    }}
                    className="px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-cyan-200 hover:text-white font-extrabold text-[11px] inline-flex items-center gap-1 transition-all border border-white/15 whitespace-nowrap shadow-xs cursor-pointer"
                    title="Open Full Notification Center"
                  >
                    <span>See All</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="text-white/70 hover:text-white p-1 rounded-lg bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
                    title="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Row 2: Tabs (Unread vs All) and "Mark all read" button */}
              <div className="px-4 sm:px-5 py-2 bg-black/25 border-t border-white/10 flex items-center justify-between gap-2 relative z-10 text-xs">
                <div className="flex items-center gap-1 p-0.5 bg-black/30 rounded-xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => setFilterMode('unread')}
                    className={`px-3 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                      filterMode === 'unread'
                        ? 'bg-cyan-500 text-white shadow-xs font-black'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    Unread ({effectiveUnreadCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('all')}
                    className={`px-3 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                      filterMode === 'all'
                        ? 'bg-white/20 text-white shadow-xs font-black'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    All ({roleFilteredNotifications.length})
                  </button>
                </div>

                {effectiveUnreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    disabled={markingAll}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-400/20 hover:bg-cyan-400/30 text-cyan-200 hover:text-white text-[11px] font-extrabold border border-cyan-300/30 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{markingAll ? 'Marking...' : 'Mark all read'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* ================= NOTIFICATION LIST ================= */}
            <div className={`w-full flex-1 overflow-y-auto ${displayedNotifications.length > 0 ? 'divide-y divide-slate-100' : ''} custom-scrollbar-light overscroll-contain ${displayedNotifications.length === 0 ? 'flex flex-col items-center justify-center min-h-[300px]' : ''}`}>
              {/* Loading State */}
              {loading && roleFilteredNotifications.length === 0 && (
                <div className="p-8 text-center space-y-2 flex flex-col items-center justify-center my-auto w-full">
                  <div className="w-8 h-8 border-2 border-[#1e40af] border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-slate-500 font-medium">Loading notifications...</p>
                </div>
              )}

              {/* Error State */}
              {error && roleFilteredNotifications.length === 0 && (
                <div className="p-8 text-center space-y-3 flex flex-col items-center justify-center my-auto w-full">
                  <AlertTriangle className="w-7 h-7 text-rose-500 mx-auto" />
                  <p className="text-xs text-rose-600 font-bold">{error}</p>
                  <button
                    type="button"
                    onClick={() => loadNotifications(true)}
                    className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-bold text-slate-700 cursor-pointer transition-all"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Empty State: Caught up in unread - 100% Strictly Centered */}
              {!loading && !error && displayedNotifications.length === 0 && (
                <div 
                  className="w-full flex-1 flex flex-col items-center justify-center text-center px-4 py-10 m-0"
                  style={{ textAlign: 'center', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}
                >
                  {/* Centered Check Icon */}
                  <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center mx-auto mb-3.5 shadow-xs">
                    <CheckCircle2 className="w-7 h-7 text-emerald-600" />
                  </div>

                  {/* Centered Text Elements */}
                  <div className="w-full flex flex-col items-center justify-center text-center space-y-1.5 px-2" style={{ textAlign: 'center', width: '100%' }}>
                    <h5 
                      className="text-sm font-extrabold text-slate-900 tracking-tight text-center w-full block m-0"
                      style={{ textAlign: 'center', width: '100%' }}
                    >
                      {filterMode === 'unread' ? "You're all caught up!" : "No notifications found"}
                    </h5>
                    <p 
                      className="text-xs text-slate-500 text-center w-full block leading-relaxed m-0"
                      style={{ textAlign: 'center', width: '100%' }}
                    >
                      {filterMode === 'unread' 
                        ? `No pending unread alerts for ${displayPortalName || 'your department'}.`
                        : `No notifications recorded yet.`}
                    </p>
                  </div>

                  {/* Centered Action Button */}
                  {filterMode === 'unread' && roleFilteredNotifications.length > 0 && (
                    <div className="mt-4 w-full flex items-center justify-center text-center" style={{ textAlign: 'center', width: '100%' }}>
                      <button
                        type="button"
                        onClick={() => setFilterMode('all')}
                        className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-2xs hover:shadow-xs active:scale-98"
                      >
                        <span>View Notification History ({roleFilteredNotifications.length})</span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Notification Rows */}
              {displayedNotifications.map((notif) => {
                const badge = getTypeBadge(notif.type, notif.priority)
                const BadgeIcon = badge.Icon
                return (
                  <div
                    key={notif.id}
                    onClick={() => handleItemClick(notif)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        handleItemClick(notif)
                      }
                    }}
                    className={`
                      p-3.5 sm:p-4
                      transition-all cursor-pointer
                      flex items-start gap-3
                      min-h-[56px]
                      hover:bg-slate-50
                      active:bg-slate-100
                      ${!notif.isRead ? 'bg-sky-50/50 hover:bg-sky-50/80 border-l-4 border-l-blue-600' : 'bg-white opacity-85'}
                    `}
                  >
                    {/* Icon Badge */}
                    <div className={`w-8 h-8 rounded-xl border flex items-center justify-center text-sm shrink-0 mt-0.5 shadow-2xs ${badge.boxBg}`}>
                      <BadgeIcon className="w-4 h-4" />
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5 mb-0.5">
                        <span className={`text-[9.5px] font-black px-1.5 py-0.2 rounded border uppercase tracking-wider ${badge.bg}`}>
                          {badge.label}
                        </span>
                        <span className="text-[10px] text-slate-400 font-semibold shrink-0 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-300" />
                          {formatTimeAgo(notif.createdAt)}
                        </span>
                      </div>

                      <p className={`text-xs text-slate-900 leading-snug ${!notif.isRead ? 'font-black' : 'font-bold'}`}>
                        {notif.title}
                      </p>

                      <p className="text-[11px] text-slate-600 mt-0.5 leading-normal line-clamp-2">
                        {notif.message}
                      </p>

                      {/* Patient / Entity Tag if available */}
                      {notif.patientId && (
                        <div className="mt-1.5 flex items-center gap-2">
                          <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                            Patient: #{notif.patientId}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Actions: Dismiss / Delete buttons + Unread indicator / arrow */}
                    <div className="shrink-0 flex items-center gap-1.5 self-center pl-1">
                      {!notif.isRead && (
                        <button
                          type="button"
                          onClick={(e) => handleDismiss(e, notif)}
                          title="Mark as read"
                          className="p-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-500 hover:text-emerald-700 border border-slate-200 hover:border-emerald-300 transition-all cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => handleDeleteNotification(e, notif)}
                        title="Delete notification"
                        className="p-1 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 hover:border-rose-300 transition-all cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      {!notif.isRead ? (
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600 ring-2 ring-sky-200 shrink-0 ml-0.5" title="Unread" />
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5 text-slate-300" />
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {/* ================= PANEL FOOTER ================= */}
            <div className="px-4 sm:px-5 py-3 bg-slate-50/95 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0 text-xs">
              <span className="text-[11px] text-slate-500 font-semibold whitespace-nowrap">
                {filterMode === 'unread' 
                  ? `${effectiveUnreadCount} unread alert${effectiveUnreadCount === 1 ? '' : 's'}`
                  : `${roleFilteredNotifications.length} total alert${roleFilteredNotifications.length === 1 ? '' : 's'}`
                }
              </span>

              <button
                type="button"
                onClick={() => {
                  setIsOpen(false)
                  if (onNavigateTab) {
                    const handled = onNavigateTab('/notifications')
                    if (handled) return
                  }
                  router.push(portalRole === 'ADMIN' || portalRole === 'SUPER_ADMIN' ? '/admin/notifications' : '/notifications')
                }}
                className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#0a192f] via-[#0f2d59] to-[#1e40af] hover:brightness-110 text-white font-extrabold text-[11px] inline-flex items-center gap-1.5 shadow-xs transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Notification Center</span>
                <ArrowRight className="w-3.5 h-3.5 text-cyan-300" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
