'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import { getTabToken } from '@/lib/tabAuthStorage'
import UserAvatar from '@/components/UserAvatar'
import PortalPrivacyGuard from '@/components/PortalPrivacyGuard'
import AdminViewOnlyBanner from '@/components/AdminViewOnlyBanner'
import PrintableMedicalRecordsModal from '@/components/PrintableMedicalRecordsModal'
import {
  calculateMedicationTiming,
  getCurrentShiftInfo,
  MedicationTimingInfo,
  parseMedicationIntervalHours
} from '@/lib/medication-timing'
import { validateBloodPressure, validateVitalSign, validateSelect, validateText } from '@/lib/validation'
import HospitalMessagingDashboard from '@/components/HospitalMessagingDashboard'
import { useUnreadMessagesCount } from '@/lib/useUnreadMessagesCount'
import HospitalNotificationCenter from '@/components/HospitalNotificationCenter'
import UserProfileSettingsModal from '@/components/UserProfileSettingsModal'
import {
  BedDouble,
  MessageSquare,
  HeartPulse,
  Pill,
  Baby,
  Users,
  Droplets,
  FileText,
  CheckSquare,
  ClipboardList,
  ArrowLeftRight,
  ShieldCheck,
  AlertTriangle,
  LogOut,
  X,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  Clock,
  Sparkles,
  RefreshCw,
  Bell,
  Printer,
  Plus,
  User,
  ChevronRight,
  ChevronDown,
  KeyRound,
  CheckCircle2,
  Menu,
  BookOpen,
  BarChart3,
  Activity,
} from 'lucide-react'
import {
  AdminMagneticButton,
  AdminSpotlightCard,
  AdminTitleCard,
} from '@/components/admin/AdminPremiumPrimitives'

const normalizeNurseTab = (raw: string | null | undefined): string => {
  if (!raw) return 'overview'
  const clean = raw.trim().toLowerCase()
  if (clean === 'dashboard' || clean === 'overview') return 'overview'
  if (clean === 'patients' || clean === 'patient') return 'patients'
  if (clean === 'vitals' || clean === 'vital') return 'vitals'
  if (clean === 'tasks' || clean === 'task') return 'tasks'
  if (clean === 'medications' || clean === 'medication' || clean === 'mar') return 'mar'
  if (clean === 'shifts' || clean === 'shift') return 'shifts'
  if (clean === 'iv' || clean === 'infusions') return 'iv'
  if (clean === 'notes' || clean === 'note') return 'notes'
  if (clean === 'assessments' || clean === 'assessment') return 'assessments'
  if (clean === 'messages' || clean === 'message') return 'messages'
  if (clean === 'notifications' || clean === 'notification') return 'notifications'
  return clean
}

const getNurseUrlPathForTab = (tab: string): string => {
  if (tab === 'overview') return '/nurse/dashboard'
  return `/nurse/${tab}`
}

function getInitialNurseTab(pathname?: string | null): string {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search)
    const qTab = params.get('tab')
    if (qTab) return normalizeNurseTab(qTab)
  }
  let path = pathname
  if (!path && typeof window !== 'undefined') {
    path = window.location.pathname
  }
  if (path) {
    const segments = path.split('/').filter(Boolean)
    if (segments.length >= 2) {
      return normalizeNurseTab(segments[1])
    }
  }
  return 'overview'
}

export default function NurseDashboardPage() {
  const router = useRouter()
  const pathname = usePathname()
  const { user, logout } = useAuth()

  // Primary navigation tab synchronized with URL
  const [activeTab, _setActiveTab] = useState<string>(() => getInitialNurseTab(pathname))

  const setActiveTab = useCallback((newTabOrFn: string | ((prev: string) => string), updateUrl: boolean = true) => {
    _setActiveTab(prev => {
      const nextTab = typeof newTabOrFn === 'function' ? (newTabOrFn as (p: string) => string)(prev) : newTabOrFn
      const norm = normalizeNurseTab(nextTab)
      if (updateUrl && typeof window !== 'undefined') {
        const targetPath = getNurseUrlPathForTab(norm)
        if (window.location.pathname !== targetPath) {
          window.history.pushState({ tab: norm }, '', targetPath)
        }
      }
      return norm
    })
  }, [])
  const unreadMessagesCount = useUnreadMessagesCount()
  const [selectedWard, setSelectedWard] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [loading, setLoading] = useState<boolean>(true)
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false)
  const [showMobileSearch, setShowMobileSearch] = useState<boolean>(false)
  const [showProfileMenu, setShowProfileMenu] = useState<boolean>(false)
  const [showProfileModal, setShowProfileModal] = useState<boolean>(false)
  const [profileModalTab, setProfileModalTab] = useState<'profile' | 'password'>('profile')
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    try {
      const saved = localStorage.getItem('naafic_nurse_sidebar_collapsed')
      if (saved === 'true') setSidebarCollapsed(true)
    } catch {}
  }, [])

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed(prev => {
      const next = !prev
      try {
        localStorage.setItem('naafic_nurse_sidebar_collapsed', String(next))
      } catch {}
      return next
    })
  }, [])
  useEffect(() => {
    setMounted(true)
    const handlePopState = () => {
      const tab = getInitialNurseTab(window.location.pathname)
      _setActiveTab(tab)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    const tab = getInitialNurseTab(pathname)
    _setActiveTab(tab)
  }, [pathname])
  const nurseName = (mounted && (user?.full_name || user?.name)) ? (user?.full_name || user?.name) : 'Staff Nurse'

  // Real-time Dashboard Data
  const [dashboardStats, setDashboardStats] = useState<any>({
    myPatientsCount: 0,
    medicationsDueCount: 0,
    vitalsDueCount: 0,
    pendingTasksCount: 0,
    urgentTasksCount: 0,
    criticalCount: 0,
    abnormalCount: 0,
    totalBeds: 0,
    occupiedBeds: 0,
    availableBeds: 0
  })
  const [criticalPatients, setCriticalPatients] = useState<any[]>([])
  const [patients, setPatients] = useState<any[]>([])
  const [activeShift, setActiveShift] = useState<any>(null)
  const [shiftHistory, setShiftHistory] = useState<any[]>([])
  const [tasks, setTasks] = useState<any[]>([])
  const [vitalsList, setVitalsList] = useState<any[]>([])
  const [marRecords, setMarRecords] = useState<any[]>([])
  const [prescriptions, setPrescriptions] = useState<any[]>([])
  const [ivList, setIvList] = useState<any[]>([])
  const [fluidBalances, setFluidBalances] = useState<any[]>([])
  const [fluidSummary, setFluidSummary] = useState<any>({ totalIntake: 0, totalOutput: 0, netBalance: 0 })
  const [handovers, setHandovers] = useState<any[]>([])
  const [nursingNotes, setNursingNotes] = useState<any[]>([])
  const [assessments, setAssessments] = useState<any[]>([])
  const [woundCares, setWoundCares] = useState<any[]>([])
  const [educations, setEducations] = useState<any[]>([])
  const [discharges, setDischarges] = useState<any[]>([])
  const [incidents, setIncidents] = useState<any[]>([])
  const [reportSummary, setReportSummary] = useState<any>(null)

  // Dedicated Maternity & Labor/Delivery (L&D) Suite States
  const [deliveries, setDeliveries] = useState<any[]>([])
  const [partographs, setPartographs] = useState<any[]>([])
  const [postnatalChecks, setPostnatalChecks] = useState<any[]>([])
  const [maternityMothers, setMaternityMothers] = useState<any[]>([])
  const [maternityStats, setMaternityStats] = useState<any>({
    totalDeliveries: 0,
    normalDeliveries: 0,
    cSectionCount: 0,
    nicuAdmissions: 0,
    lowApgarCount: 0,
    activeLaborCount: 0
  })
  const [maternityViewTab, setMaternityViewTab] = useState<'deliveries' | 'partographs' | 'postnatal'>('deliveries')
  const [showNewbornModal, setShowNewbornModal] = useState<boolean>(false)
  const [showPartographModal, setShowPartographModal] = useState<boolean>(false)
  const [showPostnatalModal, setShowPostnatalModal] = useState<boolean>(false)

  // Newborn Registry Search & Filter States
  const [newbornSearch, setNewbornSearch] = useState<string>('')
  const [newbornGenderFilter, setNewbornGenderFilter] = useState<'ALL' | 'Male' | 'Female'>('ALL')
  const [newbornDeliveryTypeFilter, setNewbornDeliveryTypeFilter] = useState<string>('ALL')

  // Interactive APGAR Score Calculator States
  const [apgar1Scores, setApgar1Scores] = useState({ hr: 2, resp: 2, tone: 2, reflex: 2, color: 1 })
  const [apgar5Scores, setApgar5Scores] = useState({ hr: 2, resp: 2, tone: 2, reflex: 2, color: 2 })

  // Selected Patient for Detail Dossier Modal
  const [selectedPatientDossier, setSelectedPatientDossier] = useState<any>(null)
  const [patientDossierLoading, setPatientDossierLoading] = useState<boolean>(false)
  const [dossierActiveSubTab, setDossierActiveSubTab] = useState<string>('vitals')

  // Printable Medical Records Modal State (Flowsheet, Discharge Summary, MAR Chart, Birth Certificate)
  const [printableRecordModal, setPrintableRecordModal] = useState<any>(null)

  // Modals state
  const [showVitalsModal, setShowVitalsModal] = useState<boolean>(false)
  const [showMarModal, setShowMarModal] = useState<boolean>(false)
  const [showIvModal, setShowIvModal] = useState<boolean>(false)
  const [showIoModal, setShowIoModal] = useState<boolean>(false)
  const [showNoteModal, setShowNoteModal] = useState<boolean>(false)
  const [showAssessmentModal, setShowAssessmentModal] = useState<boolean>(false)
  const [showTaskModal, setShowTaskModal] = useState<boolean>(false)
  const [showHandoverModal, setShowHandoverModal] = useState<boolean>(false)
  const [showIncidentModal, setShowIncidentModal] = useState<boolean>(false)
  const [showNotifyDocModal, setShowNotifyDocModal] = useState<boolean>(false)
  const [showShiftModal, setShowShiftModal] = useState<boolean>(false)
  const [showWoundModal, setShowWoundModal] = useState<boolean>(false)
  const [showEduModal, setShowEduModal] = useState<boolean>(false)
  const [showDischargeModal, setShowDischargeModal] = useState<boolean>(false)

  // Target patient for quick actions
  const [modalTargetPatient, setModalTargetPatient] = useState<any>(null)
  const [selectedPrescriptionForMar, setSelectedPrescriptionForMar] = useState<any>(null)
  const [modalFormRoute, setModalFormRoute] = useState<string>('Oral')
  const [marRxFilter, setMarRxFilter] = useState<'PENDING' | 'GIVEN' | 'LOCKED' | 'ALL'>('PENDING')
  const [currentTickerTime, setCurrentTickerTime] = useState<Date>(new Date())
  const [emergencyMarOverride, setEmergencyMarOverride] = useState<boolean>(false)

  // Header Live Clock and Date
  const [headerDateString, setHeaderDateString] = useState<string>('')
  const [headerTimeString, setHeaderTimeString] = useState<string>('')

  // Toast notification
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' | 'warning' } | null>(null)

  const showToast = (text: string, type: 'success' | 'error' | 'warning' = 'success') => {
    setToastMessage({ text, type })
    setTimeout(() => setToastMessage(null), 4000)
  }

  // Update clock & header dates & live countdown ticker
  useEffect(() => {
    const updateClock = () => {
      const now = new Date()
      setHeaderDateString(`Today, ${now.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}`)
      setHeaderTimeString(now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }))
      setCurrentTickerTime(now)
    }
    updateClock()
    const timer = setInterval(updateClock, 1000)
    return () => clearInterval(timer)
  }, [])

  // Authenticated fetch wrapper using per-tab token (ensures multi-tab session isolation)
  const nurseFetch = useCallback((url: string, init?: RequestInit) => {
    const tok = typeof window !== 'undefined' ? getTabToken() : null
    const headers = new Headers(init?.headers || {})
    if (tok && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${tok}`)
    }
    return fetch(url, { ...init, headers })
  }, [])

  // Debounced search query (prevents 17-request storm per keystroke)
  const [debouncedSearch, setDebouncedSearch] = useState('')
  useEffect(() => {
    const tid = setTimeout(() => setDebouncedSearch(searchQuery), 300)
    return () => clearTimeout(tid)
  }, [searchQuery])

  // Fetch Core Dashboard & Patient Data
  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      const nurseId = user?.id || 1

      // 1. Dashboard summary
      const resDash = await nurseFetch(`/api/v1/nurse/dashboard?ward=${selectedWard}&nurse_id=${nurseId}`)
      if (resDash.ok) {
        const dashData = await resDash.json()
        setDashboardStats(dashData.stats || {})
        setCriticalPatients(dashData.criticalPatients || [])
        setActiveShift(dashData.activeShift || null)
      }

      // 2. Ward Patients
      const resPatients = await nurseFetch(`/api/v1/nurse/patients?ward=${selectedWard}&search=${encodeURIComponent(debouncedSearch)}`)
      if (resPatients.ok) {
        const pList = await resPatients.json()
        setPatients(pList)
      }

      // 3. Tasks
      const resTasks = await nurseFetch(`/api/v1/nurse/tasks?ward=${selectedWard}`)
      if (resTasks.ok) {
        const tList = await resTasks.json()
        setTasks(tList)
      }

      // 4. Vitals
      const resVitals = await nurseFetch('/api/v1/nurse/vitals?limit=30')
      if (resVitals.ok) {
        const vList = await resVitals.json()
        setVitalsList(vList)
      }

      // 5. MAR Records
      const resMar = await nurseFetch('/api/v1/nurse/mar')
      if (resMar.ok) {
        const marData = await resMar.json()
        setMarRecords(marData.marRecords || [])
        setPrescriptions(marData.prescriptions || [])
      }

      // 6. IV Records
      const resIv = await nurseFetch('/api/v1/nurse/iv')
      if (resIv.ok) {
        const ivData = await resIv.json()
        setIvList(ivData)
      }

      // 7. Fluid Balances
      const resFluid = await nurseFetch('/api/v1/nurse/fluid-balance')
      if (resFluid.ok) {
        const fluidData = await resFluid.json()
        setFluidBalances(fluidData.records || [])
        setFluidSummary(fluidData.summary || { totalIntake: 0, totalOutput: 0, netBalance: 0 })
      }

      // 8. Handovers
      const resHandover = await nurseFetch(`/api/v1/nurse/handover?ward=${selectedWard}`)
      if (resHandover.ok) {
        const hData = await resHandover.json()
        setHandovers(hData)
      }

      // 9. Notes, Assessments, Maternity, Shifts (scoped strictly to this nurse!) & Reports
      const [resNotes, resAssess, resWounds, resEdu, resDischarges, resIncidents, resReports, resShifts, resMaternity] = await Promise.all([
        nurseFetch('/api/v1/nurse/notes'),
        nurseFetch('/api/v1/nurse/assessments'),
        nurseFetch('/api/v1/nurse/wound-care'),
        nurseFetch('/api/v1/nurse/education'),
        nurseFetch('/api/v1/nurse/discharge'),
        nurseFetch('/api/v1/nurse/incidents'),
        nurseFetch(`/api/v1/nurse/reports?ward=${selectedWard}`),
        nurseFetch(`/api/v1/nurse/shifts?nurse_id=${nurseId}`),
        nurseFetch('/api/v1/nurse/maternity')
      ])

      if (resNotes.ok) setNursingNotes(await resNotes.json())
      if (resAssess.ok) setAssessments(await resAssess.json())
      if (resWounds.ok) setWoundCares(await resWounds.json())
      if (resEdu.ok) setEducations(await resEdu.json())
      if (resDischarges.ok) setDischarges(await resDischarges.json())
      if (resIncidents.ok) setIncidents(await resIncidents.json())
      if (resReports.ok) setReportSummary(await resReports.json())
      if (resShifts.ok) {
        const sData = await resShifts.json()
        setActiveShift(sData.activeShift || null)
        setShiftHistory(sData.history || [])
      }
      if (resMaternity.ok) {
        const mData = await resMaternity.json()
        setDeliveries(mData.deliveries || [])
        setPartographs(mData.partographs || [])
        setPostnatalChecks(mData.postnatalChecks || [])
        setMaternityStats(mData.stats || {})
        setMaternityMothers(mData.maternityMothers || [])
      }
    } catch (err: any) {
      console.error('Error fetching nurse portal data:', err)
    } finally {
      setLoading(false)
    }
  }, [selectedWard, debouncedSearch, user?.id, nurseFetch])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Open Patient Dossier Modal
  const openPatientDossier = async (patientId: string) => {
    try {
      setPatientDossierLoading(true)
      const res = await nurseFetch(`/api/v1/nurse/patients/${patientId}`)
      if (res.ok) {
        const dossier = await res.json()
        setSelectedPatientDossier(dossier)
        setDossierActiveSubTab('vitals')
      } else {
        showToast('Failed to load patient profile', 'error')
      }
    } catch (err: any) {
      showToast('Error connecting to patient records', 'error')
    } finally {
      setPatientDossierLoading(false)
    }
  }

  // Handle task status toggle
  const handleTaskStatusToggle = async (taskId: number, currentStatus: string) => {
    try {
      const nextStatus = currentStatus === 'PENDING' ? 'IN_PROGRESS' : currentStatus === 'IN_PROGRESS' ? 'COMPLETED' : 'PENDING'
      const res = await nurseFetch('/api/v1/nurse/tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: taskId,
          status: nextStatus,
          completed_by: user?.full_name || user?.name || 'Staff Nurse'
        })
      })
      if (res.ok) {
        showToast(`Task marked as ${nextStatus}`)
        fetchData()
      }
    } catch (err: any) {
      showToast('Failed to update task', 'error')
    }
  }

  // Handle Handover Acknowledgment
  const handleAcknowledgeHandover = async (handoverId: number) => {
    try {
      const res = await nurseFetch('/api/v1/nurse/handover', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: handoverId,
          to_nurse_id: user?.id,
          to_nurse_name: user?.full_name || user?.name || 'Incoming Nurse'
        })
      })
      if (res.ok) {
        showToast('Handover successfully signed and acknowledged!')
        fetchData()
      }
    } catch (err) {
      showToast('Failed to acknowledge handover', 'error')
    }
  }

  // Quick helper to resolve Patient Name from ID
  const getPatientName = (pid: string | number | undefined | null) => {
    if (!pid) return ''
    const p = patients.find(
      (pt) => String(pt.patient_id) === String(pid) || String(pt.id) === String(pid)
    )
    return p ? p.patient_name : ''
  }

  // Dynamic timing and interval evaluation helper
  const getPrescriptionTiming = (rx: any): MedicationTimingInfo => {
    return calculateMedicationTiming(rx, marRecords, currentTickerTime)
  }

  // Helper to check if a prescription has already been administered
  const getPrescriptionAdminStatus = (rx: any) => {
    if (!rx || !marRecords || marRecords.length === 0) return null
    const timing = calculateMedicationTiming(rx, marRecords, currentTickerTime)
    return timing.lastGivenRecord
  }

  // Helper to verify clinical route compatibility
  const checkRouteCompatibility = (prescribedRoute: string | undefined | null, selectedRoute: string | undefined | null) => {
    if (!prescribedRoute || !selectedRoute) return true
    const p = prescribedRoute.toLowerCase().replace(/[^a-z]/g, '')
    const c = selectedRoute.toLowerCase().replace(/[^a-z]/g, '')

    const isPrescribedOral = p.includes('oral') || p.includes('po') || p.includes('tablet') || p.includes('syrup')
    const isChosenOral = c.includes('oral') || c.includes('po') || c.includes('tablet') || c.includes('syrup')

    const isPrescribedIV = p.includes('iv') || p.includes('intravenous')
    const isChosenIV = c.includes('iv') || c.includes('intravenous')

    const isPrescribedIM = p.includes('im') || p.includes('intramuscular')
    const isChosenIM = c.includes('im') || c.includes('intramuscular')

    const isPrescribedSC = p.includes('subcut') || p.includes('sc')
    const isChosenSC = c.includes('subcut') || c.includes('sc')

    const isPrescribedTopical = p.includes('topic')
    const isChosenTopical = c.includes('topic')

    if (isPrescribedOral && !isChosenOral) return false
    if (isPrescribedIV && !isChosenIV) return false
    if (isPrescribedIM && !isChosenIM) return false
    if (isPrescribedSC && !isChosenSC) return false
    if (isPrescribedTopical && !isChosenTopical) return false

    return true
  }

  // Helper to strictly restrict route options to doctor's prescribed route
  const getValidRoutesForPrescription = (prescribedRoute: string | undefined | null) => {
    if (!prescribedRoute) {
      return [
        { value: 'Oral', label: 'Oral (Tablet / Capsule / Syrup)' },
        { value: 'IV', label: 'IV (Intravenous Infusion / Push)' },
        { value: 'IM', label: 'IM (Intramuscular Injection)' },
        { value: 'Subcutaneous', label: 'Subcutaneous (SC / Insulin)' },
        { value: 'Topical', label: 'Topical (Cream / Ointment / Drops)' },
        { value: 'Inhalation', label: 'Inhalation (Nebulizer / Inhaler)' },
        { value: 'Rectal', label: 'Rectal (Suppository)' }
      ]
    }

    const p = prescribedRoute.toLowerCase().replace(/[^a-z]/g, '')
    if (p.includes('oral') || p.includes('po') || p.includes('tablet') || p.includes('syrup') || p.includes('capsule')) {
      return [{ value: 'Oral', label: 'Oral (Tablet / Capsule / Syrup) [Doctor Order]' }]
    }
    if (p.includes('iv') || p.includes('intravenous') || p.includes('infusion')) {
      return [{ value: 'IV', label: 'IV (Intravenous Infusion / Push) [Doctor Order]' }]
    }
    if (p.includes('im') || p.includes('intramuscular')) {
      return [{ value: 'IM', label: 'IM (Intramuscular Injection) [Doctor Order]' }]
    }
    if (p.includes('subcut') || p.includes('sc') || p.includes('insulin')) {
      return [{ value: 'Subcutaneous', label: 'Subcutaneous (SC / Insulin) [Doctor Order]' }]
    }
    if (p.includes('topic') || p.includes('cream') || p.includes('ointment')) {
      return [{ value: 'Topical', label: 'Topical (Cream / Ointment / Drops) [Doctor Order]' }]
    }
    if (p.includes('inhal') || p.includes('nebul')) {
      return [{ value: 'Inhalation', label: 'Inhalation (Nebulizer / Inhaler) [Doctor Order]' }]
    }
    if (p.includes('rectal') || p.includes('suppos')) {
      return [{ value: 'Rectal', label: 'Rectal (Suppository) [Doctor Order]' }]
    }

    return [{ value: prescribedRoute, label: `${prescribedRoute} [Doctor Order]` }]
  }

  return (
    <PortalPrivacyGuard allowedRoles={['NURSE']} portalName="Inpatient Nursing Ward">
      <div className="h-screen w-screen max-w-full overflow-hidden bg-[#F0F6FC] text-slate-800 font-sans flex flex-col antialiased select-none">
      
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div
          className={`fixed top-4 right-3 left-3 sm:right-6 sm:left-auto max-w-md z-[70] px-4 sm:px-5 py-3.5 rounded-2xl shadow-2xl text-xs font-bold flex items-center gap-3 transition-all duration-300 border ${
            toastMessage.type === 'error'
              ? 'bg-[#F50078] text-white border-white/25'
              : 'bg-[#061B3A] text-white border-[#F50078]/60'
          }`}
        >
          <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
            toastMessage.type === 'error' ? 'bg-white text-[#F50078]' : 'bg-[#F50078] text-white'
          }`}>
            {toastMessage.type === 'error' ? '!' : '✓'}
          </span>
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Main Dual-Column Layout with Independent Scrolls */}
      <div className="flex flex-1 h-screen h-[100dvh] overflow-hidden relative bg-[#F5F7FC] text-[#061B3A] selection:bg-[#F50078] selection:text-white">

        {/* Mobile Drawer Backdrop Overlay */}
        {mobileMenuOpen && (
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 z-40 bg-[#041229]/70 backdrop-blur-sm lg:hidden transition-opacity duration-300 cursor-pointer"
            aria-hidden="true"
          />
        )}

        {/* ======================================================== */}
        {/* DEEP NAVY COLLAPSIBLE STICKY SIDEBAR */}
        {/* ======================================================== */}
        <aside
          aria-label="Nurse Navigation"
          style={{
            background: 'linear-gradient(180deg, #061B3A 0%, #09234B 52%, #041229 100%)',
          }}
          className={`fixed lg:sticky top-0 left-0 z-50 h-screen max-w-[85vw] text-white border-r border-white/10 flex flex-col transition-all duration-300 ease-out shrink-0 shadow-[12px_0_40px_-16px_rgba(6,27,58,0.55)] overflow-hidden ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          } ${sidebarCollapsed ? 'w-72 lg:w-[84px]' : 'w-72 lg:w-[276px]'}`}
        >
          {/* Top Hot-Pink Signature Accent Line */}
          <div
            className="h-1 w-full shrink-0"
            style={{ background: 'linear-gradient(90deg, #F50078 0%, #FF2A92 50%, #061B3A 100%)' }}
          />

          {/* Brand Header */}
          <div className="p-3.5 border-b border-white/10 bg-[#041229]/60 shrink-0">
            <div className={`flex items-center ${sidebarCollapsed ? 'lg:justify-center justify-between' : 'justify-between'} gap-2`}>
              <div
                className={`flex items-center justify-center rounded-2xl bg-white border border-white/90 shadow-md overflow-hidden transition-all duration-300 ${
                  sidebarCollapsed ? 'lg:w-12 lg:h-12 lg:p-1.5 flex-1 px-2.5 py-2' : 'flex-1 px-2.5 py-2'
                }`}
              >
                <img
                  src="/naafic-logo.png"
                  alt="NAAFIC SPECIALIST HOSPITAL"
                  className={`${sidebarCollapsed ? 'lg:hidden' : ''} h-10 w-auto max-w-full object-contain`}
                />
                {sidebarCollapsed && (
                  <img
                    src="/hospital-emblem-color.png"
                    alt="NAAFIC"
                    className="hidden lg:block w-8 h-8 object-contain"
                  />
                )}
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close Navigation"
                className="lg:hidden p-2 rounded-xl bg-white/10 hover:bg-[#F50078] text-white transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Desktop Collapse / Expand Toggle */}
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`hidden lg:flex mt-2.5 w-full items-center ${
                sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-3'
              } py-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-[11px] font-bold text-white/80 hover:text-white transition-all cursor-pointer`}
            >
              {!sidebarCollapsed && <span className="uppercase tracking-[0.14em]">Collapse Menu</span>}
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4 text-[#FF2A92]" />
              ) : (
                <PanelLeftClose className="w-4 h-4 text-[#FF2A92]" />
              )}
            </button>
          </div>

          {/* Ward Filter Header inside Sidebar */}
          <div className={`${sidebarCollapsed ? 'lg:hidden' : ''} p-3 bg-[#041229]/50 border-b border-white/10 shrink-0 space-y-1.5`}>
            <div className="text-[10px] font-extrabold uppercase text-white/70 tracking-[0.14em] flex items-center justify-between px-1">
              <span>ACTIVE WARD</span>
              <span className="text-[9.5px] bg-[#F50078] text-white px-2 py-0.5 rounded-full font-black">
                {patients.length} Inpatients
              </span>
            </div>
            <select
              value={selectedWard}
              onChange={(e) => setSelectedWard(e.target.value)}
              className="w-full bg-[#061B3A] text-white text-xs font-semibold rounded-xl px-3 py-1.5 border border-white/15 focus:outline-none cursor-pointer transition-all"
            >
              <option value="ALL" className="bg-[#061B3A] text-white font-bold">All Wards (Hospital-wide)</option>
              <option value="General Female Ward" className="bg-[#061B3A] text-white font-bold">General Female Ward</option>
              <option value="General Male Ward" className="bg-[#061B3A] text-white font-bold">General Male Ward</option>
              <option value="ICU / Critical Care" className="bg-[#061B3A] text-white font-bold">ICU / Critical Care</option>
              <option value="Maternity Ward" className="bg-[#061B3A] text-white font-bold">Maternity Ward</option>
              <option value="Pediatric Ward" className="bg-[#061B3A] text-white font-bold">Pediatric Ward</option>
            </select>
          </div>

          {/* Sidebar Menu Sections */}
          <nav className="flex-1 p-3 space-y-4 overflow-y-auto nurse-navy-scroll">
            {[
              {
                group: 'Patient Care & Rounds',
                items: [
                  { id: 'overview', label: 'Ward Inpatients & Beds', Icon: BedDouble, badge: undefined as string | undefined },
                  { id: 'vitals', label: 'Vital Signs Station', Icon: HeartPulse, badge: undefined as string | undefined },
                  { id: 'mar', label: 'Medication Admin (MAR)', Icon: Pill, badge: undefined as string | undefined },
                  { id: 'newborns', label: 'Newborn Baby Registry', Icon: Baby, badge: undefined as string | undefined },
                  { id: 'maternity', label: 'Labor & Delivery (L&D)', Icon: Users, badge: undefined as string | undefined },
                ],
              },
              {
                group: 'Clinical Interventions',
                items: [
                  { id: 'iv', label: 'IV Infusions', Icon: Droplets, badge: undefined as string | undefined },
                  { id: 'io', label: 'Fluid Balance (I&O)', Icon: Activity, badge: undefined as string | undefined },
                  { id: 'wound', label: 'Wound Care', Icon: Sparkles, badge: undefined as string | undefined },
                ],
              },
              {
                group: 'Care Documentation',
                items: [
                  { id: 'notes', label: 'Nursing Progress Notes', Icon: FileText, badge: undefined as string | undefined },
                  { id: 'tasks', label: 'Care Tasks Checklist', Icon: CheckSquare, badge: undefined as string | undefined },
                  { id: 'assessments', label: 'Systematic Assessment', Icon: ClipboardList, badge: undefined as string | undefined },
                  { id: 'education', label: 'Patient Education', Icon: BookOpen, badge: undefined as string | undefined },
                  { id: 'discharge', label: 'Discharge Plan', Icon: CheckCircle2, badge: undefined as string | undefined },
                ],
              },
              {
                group: 'Shift & Oversight',
                items: [
                  { id: 'handover', label: 'Shift Handover (SBAR)', Icon: ArrowLeftRight, badge: undefined as string | undefined },
                  { id: 'incidents', label: 'Incident Reports', Icon: AlertTriangle, badge: undefined as string | undefined },
                  { id: 'reports', label: 'Nursing Reports', Icon: BarChart3, badge: undefined as string | undefined },
                  { id: 'messages', label: 'Intercom Messages', Icon: MessageSquare, badge: unreadMessagesCount > 0 ? String(unreadMessagesCount) : undefined },
                  { id: 'supervisor', label: 'Supervisor / Matron Hub', Icon: ShieldCheck, badge: undefined as string | undefined },
                ],
              },
            ].map((section) => (
              <div key={section.group}>
                {!sidebarCollapsed && (
                  <div className="px-3 mb-2 flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
                    <h3 className="text-[10px] font-extrabold text-white/60 uppercase tracking-[0.15em]">
                      {section.group}
                    </h3>
                  </div>
                )}
                <div className="space-y-1.5">
                  {section.items.map((item) => {
                    const isActive = activeTab === item.id
                    const IconComp = item.Icon
                    return (
                      <button
                        key={item.id}
                        title={sidebarCollapsed ? item.label : undefined}
                        onClick={() => {
                          setActiveTab(item.id)
                          setMobileMenuOpen(false)
                        }}
                        style={
                          isActive
                            ? { background: 'linear-gradient(90deg, #F50078 0%, #FF2A92 100%)' }
                            : undefined
                        }
                        className={`group relative w-full flex items-center ${
                          sidebarCollapsed ? 'lg:justify-center justify-between lg:px-2 px-3' : 'justify-between px-3'
                        } py-2.5 rounded-xl transition-all duration-200 text-[13px] font-semibold active:scale-[0.98] text-left cursor-pointer ${
                          isActive
                            ? 'text-white font-bold shadow-[0_10px_24px_-8px_rgba(245,0,120,0.75)] ring-1 ring-white/25'
                            : 'bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/5 hover:border-white/15'
                        }`}
                      >
                        <div className={`flex items-center ${sidebarCollapsed ? 'lg:justify-center gap-3 lg:gap-0' : 'gap-3'} min-w-0`}>
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-all duration-200 ${
                              isActive
                                ? 'bg-white/20 text-white'
                                : 'bg-white/10 text-white/85 group-hover:bg-[#F50078]/25 group-hover:text-white'
                            }`}
                          >
                            <IconComp className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                          </div>
                          <span className={`${sidebarCollapsed ? 'lg:hidden' : ''} tracking-wide truncate`}>
                            {item.label}
                          </span>
                        </div>
                        <div className={`${sidebarCollapsed ? 'lg:hidden' : ''} flex items-center gap-1.5 shrink-0`}>
                          {item.badge && (
                            <span
                              className={`px-2 py-0.5 text-[10.5px] font-black rounded-full ${
                                isActive ? 'bg-white text-[#F50078]' : 'bg-[#F50078] text-white'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                          <ChevronRight
                            className={`w-3.5 h-3.5 transition-transform duration-200 ${
                              isActive ? 'text-white translate-x-0.5' : 'text-white/40 group-hover:text-white group-hover:translate-x-0.5'
                            }`}
                          />
                        </div>
                        {sidebarCollapsed && item.badge && (
                          <span className="hidden lg:flex absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 items-center justify-center rounded-full bg-[#F50078] text-white text-[9px] font-black ring-2 ring-[#061B3A]">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </nav>

          {/* Sidebar Bottom Actions */}
          <div className="p-3 border-t border-white/10 bg-[#041229]/70 space-y-2 shrink-0">
            <AdminMagneticButton
              onClick={() => {
                setModalTargetPatient(patients[0] || null)
                setShowNotifyDocModal(true)
              }}
              title="EMERGENCY ALERT"
              className={`w-full flex items-center justify-center gap-2 bg-gradient-to-r from-[#F50078] to-[#C80062] text-white font-black text-xs py-2.5 ${sidebarCollapsed ? 'lg:px-0 px-3' : 'px-3'} rounded-xl transition-all cursor-pointer shadow-[0_10px_24px_-8px_rgba(245,0,120,0.7)] border border-white/15`}
            >
              <AlertTriangle className="w-4 h-4 animate-pulse shrink-0" strokeWidth={2.4} />
              <span className={sidebarCollapsed ? 'lg:hidden' : ''}>EMERGENCY ALERT</span>
            </AdminMagneticButton>

            <button
              onClick={() => logout()}
              title="Sign Out"
              className={`w-full py-2 ${sidebarCollapsed ? 'lg:px-0 px-3' : 'px-3'} rounded-xl bg-white/5 hover:bg-white/15 text-white/80 hover:text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer border border-white/10`}
            >
              <LogOut className="w-4 h-4 shrink-0 text-[#FF2A92]" />
              <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* ======================================================== */}
        {/* RIGHT MAIN CONTENT WRAPPER (Independent Scrollable) */}
        {/* ======================================================== */}
        <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden bg-[#F5F7FC]">
          <AdminViewOnlyBanner portalName="Nurse Workstation & Ward Station" />

          {/* Sticky Frosted-Glass Navy Top Header */}
          <header
            style={{
              background: 'linear-gradient(90deg, rgba(6, 27, 58, 0.94) 0%, rgba(9, 35, 75, 0.92) 55%, rgba(6, 27, 58, 0.94) 100%)',
              backdropFilter: 'blur(18px)',
              WebkitBackdropFilter: 'blur(18px)',
            }}
            className="sticky top-0 z-30 w-full border-b border-white/15 px-3.5 sm:px-6 lg:px-8 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-3 shadow-[0_10px_30px_-14px_rgba(6,27,58,0.65)] text-white shrink-0"
          >
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open Nursing Menu"
                className="lg:hidden p-2 rounded-xl bg-white/10 hover:bg-[#F50078] text-white border border-white/15 shrink-0 cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-sm sm:text-base lg:text-lg font-black text-white tracking-tight leading-tight truncate">
                    Nurse Workstation
                  </h1>
                  <span
                    style={{ background: 'linear-gradient(90deg, #F50078 0%, #FF2A92 100%)' }}
                    className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider text-white shadow-xs shrink-0"
                  >
                    <HeartPulse className="w-3 h-3" />
                    NURSING WARD
                  </span>
                </div>
                <p className="text-[11px] text-white/65 font-semibold hidden sm:block truncate tracking-wide mt-0.5">
                  NAAFIC SPECIALIST HOSPITAL • Inpatient Care &amp; Ward Monitoring
                </p>
              </div>

              {/* Global Search Input (Desktop/Tablet) */}
              <div className="hidden md:flex items-center relative w-56 lg:w-72 xl:w-80 ml-2 lg:ml-4">
                <Search className="w-4 h-4 text-[#F50078] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  type="text"
                  placeholder="Search patient, bed, admission..."
                  className="w-full pl-9 pr-8 py-1.5 rounded-xl bg-white text-xs text-[#061B3A] placeholder:text-[#061B3A]/45 focus:outline-none transition-all font-semibold shadow-sm"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#061B3A]/50 hover:text-[#F50078] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Header Right Actions */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">

              {/* Mobile Search Toggle Button */}
              <button
                onClick={() => setShowMobileSearch(!showMobileSearch)}
                className="md:hidden p-2 rounded-xl bg-white/10 hover:bg-[#F50078] text-white border border-white/15 transition-colors cursor-pointer"
                aria-label="Search"
              >
                <Search className="w-4 h-4" />
              </button>

              {/* Date & Time Badge (XL Desktop) */}
              <div className="hidden xl:flex items-center gap-2 text-xs text-white/90 font-semibold px-3 py-1.5 rounded-xl bg-white/10 border border-white/15">
                <Clock className="w-3.5 h-3.5 text-[#FF2A92] shrink-0" />
                <span>{headerDateString} • {headerTimeString}</span>
              </div>

              {/* Shift In / Shift Out Dialog Trigger */}
              {activeShift ? (
                <button
                  onClick={() => setShowShiftModal(true)}
                  className="flex items-center gap-1.5 sm:gap-2 bg-white/10 hover:bg-white/15 border border-white/15 px-2.5 sm:px-3.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold text-white transition-all active:scale-[0.98] cursor-pointer shrink-0"
                >
                  <span className="w-2 h-2 rounded-full bg-[#FF2A92] animate-pulse shrink-0"></span>
                  <span className="font-black hidden sm:inline">ON DUTY:</span>
                  <span className="truncate max-w-[80px] sm:max-w-[120px]">{activeShift.shift}</span>
                  <span className="text-[9px] sm:text-[10px] bg-[#F50078] hover:bg-[#C80062] text-white font-black px-2 py-0.5 rounded-lg shrink-0">
                    Out
                  </span>
                </button>
              ) : (
                <button
                  onClick={() => setShowShiftModal(true)}
                  className="flex items-center gap-1.5 sm:gap-2 bg-white/10 hover:bg-white/15 border border-white/15 hover:border-[#F50078]/60 px-2.5 sm:px-3.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold text-white transition-all active:scale-[0.98] cursor-pointer shrink-0"
                >
                  <span className="w-2 h-2 rounded-full bg-white/60 shrink-0"></span>
                  <span className="font-black text-white/85 hidden sm:inline">OFF DUTY</span>
                  <span
                    style={{ background: 'linear-gradient(90deg, #F50078 0%, #FF2A92 100%)' }}
                    className="text-[9px] sm:text-[10px] text-white font-black px-2 py-0.5 rounded-lg shrink-0"
                  >
                    Shift In
                  </span>
                </button>
              )}

              {/* Hospital Notification Center */}
              <HospitalNotificationCenter
                portalRole="NURSE"
                userEmail={user?.email}
                userDepartment={user?.department}
                buttonClassName="!bg-white/10 hover:!bg-[#F50078] !text-white !border-white/15 !rounded-xl"
              />

              {/* User Profile Dropdown */}
              <div className="relative pl-2 border-l border-white/15">
                <button
                  type="button"
                  onClick={() => setShowProfileMenu((prev) => !prev)}
                  className="flex items-center gap-2 px-2 py-1 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 hover:border-[#F50078]/50 transition-all cursor-pointer group"
                >
                  <div className="ring-2 ring-[#F50078]/60 rounded-full">
                    <UserAvatar
                      name={nurseName}
                      src={(user as any)?.avatar_url}
                      role="NURSE"
                      size="sm"
                    />
                  </div>
                  <div className="hidden xl:block text-left">
                    <div suppressHydrationWarning className="text-xs font-bold text-white leading-tight truncate max-w-[130px]">{nurseName}</div>
                    <div suppressHydrationWarning className="text-[10px] text-[#FF2A92] font-extrabold">{user?.department || 'Inpatient Nursing'}</div>
                  </div>
                  <ChevronDown className={`w-3.5 h-3.5 text-white/70 group-hover:text-[#F50078] hidden sm:block transition-transform duration-200 ${showProfileMenu ? 'rotate-180 text-[#F50078]' : ''}`} />
                </button>

                {showProfileMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setShowProfileMenu(false)}
                      aria-hidden="true"
                    />
                    <div className="absolute right-0 mt-2.5 w-64 max-w-[calc(100vw-24px)] bg-white border border-[#061B3A]/15 rounded-2xl shadow-[0_20px_50px_rgba(6,27,58,0.22)] p-2 z-50 text-xs text-[#061B3A] animate-in fade-in zoom-in-95 duration-150">
                      <div className="p-3 rounded-xl bg-[#061B3A] text-white mb-1.5 flex items-center gap-3">
                        <UserAvatar
                          name={nurseName}
                          src={(user as any)?.avatar_url}
                          role="NURSE"
                          size="md"
                          className="ring-2 ring-[#F50078]/60 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-extrabold text-white truncate text-xs">{nurseName}</div>
                          <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-[#F50078] text-white text-[9px] font-black uppercase tracking-wider">
                            NURSE
                          </div>
                          <div className="text-[10.5px] text-white/70 truncate mt-1">{user?.email || 'nurse@hospital.com'}</div>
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
                      </div>

                      <div className="pt-1.5 mt-1.5 border-t border-[#061B3A]/10">
                        <button
                          type="button"
                          onClick={() => {
                            setShowProfileMenu(false)
                            logout()
                          }}
                          className="w-full px-3 py-2 text-left rounded-xl bg-[#FFF0F7] hover:bg-[#F50078] text-[#F50078] hover:text-white font-extrabold text-xs flex items-center gap-2.5 cursor-pointer transition-all"
                        >
                          <LogOut className="w-4 h-4 shrink-0" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </header>

          {/* Expandable Mobile Search Row */}
          {showMobileSearch && (
            <div className="md:hidden px-3.5 sm:px-6 py-2.5 bg-[#061B3A] border-b border-white/10 flex items-center gap-2 shrink-0">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#F50078] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  type="text"
                  placeholder="Search patient, bed, admission..."
                  autoFocus
                  className="w-full pl-9 pr-8 py-1.5 rounded-xl bg-white text-xs text-[#061B3A] font-semibold placeholder:text-[#061B3A]/45 focus:outline-none"
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#061B3A]/50 hover:text-[#F50078] cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button onClick={() => setShowMobileSearch(false)} className="text-xs font-bold text-white/80 hover:text-white px-2 py-1 cursor-pointer">
                Close
              </button>
            </div>
          )}

          {/* Main Dashboard Viewport */}
          <main className="flex-1 overflow-y-auto nurse-light-scroll p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1700px] w-full mx-auto">
            
            {/* ======================================================== */}
            {/* TAB 1: MAIN WARD DASHBOARD & OVERVIEW */}
            {/* (Only visible on the Dashboard / Overview tab) */}
            {/* ======================================================== */}
            {/* HOSPITAL-WIDE MESSAGING SYSTEM */}
            {activeTab === 'messages' && (
              <div className="space-y-4">
                <HospitalMessagingDashboard
                  portalRole="NURSE"
                  portalDepartment="Nursing"
                />
              </div>
            )}

            {activeTab === 'overview' && (
              <div className="space-y-6">

                {/* Premium Hero / Welcome Banner */}
                <AdminSpotlightCard
                  variant="white"
                  className="nurse-animate-enter rounded-3xl bg-white border border-[#061B3A]/10 shadow-[0_20px_50px_-24px_rgba(6,27,58,0.18)] overflow-hidden"
                  backdrop={
                    <>
                      {/* Left Signature Vertical Accent */}
                      <div
                        className="absolute inset-y-0 left-0 w-1.5"
                        style={{ background: 'linear-gradient(180deg, #061B3A 0%, #F50078 100%)' }}
                      />
                      {/* Soft Pink/White Radial Bloom */}
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            'radial-gradient(circle at 12% 18%, rgba(245, 0, 120, 0.08) 0%, transparent 45%), linear-gradient(115deg, #FFFFFF 0%, #FFFFFF 55%, #FFF0F7 100%)',
                        }}
                      />
                      {/* Hospital Exterior Right Image Blend */}
                      <div className="hidden md:block absolute inset-y-0 right-0 w-[44%] lg:w-[40%] overflow-hidden">
                        <img
                          src="/hospital_exterior.jpg"
                          alt="NAAFIC Specialist Hospital"
                          className="w-full h-full object-cover object-center opacity-90"
                        />
                        <div
                          className="absolute inset-0"
                          style={{
                            background:
                              'linear-gradient(90deg, #FFFFFF 0%, rgba(255,255,255,0.85) 22%, rgba(6,27,58,0.18) 100%)',
                          }}
                        />
                      </div>
                    </>
                  }
                >
                  <div className="p-5 sm:p-7 lg:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
                    <div className="max-w-xl space-y-2.5">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFF0F7] border border-[#F50078]/25 text-[11px] font-black uppercase tracking-[0.14em] text-[#F50078]">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Inpatient Nursing &amp; Ward Command</span>
                      </div>
                      <h2 className="text-xl sm:text-2xl lg:text-3xl font-black text-[#061B3A] tracking-tight leading-tight">
                        Welcome back, <span className="text-[#F50078]">{nurseName}</span>
                      </h2>
                      <p className="text-xs sm:text-sm text-[#061B3A]/70 font-medium leading-relaxed">
                        Coordinate bedside vital monitoring, medication administration (MAR), IV infusions, and shift handovers across{' '}
                        <span className="font-bold text-[#061B3A]">{selectedWard === 'ALL' ? 'all hospital wards' : selectedWard}</span>.
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap shrink-0">
                      <AdminMagneticButton
                        type="button"
                        onClick={() => fetchData()}
                        disabled={loading}
                        className="px-4 py-2.5 rounded-2xl bg-white hover:bg-[#F5F7FC] text-[#061B3A] font-bold text-xs shadow-sm border border-[#061B3A]/15 inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 text-[#F50078] ${loading ? 'animate-spin' : ''}`} />
                        <span>Refresh Ward</span>
                      </AdminMagneticButton>
                      <AdminMagneticButton
                        type="button"
                        onClick={() => {
                          setModalTargetPatient(patients[0] || null)
                          setShowVitalsModal(true)
                        }}
                        className="px-4 sm:px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white font-bold text-xs shadow-[0_12px_28px_-10px_rgba(245,0,120,0.65)] inline-flex items-center gap-2 cursor-pointer"
                      >
                        <HeartPulse className="w-3.5 h-3.5" />
                        <span>Record Vitals</span>
                      </AdminMagneticButton>
                    </div>
                  </div>
                </AdminSpotlightCard>

                {/* Top Critical Alert Warning Banner */}
                {criticalPatients.length > 0 && (
              <div
                style={{ background: 'linear-gradient(135deg, #F50078 0%, #C80062 55%, #061B3A 100%)' }}
                className="nurse-animate-enter text-white rounded-3xl p-5 shadow-[0_18px_40px_-14px_rgba(245,0,120,0.55)] border border-white/20 relative overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white border border-white/25 shrink-0">
                    <AlertTriangle className="w-6 h-6 animate-pulse text-white" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10.5px] font-black tracking-wider uppercase bg-white text-[#F50078] px-2.5 py-0.5 rounded-full shadow-sm">
                        CRITICAL PATIENT ALERT
                      </span>
                      <span className="text-xs font-bold text-white/90">
                        {criticalPatients.length} Patient{criticalPatients.length > 1 ? 's' : ''} Requiring Immediate Bedside Review
                      </span>
                    </div>
                    <div className="text-base font-black text-white mt-1">
                      {criticalPatients[0].patient_name} ({criticalPatients[0].ward_name} • Bed {criticalPatients[0].bed_no})
                    </div>
                    <div className="text-xs text-white/85 font-semibold mt-0.5">
                      Clinical Indication: {criticalPatients[0].reason}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 w-full md:w-auto">
                  <button
                    onClick={() => openPatientDossier(criticalPatients[0].patient_id)}
                    className="flex-1 md:flex-initial bg-white text-[#061B3A] hover:bg-[#FFF0F7] px-4 py-2.5 rounded-xl text-xs font-black shadow-md transition-all active:scale-95 cursor-pointer"
                  >
                    VIEW DOSSIER
                  </button>
                  <button
                    onClick={() => {
                      setModalTargetPatient(criticalPatients[0])
                      setShowNotifyDocModal(true)
                    }}
                    className="flex-1 md:flex-initial bg-[#061B3A]/75 hover:bg-[#061B3A] text-white border border-white/30 px-4 py-2.5 rounded-xl text-xs font-black transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Bell className="w-4 h-4 text-[#FF2A92]" />
                    <span>NOTIFY DOCTOR</span>
                  </button>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* 5 ALTERNATING DEEP NAVY & HOT PINK KPI STAT CARDS */}
            {/* ======================================================== */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4 nurse-animate-enter nurse-delay-1">

              {/* Card 1: MY PATIENTS (Deep Navy) */}
              <AdminSpotlightCard
                variant="navy"
                style={{ background: 'linear-gradient(135deg, #061B3A 0%, #09234B 58%, #0D2D5E 100%)' }}
                className="group rounded-3xl border border-white/10 shadow-[0_16px_36px_-16px_rgba(6,27,58,0.65)] text-white hover:-translate-y-1 transition-all duration-300"
                backdrop={
                  <svg className="absolute bottom-0 left-0 right-0 w-full h-16 opacity-20 pointer-events-none" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0,45 C70,15 140,75 215,30 C255,10 280,35 300,25 L300,80 L0,80 Z" fill="#F50078" />
                  </svg>
                }
              >
                <div className="p-5 h-full flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-white">
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-white/75">MY PATIENTS</span>
                      <div className="w-9 h-9 rounded-full bg-white/15 text-white border border-white/25 flex items-center justify-center group-hover:scale-110 transition-transform">
                        <Users className="w-4 h-4" strokeWidth={2.2} />
                      </div>
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-3xl font-black text-white tracking-tight">{dashboardStats.myPatientsCount}</span>
                      <span className="text-xs font-bold text-white/70">Admitted</span>
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-white/15 flex items-center justify-between text-[11px]">
                    <span className="text-white/65 font-semibold">Ward:</span>
                    <span className="text-[#FF2A92] font-bold truncate max-w-[115px]">
                      {selectedWard === 'ALL' ? 'Hospital-wide' : selectedWard}
                    </span>
                  </div>
                </div>
              </AdminSpotlightCard>

              {/* Card 2: MEDS DUE (MAR) (Hot Pink) */}
              <AdminSpotlightCard
                variant="pink"
                style={{ background: 'linear-gradient(135deg, #F50078 0%, #FF2A92 55%, #C80062 100%)' }}
                className="group rounded-3xl border border-white/15 shadow-[0_16px_36px_-16px_rgba(245,0,120,0.65)] text-white hover:-translate-y-1 transition-all duration-300"
                backdrop={
                  <svg className="absolute bottom-0 left-0 right-0 w-full h-16 opacity-20 pointer-events-none" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0,35 C75,70 150,10 225,45 C265,65 285,40 300,35 L300,80 L0,80 Z" fill="#FFFFFF" />
                  </svg>
                }
              >
                <div className="p-5 h-full flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-white">
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-white/85">MEDS DUE (MAR)</span>
                      <div className="w-9 h-9 rounded-full bg-white/20 text-white border border-white/30 flex items-center justify-center group-hover:scale-110 transition-transform">
                        <Pill className="w-4 h-4" strokeWidth={2.2} />
                      </div>
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-3xl font-black text-white tracking-tight">{dashboardStats.medicationsDueCount}</span>
                      <span className="text-xs font-bold text-white/85">Doses</span>
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-white/20 flex items-center justify-between text-[11px]">
                    <span className="text-white/80 font-semibold">Status:</span>
                    <span className="text-white font-bold">Pending Round</span>
                  </div>
                </div>
              </AdminSpotlightCard>

              {/* Card 3: VITALS DUE (Deep Navy) */}
              <AdminSpotlightCard
                variant="navy"
                style={{ background: 'linear-gradient(135deg, #061B3A 0%, #09234B 58%, #0D2D5E 100%)' }}
                className="group rounded-3xl border border-white/10 shadow-[0_16px_36px_-16px_rgba(6,27,58,0.65)] text-white hover:-translate-y-1 transition-all duration-300"
                backdrop={
                  <svg className="absolute bottom-0 left-0 right-0 w-full h-16 opacity-20 pointer-events-none" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0,50 C70,20 140,70 210,30 C250,10 280,35 300,20 L300,80 L0,80 Z" fill="#F50078" />
                  </svg>
                }
              >
                <div className="p-5 h-full flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-white">
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-white/75">VITALS DUE</span>
                      <div className="w-9 h-9 rounded-full bg-white/15 text-white border border-white/25 flex items-center justify-center group-hover:scale-110 transition-transform">
                        <HeartPulse className="w-4 h-4" strokeWidth={2.2} />
                      </div>
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-3xl font-black text-white tracking-tight">{dashboardStats.vitalsDueCount}</span>
                      <span className="text-xs font-bold text-white/70">Patients</span>
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-white/15 flex items-center justify-between text-[11px]">
                    <span className="text-white/65 font-semibold">Monitoring:</span>
                    <span className="text-[#FF2A92] font-bold">Temp &amp; SpO2</span>
                  </div>
                </div>
              </AdminSpotlightCard>

              {/* Card 4: CARE TASKS (Hot Pink) */}
              <AdminSpotlightCard
                variant="pink"
                style={{ background: 'linear-gradient(135deg, #F50078 0%, #FF2A92 55%, #C80062 100%)' }}
                className="group rounded-3xl border border-white/15 shadow-[0_16px_36px_-16px_rgba(245,0,120,0.65)] text-white hover:-translate-y-1 transition-all duration-300"
                backdrop={
                  <svg className="absolute bottom-0 left-0 right-0 w-full h-16 opacity-20 pointer-events-none" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0,40 C80,15 155,70 230,30 C265,15 285,35 300,28 L300,80 L0,80 Z" fill="#FFFFFF" />
                  </svg>
                }
              >
                <div className="p-5 h-full flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-white">
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-white/85">CARE TASKS</span>
                      <div className="w-9 h-9 rounded-full bg-white/20 text-white border border-white/30 flex items-center justify-center group-hover:scale-110 transition-transform">
                        <CheckSquare className="w-4 h-4" strokeWidth={2.2} />
                      </div>
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-3xl font-black text-white tracking-tight">{dashboardStats.pendingTasksCount}</span>
                      <span className="text-xs font-bold text-white/85">Tasks</span>
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-white/20 flex items-center justify-between text-[11px]">
                    <span className="text-white font-bold">{dashboardStats.urgentTasksCount} Urgent</span>
                    <span className="text-white/85 font-semibold">Pending</span>
                  </div>
                </div>
              </AdminSpotlightCard>

              {/* Card 5: BED OCCUPANCY (Deep Navy) */}
              <AdminSpotlightCard
                variant="navy"
                style={{ background: 'linear-gradient(135deg, #061B3A 0%, #09234B 58%, #0D2D5E 100%)' }}
                className="group rounded-3xl border border-white/10 shadow-[0_16px_36px_-16px_rgba(6,27,58,0.65)] text-white hover:-translate-y-1 transition-all duration-300 col-span-2 sm:col-span-1"
                backdrop={
                  <svg className="absolute bottom-0 left-0 right-0 w-full h-16 opacity-20 pointer-events-none" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0,45 C65,15 135,75 215,35 C255,15 280,35 300,25 L300,80 L0,80 Z" fill="#F50078" />
                  </svg>
                }
              >
                <div className="p-5 h-full flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-white">
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-white/75">BED OCCUPANCY</span>
                      <div className="w-9 h-9 rounded-full bg-white/15 text-white border border-white/25 flex items-center justify-center group-hover:scale-110 transition-transform">
                        <BedDouble className="w-4 h-4" strokeWidth={2.2} />
                      </div>
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-3xl font-black text-white tracking-tight">{dashboardStats.occupiedBeds}</span>
                      <span className="text-xs font-bold text-white/70">/ {dashboardStats.totalBeds} Inpatients</span>
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-white/15 flex items-center justify-between text-[11px]">
                    <span className="text-[#FF2A92] font-bold">{dashboardStats.availableBeds} Available</span>
                    <span className="text-white/70 font-semibold">Ready</span>
                  </div>
                </div>
              </AdminSpotlightCard>
            </div>

                {/* Clinical Ward Roster Card Grid */}
                <div className="nurse-animate-enter nurse-delay-2 bg-white rounded-3xl p-5 sm:p-6 border border-[#061B3A]/10 shadow-sm space-y-5">
                  <AdminTitleCard
                    compact
                    title="Inpatient Ward Roster & Clinical Monitoring"
                    subtitle="Real-time clinical indicators, latest vital signs, and bedside care actions"
                    badge={
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/25 uppercase tracking-wider">
                        Bedside Telemetry
                      </span>
                    }
                    actions={
                      <button
                        onClick={() => setActiveTab('patients')}
                        className="text-xs font-extrabold text-white bg-[#061B3A] hover:bg-[#F50078] px-3.5 py-1.5 rounded-xl transition-colors cursor-pointer"
                      >
                        All Inpatients ({patients.length}) →
                      </button>
                    }
                  />

                  {/* High-Elegance Patient Roster Cards (Navy / White / Hot Pink Theme) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {patients.map((p) => {
                      const isCritical = p.clinical_status === 'Critical'
                      const isAbnormal = p.clinical_status === 'Abnormal'
                      return (
                      <div
                        key={p.patient_id}
                        className={`rounded-3xl p-5 border-2 transition-all duration-300 hover:shadow-xl hover:-translate-y-1 relative flex flex-col justify-between overflow-hidden ${
                          isCritical
                            ? 'bg-[#FFF0F7] border-[#F50078] ring-2 ring-[#F50078]/20 shadow-lg'
                            : isAbnormal
                            ? 'bg-white border-[#F50078]/45 shadow-md'
                            : 'bg-[#F5F7FC] border-[#061B3A]/15 hover:border-[#061B3A]/40 shadow-sm'
                        }`}
                      >
                        <div>
                          {/* Top Card Header */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <UserAvatar
                                name={p.patient_name}
                                gender={p.gender}
                                role="PATIENT"
                                size="md"
                              />
                              <div className="min-w-0">
                                <h3
                                  className="text-sm font-black text-[#061B3A] hover:text-[#F50078] cursor-pointer transition-colors truncate"
                                  onClick={() => openPatientDossier(p.patient_id)}
                                >
                                  {p.patient_name}
                                </h3>
                                <div className="text-[11px] text-[#061B3A]/65 font-semibold mt-0.5">
                                  ID: <span className="font-bold text-[#061B3A]">{p.patient_id}</span> • {p.age} yrs ({p.gender})
                                </div>
                              </div>
                            </div>

                            {/* Status Badge */}
                            <span
                              className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase shadow-xs flex items-center gap-1 shrink-0 ${
                                isCritical
                                  ? 'bg-[#F50078] text-white animate-pulse'
                                  : isAbnormal
                                  ? 'bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/40'
                                  : 'bg-[#061B3A] text-white'
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${isCritical ? 'bg-white' : isAbnormal ? 'bg-[#F50078]' : 'bg-[#FF2A92]'}`} />
                              <span>{isCritical ? 'Critical' : isAbnormal ? 'Monitoring' : 'Stable'}</span>
                            </span>
                          </div>

                          {/* Ward and Bed Pill */}
                          <div className="mt-3.5 flex items-center gap-2 flex-wrap text-xs">
                            <span className="bg-[#061B3A] text-white font-black px-3 py-1 rounded-xl flex items-center gap-1.5 shadow-xs">
                              <BedDouble className="w-3.5 h-3.5 text-[#FF2A92]" />
                              <span>Bed {p.bed_no}</span>
                            </span>
                            <span className="bg-white text-[#061B3A] font-bold px-2.5 py-1 rounded-xl border border-[#061B3A]/15 shadow-2xs">
                              {p.ward_name}
                            </span>
                            <span className="bg-[#FFF0F7] text-[#F50078] font-black px-2.5 py-1 rounded-xl border border-[#F50078]/25 shadow-2xs">
                              Blood: {p.blood_group}
                            </span>
                          </div>

                          {/* Medical Diagnosis & Attending Doctor */}
                          <div className="mt-3.5 bg-white p-3 rounded-2xl border border-[#061B3A]/10 text-xs space-y-1.5 shadow-2xs">
                            <div className="text-[#061B3A]/85 font-medium leading-snug">
                              <span className="font-black text-[#061B3A]">Diagnosis (Dx):</span> {p.diagnosis}
                            </div>
                            <div className="text-[#061B3A]/65 text-[11px] font-semibold flex items-center gap-1.5">
                              <User className="w-3.5 h-3.5 text-[#F50078] shrink-0" />
                              <span>Attending:</span> <span className="text-[#061B3A] font-bold">{p.attending_doctor}</span>
                            </div>
                          </div>

                          {/* Vital Signs Grid */}
                          <div className="mt-3.5 bg-white rounded-2xl p-3.5 border border-[#061B3A]/10 shadow-2xs">
                            <div className="text-[10px] font-black uppercase text-[#061B3A]/60 tracking-wider mb-2.5 flex items-center justify-between">
                              <span>LATEST VITAL SIGNS</span>
                              <span className="text-[9px] text-[#F50078] font-black bg-[#FFF0F7] px-2 py-0.5 rounded-full border border-[#F50078]/25">Live Stream</span>
                            </div>

                            <div className="grid grid-cols-4 gap-2 text-center">
                              {/* BP */}
                              <div className="bg-[#F5F7FC] p-2 rounded-xl border border-[#061B3A]/10">
                                <div className="text-[9px] text-[#061B3A]/55 font-black uppercase">BP</div>
                                <div className="text-xs font-black text-[#061B3A] mt-0.5">{p.latest_vitals?.bp || '—'}</div>
                                <div className="text-[8px] text-[#061B3A]/45 font-bold">mmHg</div>
                              </div>

                              {/* SpO2 */}
                              <div className={`p-2 rounded-xl border ${
                                p.latest_vitals?.spo2 && parseInt(p.latest_vitals.spo2) < 92
                                  ? 'bg-[#FFF0F7] border-[#F50078]/40 text-[#F50078] font-black'
                                  : 'bg-[#F5F7FC] border-[#061B3A]/10 text-[#061B3A]'
                              }`}>
                                <div className="text-[9px] font-black uppercase">OXYGEN</div>
                                <div className="text-xs font-black mt-0.5">
                                  {p.latest_vitals?.spo2 ? `${p.latest_vitals.spo2}%` : '—'}
                                </div>
                                <div className="text-[8px] font-bold">SpO2</div>
                              </div>

                              {/* Temperature */}
                              <div className={`p-2 rounded-xl border ${
                                p.latest_vitals?.temperature && parseFloat(p.latest_vitals.temperature) > 101
                                  ? 'bg-[#FFF0F7] border-[#F50078]/40 text-[#F50078] font-black'
                                  : 'bg-[#F5F7FC] border-[#061B3A]/10 text-[#061B3A]'
                              }`}>
                                <div className="text-[9px] font-black uppercase">TEMP</div>
                                <div className="text-xs font-black mt-0.5">
                                  {p.latest_vitals?.temperature ? `${p.latest_vitals.temperature}°` : '—'}
                                </div>
                                <div className="text-[8px] font-bold">°F Fahrenheit</div>
                              </div>

                              {/* Pulse */}
                              <div className="bg-[#F5F7FC] p-2 rounded-xl border border-[#061B3A]/10">
                                <div className="text-[9px] text-[#061B3A]/55 font-black uppercase">PULSE</div>
                                <div className="text-xs font-black text-[#061B3A] mt-0.5">{p.latest_vitals?.pulse || '—'}</div>
                                <div className="text-[8px] text-[#061B3A]/45 font-bold">BPM</div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Card Footer Actions */}
                        <div className="mt-4 pt-3 border-t border-[#061B3A]/10 flex items-center justify-between gap-2 flex-wrap">
                          <button
                            onClick={() => openPatientDossier(p.patient_id)}
                            className="text-xs font-bold text-[#061B3A] hover:text-white flex items-center gap-1.5 cursor-pointer bg-white hover:bg-[#061B3A] border border-[#061B3A]/15 px-3 py-1.5 rounded-xl shadow-2xs transition-all"
                          >
                            <FileText className="w-3.5 h-3.5 text-[#F50078]" />
                            <span>Dossier</span>
                          </button>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                setModalTargetPatient(p)
                                setShowVitalsModal(true)
                              }}
                              title="Record Vitals"
                              className="bg-white hover:bg-[#061B3A] text-[#061B3A] hover:text-white border border-[#061B3A]/15 shadow-2xs px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                            >
                              <HeartPulse className="w-3.5 h-3.5 text-[#F50078]" />
                              <span>Vitals</span>
                            </button>
                            <button
                              onClick={() => {
                                const patientRx = prescriptions.find(rx => String(rx.patient_id) === String(p.patient_id))
                                setModalTargetPatient(p)
                                setSelectedPrescriptionForMar(patientRx || null)
                                setModalFormRoute(patientRx?.route || 'Oral')
                                setShowMarModal(true)
                              }}
                              title="Administer Med"
                              className="bg-white hover:bg-[#061B3A] text-[#061B3A] hover:text-white border border-[#061B3A]/15 shadow-2xs px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                            >
                              <Pill className="w-3.5 h-3.5 text-[#F50078]" />
                              <span>MAR</span>
                            </button>
                            <button
                              onClick={() => {
                                setModalTargetPatient(p)
                                setShowNotifyDocModal(true)
                              }}
                              title="Notify Doctor"
                              className="bg-[#FFF0F7] hover:bg-[#F50078] text-[#F50078] hover:text-white border border-[#F50078]/30 shadow-2xs px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                            >
                              <Bell className="w-3.5 h-3.5" />
                              <span>Alert</span>
                            </button>

                            <button
                              onClick={() => {
                                const patientRx = prescriptions.filter(rx => String(rx.patient_id) === String(p.patient_id))
                                const patientVitals = vitalsList.filter(v => String(v.patient_id) === String(p.patient_id))
                                const patientFluids = fluidBalances.filter(f => String(f.patient_id) === String(p.patient_id))
                                setPrintableRecordModal({
                                  type: 'FLOWSHEET',
                                  patient: {
                                    patient_id: p.patient_id,
                                    full_name: p.patient_name,
                                    age: p.age,
                                    gender: p.gender,
                                    blood_group: p.blood_group,
                                    allergies: p.allergies
                                  },
                                  admission: {
                                    ward_name: p.ward_name,
                                    bed_no: p.bed_no,
                                    attending_doctor: p.attending_doctor,
                                    diagnosis: p.diagnosis
                                  },
                                  vitalsHistory: patientVitals,
                                  fluidRecords: patientFluids,
                                  prescriptions: patientRx
                                })
                              }}
                              title="Print Bedside Vitals Flowsheet"
                              className="bg-white hover:bg-[#061B3A] text-[#061B3A] hover:text-white border border-[#061B3A]/15 shadow-2xs px-2 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                      )
                    })}
                  </div>
                </div>

                {/* Two Column: Live Tasks & Active IV Infusions */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Care Tasks Checklist */}
                  <div className="bg-white rounded-3xl p-6 border border-[#061B3A]/10 shadow-sm flex flex-col justify-between space-y-4">
                    <div className="space-y-4">
                      <AdminTitleCard
                        compact
                        title="Priority Care Tasks Checklist"
                        subtitle="Scheduled medications, vital checks, and dressing renewals"
                        actions={
                          <button
                            onClick={() => setShowTaskModal(true)}
                            className="text-xs font-bold text-white bg-[#F50078] hover:bg-[#C80062] px-3 py-1.5 rounded-xl transition-colors inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>New Task</span>
                          </button>
                        }
                      />

                      <div className="space-y-3">
                        {tasks.slice(0, 5).map((t) => (
                          <div
                            key={t.id}
                            className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-all ${
                              t.status === 'COMPLETED'
                                ? 'bg-[#F5F7FC] border-[#061B3A]/10 opacity-65'
                                : t.priority === 'CRITICAL'
                                ? 'bg-[#FFF0F7] border-[#F50078]/35'
                                : 'bg-white border-[#061B3A]/10 shadow-2xs'
                            }`}
                          >
                            <div className="flex items-center gap-3.5">
                              <button
                                onClick={() => handleTaskStatusToggle(t.id, t.status)}
                                className={`w-7 h-7 rounded-xl flex items-center justify-center text-sm font-black transition-all cursor-pointer shrink-0 ${
                                  t.status === 'COMPLETED'
                                    ? 'bg-[#061B3A] text-white'
                                    : 'border-2 border-[#061B3A]/25 hover:border-[#F50078]'
                                }`}
                              >
                                {t.status === 'COMPLETED' ? <CheckCircle2 className="w-4 h-4 text-[#FF2A92]" /> : ''}
                              </button>
                              <div>
                                <div
                                  className={`text-xs font-bold ${
                                    t.status === 'COMPLETED' ? 'line-through text-[#061B3A]/45' : 'text-[#061B3A]'
                                  }`}
                                >
                                  {t.title}
                                </div>
                                <div className="text-[11px] text-[#061B3A]/60 font-medium">
                                  {t.patient_name ? `Patient: ${t.patient_name} (${t.bed_no || 'Bed'})` : t.ward_name} • Due: {t.due_time}
                                </div>
                              </div>
                            </div>

                            <span
                              className={`text-[9.5px] font-black px-2.5 py-1 rounded-full uppercase shrink-0 ${
                                t.priority === 'CRITICAL'
                                  ? 'bg-[#F50078] text-white'
                                  : t.priority === 'HIGH'
                                  ? 'bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/30'
                                  : 'bg-[#F5F7FC] text-[#061B3A]/75 border border-[#061B3A]/15'
                              }`}
                            >
                              {t.priority}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={() => setActiveTab('tasks')}
                      className="w-full text-center text-xs font-extrabold text-[#061B3A] hover:text-white bg-[#F5F7FC] hover:bg-[#061B3A] py-2.5 rounded-xl border border-[#061B3A]/10 transition-colors cursor-pointer"
                    >
                      View All Care Tasks ({tasks.length}) →
                    </button>
                  </div>

                  {/* Active IV Infusions & Fluid Monitor */}
                  <div className="bg-white rounded-3xl p-6 border border-[#061B3A]/10 shadow-sm flex flex-col justify-between space-y-4">
                    <div className="space-y-4">
                      <AdminTitleCard
                        compact
                        title="Active IV Fluids & Infusions"
                        subtitle="Infusion rate, cannula site checks, and completion countdown"
                        actions={
                          <button
                            onClick={() => {
                              setModalTargetPatient(patients[0] || null)
                              setShowIvModal(true)
                            }}
                            className="text-xs font-bold text-white bg-[#061B3A] hover:bg-[#F50078] px-3 py-1.5 rounded-xl transition-colors inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Start IV</span>
                          </button>
                        }
                      />

                      <div className="space-y-3">
                        {ivList.slice(0, 4).map((iv) => (
                          <div key={iv.id} className="p-3.5 bg-[#F5F7FC] rounded-2xl border border-[#061B3A]/10 flex items-center justify-between gap-3">
                            <div>
                              <div className="text-xs font-black text-[#061B3A] flex items-center gap-2 flex-wrap">
                                <span>{iv.fluid_name}</span>
                                <span className="bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/25 text-[10px] px-2 py-0.5 rounded-md font-bold">
                                  {iv.volume_ml}ml @ {iv.rate_ml_hr}ml/hr
                                </span>
                              </div>
                              <div className="text-[11px] text-[#061B3A]/70 font-medium mt-1">
                                Patient: <span className="font-bold text-[#061B3A]">{getPatientName(iv.patient_id) || 'Inpatient'}</span> (ID: <span className="font-bold text-[#F50078]">{iv.patient_id}</span>) • Site: <span className="font-bold">{iv.iv_site}</span> ({iv.site_condition})
                              </div>
                              <div className="text-[10px] text-[#061B3A]/50 font-semibold mt-0.5">
                                Started: {iv.start_time} • Expected Completion: {iv.expected_completion || '6 Hours'}
                              </div>
                            </div>
                            <span className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase shrink-0 ${
                              iv.status === 'RUNNING' ? 'bg-[#F50078] text-white animate-pulse' : 'bg-[#061B3A] text-white'
                            }`}>
                              {iv.status === 'RUNNING' ? 'Running' : 'Completed'}
                            </span>
                          </div>
                        ))}
                        {ivList.length === 0 && (
                          <div className="text-center py-8 text-xs text-[#061B3A]/50 font-semibold bg-[#F5F7FC] rounded-2xl border border-dashed border-[#061B3A]/20">
                            No active IV infusions registered.
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => setActiveTab('iv')}
                      className="w-full text-center text-xs font-extrabold text-[#061B3A] hover:text-white bg-[#F5F7FC] hover:bg-[#061B3A] py-2.5 rounded-xl border border-[#061B3A]/10 transition-colors cursor-pointer"
                    >
                      Manage IV Fluids &amp; Balance →
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* ======================================================== */}
            {/* TAB 2: WARD PATIENT ROSTER (Table View) */}
            {/* ======================================================== */}
            {activeTab === 'patients' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-sm space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-3 pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-blue-50 text-[#0D4ED8] flex items-center justify-center text-xl font-black border border-blue-100 shadow-xs">
                      🏥
                    </div>
                    <div>
                      <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                        <span>Ward Inpatient Roster</span>
                        <span className="text-xs bg-blue-100/70 text-[#0D4ED8] px-2.5 py-0.5 rounded-full font-bold">
                          {patients.length} Inpatients Admitted
                        </span>
                      </h2>
                      <p className="text-xs text-slate-500 font-medium">Real-time inpatient census, bed occupancy, and bedside condition indicators</p>
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-slate-50/30">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-gradient-to-r from-slate-100 via-slate-50 to-slate-100 text-slate-700 font-black uppercase text-[10.5px] tracking-wider border-b border-slate-200">
                        <th className="py-3 px-3 sm:px-4">🛏️ Bed & Ward</th>
                        <th className="py-3 px-3 sm:px-4">👤 Inpatient Details</th>
                        <th className="hidden md:table-cell py-3 px-4">🩺 Diagnosis (Dx)</th>
                        <th className="hidden md:table-cell py-3 px-4">👨‍⚕️ Attending Doctor</th>
                        <th className="hidden md:table-cell py-3 px-4">📊 Latest Vitals</th>
                        <th className="hidden md:table-cell py-3 px-4">⚡ Clinical Status</th>
                        <th className="py-3 px-3 sm:px-4 text-right">⚙️ Bedside Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium bg-white">
                      {patients.map((p) => (
                        <tr key={p.patient_id} className="hover:bg-gradient-to-r hover:from-blue-50/40 hover:via-white hover:to-indigo-50/30 transition-all duration-200">
                          <td className="py-3.5 px-3 sm:px-4 align-middle">
                            <div className="font-black text-[11px] sm:text-xs bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-2.5 sm:px-3 py-1 rounded-xl inline-flex items-center gap-1.5 shadow-xs">
                              <span>🛏️</span>
                              <span>Bed {p.bed_no}</span>
                            </div>
                            <div className="text-[10px] sm:text-[11px] text-slate-500 font-bold mt-1 ml-0.5">{p.ward_name}</div>
                          </td>
                          <td className="py-3.5 px-3 sm:px-4 align-middle">
                            <div className="flex items-center gap-2 sm:gap-2.5">
                              <UserAvatar
                                name={p.patient_name}
                                gender={p.gender}
                                role="PATIENT"
                                size="sm"
                              />
                              <div>
                                <div
                                  className="font-black text-slate-900 text-xs sm:text-sm hover:text-[#0D4ED8] cursor-pointer transition-colors"
                                  onClick={() => openPatientDossier(p.patient_id)}
                                >
                                  {p.patient_name}
                                </div>
                                <div className="text-[10px] sm:text-[11px] text-slate-500 font-medium flex items-center gap-1.5 mt-0.5">
                                  <span className="font-mono font-bold text-slate-700">#{p.patient_id}</span>
                                  <span className="hidden sm:inline">•</span>
                                  <span className="hidden sm:inline">{p.age}y ({p.gender})</span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="hidden md:table-cell py-3.5 px-4 align-middle">
                            <div className="text-slate-800 font-bold text-xs max-w-xs">{p.diagnosis}</div>
                            {p.allergies && p.allergies !== 'None' && p.allergies !== 'NKDA' && (
                              <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 mt-0.5 inline-block">
                                ⚠️ {p.allergies}
                              </span>
                            )}
                          </td>
                          <td className="hidden md:table-cell py-3.5 px-4 align-middle">
                            <div className="text-slate-800 font-bold text-xs">{p.attending_doctor}</div>
                            <div className="text-[10px] text-slate-400 font-medium">Physician in Charge</div>
                          </td>
                          <td className="hidden md:table-cell py-3.5 px-4 align-middle">
                            {p.latest_vitals ? (
                              <div className="inline-flex items-center gap-2 text-[11px] font-bold bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-200 shadow-2xs">
                                <span className="text-slate-800">🫀 {p.latest_vitals.bp || '—'}</span>
                                <span className="text-slate-300">|</span>
                                <span className={p.latest_vitals.spo2 && parseInt(p.latest_vitals.spo2) < 92 ? 'text-rose-600 font-black' : 'text-emerald-700'}>
                                  🫁 {p.latest_vitals.spo2 || '—'}%
                                </span>
                                <span className="text-slate-300">|</span>
                                <span className="text-slate-700">🌡️ {p.latest_vitals.temperature || '—'}°F</span>
                              </div>
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">No vitals yet</span>
                            )}
                          </td>
                          <td className="hidden md:table-cell py-3.5 px-4 align-middle">
                            <span
                              className={`text-[10.5px] font-black px-3 py-1 rounded-full uppercase inline-flex items-center gap-1.5 shadow-xs border ${
                                p.clinical_status === 'Critical'
                                ? 'bg-rose-100 text-rose-800 border-rose-300 animate-pulse'
                                : p.clinical_status === 'Abnormal'
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              }`}
                            >
                              <span>{p.clinical_status === 'Critical' ? '🔴 Critical' : p.clinical_status === 'Abnormal' ? '🟡 Monitoring' : '🟢 Stable'}</span>
                            </span>
                          </td>
                          <td className="py-3.5 px-3 sm:px-4 align-middle text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => openPatientDossier(p.patient_id)}
                                className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white px-3 py-1.5 rounded-xl text-xs font-black shadow-xs transition-all active:scale-95 cursor-pointer flex items-center gap-1"
                              >
                                <span>📋</span>
                                <span>Dossier</span>
                              </button>
                              <button
                                onClick={() => {
                                  setModalTargetPatient(p)
                                  setShowVitalsModal(true)
                                }}
                                className="bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#0D4ED8] px-2.5 py-1.5 rounded-xl text-xs font-bold border border-slate-200 transition-all cursor-pointer flex items-center gap-1"
                              >
                                <span>❤️</span>
                                <span>+ Vitals</span>
                              </button>
                              <button
                                onClick={() => {
                                  const patientRx = prescriptions.filter(rx => String(rx.patient_id) === String(p.patient_id))
                                  const patientVitals = vitalsList.filter(v => String(v.patient_id) === String(p.patient_id))
                                  const patientFluids = fluidBalances.filter(f => String(f.patient_id) === String(p.patient_id))
                                  setPrintableRecordModal({
                                    type: 'FLOWSHEET',
                                    patient: {
                                      patient_id: p.patient_id,
                                      full_name: p.patient_name,
                                      age: p.age,
                                      gender: p.gender,
                                      blood_group: p.blood_group,
                                      allergies: p.allergies
                                    },
                                    admission: {
                                      ward_name: p.ward_name,
                                      bed_no: p.bed_no,
                                      attending_doctor: p.attending_doctor,
                                      diagnosis: p.diagnosis
                                    },
                                    vitalsHistory: patientVitals,
                                    fluidRecords: patientFluids,
                                    prescriptions: patientRx
                                  })
                                }}
                                className="bg-slate-100 hover:bg-slate-200 text-slate-700 p-1.5 rounded-xl text-xs font-bold border border-slate-200 transition-all cursor-pointer"
                                title="Print Bedside Vitals Flowsheet"
                              >
                                🖨️
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* TAB 3: VITAL SIGNS STATION (With Reference Guide) */}
            {/* ======================================================== */}
            {activeTab === 'vitals' && (
              <div className="space-y-5">
                {/* Clinical Reference Guide Banner for non-field users */}
                <div className="bg-gradient-to-r from-blue-50 via-sky-50 to-indigo-50 rounded-3xl p-5 border border-blue-200 shadow-sm">
                  <div className="text-xs font-black uppercase text-[#0D4ED8] tracking-wider mb-2 flex items-center gap-2">
                    <span>💡 Clinical Reference Guide & Normal Physiological Ranges</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 text-xs">
                    <div className="bg-white p-3 rounded-2xl border border-blue-100 shadow-sm">
                      <div className="font-black text-slate-900">SpO2 (Oxygen Level)</div>
                      <div className="text-emerald-700 font-bold mt-0.5">95% - 100% (Normal)</div>
                      <div className="text-rose-600 text-[10px] font-semibold">&lt; 90% is Critical</div>
                    </div>
                    <div className="bg-white p-3 rounded-2xl border border-blue-100 shadow-sm">
                      <div className="font-black text-slate-900">Blood Pressure (BP)</div>
                      <div className="text-emerald-700 font-bold mt-0.5">120/80 mmHg</div>
                      <div className="text-rose-600 text-[10px] font-semibold">&gt; 140/90 is Elevated</div>
                    </div>
                    <div className="bg-white p-3 rounded-2xl border border-blue-100 shadow-sm">
                      <div className="font-black text-slate-900">Temperature (Temp)</div>
                      <div className="text-emerald-700 font-bold mt-0.5">97.8°F - 99.1°F</div>
                      <div className="text-rose-600 text-[10px] font-semibold">&gt; 100.4°F is Fever</div>
                    </div>
                    <div className="bg-white p-3 rounded-2xl border border-blue-100 shadow-sm">
                      <div className="font-black text-slate-900">Heart Rate (Pulse)</div>
                      <div className="text-emerald-700 font-bold mt-0.5">60 - 100 bpm</div>
                      <div className="text-slate-500 text-[10px] font-semibold">Normal resting rate</div>
                    </div>
                    <div className="bg-white p-3 rounded-2xl border border-blue-100 shadow-sm sm:col-span-2 md:col-span-1">
                      <div className="font-black text-slate-900">Blood Glucose</div>
                      <div className="text-emerald-700 font-bold mt-0.5">70 - 140 mg/dL</div>
                      <div className="text-rose-600 text-[10px] font-semibold">&gt; 200 is Hyperglycemic</div>
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200/90 shadow-sm space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-3 pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center text-xl font-black border border-sky-100 shadow-xs shrink-0">
                        📊
                      </div>
                      <div>
                        <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                          <span>Vital Signs Station</span>
                          <span className="text-xs bg-sky-100/70 text-sky-800 px-2.5 py-0.5 rounded-full font-bold">
                            {vitalsList.length} Flowsheet Logs
                          </span>
                        </h2>
                        <p className="text-xs text-slate-500 font-medium">Historical vital signs registry, automated alert thresholds, and critical patient flags</p>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setModalTargetPatient(patients[0] || null)
                        setShowVitalsModal(true)
                      }}
                      className="w-full sm:w-auto bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-700 hover:to-blue-700 text-white px-4 py-2.5 sm:py-2 rounded-xl text-xs font-black shadow-xs transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <span>+</span>
                      <span>Record New Vitals</span>
                    </button>
                  </div>

                  {/* Desktop & Tablet Horizontally Scrollable Table */}
                  <div className="hidden sm:block overflow-x-auto rounded-2xl border border-slate-200/80 bg-slate-50/30">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-gradient-to-r from-slate-100 via-slate-50 to-slate-100 text-slate-700 font-black uppercase text-[10px] tracking-wider border-b border-slate-200">
                          <th className="py-3 px-3.5">🕒 Time</th>
                          <th className="py-3 px-3.5">👤 Patient</th>
                          <th className="py-3 px-3.5">🫀 BP (mmHg)</th>
                          <th className="py-3 px-3.5">🌡️ Temp</th>
                          <th className="py-3 px-3.5">💓 Pulse</th>
                          <th className="py-3 px-3.5">🫁 SpO2</th>
                          <th className="py-3 px-3.5">💨 Resp</th>
                          <th className="py-3 px-3.5">🩸 Glucose</th>
                          <th className="py-3 px-3.5">⚡ Status</th>
                          <th className="py-3 px-3.5">👩‍⚕️ Nurse</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium bg-white">
                        {vitalsList.map((v) => (
                          <tr key={v.id} className="hover:bg-gradient-to-r hover:from-sky-50/40 hover:via-white hover:to-blue-50/30 transition-all duration-200">
                            <td className="py-3 px-3.5 text-slate-500 text-[11px] whitespace-nowrap">
                              <span className="font-bold text-slate-700">{new Date(v.created_at).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}</span>
                              <span className="text-slate-400 block text-[10px]">{new Date(v.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>
                            </td>
                            <td className="py-3 px-3.5">
                              <div className="font-bold text-slate-900 text-xs">{getPatientName(v.patient_id) || 'Inpatient'}</div>
                              <div className="text-[10px] text-[#0D4ED8] font-mono font-bold">#{v.patient_id}</div>
                            </td>
                            <td className="py-3 px-3.5">
                              <span className="font-black text-slate-900 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200">
                                {v.bp || '—'}
                              </span>
                            </td>
                            <td className="py-3 px-3.5">
                              <span className={`font-bold ${v.temperature && parseFloat(v.temperature) > 100.4 ? 'text-rose-600 font-black' : 'text-slate-800'}`}>
                                {v.temperature ? `${v.temperature}°F` : '—'}
                              </span>
                            </td>
                            <td className="py-3 px-3.5 font-bold text-slate-800">{v.pulse ? `${v.pulse} bpm` : '—'}</td>
                            <td className="py-3 px-3.5">
                              <span className={`px-2 py-0.5 rounded-md font-black text-xs ${
                                v.spo2 && parseInt(v.spo2) < 92
                                  ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              }`}>
                                {v.spo2 ? `${v.spo2}%` : '—'}
                              </span>
                            </td>
                            <td className="py-3 px-3.5 font-bold text-slate-700">{v.resp_rate ? `${v.resp_rate}/m` : '—'}</td>
                            <td className="py-3 px-3.5 font-bold text-slate-700">{v.blood_sugar ? `${v.blood_sugar} mg/dL` : '—'}</td>
                            <td className="py-3 px-3.5">
                              <span
                                className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase inline-flex items-center gap-1 border ${
                                  v.status === 'CRITICAL'
                                    ? 'bg-rose-100 text-rose-800 border-rose-300 animate-pulse'
                                    : v.status === 'ABNORMAL'
                                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                                    : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                }`}
                              >
                                <span>{v.status === 'CRITICAL' ? '🔴 Critical' : v.status === 'ABNORMAL' ? '🟡 Abnormal' : '🟢 Normal'}</span>
                              </span>
                            </td>
                            <td className="py-3 px-3.5 text-slate-600 text-[11px] font-semibold">{v.recorded_by}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {vitalsList.length === 0 && (
                      <div className="text-center py-8 text-xs font-bold text-slate-400">
                        No vital signs recorded yet.
                      </div>
                    )}
                  </div>

                  {/* Mobile Responsive Patient Vitals Cards */}
                  <div className="sm:hidden space-y-3">
                    {vitalsList.map((v) => (
                      <div key={v.id} className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs space-y-3">
                        <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
                          <div>
                            <div className="font-black text-slate-900 text-sm">
                              {getPatientName(v.patient_id) || 'Inpatient'}
                            </div>
                            <div className="text-[11px] text-[#0D4ED8] font-mono font-bold">
                              Patient #{v.patient_id}
                            </div>
                          </div>
                          <div className="text-right">
                            <span className="text-[11px] font-bold text-slate-700 block">
                              {new Date(v.created_at).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {new Date(v.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        </div>

                        {/* 3-column Vital Metric Chips */}
                        <div className="grid grid-cols-3 gap-2 text-center text-xs">
                          <div className="bg-slate-50 p-2 rounded-xl border border-slate-200/60">
                            <div className="text-[9px] font-black uppercase text-slate-500">BP</div>
                            <div className="font-black text-slate-900 text-xs mt-0.5">{v.bp || '—'}</div>
                            <div className="text-[8px] text-slate-400 font-semibold">mmHg</div>
                          </div>

                          <div className={`p-2 rounded-xl border ${
                            v.temperature && parseFloat(v.temperature) > 100.4
                              ? 'bg-rose-50 border-rose-200 text-rose-700'
                              : 'bg-slate-50 border-slate-200/60 text-slate-900'
                          }`}>
                            <div className="text-[9px] font-black uppercase">TEMP</div>
                            <div className="font-black text-xs mt-0.5">{v.temperature ? `${v.temperature}°F` : '—'}</div>
                            <div className="text-[8px] opacity-75 font-semibold">Fahrenheit</div>
                          </div>

                          <div className="bg-slate-50 p-2 rounded-xl border border-slate-200/60">
                            <div className="text-[9px] font-black uppercase text-slate-500">PULSE</div>
                            <div className="font-black text-slate-900 text-xs mt-0.5">{v.pulse ? `${v.pulse}` : '—'}</div>
                            <div className="text-[8px] text-slate-400 font-semibold">BPM</div>
                          </div>

                          <div className={`p-2 rounded-xl border ${
                            v.spo2 && parseInt(v.spo2) < 92
                              ? 'bg-rose-100 text-rose-800 border-rose-300'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          }`}>
                            <div className="text-[9px] font-black uppercase">SPO2</div>
                            <div className="font-black text-xs mt-0.5">{v.spo2 ? `${v.spo2}%` : '—'}</div>
                            <div className="text-[8px] opacity-75 font-semibold">Oxygen</div>
                          </div>

                          <div className="bg-slate-50 p-2 rounded-xl border border-slate-200/60">
                            <div className="text-[9px] font-black uppercase text-slate-500">RESP</div>
                            <div className="font-black text-slate-900 text-xs mt-0.5">{v.resp_rate ? `${v.resp_rate}/m` : '—'}</div>
                            <div className="text-[8px] text-slate-400 font-semibold">Rate</div>
                          </div>

                          <div className="bg-slate-50 p-2 rounded-xl border border-slate-200/60">
                            <div className="text-[9px] font-black uppercase text-slate-500">GLUCOSE</div>
                            <div className="font-black text-slate-900 text-xs mt-0.5">{v.blood_sugar ? `${v.blood_sugar}` : '—'}</div>
                            <div className="text-[8px] text-slate-400 font-semibold">mg/dL</div>
                          </div>
                        </div>

                        {/* Status and Nurse Footer */}
                        <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-xs">
                          <span
                            className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase inline-flex items-center gap-1 border ${
                              v.status === 'CRITICAL'
                                ? 'bg-rose-100 text-rose-800 border-rose-300'
                                : v.status === 'ABNORMAL'
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            }`}
                          >
                            <span>{v.status === 'CRITICAL' ? '🔴 Critical' : v.status === 'ABNORMAL' ? '🟡 Abnormal' : '🟢 Normal'}</span>
                          </span>
                          <span className="text-[11px] text-slate-500 font-semibold">
                            👩‍⚕️ {v.recorded_by}
                          </span>
                        </div>
                      </div>
                    ))}

                    {vitalsList.length === 0 && (
                      <div className="text-center py-8 text-xs font-bold text-slate-400">
                        No vital signs recorded yet.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* TAB 4: MEDICATION ADMINISTRATION (MAR) */}
            {/* ======================================================== */}
            {activeTab === 'mar' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-5">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900">
                      Medication Administration Record (MAR)
                    </h2>
                    <p className="text-xs text-slate-500 font-medium">
                      5 Rights Safety Verification: Right Patient • Right Drug • Right Dose • Right Route • Right Time
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setModalTargetPatient(patients[0] || null)
                      setShowMarModal(true)
                    }}
                    className="bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-black hover:bg-indigo-700 shadow-sm"
                  >
                    + Administer Scheduled Dose
                  </button>
                </div>

                {/* Active Prescriptions Table */}
                {(() => {
                  const shiftInfo = getCurrentShiftInfo(currentTickerTime)

                  const categorized = prescriptions.map(rx => {
                    const timing = calculateMedicationTiming(rx, marRecords, currentTickerTime)
                    return { rx, timing }
                  })

                  const dueRx = categorized.filter(c => c.timing.canAdminister)
                  const cooldownRx = categorized.filter(c => c.timing.status === 'COOLDOWN')
                  const lockedRx = categorized.filter(c => c.timing.status === 'LOCKED_DAY' || c.timing.status === 'LOCKED_NIGHT')

                  const displayedList = marRxFilter === 'PENDING'
                    ? dueRx
                    : marRxFilter === 'GIVEN'
                    ? cooldownRx
                    : marRxFilter === 'LOCKED'
                    ? lockedRx
                    : categorized

                  return (
                    <div className="space-y-3">
                      {/* Compact Header & Shift Indicator */}
                      <div className="flex items-center justify-between flex-wrap gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-200">
                        <div className="flex items-center gap-2.5">
                          <span className="text-sm font-black text-slate-900">Medication Administration (MAR)</span>
                          <span className={`px-2.5 py-0.5 rounded-lg text-xs font-black border ${
                            shiftInfo.currentShift === 'DAY'
                              ? 'bg-amber-100 text-amber-900 border-amber-300'
                              : 'bg-indigo-100 text-indigo-900 border-indigo-300'
                          }`}>
                            {shiftInfo.currentShift === 'DAY' ? '☀️ Day Shift (06:00 - 18:00)' : '🌙 Night Shift (18:00 - 06:00)'}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                          <span>🕒</span>
                          <span className="font-mono text-slate-700">{headerTimeString || currentTickerTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      </div>

                      {/* Clean Filter Tabs */}
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
                          <button
                            type="button"
                            onClick={() => setMarRxFilter('PENDING')}
                            className={`px-3 py-1.5 rounded-lg font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                              marRxFilter === 'PENDING'
                                ? 'bg-indigo-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <span>🟢 Due Now</span>
                            <span className={`text-[10px] px-1.5 py-0.2 rounded-md ${marRxFilter === 'PENDING' ? 'bg-indigo-800 text-white' : 'bg-slate-200 text-slate-700'}`}>
                              {dueRx.length}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setMarRxFilter('GIVEN')}
                            className={`px-3 py-1.5 rounded-lg font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                              marRxFilter === 'GIVEN'
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <span>⏱️ Cooldown</span>
                            <span className={`text-[10px] px-1.5 py-0.2 rounded-md ${marRxFilter === 'GIVEN' ? 'bg-emerald-800 text-white' : 'bg-slate-200 text-slate-700'}`}>
                              {cooldownRx.length}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setMarRxFilter('LOCKED')}
                            className={`px-3 py-1.5 rounded-lg font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                              marRxFilter === 'LOCKED'
                                ? 'bg-amber-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <span>🔒 Shift Locked</span>
                            <span className={`text-[10px] px-1.5 py-0.2 rounded-md ${marRxFilter === 'LOCKED' ? 'bg-amber-800 text-white' : 'bg-slate-200 text-slate-700'}`}>
                              {lockedRx.length}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setMarRxFilter('ALL')}
                            className={`px-3 py-1.5 rounded-lg font-black transition-all cursor-pointer ${
                              marRxFilter === 'ALL'
                                ? 'bg-slate-800 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            All ({prescriptions.length})
                          </button>
                        </div>
                      </div>

                      {/* Simplified MAR Table */}
                      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-100/70 text-slate-700 font-black uppercase text-[10px] tracking-wider border-b border-slate-200">
                              <th className="py-2.5 px-3 sm:px-3.5">Patient</th>
                              <th className="py-2.5 px-3 sm:px-3.5">Medication &amp; Dose</th>
                              <th className="hidden md:table-cell py-2.5 px-3.5">Schedule</th>
                              <th className="hidden md:table-cell py-2.5 px-3.5">Status</th>
                              <th className="py-2.5 px-3 sm:px-3.5 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium">
                            {displayedList.map(({ rx, timing }) => {
                              const isDue = timing.canAdminister
                              const isCooldown = timing.status === 'COOLDOWN'
                              const isLockedDay = timing.status === 'LOCKED_DAY'
                              const isLockedNight = timing.status === 'LOCKED_NIGHT'

                              return (
                                <tr key={rx.id} className="hover:bg-slate-50 transition-colors">
                                  <td className="py-3 px-3 sm:px-3.5 align-middle">
                                    <div className="font-bold text-slate-900 text-xs sm:text-sm">{rx.patient_name || getPatientName(rx.patient_id)}</div>
                                    <div className="text-[10px] text-slate-400 font-mono">ID: #{rx.patient_id}</div>
                                  </td>

                                  <td className="py-3 px-3 sm:px-3.5 align-middle">
                                    <div className="font-bold text-indigo-950 flex items-center gap-1 text-xs">
                                      <span>💊</span>
                                      <span>{rx.medication}</span>
                                    </div>
                                    <div className="text-[10px] sm:text-[11px] text-slate-500 font-semibold mt-0.5">
                                      {rx.dosage} • {rx.route || 'Oral'}
                                    </div>
                                  </td>

                                  <td className="hidden md:table-cell py-3 px-3.5 align-middle">
                                    <div className="font-bold text-slate-800">{rx.frequency}</div>
                                    {timing.isNightOnly ? (
                                      <span className="text-[10px] font-bold text-indigo-700">🌙 Night Only</span>
                                    ) : timing.isDayOnly ? (
                                      <span className="text-[10px] font-bold text-amber-700">☀️ Day Only</span>
                                    ) : (
                                      <span className="text-[10px] font-bold text-slate-500">⏱️ {timing.intervalHours}h Interval</span>
                                    )}
                                  </td>

                                  <td className="hidden md:table-cell py-3 px-3.5 align-middle">
                                    {isDue && (
                                      <span className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-800 border border-emerald-300 px-2.5 py-1 rounded-lg font-black text-[11px]">
                                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                        <span>🟢 Ready / Due</span>
                                      </span>
                                    )}

                                    {isCooldown && (
                                      <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 border border-slate-300 px-2.5 py-1 rounded-lg font-bold text-[11px]">
                                        <span>⏱️</span>
                                        <span>Next in {timing.remainingHours}h {timing.remainingMinutes}m</span>
                                      </span>
                                    )}

                                    {isLockedDay && (
                                      <span className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-800 border border-indigo-200 px-2.5 py-1 rounded-lg font-bold text-[11px]">
                                        <span>🌙</span>
                                        <span>Opens at 18:00</span>
                                      </span>
                                    )}

                                    {isLockedNight && (
                                      <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-1 rounded-lg font-bold text-[11px]">
                                        <span>☀️</span>
                                        <span>Opens at 06:00 AM</span>
                                      </span>
                                    )}
                                  </td>

                                  <td className="py-3 px-3.5 text-right align-middle">
                                    {isDue ? (
                                      <button
                                        onClick={() => {
                                          const target = patients.find(p => String(p.patient_id) === String(rx.patient_id)) || { patient_id: rx.patient_id, patient_name: rx.patient_name }
                                          setModalTargetPatient(target)
                                          setSelectedPrescriptionForMar(rx)
                                          setModalFormRoute(rx.route || 'Oral')
                                          setShowMarModal(true)
                                        }}
                                        className="bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-black shadow-xs transition-all flex items-center gap-1.5 ml-auto cursor-pointer"
                                      >
                                        <span>💊</span>
                                        <span>Give Dose</span>
                                      </button>
                                    ) : isCooldown ? (
                                      <button
                                        disabled
                                        title={`Dose in cooldown. Next dose in ${timing.remainingHours}h ${timing.remainingMinutes}m`}
                                        className="bg-slate-100 text-slate-400 border border-slate-200 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 ml-auto cursor-not-allowed"
                                      >
                                        <span>🔒</span>
                                        <span>Cooldown</span>
                                      </button>
                                    ) : (
                                      <button
                                        disabled
                                        title="Shift locked. Not allowed outside scheduled shift window."
                                        className="bg-slate-100 text-slate-400 border border-slate-200 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 ml-auto cursor-not-allowed"
                                      >
                                        <span>🔒</span>
                                        <span>Locked</span>
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>

                        {displayedList.length === 0 && (
                          <div className="text-center py-6 px-4 text-xs font-bold text-slate-500">
                            {marRxFilter === 'PENDING'
                              ? '✓ No doses due right now. Doses will appear as due when their scheduled interval completes.'
                              : 'No prescriptions in this view.'}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })()}

                {/* Past MAR Administration Logs */}
                <div className="pt-4 space-y-3 border-t border-slate-100">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h3 className="text-xs font-black uppercase text-slate-700 tracking-wider flex items-center gap-2">
                      <span>MAR Administration History &amp; Audit Trail</span>
                      <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-bold">
                        {marRecords.length} Doses Logged
                      </span>
                    </h3>
                  </div>

                  <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-slate-50/30">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-gradient-to-r from-slate-100 via-slate-50 to-slate-100 text-slate-700 font-black uppercase text-[10px] tracking-wider border-b border-slate-200">
                          <th className="py-2.5 px-3 sm:px-3.5">🕒 Time</th>
                          <th className="py-2.5 px-3 sm:px-3.5">👤 Patient</th>
                          <th className="py-2.5 px-3 sm:px-3.5">💊 Medication</th>
                          <th className="hidden md:table-cell py-2.5 px-3.5">💉 Dose &amp; Route</th>
                          <th className="hidden md:table-cell py-2.5 px-3.5">⚡ Status</th>
                          <th className="hidden md:table-cell py-2.5 px-3.5">📝 Clinical Note</th>
                          <th className="hidden md:table-cell py-2.5 px-3.5">👩‍⚕️ Nurse</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium bg-white">
                        {marRecords.map((m) => (
                          <tr key={m.id} className="hover:bg-gradient-to-r hover:from-indigo-50/30 hover:via-white hover:to-slate-50 transition-all duration-150">
                            <td className="py-3 px-3 sm:px-3.5 text-slate-500 text-[10px] sm:text-[11px] whitespace-nowrap">
                              <span className="font-bold text-slate-700">{new Date(m.created_at).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}</span>
                              <span className="text-slate-400 block text-[10px]">{m.administered_time}</span>
                            </td>
                            <td className="py-3 px-3 sm:px-3.5">
                              <div className="font-bold text-slate-900 text-xs sm:text-sm">{getPatientName(m.patient_id) || 'Inpatient'}</div>
                              <div className="text-[10px] text-indigo-700 font-mono font-bold">#{m.patient_id}</div>
                            </td>
                            <td className="py-3 px-3 sm:px-3.5 font-black text-slate-900 text-xs">{m.medicine_name}</td>
                            <td className="hidden md:table-cell py-3 px-3.5 font-bold text-slate-700">
                              <span className="bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200 text-[11px]">
                                {m.dosage} ({m.route})
                              </span>
                            </td>
                            <td className="hidden md:table-cell py-3 px-3.5">
                              <span
                                className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase inline-flex items-center gap-1 border ${
                                  m.status === 'GIVEN'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : m.status === 'REFUSED'
                                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                                    : 'bg-rose-50 text-rose-800 border-rose-200'
                                }`}
                              >
                                <span>{m.status === 'GIVEN' ? '✓ Given' : m.status === 'REFUSED' ? 'Refused' : 'Not Given'}</span>
                              </span>
                            </td>
                            <td className="hidden md:table-cell py-3 px-3.5 text-slate-600 text-[11px]">{m.reason_not_given || m.notes || '—'}</td>
                            <td className="hidden md:table-cell py-3 px-3.5 text-slate-700 font-bold text-xs">{m.nurse_name}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {marRecords.length === 0 && (
                      <div className="text-center py-6 text-xs font-bold text-slate-400">
                        No medication administration records logged yet.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* TAB 5: IV & FLUID MONITORING */}
            {/* ======================================================== */}
            {activeTab === 'iv' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900">IV & Infusion Monitoring</h2>
                    <p className="text-xs text-slate-500 font-medium">IV fluid volumes, infusion rates, cannula site checks, and expected completion times</p>
                  </div>
                  <button
                    onClick={() => {
                      setModalTargetPatient(patients[0] || null)
                      setShowIvModal(true)
                    }}
                    className="bg-cyan-600 text-white px-4 py-2 rounded-xl text-xs font-black hover:bg-cyan-700 shadow-sm"
                  >
                    + Start New IV Infusion
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {ivList.map((iv) => (
                    <div key={iv.id} className="bg-gradient-to-b from-cyan-50/40 via-white to-cyan-50/20 rounded-3xl p-5 border border-cyan-200 flex flex-col justify-between shadow-sm">
                      <div>
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-slate-900 bg-white px-2.5 py-1 rounded-xl border border-cyan-200 shadow-sm">
                              {getPatientName(iv.patient_id) || 'Inpatient'}
                            </span>
                            <span className="text-[11px] font-bold text-cyan-800 bg-cyan-100/70 px-2 py-0.5 rounded-lg">
                              ID: {iv.patient_id}
                            </span>
                          </div>
                          <span className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase ${
                            iv.status === 'RUNNING' ? 'bg-cyan-100 text-cyan-900 border border-cyan-300 animate-pulse' : 'bg-slate-100 text-slate-700'
                          }`}>
                            {iv.status === 'RUNNING' ? 'Running' : 'Completed'}
                          </span>
                        </div>
                        <div className="text-base font-black text-slate-900 mt-3">{iv.fluid_name}</div>
                        <div className="text-xs text-slate-700 font-semibold mt-1">
                          Volume: <span className="font-bold">{iv.volume_ml}ml</span> • Infusion Rate: <span className="font-bold">{iv.rate_ml_hr}ml/hr</span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-medium mt-1">
                          Start Time: {iv.start_time} • Expected End: {iv.expected_completion || '6 Hours'}
                        </div>
                        <div className="text-xs text-slate-700 bg-white p-3 rounded-2xl border border-cyan-100 mt-3 font-medium">
                          <span className="font-bold text-slate-900">Cannula Site:</span> {iv.iv_site} • <span className="font-bold text-slate-900">Condition:</span> {iv.site_condition}
                        </div>
                      </div>

                      {iv.status === 'RUNNING' && (
                        <div className="mt-4 pt-3 border-t border-cyan-200 flex justify-end gap-2">
                          <button
                            onClick={async () => {
                              await nurseFetch('/api/v1/nurse/iv', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  id: iv.id,
                                  status: 'COMPLETED',
                                  actual_completion: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
                                  nurse_name: user?.full_name || user?.name || 'Staff Nurse'
                                })
                              })
                              showToast('IV marked as COMPLETED')
                              fetchData()
                            }}
                            className="bg-emerald-600 text-white px-3.5 py-1.5 rounded-xl text-xs font-black hover:bg-emerald-700 shadow-sm"
                          >
                            ✓ Mark Completed
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* TAB 6: INTAKE & OUTPUT (Fluid Balance) */}
            {/* ======================================================== */}
            {activeTab === 'io' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-5">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900">Intake & Output (Fluid Balance Tracker)</h2>
                    <p className="text-xs text-slate-500 font-medium">Hourly fluid balance tracking: Oral & IV fluid intake vs. urine and drain output</p>
                  </div>
                  <button
                    onClick={() => {
                      setModalTargetPatient(patients[0] || null)
                      setShowIoModal(true)
                    }}
                    className="bg-emerald-600 text-white px-4 py-2 rounded-xl text-xs font-black hover:bg-emerald-700 shadow-sm"
                  >
                    + Record I&O Balance
                  </button>
                </div>

                {/* Cumulative Balance Summary Strip */}
                <div className="grid grid-cols-3 gap-4 bg-gradient-to-r from-cyan-50 via-slate-50 to-emerald-50 rounded-3xl p-5 border border-slate-200 text-center">
                  <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-sm">
                    <div className="text-[10px] font-black uppercase text-slate-500">TOTAL INTAKE</div>
                    <div className="text-2xl font-black text-cyan-600 mt-1">+{fluidSummary.totalIntake} ml</div>
                    <div className="text-[10px] text-slate-400 font-semibold">Oral & IV Fluids</div>
                  </div>
                  <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-sm">
                    <div className="text-[10px] font-black uppercase text-slate-500">TOTAL OUTPUT</div>
                    <div className="text-2xl font-black text-amber-600 mt-1">-{fluidSummary.totalOutput} ml</div>
                    <div className="text-[10px] text-slate-400 font-semibold">Urine & Drains</div>
                  </div>
                  <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-sm">
                    <div className="text-[10px] font-black uppercase text-slate-500">NET FLUID BALANCE</div>
                    <div className={`text-2xl font-black mt-1 ${fluidSummary.netBalance >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {fluidSummary.netBalance >= 0 ? `+${fluidSummary.netBalance}` : fluidSummary.netBalance} ml
                    </div>
                    <div className="text-[10px] text-slate-400 font-semibold">Overall Balance</div>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-slate-50/30">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-gradient-to-r from-slate-100 via-slate-50 to-slate-100 text-slate-700 font-black uppercase text-[10px] tracking-wider border-b border-slate-200">
                        <th className="py-2.5 px-3 sm:px-3.5">🕒 Time</th>
                        <th className="py-2.5 px-3 sm:px-3.5">👤 Patient</th>
                        <th className="hidden md:table-cell py-2.5 px-3.5">🥤 Oral In</th>
                        <th className="hidden md:table-cell py-2.5 px-3.5">💧 IV In</th>
                        <th className="hidden md:table-cell py-2.5 px-3.5">📈 Total Intake</th>
                        <th className="hidden md:table-cell py-2.5 px-3.5">🚽 Urine Out</th>
                        <th className="hidden md:table-cell py-2.5 px-3.5">🧪 Drain/Vomit</th>
                        <th className="hidden md:table-cell py-2.5 px-3.5">📉 Total Output</th>
                        <th className="py-2.5 px-3 sm:px-3.5">⚖️ Net Balance</th>
                        <th className="hidden md:table-cell py-2.5 px-3.5">👩‍⚕️ Nurse</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium bg-white">
                      {fluidBalances.map((f) => (
                        <tr key={f.id} className="hover:bg-gradient-to-r hover:from-teal-50/30 hover:via-white hover:to-emerald-50/30 transition-all duration-150">
                          <td className="py-3 px-3 sm:px-3.5 text-slate-500 font-medium whitespace-nowrap text-[10px] sm:text-[11px]">
                            <span className="font-bold text-slate-700">{f.record_date}</span>
                            <span className="text-slate-400 block text-[10px]">{f.record_time}</span>
                          </td>
                          <td className="py-3 px-3 sm:px-3.5">
                            <div className="font-bold text-slate-900 text-xs sm:text-sm">{getPatientName(f.patient_id) || 'Inpatient'}</div>
                            <div className="text-[10px] text-teal-700 font-mono font-bold">#{f.patient_id}</div>
                          </td>
                          <td className="hidden md:table-cell py-3 px-3.5 font-semibold text-slate-700">{f.oral_in} ml</td>
                          <td className="hidden md:table-cell py-3 px-3.5 font-semibold text-slate-700">{f.iv_in} ml</td>
                          <td className="hidden md:table-cell py-3 px-3.5 font-black text-cyan-700 bg-cyan-50/50">+{f.total_intake} ml</td>
                          <td className="hidden md:table-cell py-3 px-3.5 font-semibold text-slate-700">{f.urine_out} ml</td>
                          <td className="hidden md:table-cell py-3 px-3.5 font-semibold text-slate-700">{f.drain_out + f.vomit_out} ml</td>
                          <td className="hidden md:table-cell py-3 px-3.5 font-black text-amber-700 bg-amber-50/50">-{f.total_output} ml</td>
                          <td className="py-3 px-3 sm:px-3.5">
                            <span className={`font-black text-[11px] sm:text-xs px-2 sm:px-2.5 py-1 rounded-xl inline-flex items-center gap-1 border ${
                              f.fluid_balance >= 0
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-rose-50 text-rose-800 border-rose-200'
                            }`}>
                              <span>{f.fluid_balance >= 0 ? '📈' : '📉'}</span>
                              <span>{f.fluid_balance >= 0 ? `+${f.fluid_balance}` : f.fluid_balance} ml</span>
                            </span>
                          </td>
                          <td className="hidden md:table-cell py-3 px-3.5 text-slate-600 font-bold text-xs">{f.nurse_name}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {fluidBalances.length === 0 && (
                    <div className="text-center py-6 text-xs font-bold text-slate-400">
                      No fluid intake & output entries recorded today.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* TAB 7: NURSING PROGRESS NOTES */}
            {/* ======================================================== */}
            {activeTab === 'notes' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900">Nursing Progress Notes (SOAP)</h2>
                    <p className="text-xs text-slate-500 font-medium">Clinical observations, subjective complaints, nursing interventions, and responses</p>
                  </div>
                  <button
                    onClick={() => {
                      setModalTargetPatient(patients[0] || null)
                      setShowNoteModal(true)
                    }}
                    className="bg-slate-800 text-white px-4 py-2 rounded-xl text-xs font-black hover:bg-slate-900 shadow-sm"
                  >
                    + Write Progress Note
                  </button>
                </div>

                <div className="space-y-3.5">
                  {nursingNotes.map((note) => (
                    <div key={note.id} className="bg-slate-50/80 rounded-3xl p-5 border border-slate-200 space-y-2.5 shadow-sm">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black bg-[#0D4ED8] text-white px-3 py-1 rounded-xl shadow-xs">
                            Patient: {getPatientName(note.patient_id) || 'Inpatient'} (ID: {note.patient_id})
                          </span>
                          <span className="text-xs font-black text-slate-800 uppercase bg-white px-2.5 py-0.5 rounded-md border border-slate-200">
                            {note.note_type} NOTE
                          </span>
                          <span className="text-xs text-slate-400 font-medium">
                            • {new Date(note.created_at).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                        </div>
                        <span className="text-xs font-bold text-slate-600">By: {note.nurse_name}</span>
                      </div>

                      <div className="text-xs text-slate-800 font-medium leading-relaxed bg-white p-3.5 rounded-2xl border border-slate-200">
                        {note.notes}
                      </div>

                      {note.interventions && (
                        <div className="text-xs text-slate-700 bg-blue-50/60 p-2.5 rounded-xl border border-blue-100 font-medium">
                          <span className="font-black text-[#0D4ED8]">Interventions Taken:</span> {note.interventions}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* TAB 8: NURSING ASSESSMENT */}
            {/* ======================================================== */}
            {activeTab === 'assessments' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900">Comprehensive Nursing Assessments</h2>
                    <p className="text-xs text-slate-500 font-medium">Consciousness, mobility, fall risk, skin integrity, respiratory, and neurological checks</p>
                  </div>
                  <button
                    onClick={() => {
                      setModalTargetPatient(patients[0] || null)
                      setShowAssessmentModal(true)
                    }}
                    className="bg-teal-600 text-white px-4 py-2 rounded-xl text-xs font-black hover:bg-teal-700 shadow-sm"
                  >
                    + New Nursing Assessment
                  </button>
                </div>

                <div className="space-y-4">
                  {assessments.map((a) => (
                    <div key={a.id} className="bg-slate-50/80 rounded-3xl p-5 border border-slate-200 space-y-3.5 shadow-sm">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black bg-teal-600 text-white px-3 py-1 rounded-xl shadow-xs">
                            Patient: {getPatientName(a.patient_id) || 'Inpatient'} (ID: {a.patient_id})
                          </span>
                          <span className="text-xs font-bold text-slate-800 uppercase">{a.assessment_type} ASSESSMENT</span>
                        </div>
                        <span className="text-xs text-slate-500 font-semibold">Evaluated by: {a.nurse_name}</span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
                          <div className="text-[10px] text-slate-400 font-black uppercase">Consciousness</div>
                          <div className="font-black text-slate-900 mt-0.5">{a.consciousness}</div>
                        </div>
                        <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
                          <div className="text-[10px] text-slate-400 font-black uppercase">Fall Risk Level</div>
                          <div className={`font-black mt-0.5 ${a.fall_risk === 'HIGH' ? 'text-rose-600' : 'text-slate-900'}`}>{a.fall_risk}</div>
                        </div>
                        <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
                          <div className="text-[10px] text-slate-400 font-black uppercase">Mobility</div>
                          <div className="font-black text-slate-900 mt-0.5">{a.mobility}</div>
                        </div>
                        <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
                          <div className="text-[10px] text-slate-400 font-black uppercase">Pain Score</div>
                          <div className="font-black text-slate-900 mt-0.5">{a.pain_level} / 10</div>
                        </div>
                      </div>

                      <div className="text-xs text-slate-800 leading-relaxed bg-white p-3.5 rounded-2xl border border-slate-200 font-medium">
                        <span className="font-black text-slate-900">Clinical Assessment Notes:</span> {a.notes || 'Patient evaluated and stable.'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* TAB 9: CARE TASKS CHECKLIST */}
            {/* ======================================================== */}
            {activeTab === 'tasks' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900">Care Tasks & Checklist</h2>
                    <p className="text-xs text-slate-500 font-medium">Prioritized ward schedule, due times, and nurse assignments</p>
                  </div>
                  <button
                    onClick={() => setShowTaskModal(true)}
                    className="bg-amber-600 text-white px-4 py-2 rounded-xl text-xs font-black hover:bg-amber-700 shadow-sm"
                  >
                    + Add New Task
                  </button>
                </div>

                <div className="space-y-3">
                  {tasks.map((t) => (
                    <div
                      key={t.id}
                      className={`p-4 rounded-3xl border flex items-center justify-between gap-4 transition-all ${
                        t.status === 'COMPLETED'
                          ? 'bg-slate-50 border-slate-200 opacity-60'
                          : t.priority === 'CRITICAL'
                          ? 'bg-rose-50/80 border-rose-300 ring-1 ring-rose-300'
                          : 'bg-white border-slate-200 shadow-sm'
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <button
                          onClick={() => handleTaskStatusToggle(t.id, t.status)}
                          className={`w-8 h-8 rounded-xl flex items-center justify-center text-sm font-black transition-all ${
                            t.status === 'COMPLETED'
                              ? 'bg-emerald-600 text-white'
                              : 'border-2 border-slate-300 hover:border-[#0D4ED8]'
                          }`}
                        >
                          {t.status === 'COMPLETED' ? '✓' : ''}
                        </button>
                        <div>
                          <div className={`text-sm font-bold ${t.status === 'COMPLETED' ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                            {t.title}
                          </div>
                          <div className="text-xs text-slate-500 font-medium mt-0.5">
                            {t.description || 'Routine nursing care protocol'}
                          </div>
                          <div className="text-[11px] text-slate-400 font-semibold mt-1">
                            {t.patient_name ? `Patient: ${t.patient_name} (${t.bed_no || 'Bed'})` : t.ward_name} • Due: {t.due_date} {t.due_time}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase ${
                            t.priority === 'CRITICAL'
                              ? 'bg-rose-100 text-rose-700 border border-rose-200'
                              : t.priority === 'HIGH'
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          {t.priority}
                        </span>
                        <span className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase ${
                          t.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-blue-100 text-blue-800 border border-blue-200'
                        }`}>
                          {t.status === 'COMPLETED' ? 'Completed' : 'Pending'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* TAB 10: SHIFT HANDOVER */}
            {/* ======================================================== */}
            {activeTab === 'handover' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900">Shift Handover & Endorsement</h2>
                    <p className="text-xs text-slate-500 font-medium">Structured handover documentation between outgoing and incoming shift nurses</p>
                  </div>
                  <button
                    onClick={() => setShowHandoverModal(true)}
                    className="bg-[#0D4ED8] text-white px-4 py-2 rounded-xl text-xs font-black hover:bg-blue-700 shadow-sm"
                  >
                    + Submit Shift Handover
                  </button>
                </div>

                <div className="space-y-4">
                  {handovers.map((h) => (
                    <div key={h.id} className="bg-slate-50/80 rounded-3xl p-5 border border-slate-200 space-y-3 shadow-sm">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="text-xs font-black bg-[#0D4ED8] text-white px-3 py-1 rounded-xl">
                            {h.shift} SHIFT
                          </span>
                          <span className="text-sm font-black text-slate-900">{h.ward_name}</span>
                          <span className="text-xs text-slate-400 font-semibold">• {h.handover_date} at {h.handover_time}</span>
                        </div>
                        <span className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase ${
                          h.acknowledged ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}>
                          {h.acknowledged ? '✓ Signed & Acknowledged' : 'Pending Acknowledgment'}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 font-medium">
                        <span className="font-bold text-slate-900">Outgoing Nurse:</span> {h.from_nurse_name} •{' '}
                        <span className="font-bold text-slate-900">Incoming Nurse:</span> {h.to_nurse_name || 'Awaiting sign-off'}
                      </div>

                      {h.critical_notes && (
                        <div className="bg-rose-50 text-rose-800 p-3.5 rounded-2xl border border-rose-200 text-xs font-semibold">
                          <span className="font-black uppercase">Critical Ward Notes:</span> {h.critical_notes}
                        </div>
                      )}

                      {h.pending_tasks_notes && (
                        <div className="bg-amber-50 text-amber-800 p-3.5 rounded-2xl border border-amber-200 text-xs font-medium">
                          <span className="font-black uppercase">Pending Actions for Incoming Shift:</span> {h.pending_tasks_notes}
                        </div>
                      )}

                      {!h.acknowledged && (
                        <div className="pt-2 flex justify-end">
                          <button
                            onClick={() => handleAcknowledgeHandover(h.id)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs px-4 py-2 rounded-xl shadow-md"
                          >
                            ✓ Acknowledge Handover Sign-off
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* TAB 11: WOUND CARE & DRESSING */}
            {/* ======================================================== */}
            {activeTab === 'wound' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900">Wound Care & Sterile Dressing</h2>
                    <p className="text-xs text-slate-500 font-medium">Wound evaluation, sterile dressing procedures, infection checks, and renewal schedules</p>
                  </div>
                  <button
                    onClick={() => {
                      setModalTargetPatient(patients[0] || null)
                      setShowWoundModal(true)
                    }}
                    className="bg-pink-600 text-white px-4 py-2 rounded-xl text-xs font-black hover:bg-pink-700 shadow-sm"
                  >
                    + Record Dressing Change
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {woundCares.map((w) => (
                    <div key={w.id} className="bg-gradient-to-b from-pink-50/40 via-white to-pink-50/20 rounded-3xl p-5 border border-pink-200 space-y-2.5 shadow-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-white bg-pink-600 px-2.5 py-1 rounded-xl">
                          Patient ID: {w.patient_id}
                        </span>
                        <span className="text-xs text-slate-500 font-semibold">{w.nurse_name}</span>
                      </div>
                      <div className="text-sm font-black text-slate-900">{w.wound_location}</div>
                      <div className="text-xs text-slate-700 font-medium">
                        <span className="font-bold">Condition:</span> {w.wound_condition}
                      </div>
                      <div className="text-xs text-slate-700 font-medium">
                        <span className="font-bold">Dressing:</span> {w.dressing_type}
                      </div>
                      <div className="text-xs text-slate-600 bg-white p-3 rounded-2xl border border-pink-100 font-medium">
                        {w.procedure_done}
                      </div>
                      {w.next_due_date && (
                        <div className="text-xs text-pink-700 font-black pt-1">
                          Next Dressing Due: {w.next_due_date}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* TAB 12: PATIENT EDUCATION */}
            {/* ======================================================== */}
            {activeTab === 'education' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900">Patient & Family Health Education</h2>
                    <p className="text-xs text-slate-500 font-medium">Document health education, hygiene guidelines, and comprehension level</p>
                  </div>
                  <button
                    onClick={() => {
                      setModalTargetPatient(patients[0] || null)
                      setShowEduModal(true)
                    }}
                    className="bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-black hover:bg-indigo-700 shadow-sm"
                  >
                    + Document Education
                  </button>
                </div>

                <div className="space-y-3.5">
                  {educations.map((edu) => (
                    <div key={edu.id} className="bg-slate-50/80 rounded-3xl p-5 border border-slate-200 space-y-2.5 shadow-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black bg-indigo-600 text-white px-2.5 py-1 rounded-xl">
                          Patient ID: {edu.patient_id}
                        </span>
                        <span className="text-xs text-slate-500 font-semibold">{edu.nurse_name}</span>
                      </div>
                      <div className="text-sm font-black text-slate-900">{edu.topic}</div>
                      <div className="text-xs text-slate-800 leading-relaxed bg-white p-3.5 rounded-2xl border border-slate-200 font-medium">
                        {edu.education_details}
                      </div>
                      <div className="text-xs text-indigo-700 font-bold">
                        Comprehension Level: {edu.understanding_level} • Recipient: {edu.recipient}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* TAB 13: DISCHARGE NURSING */}
            {/* ======================================================== */}
            {activeTab === 'discharge' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900">Nursing Discharge Workflow</h2>
                    <p className="text-xs text-slate-500 font-medium">Final vital signs, home medication handover, wound instructions, and belongings clearance</p>
                  </div>
                  <button
                    onClick={() => {
                      setModalTargetPatient(patients[0] || null)
                      setShowDischargeModal(true)
                    }}
                    className="bg-emerald-600 text-white px-4 py-2 rounded-xl text-xs font-black hover:bg-emerald-700 shadow-sm"
                  >
                    + Complete Discharge
                  </button>
                </div>

                <div className="space-y-3.5">
                  {discharges.map((d) => (
                    <div key={d.id} className="bg-slate-50/80 rounded-3xl p-5 border border-slate-200 space-y-2.5 shadow-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black bg-emerald-600 text-white px-2.5 py-1 rounded-xl">
                          Patient ID: {d.patient_id}
                        </span>
                        <span className="text-xs text-slate-500 font-semibold">{d.nurse_name}</span>
                      </div>
                      <div className="text-xs text-slate-800 leading-relaxed bg-white p-3.5 rounded-2xl border border-slate-200 font-medium">
                        <span className="font-black text-slate-900">Discharge Summary:</span> {d.nursing_summary}
                      </div>
                      <div className="text-xs text-slate-700 font-medium">
                        <span className="font-bold">Follow-up Instructions:</span> {d.follow_up_instructions}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* TAB: NEWBORN BABIES REGISTRY & NURSERY WARD */}
            {/* ======================================================== */}
            {activeTab === 'newborns' && (
              <div className="space-y-6">
                
                {/* Station Header */}
                <div className="bg-gradient-to-r from-pink-500 via-rose-500 to-indigo-600 rounded-3xl p-6 text-white shadow-xl flex items-center justify-between flex-wrap gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="bg-white/20 text-white text-xs font-black px-3 py-1 rounded-xl backdrop-blur-md">
                        👶 Neonatal Nursery &amp; Maternity Ward
                      </span>
                      <span className="bg-emerald-400 text-slate-950 text-xs font-black px-2.5 py-0.5 rounded-full">
                        Live Birth Registry
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-black tracking-tight">
                      Newborn Babies Registry &amp; Nursery Roster
                    </h2>
                    <p className="text-xs text-pink-100 font-medium max-w-xl">
                      Complete live roster of delivered infants, APGAR score vitality ratings, biometric birth measurements, and official A4 hospital birth certificates.
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    <button
                      onClick={() => setShowNewbornModal(true)}
                      className="bg-white hover:bg-pink-50 text-pink-800 font-black text-xs px-5 py-2.5 rounded-2xl shadow-lg transition-all active:scale-95 cursor-pointer flex items-center gap-2"
                    >
                      <span>👶</span>
                      <span>+ Register Newborn Baby</span>
                    </button>
                    <button
                      onClick={() => setActiveTab('maternity')}
                      className="bg-pink-500/40 hover:bg-pink-500/60 text-white border border-white/40 font-black text-xs px-4 py-2.5 rounded-2xl shadow-md transition-all active:scale-95 cursor-pointer flex items-center gap-1.5"
                    >
                      <span>🤱</span>
                      <span>Labor &amp; Delivery Suite →</span>
                    </button>
                  </div>
                </div>

                {/* KPI Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
                  <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs space-y-1">
                    <div className="text-[10px] font-black uppercase text-pink-600 tracking-wider">Total Registered</div>
                    <div className="text-2xl sm:text-3xl font-black text-slate-900">{deliveries.length}</div>
                    <div className="text-[10px] text-slate-400 font-semibold">Infants Logged</div>
                  </div>

                  <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs space-y-1">
                    <div className="text-[10px] font-black uppercase text-blue-600 tracking-wider">Baby Boys (Male)</div>
                    <div className="text-2xl sm:text-3xl font-black text-slate-900">
                      {deliveries.filter((d: any) => d.gender === 'Male').length}
                    </div>
                    <div className="text-[10px] text-slate-400 font-semibold">👦 Male Newborns</div>
                  </div>

                  <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs space-y-1">
                    <div className="text-[10px] font-black uppercase text-rose-600 tracking-wider">Baby Girls (Female)</div>
                    <div className="text-2xl sm:text-3xl font-black text-slate-900">
                      {deliveries.filter((d: any) => d.gender === 'Female').length}
                    </div>
                    <div className="text-[10px] text-slate-400 font-semibold">👧 Female Newborns</div>
                  </div>

                  <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs space-y-1">
                    <div className="text-[10px] font-black uppercase text-emerald-600 tracking-wider">Healthy / Rooming-in</div>
                    <div className="text-2xl sm:text-3xl font-black text-slate-900">
                      {deliveries.filter((d: any) => d.status === 'HEALTHY').length}
                    </div>
                    <div className="text-[10px] text-slate-400 font-semibold">With Mother</div>
                  </div>

                  <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs space-y-1 col-span-2 sm:col-span-1">
                    <div className="text-[10px] font-black uppercase text-amber-600 tracking-wider">NICU / Observation</div>
                    <div className="text-2xl sm:text-3xl font-black text-slate-900">
                      {deliveries.filter((d: any) => d.status !== 'HEALTHY').length}
                    </div>
                    <div className="text-[10px] text-slate-400 font-semibold">Specialized Care</div>
                  </div>
                </div>

                {/* Filter & Search Bar */}
                <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-xs flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span className="font-black text-slate-500 text-[11px] uppercase mr-1">Filter Gender:</span>
                    {(['ALL', 'Male', 'Female'] as const).map((g) => (
                      <button
                        key={g}
                        onClick={() => setNewbornGenderFilter(g)}
                        className={`px-3.5 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${
                          newbornGenderFilter === g
                            ? 'bg-slate-900 text-white font-black shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {g === 'ALL' ? `All (${deliveries.length})` : g === 'Male' ? `👦 Boys (${deliveries.filter((d: any) => d.gender === 'Male').length})` : `👧 Girls (${deliveries.filter((d: any) => d.gender === 'Female').length})`}
                      </button>
                    ))}

                    <span className="font-black text-slate-500 text-[11px] uppercase ml-2 mr-1">Delivery:</span>
                    <select
                      value={newbornDeliveryTypeFilter}
                      onChange={(e) => setNewbornDeliveryTypeFilter(e.target.value)}
                      className="bg-slate-100 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800"
                    >
                      <option value="ALL">All Modes of Delivery</option>
                      <option value="SVD">Spontaneous Vaginal (SVD)</option>
                      <option value="C-Section">Caesarean Section (C-Section)</option>
                      <option value="Vacuum">Vacuum Assisted</option>
                    </select>
                  </div>

                  <div className="relative w-64">
                    <input
                      type="text"
                      value={newbornSearch}
                      onChange={(e) => setNewbornSearch(e.target.value)}
                      placeholder="Search baby, mother, ID..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-pink-500"
                    />
                    <span className="absolute left-3 top-2.5 text-slate-400 text-xs">🔍</span>
                  </div>
                </div>

                {/* Newborn Babies Visual Cards Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {deliveries
                    .filter((del: any) => {
                      if (newbornGenderFilter !== 'ALL' && del.gender !== newbornGenderFilter) return false
                      if (newbornDeliveryTypeFilter !== 'ALL' && !del.delivery_type?.toLowerCase().includes(newbornDeliveryTypeFilter.toLowerCase())) return false
                      if (newbornSearch) {
                        const q = newbornSearch.toLowerCase()
                        return (
                          del.baby_name?.toLowerCase().includes(q) ||
                          del.mother_name?.toLowerCase().includes(q) ||
                          del.delivery_id?.toLowerCase().includes(q)
                        )
                      }
                      return true
                    })
                    .map((del: any) => (
                      <div
                        key={del.id || del.delivery_id}
                        className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between space-y-4 relative overflow-hidden"
                      >
                        <div className="space-y-3">
                          {/* Card Top Header */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3">
                              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl font-black shadow-inner shrink-0 ${
                                del.gender === 'Female' ? 'bg-pink-100 text-pink-700' : 'bg-blue-100 text-blue-700'
                              }`}>
                                {del.gender === 'Female' ? '👧' : '👦'}
                              </div>
                              <div>
                                <h3 className="font-black text-slate-900 text-base leading-tight">
                                  {del.baby_name || `Baby of ${del.mother_name}`}
                                </h3>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  <span className="text-[10px] font-black text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">
                                    #{del.delivery_id}
                                  </span>
                                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                    del.gender === 'Female' ? 'bg-pink-100 text-pink-800' : 'bg-blue-100 text-blue-800'
                                  }`}>
                                    {del.gender}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <span className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase border ${
                              del.status === 'HEALTHY'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-rose-50 text-rose-800 border-rose-200 animate-pulse'
                            }`}>
                              {del.status === 'HEALTHY' ? '🟢 Healthy' : '🚨 NICU'}
                            </span>
                          </div>

                          {/* Mother & Bed Information */}
                          <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200/80 text-xs space-y-1">
                            <div className="flex justify-between items-center">
                              <span className="text-slate-500 font-bold">Mother:</span>
                              <span className="font-black text-slate-900">{del.mother_name}</span>
                            </div>
                            <div className="flex justify-between items-center text-[11px]">
                              <span className="text-slate-400 font-medium">Mother ID &amp; Blood:</span>
                              <span className="font-bold text-slate-700">#{del.mother_id} • {del.maternal_blood_group || 'O+'}</span>
                            </div>
                            <div className="flex justify-between items-center text-[11px]">
                              <span className="text-slate-400 font-medium">Ward Location:</span>
                              <span className="font-bold text-[#0D4ED8]">{del.admission_ward} • Bed {del.bed_no || 'L&D'}</span>
                            </div>
                          </div>

                          {/* Physical Biometrics Grid */}
                          <div className="grid grid-cols-3 gap-2 text-center text-xs">
                            <div className="bg-emerald-50/60 p-2 rounded-xl border border-emerald-200/70">
                              <span className="text-[9px] uppercase font-black text-emerald-800 block">Weight</span>
                              <span className="font-black text-emerald-950 text-sm">
                                {del.birth_weight_kg ? `${del.birth_weight_kg} kg` : '3.2 kg'}
                              </span>
                            </div>
                            <div className="bg-slate-50 p-2 rounded-xl border border-slate-200">
                              <span className="text-[9px] uppercase font-black text-slate-500 block">Length</span>
                              <span className="font-black text-slate-900 text-sm">
                                {del.length_cm || 50} cm
                              </span>
                            </div>
                            <div className="bg-slate-50 p-2 rounded-xl border border-slate-200">
                              <span className="text-[9px] uppercase font-black text-slate-500 block">Head Circ</span>
                              <span className="font-black text-slate-900 text-sm">
                                {del.head_circumference_cm || 34.5} cm
                              </span>
                            </div>
                          </div>

                          {/* APGAR Score Vitality Box */}
                          <div className="bg-gradient-to-r from-blue-50 to-indigo-50/70 p-3 rounded-2xl border border-blue-200 text-xs flex items-center justify-between">
                            <div>
                              <span className="text-[10px] font-black uppercase text-blue-900 block">APGAR Score</span>
                              <span className="text-[11px] font-bold text-slate-600">{del.cry_at_birth || 'Immediate Vigorous Cry'}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <div className="text-center bg-white px-2.5 py-1 rounded-xl border border-blue-300">
                                <span className="text-[8px] uppercase text-slate-400 font-black block">1-Min</span>
                                <span className="text-xs font-black text-[#0D4ED8]">{del.apgar_1min}/10</span>
                              </div>
                              <div className="text-center bg-white px-2.5 py-1 rounded-xl border border-emerald-300">
                                <span className="text-[8px] uppercase text-slate-400 font-black block">5-Min</span>
                                <span className="text-xs font-black text-emerald-700">{del.apgar_5min}/10</span>
                              </div>
                            </div>
                          </div>

                          {/* Prophylaxis Checklist Badges */}
                          <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-bold">
                            <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-lg">
                              ✓ Vit K1 (1mg)
                            </span>
                            <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-lg">
                              ✓ Eye Ointment
                            </span>
                            <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-lg">
                              ✓ ID Wristband
                            </span>
                            {del.bcg_polio_given && (
                              <span className="bg-indigo-50 text-indigo-800 border border-indigo-200 px-2 py-0.5 rounded-lg">
                                ✓ BCG/OPV Given
                              </span>
                            )}
                          </div>

                          <div className="text-[10px] text-slate-500 font-medium pt-1 border-t border-slate-100 flex items-center justify-between">
                            <span>Mode: <strong className="text-slate-800">{del.delivery_type}</strong></span>
                            <span>{new Date(del.birth_datetime || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                          <button
                            onClick={() => setPrintableRecordModal({
                              type: 'BIRTH_CERTIFICATE',
                              patient: {
                                patient_id: del.mother_id,
                                full_name: del.mother_name,
                                age: 28,
                                gender: 'Female',
                                blood_group: del.maternal_blood_group || 'O+',
                                allergies: 'None'
                              },
                              admission: {
                                ward_name: del.admission_ward,
                                bed_no: del.bed_no || 'L&D-01',
                                attending_doctor: del.birth_attendant
                              },
                              deliveryData: del
                            })}
                            className="flex-1 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-black text-xs py-2.5 px-3 rounded-2xl shadow-md transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            <span>🖨️</span>
                            <span>Print Birth Certificate</span>
                          </button>

                          <button
                            onClick={() => setShowPostnatalModal(true)}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs p-2.5 rounded-2xl transition-all cursor-pointer"
                            title="Log Postnatal Mother & Baby Check"
                          >
                            🤱
                          </button>
                        </div>
                      </div>
                    ))}
                </div>

                {deliveries.length === 0 && (
                  <div className="py-20 text-center space-y-3 bg-white rounded-3xl border border-dashed border-slate-200">
                    <div className="text-5xl">👶</div>
                    <div className="text-base font-black text-slate-800">No Newborn Babies Registered Yet</div>
                    <p className="text-xs text-slate-400 max-w-sm mx-auto font-medium">
                      Click the button below to register a newborn baby, record birth weight, and calculate APGAR scores.
                    </p>
                    <button
                      onClick={() => setShowNewbornModal(true)}
                      className="bg-pink-600 hover:bg-pink-700 text-white font-black text-xs px-5 py-2.5 rounded-2xl shadow-md transition-all active:scale-95 cursor-pointer"
                    >
                      + Register First Newborn Baby
                    </button>
                  </div>
                )}

              </div>
            )}

            {/* ======================================================== */}
            {/* TAB: MATERNITY, LABOR & DELIVERY (L&D) SUITE */}
            {/* ======================================================== */}
            {activeTab === 'maternity' && (
              <div className="space-y-6">
                
                {/* Station Header */}
                <div className="bg-gradient-to-r from-pink-600 via-rose-600 to-indigo-700 rounded-3xl p-6 text-white shadow-xl flex items-center justify-between flex-wrap gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="bg-white/20 text-white text-xs font-black px-3 py-1 rounded-xl backdrop-blur-md">
                        👶 OB/GYN &amp; Maternity Station
                      </span>
                      <span className="bg-emerald-400 text-slate-950 text-xs font-black px-2.5 py-0.5 rounded-full">
                        24/7 Delivery Suite
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-black tracking-tight">
                      Maternity, Labor &amp; Delivery (L&D) Clinical Suite
                    </h2>
                    <p className="text-xs text-pink-100 font-medium max-w-xl">
                      Live newborn baby registration, active labor partographs, APGAR score assessment, and postpartum mother/infant care.
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    <button
                      onClick={() => setShowNewbornModal(true)}
                      className="bg-white hover:bg-pink-50 text-pink-800 font-black text-xs px-4 py-2.5 rounded-2xl shadow-lg transition-all active:scale-95 cursor-pointer flex items-center gap-1.5"
                    >
                      <span>👶</span>
                      <span>Register Newborn Baby</span>
                    </button>
                    <button
                      onClick={() => setShowPartographModal(true)}
                      className="bg-pink-500/40 hover:bg-pink-500/60 text-white border border-white/40 font-black text-xs px-3.5 py-2.5 rounded-2xl shadow-md transition-all active:scale-95 cursor-pointer flex items-center gap-1.5"
                    >
                      <span>📈</span>
                      <span>Log Partograph</span>
                    </button>
                    <button
                      onClick={() => setShowPostnatalModal(true)}
                      className="bg-pink-500/40 hover:bg-pink-500/60 text-white border border-white/40 font-black text-xs px-3.5 py-2.5 rounded-2xl shadow-md transition-all active:scale-95 cursor-pointer flex items-center gap-1.5"
                    >
                      <span>🤱</span>
                      <span>Postnatal Check</span>
                    </button>
                  </div>
                </div>

                {/* Maternity Key Performance Indicators */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-1">
                    <div className="text-[11px] font-black uppercase text-pink-600 tracking-wider">Total Births</div>
                    <div className="text-2xl sm:text-3xl font-black text-slate-900">{maternityStats.totalDeliveries || deliveries.length}</div>
                    <div className="text-[11px] text-slate-400 font-semibold">{maternityStats.normalDeliveries || (deliveries.length - (maternityStats.cSectionCount || 0))} Normal SVD</div>
                  </div>

                  <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-1">
                    <div className="text-[11px] font-black uppercase text-indigo-600 tracking-wider">Active Labor Inpatients</div>
                    <div className="text-2xl sm:text-3xl font-black text-slate-900">{maternityStats.activeLaborCount || maternityMothers.length}</div>
                    <div className="text-[11px] text-slate-400 font-semibold">Maternity Ward Census</div>
                  </div>

                  <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-1">
                    <div className="text-[11px] font-black uppercase text-amber-600 tracking-wider">C-Section Deliveries</div>
                    <div className="text-2xl sm:text-3xl font-black text-slate-900">
                      {maternityStats.cSectionCount || 0}
                    </div>
                    <div className="text-[11px] text-slate-400 font-semibold">
                      {maternityStats.totalDeliveries > 0 ? Math.round(((maternityStats.cSectionCount || 0) / maternityStats.totalDeliveries) * 100) : 0}% of Total
                    </div>
                  </div>

                  <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-1">
                    <div className="text-[11px] font-black uppercase text-cyan-600 tracking-wider">NICU / Special Care</div>
                    <div className="text-2xl sm:text-3xl font-black text-slate-900">{maternityStats.nicuAdmissions || 0}</div>
                    <div className="text-[11px] text-slate-400 font-semibold">Neonatal Observation</div>
                  </div>
                </div>

                {/* Sub-view Navigation Pills */}
                <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-2xl w-fit text-xs font-bold">
                  {[
                    { id: 'deliveries', label: `👶 Newborn Birth Registry (${deliveries.length})` },
                    { id: 'partographs', label: `📈 Active Labor Partographs (${partographs.length})` },
                    { id: 'postnatal', label: `🤱 Postnatal Mother & Baby Checks (${postnatalChecks.length})` }
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setMaternityViewTab(tab.id as any)}
                      className={`px-4 py-2 rounded-xl transition-all cursor-pointer font-bold ${
                        maternityViewTab === tab.id
                          ? 'bg-white text-[#0D4ED8] shadow-md font-black'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* VIEW 1: NEWBORN BIRTH REGISTRY */}
                {maternityViewTab === 'deliveries' && (
                  <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <h3 className="text-base font-black text-slate-900">Newborn Delivery Registry &amp; APGAR Records</h3>
                        <p className="text-xs text-slate-500 font-medium">Official birth logs with measurements, APGAR ratings, and delivery details</p>
                      </div>
                      <button
                        onClick={() => setShowNewbornModal(true)}
                        className="bg-[#0D4ED8] hover:bg-blue-700 text-white font-black text-xs px-4 py-2 rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        <span>+</span>
                        <span>Register Newborn</span>
                      </button>
                    </div>

                    {deliveries.length === 0 ? (
                      <div className="py-16 text-center space-y-3 bg-slate-50 rounded-3xl border border-dashed border-slate-200">
                        <div className="text-4xl">👶</div>
                        <div className="text-sm font-black text-slate-700">No Newborn Deliveries Recorded Yet</div>
                        <div className="text-xs text-slate-400 max-w-sm mx-auto font-medium">
                          Click &quot;Register Newborn&quot; above to log the baby&apos;s birth weight, APGAR score, and delivery details.
                        </div>
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-slate-50/30">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-gradient-to-r from-slate-100 via-slate-50 to-slate-100 text-slate-700 font-black uppercase text-[10px] tracking-wider border-b border-slate-200">
                              <th className="py-2.5 px-3 sm:px-3.5">👶 Delivery &amp; Baby</th>
                              <th className="py-2.5 px-3 sm:px-3.5">👩 Mother &amp; Bed</th>
                              <th className="hidden md:table-cell py-2.5 px-3.5">📅 Birth Time</th>
                              <th className="hidden md:table-cell py-2.5 px-3.5">⚖️ Weight &amp; Length</th>
                              <th className="hidden md:table-cell py-2.5 px-3.5 text-center">🌟 APGAR (1m/5m)</th>
                              <th className="hidden md:table-cell py-2.5 px-3.5">🏥 Mode</th>
                              <th className="hidden md:table-cell py-2.5 px-3.5">⚡ Status</th>
                              <th className="py-2.5 px-3 sm:px-3.5 text-right">🖨️ Certificate</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium bg-white">
                            {deliveries.map((del: any) => (
                              <tr key={del.id || del.delivery_id} className="hover:bg-gradient-to-r hover:from-pink-50/30 hover:via-white hover:to-indigo-50/20 transition-all duration-150">
                                <td className="py-3 px-3 sm:px-3.5">
                                  <div className="font-black text-slate-900 text-xs sm:text-sm flex items-center gap-1.5">
                                    <span>{del.gender === 'Female' ? '👧' : '👦'}</span>
                                    <span>{del.baby_name || `Baby of ${del.mother_name}`}</span>
                                  </div>
                                  <div className="text-[10px] text-indigo-700 font-mono font-bold mt-0.5">
                                    #{del.delivery_id}
                                  </div>
                                </td>

                                <td className="py-3 px-3 sm:px-3.5">
                                  <div className="font-bold text-slate-900 text-xs sm:text-sm">{del.mother_name}</div>
                                  <div className="text-[10px] sm:text-[11px] text-slate-500 font-medium">
                                    ID: #{del.mother_id} • Bed {del.bed_no || 'L&D'}
                                  </div>
                                </td>

                                <td className="hidden md:table-cell py-3 px-3.5 whitespace-nowrap">
                                  <div className="font-bold text-slate-900">
                                    {new Date(del.birth_datetime || Date.now()).toLocaleDateString()}
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    {new Date(del.birth_datetime || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </div>
                                </td>

                                <td className="hidden md:table-cell py-3 px-3.5">
                                  <div className="font-black text-slate-900">
                                    {del.birth_weight_kg ? `${del.birth_weight_kg} kg` : '3.2 kg'}
                                  </div>
                                  <div className="text-[10px] text-slate-500">
                                    {del.length_cm || 50} cm • {del.head_circumference_cm || 34.5} cm HC
                                  </div>
                                </td>

                                <td className="hidden md:table-cell py-3 px-3.5 text-center">
                                  <div className="inline-flex items-center gap-1.5">
                                    <span className={`text-xs font-black px-2 py-0.5 rounded-lg border ${
                                      Number(del.apgar_1min) >= 8 ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'
                                    }`}>
                                      {del.apgar_1min}/10
                                    </span>
                                    <span className="text-slate-300 font-bold">/</span>
                                    <span className={`text-xs font-black px-2 py-0.5 rounded-lg border ${
                                      Number(del.apgar_5min) >= 8 ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'
                                    }`}>
                                      {del.apgar_5min}/10
                                    </span>
                                  </div>
                                </td>

                                <td className="hidden md:table-cell py-3 px-3.5">
                                  <span className="font-bold text-slate-800 block text-xs">{del.delivery_type}</span>
                                  <span className="text-[10px] text-slate-400">By {del.birth_attendant}</span>
                                </td>

                                <td className="hidden md:table-cell py-3 px-3.5">
                                  <span className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase border inline-flex items-center gap-1 ${
                                    del.status === 'HEALTHY'
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : del.status === 'NICU_ADMITTED'
                                      ? 'bg-rose-50 text-rose-800 border-rose-200 animate-pulse'
                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                                  }`}>
                                    <span>{del.status === 'HEALTHY' ? '🟢 Healthy' : del.status === 'NICU_ADMITTED' ? '🚨 NICU' : '🟡 Observation'}</span>
                                  </span>
                                </td>

                                <td className="py-3 px-3.5 text-right">
                                  <button
                                    onClick={() => setPrintableRecordModal({
                                      type: 'BIRTH_CERTIFICATE',
                                      patient: {
                                        patient_id: del.mother_id,
                                        full_name: del.mother_name,
                                        age: 28,
                                        gender: 'Female',
                                        blood_group: del.maternal_blood_group || 'O+',
                                        allergies: 'None'
                                      },
                                      admission: {
                                        ward_name: del.admission_ward,
                                        bed_no: del.bed_no || 'L&D-01',
                                        attending_doctor: del.birth_attendant
                                      },
                                      deliveryData: del
                                    })}
                                    className="bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 px-3 py-1.5 rounded-xl font-black text-xs transition-all shadow-xs flex items-center gap-1.5 ml-auto cursor-pointer active:scale-95"
                                    title="Print Official Hospital Birth Certificate & Delivery Record"
                                  >
                                    <span>🖨️</span>
                                    <span>Print</span>
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* VIEW 2: ACTIVE LABOR PARTOGRAPHS */}
                {maternityViewTab === 'partographs' && (
                  <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-slate-100">
                      <div>
                        <h3 className="text-base font-black text-slate-900">Active Labor Partograph Flowsheets</h3>
                        <p className="text-xs text-slate-500 font-medium">Cervical dilation tracking (0–10 cm), Fetal Heart Rate, and uterine contractions</p>
                      </div>
                      <button
                        onClick={() => setShowPartographModal(true)}
                        className="bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-700 hover:to-rose-700 text-white font-black text-xs px-4 py-2 rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
                      >
                        <span>+</span>
                        <span>Log Partograph</span>
                      </button>
                    </div>

                    {partographs.length === 0 ? (
                      <div className="py-16 text-center space-y-3 bg-slate-50 rounded-3xl border border-dashed border-slate-200">
                        <div className="text-4xl">📈</div>
                        <div className="text-sm font-black text-slate-700">No Partographs Logged Yet</div>
                        <div className="text-xs text-slate-400 max-w-sm mx-auto font-medium">
                          Click &quot;Log Partograph&quot; above to record labor progress, cervical dilation, and fetal heart rate.
                        </div>
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-slate-50/30">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-gradient-to-r from-slate-100 via-slate-50 to-slate-100 text-slate-700 font-black uppercase text-[10px] tracking-wider border-b border-slate-200">
                              <th className="py-2.5 px-3 sm:px-3.5">👩 Mother &amp; Time</th>
                              <th className="py-2.5 px-3 sm:px-3.5 text-center">📏 Cervix Dilation</th>
                              <th className="py-2.5 px-3 sm:px-3.5 text-center">💓 FHR</th>
                              <th className="hidden md:table-cell py-2.5 px-3.5 text-center">⏱️ Contractions / 10m</th>
                              <th className="hidden md:table-cell py-2.5 px-3.5">💧 Membranes &amp; Liquor</th>
                              <th className="hidden md:table-cell py-2.5 px-3.5">🫀 Maternal Vitals</th>
                              <th className="hidden md:table-cell py-2.5 px-3.5">👩‍⚕️ Midwife</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium bg-white">
                            {partographs.map((p: any) => (
                              <tr key={p.id} className="hover:bg-gradient-to-r hover:from-pink-50/30 hover:via-white hover:to-indigo-50/20 transition-all duration-150">
                                <td className="py-3 px-3 sm:px-3.5">
                                  <div className="font-black text-slate-900 text-xs sm:text-sm">{p.mother_name}</div>
                                  <div className="text-[10px] sm:text-[11px] text-slate-500">
                                    ID: #{p.mother_id} • {new Date(p.created_at || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </div>
                                </td>

                                <td className="py-3 px-3 sm:px-3.5 text-center">
                                  <span className="text-xs sm:text-sm font-black text-[#0D4ED8] bg-blue-50 px-2 sm:px-2.5 py-1 rounded-xl border border-blue-200 shadow-2xs">
                                    {p.cervical_dilation_cm} cm
                                  </span>
                                </td>

                                <td className="py-3 px-3 sm:px-3.5 text-center">
                                  <span className={`text-[11px] sm:text-xs font-black px-2 sm:px-2.5 py-1 rounded-xl border inline-flex items-center gap-1 ${
                                    Number(p.fetal_heart_rate_bpm) < 110 || Number(p.fetal_heart_rate_bpm) > 160
                                      ? 'bg-rose-100 text-rose-800 border-rose-300 animate-pulse'
                                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  }`}>
                                    <span>💓</span>
                                    <span>{p.fetal_heart_rate_bpm} BPM</span>
                                  </span>
                                </td>

                                <td className="hidden md:table-cell py-3 px-3.5 text-center font-bold text-slate-800">
                                  {p.contractions_per_10min} / 10m ({p.contraction_duration_sec}s)
                                </td>

                                <td className="hidden md:table-cell py-3 px-3.5 text-slate-700">
                                  <span className="bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200 text-[11px] font-semibold">
                                    {p.membrane_status} • {p.liquor_color}
                                  </span>
                                </td>

                                <td className="py-3 px-3.5 font-bold text-slate-900">
                                  BP: {p.maternal_bp} • Pulse: {p.maternal_pulse}
                                </td>

                                <td className="py-3 px-3.5 text-slate-600 font-semibold text-xs">
                                  {p.recorded_by}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* VIEW 3: POSTNATAL MOTHER & BABY CHECKS */}
                {maternityViewTab === 'postnatal' && (
                  <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <h3 className="text-base font-black text-slate-900">Postpartum Care &amp; Newborn Recovery</h3>
                        <p className="text-xs text-slate-500 font-medium">Postpartum hemorrhage checks, lochia assessment, and baby feeding logs</p>
                      </div>
                      <button
                        onClick={() => setShowPostnatalModal(true)}
                        className="bg-pink-600 hover:bg-pink-700 text-white font-black text-xs px-4 py-2 rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        <span>+</span>
                        <span>New Postnatal Check</span>
                      </button>
                    </div>

                    {postnatalChecks.length === 0 ? (
                      <div className="py-16 text-center space-y-3 bg-slate-50 rounded-3xl border border-dashed border-slate-200">
                        <div className="text-4xl">🤱</div>
                        <div className="text-sm font-black text-slate-700">No Postnatal Checks Logged Yet</div>
                        <div className="text-xs text-slate-400 max-w-sm mx-auto font-medium">
                          Click &quot;New Postnatal Check&quot; to evaluate postpartum recovery, lochia, and infant feeding.
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {postnatalChecks.map((pn: any) => (
                          <div key={pn.id} className="p-5 bg-slate-50/70 rounded-3xl border border-slate-200 space-y-3">
                            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                              <div>
                                <span className="font-black text-slate-900 text-sm">{pn.mother_name}</span>
                                <span className="text-[11px] text-slate-500 block">ID: #{pn.mother_id} • {pn.hours_postpartum} hrs postpartum</span>
                              </div>
                              <span className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase ${
                                pn.pph_risk_level === 'HIGH' ? 'bg-rose-100 text-rose-800 border border-rose-300 animate-pulse' : 'bg-emerald-100 text-emerald-800'
                              }`}>
                                PPH Risk: {pn.pph_risk_level}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                                <span className="text-[10px] uppercase font-bold text-slate-400 block">Fundal Height</span>
                                <span className="font-bold text-slate-900">{pn.fundal_height}</span>
                              </div>
                              <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                                <span className="text-[10px] uppercase font-bold text-slate-400 block">Lochia Status</span>
                                <span className="font-bold text-slate-900">{pn.lochia_amount}</span>
                              </div>
                              <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                                <span className="text-[10px] uppercase font-bold text-slate-400 block">Baby Feeding</span>
                                <span className="font-bold text-slate-900">{pn.newborn_feeding || pn.baby_feeding_method || 'Exclusive Breastfeeding'}</span>
                              </div>
                              <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                                <span className="text-[10px] uppercase font-bold text-slate-400 block">Mother Temp</span>
                                <span className="font-bold text-slate-900">{pn.temperature ? `${pn.temperature}${Number(pn.temperature) <= 45 ? '°C' : '°F'}` : (pn.baby_temperature ? `${pn.baby_temperature}°F` : 'N/A')}</span>
                              </div>
                            </div>

                            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                              <span>By Nurse: <strong className="text-slate-800">{pn.examined_by || pn.nurse_name || 'Staff Nurse'}</strong></span>
                              <span>{new Date(pn.created_at || Date.now()).toLocaleString()}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

              </div>
            )}

            {/* ======================================================== */}
            {/* TAB 14: INCIDENT REPORTING */}
            {/* ======================================================== */}
            {activeTab === 'incidents' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900">Patient Safety & Incident Reports</h2>
                    <p className="text-xs text-slate-500 font-medium">Confidential logging of falls, medication discrepancies, and supervisor escalations</p>
                  </div>
                  <button
                    onClick={() => setShowIncidentModal(true)}
                    className="bg-rose-600 text-white px-4 py-2 rounded-xl text-xs font-black hover:bg-rose-700 shadow-sm"
                  >
                    + Report Safety Incident
                  </button>
                </div>

                <div className="space-y-3.5">
                  {incidents.map((inc) => (
                    <div key={inc.id} className="bg-rose-50/40 rounded-3xl p-5 border border-rose-200 space-y-2.5 shadow-sm">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black bg-rose-600 text-white px-2.5 py-1 rounded-xl">
                            {inc.incident_type}
                          </span>
                          <span className="text-xs text-slate-500 font-bold">{inc.location}</span>
                        </div>
                        <span className="text-[10px] font-black bg-rose-100 text-rose-800 px-2.5 py-0.5 rounded-full uppercase border border-rose-200">
                          {inc.status}
                        </span>
                      </div>
                      <div className="text-xs text-slate-800 font-medium leading-relaxed bg-white p-3.5 rounded-2xl border border-rose-100">
                        {inc.description}
                      </div>
                      <div className="text-xs text-emerald-800 bg-emerald-50 p-2.5 rounded-xl font-bold border border-emerald-200">
                        Immediate Action Taken: {inc.immediate_action}
                      </div>
                      <div className="text-[11px] text-slate-500 font-semibold">
                        Reported by: {inc.nurse_name} • Supervisor Notified: {inc.supervisor_name}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* TAB 15: NURSING REPORTS */}
            {/* ======================================================== */}
            {activeTab === 'reports' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-6">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900">Ward Operations & Nursing Reports</h2>
                    <p className="text-xs text-slate-500 font-medium">Inpatient census metrics, MAR administration compliance, and vital sign summaries</p>
                  </div>
                  <button
                    onClick={() => window.print()}
                    className="bg-slate-800 text-white px-4 py-2 rounded-xl text-xs font-black hover:bg-slate-900 shadow-sm"
                  >
                    🖨️ Print Ward Report
                  </button>
                </div>

                {reportSummary && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="bg-blue-50 p-5 rounded-3xl border border-blue-200 text-center shadow-sm">
                      <div className="text-[10px] font-black uppercase text-blue-700">Total Inpatients</div>
                      <div className="text-3xl font-black text-blue-950 mt-1">{reportSummary.summary.totalAdmittedPatients}</div>
                    </div>
                    <div className="bg-emerald-50 p-5 rounded-3xl border border-emerald-200 text-center shadow-sm">
                      <div className="text-[10px] font-black uppercase text-emerald-700">MAR Doses Given</div>
                      <div className="text-3xl font-black text-emerald-950 mt-1">{reportSummary.summary.marGivenCount} Doses</div>
                    </div>
                    <div className="bg-amber-50 p-5 rounded-3xl border border-amber-200 text-center shadow-sm">
                      <div className="text-[10px] font-black uppercase text-amber-700">Care Tasks Completed</div>
                      <div className="text-3xl font-black text-amber-950 mt-1">{reportSummary.summary.tasksCompletedCount}</div>
                    </div>
                    <div className="bg-rose-50 p-5 rounded-3xl border border-rose-200 text-center shadow-sm">
                      <div className="text-[10px] font-black uppercase text-rose-700">Critical Readings</div>
                      <div className="text-3xl font-black text-rose-950 mt-1">{reportSummary.summary.criticalVitalsCount}</div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ======================================================== */}
            {/* TAB 16: SUPERVISOR & NURSE MANAGEMENT STATION */}
            {/* ======================================================== */}
            {activeTab === 'supervisor' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-6">
                <div className="flex items-center justify-between flex-wrap gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900">Nurse Supervisor Control Station</h2>
                    <p className="text-xs text-slate-500 font-medium">Staff allocation oversight, shift in/out time tracking, documentation reviews, and incident audits</p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      onClick={() => setShowShiftModal(true)}
                      className="flex items-center gap-2 bg-[#0D4ED8] hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-black shadow-sm transition-all active:scale-95 cursor-pointer"
                    >
                      <span>🕒</span>
                      <span>Manage Shift In / Out</span>
                    </button>
                    <button
                      onClick={() => fetchData()}
                      className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
                      title="Refresh Logs"
                    >
                      🔄 Refresh
                    </button>
                  </div>
                </div>

                {/* KPI Overview Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200 shadow-xs">
                    <div className="text-[10px] font-black uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                      <span>Nurses Currently On Duty</span>
                    </div>
                    <div className="text-2xl font-black text-emerald-950 mt-1.5">
                      {shiftHistory.filter(s => s.status === 'ACTIVE').length || (activeShift ? 1 : 0)} Active
                    </div>
                    <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
                      Assigned to inpatient wards
                    </div>
                  </div>

                  <div className="bg-blue-50/70 p-4 rounded-2xl border border-blue-200 shadow-xs">
                    <div className="text-[10px] font-black uppercase tracking-wider text-blue-800">
                      Completed Shift Logs (History)
                    </div>
                    <div className="text-2xl font-black text-blue-950 mt-1.5">
                      {shiftHistory.filter(s => s.status === 'COMPLETED').length} Shifts
                    </div>
                    <div className="text-[11px] text-blue-700 font-medium mt-0.5">
                      Full clock-in & clock-out logged
                    </div>
                  </div>

                  <div className="bg-purple-50/70 p-4 rounded-2xl border border-purple-200 shadow-xs">
                    <div className="text-[10px] font-black uppercase tracking-wider text-purple-800">
                      Active Shift Handovers
                    </div>
                    <div className="text-2xl font-black text-purple-950 mt-1.5">
                      {handovers.length} SBAR Reports
                    </div>
                    <div className="text-[11px] text-purple-700 font-medium mt-0.5">
                      Verified for ward continuity
                    </div>
                  </div>
                </div>

                {/* NURSE SHIFT IN & SHIFT OUT ATTENDANCE HISTORY TABLE */}
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                        Nurse Shift In / Shift Out Attendance Log
                      </h3>
                      <p className="text-xs text-slate-500 font-medium">Full historical audit of nurse entry times, exit times, and hours worked</p>
                    </div>
                    <span className="text-xs font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-xl">
                      {shiftHistory.length} Total Records
                    </span>
                  </div>

                  <div className="overflow-x-auto border border-slate-200/80 rounded-2xl">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 text-slate-700 font-black border-b border-slate-200 text-xs">
                          <th className="py-3 px-3 sm:px-4">Staff Nurse</th>
                          <th className="hidden md:table-cell py-3 px-4">Ward Assigned</th>
                          <th className="hidden md:table-cell py-3 px-4">Shift Type</th>
                          <th className="py-3 px-3 sm:px-4">🟢 Shift In</th>
                          <th className="hidden md:table-cell py-3 px-4">🔴 Shift Out</th>
                          <th className="hidden md:table-cell py-3 px-4">⏱️ Duration</th>
                          <th className="py-3 px-3 sm:px-4">Duty Status</th>
                          <th className="hidden md:table-cell py-3 px-4">Shift Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                        {shiftHistory.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-8 text-center text-slate-400 font-bold">
                              No shift attendance records found. Click &quot;Manage Shift In / Out&quot; to clock in.
                            </td>
                          </tr>
                        ) : (
                          shiftHistory.map((s) => (
                            <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-3 px-3 sm:px-4">
                                <div className="flex items-center gap-2 sm:gap-2.5">
                                  <UserAvatar name={s.nurse_name} role="NURSE" size="sm" />
                                  <div>
                                    <div className="font-black text-slate-900 text-xs sm:text-sm">{s.nurse_name}</div>
                                    <div className="text-[10px] text-slate-400">ID: #{s.nurse_id}</div>
                                  </div>
                                </div>
                              </td>
                              <td className="hidden md:table-cell py-3 px-4">
                                <span className="bg-blue-50 text-[#0D4ED8] font-bold px-2.5 py-1 rounded-lg border border-blue-200">
                                  {s.ward_name}
                                </span>
                              </td>
                              <td className="hidden md:table-cell py-3 px-4 font-bold text-slate-900">
                                {s.shift} Shift
                              </td>
                              <td className="py-3 px-3 sm:px-4">
                                <div className="font-bold text-emerald-700 flex items-center gap-1 text-[11px] sm:text-xs">
                                  <span>🟢</span>
                                  <span>{s.shift_in_formatted || new Date(s.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                </div>
                              </td>
                              <td className="hidden md:table-cell py-3 px-4">
                                {s.status === 'ACTIVE' ? (
                                  <span className="font-bold text-amber-600 flex items-center gap-1.5 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200 w-fit">
                                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                                    <span>Active / In Progress</span>
                                  </span>
                                ) : (
                                  <div className="font-bold text-rose-700 flex items-center gap-1.5">
                                    <span>🔴</span>
                                    <span>{s.shift_out_formatted || (s.end_time ? new Date(s.end_time).toLocaleString() : 'N/A')}</span>
                                  </div>
                                )}
                              </td>
                              <td className="hidden md:table-cell py-3 px-4 font-bold text-slate-900">
                                {s.duration_formatted || (s.status === 'ACTIVE' ? 'Running' : 'Completed')}
                              </td>
                              <td className="py-3 px-3 sm:px-4">
                                {s.status === 'ACTIVE' ? (
                                  <span className="bg-emerald-100 text-emerald-800 font-black text-[10px] px-2 sm:px-2.5 py-1 rounded-full uppercase border border-emerald-300">
                                    ON DUTY
                                  </span>
                                ) : (
                                  <span className="bg-slate-100 text-slate-600 font-black text-[10px] px-2 sm:px-2.5 py-1 rounded-full uppercase border border-slate-200">
                                    CLOCKED OUT
                                  </span>
                                )}
                              </td>
                              <td className="hidden md:table-cell py-3 px-4 text-xs text-slate-500 max-w-[160px] truncate" title={s.notes || ''}>
                                {s.notes || '—'}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Staff Allocation & Handover sign-offs */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                  <div className="bg-slate-50/80 p-5 rounded-3xl border border-slate-200 shadow-sm">
                    <h3 className="text-xs font-black uppercase text-slate-800 mb-3">Active Shift Handover Sign-off</h3>
                    <div className="space-y-2.5 text-xs font-medium max-h-60 overflow-y-auto custom-scrollbar">
                      {handovers.length === 0 ? (
                        <div className="text-center py-4 text-slate-400 font-bold">No handover sign-offs today.</div>
                      ) : (
                        handovers.slice(0, 5).map((h) => (
                          <div key={h.id} className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-black text-slate-900">{h.ward_name} ({h.shift})</span>
                              <span className="text-[10px] font-bold bg-blue-100 text-[#0D4ED8] px-2 py-0.5 rounded">
                                {h.acknowledged ? '✓ Verified' : 'Pending Ack'}
                              </span>
                            </div>
                            <div className="text-slate-500 text-[11px] mt-1">
                              Outgoing: <span className="font-bold text-slate-800">{h.from_nurse_name}</span> ➔ Incoming: <span className="font-bold text-slate-800">{h.to_nurse_name || 'Incoming Nurse'}</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="bg-slate-50/80 p-5 rounded-3xl border border-slate-200 shadow-sm">
                    <h3 className="text-xs font-black uppercase text-slate-800 mb-3">Recent Incident Safety Audits</h3>
                    <div className="space-y-2.5 text-xs font-medium max-h-60 overflow-y-auto custom-scrollbar">
                      {incidents.length === 0 ? (
                        <div className="text-center py-4 text-slate-400 font-bold">No safety incidents reported.</div>
                      ) : (
                        incidents.slice(0, 5).map((inc) => (
                          <div key={inc.id} className="bg-white p-3 rounded-2xl border border-rose-200 shadow-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-black text-rose-700">{inc.incident_type}</span>
                              <span className="text-[10px] font-bold text-slate-400">{inc.incident_time}</span>
                            </div>
                            <div className="text-slate-600 text-[11px] truncate mt-0.5">{inc.description}</div>
                            <div className="text-[10px] text-slate-500 mt-1 font-semibold">
                              Reported by: {inc.nurse_name} ({inc.location})
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

              </div>
            )}
          </main>
        </div>
      </div>

      {/* ======================================================== */}
      {/* LUXURY PATIENT CLINICAL DOSSIER SLIDE-OVER MODAL */}
      {/* ======================================================== */}
      {selectedPatientDossier && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex justify-end animate-fadeIn">
          <div className="w-full max-w-full sm:max-w-xl md:max-w-2xl lg:max-w-3xl xl:max-w-4xl bg-white h-full overflow-y-auto shadow-2xl flex flex-col justify-between custom-scrollbar transition-all duration-300">
            
            {/* Dossier Header */}
            <div className="p-5 sm:p-6 border-b border-slate-200 bg-slate-50/70 shrink-0 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 flex-wrap sm:flex-nowrap">
                  <div className="relative shrink-0">
                    <UserAvatar
                      name={selectedPatientDossier.patient.full_name}
                      gender={selectedPatientDossier.patient.gender}
                      role="PATIENT"
                      size="lg"
                    />
                    <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 border-2 border-white rounded-full"></span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black bg-[#0D4ED8] text-white px-3 py-1 rounded-xl shadow-xs">
                        🛏️ Bed: {selectedPatientDossier.admission?.bed_no || 'BED'}
                      </span>
                      <span className="text-xs font-bold bg-blue-100 text-[#0D4ED8] px-2.5 py-1 rounded-xl">
                        {selectedPatientDossier.admission?.ward_name || 'Inpatient Ward'}
                      </span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-black text-slate-900 mt-1">
                      {selectedPatientDossier.patient.full_name}
                    </h2>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => {
                      setModalTargetPatient(selectedPatientDossier.patient)
                      setShowNotifyDocModal(true)
                    }}
                    className="hidden sm:flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white font-black text-xs px-3.5 py-2 rounded-xl shadow-xs transition-all cursor-pointer"
                  >
                    <span>🚨</span>
                    <span>Alert Doctor</span>
                  </button>
                  <button
                    onClick={() => setSelectedPatientDossier(null)}
                    className="w-9 h-9 rounded-full bg-white hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-600 font-black text-sm shadow-xs transition-all cursor-pointer"
                    title="Close Drawer"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Patient Key Demographic Badges Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                  <div className="text-[10px] font-black uppercase text-slate-400">Patient ID</div>
                  <div className="text-xs font-black text-slate-900 truncate">#{selectedPatientDossier.patient.patient_id}</div>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                  <div className="text-[10px] font-black uppercase text-slate-400">Age & Gender</div>
                  <div className="text-xs font-black text-slate-900">{selectedPatientDossier.patient.age || 30} yrs • {selectedPatientDossier.patient.gender}</div>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                  <div className="text-[10px] font-black uppercase text-slate-400">Blood Group</div>
                  <div className="text-xs font-black text-rose-600">🩸 {selectedPatientDossier.patient.blood_group || 'O+'}</div>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                  <div className="text-[10px] font-black uppercase text-slate-400">Admission Date</div>
                  <div className="text-xs font-black text-slate-900 truncate">{selectedPatientDossier.admission?.admission_date ? new Date(selectedPatientDossier.admission.admission_date).toLocaleDateString() : 'Active'}</div>
                </div>
              </div>

              {/* Allergy Warning Strip */}
              <div className={`p-2.5 rounded-xl border text-xs flex items-center gap-2 ${
                selectedPatientDossier.patient.allergies && selectedPatientDossier.patient.allergies !== 'None'
                  ? 'bg-rose-50 border-rose-200 text-rose-900 font-bold'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900 font-semibold'
              }`}>
                <span>{selectedPatientDossier.patient.allergies && selectedPatientDossier.patient.allergies !== 'None' ? '⚠️' : '🛡️'}</span>
                <span>
                  <strong className="uppercase">Allergies:</strong> {selectedPatientDossier.patient.allergies || 'No Known Drug Allergies (NKDA)'}
                </span>
              </div>

              {/* Sub-tabs Navigation Bar */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar text-xs font-bold pt-1">
                {[
                  { id: 'vitals', label: '🩺 Vital Signs', count: selectedPatientDossier.vitalsHistory?.length },
                  { id: 'mar', label: '💊 MAR & Meds', count: selectedPatientDossier.prescriptions?.length },
                  { id: 'orders', label: '👨‍⚕️ Doctor Orders' },
                  { id: 'labs', label: '🧪 Labs & Tests', count: selectedPatientDossier.labResults?.length },
                  { id: 'notes', label: '📝 Progress Notes', count: selectedPatientDossier.nursingNotes?.length },
                  { id: 'assessment', label: '📋 Clinical Assessment', count: selectedPatientDossier.assessments?.length },
                  { id: 'iv', label: '💧 IV & Fluids', count: selectedPatientDossier.ivRecords?.length }
                ].map((st) => (
                  <button
                    key={st.id}
                    onClick={() => setDossierActiveSubTab(st.id)}
                    className={`px-3.5 py-2 rounded-xl whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                      dossierActiveSubTab === st.id
                        ? 'bg-[#0D4ED8] text-white shadow-md font-black scale-102'
                        : 'bg-white text-slate-700 hover:bg-slate-200 border border-slate-200 font-bold'
                    }`}
                  >
                    <span>{st.label}</span>
                    {typeof st.count === 'number' && st.count > 0 && (
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                        dossierActiveSubTab === st.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                      }`}>
                        {st.count}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Dossier Content Body */}
            <div className="p-5 sm:p-6 flex-1 overflow-y-auto space-y-4">
              
              {/* SUB-TAB 1: VITAL SIGNS HISTORY & PARAMETER CARDS */}
              {dossierActiveSubTab === 'vitals' && (
                <div className="space-y-4">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">Recorded Vitals Trend &amp; Physiology</h3>
                      <p className="text-xs text-slate-500 font-medium">Historical blood pressure, oxygenation, temperature, and cardiac logs</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setPrintableRecordModal({
                          type: 'FLOWSHEET',
                          patient: selectedPatientDossier.patient,
                          admission: selectedPatientDossier.admission,
                          vitalsHistory: selectedPatientDossier.vitalsHistory,
                          fluidRecords: selectedPatientDossier.fluidRecords
                        })}
                        className="bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 px-3 py-1.5 rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                        title="Print official Bedside Vitals & Fluid Flowsheet"
                      >
                        <span>🖨️</span>
                        <span>Print Flowsheet</span>
                      </button>
                      <button
                        onClick={() => {
                          setModalTargetPatient(selectedPatientDossier.patient)
                          setShowVitalsModal(true)
                        }}
                        className="bg-[#0D4ED8] hover:bg-blue-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        <span>+</span>
                        <span>Record Vitals</span>
                      </button>
                    </div>
                  </div>

                  {(!selectedPatientDossier.vitalsHistory || selectedPatientDossier.vitalsHistory.length === 0) ? (
                    <div className="bg-slate-50 border border-slate-200 rounded-3xl p-8 text-center space-y-2">
                      <div className="text-3xl">🩺</div>
                      <div className="text-xs font-black text-slate-700">No Vital Signs Recorded Yet</div>
                      <div className="text-[11px] text-slate-400">Click &quot;Record Vitals&quot; above to capture bedside measurements.</div>
                    </div>
                  ) : (
                    selectedPatientDossier.vitalsHistory.map((vh: any) => (
                      <div key={vh.id} className="p-4 sm:p-5 bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3 hover:border-blue-300 transition-all">
                        <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-slate-100">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-700">
                              🕒 {new Date(vh.created_at || Date.now()).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} • {new Date(vh.created_at || Date.now()).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            <span className="text-[11px] text-slate-400 font-semibold">• Logged by {vh.recorded_by || 'Nurse'}</span>
                          </div>
                          <span className={`text-[10px] uppercase font-black px-2.5 py-1 rounded-full border ${
                            vh.status === 'CRITICAL'
                              ? 'bg-rose-50 text-rose-700 border-rose-300 animate-pulse'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-300'
                          }`}>
                            {vh.status || 'NORMAL'}
                          </span>
                        </div>

                        {/* Visual Parameter Chips Grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-center">
                          <div className={`p-2 rounded-2xl border ${
                            vh.bp && parseInt(vh.bp.split('/')[0]) >= 140 ? 'bg-rose-50/70 border-rose-200 text-rose-950' : 'bg-slate-50 border-slate-200/80 text-slate-900'
                          }`}>
                            <div className="text-[9px] font-black uppercase text-slate-500">BP</div>
                            <div className="text-xs font-black mt-0.5">{vh.bp || '—'}</div>
                            <div className="text-[8px] text-slate-400 font-bold">mmHg</div>
                          </div>

                          <div className={`p-2 rounded-2xl border ${
                            vh.spo2 && vh.spo2 < 92 ? 'bg-rose-50/70 border-rose-200 text-rose-950' : 'bg-slate-50 border-slate-200/80 text-slate-900'
                          }`}>
                            <div className="text-[9px] font-black uppercase text-slate-500">SpO2</div>
                            <div className="text-xs font-black mt-0.5">{vh.spo2 ? `${vh.spo2}%` : '—'}</div>
                            <div className="text-[8px] text-slate-400 font-bold">Oxygen</div>
                          </div>

                          <div className={`p-2 rounded-2xl border ${
                            vh.temperature && vh.temperature >= 100.4 ? 'bg-amber-50/70 border-amber-200 text-amber-950' : 'bg-slate-50 border-slate-200/80 text-slate-900'
                          }`}>
                            <div className="text-[9px] font-black uppercase text-slate-500">TEMP</div>
                            <div className="text-xs font-black mt-0.5">{vh.temperature ? `${vh.temperature}°F` : '—'}</div>
                            <div className="text-[8px] text-slate-400 font-bold">Fahrenheit</div>
                          </div>

                          <div className="bg-slate-50 p-2 rounded-2xl border border-slate-200/80 text-slate-900">
                            <div className="text-[9px] font-black uppercase text-slate-500">PULSE</div>
                            <div className="text-xs font-black mt-0.5">{vh.pulse || '—'}</div>
                            <div className="text-[8px] text-slate-400 font-bold">BPM</div>
                          </div>

                          <div className="bg-slate-50 p-2 rounded-2xl border border-slate-200/80 text-slate-900">
                            <div className="text-[9px] font-black uppercase text-slate-500">RESP</div>
                            <div className="text-xs font-black mt-0.5">{vh.resp_rate || '—'}</div>
                            <div className="text-[8px] text-slate-400 font-bold">/min</div>
                          </div>

                          <div className="bg-slate-50 p-2 rounded-2xl border border-slate-200/80 text-slate-900">
                            <div className="text-[9px] font-black uppercase text-slate-500">GLUCOSE</div>
                            <div className="text-xs font-black mt-0.5">{vh.blood_sugar || '—'}</div>
                            <div className="text-[8px] text-slate-400 font-bold">mg/dL</div>
                          </div>

                          <div className="bg-slate-50 p-2 rounded-2xl border border-slate-200/80 text-slate-900">
                            <div className="text-[9px] font-black uppercase text-slate-500">PAIN</div>
                            <div className="text-xs font-black mt-0.5">{vh.pain_score || 0}/10</div>
                            <div className="text-[8px] text-slate-400 font-bold">Score</div>
                          </div>
                        </div>

                        {vh.notes && (
                          <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 text-xs text-slate-700 font-medium italic">
                            💬 &quot;{vh.notes}&quot;
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* SUB-TAB 2: MAR & MEDICATIONS */}
              {dossierActiveSubTab === 'mar' && (
                <div className="space-y-4">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">Active Prescriptions &amp; MAR Schedule</h3>
                      <p className="text-xs text-slate-500 font-medium">Doctor-ordered doses, administration times, and 5-rights route checks</p>
                    </div>
                    <button
                      onClick={() => setPrintableRecordModal({
                        type: 'MAR',
                        patient: selectedPatientDossier.patient,
                        admission: selectedPatientDossier.admission,
                        prescriptions: selectedPatientDossier.prescriptions
                      })}
                      className="bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 px-3 py-1.5 rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                      title="Print 24-Hour Medication Administration Record (MAR)"
                    >
                      <span>🖨️</span>
                      <span>Print 24hr MAR</span>
                    </button>
                  </div>

                  {(!selectedPatientDossier.prescriptions || selectedPatientDossier.prescriptions.length === 0) ? (
                    <div className="bg-slate-50 border border-slate-200 rounded-3xl p-8 text-center space-y-2">
                      <div className="text-3xl">💊</div>
                      <div className="text-xs font-black text-slate-700">No Prescriptions On File</div>
                      <div className="text-[11px] text-slate-400">Doctor orders for this patient will appear here once prescribed.</div>
                    </div>
                  ) : (
                    selectedPatientDossier.prescriptions.map((rx: any) => {
                      const timing = calculateMedicationTiming(rx, marRecords, currentTickerTime)
                      const isDue = timing.canAdminister
                      const isCooldown = timing.status === 'COOLDOWN'
                      const isLockedDay = timing.status === 'LOCKED_DAY'
                      const isLockedNight = timing.status === 'LOCKED_NIGHT'

                      return (
                        <div key={rx.id} className="p-4 sm:p-5 bg-indigo-50/40 rounded-3xl border border-indigo-200 shadow-xs space-y-3">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-black text-indigo-950">{rx.medication}</span>
                              <span className="text-xs font-bold bg-indigo-100 text-indigo-800 px-2.5 py-0.5 rounded-lg">
                                {rx.dosage}
                              </span>
                              {timing.isNightOnly ? (
                                <span className="text-[10px] font-black bg-indigo-200 text-indigo-900 px-2 py-0.5 rounded-md">
                                  🌙 Night Med (18:00 - 06:00)
                                </span>
                              ) : timing.isDayOnly ? (
                                <span className="text-[10px] font-black bg-amber-100 text-amber-900 px-2 py-0.5 rounded-md">
                                  ☀️ Day Med (06:00 - 18:00)
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold bg-blue-100 text-blue-900 px-2 py-0.5 rounded-md">
                                  ⏱️ {timing.intervalHours}h Interval
                                </span>
                              )}
                            </div>

                            {isDue ? (
                              <button
                                onClick={() => {
                                  setSelectedPrescriptionForMar(rx)
                                  setModalTargetPatient(selectedPatientDossier.patient)
                                  setModalFormRoute(rx.route || 'Oral')
                                  setShowMarModal(true)
                                }}
                                className="bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-black text-xs px-3.5 py-1.5 rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                              >
                                <span>💊</span>
                                <span>Give Dose</span>
                              </button>
                            ) : isCooldown ? (
                              <button
                                disabled
                                className="bg-slate-100 text-slate-400 border border-slate-200 font-bold text-xs px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-not-allowed"
                              >
                                <span>🔒</span>
                                <span>In Cooldown ({timing.remainingHours}h {timing.remainingMinutes}m)</span>
                              </button>
                            ) : (
                              <button
                                disabled
                                className="bg-slate-100 text-slate-400 border border-slate-200 font-bold text-xs px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-not-allowed"
                              >
                                <span>🔒</span>
                                <span>{isLockedDay ? 'Night Locked' : 'Day Locked'}</span>
                              </button>
                            )}
                          </div>

                          {/* Cooldown live progress */}
                          {isCooldown && (
                            <div className="bg-white/80 p-2.5 rounded-2xl border border-emerald-200 space-y-1.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-bold text-emerald-800">
                                  ✓ Given at {timing.lastGivenRecord?.administered_time} ({Math.floor(timing.elapsedHours)}h {timing.elapsedMinutes % 60}m ago)
                                </span>
                                <span className="font-black text-indigo-700">
                                  Next due in {timing.remainingHours}h {timing.remainingMinutes}m (at {timing.nextDueAt?.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                                </span>
                              </div>
                              <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden border border-slate-200">
                                <div
                                  className="bg-gradient-to-r from-emerald-500 to-indigo-600 h-full rounded-full transition-all duration-1000"
                                  style={{ width: `${timing.cooldownProgressPercent}%` }}
                                ></div>
                              </div>
                            </div>
                          )}

                          {timing.status === 'DUE_AGAIN' && (
                            <div className="bg-indigo-50 border border-indigo-200 p-2.5 rounded-2xl flex items-center justify-between text-xs text-indigo-950 font-medium">
                              <span>🔔 <strong>Interval Completed ({timing.intervalHours} Hours):</strong> Ready for next scheduled administration round.</span>
                              <span className="font-bold text-indigo-700">Last: {timing.lastGivenRecord?.administered_time}</span>
                            </div>
                          )}

                          {isLockedDay && (
                            <div className="bg-indigo-50 border border-indigo-200 p-2 rounded-2xl text-[11px] text-indigo-900 font-medium">
                              🌙 <strong>Night-Time Medication:</strong> This drug is scheduled for the night shift (18:00 - 06:00) and cannot be given during the day.
                            </div>
                          )}

                          {isLockedNight && (
                            <div className="bg-amber-50 border border-amber-200 p-2 rounded-2xl text-[11px] text-amber-900 font-medium">
                              ☀️ <strong>Day-Time Medication:</strong> This drug is scheduled for the morning/day shift (06:00 - 18:00) and cannot be given during the night.
                            </div>
                          )}

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-medium text-slate-700">
                            <div className="bg-white p-2.5 rounded-xl border border-indigo-100">
                              <span className="text-slate-400 text-[10px] uppercase font-bold block">Route</span>
                              <span className="font-bold text-slate-900">{rx.route}</span>
                            </div>
                            <div className="bg-white p-2.5 rounded-xl border border-indigo-100">
                              <span className="text-slate-400 text-[10px] uppercase font-bold block">Frequency</span>
                              <span className="font-bold text-slate-900">{rx.frequency}</span>
                            </div>
                            <div className="bg-white p-2.5 rounded-xl border border-indigo-100 col-span-2 sm:col-span-1">
                              <span className="text-slate-400 text-[10px] uppercase font-bold block">Prescribed By</span>
                              <span className="font-bold text-slate-900 truncate block">{rx.doctor_name}</span>
                            </div>
                          </div>

                          {rx.instructions && (
                            <div className="text-xs text-slate-600 bg-white p-2.5 rounded-xl border border-indigo-100">
                              <strong>Instructions:</strong> {rx.instructions}
                            </div>
                          )}
                        </div>
                      )
                    })
                  )}
                </div>
              )}

              {/* SUB-TAB 3: DOCTOR ORDERS & ADMISSION CARE PLAN */}
              {dossierActiveSubTab === 'orders' && (
                <div className="space-y-4">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">Doctor Orders &amp; Treatment Plan</h3>
                      <p className="text-xs text-slate-500 font-medium">Physician diagnosis, bedside directives, and discharge criteria</p>
                    </div>
                    <button
                      onClick={() => setPrintableRecordModal({
                        type: 'DISCHARGE',
                        patient: selectedPatientDossier.patient,
                        admission: selectedPatientDossier.admission,
                        prescriptions: selectedPatientDossier.prescriptions,
                        dischargeData: discharges.find(d => String(d.patient_id) === String(selectedPatientDossier.patient.patient_id))
                      })}
                      className="bg-slate-800 hover:bg-slate-900 text-white px-3 py-1.5 rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                      title="Print Official Clinical Discharge Summary Sheet"
                    >
                      <span>🖨️</span>
                      <span>Print Discharge Summary</span>
                    </button>
                  </div>

                  <div className="bg-slate-50 rounded-3xl p-5 border border-slate-200 space-y-4 text-xs">
                    <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
                      <div className="text-[10px] font-black uppercase text-blue-700">Admission Diagnosis</div>
                      <div className="text-sm font-black text-slate-900">{selectedPatientDossier.admission?.diagnosis || 'Under Evaluation'}</div>
                    </div>

                    <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
                      <div className="text-[10px] font-black uppercase text-slate-500">Treatment Plan & Directives</div>
                      <div className="text-xs text-slate-800 font-medium leading-relaxed">{selectedPatientDossier.admission?.treatment_plan || 'Continue standard supportive therapy and scheduled nursing rounds.'}</div>
                    </div>

                    <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
                      <div>
                        <div className="text-[10px] font-black uppercase text-slate-500">Attending Physician</div>
                        <div className="text-xs font-bold text-slate-900">{selectedPatientDossier.admission?.attending_doctor || 'Dr. Mohamed Warsame'}</div>
                      </div>
                      <span className="text-[10px] font-black bg-blue-50 text-[#0D4ED8] px-2.5 py-1 rounded-lg border border-blue-200">
                        Active Inpatient
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-TAB 4: LABS & DIAGNOSTICS */}
              {dossierActiveSubTab === 'labs' && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">Laboratory & Diagnostic Reports</h3>
                    <p className="text-xs text-slate-500 font-medium">Blood tests, imaging, and pathology verifications</p>
                  </div>

                  {(!selectedPatientDossier.labResults || selectedPatientDossier.labResults.length === 0) ? (
                    <div className="bg-slate-50 border border-slate-200 rounded-3xl p-8 text-center space-y-2">
                      <div className="text-3xl">🧪</div>
                      <div className="text-xs font-black text-slate-700">No Laboratory Results Found</div>
                      <div className="text-[11px] text-slate-400">Diagnostic results ordered for this patient will be automatically aggregated here.</div>
                    </div>
                  ) : (
                    selectedPatientDossier.labResults.map((lr: any) => (
                      <div key={lr.id} className="p-4 bg-white rounded-3xl border border-slate-200 shadow-xs space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="font-black text-slate-900 text-sm">{lr.test_names}</div>
                          {lr.is_critical && (
                            <span className="text-[10px] text-rose-700 font-black uppercase bg-rose-100 border border-rose-300 px-2.5 py-0.5 rounded-full animate-pulse">
                              ⚠️ Critical Result
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-700 bg-slate-50 p-3 rounded-2xl border border-slate-100">
                          {lr.results_summary || 'Pending Laboratory Verification'}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* SUB-TAB 5: NURSING PROGRESS NOTES */}
              {dossierActiveSubTab === 'notes' && (
                <div className="space-y-4">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">Nursing SOAP Progress Notes</h3>
                      <p className="text-xs text-slate-500 font-medium">Subjective, Objective, Assessment, and Plan documentation</p>
                    </div>
                    <button
                      onClick={() => {
                        setModalTargetPatient(selectedPatientDossier.patient)
                        setShowNoteModal(true)
                      }}
                      className="bg-[#0D4ED8] hover:bg-blue-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <span>+</span>
                      <span>Add SOAP Note</span>
                    </button>
                  </div>

                  {(!selectedPatientDossier.nursingNotes || selectedPatientDossier.nursingNotes.length === 0) ? (
                    <div className="bg-slate-50 border border-slate-200 rounded-3xl p-8 text-center space-y-2">
                      <div className="text-3xl">📝</div>
                      <div className="text-xs font-black text-slate-700">No Progress Notes Recorded</div>
                      <div className="text-[11px] text-slate-400">Click &quot;Add SOAP Note&quot; to write a shift nursing entry.</div>
                    </div>
                  ) : (
                    selectedPatientDossier.nursingNotes.map((nn: any) => (
                      <div key={nn.id} className="p-4 sm:p-5 bg-white rounded-3xl border border-slate-200 shadow-xs space-y-2.5">
                        <div className="flex items-center justify-between text-xs text-slate-500 font-bold border-b border-slate-100 pb-2">
                          <span>By Nurse: <strong className="text-slate-900">{nn.nurse_name}</strong></span>
                          <span>{new Date(nn.created_at || Date.now()).toLocaleString()}</span>
                        </div>
                        <div className="text-xs text-slate-800 font-medium leading-relaxed bg-slate-50/70 p-3.5 rounded-2xl border border-slate-100">
                          {nn.notes}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* SUB-TAB 6: CLINICAL ASSESSMENT */}
              {dossierActiveSubTab === 'assessment' && (
                <div className="space-y-4">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">Systematic Clinical Assessment</h3>
                      <p className="text-xs text-slate-500 font-medium">Head-to-toe evaluation, fall risk scores, and mobility levels</p>
                    </div>
                    <button
                      onClick={() => {
                        setModalTargetPatient(selectedPatientDossier.patient)
                        setShowAssessmentModal(true)
                      }}
                      className="bg-[#0D4ED8] hover:bg-blue-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <span>+</span>
                      <span>New Assessment</span>
                    </button>
                  </div>

                  {(!selectedPatientDossier.assessments || selectedPatientDossier.assessments.length === 0) ? (
                    <div className="bg-slate-50 border border-slate-200 rounded-3xl p-8 text-center space-y-2">
                      <div className="text-3xl">📋</div>
                      <div className="text-xs font-black text-slate-700">No Assessment Records Found</div>
                      <div className="text-[11px] text-slate-400">Click &quot;New Assessment&quot; to log a systematic evaluation.</div>
                    </div>
                  ) : (
                    selectedPatientDossier.assessments.map((a: any) => (
                      <div key={a.id} className="p-4 sm:p-5 bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3">
                        <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-100">
                          <span className="font-black text-slate-900">Assessment by {a.nurse_name}</span>
                          <span className="text-slate-400 font-bold">{new Date(a.created_at || Date.now()).toLocaleDateString()}</span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-medium">
                          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                            <span className="text-[10px] text-slate-400 uppercase font-bold block">Consciousness</span>
                            <span className="font-bold text-slate-900">{a.consciousness || 'Alert & Oriented'}</span>
                          </div>
                          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                            <span className="text-[10px] text-slate-400 uppercase font-bold block">Fall Risk</span>
                            <span className="font-bold text-amber-700">{a.fall_risk || 'Low Risk'}</span>
                          </div>
                          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                            <span className="text-[10px] text-slate-400 uppercase font-bold block">Mobility</span>
                            <span className="font-bold text-slate-900">{a.mobility || 'Independent'}</span>
                          </div>
                        </div>
                        {a.notes && (
                          <div className="text-xs text-slate-700 bg-slate-50 p-3 rounded-2xl border border-slate-100">
                            {a.notes}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* SUB-TAB 7: IV & FLUID BALANCE */}
              {dossierActiveSubTab === 'iv' && (
                <div className="space-y-4">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">IV Infusion & Fluid Balance</h3>
                      <p className="text-xs text-slate-500 font-medium">Active lines, flow rate (ml/hr), and cumulative 24hr balance</p>
                    </div>
                    <button
                      onClick={() => {
                        setModalTargetPatient(selectedPatientDossier.patient)
                        setShowIvModal(true)
                      }}
                      className="bg-teal-700 hover:bg-teal-800 text-white px-3.5 py-1.5 rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <span>💧</span>
                      <span>Start IV Drip</span>
                    </button>
                  </div>

                  {(!selectedPatientDossier.ivRecords || selectedPatientDossier.ivRecords.length === 0) ? (
                    <div className="bg-slate-50 border border-slate-200 rounded-3xl p-8 text-center space-y-2">
                      <div className="text-3xl">💧</div>
                      <div className="text-xs font-black text-slate-700">No Active IV Infusions</div>
                      <div className="text-[11px] text-slate-400">Click &quot;Start IV Drip&quot; to initiate a fluid or medicated line.</div>
                    </div>
                  ) : (
                    selectedPatientDossier.ivRecords.map((iv: any) => (
                      <div key={iv.id} className="p-4 sm:p-5 bg-teal-50/40 rounded-3xl border border-teal-200 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="font-black text-teal-950 text-sm">{iv.solution}</div>
                          <span className="text-[10px] font-black bg-teal-100 text-teal-800 px-2.5 py-0.5 rounded-full uppercase border border-teal-200">
                            {iv.status || 'INFUSING'}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-medium">
                          <div className="bg-white p-2.5 rounded-xl border border-teal-100">
                            <span className="text-[10px] text-slate-400 uppercase font-bold block">Flow Rate</span>
                            <span className="font-bold text-teal-800">{iv.rate_ml_hr} ml/hr</span>
                          </div>
                          <div className="bg-white p-2.5 rounded-xl border border-teal-100">
                            <span className="text-[10px] text-slate-400 uppercase font-bold block">Volume</span>
                            <span className="font-bold text-teal-800">{iv.volume_ml} ml</span>
                          </div>
                          <div className="bg-white p-2.5 rounded-xl border border-teal-100 col-span-2 sm:col-span-1">
                            <span className="text-[10px] text-slate-400 uppercase font-bold block">Cannula Site</span>
                            <span className="font-bold text-slate-900">{iv.site || 'Left Forearm'}</span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

            </div>

            {/* Dossier Sticky Footer */}
            <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50/80 flex items-center justify-between flex-wrap gap-2.5 shrink-0">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => setPrintableRecordModal({
                    type: 'FLOWSHEET',
                    patient: selectedPatientDossier.patient,
                    admission: selectedPatientDossier.admission,
                    vitalsHistory: selectedPatientDossier.vitalsHistory,
                    fluidRecords: selectedPatientDossier.fluidRecords
                  })}
                  className="bg-blue-50 hover:bg-blue-100 text-[#0D4ED8] border border-blue-200 font-bold text-xs px-3 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1"
                  title="Print Bedside Vitals & Fluid Flowsheet"
                >
                  <span>🖨️</span>
                  <span>Flowsheet</span>
                </button>

                <button
                  onClick={() => setPrintableRecordModal({
                    type: 'MAR',
                    patient: selectedPatientDossier.patient,
                    admission: selectedPatientDossier.admission,
                    prescriptions: selectedPatientDossier.prescriptions
                  })}
                  className="bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold text-xs px-3 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1"
                  title="Print 24-Hour Medication Administration Record"
                >
                  <span>🖨️</span>
                  <span>MAR Chart</span>
                </button>

                <button
                  onClick={() => setPrintableRecordModal({
                    type: 'DISCHARGE',
                    patient: selectedPatientDossier.patient,
                    admission: selectedPatientDossier.admission,
                    prescriptions: selectedPatientDossier.prescriptions,
                    dischargeData: discharges.find(d => String(d.patient_id) === String(selectedPatientDossier.patient.patient_id))
                  })}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-bold text-xs px-3 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1"
                  title="Print Clinical Discharge Summary Sheet"
                >
                  <span>🖨️</span>
                  <span>Discharge</span>
                </button>
              </div>

              <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
                <button
                  onClick={() => {
                    setModalTargetPatient(selectedPatientDossier.patient)
                    setShowNotifyDocModal(true)
                  }}
                  className="flex-1 sm:flex-initial bg-rose-600 hover:bg-rose-700 text-white font-black text-xs px-4 py-2 rounded-xl shadow-md transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>🚨</span>
                  <span>Alert Doctor</span>
                </button>
                <button
                  onClick={() => setSelectedPatientDossier(null)}
                  className="flex-1 sm:flex-initial bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs px-4 py-2 rounded-xl transition-all cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Modals 1 to 13 */}
      {showVitalsModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl p-5 sm:p-6 max-w-lg w-full shadow-2xl border border-slate-100 animate-scaleUp max-h-[92vh] overflow-y-auto custom-scrollbar my-auto">
            <h3 className="text-base font-black text-slate-900 mb-1">Record Patient Vital Signs</h3>
            <p className="text-xs text-slate-500 mb-4 font-medium">Patient: <span className="font-bold text-slate-800">{modalTargetPatient?.patient_name || modalTargetPatient?.full_name || 'Patient'}</span></p>

            <form
              onSubmit={async (e: any) => {
                e.preventDefault()
                const fd = new FormData(e.target)
                
                const bpRes = validateBloodPressure(fd.get('bp'), true)
                if (!bpRes.valid) {
                  showToast(bpRes.error || 'Invalid Blood Pressure format.', 'error')
                  return
                }

                const tempRes = validateVitalSign('temp', fd.get('temperature'), true)
                if (!tempRes.valid) {
                  showToast(tempRes.error || 'Invalid temperature value.', 'error')
                  return
                }

                const pulseRes = validateVitalSign('pulse', fd.get('pulse'), true)
                if (!pulseRes.valid) {
                  showToast(pulseRes.error || 'Invalid pulse rate value.', 'error')
                  return
                }

                const spo2Res = validateVitalSign('spo2', fd.get('spo2'), true)
                if (!spo2Res.valid) {
                  showToast(spo2Res.error || 'Invalid SpO2 reading.', 'error')
                  return
                }

                const respRaw = fd.get('resp_rate')
                if (respRaw) {
                  const respRes = validateVitalSign('resp', respRaw, false)
                  if (!respRes.valid) {
                    showToast(respRes.error || 'Invalid respiratory rate.', 'error')
                    return
                  }
                }

                const glucoseRaw = fd.get('blood_sugar')
                if (glucoseRaw) {
                  const glucoseRes = validateVitalSign('glucose', glucoseRaw, false)
                  if (!glucoseRes.valid) {
                    showToast(glucoseRes.error || 'Invalid blood glucose reading.', 'error')
                    return
                  }
                }

                const bpVal = bpRes.value
                const selectedPid = String(fd.get('patient_id') || modalTargetPatient?.patient_id || patients[0]?.patient_id || '')
                const matchedPat = patients.find((p: any) => String(p.patient_id) === selectedPid) || modalTargetPatient || patients[0]

                const payload = {
                  patient_id: selectedPid,
                  admission_id: matchedPat?.admission_id || null,
                  recorded_by: user?.full_name || user?.name || 'Staff Nurse',
                  bp: bpVal,
                  temperature: fd.get('temperature'),
                  pulse: fd.get('pulse'),
                  spo2: fd.get('spo2'),
                  resp_rate: fd.get('resp_rate'),
                  blood_sugar: fd.get('blood_sugar'),
                  pain_score: fd.get('pain_score'),
                  consciousness: fd.get('consciousness'),
                  notes: fd.get('notes')
                }
                const res = await nurseFetch('/api/v1/nurse/vitals', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload)
                })
                if (res.ok) {
                  showToast('Vital signs recorded successfully!')
                  setShowVitalsModal(false)
                  fetchData()
                } else {
                  const errData = await res.json()
                  showToast(errData.detail || 'Failed to record vitals', 'error')
                }
              }}
              className="space-y-3.5 text-xs"
            >
              {/* Patient Selector (works cleanly whether opened from header or patient row) */}
              <div>
                <label className="font-bold text-slate-700">Select Inpatient *</label>
                <select
                  name="patient_id"
                  defaultValue={modalTargetPatient?.patient_id || patients[0]?.patient_id || ''}
                  required
                  className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white"
                >
                  {patients.map((p: any) => (
                    <option key={p.patient_id} value={p.patient_id}>
                      {p.patient_name} (ID: {p.patient_id} • {p.ward_name || 'Ward'} / Bed {p.bed_no || '—'})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">BP (Systolic/Diastolic) *</label>
                  <input
                    name="bp"
                    type="text"
                    placeholder="120/80"
                    pattern="^\d{2,3}/\d{2,3}$"
                    title="Enter valid numeric BP format e.g. 120/80"
                    required
                    className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white"
                  />
                  <span className="text-[10px] text-slate-400">Format: 120/80 mmHg</span>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Temperature (°C or °F) *</label>
                  <input
                    name="temperature"
                    type="number"
                    step="0.1"
                    min="30.0"
                    max="115.0"
                    placeholder="37.0 °C or 98.6 °F"
                    required
                    className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white"
                  />
                  <span className="text-[10px] text-slate-400">Valid: 30–45 °C or 85–115 °F</span>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Pulse Rate (BPM) *</label>
                  <input
                    name="pulse"
                    type="number"
                    min="30"
                    max="250"
                    step="1"
                    placeholder="75"
                    required
                    className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white"
                  />
                  <span className="text-[10px] text-slate-400">Valid: 30 - 250 BPM</span>
                </div>
                <div>
                  <label className="font-bold text-slate-700">SpO2 Oxygen (%) *</label>
                  <input
                    name="spo2"
                    type="number"
                    min="50"
                    max="100"
                    step="1"
                    placeholder="98"
                    required
                    className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white"
                  />
                  <span className="text-[10px] text-slate-400">Valid: 50 - 100 %</span>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Resp Rate (/min)</label>
                  <input
                    name="resp_rate"
                    type="number"
                    min="6"
                    max="60"
                    step="1"
                    placeholder="16"
                    className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white"
                  />
                  <span className="text-[10px] text-slate-400">Valid: 6 - 60 /min</span>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Blood Glucose (mg/dL)</label>
                  <input
                    name="blood_sugar"
                    type="number"
                    min="20"
                    max="800"
                    step="1"
                    placeholder="110"
                    className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white"
                  />
                  <span className="text-[10px] text-slate-400">Valid: 20 - 800 mg/dL</span>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Pain Score (0 - 10)</label>
                  <input
                    name="pain_score"
                    type="number"
                    min="0"
                    max="10"
                    step="1"
                    defaultValue="0"
                    className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white"
                  />
                  <span className="text-[10px] text-slate-400">Scale: 0 to 10</span>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Consciousness</label>
                  <select name="consciousness" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white">
                    <option>Alert & Oriented</option>
                    <option>Lethargic</option>
                    <option>Confused</option>
                    <option>Unresponsive</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Clinical Observations & Notes</label>
                <textarea name="notes" placeholder="Patient condition, breathing pattern, interventions..." className="w-full bg-slate-50 border p-2 rounded-xl mt-1 h-16 font-medium text-slate-900 focus:bg-white" />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setShowVitalsModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-[#0D4ED8] text-white font-black shadow-md">
                  Save Vitals
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MAR Modal */}
      {showMarModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 animate-scaleUp max-h-[90vh] overflow-y-auto custom-scrollbar">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
              <div>
                <h3 className="text-base font-black text-slate-900">Medication Administration (MAR)</h3>
                <p className="text-xs text-slate-500 font-medium">5 Rights Verification &amp; Clinical Administration Record</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowMarModal(false)
                  setSelectedPrescriptionForMar(null)
                }}
                className="text-slate-400 hover:text-slate-600 font-black text-lg p-1"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={async (e: any) => {
                e.preventDefault()
                const fd = new FormData(e.target)
                const status = fd.get('status') as string
                const reason = String(fd.get('reason_not_given') || fd.get('notes') || '').trim()

                if (status !== 'GIVEN' && !reason) {
                  showToast('Please enter a clinical reason when medication is NOT GIVEN or REFUSED.', 'error')
                  return
                }

                const medName = String(fd.get('medicine_name') || '').trim()
                const dosageVal = String(fd.get('dosage') || '').trim()
                if (!medName || medName === 'Medication') {
                  showToast('Please enter a valid medication name.', 'error')
                  return
                }
                if (!dosageVal) {
                  showToast('Please enter a valid dosage.', 'error')
                  return
                }

                const userNotes = (fd.get('notes') as string) || ''
                const finalNotes = emergencyMarOverride
                  ? `${userNotes ? userNotes + ' | ' : ''}[EMERGENCY STAT OVERRIDE ADMINISTERED]`
                  : userNotes

                const payload = {
                  patient_id: fd.get('patient_id'),
                  prescription_id: selectedPrescriptionForMar?.id ? String(selectedPrescriptionForMar.id) : null,
                  medicine_name: medName,
                  dosage: dosageVal,
                  route: fd.get('route') || 'Oral',
                  frequency: selectedPrescriptionForMar?.frequency || 'Every 8 Hours',
                  scheduled_time: fd.get('scheduled_time') || '08:00 AM',
                  status: status,
                  reason_not_given: status !== 'GIVEN' ? reason : '',
                  nurse_name: user?.full_name || user?.name || 'Staff Nurse',
                  notes: finalNotes
                }

                const res = await nurseFetch('/api/v1/nurse/mar', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload)
                })
                if (res.ok) {
                  showToast(`Medication ${payload.medicine_name} recorded as ${payload.status}!`)
                  setShowMarModal(false)
                  setSelectedPrescriptionForMar(null)
                  setEmergencyMarOverride(false)
                  fetchData()
                } else {
                  const errData = await res.json()
                  showToast(errData.detail || 'Failed to record MAR', 'error')
                }
              }}
              className="space-y-3.5 text-xs"
            >
              {/* Selected Patient & Medication Summary Card */}
              {(() => {
                const targetPat = modalTargetPatient || patients[0]
                const timing = selectedPrescriptionForMar ? calculateMedicationTiming(selectedPrescriptionForMar, marRecords, currentTickerTime) : null
                const isLocked = timing && !timing.canAdminister

                return (
                  <div className="space-y-3">
                    {/* Patient & Drug Info */}
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-slate-900 text-sm">{targetPat?.patient_name || 'Selected Patient'}</span>
                        <span className="text-[10px] font-bold text-slate-500 font-mono">ID: {targetPat?.patient_id} • Bed: {targetPat?.bed_no || 'Ward'}</span>
                      </div>
                      <div className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                        <span>💊</span>
                        <span>{selectedPrescriptionForMar?.medication || 'Medication'}</span>
                        <span className="text-[11px] font-semibold text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200">
                          {selectedPrescriptionForMar?.dosage || '1 Dose'} ({selectedPrescriptionForMar?.route || modalFormRoute})
                        </span>
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600">
                        Schedule: <strong>{selectedPrescriptionForMar?.frequency || 'Standard'}</strong>
                      </div>
                    </div>

                    {/* Simple Timing Notice */}
                    {isLocked ? (
                      <div className="bg-rose-50 border border-rose-300 rounded-2xl p-3 text-rose-950 space-y-1">
                        <div className="font-black text-rose-900 text-xs flex items-center gap-1.5">
                          <span>⛔</span>
                          <span>
                            {timing.status === 'COOLDOWN'
                              ? `Waqtigeeda ma gaarin! (In Cooldown)`
                              : timing.status === 'LOCKED_DAY'
                              ? `Dawada Habeenka (Night Only)`
                              : `Dawada Maalinta (Day Only)`}
                          </span>
                        </div>
                        <div className="text-[11px] font-medium text-rose-800">
                          {timing.status === 'COOLDOWN'
                            ? `Dawadan waxaa la bixiyey ${timing.lastGivenRecord?.administered_time}. Qiyaasta xigta waxaa la bixin karaa ${timing.remainingHours}h ${timing.remainingMinutes}m ka dib (saacadu markay tahay ${timing.nextDueAt?.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}).`
                            : timing.status === 'LOCKED_DAY'
                            ? `Dawadan waxaa loo qoray habeenkii (18:00 - 06:00). Maalintii lama bixin karo.`
                            : `Dawadan waxaa loo qoray maalintii (06:00 - 18:00). Habeenkii lama bixin karo.`}
                        </div>
                      </div>
                    ) : (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 flex items-center justify-between text-xs text-emerald-950 font-bold">
                        <span>🟢 Ready for Administration (Xilligii Dawada)</span>
                        <span className="text-[10px] text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">Verified</span>
                      </div>
                    )}

                    {selectedPrescriptionForMar ? (
                      <>
                        <input type="hidden" name="patient_id" value={targetPat?.patient_id || ''} />
                        <input type="hidden" name="medicine_name" value={selectedPrescriptionForMar.medication || ''} />
                        <input type="hidden" name="dosage" value={selectedPrescriptionForMar.dosage || '1 Dose'} />
                        <input type="hidden" name="route" value={selectedPrescriptionForMar.route || modalFormRoute} />
                      </>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        <div className="sm:col-span-2">
                          <label className="font-bold text-slate-700 block mb-1">Select Inpatient *</label>
                          <select
                            name="patient_id"
                            defaultValue={targetPat?.patient_id || ''}
                            required
                            className="w-full bg-slate-50 border border-slate-200 p-2 rounded-xl font-bold text-slate-900"
                          >
                            {patients.map((p: any) => (
                              <option key={p.patient_id} value={p.patient_id}>
                                {p.patient_name} (ID: {p.patient_id} • Bed {p.bed_no || '—'})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="font-bold text-slate-700 block mb-1">Medication Name *</label>
                          <input
                            name="medicine_name"
                            required
                            placeholder="e.g. Ceftriaxone 1g"
                            className="w-full bg-slate-50 border border-slate-200 p-2 rounded-xl font-bold text-slate-900"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="font-bold text-slate-700 block mb-1">Dosage *</label>
                            <input
                              name="dosage"
                              required
                              placeholder="e.g. 500mg"
                              className="w-full bg-slate-50 border border-slate-200 p-2 rounded-xl font-bold text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="font-bold text-slate-700 block mb-1">Route</label>
                            <select name="route" defaultValue="Oral" className="w-full bg-slate-50 border border-slate-200 p-2 rounded-xl font-bold text-slate-900">
                              <option value="Oral">Oral</option>
                              <option value="IV">IV</option>
                              <option value="IM">IM</option>
                              <option value="SC">SC</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Simple Form Fields */}
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Scheduled Time</label>
                        <select
                          name="scheduled_time"
                          disabled={Boolean(isLocked)}
                          className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl font-bold text-slate-900 focus:bg-white"
                        >
                          <option value="06:00 AM">06:00 AM (Morning)</option>
                          <option value="08:00 AM">08:00 AM (Breakfast)</option>
                          <option value="12:00 PM">12:00 PM (Noon)</option>
                          <option value="02:00 PM">02:00 PM (Afternoon)</option>
                          <option value="06:00 PM">06:00 PM (Evening)</option>
                          <option value="10:00 PM">10:00 PM (Night)</option>
                          <option value="STAT">STAT / PRN</option>
                        </select>
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Status *</label>
                        <select
                          name="status"
                          disabled={Boolean(isLocked)}
                          className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl font-black text-slate-900 focus:bg-white"
                        >
                          <option value="GIVEN">🟢 Given (Administered)</option>
                          <option value="REFUSED">🟡 Refused by Patient</option>
                          <option value="NOT_GIVEN">🔴 Not Given / Held</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Reason if Refused / Not Given (Required when not Given)</label>
                      <input
                        name="reason_not_given"
                        disabled={Boolean(isLocked)}
                        placeholder="E.g. Patient vomiting, NPO for surgery, patient refused..."
                        className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-slate-800 font-medium focus:bg-white"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Clinical Note (Optional)</label>
                      <input
                        name="notes"
                        disabled={Boolean(isLocked)}
                        placeholder="E.g. Tolerated well, taken with water..."
                        className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-slate-800 font-medium focus:bg-white"
                      />
                    </div>

                    <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setShowMarModal(false)
                          setSelectedPrescriptionForMar(null)
                        }}
                        className="px-4 py-2 rounded-xl bg-slate-100 font-bold hover:bg-slate-200 text-slate-700 cursor-pointer"
                      >
                        Cancel
                      </button>

                      <button
                        type="submit"
                        disabled={Boolean(isLocked)}
                        className={`px-5 py-2 rounded-xl font-black shadow-xs transition-all flex items-center gap-1.5 ${
                          isLocked
                            ? 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300'
                            : 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer active:scale-95'
                        }`}
                      >
                        <span>{isLocked ? '🔒' : '💊'}</span>
                        <span>{isLocked ? 'Waqtigeeda Ma Gaarin (Locked)' : 'Confirm & Give Dose'}</span>
                      </button>
                    </div>
                  </div>
                )
              })()}
            </form>
          </div>
        </div>
      )}

      {/* Emergency Doctor Alert Modal */}
      {showNotifyDocModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl p-5 sm:p-6 max-w-lg w-full shadow-2xl border border-rose-200 animate-scaleUp max-h-[92vh] overflow-y-auto custom-scrollbar my-auto">
            <div className="flex items-center gap-2.5 text-rose-600 mb-1">
              <span className="text-2xl">🚨</span>
              <h3 className="text-base font-black text-slate-900">Urgent Doctor Notification</h3>
            </div>
            <p className="text-xs text-slate-500 mb-4 font-medium">
              Patient: <span className="font-bold text-slate-900">{modalTargetPatient?.patient_name || modalTargetPatient?.full_name}</span> (Bed: {modalTargetPatient?.bed_no})
            </p>

            <form
              onSubmit={async (e: any) => {
                e.preventDefault()
                const fd = new FormData(e.target)
                const msgRes = validateText(fd.get('message'), 'Clinical alert details', 5, 2000, true)
                if (!msgRes.valid) {
                  showToast(msgRes.error || 'Please provide clinical alert details.', 'error')
                  return
                }

                const selectedAlertPid = String(fd.get('patient_id') || modalTargetPatient?.patient_id || patients[0]?.patient_id || '')
                const alertPat = patients.find((p: any) => String(p.patient_id) === selectedAlertPid) || modalTargetPatient || patients[0]
                if (!selectedAlertPid) {
                  showToast('Please select a patient for this clinical alert.', 'error')
                  return
                }

                const payload = {
                  patient_id: selectedAlertPid,
                  patient_name: alertPat?.patient_name || alertPat?.full_name || 'Inpatient',
                  ward_name: alertPat?.ward_name || 'Ward',
                  bed_no: alertPat?.bed_no || 'Bed',
                  doctor_name: alertPat?.attending_doctor || '',
                  urgency: fd.get('urgency') || 'URGENT',
                  message: msgRes.value,
                  nurse_name: user?.full_name || user?.name || 'Staff Nurse'
                }
                const res = await nurseFetch('/api/v1/nurse/notify-doctor', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload)
                })
                if (res.ok) {
                  showToast('Urgent alert sent to Doctor & logged in Intercom!')
                  setShowNotifyDocModal(false)
                } else {
                  showToast('Failed to dispatch alert', 'error')
                }
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="font-bold text-slate-700">Select Patient *</label>
                <select
                  name="patient_id"
                  defaultValue={modalTargetPatient?.patient_id || patients[0]?.patient_id || ''}
                  required
                  className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl mt-1 font-bold text-slate-900"
                >
                  {patients.map((p: any) => (
                    <option key={p.patient_id} value={p.patient_id}>
                      {p.patient_name} (ID: {p.patient_id} • Bed {p.bed_no || '—'} • Dr: {p.attending_doctor || 'On-Call'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700">Urgency Level</label>
                <select name="urgency" className="w-full bg-rose-50 border border-rose-200 p-2.5 rounded-xl mt-1 font-black text-rose-700">
                  <option value="CRITICAL">CRITICAL (Immediate bedside review required)</option>
                  <option value="URGENT">URGENT (Review within 30 mins)</option>
                  <option value="HIGH">HIGH (Condition changes / High fever)</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700">Clinical Alert Details *</label>
                <textarea
                  name="message"
                  placeholder="Describe the patient's current clinical symptoms, abnormal vitals, and required doctor action..."
                  required
                  className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 h-24 text-xs font-medium"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setShowNotifyDocModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-rose-600 text-white font-black shadow-lg shadow-rose-600/30">
                  Dispatch Alert
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Shift In & Shift Out Management Modal */}
      {showShiftModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl p-5 sm:p-6 max-w-md w-full shadow-2xl border border-slate-100 animate-scaleUp max-h-[92vh] overflow-y-auto custom-scrollbar my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  {activeShift ? '🔴 Shift Out (Clock Out)' : '🟢 Shift In (Clock In)'}
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  {activeShift ? 'Complete duty and record departure time' : 'Start duty and record arrival time'}
                </p>
              </div>
              <span className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase border ${
                activeShift ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}>
                {activeShift ? '🟢 On Duty' : '⚪ Off Duty'}
              </span>
            </div>

            <div className="space-y-4 text-xs">
              {activeShift ? (
                <div className="space-y-3.5">
                  <div className="bg-gradient-to-br from-emerald-50 to-teal-50/50 p-4 rounded-2xl border border-emerald-200 text-emerald-950 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-sm text-emerald-900">{activeShift.shift} Shift</span>
                      <span className="text-[10px] font-black bg-emerald-200/80 text-emerald-900 px-2 py-0.5 rounded-md">ACTIVE</span>
                    </div>
                    <div className="text-xs text-emerald-800 font-semibold">
                      🏥 Assigned Ward: <span className="font-black text-slate-900">{activeShift.ward_name}</span>
                    </div>
                    <div className="text-xs text-emerald-800 font-semibold">
                      🟢 Shift In Time: <span className="font-black text-slate-900">{new Date(activeShift.start_time).toLocaleString()}</span>
                    </div>
                  </div>

                  <form
                    onSubmit={async (e: any) => {
                      e.preventDefault()
                      const fd = new FormData(e.target)
                      const res = await nurseFetch('/api/v1/nurse/shifts', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          action: 'END',
                          shift_id: activeShift.id,
                          nurse_name: user?.full_name || user?.name || 'Staff Nurse',
                          notes: fd.get('notes')
                        })
                      })
                      if (res.ok) {
                        showToast('Shift Out recorded successfully! Clocked out.')
                        setShowShiftModal(false)
                        fetchData()
                      } else {
                        const errData = await res.json()
                        showToast(errData.detail || 'Failed to end shift', 'error')
                      }
                    }}
                    className="space-y-3"
                  >
                    <div>
                      <label className="font-bold text-slate-700">Handover / Shift Out Notes</label>
                      <textarea
                        name="notes"
                        placeholder="Summary of completed rounds, ward status, handed over to incoming nurse..."
                        className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 h-18 text-xs font-medium text-slate-900 focus:bg-white"
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full bg-rose-600 hover:bg-rose-700 text-white font-black py-3 rounded-xl shadow-md transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-2"
                    >
                      <span>🔴</span>
                      <span>Confirm Shift Out & Clock Out</span>
                    </button>
                  </form>
                </div>
              ) : (
                <form
                  onSubmit={async (e: any) => {
                    e.preventDefault()
                    const fd = new FormData(e.target)
                    const res = await nurseFetch('/api/v1/nurse/shifts', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        action: 'START',
                        nurse_id: user?.id || 1,
                        nurse_name: user?.full_name || user?.name || 'Staff Nurse',
                        ward_name: fd.get('ward_name'),
                        shift: fd.get('shift'),
                        notes: fd.get('notes')
                      })
                    })
                    if (res.ok) {
                      showToast('Shift In recorded successfully! Clocked in.')
                      setShowShiftModal(false)
                      fetchData()
                    } else {
                      const errData = await res.json()
                      showToast(errData.detail || 'Failed to start shift', 'error')
                    }
                  }}
                  className="space-y-3.5"
                >
                  <div>
                    <label className="font-bold text-slate-700">Select Shift Schedule *</label>
                    <select name="shift" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white" required>
                      <option>Morning (07:00 AM - 03:00 PM)</option>
                      <option>Afternoon (03:00 PM - 11:00 PM)</option>
                      <option>Night (11:00 PM - 07:00 AM)</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700">Assigned Ward Location *</label>
                    <select name="ward_name" defaultValue={selectedWard !== 'ALL' ? selectedWard : 'General Female Ward'} className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white" required>
                      <option>General Female Ward</option>
                      <option>General Male Ward</option>
                      <option>ICU / Critical Care Unit</option>
                      <option>Maternity Ward</option>
                      <option>Pediatric Ward</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700">Shift In Notes (Optional)</label>
                    <input
                      name="notes"
                      placeholder="E.g. Relieving night nurse, regular shift start..."
                      className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-medium text-slate-900 focus:bg-white"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-[#0D4ED8] hover:bg-blue-700 text-white font-black py-3 rounded-xl shadow-md transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-2 mt-2"
                  >
                    <span>🟢</span>
                    <span>Confirm Shift In & Clock In</span>
                  </button>
                </form>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setShowShiftModal(false)}
                  className="px-4 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition-all cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Task Modal */}
      {showTaskModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 animate-scaleUp">
            <h3 className="text-base font-black text-slate-900 mb-1">Add Nursing Care Task</h3>
            <p className="text-xs text-slate-500 mb-3 font-medium">Checklist item for shift rounds</p>

            <form
              onSubmit={async (e: any) => {
                e.preventDefault()
                const fd = new FormData(e.target)
                const payload = {
                  patient_id: fd.get('patient_id'),
                  patient_name: patients.find(p => p.patient_id === fd.get('patient_id'))?.patient_name || 'Inpatient',
                  ward_name: selectedWard === 'ALL' ? 'General Female Ward' : selectedWard,
                  task_type: fd.get('task_type'),
                  title: fd.get('title'),
                  description: fd.get('description'),
                  priority: fd.get('priority'),
                  due_time: fd.get('due_time'),
                  assigned_nurse_name: user?.full_name || user?.name || 'Staff Nurse'
                }
                const res = await nurseFetch('/api/v1/nurse/tasks', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload)
                })
                if (res.ok) {
                  showToast('Care task created successfully!')
                  setShowTaskModal(false)
                  fetchData()
                } else {
                  showToast('Failed to create task', 'error')
                }
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="font-bold text-slate-700">Select Patient</label>
                <select name="patient_id" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold">
                  {patients.map(p => (
                    <option key={p.patient_id} value={p.patient_id}>
                      {p.patient_name} ({p.bed_no} • {p.ward_name})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Task Type</label>
                  <select name="task_type" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold">
                    <option>Vitals Check</option>
                    <option>Medication</option>
                    <option>Wound Care</option>
                    <option>Blood Sugar</option>
                    <option>IV Check</option>
                    <option>Patient Education</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Priority Level</label>
                  <select name="priority" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-black text-rose-700">
                    <option value="NORMAL">NORMAL</option>
                    <option value="HIGH">HIGH</option>
                    <option value="URGENT">URGENT</option>
                    <option value="CRITICAL">CRITICAL</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Task Title</label>
                <input name="title" placeholder="E.g. Check SpO2 and adjust oxygen mask" required className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold" />
              </div>

              <div>
                <label className="font-bold text-slate-700">Due Time</label>
                <input name="due_time" defaultValue="11:00 AM" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold" />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setShowTaskModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-amber-600 text-white font-black shadow-md">
                  Create Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 1. IV MONITORING MODAL */}
      {showIvModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 animate-scaleUp">
            <h3 className="text-base font-black text-slate-900 mb-1">Start New IV Infusion</h3>
            <p className="text-xs text-slate-500 mb-3 font-medium">Intravenous fluid administration & drip rate monitor</p>

            <form
              onSubmit={async (e: any) => {
                e.preventDefault()
                const fd = new FormData(e.target)
                const vol = parseInt(fd.get('volume_ml') as string)
                const rate = parseInt(fd.get('rate_ml_hr') as string)

                if (isNaN(vol) || vol <= 0 || vol > 5000) {
                  showToast('Invalid Volume. Must be between 1 and 5000 ml', 'error')
                  return
                }
                if (isNaN(rate) || rate <= 0 || rate > 1000) {
                  showToast('Invalid Flow Rate. Must be between 1 and 1000 ml/hr', 'error')
                  return
                }

                const payload = {
                  patient_id: fd.get('patient_id'),
                  fluid_name: fd.get('fluid_name'),
                  fluid_type: fd.get('fluid_type'),
                  volume_ml: vol,
                  rate_ml_hr: rate,
                  iv_site: fd.get('iv_site'),
                  site_condition: fd.get('site_condition'),
                  nurse_name: user?.full_name || user?.name || 'Staff Nurse',
                  notes: fd.get('notes')
                }

                const res = await nurseFetch('/api/v1/nurse/iv', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload)
                })
                if (res.ok) {
                  showToast('IV infusion started and logged!')
                  setShowIvModal(false)
                  fetchData()
                } else {
                  const errData = await res.json()
                  showToast(errData.detail || 'Failed to start IV infusion', 'error')
                }
              }}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="font-bold text-slate-700">Select Patient *</label>
                <select name="patient_id" defaultValue={modalTargetPatient?.patient_id} className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white" required>
                  {patients.map(p => (
                    <option key={p.patient_id} value={p.patient_id}>
                      {p.patient_name} (ID: {p.patient_id} • Bed: {p.bed_no})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">IV Fluid Name *</label>
                  <input name="fluid_name" defaultValue="0.9% Normal Saline 500ml" required className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white" />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Fluid Classification</label>
                  <select name="fluid_type" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white">
                    <option value="Crystalloid">Crystalloid (NS / RL / D5W)</option>
                    <option value="Colloid">Colloid (Albumin / Gelatin)</option>
                    <option value="Blood Products">Blood / Plasma (PRBC)</option>
                    <option value="Medicated Infusion">Medicated Drip</option>
                    <option value="TPN">TPN (Parenteral Nutrition)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Volume (ml) *</label>
                  <input name="volume_ml" type="number" min="10" max="5000" step="10" defaultValue="500" required className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white" />
                  <span className="text-[10px] text-slate-400">Range: 10 - 5000 ml</span>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Infusion Rate (ml/hr) *</label>
                  <input name="rate_ml_hr" type="number" min="1" max="1000" step="1" defaultValue="125" required className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white" />
                  <span className="text-[10px] text-slate-400">Range: 1 - 1000 ml/hr</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">IV Cannula Site</label>
                  <select name="iv_site" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white">
                    <option>Left Forearm</option>
                    <option>Right Forearm</option>
                    <option>Left Hand (Dorsum)</option>
                    <option>Right Hand (Dorsum)</option>
                    <option>Left Antecubital Fossa</option>
                    <option>Right Antecubital Fossa</option>
                    <option>Central Venous Catheter</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Cannula Site Condition</label>
                  <select name="site_condition" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white">
                    <option>Clean & Intact, No Phlebitis</option>
                    <option>Slight Erythema (VIP 1)</option>
                    <option>Mild Pain & Edema (VIP 2)</option>
                    <option>New Cannula Inserted</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Clinical Observations & Notes</label>
                <textarea name="notes" placeholder="Drop rate verified, no extravasation noted..." className="w-full bg-slate-50 border p-2 rounded-xl mt-1 h-14 font-medium text-slate-900 focus:bg-white" />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setShowIvModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white font-black shadow-md">
                  Start Infusion
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. INTAKE & OUTPUT (FLUID BALANCE) MODAL */}
      {showIoModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-xl w-full shadow-2xl border border-slate-100 animate-scaleUp max-h-[90vh] overflow-y-auto custom-scrollbar">
            <h3 className="text-base font-black text-slate-900 mb-1">Record Intake & Output (I&O)</h3>
            <p className="text-xs text-slate-500 mb-3 font-medium">Fluid balance calculation in millilitres (ml)</p>

            <form
              onSubmit={async (e: any) => {
                e.preventDefault()
                const fd = new FormData(e.target)
                const payload = {
                  patient_id: fd.get('patient_id'),
                  oral_in: parseInt(fd.get('oral_in') as string) || 0,
                  iv_in: parseInt(fd.get('iv_in') as string) || 0,
                  blood_in: parseInt(fd.get('blood_in') as string) || 0,
                  other_in: parseInt(fd.get('other_in') as string) || 0,
                  urine_out: parseInt(fd.get('urine_out') as string) || 0,
                  vomit_out: parseInt(fd.get('vomit_out') as string) || 0,
                  drain_out: parseInt(fd.get('drain_out') as string) || 0,
                  stool_out: parseInt(fd.get('stool_out') as string) || 0,
                  other_out: parseInt(fd.get('other_out') as string) || 0,
                  nurse_name: user?.full_name || user?.name || 'Staff Nurse',
                  notes: fd.get('notes')
                }

                const res = await nurseFetch('/api/v1/nurse/fluid-balance', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload)
                })
                if (res.ok) {
                  showToast('Fluid balance recorded successfully!')
                  setShowIoModal(false)
                  fetchData()
                } else {
                  const errData = await res.json()
                  showToast(errData.detail || 'Failed to record I&O', 'error')
                }
              }}
              className="space-y-4 text-xs"
            >
              <div>
                <label className="font-bold text-slate-700">Select Patient *</label>
                <select name="patient_id" defaultValue={modalTargetPatient?.patient_id} className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white" required>
                  {patients.map(p => (
                    <option key={p.patient_id} value={p.patient_id}>
                      {p.patient_name} (ID: {p.patient_id} • Bed: {p.bed_no})
                    </option>
                  ))}
                </select>
              </div>

              {/* INTAKE SECTION */}
              <div className="bg-sky-50/70 p-3.5 rounded-2xl border border-sky-200 space-y-2.5">
                <div className="font-black text-sky-900 uppercase text-[11px] flex items-center gap-1.5">
                  <span>📥</span>
                  <span>Fluid Intake (ml)</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="font-bold text-slate-600">Oral Water/Diet</label>
                    <input name="oral_in" type="number" min="0" max="10000" step="10" defaultValue="0" className="w-full bg-white border p-2 rounded-xl mt-1 font-bold text-slate-900" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600">IV Fluids</label>
                    <input name="iv_in" type="number" min="0" max="10000" step="10" defaultValue="0" className="w-full bg-white border p-2 rounded-xl mt-1 font-bold text-slate-900" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600">Blood / Plasma</label>
                    <input name="blood_in" type="number" min="0" max="10000" step="10" defaultValue="0" className="w-full bg-white border p-2 rounded-xl mt-1 font-bold text-slate-900" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600">Tube / Other In</label>
                    <input name="other_in" type="number" min="0" max="10000" step="10" defaultValue="0" className="w-full bg-white border p-2 rounded-xl mt-1 font-bold text-slate-900" />
                  </div>
                </div>
              </div>

              {/* OUTPUT SECTION */}
              <div className="bg-rose-50/70 p-3.5 rounded-2xl border border-rose-200 space-y-2.5">
                <div className="font-black text-rose-900 uppercase text-[11px] flex items-center gap-1.5">
                  <span>📤</span>
                  <span>Fluid Output (ml)</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div>
                    <label className="font-bold text-slate-600">Urine (ml)</label>
                    <input name="urine_out" type="number" min="0" max="10000" step="10" defaultValue="0" className="w-full bg-white border p-2 rounded-xl mt-1 font-bold text-slate-900" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600">Vomitus (ml)</label>
                    <input name="vomit_out" type="number" min="0" max="10000" step="10" defaultValue="0" className="w-full bg-white border p-2 rounded-xl mt-1 font-bold text-slate-900" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600">Surgical Drain</label>
                    <input name="drain_out" type="number" min="0" max="10000" step="10" defaultValue="0" className="w-full bg-white border p-2 rounded-xl mt-1 font-bold text-slate-900" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600">Stool Output</label>
                    <input name="stool_out" type="number" min="0" max="10000" step="10" defaultValue="0" className="w-full bg-white border p-2 rounded-xl mt-1 font-bold text-slate-900" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600">Other Out (ml)</label>
                    <input name="other_out" type="number" min="0" max="10000" step="10" defaultValue="0" className="w-full bg-white border p-2 rounded-xl mt-1 font-bold text-slate-900" />
                  </div>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Clinical Notes</label>
                <textarea name="notes" placeholder="Catheter status, fluid color, patient hydration..." className="w-full bg-slate-50 border p-2 rounded-xl mt-1 h-14 font-medium text-slate-900 focus:bg-white" />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setShowIoModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-[#0D4ED8] hover:bg-blue-700 text-white font-black shadow-md">
                  Save I&O Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. NURSING PROGRESS NOTES MODAL */}
      {showNoteModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 animate-scaleUp max-h-[90vh] overflow-y-auto custom-scrollbar">
            <h3 className="text-base font-black text-slate-900 mb-1">Add Nursing Progress Note</h3>
            <p className="text-xs text-slate-500 mb-3 font-medium">SOAP Documentation • Care Delivery • Patient Response</p>

            <form
              onSubmit={async (e: any) => {
                e.preventDefault()
                const fd = new FormData(e.target)
                const payload = {
                  patient_id: fd.get('patient_id'),
                  note_type: fd.get('note_type'),
                  patient_condition: fd.get('patient_condition'),
                  complaints: fd.get('complaints'),
                  observations: fd.get('observations'),
                  interventions: fd.get('interventions'),
                  notes: fd.get('notes'),
                  nurse_name: user?.full_name || user?.name || 'Staff Nurse'
                }

                const res = await nurseFetch('/api/v1/nurse/notes', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload)
                })
                if (res.ok) {
                  showToast('Nursing progress note documented!')
                  setShowNoteModal(false)
                  fetchData()
                } else {
                  const errData = await res.json()
                  showToast(errData.detail || 'Failed to save note', 'error')
                }
              }}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="font-bold text-slate-700">Select Patient *</label>
                <select name="patient_id" defaultValue={modalTargetPatient?.patient_id} className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white" required>
                  {patients.map(p => (
                    <option key={p.patient_id} value={p.patient_id}>
                      {p.patient_name} (ID: {p.patient_id} • Bed: {p.bed_no})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Note Category</label>
                  <select name="note_type" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white">
                    <option value="SOAP">SOAP Note</option>
                    <option value="PROGRESS">Progress / Routine Round</option>
                    <option value="POST_OP">Post-Operative Care</option>
                    <option value="INCIDENT">Clinical Incident Note</option>
                    <option value="DOCTOR_COMM">Doctor Communication</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Patient Condition</label>
                  <select name="patient_condition" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white">
                    <option>Stable & Comfortable</option>
                    <option>Improving</option>
                    <option>Guarded</option>
                    <option>Critical / Unstable</option>
                    <option>Deteriorating</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Subjective Complaints & Symptoms</label>
                <input name="complaints" placeholder="E.g. Mild headache, dry cough, abdominal discomfort..." className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-medium text-slate-900 focus:bg-white" />
              </div>

              <div>
                <label className="font-bold text-slate-700">Nursing Interventions Taken</label>
                <input name="interventions" placeholder="E.g. Administered prescribed analgesics, adjusted oxygen to 2L..." className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-medium text-slate-900 focus:bg-white" />
              </div>

              <div>
                <label className="font-bold text-slate-700">Detailed Clinical Note / Evaluation *</label>
                <textarea name="notes" placeholder="Comprehensive evaluation, patient response, care plan..." required className="w-full bg-slate-50 border p-2 rounded-xl mt-1 h-20 font-medium text-slate-900 focus:bg-white" />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setShowNoteModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-[#0D4ED8] hover:bg-blue-700 text-white font-black shadow-md">
                  Save Progress Note
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. COMPREHENSIVE NURSING ASSESSMENT MODAL */}
      {showAssessmentModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-xl w-full shadow-2xl border border-slate-100 animate-scaleUp max-h-[90vh] overflow-y-auto custom-scrollbar">
            <h3 className="text-base font-black text-slate-900 mb-1">New Systematic Nursing Assessment</h3>
            <p className="text-xs text-slate-500 mb-3 font-medium">Head-to-Toe Systematic Evaluation & Risk Stratification</p>

            <form
              onSubmit={async (e: any) => {
                e.preventDefault()
                const fd = new FormData(e.target)
                const painLvl = parseInt(fd.get('pain_level') as string) || 0

                const payload = {
                  patient_id: fd.get('patient_id'),
                  assessment_type: fd.get('assessment_type'),
                  consciousness: fd.get('consciousness'),
                  pain_level: painLvl,
                  mobility: fd.get('mobility'),
                  respiratory: fd.get('respiratory'),
                  skin_condition: fd.get('skin_condition'),
                  fall_risk: fd.get('fall_risk'),
                  infection_risk: fd.get('infection_risk'),
                  allergies: fd.get('allergies'),
                  notes: fd.get('notes'),
                  nurse_name: user?.full_name || user?.name || 'Staff Nurse'
                }

                const res = await nurseFetch('/api/v1/nurse/assessments', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload)
                })
                if (res.ok) {
                  showToast('Nursing assessment saved successfully!')
                  setShowAssessmentModal(false)
                  fetchData()
                } else {
                  const errData = await res.json()
                  showToast(errData.detail || 'Failed to save assessment', 'error')
                }
              }}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="font-bold text-slate-700">Select Patient *</label>
                <select name="patient_id" defaultValue={modalTargetPatient?.patient_id} className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white" required>
                  {patients.map(p => (
                    <option key={p.patient_id} value={p.patient_id}>
                      {p.patient_name} (ID: {p.patient_id} • Bed: {p.bed_no})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Assessment Type</label>
                  <select name="assessment_type" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900">
                    <option value="INITIAL">Initial Admission</option>
                    <option value="SHIFT_ROUND">Shift Round</option>
                    <option value="POST_OP">Post-Operative</option>
                    <option value="FOCUSED">Focused Check</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Level of Consciousness</label>
                  <select name="consciousness" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900">
                    <option>Alert & Oriented</option>
                    <option>Lethargic / Drowsy</option>
                    <option>Confused</option>
                    <option>Unresponsive</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Pain Level (0 - 10)</label>
                  <input name="pain_level" type="number" min="0" max="10" step="1" defaultValue="0" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900" />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Fall Risk</label>
                  <select name="fall_risk" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-black text-amber-700">
                    <option value="LOW">LOW Risk</option>
                    <option value="MEDIUM">MEDIUM Risk</option>
                    <option value="HIGH">HIGH Risk (Fall Protocol)</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Infection Risk</label>
                  <select name="infection_risk" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900">
                    <option value="LOW">LOW</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH (Contact Precautions)</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Mobility Status</label>
                  <select name="mobility" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900">
                    <option>Independent</option>
                    <option>Assisted with 1</option>
                    <option>Wheelchair Bound</option>
                    <option>Bedridden / Strict Bedrest</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Respiratory Assessment</label>
                  <select name="respiratory" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900">
                    <option>Clear / Unlabored</option>
                    <option>Shallow / Tachypneic</option>
                    <option>Wheezing / Bronchospasm</option>
                    <option>Crackles at Bases</option>
                    <option>Oxygen via Cannula</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Skin Integrity & Pressure Ulcers</label>
                  <select name="skin_condition" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900">
                    <option>Intact / Warm & Dry</option>
                    <option>Stage 1 Erythema</option>
                    <option>Stage 2 Breakdown</option>
                    <option>Surgical Dressing Dry</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Known Allergies</label>
                <input name="allergies" placeholder="E.g. NKDA or Penicillin / Sulfa..." className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900" />
              </div>

              <div>
                <label className="font-bold text-slate-700">Assessment Summary & Clinical Plan</label>
                <textarea name="notes" placeholder="Systematic findings, nurse recommendations, care instructions..." className="w-full bg-slate-50 border p-2 rounded-xl mt-1 h-16 font-medium text-slate-900" />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setShowAssessmentModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-black shadow-md">
                  Complete Assessment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. SHIFT HANDOVER (SBAR) MODAL */}
      {showHandoverModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-xl w-full shadow-2xl border border-slate-100 animate-scaleUp max-h-[90vh] overflow-y-auto custom-scrollbar">
            <h3 className="text-base font-black text-slate-900 mb-1">Prepare Shift Handover (SBAR)</h3>
            <p className="text-xs text-slate-500 mb-3 font-medium">Standardized Bedside Clinical Handover Protocol</p>

            <form
              onSubmit={async (e: any) => {
                e.preventDefault()
                const fd = new FormData(e.target)
                const payload = {
                  ward_name: fd.get('ward_name'),
                  shift: fd.get('shift'),
                  from_nurse_name: user?.full_name || user?.name || 'Staff Nurse',
                  to_nurse_name: fd.get('to_nurse_name') || 'Incoming Staff Nurse',
                  critical_notes: fd.get('critical_notes'),
                  pending_tasks_notes: fd.get('pending_tasks_notes')
                }

                const res = await nurseFetch('/api/v1/nurse/handover', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload)
                })
                if (res.ok) {
                  showToast('Shift handover generated and ready for incoming nurse!')
                  setShowHandoverModal(false)
                  fetchData()
                } else {
                  const errData = await res.json()
                  showToast(errData.detail || 'Failed to submit handover', 'error')
                }
              }}
              className="space-y-3.5 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Ward *</label>
                  <select name="ward_name" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white" required>
                    <option>General Female Ward</option>
                    <option>General Male Ward</option>
                    <option>ICU / Critical Care Unit</option>
                    <option>Maternity Ward</option>
                    <option>Pediatric Ward</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Handover Shift *</label>
                  <select name="shift" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white" required>
                    <option value="Morning">Morning to Afternoon Handover</option>
                    <option value="Afternoon">Afternoon to Night Handover</option>
                    <option value="Night">Night to Morning Handover</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Incoming Nurse Name</label>
                <input name="to_nurse_name" placeholder="E.g. Fadumo Warsame (RN)" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900" />
              </div>

              <div>
                <label className="font-bold text-slate-700">Critical Patient Alerts & High Priority Cases *</label>
                <textarea
                  name="critical_notes"
                  defaultValue={
                    criticalPatients.length > 0
                      ? criticalPatients.map(p => `• Bed ${p.bed_no} (${p.patient_name || p.full_name}): ${p.issue || 'Monitoring vital signs'}`).join('\n')
                      : '• All admitted patients currently stable. No acute emergencies on this shift.'
                  }
                  required
                  className="w-full bg-slate-50 border p-2 rounded-xl mt-1 h-20 font-medium text-slate-900 focus:bg-white"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700">Pending Lab Tests, Meds & Doctor Orders</label>
                <textarea
                  name="pending_tasks_notes"
                  defaultValue={
                    tasks.filter(t => t.status !== 'COMPLETED').length > 0
                      ? tasks.filter(t => t.status !== 'COMPLETED').slice(0, 4).map(t => `• [${t.priority}] ${t.title} (${t.due_time || 'Next Shift'})`).join('\n')
                      : '• All routine medication rounds administered. Evening drip line checks pending.'
                  }
                  className="w-full bg-slate-50 border p-2 rounded-xl mt-1 h-18 font-medium text-slate-900 focus:bg-white"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setShowHandoverModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-[#0D4ED8] hover:bg-blue-700 text-white font-black shadow-md">
                  Submit Handover
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. INCIDENT SAFETY REPORT MODAL */}
      {showIncidentModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 animate-scaleUp max-h-[90vh] overflow-y-auto custom-scrollbar">
            <h3 className="text-base font-black text-slate-900 mb-1">Report Clinical Safety Incident</h3>
            <p className="text-xs text-slate-500 mb-3 font-medium">Internal Hospital Quality & Patient Safety Governance</p>

            <form
              onSubmit={async (e: any) => {
                e.preventDefault()
                const fd = new FormData(e.target)
                const payload = {
                  incident_type: fd.get('incident_type'),
                  location: fd.get('location'),
                  patient_name: fd.get('patient_name') || 'General Ward Incident',
                  description: fd.get('description'),
                  immediate_action: fd.get('immediate_action'),
                  nurse_name: user?.full_name || user?.name || 'Staff Nurse'
                }

                const res = await nurseFetch('/api/v1/nurse/incidents', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload)
                })
                if (res.ok) {
                  showToast('Incident report dispatched to Matron & Quality Officer!')
                  setShowIncidentModal(false)
                  fetchData()
                } else {
                  const errData = await res.json()
                  showToast(errData.detail || 'Failed to submit report', 'error')
                }
              }}
              className="space-y-3.5 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Incident Classification *</label>
                  <select name="incident_type" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white" required>
                    <option>Medication Near-Miss / Error</option>
                    <option>Patient Fall / Slip</option>
                    <option>IV Extravasation / Phlebitis</option>
                    <option>Equipment Failure</option>
                    <option>Adverse Drug Reaction</option>
                    <option>Pressure Injury Discovery</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Location / Ward Bed *</label>
                  <input name="location" defaultValue="General Female Ward (Bed 02)" required className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900" />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Involved Patient (Optional)</label>
                <input name="patient_name" placeholder="Patient Full Name" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-medium text-slate-900" />
              </div>

              <div>
                <label className="font-bold text-slate-700">Description of Event *</label>
                <textarea name="description" placeholder="Exact timeline and factual observations of the incident..." required className="w-full bg-slate-50 border p-2 rounded-xl mt-1 h-18 font-medium text-slate-900" />
              </div>

              <div>
                <label className="font-bold text-slate-700">Immediate Corrective Actions Taken *</label>
                <textarea name="immediate_action" placeholder="Patient assessed by doctor, vitals stabilized, medication stopped..." required className="w-full bg-slate-50 border p-2 rounded-xl mt-1 h-16 font-medium text-slate-900" />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setShowIncidentModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black shadow-md">
                  Submit Safety Report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. WOUND CARE & DRESSING MODAL */}
      {showWoundModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 animate-scaleUp">
            <h3 className="text-base font-black text-slate-900 mb-1">Document Wound Care & Dressing</h3>
            <p className="text-xs text-slate-500 mb-3 font-medium">Sterile dressing change & wound healing tracking</p>

            <form
              onSubmit={async (e: any) => {
                e.preventDefault()
                const fd = new FormData(e.target)
                const payload = {
                  patient_id: fd.get('patient_id'),
                  wound_location: fd.get('wound_location'),
                  wound_condition: fd.get('wound_condition'),
                  dressing_type: fd.get('dressing_type'),
                  infection_signs: fd.get('infection_signs'),
                  nurse_name: user?.full_name || user?.name || 'Staff Nurse',
                  notes: fd.get('notes')
                }

                const res = await nurseFetch('/api/v1/nurse/wound-care', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload)
                })
                if (res.ok) {
                  showToast('Wound care documented!')
                  setShowWoundModal(false)
                  fetchData()
                } else {
                  const errData = await res.json()
                  showToast(errData.detail || 'Failed to save wound care', 'error')
                }
              }}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="font-bold text-slate-700">Select Patient *</label>
                <select name="patient_id" defaultValue={modalTargetPatient?.patient_id} className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white" required>
                  {patients.map(p => (
                    <option key={p.patient_id} value={p.patient_id}>
                      {p.patient_name} (ID: {p.patient_id} • Bed: {p.bed_no})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Wound Anatomical Location *</label>
                  <input name="wound_location" defaultValue="Surgical Abdominal Incision" required className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900" />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Wound Healing Stage</label>
                  <select name="wound_condition" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900">
                    <option>Clean & Granulating</option>
                    <option>Epithelializing (Healing)</option>
                    <option>Slough Present (Debridement needed)</option>
                    <option>Stage 1 Pressure Ulcer</option>
                    <option>Stage 2 Pressure Ulcer</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Dressing Type Applied *</label>
                  <select name="dressing_type" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900">
                    <option>Sterile Gauze & Povidone</option>
                    <option>Hydrocolloid Dressing</option>
                    <option>Foam Dressing</option>
                    <option>Alginate Dressing</option>
                    <option>Transparent Film (Tegaderm)</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Infection Signs</label>
                  <select name="infection_signs" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900">
                    <option>None (Clean & Odorless)</option>
                    <option>Mild Erythema / Heat</option>
                    <option>Purulent Drainage Noted</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Care Notes & Next Due</label>
                <textarea name="notes" placeholder="Cleaned with 0.9% NS, dry sterile pad applied, next dressing due tomorrow..." className="w-full bg-slate-50 border p-2 rounded-xl mt-1 h-16 font-medium text-slate-900" />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setShowWoundModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black shadow-md">
                  Save Dressing Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 8. PATIENT EDUCATION MODAL */}
      {showEduModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 animate-scaleUp">
            <h3 className="text-base font-black text-slate-900 mb-1">Document Patient & Caregiver Education</h3>
            <p className="text-xs text-slate-500 mb-3 font-medium">Health Literacy • Disease Management • Medication Adherence</p>

            <form
              onSubmit={async (e: any) => {
                e.preventDefault()
                const fd = new FormData(e.target)
                const payload = {
                  patient_id: fd.get('patient_id'),
                  topic: fd.get('topic'),
                  recipient: fd.get('recipient'),
                  understanding_level: fd.get('understanding_level'),
                  education_details: fd.get('education_details'),
                  nurse_name: user?.full_name || user?.name || 'Staff Nurse'
                }

                const res = await nurseFetch('/api/v1/nurse/education', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload)
                })
                if (res.ok) {
                  showToast('Patient education documented!')
                  setShowEduModal(false)
                  fetchData()
                } else {
                  const errData = await res.json()
                  showToast(errData.detail || 'Failed to save education record', 'error')
                }
              }}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="font-bold text-slate-700">Select Patient *</label>
                <select name="patient_id" defaultValue={modalTargetPatient?.patient_id} className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white" required>
                  {patients.map(p => (
                    <option key={p.patient_id} value={p.patient_id}>
                      {p.patient_name} (ID: {p.patient_id} • Bed: {p.bed_no})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700">Education Topic *</label>
                <input name="topic" defaultValue="Medication Administration & Insulin Injection Technique" required className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Learner / Recipient</label>
                  <select name="recipient" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900">
                    <option>Patient & Primary Caregiver</option>
                    <option>Patient Only</option>
                    <option>Caregiver / Family Only</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Comprehension Level</label>
                  <select name="understanding_level" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900">
                    <option>Good Comprehension (Teach-Back Passed)</option>
                    <option>Moderate Understanding</option>
                    <option>Needs Reinforcement</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Details / Instructions Given *</label>
                <textarea name="education_details" placeholder="Taught patient subcutaneous insulin injection sites, hypoglycemia warning signs..." required className="w-full bg-slate-50 border p-2 rounded-xl mt-1 h-18 font-medium text-slate-900" />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setShowEduModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black shadow-md">
                  Save Education Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 9. DISCHARGE PLANNING MODAL */}
      {showDischargeModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 animate-scaleUp">
            <h3 className="text-base font-black text-slate-900 mb-1">Nursing Discharge Care Plan</h3>
            <p className="text-xs text-slate-500 mb-3 font-medium">Safe discharge checklist, medication handover, and follow-up</p>

            <form
              onSubmit={async (e: any) => {
                e.preventDefault()
                const fd = new FormData(e.target)
                const selectedPid = String(fd.get('patient_id') || '')
                const matchedPat = patients.find(p => String(p.patient_id) === selectedPid)
                const payload = {
                  patient_id: selectedPid,
                  admission_id: matchedPat?.admission_id || modalTargetPatient?.admission_id || undefined,
                  patient_condition: fd.get('patient_condition'),
                  med_instructions: fd.get('med_instructions'),
                  follow_up_instructions: fd.get('follow_up_instructions'),
                  nursing_summary: fd.get('nursing_summary'),
                  nurse_name: user?.full_name || user?.name || 'Staff Nurse'
                }

                const res = await nurseFetch('/api/v1/nurse/discharge', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload)
                })
                if (res.ok) {
                  showToast('Discharge care plan finalized!')
                  setShowDischargeModal(false)
                  fetchData()
                } else {
                  const errData = await res.json()
                  showToast(errData.detail || 'Failed to finalize discharge', 'error')
                }
              }}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="font-bold text-slate-700">Select Patient *</label>
                <select name="patient_id" defaultValue={modalTargetPatient?.patient_id} className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900 focus:bg-white" required>
                  {patients.map(p => (
                    <option key={p.patient_id} value={p.patient_id}>
                      {p.patient_name} (ID: {p.patient_id} • Bed: {p.bed_no})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700">Patient Condition at Discharge</label>
                <input name="patient_condition" defaultValue="Ambulatory, vitals stable, pain managed (2/10)" required className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900" />
              </div>

              <div>
                <label className="font-bold text-slate-700">Discharge Medication Handover</label>
                <input name="med_instructions" defaultValue="Full course of oral antibiotics & analgesics handed over with written instructions." className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-medium text-slate-900" />
              </div>

              <div>
                <label className="font-bold text-slate-700">OPD Follow-Up Instructions</label>
                <input name="follow_up_instructions" defaultValue="Return to Hospital OPD in 7 days for wound inspection." className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-medium text-slate-900" />
              </div>

              <div>
                <label className="font-bold text-slate-700">Nursing Discharge Summary *</label>
                <textarea name="nursing_summary" placeholder="Summary of hospital stay, instructions given, caregiver confirmed understanding..." required className="w-full bg-slate-50 border p-2 rounded-xl mt-1 h-16 font-medium text-slate-900" />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setShowDischargeModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black shadow-md">
                  Finalize Discharge
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 👶 MODAL 1: NEWBORN BABY REGISTRATION & DELIVERY SUITE */}
      {/* ======================================================== */}
      {showNewbornModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white w-full max-w-3xl rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5 border border-slate-200 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-pink-100 text-pink-700 flex items-center justify-center text-2xl font-black shrink-0 shadow-inner">
                  👶
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 leading-tight">
                    Newborn Baby Registration &amp; Delivery Suite
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Official maternity birth registration, measurements, and APGAR scoring
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowNewbornModal(false)}
                className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 font-black text-slate-600 flex items-center justify-center cursor-pointer transition-colors"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const form = e.currentTarget
                const formData = new FormData(form)
                const motherId = formData.get('mother_id') as string
                const selPatient = patients.find(p => p.patient_id === motherId) || maternityMothers.find(m => m.patient_id === motherId)
                const motherName = selPatient?.patient_name || selPatient?.full_name || formData.get('mother_name_manual') as string || 'Admitted Mother'

                const total1 = apgar1Scores.hr + apgar1Scores.resp + apgar1Scores.tone + apgar1Scores.reflex + apgar1Scores.color
                const total5 = apgar5Scores.hr + apgar5Scores.resp + apgar5Scores.tone + apgar5Scores.reflex + apgar5Scores.color

                const payload = {
                  action: 'NEWBORN_DELIVERY',
                  mother_id: motherId,
                  mother_name: motherName,
                  baby_name: formData.get('baby_name') || `Baby of ${motherName}`,
                  gender: formData.get('gender') || 'Male',
                  birth_datetime: formData.get('birth_datetime') || new Date().toISOString(),
                  gestational_age_weeks: Number(formData.get('gestational_age_weeks')) || 39,
                  delivery_type: formData.get('delivery_type') || 'Spontaneous Vaginal Delivery (SVD)',
                  birth_weight_kg: Number(formData.get('birth_weight_kg')) || 3.2,
                  head_circumference_cm: Number(formData.get('head_circumference_cm')) || 34.5,
                  length_cm: Number(formData.get('length_cm')) || 50.0,
                  apgar_1min: total1,
                  apgar_5min: total5,
                  resuscitation_required: formData.get('resuscitation_required') === 'on',
                  cry_at_birth: formData.get('cry_at_birth') || 'Immediate & Vigorous',
                  cord_clamping_status: formData.get('cord_clamping_status') || 'Delayed Cord Clamping (DCC) Done',
                  vitamin_k_administered: formData.get('vitamin_k_administered') === 'on',
                  eye_ointment_applied: formData.get('eye_ointment_applied') === 'on',
                  bcg_polio_given: formData.get('bcg_polio_given') === 'on',
                  birth_attendant: formData.get('birth_attendant') || user?.full_name || user?.name || 'Staff Nurse (Midwife)',
                  pediatrician_attending: formData.get('pediatrician_attending') || 'Dr. Mohamed Warsame (Consultant)',
                  admission_ward: formData.get('admission_ward') || 'Maternity Ward (Rooming-in)',
                  bed_no: formData.get('bed_no') || selPatient?.bed_no || 'L&D-01',
                  maternal_blood_group: formData.get('maternal_blood_group') || selPatient?.blood_group || 'O+',
                  status: (total5 < 7 || formData.get('resuscitation_required') === 'on' || (formData.get('admission_ward') as string)?.includes('NICU')) ? 'NICU_ADMITTED' : 'HEALTHY',
                  notes: formData.get('notes') || ''
                }

                const res = await nurseFetch('/api/v1/nurse/maternity', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload)
                })

                if (res.ok) {
                  showToast('Newborn baby successfully registered in birth registry!')
                  setShowNewbornModal(false)
                  fetchData()
                } else {
                  const errData = await res.json()
                  showToast(errData.detail || 'Failed to register newborn baby', 'error')
                }
              }}
              className="space-y-4 text-xs max-h-[72vh] overflow-y-auto pr-1"
            >
              {/* Mother & Baby Identification */}
              <div className="bg-slate-50/80 p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="font-black text-slate-900 uppercase text-[11px] flex items-center justify-between">
                  <span>1. Mother &amp; Newborn Demographics</span>
                  <span className="text-[10px] text-pink-700 bg-pink-100 px-2 py-0.5 rounded font-bold">Maternal Linkage</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700">Admitted Mother *</label>
                    <select
                      name="mother_id"
                      defaultValue={patients.find(p => p.gender === 'Female')?.patient_id || patients[0]?.patient_id || ''}
                      className="w-full bg-white border p-2.5 rounded-xl mt-1 font-bold text-slate-900"
                      required
                    >
                      {patients.map(p => (
                        <option key={p.patient_id} value={p.patient_id}>
                          {p.patient_name} (ID: #{p.patient_id} • Bed: {p.bed_no})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700">Baby Full Name</label>
                    <input
                      name="baby_name"
                      placeholder="e.g. Baby of Fatuma Ahmed (or Given Name)"
                      className="w-full bg-white border p-2.5 rounded-xl mt-1 font-bold text-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="font-bold text-slate-700">Gender *</label>
                    <select name="gender" defaultValue="Male" className="w-full bg-white border p-2 rounded-xl mt-1 font-black text-slate-900" required>
                      <option value="Male">👦 Male</option>
                      <option value="Female">👧 Female</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700">Birth Date &amp; Time *</label>
                    <input
                      name="birth_datetime"
                      type="datetime-local"
                      defaultValue={new Date().toISOString().slice(0, 16)}
                      required
                      className="w-full bg-white border p-2 rounded-xl mt-1 font-bold text-slate-900 text-[11px]"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-700">Gestational Age</label>
                    <input
                      name="gestational_age_weeks"
                      type="number"
                      min="24"
                      max="44"
                      defaultValue="39"
                      required
                      className="w-full bg-white border p-2 rounded-xl mt-1 font-bold text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-700">Maternal Blood</label>
                    <select name="maternal_blood_group" defaultValue="O+" className="w-full bg-white border p-2 rounded-xl mt-1 font-bold text-slate-900">
                      <option value="O+">O+</option>
                      <option value="A+">A+</option>
                      <option value="B+">B+</option>
                      <option value="AB+">AB+</option>
                      <option value="O-">O-</option>
                      <option value="A-">A-</option>
                      <option value="B-">B-</option>
                      <option value="AB-">AB-</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Physical Measurements & Delivery Mode */}
              <div className="bg-slate-50/80 p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="font-black text-slate-900 uppercase text-[11px] flex items-center justify-between">
                  <span>2. Delivery Mode &amp; Physical Measurements</span>
                  <span className="text-[10px] text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded font-bold">Biometrics</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700">Mode of Delivery *</label>
                    <select name="delivery_type" defaultValue="Spontaneous Vaginal Delivery (SVD)" className="w-full bg-white border p-2.5 rounded-xl mt-1 font-bold text-slate-900" required>
                      <option value="Spontaneous Vaginal Delivery (SVD)">Spontaneous Vaginal Delivery (SVD)</option>
                      <option value="Emergency Caesarean Section (EM C-Section)">Emergency Caesarean Section (C-Section)</option>
                      <option value="Elective Caesarean Section (EL C-Section)">Elective Caesarean Section (C-Section)</option>
                      <option value="Vacuum-Assisted Vaginal Delivery">Vacuum-Assisted Vaginal Delivery</option>
                      <option value="Forceps-Assisted Delivery">Forceps-Assisted Delivery</option>
                      <option value="Assisted Breech Delivery">Assisted Breech Delivery</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700">Cord Clamping Status</label>
                    <select name="cord_clamping_status" defaultValue="Delayed Cord Clamping (DCC) Done" className="w-full bg-white border p-2.5 rounded-xl mt-1 font-medium text-slate-900">
                      <option value="Delayed Cord Clamping (DCC) Done">Delayed Cord Clamping (DCC) Done (&gt;1 min)</option>
                      <option value="Immediate Cord Clamping (Resuscitation/Maternal)">Immediate Cord Clamping (Clinical Indication)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="font-bold text-slate-700">Birth Weight (kg) *</label>
                    <input
                      name="birth_weight_kg"
                      type="number"
                      step="0.01"
                      min="0.5"
                      max="7.0"
                      defaultValue="3.25"
                      required
                      className="w-full bg-white border p-2 rounded-xl mt-1 font-black text-emerald-800 text-sm"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-700">Length (cm)</label>
                    <input
                      name="length_cm"
                      type="number"
                      step="0.1"
                      min="20"
                      max="70"
                      defaultValue="50.0"
                      required
                      className="w-full bg-white border p-2 rounded-xl mt-1 font-bold text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-700">Head Circumference (cm)</label>
                    <input
                      name="head_circumference_cm"
                      type="number"
                      step="0.1"
                      min="20"
                      max="50"
                      defaultValue="34.5"
                      required
                      className="w-full bg-white border p-2 rounded-xl mt-1 font-bold text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Interactive APGAR Score Calculator */}
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50/70 p-4 rounded-2xl border border-blue-200 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <span className="font-black text-blue-900 uppercase text-[11px] block">
                      3. Interactive APGAR Scoring Calculator
                    </span>
                    <span className="text-[10px] text-slate-500 font-medium">Standard 5-parameter newborn vitality scoring</span>
                  </div>
                  
                  <div className="flex items-center gap-3">
                    <div className="text-center bg-white px-3 py-1.5 rounded-xl border border-blue-300 shadow-xs">
                      <span className="text-[9px] font-black uppercase text-slate-400 block">1-Min APGAR</span>
                      <span className="text-base font-black text-[#0D4ED8]">
                        {apgar1Scores.hr + apgar1Scores.resp + apgar1Scores.tone + apgar1Scores.reflex + apgar1Scores.color}/10
                      </span>
                    </div>

                    <div className="text-center bg-white px-3 py-1.5 rounded-xl border border-emerald-300 shadow-xs">
                      <span className="text-[9px] font-black uppercase text-slate-400 block">5-Min APGAR</span>
                      <span className="text-base font-black text-emerald-700">
                        {apgar5Scores.hr + apgar5Scores.resp + apgar5Scores.tone + apgar5Scores.reflex + apgar5Scores.color}/10
                      </span>
                    </div>
                  </div>
                </div>

                {/* 1-Minute APGAR Matrix */}
                <div className="bg-white p-3 rounded-xl border border-blue-200/80 space-y-2">
                  <span className="text-[10px] font-black uppercase text-blue-800 tracking-wider block">1-Minute APGAR Parameters:</span>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-[11px]">
                    <div>
                      <span className="font-bold text-slate-600 block mb-1">Heart Rate</span>
                      <select
                        value={apgar1Scores.hr}
                        onChange={(e) => setApgar1Scores({ ...apgar1Scores, hr: Number(e.target.value) })}
                        className="w-full bg-slate-50 border p-1.5 rounded-lg font-bold text-slate-800"
                      >
                        <option value={0}>0: Absent</option>
                        <option value={1}>1: &lt;100 bpm</option>
                        <option value={2}>2: &gt;100 bpm</option>
                      </select>
                    </div>

                    <div>
                      <span className="font-bold text-slate-600 block mb-1">Respiration</span>
                      <select
                        value={apgar1Scores.resp}
                        onChange={(e) => setApgar1Scores({ ...apgar1Scores, resp: Number(e.target.value) })}
                        className="w-full bg-slate-50 border p-1.5 rounded-lg font-bold text-slate-800"
                      >
                        <option value={0}>0: Absent</option>
                        <option value={1}>1: Slow / Weak</option>
                        <option value={2}>2: Strong Cry</option>
                      </select>
                    </div>

                    <div>
                      <span className="font-bold text-slate-600 block mb-1">Muscle Tone</span>
                      <select
                        value={apgar1Scores.tone}
                        onChange={(e) => setApgar1Scores({ ...apgar1Scores, tone: Number(e.target.value) })}
                        className="w-full bg-slate-50 border p-1.5 rounded-lg font-bold text-slate-800"
                      >
                        <option value={0}>0: Flaccid</option>
                        <option value={1}>1: Some Flexion</option>
                        <option value={2}>2: Active Flexed</option>
                      </select>
                    </div>

                    <div>
                      <span className="font-bold text-slate-600 block mb-1">Reflex / Grimace</span>
                      <select
                        value={apgar1Scores.reflex}
                        onChange={(e) => setApgar1Scores({ ...apgar1Scores, reflex: Number(e.target.value) })}
                        className="w-full bg-slate-50 border p-1.5 rounded-lg font-bold text-slate-800"
                      >
                        <option value={0}>0: No Response</option>
                        <option value={1}>1: Grimace</option>
                        <option value={2}>2: Vigorous Cry</option>
                      </select>
                    </div>

                    <div>
                      <span className="font-bold text-slate-600 block mb-1">Skin Color</span>
                      <select
                        value={apgar1Scores.color}
                        onChange={(e) => setApgar1Scores({ ...apgar1Scores, color: Number(e.target.value) })}
                        className="w-full bg-slate-50 border p-1.5 rounded-lg font-bold text-slate-800"
                      >
                        <option value={0}>0: Blue / Pale</option>
                        <option value={1}>1: Acrocyanosis</option>
                        <option value={2}>2: Pink Body</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* 5-Minute APGAR Matrix */}
                <div className="bg-white p-3 rounded-xl border border-emerald-200/80 space-y-2">
                  <span className="text-[10px] font-black uppercase text-emerald-800 tracking-wider block">5-Minute APGAR Parameters:</span>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-[11px]">
                    <div>
                      <span className="font-bold text-slate-600 block mb-1">Heart Rate</span>
                      <select
                        value={apgar5Scores.hr}
                        onChange={(e) => setApgar5Scores({ ...apgar5Scores, hr: Number(e.target.value) })}
                        className="w-full bg-slate-50 border p-1.5 rounded-lg font-bold text-slate-800"
                      >
                        <option value={0}>0: Absent</option>
                        <option value={1}>1: &lt;100 bpm</option>
                        <option value={2}>2: &gt;100 bpm</option>
                      </select>
                    </div>

                    <div>
                      <span className="font-bold text-slate-600 block mb-1">Respiration</span>
                      <select
                        value={apgar5Scores.resp}
                        onChange={(e) => setApgar5Scores({ ...apgar5Scores, resp: Number(e.target.value) })}
                        className="w-full bg-slate-50 border p-1.5 rounded-lg font-bold text-slate-800"
                      >
                        <option value={0}>0: Absent</option>
                        <option value={1}>1: Slow / Weak</option>
                        <option value={2}>2: Strong Cry</option>
                      </select>
                    </div>

                    <div>
                      <span className="font-bold text-slate-600 block mb-1">Muscle Tone</span>
                      <select
                        value={apgar5Scores.tone}
                        onChange={(e) => setApgar5Scores({ ...apgar5Scores, tone: Number(e.target.value) })}
                        className="w-full bg-slate-50 border p-1.5 rounded-lg font-bold text-slate-800"
                      >
                        <option value={0}>0: Flaccid</option>
                        <option value={1}>1: Some Flexion</option>
                        <option value={2}>2: Active Flexed</option>
                      </select>
                    </div>

                    <div>
                      <span className="font-bold text-slate-600 block mb-1">Reflex / Grimace</span>
                      <select
                        value={apgar5Scores.reflex}
                        onChange={(e) => setApgar5Scores({ ...apgar5Scores, reflex: Number(e.target.value) })}
                        className="w-full bg-slate-50 border p-1.5 rounded-lg font-bold text-slate-800"
                      >
                        <option value={0}>0: No Response</option>
                        <option value={1}>1: Grimace</option>
                        <option value={2}>2: Vigorous Cry</option>
                      </select>
                    </div>

                    <div>
                      <span className="font-bold text-slate-600 block mb-1">Skin Color</span>
                      <select
                        value={apgar5Scores.color}
                        onChange={(e) => setApgar5Scores({ ...apgar5Scores, color: Number(e.target.value) })}
                        className="w-full bg-slate-50 border p-1.5 rounded-lg font-bold text-slate-800"
                      >
                        <option value={0}>0: Blue / Pale</option>
                        <option value={1}>1: Acrocyanosis</option>
                        <option value={2}>2: Pink Body</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Immediate Prophylaxis & Care Checklist */}
              <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200 space-y-2.5">
                <span className="font-black text-emerald-900 uppercase text-[11px] block">
                  4. Immediate Neonatal Prophylaxis &amp; Safety Checklist
                </span>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <label className="flex items-center gap-2 bg-white p-2.5 rounded-xl border border-emerald-200 font-bold text-slate-800 cursor-pointer">
                    <input name="vitamin_k_administered" type="checkbox" defaultChecked className="w-4 h-4 text-emerald-600 rounded" />
                    <span>💉 Vitamin K1 Given (1.0 mg IM)</span>
                  </label>

                  <label className="flex items-center gap-2 bg-white p-2.5 rounded-xl border border-emerald-200 font-bold text-slate-800 cursor-pointer">
                    <input name="eye_ointment_applied" type="checkbox" defaultChecked className="w-4 h-4 text-emerald-600 rounded" />
                    <span>👁️ Tetracycline Eye Ointment Applied</span>
                  </label>

                  <label className="flex items-center gap-2 bg-white p-2.5 rounded-xl border border-emerald-200 font-bold text-slate-800 cursor-pointer">
                    <input name="bcg_polio_given" type="checkbox" className="w-4 h-4 text-emerald-600 rounded" />
                    <span>💉 BCG &amp; OPV-0 Vaccines Given</span>
                  </label>

                  <label className="flex items-center gap-2 bg-white p-2.5 rounded-xl border border-emerald-200 font-bold text-slate-800 cursor-pointer">
                    <input name="resuscitation_required" type="checkbox" className="w-4 h-4 text-rose-600 rounded" />
                    <span className="text-rose-800">⚠️ Active Resuscitation Provided</span>
                  </label>
                </div>
              </div>

              {/* Attendants & Disposition */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Attending Midwife / Nurse *</label>
                  <input
                    name="birth_attendant"
                    defaultValue={user?.full_name || user?.name || 'Staff Nurse'}
                    required
                    className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700">Pediatrician / Obstetrician</label>
                  <input
                    name="pediatrician_attending"
                    defaultValue="Dr. Mohamed Warsame, MD"
                    className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700">Admission Ward *</label>
                  <select name="admission_ward" defaultValue="Maternity Ward (Rooming-in)" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900" required>
                    <option value="Maternity Ward (Rooming-in)">Maternity Ward (Rooming-in)</option>
                    <option value="NICU - Neonatal Intensive Care">NICU (Special Care Baby Unit)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Delivery Notes / Maternal Observations</label>
                <textarea
                  name="notes"
                  placeholder="Normal spontaneous vertex delivery with clean amniotic fluid. Skin-to-skin contact initiated immediately..."
                  className="w-full bg-slate-50 border p-2 rounded-xl mt-1 h-14 font-medium text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowNewbornModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-pink-600 to-indigo-600 hover:from-pink-700 hover:to-indigo-700 text-white font-black shadow-lg transition-all active:scale-95 cursor-pointer flex items-center gap-2"
                >
                  <span>👶</span>
                  <span>Register Newborn &amp; Save Record</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 📈 MODAL 2: LABOR PARTOGRAPH ENTRY */}
      {/* ======================================================== */}
      {showPartographModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white w-full max-w-xl rounded-3xl p-6 sm:p-8 shadow-2xl space-y-4 border border-slate-200 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center text-xl font-black shrink-0">
                  📈
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 leading-tight">
                    Active Labor Partograph Entry
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">Log cervical dilation, FHR, and contraction dynamics</p>
                </div>
              </div>
              <button
                onClick={() => setShowPartographModal(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 font-black text-slate-600 flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const form = e.currentTarget
                const formData = new FormData(form)
                const motherId = formData.get('mother_id') as string
                const selPatient = patients.find(p => p.patient_id === motherId) || maternityMothers.find(m => m.patient_id === motherId)
                const motherName = selPatient?.patient_name || selPatient?.full_name || 'Admitted Mother'

                const payload = {
                  action: 'LABOR_PARTOGRAPH',
                  mother_id: motherId,
                  mother_name: motherName,
                  cervical_dilation_cm: Number(formData.get('cervical_dilation_cm')) || 4.0,
                  fetal_heart_rate_bpm: Number(formData.get('fetal_heart_rate_bpm')) || 140,
                  contractions_per_10min: Number(formData.get('contractions_per_10min')) || 3,
                  contraction_duration_sec: Number(formData.get('contraction_duration_sec')) || 40,
                  membrane_status: formData.get('membrane_status') || 'Intact',
                  liquor_color: formData.get('liquor_color') || 'Clear',
                  descent_of_head: formData.get('descent_of_head') || '4/5',
                  maternal_bp: formData.get('maternal_bp') || '120/80',
                  maternal_pulse: Number(formData.get('maternal_pulse')) || 80,
                  oxytocin_drops_min: Number(formData.get('oxytocin_drops_min')) || 0,
                  recorded_by: formData.get('recorded_by') || user?.full_name || user?.name || 'Staff Nurse',
                  notes: formData.get('notes') || ''
                }

                const res = await nurseFetch('/api/v1/nurse/maternity', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload)
                })

                if (res.ok) {
                  showToast('Labor partograph measurement logged!')
                  setShowPartographModal(false)
                  fetchData()
                } else {
                  const errData = await res.json()
                  showToast(errData.detail || 'Failed to log partograph', 'error')
                }
              }}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="font-bold text-slate-700">Mother in Labor *</label>
                <select name="mother_id" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900" required>
                  {patients.map(p => (
                    <option key={p.patient_id} value={p.patient_id}>
                      {p.patient_name} (ID: #{p.patient_id} • Bed: {p.bed_no})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Cervical Dilation (cm) *</label>
                  <input
                    name="cervical_dilation_cm"
                    type="number"
                    step="0.5"
                    min="0"
                    max="10"
                    defaultValue="5.0"
                    required
                    className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-black text-blue-700 text-sm"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700">Fetal Heart Rate (FHR bpm) *</label>
                  <input
                    name="fetal_heart_rate_bpm"
                    type="number"
                    min="60"
                    max="220"
                    defaultValue="140"
                    required
                    className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-black text-slate-900 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Contractions / 10 Mins</label>
                  <select name="contractions_per_10min" defaultValue="3" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900">
                    <option value="1">1 contraction</option>
                    <option value="2">2 contractions</option>
                    <option value="3">3 contractions (Active)</option>
                    <option value="4">4 contractions (Transition)</option>
                    <option value="5">5 contractions (Tachysystole)</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700">Duration (seconds)</label>
                  <input
                    name="contraction_duration_sec"
                    type="number"
                    defaultValue="40"
                    className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Membranes</label>
                  <select name="membrane_status" defaultValue="Intact" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-medium text-slate-900">
                    <option value="Intact">Intact</option>
                    <option value="Ruptured (Spontaneous)">Ruptured (Spontaneous SROM)</option>
                    <option value="Artificial Rupture (ARM)">Artificial Rupture (ARM)</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700">Liquor Color</label>
                  <select name="liquor_color" defaultValue="Clear" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-medium text-slate-900">
                    <option value="Clear">Clear</option>
                    <option value="Meconium Grade 1">Meconium Stained (Grade 1)</option>
                    <option value="Meconium Grade 2/3">Meconium Stained (Grade 2/3 - Thick)</option>
                    <option value="Blood Stained">Blood Stained</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Maternal BP</label>
                  <input name="maternal_bp" defaultValue="120/80" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900" />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Maternal Pulse (BPM)</label>
                  <input name="maternal_pulse" type="number" defaultValue="82" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900" />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Midwife / Nurse Signature *</label>
                <input
                  name="recorded_by"
                  defaultValue={user?.full_name || user?.name || 'Staff Nurse'}
                  required
                  className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setShowPartographModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-pink-600 hover:bg-pink-700 text-white font-black shadow-md">
                  Save Partograph Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 🤱 MODAL 3: POSTNATAL MOTHER & BABY CHECK */}
      {/* ======================================================== */}
      {showPostnatalModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white w-full max-w-xl rounded-3xl p-6 sm:p-8 shadow-2xl space-y-4 border border-slate-200 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center text-xl font-black shrink-0">
                  🤱
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 leading-tight">
                    Postnatal Mother &amp; Newborn Check
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">Postpartum hemorrhage assessment, lochia, and infant feeding</p>
                </div>
              </div>
              <button
                onClick={() => setShowPostnatalModal(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 font-black text-slate-600 flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const form = e.currentTarget
                const formData = new FormData(form)
                const motherId = formData.get('mother_id') as string
                const selPatient = patients.find(p => p.patient_id === motherId) || maternityMothers.find(m => m.patient_id === motherId)
                const motherName = selPatient?.patient_name || selPatient?.full_name || 'Admitted Mother'

                const payload = {
                  action: 'POSTNATAL_CHECK',
                  mother_id: motherId,
                  mother_name: motherName,
                  hours_postpartum: Number(formData.get('hours_postpartum')) || 2,
                  fundal_height: formData.get('fundal_height') || 'At Umbilicus, Well Contracted',
                  lochia_amount: formData.get('lochia_amount') || 'Moderate Rubra',
                  perineum_status: formData.get('perineum_status') || 'Intact / Healing Well',
                  pph_risk_level: formData.get('pph_risk_level') || 'LOW',
                  blood_pressure: formData.get('blood_pressure') || '118/76',
                  pulse: Number(formData.get('pulse')) || 78,
                  temperature: Number(formData.get('temperature')) || 98.4,
                  baby_feeding_method: formData.get('baby_feeding_method') || 'Exclusive Breastfeeding',
                  baby_temperature: Number(formData.get('baby_temperature')) || 98.6,
                  baby_cry_tone: 'Normal Vigorous',
                  meconium_passed: true,
                  urine_passed: true,
                  nurse_name: formData.get('nurse_name') || user?.full_name || user?.name || 'Staff Nurse',
                  notes: formData.get('notes') || ''
                }

                const res = await nurseFetch('/api/v1/nurse/maternity', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload)
                })

                if (res.ok) {
                  showToast('Postnatal mother & baby check saved!')
                  setShowPostnatalModal(false)
                  fetchData()
                } else {
                  const errData = await res.json()
                  showToast(errData.detail || 'Failed to save postnatal check', 'error')
                }
              }}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="font-bold text-slate-700">Mother *</label>
                <select name="mother_id" className="w-full bg-slate-50 border p-2.5 rounded-xl mt-1 font-bold text-slate-900" required>
                  {patients.map(p => (
                    <option key={p.patient_id} value={p.patient_id}>
                      {p.patient_name} (ID: #{p.patient_id} • Bed: {p.bed_no})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Hours Postpartum</label>
                  <input name="hours_postpartum" type="number" defaultValue="2" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900" />
                </div>
                <div>
                  <label className="font-bold text-slate-700">PPH Risk Level</label>
                  <select name="pph_risk_level" defaultValue="LOW" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-black text-slate-900">
                    <option value="LOW">🟢 LOW</option>
                    <option value="MODERATE">🟡 MODERATE</option>
                    <option value="HIGH">🔴 HIGH (Heavy Bleeding)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Uterine Fundal Height</label>
                  <select name="fundal_height" defaultValue="At Umbilicus, Well Contracted" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-medium text-slate-900">
                    <option value="At Umbilicus, Well Contracted">At Umbilicus, Firm &amp; Contracted</option>
                    <option value="2cm Below Umbilicus, Firm">2cm Below Umbilicus, Firm</option>
                    <option value="Boggy / Relaxed (Requires Massage)">Boggy / Relaxed (Requires Fundal Massage)</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700">Lochia Bleeding</label>
                  <select name="lochia_amount" defaultValue="Moderate Rubra" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-medium text-slate-900">
                    <option value="Moderate Rubra">Moderate Rubra (Normal)</option>
                    <option value="Scant Rubra">Scant Rubra</option>
                    <option value="Heavy Rubra / Clots">Heavy Rubra / Clots (Warning)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Baby Feeding Method</label>
                  <select name="baby_feeding_method" defaultValue="Exclusive Breastfeeding" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-medium text-slate-900">
                    <option value="Exclusive Breastfeeding">Exclusive Breastfeeding (Good Latch)</option>
                    <option value="Expressed Breast Milk (EBM)">Expressed Breast Milk (EBM)</option>
                    <option value="Formula Supplementation">Formula Supplementation</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700">Baby Temperature (°F)</label>
                  <input name="baby_temperature" type="number" step="0.1" defaultValue="98.6" className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900" />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700">Midwife / Nurse Signature *</label>
                <input
                  name="nurse_name"
                  defaultValue={user?.full_name || user?.name || 'Staff Nurse'}
                  required
                  className="w-full bg-slate-50 border p-2 rounded-xl mt-1 font-bold text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setShowPostnatalModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black shadow-md">
                  Save Postnatal Check
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 🖨️ A4 PRINTABLE MEDICAL RECORDS MODAL (Flowsheet, MAR, Discharge, Birth Certificate) */}
      {/* ======================================================== */}
      {printableRecordModal && (
        <PrintableMedicalRecordsModal
          type={printableRecordModal.type}
          patient={printableRecordModal.patient}
          admission={printableRecordModal.admission}
          vitalsHistory={printableRecordModal.vitalsHistory}
          fluidRecords={printableRecordModal.fluidRecords}
          prescriptions={printableRecordModal.prescriptions}
          marHistory={printableRecordModal.marHistory}
          dischargeData={printableRecordModal.dischargeData}
          deliveryData={printableRecordModal.deliveryData}
          nurseName={user?.full_name || user?.name || 'Staff Nurse'}
          onClose={() => setPrintableRecordModal(null)}
        />
      )}

      {/* Universal User Profile & Settings Modal */}
      <UserProfileSettingsModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        initialTab={profileModalTab}
        userRoleHint="NURSE"
        portalName="Inpatient Nursing Portal"
      />
      </div>
    </PortalPrivacyGuard>
  )
}
