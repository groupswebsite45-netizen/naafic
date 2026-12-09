'use client'

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Bell,
  Volume2,
  VolumeX,
  FlaskConical,
  ExternalLink,
  ChevronRight,
  MessageSquare,
  AlertOctagon,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  RefreshCw
} from 'lucide-react'
import notificationService, { HospitalNotification } from '@/services/notificationService'
import { playRealtimeSound } from '@/lib/realtimeSync'

export interface LabNotificationCenterProps {
  onNavigateToNotifications?: () => void
  onOpenLabOrder?: (labRequestId: string | number) => void
  buttonClassName?: string
  align?: 'right' | 'left'
  labTechName?: string
  labRequests?: any[]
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

// Classify notification into Farin (Message/Order) or Alert (Urgent/STAT/Panic)
export function classifyLabNotification(notif: HospitalNotification): 'ALERT' | 'MESSAGE' {
  const priority = (notif.priority || '').toUpperCase()
  const type = (notif.type || '').toUpperCase()
  const title = (notif.title || '').toUpperCase()
  const msg = (notif.message || '').toUpperCase()

  if (
    priority === 'CRITICAL' ||
    priority === 'HIGH' ||
    type.includes('ALERT') ||
    type.includes('INCIDENT') ||
    title.includes('STAT') ||
    title.includes('URGENT') ||
    title.includes('CRITICAL') ||
    title.includes('EMERGENCY') ||
    msg.includes('STAT') ||
    msg.includes('CRITICAL')
  ) {
    return 'ALERT'
  }

  return 'MESSAGE'
}

export default function LabNotificationCenter({
  onNavigateToNotifications,
  onOpenLabOrder,
  buttonClassName = '',
  align = 'right',
  labTechName,
  labRequests = []
}: LabNotificationCenterProps) {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<'ALL' | 'MESSAGES' | 'ALERTS'>('ALL')
  const [notifications, setNotifications] = useState<HospitalNotification[]>([])
  const [loading, setLoading] = useState(false)
  const [markingAll, setMarkingAll] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [soundEnabled, setSoundEnabled] = useState(true)

  const dropdownRef = useRef<HTMLDivElement>(null)
  const bellButtonRef = useRef<HTMLButtonElement>(null)

  // Load sound preference
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('hms_lab_notif_sound')
      if (saved !== null) {
        setSoundEnabled(saved === 'true')
      }
    }
  }, [])

  const toggleSound = () => {
    const next = !soundEnabled
    setSoundEnabled(next)
    if (typeof window !== 'undefined') {
      localStorage.setItem('hms_lab_notif_sound', String(next))
    }
    if (next) {
      playRealtimeSound('ping')
    }
  }

  // Fetch notifications
  const loadNotifications = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true)
    setError(null)
    try {
      const data = await notificationService.getNotifications('ALL', 'ALL', 40)
      const all = data.notifications || []
      // Filter for laboratory context
      const labNotifs = all.filter(n => {
        const t = (n.type || '').toUpperCase()
        const recRole = (n.recipientRole || '').toUpperCase()
        const entity = (n.relatedEntity || '').toUpperCase()
        return (
          t === 'LAB' ||
          t === 'LAB_RESULT' ||
          entity.includes('LAB') ||
          recRole.includes('LAB') ||
          (recRole === 'ALL' && (t === 'SYSTEM' || t === 'ALERT'))
        )
      })
      setNotifications(labNotifs)
    } catch {
      setError('Failed to fetch laboratory notifications.')
    } finally {
      if (showLoader) setLoading(false)
    }
  }, [])

  // Initial load and periodic soft sync (every 15s)
  useEffect(() => {
    loadNotifications(true)
    const interval = setInterval(() => {
      loadNotifications(false)
    }, 15000)
    return () => clearInterval(interval)
  }, [loadNotifications])

  // Split into Messages (Orders/Messages) and Alerts (STAT/Critical)
  const categorized = useMemo(() => {
    const alerts: HospitalNotification[] = []
    const messages: HospitalNotification[] = []

    notifications.forEach(n => {
      if (classifyLabNotification(n) === 'ALERT') {
        alerts.push(n)
      } else {
        messages.push(n)
      }
    })

    return { alerts, messages }
  }, [notifications])

  const filteredList = useMemo(() => {
    if (activeTab === 'ALERTS') return categorized.alerts
    if (activeTab === 'MESSAGES') return categorized.messages
    return notifications
  }, [activeTab, categorized, notifications])

  const unreadCount = useMemo(() => {
    return notifications.filter(n => !n.isRead).length
  }, [notifications])

  const unreadAlertsCount = useMemo(() => {
    return categorized.alerts.filter(n => !n.isRead).length
  }, [categorized.alerts])

  const unreadMessagesCount = useMemo(() => {
    return categorized.messages.filter(n => !n.isRead).length
  }, [categorized.messages])

  // Handle outside click & Escape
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

  // Navigate directly to the Laboratory Notifications Page
  const handleGoToNotificationsPage = () => {
    setIsOpen(false)
    if (onNavigateToNotifications) {
      onNavigateToNotifications()
    } else {
      router.push('/lab/dashboard?tab=notifications')
    }
  }

  // Handle clicking on an item
  const handleItemClick = async (notif: HospitalNotification) => {
    // 1. Optimistic update
    if (!notif.isRead) {
      setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, isRead: true } : n))
      notificationService.markAsRead(notif.id).catch(() => {})
    }

    setIsOpen(false)

    // 2. Check if related entity is a lab request and we have an opener
    if (onOpenLabOrder && notif.relatedEntityId) {
      onOpenLabOrder(notif.relatedEntityId)
      return
    }

    // 3. Otherwise navigate to lab notifications tab or target route
    if (onNavigateToNotifications) {
      onNavigateToNotifications()
    } else {
      router.push(notif.targetRoute || '/lab/dashboard?tab=notifications')
    }
  }

  // Mark all as read
  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markingAll) return
    setMarkingAll(true)
    try {
      await notificationService.markAllAsRead()
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })))
    } catch (err) {
      console.warn('Failed to mark all as read:', err)
    } finally {
      setMarkingAll(false)
    }
  }

  return (
    <div className="relative inline-block text-left">
      {/* ================= BELL BUTTON TRIGGER ================= */}
      <button
        ref={bellButtonRef}
        type="button"
        onClick={() => {
          setIsOpen(prev => !prev)
          if (!isOpen) {
            loadNotifications(false)
          }
        }}
        aria-label="Laboratory Notifications"
        aria-expanded={isOpen}
        title="Laboratory Notifications & Alerts (Click to view)"
        className={`relative p-2 sm:p-2.5 rounded-xl transition-all cursor-pointer flex items-center justify-center shrink-0 border shadow-xs ${
          isOpen
            ? 'bg-[#0052CC] text-white border-blue-400 ring-2 ring-blue-400/40'
            : 'bg-[#0E2850] hover:bg-[#18386B] text-sky-200 hover:text-white border-[#1C4378]'
        } ${buttonClassName}`}
      >
        <svg
          className={`w-4 h-4 sm:w-5 sm:h-5 transition-transform ${unreadCount > 0 ? 'text-sky-100' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
          />
        </svg>

        {/* Real Unread Count Badge */}
        {unreadCount > 0 && (
          <span
            className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-white text-[9.5px] font-black flex items-center justify-center shadow-md ${
              unreadAlertsCount > 0
                ? 'bg-gradient-to-r from-[#DC2626] to-[#EF4444] animate-pulse ring-2 ring-rose-300'
                : 'bg-gradient-to-r from-[#0052CC] to-[#0070F3] ring-1 ring-blue-300'
            }`}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* ================= DROPDOWN MENU ================= */}
      {isOpen && (
        <>
          {/* Mobile Overlay */}
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-40 sm:hidden"
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
          />

          <div
            ref={dropdownRef}
            role="dialog"
            aria-label="Laboratory Notification Menu"
            className={`
              fixed sm:absolute
              top-14 sm:top-auto sm:mt-2.5
              left-1/2 -translate-x-1/2 sm:translate-x-0
              ${align === 'right' ? 'sm:left-auto sm:right-0' : 'sm:left-0 sm:right-auto'}
              w-[94vw] sm:w-[410px] max-w-[430px]
              bg-white border border-[#CBD5E1]
              rounded-2xl sm:rounded-3xl
              shadow-2xl z-50
              flex flex-col
              max-h-[85vh]
              text-slate-900
              animate-in fade-in zoom-in-95 duration-150
              overflow-hidden
            `}
          >
            {/* ── Menu Header: Branded SOMALI AMERICAN LAB ── */}
            <div className="p-3.5 sm:p-4 bg-gradient-to-r from-[#0A1E3D] via-[#0D2B59] to-[#0A2540] border-b border-[#1C4378] text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-sky-300 shrink-0 shadow-inner">
                  <FlaskConical className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-xs sm:text-sm font-extrabold text-white tracking-tight uppercase truncate">
                      Lab Notifications
                    </h3>
                    {unreadCount > 0 ? (
                      <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-black shrink-0 animate-pulse font-mono">
                        {unreadCount} New
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/30 text-emerald-300 text-[9px] font-bold shrink-0 border border-emerald-400/30">
                        All Read
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-sky-200/80 truncate">
                    Central Pathology & Diagnostics Hub
                  </p>
                </div>
              </div>

              {/* Header Action: Open Full Lab Notification Page */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleGoToNotificationsPage}
                  title="Open Full Laboratory Notifications Hub"
                  className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-[#0052CC] to-[#0070F3] hover:from-[#0066EE] hover:to-[#0088FF] text-white font-extrabold text-[10.5px] flex items-center gap-1 shadow-sm transition-all cursor-pointer active:scale-95 border border-blue-400/30"
                >
                  <span>Full Hub</span>
                  <ExternalLink className="w-3 h-3" />
                </button>

                <button
                  type="button"
                  onClick={toggleSound}
                  title={soundEnabled ? 'Alert chime enabled (Click to mute)' : 'Alert chime muted (Click to enable)'}
                  className={`p-1.5 rounded-lg border text-xs cursor-pointer transition-colors flex items-center justify-center ${
                    soundEnabled
                      ? 'bg-white/15 text-sky-200 border-white/20 hover:bg-white/25'
                      : 'bg-rose-500/20 text-rose-300 border-rose-400/30 hover:bg-rose-500/30'
                  }`}
                >
                  {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* ── Clean Tabs: All | Messages | Alerts ── */}
            <div className="px-3 pt-2 pb-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-1 shrink-0">
              <div className="flex items-center gap-1 bg-slate-200/80 p-0.5 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveTab('ALL')}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer ${
                    activeTab === 'ALL'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All ({notifications.length})
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('MESSAGES')}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'MESSAGES'
                      ? 'bg-[#0052CC] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MessageSquare className="w-3 h-3" />
                  <span>Messages</span>
                  {unreadMessagesCount > 0 && (
                    <span className="w-4 h-4 rounded-full bg-blue-100 text-[#0052CC] text-[9px] font-black flex items-center justify-center font-mono">
                      {unreadMessagesCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('ALERTS')}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'ALERTS'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <AlertOctagon className="w-3 h-3" />
                  <span>Alerts</span>
                  {unreadAlertsCount > 0 && (
                    <span className="w-4 h-4 rounded-full bg-rose-100 text-rose-700 text-[9px] font-black flex items-center justify-center animate-pulse font-mono">
                      {unreadAlertsCount}
                    </span>
                  )}
                </button>
              </div>

              {/* Mark all read */}
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  disabled={markingAll}
                  className="text-[10px] font-bold text-[#0052CC] hover:text-[#003B94] hover:underline cursor-pointer disabled:opacity-50 whitespace-nowrap pl-1"
                >
                  {markingAll ? 'Marking...' : '✓ Mark all read'}
                </button>
              )}
            </div>

            {/* ── Notification List ── */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 custom-scrollbar overscroll-contain">
              {loading && notifications.length === 0 && (
                <div className="p-8 text-center space-y-2">
                  <div className="w-7 h-7 border-2 border-[#0052CC] border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-slate-500 font-medium">Loading laboratory notifications...</p>
                </div>
              )}

              {error && notifications.length === 0 && (
                <div className="p-6 text-center space-y-2">
                  <AlertTriangle className="w-7 h-7 text-rose-500 mx-auto" />
                  <p className="text-xs text-rose-600 font-bold">{error}</p>
                  <button
                    type="button"
                    onClick={() => loadNotifications(true)}
                    className="px-3 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    Try again
                  </button>
                </div>
              )}

              {!loading && !error && filteredList.length === 0 && (
                <div className="p-8 text-center space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center mx-auto">
                    {activeTab === 'ALERTS' ? (
                      <ShieldAlert className="w-6 h-6 text-rose-600" />
                    ) : (
                      <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                    )}
                  </div>
                  <p className="text-xs font-extrabold text-slate-900">
                    {activeTab === 'ALERTS'
                      ? 'No active urgent alerts'
                      : activeTab === 'MESSAGES'
                      ? 'No pending orders or messages'
                      : 'All caught up'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    All laboratory orders, STAT requests, and alerts are handled.
                  </p>
                </div>
              )}

              {filteredList.map(notif => {
                const isAlert = classifyLabNotification(notif) === 'ALERT'
                const isUrgent = (notif.priority || '').toUpperCase() === 'CRITICAL' || (notif.priority || '').toUpperCase() === 'HIGH'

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
                      p-3 sm:p-3.5
                      transition-colors cursor-pointer
                      flex items-start gap-3
                      hover:bg-slate-50
                      active:bg-slate-100
                      ${!notif.isRead ? (isAlert ? 'bg-rose-50/40 hover:bg-rose-50/70 border-l-4 border-rose-500' : 'bg-blue-50/40 hover:bg-blue-50/70 border-l-4 border-[#0052CC]') : 'bg-white'}
                    `}
                  >
                    {/* Category Icon Badge */}
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 border shadow-2xs ${
                        isAlert
                          ? 'bg-rose-100 border-rose-200 text-rose-700'
                          : 'bg-blue-100 border-blue-200 text-blue-700'
                      }`}
                    >
                      {isAlert ? (
                        <AlertOctagon className="w-4 h-4" />
                      ) : (
                        <MessageSquare className="w-4 h-4" />
                      )}
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-[9px] font-black px-1.5 py-0.2 rounded border uppercase tracking-wider ${
                              isAlert
                                ? 'bg-rose-100 border-rose-300 text-rose-800'
                                : 'bg-blue-100 border-blue-300 text-blue-800'
                            }`}
                          >
                            {isAlert ? (isUrgent ? 'STAT / CRITICAL' : 'ALERT') : 'ORDER / MESSAGE'}
                          </span>
                          <span className="text-[10px] text-slate-400 font-semibold">
                            {formatTimeAgo(notif.createdAt)}
                          </span>
                        </div>

                        {!notif.isRead && (
                          <span className="w-2 h-2 rounded-full bg-[#0052CC] ring-2 ring-sky-200 shrink-0" title="New" />
                        )}
                      </div>

                      <p className={`text-xs leading-snug ${!notif.isRead ? 'text-slate-900 font-black' : 'text-slate-700 font-bold'}`}>
                        {notif.title}
                      </p>

                      <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed line-clamp-2">
                        {notif.message}
                      </p>

                      {/* Quick action link hint if attached to lab order */}
                      {notif.relatedEntityId && (
                        <div className="mt-1 flex items-center gap-1 text-[10px] font-extrabold text-[#0052CC]">
                          <FlaskConical className="w-3 h-3" />
                          <span>Investigate & Test</span>
                          <ChevronRight className="w-3 h-3" />
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {/* ── Menu Footer: Direct Link to Lab Notifications Hub ── */}
            <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0 text-xs">
              <span className="text-[11px] text-slate-500 font-medium">
                {filteredList.length} notifications · {unreadCount} unread
              </span>

              <button
                type="button"
                onClick={handleGoToNotificationsPage}
                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#0052CC] to-[#0070F3] hover:from-[#0066EE] hover:to-[#0088FF] text-white font-extrabold text-[11px] flex items-center gap-1.5 shadow-sm transition-all active:scale-95 cursor-pointer"
              >
                <span>View All Lab Notifications</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
