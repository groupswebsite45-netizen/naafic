'use client'

import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
  RefreshCw,
  Clock,
  FlaskConical,
  Stethoscope,
  CheckCircle2,
  Check,
  RotateCcw
} from 'lucide-react'
import notificationService, { HospitalNotification } from '@/services/notificationService'
import { playRealtimeSound } from '@/lib/realtimeSync'

export interface LabNotificationsHubProps {
  labRequests?: any[]
  onOpenLabOrder?: (labRequestId: string | number, isViewOnly?: boolean) => void
  onUnreadChange?: (count: number) => void
  onNavigateToWorklist?: () => void
  labTechName?: string
  onRefresh?: () => void
}

export interface LabUnifiedAlert {
  id: string
  rawId?: string | number
  sourceType: 'STAT' | 'DOCTOR_ORDER' | 'PANIC_VALUE' | 'PAYMENT_PENDING' | 'COMPLETED' | 'SYSTEM'
  title: string
  description: string
  priority: 'CRITICAL' | 'HIGH' | 'WARNING' | 'NORMAL'
  timestamp: string
  isRead: boolean
  patientName?: string
  patientId?: string
  doctorName?: string
  testNames?: string
  totalPrice?: string | number
  status?: string
  paymentStatus?: string
  urgency?: string
  resultsSummary?: string
  isSyntheticOrder?: boolean
  labData?: any
}

// Format test summary to display maximum 2 tests (e.g. "CBC", "CBC, ESR", "CBC + 4 more", "LFT + 2 more")
function formatTestSummary(rawTests?: string): string {
  if (!rawTests || !rawTests.trim()) return 'Diagnostic Analysis'
  const parts = rawTests
    .split(/[,+;&]/)
    .map(t => t.trim())
    .filter(Boolean)

  if (parts.length === 0) return 'Diagnostic Analysis'
  if (parts.length === 1) return parts[0]
  if (parts.length === 2) return `${parts[0]}, ${parts[1]}`
  return `${parts[0]} + ${parts.length - 1} more`
}

// Notification Type metadata helper (Icon, Emoji, Type Name, Theme Colors)
function getNotificationTypeMeta(alert: LabUnifiedAlert) {
  const isCritical = alert.sourceType === 'STAT' || alert.sourceType === 'PANIC_VALUE' || alert.priority === 'CRITICAL'
  const isPaymentPending = alert.sourceType === 'PAYMENT_PENDING'
  const isCompleted = alert.sourceType === 'COMPLETED'

  if (isCritical) {
    return {
      type: 'Critical Result',
      emoji: '⚠️',
      iconBg: 'bg-rose-100 text-rose-700 border-rose-200',
      borderAccent: 'border-l-rose-500',
      bgTint: 'bg-rose-50/70 border-rose-200',
      tagColor: 'text-rose-700 bg-rose-50 border-rose-200'
    }
  }
  if (isPaymentPending) {
    return {
      type: 'Payment Pending',
      emoji: '💰',
      iconBg: 'bg-amber-100 text-amber-700 border-amber-200',
      borderAccent: 'border-l-amber-500',
      bgTint: 'bg-amber-50/70 border-amber-200',
      tagColor: 'text-amber-700 bg-amber-50 border-amber-200'
    }
  }
  if (isCompleted) {
    return {
      type: 'New Result',
      emoji: '📄',
      iconBg: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      borderAccent: 'border-l-emerald-500',
      bgTint: 'bg-emerald-50/70 border-emerald-200',
      tagColor: 'text-emerald-700 bg-emerald-50 border-emerald-200'
    }
  }
  return {
    type: 'Lab Request',
    emoji: '🧪',
    iconBg: 'bg-blue-100 text-[#0047AB] border-blue-200',
    borderAccent: 'border-l-blue-600',
    bgTint: 'bg-blue-50/70 border-blue-200',
    tagColor: 'text-blue-700 bg-blue-50 border-blue-200'
  }
}

// Clean compact date & time formatting
function formatCompactTime(dateInput: string | Date | undefined): string {
  if (!dateInput) return 'Today'
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  if (isNaN(date.getTime())) return String(dateInput)

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

// Clean status badge helper: Unread, Read, Pending Payment, Completed
function getStatusBadges(alert: LabUnifiedAlert) {
  const badges: { label: string; className: string }[] = []

  if (alert.sourceType === 'PAYMENT_PENDING') {
    badges.push({
      label: 'Pending Payment',
      className: 'bg-amber-100 text-amber-800 border-amber-300'
    })
  } else if (alert.sourceType === 'COMPLETED') {
    badges.push({
      label: 'Completed',
      className: 'bg-emerald-100 text-emerald-800 border-emerald-300'
    })
  }

  if (!alert.isRead) {
    badges.push({
      label: 'Unread',
      className: 'bg-blue-100 text-blue-800 border-blue-300'
    })
  } else if (alert.sourceType !== 'PAYMENT_PENDING' && alert.sourceType !== 'COMPLETED') {
    badges.push({
      label: 'Read',
      className: 'bg-slate-100 text-slate-600 border-slate-200'
    })
  }

  return badges
}

export default function LabNotificationsHub({
  labRequests = [],
  onOpenLabOrder,
  onUnreadChange,
  onNavigateToWorklist,
  labTechName = 'Laboratory Technologist',
  onRefresh
}: LabNotificationsHubProps) {
  const router = useRouter()
  const [selectedCategoryTab, setSelectedCategoryTab] = useState<string>('ALL')
  const [selectedPriority, setSelectedPriority] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [acknowledgedIds, setAcknowledgedIds] = useState<Set<string>>(new Set())
  const [unreadOverrideIds, setUnreadOverrideIds] = useState<Set<string>>(new Set())
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set())

  const [dbNotifications, setDbNotifications] = useState<HospitalNotification[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Sound preference
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('hms_lab_notif_sound')
      if (saved !== null) setSoundEnabled(saved === 'true')
    }
  }, [])

  const toggleSound = () => {
    const next = !soundEnabled
    setSoundEnabled(next)
    if (typeof window !== 'undefined') {
      localStorage.setItem('hms_lab_notif_sound', String(next))
    }
    if (next) playRealtimeSound('ping')
  }

  // Load database notifications
  const loadDbNotifications = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true)
    setError(null)
    try {
      const data = await notificationService.getNotifications('ALL', 'ALL', 80)
      const all = data.notifications || []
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
      setDbNotifications(labNotifs)
    } catch {
      setError('Unable to fetch notifications from the server.')
    } finally {
      if (showLoader) setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDbNotifications(true)
    const interval = setInterval(() => {
      loadDbNotifications(false)
    }, 15000)
    return () => clearInterval(interval)
  }, [loadDbNotifications])

  // Synthesize Unified Lab Alerts
  const unifiedAlerts = useMemo(() => {
    const list: LabUnifiedAlert[] = []
    const seenIds = new Set<string>()
    const now = new Date()

    // 1. Live Lab Requests from Doctors
    labRequests.forEach(req => {
      const reqId = String(req.id || req.requestId || '')
      if (!reqId) return

      const urgencyStr = (req.urgency || '').toUpperCase()
      const isStat = urgencyStr === 'STAT' || urgencyStr === 'URGENT'
      const statusStr = req.status || 'Pending'
      const isCompleted = statusStr === 'Completed' || statusStr === 'Done' || statusStr === 'Finalized'
      const isPaid = (req.payment_status || req.paymentStatus || '').toUpperCase() === 'PAID'
      const pName = req.patient_name || req.patientName || 'Patient'
      const pId = req.patient_id || req.patientId || 'ID'
      const dName = req.doctor_name || req.doctorName || 'Staff Physician'
      const tests = req.test_names || req.testNames || 'Laboratory Analysis'
      const timestamp = String(req.requested_date || req.requestedDate || req.created_at || now.toISOString())
      const resultsSummary = req.results_summary || req.resultsSummary || ''

      // Check for Panic/Critical values in completed results
      const isPanicValue = isCompleted && /positive|reactive|critical|panic|abnormal|high|elevated|hb\s*<\s*7|sugar\s*>\s*350/i.test(resultsSummary)

      // Case A: STAT Urgent Request
      if (isStat && !isCompleted) {
        const id = `stat-req-${reqId}`
        if (!seenIds.has(id)) {
          seenIds.add(id)
          list.push({
            id,
            rawId: req.id || reqId,
            sourceType: 'STAT',
            title: `STAT Urgent Analysis: ${tests}`,
            description: `Urgent STAT order placed by ${/^dr\.?\s/i.test(dName) ? dName : `Dr. ${dName}`} for patient ${pName} (ID: ${pId}). Immediate specimen analysis & physician notification required.`,
            priority: 'CRITICAL',
            timestamp,
            isRead: !unreadOverrideIds.has(id) && acknowledgedIds.has(id),
            patientName: pName,
            patientId: pId,
            doctorName: dName,
            testNames: tests,
            totalPrice: req.total_price || req.totalPrice,
            status: statusStr,
            paymentStatus: req.payment_status || req.paymentStatus,
            urgency: 'STAT',
            isSyntheticOrder: true,
            labData: req
          })
        }
      }

      // Case B: Panic / Abnormal Value Alert
      else if (isPanicValue) {
        const id = `panic-val-${reqId}`
        if (!seenIds.has(id)) {
          seenIds.add(id)
          list.push({
            id,
            rawId: req.id || reqId,
            sourceType: 'PANIC_VALUE',
            title: `Critical Diagnostic Finding (Panic Value): ${tests}`,
            description: `Critical diagnostic value recorded for patient ${pName} (ID: ${pId}). Summary: "${resultsSummary.substring(0, 90)}...". Immediate communication required with ${/^dr\.?\s/i.test(dName) ? dName : `Dr. ${dName}`}.`,
            priority: 'CRITICAL',
            timestamp,
            isRead: !unreadOverrideIds.has(id) && acknowledgedIds.has(id),
            patientName: pName,
            patientId: pId,
            doctorName: dName,
            testNames: tests,
            totalPrice: req.total_price || req.totalPrice,
            status: statusStr,
            resultsSummary,
            isSyntheticOrder: true,
            labData: req
          })
        }
      }

      // Case C: Unpaid / Awaiting Reception Payment Approval
      else if (!isCompleted && !isPaid) {
        const id = `unpaid-req-${reqId}`
        if (!seenIds.has(id)) {
          seenIds.add(id)
          list.push({
            id,
            rawId: req.id || reqId,
            sourceType: 'PAYMENT_PENDING',
            title: `Reception Payment Pending: ${pName} - ${tests}`,
            description: `Diagnostic requisition for patient ${pName} (ID: ${pId})${Number(req.total_fee ?? req.total_price ?? req.totalPrice ?? 0) > 0 ? ` ($${Number(req.total_fee ?? req.total_price ?? req.totalPrice ?? 0).toFixed(2)})` : ''} is pending cashier approval. Hold specimen processing until confirmed.`,
            priority: 'WARNING',
            timestamp,
            isRead: !unreadOverrideIds.has(id) && acknowledgedIds.has(id),
            patientName: pName,
            patientId: pId,
            doctorName: dName,
            testNames: tests,
            totalPrice: req.total_price || req.totalPrice,
            status: statusStr,
            paymentStatus: req.payment_status || req.paymentStatus,
            isSyntheticOrder: true,
            labData: req
          })
        }
      }

      // Case D: Pending Routine Doctor Lab Order
      else if (!isCompleted) {
        const id = `doctor-req-${reqId}`
        if (!seenIds.has(id)) {
          seenIds.add(id)
          list.push({
            id,
            rawId: req.id || reqId,
            sourceType: 'DOCTOR_ORDER',
            title: `New Diagnostic Requisition: ${tests}`,
            description: `Lab order submitted by ${/^dr\.?\s/i.test(dName) ? dName : `Dr. ${dName}`} for patient ${pName} (ID: ${pId}). Verify specimen collection and proceed with testing.`,
            priority: 'HIGH',
            timestamp,
            isRead: !unreadOverrideIds.has(id) && acknowledgedIds.has(id),
            patientName: pName,
            patientId: pId,
            doctorName: dName,
            testNames: tests,
            totalPrice: req.total_price || req.totalPrice,
            status: statusStr,
            paymentStatus: req.payment_status || req.paymentStatus,
            isSyntheticOrder: true,
            labData: req
          })
        }
      }

      // Case E: Finalized / Completed Result
      else if (isCompleted) {
        const id = `comp-result-${reqId}`
        if (!seenIds.has(id)) {
          seenIds.add(id)
          list.push({
            id,
            rawId: req.id || reqId,
            sourceType: 'COMPLETED',
            title: `Finalized Results: ${tests}`,
            description: `Diagnostic report for patient ${pName} (ID: ${pId}) completed and dispatched to ${/^dr\.?\s/i.test(dName) ? dName : `Dr. ${dName}`}. Performed by: ${req.performed_by || labTechName}.`,
            priority: 'NORMAL',
            timestamp,
            isRead: !unreadOverrideIds.has(id) && (acknowledgedIds.has(id) || true),
            patientName: pName,
            patientId: pId,
            doctorName: dName,
            testNames: tests,
            status: statusStr,
            isSyntheticOrder: true,
            labData: req
          })
        }
      }
    })

    // 2. Real Database Notifications (System, Blood bank, Reagent alerts)
    dbNotifications.forEach(n => {
      const id = `db-${n.id}`
      if (!seenIds.has(id)) {
        seenIds.add(id)
        const isCrit = (n.priority || '').toUpperCase() === 'CRITICAL' || (n.type || '').toUpperCase() === 'ALERT'
        list.push({
          id,
          rawId: n.id,
          sourceType: 'SYSTEM',
          title: n.title || 'Laboratory Notification',
          description: n.message || 'Hospital diagnostic network alert.',
          priority: isCrit ? 'CRITICAL' : (n.priority || '').toUpperCase() === 'HIGH' ? 'HIGH' : 'NORMAL',
          timestamp: String(n.createdAt || now.toISOString()),
          isRead: !unreadOverrideIds.has(id) && (Boolean(n.isRead) || acknowledgedIds.has(id)),
          patientId: n.patientId,
          isSyntheticOrder: false
        })
      }
    })

    // Sort newest first
    return list
      .filter(item => !deletedIds.has(item.id))
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
  }, [labRequests, dbNotifications, acknowledgedIds, unreadOverrideIds, deletedIds, labTechName])

  // Real-time metric statistics
  const stats = useMemo(() => {
    const total = unifiedAlerts.length
    const unread = unifiedAlerts.filter(a => !a.isRead).length
    const statCount = unifiedAlerts.filter(a => a.sourceType === 'STAT').length
    const doctorRequests = unifiedAlerts.filter(a => a.sourceType === 'DOCTOR_ORDER').length
    const panicValues = unifiedAlerts.filter(a => a.sourceType === 'PANIC_VALUE').length
    const pendingWorklist = unifiedAlerts.filter(a => a.sourceType === 'DOCTOR_ORDER' || a.sourceType === 'STAT' || a.sourceType === 'PAYMENT_PENDING').length
    const completed = unifiedAlerts.filter(a => a.sourceType === 'COMPLETED').length
    const critical = unifiedAlerts.filter(a => a.priority === 'CRITICAL').length

    return { total, unread, statCount, doctorRequests, panicValues, pendingWorklist, completed, critical }
  }, [unifiedAlerts])

  // Inform parent of unread count
  useEffect(() => {
    onUnreadChange?.(stats.unread)
  }, [stats.unread, onUnreadChange])

  // Filtered Alerts List
  const filteredAlerts = useMemo(() => {
    let result = [...unifiedAlerts]

    // Category Filter
    if (selectedCategoryTab === 'UNREAD') {
      result = result.filter(a => !a.isRead)
    } else if (selectedCategoryTab === 'STAT') {
      result = result.filter(a => a.sourceType === 'STAT')
    } else if (selectedCategoryTab === 'DOCTOR') {
      result = result.filter(a => a.sourceType === 'DOCTOR_ORDER')
    } else if (selectedCategoryTab === 'PENDING') {
      result = result.filter(a => a.sourceType === 'DOCTOR_ORDER' || a.sourceType === 'STAT' || a.sourceType === 'PAYMENT_PENDING')
    } else if (selectedCategoryTab === 'PANIC') {
      result = result.filter(a => a.sourceType === 'PANIC_VALUE')
    } else if (selectedCategoryTab === 'COMPLETED') {
      result = result.filter(a => a.sourceType === 'COMPLETED')
    }

    // Priority Filter
    if (selectedPriority !== 'ALL') {
      result = result.filter(a => a.priority === selectedPriority)
    }

    // Search Query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(a =>
        a.title.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        (a.patientName && a.patientName.toLowerCase().includes(q)) ||
        (a.patientId && a.patientId.toLowerCase().includes(q)) ||
        (a.doctorName && a.doctorName.toLowerCase().includes(q)) ||
        (a.testNames && a.testNames.toLowerCase().includes(q))
      )
    }

    return result
  }, [unifiedAlerts, selectedCategoryTab, selectedPriority, searchQuery])

  // Handle Mark Single Alert Read
  const handleMarkAlertRead = async (alertId: string, rawId?: string | number) => {
    setUnreadOverrideIds(prev => {
      const next = new Set(prev)
      next.delete(alertId)
      return next
    })
    setAcknowledgedIds(prev => new Set(prev).add(alertId))
    if (rawId && typeof rawId === 'number') {
      try {
        await notificationService.markAsRead(rawId)
      } catch {}
    }
  }

  // Handle Toggle Alert Read / Unread (Button action)
  const handleToggleRead = async (e: React.MouseEvent, alert: LabUnifiedAlert) => {
    e.stopPropagation()
    const currentlyRead = alert.isRead
    if (currentlyRead) {
      // Mark as Unread locally in hub state
      setAcknowledgedIds(prev => {
        const next = new Set(prev)
        next.delete(alert.id)
        return next
      })
      setUnreadOverrideIds(prev => new Set(prev).add(alert.id))
    } else {
      // Mark as Read
      setUnreadOverrideIds(prev => {
        const next = new Set(prev)
        next.delete(alert.id)
        return next
      })
      setAcknowledgedIds(prev => new Set(prev).add(alert.id))
      if (alert.rawId && typeof alert.rawId === 'number') {
        try {
          await notificationService.markAsRead(alert.rawId)
        } catch {}
      }
    }
  }

  // Handle Card Click -> Automatic navigation based on notification type
  const handleCardClick = (alert: LabUnifiedAlert) => {
    // 1. Automatically mark as read if unread
    if (!alert.isRead) {
      setUnreadOverrideIds(prev => {
        const next = new Set(prev)
        next.delete(alert.id)
        return next
      })
      setAcknowledgedIds(prev => new Set(prev).add(alert.id))
      if (alert.rawId && typeof alert.rawId === 'number') {
        notificationService.markAsRead(alert.rawId).catch(() => {})
      }
    }

    // 2. Open the appropriate page automatically
    if (alert.sourceType === 'STAT' || alert.sourceType === 'PANIC_VALUE' || alert.priority === 'CRITICAL') {
      // Critical Result → Open Urgent STAT
      router.push('/lab/urgent')
    } else if (alert.sourceType === 'COMPLETED') {
      // Completed Result → Open Completed Results
      router.push('/lab/completed')
    } else if (alert.sourceType === 'PAYMENT_PENDING') {
      // Pending Payment → Open Pending Requests
      router.push('/lab/pending')
    } else {
      // New Lab Order / Routine → Open Pending Requests
      router.push('/lab/pending')
    }
  }

  // Handle Mark All Alerts Read
  const handleMarkAllRead = async () => {
    const unreadIds = unifiedAlerts.filter(a => !a.isRead).map(a => a.id)
    if (unreadIds.length === 0) return

    setUnreadOverrideIds(new Set())
    setAcknowledgedIds(prev => {
      const next = new Set(prev)
      unreadIds.forEach(id => next.add(id))
      return next
    })

    try {
      await notificationService.markAllAsRead()
      if (soundEnabled) playRealtimeSound('success')
    } catch {
      console.warn('Failed to mark all as read')
    }
  }

  // Handle Delete Single Alert
  const handleDeleteAlert = (alertId: string) => {
    setDeletedIds(prev => new Set(prev).add(alertId))
  }

  // Handle Delete All Read Alerts
  const handleDeleteAllRead = () => {
    const readIds = unifiedAlerts.filter(a => a.isRead).map(a => a.id)
    if (readIds.length === 0) {
      window.alert('No read notifications found to delete.')
      return
    }
    setDeletedIds(prev => {
      const next = new Set(prev)
      readIds.forEach(id => next.add(id))
      return next
    })
  }

  // Handle Refresh Feeds
  const handleRefresh = () => {
    setIsRefreshing(true)
    loadDbNotifications(true)
    if (onRefresh) onRefresh()
    setTimeout(() => setIsRefreshing(false), 600)
  }

  return (
    <div className="space-y-5 font-['Poppins',sans-serif] animate-fade-in">



      {/* ─────────────────────────────────────────────────────────────────────
          4. NOTIFICATIONS FEED / ALERT CARDS LIST
      ────────────────────────────────────────────────────────────────────── */}
      <div className="space-y-3">
        {loading && unifiedAlerts.length === 0 ? (
          <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-3">
            <RefreshCw className="w-7 h-7 text-[#0047AB] animate-spin mx-auto" />
            <p className="text-xs font-bold text-slate-500">Loading clinical laboratory feeds...</p>
          </div>
        ) : filteredAlerts.length === 0 ? (
          <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-2">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-extrabold text-slate-900">Zero Unresolved Clinical Notifications</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              All diagnostic requests, emergency STAT alerts, and panic values have been attended to.
            </p>
          </div>
        ) : (
          filteredAlerts.map(alert => {
            const typeMeta = getNotificationTypeMeta(alert)
            const testSummary = formatTestSummary(alert.testNames)
            const statusBadges = getStatusBadges(alert)
            const formattedTime = formatCompactTime(alert.timestamp)
            const patientName = (alert.patientName || 'Unknown Patient').trim()
            const doctorName = (alert.doctorName || 'Staff Physician').replace(/^Dr\.?\s*/i, '').trim()

            return (
              <div
                key={alert.id}
                role="button"
                tabIndex={0}
                onClick={() => handleCardClick(alert)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleCardClick(alert) }}
                className={`group p-3 sm:px-4 sm:py-2.5 rounded-2xl border transition-all duration-150 flex items-center justify-between gap-3 sm:gap-4 cursor-pointer select-none border-l-4 shadow-2xs hover:shadow-md ${typeMeta.borderAccent} ${
                  !alert.isRead
                    ? `${typeMeta.bgTint} ring-1 ring-black/5`
                    : 'bg-white border-slate-200 hover:bg-slate-50/70 hover:border-slate-300'
                }`}
                title="Click notification to view details in lab portal"
              >
                {/* ── LEFT: ICON ── */}
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-base border shadow-2xs ${typeMeta.iconBg}`}>
                  <span>{typeMeta.emoji}</span>
                </div>

                {/* ── CENTER: Notification Type, Patient Name, Doctor Name, Test Summary ── */}
                <div className="min-w-0 flex-1 flex flex-col justify-center gap-0.5">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider font-mono">
                      {typeMeta.emoji} {typeMeta.type}
                    </span>
                    <span className="text-slate-300 hidden sm:inline">•</span>
                    <h4 className="text-sm font-extrabold text-slate-900 truncate tracking-tight">
                      {patientName}
                    </h4>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-slate-600 truncate flex-wrap">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-700 truncate">
                      <Stethoscope className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span>Dr. {doctorName}</span>
                    </span>
                    <span className="text-slate-300">•</span>
                    <span className="inline-flex items-center gap-1 font-bold text-slate-800 truncate">
                      <FlaskConical className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                      <span className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded-md font-semibold border border-slate-200 text-[11px]">
                        {testSummary}
                      </span>
                    </span>
                  </div>
                </div>

                {/* ── RIGHT: Status Badge, Date & Time, Mark Read/Unread button ── */}
                <div className="flex flex-col sm:flex-row items-end sm:items-center gap-2 sm:gap-3 shrink-0">
                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    {statusBadges.map((b, idx) => (
                      <span key={idx} className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border tracking-wide font-mono ${b.className}`}>
                        {b.label}
                      </span>
                    ))}
                  </div>

                  <span className="text-[11px] text-slate-400 font-medium whitespace-nowrap flex items-center gap-1">
                    <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                    <span>{formattedTime}</span>
                  </span>

                  <button
                    type="button"
                    onClick={(e) => handleToggleRead(e, alert)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs active:scale-95 ${
                      !alert.isRead
                        ? 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600 shadow-blue-500/20'
                        : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                    }`}
                    title={alert.isRead ? 'Mark as Unread' : 'Mark as Read'}
                  >
                    {!alert.isRead ? (
                      <>
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Mark as Read</span>
                      </>
                    ) : (
                      <>
                        <RotateCcw className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Mark as Unread</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────────────────
          5. FOOTER SUMMARY (EXECUTIVE AUDIT COUNT)
      ────────────────────────────────────────────────────────────────────── */}
      <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
        <div>
          Showing <strong>{filteredAlerts.length}</strong> notification{filteredAlerts.length === 1 ? '' : 's'} out of <strong>{stats.total}</strong> total in laboratory network.
        </div>
        <div className="flex items-center gap-3 font-semibold flex-wrap">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
            <span>STAT/Panic: {stats.statCount + stats.panicValues}</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-indigo-500" />
            <span>Doctor Orders: {stats.doctorRequests}</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Finalized: {stats.completed}</span>
          </span>
        </div>
      </div>

    </div>
  )
}
