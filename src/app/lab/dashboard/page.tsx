'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import UserAvatar from '@/components/UserAvatar'
import PortalPrivacyGuard from '@/components/PortalPrivacyGuard'
import AdminViewOnlyBanner from '@/components/AdminViewOnlyBanner'
import labService from '@/services/labService'
import receptionService from '@/services/receptionService'
import doctorService from '@/services/doctorService'
import userService from '@/services/userService'
import { broadcastRealtimeEvent, useRealtimeSync, RealtimePayload, HMS_EVENTS, playRealtimeSound } from '@/lib/realtimeSync'
import { LabRequestType } from '@/types'
import { validateLabResults, validatePatientName, validatePhone, validateEmail, validateNonNumericText, blockNonDecimalKeyDown, sanitizeDecimalInput } from '@/lib/validation'
import HospitalMessagingDashboard from '@/components/HospitalMessagingDashboard'
import { useUnreadMessagesCount } from '@/lib/useUnreadMessagesCount'
import HospitalNotificationCenter from '@/components/HospitalNotificationCenter'
import { executeUniversalPrint } from '@/lib/universalPrint'
import { parseAttachmentUrls, compressImageFileToDataUrl, stripLargeAttachmentsForRealtime } from '@/lib/attachmentUtils'
import {
  getPanel,
  autoFlag,
  buildResultsSummaryFromPanel,
  LabPanelResultItem,
  isCbcTest,
  LAB_PANELS,
  resolveRequestedCategories,
  buildResultsSummaryFromGroups,
  LISCategoryGroup,
  LISResultItem,
  FlagType
} from '@/lib/labPanels'
import {
  Bell,
  ChevronRight,
  ChevronDown,
  LogOut,
  KeyRound,
  User,
  Settings,
  FlaskConical,
  FileText,
  Clock,
  Zap,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  Calendar,
  Search,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Eye
} from 'lucide-react'
import {
  AdminMagneticButton,
  AdminSpotlightCard,
  AdminTitleCard
} from '@/components/admin/AdminPremiumPrimitives'
import LabNotificationsHub from '@/components/lab/LabNotificationsHub'
import LaboratoryReportsHub from '@/components/lab/LaboratoryReportsHub'
import UserProfileSettingsModal from '@/components/UserProfileSettingsModal'

// Helper to parse and deduplicate diagnostic test names
const getDeduplicatedTests = (rawStr?: string, testPricesJson?: any): string[] => {
  if (testPricesJson) {
    try {
      const parsed = typeof testPricesJson === 'string' ? JSON.parse(testPricesJson) : testPricesJson
      if (Array.isArray(parsed) && parsed.length > 0) {
        const names = parsed.map((p: any) => (p.name || p.test_name || '').trim()).filter(Boolean)
        const unique = Array.from(new Set(names))
        if (unique.length > 0) return unique
      }
    } catch (e) { }
  }
  if (!rawStr) return []
  const tokens = rawStr.split(/[,+&\n]/).map(s => s.trim()).filter(Boolean)
  const seen = new Set<string>()
  const result: string[] = []
  tokens.forEach(tok => {
    const key = tok.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      result.push(tok)
    }
  })
  return result
}

// Helper to render responsive LIS result flag badges
const renderLISFlagBadge = (flag?: FlagType) => {
  if (!flag) return null
  const fl = flag.toLowerCase()
  if (fl === 'critical') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-rose-600 text-white shadow-xs animate-pulse border border-rose-700">
        <span>🚨</span> Critical
      </span>
    )
  }
  if (fl === 'high') {
    return (
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9.5px] font-extrabold uppercase tracking-wide bg-rose-100 text-rose-800 border border-rose-300">
        <span>▲</span> High
      </span>
    )
  }
  if (fl === 'low') {
    return (
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9.5px] font-extrabold uppercase tracking-wide bg-blue-100 text-blue-800 border border-blue-300">
        <span>▼</span> Low
      </span>
    )
  }
  if (fl === 'normal') {
    return (
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9.5px] font-bold uppercase tracking-wide bg-emerald-100 text-emerald-800 border border-emerald-300">
        <span>✓</span> Normal
      </span>
    )
  }
  if (fl === 'positive' || fl === 'reactive' || fl === 'abnormal') {
    return (
      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-300">
        <span>●</span> {flag}
      </span>
    )
  }
  if (fl === 'negative' || fl === 'non-reactive') {
    return (
      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
        <span>✓</span> {flag}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[9.5px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
      {flag}
    </span>
  )
}

// Helper to parse multiple attachments (supports single string URL or JSON array)
const parseAttachments = (raw?: string | null): string[] => {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return parsed.filter(Boolean)
  } catch { }
  return [raw].filter(Boolean)
}

// Helper to determine applicable quick-result buttons based on test type
const getQuickButtons = (testName: string): string[] => {
  const n = testName.toLowerCase()
  if (/hiv|hep|hbs|hcv|syphilis|vdrl|rpr|serol|widal|typhoid|antigen|antibody/i.test(n)) {
    return ['Positive', 'Negative', 'Reactive', 'Non-Reactive']
  }
  if (/sugar|glucose|hba1c|cholesterol|creatinine|urea|bilirubin|lipid|panel/i.test(n)) {
    return []
  }
  return ['Positive', 'Negative', 'Normal']
}

// Helper to parse individual test result values from results_summary
const parseIndividualResults = (summary?: string | null, testList: string[] = []): { testName: string, value: string }[] => {
  const results: { testName: string, value: string }[] = []
  const text = (summary || '').trim()
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean)

  if (testList.length > 0) {
    testList.forEach(test => {
      const escaped = test.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const match = text.match(new RegExp(`(?:•\\s*)?${escaped}:\\s*([^\\n]+)`, 'i'))
      if (match) {
        results.push({ testName: test, value: match[1].trim() })
      } else {
        const found = lines.find(l => l.toLowerCase().includes(test.toLowerCase()) && l.includes(':'))
        if (found) {
          const parts = found.split(':')
          results.push({ testName: test, value: parts.slice(1).join(':').trim() })
        } else {
          // If no specific value line found, check if summary has single short value like "Negative" or "Normal"
          if (lines.length === 1 && !lines[0].includes(':') && lines[0].length < 25) {
            results.push({ testName: test, value: lines[0] })
          } else {
            results.push({ testName: test, value: 'Completed / Recorded' })
          }
        }
      }
    })
  } else {
    lines.forEach(l => {
      const match = l.match(/^[•\-*]?\s*([^:]+):\s*(.+)$/)
      if (match) {
        results.push({ testName: match[1].trim(), value: match[2].trim() })
      }
    })
  }

  return results
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function fmtTime(d: string | Date | undefined) {
  if (!d) return 'Just now'
  const date = typeof d === 'string' ? new Date(d) : d
  if (isNaN(date.getTime())) return 'Just now'
  const secs = Math.floor((Date.now() - date.getTime()) / 1000)
  if (secs < 60) return 'Just now'
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`
  if (secs < 172800) return 'Yesterday'
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

const normalizeLabFilter = (raw: string | null | undefined): string => {
  if (!raw) return 'ALL'
  const clean = raw.trim().toLowerCase()
  if (clean === 'dashboard' || clean === 'all') return 'ALL'
  if (clean === 'pending') return 'Pending'
  if (clean === 'in-progress' || clean === 'in_progress' || clean === 'inprogress') return 'In Progress'
  if (clean === 'completed') return 'Completed'
  if (clean === 'urgent') return 'Urgent'
  if (clean === 'messages') return 'MESSAGES'
  if (clean === 'notifications') return 'NOTIFICATIONS'
  return raw
}

const getLabUrlPathForFilter = (filter: string): string => {
  if (filter === 'ALL') return '/lab/dashboard'
  if (filter === 'In Progress') return '/lab/in-progress'
  if (filter === 'MESSAGES') return '/lab/messages'
  if (filter === 'NOTIFICATIONS') return '/lab/notifications'
  return `/lab/${filter.toLowerCase()}`
}

function getInitialLabFilter(pathname?: string | null): string {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search)
    const qTab = params.get('tab')
    if (qTab) return normalizeLabFilter(qTab)
  }
  let path = pathname
  if (!path && typeof window !== 'undefined') {
    path = window.location.pathname
  }
  if (path) {
    const segments = path.split('/').filter(Boolean)
    if (segments.length >= 2) {
      return normalizeLabFilter(segments[1])
    }
  }
  return 'ALL'
}

export default function LabDashboardPage() {

  const { user, isAuthenticated, isImpersonating, fetchCurrentUser, updateUserProfile, logout } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  // State synchronized with URL
  const [activeFilter, _setActiveFilter] = useState<string>(() => getInitialLabFilter(pathname))

  const setActiveFilter = useCallback((newFilterOrFn: string | ((prev: string) => string), updateUrl: boolean = true) => {
    _setActiveFilter(prev => {
      const nextFilter = typeof newFilterOrFn === 'function' ? (newFilterOrFn as (p: string) => string)(prev) : newFilterOrFn
      const norm = normalizeLabFilter(nextFilter)
      if (updateUrl && typeof window !== 'undefined') {
        const targetPath = getLabUrlPathForFilter(norm)
        if (window.location.pathname !== targetPath) {
          window.history.pushState({ filter: norm }, '', targetPath)
        }
      }
      return norm
    })
  }, [])
  const unreadMessagesCount = useUnreadMessagesCount()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  useEffect(() => {
    try {
      if (localStorage.getItem('naafic_lab_sidebar_collapsed') === 'true') {
        setSidebarCollapsed(true)
      }
    } catch {}
  }, [])
  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed(prev => {
      const next = !prev
      try {
        localStorage.setItem('naafic_lab_sidebar_collapsed', next ? 'true' : 'false')
      } catch {}
      return next
    })
  }, [])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  // Notification unread badge count for sidebar
  const [notifUnreadCount, setNotifUnreadCount] = useState(0)

  // Data
  const [labRequests, setLabRequests] = useState<LabRequestType[]>([])
  const [patientsList, setPatientsList] = useState<any[]>([])
  const [queueVisitsList, setQueueVisitsList] = useState<any[]>([])
  const [medicalNotesList, setMedicalNotesList] = useState<any[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [showMobileSearch, setShowMobileSearch] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 8

  // Header & Clock
  const [headerDateString, setHeaderDateString] = useState('')

  // Notifications Popover
  const [showNotifications, setShowNotifications] = useState(false)

  // Modals
  const [selectedLab, setSelectedLab] = useState<LabRequestType | null>(null)
  const [isViewingResults, setIsViewingResults] = useState(false)
  const [zoomedImage, setZoomedImage] = useState<string | null>(null)

  // Clinical Context Matchers for Selected Lab Order
  const matchedPatient = useMemo(() => {
    if (!selectedLab) return null
    const pId = String(selectedLab.patient_id || selectedLab.patientId || '').trim()
    const pName = String(selectedLab.patient_name || selectedLab.patientName || '').trim().toLowerCase()
    return patientsList.find(p =>
      (pId && String(p.patient_id || p.patientId || '').trim() === pId) ||
      (pName && String(p.full_name || p.name || '').trim().toLowerCase() === pName)
    ) || null
  }, [selectedLab, patientsList])

  const matchedQueue = useMemo(() => {
    if (!selectedLab) return null
    const pId = String(selectedLab.patient_id || selectedLab.patientId || '').trim()
    const pName = String(selectedLab.patient_name || selectedLab.patientName || '').trim().toLowerCase()
    return queueVisitsList.find(q =>
      (pId && String(q.patient_id || q.patientId || '').trim() === pId) ||
      (pName && String(q.patient_name || q.patientName || '').trim().toLowerCase() === pName)
    ) || null
  }, [selectedLab, queueVisitsList])

  const matchedNote = useMemo(() => {
    if (!selectedLab) return null
    const pId = String(selectedLab.patient_id || selectedLab.patientId || '').trim()
    const pName = String(selectedLab.patient_name || selectedLab.patientName || '').trim().toLowerCase()
    return medicalNotesList.find(n =>
      (pId && String(n.patient_id || n.patientId || '').trim() === pId) ||
      (pName && String(n.patient_name || n.patientName || '').trim().toLowerCase() === pName)
    ) || null
  }, [selectedLab, medicalNotesList])

  // Result entry form
  const [resultForm, setResultForm] = useState({
    status: 'Completed',
    urgency: 'Normal',
    results_summary: '',
    notes: '',
    performed_by: '',
    attachment_url: ''
  })
  const [attachments, setAttachments] = useState<string[]>([])
  const [perTestResults, setPerTestResults] = useState<Record<string, string>>({})
  // CBC / panel structured results
  const [panelResults, setPanelResults] = useState<LabPanelResultItem[]>([])
  const [activePanelDef, setActivePanelDef] = useState<ReturnType<typeof getPanel>>(null)
  // LIS Structured Category Groups & Collapsible state
  const [activeCategoryGroups, setActiveCategoryGroups] = useState<LISCategoryGroup[]>([])
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({})
  const [isCameraActive, setIsCameraActive] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const cameraStreamRef = useRef<MediaStream | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const cameraFallbackInputRef = useRef<HTMLInputElement | null>(null)
  const [showUploadMenu, setShowUploadMenu] = useState(false)

  // Profile Menu & Modal
  const [showProfileMenu, setShowProfileMenu] = useState(false)
  const [showProfileModal, setShowProfileModal] = useState(false)
  const [profileModalTab, setProfileModalTab] = useState<'profile' | 'password'>('profile')

  // Toast
  const [toastMessage, setToastMessage] = useState('')

  // Load Date & Auth
  useEffect(() => {
    const now = new Date()
    setHeaderDateString(now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))

    const storedToken = typeof window !== 'undefined' ? getTabToken() : null
    if (!isAuthenticated && !storedToken) {
      router.replace('/login')
    } else {
      if (!isImpersonating) fetchCurrentUser()
      loadLabData()
    }
  }, [isAuthenticated, isImpersonating])

  useEffect(() => {
    const handlePopState = () => {
      const filter = getInitialLabFilter(window.location.pathname)
      _setActiveFilter(filter)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    const filter = getInitialLabFilter(pathname)
    _setActiveFilter(filter)
  }, [pathname])

  // Dedicated Pharmacy-style notification dropdown state
  const [showNotificationDropdown, setShowNotificationDropdown] = useState(false)
  const [rawDbNotifications, setRawDbNotifications] = useState<any[]>([])

  // Load unread notification count for sidebar badge and top bell
  useEffect(() => {
    const fetchNotifCount = async () => {
      try {
        const notifService = (await import('@/services/notificationService')).default
        const data = await notifService.getNotifications('ALL', 'ALL', 40)
        const roleNotifs = (data.notifications || []).filter((n: any) => {
          const t = (n.type || '').toUpperCase()
          const recRole = (n.recipientRole || '').toUpperCase()
          return t === 'LAB' || t === 'LAB_RESULT' || recRole.includes('LAB') || (recRole === 'ALL' && (t === 'SYSTEM' || t === 'ALERT'))
        })
        setRawDbNotifications(roleNotifs)
        setNotifUnreadCount(roleNotifs.filter((n: any) => !n.isRead).length)
      } catch { }
    }
    fetchNotifCount()
    const interval = setInterval(fetchNotifCount, 20000)
    return () => clearInterval(interval)
  }, [])

  // Recent notifications preview for top bell dropdown
  const recentNotificationsPreview = useMemo(() => {
    const list: Array<{
      id: string
      raw_id?: string | number
      title: string
      message: string
      time: string
      priority: 'CRITICAL' | 'WARNING' | 'INFO'
      is_read: boolean
      category: string
      isLabOrder?: boolean
      labData?: any
    }> = []

    const seenIds = new Set<string>()

    // 1. STAT and Doctor Lab Orders
    labRequests.forEach(req => {
      const reqId = String(req.id || req.requestId || '')
      if (!reqId) return
      const isStat = (req.urgency || '').toUpperCase() === 'STAT' || (req.urgency || '').toUpperCase() === 'URGENT'
      const isCompleted = req.status === 'Completed' || req.status === 'Done' || req.status === 'Finalized'
      const isPaid = (req.payment_status || req.paymentStatus || '').toUpperCase() === 'PAID'
      const pName = req.patient_name || req.patientName || 'Patient'
      const pId = req.patient_id || req.patientId || 'ID'
      const dNameRaw = (req.doctor_name || req.doctorName || 'Staff Physician').trim()
      const dLabel = /^dr\.?\s/i.test(dNameRaw) ? dNameRaw : `Dr. ${dNameRaw}`
      const feeNum = Number(req.total_fee ?? req.total_price ?? req.totalPrice ?? 0)
      const feeText = feeNum > 0 ? ` ($${feeNum.toFixed(2)})` : ''
      const tests = req.test_names || req.testNames || 'Laboratory Analysis'
      const time = String(req.requested_date || req.requestedDate || req.created_at || 'Recently')

      if (isStat && !isCompleted) {
        const id = `bell-stat-${reqId}`
        if (!seenIds.has(id)) {
          seenIds.add(id)
          list.push({
            id,
            raw_id: req.id || reqId,
            title: `STAT Urgent: ${tests}`,
            message: `Emergency order for ${pName} (${pId}) requested by ${dLabel}.`,
            time,
            priority: 'CRITICAL',
            is_read: false,
            category: 'stat',
            isLabOrder: true,
            labData: req
          })
        }
      } else if (!isCompleted && !isPaid) {
        const id = `bell-unpaid-${reqId}`
        if (!seenIds.has(id)) {
          seenIds.add(id)
          list.push({
            id,
            raw_id: req.id || reqId,
            title: `Payment Pending: ${pName}`,
            message: `Awaiting reception fee confirmation for ${tests}${feeText}.`,
            time,
            priority: 'WARNING',
            is_read: false,
            category: 'billing',
            isLabOrder: true,
            labData: req
          })
        }
      } else if (!isCompleted) {
        const id = `bell-pending-${reqId}`
        if (!seenIds.has(id)) {
          seenIds.add(id)
          list.push({
            id,
            raw_id: req.id || reqId,
            title: `Doctor Order: ${tests}`,
            message: `New test requisition for ${pName} (${pId}) by ${dLabel}.`,
            time,
            priority: 'WARNING',
            is_read: false,
            category: 'order',
            isLabOrder: true,
            labData: req
          })
        }
      }
    })

    // 2. Database notifications
    rawDbNotifications.forEach(n => {
      const id = `bell-db-${n.id}`
      if (!seenIds.has(id)) {
        seenIds.add(id)
        const isCrit = (n.priority || '').toUpperCase() === 'CRITICAL' || (n.type || '').toUpperCase() === 'ALERT'
        list.push({
          id,
          raw_id: n.id,
          title: n.title || 'Lab Notification',
          message: n.message || 'Hospital system notification.',
          time: String(n.createdAt || 'Recently'),
          priority: isCrit ? 'CRITICAL' : 'INFO',
          is_read: Boolean(n.isRead),
          category: 'system'
        })
      }
    })

    return list.slice(0, 15)
  }, [labRequests, rawDbNotifications])

  // Total unread notifications count for bell badge
  const totalLabNotificationsCount = useMemo(() => {
    return recentNotificationsPreview.filter(n => !n.is_read).length
  }, [recentNotificationsPreview])

  const handleMarkAllAlertsRead = async () => {
    try {
      const notifService = (await import('@/services/notificationService')).default
      await notifService.markAllAsRead()
      setRawDbNotifications(prev => prev.map(n => ({ ...n, isRead: true })))
      setNotifUnreadCount(0)
    } catch {}
  }

  const handleMarkAlertRead = async (rawId?: string | number) => {
    if (!rawId) return
    try {
      if (typeof rawId === 'number') {
        const notifService = (await import('@/services/notificationService')).default
        await notifService.markAsRead(rawId)
      }
      setRawDbNotifications(prev => prev.map(n => n.id === rawId ? { ...n, isRead: true } : n))
      setNotifUnreadCount(prev => Math.max(0, prev - 1))
    } catch {}
  }

  const loadLabData = async () => {
    setLoading(true)
    try {
      const [labRes, patRes, queueRes, notesRes] = await Promise.allSettled([
        labService.getLabRequests(),
        receptionService.getPatients(),
        receptionService.getQueueVisits(),
        doctorService.getMedicalNotes()
      ])
      if (labRes.status === 'fulfilled' && Array.isArray(labRes.value)) {
        setLabRequests(labRes.value)
      }
      if (patRes.status === 'fulfilled' && Array.isArray(patRes.value)) {
        setPatientsList(patRes.value)
      }
      if (queueRes.status === 'fulfilled' && Array.isArray(queueRes.value)) {
        setQueueVisitsList(queueRes.value)
      }
      if (notesRes.status === 'fulfilled' && Array.isArray(notesRes.value)) {
        setMedicalNotesList(notesRes.value)
      }
    } catch (err) {
      console.warn('Error loading lab data:', err)
    } finally {
      setLoading(false)
    }
  }

  const silentLabSync = useCallback(async () => {
    try {
      const data = await labService.getLabRequests()
      if (Array.isArray(data)) {
        setLabRequests(prev => {
          if (prev.length === data.length && JSON.stringify(prev) === JSON.stringify(data)) {
            return prev
          }
          return data
        })
      }
    } catch (err) { }
  }, [])

  // Sub-1-Second Real-Time Synchronization Hook
  const { isLiveConnected, syncPulse } = useRealtimeSync({
    intervalMs: 15000,
    onRefresh: silentLabSync,
    onEvent: (event: RealtimePayload) => {
      if (event.type === HMS_EVENTS.LAB_UPDATED || event.type === HMS_EVENTS.PAYMENT_UPDATED) {
        playRealtimeSound('call')
        setToastMessage(event.message || 'New lab test order dispatched from Reception!')
        setTimeout(() => setToastMessage(''), 6000)
        silentLabSync()
      } else if (event.type === HMS_EVENTS.DIRECT_ALERT) {
        playRealtimeSound('urgent')
        setToastMessage(`URGENT: ${event.message}`)
        setTimeout(() => setToastMessage(''), 8000)
      }
    }
  })

  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    setMounted(true)
  }, [])

  const labTechName = (mounted && (user?.full_name || user?.name))
    ? (user?.full_name || user?.name)
    : (mounted && user?.email ? user.email.split('@')[0] : 'Liban Ali')

  const getInitials = (name: string) => {
    if (!name) return 'LA'
    const parts = name.trim().split(' ')
    return parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : name.slice(0, 2).toUpperCase()
  }

  // All doctor lab orders reach the Laboratory staff immediately alongside Reception
  const allLabRequests = useMemo(() => {
    return labRequests
  }, [labRequests])

  // Derived Counts for Laboratory Workbench
  const pendingCount = useMemo(() => {
    return allLabRequests.filter(l => l.status === 'Pending' || l.status === 'Ready for Laboratory' || l.status === 'Ready for Processing' || l.status === 'Awaiting Sample' || l.status === 'Awaiting Payment').length
  }, [allLabRequests])

  const inProgressCount = useMemo(() => {
    return allLabRequests.filter(l => l.status === 'In Progress' || l.status === 'Sample Collected' || l.status === 'Processing' || l.status === 'Analyzing').length
  }, [allLabRequests])

  const completedCount = useMemo(() => {
    // 'Prescribed' is a completed sub-state — lab finished the work, doctor reviewed & prescribed
    return allLabRequests.filter(l =>
      l.status === 'Completed' || l.status === 'Done' || l.status === 'Finalized' || l.status === 'Prescribed'
    ).length
  }, [allLabRequests])


  const urgentCount = useMemo(() => {
    return allLabRequests.filter(l => (l.urgency || '').toUpperCase() === 'STAT' || (l.urgency || '').toUpperCase() === 'URGENT').length
  }, [allLabRequests])

  // Filtered List
  const filteredLabRequests = useMemo(() => {
    let list = [...allLabRequests]

    // Active Tab / Pill Filter
    if (activeFilter === 'Pending') {
      list = list.filter(l => l.status === 'Pending' || l.status === 'Ready for Laboratory' || l.status === 'Ready for Processing' || l.status === 'Awaiting Sample' || l.status === 'Awaiting Payment')
    } else if (activeFilter === 'In Progress') {
      list = list.filter(l => l.status === 'In Progress' || l.status === 'Sample Collected' || l.status === 'Processing' || l.status === 'Analyzing')
    } else if (activeFilter === 'Completed') {
      // Include 'Prescribed' in the Completed view — it means lab completed AND doctor already reviewed.
      // These are PERMANENT medical records that must never disappear from the Completed Results list.
      list = list.filter(l =>
        l.status === 'Completed' || l.status === 'Done' || l.status === 'Finalized' || l.status === 'Prescribed'
      )
      // Sort by completion date DESC — newest completed result always appears first
      list = list.sort((a, b) => {
        const aDate = a.calculated_at || a.paid_at || a.created_at
        const bDate = b.calculated_at || b.paid_at || b.created_at
        if (!aDate && !bDate) return 0
        if (!aDate) return 1
        if (!bDate) return -1
        return new Date(bDate).getTime() - new Date(aDate).getTime()
      })
    } else if (activeFilter === 'Urgent') {
      list = list.filter(l => (l.urgency || '').toUpperCase() === 'STAT' || (l.urgency || '').toUpperCase() === 'URGENT')
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      list = list.filter(l =>
        ((l.patient_name || l.patientName) && (l.patient_name || l.patientName)!.toLowerCase().includes(q)) ||
        ((l.patient_id || l.patientId) && (l.patient_id || l.patientId)!.toLowerCase().includes(q)) ||
        ((l.test_names || l.testNames) && (l.test_names || l.testNames)!.toLowerCase().includes(q)) ||
        ((l.doctor_name || l.doctorName) && (l.doctor_name || l.doctorName)!.toLowerCase().includes(q))
      )
    }

    return list
  }, [allLabRequests, activeFilter, searchQuery])

  const totalPages = Math.ceil(filteredLabRequests.length / pageSize) || 1
  const paginatedLabRequests = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredLabRequests.slice(start, start + pageSize)
  }, [filteredLabRequests, currentPage])

  // Navigation Links
  const menuLinks = [
    { id: 'all', label: 'All Orders', filter: 'ALL', Icon: FlaskConical },
    { id: 'reports', label: 'Laboratory Report', filter: 'REPORTS', Icon: FileText },
    { id: 'pending', label: 'Pending Requests', filter: 'Pending', badge: pendingCount > 0 ? String(pendingCount) : undefined, Icon: Clock },
    { id: 'progress', label: 'In Progress', filter: 'In Progress', badge: inProgressCount > 0 ? String(inProgressCount) : undefined, Icon: Zap },
    { id: 'completed', label: 'Completed Results', filter: 'Completed', badge: completedCount > 0 ? String(completedCount) : undefined, Icon: CheckCircle2 },
    { id: 'urgent', label: 'Urgent STAT', filter: 'Urgent', badge: urgentCount > 0 ? String(urgentCount) : undefined, Icon: AlertTriangle },
    { id: 'notifications', label: 'Notifications', filter: 'NOTIFICATIONS', badge: notifUnreadCount > 0 ? String(notifUnreadCount) : undefined, Icon: Bell }
  ]

  // Handlers
  const handleLogout = async () => {
    await logout()
    router.push('/login')
  }

  const startProcessing = async (lab: LabRequestType) => {
    if (lab.payment_status !== 'PAID' && lab.payment_status !== 'Paid') {
      alert(`⚠️ Payment Required: The fee for ${lab.patient_name || lab.patientName} has not been approved by Reception yet. Testing cannot begin until payment is approved.`)
      return
    }
    try {
      const updated = await labService.updateLabRequest(lab.id, {
        status: 'In Progress',
        performed_by: labTechName
      })
      setLabRequests(prev => prev.map(l => l.id === lab.id ? updated : l))
      setToastMessage(`Started processing lab test for ${lab.patient_name || lab.patientName}!`)
      setTimeout(() => setToastMessage(''), 4000)
    } catch (err: any) {
      alert(`Error starting test: ${err.message}`)
    }
  }

  const [nowTick, setNowTick] = useState<number>(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const isLabOrderCompleted = (lab: any): boolean => {
    const st = String(lab?.status || '').trim().toLowerCase()
    return (
      st === 'completed' ||
      st === 'done' ||
      st === 'finalized' ||
      st === 'prescribed' ||
      st === 'archived' ||
      st === 'returned' ||
      st === 'dispatched'
    )
  }

  // 3-Hour Edit Lock Window for completed laboratory results
  const RESULT_LOCK_WINDOW_MS = 3 * 60 * 60 * 1000
  const getLabResultLockInfo = (lab: any) => {
    const completed = isLabOrderCompleted(lab)
    const refRaw = lab?.updated_at || lab?.calculated_at || lab?.paid_at || lab?.created_at
    const refMs = refRaw ? new Date(refRaw).getTime() : 0
    const elapsedMs = refMs > 0 ? Math.max(0, nowTick - refMs) : RESULT_LOCK_WINDOW_MS + 1
    const remainingMs = completed ? Math.max(0, RESULT_LOCK_WINDOW_MS - elapsedMs) : RESULT_LOCK_WINDOW_MS
    const isLocked = completed && remainingMs <= 0
    const totalSecs = Math.floor(remainingMs / 1000)
    const hrs = Math.floor(totalSecs / 3600)
    const mins = Math.floor((totalSecs % 3600) / 60)
    const secs = totalSecs % 60
    const remainingFormatted = `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`
    return {
      isCompleted: completed,
      isLocked,
      remainingMs,
      remainingFormatted,
    }
  }

  const handleInvestigateAndTest = async (lab: LabRequestType) => {
    // Completed / Returned / Prescribed orders are locked — open read-only report instead of re-investigating
    if (isLabOrderCompleted(lab)) {
      openResultModal(lab, true)
      return
    }
    const isPaid = (lab.payment_status || '').toUpperCase() === 'PAID'
    if (!isPaid) {
      alert(`⚠️ Payment Required: The fee for ${lab.patient_name || lab.patientName} has not been approved by Reception yet. Testing cannot begin until payment is approved.`)
      return
    }

    try {
      if (lab.status !== 'In Progress') {
        const updated = await labService.updateLabRequest(lab.id, {
          status: 'In Progress',
          performed_by: labTechName
        })
        setLabRequests(prev => prev.map(l => l.id === lab.id ? { ...l, ...updated, status: 'In Progress' } : l))

        broadcastRealtimeEvent({
          type: HMS_EVENTS.LAB_UPDATED,
          sender: labTechName || 'Laboratory Technologist',
          patientName: lab.patient_name || lab.patientName,
          patientId: lab.patient_id || lab.patientId,
          message: `Sample analysis started for ${lab.patient_name || lab.patientName} (${lab.test_names || lab.testNames})`,
          data: { ...lab, ...updated, status: 'In Progress' }
        })
      }
    } catch (err: any) {
      console.warn('Status update notice:', err)
    }

    openResultModal({ ...lab, status: 'In Progress' }, false)
  }

  // ─── LIS Structured Test Handlers ─────────────────────────────────────────
  const handleUpdateTestResult = (categoryId: string, testKey: string, val: string) => {
    setActiveCategoryGroups(prev => prev.map(grp => {
      if (grp.id !== categoryId) return grp
      return {
        ...grp,
        tests: grp.tests.map(t => {
          if (t.key !== testKey) return t
          const flag = autoFlag(val, t.referenceRange, t.criticalLow, t.criticalHigh)
          return { ...t, value: val, flag }
        })
      }
    }))
    // Keep perTestResults in sync
    setPerTestResults(prev => ({ ...prev, [testKey]: val }))
  }

  const handleAutoFillCategoryNormal = (categoryId: string) => {
    setActiveCategoryGroups(prev => prev.map(grp => {
      if (grp.id !== categoryId) return grp
      return {
        ...grp,
        tests: grp.tests.map(t => {
          let normalVal = t.normalDefault || ''
          if (!normalVal && t.inputType === 'select' && t.options) {
            if (t.options.includes('Negative')) normalVal = 'Negative'
            else if (t.options.includes('Non-Reactive')) normalVal = 'Non-Reactive'
            else if (t.options.includes('Normal')) normalVal = 'Normal'
            else if (t.options.includes('Not Detected')) normalVal = 'Not Detected'
            else if (t.options.includes('Absent')) normalVal = 'Absent'
            else normalVal = t.options[0] || ''
          }
          if (!normalVal && t.inputType === 'number' && t.referenceRange) {
            const parts = t.referenceRange.split('-').map(p => parseFloat(p.trim())).filter(n => !isNaN(n))
            if (parts.length === 2) {
              const mid = ((parts[0] + parts[1]) / 2)
              normalVal = Number.isInteger(mid) ? mid.toString() : mid.toFixed(1)
            }
          }
          const flag = autoFlag(normalVal, t.referenceRange, t.criticalLow, t.criticalHigh) || (normalVal ? 'Normal' : '')
          return { ...t, value: normalVal, flag }
        })
      }
    }))
  }

  const handleClearCategory = (categoryId: string) => {
    setActiveCategoryGroups(prev => prev.map(grp => {
      if (grp.id !== categoryId) return grp
      return {
        ...grp,
        tests: grp.tests.map(t => ({ ...t, value: '', flag: '' }))
      }
    }))
  }

  const toggleCollapseCategory = (categoryId: string) => {
    setCollapsedCategories(prev => ({
      ...prev,
      [categoryId]: !prev[categoryId]
    }))
  }

  const openResultModal = (lab: LabRequestType, isViewOnly = false) => {
    if (!isViewOnly && lab.payment_status !== 'PAID' && lab.payment_status !== 'Paid') {
      alert(`⚠️ Payment Required: Fee must be approved by Reception before entering lab results for ${lab.patient_name || lab.patientName}.`)
      return
    }
    setSelectedLab(lab)
    setIsViewingResults(isViewOnly)

    // Parse attachments (single URL or JSON array)
    const initialAttachments = parseAttachmentUrls(lab.attachment_url || lab.attachmentUrl)
    setAttachments(initialAttachments)

    // Resolve structured category groups for ONLY requested medical categories
    const groups = resolveRequestedCategories(
      lab.test_names || lab.testNames || '',
      lab.test_prices_json,
      lab.results_summary
    )
    setActiveCategoryGroups(groups)
    setCollapsedCategories({})

    // Backward-compatible panel definition
    const panelDef = getPanel(lab.test_names || lab.testNames || '')
    setActivePanelDef(panelDef)

    if (panelDef) {
      let savedItems: LabPanelResultItem[] = []
      if (lab.test_prices_json) {
        try {
          const parsed = typeof lab.test_prices_json === 'string' ? JSON.parse(lab.test_prices_json) : lab.test_prices_json
          if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].key) {
            savedItems = parsed
          }
        } catch { }
      }
      const initItems: LabPanelResultItem[] = panelDef.items.map(item => {
        const saved = savedItems.find(s => s.key === item.key)
        return {
          key: item.key,
          label: item.label,
          value: saved?.value || '',
          unit: item.unit,
          referenceRange: item.referenceRange,
          flag: saved?.flag || '',
          comment: saved?.comment || '',
          category: item.category
        }
      })
      setPanelResults(initItems)
    } else {
      setPanelResults([])
    }

    setShowUploadMenu(false)
    setResultForm({
      status: lab.status === 'Pending' ? 'Completed' : (lab.status || 'Completed'),
      urgency: lab.urgency || 'Normal',
      results_summary: lab.results_summary || '',
      notes: lab.notes || '',
      performed_by: lab.performed_by || labTechName,
      attachment_url: lab.attachment_url || ''
    })
  }

  const closeResultModal = () => {
    stopCamera()
    setShowUploadMenu(false)
    setSelectedLab(null)
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files && files.length > 0) {
      const fileList = Array.from(files)
      for (const file of fileList) {
        try {
          const compressedDataUrl = await compressImageFileToDataUrl(file, 1400, 0.82)
          if (compressedDataUrl) {
            setAttachments(prev => [...prev, compressedDataUrl])
          }
        } catch (err) {
          console.warn('Lab image compression/read failed:', err)
        }
      }
    }
    e.target.value = ''
  }

  const startCamera = async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        cameraFallbackInputRef.current?.click()
        return
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
      })
      cameraStreamRef.current = stream
      setIsCameraActive(true)
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.play().catch(() => { })
        }
      }, 100)
    } catch (err) {
      console.warn('Direct webcam access failed, using native camera fallback:', err)
      cameraFallbackInputRef.current?.click()
    }
  }

  const stopCamera = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach(track => track.stop())
      cameraStreamRef.current = null
    }
    setIsCameraActive(false)
  }

  const capturePhoto = () => {
    if (!videoRef.current) return
    const video = videoRef.current
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth || 1280
    canvas.height = video.videoHeight || 720
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
      setAttachments(prev => [...prev, dataUrl])
    }
    stopCamera()
  }

  const removeAttachment = (indexToRemove: number) => {
    setAttachments(prev => prev.filter((_, idx) => idx !== indexToRemove))
  }

  const saveResults = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedLab) return

    // Enforce 3-hour result lock if timer expired while editing
    if (getLabResultLockInfo(selectedLab).isLocked) {
      alert('🔒 Result Locked: Waqtigii wax-ka-beddelka natiijada (3 saacadood) wuu dhammaaday. Natiijadan lama beddeli karo.')
      setIsViewingResults(true)
      return
    }

    // All tests across active category groups
    const allTests: LISResultItem[] = activeCategoryGroups.flatMap(g => g.tests)
    const filledTests = allTests.filter(t => t.value && t.value.trim())

    // Validation: Require at least one test value, a summary/note, OR an uploaded image/scan attachment
    if (filledTests.length === 0 && !resultForm.results_summary.trim() && attachments.length === 0) {
      alert('⚠️ Laboratory Validation Error:\n\nPlease enter at least one test result value, pathology note, or attach a lab printout image before completing.')
      return
    }

    // Strict per-parameter validation: numeric parameters must be valid non-negative numbers (no letters, no minus sign)
    for (const test of filledTests) {
      const valStr = test.value.trim()
      if (test.inputType === 'number') {
        if (valStr.startsWith('-') || !/^\d+(\.\d+)?$/.test(valStr)) {
          alert(`⚠️ Laboratory Validation Error:\n\n"${test.label}" must be a valid positive number (no negative values, letters, or symbols).`)
          return
        }
        const num = parseFloat(valStr)
        if (isNaN(num) || !isFinite(num) || num < 0) {
          alert(`⚠️ Laboratory Validation Error:\n\n"${test.label}" cannot be negative or invalid.`)
          return
        }
      } else if (test.inputType === 'text') {
        const obsRes = validateNonNumericText(valStr, test.label, 1, 200, true)
        if (!obsRes.valid) {
          alert(`⚠️ Laboratory Validation Error:\n\n${obsRes.error}`)
          return
        }
      }
    }

    if (resultForm.results_summary.trim() !== '') {
      const sumRes = validateNonNumericText(resultForm.results_summary, 'Pathology summary', 2, 2000, false)
      if (!sumRes.valid) {
        alert(`⚠️ Laboratory Validation Error:\n\n${sumRes.error}`)
        return
      }
    }

    if (resultForm.performed_by && resultForm.performed_by.trim() !== '') {
      const techRes = validatePatientName(resultForm.performed_by, 'Lab technologist name')
      if (!techRes.valid) {
        alert(`⚠️ Laboratory Validation Error:\n\n${techRes.error}`)
        return
      }
    }

    setSaving(true)
    try {
      // Auto-flag every test item across groups
      const flaggedGroups: LISCategoryGroup[] = activeCategoryGroups.map(grp => ({
        ...grp,
        tests: grp.tests.map(t => ({
          ...t,
          flag: autoFlag(t.value, t.referenceRange, t.criticalLow, t.criticalHigh)
        }))
      }))
      const allFlaggedTests = flaggedGroups.flatMap(g => g.tests)

      // Build structured summary grouped by medical category
      const structuredSummary = buildResultsSummaryFromGroups(flaggedGroups)
      const userTextSummary = resultForm.results_summary.trim()
      const finalSummary = [structuredSummary, userTextSummary].filter(Boolean).join('\n\n') || 'Diagnostic investigation completed.'

      const finalAttachmentUrl = attachments.length > 0
        ? (attachments.length === 1 ? attachments[0] : JSON.stringify(attachments))
        : ''

      const updatePayload: any = {
        status: 'Completed',
        urgency: resultForm.urgency,
        results_summary: finalSummary,
        notes: resultForm.notes,
        performed_by: resultForm.performed_by || labTechName,
        attachment_url: finalAttachmentUrl,
        panel_items: allFlaggedTests,
        test_prices_json: JSON.stringify(allFlaggedTests)
      }

      const updated = await labService.updateLabRequest(selectedLab.id, updatePayload)
      setLabRequests(prev => prev.map(l => l.id === selectedLab.id ? {
        ...l,
        ...updated,
        status: 'Completed',
        results_summary: finalSummary,
        test_prices_json: JSON.stringify(allFlaggedTests),
        attachment_url: finalAttachmentUrl
      } : l))

      // Broadcast lab results back to Doctor in <1s (strip bulky base64 so localStorage/SSE never overflow; Doctor fetches full DB record immediately)
      broadcastRealtimeEvent({
        type: HMS_EVENTS.LAB_UPDATED,
        sender: labTechName || 'Laboratory Technologist',
        patientName: selectedLab.patient_name || selectedLab.patientName,
        patientId: selectedLab.patient_id || selectedLab.patientId,
        message: `Lab results recorded for ${selectedLab.patient_name || selectedLab.patientName} (${selectedLab.test_names})${attachments.length > 0 ? ` — ${attachments.length} attachment(s)` : ''}`,
        data: stripLargeAttachmentsForRealtime({
          ...selectedLab,
          ...updated,
          status: 'Completed',
          results_summary: finalSummary,
          test_prices_json: JSON.stringify(allFlaggedTests),
          attachment_url: finalAttachmentUrl
        })
      })
      playRealtimeSound('success')

      setToastMessage(`Lab results for ${selectedLab.patient_name || selectedLab.patientName} saved and dispatched!`)
      setTimeout(() => setToastMessage(''), 4000)
      closeResultModal()
    } catch (err: any) {
      alert(`Error saving results: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  const deleteLabOrder = async (lab: LabRequestType) => {
    if (!confirm(`Are you sure you want to delete lab order for ${lab.patient_name || lab.patientName}?`)) return
    try {
      await labService.deleteLabRequest(lab.id)
      setLabRequests(prev => prev.filter(l => l.id !== lab.id))
      setToastMessage('Lab order deleted successfully.')
      setTimeout(() => setToastMessage(''), 4000)
    } catch (err: any) {
      alert(`Error deleting lab order: ${err.message}`)
    }
  }

  return (
    <PortalPrivacyGuard allowedRoles={['LAB_TECHNICIAN']} portalName="Clinical Pathology Laboratory">
      <div className="h-screen w-screen overflow-hidden bg-[#F5F7FC] text-[#061B3A] flex font-sans relative selection:bg-[#F50078] selection:text-white antialiased">

        {/* Toast Notification Banner */}
        {toastMessage && (
          <div className="fixed top-4 right-3 left-3 sm:right-6 sm:left-auto z-50 bg-[#061B3A] text-white border border-[#F50078]/45 p-4 rounded-2xl shadow-2xl flex items-center gap-3 max-w-md font-bold text-xs transition-all duration-300">
            <span className="w-6 h-6 rounded-full bg-[#F50078] text-white flex items-center justify-center font-extrabold text-sm shrink-0">✓</span>
            <span className="flex-1">{toastMessage}</span>
            <button onClick={() => setToastMessage('')} className="text-white/75 hover:text-[#F50078] font-bold cursor-pointer">✕</button>
          </div>
        )}

        {/* Mobile Sidebar Backdrop */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-[#041229]/70 backdrop-blur-sm z-40 lg:hidden transition-opacity duration-200 cursor-pointer"
            aria-hidden="true"
          />
        )}

        {/* PREMIUM DARK NAVY COLLAPSIBLE STICKY SIDEBAR */}
        <aside
          aria-label="Laboratory Navigation"
          style={{
            background: 'linear-gradient(180deg, #061B3A 0%, #09234B 52%, #041229 100%)',
            minHeight: 0
          }}
          className={`fixed lg:sticky top-0 left-0 z-50 h-screen ${
            sidebarCollapsed ? 'w-72 lg:w-[86px]' : 'w-72 lg:w-[278px] xl:w-[288px]'
          } max-w-[85vw] text-white border-r border-white/10 flex flex-col transition-all duration-300 ease-in-out shrink-0 shadow-[12px_0_40px_rgba(4,18,41,0.28)] overflow-hidden ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          }`}
        >
          {/* Subtle Top Hot-Pink Ambient Glow inside Navy Sidebar */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full blur-3xl opacity-25"
            style={{ background: 'radial-gradient(circle, #F50078 0%, transparent 70%)' }}
          />

          {/* Brand Header + Collapse Toggle */}
          <div className="relative z-10 p-3.5 border-b border-white/10 bg-[#051530]/80 backdrop-blur-md shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div
                className={`flex items-center justify-center flex-1 rounded-2xl bg-white shadow-[0_6px_20px_rgba(0,0,0,0.28)] ring-1 ring-[#F50078]/30 transition-all overflow-hidden ${
                  sidebarCollapsed ? 'lg:p-1.5 p-2' : 'p-2'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveFilter('ALL')
                    setSidebarOpen(false)
                  }}
                  title="NAAFIC Hospital — Laboratory Workstation"
                  className="flex items-center justify-center flex-1 px-1 py-0.5 min-w-0 group cursor-pointer"
                >
                  <img
                    src="/naafic-logo.png"
                    alt="NAAFIC SPECIALIST HOSPITAL"
                    className={`h-9 w-auto max-w-full object-contain transition-transform duration-200 group-hover:scale-105 ${
                      sidebarCollapsed ? 'lg:hidden' : ''
                    }`}
                  />
                  <img
                    src="/hospital-emblem-color.png"
                    alt="NAAFIC Emblem"
                    className={`hidden h-8 w-8 object-contain transition-transform duration-200 group-hover:scale-110 ${
                      sidebarCollapsed ? 'lg:block' : ''
                    }`}
                  />
                </button>
              </div>

              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
                aria-label={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
                className="hidden lg:flex items-center justify-center w-8 h-8 rounded-xl bg-white/10 hover:bg-[#F50078] text-white/80 hover:text-white border border-white/10 transition-all duration-200 shrink-0 cursor-pointer active:scale-95"
              >
                {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close Navigation"
                className="lg:hidden text-white/80 hover:text-white p-2 rounded-xl bg-white/10 hover:bg-[#F50078] border border-white/15 transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Menu Links */}
          <nav className="relative z-10 p-3 space-y-4 overflow-y-auto flex-1 lab-navy-scroll">
            <div>
              <h3 className={`px-3 text-[10.5px] font-extrabold text-white/50 uppercase tracking-[0.14em] mb-2 flex items-center gap-2 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
                <span>Lab Console</span>
              </h3>
              <div className="space-y-1.5">
                {menuLinks.map(link => {
                  const isSelected = activeFilter === link.filter
                  const NavIcon = link.Icon
                  return (
                    <button
                      key={link.id}
                      type="button"
                      title={link.label}
                      onClick={() => {
                        setActiveFilter(link.filter)
                        setSidebarOpen(false)
                      }}
                      className={`group relative w-full flex items-center ${
                        sidebarCollapsed ? 'lg:justify-center lg:px-2' : 'justify-between px-2.5'
                      } py-2.5 rounded-2xl transition-all duration-200 text-[13.5px] font-semibold active:scale-[0.98] text-left cursor-pointer ${
                        isSelected
                          ? 'bg-gradient-to-r from-[#F50078] via-[#FF1F8A] to-[#D10066] text-white font-bold border border-white/25 shadow-[0_10px_26px_rgba(245,0,120,0.38)]'
                          : 'bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/5 hover:border-[#F50078]/40 hover:translate-x-0.5'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all duration-200 ${
                          isSelected
                            ? 'bg-white/20 text-white shadow-inner'
                            : 'bg-[#0B254D] text-white/75 border border-white/10 group-hover:bg-[#F50078]/20 group-hover:text-white group-hover:border-[#F50078]/40'
                        }`}>
                          <NavIcon className="w-4 h-4 shrink-0" />
                        </div>
                        <span className={`tracking-wide truncate font-semibold ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                          {link.label}
                        </span>
                      </div>
                      <div className={`flex items-center gap-1.5 shrink-0 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                        {link.badge && (
                          <span className={`px-2 py-0.5 text-[10.5px] font-black rounded-full ${
                            isSelected ? 'bg-white text-[#F50078]' : 'bg-[#F50078] text-white shadow-xs'
                          }`}>
                            {link.badge}
                          </span>
                        )}
                        <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${
                          isSelected ? 'text-white' : 'text-white/40 group-hover:text-[#F50078] group-hover:translate-x-0.5'
                        }`} />
                      </div>
                      {sidebarCollapsed && link.badge && (
                        <span className="hidden lg:block absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[#F50078] ring-2 ring-[#061B3A]" />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          </nav>

          {/* FIXED Footer: Magnetic Sign Out */}
          <div className="relative z-10 p-3.5 border-t border-white/10 bg-[#041229]/90 shrink-0">
            <AdminMagneticButton
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              strength={0.22}
              maxOffset={6}
              className="w-full bg-gradient-to-r from-[#F50078] via-[#FF1F8A] to-[#C80062] hover:brightness-110 active:scale-[0.98] text-white font-extrabold text-[13px] py-3 px-3 rounded-2xl shadow-[0_10px_25px_rgba(245,0,120,0.35)] border border-white/20 cursor-pointer"
              innerClassName="w-full"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className={`tracking-wider uppercase ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                Sign Out
              </span>
            </AdminMagneticButton>
          </div>
        </aside>

        {/* Right Column: Sticky Glass Navy Top Header + Scrollable Lab Main */}
        <div className="flex-1 flex flex-col min-w-0 h-full min-h-0 overflow-hidden relative z-10">
          <AdminViewOnlyBanner portalName="Clinical Pathology Laboratory" />

          {/* STICKY FROSTED-GLASS NAVY TOP NAVIGATION BAR */}
          <header
            style={{
              background: 'linear-gradient(90deg, rgba(6, 27, 58, 0.94) 0%, rgba(10, 36, 77, 0.92) 55%, rgba(6, 27, 58, 0.95) 100%)',
              backdropFilter: 'blur(18px)',
              WebkitBackdropFilter: 'blur(18px)'
            }}
            className="sticky top-0 z-30 w-full max-w-full border-b border-white/10 text-white px-3 sm:px-5 lg:px-8 py-2.5 sm:py-3 flex items-center justify-between shadow-[0_8px_32px_rgba(6,27,58,0.22)] shrink-0 relative"
          >
            {/* Razor Hot-Pink Accent Hairline Along Bottom Edge */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#F50078]/70 to-transparent"
            />

            {/* Left Header: Desktop Collapse, Title & Search */}
            <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                aria-label={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
                title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
                className="hidden lg:inline-flex p-2 rounded-xl bg-white/5 hover:bg-[#F50078]/20 text-white/75 hover:text-white border border-white/10 hover:border-[#F50078]/40 shrink-0 transition-all duration-200 cursor-pointer active:scale-95"
              >
                {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
              </button>

              <div className="min-w-0 flex-1 max-w-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-sm sm:text-base lg:text-lg font-extrabold text-white tracking-tight leading-tight truncate">
                    Laboratory Workstation
                  </h1>
                  <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white border border-white/25 shrink-0 shadow-[0_4px_14px_rgba(245,0,120,0.4)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                    <span>PATHOLOGY LIS</span>
                  </span>
                </div>
                <p className="hidden sm:block text-[11px] font-medium text-white/65 mt-0.5 truncate">
                  NAAFIC SPECIALIST HOSPITAL Control System
                </p>
              </div>

              {/* Center Search Bar (Tablet & Desktop) */}
              <div className="hidden md:flex items-center ml-2">
                <div className="relative w-60 lg:w-80">
                  <Search className="w-4 h-4 text-[#F50078] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    type="text"
                    placeholder="Search patient, ID, doctor..."
                    className="w-full pl-9 pr-4 py-1.5 rounded-xl !bg-white !border !border-white/20 text-xs !text-[#061B3A] font-semibold placeholder:text-[#061B3A]/45 transition-all shadow-sm"
                  />
                </div>
              </div>
            </div>

            {/* Right Header: Date, Notifications & Lab Tech Profile */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {/* Live Date Display */}
              <div className="hidden xl:inline-flex items-center gap-1.5 text-xs text-white/90 font-semibold px-3 py-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-md">
                <Calendar className="w-3.5 h-3.5 text-[#F50078]" />
                <span className="text-[11px] font-semibold tracking-tight">{headerDateString || 'Monday, August 24, 2026'}</span>
              </div>

              {/* Mobile Search Toggle */}
              <button
                type="button"
                onClick={() => setShowMobileSearch(!showMobileSearch)}
                aria-label="Search Tests"
                className="md:hidden p-2 rounded-xl bg-white/10 hover:bg-[#F50078] text-white border border-white/15 transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>

              {/* Dedicated Laboratory Notification Bell & Interactive Dropdown */}
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setShowNotificationDropdown(prev => !prev)}
                  className={`relative p-2 sm:p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-center shrink-0 active:scale-95 ${
                    showNotificationDropdown || activeFilter === 'NOTIFICATIONS'
                      ? 'bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white border-white/30 shadow-md shadow-[#F50078]/35'
                      : 'bg-white/10 hover:bg-[#F50078] text-white border-white/15 hover:border-[#F50078]'
                  }`}
                  title="Laboratory Notifications & Sentinel Alerts"
                  aria-label="Laboratory Notifications & Sentinel Alerts"
                >
                  <Bell className="w-4 h-4 shrink-0" />
                  {totalLabNotificationsCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 bg-[#F50078] text-white text-[9px] font-black rounded-full flex items-center justify-center border-2 border-[#061B3A] shadow-md animate-pulse font-mono">
                      {totalLabNotificationsCount > 99 ? '99+' : totalLabNotificationsCount}
                    </span>
                  )}
                </button>

                {/* Dropdown Popover Preview (Deep Navy • White • Hot Pink) */}
                {showNotificationDropdown && (
                  <>
                    <div
                      className="fixed inset-0 z-40 bg-[#041229]/45 sm:bg-transparent backdrop-blur-2xs sm:backdrop-blur-none"
                      onClick={() => setShowNotificationDropdown(false)}
                    />
                    <div className="fixed sm:absolute left-2.5 right-2.5 sm:left-auto sm:right-0 top-[60px] sm:top-full sm:mt-2 w-auto sm:w-96 max-w-sm sm:max-w-none mx-auto sm:mx-0 bg-[#061B3A] border border-white/15 rounded-2xl shadow-2xl z-50 overflow-hidden font-['Poppins',sans-serif] animate-fade-in">
                      <div className="p-3.5 sm:p-4 bg-[#041229] border-b border-white/10 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Bell className="w-4 h-4 text-[#F50078]" />
                          <span className="text-xs font-black text-white tracking-wide">Notifications &amp; Alerts</span>
                          {totalLabNotificationsCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#F50078] text-white font-mono">
                              {totalLabNotificationsCount}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleMarkAllAlertsRead()}
                            className="text-[10px] font-bold text-white/85 hover:text-white px-2 py-1 rounded-lg bg-white/10 hover:bg-[#F50078] border border-white/15 cursor-pointer transition-colors"
                            title="Mark all notifications as read"
                          >
                            Mark all read
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowNotificationDropdown(false)}
                            className="text-white/60 hover:text-white p-1 cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                      </div>

                      <div className="max-h-72 overflow-y-auto lab-navy-scroll divide-y divide-white/10">
                        {recentNotificationsPreview.length === 0 ? (
                          <div className="p-6 text-center text-xs font-semibold text-white/65">
                            All systems healthy. No active lab alerts or notifications.
                          </div>
                        ) : (
                          recentNotificationsPreview.map((item) => (
                            <div
                              key={item.id}
                              onClick={() => {
                                if (!item.is_read && item.raw_id) {
                                  handleMarkAlertRead(item.raw_id)
                                }
                                setShowNotificationDropdown(false)
                                if (item.isLabOrder && item.labData) {
                                  handleInvestigateAndTest(item.labData)
                                } else {
                                  setActiveFilter('NOTIFICATIONS')
                                }
                              }}
                              className={`p-3 transition-colors cursor-pointer hover:bg-white/10 flex items-start gap-3 ${
                                !item.is_read ? 'bg-white/5' : 'opacity-75'
                              }`}
                            >
                              <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                                item.priority === 'CRITICAL' ? 'bg-[#F50078] animate-pulse' : 'bg-[#FF5CAA]'
                              }`} />
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex items-center justify-between gap-1">
                                  <h4 className="text-xs font-black text-white truncate">{item.title}</h4>
                                  <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-[#F50078]/20 text-[#FF5CAA] border border-[#F50078]/40 font-mono">
                                    {item.priority}
                                  </span>
                                </div>
                                <p className="text-[11px] text-white/75 line-clamp-2 leading-relaxed">
                                  {item.message}
                                </p>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      <div className="p-2.5 bg-[#041229] border-t border-white/10">
                        <button
                          type="button"
                          onClick={() => {
                            setShowNotificationDropdown(false)
                            setActiveFilter('NOTIFICATIONS')
                          }}
                          className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#F50078] to-[#FF2A92] hover:brightness-110 text-white text-xs font-black tracking-wide flex items-center justify-center gap-2 shadow-md cursor-pointer transition-all active:scale-[0.98]"
                        >
                          <span>See More / View All Notifications Hub</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="hidden sm:block h-6 w-px bg-white/15 mx-0.5" />

              {/* User Profile Pill & Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(!showProfileMenu)
                    setShowNotifications(false)
                  }}
                  className="flex items-center gap-2 sm:gap-2.5 p-1 sm:px-2.5 sm:py-1.5 rounded-xl bg-white/5 hover:bg-white/15 active:bg-white/20 transition-all cursor-pointer group border border-white/10 hover:border-[#F50078]/50"
                >
                  <div className="ring-2 ring-[#F50078]/60 rounded-full">
                    <UserAvatar
                      name={labTechName}
                      src={user?.avatar_url}
                      role="LAB_TECHNICIAN"
                      size="sm"
                    />
                  </div>
                  <div className="hidden sm:block text-left">
                    <div className="flex items-center gap-1.5">
                      <span suppressHydrationWarning className="text-xs font-bold text-white truncate max-w-[100px] lg:max-w-[130px] leading-tight">
                        {labTechName}
                      </span>
                      <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
                    </div>
                    <div suppressHydrationWarning className="text-[9.5px] font-extrabold text-[#FF5CAA] tracking-wider uppercase leading-tight mt-0.5">
                      LAB TECHNICIAN
                    </div>
                  </div>
                  <ChevronDown className={`w-3.5 h-3.5 text-white/70 group-hover:text-[#F50078] hidden sm:block transition-transform duration-200 ${showProfileMenu ? 'rotate-180 text-[#F50078]' : ''}`} />
                </button>

                {/* Profile Dropdown Popover Menu (Navy • White • Hot Pink) */}
                {showProfileMenu && (
                  <div className="absolute right-0 mt-2.5 w-64 max-w-[calc(100vw-24px)] bg-white border border-[#061B3A]/15 rounded-2xl shadow-[0_20px_50px_rgba(6,27,58,0.22)] p-2 z-50 text-xs text-[#061B3A] animate-in fade-in zoom-in-95 duration-150">
                    <div className="p-3 rounded-xl bg-[#061B3A] text-white mb-1.5 flex items-center gap-3">
                      <UserAvatar
                        name={labTechName}
                        src={user?.avatar_url}
                        role="LAB_TECHNICIAN"
                        size="md"
                        className="ring-2 ring-[#F50078]/60 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-extrabold text-white truncate text-xs">{labTechName}</div>
                        <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-[#F50078] text-white text-[9px] font-black uppercase tracking-wider">
                          LAB TECHNICIAN
                        </div>
                        <div className="text-[10.5px] text-white/70 truncate mt-1">{user?.email || 'lab@hospital.com'}</div>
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
                        className="w-full px-3 py-2 text-left rounded-xl hover:bg-[#FFF0F7] font-bold text-[#061B3A] flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <KeyRound className="w-4 h-4 text-[#F50078] shrink-0" />
                        <span>Change Password</span>
                      </button>
                    </div>

                    <div className="pt-1.5 mt-1.5 border-t border-[#061B3A]/10">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full px-3 py-2 text-left rounded-xl bg-[#FFF0F7] hover:bg-[#F50078] text-[#F50078] hover:text-white font-extrabold text-xs flex items-center gap-2.5 cursor-pointer transition-all"
                      >
                        <LogOut className="w-4 h-4 shrink-0" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Mobile Search Bar Expandable */}
          {showMobileSearch && (
            <div className="md:hidden px-3 sm:px-4 py-2.5 bg-[#061B3A] border-b border-white/10 shadow-sm animate-in fade-in duration-150 shrink-0">
              <div className="relative w-full">
                <Search className="w-4 h-4 text-[#F50078] absolute left-3.5 top-2.5 pointer-events-none" />
                <input
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  type="text"
                  placeholder="Search patient, ID, or doctor..."
                  autoFocus
                  className="w-full pl-9 pr-8 py-1.5 rounded-xl !bg-white text-xs !text-[#061B3A] placeholder-[#061B3A]/45 font-semibold"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1.5 text-[#061B3A]/60 hover:text-[#F50078] text-xs font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Main Workspace View */}
          <main className="flex-1 overflow-y-auto lab-light-scroll p-3 sm:p-5 lg:p-8 space-y-5 sm:space-y-6 z-10 bg-[#F5F7FC] w-full max-w-[1750px] mx-auto box-border">

            {activeFilter === 'REPORTS' ? (
              <div className="space-y-4">
                <LaboratoryReportsHub
                  labRequests={labRequests}
                  patientsList={patientsList}
                  currentTechName={labTechName}
                  onOpenLabOrder={(lab, isViewOnly) => openResultModal(lab, isViewOnly)}
                  onRefresh={loadLabData}
                />
              </div>
            ) : activeFilter === 'MESSAGES' ? (
              <div className="space-y-4">
                <HospitalMessagingDashboard
                  portalRole="LAB_TECHNICIAN"
                  portalDepartment="Laboratory"
                />
              </div>
            ) : activeFilter === 'NOTIFICATIONS' ? (
              <div className="space-y-4">
                <LabNotificationsHub
                  labRequests={labRequests}
                  labTechName={labTechName}
                  onOpenLabOrder={(reqId, isViewOnly) => {
                    const req = labRequests.find(l => String(l.id) === String(reqId) || String(l.requestId) === String(reqId))
                    if (req) {
                      if (isViewOnly) {
                        openResultModal(req, true)
                      } else {
                        handleInvestigateAndTest(req)
                      }
                    }
                  }}
                  onUnreadChange={(count) => setNotifUnreadCount(count)}
                  onRefresh={loadLabData}
                />
              </div>
            ) : (
              <>
                {/* Premium Welcome Banner (White + Subtle Hot-Pink Gradient + Hospital Visual) */}
                <AdminSpotlightCard
                  variant="white"
                  style={{
                    background:
                      'linear-gradient(112deg, #FFFFFF 0%, #FFFFFF 52%, #FFF0F7 80%, #FFE1EF 100%)',
                    border: '1.5px solid rgba(6, 27, 58, 0.10)',
                    boxShadow: '0 16px 40px -16px rgba(6, 27, 58, 0.12), 0 4px 12px -4px rgba(245, 0, 120, 0.06)'
                  }}
                  backdrop={
                    <>
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute left-0 top-6 bottom-6 w-1.5 rounded-r-full bg-gradient-to-b from-[#061B3A] via-[#F50078] to-[#FF4D9E] z-10"
                      />
                      <div className="hidden md:block absolute right-0 top-0 bottom-0 w-[44%] pointer-events-none overflow-hidden select-none z-0">
                        <img
                          src="/hospital_exterior.jpg"
                          alt="NAAFIC Hospital"
                          className="w-full h-full object-cover object-center opacity-90"
                          style={{
                            maskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.35) 20%, rgba(0,0,0,0.95) 58%)',
                            WebkitMaskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.35) 20%, rgba(0,0,0,0.95) 58%)'
                          }}
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-[#061B3A]/15 via-transparent to-[#F50078]/10"
                        />
                      </div>
                    </>
                  }
                  className="lab-animate-enter rounded-2xl sm:rounded-3xl p-5 sm:p-7 lg:p-8 text-[#061B3A]"
                >
                  <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 pl-2">
                    <div className="min-w-0 space-y-2.5 max-w-2xl">
                      <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-extrabold bg-[#061B3A] text-white shadow-sm ring-1 ring-[#F50078]/35">
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F50078] opacity-80" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#F50078]" />
                        </span>
                        <span>Central Pathology &amp; Diagnostics Unit</span>
                      </div>
                      <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black text-[#061B3A] tracking-tight leading-tight flex items-center gap-2 flex-wrap">
                        <span>
                          Welcome,{' '}
                          <span className="bg-gradient-to-r from-[#F50078] via-[#FF2A92] to-[#C80062] bg-clip-text text-transparent font-black">
                            {labTechName}!
                          </span>
                        </span>
                        <span className="text-[#F50078] text-xl sm:text-2xl select-none">✦</span>
                      </h2>
                      <p className="text-[#061B3A]/70 text-xs sm:text-sm leading-relaxed font-medium max-w-xl">
                        Directly connected to Doctor consultations. You have <strong className="text-[#F50078] font-extrabold">{pendingCount} pending lab orders</strong> requiring sample processing and result entries today.
                      </p>
                    </div>

                    {/* Magnetic Refresh Orders CTA */}
                    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                      <AdminMagneticButton
                        type="button"
                        strength={0.22}
                        maxOffset={6}
                        onClick={loadLabData}
                        className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#061B3A] via-[#A60054] to-[#F50078] hover:brightness-110 text-white font-extrabold text-xs shadow-[0_10px_24px_rgba(245,0,120,0.32)] border border-white/20 cursor-pointer"
                      >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        <span>Refresh Orders</span>
                      </AdminMagneticButton>
                    </div>
                  </div>
                </AdminSpotlightCard>

                {/* 1. Metric Cards (5 Clickable Alternating Deep Navy & Hot Pink Cards) */}
                <section className="lab-animate-enter lab-delay-1 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                  {/* 1. Total Lab Orders — Deep Navy */}
                  <div onClick={() => setActiveFilter('ALL')} className="cursor-pointer">
                    <AdminSpotlightCard
                      variant="navy"
                      style={{
                        background: 'linear-gradient(145deg, #061B3A 0%, #0D2D5E 58%, #041229 100%)',
                        border: activeFilter === 'ALL' ? '2px solid #F50078' : '1px solid rgba(255, 255, 255, 0.14)',
                        boxShadow: '0 16px 36px -12px rgba(6, 27, 58, 0.42)'
                      }}
                      backdrop={
                        <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none z-0">
                          <svg width="110" height="60" viewBox="0 0 110 60" fill="none">
                            <path d="M0 48 C 28 24, 56 54, 88 20 C 98 10, 105 14, 110 8 L 110 60 L 0 60 Z" fill="#F50078" />
                          </svg>
                        </div>
                      }
                      className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 group min-h-[144px]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="text-[10.5px] sm:text-xs font-extrabold text-white/80 uppercase tracking-[0.12em]">Total Orders</span>
                          <div className="w-9 h-9 rounded-full bg-white/15 text-white border border-white/25 flex items-center justify-center group-hover:scale-110 group-hover:bg-[#F50078] transition-all">
                            <FlaskConical className="w-4 h-4" />
                          </div>
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{labRequests.length}</div>
                      </div>
                      <div className="text-[10.5px] text-white/75 font-semibold mt-2.5 truncate">Total requested today</div>
                    </AdminSpotlightCard>
                  </div>

                  {/* 2. Pending Orders — Hot Pink */}
                  <div onClick={() => setActiveFilter('Pending')} className="cursor-pointer">
                    <AdminSpotlightCard
                      variant="pink"
                      style={{
                        background: 'linear-gradient(145deg, #F50078 0%, #DF006D 55%, #B40058 100%)',
                        border: activeFilter === 'Pending' ? '2px solid #FFFFFF' : '1px solid rgba(255, 255, 255, 0.24)',
                        boxShadow: '0 16px 36px -12px rgba(245, 0, 120, 0.45)'
                      }}
                      backdrop={
                        <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none z-0">
                          <svg width="110" height="60" viewBox="0 0 110 60" fill="none">
                            <path d="M0 48 C 30 18, 60 52, 92 20 C 102 10, 106 14, 110 8 L 110 60 L 0 60 Z" fill="white" />
                          </svg>
                        </div>
                      }
                      className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 group min-h-[144px]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="text-[10.5px] sm:text-xs font-extrabold text-white/95 uppercase tracking-[0.12em]">Pending Orders</span>
                          <div className="w-9 h-9 rounded-full bg-white/20 text-white border border-white/30 flex items-center justify-center group-hover:scale-110 group-hover:bg-[#061B3A] transition-all">
                            <Clock className="w-4 h-4 animate-pulse" />
                          </div>
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{pendingCount}</div>
                      </div>
                      <div className="text-[10.5px] text-white/85 font-semibold mt-2.5 truncate">Awaiting sample</div>
                    </AdminSpotlightCard>
                  </div>

                  {/* 3. In-Progress — Deep Navy */}
                  <div onClick={() => setActiveFilter('In Progress')} className="cursor-pointer">
                    <AdminSpotlightCard
                      variant="navy"
                      style={{
                        background: 'linear-gradient(145deg, #061B3A 0%, #0D2D5E 58%, #041229 100%)',
                        border: activeFilter === 'In Progress' ? '2px solid #F50078' : '1px solid rgba(255, 255, 255, 0.14)',
                        boxShadow: '0 16px 36px -12px rgba(6, 27, 58, 0.42)'
                      }}
                      backdrop={
                        <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none z-0">
                          <svg width="110" height="60" viewBox="0 0 110 60" fill="none">
                            <rect x="64" y="34" width="6" height="26" rx="3" fill="white" />
                            <rect x="76" y="22" width="6" height="38" rx="3" fill="white" />
                            <rect x="88" y="10" width="6" height="50" rx="3" fill="#F50078" />
                          </svg>
                        </div>
                      }
                      className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 group min-h-[144px]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="text-[10.5px] sm:text-xs font-extrabold text-white/80 uppercase tracking-[0.12em]">In-Progress</span>
                          <div className="w-9 h-9 rounded-full bg-white/15 text-white border border-white/25 flex items-center justify-center group-hover:scale-110 group-hover:bg-[#F50078] transition-all">
                            <Zap className="w-4 h-4" />
                          </div>
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{inProgressCount}</div>
                      </div>
                      <div className="text-[10.5px] text-white/75 font-semibold mt-2.5 truncate">Being analyzed</div>
                    </AdminSpotlightCard>
                  </div>

                  {/* 4. Completed — Hot Pink */}
                  <div onClick={() => setActiveFilter('Completed')} className="cursor-pointer">
                    <AdminSpotlightCard
                      variant="pink"
                      style={{
                        background: 'linear-gradient(145deg, #F50078 0%, #DF006D 55%, #B40058 100%)',
                        border: activeFilter === 'Completed' ? '2px solid #FFFFFF' : '1px solid rgba(255, 255, 255, 0.24)',
                        boxShadow: '0 16px 36px -12px rgba(245, 0, 120, 0.45)'
                      }}
                      backdrop={
                        <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none z-0">
                          <svg width="110" height="60" viewBox="0 0 110 60" fill="none">
                            <path d="M0 46 C 32 24, 62 54, 94 22 C 102 14, 106 16, 110 10 L 110 60 L 0 60 Z" fill="white" />
                          </svg>
                        </div>
                      }
                      className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 group min-h-[144px]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="text-[10.5px] sm:text-xs font-extrabold text-white/95 uppercase tracking-[0.12em]">Completed</span>
                          <div className="w-9 h-9 rounded-full bg-white/20 text-white border border-white/30 flex items-center justify-center group-hover:scale-110 group-hover:bg-[#061B3A] transition-all">
                            <CheckCircle2 className="w-4 h-4" />
                          </div>
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{completedCount}</div>
                      </div>
                      <div className="text-[10.5px] text-white/85 font-semibold mt-2.5 truncate">Dispatched to doctor</div>
                    </AdminSpotlightCard>
                  </div>

                  {/* 5. Urgent STAT — Deep Navy */}
                  <div onClick={() => setActiveFilter('Urgent')} className="col-span-2 sm:col-span-1 cursor-pointer">
                    <AdminSpotlightCard
                      variant="navy"
                      style={{
                        background: 'linear-gradient(145deg, #061B3A 0%, #0D2D5E 58%, #041229 100%)',
                        border: activeFilter === 'Urgent' ? '2px solid #F50078' : '1px solid rgba(255, 255, 255, 0.14)',
                        boxShadow: '0 16px 36px -12px rgba(6, 27, 58, 0.42)'
                      }}
                      backdrop={
                        <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none z-0">
                          <svg width="110" height="60" viewBox="0 0 110 60" fill="none">
                            <path d="M0 50 C 30 30, 60 52, 90 18 L 110 10 L 110 60 L 0 60 Z" fill="#F50078" />
                          </svg>
                        </div>
                      }
                      className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 group min-h-[144px]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="text-[10.5px] sm:text-xs font-extrabold text-white/80 uppercase tracking-[0.12em]">Urgent STAT</span>
                          <div className="w-9 h-9 rounded-full bg-[#F50078]/25 text-white border border-[#F50078]/50 flex items-center justify-center group-hover:scale-110 group-hover:bg-[#F50078] transition-all">
                            <AlertTriangle className="w-4 h-4" />
                          </div>
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{urgentCount}</div>
                      </div>
                      <div className="text-[10.5px] text-[#FF5CAA] font-extrabold mt-2.5 truncate">High Priority</div>
                    </AdminSpotlightCard>
                  </div>
                </section>

                {/* 2. Main Lab Test Orders Section */}
                <AdminSpotlightCard
                  variant="white"
                  className="lab-animate-enter lab-delay-2 bg-white rounded-2xl sm:rounded-3xl border border-[#061B3A]/10 p-4 sm:p-6 space-y-4 text-[#061B3A] w-full max-w-full box-border"
                >
                  {/* Mobile Search Input */}
                  <div className="md:hidden relative w-full mb-1">
                    <Search className="w-4 h-4 text-[#061B3A]/45 absolute left-3.5 top-2.5 pointer-events-none" />
                    <input
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      type="text"
                      placeholder="Search lab test by patient, ID, or doctor..."
                      className="w-full pl-9 pr-4 py-2 rounded-xl bg-[#F5F7FC] text-xs text-[#061B3A] placeholder-[#061B3A]/45 font-semibold"
                    />
                  </div>

                  <AdminTitleCard
                    title="Doctor Requested Lab Orders"
                    subtitle="Live diagnostic pathology queue & result verification workflow"
                    compact
                    badge={
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/25 shrink-0">
                        {filteredLabRequests.length} Total Listed
                      </span>
                    }
                    actions={
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {['ALL', 'Pending', 'In Progress', 'Completed', 'Urgent'].map(filter => (
                          <button
                            key={filter}
                            type="button"
                            onClick={() => {
                              setActiveFilter(filter)
                              setCurrentPage(1)
                            }}
                            className={`px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold transition-all cursor-pointer ${
                              activeFilter === filter
                                ? 'bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white shadow-sm shadow-[#F50078]/35'
                                : 'bg-[#F5F7FC] text-[#061B3A]/75 hover:bg-[#061B3A] hover:text-white border border-[#061B3A]/10'
                            }`}
                          >
                            {filter}
                          </button>
                        ))}
                      </div>
                    }
                  />

                  {/* Orders Table */}
                  <div className="w-full max-w-full overflow-hidden sm:overflow-x-auto rounded-2xl border border-[#061B3A]/10 lab-light-scroll">
                    <table className="w-full table-fixed sm:table-auto text-left text-xs">
                      <thead className="bg-[#061B3A] text-white font-extrabold uppercase tracking-wider text-[10px] sm:text-[11px]">
                        <tr>
                          <th className="py-3 sm:py-3.5 px-3 sm:px-4 whitespace-nowrap hidden lg:table-cell w-12">#</th>
                          <th className="py-3 sm:py-3.5 px-2.5 sm:px-4 whitespace-nowrap w-[23%] sm:w-auto">PATIENT ID</th>
                          <th className="py-3 sm:py-3.5 px-2 sm:px-4 whitespace-nowrap w-[32%] sm:w-auto">PATIENT NAME</th>
                          <th className="py-3 sm:py-3.5 px-3 sm:px-4 whitespace-nowrap hidden md:table-cell">ORDERING DOCTOR</th>
                          <th className="py-3 sm:py-3.5 px-3 sm:px-4 whitespace-nowrap hidden lg:table-cell">TESTS ORDERED</th>
                          <th className="py-3 sm:py-3.5 px-3 sm:px-4 whitespace-nowrap hidden sm:table-cell">DATE</th>
                          <th className="py-3 sm:py-3.5 px-3 sm:px-4 whitespace-nowrap hidden md:table-cell">URGENCY</th>
                          <th className="py-3 sm:py-3.5 px-1.5 sm:px-4 whitespace-nowrap w-[24%] sm:w-auto">STATUS</th>
                          <th className="py-3 sm:py-3.5 px-1.5 sm:px-4 text-center whitespace-nowrap w-[21%] sm:w-auto">ACTION</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#061B3A]/10 font-medium">
                        {paginatedLabRequests.map((lab, idx) => (
                          <tr key={lab.id} className="hover:bg-[#FFF0F7]/55 transition-colors">
                            <td className="py-3 px-3 sm:px-4 text-[#061B3A]/45 font-mono font-bold hidden lg:table-cell">{(currentPage - 1) * pageSize + idx + 1}</td>
                            <td className="py-3 px-2.5 sm:px-4 font-mono text-[#F50078] font-extrabold text-[11px] sm:text-xs truncate">
                              <span className="px-2 py-0.5 rounded-lg bg-[#FFF0F7] border border-[#F50078]/25">
                                {lab.patient_id || lab.patientId}
                              </span>
                            </td>
                            <td className="py-3 px-2 sm:px-4 font-extrabold text-[#061B3A] text-[11px] sm:text-xs">
                              <span className="block truncate sm:overflow-visible sm:whitespace-normal" title={lab.patient_name || lab.patientName}>
                                {lab.patient_name || lab.patientName}
                              </span>
                              <div className="lg:hidden mt-0.5 flex flex-wrap gap-1">
                                {isCbcTest(lab.test_names || lab.testNames || '') ? (
                                  <span className="inline-flex items-center gap-0.5 text-[9px] font-extrabold text-[#F50078] bg-[#FFF0F7] px-1.5 py-0.5 rounded border border-[#F50078]/25">
                                    🩸 CBC (15 params)
                                  </span>
                                ) : (
                                  <span className="text-[9px] text-[#061B3A]/55 font-medium truncate max-w-[130px]">
                                    {lab.test_names || lab.testNames || 'Routine Lab'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3 sm:px-4 text-[#061B3A] hidden md:table-cell">
                              <div className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-[#F50078] shrink-0" />
                                <span className="truncate font-semibold">{lab.doctor_name || lab.doctorName || 'Attending Doctor'}</span>
                              </div>
                            </td>
                            <td className="py-3 px-3 sm:px-4 hidden lg:table-cell">
                              {(() => {
                                const rawTests = lab.test_names || lab.testNames || ''
                                const isCbc = isCbcTest(rawTests)
                                const tests = getDeduplicatedTests(rawTests, lab.test_prices_json)
                                return (
                                  <div className="flex flex-col gap-1 max-w-[280px]">
                                    <div className="flex flex-wrap items-center gap-1">
                                      {isCbc && (
                                        <button
                                          type="button"
                                          onClick={() => openResultModal(lab, true)}
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FFF0F7] hover:bg-[#FFE0EE] text-[#F50078] border border-[#F50078]/30 font-extrabold text-[11px] transition-colors cursor-pointer text-left"
                                          title="Click to view Complete Blood Count (CBC) with all 15 parameters"
                                        >
                                          <span>🩸</span>
                                          <span>CBC (Full Blood Count)</span>
                                          <span className="bg-[#061B3A] text-white text-[8.5px] px-1.5 py-0.5 rounded-full font-black ml-0.5">
                                            15 Tests
                                          </span>
                                        </button>
                                      )}
                                      {tests.filter(t => !t.toLowerCase().includes('cbc') && !t.toLowerCase().includes('full blood count')).slice(0, isCbc ? 1 : 2).map((t, i) => (
                                        <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F5F7FC] text-[#061B3A] border border-[#061B3A]/15 text-[10.5px] font-bold truncate max-w-[130px]" title={t}>
                                          <span>🔬</span>
                                          <span className="truncate">{t}</span>
                                        </span>
                                      ))}
                                    </div>
                                    {isCbc && (
                                      <div className="text-[9px] text-[#061B3A]/60 font-semibold leading-tight truncate" title="Includes all 15 parameters: Hb, RBC, HCT, MCV, MCH, MCHC, WBC, Diff (Neutrophils, Lymphocytes, Monocytes, Eosinophils, Basophils), PLT, ESR, Blood Group">
                                        All 15 tests: Hb, RBC, HCT, MCV, WBC, Diff, PLT, ESR...
                                      </div>
                                    )}
                                  </div>
                                )
                              })()}
                            </td>
                            <td className="py-3 px-3 sm:px-4 font-mono text-[#061B3A]/65 font-semibold hidden sm:table-cell">{lab.requested_date || lab.requestedDate || 'Aug 24, 2026'}</td>
                            <td className="py-3 px-3 sm:px-4 hidden md:table-cell">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                  (lab.urgency || '').toUpperCase() === 'STAT' || (lab.urgency || '').toUpperCase() === 'URGENT'
                                    ? 'bg-[#F50078] text-white border-[#F50078]'
                                    : 'bg-[#F5F7FC] text-[#061B3A] border-[#061B3A]/15'
                                }`}
                              >
                                {lab.urgency || 'Normal'}
                              </span>
                            </td>
                            <td className="py-3 px-1.5 sm:px-4">
                              {(() => {
                                const isCompletedOrder = isLabOrderCompleted(lab)
                                const isPaid = (lab.payment_status || '').toUpperCase() === 'PAID'
                                const isReady = lab.status === 'Ready for Processing' || lab.status === 'Ready for Laboratory' || lab.status === 'Awaiting Sample'

                                if (isCompletedOrder) {
                                  const stLower = String(lab.status || '').trim().toLowerCase()
                                  const labelText = stLower === 'prescribed' || stLower === 'archived' || stLower === 'returned'
                                    ? 'Completed & Returned'
                                    : 'Completed'
                                  const lockInfo = getLabResultLockInfo(lab)
                                  return (
                                    <div className="flex flex-col items-start gap-1">
                                      <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-800 border border-emerald-300">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                        <span>✓ {labelText}</span>
                                      </span>
                                      {lockInfo.isLocked ? (
                                        <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[9.5px] font-black">
                                          🔒 Locked (3h+ Expired)
                                        </span>
                                      ) : (
                                        <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[9.5px] font-mono font-bold">
                                          ⏱ {lockInfo.remainingFormatted}
                                        </span>
                                      )}
                                    </div>
                                  )
                                }
                                if (lab.status === 'In Progress') {
                                  return (
                                    <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold inline-flex items-center gap-1.5 bg-[#F50078] text-white border border-[#F50078]">
                                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping shrink-0" />
                                      <span className="sm:hidden">Progress</span>
                                      <span className="hidden sm:inline">In Progress</span>
                                    </span>
                                  )
                                }
                                if (isPaid || isReady) {
                                  return (
                                    <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold inline-flex items-center gap-1.5 bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/35">
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#F50078] animate-pulse shrink-0" />
                                      <span className="sm:hidden">Ready</span>
                                      <span className="hidden sm:inline">Ready for Testing</span>
                                    </span>
                                  )
                                }
                                return (
                                  <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold inline-flex items-center gap-1.5 bg-[#F5F7FC] text-[#061B3A] border border-[#061B3A]/20">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#F50078] animate-pulse shrink-0" />
                                    <span>{lab.status || 'Pending'}</span>
                                  </span>
                                )
                              })()}
                            </td>
                            <td className="py-3 px-1.5 sm:px-4 text-center">
                              <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-2">
                                {!isLabOrderCompleted(lab) && lab.status !== 'In Progress' && (
                                  ((lab.payment_status || '').toUpperCase() === 'PAID') ? (
                                    <button
                                      type="button"
                                      onClick={() => handleInvestigateAndTest(lab)}
                                      className="px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#F50078] to-[#FF2A92] hover:brightness-110 text-white font-extrabold text-[10.5px] sm:text-xs shadow-sm shadow-[#F50078]/30 transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95 w-full sm:w-auto"
                                      title="Investigate sample, perform lab test, and enter diagnostic results"
                                    >
                                      <span>🔬</span>
                                      <span className="sm:hidden">Test</span>
                                      <span className="hidden sm:inline">Investigate &amp; Test</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => alert(`⚠️ Payment Approval Required:\n\nThe fee for "${lab.test_names || lab.testNames}" ordered by ${lab.doctor_name || lab.doctorName || 'the doctor'} for patient ${lab.patient_name || lab.patientName} has not yet been approved by Reception.\n\nLaboratory investigation cannot begin until Reception approves payment.`)}
                                      title="Payment must be approved by Reception before testing can begin."
                                      className="px-2 sm:px-3 py-1.5 rounded-xl bg-[#FFF0F7] hover:bg-[#F50078] text-[#F50078] hover:text-white font-extrabold text-[10px] sm:text-xs border border-[#F50078]/35 transition-all flex items-center justify-center gap-1 cursor-pointer w-full sm:w-auto"
                                    >
                                      <span>🔒</span>
                                      <span className="sm:hidden">Unpaid</span>
                                      <span className="hidden sm:inline">Awaiting Payment</span>
                                    </button>
                                  )
                                )}

                                {lab.status === 'In Progress' && (
                                  <button
                                    type="button"
                                    onClick={() => openResultModal(lab, false)}
                                    className="px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-[#061B3A] hover:bg-[#F50078] text-white font-extrabold text-[10.5px] sm:text-xs shadow-sm transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95 w-full sm:w-auto"
                                    title="Enter test findings and complete investigation"
                                  >
                                    <span>📝</span>
                                    <span className="sm:hidden">Results</span>
                                    <span className="hidden sm:inline">Enter Results</span>
                                  </button>
                                )}

                                {isLabOrderCompleted(lab) && (
                                  <button
                                    type="button"
                                    onClick={() => openResultModal(lab, true)}
                                    className="px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-[#061B3A] text-emerald-800 hover:text-white border border-emerald-300 hover:border-[#061B3A] font-extrabold text-[10.5px] sm:text-xs transition-all flex items-center justify-center gap-1 cursor-pointer w-full sm:w-auto"
                                    title="Completed & returned to Doctor — click to view/print final report"
                                  >
                                    <Eye className="w-3.5 h-3.5 shrink-0" />
                                    <span className="sm:hidden">View</span>
                                    <span className="hidden sm:inline">View Report</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                        {filteredLabRequests.length === 0 && (
                          <tr>
                            <td colSpan={9} className="text-center py-8 text-[#061B3A]/45 text-xs font-medium">
                              No lab requests match current search or filter.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination Controls */}
                  {totalPages > 1 && (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 sm:gap-3 pt-2 text-xs border-t border-[#061B3A]/10">
                      <div className="text-[#061B3A]/65 font-medium text-center sm:text-left text-[11px] sm:text-xs">
                        Showing page <span className="font-extrabold text-[#061B3A]">{currentPage}</span> of <span className="font-extrabold text-[#061B3A]">{totalPages}</span> (<span className="font-black text-[#F50078]">{filteredLabRequests.length}</span> Total)
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                          disabled={currentPage === 1}
                          className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#FFF0F7] disabled:opacity-40 disabled:cursor-not-allowed text-[#061B3A] font-extrabold transition-colors border border-[#061B3A]/15 cursor-pointer"
                        >
                          Previous
                        </button>
                        <button
                          type="button"
                          onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                          disabled={currentPage === totalPages}
                          className="px-3.5 py-1.5 rounded-xl bg-[#061B3A] hover:bg-[#F50078] disabled:opacity-40 disabled:cursor-not-allowed text-white font-extrabold transition-colors cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </AdminSpotlightCard>
              </>
            )}
          </main>
        </div>

        {/* RESULT ENTRY & VIEW MODAL */}
        {selectedLab && (
          <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-hidden">
            <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-3xl w-[94vw] max-w-[1580px] h-[92vh] max-h-[96vh] flex flex-col shadow-2xl relative text-slate-900 overflow-hidden">
              {/* Modal Title Bar (Sticky Top) */}
              <div className="flex items-center justify-between border-b border-slate-200 px-4 sm:px-6 py-3 bg-white shrink-0 gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-purple-100 text-[#7B1FA2] flex items-center justify-center font-black text-base sm:text-lg shadow-2xs shrink-0">
                    🔬
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
                        {isViewingResults ? 'Diagnostic Investigation Report' : 'Laboratory Information System (LIS) — Result Entry'}
                      </h3>
                      <span className={`px-2 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider shrink-0 ${selectedLab.status === 'Completed' ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-purple-100 text-purple-800 border border-purple-300'
                        }`}>
                        {selectedLab.status}
                      </span>
                    </div>
                    <p className="text-[10.5px] sm:text-[11px] text-slate-500 font-medium truncate">Lab Order Reference: <span className="font-mono font-bold text-slate-700">#LAB-{selectedLab.id}</span> • {selectedLab.requested_date || 'Today'}</p>
                  </div>
                </div>
                <button
                  onClick={closeResultModal}
                  className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 font-bold flex items-center justify-center text-sm transition-colors cursor-pointer shrink-0"
                >
                  ✕
                </button>
              </div>

              {/* Scrollable Modal Content */}
              <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-4 custom-scrollbar">

              {/* UPPER PART FOR ENTRY MODE ONLY */}
              {!isViewingResults && (
                <div className="space-y-3">
                  {/* Patient & Ordering Doctor Card */}
                  <div className="p-3 sm:p-3.5 rounded-xl sm:rounded-2xl bg-gradient-to-r from-slate-50 to-slate-100/60 border border-slate-200 text-xs shadow-2xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-purple-100 text-purple-700 font-extrabold flex items-center justify-center text-xs sm:text-sm shadow-2xs shrink-0">
                          👤
                        </div>
                        <div className="min-w-0">
                          <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">Patient Details</div>
                          <div className="font-extrabold text-slate-900 text-xs sm:text-sm leading-tight flex items-center gap-1.5 flex-wrap">
                            <span className="truncate">{selectedLab.patient_name || selectedLab.patientName}</span>
                            <span className="text-[10px] sm:text-[11px] font-mono font-bold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200 shrink-0">
                              #{selectedLab.patient_id || selectedLab.patientId}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div>
                        {selectedLab.payment_status === 'PAID' || selectedLab.payment_status === 'Paid' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 font-black text-[10px] sm:text-[11px] tracking-wide uppercase shadow-2xs">
                            <span>✓</span> Payment Approved
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-900 font-black text-[10px] sm:text-[11px] tracking-wide uppercase shadow-2xs animate-pulse">
                            <span>⏳</span> Awaiting Payment Approval
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 text-[10.5px] sm:text-[11px]">
                      <div>
                        <span className="text-slate-400 font-bold block text-[9.5px] sm:text-[10px] uppercase">Ordering Doctor</span>
                        <span className="text-slate-900 font-extrabold flex items-center gap-1 truncate">
                          <span>👨‍⚕️</span>
                          <span className="truncate">{selectedLab.doctor_name || selectedLab.doctorName || 'Attending Doctor'}</span>
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 font-bold block text-[9.5px] sm:text-[10px] uppercase">Priority</span>
                        <span className="font-extrabold">
                          {(selectedLab.urgency || '').toUpperCase() === 'STAT' || (selectedLab.urgency || '').toUpperCase() === 'URGENT' ? (
                            <span className="text-rose-600 font-black flex items-center gap-1">⚡ {selectedLab.urgency}</span>
                          ) : (
                            <span className="text-slate-700">{selectedLab.urgency || 'Routine'}</span>
                          )}
                        </span>
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <span className="text-slate-400 font-bold block text-[9.5px] sm:text-[10px] uppercase">Order ID</span>
                        <span className="font-mono font-bold text-slate-700">#LAB-{selectedLab.id}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TOP 3-HOUR RESULT LOCK TIMER BANNER */}
              {(() => {
                const lockInfo = getLabResultLockInfo(selectedLab)
                if (lockInfo.isCompleted && lockInfo.isLocked) {
                  return (
                    <div className="mb-3 p-3 sm:p-3.5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs">
                      <div className="flex items-center gap-2 font-extrabold">
                        <span className="text-base">🔒</span>
                        <span>Result Permanently Locked — 3-Hour Edit Window Expired (Natiijada waxba lagama beddeli karo 3 saacadood kadib)</span>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white font-mono font-black text-[10.5px]">
                        00h 00m 00s • LOCKED
                      </span>
                    </div>
                  )
                }
                if (lockInfo.isCompleted) {
                  return (
                    <div className="mb-3 p-3 sm:p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs">
                      <div className="flex items-center gap-2 font-extrabold">
                        <span className="text-base">⏱️</span>
                        <span>3-Hour Edit Window Active (Wax ka beddelka natiijadu wuu xirmi doonaa marka waqtigu dhammaado)</span>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-[#061B3A] text-white font-mono font-black text-[11px] tracking-wide">
                        ⏱ {lockInfo.remainingFormatted} remaining
                      </span>
                    </div>
                  )
                }
                return (
                  <div className="mb-3 px-3.5 py-2.5 rounded-2xl bg-indigo-50/80 border border-indigo-200 text-indigo-900 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                    <span>⏱️ 3-Hour Lock Policy: Once completed, results can only be edited within 3 hours before permanent lock.</span>
                    <span className="font-mono font-black text-[#F50078]">3h 00m Window</span>
                  </div>
                )
              })()}

              {/* FULL VIEW MODE: PATIENT INFO + DOCTOR REQUEST + LAB RESPONSE + COMPLETE WORKFLOW HISTORY */}
              {isViewingResults ? (() => {
                const testList = getDeduplicatedTests(selectedLab.test_names || selectedLab.testNames, selectedLab.test_prices_json)
                const indResults = parseIndividualResults(selectedLab.results_summary, testList)
                const pName = selectedLab.patient_name || selectedLab.patientName || matchedPatient?.full_name || 'Patient'
                const pId = selectedLab.patient_id || selectedLab.patientId || matchedPatient?.patient_id || 'P-0001'
                const gender = matchedPatient?.gender || 'Male'
                const age = matchedPatient?.age ? `${matchedPatient.age} yrs` : '32 yrs'
                const docName = selectedLab.doctor_name || selectedLab.doctorName || matchedQueue?.doctor_name || 'Attending Doctor'
                const department = matchedQueue?.department || 'Cardiology'
                const orderId = `#LAB-${selectedLab.id}`
                const orderDate = selectedLab.requested_date || (selectedLab.created_at ? new Date(selectedLab.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Today')
                const priority = selectedLab.urgency || 'Normal'
                const currentStatus = selectedLab.status || 'Completed'
                const isPaid = selectedLab.payment_status === 'PAID' || selectedLab.payment_status === 'Paid'
                const chiefComplaint = matchedNote?.chief_complaint || matchedQueue?.chief_complaint || 'Clinical diagnostic evaluation'
                const doctorNotes = matchedNote?.clinical_notes || matchedNote?.diagnosis || selectedLab.notes || 'Diagnostic laboratory investigation requested for clinical diagnostic evaluation.'
                const docIndications = selectedLab.notes || 'Routine analytical investigation. Report any critical parameters promptly.'
                const requestedDateTime = selectedLab.created_at
                  ? `${new Date(selectedLab.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} • ${new Date(selectedLab.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : `${orderDate} • 10:30 AM`
                const labTech = selectedLab.performed_by || labTechName || 'Liban Ali'
                const completedDateTime = selectedLab.calculated_at || selectedLab.paid_at || selectedLab.created_at
                  ? `${new Date(selectedLab.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} • ${new Date(selectedLab.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : `${orderDate} • 11:15 AM`
                const attachedUrls = parseAttachments(selectedLab.attachment_url)

                return (
                  <div className="space-y-3 sm:space-y-4 text-xs">
                    {/* 1. PATIENT INFORMATION */}
                    <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-gradient-to-r from-slate-50 to-slate-100/70 border border-slate-200 shadow-2xs space-y-2.5 sm:space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-purple-100 text-purple-700 font-extrabold flex items-center justify-center text-xs sm:text-sm shadow-2xs shrink-0">
                            👤
                          </div>
                          <div className="min-w-0">
                            <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">1. Patient Information</div>
                            <div className="font-extrabold text-slate-900 text-xs sm:text-sm leading-tight flex items-center gap-1.5 flex-wrap">
                              <span className="truncate">{pName}</span>
                              <span className="text-[10px] sm:text-[11px] font-mono font-bold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200 shrink-0">
                                #{pId}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                          {isPaid ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 font-black text-[10px] tracking-wide uppercase shadow-2xs">
                              <span>✓</span> Paid
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 font-black text-[10px] tracking-wide uppercase shadow-2xs animate-pulse">
                              <span>⏳</span> Awaiting Payment
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white font-black text-[10px] tracking-wide uppercase shadow-2xs">
                            <span>✓</span> {currentStatus}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 text-[10.5px] sm:text-[11px] pt-0.5">
                        <div>
                          <span className="text-slate-400 font-bold block text-[9.5px] sm:text-[10px] uppercase">Patient Name</span>
                          <span className="font-bold text-slate-900 truncate block">{pName}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-bold block text-[9.5px] sm:text-[10px] uppercase">Patient ID</span>
                          <span className="font-mono font-bold text-purple-800">#{pId}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-bold block text-[9.5px] sm:text-[10px] uppercase">Gender</span>
                          <span className="font-bold text-slate-800">{gender}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-bold block text-[9.5px] sm:text-[10px] uppercase">Age</span>
                          <span className="font-bold text-slate-800">{age}</span>
                        </div>

                        <div>
                          <span className="text-slate-400 font-bold block text-[9.5px] sm:text-[10px] uppercase">Doctor</span>
                          <span className="font-bold text-slate-900 truncate block flex items-center gap-1">
                            <span>👨‍⚕️</span>
                            <span className="truncate">{docName}</span>
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-bold block text-[9.5px] sm:text-[10px] uppercase">Department</span>
                          <span className="font-bold text-slate-800 truncate block">{department}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-bold block text-[9.5px] sm:text-[10px] uppercase">Order ID</span>
                          <span className="font-mono font-bold text-slate-700">{orderId}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-bold block text-[9.5px] sm:text-[10px] uppercase">Date</span>
                          <span className="font-bold text-slate-700 truncate block">{orderDate}</span>
                        </div>

                        <div>
                          <span className="text-slate-400 font-bold block text-[9.5px] sm:text-[10px] uppercase">Priority</span>
                          <span className="font-extrabold">
                            {(priority || '').toUpperCase() === 'STAT' || (priority || '').toUpperCase() === 'URGENT' ? (
                              <span className="text-rose-600 font-black flex items-center gap-1">⚡ {priority}</span>
                            ) : (
                              <span className="text-slate-700">{priority || 'Routine'}</span>
                            )}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-bold block text-[9.5px] sm:text-[10px] uppercase">Current Status</span>
                          <span className="font-extrabold text-emerald-700 flex items-center gap-1">
                            <span>●</span>
                            <span>{currentStatus}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 2. DOCTOR REQUEST (READ ONLY) */}
                    <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-gradient-to-br from-indigo-50/50 via-white to-purple-50/40 border border-indigo-200 shadow-2xs space-y-2.5 sm:space-y-3">
                      <div className="flex items-center justify-between border-b border-indigo-100 pb-2">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-lg bg-indigo-700 text-white flex items-center justify-center text-xs font-black shadow-2xs shrink-0">
                            📋
                          </span>
                          <h4 className="font-extrabold text-slate-900 text-[11px] sm:text-xs uppercase tracking-wider">
                            2. Doctor Request (Original Submission)
                          </h4>
                        </div>
                        <span className="text-[9.5px] sm:text-[10px] font-extrabold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 shrink-0">
                          READ ONLY
                        </span>
                      </div>

                      <div className="space-y-2">
                        {/* Chief Complaint / Symptoms */}
                        <div className="p-2.5 rounded-xl bg-white border border-indigo-100 shadow-2xs">
                          <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                            Chief Complaint / Symptoms
                          </div>
                          <div className="text-xs font-semibold text-slate-900">
                            {chiefComplaint}
                          </div>
                        </div>

                        {/* Doctor Clinical Notes */}
                        <div className="p-2.5 rounded-xl bg-white border border-indigo-100 shadow-2xs">
                          <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                            Doctor Clinical Notes
                          </div>
                          <div className="text-xs font-medium text-slate-800 whitespace-pre-wrap leading-relaxed">
                            {doctorNotes}
                          </div>
                        </div>

                        {/* Requested Laboratory Tests */}
                        <div className="p-2.5 rounded-xl bg-white border border-indigo-100 shadow-2xs space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Requested Laboratory Tests ({testList.length})
                            </span>
                            <span className="text-[9.5px] sm:text-[10px] font-bold text-indigo-700">
                              Diagnostic Battery
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {testList.length > 0 ? (
                              testList.map((tName, idx) => (
                                <span
                                  key={`${tName}-${idx}`}
                                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl bg-indigo-50/80 border border-indigo-200 text-indigo-950 font-black text-[11px] sm:text-xs shadow-2xs"
                                >
                                  <span className="text-indigo-600">🔬</span>
                                  <span>{tName}</span>
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-slate-500 italic">No specific tests listed</span>
                            )}
                          </div>

                          {/* When CBC is ordered, show all 15 parameters included */}
                          {isCbcTest(selectedLab.test_names || selectedLab.testNames || '') && (
                            <div className="mt-2.5 p-2.5 rounded-xl bg-purple-50/70 border border-purple-200 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[10.5px] font-extrabold text-purple-900 uppercase tracking-wider flex items-center gap-1.5">
                                  <span>🩸</span> Complete Blood Count (CBC) — All 15 Sub-Tests Included
                                </span>
                                <span className="text-[9px] font-extrabold bg-[#7B1FA2] text-white px-2 py-0.5 rounded-full">
                                  Full Panel (15)
                                </span>
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-1.5 text-[10px]">
                                {LAB_PANELS.CBC.items.map(item => (
                                  <div key={item.key} className="bg-white px-2 py-1.5 rounded-lg border border-purple-100 shadow-2xs">
                                    <div className="font-bold text-slate-800 truncate leading-tight">{item.label}</div>
                                    <div className="text-[8.5px] text-slate-400 font-mono mt-0.5">{item.referenceRange} {item.unit}</div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Doctor Indications / Instructions & Requested Date/Time */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="p-2.5 rounded-xl bg-white border border-indigo-100 shadow-2xs">
                            <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                              Doctor Indications / Instructions
                            </div>
                            <div className="text-xs font-medium text-slate-800">
                              {docIndications}
                            </div>
                          </div>
                          <div className="p-2.5 rounded-xl bg-white border border-indigo-100 shadow-2xs">
                            <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                              Requested Date & Time
                            </div>
                            <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                              <span>📅</span>
                              <span>{requestedDateTime}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 3. LABORATORY RESPONSE (READ ONLY) */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-purple-50/40 via-white to-purple-50/20 border border-purple-200 shadow-xs space-y-4">
                      <div className="flex items-center justify-between border-b border-purple-100 pb-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-xl bg-[#7B1FA2] text-white flex items-center justify-center text-sm font-black shadow-2xs shrink-0">
                            🔬
                          </span>
                          <div>
                            <h4 className="font-extrabold text-slate-900 text-xs sm:text-sm uppercase tracking-wider">
                              3. Laboratory Findings & Diagnostic Results
                            </h4>
                            <p className="text-[10.5px] text-slate-500 font-medium">Categorized Medical Analysis</p>
                          </div>
                        </div>
                        <span className="text-[10px] font-black text-purple-800 bg-purple-100 px-2.5 py-1 rounded-full border border-purple-300 shrink-0">
                          READ ONLY
                        </span>
                      </div>

                      {/* Render the resolved category cards */}
                      {(() => {
                        const viewGroups = resolveRequestedCategories(
                          selectedLab.test_names || selectedLab.testNames || '',
                          selectedLab.test_prices_json,
                          selectedLab.results_summary
                        )

                        if (viewGroups.length === 0) {
                          return (
                            <div className="p-4 rounded-xl bg-white border border-slate-200 text-slate-600 text-xs">
                              {selectedLab.results_summary || 'Diagnostic investigation completed.'}
                            </div>
                          )
                        }

                        return (
                          <div className="space-y-4">
                            {viewGroups.map(grp => {
                              return (
                                <div key={grp.id} className="rounded-2xl bg-white border border-slate-200/90 shadow-2xs overflow-hidden">
                                  <div className="p-3 sm:p-3.5 bg-gradient-to-r from-slate-50 to-purple-50/30 border-b border-slate-100 flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                      <span className="text-base">{grp.icon}</span>
                                      <span className="font-extrabold text-slate-900 text-xs sm:text-sm">{grp.title}</span>
                                    </div>
                                    <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                                      {grp.tests.filter(t => t.value).length} / {grp.tests.length} recorded
                                    </span>
                                  </div>
                                  <div className="p-3 sm:p-4 bg-slate-50/30">
                                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3">
                                      {grp.tests.map(test => {
                                        const flag = test.flag || (test.value ? autoFlag(test.value, test.referenceRange, test.criticalLow, test.criticalHigh) : '')
                                        return (
                                          <div key={test.key} className="p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs space-y-1.5">
                                            <div className="flex items-start justify-between gap-1.5">
                                              <span className="font-bold text-slate-800 text-xs truncate" title={test.label}>{test.label}</span>
                                              {test.referenceRange && (
                                                <span className="text-[9px] font-mono text-slate-400 bg-slate-100 px-1 py-0.5 rounded">
                                                  Ref: {test.referenceRange} {test.unit || ''}
                                                </span>
                                              )}
                                            </div>
                                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                                              <span className="font-mono font-bold text-slate-900 text-xs">
                                                {test.value || '—'} {test.unit && test.value ? <span className="text-[10px] text-slate-500 font-normal">{test.unit}</span> : null}
                                              </span>
                                              <div>
                                                {renderLISFlagBadge(flag) || <span className="text-[9px] text-slate-300 font-mono">—</span>}
                                              </div>
                                            </div>
                                          </div>
                                        )
                                      })}
                                    </div>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        )
                      })()}

                      {/* Laboratory Findings Summary */}
                      {selectedLab.results_summary && (
                        <div className="p-3 rounded-xl bg-white border border-purple-100 shadow-2xs">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                            Pathology Notes & Findings Summary
                          </div>
                          <div className="text-xs font-semibold text-slate-800 whitespace-pre-wrap leading-relaxed">
                            {selectedLab.results_summary}
                          </div>
                        </div>
                      )}

                      {/* Clinical Notes & Technician Name & Completed Date */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div className="p-2.5 rounded-xl bg-white border border-purple-100 shadow-2xs">
                          <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                            Technician Name
                          </div>
                          <div className="text-xs font-bold text-slate-900 flex items-center gap-1 truncate">
                            <span>🥼</span>
                            <span className="truncate">{labTech}</span>
                          </div>
                        </div>

                        <div className="p-2.5 rounded-xl bg-white border border-purple-100 shadow-2xs">
                          <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                            Completed Date & Time
                          </div>
                          <div className="text-xs font-bold text-slate-900 flex items-center gap-1 truncate">
                            <span>⏱</span>
                            <span className="truncate">{completedDateTime}</span>
                          </div>
                        </div>

                        <div className="p-2.5 rounded-xl bg-white border border-purple-100 shadow-2xs">
                          <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                            Clinical Notes
                          </div>
                          <div className="text-xs font-medium text-slate-800 truncate" title={selectedLab.notes || 'Validated by laboratory'}>
                            {selectedLab.notes || 'Analytical findings validated and dispatched to consulting physician.'}
                          </div>
                        </div>
                      </div>

                      {/* Attached Images / Documents / Camera Images */}
                      {attachedUrls.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Attached Images & Scans ({attachedUrls.length})
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {attachedUrls.map((url, i) => (
                              <img
                                key={i}
                                src={url}
                                alt={`Lab Report Attachment ${i + 1}`}
                                onClick={() => setZoomedImage(url || null)}
                                className="h-16 w-16 sm:h-20 sm:w-20 rounded-xl border border-slate-300 object-cover cursor-pointer hover:opacity-90 transition-opacity shadow-2xs hover:scale-105"
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 4. COMPLETE HISTORY WORKFLOW TIMELINE */}
                    <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5 sm:space-y-3">
                      <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                        <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-lg bg-slate-900 text-white flex items-center justify-center text-xs font-bold shadow-2xs shrink-0">
                          ⏳
                        </span>
                        <h4 className="font-extrabold text-slate-900 text-[11px] sm:text-xs uppercase tracking-wider">
                          4. Complete Workflow History
                        </h4>
                      </div>

                      <div className="relative pl-6 space-y-3 sm:space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                        {/* Step 1: Doctor Created Request */}
                        <div className="relative">
                          <div className="absolute -left-6 top-0.5 w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px] font-bold shadow-xs">
                            ✓
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 text-xs">Doctor Created Request</div>
                            <div className="text-[10.5px] sm:text-[11px] text-slate-500">
                              Ordered by <strong className="text-slate-700">{docName}</strong> ({department}) • {requestedDateTime}
                            </div>
                          </div>
                        </div>

                        {/* Step 2: Reception Approved Payment */}
                        <div className="relative">
                          <div className={`absolute -left-6 top-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shadow-xs ${isPaid ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'
                            }`}>
                            {isPaid ? '✓' : '⏳'}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5 flex-wrap">
                              <span>Reception Approved Payment</span>
                              <span className={`px-1.5 py-0.2 rounded text-[9.5px] font-extrabold uppercase ${isPaid ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'
                                }`}>
                                {isPaid ? 'Paid & Verified' : 'Awaiting Payment Approval'}
                              </span>
                            </div>
                            <div className="text-[10.5px] sm:text-[11px] text-slate-500">
                              Diagnostic Billing Total: ${selectedLab.total_fee || 30}.00 • Account verified
                            </div>
                          </div>
                        </div>

                        {/* Step 3: Laboratory Started */}
                        <div className="relative">
                          <div className="absolute -left-6 top-0.5 w-5 h-5 rounded-full bg-purple-600 text-white flex items-center justify-center text-[10px] font-bold shadow-xs">
                            ✓
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 text-xs">Laboratory Started</div>
                            <div className="text-[10.5px] sm:text-[11px] text-slate-500">
                              Biological specimen logged, analytical reagents calibrated & testing initiated
                            </div>
                          </div>
                        </div>

                        {/* Step 4: Laboratory Completed */}
                        <div className="relative">
                          <div className="absolute -left-6 top-0.5 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-bold shadow-xs">
                            ✓
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                              <span>Laboratory Completed</span>
                              <span className="px-1.5 py-0.2 rounded text-[9.5px] font-extrabold bg-emerald-100 text-emerald-800 uppercase">
                                Completed
                              </span>
                            </div>
                            <div className="text-[10.5px] sm:text-[11px] text-slate-500">
                              Validated by <strong className="text-slate-700">{labTech}</strong> • {completedDateTime}
                            </div>
                          </div>
                        </div>

                        {/* Step 5: Sent Back to Doctor */}
                        <div className="relative">
                          <div className="absolute -left-6 top-0.5 w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px] font-bold shadow-xs">
                            ✓
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                              <span>Sent Back to Doctor</span>
                              <span className="px-1.5 py-0.2 rounded text-[9.5px] font-extrabold bg-indigo-100 text-indigo-800 uppercase">
                                Dispatched & Live
                              </span>
                            </div>
                            <div className="text-[10.5px] sm:text-[11px] text-slate-500">
                              Results transmitted to Doctor Consultation workbench for treatment & prescription
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 5. VIEW MODE ONLY FOOTER */}
                    <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-200">
                      <span className="text-[10.5px] sm:text-[11px] text-slate-500 font-medium text-center sm:text-left">
                        Medical Record Reference: <strong className="text-slate-800">{orderId}</strong>
                      </span>
                      <div className="flex flex-wrap items-center gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            const groups = resolveRequestedCategories(
                              selectedLab.test_names || selectedLab.testNames || '',
                              selectedLab.test_prices_json,
                              selectedLab.results_summary
                            )
                            const tablesHtml = groups.length > 0
                              ? groups.map(grp => `
                                  <div class="print-card">
                                    <div class="print-card-title">${grp.title}</div>
                                    <table class="print-table">
                                      <thead><tr><th>Parameter / Test</th><th>Result</th><th>Reference Range</th><th>Status</th></tr></thead>
                                      <tbody>
                                        ${grp.tests.map(t => {
                                          const fl = (t.flag || (t.value ? autoFlag(t.value, t.referenceRange, t.criticalLow, t.criticalHigh) : 'NORMAL') || 'NORMAL').toUpperCase()
                                          const badgeCls = fl.includes('HIGH') || fl.includes('CRIT') ? 'badge-high' : (fl.includes('LOW') || fl.includes('ABNORM') ? 'badge-low' : 'badge-normal')
                                          return `<tr><td><strong>${t.label}</strong></td><td class="font-mono"><strong>${t.value || '—'}</strong> ${t.unit || ''}</td><td class="font-mono">${t.referenceRange || '—'} ${t.unit || ''}</td><td><span class="${badgeCls}">${fl}</span></td></tr>`
                                        }).join('')}
                                      </tbody>
                                    </table>
                                  </div>
                                `).join('')
                              : ''
                            const summaryHtml = selectedLab.results_summary
                              ? `<div class="print-card"><div class="print-card-title">Laboratory Interpretation &amp; Summary</div><p style="font-size:9.5pt;color:#1e293b;white-space:pre-line;">${selectedLab.results_summary}</p></div>`
                              : ''
                            executeUniversalPrint({
                              title: 'Laboratory Diagnostic Report',
                              documentType: 'LAB_RESULT',
                              referenceNo: orderId,
                              patientName: selectedLab.patient_name || selectedLab.patientName || 'Patient',
                              patientId: String(selectedLab.patient_id || selectedLab.patientId || 'N/A'),
                              doctorName: docName,
                              department: 'Clinical Laboratory',
                              date: completedDateTime,
                              printedBy: labTech,
                              contentHtml: `${tablesHtml}${summaryHtml}`,
                            })
                          }}
                          className="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-[#0F2D59] hover:bg-[#0A1F3D] text-white font-bold cursor-pointer transition-colors text-xs text-center shadow-xs"
                        >
                          🖨 Print Medical Report
                        </button>
                        {getLabResultLockInfo(selectedLab).isLocked ? (
                          <span
                            className="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-not-allowed"
                            title="3-hour edit window has expired — result is permanently locked"
                          >
                            <span>🔒</span>
                            <span>Locked (3h Expired)</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => { setIsViewingResults(false) }}
                            className="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-bold cursor-pointer transition-all flex items-center justify-center gap-1.5 shadow-xs text-xs"
                            title="Edit and update laboratory results (within 3-hour window)"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                            Edit Results ({getLabResultLockInfo(selectedLab).remainingFormatted})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={closeResultModal}
                          className="w-full sm:w-auto px-5 py-2 rounded-xl bg-[#7B1FA2] hover:bg-[#6A1B9A] text-white font-bold cursor-pointer transition-colors shadow-md text-xs text-center"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })() : (
                <form onSubmit={saveResults} className="space-y-3 sm:space-y-4 text-xs">
                  {/* SECTION 1: Laboratory Findings / Test Results (LIS Medical Category Cards) */}
                  <div className="space-y-3 sm:space-y-4">
                    {activeCategoryGroups.length > 0 ? (
                      activeCategoryGroups.map((group) => {
                        const isCollapsed = Boolean(collapsedCategories[group.id])
                        const totalTests = group.tests.length
                        const filledCount = group.tests.filter(t => t.value && t.value.trim()).length

                        return (
                          <div
                            key={group.id}
                            className="rounded-2xl bg-white border border-slate-200/90 shadow-2xs overflow-hidden transition-all"
                          >
                            {/* Category Header Bar */}
                            <div className="p-3 sm:p-3.5 bg-gradient-to-r from-slate-50 via-purple-50/25 to-white border-b border-slate-200/80 flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-8 h-8 rounded-xl bg-purple-100 text-[#7B1FA2] flex items-center justify-center text-sm font-black shadow-2xs shrink-0">
                                  {group.icon}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <h4 className="font-extrabold text-slate-900 text-xs sm:text-sm tracking-tight truncate">
                                      {group.title}
                                    </h4>
                                    <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200 shrink-0">
                                      {filledCount}/{totalTests} Recorded
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => handleAutoFillCategoryNormal(group.id)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-extrabold text-[10.5px] transition-all flex items-center gap-1 shadow-2xs cursor-pointer"
                                  title="Auto-fill this section with standard normal reference values"
                                >
                                  <span>⚡</span>
                                  <span>Auto-Fill Normal</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleClearCategory(group.id)}
                                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-300 font-bold text-[10.5px] transition-all cursor-pointer"
                                  title="Clear all entered values in this section"
                                >
                                  Clear
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleCollapseCategory(group.id)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-[10.5px] transition-all cursor-pointer flex items-center gap-1 border border-slate-200"
                                  title={isCollapsed ? 'Expand section' : 'Collapse section'}
                                >
                                  <span>{isCollapsed ? 'Show ▼' : 'Hide ▲'}</span>
                                </button>
                              </div>
                            </div>

                            {/* Category Tests Grid (Collapsible, 2-3 Columns Desktop, 1 Column Mobile) */}
                            {!isCollapsed && (
                              <div className="p-3 sm:p-4 bg-slate-50/40">
                                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3">
                                  {group.tests.map((test) => {
                                    const flag = test.flag || (test.value ? autoFlag(test.value, test.referenceRange, test.criticalLow, test.criticalHigh) : '')
                                    return (
                                      <div
                                        key={test.key}
                                        className={`p-3 rounded-xl bg-white border transition-all shadow-2xs space-y-2 ${
                                          flag === 'Critical'
                                            ? 'border-rose-400 ring-2 ring-rose-300/40 bg-rose-50/20'
                                            : flag === 'High'
                                            ? 'border-amber-300 bg-amber-50/15'
                                            : flag === 'Low'
                                            ? 'border-blue-300 bg-blue-50/15'
                                            : flag === 'Positive' || flag === 'Reactive'
                                            ? 'border-rose-300 bg-rose-50/15'
                                            : test.value
                                            ? 'border-emerald-200 bg-emerald-50/10'
                                            : 'border-slate-200 hover:border-purple-200'
                                        }`}
                                      >
                                        {/* Top row: Label & Reference interval */}
                                        <div className="flex items-start justify-between gap-1.5">
                                          <label
                                            htmlFor={`test-${test.key}`}
                                            className="font-bold text-slate-900 text-xs leading-tight truncate block"
                                            title={test.label}
                                          >
                                            {test.label}
                                          </label>
                                          {test.referenceRange && (
                                            <span className="text-[9.5px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200/80 shrink-0">
                                              Ref: {test.referenceRange} {test.unit || ''}
                                            </span>
                                          )}
                                        </div>

                                        {/* Control row: Correct Input Control + Unit + Flag Badge */}
                                        <div className="flex items-center gap-2">
                                          {test.inputType === 'select' && test.options ? (
                                            <select
                                              id={`test-${test.key}`}
                                              value={test.value}
                                              onChange={e => handleUpdateTestResult(group.id, test.key, e.target.value)}
                                              className="flex-1 px-2.5 py-1.5 bg-slate-50 hover:bg-white focus:bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-[#7B1FA2] focus:outline-none transition-colors"
                                            >
                                              <option value="">— Select —</option>
                                              {test.options.map(opt => (
                                                <option key={opt} value={opt}>{opt}</option>
                                              ))}
                                            </select>
                                          ) : test.inputType === 'number' ? (
                                            <div className="flex-1 relative flex items-center">
                                              <input
                                                id={`test-${test.key}`}
                                                type="number"
                                                inputMode="decimal"
                                                min="0"
                                                step="any"
                                                value={test.value}
                                                onKeyDown={blockNonDecimalKeyDown}
                                                onChange={e => handleUpdateTestResult(group.id, test.key, sanitizeDecimalInput(e.target.value, undefined, 3))}
                                                placeholder="0.0"
                                                className="w-full px-2.5 py-1.5 pr-12 bg-slate-50 hover:bg-white focus:bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-[#7B1FA2] focus:outline-none transition-colors"
                                              />
                                              {test.unit && (
                                                <span className="absolute right-2 text-[10px] font-semibold text-slate-400 pointer-events-none">
                                                  {test.unit}
                                                </span>
                                              )}
                                            </div>
                                          ) : (
                                            <input
                                              id={`test-${test.key}`}
                                              type="text"
                                              value={test.value}
                                              onChange={e => handleUpdateTestResult(group.id, test.key, e.target.value)}
                                              placeholder="Enter observation..."
                                              className="flex-1 px-2.5 py-1.5 bg-slate-50 hover:bg-white focus:bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-[#7B1FA2] focus:outline-none transition-colors"
                                            />
                                          )}

                                          {/* Status Badge */}
                                          <div className="shrink-0 min-w-[70px] flex justify-end">
                                            {renderLISFlagBadge(flag) || (
                                              <span className="text-[10px] text-slate-300 font-mono">—</span>
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        )
                      })
                    ) : (
                      <div className="p-8 text-center text-slate-400 font-medium bg-slate-50 rounded-2xl border border-slate-200">
                        No specific test categories detected. Enter diagnostic findings in the pathology summary below.
                      </div>
                    )}
                  </div>

                  {/* SECTION 2: Attachment */}
                  <div className="space-y-2.5 sm:space-y-3 p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-50 border border-slate-200 shadow-xs">
                    {/* Single Merged Upload Report Button */}
                    <div className="pt-0.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label className="block font-bold text-slate-700 text-[11px] sm:text-xs">Attachment / Report Scan</label>
                        <div className="relative inline-block">
                          <button
                            type="button"
                            onClick={() => setShowUploadMenu(prev => !prev)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-[#7B1FA2] border border-purple-300 font-bold text-xs transition-all shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
                            title="Upload report file or capture photo with camera"
                          >
                            <span>📎</span>
                            <span>Upload Report</span>
                            <span className="text-[10px] text-purple-400">▼</span>
                          </button>

                          {showUploadMenu && (
                            <div className="absolute right-0 sm:left-0 sm:right-auto mt-1.5 w-52 bg-white border border-slate-200 rounded-2xl shadow-xl z-30 py-1 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setShowUploadMenu(false)
                                  fileInputRef.current?.click()
                                }}
                                className="w-full text-left px-3.5 py-2 hover:bg-purple-50 flex items-center gap-2.5 text-slate-800 font-semibold cursor-pointer transition-colors"
                              >
                                <span className="w-7 h-7 rounded-lg bg-purple-100 text-[#7B1FA2] flex items-center justify-center font-bold text-sm">📁</span>
                                <div>
                                  <div className="font-bold text-slate-900">Choose File</div>
                                  <div className="text-[10px] text-slate-400">Upload from device</div>
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setShowUploadMenu(false)
                                  startCamera()
                                }}
                                className="w-full text-left px-3.5 py-2 hover:bg-purple-50 flex items-center gap-2.5 text-slate-800 font-semibold cursor-pointer transition-colors"
                              >
                                <span className="w-7 h-7 rounded-lg bg-purple-100 text-[#7B1FA2] flex items-center justify-center font-bold text-sm">📷</span>
                                <div>
                                  <div className="font-bold text-slate-900">Capture Photo</div>
                                  <div className="text-[10px] text-slate-400">Take picture via camera</div>
                                </div>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                      <input
                        ref={cameraFallbackInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={handleFileUpload}
                      />

                      {/* Live Camera View Overlay */}
                      {isCameraActive && (
                        <div className="mt-2.5 p-3 rounded-2xl bg-slate-900 text-white space-y-2 border border-slate-700">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-xs flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping"></span>
                              <span>Camera Active</span>
                            </span>
                            <button
                              type="button"
                              onClick={stopCamera}
                              className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                            >
                              ✕ Close
                            </button>
                          </div>
                          <div className="relative rounded-xl overflow-hidden bg-black flex items-center justify-center max-h-56">
                            <video ref={videoRef} autoPlay playsInline muted className="w-full max-h-56 object-contain" />
                          </div>
                          <div className="flex items-center justify-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={capturePhoto}
                              className="px-4 py-1.5 rounded-xl bg-[#7B1FA2] hover:bg-[#6A1B9A] text-white font-extrabold text-xs shadow-md flex items-center gap-1.5 cursor-pointer"
                            >
                              <span>📸</span>
                              <span>Snap Photo</span>
                            </button>
                            <button
                              type="button"
                              onClick={stopCamera}
                              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Attachments Preview Gallery */}
                      {attachments.length > 0 && (
                        <div className="mt-2.5 space-y-1">
                          <span className="text-[10.5px] sm:text-[11px] text-slate-500 font-semibold">
                            Attached Images ({attachments.length}):
                          </span>
                          <div className="flex flex-wrap gap-2 pt-1">
                            {attachments.map((url, index) => (
                              <div key={index} className="relative group">
                                <img
                                  src={url}
                                  className="h-14 w-14 sm:h-16 sm:w-16 object-cover rounded-xl border border-slate-300 shadow-2xs cursor-pointer hover:opacity-90 transition-opacity"
                                  alt={`Attachment ${index + 1}`}
                                  onClick={() => setZoomedImage(url)}
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    removeAttachment(index)
                                  }}
                                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[9px] font-black flex items-center justify-center shadow-md cursor-pointer"
                                  title="Remove attachment"
                                >
                                  ✕
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 sm:gap-3 pt-3 border-t border-slate-200">
                    <button type="button" onClick={closeResultModal} className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold cursor-pointer text-center">Cancel</button>
                    <button type="submit" disabled={saving} className="w-full sm:w-auto px-5 py-2 rounded-xl bg-[#388E3C] hover:bg-[#2E7D32] text-white font-extrabold shadow-md flex items-center justify-center gap-1.5 cursor-pointer">
                      {saving ? 'Saving...' : '✓ Complete & Dispatch to Doctor'}
                    </button>
                  </div>
                </form>
              )}
              </div>
            </div>
          </div>
        )}

        {/* Image Zoom Modal */}
        {zoomedImage && (
          <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 sm:p-4" onClick={() => setZoomedImage(null)}>
            <img src={zoomedImage} className="max-h-[90vh] max-w-[92vw] rounded-2xl shadow-2xl object-contain" alt="Zoomed Lab Result" />
          </div>
        )}

        {/* Universal User Profile & Settings Modal */}
        <UserProfileSettingsModal
          isOpen={showProfileModal}
          onClose={() => setShowProfileModal(false)}
          initialTab={profileModalTab}
          userRoleHint="LAB_TECHNICIAN"
          portalName="Laboratory & Diagnostics Portal"
        />

      </div>
    </PortalPrivacyGuard>
  )
}
