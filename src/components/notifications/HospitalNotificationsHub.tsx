'use client'

import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
  Bell,
  ShieldAlert,
  AlertTriangle,
  FlaskConical,
  Activity,
  Pill,
  Clock,
  Bed,
  User,
  Search,
  CheckCircle2,
  Trash2,
  RefreshCw,
  X,
  ExternalLink,
  ChevronRight,
  Filter,
  Sparkles,
  Inbox,
  Radio,
  FileText
} from 'lucide-react'
import notificationService, { HospitalNotification } from '@/services/notificationService'

interface HospitalNotificationsHubProps {
  portalRole?: string
  portalName?: string
  onNavigateTab?: (targetRoute: string, entityId?: string | null, patientId?: string | null) => boolean | void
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
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

// Get icon component & styling based on notification type
function getTypeBadgeMeta(type: string, priority: string) {
  const t = (type || '').toUpperCase()
  const p = (priority || '').toUpperCase()

  if (p === 'CRITICAL' || p === 'HIGH' || t.includes('ALERT') || t.includes('INCIDENT') || t === 'VITALS') {
    return {
      Icon: ShieldAlert,
      iconColor: 'text-rose-500',
      badgeBg: 'bg-rose-50 text-rose-700 border-rose-200',
      cardBorder: 'border-l-4 border-l-rose-500 bg-gradient-to-r from-rose-50/40 via-white to-white',
      avatarBg: 'bg-rose-500/10 border border-rose-500/30 text-rose-600',
      label: p === 'CRITICAL' ? 'CRITICAL ALERT' : 'URGENT ALERT'
    }
  }

  switch (t) {
    case 'QUEUE':
      return {
        Icon: Activity,
        iconColor: 'text-emerald-500',
        badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        cardBorder: 'border-l-4 border-l-emerald-500 hover:border-emerald-300',
        avatarBg: 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-600',
        label: 'QUEUE ARRIVAL'
      }
    case 'LAB':
    case 'LAB_RESULT':
      return {
        Icon: FlaskConical,
        iconColor: 'text-purple-500',
        badgeBg: 'bg-purple-50 text-purple-700 border-purple-200',
        cardBorder: 'border-l-4 border-l-purple-500 hover:border-purple-300',
        avatarBg: 'bg-purple-500/10 border border-purple-500/30 text-purple-600',
        label: 'LAB DIAGNOSTICS'
      }
    case 'RADIOLOGY':
    case 'XRAY':
      return {
        Icon: Radio,
        iconColor: 'text-sky-500',
        badgeBg: 'bg-sky-50 text-sky-700 border-sky-200',
        cardBorder: 'border-l-4 border-l-sky-500 hover:border-sky-300',
        avatarBg: 'bg-sky-500/10 border border-sky-500/30 text-sky-600',
        label: 'RADIOLOGY SCAN'
      }
    case 'PHARMACY':
    case 'PRESCRIPTION':
      return {
        Icon: Pill,
        iconColor: 'text-teal-500',
        badgeBg: 'bg-teal-50 text-teal-700 border-teal-200',
        cardBorder: 'border-l-4 border-l-teal-500 hover:border-teal-300',
        avatarBg: 'bg-teal-500/10 border border-teal-500/30 text-teal-600',
        label: 'PRESCRIPTION / RX'
      }
    case 'INPATIENT':
    case 'ADMISSION':
      return {
        Icon: Bed,
        iconColor: 'text-indigo-500',
        badgeBg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        cardBorder: 'border-l-4 border-l-indigo-500 hover:border-indigo-300',
        avatarBg: 'bg-indigo-500/10 border border-indigo-500/30 text-indigo-600',
        label: 'WARD ADMISSION'
      }
    case 'PATIENT':
      return {
        Icon: User,
        iconColor: 'text-blue-500',
        badgeBg: 'bg-blue-50 text-blue-700 border-blue-200',
        cardBorder: 'border-l-4 border-l-blue-500 hover:border-blue-300',
        avatarBg: 'bg-blue-500/10 border border-blue-500/30 text-blue-600',
        label: 'PATIENT DIRECTORY'
      }
    default:
      return {
        Icon: Bell,
        iconColor: 'text-sky-600',
        badgeBg: 'bg-slate-100 text-slate-700 border-slate-200',
        cardBorder: 'border-l-4 border-l-slate-400 hover:border-slate-300',
        avatarBg: 'bg-slate-500/10 border border-slate-500/30 text-slate-600',
        label: 'NOTIFICATION'
      }
  }
}

export default function HospitalNotificationsHub({
  portalRole = 'DOCTOR',
  portalName = 'Doctor',
  onNavigateTab
}: HospitalNotificationsHubProps) {
  const router = useRouter()

  // State
  const [notifications, setNotifications] = useState<HospitalNotification[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  // Main Category Tab: 'ALL' | 'ALERTS' | 'NOTIFICATIONS'
  const [activeCategory, setActiveCategory] = useState<'ALL' | 'ALERTS' | 'NOTIFICATIONS'>('ALL')

  // Status Filter Pill: 'ALL' | 'UNREAD' | 'READ'
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNREAD' | 'READ'>('ALL')

  // Load notifications from API
  const loadData = useCallback(async (showRefreshing = false) => {
    if (showRefreshing) setRefreshing(true)
    try {
      const res = await notificationService.getNotifications('ALL', 'ALL', 100, portalRole)
      setNotifications(res.notifications || [])
    } catch (err) {
      console.warn('Failed to load notifications hub data:', err)
    } finally {
      setLoading(false)
      if (showRefreshing) setRefreshing(false)
    }
  }, [portalRole])

  useEffect(() => {
    loadData(false)
    const timer = setInterval(() => {
      loadData(false)
    }, 15000)
    return () => clearInterval(timer)
  }, [loadData])

  // Mark all as read
  const handleMarkAllRead = async () => {
    if (actionLoading) return
    setActionLoading(true)
    try {
      await notificationService.markAllAsRead(portalRole)
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })))
    } catch (err) {
      console.warn('Error marking all as read:', err)
    } finally {
      setActionLoading(false)
    }
  }

  // Clear all or clear read notifications
  const handleClearAll = async (clearReadOnly = false) => {
    const confirmMsg = clearReadOnly
      ? 'Ma hubtaa inaad tirtirto dhamaan ogeysiisyada la akhriyey?'
      : 'Ma hubtaa inaad wada tirtirto dhamaan fariimaha iyo ogeysiisyada?'
    
    if (!window.confirm(confirmMsg)) return

    if (actionLoading) return
    setActionLoading(true)
    try {
      await notificationService.clearAllNotifications({ clearReadOnly })
      if (clearReadOnly) {
        setNotifications(prev => prev.filter(n => !n.isRead))
      } else {
        setNotifications([])
      }
    } catch (err) {
      console.warn('Error clearing notifications:', err)
    } finally {
      setActionLoading(false)
    }
  }

  // Mark single as read
  const handleMarkSingleRead = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation()
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n))
    notificationService.markAsRead(id).catch(() => {})
  }

  // Delete single notification
  const handleDeleteSingle = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation()
    setNotifications(prev => prev.filter(n => n.id !== id))
    notificationService.deleteNotification(id).catch(() => {})
  }

  // Click single notification card
  const handleCardClick = (notif: HospitalNotification) => {
    if (!notif.isRead) {
      setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, isRead: true } : n))
      notificationService.markAsRead(notif.id).catch(() => {})
    }

    if (notif.targetRoute) {
      if (onNavigateTab) {
        const handled = onNavigateTab(notif.targetRoute, notif.relatedEntityId, notif.patientId)
        if (handled) return
      }
      router.push(notif.targetRoute)
    }
  }

  // Deduplicate notifications by semantic signature
  const uniqueNotifications = useMemo(() => {
    const seen = new Set<string>()
    return notifications.filter(n => {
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
  }, [notifications])

  // Computed metrics
  const totalCount = uniqueNotifications.length
  const unreadCount = uniqueNotifications.filter(n => !n.isRead).length
  const alertsList = useMemo(() => {
    return uniqueNotifications.filter(n => {
      const p = (n.priority || '').toUpperCase()
      const t = (n.type || '').toUpperCase()
      return p === 'CRITICAL' || p === 'HIGH' || t === 'ALERT' || t === 'CRITICAL' || t === 'VITALS' || t === 'EMERGENCY' || t.includes('ALERT')
    })
  }, [uniqueNotifications])

  const alertsCount = alertsList.length
  const unreadAlertsCount = alertsList.filter(n => !n.isRead).length
  const regularNotifsCount = totalCount - alertsCount

  // Filtered items
  const filteredNotifications = useMemo(() => {
    return uniqueNotifications.filter(n => {
      const p = (n.priority || '').toUpperCase()
      const t = (n.type || '').toUpperCase()
      const isAlert = p === 'CRITICAL' || p === 'HIGH' || t === 'ALERT' || t === 'CRITICAL' || t === 'VITALS' || t === 'EMERGENCY' || t.includes('ALERT')

      // 1. Category Filter
      if (activeCategory === 'ALERTS' && !isAlert) return false
      if (activeCategory === 'NOTIFICATIONS' && isAlert) return false

      // 2. Status Filter
      if (statusFilter === 'UNREAD' && n.isRead) return false
      if (statusFilter === 'READ' && !n.isRead) return false

      // 3. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const titleMatch = (n.title || '').toLowerCase().includes(q)
        const msgMatch = (n.message || '').toLowerCase().includes(q)
        const patientMatch = (n.patientId || '').toLowerCase().includes(q)
        const typeMatch = (n.type || '').toLowerCase().includes(q)
        if (!titleMatch && !msgMatch && !patientMatch && !typeMatch) return false
      }

      return true
    })
  }, [notifications, activeCategory, statusFilter, searchQuery])

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-200">
      {/* ======================================================== */}
      {/* 1. DARK HERO BRAND HEADER BANNER */}
      {/* ======================================================== */}
      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-r from-[#0A1A33] via-[#0D264E] to-[#0A1A33] text-white p-4 sm:p-6 lg:p-8 shadow-xl border border-sky-950">
        <div className="absolute -right-16 -top-16 w-64 h-64 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute right-32 -bottom-16 w-64 h-64 bg-rose-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-rose-600 via-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-lg ring-4 ring-white/10 shrink-0">
              <Bell className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight">
                  Hospital Alerts & Notifications Center
                </h1>
                <span className="text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30">
                  {portalName} Live Feed
                </span>
              </div>
              <p className="text-xs sm:text-sm text-sky-100/80 font-medium mt-1">
                Real-time clinical alerts, diagnostic results, patient arrivals, and workflow notifications.
              </p>
            </div>
          </div>

          {/* Quick Refresh Sync Button */}
          <div className="flex items-center gap-2 self-start md:self-auto">
            <button
              type="button"
              onClick={() => loadData(true)}
              disabled={refreshing}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white transition-all flex items-center gap-2 cursor-pointer shadow-xs active:scale-95 disabled:opacity-60"
              title="Sync with live database"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-300 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Syncing...' : 'Live Sync'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 2. STAT KPI CARDS (Vibrant Gradient Cards) */}
      {/* ======================================================== */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 font-['Poppins',sans-serif]">
        {/* Card 1: Total Active Feed */}
        <div
          onClick={() => { setActiveCategory('ALL'); setStatusFilter('ALL') }}
          className={`bg-gradient-to-br from-[#08203E] via-[#0E3A6E] to-[#0070F3] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-[#38BDF8]/60 shadow-lg shadow-[#0070F3]/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${
            activeCategory === 'ALL' && statusFilter === 'ALL' ? 'ring-4 ring-sky-300/50 scale-[1.02]' : 'opacity-95 hover:opacity-100'
          }`}
        >
          <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
          <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
            <span className="text-[11px] sm:text-xs font-black text-sky-200 uppercase tracking-wider truncate">
              Total Notifications
            </span>
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
              <Inbox className="w-5 h-5 text-sky-200" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
            {totalCount}
          </div>
          <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-sky-100/90 font-semibold relative z-10">
            <span className="truncate">All active hospital records</span>
            <span className="text-sky-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
          </div>
        </div>

        {/* Card 2: Clinical Alerts (Rose Gradient) */}
        <div
          onClick={() => { setActiveCategory('ALERTS'); setStatusFilter('ALL') }}
          className={`bg-gradient-to-br from-[#4A0404] via-[#7F1D1D] to-[#DC2626] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-rose-400/60 shadow-lg shadow-rose-950/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${
            activeCategory === 'ALERTS' ? 'ring-4 ring-rose-300/50 scale-[1.02]' : 'opacity-95 hover:opacity-100'
          }`}
        >
          <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
          <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
            <span className="text-[11px] sm:text-xs font-black text-rose-200 uppercase tracking-wider truncate">
              🚨 Clinical Alerts
            </span>
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
              <ShieldAlert className="w-5 h-5 text-rose-200" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
            {alertsCount}
          </div>
          <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-rose-100/90 font-semibold relative z-10">
            <span className="truncate">{unreadAlertsCount} unread urgent cases</span>
            <span className="text-rose-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
          </div>
        </div>

        {/* Card 3: Routine Notifications (Royal Purple Gradient) */}
        <div
          onClick={() => { setActiveCategory('NOTIFICATIONS'); setStatusFilter('ALL') }}
          className={`bg-gradient-to-br from-[#3B0764] via-[#581C87] to-[#9333EA] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-purple-400/60 shadow-lg shadow-purple-950/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${
            activeCategory === 'NOTIFICATIONS' ? 'ring-4 ring-purple-300/50 scale-[1.02]' : 'opacity-95 hover:opacity-100'
          }`}
        >
          <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
          <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
            <span className="text-[11px] sm:text-xs font-black text-purple-200 uppercase tracking-wider truncate">
              🔔 Notifications
            </span>
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
              <Bell className="w-5 h-5 text-purple-200" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
            {regularNotifsCount}
          </div>
          <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-purple-100/90 font-semibold relative z-10">
            <span className="truncate">Results & arrivals</span>
            <span className="text-purple-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
          </div>
        </div>

        {/* Card 4: Unread Status (Emerald Gradient) */}
        <div
          onClick={() => setStatusFilter(statusFilter === 'UNREAD' ? 'ALL' : 'UNREAD')}
          className={`bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#10B981] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-emerald-400/60 shadow-lg shadow-emerald-950/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${
            statusFilter === 'UNREAD' ? 'ring-4 ring-emerald-300/50 scale-[1.02]' : 'opacity-95 hover:opacity-100'
          }`}
        >
          <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
          <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
            <span className="text-[11px] sm:text-xs font-black text-emerald-200 uppercase tracking-wider truncate">
              Unread Action Items
            </span>
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
              <Sparkles className="w-5 h-5 text-emerald-200" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
            {unreadCount}
          </div>
          <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-emerald-100/90 font-semibold relative z-10">
            <span className="truncate">{unreadCount === 0 ? 'All caught up' : 'Needs doctor review'}</span>
            <span className="text-emerald-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 3. CONTROLS, SEARCH & ACTION TOOLBAR */}
      {/* ======================================================== */}
      <div className="rounded-2xl sm:rounded-3xl bg-white border border-slate-200/90 p-4 sm:p-5 shadow-sm space-y-4">
        {/* Row 1: Category Switcher (ALERTS vs NOTIFICATIONS vs ALL) & Bulk Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          {/* Main Category Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100/90 rounded-2xl border border-slate-200/80 w-full sm:w-auto overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveCategory('ALL')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
                activeCategory === 'ALL'
                  ? 'bg-gradient-to-r from-[#0A1A33] to-[#0D264E] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Inbox className="w-4 h-4" />
              <span>All Feed ({totalCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveCategory('ALERTS')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
                activeCategory === 'ALERTS'
                  ? 'bg-gradient-to-r from-rose-600 to-rose-700 text-white shadow-sm'
                  : 'text-rose-700 hover:bg-rose-50'
              }`}
            >
              <ShieldAlert className="w-4 h-4 text-rose-500" />
              <span>🚨 Clinical Alerts ({alertsCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveCategory('NOTIFICATIONS')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
                activeCategory === 'NOTIFICATIONS'
                  ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-sm'
                  : 'text-indigo-700 hover:bg-indigo-50'
              }`}
            >
              <Bell className="w-4 h-4 text-indigo-500" />
              <span>🔔 Notifications ({regularNotifsCount})</span>
            </button>
          </div>

          {/* Action Buttons: READ ALL & CLEAR ALL */}
          <div className="flex items-center gap-2 flex-wrap">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={actionLoading}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-black shadow-sm transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Mark all notifications as read"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>READ ALL ({unreadCount})</span>
              </button>
            )}

            {totalCount > 0 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleClearAll(true)}
                  disabled={actionLoading}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  title="Clear only read notifications"
                >
                  <Trash2 className="w-3.5 h-3.5 text-slate-500" />
                  <span>Clear Read</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleClearAll(false)}
                  disabled={actionLoading}
                  className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-black transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  title="Clear all notifications"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                  <span>CLEAR ALL</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Row 2: Search Input with Rosy Gradient & Status Pills */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Signature Rosy Gradient Search Input */}
          <div className="relative flex-1">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-rose-500">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search notifications by patient name, ID (#NH-XXXX), title, test..."
              className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-300 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 text-xs text-slate-900 placeholder:text-slate-400 font-semibold focus:outline-none focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 transition-all shadow-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Status Filter Pills */}
          <div className="flex items-center gap-1.5 self-end sm:self-auto shrink-0">
            <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1 mr-1">
              <Filter className="w-3 h-3" /> Filter:
            </span>
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                statusFilter === 'ALL'
                  ? 'bg-slate-900 text-white shadow-xs font-black'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All ({filteredNotifications.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('UNREAD')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                statusFilter === 'UNREAD'
                  ? 'bg-rose-600 text-white shadow-xs font-black'
                  : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
              }`}
            >
              Unread ({unreadCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('READ')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                statusFilter === 'READ'
                  ? 'bg-emerald-600 text-white shadow-xs font-black'
                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              Read
            </button>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 4. NOTIFICATIONS CARDS FEED */}
      {/* ======================================================== */}
      <div className="space-y-3">
        {loading ? (
          <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 shadow-xs">
            <RefreshCw className="w-8 h-8 text-rose-500 animate-spin mx-auto mb-3" />
            <div className="text-sm font-bold text-slate-800">Loading Live Hospital Notifications...</div>
            <div className="text-xs text-slate-500 mt-1">Connecting to clinical database</div>
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 shadow-xs">
            <div className="w-16 h-16 rounded-3xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto mb-3 shadow-xs">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="text-base font-black text-slate-900">All Caught Up!</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
              {searchQuery
                ? `No notifications found matching "${searchQuery}". Try clearing your search.`
                : activeCategory === 'ALERTS'
                ? 'No active clinical alerts at this moment.'
                : 'There are no notifications matching your selected filters.'}
            </p>
          </div>
        ) : (
          filteredNotifications.map(notif => {
            const meta = getTypeBadgeMeta(notif.type, notif.priority)
            const IconComponent = meta.Icon

            return (
              <div
                key={notif.id}
                onClick={() => handleCardClick(notif)}
                className={`group rounded-2xl sm:rounded-3xl border p-4 sm:p-5 transition-all cursor-pointer shadow-xs hover:shadow-md relative overflow-hidden bg-white ${
                  !notif.isRead
                    ? 'border-sky-300 ring-1 ring-sky-200 bg-sky-50/20'
                    : 'border-slate-200 hover:border-slate-300'
                } ${meta.cardBorder}`}
              >
                <div className="flex items-start justify-between gap-3 sm:gap-4">
                  {/* Left: Icon Badge & Content */}
                  <div className="flex items-start gap-3 sm:gap-4 min-w-0 flex-1">
                    {/* Icon Container */}
                    <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${meta.avatarBg}`}>
                      <IconComponent className="w-5 h-5 sm:w-6 sm:h-6" />
                    </div>

                    {/* Notification Details */}
                    <div className="space-y-1.5 min-w-0 flex-1">
                      {/* Badge Tags Row */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md border ${meta.badgeBg}`}>
                          {meta.label}
                        </span>

                        {notif.patientId && (
                          <span className="text-[10.5px] font-extrabold text-slate-800 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                            Patient: #{notif.patientId}
                          </span>
                        )}

                        <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatTimeAgo(notif.createdAt)}
                        </span>

                        {!notif.isRead && (
                          <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                        )}
                      </div>

                      {/* Notification Title */}
                      <div className={`text-sm sm:text-base font-black tracking-tight leading-snug break-words ${
                        !notif.isRead ? 'text-slate-950 font-black' : 'text-slate-800'
                      }`}>
                        {notif.title}
                      </div>

                      {/* Notification Message */}
                      <p className="text-xs sm:text-[13px] text-slate-600 font-medium leading-relaxed break-words">
                        {notif.message}
                      </p>
                    </div>
                  </div>

                  {/* Right: Actions (Open, Mark Read, Delete) */}
                  <div className="flex items-center gap-1 sm:gap-2 shrink-0 self-start sm:self-center">
                    {!notif.isRead && (
                      <button
                        type="button"
                        onClick={e => handleMarkSingleRead(e, notif.id)}
                        className="p-2 rounded-xl text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 border border-transparent hover:border-emerald-200 transition-colors cursor-pointer"
                        title="Mark as read"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={e => handleDeleteSingle(e, notif.id)}
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                      title="Delete notification"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    <div className="w-8 h-8 rounded-xl bg-slate-100 group-hover:bg-rose-600 group-hover:text-white text-slate-600 transition-all flex items-center justify-center shrink-0 shadow-2xs ml-1">
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
