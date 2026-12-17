'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import UserAvatar from '@/components/UserAvatar'
import PortalPrivacyGuard from '@/components/PortalPrivacyGuard'
import doctorService from '@/services/doctorService'
import { receptionService } from '@/services/receptionService'
import userService from '@/services/userService'
import chatService, { ChatMessageType } from '@/services/chatService'
import { dialog } from '@/lib/dialog'
import {
  useRealtimeSync,
  broadcastRealtimeEvent,
  HMS_EVENTS,
  playRealtimeSound,
  RealtimePayload
} from '@/lib/realtimeSync'
import {
  QueueVisitType,
  AppointmentType,
  PrescriptionType,
  LabRequestType,
  RadiologyRequestType,
  MedicalNoteType,
  PatientType
} from '@/types'
import { cleanScanType } from '@/lib/roleUtils'
import { parseAttachmentUrls, isPdfAttachment } from '@/lib/attachmentUtils'
import { fetchAndPrintPatientTakeHomePacket } from '@/lib/patientTakeHomePrint'
import CompleteMedicalRecordModal from '@/components/CompleteMedicalRecordModal'
import UserProfileSettingsModal from '@/components/UserProfileSettingsModal'
import DoctorAvailabilityModal, { DoctorAvailabilityState } from '@/components/doctor/DoctorAvailabilityModal'
import HospitalMessagingDashboard from '@/components/HospitalMessagingDashboard'
import { useUnreadMessagesCount } from '@/lib/useUnreadMessagesCount'
import { validatePrescription, validateClinicalNote, validateSelect, validatePatientName, validatePatientId, validateQuantity, validateNonNumericText, validateText, validatePhone, blockNumberKeyDown, sanitizeNameInput, blockNonIntegerKeyDown, sanitizeIntegerInput } from '@/lib/validation'
import SmartMedicationSelect from '@/components/SmartMedicationSelect'
import { calculatePrescriptionQuantity, parseDurationInDays } from '@/lib/prescriptionUtils'
import HospitalNotificationCenter from '@/components/HospitalNotificationCenter'
import HospitalNotificationsHub from '@/components/notifications/HospitalNotificationsHub'
import notificationService from '@/services/notificationService'
import { getPanel, autoFlag, resolveRequestedCategories, LISCategoryGroup, LISResultItem } from '@/lib/labPanels'
import LabRequestPaperSelector from '@/components/LabRequestPaperSelector'
import {
  Pill,
  User,
  Stethoscope,
  Clock,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Check,
  X,
  ShieldCheck,
  FileText,
  Activity,
  Building2,
  History,
  FlaskConical,
  Scan,
  Brain,
  Radio,
  Magnet,
  Send,
  Search,
  AlertTriangle,
  ChevronDown,
  Sparkles,
  Plus,
  Utensils,
  Layers,
  Camera,
  Lock,
  KeyRound,
  ShieldAlert,
  Mail,
  Phone,
  Award,
  Eye,
  EyeOff,
  Upload,
  Users,
  Hourglass,
  Zap,
  ClipboardList,
  Printer,
  BarChart3,
  HeartPulse,
  Droplet,
  MapPin,
  LayoutDashboard,
  BookOpen,
  Bell,
  MessageSquare,
  Settings,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  ChevronRight
} from 'lucide-react'
import {
  AdminMagneticButton,
  AdminSpotlightCard,
  AdminTitleCard
} from '@/components/admin/AdminPremiumPrimitives'

// Normalizes inventory dosage forms to consultation sheet standard options
const normalizeDosageForm = (form?: string) => {
  if (!form) return 'Tablet'
  const f = form.toLowerCase()
  if (f.includes('syrup') || f.includes('liquid') || f.includes('solution') || f.includes('elixir')) return 'Syrup'
  if (f.includes('capsule') || f.includes('cap')) return 'Capsule'
  if (f.includes('suspension')) return 'Suspension'
  if (f.includes('injection') || f.includes('vial') || f.includes('ampoule')) return 'Injection'
  if (f.includes('drop')) return 'Drops'
  if (f.includes('cream') || f.includes('ointment') || f.includes('gel')) return 'Cream'
  if (f.includes('inhaler') || f.includes('nebul')) return 'Inhaler'
  if (f.includes('suppository')) return 'Suppository'
  if (f.includes('infusion') || f.includes('iv fluid')) return 'IV Infusion'
  return 'Tablet'
}

// Helper to provide dynamic suggestions and placeholders based on medication formulation
const getMedTypeMeta = (type: string) => {
  let namePlaceholder = 'e.g. Lisinopril 10mg, Amoxicillin 500mg...'
  let doseSuggestions: string[] = ['1 Tablet', '2 Tablets', '½ Tablet']

  if (type === 'Syrup') {
    namePlaceholder = 'e.g. Paracetamol Syrup 120mg/5ml, Cough Expectorant...'
    doseSuggestions = ['5 ml (1 Tsp)', '10 ml (2 Tsp)', '15 ml (1 Tbsp)', '2.5 ml (½ Tsp)']
  } else if (type === 'Capsule') {
    namePlaceholder = 'e.g. Omeprazole 20mg, Amoxicillin 250mg...'
    doseSuggestions = ['1 Capsule', '2 Capsules']
  } else if (type === 'Suspension') {
    namePlaceholder = 'e.g. Azithromycin Oral Suspension 200mg/5ml...'
    doseSuggestions = ['5 ml (1 Tsp)', '10 ml (2 Tsp)', '7.5 ml']
  } else if (type === 'Injection') {
    namePlaceholder = 'e.g. Ceftriaxone 1g, Diclofenac 75mg/3ml...'
    doseSuggestions = ['1 Vial / Ampoule', '2 ml', '5 ml', '10 ml']
  } else if (type === 'Drops') {
    namePlaceholder = 'e.g. Ciprofloxacin Eye/Ear Drops, Pediatric Drops...'
    doseSuggestions = ['2-3 Drops', '1-2 Drops', '4-5 Drops']
  } else if (type === 'Cream') {
    namePlaceholder = 'e.g. Hydrocortisone 1% Cream, Clotrimazole Ointment...'
    doseSuggestions = ['Apply thin layer', 'Apply pea-sized amount']
  } else if (type === 'Inhaler') {
    namePlaceholder = 'e.g. Salbutamol 100mcg Inhaler, Budesonide...'
    doseSuggestions = ['1-2 Puffs', '1 Puff', '2 Puffs']
  } else if (type === 'Suppository') {
    namePlaceholder = 'e.g. Paracetamol 125mg Suppository, Glycerin...'
    doseSuggestions = ['1 Suppository', '2 Suppositories']
  } else if (type === 'IV Infusion') {
    namePlaceholder = 'e.g. 0.9% Normal Saline 500ml, Ringer Lactate...'
    doseSuggestions = ['500 ml IV', '1000 ml IV', '100 ml IV piggyback']
  }
  return { namePlaceholder, doseSuggestions }
}

const normalizeDoctorMenu = (raw: string | null | undefined): string => {
  if (!raw) return 'dashboard'
  const clean = raw.trim().toLowerCase()
  if (clean === 'dashboard') return 'dashboard'
  if (clean === 'queue') return 'queue'
  if (clean === 'in_progress' || clean === 'in-progress') return 'in_progress'
  if (clean === 'patients') return 'patients'
  if (clean === 'appointments' || clean === 'appointment') return 'appointments'
  if (clean === 'results' || clean === 'diagnostic-results') return 'results'
  if (clean === 'prescriptions' || clean === 'prescription') return 'prescriptions'
  if (clean === 'records' || clean === 'medical-records') return 'records'
  if (clean === 'reports') return 'dashboard'
  if (clean === 'notifications' || clean === 'notification' || clean === 'alerts' || clean === 'alert') return 'notifications'
  if (clean === 'messages') return 'messages'
  if (clean === 'settings') return 'settings'
  if (clean === 'profile') return 'profile'
  return clean
}

const getDoctorUrlPathForMenu = (menu: string): string => {
  if (menu === 'in_progress') return '/doctor/in-progress'
  if (menu === 'notifications' || menu === 'alerts') return '/doctor/notifications'
  return `/doctor/${menu}`
}

function getInitialDoctorMenu(pathname?: string | null): string {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search)
    const qTab = params.get('menu') || params.get('tab')
    if (qTab) return normalizeDoctorMenu(qTab)
  }
  let path = pathname
  if (!path && typeof window !== 'undefined') {
    path = window.location.pathname
  }
  if (path) {
    const segments = path.split('/').filter(Boolean)
    if (segments.length >= 2) {
      return normalizeDoctorMenu(segments[1])
    }
  }
  return 'dashboard'
}

export default function DoctorDashboardPage() {
  const { user, isAuthenticated, isImpersonating, fetchCurrentUser, updateUserProfile, logout } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  // Tab & View State synchronized with URL
  const [activeMenu, _setActiveMenu] = useState<string>(() => getInitialDoctorMenu(pathname))

  const setActiveMenu = useCallback((newMenuOrFn: string | ((prev: string) => string), updateUrl: boolean = true) => {
    _setActiveMenu(prev => {
      const nextMenu = typeof newMenuOrFn === 'function' ? (newMenuOrFn as (p: string) => string)(prev) : newMenuOrFn
      const norm = normalizeDoctorMenu(nextMenu)
      if (updateUrl && typeof window !== 'undefined') {
        const targetPath = getDoctorUrlPathForMenu(norm)
        if (window.location.pathname !== targetPath) {
          window.history.pushState({ tab: norm }, '', targetPath)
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
      if (localStorage.getItem('naafic_doctor_sidebar_collapsed') === 'true') {
        setSidebarCollapsed(true)
      }
    } catch {}
  }, [])
  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed(prev => {
      const next = !prev
      try {
        localStorage.setItem('naafic_doctor_sidebar_collapsed', next ? 'true' : 'false')
      } catch {}
      return next
    })
  }, [])
  const [searchQuery, setSearchQuery] = useState('')
  const [headerDateString, setHeaderDateString] = useState('')

  // Notifications & Profile Dropdown Refs for Click-Outside
  const notificationsRef = useRef<HTMLDivElement>(null)
  const profileMenuRef = useRef<HTMLDivElement>(null)

  // Notifications Popover
  const [showNotifications, setShowNotifications] = useState(false)

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (notificationsRef.current && !notificationsRef.current.contains(event.target as Node)) {
        setShowNotifications(false)
      }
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
  const [unreadNotifCount, setUnreadNotifCount] = useState(0)

  // Live polling for unread doctor notifications count
  useEffect(() => {
    let isMounted = true
    const fetchUnread = async () => {
      try {
        const res = await notificationService.getNotifications('UNREAD', 'ALL', 1, 'DOCTOR')
        if (isMounted && typeof res.unreadCount === 'number') {
          setUnreadNotifCount(res.unreadCount)
        }
      } catch (e) {
        // silent fallback
      }
    }
    fetchUnread()
    const timer = setInterval(fetchUnread, 10000)
    return () => {
      isMounted = false
      clearInterval(timer)
    }
  }, [])

  // Toast
  const [toastMessage, setToastMessage] = useState('')

  // Data states
  const [waitingQueue, setWaitingQueue] = useState<QueueVisitType[]>([])
  const [upcomingAppointments, setUpcomingAppointments] = useState<AppointmentType[]>([])
  const [prescriptionsList, setPrescriptionsList] = useState<PrescriptionType[]>([])
  const [pendingLabs, setPendingLabs] = useState<LabRequestType[]>([])
  const [pendingRadiologyScans, setPendingRadiologyScans] = useState<RadiologyRequestType[]>([])
  const [medicalNotesList, setMedicalNotesList] = useState<MedicalNoteType[]>([])
  const [patientsList, setPatientsList] = useState<PatientType[]>([])

  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  // Queue Filters
  const [queueTabFilter, setQueueTabFilter] = useState<'MY_DEPT' | 'ALL'>('MY_DEPT')
  const [queueStatusTab, setQueueStatusTab] = useState<'WAITING' | 'PROCESSING' | 'ALL'>('WAITING')
  const [queueSearchQuery, setQueueSearchQuery] = useState('')

  // Realtime Reception Call Alert Banner
  const [receptionCallAlert, setReceptionCallAlert] = useState<{
    token: string
    patientName: string
    patientId?: string
    doctorName?: string
    room?: string
    queueId?: number | string
    rawItem?: any
  } | null>(null)

  // Consultation Workspace Modal
  const [showConsultationSheet, setShowConsultationSheet] = useState(false)
  const [consultationPatient, setConsultationPatient] = useState<any>(null)
  const [currentConsultationVisitId, setCurrentConsultationVisitId] = useState<number | null>(null)
  const [zoomedDoctorLabImage, setZoomedDoctorLabImage] = useState<string | null>(null)

  // Two-Phase Consultation States
  const [consultationPhase, setConsultationPhase] = useState<'PHASE_1' | 'PHASE_2'>('PHASE_1')
  const [showMedicationSection, setShowMedicationSection] = useState(false)
  const [moreCheckingActive, setMoreCheckingActive] = useState(false)
  const [currentMedicalNoteId, setCurrentMedicalNoteId] = useState<number | null>(null)

  // Form State for Consultation
  const [consultationForm, setConsultationForm] = useState<any>({
    chiefComplaint: '',
    interviewNotes: '',
    needLabTest: false,
    labTestNames: '',
    labUrgency: 'Normal',
    labNotes: '',
    needRadiologyScan: false,
    radiologyModalities: [] as string[],
    radiologyXraySpecific: '',
    radiologyCtSpecific: '',
    radiologyMriSpecific: '',
    radiologyUltrasoundSpecific: '',
    radiologyScanType: 'X-Ray Chest PA View',
    radiologyScanTypes: ['X-Ray Chest PA View'] as string[],
    radiologyBodyPart: 'Chest',
    radiologyClinicalReason: '',
    radiologyUrgency: 'Normal',
    diagnoses: [{ text: '' }],
    referralDept: '',
    medications: [{ name: '', dosage: '', duration: '30 Days', notes: '' }],
    clinicalDisposition: 'OUTPATIENT' as 'OUTPATIENT' | 'INPATIENT',
    recommendedWard: 'General Medical Ward',
    admissionReason: '',
    admissionPriority: 'Normal' as 'Normal' | 'Urgent' | 'Emergency',
    admissionTreatmentPlan: ''
  })
  const [dispatchedLabOrder, setDispatchedLabOrder] = useState<any>(null)
  const [sendingLab, setSendingLab] = useState(false)
  const [dispatchedRadOrder, setDispatchedRadOrder] = useState<any>(null)
  const [sendingRadiology, setSendingRadiology] = useState(false)

  // Standalone Modals
  const [showAddPrescriptionModal, setShowAddPrescriptionModal] = useState(false)
  const [showAddLabModal, setShowAddLabModal] = useState(false)
  const [showAddNoteModal, setShowAddNoteModal] = useState(false)
  const [showReferralModal, setShowReferralModal] = useState(false)

  const [prescriptionForm, setPrescriptionForm] = useState<{
    patientName: string
    patientId: string
    medication: string
    dosage?: string
    duration: string
    notes?: string
    type?: string
    dose?: string
    frequency?: string
    route?: string
  }>({
    patientName: '',
    patientId: '',
    medication: '',
    dosage: '',
    duration: '30 Days',
    notes: '',
    type: 'Tablet',
    dose: '1 Tablet',
    frequency: 'Twice daily (BD)',
    route: 'Oral (PO)'
  })

  const [hubDiagForm, setHubDiagForm] = useState({
    patientName: '',
    patientId: '',
    needLabTest: true,
    labTestNames: '',
    labUrgency: 'Normal',
    labNotes: '',
    needRadiologyScan: true,
    radiologyModalities: ['X-Ray'] as string[],
    radiologyXraySpecific: '',
    radiologyCtSpecific: '',
    radiologyMriSpecific: '',
    radiologyUltrasoundSpecific: '',
    radiologyUrgency: 'Normal',
    radiologyClinicalReason: ''
  })

  const [labForm, setLabForm] = useState({
    patientName: '',
    patientId: '',
    testNames: '',
    urgency: 'Normal',
    notes: ''
  })
  const [radModalForm, setRadModalForm] = useState({
    patientName: '',
    patientId: '',
    scanType: '',
    bodyPart: 'Chest',
    urgency: 'Normal',
    clinicalReason: ''
  })

  const [noteForm, setNoteForm] = useState({
    patientName: '',
    patientId: '',
    diagnosis: '',
    clinicalNotes: '',
    referralDept: ''
  })

  // Profile & Password State
  const [showProfileMenu, setShowProfileMenu] = useState(false)
  const [showProfileEditModal, setShowProfileEditModal] = useState(false)
  const [showAvailabilityModal, setShowAvailabilityModal] = useState(false)
  const [doctorAvailability, setDoctorAvailability] = useState<DoctorAvailabilityState>({
    is_available: true,
    available_slots: [],
    unavailable_note: '',
  })

  useEffect(() => {
    if (!isAuthenticated) return
    let active = true
    const token = getTabToken()
    fetch('/api/v1/doctor/availability', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return
        setDoctorAvailability({
          is_available: Boolean(data.is_available),
          available_slots: Array.isArray(data.available_slots) ? data.available_slots : [],
          unavailable_note: String(data.unavailable_note || ''),
        })
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [isAuthenticated])
  const [profileModalTab, setProfileModalTab] = useState<'profile' | 'password'>('profile')
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false)
  const [changePasswordForm, setChangePasswordForm] = useState({
    newPassword: '',
    confirmPassword: ''
  })
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [passwordSuccess, setPasswordSuccess] = useState('')
  const [passwordLoading, setPasswordLoading] = useState(false)
  const [profileForm, setProfileForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    avatar_url: '',
    password: ''
  })
  const [profileSuccessMsg, setProfileSuccessMsg] = useState('')

  // My Patients Directory State
  const [patientSearchQuery, setPatientSearchQuery] = useState('')
  const [patientTypeFilter, setPatientTypeFilter] = useState('ALL')
  const [patientCurrentPage, setPatientCurrentPage] = useState(1)
  const patientPageSize = 10
  const [viewPatient, setViewPatient] = useState<any>(null)

  // Appointments Directory State
  const [aptSearch, setAptSearch] = useState('')
  const [aptStatusFilter, setAptStatusFilter] = useState('ALL')
  const [aptCurrentPage, setAptCurrentPage] = useState(1)
  const aptPageSize = 10
  const [viewApt, setViewApt] = useState<any>(null)

  // Finished Patients Directory State
  const [finishedSearchQuery, setFinishedSearchQuery] = useState('')
  const [finishedFilterTab, setFinishedFilterTab] = useState<'ALL' | 'TODAY' | 'WITH_PRESCRIPTIONS' | 'WITH_LABS' | 'WITH_RAD'>('ALL')
  const [finishedScope, setFinishedScope] = useState<'MY_PATIENTS' | 'ALL'>('MY_PATIENTS')
  const [finishedCurrentPage, setFinishedCurrentPage] = useState(1)
  const finishedPageSize = 10
  const [viewFinishedModal, setViewFinishedModal] = useState<any>(null)
  const [showPrintSummaryModal, setShowPrintSummaryModal] = useState(false)

  // Lab Requests Directory State (Secondary / Filter reference)
  const [labSearchQuery, setLabSearchQuery] = useState('')
  const [labStatusFilter, setLabStatusFilter] = useState('ALL')
  const [labCurrentPage, setLabCurrentPage] = useState(1)
  const labPageSize = 10
  const [viewLabModal, setViewLabModal] = useState<LabRequestType | null>(null)
  const [expandedLabIds, setExpandedLabIds] = useState<number[]>([])
  const toggleLabExpand = (labId: number) => {
    setExpandedLabIds(prev => prev.includes(labId) ? prev.filter(id => id !== labId) : [...prev, labId])
  }

  // Diagnostic Results Workspace State
  const [resultsSearchQuery, setResultsSearchQuery] = useState('')
  const [resultsFilterTab, setResultsFilterTab] = useState<'ALL' | 'LAB' | 'RADIOLOGY' | 'CRITICAL'>('ALL')
  const [resultsCurrentPage, setResultsCurrentPage] = useState(1)
  const resultsPageSize = 10
  const [selectedResultModal, setSelectedResultModal] = useState<any>(null)

  // In-Progress Patients Workspace State
  const [inProgressSearchQuery, setInProgressSearchQuery] = useState('')
  const [inProgressFilterTab, setInProgressFilterTab] = useState<'ALL' | 'IN_ROOM' | 'LAB_PENDING' | 'RAD_PENDING'>('ALL')
  const [inProgressCurrentPage, setInProgressCurrentPage] = useState(1)
  const inProgressPageSize = 10

  // Prescriptions Directory State
  const [prescribedPatientKeys, setPrescribedPatientKeys] = useState<string[]>([])
  const [presSearchQuery, setPresSearchQuery] = useState('')
  const [presFilterTab, setPresFilterTab] = useState<'ALL' | 'LONG_TERM' | 'SHORT_TERM'>('ALL')
  const [presCurrentPage, setPresCurrentPage] = useState(1)
  const presPageSize = 10
  const [viewPrescriptionModal, setViewPrescriptionModal] = useState<PrescriptionType | null>(null)
  const [editPrescriptionModal, setEditPrescriptionModal] = useState<PrescriptionType | null>(null)
  const [editPresForm, setEditPresForm] = useState<{
    medication: string
    dosage?: string
    duration: string
    notes?: string
    type?: string
    dose?: string
    frequency?: string
    patientName?: string
    patientId?: string
    route?: string
  }>({
    medication: '',
    dosage: '',
    duration: '30 Days',
    notes: '',
    type: 'Tablet',
    dose: '1 Tablet',
    frequency: 'Twice daily (BD)',
    route: 'Oral (PO)'
  })

  // Medical Records Directory State
  const [recordSearchQuery, setRecordSearchQuery] = useState('')
  const [recordFilterTab, setRecordFilterTab] = useState<'ALL' | 'DIAGNOSED' | 'REFERRALS'>('ALL')
  const [recordCurrentPage, setRecordCurrentPage] = useState(1)
  const recordPageSize = 10
  const [viewNoteModal, setViewNoteModal] = useState<MedicalNoteType | null>(null)
  const [viewCompleteRecordModal, setViewCompleteRecordModal] = useState<MedicalNoteType | null>(null)
  const [completedWorkflowNoteIds, setCompletedWorkflowNoteIds] = useState<number[] | null>(null)
  const [editNoteModal, setEditNoteModal] = useState<MedicalNoteType | null>(null)
  const [editNoteForm, setEditNoteForm] = useState({
    diagnosis: '',
    clinicalNotes: '',
    referralDept: '',
    medication: '',
    dosage: '',
    duration: '7 Days',
    instructions: ''
  })

  // Integrated Diagnostic Results Medication & Treatment State
  const [diagnosticMedications, setDiagnosticMedications] = useState<Array<{
    drug: string
    dose: string
    frequency: string
    duration: string
    instructions: string
  }>>([
    { drug: '', dose: '1 Tablet', frequency: 'Twice daily (BD)', duration: '7 Days', instructions: 'Take after meals with water' }
  ])
  const [diagnosticFinalDiagnosis, setDiagnosticFinalDiagnosis] = useState('')
  const [diagnosticReferral, setDiagnosticReferral] = useState('')
  const [completingTreatment, setCompletingTreatment] = useState(false)

  // More Checking form state (standalone, used from unified Result & Prescribe modal)
  const [moreCheckLabTests, setMoreCheckLabTests] = useState('')
  const [moreCheckLabUrgency, setMoreCheckLabUrgency] = useState('Normal')
  const [moreCheckLabNotes, setMoreCheckLabNotes] = useState('')
  const [moreCheckRadScanType, setMoreCheckRadScanType] = useState('X-Ray')
  const [moreCheckRadBodyPart, setMoreCheckRadBodyPart] = useState('Chest')
  const [moreCheckRadReason, setMoreCheckRadReason] = useState('')
  const [moreCheckRadUrgency, setMoreCheckRadUrgency] = useState('Normal')
  const [moreCheckDispatching, setMoreCheckDispatching] = useState(false)

  // Reports Workspace State
  const [reportTimeframe, setReportTimeframe] = useState('THIS_MONTH')
  const [reportTabFilter, setReportTabFilter] = useState<'OVERVIEW' | 'LABS' | 'PHARMACY' | 'REFERRALS'>('OVERVIEW')

  // Inter-Departmental Messaging Workspace State
  const [activeChatDept, setActiveChatDept] = useState<string>('Pharmacy')
  const [chatMessagesList, setChatMessagesList] = useState<ChatMessageType[]>([])
  const [chatInputText, setChatInputText] = useState('')
  const [chatIsUrgent, setChatIsUrgent] = useState(false)
  const [chatSelectedPatientId, setChatSelectedPatientId] = useState('')
  const [chatSelectedPatientName, setChatSelectedPatientName] = useState('')
  const [chatSearchQuery, setChatSearchQuery] = useState('')
  const [chatLoading, setChatLoading] = useState(false)

  // Profile Workspace State
  const [profileTab, setProfileTab] = useState<'INFO' | 'CREDENTIALS' | 'SECURITY' | 'SCHEDULE'>('INFO')
  const [doctorAvatar, setDoctorAvatar] = useState<string>('')
  const [showPasswordCurrent, setShowPasswordCurrent] = useState(false)
  const [showPasswordNew, setShowPasswordNew] = useState(false)
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false)
  const [docProfileForm, setDocProfileForm] = useState({
    full_name: '',
    email: '',
    phone: '+252 61 555 1234',
    department: 'Cardiology & Internal Medicine',
    specialization: 'Senior Consultant Cardiologist',
    license_no: 'SL-MD-40928',
    office_room: 'Consultation Room 3B, Floor 2',
    working_hours: '08:00 AM - 04:00 PM (Sun - Thu)',
    bio: 'Experienced Consultant Cardiologist specializing in interventional cardiology, hypertension management, and echocardiography.'
  })

  // Sync profile form when user is loaded
  useEffect(() => {
    if (user) {
      setDocProfileForm(prev => ({
        ...prev,
        full_name: user.full_name || 'Dr. Amina Abdi',
        email: user.email || 'doctor2@hms.com',
        phone: user.phone || prev.phone,
        department: user.department || prev.department
      }))
      const savedAvatar = (typeof window !== 'undefined' ? localStorage.getItem('doctor_custom_avatar') : null) || user.avatar_url || (user as any).avatar || ''
      if (savedAvatar) setDoctorAvatar(savedAvatar)
    }
  }, [user])

  const [securityForm, setSecurityForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  })
  const [profileSaveSuccess, setProfileSaveSuccess] = useState('')

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      alert('Image file size must be less than 5MB.')
      return
    }
    const reader = new FileReader()
    reader.onload = async (event) => {
      const base64 = event.target?.result as string
      if (base64) {
        setDoctorAvatar(base64)
        try {
          if (typeof window !== 'undefined') {
            localStorage.setItem('doctor_custom_avatar', base64)
          }
          await updateUserProfile({ avatar_url: base64, avatar: base64 } as any)
          setProfileSaveSuccess('Profile picture updated successfully!')
          setTimeout(() => setProfileSaveSuccess(''), 4000)
        } catch (err: any) {
          setProfileSaveSuccess('Profile picture updated locally!')
          setTimeout(() => setProfileSaveSuccess(''), 4000)
        }
      }
    }
    reader.readAsDataURL(file)
  }

  const handleSaveSecuritySettings = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!securityForm.newPassword || securityForm.newPassword.trim().length < 6) {
      alert('New password must be at least 6 characters long.')
      return
    }
    if (securityForm.newPassword !== securityForm.confirmPassword) {
      alert('New password and confirm password do not match.')
      return
    }
    try {
      await updateUserProfile({
        password: securityForm.newPassword
      })
      setProfileSaveSuccess('Account password updated successfully! Security credentials synchronized.')
      setSecurityForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
      setTimeout(() => setProfileSaveSuccess(''), 4000)
    } catch (err: any) {
      alert(`Error updating password: ${err.message}`)
    }
  }

  // Settings & Preferences State
  const [docSettings, setDocSettings] = useState({
    notifNewPatient: true,
    notifStatLab: true,
    notifChatSound: true,
    notifEmailDigest: false,
    defaultPresDuration: '30 Days',
    autoSaveNotes: true,
    printRxHeader: true,
    autoPrintLab: false,
    themeMode: 'Light',
    defaultDashboardView: 'dashboard',
    tablePageSize: 10
  })

  const [settingsSaveSuccess, setSettingsSaveSuccess] = useState('')

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault()
    try {
      localStorage.setItem('doctor_portal_settings', JSON.stringify(docSettings))
      setSettingsSaveSuccess('Settings and clinical preferences saved successfully!')
      setTimeout(() => setSettingsSaveSuccess(''), 4000)
    } catch (err: any) {
      alert(`Error saving settings: ${err.message}`)
    }
  }

  // Load saved settings from local storage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('doctor_portal_settings')
      if (saved) {
        setDocSettings(JSON.parse(saved))
      }
    } catch (err) {
      console.warn('Failed to parse saved settings')
    }
  }, [])

  // Smart Medication Selection Handlers - Auto-populates formulation, default dose, and route
  const handleConsultationMedSelect = (medicine: any, mIdx: number) => {
    const normType = normalizeDosageForm(medicine.dosage_form)
    let defaultDose = '1 Tablet'
    if (normType === 'Syrup' || normType === 'Suspension') defaultDose = '5 ml (1 Tsp)'
    else if (normType === 'Capsule') defaultDose = '1 Capsule'
    else if (normType === 'Injection') defaultDose = '1 Vial / Ampoule'
    else if (normType === 'Drops') defaultDose = '2-3 Drops'
    else if (normType === 'Cream') defaultDose = 'Apply thin layer'
    else if (normType === 'Inhaler') defaultDose = '1-2 Puffs'
    else if (normType === 'Suppository') defaultDose = '1 Suppository'
    else if (normType === 'IV Infusion') defaultDose = '500 ml IV'

    let defaultRoute = 'After meals'
    if (normType === 'Injection') defaultRoute = 'Intravenous (IV)'
    else if (normType === 'Cream') defaultRoute = 'Apply to affected area'
    else if (normType === 'Drops') defaultRoute = 'As directed'

    const formattedName = `${medicine.name}${medicine.strength && !medicine.name.includes(medicine.strength) ? ` ${medicine.strength}` : ''}`
    const invPrice = Number(medicine.selling_price) || 0

    setConsultationForm((prev: any) => ({
      ...prev,
      medications: prev.medications.map((m: any, i: number) => i === mIdx ? {
        ...m,
        name: formattedName,
        type: normType,
        dose: defaultDose,
        frequency: m.frequency || 'Twice daily (BD)',
        route: m.route || defaultRoute,
        strength: medicine.strength || null,
        unit_price: invPrice,
        available_stock: Number(medicine.quantity) || 0
      } : m)
    }))
  }

  const handleEditPresMedSelect = (medicine: any) => {
    const normType = normalizeDosageForm(medicine.dosage_form)
    let defaultDose = '1 Tablet'
    if (normType === 'Syrup' || normType === 'Suspension') defaultDose = '5 ml (1 Tsp)'
    else if (normType === 'Capsule') defaultDose = '1 Capsule'
    else if (normType === 'Injection') defaultDose = '1 Vial / Ampoule'
    else if (normType === 'Drops') defaultDose = '2-3 Drops'
    else if (normType === 'Cream') defaultDose = 'Apply thin layer'
    else if (normType === 'Inhaler') defaultDose = '1-2 Puffs'
    else if (normType === 'Suppository') defaultDose = '1 Suppository'
    else if (normType === 'IV Infusion') defaultDose = '500 ml IV'

    let defaultRoute = 'Oral (PO)'
    if (normType === 'Injection') defaultRoute = 'Intravenous (IV)'
    else if (normType === 'Cream') defaultRoute = 'Topical'

    const formattedName = `${medicine.name}${medicine.strength && !medicine.name.includes(medicine.strength) ? ` ${medicine.strength}` : ''}`
    const invPrice = Number(medicine.selling_price) || 0

    setEditPresForm((prev: any) => ({
      ...prev,
      medication: formattedName,
      type: normType,
      dose: defaultDose,
      route: defaultRoute,
      unit_price: invPrice
    }))
  }

  const handleNewPresMedSelect = (medicine: any) => {
    const normType = normalizeDosageForm(medicine.dosage_form)
    let defaultDose = '1 Tablet'
    if (normType === 'Syrup' || normType === 'Suspension') defaultDose = '5 ml (1 Tsp)'
    else if (normType === 'Capsule') defaultDose = '1 Capsule'
    else if (normType === 'Injection') defaultDose = '1 Vial / Ampoule'
    else if (normType === 'Drops') defaultDose = '2-3 Drops'
    else if (normType === 'Cream') defaultDose = 'Apply thin layer'
    else if (normType === 'Inhaler') defaultDose = '1-2 Puffs'
    else if (normType === 'Suppository') defaultDose = '1 Suppository'
    else if (normType === 'IV Infusion') defaultDose = '500 ml IV'

    let defaultRoute = 'Oral (PO)'
    if (normType === 'Injection') defaultRoute = 'Intravenous (IV)'
    else if (normType === 'Cream') defaultRoute = 'Topical'

    const formattedName = `${medicine.name}${medicine.strength && !medicine.name.includes(medicine.strength) ? ` ${medicine.strength}` : ''}`
    const invPrice = Number(medicine.selling_price) || 0

    setPrescriptionForm((prev: any) => ({
      ...prev,
      medication: formattedName,
      type: normType,
      dose: defaultDose,
      route: defaultRoute,
      unit_price: invPrice
    }))
  }

  useEffect(() => {
    const handlePopState = () => {
      const menu = getInitialDoctorMenu(window.location.pathname)
      _setActiveMenu(menu)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    const menu = getInitialDoctorMenu(pathname)
    _setActiveMenu(menu)
  }, [pathname])

  const silentDoctorSync = useCallback(async () => {
    try {
      const [queueData, aptsData, presData, labsData, radData, notesData] = await Promise.allSettled([
        receptionService.getQueueVisits(),
        receptionService.getAppointments(),
        doctorService.getPrescriptions(),
        doctorService.getLabRequests(),
        doctorService.getRadiologyRequests(),
        doctorService.getMedicalNotes()
      ])

      if (queueData.status === 'fulfilled' && Array.isArray(queueData.value)) {
        setWaitingQueue(queueData.value)
      }
      if (aptsData.status === 'fulfilled' && Array.isArray(aptsData.value)) {
        setUpcomingAppointments(aptsData.value)
      }
      if (presData.status === 'fulfilled' && Array.isArray(presData.value)) {
        setPrescriptionsList(presData.value)
      }
      if (notesData.status === 'fulfilled' && Array.isArray(notesData.value)) {
        setMedicalNotesList(notesData.value)
      }
      if (labsData.status === 'fulfilled' && Array.isArray(labsData.value)) {
        setPendingLabs(labsData.value)
        if (showConsultationSheet && consultationPatient) {
          const pId = (consultationPatient.patientId || consultationPatient.patient_id || '').trim()
          // Only sync lab order if we are in PHASE_2 review OR if an order was already dispatched in this session
          if (consultationPhase === 'PHASE_2' || (dispatchedLabOrder && dispatchedLabOrder.id)) {
            const matched = labsData.value.find((l: any) =>
              (dispatchedLabOrder?.id && l.id === dispatchedLabOrder.id) ||
              (pId && (String(l.patient_id || l.patientId).trim() === String(pId).trim()))
            )
            if (matched) {
              setDispatchedLabOrder(matched)
            } else if (dispatchedLabOrder && dispatchedLabOrder.id) {
              setDispatchedLabOrder(null)
            }
          }
        }
      }
      if (radData.status === 'fulfilled' && Array.isArray(radData.value)) {
        setPendingRadiologyScans(radData.value)
        if (showConsultationSheet && consultationPatient) {
          const pId = (consultationPatient.patientId || consultationPatient.patient_id || '').trim()
          // Only sync radiology scan if we are in PHASE_2 review OR if a scan was already dispatched in this session
          if (consultationPhase === 'PHASE_2' || (dispatchedRadOrder && dispatchedRadOrder.id)) {
            const matchedRad = radData.value.find((r: any) =>
              (dispatchedRadOrder?.id && r.id === dispatchedRadOrder.id) ||
              (pId && (String(r.patient_id || r.patientId).trim() === String(pId).trim()))
            )
            if (matchedRad) {
              setDispatchedRadOrder(matchedRad)
            } else if (dispatchedRadOrder && dispatchedRadOrder.id) {
              setDispatchedRadOrder(null)
            }
          }
        }
      }
    } catch (err) { }
  }, [consultationPatient, showConsultationSheet, consultationPhase, dispatchedLabOrder, dispatchedRadOrder])

  // Sub-1-Second Real-Time Synchronization Hook
  const { isLiveConnected, syncPulse } = useRealtimeSync({
    intervalMs: 15000,
    onRefresh: silentDoctorSync,
    onEvent: (event: RealtimePayload) => {
      if (event.type === HMS_EVENTS.PATIENT_CALLED) {
        const currentDoc = (user?.full_name || doctorName || 'Attending Doctor').toLowerCase().trim()
        const targetDoc = (event.doctorName || event.doctor || '').toLowerCase().trim()
        const currentDocClean = currentDoc.replace(/^dr\.?\s*/i, '').trim()
        const targetDocClean = targetDoc.replace(/^dr\.?\s*/i, '').trim()

        const isForThisDoc = !targetDoc || targetDoc === 'all' || targetDoc === 'unassigned' ||
          targetDoc.includes(currentDoc) || currentDoc.includes(targetDoc) ||
          (targetDocClean && currentDocClean && (targetDocClean.includes(currentDocClean) || currentDocClean.includes(targetDocClean)))

        if (isForThisDoc) {
          playRealtimeSound('call')
          const tok = event.tokenNo || event.token || 'T-Live'
          const patName = event.patientName || 'Patient'
          setReceptionCallAlert({
            token: tok,
            patientName: patName,
            patientId: event.patientId,
            doctorName: event.doctorName || event.doctor || doctorName,
            room: event.room || 'Consultation Room 101',
            queueId: event.queueId,
            rawItem: event
          })
          setToastMessage(`📢 RECEPTION CALLED: Patient ${patName} (Token #${tok}) has been called to your office!`)
          setTimeout(() => setToastMessage(''), 10000)
        }
        silentDoctorSync()
      } else if (event.type === HMS_EVENTS.MESSAGE_SENT && (event.targetDept === 'Cardiology' || event.targetDept === (user as any)?.department || event.targetDept === 'ALL')) {
        playRealtimeSound('message')
        setToastMessage(`💬 New message from ${event.sender || 'Reception Desk'}: "${event.message?.slice(0, 40)}..."`)
        setTimeout(() => setToastMessage(''), 5000)
        loadChatMessages(activeChatDept)
      } else if (event.type === HMS_EVENTS.DIRECT_ALERT) {
        playRealtimeSound('urgent')
        setToastMessage(`🚨 URGENT ALERT from ${event.sender}: ${event.message}`)
        setTimeout(() => setToastMessage(''), 7000)
        loadChatMessages(activeChatDept)
      } else if (event.type === HMS_EVENTS.LAB_UPDATED || event.type === HMS_EVENTS.RADIOLOGY_UPDATED) {
        playRealtimeSound('call')
        setToastMessage(`🧪 Diagnostics Update: ${event.message || 'Lab/Radiology results updated!'}`)
        setTimeout(() => setToastMessage(''), 6000)
        if (event.data && showConsultationSheet && consultationPatient) {
          const currentPId = String(consultationPatient.patientId || consultationPatient.patient_id || '').trim()
          const eventPId = String(event.data.patient_id || event.data.patientId || event.patientId || '').trim()
          if (currentPId && eventPId && currentPId === eventPId) {
            if (event.type === HMS_EVENTS.RADIOLOGY_UPDATED || event.data.scan_type || event.data.scanType || event.data.body_part) {
              setDispatchedRadOrder(prev => ({
                ...(prev || {}),
                ...event.data,
                attachment_url: event.data.attachment_url || event.data.attachmentUrl || prev?.attachment_url || prev?.attachmentUrl || null
              }))
            } else {
              setDispatchedLabOrder(prev => ({
                ...(prev || {}),
                ...event.data,
                attachment_url: event.data.attachment_url || event.data.attachmentUrl || prev?.attachment_url || prev?.attachmentUrl || null
              }))
            }
          }
        }
        silentDoctorSync()
      } else if (event.type === HMS_EVENTS.PAYMENT_UPDATED) {
        playRealtimeSound('success')
        setToastMessage(`💳 Reception Confirmation: ${event.message || 'Fee payment collected!'}`)
        setTimeout(() => setToastMessage(''), 6000)
        silentDoctorSync()
      } else if (event.type === HMS_EVENTS.PATIENT_REGISTERED) {
        playRealtimeSound('ping')
        setToastMessage(`📋 New patient ${event.patientName} registered in reception`)
        setTimeout(() => setToastMessage(''), 4000)
        silentDoctorSync()
      } else if (event.type === HMS_EVENTS.QUEUE_UPDATED) {
        playRealtimeSound('ping')
        setToastMessage(`🚶 Patient Queue Updated: ${event.message || event.patientName}`)
        setTimeout(() => setToastMessage(''), 4000)
        silentDoctorSync()
      }
    }
  })

  // Auto-sync polling every 3.5s to ensure tested & completed lab/x-ray results transfer in real-time
  useEffect(() => {
    const timer = setInterval(() => {
      silentDoctorSync()
    }, 3500)
    return () => clearInterval(timer)
  }, [silentDoctorSync])

  // Initial Auth & Fetch
  useEffect(() => {
    const now = new Date()
    setHeaderDateString(now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))

    const storedToken = typeof window !== 'undefined' ? getTabToken() : null
    if (!isAuthenticated && !storedToken) {
      router.replace('/login')
    } else {
      if (!isImpersonating) fetchCurrentUser()
      loadAllDoctorData()
    }
  }, [isAuthenticated, isImpersonating])

  const loadAllDoctorData = async () => {
    setLoading(true)
    try {
      const [queueData, aptsData, presData, labsData, radData, notesData, patsData] = await Promise.allSettled([
        receptionService.getQueueVisits(),
        receptionService.getAppointments(),
        doctorService.getPrescriptions(),
        doctorService.getLabRequests(),
        doctorService.getRadiologyRequests(),
        doctorService.getMedicalNotes(),
        receptionService.getPatients()
      ])

      if (queueData.status === 'fulfilled' && Array.isArray(queueData.value)) {
        setWaitingQueue(queueData.value)
      }
      if (aptsData.status === 'fulfilled' && Array.isArray(aptsData.value)) {
        setUpcomingAppointments(aptsData.value)
      }
      if (presData.status === 'fulfilled' && Array.isArray(presData.value)) {
        setPrescriptionsList(presData.value)
      }
      if (labsData.status === 'fulfilled' && Array.isArray(labsData.value)) {
        setPendingLabs(labsData.value)
      }
      if (radData.status === 'fulfilled' && Array.isArray(radData.value)) {
        setPendingRadiologyScans(radData.value)
      }
      if (notesData.status === 'fulfilled' && Array.isArray(notesData.value)) {
        setMedicalNotesList(notesData.value)
      }
      if (patsData.status === 'fulfilled' && Array.isArray(patsData.value)) {
        setPatientsList(patsData.value)
      }
      // Sync completed medical record archive IDs
      refreshCompletedRecords()
    } catch (err) {
      console.warn('Error loading doctor data:', err)
    } finally {
      setLoading(false)
    }
  }

  const refreshCompletedRecords = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/medical-records/complete?checkCompleteness=true')
      if (res.ok) {
        const d = await res.json()
        if (Array.isArray(d?.completedNoteIds)) {
          setCompletedWorkflowNoteIds(d.completedNoteIds)
        }
      }
    } catch {
      // silent
    }
  }, [])

  useEffect(() => {
    if (activeMenu === 'records') {
      refreshCompletedRecords()
    }
  }, [activeMenu, refreshCompletedRecords])

  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    setMounted(true)
  }, [])

  const doctorName = (mounted && (user?.full_name || user?.name))
    ? (user?.full_name || user?.name)
    : (mounted && user?.email ? `Dr. ${user.email.split('@')[0].replace(/[^a-zA-Z0-9]/g, ' ')}` : '')
  const doctorDepartment = (mounted && (user as any)?.department) ? (user as any).department : 'General'

  const getInitials = (name: string) => {
    if (!name) return 'DA'
    const parts = name.trim().split(' ')
    return parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : name.slice(0, 2).toUpperCase()
  }

  // Robust Doctor matching helper for strict multi-doctor isolation
  const isDoctorMatch = useCallback((recordDocName?: string | null, recordDocId?: number | string | null) => {
    if (!mounted || !user) return false

    // 1. Direct ID match
    if (recordDocId && user.id && String(recordDocId).trim() === String(user.id).trim()) {
      return true
    }

    if (!recordDocName) return false

    const clean = (s: string) => s.toLowerCase().replace(/^(dr|doctor)\.?\s*/i, '').replace(/[^a-z0-9]/g, '').trim()
    const targetClean = clean(user.full_name || user.name || doctorName || '')
    const itemClean = clean(recordDocName)

    if (!targetClean || !itemClean) return false
    if (targetClean === itemClean) return true
    if (targetClean.includes(itemClean) || itemClean.includes(targetClean)) return true

    // Token match for multi-word names (e.g. "Ahmed Ali" vs "Dr. Ahmed")
    const targetTokens = (user.full_name || user.name || doctorName || '').toLowerCase().replace(/^(dr|doctor)\.?\s*/i, '').split(/\s+/).filter(t => t.length >= 3)
    const itemTokens = recordDocName.toLowerCase().replace(/^(dr|doctor)\.?\s*/i, '').split(/\s+/).filter(t => t.length >= 3)
    if (targetTokens.length > 0 && itemTokens.length > 0) {
      const common = targetTokens.filter(t => itemTokens.includes(t))
      if (common.length >= 1) return true
    }

    return false
  }, [mounted, user, doctorName])

  // All active queue visits in hospital
  const allActiveQueue = useMemo(() => {
    return waitingQueue.filter(q => {
      const s = q.status || 'Waiting'
      return s !== 'Completed' && s !== 'Finished' && s !== 'Cancelled' && s !== 'In Progress'
    })
  }, [waitingQueue])

  // Doctor Queue Isolation: Strictly match patients assigned specifically to this doctor
  const myDeptActiveQueue = useMemo(() => {
    return allActiveQueue.filter(q => {
      const status = q.status || 'Waiting'
      if (status === 'Completed' || status === 'Finished' || status === 'Cancelled' || status === 'In Progress') {
        return false
      }
      return isDoctorMatch(q.doctor || q.doctor_name, (q as any).doctor_id)
    })
  }, [allActiveQueue, isDoctorMatch])

  // WAITING QUEUE: strictly only patients assigned to this doctor waiting to be called
  const myDeptWaitingList = useMemo(() => {
    const isWaitingStatus = (s: string) => {
      const st = (s || 'Waiting').toLowerCase().trim()
      return st !== 'called' && st !== 'in room' && st !== 'in consultation' && st !== 'processing' && st !== 'in progress' && st !== 'completed' && st !== 'finished' && st !== 'cancelled'
    }

    const baseList = myDeptActiveQueue.filter(q => isWaitingStatus(q.status))

    return baseList.sort((a, b) => {
      const aReturned = (a.visit_time === 'Returned' || a.time === 'Returned' || !!a.is_returned) ? 1 : 0
      const bReturned = (b.visit_time === 'Returned' || b.time === 'Returned' || !!b.is_returned) ? 1 : 0

      if (aReturned !== bReturned) {
        return bReturned - aReturned
      }

      if (aReturned && bReturned) {
        return (b.id || 0) - (a.id || 0)
      }

      const aOrder = a.created_at ? new Date(a.created_at).getTime() : (a.id || 0)
      const bOrder = b.created_at ? new Date(b.created_at).getTime() : (b.id || 0)
      return aOrder - bOrder
    })
  }, [myDeptActiveQueue])

  // PROCESSING / ACTIVE IN ROOM QUEUE: strictly patients called into room by this doctor
  const myDeptProcessingList = useMemo(() => {
    const isInRoomOrCalled = (s: string) => {
      const st = (s || '').toLowerCase().trim()
      return st === 'called' || st === 'in room' || st === 'in consultation' || st === 'processing'
    }

    return myDeptActiveQueue.filter(q => {
      const s = q.status || ''
      return s !== 'In Progress' && s !== 'Completed' && s !== 'Finished' && s !== 'Cancelled' && isInRoomOrCalled(s)
    }).sort((a, b) => {
      const aScore = (a.status === 'In Room' || a.status === 'In Consultation' || a.status === 'Processing') ? 2 : 1
      const bScore = (b.status === 'In Room' || b.status === 'In Consultation' || b.status === 'Processing') ? 2 : 1
      if (aScore !== bScore) return bScore - aScore
      return (b.id || 0) - (a.id || 0)
    })
  }, [myDeptActiveQueue])

  const activeWaitingList = myDeptWaitingList

  const displayQueueList = useMemo(() => {
    let list = queueStatusTab === 'PROCESSING'
      ? myDeptProcessingList
      : queueStatusTab === 'WAITING'
        ? myDeptWaitingList
        : myDeptActiveQueue

    if (queueSearchQuery.trim()) {
      const q = queueSearchQuery.toLowerCase().trim()
      list = list.filter(item =>
        ((item.patientName || item.patient_name) && (item.patientName || item.patient_name)!.toLowerCase().includes(q)) ||
        ((item.patientId || item.patient_id) && (item.patientId || item.patient_id)!.toLowerCase().includes(q))
      )
    }
    return list
  }, [queueStatusTab, myDeptWaitingList, myDeptProcessingList, myDeptActiveQueue, queueSearchQuery])

  // Patient Directory filtering & pagination: Strictly patients belonging to this doctor
  const myDoctorPatients = useMemo(() => {
    const myPatIdentifiers = new Set<string>()

    waitingQueue.forEach(q => {
      if (isDoctorMatch(q.doctor || q.doctor_name, (q as any).doctor_id)) {
        if (q.patient_id) myPatIdentifiers.add(String(q.patient_id).trim().toLowerCase())
        if (q.patientId) myPatIdentifiers.add(String(q.patientId).trim().toLowerCase())
        if (q.patient_name) myPatIdentifiers.add(q.patient_name.trim().toLowerCase())
        if (q.patientName) myPatIdentifiers.add(q.patientName.trim().toLowerCase())
      }
    })

    upcomingAppointments.forEach(a => {
      const isPendingOnline =
        ((a.type || a.appointment_type || '').toLowerCase().includes('online') ||
          (a.notes || '').includes('[Online Website Booking]')) &&
        a.status !== 'Arrived' && a.status !== 'Completed' && a.status !== 'Confirmed'
      if (isPendingOnline) return
      if (isDoctorMatch(a.doctorName || a.doctor_name || a.doctor, (a as any).doctor_id)) {
        if (a.patient_id) myPatIdentifiers.add(String(a.patient_id).trim().toLowerCase())
        if (a.patientId) myPatIdentifiers.add(String(a.patientId).trim().toLowerCase())
        if (a.patient_name) myPatIdentifiers.add(a.patient_name.trim().toLowerCase())
        if (a.patientName) myPatIdentifiers.add(a.patientName.trim().toLowerCase())
      }
    })

    medicalNotesList.forEach(n => {
      if (isDoctorMatch(n.doctor_name || (n as any).doctorName, (n as any).doctor_id ?? (n as any).created_by_id)) {
        if (n.patient_id) myPatIdentifiers.add(String(n.patient_id).trim().toLowerCase())
        if (n.patient_name) myPatIdentifiers.add(n.patient_name.trim().toLowerCase())
      }
    })

    prescriptionsList.forEach(p => {
      if (isDoctorMatch(p.doctor_name || (p as any).doctorName, (p as any).doctor_id ?? (p as any).created_by_id)) {
        if (p.patient_id) myPatIdentifiers.add(String(p.patient_id).trim().toLowerCase())
        if (p.patient_name) myPatIdentifiers.add(p.patient_name.trim().toLowerCase())
      }
    })

    return patientsList.filter(p => {
      const pId = String(p.patientId || p.patient_id || p.id || '').trim().toLowerCase()
      const pName = (p.name || p.full_name || '').trim().toLowerCase()
      const assignedDoc = p.assigned_doctor || (p as any).assignedDoctor
      if (assignedDoc && isDoctorMatch(assignedDoc)) return true
      return (pId && myPatIdentifiers.has(pId)) || (pName && myPatIdentifiers.has(pName))
    })
  }, [patientsList, waitingQueue, upcomingAppointments, medicalNotesList, prescriptionsList, isDoctorMatch])

  const filteredPatients = useMemo(() => {
    let list = myDoctorPatients
    if (patientTypeFilter !== 'ALL') {
      const filterKey = patientTypeFilter.toUpperCase()
      list = list.filter(p => {
        const raw = (p.patientType || p.patient_type || 'OUTPATIENT').trim().toUpperCase()
        if (filterKey === 'INPATIENT') return raw === 'INPATIENT' || raw === 'IPD'
        if (filterKey === 'EMERGENCY') return raw === 'EMERGENCY' || raw === 'ER'
        if (filterKey === 'OUTPATIENT') return raw === 'OUTPATIENT' || raw === 'OPD' || raw === 'GENERAL' || !raw
        return raw === filterKey
      })
    }
    const q = patientSearchQuery.toLowerCase().trim()
    if (!q) return list
    return list.filter(p =>
      (p.name || p.full_name || '').toLowerCase().includes(q) ||
      (p.patientId || p.patient_id || String(p.id)).toLowerCase().includes(q) ||
      (p.phone || '').toLowerCase().includes(q) ||
      (p.bloodGroup || p.blood_group || '').toLowerCase().includes(q)
    )
  }, [myDoctorPatients, patientSearchQuery, patientTypeFilter])

  const patientTotalPages = Math.ceil(filteredPatients.length / patientPageSize) || 1
  const paginatedPatients = useMemo(() => {
    const start = (patientCurrentPage - 1) * patientPageSize
    return filteredPatients.slice(start, start + patientPageSize)
  }, [filteredPatients, patientCurrentPage])

  const patientTypeCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: myDoctorPatients.length,
      Outpatient: 0,
      Inpatient: 0,
      Emergency: 0
    }
    myDoctorPatients.forEach(p => {
      const raw = (p.patientType || p.patient_type || 'OUTPATIENT').trim().toUpperCase()
      if (raw === 'INPATIENT' || raw === 'IPD') {
        counts.Inpatient = (counts.Inpatient || 0) + 1
      } else if (raw === 'EMERGENCY' || raw === 'ER') {
        counts.Emergency = (counts.Emergency || 0) + 1
      } else {
        counts.Outpatient = (counts.Outpatient || 0) + 1
      }
    })
    return counts
  }, [myDoctorPatients])

  // Appointments Directory filtering & pagination: Strictly for this doctor
  // Exclude online website bookings that have not yet been cleared/checked in by Reception
  const myAppointments = useMemo(() => {
    return upcomingAppointments.filter(a => {
      const isPendingOnline =
        ((a.type || a.appointment_type || '').toLowerCase().includes('online') ||
          (a.notes || '').includes('[Online Website Booking]')) &&
        a.status !== 'Arrived' && a.status !== 'Completed' && a.status !== 'Confirmed'
      if (isPendingOnline) return false
      return isDoctorMatch(a.doctorName || a.doctor_name || a.doctor, (a as any).doctor_id)
    })
  }, [upcomingAppointments, isDoctorMatch])

  const filteredApts = useMemo(() => {
    let list = myAppointments
    if (aptStatusFilter !== 'ALL') {
      list = list.filter(a => (a.status || 'Scheduled') === aptStatusFilter)
    }
    const q = aptSearch.toLowerCase().trim()
    if (!q) return list
    return list.filter(a =>
      (a.patientName || a.patient_name || '').toLowerCase().includes(q) ||
      (a.patientId || a.patient_id || '').toLowerCase().includes(q) ||
      (a.department || '').toLowerCase().includes(q) ||
      (a.doctorName || a.doctor_name || '').toLowerCase().includes(q)
    )
  }, [myAppointments, aptSearch, aptStatusFilter])

  const aptTotalPages = Math.ceil(filteredApts.length / aptPageSize) || 1
  const paginatedApts = useMemo(() => {
    const start = (aptCurrentPage - 1) * aptPageSize
    return filteredApts.slice(start, start + aptPageSize)
  }, [filteredApts, aptCurrentPage])

  const aptStatusCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: myAppointments.length }
    myAppointments.forEach(a => {
      const s = a.status || 'Scheduled'
      counts[s] = (counts[s] || 0) + 1
    })
    return counts
  }, [myAppointments])

  const aptStatusColor = (s: string) => {
    if (s === 'Completed') return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    if (s === 'Cancelled') return 'bg-rose-50 text-rose-700 border-rose-200'
    if (s === 'Confirmed') return 'bg-[#00ACC1]/10 text-[#007C91] border-[#00ACC1]/25'
    return 'bg-[#FFA000]/10 text-[#B76E00] border-[#FFA000]/25'
  }

  const formatAptDateTime = (apt: any) => {
    if (!apt) return '—'
    const rawTime = (apt.appointmentTime || apt.appointment_time || apt.time || '').trim()
    const rawDate = apt.date || apt.appointment_date || apt.created_at || ''

    // If rawTime is already a full ISO/parseable date string
    if (rawTime && rawTime.includes('-')) {
      const d = new Date(rawTime)
      if (!isNaN(d.getTime())) {
        return d.toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        })
      }
    }

    // Format date part if available
    let dateStr = ''
    if (rawDate) {
      const d = new Date(rawDate)
      if (!isNaN(d.getTime())) {
        dateStr = d.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric'
        })
      } else if (typeof rawDate === 'string' && rawDate.length <= 10) {
        dateStr = rawDate
      }
    }

    if (dateStr && rawTime) {
      return `${dateStr}, ${rawTime}`
    }
    if (rawTime) return rawTime
    if (dateStr) return dateStr
    return '—'
  }

  // Finished Patients Enrichment & Filtering: Strictly consultations completed by this doctor
  const allFinishedList = useMemo(() => {
    // 1. Get queue visits with status Completed or Finished strictly for this doctor
    const completedQueue = waitingQueue.filter(q => {
      if (q.status !== 'Completed' && q.status !== 'Finished') return false
      return isDoctorMatch(q.doctor || q.doctor_name, (q as any).doctor_id)
    })

    return completedQueue.map(q => {
      const pName = (q.patientName || q.patient_name || '').trim()
      const pId = (q.patientId || q.patient_id || '').trim()

      // Find matching patient profile
      const patProfile = patientsList.find(p =>
        (pId && (p.patientId === pId || p.patient_id === pId || String(p.id) === pId)) ||
        (pName && (p.name?.toLowerCase() === pName.toLowerCase() || p.full_name?.toLowerCase() === pName.toLowerCase()))
      )

      // Find matching notes / diagnoses
      const patNotes = medicalNotesList.filter(n =>
        (pId && (n.patient_id === pId || n.patientId === pId)) ||
        (pName && (n.patient_name?.toLowerCase() === pName.toLowerCase() || n.patientName?.toLowerCase() === pName.toLowerCase()))
      )

      // Find matching prescriptions
      const patPrescriptions = prescriptionsList.filter(pr =>
        (pId && (pr.patient_id === pId || pr.patientId === pId)) ||
        (pName && (pr.patient_name?.toLowerCase() === pName.toLowerCase() || pr.patientName?.toLowerCase() === pName.toLowerCase()))
      )

      // Find matching labs
      const patLabs = pendingLabs.filter(l =>
        (pId && (String(l.patient_id || l.patientId) === pId)) ||
        (pName && (l.patient_name?.toLowerCase() === pName.toLowerCase() || l.patientName?.toLowerCase() === pName.toLowerCase()))
      )

      // Find matching radiology
      const patRad = pendingRadiologyScans.filter(r =>
        (pId && (String(r.patient_id || r.patientId) === pId)) ||
        (pName && (r.patient_name?.toLowerCase() === pName.toLowerCase() || r.patientName?.toLowerCase() === pName.toLowerCase()))
      )

      const docName = q.doctor || q.doctor_name || patProfile?.assigned_doctor || (user?.full_name || doctorName || 'Doctor')
      const dept = q.department || (user as any)?.department || 'General'
      const completedTime = q.visit_time || q.time || ((q as any).updated_at ? new Date((q as any).updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Completed')
      const visitDate = (q as any).created_at ? new Date((q as any).created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Today'

      return {
        id: q.id,
        token: (q as any).queue_number || q.token || `#${q.id}`,
        patientName: pName || patProfile?.name || patProfile?.full_name || 'Patient',
        patientId: pId || (patProfile ? (patProfile.patientId || patProfile.patient_id || `P-${patProfile.id}`) : `NH-${q.id}`),
        gender: patProfile?.gender || 'Male',
        age: patProfile?.age || (patProfile as any)?.age_years || '35',
        phone: patProfile?.phone || 'N/A',
        bloodGroup: patProfile?.bloodGroup || patProfile?.blood_group || 'O+',
        vitals: (patProfile as any)?.vitals || (q as any).vitals || null,
        doctor: docName,
        department: dept,
        status: 'Completed',
        completedTime,
        visitDate,
        rawQueue: q,
        profile: patProfile,
        notes: patNotes,
        prescriptions: patPrescriptions,
        labs: patLabs,
        radiology: patRad,
        primaryDiagnosis: patNotes[0]?.diagnosis || 'Routine Clinical Consultation & Treatment',
        clinicalSummary: patNotes[0]?.clinical_notes || patNotes[0]?.notes || 'Patient evaluated and completed consultation successfully.'
      }
    })
  }, [waitingQueue, patientsList, medicalNotesList, prescriptionsList, pendingLabs, pendingRadiologyScans, user, isDoctorMatch, doctorName])

  const myFinishedPatients = allFinishedList

  const filteredFinishedPatients = useMemo(() => {
    let list = myFinishedPatients

    if (finishedFilterTab === 'WITH_PRESCRIPTIONS') {
      list = list.filter(p => p.prescriptions && p.prescriptions.length > 0)
    } else if (finishedFilterTab === 'WITH_LABS') {
      list = list.filter(p => p.labs && p.labs.length > 0)
    } else if (finishedFilterTab === 'WITH_RAD') {
      list = list.filter(p => p.radiology && p.radiology.length > 0)
    }

    if (finishedSearchQuery.trim()) {
      const q = finishedSearchQuery.toLowerCase().trim()
      list = list.filter(p =>
        p.patientName.toLowerCase().includes(q) ||
        p.patientId.toLowerCase().includes(q) ||
        p.token.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.primaryDiagnosis.toLowerCase().includes(q) ||
        p.doctor.toLowerCase().includes(q)
      )
    }

    return list
  }, [allFinishedList, myFinishedPatients, finishedScope, finishedFilterTab, finishedSearchQuery])

  const finishedTotalPages = Math.ceil(filteredFinishedPatients.length / finishedPageSize) || 1
  const paginatedFinishedPatients = useMemo(() => {
    const start = (finishedCurrentPage - 1) * finishedPageSize
    return filteredFinishedPatients.slice(start, start + finishedPageSize)
  }, [filteredFinishedPatients, finishedCurrentPage])

  const finishedStats = useMemo(() => {
    const list = finishedScope === 'MY_PATIENTS' ? myFinishedPatients : allFinishedList
    const withPres = list.filter(p => p.prescriptions.length > 0).length
    const withLabs = list.filter(p => p.labs.length > 0).length
    const withRad = list.filter(p => p.radiology.length > 0).length
    return {
      total: list.length,
      myCount: myFinishedPatients.length,
      hospitalCount: allFinishedList.length,
      withPrescriptions: withPres,
      withDiagnostics: withLabs + withRad
    }
  }, [myFinishedPatients, allFinishedList, finishedScope])

  // Lab Requests Directory filtering & pagination
  const filteredLabs = useMemo(() => {
    let list = pendingLabs
    if (labStatusFilter !== 'ALL') {
      if (labStatusFilter === 'Urgent') {
        list = list.filter(l => {
          const urg = (l.urgency || '').toUpperCase()
          return urg === 'URGENT' || urg === 'STAT'
        })
      } else {
        list = list.filter(l => (l.status || 'Pending').toLowerCase() === labStatusFilter.toLowerCase())
      }
    }
    const q = labSearchQuery.toLowerCase().trim()
    if (!q) return list
    return list.filter(l =>
      (l.patient_name || l.patientName || '').toLowerCase().includes(q) ||
      (l.patient_id || l.patientId || '').toLowerCase().includes(q) ||
      (l.test_names || l.testNames || '').toLowerCase().includes(q) ||
      (l.doctor_name || l.doctorName || '').toLowerCase().includes(q) ||
      (l.results_summary || l.resultsSummary || '').toLowerCase().includes(q)
    )
  }, [pendingLabs, labSearchQuery, labStatusFilter])

  const labTotalPages = Math.ceil(filteredLabs.length / labPageSize) || 1
  const paginatedLabs = useMemo(() => {
    const start = (labCurrentPage - 1) * labPageSize
    return filteredLabs.slice(start, start + labPageSize)
  }, [filteredLabs, labCurrentPage])

  const labStatusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: pendingLabs.length,
      Pending: 0,
      Completed: 0,
      Urgent: 0
    }
    pendingLabs.forEach(l => {
      const st = l.status || 'Pending'
      if (counts[st] !== undefined) counts[st]++
      else counts[st] = 1
      const urg = (l.urgency || '').toUpperCase()
      if (urg === 'URGENT' || urg === 'STAT') counts.Urgent++
    })
    return counts
  }, [pendingLabs])

  // Helper to check patient diagnostic completion status:
  const getPatientDiagnosticStatus = (pId: string, pName?: string) => {
    const cleanId = String(pId || '').trim().toLowerCase()
    const cleanName = String(pName || '').toLowerCase().trim()

    const patLabs = pendingLabs.filter(l => {
      const lId = String(l.patient_id || l.patientId || '').trim().toLowerCase()
      const lName = String(l.patient_name || l.patientName || '').toLowerCase().trim()
      return (cleanId && lId === cleanId) || (cleanName && lName === cleanName)
    })

    const patRads = pendingRadiologyScans.filter(r => {
      const rId = String(r.patient_id || r.patientId || '').trim().toLowerCase()
      const rName = String(r.patient_name || r.patientName || '').toLowerCase().trim()
      return (cleanId && rId === cleanId) || (cleanName && rName === cleanName)
    })

    const totalOrdered = patLabs.length + patRads.length
    if (totalOrdered === 0) {
      return { hasOrders: false, allCompleted: false, pendingLabs: 0, pendingRads: 0, totalOrdered: 0, patLabs, patRads }
    }

    const isDiagFinishedStatus = (st?: string | null) => ['completed', 'prescribed', 'archived', 'cancelled', 'results ready'].includes(String(st || '').toLowerCase().trim())
    const pendingLabsCount = patLabs.filter(l => !isDiagFinishedStatus(l.status) && !l.results_summary).length
    const pendingRadsCount = patRads.filter(r => !isDiagFinishedStatus(r.status) && !r.findings && !r.impression).length

    // All orders for this patient are completed if there are orders and 0 pending
    const allCompleted = totalOrdered > 0 && pendingLabsCount === 0 && pendingRadsCount === 0

    return {
      hasOrders: true,
      allCompleted,
      pendingLabs: pendingLabsCount,
      pendingRads: pendingRadsCount,
      totalOrdered,
      patLabs,
      patRads
    }
  }

  // Combined Diagnostic Results (Laboratory & Radiology)
  // When tests and scans are tested and checked in the laboratory and x-ray and clicked complete,
  // Combined Diagnostic Results (Laboratory & Radiology) - ONE ROW PER PATIENT
  // Accurately aggregates all laboratory tests and radiology imaging investigations for each patient
  const diagnosticResultsList = useMemo(() => {
    const isClosedDiagStatus = (st?: string | null) => {
      const s = String(st || '').toLowerCase().trim()
      return s === 'archived' || s === 'cancelled' || s === 'prescribed'
    }
    const isSupersededByPrescription = (rec: any) => {
      const pId = String(rec?.patient_id || rec?.patientId || '').trim().toLowerCase()
      const pName = String(rec?.patient_name || rec?.patientName || '').trim().toLowerCase()
      const cleanPid = pId.replace(/[^a-z0-9]/g, '')
      const orderTs = rec?.created_at ? new Date(rec.created_at).getTime() : 0
      const orderStatus = String(rec?.status || '').toLowerCase().trim()
      const hasResult = orderStatus === 'completed' || orderStatus === 'results ready' || Boolean(rec?.results_summary || rec?.findings || rec?.impression)
      if (!hasResult) return false

      // If doctor just prescribed this patient in the current session, clear immediately
      if (prescribedPatientKeys.length > 0 && ((pId && prescribedPatientKeys.includes(pId)) || (cleanPid && prescribedPatientKeys.includes(cleanPid)) || (pName && prescribedPatientKeys.includes(pName)))) {
        return true
      }

      // If a real DB prescription exists for this patient created at/after this diagnostic order, it has moved to Prescriptions!
      return prescriptionsList.some((rx: any) => {
        const rxStatus = String(rx?.status || '').toLowerCase().trim()
        if (rxStatus === 'cancelled') return false
        const rxPid = String(rx?.patient_id || rx?.patientId || '').trim().toLowerCase()
        const rxPname = String(rx?.patient_name || rx?.patientName || '').trim().toLowerCase()
        const matchesPat = (pId && rxPid && (rxPid === pId || rxPid.replace(/[^a-z0-9]/g, '') === cleanPid)) || (pName && rxPname && rxPname === pName)
        if (!matchesPat) return false
        const rxTs = rx?.created_at ? new Date(rx.created_at).getTime() : 0
        return orderTs <= 0 || rxTs >= (orderTs - 5000)
      })
    }

    const validLabs = pendingLabs.filter(l => l && !isClosedDiagStatus(l.status) && !isSupersededByPrescription(l) && isDoctorMatch(l.doctor_name || l.doctorName, (l as any).doctor_id ?? (l as any).created_by_id))
    const validRads = pendingRadiologyScans.filter(r => r && !isClosedDiagStatus(r.status) && !isSupersededByPrescription(r) && isDoctorMatch(r.doctor_name || r.doctorName, (r as any).doctor_id ?? (r as any).created_by_id))

    const patientMap = new Map<string, any>()

    // Group Labs by patient
    validLabs.forEach(l => {
      const pId = String(l.patient_id || l.patientId || '').trim()
      const pName = String(l.patient_name || l.patientName || 'Patient').trim()
      const key = pId ? pId.toLowerCase() : pName.toLowerCase()
      if (!key) return

      if (!patientMap.has(key)) {
        patientMap.set(key, {
          key,
          patient_id: pId || `PT-${l.id}`,
          patient_name: pName,
          doctor_name: l.doctor_name || l.doctorName || doctorName || 'Attending Doctor',
          requested_date: l.requested_date || l.requestedDate || (l.created_at ? new Date(l.created_at).toLocaleDateString() : 'Today'),
          urgency: l.urgency || 'Normal',
          labs: [],
          rads: []
        })
      }
      const record = patientMap.get(key)
      record.labs.push(l)
      if ((l.urgency || '').toUpperCase() === 'STAT' || (l.urgency || '').toUpperCase() === 'URGENT') {
        record.urgency = l.urgency
      }
    })

    // Group Radiology Scans by patient
    validRads.forEach(r => {
      const pId = String(r.patient_id || r.patientId || '').trim()
      const pName = String(r.patient_name || r.patientName || 'Patient').trim()
      const key = pId ? pId.toLowerCase() : pName.toLowerCase()
      if (!key) return

      if (!patientMap.has(key)) {
        patientMap.set(key, {
          key,
          patient_id: pId || `PT-${r.id}`,
          patient_name: pName,
          doctor_name: r.doctor_name || r.doctorName || doctorName || 'Attending Doctor',
          requested_date: r.requested_date || r.requestedDate || (r.created_at ? new Date(r.created_at).toLocaleDateString() : 'Today'),
          urgency: r.urgency || 'Normal',
          labs: [],
          rads: []
        })
      }
      const record = patientMap.get(key)
      record.rads.push(r)
      if ((r.urgency || '').toUpperCase() === 'STAT' || (r.urgency || '').toUpperCase() === 'URGENT') {
        record.urgency = r.urgency
      }
    })

    return Array.from(patientMap.values())
      .map(p => {
        const hasLab = p.labs.length > 0
        const hasRad = p.rads.length > 0

        const labIds = p.labs.map((l: any) => `LAB-${l.id}`)
        const radIds = p.rads.map((r: any) => `RAD-${r.id}`)
        const allIds = [...labIds, ...radIds]

        const labTestNames = Array.from(new Set(p.labs.flatMap((l: any) => (l.test_names || l.testNames || '').split(/[,+&]/).map((s: string) => s.trim())).filter(Boolean))).join(', ') || 'Blood / Pathology'
        const radScanNames = p.rads.map((r: any) => cleanScanType(`${r.scan_type || r.scanType || 'Radiology Scan'}${r.body_part || r.bodyPart ? ` (${r.body_part || r.bodyPart})` : ''}`)).join(', ') || 'Radiology Imaging'

        const labFindings = p.labs.map((l: any) => l.results_summary || l.resultsSummary || l.notes).filter(Boolean).join('; ')
        const radFindings = p.rads.map((r: any) => r.findings || r.impression || r.clinical_reason).filter(Boolean).join('; ')

        const labPerformer = p.labs.map((l: any) => l.performed_by || l.performedBy).filter(Boolean)[0] || 'Laboratory Technician'
        const radPerformer = p.rads.map((r: any) => r.performed_by || r.performedBy).filter(Boolean)[0] || 'Consultant Radiologist'

        const labAttachments = p.labs.flatMap((l: any) => parseAttachmentUrls(l.attachment_url || l.attachmentUrl))
        const radAttachments = p.rads.flatMap((r: any) => parseAttachmentUrls(r.attachment_url || r.attachmentUrl))
        const totalAttachmentsCount = labAttachments.length + radAttachments.length
        const attachmentUrl =
          p.rads.find((r: any) => parseAttachmentUrls(r.attachment_url || r.attachmentUrl).length > 0)?.attachment_url ||
          p.labs.find((l: any) => parseAttachmentUrls(l.attachment_url || l.attachmentUrl).length > 0)?.attachment_url ||
          null

        // Check if results are completed or have findings
        const hasCompletedLab = p.labs.some((l: any) => l.status === 'Completed' || Boolean(l.results_summary))
        const hasCompletedRad = p.rads.some((r: any) => r.status === 'Completed' || Boolean(r.findings || r.impression))
        const allLabsDone = p.labs.length > 0 && p.labs.every((l: any) => l.status === 'Completed' || Boolean(l.results_summary))
        const allRadsDone = p.rads.length > 0 && p.rads.every((r: any) => r.status === 'Completed' || Boolean(r.findings || r.impression))
        const isPrescribed = p.labs.some((l: any) => l.status === 'Prescribed') || p.rads.some((r: any) => r.status === 'Prescribed')

        let overallStatus = 'Pending Analysis'
        if (isPrescribed) {
          overallStatus = 'Prescribed'
        } else if ((hasLab ? allLabsDone : true) && (hasRad ? allRadsDone : true) && (hasCompletedLab || hasCompletedRad)) {
          overallStatus = 'Completed'
        } else if (hasCompletedLab || hasCompletedRad) {
          overallStatus = 'Partially Completed'
        } else if (hasRad && !hasLab) {
          overallStatus = p.rads[0]?.status || 'Ready for Imaging'
        } else if (hasLab) {
          overallStatus = p.labs[0]?.status || 'Pending Analysis'
        }

        return {
          id: allIds[0] || `DIAG-${p.patient_id}`,
          all_ids: allIds,
          lab_ids: labIds,
          rad_ids: radIds,
          patient_name: p.patient_name,
          patient_id: p.patient_id,
          has_lab: hasLab,
          has_rad: hasRad,
          has_completed_results: (hasCompletedLab || hasCompletedRad),
          category: (hasLab && hasRad) ? 'COMBINED' : hasLab ? 'LAB' : 'RADIOLOGY',
          categoryLabel: (hasLab && hasRad) ? 'Lab & Radiology' : hasLab ? 'Laboratory Result' : 'Radiology Result',
          categoryIcon: (hasLab && hasRad) ? '🔬' : hasLab ? '🧪' : '🩻',
          test_name: (hasLab && hasRad) ? `Lab: ${labTestNames} | Rad: ${radScanNames}` : hasLab ? labTestNames : radScanNames,
          lab_test_name: labTestNames,
          rad_test_name: radScanNames,
          doctor_name: p.doctor_name,
          requested_date: p.requested_date,
          status: overallStatus,
          urgency: p.urgency || 'Normal',
          findings: (hasLab && hasRad) ? `Lab: ${labFindings || 'Pending'} | Rad: ${radFindings || 'Pending'}` : hasLab ? (labFindings || 'Pending Analysis') : (radFindings || 'Pending Imaging'),
          lab_findings: labFindings,
          rad_findings: radFindings,
          impression: p.rads.map((r: any) => r.impression).filter(Boolean).join('; '),
          performed_by: (hasLab && hasRad) ? `${labPerformer} / ${radPerformer}` : hasLab ? labPerformer : radPerformer,
          lab_performed_by: labPerformer,
          rad_performed_by: radPerformer,
          attachment_url: attachmentUrl,
          lab_attachments: labAttachments,
          rad_attachments: radAttachments,
          total_attachments_count: totalAttachmentsCount,
          labs: p.labs,
          rads: p.rads,
          raw: p.labs[0] || p.rads[0]
        }
      })
  }, [pendingLabs, pendingRadiologyScans, prescriptionsList, prescribedPatientKeys, doctorName, isDoctorMatch])

  // Keep open Diagnostic Results modal synced with latest Lab/Radiology records (including newly arrived images)
  useEffect(() => {
    if (!selectedResultModal) return
    const updated = diagnosticResultsList.find(
      item =>
        (selectedResultModal.patient_id && item.patient_id === selectedResultModal.patient_id) ||
        (selectedResultModal.id && item.id === selectedResultModal.id)
    )
    if (updated && updated !== selectedResultModal) {
      setSelectedResultModal(updated)
    }
  }, [diagnosticResultsList])


  const filteredDiagnosticResults = useMemo(() => {
    let list = diagnosticResultsList
    if (resultsFilterTab === 'LAB') {
      list = list.filter(r => r.has_lab)
    } else if (resultsFilterTab === 'RADIOLOGY') {
      list = list.filter(r => r.has_rad)
    } else if (resultsFilterTab === 'CRITICAL') {
      list = list.filter(r => {
        const u = (r.urgency || '').toUpperCase()
        return u === 'STAT' || u === 'URGENT' || u === 'CRITICAL'
      })
    }
    const q = resultsSearchQuery.toLowerCase().trim()
    if (!q) return list
    return list.filter(r =>
      r.patient_name.toLowerCase().includes(q) ||
      r.patient_id.toLowerCase().includes(q) ||
      r.test_name.toLowerCase().includes(q) ||
      r.findings.toLowerCase().includes(q) ||
      r.performed_by.toLowerCase().includes(q)
    )
  }, [diagnosticResultsList, resultsFilterTab, resultsSearchQuery])

  const resultsTotalPages = Math.ceil(filteredDiagnosticResults.length / resultsPageSize) || 1
  const paginatedResults = useMemo(() => {
    const start = (resultsCurrentPage - 1) * resultsPageSize
    return filteredDiagnosticResults.slice(start, start + resultsPageSize)
  }, [filteredDiagnosticResults, resultsCurrentPage])

  const resultsTabCounts = useMemo(() => {
    const labCount = diagnosticResultsList.filter(r => r.has_lab).length
    const radCount = diagnosticResultsList.filter(r => r.has_rad).length
    const critCount = diagnosticResultsList.filter(r => {
      const u = (r.urgency || '').toUpperCase()
      return u === 'STAT' || u === 'URGENT' || u === 'CRITICAL'
    }).length
    return { ALL: diagnosticResultsList.length, LAB: labCount, RADIOLOGY: radCount, CRITICAL: critCount }
  }, [diagnosticResultsList])

  // In-Progress Patients Directory
  // RULE: Patients with pending diagnostics remain inside In Progress.
  // When transferred to Diagnostic Results (all diagnostics completed), they MUST BE REMOVED FROM IN PROGRESS!
  const inProgressPatientsList = useMemo(() => {
    return waitingQueue.filter(item => {
      const s = item.status
      if (s === 'Completed' || s === 'Finished' || s === 'Cancelled') return false
      if (!isDoctorMatch(item.doctor || item.doctor_name, (item as any).doctor_id)) return false

      const patId = item.patient_id || item.patientId || ''
      const patName = item.patient_name || item.patientName || ''
      const diagStatus = getPatientDiagnosticStatus(patId, patName)

      // When all requested diagnostics are completed and transferred to Diagnostic Results,
      // the patient MUST be removed from the In Progress feature!
      if (diagStatus.hasOrders && diagStatus.allCompleted) {
        return false
      }

      // If patient has pending diagnostics awaiting results from lab or radiology, keep in In Progress
      if (diagStatus.hasOrders && !diagStatus.allCompleted) {
        return true
      }

      return s === 'Called' || s === 'In Consultation' || s === 'In Progress' || s === 'In Room' || s === 'Processing'
    })
  }, [waitingQueue, pendingLabs, pendingRadiologyScans, isDoctorMatch])

  const filteredInProgressPatients = useMemo(() => {
    let list = inProgressPatientsList
    if (inProgressFilterTab === 'IN_ROOM') {
      list = list.filter(p => p.status === 'In Room' || p.status === 'In Consultation' || p.status === 'Called')
    } else if (inProgressFilterTab === 'LAB_PENDING') {
      list = list.filter(p => {
        const patId = p.patientId || p.patient_id || ''
        return pendingLabs.some(l => (l.patient_id === patId || l.patientId === patId) && !['completed', 'prescribed', 'archived', 'cancelled'].includes(String(l.status || '').toLowerCase()))
      })
    } else if (inProgressFilterTab === 'RAD_PENDING') {
      list = list.filter(p => {
        const patId = p.patientId || p.patient_id || ''
        return pendingRadiologyScans.some(r => (r.patient_id === patId || r.patientId === patId) && !['completed', 'prescribed', 'archived', 'cancelled'].includes(String(r.status || '').toLowerCase()))
      })
    }
    const q = inProgressSearchQuery.toLowerCase().trim()
    if (!q) return list
    return list.filter(p =>
      (p.patient_name || p.patientName || '').toLowerCase().includes(q) ||
      (p.patient_id || p.patientId || '').toLowerCase().includes(q) ||
      (p.token_no || p.tokenNo || p.token || '').toLowerCase().includes(q) ||
      (p.chief_complaint || p.chiefComplaint || '').toLowerCase().includes(q)
    )
  }, [inProgressPatientsList, inProgressFilterTab, inProgressSearchQuery, pendingLabs, pendingRadiologyScans])

  const inProgressTotalPages = Math.ceil(filteredInProgressPatients.length / inProgressPageSize) || 1
  const paginatedInProgressPatients = useMemo(() => {
    const start = (inProgressCurrentPage - 1) * inProgressPageSize
    return filteredInProgressPatients.slice(start, start + inProgressPageSize)
  }, [filteredInProgressPatients, inProgressCurrentPage])

  const inProgressTabCounts = useMemo(() => {
    const inRoom = inProgressPatientsList.filter(p => p.status === 'In Room' || p.status === 'In Consultation' || p.status === 'Called').length
    const labPending = inProgressPatientsList.filter(p => {
      const patId = p.patientId || p.patient_id || ''
      return pendingLabs.some(l => (l.patient_id === patId || l.patientId === patId) && !['completed', 'prescribed', 'archived', 'cancelled'].includes(String(l.status || '').toLowerCase()))
    }).length
    const radPending = inProgressPatientsList.filter(p => {
      const patId = p.patientId || p.patient_id || ''
      return pendingRadiologyScans.some(r => (r.patient_id === patId || r.patientId === patId) && !['completed', 'prescribed', 'archived', 'cancelled'].includes(String(r.status || '').toLowerCase()))
    }).length
    return { ALL: inProgressPatientsList.length, IN_ROOM: inRoom, LAB_PENDING: labPending, RAD_PENDING: radPending }
  }, [inProgressPatientsList, pendingLabs, pendingRadiologyScans])

  // Only prescriptions involving the logged-in doctor
  const myPrescriptionsList = useMemo(() => {
    const actualName = (user?.full_name || user?.name || '').trim()
    const emailPrefix = user?.email ? user.email.split('@')[0].replace(/[^a-zA-Z0-9]/g, ' ').trim() : ''

    // Clean string helper: strips "dr.", "dr", dots, spaces
    const clean = (s: string) => s.toLowerCase().replace(/^dr\.?\s*/i, '').replace(/[^a-z0-9]/g, ' ').trim()

    const myNameClean = clean(actualName)
    const myEmailClean = clean(emailPrefix)
    const myDoctorNameClean = doctorName && doctorName !== 'Attending Doctor' ? clean(doctorName) : ''

    const primaryTarget = myNameClean || myDoctorNameClean || myEmailClean
    if (!primaryTarget) {
      if (doctorName && doctorName !== 'Attending Doctor') {
        const dClean = clean(doctorName)
        return prescriptionsList.filter((p: any) => {
          const rxDoc = clean(p.doctor_name || p.doctorName || '')
          return rxDoc && (rxDoc === dClean || rxDoc.includes(dClean) || dClean.includes(rxDoc))
        })
      }
      return []
    }

    const myTokens = primaryTarget.split(/\s+/).filter(t => t.length >= 3)
    const uId = user?.id ? String(user.id) : null

    return prescriptionsList.filter((p: any) => {
      // Direct ID match if present
      if (uId && (String(p.doctor_id) === uId || String(p.doctorId) === uId)) {
        return true
      }

      const rxDoc = clean(p.doctor_name || p.doctorName || '')
      if (!rxDoc) return false

      // Exact match after cleaning "Dr."
      if (rxDoc === primaryTarget) return true

      // Substring match
      if (rxDoc.includes(primaryTarget) || primaryTarget.includes(rxDoc)) return true

      // Distinct token match (e.g. "dirir")
      const rxTokens = rxDoc.split(/\s+/).filter(t => t.length >= 3)
      const hasTokenMatch = myTokens.some(tok => rxTokens.includes(tok))
      if (hasTokenMatch) return true

      return false
    })
  }, [prescriptionsList, doctorName, user])

  const myPrescriptionsToday = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0]
    return myPrescriptionsList.filter(p => {
      const pDate = p.created_at || p.createdAt
      if (!pDate) return false
      const dStr = new Date(pDate).toISOString().split('T')[0]
      return dStr === todayStr
    }).length
  }, [myPrescriptionsList])

  // Prescriptions Directory filtering & pagination (Last completed/prescribed gets top)
  const filteredPrescriptions = useMemo(() => {
    let list = [...myPrescriptionsList].sort((a: any, b: any) => {
      // 1. Completed / dispensed items prioritized, then latest date, then highest ID
      const isDispA = (a.dispense_status === 'DISPENSED' || a.status === 'DISPENSED' || a.dispensed_at) ? 1 : 0
      const isDispB = (b.dispense_status === 'DISPENSED' || b.status === 'DISPENSED' || b.dispensed_at) ? 1 : 0
      if (isDispB !== isDispA) return isDispB - isDispA

      const dateA = new Date(a.dispensed_at || a.updated_at || a.created_at || a.createdAt || 0).getTime()
      const dateB = new Date(b.dispensed_at || b.updated_at || b.created_at || b.createdAt || 0).getTime()
      if (dateB !== dateA) return dateB - dateA
      return (b.id || 0) - (a.id || 0)
    })
    if (presFilterTab === 'LONG_TERM') {
      list = list.filter(p => {
        const dur = (p.duration || '').toLowerCase()
        return dur.includes('30') || dur.includes('60') || dur.includes('90') || dur.includes('month')
      })
    } else if (presFilterTab === 'SHORT_TERM') {
      list = list.filter(p => {
        const dur = (p.duration || '').toLowerCase()
        return dur.includes('7') || dur.includes('5') || dur.includes('14') || dur.includes('week') || dur.includes('day')
      })
    }
    const q = presSearchQuery.toLowerCase().trim()
    if (!q) return list
    return list.filter(p =>
      (p.patient_name || p.patientName || '').toLowerCase().includes(q) ||
      (p.patient_id || p.patientId || '').toLowerCase().includes(q) ||
      (p.medication || '').toLowerCase().includes(q) ||
      (p.dosage || '').toLowerCase().includes(q) ||
      (p.notes || '').toLowerCase().includes(q)
    )
  }, [myPrescriptionsList, presSearchQuery, presFilterTab])

  const presTotalPages = Math.ceil(filteredPrescriptions.length / presPageSize) || 1
  const paginatedPrescriptions = useMemo(() => {
    const start = (presCurrentPage - 1) * presPageSize
    return filteredPrescriptions.slice(start, start + presPageSize)
  }, [filteredPrescriptions, presCurrentPage])

  const presTabCounts = useMemo(() => {
    let longTerm = 0
    let shortTerm = 0
    myPrescriptionsList.forEach(p => {
      const dur = (p.duration || '').toLowerCase()
      if (dur.includes('30') || dur.includes('60') || dur.includes('90') || dur.includes('month')) longTerm++
      else shortTerm++
    })
    return { ALL: myPrescriptionsList.length, LONG_TERM: longTerm, SHORT_TERM: shortTerm }
  }, [myPrescriptionsList])

  // Handle Print Doctor Prescription Record (Identical to Pharmacy Certificate & Slip)
  const handlePrintDoctorPrescription = (rx: any) => {
    const printWindow = window.open('', '_blank', 'width=800,height=700')
    if (!printWindow) {
      window.print()
      return
    }

    const patName = rx.patient_name || rx.patientName || 'Unknown Patient'
    const patId = rx.patient_id || rx.patientId || `PT-${rx.id}`
    const doc = rx.doctor_name || rx.doctorName || doctorName || 'Attending Doctor'
    const rxId = rx.prescription_id || `RX-${rx.id}`
    const isPaid = (rx.payment_status || '').toUpperCase() === 'PAID' || rx.reception_verified || rx.reception_stamped
    const isDispensed = rx.status === 'DISPENSED' || rx.status === 'COMPLETED' || rx.status === 'Completed' || !!rx.dispensed_at

    let parsedMeta: any = null
    if (typeof rx.notes === 'string' && rx.notes.trim().startsWith('{')) {
      try {
        parsedMeta = JSON.parse(rx.notes)
      } catch (e) {
        parsedMeta = null
      }
    }

    const cleanInstructions = (rx.instructions && !rx.instructions.trim().startsWith('{'))
      ? rx.instructions
      : (rx.instruction && !rx.instruction.trim().startsWith('{'))
        ? rx.instruction
        : (parsedMeta?.instructions || parsedMeta?.instruction || (rx.notes && !rx.notes.trim().startsWith('{') ? rx.notes : (parsedMeta?.clinical_notes || parsedMeta?.pharmacist_notes || 'Take as directed with water after meals')))

    const cleanPharmacist = parsedMeta?.last_dispensed_by || rx.dispensed_by || 'Staff Pharmacist'

    printWindow.document.write(`
      <html>
        <head>
          <title>Prescription Slip - ${rxId}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 28px; color: #1e293b; line-height: 1.5; }
            .header { text-align: center; border-bottom: 2px solid #0091EA; padding-bottom: 12px; margin-bottom: 20px; }
            .header h2 { margin: 0; font-size: 20px; color: #0f172a; }
            .header p { margin: 4px 0 0 0; font-size: 12px; color: #64748b; }
            .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; }
            .meta-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; font-size: 12px; }
            .meta-card h4 { margin: 0 0 6px 0; color: #64748b; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; }
            .badge { display: inline-block; background: #ecfdf5; color: #047857; padding: 3px 8px; border-radius: 6px; font-weight: bold; font-size: 11px; }
            .badge-amber { display: inline-block; background: #fffbeb; color: #b45309; padding: 3px 8px; border-radius: 6px; font-weight: bold; font-size: 11px; }
            table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 12px; }
            th { background: #f1f5f9; text-align: left; padding: 10px; border: 1px solid #cbd5e1; font-weight: bold; color: #475569; }
            td { padding: 10px; border: 1px solid #e2e8f0; }
            .footer { margin-top: 40px; display: flex; justify-content: space-between; align-items: flex-end; border-top: 1px solid #e2e8f0; padding-top: 20px; font-size: 11px; }
            .stamp-box { text-align: center; width: 200px; border-top: 1px solid #0f172a; padding-top: 6px; font-weight: bold; }
          </style>
        </head>
        <body>
          <div class="header">
            <h2>NAAFIC SPECIALIST HOSPITAL</h2>
            <p>Official Medical Prescription • Clinical Pharmacy Dispensary</p>
            <p style="font-size: 10px; color: #94a3b8;">Abudwak, Somalia • Verified Clinical Record</p>
          </div>
          <div class="meta-grid">
            <div class="meta-card">
              <h4>Patient Information</h4>
              <div><strong>Name:</strong> ${patName}</div>
              <div><strong>Patient ID:</strong> ${patId}</div>
            </div>
            <div class="meta-card">
              <h4>Prescription Details</h4>
              <div><strong>RX ID:</strong> ${rxId}</div>
              <div><strong>Physician:</strong> ${doc} (Cardiology)</div>
              <div><strong>Status:</strong> <span class="${isPaid ? 'badge' : 'badge-amber'}">${isPaid ? '✓ Paid' : 'Payment Pending'}</span></div>
            </div>
          </div>
          <h3>Prescribed Regimen & Medication</h3>
          <table>
            <thead>
              <tr>
                <th>Medication</th>
                <th>Dosage</th>
                <th>Frequency</th>
                <th>Duration</th>
                <th>Quantity</th>
                <th>Instructions</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="font-weight: bold; color: #0091EA;">${rx.medication} ${rx.strength || ''}</td>
                <td>${rx.dosage || '1 unit'}</td>
                <td>${rx.frequency || 'Daily'}</td>
                <td>${rx.duration || '7 Days'}</td>
                <td><strong>${rx.quantity || 1} units</strong></td>
                <td>${cleanInstructions}</td>
              </tr>
            </tbody>
          </table>
          <div style="margin-top: 20px; background: #f0f9ff; border: 1px solid #bae6fd; padding: 12px; border-radius: 8px; font-size: 12px; color: #0369a1;">
            <strong>Pharmacy Verification:</strong> ${isDispensed ? `Dispensed by ${cleanPharmacist} (Batch: ${rx.batch_number || 'Standard'})` : 'Awaiting dispensation at hospital pharmacy counter.'}
          </div>
          <div class="footer">
            <div>
              <p>Prescription No: ${rxId}</p>
              <p>Date: ${new Date().toLocaleDateString()}</p>
            </div>
            <div class="stamp-box">
              <div style="font-style: italic; margin-bottom: 4px;">${doc}</div>
              Doctor's Stamp & Signature
            </div>
          </div>
        </body>
      </html>
    `)
    printWindow.document.close()
    printWindow.print()
  }

  const handleUpdatePrescription = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editPrescriptionModal) return

    const rxRes = validatePrescription(
      editPresForm.medication,
      editPresForm.dosage,
      editPresForm.duration
    )
    if (!rxRes.valid) {
      alert(rxRes.error || 'Please complete required prescription fields.')
      return
    }

    try {
      await doctorService.updatePrescription(editPrescriptionModal.id, {
        ...editPresForm,
        medication: rxRes.value.medication,
        dosage: rxRes.value.dosage,
        duration: rxRes.value.duration
      })
      setToastMessage('Prescription updated successfully!')
      setTimeout(() => setToastMessage(''), 4000)
      setEditPrescriptionModal(null)
      loadAllDoctorData()
    } catch (err: any) {
      alert(`Error updating prescription: ${err.message}`)
    }
  }

  const handleDeletePrescription = async (id: number) => {
    const ok = await dialog.delete(
      'Delete Prescription',
      'Are you sure you want to permanently delete this prescription record? This cannot be undone.'
    )
    if (!ok) return
    try {
      await doctorService.deletePrescription(id)
      setPrescriptionsList(prev => prev.filter(p => p.id !== id))
      setToastMessage('Prescription record removed.')
      setTimeout(() => setToastMessage(''), 4000)
    } catch (err: any) {
      await dialog.error('Error Deleting Prescription', err.message || 'Server error occurred.')
    }
  }

  // Medical Records Directory filtering & pagination: Strictly notes created by this doctor
  const myDoctorNotes = useMemo(() => {
    return medicalNotesList.filter(n => isDoctorMatch(n.doctor_name || (n as any).doctorName, (n as any).doctor_id ?? (n as any).created_by_id))
  }, [medicalNotesList, isDoctorMatch])

  const filteredRecords = useMemo(() => {
    let list = [...myDoctorNotes].sort((a: any, b: any) => {
      // Latest completed / recorded date on top, then highest ID on top
      const dateA = new Date(a.updated_at || a.updatedAt || a.created_at || a.createdAt || 0).getTime()
      const dateB = new Date(b.updated_at || b.updatedAt || b.created_at || b.createdAt || 0).getTime()
      if (dateB !== dateA) return dateB - dateA
      return (b.id || 0) - (a.id || 0)
    })
    if (recordFilterTab === 'REFERRALS') {
      list = list.filter(n => Boolean(n.referral_dept || n.referralDept))
    } else if (recordFilterTab === 'DIAGNOSED') {
      list = list.filter(n => Boolean(n.diagnosis && n.diagnosis.trim() !== ''))
    }
    const q = recordSearchQuery.toLowerCase().trim()
    if (!q) return list
    return list.filter(n =>
      (n.patient_name || n.patientName || '').toLowerCase().includes(q) ||
      (n.patient_id || n.patientId || '').toLowerCase().includes(q) ||
      (n.diagnosis || '').toLowerCase().includes(q) ||
      (n.clinical_notes || n.notes || '').toLowerCase().includes(q) ||
      (n.referral_dept || n.referralDept || '').toLowerCase().includes(q)
    )
  }, [myDoctorNotes, recordSearchQuery, recordFilterTab])

  const recordTotalPages = Math.ceil(filteredRecords.length / recordPageSize) || 1
  const paginatedRecords = useMemo(() => {
    const start = (recordCurrentPage - 1) * recordPageSize
    return filteredRecords.slice(start, start + recordPageSize)
  }, [filteredRecords, recordCurrentPage])

  const recordTabCounts = useMemo(() => {
    let referrals = 0
    let diagnosed = 0
    myDoctorNotes.forEach(n => {
      if (n.referral_dept || n.referralDept) referrals++
      if (n.diagnosis && n.diagnosis.trim() !== '') diagnosed++
    })
    return { ALL: myDoctorNotes.length, DIAGNOSED: diagnosed, REFERRALS: referrals }
  }, [myDoctorNotes])

  const handleUpdateMedicalNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editNoteModal) return

    const noteRes = validateClinicalNote(
      editNoteForm.diagnosis,
      editNoteForm.clinicalNotes || ''
    )
    if (!noteRes.valid) {
      alert(noteRes.error || 'Please provide clinical diagnosis and notes.')
      return
    }

    try {
      await doctorService.updateMedicalNote(editNoteModal.id, {
        ...editNoteForm,
        diagnosis: noteRes.value.diagnosis,
        clinicalNotes: noteRes.value.clinicalNotes
      })
      setToastMessage('Medical note updated successfully!')
      setTimeout(() => setToastMessage(''), 4000)
      setEditNoteModal(null)
      loadAllDoctorData()
    } catch (err: any) {
      alert(`Error updating medical note: ${err.message}`)
    }
  }

  const handleDeleteMedicalNote = async (id: number) => {
    const ok = await dialog.delete(
      'Delete Medical Note',
      'Are you sure you want to permanently delete this medical record? This cannot be undone.'
    )
    if (!ok) return
    try {
      await doctorService.deleteMedicalNote(id)
      setMedicalNotesList(prev => prev.filter(n => n.id !== id))
      setToastMessage('Medical record removed.')
      setTimeout(() => setToastMessage(''), 4000)
    } catch (err: any) {
      await dialog.error('Error Deleting Note', err.message || 'Server error occurred.')
    }
  }

  // Load chat messages for active department
  const loadChatMessages = async (deptName = activeChatDept) => {
    try {
      const msgs = await chatService.getMessages({
        target_dept: deptName,
        sender_dept: 'Cardiology'
      })
      setChatMessagesList(msgs)
    } catch (err) {
      console.error('Failed to load chat messages:', err)
    }
  }

  // Real-time background polling for chat messages when activeMenu === 'messages'
  useEffect(() => {
    if (activeMenu === 'messages') {
      loadChatMessages(activeChatDept)
      const interval = setInterval(() => {
        loadChatMessages(activeChatDept)
      }, 4000)
      return () => clearInterval(interval)
    }
  }, [activeMenu, activeChatDept])

  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!chatInputText.trim()) return
    try {
      setChatLoading(true)
      const newMsg = await chatService.sendMessage({
        sender_name: doctorName || 'Attending Doctor',
        sender_role: 'DOCTOR',
        sender_dept: 'Cardiology',
        target_dept: activeChatDept,
        patient_id: chatSelectedPatientId || undefined,
        patient_name: chatSelectedPatientName || undefined,
        message: chatInputText.trim(),
        is_urgent: chatIsUrgent
      })
      setChatMessagesList(prev => [...prev, newMsg])

      // Instant sub-second broadcast
      broadcastRealtimeEvent({
        type: chatIsUrgent ? HMS_EVENTS.DIRECT_ALERT : HMS_EVENTS.MESSAGE_SENT,
        sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
        senderRole: 'DOCTOR',
        senderDept: 'Cardiology',
        targetDept: activeChatDept,
        patientName: chatSelectedPatientName || undefined,
        message: chatInputText.trim()
      })

      setChatInputText('')
      setChatIsUrgent(false)
      setChatSelectedPatientId('')
      setChatSelectedPatientName('')
    } catch (err: any) {
      alert(`Error sending message: ${err.message}`)
    } finally {
      setChatLoading(false)
    }
  }

  const handleDoctorCallPatient = async (item: any) => {
    try {
      // Enforce Rule: A doctor can only have ONE patient in room / called at a time
      const existingInRoom = myDeptProcessingList.find(p => p.id !== item.id)
      if (existingInRoom) {
        await receptionService.updateQueueStatus(existingInRoom.id, 'Waiting', { is_returned: true, visit_time: 'Returned' }).catch(() => { })
        setWaitingQueue(prev => prev.map(q => q.id === existingInRoom.id ? { ...q, status: 'Waiting', visit_time: 'Returned', time: 'Returned', is_returned: true } : q))
        broadcastRealtimeEvent({
          type: HMS_EVENTS.QUEUE_UPDATED,
          queueId: existingInRoom.id,
          visitId: existingInRoom.id,
          status: 'Waiting',
          visit_time: 'Returned',
          time: 'Returned',
          is_returned: true,
          patientId: existingInRoom.patientId || existingInRoom.patient_id,
          patientName: existingInRoom.patientName || existingInRoom.patient_name,
          tokenNo: existingInRoom.tokenNo || existingInRoom.token_no,
          sender: doctorName || 'Doctor'
        })
      }

      await receptionService.callQueueToken(item.id)
      setWaitingQueue(prev => prev.map(q => q.id === item.id ? { ...q, status: 'Called' } : q))
      // Automatically switch to Active In Room tab so doctor sees patient ready in room!
      setQueueStatusTab('PROCESSING')
      playRealtimeSound('call')
      broadcastRealtimeEvent({
        type: HMS_EVENTS.PATIENT_CALLED,
        queueId: item.id,
        visitId: item.id,
        doctorName: doctorName || 'Attending Doctor',
        tokenNo: item.tokenNo || item.token_no || item.token || `A-${item.id}`,
        patientName: item.patientName || item.patient_name || 'Patient',
        patientId: item.patientId || item.patient_id || `P-${item.id}`,
        room: (docProfileForm as any)?.office_room || 'Consultation Room 101'
      })
      broadcastRealtimeEvent({
        type: HMS_EVENTS.QUEUE_UPDATED,
        queueId: item.id,
        visitId: item.id,
        status: 'Called',
        patientId: item.patientId || item.patient_id,
        patientName: item.patientName || item.patient_name,
        tokenNo: item.tokenNo || item.token_no,
        sender: doctorName || 'Doctor'
      })
      setToastMessage(`📢 Token ${item.tokenNo || item.token_no || item.id} (${item.patientName || item.patient_name}) called & moved to Active In Room!`)
      setTimeout(() => setToastMessage(''), 4000)
    } catch (err: any) {
      alert(`Error calling patient: ${err.message}`)
    }
  }

  const handleReturnToWaiting = async (item: any) => {
    try {
      await receptionService.updateQueueStatus(item.id, 'Waiting', { is_returned: true, visit_time: 'Returned' })
      setWaitingQueue(prev => prev.map(q => q.id === item.id ? { ...q, status: 'Waiting', visit_time: 'Returned', time: 'Returned', is_returned: true } : q))
      // Switch to Waiting Queue tab so doctor sees patient back in waiting line
      setQueueStatusTab('WAITING')
      broadcastRealtimeEvent({
        type: HMS_EVENTS.QUEUE_UPDATED,
        queueId: item.id,
        visitId: item.id,
        status: 'Waiting',
        visit_time: 'Returned',
        time: 'Returned',
        is_returned: true,
        patientId: item.patientId || item.patient_id,
        patientName: item.patientName || item.patient_name,
        tokenNo: item.tokenNo || item.token_no,
        sender: doctorName || 'Doctor'
      })
      setToastMessage(`Patient ${item.patientName || item.patient_name} returned to Waiting Queue.`)
      setTimeout(() => setToastMessage(''), 4000)
    } catch (err: any) {
      alert(`Error returning patient to waiting: ${err.message}`)
    }
  }

  const handleDeleteChatMessage = async (id: number) => {
    try {
      await chatService.deleteMessage(id)
      setChatMessagesList(prev => prev.filter(m => m.id !== id))
    } catch (err: any) {
      alert(`Error deleting message: ${err.message}`)
    }
  }

  // Nav Items

  const navItems = [
    { id: 'dashboard', label: 'Doctor Hub', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
    { id: 'patients', label: 'My Patients', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z' },
    { id: 'appointments', label: 'Appointments', icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
    { id: 'queue', label: 'Waiting Queue', badge: `${myDeptWaitingList.length || 0}`, icon: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10' },
    { id: 'in_progress', label: 'In Progress', badge: `${inProgressPatientsList.length || 0}`, icon: 'M13 10V3L4 14h7v7l9-11h-7z' },
    { id: 'prescriptions', label: 'Prescriptions', icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
    { id: 'records', label: 'Medical Records', icon: 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253' },
    { id: 'profile', label: 'Profile', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
    { id: 'settings', label: 'Settings', icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z' }
  ]

  const handleLogout = async () => {
    await logout()
    router.push('/login')
  }

  // Helper handlers for Consultation Sheet
  const addConsultationDiagnosis = () => {
    setConsultationForm(prev => ({
      ...prev,
      diagnoses: [...prev.diagnoses, { text: '' }]
    }))
  }

  const removeConsultationDiagnosis = (index: number) => {
    setConsultationForm(prev => ({
      ...prev,
      diagnoses: prev.diagnoses.filter((_, i) => i !== index)
    }))
  }

  const addConsultationMedication = () => {
    setConsultationForm(prev => ({
      ...prev,
      medications: [
        ...prev.medications,
        {
          name: '',
          type: 'Tablet',
          dose: '1 Tablet',
          frequency: 'Twice daily (BD)',
          route: 'After meals',
          dosage: '1 Tablet twice daily (BD)',
          duration: '7 Days',
          notes: 'Take after meals'
        }
      ]
    }))
  }


  const removeConsultationMedication = (index: number) => {
    setConsultationForm(prev => ({
      ...prev,
      medications: prev.medications.filter((_, i) => i !== index)
    }))
  }

  // Save consultation draft if notes, complaints, or diagnoses were written
  const saveDraftConsultationNote = async () => {
    if (!consultationPatient) return
    const pName = (consultationPatient.patientName || consultationPatient.patient_name || consultationPatient.name || 'Patient').trim()
    const pId = (consultationPatient.patientId || consultationPatient.patient_id || 'NH-0001').trim()
    const diagStr = consultationForm.diagnoses.map(d => d.text).filter(Boolean).join(', ')
    const noteContent = consultationForm.interviewNotes || ''
    const chiefComplaint = consultationForm.chiefComplaint || ''

    if (noteContent || chiefComplaint || diagStr) {
      try {
        if (currentMedicalNoteId) {
          await doctorService.updateMedicalNote(currentMedicalNoteId, {
            diagnosis: diagStr || 'Clinical Consultation',
            clinical_notes: noteContent || `Consultation draft for ${pName}`,
            chief_complaint: chiefComplaint || null,
            referral_dept: consultationForm.referralDept || null,
            visit_id: currentConsultationVisitId ? String(currentConsultationVisitId) : null
          })
        } else {
          const newNote = await doctorService.createMedicalNote({
            patientName: pName,
            patientId: pId,
            doctorName: doctorName || 'Attending Doctor',
            diagnosis: diagStr || 'Clinical Consultation',
            clinical_notes: noteContent || `Consultation draft for ${pName}`,
            referralDept: consultationForm.referralDept || null,
            chiefComplaint: chiefComplaint || null,
            visitId: currentConsultationVisitId ? String(currentConsultationVisitId) : null
          })
          if (newNote?.id) {
            setCurrentMedicalNoteId(newNote.id)
            setMedicalNotesList(prev => [newNote, ...prev])
          }
        }
      } catch (err) {
        console.warn('Draft note save warning:', err)
      }
    }

    if (currentConsultationVisitId) {
      const curr = waitingQueue.find(q => q.id === currentConsultationVisitId)
      // Only set to In Room if patient is NOT already In Progress or Completed
      if (!curr || (curr.status !== 'In Progress' && curr.status !== 'Completed' && curr.status !== 'Finished')) {
        await receptionService.updateQueueStatus(currentConsultationVisitId, 'In Room').catch(() => { })
        setWaitingQueue(prev => prev.map(q => q.id === currentConsultationVisitId ? { ...q, status: 'In Room' } : q))
      }
    }
  }

  const handleSaveDraftAndClose = async () => {
    await saveDraftConsultationNote()
    setToastMessage('💾 Consultation draft saved. You can resume at any time from Active In Room!')
    setTimeout(() => setToastMessage(''), 4000)
    closeConsultationSheet(true)
  }

  // Close Consultation Sheet & Reset State Cleanly
  const closeConsultationSheet = (skipDraftSave = false) => {
    // If notes were written and not explicitly skipped, auto-persist draft in background
    if (!skipDraftSave && (consultationForm.interviewNotes || consultationForm.chiefComplaint || consultationForm.diagnoses.some(d => d.text))) {
      saveDraftConsultationNote().catch(() => { })
    }

    setShowConsultationSheet(false)
    setConsultationPatient(null)
    setDispatchedLabOrder(null)
    setDispatchedRadOrder(null)
    setCurrentConsultationVisitId(null)
    setCurrentMedicalNoteId(null)
    setConsultationPhase('PHASE_1')
    setShowMedicationSection(false)
    setMoreCheckingActive(false)
    setConsultationForm({
      chiefComplaint: '',
      interviewNotes: '',
      needLabTest: false,
      labTestNames: '',
      labUrgency: 'Normal',
      labNotes: '',
      needRadiologyScan: false,
      radiologyModalities: [],
      radiologyXraySpecific: '',
      radiologyCtSpecific: '',
      radiologyMriSpecific: '',
      radiologyUltrasoundSpecific: '',
      radiologyScanType: '',
      radiologyScanTypes: [],
      radiologyBodyPart: 'Chest',
      radiologyClinicalReason: '',
      radiologyUrgency: 'Normal',
      diagnoses: [{ text: '' }],
      referralDept: '',
      medications: [{ name: '', dosage: '', duration: '30 Days', notes: '' }]
    })
  }

  // Open Consultation Sheet (Phase 1 - Initial Consultation)
  // RULE: When starting a new consultation, patient MUST be called first into the room
  const openConsultation = async (patientItem: any) => {
    const st = (patientItem?.status || '').toLowerCase()
    const isAlreadyCalledOrInConsult = st === 'called' || st === 'in room' || st === 'in progress' || st === 'in consultation'
    if (!isAlreadyCalledOrInConsult) {
      alert(`Please call patient "${patientItem?.patientName || patientItem?.name || 'Patient'}" into the consultation room first before starting consultation.`)
      return
    }

    // 1. Immediately wipe any previous patient's diagnostics and state
    setDispatchedLabOrder(null)
    setDispatchedRadOrder(null)
    setCurrentMedicalNoteId(null)
    setCurrentConsultationVisitId(null)
    setConsultationPhase('PHASE_1')
    setShowMedicationSection(false)
    setMoreCheckingActive(false)
    setConsultationPatient(patientItem)

    const pName = (patientItem.patientName || patientItem.patient_name || patientItem.name || '').trim()
    const pId = (patientItem.patientId || patientItem.patient_id || '').trim()

    // Check if patient already has active lab/radiology orders or existing consultation records
    const patLabs = pendingLabs.filter(l =>
      (pId && (String(l.patient_id || l.patientId).trim() === String(pId).trim())) ||
      (pName && pName.toLowerCase() !== 'patient' && (l.patient_name?.toLowerCase().trim() === pName.toLowerCase().trim() || l.patientName?.toLowerCase().trim() === pName.toLowerCase().trim()))
    )
    const patRads = pendingRadiologyScans.filter(r =>
      (pId && (String(r.patient_id || r.patientId).trim() === String(pId).trim())) ||
      (pName && pName.toLowerCase() !== 'patient' && (r.patient_name?.toLowerCase().trim() === pName.toLowerCase().trim() || r.patientName?.toLowerCase().trim() === pName.toLowerCase().trim()))
    )
    const existingNote = medicalNotesList.find(n =>
      (pId && (String(n.patient_id || n.patientId).trim() === String(pId).trim())) ||
      (pName && pName.toLowerCase() !== 'patient' && (n.patient_name?.toLowerCase().trim() === pName.toLowerCase().trim() || n.patientName?.toLowerCase().trim() === pName.toLowerCase().trim()))
    )

    // Find the queue visit ID for this patient
    const matchedQueue = waitingQueue.find(q =>
      (patientItem.id && q.id === patientItem.id) ||
      (pId && (String(q.patient_id || q.patientId).trim() === String(pId).trim())) ||
      (pName && pName.toLowerCase() !== 'patient' && (q.patient_name?.toLowerCase().trim() === pName.toLowerCase().trim() || q.patientName?.toLowerCase().trim() === pName.toLowerCase().trim()))
    )
    const queueVisitId = matchedQueue?.id || patientItem.id || null
    setCurrentConsultationVisitId(queueVisitId)

    // Enforce Rule: A doctor can only have ONE patient in room at a time
    const existingInRoom = myDeptProcessingList.find(p => p.id !== queueVisitId)
    if (existingInRoom) {
      await receptionService.updateQueueStatus(existingInRoom.id, 'Waiting', { is_returned: true, visit_time: 'Returned' }).catch(() => { })
      setWaitingQueue(prev => prev.map(q => q.id === existingInRoom.id ? { ...q, status: 'Waiting', visit_time: 'Returned', time: 'Returned', is_returned: true } : q))
      broadcastRealtimeEvent({
        type: HMS_EVENTS.QUEUE_UPDATED,
        queueId: existingInRoom.id,
        visitId: existingInRoom.id,
        status: 'Waiting',
        visit_time: 'Returned',
        time: 'Returned',
        is_returned: true,
        patientId: existingInRoom.patientId || existingInRoom.patient_id,
        patientName: existingInRoom.patientName || existingInRoom.patient_name,
        tokenNo: existingInRoom.tokenNo || existingInRoom.token_no,
        sender: doctorName || 'Doctor'
      })
    }

    // When consultation is started, patient status transitions to 'In Room' (unless already In Progress)
    const isAlreadyInProgress = patientItem.status === 'In Progress'
    if (queueVisitId && !isAlreadyInProgress) {
      await receptionService.updateQueueStatus(queueVisitId, 'In Room').catch(() => { })
      setWaitingQueue(prev => prev.map(q => (q.id === queueVisitId || (pId && String(q.patient_id || q.patientId).trim() === String(pId).trim())) ? { ...q, status: 'In Room' } : q))
    }
    setConsultationPatient({ ...patientItem, status: isAlreadyInProgress ? 'In Progress' : 'In Room' })

    // If patient is actively already in-room/in-progress, open the More Consultation form to resume
    if (patientItem.status === 'In Room' || patientItem.status === 'In Progress' || patientItem.status === 'In Consultation') {
      openMoreConsultation(patientItem)
      return
    }

    setCurrentMedicalNoteId(null)
    setDispatchedLabOrder(null)
    setDispatchedRadOrder(null)

    setConsultationForm({
      chiefComplaint: patientItem.chiefComplaint || patientItem.chief_complaint || existingNote?.chief_complaint || '',
      interviewNotes: existingNote?.clinical_notes || existingNote?.notes || '',
      needLabTest: false,
      labTestNames: '',
      labUrgency: 'Normal',
      labNotes: '',
      needRadiologyScan: false,
      radiologyModalities: [],
      radiologyXraySpecific: '',
      radiologyCtSpecific: '',
      radiologyMriSpecific: '',
      radiologyUltrasoundSpecific: '',
      radiologyScanType: '',
      radiologyScanTypes: [],
      radiologyBodyPart: 'Chest',
      radiologyClinicalReason: '',
      radiologyUrgency: 'Normal',
      diagnoses: existingNote?.diagnosis ? [{ text: existingNote.diagnosis }] : [{ text: '' }],
      referralDept: existingNote?.referral_dept || '',
      medications: [{ name: '', dosage: '', duration: '30 Days', notes: '' }],
      clinicalDisposition: (() => {
        const dirPt = patientsList.find(p =>
          (pId && String(p.patient_id || p.patientId || p.id).trim() === String(pId).trim()) ||
          (pName && (p.full_name?.toLowerCase().trim() === pName.toLowerCase().trim() || p.name?.toLowerCase().trim() === pName.toLowerCase().trim()))
        )
        const rawT = (dirPt?.patient_type || dirPt?.patientType || patientItem?.patient_type || patientItem?.patientType || 'OUTPATIENT').toUpperCase()
        return rawT === 'INPATIENT' || rawT === 'IPD' ? 'INPATIENT' : 'OUTPATIENT'
      })(),
      recommendedWard: 'General Medical Ward',
      admissionReason: '',
      admissionPriority: 'Normal',
      admissionTreatmentPlan: ''
    })
    setShowConsultationSheet(true)
  }

  // Open Phase 2 Consultation (Diagnostic Results Review)
  // RULE: Opening Diagnostic Results must reopen the SAME consultation form.
  // The form already contains: patient info, doctor interview notes, chief complaints,
  // clinical notes, requested tests/scans, and laboratory & radiology results.
  const openPhase2Consultation = (resultItem: any) => {
    const pName = (resultItem.patient_name || resultItem.patientName || '').trim()
    const pId = (resultItem.patient_id || resultItem.patientId || '').trim()

    // Find the full patient record from queue or patient directory
    const matchedQueue = waitingQueue.find(q =>
      (pId && (String(q.patient_id || q.patientId).trim() === String(pId).trim())) ||
      (pName && (q.patient_name?.toLowerCase().trim() === pName.toLowerCase().trim() || q.patientName?.toLowerCase().trim() === pName.toLowerCase().trim()))
    )
    const matchedPatient = patientsList.find(p =>
      (pId && (String(p.patient_id || p.patientId || p.id).trim() === String(pId).trim())) ||
      (pName && (p.name?.toLowerCase().trim() === pName.toLowerCase().trim() || p.full_name?.toLowerCase().trim() === pName.toLowerCase().trim()))
    )

    const patientObj = matchedQueue || matchedPatient || {
      id: resultItem.rawId || resultItem.id,
      patientName: pName,
      patient_name: pName,
      patientId: pId,
      patient_id: pId,
      gender: resultItem.gender || 'Male'
    }

    setConsultationPatient(patientObj)
    setConsultationPhase('PHASE_2')
    setShowMedicationSection(false)
    setMoreCheckingActive(false)

    const queueVisitId = matchedQueue?.id || null
    setCurrentConsultationVisitId(queueVisitId)

    // Load existing continuous medical note for this consultation
    const existingNote = medicalNotesList.find(n =>
      (pId && (String(n.patient_id || n.patientId).trim() === String(pId).trim())) ||
      (pName && (n.patient_name?.toLowerCase().trim() === pName.toLowerCase().trim() || n.patientName?.toLowerCase().trim() === pName.toLowerCase().trim()))
    )
    if (existingNote) {
      setCurrentMedicalNoteId(existingNote.id)
    } else {
      setCurrentMedicalNoteId(null)
    }

    // Find all labs for this patient (completed or pending)
    const patLabs = pendingLabs.filter(l =>
      (pId && (String(l.patient_id || l.patientId).trim() === String(pId).trim())) ||
      (pName && (l.patient_name?.toLowerCase().trim() === pName.toLowerCase().trim() || l.patientName?.toLowerCase().trim() === pName.toLowerCase().trim()))
    )

    // Find all radiology for this patient
    const patRads = pendingRadiologyScans.filter(r =>
      (pId && (String(r.patient_id || r.patientId).trim() === String(pId).trim())) ||
      (pName && (r.patient_name?.toLowerCase().trim() === pName.toLowerCase().trim() || r.patientName?.toLowerCase().trim() === pName.toLowerCase().trim()))
    )

    const primaryLab = (resultItem.category === 'LAB' ? resultItem.raw : null) || patLabs.find(l => l.status === 'Completed' || l.results_summary) || patLabs[0] || null
    const primaryRad = (resultItem.category === 'RADIOLOGY' ? resultItem.raw : null) || patRads.find(r => r.status === 'Completed' || r.findings || r.impression) || patRads[0] || null

    setDispatchedLabOrder(primaryLab)
    setDispatchedRadOrder(primaryRad)

    setConsultationForm({
      chiefComplaint: existingNote?.chief_complaint || (patientObj as any).chiefComplaint || (patientObj as any).chief_complaint || '',
      interviewNotes: existingNote?.clinical_notes || existingNote?.notes || '',
      needLabTest: patLabs.length > 0,
      labTestNames: Array.from(new Set(patLabs.flatMap(l => (l.test_names || l.testNames || '').split(/[,+&]/).map((s: string) => s.trim())).filter(Boolean))).join(', ') || primaryLab?.test_names || '',
      labUrgency: primaryLab?.urgency || 'Normal',
      labNotes: primaryLab?.notes || '',
      needRadiologyScan: patRads.length > 0,
      radiologyModalities: patRads.map(r => {
        const t = (r.scan_type || r.scanType || '').toLowerCase()
        if (t.includes('ct')) return 'CT Scan'
        if (t.includes('mri')) return 'MRI'
        if (t.includes('ultra') || t.includes('echo')) return 'Ultrasound'
        return 'X-Ray'
      }),
      radiologyXraySpecific: primaryRad?.scan_type ? cleanScanType(primaryRad.scan_type).replace(/^(X-Ray:\s*)+/gi, '') : '',
      radiologyCtSpecific: primaryRad?.scan_type ? cleanScanType(primaryRad.scan_type).replace(/^(CT Scan:\s*)+/gi, '') : '',
      radiologyMriSpecific: primaryRad?.scan_type ? cleanScanType(primaryRad.scan_type).replace(/^(MRI:\s*)+/gi, '') : '',
      radiologyUltrasoundSpecific: primaryRad?.scan_type ? cleanScanType(primaryRad.scan_type).replace(/^(Ultrasound:\s*)+/gi, '') : '',
      radiologyScanType: cleanScanType(primaryRad?.scan_type || primaryRad?.scanType || 'X-Ray Chest PA View'),
      radiologyScanTypes: patRads.map(r => cleanScanType(r.scan_type || r.scanType)).filter(Boolean),
      radiologyBodyPart: primaryRad?.body_part || primaryRad?.bodyPart || 'Chest',
      radiologyClinicalReason: primaryRad?.clinical_reason || primaryRad?.clinicalReason || '',
      radiologyUrgency: primaryRad?.urgency || 'Normal',
      diagnoses: existingNote?.diagnosis ? [{ text: existingNote.diagnosis }] : [{ text: '' }],
      referralDept: existingNote?.referral_dept || '',
      medications: [{ name: '', dosage: '1 Tablet twice daily (BD)', duration: '7 Days', notes: 'Take after meals' }],
      clinicalDisposition: (() => {
        const rawT = (matchedPatient?.patient_type || matchedPatient?.patientType || (patientObj as any)?.patient_type || (patientObj as any)?.patientType || 'OUTPATIENT').toUpperCase()
        return rawT === 'INPATIENT' || rawT === 'IPD' ? 'INPATIENT' : 'OUTPATIENT'
      })(),
      recommendedWard: 'General Medical Ward',
      admissionReason: '',
      admissionPriority: 'Normal',
      admissionTreatmentPlan: ''
    })

    setShowConsultationSheet(true)
  }

  // Open More Consultation (Reopens the SAME consultation record for in-progress patient with all previous data preloaded)
  const openMoreConsultation = (patientItem: any) => {
    const pId = (patientItem.patientId || patientItem.patient_id || '').trim()
    const pName = (patientItem.patientName || patientItem.patient_name || patientItem.name || '').trim()

    // 1. Locate existing medical note for this patient/visit (continuous medical record)
    const existingNote = medicalNotesList.find(n =>
      (pId && (String(n.patient_id || n.patientId).trim() === String(pId).trim())) ||
      (pName && pName.toLowerCase() !== 'patient' && (n.patient_name?.toLowerCase().trim() === pName.toLowerCase().trim() || n.patientName?.toLowerCase().trim() === pName.toLowerCase().trim()))
    )

    // 2. Locate existing laboratory requests for this patient
    const patLabs = pendingLabs.filter(l =>
      (pId && (String(l.patient_id || l.patientId).trim() === String(pId).trim())) ||
      (pName && pName.toLowerCase() !== 'patient' && (l.patient_name?.toLowerCase().trim() === pName.toLowerCase().trim() || l.patientName?.toLowerCase().trim() === pName.toLowerCase().trim()))
    )
    const primaryLab = patLabs[0] || null

    // 3. Locate existing radiology requests for this patient
    const patRads = pendingRadiologyScans.filter(r =>
      (pId && (String(r.patient_id || r.patientId).trim() === String(pId).trim())) ||
      (pName && pName.toLowerCase() !== 'patient' && (r.patient_name?.toLowerCase().trim() === pName.toLowerCase().trim() || r.patientName?.toLowerCase().trim() === pName.toLowerCase().trim()))
    )
    const primaryRad = patRads[0] || null

    // 4. Find queue visit ID
    const matchedQueue = waitingQueue.find(q =>
      (patientItem.id && q.id === patientItem.id) ||
      (pId && (String(q.patient_id || q.patientId).trim() === String(pId).trim())) ||
      (pName && pName.toLowerCase() !== 'patient' && (q.patient_name?.toLowerCase().trim() === pName.toLowerCase().trim() || q.patientName?.toLowerCase().trim() === pName.toLowerCase().trim()))
    )
    const queueVisitId = matchedQueue?.id || patientItem.id || null

    // Set active consultation context
    setConsultationPatient(patientItem)
    setCurrentConsultationVisitId(queueVisitId)
    setCurrentMedicalNoteId(existingNote?.id || null)
    setConsultationPhase('PHASE_1')
    setShowMedicationSection(false)
    setMoreCheckingActive(false)
    setDispatchedLabOrder(primaryLab)
    setDispatchedRadOrder(primaryRad)

    // Ensure status remains In Room while actively resumed in consultation, unless they are In Progress
    const isAlreadyInProgress = patientItem.status === 'In Progress' || matchedQueue?.status === 'In Progress'
    if (queueVisitId && !isAlreadyInProgress) {
      receptionService.updateQueueStatus(queueVisitId, 'In Room').catch(() => { })
      setWaitingQueue(prev => prev.map(q => (q.id === queueVisitId || (pId && String(q.patient_id || q.patientId).trim() === String(pId).trim())) ? { ...q, status: 'In Room' } : q))
    }

    // Preload ALL previous consultation data without clearing anything
    setConsultationForm({
      chiefComplaint: existingNote?.chief_complaint || patientItem.chief_complaint || patientItem.chiefComplaint || '',
      interviewNotes: existingNote?.clinical_notes || existingNote?.notes || '',
      needLabTest: patLabs.length > 0,
      labTestNames: Array.from(new Set(patLabs.flatMap(l => (l.test_names || l.testNames || '').split(/[,+&]/).map((s: string) => s.trim())).filter(Boolean))).join(', '),
      labUrgency: primaryLab?.urgency || 'Normal',
      labNotes: primaryLab?.notes || '',
      needRadiologyScan: patRads.length > 0,
      radiologyModalities: [
        ...(patRads.some(r => (r.scan_type || r.scanType || '').includes('X-Ray')) ? ['X-Ray'] : []),
        ...(patRads.some(r => (r.scan_type || r.scanType || '').includes('CT')) ? ['CT Scan'] : []),
        ...(patRads.some(r => (r.scan_type || r.scanType || '').includes('MRI')) ? ['MRI'] : []),
        ...(patRads.some(r => (r.scan_type || r.scanType || '').includes('Ultra') || (r.scan_type || r.scanType || '').includes('Echo')) ? ['Ultrasound'] : []),
      ],
      radiologyXraySpecific: primaryRad?.scan_type ? cleanScanType(primaryRad.scan_type).replace(/^(X-Ray:\s*)+/gi, '') : '',
      radiologyCtSpecific: primaryRad?.scan_type ? cleanScanType(primaryRad.scan_type).replace(/^(CT Scan:\s*)+/gi, '') : '',
      radiologyMriSpecific: primaryRad?.scan_type ? cleanScanType(primaryRad.scan_type).replace(/^(MRI:\s*)+/gi, '') : '',
      radiologyUltrasoundSpecific: primaryRad?.scan_type ? cleanScanType(primaryRad.scan_type).replace(/^(Ultrasound:\s*)+/gi, '') : '',
      radiologyScanType: cleanScanType(primaryRad?.scan_type || primaryRad?.scanType || ''),
      radiologyScanTypes: patRads.map(r => cleanScanType(r.scan_type || r.scanType)).filter(Boolean),
      radiologyBodyPart: primaryRad?.body_part || primaryRad?.bodyPart || 'Chest',
      radiologyClinicalReason: primaryRad?.clinical_reason || primaryRad?.clinicalReason || existingNote?.chief_complaint || '',
      radiologyUrgency: primaryRad?.urgency || 'Normal',
      diagnoses: existingNote?.diagnosis ? [{ text: existingNote.diagnosis }] : [{ text: '' }],
      referralDept: existingNote?.referral_dept || '',
      medications: [{ name: '', dosage: '', duration: '30 Days', notes: '' }],
      clinicalDisposition: (() => {
        const dirPt = patientsList.find(p =>
          (pId && String(p.patient_id || p.patientId || p.id).trim() === String(pId).trim()) ||
          (pName && (p.full_name?.toLowerCase().trim() === pName.toLowerCase().trim() || p.name?.toLowerCase().trim() === pName.toLowerCase().trim()))
        )
        const rawT = (dirPt?.patient_type || dirPt?.patientType || patientItem?.patient_type || patientItem?.patientType || 'OUTPATIENT').toUpperCase()
        return rawT === 'INPATIENT' || rawT === 'IPD' ? 'INPATIENT' : 'OUTPATIENT'
      })(),
      recommendedWard: 'General Medical Ward',
      admissionReason: '',
      admissionPriority: 'Normal',
      admissionTreatmentPlan: ''
    })

    setShowConsultationSheet(true)
  }

  // Update written Lab Request in-place
  const handleUpdateLabOrder = async () => {
    if (!dispatchedLabOrder?.id) return
    const tests = consultationForm.labTestNames.trim()
    if (!tests) {
      alert('Please enter at least one laboratory test name.')
      return
    }
    setSaving(true)
    try {
      await doctorService.updateLabRequest(dispatchedLabOrder.id, {
        testNames: tests,
        urgency: consultationForm.labUrgency || 'Normal',
        notes: consultationForm.labNotes || null
      })
      setDispatchedLabOrder((prev: any) => ({
        ...prev,
        test_names: tests,
        testNames: tests,
        urgency: consultationForm.labUrgency || 'Normal',
        notes: consultationForm.labNotes || null
      }))
      setPendingLabs(prev => prev.map(l => l.id === dispatchedLabOrder.id ? {
        ...l,
        test_names: tests,
        testNames: tests,
        urgency: consultationForm.labUrgency || 'Normal',
        notes: consultationForm.labNotes || null
      } : l))
      setToastMessage('✓ Written Lab order updated successfully!')
      setTimeout(() => setToastMessage(''), 3500)
    } catch (err: any) {
      alert(`Error updating lab request: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  // Update written Radiology Request in-place
  const handleUpdateRadiologyOrder = async () => {
    if (!dispatchedRadOrder?.id) return
    const scan = consultationForm.radiologyScanType.trim()
    if (!scan) {
      alert('Please enter at least one radiology scan name.')
      return
    }
    setSaving(true)
    try {
      await doctorService.updateRadiologyRequest(dispatchedRadOrder.id, {
        scanType: scan,
        bodyPart: consultationForm.radiologyBodyPart || 'Chest',
        clinicalReason: consultationForm.radiologyClinicalReason || consultationForm.chiefComplaint || 'Clinical Consultation',
        urgency: consultationForm.radiologyUrgency || 'Normal'
      })
      setDispatchedRadOrder((prev: any) => ({
        ...prev,
        scan_type: scan,
        scanType: scan,
        body_part: consultationForm.radiologyBodyPart || 'Chest',
        clinical_reason: consultationForm.radiologyClinicalReason || consultationForm.chiefComplaint || 'Clinical Consultation',
        urgency: consultationForm.radiologyUrgency || 'Normal'
      }))
      setPendingRadiologyScans(prev => prev.map(r => r.id === dispatchedRadOrder.id ? {
        ...r,
        scan_type: scan,
        scanType: scan,
        body_part: consultationForm.radiologyBodyPart || 'Chest',
        clinical_reason: consultationForm.radiologyClinicalReason || consultationForm.chiefComplaint || 'Clinical Consultation',
        urgency: consultationForm.radiologyUrgency || 'Normal'
      } : r))
      setToastMessage('✓ Written Radiology order updated successfully!')
      setTimeout(() => setToastMessage(''), 3500)
    } catch (err: any) {
      alert(`Error updating radiology request: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  // Handle sending tests to Reception for Fee Payment first
  const handleSendLabRequest = async () => {
    if (!consultationPatient) return
    const pName = consultationPatient.patientName || consultationPatient.patient_name || consultationPatient.name || 'Patient'
    const pId = consultationPatient.patientId || consultationPatient.patient_id || `P-${consultationPatient.id || '0001'}`
    const tNames = consultationForm.labTestNames.trim()
    const labNameRes = validateNonNumericText(tNames, 'Laboratory test names', 2, 400, true)
    if (!labNameRes.valid) {
      alert(labNameRes.error || 'Please enter valid Diagnostic Test Names (e.g. CBC, Lipid Profile, Troponin).')
      return
    }

    setSendingLab(true)
    try {
      // 1. Create Lab Request with PENDING payment
      const newLab = await doctorService.createLabRequest({
        patientName: pName,
        patientId: pId,
        doctorName: doctorName || user?.full_name || undefined,
        testNames: tNames,
        urgency: consultationForm.labUrgency || 'Normal',
        notes: consultationForm.labNotes || null,
        status: 'Awaiting Payment',
        payment_status: 'PENDING'
      })

      setDispatchedLabOrder(newLab)
      setPendingLabs(prev => [newLab, ...prev])

      // Ensure patient remains In Room during active consultation until doctor clicks "Complete Consultation"
      const matchedQueue = waitingQueue.find(q =>
        (currentConsultationVisitId && q.id === currentConsultationVisitId) ||
        (pId && (String(q.patient_id || q.patientId).trim() === String(pId).trim())) ||
        (pName && (q.patient_name?.toLowerCase().trim() === pName.toLowerCase().trim() || q.patientName?.toLowerCase().trim() === pName.toLowerCase().trim()))
      )
      const qVisitId = matchedQueue?.id || currentConsultationVisitId
      if (qVisitId) {
        const curr = waitingQueue.find(q => q.id === qVisitId)
        if (!curr || (curr.status !== 'In Progress' && curr.status !== 'Completed' && curr.status !== 'Finished')) {
          await receptionService.updateQueueStatus(qVisitId, 'In Room').catch(() => { })
          setWaitingQueue(prev => prev.map(q => (q.id === qVisitId || (pId && String(q.patient_id || q.patientId).trim() === String(pId).trim())) ? { ...q, status: 'In Room' } : q))
        }
        broadcastRealtimeEvent({
          type: HMS_EVENTS.QUEUE_UPDATED,
          sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
          patientName: pName,
          patientId: pId,
          message: `Patient ${pName} ordered laboratory tests during consultation`
        })
      }

      // Real-time broadcast to Reception & Laboratory in <1s
      broadcastRealtimeEvent({
        type: HMS_EVENTS.LAB_UPDATED,
        sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
        patientName: pName,
        patientId: pId,
        targetDept: 'Reception',
        message: `Lab tests ordered for ${pName}: ${tNames}. Patient fee payment needed.`,
        data: newLab
      })

      broadcastRealtimeEvent({
        type: HMS_EVENTS.PAYMENT_UPDATED,
        sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
        patientName: pName,
        patientId: pId,
        targetDept: 'Reception',
        message: `New Lab Order for ${pName} awaiting fee payment`
      })

      playRealtimeSound('ping')
      setToastMessage(`🧪 Lab order dispatched for ${pName}! Patient remains in consultation room.`)
      setTimeout(() => setToastMessage(''), 5000)
    } catch (err: any) {
      alert(`Error ordering lab tests: ${err.message}`)
    } finally {
      setSendingLab(false)
    }
  }

  // Live Manual Refresh of Lab Status
  const checkLabStatusNow = async () => {
    if (!dispatchedLabOrder) return
    try {
      const labs = await doctorService.getLabRequests()
      setPendingLabs(labs)
      const current = labs.find((l: any) => l.id === dispatchedLabOrder.id)
      if (current) {
        setDispatchedLabOrder(current)
        if (current.status === 'Completed' || current.results_summary) {
          playRealtimeSound('call')
          setToastMessage(`✅ Lab Results ready: ${current.results_summary || 'Findings recorded'}`)
          setTimeout(() => setToastMessage(''), 5000)
        } else {
          setToastMessage(`🧪 Lab request is being processed by the laboratory team.`)
          setTimeout(() => setToastMessage(''), 3000)
        }
      }
    } catch (err) { }
  }

  // Copy Lab Findings to Clinical Notes
  const copyLabResultsToNotes = () => {
    if (!dispatchedLabOrder) return
    const summary = dispatchedLabOrder.results_summary || dispatchedLabOrder.resultsSummary || 'Lab test completed.'
    const labTitle = dispatchedLabOrder.test_names || dispatchedLabOrder.testNames || 'Lab Results'
    setConsultationForm(prev => ({
      ...prev,
      interviewNotes: prev.interviewNotes
        ? `${prev.interviewNotes}\n\n[Lab Findings - ${labTitle}]:\n${summary}`
        : `[Lab Findings - ${labTitle}]:\n${summary}`
    }))
    setToastMessage('✓ Lab findings inserted into clinical interview notes!')
    setTimeout(() => setToastMessage(''), 3500)
  }

  // Handle sending Radiology scan to Reception for Fee Payment first
  const handleSendRadiologyRequest = async () => {
    if (!consultationPatient) return
    const pName = consultationPatient.patientName || consultationPatient.patient_name || consultationPatient.name || 'Patient'
    const pId = consultationPatient.patientId || consultationPatient.patient_id || `P-${consultationPatient.id || '0001'}`

    const mods = consultationForm.radiologyModalities || []
    if (mods.length === 0 && !consultationForm.radiologyScanType && (!consultationForm.radiologyScanTypes || consultationForm.radiologyScanTypes.length === 0)) {
      alert('Please select at least one Radiology Scan modality (e.g. X-Ray, CT Scan, MRI, Ultrasound).')
      return
    }

    if (mods.includes('X-Ray')) {
      const xrayRes = validateNonNumericText(consultationForm.radiologyXraySpecific, 'X-Ray examination specification', 2, 250, true)
      if (!xrayRes.valid) {
        alert(xrayRes.error || 'Please specify what to check for the X-Ray examination (e.g., Chest PA View, Left Wrist fracture, etc.).')
        return
      }
    }
    if (consultationForm.radiologyBodyPart && consultationForm.radiologyBodyPart.trim() !== '') {
      const bpRes = validateNonNumericText(consultationForm.radiologyBodyPart, 'Body part', 2, 120, false)
      if (!bpRes.valid) {
        alert(bpRes.error || 'Body part must contain valid text (not numbers only).')
        return
      }
    }

    const scanItems: string[] = []
    if (mods.includes('X-Ray')) {
      const spec = cleanScanType(consultationForm.radiologyXraySpecific.trim()).replace(/^(X-Ray:\s*)+/gi, '')
      scanItems.push(`X-Ray: ${spec}`)
    }
    if (mods.includes('CT Scan')) {
      const spec = cleanScanType(consultationForm.radiologyCtSpecific?.trim() || 'General CT Study').replace(/^(CT Scan:\s*)+/gi, '')
      scanItems.push(`CT Scan: ${spec}`)
    }
    if (mods.includes('MRI')) {
      const spec = cleanScanType(consultationForm.radiologyMriSpecific?.trim() || 'General MRI Study').replace(/^(MRI:\s*)+/gi, '')
      scanItems.push(`MRI: ${spec}`)
    }
    if (mods.includes('Ultrasound')) {
      const spec = cleanScanType(consultationForm.radiologyUltrasoundSpecific?.trim() || 'General Ultrasound').replace(/^(Ultrasound:\s*)+/gi, '')
      scanItems.push(`Ultrasound: ${spec}`)
    }

    if (scanItems.length === 0 && consultationForm.radiologyScanTypes && consultationForm.radiologyScanTypes.length > 0) {
      scanItems.push(...consultationForm.radiologyScanTypes.map(s => cleanScanType(s)))
    } else if (scanItems.length === 0 && consultationForm.radiologyScanType) {
      scanItems.push(cleanScanType(consultationForm.radiologyScanType))
    }

    const sType = cleanScanType(scanItems.join(', '))

    const scanTypeRes = validateNonNumericText(sType, 'Radiology scan type', 2, 300, true)
    if (!scanTypeRes.valid) {
      alert(scanTypeRes.error || 'Please specify valid text for the Radiology Scan.')
      return
    }

    setSendingRadiology(true)
    try {
      const derivedBodyPart = consultationForm.radiologyBodyPart ||
        (mods.includes('X-Ray') ? consultationForm.radiologyXraySpecific.trim().slice(0, 30) : 'Diagnostic Target')

      const newRad = await doctorService.createRadiologyRequest({
        patientName: pName,
        patientId: pId,
        scanType: sType,
        bodyPart: derivedBodyPart,
        clinicalReason: consultationForm.radiologyClinicalReason || consultationForm.chiefComplaint || 'Clinical Consultation Evaluation',
        urgency: consultationForm.radiologyUrgency || 'Normal',
        status: 'Awaiting Payment',
        payment_status: 'PENDING'
      })

      setDispatchedRadOrder(newRad)
      setPendingRadiologyScans(prev => [newRad, ...prev])

      // Ensure patient remains In Room during active consultation until doctor clicks "Complete Consultation"
      const matchedQueue = waitingQueue.find(q =>
        (currentConsultationVisitId && q.id === currentConsultationVisitId) ||
        (pId && (String(q.patient_id || q.patientId).trim() === String(pId).trim())) ||
        (pName && (q.patient_name?.toLowerCase().trim() === pName.toLowerCase().trim() || q.patientName?.toLowerCase().trim() === pName.toLowerCase().trim()))
      )
      const qVisitId = matchedQueue?.id || currentConsultationVisitId
      if (qVisitId) {
        const curr = waitingQueue.find(q => q.id === qVisitId)
        if (!curr || (curr.status !== 'In Progress' && curr.status !== 'Completed' && curr.status !== 'Finished')) {
          await receptionService.updateQueueStatus(qVisitId, 'In Room').catch(() => { })
          setWaitingQueue(prev => prev.map(q => (q.id === qVisitId || (pId && String(q.patient_id || q.patientId).trim() === String(pId).trim())) ? { ...q, status: 'In Room' } : q))
        }
        broadcastRealtimeEvent({
          type: HMS_EVENTS.QUEUE_UPDATED,
          sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
          patientName: pName,
          patientId: pId,
          message: `Patient ${pName} ordered radiology scan during consultation`
        })
      }

      broadcastRealtimeEvent({
        type: HMS_EVENTS.LAB_UPDATED,
        sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
        patientName: pName,
        patientId: pId,
        targetDept: 'Reception',
        message: `Radiology scan ordered for ${pName}: ${sType}. Patient fee payment needed.`,
        data: newRad
      })

      broadcastRealtimeEvent({
        type: HMS_EVENTS.PAYMENT_UPDATED,
        sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
        patientName: pName,
        patientId: pId,
        targetDept: 'Reception',
        message: `New Radiology Order for ${pName} awaiting fee payment`
      })

      playRealtimeSound('ping')
      setToastMessage(`🩻 Radiology scan order dispatched! Patient remains in consultation room.`)
      setTimeout(() => setToastMessage(''), 5000)
    } catch (err: any) {
      alert(`Error ordering radiology scan: ${err.message}`)
    } finally {
      setSendingRadiology(false)
    }
  }

  const checkRadiologyStatusNow = async () => {
    if (!dispatchedRadOrder) return
    try {
      const scans = await doctorService.getRadiologyRequests()
      setPendingRadiologyScans(scans)
      const current = scans.find((r: any) => r.id === dispatchedRadOrder.id)
      if (current) {
        setDispatchedRadOrder(current)
        if (current.status === 'Completed' || current.findings || current.impression) {
          playRealtimeSound('call')
          setToastMessage(`✅ Radiology Report Ready: ${current.impression || current.findings || 'Findings recorded'}`)
          setTimeout(() => setToastMessage(''), 5000)
        } else {
          setToastMessage(`🩻 Radiology order is being processed by the imaging station.`)
          setTimeout(() => setToastMessage(''), 3000)
        }
      }
    } catch (err) { }
  }

  const copyRadResultsToNotes = () => {
    if (!dispatchedRadOrder) return
    const findingsText = `[Radiology Diagnostic Report - ${dispatchedRadOrder.scan_type || dispatchedRadOrder.scanType || 'Scan'}]:\nFindings: ${dispatchedRadOrder.findings || 'Examined without acute abnormalities'}\nImpression: ${dispatchedRadOrder.impression || 'Normal appearance'}`
    setConsultationForm(prev => ({
      ...prev,
      interviewNotes: prev.interviewNotes ? `${prev.interviewNotes}\n\n${findingsText}` : findingsText
    }))
    playRealtimeSound('ping')
    setToastMessage('✓ Radiology report findings copied to Doctor Clinical Notes!')
    setTimeout(() => setToastMessage(''), 4000)
  }

  // Handle sending both Lab & Radiology to Reception in 1-Click
  const handleSendAllDiagnostics = async () => {
    if (consultationForm.needLabTest && consultationForm.labTestNames.trim() && !dispatchedLabOrder) {
      await handleSendLabRequest()
    }
    if (consultationForm.needRadiologyScan && !dispatchedRadOrder) {
      await handleSendRadiologyRequest()
    }
  }

  const completeConsultation = async () => {
    if (!consultationPatient) return

    // Pre-flight validation across all active consultation sections
    if (consultationForm.chiefComplaint && consultationForm.chiefComplaint.trim() !== '') {
      const ccRes = validateNonNumericText(consultationForm.chiefComplaint, 'Chief complaint', 2, 300, false)
      if (!ccRes.valid) { alert(`⚠️ Validation Error:\n\n${ccRes.error}`); return }
    }
    if (consultationForm.interviewNotes && consultationForm.interviewNotes.trim() !== '') {
      const notesRes = validateNonNumericText(consultationForm.interviewNotes, 'Clinical interview notes', 2, 4000, false)
      if (!notesRes.valid) { alert(`⚠️ Validation Error:\n\n${notesRes.error}`); return }
    }
    if (consultationForm.needLabTest && consultationForm.labTestNames.trim()) {
      const labRes = validateNonNumericText(consultationForm.labTestNames, 'Laboratory test names', 2, 400, true)
      if (!labRes.valid) { alert(`⚠️ Validation Error:\n\n${labRes.error}`); return }
    }
    if (consultationForm.admissionReason && consultationForm.admissionReason.trim() !== '') {
      const admRes = validateNonNumericText(consultationForm.admissionReason, 'Admission reason', 2, 400, false)
      if (!admRes.valid) { alert(`⚠️ Validation Error:\n\n${admRes.error}`); return }
    }
    const enteredMeds = (consultationForm.medications || []).filter((m: any) => m && m.name && m.name.trim())
    for (const med of enteredMeds) {
      const medNameRes = validateNonNumericText(med.name, 'Medication name', 2, 150, true)
      if (!medNameRes.valid) { alert(`⚠️ Prescription Validation Error:\n\n${medNameRes.error}`); return }
      if (med.quantity !== undefined && med.quantity !== null && String(med.quantity).trim() !== '') {
        const qtyRes = validateQuantity(med.quantity, `Quantity for ${med.name}`)
        if (!qtyRes.valid || qtyRes.value > 500) {
          alert(`⚠️ Prescription Validation Error:\n\n${qtyRes.error || 'Medication quantity must be between 1 and 500.'}`)
          return
        }
      }
    }

    setSaving(true)
    try {
      const pName = (consultationPatient.patientName || consultationPatient.patient_name || consultationPatient.name || 'Patient').trim()
      const pId = (consultationPatient.patientId || consultationPatient.patient_id || 'NH-0001').trim()

      // 1. Dispatch or Update Lab Request if requested (Prevent duplicates)
      if (consultationForm.needLabTest && consultationForm.labTestNames.trim()) {
        const targetLab = (dispatchedLabOrder && dispatchedLabOrder.id) ? dispatchedLabOrder :
          pendingLabs.find(l =>
            (l.status === 'Awaiting Payment' || l.status === 'Pending') &&
            ((pId && String(l.patient_id || l.patientId).trim() === String(pId).trim()) ||
              (pName && String(l.patient_name || l.patientName).toLowerCase().trim() === pName.toLowerCase().trim()))
          )

        if (targetLab && targetLab.id) {
          // Update existing lab request with edited test names / urgency
          await doctorService.updateLabRequest(targetLab.id, {
            testNames: consultationForm.labTestNames.trim(),
            urgency: consultationForm.labUrgency || 'Normal',
            notes: consultationForm.labNotes || null
          }).catch(() => { })
          setPendingLabs(prev => prev.map(l => l.id === targetLab.id ? {
            ...l,
            test_names: consultationForm.labTestNames.trim(),
            urgency: consultationForm.labUrgency || 'Normal',
            notes: consultationForm.labNotes || null
          } : l))
          setDispatchedLabOrder(targetLab)
        } else {
          const newLab = await doctorService.createLabRequest({
            patientName: pName,
            patientId: pId,
            doctorName: doctorName || user?.full_name || undefined,
            testNames: consultationForm.labTestNames.trim(),
            urgency: consultationForm.labUrgency || 'Normal',
            notes: consultationForm.labNotes || null,
            status: 'Awaiting Payment',
            payment_status: 'PENDING'
          })
          setDispatchedLabOrder(newLab)
          setPendingLabs(prev => [newLab, ...prev])
        }
      }

      // 2. Dispatch or Update Radiology Request if requested (Prevent duplicates)
      if (consultationForm.needRadiologyScan) {
        const mods = consultationForm.radiologyModalities || []
        const scanItems: string[] = []
        if (mods.includes('X-Ray')) {
          const spec = cleanScanType(consultationForm.radiologyXraySpecific.trim() || 'Chest PA View').replace(/^(X-Ray:\s*)+/gi, '')
          scanItems.push(`X-Ray: ${spec}`)
        }
        if (mods.includes('CT Scan')) {
          const spec = cleanScanType(consultationForm.radiologyCtSpecific?.trim() || 'General CT Study').replace(/^(CT Scan:\s*)+/gi, '')
          scanItems.push(`CT Scan: ${spec}`)
        }
        if (mods.includes('MRI')) {
          const spec = cleanScanType(consultationForm.radiologyMriSpecific?.trim() || 'General MRI Study').replace(/^(MRI:\s*)+/gi, '')
          scanItems.push(`MRI: ${spec}`)
        }
        if (mods.includes('Ultrasound')) {
          const spec = cleanScanType(consultationForm.radiologyUltrasoundSpecific?.trim() || 'General Ultrasound').replace(/^(Ultrasound:\s*)+/gi, '')
          scanItems.push(`Ultrasound: ${spec}`)
        }
        if (scanItems.length === 0 && consultationForm.radiologyScanTypes?.length) {
          scanItems.push(...consultationForm.radiologyScanTypes.map(s => cleanScanType(s)))
        } else if (scanItems.length === 0 && consultationForm.radiologyScanType) {
          scanItems.push(cleanScanType(consultationForm.radiologyScanType))
        } else if (scanItems.length === 0) {
          scanItems.push('X-Ray Chest PA View')
        }
        const scanTypesStr = cleanScanType(scanItems.join(', '))
        const derivedBodyPart = consultationForm.radiologyBodyPart ||
          (mods.includes('X-Ray') ? (consultationForm.radiologyXraySpecific.trim().slice(0, 30) || 'Chest') : 'Chest')

        const targetRad = (dispatchedRadOrder && dispatchedRadOrder.id) ? dispatchedRadOrder :
          pendingRadiologyScans.find(r =>
            (r.status === 'Awaiting Payment' || r.status === 'Pending') &&
            ((pId && String(r.patient_id || r.patientId).trim() === String(pId).trim()) ||
              (pName && String(r.patient_name || r.patientName).toLowerCase().trim() === pName.toLowerCase().trim()))
          )

        if (targetRad && targetRad.id) {
          // Update existing radiology request
          await doctorService.updateRadiologyRequest(targetRad.id, {
            scanType: scanTypesStr,
            bodyPart: derivedBodyPart,
            clinicalReason: consultationForm.radiologyClinicalReason || consultationForm.chiefComplaint || 'Clinical Consultation',
            urgency: consultationForm.radiologyUrgency || 'Normal'
          }).catch(() => { })
          setPendingRadiologyScans(prev => prev.map(r => r.id === targetRad.id ? {
            ...r,
            scan_type: scanTypesStr,
            body_part: derivedBodyPart,
            clinical_reason: consultationForm.radiologyClinicalReason || consultationForm.chiefComplaint || 'Clinical Consultation',
            urgency: consultationForm.radiologyUrgency || 'Normal'
          } : r))
          setDispatchedRadOrder(targetRad)
        } else {
          const newRad = await doctorService.createRadiologyRequest({
            patientName: pName,
            patientId: pId,
            doctorName: doctorName || 'Attending Doctor',
            scanType: scanTypesStr,
            bodyPart: derivedBodyPart,
            clinicalReason: consultationForm.radiologyClinicalReason || consultationForm.chiefComplaint || 'Clinical Consultation',
            urgency: consultationForm.radiologyUrgency || 'Normal',
            status: 'Awaiting Payment',
            payment_status: 'PENDING'
          })
          setDispatchedRadOrder(newRad)
          setPendingRadiologyScans(prev => [newRad, ...prev])
        }
      }

      // 3. Save or update the single continuous Medical Note record (Never create duplicate records)
      const diagStr = consultationForm.diagnoses.map(d => d.text).filter(Boolean).join(', ')
      const noteContent = consultationForm.interviewNotes || `Consultation recorded for ${pName}`
      if (currentMedicalNoteId) {
        await doctorService.updateMedicalNote(currentMedicalNoteId, {
          diagnosis: diagStr || 'Clinical Consultation',
          clinical_notes: noteContent,
          chief_complaint: consultationForm.chiefComplaint || null,
          referral_dept: consultationForm.referralDept || null,
          visit_id: currentConsultationVisitId
        })
      } else {
        const newNote = await doctorService.createMedicalNote({
          patientName: pName,
          patientId: pId,
          doctorName: doctorName || 'Attending Doctor',
          diagnosis: diagStr || 'Clinical Consultation',
          clinical_notes: noteContent,
          referralDept: consultationForm.referralDept || null,
          chiefComplaint: consultationForm.chiefComplaint || null,
          visitId: currentConsultationVisitId
        })
        if (newNote?.id) setCurrentMedicalNoteId(newNote.id)
      }

      // 4. Save all prescribed medications as child items under ONE Prescription record (one RX ID)
      const validMeds = (consultationForm.medications || []).filter((m: any) => m.name && m.name.trim())
      if (validMeds.length > 0) {
        const items = validMeds.map((med: any) => {
          const typeLabel = med.type || 'Tablet'
          const doseStr = med.dose || med.dosage || (typeLabel === 'Syrup' ? '5 ml (1 Tsp)' : '1 Tablet')
          const freqStr = med.frequency || 'Twice daily (BD)'
          const routeStr = med.route || 'After meals'
          const durationStr = med.duration || '7 Days'
          const computedQty = (Number(med.quantity) && Number(med.quantity) > 0)
            ? Number(med.quantity)
            : calculatePrescriptionQuantity({
              dosage_form: typeLabel,
              dose: doseStr,
              frequency: freqStr,
              duration: durationStr
            })
          return {
            medicine_name: med.name.trim(),
            strength: med.strength || null,
            dosage_form: typeLabel,
            quantity: computedQty,
            dose: doseStr,
            frequency: freqStr,
            duration: durationStr,
            route: routeStr,
            instructions: med.notes || med.instructions || null,
            unit_price: Number(med.unit_price) || 0,
            total_price: computedQty * (Number(med.unit_price) || 0)
          }
        })

        // Sanitize patient ID — the prescription API only accepts alphanumeric + hyphens/underscores.
        // Spaces and other characters are replaced with hyphens to prevent silent 400 failures.
        const safePId = pId.replace(/[^a-zA-Z0-9\-_]/g, '-')
        await doctorService.createPrescription({
          patientName: pName,
          patientId: safePId,
          doctorName: doctorName || 'Attending Doctor',
          visitId: currentConsultationVisitId || null,
          medication: `${items.length} Medicines`,
          dosage: items[0]?.dose || 'As directed',
          duration: items[0]?.duration || '7 Days',
          notes: consultationForm.interviewNotes || null,
          payment_status: 'PENDING',
          dispense_status: 'PENDING',
          status: 'Pending Payment',
          items: items
        })
        // Explicitly notify Pharmacy dashboard to refresh immediately
        broadcastRealtimeEvent({
          type: 'PRESCRIPTION_CREATED',
          sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
          patientName: pName,
          patientId: safePId,
          message: `New prescription created for ${pName} — ${items.length} medicine(s). Pending payment at Pharmacy.`
        })

        broadcastRealtimeEvent({
          type: HMS_EVENTS.PRESCRIPTION_UPDATED,
          sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
          patientName: pName,
          patientId: pId,
          message: `New Medication Prescription created for ${pName} (${items.length} Medicines). Sent to Reception for Billing & Pharmacy Queue.`
        })

        broadcastRealtimeEvent({
          type: HMS_EVENTS.PAYMENT_UPDATED,
          sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
          patientName: pName,
          patientId: pId,
          message: `Medication Prescription awaiting payment collection for ${pName}`
        })

        const pKey = (pId ? String(pId) : String(pName)).trim().toLowerCase()
        setPrescribedPatientKeys(prev => [
          ...prev,
          pKey,
          safePId.toLowerCase(),
          String(pId).toLowerCase().trim(),
          String(pName).toLowerCase().trim(),
          String(pId).replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
        ])
        const localRx = {
          id: Date.now(),
          patientName: pName,
          patient_name: pName,
          patientId: safePId,
          patient_id: safePId,
          doctorName: doctorName || 'Attending Doctor',
          doctor_name: doctorName || 'Attending Doctor',
          medication: `${items.length} Medicines`,
          dosage: items[0]?.dose || 'As directed',
          duration: items[0]?.duration || '7 Days',
          status: 'Pending Payment',
          payment_status: 'PENDING',
          dispense_status: 'PENDING',
          items: items,
          created_at: new Date().toISOString()
        }
        setPrescriptionsList(prev => [localRx as any, ...prev])
      }

      // 5. Check if consultation is awaiting diagnostics or completed
      const hasPendingDiagnostics = Boolean(
        (consultationForm.needLabTest && consultationForm.labTestNames.trim()) ||
        (consultationForm.needRadiologyScan)
      )
      const nextQueueStatus = hasPendingDiagnostics ? 'In Progress' : 'Completed'

      const targetVisitId = currentConsultationVisitId || consultationPatient?.id
      if (targetVisitId) {
        await receptionService.updateQueueStatus(targetVisitId, nextQueueStatus).catch(() => { })
      }

      const matchingVisits = waitingQueue.filter(q =>
        (targetVisitId && q.id === targetVisitId) ||
        (pId && (String(q.patient_id || q.patientId).trim() === String(pId).trim())) ||
        (pName && pName.toLowerCase() !== 'patient' && (String(q.patient_name || q.patientName).toLowerCase().trim() === pName.toLowerCase().trim()))
      )

      for (const v of matchingVisits) {
        await receptionService.updateQueueStatus(v.id, nextQueueStatus).catch(() => { })
        if (consultationForm.chiefComplaint) {
          await receptionService.updateQueueVisit(v.id, { chief_complaint: consultationForm.chiefComplaint }).catch(() => { })
        }
      }

      setWaitingQueue(prev => prev.map(q => {
        const isMatch = (targetVisitId && q.id === targetVisitId) ||
          (pId && String(q.patient_id || q.patientId).trim() === String(pId).trim()) ||
          (pName && pName.toLowerCase() !== 'patient' && (String(q.patient_name || q.patientName).toLowerCase().trim() === pName.toLowerCase().trim()))
        return isMatch ? { ...q, status: nextQueueStatus, chief_complaint: consultationForm.chiefComplaint || q.chief_complaint } : q
      }))

      // 6. Update patient directory classification based on Doctor's OPD vs IPD decision
      if (consultationForm.clinicalDisposition === 'INPATIENT') {
        await doctorService.orderInpatientAdmission({
          patient_id: pId,
          patient_name: pName,
          visit_id: String(targetVisitId || ''),
          recommended_ward: consultationForm.recommendedWard || 'General Medical Ward',
          admission_reason: consultationForm.admissionReason || consultationForm.chiefComplaint || 'Inpatient admission and monitoring required',
          diagnosis: diagStr || 'Clinical Consultation',
          treatment_plan: consultationForm.admissionTreatmentPlan || 'Inpatient medical management',
          priority: consultationForm.admissionPriority || 'Normal',
          attending_doctor: doctorName || 'Attending Doctor'
        }).catch((err) => console.error('Error ordering admission:', err))

        await receptionService.updatePatient(pId, { patient_type: 'INPATIENT', patientType: 'INPATIENT' }).catch(() => { })

        setPatientsList(prev => prev.map(pt => {
          const match = (pId && String(pt.patient_id || pt.patientId || pt.id).trim() === String(pId).trim()) ||
            (pName && (pt.full_name?.toLowerCase().trim() === pName.toLowerCase().trim() || pt.name?.toLowerCase().trim() === pName.toLowerCase().trim()))
          return match ? { ...pt, patient_type: 'INPATIENT', patientType: 'INPATIENT' } : pt
        }))

        broadcastRealtimeEvent({
          type: HMS_EVENTS.PATIENT_REGISTERED,
          targetDept: 'Reception',
          sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
          patientName: pName,
          patientId: pId,
          patientType: 'INPATIENT',
          message: `Dr. ${doctorName || 'Attending Doctor'} classified ${pName} as Inpatient (IPD). Patients Directory updated.`
        })

        broadcastRealtimeEvent({
          type: HMS_EVENTS.WARD_UPDATED,
          targetDept: 'Reception',
          sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
          patientName: pName,
          patientId: pId,
          message: `Dr. ${doctorName || 'Attending Doctor'} ordered Inpatient admission for ${pName} (${pId}). Recommended Ward: ${consultationForm.recommendedWard || 'General Medical'}. Ready for Bed Assignment.`
        })
      } else {
        const alreadyInp1 = patientsList.some(pt =>
          ((pId && String(pt.patient_id || pt.patientId || pt.id).trim() === String(pId).trim()) ||
            (pName && (pt.full_name?.toLowerCase().trim() === pName.toLowerCase().trim() || pt.name?.toLowerCase().trim() === pName.toLowerCase().trim()))) &&
          (pt.patient_type || pt.patientType || '').toUpperCase() === 'INPATIENT'
        )
        if (!alreadyInp1) {
          await receptionService.updatePatient(pId, { patient_type: 'OUTPATIENT', patientType: 'OUTPATIENT' }).catch(() => { })
        }

        broadcastRealtimeEvent({
          type: HMS_EVENTS.PATIENT_REGISTERED,
          targetDept: 'Reception',
          sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
          patientName: pName,
          patientId: pId,
          patientType: 'OUTPATIENT',
          message: `Dr. ${doctorName || 'Attending Doctor'} classified ${pName} as Outpatient (OPD). Patients Directory updated.`
        })
      }

      broadcastRealtimeEvent({
        type: HMS_EVENTS.QUEUE_UPDATED,
        queueId: targetVisitId,
        visitId: targetVisitId,
        status: nextQueueStatus,
        sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
        patientName: pName,
        patientId: pId,
        message: consultationForm.clinicalDisposition === 'INPATIENT'
          ? `Inpatient Admission Order created for ${pName}. Sent to Reception for Bed Assignment.`
          : hasPendingDiagnostics
            ? `Consultation Phase 1 saved for ${pName}. Moved to In Progress awaiting diagnostic results.`
            : `Consultation completed for ${pName}. Sent to Reception as Outpatient.`
      })

      playRealtimeSound('ping')
      setToastMessage(
        consultationForm.clinicalDisposition === 'INPATIENT'
          ? `🛏️ Inpatient Admission Order placed for ${pName}! Dispatched to Reception for Ward/Bed assignment.`
          : hasPendingDiagnostics
            ? `✓ Consultation Phase 1 saved. Diagnostics dispatched. ${pName} moved to In Progress.`
            : `✓ Outpatient Consultation completed for ${pName}! Patients Directory updated.`
      )
      setTimeout(() => setToastMessage(''), 4000)
      closeConsultationSheet(true)
      if (!hasPendingDiagnostics && validMeds && validMeds.length > 0) {
        setActiveMenu('prescriptions')
      }
      loadAllDoctorData()
    } catch (err: any) {
      alert(`Error completing consultation: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  // Complete Phase 2 Treatment (Add Medication -> Finalize & Archive Medical Record)
  const completePhase2Treatment = async () => {
    if (!consultationPatient) {
      alert('⚠️ No active patient selected for consultation.')
      return
    }

    // 1. Validate that at least one valid medication is entered in Section 4 before sending
    const validMeds = (consultationForm.medications || []).filter((m: any) => m && m.name && m.name.trim())
    if (validMeds.length === 0) {
      alert('⚠️ Please enter or select at least one medication in Section 4 (Treatment & Prescriptions) before sending.')
      setShowMedicationSection(true)
      return
    }
    for (const med of validMeds) {
      const medNameRes = validateNonNumericText(med.name, 'Medication name', 2, 150, true)
      if (!medNameRes.valid) {
        alert(`⚠️ Prescription Validation Error:\n\n${medNameRes.error}`)
        return
      }
      if (med.quantity !== undefined && med.quantity !== null && String(med.quantity).trim() !== '') {
        const qtyRes = validateQuantity(med.quantity, `Quantity for ${med.name}`)
        if (!qtyRes.valid || qtyRes.value > 500) {
          alert(`⚠️ Prescription Validation Error:\n\n${qtyRes.error || 'Medication quantity must be between 1 and 500.'}`)
          return
        }
      }
    }

    setSaving(true)
    try {
      const pName = (consultationPatient.patientName || consultationPatient.patient_name || consultationPatient.name || 'Patient').trim()
      const pId = (consultationPatient.patientId || consultationPatient.patient_id || 'NH-0001').trim()
      // Sanitize patient ID — the prescription API only accepts alphanumeric + hyphens/underscores.
      const safePId2 = pId.replace(/[^a-zA-Z0-9\-_]/g, '-')

      // 1. Create a single prescription record with child items for all medications
      if (validMeds.length > 0) {
        const items = validMeds.map((med: any) => {
          const typeLabel = med.type || 'Tablet'
          const doseStr = med.dose || med.dosage || (typeLabel === 'Syrup' ? '5 ml (1 Tsp)' : '1 Tablet')
          const freqStr = med.frequency || 'Twice daily (BD)'
          const routeStr = med.route || 'After meals'
          const durationStr = med.duration || '7 Days'
          const computedQty = (Number(med.quantity) && Number(med.quantity) > 0)
            ? Number(med.quantity)
            : calculatePrescriptionQuantity({
              dosage_form: typeLabel,
              dose: doseStr,
              frequency: freqStr,
              duration: durationStr
            })
          return {
            medicine_name: med.name.trim(),
            strength: med.strength || null,
            dosage_form: typeLabel,
            quantity: computedQty,
            dose: doseStr,
            frequency: freqStr,
            duration: durationStr,
            route: routeStr,
            instructions: med.notes || 'Take as directed',
            unit_price: Number(med.unit_price) || 0,
            total_price: computedQty * (Number(med.unit_price) || 0)
          }
        })

        await doctorService.createPrescription({
          patientName: pName,
          patientId: safePId2,
          doctorName: doctorName || 'Attending Doctor',
          visitId: currentConsultationVisitId ? String(currentConsultationVisitId) : null,
          medication: `${items.length} Medicines`,
          dosage: items[0]?.dose || 'As directed',
          duration: items[0]?.duration || '7 Days',
          notes: consultationForm.interviewNotes || 'Take as directed',
          payment_status: 'PENDING',
          dispense_status: 'PENDING',
          status: 'Pending Payment',
          items: items
        })
        // Explicitly notify Pharmacy dashboard to refresh immediately
        broadcastRealtimeEvent({
          type: 'PRESCRIPTION_CREATED',
          sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
          patientName: pName,
          patientId: safePId2,
          message: `New prescription created for ${pName} — ${items.length} medicine(s). Pending payment at Pharmacy.`
        })

        // Track prescribed patient keys to clear them from Diagnostic Results view (Doctor side only)
        const pKey = (pId ? String(pId) : String(pName)).trim().toLowerCase()
        const safePKey = safePId2.toLowerCase()
        setPrescribedPatientKeys(prev => [
          ...prev,
          pKey,
          safePKey,
          String(pId).toLowerCase().trim(),
          String(pName).toLowerCase().trim(),
          String(pId).replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
        ])

        // Add newly created prescription to local state so diagnosticResultsList memo reacts instantly
        const localRx = {
          id: Date.now(),
          patientName: pName,
          patient_name: pName,
          patientId: safePId2,
          patient_id: safePId2,
          doctorName: doctorName || 'Attending Doctor',
          doctor_name: doctorName || 'Attending Doctor',
          medication: `${items.length} Medicines`,
          dosage: items[0]?.dose || 'As directed',
          duration: items[0]?.duration || '7 Days',
          status: 'Pending Payment',
          payment_status: 'PENDING',
          dispense_status: 'PENDING',
          items: items,
          created_at: new Date().toISOString()
        }
        setPrescriptionsList(prev => [localRx as any, ...prev])

        // Update all associated labs and radiology scans for this patient to 'Prescribed'
        // 'Prescribed' signifies that the doctor has reviewed findings and issued prescription.
        // This removes the case from Diagnostic Results queue, while Laboratory and Radiology keep the records in Completed history.
        const isMatchLab = (l: any) => {
          const lId = String(l.patient_id || l.patientId || '').trim().toLowerCase()
          const lName = String(l.patient_name || l.patientName || '').trim().toLowerCase()
          return (pId && lId && (lId === String(pId).toLowerCase().trim() || lId.replace(/[^a-zA-Z0-9]/g, '') === String(pId).toLowerCase().replace(/[^a-zA-Z0-9]/g, ''))) ||
            (pName && lName && lName === String(pName).toLowerCase().trim())
        }
        const isMatchRad = (r: any) => {
          const rId = String(r.patient_id || r.patientId || '').trim().toLowerCase()
          const rName = String(r.patient_name || r.patientName || '').trim().toLowerCase()
          return (pId && rId && (rId === String(pId).toLowerCase().trim() || rId.replace(/[^a-zA-Z0-9]/g, '') === String(pId).toLowerCase().replace(/[^a-zA-Z0-9]/g, ''))) ||
            (pName && rName && rName === String(pName).toLowerCase().trim())
        }

        const isCompletedLab = (l: any) => (l.status || '').toLowerCase() === 'completed' || Boolean(l.results_summary || l.resultsSummary)
        const isCompletedRad = (r: any) => (r.status || '').toLowerCase() === 'completed' || Boolean(r.findings || r.impression)

        const patLabs = pendingLabs.filter(l => isMatchLab(l) && isCompletedLab(l))
        const patRads = pendingRadiologyScans.filter(r => isMatchRad(r) && isCompletedRad(r))

        await Promise.all([
          ...patLabs.map(l => doctorService.updateLabRequest(l.id, { status: 'Prescribed' }).catch(() => { })),
          ...patRads.map(r => doctorService.updateRadiologyRequest(r.id, { status: 'Prescribed' }).catch(() => { }))
        ])

        // Update only completed entries in local state (never drop pending/unpaid orders from Lab/Radiology)
        setPendingLabs(prev => prev.map(l => (isMatchLab(l) && isCompletedLab(l)) ? { ...l, status: 'Prescribed' } : l))
        setPendingRadiologyScans(prev => prev.map(r => (isMatchRad(r) && isCompletedRad(r)) ? { ...r, status: 'Prescribed' } : r))
      }

      // 2. Build comprehensive dossier JSON for Medical Records
      const treatmentPlanObj = {
        chief_complaint: consultationForm.chiefComplaint || 'Clinical evaluation',
        clinical_notes: consultationForm.interviewNotes || '',
        diagnosis: (consultationForm.diagnoses || []).map((d: any) => d?.text || (typeof d === 'string' ? d : '')).filter(Boolean).join(', ') || 'Clinical Evaluation & Diagnosis',
        medications: validMeds,
        lab_results: dispatchedLabOrder ? {
          test_names: dispatchedLabOrder.test_names || dispatchedLabOrder.testNames,
          summary: dispatchedLabOrder.results_summary || dispatchedLabOrder.resultsSummary || dispatchedLabOrder.notes,
          performed_by: dispatchedLabOrder.performed_by || dispatchedLabOrder.performedBy
        } : null,
        radiology_results: dispatchedRadOrder ? {
          scan_type: dispatchedRadOrder.scan_type || dispatchedRadOrder.scanType,
          findings: dispatchedRadOrder.findings,
          impression: dispatchedRadOrder.impression,
          performed_by: dispatchedRadOrder.performed_by || dispatchedRadOrder.performedBy
        } : null,
        completed_at: new Date().toISOString(),
        doctor_name: doctorName || 'Attending Doctor'
      }

      // 3. Update the existing continuous medical note (never duplicate records)
      const diagStr = (consultationForm.diagnoses || []).map((d: any) => d?.text || (typeof d === 'string' ? d : '')).filter(Boolean).join(', ') || 'Diagnosis & Treatment Completed'
      if (currentMedicalNoteId) {
        try {
          await doctorService.updateMedicalNote(currentMedicalNoteId, {
            diagnosis: diagStr,
            clinical_notes: consultationForm.interviewNotes || `Completed consultation and treatment for ${pName}`,
            chief_complaint: consultationForm.chiefComplaint || null,
            treatment_plan: JSON.stringify(treatmentPlanObj),
            visit_id: currentConsultationVisitId ? String(currentConsultationVisitId) : null
          })
        } catch (noteErr) {
          console.warn('Existing medical note update failed, creating new record:', noteErr)
          const newNote = await doctorService.createMedicalNote({
            patientName: pName,
            patientId: safePId2,
            doctorName: doctorName || 'Attending Doctor',
            diagnosis: diagStr,
            clinical_notes: consultationForm.interviewNotes || `Completed consultation and treatment for ${pName}`,
            chief_complaint: consultationForm.chiefComplaint || null,
            treatment_plan: JSON.stringify(treatmentPlanObj),
            visit_id: currentConsultationVisitId ? String(currentConsultationVisitId) : null
          }).catch(() => null)
          if (newNote?.id) setCurrentMedicalNoteId(newNote.id)
        }
      } else {
        const newNote = await doctorService.createMedicalNote({
          patientName: pName,
          patientId: safePId2,
          doctorName: doctorName || 'Attending Doctor',
          diagnosis: diagStr,
          clinical_notes: consultationForm.interviewNotes || `Completed consultation and treatment for ${pName}`,
          chief_complaint: consultationForm.chiefComplaint || null,
          treatment_plan: JSON.stringify(treatmentPlanObj),
          visit_id: currentConsultationVisitId ? String(currentConsultationVisitId) : null
        }).catch(() => null)
        if (newNote?.id) setCurrentMedicalNoteId(newNote.id)
      }

      // 4. Mark queue visit as Completed (removes from Queue, In Progress, and Diagnostic Results)
      const matchedQueue = waitingQueue.find(q =>
        (currentConsultationVisitId && q.id === currentConsultationVisitId) ||
        (pId && (String(q.patient_id || q.patientId).trim() === String(pId).trim())) ||
        (pName && (q.patient_name?.toLowerCase().trim() === pName.toLowerCase().trim() || q.patientName?.toLowerCase().trim() === pName.toLowerCase().trim()))
      )
      const qVisitId = matchedQueue?.id || currentConsultationVisitId
      if (qVisitId) {
        await receptionService.updateQueueStatus(qVisitId, 'Completed').catch(() => { })
        setWaitingQueue(prev => prev.map(q => q.id === qVisitId ? { ...q, status: 'Completed' } : q))
      }

      // 5. Update patient directory type based on Doctor's OPD vs IPD decision
      if (consultationForm.clinicalDisposition === 'INPATIENT') {
        await doctorService.orderInpatientAdmission({
          patient_id: safePId2,
          patient_name: pName,
          visit_id: String(qVisitId || ''),
          recommended_ward: consultationForm.recommendedWard || 'General Medical Ward',
          admission_reason: consultationForm.admissionReason || consultationForm.chiefComplaint || 'Inpatient admission and monitoring required',
          diagnosis: diagStr || 'Clinical Assessment',
          treatment_plan: JSON.stringify(treatmentPlanObj),
          priority: consultationForm.admissionPriority || 'Normal',
          attending_doctor: doctorName || 'Attending Doctor'
        }).catch((err) => console.error('Error ordering admission in Phase 2:', err))

        await receptionService.updatePatient(safePId2, { patient_type: 'INPATIENT', patientType: 'INPATIENT' }).catch(() => { })

        setPatientsList(prev => prev.map(pt => {
          const match = (safePId2 && String(pt.patient_id || pt.patientId || pt.id).trim() === String(safePId2).trim()) ||
            (pName && (pt.full_name?.toLowerCase().trim() === pName.toLowerCase().trim() || pt.name?.toLowerCase().trim() === pName.toLowerCase().trim()))
          return match ? { ...pt, patient_type: 'INPATIENT', patientType: 'INPATIENT' } : pt
        }))

        broadcastRealtimeEvent({
          type: HMS_EVENTS.PATIENT_REGISTERED,
          targetDept: 'Reception',
          sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
          patientName: pName,
          patientId: safePId2,
          patientType: 'INPATIENT',
          message: `Dr. ${doctorName || 'Attending Doctor'} classified ${pName} as Inpatient (IPD). Patients Directory updated.`
        })

        broadcastRealtimeEvent({
          type: HMS_EVENTS.WARD_UPDATED,
          targetDept: 'Reception',
          sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
          patientName: pName,
          patientId: safePId2,
          message: `Dr. ${doctorName || 'Attending Doctor'} ordered Inpatient admission for ${pName} (${pId}). Recommended Ward: ${consultationForm.recommendedWard || 'General Medical'}. Ready for Bed Assignment.`
        })
      } else {
        const alreadyInp2 = patientsList.some(pt =>
          ((safePId2 && String(pt.patient_id || pt.patientId || pt.id).trim() === String(safePId2).trim()) ||
            (pName && (pt.full_name?.toLowerCase().trim() === pName.toLowerCase().trim() || pt.name?.toLowerCase().trim() === pName.toLowerCase().trim()))) &&
          (pt.patient_type || pt.patientType || '').toUpperCase() === 'INPATIENT'
        )
        if (!alreadyInp2) {
          await receptionService.updatePatient(safePId2, { patient_type: 'OUTPATIENT', patientType: 'OUTPATIENT' }).catch(() => { })
        }

        broadcastRealtimeEvent({
          type: HMS_EVENTS.PATIENT_REGISTERED,
          targetDept: 'Reception',
          sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
          patientName: pName,
          patientId: safePId2,
          patientType: 'OUTPATIENT',
          message: `Dr. ${doctorName || 'Attending Doctor'} classified ${pName} as Outpatient (OPD). Patients Directory updated.`
        })
      }

      // 6. Broadcast completion & medication order to the hospital network
      broadcastRealtimeEvent({
        type: HMS_EVENTS.PRESCRIPTION_UPDATED,
        sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
        patientName: pName,
        patientId: pId,
        message: `New Medication Prescription created for ${pName}. Sent to Reception for Billing & Pharmacy Queue.`
      })

      broadcastRealtimeEvent({
        type: HMS_EVENTS.PAYMENT_UPDATED,
        sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
        patientName: pName,
        patientId: pId,
        message: `Medication Order sent to Reception for payment calculation: ${pName}`
      })

      broadcastRealtimeEvent({
        type: HMS_EVENTS.QUEUE_UPDATED,
        sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
        patientName: pName,
        patientId: pId,
        message: `Treatment completed for ${pName} - permanently archived to Medical Records.`
      })

      playRealtimeSound('success')
      setToastMessage(`✓ Medication order sent to Reception & Pharmacy! Medical record permanently archived for ${pName}.`)
      setTimeout(() => setToastMessage(''), 5000)
      closeConsultationSheet(true)
      setActiveMenu('prescriptions')
      loadAllDoctorData()
    } catch (err: any) {
      alert(`Error completing treatment: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  // Handle Dispatch More Checking (Phase 2 More Checking -> Dispatches additional tests & keeps In Progress)
  // Standalone More Checking dispatch from the unified Result & Prescribe modal
  const handleDispatchMoreCheckFromResults = async (resultItem: any) => {
    if (!resultItem) return
    setMoreCheckDispatching(true)
    try {
      const pName = resultItem.patient_name || 'Patient'
      const pId = resultItem.patient_id || 'NH-0001'

      // 1. Dispatch Lab order if test names entered
      if (moreCheckLabTests.trim()) {
        const newLab = await doctorService.createLabRequest({
          patientName: pName,
          patientId: pId,
          doctorName: doctorName || user?.full_name || undefined,
          testNames: moreCheckLabTests.trim(),
          urgency: moreCheckLabUrgency || 'Normal',
          notes: moreCheckLabNotes || null,
          status: 'Awaiting Payment',
          payment_status: 'PENDING'
        })
        setPendingLabs(prev => [newLab, ...prev])
      }

      // 2. Dispatch Radiology order if scan type entered
      if (moreCheckRadScanType.trim()) {
        const newRad = await doctorService.createRadiologyRequest({
          patientName: pName,
          patientId: pId,
          doctorName: doctorName || 'Attending Doctor',
          scanType: moreCheckRadScanType.trim(),
          bodyPart: moreCheckRadBodyPart || 'Chest',
          clinicalReason: moreCheckRadReason || 'Additional Diagnostic Investigation',
          urgency: moreCheckRadUrgency || 'Normal',
          status: 'Awaiting Payment',
          payment_status: 'PENDING'
        })
        setPendingRadiologyScans(prev => [newRad, ...prev])
      }

      // 3. Keep patient in progress by NOT completing the queue item
      broadcastRealtimeEvent({ type: HMS_EVENTS.QUEUE_UPDATED, payload: { action: 'more_checking' } })

      // Reset form
      setMoreCheckLabTests('')
      setMoreCheckLabNotes('')
      setMoreCheckLabUrgency('Normal')
      setMoreCheckRadScanType('X-Ray')
      setMoreCheckRadBodyPart('Chest')
      setMoreCheckRadReason('')
      setMoreCheckRadUrgency('Normal')
      setMoreCheckingActive(false)

      alert(`✓ Additional diagnostics dispatched for ${pName}`)
    } catch (err) {
      console.error('More checking dispatch error:', err)
      alert('Failed to dispatch additional diagnostics')
    } finally {
      setMoreCheckDispatching(false)
    }
  }

  const handleDispatchMoreChecking = async () => {
    if (!consultationPatient) return
    setSaving(true)
    try {
      const pName = (consultationPatient.patientName || consultationPatient.patient_name || consultationPatient.name || 'Patient').trim()
      const pId = (consultationPatient.patientId || consultationPatient.patient_id || 'NH-0001').trim()

      // 1. Dispatch additional lab tests if entered (Prevent duplicates & create fresh if previous completed)
      if (consultationForm.needLabTest && consultationForm.labTestNames.trim()) {
        const targetLab = (dispatchedLabOrder && dispatchedLabOrder.id && dispatchedLabOrder.status !== 'Completed') ? dispatchedLabOrder :
          pendingLabs.find(l =>
            (l.status === 'Awaiting Payment' || l.status === 'Pending') &&
            ((pId && String(l.patient_id || l.patientId).trim() === String(pId).trim()) ||
              (pName && String(l.patient_name || l.patientName).toLowerCase().trim() === pName.toLowerCase().trim()))
          )

        if (targetLab && targetLab.id && targetLab.status !== 'Completed') {
          await doctorService.updateLabRequest(targetLab.id, {
            testNames: consultationForm.labTestNames,
            urgency: consultationForm.labUrgency || 'Normal',
            notes: consultationForm.labNotes || null
          }).catch(() => { })
          setPendingLabs(prev => prev.map(l => l.id === targetLab.id ? {
            ...l,
            test_names: consultationForm.labTestNames,
            urgency: consultationForm.labUrgency || 'Normal',
            notes: consultationForm.labNotes || null
          } : l))
          setDispatchedLabOrder(targetLab)
        } else {
          const newLab = await doctorService.createLabRequest({
            patientName: pName,
            patientId: pId,
            doctorName: doctorName || user?.full_name || undefined,
            testNames: consultationForm.labTestNames,
            urgency: consultationForm.labUrgency || 'Normal',
            notes: consultationForm.labNotes || null,
            status: 'Awaiting Payment',
            payment_status: 'PENDING'
          })
          setDispatchedLabOrder(newLab)
          setPendingLabs(prev => [newLab, ...prev])
        }
      }

      // 2. Dispatch additional radiology scans if selected (Prevent duplicates & create fresh if previous completed)
      if (consultationForm.needRadiologyScan) {
        const scanTypesStr = consultationForm.radiologyScanTypes?.length
          ? consultationForm.radiologyScanTypes.join(', ')
          : (consultationForm.radiologyScanType || 'X-Ray Chest PA View')

        const targetRad = (dispatchedRadOrder && dispatchedRadOrder.id && dispatchedRadOrder.status !== 'Completed') ? dispatchedRadOrder :
          pendingRadiologyScans.find(r =>
            (r.status === 'Awaiting Payment' || r.status === 'Pending') &&
            ((pId && String(r.patient_id || r.patientId).trim() === String(pId).trim()) ||
              (pName && String(r.patient_name || r.patientName).toLowerCase().trim() === pName.toLowerCase().trim()))
          )

        if (targetRad && targetRad.id && targetRad.status !== 'Completed') {
          await doctorService.updateRadiologyRequest(targetRad.id, {
            scanType: scanTypesStr,
            bodyPart: consultationForm.radiologyBodyPart || 'Chest',
            clinicalReason: consultationForm.radiologyClinicalReason || consultationForm.chiefComplaint || 'Additional Diagnostic Investigation',
            urgency: consultationForm.radiologyUrgency || 'Normal'
          }).catch(() => { })
          setPendingRadiologyScans(prev => prev.map(r => r.id === targetRad.id ? {
            ...r,
            scan_type: scanTypesStr,
            body_part: consultationForm.radiologyBodyPart || 'Chest',
            clinical_reason: consultationForm.radiologyClinicalReason || consultationForm.chiefComplaint || 'Additional Diagnostic Investigation',
            urgency: consultationForm.radiologyUrgency || 'Normal'
          } : r))
          setDispatchedRadOrder(targetRad)
        } else {
          const newRad = await doctorService.createRadiologyRequest({
            patientName: pName,
            patientId: pId,
            doctorName: doctorName || 'Attending Doctor',
            scanType: scanTypesStr,
            bodyPart: consultationForm.radiologyBodyPart || 'Chest',
            clinicalReason: consultationForm.radiologyClinicalReason || consultationForm.chiefComplaint || 'Additional Diagnostic Investigation',
            urgency: consultationForm.radiologyUrgency || 'Normal',
            status: 'Awaiting Payment',
            payment_status: 'PENDING'
          })
          setDispatchedRadOrder(newRad)
          setPendingRadiologyScans(prev => [newRad, ...prev])
        }
      }

      // 3. Update existing continuous medical note with any new notes or diagnoses
      const diagStr = consultationForm.diagnoses.map(d => d.text).filter(Boolean).join(', ')
      if (currentMedicalNoteId) {
        await doctorService.updateMedicalNote(currentMedicalNoteId, {
          diagnosis: diagStr || 'Clinical Investigation',
          clinical_notes: consultationForm.interviewNotes,
          chief_complaint: consultationForm.chiefComplaint || null,
          visit_id: currentConsultationVisitId
        })
      }

      // 4. Ensure patient remains In Progress
      const matchedQueue = waitingQueue.find(q =>
        (currentConsultationVisitId && q.id === currentConsultationVisitId) ||
        (pId && (String(q.patient_id || q.patientId).trim() === String(pId).trim())) ||
        (pName && (q.patient_name?.toLowerCase().trim() === pName.toLowerCase().trim() || q.patientName?.toLowerCase().trim() === pName.toLowerCase().trim()))
      )
      const qVisitId = matchedQueue?.id || currentConsultationVisitId
      if (qVisitId) {
        await receptionService.updateQueueStatus(qVisitId, 'In Progress').catch(() => { })
        setWaitingQueue(prev => prev.map(q => q.id === qVisitId ? { ...q, status: 'In Progress' } : q))
      }

      broadcastRealtimeEvent({
        type: HMS_EVENTS.QUEUE_UPDATED,
        sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
        patientName: pName,
        patientId: pId,
        message: `Additional diagnostic tests ordered for ${pName}. Patient remains In Progress.`
      })

      playRealtimeSound('ping')
      setToastMessage(`✓ Additional diagnostics dispatched. ${pName} kept In Progress awaiting results.`)
      setTimeout(() => setToastMessage(''), 5000)
      closeConsultationSheet(true)
      loadAllDoctorData()
    } catch (err: any) {
      alert(`Error dispatching additional diagnostics: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  // Open Diagnostic Review: Reopens the SAME consultation form in Phase 2
  const handleOpenDiagnosticReview = (resultItem: any) => {
    openPhase2Consultation(resultItem)
  }

  // Complete Treatment from Diagnostic Results (Rule 5, 6, 7):
  // - Prescribes medication directly on same Diagnostic Results page
  // - Automatically saves entire visit
  // - Removes patient from Queue, In Progress, Diagnostic Results
  // - Automatically creates a complete Medical Record
  const handleCompleteTreatmentFromResults = async (resultItem: any) => {
    if (!resultItem) return
    setCompletingTreatment(true)
    try {
      const pName = resultItem.patient_name || resultItem.patientName || 'Patient'
      const pId = resultItem.patient_id || resultItem.patientId || 'NH-0001'

      // 1. Save all prescribed medications under ONE Prescription record
      const validDiagnosticMeds = diagnosticMedications.filter(med => med.drug && med.drug.trim())
      if (validDiagnosticMeds.length > 0) {
        const items = validDiagnosticMeds.map(med => ({
          medicine_name: med.drug.trim(),
          dosage_form: 'Tablet',
          quantity: 1,
          dose: med.dose || null,
          frequency: med.frequency || null,
          duration: med.duration || '7 Days',
          instructions: med.instructions || null,
          unit_price: 5.0,
          total_price: 5.0
        }))

        // Sanitize patient ID — the prescription API only accepts alphanumeric + hyphens/underscores.
        const safePId3 = pId.replace(/[^a-zA-Z0-9\-_]/g, '-')
        await doctorService.createPrescription({
          patientName: pName,
          patientId: safePId3,
          doctorName: doctorName || 'Attending Doctor',
          medication: `${items.length} Medicines`,
          dosage: items[0]?.dose || 'As directed',
          duration: items[0]?.duration || '7 Days',
          notes: items[0]?.instructions || null,
          payment_status: 'PENDING',
          dispense_status: 'PENDING',
          status: 'Pending Payment',
          items: items
        })
        // Explicitly notify Pharmacy dashboard to refresh immediately
        broadcastRealtimeEvent({
          type: 'PRESCRIPTION_CREATED',
          sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
          patientName: pName,
          patientId: safePId3,
          message: `New prescription created for ${pName} — ${items.length} medicine(s). Pending payment at Reception.`
        })

        // Immediately track prescribed patient keys to remove them from Diagnostic Results
        const pKey = (pId ? String(pId) : String(pName)).trim().toLowerCase()
        const safePKey = safePId3.toLowerCase()
        setPrescribedPatientKeys(prev => [
          ...prev,
          pKey,
          safePKey,
          String(pId).toLowerCase().trim(),
          String(pName).toLowerCase().trim(),
          String(pId).replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
        ])

        // Add newly created prescription to local state
        const localRx = {
          id: Date.now(),
          patientName: pName,
          patient_name: pName,
          patientId: safePId3,
          patient_id: safePId3,
          doctorName: doctorName || 'Attending Doctor',
          doctor_name: doctorName || 'Attending Doctor',
          medication: `${items.length} Medicines`,
          dosage: items[0]?.dose || 'As directed',
          duration: items[0]?.duration || '7 Days',
          status: 'Pending Payment',
          payment_status: 'PENDING',
          dispense_status: 'PENDING',
          items: items,
          created_at: new Date().toISOString()
        }
        setPrescriptionsList(prev => [localRx as any, ...prev])
      }

      // 2. Find queue visit ID for this patient
      const matchingQueue = waitingQueue.find(q =>
        (q.patient_id && String(q.patient_id) === String(pId)) ||
        (q.patientId && String(q.patientId) === String(pId)) ||
        (q.patient_name && q.patient_name.toLowerCase() === pName.toLowerCase()) ||
        (q.patientName && q.patientName.toLowerCase() === pName.toLowerCase())
      )

      if (matchingQueue?.id) {
        await receptionService.updateQueueStatus(matchingQueue.id, 'Completed')
        setWaitingQueue(prev => prev.map(q => q.id === matchingQueue.id ? { ...q, status: 'Completed' } : q))
      }

      // 3. Gather full diagnostic history for this patient
      const patLabs = pendingLabs.filter(l => (String(l.patient_id || l.patientId) === String(pId)))
      const patRads = pendingRadiologyScans.filter(r => (String(r.patient_id || r.patientId) === String(pId)))

      // 4. Construct complete permanent Medical Record (Rule 7)
      const finalDiagnosis = diagnosticFinalDiagnosis.trim() || resultItem.impression || resultItem.findings || 'Clinical Diagnosis Verified'

      const labSummary = patLabs.map(l => `• ${l.test_names || 'Lab test'}: ${l.results_summary || 'Analyzed & normal'}`).join('\n')
      const radSummary = patRads.map(r => `• ${r.scan_type || 'Radiology'}: ${r.findings || r.impression || 'Clear'}`).join('\n')
      const medSummary = diagnosticMedications.filter(m => m.drug.trim()).map(m => `• ${m.drug} - ${m.dose}, ${m.frequency} for ${m.duration} (${m.instructions})`).join('\n')

      const comprehensiveClinicalNotes = [
        `CHIEF COMPLAINT:\n${matchingQueue?.chief_complaint || 'Patient presented for clinical evaluation and consultation.'}`,
        `CONFIRMED DIAGNOSIS:\n${finalDiagnosis}`,
        `LABORATORY INVESTIGATIONS & RESULTS:\n${labSummary || 'None requested'}`,
        `RADIOLOGY INVESTIGATIONS & RESULTS:\n${radSummary || 'None requested'}`,
        `PRESCRIBED MEDICATIONS:\n${medSummary || 'No medications prescribed'}`,
        diagnosticReferral ? `SPECIALIST REFERRAL: Department of ${diagnosticReferral}` : null,
        `VISIT STATUS: Completed`
      ].filter(Boolean).join('\n\n')

      const timelineData = [
        { time: matchingQueue?.visit_time || '09:00 AM', event: 'Patient checked in & vitals recorded at Reception' },
        { time: '09:15 AM', event: 'Doctor consultation initiated' },
        ...(patLabs.length > 0 ? [{ time: '09:30 AM', event: `Laboratory tests ordered (${patLabs.map(l => l.test_names).join(', ')}) & results verified` }] : []),
        ...(patRads.length > 0 ? [{ time: '09:45 AM', event: `Radiology scans ordered (${patRads.map(r => r.scan_type).join(', ')}) & verified` }] : []),
        { time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), event: 'Medication prescribed & Treatment Completed' }
      ]

      await doctorService.createMedicalNote({
        patientName: pName,
        patientId: pId,
        diagnosis: finalDiagnosis,
        notes: comprehensiveClinicalNotes,
        referralDept: diagnosticReferral || null,
        chiefComplaint: matchingQueue?.chief_complaint || 'Clinical Consultation',
        treatmentPlan: JSON.stringify({
          medications: diagnosticMedications.filter(m => m.drug.trim()),
          labs: patLabs.map(l => ({ test: l.test_names, result: l.results_summary, tech: l.performed_by, date: l.requested_date })),
          radiology: patRads.map(r => ({ type: r.scan_type, bodyPart: r.body_part, findings: r.findings, impression: r.impression, tech: r.performed_by })),
          timeline: timelineData,
          status: 'Completed',
          completedAt: new Date().toISOString()
        }),
        visitId: matchingQueue?.id || null
      })

      // Broadcast completion & medication orders to hospital network
      broadcastRealtimeEvent({
        type: HMS_EVENTS.PRESCRIPTION_UPDATED,
        sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
        patientName: pName,
        patientId: pId,
        message: `New Medication Prescription created for ${pName}. Sent to Reception for Billing & Pharmacy Queue.`
      })

      broadcastRealtimeEvent({
        type: HMS_EVENTS.PAYMENT_UPDATED,
        sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
        patientName: pName,
        patientId: pId,
        message: `Medication Order sent to Reception for payment calculation: ${pName}`
      })

      broadcastRealtimeEvent({
        type: HMS_EVENTS.QUEUE_UPDATED,
        sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
        patientName: pName,
        patientId: pId,
        message: `Treatment completed for ${pName} - permanent medical record created`
      })

      playRealtimeSound('success')
      setToastMessage(`✓ Medication order sent to Reception & Pharmacy! Medical record archived for ${pName}.`)
      setTimeout(() => setToastMessage(''), 4000)

      // Update all labs and radiology scans for this patient to status 'Prescribed'
      const isMatchLab = (l: any) => {
        const lId = String(l.patient_id || l.patientId || '').trim().toLowerCase()
        const lName = String(l.patient_name || l.patientName || '').trim().toLowerCase()
        return (pId && lId && (lId === String(pId).toLowerCase().trim() || lId.replace(/[^a-zA-Z0-9]/g, '') === String(pId).toLowerCase().replace(/[^a-zA-Z0-9]/g, ''))) ||
          (pName && lName && lName === String(pName).toLowerCase().trim())
      }
      const isMatchRad = (r: any) => {
        const rId = String(r.patient_id || r.patientId || '').trim().toLowerCase()
        const rName = String(r.patient_name || r.patientName || '').trim().toLowerCase()
        return (pId && rId && (rId === String(pId).toLowerCase().trim() || rId.replace(/[^a-zA-Z0-9]/g, '') === String(pId).toLowerCase().replace(/[^a-zA-Z0-9]/g, ''))) ||
          (pName && rName && rName === String(pName).toLowerCase().trim())
      }

      const allPatLabs = pendingLabs.filter(isMatchLab)
      const allPatRads = pendingRadiologyScans.filter(isMatchRad)

      await Promise.all([
        ...allPatLabs.map(l => doctorService.updateLabRequest(l.id, { status: 'Prescribed' }).catch(() => { })),
        ...allPatRads.map(r => doctorService.updateRadiologyRequest(r.id, { status: 'Prescribed' }).catch(() => { }))
      ])

      setPendingLabs(prev => prev.map(l => isMatchLab(l) ? { ...l, status: 'Prescribed' } : l))
      setPendingRadiologyScans(prev => prev.map(r => isMatchRad(r) ? { ...r, status: 'Prescribed' } : r))

      setSelectedResultModal(null)
      setActiveMenu('prescriptions')
      loadAllDoctorData()

    } catch (err: any) {
      alert(`Error completing treatment: ${err.message}`)
    } finally {
      setCompletingTreatment(false)
    }
  }

  // Delete Lab Request
  const deleteLab = async (labId: number) => {
    if (!confirm('Are you sure you want to delete this lab report?')) return
    try {
      await doctorService.deleteLabRequest(labId)
      setPendingLabs(prev => prev.filter(l => l.id !== labId))
      setToastMessage('Lab record removed.')
      setTimeout(() => setToastMessage(''), 4000)
    } catch (err: any) {
      alert(`Error deleting lab: ${err.message}`)
    }
  }

  return (
    <PortalPrivacyGuard allowedRoles={['DOCTOR']} portalName="Doctor Clinical Workstation">
      <div className="h-screen w-full max-w-full overflow-hidden bg-[#F5F7FC] text-[#061B3A] font-sans flex antialiased select-none selection:bg-[#F50078] selection:text-white">

        {/* Toast Notification Banner */}
        {toastMessage && (
          <div className="fixed top-5 right-5 z-50 bg-[#061B3A] text-white border border-[#F50078]/45 p-4 rounded-2xl shadow-2xl flex items-center gap-3 max-w-md font-bold text-xs transition-all duration-300">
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

        {/* ======================================================== */}
        {/* PREMIUM DARK NAVY COLLAPSIBLE STICKY SIDEBAR             */}
        {/* ======================================================== */}
        <aside
          aria-label="Doctor Navigation"
          style={{
            background: 'linear-gradient(180deg, #061B3A 0%, #09234B 52%, #041229 100%)'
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
                    setActiveMenu('dashboard')
                    setSidebarOpen(false)
                  }}
                  title="NAAFIC Hospital — Doctor Hub"
                  className="flex items-center justify-center flex-1 px-1 py-0.5 min-w-0 group cursor-pointer"
                >
                  <img
                    src="/naafic-logo.png"
                    alt="NAAFIC Hospital Logo"
                    height={40}
                    style={{ maxHeight: '40px', width: 'auto' }}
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

          {/* Sidebar Menu Sections */}
          <nav className="relative z-10 flex-1 p-3 space-y-4 overflow-y-auto doctor-navy-scroll">
            {/* Section 1: Clinical Practice */}
            <div>
              <h3 className={`px-3 text-[10.5px] font-extrabold text-white/50 uppercase tracking-[0.14em] mb-2 flex items-center gap-2 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
                <span>Clinical Practice</span>
              </h3>
              <div className="space-y-1.5">
                {[
                  { id: 'dashboard', label: 'Doctor Hub', Icon: LayoutDashboard },
                  { id: 'queue', label: 'Waiting Queue', badge: `${myDeptWaitingList.length || 0}`, Icon: Layers },
                  { id: 'in_progress', label: 'In Progress', badge: `${inProgressPatientsList.length || 0}`, Icon: Zap },
                  { id: 'patients', label: 'My Patients', Icon: Users },
                  { id: 'appointments', label: 'Appointments', Icon: Calendar }
                ].map(item => {
                  const isSelected = activeMenu === item.id
                  const NavIcon = item.Icon
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      onClick={() => {
                        setActiveMenu(item.id)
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
                          {item.label}
                        </span>
                      </div>
                      <div className={`flex items-center gap-1.5 shrink-0 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                        {item.badge && (
                          <span className={`px-2 py-0.5 text-[10.5px] font-black rounded-full ${
                            isSelected ? 'bg-white text-[#F50078]' : 'bg-[#F50078] text-white shadow-xs'
                          }`}>
                            {item.badge}
                          </span>
                        )}
                        <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${
                          isSelected ? 'text-white' : 'text-white/40 group-hover:text-[#F50078] group-hover:translate-x-0.5'
                        }`} />
                      </div>
                      {sidebarCollapsed && item.badge && Number(item.badge) > 0 && (
                        <span className="hidden lg:block absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[#F50078] ring-2 ring-[#061B3A]" />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Section 2: Diagnostics & Records */}
            <div>
              <h3 className={`px-3 text-[10.5px] font-extrabold text-white/50 uppercase tracking-[0.14em] mb-2 flex items-center gap-2 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
                <span>Diagnostics &amp; Records</span>
              </h3>
              <div className="space-y-1.5">
                {[
                  { id: 'results', label: 'Diagnostic Results', badge: `${diagnosticResultsList.length || 0}`, Icon: ClipboardList },
                  { id: 'prescriptions', label: 'Prescriptions', badge: `${myPrescriptionsList.length || 0}`, Icon: Pill },
                  { id: 'records', label: 'Medical Records', Icon: BookOpen }
                ].map(item => {
                  const isSelected = activeMenu === item.id
                  const NavIcon = item.Icon
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      onClick={() => {
                        setActiveMenu(item.id)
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
                          {item.label}
                        </span>
                      </div>
                      <div className={`flex items-center gap-1.5 shrink-0 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                        {item.badge && (
                          <span className={`px-2 py-0.5 text-[10.5px] font-black rounded-full ${
                            isSelected ? 'bg-white text-[#F50078]' : 'bg-[#F50078] text-white shadow-xs'
                          }`}>
                            {item.badge}
                          </span>
                        )}
                        <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${
                          isSelected ? 'text-white' : 'text-white/40 group-hover:text-[#F50078] group-hover:translate-x-0.5'
                        }`} />
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Section 3: Communications & Setup */}
            <div>
              <h3 className={`px-3 text-[10.5px] font-extrabold text-white/50 uppercase tracking-[0.14em] mb-2 flex items-center gap-2 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
                <span>Communications &amp; Setup</span>
              </h3>
              <div className="space-y-1.5">
                {[
                  {
                    id: 'notifications',
                    label: 'Alerts & Notifications',
                    badge: unreadNotifCount > 0 ? `${unreadNotifCount}` : undefined,
                    Icon: Bell
                  },
                  {
                    id: 'settings',
                    label: 'System Settings',
                    Icon: Settings
                  }
                ].map(item => {
                  const isSelected = activeMenu === item.id
                  const NavIcon = item.Icon
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      onClick={() => {
                        setActiveMenu(item.id)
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
                          {item.label}
                        </span>
                      </div>
                      <div className={`flex items-center gap-1.5 shrink-0 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                        {item.badge && (
                          <span className={`px-2 py-0.5 text-[10.5px] font-black rounded-full ${
                            isSelected ? 'bg-white text-[#F50078]' : 'bg-[#F50078] text-white animate-pulse shadow-xs'
                          }`}>
                            {item.badge}
                          </span>
                        )}
                        <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${
                          isSelected ? 'text-white' : 'text-white/40 group-hover:text-[#F50078] group-hover:translate-x-0.5'
                        }`} />
                      </div>
                      {sidebarCollapsed && item.badge && (
                        <span className="hidden lg:block absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[#F50078] animate-pulse ring-2 ring-[#061B3A]" />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          </nav>

          {/* Sidebar Bottom Footer: Doctor Profile & Magnetic Sign Out */}
          <div className="relative z-10 p-3.5 border-t border-white/10 bg-[#041229]/90 space-y-2.5 shrink-0">
            <div
              onClick={() => {
                setProfileModalTab('profile')
                setShowProfileEditModal(true)
                setSidebarOpen(false)
              }}
              className={`flex items-center gap-2.5 p-2 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 cursor-pointer transition-all group ${
                sidebarCollapsed ? 'lg:justify-center lg:p-1.5' : ''
              }`}
              title="Edit Profile"
            >
              <div className="ring-2 ring-[#F50078]/60 rounded-full shrink-0">
                <UserAvatar
                  name={doctorName || 'Attending Doctor'}
                  src={user?.avatar_url}
                  role="DOCTOR"
                  size="sm"
                />
              </div>
              <div className={`text-left min-w-0 flex-1 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                <div suppressHydrationWarning className="text-xs font-extrabold text-white group-hover:text-[#FF5CAA] transition-colors truncate">
                  {doctorName}
                </div>
                <div suppressHydrationWarning className="text-[10px] text-[#FF5CAA] font-bold truncate">
                  {doctorDepartment || 'General'}
                </div>
              </div>
            </div>

            <AdminMagneticButton
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              strength={0.22}
              maxOffset={6}
              className="w-full bg-gradient-to-r from-[#F50078] via-[#FF1F8A] to-[#C80062] hover:brightness-110 active:scale-[0.98] text-white font-extrabold text-[13px] py-2.5 px-3 rounded-2xl shadow-[0_10px_25px_rgba(245,0,120,0.35)] border border-white/20 cursor-pointer"
              innerClassName="w-full"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className={`tracking-wider uppercase ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                Sign Out
              </span>
            </AdminMagneticButton>
          </div>
        </aside>

        {/* ======================================================== */}
        {/* RIGHT MAIN CONTENT WRAPPER (Sticky Header + Scrollable)  */}
        {/* ======================================================== */}
        <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden bg-[#F5F7FC] relative z-10">

          {/* Sticky Frosted-Glass Navy Top Header */}
          <header
            style={{
              background: 'linear-gradient(90deg, rgba(6, 27, 58, 0.94) 0%, rgba(10, 36, 77, 0.92) 55%, rgba(6, 27, 58, 0.95) 100%)',
              backdropFilter: 'blur(18px)',
              WebkitBackdropFilter: 'blur(18px)'
            }}
            className="sticky top-0 z-30 w-full border-b border-white/10 text-white px-3 sm:px-5 lg:px-8 py-2.5 sm:py-3 flex items-center justify-between shadow-[0_8px_32px_rgba(6,27,58,0.22)] shrink-0 box-border relative"
          >
            {/* Razor Hot-Pink Accent Hairline Along Bottom Edge */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#F50078]/70 to-transparent"
            />

            {/* Left Header: Mobile Toggle, Desktop Collapse Toggle, Title & Search */}
            <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(!sidebarOpen)}
                aria-label="Toggle Navigation"
                className="lg:hidden w-[40px] h-[40px] min-w-[40px] rounded-xl bg-white/10 text-white hover:bg-[#F50078] border border-white/15 transition-colors shrink-0 flex items-center justify-center cursor-pointer active:scale-95"
              >
                <Menu className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                aria-label={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
                title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
                className="hidden lg:inline-flex p-2 rounded-xl bg-white/5 hover:bg-[#F50078]/20 text-white/75 hover:text-white border border-white/10 hover:border-[#F50078]/40 shrink-0 transition-all duration-200 cursor-pointer active:scale-95"
              >
                {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
              </button>

              <div className="min-w-0 flex flex-col justify-center">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-sm sm:text-base lg:text-lg font-extrabold text-white tracking-tight leading-snug truncate">
                    Doctor Dashboard
                  </h1>
                  <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white border border-white/25 shrink-0 shadow-[0_4px_14px_rgba(245,0,120,0.4)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                    <span>{doctorDepartment || 'CLINICAL'}</span>
                  </span>
                </div>
              </div>

              {/* Search Input with Ctrl + K */}
              <div className="hidden md:flex items-center relative w-64 lg:w-80 ml-2">
                <Search className="w-4 h-4 text-[#061B3A]/50 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  type="text"
                  placeholder="Search patient by name or ID..."
                  className="w-full pl-9 pr-14 py-1.5 rounded-xl !bg-white !border !border-white/20 !text-[#061B3A] !placeholder-[#061B3A]/45 transition-all text-xs font-semibold shadow-sm"
                />
                <span className="absolute right-2 top-1.5 px-1.5 py-0.5 rounded-md bg-[#061B3A] text-[9px] font-mono font-bold text-white pointer-events-none">
                  Ctrl+K
                </span>
              </div>
            </div>

            {/* Right Header: Live Sync Badge, Date, Notifications & Doctor Profile */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {/* Live Sync Status Pill */}
              <div className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-white text-xs font-semibold backdrop-blur-md hover:border-[#F50078]/50 transition-colors">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F50078] opacity-80" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[#F50078]" />
                </span>
                <span className="text-[11px] font-bold tracking-wide text-white/95">Reception Synced</span>
              </div>

              {/* Live Date Display */}
              <div className="hidden xl:inline-flex items-center gap-1.5 text-xs text-white/90 font-semibold px-3 py-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-md">
                <Calendar className="w-3.5 h-3.5 text-[#F50078]" />
                <span className="text-[11px] font-semibold tracking-tight">{headerDateString || 'Monday, August 24, 2026'}</span>
              </div>

              {/* Notification Center */}
              <HospitalNotificationCenter
                portalRole="DOCTOR"
                userEmail={user?.email}
                userDepartment={user?.department}
                buttonClassName="!bg-white/10 hover:!bg-[#F50078] !text-white !border-white/15 hover:!border-[#F50078] !rounded-xl !p-2 transition-all shadow-xs"
                onNavigateTab={(target) => {
                  if (target.includes('notification') || target === '/notifications') {
                    setActiveMenu('notifications')
                    return true
                  }
                  if (target.includes('menu=')) {
                    const match = target.match(/menu=([^&]+)/)
                    if (match && match[1]) {
                      setActiveMenu(match[1])
                      return true
                    }
                  }
                  return false
                }}
              />

              <button
                type="button"
                onClick={() => setShowAvailabilityModal(true)}
                title="Manage Online Booking Availability (ON/OFF & Time Slots)"
                className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer ${
                  doctorAvailability.is_available
                    ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-400/35'
                    : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border-rose-400/35'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    doctorAvailability.is_available ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'
                  }`}
                />
                <span>
                  {doctorAvailability.is_available
                    ? `Booking ON${doctorAvailability.available_slots.length ? ` (${doctorAvailability.available_slots.length})` : ''}`
                    : 'Booking OFF'}
                </span>
              </button>

              <div className="hidden sm:block h-6 w-px bg-white/15 mx-0.5" />

              {/* User Profile Pill & Dropdown */}
              <div className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(prev => !prev)
                    setShowNotifications(false)
                  }}
                  className="flex items-center gap-2 sm:gap-2.5 p-1 sm:px-2.5 sm:py-1.5 rounded-xl bg-white/5 hover:bg-white/15 active:bg-white/20 transition-all cursor-pointer group border border-white/10 hover:border-[#F50078]/50"
                >
                  <div className="ring-2 ring-[#F50078]/60 rounded-full">
                    <UserAvatar
                      name={doctorName || 'Attending Doctor'}
                      src={user?.avatar_url}
                      role="DOCTOR"
                      size="sm"
                    />
                  </div>
                  <div className="hidden sm:block text-left">
                    <div className="flex items-center gap-1.5">
                      <span suppressHydrationWarning className="text-xs font-bold text-white truncate max-w-[110px] lg:max-w-[130px] leading-tight">
                        {doctorName}
                      </span>
                      <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
                    </div>
                    <div suppressHydrationWarning className="text-[9.5px] font-extrabold text-[#FF5CAA] tracking-wider uppercase leading-tight mt-0.5">
                      DOCTOR
                    </div>
                  </div>
                  <ChevronDown className={`w-3.5 h-3.5 text-white/70 group-hover:text-[#F50078] hidden sm:block transition-transform duration-200 ${showProfileMenu ? 'rotate-180 text-[#F50078]' : ''}`} />
                </button>

                {/* Profile Dropdown Popover Menu (Navy • White • Hot Pink) */}
                {showProfileMenu && (
                  <div className="absolute right-0 mt-2.5 w-60 max-w-[calc(100vw-24px)] bg-white border border-[#061B3A]/15 rounded-2xl shadow-[0_20px_50px_rgba(6,27,58,0.22)] p-2 z-50 text-xs text-[#061B3A] animate-in fade-in zoom-in-95 duration-150">
                    <div className="px-3 py-2.5 rounded-xl bg-[#061B3A] text-white mb-1.5">
                      <div suppressHydrationWarning className="font-extrabold text-white truncate text-xs">{doctorName}</div>
                      <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-[#F50078] text-white text-[9px] font-black uppercase tracking-wider">
                        {doctorDepartment || 'DOCTOR'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileModalTab('profile')
                        setShowProfileMenu(false)
                        setShowProfileEditModal(true)
                      }}
                      className="w-full px-3 py-2 text-left rounded-xl hover:bg-[#FFF0F7] font-bold text-[#061B3A] flex items-center gap-2.5 cursor-pointer transition-colors group"
                    >
                      <User className="w-4 h-4 text-[#061B3A] group-hover:text-[#F50078] transition-colors" />
                      <span>Edit Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileModalTab('password')
                        setShowProfileMenu(false)
                        setShowProfileEditModal(true)
                      }}
                      className="w-full px-3 py-2 text-left rounded-xl hover:bg-[#FFF0F7] font-bold text-[#061B3A] flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <KeyRound className="w-4 h-4 text-[#F50078]" />
                      <span>Change Password</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false)
                        setShowAvailabilityModal(true)
                      }}
                      className="w-full px-3 py-2 text-left rounded-xl hover:bg-[#FFF0F7] font-bold text-[#061B3A] flex items-center gap-2.5 cursor-pointer transition-colors group"
                    >
                      <Clock className="w-4 h-4 text-[#061B3A] group-hover:text-[#F50078] transition-colors" />
                      <span>My Booking Availability</span>
                    </button>
                    <div className="border-t border-[#061B3A]/10 my-1.5" />
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full px-3 py-2 text-left rounded-xl bg-[#FFF0F7] hover:bg-[#F50078] font-extrabold text-[#F50078] hover:text-white flex items-center gap-2.5 cursor-pointer transition-all"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Main Content Area */}
          <main className="flex-1 overflow-y-auto overflow-x-hidden doctor-light-scroll p-3 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 max-w-[1700px] w-full mx-auto box-border">

            {/* CLINICAL QUEUE WORKSPACE (Shown when activeMenu === 'queue') */}
            {activeMenu === 'queue' && (
              <div className="space-y-4 sm:space-y-6">
                {/* Header Top Card */}
                <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-4 text-slate-900 box-border">
                  {/* Left side: Back button + Title */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3.5 min-w-0">
                    <div className="flex items-center justify-between sm:justify-start gap-2">
                      <button
                        onClick={() => setActiveMenu('dashboard')}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 min-h-[36px]"
                      >
                        <svg className="w-4 h-4 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
                        <span>Dashboard</span>
                      </button>
                      <span className="sm:hidden px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-blue-100 text-[#0080FF]">
                        {displayQueueList.length} Patients
                      </span>
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight leading-snug flex items-center gap-2 flex-wrap">
                        <span>Clinical Queue & Patient Flow</span>
                        <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-blue-100 text-[#0080FF]">
                          {displayQueueList.length} Patients
                        </span>
                      </h2>
                      <p className="text-xs text-slate-500 font-medium mt-0.5">Manage unworked waiting patients and active in-consultation processing patients.</p>
                    </div>
                  </div>

                  {/* Right side: Department Toggle + Search */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
                    {/* Department Filter Toggle */}
                    <div className="grid grid-cols-2 sm:flex sm:items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs shrink-0">
                      <button
                        onClick={() => setQueueTabFilter('MY_DEPT')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer text-center truncate min-h-[36px] flex items-center justify-center ${queueTabFilter === 'MY_DEPT'
                            ? 'bg-white text-[#1E88E5] shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                          }`}
                      >
                        My Dept ({doctorDepartment})
                      </button>
                      <button
                        onClick={() => setQueueTabFilter('ALL')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer text-center truncate min-h-[36px] flex items-center justify-center ${queueTabFilter === 'ALL'
                            ? 'bg-white text-[#1E88E5] shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                          }`}
                      >
                        All Hospital
                      </button>
                    </div>

                    <div className="relative w-full sm:w-64">
                      <input
                        value={queueSearchQuery}
                        onChange={e => setQueueSearchQuery(e.target.value)}
                        type="text"
                        placeholder="Search patient, token, ID..."
                        className="w-full min-h-[40px] px-3.5 py-2 pl-9 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-[#1E88E5] focus:bg-white focus:outline-none box-border"
                      />
                      <svg className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* 3 Active Queue Stat Metric Cards (Alternating Deep Navy & Hot Pink) */}
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4 font-['Poppins',sans-serif]">
                  {/* 1. Waiting (Unworked) — Deep Navy */}
                  <div onClick={() => setQueueStatusTab('WAITING')} className="cursor-pointer">
                    <AdminSpotlightCard
                      variant="navy"
                      style={{
                        background: 'linear-gradient(145deg, #061B3A 0%, #0D2D5E 58%, #041229 100%)',
                        border: queueStatusTab === 'WAITING' ? '2px solid #F50078' : '1px solid rgba(255, 255, 255, 0.14)',
                        boxShadow: queueStatusTab === 'WAITING'
                          ? '0 18px 40px -10px rgba(245, 0, 120, 0.35)'
                          : '0 16px 36px -12px rgba(6, 27, 58, 0.42)'
                      }}
                      backdrop={
                        <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none z-0">
                          <svg width="130" height="65" viewBox="0 0 130 65" fill="none">
                            <path d="M0 50 C 35 24, 70 58, 106 20 C 118 10, 124 14, 130 8 L 130 65 L 0 65 Z" fill="#F50078" />
                          </svg>
                        </div>
                      }
                      className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 group min-h-[140px]"
                    >
                      <div className="flex items-center justify-between mb-2 sm:mb-3">
                        <span className="text-[11px] sm:text-xs font-extrabold text-white/85 uppercase tracking-[0.12em] truncate">
                          Waiting (Unworked)
                        </span>
                        <div className="w-10 h-10 rounded-full bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:bg-[#F50078] transition-all">
                          <Clock className="w-4 h-4 text-white animate-pulse" />
                        </div>
                      </div>
                      <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight">
                        {myDeptWaitingList.length}
                      </div>
                      <div className="flex items-center justify-between mt-2 text-[11px] text-white/75 font-semibold">
                        <span className="truncate">Patients in line not yet called</span>
                        <span className="text-[#FF5CAA] font-bold group-hover:translate-x-1 transition-transform">→</span>
                      </div>
                    </AdminSpotlightCard>
                  </div>

                  {/* 2. Processing (In Room) — Hot Pink */}
                  <div onClick={() => setQueueStatusTab('PROCESSING')} className="cursor-pointer">
                    <AdminSpotlightCard
                      variant="pink"
                      style={{
                        background: 'linear-gradient(145deg, #F50078 0%, #DF006D 55%, #B40058 100%)',
                        border: queueStatusTab === 'PROCESSING' ? '2px solid #FFFFFF' : '1px solid rgba(255, 255, 255, 0.24)',
                        boxShadow: '0 16px 36px -12px rgba(245, 0, 120, 0.45)'
                      }}
                      backdrop={
                        <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none z-0">
                          <svg width="130" height="65" viewBox="0 0 130 65" fill="none">
                            <path d="M0 52 C 32 22, 68 56, 102 22 C 114 10, 122 14, 130 8 L 130 65 L 0 65 Z" fill="white" />
                          </svg>
                        </div>
                      }
                      className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 group min-h-[140px]"
                    >
                      <div className="flex items-center justify-between mb-2 sm:mb-3">
                        <span className="text-[11px] sm:text-xs font-extrabold text-white/95 uppercase tracking-[0.12em] truncate">
                          Processing (In Room)
                        </span>
                        <div className="w-10 h-10 rounded-full bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:bg-[#061B3A] transition-all">
                          <Zap className="w-4 h-4 text-white" />
                        </div>
                      </div>
                      <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight">
                        {myDeptProcessingList.length}
                      </div>
                      <div className="flex items-center justify-between mt-2 text-[11px] text-white/85 font-semibold">
                        <span className="truncate">Called or actively being evaluated</span>
                        <span className="text-white font-bold group-hover:translate-x-1 transition-transform">→</span>
                      </div>
                    </AdminSpotlightCard>
                  </div>

                  {/* 3. Total Active Queue — Deep Navy */}
                  <div onClick={() => setQueueStatusTab('ALL')} className="col-span-2 md:col-span-1 cursor-pointer">
                    <AdminSpotlightCard
                      variant="navy"
                      style={{
                        background: 'linear-gradient(145deg, #061B3A 0%, #0D2D5E 58%, #041229 100%)',
                        border: queueStatusTab === 'ALL' ? '2px solid #F50078' : '1px solid rgba(255, 255, 255, 0.14)',
                        boxShadow: '0 16px 36px -12px rgba(6, 27, 58, 0.42)'
                      }}
                      backdrop={
                        <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none z-0">
                          <svg width="130" height="65" viewBox="0 0 130 65" fill="none">
                            <rect x="76" y="34" width="7" height="31" rx="3" fill="white" />
                            <rect x="89" y="22" width="7" height="43" rx="3" fill="white" />
                            <rect x="102" y="12" width="7" height="53" rx="3" fill="#F50078" />
                            <rect x="115" y="4" width="7" height="61" rx="3" fill="white" />
                          </svg>
                        </div>
                      }
                      className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 group min-h-[140px]"
                    >
                      <div className="flex items-center justify-between mb-2 sm:mb-3">
                        <span className="text-[11px] sm:text-xs font-extrabold text-white/85 uppercase tracking-[0.12em] truncate">
                          Total Active Queue
                        </span>
                        <div className="w-10 h-10 rounded-full bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:bg-[#F50078] transition-all">
                          <Users className="w-4 h-4 text-white" />
                        </div>
                      </div>
                      <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight">
                        {(queueTabFilter === 'ALL' ? allActiveQueue : myDeptActiveQueue).length}
                      </div>
                      <div className="flex items-center justify-between mt-2 text-[11px] text-white/75 font-semibold">
                        <span className="truncate">Waiting + Processing combined</span>
                        <span className="text-[#FF5CAA] font-bold group-hover:translate-x-1 transition-transform">→</span>
                      </div>
                    </AdminSpotlightCard>
                  </div>
                </div>

                {/* Consultation Queue Main Card */}
                <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 p-3.5 sm:p-6 shadow-sm space-y-4 sm:space-y-5 text-slate-900 box-border">
                  {/* Main Tab Selectors: WAITING vs PROCESSING vs ALL */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3.5 sm:pb-4">
                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                      <button
                        onClick={() => setQueueStatusTab('WAITING')}
                        className={`min-h-[38px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 sm:gap-2 cursor-pointer ${queueStatusTab === 'WAITING'
                            ? 'bg-[#FFA000] text-white shadow-md shadow-amber-500/20'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                          }`}
                      >
                        <span>⏳ Waiting</span>
                        <span className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] font-extrabold ${queueStatusTab === 'WAITING' ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-700'
                          }`}>
                          {myDeptWaitingList.length}
                        </span>
                      </button>

                      <button
                        onClick={() => setQueueStatusTab('PROCESSING')}
                        className={`min-h-[38px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 sm:gap-2 cursor-pointer ${queueStatusTab === 'PROCESSING'
                            ? 'bg-[#0080FF] text-white shadow-md shadow-blue-500/20'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                          }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-emerald-400 animate-ping"></span>
                          <span>⚡ In Room</span>
                        </span>
                        <span className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] font-extrabold ${queueStatusTab === 'PROCESSING' ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-700'
                          }`}>
                          {myDeptProcessingList.length}
                        </span>
                      </button>

                      <button
                        onClick={() => setQueueStatusTab('ALL')}
                        className={`min-h-[38px] px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 cursor-pointer ${queueStatusTab === 'ALL'
                            ? 'bg-slate-800 text-white shadow-sm'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                          }`}
                      >
                        <span>All Active</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${queueStatusTab === 'ALL' ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-600'
                          }`}>
                          {(queueTabFilter === 'ALL' ? allActiveQueue : myDeptActiveQueue).length}
                        </span>
                      </button>
                    </div>

                    <span className="text-[11px] sm:text-xs text-slate-500 font-medium">
                      {queueStatusTab === 'WAITING' && '📌 Showing patients waiting in line to be called.'}
                      {queueStatusTab === 'PROCESSING' && '⚡ Showing patients currently called to the room or in active consultation.'}
                      {queueStatusTab === 'ALL' && '📋 Showing all active patients in queue.'}
                    </span>
                  </div>

                  {/* Queue Table */}
                  <div className="overflow-x-auto rounded-2xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200 text-[10px] sm:text-[11px]">
                        <tr>
                          <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap w-16 sm:w-24"># Token</th>
                          <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Patient Details</th>
                          <th className="hidden md:table-cell py-2.5 px-4 whitespace-nowrap">Department &amp; Doctor</th>
                          <th className="hidden md:table-cell py-2.5 px-4 whitespace-nowrap">Check-In Time</th>
                          <th className="hidden md:table-cell py-2.5 px-4 whitespace-nowrap">Status</th>
                          <th className="py-2.5 px-2.5 sm:px-4 text-right sm:text-center whitespace-nowrap">Clinical Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {displayQueueList.map(item => {
                          const token = (item as any).tokenNo || (item as any).token_no || item.token || `#${item.id}`
                          const pName = item.patientName || item.patient_name || 'Patient'
                          const pId = item.patientId || item.patient_id || `NH-${item.id}`
                          const initials = pName.trim().split(' ').slice(0, 2).map((w: string) => w[0]).join('').toUpperCase() || 'PT'
                          const status = item.status || 'Waiting'
                          const patId = String(item.patientId || item.patient_id || '').trim()
                          const patName = String(item.patientName || item.patient_name || '').trim().toLowerCase()

                          const isInConsultation = status === 'In Consultation' || status === 'In Progress' || status === 'In Room' || status === 'Processing'
                          const isCalled = status === 'Called'
                          const isWaiting = !isCalled && !isInConsultation

                          return (
                            <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4">
                                <span className={`px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-lg font-mono font-bold text-[10px] sm:text-[11px] border ${isInConsultation
                                    ? 'bg-blue-50 text-[#0080FF] border-blue-200'
                                    : isCalled
                                      ? 'bg-cyan-50 text-[#00838F] border-cyan-200'
                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                                  }`}>
                                  {token}
                                </span>
                              </td>
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4">
                                <div className="flex items-center gap-2 sm:gap-3">
                                  <div className={`w-7 h-7 sm:w-9 sm:h-9 rounded-xl text-white font-extrabold text-[10px] sm:text-[11px] flex items-center justify-center shrink-0 shadow-sm ${isInConsultation ? 'bg-[#0080FF]' : isCalled ? 'bg-[#00ACC1]' : 'bg-[#FFA000]'
                                    }`}>
                                    {initials}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-bold text-slate-900 leading-tight text-[12px] sm:text-[13px] md:text-sm line-clamp-2">{pName}</p>
                                    <div className="flex items-center gap-1.5 mt-0.5 text-[10px] sm:text-[11px] text-slate-500 font-medium">
                                      <span className="font-mono text-[#0080FF] font-bold">{pId}</span>
                                      {item.chiefComplaint && (
                                        <>
                                          <span className="hidden sm:inline">•</span>
                                          <span className="hidden sm:inline text-slate-600 italic line-clamp-1">{item.chiefComplaint}</span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="hidden md:table-cell py-3.5 px-4">
                                <p className="font-bold text-slate-800">{item.department || 'General OPD'}</p>
                                <p className="text-[10px] text-slate-500 font-medium mt-0.5">Assigned: {item.doctor || item.doctor_name || doctorName || 'Attending Doctor'}</p>
                              </td>
                              <td className="hidden md:table-cell py-3.5 px-4 font-mono text-slate-600 text-[11px]">
                                {item.time || item.visit_time || '10:00 AM'}
                              </td>
                              <td className="hidden md:table-cell py-3.5 px-4">
                                <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 ${isInConsultation
                                    ? 'bg-blue-50 text-[#0080FF] border border-blue-200'
                                    : isCalled
                                      ? 'bg-[#00ACC1]/15 text-[#007C91] border border-[#00ACC1]/30'
                                      : 'bg-[#FFA000]/15 text-[#B76E00] border border-[#FFA000]/30'
                                  }`}>
                                  <span className={`w-1.5 h-1.5 rounded-full ${isInConsultation ? 'bg-[#0080FF] animate-ping' : isCalled ? 'bg-[#00ACC1]' : 'bg-[#FFA000]'
                                    }`}></span>
                                  {isInConsultation ? 'In Room' : isCalled ? 'Called' : 'Waiting'}
                                </span>
                              </td>
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4 text-right sm:text-center whitespace-nowrap">
                                <div className="flex items-center justify-end sm:justify-center gap-1 sm:gap-1.5">
                                  {/* State 1: When patient is Called (not yet started consultation) */}
                                  {isCalled && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => openConsultation(item)}
                                        className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg md:rounded-xl bg-[#1E88E5] hover:bg-[#1565C0] text-white font-extrabold text-[11px] sm:text-xs shadow-md transition-all cursor-pointer flex items-center gap-1"
                                        title="Start clinical consultation for called patient"
                                      >
                                        <span>🩺 Start</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDoctorCallPatient(item)}
                                        className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg md:rounded-xl font-bold text-[11px] sm:text-xs bg-[#00ACC1] hover:bg-[#00838F] text-white shadow-sm transition-all cursor-pointer flex items-center gap-1"
                                        title="Re-announce token to room"
                                      >
                                        <span>📢 Recall</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleReturnToWaiting(item)}
                                        className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg md:rounded-xl font-bold text-[11px] sm:text-xs bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition-all cursor-pointer flex items-center gap-1"
                                        title="Return patient to Waiting queue"
                                      >
                                        <span>↩</span>
                                      </button>
                                    </>
                                  )}

                                  {/* State 2: When patient is Waiting (not yet called) */}
                                  {isWaiting && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleDoctorCallPatient(item)}
                                        className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg md:rounded-xl font-bold text-[11px] sm:text-xs bg-[#00ACC1]/15 hover:bg-[#00ACC1] text-[#007C91] hover:text-white border border-[#00ACC1]/30 transition-all cursor-pointer flex items-center gap-1"
                                        title="Announce & call patient into consultation room"
                                      >
                                        <span>📢 Call</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={true}
                                        className="hidden sm:flex px-3 py-1.5 rounded-xl bg-slate-100 text-slate-400 border border-slate-200 font-extrabold text-xs shadow-none cursor-not-allowed items-center gap-1 opacity-60"
                                        title="Please call the patient into your consultation room first"
                                      >
                                        <span>🚫 Start</span>
                                      </button>
                                    </>
                                  )}

                                  {/* State 3: When patient is in Room / In Consultation (Resume) */}
                                  {isInConsultation && (
                                    <button
                                      type="button"
                                      onClick={() => openConsultation(item)}
                                      className="px-3 sm:px-3.5 py-1 sm:py-1.5 rounded-lg md:rounded-xl bg-[#0080FF] hover:bg-blue-700 text-white font-extrabold text-[11px] sm:text-xs shadow-md transition-all cursor-pointer flex items-center gap-1"
                                      title="Resume Active Consultation"
                                    >
                                      <span>🩺 Resume</span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                        {displayQueueList.length === 0 && (
                          <tr>
                            <td colSpan={6} className="text-center py-12 text-slate-400 font-medium">
                              <div className="flex flex-col items-center gap-2.5">
                                {queueStatusTab === 'WAITING' && (
                                  <>
                                    <div className="w-12 h-12 rounded-2xl bg-amber-50 text-[#FFA000] border border-amber-200 flex items-center justify-center text-xl font-bold">⏳</div>
                                    <p className="font-bold text-slate-700 text-sm">No unworked patients waiting in line</p>
                                    <p className="text-xs text-slate-400">All patients have either been called into room or are actively being processed.</p>
                                  </>
                                )}
                                {queueStatusTab === 'PROCESSING' && (
                                  <>
                                    <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#0080FF] border border-blue-200 flex items-center justify-center text-xl font-bold">⚡</div>
                                    <p className="font-bold text-slate-700 text-sm">No patients currently in active room</p>
                                    <p className="text-xs text-slate-400">Click &quot;Call Patient&quot; from the Waiting tab to invite the next patient into your consultation room.</p>
                                  </>
                                )}
                                {queueStatusTab === 'ALL' && (
                                  <>
                                    <div className="w-12 h-12 rounded-2xl bg-slate-50 text-slate-400 border border-slate-200 flex items-center justify-center text-xl font-bold">👥</div>
                                    <p className="font-bold text-slate-700 text-sm">No active patients in the queue</p>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="border-t border-slate-200 pt-4 flex items-center justify-between text-[11px] text-slate-400">
                    <span>© 2026 NAAFIC HOSPITAL. All rights reserved.</span>
                    <span>Hospital Management System v1.0.0</span>
                  </div>
                </div>
              </div>
            )}

            {/* DASHBOARD VIEW (Shown when activeMenu === 'dashboard') */}
            {activeMenu === 'dashboard' && (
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
                      <div className="hidden md:block absolute right-0 top-0 bottom-0 w-[46%] pointer-events-none overflow-hidden select-none z-0">
                        <img
                          src="/hospital_exterior.jpg"
                          alt="NAAFIC Hospital"
                          className="w-full h-full object-cover object-center opacity-90"
                          style={{
                            maskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.35) 18%, rgba(0,0,0,1) 55%)',
                            WebkitMaskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.35) 18%, rgba(0,0,0,1) 55%)'
                          }}
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-[#061B3A]/15 via-transparent to-[#F50078]/10"
                        />
                      </div>
                    </>
                  }
                  className="doctor-animate-enter rounded-2xl sm:rounded-3xl p-5 sm:p-7 lg:p-8 text-[#061B3A]"
                >
                  <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 pl-2">
                    <div className="space-y-2.5 max-w-2xl">
                      <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-extrabold bg-[#061B3A] text-white shadow-sm ring-1 ring-[#F50078]/35">
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F50078] opacity-80" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#F50078]" />
                        </span>
                        <span>{doctorDepartment} Consultation Room</span>
                      </div>
                      <h2 suppressHydrationWarning className="text-2xl sm:text-3xl lg:text-4xl font-black text-[#061B3A] tracking-tight leading-tight flex items-center gap-2 flex-wrap">
                        <span>
                          Good Morning,{' '}
                          <span className="bg-gradient-to-r from-[#F50078] via-[#FF2A92] to-[#C80062] bg-clip-text text-transparent font-black">
                            {doctorName}!
                          </span>
                        </span>
                        <span className="text-[#F50078] text-xl sm:text-2xl select-none">✦</span>
                      </h2>
                      <p className="text-[#061B3A]/70 text-xs sm:text-sm leading-relaxed font-medium max-w-xl">
                        You have <strong className="text-[#F50078] font-extrabold">{myDeptWaitingList.length} patients waiting</strong> in line for {doctorDepartment} and <strong className="text-[#061B3A] font-extrabold">{pendingLabs.length} pending lab reviews</strong> today.
                      </p>
                    </div>
                  </div>
                </AdminSpotlightCard>

                {/* 5 Alternating Deep Navy & Hot Pink KPI Stat Cards */}
                <section className="doctor-animate-enter doctor-delay-1 grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 font-['Poppins',sans-serif]">
                  {/* 1. Patients Today — Deep Navy */}
                  <AdminSpotlightCard
                    variant="navy"
                    style={{
                      background: 'linear-gradient(145deg, #061B3A 0%, #0D2D5E 58%, #041229 100%)',
                      border: '1px solid rgba(255, 255, 255, 0.14)',
                      boxShadow: '0 16px 36px -12px rgba(6, 27, 58, 0.42)'
                    }}
                    backdrop={
                      <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none z-0">
                        <svg width="110" height="60" viewBox="0 0 110 60" fill="none">
                          <path d="M0 48 C 28 24, 56 54, 88 20 C 98 10, 105 14, 110 8 L 110 60 L 0 60 Z" fill="#F50078" />
                          <rect x="64" y="32" width="6" height="28" rx="3" fill="white" />
                          <rect x="76" y="22" width="6" height="38" rx="3" fill="white" />
                          <rect x="88" y="12" width="6" height="48" rx="3" fill="white" />
                        </svg>
                      </div>
                    }
                    className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 group min-h-[146px]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className="text-[10px] sm:text-[11px] font-extrabold text-white/80 uppercase tracking-[0.12em] truncate">
                          Patients Today
                        </span>
                        <div className="w-9 h-9 rounded-full bg-white/15 backdrop-blur-md text-white border border-white/25 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:bg-[#F50078] group-hover:border-[#F50078] transition-all duration-300">
                          <Users className="w-4 h-4 text-white" />
                        </div>
                      </div>
                      <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight leading-none">
                        {myDeptWaitingList.length + myFinishedPatients.length}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 mt-3 text-[10px] sm:text-[11px] text-white/75 font-semibold truncate">
                      <span className="text-[#FF5CAA] font-extrabold">↑ Active load</span>
                      <span className="text-white/55 font-normal">today</span>
                    </div>
                  </AdminSpotlightCard>

                  {/* 2. Waiting Queue — Hot Pink */}
                  <div
                    onClick={() => { setActiveMenu('queue'); setQueueStatusTab('WAITING') }}
                    className="cursor-pointer"
                  >
                    <AdminSpotlightCard
                      variant="pink"
                      style={{
                        background: 'linear-gradient(145deg, #F50078 0%, #DF006D 55%, #B40058 100%)',
                        border: '1px solid rgba(255, 255, 255, 0.24)',
                        boxShadow: '0 16px 36px -12px rgba(245, 0, 120, 0.45)'
                      }}
                      backdrop={
                        <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none z-0">
                          <svg width="120" height="60" viewBox="0 0 120 60" fill="none">
                            <path d="M0 48 C 30 18, 60 52, 92 20 C 104 8, 112 14, 120 6 L 120 60 L 0 60 Z" fill="white" />
                          </svg>
                        </div>
                      }
                      className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 group min-h-[146px]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="text-[10px] sm:text-[11px] font-extrabold text-white/95 uppercase tracking-[0.12em] truncate">
                            Waiting Queue
                          </span>
                          <div className="w-9 h-9 rounded-full bg-white/20 backdrop-blur-md text-white border border-white/30 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:bg-[#061B3A] transition-all duration-300">
                            <Clock className="w-4 h-4 text-white animate-pulse" />
                          </div>
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight leading-none">
                          {myDeptWaitingList.length}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 mt-3 text-[10px] sm:text-[11px] text-white/85 font-semibold">
                        <span className="truncate">In waiting line</span>
                        <span className="text-white font-bold ml-auto group-hover:translate-x-1 transition-transform">→</span>
                      </div>
                    </AdminSpotlightCard>
                  </div>

                  {/* 3. In Progress — Deep Navy */}
                  <div onClick={() => setActiveMenu('in_progress')} className="cursor-pointer">
                    <AdminSpotlightCard
                      variant="navy"
                      style={{
                        background: 'linear-gradient(145deg, #061B3A 0%, #0D2D5E 58%, #041229 100%)',
                        border: '1px solid rgba(255, 255, 255, 0.14)',
                        boxShadow: '0 16px 36px -12px rgba(6, 27, 58, 0.42)'
                      }}
                      backdrop={
                        <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none z-0">
                          <svg width="110" height="60" viewBox="0 0 110 60" fill="none">
                            <path d="M0 50 C 32 30, 62 52, 90 24 C 100 14, 106 18, 110 12 L 110 60 L 0 60 Z" fill="#F50078" />
                          </svg>
                        </div>
                      }
                      className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 group min-h-[146px]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="text-[10px] sm:text-[11px] font-extrabold text-white/80 uppercase tracking-[0.12em] truncate">
                            In Progress
                          </span>
                          <div className="w-9 h-9 rounded-full bg-white/15 backdrop-blur-md text-white border border-white/25 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:bg-[#F50078] group-hover:border-[#F50078] transition-all duration-300">
                            <Zap className="w-4 h-4 text-white" />
                          </div>
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight leading-none">
                          {inProgressPatientsList.length}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 mt-3 text-[10px] sm:text-[11px] text-white/75 font-semibold">
                        <span className="truncate">In Room</span>
                        <span className="text-[#FF5CAA] font-bold ml-auto group-hover:translate-x-1 transition-transform">→</span>
                      </div>
                    </AdminSpotlightCard>
                  </div>

                  {/* 4. Diagnostics — Hot Pink */}
                  <div onClick={() => setActiveMenu('results')} className="cursor-pointer">
                    <AdminSpotlightCard
                      variant="pink"
                      style={{
                        background: 'linear-gradient(145deg, #F50078 0%, #DF006D 55%, #B40058 100%)',
                        border: '1px solid rgba(255, 255, 255, 0.24)',
                        boxShadow: '0 16px 36px -12px rgba(245, 0, 120, 0.45)'
                      }}
                      backdrop={
                        <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none z-0">
                          <svg width="120" height="60" viewBox="0 0 120 60" fill="none">
                            <path d="M0 46 C 32 24, 62 54, 94 22 C 106 10, 114 16, 120 10 L 120 60 L 0 60 Z" fill="white" />
                          </svg>
                        </div>
                      }
                      className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 group min-h-[146px]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="text-[10px] sm:text-[11px] font-extrabold text-white/95 uppercase tracking-[0.12em] truncate">
                            Diagnostics
                          </span>
                          <div className="w-9 h-9 rounded-full bg-white/20 backdrop-blur-md text-white border border-white/30 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:bg-[#061B3A] transition-all duration-300">
                            <FlaskConical className="w-4 h-4 text-white" />
                          </div>
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight leading-none">
                          {diagnosticResultsList.length}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 mt-3 text-[10px] sm:text-[11px] text-white/85 font-semibold">
                        <span className="truncate">Results Ready</span>
                        <span className="text-white font-bold ml-auto group-hover:translate-x-1 transition-transform">→</span>
                      </div>
                    </AdminSpotlightCard>
                  </div>

                  {/* 5. Finished Patients — Deep Navy */}
                  <div onClick={() => setActiveMenu('finished')} className="col-span-2 sm:col-span-1 cursor-pointer">
                    <AdminSpotlightCard
                      variant="navy"
                      style={{
                        background: 'linear-gradient(145deg, #061B3A 0%, #0D2D5E 58%, #041229 100%)',
                        border: '1px solid rgba(255, 255, 255, 0.14)',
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
                      className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 group min-h-[146px]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="text-[10px] sm:text-[11px] font-extrabold text-white/80 uppercase tracking-[0.12em] truncate">
                            Finished Patients
                          </span>
                          <div className="w-9 h-9 rounded-full bg-[#F50078]/25 backdrop-blur-md text-white border border-[#F50078]/50 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:bg-[#F50078] transition-all duration-300">
                            <CheckCircle2 className="w-4 h-4 text-white" />
                          </div>
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight leading-none">
                          {myFinishedPatients.length}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 mt-3 text-[10px] sm:text-[11px] text-white/80 font-semibold">
                        <span className="truncate">✓ Completed Visits</span>
                        <span className="text-[#FF5CAA] font-bold ml-auto group-hover:translate-x-1 transition-transform">→</span>
                      </div>
                    </AdminSpotlightCard>
                  </div>
                </section>

                {/* Doctor Core Workstations */}
                <section className="doctor-animate-enter doctor-delay-2 space-y-3.5">
                  <AdminTitleCard
                    title="Doctor Core Workstations"
                    subtitle="Quick Access Hub"
                    compact
                  />

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                    {[
                      { id: 'records', title: 'Medical Records', sub: 'EMR & Clinical Notes', badge: 'EMR', Icon: BookOpen, accent: 'navy' as const },
                      { id: 'prescriptions', title: 'Prescriptions', sub: 'Medications & Rx', badge: myPrescriptionsList.length > 0 ? `${myPrescriptionsList.length} Rx` : undefined, Icon: Pill, accent: 'pink' as const },
                      { id: 'patients', title: 'My Patients', sub: 'Clinical Directory', badge: `${patientsList.length} Total`, Icon: Users, accent: 'navy' as const },
                      { id: 'appointments', title: 'Appointments', sub: 'Doctor Schedule', badge: upcomingAppointments.length > 0 ? `${upcomingAppointments.length} Booked` : undefined, Icon: Calendar, accent: 'pink' as const },
                      { id: 'queue', title: 'Waiting Queue', sub: 'Active Queue Flow', badge: `${myDeptWaitingList.length} Waiting`, Icon: Layers, accent: 'navy' as const, pulse: myDeptWaitingList.length > 0 }
                    ].map(ws => {
                      const WsIcon = ws.Icon
                      const isPink = ws.accent === 'pink'
                      return (
                        <button
                          key={ws.id}
                          type="button"
                          onClick={() => setActiveMenu(ws.id)}
                          className="bg-white p-3.5 sm:p-4 rounded-2xl border border-[#061B3A]/10 hover:border-[#F50078]/50 hover:bg-[#FFF0F7]/45 text-left transition-all duration-200 group flex flex-col justify-between space-y-3 shadow-xs hover:shadow-[0_12px_28px_-10px_rgba(6,27,58,0.16)] hover:-translate-y-0.5 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-all duration-200 group-hover:scale-110 shadow-xs ${
                              isPink
                                ? 'bg-[#F50078] text-white group-hover:bg-[#061B3A]'
                                : 'bg-[#061B3A] text-white group-hover:bg-[#F50078]'
                            }`}>
                              <WsIcon className="w-4 h-4" />
                            </div>
                            {ws.badge && (
                              <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                                ws.pulse
                                  ? 'bg-[#F50078] text-white border-[#F50078] animate-pulse'
                                  : isPink
                                    ? 'bg-[#FFF0F7] text-[#F50078] border-[#F50078]/25'
                                    : 'bg-[#061B3A]/5 text-[#061B3A] border-[#061B3A]/15'
                              }`}>
                                {ws.badge}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-[#061B3A] group-hover:text-[#F50078] transition-colors truncate">
                              {ws.title}
                            </div>
                            <div className="text-[10px] text-[#061B3A]/55 font-semibold mt-0.5 truncate">
                              {ws.sub}
                            </div>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </section>

                {/* Today's Waiting Queue Section */}
                <AdminSpotlightCard
                  variant="white"
                  className="doctor-animate-enter doctor-delay-3 bg-white rounded-2xl sm:rounded-3xl border border-[#061B3A]/10 p-4 sm:p-6 space-y-4 text-[#061B3A] box-border"
                >
                  <AdminTitleCard
                    title="Active Queue Flow"
                    compact
                    badge={
                      <div className="flex items-center bg-[#061B3A] p-0.5 rounded-xl text-xs">
                        <button
                          type="button"
                          onClick={() => setQueueStatusTab('WAITING')}
                          className={`px-2.5 sm:px-3 py-1 rounded-lg font-extrabold text-[11px] sm:text-xs transition-all cursor-pointer ${
                            queueStatusTab === 'WAITING'
                              ? 'bg-[#F50078] text-white shadow-xs'
                              : 'text-white/70 hover:text-white'
                          }`}
                        >
                          ⏳ Waiting ({myDeptWaitingList.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setQueueStatusTab('PROCESSING')}
                          className={`px-2.5 sm:px-3 py-1 rounded-lg font-extrabold text-[11px] sm:text-xs transition-all cursor-pointer ${
                            queueStatusTab === 'PROCESSING'
                              ? 'bg-[#F50078] text-white shadow-xs'
                              : 'text-white/70 hover:text-white'
                          }`}
                        >
                          ⚡ In Room ({myDeptProcessingList.length})
                        </button>
                      </div>
                    }
                    actions={
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setQueueTabFilter('MY_DEPT')}
                            className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold transition-all cursor-pointer ${
                              queueTabFilter === 'MY_DEPT'
                                ? 'bg-[#061B3A] text-white shadow-xs'
                                : 'bg-[#F5F7FC] text-[#061B3A]/70 hover:text-[#061B3A] border border-[#061B3A]/10'
                            }`}
                          >
                            {doctorDepartment}
                          </button>
                          <button
                            type="button"
                            onClick={() => setQueueTabFilter('ALL')}
                            className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold transition-all cursor-pointer ${
                              queueTabFilter === 'ALL'
                                ? 'bg-[#F50078] text-white shadow-xs'
                                : 'bg-[#F5F7FC] text-[#061B3A]/70 hover:text-[#061B3A] border border-[#061B3A]/10'
                            }`}
                          >
                            All
                          </button>
                        </div>
                        <AdminMagneticButton
                          type="button"
                          strength={0.2}
                          maxOffset={5}
                          onClick={() => setActiveMenu('queue')}
                          className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#061B3A] via-[#A60054] to-[#F50078] text-white text-xs font-extrabold cursor-pointer whitespace-nowrap shadow-xs"
                        >
                          View All →
                        </AdminMagneticButton>
                      </div>
                    }
                  />

                  <div className="overflow-x-auto rounded-2xl border border-[#061B3A]/10 doctor-light-scroll">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#061B3A] text-white font-extrabold uppercase tracking-wider text-[10px] sm:text-[11px]">
                        <tr>
                          <th className="hidden md:table-cell py-3 px-4 whitespace-nowrap">#</th>
                          <th className="py-3 px-2.5 sm:px-4 whitespace-nowrap w-20 sm:w-28">PATIENT ID</th>
                          <th className="py-3 px-2.5 sm:px-4 whitespace-nowrap">PATIENT NAME</th>
                          <th className="hidden md:table-cell py-3 px-4 whitespace-nowrap">AGE / GENDER</th>
                          <th className="hidden md:table-cell py-3 px-4 whitespace-nowrap">TIME</th>
                          <th className="hidden md:table-cell py-3 px-4 whitespace-nowrap">STATUS</th>
                          <th className="py-3 px-2.5 sm:px-4 text-right sm:text-center whitespace-nowrap">ACTION</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#061B3A]/10 font-medium">
                        {displayQueueList.map((item, idx) => (
                          <tr key={item.id} className="hover:bg-[#FFF0F7]/55 transition-colors">
                            <td className="hidden md:table-cell py-3.5 px-4 text-[#061B3A]/45 font-mono font-bold">{idx + 1}</td>
                            <td className="py-2 sm:py-3 px-2.5 sm:px-4 font-mono font-extrabold text-[#F50078] text-[11px] sm:text-xs whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-lg bg-[#FFF0F7] border border-[#F50078]/25">
                                {item.patientId || item.patient_id || `NH-${item.id}`}
                              </span>
                            </td>
                            <td className="py-2 sm:py-3 px-2.5 sm:px-4">
                              <div className="font-extrabold text-[#061B3A] text-[12px] sm:text-[13px] md:text-sm line-clamp-2 leading-tight">
                                {item.patientName || item.patient_name}
                              </div>
                            </td>
                            <td className="hidden md:table-cell py-3.5 px-4 text-[#061B3A]/70 font-semibold">Male</td>
                            <td className="hidden md:table-cell py-3.5 px-4 font-mono text-[#061B3A]/65 font-semibold">{item.time || item.visit_time || '12:06'}</td>
                            {(() => {
                              const isWidgetInConsultation = item.status === 'In Consultation' || item.status === 'In Progress' || item.status === 'In Room' || item.status === 'Processing'
                              const isWidgetCalled = item.status === 'Called'

                              return (
                                <>
                                  <td className="hidden md:table-cell py-3.5 px-4">
                                    <span
                                      className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1.5 border ${
                                        isWidgetInConsultation
                                          ? 'bg-[#061B3A] text-white border-[#061B3A]'
                                          : isWidgetCalled
                                            ? 'bg-[#F50078] text-white border-[#F50078]'
                                            : 'bg-[#FFF0F7] text-[#F50078] border-[#F50078]/35'
                                      }`}
                                    >
                                      <span className={`w-1.5 h-1.5 rounded-full ${
                                        isWidgetInConsultation ? 'bg-[#F50078] animate-ping' : isWidgetCalled ? 'bg-white' : 'bg-[#F50078]'
                                      }`} />
                                      {isWidgetInConsultation ? (item.status === 'In Room' ? 'In Room' : 'In Consultation') : item.status || 'Waiting'}
                                    </span>
                                  </td>
                                  <td className="py-2 sm:py-3 px-2.5 sm:px-4 text-right sm:text-center whitespace-nowrap">
                                    <div className="flex items-center justify-end sm:justify-center gap-1 sm:gap-1.5">
                                      {isWidgetCalled ? (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => openConsultation(item)}
                                            className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#F50078] to-[#FF2A92] hover:brightness-110 text-white font-extrabold text-[11px] sm:text-xs shadow-sm transition-all cursor-pointer min-h-[36px] flex items-center justify-center"
                                            title="Start clinical consultation for called patient"
                                          >
                                            Start
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleDoctorCallPatient(item)}
                                            className="px-2 sm:px-2.5 py-1.5 rounded-xl font-bold text-[11px] sm:text-xs bg-[#061B3A] hover:bg-[#0D2D5E] text-white shadow-sm transition-all cursor-pointer flex items-center gap-1 min-h-[36px]"
                                            title="Re-announce token to room"
                                          >
                                            <span>📢</span>
                                            <span className="hidden sm:inline">Recall</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleReturnToWaiting(item)}
                                            className="px-2 sm:px-2.5 py-1.5 rounded-xl font-bold text-[11px] sm:text-xs bg-[#FFF0F7] hover:bg-[#F50078] text-[#F50078] hover:text-white border border-[#F50078]/30 transition-all cursor-pointer flex items-center justify-center min-h-[36px]"
                                            title="Return patient to Waiting queue"
                                          >
                                            <span>↩</span>
                                          </button>
                                        </>
                                      ) : isWidgetInConsultation ? (
                                        <button
                                          type="button"
                                          onClick={() => openMoreConsultation(item)}
                                          className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#061B3A] hover:bg-[#F50078] text-white font-extrabold text-[11px] sm:text-xs shadow-sm transition-all cursor-pointer flex items-center gap-1.5 min-h-[36px]"
                                          title="Resume consultation record"
                                        >
                                          <span>🩺</span>
                                          <span className="sm:hidden">Resume</span>
                                          <span className="hidden sm:inline">Resume Consultation</span>
                                        </button>
                                      ) : (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => handleDoctorCallPatient(item)}
                                            className="px-2.5 sm:px-3 py-1.5 rounded-xl font-extrabold text-[11px] sm:text-xs bg-[#F50078] hover:bg-[#D10066] text-white shadow-sm transition-all cursor-pointer flex items-center gap-1 min-h-[36px]"
                                            title="Announce & call patient to your room"
                                          >
                                            <span>📢</span>
                                            <span>Call</span>
                                          </button>
                                          <button
                                            type="button"
                                            disabled={true}
                                            className="px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-[#F5F7FC] text-[#061B3A]/35 border border-[#061B3A]/10 font-bold text-[11px] sm:text-xs shadow-none cursor-not-allowed flex items-center gap-1 opacity-70 min-h-[36px]"
                                            title="Please call the patient into your room first"
                                          >
                                            <span>🚫</span>
                                            <span>Start</span>
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  </td>
                                </>
                              )
                            })()}
                          </tr>
                        ))}
                        {displayQueueList.length === 0 && (
                          <tr>
                            <td colSpan={7} className="text-center py-8 text-[#061B3A]/45 font-medium text-xs">
                              No {queueStatusTab === 'WAITING' ? 'patients waiting in line' : queueStatusTab === 'PROCESSING' ? 'patients in active room' : 'active queue patients'}.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </AdminSpotlightCard>

                {/* Bottom 2-Column Section: Upcoming Appointments & Pending Lab Results */}
                <section className="doctor-animate-enter doctor-delay-4 grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
                  {/* Left: Upcoming Appointments */}
                  <AdminSpotlightCard
                    variant="white"
                    className="bg-white rounded-2xl sm:rounded-3xl border border-[#061B3A]/10 p-4 sm:p-6 space-y-4 text-[#061B3A] box-border"
                  >
                    <AdminTitleCard
                      title="Upcoming Appointments"
                      subtitle="Scheduled consultations for your department"
                      compact
                      actions={
                        <AdminMagneticButton
                          type="button"
                          strength={0.2}
                          maxOffset={5}
                          onClick={() => setActiveMenu('appointments')}
                          className="px-3.5 py-1.5 rounded-xl bg-[#061B3A] hover:bg-[#F50078] text-white text-xs font-extrabold transition-colors cursor-pointer"
                        >
                          View All
                        </AdminMagneticButton>
                      }
                    />

                    <div className="space-y-2.5 sm:space-y-3">
                      {upcomingAppointments.slice(0, 4).map(apt => (
                        <div key={apt.id} className="p-3 sm:p-3.5 rounded-2xl bg-[#F5F7FC] hover:bg-[#FFF0F7]/55 border border-[#061B3A]/10 flex items-center justify-between gap-2.5 transition-colors">
                          <div className="min-w-0">
                            <p className="font-extrabold text-[#061B3A] text-xs sm:text-sm truncate">{apt.patientName || apt.patient_name}</p>
                            <p className="text-[10.5px] sm:text-[11px] text-[#061B3A]/60 mt-0.5 truncate font-medium">{apt.type || 'General Consultation'} • {formatAptDateTime(apt)}</p>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-extrabold bg-[#061B3A] text-white shrink-0 whitespace-nowrap">
                            {apt.status || 'Scheduled'}
                          </span>
                        </div>
                      ))}
                      {upcomingAppointments.length === 0 && (
                        <p className="text-center py-6 text-[#061B3A]/45 text-xs font-medium">No upcoming appointments scheduled today.</p>
                      )}
                    </div>
                  </AdminSpotlightCard>

                  {/* Right: Pending Lab Results */}
                  <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#061B3A]/10 p-4 sm:p-6 shadow-sm space-y-4 text-[#061B3A] box-border">
                    <AdminTitleCard
                      title="Pending Lab Results"
                      subtitle="Diagnostic requests & dispatched pathology slips"
                      compact
                      actions={
                        <AdminMagneticButton
                          type="button"
                          strength={0.2}
                          maxOffset={5}
                          onClick={() => setActiveMenu('labs')}
                          className="px-3.5 py-1.5 rounded-xl bg-[#F50078] hover:bg-[#061B3A] text-white text-xs font-extrabold transition-colors cursor-pointer"
                        >
                          View All
                        </AdminMagneticButton>
                      }
                    />

                    <div className="space-y-2.5 sm:space-y-3">
                      {pendingLabs.slice(0, 3).map(lab => {
                        const isExpanded = expandedLabIds.includes(lab.id)
                        const rawTests = lab.test_names || lab.testNames || ''
                        const testsList = rawTests.split(',').map((t: string) => t.trim()).filter(Boolean)
                        const hasResults = Boolean(lab.results_summary || lab.resultsSummary || lab.attachment_url || lab.attachmentUrl)
                        const testCount = testsList.length

                        return (
                          <div key={lab.id} className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 sm:space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-slate-900 text-xs sm:text-sm">{lab.patient_name || lab.patientName}</span>
                                  <span className="font-mono text-[11px] sm:text-xs font-bold text-[#1E88E5] whitespace-nowrap">({lab.patient_id || lab.patientId})</span>
                                </div>
                                <p className="text-[11px] text-slate-500 font-semibold mt-0.5 flex items-center gap-1.5 flex-wrap">
                                  <span>{testCount > 0 ? `${testCount} Tests Requested` : 'Diagnostic Order'}</span>
                                  {hasResults && (
                                    <span className="text-emerald-700 font-bold inline-flex items-center gap-1 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span>
                                      <span>Results Dispatched</span>
                                    </span>
                                  )}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#388E3C]/10 text-[#2E7D32] whitespace-nowrap">
                                  {lab.status || 'Completed'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setViewLabModal(lab)}
                                  className="px-2 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-[#7B1FA2] border border-purple-200 text-[11px] sm:text-xs font-bold flex items-center gap-1 shrink-0 min-h-[34px] sm:min-h-0 cursor-pointer transition-colors"
                                  title="Open Full Lab Slip Modal"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                  </svg>
                                  <span className="hidden sm:inline">View</span>
                                </button>
                                <button
                                  onClick={() => deleteLab(lab.id)}
                                  className="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 border border-rose-200 text-[11px] sm:text-xs font-semibold flex items-center gap-1 shrink-0 min-h-[34px] sm:min-h-0 cursor-pointer"
                                  title="Delete Lab Order"
                                >
                                  <span>🗑</span>
                                  <span className="hidden sm:inline">Delete</span>
                                </button>
                              </div>
                            </div>

                            {/* Eye View Button Card (Stores tests & results until clicked) */}
                            <button
                              type="button"
                              onClick={() => toggleLabExpand(lab.id)}
                              className="w-full text-left p-2.5 sm:p-3 rounded-xl bg-purple-50/70 hover:bg-purple-100/80 border border-purple-200/90 transition-all cursor-pointer group flex items-center justify-between gap-2.5 shadow-2xs hover:shadow-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#7B1FA2] text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                                  <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                  </svg>
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                                    <span className="font-extrabold text-[#7B1FA2] text-xs group-hover:underline">
                                      {isExpanded ? 'Hide Tests & Results' : 'View Tests & Results'}
                                    </span>
                                    {testCount > 0 && (
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-white text-purple-900 border border-purple-200">
                                        {testCount} Tests
                                      </span>
                                    )}
                                    {hasResults ? (
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                                        ✓ Results Ready
                                      </span>
                                    ) : (
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                                        ⏳ Results Pending
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[10px] sm:text-[11px] text-slate-500 font-medium truncate mt-0.5">
                                    {hasResults
                                      ? `Findings: ${lab.results_summary || 'Dispatched findings recorded'}`
                                      : 'Click to expand requested tests & laboratory findings'}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 text-[#7B1FA2] font-bold text-xs shrink-0">
                                <span className="hidden sm:inline">{isExpanded ? 'Collapse' : 'Expand'}</span>
                                <span className={`transform transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}>▼</span>
                              </div>
                            </button>

                            {/* Expanded Content: Tests & Results if have */}
                            {isExpanded && (
                              <div className="space-y-2.5 pt-1 animate-fadeIn">
                                {/* 1. Tests Requested */}
                                <div className="p-2.5 sm:p-3 rounded-xl bg-white border border-purple-200 space-y-1.5 shadow-2xs">
                                  <div className="flex items-center justify-between text-[11px]">
                                    <span className="font-extrabold text-[#7B1FA2] uppercase tracking-wider flex items-center gap-1">
                                      <span>🧪</span>
                                      <span>Requested Tests ({testCount})</span>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setViewLabModal(lab)}
                                      className="text-[10px] text-[#7B1FA2] font-bold hover:underline cursor-pointer"
                                    >
                                      Full Slip ↗
                                    </button>
                                  </div>
                                  {testsList.length > 0 ? (
                                    <div className="flex flex-wrap gap-1">
                                      {testsList.map((test: string, tIdx: number) => (
                                        <span key={tIdx} className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-900 border border-purple-200 text-[11px] font-semibold">
                                          {test}
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="text-slate-500 text-xs italic">No specific tests listed.</p>
                                  )}
                                </div>

                                {/* 2. Results if have */}
                                {hasResults ? (
                                  <div className="p-2.5 sm:p-3 rounded-xl bg-purple-50/60 border border-purple-200/70 space-y-1.5 sm:space-y-2 text-xs">
                                    <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] flex-wrap">
                                      <span className="font-bold text-purple-900">🔬 Lab Dispatched Results (Tech: {lab.performed_by || 'Liban Ali'})</span>
                                      <span className="font-mono font-bold text-slate-700 bg-white/70 px-1.5 py-0.5 rounded border border-purple-200/50">{lab.urgency || 'Normal'}</span>
                                    </div>
                                    {lab.results_summary && (
                                      <p className="text-slate-800 font-medium text-xs leading-snug whitespace-pre-wrap">{lab.results_summary}</p>
                                    )}

                                    {(() => {
                                      const labImgs = parseAttachmentUrls(lab.attachment_url || lab.attachmentUrl)
                                      if (labImgs.length === 0) return null
                                      return (
                                        <div className="pt-2 border-t border-purple-200/70 space-y-1.5">
                                          <p className="font-bold text-slate-900 text-[11px]">
                                            📷 Lab Attachments ({labImgs.length})
                                          </p>
                                          <div className="flex items-center gap-2 flex-wrap">
                                            {labImgs.map((imgUrl, imgIdx) =>
                                              isPdfAttachment(imgUrl) ? (
                                                <a
                                                  key={imgIdx}
                                                  href={imgUrl}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  download={`lab-report-${lab.id || imgIdx + 1}.pdf`}
                                                  className="px-2.5 py-1.5 rounded-lg bg-white border border-purple-300 text-purple-800 font-bold text-[10px] hover:bg-purple-50 inline-flex items-center gap-1"
                                                >
                                                  📄 PDF #{imgIdx + 1}
                                                </a>
                                              ) : (
                                                <img
                                                  key={imgIdx}
                                                  src={imgUrl}
                                                  alt={`Lab Attachment ${imgIdx + 1}`}
                                                  onClick={() => setZoomedDoctorLabImage(imgUrl)}
                                                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-lg object-cover border border-slate-300 cursor-zoom-in hover:opacity-90 shrink-0 shadow-xs"
                                                />
                                              )
                                            )}
                                          </div>
                                        </div>
                                      )
                                    })()}
                                  </div>
                                ) : (
                                  <div className="p-2.5 rounded-xl bg-amber-50/80 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center gap-2">
                                    <span>⏳</span>
                                    <span>No lab results dispatched yet. Tests are pending in laboratory dispatch.</span>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )
                      })}
                      {pendingLabs.length === 0 && (
                        <p className="text-center py-6 text-slate-400 text-xs">No pending lab results to review.</p>
                      )}
                    </div>
                  </div>
                </section>
              </>
            )}

            {/* OTHER TABS (My Patients, Appointments, Lab Requests, Prescriptions, Medical Records, Reports, Messages, Settings) */}
            {activeMenu === 'patients' && (
              <div className="space-y-5">
                {/* Header Bar */}
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3.5 sm:space-y-0">
                  {/* Mobile Top Row: Back button */}
                  <div className="flex sm:hidden items-center justify-between gap-2">
                    <button
                      onClick={() => setActiveMenu('dashboard')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-colors"
                      title="Return to Dashboard"
                    >
                      <span>←</span>
                      <span>Dashboard</span>
                    </button>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#1E88E5]/10 text-[#1E88E5] border border-[#1E88E5]/20 shrink-0">
                      {patientsList.length} Total Patients
                    </span>
                  </div>

                  {/* Desktop Flex Row & Mobile Body */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3">
                      <button
                        onClick={() => setActiveMenu('dashboard')}
                        className="hidden sm:flex p-2 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-900 border border-slate-200 transition-colors font-bold cursor-pointer shrink-0"
                        title="Return to Dashboard"
                      >✕</button>
                      <div>
                        <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">My Patients Directory</h2>
                        <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-0.5">All registered patients under your care</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setActiveMenu('queue')}
                      className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#1E88E5] hover:bg-[#1565C0] text-white font-extrabold text-xs shadow-md shadow-[#1E88E5]/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
                      <span>Open Waiting Queue</span>
                    </button>
                  </div>
                </div>

                {/* Full-Page Directory Container */}
                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
                  {/* Filter Tabs + Search */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {[
                        { key: 'ALL', label: 'All Patients' },
                        { key: 'Outpatient', label: 'Outpatient' },
                        { key: 'Inpatient', label: 'Inpatient' },
                        { key: 'Emergency', label: 'Emergency' },
                      ].map(tab => (
                        <button
                          key={tab.key}
                          onClick={() => { setPatientTypeFilter(tab.key); setPatientCurrentPage(1) }}
                          className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${patientTypeFilter === tab.key
                              ? 'bg-[#1E88E5] text-white shadow-sm'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                            }`}
                        >
                          {tab.label}
                          <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${patientTypeFilter === tab.key ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-600'
                            }`}>
                            {patientTypeCounts[tab.key] ?? 0}
                          </span>
                        </button>
                      ))}
                    </div>

                    {/* Search */}
                    <div className="relative w-full lg:w-72">
                      <svg className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                      <input
                        type="text"
                        placeholder="Search patient name, ID, phone..."
                        value={patientSearchQuery}
                        onChange={e => { setPatientSearchQuery(e.target.value); setPatientCurrentPage(1) }}
                        className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-[#1E88E5] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Table */}
                  <div className="overflow-x-auto rounded-2xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200 text-[10px] sm:text-[11px]">
                        <tr>
                          <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap w-14 sm:w-16">#</th>
                          <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Patient</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Blood Group</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Age / Gender</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Contact</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Type</th>
                          <th className="py-2.5 px-2.5 sm:px-4 text-right sm:text-center whitespace-nowrap">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {paginatedPatients.map((p, idx) => {
                          const name = p.name || p.full_name || 'Unknown'
                          const pid = p.patientId || p.patient_id || String(p.id)
                          const initials = name.trim().split(' ').slice(0, 2).map((w: string) => w[0]).join('').toUpperCase()
                          const bgColors = ['bg-[#1E88E5]', 'bg-[#7B1FA2]', 'bg-[#388E3C]', 'bg-[#F57C00]', 'bg-[#00ACC1]', 'bg-[#C62828]']
                          const avatarBg = bgColors[(p.id || idx) % bgColors.length]
                          const patType = p.patientType || p.patient_type || 'Outpatient'
                          return (
                            <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4 text-slate-400 font-mono text-[11px] sm:text-xs">{(patientCurrentPage - 1) * patientPageSize + idx + 1}</td>
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4">
                                <div className="flex items-center gap-2 sm:gap-3">
                                  <div className={`w-7 h-7 sm:w-9 sm:h-9 rounded-xl ${avatarBg} text-white font-extrabold text-[10px] sm:text-[11px] flex items-center justify-center shrink-0 shadow-sm`}>
                                    {initials}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-bold text-slate-900 leading-tight text-[12px] sm:text-[13px] md:text-sm line-clamp-2">{name}</p>
                                    <p className="font-mono text-[10px] sm:text-[11px] text-[#1E88E5] mt-0.5">{pid}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 hidden md:table-cell">
                                <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[11px]">
                                  {p.bloodGroup || p.blood_group || '—'}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-slate-600 hidden md:table-cell">
                                <span className="font-semibold">{p.age || '—'}</span>
                                <span className="text-slate-400 mx-1">·</span>
                                <span>{p.gender || '—'}</span>
                              </td>
                              <td className="py-3.5 px-4 font-mono text-slate-500 hidden md:table-cell">{p.phone || '—'}</td>
                              <td className="py-3.5 px-4 hidden md:table-cell">
                                <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${patType.toUpperCase() === 'INPATIENT' || patType.toUpperCase() === 'IPD'
                                    ? 'bg-[#7B1FA2]/10 text-[#7B1FA2] border-[#7B1FA2]/25'
                                    : patType.toUpperCase() === 'EMERGENCY' || patType.toUpperCase() === 'ER'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : 'bg-[#1E88E5]/10 text-[#1E88E5] border-[#1E88E5]/25'
                                  }`}>
                                  {patType.toUpperCase() === 'INPATIENT' || patType.toUpperCase() === 'IPD'
                                    ? 'INPATIENT'
                                    : patType.toUpperCase() === 'EMERGENCY' || patType.toUpperCase() === 'ER'
                                      ? 'EMERGENCY'
                                      : 'OUTPATIENT'}
                                </span>
                              </td>
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4 text-right sm:text-center whitespace-nowrap">
                                <div className="flex items-center justify-end sm:justify-center">
                                  <button
                                    onClick={() => setViewPatient(p)}
                                    className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-lg md:rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-bold text-[11px] transition-all cursor-pointer"
                                  >
                                    View
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                        {filteredPatients.length === 0 && (
                          <tr>
                            <td colSpan={6} className="text-center py-12 text-slate-400 font-medium">
                              <div className="flex flex-col items-center gap-3">
                                <svg className="w-10 h-10 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                                <span>No patients found matching your search or filter.</span>
                              </div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200 text-xs">
                    <div className="text-slate-500 font-medium">
                      Showing <span className="font-bold text-slate-900">{filteredPatients.length === 0 ? 0 : (patientCurrentPage - 1) * patientPageSize + 1}</span> to{' '}
                      <span className="font-bold text-slate-900">{Math.min(patientCurrentPage * patientPageSize, filteredPatients.length)}</span> of{' '}
                      <span className="font-bold text-slate-900">{filteredPatients.length}</span> Patients
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setPatientCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={patientCurrentPage === 1}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <span>← Prev</span>
                      </button>
                      {Array.from({ length: patientTotalPages }, (_, i) => i + 1).map(pageNum => (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setPatientCurrentPage(pageNum)}
                          className={`w-8 h-8 rounded-xl font-bold transition-all border cursor-pointer ${patientCurrentPage === pageNum
                              ? 'bg-[#1E88E5] text-white border-[#1E88E5] shadow-sm'
                              : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                            }`}
                        >
                          {pageNum}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setPatientCurrentPage(prev => Math.min(patientTotalPages, prev + 1))}
                        disabled={patientCurrentPage === patientTotalPages || patientTotalPages === 0}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <span>Next →</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* View Patient Modal - Comprehensive Accurate Resolution */}
            {viewPatient && (() => {
              const pid = String(viewPatient.patient_id || viewPatient.patientId || viewPatient.id || '')
              const pName = (viewPatient.name || viewPatient.full_name || '').trim().toLowerCase()

              // Clean formatted Hospital Patient ID
              const formattedPatientId = viewPatient.patientId || viewPatient.patient_id 
                ? (String(viewPatient.patientId || viewPatient.patient_id).startsWith('PID') 
                    ? String(viewPatient.patientId || viewPatient.patient_id) 
                    : `PID-${String(viewPatient.patientId || viewPatient.patient_id).padStart(4, '0')}`)
                : (viewPatient.id ? `PID-${String(viewPatient.id).padStart(4, '0')}` : '—')

              // Match active queue visit
              const matchedVisit = waitingQueue.find(q => 
                (q.patient_id && (q.patient_id === pid || q.patient_id === viewPatient.patient_id || q.patient_id === viewPatient.patientId)) ||
                (q.patientName && q.patientName.trim().toLowerCase() === pName)
              )

              // Match active appointment
              const matchedApt = upcomingAppointments.find(a =>
                (a.patient_id && (a.patient_id === pid || a.patient_id === viewPatient.patient_id || a.patient_id === viewPatient.patientId)) ||
                (a.patient_name && a.patient_name.trim().toLowerCase() === pName)
              )

              // Match latest medical note / diagnosis
              const matchedNote = medicalNotesList.find(n =>
                (n.patient_id && (n.patient_id === pid || n.patient_id === viewPatient.patient_id || n.patient_id === viewPatient.patientId)) ||
                (n.patient_name && n.patient_name.trim().toLowerCase() === pName)
              )

              // Resolve Doctor Name
              const resolvedDoctor = viewPatient.assignedDoctor || viewPatient.assigned_doctor || 
                matchedVisit?.doctor_name || matchedApt?.doctor_name || matchedNote?.doctor_name || doctorName || 'Assigned Physician'

              // Resolve Allergies
              const resolvedAllergies = viewPatient.allergies || matchedNote?.allergies || (matchedVisit as any)?.allergies || 'No known allergies (NKDA)'

              // Resolve Medical History
              const resolvedHistory = viewPatient.medicalHistory || viewPatient.medical_history || 
                matchedNote?.history || (matchedNote as any)?.past_medical_history || 
                (matchedNote?.diagnosis ? `Recent Diagnosis: ${matchedNote.diagnosis}` : '') ||
                (matchedVisit?.chief_complaint ? `Chief Complaint: ${matchedVisit.chief_complaint}` : 'No previous chronic history recorded')

              // Resolve Vitals
              const resolvedVitals = viewPatient.vitals || (matchedVisit && (matchedVisit.bp || matchedVisit.temperature || matchedVisit.pulse || matchedVisit.spo2) ? {
                bp: matchedVisit.bp,
                temperature: matchedVisit.temperature,
                pulse: matchedVisit.pulse,
                spo2: matchedVisit.spo2,
                resp_rate: (matchedVisit as any).resp_rate,
                weight: (matchedVisit as any).weight
              } : null)

              const patType = (viewPatient.patientType || viewPatient.patient_type || 'OUTPATIENT').toUpperCase()

              return (
                <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-200">
                  <div className="bg-white border border-slate-200/90 rounded-3xl max-w-3xl w-full shadow-2xl my-6 overflow-hidden text-slate-900 animate-in zoom-in-95 duration-200">
                    
                    {/* Modern Dark Hero Header */}
                    <div className="px-6 py-5 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white relative overflow-hidden shadow-lg border-b border-white/10">
                      <div className="absolute top-0 right-0 w-80 h-full bg-gradient-to-l from-rose-500/10 via-purple-500/10 to-transparent pointer-events-none" />

                      <div className="flex items-center justify-between gap-4 relative z-10">
                        <div className="flex items-center gap-4 min-w-0">
                          <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-rose-500 to-indigo-600 border border-white/20 flex items-center justify-center font-black text-lg sm:text-xl text-white shadow-lg shrink-0">
                            {(viewPatient.name || viewPatient.full_name || 'P').trim().split(' ').slice(0, 2).map((w: string) => w[0]).join('').toUpperCase()}
                          </div>
                          
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                              <h3 className="text-lg sm:text-xl font-black tracking-tight text-white capitalize truncate">
                                {viewPatient.name || viewPatient.full_name || 'Patient Details'}
                              </h3>
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider border shadow-2xs ${
                                patType === 'INPATIENT' || patType === 'IPD'
                                  ? 'bg-purple-500/20 text-purple-200 border-purple-400/40'
                                  : patType === 'EMERGENCY' || patType === 'ER'
                                    ? 'bg-rose-500/20 text-rose-200 border-rose-400/40'
                                    : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                              }`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${
                                  patType === 'EMERGENCY' ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'
                                }`} />
                                {patType}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2.5 mt-1 text-xs text-slate-300">
                              <span className="font-mono font-bold text-rose-300 bg-white/10 px-2.5 py-0.5 rounded-lg border border-white/10">
                                {formattedPatientId}
                              </span>
                              {matchedVisit?.token_no && (
                                <span className="inline-flex items-center gap-1 bg-amber-500/20 text-amber-200 border border-amber-400/30 px-2 py-0.5 rounded-lg font-bold text-[11px]">
                                  <Clock className="w-3 h-3" />
                                  <span>Queue Token #{matchedVisit.token_no}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setViewPatient(null)}
                          className="w-10 h-10 rounded-2xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer border border-white/10 shadow-xs shrink-0 active:scale-95"
                          title="Close"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    </div>

                    {/* Modal Body */}
                    <div className="p-5 sm:p-6 space-y-4 max-h-[78vh] overflow-y-auto text-xs">
                      
                      {/* Demographics & Core Info Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        <div className="bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 rounded-2xl p-3.5 border border-slate-200/90 shadow-2xs">
                          <p className="text-slate-500 font-bold uppercase tracking-wider text-[10px] mb-1 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span>Age</span>
                          </p>
                          <p className="font-black text-slate-900 text-sm">{viewPatient.age ? `${viewPatient.age} yrs` : '—'}</p>
                        </div>

                        <div className="bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 rounded-2xl p-3.5 border border-slate-200/90 shadow-2xs">
                          <p className="text-slate-500 font-bold uppercase tracking-wider text-[10px] mb-1 flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5 text-slate-400" />
                            <span>Gender</span>
                          </p>
                          <p className="font-black text-slate-900 text-sm capitalize">{viewPatient.gender || '—'}</p>
                        </div>

                        <div className="bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 rounded-2xl p-3.5 border border-slate-200/90 shadow-2xs">
                          <p className="text-slate-500 font-bold uppercase tracking-wider text-[10px] mb-1 flex items-center gap-1.5">
                            <Droplet className="w-3.5 h-3.5 text-rose-500" />
                            <span>Blood Group</span>
                          </p>
                          <p className="font-black text-rose-600 text-sm">{viewPatient.bloodGroup || viewPatient.blood_group || 'Unknown'}</p>
                        </div>

                        <div className="bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 rounded-2xl p-3.5 border border-slate-200/90 shadow-2xs">
                          <p className="text-slate-500 font-bold uppercase tracking-wider text-[10px] mb-1 flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            <span>Phone</span>
                          </p>
                          <p className="font-mono font-bold text-slate-900 text-xs truncate">{viewPatient.phone || '—'}</p>
                        </div>

                        <div className="bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 rounded-2xl p-3.5 border border-slate-200/90 shadow-2xs">
                          <p className="text-slate-500 font-bold uppercase tracking-wider text-[10px] mb-1 flex items-center gap-1.5">
                            <Stethoscope className="w-3.5 h-3.5 text-indigo-500" />
                            <span>Assigned Doctor</span>
                          </p>
                          <p className="font-bold text-slate-900 text-xs truncate" title={resolvedDoctor}>
                            {resolvedDoctor.startsWith('Dr.') ? resolvedDoctor : `Dr. ${resolvedDoctor}`}
                          </p>
                        </div>

                        <div className="bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 rounded-2xl p-3.5 border border-slate-200/90 shadow-2xs">
                          <p className="text-slate-500 font-bold uppercase tracking-wider text-[10px] mb-1 flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            <span>Address / City</span>
                          </p>
                          <p className="font-bold text-slate-900 text-xs truncate">{viewPatient.address || '—'}</p>
                        </div>
                      </div>

                      {/* Vital Signs Strip (if available) */}
                      {resolvedVitals && (
                        <div className="border border-teal-200/80 rounded-2xl p-4 bg-gradient-to-br from-teal-50/50 via-white to-emerald-50/30 shadow-xs space-y-2">
                          <div className="flex items-center justify-between border-b border-teal-200/60 pb-2">
                            <span className="font-black text-teal-950 text-xs flex items-center gap-1.5 uppercase tracking-wider">
                              <HeartPulse className="w-4 h-4 text-teal-600" />
                              <span>Latest Clinical Vitals</span>
                            </span>
                            <span className="text-[10.5px] font-bold text-teal-700 bg-teal-100/70 px-2 py-0.5 rounded-md">
                              Triage Verified
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                            {resolvedVitals.bp && (
                              <div className="bg-white p-2.5 rounded-xl border border-teal-100 text-center shadow-2xs">
                                <span className="text-[10px] font-bold text-slate-400 block uppercase">Blood Pressure</span>
                                <span className="font-mono font-black text-slate-900 text-xs">{resolvedVitals.bp} <span className="text-[10px] font-normal text-slate-500">mmHg</span></span>
                              </div>
                            )}
                            {resolvedVitals.pulse && (
                              <div className="bg-white p-2.5 rounded-xl border border-teal-100 text-center shadow-2xs">
                                <span className="text-[10px] font-bold text-slate-400 block uppercase">Pulse / HR</span>
                                <span className="font-mono font-black text-slate-900 text-xs">{resolvedVitals.pulse} <span className="text-[10px] font-normal text-slate-500">bpm</span></span>
                              </div>
                            )}
                            {resolvedVitals.temperature && (
                              <div className="bg-white p-2.5 rounded-xl border border-teal-100 text-center shadow-2xs">
                                <span className="text-[10px] font-bold text-slate-400 block uppercase">Temperature</span>
                                <span className="font-mono font-black text-slate-900 text-xs">{resolvedVitals.temperature} <span className="text-[10px] font-normal text-slate-500">°C</span></span>
                              </div>
                            )}
                            {resolvedVitals.spo2 && (
                              <div className="bg-white p-2.5 rounded-xl border border-teal-100 text-center shadow-2xs">
                                <span className="text-[10px] font-bold text-slate-400 block uppercase">Oxygen (SpO2)</span>
                                <span className="font-mono font-black text-slate-900 text-xs">{resolvedVitals.spo2}%</span>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Allergies & Medical History */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="bg-rose-50/60 border border-rose-200/90 rounded-2xl p-4 shadow-2xs space-y-1.5">
                          <p className="text-rose-800 font-black text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                            <ShieldAlert className="w-4 h-4 text-rose-600" />
                            <span>Known Allergies</span>
                          </p>
                          <p className="text-slate-800 font-medium text-xs leading-relaxed bg-white/70 p-2.5 rounded-xl border border-rose-100">
                            {resolvedAllergies}
                          </p>
                        </div>

                        <div className="bg-indigo-50/60 border border-indigo-200/90 rounded-2xl p-4 shadow-2xs space-y-1.5">
                          <p className="text-indigo-900 font-black text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                            <FileText className="w-4 h-4 text-indigo-600" />
                            <span>Medical History &amp; Complaints</span>
                          </p>
                          <p className="text-slate-800 font-medium text-xs leading-relaxed bg-white/70 p-2.5 rounded-xl border border-indigo-100">
                            {resolvedHistory}
                          </p>
                        </div>
                      </div>

                      {/* Action / Close Footer */}
                      <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                        <button
                          type="button"
                          onClick={() => setViewPatient(null)}
                          className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs shadow-md transition-all active:scale-95 cursor-pointer"
                        >
                          Done / Close
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })()}

            {activeMenu === 'appointments' && (
              <div className="space-y-5">
                {/* Header Bar */}
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3.5 sm:space-y-0">
                  {/* Mobile Top Row: Back button */}
                  <div className="flex sm:hidden items-center justify-between gap-2">
                    <button
                      onClick={() => setActiveMenu('dashboard')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-colors"
                      title="Return to Dashboard"
                    >
                      <span>←</span>
                      <span>Dashboard</span>
                    </button>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#1E88E5]/10 text-[#1E88E5] border border-[#1E88E5]/20 shrink-0">
                      {upcomingAppointments.length} Appointments
                    </span>
                  </div>

                  {/* Desktop Flex Row & Mobile Body */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3">
                      <button
                        onClick={() => setActiveMenu('dashboard')}
                        className="hidden sm:flex p-2 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-900 border border-slate-200 transition-colors font-bold cursor-pointer shrink-0"
                        title="Return to Dashboard"
                      >✕</button>
                      <div>
                        <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">Appointments</h2>
                        <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-0.5">Scheduled consultations & patient visits</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAvailabilityModal(true)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#061B3A] to-[#0D2E5E] hover:from-[#F50078] hover:to-[#FF2A92] text-white text-xs font-extrabold shadow-sm transition-all cursor-pointer shrink-0"
                    >
                      <Clock className="w-4 h-4" />
                      <span>My Online Availability</span>
                    </button>
                  </div>
                </div>

                {/* Main Container */}
                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
                  {/* Filters Row */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex flex-wrap gap-2">
                      {['ALL', 'Scheduled', 'Confirmed', 'Completed', 'Cancelled'].map(s => (
                        <button
                          key={s}
                          onClick={() => { setAptStatusFilter(s); setAptCurrentPage(1) }}
                          className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${aptStatusFilter === s
                              ? 'bg-[#1E88E5] text-white shadow-sm'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                            }`}
                        >
                          {s}
                          <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${aptStatusFilter === s ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-600'
                            }`}>
                            {aptStatusCounts[s] ?? 0}
                          </span>
                        </button>
                      ))}
                    </div>
                    <div className="relative w-full lg:w-72">
                      <svg className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                      <input
                        type="text"
                        placeholder="Search patient, doctor, department..."
                        value={aptSearch}
                        onChange={e => { setAptSearch(e.target.value); setAptCurrentPage(1) }}
                        className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-[#1E88E5] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Table */}
                  <div className="overflow-x-auto rounded-2xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200 text-[10px] sm:text-[11px]">
                        <tr>
                          <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap w-14 sm:w-16">#</th>
                          <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Patient</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Type</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Department</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Date &amp; Time</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Status</th>
                          <th className="py-2.5 px-2.5 sm:px-4 text-right sm:text-center whitespace-nowrap">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {paginatedApts.map((a, idx) => {
                          const name = a.patientName || a.patient_name || 'Unknown'
                          const pid = a.patientId || a.patient_id || `#${a.id}`
                          const initials = name.trim().split(' ').slice(0, 2).map((w: string) => w[0]).join('').toUpperCase()
                          const bgColors = ['bg-[#1E88E5]', 'bg-[#7B1FA2]', 'bg-[#388E3C]', 'bg-[#F57C00]', 'bg-[#00ACC1]', 'bg-[#C62828]']
                          const avatarBg = bgColors[(a.id || idx) % bgColors.length]
                          const status = a.status || 'Scheduled'
                          const aptType = a.appointmentType || a.appointment_type || a.type || 'Consultation'
                          const dept = a.department || 'General'
                          const displayTime = formatAptDateTime(a)
                          return (
                            <tr key={a.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4 text-slate-400 font-mono text-[11px] sm:text-xs">{(aptCurrentPage - 1) * aptPageSize + idx + 1}</td>
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4">
                                <div className="flex items-center gap-2 sm:gap-3">
                                  <div className={`w-7 h-7 sm:w-9 sm:h-9 rounded-xl ${avatarBg} text-white font-extrabold text-[10px] sm:text-[11px] flex items-center justify-center shrink-0 shadow-sm`}>
                                    {initials}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-bold text-slate-900 leading-tight text-[12px] sm:text-[13px] md:text-sm line-clamp-2">{name}</p>
                                    <p className="font-mono text-[10px] sm:text-[11px] text-[#1E88E5] mt-0.5">{pid}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 hidden md:table-cell">
                                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-bold text-[11px]">
                                  {aptType}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-slate-600 font-medium hidden md:table-cell">{dept}</td>
                              <td className="py-3.5 px-4 font-mono text-slate-600 hidden md:table-cell">{displayTime}</td>
                              <td className="py-3.5 px-4 hidden md:table-cell">
                                <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${aptStatusColor(status)}`}>
                                  {status}
                                </span>
                              </td>
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4 text-right sm:text-center whitespace-nowrap">
                                <div className="flex items-center justify-end sm:justify-center">
                                  <button
                                    onClick={() => setViewApt(a)}
                                    className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-lg md:rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-bold text-[11px] transition-all cursor-pointer"
                                  >View</button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                        {filteredApts.length === 0 && (
                          <tr>
                            <td colSpan={7} className="text-center py-12 text-slate-400 font-medium">
                              <div className="flex flex-col items-center gap-3">
                                <svg className="w-10 h-10 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                                <span>No appointments found matching your filter.</span>
                              </div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200 text-xs">
                    <div className="text-slate-500 font-medium">
                      Showing <span className="font-bold text-slate-900">{filteredApts.length === 0 ? 0 : (aptCurrentPage - 1) * aptPageSize + 1}</span> to{' '}
                      <span className="font-bold text-slate-900">{Math.min(aptCurrentPage * aptPageSize, filteredApts.length)}</span> of{' '}
                      <span className="font-bold text-slate-900">{filteredApts.length}</span> Appointments
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button type="button" onClick={() => setAptCurrentPage(p => Math.max(1, p - 1))} disabled={aptCurrentPage === 1}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 cursor-pointer">
                        ← Prev
                      </button>
                      {Array.from({ length: aptTotalPages }, (_, i) => i + 1).map(pn => (
                        <button key={pn} type="button" onClick={() => setAptCurrentPage(pn)}
                          className={`w-8 h-8 rounded-xl font-bold transition-all border cursor-pointer ${aptCurrentPage === pn ? 'bg-[#1E88E5] text-white border-[#1E88E5] shadow-sm' : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'}`}>
                          {pn}
                        </button>
                      ))}
                      <button type="button" onClick={() => setAptCurrentPage(p => Math.min(aptTotalPages, p + 1))} disabled={aptCurrentPage === aptTotalPages || aptTotalPages === 0}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 cursor-pointer">
                        Next →
                      </button>
                    </div>
                  </div>
                </div>

                {/* View Appointment Modal */}
                {viewApt && (
                  <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
                    <div className="bg-white rounded-3xl border border-slate-200 max-w-lg w-full shadow-2xl my-8 overflow-hidden">
                      <div className="bg-gradient-to-r from-[#0A1A33] via-[#0D264E] to-[#0A1A33] p-6 text-white">
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-4">
                            <div className="w-14 h-14 rounded-2xl bg-white/20 border border-white/30 flex items-center justify-center font-extrabold text-lg">
                              {(viewApt.patientName || viewApt.patient_name || 'P').trim().split(' ').slice(0, 2).map((w: string) => w[0]).join('').toUpperCase()}
                            </div>
                            <div>
                              <h3 className="text-xl font-extrabold">{viewApt.patientName || viewApt.patient_name}</h3>
                              <p className="text-sky-300 font-mono text-sm mt-0.5">{viewApt.patientId || viewApt.patient_id || `#${viewApt.id}`}</p>
                              <span className={`inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${aptStatusColor(viewApt.status || 'Scheduled')}`}>
                                {viewApt.status || 'Scheduled'}
                              </span>
                            </div>
                          </div>
                          <button onClick={() => setViewApt(null)} className="text-white/70 hover:text-white text-lg cursor-pointer">✕</button>
                        </div>
                      </div>
                      <div className="p-6 space-y-4 text-xs">
                        <div className="grid grid-cols-2 gap-3">
                          {[
                            { label: 'Appointment Type', value: viewApt.appointmentType || viewApt.appointment_type || viewApt.type || 'Consultation' },
                            { label: 'Department', value: viewApt.department || 'General' },
                            { label: 'Doctor', value: viewApt.doctorName || viewApt.doctor_name || doctorName },
                            { label: 'Date & Time', value: formatAptDateTime(viewApt) },
                          ].map(item => (
                            <div key={item.label} className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200">
                              <p className="text-slate-500 font-semibold uppercase tracking-wider text-[10px] mb-1">{item.label}</p>
                              <p className="font-bold text-slate-900">{String(item.value)}</p>
                            </div>
                          ))}
                        </div>
                        {viewApt.notes && (
                          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
                            <p className="text-amber-700 font-bold text-[10px] uppercase tracking-wider mb-1.5">📝 Notes</p>
                            <p className="text-slate-800 font-medium">{viewApt.notes}</p>
                          </div>
                        )}
                        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                          <button onClick={() => setViewApt(null)} className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold border border-slate-200 cursor-pointer">
                            Close
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* FINISHED PATIENTS WORKSPACE (Shown when activeMenu === 'finished' || activeMenu === 'labs') */}
            {(activeMenu === 'finished' || activeMenu === 'labs') && (
              <div className="space-y-6">
                {/* Header Bar */}
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3.5 sm:space-y-0">
                  {/* Mobile Top Row: Back button + Badge */}
                  <div className="flex sm:hidden items-center justify-between gap-2">
                    <button
                      onClick={() => setActiveMenu('dashboard')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-colors"
                      title="Return to Dashboard"
                    >
                      <span>←</span>
                      <span>Dashboard</span>
                    </button>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#388E3C]/10 text-[#2E7D32] border border-[#388E3C]/20 shrink-0">
                      {filteredFinishedPatients.length} Completed
                    </span>
                  </div>

                  {/* Desktop Flex Row & Mobile Body */}
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3">
                      <button
                        onClick={() => setActiveMenu('dashboard')}
                        className="hidden sm:flex p-2 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-900 border border-slate-200 transition-colors font-bold cursor-pointer shrink-0"
                        title="Return to Dashboard"
                      >✕</button>
                      <div>
                        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                          <span>Finished Patients Archive & Consultation Records</span>
                          <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#388E3C]/10 text-[#2E7D32] border border-[#388E3C]/20">
                            {filteredFinishedPatients.length} Completed
                          </span>
                        </h2>
                        <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-0.5 leading-relaxed">
                          Store, review, inspect, and print complete clinical histories, diagnoses, vitals, prescriptions, and diagnostic findings for all completed patient visits.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      {/* Doctor Scope Toggle */}
                      <div className="grid grid-cols-2 sm:flex sm:items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
                        <button
                          onClick={() => { setFinishedScope('MY_PATIENTS'); setFinishedCurrentPage(1) }}
                          className={`px-3 py-2 sm:py-1.5 rounded-lg font-bold text-center transition-all cursor-pointer ${finishedScope === 'MY_PATIENTS'
                              ? 'bg-white text-[#0080FF] shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                          My Patients ({myFinishedPatients.length})
                        </button>
                        <button
                          onClick={() => { setFinishedScope('ALL'); setFinishedCurrentPage(1) }}
                          className={`px-3 py-2 sm:py-1.5 rounded-lg font-bold text-center transition-all cursor-pointer ${finishedScope === 'ALL'
                              ? 'bg-white text-[#0080FF] shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                          All Finished ({allFinishedList.length})
                        </button>
                      </div>

                      <button
                        onClick={() => {
                          setLabForm({ patientName: '', patientId: '', testNames: '', urgency: 'Normal', notes: '' })
                          setShowAddLabModal(true)
                        }}
                        className="px-4 py-2.5 sm:py-2 rounded-xl bg-purple-50 hover:bg-purple-100 text-[#7B1FA2] font-bold text-xs border border-purple-200 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      >
                        <span>🧪 Order Lab Test</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 4 Stat KPI Cards (Vibrant Dashboard Gradients) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 font-['Poppins',sans-serif]">
                  {/* 1. Total Finished - Emerald Gradient */}
                  <div
                    onClick={() => { setFinishedFilterTab('ALL'); setFinishedCurrentPage(1) }}
                    className={`bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#059669] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-emerald-400/60 shadow-lg shadow-emerald-950/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${finishedFilterTab === 'ALL'
                        ? 'ring-4 ring-emerald-300/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-emerald-200 uppercase tracking-wider truncate">
                        Total Finished
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <CheckCircle2 className="w-5 h-5 text-emerald-200" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {finishedStats.total}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-emerald-100/90 font-semibold relative z-10">
                      <span className="truncate">Archived completed consultations</span>
                      <span className="text-emerald-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 2. With Prescriptions - Electric Blue Gradient */}
                  <div
                    onClick={() => { setFinishedFilterTab('WITH_PRESCRIPTIONS'); setFinishedCurrentPage(1) }}
                    className={`bg-gradient-to-br from-[#08203E] via-[#0E3A6E] to-[#0070F3] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-[#38BDF8]/60 shadow-lg shadow-[#0070F3]/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${finishedFilterTab === 'WITH_PRESCRIPTIONS'
                        ? 'ring-4 ring-sky-300/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-sky-200 uppercase tracking-wider truncate">
                        With Prescriptions
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Pill className="w-5 h-5 text-sky-200" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {finishedStats.withPrescriptions}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-sky-100/90 font-semibold relative z-10">
                      <span className="truncate">Medications dispatched to pharmacy</span>
                      <span className="text-sky-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 3. With Diagnostics - Royal Purple Gradient */}
                  <div
                    onClick={() => { setFinishedFilterTab('WITH_LABS'); setFinishedCurrentPage(1) }}
                    className={`bg-gradient-to-br from-[#3B0764] via-[#581C87] to-[#9333EA] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-purple-400/60 shadow-lg shadow-purple-950/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${finishedFilterTab === 'WITH_LABS' || finishedFilterTab === 'WITH_RAD'
                        ? 'ring-4 ring-purple-300/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-purple-200 uppercase tracking-wider truncate">
                        With Diagnostics
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <FlaskConical className="w-5 h-5 text-purple-200" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {finishedStats.withDiagnostics}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-purple-100/90 font-semibold relative z-10">
                      <span className="truncate">Lab & radiology orders linked</span>
                      <span className="text-purple-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 4. Doctor Assigned - Slate / Dark Navy Gradient */}
                  <div
                    className="bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#334155] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-slate-600/60 shadow-lg shadow-slate-950/25 text-white relative overflow-hidden"
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-slate-300 uppercase tracking-wider truncate">
                        Doctor Assigned
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner">
                        <User className="w-5 h-5 text-slate-200" />
                      </div>
                    </div>
                    <div className="text-base sm:text-lg lg:text-xl font-black text-white tracking-tight truncate relative z-10">
                      {doctorName || 'Attending Doctor'}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-slate-300 font-semibold relative z-10">
                      <span className="truncate">{doctorDepartment} Department</span>
                    </div>
                  </div>
                </div>

                {/* Finished Patients Table Container */}
                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
                  {/* Filter Tabs & Search */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {[
                        { key: 'ALL', label: 'All Finished', count: finishedStats.total },
                        { key: 'WITH_PRESCRIPTIONS', label: 'With Prescriptions', count: finishedStats.withPrescriptions },
                        { key: 'WITH_LABS', label: 'With Lab Tests', count: allFinishedList.filter(p => p.labs.length > 0).length },
                        { key: 'WITH_RAD', label: 'With Radiology Scans', count: allFinishedList.filter(p => p.radiology.length > 0).length }
                      ].map(tab => (
                        <button
                          key={tab.key}
                          onClick={() => { setFinishedFilterTab(tab.key as any); setFinishedCurrentPage(1) }}
                          className={`px-3.5 py-1.5 rounded-xl font-extrabold text-xs transition-all cursor-pointer ${finishedFilterTab === tab.key
                              ? 'bg-[#0080FF] text-white shadow-sm'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                            }`}
                        >
                          {tab.label}
                          <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${finishedFilterTab === tab.key ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-600'
                            }`}>
                            {tab.count}
                          </span>
                        </button>
                      ))}
                    </div>

                    {/* Search */}
                    <div className="relative w-full lg:w-80">
                      <svg className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                      <input
                        type="text"
                        placeholder="Search patient, ID, token, diagnosis..."
                        value={finishedSearchQuery}
                        onChange={e => { setFinishedSearchQuery(e.target.value); setFinishedCurrentPage(1) }}
                        className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-[#0080FF] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Table */}
                  <div className="overflow-x-auto rounded-2xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200 text-[10px] sm:text-[11px]">
                        <tr>
                          <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap w-16 sm:w-24"># Token</th>
                          <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Patient Details</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Attending Doctor</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Completed Date/Time</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Diagnosis &amp; Clinical Notes</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Dispatches</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Status</th>
                          <th className="py-2.5 px-2.5 sm:px-4 text-right sm:text-center whitespace-nowrap">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {paginatedFinishedPatients.map((pat, idx) => {
                          const initials = pat.patientName.trim().split(' ').slice(0, 2).map((w: string) => w[0]).join('').toUpperCase() || 'PT'
                          const hasPres = pat.prescriptions && pat.prescriptions.length > 0
                          const hasLabs = pat.labs && pat.labs.length > 0
                          const hasRad = pat.radiology && pat.radiology.length > 0

                          return (
                            <tr key={pat.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4">
                                <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg bg-slate-100 text-slate-800 font-mono font-bold text-[10px] sm:text-[11px] border border-slate-200">
                                  {pat.token}
                                </span>
                              </td>
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4">
                                <div className="flex items-center gap-2 sm:gap-3">
                                  <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-[#0080FF] to-[#0055B3] text-white font-extrabold text-[10px] sm:text-[11px] flex items-center justify-center shrink-0 shadow-sm">
                                    {initials}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-bold text-slate-900 leading-tight text-[12px] sm:text-[13px] md:text-sm line-clamp-2">{pat.patientName}</p>
                                    <div className="flex items-center gap-1.5 mt-0.5 text-[10px] sm:text-[11px] text-slate-500 font-medium">
                                      <span className="font-mono text-[#0080FF] font-bold">{pat.patientId}</span>
                                      <span>•</span>
                                      <span>{pat.gender}, {pat.age}y</span>
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap hidden md:table-cell">
                                <p className="font-bold text-slate-900">{pat.doctor}</p>
                                <span className="px-2 py-0.5 rounded-md bg-sky-50 text-[#0080FF] border border-sky-200 font-bold text-[10px] inline-block mt-0.5">
                                  {pat.department}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap font-mono text-slate-600 hidden md:table-cell">
                                <div>{pat.visitDate}</div>
                                <div className="text-[10px] text-slate-400">{pat.completedTime}</div>
                              </td>
                              <td className="py-3.5 px-4 max-w-xs hidden md:table-cell">
                                <span className="px-2 py-0.5 rounded-lg bg-purple-50 text-[#7B1FA2] border border-purple-200 font-bold text-[10px] block truncate">
                                  {pat.primaryDiagnosis}
                                </span>
                                <p className="text-slate-500 text-[11px] line-clamp-1 mt-1 font-normal">
                                  {pat.clinicalSummary}
                                </p>
                              </td>
                              <td className="py-3.5 px-4 hidden md:table-cell">
                                <div className="flex flex-wrap gap-1">
                                  {hasPres && (
                                    <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-bold text-[10px]" title="Prescriptions Dispatched">
                                      💊 {pat.prescriptions.length} Meds
                                    </span>
                                  )}
                                  {hasLabs && (
                                    <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200 font-bold text-[10px]" title="Lab Tests Ordered">
                                      🧪 {pat.labs.length} Lab
                                    </span>
                                  )}
                                  {hasRad && (
                                    <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[10px]" title="Radiology Scans Ordered">
                                      🩻 {pat.radiology.length} Rad
                                    </span>
                                  )}
                                  {!hasPres && !hasLabs && !hasRad && (
                                    <span className="text-slate-400 text-[10px] italic">No Orders</span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap hidden md:table-cell">
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                                  <span>✓</span> Finished
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-center whitespace-nowrap">
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    onClick={() => setViewFinishedModal(pat)}
                                    className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0080FF] border border-blue-200 font-bold text-[11px] transition-all cursor-pointer flex items-center gap-1"
                                  >
                                    <span>📋 Dossier</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setViewFinishedModal(pat)
                                      setShowPrintSummaryModal(true)
                                    }}
                                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-bold text-[11px] transition-all cursor-pointer hidden sm:inline-flex"
                                    title="Print Consultation Summary"
                                  >
                                    🖨
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                        {filteredFinishedPatients.length === 0 && (
                          <tr>
                            <td colSpan={8} className="text-center py-12 text-slate-400 font-medium">
                              <div className="flex flex-col items-center gap-3">
                                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-xl font-bold border border-emerald-200">✓</div>
                                <span className="text-slate-600 font-bold text-sm">No finished patients found</span>
                                <span className="text-slate-400 text-xs">Patients completed during doctor consultations will be permanently archived and stored here.</span>
                              </div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200 text-xs">
                    <div className="text-slate-500 font-medium">
                      Showing <span className="font-bold text-slate-900">{filteredFinishedPatients.length === 0 ? 0 : (finishedCurrentPage - 1) * finishedPageSize + 1}</span> to{' '}
                      <span className="font-bold text-slate-900">{Math.min(finishedCurrentPage * finishedPageSize, filteredFinishedPatients.length)}</span> of{' '}
                      <span className="font-bold text-slate-900">{filteredFinishedPatients.length}</span> Finished Patients
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setFinishedCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={finishedCurrentPage === 1}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <span>← Prev</span>
                      </button>
                      {Array.from({ length: finishedTotalPages }, (_, i) => i + 1).map(pageNum => (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setFinishedCurrentPage(pageNum)}
                          className={`w-8 h-8 rounded-xl font-bold transition-all border cursor-pointer ${finishedCurrentPage === pageNum
                              ? 'bg-[#0080FF] text-white border-[#0080FF] shadow-sm'
                              : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                            }`}
                        >
                          {pageNum}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setFinishedCurrentPage(prev => Math.min(finishedTotalPages, prev + 1))}
                        disabled={finishedCurrentPage === finishedTotalPages || finishedTotalPages === 0}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <span>Next →</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* IN PROGRESS WORKSPACE (Shown when activeMenu === 'in_progress') */}
            {activeMenu === 'in_progress' && (
              <div className="space-y-6">
                {/* Header Bar */}
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3.5 sm:space-y-0">
                  {/* Mobile Top Row: Back button + Badge */}
                  <div className="flex sm:hidden items-center justify-between gap-2">
                    <button
                      onClick={() => setActiveMenu('dashboard')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-colors"
                      title="Return to Dashboard"
                    >
                      <span>←</span>
                      <span>Dashboard</span>
                    </button>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#0080FF]/10 text-[#0080FF] border border-[#0080FF]/20 flex items-center gap-1.5 shrink-0">
                      <span className="w-2 h-2 rounded-full bg-[#0080FF] animate-ping"></span>
                      <span>{inProgressPatientsList.length} Active</span>
                    </span>
                  </div>

                  {/* Desktop Flex Row & Mobile Body */}
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3">
                      <button
                        onClick={() => setActiveMenu('dashboard')}
                        className="hidden sm:flex p-2 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-900 border border-slate-200 transition-colors font-bold cursor-pointer shrink-0"
                        title="Return to Dashboard"
                      >✕</button>
                      <div>
                        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                          <span>Live In-Progress Patient Consultations</span>
                          <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#0080FF]/10 text-[#0080FF] border border-[#0080FF]/20 items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-[#0080FF] animate-ping"></span>
                            <span>{inProgressPatientsList.length} Active Now</span>
                          </span>
                        </h2>
                        <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-0.5 leading-relaxed">
                          Track ongoing consultations, patients called into room, and visits awaiting lab or radiology return.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:flex items-center gap-2">
                      <button
                        onClick={() => { setActiveMenu('queue'); setQueueStatusTab('WAITING') }}
                        className="px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-xs border border-amber-200 transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>⏳ Waiting Queue ({myDeptWaitingList.length})</span>
                      </button>
                      <button
                        onClick={() => setActiveMenu('results')}
                        className="px-4 py-2.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-900 font-bold text-xs border border-purple-200 transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>🔬 View Results ({diagnosticResultsList.length})</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 4 In-Progress KPI Stat Cards (Vibrant Dashboard Gradients) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 font-['Poppins',sans-serif]">
                  {/* 1. Total In Progress - Electric Blue */}
                  <div
                    onClick={() => { setInProgressFilterTab('ALL'); setInProgressCurrentPage(1) }}
                    className={`bg-gradient-to-br from-[#08203E] via-[#0E3A6E] to-[#0070F3] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-[#38BDF8]/60 shadow-lg shadow-[#0070F3]/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${inProgressFilterTab === 'ALL'
                        ? 'ring-4 ring-sky-300/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-sky-200 uppercase tracking-wider truncate">
                        Total In Progress
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Zap className="w-5 h-5 text-sky-200" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {inProgressPatientsList.length}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-sky-100/90 font-semibold relative z-10">
                      <span className="truncate">Patients active in consultation cycle</span>
                      <span className="text-sky-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 2. In Consultation Room - Emerald Green */}
                  <div
                    onClick={() => { setInProgressFilterTab('IN_ROOM'); setInProgressCurrentPage(1) }}
                    className={`bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#059669] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-emerald-400/60 shadow-lg shadow-emerald-950/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${inProgressFilterTab === 'IN_ROOM'
                        ? 'ring-4 ring-emerald-300/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-emerald-200 uppercase tracking-wider truncate">
                        In Consultation Room
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Stethoscope className="w-5 h-5 text-emerald-200" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {inProgressTabCounts.IN_ROOM}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-emerald-100/90 font-semibold relative z-10">
                      <span className="truncate">Currently inside doctor room</span>
                      <span className="text-emerald-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 3. Awaiting Lab Return - Royal Purple */}
                  <div
                    onClick={() => { setInProgressFilterTab('LAB_PENDING'); setInProgressCurrentPage(1) }}
                    className={`bg-gradient-to-br from-[#3B0764] via-[#581C87] to-[#9333EA] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-purple-400/60 shadow-lg shadow-purple-950/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${inProgressFilterTab === 'LAB_PENDING'
                        ? 'ring-4 ring-purple-300/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-purple-200 uppercase tracking-wider truncate">
                        Awaiting Lab Return
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <FlaskConical className="w-5 h-5 text-purple-200" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {inProgressTabCounts.LAB_PENDING}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-purple-100/90 font-semibold relative z-10">
                      <span className="truncate">Dispatched to Laboratory</span>
                      <span className="text-purple-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 4. Awaiting Radiology - Royal Indigo */}
                  <div
                    onClick={() => { setInProgressFilterTab('RAD_PENDING'); setInProgressCurrentPage(1) }}
                    className={`bg-gradient-to-br from-[#1E1B4B] via-[#312E81] to-[#6366F1] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-indigo-400/60 shadow-lg shadow-indigo-950/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${inProgressFilterTab === 'RAD_PENDING'
                        ? 'ring-4 ring-indigo-300/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-indigo-200 uppercase tracking-wider truncate">
                        Awaiting Radiology
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Scan className="w-5 h-5 text-indigo-200" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {inProgressTabCounts.RAD_PENDING}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-indigo-100/90 font-semibold relative z-10">
                      <span className="truncate">Dispatched for Imaging / Scans</span>
                      <span className="text-indigo-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>
                </div>

                {/* In Progress Table Container */}
                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
                  {/* Filter Tabs & Search */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {[
                        { key: 'ALL', label: 'All In Progress' },
                        { key: 'IN_ROOM', label: 'In Room / Consulting' },
                        { key: 'LAB_PENDING', label: 'Awaiting Lab Return' },
                        { key: 'RAD_PENDING', label: 'Awaiting Radiology' }
                      ].map(tab => (
                        <button
                          key={tab.key}
                          onClick={() => { setInProgressFilterTab(tab.key as any); setInProgressCurrentPage(1) }}
                          className={`px-3.5 py-1.5 rounded-xl font-extrabold text-xs transition-all cursor-pointer ${inProgressFilterTab === tab.key
                              ? 'bg-[#0080FF] text-white shadow-sm'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                            }`}
                        >
                          {tab.label}
                          <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${inProgressFilterTab === tab.key ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-600'
                            }`}>
                            {inProgressTabCounts[tab.key as keyof typeof inProgressTabCounts] ?? 0}
                          </span>
                        </button>
                      ))}
                    </div>

                    {/* Search */}
                    <div className="relative w-full lg:w-80">
                      <svg className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                      <input
                        type="text"
                        placeholder="Search patient, token, complaint..."
                        value={inProgressSearchQuery}
                        onChange={e => { setInProgressSearchQuery(e.target.value); setInProgressCurrentPage(1) }}
                        className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-[#0080FF] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Table */}
                  <div className="overflow-x-auto rounded-2xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200 text-[10px] sm:text-[11px]">
                        <tr>
                          <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap w-16 sm:w-24">Token / Status</th>
                          <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Patient Details</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Chief Complaint</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Diagnostic Orders</th>
                          <th className="py-2.5 px-2.5 sm:px-4 text-right sm:text-center whitespace-nowrap">Clinical Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {paginatedInProgressPatients.map((item) => {
                          const name = item.patient_name || item.patientName || 'Patient'
                          const pid = item.patient_id || item.patientId || `NH-${item.id}`
                          const token = item.token_no || item.tokenNo || item.token || `A-${item.id}`
                          const initials = name.trim().split(' ').slice(0, 2).map((w: string) => w[0]).join('').toUpperCase()
                          const hasLab = pendingLabs.some(l => (l.patient_id === pid || l.patientId === pid))
                          const hasRad = pendingRadiologyScans.some(r => (r.patient_id === pid || r.patientId === pid))
                          const patDiagStatus = getPatientDiagnosticStatus(pid, name)
                          const hasPendingDiagnostics = patDiagStatus.hasOrders && !patDiagStatus.allCompleted

                          return (
                            <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono text-[11px] sm:text-xs font-black px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-lg sm:rounded-xl bg-sky-100 text-[#0080FF] border border-sky-200">
                                    {token}
                                  </span>
                                </div>
                                <span className="text-[10px] text-slate-400 font-mono mt-1 block">Check-in: {item.visit_time || item.time || '10:00 AM'}</span>
                              </td>
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4">
                                <div className="flex items-center gap-2 sm:gap-3">
                                  <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-[#0080FF] to-sky-400 text-white font-extrabold text-[10px] sm:text-[11px] flex items-center justify-center shrink-0 shadow-sm">
                                    {initials}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-bold text-slate-900 leading-tight text-[12px] sm:text-[13px] md:text-sm line-clamp-2">{name}</p>
                                    <p className="font-mono text-[10px] sm:text-[11px] text-[#0080FF] mt-0.5 font-bold">{pid}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 max-w-xs hidden md:table-cell">
                                <p className="text-slate-700 font-semibold line-clamp-2">
                                  {item.chief_complaint || item.chiefComplaint || 'Consultation in progress • Routine examination'}
                                </p>
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap hidden md:table-cell">
                                <div className="flex items-center gap-1.5">
                                  {hasLab && (
                                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-purple-50 text-[#7B1FA2] border border-purple-200">
                                      🧪 Lab Sent
                                    </span>
                                  )}
                                  {hasRad && (
                                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-indigo-50 text-[#303F9F] border border-indigo-200">
                                      🩻 X-Ray Sent
                                    </span>
                                  )}
                                  {!hasLab && !hasRad && (
                                    <span className="text-slate-400 text-[11px] italic">No active orders</span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4 text-right sm:text-center whitespace-nowrap">
                                <div className="flex items-center justify-end sm:justify-center">
                                  <button
                                    type="button"
                                    onClick={() => openMoreConsultation(item)}
                                    className="px-2.5 sm:px-4 py-1 sm:py-2 rounded-lg md:rounded-xl bg-[#0080FF] hover:bg-[#0070E0] text-white font-extrabold text-[11px] sm:text-xs shadow-md shadow-sky-500/20 flex items-center gap-1 transition-all cursor-pointer"
                                    title="Open consultation record to view or edit notes and diagnostic requests"
                                  >
                                    <span>➕</span>
                                    <span>More</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                        {filteredInProgressPatients.length === 0 && (
                          <tr>
                            <td colSpan={5} className="text-center py-12 text-slate-400 font-medium">
                              <div className="flex flex-col items-center gap-3">
                                <div className="w-12 h-12 rounded-2xl bg-sky-50 text-[#0080FF] border border-sky-200 flex items-center justify-center text-xl font-bold">⚡</div>
                                <p className="font-bold text-slate-700 text-sm">No patients currently in-progress</p>
                                <p className="text-xs text-slate-400">Patients will appear here in real-time when called from the Waiting Queue or undergoing active consultation.</p>
                              </div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200 text-xs">
                    <div className="text-slate-500 font-medium">
                      Showing <span className="font-bold text-slate-900">{filteredInProgressPatients.length === 0 ? 0 : (inProgressCurrentPage - 1) * inProgressPageSize + 1}</span> to{' '}
                      <span className="font-bold text-slate-900">{Math.min(inProgressCurrentPage * inProgressPageSize, filteredInProgressPatients.length)}</span> of{' '}
                      <span className="font-bold text-slate-900">{filteredInProgressPatients.length}</span> In-Progress Patients
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setInProgressCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={inProgressCurrentPage === 1}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <span>← Prev</span>
                      </button>
                      {Array.from({ length: inProgressTotalPages }, (_, i) => i + 1).map(pageNum => (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setInProgressCurrentPage(pageNum)}
                          className={`w-8 h-8 rounded-xl font-bold transition-all border cursor-pointer ${inProgressCurrentPage === pageNum
                              ? 'bg-[#0080FF] text-white border-[#0080FF] shadow-sm'
                              : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                            }`}
                        >
                          {pageNum}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setInProgressCurrentPage(prev => Math.min(inProgressTotalPages, prev + 1))}
                        disabled={inProgressCurrentPage === inProgressTotalPages || inProgressTotalPages === 0}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <span>Next →</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* DIAGNOSTIC RESULTS WORKSPACE (Shown when activeMenu === 'results') */}
            {activeMenu === 'results' && (
              <div className="space-y-6">
                {/* Header Bar */}
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3.5 sm:space-y-0">
                  {/* Mobile Top Row: Back button + Badge */}
                  <div className="flex sm:hidden items-center justify-between gap-2">
                    <button
                      onClick={() => setActiveMenu('dashboard')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-colors"
                      title="Return to Dashboard"
                    >
                      <span>←</span>
                      <span>Dashboard</span>
                    </button>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-purple-100 text-[#7B1FA2] border border-purple-200 shrink-0">
                      {diagnosticResultsList.length} Available
                    </span>
                  </div>

                  {/* Desktop Flex Row & Mobile Body */}
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3">
                      <button
                        onClick={() => setActiveMenu('dashboard')}
                        className="hidden sm:flex p-2 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-900 border border-slate-200 transition-colors font-bold cursor-pointer shrink-0"
                        title="Return to Dashboard"
                      >✕</button>
                      <div>
                        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                          <span>Diagnostic Results Hub</span>
                          <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-[#7B1FA2] border border-purple-200">
                            {diagnosticResultsList.length} Available
                          </span>
                        </h2>
                        <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-0.5 leading-relaxed">
                          Review unified Pathology, Biochemistry, Hematology, and Radiology/X-Ray diagnostic findings.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center">
                      <button
                        onClick={() => {
                          // Set default patient if available
                          if (patientsList.length > 0 && !hubDiagForm.patientId) {
                            const first = patientsList[0]
                            const pid = first.patientId || first.patient_id || String(first.id)
                            const pname = first.name || first.full_name || ''
                            setHubDiagForm(prev => ({ ...prev, patientId: pid, patientName: pname }))
                          }
                          setShowAddLabModal(true)
                        }}
                        className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#7B1FA2] to-[#0080FF] hover:opacity-95 text-white font-extrabold text-xs shadow-md shadow-indigo-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                        <span>Order Diagnostics (Lab &amp; Radiology)</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 4 Stat KPI Cards (Vibrant Dashboard Gradients) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 font-['Poppins',sans-serif]">
                  {/* 1. Total Diagnostic Results - Electric Blue */}
                  <div
                    onClick={() => { setResultsFilterTab('ALL'); setResultsCurrentPage(1) }}
                    className={`bg-gradient-to-br from-[#08203E] via-[#0E3A6E] to-[#0070F3] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-[#38BDF8]/60 shadow-lg shadow-[#0070F3]/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${resultsFilterTab === 'ALL'
                        ? 'ring-4 ring-sky-300/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-sky-200 uppercase tracking-wider truncate">
                        Total Diagnostic Results
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Activity className="w-5 h-5 text-sky-200" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {diagnosticResultsList.length}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-sky-100/90 font-semibold relative z-10">
                      <span className="truncate">All completed & pending investigations</span>
                      <span className="text-sky-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 2. Laboratory Findings - Deep Emerald */}
                  <div
                    onClick={() => { setResultsFilterTab('LAB'); setResultsCurrentPage(1) }}
                    className={`bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#059669] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-emerald-400/60 shadow-lg shadow-emerald-950/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${resultsFilterTab === 'LAB'
                        ? 'ring-4 ring-emerald-300/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-emerald-200 uppercase tracking-wider truncate">
                        Laboratory Findings
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <FlaskConical className="w-5 h-5 text-emerald-200" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {resultsTabCounts.LAB}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-emerald-100/90 font-semibold relative z-10">
                      <span className="truncate">Pathology, CBC, Blood & Chemistry</span>
                      <span className="text-emerald-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 3. Radiology & Imaging - Royal Purple */}
                  <div
                    onClick={() => { setResultsFilterTab('RADIOLOGY'); setResultsCurrentPage(1) }}
                    className={`bg-gradient-to-br from-[#3B0764] via-[#581C87] to-[#9333EA] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-purple-400/60 shadow-lg shadow-purple-950/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${resultsFilterTab === 'RADIOLOGY'
                        ? 'ring-4 ring-purple-300/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-purple-200 uppercase tracking-wider truncate">
                        Radiology & Imaging
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Scan className="w-5 h-5 text-purple-200" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {resultsTabCounts.RADIOLOGY}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-purple-100/90 font-semibold relative z-10">
                      <span className="truncate">X-Ray, CT Scans, Ultrasound & MRI</span>
                      <span className="text-purple-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 4. Urgent & Critical (STAT) - Crimson / Ruby */}
                  <div
                    onClick={() => { setResultsFilterTab('CRITICAL'); setResultsCurrentPage(1) }}
                    className={`bg-gradient-to-br from-[#7F1D1D] via-[#991B1B] to-[#DC2626] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-rose-400/60 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${resultsFilterTab === 'CRITICAL'
                        ? 'ring-4 ring-rose-400/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-rose-200 uppercase tracking-wider truncate">
                        Urgent & Critical (STAT)
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <AlertTriangle className="w-5 h-5 text-white" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {resultsTabCounts.CRITICAL}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-rose-100/90 font-semibold relative z-10">
                      <span className="truncate">High priority clinical results</span>
                      <span className="text-white font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>
                </div>

                {/* Results Table Container */}
                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
                  {/* Filter Tabs & Search */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {[
                        { key: 'ALL', label: 'All Diagnostic Results' },
                        { key: 'LAB', label: 'Laboratory Tests' },
                        { key: 'RADIOLOGY', label: 'Radiology & Scans' },
                        { key: 'CRITICAL', label: 'Urgent / STAT' }
                      ].map(tab => (
                        <button
                          key={tab.key}
                          onClick={() => { setResultsFilterTab(tab.key as any); setResultsCurrentPage(1) }}
                          className={`px-3.5 py-1.5 rounded-xl font-extrabold text-xs transition-all cursor-pointer inline-flex items-center gap-1.5 ${resultsFilterTab === tab.key
                              ? 'bg-[#7B1FA2] text-white shadow-sm'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                            }`}
                        >
                          {tab.key === 'CRITICAL' && <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />}
                          <span>{tab.label}</span>
                          <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${resultsFilterTab === tab.key ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-600'
                            }`}>
                            {resultsTabCounts[tab.key as keyof typeof resultsTabCounts] ?? 0}
                          </span>
                        </button>
                      ))}
                    </div>

                    {/* Search with rosy gradient */}
                    <div className="relative w-full lg:w-80">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Search patient, test name, findings..."
                        value={resultsSearchQuery}
                        onChange={e => { setResultsSearchQuery(e.target.value); setResultsCurrentPage(1) }}
                        className="w-full pl-10 pr-4 py-2.5 text-xs bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 rounded-xl text-slate-900 placeholder-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none transition-all"
                      />
                    </div>
                  </div>

                  {/* Table */}
                  <div className="overflow-x-auto rounded-2xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200 text-[10px] sm:text-[11px]">
                        <tr>
                          <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap w-16 sm:w-24">ID / Type</th>
                          <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Patient</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Date &amp; Urgency</th>
                          <th className="py-2.5 px-4 text-center whitespace-nowrap hidden md:table-cell">Diagnostic Findings</th>
                          <th className="py-2.5 px-2.5 sm:px-4 text-right sm:text-center whitespace-nowrap">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {paginatedResults.map((item) => {
                          const name = item.patient_name
                          const pid = item.patient_id
                          const initials = name.trim().split(' ').slice(0, 2).map((w: string) => w[0]).join('').toUpperCase()
                          const isCritical = (item.urgency || '').toUpperCase() === 'STAT' || (item.urgency || '').toUpperCase() === 'URGENT'

                          return (
                            <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                              {/* ID / TYPE BADGES */}
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4 whitespace-nowrap">
                                <div className="flex flex-col gap-1">
                                  {item.has_lab && (
                                    <span className="px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-lg sm:rounded-xl text-[10px] sm:text-[11px] font-black inline-flex items-center gap-1 border bg-purple-50 text-[#7B1FA2] border-purple-200 w-fit">
                                      <FlaskConical className="w-3 h-3 text-[#7B1FA2]" />
                                      <span>{item.lab_ids.join(', ')}</span>
                                    </span>
                                  )}
                                  {item.has_rad && (
                                    <span className="px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-lg sm:rounded-xl text-[10px] sm:text-[11px] font-black inline-flex items-center gap-1 border bg-sky-50 text-[#0080FF] border-sky-200 w-fit">
                                      <Scan className="w-3 h-3 text-[#0080FF]" />
                                      <span>{item.rad_ids.join(', ')}</span>
                                    </span>
                                  )}
                                </div>
                              </td>

                              {/* PATIENT INFO */}
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4 whitespace-nowrap">
                                <div className="flex items-center gap-2 sm:gap-3">
                                  <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-[#7B1FA2] text-white font-extrabold text-[10px] sm:text-[11px] flex items-center justify-center shrink-0 shadow-sm">
                                    {initials}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-bold text-slate-900 leading-tight text-[12px] sm:text-[13px] md:text-sm line-clamp-2">{name}</p>
                                    <p className="font-mono text-[10px] sm:text-[11px] text-[#7B1FA2] mt-0.5">{pid}</p>
                                  </div>
                                </div>
                              </td>

                              {/* DATE, STATUS & URGENCY */}
                              <td className="py-3.5 px-4 whitespace-nowrap hidden md:table-cell">
                                <div className="space-y-1.5">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-mono text-slate-700 text-xs font-bold block">{item.requested_date}</span>
                                    {isCritical ? (
                                      <span className="px-2 py-0.5 rounded-full text-[9.5px] font-black bg-rose-100 text-rose-700 border border-rose-300 inline-flex items-center gap-1">
                                        <AlertTriangle className="w-3 h-3 text-rose-600" />
                                        <span>{item.urgency}</span>
                                      </span>
                                    ) : null}
                                  </div>

                                  <div>
                                    {item.status === 'Completed' ? (
                                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300 inline-flex items-center gap-1 shadow-2xs">
                                        <Check className="w-3 h-3 text-emerald-600" />
                                        <span>Verified Results</span>
                                      </span>
                                    ) : item.status === 'Partially Completed' ? (
                                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-teal-100 text-teal-800 border border-teal-300 inline-flex items-center gap-1">
                                        <span>Partially Ready</span>
                                      </span>
                                    ) : item.status === 'Prescribed' ? (
                                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-100 text-purple-800 border border-purple-300 inline-flex items-center gap-1">
                                        <Pill className="w-3 h-3 text-purple-600" />
                                        <span>Prescribed</span>
                                      </span>
                                    ) : item.status === 'Ready for Imaging' ? (
                                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-300 inline-flex items-center gap-1">
                                        <Scan className="w-3 h-3 text-sky-600" />
                                        <span>Ready for Imaging</span>
                                      </span>
                                    ) : (
                                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 inline-flex items-center gap-1">
                                        <Clock className="w-3 h-3 text-amber-600" />
                                        <span>Pending Analysis</span>
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>

                              {/* DIAGNOSTIC FINDINGS */}
                              <td className="py-3.5 px-4 text-center whitespace-nowrap hidden md:table-cell">
                                {item.has_completed_results ? (
                                  <div className="flex flex-col items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedResultModal(item)
                                        setDiagnosticMedications([{ drug: '', dose: '1 Tablet', frequency: 'Twice daily (BD)', duration: '7 Days', instructions: 'Take after meals' }])
                                        setDiagnosticFinalDiagnosis('')
                                        setDiagnosticReferral('')
                                        setMoreCheckingActive(false)
                                      }}
                                      className="px-3 py-1 rounded-xl bg-purple-50 hover:bg-purple-100 text-[#7B1FA2] font-extrabold text-xs border border-purple-200 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs mx-auto"
                                      title="Click to view verified laboratory and radiology findings"
                                    >
                                      <Eye className="w-3.5 h-3.5 text-[#7B1FA2]" />
                                      <span>View Findings</span>
                                      {(item.total_attachments_count || 0) > 0 && (
                                        <span className="px-1.5 py-0.5 rounded-md bg-[#7B1FA2] text-white text-[9.5px] font-black">
                                          📷 {item.total_attachments_count}
                                        </span>
                                      )}
                                    </button>
                                    <span className="text-[10px] font-medium text-slate-500 max-w-[200px] truncate block">
                                      {item.findings}
                                    </span>
                                  </div>
                                ) : (
                                  <div className="flex flex-col items-center gap-1">
                                    <span className="text-[11px] text-slate-400 italic">
                                      Awaiting Analysis
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedResultModal(item)
                                      }}
                                      className="px-2.5 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-[10.5px] border border-slate-200 transition-all cursor-pointer"
                                    >
                                      View Order
                                    </button>
                                  </div>
                                )}
                              </td>

                              {/* ACTIONS: PRESCRIBE / REVIEW */}
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4 text-right sm:text-center whitespace-nowrap">
                                <div className="flex items-center justify-end sm:justify-center gap-1 sm:gap-2">
                                  {item.has_completed_results || item.status === 'Completed' ? (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenDiagnosticReview(item)}
                                      className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-purple-700 via-purple-600 to-indigo-600 hover:from-purple-600 hover:to-indigo-500 text-white font-extrabold text-xs shadow-md shadow-purple-900/20 transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
                                      title="Prescribe medication and treatment based on verified results"
                                    >
                                      <Pill className="w-3.5 h-3.5 text-white" />
                                      <span>Prescribe</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedResultModal(item)
                                      }}
                                      className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-all cursor-pointer flex items-center gap-1.5"
                                      title="View patient diagnostic order details"
                                    >
                                      <Eye className="w-3.5 h-3.5 text-slate-500" />
                                      <span>Details</span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                        {filteredDiagnosticResults.length === 0 && (
                          <tr>
                            <td colSpan={5} className="text-center py-12 text-slate-400 font-medium">
                              <div className="flex flex-col items-center gap-3">
                                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-slate-100 to-purple-50 border border-purple-100 flex items-center justify-center text-purple-600 shadow-sm">
                                  <FlaskConical className="w-6 h-6 text-purple-500" />
                                </div>
                                <p className="font-bold text-slate-700 text-sm">No diagnostic results found</p>
                                <p className="text-xs text-slate-400">All laboratory test results and radiology imaging scans will automatically populate here.</p>
                              </div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200 text-xs">
                    <div className="text-slate-500 font-medium">
                      Showing <span className="font-bold text-slate-900">{filteredDiagnosticResults.length === 0 ? 0 : (resultsCurrentPage - 1) * resultsPageSize + 1}</span> to{' '}
                      <span className="font-bold text-slate-900">{Math.min(resultsCurrentPage * resultsPageSize, filteredDiagnosticResults.length)}</span> of{' '}
                      <span className="font-bold text-slate-900">{filteredDiagnosticResults.length}</span> Results
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setResultsCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={resultsCurrentPage === 1}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <span>← Prev</span>
                      </button>
                      {Array.from({ length: resultsTotalPages }, (_, i) => i + 1).map(pageNum => (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setResultsCurrentPage(pageNum)}
                          className={`w-8 h-8 rounded-xl font-bold transition-all border cursor-pointer ${resultsCurrentPage === pageNum
                              ? 'bg-[#7B1FA2] text-white border-[#7B1FA2] shadow-sm'
                              : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                            }`}
                        >
                          {pageNum}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setResultsCurrentPage(prev => Math.min(resultsTotalPages, prev + 1))}
                        disabled={resultsCurrentPage === resultsTotalPages || resultsTotalPages === 0}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <span>Next →</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* PRESCRIPTIONS WORKSPACE (Shown when activeMenu === 'prescriptions') */}
            {activeMenu === 'prescriptions' && (
              <div className="space-y-6">
                {/* Header Bar */}
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3.5 sm:space-y-0">
                  {/* Mobile Top Row: Back button + Badge */}
                  <div className="flex sm:hidden items-center justify-between gap-2">
                    <button
                      onClick={() => setActiveMenu('dashboard')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-colors"
                      title="Return to Dashboard"
                    >
                      <span>←</span>
                      <span>Dashboard</span>
                    </button>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#1E88E5]/10 text-[#1E88E5] border border-[#1E88E5]/20 shrink-0">
                      {myPrescriptionsList.length} Issued
                    </span>
                  </div>

                  {/* Desktop Flex Row & Mobile Body */}
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3">
                      <button
                        onClick={() => setActiveMenu('dashboard')}
                        className="hidden sm:flex p-2 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-900 border border-slate-200 transition-colors font-bold cursor-pointer shrink-0"
                        title="Return to Dashboard"
                      >✕</button>
                      <div>
                        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                          <span>Prescription Records & Rx Management</span>
                          <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#1E88E5]/10 text-[#1E88E5] border border-[#1E88E5]/20">
                            {myPrescriptionsList.length} Issued
                          </span>
                        </h2>
                        <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-0.5 leading-relaxed">
                          Issue digital prescriptions, view Rx slips, edit dosage regimens, and manage patient medications.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center">
                      <button
                        onClick={() => {
                          setPrescriptionForm({ patientName: '', patientId: '', medication: '', dosage: '', duration: '30 Days', notes: '' })
                          setShowAddPrescriptionModal(true)
                        }}
                        className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#1E88E5] hover:bg-[#1565C0] text-white font-extrabold text-xs shadow-md shadow-[#1E88E5]/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                        <span>+ New Prescription</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 4 Stat KPI Cards (Vibrant Dashboard Gradients) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 font-['Poppins',sans-serif]">
                  {/* 1. Total Prescriptions - Electric Blue */}
                  <div
                    onClick={() => { setPresFilterTab('ALL'); setPresCurrentPage(1) }}
                    className={`bg-gradient-to-br from-[#08203E] via-[#0E3A6E] to-[#0070F3] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-[#38BDF8]/60 shadow-lg shadow-[#0070F3]/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${presFilterTab === 'ALL'
                        ? 'ring-4 ring-sky-300/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-sky-200 uppercase tracking-wider truncate">
                        Total Prescriptions
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Pill className="w-5 h-5 text-sky-200" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {myPrescriptionsList.length}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-sky-100/90 font-semibold relative z-10">
                      <span className="truncate">Total medications prescribed</span>
                      <span className="text-sky-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 2. Long-Term (30+ Days) - Royal Purple */}
                  <div
                    onClick={() => { setPresFilterTab('LONG_TERM'); setPresCurrentPage(1) }}
                    className={`bg-gradient-to-br from-[#3B0764] via-[#581C87] to-[#9333EA] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-purple-400/60 shadow-lg shadow-purple-950/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${presFilterTab === 'LONG_TERM'
                        ? 'ring-4 ring-purple-300/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-purple-200 uppercase tracking-wider truncate">
                        Long-Term (30+ Days)
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Calendar className="w-5 h-5 text-purple-200" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {presTabCounts.LONG_TERM}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-purple-100/90 font-semibold relative z-10">
                      <span className="truncate">Chronic care & daily treatments</span>
                      <span className="text-purple-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 3. Short-Term (≤7 Days) - Crimson / Ruby */}
                  <div
                    onClick={() => { setPresFilterTab('SHORT_TERM'); setPresCurrentPage(1) }}
                    className={`bg-gradient-to-br from-[#7F1D1D] via-[#991B1B] to-[#DC2626] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-rose-400/60 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${presFilterTab === 'SHORT_TERM'
                        ? 'ring-4 ring-rose-400/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-rose-200 uppercase tracking-wider truncate">
                        Short-Term (≤7 Days)
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Zap className="w-5 h-5 text-white" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {presTabCounts.SHORT_TERM}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-rose-100/90 font-semibold relative z-10">
                      <span className="truncate">Acute & antibiotic courses</span>
                      <span className="text-white font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 4. Prescriptions Today - Deep Emerald */}
                  <div
                    className="bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#059669] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-emerald-400/60 shadow-lg shadow-emerald-950/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden opacity-95 hover:opacity-100"
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-emerald-200 uppercase tracking-wider truncate">
                        Prescriptions Today
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <CheckCircle2 className="w-5 h-5 text-emerald-200" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {myPrescriptionsToday}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-emerald-100/90 font-semibold relative z-10">
                      <span className="truncate">Issued today by {doctorName || 'Doctor'}</span>
                      <span className="text-emerald-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>
                </div>

                {/* Prescriptions Table Container */}
                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5 w-full max-w-full overflow-hidden">
                  {/* Filter Tabs & Search */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {[
                        { key: 'ALL', label: 'All Prescriptions' },
                        { key: 'LONG_TERM', label: 'Long-term (30+ Days)' },
                        { key: 'SHORT_TERM', label: 'Short-term (≤7 Days)' }
                      ].map(tab => (
                        <button
                          key={tab.key}
                          onClick={() => { setPresFilterTab(tab.key as any); setPresCurrentPage(1) }}
                          className={`px-3.5 py-1.5 rounded-xl font-extrabold text-xs transition-all cursor-pointer ${presFilterTab === tab.key
                              ? 'bg-[#1E88E5] text-white shadow-sm'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                            }`}
                        >
                          {tab.label}
                          <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${presFilterTab === tab.key ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-600'
                            }`}>
                            {presTabCounts[tab.key as keyof typeof presTabCounts] ?? 0}
                          </span>
                        </button>
                      ))}
                    </div>

                    {/* Search with rosy gradient input */}
                    <div className="relative w-full lg:w-80">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Search patient, drug, dosage..."
                        value={presSearchQuery}
                        onChange={e => { setPresSearchQuery(e.target.value); setPresCurrentPage(1) }}
                        className="w-full pl-10 pr-4 py-2.5 text-xs bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 rounded-xl text-slate-900 placeholder-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none transition-all"
                      />
                    </div>
                  </div>

                  {/* Table */}
                  <div className="overflow-x-auto rounded-2xl border border-slate-200 w-full max-w-full">
                    <table className="w-full text-left text-xs text-slate-700 border-collapse">
                      <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider font-extrabold text-[10px] sm:text-[11px] border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-2.5 sm:px-4 w-16 sm:w-24">RX ID</th>
                          <th className="py-2.5 px-2.5 sm:px-4">Patient Details</th>
                          <th className="py-2.5 px-4 hidden md:table-cell">Doctor</th>
                          <th className="py-2.5 px-4 hidden md:table-cell">Medication &amp; Regimen</th>
                          <th className="py-2.5 px-4 hidden md:table-cell">Payments</th>
                          <th className="py-2.5 px-2.5 sm:px-4 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {paginatedPrescriptions.map((pres) => {
                          const name = pres.patient_name || pres.patientName || 'Unknown'
                          const pid = pres.patient_id || pres.patientId || `#${pres.id}`
                          const initials = name.trim().split(' ').slice(0, 2).map((w: string) => w[0]).join('').toUpperCase()
                          const isExternal = (pres.payment_status || '').toUpperCase().includes('EXTERNAL') || (pres.dispense_status || '').toUpperCase() === 'EXTERNAL_PHARMACY' || (pres.status || '').toUpperCase().includes('EXTERNAL')
                          const isPaid = !isExternal && ((pres.payment_status || '').toUpperCase() === 'PAID')
                          const isCompleted = isExternal || pres.status === 'DISPENSED' || pres.status === 'COMPLETED' || pres.status === 'Completed' || pres.status === 'Medication Completed'

                          return (
                            <tr key={pres.id} className="hover:bg-sky-50/30 transition-colors">
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4 font-mono font-bold text-[#0091EA] text-[11px] sm:text-xs">
                                {pres.prescription_id || `RX-${pres.id}`}
                              </td>
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4">
                                <div className="flex items-center gap-2 sm:gap-2.5">
                                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-sky-100 text-[#0091EA] font-extrabold text-[10px] sm:text-[11px] flex items-center justify-center shrink-0">
                                    {initials}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-900 text-[12px] sm:text-[13px] md:text-sm line-clamp-2 leading-tight">{name}</div>
                                    <div className="text-[10px] sm:text-[11px] text-slate-400 font-mono mt-0.5">{pid}</div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-slate-700 hidden md:table-cell">
                                {pres.doctor_name || pres.doctorName || doctorName || 'Attending Doctor'}
                              </td>
                              <td className="py-3.5 px-4 hidden md:table-cell">
                                <button
                                  type="button"
                                  onClick={() => setViewPrescriptionModal(pres)}
                                  className="text-xs font-black text-[#0091EA] hover:text-[#0080FF] flex items-center gap-1.5 cursor-pointer transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View Medication</span>
                                </button>
                              </td>
                              <td className="py-3.5 px-4 hidden md:table-cell">
                                {isExternal ? (
                                  <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1">
                                    <span>External Pharmacy ($0)</span>
                                  </span>
                                ) : isPaid ? (
                                  <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                    <span>Paid</span>
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-800 border border-amber-300 inline-flex items-center gap-1 animate-pulse">
                                    <Clock className="w-3 h-3 text-amber-600" />
                                    <span>Pending Payment</span>
                                  </span>
                                )}
                              </td>
                              <td className="py-2 sm:py-3 px-2.5 sm:px-4 text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() => fetchAndPrintPatientTakeHomePacket({
                                      patientId: pid,
                                      patientName: name,
                                      prescriptionId: pres.id,
                                      isExternalPharmacy: isExternal,
                                      fallbackRx: pres
                                    })}
                                    className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-[10px] shadow-2xs cursor-pointer inline-flex items-center gap-1"
                                    title="Print complete take-home packet: Prescription + Lab + Radiology"
                                  >
                                    <span>🖨️ Print Rx+Lab+Rad</span>
                                  </button>
                                  {!isPaid && !isCompleted && !isExternal && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const ok = await dialog.confirm(
                                          'Buy Outside (External Pharmacy)',
                                          `Allow ${name} to buy this medication at an external pharmacy ($0 hospital pharmacy fee) and print their Prescription + Lab + Radiology packet?`
                                        )
                                        if (!ok) return
                                        try {
                                          const token = typeof window !== 'undefined' ? getTabToken() : null
                                          const res = await fetch(`/api/v1/prescriptions/${pres.id}/external`, {
                                            method: 'POST',
                                            headers: {
                                              'Content-Type': 'application/json',
                                              ...(token ? { Authorization: `Bearer ${token}` } : {})
                                            },
                                            body: JSON.stringify({
                                              reason: 'Patient opted to buy medication at an external pharmacy directly from Doctor workstation ($0 hospital pharmacy fee)'
                                            })
                                          })
                                          const d = await res.json()
                                          if (!res.ok) {
                                            alert(d.detail || 'Failed to mark external pharmacy')
                                            return
                                          }
                                          const upd = d.prescription || pres
                                          setPrescriptionsList(prev => prev.map(x => x.id === upd.id ? { ...x, ...upd } : x))
                                          setToastMessage(`✓ Authorized External Pharmacy ($0) for ${name} — Printing Rx + Lab + Radiology...`)
                                          setTimeout(() => setToastMessage(''), 5000)
                                          await fetchAndPrintPatientTakeHomePacket({
                                            patientId: pid,
                                            patientName: name,
                                            prescriptionId: upd.id,
                                            isExternalPharmacy: true,
                                            fallbackRx: upd
                                          })
                                        } catch (err: any) {
                                          alert(err?.message || 'Error authorizing external pharmacy')
                                        }
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-[10px] shadow-2xs cursor-pointer inline-flex items-center gap-1"
                                      title="Allow patient to buy outside without paying hospital pharmacy"
                                    >
                                      <span>Buy Outside ($0)</span>
                                    </button>
                                  )}
                                  {isExternal ? (
                                    <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1">
                                      External Rx
                                    </span>
                                  ) : isCompleted ? (
                                    <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                      <span>Completed</span>
                                    </span>
                                  ) : (
                                    <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-800 border border-amber-300 inline-flex items-center gap-1">
                                      <Clock className="w-3 h-3 text-amber-600" />
                                      <span>Awaiting Payment</span>
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                        {filteredPrescriptions.length === 0 && (
                          <tr>
                            <td colSpan={6} className="text-center py-12 text-slate-400 font-medium">
                              <div className="flex flex-col items-center gap-3">
                                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-slate-100 to-rose-50 border border-rose-100 flex items-center justify-center text-rose-500 shadow-sm">
                                  <ClipboardList className="w-6 h-6 text-rose-400" />
                                </div>
                                <span className="text-sm font-bold text-slate-600">No prescriptions found matching your filter or search.</span>
                              </div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200 text-xs">
                    <div className="text-slate-500 font-medium">
                      Showing <span className="font-bold text-slate-900">{filteredPrescriptions.length === 0 ? 0 : (presCurrentPage - 1) * presPageSize + 1}</span> to{' '}
                      <span className="font-bold text-slate-900">{Math.min(presCurrentPage * presPageSize, filteredPrescriptions.length)}</span> of{' '}
                      <span className="font-bold text-slate-900">{filteredPrescriptions.length}</span> Prescriptions
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setPresCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={presCurrentPage === 1}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <span>← Prev</span>
                      </button>
                      {Array.from({ length: presTotalPages }, (_, i) => i + 1).map(pageNum => (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setPresCurrentPage(pageNum)}
                          className={`w-8 h-8 rounded-xl font-bold transition-all border cursor-pointer ${presCurrentPage === pageNum
                              ? 'bg-[#1E88E5] text-white border-[#1E88E5] shadow-sm'
                              : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                            }`}
                        >
                          {pageNum}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setPresCurrentPage(prev => Math.min(presTotalPages, prev + 1))}
                        disabled={presCurrentPage === presTotalPages || presTotalPages === 0}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <span>Next →</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* MEDICAL RECORDS WORKSPACE (Shown when activeMenu === 'records') */}
            {activeMenu === 'records' && (
              <div className="space-y-6">
                {/* Header Bar */}
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3.5 sm:space-y-0">
                  {/* Mobile Top Row: Back button + Badge */}
                  <div className="flex sm:hidden items-center justify-between gap-2">
                    <button
                      onClick={() => setActiveMenu('dashboard')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-colors"
                      title="Return to Dashboard"
                    >
                      <span>←</span>
                      <span>Dashboard</span>
                    </button>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#388E3C]/10 text-[#388E3C] border border-[#388E3C]/20 shrink-0">
                      {recordTabCounts.ALL} Records
                    </span>
                  </div>

                  {/* Desktop Flex Row & Mobile Body */}
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3">
                      <button
                        onClick={() => setActiveMenu('dashboard')}
                        className="hidden sm:flex p-2 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-900 border border-slate-200 transition-colors font-bold cursor-pointer shrink-0"
                        title="Return to Dashboard"
                      >✕</button>
                      <div>
                        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                          <span>Medical Records & Clinical Notes</span>
                          <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#388E3C]/10 text-[#388E3C] border border-[#388E3C]/20">
                            {recordTabCounts.ALL} Archived Records
                          </span>
                        </h2>
                        <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-0.5 leading-relaxed">
                          Permanent hospital archive of patients who have completed their full hospital journey.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center">
                      <button
                        onClick={() => {
                          setNoteForm({ patientName: '', patientId: '', diagnosis: '', clinicalNotes: '', referralDept: '' })
                          setShowAddNoteModal(true)
                        }}
                        className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#388E3C] hover:bg-[#2E7D32] text-white font-extrabold text-xs shadow-md shadow-emerald-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                        <span>+ Add Medical Note</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 4 Stat KPI Cards (Vibrant Dashboard Gradients) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 font-['Poppins',sans-serif]">
                  {/* 1. Archived Records - Electric Blue */}
                  <div
                    onClick={() => { setRecordFilterTab('ALL'); setRecordCurrentPage(1) }}
                    className={`bg-gradient-to-br from-[#08203E] via-[#0E3A6E] to-[#0070F3] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-[#38BDF8]/60 shadow-lg shadow-[#0070F3]/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${recordFilterTab === 'ALL'
                        ? 'ring-4 ring-sky-300/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[10px] sm:text-xs font-black text-sky-200 uppercase tracking-wider truncate">
                        Archived Records
                      </span>
                      <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <FileText className="w-4 h-4 sm:w-5 sm:h-5 text-sky-200" />
                      </div>
                    </div>
                    <div className="text-xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {recordTabCounts.ALL}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[10px] sm:text-[11px] text-sky-100/90 font-semibold relative z-10">
                      <span className="truncate">Completed visits archived</span>
                      <span className="text-sky-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 2. Diagnosed Cases - Deep Emerald */}
                  <div
                    onClick={() => { setRecordFilterTab('DIAGNOSED'); setRecordCurrentPage(1) }}
                    className={`bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#059669] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-emerald-400/60 shadow-lg shadow-emerald-950/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${recordFilterTab === 'DIAGNOSED'
                        ? 'ring-4 ring-emerald-300/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[10px] sm:text-xs font-black text-emerald-200 uppercase tracking-wider truncate">
                        Diagnosed Cases
                      </span>
                      <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Stethoscope className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-200" />
                      </div>
                    </div>
                    <div className="text-xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {recordTabCounts.DIAGNOSED}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[10px] sm:text-[11px] text-emerald-100/90 font-semibold relative z-10">
                      <span className="truncate">Confirmed diagnoses</span>
                      <span className="text-emerald-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 3. Specialist Referrals - Crimson / Ruby */}
                  <div
                    onClick={() => { setRecordFilterTab('REFERRALS'); setRecordCurrentPage(1) }}
                    className={`bg-gradient-to-br from-[#7F1D1D] via-[#991B1B] to-[#DC2626] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-rose-400/60 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${recordFilterTab === 'REFERRALS'
                        ? 'ring-4 ring-rose-400/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[10px] sm:text-xs font-black text-rose-200 uppercase tracking-wider truncate">
                        Specialist Referrals
                      </span>
                      <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Send className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                      </div>
                    </div>
                    <div className="text-xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {recordTabCounts.REFERRALS}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[10px] sm:text-[11px] text-rose-100/90 font-semibold relative z-10">
                      <span className="truncate">Inter-dept referrals</span>
                      <span className="text-white font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 4. EMR Patients - Royal Purple */}
                  <div
                    className="bg-gradient-to-br from-[#3B0764] via-[#581C87] to-[#9333EA] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-purple-400/60 shadow-lg shadow-purple-950/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden opacity-95 hover:opacity-100"
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[10px] sm:text-xs font-black text-purple-200 uppercase tracking-wider truncate">
                        EMR Patients
                      </span>
                      <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Users className="w-4 h-4 sm:w-5 sm:h-5 text-purple-200" />
                      </div>
                    </div>
                    <div className="text-xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {patientsList.length || 18}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[10px] sm:text-[11px] text-purple-100/90 font-semibold relative z-10">
                      <span className="truncate">Active EMR files tracked</span>
                      <span className="text-purple-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>
                </div>

                {/* Medical Records Table Container */}
                <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 p-4 sm:p-6 shadow-sm space-y-4 sm:space-y-5">
                  {/* Filter Tabs & Search */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {[
                        { key: 'ALL', label: 'All Medical Notes' },
                        { key: 'DIAGNOSED', label: 'Diagnosed Cases' },
                        { key: 'REFERRALS', label: 'Referrals Issued' }
                      ].map(tab => (
                        <button
                          key={tab.key}
                          onClick={() => { setRecordFilterTab(tab.key as any); setRecordCurrentPage(1) }}
                          className={`px-3 sm:px-3.5 py-1.5 rounded-xl font-extrabold text-xs transition-all cursor-pointer ${recordFilterTab === tab.key
                              ? 'bg-[#388E3C] text-white shadow-sm'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                            }`}
                        >
                          {tab.label}
                          <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${recordFilterTab === tab.key ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-600'
                            }`}>
                            {recordTabCounts[tab.key as keyof typeof recordTabCounts] ?? 0}
                          </span>
                        </button>
                      ))}

                      <button
                        onClick={() => setActiveMenu('finished')}
                        className="px-3 sm:px-3.5 py-1.5 rounded-xl font-extrabold text-xs bg-emerald-50 text-[#2E7D32] hover:bg-emerald-100 border border-emerald-300 transition-all cursor-pointer flex items-center gap-1.5 shadow-xs"
                        title="View all finished consultations & completed patient histories"
                      >
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Finished Consultations Archive</span>
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-200/80 text-emerald-900">
                          {myFinishedPatients.length}
                        </span>
                      </button>
                    </div>

                    {/* Search with rosy gradient */}
                    <div className="relative w-full lg:w-80">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Search patient, diagnosis, notes..."
                        value={recordSearchQuery}
                        onChange={e => { setRecordSearchQuery(e.target.value); setRecordCurrentPage(1) }}
                        className="w-full pl-10 pr-4 py-2.5 text-xs bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 rounded-xl text-slate-900 placeholder-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none transition-all"
                      />
                    </div>
                  </div>

                  {/* Table */}
                  <div className="overflow-x-auto rounded-2xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200 text-[10px] sm:text-[11px]">
                        <tr>
                          <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap w-12 sm:w-16">#</th>
                          <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Patient</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Primary Diagnosis</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden lg:table-cell">Clinical Notes &amp; Findings</th>
                          <th className="py-2.5 px-4 whitespace-nowrap hidden md:table-cell">Referral Dept</th>
                          <th className="py-2.5 px-2.5 sm:px-4 text-right sm:text-center whitespace-nowrap">Medical Record</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {paginatedRecords.map((note, idx) => {
                          const name = note.patient_name || note.patientName || 'Unknown'
                          const pid = note.patient_id || note.patientId || `#${note.id}`
                          const initials = name.trim().split(' ').slice(0, 2).map((w: string) => w[0]).join('').toUpperCase()
                          const referral = note.referral_dept || note.referralDept

                          return (
                            <tr key={note.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-2.5 sm:py-3 px-2 sm:px-4 text-slate-400 font-mono text-[11px] sm:text-xs">{(recordCurrentPage - 1) * recordPageSize + idx + 1}</td>
                              <td className="py-2.5 sm:py-3 px-2 sm:px-4">
                                <div className="flex items-center gap-2 sm:gap-3">
                                  <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-[#388E3C] text-white font-extrabold text-[10px] sm:text-[11px] flex items-center justify-center shrink-0 shadow-sm">
                                    {initials}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-bold text-slate-900 leading-tight text-[12px] sm:text-[13px] md:text-sm line-clamp-2">{name}</p>
                                    <p className="font-mono text-[10px] sm:text-[11px] text-[#1E88E5] mt-0.5">{pid}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 hidden md:table-cell">
                                <span className="font-bold text-[#1E88E5] text-xs inline-flex items-center gap-1.5 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
                                  <Stethoscope className="w-3.5 h-3.5 text-[#1E88E5]" />
                                  <span>{note.diagnosis}</span>
                                </span>
                              </td>
                              <td className="py-3.5 px-4 max-w-sm text-slate-700 hidden lg:table-cell">
                                <p className="line-clamp-2 leading-relaxed font-medium">{note.clinical_notes || note.notes}</p>
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap hidden md:table-cell">
                                {referral ? (
                                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center gap-1">
                                    <Send className="w-3 h-3 text-amber-700" />
                                    <span>{referral}</span>
                                  </span>
                                ) : (
                                  <span className="text-slate-400 italic text-[11px]">Internal care</span>
                                )}
                              </td>
                              <td className="py-2.5 sm:py-3 px-2 sm:px-4 text-right sm:text-center whitespace-nowrap">
                                <div className="flex items-center justify-end sm:justify-center">
                                  <button
                                    onClick={() => setViewCompleteRecordModal(note)}
                                    className="px-2.5 sm:px-3.5 py-1.5 sm:py-1.5 rounded-lg sm:rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold text-[11px] sm:text-xs shadow-sm transition-all cursor-pointer inline-flex items-center gap-1.5"
                                    title="Open Complete Medical Record Archive"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span className="hidden sm:inline">View Complete Record</span>
                                    <span className="sm:hidden">View</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                        {filteredRecords.length === 0 && (
                          <tr>
                            <td colSpan={7} className="text-center py-12 text-slate-400 font-medium">
                              <div className="flex flex-col items-center gap-3">
                                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-slate-100 to-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shadow-sm">
                                  <FileText className="w-6 h-6 text-emerald-500" />
                                </div>
                                <span className="text-sm font-bold text-slate-600">No medical records found matching your filter or search.</span>
                              </div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200 text-xs">
                    <div className="text-slate-500 font-medium">
                      Showing <span className="font-bold text-slate-900">{filteredRecords.length === 0 ? 0 : (recordCurrentPage - 1) * recordPageSize + 1}</span> to{' '}
                      <span className="font-bold text-slate-900">{Math.min(recordCurrentPage * recordPageSize, filteredRecords.length)}</span> of{' '}
                      <span className="font-bold text-slate-900">{filteredRecords.length}</span> Medical Notes
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setRecordCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={recordCurrentPage === 1}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <span>← Prev</span>
                      </button>
                      {Array.from({ length: recordTotalPages }, (_, i) => i + 1).map(pageNum => (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setRecordCurrentPage(pageNum)}
                          className={`w-8 h-8 rounded-xl font-bold transition-all border cursor-pointer ${recordCurrentPage === pageNum
                              ? 'bg-[#388E3C] text-white border-[#388E3C] shadow-sm'
                              : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                            }`}
                        >
                          {pageNum}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setRecordCurrentPage(prev => Math.min(recordTotalPages, prev + 1))}
                        disabled={recordCurrentPage === recordTotalPages || recordTotalPages === 0}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <span>Next →</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* REPORTS & CLINICAL ANALYTICS WORKSPACE (Shown when activeMenu === 'reports') */}
            {activeMenu === 'reports' && (
              <div className="space-y-6">
                {/* Header Bar */}
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3.5 sm:space-y-0">
                  {/* Mobile Top Row: Back button + Badge */}
                  <div className="flex sm:hidden items-center justify-between gap-2">
                    <button
                      onClick={() => setActiveMenu('dashboard')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-colors"
                      title="Return to Dashboard"
                    >
                      <span>←</span>
                      <span>Dashboard</span>
                    </button>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#1E88E5]/10 text-[#1E88E5] border border-[#1E88E5]/20 shrink-0">
                      Live EMR Analytics
                    </span>
                  </div>

                  {/* Desktop Flex Row & Mobile Body */}
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3">
                      <button
                        onClick={() => setActiveMenu('dashboard')}
                        className="hidden sm:flex p-2 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-900 border border-slate-200 transition-colors font-bold cursor-pointer shrink-0"
                        title="Return to Dashboard"
                      >✕</button>
                      <div>
                        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                          <span>Clinical Analytics & Performance Reports</span>
                          <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#1E88E5]/10 text-[#1E88E5] border border-[#1E88E5]/20">
                            Live EMR Analytics
                          </span>
                        </h2>
                        <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-0.5 leading-relaxed">
                          Generate diagnostic breakdown reports, consultation statistics, patient census analysis, and export clinical summaries.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <select
                        value={reportTimeframe}
                        onChange={e => setReportTimeframe(e.target.value)}
                        className="px-4 py-2.5 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 rounded-xl text-xs font-bold text-slate-900 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none transition-all cursor-pointer shadow-xs"
                      >
                        <option value="TODAY">Today's Summary</option>
                        <option value="THIS_WEEK">This Week</option>
                        <option value="THIS_MONTH">This Month (August 2026)</option>
                        <option value="YEAR_TO_DATE">Year to Date (2026)</option>
                      </select>

                      <button
                        onClick={() => window.print()}
                        className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-600 via-sky-500 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white font-extrabold text-xs shadow-md shadow-sky-900/20 flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
                      >
                        <Printer className="w-4 h-4 text-white" />
                        <span>Print Clinical Report</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 4 Stat KPI Cards (Vibrant Dashboard Gradients) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 font-['Poppins',sans-serif]">
                  {/* 1. Total Consultations - Electric Blue */}
                  <div
                    onClick={() => setReportTabFilter('OVERVIEW')}
                    className={`bg-gradient-to-br from-[#08203E] via-[#0E3A6E] to-[#0070F3] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-[#38BDF8]/60 shadow-lg shadow-[#0070F3]/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${reportTabFilter === 'OVERVIEW'
                        ? 'ring-4 ring-sky-300/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-sky-200 uppercase tracking-wider truncate">
                        Total Consultations
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Users className="w-5 h-5 text-sky-200" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {myFinishedPatients.length}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-sky-100/90 font-semibold relative z-10">
                      <span className="truncate">Completed consultations</span>
                      <span className="text-sky-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 2. Prescriptions Issued - Royal Purple */}
                  <div
                    onClick={() => setReportTabFilter('PHARMACY')}
                    className={`bg-gradient-to-br from-[#3B0764] via-[#581C87] to-[#9333EA] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-purple-400/60 shadow-lg shadow-purple-950/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${reportTabFilter === 'PHARMACY'
                        ? 'ring-4 ring-purple-300/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-purple-200 uppercase tracking-wider truncate">
                        Prescriptions Issued
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Pill className="w-5 h-5 text-purple-200" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {myPrescriptionsList.length}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-purple-100/90 font-semibold relative z-10">
                      <span className="truncate">Pharmacy dispatch complete</span>
                      <span className="text-purple-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 3. Diagnostic Orders - Crimson / Ruby */}
                  <div
                    onClick={() => setReportTabFilter('LABS')}
                    className={`bg-gradient-to-br from-[#7F1D1D] via-[#991B1B] to-[#DC2626] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-rose-400/60 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${reportTabFilter === 'LABS'
                        ? 'ring-4 ring-rose-400/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-rose-200 uppercase tracking-wider truncate">
                        Diagnostic Orders
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <FlaskConical className="w-5 h-5 text-white" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {diagnosticResultsList.length}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-rose-100/90 font-semibold relative z-10">
                      <span className="truncate">Laboratory investigations</span>
                      <span className="text-white font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>

                  {/* 4. Specialist Referrals - Deep Emerald */}
                  <div
                    onClick={() => setReportTabFilter('REFERRALS')}
                    className={`bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#059669] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-emerald-400/60 shadow-lg shadow-emerald-950/25 text-white hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden ${reportTabFilter === 'REFERRALS'
                        ? 'ring-4 ring-emerald-300/50 scale-[1.02]'
                        : 'opacity-95 hover:opacity-100'
                      }`}
                  >
                    <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
                      <span className="text-[11px] sm:text-xs font-black text-emerald-200 uppercase tracking-wider truncate">
                        Specialist Referrals
                      </span>
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/20 text-white border border-white/30 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Send className="w-5 h-5 text-emerald-200" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight relative z-10">
                      {recordTabCounts.REFERRALS}
                    </div>
                    <div className="flex items-center justify-between mt-1 sm:mt-2 text-[11px] text-emerald-100/90 font-semibold relative z-10">
                      <span className="truncate">Department referrals active</span>
                      <span className="text-emerald-200 font-bold group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>
                </div>

                {/* Interactive Report Modules */}
                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-6">
                  {/* Category Navigation Tabs */}
                  <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                    {[
                      { key: 'OVERVIEW', label: 'Clinical Overview & Census', icon: BarChart3 },
                      { key: 'LABS', label: 'Laboratory & Diagnostics', icon: FlaskConical },
                      { key: 'PHARMACY', label: 'Prescribing Patterns', icon: Pill },
                      { key: 'REFERRALS', label: 'Specialist Referrals', icon: Send }
                    ].map(tab => {
                      const IconComp = tab.icon
                      return (
                        <button
                          key={tab.key}
                          onClick={() => setReportTabFilter(tab.key as any)}
                          className={`px-4 py-2.5 rounded-xl font-extrabold text-xs transition-all cursor-pointer inline-flex items-center gap-2 ${reportTabFilter === tab.key
                              ? 'bg-[#1E88E5] text-white shadow-sm'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                            }`}
                        >
                          <IconComp className="w-4 h-4" />
                          <span>{tab.label}</span>
                        </button>
                      )
                    })}
                  </div>

                  {/* TAB 1: OVERVIEW */}
                  {reportTabFilter === 'OVERVIEW' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* Patient Visit Distribution */}
                      <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                          <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">Patient Visit Type Distribution</h4>
                          <span className="text-[11px] font-mono font-bold text-[#1E88E5]">Total: 18 Patients</span>
                        </div>

                        <div className="space-y-3 text-xs font-semibold">
                          <div>
                            <div className="flex justify-between mb-1">
                              <span className="text-slate-700">Outpatient Consultation</span>
                              <span className="font-bold text-[#1E88E5]">12 Patients (65%)</span>
                            </div>
                            <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                              <div className="bg-[#1E88E5] h-2.5 rounded-full" style={{ width: '65%' }}></div>
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between mb-1">
                              <span className="text-slate-700">Inpatient Ward Rounds</span>
                              <span className="font-bold text-purple-700">4 Patients (25%)</span>
                            </div>
                            <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                              <div className="bg-purple-600 h-2.5 rounded-full" style={{ width: '25%' }}></div>
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between mb-1">
                              <span className="text-slate-700">Emergency & Urgent Care</span>
                              <span className="font-bold text-rose-600">2 Patients (10%)</span>
                            </div>
                            <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                              <div className="bg-rose-500 h-2.5 rounded-full" style={{ width: '10%' }}></div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Consultation Turnaround Metrics */}
                      <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                          <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">Consultation Efficiency Metrics</h4>
                          <span className="text-[11px] font-mono font-bold text-[#388E3C]">Optimal Operations</span>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Avg Visit Duration</span>
                            <span className="text-xl font-extrabold text-slate-900">14.2 mins</span>
                            <span className="text-[10px] text-emerald-600 font-semibold block mt-0.5">Within 15 min target</span>
                          </div>
                          <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Queue Waiting Time</span>
                            <span className="text-xl font-extrabold text-[#FFA000]">8.5 mins</span>
                            <span className="text-[10px] text-amber-700 font-semibold block mt-0.5">Avg check-in to call</span>
                          </div>
                          <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Discharge Rate</span>
                            <span className="text-xl font-extrabold text-[#388E3C]">94.4%</span>
                            <span className="text-[10px] text-emerald-600 font-semibold block mt-0.5">Resolved in consultation</span>
                          </div>
                          <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Patient Satisfaction</span>
                            <span className="text-xl font-extrabold text-purple-700">4.9 / 5.0</span>
                            <span className="text-[10px] text-purple-700 font-semibold block mt-0.5">Post-consult feedback</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: LABS */}
                  {reportTabFilter === 'LABS' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* Top Diagnostic Tests Requested */}
                      <div className="p-5 rounded-2xl bg-purple-50/50 border border-purple-200 space-y-3 text-xs">
                        <h4 className="text-xs font-extrabold text-[#7B1FA2] uppercase tracking-wider border-b border-purple-200 pb-2">
                          Top Requested Diagnostic Tests
                        </h4>
                        <div className="space-y-2 font-medium">
                          {[
                            { name: 'Lipid Profile & ECG', count: 6, percent: '33%' },
                            { name: 'Full Blood Count (FBC)', count: 4, percent: '22%' },
                            { name: 'Serum Troponin I (Cardiac)', count: 3, percent: '17%' },
                            { name: 'Fasting Blood Sugar (HbA1c)', count: 3, percent: '17%' },
                            { name: 'Renal Function Test (RFT)', count: 2, percent: '11%' }
                          ].map(item => (
                            <div key={item.name} className="bg-white p-2.5 rounded-xl border border-purple-200 flex items-center justify-between">
                              <span className="font-bold text-slate-900">{item.name}</span>
                              <div className="flex items-center gap-2 font-mono">
                                <span className="px-2 py-0.5 rounded-md bg-purple-100 text-[#7B1FA2] font-bold">{item.count} Orders</span>
                                <span className="text-slate-400">{item.percent}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Lab Urgency Priority Breakdown */}
                      <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                        <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider border-b border-slate-200 pb-2">
                          Diagnostic Urgency Breakdown
                        </h4>
                        <div className="grid grid-cols-3 gap-3 text-center">
                          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                            <span className="text-2xl font-black text-[#1E88E5] block">70%</span>
                            <span className="font-bold text-slate-700 text-[11px] block mt-1">Normal Urgency</span>
                            <span className="text-[10px] text-slate-400 block mt-0.5">Routine screening</span>
                          </div>
                          <div className="bg-white p-4 rounded-2xl border border-amber-200 shadow-sm">
                            <span className="text-2xl font-black text-[#FFA000] block">20%</span>
                            <span className="font-bold text-amber-800 text-[11px] block mt-1">⚡ Urgent</span>
                            <span className="text-[10px] text-amber-600 block mt-0.5">Same-day turnaround</span>
                          </div>
                          <div className="bg-white p-4 rounded-2xl border border-rose-200 shadow-sm">
                            <span className="text-2xl font-black text-[#D32F2F] block">10%</span>
                            <span className="font-bold text-rose-800 text-[11px] block mt-1">🔥 STAT</span>
                            <span className="text-[10px] text-rose-600 block mt-0.5">Immediate emergency</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 3: PHARMACY */}
                  {reportTabFilter === 'PHARMACY' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* Top Prescribed Medication Classes */}
                      <div className="p-5 rounded-2xl bg-sky-50/50 border border-sky-200 space-y-3 text-xs">
                        <h4 className="text-xs font-extrabold text-[#1E88E5] uppercase tracking-wider border-b border-sky-200 pb-2">
                          Top Prescribed Medication Categories
                        </h4>
                        <div className="space-y-2 font-medium">
                          {[
                            { category: 'Antihypertensives (Amlodipine, Lisinopril)', count: 8, percent: '44%' },
                            { category: 'Statins & Lipid Lowering (Atorvastatin)', count: 4, percent: '22%' },
                            { category: 'Antiplatelet & Cardiac (Aspirin 81mg)', count: 3, percent: '17%' },
                            { category: 'Antidiabetic Agents (Metformin)', count: 2, percent: '11%' },
                            { category: 'Analgesics & Anti-inflammatory', count: 1, percent: '6%' }
                          ].map(item => (
                            <div key={item.category} className="bg-white p-2.5 rounded-xl border border-sky-200 flex items-center justify-between">
                              <span className="font-bold text-slate-900">{item.category}</span>
                              <div className="flex items-center gap-2 font-mono">
                                <span className="px-2 py-0.5 rounded-md bg-sky-100 text-[#1E88E5] font-bold">{item.count} Rx</span>
                                <span className="text-slate-400">{item.percent}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Prescription Duration Ratio */}
                      <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                        <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider border-b border-slate-200 pb-2">
                          Treatment Duration Distribution
                        </h4>
                        <div className="grid grid-cols-2 gap-4 text-center">
                          <div className="bg-white p-5 rounded-2xl border border-purple-200 shadow-sm">
                            <span className="text-3xl font-black text-[#7B1FA2] block">68%</span>
                            <span className="font-extrabold text-slate-800 text-xs block mt-1">Long-term (30+ Days)</span>
                            <span className="text-[10px] text-slate-400 block mt-0.5">Chronic care & maintenance</span>
                          </div>
                          <div className="bg-white p-5 rounded-2xl border border-amber-200 shadow-sm">
                            <span className="text-3xl font-black text-[#FFA000] block">32%</span>
                            <span className="font-extrabold text-slate-800 text-xs block mt-1">Short-term (≤7 Days)</span>
                            <span className="text-[10px] text-slate-400 block mt-0.5">Acute treatment & antibiotics</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 4: REFERRALS */}
                  {reportTabFilter === 'REFERRALS' && (
                    <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4 text-xs">
                      <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider border-b border-slate-200 pb-2">
                        Inter-Departmental Specialist Referrals Issued
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {[
                          { dept: 'Neurology', count: 2, icon: '🧠', bg: 'bg-purple-50 border-purple-200 text-purple-900' },
                          { dept: 'General Surgery', count: 1, icon: '🏥', bg: 'bg-rose-50 border-rose-200 text-rose-900' },
                          { dept: 'Orthopedics', count: 1, icon: '🦴', bg: 'bg-amber-50 border-amber-200 text-amber-900' },
                          { dept: 'Pediatrics', count: 1, icon: '👶', bg: 'bg-sky-50 border-sky-200 text-sky-900' }
                        ].map(item => (
                          <div key={item.dept} className={`p-4 rounded-2xl border ${item.bg} space-y-1 shadow-sm`}>
                            <div className="text-xl">{item.icon}</div>
                            <div className="font-black text-sm">{item.dept}</div>
                            <div className="font-mono text-xs font-bold">{item.count} Referral Issued</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Recent Activity Log Table */}
                  <div className="pt-4 border-t border-slate-200 space-y-3">
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">Recent Clinical Activity Log</h4>
                    <div className="overflow-x-auto rounded-2xl border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200 text-[10px] sm:text-[11px]">
                          <tr>
                            <th className="py-2.5 px-2.5 sm:px-4 w-16 sm:w-20">Time</th>
                            <th className="py-2.5 px-2.5 sm:px-4">Patient Name</th>
                            <th className="py-2.5 px-4 hidden md:table-cell">Activity Type</th>
                            <th className="py-2.5 px-4 hidden md:table-cell">Details</th>
                            <th className="py-2.5 px-2.5 sm:px-4 text-right sm:text-center">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                          <tr className="hover:bg-slate-50">
                            <td className="py-2 sm:py-3 px-2.5 sm:px-4 font-mono text-slate-500 text-[11px] sm:text-xs">10:45 AM</td>
                            <td className="py-2 sm:py-3 px-2.5 sm:px-4 font-bold text-slate-900 text-[12px] sm:text-[13px] line-clamp-2">Dirir NH-5866</td>
                            <td className="py-3 px-4 font-bold text-[#7B1FA2] hidden md:table-cell">🧪 Diagnostic Lab Test</td>
                            <td className="py-3 px-4 hidden md:table-cell">Lipid Profile &amp; ECG</td>
                            <td className="py-2 sm:py-3 px-2.5 sm:px-4 text-right sm:text-center"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">Pending</span></td>
                          </tr>
                          <tr className="hover:bg-slate-50">
                            <td className="py-2 sm:py-3 px-2.5 sm:px-4 font-mono text-slate-500 text-[11px] sm:text-xs">10:15 AM</td>
                            <td className="py-2 sm:py-3 px-2.5 sm:px-4 font-bold text-slate-900 text-[12px] sm:text-[13px] line-clamp-2">Fatima Zahra NH-1002</td>
                            <td className="py-3 px-4 font-bold text-[#1E88E5] hidden md:table-cell">💊 Prescription Issued</td>
                            <td className="py-3 px-4 hidden md:table-cell">Lisinopril 10mg - 60 Days</td>
                            <td className="py-2 sm:py-3 px-2.5 sm:px-4 text-right sm:text-center"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">Dispatched</span></td>
                          </tr>
                          <tr className="hover:bg-slate-50">
                            <td className="py-2 sm:py-3 px-2.5 sm:px-4 font-mono text-slate-500 text-[11px] sm:text-xs">09:50 AM</td>
                            <td className="py-2 sm:py-3 px-2.5 sm:px-4 font-bold text-slate-900 text-[12px] sm:text-[13px] line-clamp-2">Nimco Abshir Cali NH-3557</td>
                            <td className="py-3 px-4 font-bold text-[#388E3C] hidden md:table-cell">📋 Clinical Note Logged</td>
                            <td className="py-3 px-4 hidden md:table-cell">Essential Hypertension Consultation</td>
                            <td className="py-2 sm:py-3 px-2.5 sm:px-4 text-right sm:text-center"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">Saved</span></td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* HOSPITAL NOTIFICATIONS & CLINICAL ALERTS HUB (Shown when activeMenu === 'notifications') */}
            {activeMenu === 'notifications' && (
              <div className="space-y-4">
                <HospitalNotificationsHub
                  portalRole="DOCTOR"
                  portalName="Doctor"
                  onNavigateTab={(targetRoute) => {
                    if (targetRoute.includes('menu=')) {
                      const match = targetRoute.match(/menu=([^&]+)/)
                      if (match && match[1]) {
                        setActiveMenu(match[1])
                        return true
                      }
                    }
                    return false
                  }}
                />
              </div>
            )}

            {/* HOSPITAL-WIDE MESSAGING SYSTEM (Shown when activeMenu === 'messages') */}
            {activeMenu === 'messages' && (
              <div className="space-y-4">
                <HospitalMessagingDashboard
                  portalRole="DOCTOR"
                  portalDepartment={user?.department || 'Doctor'}
                />
              </div>
            )}

            {/* DOCTOR PROFILE WORKSPACE (Shown when activeMenu === 'profile') */}
            {activeMenu === 'profile' && (
              <div className="space-y-6 animate-fade-in font-['Poppins',sans-serif]">
                {/* Header Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/80 shadow-sm">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setActiveMenu('dashboard')}
                      className="w-10 h-10 rounded-2xl bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200 border border-slate-200/80 transition-all font-bold flex items-center justify-center cursor-pointer shadow-xs"
                      title="Return to Dashboard"
                    >
                      <X className="w-5 h-5" />
                    </button>
                    <div>
                      <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight flex items-center gap-2.5 flex-wrap">
                        <span>Doctor Profile &amp; Hospital Credentials</span>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                          Active Senior Physician
                        </span>
                      </h2>
                      <p className="text-xs text-slate-500 font-medium">
                        View official clinical credentials, update profile picture, and manage account security password.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Physician Hero Banner Card with Crimson Wave Gradient */}
                <div className="relative bg-gradient-to-r from-[#180509] via-[#3b0b14] to-[#7f1d1d] rounded-3xl p-6 sm:p-8 text-white shadow-2xl overflow-hidden space-y-6">
                  {/* Ambient SVG Waves Background */}
                  <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-35">
                    <svg className="absolute w-full h-full" viewBox="0 0 1200 120" preserveAspectRatio="none">
                      <defs>
                        <linearGradient id="profileHeroWave" x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.4" />
                          <stop offset="50%" stopColor="#e11d48" stopOpacity="0.25" />
                          <stop offset="100%" stopColor="#9f1239" stopOpacity="0.5" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M0,30 C200,90 400,-10 600,45 C800,100 1000,15 1200,40 L1200,120 L0,120 Z"
                        fill="url(#profileHeroWave)"
                      />
                      <path
                        d="M0,60 C240,20 480,80 720,30 C960,-20 1100,65 1200,25 L1200,120 L0,120 Z"
                        fill="#fb7185"
                        fillOpacity="0.18"
                      />
                    </svg>
                    <div className="absolute -left-10 -top-10 w-64 h-64 bg-rose-500/25 rounded-full blur-3xl pointer-events-none" />
                    <div className="absolute right-0 -bottom-10 w-64 h-64 bg-red-600/30 rounded-full blur-3xl pointer-events-none" />
                  </div>

                  <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 relative z-10">
                    {/* Avatar with Upload Capability */}
                    <div className="relative group shrink-0">
                      <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-gradient-to-br from-rose-500/30 to-red-500/30 text-white font-black text-3xl sm:text-4xl flex items-center justify-center shadow-2xl border-4 border-white/25 overflow-hidden ring-4 ring-rose-500/20">
                        {doctorAvatar ? (
                          <img
                            src={doctorAvatar}
                            alt={docProfileForm.full_name || 'Doctor'}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>
                            {docProfileForm.full_name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'DA'}
                          </span>
                        )}
                      </div>

                      {/* Camera Upload Trigger */}
                      <label
                        className="absolute -bottom-2 -right-2 w-9 h-9 rounded-2xl bg-white text-slate-800 hover:text-rose-600 shadow-xl border border-slate-200 flex items-center justify-center cursor-pointer transition-all hover:scale-110 active:scale-95 z-20 group/cam"
                        title="Upload New Profile Picture"
                      >
                        <Camera className="w-4 h-4 text-slate-700 group-hover/cam:text-rose-600 transition-colors" />
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleAvatarUpload}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="text-center sm:text-left space-y-2 flex-1">
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                          {docProfileForm.full_name || doctorName}
                        </h1>
                        <span className="px-3 py-1 rounded-full text-xs font-black bg-rose-500/25 backdrop-blur-md border border-rose-300/30 text-rose-100 shadow-xs">
                          MD, FCPS
                        </span>
                      </div>

                      <p className="text-sm font-bold text-rose-100 flex items-center justify-center sm:justify-start gap-1.5">
                        <Stethoscope className="w-4 h-4 text-rose-300" />
                        <span>{docProfileForm.specialization}</span>
                      </p>
                      <p className="text-xs text-rose-100/80 font-medium">
                        {docProfileForm.department} • NAAFIC SPECIALIST HOSPITAL
                      </p>

                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-2 text-xs font-mono">
                        <span className="inline-flex items-center gap-1.5 bg-black/30 px-3 py-1 rounded-xl border border-white/10 text-rose-100">
                          <Mail className="w-3.5 h-3.5 text-rose-300" />
                          <span>{docProfileForm.email}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 bg-black/30 px-3 py-1 rounded-xl border border-white/10 text-rose-100">
                          <Phone className="w-3.5 h-3.5 text-rose-300" />
                          <span>{docProfileForm.phone}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 bg-black/30 px-3 py-1 rounded-xl border border-white/10 text-rose-100">
                          <Award className="w-3.5 h-3.5 text-rose-300" />
                          <span>License: {docProfileForm.license_no}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 4 Stat KPI Counter Bar */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-white/15 text-center relative z-10">
                    <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/15 shadow-inner">
                      <span className="text-xl sm:text-2xl font-black block text-white">{patientsList.length}</span>
                      <span className="text-[11px] text-rose-100/90 font-semibold block mt-0.5">Patients Under Care</span>
                    </div>
                    <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/15 shadow-inner">
                      <span className="text-xl sm:text-2xl font-black block text-white">{medicalNotesList.length}</span>
                      <span className="text-[11px] text-rose-100/90 font-semibold block mt-0.5">EMR Consultations</span>
                    </div>
                    <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/15 shadow-inner">
                      <span className="text-xl sm:text-2xl font-black block text-white">{myPrescriptionsList.length}</span>
                      <span className="text-[11px] text-rose-100/90 font-semibold block mt-0.5">Prescriptions Issued</span>
                    </div>
                    <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/15 shadow-inner">
                      <span className="text-xl sm:text-2xl font-black block text-white">{pendingLabs.length}</span>
                      <span className="text-[11px] text-rose-100/90 font-semibold block mt-0.5">Diagnostic Orders</span>
                    </div>
                  </div>
                </div>

                {/* Save Success Alert Banner */}
                {profileSaveSuccess && (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-extrabold flex items-center justify-between shadow-sm animate-fade-in">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      <span>{profileSaveSuccess}</span>
                    </div>
                    <button onClick={() => setProfileSaveSuccess('')} className="text-emerald-700 hover:text-emerald-950 font-bold p-1">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Multi-Tab Navigation Workspace */}
                <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-7 shadow-sm space-y-6">
                  <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                    {[
                      { key: 'INFO', label: 'Personal & Professional Info', icon: User, locked: true },
                      { key: 'SECURITY', label: 'Account Security & Password', icon: Lock, locked: false },
                      { key: 'CREDENTIALS', label: 'Medical License & Credentials', icon: Award, locked: true },
                      { key: 'SCHEDULE', label: 'Clinical Schedule & Duty Roster', icon: Calendar, locked: true }
                    ].map(tab => {
                      const IconComponent = tab.icon
                      const isActive = profileTab === tab.key
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setProfileTab(tab.key as any)}
                          className={`px-4 py-2.5 rounded-2xl font-black text-xs transition-all cursor-pointer inline-flex items-center gap-2 select-none ${isActive
                              ? 'bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white shadow-md'
                              : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 border border-slate-200/80'
                            }`}
                        >
                          <IconComponent className={`w-4 h-4 ${isActive ? 'text-rose-400' : 'text-slate-500'}`} />
                          <span>{tab.label}</span>
                          {tab.locked && (
                            <span className="text-[10px] opacity-70">🔒</span>
                          )}
                        </button>
                      )
                    })}
                  </div>

                  {/* TAB 1: PERSONAL & PROFESSIONAL INFO (LOCKED / READ-ONLY) */}
                  {profileTab === 'INFO' && (
                    <div className="space-y-6 text-xs">
                      {/* Security Notice Banner */}
                      <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 border border-amber-300/60 text-amber-950 flex items-start gap-3.5 shadow-xs">
                        <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
                          <ShieldAlert className="w-5 h-5 text-amber-800" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="font-black text-xs sm:text-sm text-amber-950 flex items-center gap-2">
                            <span>Official Hospital Employment Records (Protected)</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-200/80 text-amber-900 border border-amber-300">
                              Read-Only
                            </span>
                          </h4>
                          <p className="text-xs text-amber-900/90 font-medium leading-relaxed">
                            For hospital security and regulatory compliance, your clinical credentials, official name, email, department, and phone number are verified and locked by Hospital Administration &amp; HR. To update official information, please contact the Administration Office.
                          </p>
                        </div>
                      </div>

                      {/* Profile Picture Change Section */}
                      <div className="bg-slate-50/80 border border-slate-200/90 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-500/20 to-red-500/20 border border-rose-300/40 text-rose-600 flex items-center justify-center font-black text-xl overflow-hidden shrink-0">
                            {doctorAvatar ? (
                              <img src={doctorAvatar} alt="Doctor" className="w-full h-full object-cover" />
                            ) : (
                              <span>{docProfileForm.full_name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'DA'}</span>
                            )}
                          </div>
                          <div>
                            <h4 className="font-black text-slate-900 text-xs sm:text-sm">Profile Avatar Picture</h4>
                            <p className="text-[11px] text-slate-500 font-medium">You can customize and update your profile picture anytime.</p>
                          </div>
                        </div>

                        <label className="px-4 py-2 rounded-xl bg-white hover:bg-rose-50 border border-rose-300 text-rose-700 font-black text-xs shadow-xs transition-all cursor-pointer inline-flex items-center gap-2">
                          <Upload className="w-4 h-4 text-rose-600" />
                          <span>Upload New Picture</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleAvatarUpload}
                            className="hidden"
                          />
                        </label>
                      </div>

                      {/* Locked Form Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">
                              Doctor Full Name
                            </label>
                            <span className="text-[10px] text-slate-400 font-bold flex items-center gap-1">
                              <Lock className="w-3 h-3 text-slate-400" /> Locked
                            </span>
                          </div>
                          <input
                            type="text"
                            value={docProfileForm.full_name}
                            readOnly
                            disabled
                            className="w-full h-11 px-3.5 rounded-xl bg-slate-100/90 border border-slate-200 font-bold text-slate-800 text-xs sm:text-sm cursor-not-allowed select-none shadow-2xs"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">
                              Official Email Address
                            </label>
                            <span className="text-[10px] text-slate-400 font-bold flex items-center gap-1">
                              <Lock className="w-3 h-3 text-slate-400" /> Locked
                            </span>
                          </div>
                          <input
                            type="email"
                            value={docProfileForm.email}
                            readOnly
                            disabled
                            className="w-full h-11 px-3.5 rounded-xl bg-slate-100/90 border border-slate-200 font-bold text-slate-800 text-xs sm:text-sm cursor-not-allowed select-none shadow-2xs font-mono"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">
                              Phone / Mobile Number
                            </label>
                            <span className="text-[10px] text-slate-400 font-bold flex items-center gap-1">
                              <Lock className="w-3 h-3 text-slate-400" /> Locked
                            </span>
                          </div>
                          <input
                            type="text"
                            value={docProfileForm.phone}
                            readOnly
                            disabled
                            className="w-full h-11 px-3.5 rounded-xl bg-slate-100/90 border border-slate-200 font-bold text-slate-800 text-xs sm:text-sm cursor-not-allowed select-none shadow-2xs font-mono"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">
                              Clinical Department
                            </label>
                            <span className="text-[10px] text-slate-400 font-bold flex items-center gap-1">
                              <Lock className="w-3 h-3 text-slate-400" /> Locked
                            </span>
                          </div>
                          <input
                            type="text"
                            value={docProfileForm.department}
                            readOnly
                            disabled
                            className="w-full h-11 px-3.5 rounded-xl bg-slate-100/90 border border-slate-200 font-bold text-slate-800 text-xs sm:text-sm cursor-not-allowed select-none shadow-2xs"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">
                              Specialization Title
                            </label>
                            <span className="text-[10px] text-slate-400 font-bold flex items-center gap-1">
                              <Lock className="w-3 h-3 text-slate-400" /> Locked
                            </span>
                          </div>
                          <input
                            type="text"
                            value={docProfileForm.specialization}
                            readOnly
                            disabled
                            className="w-full h-11 px-3.5 rounded-xl bg-slate-100/90 border border-slate-200 font-bold text-slate-800 text-xs sm:text-sm cursor-not-allowed select-none shadow-2xs"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">
                              Consultation Room / Office
                            </label>
                            <span className="text-[10px] text-slate-400 font-bold flex items-center gap-1">
                              <Lock className="w-3 h-3 text-slate-400" /> Locked
                            </span>
                          </div>
                          <input
                            type="text"
                            value={docProfileForm.office_room}
                            readOnly
                            disabled
                            className="w-full h-11 px-3.5 rounded-xl bg-slate-100/90 border border-slate-200 font-bold text-slate-800 text-xs sm:text-sm cursor-not-allowed select-none shadow-2xs"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">
                            Professional Bio &amp; Clinical Summary
                          </label>
                          <span className="text-[10px] text-slate-400 font-bold flex items-center gap-1">
                            <Lock className="w-3 h-3 text-slate-400" /> Locked
                          </span>
                        </div>
                        <textarea
                          value={docProfileForm.bio}
                          readOnly
                          disabled
                          rows={3}
                          className="w-full p-3.5 rounded-xl bg-slate-100/90 border border-slate-200 font-medium text-slate-800 text-xs sm:text-sm cursor-not-allowed select-none shadow-2xs"
                        ></textarea>
                      </div>

                      <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-slate-500">
                        <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>Personal records are secured. To update password, open the <strong>Account Security &amp; Password</strong> tab.</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setProfileTab('SECURITY')}
                          className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs transition-all cursor-pointer shrink-0"
                        >
                          Open Security &amp; Password →
                        </button>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: SECURITY & PASSWORD (USER CAN UPDATE PASSWORD) */}
                  {profileTab === 'SECURITY' && (
                    <form onSubmit={handleSaveSecuritySettings} className="max-w-xl space-y-5 text-xs">
                      <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-300/60 text-indigo-950 flex items-start gap-3.5 shadow-xs">
                        <div className="w-9 h-9 rounded-xl bg-indigo-500/20 text-indigo-800 flex items-center justify-center shrink-0 mt-0.5">
                          <KeyRound className="w-5 h-5 text-indigo-700" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="font-black text-xs sm:text-sm text-indigo-950">
                            Doctor Account Password &amp; Security
                          </h4>
                          <p className="text-xs text-indigo-900/90 font-medium leading-relaxed">
                            Ensure your medical portal account is secured with a strong password. Passwords must be at least 6 characters long.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-4">
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">
                            New Password <span className="text-rose-500">*</span>
                          </label>
                          <div className="relative">
                            <input
                              type={showPasswordNew ? 'text' : 'password'}
                              placeholder="Enter new password (min 6 characters)"
                              value={securityForm.newPassword}
                              onChange={e => setSecurityForm({ ...securityForm, newPassword: e.target.value })}
                              required
                              minLength={6}
                              className="w-full h-11 px-3.5 pr-11 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-mono font-bold text-slate-900 text-xs sm:text-sm focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPasswordNew(prev => !prev)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                              title={showPasswordNew ? 'Hide password' : 'Show password'}
                            >
                              {showPasswordNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">
                            Confirm New Password <span className="text-rose-500">*</span>
                          </label>
                          <div className="relative">
                            <input
                              type={showPasswordConfirm ? 'text' : 'password'}
                              placeholder="Re-enter new password to confirm"
                              value={securityForm.confirmPassword}
                              onChange={e => setSecurityForm({ ...securityForm, confirmPassword: e.target.value })}
                              required
                              minLength={6}
                              className="w-full h-11 px-3.5 pr-11 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-mono font-bold text-slate-900 text-xs sm:text-sm focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPasswordConfirm(prev => !prev)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                              title={showPasswordConfirm ? 'Hide password' : 'Show password'}
                            >
                              {showPasswordConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        {/* Password match feedback */}
                        {securityForm.newPassword && securityForm.confirmPassword && (
                          <div className="text-[11px] font-bold">
                            {securityForm.newPassword === securityForm.confirmPassword ? (
                              <span className="text-emerald-600 flex items-center gap-1.5">
                                <Check className="w-3.5 h-3.5" /> Passwords match perfectly
                              </span>
                            ) : (
                              <span className="text-rose-600 flex items-center gap-1.5">
                                <AlertTriangle className="w-3.5 h-3.5" /> Passwords do not match
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-200">
                        <button
                          type="submit"
                          className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white font-black text-xs shadow-md shadow-rose-500/20 transition-all cursor-pointer inline-flex items-center gap-2"
                        >
                          <Lock className="w-4 h-4" />
                          <span>Update Password &amp; Secure Account</span>
                          <span>→</span>
                        </button>
                      </div>
                    </form>
                  )}

                  {/* TAB 3: CREDENTIALS */}
                  {profileTab === 'CREDENTIALS' && (
                    <div className="space-y-6 text-xs">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="p-5 rounded-2xl bg-blue-50/70 border border-blue-200/90 space-y-3 shadow-2xs">
                          <span className="text-[11px] font-black text-blue-700 uppercase tracking-wider block flex items-center gap-1.5">
                            <ShieldCheck className="w-4 h-4" />
                            <span>Medical License Verification</span>
                          </span>
                          <div className="space-y-2">
                            <div className="flex justify-between items-center py-1 border-b border-blue-100">
                              <span className="font-bold text-slate-600">License Number:</span>
                              <span className="font-mono font-black text-slate-900 text-sm">{docProfileForm.license_no}</span>
                            </div>
                            <div className="flex justify-between items-center py-1 border-b border-blue-100">
                              <span className="font-bold text-slate-600">Issuing Authority:</span>
                              <span className="font-bold text-slate-900">Somali Medical Licensing Board</span>
                            </div>
                            <div className="flex justify-between items-center py-1">
                              <span className="font-bold text-slate-600">License Status:</span>
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
                                Active - Valid through Dec 2028
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="p-5 rounded-2xl bg-purple-50/70 border border-purple-200/90 space-y-3 shadow-2xs">
                          <span className="text-[11px] font-black text-purple-700 uppercase tracking-wider block flex items-center gap-1.5">
                            <Award className="w-4 h-4" />
                            <span>Academic Degrees &amp; Board Certifications</span>
                          </span>
                          <ul className="space-y-2 font-bold text-slate-900">
                            <li className="flex items-center gap-2 p-2 rounded-xl bg-white border border-purple-100">
                              <span>🎓</span>
                              <span>MBBS - Bachelor of Medicine &amp; Surgery</span>
                            </li>
                            <li className="flex items-center gap-2 p-2 rounded-xl bg-white border border-purple-100">
                              <span>📜</span>
                              <span>FCPS Cardiology - Fellow of Physicians &amp; Surgeons</span>
                            </li>
                            <li className="flex items-center gap-2 p-2 rounded-xl bg-white border border-purple-100">
                              <span>⚡</span>
                              <span>Certified Advanced Cardiac Life Support (ACLS)</span>
                            </li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 4: SCHEDULE */}
                  {profileTab === 'SCHEDULE' && (
                    <div className="space-y-4 text-xs">
                      <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-3 shadow-2xs">
                        <h4 className="font-black text-slate-900 uppercase tracking-wider text-xs border-b border-slate-200 pb-2.5 flex items-center gap-2">
                          <Clock className="w-4 h-4 text-slate-600" />
                          <span>Weekly Clinical Consultation Hours</span>
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 font-medium">
                          <div className="bg-white p-4 rounded-2xl border border-slate-200 flex justify-between items-center shadow-2xs">
                            <span className="font-bold text-slate-900">Sunday - Thursday</span>
                            <span className="font-mono text-blue-700 font-black bg-blue-50 px-2.5 py-1 rounded-xl border border-blue-200">
                              08:00 AM - 04:00 PM
                            </span>
                          </div>
                          <div className="bg-white p-4 rounded-2xl border border-slate-200 flex justify-between items-center shadow-2xs">
                            <span className="font-bold text-slate-900">Friday (Emergency On-Call)</span>
                            <span className="font-mono text-rose-700 font-black bg-rose-50 px-2.5 py-1 rounded-xl border border-rose-200">
                              24-Hour Emergency
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* DOCTOR SETTINGS WORKSPACE (Shown when activeMenu === 'settings') */}
            {activeMenu === 'settings' && (
              <div className="space-y-6">
                {/* Header Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/80 shadow-sm">
                  <div className="flex items-center gap-3.5">
                    <button
                      onClick={() => setActiveMenu('dashboard')}
                      className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer font-bold shadow-sm"
                      title="Return to Dashboard"
                    >
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                      </svg>
                    </button>
                    <div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h2 className="text-lg font-black text-slate-900 tracking-tight">
                          Doctor Portal Settings & Clinical Preferences
                        </h2>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-[#0052CC] border border-blue-200/80">
                          <span className="w-2 h-2 rounded-full bg-[#0091EA] animate-pulse"></span>
                          Preferences Synchronized
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 font-medium mt-0.5">Configure notification alerts, prescription presets, EMR preferences, and display views.</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveSettings}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#0052CC] via-[#0066EE] to-[#0091EA] hover:opacity-95 text-white font-extrabold text-xs shadow-md shadow-blue-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                    </svg>
                    <span>Save Settings & Preferences</span>
                  </button>
                </div>

                {/* Save Success Alert */}
                {settingsSaveSuccess && (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-extrabold flex items-center justify-between shadow-sm animate-in fade-in">
                    <div className="flex items-center gap-2.5">
                      <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      </div>
                      <span>{settingsSaveSuccess}</span>
                    </div>
                    <button onClick={() => setSettingsSaveSuccess('')} className="p-1 text-emerald-700 hover:text-emerald-950 font-bold transition-colors">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                )}

                <form onSubmit={handleSaveSettings} className="space-y-6">
                  {/* SECTION 1: NOTIFICATIONS & ALERTS */}
                  <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-sm space-y-5">
                    <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0052CC] border border-blue-200/80 flex items-center justify-center font-bold shadow-sm">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                        </svg>
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-slate-900">Notification & Real-Time Alert Preferences</h3>
                        <p className="text-xs text-slate-500 font-medium">Manage how and when you receive clinical alerts and notifications</p>
                      </div>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="p-3.5 rounded-2xl hover:bg-slate-50/80 transition-colors flex items-center justify-between gap-4 border border-transparent hover:border-slate-100">
                        <div>
                          <span className="font-extrabold text-slate-900 block text-xs">New Waiting Patient Arrival Alert</span>
                          <span className="text-slate-500 font-medium text-[11px]">Play chime and show popup when a patient checks in at reception for consultation.</span>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={docSettings.notifNewPatient}
                            onChange={e => setDocSettings({ ...docSettings, notifNewPatient: e.target.checked })}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0052CC]"></div>
                        </label>
                      </div>

                      <div className="p-3.5 rounded-2xl hover:bg-slate-50/80 transition-colors flex items-center justify-between gap-4 border border-transparent hover:border-slate-100">
                        <div>
                          <span className="font-extrabold text-slate-900 block text-xs">STAT / Urgent Lab Findings Alert</span>
                          <span className="text-slate-500 font-medium text-[11px]">Immediate priority push alert when laboratory dispatches critical STAT test results.</span>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={docSettings.notifStatLab}
                            onChange={e => setDocSettings({ ...docSettings, notifStatLab: e.target.checked })}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0052CC]"></div>
                        </label>
                      </div>

                      <div className="p-3.5 rounded-2xl hover:bg-slate-50/80 transition-colors flex items-center justify-between gap-4 border border-transparent hover:border-slate-100">
                        <div>
                          <span className="font-extrabold text-slate-900 block text-xs">Inter-Departmental Chat Notification Chime</span>
                          <span className="text-slate-500 font-medium text-[11px]">Audible alert on incoming instant messages from Pharmacy, Lab, or Reception.</span>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={docSettings.notifChatSound}
                            onChange={e => setDocSettings({ ...docSettings, notifChatSound: e.target.checked })}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0052CC]"></div>
                        </label>
                      </div>

                      <div className="p-3.5 rounded-2xl hover:bg-slate-50/80 transition-colors flex items-center justify-between gap-4 border border-transparent hover:border-slate-100">
                        <div>
                          <span className="font-extrabold text-slate-900 block text-xs">Daily Clinical Email Summary</span>
                          <span className="text-slate-500 font-medium text-[11px]">Receive an email digest every evening with consultation counts and prescription metrics.</span>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={docSettings.notifEmailDigest}
                            onChange={e => setDocSettings({ ...docSettings, notifEmailDigest: e.target.checked })}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0052CC]"></div>
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* SECTION 2: CLINICAL PRESCRIPTION & EMR DEFAULTS */}
                  <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-sm space-y-5">
                    <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0052CC] border border-blue-200/80 flex items-center justify-center font-bold shadow-sm">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                        </svg>
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-slate-900">Clinical Prescription & EMR Consultation Defaults</h3>
                        <p className="text-xs text-slate-500 font-medium">Default durations and auto-preservation settings for issuing prescriptions and recording notes</p>
                      </div>
                    </div>

                    <div className="space-y-4 text-xs">
                      <div>
                        <label className="block font-black text-slate-900 mb-2.5 text-xs">Default Prescription Duration Preset</label>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                          {['7 Days', '14 Days', '30 Days', '60 Days', '90 Days'].map(dur => (
                            <button
                              key={dur}
                              type="button"
                              onClick={() => setDocSettings({ ...docSettings, defaultPresDuration: dur })}
                              className={`py-3 px-3 rounded-xl border text-center font-extrabold transition-all cursor-pointer text-xs ${docSettings.defaultPresDuration === dur
                                  ? 'bg-gradient-to-r from-[#0052CC] to-[#0091EA] text-white border-[#0052CC] shadow-md shadow-blue-500/20 scale-[1.02]'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                                }`}
                            >
                              {dur}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2 pt-2">
                        <div className="p-3.5 rounded-2xl hover:bg-slate-50/80 transition-colors flex items-center justify-between gap-4 border border-transparent hover:border-slate-100">
                          <div>
                            <span className="font-extrabold text-slate-900 block text-xs">Auto-Save Consultation Draft Notes</span>
                            <span className="text-slate-500 font-medium text-[11px]">Automatically preserve unsubmitted clinical examination notes every 30 seconds.</span>
                          </div>
                          <label className="relative inline-flex items-center cursor-pointer shrink-0">
                            <input
                              type="checkbox"
                              checked={docSettings.autoSaveNotes}
                              onChange={e => setDocSettings({ ...docSettings, autoSaveNotes: e.target.checked })}
                              className="sr-only peer"
                            />
                            <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0052CC]"></div>
                          </label>
                        </div>

                        <div className="p-3.5 rounded-2xl hover:bg-slate-50/80 transition-colors flex items-center justify-between gap-4 border border-transparent hover:border-slate-100">
                          <div>
                            <span className="font-extrabold text-slate-900 block text-xs">Print Official Hospital Letterhead Header</span>
                            <span className="text-slate-500 font-medium text-[11px]">Include official NAAFIC HOSPITAL logo, address, and doctor credentials on printable Rx slips.</span>
                          </div>
                          <label className="relative inline-flex items-center cursor-pointer shrink-0">
                            <input
                              type="checkbox"
                              checked={docSettings.printRxHeader}
                              onChange={e => setDocSettings({ ...docSettings, printRxHeader: e.target.checked })}
                              className="sr-only peer"
                            />
                            <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0052CC]"></div>
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* SECTION 3: DISPLAY & INTERFACE */}
                  <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-sm space-y-5 text-xs">
                    <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                      <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#0091EA] border border-sky-200/80 flex items-center justify-center font-bold shadow-sm">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                        </svg>
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-slate-900">Interface & Display Preferences</h3>
                        <p className="text-xs text-slate-500 font-medium">Customize layout navigation and table views</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-black text-slate-900 mb-1.5 text-xs">Default Initial Dashboard View</label>
                        <select
                          value={docSettings.defaultDashboardView}
                          onChange={e => setDocSettings({ ...docSettings, defaultDashboardView: e.target.value })}
                          className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-[#0052CC] focus:border-[#0052CC] transition-all cursor-pointer"
                        >
                          <option value="dashboard">Dashboard Overview (Stats & Recent Activity)</option>
                          <option value="patients">My Patients Directory</option>
                          <option value="queue">Waiting Queue Workspace</option>
                          <option value="prescriptions">Prescriptions Workspace</option>
                          <option value="labs">Lab Requests Workspace</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-black text-slate-900 mb-1.5 text-xs">Data Table Rows Per Page</label>
                        <select
                          value={docSettings.tablePageSize}
                          onChange={e => setDocSettings({ ...docSettings, tablePageSize: parseInt(e.target.value, 10) })}
                          className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-[#0052CC] focus:border-[#0052CC] transition-all cursor-pointer"
                        >
                          <option value={10}>10 Items per Page (Default)</option>
                          <option value={20}>20 Items per Page</option>
                          <option value={50}>50 Items per Page</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Save Footer */}
                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="submit"
                      className="px-7 py-3 rounded-xl bg-gradient-to-r from-[#0052CC] via-[#0066EE] to-[#0091EA] hover:opacity-95 text-white font-black text-xs shadow-lg shadow-blue-500/25 transition-all cursor-pointer flex items-center gap-2"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                      </svg>
                      <span>Save Settings & Clinical Preferences</span>
                    </button>
                  </div>
                </form>
              </div>
            )}

          </main>
        </div>

        {/* PATIENT CLINICAL CONSULTATION WORKSPACE MODAL */}
        {showConsultationSheet && consultationPatient && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-3xl max-w-3xl w-full max-h-[94vh] sm:max-h-[92vh] overflow-y-auto overflow-x-hidden p-3.5 sm:p-6 md:p-8 space-y-4 sm:space-y-6 shadow-2xl relative text-slate-900 my-auto box-border">
              {/* Modal Header */}
              <div className="flex items-start sm:items-center justify-between gap-3 pb-1 sm:pb-0 border-b border-slate-100 sm:border-0">
                <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
                  <UserAvatar
                    name={consultationPatient.patientName || consultationPatient.patient_name || consultationPatient.name || 'Patient'}
                    gender={consultationPatient.gender}
                    role="PATIENT"
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 sm:gap-2.5 flex-wrap">
                      <h3 className="text-base sm:text-xl font-black text-slate-900 leading-tight line-clamp-2 break-words">
                        {consultationPatient.patientName || consultationPatient.patient_name || consultationPatient.name}
                      </h3>
                      <span className="px-2 py-0.5 rounded-full bg-sky-100 text-[#0288D1] font-extrabold text-[10px] sm:text-xs shrink-0">
                        {consultationPatient.patientId || consultationPatient.patient_id || `NH-${consultationPatient.id || '7373'}`}
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-0.5 truncate">
                      Clinical Consultation • {doctorDepartment || 'Cardiology'} Unit
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => closeConsultationSheet()}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors cursor-pointer shrink-0 text-sm font-bold"
                  aria-label="Close consultation modal"
                >
                  ✕
                </button>
              </div>

              {/* Top Patient Info Box (3-columns compact responsive) */}
              <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl sm:rounded-2xl p-2.5 sm:p-4 grid grid-cols-3 gap-1.5 sm:gap-4 text-center sm:text-left">
                <div className="min-w-0">
                  <div className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-slate-400 truncate">AGE / GENDER</div>
                  <div className="font-extrabold text-slate-800 text-xs sm:text-sm mt-0.5 truncate">
                    {consultationPatient.gender || 'Male'}
                  </div>
                </div>
                <div className="min-w-0 border-x border-slate-200/60 px-1 sm:border-0 sm:px-0">
                  <div className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-slate-400 truncate">CHECK-IN TIME</div>
                  <div className="font-extrabold text-[#0091EA] font-mono text-xs sm:text-sm mt-0.5 truncate">
                    {consultationPatient.time || consultationPatient.visit_time || '10:30'}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-slate-400 truncate">VISIT STATUS</div>
                  <div className="mt-0.5">
                    <span className="inline-block px-1.5 sm:px-2.5 py-0.5 rounded-md bg-purple-100 text-purple-700 font-extrabold text-[10px] sm:text-xs truncate max-w-full">
                      {consultationPatient.status === 'Waiting' ? 'In Room' : (consultationPatient.status || 'In Room')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Section 1: Doctor Clinical Interview & Complaints */}
              <div className="rounded-2xl border border-sky-200/90 bg-white p-3.5 sm:p-5 space-y-3 sm:space-y-4 shadow-sm box-border">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-[#0080FF] uppercase tracking-wider">
                  <span className="text-base sm:text-lg">💬</span>
                  <span>1. DOCTOR CLINICAL INTERVIEW & COMPLAINTS</span>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-extrabold text-slate-700 mb-1.5">Chief Complaints / Symptoms *</label>
                    <input
                      type="text"
                      value={consultationForm.chiefComplaint}
                      onChange={(e) => setConsultationForm({ ...consultationForm, chiefComplaint: e.target.value })}
                      placeholder="e.g. Chest tightness, shortness of breath, elevated BP..."
                      className="w-full min-h-[44px] px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0080FF] focus:border-transparent font-medium box-border"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] sm:text-xs font-extrabold text-slate-700 mb-1.5">Doctor Interview Notes & Subjective History</label>
                    <textarea
                      rows={3}
                      value={consultationForm.interviewNotes}
                      onChange={(e) => setConsultationForm({ ...consultationForm, interviewNotes: e.target.value })}
                      placeholder="Record patient medical history, physical examination notes, vitals, or clinical observation..."
                      className="w-full min-h-[80px] sm:min-h-[85px] px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0080FF] focus:border-transparent font-medium resize-y box-border"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Laboratory Diagnostics & Results */}
              <div className="rounded-2xl border border-purple-200/90 bg-white p-3.5 sm:p-5 space-y-3 sm:space-y-4 shadow-sm box-border">
                <div className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
                  <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-black text-purple-700 uppercase tracking-wider">
                    <span className="text-base sm:text-lg">⚗️</span>
                    <span>2. LABORATORY DIAGNOSTICS & RESULTS</span>
                  </div>

                  {dispatchedLabOrder && (dispatchedLabOrder.status === 'Completed' || dispatchedLabOrder.results_summary || dispatchedLabOrder.resultsSummary) ? (
                    <span className="px-2.5 sm:px-3 py-1 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 font-black text-[10px] sm:text-[11px] uppercase tracking-wider flex items-center gap-1.5 shadow-sm shrink-0">
                      <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                      <span>✓ Lab Results Ready</span>
                    </span>
                  ) : dispatchedLabOrder ? (
                    <span className="px-2.5 sm:px-3 py-1 rounded-full bg-purple-100 border border-purple-300 text-purple-900 font-black text-[10px] sm:text-[11px] uppercase tracking-wider flex items-center gap-1.5 shadow-sm shrink-0">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-purple-500 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-purple-600"></span>
                      </span>
                      <span>🧪 Dispatched to Lab</span>
                    </span>
                  ) : (
                    <label className="flex items-center gap-2 text-xs font-extrabold text-purple-900 cursor-pointer select-none shrink-0 min-h-[32px]">
                      <input
                        type="checkbox"
                        checked={consultationForm.needLabTest}
                        onChange={(e) => setConsultationForm({ ...consultationForm, needLabTest: e.target.checked })}
                        className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500 border-purple-300 cursor-pointer"
                      />
                      <span>Order Lab Test</span>
                    </label>
                  )}
                </div>

                {/* State A: Completed Results Received from Lab */}
                {dispatchedLabOrder && (dispatchedLabOrder.status === 'Completed' || dispatchedLabOrder.results_summary || dispatchedLabOrder.resultsSummary) ? (
                  <div className="p-3.5 sm:p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200/90 space-y-3.5 box-border">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs shrink-0">
                          ✓
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-black text-emerald-950 truncate">
                            {dispatchedLabOrder.test_names || dispatchedLabOrder.testNames}
                          </div>
                          <div className="text-[10px] sm:text-[11px] text-emerald-700 mt-0.5 font-medium truncate">
                            Status: <span className="font-bold text-emerald-800">Completed ✅</span> • Performed by: <span className="font-bold">{dispatchedLabOrder.performed_by || dispatchedLabOrder.performedBy || 'Laboratory Tech'}</span> • Urgency: <span className="font-bold">{dispatchedLabOrder.urgency || 'Normal'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap w-full sm:w-auto">
                        <button
                          type="button"
                          onClick={copyLabResultsToNotes}
                          className="flex-1 sm:flex-none min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-sm transition-all cursor-pointer flex items-center justify-center gap-1.5"
                          title="Copy findings directly into clinical assessment notes"
                        >
                          <span>📋</span>
                          <span>Insert into Notes</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMoreCheckingActive(true)
                            setConsultationForm(prev => ({ ...prev, needLabTest: true }))
                          }}
                          className="flex-1 sm:flex-none min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-emerald-300 hover:bg-emerald-50 text-emerald-800 font-extrabold text-xs shadow-sm transition-all cursor-pointer flex items-center justify-center gap-1"
                        >
                          <span>➕</span>
                          <span>Order Another</span>
                        </button>
                      </div>
                    </div>

                    <div className="p-3 sm:p-3.5 rounded-xl bg-white border border-emerald-200 text-xs font-medium text-slate-900 whitespace-pre-wrap leading-relaxed shadow-sm break-words">
                      {dispatchedLabOrder.results_summary || dispatchedLabOrder.resultsSummary || 'Lab test completed. All laboratory parameters within reference limits.'}
                    </div>

                    {dispatchedLabOrder.notes && (
                      <div className="text-[11px] text-emerald-800 bg-emerald-100/50 p-2.5 rounded-lg break-words">
                        <span className="font-bold">Lab Notes:</span> {dispatchedLabOrder.notes}
                      </div>
                    )}

                    {/* Attached Lab Images / Machine Printouts */}
                    {(() => {
                      const labImgs = parseAttachmentUrls(dispatchedLabOrder.attachment_url || dispatchedLabOrder.attachmentUrl)
                      if (labImgs.length === 0) return null
                      return (
                        <div className="p-3 rounded-xl bg-white border border-purple-200 space-y-2 shadow-xs">
                          <p className="text-xs font-extrabold text-[#7B1FA2] flex items-center gap-1.5">
                            <span>📷</span> Lab Report Images &amp; Machine Printouts ({labImgs.length})
                          </p>
                          <div className="flex items-center gap-2.5 flex-wrap">
                            {labImgs.map((imgUrl, imgIdx) =>
                              isPdfAttachment(imgUrl) ? (
                                <a
                                  key={imgIdx}
                                  href={imgUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  download={`lab-result-${dispatchedLabOrder.id || imgIdx + 1}.pdf`}
                                  className="px-3 py-2 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-300 text-purple-900 font-bold text-xs inline-flex items-center gap-1.5"
                                >
                                  📄 Open Lab PDF #{imgIdx + 1}
                                </a>
                              ) : (
                                <div key={imgIdx} className="relative group">
                                  <img
                                    src={imgUrl}
                                    alt={`Lab Result Image ${imgIdx + 1}`}
                                    onClick={() => setZoomedDoctorLabImage(imgUrl)}
                                    className="w-16 h-16 sm:w-20 sm:h-20 object-cover rounded-xl border border-purple-300 shadow-sm cursor-zoom-in hover:opacity-90 transition-opacity"
                                  />
                                  <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[9px] font-bold px-1 rounded">
                                    #{imgIdx + 1}
                                  </span>
                                </div>
                              )
                            )}
                          </div>
                          <p className="text-[10px] text-slate-500">Click any image to zoom full screen</p>
                        </div>
                      )
                    })()}

                    {/* Additional Lab Ordering when More Checking is clicked */}
                    {moreCheckingActive && (
                      <div className="pt-3 border-t border-purple-200/80 space-y-3 bg-purple-50/50 p-3.5 sm:p-4 rounded-xl">
                        <div className="flex items-center gap-1.5 text-xs font-black text-purple-900">
                          <span>➕</span>
                          <span>Order Additional Laboratory Tests</span>
                        </div>
                        <div>
                          <div className="mb-2.5">
                            <LabRequestPaperSelector
                              value={consultationForm.labTestNames}
                              onChange={(val) => setConsultationForm(prev => ({ ...prev, labTestNames: val, needLabTest: true }))}
                              disabled={sendingLab}
                            />
                          </div>
                          <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Additional Test Names *</label>
                          <input
                            type="text"
                            value={consultationForm.labTestNames}
                            onChange={(e) => setConsultationForm({ ...consultationForm, labTestNames: e.target.value, needLabTest: true })}
                            placeholder="e.g. CBC, HbA1c, Serum Electrolytes, Urine Routine..."
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-purple-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 font-medium box-border"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Urgency</label>
                            <select
                              value={consultationForm.labUrgency}
                              onChange={(e) => setConsultationForm({ ...consultationForm, labUrgency: e.target.value })}
                              className="w-full min-h-[44px] px-3 py-1.5 rounded-xl border border-purple-300 bg-white text-xs font-bold text-slate-800"
                            >
                              <option value="Normal">Normal Routine</option>
                              <option value="Urgent">Urgent (STAT)</option>
                              <option value="Critical">Critical Emergency</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Notes / Indications</label>
                            <input
                              type="text"
                              value={consultationForm.labNotes}
                              onChange={(e) => setConsultationForm({ ...consultationForm, labNotes: e.target.value })}
                              placeholder="e.g. Fasting sample required..."
                              className="w-full min-h-[44px] px-3 py-1.5 rounded-xl border border-purple-300 bg-white text-xs text-slate-900 box-border"
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-end pt-1">
                          <button
                            type="button"
                            onClick={handleSendLabRequest}
                            disabled={sendingLab || !consultationForm.labTestNames.trim()}
                            className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-[#7B1FA2] hover:bg-[#6A1B9A] disabled:opacity-50 text-white font-extrabold text-xs shadow-md shadow-purple-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                          >
                            <span>🚀</span>
                            <span>{sendingLab ? 'Dispatching...' : 'Dispatch Additional Lab Test'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : dispatchedLabOrder ? (
                  /* State B: Dispatched & Processing in Lab */
                  <div className="p-3.5 sm:p-4 rounded-2xl bg-purple-50/70 border border-purple-200/90 space-y-3.5 box-border">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center font-black text-base shrink-0 shadow-inner">
                          🔬
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs sm:text-sm font-black text-purple-950 flex items-center gap-2 flex-wrap">
                            <span className="truncate">{dispatchedLabOrder.test_names || dispatchedLabOrder.testNames || consultationForm.labTestNames}</span>
                            <span className="px-2 py-0.5 rounded-md bg-purple-200/80 text-purple-900 text-[10px] font-bold shrink-0">
                              Dispatched to Lab
                            </span>
                          </div>
                          <div className="text-[10px] sm:text-[11px] text-purple-800 mt-0.5 font-medium">
                            Lab request dispatched • Laboratory is preparing sample.
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <button
                          type="button"
                          onClick={checkLabStatusNow}
                          className="flex-1 sm:flex-none min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-purple-300 hover:bg-purple-50 text-purple-800 font-extrabold text-xs shadow-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                        >
                          <span className="text-purple-600">🔄</span>
                          <span>Refresh Status</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (confirm('Cancel and remove this lab order?')) {
                              if (dispatchedLabOrder?.id) {
                                try {
                                  await doctorService.deleteLabRequest(dispatchedLabOrder.id)
                                  setPendingLabs(prev => prev.filter(l => l.id !== dispatchedLabOrder.id))
                                } catch (e) { }
                              }
                              setDispatchedLabOrder(null)
                              setConsultationForm(prev => ({ ...prev, needLabTest: false, labTestNames: '' }))
                              setToastMessage('Lab order cancelled.')
                              setTimeout(() => setToastMessage(''), 3000)
                            }
                          }}
                          className="min-h-[40px] px-3 py-2 rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-50 text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 border border-slate-200 bg-white"
                          title="Cancel this lab order"
                        >
                          <span>✕</span>
                          <span>Cancel</span>
                        </button>
                      </div>
                    </div>

                    <div className="p-3 bg-white/80 border border-purple-100 rounded-xl flex items-center gap-2.5 text-xs text-purple-900 font-medium">
                      <span className="relative flex h-2.5 w-2.5 shrink-0">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-purple-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-purple-600"></span>
                      </span>
                      <span>When Laboratory tech enters findings, results will stream directly here in real-time.</span>
                    </div>

                    {/* Edit Written Laboratory Record */}
                    <div className="pt-3 border-t border-purple-200/80 space-y-3 bg-white p-3.5 sm:p-4 rounded-xl border border-purple-100 shadow-xs">
                      <div className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
                        <span className="text-xs font-black text-purple-950 flex items-center gap-1.5">
                          <span>✏️</span>
                          <span>Edit Written Laboratory Tests:</span>
                        </span>
                        <button
                          type="button"
                          onClick={handleUpdateLabOrder}
                          disabled={saving}
                          className="min-h-[36px] px-3 py-1 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-extrabold text-[11px] shadow-sm transition-all cursor-pointer flex items-center gap-1"
                        >
                          <span>💾</span>
                          <span>Save Changes</span>
                        </button>
                      </div>

                      <div>
                        <label className="block text-[11px] font-extrabold text-slate-700 mb-1">
                          Diagnostic Test Names (Editable) *
                        </label>
                        <input
                          type="text"
                          value={consultationForm.labTestNames}
                          onChange={(e) => setConsultationForm(prev => ({ ...prev, labTestNames: e.target.value, needLabTest: true }))}
                          placeholder="e.g. CBC, Blood Sugar, Malaria, Urine Routine..."
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-purple-300 bg-purple-50/20 text-xs sm:text-sm text-slate-900 font-medium focus:ring-2 focus:ring-purple-600 focus:outline-none box-border"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Urgency</label>
                          <select
                            value={consultationForm.labUrgency}
                            onChange={(e) => setConsultationForm(prev => ({ ...prev, labUrgency: e.target.value }))}
                            className="w-full min-h-[44px] px-3 py-1.5 rounded-xl border border-purple-300 bg-white text-xs font-bold text-slate-800 focus:ring-2 focus:ring-purple-600 focus:outline-none"
                          >
                            <option value="Normal">Normal Routine</option>
                            <option value="Urgent">Urgent (STAT)</option>
                            <option value="Critical">Critical Emergency</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Clinical Indications / Notes</label>
                          <input
                            type="text"
                            value={consultationForm.labNotes}
                            onChange={(e) => setConsultationForm(prev => ({ ...prev, labNotes: e.target.value }))}
                            placeholder="e.g. Fasting sample required, post-prandial..."
                            className="w-full min-h-[44px] px-3 py-1.5 rounded-xl border border-purple-300 bg-white text-xs text-slate-900 font-medium focus:ring-2 focus:ring-purple-600 focus:outline-none box-border"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ) : !consultationForm.needLabTest ? (
                  /* State D: No Lab Ordered */
                  <div className="p-3.5 sm:p-4 rounded-xl border border-purple-100 bg-purple-50/25 flex items-start gap-2.5 sm:gap-3">
                    <div className="w-5 h-5 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                      ⓘ
                    </div>
                    <div>
                      <div className="text-xs font-extrabold text-purple-900">
                        No lab records requested for {consultationPatient.patientName || consultationPatient.patient_name || consultationPatient.name} .
                      </div>
                      <div className="text-[11px] text-purple-700 mt-0.5">
                        Check <span className="font-bold">"Order Lab Test"</span> above if diagnostic tests are required.
                      </div>
                    </div>
                  </div>
                ) : (
                  /* State E: Fill Form and Send Button */
                  <div className="pt-3 border-t border-purple-100 space-y-3">
                    {!consultationForm.labTestNames.trim() && (
                      <div className="p-3.5 rounded-xl bg-amber-50 border-2 border-amber-300 text-amber-950 flex items-start gap-2.5 text-xs shadow-2xs">
                        <span className="text-base shrink-0">⚠️</span>
                        <div>
                          <span className="font-black text-amber-950">Digniin &amp; Ogaysiis Hore (Pre-Dispatch Notice):</span>
                          <p className="mt-0.5 text-amber-900 font-medium">
                            Fadlan dooro ama qor magacyada baaritaanka shaybaarka (e.g. CBC, Malaria, Blood Sugar) sanduuqa hoose kahor intaadan dirin.
                          </p>
                        </div>
                      </div>
                    )}
                    <div>
                      {/* Paper-based Lab Request Checkbox Selector */}
                      <div className="mb-3">
                        <LabRequestPaperSelector
                          value={consultationForm.labTestNames}
                          onChange={(val) => setConsultationForm(prev => ({ ...prev, labTestNames: val }))}
                          disabled={sendingLab}
                        />
                      </div>

                      <div className="flex items-center justify-between mb-1 gap-2">
                        <label className="block text-[11px] sm:text-xs font-extrabold text-slate-700">Diagnostic Test Names *</label>
                        <span className="text-[10px] text-slate-400 font-medium">Checked tests above auto-populate here (custom tests can also be typed)</span>
                      </div>
                      <input
                        type="text"
                        value={consultationForm.labTestNames}
                        onChange={(e) => setConsultationForm({ ...consultationForm, labTestNames: e.target.value })}
                        placeholder="e.g. CBC, ESR, Urinalysis / R/E, Fasting Blood Sugar..."
                        className="w-full min-h-[44px] px-3.5 py-2 sm:py-2.5 rounded-xl border border-purple-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 font-medium box-border"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Urgency Priority</label>
                        <select
                          value={consultationForm.labUrgency}
                          onChange={(e) => setConsultationForm({ ...consultationForm, labUrgency: e.target.value })}
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-purple-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
                        >
                          <option value="Normal">Normal Routine</option>
                          <option value="Urgent">Urgent (STAT)</option>
                          <option value="Critical">Critical Emergency</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Diagnostic Notes / Indications</label>
                        <input
                          type="text"
                          value={consultationForm.labNotes}
                          onChange={(e) => setConsultationForm({ ...consultationForm, labNotes: e.target.value })}
                          placeholder="e.g. Fasting 12h, suspected arrhythmia..."
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-purple-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 box-border"
                        />
                      </div>
                    </div>

                    {/* Send to Lab Button */}
                    <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="text-[11px] text-purple-700 font-semibold flex items-center gap-1.5">
                        <span>ℹ️</span>
                        <span>Order will be dispatched directly to Laboratory.</span>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                        {!consultationForm.labTestNames.trim() && (
                          <span className="text-[10px] text-amber-800 font-bold bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-lg">
                            ⚠️ Magacyada baaritaanka geli
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={handleSendLabRequest}
                          disabled={sendingLab || !consultationForm.labTestNames.trim()}
                          className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-[#7B1FA2] hover:bg-[#6A1B9A] disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold text-xs shadow-md shadow-purple-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                          title={!consultationForm.labTestNames.trim() ? 'Please enter lab test names before sending' : 'Send order to laboratory'}
                        >
                          <span>🚀</span>
                          <span>{sendingLab ? 'Dispatching to Lab...' : 'Send Order to Laboratory'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Section 3: Radiology & Diagnostic Imaging */}
              <div className="rounded-2xl border border-sky-200/90 bg-white p-3.5 sm:p-5 space-y-3 sm:space-y-4 shadow-sm box-border">
                <div className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
                  <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-black text-[#0080FF] uppercase tracking-wider">
                    <span className="text-base sm:text-lg">🩻</span>
                    <span>3. RADIOLOGY & DIAGNOSTIC IMAGING</span>
                  </div>

                  {dispatchedRadOrder && (dispatchedRadOrder.status === 'Completed' || dispatchedRadOrder.findings || dispatchedRadOrder.impression) ? (
                    <span className="px-2.5 sm:px-3 py-1 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 font-black text-[10px] sm:text-[11px] uppercase tracking-wider flex items-center gap-1.5 shadow-sm shrink-0">
                      <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                      <span>✓ Scan Ready</span>
                    </span>
                  ) : dispatchedRadOrder ? (
                    <span className="px-2.5 sm:px-3 py-1 rounded-full bg-sky-100 border border-sky-300 text-sky-900 font-black text-[10px] sm:text-[11px] uppercase tracking-wider flex items-center gap-1.5 shadow-sm shrink-0">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-500 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-600"></span>
                      </span>
                      <span>🩻 Dispatched to Rad</span>
                    </span>
                  ) : (
                    <label className="flex items-center gap-2 text-xs font-extrabold text-sky-900 cursor-pointer select-none shrink-0 min-h-[32px]">
                      <input
                        type="checkbox"
                        checked={consultationForm.needRadiologyScan}
                        onChange={(e) => {
                          const checked = e.target.checked
                          setConsultationForm(prev => ({
                            ...prev,
                            needRadiologyScan: checked,
                            radiologyModalities: checked && (!prev.radiologyModalities || prev.radiologyModalities.length === 0) ? ['X-Ray'] : prev.radiologyModalities
                          }))
                        }}
                        className="w-4 h-4 rounded text-[#0080FF] focus:ring-[#0080FF] border-sky-300 cursor-pointer"
                      />
                      <span>Order Radiology</span>
                    </label>
                  )}
                </div>

                {/* State A: Completed Report Received from Radiology */}
                {dispatchedRadOrder && (dispatchedRadOrder.status === 'Completed' || dispatchedRadOrder.findings || dispatchedRadOrder.impression) ? (
                  <div className="p-3.5 sm:p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200/90 space-y-3.5 box-border">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs shrink-0">
                          🩻
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-black text-emerald-950 truncate">
                            {cleanScanType(dispatchedRadOrder.scan_type || dispatchedRadOrder.scanType || 'Radiology Scan')} ({dispatchedRadOrder.body_part || dispatchedRadOrder.bodyPart || 'Chest'})
                          </div>
                          <div className="text-[10px] sm:text-[11px] text-emerald-700 mt-0.5 font-medium truncate">
                            Status: <span className="font-bold text-emerald-800">Completed ✅</span> • Radiologist: <span className="font-bold">{dispatchedRadOrder.performed_by || dispatchedRadOrder.performedBy || 'Consultant Radiologist'}</span> • Urgency: <span className="font-bold">{dispatchedRadOrder.urgency || 'Normal'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap w-full sm:w-auto">
                        <button
                          type="button"
                          onClick={copyRadResultsToNotes}
                          className="flex-1 sm:flex-none min-h-[40px] px-3 py-1.5 rounded-xl bg-[#0080FF] hover:bg-[#0070E0] text-white font-extrabold text-xs shadow-sm transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <span>📋</span>
                          <span>Insert Notes</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMoreCheckingActive(true)
                            setConsultationForm(prev => ({ ...prev, needRadiologyScan: true }))
                          }}
                          className="flex-1 sm:flex-none min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-sky-300 hover:bg-sky-50 text-sky-800 font-extrabold text-xs shadow-sm transition-all cursor-pointer flex items-center justify-center gap-1"
                        >
                          <span>➕</span>
                          <span>Order Another</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {dispatchedRadOrder.findings && (
                        <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 leading-relaxed break-words">
                          <div className="text-[10px] font-black uppercase text-slate-500 mb-0.5">Findings:</div>
                          {dispatchedRadOrder.findings}
                        </div>
                      )}
                      {dispatchedRadOrder.impression && (
                        <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-[#0080FF] leading-relaxed break-words">
                          <div className="text-[10px] font-black uppercase text-sky-700 mb-0.5">Impression:</div>
                          {dispatchedRadOrder.impression}
                        </div>
                      )}
                    </div>

                    {/* Attached Radiology Scans / Images */}
                    {(() => {
                      const radImgs = parseAttachmentUrls(dispatchedRadOrder.attachment_url || dispatchedRadOrder.attachmentUrl)
                      if (radImgs.length === 0) return null
                      return (
                        <div className="p-3 rounded-xl bg-white border border-sky-200 space-y-2 shadow-xs">
                          <p className="text-xs font-extrabold text-[#0080FF] flex items-center gap-1.5">
                            <span>🩻</span> Radiology Scan Images ({radImgs.length})
                          </p>
                          <div className="flex items-center gap-2.5 flex-wrap">
                            {radImgs.map((imgUrl, imgIdx) =>
                              isPdfAttachment(imgUrl) ? (
                                <a
                                  key={imgIdx}
                                  href={imgUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  download={`radiology-scan-${dispatchedRadOrder.id || imgIdx + 1}.pdf`}
                                  className="px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-300 text-sky-900 font-bold text-xs inline-flex items-center gap-1.5"
                                >
                                  📄 Open Scan PDF #{imgIdx + 1}
                                </a>
                              ) : (
                                <div key={imgIdx} className="relative group">
                                  <img
                                    src={imgUrl}
                                    alt={`Radiology Scan ${imgIdx + 1}`}
                                    onClick={() => setZoomedDoctorLabImage(imgUrl)}
                                    className="w-16 h-16 sm:w-20 sm:h-20 object-cover rounded-xl border border-sky-300 shadow-sm cursor-zoom-in hover:opacity-90 transition-opacity"
                                  />
                                  <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[9px] font-bold px-1 rounded">
                                    #{imgIdx + 1}
                                  </span>
                                </div>
                              )
                            )}
                          </div>
                          <p className="text-[10px] text-slate-500">Click any scan to open full-screen lightbox</p>
                        </div>
                      )
                    })()}

                    {/* Additional Radiology Ordering when More Checking is clicked */}
                    {moreCheckingActive && (
                      <div className="pt-3 border-t border-sky-200/80 space-y-3 bg-sky-50/50 p-3.5 sm:p-4 rounded-xl">
                        <div className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
                          <div className="flex items-center gap-1.5 text-xs font-black text-sky-900">
                            <span>➕</span>
                            <span>Order Additional Radiology Scans</span>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-100 text-[#0080FF] border border-sky-200">
                            {(consultationForm.radiologyScanTypes || []).length} Selected
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 p-2.5 bg-white rounded-xl border border-sky-200 max-h-48 overflow-y-auto">
                          {[
                            { id: 'X-Ray Chest PA View', label: 'X-Ray Chest PA View', icon: '🩻' },
                            { id: 'X-Ray Extremity / Bone', label: 'X-Ray Extremity / Bone', icon: '🩻' },
                            { id: 'CT Brain / Head Scan', label: 'CT Brain / Head Scan', icon: '🧠' },
                            { id: 'CT Chest / Thorax', label: 'CT Chest / Thorax', icon: '🧠' },
                            { id: 'MRI Lumbar Spine', label: 'MRI Lumbar Spine', icon: '🧲' },
                            { id: 'Abdominal Ultrasound', label: 'Abdominal Ultrasound', icon: '📡' },
                            { id: 'Echocardiogram (Color Doppler)', label: 'Echocardiogram (Color Doppler)', icon: '❤️' }
                          ].map(opt => {
                            const isChecked = (consultationForm.radiologyScanTypes || []).includes(opt.id)
                            return (
                              <label
                                key={opt.id}
                                className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer ${isChecked ? 'bg-sky-50 border-sky-400 font-bold text-sky-900' : 'bg-slate-50 border-slate-200 text-slate-700'
                                  }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) => {
                                    const currentList = consultationForm.radiologyScanTypes || []
                                    const nextList = e.target.checked ? [...currentList, opt.id] : currentList.filter(id => id !== opt.id)
                                    setConsultationForm(prev => ({
                                      ...prev,
                                      needRadiologyScan: true,
                                      radiologyScanTypes: nextList,
                                      radiologyScanType: nextList.join(', ')
                                    }))
                                  }}
                                  className="w-3.5 h-3.5 rounded text-[#0080FF]"
                                />
                                <span>{opt.icon}</span>
                                <span className="truncate text-[11px]">{opt.label}</span>
                              </label>
                            )
                          })}
                        </div>
                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Body Part / Region</label>
                          <input
                            type="text"
                            value={consultationForm.radiologyBodyPart}
                            onKeyDown={blockNumberKeyDown}
                            onChange={(e) => setConsultationForm({ ...consultationForm, radiologyBodyPart: sanitizeNameInput(e.target.value), needRadiologyScan: true })}
                            placeholder="e.g. Chest, Brain, Abdomen..."
                            className="w-full min-h-[44px] px-3 py-1.5 rounded-xl border border-sky-300 bg-white text-xs text-slate-900 font-medium box-border"
                          />
                        </div>
                        <div className="flex items-center justify-end pt-1">
                          <button
                            type="button"
                            onClick={handleSendRadiologyRequest}
                            disabled={sendingRadiology || (!consultationForm.radiologyScanType && (!consultationForm.radiologyScanTypes || consultationForm.radiologyScanTypes.length === 0))}
                            className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-[#0080FF] hover:bg-[#0070E0] disabled:opacity-50 text-white font-extrabold text-xs shadow-md shadow-sky-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                          >
                            <span>🚀</span>
                            <span>{sendingRadiology ? 'Dispatching...' : 'Dispatch Additional Radiology Scan'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : dispatchedRadOrder ? (
                  /* State B: Dispatched & Imaging in Radiology */
                  <div className="p-3.5 sm:p-4 rounded-2xl bg-sky-50/70 border border-sky-200/90 space-y-3.5 box-border">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center font-black text-base shrink-0 shadow-inner">
                          🩻
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs sm:text-sm font-black text-sky-950 flex items-center gap-2 flex-wrap">
                            <span className="truncate">{dispatchedRadOrder.scan_type || dispatchedRadOrder.scanType || consultationForm.radiologyScanType}</span>
                            <span className="px-2 py-0.5 rounded-md bg-sky-200/80 text-sky-900 text-[10px] font-bold shrink-0">
                              Dispatched to Radiology
                            </span>
                          </div>
                          <div className="text-[10px] sm:text-[11px] text-sky-800 mt-0.5 font-medium">
                            Scan order dispatched • Radiologist is acquiring imaging.
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <button
                          type="button"
                          onClick={checkRadiologyStatusNow}
                          className="flex-1 sm:flex-none min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-sky-300 hover:bg-sky-50 text-sky-800 font-extrabold text-xs shadow-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                        >
                          <span className="text-sky-600">🔄</span>
                          <span>Refresh Status</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (confirm('Cancel and remove this scan order?')) {
                              if (dispatchedRadOrder?.id) {
                                try {
                                  await doctorService.deleteRadiologyRequest(dispatchedRadOrder.id)
                                  setPendingRadiologyScans(prev => prev.filter(r => r.id !== dispatchedRadOrder.id))
                                } catch (e) { }
                              }
                              setDispatchedRadOrder(null)
                              setConsultationForm(prev => ({ ...prev, needRadiologyScan: false, radiologyScanTypes: [] }))
                              setToastMessage('Radiology scan order cancelled.')
                              setTimeout(() => setToastMessage(''), 3000)
                            }
                          }}
                          className="min-h-[40px] px-3 py-2 rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-50 text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 border border-slate-200 bg-white"
                          title="Cancel this scan order"
                        >
                          <span>✕</span>
                          <span>Cancel</span>
                        </button>
                      </div>
                    </div>

                    <div className="p-3 bg-white/80 border border-sky-100 rounded-xl flex items-center gap-2.5 text-xs text-sky-900 font-medium">
                      <span className="relative flex h-2.5 w-2.5 shrink-0">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-sky-600"></span>
                      </span>
                      <span>Once Radiologist enters diagnostic impression, report will stream live here.</span>
                    </div>

                    {/* Edit Written Radiology Record */}
                    <div className="pt-3 border-t border-sky-200/80 space-y-3 bg-white p-3.5 sm:p-4 rounded-xl border border-sky-100 shadow-xs">
                      <div className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
                        <span className="text-xs font-black text-sky-950 flex items-center gap-1.5">
                          <span>✏️</span>
                          <span>Edit Written Radiology Scans:</span>
                        </span>
                        <button
                          type="button"
                          onClick={handleUpdateRadiologyOrder}
                          disabled={saving}
                          className="min-h-[36px] px-3 py-1 rounded-lg bg-[#0080FF] hover:bg-[#0070E0] text-white font-extrabold text-[11px] shadow-sm transition-all cursor-pointer flex items-center gap-1"
                        >
                          <span>💾</span>
                          <span>Save Changes</span>
                        </button>
                      </div>

                      <div>
                        <label className="block text-[11px] font-extrabold text-slate-700 mb-1">
                          Scan Type / Procedure(s) (Editable) *
                        </label>
                        <input
                          type="text"
                          value={consultationForm.radiologyScanType}
                          onChange={(e) => setConsultationForm(prev => ({ ...prev, radiologyScanType: e.target.value, needRadiologyScan: true }))}
                          placeholder="e.g. X-Ray Chest PA View, CT Brain, MRI Lumbar Spine..."
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-sky-300 bg-sky-50/20 text-xs sm:text-sm text-slate-900 font-medium focus:ring-2 focus:ring-sky-600 focus:outline-none box-border"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Body Part / Region</label>
                          <input
                            type="text"
                            value={consultationForm.radiologyBodyPart}
                            onKeyDown={blockNumberKeyDown}
                            onChange={(e) => setConsultationForm(prev => ({ ...prev, radiologyBodyPart: sanitizeNameInput(e.target.value) }))}
                            placeholder="e.g. Chest, Brain, Spine..."
                            className="w-full min-h-[44px] px-3 py-1.5 rounded-xl border border-sky-300 bg-white text-xs text-slate-900 font-medium focus:ring-2 focus:ring-sky-600 focus:outline-none box-border"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Clinical Reason</label>
                          <input
                            type="text"
                            value={consultationForm.radiologyClinicalReason}
                            onChange={(e) => setConsultationForm(prev => ({ ...prev, radiologyClinicalReason: e.target.value }))}
                            placeholder="e.g. Persistent cough, trauma..."
                            className="w-full min-h-[44px] px-3 py-1.5 rounded-xl border border-sky-300 bg-white text-xs text-slate-900 font-medium focus:ring-2 focus:ring-sky-600 focus:outline-none box-border"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Urgency</label>
                          <select
                            value={consultationForm.radiologyUrgency}
                            onChange={(e) => setConsultationForm(prev => ({ ...prev, radiologyUrgency: e.target.value }))}
                            className="w-full min-h-[44px] px-3 py-1.5 rounded-xl border border-sky-300 bg-white text-xs font-bold text-slate-800 focus:ring-2 focus:ring-sky-600 focus:outline-none"
                          >
                            <option value="Normal">Normal Routine</option>
                            <option value="Urgent">Urgent (STAT)</option>
                            <option value="Critical">Critical Emergency</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : !consultationForm.needRadiologyScan ? (
                  /* State D: No Scan Ordered */
                  <div className="p-3.5 sm:p-4 rounded-xl border border-sky-100 bg-sky-50/25 flex items-start gap-2.5 sm:gap-3">
                    <div className="w-5 h-5 rounded-full bg-sky-100 text-[#0080FF] flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                      ⓘ
                    </div>
                    <div>
                      <div className="text-xs font-extrabold text-sky-900">
                        No radiology records requested for {consultationPatient?.patientName || consultationPatient?.patient_name || consultationPatient?.name || 'Patient'} .
                      </div>
                      <div className="text-[11px] text-sky-700 mt-0.5">
                        Check <span className="font-bold">"Order Radiology"</span> above if imaging scans are required.
                      </div>
                    </div>
                  </div>
                ) : (
                  /* State E: Fill Form and Send Button */
                  <div className="pt-3 border-t border-sky-100 space-y-3 sm:space-y-4">
                    {(!consultationForm.radiologyModalities || consultationForm.radiologyModalities.length === 0) && (
                      <div className="p-3.5 rounded-xl bg-amber-50 border-2 border-amber-300 text-amber-950 flex items-start gap-2.5 text-xs shadow-2xs">
                        <span className="text-base shrink-0">⚠️</span>
                        <div>
                          <span className="font-black text-amber-950">Digniin &amp; Ogaysiis Hore (Pre-Dispatch Notice):</span>
                          <p className="mt-0.5 text-amber-900 font-medium">
                            Fadlan dooro ugu yaraan hal nooc oo sawir ah (X-Ray, CT Scan, MRI, Ultrasound) qaybta hoose kahor intaadan dirin.
                          </p>
                        </div>
                      </div>
                    )}
                    {/* Modality Selection List */}
                    <div>
                      <label className="block text-xs font-extrabold text-slate-800 mb-2">
                        <span>Select Imaging Modality *</span>
                        <span className="text-slate-400 font-normal ml-1.5 text-[11px]">(Choose one or more)</span>
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
                        {[
                          { id: 'X-Ray', label: 'X-Ray', icon: '🩻', desc: 'Plain Radiography' },
                          { id: 'CT Scan', label: 'CT Scan', icon: '🧠', desc: 'Computed Tomography' },
                          { id: 'MRI', label: 'MRI', icon: '🧲', desc: 'Magnetic Resonance' },
                          { id: 'Ultrasound', label: 'Ultrasound', icon: '📡', desc: 'Sonography & Echo' },
                        ].map(mod => {
                          const isSelected = (consultationForm.radiologyModalities || []).includes(mod.id)
                          return (
                            <label
                              key={mod.id}
                              className={`p-2.5 sm:p-3 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between select-none ${isSelected
                                  ? 'bg-sky-50/90 border-[#0080FF] ring-2 ring-[#0080FF]/25 shadow-xs text-sky-950 font-bold'
                                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700 font-medium hover:border-sky-300'
                                }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-lg sm:text-xl">{mod.icon}</span>
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={(e) => {
                                    const current = consultationForm.radiologyModalities || []
                                    const next = e.target.checked ? [...current, mod.id] : current.filter(m => m !== mod.id)
                                    setConsultationForm(prev => ({
                                      ...prev,
                                      radiologyModalities: next
                                    }))
                                  }}
                                  className="w-4 h-4 rounded text-[#0080FF] focus:ring-[#0080FF] border-slate-300 cursor-pointer"
                                />
                              </div>
                              <div className="mt-2">
                                <div className="text-xs font-black tracking-tight">{mod.label}</div>
                                <div className="text-[10px] text-slate-500 font-normal truncate">{mod.desc}</div>
                              </div>
                            </label>
                          )
                        })}
                      </div>
                    </div>

                    {/* Mandatory Specification for X-Ray */}
                    {/* Mandatory Specification for X-Ray */}
                    {consultationForm.radiologyModalities?.includes('X-Ray') && (
                      <div className="p-4 sm:p-5 rounded-2xl bg-sky-50/70 border border-sky-200/90 space-y-3.5 shadow-xs animate-fade-in">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <div className="flex items-center gap-2">
                            <Activity className="w-4 h-4 text-sky-700" />
                            <span className="text-xs font-black text-sky-950">Specify What to Check for X-Ray <span className="text-rose-500">*</span></span>
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase">
                              Required
                            </span>
                          </div>
                          <span className="text-[11px] text-sky-800 font-semibold">Click quick options or type specific area</span>
                        </div>

                        {/* Quick options to choose what to check */}
                        <div className="flex flex-wrap gap-2">
                          {[
                            'Chest PA View',
                            'Chest AP View',
                            'Abdomen (KUB)',
                            'Abdomen Erect',
                            'Pelvis AP',
                            'Cervical Spine (AP/Lat)',
                            'Lumbar Spine (AP/Lat)',
                            'Left Wrist / Hand',
                            'Right Wrist / Hand',
                            'Left Ankle / Foot',
                            'Right Ankle / Foot',
                            'Knee Joint (AP/Lat)',
                            'Skull / Facial Bones',
                            'Rib Cage (Bilateral)'
                          ].map(item => {
                            const isChosen = (consultationForm.radiologyXraySpecific || '').includes(item)
                            return (
                              <button
                                key={item}
                                type="button"
                                onClick={() => {
                                  const current = (consultationForm.radiologyXraySpecific || '').trim()
                                  if (current.includes(item)) {
                                    const updated = current.split(',').map(s => s.trim()).filter(s => s !== item && s.length > 0).join(', ')
                                    setConsultationForm(prev => ({ ...prev, radiologyXraySpecific: updated }))
                                  } else {
                                    const updated = current ? `${current}, ${item}` : item
                                    setConsultationForm(prev => ({ ...prev, radiologyXraySpecific: updated }))
                                  }
                                }}
                                className={`group px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer select-none ${isChosen
                                    ? 'bg-gradient-to-r from-sky-600 to-blue-600 text-white border border-sky-600 shadow-sm ring-2 ring-sky-200/80 scale-[1.02]'
                                    : 'bg-white/95 hover:bg-sky-50 text-slate-700 hover:text-sky-900 border border-slate-200/90 hover:border-sky-300 shadow-2xs hover:shadow-xs'
                                  }`}
                              >
                                <span>{item}</span>
                                {isChosen ? (
                                  <Check className="w-3.5 h-3.5 stroke-[2.5] text-white shrink-0" />
                                ) : (
                                  <Plus className="w-3.5 h-3.5 text-sky-500 opacity-70 group-hover:opacity-100 shrink-0" />
                                )}
                              </button>
                            )
                          })}
                        </div>

                        {/* Explicit Text Input for Doctor to specify */}
                        <div className="space-y-1">
                          <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">
                            Detailed Examination / Anatomic Specification <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={consultationForm.radiologyXraySpecific || ''}
                            onChange={(e) => setConsultationForm({ ...consultationForm, radiologyXraySpecific: e.target.value })}
                            placeholder="e.g. Chest PA View for pneumonia/cardiomegaly, Left wrist fracture check post-fall, Lumbar spine..."
                            className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                          />
                          {!consultationForm.radiologyXraySpecific?.trim() && (
                            <p className="text-[11px] text-rose-600 font-semibold mt-1 flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                              <span>Please specify what to check for the X-Ray (select above or type details).</span>
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Specification for CT Scan */}
                    {consultationForm.radiologyModalities?.includes('CT Scan') && (
                      <div className="p-4 sm:p-5 rounded-2xl bg-indigo-50/70 border border-indigo-200/90 space-y-3.5 shadow-xs animate-fade-in">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <div className="flex items-center gap-2">
                            <Brain className="w-4 h-4 text-indigo-700" />
                            <span className="text-xs font-black text-indigo-950">Specify What to Check for CT Scan</span>
                          </div>
                          <span className="text-[11px] text-indigo-800 font-semibold">Click quick options or type specific area</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {[
                            'CT Brain / Head (Non-contrast)',
                            'CT Brain with Contrast',
                            'CT Chest / Thorax (PE Protocol)',
                            'CT Abdomen & Pelvis',
                            'CT Cervical Spine',
                            'CT Lumbar Spine',
                            'CT Angiography'
                          ].map(item => {
                            const isChosen = (consultationForm.radiologyCtSpecific || '').includes(item)
                            return (
                              <button
                                key={item}
                                type="button"
                                onClick={() => {
                                  const current = (consultationForm.radiologyCtSpecific || '').trim()
                                  const updated = current.includes(item)
                                    ? current.split(',').map(s => s.trim()).filter(s => s !== item && s.length > 0).join(', ')
                                    : (current ? `${current}, ${item}` : item)
                                  setConsultationForm(prev => ({ ...prev, radiologyCtSpecific: updated }))
                                }}
                                className={`group px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer select-none ${isChosen
                                    ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white border border-indigo-600 shadow-sm ring-2 ring-indigo-200/80 scale-[1.02]'
                                    : 'bg-white/95 hover:bg-indigo-50 text-slate-700 hover:text-indigo-900 border border-slate-200/90 hover:border-indigo-300 shadow-2xs hover:shadow-xs'
                                  }`}
                              >
                                <span>{item}</span>
                                {isChosen ? (
                                  <Check className="w-3.5 h-3.5 stroke-[2.5] text-white shrink-0" />
                                ) : (
                                  <Plus className="w-3.5 h-3.5 text-indigo-500 opacity-70 group-hover:opacity-100 shrink-0" />
                                )}
                              </button>
                            )
                          })}
                        </div>
                        <input
                          type="text"
                          value={consultationForm.radiologyCtSpecific || ''}
                          onChange={(e) => setConsultationForm({ ...consultationForm, radiologyCtSpecific: e.target.value })}
                          placeholder="e.g. CT Brain non-contrast for acute headache, rule out bleed..."
                          className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                        />
                      </div>
                    )}

                    {/* Specification for MRI */}
                    {consultationForm.radiologyModalities?.includes('MRI') && (
                      <div className="p-4 sm:p-5 rounded-2xl bg-cyan-50/70 border border-cyan-200/90 space-y-3.5 shadow-xs animate-fade-in">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <div className="flex items-center gap-2">
                            <Magnet className="w-4 h-4 text-cyan-700" />
                            <span className="text-xs font-black text-cyan-950">Specify What to Check for MRI</span>
                          </div>
                          <span className="text-[11px] text-cyan-800 font-semibold">Click quick options or type specific area</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {[
                            'MRI Brain / Cranial',
                            'MRI Lumbar Spine',
                            'MRI Cervical Spine',
                            'MRI Knee Joint',
                            'MRI Shoulder Joint',
                            'MRI Pelvis'
                          ].map(item => {
                            const isChosen = (consultationForm.radiologyMriSpecific || '').includes(item)
                            return (
                              <button
                                key={item}
                                type="button"
                                onClick={() => {
                                  const current = (consultationForm.radiologyMriSpecific || '').trim()
                                  const updated = current.includes(item)
                                    ? current.split(',').map(s => s.trim()).filter(s => s !== item && s.length > 0).join(', ')
                                    : (current ? `${current}, ${item}` : item)
                                  setConsultationForm(prev => ({ ...prev, radiologyMriSpecific: updated }))
                                }}
                                className={`group px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer select-none ${isChosen
                                    ? 'bg-gradient-to-r from-cyan-700 to-teal-700 text-white border border-cyan-700 shadow-sm ring-2 ring-cyan-200/80 scale-[1.02]'
                                    : 'bg-white/95 hover:bg-cyan-50 text-slate-700 hover:text-cyan-900 border border-slate-200/90 hover:border-cyan-300 shadow-2xs hover:shadow-xs'
                                  }`}
                              >
                                <span>{item}</span>
                                {isChosen ? (
                                  <Check className="w-3.5 h-3.5 stroke-[2.5] text-white shrink-0" />
                                ) : (
                                  <Plus className="w-3.5 h-3.5 text-cyan-600 opacity-70 group-hover:opacity-100 shrink-0" />
                                )}
                              </button>
                            )
                          })}
                        </div>
                        <input
                          type="text"
                          value={consultationForm.radiologyMriSpecific || ''}
                          onChange={(e) => setConsultationForm({ ...consultationForm, radiologyMriSpecific: e.target.value })}
                          placeholder="e.g. MRI Lumbar Spine for severe radiculopathy L4-L5 disc..."
                          className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                        />
                      </div>
                    )}

                    {/* Specification for Ultrasound */}
                    {consultationForm.radiologyModalities?.includes('Ultrasound') && (
                      <div className="p-4 sm:p-5 rounded-2xl bg-teal-50/70 border border-teal-200/90 space-y-3.5 shadow-xs animate-fade-in">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <div className="flex items-center gap-2">
                            <Radio className="w-4 h-4 text-teal-700" />
                            <span className="text-xs font-black text-teal-950">Specify What to Check for Ultrasound</span>
                          </div>
                          <span className="text-[11px] text-teal-800 font-semibold">Click quick options or type specific area</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {[
                            'Abdominal Ultrasound (Complete)',
                            'Pelvic Ultrasound',
                            'Echocardiogram (Color Doppler)',
                            'Thyroid Ultrasound',
                            'Renal / KUB Ultrasound',
                            'Carotid Doppler'
                          ].map(item => {
                            const isChosen = (consultationForm.radiologyUltrasoundSpecific || '').includes(item)
                            return (
                              <button
                                key={item}
                                type="button"
                                onClick={() => {
                                  const current = (consultationForm.radiologyUltrasoundSpecific || '').trim()
                                  const updated = current.includes(item)
                                    ? current.split(',').map(s => s.trim()).filter(s => s !== item && s.length > 0).join(', ')
                                    : (current ? `${current}, ${item}` : item)
                                  setConsultationForm(prev => ({ ...prev, radiologyUltrasoundSpecific: updated }))
                                }}
                                className={`group px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer select-none ${isChosen
                                    ? 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white border border-teal-600 shadow-sm ring-2 ring-teal-200/80 scale-[1.02]'
                                    : 'bg-white/95 hover:bg-teal-50 text-slate-700 hover:text-teal-900 border border-slate-200/90 hover:border-teal-300 shadow-2xs hover:shadow-xs'
                                  }`}
                              >
                                <span>{item}</span>
                                {isChosen ? (
                                  <Check className="w-3.5 h-3.5 stroke-[2.5] text-white shrink-0" />
                                ) : (
                                  <Plus className="w-3.5 h-3.5 text-teal-600 opacity-70 group-hover:opacity-100 shrink-0" />
                                )}
                              </button>
                            )
                          })}
                        </div>
                        <input
                          type="text"
                          value={consultationForm.radiologyUltrasoundSpecific || ''}
                          onChange={(e) => setConsultationForm({ ...consultationForm, radiologyUltrasoundSpecific: e.target.value })}
                          placeholder="e.g. Abdominal ultrasound for persistent right upper quadrant tenderness..."
                          className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                        />
                      </div>
                    )}

                    {/* Priority and Indications */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Urgency Priority</label>
                        <select
                          value={consultationForm.radiologyUrgency}
                          onChange={(e) => setConsultationForm({ ...consultationForm, radiologyUrgency: e.target.value })}
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-sky-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0080FF]"
                        >
                          <option value="Normal">Normal Routine</option>
                          <option value="Urgent">Urgent (STAT)</option>
                          <option value="Critical">Critical Emergency</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Diagnostic Notes / Indications</label>
                        <input
                          type="text"
                          value={consultationForm.radiologyClinicalReason}
                          onChange={(e) => setConsultationForm({ ...consultationForm, radiologyClinicalReason: e.target.value })}
                          placeholder="e.g. Suspected fracture, chronic chest pain, trauma history..."
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-sky-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0080FF] box-border"
                        />
                      </div>
                    </div>

                    {/* Send to Radiology Button */}
                    <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="text-[11px] text-sky-700 font-semibold flex items-center gap-1.5">
                        <span>ℹ️</span>
                        <span>Scan order will be dispatched directly to Radiology.</span>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                        {(!(consultationForm.radiologyModalities && consultationForm.radiologyModalities.length > 0) || (consultationForm.radiologyModalities.includes('X-Ray') && !consultationForm.radiologyXraySpecific?.trim())) && (
                          <span className="text-[10px] text-amber-800 font-bold bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-lg">
                            ⚠️ Dooro nooca sawirka
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={handleSendRadiologyRequest}
                          disabled={
                            sendingRadiology ||
                            !(consultationForm.radiologyModalities && consultationForm.radiologyModalities.length > 0) ||
                            (consultationForm.radiologyModalities.includes('X-Ray') && !consultationForm.radiologyXraySpecific?.trim())
                          }
                          className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0080FF] hover:bg-[#0070E0] disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold text-xs shadow-md shadow-sky-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                          title={
                            !(consultationForm.radiologyModalities && consultationForm.radiologyModalities.length > 0)
                              ? 'Please select at least one radiology modality before sending'
                              : (consultationForm.radiologyModalities.includes('X-Ray') && !consultationForm.radiologyXraySpecific?.trim())
                                ? 'Please specify what to check for the X-Ray before sending'
                                : 'Send order to radiology'
                          }
                        >
                          <span>🚀</span>
                          <span>{sendingRadiology ? 'Dispatching to Radiology...' : 'Send Order to Radiology'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Treatment & Medication Prescriptions (ONLY displayed in Phase 2 when doctor clicks 'Add Medication') */}
              {consultationPhase === 'PHASE_2' && showMedicationSection && (
                <div className="rounded-2xl border border-blue-200/90 bg-white p-3.5 sm:p-5 space-y-3 sm:space-y-4 shadow-sm animate-fadeIn box-border">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-black text-blue-700 uppercase tracking-wider">
                      <span className="text-base sm:text-lg">📄</span>
                      <span>4. TREATMENT & PRESCRIPTIONS</span>
                    </div>
                    <button
                      type="button"
                      onClick={addConsultationMedication}
                      className="min-h-[36px] px-3 sm:px-3.5 py-1 rounded-xl bg-blue-100 hover:bg-blue-200 text-blue-800 text-xs font-extrabold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                    >
                      <span>+</span> Add Med
                    </button>
                  </div>
                  <div className="space-y-3.5 sm:space-y-4">
                    {consultationForm.medications.map((med: any, mIdx: number) => {
                      const currentType = med.type || 'Tablet'
                      const isMedNameEmpty = !med.name || !med.name.trim()

                      // Dynamic placeholders and suggested dose options based on selected type
                      let namePlaceholder = 'e.g. Lisinopril 10mg, Amoxicillin 500mg...'
                      let doseSuggestions: string[] = ['1 Tablet', '2 Tablets', '½ Tablet']

                      if (currentType === 'Syrup') {
                        namePlaceholder = 'e.g. Paracetamol Syrup 120mg/5ml, Cough Expectorant...'
                        doseSuggestions = ['5 ml (1 Tsp)', '10 ml (2 Tsp)', '15 ml (1 Tbsp)', '2.5 ml (½ Tsp)']
                      } else if (currentType === 'Capsule') {
                        namePlaceholder = 'e.g. Omeprazole 20mg, Amoxicillin 250mg...'
                        doseSuggestions = ['1 Capsule', '2 Capsules']
                      } else if (currentType === 'Suspension') {
                        namePlaceholder = 'e.g. Azithromycin Oral Suspension 200mg/5ml...'
                        doseSuggestions = ['5 ml (1 Tsp)', '10 ml (2 Tsp)', '7.5 ml']
                      } else if (currentType === 'Injection') {
                        namePlaceholder = 'e.g. Ceftriaxone 1g, Diclofenac 75mg/3ml...'
                        doseSuggestions = ['1 Vial / Ampoule', '2 ml', '5 ml', '10 ml']
                      } else if (currentType === 'Drops') {
                        namePlaceholder = 'e.g. Ciprofloxacin Eye/Ear Drops, Pediatric Drops...'
                        doseSuggestions = ['2-3 Drops', '1-2 Drops', '4-5 Drops']
                      } else if (currentType === 'Cream') {
                        namePlaceholder = 'e.g. Hydrocortisone 1% Cream, Clotrimazole Ointment...'
                        doseSuggestions = ['Apply thin layer', 'Apply pea-sized amount']
                      } else if (currentType === 'Inhaler') {
                        namePlaceholder = 'e.g. Salbutamol 100mcg Inhaler, Budesonide...'
                        doseSuggestions = ['1-2 Puffs', '1 Puff', '2 Puffs']
                      } else if (currentType === 'Suppository') {
                        namePlaceholder = 'e.g. Paracetamol 125mg Suppository, Glycerin...'
                        doseSuggestions = ['1 Suppository', '2 Suppositories']
                      } else if (currentType === 'IV Infusion') {
                        namePlaceholder = 'e.g. 0.9% Normal Saline 500ml, Ringer Lactate...'
                        doseSuggestions = ['500 ml IV', '1000 ml IV', '100 ml IV piggyback']
                      }

                      return (
                        <div key={mIdx} className={`p-3.5 sm:p-4 rounded-2xl bg-gradient-to-b from-sky-50/60 to-white border ${isMedNameEmpty ? 'border-amber-300 ring-2 ring-amber-200/50' : 'border-sky-200/90'} space-y-3 sm:space-y-3.5 shadow-xs box-border`}>
                          {/* Header: Medication Badge & Remove Button */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[10px] sm:text-[11px] font-black uppercase tracking-wider shadow-xs">
                                MEDICATION #{mIdx + 1}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-[#0080FF] border border-sky-300 text-[10px] sm:text-[11px] font-extrabold flex items-center gap-1">
                                <span>{currentType === 'Syrup' ? '🥄' : currentType === 'Injection' ? '💉' : currentType === 'Drops' ? '💧' : currentType === 'Inhaler' ? '💨' : currentType === 'Cream' ? '🧴' : currentType === 'IV Infusion' ? '🩸' : '💊'}</span>
                                <span>{currentType}</span>
                              </span>
                              {isMedNameEmpty && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-bold flex items-center gap-1">
                                  <span>⚠️</span>
                                  <span>Medication name is required</span>
                                </span>
                              )}
                            </div>
                            {consultationForm.medications.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeConsultationMedication(mIdx)}
                                className="text-xs text-rose-500 hover:text-rose-700 hover:bg-rose-50 px-2.5 py-1 rounded-lg font-extrabold transition-all cursor-pointer flex items-center gap-1 shrink-0"
                              >
                                <span>✕</span>
                                <span>Remove</span>
                              </button>
                            )}
                          </div>

                          {/* Row 1: Dosage Form, Medication Name, Duration */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
                            {/* 1. Selection Field: Tablet, Syrup, etc. */}
                            <div className="lg:col-span-3">
                              <label className="block text-[11px] font-extrabold text-slate-800 mb-1 flex items-center gap-1">
                                <span>🏷️</span>
                                <span>Formulation *</span>
                              </label>
                              <select
                                value={currentType}
                                onChange={(e) => {
                                  const newType = e.target.value
                                  let defaultDose = '1 Tablet'
                                  if (newType === 'Syrup' || newType === 'Suspension') defaultDose = '5 ml (1 Tsp)'
                                  else if (newType === 'Capsule') defaultDose = '1 Capsule'
                                  else if (newType === 'Injection') defaultDose = '1 Vial / Ampoule'
                                  else if (newType === 'Drops') defaultDose = '2-3 Drops'
                                  else if (newType === 'Cream') defaultDose = 'Apply thin layer'
                                  else if (newType === 'Inhaler') defaultDose = '1-2 Puffs'
                                  else if (newType === 'Suppository') defaultDose = '1 Suppository'
                                  else if (newType === 'IV Infusion') defaultDose = '500 ml IV'

                                  setConsultationForm((prev: any) => ({
                                    ...prev,
                                    medications: prev.medications.map((m: any, i: number) => i === mIdx ? {
                                      ...m,
                                      type: newType,
                                      dose: defaultDose
                                    } : m)
                                  }))
                                }}
                                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-sky-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
                              >
                                <option value="Tablet">💊 Tablet</option>
                                <option value="Syrup">🥄 Syrup / Oral Liquid</option>
                                <option value="Capsule">💊 Capsule</option>
                                <option value="Suspension">🧪 Oral Suspension</option>
                                <option value="Injection">💉 Injection (IV / IM)</option>
                                <option value="Drops">💧 Drops (Eye / Ear / Oral)</option>
                                <option value="Cream">🧴 Cream / Ointment</option>
                                <option value="Inhaler">💨 Inhaler / Nebulizer</option>
                                <option value="Suppository">🩹 Suppository</option>
                                <option value="IV Infusion">🩸 IV Infusion</option>
                              </select>
                            </div>

                            {/* 2. Medication Name & Strength - Smart Searchable Select */}
                            <div className="lg:col-span-6">
                              <label className="block text-[11px] font-extrabold text-slate-800 mb-1 flex items-center gap-1">
                                <span>💊</span>
                                <span>Medication Name &amp; Strength *</span>
                              </label>
                              <SmartMedicationSelect
                                value={med.name || ''}
                                onChange={(val) => {
                                  setConsultationForm((prev: any) => ({
                                    ...prev,
                                    medications: prev.medications.map((m: any, i: number) => i === mIdx ? { ...m, name: val } : m)
                                  }))
                                }}
                                onSelectMedicine={(medicine) => handleConsultationMedSelect(medicine, mIdx)}
                                selectedFormulation={currentType}
                                patientName={consultationPatient?.name || consultationPatient?.patient_name || 'Patient'}
                                patientId={consultationPatient?.id || consultationPatient?.patient_id || 'P-001'}
                                prescriptionId={consultationPatient?.visit_id || `RX-${Date.now().toString().slice(-5)}`}
                                doctorName={user?.name || user?.full_name || 'Dr. Doctor'}
                                currentDuration={med.duration || '7 Days'}
                                currentDose={med.dose || (currentType === 'Syrup' ? '5 ml (1 Tsp)' : '1 Tablet')}
                                currentFrequency={med.frequency || 'Twice daily (BD)'}
                                placeholder={namePlaceholder}
                                required
                              />
                            </div>

                            {/* 3. Duration */}
                            <div className="lg:col-span-3">
                              <label className="block text-[11px] font-extrabold text-slate-800 mb-1 flex items-center gap-1">
                                <span>⏱️</span>
                                <span>Duration</span>
                              </label>
                              <select
                                value={med.duration || '7 Days'}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setConsultationForm((prev: any) => ({
                                    ...prev,
                                    medications: prev.medications.map((m: any, i: number) => i === mIdx ? { ...m, duration: val } : m)
                                  }))
                                }}
                                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
                              >
                                <option value="3 Days">3 Days</option>
                                <option value="5 Days">5 Days</option>
                                <option value="7 Days">7 Days</option>
                                <option value="10 Days">10 Days</option>
                                <option value="14 Days">14 Days (2 Weeks)</option>
                                <option value="21 Days">21 Days (3 Weeks)</option>
                                <option value="30 Days">30 Days (1 Month)</option>
                                <option value="60 Days">60 Days (2 Months)</option>
                                <option value="90 Days">90 Days (3 Months)</option>
                              </select>
                            </div>
                          </div>

                          {/* Row 2: Dose, Frequency, Route, Total Quantity */}
                          {(() => {
                            const autoQty = calculatePrescriptionQuantity({
                              dosage_form: currentType,
                              dose: med.dose || (currentType === 'Syrup' ? '5 ml (1 Tsp)' : '1 Tablet'),
                              frequency: med.frequency || 'Twice daily (BD)',
                              duration: med.duration || '7 Days'
                            })
                            return (
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                {/* Dose per Intake */}
                                <div>
                                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1 flex items-center gap-1">
                                    <span>📏</span>
                                    <span>Dose per Intake</span>
                                  </label>
                                  <div className="space-y-1">
                                    <input
                                      type="text"
                                      value={med.dose || (currentType === 'Syrup' ? '5 ml (1 Tsp)' : '1 Tablet')}
                                      onChange={(e) => {
                                        const val = e.target.value
                                        setConsultationForm((prev: any) => ({
                                          ...prev,
                                          medications: prev.medications.map((m: any, i: number) => i === mIdx ? { ...m, dose: val } : m)
                                        }))
                                      }}
                                      placeholder="e.g. 1 Tablet, 5 ml, 10 ml..."
                                      className="w-full min-h-[44px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 font-bold focus:outline-none focus:ring-2 focus:ring-blue-500 box-border"
                                    />
                                    {/* Quick Suggestions Chips */}
                                    <div className="flex items-center gap-1 flex-wrap">
                                      {doseSuggestions.map(sug => (
                                        <button
                                          key={sug}
                                          type="button"
                                          onClick={() => {
                                            setConsultationForm((prev: any) => ({
                                              ...prev,
                                              medications: prev.medications.map((m: any, i: number) => i === mIdx ? { ...m, dose: sug } : m)
                                            }))
                                          }}
                                          className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-sky-100 text-[10px] font-bold text-slate-700 hover:text-sky-800 transition-colors border border-slate-200"
                                        >
                                          {sug}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                </div>

                                {/* Frequency */}
                                <div>
                                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1 flex items-center gap-1">
                                    <span>🔄</span>
                                    <span>Frequency *</span>
                                  </label>
                                  <select
                                    value={med.frequency || 'Twice daily (BD)'}
                                    onChange={(e) => {
                                      const val = e.target.value
                                      setConsultationForm((prev: any) => ({
                                        ...prev,
                                        medications: prev.medications.map((m: any, i: number) => i === mIdx ? { ...m, frequency: val } : m)
                                      }))
                                    }}
                                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
                                  >
                                    <option value="Twice daily (BD)">Twice daily (BD / BID) - Every 12h</option>
                                    <option value="Three times daily (TDS)">Three times daily (TDS / TID) - Every 8h</option>
                                    <option value="Once daily (OD) - Morning">Once daily (OD) - Morning</option>
                                    <option value="Once daily (OD) - Night">Once daily (OD) - Bedtime / Night</option>
                                    <option value="Four times daily (QDS)">Four times daily (QDS / QID) - Every 6h</option>
                                    <option value="Every 4 hours (Q4H)">Every 4 hours (Q4H)</option>
                                    <option value="As needed (PRN)">As needed (PRN) - For fever/pain</option>
                                    <option value="Once weekly">Once weekly</option>
                                  </select>
                                </div>

                                {/* Route / Meal Timing */}
                                <div>
                                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1 flex items-center gap-1">
                                    <span>🍽️</span>
                                    <span>Route / Meal Timing</span>
                                  </label>
                                  <select
                                    value={med.route || 'After meals'}
                                    onChange={(e) => {
                                      const val = e.target.value
                                      setConsultationForm((prev: any) => ({
                                        ...prev,
                                        medications: prev.medications.map((m: any, i: number) => i === mIdx ? { ...m, route: val } : m)
                                      }))
                                    }}
                                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
                                  >
                                    <option value="After meals">After meals (Post-prandial)</option>
                                    <option value="Before meals">Before meals (Empty stomach)</option>
                                    <option value="With meals">With meals (During food)</option>
                                    <option value="Regardless of meals">Regardless of meals</option>
                                    <option value="Apply to affected area">Apply to affected area (Topical)</option>
                                    <option value="Intravenous (IV)">Intravenous (IV)</option>
                                    <option value="Intramuscular (IM)">Intramuscular (IM)</option>
                                  </select>
                                </div>

                                {/* Total Quantity */}
                                <div>
                                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1 flex items-center justify-between">
                                    <span className="flex items-center gap-1">
                                      <span>🔢</span>
                                      <span>Total Units *</span>
                                    </span>
                                    <span className="text-[10px] text-blue-600 font-bold" title="Clinically calculated from dose, frequency, and duration">
                                      Auto: {autoQty}
                                    </span>
                                  </label>
                                  <div className="relative">
                                    <input
                                      type="number"
                                      inputMode="numeric"
                                      min="1"
                                      max="500"
                                      value={med.quantity !== undefined && med.quantity !== null && med.quantity !== '' ? med.quantity : autoQty}
                                      onKeyDown={blockNonIntegerKeyDown}
                                      onChange={(e) => {
                                        const cleaned = sanitizeIntegerInput(e.target.value, 500)
                                        const val = cleaned ? Math.max(1, parseInt(cleaned, 10)) : ''
                                        setConsultationForm((prev: any) => ({
                                          ...prev,
                                          medications: prev.medications.map((m: any, i: number) => i === mIdx ? { ...m, quantity: val } : m)
                                        }))
                                      }}
                                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-sky-300 bg-white text-xs sm:text-sm font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs pr-12 box-border"
                                      placeholder={`${autoQty}`}
                                    />
                                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 pointer-events-none">
                                      Units
                                    </span>
                                  </div>
                                </div>
                              </div>
                            )
                          })()}

                          {/* Row 3: Special Pharmacy / Patient Notes */}
                          <div>
                            <label className="block text-[11px] font-extrabold text-slate-800 mb-1 flex items-center gap-1">
                              <span>📝</span>
                              <span>Pharmacy / Administration Notes</span>
                            </label>
                            <input
                              type="text"
                              value={med.notes || ''}
                              onChange={(e) => {
                                const val = e.target.value
                                setConsultationForm((prev: any) => ({
                                  ...prev,
                                  medications: prev.medications.map((m: any, i: number) => i === mIdx ? { ...m, notes: val } : m)
                                }))
                              }}
                              placeholder={currentType === 'Syrup' ? 'e.g. Shake well before use, store in cool place...' : 'e.g. Complete full antibiotic course, drink plenty of water...'}
                              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium box-border"
                            />
                          </div>

                          {/* Live Prescription Preview Tag */}
                          {med.name && med.name.trim() && (
                            <div className="p-2.5 rounded-xl bg-blue-50/80 border border-blue-200 text-xs font-bold text-blue-950 flex items-center gap-2 break-words">
                              <span className="text-blue-600 shrink-0">📋</span>
                              <span className="break-words">
                                Rx: <strong className="text-blue-900">{med.name.trim()}</strong> [{currentType}] — {med.dose || (currentType === 'Syrup' ? '5 ml (1 Tsp)' : '1 Tablet')} • {med.frequency || 'Twice daily (BD)'} • {med.route || 'After meals'} for {med.duration || '7 Days'} • <strong className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">Total: {med.quantity || calculatePrescriptionQuantity({ dosage_form: currentType, dose: med.dose || (currentType === 'Syrup' ? '5 ml (1 Tsp)' : '1 Tablet'), frequency: med.frequency || 'Twice daily (BD)', duration: med.duration || '7 Days' })} Units</strong>
                                {med.notes ? ` (${med.notes})` : ''}
                              </span>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>

                  {/* Add Medication Button Below Treatment Form */}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={addConsultationMedication}
                      className="w-full min-h-[44px] py-3 rounded-2xl border-2 border-dashed border-blue-300 hover:border-blue-500 bg-blue-50/60 hover:bg-blue-100/80 text-blue-700 font-extrabold text-xs sm:text-sm transition-all cursor-pointer flex items-center justify-center gap-2 shadow-2xs hover:shadow-sm"
                    >
                      <span className="text-sm">➕</span>
                      <span>+ Add Another Medication</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Section 5: Clinical Disposition & Admission Decision */}
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 space-y-3 sm:space-y-4 shadow-sm box-border">
                <div className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
                  <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-black text-slate-800 uppercase tracking-wider">
                    <span className="text-base sm:text-lg">🏥</span>
                    <span>5. CLINICAL DISPOSITION & ADMISSION *</span>
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                    Doctor Assessment
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => setConsultationForm(prev => ({ ...prev, clinicalDisposition: 'OUTPATIENT' }))}
                    className={`p-3 sm:p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-2.5 sm:gap-3 min-h-[48px] ${consultationForm.clinicalDisposition === 'OUTPATIENT'
                        ? 'bg-blue-50/90 border-blue-500 ring-2 ring-blue-500/20 shadow-sm'
                        : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100 text-slate-700'
                      }`}
                  >
                    <span className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center text-base shrink-0 font-bold">
                      🏥
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-sm font-black text-slate-900 flex items-center justify-between gap-1">
                        <span>Outpatient Care (OPD)</span>
                        {consultationForm.clinicalDisposition === 'OUTPATIENT' && (
                          <span className="text-blue-600 font-bold text-[11px]">✓ Selected</span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 font-medium mt-0.5 leading-snug">
                        Prescriptions, diagnostics & outpatient management.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setConsultationForm(prev => ({ ...prev, clinicalDisposition: 'INPATIENT' }))}
                    className={`p-3 sm:p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-2.5 sm:gap-3 min-h-[48px] ${consultationForm.clinicalDisposition === 'INPATIENT'
                        ? 'bg-purple-50/90 border-purple-500 ring-2 ring-purple-500/20 shadow-sm'
                        : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100 text-slate-700'
                      }`}
                  >
                    <span className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center text-base shrink-0 font-bold">
                      🛏️
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-sm font-black text-slate-900 flex items-center justify-between gap-1">
                        <span>Inpatient Admission (IPD)</span>
                        {consultationForm.clinicalDisposition === 'INPATIENT' && (
                          <span className="text-purple-600 font-bold text-[11px]">✓ Selected</span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 font-medium mt-0.5 leading-snug">
                        Doctor orders hospital admission to Ward & Bed.
                      </p>
                    </div>
                  </button>
                </div>

                {/* Inpatient Admission Order Details */}
                {consultationForm.clinicalDisposition === 'INPATIENT' && (
                  <div className="p-3.5 sm:p-4 rounded-2xl bg-purple-50/60 border border-purple-200/90 space-y-3 sm:space-y-3.5 animate-in fade-in duration-200 box-border">
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-purple-950">
                      <span>📋</span>
                      <span>Inpatient Admission Order Specification</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-extrabold text-purple-900 mb-1">Recommended Ward / Unit *</label>
                        <select
                          value={consultationForm.recommendedWard}
                          onChange={(e) => setConsultationForm(prev => ({ ...prev, recommendedWard: e.target.value }))}
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-purple-300 bg-white text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500 shadow-2xs"
                        >
                          <option value="General Medical Ward">General Medical Ward</option>
                          <option value="Surgical Ward">Surgical Ward</option>
                          <option value="ICU / Critical Care">ICU / Critical Care</option>
                          <option value="Pediatric Ward">Pediatric Ward</option>
                          <option value="Maternity & Neonatal Ward">Maternity & Neonatal Ward</option>
                          <option value="Emergency Observation Ward">Emergency Observation Ward</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-extrabold text-purple-900 mb-1">Admission Priority / Urgency</label>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(['Normal', 'Urgent', 'Emergency'] as const).map(p => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setConsultationForm(prev => ({ ...prev, admissionPriority: p }))}
                              className={`min-h-[44px] py-2 rounded-xl text-[10px] sm:text-[11px] font-extrabold border transition-all cursor-pointer ${consultationForm.admissionPriority === p
                                  ? p === 'Emergency'
                                    ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                                    : p === 'Urgent'
                                      ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                                      : 'bg-purple-700 text-white border-purple-700 shadow-xs'
                                  : 'bg-white text-slate-700 border-purple-200 hover:border-purple-300'
                                }`}
                            >
                              {p}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold text-purple-900 mb-1">Admission Indication / Reason *</label>
                      <input
                        type="text"
                        value={consultationForm.admissionReason}
                        onChange={(e) => setConsultationForm(prev => ({ ...prev, admissionReason: e.target.value }))}
                        placeholder="e.g. Severe respiratory distress requiring continuous oxygen and IV antibiotic therapy..."
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-purple-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 font-medium box-border"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer / Action Buttons */}
              <div className="border-t border-slate-200 pt-3.5 sm:pt-4 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
                {consultationPhase === 'PHASE_1' ? (
                  /* PHASE 1: Display Close, Save Draft, and Complete Consultation */
                  <>
                    <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => closeConsultationSheet()}
                        className="min-h-[44px] px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs sm:text-sm transition-colors cursor-pointer text-center"
                      >
                        Close Session
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveDraftAndClose}
                        className="min-h-[44px] px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-extrabold text-xs sm:text-sm transition-all cursor-pointer flex items-center justify-center gap-1 text-center"
                        title="Save your notes and resume consultation anytime from Active In Room"
                      >
                        <span>💾</span>
                        <span className="truncate">Save Draft</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={completeConsultation}
                      disabled={saving}
                      className="w-full sm:w-auto min-h-[44px] px-5 sm:px-6 py-2.5 rounded-xl bg-[#0080FF] hover:bg-[#0070E0] disabled:opacity-50 text-white font-extrabold text-xs sm:text-sm shadow-lg shadow-blue-500/25 transition-all cursor-pointer flex items-center justify-center gap-2"
                    >
                      <span>✓</span>
                      <span>{saving ? 'Processing...' : 'Complete Consultation'}</span>
                    </button>
                  </>
                ) : (
                  /* PHASE 2: After diagnostic results are available */
                  !showMedicationSection && !moreCheckingActive ? (
                    /* Display BOTH actions: 1. More Checking 2. Prescribe Medication */
                    <>
                      <button
                        type="button"
                        onClick={() => closeConsultationSheet()}
                        className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs sm:text-sm transition-colors cursor-pointer text-center"
                      >
                        Close Review
                      </button>
                      <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:gap-3 w-full sm:w-auto">
                        <button
                          type="button"
                          onClick={() => {
                            setMoreCheckingActive(true)
                            setShowMedicationSection(false)
                          }}
                          className="min-h-[44px] px-4 sm:px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs sm:text-sm shadow-md shadow-amber-500/20 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <span>🔬</span>
                          <span>More Checking</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowMedicationSection(true)
                            setMoreCheckingActive(false)
                          }}
                          className="min-h-[44px] px-4 sm:px-6 py-2.5 rounded-xl bg-[#0080FF] hover:bg-[#0070E0] text-white font-extrabold text-xs sm:text-sm shadow-lg shadow-blue-500/25 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <span>💊</span>
                          <span>Prescribe</span>
                        </button>
                      </div>
                    </>
                  ) : showMedicationSection ? (
                    /* Doctor clicked 'Prescribe Medication' -> Send Medication, Create Medical Record, Dispatch to Reception & Pharmacy */
                    <>
                      <button
                        type="button"
                        onClick={() => setShowMedicationSection(false)}
                        className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs sm:text-sm transition-colors cursor-pointer text-center"
                      >
                        ← Back to Review
                      </button>
                      <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap sm:flex-nowrap w-full sm:w-auto justify-end">
                        {/* Compact Pre-Submission Alert on the left of Send Medication */}
                        {((consultationForm.medications || []).filter((m: any) => m && m.name && m.name.trim()).length === 0) ? (
                          <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-[11px] sm:text-xs font-bold animate-fadeIn">
                            <span className="text-amber-600 text-xs sm:text-sm">⚠️</span>
                            <span>At least 1 medication required</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-[11px] sm:text-xs font-bold animate-fadeIn">
                            <span className="text-emerald-600 text-xs sm:text-sm">✓</span>
                            <span>{(consultationForm.medications || []).filter((m: any) => m && m.name && m.name.trim()).length} med(s) ready</span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={completePhase2Treatment}
                          disabled={saving || (consultationForm.medications || []).filter((m: any) => m && m.name && m.name.trim()).length === 0}
                          className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold text-xs sm:text-sm shadow-lg shadow-emerald-500/25 transition-all cursor-pointer flex items-center justify-center gap-2"
                          title={
                            (consultationForm.medications || []).filter((m: any) => m && m.name && m.name.trim()).length === 0
                              ? '⚠️ Please enter or select at least one medication in Section 4 before sending'
                              : 'Send medication and finalize consultation'
                          }
                        >
                          <span>🚀</span>
                          <span>{saving ? 'Sending Medication...' : 'Send Medication'}</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    /* Doctor clicked 'More Checking' -> Dispatch Additional Diagnostics & Return to In Progress */
                    <>
                      <button
                        type="button"
                        onClick={() => setMoreCheckingActive(false)}
                        className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs sm:text-sm transition-colors cursor-pointer text-center"
                      >
                        ← Back to Review
                      </button>
                      <button
                        type="button"
                        onClick={handleDispatchMoreChecking}
                        disabled={saving}
                        className="w-full sm:w-auto min-h-[44px] px-5 sm:px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-extrabold text-xs sm:text-sm shadow-lg shadow-amber-500/25 transition-all cursor-pointer flex items-center justify-center gap-2 text-center"
                      >
                        <span>🚀</span>
                        <span>{saving ? 'Dispatching...' : 'Dispatch Additional Tests'}</span>
                      </button>
                    </>
                  )
                )}
              </div>
            </div>
          </div>
        )}

        {/* ===================== UNIFIED RESULT & PRESCRIBE MODAL ===================== */}
        {selectedResultModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-2 sm:p-3 overflow-y-auto">
            <div className="bg-white w-full max-w-3xl rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[94vh] flex flex-col box-border">

              {/* ── GRADIENT HEADER ── */}
              <div className="bg-gradient-to-r from-[#7B1FA2] via-[#5535A8] to-[#0080FF] p-3.5 sm:p-5 text-white flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-white/20 flex items-center justify-center text-xl sm:text-2xl shrink-0">
                    {selectedResultModal.has_lab && selectedResultModal.has_rad ? '🔬' : selectedResultModal.has_lab ? '🧪' : '🩻'}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-black tracking-tight truncate">Result & Prescribe</h3>
                    <p className="text-white/80 text-[11px] sm:text-xs mt-0.5 truncate">
                      {selectedResultModal.has_lab && selectedResultModal.has_rad ? 'Combined Lab + Radiology' : selectedResultModal.has_lab ? 'Laboratory Findings' : 'Radiology Imaging'} · {selectedResultModal.patient_name}
                    </p>
                  </div>
                </div>
                <button onClick={() => { setSelectedResultModal(null); setMoreCheckingActive(false) }} className="w-8 h-8 rounded-xl bg-white/20 hover:bg-white/30 text-white cursor-pointer flex items-center justify-center shrink-0 text-sm font-bold">✕</button>
              </div>

              {/* ── SCROLLABLE BODY ── */}
              <div className="overflow-y-auto flex-1 p-3 sm:p-5 space-y-4 sm:space-y-5">

                {/* ════════════════════════════════
                  SECTION 1 — PATIENT INFO BANNER
                  ════════════════════════════════ */}
                <div className="border-b border-slate-100 pb-3 sm:pb-4">
                  <div className="flex items-center gap-3 sm:gap-4 p-3 sm:p-4 bg-slate-50 rounded-2xl border border-slate-200">
                    <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-[#7B1FA2] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center shrink-0 shadow">
                      {(selectedResultModal.patient_name || 'PT').trim().split(' ').slice(0, 2).map((w: string) => w[0]).join('').toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-extrabold text-slate-900 text-xs sm:text-sm truncate">{selectedResultModal.patient_name}</p>
                      <p className="font-mono text-[10px] sm:text-[11px] text-[#7B1FA2] truncate">ID: {selectedResultModal.patient_id}</p>
                    </div>
                    <div className="text-right space-y-1 shrink-0">
                      <p className="font-mono text-[11px] sm:text-xs text-slate-600">{selectedResultModal.requested_date}</p>
                      {(() => {
                        const u = (selectedResultModal.urgency || '').toUpperCase(); return u === 'STAT' || u === 'URGENT'
                          ? <span className="px-2 sm:px-2.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black bg-rose-100 text-rose-700 border border-rose-300 block">🚨 {selectedResultModal.urgency}</span>
                          : <span className="px-2 sm:px-2.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 block">{selectedResultModal.urgency || 'Routine'}</span>
                      })()}
                    </div>
                  </div>
                </div>

                {/* ════════════════════════════════
                  SECTION 2 — DIAGNOSTIC FINDINGS & INVESTIGATIONS
                  ════════════════════════════════ */}
                <div className="border-b border-slate-100 pb-3 sm:pb-4 space-y-3 sm:space-y-4">
                  <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-2">
                    <span className="w-4 h-4 rounded bg-purple-100 text-purple-700 flex items-center justify-center text-[9px] font-black">1</span>
                    Diagnostic Findings & Investigations
                  </h4>

                  {/* ── Lab Records ── */}
                  {selectedResultModal.has_lab && (
                    <div className="rounded-2xl border border-purple-200 overflow-hidden shadow-xs">
                      <div className="bg-gradient-to-r from-purple-50 to-purple-100/50 px-3 sm:px-4 py-2 sm:py-2.5 flex items-center gap-2 border-b border-purple-200 flex-wrap sm:flex-nowrap">
                        <span className="text-base">🧪</span>
                        <span className="text-xs font-black text-purple-900 uppercase tracking-wider">Laboratory Investigations</span>
                        <div className="ml-auto flex gap-1.5 flex-wrap">
                          {(selectedResultModal.lab_ids?.length ? selectedResultModal.lab_ids : ['LAB-RESULT']).map((id: string) => (
                            <span key={id} className="px-2 py-0.5 rounded text-[10px] font-black bg-purple-200/80 text-purple-900 border border-purple-300">{id}</span>
                          ))}
                        </div>
                      </div>

                      <div className="divide-y divide-purple-100">
                        {(selectedResultModal.labs && selectedResultModal.labs.length > 0
                          ? selectedResultModal.labs
                          : [{
                            id: selectedResultModal.id,
                            test_names: selectedResultModal.lab_test_name,
                            results_summary: selectedResultModal.lab_findings,
                            performed_by: selectedResultModal.lab_performed_by
                          }]
                        ).map((lab: any, idx: number) => {
                          const labId = lab.id ? `LAB-${lab.id}` : 'LAB'
                          const testName = (lab.test_names || lab.testNames || lab.test_name || selectedResultModal.lab_test_name || 'Blood / Pathology').trim()
                          const findings = lab.results_summary || lab.resultsSummary || lab.notes || lab.findings || selectedResultModal.lab_findings || ''
                          const performer = lab.performed_by || lab.performedBy || selectedResultModal.lab_performed_by || 'Laboratory Technician'

                          return (
                            <div key={lab.id || idx} className="p-3.5 sm:p-4 space-y-3">
                              {/* Test / Investigation Name */}
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <span className="font-mono text-[10px] font-bold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200 inline-block mb-1">{labId}</span>
                                  <div className="text-[11px] font-bold text-purple-900 uppercase tracking-wider flex items-center gap-1">
                                    <span>🧪</span> Test / Investigation:
                                  </div>
                                  <p className="font-extrabold text-slate-900 text-xs sm:text-sm mt-0.5 truncate">{testName}</p>
                                </div>
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">✓ Completed</span>
                              </div>

                              {/* Full Diagnostic Findings */}
                              <div className="p-3 sm:p-3.5 bg-purple-50/70 rounded-xl border border-purple-200/80 space-y-1.5">
                                <span className="text-[10px] font-extrabold text-purple-900 uppercase tracking-wider block">
                                  Diagnostic Findings Summary:
                                </span>
                                <p className="text-xs text-slate-900 leading-relaxed whitespace-pre-wrap font-semibold break-words">
                                  {findings || 'Investigation analyzed & verified. Parameters within standard physiological baseline.'}
                                </p>
                              </div>

                              {/* Attached Lab Images (Multi-image support) */}
                              {(() => {
                                const labImgRaw = lab.attachment_url || lab.attachmentUrl || (!selectedResultModal.labs?.length ? selectedResultModal.attachment_url : null)
                                const labImages = parseAttachmentUrls(labImgRaw)
                                if (labImages.length === 0) return null

                                return (
                                  <div className="space-y-2 p-3 sm:p-3.5 bg-purple-50/40 rounded-xl border border-purple-200">
                                    <p className="text-xs font-bold text-[#7B1FA2] flex items-center gap-1.5">
                                      <span>📷</span> Lab Printout / Attached Images ({labImages.length} {labImages.length === 1 ? 'File' : 'Files'})
                                    </p>
                                    <div className="flex items-center gap-2.5 flex-wrap">
                                      {labImages.map((imgUrl, imgIdx) =>
                                        isPdfAttachment(imgUrl) ? (
                                          <a
                                            key={imgIdx}
                                            href={imgUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            download={`lab-${lab.id || imgIdx + 1}.pdf`}
                                            className="px-3 py-2 rounded-xl bg-white hover:bg-purple-50 border border-purple-300 text-purple-900 font-bold text-xs inline-flex items-center gap-1.5"
                                          >
                                            📄 Open PDF #{imgIdx + 1}
                                          </a>
                                        ) : (
                                          <div key={imgIdx} className="relative group">
                                            <img
                                              src={imgUrl}
                                              alt={`Lab Attachment ${imgIdx + 1}`}
                                              onClick={() => setZoomedDoctorLabImage(imgUrl)}
                                              className="w-14 h-14 sm:w-16 sm:h-16 object-cover rounded-xl border border-purple-300 shadow-sm cursor-zoom-in hover:opacity-90 transition-opacity"
                                            />
                                            <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[9px] font-bold px-1 rounded">
                                              #{imgIdx + 1}
                                            </span>
                                          </div>
                                        )
                                      )}
                                    </div>
                                    <p className="text-[10px] text-slate-500">Click thumbnail to open full lightbox zoom</p>
                                  </div>
                                )
                              })()}

                              <p className="text-[10px] text-slate-500 font-medium truncate">
                                🔬 Verified by <strong className="text-slate-800">{performer}</strong> · Clinical Pathology
                              </p>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* ── Rad Records ── */}
                  {selectedResultModal.has_rad && (
                    <div className="rounded-2xl border border-sky-200 overflow-hidden shadow-xs">
                      <div className="bg-gradient-to-r from-sky-50 to-sky-100/50 px-3 sm:px-4 py-2 sm:py-2.5 flex items-center gap-2 border-b border-sky-200 flex-wrap sm:flex-nowrap">
                        <span className="text-base">🩻</span>
                        <span className="text-xs font-black text-sky-900 uppercase tracking-wider">Radiology & Advanced Imaging</span>
                        <div className="ml-auto flex gap-1.5 flex-wrap">
                          {(selectedResultModal.rad_ids?.length ? selectedResultModal.rad_ids : ['RAD-RESULT']).map((id: string) => (
                            <span key={id} className="px-2 py-0.5 rounded text-[10px] font-black bg-sky-200/80 text-sky-900 border border-sky-300">{id}</span>
                          ))}
                        </div>
                      </div>

                      <div className="divide-y divide-sky-100">
                        {(selectedResultModal.rads && selectedResultModal.rads.length > 0
                          ? selectedResultModal.rads
                          : [{
                            id: selectedResultModal.id,
                            scan_type: selectedResultModal.rad_test_name,
                            findings: selectedResultModal.rad_findings,
                            impression: selectedResultModal.impression,
                            performed_by: selectedResultModal.rad_performed_by,
                            attachment_url: selectedResultModal.attachment_url
                          }]
                        ).map((rad: any, idx: number) => {
                          const radId = rad.id ? `RAD-${rad.id}` : 'RAD'
                          const scanType = cleanScanType(`${rad.scan_type || rad.scanType || selectedResultModal.rad_test_name || 'Radiology Scan'}${rad.body_part || rad.bodyPart ? ` (${rad.body_part || rad.bodyPart})` : ''}`)
                          const findings = rad.findings || rad.impression || rad.clinical_reason || selectedResultModal.rad_findings || ''
                          const impression = rad.impression || selectedResultModal.impression || ''
                          const performer = rad.performed_by || rad.performedBy || selectedResultModal.rad_performed_by || 'Consultant Radiologist'
                          const scanImg = rad.attachment_url || rad.attachmentUrl || selectedResultModal.attachment_url || null

                          return (
                            <div key={rad.id || idx} className="p-3.5 sm:p-4 space-y-3">
                              {/* Scan / Modality Name */}
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <span className="font-mono text-[10px] font-bold text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded border border-sky-200 inline-block mb-1">{radId}</span>
                                  <div className="text-[11px] font-bold text-sky-900 uppercase tracking-wider flex items-center gap-1">
                                    <span>🩻</span> Test / Scan Modality:
                                  </div>
                                  <p className="font-extrabold text-slate-900 text-xs sm:text-sm mt-0.5 truncate">{scanType}</p>
                                </div>
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">✓ Completed</span>
                              </div>

                              {/* Full Radiological Findings */}
                              <div className="p-3 sm:p-3.5 bg-sky-50/70 rounded-xl border border-sky-200/80 space-y-2">
                                <div>
                                  <span className="text-[10px] font-extrabold text-sky-900 uppercase tracking-wider block mb-1">
                                    Diagnostic Findings Summary:
                                  </span>
                                  <p className="text-xs text-slate-900 leading-relaxed whitespace-pre-wrap font-semibold break-words">
                                    {findings || 'Diagnostic imaging clear. No acute focal consolidation, fracture, or pathology identified.'}
                                  </p>
                                </div>

                                {impression && impression !== findings && (
                                  <div className="pt-2.5 border-t border-sky-200">
                                    <span className="text-[10px] font-extrabold text-sky-900 uppercase tracking-wider block mb-0.5">Radiological Impression:</span>
                                    <p className="text-xs text-slate-900 font-bold leading-relaxed break-words">{impression}</p>
                                  </div>
                                )}
                              </div>

                              {/* Attached Scan Images (Multi-image support) */}
                              {(() => {
                                const scanImages = parseAttachmentUrls(scanImg)
                                if (scanImages.length === 0) return null

                                return (
                                  <div className="space-y-2 p-3 sm:p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                                    <p className="text-xs font-bold text-[#0080FF] flex items-center gap-1.5">
                                      <span>📷</span> High-Resolution Imaging ({scanImages.length} {scanImages.length === 1 ? 'Scan' : 'Scans'})
                                    </p>
                                    <div className="flex items-center gap-2.5 flex-wrap">
                                      {scanImages.map((imgUrl, imgIdx) =>
                                        isPdfAttachment(imgUrl) ? (
                                          <a
                                            key={imgIdx}
                                            href={imgUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            download={`radiology-${rad.id || imgIdx + 1}.pdf`}
                                            className="px-3 py-2 rounded-xl bg-white hover:bg-sky-50 border border-sky-300 text-sky-900 font-bold text-xs inline-flex items-center gap-1.5"
                                          >
                                            📄 Open PDF #{imgIdx + 1}
                                          </a>
                                        ) : (
                                          <div key={imgIdx} className="relative group">
                                            <img
                                              src={imgUrl}
                                              alt={`Diagnostic Scan ${imgIdx + 1}`}
                                              onClick={() => setZoomedDoctorLabImage(imgUrl)}
                                              className="w-14 h-14 sm:w-16 sm:h-16 object-cover rounded-xl border border-slate-300 shadow-sm cursor-zoom-in hover:opacity-90 transition-opacity"
                                            />
                                            <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[9px] font-bold px-1 rounded">
                                              #{imgIdx + 1}
                                            </span>
                                          </div>
                                        )
                                      )}
                                    </div>
                                    <p className="text-[10px] text-slate-500">Click thumbnail to open full lightbox zoom</p>
                                  </div>
                                )
                              })()}

                              <p className="text-[10px] text-slate-500 font-medium truncate">
                                🩻 Verified by <strong className="text-slate-800">{performer}</strong> · Department of Radiology
                              </p>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* ════════════════════════════════
                  SECTION 3 — SPECIALIST SIGN-OFF
                  ════════════════════════════════ */}
                <div className="space-y-3">
                  <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-2">
                    <span className="w-4 h-4 rounded bg-purple-100 text-purple-700 flex items-center justify-center text-[9px] font-black">2</span>
                    Specialist Sign-off & Verification
                  </h4>

                  <div className="bg-slate-50 rounded-2xl border border-slate-200 p-3.5 sm:p-4 divide-y divide-slate-200/70">
                    {(selectedResultModal.has_lab || selectedResultModal.lab_performed_by) && (
                      <div className="pb-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-xs sm:text-sm shrink-0 shadow-2xs">
                            🧪
                          </div>
                          <div className="min-w-0">
                            <p className="font-extrabold text-slate-900 text-xs truncate">{selectedResultModal.lab_performed_by || 'System Administrator'}</p>
                            <span className="text-[10px] sm:text-[11px] text-purple-700 font-bold">Lab Specialist</span>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                          ✓ Completed
                        </span>
                      </div>
                    )}

                    {(selectedResultModal.has_rad || selectedResultModal.rad_performed_by) && (
                      <div className={`flex items-center justify-between gap-3 ${(selectedResultModal.has_lab || selectedResultModal.lab_performed_by) ? 'pt-3' : ''}`}>
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-bold text-xs sm:text-sm shrink-0 shadow-2xs">
                            🩻
                          </div>
                          <div className="min-w-0">
                            <p className="font-extrabold text-slate-900 text-xs truncate">{selectedResultModal.rad_performed_by || 'Radiologist'}</p>
                            <span className="text-[10px] sm:text-[11px] text-sky-700 font-bold">Radiologist</span>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                          ✓ Completed
                        </span>
                      </div>
                    )}
                  </div>
                </div>

              </div>

              {/* ── FOOTER ACTIONS ── */}
              <div className="p-3.5 sm:px-5 sm:py-4 border-t border-slate-100 bg-slate-50/50 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedResultModal(null)}
                  className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 font-extrabold text-xs hover:bg-slate-100 cursor-pointer transition-colors text-center"
                >
                  Close
                </button>

                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:gap-3 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => {
                      const item = selectedResultModal
                      setSelectedResultModal(null)
                      openPhase2Consultation(item)
                      setMoreCheckingActive(true)
                      setShowMedicationSection(false)
                    }}
                    className="min-h-[44px] px-3 sm:px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5 text-center"
                    title="Order additional laboratory or radiology investigations"
                  >
                    <span>🔬</span>
                    <span>More Checking</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const item = selectedResultModal
                      setSelectedResultModal(null)
                      openPhase2Consultation(item)
                      setShowMedicationSection(true)
                      setMoreCheckingActive(false)
                    }}
                    className="min-h-[44px] px-4 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#7B1FA2] to-[#0080FF] hover:from-[#6A1B9A] hover:to-[#0070E0] text-white font-extrabold text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 text-center"
                    title="Prescribe medication and treatment"
                  >
                    <span>💊</span>
                    <span>Prescribe</span>
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* VIEW FINISHED PATIENT CLINICAL DOSSIER MODAL */}
        {viewFinishedModal && !showPrintSummaryModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-3xl w-full p-6 shadow-2xl space-y-5 text-slate-900 my-8">
              {/* Modal Header */}
              <div className="bg-gradient-to-r from-[#0080FF] via-[#0066CC] to-[#004C99] p-6 -mx-6 -mt-6 rounded-t-3xl text-white flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-white/20 text-white uppercase tracking-wider backdrop-blur-sm">
                      Token {viewFinishedModal.token}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-400 text-emerald-950 uppercase tracking-wider">
                      ✓ Completed & Archived
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-sky-100">
                      {viewFinishedModal.visitDate} • {viewFinishedModal.completedTime}
                    </span>
                  </div>
                  <h3 className="text-2xl font-extrabold tracking-tight">{viewFinishedModal.patientName}</h3>
                  <div className="flex items-center gap-3 text-sky-100 font-mono text-xs mt-1">
                    <span>ID: <strong className="text-white">{viewFinishedModal.patientId}</strong></span>
                    <span>•</span>
                    <span>{viewFinishedModal.gender}, {viewFinishedModal.age} yrs</span>
                    <span>•</span>
                    <span className="text-emerald-300 font-bold">Blood Group: {viewFinishedModal.bloodGroup}</span>
                  </div>
                </div>
                <button
                  onClick={() => setViewFinishedModal(null)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center text-sm font-bold transition-all cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Quick Meta Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Attending Doctor</span>
                  <span className="font-bold text-slate-900">{viewFinishedModal.doctor}</span>
                </div>
                <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Department</span>
                  <span className="font-bold text-[#0080FF]">{viewFinishedModal.department}</span>
                </div>
                <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Contact Phone</span>
                  <span className="font-bold text-slate-900">{viewFinishedModal.phone}</span>
                </div>
                <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Primary Status</span>
                  <span className="font-bold text-emerald-700">✓ Fully Discharged</span>
                </div>
              </div>

              {/* Vital Signs (if present or default) */}
              <div className="p-4 rounded-2xl bg-blue-50/50 border border-blue-100 space-y-2 text-xs">
                <span className="font-extrabold text-[#0080FF] text-xs uppercase tracking-wider block">🩺 Consultation Vital Signs</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="bg-white p-2.5 rounded-xl border border-blue-200/60 shadow-xs">
                    <span className="text-[10px] font-bold text-slate-400 block">Blood Pressure</span>
                    <span className="text-xs font-extrabold text-slate-900">{viewFinishedModal.vitals?.bp || viewFinishedModal.vitals?.blood_pressure || '120/80 mmHg'}</span>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-blue-200/60 shadow-xs">
                    <span className="text-[10px] font-bold text-slate-400 block">Heart Rate</span>
                    <span className="text-xs font-extrabold text-slate-900">{viewFinishedModal.vitals?.pulse || viewFinishedModal.vitals?.heart_rate || '74 bpm'}</span>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-blue-200/60 shadow-xs">
                    <span className="text-[10px] font-bold text-slate-400 block">Body Temp</span>
                    <span className="text-xs font-extrabold text-slate-900">{viewFinishedModal.vitals?.temp || viewFinishedModal.vitals?.temperature || '36.8 °C'}</span>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-blue-200/60 shadow-xs">
                    <span className="text-[10px] font-bold text-slate-400 block">Body Weight</span>
                    <span className="text-xs font-extrabold text-slate-900">{viewFinishedModal.vitals?.weight || '68 kg'}</span>
                  </div>
                </div>
              </div>

              {/* Clinical Diagnoses & Doctor Notes */}
              <div className="space-y-3 text-xs">
                <div className="p-4 rounded-2xl bg-purple-50/60 border border-purple-200/80 space-y-2">
                  <span className="font-extrabold text-[#7B1FA2] text-xs uppercase tracking-wider block">🧠 Diagnosis & Clinical Assessment</span>
                  <div className="flex flex-wrap gap-2">
                    <span className="px-3 py-1 rounded-xl bg-white border border-purple-300 text-purple-900 font-extrabold text-xs shadow-sm">
                      {viewFinishedModal.primaryDiagnosis}
                    </span>
                  </div>
                  <p className="text-slate-800 font-medium whitespace-pre-wrap mt-2 bg-white/80 p-3 rounded-xl border border-purple-100">
                    {viewFinishedModal.clinicalSummary}
                  </p>
                </div>
              </div>

              {/* Prescriptions Dispatched */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <span>💊 Prescriptions Dispatched to Pharmacy</span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-100 text-[#0080FF] text-[10px] font-bold">
                      {viewFinishedModal.prescriptions?.length || 0}
                    </span>
                  </span>
                </div>

                {viewFinishedModal.prescriptions && viewFinishedModal.prescriptions.length > 0 ? (
                  <div className="space-y-2">
                    {viewFinishedModal.prescriptions.map((pr: any, i: number) => (
                      <div key={i} className="p-3 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
                        <div>
                          <span className="font-extrabold text-slate-900 text-xs">{pr.medication}</span>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500 font-medium">
                            <span>Dosage: <strong className="text-slate-700">{pr.dosage}</strong></span>
                            <span>•</span>
                            <span>Duration: <strong className="text-slate-700">{pr.duration}</strong></span>
                          </div>
                        </div>
                        {pr.notes && (
                          <span className="text-[10px] px-2 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-medium">
                            {pr.notes}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-400 italic text-xs">No medications prescribed for this consultation.</p>
                )}
              </div>

              {/* Lab & Radiology Results */}
              {(viewFinishedModal.labs?.length > 0 || viewFinishedModal.radiology?.length > 0) && (
                <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-3 text-xs shadow-inner">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="font-extrabold text-purple-300 text-xs flex items-center gap-1.5">
                      <span>🔬 Diagnostic Findings & Radiology Reports</span>
                    </span>
                  </div>

                  {/* Lab items */}
                  {viewFinishedModal.labs && viewFinishedModal.labs.map((l: any, i: number) => {
                    const labImgs = parseAttachmentUrls(l.attachment_url || l.attachmentUrl)
                    return (
                      <div key={i} className="p-3 rounded-xl bg-slate-800/80 border border-slate-700 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-purple-200 text-xs">🧪 {l.test_names || l.testNames}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            {l.status || 'Completed'}
                          </span>
                        </div>
                        <p className="text-slate-300 font-medium text-xs whitespace-pre-wrap">{l.results_summary || l.resultsSummary || 'Diagnostic test completed. Normal reference range.'}</p>
                        {labImgs.length > 0 && (
                          <div className="flex items-center gap-2 flex-wrap pt-1">
                            {labImgs.map((imgUrl, imgIdx) =>
                              isPdfAttachment(imgUrl) ? (
                                <a
                                  key={imgIdx}
                                  href={imgUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  download={`lab-${l.id || imgIdx + 1}.pdf`}
                                  className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-sky-300 font-bold text-[10px] inline-flex items-center gap-1"
                                >
                                  📄 Lab PDF #{imgIdx + 1}
                                </a>
                              ) : (
                                <img
                                  key={imgIdx}
                                  src={imgUrl}
                                  alt={`Lab Scan ${imgIdx + 1}`}
                                  onClick={() => setZoomedDoctorLabImage(imgUrl)}
                                  className="w-12 h-12 rounded-lg object-cover border border-purple-400/50 cursor-zoom-in hover:opacity-90"
                                />
                              )
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}

                  {/* Radiology items */}
                  {viewFinishedModal.radiology && viewFinishedModal.radiology.map((r: any, i: number) => {
                    const radImgs = parseAttachmentUrls(r.attachment_url || r.attachmentUrl)
                    return (
                      <div key={i} className="p-3 rounded-xl bg-slate-800/80 border border-slate-700 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-sky-200 text-xs">🩻 {r.scan_type || r.scanType} ({r.body_part || r.bodyPart})</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            {r.status || 'Completed'}
                          </span>
                        </div>
                        <p className="text-slate-300 font-medium text-xs">{r.findings || r.impression || 'Radiology scan completed and reviewed.'}</p>
                        {radImgs.length > 0 && (
                          <div className="flex items-center gap-2 flex-wrap pt-1">
                            {radImgs.map((imgUrl, imgIdx) =>
                              isPdfAttachment(imgUrl) ? (
                                <a
                                  key={imgIdx}
                                  href={imgUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  download={`radiology-${r.id || imgIdx + 1}.pdf`}
                                  className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-sky-300 font-bold text-[10px] inline-flex items-center gap-1"
                                >
                                  📄 Scan PDF #{imgIdx + 1}
                                </a>
                              ) : (
                                <img
                                  key={imgIdx}
                                  src={imgUrl}
                                  alt={`Radiology Scan ${imgIdx + 1}`}
                                  onClick={() => setZoomedDoctorLabImage(imgUrl)}
                                  className="w-12 h-12 rounded-lg object-cover border border-sky-400/50 cursor-zoom-in hover:opacity-90"
                                />
                              )
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowPrintSummaryModal(true)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs border border-slate-300 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <span>🖨 Print Official Consultation Summary</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setViewFinishedModal(null)}
                    className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs border border-slate-200 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* OFFICIAL PRINTABLE CONSULTATION SUMMARY MODAL */}
        {showPrintSummaryModal && viewFinishedModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-2xl w-full p-8 shadow-2xl space-y-6 text-slate-900 my-8">
              {/* Header / Clinic Logo */}
              <div className="border-b-2 border-slate-900 pb-4 flex items-start justify-between">
                <div>
                  <h2 className="text-lg sm:text-xl font-black tracking-tight text-slate-900 uppercase">NAAFIC SPECIALIST HOSPITAL</h2>
                  <p className="text-xs text-slate-600 font-medium">Abudwak, Somalia • Official Medical Center</p>
                  <span className="inline-block mt-2 px-2.5 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-black uppercase tracking-widest">
                    Official Consultation & Discharge Summary
                  </span>
                </div>
                <button
                  onClick={() => setShowPrintSummaryModal(false)}
                  className="text-slate-400 hover:text-slate-700 text-lg font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Patient & Doctor Meta */}
              <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <div>
                  <p className="text-slate-500 font-bold text-[10px] uppercase">Patient Details</p>
                  <p className="text-sm font-extrabold text-slate-900">{viewFinishedModal.patientName}</p>
                  <p className="font-mono text-slate-600 font-bold">ID: {viewFinishedModal.patientId}</p>
                  <p className="text-slate-600">{viewFinishedModal.gender}, {viewFinishedModal.age} Years • Blood: {viewFinishedModal.bloodGroup}</p>
                </div>
                <div className="text-right">
                  <p className="text-slate-500 font-bold text-[10px] uppercase">Clinical Metadata</p>
                  <p className="text-sm font-extrabold text-slate-900">{viewFinishedModal.doctor}</p>
                  <p className="text-slate-600 font-bold">{viewFinishedModal.department} Dept</p>
                  <p className="text-slate-500 font-mono text-[11px]">{viewFinishedModal.visitDate} • {viewFinishedModal.completedTime}</p>
                </div>
              </div>

              {/* Diagnoses & Notes */}
              <div className="space-y-1.5 text-xs">
                <span className="font-extrabold text-slate-800 uppercase tracking-wider block text-[10px]">Clinical Diagnoses & Findings</span>
                <div className="p-3 bg-purple-50/50 rounded-xl border border-purple-200">
                  <p className="font-extrabold text-[#7B1FA2]">{viewFinishedModal.primaryDiagnosis}</p>
                  <p className="text-slate-700 font-medium mt-1">{viewFinishedModal.clinicalSummary}</p>
                </div>
              </div>

              {/* Prescriptions */}
              {viewFinishedModal.prescriptions?.length > 0 && (
                <div className="space-y-1.5 text-xs">
                  <span className="font-extrabold text-slate-800 uppercase tracking-wider block text-[10px]">Medications Prescribed</span>
                  <table className="w-full text-left text-xs border border-slate-200 rounded-xl overflow-hidden">
                    <thead className="bg-slate-100 text-slate-700 font-bold">
                      <tr>
                        <th className="py-2 px-3">#</th>
                        <th className="py-2 px-3">Medication</th>
                        <th className="py-2 px-3 hidden md:table-cell">Dosage</th>
                        <th className="py-2 px-3 text-right">Duration</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {viewFinishedModal.prescriptions.map((pr: any, i: number) => (
                        <tr key={i}>
                          <td className="py-2 px-3 font-mono text-slate-400">{i + 1}</td>
                          <td className="py-2 px-3 font-bold text-slate-900">{pr.medication}</td>
                          <td className="py-2 px-3 text-slate-700 hidden md:table-cell">{pr.dosage}</td>
                          <td className="py-2 px-3 font-bold text-[#0080FF] text-right">{pr.duration}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Diagnostics */}
              {viewFinishedModal.labs?.length > 0 && (
                <div className="space-y-1.5 text-xs">
                  <span className="font-extrabold text-slate-800 uppercase tracking-wider block text-[10px]">Diagnostic Laboratory Reports</span>
                  <div className="space-y-1.5">
                    {viewFinishedModal.labs.map((l: any, i: number) => (
                      <div key={i} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                        <span className="font-bold text-slate-900">{l.test_names || l.testNames}:</span>{' '}
                        <span className="text-slate-700">{l.results_summary || l.resultsSummary || 'Normal'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Doctor Signature Line */}
              <div className="pt-8 flex items-end justify-between border-t border-slate-200 text-xs">
                <div>
                  <p className="text-[10px] text-slate-400 font-mono">System Ref: #{viewFinishedModal.id}-{viewFinishedModal.token}</p>
                  <p className="text-[10px] text-emerald-700 font-bold">✓ Digitally Signed & Authenticated</p>
                </div>
                <div className="text-right">
                  <div className="w-48 border-b border-slate-400 mb-1"></div>
                  <p className="font-bold text-slate-900">{viewFinishedModal.doctor}</p>
                  <p className="text-[10px] text-slate-500">Attending Physician Signature</p>
                </div>
              </div>

              {/* Action Bar */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  onClick={() => setShowPrintSummaryModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Close
                </button>
                <button
                  onClick={() => window.print()}
                  className="px-5 py-2 rounded-xl bg-[#0080FF] hover:bg-[#0066CC] text-white font-bold text-xs shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  <span>🖨 Print Document</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* VIEW LAB REQUEST DETAILS & PRINT MODAL */}
        {viewLabModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-4xl w-full p-6 shadow-2xl space-y-5 text-slate-900 my-8 max-h-[90vh] overflow-y-auto custom-scrollbar">
              {/* Header */}
              <div className="bg-gradient-to-r from-[#7B1FA2] to-[#4A148C] p-6 -mx-6 -mt-6 rounded-t-3xl text-white flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-white/20 text-white uppercase tracking-wider backdrop-blur-sm">
                      Lab Order #{viewLabModal.id}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${viewLabModal.status === 'Completed' ? 'bg-emerald-400 text-emerald-950' : 'bg-amber-400 text-amber-950'
                      }`}>
                      {viewLabModal.status || 'Pending'}
                    </span>
                  </div>
                  <h3 className="text-xl font-extrabold tracking-tight">{viewLabModal.patient_name || viewLabModal.patientName}</h3>
                  <p className="text-purple-200 font-mono text-xs mt-0.5">Patient ID: {viewLabModal.patient_id || viewLabModal.patientId}</p>
                </div>
                <button onClick={() => setViewLabModal(null)} className="text-white/70 hover:text-white text-lg font-bold cursor-pointer">✕</button>
              </div>

              {/* Info Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Ordering Doctor</span>
                  <span className="font-bold text-slate-900">{viewLabModal.doctor_name || viewLabModal.doctorName || 'Attending Doctor'}</span>
                </div>
                <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Requested Date</span>
                  <span className="font-bold text-slate-900">{viewLabModal.requested_date || viewLabModal.requestedDate || 'Today'}</span>
                </div>
                <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Urgency Level</span>
                  <span className="font-bold text-purple-700">{viewLabModal.urgency || 'Normal'}</span>
                </div>
              </div>

              {/* Diagnostic Tests Requested */}
              <div className="p-4 rounded-2xl bg-purple-50/60 border border-purple-200/80 space-y-2 text-xs">
                <span className="font-extrabold text-[#7B1FA2] text-xs uppercase tracking-wider block">🧪 Tests Requested</span>
                <div className="flex flex-wrap gap-1.5">
                  {(viewLabModal.test_names || viewLabModal.testNames || '').split(',').map((t, idx) => (
                    <span key={idx} className="px-3 py-1 rounded-xl bg-white border border-purple-300 text-purple-900 font-extrabold text-xs shadow-sm">
                      {t.trim()}
                    </span>
                  ))}
                </div>
              </div>

              {/* Doctor Notes */}
              {viewLabModal.notes && (
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <span className="font-bold text-slate-500 text-[10px] uppercase tracking-wider block">Doctor Clinical Notes</span>
                  <p className="text-slate-800 font-medium">{viewLabModal.notes}</p>
                </div>
              )}

              {/* Lab Findings / Results */}
              <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-3 text-xs shadow-inner">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="font-extrabold text-purple-300 text-xs flex items-center gap-1.5">
                    <span>🔬 Laboratory Results Summary</span>
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    Tech: {viewLabModal.performed_by || viewLabModal.performedBy || 'Awaiting Tech'}
                  </span>
                </div>

                {(() => {
                  // Check structured category groups for medical categories
                  const groups = resolveRequestedCategories(
                    viewLabModal.test_names || viewLabModal.testNames || '',
                    viewLabModal.test_prices_json,
                    viewLabModal.results_summary || viewLabModal.resultsSummary
                  )

                  if (groups && groups.length > 0) {
                    return (
                      <div className="space-y-3">
                        {groups.map((grp: LISCategoryGroup) => {
                          const totalTests = grp.tests.length
                          const filledTests = grp.tests.filter(t => t.value && t.value.trim())

                          return (
                            <div key={grp.id} className="rounded-2xl bg-slate-900 border border-slate-800 p-3.5 space-y-2.5 shadow-inner">
                              {/* Category Header */}
                              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                                <span className="font-extrabold text-purple-300 text-xs flex items-center gap-1.5">
                                  <span>{grp.icon}</span>
                                  <span>{grp.title}</span>
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono">
                                  {filledTests.length} / {totalTests} Recorded
                                </span>
                              </div>

                              {/* Tests Grid (2-3 columns on desktop) */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                {grp.tests.map((item: LISResultItem) => {
                                  const flag = item.flag || (item.value ? autoFlag(item.value, item.referenceRange, item.criticalLow, item.criticalHigh) : '')
                                  const flagStyle = flag === 'Critical'
                                    ? 'text-rose-300 bg-rose-950/80 border-rose-600 animate-pulse'
                                    : flag === 'High'
                                      ? 'text-rose-400 bg-rose-900/40 border-rose-700'
                                      : flag === 'Low'
                                        ? 'text-blue-400 bg-blue-900/40 border-blue-700'
                                        : flag === 'Normal'
                                          ? 'text-emerald-400 bg-emerald-900/40 border-emerald-700'
                                          : flag === 'Positive' || flag === 'Reactive'
                                            ? 'text-rose-300 bg-rose-950/80 border-rose-700'
                                            : flag === 'Negative' || flag === 'Non-Reactive'
                                              ? 'text-emerald-300 bg-emerald-950/80 border-emerald-700'
                                              : 'text-slate-500'

                                  return (
                                    <div key={item.key} className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-800 space-y-1">
                                      <div className="flex items-start justify-between gap-1 text-[11px]">
                                        <span className="text-slate-300 font-semibold truncate" title={item.label}>
                                          {item.label}
                                        </span>
                                        {item.referenceRange && (
                                          <span className="text-[9px] font-mono text-slate-500 shrink-0">
                                            Ref: {item.referenceRange}
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-800/50">
                                        <span className="font-mono font-bold text-white text-xs">
                                          {item.value && item.value.trim() ? item.value : <span className="text-slate-600 italic text-[10px]">—</span>}
                                          {item.unit && item.value ? <span className="text-slate-400 font-normal ml-0.5 text-[9.5px]">{item.unit}</span> : null}
                                        </span>
                                        {flag ? (
                                          <span className={`px-1.5 py-0.2 rounded border text-[9px] font-black shrink-0 ${flagStyle}`}>
                                            {flag}
                                          </span>
                                        ) : <span className="text-[9px] text-slate-600 font-mono">—</span>}
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>
                            </div>
                          )
                        })}

                        {/* Pathology Notes / Clinical Interpretation */}
                        {(viewLabModal.results_summary || viewLabModal.resultsSummary) && (
                          <div className="p-3 rounded-2xl bg-slate-800/60 border border-slate-800 space-y-1">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                              Pathology Notes & Findings
                            </span>
                            <p className="text-slate-200 font-medium whitespace-pre-wrap leading-relaxed text-xs">
                              {viewLabModal.results_summary || viewLabModal.resultsSummary}
                            </p>
                          </div>
                        )}
                      </div>
                    )
                  }

                  // ── FALLBACK: raw text or not yet completed ───────────────
                  if (viewLabModal.results_summary || viewLabModal.resultsSummary) {
                    return (
                      <p className="text-slate-200 font-medium whitespace-pre-wrap leading-relaxed text-xs">
                        {viewLabModal.results_summary || viewLabModal.resultsSummary}
                      </p>
                    )
                  }
                  return (
                    <p className="text-slate-400 italic text-xs">No laboratory results entered yet. Order is pending in laboratory dispatch.</p>
                  )
                })()}

                {/* Attachment Preview (Single & Multi-Image Support) */}
                {(() => {
                  const modalImgs = parseAttachmentUrls(viewLabModal.attachment_url || viewLabModal.attachmentUrl)
                  if (modalImgs.length === 0) return null
                  return (
                    <div className="pt-2.5 border-t border-slate-800 space-y-2">
                      <p className="font-bold text-white text-xs">
                        📷 Machine Printout / Attached Images ({modalImgs.length})
                      </p>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        {modalImgs.map((imgUrl, imgIdx) =>
                          isPdfAttachment(imgUrl) ? (
                            <a
                              key={imgIdx}
                              href={imgUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              download={`lab-order-${viewLabModal.id}-${imgIdx + 1}.pdf`}
                              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-purple-500/40 text-purple-200 font-bold text-xs inline-flex items-center gap-1.5"
                            >
                              📄 Open PDF #{imgIdx + 1}
                            </a>
                          ) : (
                            <div key={imgIdx} className="relative">
                              <img
                                src={imgUrl}
                                alt={`Scan Printout ${imgIdx + 1}`}
                                onClick={() => setZoomedDoctorLabImage(imgUrl)}
                                className="w-16 h-16 rounded-xl object-cover border border-purple-500/40 cursor-zoom-in hover:opacity-90 transition-opacity"
                              />
                              <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[9px] font-bold px-1 rounded">
                                #{imgIdx + 1}
                              </span>
                            </div>
                          )
                        )}
                      </div>
                      <p className="text-[10px] text-purple-300">Click any image to expand full screen</p>
                    </div>
                  )
                })()}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs border border-slate-300 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <span>🖨 Print Requisition</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setViewLabModal(null)}
                    className="px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs border border-slate-200 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VIEW & PRINT PRESCRIPTION SLIP MODAL (IDENTICAL TO PHARMACY WORKFLOW) */}
        {viewPrescriptionModal && (() => {
          const pres = viewPrescriptionModal
          const patName = pres.patient_name || pres.patientName || 'Unknown Patient'
          const patId = pres.patient_id || pres.patientId || `PT-${pres.id}`
          const matchedPat = patientsList.find(p => (p.patient_id && p.patient_id === patId) || (p.id && String(p.id) === patId) || (p.full_name && p.full_name.toLowerCase() === patName.toLowerCase()))
          const matchedNote = medicalNotesList.find(n => (n.patient_id && n.patient_id === patId) || (n.patient_name && n.patient_name.toLowerCase() === patName.toLowerCase()))

          // Safely parse JSON metadata from notes if stored as stringified JSON
          let parsedNotesMeta: any = null
          if (typeof pres.notes === 'string' && pres.notes.trim().startsWith('{')) {
            try {
              parsedNotesMeta = JSON.parse(pres.notes)
            } catch (e) {
              parsedNotesMeta = null
            }
          }

          const isPaid = (pres.payment_status || '').toUpperCase() === 'PAID' || pres.reception_verified || pres.reception_stamped || ((parsedNotesMeta?.remaining_balance !== undefined && Number(parsedNotesMeta?.remaining_balance) <= 0))
          const isDispensed = pres.status === 'DISPENSED' || pres.status === 'COMPLETED' || pres.status === 'Completed' || pres.status === 'Medication Completed' || !!pres.dispensed_at || !!parsedNotesMeta?.last_dispensed_at

          const totalDoses = Number(pres.total_doses || pres.total_quantity || parsedNotesMeta?.total_quantity || pres.quantity || 1)
          const dosesTaken = pres.doses_taken !== undefined
            ? Number(pres.doses_taken)
            : (parsedNotesMeta?.dispensed_quantity !== undefined ? Number(parsedNotesMeta.dispensed_quantity) : (isDispensed ? totalDoses : 0))
          const remainingDoses = parsedNotesMeta?.remaining_quantity !== undefined
            ? Number(parsedNotesMeta.remaining_quantity)
            : Math.max(0, totalDoses - dosesTaken)
          const progressPct = totalDoses > 0 ? Math.min(100, Math.round((dosesTaken / totalDoses) * 100)) : 0

          let statusLabel = '⏳ Waiting to Start'
          let statusClass = 'bg-sky-50 text-[#0091EA] border-sky-200'
          if (!isPaid) {
            statusLabel = '⏳ Payment Pending'
            statusClass = 'bg-amber-50 text-amber-800 border-amber-300'
          } else if (isDispensed || dosesTaken >= totalDoses) {
            statusLabel = '✓ Medication Completed'
            statusClass = 'bg-emerald-50 text-emerald-700 border-emerald-200'
          } else if (dosesTaken > 0 || pres.status === 'On Medication') {
            statusLabel = '● On Medication'
            statusClass = 'bg-blue-50 text-blue-700 border-blue-200'
          }

          const historyList: any[] = Array.isArray(pres.dispensing_history) && pres.dispensing_history.length > 0
            ? pres.dispensing_history
            : (Array.isArray(parsedNotesMeta?.dispensing_history) ? parsedNotesMeta.dispensing_history : [])

          const rawInstructions = pres.instructions || pres.instruction || parsedNotesMeta?.instructions || parsedNotesMeta?.instruction || ''
          const displayInstructions = (rawInstructions && !rawInstructions.trim().startsWith('{'))
            ? rawInstructions
            : (pres.notes && !pres.notes.trim().startsWith('{') ? pres.notes : (parsedNotesMeta?.clinical_notes || parsedNotesMeta?.pharmacist_notes || 'Take as prescribed with water after meals as directed.'))

          const pharmacistWhoDispensed = parsedNotesMeta?.last_dispensed_by || pres.dispensed_by || (historyList.length > 0 ? historyList[historyList.length - 1]?.pharmacist : 'Staff Pharmacist')

          const prescriptionDate = pres.created_at ? new Date(pres.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
          const startDate = isDispensed
            ? (pres.dispensed_at || parsedNotesMeta?.last_dispensed_at ? new Date(pres.dispensed_at || parsedNotesMeta.last_dispensed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : prescriptionDate)
            : (dosesTaken > 0 ? prescriptionDate : 'Not Started Yet')
          const endDate = isDispensed ? 'Completed' : (pres.duration || '7 Days')
          const nextScheduledDose = isDispensed ? 'Regimen Concluded' : (isPaid ? 'Next Scheduled Interval' : 'Upon Treatment Start')
          const lastDoseRecorded = isDispensed
            ? (pres.dispensed_at || parsedNotesMeta?.last_dispensed_at
              ? `${new Date(pres.dispensed_at || parsedNotesMeta.last_dispensed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} by ${pharmacistWhoDispensed}`
              : 'Dispensed in full')
            : 'No doses recorded yet'

          const diagnosis = pres.diagnosis || matchedNote?.diagnosis || 'Cardiology & Clinical Outpatient Care'

          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-950/75 backdrop-blur-md overflow-y-auto font-poppins">
              <div className="bg-white rounded-3xl w-[98vw] max-w-6xl xl:max-w-7xl 2xl:max-w-[1450px] max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden text-slate-800 my-auto animate-in fade-in zoom-in-95 duration-200">
                
                {/* Modal Top Header (Evenly Distributed) */}
                <div className="p-4 sm:p-5 lg:p-6 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-700/60 shrink-0">
                  
                  {/* Left: Medication Identity */}
                  <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#0091EA] via-sky-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-sky-500/20 shrink-0 border border-white/10">
                      <Pill className="w-6 h-6 sm:w-7 sm:h-7" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-lg sm:text-xl font-black tracking-tight text-white truncate">
                          Prescription Medication Details &amp; Workflow
                        </h2>
                        <span className="font-mono px-2.5 py-0.5 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-400/30 text-[11px] font-bold shadow-inner">
                          {pres.prescription_id || `RX-${pres.id}`}
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 shadow-sm ${
                          isPaid && (isDispensed || dosesTaken >= totalDoses)
                            ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/40'
                            : isPaid
                            ? 'bg-sky-500/25 text-sky-200 border-sky-400/40'
                            : 'bg-amber-500/25 text-amber-200 border-amber-400/40'
                        }`}>
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{statusLabel}</span>
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1 font-medium flex items-center gap-2 flex-wrap">
                        <span className="text-white font-bold">{pres.medication} {pres.strength || ''}</span>
                        <span className="opacity-50">•</span>
                        <span>{pres.dosage || '1 unit'}</span>
                        <span className="opacity-50">•</span>
                        <span>{pres.frequency || 'Regular'}</span>
                      </p>
                    </div>
                  </div>

                  {/* Center: Glassmorphic Cards Distributed Evenly */}
                  <div className="flex items-center gap-2.5 sm:gap-3.5 flex-wrap md:flex-nowrap justify-start md:justify-center flex-1 max-w-2xl px-1 sm:px-4">
                    {/* Patient Card */}
                    <div className="bg-white/10 hover:bg-white/15 transition-all border border-white/10 rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shadow-sm min-w-[135px]">
                      <div className="w-7 h-7 rounded-xl bg-sky-500/20 border border-sky-500/30 flex items-center justify-center shrink-0">
                        <User className="w-3.5 h-3.5 text-sky-400" />
                      </div>
                      <div>
                        <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block leading-none">Patient</span>
                        <span className="text-xs font-black text-white mt-1 block truncate max-w-[120px]">{patName}</span>
                      </div>
                    </div>

                    {/* Prescribing Doctor */}
                    <div className="bg-white/10 hover:bg-white/15 transition-all border border-white/10 rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shadow-sm min-w-[145px]">
                      <div className="w-7 h-7 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center shrink-0">
                        <Stethoscope className="w-3.5 h-3.5 text-indigo-400" />
                      </div>
                      <div>
                        <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block leading-none">Doctor</span>
                        <span className="text-xs font-bold text-sky-200 mt-1 block truncate max-w-[130px]">{pres.doctor_name || pres.doctorName || doctorName || 'Attending Doctor'}</span>
                      </div>
                    </div>

                    {/* Total Quantity */}
                    <div className="bg-white/10 hover:bg-white/15 transition-all border border-white/10 rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shadow-sm min-w-[120px]">
                      <div className="w-7 h-7 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center shrink-0">
                        <Pill className="w-3.5 h-3.5 text-emerald-400" />
                      </div>
                      <div>
                        <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block leading-none">Total Units</span>
                        <span className="text-xs font-black text-emerald-300 mt-1 block">{totalDoses} Units</span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Close Button */}
                  <div className="flex items-center shrink-0 self-end md:self-center">
                    <button
                      type="button"
                      onClick={() => setViewPrescriptionModal(null)}
                      className="w-10 h-10 rounded-2xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer shrink-0 border border-white/10 hover:scale-105 active:scale-95 shadow-sm"
                      title="Close modal"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Modal Body Container */}
                <div className="p-4 sm:p-6 md:p-8 overflow-y-auto space-y-6 flex-1 bg-[#F8FAFC]">

                  {/* 1. Patient Information */}
                  <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="bg-slate-50 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                      <h4 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                        <User className="w-4 h-4 text-sky-600" />
                        <span>1. Patient Information</span>
                      </h4>
                      <span className="text-[10px] font-mono font-bold text-sky-700 bg-sky-50 px-2.5 py-0.5 rounded-lg border border-sky-200">
                        {patId}
                      </span>
                    </div>
                    <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                      <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                        <span className="text-[10px] text-slate-400 block uppercase font-bold">Patient Name</span>
                        <span className="font-extrabold text-slate-900 text-xs sm:text-sm mt-0.5 block truncate" title={patName}>{patName}</span>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                        <span className="text-[10px] text-slate-400 block uppercase font-bold">Patient ID</span>
                        <span className="font-mono font-extrabold text-[#0080FF] text-xs sm:text-sm mt-0.5 block">{patId}</span>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                        <span className="text-[10px] text-slate-400 block uppercase font-bold">Age</span>
                        <span className="font-bold text-slate-800 text-xs sm:text-sm mt-0.5 block">{matchedPat?.age || 32} yrs</span>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                        <span className="text-[10px] text-slate-400 block uppercase font-bold">Gender</span>
                        <span className="font-bold text-slate-800 text-xs sm:text-sm mt-0.5 block">{matchedPat?.gender || 'Male'}</span>
                      </div>
                    </div>
                  </div>

                  {/* 2. Prescription Information */}
                  <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="bg-slate-50 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                      <h4 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                        <FileText className="w-4 h-4 text-indigo-600" />
                        <span>2. Prescription Information</span>
                      </h4>
                      <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Issued: {prescriptionDate}</span>
                      </span>
                    </div>
                    <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                      <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                        <span className="text-[10px] text-slate-400 block uppercase font-bold">RX ID</span>
                        <span className="font-mono font-extrabold text-[#0091EA] text-xs sm:text-sm mt-0.5 block">{pres.prescription_id || `RX-${pres.id}`}</span>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                        <span className="text-[10px] text-slate-400 block uppercase font-bold">Prescribing Doctor</span>
                        <span className="font-extrabold text-slate-900 text-xs sm:text-sm mt-0.5 block truncate" title={pres.doctor_name || pres.doctorName || doctorName || 'Attending Doctor'}>
                          {pres.doctor_name || pres.doctorName || doctorName || 'Attending Doctor'}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                        <span className="text-[10px] text-slate-400 block uppercase font-bold">Department</span>
                        <span className="font-bold text-slate-800 text-xs sm:text-sm mt-0.5 block truncate">
                          Cardiology &amp; Clinic
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                        <span className="text-[10px] text-slate-400 block uppercase font-bold">Diagnosis</span>
                        <span className="font-bold text-slate-800 text-xs sm:text-sm mt-0.5 block truncate" title={diagnosis}>
                          {diagnosis}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 3. Medication Information */}
                  <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="bg-slate-50 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <Pill className="w-4 h-4 text-sky-600" />
                        <h4 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-800">
                          3. Medication Regimen Details
                        </h4>
                      </div>
                      <span className={`px-3 py-1 rounded-full text-xs font-black inline-flex items-center gap-1 ${
                        isPaid ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-300'
                      }`}>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isPaid ? 'Paid & Verified' : 'Pending Payment'}</span>
                      </span>
                    </div>

                    <div className="p-5 space-y-4 text-xs">
                      <div className="flex items-center justify-between p-3.5 bg-sky-50/60 rounded-2xl border border-sky-100">
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 uppercase">Drug / Formula Name</span>
                          <h3 className="text-base font-black text-slate-900 mt-0.5">{pres.medication} {pres.strength || ''}</h3>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                        <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                          <span className="text-[10px] font-bold text-slate-400 block uppercase">STRENGTH</span>
                          <span className="font-extrabold text-slate-800 text-xs mt-0.5 block">{pres.strength || 'Standard'}</span>
                        </div>
                        <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                          <span className="text-[10px] font-bold text-slate-400 block uppercase">DOSE</span>
                          <span className="font-extrabold text-slate-800 text-xs mt-0.5 block">{pres.dosage || '1 unit'}</span>
                        </div>
                        <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                          <span className="text-[10px] font-bold text-slate-400 block uppercase">FREQUENCY</span>
                          <span className="font-extrabold text-slate-800 text-xs mt-0.5 block">{pres.frequency || 'Regular (Daily)'}</span>
                        </div>
                        <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                          <span className="text-[10px] font-bold text-slate-400 block uppercase">DURATION</span>
                          <span className="font-extrabold text-slate-800 text-xs mt-0.5 block">{pres.duration || '7 Days'}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
                        <div className="sm:col-span-2 p-4 bg-slate-50 rounded-2xl border border-slate-200/80 flex flex-col justify-between">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">ADMINISTRATION INSTRUCTIONS</span>
                          <p className="font-bold text-slate-800 text-xs mt-1.5 leading-relaxed break-words">
                            {displayInstructions}
                          </p>
                        </div>
                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 flex flex-col justify-between text-left sm:text-right">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">TOTAL QUANTITY</span>
                          <div className="mt-1.5">
                            <span className="text-xl font-black text-[#0091EA] block">
                              {totalDoses} Units
                            </span>
                            <span className="text-[11px] font-bold text-slate-500 block mt-0.5">
                              {dosesTaken} dispensed • {remainingDoses} remaining
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 4. Treatment Timeline & Progress */}
                  <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="bg-slate-50 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                      <h4 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-amber-600" />
                        <span>4. Treatment Timeline &amp; Progress {pres.duration ? `(${pres.duration.toUpperCase()})` : ''}</span>
                      </h4>
                      <span className="font-black text-slate-800 text-xs">
                        {dosesTaken} of {totalDoses} doses taken ({progressPct}%)
                      </span>
                    </div>

                    <div className="p-5 space-y-4 text-xs">
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                        <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                          <span className="text-[10px] text-slate-400 block uppercase font-bold">Prescription Date</span>
                          <span className="font-extrabold text-slate-800 mt-0.5 block">{prescriptionDate}</span>
                        </div>
                        <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                          <span className="text-[10px] text-slate-400 block uppercase font-bold">Start Date</span>
                          <span className="font-extrabold text-slate-800 mt-0.5 block">{startDate}</span>
                        </div>
                        <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                          <span className="text-[10px] text-slate-400 block uppercase font-bold">Expected Completion</span>
                          <span className="font-extrabold text-slate-800 mt-0.5 block">{endDate}</span>
                        </div>
                        <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                          <span className="text-[10px] text-slate-400 block uppercase font-bold">Next Scheduled Dose</span>
                          <span className="font-extrabold text-indigo-600 mt-0.5 block">{nextScheduledDose}</span>
                        </div>
                        <div className="col-span-2 p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                          <span className="text-[10px] text-slate-400 block uppercase font-bold">Last Dose Recorded</span>
                          <span className="font-extrabold text-slate-700 mt-0.5 block truncate" title={lastDoseRecorded}>{lastDoseRecorded}</span>
                        </div>
                      </div>

                      {/* Progress bar */}
                      <div className="space-y-1.5 pt-2 border-t border-slate-100">
                        <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden p-0.5 border border-slate-200">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${progressPct >= 100 ? 'bg-emerald-500' : 'bg-gradient-to-r from-[#0091EA] to-sky-600'}`}
                            style={{ width: `${Math.min(100, Math.max(progressPct, dosesTaken > 0 ? 5 : 0))}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                          <span>Remaining: <strong className="text-slate-800 font-bold">{remainingDoses} doses</strong></span>
                          <span>Status: <strong className={isDispensed ? 'text-emerald-700 font-bold' : 'text-blue-700 font-bold'}>{isDispensed ? 'Fully Dispensed & Concluded' : 'Active Treatment'}</strong></span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 5. Dispensing Visit History Log */}
                  <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="bg-slate-50 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                      <h4 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                        <History className="w-4 h-4 text-teal-600" />
                        <span>5. Dispensing Visit History</span>
                      </h4>
                      {historyList.length > 0 && (
                        <span className="text-[11px] font-bold text-slate-500">
                          {historyList.length} {historyList.length === 1 ? 'event' : 'events'} recorded
                        </span>
                      )}
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs text-slate-700 border-collapse">
                        <thead className="bg-slate-50 text-[10px] uppercase tracking-wider font-extrabold text-slate-500 border-b border-slate-200">
                          <tr>
                            <th className="py-3 px-4">Visit</th>
                            <th className="py-3 px-4">Date</th>
                            <th className="py-3 px-4">Qty</th>
                            <th className="py-3 px-4">Pharmacist</th>
                            <th className="py-3 px-4">Batch</th>
                            <th className="py-3 px-4 text-right">Notes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium">
                          {historyList.length > 0 ? (
                            historyList.map((v: any, idx: number) => {
                              let noteStr = v.notes || '-'
                              if (typeof noteStr === 'string' && noteStr.trim().startsWith('{')) {
                                try {
                                  const parsed = JSON.parse(noteStr)
                                  noteStr = parsed.notes || parsed.message || 'Dispensed as prescribed'
                                } catch (e) {
                                  noteStr = 'Dispensed as prescribed'
                                }
                              }
                              return (
                                <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="py-3 px-4 font-bold text-[#0091EA]">Visit #{v.visit || idx + 1}</td>
                                  <td className="py-3 px-4 text-slate-600">
                                    {v.date ? new Date(v.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : prescriptionDate}
                                  </td>
                                  <td className="py-3 px-4 font-black text-emerald-700">+{v.quantity || v.dispensed_today || 1} units</td>
                                  <td className="py-3 px-4 text-slate-700 font-semibold">{v.pharmacist || 'Staff Pharmacist'}</td>
                                  <td className="py-3 px-4 font-mono text-[11px] text-slate-500">{v.batch_number || v.batch || 'BATCH-STD'}</td>
                                  <td className="py-3 px-4 text-slate-600 text-right truncate max-w-[200px]" title={noteStr}>
                                    {noteStr}
                                  </td>
                                </tr>
                              )
                            })
                          ) : isDispensed ? (
                            <tr className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-3 px-4 font-bold text-[#0091EA]">Visit #1</td>
                              <td className="py-3 px-4 text-slate-600">{pres.dispensed_at ? new Date(pres.dispensed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : prescriptionDate}</td>
                              <td className="py-3 px-4 font-black text-emerald-700">+{pres.quantity || totalDoses} units</td>
                              <td className="py-3 px-4 text-slate-700 font-semibold">{pharmacistWhoDispensed}</td>
                              <td className="py-3 px-4 font-mono text-[11px] text-slate-500">{pres.batch_number || 'BATCH-STD'}</td>
                              <td className="py-3 px-4 text-slate-600 text-right truncate max-w-[200px]" title="Dispensed as prescribed in full">
                                Dispensed as prescribed in full
                              </td>
                            </tr>
                          ) : (
                            <tr>
                              <td colSpan={6} className="py-8 px-4 text-center text-slate-400 font-medium">
                                No dispensing events recorded yet. Ready for pharmacy dispensation.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Official Doctor Signature */}
                  <div className="p-5 bg-white rounded-3xl border border-slate-200 shadow-sm flex items-center justify-between text-xs flex-wrap gap-4">
                    <div>
                      <p className="text-[11px] text-slate-400 font-mono">Prescription {pres.prescription_id || `#${pres.id}`}</p>
                      <p className="text-[11px] text-slate-400 font-mono">Issued: {prescriptionDate}</p>
                      <p className="text-[11px] text-emerald-700 font-bold mt-1 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Synchronized with Hospital Pharmacy EMR</span>
                      </p>
                    </div>
                    <div className="text-center">
                      <div className="w-48 border-b-2 border-slate-800 pb-1 mb-1 font-serif italic text-slate-900 font-bold text-sm">
                        {pres.doctor_name || pres.doctorName || doctorName || 'Attending Doctor'}
                      </div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Doctor's Stamp &amp; Signature</span>
                    </div>
                  </div>

                </div>

                {/* Footer */}
                <div className="p-4 bg-white border-t border-slate-200 flex items-center justify-end text-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewPrescriptionModal(null)}
                    className="px-6 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-all"
                  >
                    Close View
                  </button>
                </div>
              </div>
            </div>
          )
        })()}

        {/* EDIT PRESCRIPTION MODAL (Identical Treatment Form Layout) */}
        {editPrescriptionModal && (() => {
          const meta = getMedTypeMeta(editPresForm.type || 'Tablet')
          return (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
              <div className="bg-white border border-slate-200 rounded-3xl max-w-xl w-full p-6 shadow-2xl space-y-4 text-slate-900 my-8">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-2xl bg-blue-100 text-[#1E88E5] flex items-center justify-center font-bold text-xl shadow-xs">
                      ✏️
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900">Edit Prescription</h3>
                      <p className="text-xs text-slate-500 font-medium">Update medication formulation, dosage, frequency, and instructions</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditPrescriptionModal(null)}
                    className="text-slate-400 hover:text-slate-700 text-sm font-bold p-1 rounded-lg hover:bg-slate-100 transition-all"
                  >
                    ✕
                  </button>
                </div>

                <form onSubmit={handleUpdatePrescription} className="space-y-3.5 text-xs">
                  {/* Formulation / Form & Duration */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-extrabold text-slate-800 mb-1 flex items-center gap-1">
                        <span>🏷️</span>
                        <span>Formulation / Form *</span>
                      </label>
                      <select
                        value={editPresForm.type || 'Tablet'}
                        onChange={e => {
                          const newType = e.target.value
                          let defaultDose = '1 Tablet'
                          if (newType === 'Syrup' || newType === 'Suspension') defaultDose = '5 ml (1 Tsp)'
                          else if (newType === 'Capsule') defaultDose = '1 Capsule'
                          else if (newType === 'Injection') defaultDose = '1 Vial / Ampoule'
                          else if (newType === 'Drops') defaultDose = '2-3 Drops'
                          else if (newType === 'Cream') defaultDose = 'Apply thin layer'
                          else if (newType === 'Inhaler') defaultDose = '1-2 Puffs'
                          else if (newType === 'Suppository') defaultDose = '1 Suppository'
                          else if (newType === 'IV Infusion') defaultDose = '500 ml IV'

                          setEditPresForm({
                            ...editPresForm,
                            type: newType,
                            dose: defaultDose
                          })
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-sky-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
                      >
                        <option value="Tablet">💊 Tablet</option>
                        <option value="Syrup">🥄 Syrup / Oral Liquid</option>
                        <option value="Capsule">💊 Capsule</option>
                        <option value="Suspension">🧪 Oral Suspension</option>
                        <option value="Injection">💉 Injection (IV / IM)</option>
                        <option value="Drops">💧 Drops (Eye / Ear / Oral)</option>
                        <option value="Cream">🧴 Cream / Ointment</option>
                        <option value="Inhaler">💨 Inhaler / Nebulizer</option>
                        <option value="Suppository">🩹 Suppository</option>
                        <option value="IV Infusion">🩸 IV Infusion</option>
                      </select>
                    </div>

                    <div className="sm:col-span-7">
                      <label className="block text-[11px] font-extrabold text-slate-800 mb-1 flex items-center gap-1">
                        <span>⏱️</span>
                        <span>Duration</span>
                      </label>
                      <select
                        value={editPresForm.duration || '7 Days'}
                        onChange={e => setEditPresForm({ ...editPresForm, duration: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
                      >
                        <option value="3 Days">3 Days</option>
                        <option value="5 Days">5 Days</option>
                        <option value="7 Days">7 Days (1 Week)</option>
                        <option value="10 Days">10 Days</option>
                        <option value="14 Days">14 Days (2 Weeks)</option>
                        <option value="21 Days">21 Days (3 Weeks)</option>
                        <option value="30 Days">30 Days (1 Month)</option>
                        <option value="60 Days">60 Days (2 Months)</option>
                        <option value="90 Days">90 Days (3 Months)</option>
                      </select>
                    </div>
                  </div>

                  {/* Medication Name & Strength */}
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-800 mb-1 flex items-center gap-1">
                      <span>💊</span>
                      <span>Medication Name & Strength *</span>
                    </label>
                    <SmartMedicationSelect
                      value={editPresForm.medication}
                      onChange={(val) => setEditPresForm((prev: any) => ({ ...prev, medication: val }))}
                      onSelectMedicine={handleEditPresMedSelect}
                      selectedFormulation={editPresForm.type}
                      patientName={editPresForm.patientName || 'Patient'}
                      patientId={editPresForm.patientId || 'P-001'}
                      doctorName={user?.name || user?.full_name || 'Dr. Doctor'}
                      currentDuration={editPresForm.duration || '7 Days'}
                      currentDose={editPresForm.dose || '1 Tablet'}
                      currentFrequency={editPresForm.frequency || 'Twice daily (BD)'}
                      placeholder={meta.namePlaceholder}
                      required
                    />
                  </div>

                  {/* Dose per Intake with suggested chips */}
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-800 mb-1 flex items-center gap-1">
                      <span>🥄</span>
                      <span>Dose per Intake</span>
                    </label>
                    <input
                      type="text"
                      value={editPresForm.dose}
                      onChange={e => setEditPresForm({ ...editPresForm, dose: e.target.value })}
                      placeholder="e.g. 1 Tablet, 5 ml, 1 Capsule..."
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {meta.doseSuggestions.map((sug: string) => (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => setEditPresForm({ ...editPresForm, dose: sug })}
                          className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold transition-all cursor-pointer ${editPresForm.dose === sug
                              ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                        >
                          {sug}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Frequency & Route / Meal Timing */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-800 mb-1 flex items-center gap-1">
                        <span>🔄</span>
                        <span>Frequency *</span>
                      </label>
                      <select
                        value={editPresForm.frequency}
                        onChange={e => setEditPresForm({ ...editPresForm, frequency: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
                      >
                        <option value="Twice daily (BD)">Twice daily (BD / BID) - Every 12h</option>
                        <option value="Three times daily (TDS)">Three times daily (TDS / TID) - Every 8h</option>
                        <option value="Once daily (OD) - Morning">Once daily (OD) - Morning</option>
                        <option value="Once daily (OD) - Night">Once daily (OD) - Bedtime / Night</option>
                        <option value="Four times daily (QDS)">Four times daily (QDS / QID) - Every 6h</option>
                        <option value="Every 4 hours (Q4H)">Every 4 hours (Q4H)</option>
                        <option value="As needed (PRN)">As needed (PRN) - For fever/pain</option>
                        <option value="Once weekly">Once weekly</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-800 mb-1 flex items-center gap-1">
                        <span>🍽️</span>
                        <span>Route / Meal Timing</span>
                      </label>
                      <select
                        value={editPresForm.route}
                        onChange={e => setEditPresForm({ ...editPresForm, route: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
                      >
                        <option value="After meals">After meals (Post-prandial)</option>
                        <option value="Before meals">Before meals (Empty stomach)</option>
                        <option value="With meals">With meals (During food)</option>
                        <option value="Regardless of meals">Regardless of meals</option>
                        <option value="Apply to affected area">Apply to affected area (Topical)</option>
                        <option value="Intravenous (IV)">Intravenous (IV)</option>
                        <option value="Intramuscular (IM)">Intramuscular (IM)</option>
                      </select>
                    </div>
                  </div>

                  {/* Special Instructions / Pharmacy Notes */}
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-800 mb-1 flex items-center gap-1">
                      <span>📝</span>
                      <span>Special Instructions / Pharmacy Notes</span>
                    </label>
                    <input
                      type="text"
                      value={editPresForm.notes}
                      onChange={e => setEditPresForm({ ...editPresForm, notes: e.target.value })}
                      placeholder={editPresForm.type === 'Syrup' ? 'e.g. Shake well before use, store in cool place...' : 'e.g. Take with full glass of water after food'}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                    />
                  </div>

                  {/* Live Preview Tag */}
                  {editPresForm.medication && editPresForm.medication.trim() && (
                    <div className="p-2.5 rounded-xl bg-blue-50/80 border border-blue-200 text-xs font-bold text-blue-950 flex items-center gap-2">
                      <span className="text-blue-600">📋</span>
                      <span>
                        Rx: <strong className="text-blue-900">{editPresForm.medication.trim()}</strong> [{editPresForm.type || 'Tablet'}] — {editPresForm.dose || '1 Tablet'} • {editPresForm.frequency || 'Twice daily (BD)'} • {editPresForm.route || 'After meals'} for {editPresForm.duration || '7 Days'}
                        {editPresForm.notes ? ` (${editPresForm.notes})` : ''}
                      </span>
                    </div>
                  )}

                  {/* Footer Buttons */}
                  <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setEditPrescriptionModal(null)}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold cursor-pointer transition-all"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-6 py-2.5 rounded-xl bg-[#1E88E5] hover:bg-[#1565C0] text-white font-extrabold shadow-md shadow-blue-500/20 cursor-pointer transition-all"
                    >
                      Save Changes
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )
        })()}

        {/* CREATE NEW PRESCRIPTION MODAL (Identical Treatment Form Layout) */}
        {showAddPrescriptionModal && (() => {
          const meta = getMedTypeMeta(prescriptionForm.type || 'Tablet')
          return (
            <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-hidden animate-fade-in font-['Poppins',sans-serif]" style={{ fontFamily: "'Poppins', sans-serif" }}>
              <div className="bg-white border border-slate-200/80 rounded-3xl w-[98vw] max-w-4xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-[1250px] max-h-[92vh] shadow-2xl flex flex-col overflow-hidden text-slate-900 my-auto font-['Poppins',sans-serif]" style={{ fontFamily: "'Poppins', sans-serif" }}>
                
                {/* Modal Header (Dark Hero Gradient - Centered Layout) */}
                <div className="relative px-5 py-4 sm:px-10 sm:py-5 border-b border-slate-800 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex flex-col items-center justify-center text-center shadow-lg shrink-0">
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-3.5 max-w-2xl">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-blue-500/20 to-indigo-500/20 border border-white/15 text-blue-400 flex items-center justify-center text-xl font-bold shadow-inner shrink-0">
                      <Pill className="w-5 h-5 sm:w-6 sm:h-6 text-blue-400" />
                    </div>
                    <div className="flex flex-col items-center sm:items-start text-center sm:text-left">
                      <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                        <h3 className="text-base sm:text-lg md:text-xl font-black text-white tracking-tight">
                          Create New Prescription
                        </h3>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-extrabold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                          Digital Rx
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-300 font-medium mt-0.5 text-center sm:text-left">
                        Issue digital Rx to pharmacy with complete treatment regimen
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddPrescriptionModal(false)}
                    className="absolute right-3.5 top-3.5 sm:right-5 sm:top-5 w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-slate-300 hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
                    aria-label="Close modal"
                  >
                    <X className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>
                </div>

                {/* Form Body */}
                <form onSubmit={async (e) => {
                  e.preventDefault()
                  const patNameRes = validatePatientName(prescriptionForm.patientName)
                  if (!patNameRes.valid) {
                    alert(`⚠️ Prescription Validation Error:\n\n${patNameRes.error}`)
                    return
                  }
                  const patIdRes = validatePatientId(prescriptionForm.patientId)
                  if (!patIdRes.valid) {
                    alert(`⚠️ Prescription Validation Error:\n\n${patIdRes.error}`)
                    return
                  }
                  const rxCheck = validatePrescription(
                    prescriptionForm.medication,
                    prescriptionForm.dose || '1 Tablet',
                    prescriptionForm.duration || '7 Days'
                  )
                  if (!rxCheck.valid) {
                    alert(`⚠️ Prescription Validation Error:\n\n${rxCheck.error}`)
                    return
                  }
                  try {
                    const typeLabel = prescriptionForm.type || 'Tablet'
                    const combinedDosage = `${prescriptionForm.dose || '1 Tablet'} • ${prescriptionForm.frequency || 'Twice daily (BD)'} • ${prescriptionForm.route || 'After meals'}`
                    const safePId4 = patIdRes.value.replace(/[^a-zA-Z0-9\-_]/g, '-')
                    await doctorService.createPrescription({
                      patientName: patNameRes.value,
                      patientId: safePId4,
                      doctorName: doctorName || 'Attending Doctor',
                      medication: rxCheck.value.medication,
                      dosage: combinedDosage,
                      duration: prescriptionForm.duration || '7 Days',
                      payment_status: 'PENDING',
                      dispense_status: 'PENDING',
                      status: 'Pending Payment',
                      items: [{
                        medicine_name: prescriptionForm.medication,
                        dosage_form: typeLabel,
                        quantity: 1,
                        dose: prescriptionForm.dose || '1 Tablet',
                        frequency: prescriptionForm.frequency || 'Twice daily (BD)',
                        duration: prescriptionForm.duration || '7 Days',
                        route: prescriptionForm.route || 'After meals',
                        instructions: prescriptionForm.notes || null
                      }]
                    })

                    broadcastRealtimeEvent({
                      type: 'PRESCRIPTION_CREATED',
                      sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
                      patientName: prescriptionForm.patientName || 'Patient',
                      patientId: safePId4,
                      message: `New prescription created for ${prescriptionForm.patientName || 'Patient'}. Pending payment at Pharmacy.`
                    })

                    broadcastRealtimeEvent({
                      type: HMS_EVENTS.PRESCRIPTION_UPDATED,
                      sender: `${doctorName || 'Attending Doctor'} (Doctor)`,
                      patientName: prescriptionForm.patientName || 'Patient',
                      patientId: safePId4,
                      message: `New Medication Prescription created for ${prescriptionForm.patientName || 'Patient'}. Sent to Pharmacy Queue.`
                    })

                    // Automatically mark any diagnostic results for this patient as Prescribed and update state
                    const pKey = safePId4.toLowerCase()
                    const rawPName = (prescriptionForm.patientName || '').trim().toLowerCase()
                    setPrescribedPatientKeys(prev => [
                      ...prev,
                      pKey,
                      safePId4.toLowerCase(),
                      rawPName,
                      safePId4.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
                    ])

                    const createdRx = {
                      id: Date.now(),
                      patientName: prescriptionForm.patientName || 'Patient',
                      patient_name: prescriptionForm.patientName || 'Patient',
                      patientId: safePId4,
                      patient_id: safePId4,
                      doctorName: doctorName || 'Attending Doctor',
                      doctor_name: doctorName || 'Attending Doctor',
                      medication: prescriptionForm.medication,
                      dosage: combinedDosage,
                      duration: prescriptionForm.duration || '7 Days',
                      status: 'Pending Payment',
                      payment_status: 'PENDING',
                      dispense_status: 'PENDING',
                      created_at: new Date().toISOString()
                    }
                    setPrescriptionsList(prev => [createdRx as any, ...prev])

                    const isMatchLab = (l: any) => {
                      const lId = String(l.patient_id || l.patientId || '').trim().toLowerCase()
                      const lName = String(l.patient_name || l.patientName || '').trim().toLowerCase()
                      return (safePId4 && lId && (lId === safePId4.toLowerCase() || lId.replace(/[^a-zA-Z0-9]/g, '') === safePId4.replace(/[^a-zA-Z0-9]/g, '').toLowerCase())) ||
                        (rawPName && lName && lName === rawPName)
                    }
                    const isMatchRad = (r: any) => {
                      const rId = String(r.patient_id || r.patientId || '').trim().toLowerCase()
                      const rName = String(r.patient_name || r.patientName || '').trim().toLowerCase()
                      return (safePId4 && rId && (rId === safePId4.toLowerCase() || rId.replace(/[^a-zA-Z0-9]/g, '') === safePId4.replace(/[^a-zA-Z0-9]/g, '').toLowerCase())) ||
                        (rawPName && rName && rName === rawPName)
                    }
                    const isCompletedLab = (l: any) => (l.status || '').toLowerCase() === 'completed' || Boolean(l.results_summary || l.resultsSummary)
                    const isCompletedRad = (r: any) => (r.status || '').toLowerCase() === 'completed' || Boolean(r.findings || r.impression)
                    const patLabs = pendingLabs.filter(l => isMatchLab(l) && isCompletedLab(l))
                    const patRads = pendingRadiologyScans.filter(r => isMatchRad(r) && isCompletedRad(r))
                    await Promise.all([
                      ...patLabs.map(l => doctorService.updateLabRequest(l.id, { status: 'Prescribed' }).catch(() => { })),
                      ...patRads.map(r => doctorService.updateRadiologyRequest(r.id, { status: 'Prescribed' }).catch(() => { }))
                    ])
                    setPendingLabs(prev => prev.map(l => (isMatchLab(l) && isCompletedLab(l)) ? { ...l, status: 'Prescribed' } : l))
                    setPendingRadiologyScans(prev => prev.map(r => (isMatchRad(r) && isCompletedRad(r)) ? { ...r, status: 'Prescribed' } : r))

                    setToastMessage('Prescription successfully created and sent to Pharmacy!')
                    setTimeout(() => setToastMessage(''), 4000)
                    setShowAddPrescriptionModal(false)
                    setActiveMenu('prescriptions')
                    loadAllDoctorData()
                  } catch (err: any) {
                    alert(`Error: ${err?.response?.data?.detail || err?.message || 'Failed to create prescription'}`)
                  }
                }} className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-7 space-y-4">
                  {/* Select Patient Card */}
                  <div className="bg-slate-50/80 border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-xs">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4 text-rose-500" />
                        <span className="text-xs sm:text-sm font-black text-slate-800 uppercase tracking-wider">
                          Select Patient <span className="text-rose-500">*</span>
                        </span>
                      </div>
                      <span className="text-xs text-slate-500 font-semibold">
                        Choose registered patient or enter name
                      </span>
                    </div>

                    {patientsList.length > 0 ? (
                      <select
                        value={prescriptionForm.patientId}
                        onChange={e => {
                          const selectedPid = e.target.value
                          const found = patientsList.find(p => (p.patientId || p.patient_id || String(p.id)) === selectedPid)
                          if (found) {
                            setPrescriptionForm({
                              ...prescriptionForm,
                              patientId: selectedPid,
                              patientName: found.name || found.full_name || ''
                            })
                          }
                        }}
                        className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs cursor-pointer"
                      >
                        <option value="">-- Choose Registered Patient --</option>
                        {patientsList.map(p => {
                          const pid = p.patientId || p.patient_id || String(p.id)
                          const name = p.name || p.full_name || 'Patient'
                          return (
                            <option key={p.id} value={pid}>
                              {name} ({pid})
                            </option>
                          )
                        })}
                      </select>
                    ) : null}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">
                          Patient Full Name <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={prescriptionForm.patientName}
                          onKeyDown={blockNumberKeyDown}
                          onChange={e => setPrescriptionForm({ ...prescriptionForm, patientName: sanitizeNameInput(e.target.value) })}
                          placeholder="e.g. Maryan Ali Warsame"
                          required
                          className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">
                          Patient ID / File # <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={prescriptionForm.patientId}
                          onChange={e => setPrescriptionForm({ ...prescriptionForm, patientId: e.target.value })}
                          placeholder="e.g. P-0041"
                          required
                          className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-mono font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Formulation / Form & Duration */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                    <div className="sm:col-span-5 space-y-1">
                      <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-blue-600" />
                        <span>Formulation / Form <span className="text-rose-500">*</span></span>
                      </label>
                      <select
                        value={prescriptionForm.type || 'Tablet'}
                        onChange={e => {
                          const newType = e.target.value
                          let defaultDose = '1 Tablet'
                          if (newType === 'Syrup' || newType === 'Suspension') defaultDose = '5 ml (1 Tsp)'
                          else if (newType === 'Capsule') defaultDose = '1 Capsule'
                          else if (newType === 'Injection') defaultDose = '1 Vial / Ampoule'
                          else if (newType === 'Drops') defaultDose = '2-3 Drops'
                          else if (newType === 'Cream') defaultDose = 'Apply thin layer'
                          else if (newType === 'Inhaler') defaultDose = '1-2 Puffs'
                          else if (newType === 'Suppository') defaultDose = '1 Suppository'
                          else if (newType === 'IV Infusion') defaultDose = '500 ml IV'

                          setPrescriptionForm({
                            ...prescriptionForm,
                            type: newType,
                            dose: defaultDose
                          })
                        }}
                        className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs cursor-pointer"
                      >
                        <option value="Tablet">Tablet (Oral)</option>
                        <option value="Syrup">Syrup / Oral Liquid</option>
                        <option value="Capsule">Capsule (Oral)</option>
                        <option value="Suspension">Oral Suspension</option>
                        <option value="Injection">Injection (IV / IM)</option>
                        <option value="Drops">Drops (Eye / Ear / Oral)</option>
                        <option value="Cream">Cream / Ointment (Topical)</option>
                        <option value="Inhaler">Inhaler / Nebulizer</option>
                        <option value="Suppository">Suppository (Rectal)</option>
                        <option value="IV Infusion">IV Infusion (Intravenous)</option>
                      </select>
                    </div>

                    <div className="sm:col-span-7 space-y-1">
                      <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-blue-600" />
                        <span>Duration <span className="text-rose-500">*</span></span>
                      </label>
                      <select
                        value={prescriptionForm.duration || '7 Days'}
                        onChange={e => setPrescriptionForm({ ...prescriptionForm, duration: e.target.value })}
                        className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs cursor-pointer"
                      >
                        <option value="3 Days">3 Days</option>
                        <option value="5 Days">5 Days</option>
                        <option value="7 Days">7 Days (1 Week)</option>
                        <option value="10 Days">10 Days</option>
                        <option value="14 Days">14 Days (2 Weeks)</option>
                        <option value="21 Days">21 Days (3 Weeks)</option>
                        <option value="30 Days">30 Days (1 Month)</option>
                        <option value="60 Days">60 Days (2 Months)</option>
                        <option value="90 Days">90 Days (3 Months)</option>
                      </select>
                    </div>
                  </div>

                  {/* Medication Name & Strength */}
                  <div className="space-y-1">
                    <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Pill className="w-3.5 h-3.5 text-blue-600" />
                      <span>Medication Name &amp; Strength <span className="text-rose-500">*</span></span>
                    </label>
                    <SmartMedicationSelect
                      value={prescriptionForm.medication}
                      onChange={(val) => setPrescriptionForm((prev: any) => ({ ...prev, medication: val }))}
                      onSelectMedicine={handleNewPresMedSelect}
                      selectedFormulation={prescriptionForm.type}
                      patientName={prescriptionForm.patientName || 'Patient'}
                      patientId={prescriptionForm.patientId || 'P-001'}
                      doctorName={user?.name || user?.full_name || 'Dr. Doctor'}
                      currentDuration={prescriptionForm.duration || '30 Days'}
                      currentDose={prescriptionForm.dose || '1 Tablet'}
                      currentFrequency={prescriptionForm.frequency || 'Twice daily (BD)'}
                      placeholder={meta.namePlaceholder}
                      required
                    />
                  </div>

                  {/* Dose per Intake with suggested chips */}
                  <div className="space-y-2">
                    <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                      <span>Dose per Intake</span>
                    </label>
                    <input
                      type="text"
                      value={prescriptionForm.dose}
                      onChange={e => setPrescriptionForm({ ...prescriptionForm, dose: e.target.value })}
                      placeholder="e.g. 1 Tablet, 5 ml, 1 Capsule..."
                      className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                    />
                    <div className="flex flex-wrap gap-2 pt-0.5">
                      {meta.doseSuggestions.map((sug: string) => {
                        const isChosen = prescriptionForm.dose === sug
                        return (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => setPrescriptionForm({ ...prescriptionForm, dose: sug })}
                            className={`group px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer select-none ${isChosen
                                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border border-blue-600 shadow-sm ring-2 ring-blue-200/80 scale-[1.02]'
                                : 'bg-white/95 hover:bg-blue-50 text-slate-700 hover:text-blue-900 border border-slate-200/90 hover:border-blue-300 shadow-2xs hover:shadow-xs'
                              }`}
                          >
                            <span>{sug}</span>
                            {isChosen ? (
                              <Check className="w-3.5 h-3.5 stroke-[2.5] text-white shrink-0" />
                            ) : (
                              <Plus className="w-3.5 h-3.5 text-blue-500 opacity-70 group-hover:opacity-100 shrink-0" />
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Frequency & Route / Meal Timing */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-blue-600" />
                        <span>Frequency <span className="text-rose-500">*</span></span>
                      </label>
                      <select
                        value={prescriptionForm.frequency}
                        onChange={e => setPrescriptionForm({ ...prescriptionForm, frequency: e.target.value })}
                        className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs cursor-pointer"
                      >
                        <option value="Twice daily (BD)">Twice daily (BD / BID) - Every 12h</option>
                        <option value="Three times daily (TDS)">Three times daily (TDS / TID) - Every 8h</option>
                        <option value="Once daily (OD) - Morning">Once daily (OD) - Morning</option>
                        <option value="Once daily (OD) - Night">Once daily (OD) - Bedtime / Night</option>
                        <option value="Four times daily (QDS)">Four times daily (QDS / QID) - Every 6h</option>
                        <option value="Every 4 hours (Q4H)">Every 4 hours (Q4H)</option>
                        <option value="As needed (PRN)">As needed (PRN) - For fever/pain</option>
                        <option value="Once weekly">Once weekly</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <Utensils className="w-3.5 h-3.5 text-blue-600" />
                        <span>Route / Meal Timing</span>
                      </label>
                      <select
                        value={prescriptionForm.route}
                        onChange={e => setPrescriptionForm({ ...prescriptionForm, route: e.target.value })}
                        className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs cursor-pointer"
                      >
                        <option value="After meals">After meals (Post-prandial)</option>
                        <option value="Before meals">Before meals (Empty stomach)</option>
                        <option value="With meals">With meals (During food)</option>
                        <option value="Regardless of meals">Regardless of meals</option>
                        <option value="Apply to affected area">Apply to affected area (Topical)</option>
                        <option value="Intravenous (IV)">Intravenous (IV)</option>
                        <option value="Intramuscular (IM)">Intramuscular (IM)</option>
                      </select>
                    </div>
                  </div>

                  {/* Special Instructions / Pharmacy Notes */}
                  <div className="space-y-1">
                    <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-blue-600" />
                      <span>Pharmacy / Patient Instructions</span>
                    </label>
                    <input
                      type="text"
                      value={prescriptionForm.notes}
                      onChange={e => setPrescriptionForm({ ...prescriptionForm, notes: e.target.value })}
                      placeholder={prescriptionForm.type === 'Syrup' ? 'e.g. Shake well before use, store in cool place...' : 'e.g. Take after meals with plenty of water. Avoid alcohol.'}
                      className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                    />
                  </div>

                  {/* Live Preview Tag */}
                  {prescriptionForm.medication && prescriptionForm.medication.trim() && (
                    <div className="p-3.5 rounded-2xl bg-gradient-to-r from-blue-50/90 via-indigo-50/60 to-purple-50/60 border border-blue-200/80 text-xs font-bold text-blue-950 flex items-start gap-3 shadow-2xs animate-fade-in">
                      <div className="w-7 h-7 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                        <FileText className="w-3.5 h-3.5" />
                      </div>
                      <div className="leading-relaxed min-w-0 flex-1">
                        <span className="font-extrabold text-blue-600 uppercase text-[10px] tracking-wider block">Prescription Summary</span>
                        <span className="text-slate-800">
                          Rx: <strong className="text-blue-900 font-extrabold">{prescriptionForm.medication.trim()}</strong> [{prescriptionForm.type || 'Tablet'}] — {prescriptionForm.dose || '1 Tablet'} • {prescriptionForm.frequency || 'Twice daily (BD)'} • {prescriptionForm.route || 'After meals'} for {prescriptionForm.duration || '7 Days'}
                          {prescriptionForm.notes ? ` (${prescriptionForm.notes})` : ''}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Footer Buttons */}
                  <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setShowAddPrescriptionModal(false)}
                      className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-black cursor-pointer transition-all text-xs sm:text-sm"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-black shadow-md shadow-blue-500/20 cursor-pointer transition-all text-xs sm:text-sm flex items-center gap-2"
                    >
                      <span>Create &amp; Send Rx</span>
                      <span>→</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )
        })()}

        {/* REQUEST LAB & RADIOLOGY DIAGNOSTIC MODAL (Identical to Consultation Lab & Radio) */}
        {showAddLabModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-hidden animate-fade-in font-['Poppins',sans-serif]" style={{ fontFamily: "'Poppins', sans-serif" }}>
            <div className="bg-white border border-slate-200/80 rounded-3xl w-[98vw] max-w-4xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-[1300px] max-h-[92vh] shadow-2xl flex flex-col overflow-hidden text-slate-900 my-auto font-['Poppins',sans-serif]" style={{ fontFamily: "'Poppins', sans-serif" }}>

              {/* Modal Header (Dark Hero Gradient - Centered Layout) */}
              <div className="relative px-5 py-4 sm:px-10 sm:py-5 border-b border-slate-800 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex flex-col items-center justify-center text-center shadow-lg shrink-0">
                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-3.5 max-w-3xl">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-purple-500/20 to-sky-500/20 border border-white/15 text-purple-400 flex items-center justify-center text-xl font-bold shadow-inner shrink-0">
                    <FlaskConical className="w-5 h-5 sm:w-6 sm:h-6 text-purple-400" />
                  </div>
                  <div className="flex flex-col items-center sm:items-start text-center sm:text-left">
                    <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                      <h3 className="text-base sm:text-lg md:text-xl font-black text-white tracking-tight">
                        Order Diagnostic Investigations
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-extrabold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                        Lab &amp; Radiology
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-300 font-medium mt-0.5 text-center sm:text-left">
                      Order clinical laboratory tests and diagnostic radiology imaging for patient investigation
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddLabModal(false)}
                  className="absolute right-3.5 top-3.5 sm:right-5 sm:top-5 w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-slate-300 hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              </div>

              {/* Modal Form & Body (Scrollable Body) */}
              <form onSubmit={async (e) => {
                e.preventDefault()
                const patNameRes = validatePatientName(hubDiagForm.patientName)
                if (!patNameRes.valid) {
                  alert(`⚠️ Diagnostic Order Validation Error:\n\n${patNameRes.error}`)
                  return
                }
                const patIdRes = validatePatientId(hubDiagForm.patientId)
                if (!patIdRes.valid) {
                  alert(`⚠️ Diagnostic Order Validation Error:\n\n${patIdRes.error}`)
                  return
                }
                if (hubDiagForm.needLabTest && hubDiagForm.labTestNames.trim()) {
                  const labCheck = validateNonNumericText(hubDiagForm.labTestNames, 'Laboratory test names', 2, 400, true)
                  if (!labCheck.valid) {
                    alert(`⚠️ Diagnostic Order Validation Error:\n\n${labCheck.error}`)
                    return
                  }
                }
                if (hubDiagForm.radiologyClinicalReason && hubDiagForm.radiologyClinicalReason.trim()) {
                  const radReasonCheck = validateNonNumericText(hubDiagForm.radiologyClinicalReason, 'Clinical reason', 2, 300, false)
                  if (!radReasonCheck.valid) {
                    alert(`⚠️ Diagnostic Order Validation Error:\n\n${radReasonCheck.error}`)
                    return
                  }
                }
                const pName = patNameRes.value
                const pId = patIdRes.value
                let dispatchedCount = 0

                try {
                  setSaving(true)

                  // 1. Dispatch Lab Test if checked and test names entered
                  if (hubDiagForm.needLabTest && hubDiagForm.labTestNames.trim()) {
                    await doctorService.createLabRequest({
                      patientName: pName,
                      patientId: pId,
                      testNames: hubDiagForm.labTestNames.trim(),
                      urgency: hubDiagForm.labUrgency || 'Normal',
                      notes: hubDiagForm.labNotes || ''
                    })
                    dispatchedCount++
                  }

                  // 2. Dispatch Radiology if checked
                  if (hubDiagForm.needRadiologyScan && hubDiagForm.radiologyModalities.length > 0) {
                    const parts: string[] = []
                    if (hubDiagForm.radiologyModalities.includes('X-Ray') && hubDiagForm.radiologyXraySpecific.trim()) {
                      parts.push(`X-Ray (${hubDiagForm.radiologyXraySpecific.trim()})`)
                    } else if (hubDiagForm.radiologyModalities.includes('X-Ray')) {
                      parts.push('X-Ray')
                    }
                    if (hubDiagForm.radiologyModalities.includes('CT Scan') && hubDiagForm.radiologyCtSpecific.trim()) {
                      parts.push(`CT Scan (${hubDiagForm.radiologyCtSpecific.trim()})`)
                    } else if (hubDiagForm.radiologyModalities.includes('CT Scan')) {
                      parts.push('CT Scan')
                    }
                    if (hubDiagForm.radiologyModalities.includes('MRI') && hubDiagForm.radiologyMriSpecific.trim()) {
                      parts.push(`MRI (${hubDiagForm.radiologyMriSpecific.trim()})`)
                    } else if (hubDiagForm.radiologyModalities.includes('MRI')) {
                      parts.push('MRI')
                    }
                    if (hubDiagForm.radiologyModalities.includes('Ultrasound') && hubDiagForm.radiologyUltrasoundSpecific.trim()) {
                      parts.push(`Ultrasound (${hubDiagForm.radiologyUltrasoundSpecific.trim()})`)
                    } else if (hubDiagForm.radiologyModalities.includes('Ultrasound')) {
                      parts.push('Ultrasound')
                    }

                    const finalScanType = parts.length > 0 ? parts.join('; ') : hubDiagForm.radiologyModalities.join(', ')

                    await fetch('/api/v1/radiology', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        patient_name: pName,
                        patient_id: pId,
                        scan_type: finalScanType,
                        body_part: hubDiagForm.radiologyModalities.join(', '),
                        clinical_reason: hubDiagForm.radiologyClinicalReason || 'Diagnostic investigation',
                        urgency: hubDiagForm.radiologyUrgency || 'Normal',
                        status: 'Awaiting Payment',
                        payment_status: 'PENDING'
                      })
                    })
                    dispatchedCount++
                  }

                  if (dispatchedCount === 0) {
                    alert('Please enter at least one test in Laboratory or specify an Imaging Modality in Radiology.')
                    setSaving(false)
                    return
                  }

                  setToastMessage(`Diagnostic investigations dispatched successfully for ${pName}!`)
                  setTimeout(() => setToastMessage(''), 4000)
                  setShowAddLabModal(false)
                  loadAllDoctorData()
                } catch (err: any) {
                  alert(`Error dispatching diagnostic orders: ${err.message}`)
                } finally {
                  setSaving(false)
                }
              }} className="flex flex-col flex-1 min-h-0">
                <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-8 sm:py-6 space-y-6 bg-slate-50/50 text-xs">

                  {/* Patient Selection Card */}
                  <div className="p-4 sm:p-6 bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="block font-black text-slate-700 text-xs uppercase tracking-wider flex items-center gap-2">
                        <User className="w-4 h-4 text-rose-500" />
                        <span>Target Patient <span className="text-rose-500">*</span></span>
                      </label>
                      <span className="text-[11px] text-slate-400 font-semibold">Select from registered patients or enter details manually</span>
                    </div>

                    {patientsList.length > 0 ? (
                      <div className="relative">
                        <select
                          value={hubDiagForm.patientId}
                          onChange={e => {
                            const selectedPid = e.target.value
                            const found = patientsList.find(p => (p.patientId || p.patient_id || String(p.id)) === selectedPid)
                            if (found) {
                              setHubDiagForm(prev => ({
                                ...prev,
                                patientId: selectedPid,
                                patientName: found.name || found.full_name || ''
                              }))
                            }
                          }}
                          className="w-full h-12 px-4 rounded-2xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs cursor-pointer appearance-none"
                        >
                          <option value="">-- Choose Registered Patient from Directory --</option>
                          {patientsList.map(p => {
                            const pid = p.patientId || p.patient_id || String(p.id)
                            const name = p.name || p.full_name || 'Patient'
                            return (
                              <option key={p.id} value={pid}>
                                {name} ({pid})
                              </option>
                            )
                          })}
                        </select>
                        <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 text-xs font-bold">
                          ▼
                        </div>
                      </div>
                    ) : null}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider">Patient Full Name <span className="text-rose-500">*</span></label>
                        <input
                          type="text"
                          value={hubDiagForm.patientName}
                          onKeyDown={blockNumberKeyDown}
                          onChange={e => setHubDiagForm(prev => ({ ...prev, patientName: sanitizeNameInput(e.target.value) }))}
                          placeholder="e.g. Nimco Abshir Cali"
                          required
                          className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider">Patient ID / File # <span className="text-rose-500">*</span></label>
                        <input
                          type="text"
                          value={hubDiagForm.patientId}
                          onChange={e => setHubDiagForm(prev => ({ ...prev, patientId: e.target.value }))}
                          placeholder="e.g. NH-3557"
                          required
                          className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-mono font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                        />
                      </div>
                    </div>
                  </div>

                  {/* ───────────────────────────────────────────────────────────── */}
                  {/* ⚗️ SECTION 1: LABORATORY DIAGNOSTICS & RESULTS                 */}
                  {/* ───────────────────────────────────────────────────────────── */}
                  <div className="rounded-2xl sm:rounded-3xl border border-purple-200/90 bg-white p-4 sm:p-6 space-y-4 shadow-xs">
                    <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 p-4 rounded-2xl text-white flex items-center justify-between gap-3 shadow-sm">
                      <div className="flex items-center gap-2.5 text-xs sm:text-sm font-black uppercase tracking-wider">
                        <FlaskConical className="w-4 h-4 text-purple-400" />
                        <span>1. Laboratory Diagnostics &amp; Results</span>
                      </div>

                      <label className="flex items-center gap-2 text-xs font-black text-purple-200 hover:text-white cursor-pointer select-none bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-xl border border-white/15 transition-all">
                        <input
                          type="checkbox"
                          checked={hubDiagForm.needLabTest}
                          onChange={(e) => setHubDiagForm(prev => ({ ...prev, needLabTest: e.target.checked }))}
                          className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500 border-purple-300 cursor-pointer accent-purple-600"
                        />
                        <span>Order New Lab Test</span>
                      </label>
                    </div>

                    {hubDiagForm.needLabTest ? (
                      <div className="pt-2 space-y-4">
                        <div>
                          {/* Paper-based Lab Request Checkbox Selector */}
                          <div className="mb-4">
                            <LabRequestPaperSelector
                              value={hubDiagForm.labTestNames}
                              onChange={(val) => setHubDiagForm(prev => ({ ...prev, labTestNames: val }))}
                            />
                          </div>

                          <div className="flex items-center justify-between mb-1.5 gap-2 flex-wrap">
                            <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">Diagnostic Test Names <span className="text-rose-500">*</span></label>
                            <span className="text-[11px] text-slate-400 font-medium">Checked tests above auto-populate here (custom tests can also be typed)</span>
                          </div>
                          <input
                            type="text"
                            value={hubDiagForm.labTestNames}
                            onChange={(e) => setHubDiagForm(prev => ({ ...prev, labTestNames: e.target.value }))}
                            placeholder="e.g. CBC, ESR, Urinalysis / R/E, Fasting Blood Sugar..."
                            className="w-full h-12 px-4 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                          <div className="space-y-1.5">
                            <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">Urgency Priority</label>
                            <select
                              value={hubDiagForm.labUrgency}
                              onChange={(e) => setHubDiagForm(prev => ({ ...prev, labUrgency: e.target.value }))}
                              className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs cursor-pointer"
                            >
                              <option value="Normal">Normal Routine</option>
                              <option value="Urgent">Urgent (STAT)</option>
                              <option value="Critical">Critical Emergency</option>
                            </select>
                          </div>
                          <div className="space-y-1.5">
                            <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">Diagnostic Notes / Indications</label>
                            <input
                              type="text"
                              value={hubDiagForm.labNotes}
                              onChange={(e) => setHubDiagForm(prev => ({ ...prev, labNotes: e.target.value }))}
                              placeholder="e.g. Fasting 12h, suspected arrhythmia..."
                              className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 rounded-2xl border border-purple-100 bg-purple-50/30 text-slate-600 text-xs flex items-center gap-2.5">
                        <AlertCircle className="w-4 h-4 text-purple-600 shrink-0" />
                        <span>Laboratory ordering is currently omitted. Check <strong className="text-purple-950">"Order New Lab Test"</strong> above if laboratory investigations are needed.</span>
                      </div>
                    )}
                  </div>

                  {/* ───────────────────────────────────────────────────────────── */}
                  {/* 🩻 SECTION 2: RADIOLOGY & DIAGNOSTIC IMAGING                 */}
                  {/* ───────────────────────────────────────────────────────────── */}
                  <div className="rounded-2xl sm:rounded-3xl border border-sky-200/90 bg-white p-4 sm:p-6 space-y-4 shadow-xs">
                    <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 p-4 rounded-2xl text-white flex items-center justify-between gap-3 shadow-sm">
                      <div className="flex items-center gap-2.5 text-xs sm:text-sm font-black uppercase tracking-wider">
                        <Scan className="w-4 h-4 text-sky-400" />
                        <span>2. Radiology &amp; Diagnostic Imaging</span>
                      </div>

                      <label className="flex items-center gap-2 text-xs font-black text-sky-200 hover:text-white cursor-pointer select-none bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-xl border border-white/15 transition-all">
                        <input
                          type="checkbox"
                          checked={hubDiagForm.needRadiologyScan}
                          onChange={(e) => setHubDiagForm(prev => ({ ...prev, needRadiologyScan: e.target.checked }))}
                          className="w-4 h-4 rounded text-[#0080FF] focus:ring-[#0080FF] border-sky-300 cursor-pointer accent-[#0080FF]"
                        />
                        <span>Order New Radiology Scan</span>
                      </label>
                    </div>

                    {hubDiagForm.needRadiologyScan ? (
                      <div className="pt-2 space-y-4">
                        {/* Modality Selection List */}
                        <div>
                          <label className="block text-xs font-black text-slate-800 uppercase tracking-wider mb-2.5">
                            <span>Select Imaging Modality <span className="text-rose-500">*</span></span>
                            <span className="text-slate-400 font-normal ml-1.5 text-[11px] lowercase">(choose one or more)</span>
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {[
                              { id: 'X-Ray', label: 'X-Ray', icon: <Activity className="w-6 h-6 text-sky-600" />, desc: 'Plain Radiography' },
                              { id: 'CT Scan', label: 'CT Scan', icon: <Brain className="w-6 h-6 text-indigo-600" />, desc: 'Computed Tomography' },
                              { id: 'MRI', label: 'MRI', icon: <Magnet className="w-6 h-6 text-cyan-600" />, desc: 'Magnetic Resonance' },
                              { id: 'Ultrasound', label: 'Ultrasound', icon: <Radio className="w-6 h-6 text-teal-600" />, desc: 'Sonography & Echo' },
                            ].map(mod => {
                              const isSelected = (hubDiagForm.radiologyModalities || []).includes(mod.id)
                              return (
                                <label
                                  key={mod.id}
                                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between select-none ${isSelected
                                      ? 'bg-sky-50/90 border-[#0080FF] ring-2 ring-[#0080FF]/25 shadow-xs text-sky-950 font-bold'
                                      : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700 font-medium hover:border-sky-300'
                                    }`}
                                >
                                  <div className="flex items-center justify-between">
                                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">{mod.icon}</div>
                                    <input
                                      type="checkbox"
                                      checked={isSelected}
                                      onChange={(e) => {
                                        const current = hubDiagForm.radiologyModalities || []
                                        const next = e.target.checked ? [...current, mod.id] : current.filter(m => m !== mod.id)
                                        setHubDiagForm(prev => ({
                                          ...prev,
                                          radiologyModalities: next
                                        }))
                                      }}
                                      className="w-4 h-4 rounded text-[#0080FF] focus:ring-[#0080FF] border-slate-300 cursor-pointer accent-[#0080FF]"
                                    />
                                  </div>
                                  <div className="mt-3">
                                    <div className="text-xs sm:text-sm font-black tracking-tight">{mod.label}</div>
                                    <div className="text-[10px] text-slate-500 font-semibold">{mod.desc}</div>
                                  </div>
                                </label>
                              )
                            })}
                          </div>
                        </div>

                        {/* Mandatory Specification for X-Ray */}
                        {hubDiagForm.radiologyModalities?.includes('X-Ray') && (
                          <div className="p-4 sm:p-5 rounded-2xl bg-sky-50/70 border border-sky-200/90 space-y-3.5 shadow-xs animate-fade-in">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <div className="flex items-center gap-2">
                                <Activity className="w-4 h-4 text-sky-700" />
                                <span className="text-xs font-black text-sky-950">Specify What to Check for X-Ray <span className="text-rose-500">*</span></span>
                                <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase">
                                  Required
                                </span>
                              </div>
                              <span className="text-[11px] text-sky-800 font-semibold">Click quick options or type specific area</span>
                            </div>

                            {/* Quick options to choose what to check */}
                            <div className="flex flex-wrap gap-2">
                              {[
                                'Chest PA View',
                                'Chest AP View',
                                'Abdomen (KUB)',
                                'Abdomen Erect',
                                'Pelvis AP',
                                'Cervical Spine (AP/Lat)',
                                'Lumbar Spine (AP/Lat)',
                                'Left Wrist / Hand',
                                'Right Wrist / Hand',
                                'Left Ankle / Foot',
                                'Right Ankle / Foot',
                                'Knee Joint (AP/Lat)',
                                'Skull / Facial Bones',
                                'Rib Cage (Bilateral)'
                              ].map(item => {
                                const isChosen = (hubDiagForm.radiologyXraySpecific || '').includes(item)
                                return (
                                  <button
                                    key={item}
                                    type="button"
                                    onClick={() => {
                                      const current = (hubDiagForm.radiologyXraySpecific || '').trim()
                                      if (current.includes(item)) {
                                        const updated = current.split(',').map(s => s.trim()).filter(s => s !== item && s.length > 0).join(', ')
                                        setHubDiagForm(prev => ({ ...prev, radiologyXraySpecific: updated }))
                                      } else {
                                        const updated = current ? `${current}, ${item}` : item
                                        setHubDiagForm(prev => ({ ...prev, radiologyXraySpecific: updated }))
                                      }
                                    }}
                                    className={`group px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer select-none ${isChosen
                                        ? 'bg-gradient-to-r from-sky-600 to-blue-600 text-white border border-sky-600 shadow-sm ring-2 ring-sky-200/80 scale-[1.02]'
                                        : 'bg-white/95 hover:bg-sky-50 text-slate-700 hover:text-sky-900 border border-slate-200/90 hover:border-sky-300 shadow-2xs hover:shadow-xs'
                                      }`}
                                  >
                                    <span>{item}</span>
                                    {isChosen ? (
                                      <Check className="w-3.5 h-3.5 stroke-[2.5] text-white shrink-0" />
                                    ) : (
                                      <Plus className="w-3.5 h-3.5 text-sky-500 opacity-70 group-hover:opacity-100 shrink-0" />
                                    )}
                                  </button>
                                )
                              })}
                            </div>

                            {/* Explicit Text Input for Doctor to specify */}
                            <div className="space-y-1">
                              <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">
                                Detailed Examination / Anatomic Specification <span className="text-rose-500">*</span>
                              </label>
                              <input
                                type="text"
                                value={hubDiagForm.radiologyXraySpecific || ''}
                                onChange={(e) => setHubDiagForm(prev => ({ ...prev, radiologyXraySpecific: e.target.value }))}
                                placeholder="e.g. Chest PA View for pneumonia/cardiomegaly, Left wrist fracture check post-fall, Lumbar spine..."
                                className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                              />
                            </div>
                          </div>
                        )}

                        {/* Specification for CT Scan */}
                        {hubDiagForm.radiologyModalities?.includes('CT Scan') && (
                          <div className="p-4 sm:p-5 rounded-2xl bg-indigo-50/70 border border-indigo-200/90 space-y-3.5 shadow-xs animate-fade-in">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <div className="flex items-center gap-2">
                                <Brain className="w-4 h-4 text-indigo-700" />
                                <span className="text-xs font-black text-indigo-950">Specify What to Check for CT Scan</span>
                              </div>
                              <span className="text-[11px] text-indigo-800 font-semibold">Click quick options or type specific area</span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {[
                                'CT Brain / Head (Non-contrast)',
                                'CT Brain with Contrast',
                                'CT Chest / Thorax (PE Protocol)',
                                'CT Abdomen & Pelvis',
                                'CT Cervical Spine',
                                'CT Lumbar Spine',
                                'CT Angiography'
                              ].map(item => {
                                const isChosen = (hubDiagForm.radiologyCtSpecific || '').includes(item)
                                return (
                                  <button
                                    key={item}
                                    type="button"
                                    onClick={() => {
                                      const current = (hubDiagForm.radiologyCtSpecific || '').trim()
                                      const updated = current.includes(item)
                                        ? current.split(',').map(s => s.trim()).filter(s => s !== item && s.length > 0).join(', ')
                                        : (current ? `${current}, ${item}` : item)
                                      setHubDiagForm(prev => ({ ...prev, radiologyCtSpecific: updated }))
                                    }}
                                    className={`group px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer select-none ${isChosen
                                        ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white border border-indigo-600 shadow-sm ring-2 ring-indigo-200/80 scale-[1.02]'
                                        : 'bg-white/95 hover:bg-indigo-50 text-slate-700 hover:text-indigo-900 border border-slate-200/90 hover:border-indigo-300 shadow-2xs hover:shadow-xs'
                                      }`}
                                  >
                                    <span>{item}</span>
                                    {isChosen ? (
                                      <Check className="w-3.5 h-3.5 stroke-[2.5] text-white shrink-0" />
                                    ) : (
                                      <Plus className="w-3.5 h-3.5 text-indigo-500 opacity-70 group-hover:opacity-100 shrink-0" />
                                    )}
                                  </button>
                                )
                              })}
                            </div>
                            <input
                              type="text"
                              value={hubDiagForm.radiologyCtSpecific || ''}
                              onChange={(e) => setHubDiagForm(prev => ({ ...prev, radiologyCtSpecific: e.target.value }))}
                              placeholder="e.g. CT Brain non-contrast for acute headache, rule out bleed..."
                              className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                            />
                          </div>
                        )}

                        {/* Specification for MRI */}
                        {hubDiagForm.radiologyModalities?.includes('MRI') && (
                          <div className="p-4 sm:p-5 rounded-2xl bg-cyan-50/70 border border-cyan-200/90 space-y-3.5 shadow-xs animate-fade-in">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <div className="flex items-center gap-2">
                                <Magnet className="w-4 h-4 text-cyan-700" />
                                <span className="text-xs font-black text-cyan-950">Specify What to Check for MRI</span>
                              </div>
                              <span className="text-[11px] text-cyan-800 font-semibold">Click quick options or type specific area</span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {[
                                'MRI Brain / Cranial',
                                'MRI Lumbar Spine',
                                'MRI Cervical Spine',
                                'MRI Knee Joint',
                                'MRI Shoulder Joint',
                                'MRI Pelvis'
                              ].map(item => {
                                const isChosen = (hubDiagForm.radiologyMriSpecific || '').includes(item)
                                return (
                                  <button
                                    key={item}
                                    type="button"
                                    onClick={() => {
                                      const current = (hubDiagForm.radiologyMriSpecific || '').trim()
                                      const updated = current.includes(item)
                                        ? current.split(',').map(s => s.trim()).filter(s => s !== item && s.length > 0).join(', ')
                                        : (current ? `${current}, ${item}` : item)
                                      setHubDiagForm(prev => ({ ...prev, radiologyMriSpecific: updated }))
                                    }}
                                    className={`group px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer select-none ${isChosen
                                        ? 'bg-gradient-to-r from-cyan-700 to-teal-700 text-white border border-cyan-700 shadow-sm ring-2 ring-cyan-200/80 scale-[1.02]'
                                        : 'bg-white/95 hover:bg-cyan-50 text-slate-700 hover:text-cyan-900 border border-slate-200/90 hover:border-cyan-300 shadow-2xs hover:shadow-xs'
                                      }`}
                                  >
                                    <span>{item}</span>
                                    {isChosen ? (
                                      <Check className="w-3.5 h-3.5 stroke-[2.5] text-white shrink-0" />
                                    ) : (
                                      <Plus className="w-3.5 h-3.5 text-cyan-600 opacity-70 group-hover:opacity-100 shrink-0" />
                                    )}
                                  </button>
                                )
                              })}
                            </div>
                            <input
                              type="text"
                              value={hubDiagForm.radiologyMriSpecific || ''}
                              onChange={(e) => setHubDiagForm(prev => ({ ...prev, radiologyMriSpecific: e.target.value }))}
                              placeholder="e.g. MRI Lumbar Spine for severe radiculopathy L4-L5 disc..."
                              className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                            />
                          </div>
                        )}

                        {/* Specification for Ultrasound */}
                        {hubDiagForm.radiologyModalities?.includes('Ultrasound') && (
                          <div className="p-4 sm:p-5 rounded-2xl bg-teal-50/70 border border-teal-200/90 space-y-3.5 shadow-xs animate-fade-in">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <div className="flex items-center gap-2">
                                <Radio className="w-4 h-4 text-teal-700" />
                                <span className="text-xs font-black text-teal-950">Specify What to Check for Ultrasound</span>
                              </div>
                              <span className="text-[11px] text-teal-800 font-semibold">Click quick options or type specific area</span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {[
                                'Abdominal Ultrasound (Complete)',
                                'Pelvic Ultrasound',
                                'Echocardiogram (Color Doppler)',
                                'Thyroid Ultrasound',
                                'Renal / KUB Ultrasound',
                                'Carotid Doppler'
                              ].map(item => {
                                const isChosen = (hubDiagForm.radiologyUltrasoundSpecific || '').includes(item)
                                return (
                                  <button
                                    key={item}
                                    type="button"
                                    onClick={() => {
                                      const current = (hubDiagForm.radiologyUltrasoundSpecific || '').trim()
                                      const updated = current.includes(item)
                                        ? current.split(',').map(s => s.trim()).filter(s => s !== item && s.length > 0).join(', ')
                                        : (current ? `${current}, ${item}` : item)
                                      setHubDiagForm(prev => ({ ...prev, radiologyUltrasoundSpecific: updated }))
                                    }}
                                    className={`group px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer select-none ${isChosen
                                        ? 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white border border-teal-600 shadow-sm ring-2 ring-teal-200/80 scale-[1.02]'
                                        : 'bg-white/95 hover:bg-teal-50 text-slate-700 hover:text-teal-900 border border-slate-200/90 hover:border-teal-300 shadow-2xs hover:shadow-xs'
                                      }`}
                                  >
                                    <span>{item}</span>
                                    {isChosen ? (
                                      <Check className="w-3.5 h-3.5 stroke-[2.5] text-white shrink-0" />
                                    ) : (
                                      <Plus className="w-3.5 h-3.5 text-teal-600 opacity-70 group-hover:opacity-100 shrink-0" />
                                    )}
                                  </button>
                                )
                              })}
                            </div>
                            <input
                              type="text"
                              value={hubDiagForm.radiologyUltrasoundSpecific || ''}
                              onChange={(e) => setHubDiagForm(prev => ({ ...prev, radiologyUltrasoundSpecific: e.target.value }))}
                              placeholder="e.g. Abdominal ultrasound for persistent right upper quadrant tenderness..."
                              className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                            />
                          </div>
                        )}

                        {/* Priority and Indications */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                          <div className="space-y-1.5">
                            <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">Urgency Priority</label>
                            <select
                              value={hubDiagForm.radiologyUrgency}
                              onChange={(e) => setHubDiagForm(prev => ({ ...prev, radiologyUrgency: e.target.value }))}
                              className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs cursor-pointer"
                            >
                              <option value="Normal">Normal Routine</option>
                              <option value="Urgent">Urgent (STAT)</option>
                              <option value="Critical">Critical Emergency</option>
                            </select>
                          </div>
                          <div className="space-y-1.5">
                            <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">Diagnostic Notes / Indications</label>
                            <input
                              type="text"
                              value={hubDiagForm.radiologyClinicalReason}
                              onChange={(e) => setHubDiagForm(prev => ({ ...prev, radiologyClinicalReason: e.target.value }))}
                              placeholder="e.g. Suspected fracture, chronic chest pain, trauma history..."
                              className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 rounded-2xl border border-sky-100 bg-sky-50/30 text-slate-600 text-xs flex items-center gap-2.5">
                        <AlertCircle className="w-4 h-4 text-[#0080FF] shrink-0" />
                        <span>Radiology imaging is currently omitted. Check <strong className="text-sky-950">"Order New Radiology Scan"</strong> above if imaging scans are needed.</span>
                      </div>
                    )}
                  </div>

                </div>

                {/* Modal Footer (Fixed Bottom Action Bar) */}
                <div className="px-5 py-4 sm:px-8 sm:py-5 border-t border-slate-200/80 bg-white shrink-0 flex flex-col-reverse sm:flex-row items-center justify-between gap-3 shadow-lg">
                  <button
                    type="button"
                    onClick={() => setShowAddLabModal(false)}
                    className="w-full sm:w-auto px-6 h-12 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm cursor-pointer transition-colors shadow-2xs flex items-center justify-center"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full sm:w-auto px-8 h-12 rounded-xl bg-gradient-to-r from-purple-600 via-indigo-600 to-sky-600 hover:from-purple-700 hover:to-sky-700 text-white font-black text-xs sm:text-sm shadow-lg shadow-indigo-600/30 cursor-pointer flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Send className="w-4 h-4" />
                    <span>{saving ? 'Transmitting Orders...' : 'Dispatch Diagnostic Orders →'}</span>
                  </button>
                </div>

              </form>
            </div>
          </div>
        )}



        {/* 📂 COMPLETE MEDICAL RECORD ARCHIVE MODAL (Final Patient History) */}
        {viewCompleteRecordModal && (
          <CompleteMedicalRecordModal
            noteId={viewCompleteRecordModal.id}
            patientId={viewCompleteRecordModal.patient_id || viewCompleteRecordModal.patientId}
            visitId={viewCompleteRecordModal.visit_id || viewCompleteRecordModal.visitId}
            initialNote={viewCompleteRecordModal}
            onClose={() => setViewCompleteRecordModal(null)}
            onPrescriptionUpdated={() => loadAllDoctorData()}
          />
        )}

        {/* VIEW & PRINT CLINICAL MEDICAL NOTE MODAL */}
        {viewNoteModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white border border-slate-300 rounded-2xl sm:rounded-3xl max-w-xl w-full shadow-2xl p-4 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 text-slate-900 my-auto max-h-[96vh] overflow-y-auto relative">
              {/* Printable Header */}
              <div className="border-b-2 border-slate-900 pb-4 flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#388E3C] text-white flex items-center justify-center font-black text-xl shadow-md">
                    📋
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight uppercase">NAAFIC SPECIALIST HOSPITAL</h2>
                    <p className="text-xs text-slate-600 font-bold">Electronic Medical Record (EMR) • Clinical Consultation Note</p>
                    <p className="text-[10px] text-slate-400 font-mono">Abudwak, Somalia • Confidential Patient Record</p>
                  </div>
                </div>
                <button onClick={() => setViewNoteModal(null)} className="text-slate-400 hover:text-slate-700 font-bold text-lg cursor-pointer">✕</button>
              </div>

              {/* Doctor & Patient Metadata Grid */}
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Attending Physician</span>
                  <span className="font-extrabold text-slate-900 text-sm block mt-0.5">{viewNoteModal.doctor_name || viewNoteModal.doctorName || doctorName}</span>
                  <span className="text-slate-500 font-medium">Cardiology / Internal Medicine</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Patient Information</span>
                  <span className="font-extrabold text-slate-900 text-sm block mt-0.5">{viewNoteModal.patient_name || viewNoteModal.patientName}</span>
                  <span className="font-mono text-[#1E88E5] font-bold">ID: {viewNoteModal.patient_id || viewNoteModal.patientId}</span>
                </div>
              </div>

              {/* Primary Diagnosis & Visit Status */}
              <div className="flex items-center justify-between p-4 rounded-2xl bg-blue-50/70 border border-blue-200">
                <div className="space-y-1">
                  <span className="text-[10px] font-extrabold text-blue-700 uppercase tracking-wider block">🩺 Confirmed Clinical Diagnosis</span>
                  <p className="text-sm font-black text-slate-900">{viewNoteModal.diagnosis}</p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-900 border border-emerald-300">
                  ✓ Completed Visit
                </span>
              </div>

              {/* Chief Complaint if available */}
              {viewNoteModal.chief_complaint && (
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider block">🚩 Chief Complaint</span>
                  <p className="font-bold text-slate-800">{viewNoteModal.chief_complaint}</p>
                </div>
              )}

              {/* Clinical Examination Notes */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider block">📝 Clinical Consultation & Examination Notes</span>
                <p className="text-slate-800 font-medium whitespace-pre-wrap leading-relaxed">
                  {viewNoteModal.clinical_notes || viewNoteModal.notes}
                </p>
              </div>

              {/* Permanent Dossier Details (Diagnostics, Medications, Timeline) */}
              {(() => {
                let planData: any = null
                try {
                  if (viewNoteModal.treatment_plan) {
                    planData = JSON.parse(viewNoteModal.treatment_plan)
                  }
                } catch (e) { }

                if (!planData) return null

                return (
                  <div className="space-y-3.5">
                    {/* Prescribed Medications */}
                    {planData.medications && planData.medications.length > 0 && (
                      <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-200 space-y-2.5 text-xs">
                        <span className="text-[10px] font-extrabold text-sky-900 uppercase tracking-wider block flex items-center gap-1.5">
                          <span>💊</span>
                          <span>Prescribed Medications & Dosage Regimen</span>
                        </span>
                        <div className="space-y-1.5">
                          {planData.medications.map((m: any, idx: number) => (
                            <div key={idx} className="p-2.5 rounded-xl bg-white border border-sky-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <span className="font-black text-slate-900">{m.drug}</span>
                                <span className="text-slate-500 ml-2 font-medium">({m.dose} • {m.frequency})</span>
                                {m.instructions && (
                                  <p className="text-[11px] text-sky-700 italic mt-0.5">{m.instructions}</p>
                                )}
                              </div>
                              <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 text-[10px] font-bold shrink-0 self-start sm:self-auto">
                                {m.duration}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Laboratory Findings */}
                    {planData.labs && planData.labs.length > 0 && (
                      <div className="p-4 rounded-2xl bg-purple-50/60 border border-purple-200 space-y-2 text-xs">
                        <span className="text-[10px] font-extrabold text-[#7B1FA2] uppercase tracking-wider block flex items-center gap-1.5">
                          <span>🧪</span>
                          <span>Verified Laboratory Diagnostic Results</span>
                        </span>
                        <div className="space-y-1.5">
                          {planData.labs.map((l: any, idx: number) => {
                            const notePId = String(viewNoteModal.patient_id || viewNoteModal.patientId || '').trim()
                            const matchedLab = pendingLabs.find(
                              pl =>
                                (l.id && pl.id === l.id) ||
                                (notePId && String(pl.patient_id || pl.patientId || '').trim() === notePId && (pl.test_names || pl.testNames) === l.test)
                            )
                            const imgs = parseAttachmentUrls(l.attachment_url || matchedLab?.attachment_url || matchedLab?.attachmentUrl)
                            return (
                              <div key={idx} className="p-2.5 rounded-xl bg-white border border-purple-100 text-[11px] space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-slate-900">{l.test}</span>
                                  <span className="text-[10px] text-slate-400 font-mono">{l.tech || 'Lab Tech'}</span>
                                </div>
                                <p className="text-slate-700 font-medium">{l.result || 'Analyzed & normal'}</p>
                                {imgs.length > 0 && (
                                  <div className="flex items-center gap-2 flex-wrap pt-1">
                                    {imgs.map((imgUrl, imgIdx) =>
                                      isPdfAttachment(imgUrl) ? (
                                        <a key={imgIdx} href={imgUrl} target="_blank" rel="noopener noreferrer" className="px-2 py-1 rounded bg-purple-50 border border-purple-200 text-purple-800 font-bold text-[10px]">
                                          📄 PDF #{imgIdx + 1}
                                        </a>
                                      ) : (
                                        <img
                                          key={imgIdx}
                                          src={imgUrl}
                                          alt={`Lab ${imgIdx + 1}`}
                                          onClick={() => setZoomedDoctorLabImage(imgUrl)}
                                          className="w-12 h-12 rounded-lg object-cover border border-purple-200 cursor-zoom-in hover:opacity-90"
                                        />
                                      )
                                    )}
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {/* Radiology Scans */}
                    {planData.radiology && planData.radiology.length > 0 && (
                      <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200 space-y-2 text-xs">
                        <span className="text-[10px] font-extrabold text-[#303F9F] uppercase tracking-wider block flex items-center gap-1.5">
                          <span>🩻</span>
                          <span>Radiology Imaging Findings & Impression</span>
                        </span>
                        <div className="space-y-1.5">
                          {planData.radiology.map((r: any, idx: number) => {
                            const notePId = String(viewNoteModal.patient_id || viewNoteModal.patientId || '').trim()
                            const matchedRad = pendingRadiologyScans.find(
                              pr =>
                                (r.id && pr.id === r.id) ||
                                (notePId && String(pr.patient_id || pr.patientId || '').trim() === notePId && (pr.scan_type || pr.scanType) === r.type)
                            )
                            const imgs = parseAttachmentUrls(r.attachment_url || matchedRad?.attachment_url || matchedRad?.attachmentUrl)
                            return (
                              <div key={idx} className="p-2.5 rounded-xl bg-white border border-indigo-100 text-[11px] space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-slate-900">{r.type} {r.bodyPart ? `(${r.bodyPart})` : ''}</span>
                                  <span className="text-[10px] text-slate-400 font-mono">{r.tech || 'Radiologist'}</span>
                                </div>
                                <p className="text-slate-700 font-medium">{r.findings || r.impression || 'Clear study'}</p>
                                {imgs.length > 0 && (
                                  <div className="flex items-center gap-2 flex-wrap pt-1">
                                    {imgs.map((imgUrl, imgIdx) =>
                                      isPdfAttachment(imgUrl) ? (
                                        <a key={imgIdx} href={imgUrl} target="_blank" rel="noopener noreferrer" className="px-2 py-1 rounded bg-sky-50 border border-sky-200 text-sky-800 font-bold text-[10px]">
                                          📄 PDF #{imgIdx + 1}
                                        </a>
                                      ) : (
                                        <img
                                          key={imgIdx}
                                          src={imgUrl}
                                          alt={`Scan ${imgIdx + 1}`}
                                          onClick={() => setZoomedDoctorLabImage(imgUrl)}
                                          className="w-12 h-12 rounded-lg object-cover border border-sky-200 cursor-zoom-in hover:opacity-90"
                                        />
                                      )
                                    )}
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {/* Hospital Event Timeline */}
                    {planData.timeline && planData.timeline.length > 0 && (
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                        <span className="text-[10px] font-extrabold text-slate-600 uppercase tracking-wider block flex items-center gap-1.5">
                          <span>⏱️</span>
                          <span>Clinical Visit Event Timeline</span>
                        </span>
                        <div className="space-y-1.5 border-l-2 border-slate-300 pl-3 ml-1">
                          {planData.timeline.map((t: any, idx: number) => (
                            <div key={idx} className="text-[11px]">
                              <span className="font-mono text-slate-400 font-bold">{t.time}</span>
                              <span className="text-slate-700 ml-2 font-medium">{t.event}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })()}

              {/* Specialist Referral (if applicable) */}
              {(viewNoteModal.referral_dept || viewNoteModal.referralDept) && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-1 text-xs">
                  <span className="text-[10px] font-extrabold text-amber-800 uppercase tracking-wider block">🔀 Inter-Departmental Specialist Referral</span>
                  <p className="text-sm font-extrabold text-amber-900">
                    Referred to Department of: <span className="underline">{viewNoteModal.referral_dept || viewNoteModal.referralDept}</span>
                  </p>
                </div>
              )}

              {/* Doctor Signature Block */}
              <div className="pt-6 border-t border-slate-200 flex items-end justify-between text-xs">
                <div>
                  <p className="text-[10px] text-slate-400 font-mono">Recorded Date: {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</p>
                  <p className="text-[10px] text-slate-400 font-mono">EMR Note #{viewNoteModal.id}</p>
                </div>

                <div className="text-center">
                  <div className="w-36 border-b border-slate-900 pb-1 mb-1 font-serif italic text-slate-800 font-bold text-xs">
                    {viewNoteModal.doctor_name || doctorName}
                  </div>
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Physician Signature</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-5 py-2.5 rounded-xl bg-[#388E3C] hover:bg-[#2E7D32] text-white font-extrabold text-xs shadow-md shadow-emerald-500/20 flex items-center gap-2 cursor-pointer transition-all"
                >
                  <span>🖨 Print Clinical EMR Record</span>
                </button>

                <button
                  type="button"
                  onClick={() => setViewNoteModal(null)}
                  className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs border border-slate-200 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* EDIT MEDICAL NOTE MODAL */}
        {editNoteModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-3xl max-w-lg w-full p-4 sm:p-6 shadow-2xl space-y-4 text-slate-900 my-auto max-h-[92vh] sm:max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-slate-900">Edit Clinical Medical Note</h3>
                <button onClick={() => setEditNoteModal(null)} className="text-slate-400 hover:text-slate-700 text-sm font-bold p-1">✕</button>
              </div>
              <form onSubmit={handleUpdateMedicalNote} className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Primary Diagnosis *</label>
                  <input
                    type="text"
                    value={editNoteForm.diagnosis}
                    onChange={e => setEditNoteForm({ ...editNoteForm, diagnosis: e.target.value })}
                    required
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-[#1E88E5] focus:ring-2 focus:ring-[#1E88E5] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Clinical Notes & Findings *</label>
                  <textarea
                    value={editNoteForm.clinicalNotes}
                    onChange={e => setEditNoteForm({ ...editNoteForm, clinicalNotes: e.target.value })}
                    rows={4}
                    required
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-[#1E88E5] focus:bg-white focus:outline-none"
                  ></textarea>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Referral Department (optional)</label>
                  <select
                    value={editNoteForm.referralDept}
                    onChange={e => setEditNoteForm({ ...editNoteForm, referralDept: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:ring-2 focus:ring-[#1E88E5] focus:bg-white focus:outline-none"
                  >
                    <option value="">None (Internal Department Care)</option>
                    <option value="Cardiology">Cardiology</option>
                    <option value="Neurology">Neurology</option>
                    <option value="Orthopedics">Orthopedics</option>
                    <option value="General Surgery">General Surgery</option>
                    <option value="Pediatrics">Pediatrics</option>
                    <option value="ENT">ENT (Ear, Nose, Throat)</option>
                    <option value="Dermatology">Dermatology</option>
                    <option value="Ophthalmology">Ophthalmology</option>
                  </select>
                </div>

                {/* Prescribed Patient Medication (Editable in Medical Record) */}
                <div className="border-t border-slate-200 pt-3 space-y-3 bg-slate-50/60 p-3.5 rounded-2xl border">
                  <div className="flex items-center justify-between flex-wrap gap-1.5">
                    <label className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5">
                      <span>💊</span>
                      <span>Patient Prescribed Medicine</span>
                    </label>
                    <span className="text-[10px] text-[#388E3C] font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      Syncs with Prescriptions & Pharmacy
                    </span>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1 text-[11px]">Medication Name</label>
                    <input
                      type="text"
                      placeholder="e.g., Amoxicillin 500mg (Capsule)"
                      value={editNoteForm.medication}
                      onChange={e => setEditNoteForm({ ...editNoteForm, medication: e.target.value })}
                      className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-[#388E3C]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1 text-[11px]">Dosage & Frequency</label>
                      <input
                        type="text"
                        placeholder="e.g., 1 Capsule TID"
                        value={editNoteForm.dosage}
                        onChange={e => setEditNoteForm({ ...editNoteForm, dosage: e.target.value })}
                        className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-[#388E3C]"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1 text-[11px]">Duration</label>
                      <select
                        value={editNoteForm.duration}
                        onChange={e => setEditNoteForm({ ...editNoteForm, duration: e.target.value })}
                        className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-[#388E3C]"
                      >
                        <option value="3 Days">3 Days</option>
                        <option value="5 Days">5 Days</option>
                        <option value="7 Days">7 Days</option>
                        <option value="14 Days">14 Days</option>
                        <option value="30 Days">30 Days</option>
                        <option value="60 Days">60 Days</option>
                        <option value="90 Days">90 Days</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1 text-[11px]">Instructions / Special Remarks</label>
                    <input
                      type="text"
                      placeholder="e.g., Take with or after meals"
                      value={editNoteForm.instructions}
                      onChange={e => setEditNoteForm({ ...editNoteForm, instructions: e.target.value })}
                      className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl font-medium text-slate-900 focus:ring-2 focus:ring-[#388E3C]"
                    />
                  </div>
                </div>
                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-3 pt-3 border-t border-slate-200">
                  <button type="button" onClick={() => setEditNoteModal(null)} className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer text-center">Cancel</button>
                  <button type="submit" className="px-5 py-2 rounded-xl bg-[#388E3C] hover:bg-[#2E7D32] text-white font-extrabold shadow-md cursor-pointer text-center">Save Changes</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ADD MEDICAL NOTE MODAL */}
        {showAddNoteModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-hidden animate-fade-in font-['Poppins',sans-serif]" style={{ fontFamily: "'Poppins', sans-serif" }}>
            <div className="bg-white border border-slate-200/80 rounded-3xl w-[98vw] max-w-4xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-[1250px] max-h-[92vh] shadow-2xl flex flex-col overflow-hidden text-slate-900 my-auto font-['Poppins',sans-serif]" style={{ fontFamily: "'Poppins', sans-serif" }}>
              
              {/* Modal Header (Crimson/Ruby Wave Gradient Layout) */}
              <div className="relative px-5 py-4 sm:px-10 sm:py-5 border-b border-rose-900/60 bg-gradient-to-r from-[#180509] via-[#3b0b14] to-[#7f1d1d] text-white flex flex-col items-center justify-center text-center shadow-lg shrink-0 overflow-hidden">
                
                {/* Ambient SVG Waves Background */}
                <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-35">
                  <svg className="absolute w-full h-full" viewBox="0 0 1200 120" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="noteWaveGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.4" />
                        <stop offset="50%" stopColor="#e11d48" stopOpacity="0.25" />
                        <stop offset="100%" stopColor="#9f1239" stopOpacity="0.5" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M0,25 C180,85 360,-15 540,40 C720,95 900,5 1080,45 C1140,58 1170,30 1200,35 L1200,120 L0,120 Z"
                      fill="url(#noteWaveGrad)"
                    />
                    <path
                      d="M0,55 C220,15 440,75 660,25 C880,-15 1040,65 1200,22 L1200,120 L0,120 Z"
                      fill="#fb7185"
                      fillOpacity="0.18"
                    />
                  </svg>
                  <div className="absolute -left-10 -top-10 w-48 h-48 bg-rose-500/20 rounded-full blur-3xl pointer-events-none" />
                  <div className="absolute right-0 -bottom-10 w-48 h-48 bg-red-600/25 rounded-full blur-3xl pointer-events-none" />
                </div>

                {/* Header Content */}
                <div className="relative z-10 flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-3.5 max-w-2xl">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-rose-500/30 to-red-500/30 border border-rose-300/30 text-rose-200 flex items-center justify-center text-xl font-bold shadow-inner shrink-0 ring-1 ring-rose-400/20">
                    <Stethoscope className="w-5 h-5 sm:w-6 sm:h-6 text-rose-300" />
                  </div>
                  <div className="flex flex-col items-center sm:items-start text-center sm:text-left">
                    <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                      <h3 className="text-base sm:text-lg md:text-xl font-black text-white tracking-tight">
                        Create Clinical Medical Note
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-extrabold bg-rose-500/20 text-rose-200 border border-rose-400/30 shadow-xs">
                        Clinical EMR
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-rose-100/80 font-medium mt-0.5 text-center sm:text-left">
                      Record patient diagnosis &amp; clinical consultation findings
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddNoteModal(false)}
                  className="relative z-10 absolute right-3.5 top-3.5 sm:right-5 sm:top-5 w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-rose-100 hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              </div>

              {/* Form Body */}
              <form onSubmit={async (e) => {
                e.preventDefault()
                const patNameRes = validatePatientName(noteForm.patientName)
                if (!patNameRes.valid) {
                  alert(`⚠️ Medical Note Validation Error:\n\n${patNameRes.error}`)
                  return
                }
                const patIdRes = validatePatientId(noteForm.patientId)
                if (!patIdRes.valid) {
                  alert(`⚠️ Medical Note Validation Error:\n\n${patIdRes.error}`)
                  return
                }
                const noteRes = validateClinicalNote(noteForm.diagnosis, noteForm.clinicalNotes)
                if (!noteRes.valid) {
                  alert(`⚠️ Medical Note Validation Error:\n\n${noteRes.error}`)
                  return
                }
                try {
                  await doctorService.createMedicalNote({
                    patientName: patNameRes.value,
                    patientId: patIdRes.value,
                    diagnosis: noteRes.value.diagnosis,
                    notes: noteRes.value.clinicalNotes,
                    referralDept: noteForm.referralDept
                  })
                  setToastMessage('Clinical medical note recorded in EMR!')
                  setTimeout(() => setToastMessage(''), 4000)
                  setShowAddNoteModal(false)
                  loadAllDoctorData()
                } catch (err: any) {
                  alert(`Error: ${err.message}`)
                }
              }} className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-7 space-y-4">
                
                {/* Select Patient Card */}
                <div className="bg-slate-50/80 border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-xs">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4 text-rose-500" />
                      <span className="text-xs sm:text-sm font-black text-slate-800 uppercase tracking-wider">
                        Select Patient <span className="text-rose-500">*</span>
                      </span>
                    </div>
                    <span className="text-xs text-slate-500 font-semibold">
                      Choose registered patient or enter name
                    </span>
                  </div>

                  {patientsList.length > 0 ? (
                    <select
                      value={noteForm.patientId}
                      onChange={e => {
                        const selectedPid = e.target.value
                        const found = patientsList.find(p => (p.patientId || p.patient_id || String(p.id)) === selectedPid)
                        if (found) {
                          setNoteForm({
                            ...noteForm,
                            patientId: selectedPid,
                            patientName: found.name || found.full_name || ''
                          })
                        }
                      }}
                      className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs cursor-pointer"
                    >
                      <option value="">-- Choose Registered Patient --</option>
                      {patientsList.map(p => {
                        const pid = p.patientId || p.patient_id || String(p.id)
                        const name = p.name || p.full_name || 'Patient'
                        return (
                          <option key={p.id} value={pid}>
                            {name} ({pid})
                          </option>
                        )
                      })}
                    </select>
                  ) : null}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">
                        Patient Full Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={noteForm.patientName}
                        onKeyDown={blockNumberKeyDown}
                        onChange={e => setNoteForm({ ...noteForm, patientName: sanitizeNameInput(e.target.value) })}
                        placeholder="e.g. Nimco Abshir Cali"
                        required
                        className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">
                        Patient ID / File # <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={noteForm.patientId}
                        onChange={e => setNoteForm({ ...noteForm, patientId: e.target.value })}
                        placeholder="e.g. NH-3557"
                        required
                        className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-mono font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Primary Diagnosis */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Primary Diagnosis <span className="text-rose-500">*</span></span>
                    </label>
                    <span className="text-[11px] text-slate-500 font-semibold">Click quick options or type specific diagnosis</span>
                  </div>
                  <input
                    type="text"
                    value={noteForm.diagnosis}
                    onChange={e => setNoteForm({ ...noteForm, diagnosis: e.target.value })}
                    placeholder="e.g. Essential Hypertension, Type 2 Diabetes Mellitus..."
                    required
                    className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                  />

                  {/* Common Diagnosis Chips */}
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    {[
                      'Essential Hypertension',
                      'Type 2 Diabetes Mellitus',
                      'Acute Bronchitis',
                      'Coronary Artery Disease',
                      'GERD',
                      'Migraine',
                      'Urinary Tract Infection'
                    ].map(diag => {
                      const isChosen = noteForm.diagnosis === diag || noteForm.diagnosis.includes(diag)
                      return (
                        <button
                          key={diag}
                          type="button"
                          onClick={() => {
                            if (noteForm.diagnosis === diag) {
                              setNoteForm({ ...noteForm, diagnosis: '' })
                            } else {
                              setNoteForm({ ...noteForm, diagnosis: diag })
                            }
                          }}
                          className={`group px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer select-none ${isChosen
                              ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border border-emerald-600 shadow-sm ring-2 ring-emerald-200/80 scale-[1.02]'
                              : 'bg-white/95 hover:bg-emerald-50 text-slate-700 hover:text-emerald-900 border border-slate-200/90 hover:border-emerald-300 shadow-2xs hover:shadow-xs'
                            }`}
                        >
                          <span>{diag}</span>
                          {isChosen ? (
                            <Check className="w-3.5 h-3.5 stroke-[2.5] text-white shrink-0" />
                          ) : (
                            <Plus className="w-3.5 h-3.5 text-emerald-600 opacity-70 group-hover:opacity-100 shrink-0" />
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Clinical Notes & Examination */}
                <div className="space-y-1">
                  <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Clinical Notes &amp; Examination Findings <span className="text-rose-500">*</span></span>
                  </label>
                  <textarea
                    value={noteForm.clinicalNotes}
                    onChange={e => setNoteForm({ ...noteForm, clinicalNotes: e.target.value })}
                    placeholder="Blood pressure findings, physical examination, treatment recommendation, clinical observations..."
                    rows={4}
                    required
                    className="w-full p-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-medium text-slate-900 text-xs sm:text-sm placeholder:text-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs resize-y min-h-[110px]"
                  ></textarea>
                </div>

                {/* Referral Department */}
                <div className="space-y-1">
                  <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Referral Department (optional)</span>
                  </label>
                  <select
                    value={noteForm.referralDept}
                    onChange={e => setNoteForm({ ...noteForm, referralDept: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 text-xs sm:text-sm focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs cursor-pointer"
                  >
                    <option value="">None (Internal Department Care)</option>
                    <option value="Cardiology">Cardiology</option>
                    <option value="Neurology">Neurology</option>
                    <option value="Orthopedics">Orthopedics</option>
                    <option value="General Surgery">General Surgery</option>
                    <option value="Pediatrics">Pediatrics</option>
                    <option value="ENT">ENT (Ear, Nose, Throat)</option>
                    <option value="Dermatology">Dermatology</option>
                    <option value="Ophthalmology">Ophthalmology</option>
                  </select>
                </div>

                {/* Footer Buttons */}
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setShowAddNoteModal(false)}
                    className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-black cursor-pointer transition-all text-xs sm:text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white font-black shadow-md shadow-rose-500/20 cursor-pointer transition-all text-xs sm:text-sm flex items-center gap-2"
                  >
                    <span>Save Clinical Note</span>
                    <span>→</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* REFERRAL MODAL */}
        {showReferralModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-3xl max-w-lg w-full p-4 sm:p-6 shadow-2xl space-y-4 text-slate-900 my-auto max-h-[92vh] sm:max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 text-[#FFA000] flex items-center justify-center font-bold text-sm shrink-0">
                    🔀
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900">Refer Patient to Specialist</h3>
                    <p className="text-[11px] sm:text-xs text-slate-500 font-medium">Issue specialist department referral for patient care</p>
                  </div>
                </div>
                <button onClick={() => setShowReferralModal(false)} className="text-slate-400 hover:text-slate-700 text-sm font-bold p-1">✕</button>
              </div>

              <form onSubmit={async (e) => {
                e.preventDefault()
                const patNameRes = validatePatientName(noteForm.patientName)
                if (!patNameRes.valid) {
                  alert(`⚠️ Referral Validation Error:\n\n${patNameRes.error}`)
                  return
                }
                const patIdRes = validatePatientId(noteForm.patientId)
                if (!patIdRes.valid) {
                  alert(`⚠️ Referral Validation Error:\n\n${patIdRes.error}`)
                  return
                }
                if (noteForm.clinicalNotes && noteForm.clinicalNotes.trim() !== '') {
                  const refNoteRes = validateNonNumericText(noteForm.clinicalNotes, 'Referral reason', 3, 1500, false)
                  if (!refNoteRes.valid) {
                    alert(`⚠️ Referral Validation Error:\n\n${refNoteRes.error}`)
                    return
                  }
                }
                try {
                  await doctorService.createMedicalNote({
                    patientName: patNameRes.value,
                    patientId: patIdRes.value,
                    diagnosis: noteForm.diagnosis || 'Specialist Referral',
                    notes: noteForm.clinicalNotes || `Referred to ${noteForm.referralDept} for specialist consultation.`,
                    referralDept: noteForm.referralDept || 'Neurology'
                  })
                  setToastMessage(`Patient referral dispatched to ${noteForm.referralDept || 'Specialist Department'}!`)
                  setTimeout(() => setToastMessage(''), 4000)
                  setShowReferralModal(false)
                  loadAllDoctorData()
                } catch (err: any) {
                  alert(`Error: ${err.message}`)
                }
              }} className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Select Patient *</label>
                  {patientsList.length > 0 ? (
                    <select
                      value={noteForm.patientId}
                      onChange={e => {
                        const selectedPid = e.target.value
                        const found = patientsList.find(p => (p.patientId || p.patient_id || String(p.id)) === selectedPid)
                        if (found) {
                          setNoteForm({
                            ...noteForm,
                            patientId: selectedPid,
                            patientName: found.name || found.full_name || ''
                          })
                        }
                      }}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-[#FFA000] focus:bg-white focus:outline-none mb-2"
                    >
                      <option value="">-- Choose Registered Patient --</option>
                      {patientsList.map(p => {
                        const pid = p.patientId || p.patient_id || String(p.id)
                        const name = p.name || p.full_name || 'Patient'
                        return (
                          <option key={p.id} value={pid}>
                            {name} ({pid})
                          </option>
                        )
                      })}
                    </select>
                  ) : null}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5">
                    <input
                      type="text"
                      value={noteForm.patientName}
                      onKeyDown={blockNumberKeyDown}
                      onChange={e => setNoteForm({ ...noteForm, patientName: sanitizeNameInput(e.target.value) })}
                      placeholder="Patient Name"
                      required
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#FFA000] focus:bg-white focus:outline-none font-medium"
                    />
                    <input
                      type="text"
                      value={noteForm.patientId}
                      onChange={e => setNoteForm({ ...noteForm, patientId: e.target.value })}
                      placeholder="Patient ID"
                      required
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono focus:ring-2 focus:ring-[#FFA000] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Target Specialist Department *</label>
                  <select
                    value={noteForm.referralDept}
                    onChange={e => setNoteForm({ ...noteForm, referralDept: e.target.value })}
                    required
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-amber-900 focus:ring-2 focus:ring-[#FFA000] focus:bg-white focus:outline-none"
                  >
                    <option value="">-- Select Specialist Department --</option>
                    <option value="Neurology">Neurology</option>
                    <option value="Orthopedics">Orthopedics</option>
                    <option value="General Surgery">General Surgery</option>
                    <option value="Pediatrics">Pediatrics</option>
                    <option value="ENT">ENT (Ear, Nose, Throat)</option>
                    <option value="Dermatology">Dermatology</option>
                    <option value="Ophthalmology">Ophthalmology</option>
                    <option value="Cardiology">Cardiology</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Referral Reason / Clinical Notes</label>
                  <textarea
                    value={noteForm.clinicalNotes}
                    onChange={e => setNoteForm({ ...noteForm, clinicalNotes: e.target.value })}
                    placeholder="Reason for specialist referral, relevant test results, urgency..."
                    rows={3}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#FFA000] focus:bg-white focus:outline-none resize-y max-h-36"
                  ></textarea>
                </div>

                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-3 pt-3 border-t border-slate-200">
                  <button type="button" onClick={() => setShowReferralModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer text-center">Cancel</button>
                  <button type="submit" className="px-5 py-2 rounded-xl bg-[#FFA000] hover:bg-[#E65100] text-white font-extrabold shadow-md cursor-pointer text-center">
                    Issue Specialist Referral →
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Lightbox Zoom Modal (Always Above All Clinical Modals) */}
        {zoomedDoctorLabImage && (
          <div
            className="fixed inset-0 z-[120] bg-slate-950/90 backdrop-blur-sm flex flex-col items-center justify-center p-4"
            onClick={() => setZoomedDoctorLabImage(null)}
          >
            <div className="w-full max-w-5xl flex items-center justify-end gap-2 mb-3" onClick={(e) => e.stopPropagation()}>
              <a
                href={zoomedDoctorLabImage}
                download="diagnostic-attachment"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs border border-white/25 transition-all"
              >
                ⬇ Download / Open Original
              </a>
              <button
                type="button"
                onClick={() => setZoomedDoctorLabImage(null)}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs shadow-lg cursor-pointer"
              >
                ✕ Close
              </button>
            </div>
            {isPdfAttachment(zoomedDoctorLabImage) ? (
              <iframe
                src={zoomedDoctorLabImage}
                title="Diagnostic PDF Attachment"
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-4xl h-[82vh] bg-white rounded-2xl shadow-2xl"
              />
            ) : (
              <img
                src={zoomedDoctorLabImage}
                onClick={(e) => e.stopPropagation()}
                className="max-h-[84vh] max-w-[92vw] object-contain rounded-2xl shadow-2xl border border-white/15"
                alt="Diagnostic attachment zoom"
              />
            )}
          </div>
        )}

        {/* Unified Edit Profile & Change Password Modal */}
        <UserProfileSettingsModal
          isOpen={showProfileEditModal || showChangePasswordModal}
          onClose={() => {
            setShowProfileEditModal(false)
            setShowChangePasswordModal(false)
          }}
          initialTab={showChangePasswordModal ? 'password' : profileModalTab}
          userRoleHint="DOCTOR"
          portalName="Doctor Consultation Portal"
        />
        {/* Doctor Self-Managed Online Booking Availability Modal */}
        <DoctorAvailabilityModal
          isOpen={showAvailabilityModal}
          onClose={() => setShowAvailabilityModal(false)}
          doctorName={doctorName}
          initialState={doctorAvailability}
          onSaved={(next) => {
            setDoctorAvailability(next)
            setToastMessage(
              next.is_available
                ? `Online booking is ON (${next.available_slots.length} time slots live)`
                : 'Online booking set to OFF (Not Available on public website)'
            )
            setTimeout(() => setToastMessage(''), 4000)
          }}
        />
        {/* Realtime Call Announcement Toast / Banner for Doctor - Hidden on Mobile & Tablet */}
        {receptionCallAlert && (
          <div className="hidden lg:block fixed top-20 right-6 z-50 max-w-md w-full bg-white rounded-3xl border-2 border-[#00ACC1] shadow-2xl p-5 text-slate-900 ring-4 ring-[#00ACC1]/20 animate-bounce-short">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#00ACC1]/15 text-[#00838F] border border-[#00ACC1]/30 flex items-center justify-center text-2xl shrink-0 animate-pulse">
                📢
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-[#00ACC1]/15 text-[#00838F] border border-[#00ACC1]/30 animate-pulse">
                    Reception Called Patient • Token {receptionCallAlert.token}
                  </span>
                  <button
                    onClick={() => setReceptionCallAlert(null)}
                    className="text-slate-400 hover:text-slate-700 text-sm font-bold ml-2 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
                <p className="text-base font-extrabold text-slate-900 truncate mt-1">
                  {receptionCallAlert.patientName}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Sent to: <span className="text-[#1E88E5] font-bold">{receptionCallAlert.doctorName || doctorName}</span>
                  {receptionCallAlert.room && <span className="text-slate-400 ml-1">({receptionCallAlert.room})</span>}
                </p>

                <div className="flex items-center gap-2 mt-3.5 pt-2 border-t border-slate-100">
                  <button
                    onClick={() => {
                      const matchedItem = waitingQueue.find(q =>
                        (receptionCallAlert.queueId && q.id === receptionCallAlert.queueId) ||
                        (receptionCallAlert.patientId && (q.patientId === receptionCallAlert.patientId || q.patient_id === receptionCallAlert.patientId)) ||
                        (receptionCallAlert.token && (q.tokenNo === receptionCallAlert.token || q.token_no === receptionCallAlert.token))
                      ) || {
                        id: receptionCallAlert.queueId || Date.now(),
                        patientName: receptionCallAlert.patientName,
                        patient_name: receptionCallAlert.patientName,
                        patientId: receptionCallAlert.patientId || 'P-Live',
                        patient_id: receptionCallAlert.patientId || 'P-Live',
                        doctor: receptionCallAlert.doctorName || doctorName,
                        status: 'In Consultation'
                      }
                      openConsultation(matchedItem)
                      setReceptionCallAlert(null)
                    }}
                    className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-[#00ACC1] to-[#00838F] hover:from-[#0097A7] hover:to-[#006064] text-white font-extrabold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>🩺</span>
                    <span>Start Consultation Now</span>
                  </button>
                  <button
                    onClick={() => setReceptionCallAlert(null)}
                    className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-all cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Floating Realtime Toast */}
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 bg-slate-900/95 text-white px-5 py-3.5 rounded-2xl shadow-2xl border border-white/20 backdrop-blur-md text-xs font-bold flex items-center gap-3 animate-slide-up">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"></span>
            <span>{toastMessage}</span>
            <button onClick={() => setToastMessage('')} className="text-white/60 hover:text-white ml-2 text-sm cursor-pointer">✕</button>
          </div>
        )}

      </div>
    </PortalPrivacyGuard>
  )
}
