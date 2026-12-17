'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import PortalPrivacyGuard from '@/components/PortalPrivacyGuard'
import AdminViewOnlyBanner from '@/components/AdminViewOnlyBanner'
import UserAvatar from '@/components/UserAvatar'
import { receptionService } from '@/services/receptionService'
import radiologyService from '@/services/radiologyService'
import pharmacyService from '@/services/pharmacyService'
import userService from '@/services/userService'
import chatService, { ChatMessageType } from '@/services/chatService'

import api from '@/services/api'
import labTestService, { LabTestMasterItem } from '@/services/labTestService'
import {
  useRealtimeSync,
  broadcastRealtimeEvent,
  HMS_EVENTS,
  playRealtimeSound,
  RealtimePayload
} from '@/lib/realtimeSync'
import {
  PatientType,
  AppointmentType,
  QueueVisitType,
  PaymentType,
  RadiologyRequestType,
  NoticeType
} from '@/types'
import { validatePatientName, validateAge, validatePhone, validateAmount, validateSelect, validateBloodPressure, validateVitalSign, validateBodyMetric, validateNonNumericText, blockNumberKeyDown, sanitizeNameInput, blockLetterKeyDown, sanitizePhoneInput, blockNonIntegerKeyDown, sanitizeIntegerInput, blockNonDecimalKeyDown, sanitizeDecimalInput, blockNonBpKeyDown, sanitizeBpInput } from '@/lib/validation'
import HospitalMessagingDashboard from '@/components/HospitalMessagingDashboard'
import HospitalNotificationCenter from '@/components/HospitalNotificationCenter'
import { useUnreadMessagesCount } from '@/lib/useUnreadMessagesCount'
import InpatientWardBedManagement from '@/components/reception/InpatientWardBedManagement'

import ReceptionReportsHub from '@/components/reception/ReceptionReportsHub'
import UserProfileSettingsModal from '@/components/UserProfileSettingsModal'
import { dialog } from '@/lib/dialog'
import { printPatientQueueCardPure, PatientQueueCardData } from '@/lib/patientQueueCardPrint'
import { printAppointmentSlipPure, AppointmentSlipData } from '@/lib/appointmentSlipPrint'
import { HOSPITAL_INFO, printPaymentReceiptPure } from '@/lib/universalPrint'
import { printPatientPrescriptionPure } from '@/lib/patientPrescriptionPrint'
import {
  LogOut, KeyRound, User, Settings, Camera, Shield, CheckCircle2,
  UserPlus, Phone, MapPin, Calendar, HeartPulse, CreditCard, Droplets,
  Stethoscope, AlertTriangle, X, Check, FileText, Info, DollarSign,
  Activity, ArrowRight, ArrowLeft, ClipboardCheck, ChevronDown, Eye,
  Flame, Zap, Receipt, ShieldCheck, Bed, Building2, UserCheck, Thermometer, Clock, Sparkles,
  Calculator, FlaskConical, Scan, Edit3, Printer, Pill,
  LayoutDashboard, MessageSquare, Layers, BedDouble, Bell, ChevronRight,
  PanelLeftClose, PanelLeftOpen, Menu, Users, Search
} from 'lucide-react'
import {
  AdminMagneticButton,
  AdminSpotlightCard,
  AdminTitleCard
} from '@/components/admin/AdminPremiumPrimitives'

const normalizeReceptionTab = (raw: string | null | undefined): string => {
  if (!raw) return 'dashboard'
  const clean = raw.trim().toLowerCase()
  if (clean === 'patients' || clean === 'patient_reg') return 'patient_reg'
  if (clean === 'appointments' || clean === 'appointment') return 'appointment'
  if (clean === 'queue') return 'queue'
  if (clean === 'reports') return 'reports'
  if (clean === 'settings') return 'settings'
  if (clean === 'inpatients' || clean === 'wards' || clean === 'beds') return 'inpatients'
  if (clean === 'doctors') return 'doctors'
  if (clean === 'payments' || clean === 'billing') return 'payments'
  if (clean === 'notices') return 'notices'
  if (clean === 'messages') return 'messages'
  if (clean === 'dashboard') return 'dashboard'
  return clean
}

const getReceptionUrlPathForTab = (tab: string): string => {
  if (tab === 'patient_reg') return '/reception/patients'
  if (tab === 'appointment') return '/reception/appointments'
  return `/reception/${tab}`
}

function getInitialReceptionTab(pathname?: string | null): string {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search)
    const qTab = params.get('tab')
    if (qTab) return normalizeReceptionTab(qTab)
  }
  let path = pathname
  if (!path && typeof window !== 'undefined') {
    path = window.location.pathname
  }
  if (path) {
    const segments = path.split('/').filter(Boolean)
    if (segments.length >= 2) {
      return normalizeReceptionTab(segments[1])
    }
  }
  return 'dashboard'
}

export default function ReceptionDashboardPage() {
  const { user, isAuthenticated, isImpersonating, fetchCurrentUser, updateUserProfile, logout } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  // Tab & View State synchronized with URL
  const [activeTab, _setActiveTab] = useState<string>(() => getInitialReceptionTab(pathname))

  const setActiveTab = useCallback((newTabOrFn: string | ((prev: string) => string), updateUrl: boolean = true) => {
    _setActiveTab(prev => {
      const nextTab = typeof newTabOrFn === 'function' ? (newTabOrFn as (p: string) => string)(prev) : newTabOrFn
      const norm = normalizeReceptionTab(nextTab)
      if (updateUrl && typeof window !== 'undefined') {
        const targetPath = getReceptionUrlPathForTab(norm)
        if (window.location.pathname !== targetPath) {
          window.history.pushState({ tab: norm }, '', targetPath)
        }
      }
      return norm
    })
  }, [])
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  useEffect(() => {
    try {
      if (localStorage.getItem('naafic_reception_sidebar_collapsed') === 'true') {
        setSidebarCollapsed(true)
      }
    } catch {}
  }, [])
  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed(prev => {
      const next = !prev
      try {
        localStorage.setItem('naafic_reception_sidebar_collapsed', next ? 'true' : 'false')
      } catch {}
      return next
    })
  }, [])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const unreadMessagesCount = useUnreadMessagesCount()

  // Live Clock
  const [currentTimeString, setCurrentTimeString] = useState('')
  const [currentDateString, setCurrentDateString] = useState('')
  const [currentDateFormatted, setCurrentDateFormatted] = useState('')

  // Notifications & Profile Dropdown Refs for Click-Outside
  const notificationsRef = useRef<HTMLDivElement>(null)
  const profileMenuRef = useRef<HTMLDivElement>(null)

  // Notifications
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
  const [notifications, setNotifications] = useState<Array<{ id: number; title: string; detail: string; time: string; type: string; unread: boolean }>>([])

  // Call Queue Alert Banner / Toast
  const [callNotification, setCallNotification] = useState<{ token: string; name: string; doctor: string } | null>(null)
  const [paymentToastMessage, setPaymentToastMessage] = useState('')
  const [appointmentSuccessMessage, setAppointmentSuccessMessage] = useState('')

  // Profile Menu & Modal
  const [showProfileMenu, setShowProfileMenu] = useState(false)
  const [showProfileModal, setShowProfileModal] = useState(false)
  const [profileModalTab, setProfileModalTab] = useState<'profile' | 'password'>('profile')

  // Helper: Exclude expenses and staff salaries from Reception Portal entirely (Admin Payments only)
  const isExpensePayment = (p: any): boolean => {
    if (!p) return false
    const amt = Number(p.amount) || 0
    if (amt < 0) return true
    const combined = `${p.service_type || ''} ${p.services_summary || p.servicesSummary || ''} ${p.department || ''} ${p.category || ''}`.toLowerCase()
    if (
      combined.includes('salary') ||
      combined.includes('payroll') ||
      combined.includes('expense') ||
      combined.includes('refund') ||
      p.service_type === 'Staff Salary' ||
      p.service_type === 'Expense' ||
      p.category === 'EXPENSE' ||
      p.category === 'SALARY'
    ) {
      return true
    }
    return false
  }

  // Entity Lists
  const [patients, setPatients] = useState<PatientType[]>([])
  const [appointments, setAppointments] = useState<AppointmentType[]>([])
  const [queueVisits, setQueueVisits] = useState<QueueVisitType[]>([])
  const [payments, _setPayments] = useState<PaymentType[]>([])
  const setPayments = useCallback((action: React.SetStateAction<PaymentType[]>) => {
    _setPayments(prev => {
      const next = typeof action === 'function' ? action(prev) : action
      if (!Array.isArray(next)) return []
      // Filter out expense payments, then deduplicate by ID so totals are always accurate
      const filtered = next.filter(p => !isExpensePayment(p))
      const seen = new Set<number | string>()
      return filtered.filter(p => {
        const key = p.id ?? p.invoice_no ?? p.invoiceNo
        if (key === undefined || key === null) return true // keep if no ID
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
    })
  }, [])

  const [labRequests, setLabRequests] = useState<any[]>([])
  const [radiologyRequests, setRadiologyRequests] = useState<RadiologyRequestType[]>([])
  const [prescriptions, setPrescriptions] = useState<any[]>([])
  const [notices, setNotices] = useState<NoticeType[]>([])
  const [availableDoctors, setAvailableDoctors] = useState<any[]>([])

  // Live Doctor Intercom & Messaging State
  const [receptionChatList, setReceptionChatList] = useState<ChatMessageType[]>([])
  const [receptionChatInput, setReceptionChatInput] = useState('')
  const [receptionChatDept, setReceptionChatDept] = useState('Cardiology')
  const [receptionChatUrgent, setReceptionChatUrgent] = useState(false)
  const [receptionChatPatient, setReceptionChatPatient] = useState('')
  const [receptionChatLoading, setReceptionChatLoading] = useState(false)

  const [docSearchQuery, setDocSearchQuery] = useState('')
  const [docDeptFilter, setDocDeptFilter] = useState('ALL')
  const [patSearchQuery, setPatSearchQuery] = useState('')
  const [docViewMode, setDocViewMode] = useState<'grid' | 'table'>('grid')
  const [docCurrentPage, setDocCurrentPage] = useState(1)
  const docPageSize = 10

  const [doctorForm, setDoctorForm] = useState({
    name: '',
    dept: 'Cardiology',
    phone: '',
    email: '',
    room: 'Room 101',
    shift: 'Morning (8am-2pm)',
    status: 'Available Today'
  })

  // Doctor Profile Modal State in Reception
  const [selectedDoctorProfile, setSelectedDoctorProfile] = useState<any | null>(null)
  const [showDoctorProfileModal, setShowDoctorProfileModal] = useState(false)
  const [activeDoctorProfileTab, setActiveDoctorProfileTab] = useState<'overview' | 'queue' | 'schedule' | 'activity'>('overview')

  const openDoctorProfileModal = (doc: any) => {
    setSelectedDoctorProfile(doc)
    setActiveDoctorProfileTab('overview')
    setShowDoctorProfileModal(true)
  }

  // Check-In Fee & Queue Dispatch Modal State
  const [checkInPaymentModal, setCheckInPaymentModal] = useState<{
    isOpen: boolean
    patient: PatientType | null
    appointment?: AppointmentType | null
    doctor: string
    department: string
    feeAmount: number | string
    paymentMethod: string
    notes: string
    isSubmitting: boolean
  }>({
    isOpen: false,
    patient: null,
    appointment: null,
    doctor: 'Unassigned',
    department: 'General OPD',
    feeAmount: 5,
    paymentMethod: 'Cash',
    notes: '',
    isSubmitting: false
  })

  // Searches & Pagination
  const [directorySearch, setDirectorySearch] = useState('')
  const [directoryTypeFilter, setDirectoryTypeFilter] = useState<'ALL' | 'OUTPATIENT' | 'INPATIENT'>('ALL')
  const [directoryQueueFilter, setDirectoryQueueFilter] = useState<'ALL' | 'QUEUED' | 'NOT_QUEUED' | 'PASSED'>('ALL')
  const [dirCurrentPage, setDirCurrentPage] = useState(1)
  const dirPageSize = 10
  const [overviewDirPage, setOverviewDirPage] = useState(1)
  const overviewDirPageSize = 10

  const [aptSearchQuery, setAptSearchQuery] = useState('')
  const [aptStatusFilter, setAptStatusFilter] = useState<'ALL' | 'Waiting' | 'Arrived' | 'Scheduled' | 'Confirmed' | 'Completed' | 'Pending' | 'Cancelled'>('ALL')
  const [aptCurrentPage, setAptCurrentPage] = useState(1)
  const aptPageSize = 10

  const [queueSearch, setQueueSearch] = useState('')
  const [queueStatusFilter, setQueueStatusFilter] = useState<'WAITING' | 'SIGNED' | 'ALL'>('WAITING')
  const [queueCurrentPage, setQueueCurrentPage] = useState(1)
  const queuePageSize = 10

  // Persistent Desk Settings
  const [deskSettings, setDeskSettings] = useState<{
    autoCallAudio: boolean
    autoTokenGen: boolean
    requirePhone: boolean
    autoPrintReceipt: boolean
  }>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('hms_reception_settings')
        if (saved) return JSON.parse(saved)
      } catch (e) { }
    }
    return { autoCallAudio: true, autoTokenGen: true, requirePhone: false, autoPrintReceipt: false }
  })

  const updateDeskSetting = (key: 'autoCallAudio' | 'autoTokenGen' | 'requirePhone' | 'autoPrintReceipt', val: boolean) => {
    setDeskSettings(prev => {
      const next = { ...prev, [key]: val }
      if (typeof window !== 'undefined') {
        localStorage.setItem('hms_reception_settings', JSON.stringify(next))
      }
      return next
    })
  }

  // Reports Workspace Filter
  const [reportsDateFilter, setReportsDateFilter] = useState<'TODAY' | 'WEEK' | 'MONTH' | 'ALL'>('TODAY')

  // Payments & Billing Workspace Filter & Categorization
  const [paymentCategory, setPaymentCategory] = useState<'DIAGNOSTICS' | 'LAB' | 'RADIOLOGY' | 'MEDICATION' | 'GENERAL' | 'ALL'>('DIAGNOSTICS')
  const [diagModalityFilter, setDiagModalityFilter] = useState<'ALL' | 'LAB' | 'RADIOLOGY'>('ALL')
  const [diagPaymentFilter, setDiagPaymentFilter] = useState<'ALL' | 'UNPAID' | 'PAID'>('UNPAID')
  const [diagDateFilter, setDiagDateFilter] = useState<'ALL' | 'TODAY' | 'WEEK'>('ALL')
  const [diagDoctorFilter, setDiagDoctorFilter] = useState<string>('ALL')
  const [diagSearchQuery, setDiagSearchQuery] = useState<string>('')
  const [diagCurrentPage, setDiagCurrentPage] = useState<number>(1)
  const diagPageSize = 8

  // Medication Orders Pricing & Payment State (Exactly like Laboratory and Radiology)
  const [isMedicationPaymentModalOpen, setIsMedicationPaymentModalOpen] = useState<boolean>(false)
  const [medicationPaymentPatient, setMedicationPaymentPatient] = useState<any>(null)
  const [medicationPricingRows, setMedicationPricingRows] = useState<Array<{
    id: string
    prescriptionId: number | string
    name: string
    quantity: number
    unitPrice: number
    discount: number
    notes: string
  }>>([])
  const [medicationFee, setMedicationFee] = useState<number>(0)
  const [medicationPaymentStatus, setMedicationPaymentStatus] = useState<'Unpaid' | 'Paid'>('Unpaid')
  const [medicationPaymentMethod, setMedicationPaymentMethod] = useState<string>('Cash')
  const [medicationModalMode, setMedicationModalMode] = useState<'CALCULATE' | 'APPROVE'>('CALCULATE')
  const [medSearchQuery, setMedSearchQuery] = useState<string>('')
  const [medPaymentFilter, setMedPaymentFilter] = useState<'ALL' | 'UNPAID' | 'PAID'>('ALL')


  // Unified Diagnostic Payment Screen (Modal) State
  const [isUnifiedPaymentModalOpen, setIsUnifiedPaymentModalOpen] = useState<boolean>(false)
  const [unifiedPaymentPatient, setUnifiedPaymentPatient] = useState<any>(null)
  const [unifiedLabRows, setUnifiedLabRows] = useState<Array<{
    id: string
    orderId: number
    selected: boolean
    name: string
    price: number | string
    department: 'Laboratory'
    notes: string
  }>>([])
  const [unifiedRadRows, setUnifiedRadRows] = useState<Array<{
    id: string
    orderId: number
    selected: boolean
    name: string
    price: number | string
    department: 'Radiology'
    notes: string
  }>>([])
  const [unifiedCalcLabTotal, setUnifiedCalcLabTotal] = useState<number>(0)
  const [unifiedCalcRadTotal, setUnifiedCalcRadTotal] = useState<number>(0)
  const [unifiedCalcGrandTotal, setUnifiedCalcGrandTotal] = useState<number>(0)
  const [unifiedCalcStatus, setUnifiedCalcStatus] = useState<'Pending Pricing' | 'Calculated' | 'Paid'>('Pending Pricing')
  const [unifiedPaymentMethod, setUnifiedPaymentMethod] = useState<string>('Cash')
  const [unifiedDiscount, setUnifiedDiscount] = useState<number | string>(0)
  const [unifiedCompletedReceipt, setUnifiedCompletedReceipt] = useState<any>(null)
  const [unifiedModalMode, setUnifiedModalMode] = useState<'CALCULATE' | 'APPROVE'>('CALCULATE')

  // Diagnostic Requested Tests & Scans Quick-View Modal
  const [viewingDiagnosticModal, setViewingDiagnosticModal] = useState<{
    patientId: string
    patientName: string
    doctorName: string
    requestedDate: string
    urgency: string
    labTests: string[]
    radScans: string[]
    totalFee: number
    isPaid: boolean
  } | null>(null)

  const [labSubFilter, setLabSubFilter] = useState<'ALL' | 'UNPAID' | 'PAID'>('UNPAID')
  const [radSubFilter, setRadSubFilter] = useState<'ALL' | 'UNPAID' | 'PAID'>('UNPAID')
  const [generalSubFilter, setGeneralSubFilter] = useState<'ALL' | 'UNPAID' | 'PAID'>('ALL')
  const [paymentsSearchQuery, setPaymentsSearchQuery] = useState('')
  const [paymentsCurrentPage, setPaymentsCurrentPage] = useState(1)
  const paymentsPageSize = 8

  // Active Modals: 'patient' | 'edit_patient' | 'appointment' | 'payment' | 'edit_payment' | 'report' | 'notice' | 'print_card' | 'print_invoice' | 'view_patient' | null
  const [activeModal, setActiveModal] = useState<string | null>(null)
  const [selectedPatientForPrint, setSelectedPatientForPrint] = useState<any>(null)
  const [selectedAppointmentForPrint, setSelectedAppointmentForPrint] = useState<AppointmentSlipData | null>(null)
  const [printSlipFormat, setPrintSlipFormat] = useState<'thermal_80mm' | 'id_card'>('thermal_80mm')
  const [selectedPatientForView, setSelectedPatientForView] = useState<any>(null)
  const [editingPatient, setEditingPatient] = useState<any>(null)
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null)
  const [editingPayment, setEditingPayment] = useState<any>(null)
  const [paymentModalError, setPaymentModalError] = useState('')

  // Duplicate Patient Detection State
  const [duplicateDetectedPatient, setDuplicateDetectedPatient] = useState<any | null>(null)
  const [showDuplicateModal, setShowDuplicateModal] = useState<boolean>(false)
  const [duplicateReason, setDuplicateReason] = useState<string>('')
  const [liveDuplicate, setLiveDuplicate] = useState<any | null>(null)
  const [isCheckingDuplicate, setIsCheckingDuplicate] = useState<boolean>(false)
  const [viewPatientSource, setViewPatientSource] = useState<'duplicate_check' | null>(null)

  // Lab Pricing & Dispatch Modal State
  const [masterLabTests, setMasterLabTests] = useState<LabTestMasterItem[]>([])
  const [selectedLabForPricing, setSelectedLabForPricing] = useState<any>(null)
  const [labPricingItems, setLabPricingItems] = useState<{ id: string; name: string; price: number | string }[]>([])
  const [labPaymentMethod, setLabPaymentMethod] = useState('Cash')
  const [labDiscount, setLabDiscount] = useState<number | string>(0)

  // Radiology Pricing & Dispatch Modal State
  const [selectedRadForPricing, setSelectedRadForPricing] = useState<any>(null)
  const [radPricingItems, setRadPricingItems] = useState<{ id: string; name: string; price: number | string }[]>([])
  const [radPaymentMethod, setRadPaymentMethod] = useState('Cash')
  const [radDiscount, setRadDiscount] = useState<number | string>(0)

  // Appointment Cancellation Modal State (Refund vs No Refund)
  const [cancellingAppointment, setCancellingAppointment] = useState<AppointmentType | null>(null)
  const [cancelRefundAmount, setCancelRefundAmount] = useState<string>('5')
  const [isCancellingApt, setIsCancellingApt] = useState(false)

  // Attractive Clinical Notice Dialog State (Replaces native browser alert)
  const [clinicalNotice, setClinicalNotice] = useState<{
    isOpen: boolean
    title: string
    message: string
    type?: 'warning' | 'error' | 'info' | 'success'
  } | null>(null)

  const showNotice = (title: string, message: string, type: 'warning' | 'error' | 'info' | 'success' = 'warning') => {
    setClinicalNotice({ isOpen: true, title, message, type })
    playRealtimeSound('ping')
  }

  // Pending doctor selections per queue visit before clicking "Sign"
  const [pendingDoctorSelections, setPendingDoctorSelections] = useState<Record<string | number, string>>({})
  const [signingQueueId, setSigningQueueId] = useState<string | number | null>(null)
  const [isUpdatingPatientDoctor, setIsUpdatingPatientDoctor] = useState(false)

  const handleUpdatePatientDoctorInViewModal = async (doctorName: string) => {
    if (!selectedPatientForView) return
    const patId = selectedPatientForView.id || selectedPatientForView.patient_id || selectedPatientForView.patientId
    if (!patId) return

    try {
      setIsUpdatingPatientDoctor(true)
      const cleanDoc = doctorName && doctorName !== 'UNASSIGNED' ? doctorName.trim() : null
      await receptionService.updatePatient(patId, {
        assigned_doctor: cleanDoc
      })

      setSelectedPatientForView((prev: any) => prev ? ({
        ...prev,
        assigned_doctor: cleanDoc,
        doctor: cleanDoc
      }) : null)

      setPatients(prev => prev.map(p => {
        if (p.id === selectedPatientForView.id || p.patient_id === selectedPatientForView.patient_id) {
          return { ...p, assigned_doctor: cleanDoc, doctor: cleanDoc }
        }
        return p
      }))

      setPaymentToastMessage(cleanDoc ? `✓ Assigned to ${cleanDoc}` : '✓ Doctor assignment cleared')
      setTimeout(() => setPaymentToastMessage(''), 3500)
    } catch (err: any) {
      console.error('Failed to update patient doctor:', err)
      showNotice('Assignment Error', 'Failed to update assigned doctor for patient.', 'error')
    } finally {
      setIsUpdatingPatientDoctor(false)
    }
  }

  // Blood group options
  const bloodGroupOptions = ['Unknown', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

  // Forms State
  const [patientForm, setPatientForm] = useState({
    name: '',
    gender: 'Male',
    bloodGroup: 'Unknown',
    age: '',
    ageUnit: 'Years' as 'Years' | 'Months' | 'Days',
    phone: '',
    address: '',
    patientType: 'OUTPATIENT',
    recordVitals: false,
    collectRegFee: true,
    regFeeAmount: '5',
    paymentMethod: 'EVC Plus',
    paymentStatus: 'Paid',
    vitals: {
      bp: '',
      temperature: '',
      pulse: '',
      spo2: '',
      respRate: '',
      weight: '',
      height: ''
    }
  })

  // Helper for today's local date string (YYYY-MM-DD)
  const getTodayLocalDateStr = (): string => {
    const now = new Date()
    const y = now.getFullYear()
    const m = String(now.getMonth() + 1).padStart(2, '0')
    const d = String(now.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }

  // Converts 12-hour formatted time ("10:30 AM", "02:45 PM") to 24-hour ("10:30", "14:45") for <input type="time">
  const formatTimeTo24H = (timeStr?: string): string => {
    if (!timeStr) return ''
    const trimmed = timeStr.trim()
    if (/^\d{1,2}:\d{2}$/.test(trimmed)) {
      const [h, m] = trimmed.split(':')
      return `${h.padStart(2, '0')}:${m}`
    }
    const match = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i)
    if (match) {
      let hours = parseInt(match[1], 10)
      const minutes = match[2]
      const period = (match[3] || 'AM').toUpperCase()
      if (period === 'PM' && hours < 12) hours += 12
      if (period === 'AM' && hours === 12) hours = 0
      return `${String(hours).padStart(2, '0')}:${minutes}`
    }
    return ''
  }

  // Converts 24-hour time ("14:45") or raw time string to readable 12-hour ("02:45 PM")
  const formatTimeTo12H = (time24?: string): string => {
    if (!time24) return ''
    const trimmed = time24.trim()
    if (/AM|PM/i.test(trimmed)) return trimmed
    const match = trimmed.match(/^(\d{1,2}):(\d{2})$/)
    if (!match) return trimmed
    let hours = parseInt(match[1], 10)
    const minutes = match[2]
    const period = hours >= 12 ? 'PM' : 'AM'
    hours = hours % 12
    if (hours === 0) hours = 12
    return `${String(hours).padStart(2, '0')}:${minutes} ${period}`
  }

  // Computes a smart default upcoming consultation time (e.g. rounded to next 15/30 min or default 10:00 AM)
  const getDefaultAppointmentTime = (): string => {
    const now = new Date()
    let mins = now.getMinutes()
    let hours = now.getHours()
    mins = Math.ceil((mins + 1) / 15) * 15
    if (mins >= 60) {
      mins = 0
      hours += 1
    }
    if (hours >= 24) hours = 9
    const period = hours >= 12 ? 'PM' : 'AM'
    let h12 = hours % 12
    if (h12 === 0) h12 = 12
    return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`
  }

  // Parse time into hour (1-12), minute ("00", "15", etc.), and period ("AM" | "PM")
  const parseTimeParts = (timeStr?: string): { hour: number; minute: string; period: 'AM' | 'PM' } => {
    const formatted = formatTimeTo12H(timeStr) || '10:00 AM'
    const match = formatted.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i)
    if (match) {
      let h = parseInt(match[1], 10)
      if (h <= 0) h = 12
      if (h > 12) h = h % 12 || 12
      return {
        hour: h,
        minute: match[2],
        period: (match[3] || 'AM').toUpperCase() as 'AM' | 'PM'
      }
    }
    return { hour: 10, minute: '00', period: 'AM' }
  }

  // Custom Interactive Time Picker State
  const [isTimePickerOpen, setIsTimePickerOpen] = useState(false)
  const timePickerRef = useRef<HTMLDivElement>(null)

  const [appointmentForm, setAppointmentForm] = useState({
    patientId: '',
    patientName: '',
    doctor: '',
    time: '10:00 AM',
    date: '',
    type: 'General Consultation',
    status: 'Waiting',
    fee: 10,
    payment_status: 'Paid',
    payment_method: 'Cash'
  })

  const [aptWsForm, setAptWsForm] = useState({
    selectedPatientId: '',
    assignedDoctor: '',
    date: '',
    time: '',
    visitType: 'General Consultation',
    status: 'Waiting',
    fee: 10,
    payment_status: 'Paid',
    payment_method: 'Cash'
  })

  // Quick Modal for collecting appointment fee at desk
  const [collectFeeModal, setCollectFeeModal] = useState<{
    isOpen: boolean
    apt: any | null
    paymentMethod: string
    paidAmount: number
    saving: boolean
  }>({
    isOpen: false,
    apt: null,
    paymentMethod: 'Cash',
    paidAmount: 0,
    saving: false
  })

  const [queueForm, setQueueForm] = useState({
    selectedPatientId: '',
    assignedDoctor: 'Unassigned'
  })

  const [paymentForm, setPaymentForm] = useState({
    selectedPatientId: '',
    patientName: '',
    patientId: '',
    doctorName: '',
    department: 'Cardiology',
    servicesSummary: 'Completed Consultation & Clinical Visit',
    consultationFee: 25,
    rxFee: 0,
    labFee: 0,
    method: 'EVC Plus',
    status: 'Paid'
  })

  // Selected fee category for viewing details: 'consultation' | 'prescriptions' | 'lab' | null
  const [activeFeeDetail, setActiveFeeDetail] = useState<'consultation' | 'prescriptions' | 'lab' | null>(null)

  // Detailed Full Prescription Sheet Modal State
  const [viewingPrescriptionDetail, setViewingPrescriptionDetail] = useState<{
    patientName: string
    patientId: string
    doctorName: string
    department: string
    date: string
    rxId: string
    paymentStatus?: string
    dispenseStatus?: string
    items: Array<{
      id: string | number
      rxId?: string
      name: string
      strength?: string
      dosageForm?: string
      dosage?: string
      route?: string
      frequency?: string
      duration?: string
      quantity?: number
      dispensedQuantity?: number
      unitPrice?: number
      totalPrice?: number
      doctor?: string
      date?: string
      status?: string
      paymentStatus?: string
      instructions?: string
    }>
    totalCost: number
  } | null>(null)

  const [noticeForm, setNoticeForm] = useState({
    title: '',
    content: '',
    type: 'General',
    targetRole: 'ALL'
  })

  // Clock effect
  useEffect(() => {
    const updateTime = () => {
      const now = new Date()
      setCurrentTimeString(now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }))
      setCurrentDateString(now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))
      setCurrentDateFormatted(now.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' }))
    }
    updateTime()
    const timer = setInterval(updateTime, 1000)
    return () => clearInterval(timer)
  }, [])

  // Load chat messages for reception intercom
  const loadReceptionChatMessages = useCallback(async (dept = receptionChatDept) => {
    try {
      const msgs = await chatService.getMessages({
        target_dept: dept,
        sender_dept: 'Reception'
      })
      if (Array.isArray(msgs)) {
        setReceptionChatList(msgs)
      }
    } catch (err) {
      console.warn('Error loading chat messages:', err)
    }
  }, [receptionChatDept])

  const silentSyncData = useCallback(async () => {
    try {
      const [pats, apts, queue, pays, labs, rads, pres, usersRes] = await Promise.allSettled([
        receptionService.getPatients(),
        receptionService.getAppointments(),
        receptionService.getQueueVisits(),
        receptionService.getPayments(),
        receptionService.getLabRequests(),
        radiologyService.getScanRequests(),
        pharmacyService.getPrescriptions(),
        userService.getUsers()
      ])

      if (pats.status === 'fulfilled' && Array.isArray(pats.value)) {
        setPatients(pats.value.map((p: any) => ({
          ...p,
          name: p.full_name || p.name || 'Patient',
          full_name: p.full_name || p.name || 'Patient',
          patientId: p.patient_id || p.patientId || `P-${String(p.id).padStart(4, '0')}`,
          patient_id: p.patient_id || p.patientId || `P-${String(p.id).padStart(4, '0')}`,
          bloodGroup: p.bloodGroup || p.blood_group || 'Unknown',
          blood_group: p.blood_group || p.bloodGroup || 'Unknown'
        })))
      }
      if (apts.status === 'fulfilled' && Array.isArray(apts.value)) setAppointments(apts.value)
      if (queue.status === 'fulfilled' && Array.isArray(queue.value)) setQueueVisits(queue.value)
      if (pays.status === 'fulfilled' && Array.isArray(pays.value)) setPayments(pays.value)
      if (labs.status === 'fulfilled' && Array.isArray(labs.value)) setLabRequests(labs.value)
      if (rads.status === 'fulfilled' && Array.isArray(rads.value)) setRadiologyRequests(rads.value)
      if (pres.status === 'fulfilled' && Array.isArray(pres.value)) setPrescriptions(pres.value)
      if (usersRes.status === 'fulfilled' && Array.isArray(usersRes.value)) {
        const dbDocs = usersRes.value
          .filter((u: any) => {
            const r = (u.role || '').toLowerCase()
            return r.includes('doctor') || r.includes('physician') || r.includes('cardio')
          })
          .map((u: any, idx: number) => {
            const nameLower = (u.full_name || u.name || '').toLowerCase()
            let defaultDocAvatar = '/avatars/doctor_ahmed.jpg'
            if (nameLower.includes('sarah') || nameLower.includes('wilson') || nameLower.includes('maryan') || nameLower.includes('deqa')) {
              defaultDocAvatar = '/avatars/doctor_sarah.jpg'
            } else if (nameLower.includes('fatima') || nameLower.includes('faduma') || nameLower.includes('farah') || nameLower.includes('sahra') || nameLower.includes('hodan')) {
              defaultDocAvatar = '/avatars/doctor_fatima.jpg'
            }
            const docAvatar = u.avatar_url || u.avatar || u.image || u.photo || defaultDocAvatar
            return {
              id: u.id || idx + 1,
              name: u.full_name || u.name || 'Doctor',
              dept: u.department || 'General Medicine',
              phone: u.phone || '+252 61 555 1010',
              room: `Room ${101 + idx}`,
              shift: 'Morning (8am-2pm)',
              status: u.status === 'Inactive' ? 'On Leave' : (u.status === 'Locked' ? 'On Call' : 'Available Today'),
              email: u.email || `${(u.full_name || 'doctor').toLowerCase().replace(/\s+/g, '.')}@hospital.so`,
              avatar: docAvatar,
              avatar_url: docAvatar
            }
          })
        setAvailableDoctors(dbDocs)
      }
      if (activeTab === 'messages') {
        loadReceptionChatMessages(receptionChatDept)
      }
    } catch (err) { }
  }, [activeTab, receptionChatDept, loadReceptionChatMessages])

  // Sub-1-Second Real-Time Synchronization Hook
  const { isLiveConnected, syncPulse } = useRealtimeSync({
    intervalMs: 60000,
    onRefresh: silentSyncData,
    onEvent: (event: RealtimePayload) => {
      if (event.type === HMS_EVENTS.PATIENT_CALLED) {
        playRealtimeSound('call')
        setCallNotification({
          token: event.tokenNo || 'A-101',
          name: event.patientName || 'Patient',
          doctor: `${event.doctorName || 'Doctor'} (${event.room || 'Room 101'})`
        })
        setTimeout(() => setCallNotification(null), 12000)
        // Instantly mark patient as Called in local queue visits so they are removed from the Reception queue immediately
        setQueueVisits(prev => prev.map(q => {
          const match = (event.queueId && q.id === event.queueId) ||
            (event.visitId && q.id === event.visitId) ||
            (event.tokenNo && (q.tokenNo === event.tokenNo || q.token_no === event.tokenNo)) ||
            (event.patientId && String(q.patient_id || q.patientId) === String(event.patientId))
          return match ? { ...q, status: 'Called' } : q
        }))
      } else if (event.type === HMS_EVENTS.QUEUE_UPDATED) {
        setQueueVisits(prev => prev.map(q => {
          const match = (event.queueId && q.id === event.queueId) ||
            (event.visitId && q.id === event.visitId) ||
            (event.tokenNo && (q.tokenNo === event.tokenNo || q.token_no === event.tokenNo)) ||
            (event.patientId && String(q.patient_id || q.patientId) === String(event.patientId))
          if (!match) return q
          const isRet = event.is_returned || event.visit_time === 'Returned' || event.time === 'Returned' || (event.status === 'Waiting' && (q.status === 'Called' || q.status === 'In Room'))
          return {
            ...q,
            status: event.status || q.status,
            visit_time: isRet ? 'Returned' : (event.visit_time || q.visit_time),
            time: isRet ? 'Returned' : (event.time || q.time),
            is_returned: isRet ? true : q.is_returned
          }
        }))
        if (event.status === 'Waiting') {
          playRealtimeSound('ping')
          setPaymentToastMessage(`↩ Patient ${event.patientName || 'Patient'} returned to Reception Waiting Queue`)
          setTimeout(() => setPaymentToastMessage(''), 5000)
        }
      } else if (event.type === HMS_EVENTS.LAB_UPDATED) {
        playRealtimeSound('ping')
        setPaymentToastMessage(`⚗️ ${event.message || 'New lab/radiology diagnostic test ordered by doctor'}`)
        setTimeout(() => setPaymentToastMessage(''), 7000)
      } else if (event.type === HMS_EVENTS.PRESCRIPTION_UPDATED) {
        playRealtimeSound('ping')
        setPaymentToastMessage(`💊 ${event.message || 'New medication order received from doctor'}`)
        setTimeout(() => setPaymentToastMessage(''), 6000)
        silentSyncData()
      } else if (event.type === HMS_EVENTS.PATIENT_REGISTERED || event.type === HMS_EVENTS.WARD_UPDATED || event.type === HMS_EVENTS.ADMISSION_UPDATED) {
        if (event.patientId && event.patientType) {
          const pType = String(event.patientType).toUpperCase()
          setPatients(prev => prev.map(p => {
            const match = (p.patient_id && String(p.patient_id).trim() === String(event.patientId).trim()) ||
              (p.patientId && String(p.patientId).trim() === String(event.patientId).trim())
            if (match) {
              return {
                ...p,
                patient_type: pType,
                patientType: pType
              }
            }
            return p
          }))
        }
        playRealtimeSound('ping')
        if (event.message) {
          setPaymentToastMessage(`📋 ${event.message}`)
          setTimeout(() => setPaymentToastMessage(''), 5000)
        }
        silentSyncData()
      } else if (event.type === HMS_EVENTS.PAYMENT_UPDATED) {
        playRealtimeSound('ping')
        setPaymentToastMessage(`💳 ${event.message || 'Payment updated'}`)
        setTimeout(() => setPaymentToastMessage(''), 5000)
      } else if (event.type === HMS_EVENTS.MESSAGE_SENT && (event.targetDept === 'Front Desk' || event.targetDept === 'Reception' || event.targetDept === 'ALL')) {
        playRealtimeSound('message')
        setAppointmentSuccessMessage(`💬 Doctor Message: "${event.message?.slice(0, 45)}..."`)
        setTimeout(() => setAppointmentSuccessMessage(''), 6000)
        loadReceptionChatMessages(receptionChatDept)
      } else if (event.type === HMS_EVENTS.DIRECT_ALERT) {
        playRealtimeSound('urgent')
        setAppointmentSuccessMessage(`🚨 URGENT: ${event.message}`)
        setTimeout(() => setAppointmentSuccessMessage(''), 8000)
      }
    }
  })


  // Auth & Initial Fetch
  useEffect(() => {
    const now = new Date()
    setCurrentDateString(now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))

    const storedToken = typeof window !== 'undefined' ? getTabToken() : null
    if (!isAuthenticated && !storedToken) {
      router.replace('/login')
    } else {
      if (!isImpersonating) fetchCurrentUser()
      loadAllReceptionData()
    }
  }, [isAuthenticated, isImpersonating])

  useEffect(() => {
    const handlePopState = () => {
      const tab = getInitialReceptionTab(window.location.pathname)
      _setActiveTab(tab)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    const tab = getInitialReceptionTab(pathname)
    _setActiveTab(tab)
  }, [pathname])

  const loadAllReceptionData = async () => {
    setLoading(true)
    try {
      const [pats, apts, queue, pays, nots, labs, rads, usersRes, masterTestsRes, presRes] = await Promise.allSettled([
        receptionService.getPatients(),
        receptionService.getAppointments(),
        receptionService.getQueueVisits(),
        receptionService.getPayments(),
        receptionService.getNotices(),
        receptionService.getLabRequests(),
        radiologyService.getScanRequests(),
        userService.getUsers(),
        labTestService.getLabTests(),
        pharmacyService.getPrescriptions()
      ])

      if (pats.status === 'fulfilled' && Array.isArray(pats.value)) {
        setPatients(pats.value.map((p: any) => ({
          ...p,
          name: p.full_name || p.name || 'Patient',
          full_name: p.full_name || p.name || 'Patient',
          patientId: p.patient_id || p.patientId || `P-${String(p.id).padStart(4, '0')}`,
          patient_id: p.patient_id || p.patientId || `P-${String(p.id).padStart(4, '0')}`,
          bloodGroup: p.bloodGroup || p.blood_group || 'Unknown',
          blood_group: p.blood_group || p.bloodGroup || 'Unknown'
        })))
      }
      if (apts.status === 'fulfilled' && Array.isArray(apts.value)) setAppointments(apts.value)
      if (queue.status === 'fulfilled' && Array.isArray(queue.value)) setQueueVisits(queue.value)
      if (pays.status === 'fulfilled' && Array.isArray(pays.value)) setPayments(pays.value)
      if (nots.status === 'fulfilled' && Array.isArray(nots.value)) setNotices(nots.value)
      if (labs.status === 'fulfilled' && Array.isArray(labs.value)) setLabRequests(labs.value)
      if (rads.status === 'fulfilled' && Array.isArray(rads.value)) setRadiologyRequests(rads.value)
      if (masterTestsRes.status === 'fulfilled' && Array.isArray(masterTestsRes.value)) setMasterLabTests(masterTestsRes.value)
      if (presRes.status === 'fulfilled' && Array.isArray(presRes.value)) setPrescriptions(presRes.value)

      if (usersRes.status === 'fulfilled' && Array.isArray(usersRes.value)) {
        const dbDocs = usersRes.value
          .filter((u: any) => {
            const r = (u.role || '').toLowerCase()
            return r.includes('doctor') || r.includes('physician') || r.includes('cardio')
          })
          .map((u: any, idx: number) => {
            const nameLower = (u.full_name || u.name || '').toLowerCase()
            let defaultDocAvatar = '/avatars/doctor_ahmed.jpg'
            if (nameLower.includes('sarah') || nameLower.includes('wilson') || nameLower.includes('maryan') || nameLower.includes('deqa')) {
              defaultDocAvatar = '/avatars/doctor_sarah.jpg'
            } else if (nameLower.includes('fatima') || nameLower.includes('faduma') || nameLower.includes('farah') || nameLower.includes('sahra') || nameLower.includes('hodan')) {
              defaultDocAvatar = '/avatars/doctor_fatima.jpg'
            }
            const docAvatar = u.avatar_url || u.avatar || u.image || u.photo || defaultDocAvatar
            return {
              id: u.id || idx + 1,
              name: u.full_name || u.name || 'Doctor',
              dept: u.department || 'General Medicine',
              phone: u.phone || '+252 61 555 1010',
              room: `Room ${101 + idx}`,
              shift: 'Morning (8am-2pm)',
              status: u.status === 'Inactive' ? 'On Leave' : (u.status === 'Locked' ? 'On Call' : 'Available Today'),
              email: u.email || `${(u.full_name || 'doctor').toLowerCase().replace(/\s+/g, '.')}@hospital.so`,
              avatar: docAvatar,
              avatar_url: docAvatar
            }
          })
        setAvailableDoctors(dbDocs)
      }

      loadReceptionChatMessages(receptionChatDept)
    } catch (err) {
      console.warn('Error loading reception data:', err)
    } finally {
      setLoading(false)
    }
  }

  // Helper to dynamically resolve standard radiology modality pricing
  const resolveRadiologyPrice = (scanType: string, bodyPart?: string) => {
    const clean = (scanType || '').toLowerCase()
    if (clean.includes('mri') || clean.includes('magnetic')) return 90.0
    if (clean.includes('ct') || clean.includes('computed') || clean.includes('tomography')) return 65.0
    if (clean.includes('ultra') || clean.includes('usg') || clean.includes('echo') || clean.includes('doppler')) return 40.0
    if (clean.includes('x-ray') || clean.includes('xray') || clean.includes('radiograph')) return 35.0
    return 35.0
  }

  // Open the Smart Unified Diagnostic Payment Calculation Screen
  const openUnifiedDiagnosticPaymentModal = (
    patientId: string | number,
    initialOrderId?: number,
    targetDept?: 'Laboratory' | 'Radiology',
    initialMode?: 'CALCULATE' | 'APPROVE'
  ) => {
    const p = patients.find(pat => String(pat.patient_id || pat.patientId || pat.id) === String(patientId))
    const labOrdersForPatient = labRequests.filter(l => String(l.patient_id || l.patientId) === String(patientId))
    const radOrdersForPatient = radiologyRequests.filter(r => String(r.patient_id || r.patientId) === String(patientId))

    const patientName = p?.name || p?.full_name || labOrdersForPatient[0]?.patient_name || radOrdersForPatient[0]?.patient_name || 'Patient'
    const doctorName = p?.assigned_doctor || labOrdersForPatient[0]?.doctor_name || radOrdersForPatient[0]?.doctor_name || 'Attending Doctor'
    const phone = p?.phone || 'N/A'

    setUnifiedPaymentPatient({
      id: p?.id || patientId,
      patient_id: patientId,
      name: patientName,
      doctor_name: doctorName,
      phone: phone
    })

    // 1. Build Lab Rows for pending/unpaid orders (or specific order if already paid/viewing)
    const activeLabOrders = labOrdersForPatient.filter(l => {
      if (initialOrderId && l.id === initialOrderId) return true
      return (l.payment_status || '').toUpperCase() !== 'PAID'
    })

    const labRows: Array<{
      id: string
      orderId: number
      selected: boolean
      name: string
      price: number | string
      department: 'Laboratory'
      notes: string
    }> = []

    activeLabOrders.forEach(lab => {
      const rawStr = lab.test_names || lab.testNames || 'CBC'
      const hasCbc = rawStr.toLowerCase().includes('cbc') ||
        rawStr.toLowerCase().includes('full blood count') ||
        rawStr.toLowerCase().includes('complete blood count')

      if (lab.test_prices_json) {
        try {
          const parsed = typeof lab.test_prices_json === 'string' ? JSON.parse(lab.test_prices_json) : lab.test_prices_json
          if (Array.isArray(parsed) && parsed.length > 0) {
            // When CBC is ordered: show as ONE test and has ONE field of money calculation
            if (hasCbc) {
              const cbcItem = parsed.find((it: any) => {
                const n = (it.name || it.test_name || '').toLowerCase()
                return n.includes('cbc') || n.includes('full blood count')
              })
              const existingFee = lab.total_fee !== undefined && Number(lab.total_fee) > 0
                ? Number(lab.total_fee)
                : (cbcItem?.price !== undefined ? cbcItem.price : labTestService.resolveTestPrice('CBC', masterLabTests))

              labRows.push({
                id: `lab-${lab.id}-cbc`,
                orderId: lab.id,
                selected: true,
                name: 'CBC (Full Blood Count)',
                price: existingFee,
                department: 'Laboratory',
                notes: lab.notes || ''
              })
              return
            }

            parsed.forEach((it: any, idx: number) => {
              labRows.push({
                id: it.id || `lab-${lab.id}-${idx}`,
                orderId: lab.id,
                selected: true,
                name: it.name || it.test_name || 'Test',
                price: it.price !== undefined ? it.price : labTestService.resolveTestPrice(it.name || it.test_name, masterLabTests),
                department: 'Laboratory',
                notes: it.notes || lab.notes || ''
              })
            })
            return
          }
        } catch (e) { }
      }

      // If no test_prices_json or fresh order:
      if (hasCbc) {
        const defaultFee = lab.total_fee !== undefined && Number(lab.total_fee) > 0
          ? Number(lab.total_fee)
          : labTestService.resolveTestPrice('CBC', masterLabTests)

        labRows.push({
          id: `lab-${lab.id}-cbc`,
          orderId: lab.id,
          selected: true,
          name: 'CBC (Full Blood Count)',
          price: defaultFee,
          department: 'Laboratory',
          notes: lab.notes || ''
        })
        return
      }

      const testNames = rawStr.split(/[,&+]/).map((s: string) => s.trim()).filter(Boolean)
      if (testNames.length === 0) testNames.push('CBC')
      testNames.forEach((t: string, idx: number) => {
        labRows.push({
          id: `lab-${lab.id}-${idx}-${Date.now()}`,
          orderId: lab.id,
          selected: true,
          name: t,
          price: labTestService.resolveTestPrice(t, masterLabTests),
          department: 'Laboratory',
          notes: lab.notes || ''
        })
      })
    })

    // 2. Build Radiology Rows for pending/unpaid orders
    const activeRadOrders = radOrdersForPatient.filter(r => {
      if (initialOrderId && r.id === initialOrderId) return true
      return (r.payment_status || '').toUpperCase() !== 'PAID'
    })

    const radRows: Array<{
      id: string
      orderId: number
      selected: boolean
      name: string
      price: number | string
      department: 'Radiology'
      notes: string
    }> = []

    activeRadOrders.forEach(rad => {
      if (rad.test_prices_json) {
        try {
          const parsed = typeof rad.test_prices_json === 'string' ? JSON.parse(rad.test_prices_json) : rad.test_prices_json
          if (Array.isArray(parsed) && parsed.length > 0) {
            parsed.forEach((it: any, idx: number) => {
              radRows.push({
                id: it.id || `rad-${rad.id}-${idx}`,
                orderId: rad.id,
                selected: true,
                name: it.name || it.scan_type || 'Scan',
                price: it.price !== undefined ? it.price : resolveRadiologyPrice(it.name || it.scan_type, rad.body_part),
                department: 'Radiology',
                notes: it.notes || rad.clinical_reason || ''
              })
            })
            return
          }
        } catch (e) { }
      }

      const rawStr = rad.scan_type || rad.scanType || 'X-Ray Chest PA'
      const bodyPart = rad.body_part || rad.bodyPart || 'Chest'
      const scans = rawStr.split(/[,&+]/).map((s: string) => s.trim()).filter(Boolean)
      if (scans.length === 0) scans.push(rawStr)
      scans.forEach((s: string, idx: number) => {
        radRows.push({
          id: `rad-${rad.id}-${idx}-${Date.now()}`,
          orderId: rad.id,
          selected: true,
          name: `${s}${bodyPart && !s.toLowerCase().includes(bodyPart.toLowerCase()) ? ` (${bodyPart})` : ''}`,
          price: resolveRadiologyPrice(s, bodyPart),
          department: 'Radiology',
          notes: rad.clinical_reason || ''
        })
      })
    })

    setUnifiedLabRows(labRows)
    setUnifiedRadRows(radRows)

    const activeLab = (diagModalityFilter === 'ALL' || diagModalityFilter === 'LAB') ? labRows : []
    const activeRad = (diagModalityFilter === 'ALL' || diagModalityFilter === 'RADIOLOGY') ? radRows : []
    const labSum = activeLab.reduce((sum, i) => sum + (Number(i.price) || 0), 0)
    const radSum = activeRad.reduce((sum, i) => sum + (Number(i.price) || 0), 0)

    setUnifiedCalcLabTotal(labSum)
    setUnifiedCalcRadTotal(radSum)
    setUnifiedCalcGrandTotal(labSum + radSum)
    setUnifiedDiscount(0)
    setUnifiedPaymentMethod('Cash')
    setUnifiedCompletedReceipt(null)

    const allPaid = (activeLabOrders.length > 0 || activeRadOrders.length > 0) &&
      activeLabOrders.every(l => (l.payment_status || '').toUpperCase() === 'PAID') &&
      activeRadOrders.every(r => (r.payment_status || '').toUpperCase() === 'PAID')

    const hasCalculated = activeLabOrders.some(l => (l.total_fee || 0) > 0 || l.calculated_at) ||
      activeRadOrders.some(r => (r.total_fee || 0) > 0 || r.calculated_at)

    if (allPaid) {
      setUnifiedCalcStatus('Paid')
    } else if (hasCalculated) {
      setUnifiedCalcStatus('Calculated')
    } else {
      setUnifiedCalcStatus('Pending Pricing')
    }

    if (initialMode) {
      setUnifiedModalMode(initialMode)
    } else if (hasCalculated || allPaid) {
      setUnifiedModalMode('APPROVE')
    } else {
      setUnifiedModalMode('CALCULATE')
    }

    setIsUnifiedPaymentModalOpen(true)
  }

  // Row update handlers
  const handleUpdateUnifiedRow = (
    dept: 'Laboratory' | 'Radiology',
    id: string,
    field: 'name' | 'price' | 'notes' | 'selected',
    value: any
  ) => {
    if (dept === 'Laboratory') {
      // Laboratory test prices are FIXED from lab_test_master and cannot be manually altered at Reception
      if (field === 'price') return
      setUnifiedLabRows(prev => prev.map(row => {
        if (row.id === id) {
          const nextRow = {
            ...row,
            [field]: value
          }
          if (field === 'name') {
            nextRow.price = labTestService.resolveTestPrice(String(value || ''), masterLabTests)
          }
          return nextRow
        }
        return row
      }))
    } else {
      setUnifiedRadRows(prev => prev.map(row => {
        if (row.id === id) {
          return {
            ...row,
            [field]: field === 'price' ? (value === '' ? '' : Number(value)) : value
          }
        }
        return row
      }))
    }
  }

  const handleAddUnifiedRow = (dept: 'Laboratory' | 'Radiology') => {
    if (dept === 'Laboratory') {
      setUnifiedLabRows(prev => [
        ...prev,
        {
          id: `lab-custom-${Date.now()}-${prev.length}`,
          orderId: prev[0]?.orderId || 0,
          selected: true,
          name: '',
          price: 10.0,
          department: 'Laboratory',
          notes: ''
        }
      ])
    } else {
      setUnifiedRadRows(prev => [
        ...prev,
        {
          id: `rad-custom-${Date.now()}-${prev.length}`,
          orderId: prev[0]?.orderId || 0,
          selected: true,
          name: '',
          price: 35.0,
          department: 'Radiology',
          notes: ''
        }
      ])
    }
  }

  const handleRemoveUnifiedRow = (dept: 'Laboratory' | 'Radiology', id: string) => {
    if (dept === 'Laboratory') {
      setUnifiedLabRows(prev => prev.filter(r => r.id !== id))
    } else {
      setUnifiedRadRows(prev => prev.filter(r => r.id !== id))
    }
  }

  // Real-time live totals for the active modal based on visible filtered items
  const activeModalLabItems = useMemo(() => {
    if (diagModalityFilter === 'RADIOLOGY') return []
    return unifiedLabRows.filter(r => r.selected && r.name.trim())
  }, [unifiedLabRows, diagModalityFilter])

  const activeModalRadItems = useMemo(() => {
    if (diagModalityFilter === 'LAB') return []
    return unifiedRadRows.filter(r => r.selected && r.name.trim())
  }, [unifiedRadRows, diagModalityFilter])

  const liveLabTotal = useMemo(() => {
    return activeModalLabItems.reduce((sum, r) => sum + (Number(r.price) || 0), 0)
  }, [activeModalLabItems])

  const liveRadTotal = useMemo(() => {
    return activeModalRadItems.reduce((sum, r) => sum + (Number(r.price) || 0), 0)
  }, [activeModalRadItems])

  const liveGrandTotal = useMemo(() => {
    const sub = liveLabTotal + liveRadTotal
    const disc = Number(unifiedDiscount) || 0
    return Math.max(0, sub - disc)
  }, [liveLabTotal, liveRadTotal, unifiedDiscount])

  // Action: [ Calculate Total ] button
  const handleCalculateUnifiedTotal = async (proceedToApprove: boolean = false) => {
    if (activeModalLabItems.length === 0 && activeModalRadItems.length === 0) {
      alert('No diagnostic test items selected to calculate.')
      return
    }

    setSaving(true)
    try {
      const labSum = liveLabTotal
      const radSum = liveRadTotal
      const grandSum = liveGrandTotal

      setUnifiedCalcLabTotal(labSum)
      setUnifiedCalcRadTotal(radSum)
      setUnifiedCalcGrandTotal(grandSum)
      setUnifiedCalcStatus('Calculated')

      // Save calculated amounts to database for all included orders without approving payment
      // 1. Lab Orders
      const labByOrder: Record<number, typeof activeModalLabItems> = {}
      activeModalLabItems.forEach(item => {
        if (!labByOrder[item.orderId]) labByOrder[item.orderId] = []
        labByOrder[item.orderId].push(item)
      })

      for (const [orderIdStr, items] of Object.entries(labByOrder)) {
        const orderId = Number(orderIdStr)
        if (orderId > 0) {
          const orderTotal = items.reduce((sum, i) => sum + (Number(i.price) || 0), 0)
          const combinedNames = items.map(i => i.name).join(', ')
          const originalLab = labRequests.find(l => l.id === orderId)
          const targetTestNames = (originalLab?.test_names && originalLab.test_names.toLowerCase().includes('cbc'))
            ? originalLab.test_names
            : combinedNames
          await receptionService.updateLabRequest(orderId, {
            total_fee: orderTotal,
            test_prices_json: items,
            test_names: targetTestNames,
            payment_status: 'UNPAID',
            status: 'Pending'
          })
          setLabRequests(prev => prev.map(l => l.id === orderId ? { ...l, total_fee: orderTotal, test_prices_json: JSON.stringify(items), payment_status: 'UNPAID' } : l))
        }
      }

      // 2. Radiology Orders
      const radByOrder: Record<number, typeof activeModalRadItems> = {}
      activeModalRadItems.forEach(item => {
        if (!radByOrder[item.orderId]) radByOrder[item.orderId] = []
        radByOrder[item.orderId].push(item)
      })

      for (const [orderIdStr, items] of Object.entries(radByOrder)) {
        const orderId = Number(orderIdStr)
        if (orderId > 0) {
          const orderTotal = items.reduce((sum, i) => sum + (Number(i.price) || 0), 0)
          await radiologyService.updateScanRequest(orderId, {
            total_fee: orderTotal,
            test_prices_json: items,
            payment_status: 'UNPAID',
            status: 'Pending'
          })
          setRadiologyRequests(prev => prev.map(r => r.id === orderId ? { ...r, total_fee: orderTotal, test_prices_json: JSON.stringify(items), payment_status: 'UNPAID' } : r))
        }
      }

      // Audit Log
      try {
        await api.post('/audit-logs', {
          user_name: userName,
          user_role: 'RECEPTIONIST',
          action: 'CALCULATE_DIAGNOSTIC_TOTAL',
          entity: 'DIAGNOSTICS',
          entity_id: String(unifiedPaymentPatient?.patient_id || ''),
          details: `Calculated total diagnostic fee: Lab: $${labSum.toFixed(2)}, Radiology: $${radSum.toFixed(2)}, Grand Total: $${grandSum.toFixed(2)} for ${unifiedPaymentPatient?.name}. Status: Calculated (Unpaid).`
        })
      } catch (e) { }

      playRealtimeSound('ping')
      setPaymentToastMessage(`🧮 Diagnostic fees calculated: Grand Total $${grandSum.toFixed(2)}. Status: Calculated (Unpaid).`)
      setTimeout(() => setPaymentToastMessage(''), 5000)

      if (proceedToApprove) {
        setUnifiedModalMode('APPROVE')
      } else {
        setIsUnifiedPaymentModalOpen(false)
      }
    } catch (err: any) {
      alert(`Error saving calculation: ${err.message || 'Failed'}`)
    } finally {
      setSaving(false)
    }
  }

  // Action: [ Approve Payment ] button
  const handleApproveUnifiedPayment = async () => {
    // ── DUPLICATE PAYMENT GUARD ──────────────────────────────────────────────
    // If every selected order is already PAID, block re-submission silently.
    const allSelectedOrdersPaid =
      activeModalLabItems.length > 0 &&
      activeModalLabItems.every(i => {
        const order = labRequests.find(l => l.id === i.orderId)
        return order && (order.payment_status || '').toUpperCase() === 'PAID'
      }) &&
      (activeModalRadItems.length === 0 || activeModalRadItems.every(i => {
        const order = radiologyRequests.find(r => r.id === i.orderId)
        return order && (order.payment_status || '').toUpperCase() === 'PAID'
      }))

    if (allSelectedOrdersPaid) {
      alert('⚠️ This payment has already been processed. No duplicate payment will be created.')
      return
    }
    // ────────────────────────────────────────────────────────────────────────

    if (activeModalLabItems.length === 0 && activeModalRadItems.length === 0) {
      alert('Please select at least one laboratory test or radiology scan.')
      return
    }

    // Validate all selected tests have valid names and prices (> 0)
    const invalidLabName = activeModalLabItems.filter(i => !validateNonNumericText(i.name, 'Test name', 2, 120, true).valid)
    const invalidRadName = activeModalRadItems.filter(i => !validateNonNumericText(i.name, 'Scan name', 2, 120, true).valid)
    if (invalidLabName.length > 0 || invalidRadName.length > 0) {
      alert('Every selected lab test or radiology scan must have a valid descriptive text name (not numbers only).')
      return
    }

    const invalidLab = activeModalLabItems.filter(i => !validateAmount(i.price, 'Test price', 0.01).valid)
    const invalidRad = activeModalRadItems.filter(i => !validateAmount(i.price, 'Scan price', 0.01).valid)
    if (invalidLab.length > 0 || invalidRad.length > 0) {
      alert('Every selected test/scan must have a valid positive price entered before approving payment.')
      return
    }

    const labSum = liveLabTotal
    const radSum = liveRadTotal
    const grandSum = liveGrandTotal
    const discRaw = unifiedDiscount === '' || unifiedDiscount === undefined ? '0' : String(unifiedDiscount)
    const discRes = validateAmount(discRaw, 'Discount', 0, labSum + radSum)
    if (!discRes.valid) {
      alert(`⚠️ Payment Validation Error:\n\n${discRes.error}`)
      return
    }
    const disc = discRes.value
    if (saving) return

    setSaving(true)
    try {
      const pName = unifiedPaymentPatient?.name || 'Patient'
      const pId = unifiedPaymentPatient?.patient_id || 'P-0001'
      const docName = unifiedPaymentPatient?.doctor_name || 'Attending Doctor'
      const invoiceNo = `INV-DIAG-${Date.now().toString().slice(-6)}`
      const receiptNo = `REC-${Date.now().toString().slice(-6)}`

      // 1. Dispatch all Lab Orders to Laboratory (payment_status = PAID, status = Ready for Processing)
      const labByOrder: Record<number, typeof activeModalLabItems> = {}
      activeModalLabItems.forEach(item => {
        if (!labByOrder[item.orderId]) labByOrder[item.orderId] = []
        labByOrder[item.orderId].push(item)
      })

      for (const [orderIdStr, items] of Object.entries(labByOrder)) {
        const orderId = Number(orderIdStr)
        if (orderId > 0) {
          const orderTotal = items.reduce((sum, i) => sum + (Number(i.price) || 0), 0)
          const combinedNames = items.map(i => i.name).join(', ')
          const originalLab = labRequests.find(l => l.id === orderId)
          const targetTestNames = (originalLab?.test_names && originalLab.test_names.toLowerCase().includes('cbc'))
            ? originalLab.test_names
            : combinedNames
          const updated = await receptionService.updateLabRequest(orderId, {
            payment_status: 'PAID',
            status: 'Ready for Processing',
            total_fee: orderTotal,
            test_prices_json: items,
            test_names: targetTestNames
          })
          setLabRequests(prev => prev.map(l => l.id === orderId ? { ...l, ...updated, payment_status: 'PAID', status: 'Ready for Processing', total_fee: orderTotal } : l))

          broadcastRealtimeEvent({
            type: HMS_EVENTS.LAB_UPDATED,
            sender: `${userName} (Reception)`,
            patientName: pName,
            patientId: pId,
            targetDept: 'Laboratory',
            message: `Lab tests (${combinedNames}) PAID ($${orderTotal.toFixed(2)}) for ${pName}. Ready for Processing!`,
            data: { ...updated, payment_status: 'PAID', status: 'Ready for Processing' }
          })
        }
      }

      // 2. Dispatch all Radiology Orders to Radiology (payment_status = PAID, status = Ready for Imaging)
      const radByOrder: Record<number, typeof activeModalRadItems> = {}
      activeModalRadItems.forEach(item => {
        if (!radByOrder[item.orderId]) radByOrder[item.orderId] = []
        radByOrder[item.orderId].push(item)
      })

      for (const [orderIdStr, items] of Object.entries(radByOrder)) {
        const orderId = Number(orderIdStr)
        if (orderId > 0) {
          const orderTotal = items.reduce((sum, i) => sum + (Number(i.price) || 0), 0)
          const combinedNames = items.map(i => i.name).join(', ')
          const updated = await radiologyService.updateScanRequest(orderId, {
            payment_status: 'PAID',
            status: 'Ready for Imaging',
            total_fee: orderTotal,
            test_prices_json: items
          })
          setRadiologyRequests(prev => prev.map(r => r.id === orderId ? { ...r, ...updated, payment_status: 'PAID', status: 'Ready for Imaging', total_fee: orderTotal } : r))

          broadcastRealtimeEvent({
            type: HMS_EVENTS.PAYMENT_UPDATED,
            sender: `${userName} (Reception)`,
            patientName: pName,
            patientId: pId,
            targetDept: 'Radiology',
            message: `Radiology scan (${combinedNames}) PAID ($${orderTotal.toFixed(2)}) for ${pName}. Ready for Imaging!`,
            data: { ...updated, payment_status: 'PAID', status: 'Ready for Imaging' }
          })
        }
      }

      // 3. Save permanent Master Payment record with itemized JSON breakdown
      const allItems = [
        ...activeModalLabItems.map(i => ({ name: i.name, price: Number(i.price), department: 'Laboratory', notes: i.notes || '' })),
        ...activeModalRadItems.map(i => ({ name: i.name, price: Number(i.price), department: 'Radiology', notes: i.notes || '' }))
      ]
      const labNames = activeModalLabItems.map(i => i.name).join(', ')
      const radNames = activeModalRadItems.map(i => i.name).join(', ')
      const summaryParts = []
      if (labNames) summaryParts.push(`Lab: ${labNames} ($${labSum.toFixed(2)})`)
      if (radNames) summaryParts.push(`Radiology: ${radNames} ($${radSum.toFixed(2)})`)
      const servicesSummary = summaryParts.join(' | ')

      const diagRelatedTokens = [
        ...Object.keys(labByOrder).filter(k => Number(k) > 0).map(k => `LAB-${k}`),
        ...Object.keys(radByOrder).filter(k => Number(k) > 0).map(k => `RAD-${k}`)
      ].join(',')

      const paidPayment = await receptionService.createPayment({
        patientName: pName,
        patientId: pId,
        doctorName: docName,
        department: activeModalLabItems.length > 0 && activeModalRadItems.length > 0 ? 'Diagnostics (Lab & Rad)' : activeModalLabItems.length > 0 ? 'Laboratory' : 'Radiology',
        serviceType: 'Diagnostics',
        relatedId: diagRelatedTokens || undefined,
        invoiceNo: invoiceNo,
        receiptNo: receiptNo,
        servicesSummary: servicesSummary,
        itemsJson: allItems,
        subtotal: labSum + radSum,
        discount: disc,
        amount: grandSum,
        status: 'Paid',
        method: unifiedPaymentMethod
      })

      setPayments(prev => [paidPayment, ...prev])

      // 4. Record Audit Log
      try {
        await api.post('/audit-logs', {
          user_name: userName,
          user_role: 'RECEPTIONIST',
          action: 'APPROVE_UNIFIED_DIAGNOSTIC_PAYMENT',
          entity: 'PAYMENT',
          entity_id: invoiceNo,
          details: `Approved Diagnostic Payment: Invoice ${invoiceNo}, Receipt ${receiptNo}, Grand Total: $${grandSum.toFixed(2)} (Lab: $${labSum.toFixed(2)}, Rad: $${radSum.toFixed(2)}) for ${pName}. Dispatched to Lab and Radiology.`
        })
      } catch (e) { }

      // Lock values & prepare receipt
      setUnifiedCalcStatus('Paid')
      setUnifiedCompletedReceipt({
        patientName: pName,
        patientId: pId,
        doctorName: docName,
        invoiceNo: invoiceNo,
        receiptNo: receiptNo,
        items: allItems,
        labTotal: labSum,
        radTotal: radSum,
        grandTotal: grandSum,
        discount: disc,
        paymentMethod: unifiedPaymentMethod,
        receptionist: userName,
        paidAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      })

      playRealtimeSound('success')
      setPaymentToastMessage(`💳 Payment of $${grandSum.toFixed(2)} approved! Orders dispatched to Laboratory & Radiology stations.`)
      setTimeout(() => setPaymentToastMessage(''), 6000)
    } catch (err: any) {
      alert(`Error approving payment: ${err.message || 'Failed'}`)
    } finally {
      setSaving(false)
    }
  }

  // Group all medication prescriptions by patient (Exactly like Diagnostic orders)
  const medicationOrdersByPatient = useMemo(() => {
    const map = new Map<string, any>()
    prescriptions.forEach((rx: any) => {
      const pId = String(rx.patient_id || rx.patientId || '').trim()
      const pName = String(rx.patient_name || rx.patientName || 'Patient').trim()
      const key = pId ? pId.toLowerCase() : pName.toLowerCase()
      if (!key) return

      if (!map.has(key)) {
        map.set(key, {
          patient_id: pId || `PT-${rx.id}`,
          patient_name: pName,
          doctor_name: rx.doctor_name || 'Attending Doctor',
          prescriptions: [],
          created_at: rx.created_at || rx.createdAt || new Date().toISOString()
        })
      }
      const existing = map.get(key)
      if (existing && Array.isArray(existing.prescriptions)) {
        existing.prescriptions.push(rx)
      }
    })

    return Array.from(map.values()).map(entry => {
      const allPaid = entry.prescriptions.length > 0 && entry.prescriptions.every((r: any) =>
        (r.payment_status || '').toUpperCase() === 'PAID' ||
        (r.payment_status || '').toUpperCase().includes('EXTERNAL') ||
        r.reception_verified === true ||
        r.reception_stamped === true ||
        (r.status || '').toLowerCase().includes('completed') ||
        (r.status || '').toLowerCase().includes('external') ||
        (r.dispense_status || '').toUpperCase() === 'DISPENSED' ||
        (r.dispense_status || '').toUpperCase() === 'EXTERNAL_PHARMACY'
      )
      const isExternalOnly = entry.prescriptions.length > 0 && entry.prescriptions.every((r: any) =>
        (r.dispense_status || '').toUpperCase() === 'EXTERNAL_PHARMACY' ||
        (r.payment_status || '').toUpperCase().includes('EXTERNAL')
      )
      const defaultTotal = entry.prescriptions.reduce((sum: number, r: any) => {
        if (r.total_amount && Number(r.total_amount) > 0) {
          return sum + Number(r.total_amount)
        }
        if (r.items && r.items.length > 0) {
          return sum + r.items.reduce((s: number, it: any) => s + (Number(it.total_price) || (Number(it.quantity) || 1) * (Number(it.unit_price) || 5.0)), 0)
        }
        const p = Number(r.unit_price || r.unitPrice || 5.00)
        const q = Number(r.quantity || 1)
        const d = Number(r.discount || 0)
        return sum + Math.max(0, (p * q) - d)
      }, 0)

      const totalItemsCount = entry.prescriptions.reduce((sum: number, r: any) => {
        return sum + ((r.items && r.items.length > 0) ? r.items.length : 1)
      }, 0)

      return {
        ...entry,
        is_paid: allPaid,
        is_external: isExternalOnly,
        status: isExternalOnly ? 'External Rx' : (allPaid ? 'Paid' : 'Unpaid'),
        med_count: totalItemsCount,
        total_fee: defaultTotal
      }
    })
  }, [prescriptions])

  // Filtered medication orders for Reception Billing table
  const filteredMedicationOrders = useMemo(() => {
    return medicationOrdersByPatient.filter(m => {
      if (medPaymentFilter === 'UNPAID' && m.is_paid) return false
      if (medPaymentFilter === 'PAID' && !m.is_paid) return false
      if (medSearchQuery.trim()) {
        const q = medSearchQuery.toLowerCase()
        const matchName = m.patient_name.toLowerCase().includes(q)
        const matchId = m.patient_id.toLowerCase().includes(q)
        const matchDoc = (m.doctor_name || '').toLowerCase().includes(q)
        const matchMeds = m.prescriptions.some((p: any) => {
          if ((p.medication || '').toLowerCase().includes(q)) return true
          if (p.items && p.items.some((it: any) => (it.medicine_name || '').toLowerCase().includes(q))) return true
          return false
        })
        if (!matchName && !matchId && !matchDoc && !matchMeds) return false
      }
      return true
    })
  }, [medicationOrdersByPatient, medPaymentFilter, medSearchQuery])

  // Handlers for Medication Pricing & Payment Modal
  const openMedicationPaymentModal = (patientEntry: any, initialMode: 'CALCULATE' | 'APPROVE' = 'CALCULATE') => {
    setMedicationPaymentPatient(patientEntry)
    setMedicationPaymentStatus(patientEntry.is_paid ? 'Paid' : 'Unpaid')
    setMedicationModalMode(initialMode)

    const rows: any[] = []
    patientEntry.prescriptions.forEach((rx: any, pIdx: number) => {
      const items = (rx.items && rx.items.length > 0) ? rx.items : [{
        id: rx.id,
        medicine_name: rx.medication || 'Prescribed Medicine',
        quantity: rx.quantity || 1,
        unit_price: rx.unit_price || 5.00,
        discount: rx.discount || 0,
        instructions: rx.dosage || rx.notes || ''
      }]

      items.forEach((item: any, iIdx: number) => {
        const unitPrice = item.unit_price !== undefined ? Number(item.unit_price) : 5.00
        const qty = item.quantity !== undefined ? Number(item.quantity) : 1
        const disc = item.discount !== undefined ? Number(item.discount) : 0
        rows.push({
          id: `med-${rx.id || pIdx}-${item.id || iIdx}`,
          prescriptionId: rx.id,
          name: item.medicine_name || item.medicine || item.name || 'Prescribed Medicine',
          quantity: qty,
          unitPrice: unitPrice,
          discount: disc,
          notes: item.dose || item.instructions || ''
        })
      })
    })
    setMedicationPricingRows(rows)

    const total = rows.reduce((sum: number, r: any) => sum + Math.max(0, (r.quantity * r.unitPrice) - (Number(r.discount) || 0)), 0)
    setMedicationFee(total)
    setIsMedicationPaymentModalOpen(true)
  }

  const handleUpdateMedicationRow = (
    id: string,
    field: 'name' | 'quantity' | 'unitPrice' | 'discount' | 'notes',
    value: any
  ) => {
    setMedicationPricingRows(prev => {
      const updated = prev.map(row => {
        if (row.id === id) {
          return {
            ...row,
            [field]: field === 'quantity' || field === 'unitPrice' || field === 'discount'
              ? (value === '' ? 0 : Number(value))
              : value
          }
        }
        return row
      })
      // Recalculate medicationFee
      const total = updated.reduce((sum, r) => sum + Math.max(0, (r.quantity * r.unitPrice) - (Number(r.discount) || 0)), 0)
      setMedicationFee(total)
      return updated
    })
  }

  const handleCalculateMedicationPrice = () => {
    const total = medicationPricingRows.reduce((sum, r) => sum + Math.max(0, (r.quantity * r.unitPrice) - (Number(r.discount) || 0)), 0)
    setMedicationFee(total)
    setMedicationModalMode('APPROVE')
    setPaymentToastMessage(`✓ Medication Fee calculated: $${total.toFixed(2)}`)
    setTimeout(() => setPaymentToastMessage(''), 3000)
  }

  const handlePrintMedicationReceipt = async (patientEntry: any, paidMethod?: string, recNo?: string) => {
    const itemsList: Array<{ label: string; amount: number }> = []
    ;(patientEntry.prescriptions || []).forEach((rx: any) => {
      const rxItems = (rx.items && rx.items.length > 0) ? rx.items : [{
        medicine_name: rx.medication || 'Prescribed Medicine',
        quantity: rx.quantity || 1,
        unit_price: Number(rx.total_amount || 0) / Math.max(1, Number(rx.quantity || 1)),
        total_price: Number(rx.total_amount || 0)
      }]
      rxItems.forEach((it: any) => {
        const qty = Number(it.quantity || 1)
        const uPrice = Number(it.unit_price || 0)
        const lineAmt = Number(it.total_price ?? (qty * uPrice))
        itemsList.push({
          label: `${it.medicine_name || it.name || 'Medication'} × ${qty} (@ $${uPrice.toFixed(2)})`,
          amount: Number(lineAmt.toFixed(2))
        })
      })
    })
    const grandTotal = itemsList.reduce((s, it) => s + it.amount, 0) || Number(patientEntry.total_fee || 0)
    await printPaymentReceiptPure({
      invoiceNo: recNo || `REC-RX-${String(patientEntry.prescriptions?.[0]?.id || Date.now().toString().slice(-5))}`,
      patientName: patientEntry.patient_name || 'Patient',
      patientId: patientEntry.patient_id,
      doctorName: patientEntry.doctor_name || 'Attending Doctor',
      department: 'Pharmacy (Prescription)',
      serviceSummary: `Prescribed Medications (${itemsList.length} item${itemsList.length === 1 ? '' : 's'})`,
      items: itemsList,
      amount: grandTotal,
      subtotal: grandTotal,
      paymentMethod: paidMethod || medicationPaymentMethod || 'Cash',
      status: 'PAID',
      date: new Date().toISOString(),
      cashierName: userName || 'Reception Officer'
    })
  }

  const handleReferExternalRxFromReception = async (patientEntry: any) => {
    if (!patientEntry || !Array.isArray(patientEntry.prescriptions) || patientEntry.prescriptions.length === 0) return
    setSaving(true)
    try {
      const targetRxs = patientEntry.prescriptions.filter((r: any) =>
        (r.payment_status || '').toUpperCase() !== 'PAID' &&
        (r.dispense_status || '').toUpperCase() !== 'DISPENSED' &&
        (r.dispense_status || '').toUpperCase() !== 'EXTERNAL_PHARMACY'
      )
      const listToRefer = targetRxs.length > 0 ? targetRxs : patientEntry.prescriptions
      const updatedList: any[] = []
      let lastError = ''
      for (const rx of listToRefer) {
        const res = await fetch(`/api/v1/prescriptions/${rx.id}/external`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reason: 'Out of stock in Hospital Pharmacy — Referred to External Pharmacy with Doctor Prescription'
          })
        })
        const data = await res.json().catch(() => ({}))
        if (res.ok && data.prescription) {
          updatedList.push(data.prescription)
        } else {
          lastError = data?.detail || `Failed to refer prescription (${res.status})`
        }
      }

      if (updatedList.length === 0) {
        alert(lastError || 'Could not refer prescription to external pharmacy. Please try again.')
        return
      }

      if (updatedList.length > 0) {
        const updatedMap = new Map(updatedList.map((u: any) => [u.id, u]))
        setPrescriptions(prev => prev.map(rx => updatedMap.get(rx.id) ? { ...rx, ...updatedMap.get(rx.id) } : rx))
      }

      // Print official NAAFIC Doctor's Prescription paper for the patient to buy outside
      const allMeds = listToRefer.flatMap((rx: any) => {
        const items = (rx.items && rx.items.length > 0) ? rx.items : [{
          medicine_name: rx.medication || 'Prescribed Medicine',
          strength: rx.strength,
          quantity: rx.quantity || 1,
          dose: rx.dosage || '1 dose',
          frequency: rx.frequency || 'Regular',
          duration: rx.duration || '7 Days',
          instructions: rx.instructions || rx.notes || 'Take as prescribed'
        }]
        return items.map((it: any) => ({
          medicine_name: it.medicine_name || it.name || 'Medication',
          strength: it.strength || null,
          quantity: it.quantity || 1,
          dose: it.dose || it.dosage || '1 dose',
          frequency: it.frequency || 'Regular',
          duration: it.duration || '7 Days',
          instructions: it.instructions || it.notes || 'Take as directed by physician',
          isExternal: true
        }))
      })

      const firstRx = listToRefer[0]
      await printPatientPrescriptionPure({
        prescriptionNo: firstRx.prescription_id || `RX-${firstRx.id}`,
        date: firstRx.created_at || new Date().toISOString(),
        patientName: patientEntry.patient_name || 'Patient',
        patientId: String(patientEntry.patient_id || ''),
        doctorName: patientEntry.doctor_name || firstRx.doctor_name || 'Attending Physician',
        department: 'Outpatient Department',
        medications: allMeds,
        notes: firstRx.notes || null,
        isExternalPharmacy: true
      })

      broadcastRealtimeEvent({
        type: HMS_EVENTS.PRESCRIPTION_UPDATED,
        sender: `${userName || 'Reception'} (Reception)`,
        patientName: patientEntry.patient_name,
        patientId: patientEntry.patient_id,
        message: `Prescription for ${patientEntry.patient_name} referred to External Pharmacy ($0 hospital charge) & Doctor Rx printed.`
      })
      broadcastRealtimeEvent({
        type: HMS_EVENTS.PAYMENT_UPDATED,
        sender: `${userName || 'Reception'} (Reception)`,
        patientName: patientEntry.patient_name,
        patientId: patientEntry.patient_id,
        message: `External Pharmacy referral cleared pending Rx bill for ${patientEntry.patient_name}.`
      })

      setPaymentToastMessage(`✓ Referred to External Pharmacy ($0.00 hospital charge) & printed Doctor's Prescription!`)
      setTimeout(() => setPaymentToastMessage(''), 5000)
      setIsMedicationPaymentModalOpen(false)
      silentSyncData()
    } catch (err: any) {
      alert(`Error referring prescription: ${err?.message || 'Unknown error'}`)
    } finally {
      setSaving(false)
    }
  }

  const handleApproveMedicationPayment = async () => {
    if (!medicationPaymentPatient || medicationPricingRows.length === 0) return
    setSaving(true)
    try {
      const pName = medicationPaymentPatient.patient_name
      const pId = medicationPaymentPatient.patient_id
      const receiptNo = `REC-RX-${Date.now().toString().slice(-6)}`
      const invoiceNo = `INV-RX-${Date.now().toString().slice(-5)}`

      // Group totals per unique prescriptionId so each prescription settles atomically in DB + syncs Pharmacy Payment row
      const rxTotalsMap = new Map<string | number, { total: number; qty: number }>()
      for (const row of medicationPricingRows) {
        const rxId = row.prescriptionId
        if (!rxId) continue
        const lineTotal = Math.max(0, (Number(row.quantity) || 1) * (Number(row.unitPrice) || 0) - (Number(row.discount) || 0))
        const prev = rxTotalsMap.get(rxId) || { total: 0, qty: 0 }
        rxTotalsMap.set(rxId, {
          total: Number((prev.total + lineTotal).toFixed(2)),
          qty: prev.qty + (Number(row.quantity) || 1)
        })
      }

      const settledIds = Array.from(rxTotalsMap.keys())
      for (const rxId of settledIds) {
        const agg = rxTotalsMap.get(rxId)!
        await pharmacyService.updatePrescription(rxId, {
          payment_status: 'Paid',
          paid_amount: agg.total,
          total_amount: agg.total,
          status: 'Active Medication',
          reception_verified: true,
          reception_stamped: true,
          reception_staff: userName || 'Reception Front Desk',
          reception_verified_at: new Date().toISOString(),
          payment_method: medicationPaymentMethod,
          receipt_no: receiptNo,
          invoice_no: invoiceNo
        })
      }

      // 3. Update local state immediately
      setMedicationPaymentStatus('Paid')
      setMedicationModalMode('APPROVE')
      setPrescriptions(prev => prev.map(rx => {
        const agg = rxTotalsMap.get(rx.id)
        if (agg) {
          return {
            ...rx,
            payment_status: 'Paid',
            paid_amount: agg.total,
            total_amount: agg.total,
            status: 'Active Medication',
            reception_verified: true,
            reception_stamped: true,
            reception_staff: userName || 'Reception Front Desk'
          }
        }
        return rx
      }))

      // 4. Instant Realtime Notifications to Pharmacy and Hospital network
      broadcastRealtimeEvent({
        type: HMS_EVENTS.PAYMENT_UPDATED,
        sender: `${userName || 'Reception Staff'} (Reception)`,
        patientName: pName,
        patientId: pId,
        message: `Medication payment of $${medicationFee.toFixed(2)} APPROVED for ${pName}. Dispensing enabled in Pharmacy.`
      })

      broadcastRealtimeEvent({
        type: HMS_EVENTS.PRESCRIPTION_UPDATED,
        sender: `${userName || 'Reception Staff'} (Reception)`,
        patientName: pName,
        patientId: pId,
        message: `Prescription stamped & payment approved for ${pName}. Ready for dispensing.`
      })

      playRealtimeSound('success')
      setPaymentToastMessage(`✓ Medication Payment Approved ($${medicationFee.toFixed(2)})! Confirmation sent to Pharmacy.`)
      setTimeout(() => setPaymentToastMessage(''), 5000)
      setIsMedicationPaymentModalOpen(false)
      silentSyncData()
    } catch (err: any) {
      alert(`Error approving medication payment: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  // Available Doctor names for filter
  const availableDoctorNames = useMemo(() => {

    const names = new Set<string>()
    availableDoctors.forEach(d => { if (d.name) names.add(d.name) })
    labRequests.forEach(l => { if (l.doctor_name || l.doctorName) names.add(l.doctor_name || l.doctorName) })
    radiologyRequests.forEach(r => { if (r.doctor_name || r.doctorName) names.add(r.doctor_name || r.doctorName) })
    return Array.from(names)
  }, [availableDoctors, labRequests, radiologyRequests])

  // Track which departments each patient has orders in
  const patientDiagnosticDeptsMap = useMemo(() => {
    const labPatients = new Set<string>()
    const radPatients = new Set<string>()

    labRequests.forEach(l => {
      const pId = String(l.patient_id || l.patientId || '').trim()
      if (pId) labPatients.add(pId)
    })

    radiologyRequests.forEach(r => {
      const pId = String(r.patient_id || r.patientId || '').trim()
      if (pId) radPatients.add(pId)
    })

    return { labPatients, radPatients }
  }, [labRequests, radiologyRequests])

  // Map patient ID to combined diagnostic fees across both Laboratory and Radiology
  const patientDiagnosticCombinedFees = useMemo(() => {
    const map = new Map<string, {
      totalFee: number
      labFee: number
      radFee: number
      isAllPaid: boolean
      hasCalculated: boolean
      labTests: string[]
      radScans: string[]
    }>()

    // 1. Accumulate Lab Requests
    labRequests.forEach(l => {
      const pId = String(l.patient_id || l.patientId || '').trim()
      if (!pId) return
      const entry = map.get(pId) || { totalFee: 0, labFee: 0, radFee: 0, isAllPaid: true, hasCalculated: false, labTests: [], radScans: [] }
      const fee = Number(l.total_fee) || 0
      const isPaid = (l.payment_status || '').toUpperCase() === 'PAID'
      if (!isPaid) entry.isAllPaid = false
      if (fee > 0 || l.calculated_at) entry.hasCalculated = true
      entry.labFee += fee
      entry.totalFee += fee

      // Deduplicate and accumulate lab tests (CBC orders show as one test)
      const isCbcReq = (l.test_names || l.testNames || '').toLowerCase().includes('cbc') ||
        (l.test_names || l.testNames || '').toLowerCase().includes('full blood count')
      if (isCbcReq) {
        if (!entry.labTests.some(existing => existing.toLowerCase().includes('cbc'))) {
          entry.labTests.push('CBC (Full Blood Count)')
        }
      } else {
        const rawTests = (l.test_names || l.testNames || '').split(/[,+&\n]/).map((s: string) => s.trim()).filter(Boolean)
        rawTests.forEach((t: string) => {
          if (t && !entry.labTests.some(existing => existing.toLowerCase() === t.toLowerCase())) {
            entry.labTests.push(t)
          }
        })
      }

      map.set(pId, entry)
    })

    // 2. Accumulate Radiology Requests
    radiologyRequests.forEach(r => {
      const pId = String(r.patient_id || r.patientId || '').trim()
      if (!pId) return
      const entry = map.get(pId) || { totalFee: 0, labFee: 0, radFee: 0, isAllPaid: true, hasCalculated: false, labTests: [], radScans: [] }
      const fee = Number(r.total_fee) || 0
      const isPaid = (r.payment_status || '').toUpperCase() === 'PAID'
      if (!isPaid) entry.isAllPaid = false
      if (fee > 0 || r.calculated_at) entry.hasCalculated = true
      entry.radFee += fee
      entry.totalFee += fee

      // Deduplicate and accumulate radiology scans
      const scanName = `${r.scan_type || r.scanType || r.test_names || 'Imaging Scan'}${r.body_part ? ` (${r.body_part})` : ''}`
      const rawScans = scanName.split(/[,+&\n]/).map((s: string) => s.trim()).filter(Boolean)
      rawScans.forEach((s: string) => {
        if (s && !entry.radScans.some(existing => existing.toLowerCase() === s.toLowerCase())) {
          entry.radScans.push(s)
        }
      })

      map.set(pId, entry)
    })

    return map
  }, [labRequests, radiologyRequests])

  // Unified Diagnostic Orders List (Combining Lab & Radiology)
  const unifiedDiagnosticOrders = useMemo(() => {
    const labOrders = labRequests.map(l => {
      const pId = l.patient_id || l.patientId || ''
      const isPaid = (l.payment_status || '').toUpperCase() === 'PAID'
      const hasCalculated = Boolean((l.total_fee || 0) > 0 || l.calculated_at)
      const payStatus = isPaid ? 'Paid' : hasCalculated ? 'Calculated' : 'Pending'
      const isCbcOrder = (l.test_names || l.testNames || '').toLowerCase().includes('cbc') ||
        (l.test_names || l.testNames || '').toLowerCase().includes('full blood count')
      return {
        id: l.id,
        orderIdFormatted: `#LR-${l.id}`,
        department: 'Laboratory' as const,
        patient_id: pId,
        patient_name: l.patient_name || l.patientName || 'Patient',
        doctor_name: l.doctor_name || l.doctorName || 'Attending Doctor',
        requested_date: l.requested_date || l.created_at || 'Today',
        urgency: l.urgency || 'Normal',
        itemsSummary: isCbcOrder ? 'CBC (Full Blood Count)' : (l.test_names || l.testNames || 'Lab Tests'),
        total_fee: l.total_fee || 0,
        payment_status: payStatus,
        isPaid: isPaid,
        execStatus: isPaid ? (l.status || 'Ready for Processing') : 'Awaiting Payment',
        rawOrder: l
      }
    })

    const radOrders = radiologyRequests.map(r => {
      const pId = r.patient_id || r.patientId || ''
      const isPaid = (r.payment_status || '').toUpperCase() === 'PAID'
      const hasCalculated = Boolean((r.total_fee || 0) > 0 || r.calculated_at)
      const payStatus = isPaid ? 'Paid' : hasCalculated ? 'Calculated' : 'Pending'
      return {
        id: r.id,
        orderIdFormatted: `#RAD-${r.id}`,
        department: 'Radiology' as const,
        patient_id: pId,
        patient_name: r.patient_name || r.patientName || 'Patient',
        doctor_name: r.doctor_name || r.doctorName || 'Attending Doctor',
        requested_date: r.requested_date || r.created_at || 'Today',
        urgency: r.urgency || 'Normal',
        itemsSummary: `${r.scan_type || r.scanType || 'Diagnostic Scan'}${r.body_part ? ` (${r.body_part})` : ''}`,
        total_fee: r.total_fee || 0,
        payment_status: payStatus,
        isPaid: isPaid,
        execStatus: isPaid ? (r.status || 'Ready for Imaging') : 'Awaiting Payment',
        rawOrder: r
      }
    })

    if (diagModalityFilter === 'LAB') {
      return [...labOrders].sort((a, b) => b.id - a.id)
    }
    if (diagModalityFilter === 'RADIOLOGY') {
      return [...radOrders].sort((a, b) => b.id - a.id)
    }

    // In 'ALL' view: Consolidate diagnostic orders for the same patient into a SINGLE non-duplicate row
    const consolidatedList: any[] = []
    const handledRadIds = new Set<number>()

    labOrders.forEach(lab => {
      const pId = String(lab.patient_id || '').trim()
      // Find matching radiology order for the same patient
      const matchingRad = radOrders.find(rad => {
        if (handledRadIds.has(rad.id)) return false
        const radPId = String(rad.patient_id || '').trim()
        return pId && radPId && radPId.toLowerCase() === pId.toLowerCase()
      })

      if (matchingRad) {
        handledRadIds.add(matchingRad.id)
        const combinedFee = (Number(lab.total_fee) || 0) + (Number(matchingRad.total_fee) || 0)
        const isBothPaid = lab.isPaid && matchingRad.isPaid
        const isCalculated = (lab.payment_status === 'Calculated' || matchingRad.payment_status === 'Calculated' || combinedFee > 0) && !isBothPaid
        const payStatus = isBothPaid ? 'Paid' : isCalculated ? 'Calculated' : 'Pending'
        const stat = isBothPaid ? 'Ready for Processing / Imaging' : 'Awaiting Payment'
        const highUrgency = (lab.urgency === 'STAT' || matchingRad.urgency === 'STAT') ? 'STAT' : (lab.urgency === 'URGENT' || matchingRad.urgency === 'URGENT') ? 'URGENT' : 'Normal'

        consolidatedList.push({
          id: lab.id,
          orderIdFormatted: `${lab.orderIdFormatted} & ${matchingRad.orderIdFormatted}`,
          department: 'Both' as any,
          patient_id: pId,
          patient_name: lab.patient_name,
          doctor_name: lab.doctor_name || matchingRad.doctor_name,
          requested_date: lab.requested_date,
          urgency: highUrgency,
          itemsSummary: `Lab: ${lab.itemsSummary} | Rad: ${matchingRad.itemsSummary}`,
          total_fee: combinedFee,
          payment_status: payStatus,
          isPaid: isBothPaid,
          execStatus: stat,
          rawOrder: lab,
          rawRadOrder: matchingRad
        })
      } else {
        consolidatedList.push(lab)
      }
    })

    // Add remaining radiology orders that were not paired with a lab order
    radOrders.forEach(rad => {
      if (!handledRadIds.has(rad.id)) {
        consolidatedList.push(rad)
      }
    })

    return consolidatedList.sort((a, b) => b.id - a.id)
  }, [labRequests, radiologyRequests, diagModalityFilter])

  const filteredDiagnosticOrders = useMemo(() => {
    let list = [...unifiedDiagnosticOrders]

    // 1. Modality Filter (All Orders | Lab Only | Radiology Only)
    if (diagModalityFilter === 'LAB') {
      list = list.filter(o => o.department === 'Laboratory')
    } else if (diagModalityFilter === 'RADIOLOGY') {
      list = list.filter(o => o.department === 'Radiology')
    }

    // 2. Payment Status Filter (All | Unpaid | Paid)
    if (diagPaymentFilter === 'UNPAID') {
      list = list.filter(o => !o.isPaid)
    } else if (diagPaymentFilter === 'PAID') {
      list = list.filter(o => o.isPaid)
    }

    // 3. Date Filter (All | Today | This Week)
    if (diagDateFilter === 'TODAY') {
      const todayStr = new Date().toDateString()
      list = list.filter(o => {
        if (!o.requested_date) return true
        const d = new Date(o.requested_date)
        return !isNaN(d.getTime()) ? d.toDateString() === todayStr : true
      })
    } else if (diagDateFilter === 'WEEK') {
      const now = Date.now()
      const weekMs = 7 * 24 * 60 * 60 * 1000
      list = list.filter(o => {
        if (!o.requested_date) return true
        const d = new Date(o.requested_date)
        return !isNaN(d.getTime()) ? (now - d.getTime()) <= weekMs : true
      })
    }

    // 4. Doctor Filter
    if (diagDoctorFilter && diagDoctorFilter !== 'ALL') {
      list = list.filter(o => (o.doctor_name || '').toLowerCase() === diagDoctorFilter.toLowerCase())
    }

    // 5. Search Query (Patient Name, ID, or Order ID)
    if (diagSearchQuery.trim()) {
      const q = diagSearchQuery.trim().toLowerCase()
      list = list.filter(o =>
        (o.patient_name || '').toLowerCase().includes(q) ||
        (o.patient_id || '').toLowerCase().includes(q) ||
        (o.orderIdFormatted || '').toLowerCase().includes(q) ||
        (o.itemsSummary || '').toLowerCase().includes(q) ||
        (o.doctor_name || '').toLowerCase().includes(q)
      )
    }

    return list
  }, [unifiedDiagnosticOrders, diagModalityFilter, diagPaymentFilter, diagDateFilter, diagDoctorFilter, diagSearchQuery])

  // Pagination for Unified Diagnostic Orders
  const diagTotalPages = Math.ceil(filteredDiagnosticOrders.length / diagPageSize) || 1
  const paginatedDiagOrders = useMemo(() => {
    const start = (diagCurrentPage - 1) * diagPageSize
    return filteredDiagnosticOrders.slice(start, start + diagPageSize)
  }, [filteredDiagnosticOrders, diagCurrentPage, diagPageSize])

  // Open Lab Pricing Modal -> delegates to the Unified Diagnostic Payment Calculation Screen!
  const openLabPricingModal = (labReq: any) => {
    openUnifiedDiagnosticPaymentModal(labReq.patient_id || labReq.patientId, labReq.id, 'Laboratory')
  }

  // Open Radiology Pricing Modal -> delegates to the Unified Diagnostic Payment Calculation Screen!
  const openRadiologyPricingModal = (radReq: any) => {
    openUnifiedDiagnosticPaymentModal(radReq.patient_id || radReq.patientId, radReq.id, 'Radiology')
  }

  const handleUpdatePricingItem = (id: string, field: 'name' | 'price', value: string) => {
    // Laboratory test prices are FIXED from lab_test_master and cannot be manually altered
    if (field === 'price') return
    setLabPricingItems(prev => prev.map(item => {
      if (item.id === id) {
        return {
          ...item,
          name: value,
          price: labTestService.resolveTestPrice(value, masterLabTests)
        }
      }
      return item
    }))
  }

  const handleAddPricingItem = () => {
    setLabPricingItems(prev => [
      ...prev,
      { id: `${Date.now()}-${prev.length}`, name: '', price: 10.0 }
    ])
  }

  const handleRemovePricingItem = (id: string) => {
    if (labPricingItems.length <= 1) {
      alert('At least one lab test item is required.')
      return
    }
    setLabPricingItems(prev => prev.filter(i => i.id !== id))
  }

  // Automatic calculations for lab test pricing
  const labPricingSubtotal = useMemo(() => {
    return labPricingItems.reduce((sum, item) => sum + (Number(item.price) || 0), 0)
  }, [labPricingItems])

  const labPricingTotal = useMemo(() => {
    const disc = Number(labDiscount) || 0
    return Math.max(0, labPricingSubtotal - disc)
  }, [labPricingSubtotal, labDiscount])

  // Action 1: Calculate Total (sums test prices, saves total and individual items, keeps Unpaid & Awaiting Payment, updates Lab Fee column)
  const handleCalculateLabTotal = async () => {
    if (!selectedLabForPricing) return
    setSaving(true)
    try {
      const fee = Number(labPricingTotal)
      const pName = selectedLabForPricing.patient_name || selectedLabForPricing.patientName || 'Patient'
      const combinedTestNames = labPricingItems.map(i => i.name.trim()).filter(Boolean).join(', ') || selectedLabForPricing.test_names

      // Update Lab Request in database with calculated total and individual prices, status Unpaid
      const updatedLab = await receptionService.updateLabRequest(selectedLabForPricing.id, {
        total_fee: fee,
        test_prices_json: labPricingItems,
        test_names: combinedTestNames,
        payment_status: 'UNPAID', // Payment remains Unpaid
        status: 'Pending' // Analysis remains Awaiting Payment
      })

      // Update local state so the "Lab Fee" column in the Reception table updates immediately
      setLabRequests(prev => prev.map(l => l.id === selectedLabForPricing.id ? {
        ...l,
        ...updatedLab,
        total_fee: fee,
        test_prices_json: JSON.stringify(labPricingItems),
        payment_status: 'UNPAID',
        status: 'Pending'
      } : l))

      setSelectedLabForPricing((prev: any) => prev ? {
        ...prev,
        ...updatedLab,
        total_fee: fee,
        test_prices_json: JSON.stringify(labPricingItems),
        payment_status: 'UNPAID',
        status: 'Pending'
      } : null)

      // Audit Log
      try {
        await api.post('/audit-logs', {
          user_name: userName,
          user_role: 'RECEPTIONIST',
          action: 'CALCULATE_LAB_FEE',
          entity: 'LAB_REQUEST',
          entity_id: String(selectedLabForPricing.id),
          details: `Calculated Lab Fee: $${fee.toFixed(2)} for ${pName} (${combinedTestNames}). Lab Payment Status: Unpaid.`
        })
      } catch (logErr) { }

      playRealtimeSound('ping')
      setPaymentToastMessage(`✓ Total Lab Fee calculated: $${fee.toFixed(2)} for ${pName}. Lab Fee column updated! Status: Unpaid.`)
      setTimeout(() => setPaymentToastMessage(''), 5000)
    } catch (err: any) {
      alert(`Error calculating lab total: ${err.message || 'Failed'}`)
    } finally {
      setSaving(false)
    }
  }

  // Action 2: Approve Payment (patient has paid -> status becomes Paid, analysis status becomes Ready for Laboratory, dispatched to lab)
  const handleConfirmLabPricingAndDispatch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedLabForPricing || saving) return
    if ((selectedLabForPricing.payment_status || '').toUpperCase() === 'PAID') {
      alert('This laboratory order is already paid.')
      setSelectedLabForPricing(null)
      return
    }
    setSaving(true)
    try {
      const pName = selectedLabForPricing.patient_name || selectedLabForPricing.patientName || 'Patient'
      const pId = selectedLabForPricing.patient_id || selectedLabForPricing.patientId || 'P-0001'
      const combinedTestNames = labPricingItems.map(i => i.name.trim()).filter(Boolean).join(', ') || selectedLabForPricing.test_names
      const fee = Number(labPricingTotal)

      // 1. Update Lab Request: payment_status = PAID, status = Ready for Laboratory
      const updatedLab = await receptionService.updateLabRequest(selectedLabForPricing.id, {
        payment_status: 'PAID',
        status: 'Ready for Laboratory',
        total_fee: fee,
        test_prices_json: labPricingItems,
        test_names: combinedTestNames
      })

      // 2. Record Paid Invoice in Payments table with items_json and exact calculated amount
      const paidInvoice = await receptionService.createPayment({
        patientName: pName,
        patientId: pId,
        doctorName: selectedLabForPricing.doctor_name || selectedLabForPricing.doctorName || 'Attending Doctor',
        department: 'Laboratory',
        serviceType: 'Laboratory',
        relatedId: String(selectedLabForPricing.id),
        servicesSummary: `Diagnostic Lab: ${combinedTestNames}`,
        itemsJson: labPricingItems,
        subtotal: labPricingSubtotal,
        discount: Number(labDiscount) || 0,
        amount: fee,
        status: 'Paid',
        method: labPaymentMethod,
        invoiceNo: `INV-LAB-${selectedLabForPricing.id || Date.now().toString().slice(-4)}`
      })

      // 3. Record Audit Log
      try {
        await api.post('/audit-logs', {
          user_name: userName,
          user_role: 'RECEPTIONIST',
          action: 'APPROVE_LAB_PAYMENT',
          entity: 'LAB_REQUEST',
          entity_id: String(selectedLabForPricing.id),
          details: `Approved Lab Payment: $${fee.toFixed(2)} for ${pName} (${combinedTestNames}). Dispatched to Laboratory department as Ready for Laboratory.`
        })
      } catch (logErr) { }

      setLabRequests(prev => prev.map(l => l.id === selectedLabForPricing.id ? {
        ...l,
        ...updatedLab,
        payment_status: 'PAID',
        status: 'Ready for Laboratory',
        total_fee: fee
      } : l))
      setPayments(prev => [paidInvoice, ...prev])

      // 4. Automatically dispatch request to the Laboratory department
      broadcastRealtimeEvent({
        type: HMS_EVENTS.LAB_UPDATED,
        sender: `${userName} (Reception)`,
        patientName: pName,
        patientId: pId,
        targetDept: 'Laboratory',
        message: `Lab Fee of $${fee.toFixed(2)} Paid for ${pName} (${combinedTestNames}). Ready for Laboratory testing!`,
        data: { ...updatedLab, payment_status: 'PAID', status: 'Ready for Laboratory' }
      })

      broadcastRealtimeEvent({
        type: HMS_EVENTS.PAYMENT_UPDATED,
        sender: `${userName} (Reception)`,
        patientName: pName,
        patientId: pId,
        targetDept: 'Doctor',
        message: `Payment of $${fee.toFixed(2)} confirmed for ${pName} lab tests (${combinedTestNames}). Order sent to Laboratory.`
      })

      playRealtimeSound('success')
      setPaymentToastMessage(`💳 Lab fee of $${fee.toFixed(2)} collected for ${pName}! Order dispatched to Laboratory.`)
      setTimeout(() => setPaymentToastMessage(''), 5000)
      setSelectedLabForPricing(null)
    } catch (err: any) {
      alert(`Error processing payment: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  // Quick 1-Click Approve Payment for Lab Request
  const handleQuickApproveLabPayment = async (lab: any) => {
    if (saving) return
    if ((lab?.payment_status || '').toUpperCase() === 'PAID') {
      alert('This laboratory order is already paid.')
      return
    }
    setSaving(true)
    try {
      const pName = lab.patient_name || lab.patientName || 'Patient'
      const pId = lab.patient_id || lab.patientId || 'P-0001'
      const combinedTestNames = lab.test_names || lab.testNames || 'Lab Test'

      // Calculate fee using saved total_fee or master test prices sum
      let fee = Number(lab.total_fee || lab.fee || lab.amount || 0)
      if (!fee || fee <= 0) {
        const tests = (combinedTestNames || '').split(/[,&+]/).map((s: string) => s.trim()).filter(Boolean)
        fee = tests.reduce((sum: number, t: string) => sum + labTestService.resolveTestPrice(t, masterLabTests), 0)
        if (fee <= 0) fee = 20.0
      }

      // 1. Update Lab Request: payment_status = PAID, status = Ready for Laboratory
      const updatedLab = await receptionService.updateLabRequest(lab.id, {
        payment_status: 'PAID',
        status: 'Ready for Laboratory',
        total_fee: fee
      })

      // 2. Record Paid Invoice in Payments table
      const paidInvoice = await receptionService.createPayment({
        patientName: pName,
        patientId: pId,
        doctorName: lab.doctor_name || lab.doctorName || 'Attending Doctor',
        department: 'Laboratory',
        serviceType: 'Laboratory',
        relatedId: String(lab.id),
        servicesSummary: `Diagnostic Lab: ${combinedTestNames}`,
        amount: fee,
        status: 'Paid',
        method: labPaymentMethod || 'Cash',
        invoiceNo: `INV-LAB-${lab.id || Date.now().toString().slice(-4)}`
      })

      // 3. Record Audit Log
      try {
        await api.post('/audit-logs', {
          user_name: userName,
          user_role: 'RECEPTIONIST',
          action: 'APPROVE_LAB_PAYMENT',
          entity: 'LAB_REQUEST',
          entity_id: String(lab.id),
          details: `Approved Lab Payment: $${fee.toFixed(2)} for ${pName} (${combinedTestNames}). Dispatched to Laboratory department as Ready for Laboratory.`
        })
      } catch (logErr) { }

      setLabRequests(prev => prev.map(l => l.id === lab.id ? { ...l, ...updatedLab, payment_status: 'PAID', status: 'Ready for Laboratory', total_fee: fee } : l))
      setPayments(prev => [paidInvoice, ...prev])

      // 4. Broadcast to Laboratory & Doctor
      broadcastRealtimeEvent({
        type: HMS_EVENTS.LAB_UPDATED,
        sender: `${userName} (Reception)`,
        patientName: pName,
        patientId: pId,
        targetDept: 'Laboratory',
        message: `Lab Fee Approved for ${pName} (${combinedTestNames}). Ready for Laboratory testing!`,
        data: { ...lab, ...updatedLab, payment_status: 'PAID', status: 'Ready for Laboratory' }
      })

      broadcastRealtimeEvent({
        type: HMS_EVENTS.PAYMENT_UPDATED,
        sender: `${userName} (Reception)`,
        patientName: pName,
        patientId: pId,
        targetDept: 'Doctor',
        message: `Payment of $${fee.toFixed(2)} confirmed for ${pName} lab tests (${combinedTestNames}). Order sent to Laboratory.`
      })

      playRealtimeSound('success')
      setPaymentToastMessage(`💳 Lab fee of $${fee.toFixed(2)} approved for ${pName}! Dispatched to Laboratory.`)
      setTimeout(() => setPaymentToastMessage(''), 5000)
    } catch (err: any) {
      alert(`Error approving payment: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  // Quick 1-Click Approve Payment for Radiology Request
  const handleQuickApproveRadiologyPayment = async (rad: any) => {
    if (saving) return
    if ((rad?.payment_status || '').toUpperCase() === 'PAID') {
      alert('This radiology scan is already paid.')
      return
    }
    setSaving(true)
    try {
      const pName = rad.patient_name || rad.patientName || 'Patient'
      const pId = rad.patient_id || rad.patientId || 'P-0001'
      const scanName = rad.scan_type || rad.scanType || 'Radiology Scan'

      // Dynamic scan-aware pricing
      let fee = Number(rad.fee || rad.amount || rad.price || 0)
      if (!fee || fee <= 0) {
        const scanUpper = (scanName || '').toUpperCase()
        if (scanUpper.includes('MRI')) fee = 250.0
        else if (scanUpper.includes('CT')) fee = 150.0
        else if (scanUpper.includes('ULTRASOUND') || scanUpper.includes('ECHO')) fee = 45.0
        else if (scanUpper.includes('X-RAY') || scanUpper.includes('XRAY')) fee = 30.0
        else fee = 45.0
      }

      // 1. Update Radiology Request: payment_status = PAID, status = Pending
      const updatedRad = await radiologyService.updateScanRequest(rad.id, {
        payment_status: 'PAID',
        status: 'Pending'
      })

      // 2. Record Paid Invoice in Payments table
      const paidInvoice = await receptionService.createPayment({
        patientName: pName,
        patientId: pId,
        doctorName: rad.doctor_name || rad.doctorName || 'Attending Doctor',
        department: 'Radiology & Imaging',
        serviceType: 'Radiology',
        relatedId: String(rad.id),
        servicesSummary: `Diagnostic Scan: ${scanName}`,
        amount: fee,
        status: 'Paid',
        method: radPaymentMethod || 'Cash',
        invoiceNo: `INV-RAD-${rad.id || Date.now().toString().slice(-4)}`
      })

      setPayments(prev => [paidInvoice, ...prev])
      setRadiologyRequests(prev => prev.map(r => r.id === rad.id ? { ...r, ...updatedRad, payment_status: 'PAID', status: 'Pending' } : r))

      // 3. Broadcast Real-Time Events
      broadcastRealtimeEvent({
        type: HMS_EVENTS.PAYMENT_UPDATED,
        sender: `${userName} (Reception)`,
        patientName: pName,
        patientId: pId,
        targetDept: 'Radiology',
        message: `Radiology scan fee of $${fee.toFixed(2)} approved for ${pName}. Order authorized for testing!`,
        data: { ...rad, ...updatedRad, payment_status: 'PAID', status: 'Pending', fee }
      })

      broadcastRealtimeEvent({
        type: HMS_EVENTS.LAB_UPDATED,
        sender: `${userName} (Reception)`,
        patientName: pName,
        patientId: pId,
        targetDept: 'Radiology',
        message: `Radiology scan payment approved for ${pName}. Authorized for imaging!`
      })

      playRealtimeSound('success')
      setPaymentToastMessage(`💳 Radiology payment ($${fee.toFixed(2)}) approved for ${pName}! Radiology station is now authorized to test.`)
      setTimeout(() => setPaymentToastMessage(''), 5000)
    } catch (err: any) {
      alert(`Error approving payment: ${err.message || 'Failed'}`)
    } finally {
      setSaving(false)
    }
  }

  // Quick 1-Click Collect Payment for General Consultation / Service
  const handleQuickApproveGeneralPayment = async (p: PaymentType) => {
    try {
      const updated = await receptionService.updatePayment(p.id, {
        status: 'Paid',
        payment_method: p.payment_method || 'Cash'
      })
      setPayments(prev => prev.map(item => item.id === p.id ? { ...item, status: 'Paid' } : item))
      playRealtimeSound('success')
      setPaymentToastMessage(`💳 Payment of $${Number(p.amount || 0).toFixed(2)} collected for ${p.patient_name || p.patientName}!`)
      setTimeout(() => setPaymentToastMessage(''), 4000)
    } catch (e: any) {
      alert(`Error collecting payment: ${e.message}`)
    }
  }

  // Quick dispatch fallback
  const handleCollectLabFeeAndDispatch = async (labReq: any) => {
    openLabPricingModal(labReq)
  }

  // Derived user display
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    setMounted(true)
  }, [])

  const userName = (mounted && (user?.full_name || user?.name))
    ? (user?.full_name || user?.name)
    : (mounted && user?.email ? user.email.split('@')[0] : 'Reception Staff')
  const userAvatar = user?.avatar_url || ''

  const getInitials = (name: string) => {
    if (!name) return 'RS'
    const parts = name.trim().split(' ')
    return parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : name.slice(0, 2).toUpperCase()
  }

  // Unread notifications
  const unreadCount = notifications.filter(n => n.unread).length
  const markAllRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, unread: false })))
  }

  // Calculations & Filtering
  const waitingQueue = useMemo(() => {
    return queueVisits.filter(q => (q.status || '').toLowerCase() === 'waiting')
  }, [queueVisits])

  const completedCount = useMemo(() => {
    return queueVisits.filter(q => q.status === 'Completed' || q.status === 'Finished').length
  }, [queueVisits])

  const totalCollection = useMemo(() => {
    return payments
      .filter(p => !isExpensePayment(p) && (p.status === 'Paid' || p.status === 'Completed') && (Number(p.amount) || 0) > 0)
      .reduce((acc, p) => acc + (Number(p.amount) || 0), 0)
  }, [payments])

  const todayPaymentsCollection = useMemo(() => {
    const todayStr = new Date().toLocaleDateString('en-US')
    return payments
      .filter(p => {
        if (isExpensePayment(p)) return false
        const isPaid = p.status === 'Paid' || p.status === 'Completed'
        if (!isPaid) return false
        // Exclude expenses/negative amounts so expenses do NOT affect today revenue
        if ((Number(p.amount) || 0) <= 0) return false
        if (!p.created_at && !p.createdAt && !p.date) return true
        const pDate = new Date(p.created_at || p.createdAt || p.date).toLocaleDateString('en-US')
        return pDate === todayStr
      })
      .reduce((acc, p) => acc + (Number(p.amount) || 0), 0)
  }, [payments])

  const isRegistrationPaymentRecord = (p: any) => {
    const summary = String(p.services_summary || p.servicesSummary || '').toLowerCase()
    const dept = String(p.department || '').toLowerCase()
    const svc = String(p.service_type || p.serviceType || '').toLowerCase()
    const inv = String(p.invoice_no || p.invoiceNo || '').toLowerCase()
    return summary.includes('registration') || dept === 'registration' || svc === 'registration' || inv.startsWith('inv-reg-')
  }

  const regFeesCollection = useMemo(() => {
    return payments
      .filter(p => !isExpensePayment(p) && isRegistrationPaymentRecord(p) && (p.status === 'Paid' || p.status === 'Completed'))
      .reduce((acc, p) => acc + (Number(p.amount) || 0), 0)
  }, [payments])

  const todayRegisteredCount = useMemo(() => {
    const todayStr = new Date().toLocaleDateString('en-US')
    return patients.filter(p => {
      const dateVal = p.created_at || (p as any).createdAt || (p as any).createdDate || (p as any).date
      if (!dateVal) return false
      try {
        const d = new Date(dateVal).toLocaleDateString('en-US')
        return d === todayStr
      } catch {
        return false
      }
    }).length
  }, [patients])

  const todayRegFeesCollection = useMemo(() => {
    const todayStr = new Date().toLocaleDateString('en-US')
    return payments
      .filter(p => {
        if (isExpensePayment(p)) return false
        const isPaid = p.status === 'Paid' || p.status === 'Completed'
        if (!isPaid) return false
        if (!isRegistrationPaymentRecord(p)) return false
        if (!p.created_at && !p.createdAt && !p.date) return true
        const pDate = new Date(p.created_at || p.createdAt || p.date).toLocaleDateString('en-US')
        return pDate === todayStr
      })
      .reduce((acc, p) => acc + (Number(p.amount) || 0), 0)
  }, [payments])

  const formatShortPatientId = (patId?: string | null, fallbackId?: number | string) => {
    if (patId && String(patId).trim()) {
      return String(patId).trim()
    }
    if (fallbackId !== undefined && fallbackId !== null && String(fallbackId).trim()) {
      const num = Number(fallbackId)
      if (!isNaN(num)) {
        return `P-${String(num).padStart(4, '0')}`
      }
      return String(fallbackId).trim()
    }
    return 'P-0001'
  }

  const normalizePatientMatchId = (id?: string | number | null) => {
    if (id === undefined || id === null) return ''
    const s = String(id).trim().toLowerCase()
    const stripped = s.replace(/^(pat-|p-|#)/, '').replace(/^0+/, '')
    return stripped || s
  }

  const isPatientQueueMatch = (patient: any, q: any) => {
    const patId = String(patient.patient_id || patient.patientId || '').trim().toLowerCase()
    const dbId = patient.id ? String(patient.id).trim().toLowerCase() : ''
    const patName = (patient.full_name || patient.name || '').trim().toLowerCase()

    const qPatId = String(q.patient_id || q.patientId || '').trim().toLowerCase()
    const qPatName = (q.patient_name || q.patientName || '').trim().toLowerCase()

    // 1. Direct exact ID matches
    if (patId && qPatId && patId === qPatId) return true
    if (dbId && qPatId && dbId === qPatId) return true

    // 2. Normalized numeric/prefix matches (e.g. PAT-108 vs 108 vs P-108)
    const normPatId = normalizePatientMatchId(patId)
    const normDbId = normalizePatientMatchId(dbId)
    const normQPatId = normalizePatientMatchId(qPatId)
    if (normQPatId) {
      if (normPatId && normPatId === normQPatId) return true
      if (normDbId && normDbId === normQPatId) return true
    }

    // 3. Exact full name match (strictly exact equality, not substring)
    if (patName && qPatName && patName === qPatName) return true

    return false
  }

  // 3-way Queue Status Helper:
  // QUEUED = active in queue and waiting to be assigned
  // NOT_QUEUED = not still checked into queue
  // PASSED = signed, completed, or left from queue
  const getPatientQueueStatus = (patient: any, qVisits: QueueVisitType[]): 'QUEUED' | 'NOT_QUEUED' | 'PASSED' => {
    const visits = (qVisits || []).filter(q => isPatientQueueMatch(patient, q))

    if (!visits || visits.length === 0) {
      return 'NOT_QUEUED'
    }

    // Check if there is an active Waiting visit in the queue (waiting to be signed / unassigned)
    const activeWaitingVisit = visits.find(v => {
      const st = (v.status || '').toLowerCase()
      return st === 'waiting'
    })

    if (activeWaitingVisit) {
      return 'QUEUED'
    }

    // Check if patient was signed or passed through the queue
    const passedVisit = visits.find(v => {
      const st = (v.status || '').toLowerCase()
      return st === 'signed' || st === 'completed' || st === 'in progress' || st === 'called' || st === 'dispatched' || st === 'in room'
    })

    if (passedVisit) {
      return 'PASSED'
    }

    return 'NOT_QUEUED'
  }

  // Conflict Checker: A patient cannot be appointed if currently active in queue or already has an upcoming appointment
  const getPatientAppointmentConflict = (patName?: string, patId?: string | number) => {
    const cleanName = (patName || '').trim().toLowerCase()
    const cleanId = patId ? String(patId).trim().toLowerCase() : ''
    const normCleanId = normalizePatientMatchId(cleanId)

    // 1. Check if patient is currently active in the queue
    const activeQueue = queueVisits.find(q => {
      const qStatus = (q.status || '').toLowerCase()
      if (['completed', 'cancelled'].includes(qStatus)) return false
      const qName = (q.patient_name || q.patientName || '').trim().toLowerCase()
      const qId = String(q.patient_id || q.patientId || '').trim().toLowerCase()
      const normQId = normalizePatientMatchId(qId)

      if (cleanId && qId && cleanId === qId) return true
      if (normCleanId && normQId && normCleanId === normQId) return true
      if (cleanName && qName && cleanName === qName) return true
      return false
    })

    if (activeQueue) {
      return {
        hasConflict: true,
        title: 'Patient Currently in Queue',
        message: `Patient "${patName || 'Selected Patient'}" is already active in the queue with Token #${activeQueue.token_no || activeQueue.tokenNo} (Status: ${activeQueue.status}). Patients in the queue cannot be appointed again until completed or discharged.`
      }
    }

    // 2. Check if patient already has an active / upcoming appointment ("before appointed")
    const activeApt = appointments.find(a => {
      const aStatus = (a.status || 'Waiting').toLowerCase()
      if (aStatus.includes('cancel') || aStatus === 'completed') return false
      const aName = (a.patientName || a.patient_name || '').trim().toLowerCase()
      const aId = String(a.patient_id || a.patientId || '').trim().toLowerCase()
      const normAId = normalizePatientMatchId(aId)

      if (cleanId && aId && cleanId === aId) return true
      if (normCleanId && normAId && normCleanId === normAId) return true
      if (cleanName && aName && cleanName === aName) return true
      return false
    })

    if (activeApt) {
      return {
        hasConflict: true,
        title: 'Patient Already Appointed',
        message: `Patient "${patName || 'Selected Patient'}" already has an upcoming appointment (Apt #${activeApt.id} at ${activeApt.time || activeApt.appointment_time || 'today'}, Status: ${activeApt.status}). A patient cannot be appointed again until their current appointment is completed or cancelled.`
      }
    }

    return { hasConflict: false, title: '', message: '' }
  }

  // Active Hospital Workflow Checker:
  // Detects if a patient is already in queue, in consultation, undergoing a procedure,
  // awaiting diagnostic results, or has an incomplete prescription process.
  const getPatientWorkflowState = (patient: any, excludeAppointmentId?: number | null): { inWorkflow: boolean; label: string; reason: string } => {
    if (!patient) return { inWorkflow: false, label: '', reason: '' }

    const isUnregisteredOnline = Boolean(patient.__isUnregisteredOnline)
    const cleanName = (patient.full_name || patient.name || '').trim().toLowerCase()
    const rawId = !isUnregisteredOnline && patient.id !== undefined && patient.id !== null && Number(patient.id) > 0
      ? String(patient.id).trim().toLowerCase()
      : ''
    const patId = !isUnregisteredOnline
      ? (patient.patient_id || patient.patientId || '').trim().toLowerCase()
      : ''
    const normPatId = !isUnregisteredOnline ? normalizePatientMatchId(patId || rawId) : ''

    const matchesEntity = (idToCheck?: string | number | null, nameToCheck?: string | null) => {
      if (!isUnregisteredOnline && idToCheck !== undefined && idToCheck !== null) {
        const cId = String(idToCheck).trim().toLowerCase()
        const normCId = normalizePatientMatchId(cId)
        if (patId && cId === patId) return true
        if (rawId && cId === rawId) return true
        if (normPatId && normCId && normPatId === normCId) return true
      }
      if (nameToCheck && cleanName) {
        const cName = String(nameToCheck).trim().toLowerCase()
        if (cName === cleanName) return true
      }
      return false
    }

    // 1. Check if patient is in active queue (Waiting, Signed, In Progress, In Consultation, Serving, Calling, In Room, Triaged)
    const activeQueue = queueVisits.find(q => {
      if (!matchesEntity(q.patient_id, q.patient_name)) return false
      const s = (q.status || '').toLowerCase()
      return ['waiting', 'signed', 'in progress', 'in consultation', 'serving', 'calling', 'in room', 'triaged'].includes(s)
    })
    if (activeQueue) {
      const qSt = (activeQueue.status || '').toLowerCase()
      const isWait = qSt === 'waiting' || qSt === 'signed'
      return {
        inWorkflow: true,
        label: isWait ? 'In Queue' : 'In Consultation',
        reason: 'Already in consultation or prescription.'
      }
    }

    // 2. Incomplete Prescriptions (Pending, Processing, In Progress, Prescribed, Not Dispensed)
    const incompleteRx = prescriptions.find((rx: any) => {
      if (!matchesEntity(rx.patient_id || rx.patientId, rx.patient_name || rx.patientName)) return false
      const s = (rx.status || '').toLowerCase()
      const ds = (rx.dispense_status || '').toLowerCase()
      // If completed, dispensed, delivered, or cancelled, prescription is complete
      const isDone =
        ['dispensed', 'completed', 'medication completed', 'delivered', 'cancelled', 'paid & dispensed'].includes(s) ||
        ['completed', 'dispensed', 'cancelled'].includes(ds)
      return !isDone
    })
    if (incompleteRx) {
      return {
        inWorkflow: true,
        label: 'In Prescription',
        reason: 'Already in consultation or prescription.'
      }
    }

    // 3. Awaiting Diagnostic Results - Laboratory Orders
    const pendingLab = labRequests.find((lab: any) => {
      if (!matchesEntity(lab.patient_id || lab.patientId, lab.patient_name || lab.patientName)) return false
      const s = (lab.status || '').toLowerCase()
      return ['pending', 'in progress', 'processing', 'awaiting', 'sample collected', 'ordered', 'requested'].includes(s)
    })
    if (pendingLab) {
      return {
        inWorkflow: true,
        label: 'Awaiting Lab',
        reason: 'Already in consultation or prescription.'
      }
    }

    // 4. Awaiting Diagnostic Results - Radiology Requests
    const pendingRad = radiologyRequests.find((rad: any) => {
      if (!matchesEntity(rad.patient_id || rad.patientId, rad.patient_name || rad.patientName)) return false
      const s = (rad.status || '').toLowerCase()
      return ['pending', 'in progress', 'scheduled', 'awaiting', 'ordered', 'requested'].includes(s)
    })
    if (pendingRad) {
      return {
        inWorkflow: true,
        label: 'Awaiting Scan',
        reason: 'Already in consultation or prescription.'
      }
    }

    // 5. Active Appointment for Today (Scheduled, Confirmed, Arrived, In Progress)
    const todayStr = new Date().toISOString().split('T')[0]
    const activeApt = appointments.find(apt => {
      if (excludeAppointmentId && Number(apt.id) === Number(excludeAppointmentId)) return false
      if (!matchesEntity(apt.patient_id || apt.patientId, apt.patientName || apt.patient_name)) return false
      const aptDate = apt.date || (apt.appointment_date ? String(apt.appointment_date).split('T')[0] : '')
      const isTodayOrPending = !aptDate || aptDate === todayStr || aptDate.toLowerCase() === 'today'
      const s = (apt.status || '').toLowerCase()
      return isTodayOrPending && ['scheduled', 'confirmed', 'arrived', 'in progress', 'waiting'].includes(s)
    })
    if (activeApt) {
      return {
        inWorkflow: true,
        label: 'In Appointment',
        reason: 'Already in consultation or prescription.'
      }
    }

    return { inWorkflow: false, label: '', reason: '' }
  }

  // 1. Lab Payment Category Collections
  const unpaidLabList = useMemo(() => {
    return labRequests.filter((l: any) => {
      const pStatus = (l.payment_status || '').toUpperCase()
      const status = (l.status || '').toUpperCase()
      return pStatus !== 'PAID' && status !== 'CANCELLED'
    })
  }, [labRequests])

  const paidLabList = useMemo(() => {
    return labRequests.filter((l: any) => {
      const pStatus = (l.payment_status || '').toUpperCase()
      return pStatus === 'PAID'
    })
  }, [labRequests])

  const filteredLabList = useMemo(() => {
    const q = paymentsSearchQuery.toLowerCase().trim()
    let list = labRequests
    if (labSubFilter === 'UNPAID') {
      list = unpaidLabList
    } else if (labSubFilter === 'PAID') {
      list = paidLabList
    }
    if (q) {
      list = list.filter((l: any) =>
        ((l.patient_name || l.patientName) && (l.patient_name || l.patientName).toLowerCase().includes(q)) ||
        ((l.patient_id || l.patientId) && (l.patient_id || l.patientId).toLowerCase().includes(q)) ||
        ((l.test_names || l.testNames) && (l.test_names || l.testNames).toLowerCase().includes(q)) ||
        ((l.doctor_name || l.doctorName) && (l.doctor_name || l.doctorName).toLowerCase().includes(q)) ||
        (String(l.id).includes(q))
      )
    }
    return list
  }, [labRequests, unpaidLabList, paidLabList, labSubFilter, paymentsSearchQuery])

  // 2. Radiology Payment Category Collections
  const unpaidRadList = useMemo(() => {
    return radiologyRequests.filter((r: any) => {
      const pStatus = (r.payment_status || '').toUpperCase()
      const status = (r.status || '').toUpperCase()
      return pStatus !== 'PAID' && status !== 'CANCELLED'
    })
  }, [radiologyRequests])

  const paidRadList = useMemo(() => {
    return radiologyRequests.filter((r: any) => {
      const pStatus = (r.payment_status || '').toUpperCase()
      return pStatus === 'PAID'
    })
  }, [radiologyRequests])

  const filteredRadList = useMemo(() => {
    const q = paymentsSearchQuery.toLowerCase().trim()
    let list = radiologyRequests
    if (radSubFilter === 'UNPAID') {
      list = unpaidRadList
    } else if (radSubFilter === 'PAID') {
      list = paidRadList
    }
    if (q) {
      list = list.filter((r: any) =>
        ((r.patient_name || r.patientName) && (r.patient_name || r.patientName).toLowerCase().includes(q)) ||
        ((r.patient_id || r.patientId) && (r.patient_id || r.patientId).toLowerCase().includes(q)) ||
        ((r.scan_type || r.scanType) && (r.scan_type || r.scanType).toLowerCase().includes(q)) ||
        ((r.body_part || r.bodyPart) && (r.body_part || r.bodyPart).toLowerCase().includes(q)) ||
        ((r.doctor_name || r.doctorName) && (r.doctor_name || r.doctorName).toLowerCase().includes(q)) ||
        (String(r.id).includes(q))
      )
    }
    return list
  }, [radiologyRequests, unpaidRadList, paidRadList, radSubFilter, paymentsSearchQuery])

  // 3. General Payment Category Collections (Excludes standalone Lab and Radiology invoices and unified diagnostic invoices)
  const generalPaymentsMaster = useMemo(() => {
    return payments.filter(p =>
      !isExpensePayment(p) &&
      p.department !== 'Laboratory' &&
      p.service_type !== 'Laboratory' &&
      !p.invoice_no?.includes('LAB') &&
      p.department !== 'Radiology & Imaging' &&
      p.department !== 'Radiology' &&
      p.service_type !== 'Radiology' &&
      !p.invoice_no?.includes('RAD') &&
      p.service_type !== 'Diagnostics' &&
      p.department !== 'Diagnostics (Lab & Rad)' &&
      !p.invoice_no?.includes('DIAG') &&
      p.department !== 'Pharmacy' &&
      p.service_type !== 'PRESCRIPTION_BILLING' &&
      p.service_type !== 'Pharmacy' &&
      !p.invoice_no?.includes('RX')
    )
  }, [payments])

  const unpaidGeneralList = useMemo(() => {
    return generalPaymentsMaster.filter(p => p.status === 'Pending' || p.status === 'Unpaid')
  }, [generalPaymentsMaster])

  const paidGeneralList = useMemo(() => {
    return generalPaymentsMaster.filter(p => p.status === 'Paid' || p.status === 'Completed')
  }, [generalPaymentsMaster])

  const filteredGeneralList = useMemo(() => {
    const q = paymentsSearchQuery.toLowerCase().trim()
    let list = generalPaymentsMaster
    if (generalSubFilter === 'UNPAID') {
      list = unpaidGeneralList
    } else if (generalSubFilter === 'PAID') {
      list = paidGeneralList
    }
    if (q) {
      list = list.filter(p =>
        ((p.patient_name || p.patientName) && (p.patient_name || p.patientName)!.toLowerCase().includes(q)) ||
        ((p.patient_id || p.patientId) && (p.patient_id || p.patientId)!.toLowerCase().includes(q)) ||
        ((p.doctor_name || p.doctorName) && (p.doctor_name || p.doctorName)!.toLowerCase().includes(q)) ||
        ((p.invoice_no || p.invoiceNo) && (p.invoice_no || p.invoiceNo)!.toLowerCase().includes(q)) ||
        ((p.services_summary || p.servicesSummary) && (p.services_summary || p.servicesSummary)!.toLowerCase().includes(q))
      )
    }
    return list
  }, [generalPaymentsMaster, unpaidGeneralList, paidGeneralList, generalSubFilter, paymentsSearchQuery])

  // Master Financial Ledger List (includes all payments and pending diagnostic orders awaiting settlement, excluding Pharmacy/Prescriptions)
  const masterFinancialLedgerList = useMemo(() => {
    const pendingDiagnosticRows = (unifiedDiagnosticOrders || [])
      .filter(o => !o.isPaid)
      .map(o => ({
        id: Number(800000 + (o.department === 'Laboratory' ? 10000 : 20000) + Number(o.id)),
        patient_name: o.patient_name,
        patientName: o.patient_name,
        patient_id: o.patient_id,
        patientId: o.patient_id,
        doctor_name: o.doctor_name,
        doctorName: o.doctor_name,
        department: o.department === 'Laboratory' ? 'Laboratory' : 'Radiology & Imaging',
        invoice_no: `INV-${o.department === 'Laboratory' ? 'LAB' : 'RAD'}-${String(o.id).padStart(4, '0')}`,
        invoiceNo: `INV-${o.department === 'Laboratory' ? 'LAB' : 'RAD'}-${String(o.id).padStart(4, '0')}`,
        services_summary: o.itemsSummary,
        servicesSummary: o.itemsSummary,
        amount: Number(o.total_fee) || 0,
        payment_method: 'Awaiting Settlement',
        method: 'Awaiting Settlement',
        status: 'Unpaid',
        created_at: o.requested_date,
        isDiagnosticPending: true,
        diagnosticOrder: o
      }))

    return [
      ...(pendingDiagnosticRows as any as PaymentType[]),
      ...payments.filter(p => !isExpensePayment(p))
    ]
  }, [payments, unifiedDiagnosticOrders])

  const filteredPaymentsList = useMemo(() => {
    const q = paymentsSearchQuery.toLowerCase().trim()
    let list = masterFinancialLedgerList
    if (q) {
      list = list.filter(p =>
        ((p.patient_name || p.patientName) && (p.patient_name || p.patientName)!.toLowerCase().includes(q)) ||
        ((p.patient_id || p.patientId) && (p.patient_id || p.patientId)!.toLowerCase().includes(q)) ||
        ((p.doctor_name || p.doctorName) && (p.doctor_name || p.doctorName)!.toLowerCase().includes(q)) ||
        ((p.department) && p.department.toLowerCase().includes(q)) ||
        ((p.invoice_no || p.invoiceNo) && (p.invoice_no || p.invoiceNo)!.toLowerCase().includes(q)) ||
        ((p.services_summary || p.servicesSummary) && (p.services_summary || p.servicesSummary)!.toLowerCase().includes(q))
      )
    }
    return list
  }, [masterFinancialLedgerList, paymentsSearchQuery])

  // Financial Metrics - strictly based on real calculated total_fee / amount, never hardcoded multipliers
  const labCollectedMoney = useMemo(() => {
    return paidLabList.reduce((sum, l: any) => sum + (Number(l.total_fee || (l as any).fee) || 0), 0)
  }, [paidLabList])

  const labPendingMoney = useMemo(() => {
    return unpaidLabList.reduce((sum, l: any) => sum + (Number(l.total_fee || (l as any).fee) || 0), 0)
  }, [unpaidLabList])

  const radCollectedMoney = useMemo(() => {
    return paidRadList.reduce((sum, r: any) => sum + (Number(r.total_fee || (r as any).fee) || 0), 0)
  }, [paidRadList])

  const radPendingMoney = useMemo(() => {
    return unpaidRadList.reduce((sum, r: any) => sum + (Number(r.total_fee || (r as any).fee) || 0), 0)
  }, [unpaidRadList])

  const generalCollectedMoney = useMemo(() => {
    return paidGeneralList.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  }, [paidGeneralList])

  const generalPendingMoney = useMemo(() => {
    return unpaidGeneralList.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  }, [unpaidGeneralList])

  const totalMoneyCollectedToday = useMemo(() => {
    return payments
      .filter(p =>
        !isExpensePayment(p) &&
        (p.status === 'Paid' || p.status === 'Completed') &&
        (Number(p.amount) || 0) > 0 &&
        p.department !== 'Pharmacy' &&
        p.service_type !== 'PRESCRIPTION_BILLING' &&
        !p.invoice_no?.includes('RX')
      )
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  }, [payments])

  const totalPendingMoney = useMemo(() => {
    // 1. Pending fees from clinical diagnostic orders (Lab & Radiology orders awaiting payment approval)
    const diagnosticPending = (labPendingMoney || 0) + (radPendingMoney || 0)

    // 2. Pending money from recorded general payment invoices (Consultation, Registration, etc. excluding Pharmacy)
    const generalPending = generalPendingMoney || 0

    // 3. Any other non-pharmacy pending records in payments table that aren't already included in unpaidGeneralList
    const otherPendingInvoices = payments
      .filter(p =>
        (p.status === 'Pending' || p.status === 'Unpaid') &&
        p.department !== 'Pharmacy' &&
        p.service_type !== 'PRESCRIPTION_BILLING' &&
        p.service_type !== 'Pharmacy' &&
        !p.invoice_no?.includes('RX') &&
        !unpaidGeneralList.some(ug => ug.id === p.id)
      )
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0)

    return diagnosticPending + generalPending + otherPendingInvoices
  }, [labPendingMoney, radPendingMoney, generalPendingMoney, unpaidGeneralList, payments])

  const totalPendingCount = useMemo(() => {
    const diagCount = unifiedDiagnosticOrders.filter(o => !o.isPaid).length
    const generalCount = unpaidGeneralList.length
    return diagCount + generalCount
  }, [unifiedDiagnosticOrders, unpaidGeneralList])

  // Pagination for Active Category
  const activeCategoryCount = useMemo(() => {
    if (paymentCategory === 'LAB') return filteredLabList.length
    if (paymentCategory === 'RADIOLOGY') return filteredRadList.length
    if (paymentCategory === 'GENERAL') return filteredGeneralList.length
    return filteredPaymentsList.length
  }, [paymentCategory, filteredLabList.length, filteredRadList.length, filteredGeneralList.length, filteredPaymentsList.length])

  const paymentsTotalPages = Math.ceil(activeCategoryCount / paymentsPageSize) || 1

  const paginatedLabList = useMemo(() => {
    const start = (paymentsCurrentPage - 1) * paymentsPageSize
    return filteredLabList.slice(start, start + paymentsPageSize)
  }, [filteredLabList, paymentsCurrentPage])

  const paginatedRadList = useMemo(() => {
    const start = (paymentsCurrentPage - 1) * paymentsPageSize
    return filteredRadList.slice(start, start + paymentsPageSize)
  }, [filteredRadList, paymentsCurrentPage])

  const paginatedGeneralList = useMemo(() => {
    const start = (paymentsCurrentPage - 1) * paymentsPageSize
    return filteredGeneralList.slice(start, start + paymentsPageSize)
  }, [filteredGeneralList, paymentsCurrentPage])

  const paginatedPayments = useMemo(() => {
    const start = (paymentsCurrentPage - 1) * paymentsPageSize
    return filteredPaymentsList.slice(start, start + paymentsPageSize)
  }, [filteredPaymentsList, paymentsCurrentPage])

  // Directory Filter & Pagination
  const directoryCounts = useMemo(() => {
    let outpatientCount = 0
    let inpatientCount = 0
    let queuedCount = 0
    let notQueuedCount = 0
    let passedCount = 0

    patients.forEach(p => {
      const type = (p.patient_type || p.patientType || 'OUTPATIENT').toUpperCase()
      if (type === 'INPATIENT') inpatientCount++
      else outpatientCount++

      const qSt = getPatientQueueStatus(p, queueVisits)
      if (qSt === 'QUEUED') queuedCount++
      else if (qSt === 'PASSED') passedCount++
      else notQueuedCount++
    })

    return {
      all: patients.length,
      outpatient: outpatientCount,
      inpatient: inpatientCount,
      queued: queuedCount,
      notQueued: notQueuedCount,
      passed: passedCount
    }
  }, [patients, queueVisits])

  const filteredDirectoryPatients = useMemo(() => {
    let list = patients

    if (directoryTypeFilter !== 'ALL') {
      list = list.filter(p => {
        const type = (p.patient_type || p.patientType || 'OUTPATIENT').toUpperCase()
        return type === directoryTypeFilter
      })
    }

    if (directoryQueueFilter !== 'ALL') {
      list = list.filter(p => {
        return getPatientQueueStatus(p, queueVisits) === directoryQueueFilter
      })
    }

    const q = directorySearch.toLowerCase().trim()
    if (!q) return list
    return list.filter(p =>
      ((p.name || p.full_name) && (p.name || p.full_name)!.toLowerCase().includes(q)) ||
      (p.phone && p.phone.toLowerCase().includes(q)) ||
      ((p.patientId || p.patient_id) && (p.patientId || p.patient_id)!.toLowerCase().includes(q)) ||
      ((p.bloodGroup || p.blood_group) && (p.bloodGroup || p.blood_group)!.toLowerCase().includes(q)) ||
      (p.address && p.address.toLowerCase().includes(q))
    )
  }, [patients, directorySearch, directoryTypeFilter, directoryQueueFilter, queueVisits])

  const dirTotalPages = Math.ceil(filteredDirectoryPatients.length / dirPageSize) || 1
  const paginatedDirectoryPatients = useMemo(() => {
    const start = (dirCurrentPage - 1) * dirPageSize
    return filteredDirectoryPatients.slice(start, start + dirPageSize)
  }, [filteredDirectoryPatients, dirCurrentPage])

  const overviewDirTotalPages = Math.ceil(filteredDirectoryPatients.length / overviewDirPageSize) || 1
  const paginatedOverviewPatients = useMemo(() => {
    const start = (overviewDirPage - 1) * overviewDirPageSize
    return filteredDirectoryPatients.slice(start, start + overviewDirPageSize)
  }, [filteredDirectoryPatients, overviewDirPage])

  // Appointments Filter & Pagination (Waiting vs Arrived vs Cancelled)
  const appointmentCounts = useMemo(() => {
    let waiting = 0, arrived = 0, cancelled = 0
    appointments.forEach(a => {
      const st = (a.status || 'Waiting').toLowerCase()
      if (st === 'arrived' || st === 'completed') arrived++
      else if (st.includes('cancel')) cancelled++
      else waiting++
    })
    return {
      all: appointments.length,
      waiting,
      arrived,
      cancelled,
      scheduled: waiting,
      confirmed: arrived
    }
  }, [appointments])

  const filteredAppointments = useMemo(() => {
    let list = appointments
    if (aptStatusFilter === 'Waiting') {
      list = list.filter(a => {
        const st = (a.status || 'Waiting').toLowerCase()
        return st !== 'arrived' && st !== 'completed' && !st.includes('cancel')
      })
    } else if (aptStatusFilter === 'Arrived') {
      list = list.filter(a => {
        const st = (a.status || 'Waiting').toLowerCase()
        return st === 'arrived' || st === 'completed'
      })
    } else if (aptStatusFilter === 'Cancelled') {
      list = list.filter(a => {
        const st = (a.status || 'Waiting').toLowerCase()
        return st.includes('cancel')
      })
    }
    const q = aptSearchQuery.toLowerCase().trim()
    if (!q) return list
    const qNumeric = q.replace(/^#|^apt-?/i, '').replace(/^0+/, '')
    return list.filter(a => {
      const bookingId = ((a as any).booking_id || `APT-${String(a.id).padStart(5, '0')}`).toLowerCase()
      const idStr = String(a.id || '')
      return (
        bookingId.includes(q) ||
        `#${idStr}`.includes(q) ||
        (qNumeric && idStr === qNumeric) ||
        Boolean((a as any).transaction_id && String((a as any).transaction_id).toLowerCase().includes(q)) ||
        Boolean((a.patientName || a.patient_name) && (a.patientName || a.patient_name)!.toLowerCase().includes(q)) ||
        Boolean(a.patient_id && String(a.patient_id).toLowerCase().includes(q)) ||
        Boolean((a.doctor || a.doctor_name) && (a.doctor || a.doctor_name)!.toLowerCase().includes(q)) ||
        Boolean((a.appointment_type || a.type) && (a.appointment_type || a.type)!.toLowerCase().includes(q)) ||
        Boolean(a.notes && String(a.notes).toLowerCase().includes(q)) ||
        Boolean(a.status && a.status.toLowerCase().includes(q))
      )
    })
  }, [appointments, aptSearchQuery, aptStatusFilter])

  const aptTotalPages = Math.ceil(filteredAppointments.length / aptPageSize) || 1
  const paginatedAppointments = useMemo(() => {
    const start = (aptCurrentPage - 1) * aptPageSize
    return filteredAppointments.slice(start, start + aptPageSize)
  }, [filteredAppointments, aptCurrentPage])

  // Queue Filter & Pagination (Reception Queue strictly shows patients waiting to be signed)
  const queueCounts = useMemo(() => {
    let waiting = 0, signed = 0, inProgress = 0, completed = 0
    queueVisits.forEach(v => {
      const st = (v.status || 'Waiting').toLowerCase()
      if (st === 'signed') {
        signed++
      } else if (st === 'in progress' || st === 'in room' || st === 'called') {
        inProgress++
      } else if (st === 'completed' || st === 'finished') {
        completed++
      } else if (st === 'waiting') {
        waiting++
      }
    })
    return { all: waiting + signed, waiting, signed, inProgress, completed }
  }, [queueVisits])

  const filteredQueueVisits = useMemo(() => {
    let list = queueVisits
    if (queueStatusFilter === 'SIGNED') {
      list = list.filter(v => (v.status || '').toLowerCase() === 'signed')
    } else {
      // Default: Active queue in reception only shows patients waiting to be signed; removes signed, called, in progress, & consulted patients!
      list = list.filter(v => {
        const st = (v.status || 'Waiting').toLowerCase()
        return st !== 'signed' && st !== 'completed' && st !== 'finished' && st !== 'in progress' && st !== 'in room' && st !== 'called' && st !== 'cancelled'
      })
    }
    const q = queueSearch.toLowerCase().trim()
    let filtered = list
    if (q) {
      filtered = list.filter(v =>
        ((v.patientName || v.patient_name) && (v.patientName || v.patient_name)!.toLowerCase().includes(q)) ||
        ((v.patientId || v.patient_id) && (v.patientId || v.patient_id)!.toLowerCase().includes(q)) ||
        ((v.tokenNo || v.token_no) && (v.tokenNo || v.token_no)!.toLowerCase().includes(q)) ||
        ((v.doctor || v.doctor_name) && (v.doctor || v.doctor_name)!.toLowerCase().includes(q))
      )
    }

    // Queue Priority Sorting (Requirements 3 & 4):
    // 1. Returned patients (visit_time === 'Returned' or time === 'Returned' or is_returned) MUST be FIRST in order
    // 2. Normal checked-in patients MUST be ordered by check-in time: first checked-in is first (second in returned patient), newest checked-in is last in order
    return [...filtered].sort((a, b) => {
      const aReturned = (a.visit_time === 'Returned' || a.time === 'Returned' || !!a.is_returned) ? 1 : 0
      const bReturned = (b.visit_time === 'Returned' || b.time === 'Returned' || !!b.is_returned) ? 1 : 0

      if (aReturned !== bReturned) {
        return bReturned - aReturned // 1 comes before 0: returned patient is first in order
      }

      if (aReturned && bReturned) {
        return (b.id || 0) - (a.id || 0) // most recently returned first
      }

      // Normal waiting patients: FIFO (First In, First Out)
      // Earliest check-in / lowest id comes first (second after returned patient)
      // Newest check-in / highest id comes last
      const aOrder = a.created_at ? new Date(a.created_at).getTime() : (a.id || 0)
      const bOrder = b.created_at ? new Date(b.created_at).getTime() : (b.id || 0)
      return aOrder - bOrder
    })
  }, [queueVisits, queueSearch, queueStatusFilter])

  const queueTotalPages = Math.ceil(filteredQueueVisits.length / queuePageSize) || 1
  const paginatedQueueVisits = useMemo(() => {
    const start = (queueCurrentPage - 1) * queuePageSize
    return filteredQueueVisits.slice(start, start + queuePageSize)
  }, [filteredQueueVisits, queueCurrentPage])

  // Doctors Filter & Pagination
  const docCounts = useMemo(() => {
    const depts: Record<string, number> = { ALL: availableDoctors.length }
    availableDoctors.forEach(d => {
      depts[d.dept] = (depts[d.dept] || 0) + 1
    })
    return depts
  }, [availableDoctors])

  const filteredDoctors = useMemo(() => {
    let list = availableDoctors
    if (docDeptFilter !== 'ALL') {
      list = list.filter(d => d.dept === docDeptFilter)
    }
    const q = docSearchQuery.toLowerCase().trim()
    if (!q) return list
    return list.filter(d =>
      d.name.toLowerCase().includes(q) ||
      d.dept.toLowerCase().includes(q) ||
      (d.room && d.room.toLowerCase().includes(q)) ||
      (d.phone && d.phone.toLowerCase().includes(q))
    )
  }, [availableDoctors, docSearchQuery, docDeptFilter])

  const docTotalPages = Math.ceil(filteredDoctors.length / docPageSize) || 1
  const paginatedDoctors = useMemo(() => {
    const start = (docCurrentPage - 1) * docPageSize
    return filteredDoctors.slice(start, start + docPageSize)
  }, [filteredDoctors, docCurrentPage])

  const submitNewDoctor = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!doctorForm.name.trim()) return
    setSaving(true)
    try {
      const email = doctorForm.email || `${doctorForm.name.toLowerCase().replace(/[^a-z0-9]/g, '')}@hospital.com`
      let createdId = Date.now()
      try {
        const createdUser = await userService.createUser({
          full_name: doctorForm.name.trim(),
          email: email,
          role: 'Doctor',
          department: doctorForm.dept || 'Cardiology',
          phone: doctorForm.phone || '+252 61 500 0000',
          password: 'doctorpassword',
          status: 'Active'
        })
        if (createdUser && createdUser.id) createdId = createdUser.id
      } catch (userErr) {
        console.warn('Could not persist to User table:', userErr)
      }

      const newDoc = {
        id: createdId,
        name: doctorForm.name.trim(),
        dept: doctorForm.dept,
        phone: doctorForm.phone || '+252 61 500 0000',
        email: email,
        room: doctorForm.room || 'Room 101',
        shift: doctorForm.shift || 'Morning (8am-2pm)',
        status: doctorForm.status || 'Available Today',
        avatar: '/avatars/doctor_ahmed.jpg',
        avatar_url: '/avatars/doctor_ahmed.jpg'
      }
      setAvailableDoctors(prev => [newDoc, ...prev.filter(d => d.name !== newDoc.name)])
      setPaymentToastMessage(`Doctor ${newDoc.name} registered and saved to hospital database!`)
      setTimeout(() => setPaymentToastMessage(''), 4000)
      closeModal()
      setDoctorForm({
        name: '',
        dept: 'Cardiology',
        phone: '',
        email: '',
        room: 'Room 101',
        shift: 'Morning (8am-2pm)',
        status: 'Available Today'
      })
    } catch (err: any) {
      alert(`Error saving doctor: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  // Navigation Items Definition
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
    { id: 'patient_reg', label: 'Register Workspaces', icon: 'M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z' },
    { id: 'appointment', label: 'Appointment', icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
    { id: 'queue', label: 'Visit / Queue', badge: filteredQueueVisits.length > 0 ? String(filteredQueueVisits.length) : undefined, icon: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10' },
    { id: 'inpatients', label: 'Ward & Bed Management', icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
    { id: 'doctors', label: 'Doctors', icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z' },
    { id: 'payments', label: 'Payments', badge: totalPendingCount > 0 ? String(totalPendingCount) : undefined, icon: 'M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z' },
    { id: 'reports', label: 'Reports', icon: 'M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
    { id: 'notices', label: 'Notice Board', icon: 'M11 5.888T11.5 7.5v8.5a.5.5 0 01-1 0V7.5a.5.5 0 01.5-.888zm5.5 1.5a.5.5 0 00-.5.5v7.5a.5.5 0 001 0V7.888a.5.5 0 00-.5-.5zM7 7.5a.5.5 0 00-.5.5v7.5a.5.5 0 001 0V8a.5.5 0 00-.5-.5z' },
    { id: 'settings', label: 'Settings', icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z' }
  ]

  // Handlers
  const handleLogout = async () => {
    await logout()
    router.push('/login')
  }

  const openModal = (modalName: string) => {
    if (modalName === 'appointment') {
      const todayStr = getTodayLocalDateStr()
      setAppointmentForm(prev => ({
        ...prev,
        date: prev.date && prev.date >= todayStr ? prev.date : todayStr,
        time: prev.time || getDefaultAppointmentTime()
      }))
    }
    if (modalName === 'payment') {
      setActiveFeeDetail(null)
      setViewingPrescriptionDetail(null)
    }
    setActiveModal(modalName)
  }

  const closeModal = () => {
    setActiveModal(null)
    setActiveFeeDetail(null)
    setViewingPrescriptionDetail(null)
    setIsTimePickerOpen(false)
    setPaymentModalError('')
    setEditingPayment(null)
    setShowDuplicateModal(false)
    setDuplicateDetectedPatient(null)
    setDuplicateReason('')
    setLiveDuplicate(null)
    setViewPatientSource(null)
  }

  // Handle outside click for Custom Time Picker
  useEffect(() => {
    const handleOutsideTimePickerClick = (e: MouseEvent | TouchEvent) => {
      if (timePickerRef.current && !timePickerRef.current.contains(e.target as Node)) {
        setIsTimePickerOpen(false)
      }
    }
    if (isTimePickerOpen) {
      document.addEventListener('mousedown', handleOutsideTimePickerClick)
      document.addEventListener('touchstart', handleOutsideTimePickerClick)
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideTimePickerClick)
      document.removeEventListener('touchstart', handleOutsideTimePickerClick)
    }
  }, [isTimePickerOpen])

  // Live debounced duplicate patient lookup (True ONLY for the phone number, NOT the name)
  useEffect(() => {
    if (activeModal !== 'patient') {
      setLiveDuplicate(null)
      return
    }

    const trimmedPhone = (patientForm.phone || '').trim()

    // Condition is true ONLY for phone number (at least 6 digits), NOT the name
    if (!trimmedPhone || trimmedPhone.length < 6) {
      setLiveDuplicate(null)
      return
    }

    const timer = setTimeout(async () => {
      try {
        setIsCheckingDuplicate(true)
        const res = await receptionService.checkDuplicatePatient({
          phone: trimmedPhone
        })
        if (res?.isDuplicate && res.existingPatient) {
          setLiveDuplicate(res.existingPatient)
        } else {
          setLiveDuplicate(null)
        }
      } catch (err) {
        console.error('Live duplicate check failed:', err)
      } finally {
        setIsCheckingDuplicate(false)
      }
    }, 400)

    return () => clearTimeout(timer)
  }, [patientForm.phone, activeModal])

  // Patient Submissions with Duplicate Detection Interception
  const submitNewPatient = async (e: React.FormEvent, forceDuplicate: boolean = false) => {
    if (e && e.preventDefault) e.preventDefault()
    if (saving) return

    // 1. Validate Patient Full Name
    const nameRes = validatePatientName(patientForm.name)
    if (!nameRes.valid) {
      alert(`⚠️ Patient Validation Error:\n\n${nameRes.error}`)
      return
    }
    const trimmedName = nameRes.value

    // 2. Validate Patient Age (Supports Adults, Children, Infants in Months, and Newborns in Days)
    const ageRes = validateAge(patientForm.age, patientForm.ageUnit)
    if (!ageRes.valid) {
      alert(`⚠️ Patient Validation Error:\n\n${ageRes.error}`)
      return
    }

    // 3. Validate Phone (if provided or required by desk settings)
    if (deskSettings.requirePhone || (patientForm.phone && patientForm.phone.trim() !== '')) {
      const phoneRes = validatePhone(patientForm.phone, deskSettings.requirePhone)
      if (!phoneRes.valid) {
        alert(`⚠️ Patient Validation Error:\n\n${phoneRes.error}`)
        return
      }
    }

    // 4. Validate Address (if provided, must contain real text — not pure numbers)
    if (patientForm.address && patientForm.address.trim() !== '') {
      const addrRes = validateNonNumericText(patientForm.address, 'Address', 2, 180, false)
      if (!addrRes.valid) {
        alert(`⚠️ Patient Validation Error:\n\n${addrRes.error}`)
        return
      }
    }

    // 5. Validate Registration Fee Amount
    if (patientForm.collectRegFee) {
      const feeRes = validateAmount(patientForm.regFeeAmount, 'Registration fee', 0)
      if (!feeRes.valid) {
        alert(`⚠️ Patient Validation Error:\n\n${feeRes.error}`)
        return
      }
    }

    // 6. Validate Initial Vital Signs (if toggled on)
    if (patientForm.recordVitals && patientForm.vitals) {
      if (patientForm.vitals.bp) {
        const bpRes = validateBloodPressure(patientForm.vitals.bp, false)
        if (!bpRes.valid) { alert(`⚠️ Vitals Validation Error:\n\n${bpRes.error}`); return }
      }
      if (patientForm.vitals.temperature) {
        const tempRes = validateVitalSign('temp', patientForm.vitals.temperature, false)
        if (!tempRes.valid) { alert(`⚠️ Vitals Validation Error:\n\n${tempRes.error}`); return }
      }
      if (patientForm.vitals.pulse) {
        const pulseRes = validateVitalSign('pulse', patientForm.vitals.pulse, false)
        if (!pulseRes.valid) { alert(`⚠️ Vitals Validation Error:\n\n${pulseRes.error}`); return }
      }
      if (patientForm.vitals.spo2) {
        const spo2Res = validateVitalSign('spo2', patientForm.vitals.spo2, false)
        if (!spo2Res.valid) { alert(`⚠️ Vitals Validation Error:\n\n${spo2Res.error}`); return }
      }
      if (patientForm.vitals.respRate) {
        const rrRes = validateVitalSign('resp', patientForm.vitals.respRate, false)
        if (!rrRes.valid) { alert(`⚠️ Vitals Validation Error:\n\n${rrRes.error}`); return }
      }
      if (patientForm.vitals.weight) {
        const wtRes = validateBodyMetric('weight', patientForm.vitals.weight, false)
        if (!wtRes.valid) { alert(`⚠️ Vitals Validation Error:\n\n${wtRes.error}`); return }
      }
      if (patientForm.vitals.height) {
        const htRes = validateBodyMetric('height', patientForm.vitals.height, false)
        if (!htRes.valid) { alert(`⚠️ Vitals Validation Error:\n\n${htRes.error}`); return }
      }
    }

    // 5. Pre-check for duplicate patient if phone provided and not explicitly forced
    const trimmedPhone = (patientForm.phone || '').trim()
    if (!forceDuplicate && trimmedPhone && trimmedPhone.length >= 6) {
      setSaving(true)
      try {
        const dupRes = await receptionService.checkDuplicatePatient({
          phone: trimmedPhone
        })
        if (dupRes?.isDuplicate && dupRes.existingPatient) {
          setDuplicateDetectedPatient(dupRes.existingPatient)
          setDuplicateReason(dupRes.reason || `The phone number "${trimmedPhone}" is already registered to patient "${dupRes.existingPatient.name || dupRes.existingPatient.full_name}".`)
          setShowDuplicateModal(true)
          playRealtimeSound('ping')
          setSaving(false)
          return
        }
      } catch (checkErr) {
        console.warn('Duplicate pre-check warning:', checkErr)
      }
    } else {
      setSaving(true)
    }

    try {
      const newPatRaw = await receptionService.createPatient({
        name: trimmedName,
        gender: patientForm.gender,
        bloodGroup: patientForm.bloodGroup,
        age: patientForm.age !== '' ? parseInt(patientForm.age, 10) : null,
        age_unit: patientForm.ageUnit || 'Years',
        phone: patientForm.phone && patientForm.phone.trim() !== '' ? patientForm.phone.trim() : null,
        address: patientForm.address || 'Abudwak',
        patientType: patientForm.patientType,
        recordVitals: patientForm.recordVitals,
        vitals: patientForm.vitals,
        allow_duplicate: forceDuplicate
      })
      const normalizedPat = {
        ...newPatRaw,
        id: newPatRaw.id,
        name: newPatRaw.full_name || newPatRaw.name || trimmedName,
        patientId: newPatRaw.patient_id || newPatRaw.patientId,
        gender: newPatRaw.gender || patientForm.gender,
        bloodGroup: newPatRaw.blood_group || newPatRaw.bloodGroup || patientForm.bloodGroup,
        age: newPatRaw.age ?? (patientForm.age !== '' ? parseInt(patientForm.age, 10) : 0),
        age_unit: newPatRaw.age_unit || patientForm.ageUnit || 'Years',
        age_months: newPatRaw.age_months ?? null,
        age_display: newPatRaw.age_display || (patientForm.ageUnit === 'Months' ? `${patientForm.age} Months` : patientForm.ageUnit === 'Days' ? `${patientForm.age} Days` : `${patientForm.age} Years`),
        phone: newPatRaw.phone || patientForm.phone,
        address: newPatRaw.address || patientForm.address,
        patientType: newPatRaw.patient_type || newPatRaw.patientType || patientForm.patientType,
        patient_type: newPatRaw.patient_type || newPatRaw.patientType || patientForm.patientType
      }
      setPatients(prev => [normalizedPat, ...prev])

      // Auto-Record Registration Fee Payment if checked
      if (patientForm.collectRegFee && Number(patientForm.regFeeAmount) > 0) {
        try {
          const invNo = `INV-REG-${Date.now().toString().slice(-6)}`
          const newPayment = await receptionService.createPayment({
            patient_name: normalizedPat.name,
            patient_id: String(normalizedPat.patientId || normalizedPat.id),
            department: 'Registration',
            service_type: 'Registration',
            related_id: `REG-${String(normalizedPat.patientId || normalizedPat.id)}`,
            invoice_no: invNo,
            services_summary: `Patient Registration & Master File Card (${normalizedPat.patientType || 'OPD'})`,
            amount: Number(patientForm.regFeeAmount),
            subtotal: Number(patientForm.regFeeAmount),
            discount: 0,
            tax: 0,
            payment_method: patientForm.paymentMethod || 'EVC Plus',
            status: patientForm.paymentStatus || 'Paid'
          })
          if (newPayment) {
            setPayments(prev => [newPayment, ...prev])
          }
          broadcastRealtimeEvent({
            type: HMS_EVENTS.PAYMENT_UPDATED,
            sender: userName,
            patientId: String(normalizedPat.patientId || normalizedPat.id),
            patientName: normalizedPat.name,
            message: `Registration Fee of $${patientForm.regFeeAmount} collected for ${normalizedPat.name}`
          })
        } catch (payErr) {
          console.error('Failed to auto-record registration payment:', payErr)
        }
      }

      // Broadcast instant sub-second event
      broadcastRealtimeEvent({
        type: HMS_EVENTS.PATIENT_REGISTERED,
        sender: userName,
        patientId: String(normalizedPat.patientId || normalizedPat.id),
        patientName: normalizedPat.name,
        message: `Registered new patient ${normalizedPat.name}`
      })

      playRealtimeSound('success')
      const isRegisteredAsInpatient = patientForm.patientType === 'INPATIENT'
      setPaymentToastMessage(
        isRegisteredAsInpatient
          ? `Inpatient ${trimmedName} (${normalizedPat.patientId}) registered successfully! Open Ward & Bed Management to assign their bed.`
          : `Patient ${trimmedName} registered successfully with ${patientForm.collectRegFee ? `$${patientForm.regFeeAmount} registration payment` : 'waived fee'}!`
      )
      setTimeout(() => setPaymentToastMessage(''), 5000)
      closeModal()
      setPatientForm({
        name: '',
        gender: 'Male',
        bloodGroup: 'Unknown',
        age: '',
        ageUnit: 'Years',
        phone: '',
        address: '',
        patientType: 'OUTPATIENT',
        recordVitals: false,
        collectRegFee: true,
        regFeeAmount: '5',
        paymentMethod: 'EVC Plus',
        paymentStatus: 'Paid',
        vitals: { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }
      })
    } catch (err: any) {
      if (err?.response?.status === 409 && err?.response?.data?.isDuplicate) {
        const existing = err.response.data.existingPatient
        setDuplicateDetectedPatient(existing)
        setDuplicateReason(err.response.data.detail || 'This patient has already been registered.')
        setShowDuplicateModal(true)
        playRealtimeSound('ping')
        return
      }
      alert(`Error registering patient: ${err?.response?.data?.detail || err.message || 'Failed'}`)
    } finally {
      setSaving(false)
    }
  }

  // Appointment Submissions
  const submitNewAppointment = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const pName = (appointmentForm.patientName || '').trim()
      const pId = appointmentForm.patientId

      // Validate patient name
      const nameRes = validatePatientName(pName)
      if (!nameRes.valid) {
        showNotice('Appointment Validation Error', nameRes.error || 'Patient name is required.', 'warning')
        setSaving(false)
        return
      }

      // Validate doctor selection
      const docRes = validateSelect(appointmentForm.doctor, ['', 'Select Doctor', 'Unassigned'], 'Doctor')
      if (!docRes.valid) {
        showNotice('Appointment Validation Error', docRes.error || 'Please select an assigned doctor.', 'warning')
        setSaving(false)
        return
      }

      // Check if patient already active in queue or has an active appointment
      const conflict = getPatientAppointmentConflict(pName, pId)
      if (conflict.hasConflict) {
        showNotice(conflict.title, conflict.message, 'warning')
        setSaving(false)
        return
      }

      const todayStr = getTodayLocalDateStr()
      const selectedDate = appointmentForm.date || todayStr
      if (selectedDate < todayStr) {
        showNotice('Invalid Appointment Date', 'Past dates are not allowed. Only today or future dates can be scheduled.', 'warning')
        setSaving(false)
        return
      }

      const selectedTime = appointmentForm.time ? formatTimeTo12H(appointmentForm.time.trim()) : '10:00 AM'

      // If scheduled for today, verify time hasn't passed
      if (selectedDate === todayStr) {
        const time24 = formatTimeTo24H(selectedTime)
        if (time24) {
          const [h, m] = time24.split(':').map(Number)
          const aptMins = h * 60 + m
          const now = new Date()
          const currentMins = now.getHours() * 60 + now.getMinutes()
          if (aptMins < currentMins - 15) {
            showNotice('Invalid Appointment Time', `The appointment time (${selectedTime}) has already passed for today. Please select an upcoming time slot.`, 'warning')
            setSaving(false)
            return
          }
        }
      }

      const feeRes = validateAmount(appointmentForm.fee ?? 0, 'Consultation fee', 0)
      if (!feeRes.valid) {
        showNotice('Appointment Validation Error', feeRes.error || 'Consultation fee cannot be negative.', 'warning')
        setSaving(false)
        return
      }
      const feeVal = feeRes.value
      const payStatus = feeVal === 0 ? 'Free' : (appointmentForm.payment_status || 'Paid')
      const payMethod = feeVal === 0 ? 'None' : (appointmentForm.payment_method || 'Cash')

      const newApt = await receptionService.createAppointment({
        patientName: pName,
        doctor: appointmentForm.doctor,
        time: selectedTime,
        date: selectedDate,
        type: appointmentForm.type,
        status: 'Waiting',
        fee: feeVal,
        payment_status: payStatus,
        payment_method: payMethod
      })
      setAppointments(prev => [newApt, ...prev])

      // If fee was charged or paid, refresh payments to show new invoice/credit transaction
      if (feeVal > 0) {
        try {
          const freshPays = await receptionService.getPayments()
          if (Array.isArray(freshPays)) setPayments(freshPays)
        } catch (e) { }
      }

      broadcastRealtimeEvent({
        type: HMS_EVENTS.APPOINTMENT_UPDATED,
        sender: userName,
        patientName: pName,
        doctorName: appointmentForm.doctor,
        message: `Booked appointment for ${pName} on ${selectedDate} at ${selectedTime} (${feeVal === 0 ? 'Free' : '$' + feeVal + ' - ' + payStatus})`
      })

      setAppointmentSuccessMessage(`Appointment booked successfully for ${pName}! ${feeVal > 0 ? `Consultation fee: $${feeVal} (${payStatus})` : 'Complimentary / Free visit.'}`)
      setTimeout(() => setAppointmentSuccessMessage(''), 4000)
      closeModal()
      setAppointmentForm({ patientId: '', patientName: '', doctor: '', time: getDefaultAppointmentTime(), date: getTodayLocalDateStr(), type: 'General Consultation', status: 'Waiting', fee: 10, payment_status: 'Paid', payment_method: 'Cash' })
      printAppointmentSlip(newApt)
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err.message || 'Failed'
      showNotice('Appointment Booking Notice', msg, 'warning')
    } finally {
      setSaving(false)
    }
  }

  const submitAppointmentWorkspaceForm = async (e: React.FormEvent) => {
    e.preventDefault()
    const pat = patients.find(p => String(p.id) === String(aptWsForm.selectedPatientId))
    if (!pat) {
      showNotice('Select Patient', 'Please select a registered patient before booking an appointment.', 'info')
      return
    }

    const docRes = validateSelect(aptWsForm.assignedDoctor, ['', 'Select Doctor', 'Unassigned'], 'Doctor')
    if (!docRes.valid) {
      showNotice('Select Doctor', docRes.error || 'Please select an assigned doctor.', 'warning')
      return
    }

    const pName = pat.name || pat.full_name || ''
    const pId = pat.patient_id || pat.patientId || String(pat.id)

    // Check if patient is already active in queue or has an active appointment
    const conflict = getPatientAppointmentConflict(pName, pId)
    if (conflict.hasConflict) {
      showNotice(conflict.title, conflict.message, 'warning')
      return
    }

    setSaving(true)
    try {
      const selectedDate = aptWsForm.date || new Date().toISOString().split('T')[0]
      const selectedTime = aptWsForm.time ? aptWsForm.time.trim() : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      const feeVal = Number(aptWsForm.fee || 0)
      const payStatus = feeVal === 0 ? 'Free' : (aptWsForm.payment_status || 'Paid')
      const payMethod = feeVal === 0 ? 'None' : (aptWsForm.payment_method || 'Cash')

      const newApt = await receptionService.createAppointment({
        patientName: pName,
        doctor: aptWsForm.assignedDoctor,
        time: selectedTime,
        date: selectedDate,
        type: aptWsForm.visitType,
        status: 'Waiting',
        fee: feeVal,
        payment_status: payStatus,
        payment_method: payMethod
      })
      setAppointments(prev => [newApt, ...prev])

      if (feeVal > 0) {
        try {
          const freshPays = await receptionService.getPayments()
          if (Array.isArray(freshPays)) setPayments(freshPays)
        } catch (e) { }
      }

      broadcastRealtimeEvent({
        type: HMS_EVENTS.APPOINTMENT_UPDATED,
        sender: userName,
        patientName: pName,
        doctorName: aptWsForm.assignedDoctor,
        message: `Scheduled appointment for ${pName} on ${selectedDate} at ${selectedTime} (${feeVal === 0 ? 'Free' : '$' + feeVal + ' - ' + payStatus})`
      })

      setAppointmentSuccessMessage(`Appointment scheduled for ${pName}! ${feeVal > 0 ? `Fee: $${feeVal} (${payStatus})` : 'Free visit.'}`)
      setTimeout(() => setAppointmentSuccessMessage(''), 4000)
      setAptWsForm({ selectedPatientId: '', assignedDoctor: '', date: '', time: '', visitType: 'General Consultation', status: 'Waiting', fee: 10, payment_status: 'Paid', payment_method: 'Cash' })
      printAppointmentSlip(newApt)
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err.message || 'Failed'
      showNotice('Appointment Booking Notice', msg, 'warning')
    } finally {
      setSaving(false)
    }
  }

  // Handle Quick Fee Collection for Unpaid Appointments
  const handleOpenCollectFeeModal = (apt: any) => {
    setCollectFeeModal({
      isOpen: true,
      apt,
      paymentMethod: 'Cash',
      paidAmount: Number(apt.fee || 10),
      saving: false
    })
  }

  const handleConfirmCollectFee = async () => {
    if (!collectFeeModal.apt) return
    const paidRes = validateAmount(collectFeeModal.paidAmount, 'Collected amount', 0.01)
    if (!paidRes.valid) {
      showNotice('Payment Validation Error', paidRes.error || 'Please enter a valid positive amount.', 'warning')
      return
    }
    setCollectFeeModal(prev => ({ ...prev, saving: true }))
    try {
      const updated = await receptionService.collectAppointmentFee(collectFeeModal.apt.id, {
        payment_method: collectFeeModal.paymentMethod,
        paid_amount: collectFeeModal.paidAmount
      })

      setAppointments(prev => prev.map(a => a.id === collectFeeModal.apt.id ? {
        ...a,
        payment_status: 'Paid',
        payment_method: collectFeeModal.paymentMethod,
        paid_amount: collectFeeModal.paidAmount,
        invoice_no: updated?.invoice_no || a.invoice_no
      } : a))

      try {
        const freshPays = await receptionService.getPayments()
        if (Array.isArray(freshPays)) setPayments(freshPays)
      } catch (e) { }

      showNotice(
        'Payment Collected',
        `Successfully collected $${collectFeeModal.paidAmount.toFixed(2)} consultation fee for ${collectFeeModal.apt.patientName || collectFeeModal.apt.patient_name}. Invoice marked as Paid.`,
        'success'
      )
      setCollectFeeModal({ isOpen: false, apt: null, paymentMethod: 'Cash', paidAmount: 0, saving: false })
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err.message || 'Failed to collect payment'
      showNotice('Payment Collection Notice', msg, 'warning')
      setCollectFeeModal(prev => ({ ...prev, saving: false }))
    }
  }

  // Queue Submissions
  const hospitalDoctorsList = useMemo(() => {
    if (availableDoctors && availableDoctors.length > 0) {
      return availableDoctors.map(d => ({
        name: d.name,
        dept: d.dept || 'General OPD',
        room: d.room || 'Room 101'
      }))
    }
    return []
  }, [availableDoctors])

  // Check if a patient has already completed previous hospital workflow / consultations
  const hasPatientCompletedHospitalWorkflow = (patient: any): boolean => {
    if (!patient) return false

    // 1. Has any completed or signed queue visit from a past consultation
    const hasPastQueueVisit = queueVisits.some(q =>
      isPatientQueueMatch(patient, q) &&
      ['completed', 'signed', 'dispatched', 'done', 'finished', 'served'].includes((q.status || '').toLowerCase())
    )
    if (hasPastQueueVisit) return true

    // 2. Has any doctor prescription on file (prescriptions are only issued through consultation)
    const hasPastRx = prescriptions.some((rx: any) =>
      isPatientQueueMatch(patient, { patient_id: rx.patient_id || rx.patientId, patient_name: rx.patient_name || rx.patientName })
    )
    if (hasPastRx) return true

    // 3. Has any diagnostic orders ordered by a doctor (Lab or Radiology)
    const hasPastLab = labRequests.some((lab: any) =>
      isPatientQueueMatch(patient, { patient_id: lab.patient_id || lab.patientId, patient_name: lab.patient_name || lab.patientName })
    )
    if (hasPastLab) return true

    const hasPastRad = radiologyRequests.some((rad: any) =>
      isPatientQueueMatch(patient, { patient_id: rad.patient_id || rad.patientId, patient_name: rad.patient_name || rad.patientName })
    )
    if (hasPastRad) return true

    // 4. Has any completed appointment
    const hasPastApt = appointments.some((apt: any) =>
      isPatientQueueMatch(patient, { patient_id: apt.patient_id || apt.patientId, patient_name: apt.patientName || apt.patient_name }) &&
      ['completed', 'done', 'attended'].includes((apt.status || '').toLowerCase())
    )
    if (hasPastApt) return true

    // 5. Has any past clinical service or consultation payments (excluding the initial registration card fee)
    const hasPastConsultationPayment = payments.some(p => {
      if (!isPatientQueueMatch(patient, { patient_id: p.patient_id, patient_name: p.patient_name })) return false
      const summary = (p.services_summary || '').toLowerCase()
      const sType = (p.service_type || '').toLowerCase()
      const isRegOnly = (summary.includes('registration') || sType.includes('registration')) &&
        !summary.includes('consultation') && !summary.includes('diagnostic') && !summary.includes('lab')
      return !isRegOnly && (p.status || '').toLowerCase() === 'paid'
    })
    if (hasPastConsultationPayment) return true

    return false
  }

  // Dispatch a new patient directly into the Live Queue without fee/form modal
  const dispatchPatientDirectlyToQueue = async (patient: PatientType) => {
    try {
      const pName = patient.full_name || patient.name || 'Patient'
      const pId = patient.patient_id || (patient as any).patientId || String(patient.id)
      const defaultDoc = patient.assigned_doctor || (patient as any).assignedDoctor || 'Unassigned'
      const matchedDoc = availableDoctors.find(d => d.name === defaultDoc) || hospitalDoctorsList.find(d => d.name === defaultDoc)
      const defaultDept = matchedDoc?.dept || (patient.patient_type === 'INPATIENT' ? 'Inpatient Ward' : 'General OPD')

      const newVisit = await receptionService.createQueueVisit({
        patient_name: pName,
        patient_id: formatShortPatientId(pId, patient.id),
        doctor_name: defaultDoc,
        department: defaultDept,
        status: 'Waiting',
        visit_time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      })

      setQueueVisits(prev => [...prev, newVisit])

      broadcastRealtimeEvent({
        type: HMS_EVENTS.QUEUE_UPDATED,
        sender: userName,
        tokenNo: newVisit.tokenNo || newVisit.token_no,
        patientName: pName,
        patientId: formatShortPatientId(pId, patient.id),
        doctorName: defaultDoc !== 'Unassigned' ? defaultDoc : undefined,
        message: `New Patient ${pName} queued directly for consultation (Token: ${newVisit.tokenNo || newVisit.token_no})`
      })

      playRealtimeSound('ping')
      setPaymentToastMessage(`✓ New patient ${pName} dispatched directly to Queue (Token #${newVisit.tokenNo || newVisit.token_no || 'T-New'})!`)
      setTimeout(() => setPaymentToastMessage(''), 4500)

      // Open Print Queue Card preview for the newly queued patient
      printPatientCard(patient, newVisit)
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err.message || 'Direct queue check-in failed'
      showNotice('Queue Check-In Error', msg, 'error')
    }
  }

  // Initiate Patient Check-In Flow:
  // If patient is new and hasn't had any consultation yet -> directly go to queue!
  // Only if patient has already completed previous hospital workflow -> show consultation check-in fee form!
  const handleInitiatePatientCheckIn = (patient: PatientType) => {
    const wf = getPatientWorkflowState(patient)
    if (wf.inWorkflow) {
      showNotice('Active Workflow Notice', 'Already in consultation or prescription.', 'warning')
      setPaymentToastMessage('⚠️ Already in consultation or prescription.')
      setTimeout(() => setPaymentToastMessage(''), 4000)
      return
    }

    // If new and not went in any consultation -> directly go to queue!
    if (!hasPatientCompletedHospitalWorkflow(patient)) {
      dispatchPatientDirectlyToQueue(patient)
      return
    }

    // Returning patient who already completed hospital workflow in past -> show consultation check-in fee form
    const defaultDoc = patient.assigned_doctor || (patient as any).assignedDoctor || 'Unassigned'
    const matchedDoc = availableDoctors.find(d => d.name === defaultDoc) || hospitalDoctorsList.find(d => d.name === defaultDoc)
    const defaultDept = matchedDoc?.dept || (patient.patient_type === 'INPATIENT' ? 'Inpatient Ward' : 'General OPD')

    setCheckInPaymentModal({
      isOpen: true,
      patient,
      doctor: defaultDoc,
      department: defaultDept,
      feeAmount: 5.00,
      paymentMethod: 'Cash',
      notes: 'Consultation & check-in fee',
      isSubmitting: false
    })
  }

  // Confirm Fee Payment & Dispatch to Live Queue
  const handleConfirmCheckInPayment = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!checkInPaymentModal.patient) return
    const pat = checkInPaymentModal.patient

    const wf = getPatientWorkflowState(pat, checkInPaymentModal.appointment?.id ?? null)
    if (wf.inWorkflow) {
      showNotice('Active Workflow Notice', 'Already in consultation or prescription.', 'warning')
      setPaymentToastMessage('⚠️ Already in consultation or prescription.')
      setCheckInPaymentModal(prev => ({ ...prev, isOpen: false, isSubmitting: false, patient: null, appointment: null }))
      return
    }

    const deptRes = validateNonNumericText(checkInPaymentModal.department, 'Department', 2, 100, true)
    if (!deptRes.valid) {
      showNotice('Check-In Validation Error', deptRes.error || 'Please enter a valid department name.', 'warning')
      return
    }
    const feeRes = validateAmount(checkInPaymentModal.feeAmount ?? 0, 'Check-in fee', 0)
    if (!feeRes.valid) {
      showNotice('Check-In Validation Error', feeRes.error || 'Check-in fee must be a valid non-negative number.', 'warning')
      return
    }

    setCheckInPaymentModal(prev => ({ ...prev, isSubmitting: true }))
    try {
      const pName = pat.full_name || pat.name || 'Patient'
      let pId = pat.patient_id || pat.patientId || String(pat.id)
      const fee = feeRes.value
      const linkedApt = checkInPaymentModal.appointment || null

      // 1. Record fee payment in billing ledger (via Appointment update if linked to an appointment, avoiding duplicates)
      if (linkedApt) {
        const updatedApt = await receptionService.updateAppointment(linkedApt.id, {
          status: 'Arrived',
          doctor_name: checkInPaymentModal.doctor,
          department: checkInPaymentModal.department,
          fee,
          payment_status: fee > 0 ? 'Paid' : 'Free',
          payment_method: fee > 0 ? checkInPaymentModal.paymentMethod : 'Free',
          action: fee > 0 ? 'COLLECT_PAYMENT' : undefined,
        })
        if (updatedApt?.patient_id) {
          pId = String(updatedApt.patient_id)
        }
        setAppointments(prev => prev.map(a => a.id === linkedApt.id ? {
          ...a,
          ...updatedApt,
          patient_id: updatedApt?.patient_id || a.patient_id,
          status: 'Arrived',
          doctor: checkInPaymentModal.doctor,
          doctor_name: checkInPaymentModal.doctor,
          department: checkInPaymentModal.department,
          fee,
          payment_status: fee > 0 ? 'Paid' : 'Free',
          payment_method: fee > 0 ? checkInPaymentModal.paymentMethod : 'Free',
          paid_amount: fee > 0 ? fee : 0,
        } : a))
        // Refresh patients list so auto-registered online patients appear immediately in Reception registry
        try {
          const refreshedPatients = await receptionService.getPatients()
          if (Array.isArray(refreshedPatients)) {
            setPatients(refreshedPatients.map((p: any) => ({
              ...p,
              name: p.full_name || p.name || 'Patient',
              full_name: p.full_name || p.name || 'Patient',
              patientId: p.patient_id || p.patientId || `P-${String(p.id).padStart(4, '0')}`,
              patient_id: p.patient_id || p.patientId || `P-${String(p.id).padStart(4, '0')}`,
              bloodGroup: p.bloodGroup || p.blood_group || 'Unknown',
              blood_group: p.blood_group || p.bloodGroup || 'Unknown'
            })))
          }
        } catch {}
        if (fee > 0) {
          try {
            const refreshedPayments = await receptionService.getPayments()
            if (Array.isArray(refreshedPayments)) setPayments(refreshedPayments)
          } catch {}
          broadcastRealtimeEvent({
            type: HMS_EVENTS.PAYMENT_UPDATED,
            sender: userName,
            patientId: formatShortPatientId(pId, pat.id),
            patientName: pName,
            message: `Appointment #${linkedApt.id} consultation fee of $${fee.toFixed(2)} received for ${pName}`
          })
        }
      } else if (fee > 0) {
        const invNo = `INV-CHK-${Date.now().toString().slice(-6)}`
        const newPayment = await receptionService.createPayment({
          patient_name: pName,
          patient_id: formatShortPatientId(pId, pat.id),
          invoice_no: invNo,
          services_summary: `Consultation Check-In Fee (${checkInPaymentModal.department} - ${checkInPaymentModal.doctor})`,
          amount: fee,
          subtotal: fee,
          discount: 0,
          tax: 0,
          payment_method: checkInPaymentModal.paymentMethod,
          status: 'Paid'
        })
        if (newPayment) {
          setPayments(prev => [newPayment, ...prev])
        }
        broadcastRealtimeEvent({
          type: HMS_EVENTS.PAYMENT_UPDATED,
          sender: userName,
          patientId: formatShortPatientId(pId, pat.id),
          patientName: pName,
          message: `Check-in consultation fee of $${fee.toFixed(2)} received for ${pName}`
        })
      }

      // 2. Add patient to live queue assigned directly to the selected/booked doctor
      const finalQueuePatientId = pId && pId !== '0' ? pId : formatShortPatientId(pId, pat.id)
      const newVisit = await receptionService.createQueueVisit({
        patient_name: pName,
        patient_id: finalQueuePatientId,
        doctor_name: checkInPaymentModal.doctor,
        department: checkInPaymentModal.department,
        status: 'Waiting',
        visit_time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      })
      setQueueVisits(prev => [...prev, newVisit])

      // 3. Realtime notifications & audio
      broadcastRealtimeEvent({
        type: HMS_EVENTS.QUEUE_UPDATED,
        sender: userName,
        tokenNo: newVisit.tokenNo || newVisit.token_no,
        patientName: pName,
        patientId: finalQueuePatientId,
        doctorName: checkInPaymentModal.doctor !== 'Unassigned' ? checkInPaymentModal.doctor : undefined,
        message: linkedApt
          ? `Online/Scheduled Appointment #${linkedApt.id} (${pName}) cleared at Reception and sent to ${checkInPaymentModal.doctor} (Token: ${newVisit.tokenNo || newVisit.token_no})`
          : `Patient ${pName} checked in to Live Queue (Token: ${newVisit.tokenNo || newVisit.token_no})`
      })

      playRealtimeSound('ping')
      setPaymentToastMessage(`✓ ${fee > 0 ? `Paid $${fee.toFixed(2)} & ` : ''}sent ${pName} to ${checkInPaymentModal.doctor} (Token #${newVisit.tokenNo || newVisit.token_no || 'T-New'})!`)
      setTimeout(() => setPaymentToastMessage(''), 4500)
      setCheckInPaymentModal(prev => ({ ...prev, isOpen: false, isSubmitting: false, patient: null, appointment: null }))

      // Open Print Queue Card preview for the newly queued patient
      printPatientCard({ ...pat, patient_id: finalQueuePatientId, patientId: finalQueuePatientId }, newVisit)
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err.message || 'Check-in failed'
      showNotice('Check-In Error', msg, 'error')
      setCheckInPaymentModal(prev => ({ ...prev, isSubmitting: false }))
    }
  }

  const submitQueueCheckIn = async (e: React.FormEvent) => {
    e.preventDefault()
    const pat = patients.find(p => String(p.id) === String(queueForm.selectedPatientId))
    if (!pat) {
      showNotice('Select Patient', 'Please select a patient from the list.', 'info')
      return
    }

    const wf = getPatientWorkflowState(pat)
    if (wf.inWorkflow) {
      showNotice('Active Workflow Notice', 'Already in consultation or prescription.', 'warning')
      setPaymentToastMessage('⚠️ Already in consultation or prescription.')
      return
    }

    closeModal()
    handleInitiatePatientCheckIn(pat)
  }

  const addPatientToQueue = async (patient: PatientType) => {
    handleInitiatePatientCheckIn(patient)
  }

  const handleCheckInAppointment = async (apt: AppointmentType) => {
    try {
      const aptToken = `APT-${String(apt.id).padStart(3, '0')}`
      const alreadyQueued = queueVisits.find(q =>
        (q.token_no && q.token_no === aptToken) ||
        ((q.status === 'Waiting' || q.status === 'Signed') && (
          (apt.patient_id && String(q.patient_id) === String(apt.patient_id)) ||
          (apt.patientName && q.patient_name?.toLowerCase() === apt.patientName.toLowerCase()) ||
          (apt.patient_name && q.patient_name?.toLowerCase() === apt.patient_name.toLowerCase())
        ))
      )
      if (alreadyQueued) {
        showNotice('Duplicate Queue Entry', `Appointment #${apt.id} (${apt.patientName || apt.patient_name}) is already in the queue with Token #${alreadyQueued.token_no || alreadyQueued.tokenNo}! Duplicate check-in is not allowed.`, 'warning')
        return
      }

      const aptPatName = apt.patientName || apt.patient_name || ''
      const aptPatId = apt.patient_id || apt.patientId
      // Match authentic patient record
      const matchedPatient = patients.find(p =>
        (aptPatId && (String(p.id) === String(aptPatId) || String(p.patient_id) === String(aptPatId))) ||
        (aptPatName && (p.name?.toLowerCase() === aptPatName.toLowerCase() || p.full_name?.toLowerCase() === aptPatName.toLowerCase()))
      )

      if (matchedPatient) {
        const wf = getPatientWorkflowState(matchedPatient, apt.id)
        if (wf.inWorkflow) {
          showNotice('Active Workflow Notice', 'Already in consultation or prescription.', 'warning')
          setPaymentToastMessage('⚠️ Already in consultation or prescription.')
          setTimeout(() => setPaymentToastMessage(''), 4000)
          return
        }
      }

      const realId = matchedPatient ? matchedPatient.id : (aptPatId ? Number(aptPatId) || 0 : 0)
      const realPatientId = matchedPatient ? (matchedPatient.patient_id || String(matchedPatient.id)) : (aptPatId ? String(aptPatId) : '')
      const realName = matchedPatient ? (matchedPatient.full_name || matchedPatient.name) : aptPatName
      const assignedDoc = apt.doctor || apt.doctor_name || 'Unassigned'
      const matchedDoc = availableDoctors.find(d => d.name === assignedDoc) || hospitalDoctorsList.find(d => d.name === assignedDoc)
      const assignedDept = apt.department || matchedDoc?.dept || 'General OPD'

      // Online bookings or unpaid appointments MUST go through Reception Check-In & Fee modal first
      const isOnlineBooking =
        (apt.type || apt.appointment_type || '').toLowerCase().includes('online') ||
        (apt.notes || '').includes('[Online Website Booking]')
      const isAlreadyPaid = (apt.payment_status || '').toLowerCase() === 'paid'

      if (!isAlreadyPaid) {
        const modalPatient: PatientType = matchedPatient || ({
          id: realId,
          patient_id: realPatientId,
          patientId: realPatientId,
          full_name: realName,
          name: realName,
          age: 0,
          gender: 'Unknown',
          phone: '',
          __isUnregisteredOnline: !matchedPatient && !aptPatId,
        } as any)

        setCheckInPaymentModal({
          isOpen: true,
          patient: modalPatient,
          appointment: apt,
          doctor: assignedDoc,
          department: assignedDept,
          feeAmount: apt.fee && Number(apt.fee) > 0 ? Number(apt.fee) : 5.00,
          paymentMethod: 'Cash',
          notes: isOnlineBooking ? 'Online booking reception check-in & consultation fee' : 'Appointment check-in fee',
          isSubmitting: false,
        })
        return
      }

      const newVisit = await receptionService.createQueueVisit({
        patient_name: realName,
        patient_id: formatShortPatientId(realPatientId, realId),
        doctor_name: assignedDoc,
        department: assignedDept,
        status: 'Waiting',
        visit_time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      })

      setQueueVisits(prev => [...prev, newVisit])

      // Update appointment status to 'Arrived'
      try {
        await receptionService.updateAppointment(apt.id, { status: 'Arrived' })
      } catch (err) {
        console.error('Error marking appointment as arrived:', err)
      }
      setAppointments(prev => prev.map(a => a.id === apt.id ? { ...a, status: 'Arrived' } : a))

      broadcastRealtimeEvent({
        type: HMS_EVENTS.QUEUE_UPDATED,
        sender: userName,
        tokenNo: newVisit.tokenNo || newVisit.token_no,
        patientName: realName,
        patientId: formatShortPatientId(realPatientId, realId),
        doctorName: assignedDoc !== 'Unassigned' ? assignedDoc : undefined,
        message: `Appointment #${apt.id} (${realName}) checked in to Queue (Token: ${newVisit.tokenNo || newVisit.token_no})`
      })

      playRealtimeSound('ping')
      setPaymentToastMessage(`✓ ${realName} checked into Reception Queue from Appointment #${apt.id}!`)
      setTimeout(() => setPaymentToastMessage(''), 4000)
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err.message || 'Failed'
      showNotice('Queue Check-In Notice', msg, 'warning')
    }
  }

  // Handle Appointment Cancellation (Refund vs No Refund vs Patient Missed Time / No Show)
  const handleConfirmCancelAppointment = async (withRefund: boolean, isNoShow = false) => {
    if (!cancellingAppointment) return
    if (withRefund) {
      const refundRes = validateAmount(cancelRefundAmount, 'Refund amount', 0.01)
      if (!refundRes.valid) {
        showNotice('Refund Validation Error', refundRes.error || 'Refund amount must be a valid positive number.', 'warning')
        return
      }
    }
    setIsCancellingApt(true)
    try {
      const aptId = cancellingAppointment.id
      const patName = cancellingAppointment.patientName || cancellingAppointment.patient_name || 'Patient'
      const patId = String(cancellingAppointment.patient_id || cancellingAppointment.patientId || '')
      const newStatus = isNoShow ? 'No Show' : (withRefund ? 'Cancelled (Refunded)' : 'Cancelled')
      const refundVal = Number(cancelRefundAmount) || 5

      // 1. Update appointment status in database (frees up the time slot immediately for new bookings)
      await receptionService.updateAppointment(aptId, {
        status: newStatus,
        notes: isNoShow
          ? `Cancelled (No Show — Patient missed appointment time) on ${new Date().toLocaleDateString()}`
          : withRefund
            ? `Cancelled with $${refundVal} registration fee refund on ${new Date().toLocaleDateString()}`
            : `Cancelled without refund on ${new Date().toLocaleDateString()}`
      })

      // 2. If withRefund, subtract registration fee from payment balance by recording a refund transaction
      if (withRefund && refundVal > 0) {
        const invNo = `REF-APT-${aptId}-${Date.now().toString().slice(-4)}`
        const refundPayment = await receptionService.createPayment({
          patient_name: patName,
          patient_id: patId || null,
          doctor_name: cancellingAppointment.doctor || cancellingAppointment.doctor_name || null,
          invoice_no: invNo,
          services_summary: `Registration Fee Refund (Appointment #${aptId})`,
          amount: -Math.abs(refundVal),
          subtotal: -Math.abs(refundVal),
          discount: 0,
          tax: 0,
          payment_method: 'Cash',
          status: 'Paid'
        })

        if (refundPayment) {
          setPayments(prev => [refundPayment, ...prev])
        }

        broadcastRealtimeEvent({
          type: HMS_EVENTS.PAYMENT_UPDATED,
          sender: userName,
          patientId: patId,
          patientName: patName,
          message: `Registration fee refund of $${refundVal} recorded for cancelled Appointment #${aptId} (${patName})`
        })
      }

      // 3. Update local appointments state
      setAppointments(prev => prev.map(a => a.id === aptId ? { ...a, status: newStatus } : a))

      // 4. Broadcast appointment updated event
      broadcastRealtimeEvent({
        type: HMS_EVENTS.APPOINTMENT_UPDATED,
        sender: userName,
        patientName: patName,
        doctorName: cancellingAppointment.doctor || cancellingAppointment.doctor_name,
        message: `Appointment #${aptId} for ${patName} was ${newStatus}`
      })

      // 5. User feedback
      playRealtimeSound('ping')
      if (withRefund) {
        setPaymentToastMessage(`✓ Appointment #${aptId} cancelled. $${refundVal.toFixed(2)} refunded and subtracted from balance.`)
      } else {
        setPaymentToastMessage(`✓ Appointment #${aptId} cancelled normally without refund.`)
      }
      setTimeout(() => setPaymentToastMessage(''), 5000)

      setCancellingAppointment(null)
    } catch (err: any) {
      alert(`Error cancelling appointment: ${err?.message || 'Failed'}`)
    } finally {
      setIsCancellingApt(false)
    }
  }

  const handleSignDoctorToQueue = async (visitId: number | string, explicitDoctorName?: string) => {
    const targetVisit = queueVisits.find(q => q.id === visitId)
    if (!targetVisit) return

    const doctorName = explicitDoctorName || (
      pendingDoctorSelections[visitId] !== undefined
        ? pendingDoctorSelections[visitId]
        : (targetVisit.doctor || targetVisit.doctor_name || 'Unassigned')
    )

    if (!doctorName || doctorName === 'Unassigned') {
      alert('Please select a doctor from the dropdown before clicking Sign.')
      return
    }

    setSigningQueueId(visitId)
    try {
      const docObj = hospitalDoctorsList.find(d => d.name === doctorName) || availableDoctors.find(d => d.name === doctorName)
      const dept = docObj ? docObj.dept : (targetVisit.department || 'General OPD')

      await receptionService.updateQueueVisit(visitId, {
        doctor_name: doctorName,
        department: dept,
        status: 'Signed'
      })

      // Update visit with Signed status so it is removed from active reception queue
      setQueueVisits(prev => prev.map(q => q.id === visitId ? {
        ...q,
        doctor: doctorName,
        doctor_name: doctorName,
        department: dept,
        status: 'Signed'
      } : q))

      // Clear pending state for this row
      setPendingDoctorSelections(prev => {
        const next = { ...prev }
        delete next[visitId]
        return next
      })

      const pName = targetVisit?.patient_name || targetVisit?.patientName || 'Patient'

      broadcastRealtimeEvent({
        type: HMS_EVENTS.QUEUE_UPDATED,
        sender: userName,
        patientName: pName,
        doctorName: doctorName !== 'Unassigned' ? doctorName : undefined,
        targetDept: dept,
        message: `Patient ${pName} signed and dispatched to ${doctorName} (${dept})`
      })

      playRealtimeSound('ping')
      setPaymentToastMessage(`✓ Patient ${pName} signed to ${doctorName}! Removed from reception queue.`)
      setTimeout(() => setPaymentToastMessage(''), 4000)
    } catch (err: any) {
      alert(`Error signing doctor to queue: ${err.message}`)
    } finally {
      setSigningQueueId(null)
    }
  }

  const handleAssignDoctorToQueue = (visitId: number | string, doctorName: string) => {
    return handleSignDoctorToQueue(visitId, doctorName)
  }

  const bookAppointmentForPatient = (p: PatientType) => {
    const pName = p.name || p.full_name || ''
    const pId = p.patient_id || p.patientId || String(p.id)
    const conflict = getPatientAppointmentConflict(pName, pId)
    if (conflict.hasConflict) {
      showNotice(conflict.title, conflict.message, 'warning')
      return
    }
    setAppointmentForm(prev => ({ ...prev, patientName: pName, patientId: pId }))
    openModal('appointment')
  }

  // Helper to match an active or existing queue visit for a patient
  const getPatientActiveQueueVisit = useCallback((patient: any) => {
    if (!patient) return null
    const patId = String(patient.patient_id || patient.patientId || patient.id || '').trim()
    const patName = String(patient.full_name || patient.name || '').trim().toLowerCase()

    // 1. Try to find active waiting/signed queue visit first
    const active = queueVisits.find(q => {
      const qId = String(q.patient_id || (q as any).patientId || '').trim()
      const qName = String(q.patient_name || (q as any).patientName || '').trim().toLowerCase()
      const isMatched = (patId && qId && (patId === qId || qId === formatShortPatientId(patId, patient.id))) || (patName && qName && patName === qName)
      return isMatched && q.status !== 'Completed' && q.status !== 'Cancelled'
    })
    if (active) return active

    // 2. Or fallback to any matching queue visit record
    return queueVisits.find(q => {
      const qId = String(q.patient_id || (q as any).patientId || '').trim()
      const qName = String(q.patient_name || (q as any).patientName || '').trim().toLowerCase()
      return (patId && qId && (patId === qId || qId === formatShortPatientId(patId, patient.id))) || (patName && qName && patName === qName)
    }) || null
  }, [queueVisits])

  const printPatientCard = (p: PatientType, specificVisit?: any) => {
    const matchedQ = specificVisit || getPatientActiveQueueVisit(p)
    setSelectedPatientForPrint({
      ...p,
      matchedQueueVisit: matchedQ || null
    })
    openModal('print_card')
  }

  const printAppointmentSlip = (apt: any) => {
    if (!apt) return
    const patId = apt.patient_id || apt.patientId
    const patName = apt.patientName || apt.patient_name || ''

    const matchedPat = patients.find(p =>
      (patId && (String(p.patient_id) === String(patId) || String(p.id) === String(patId))) ||
      (patName && (p.full_name?.toLowerCase() === patName.toLowerCase() || p.name?.toLowerCase() === patName.toLowerCase()))
    )

    const rawPatId = matchedPat
      ? (matchedPat.patient_id || String(matchedPat.id))
      : (patId ? String(patId) : String(apt.id))

    const pName = patName || matchedPat?.full_name || matchedPat?.name || 'Patient'
    const pPhone = apt.phone || apt.patientPhone || matchedPat?.phone || ''
    const docName = (apt.doctor || apt.doctor_name || 'Attending Doctor').replace(/^(👨‍⚕️|👩‍⚕️)\s*/, '')
    const aptTime = apt.time || apt.appointment_time || '10:00 AM'
    const aptDate = apt.date || (apt.created_at ? new Date(apt.created_at).toISOString().split('T')[0] : getTodayLocalDateStr())

    const slipData: AppointmentSlipData = {
      hospitalName: HOSPITAL_INFO.name,
      hospitalLogoUrl: '/hospital-logo-color.png',
      appointmentId: apt.id,
      patientName: pName,
      patientId: formatShortPatientId(rawPatId, apt.patient_id).replace(/^#+/, ''),
      patientPhone: pPhone,
      phone: pPhone,
      doctorName: docName,
      department: apt.department || apt.type || apt.appointment_type || 'General Medicine',
      visitType: apt.type || apt.appointment_type || 'General Consultation',
      appointmentDate: aptDate,
      appointmentTime: aptTime,
      fee: apt.fee,
      paymentStatus: apt.payment_status || (Number(apt.fee) > 0 ? 'Paid' : 'Free'),
      paymentMethod: apt.payment_method || 'Cash'
    }

    setSelectedAppointmentForPrint(slipData)
    openModal('print_appointment_slip')
  }

  const openEditPatientModal = (p: PatientType) => {
    const existingVitals = (p as any).vitals || (p as any).vital_signs || null
    setEditingPatient({
      ...p,
      name: p.name || p.full_name || '',
      bloodGroup: p.bloodGroup || p.blood_group || 'Unknown',
      patientType: p.patientType || p.patient_type || 'OUTPATIENT',
      emergencyContact: (p as any).emergencyContact || (p as any).emergency_contact || '',
      collectRegFee: false,
      regFeeAmount: '5',
      paymentMethod: 'EVC Plus',
      paymentStatus: 'Paid',
      recordVitals: !!existingVitals,
      vitals: existingVitals || { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }
    })
    openModal('edit_patient')
  }

  const handleUpdatePatient = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingPatient) return

    const nameRes = validatePatientName(editingPatient.name)
    if (!nameRes.valid) {
      alert(nameRes.error || 'Patient full name is required.')
      return
    }

    const ageRes = validateAge(editingPatient.age, editingPatient.age_unit || editingPatient.ageUnit || 'Years')
    if (!ageRes.valid) {
      alert(ageRes.error || 'Please enter a valid age.')
      return
    }

    const phoneRes = validatePhone(editingPatient.phone, !!deskSettings.requirePhone || Boolean(editingPatient.phone && String(editingPatient.phone).trim() !== '' && editingPatient.phone !== 'N/A'))
    if (!phoneRes.valid) {
      alert(phoneRes.error || 'Please enter a valid phone number.')
      return
    }

    if (editingPatient.address && String(editingPatient.address).trim() !== '') {
      const addrRes = validateNonNumericText(editingPatient.address, 'Address', 2, 180, false)
      if (!addrRes.valid) {
        alert(addrRes.error || 'Please enter a valid address.')
        return
      }
    }

    if (editingPatient.collectRegFee) {
      const feeRes = validateAmount(editingPatient.regFeeAmount, 'Registration fee', 0)
      if (!feeRes.valid) {
        alert(feeRes.error || 'Registration fee cannot be negative.')
        return
      }
    }

    if (editingPatient.recordVitals && editingPatient.vitals) {
      if (editingPatient.vitals.bp) {
        const bpRes = validateBloodPressure(editingPatient.vitals.bp, false)
        if (!bpRes.valid) {
          alert(bpRes.error || 'Invalid Blood Pressure format.')
          return
        }
      }
      if (editingPatient.vitals.temperature) {
        const tempRes = validateVitalSign('temp', editingPatient.vitals.temperature, false)
        if (!tempRes.valid) {
          alert(tempRes.error || 'Invalid temperature reading.')
          return
        }
      }
      if (editingPatient.vitals.pulse) {
        const pulseRes = validateVitalSign('pulse', editingPatient.vitals.pulse, false)
        if (!pulseRes.valid) {
          alert(pulseRes.error || 'Invalid pulse rate reading.')
          return
        }
      }
      if (editingPatient.vitals.spo2) {
        const spo2Res = validateVitalSign('spo2', editingPatient.vitals.spo2, false)
        if (!spo2Res.valid) {
          alert(spo2Res.error || 'Invalid SpO2 reading.')
          return
        }
      }
      if (editingPatient.vitals.respRate) {
        const rrRes = validateVitalSign('resp', editingPatient.vitals.respRate, false)
        if (!rrRes.valid) {
          alert(rrRes.error || 'Invalid respiratory rate reading.')
          return
        }
      }
      if (editingPatient.vitals.weight) {
        const wtRes = validateBodyMetric('weight', editingPatient.vitals.weight, false)
        if (!wtRes.valid) {
          alert(wtRes.error || 'Invalid weight reading.')
          return
        }
      }
      if (editingPatient.vitals.height) {
        const htRes = validateBodyMetric('height', editingPatient.vitals.height, false)
        if (!htRes.valid) {
          alert(htRes.error || 'Invalid height reading.')
          return
        }
      }
    }

    setSaving(true)
    try {
      const updated = await receptionService.updatePatient(editingPatient.id, {
        name: nameRes.value,
        full_name: nameRes.value,
        age: ageRes.value,
        age_unit: editingPatient.age_unit || editingPatient.ageUnit || 'Years',
        gender: editingPatient.gender,
        phone: phoneRes.value,
        blood_group: editingPatient.bloodGroup,
        address: editingPatient.address,
        emergency_contact: editingPatient.emergencyContact,
        patient_type: editingPatient.patientType,
        recordVitals: editingPatient.recordVitals,
        vitals: editingPatient.recordVitals ? editingPatient.vitals : null
      })

      // If user enabled collectRegFee in edit modal, auto-record payment
      if (editingPatient.collectRegFee && Number(editingPatient.regFeeAmount) > 0) {
        try {
          const invNo = `INV-REG-${Date.now().toString().slice(-6)}`
          const newPayment = await receptionService.createPayment({
            patient_name: editingPatient.name,
            patient_id: String(editingPatient.patientId || editingPatient.patient_id || editingPatient.id),
            department: 'Registration',
            service_type: 'Registration',
            related_id: `REG-EDIT-${String(editingPatient.patientId || editingPatient.patient_id || editingPatient.id)}-${Date.now().toString().slice(-4)}`,
            invoice_no: invNo,
            services_summary: `Patient File Registration / Card Update (${editingPatient.patientType || 'OPD'})`,
            amount: Number(editingPatient.regFeeAmount),
            subtotal: Number(editingPatient.regFeeAmount),
            discount: 0,
            tax: 0,
            payment_method: editingPatient.paymentMethod || 'EVC Plus',
            status: editingPatient.paymentStatus || 'Paid'
          })
          if (newPayment) {
            setPayments(prev => [newPayment, ...prev])
          }
          broadcastRealtimeEvent({
            type: HMS_EVENTS.PAYMENT_UPDATED,
            sender: userName,
            patientId: String(editingPatient.patientId || editingPatient.patient_id || editingPatient.id),
            patientName: editingPatient.name,
            message: `Registration Fee of $${editingPatient.regFeeAmount} recorded for ${editingPatient.name}`
          })
        } catch (payErr) {
          console.error('Failed to record payment in edit modal:', payErr)
        }
      }

      setPatients(prev => prev.map(pt => pt.id === editingPatient.id ? {
        ...pt,
        ...editingPatient,
        ...updated,
        name: editingPatient.name,
        full_name: editingPatient.name,
        patient_type: editingPatient.patientType,
        blood_group: editingPatient.bloodGroup,
        vitals: editingPatient.recordVitals ? editingPatient.vitals : pt.vitals
      } : pt))

      broadcastRealtimeEvent({
        type: HMS_EVENTS.PATIENT_REGISTERED,
        sender: userName,
        patientId: String(editingPatient.patient_id || editingPatient.patientId || editingPatient.id),
        patientName: editingPatient.name,
        message: `Updated patient details & clinical records for ${editingPatient.name}`
      })

      playRealtimeSound('success')
      setPaymentToastMessage(`✓ Patient ${editingPatient.name} updated successfully!`)
      setTimeout(() => setPaymentToastMessage(''), 4000)
      closeModal()
      setEditingPatient(null)
    } catch (err: any) {
      alert(`Error updating patient: ${err.message || 'Failed'}`)
    } finally {
      setSaving(false)
    }
  }

  // Calling queue token
  const callPatient = async (patient: QueueVisitType) => {
    if (patient.status === 'In Progress') {
      alert(`Patient ${patient.patientName || patient.patient_name} is currently in consultation with the doctor. Cannot recall token.`)
      return
    }
    try {
      await receptionService.callQueueToken(patient.id)
      setQueueVisits(prev => prev.map(q => q.id === patient.id ? { ...q, status: 'Called' } : q))
      playRealtimeSound('call')
      const docName = patient.doctor || patient.doctor_name || 'Attending Doctor'
      const tok = patient.tokenNo || patient.token_no || `T-${patient.id}`
      const patName = patient.patientName || patient.patient_name || 'Patient'
      const patId = patient.patientId || patient.patient_id || `P-${patient.id}`

      broadcastRealtimeEvent({
        type: HMS_EVENTS.PATIENT_CALLED,
        tokenNo: tok,
        token: tok,
        patientName: patName,
        patientId: patId,
        doctorId: (patient as any).doctorId || (patient as any).doctor_id,
        doctorName: docName,
        doctor: docName,
        room: (patient as any).room || 'Consultation Room 101',
        queueId: patient.id,
        sender: userName || 'Reception Desk',
        message: `Token #${tok} (${patName}) called to ${docName}`
      })
      setCallNotification({
        token: tok,
        name: patName,
        doctor: docName
      })
    } catch (err) {
      console.error(err)
    }
  }

  // Intercom Message Dispatching to Doctor
  const handleSendReceptionMessage = async (e?: React.FormEvent, customMsg?: string, isUrgentAlert?: boolean) => {
    if (e) e.preventDefault()
    const msgText = (customMsg || receptionChatInput).trim()
    if (!msgText) return
    try {
      setReceptionChatLoading(true)
      const newMsg = await chatService.sendMessage({
        sender_name: userName || 'Sarah Johnson',
        sender_role: 'RECEPTIONIST',
        sender_dept: 'Reception',
        target_dept: receptionChatDept,
        patient_name: receptionChatPatient || undefined,
        message: msgText,
        is_urgent: isUrgentAlert !== undefined ? isUrgentAlert : receptionChatUrgent
      })
      setReceptionChatList(prev => [...prev, newMsg])
      broadcastRealtimeEvent({
        type: (isUrgentAlert || receptionChatUrgent) ? HMS_EVENTS.DIRECT_ALERT : HMS_EVENTS.MESSAGE_SENT,
        sender: `${userName} (Reception)`,
        senderRole: 'RECEPTIONIST',
        senderDept: 'Reception',
        targetDept: receptionChatDept,
        patientName: receptionChatPatient || undefined,
        message: msgText
      })
      if (!customMsg) {
        setReceptionChatInput('')
        setReceptionChatUrgent(false)
        setReceptionChatPatient('')
      }
      playRealtimeSound('ping')
      setAppointmentSuccessMessage('Message dispatched directly to Doctor & Staff!')
      setTimeout(() => setAppointmentSuccessMessage(''), 4000)
    } catch (err: any) {
      alert(`Error sending message: ${err.message}`)
    } finally {
      setReceptionChatLoading(false)
    }
  }

  // Payment Submissions
  const calculatedTotalMoney = Number(paymentForm.consultationFee || 0) + Number(paymentForm.rxFee || 0) + Number(paymentForm.labFee || 0)

  // Itemized breakdown memo for the currently selected patient in Payment Modal
  const paymentPatientItemizedDetails = useMemo(() => {
    const selPatId = String(paymentForm.selectedPatientId || '').trim()
    const formPatId = String(paymentForm.patientId || '').trim().toLowerCase()
    const formPatName = String(paymentForm.patientName || '').trim().toLowerCase()

    const emptyDetails = {
      consultation: {
        doctor: paymentForm.doctorName || 'Attending Doctor',
        department: paymentForm.department || 'Cardiology',
        reason: paymentForm.servicesSummary || 'Completed Consultation & Clinical Visit',
        date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        time: '10:00 AM',
        fee: paymentForm.consultationFee || 25,
        status: 'Active'
      },
      prescriptions: {
        items: [] as Array<{
          id: string | number
          rxId: string
          name: string
          strength: string
          dosageForm: string
          dosage: string
          route: string
          frequency: string
          duration: string
          quantity: number
          dispensedQuantity: number
          unitPrice: number
          totalPrice: number
          doctor: string
          date: string
          status: string
          paymentStatus: string
          instructions: string
          rawRx: any
        }>,
        totalCost: 0,
        rawList: [] as any[]
      },
      labTests: {
        items: [] as Array<{
          id: string | number
          testName: string
          urgency: string
          status: string
          price: number
          doctor: string
          date: string
        }>,
        totalCost: 0
      }
    }

    if (!selPatId && !formPatId && !formPatName) {
      return emptyDetails
    }

    const matchesPatient = (record: any) => {
      if (!record) return false
      const rPatId = String(record.patient_id || record.patientId || '').trim().toLowerCase()
      const rPatName = String(record.patient_name || record.patientName || record.name || '').trim().toLowerCase()
      const rId = String(record.id || '').trim()

      if (selPatId && (rId === selPatId || rPatId === selPatId.toLowerCase())) return true
      if (formPatId) {
        if (rPatId === formPatId) return true
        const normForm = formPatId.replace(/^p-0*/i, '')
        const normRPat = rPatId.replace(/^p-0*/i, '')
        if (normForm && normRPat && normForm === normRPat) return true
        if (rPatId.includes(formPatId) || formPatId.includes(rPatId)) return true
      }
      if (formPatName && rPatName) {
        if (rPatName === formPatName) return true
        if (rPatName.includes(formPatName) || formPatName.includes(rPatName)) return true
      }
      return false
    }

    // 1. Consultation Details
    const matchedApt = appointments.find(matchesPatient)
    const matchedQueue = queueVisits.find(matchesPatient)
    const consultation = {
      doctor: matchedApt?.doctor || matchedQueue?.doctor || paymentForm.doctorName || 'Attending Doctor',
      department: matchedQueue?.department || paymentForm.department || 'General Medicine',
      reason: matchedApt?.type || matchedQueue?.reason || paymentForm.servicesSummary || 'Clinical Consultation',
      date: matchedApt?.date || (matchedQueue ? 'Today' : new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })),
      time: matchedApt?.time || matchedQueue?.time || '10:00 AM',
      fee: matchedApt?.fee ? Number(matchedApt.fee) : (paymentForm.consultationFee || 25),
      status: matchedApt?.status || matchedQueue?.status || 'Completed'
    }

    // 2. Prescriptions Breakdown
    const patientRxs = prescriptions.filter(matchesPatient)
    const rxItems: Array<{
      id: string | number
      rxId: string
      name: string
      strength: string
      dosageForm: string
      dosage: string
      route: string
      frequency: string
      duration: string
      quantity: number
      dispensedQuantity: number
      unitPrice: number
      totalPrice: number
      doctor: string
      date: string
      status: string
      paymentStatus: string
      instructions: string
      rawRx: any
    }> = []

    patientRxs.forEach((rx: any) => {
      const rxCode = rx.prescription_id || `RX-${String(rx.id).padStart(4, '0')}`
      const rxDoc = rx.doctor_name || rx.doctor || 'Attending Doctor'
      const rxDate = rx.created_at ? new Date(rx.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Today'
      const rxPayStatus = rx.payment_status || rx.status || 'Pending Payment'
      const rxDispStatus = rx.dispense_status || 'PENDING'

      if (Array.isArray(rx.items) && rx.items.length > 0) {
        rx.items.forEach((item: any, idx: number) => {
          const qty = Number(item.quantity) || 1
          const uPrice = Number(item.unit_price) || 5.0
          const tPrice = Number(item.total_price) > 0 ? Number(item.total_price) : (qty * uPrice)
          rxItems.push({
            id: item.id || `${rx.id}-${idx}`,
            rxId: rxCode,
            name: item.medicine_name || rx.medication || 'Medication',
            strength: item.strength || rx.strength || '',
            dosageForm: item.dosage_form || 'Tablet',
            dosage: item.dose || rx.dosage || '',
            route: item.route || rx.route || 'Oral',
            frequency: item.frequency || rx.frequency || 'Daily',
            duration: item.duration || rx.duration || '7 Days',
            quantity: qty,
            dispensedQuantity: Number(item.dispensed_quantity) || 0,
            unitPrice: uPrice,
            totalPrice: tPrice,
            doctor: rxDoc,
            date: rxDate,
            status: item.dispense_status || rxDispStatus,
            paymentStatus: rxPayStatus,
            instructions: item.instructions || rx.instructions || rx.notes || '',
            rawRx: rx
          })
        })
      } else if (rx.medication) {
        const qty = Number(rx.quantity) || 1
        const uPrice = 5.0
        const tPrice = Number(rx.total_amount) > 0 ? Number(rx.total_amount) : (qty * uPrice)
        rxItems.push({
          id: rx.id,
          rxId: rxCode,
          name: rx.medication,
          strength: rx.strength || '',
          dosageForm: 'Tablet',
          dosage: rx.dosage || '',
          route: rx.route || 'Oral',
          frequency: rx.frequency || 'Daily',
          duration: rx.duration || '7 Days',
          quantity: qty,
          dispensedQuantity: Number(rx.dispensed_quantity) || 0,
          unitPrice: uPrice,
          totalPrice: tPrice,
          doctor: rxDoc,
          date: rxDate,
          status: rxDispStatus,
          paymentStatus: rxPayStatus,
          instructions: rx.instructions || rx.notes || '',
          rawRx: rx
        })
      }
    })

    const rxTotalCost = rxItems.reduce((acc, item) => acc + item.totalPrice, 0)

    // 3. Lab Tests Breakdown
    const patientLabs = labRequests.filter(matchesPatient)
    const labItems: Array<{
      id: string | number
      testName: string
      urgency: string
      status: string
      price: number
      doctor: string
      date: string
    }> = []

    patientLabs.forEach((lab: any) => {
      const rawNames = lab.test_names || ''
      const names = rawNames.split(/[,+&]/).map((s: string) => s.trim()).filter(Boolean)

      let parsedPrices: Record<string, number> = {}
      if (lab.test_prices_json) {
        try {
          parsedPrices = typeof lab.test_prices_json === 'string' ? JSON.parse(lab.test_prices_json) : lab.test_prices_json
        } catch (e) { }
      }

      names.forEach((tName: string, idx: number) => {
        let price = parsedPrices[tName]
        if (typeof price !== 'number') {
          price = labTestService.resolveTestPrice(tName, masterLabTests)
        }
        labItems.push({
          id: `${lab.id}-${idx}`,
          testName: tName,
          urgency: lab.urgency || 'Normal',
          status: lab.status || 'Pending',
          price: Number(price) || 15.0,
          doctor: lab.doctor_name || 'Attending Doctor',
          date: lab.requested_date || 'Today'
        })
      })
    })

    const labTotalCost = labItems.reduce((acc, item) => acc + item.price, 0)

    return {
      consultation,
      prescriptions: {
        items: rxItems,
        totalCost: rxTotalCost,
        rawList: patientRxs
      },
      labTests: {
        items: labItems,
        totalCost: labTotalCost
      }
    }
  }, [paymentForm.selectedPatientId, paymentForm.patientId, paymentForm.patientName, paymentForm.doctorName, paymentForm.department, paymentForm.servicesSummary, paymentForm.consultationFee, appointments, queueVisits, prescriptions, labRequests, masterLabTests])

  const onPaymentPatientChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const pId = e.target.value
    const pat = patients.find(p => String(p.id) === String(pId))
    if (pat) {
      const shortId = formatShortPatientId(pat.patientId, pat.id)

      const matchedApt = appointments.find(a =>
        (a.patientId && String(a.patientId) === String(pat.id)) ||
        (a.patient_id && String(a.patient_id) === String(pat.patientId || pat.id)) ||
        ((a.patientName || a.patient_name) && (a.patientName || a.patient_name)?.toLowerCase() === pat.name.toLowerCase())
      )
      const matchedQueue = queueVisits.find(q =>
        (q.patient_id && String(q.patient_id) === String(pat.patientId || pat.id)) ||
        ((q.patient_name || q.patientName) && (q.patient_name || q.patientName)?.toLowerCase() === pat.name.toLowerCase())
      )

      // Calculate prescriptions total for this patient
      const patRxs = prescriptions.filter(rx => {
        const rxId = String(rx.patient_id || rx.patientId || '').toLowerCase()
        const rxName = String(rx.patient_name || rx.patientName || '').toLowerCase()
        const pIdStr = String(pat.id).toLowerCase()
        const patIdStr = String(pat.patientId || '').toLowerCase()
        const shortIdLower = shortId.toLowerCase()
        const nameLower = pat.name.toLowerCase()

        const matchesId = rxId && (
          rxId === shortIdLower ||
          rxId === pIdStr ||
          rxId === patIdStr ||
          rxId.includes(shortIdLower) ||
          (patIdStr && rxId.includes(patIdStr))
        )
        const matchesName = rxName && (
          rxName === nameLower ||
          rxName.includes(nameLower) ||
          nameLower.includes(rxName)
        )
        return matchesId || matchesName
      })
      let totalRx = 0
      patRxs.forEach(rx => {
        if (Array.isArray(rx.items) && rx.items.length > 0) {
          rx.items.forEach((item: any) => {
            const qty = Number(item.quantity) || 1
            const uPrice = Number(item.unit_price) || 5.0
            totalRx += Number(item.total_price) > 0 ? Number(item.total_price) : (qty * uPrice)
          })
        } else if (rx.medication) {
          const qty = Number(rx.quantity) || 1
          const amt = Number(rx.total_amount)
          totalRx += amt > 0 ? amt : (qty * 5.0)
        } else if (Number(rx.total_amount) > 0) {
          totalRx += Number(rx.total_amount)
        }
      })

      // Calculate lab total for this patient
      const patLabs = labRequests.filter(l => {
        const lId = String(l.patient_id || l.patientId || '').toLowerCase()
        const lName = String(l.patient_name || l.patientName || '').toLowerCase()
        return (lId && (lId === shortId.toLowerCase() || lId === String(pat.id))) ||
          (lName && lName === pat.name.toLowerCase())
      })
      let totalLab = 0
      patLabs.forEach(l => {
        if (l.total_fee && Number(l.total_fee) > 0) {
          totalLab += Number(l.total_fee)
        } else if (l.test_names) {
          const names = String(l.test_names).split(/[,+&]/).map((s: string) => s.trim()).filter(Boolean)
          names.forEach((tName: string) => {
            totalLab += labTestService.resolveTestPrice(tName, masterLabTests)
          })
        }
      })

      setPaymentForm(prev => ({
        ...prev,
        selectedPatientId: pId,
        patientName: pat.name,
        patientId: shortId,
        doctorName: matchedApt?.doctor || matchedQueue?.doctor || prev.doctorName,
        department: matchedQueue?.department || prev.department,
        consultationFee: matchedApt?.fee ? Number(matchedApt.fee) : (prev.consultationFee || 25),
        rxFee: totalRx > 0 ? totalRx : prev.rxFee,
        labFee: totalLab > 0 ? totalLab : prev.labFee
      }))
    }
  }

  const submitPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    setPaymentModalError('')
    const nameRes = validatePatientName(paymentForm.patientName)
    if (!nameRes.valid) {
      setPaymentModalError(nameRes.error || 'Please specify valid patient name')
      return
    }

    if (paymentForm.department && paymentForm.department.trim() !== '') {
      const deptRes = validateNonNumericText(paymentForm.department, 'Department', 2, 100, false)
      if (!deptRes.valid) {
        setPaymentModalError(deptRes.error || 'Department must contain valid text.')
        return
      }
    }

    if (paymentForm.servicesSummary && paymentForm.servicesSummary.trim() !== '') {
      const sumRes = validateNonNumericText(paymentForm.servicesSummary, 'Services summary', 2, 250, false)
      if (!sumRes.valid) {
        setPaymentModalError(sumRes.error || 'Services summary must contain valid text.')
        return
      }
    }

    for (const [val, label] of [
      [paymentForm.consultationFee, 'Consultation fee'],
      [paymentForm.rxFee, 'Pharmacy fee'],
      [paymentForm.labFee, 'Laboratory fee']
    ] as const) {
      const fRes = validateAmount(val ?? 0, label, 0)
      if (!fRes.valid) {
        setPaymentModalError(fRes.error || `${label} cannot be negative.`)
        return
      }
    }

    const amountRes = validateAmount(calculatedTotalMoney, 'Payment amount', 0)
    if (!amountRes.valid) {
      setPaymentModalError(amountRes.error || 'Payment amount must be a valid number.')
      return
    }

    setSaving(true)
    try {
      const newPay = await receptionService.createPayment({
        patientName: nameRes.value,
        patientId: paymentForm.patientId || 'NH-0001',
        doctorName: paymentForm.doctorName,
        department: paymentForm.department,
        servicesSummary: paymentForm.servicesSummary || 'Completed Consultation & Clinical Visit',
        amount: amountRes.value,
        method: paymentForm.method,
        status: paymentForm.status,
        date: new Date().toISOString().split('T')[0]
      })
      setPayments(prev => [newPay, ...prev])

      broadcastRealtimeEvent({
        type: HMS_EVENTS.PAYMENT_UPDATED,
        sender: userName,
        patientName: nameRes.value,
        doctorName: paymentForm.doctorName,
        message: `Payment of $${amountRes.value} recorded for ${nameRes.value}`
      })

      closeModal()
      setPaymentToastMessage(`✓ Payment of $${Number(amountRes.value).toFixed(2)} recorded successfully!`)
      setTimeout(() => setPaymentToastMessage(''), 5000)
    } catch (err: any) {
      setPaymentModalError(err.message || 'Payment processing failed')
    } finally {
      setSaving(false)
    }
  }

  const openViewInvoiceModal = (p: PaymentType) => {
    setSelectedInvoice(p)
    openModal('print_invoice')
  }

  const openEditPaymentModal = (p: PaymentType) => {
    setEditingPayment(p)
    openModal('edit_payment')
  }

  const saveEditedPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingPayment) return

    const nameRes = validatePatientName(editingPayment.patient_name || editingPayment.patientName)
    if (!nameRes.valid) {
      alert(nameRes.error || 'Please enter a valid patient name (letters only).')
      return
    }

    const amountRes = validateAmount(editingPayment.amount, 'Payment amount', 0)
    if (!amountRes.valid) {
      alert(amountRes.error || 'Please enter a valid positive numeric payment amount.')
      return
    }

    const rawSummary = editingPayment.services_summary || editingPayment.servicesSummary || ''
    if (String(rawSummary).trim() !== '') {
      const sumRes = validateNonNumericText(rawSummary, 'Services summary', 2, 250, false)
      if (!sumRes.valid) {
        alert(sumRes.error || 'Services summary must contain descriptive text.')
        return
      }
    }

    setSaving(true)
    try {
      const updated = await receptionService.updatePayment(editingPayment.id, {
        ...editingPayment,
        patient_name: nameRes.value,
        patientName: nameRes.value,
        amount: amountRes.value
      })
      setPayments(prev => prev.map(p => p.id === editingPayment.id ? updated : p))
      setPaymentToastMessage(`Payment record #${editingPayment.invoice_no || editingPayment.invoiceNo || editingPayment.id} updated!`)
      setTimeout(() => setPaymentToastMessage(''), 4000)
      closeModal()
    } catch (err: any) {
      alert(`Error updating payment: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  const deletePaymentRecord = async (p: PaymentType) => {
    const confirmed = await dialog.delete(
      'Confirm Deletion',
      `Are you sure you want to delete payment record for ${p.patient_name || p.patientName || 'this patient'}?`
    )
    if (!confirmed) return
    try {
      await receptionService.deletePayment(p.id)
      setPayments(prev => prev.filter(item => item.id !== p.id))
      setPaymentToastMessage('Payment record deleted successfully.')
      setTimeout(() => setPaymentToastMessage(''), 4000)
    } catch (err: any) {
      dialog.error('Error Deleting Payment', err.response?.data?.detail || err.message || 'Failed to delete payment record')
    }
  }

  // Notice Submission
  const submitNotice = async (e: React.FormEvent) => {
    e.preventDefault()
    const titleRes = validateNonNumericText(noticeForm.title, 'Notice title', 3, 150, true)
    if (!titleRes.valid) {
      showNotice('Notice Validation Error', titleRes.error || 'Please enter a valid notice title.', 'warning')
      return
    }
    const contentRes = validateNonNumericText(noticeForm.content, 'Notice message', 3, 1000, true)
    if (!contentRes.valid) {
      showNotice('Notice Validation Error', contentRes.error || 'Please enter valid notice content.', 'warning')
      return
    }
    setSaving(true)
    try {
      const created = await receptionService.createNotice({
        ...noticeForm,
        title: titleRes.value,
        content: contentRes.value
      })
      setNotices(prev => [created, ...prev])
      closeModal()
      setNoticeForm({ title: '', content: '', type: 'General', targetRole: 'ALL' })
    } catch (err: any) {
      alert(`Error creating notice: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId)
    if (el) el.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <PortalPrivacyGuard allowedRoles={['RECEPTIONIST']} portalName="Reception & Front Desk Portal">
      <div className="h-screen w-screen overflow-hidden bg-[#F5F7FC] text-[#061B3A] flex font-sans relative antialiased">
        {/* Call Patient Announcement Banner / Toast */}
        {callNotification && (
          <div className="fixed top-16 right-3 left-3 sm:right-6 sm:left-auto z-50 bg-white border-l-4 border-[#F50078] p-4 rounded-2xl shadow-2xl flex items-center gap-4 max-w-md ring-1 ring-[#061B3A]/15 text-[#061B3A] transition-all duration-300">
            <div className="w-12 h-12 rounded-full bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/25 flex items-center justify-center shrink-0 animate-pulse">
              <Bell className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#F50078]">Queue Alert • Token {callNotification.token}</span>
                <button onClick={() => setCallNotification(null)} className="text-[#061B3A]/50 hover:text-[#F50078] text-xs cursor-pointer">✕</button>
              </div>
              <p className="text-sm font-extrabold text-[#061B3A] truncate mt-0.5">Calling {callNotification.name}</p>
              <p className="text-xs text-[#061B3A]/70">Doctor: <span className="text-[#F50078] font-bold">{callNotification.doctor}</span></p>
            </div>
          </div>
        )}

        {/* Payment Toast Notification Banner */}
        {paymentToastMessage && (
          <div className="fixed top-16 right-3 left-3 sm:right-6 sm:left-auto z-50 bg-[#061B3A] text-white border border-[#F50078]/40 p-4 rounded-2xl shadow-2xl flex items-center gap-3 max-w-md font-bold text-xs transition-all duration-300">
            <span className="w-6 h-6 rounded-full bg-[#F50078] text-white flex items-center justify-center font-extrabold text-sm shrink-0">✓</span>
            <span className="flex-1">{paymentToastMessage}</span>
            <button onClick={() => setPaymentToastMessage('')} className="text-white/75 hover:text-[#F50078] font-bold cursor-pointer">✕</button>
          </div>
        )}

        {/* Mobile Sidebar Backdrop Overlay */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-[#041229]/70 backdrop-blur-sm z-40 lg:hidden transition-opacity duration-200 cursor-pointer"
            aria-hidden="true"
          />
        )}

        {/* PREMIUM DARK NAVY COLLAPSIBLE STICKY SIDEBAR */}
        <aside
          aria-label="Reception Navigation"
          style={{
            background: 'linear-gradient(180deg, #061B3A 0%, #09234B 52%, #041229 100%)'
          }}
          className={`fixed lg:sticky top-0 left-0 z-50 h-screen ${
            sidebarCollapsed ? 'w-72 lg:w-[86px]' : 'w-72 lg:w-[278px] xl:w-[288px]'
          } max-w-[85vw] text-white border-r border-white/10 flex flex-col transition-all duration-300 ease-in-out shrink-0 shadow-[12px_0_40px_rgba(4,18,41,0.28)] overflow-hidden ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          } ${activeModal === 'print_card' || activeModal === 'print_invoice' ? 'print:hidden' : ''}`}
        >
          {/* Subtle Top Hot-Pink Ambient Glow inside Navy Sidebar */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full blur-3xl opacity-25"
            style={{ background: 'radial-gradient(circle, #F50078 0%, transparent 70%)' }}
          />

          {/* Sidebar Brand Logo Header + Desktop Collapse Button */}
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
                    setActiveTab('dashboard')
                    setSidebarOpen(false)
                  }}
                  title="NAAFIC Hospital — Reception Dashboard"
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

              {/* Desktop Collapse Toggle */}
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
                aria-label={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
                className="hidden lg:flex items-center justify-center w-8 h-8 rounded-xl bg-white/10 hover:bg-[#F50078] text-white/80 hover:text-white border border-white/10 transition-all duration-200 shrink-0 cursor-pointer active:scale-95"
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>

              {/* Mobile Close Button */}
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

          {/* Navigation Scroll */}
          <nav className="relative z-10 p-3 space-y-4 overflow-y-auto reception-navy-scroll" style={{ flex: '1 1 0', minHeight: 0 }}>
            {/* Main Desk */}
            <div>
              <h3 className={`px-3 text-[10.5px] font-extrabold text-white/50 uppercase tracking-[0.14em] mb-2 flex items-center gap-2 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
                <span>Main Desk</span>
              </h3>
              <div className="space-y-1.5">
                {[
                  { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
                  { id: 'queue', label: 'Visit / Queue', badge: filteredQueueVisits.length > 0 ? String(filteredQueueVisits.length) : undefined, Icon: Layers },
                  { id: 'appointment', label: 'Appointment', Icon: Calendar }
                ].map(item => {
                  const isSelected = activeTab === item.id
                  const NavIcon = item.Icon
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      onClick={() => {
                        setActiveTab(item.id)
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
                      <div className={`flex items-center gap-1.5 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                        {item.badge && (
                          <span className={`px-2 py-0.5 text-[10.5px] font-black rounded-full shrink-0 ${
                            isSelected
                              ? 'bg-white text-[#F50078]'
                              : 'bg-[#F50078] text-white shadow-xs ring-2 ring-white/20'
                          }`}>
                            {item.badge}
                          </span>
                        )}
                        <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${
                          isSelected ? 'text-white' : 'text-white/40 group-hover:text-[#F50078] group-hover:translate-x-0.5'
                        }`} />
                      </div>
                      {sidebarCollapsed && item.badge && (
                        <span className="hidden lg:block absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[#F50078] ring-2 ring-[#061B3A]" />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Patient Care & Admissions */}
            <div>
              <h3 className={`px-3 text-[10.5px] font-extrabold text-white/50 uppercase tracking-[0.14em] mb-2 flex items-center gap-2 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
                <span>Patient Care &amp; Admissions</span>
              </h3>
              <div className="space-y-1.5">
                {[
                  { id: 'patient_reg', label: 'Register Workspaces', Icon: UserPlus },
                  { id: 'inpatients', label: 'Ward & Bed Management', Icon: BedDouble },
                  { id: 'doctors', label: 'Doctors On Duty', Icon: Stethoscope }
                ].map(item => {
                  const isSelected = activeTab === item.id
                  const NavIcon = item.Icon
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      onClick={() => {
                        setActiveTab(item.id)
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
                      <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${sidebarCollapsed ? 'lg:hidden' : ''} ${
                        isSelected ? 'text-white' : 'text-white/40 group-hover:text-[#F50078] group-hover:translate-x-0.5'
                      }`} />
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Financial & General */}
            <div>
              <h3 className={`px-3 text-[10.5px] font-extrabold text-white/50 uppercase tracking-[0.14em] mb-2 flex items-center gap-2 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
                <span>Financial &amp; General</span>
              </h3>
              <div className="space-y-1.5">
                {[
                  { id: 'payments', label: 'Payments', badge: totalPendingCount > 0 ? String(totalPendingCount) : undefined, Icon: CreditCard },
                  { id: 'reports', label: 'Reports', Icon: FileText },
                  { id: 'notices', label: 'Notice Board', Icon: Bell },
                  { id: 'settings', label: 'Settings', Icon: Settings }
                ].map(item => {
                  const isSelected = activeTab === item.id
                  const NavIcon = item.Icon
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      onClick={() => {
                        setActiveTab(item.id)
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
                      <div className={`flex items-center gap-1.5 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                        {item.badge && (
                          <span className={`px-2 py-0.5 text-[10.5px] font-black rounded-full shrink-0 ${
                            isSelected
                              ? 'bg-white text-[#F50078]'
                              : 'bg-[#F50078] text-white animate-pulse shadow-xs'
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

          {/* FIXED Footer: Magnetic Sign Out Button */}
          <div className="relative z-10 shrink-0 p-3.5 border-t border-white/10 bg-[#041229]/90">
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

        {/* Right Column: Sticky Glass Navy Top Navbar + Scrollable Main Content */}
        <div className={`flex-1 flex flex-col min-w-0 h-full min-h-0 overflow-hidden relative z-10 ${activeModal === 'print_card' || activeModal === 'print_invoice' ? 'print:hidden' : ''}`}>
          <AdminViewOnlyBanner portalName="Reception & Front Desk" />

          {/* STICKY TRANSPARENT FROSTED-GLASS NAVY TOP NAVIGATION BAR */}
          <header
            style={{
              background: 'linear-gradient(90deg, rgba(6, 27, 58, 0.94) 0%, rgba(10, 36, 77, 0.92) 55%, rgba(6, 27, 58, 0.95) 100%)',
              backdropFilter: 'blur(18px)',
              WebkitBackdropFilter: 'blur(18px)'
            }}
            className="sticky top-0 z-30 w-full border-b border-white/10 text-white px-3 sm:px-5 lg:px-8 py-2.5 sm:py-3 flex items-center justify-between shadow-[0_8px_32px_rgba(6,27,58,0.22)] shrink-0 font-poppins select-none relative"
          >
            {/* Razor Hot-Pink Accent Hairline Along Bottom Edge */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#F50078]/70 to-transparent"
            />

            {/* Left Header: Mobile Drawer Toggle, Desktop Collapse Toggle & Title */}
            <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(prev => !prev)}
                aria-label="Toggle Navigation"
                className="lg:hidden p-2 rounded-xl bg-white/10 text-white hover:bg-[#F50078] border border-white/15 shrink-0 transition-all duration-150 shadow-xs cursor-pointer active:scale-95"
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
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-sm sm:text-base lg:text-lg font-extrabold text-white tracking-tight leading-snug truncate">
                    Reception Dashboard
                  </h1>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white border border-white/25 shrink-0 shadow-[0_4px_14px_rgba(245,0,120,0.4)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                    <span>FRONT DESK</span>
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-white/65 font-medium hidden sm:block truncate mt-0.5">
                  NAAFIC HOSPITAL • Patient registration, token queue &amp; front desk operations
                </p>
              </div>
            </div>

            {/* Right Header: Live Sync Badge, Date Badge, Notifications & User Profile */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {/* Intercom Live Pill */}
              <div className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-white text-xs font-semibold backdrop-blur-md hover:border-[#F50078]/50 transition-colors">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F50078] opacity-80" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[#F50078]" />
                </span>
                <span className="text-[11px] font-bold tracking-wide text-white/95">Intercom Live</span>
              </div>

              {/* Date Pill */}
              <div className="hidden xl:inline-flex items-center gap-1.5 text-xs text-white/90 font-semibold px-3 py-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-md">
                <Calendar className="w-3.5 h-3.5 text-[#F50078]" />
                <span className="text-[11px] font-semibold tracking-tight">{currentDateFormatted || 'Today, 14 Sep 2026'}</span>
              </div>

              {/* Real-Time Reception Notification Center (100% Live DB Data) */}
              <HospitalNotificationCenter
                portalRole="RECEPTIONIST"
                portalName="Reception"
                userEmail={user?.email}
                userDepartment={user?.department}
                buttonClassName="!bg-white/10 hover:!bg-[#F50078] !text-white !border-white/15 hover:!border-[#F50078] !rounded-xl !p-2 transition-all shadow-xs"
                onNavigateTab={(targetRoute) => {
                  const lower = (targetRoute || '').toLowerCase()
                  if (lower.includes('inpatient') || lower.includes('admission')) {
                    setActiveTab('inpatients')
                    return true
                  }
                  if (lower.includes('billing') || lower.includes('payment') || lower.includes('prescription')) {
                    setActiveTab('billing')
                    return true
                  }
                  if (lower.includes('appointment')) {
                    setActiveTab('appointments')
                    return true
                  }
                  if (lower.includes('queue')) {
                    setActiveTab('queue')
                    return true
                  }
                  if (lower.includes('patient')) {
                    setActiveTab('patients')
                    return true
                  }
                  return false
                }}
              />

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
                      name={userName}
                      src={userAvatar}
                      role="RECEPTIONIST"
                      size="sm"
                    />
                  </div>
                  <div className="hidden sm:block text-left">
                    <div className="flex items-center gap-1.5">
                      <span suppressHydrationWarning className="text-xs font-bold text-white truncate max-w-[110px] lg:max-w-[135px] leading-tight">
                        {userName}
                      </span>
                      <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
                    </div>
                    <div suppressHydrationWarning className="text-[9.5px] font-extrabold text-[#FF5CAA] tracking-wider uppercase leading-tight mt-0.5">
                      RECEPTIONIST
                    </div>
                  </div>
                  <ChevronDown className={`w-3.5 h-3.5 text-white/70 group-hover:text-[#F50078] hidden sm:block transition-transform duration-200 ${showProfileMenu ? 'rotate-180 text-[#F50078]' : ''}`} />
                </button>

                {/* Profile Dropdown Popover Menu (Navy • White • Hot Pink) */}
                {showProfileMenu && (
                  <div className="absolute right-0 mt-2.5 w-64 max-w-[calc(100vw-24px)] bg-white border border-[#061B3A]/15 rounded-2xl shadow-[0_20px_50px_rgba(6,27,58,0.22)] p-2 z-50 text-xs text-[#061B3A] animate-in fade-in zoom-in-95 duration-150 font-poppins">
                    <div className="p-3 rounded-xl bg-[#061B3A] text-white mb-1.5 flex items-center gap-3">
                      <UserAvatar
                        name={userName}
                        src={userAvatar}
                        role="RECEPTIONIST"
                        size="md"
                        className="ring-2 ring-[#F50078]/60 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-extrabold text-white truncate text-xs">{userName}</div>
                        <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-[#F50078] text-white text-[9px] font-black uppercase tracking-wider">
                          RECEPTION DESK
                        </div>
                        <div className="text-[10.5px] text-white/70 truncate mt-1">{user?.email || 'reception@hospital.com'}</div>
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

          {/* Main Content Area */}
          <main className="flex-1 overflow-y-auto reception-light-scroll p-3 sm:p-5 lg:p-7 space-y-6 z-10 max-w-[1750px] w-full mx-auto">

            {/* REGISTER WORKSPACES VIEW */}
            {(activeTab === 'patient_reg' || activeTab === 'patients') && (
              <div className="space-y-6">
                {/* Top Workspace Title Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-3xl border border-[#D1EBE1] shadow-xs">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setActiveTab('dashboard')}
                      className="p-2 rounded-xl bg-[#E8F6F1] text-[#065F46] hover:bg-[#D5EFE6] border border-[#A7E3D0] transition-colors font-bold flex items-center justify-center cursor-pointer"
                      title="Return to Dashboard"
                      aria-label="Return to Dashboard"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                      </svg>
                    </button>
                    <div>
                      <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">Register Workspaces</h2>
                      <p className="text-xs text-slate-500 font-medium">Hospital Patient Master Index & Registration Portal</p>
                    </div>
                  </div>

                  {/* Primary Action Button to Trigger Registration Modal */}
                  <button
                    onClick={() => {
                      setPatientForm({
                        name: '',
                        gender: 'Male',
                        bloodGroup: 'Unknown',
                        age: '',
                        ageUnit: 'Years',
                        phone: '',
                        address: '',
                        patientType: 'OUTPATIENT',
                        recordVitals: false,
                        collectRegFee: true,
                        regFeeAmount: '5',
                        paymentMethod: 'EVC Plus',
                        paymentStatus: 'Paid',
                        vitals: { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }
                      })
                      openModal('patient')
                    }}
                    className="px-5 py-2.5 rounded-xl bg-[#007A55] hover:bg-[#006644] text-white font-extrabold text-xs shadow-md shadow-[#007A55]/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
                    </svg>
                    <span>+ Register New Patient</span>
                  </button>
                </div>

                {/* 5 Stat KPI Metric Cards for Register Workspaces */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                  {/* 1. Total Money Today */}
                  <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-[#D1EBE1] shadow-xs hover:border-[#A7E3D0] transition-all">
                    <div className="flex items-center justify-between mb-1.5 sm:mb-2">
                      <span className="text-[10px] sm:text-xs font-extrabold text-[#065F46] uppercase tracking-wider truncate">Money Today</span>
                      <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-[#E8F6F1] text-[#007A55] border border-[#A7E3D0] flex items-center justify-center font-bold text-xs sm:text-sm shrink-0">
                        <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </div>
                    </div>
                    <div className="text-lg sm:text-2xl font-extrabold text-[#007A55] truncate">
                      ${todayPaymentsCollection.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <p className="text-[10px] sm:text-[11px] text-[#065F46]/80 mt-0.5 sm:mt-1 font-medium truncate">All revenue today</p>
                  </div>

                  {/* 2. Today Registered Patients (Replaced old Expenses card) */}
                  <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-[#D1EBE1] shadow-xs hover:border-[#A7E3D0] transition-all">
                    <div className="flex items-center justify-between mb-1.5 sm:mb-2">
                      <span className="text-[10px] sm:text-xs font-extrabold text-[#065F46] uppercase tracking-wider truncate">Today Registered</span>
                      <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-[#E8F6F1] text-[#007A55] border border-[#A7E3D0] flex items-center justify-center font-bold text-xs sm:text-sm shrink-0">
                        <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
                        </svg>
                      </div>
                    </div>
                    <div className="text-lg sm:text-2xl font-extrabold text-[#007A55] truncate">
                      {todayRegisteredCount}
                    </div>
                    <p className="text-[10px] sm:text-[11px] text-[#065F46]/80 mt-0.5 sm:mt-1 font-medium truncate">
                      {todayRegFeesCollection > 0 ? `$${todayRegFeesCollection.toFixed(2)} in fees today` : 'New registered today'}
                    </p>
                  </div>

                  {/* 3. Total Registered Patients */}
                  <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-[#D1EBE1] shadow-xs hover:border-[#A7E3D0] transition-all">
                    <div className="flex items-center justify-between mb-1.5 sm:mb-2">
                      <span className="text-[10px] sm:text-xs font-extrabold text-[#065F46] uppercase tracking-wider truncate">Total Registered</span>
                      <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-[#E8F6F1] text-[#007A55] border border-[#A7E3D0] flex items-center justify-center font-bold text-xs sm:text-sm shrink-0">
                        <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                        </svg>
                      </div>
                    </div>
                    <div className="text-lg sm:text-2xl font-extrabold text-[#007A55] truncate">{patients.length}</div>
                    <p className="text-[10px] sm:text-[11px] text-[#065F46]/80 mt-0.5 sm:mt-1 font-medium truncate">Master patient files</p>
                  </div>

                  {/* 4. Outpatient vs Inpatient */}
                  <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-[#D1EBE1] shadow-xs hover:border-[#A7E3D0] transition-all">
                    <div className="flex items-center justify-between mb-1.5 sm:mb-2">
                      <span className="text-[10px] sm:text-xs font-extrabold text-[#065F46] uppercase tracking-wider truncate">Patient Class</span>
                      <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-[#E8F6F1] text-[#007A55] border border-[#A7E3D0] flex items-center justify-center font-bold text-xs sm:text-sm shrink-0">
                        <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                        </svg>
                      </div>
                    </div>
                    <div className="text-lg sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2 truncate">
                      <span className="text-[#007A55]">{directoryCounts.outpatient}</span>
                      <span className="text-[10px] sm:text-xs font-bold text-slate-500">OPD</span>
                      <span className="text-slate-300">•</span>
                      <span className="text-[#7B1FA2]">{directoryCounts.inpatient}</span>
                      <span className="text-[10px] sm:text-xs font-bold text-slate-500">IPD</span>
                    </div>
                    <p className="text-[10px] sm:text-[11px] text-[#065F46]/80 mt-0.5 sm:mt-1 font-medium truncate">Outpatient vs Inpatient</p>
                  </div>

                  {/* 5. Registration Fees Collected */}
                  <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-[#D1EBE1] shadow-xs hover:border-[#A7E3D0] transition-all">
                    <div className="flex items-center justify-between mb-1.5 sm:mb-2">
                      <span className="text-[10px] sm:text-xs font-extrabold text-[#065F46] uppercase tracking-wider truncate">Reg Fees</span>
                      <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-[#FEF3C7] text-[#D97706] border border-[#FDE68A] flex items-center justify-center font-bold text-xs sm:text-sm shrink-0">
                        <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                        </svg>
                      </div>
                    </div>
                    <div className="text-lg sm:text-2xl font-extrabold text-[#D97706] truncate">
                      ${regFeesCollection.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <p className="text-[10px] sm:text-[11px] text-amber-700 mt-0.5 sm:mt-1 font-medium truncate">Card opening fees</p>
                  </div>
                </div>

                {/* Full-Page Patients Directory */}
                <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 p-3.5 sm:p-5 md:p-6 shadow-xs flex flex-col justify-between space-y-4 sm:space-y-5">
                  <div>
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 border-b border-slate-200 pb-3 sm:pb-4">
                      <div>
                        <h3 className="text-base font-bold text-slate-900">Patients Directory</h3>
                        <p className="text-xs text-slate-500">Comprehensive list of all registered hospital patients</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full lg:w-auto">
                        {/* Interactive 3-Way Queue Filter: Queued, Not Queued, Passed */}
                        <div className="flex items-center bg-slate-100 p-0.5 sm:p-1 rounded-xl border border-slate-200 text-xs font-bold overflow-x-auto max-w-full">
                          <button
                            type="button"
                            onClick={() => { setDirectoryQueueFilter('ALL'); setDirCurrentPage(1); }}
                            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg transition-all flex items-center gap-1 sm:gap-1.5 cursor-pointer text-[11px] sm:text-xs shrink-0 ${directoryQueueFilter === 'ALL'
                                ? 'bg-white text-slate-900 shadow-xs font-extrabold'
                                : 'text-slate-500 hover:text-slate-800'
                              }`}
                          >
                            <span>All</span>
                            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-200 text-slate-700 font-extrabold">{directoryCounts.all}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => { setDirectoryQueueFilter('QUEUED'); setDirCurrentPage(1); }}
                            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg transition-all flex items-center gap-1 sm:gap-1.5 cursor-pointer text-[11px] sm:text-xs shrink-0 ${directoryQueueFilter === 'QUEUED'
                                ? 'bg-amber-500 text-white shadow-xs font-extrabold'
                                : 'text-slate-500 hover:text-slate-800'
                              }`}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            <span>Queued</span>
                            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${directoryQueueFilter === 'QUEUED' ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-800'}`}>{directoryCounts.queued}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => { setDirectoryQueueFilter('NOT_QUEUED'); setDirCurrentPage(1); }}
                            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg transition-all flex items-center gap-1 sm:gap-1.5 cursor-pointer text-[11px] sm:text-xs shrink-0 ${directoryQueueFilter === 'NOT_QUEUED'
                                ? 'bg-[#1E88E5] text-white shadow-xs font-extrabold'
                                : 'text-slate-500 hover:text-slate-800'
                              }`}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                            </svg>
                            <span>Not Queued</span>
                            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${directoryQueueFilter === 'NOT_QUEUED' ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-700'}`}>{directoryCounts.notQueued}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => { setDirectoryQueueFilter('PASSED'); setDirCurrentPage(1); }}
                            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg transition-all flex items-center gap-1 sm:gap-1.5 cursor-pointer text-[11px] sm:text-xs shrink-0 ${directoryQueueFilter === 'PASSED'
                                ? 'bg-emerald-600 text-white shadow-xs font-extrabold'
                                : 'text-slate-500 hover:text-slate-800'
                              }`}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                            </svg>
                            <span>Passed</span>
                            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${directoryQueueFilter === 'PASSED' ? 'bg-white/25 text-white' : 'bg-emerald-100 text-emerald-800'}`}>{directoryCounts.passed}</span>
                          </button>
                        </div>

                        {/* Patient Type Filter Dropdown */}
                        <select
                          value={directoryTypeFilter}
                          onChange={e => { setDirectoryTypeFilter(e.target.value as any); setDirCurrentPage(1); }}
                          className="px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 focus:ring-2 focus:ring-[#1E88E5] focus:outline-none cursor-pointer"
                        >
                          <option value="ALL">All Classes ({directoryCounts.all})</option>
                          <option value="OUTPATIENT">Outpatient ({directoryCounts.outpatient})</option>
                          <option value="INPATIENT">Inpatient ({directoryCounts.inpatient})</option>
                        </select>

                        <div className="relative flex-1 sm:flex-initial w-full sm:w-56">
                          <input
                            value={directorySearch}
                            onChange={e => { setDirectorySearch(e.target.value); setDirCurrentPage(1); }}
                            type="text"
                            placeholder="Search ID, name, phone..."
                            className="w-full px-3.5 py-1.5 pl-8 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-[#007A55] focus:bg-white focus:outline-none"
                          />
                          <svg className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                          </svg>
                        </div>

                        <button
                          onClick={() => {
                            setPatientForm({
                              name: '',
                              gender: 'Male',
                              bloodGroup: 'Unknown',
                              age: '',
                              ageUnit: 'Years',
                              phone: '',
                              address: '',
                              patientType: 'OUTPATIENT',
                              recordVitals: false,
                              collectRegFee: true,
                              regFeeAmount: '5',
                              paymentMethod: 'EVC Plus',
                              paymentStatus: 'Paid',
                              vitals: { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }
                            })
                            openModal('patient')
                          }}
                          className="sm:hidden px-3 py-1.5 rounded-xl bg-[#1E88E5] text-white font-bold text-xs flex items-center gap-1 shrink-0 cursor-pointer shadow-xs"
                        >
                          + New
                        </button>
                      </div>
                    </div>

                    {/* Patients Directory Container */}
                    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs mt-3">
                      {/* MOBILE VIEW (< md: 320px - 767px) - STRICTLY ONE SINGLE COMPACT HORIZONTAL ROW */}
                      <div className="md:hidden divide-y divide-slate-100">
                        {/* Compact Mobile Table Header */}
                        <div className="flex items-center justify-between px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                          <span className="w-14 sm:w-16 shrink-0">PATIENT ID</span>
                          <span className="flex-1 min-w-0 px-1.5">FULL NAME</span>
                          <span className="shrink-0 text-right pr-1">QUICK ACTION</span>
                        </div>

                        {paginatedDirectoryPatients.map(p => {
                          const isQueued = getPatientQueueStatus(p, queueVisits) === 'QUEUED'

                          return (
                            <div
                              key={p.id}
                              className="flex items-center justify-between gap-1.5 px-2.5 py-2.5 bg-white hover:bg-slate-50/80 transition-colors"
                            >
                              {/* 1. Patient ID */}
                              <div className="w-14 sm:w-16 shrink-0">
                                <span className="px-1.5 py-0.5 rounded bg-[#1E88E5]/10 border border-[#1E88E5]/20 font-mono font-bold text-[#1E88E5] text-[10px] sm:text-[11px] inline-block truncate max-w-full">
                                  {p.patient_id || p.patientId || formatShortPatientId(p.patient_id, p.id)}
                                </span>
                              </div>

                              {/* 2. Patient Name */}
                              <div className="flex-1 min-w-0 px-1.5">
                                <div className="font-bold text-slate-900 text-xs sm:text-[13px] truncate leading-tight">
                                  {p.name || p.full_name}
                                </div>
                                {p.phone && p.phone !== 'N/A' && p.phone !== 'null' && (
                                  <div className="text-[10px] text-slate-500 font-mono truncate">{p.phone}</div>
                                )}
                              </div>

                              {/* 3. Quick Actions */}
                              <div className="shrink-0 flex items-center justify-end gap-1 whitespace-nowrap">
                                <button
                                  onClick={() => {
                                    setSelectedPatientForView(p)
                                    openModal('view_patient')
                                  }}
                                  className="px-2 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-[10px] sm:text-[11px] border border-purple-200 transition-colors inline-flex items-center gap-1 cursor-pointer"
                                  title="View Full Profile & Diagnostics"
                                >
                                  <svg className="w-3 h-3 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                  </svg>
                                  <span>View</span>
                                </button>

                                {(() => {
                                  const wf = getPatientWorkflowState(p)
                                  if (wf.inWorkflow) {
                                    return (
                                      <span
                                        className="px-2 py-1 rounded-lg bg-amber-100/70 text-amber-800 font-extrabold text-[10px] sm:text-[11px] border border-amber-300 inline-flex items-center gap-1 cursor-not-allowed"
                                        title={wf.reason}
                                      >
                                        <svg className="w-3 h-3 text-amber-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                        </svg>
                                        <span>{wf.label}</span>
                                      </span>
                                    )
                                  }
                                  return (
                                    <button
                                      onClick={() => addPatientToQueue(p)}
                                      className="px-2 py-1 rounded-lg bg-[#007A55]/10 hover:bg-[#007A55]/20 text-[#007A55] font-bold text-[10px] sm:text-[11px] border border-[#007A55]/20 transition-colors inline-flex items-center gap-0.5 cursor-pointer"
                                    >
                                      <span>Check-In</span>
                                    </button>
                                  )
                                })()}
                              </div>
                            </div>
                          )
                        })}

                        {filteredDirectoryPatients.length === 0 && (
                          <div className="text-center py-8 text-slate-400 font-medium text-xs px-4">
                            No patients match your search or filter criteria.
                          </div>
                        )}
                      </div>

                      {/* DESKTOP & TABLET VIEW (>= md: 768px+) - FULL TABLE */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase text-[10px] sm:text-[11px] tracking-wider">
                            <tr>
                              <th className="py-2.5 px-4 w-24">Patient ID</th>
                              <th className="py-2.5 px-4">Full Name</th>
                              <th className="py-2.5 px-4">Demographics</th>
                              <th className="py-2.5 px-4">Type</th>
                              <th className="py-2.5 px-4">Phone / Contact</th>
                              <th className="py-2.5 px-4">Blood Group</th>
                              <th className="py-2.5 px-4 text-center">Quick Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium">
                            {paginatedDirectoryPatients.map(p => (
                              <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                                <td className="py-3 px-4 font-mono font-bold text-[#1E88E5] text-xs">
                                  {p.patient_id || p.patientId || formatShortPatientId(p.patient_id, p.id)}
                                </td>
                                <td className="py-3 px-4">
                                  <div className="font-bold text-slate-900 text-xs sm:text-sm line-clamp-2 leading-tight">{p.name || p.full_name}</div>
                                  <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 truncate max-w-[150px] sm:max-w-none">{p.address || 'Abudwak'}</div>
                                </td>
                                <td className="py-3 px-4 text-slate-700">
                                  <div className="font-semibold">{p.age_display || (p.age === 0 ? '< 1 Year' : p.age ? `${p.age} yrs` : 'N/A')}, {p.gender}</div>
                                  <div className="text-[10px] text-slate-400 mt-0.5">Reg: {currentDateFormatted}</div>
                                </td>
                                <td className="py-3 px-4">
                                  {(p.patient_type || p.patientType || 'OUTPATIENT').toUpperCase() === 'INPATIENT' ? (
                                    <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-[#7B1FA2]/10 text-[#7B1FA2] border border-[#7B1FA2]/20 flex items-center gap-1.5 w-fit">
                                      <svg className="w-3 h-3 text-[#7B1FA2]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                                      </svg>
                                      <span>Inpatient</span>
                                    </span>
                                  ) : (
                                    <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-[#1E88E5]/10 text-[#1E88E5] border border-[#1E88E5]/20 flex items-center gap-1.5 w-fit">
                                      <svg className="w-3 h-3 text-[#1E88E5]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                                      </svg>
                                      <span>Outpatient</span>
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                                  {p.phone && p.phone !== 'N/A' && p.phone !== 'null' ? (
                                    <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-800">
                                      <svg className="w-3.5 h-3.5 text-emerald-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                                      </svg>
                                      <span>{p.phone}</span>
                                    </div>
                                  ) : (
                                    <span className="text-slate-400 font-mono text-xs">-</span>
                                  )}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-rose-50 text-rose-700 border border-rose-200 inline-block font-mono">
                                    {p.bloodGroup || p.blood_group || 'Unknown'}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-center whitespace-nowrap">
                                  <div className="flex items-center justify-center gap-1.5 flex-nowrap">
                                    <button
                                      onClick={() => {
                                        setSelectedPatientForView(p)
                                        openModal('view_patient')
                                      }}
                                      className="px-2.5 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-[11px] border border-purple-200 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                      title="View Full Profile & Diagnostics"
                                    >
                                      <svg className="w-3.5 h-3.5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                      </svg>
                                      <span>View</span>
                                    </button>
                                    {(() => {
                                      const wf = getPatientWorkflowState(p)
                                      if (wf.inWorkflow) {
                                        return (
                                          <span
                                            className="px-2.5 py-1.5 rounded-xl bg-amber-100/70 text-amber-800 font-extrabold text-[11px] border border-amber-300 flex items-center gap-1 cursor-not-allowed whitespace-nowrap"
                                            title={wf.reason}
                                          >
                                            <svg className="w-3.5 h-3.5 text-amber-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                            </svg>
                                            <span>{wf.label}</span>
                                          </span>
                                        )
                                      }
                                      return (
                                        <button
                                          onClick={() => addPatientToQueue(p)}
                                          className="px-2.5 py-1.5 rounded-xl bg-[#007A55]/10 hover:bg-[#007A55]/20 text-[#007A55] font-bold text-[11px] border border-[#007A55]/20 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                        >
                                          <svg className="w-3.5 h-3.5 text-[#007A55]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                                          </svg>
                                          <span>Check-In</span>
                                        </button>
                                      )
                                    })()}
                                    <button
                                      onClick={() => bookAppointmentForPatient(p)}
                                      className="px-2.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] border border-blue-200 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                    >
                                      <svg className="w-3.5 h-3.5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                      </svg>
                                      <span>Book</span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                            {filteredDirectoryPatients.length === 0 && (
                              <tr>
                                <td colSpan={7} className="text-center py-10 text-slate-400 font-medium">
                                  No patients match your search or filter criteria.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Directory Pagination Controls (10 patients per page) */}
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 mt-2 border-t border-slate-200 text-xs">
                      <div className="text-slate-500 font-medium text-center sm:text-left text-[11px] sm:text-xs">
                        Showing <span className="font-bold text-slate-900">{filteredDirectoryPatients.length === 0 ? 0 : (dirCurrentPage - 1) * dirPageSize + 1}</span> to <span className="font-bold text-slate-900">{Math.min(dirCurrentPage * dirPageSize, filteredDirectoryPatients.length)}</span> of <span className="font-bold text-slate-900">{filteredDirectoryPatients.length}</span> Total Patients
                      </div>

                      <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap justify-center">
                        <button
                          type="button"
                          onClick={() => setDirCurrentPage(prev => Math.max(1, prev - 1))}
                          disabled={dirCurrentPage === 1}
                          className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer text-xs"
                        >
                          <span>← Prev</span>
                        </button>

                        {/* Page Numbers */}
                        {Array.from({ length: dirTotalPages }, (_, i) => i + 1).map(pageNum => (
                          <button
                            key={pageNum}
                            type="button"
                            onClick={() => setDirCurrentPage(pageNum)}
                            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl font-extrabold text-xs transition-all flex items-center justify-center cursor-pointer ${dirCurrentPage === pageNum
                                ? 'bg-[#1E88E5] text-white shadow-md shadow-[#1E88E5]/25 border border-[#1E88E5]'
                                : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
                              }`}
                          >
                            {pageNum}
                          </button>
                        ))}

                        <button
                          type="button"
                          onClick={() => setDirCurrentPage(prev => Math.min(dirTotalPages, prev + 1))}
                          disabled={dirCurrentPage === dirTotalPages || dirTotalPages === 0}
                          className="px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer text-xs"
                        >
                          <span>Next →</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-slate-200 pt-4 mt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400 text-center sm:text-left">
                    <span>© 2026 NAAFIC SPECIALIST HOSPITAL. All rights reserved.</span>
                    <span>Hospital Management System v1.0.0</span>
                  </div>
                </div>
              </div>
            )}

            {/* APPOINTMENT WORKSPACES VIEW */}
            {activeTab === 'appointment' && (
              <div className="space-y-6">
                {/* Top Workspace Title & Primary Action Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setActiveTab('dashboard')}
                      className="p-2 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-900 border border-slate-200 transition-colors font-bold cursor-pointer flex items-center justify-center"
                      title="Return to Dashboard"
                      aria-label="Return to Dashboard"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                      </svg>
                    </button>
                    <div>
                      <h2 className="text-lg font-bold text-slate-900 tracking-tight">Appointment Workspaces</h2>
                      <p className="text-xs text-slate-500 font-medium">Hospital Patient Appointment Scheduling & Master Directory</p>
                    </div>
                  </div>

                  {/* Primary Action Button to Open Booking Modal */}
                  <button
                    onClick={() => openModal('appointment')}
                    className="px-5 py-2.5 rounded-xl bg-[#1E88E5] hover:bg-[#1565C0] text-white font-extrabold text-xs shadow-md shadow-[#1E88E5]/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <span>+ Book New Appointment</span>
                  </button>
                </div>

                {appointmentSuccessMessage && (
                  <div className="p-4 rounded-2xl bg-[#388E3C]/10 border border-[#388E3C]/30 text-[#2E7D32] font-semibold text-xs flex items-center justify-between shadow-sm">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-[#388E3C]/20 text-[#2E7D32] flex items-center justify-center font-bold">
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                        </svg>
                      </span>
                      <span>{appointmentSuccessMessage}</span>
                    </div>
                    <button onClick={() => setAppointmentSuccessMessage('')} className="text-[#2E7D32] hover:text-slate-900 font-bold text-sm">✕</button>
                  </div>
                )}

                {/* Full-Page Appointment Directory Container */}
                <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 p-3.5 sm:p-5 md:p-6 shadow-xs space-y-4 sm:space-y-5">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 border-b border-slate-200 pb-3 sm:pb-4">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">Appointment Schedules Directory</h3>
                      <p className="text-xs text-slate-500 font-medium">Real-time scheduled patient consultations and visits</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full lg:w-auto">
                      {/* Status Filter Tabs */}
                      <div className="flex items-center bg-slate-100 p-0.5 sm:p-1 rounded-2xl border border-slate-200 text-xs font-semibold overflow-x-auto max-w-full">
                        <button
                          type="button"
                          onClick={() => { setAptStatusFilter('ALL'); setAptCurrentPage(1); }}
                          className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl transition-all flex items-center gap-1 sm:gap-1.5 cursor-pointer text-[11px] sm:text-xs shrink-0 ${aptStatusFilter === 'ALL'
                              ? 'bg-white text-slate-900 shadow-xs font-extrabold'
                              : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                          <span>All</span>
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-200 text-slate-700 font-extrabold">{appointmentCounts.all}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => { setAptStatusFilter('Waiting'); setAptCurrentPage(1); }}
                          className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl transition-all flex items-center gap-1 sm:gap-1.5 cursor-pointer text-[11px] sm:text-xs shrink-0 ${aptStatusFilter === 'Waiting'
                              ? 'bg-white text-[#E65100] shadow-xs font-extrabold'
                              : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                          <svg className="w-3.5 h-3.5 text-[#E65100]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          <span>Waiting</span>
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-[#FFA000]/15 text-[#E65100] font-extrabold">{appointmentCounts.waiting}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => { setAptStatusFilter('Arrived'); setAptCurrentPage(1); }}
                          className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl transition-all flex items-center gap-1 sm:gap-1.5 cursor-pointer text-[11px] sm:text-xs shrink-0 ${aptStatusFilter === 'Arrived'
                              ? 'bg-white text-[#2E7D32] shadow-xs font-extrabold'
                              : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                          <svg className="w-3.5 h-3.5 text-[#2E7D32]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                          </svg>
                          <span>Arrived</span>
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-[#388E3C]/15 text-[#2E7D32] font-extrabold">{appointmentCounts.arrived}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => { setAptStatusFilter('Cancelled'); setAptCurrentPage(1); }}
                          className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl transition-all flex items-center gap-1 sm:gap-1.5 cursor-pointer text-[11px] sm:text-xs shrink-0 ${aptStatusFilter === 'Cancelled'
                              ? 'bg-white text-rose-700 shadow-xs font-extrabold'
                              : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                          <svg className="w-3.5 h-3.5 text-rose-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
                          </svg>
                          <span>Cancelled</span>
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-100 text-rose-700 font-extrabold">{appointmentCounts.cancelled}</span>
                        </button>
                      </div>

                      {/* Search Field */}
                      <div className="relative flex-1 sm:flex-initial w-full sm:min-w-[220px]">
                        <input
                          value={aptSearchQuery}
                          onChange={e => { setAptSearchQuery(e.target.value); setAptCurrentPage(1); }}
                          type="text"
                          placeholder="Search Booking ID (APT-00001), name, phone, doctor..."
                          className="w-full px-3.5 py-1.5 sm:py-2 pl-9 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-[#1E88E5] focus:bg-white focus:outline-none box-border"
                        />
                        <svg className="w-4 h-4 text-slate-400 absolute left-3 top-2 sm:top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                      </div>
                    </div>
                  </div>

                  {/* Table Container */}
                  <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
                    {/* MOBILE VIEW (< md: 320px - 767px) - STRICTLY ONE SINGLE COMPACT HORIZONTAL ROW */}
                    <div className="md:hidden divide-y divide-slate-100">
                      {/* Compact Mobile Table Header */}
                      <div className="flex items-center justify-between px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        <span className="w-10 sm:w-12 shrink-0">APT ID</span>
                        <span className="flex-1 min-w-0 px-1.5">PATIENT</span>
                        <span className="w-24 sm:w-32 shrink-0 px-1">DOCTOR</span>
                        <span className="w-20 sm:w-24 shrink-0 text-right pr-1">ACTION</span>
                      </div>

                      {paginatedAppointments.map((apt) => {
                        const isArrived = apt.status === 'Arrived' || apt.status === 'Completed'
                        const isCancelled = (apt.status || '').toLowerCase().includes('cancel') || (apt.status || '').toLowerCase() === 'no show'
                        const docName = (apt.doctor || apt.doctor_name || 'Attending Doctor').replace(/^(👨‍⚕️|👩‍⚕️)\s*/, '')

                        return (
                          <div
                            key={apt.id}
                            className="flex items-center justify-between gap-1 px-2.5 py-2.5 bg-white hover:bg-slate-50/80 transition-colors"
                          >
                            {/* 1. Booking ID */}
                            <div className="w-20 sm:w-24 shrink-0">
                              <span className="px-1.5 py-0.5 rounded bg-[#1E88E5]/10 border border-[#1E88E5]/20 font-mono font-bold text-[#1E88E5] text-[10px] sm:text-[11px] inline-block truncate max-w-full">
                                {(apt as any).booking_id || `APT-${String(apt.id).padStart(5, '0')}`}
                              </span>
                            </div>

                            {/* 2. Patient Name & Billing */}
                            <div className="flex-1 min-w-0 px-1.5">
                              <div className="font-bold text-slate-900 text-xs sm:text-[13px] truncate leading-tight">
                                {apt.patientName || apt.patient_name}
                              </div>
                              <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                                {apt.fee === 0 || !apt.fee ? (
                                  <span className="text-[9px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded">Free</span>
                                ) : (
                                  <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded font-mono ${apt.payment_status === 'Paid' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
                                    }`}>
                                    ${Number(apt.fee).toFixed(0)} • {apt.payment_status === 'Paid' ? 'Paid' : 'Credit'}
                                  </span>
                                )}
                                {apt.invoice_no && (
                                  <span className="text-[8px] font-mono text-blue-600 truncate max-w-[80px]">{apt.invoice_no}</span>
                                )}
                                {apt.fee > 0 && apt.payment_status !== 'Paid' && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenCollectFeeModal(apt)}
                                    className="text-[9px] font-extrabold text-amber-700 bg-amber-100 hover:bg-amber-200 px-1.5 py-0.2 rounded cursor-pointer"
                                  >
                                    Collect
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* 3. Assigned Doctor */}
                            <div className="w-24 sm:w-32 shrink-0 px-1 min-w-0">
                              <div className="truncate text-[10px] sm:text-[11px] font-bold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200 flex items-center gap-1" title={docName}>
                                <svg className="w-3 h-3 text-purple-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                </svg>
                                <span className="truncate">{docName}</span>
                              </div>
                            </div>

                            {/* 4. Action */}
                            <div className="w-24 sm:w-28 shrink-0 flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => printAppointmentSlip(apt)}
                                className="px-1.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold border border-slate-200 cursor-pointer"
                                title="Print / Reprint Appointment Slip"
                              >
                                🖨 Slip
                              </button>
                              {isArrived ? (
                                <span className="px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold text-[9px] sm:text-[10px] border border-emerald-200 inline-flex items-center gap-0.5 whitespace-nowrap">
                                  <svg className="w-2.5 h-2.5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                                  </svg>
                                  <span>Arrived</span>
                                </span>
                              ) : isCancelled ? (
                                <span className="px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg bg-slate-100 text-slate-500 font-bold text-[9px] sm:text-[10px] border border-slate-200 inline-flex items-center gap-0.5 whitespace-nowrap">
                                  <svg className="w-2.5 h-2.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                                  </svg>
                                  <span>Cancel</span>
                                </span>
                              ) : (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleCheckInAppointment(apt)}
                                    className="px-2 py-1 rounded-lg bg-[#1E88E5] hover:bg-[#1565C0] text-white font-extrabold text-[10px] sm:text-[11px] transition-all inline-flex items-center justify-center cursor-pointer whitespace-nowrap shadow-xs"
                                    title="Check-in patient to waiting queue"
                                  >
                                    <span>Check-In</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCancelRefundAmount(String(apt.fee && Number(apt.fee) > 0 ? Number(apt.fee) : 5))
                                      setCancellingAppointment(apt)
                                    }}
                                    className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-extrabold text-[10px] sm:text-[11px] transition-all inline-flex items-center justify-center cursor-pointer whitespace-nowrap shadow-xs"
                                    title="Cancel appointment (e.g. patient missed time / No Show)"
                                  >
                                    <span>Cancel</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        )
                      })}

                      {filteredAppointments.length === 0 && (
                        <div className="text-center py-8 text-slate-400 font-medium text-xs px-4">
                          No appointments found matching your filters.
                        </div>
                      )}
                    </div>

                    {/* DESKTOP & TABLET VIEW (>= md: 768px+) - FULL TABLE */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase text-[10px] sm:text-[11px] tracking-wider">
                          <tr>
                            <th className="py-3 px-4 w-28">Booking ID</th>
                            <th className="py-3 px-4 min-w-[140px]">Patient Name</th>
                            <th className="py-3 px-4 min-w-[170px]">Assigned Doctor</th>
                            <th className="py-3 px-4 whitespace-nowrap">Date &amp; Time</th>
                            <th className="py-3 px-4">Visit Type</th>
                            <th className="py-3 px-4 whitespace-nowrap">Fee &amp; Billing</th>
                            <th className="py-3 px-4 whitespace-nowrap">Status</th>
                            <th className="py-3 px-4 text-center whitespace-nowrap">Quick Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium">
                          {paginatedAppointments.map((apt) => (
                            <tr key={apt.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-3 px-4 font-mono font-bold text-[#1E88E5] whitespace-nowrap text-xs">
                                <span className="px-2 py-0.5 rounded-lg bg-[#1E88E5]/10 border border-[#1E88E5]/20 inline-block">
                                  {(apt as any).booking_id || `APT-${String(apt.id).padStart(5, '0')}`}
                                </span>
                                {((apt.type || apt.appointment_type || '').toLowerCase().includes('online') || (apt.notes || '').includes('[Online Website Booking]')) && (
                                  <span className="block mt-1 text-[9.5px] font-sans font-extrabold text-[#F50078]">
                                    ● Online Booking
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-bold text-slate-900 text-xs sm:text-sm leading-snug">{apt.patientName || apt.patient_name}</div>
                                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                  <span className="text-[10px] text-slate-400 font-mono font-medium tracking-tight">ID: #{formatShortPatientId(apt.patient_id, apt.patient_id)}</span>
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-800 font-semibold">
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-purple-50 text-purple-700 font-bold text-xs border border-purple-200">
                                  <svg className="w-3.5 h-3.5 text-purple-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                  </svg>
                                  <span>{(apt.doctor || apt.doctor_name || 'Attending Doctor').replace(/^(👨‍⚕️|👩‍⚕️)\s*/, '')}</span>
                                </div>
                                <div className="text-[10px] text-slate-400 font-normal mt-0.5">{apt.department || 'General'}</div>
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="font-mono font-bold text-[#1E88E5] text-xs">
                                  {apt.time || apt.appointment_time || '10:00 AM'}
                                </div>
                                <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                                  {apt.date || (apt.created_at ? new Date(apt.created_at).toISOString().split('T')[0] : 'Today')}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 text-slate-600 font-medium whitespace-nowrap">
                                {apt.type || apt.appointment_type || 'General Consultation'}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                {apt.fee === 0 || !apt.fee ? (
                                  <div className="flex flex-col gap-0.5">
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 inline-flex items-center gap-1 w-max">
                                      <svg className="w-3 h-3 text-slate-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                                      </svg>
                                      <span>Free Visit</span>
                                    </span>
                                    <span className="text-[10px] text-slate-400 font-mono">$0.00 (Complimentary)</span>
                                  </div>
                                ) : (
                                  <div className="flex flex-col gap-1">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-mono font-extrabold text-slate-900 text-xs">
                                        ${Number(apt.fee).toFixed(2)}
                                      </span>
                                      {apt.payment_status === 'Paid' ? (
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                                          <svg className="w-3 h-3 text-emerald-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                                          </svg>
                                          <span>Paid</span>
                                        </span>
                                      ) : (
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200 inline-flex items-center gap-1">
                                          <svg className="w-3 h-3 text-amber-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                          </svg>
                                          <span>Unpaid (Credit)</span>
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      {apt.invoice_no && (
                                        <span className="font-mono text-[10px] text-blue-600 bg-blue-50 px-1.5 py-0.2 rounded border border-blue-200" title={`Invoice: ${apt.invoice_no}`}>
                                          {apt.invoice_no}
                                        </span>
                                      )}
                                      {apt.payment_status === 'Paid' && apt.payment_method && apt.payment_method !== 'None' && (
                                        <span className="text-[10px] text-slate-400 font-medium">
                                          via {apt.payment_method}
                                        </span>
                                      )}
                                      {apt.payment_status !== 'Paid' && (
                                        <button
                                          type="button"
                                          onClick={() => handleOpenCollectFeeModal(apt)}
                                          className="px-2 py-0.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-[10px] shadow-xs cursor-pointer inline-flex items-center gap-1"
                                          title="Collect consultation fee"
                                        >
                                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                                          </svg>
                                          <span>Collect Fee</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="flex flex-col gap-1 items-start">
                                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1.5 ${apt.status === 'Arrived' || apt.status === 'Completed'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : ((apt.status || '').toLowerCase().includes('cancel') || (apt.status || '').toLowerCase() === 'no show')
                                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                        : 'bg-[#FFA000]/10 text-[#E65100] border border-[#FFA000]/20'
                                    }`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${apt.status === 'Arrived' || apt.status === 'Completed'
                                        ? 'bg-emerald-500'
                                        : ((apt.status || '').toLowerCase().includes('cancel') || (apt.status || '').toLowerCase() === 'no show')
                                          ? 'bg-rose-500'
                                          : 'bg-[#FFA000]'
                                      }`}></span>
                                    {apt.status === 'Arrived' || apt.status === 'Completed'
                                      ? 'Arrived'
                                      : (apt.status || '').toLowerCase() === 'no show'
                                        ? 'No Show (Missed)'
                                        : (apt.status || '').toLowerCase().includes('cancel')
                                          ? (apt.status.includes('Refund') ? 'Cancelled (Refunded)' : 'Cancelled')
                                          : 'Waiting'}
                                  </span>
                                  {(apt as any).is_missed && (
                                    <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 border border-rose-300 text-[9.5px] font-black">
                                      ⏰ Missed Time
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => printAppointmentSlip(apt)}
                                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] border border-slate-200 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shadow-xs"
                                    title="Print / Reprint Appointment Slip"
                                  >
                                    <span>🖨 Slip</span>
                                  </button>
                                  {apt.status === 'Arrived' || apt.status === 'Completed' ? (
                                    <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 font-bold text-[11px] border border-emerald-200 inline-flex items-center gap-1">
                                      <svg className="w-3 h-3 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                                      </svg>
                                      <span>Checked In</span>
                                    </span>
                                  ) : ((apt.status || '').toLowerCase().includes('cancel') || (apt.status || '').toLowerCase() === 'no show') ? (
                                    <span className="px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-500 font-bold text-[11px] border border-slate-200 inline-flex items-center gap-1">
                                      <svg className="w-3 h-3 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                                      </svg>
                                      <span>{(apt.status || '').toLowerCase() === 'no show' ? 'No Show' : 'Cancelled'}</span>
                                    </span>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleCheckInAppointment(apt)}
                                        className="px-3 py-1.5 rounded-xl bg-[#1E88E5]/10 hover:bg-[#1E88E5]/20 text-[#1E88E5] font-extrabold text-[11px] border border-[#1E88E5]/30 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shadow-xs"
                                        title="Check-in patient to waiting queue"
                                      >
                                        <span>Check-In</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setCancelRefundAmount(String(apt.fee && Number(apt.fee) > 0 ? Number(apt.fee) : 5))
                                          setCancellingAppointment(apt)
                                        }}
                                        className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-extrabold text-[11px] border border-rose-200 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shadow-xs"
                                        title="Cancel appointment if patient missed time or did not arrive"
                                      >
                                        <span>✕ Cancel</span>
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                          {filteredAppointments.length === 0 && (
                            <tr>
                              <td colSpan={7} className="text-center py-10 text-slate-400 font-medium">
                                No appointments found matching your filters.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Pagination Controls (10 items per page) */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-200 text-xs">
                    <div className="text-slate-500 font-medium text-center sm:text-left text-[11px] sm:text-xs">
                      Showing <span className="font-bold text-slate-900">{filteredAppointments.length === 0 ? 0 : (aptCurrentPage - 1) * aptPageSize + 1}</span> to <span className="font-bold text-slate-900">{Math.min(aptCurrentPage * aptPageSize, filteredAppointments.length)}</span> of <span className="font-bold text-slate-900">{filteredAppointments.length}</span> Total Appointments
                    </div>

                    <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap justify-center">
                      <button
                        type="button"
                        onClick={() => setAptCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={aptCurrentPage === 1}
                        className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer text-xs"
                      >
                        <span>← Prev</span>
                      </button>

                      {Array.from({ length: aptTotalPages }, (_, i) => i + 1).map(pageNum => (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setAptCurrentPage(pageNum)}
                          className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl font-extrabold text-xs transition-all flex items-center justify-center cursor-pointer ${aptCurrentPage === pageNum
                              ? 'bg-[#1E88E5] text-white shadow-md shadow-[#1E88E5]/25 border border-[#1E88E5]'
                              : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
                            }`}
                        >
                          {pageNum}
                        </button>
                      ))}

                      <button
                        type="button"
                        onClick={() => setAptCurrentPage(prev => Math.min(aptTotalPages, prev + 1))}
                        disabled={aptCurrentPage === aptTotalPages || aptTotalPages === 0}
                        className="px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer text-xs"
                      >
                        <span>Next →</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ================= 2. LIVE CONSULTATION QUEUE TAB ================= */}
            {activeTab === 'queue' && (
              <div className="space-y-6">
                {/* Header Hero Banner Card */}
                <div className="p-5 sm:p-6 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg bg-gradient-to-r from-[#0A1A33] via-[#0B2144] to-[#1a1060] border border-[#1C4378]">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-red-600 to-rose-700 text-white flex items-center justify-center shrink-0 shadow-lg shadow-red-900/40 border border-red-400/30">
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                    </div>
                    <div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">Live Patient Consultation Queue</h2>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-red-600/20 text-red-300 border border-red-500/40">
                          {queueVisits.length} Total Registered
                        </span>
                      </div>
                      <p className="text-xs text-[#7AA2DC] font-medium mt-1">Assign arriving patients to doctors and manage dispatching workflow.</p>
                    </div>
                  </div>

                  <button
                    onClick={() => openModal('queue_checkin')}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-700 via-rose-600 to-red-500 hover:from-red-600 hover:via-rose-500 hover:to-red-400 text-white font-extrabold text-xs shadow-lg shadow-red-900/40 border border-red-400/40 transition-all flex items-center gap-2 cursor-pointer self-start sm:self-auto shrink-0 hover:shadow-red-700/50 hover:shadow-xl active:scale-[0.98]"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
                    </svg>
                    <span>+ Add Patient to Queue</span>
                  </button>
                </div>

                {/* Filter Tabs & Search */}
                <div className="bg-white rounded-3xl border border-[#1C4378]/20 p-4 sm:p-6 shadow-sm space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 bg-[#0A1A33]/5 p-1 rounded-2xl border border-[#1C4378]/20 text-xs">
                      <button
                        type="button"
                        onClick={() => { setQueueStatusFilter('ALL'); setQueueCurrentPage(1); }}
                        className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${queueStatusFilter === 'ALL'
                            ? 'bg-gradient-to-r from-[#0B2144] to-[#1C3A6B] text-white shadow-sm font-extrabold'
                            : 'text-[#0B2144] hover:bg-[#0A1A33]/10'
                          }`}
                      >
                        <span>All</span>
                        <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${queueStatusFilter === 'ALL' ? 'bg-white/20 text-white' : 'bg-[#0A1A33]/10 text-[#0B2144]'}`}>
                          {queueVisits.length}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { setQueueStatusFilter('WAITING'); setQueueCurrentPage(1); }}
                        className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${queueStatusFilter === 'WAITING'
                            ? 'bg-gradient-to-r from-[#0B2144] to-[#1C3A6B] text-white shadow-sm font-extrabold'
                            : 'text-[#0B2144] hover:bg-[#0A1A33]/10'
                          }`}
                      >
                        <span>⏱ Waiting</span>
                        <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${queueStatusFilter === 'WAITING' ? 'bg-white/20 text-white' : 'bg-[#0A1A33]/10 text-[#0B2144]'}`}>
                          {queueCounts.waiting}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { setQueueStatusFilter('SIGNED'); setQueueCurrentPage(1); }}
                        className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${queueStatusFilter === 'SIGNED'
                            ? 'bg-gradient-to-r from-red-700 to-rose-600 text-white shadow-sm font-extrabold'
                            : 'text-[#0B2144] hover:bg-[#0A1A33]/10'
                          }`}
                      >
                        <span>✈ Dispatched</span>
                        <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${queueStatusFilter === 'SIGNED' ? 'bg-white/20 text-white' : 'bg-[#0A1A33]/10 text-[#0B2144]'}`}>
                          {queueCounts.signed}
                        </span>
                      </button>
                    </div>

                    <div className="relative w-full sm:w-64">
                      <input
                        value={queueSearch}
                        onChange={e => { setQueueSearch(e.target.value); setQueueCurrentPage(1); }}
                        type="text"
                        placeholder="Search patient, token..."
                        className="w-full px-3.5 py-2 pl-9 bg-white border border-[#1C4378]/30 rounded-full text-xs text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-[#0B2144] focus:border-[#0B2144] focus:outline-none"
                      />
                      <svg className="w-4 h-4 text-[#0B2144]/50 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                      </svg>
                    </div>
                  </div>

                  {/* Queue Container */}
                  <div className="rounded-2xl border border-[#1C4378]/20 bg-white overflow-hidden shadow-sm">
                    {/* MOBILE VIEW (< md: 320px - 767px) - STRICTLY ONE SINGLE COMPACT HORIZONTAL ROW */}
                    <div className="md:hidden divide-y divide-[#0A1A33]/10">
                      {/* Compact Mobile Header */}
                      <div className="flex items-center justify-between px-2.5 py-1.5 bg-gradient-to-r from-[#0A1A33] to-[#0B2144] border-b border-[#1C4378] text-[10px] font-bold text-[#7AA2DC] uppercase tracking-wider">
                        <span className="w-12 shrink-0">Token</span>
                        <span className="flex-1 min-w-0 px-1">Patient</span>
                        <span className="w-28 sm:w-36 shrink-0 px-1">Doctor</span>
                        <span className="w-14 shrink-0 text-center">Action</span>
                      </div>

                      {paginatedQueueVisits.map((patient, index) => {
                        const isSigned = patient.status === 'Signed'
                        const isSigning = signingQueueId === patient.id
                        const currentDoc = pendingDoctorSelections[patient.id] !== undefined ? pendingDoctorSelections[patient.id] : (patient.doctor || patient.doctor_name || 'Unassigned')
                        const hasDocAssigned = currentDoc && currentDoc !== 'Unassigned'
                        const isPendingDocChange = pendingDoctorSelections[patient.id] && pendingDoctorSelections[patient.id] !== (patient.doctor || patient.doctor_name)
                        const isReturned = patient.visit_time === 'Returned' || patient.time === 'Returned' || patient.is_returned

                        return (
                          <div
                            key={patient.id}
                            className="flex items-center justify-between gap-1 px-2.5 py-2.5 bg-white hover:bg-[#F2FAF6] transition-colors"
                          >
                            {/* 1. Token / ID */}
                            <div className="w-12 shrink-0">
                              <span className="px-2 py-0.5 rounded-xl bg-gradient-to-r from-[#0A1A33] to-[#1C3A6B] border border-[#1C4378] font-mono font-extrabold text-[#7AA2DC] text-[10px] sm:text-[11px] inline-block truncate max-w-full">
                                {patient.tokenNo || patient.token_no || `T-${index + 1}`}
                              </span>
                            </div>

                            {/* 2. Patient Name */}
                            <div className="flex-1 min-w-0 px-1">
                              <div className="font-bold text-slate-900 text-xs sm:text-[13px] truncate leading-tight">
                                {patient.patientName || patient.patient_name}
                              </div>
                              {isReturned && (
                                <div className="text-[9px] font-extrabold text-amber-800 leading-none mt-0.5 truncate">
                                  ↩ Ret
                                </div>
                              )}
                            </div>

                            {/* 3. Assigned Doctor (1 single line) */}
                            <div className="w-28 sm:w-36 shrink-0 px-1 min-w-0">
                              {isSigned ? (
                                <div className="truncate text-[10px] sm:text-[11px] font-bold text-[#065F46] bg-[#E8F6F1] px-1.5 py-0.5 rounded-lg border border-[#A7E3D0]">
                                  {patient.doctor || patient.doctor_name || 'Assigned'}
                                </div>
                              ) : (
                                <select
                                  value={currentDoc}
                                  onChange={(e) => {
                                    const val = e.target.value
                                    setPendingDoctorSelections(prev => ({
                                      ...prev,
                                      [patient.id]: val
                                    }))
                                  }}
                                  className="w-full px-1 py-1 rounded-lg bg-slate-50 border border-slate-300 text-[10px] sm:text-[11px] font-bold text-slate-800 focus:ring-1 focus:ring-[#007A55] focus:bg-white focus:outline-none cursor-pointer truncate shadow-2xs"
                                >
                                  <option value="Unassigned">Select Doc</option>
                                  {hospitalDoctorsList.map(doc => (
                                    <option key={doc.name} value={doc.name}>
                                      {doc.name}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>

                            {/* 4. Action Button */}
                            <div className="w-14 shrink-0 text-right">
                              {isSigned ? (
                                <span className="px-1.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 font-bold text-[9px] sm:text-[10px] border border-emerald-200 inline-block whitespace-nowrap">
                                  ✓ Done
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSignDoctorToQueue(patient.id)}
                                  disabled={isSigning}
                                  className={`w-full py-1 rounded-lg font-extrabold text-[10px] sm:text-[11px] transition-all inline-flex items-center justify-center cursor-pointer whitespace-nowrap ${isPendingDocChange
                                      ? 'bg-gradient-to-r from-red-700 to-rose-600 text-white ring-1 ring-red-400 animate-pulse'
                                      : hasDocAssigned
                                        ? 'bg-gradient-to-r from-[#0B2144] to-[#1C3A6B] text-white shadow-xs'
                                        : 'bg-slate-100 hover:bg-gradient-to-r hover:from-[#0B2144] hover:to-[#1C3A6B] hover:text-white text-slate-700 border border-slate-300'
                                    }`}
                                  title="Sign Doctor"
                                >
                                  <span>{isSigning ? '...' : 'Sign'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                      {filteredQueueVisits.length === 0 && (
                        <div className="text-center py-6 text-slate-400 font-medium text-xs px-4">
                          {queueStatusFilter === 'SIGNED' ? 'No patients have been signed and dispatched yet.' : 'No patients currently waiting to be signed in queue.'}
                        </div>
                      )}
                    </div>

                    {/* DESKTOP VIEW (>= md: 768px+) - FULL TABLE LAYOUT */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-gradient-to-r from-[#0A1A33] to-[#0B2144] text-[#7AA2DC] font-extrabold uppercase tracking-wider border-b border-[#1C4378] text-[11px]">
                          <tr>
                            <th className="py-3.5 px-4 w-24 whitespace-nowrap">Token No.</th>
                            <th className="py-3.5 px-4 min-w-[150px]">Patient Name</th>
                            <th className="py-3.5 px-4 min-w-[200px]">Assigned Doctor</th>
                            <th className="py-3.5 px-4 whitespace-nowrap">Check-In Time</th>
                            <th className="py-3.5 px-4 text-center whitespace-nowrap w-24">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#0A1A33]/8 font-medium">
                          {paginatedQueueVisits.map((patient, index) => (
                            <tr
                              key={patient.id}
                              className="hover:bg-[#0A1A33]/4 transition-colors"
                            >
                              <td className="py-3 px-4 font-mono font-bold text-xs whitespace-nowrap">
                                <span className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#0A1A33] to-[#1C3A6B] border border-[#1C4378] text-[#7AA2DC] inline-block font-extrabold">
                                  {patient.tokenNo || patient.token_no || `T-${index + 1}`}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-bold text-slate-900 text-sm leading-snug">
                                  {patient.patientName || patient.patient_name}
                                </div>
                                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                  <span className="text-[10px] text-slate-400 font-mono font-medium tracking-tight">
                                    ID: #{formatShortPatientId(patient.patient_id, patient.patient_id)}
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-700">
                                <div className="flex items-center gap-1.5">
                                  {patient.status === 'Signed' ? (
                                    <span className="px-3 py-1.5 rounded-xl bg-[#E8F6F1] text-[#065F46] font-bold text-xs border border-[#A7E3D0] inline-flex items-center gap-1.5">
                                      <svg className="w-3.5 h-3.5 text-[#065F46] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                      </svg>
                                      <span>{(patient.doctor || patient.doctor_name || 'Assigned').replace(/^(👨‍⚕️|👩‍⚕️)\s*/, '')}</span>
                                    </span>
                                  ) : (
                                    <select
                                      value={pendingDoctorSelections[patient.id] !== undefined ? pendingDoctorSelections[patient.id] : (patient.doctor || patient.doctor_name || 'Unassigned')}
                                      onChange={(e) => {
                                        const val = e.target.value
                                        setPendingDoctorSelections(prev => ({
                                          ...prev,
                                          [patient.id]: val
                                        }))
                                      }}
                                      className="w-full max-w-[210px] px-3 py-1.5 rounded-xl bg-white border border-[#C5E5D8] text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#007A55] focus:border-[#007A55] focus:outline-none cursor-pointer"
                                    >
                                      <option value="Unassigned">-- Select Doctor --</option>
                                      {hospitalDoctorsList.map(doc => (
                                        <option key={doc.name} value={doc.name}>
                                          {doc.name} ({doc.dept})
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-400 font-medium mt-0.5">
                                  {(() => {
                                    const currentDoc = pendingDoctorSelections[patient.id] !== undefined ? pendingDoctorSelections[patient.id] : (patient.doctor || patient.doctor_name)
                                    const matched = hospitalDoctorsList.find(d => d.name === currentDoc) || availableDoctors.find(d => d.name === currentDoc)
                                    return matched?.dept || patient.department || 'General OPD'
                                  })()}
                                </div>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap text-xs">
                                {patient.visit_time === 'Returned' || patient.time === 'Returned' || patient.is_returned ? (
                                  <span className="px-3 py-1 rounded-xl bg-[#FEF3C7] text-[#D97706] border border-[#FDE68A] font-extrabold text-[11px] inline-flex items-center gap-1 shadow-2xs">
                                    <span>↩</span>
                                    <span>Returned</span>
                                  </span>
                                ) : (
                                  <span className="font-mono text-slate-600 font-medium">
                                    {patient.time || patient.visit_time || 'Live'}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                {patient.status === 'Signed' ? (
                                  <span className="px-4 py-1.5 rounded-xl bg-[#E8F6F1] text-[#065F46] font-bold text-xs border border-[#A7E3D0] inline-flex items-center gap-1">
                                    ✓ Dispatched
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleSignDoctorToQueue(patient.id)}
                                    disabled={signingQueueId === patient.id}
                                    className={`px-5 py-2 rounded-xl font-extrabold text-xs shadow-xs transition-all flex items-center justify-center mx-auto gap-1 cursor-pointer whitespace-nowrap ${pendingDoctorSelections[patient.id] && pendingDoctorSelections[patient.id] !== (patient.doctor || patient.doctor_name)
                                        ? 'bg-gradient-to-r from-red-700 to-rose-600 text-white ring-2 ring-red-400 shadow-md animate-pulse'
                                        : (patient.doctor && patient.doctor !== 'Unassigned') || (patient.doctor_name && patient.doctor_name !== 'Unassigned')
                                          ? 'bg-gradient-to-r from-[#0B2144] to-[#1C3A6B] hover:from-[#0A1A33] hover:to-[#142E5A] text-white'
                                          : 'bg-slate-100 hover:bg-gradient-to-r hover:from-[#0B2144] hover:to-[#1C3A6B] hover:text-white text-slate-700 border border-slate-300'
                                      }`}
                                    title="Sign & Assign Doctor"
                                  >
                                    <span>{signingQueueId === patient.id ? 'Signing...' : 'Sign'}</span>
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                          {filteredQueueVisits.length === 0 && (
                            <tr>
                              <td colSpan={5} className="text-center py-10 text-slate-400 font-medium">
                                {queueStatusFilter === 'SIGNED' ? 'No patients have been signed and dispatched yet.' : 'No patients currently waiting to be signed in queue.'}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Queue Pagination Controls (10 items per page) */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200 text-xs">
                    <div className="text-slate-500 font-medium">
                      Showing <span className="font-bold text-slate-900">{filteredQueueVisits.length === 0 ? 0 : (queueCurrentPage - 1) * queuePageSize + 1}</span> to <span className="font-bold text-slate-900">{Math.min(queueCurrentPage * queuePageSize, filteredQueueVisits.length)}</span> of <span className="font-bold text-slate-900">{filteredQueueVisits.length}</span> Total Queue Patients
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setQueueCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={queueCurrentPage === 1}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <span>← Prev</span>
                      </button>

                      {/* Page Numbers 1, 2, 3... */}
                      {Array.from({ length: queueTotalPages }, (_, i) => i + 1).map(pageNum => (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setQueueCurrentPage(pageNum)}
                          className={`w-8 h-8 rounded-xl font-extrabold text-xs transition-all flex items-center justify-center cursor-pointer ${queueCurrentPage === pageNum
                              ? 'bg-gradient-to-r from-red-700 to-rose-600 text-white shadow-md shadow-red-900/25 border border-red-500'
                              : 'bg-slate-50 text-slate-700 hover:bg-[#0A1A33]/10 border border-slate-200'
                            }`}
                        >
                          {pageNum}
                        </button>
                      ))}

                      <button
                        type="button"
                        onClick={() => setQueueCurrentPage(prev => Math.min(queueTotalPages, prev + 1))}
                        disabled={queueCurrentPage === queueTotalPages || queueTotalPages === 0}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <span>Next →</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* INPATIENT WARD / ROOM / BED MANAGEMENT TAB */}
            {(activeTab === 'inpatients' || activeTab === 'wards' || activeTab === 'beds') && (
              <InpatientWardBedManagement onBackToDashboard={() => setActiveTab('dashboard')} />
            )}

            {/* DOCTORS WORKSPACE VIEW */}
            {activeTab === 'doctors' && (
              <div className="space-y-6">
                {/* Header Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setActiveTab('dashboard')}
                      className="p-2 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-900 border border-slate-200 transition-colors font-bold cursor-pointer"
                      title="Return to Dashboard"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                      </svg>
                    </button>
                    <div>
                      <h2 className="text-lg font-bold text-slate-900 tracking-tight">Doctors Directory & Roster</h2>
                      <p className="text-xs text-slate-500 font-medium">Hospital Medical Staff, Specialists & Duty Schedules</p>
                    </div>
                  </div>
                </div>

                {/* Full-Page Container */}
                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">Hospital Medical Team</h3>
                      <p className="text-xs text-slate-500 font-medium">Consulting physicians, department specialists, and assigned duty rooms</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {/* Specialty Filter Tabs */}
                      <div className="flex items-center bg-slate-100 p-1 rounded-2xl border border-slate-200 text-xs font-semibold overflow-x-auto">
                        {['ALL', 'Cardiology', 'General Medicine', 'Pediatrics', 'Orthopedics'].map(dept => (
                          <button
                            key={dept}
                            type="button"
                            onClick={() => { setDocDeptFilter(dept); setDocCurrentPage(1); }}
                            className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${docDeptFilter === dept
                                ? 'bg-white text-slate-900 shadow-sm font-extrabold'
                                : 'text-slate-600 hover:text-slate-900'
                              }`}
                          >
                            <span>{dept === 'ALL' ? 'All Specialists' : dept}</span>
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-200 text-slate-700 font-extrabold">
                              {docCounts[dept] || 0}
                            </span>
                          </button>
                        ))}
                      </div>

                      {/* View Toggle (Grid / Table) */}
                      <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
                        <button
                          type="button"
                          onClick={() => setDocViewMode('grid')}
                          className={`p-1.5 rounded-lg transition-all cursor-pointer ${docViewMode === 'grid' ? 'bg-white text-[#1E88E5] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                          title="Grid View"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDocViewMode('table')}
                          className={`p-1.5 rounded-lg transition-all cursor-pointer ${docViewMode === 'table' ? 'bg-white text-[#1E88E5] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                          title="Table View"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                          </svg>
                        </button>
                      </div>

                      {/* Search Field */}
                      <div className="relative min-w-[200px]">
                        <input
                          value={docSearchQuery}
                          onChange={e => { setDocSearchQuery(e.target.value); setDocCurrentPage(1); }}
                          type="text"
                          placeholder="Search doctor..."
                          className="w-full px-3.5 py-2 pl-9 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-[#1E88E5] focus:bg-white focus:outline-none"
                        />
                        <svg className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                      </div>
                    </div>
                  </div>

                  {/* Grid View Rendering */}
                  {docViewMode === 'grid' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {paginatedDoctors.map(doc => (
                        <div
                          key={doc.id || doc.name}
                          className="p-5 rounded-3xl bg-slate-50 border border-slate-200/80 hover:border-[#0D4ED8]/50 hover:shadow-lg hover:-translate-y-0.5 transition-all space-y-4 group relative overflow-hidden flex flex-col justify-between"
                        >
                          <div className="space-y-4">
                            <div className="flex items-start justify-between">
                              <div
                                onClick={() => openDoctorProfileModal(doc)}
                                className="flex items-center gap-3 cursor-pointer"
                              >
                                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#0D4ED8] to-sky-500 text-white flex items-center justify-center font-black text-base shadow-md shadow-blue-500/20 group-hover:scale-105 transition-transform shrink-0 overflow-hidden ring-2 ring-blue-100">
                                  {doc.avatar_url || doc.avatar ? (
                                    <img
                                      src={doc.avatar_url || doc.avatar}
                                      alt={doc.name}
                                      className="w-full h-full object-cover"
                                      onError={(e) => {
                                        (e.target as HTMLElement).style.display = 'none'
                                      }}
                                    />
                                  ) : (
                                    getInitials(doc.name)
                                  )}
                                </div>
                                <div>
                                  <h4 className="font-bold text-slate-900 text-sm group-hover:text-[#0D4ED8] transition-colors flex items-center gap-1.5">
                                    <span>{doc.name}</span>
                                  </h4>
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-blue-50 text-[#0D4ED8] border border-blue-200/80 inline-block mt-0.5">
                                    {doc.dept}
                                  </span>
                                </div>
                              </div>

                              <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border shrink-0 ${doc.status === 'On Call' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                                  doc.status === 'On Leave' ? 'bg-rose-50 text-rose-700 border-rose-200' :
                                    'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}>
                                {doc.status || 'Available Today'}
                              </span>
                            </div>

                            <div className="space-y-1.5 text-xs text-slate-600 border-t border-slate-200/60 pt-3">
                              <div className="flex items-center justify-between">
                                <span className="text-slate-400 font-medium">Duty Shift:</span>
                                <span className="font-semibold text-slate-800">{doc.shift || 'Morning (8am-2pm)'}</span>
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="text-slate-400 font-medium">Room / Office:</span>
                                <span className="font-semibold text-slate-800 font-mono">{doc.room || 'Room 101'}</span>
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="text-slate-400 font-medium">Phone:</span>
                                <span className="font-semibold text-slate-800 font-mono">{doc.phone || '+252 61 500 0000'}</span>
                              </div>
                            </div>
                          </div>

                          <div className="pt-2 flex items-center gap-2 border-t border-slate-200/60 mt-2">
                            <button
                              type="button"
                              onClick={() => openDoctorProfileModal(doc)}
                              className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                            >
                              <svg className="w-3.5 h-3.5 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                              </svg>
                              <span>View Profile</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAppointmentForm(prev => ({ ...prev, doctor: doc.name }))
                                openModal('appointment')
                              }}
                              className="flex-1 py-2 rounded-xl bg-gradient-to-r from-[#0D4ED8] to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-extrabold text-xs shadow-md shadow-blue-600/20 transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                              </svg>
                              <span>Book Appt</span>
                            </button>
                          </div>
                        </div>
                      ))}
                      {filteredDoctors.length === 0 && (
                        <div className="col-span-full text-center py-12 text-slate-400 font-medium bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                          No doctors found matching your filter criteria.
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Table View Rendering */
                    <div className="overflow-x-auto border border-slate-200 rounded-2xl scrollbar-thin">
                      <table className="w-full text-left text-xs min-w-[700px]">
                        <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase text-[10px] sm:text-[11px] tracking-wider">
                          <tr>
                            <th className="py-2.5 px-2.5 sm:px-4">Doctor Name</th>
                            <th className="py-2.5 px-2.5 sm:px-4">Department</th>
                            <th className="hidden md:table-cell py-2.5 px-4">Room / Office</th>
                            <th className="hidden md:table-cell py-2.5 px-4">Duty Shift</th>
                            <th className="hidden md:table-cell py-2.5 px-4">Contact Phone</th>
                            <th className="hidden md:table-cell py-2.5 px-4">Status</th>
                            <th className="py-2.5 px-2.5 sm:px-4 text-right pr-4">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium">
                          {paginatedDoctors.map(doc => (
                            <tr key={doc.id || doc.name} className="hover:bg-slate-50 transition-colors">
                              <td className="py-2.5 sm:py-3 px-2.5 sm:px-4 font-bold text-slate-900">
                                <div
                                  onClick={() => openDoctorProfileModal(doc)}
                                  className="flex items-center gap-2.5 cursor-pointer group"
                                >
                                  <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#0D4ED8] to-sky-500 text-white flex items-center justify-center font-extrabold text-[11px] sm:text-xs shrink-0 shadow-2xs overflow-hidden ring-1 ring-blue-100">
                                    {doc.avatar_url || doc.avatar ? (
                                      <img
                                        src={doc.avatar_url || doc.avatar}
                                        alt={doc.name}
                                        className="w-full h-full object-cover"
                                        onError={(e) => {
                                          (e.target as HTMLElement).style.display = 'none'
                                        }}
                                      />
                                    ) : (
                                      getInitials(doc.name)
                                    )}
                                  </div>
                                  <span className="text-[12px] sm:text-[13px] md:text-sm line-clamp-2 leading-tight group-hover:text-[#0D4ED8] transition-colors">{doc.name}</span>
                                </div>
                              </td>
                              <td className="py-2.5 sm:py-3 px-2.5 sm:px-4 text-slate-800 font-semibold text-[11px] sm:text-xs">{doc.dept}</td>
                              <td className="hidden md:table-cell py-3.5 px-4 font-mono text-slate-700">{doc.room || 'Room 101'}</td>
                              <td className="hidden md:table-cell py-3.5 px-4 text-slate-700">{doc.shift || 'Morning (8am-2pm)'}</td>
                              <td className="hidden md:table-cell py-3.5 px-4 font-mono text-slate-600">{doc.phone || '+252 61 500 0000'}</td>
                              <td className="hidden md:table-cell py-3.5 px-4">
                                <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border ${doc.status === 'On Call' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                                    doc.status === 'On Leave' ? 'bg-rose-50 text-rose-700 border-rose-200' :
                                      'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}>
                                  {doc.status || 'Available Today'}
                                </span>
                              </td>
                              <td className="py-2.5 sm:py-3 px-2.5 sm:px-4 text-right pr-4 whitespace-nowrap space-x-1.5">
                                <button
                                  type="button"
                                  onClick={() => openDoctorProfileModal(doc)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition-all cursor-pointer shadow-2xs"
                                >
                                  Profile
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAppointmentForm(prev => ({ ...prev, doctor: doc.name }))
                                    openModal('appointment')
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-[#0D4ED8] hover:bg-blue-700 text-white font-bold text-[11px] transition-all cursor-pointer shadow-2xs"
                                >
                                  Book
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Pagination Controls (10 items per page) */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200 text-xs">
                    <div className="text-slate-500 font-medium">
                      Showing <span className="font-bold text-slate-900">{filteredDoctors.length === 0 ? 0 : (docCurrentPage - 1) * docPageSize + 1}</span> to <span className="font-bold text-slate-900">{Math.min(docCurrentPage * docPageSize, filteredDoctors.length)}</span> of <span className="font-bold text-slate-900">{filteredDoctors.length}</span> Total Doctors
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setDocCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={docCurrentPage === 1}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <span>← Prev</span>
                      </button>

                      {Array.from({ length: docTotalPages }, (_, i) => i + 1).map(pageNum => (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setDocCurrentPage(pageNum)}
                          className={`w-8 h-8 rounded-xl font-extrabold text-xs transition-all flex items-center justify-center cursor-pointer ${docCurrentPage === pageNum
                              ? 'bg-[#1E88E5] text-white shadow-md shadow-[#1E88E5]/25 border border-[#1E88E5]'
                              : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
                            }`}
                        >
                          {pageNum}
                        </button>
                      ))}

                      <button
                        type="button"
                        onClick={() => setDocCurrentPage(prev => Math.min(docTotalPages, prev + 1))}
                        disabled={docCurrentPage === docTotalPages || docTotalPages === 0}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold transition-all border border-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <span>Next →</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* PAYMENTS & BILLING WORKSPACE */}
            {(activeTab === 'payments' || activeTab === 'billing') && (
              <div className="space-y-6">
                {/* Header Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-3xl border border-slate-200 shadow-sm">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setActiveTab('dashboard')}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                      title="Return to Dashboard"
                    >
                      <ArrowLeft className="w-4 h-4 text-slate-500" />
                      <span>Dashboard</span>
                    </button>
                    <div className="min-w-0">
                      <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight leading-snug">
                        Payments & Billing Management
                      </h2>
                      <p className="text-xs text-slate-500 font-medium hidden sm:block">
                        Reception Billing: Laboratory, Radiology, Registration, Appointments &amp; Ward/Bed fees. (Medications &amp; prescriptions are paid at Pharmacy.)
                      </p>
                    </div>
                  </div>
                </div>

                {/* Top Category Switcher (Reception-Only Billing) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-2 bg-slate-100 rounded-3xl border border-slate-200 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentCategory('DIAGNOSTICS')
                      setDiagCurrentPage(1)
                    }}
                    className={`py-3 px-4 rounded-2xl font-black text-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${paymentCategory === 'DIAGNOSTICS' || paymentCategory === 'LAB' || paymentCategory === 'RADIOLOGY' || paymentCategory === 'MEDICATION'
                        ? 'bg-gradient-to-r from-[#0a192f] via-[#0f2d59] to-[#1e40af] text-white shadow-md shadow-blue-950/30 ring-2 ring-blue-500/30'
                        : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/90'
                      }`}
                  >
                    <svg className="w-4 h-4 text-cyan-300 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                    </svg>
                    <span className="truncate">1. Lab &amp; Radiology Diagnostics</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${paymentCategory === 'DIAGNOSTICS' || paymentCategory === 'LAB' || paymentCategory === 'RADIOLOGY' || paymentCategory === 'MEDICATION'
                        ? 'bg-blue-400/20 text-cyan-200 border border-cyan-400/30'
                        : (unifiedDiagnosticOrders.filter(o => !o.isPaid).length > 0 ? 'bg-amber-100 text-amber-900 border border-amber-300 animate-pulse' : 'bg-purple-100 text-purple-800')
                      }`}>
                      {unifiedDiagnosticOrders.filter(o => !o.isPaid).length > 0 ? `${unifiedDiagnosticOrders.filter(o => !o.isPaid).length} Unpaid` : 'All Paid'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPaymentCategory('GENERAL')
                      setPaymentsCurrentPage(1)
                    }}
                    className={`py-3 px-4 rounded-2xl font-black text-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${paymentCategory === 'GENERAL'
                        ? 'bg-gradient-to-r from-[#0a192f] via-[#0f2d59] to-[#1e40af] text-white shadow-md shadow-blue-950/30 ring-2 ring-blue-500/30'
                        : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/90'
                      }`}
                  >
                    <svg className="w-4 h-4 text-cyan-300 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    <span className="truncate">2. General &amp; Ward/Bed Invoices</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${paymentCategory === 'GENERAL' ? 'bg-blue-400/20 text-cyan-200 border border-cyan-400/30' : 'bg-blue-100 text-blue-800'
                      }`}>
                      {unpaidGeneralList.length} Unpaid
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPaymentCategory('ALL')
                      setPaymentsCurrentPage(1)
                    }}
                    className={`py-3 px-4 rounded-2xl font-black text-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${paymentCategory === 'ALL'
                        ? 'bg-gradient-to-r from-[#0a192f] via-[#0f2d59] to-[#1e40af] text-white shadow-md shadow-blue-950/30 ring-2 ring-blue-500/30'
                        : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/90'
                      }`}
                  >
                    <svg className="w-4 h-4 text-cyan-300 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                    <span className="truncate">3. Reception Master Ledger</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${paymentCategory === 'ALL' ? 'bg-blue-400/20 text-cyan-200 border border-cyan-400/30' : 'bg-slate-100 text-slate-700'
                      }`}>
                      {masterFinancialLedgerList.length} Records
                    </span>
                  </button>
                </div>


                {/* UNIFIED DIAGNOSTIC PAYMENT CENTER (LAB & RADIOLOGY) */}
                {(paymentCategory === 'DIAGNOSTICS' || paymentCategory === 'LAB' || paymentCategory === 'RADIOLOGY') && (
                  <div className="space-y-5">
                    {/* Workflow Explanation Banner */}
                    <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-50 via-indigo-50/70 to-slate-50 border border-blue-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-800 font-medium shadow-2xs">
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-blue-600/20">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                          </svg>
                        </div>
                        <div className="pt-0.5">
                          <strong className="text-slate-900 font-extrabold">Unified Diagnostic Pricing &amp; Billing:</strong> Review doctor&apos;s orders for both Laboratory &amp; Radiology, click <span className="font-extrabold text-blue-900 bg-blue-100/90 border border-blue-200 px-1.5 py-0.5 rounded">Calculate Total</span> to compute fees and review prices, then click <span className="font-extrabold text-emerald-900 bg-emerald-100/90 border border-emerald-200 px-1.5 py-0.5 rounded">Approve Payment</span> to officially finalize payment and dispatch orders to the respective Lab and Radiology processing stations.
                        </div>
                      </div>
                    </div>

                    {/* Diagnostic Metrics Cards with Gradient Accents */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-sm hover:shadow-md transition-shadow flex items-center justify-between">
                        <div className="space-y-1">
                          <span className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wider block">
                            {diagModalityFilter === 'LAB' ? 'Lab Diagnostic Revenue' : diagModalityFilter === 'RADIOLOGY' ? 'Radiology Revenue' : 'Total Diagnostic Revenue'}
                          </span>
                          <span className="text-2xl font-black text-[#388E3C] tracking-tight">
                            ${(diagModalityFilter === 'LAB' ? labCollectedMoney : diagModalityFilter === 'RADIOLOGY' ? radCollectedMoney : (labCollectedMoney + radCollectedMoney)).toFixed(2)}
                          </span>
                          <span className="text-[11px] text-slate-500 font-semibold block">
                            {diagModalityFilter === 'ALL'
                              ? `${unifiedDiagnosticOrders.filter(o => o.isPaid).length} Cleared Orders`
                              : diagModalityFilter === 'LAB'
                                ? `${paidLabList.length} Cleared Lab Orders`
                                : `${paidRadList.length} Cleared Scans`}
                          </span>
                        </div>
                        <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200/80 flex items-center justify-center shadow-xs">
                          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                          </svg>
                        </div>
                      </div>

                      <div className="bg-white p-5 rounded-3xl border border-amber-200 bg-amber-50/30 shadow-sm hover:shadow-md transition-shadow flex items-center justify-between">
                        <div className="space-y-1">
                          <span className="text-[11px] text-amber-800/80 font-extrabold uppercase tracking-wider block">
                            {diagModalityFilter === 'LAB' ? 'Pending Lab Fees' : diagModalityFilter === 'RADIOLOGY' ? 'Pending Radiology Fees' : 'Pending Unpaid Diagnostic Fees'}
                          </span>
                          <span className="text-2xl font-black text-[#B76E00] tracking-tight">
                            ${(diagModalityFilter === 'LAB' ? labPendingMoney : diagModalityFilter === 'RADIOLOGY' ? radPendingMoney : (labPendingMoney + radPendingMoney)).toFixed(2)}
                          </span>
                          <span className="text-[11px] text-amber-700 font-bold block">
                            {(() => {
                              if (diagModalityFilter === 'LAB') {
                                const uncalc = unpaidLabList.filter((l: any) => !l.total_fee || Number(l.total_fee) <= 0).length
                                return `${unpaidLabList.length} Awaiting Payment${uncalc > 0 ? ` (${uncalc} uncalculated)` : ''}`
                              }
                              if (diagModalityFilter === 'RADIOLOGY') {
                                const uncalc = unpaidRadList.filter((r: any) => !r.total_fee || Number(r.total_fee) <= 0).length
                                return `${unpaidRadList.length} Awaiting Payment${uncalc > 0 ? ` (${uncalc} uncalculated)` : ''}`
                              }
                              const unpaidUnified = unifiedDiagnosticOrders.filter(o => !o.isPaid)
                              const uncalc = unpaidUnified.filter(o => o.payment_status !== 'Calculated' && (Number(o.total_fee) || 0) <= 0).length
                              return `${unpaidUnified.length} Awaiting Payment${uncalc > 0 ? ` (${uncalc} uncalculated)` : ''}`
                            })()}
                          </span>
                        </div>
                        <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center shadow-xs">
                          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        </div>
                      </div>

                      <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-sm hover:shadow-md transition-shadow flex items-center justify-between">
                        <div className="space-y-1">
                          <span className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wider block">
                            {diagModalityFilter === 'LAB' ? 'Total Lab Orders' : diagModalityFilter === 'RADIOLOGY' ? 'Total Radiology Scans' : 'Total Diagnostic Orders'}
                          </span>
                          <span className="text-2xl font-black text-slate-900 tracking-tight">
                            {diagModalityFilter === 'ALL' ? unifiedDiagnosticOrders.length : diagModalityFilter === 'LAB' ? labRequests.length : radiologyRequests.length} Total
                          </span>
                          <span className="text-[11px] text-slate-500 font-semibold block">{labRequests.length} Lab • {radiologyRequests.length} Radiology</span>
                        </div>
                        <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200/80 flex items-center justify-center shadow-xs">
                          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                          </svg>
                        </div>
                      </div>
                    </div>

                    {/* TOP MULTI-PARAMETER FILTER BAR */}
                    <div className="p-4 sm:p-5 bg-white rounded-3xl border border-slate-200 shadow-sm space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-3 overflow-x-auto">
                        {/* Modality Filter Pills */}
                        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200">
                          <button
                            type="button"
                            onClick={() => { setDiagModalityFilter('ALL'); setDiagCurrentPage(1); }}
                            className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${diagModalityFilter === 'ALL' ? 'bg-[#0a192f] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                              }`}
                          >
                            All Orders
                          </button>
                          <button
                            type="button"
                            onClick={() => { setDiagModalityFilter('LAB'); setDiagCurrentPage(1); }}
                            className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer ${diagModalityFilter === 'LAB' ? 'bg-[#0D4ED8] text-white shadow-xs' : 'text-slate-700 hover:bg-slate-200'
                              }`}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                            </svg>
                            <span>Lab Only</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => { setDiagModalityFilter('RADIOLOGY'); setDiagCurrentPage(1); }}
                            className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer ${diagModalityFilter === 'RADIOLOGY' ? 'bg-[#0D4ED8] text-white shadow-xs' : 'text-slate-700 hover:bg-slate-200'
                              }`}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
                            </svg>
                            <span>Radiology Only</span>
                          </button>
                        </div>

                        {/* Payment Status Filter */}
                        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200">
                          <button
                            type="button"
                            onClick={() => { setDiagPaymentFilter('ALL'); setDiagCurrentPage(1); }}
                            className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${diagPaymentFilter === 'ALL' ? 'bg-[#0a192f] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                              }`}
                          >
                            All
                          </button>
                          <button
                            type="button"
                            onClick={() => { setDiagPaymentFilter('UNPAID'); setDiagCurrentPage(1); }}
                            className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer ${diagPaymentFilter === 'UNPAID' ? 'bg-amber-600 text-white shadow-xs' : 'text-amber-800 hover:bg-amber-50'
                              }`}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            <span>Unpaid</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => { setDiagPaymentFilter('PAID'); setDiagCurrentPage(1); }}
                            className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer ${diagPaymentFilter === 'PAID' ? 'bg-emerald-600 text-white shadow-xs' : 'text-emerald-800 hover:bg-emerald-50'
                              }`}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                            </svg>
                            <span>Paid</span>
                          </button>
                        </div>

                        {/* Date Filter */}
                        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200">
                          <button
                            type="button"
                            onClick={() => { setDiagDateFilter('ALL'); setDiagCurrentPage(1); }}
                            className={`px-2.5 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${diagDateFilter === 'ALL' ? 'bg-[#0a192f] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                              }`}
                          >
                            All Time
                          </button>
                          <button
                            type="button"
                            onClick={() => { setDiagDateFilter('TODAY'); setDiagCurrentPage(1); }}
                            className={`px-2.5 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${diagDateFilter === 'TODAY' ? 'bg-[#0D4ED8] text-white shadow-xs' : 'text-slate-700 hover:bg-slate-200'
                              }`}
                          >
                            Today
                          </button>
                          <button
                            type="button"
                            onClick={() => { setDiagDateFilter('WEEK'); setDiagCurrentPage(1); }}
                            className={`px-2.5 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${diagDateFilter === 'WEEK' ? 'bg-[#0D4ED8] text-white shadow-xs' : 'text-slate-700 hover:bg-slate-200'
                              }`}
                          >
                            This Week
                          </button>
                        </div>
                      </div>

                      {/* Search & Doctor Dropdown */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
                        <div className="relative">
                          <input
                            type="text"
                            value={diagSearchQuery}
                            onChange={(e) => { setDiagSearchQuery(e.target.value); setDiagCurrentPage(1); }}
                            placeholder="Search Patient Name, ID, or Order ID (#LR-... / #RAD-...)"
                            className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D4ED8] transition-all"
                          />
                          <svg className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                          </svg>
                        </div>

                        <div>
                          <select
                            value={diagDoctorFilter}
                            onChange={(e) => { setDiagDoctorFilter(e.target.value); setDiagCurrentPage(1); }}
                            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D4ED8] transition-all cursor-pointer"
                          >
                            <option value="ALL">All Ordering Doctors</option>
                            {availableDoctorNames.map(doc => (
                              <option key={doc} value={doc}>{doc}</option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 text-xs text-slate-500 font-medium">
                          <span>
                            Showing <strong className="text-slate-900">{filteredDiagnosticOrders.length}</strong> matching orders
                          </span>
                          {(diagSearchQuery || diagDoctorFilter !== 'ALL' || diagPaymentFilter !== 'ALL' || diagDateFilter !== 'ALL') && (
                            <button
                              type="button"
                              onClick={() => {
                                setDiagSearchQuery('')
                                setDiagDoctorFilter('ALL')
                                setDiagPaymentFilter('ALL')
                                setDiagDateFilter('ALL')
                                setDiagCurrentPage(1)
                              }}
                              className="text-[#0D4ED8] hover:text-blue-800 font-bold cursor-pointer underline text-xs"
                            >
                              Clear Filters
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* UNIFIED DIAGNOSTIC ORDERS TABLE */}
                    <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 p-3 sm:p-5 shadow-sm space-y-3 text-slate-900">
                      <div className="overflow-x-auto scrollbar-thin">
                        <table className="w-full text-left text-xs border-collapse min-w-[700px]">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500 font-bold bg-slate-50/70 text-[10px] sm:text-[10.5px] uppercase tracking-wider">
                              <th className="py-2.5 px-2 whitespace-nowrap w-[75px]">Order ID</th>
                              <th className="hidden md:table-cell py-2.5 px-2 whitespace-nowrap w-[125px]">Department</th>
                              <th className="py-2.5 px-2 whitespace-nowrap min-w-[130px]">Patient Info</th>
                              <th className="hidden md:table-cell py-2.5 px-2 whitespace-nowrap w-[100px]">Doctor</th>
                              <th className="hidden md:table-cell py-2.5 px-2 min-w-[140px]">Requested Tests / Scans</th>
                              <th className="hidden md:table-cell py-2.5 px-2 whitespace-nowrap w-[90px]">Fee ($)</th>
                              <th className="hidden md:table-cell py-2.5 px-2 whitespace-nowrap w-[85px]">Payment</th>
                              <th className="hidden md:table-cell py-2.5 px-2 whitespace-nowrap w-[100px]">Station</th>
                              <th className="py-2.5 px-2 text-right whitespace-nowrap w-[80px]">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {paginatedDiagOrders.length === 0 ? (
                              <tr>
                                <td colSpan={9} className="py-10 text-center text-slate-400 font-medium">
                                  No diagnostic orders match your filter criteria.
                                </td>
                              </tr>
                            ) : (
                              paginatedDiagOrders.map((order) => {
                                const pId = String(order.patient_id || '').trim()
                                const hasLab = patientDiagnosticDeptsMap?.labPatients?.has(pId) || false
                                const hasRad = patientDiagnosticDeptsMap?.radPatients?.has(pId) || false
                                const isBoth = hasLab && hasRad
                                const combinedInfo = patientDiagnosticCombinedFees?.get(pId)

                                // When in ALL orders: show the total of lab and radiology!
                                const displayFee = (diagModalityFilter === 'ALL' && combinedInfo && combinedInfo.totalFee > 0)
                                  ? combinedInfo.totalFee
                                  : order.total_fee

                                const isAllPaidForPatient = (diagModalityFilter === 'ALL' && combinedInfo)
                                  ? combinedInfo.isAllPaid
                                  : order.isPaid

                                const isCalculatedForPatient = (diagModalityFilter === 'ALL' && combinedInfo)
                                  ? (combinedInfo.hasCalculated && !combinedInfo.isAllPaid)
                                  : (order.payment_status === 'Calculated')

                                return (
                                  <tr key={`${order.department}-${order.id}-${order.orderIdFormatted}`} className="hover:bg-slate-50/70 transition-colors">
                                    {/* Order ID */}
                                    <td className="py-2 px-2 font-mono font-bold whitespace-nowrap align-middle">
                                      <span className={`px-2 py-0.5 rounded-md text-[10px] sm:text-[10.5px] font-extrabold ${order.department === 'Laboratory'
                                          ? 'bg-purple-100 text-purple-800 border border-purple-200/70'
                                          : order.department === 'Radiology'
                                            ? 'bg-sky-100 text-sky-800 border border-sky-200/70'
                                            : 'bg-indigo-100 text-indigo-900 border border-indigo-200'
                                        }`}>
                                        {order.orderIdFormatted}
                                      </span>
                                    </td>

                                    {/* Department */}
                                    <td className="hidden md:table-cell py-2 px-2 whitespace-nowrap align-middle">
                                      {diagModalityFilter === 'LAB' ? (
                                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-purple-50 text-purple-700 border border-purple-200/80 whitespace-nowrap">
                                          <svg className="w-3 h-3 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                                          </svg>
                                          <span>Lab</span>
                                        </span>
                                      ) : diagModalityFilter === 'RADIOLOGY' ? (
                                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-sky-50 text-sky-700 border border-sky-200/80 whitespace-nowrap">
                                          <svg className="w-3 h-3 text-sky-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
                                          </svg>
                                          <span>Radiology</span>
                                        </span>
                                      ) : (isBoth || order.department === 'Both') ? (
                                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-black bg-gradient-to-r from-purple-50 via-indigo-50 to-sky-50 text-indigo-900 border border-indigo-200 whitespace-nowrap shadow-2xs">
                                          <svg className="w-3 h-3 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                                          </svg>
                                          <span>Lab &amp; Radiology</span>
                                        </span>
                                      ) : hasRad && !hasLab ? (
                                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-sky-50 text-sky-700 border border-sky-200/80 whitespace-nowrap">
                                          <svg className="w-3 h-3 text-sky-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
                                          </svg>
                                          <span>Radiology</span>
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-purple-50 text-purple-700 border border-purple-200/80 whitespace-nowrap">
                                          <svg className="w-3 h-3 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                                          </svg>
                                          <span>Lab</span>
                                        </span>
                                      )}
                                    </td>

                                    {/* Patient Info */}
                                    <td className="py-2 px-2 align-middle">
                                      <div className="font-bold text-slate-900 text-[12px] sm:text-[13px] md:text-sm leading-tight line-clamp-2" title={order.patient_name}>{order.patient_name}</div>
                                      <div className="text-[10px] text-slate-500 font-mono leading-tight mt-0.5">#{order.patient_id}</div>
                                    </td>

                                    {/* Doctor */}
                                    <td className="hidden md:table-cell py-2 px-2 font-semibold text-slate-800 text-[11px] whitespace-nowrap align-middle truncate max-w-[100px]" title={order.doctor_name}>
                                      {order.doctor_name}
                                    </td>

                                    {/* Requested Tests / Scans */}
                                    <td className="hidden md:table-cell py-2 px-2 align-middle">
                                      <div className="flex flex-col gap-0.5">
                                        <button
                                          type="button"
                                          onClick={() => setViewingDiagnosticModal({
                                            patientId: order.patient_id,
                                            patientName: order.patient_name,
                                            doctorName: order.doctor_name,
                                            requestedDate: order.requested_date,
                                            urgency: order.urgency,
                                            labTests: combinedInfo?.labTests?.length ? combinedInfo.labTests : (order.department === 'Laboratory' ? [order.itemsSummary] : []),
                                            radScans: combinedInfo?.radScans?.length ? combinedInfo.radScans : (order.department === 'Radiology' ? [order.itemsSummary] : []),
                                            totalFee: displayFee,
                                            isPaid: isAllPaidForPatient
                                          })}
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-700 hover:text-white text-purple-900 font-extrabold text-xs border border-purple-200 hover:border-purple-700 transition-all cursor-pointer shadow-2xs hover:scale-105 active:scale-95 w-fit"
                                          title="Click to view requested tests and scans in detail"
                                          aria-label="View Diagnostic Tests and Scans"
                                        >
                                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                          </svg>
                                          <span>View</span>
                                        </button>
                                        <span className="text-[9.5px] text-slate-400 whitespace-nowrap pl-0.5">
                                          {order.requested_date} • <span className={order.urgency === 'STAT' || order.urgency === 'URGENT' ? 'text-rose-600 font-bold' : ''}>{order.urgency}</span>
                                        </span>
                                      </div>
                                    </td>

                                    {/* Fee ($) */}
                                    <td className="hidden md:table-cell py-2 px-2 font-mono font-bold whitespace-nowrap align-middle">
                                      {isAllPaidForPatient ? (
                                        <div className="flex flex-col">
                                          <span className="text-[#388E3C] flex items-center gap-1 text-xs font-black">
                                            <span>${displayFee.toFixed(2)}</span>
                                            <svg className="w-3.5 h-3.5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                                            </svg>
                                          </span>
                                          {isBoth && diagModalityFilter === 'ALL' && combinedInfo && (
                                            <span className="text-[8.5px] text-slate-400 font-normal">
                                              Lab ${combinedInfo.labFee.toFixed(0)} + Rad ${combinedInfo.radFee.toFixed(0)}
                                            </span>
                                          )}
                                        </div>
                                      ) : displayFee > 0 ? (
                                        <div className="flex flex-col">
                                          <span className="text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200 text-[11px] font-black inline-block w-fit font-mono">
                                            ${displayFee.toFixed(2)}
                                          </span>
                                          {isBoth && diagModalityFilter === 'ALL' && combinedInfo && (
                                            <span className="text-[8.5px] text-slate-500 font-medium mt-0.5">
                                              Lab ${combinedInfo.labFee.toFixed(0)} + Rad ${combinedInfo.radFee.toFixed(0)}
                                            </span>
                                          )}
                                        </div>
                                      ) : (
                                        <span
                                          className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 text-xs font-bold shadow-2xs cursor-help"
                                          title="Pending Price Calculation"
                                          aria-label="Pending Price Calculation"
                                        >
                                          <svg className="w-3.5 h-3.5 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                          </svg>
                                        </span>
                                      )}
                                    </td>

                                    {/* Payment Status */}
                                    <td className="hidden md:table-cell py-2 px-2 whitespace-nowrap align-middle">
                                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wide uppercase ${isAllPaidForPatient
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : (isCalculatedForPatient || displayFee > 0)
                                            ? 'bg-purple-100 text-purple-800 border border-purple-300'
                                            : 'bg-amber-100 text-amber-800 border border-amber-300'
                                        }`}>
                                        {isAllPaidForPatient ? 'Paid' : (isCalculatedForPatient || displayFee > 0) ? 'Calculated' : 'Pending'}
                                      </span>
                                    </td>

                                    {/* Station Status */}
                                    <td className="hidden md:table-cell py-2 px-2 whitespace-nowrap align-middle">
                                      <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${order.isPaid
                                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                          : 'bg-slate-100 text-slate-600'
                                        }`} title={order.execStatus}>
                                        {order.execStatus}
                                      </span>
                                    </td>

                                    {/* Payment Action (Icon Buttons for Calculate Fee and Approve Payment) */}
                                    <td className="py-2 px-2 text-right whitespace-nowrap align-middle">
                                      <div className="flex items-center justify-end gap-1.5">
                                        {isAllPaidForPatient ? (
                                          <button
                                            type="button"
                                            onClick={() => openUnifiedDiagnosticPaymentModal(order.patient_id, order.id, order.department, 'APPROVE')}
                                            className="w-8 h-8 rounded-xl font-bold text-sm bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 shadow-2xs flex items-center justify-center transition-all cursor-pointer hover:scale-105 active:scale-95"
                                            title={`View Paid Receipt ($${displayFee.toFixed(2)}) for ${order.patient_name}`}
                                            aria-label="View Paid Receipt"
                                          >
                                            <svg className="w-4 h-4 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zM9 9V5a2 2 0 012-2h2a2 2 0 012 2v4" />
                                            </svg>
                                          </button>
                                        ) : (isCalculatedForPatient || displayFee > 0) ? (
                                          <div className="flex items-center gap-1">
                                            <button
                                              type="button"
                                              onClick={() => openUnifiedDiagnosticPaymentModal(order.patient_id, order.id, order.department, 'APPROVE')}
                                              className="w-8 h-8 rounded-xl font-black text-sm bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-600/30 flex items-center justify-center transition-all cursor-pointer hover:scale-105 active:scale-95"
                                              title={`Approve Payment ($${displayFee.toFixed(2)}) for ${order.patient_name}`}
                                              aria-label={`Approve Payment ($${displayFee.toFixed(2)})`}
                                            >
                                              <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                                              </svg>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => openUnifiedDiagnosticPaymentModal(order.patient_id, order.id, order.department, 'CALCULATE')}
                                              className="w-8 h-8 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 text-xs font-bold flex items-center justify-center transition-all cursor-pointer hover:scale-105 active:scale-95"
                                              title="Recalculate or Edit Prices"
                                              aria-label="Recalculate or Edit Prices"
                                            >
                                              <svg className="w-3.5 h-3.5 text-purple-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                                              </svg>
                                            </button>
                                          </div>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => openUnifiedDiagnosticPaymentModal(order.patient_id, order.id, order.department, 'CALCULATE')}
                                            className="w-8 h-8 rounded-xl font-bold text-sm bg-gradient-to-r from-[#0a192f] via-[#0f2d59] to-[#1e40af] hover:from-[#0f2d59] hover:to-[#1e3a8a] text-white shadow-sm shadow-blue-900/30 flex items-center justify-center transition-all cursor-pointer hover:scale-105 active:scale-95"
                                            title={`Calculate Fee for ${order.patient_name}`}
                                            aria-label="Calculate Fee"
                                          >
                                            <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                                            </svg>
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                )
                              })
                            )}
                          </tbody>
                        </table>
                      </div>

                      {/* Pagination Controls */}
                      {diagTotalPages > 1 && (
                        <div className="flex items-center justify-between pt-4 border-t border-slate-100 text-xs">
                          <span className="text-slate-500">
                            Page <strong className="text-slate-800">{diagCurrentPage}</strong> of <strong>{diagTotalPages}</strong>
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDiagCurrentPage(p => Math.max(1, p - 1))}
                              disabled={diagCurrentPage === 1}
                              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 font-bold cursor-pointer"
                            >
                              ← Previous
                            </button>
                            <button
                              type="button"
                              onClick={() => setDiagCurrentPage(p => Math.min(diagTotalPages, p + 1))}
                              disabled={diagCurrentPage === diagTotalPages}
                              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 font-bold cursor-pointer"
                            >
                              Next →
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* CATEGORY 2: PRESCRIPTIONS (Rx) PAYMENT CENTER */}
                {paymentCategory === 'MEDICATION' && (
                  <div className="space-y-5">
                    {/* Workflow Banner */}
                    <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50/70 to-slate-50 border border-emerald-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-800 font-medium shadow-2xs">
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                          <Pill className="w-4 h-4" />
                        </div>
                        <div className="pt-0.5">
                          <strong className="text-slate-900 font-extrabold">Prescription Medication Billing &amp; Pharmacy Clearance:</strong> All doctor-ordered prescriptions appear here for payment collection. Click <span className="font-extrabold text-emerald-900 bg-emerald-100 border border-emerald-200 px-1.5 py-0.5 rounded">Collect Payment</span> to accept payment and instantly release the prescription in Pharmacy from <span className="font-bold text-amber-800">Pending Payment</span> to <span className="font-bold text-sky-700">Ready to Dispense</span>.
                        </div>
                      </div>
                    </div>

                    {/* 3 Financial KPI Cards */}
                    {(() => {
                      const unpaidMeds = medicationOrdersByPatient.filter(m => !m.is_paid)
                      const paidMeds = medicationOrdersByPatient.filter(m => m.is_paid)
                      const paidSum = paidMeds.reduce((s, m) => s + Number(m.total_fee || 0), 0)
                      const unpaidSum = unpaidMeds.reduce((s, m) => s + Number(m.total_fee || 0), 0)
                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-sm flex items-center justify-between">
                            <div className="space-y-1">
                              <span className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wider block">Collected Prescription Revenue</span>
                              <span className="text-2xl font-black text-emerald-700 font-mono">${paidSum.toFixed(2)}</span>
                              <span className="text-[11px] text-slate-500 font-semibold block">{paidMeds.length} Cleared for Pharmacy</span>
                            </div>
                            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center">
                              <Check className="w-6 h-6" />
                            </div>
                          </div>

                          <div className="bg-amber-50/40 p-5 rounded-3xl border border-amber-200 shadow-sm flex items-center justify-between">
                            <div className="space-y-1">
                              <span className="text-[11px] text-amber-800 font-extrabold uppercase tracking-wider block">Pending Prescription Fees</span>
                              <span className="text-2xl font-black text-amber-800 font-mono">${unpaidSum.toFixed(2)}</span>
                              <span className="text-[11px] text-amber-700 font-bold block">{unpaidMeds.length} Awaiting Reception Payment</span>
                            </div>
                            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center">
                              <Clock className="w-6 h-6" />
                            </div>
                          </div>

                          <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-sm flex items-center justify-between">
                            <div className="space-y-1">
                              <span className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wider block">Total Patient Prescriptions</span>
                              <span className="text-2xl font-black text-slate-900">{medicationOrdersByPatient.length} Patients</span>
                              <span className="text-[11px] text-slate-500 font-semibold block">{prescriptions.length} Prescription Orders</span>
                            </div>
                            <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 border border-sky-200 flex items-center justify-center">
                              <Pill className="w-6 h-6" />
                            </div>
                          </div>
                        </div>
                      )
                    })()}

                    {/* Search & Status Filter Bar */}
                    <div className="p-4 sm:p-5 bg-white rounded-3xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200 shrink-0">
                        <button
                          type="button"
                          onClick={() => setMedPaymentFilter('ALL')}
                          className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${medPaymentFilter === 'ALL' ? 'bg-[#0a192f] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                        >
                          All ({medicationOrdersByPatient.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMedPaymentFilter('UNPAID')}
                          className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${medPaymentFilter === 'UNPAID' ? 'bg-amber-600 text-white shadow-xs' : 'text-amber-700 hover:bg-amber-50'}`}
                        >
                          Pending Payment ({medicationOrdersByPatient.filter(m => !m.is_paid).length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMedPaymentFilter('PAID')}
                          className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${medPaymentFilter === 'PAID' ? 'bg-emerald-600 text-white shadow-xs' : 'text-emerald-700 hover:bg-emerald-50'}`}
                        >
                          Paid ({medicationOrdersByPatient.filter(m => m.is_paid).length})
                        </button>
                      </div>

                      <div className="relative flex-1 max-w-md">
                        <input
                          type="text"
                          value={medSearchQuery}
                          onChange={(e) => setMedSearchQuery(e.target.value)}
                          placeholder="Search patient, ID, doctor, or medicine..."
                          className="w-full pl-9 pr-4 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                        />
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      </div>
                    </div>

                    {/* Prescriptions Billing Table */}
                    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                      {filteredMedicationOrders.length === 0 ? (
                        <div className="p-12 text-center space-y-2 text-slate-500">
                          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                            <Pill className="w-6 h-6" />
                          </div>
                          <p className="text-sm font-extrabold text-slate-800">No prescription orders match this filter</p>
                          <p className="text-xs text-slate-400">When a doctor prescribes medication, it appears here automatically for Reception payment collection.</p>
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[780px] text-left text-xs">
                            <thead className="bg-slate-50 text-slate-500 font-extrabold uppercase text-[10.5px] border-b border-slate-200">
                              <tr>
                                <th className="px-5 py-3.5">Patient</th>
                                <th className="px-4 py-3.5">Prescribing Doctor</th>
                                <th className="px-4 py-3.5">Prescribed Medications</th>
                                <th className="px-4 py-3.5 text-right">Total Fee</th>
                                <th className="px-4 py-3.5 text-center">Payment Status</th>
                                <th className="px-5 py-3.5 text-right">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {filteredMedicationOrders.map((entry, idx) => {
                                const medNames = entry.prescriptions.flatMap((rx: any) =>
                                  rx.items && rx.items.length > 0
                                    ? rx.items.map((it: any) => `${it.medicine_name} (×${it.quantity || 1})`)
                                    : [rx.medication || 'Medication']
                                )
                                return (
                                  <tr key={`${entry.patient_id}-${idx}`} className="hover:bg-slate-50/80 transition-colors">
                                    <td className="px-5 py-3.5">
                                      <div className="font-extrabold text-slate-900">{entry.patient_name}</div>
                                      <div className="text-[11px] font-mono text-slate-500">ID: {entry.patient_id}</div>
                                    </td>
                                    <td className="px-4 py-3.5 font-bold text-slate-700">
                                      {entry.doctor_name || 'Attending Doctor'}
                                    </td>
                                    <td className="px-4 py-3.5 max-w-[280px]">
                                      <div className="font-bold text-slate-800 truncate" title={medNames.join(', ')}>
                                        {medNames.slice(0, 2).join(', ')}{medNames.length > 2 ? ` +${medNames.length - 2} more` : ''}
                                      </div>
                                      <div className="text-[10.5px] text-slate-500">
                                        {entry.med_count} {entry.med_count === 1 ? 'medicine' : 'medicines'} • {entry.prescriptions.map((r: any) => r.prescription_id).filter(Boolean).join(', ')}
                                      </div>
                                    </td>
                                    <td className="px-4 py-3.5 text-right font-mono font-black text-slate-900 text-sm">
                                      ${Number(entry.total_fee || 0).toFixed(2)}
                                    </td>
                                    <td className="px-4 py-3.5 text-center">
                                      {entry.is_external ? (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200 text-[10.5px] font-black uppercase">
                                          <Printer className="w-3 h-3" /> External Pharmacy Rx
                                        </span>
                                      ) : entry.is_paid ? (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10.5px] font-black uppercase">
                                          <Check className="w-3 h-3" /> Paid • Ready in Pharmacy
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10.5px] font-black uppercase animate-pulse">
                                          Pending Payment
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-1.5">
                                      {!entry.is_paid ? (
                                        <button
                                          type="button"
                                          onClick={() => openMedicationPaymentModal(entry, 'APPROVE')}
                                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] shadow-xs transition-all cursor-pointer inline-flex items-center gap-1.5"
                                        >
                                          <CreditCard className="w-3.5 h-3.5" />
                                          <span>Collect Payment</span>
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => handlePrintMedicationReceipt(entry)}
                                          className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-[#0f2d59] text-white font-bold text-[11px] shadow-xs transition-all cursor-pointer inline-flex items-center gap-1.5"
                                        >
                                          <Printer className="w-3.5 h-3.5" />
                                          <span>Print Receipt</span>
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* CATEGORY 3: GENERAL PAYMENT SECTION */}
                {paymentCategory === 'GENERAL' && (
                  <div className="space-y-5">
                    {/* Workflow Explanation Banner */}
                    <div className="p-4 rounded-2xl bg-blue-50/80 border border-blue-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-blue-900 font-medium shadow-2xs">
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-blue-600/20">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                          </svg>
                        </div>
                        <div className="pt-0.5">
                          <strong className="text-blue-950 font-black">General &amp; Ward/Bed Invoices:</strong> Covers Consultation fees, Registration &amp; Card fees, Appointments, and Inpatient Ward &amp; Bed charges. Prescribed medications &amp; medicine sales are billed directly at Pharmacy.
                        </div>
                      </div>
                    </div>

                    {/* General Metrics (3 Cards) */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex items-center justify-between">
                        <div className="space-y-1">
                          <span className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wider block">General Revenue Collected</span>
                          <span className="text-2xl font-black text-[#388E3C] tracking-tight">${generalCollectedMoney.toFixed(2)}</span>
                          <span className="text-[11px] text-slate-500 font-semibold block">{paidGeneralList.length} Settled Invoices</span>
                        </div>
                        <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200/80 flex items-center justify-center shadow-xs">
                          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        </div>
                      </div>

                      <div className="bg-white p-5 rounded-3xl border border-amber-200 bg-amber-50/30 shadow-sm hover:shadow-md transition-shadow flex items-center justify-between">
                        <div className="space-y-1">
                          <span className="text-[11px] text-amber-800/80 font-extrabold uppercase tracking-wider block">Pending General Payments</span>
                          <span className="text-2xl font-black text-[#B76E00] tracking-tight">${generalPendingMoney.toFixed(2)}</span>
                          <span className="text-[11px] text-amber-700 font-bold block">{unpaidGeneralList.length} Unpaid Patients</span>
                        </div>
                        <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center shadow-xs">
                          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        </div>
                      </div>

                      <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex items-center justify-between">
                        <div className="space-y-1">
                          <span className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wider block">Total General Invoices</span>
                          <span className="text-2xl font-black text-slate-900 tracking-tight">{generalPaymentsMaster.length} Records</span>
                          <span className="text-[11px] text-slate-500 font-semibold block">Consultations &amp; Registrations</span>
                        </div>
                        <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200/80 flex items-center justify-center shadow-xs">
                          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                        </div>
                      </div>
                    </div>

                    {/* General Invoices Management Table Card */}
                    <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 shadow-sm space-y-4 text-slate-900">
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                        {/* Search */}
                        <div className="relative w-full sm:w-80">
                          <input
                            value={paymentsSearchQuery}
                            onChange={e => {
                              setPaymentsSearchQuery(e.target.value)
                              setPaymentsCurrentPage(1)
                            }}
                            type="text"
                            placeholder="Search patient, invoice #, doctor, department..."
                            className="w-full px-3.5 py-2 pl-9 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-[#0D4ED8] focus:bg-white focus:outline-none font-medium"
                          />
                          <svg className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                          </svg>
                        </div>

                        {/* Sub-Filters */}
                        <div className="flex items-center gap-1.5 overflow-x-auto py-1">
                          <button
                            onClick={() => {
                              setGeneralSubFilter('ALL')
                              setPaymentsCurrentPage(1)
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs transition-all border cursor-pointer shrink-0 ${generalSubFilter === 'ALL' ? 'bg-[#0a192f] text-white font-bold shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium'
                              }`}
                          >
                            All General Invoices ({generalPaymentsMaster.length})
                          </button>

                          <button
                            onClick={() => {
                              setGeneralSubFilter('UNPAID')
                              setPaymentsCurrentPage(1)
                            }}
                            className={`px-3.5 py-1.5 rounded-xl text-xs transition-all border cursor-pointer shrink-0 font-bold flex items-center gap-1.5 ${generalSubFilter === 'UNPAID'
                                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                                : 'bg-amber-50 text-amber-900 hover:bg-amber-100 border-amber-200'
                              }`}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            <span>General Payment: Unpaid</span>
                            <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-white text-[10px]">
                              {unpaidGeneralList.length}
                            </span>
                          </button>

                          <button
                            onClick={() => {
                              setGeneralSubFilter('PAID')
                              setPaymentsCurrentPage(1)
                            }}
                            className={`px-3.5 py-1.5 rounded-xl text-xs transition-all border cursor-pointer shrink-0 font-bold flex items-center gap-1.5 ${generalSubFilter === 'PAID'
                                ? 'bg-[#388E3C] text-white border-[#388E3C] shadow-sm'
                                : 'bg-emerald-50 text-emerald-900 hover:bg-emerald-100 border-emerald-200'
                              }`}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                            </svg>
                            <span>General Payment: Paid</span>
                            <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-white text-[10px]">
                              {paidGeneralList.length}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Table */}
                      <div className="overflow-x-auto scrollbar-thin">
                        <table className="w-full text-left text-xs min-w-[700px]">
                          <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase text-[10px] sm:text-[11px] tracking-wider">
                            <tr>
                              <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap w-16 sm:w-24">Receipt #</th>
                              <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Patient Name &amp; ID</th>
                              <th className="hidden md:table-cell py-2.5 px-4 whitespace-nowrap">Doctor &amp; Department</th>
                              <th className="hidden md:table-cell py-2.5 px-4 whitespace-nowrap">Services &amp; Meds Summary</th>
                              <th className="hidden md:table-cell py-2.5 px-4 whitespace-nowrap">Total Money</th>
                              <th className="hidden md:table-cell py-2.5 px-4 whitespace-nowrap">Method</th>
                              <th className="hidden md:table-cell py-2.5 px-4 whitespace-nowrap">General Status</th>
                              <th className="py-2.5 px-2.5 sm:px-4 text-right sm:text-center whitespace-nowrap">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium">
                            {paginatedGeneralList.map(p => {
                              const isPaid = p.status === 'Paid' || p.status === 'Completed'
                              return (
                                <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="py-2 sm:py-3 px-2.5 sm:px-4 font-mono font-bold text-blue-700 text-[11px] sm:text-xs">
                                    #{p.invoice_no || p.invoiceNo || `INV-NH${String(p.id).padStart(4, '0')}`}
                                  </td>
                                  <td className="py-2 sm:py-3 px-2.5 sm:px-4">
                                    <div className="font-bold text-slate-900 text-[12px] sm:text-[13px] md:text-sm line-clamp-2 leading-tight">{p.patient_name || p.patientName}</div>
                                    <div className="font-mono text-[10px] sm:text-[11px] text-[#1E88E5] font-bold mt-0.5 truncate max-w-[120px] sm:max-w-none">{p.patient_id || p.patientId || 'NH-0001'}</div>
                                  </td>
                                  <td className="hidden md:table-cell py-3.5 px-4">
                                    <div className="font-bold text-slate-800">{p.doctor_name || p.doctorName || 'Attending Doctor'}</div>
                                    <div className="text-[10px] text-slate-500 font-semibold">{p.department || 'General'}</div>
                                  </td>
                                  <td className="hidden md:table-cell py-3.5 px-4 text-slate-700 max-w-xs truncate">
                                    {p.services_summary || p.servicesSummary || 'Completed Consultation & Visit'}
                                  </td>
                                  <td className="hidden md:table-cell py-3.5 px-4 font-black text-sm">
                                    {Number(p.amount || 0) < 0 ? (
                                      <span className="text-rose-600 font-black">
                                        -${Math.abs(Number(p.amount || 0)).toFixed(2)}
                                      </span>
                                    ) : (
                                      <span className="text-slate-900 font-black">
                                        ${Number(p.amount || 0).toFixed(2)}
                                      </span>
                                    )}
                                  </td>
                                  <td className="hidden md:table-cell py-3.5 px-4">
                                    <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold">
                                      {p.payment_method || p.method || 'Cash'}
                                    </span>
                                  </td>
                                  <td className="hidden md:table-cell py-3.5 px-4">
                                    {Number(p.amount || 0) < 0 ? (
                                      <span className="px-2.5 py-1 rounded-full bg-rose-100 border border-rose-300 text-rose-800 font-black text-[11px] inline-flex items-center gap-1">
                                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M3 10h10a5 5 0 015 5v2m0 0l-4-4m4 4l4-4" />
                                        </svg>
                                        <span>Refund Processed</span>
                                      </span>
                                    ) : isPaid ? (
                                      <span className="px-2.5 py-1 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 font-black text-[11px] inline-flex items-center gap-1">
                                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                                        </svg>
                                        <span>General Payment: Paid</span>
                                      </span>
                                    ) : (
                                      <span className="px-2.5 py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-900 font-black text-[11px] inline-flex items-center gap-1 animate-pulse">
                                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                        </svg>
                                        <span>General Payment: Unpaid</span>
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 sm:py-3 px-2.5 sm:px-4 text-right sm:text-center whitespace-nowrap">
                                    <div className="flex items-center justify-end sm:justify-center gap-1 sm:gap-1.5">
                                      {!isPaid && (
                                        <button
                                          onClick={() => handleQuickApproveGeneralPayment(p)}
                                          className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition-colors flex items-center gap-1 shadow-sm cursor-pointer whitespace-nowrap"
                                          title="1-Click Approve and Collect General Payment"
                                        >
                                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                                          </svg>
                                          <span>Collect</span>
                                        </button>
                                      )}
                                      <button
                                        onClick={() => openViewInvoiceModal(p)}
                                        className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg bg-[#1E88E5]/10 hover:bg-[#1E88E5]/20 text-[#1E88E5] border border-[#1E88E5]/30 font-bold text-[11px] transition-colors flex items-center gap-1 cursor-pointer"
                                        title="View Official Invoice / Receipt"
                                      >
                                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                        </svg>
                                        <span>View</span>
                                      </button>
                                      <button
                                        onClick={() => openEditPaymentModal(p)}
                                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 cursor-pointer"
                                        title="Edit Payment"
                                        aria-label="Edit Payment"
                                      >
                                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                                        </svg>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              )
                            })}

                            {paginatedGeneralList.length === 0 && (
                              <tr>
                                <td colSpan={8} className="text-center py-10 text-slate-400 italic">
                                  No general payment records found matching criteria.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* CATEGORY 3: MASTER FINANCIAL LEDGER */}
                {paymentCategory === 'ALL' && (
                  <div className="space-y-5">
                    {/* Master Metrics (3 Cards) */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex items-center justify-between">
                        <div className="space-y-1">
                          <span className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wider block">Total Hospital Revenue Today</span>
                          <span className="text-2xl font-extrabold text-[#388E3C] tracking-tight">${totalMoneyCollectedToday.toFixed(2)}</span>
                          <span className="text-[11px] text-slate-500 font-semibold block">{masterFinancialLedgerList.filter(p => p.status === 'Paid' || p.status === 'Completed').length} Cleared Invoices</span>
                        </div>
                        <div className="w-12 h-12 rounded-2xl bg-[#388E3C]/10 text-[#388E3C] border border-[#388E3C]/20 flex items-center justify-center shadow-xs">
                          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        </div>
                      </div>

                      <div className="bg-white p-5 rounded-3xl border border-amber-200 bg-amber-50/30 shadow-sm hover:shadow-md transition-shadow flex items-center justify-between">
                        <div className="space-y-1">
                          <span className="text-[11px] text-amber-800/80 font-extrabold uppercase tracking-wider block">Total Pending Money</span>
                          <span className="text-2xl font-extrabold text-[#FFA000] tracking-tight">${totalPendingMoney.toFixed(2)}</span>
                          <span className="text-[11px] text-amber-700 font-bold block">
                            {totalPendingCount > 0 ? `${totalPendingCount} Awaiting Payment` : 'All Accounts Settled'}
                          </span>
                        </div>
                        <div className="w-12 h-12 rounded-2xl bg-[#FFA000]/10 text-[#FFA000] border border-[#FFA000]/20 flex items-center justify-center shadow-xs">
                          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        </div>
                      </div>

                      <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex items-center justify-between">
                        <div className="space-y-1">
                          <span className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wider block">Total Transactions</span>
                          <span className="text-2xl font-extrabold text-slate-900 tracking-tight">{filteredPaymentsList.length} Records</span>
                          <span className="text-[11px] text-slate-500 font-semibold block">All Departments</span>
                        </div>
                        <div className="w-12 h-12 rounded-2xl bg-[#7B1FA2]/10 text-[#7B1FA2] border border-[#7B1FA2]/20 flex items-center justify-center shadow-xs">
                          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                        </div>
                      </div>
                    </div>

                    {/* Master Table */}
                    <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 shadow-sm space-y-4 text-slate-900">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                          <span>Master Billing &amp; Payment Ledger</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#7B1FA2]/10 text-[#7B1FA2] border border-[#7B1FA2]/20 font-bold">All Departments</span>
                        </h3>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase text-[10px] sm:text-[11px] tracking-wider">
                            <tr>
                              <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap w-16 sm:w-24">Receipt #</th>
                              <th className="py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Patient Name &amp; ID</th>
                              <th className="hidden md:table-cell py-2.5 px-4 whitespace-nowrap">Doctor &amp; Department</th>
                              <th className="hidden md:table-cell py-2.5 px-4 whitespace-nowrap">Services Summary</th>
                              <th className="hidden md:table-cell py-2.5 px-4 whitespace-nowrap">Total Money</th>
                              <th className="hidden md:table-cell py-2.5 px-4 whitespace-nowrap">Method</th>
                              <th className="hidden md:table-cell py-2.5 px-4 whitespace-nowrap">Status</th>
                              <th className="py-2.5 px-2.5 sm:px-4 text-right sm:text-center whitespace-nowrap">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium">
                            {paginatedPayments.map(p => (
                              <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                                <td className="py-2 sm:py-3 px-2.5 sm:px-4 font-mono font-bold text-[#7B1FA2] text-[11px] sm:text-xs">
                                  #{p.invoice_no || p.invoiceNo || `INV-NH${String(p.id).padStart(4, '0')}`}
                                </td>
                                <td className="py-2 sm:py-3 px-2.5 sm:px-4">
                                  <div className="font-bold text-slate-900 text-[12px] sm:text-[13px] md:text-sm line-clamp-2 leading-tight">{p.patient_name || p.patientName}</div>
                                  <div className="font-mono text-[10px] sm:text-[11px] text-[#1E88E5] font-bold mt-0.5 truncate max-w-[120px] sm:max-w-none">{p.patient_id || p.patientId || 'NH-0001'}</div>
                                </td>
                                <td className="hidden md:table-cell py-3.5 px-4">
                                  <div className="font-bold text-slate-800">{p.doctor_name || p.doctorName || 'Attending Doctor'}</div>
                                  <div className="text-[10px] text-slate-500 font-semibold">{p.department || 'General'}</div>
                                </td>
                                <td className="hidden md:table-cell py-3.5 px-4 text-slate-700 max-w-xs truncate">
                                  {p.services_summary || p.servicesSummary || 'Completed Consultation & Visit'}
                                </td>
                                <td className="hidden md:table-cell py-3.5 px-4 font-bold text-slate-700">
                                  {Number(p.amount || 0) < 0 ? (
                                    <span className="font-black text-rose-600 text-sm">
                                      -${Math.abs(Number(p.amount || 0)).toFixed(2)}
                                    </span>
                                  ) : (
                                    <span className="font-extrabold text-slate-900 text-sm">
                                      ${Number(p.amount || 0).toFixed(2)}
                                    </span>
                                  )}
                                </td>
                                <td className="hidden md:table-cell py-3.5 px-4 font-bold text-slate-700">
                                  <span className="px-2 py-0.5 rounded-lg border text-[11px] bg-slate-100 text-slate-700 border-slate-200">
                                    {p.payment_method || p.method || 'Cash'}
                                  </span>
                                </td>
                                <td className="hidden md:table-cell py-3.5 px-4">
                                  {Number(p.amount || 0) < 0 ? (
                                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                      Refund
                                    </span>
                                  ) : (
                                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${p.status === 'Paid' || p.status === 'Completed'
                                        ? 'bg-[#388E3C]/15 text-[#2E7D32] border border-[#388E3C]/30'
                                        : 'bg-[#FFA000]/15 text-[#B76E00] border border-[#FFA000]/30'
                                      }`}>
                                      {p.status || 'Paid'}
                                    </span>
                                  )}
                                </td>
                                <td className="py-3.5 px-4 text-center">
                                  <div className="flex items-center justify-center gap-1.5">
                                    {(p as any).isDiagnosticPending ? (
                                      <button
                                        onClick={() => openUnifiedDiagnosticPaymentModal((p as any).diagnosticOrder.patient_id, (p as any).diagnosticOrder.id, (p as any).diagnosticOrder.department, 'APPROVE')}
                                        className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs transition-colors flex items-center gap-1 cursor-pointer shadow-xs"
                                      >
                                        <span>💳</span>
                                        <span>Collect Fee</span>
                                      </button>
                                    ) : (
                                      <>
                                        <button
                                          onClick={() => openViewInvoiceModal(p)}
                                          className="px-2.5 py-1 rounded-lg bg-[#1E88E5]/10 hover:bg-[#1E88E5]/20 text-[#1E88E5] border border-[#1E88E5]/30 font-bold text-xs transition-colors flex items-center gap-1 cursor-pointer"
                                        >
                                          <span>👁️</span>
                                          <span>View</span>
                                        </button>
                                        <button
                                          onClick={() => openEditPaymentModal(p)}
                                          className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 cursor-pointer"
                                        >
                                          ✏️
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* Universal Pagination Footer */}
                {paymentsTotalPages > 1 && (
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 bg-white rounded-2xl border border-slate-200 text-xs text-slate-500 font-medium">
                    <div>
                      Showing page <span className="font-bold text-slate-900">{paymentsCurrentPage}</span> of <span className="font-bold text-slate-900">{paymentsTotalPages}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setPaymentsCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={paymentsCurrentPage === 1}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-semibold transition-colors border border-slate-200 cursor-pointer"
                      >
                        Previous
                      </button>
                      <button
                        onClick={() => setPaymentsCurrentPage(prev => Math.min(paymentsTotalPages, prev + 1))}
                        disabled={paymentsCurrentPage === paymentsTotalPages}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-semibold transition-colors border border-slate-200 cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* REPORTS TAB */}
            {activeTab === 'reports' && (
              <ReceptionReportsHub
                patients={patients}
                appointments={appointments}
                queueVisits={queueVisits}
                payments={payments}
                doctors={availableDoctors}
                currentStaffName={userName}
                onRefresh={silentSyncData}
                onOpenPatientView={(pat) => {
                  setSelectedPatientForView(pat)
                  openModal('view_patient')
                }}
              />
            )}

            {/* NOTICES TAB */}
            {activeTab === 'notices' && (
              <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <h3 className="text-base font-bold text-slate-900">Hospital Notice Board</h3>
                  <button
                    onClick={() => openModal('notice')}
                    className="px-4 py-2 rounded-xl bg-[#00ACC1] hover:bg-[#00838F] text-white font-bold text-xs shadow-md"
                  >
                    + Add Notice
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {notices.map(n => (
                    <div key={n.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#1E88E5]/10 text-[#1E88E5]">
                          {n.type || 'General'}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">{String(n.createdAt || n.created_at || n.date_stamp || '2026-08-23').slice(0, 10)}</span>
                      </div>
                      <h4 className="font-bold text-slate-900 text-sm">{n.title}</h4>
                      <p className="text-xs text-slate-600">{n.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* HOSPITAL-WIDE MESSAGING SYSTEM */}
            {activeTab === 'messages' && (
              <div className="space-y-4">
                <HospitalMessagingDashboard
                  portalRole="RECEPTIONIST"
                  portalDepartment="Reception"
                />
              </div>
            )}

            {/* SETTINGS TAB: USER PROFILE & SECURITY CENTER */}
            {activeTab === 'settings' && (
              <div className="space-y-6">
                {/* User Profile & Security Center Card */}
                <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-6">
                    <div className="flex items-center gap-4">
                      <div className="relative">
                        <UserAvatar
                          name={userName}
                          src={userAvatar}
                          role="RECEPTIONIST"
                          size="xl"
                          className="ring-4 ring-sky-500/20 shadow-lg"
                        />
                        <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">{userName}</h2>
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white uppercase tracking-wider">
                            RECEPTIONIST
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 font-medium mt-1">
                          {user?.email || 'reception@hospital.com'} • {user?.department || 'Front Desk & Admissions'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        onClick={() => {
                          setProfileModalTab('profile')
                          setShowProfileModal(true)
                        }}
                        className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-500 hover:to-blue-600 text-white font-bold text-xs shadow-md shadow-sky-900/20 transition-all flex items-center gap-2 cursor-pointer active:scale-[0.98]"
                      >
                        <Camera className="w-4 h-4" />
                        <span>Change Profile Picture</span>
                      </button>
                      <button
                        onClick={() => {
                          setProfileModalTab('password')
                          setShowProfileModal(true)
                        }}
                        className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs border border-slate-300 transition-all flex items-center gap-2 cursor-pointer active:scale-[0.98]"
                      >
                        <KeyRound className="w-4 h-4 text-amber-600" />
                        <span>Change Password</span>
                      </button>
                    </div>
                  </div>

                  {/* Verified Identity Records Grid */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11.5px] font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <Shield className="w-4 h-4 text-slate-500" />
                        <span>Official Staff Identity & Verified Access</span>
                      </span>
                      <span className="px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-slate-100 text-slate-600 border border-slate-200 flex items-center gap-1.5">
                        <span>🔒 Locked by Admin for Security</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">Full Legal Name</span>
                        <span className="font-extrabold text-slate-900 text-sm">{userName}</span>
                      </div>
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">Official Hospital Email</span>
                        <span className="font-extrabold text-slate-900 text-sm truncate block">{user?.email || 'reception@hospital.com'}</span>
                      </div>
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">Department & Access Role</span>
                        <span className="font-extrabold text-sky-700 text-sm">Reception & Front Desk</span>
                      </div>
                    </div>
                  </div>

                  {/* Security Advice Notice */}
                  <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200 text-sky-950 flex items-start gap-3">
                    <Shield className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
                    <div className="text-xs space-y-1">
                      <p className="font-bold">Staff Account Security Policy</p>
                      <p className="text-sky-800/90 leading-relaxed">
                        To protect confidential medical records and front-desk financial receipts, staff contact credentials are maintained exclusively by Hospital Human Resources and IT Administrators. Staff can upload their profile photo and update their password at any time.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* DEFAULT DASHBOARD VIEW */}
            {activeTab === 'dashboard' && (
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
                            maskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.3) 20%, rgba(0,0,0,0.95) 60%)',
                            WebkitMaskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.3) 20%, rgba(0,0,0,0.95) 60%)'
                          }}
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-[#061B3A]/15 via-transparent to-[#F50078]/10"
                        />
                      </div>
                    </>
                  }
                  className="reception-animate-enter rounded-2xl sm:rounded-3xl p-5 sm:p-7 lg:p-8 text-[#061B3A]"
                >
                  <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5 pl-2">
                    <div className="space-y-2.5 max-w-xl">
                      <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-extrabold bg-[#061B3A] text-white shadow-sm ring-1 ring-[#F50078]/35">
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F50078] opacity-80" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#F50078]" />
                        </span>
                        <span>Reception Desk Active</span>
                      </div>
                      <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-[#061B3A] flex items-center gap-2 flex-wrap leading-tight">
                        <span>
                          Welcome back,{' '}
                          <span className="bg-gradient-to-r from-[#F50078] via-[#FF2A92] to-[#C80062] bg-clip-text text-transparent font-black">
                            {userName}!
                          </span>
                        </span>
                        <span className="text-[#F50078] text-xl sm:text-2xl select-none">✦</span>
                      </h2>
                      <p className="text-[#061B3A]/70 text-xs sm:text-sm leading-relaxed font-medium max-w-xl">
                        All patient registrations, doctor appointments, token queue, and payment collections are saved directly in real time.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <AdminMagneticButton
                        type="button"
                        strength={0.22}
                        maxOffset={6}
                        onClick={() => setActiveTab('patient_reg')}
                        className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F50078] to-[#FF2A92] hover:brightness-110 text-white font-extrabold text-xs shadow-[0_8px_22px_rgba(245,0,120,0.35)] border border-white/25 cursor-pointer"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>Register Patient</span>
                      </AdminMagneticButton>
                      <AdminMagneticButton
                        type="button"
                        strength={0.22}
                        maxOffset={6}
                        onClick={() => setActiveTab('inpatients')}
                        className="px-4 py-2.5 rounded-xl bg-[#061B3A] hover:bg-[#0D2D5E] text-white font-extrabold text-xs shadow-[0_8px_22px_rgba(6,27,58,0.3)] border border-white/15 cursor-pointer"
                      >
                        <BedDouble className="w-4 h-4 text-[#FF5CAA]" />
                        <span>Wards &amp; Beds</span>
                      </AdminMagneticButton>
                      <AdminMagneticButton
                        type="button"
                        strength={0.22}
                        maxOffset={6}
                        onClick={() => openModal('appointment')}
                        className="px-4 py-2.5 rounded-xl bg-white/95 hover:bg-[#FFF0F7] text-[#061B3A] font-extrabold text-xs border border-[#061B3A]/15 hover:border-[#F50078]/40 shadow-sm cursor-pointer"
                      >
                        <Calendar className="w-4 h-4 text-[#F50078]" />
                        <span>Book Appointment</span>
                      </AdminMagneticButton>
                    </div>
                  </div>
                </AdminSpotlightCard>

                {/* 1. Metric Cards (5 Alternating Deep Navy #061B3A & Hot Pink #F50078 Cards) */}
                <section className="reception-animate-enter reception-delay-1 grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
                  {/* Metric Card 1: PATIENTS TODAY — Deep Navy */}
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
                        <span className="text-[10px] sm:text-[10.5px] font-extrabold text-white/80 uppercase tracking-[0.12em] truncate">
                          PATIENTS TODAY
                        </span>
                        <div className="w-9 h-9 rounded-full bg-white/15 backdrop-blur-md text-white border border-white/25 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:bg-[#F50078] group-hover:border-[#F50078] transition-all duration-300">
                          <Users className="w-4 h-4 text-white" />
                        </div>
                      </div>
                      <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight leading-none">
                        {patients.length}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 mt-3">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-white border border-[#F50078]/50">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F50078] animate-pulse shrink-0" />
                        <span>Total Registered</span>
                      </span>
                    </div>
                  </AdminSpotlightCard>

                  {/* Metric Card 2: APPOINTMENTS — Hot Pink */}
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
                        <span className="text-[10px] sm:text-[10.5px] font-extrabold text-white/90 uppercase tracking-[0.12em] truncate">
                          APPOINTMENTS
                        </span>
                        <div className="w-9 h-9 rounded-full bg-white/20 backdrop-blur-md text-white border border-white/30 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:bg-[#061B3A] transition-all duration-300">
                          <Calendar className="w-4 h-4 text-white" />
                        </div>
                      </div>
                      <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight leading-none">
                        {appointments.length}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 mt-3">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#061B3A]/35 text-white border border-white/25">
                        <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                        <span>Total Scheduled</span>
                      </span>
                    </div>
                  </AdminSpotlightCard>

                  {/* Metric Card 3: WAITING NOW — Deep Navy */}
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
                          <rect x="64" y="34" width="6" height="26" rx="3" fill="white" />
                          <rect x="76" y="24" width="6" height="36" rx="3" fill="white" />
                          <rect x="88" y="14" width="6" height="46" rx="3" fill="white" />
                        </svg>
                      </div>
                    }
                    className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 group min-h-[146px]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className="text-[10px] sm:text-[10.5px] font-extrabold text-white/80 uppercase tracking-[0.12em] truncate">
                          WAITING NOW
                        </span>
                        <div className="w-9 h-9 rounded-full bg-white/15 backdrop-blur-md text-white border border-white/25 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:bg-[#F50078] group-hover:border-[#F50078] transition-all duration-300">
                          <Clock className="w-4 h-4 text-white" />
                        </div>
                      </div>
                      <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight leading-none">
                        {waitingQueue.length}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 mt-3">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-white border border-[#F50078]/50">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F50078] animate-pulse shrink-0" />
                        <span>Active Queue</span>
                      </span>
                    </div>
                  </AdminSpotlightCard>

                  {/* Metric Card 4: COMPLETED — Hot Pink */}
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
                        <span className="text-[10px] sm:text-[10.5px] font-extrabold text-white/90 uppercase tracking-[0.12em] truncate">
                          COMPLETED
                        </span>
                        <div className="w-9 h-9 rounded-full bg-white/20 backdrop-blur-md text-white border border-white/30 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:bg-[#061B3A] transition-all duration-300">
                          <CheckCircle2 className="w-4 h-4 text-white" />
                        </div>
                      </div>
                      <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight leading-none">
                        {completedCount}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 mt-3">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#061B3A]/35 text-white border border-white/25">
                        <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                        <span>Today Completed</span>
                      </span>
                    </div>
                  </AdminSpotlightCard>

                  {/* Metric Card 5: TODAY'S REVENUE — Deep Navy */}
                  <AdminSpotlightCard
                    variant="navy"
                    style={{
                      background: 'linear-gradient(145deg, #061B3A 0%, #0D2D5E 58%, #041229 100%)',
                      border: '1px solid rgba(255, 255, 255, 0.14)',
                      boxShadow: '0 16px 36px -12px rgba(6, 27, 58, 0.42)'
                    }}
                    backdrop={
                      <div className="absolute right-0 bottom-0 opacity-20 pointer-events-none z-0">
                        <svg width="120" height="60" viewBox="0 0 120 60" fill="none">
                          <path d="M0 46 Q 30 50, 60 28 T 100 10 L 120 14 L 120 60 L 0 60 Z" fill="#F50078" />
                        </svg>
                      </div>
                    }
                    className="col-span-2 lg:col-span-1 rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white hover:-translate-y-1 group min-h-[146px]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className="text-[10px] sm:text-[10.5px] font-extrabold text-white/80 uppercase tracking-[0.12em] truncate">
                          TODAY&apos;S REVENUE
                        </span>
                        <div className="w-9 h-9 rounded-full bg-[#F50078]/25 backdrop-blur-md text-white border border-[#F50078]/50 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:bg-[#F50078] transition-all duration-300">
                          <DollarSign className="w-4 h-4 text-white" />
                        </div>
                      </div>
                      <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight leading-none">
                        ${totalCollection.toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 mt-3">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F50078] text-white shadow-xs">
                        <span>Total Collected</span>
                      </span>
                    </div>
                  </AdminSpotlightCard>
                </section>

                {/* 2. Quick Desk Actions */}
                <section className="reception-animate-enter reception-delay-2 space-y-4">
                  <AdminTitleCard
                    title="Quick Desk Actions"
                    subtitle="Perform common reception tasks in one click"
                    compact
                  />

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
                    {[
                      { label: 'New Patient', sub: 'Register Patient', Icon: UserPlus, accent: 'navy' as const, onClick: () => openModal('patient') },
                      { label: 'New Appointment', sub: 'Book Appointment', Icon: Calendar, accent: 'pink' as const, onClick: () => openModal('appointment') },
                      { label: 'Manage Queue', sub: 'View / Call Patients', Icon: Layers, accent: 'navy' as const, onClick: () => scrollToSection('queue-section') },
                      { label: 'Receive Payment', sub: 'Collect Payment', Icon: CreditCard, accent: 'pink' as const, onClick: () => openModal('payment') },
                      { label: 'Daily Report', sub: 'View Reports', Icon: FileText, accent: 'navy' as const, onClick: () => openModal('report') },
                      { label: 'Notice Board', sub: 'Add / View Notice', Icon: Bell, accent: 'pink' as const, onClick: () => openModal('notice') }
                    ].map(action => {
                      const ActionIcon = action.Icon
                      const isPink = action.accent === 'pink'
                      return (
                        <button
                          key={action.label}
                          type="button"
                          onClick={action.onClick}
                          className="bg-white p-4 rounded-2xl border border-[#061B3A]/10 hover:border-[#F50078]/50 hover:bg-[#FFF0F7]/45 text-left transition-all duration-200 group flex flex-col justify-between space-y-3 shadow-xs hover:shadow-[0_12px_28px_-10px_rgba(6,27,58,0.16)] hover:-translate-y-0.5 cursor-pointer"
                        >
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 group-hover:scale-110 shadow-xs ${
                            isPink
                              ? 'bg-[#F50078] text-white group-hover:bg-[#061B3A]'
                              : 'bg-[#061B3A] text-white group-hover:bg-[#F50078]'
                          }`}>
                            <ActionIcon className="w-4 h-4" />
                          </div>
                          <div className="flex items-end justify-between gap-1">
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-[#061B3A] group-hover:text-[#F50078] transition-colors truncate">
                                {action.label}
                              </div>
                              <div className="text-[10px] text-[#061B3A]/55 font-semibold mt-0.5 truncate">
                                {action.sub}
                              </div>
                            </div>
                            <div className="w-7 h-7 rounded-full bg-[#F5F7FC] text-[#061B3A] flex items-center justify-center text-xs font-black group-hover:bg-[#F50078] group-hover:text-white transition-colors shrink-0">
                              →
                            </div>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </section>

                {/* 2.6 Patients Directory Section - FULL SCREEN WIDTH TABLE */}
                <AdminSpotlightCard
                  variant="white"
                  className="reception-animate-enter reception-delay-3 bg-white rounded-2xl sm:rounded-3xl border border-[#061B3A]/10 p-5 sm:p-6 space-y-5"
                >
                  <div id="patients-directory-section">
                    <AdminTitleCard
                      title="Patients Directory"
                      subtitle="Full database of registered hospital patients • Showing 10 per page"
                      compact
                      badge={
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/30">
                          {patients.length} Patients
                        </span>
                      }
                      actions={
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <div className="relative w-full sm:w-64">
                            <input
                              value={directorySearch}
                              onChange={e => {
                                setDirectorySearch(e.target.value)
                                setOverviewDirPage(1)
                                setDirCurrentPage(1)
                              }}
                              type="text"
                              placeholder="Search NH ID, Name, Phone..."
                              className="w-full px-3.5 py-2 pl-9 bg-[#F5F7FC] rounded-xl text-xs text-[#061B3A] placeholder-[#061B3A]/45 focus:bg-white focus:outline-none font-semibold"
                            />
                            <Search className="w-4 h-4 text-[#061B3A]/45 absolute left-3 top-2.5 pointer-events-none" />
                          </div>

                          <AdminMagneticButton
                            type="button"
                            strength={0.2}
                            maxOffset={5}
                            onClick={() => setActiveTab('appointment')}
                            className="px-3.5 py-2 rounded-xl bg-[#061B3A] hover:bg-[#F50078] text-xs text-white font-extrabold shrink-0 transition-colors cursor-pointer"
                          >
                            View All Patients →
                          </AdminMagneticButton>
                        </div>
                      }
                    />
                  </div>

                  <div className="overflow-x-auto rounded-2xl border border-[#061B3A]/10 bg-white shadow-xs reception-light-scroll">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#061B3A] text-white font-extrabold uppercase tracking-wider text-[10px] sm:text-[11px]">
                        <tr>
                          <th className="py-3.5 px-4 whitespace-nowrap">Patient ID</th>
                          <th className="py-3.5 px-4 min-w-[160px]">Patient Name</th>
                          <th className="py-3.5 px-4 whitespace-nowrap">Contact</th>
                          <th className="py-3.5 px-4 whitespace-nowrap">Blood / Sex / Age</th>
                          <th className="py-3.5 px-4 text-center whitespace-nowrap w-48">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#061B3A]/10 font-medium">
                        {paginatedOverviewPatients.map(p => (
                          <tr key={p.id} className="hover:bg-[#FFF0F7]/55 transition-colors">
                            <td className="py-3 px-4 font-mono font-extrabold text-[#F50078] whitespace-nowrap">
                              <span className="px-2.5 py-1 rounded-lg bg-[#FFF0F7] border border-[#F50078]/25 text-xs font-mono whitespace-nowrap inline-flex items-center tracking-tight">
                                {p.patient_id || p.patientId || formatShortPatientId(p.patient_id, p.id)}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-extrabold text-[#061B3A] text-sm">{p.full_name || p.name || 'Patient'}</div>
                              {p.address && <div className="text-xs text-[#061B3A]/60 mt-0.5">📍 {p.address}</div>}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              {p.phone && p.phone !== 'N/A' ? (
                                <span className="text-[#061B3A] font-mono text-xs font-bold">{p.phone}</span>
                              ) : (
                                <span className="text-[#061B3A]/40 italic text-xs">No phone</span>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/25">
                                  🩸 {p.bloodGroup || 'Unknown'}
                                </span>
                                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#061B3A]/5 text-[#061B3A] border border-[#061B3A]/10">
                                  {p.gender}
                                </span>
                                {(p.age_display || p.age !== null && p.age !== undefined) && <span className="text-xs font-bold text-[#061B3A]/70">{p.age_display || (p.age === 0 ? '<1y' : `${p.age}y`)}</span>}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              <div className="flex items-center justify-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => addPatientToQueue(p)}
                                  title="Add Patient to Waiting Queue"
                                  className="px-3 py-1.5 rounded-xl bg-[#061B3A] hover:bg-[#0D2D5E] text-white font-extrabold text-xs transition-all flex items-center gap-1 cursor-pointer shadow-xs"
                                >
                                  <span>Queue</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => bookAppointmentForPatient(p)}
                                  title="Book Appointment"
                                  className="px-3 py-1.5 rounded-xl bg-[#F50078] hover:bg-[#D10066] text-white font-extrabold text-xs transition-all flex items-center gap-1 cursor-pointer shadow-xs"
                                >
                                  <span>Book</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => printPatientCard(p)}
                                  title="Print Patient Registration Card"
                                  className="px-3 py-1.5 rounded-xl bg-[#F5F7FC] hover:bg-[#061B3A] text-[#061B3A] hover:text-white border border-[#061B3A]/15 font-extrabold text-xs transition-all flex items-center gap-1 cursor-pointer"
                                >
                                  <span>Print</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {paginatedOverviewPatients.length === 0 && (
                          <tr>
                            <td colSpan={5} className="text-center py-12 text-[#061B3A]/45 font-medium">
                              No patients registered match your search.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination Bar */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 mt-1 border-t border-[#061B3A]/10 text-xs">
                    <div className="text-[#061B3A]/65 font-medium">
                      Showing <span className="font-extrabold text-[#061B3A]">{filteredDirectoryPatients.length === 0 ? 0 : (overviewDirPage - 1) * overviewDirPageSize + 1}</span> to <span className="font-extrabold text-[#061B3A]">{Math.min(overviewDirPage * overviewDirPageSize, filteredDirectoryPatients.length)}</span> of <span className="font-black text-[#F50078]">{filteredDirectoryPatients.length}</span> Patients
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setOverviewDirPage(prev => Math.max(1, prev - 1))}
                        disabled={overviewDirPage <= 1}
                        className="px-3 py-1.5 rounded-xl border border-[#061B3A]/15 bg-white text-[#061B3A] font-bold text-xs hover:bg-[#FFF0F7] hover:border-[#F50078]/40 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                      >
                        ‹ Prev
                      </button>

                      <div className="flex items-center gap-1">
                        {Array.from({ length: overviewDirTotalPages }, (_, i) => i + 1)
                          .filter(page => page === 1 || page === overviewDirTotalPages || Math.abs(page - overviewDirPage) <= 1)
                          .map((page, idx, arr) => {
                            const prevPage = arr[idx - 1]
                            return (
                              <React.Fragment key={page}>
                                {prevPage && page - prevPage > 1 && (
                                  <span className="px-1 text-[#061B3A]/40 text-xs select-none">...</span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setOverviewDirPage(page)}
                                  className={`w-8 h-8 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                                    overviewDirPage === page
                                      ? 'bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white shadow-sm shadow-[#F50078]/35'
                                      : 'bg-white border border-[#061B3A]/15 text-[#061B3A] hover:bg-[#FFF0F7]'
                                  }`}
                                >
                                  {page}
                                </button>
                              </React.Fragment>
                            )
                          })}
                      </div>

                      <button
                        type="button"
                        onClick={() => setOverviewDirPage(prev => Math.min(overviewDirTotalPages, prev + 1))}
                        disabled={overviewDirPage >= overviewDirTotalPages}
                        className="px-3 py-1.5 rounded-xl border border-[#061B3A]/15 bg-white text-[#061B3A] font-bold text-xs hover:bg-[#FFF0F7] hover:border-[#F50078]/40 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                      >
                        Next ›
                      </button>
                    </div>
                  </div>
                </AdminSpotlightCard>

                {/* 3. Today's Waiting Queue Section */}
                <AdminSpotlightCard
                  variant="white"
                  className="reception-animate-enter reception-delay-4 bg-white rounded-2xl sm:rounded-3xl border border-[#061B3A]/10 p-5 sm:p-6 space-y-5"
                >
                  <div id="queue-section">
                    <AdminTitleCard
                      title="Today's Waiting Queue"
                      subtitle="Live patient calling & status queue synced with database"
                      compact
                      badge={
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-[#061B3A] text-white border border-[#F50078]/40">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#F50078] animate-pulse" />
                          <span>{queueCounts.waiting} Patients Waiting</span>
                        </span>
                      }
                      actions={
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <input
                            value={queueSearch}
                            onChange={e => setQueueSearch(e.target.value)}
                            type="text"
                            placeholder="Search patient, ID or token..."
                            className="px-3.5 py-2 rounded-xl bg-[#F5F7FC] text-xs text-[#061B3A] placeholder-[#061B3A]/45 focus:outline-none focus:bg-white w-full sm:w-64 font-semibold"
                          />
                          <AdminMagneticButton
                            type="button"
                            strength={0.2}
                            maxOffset={5}
                            onClick={() => setActiveTab('queue')}
                            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#061B3A] via-[#A60054] to-[#F50078] hover:brightness-110 text-xs text-white font-extrabold shrink-0 transition-all cursor-pointer shadow-xs"
                          >
                            View All Queue →
                          </AdminMagneticButton>
                        </div>
                      }
                    />
                  </div>

                  <div className="rounded-2xl border border-[#061B3A]/10 bg-white overflow-hidden shadow-xs">
                    {/* MOBILE VIEW (< md: 320px - 767px) - STRICTLY ONE SINGLE COMPACT HORIZONTAL ROW */}
                    <div className="md:hidden divide-y divide-slate-100">
                      {/* Compact Mobile Header */}
                      <div className="flex items-center justify-between px-2 py-1.5 bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        <span className="w-12 shrink-0">Token</span>
                        <span className="flex-1 min-w-0 px-1">Patient</span>
                        <span className="w-28 sm:w-36 shrink-0 px-1">Doctor</span>
                        <span className="w-14 shrink-0 text-center">Action</span>
                      </div>

                      {filteredQueueVisits.slice(0, 5).map((patient, index) => {
                        const isSigned = patient.status === 'Signed'
                        const isSigning = signingQueueId === patient.id
                        const currentDoc = pendingDoctorSelections[patient.id] !== undefined ? pendingDoctorSelections[patient.id] : (patient.doctor || patient.doctor_name || 'Unassigned')
                        const hasDocAssigned = currentDoc && currentDoc !== 'Unassigned'
                        const isPendingDocChange = pendingDoctorSelections[patient.id] && pendingDoctorSelections[patient.id] !== (patient.doctor || patient.doctor_name)
                        const isReturned = patient.visit_time === 'Returned' || patient.time === 'Returned' || patient.is_returned

                        return (
                          <div
                            key={patient.id}
                            className="flex items-center justify-between gap-1 px-2 py-2 bg-white hover:bg-slate-50/80 transition-colors"
                          >
                            {/* 1. Token / ID */}
                            <div className="w-12 shrink-0">
                              <span className="px-1.5 py-0.5 rounded bg-[#1E88E5]/10 border border-[#1E88E5]/20 font-mono font-bold text-[#1E88E5] text-[10px] sm:text-[11px] inline-block truncate max-w-full">
                                {patient.tokenNo || patient.token_no || `T-${index + 1}`}
                              </span>
                            </div>

                            {/* 2. Patient Name */}
                            <div className="flex-1 min-w-0 px-1">
                              <div className="font-bold text-slate-900 text-xs sm:text-[13px] truncate leading-tight">
                                {patient.patientName || patient.patient_name}
                              </div>
                              {isReturned && (
                                <div className="text-[9px] font-extrabold text-amber-800 leading-none mt-0.5 truncate">
                                  ↩ Ret
                                </div>
                              )}
                            </div>

                            {/* 3. Assigned Doctor (1 single line) */}
                            <div className="w-28 sm:w-36 shrink-0 px-1 min-w-0">
                              {isSigned ? (
                                <div className="truncate text-[10px] sm:text-[11px] font-bold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200">
                                  {patient.doctor || patient.doctor_name || 'Assigned'}
                                </div>
                              ) : (
                                <select
                                  value={currentDoc}
                                  onChange={(e) => {
                                    const val = e.target.value
                                    setPendingDoctorSelections(prev => ({
                                      ...prev,
                                      [patient.id]: val
                                    }))
                                  }}
                                  className="w-full px-1 py-1 rounded bg-slate-50 border border-slate-300 text-[10px] sm:text-[11px] font-bold text-slate-800 focus:ring-1 focus:ring-purple-600 focus:bg-white focus:outline-none cursor-pointer truncate shadow-2xs"
                                >
                                  <option value="Unassigned">Select Doc</option>
                                  {hospitalDoctorsList.map(doc => (
                                    <option key={doc.name} value={doc.name}>
                                      {doc.name}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>

                            {/* 4. Action Button */}
                            <div className="w-14 shrink-0 text-right">
                              {isSigned ? (
                                <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-bold text-[9px] sm:text-[10px] border border-purple-200 inline-block whitespace-nowrap">
                                  ✓ Done
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSignDoctorToQueue(patient.id)}
                                  disabled={isSigning}
                                  className={`w-full py-1 rounded font-extrabold text-[10px] sm:text-[11px] transition-all inline-flex items-center justify-center cursor-pointer whitespace-nowrap ${isPendingDocChange
                                      ? 'bg-purple-700 hover:bg-purple-800 text-white ring-1 ring-purple-400 animate-pulse'
                                      : hasDocAssigned
                                        ? 'bg-purple-600 hover:bg-purple-700 text-white'
                                        : 'bg-slate-100 hover:bg-purple-600 hover:text-white text-slate-700 border border-slate-300'
                                    }`}
                                  title="Sign Doctor"
                                >
                                  <span>{isSigning ? '...' : 'Sign'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                      {filteredQueueVisits.length === 0 && (
                        <div className="text-center py-6 text-slate-400 font-medium text-xs px-4">
                          No patients currently waiting in queue.
                        </div>
                      )}
                    </div>

                    {/* DESKTOP VIEW (>= md: 768px+) - FULL TABLE LAYOUT */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#061B3A] text-white font-extrabold uppercase tracking-wider text-[11px]">
                          <tr>
                            <th className="py-3.5 px-4 w-24 whitespace-nowrap">Token No.</th>
                            <th className="py-3.5 px-4 min-w-[150px]">Patient Name</th>
                            <th className="py-3.5 px-4 min-w-[200px]">Assigned Doctor</th>
                            <th className="py-3.5 px-4 whitespace-nowrap">Check-In Time</th>
                            <th className="py-3.5 px-4 text-center whitespace-nowrap w-24">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#061B3A]/10 font-medium">
                          {filteredQueueVisits.slice(0, 5).map((patient, index) => (
                            <tr
                              key={patient.id}
                              className="hover:bg-[#FFF0F7]/55 transition-colors"
                            >
                              <td className="py-3 px-4 font-mono font-bold text-[#F50078] text-xs whitespace-nowrap">
                                <span className="px-2.5 py-1 rounded-xl bg-[#FFF0F7] border border-[#F50078]/25 inline-block font-extrabold">
                                  {patient.tokenNo || patient.token_no || `T-${index + 1}`}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-extrabold text-[#061B3A] text-sm leading-snug">
                                  {patient.patientName || patient.patient_name}
                                </div>
                                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                  <span className="text-[10px] text-[#061B3A]/55 font-mono font-semibold tracking-tight">
                                    ID: #{formatShortPatientId(patient.patient_id, patient.patient_id)}
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-4 text-[#061B3A]">
                                <div className="flex items-center gap-1.5">
                                  {patient.status === 'Signed' ? (
                                    <span className="px-2.5 py-1 rounded-xl bg-[#061B3A] text-white font-bold text-xs border border-[#F50078]/40 inline-flex items-center gap-1.5">
                                      <User className="w-3.5 h-3.5 text-[#FF5CAA] shrink-0" />
                                      <span>{(patient.doctor || patient.doctor_name || 'Assigned').replace(/^(👨‍⚕️|👩‍⚕️)\s*/, '')}</span>
                                    </span>
                                  ) : (
                                    <select
                                      value={pendingDoctorSelections[patient.id] !== undefined ? pendingDoctorSelections[patient.id] : (patient.doctor || patient.doctor_name || 'Unassigned')}
                                      onChange={(e) => {
                                        const val = e.target.value
                                        setPendingDoctorSelections(prev => ({
                                          ...prev,
                                          [patient.id]: val
                                        }))
                                      }}
                                      className="w-full max-w-[210px] px-2.5 py-1.5 rounded-xl bg-[#F5F7FC] text-xs font-bold text-[#061B3A] focus:bg-white focus:outline-none cursor-pointer"
                                    >
                                      <option value="Unassigned">-- Select Doctor --</option>
                                      {hospitalDoctorsList.map(doc => (
                                        <option key={doc.name} value={doc.name}>
                                          {doc.name} ({doc.dept})
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>
                                <div className="text-[10px] text-[#061B3A]/55 font-semibold mt-0.5">
                                  {(() => {
                                    const currentDoc = pendingDoctorSelections[patient.id] !== undefined ? pendingDoctorSelections[patient.id] : (patient.doctor || patient.doctor_name)
                                    const matched = hospitalDoctorsList.find(d => d.name === currentDoc) || availableDoctors.find(d => d.name === currentDoc)
                                    return matched?.dept || patient.department || 'General OPD'
                                  })()}
                                </div>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap text-xs">
                                {patient.visit_time === 'Returned' || patient.time === 'Returned' || patient.is_returned ? (
                                  <span className="px-2.5 py-1 rounded-xl bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/35 font-extrabold text-[11px] inline-flex items-center gap-1 shadow-xs">
                                    <span>↩</span>
                                    <span>Returned</span>
                                  </span>
                                ) : (
                                  <span className="font-mono text-[#061B3A]/70 font-semibold">
                                    {patient.time || patient.visit_time || 'Live'}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                {patient.status === 'Signed' ? (
                                  <span className="px-3 py-1.5 rounded-xl bg-[#061B3A] text-white font-bold text-xs border border-[#F50078]/40 inline-flex items-center gap-1">
                                    ✓ Dispatched
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleSignDoctorToQueue(patient.id)}
                                    disabled={signingQueueId === patient.id}
                                    className={`px-3.5 py-1.5 rounded-xl font-extrabold text-xs shadow-sm transition-all flex items-center justify-center mx-auto gap-1 cursor-pointer whitespace-nowrap ${
                                      pendingDoctorSelections[patient.id] && pendingDoctorSelections[patient.id] !== (patient.doctor || patient.doctor_name)
                                        ? 'bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white ring-2 ring-[#F50078]/40 shadow-md animate-pulse'
                                        : (patient.doctor && patient.doctor !== 'Unassigned') || (patient.doctor_name && patient.doctor_name !== 'Unassigned')
                                          ? 'bg-[#F50078] hover:bg-[#D10066] text-white'
                                          : 'bg-[#061B3A] hover:bg-[#F50078] text-white'
                                    }`}
                                    title="Sign & Assign Doctor"
                                  >
                                    <span>{signingQueueId === patient.id ? 'Signing...' : 'Sign'}</span>
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                          {filteredQueueVisits.length === 0 && (
                            <tr>
                              <td colSpan={5} className="text-center py-8 text-[#061B3A]/45 font-medium">
                                No patients currently waiting in queue.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </AdminSpotlightCard>
              </>
            )}
          </main>
        </div>

        {/* MODALS */}
        {/* 1. New Patient Registration Modal */}
        {activeModal === 'patient' && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-950/75 backdrop-blur-md overflow-y-auto font-poppins">
            <div className="bg-white rounded-3xl w-[98vw] max-w-4xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-[1300px] max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden text-slate-900 my-auto animate-in fade-in zoom-in-95 duration-200">
              {/* Modal Top Header (Evenly Distributed) */}
              <div className="p-4 sm:p-5 lg:p-6 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-700/60 shrink-0">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#1E88E5] via-sky-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-sky-500/20 shrink-0 border border-white/10">
                    <UserPlus className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base sm:text-lg font-black tracking-tight text-white">
                        Register New Patient
                      </h3>
                      <span className="font-mono px-2.5 py-0.5 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-400/30 text-[11px] font-bold shadow-inner">
                        Master File Creation
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 font-medium mt-0.5">
                      Create master patient file, record vital signs, and process registration invoice
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  className="w-10 h-10 rounded-2xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer shrink-0 border border-white/10 hover:scale-105 active:scale-95 shadow-sm"
                  title="Close registration modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Form Body */}
              <form id="patientRegistrationForm" onSubmit={submitNewPatient} className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-7 space-y-5 text-xs">
                {/* Patient Registration Category (Consultation vs Emergency Direct Triage) */}
                <div className="bg-slate-50/80 rounded-2xl p-4 sm:p-5 border border-slate-200/80 space-y-2.5">
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600">
                    Registration Workflow &amp; Care Category *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setPatientForm({ ...patientForm, patientType: 'OUTPATIENT' })}
                      className={`py-3 px-4 rounded-2xl border text-xs font-bold transition-all flex items-center justify-center gap-2.5 cursor-pointer ${
                        patientForm.patientType === 'OUTPATIENT'
                          ? 'bg-gradient-to-r from-sky-600 to-[#1E88E5] text-white border-sky-600 shadow-md shadow-sky-500/25 font-extrabold'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100/80'
                      }`}
                    >
                      <Stethoscope className="w-4 h-4" />
                      <span>Doctor Consultation (Standard)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPatientForm({ ...patientForm, patientType: 'INPATIENT' })}
                      className={`py-3 px-4 rounded-2xl border text-xs font-bold transition-all flex items-center justify-center gap-2.5 cursor-pointer ${
                        patientForm.patientType === 'INPATIENT'
                          ? 'bg-gradient-to-r from-rose-600 to-red-600 text-white border-rose-600 shadow-md shadow-rose-500/25 font-extrabold'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100/80'
                      }`}
                    >
                      <Flame className="w-4 h-4" />
                      <span>Emergency / Direct Triage</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium leading-relaxed flex items-center gap-1.5 pt-1">
                    {patientForm.patientType === 'OUTPATIENT' ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 inline" />
                        <span>Patient will be queued for Doctor Clinical Assessment. The Doctor will determine OPD treatment or Inpatient Admission order.</span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0 inline" />
                        <span>Emergency bypass: Direct admission for critical / trauma triage patients requiring immediate ward bed.</span>
                      </>
                    )}
                  </p>
                </div>

                {/* Live Duplicate Patient Warning Banner */}
                {liveDuplicate && liveDuplicate.phone && (patientForm.phone || '').trim().length >= 6 && (
                  <div className="p-4 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border-2 border-amber-400 rounded-2xl shadow-sm space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center font-black text-sm shrink-0 shadow-xs">
                          <AlertTriangle className="w-5 h-5" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-xs font-black text-amber-950 uppercase tracking-wide">
                              This patient has already been registered!
                            </h4>
                            <span className="px-2.5 py-0.5 rounded-full bg-amber-200 text-amber-900 text-[10px] font-mono font-bold">
                              #{formatShortPatientId(liveDuplicate.patientId || liveDuplicate.patient_id, liveDuplicate.id)}
                            </span>
                          </div>
                          <p className="text-[11.5px] text-amber-900 mt-1 font-medium leading-relaxed">
                            Found existing record: <strong className="font-extrabold">{liveDuplicate.name || liveDuplicate.full_name}</strong>
                            {liveDuplicate.phone ? ` • Phone: ${liveDuplicate.phone}` : ''}
                            {liveDuplicate.age ? ` • Age: ${liveDuplicate.age} yrs` : ''}
                            {liveDuplicate.gender ? ` • Gender: ${liveDuplicate.gender}` : ''}
                            {liveDuplicate.address ? ` • Address: ${liveDuplicate.address}` : ''}
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-amber-200/80">
                      <button
                        type="button"
                        onClick={() => {
                          setViewPatientSource('duplicate_check')
                          setSelectedPatientForView(liveDuplicate)
                          setActiveModal('view_patient')
                        }}
                        className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-95 text-white font-extrabold text-xs shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Existing Patient Information</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          closeModal()
                          setPaymentToastMessage(`Selected existing patient ${liveDuplicate.name || liveDuplicate.full_name} (#${formatShortPatientId(liveDuplicate.patientId || liveDuplicate.patient_id, liveDuplicate.id)})!`)
                          setTimeout(() => setPaymentToastMessage(''), 5000)
                          playRealtimeSound('success')
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#1E88E5] hover:bg-[#1565C0] active:scale-95 text-white font-extrabold text-xs shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                        <span>Use Existing Record</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Primary Patient Particulars Form Fields */}
                <div className="bg-slate-50/70 rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4">
                  <div className="flex items-center gap-1.5 text-[11px] font-black text-slate-600 uppercase tracking-wider">
                    <User className="w-3.5 h-3.5 text-[#1E88E5]" />
                    <span>Patient Core Particulars</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Full Name */}
                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Full Patient Name *</label>
                      <input
                        value={patientForm.name}
                        onKeyDown={blockNumberKeyDown}
                        onChange={e => setPatientForm({ ...patientForm, name: sanitizeNameInput(e.target.value) })}
                        required
                        type="text"
                        placeholder="e.g. Mohamed Ali Abdi"
                        className="w-full px-3.5 py-2.5 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 rounded-xl text-slate-900 font-semibold focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none placeholder-slate-400 text-xs transition-all duration-200 shadow-2xs"
                      />
                    </div>

                    {/* Gender */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Gender / Sex *</label>
                      <select
                        value={patientForm.gender}
                        onChange={e => setPatientForm({ ...patientForm, gender: e.target.value })}
                        required
                        className="w-full px-3.5 py-2.5 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 rounded-xl text-slate-900 font-semibold focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none text-xs transition-all duration-200 shadow-2xs cursor-pointer"
                      >
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                      </select>
                    </div>

                    {/* Blood Group */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Blood Group *</label>
                      <select
                        value={patientForm.bloodGroup}
                        onChange={e => setPatientForm({ ...patientForm, bloodGroup: e.target.value })}
                        required
                        className="w-full px-3.5 py-2.5 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 rounded-xl text-slate-900 font-semibold focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none text-xs transition-all duration-200 shadow-2xs cursor-pointer"
                      >
                        {bloodGroupOptions.map(bg => <option key={bg} value={bg}>{bg}</option>)}
                      </select>
                    </div>

                    {/* Age (Supports Adults, Children, Infants in Months & Newborns in Days) */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Age * <span className="text-[10px] font-normal text-slate-400">(Infant &lt; 1 yr? Choose Months/Days)</span>
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          value={patientForm.age}
                          onKeyDown={blockNonIntegerKeyDown}
                          onChange={e => {
                            const maxAge = patientForm.ageUnit === 'Months' ? 23 : patientForm.ageUnit === 'Days' ? 30 : 130
                            setPatientForm({ ...patientForm, age: sanitizeIntegerInput(e.target.value, maxAge, true) })
                          }}
                          required
                          type="number"
                          inputMode="numeric"
                          min={patientForm.ageUnit === 'Months' ? '1' : '0'}
                          max={patientForm.ageUnit === 'Months' ? '23' : patientForm.ageUnit === 'Days' ? '30' : '130'}
                          placeholder={patientForm.ageUnit === 'Months' ? 'e.g. 6' : patientForm.ageUnit === 'Days' ? 'e.g. 10' : 'e.g. 28 or 0'}
                          className="w-full px-3 py-2.5 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 rounded-xl text-slate-900 font-semibold focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none placeholder-slate-400 text-xs transition-all duration-200 shadow-2xs"
                        />
                        <select
                          value={patientForm.ageUnit || 'Years'}
                          onChange={e => setPatientForm({ ...patientForm, ageUnit: e.target.value as 'Years' | 'Months' | 'Days', age: '' })}
                          className="px-2.5 py-2.5 bg-slate-50 border border-slate-300/80 rounded-xl text-slate-800 font-bold text-xs focus:outline-none focus:border-rose-400 cursor-pointer shrink-0"
                        >
                          <option value="Years">Years</option>
                          <option value="Months">Months</option>
                          <option value="Days">Days</option>
                        </select>
                      </div>
                    </div>

                    {/* Phone Number */}
                    <div className="sm:col-span-1 lg:col-span-1">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        <span>Phone Number</span>
                        <span className="text-[10px] text-slate-400 font-normal ml-1">(Optional)</span>
                      </label>
                      <input
                        value={patientForm.phone}
                        onKeyDown={blockLetterKeyDown}
                        onChange={e => setPatientForm({ ...patientForm, phone: sanitizePhoneInput(e.target.value) })}
                        type="tel"
                        inputMode="tel"
                        placeholder="+252 61 XXX XXXX"
                        className={`w-full px-3.5 py-2.5 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border rounded-xl text-slate-900 font-semibold focus:from-white focus:to-white focus:outline-none placeholder-slate-400 text-xs transition-all duration-200 shadow-2xs ${
                          liveDuplicate && liveDuplicate.phone && (patientForm.phone || '').trim().length >= 6
                            ? 'border-amber-400 focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10'
                            : 'border-slate-300/80 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10'
                        }`}
                      />
                    </div>

                    {/* Residential Address */}
                    <div className="sm:col-span-2 lg:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Residential Address</label>
                      <input
                        value={patientForm.address}
                        onChange={e => setPatientForm({ ...patientForm, address: e.target.value })}
                        type="text"
                        placeholder="e.g. Hodan District, Mogadishu"
                        className="w-full px-3.5 py-2.5 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 rounded-xl text-slate-900 font-semibold focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none placeholder-slate-400 text-xs transition-all duration-200 shadow-2xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Registration Fee & Payment Collection Section */}
                <div className="space-y-3">
                  <label className="flex items-center gap-3 cursor-pointer select-none bg-gradient-to-r from-emerald-50/90 via-teal-50/40 to-emerald-50/90 p-4 rounded-2xl border border-emerald-200/90 hover:border-emerald-300 transition-all shadow-xs">
                    <input
                      type="checkbox"
                      checked={!!patientForm.collectRegFee}
                      onChange={e => setPatientForm(prev => ({
                        ...prev,
                        collectRegFee: e.target.checked
                      }))}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 cursor-pointer"
                    />
                    <span className="font-bold text-xs text-emerald-950 flex items-center justify-between flex-1">
                      <span className="flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-emerald-600" />
                        <span className="font-extrabold text-sm text-emerald-950">Collect Registration &amp; Card Fee</span>
                      </span>
                      <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-200/80 text-emerald-900 border border-emerald-300/70 shadow-2xs font-mono">
                        {patientForm.collectRegFee ? `$${patientForm.regFeeAmount || '5'}.00` : 'Waived / Free'}
                      </span>
                    </span>
                  </label>

                  {patientForm.collectRegFee && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/40 border border-emerald-200/90 space-y-3.5 animate-in fade-in duration-200">
                      <div className="text-[11px] font-extrabold text-emerald-900 uppercase tracking-wider flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Receipt className="w-4 h-4 text-emerald-700" />
                          <span>Registration Payment Details</span>
                        </span>
                        <span className="text-[10px] text-emerald-700 font-bold bg-emerald-100/80 px-2.5 py-0.5 rounded-md">
                          Auto-Generates Invoice
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Fee Amount ($) *</label>
                          <div className="relative">
                            <span className="absolute left-3.5 top-2.5 text-slate-400 font-bold text-xs">$</span>
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              step="0.5"
                              placeholder="5.00"
                              value={patientForm.regFeeAmount}
                              onKeyDown={blockNonDecimalKeyDown}
                              onChange={e => setPatientForm(prev => ({ ...prev, regFeeAmount: sanitizeDecimalInput(e.target.value) }))}
                              required={patientForm.collectRegFee}
                              className="w-full pl-8 pr-3 py-2.5 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-emerald-300 rounded-xl text-slate-900 font-black text-xs focus:from-white focus:to-white focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Payment Method *</label>
                          <select
                            value={patientForm.paymentMethod}
                            onChange={e => setPatientForm(prev => ({ ...prev, paymentMethod: e.target.value }))}
                            className="w-full px-3.5 py-2.5 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-emerald-300 rounded-xl text-slate-900 font-bold text-xs focus:from-white focus:to-white focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 focus:outline-none cursor-pointer"
                          >
                            <option value="EVC Plus">EVC Plus</option>
                            <option value="Zaad">Zaad Service</option>
                            <option value="Sahal">Sahal Service</option>
                            <option value="Cash">Cash Payment</option>
                            <option value="Credit Card">Credit Card</option>
                            <option value="Insurance">Health Insurance</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Payment Status *</label>
                          <select
                            value={patientForm.paymentStatus}
                            onChange={e => setPatientForm(prev => ({ ...prev, paymentStatus: e.target.value }))}
                            className="w-full px-3.5 py-2.5 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-emerald-300 rounded-xl text-slate-900 font-bold text-xs focus:from-white focus:to-white focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 focus:outline-none cursor-pointer"
                          >
                            <option value="Paid">Paid (Immediate)</option>
                            <option value="Pending">Pending (To Pay Later)</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Optional Vital Signs Section */}
                <div className="space-y-3">
                  <label className="flex items-center gap-3 cursor-pointer select-none bg-gradient-to-r from-sky-50/80 via-indigo-50/30 to-sky-50/80 p-4 rounded-2xl border border-sky-200/90 hover:border-sky-300 transition-all shadow-xs">
                    <input
                      type="checkbox"
                      checked={!!patientForm.recordVitals}
                      onChange={e => setPatientForm(prev => ({
                        ...prev,
                        recordVitals: e.target.checked,
                        vitals: prev.vitals || { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }
                      }))}
                      className="w-4 h-4 rounded text-[#1E88E5] focus:ring-[#1E88E5] border-slate-300 cursor-pointer"
                    />
                    <span className="font-bold text-xs text-slate-800 flex items-center justify-between flex-1">
                      <span className="flex items-center gap-2">
                        <Activity className="w-4 h-4 text-[#1E88E5]" />
                        <span className="font-extrabold text-sm text-slate-900">Record Patient Vital Signs (Triage Check)</span>
                      </span>
                      <span className="text-[10px] text-slate-500 font-bold bg-white px-2.5 py-0.5 rounded-full border border-slate-200">
                        Optional
                      </span>
                    </span>
                  </label>

                  {patientForm.recordVitals && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-sky-50/30 border border-sky-200/90 space-y-3.5 animate-in fade-in duration-200">
                      <div className="text-[11px] font-extrabold text-[#1E88E5] uppercase tracking-wider flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-[#1E88E5]" />
                        <span>Vital Signs Entry &amp; Assessment</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Blood Pressure</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="e.g. 120/80"
                            value={patientForm.vitals?.bp || ''}
                            onKeyDown={blockNonBpKeyDown}
                            onChange={e => setPatientForm(prev => ({
                              ...prev,
                              vitals: { ...(prev.vitals || { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }), bp: sanitizeBpInput(e.target.value) }
                            }))}
                            className="w-full px-3 py-2 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300 rounded-xl text-slate-900 font-semibold focus:from-white focus:to-white focus:ring-4 focus:ring-rose-500/10 focus:border-rose-400 focus:outline-none placeholder-slate-400 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Temp (°C)</label>
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="e.g. 36.8"
                            value={patientForm.vitals?.temperature || ''}
                            onKeyDown={blockNonDecimalKeyDown}
                            onChange={e => setPatientForm(prev => ({
                              ...prev,
                              vitals: { ...(prev.vitals || { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }), temperature: sanitizeDecimalInput(e.target.value, 115) }
                            }))}
                            className="w-full px-3 py-2 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300 rounded-xl text-slate-900 font-semibold focus:from-white focus:to-white focus:ring-4 focus:ring-rose-500/10 focus:border-rose-400 focus:outline-none placeholder-slate-400 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Pulse Rate (bpm)</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="e.g. 74"
                            value={patientForm.vitals?.pulse || ''}
                            onKeyDown={blockNonIntegerKeyDown}
                            onChange={e => setPatientForm(prev => ({
                              ...prev,
                              vitals: { ...(prev.vitals || { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }), pulse: sanitizeIntegerInput(e.target.value, 260) }
                            }))}
                            className="w-full px-3 py-2 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300 rounded-xl text-slate-900 font-semibold focus:from-white focus:to-white focus:ring-4 focus:ring-rose-500/10 focus:border-rose-400 focus:outline-none placeholder-slate-400 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">SpO2 (%)</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="e.g. 98"
                            value={patientForm.vitals?.spo2 || ''}
                            onKeyDown={blockNonIntegerKeyDown}
                            onChange={e => setPatientForm(prev => ({
                              ...prev,
                              vitals: { ...(prev.vitals || { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }), spo2: sanitizeIntegerInput(e.target.value, 100) }
                            }))}
                            className="w-full px-3 py-2 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300 rounded-xl text-slate-900 font-semibold focus:from-white focus:to-white focus:ring-4 focus:ring-rose-500/10 focus:border-rose-400 focus:outline-none placeholder-slate-400 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Resp Rate (/min)</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="e.g. 16"
                            value={patientForm.vitals?.respRate || ''}
                            onKeyDown={blockNonIntegerKeyDown}
                            onChange={e => setPatientForm(prev => ({
                              ...prev,
                              vitals: { ...(prev.vitals || { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }), respRate: sanitizeIntegerInput(e.target.value, 70) }
                            }))}
                            className="w-full px-3 py-2 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300 rounded-xl text-slate-900 font-semibold focus:from-white focus:to-white focus:ring-4 focus:ring-rose-500/10 focus:border-rose-400 focus:outline-none placeholder-slate-400 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Weight (kg) / Height (cm)</label>
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="70"
                              value={patientForm.vitals?.weight || ''}
                              onKeyDown={blockNonDecimalKeyDown}
                              onChange={e => setPatientForm(prev => ({
                                ...prev,
                                vitals: { ...(prev.vitals || { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }), weight: sanitizeDecimalInput(e.target.value, 400) }
                              }))}
                              className="w-full px-2 py-2 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300 rounded-xl text-slate-900 font-semibold focus:from-white focus:to-white focus:ring-4 focus:ring-rose-500/10 focus:border-rose-400 focus:outline-none placeholder-slate-400 text-xs"
                            />
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="175"
                              value={patientForm.vitals?.height || ''}
                              onKeyDown={blockNonDecimalKeyDown}
                              onChange={e => setPatientForm(prev => ({
                                ...prev,
                                vitals: { ...(prev.vitals || { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }), height: sanitizeDecimalInput(e.target.value, 260) }
                              }))}
                              className="w-full px-2 py-2 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300 rounded-xl text-slate-900 font-semibold focus:from-white focus:to-white focus:ring-4 focus:ring-rose-500/10 focus:border-rose-400 focus:outline-none placeholder-slate-400 text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </form>

              {/* Modal Fixed Footer */}
              <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50/90 flex items-center justify-end gap-3 shrink-0 rounded-b-3xl">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs border border-slate-200 transition-all cursor-pointer shadow-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="patientRegistrationForm"
                  disabled={saving}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#1E88E5] to-indigo-600 hover:from-[#1565C0] hover:to-indigo-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-md shadow-[#1E88E5]/25 transition-all flex items-center gap-2 cursor-pointer hover:scale-105 active:scale-95"
                >
                  <Check className="w-4 h-4" />
                  <span>{saving ? 'Registering...' : 'Register Patient & Process Record'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 1b. DUPLICATE PATIENT DETECTED MODAL */}
        {showDuplicateModal && duplicateDetectedPatient && (
          <div className="fixed inset-0 z-[70] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200">
            <div className="bg-white border-2 border-amber-400 rounded-3xl max-w-xl w-full shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-slate-900 animate-in zoom-in-95 duration-200">
              {/* Modal Top Warning Banner */}
              <div className="bg-gradient-to-r from-amber-500 via-amber-600 to-orange-500 text-white p-5 flex items-start gap-3.5 shadow-sm shrink-0">
                <span className="w-10 h-10 rounded-2xl bg-white/20 text-white flex items-center justify-center font-black text-xl shrink-0 backdrop-blur-xs shadow-xs">
                  ⚠️
                </span>
                <div className="flex-1 min-w-0">
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/25 text-white text-[10px] font-black tracking-widest uppercase mb-1">
                    Duplicate Record Detected
                  </span>
                  <h3 className="text-lg font-black leading-tight text-white drop-shadow-xs">
                    This patient has already been registered!
                  </h3>
                  <p className="text-xs text-amber-50 mt-1 font-medium leading-snug">
                    {duplicateReason || 'A patient with matching information already exists in the hospital database.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDuplicateModal(false)}
                  className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold flex items-center justify-center text-sm transition-colors cursor-pointer shrink-0"
                >
                  ✕
                </button>
              </div>

              {/* Modal Body - Existing Patient Details Preview */}
              <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs flex-1">
                <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-2xl text-[11.5px] text-amber-900 font-medium leading-relaxed flex items-start gap-2">
                  <span className="text-base shrink-0">ℹ️</span>
                  <span>
                    Please verify the existing patient details below before creating a new record. Viewing the existing file avoids creating duplicate medical charts, fractured clinical histories, and redundant registration fees.
                  </span>
                </div>

                {/* Patient Card Preview */}
                <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/80 shadow-xs space-y-3">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200 gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-9 h-9 rounded-xl bg-[#1E88E5]/10 text-[#1E88E5] font-black text-sm flex items-center justify-center border border-[#1E88E5]/20">
                        #{formatShortPatientId(duplicateDetectedPatient.patientId || duplicateDetectedPatient.patient_id, duplicateDetectedPatient.id)}
                      </span>
                      <div>
                        <h4 className="font-extrabold text-sm text-slate-900 leading-tight">
                          {duplicateDetectedPatient.name || duplicateDetectedPatient.full_name}
                        </h4>
                        <span className="text-[10.5px] text-slate-500 font-medium">
                          Master Patient Index Record
                        </span>
                      </div>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold flex items-center gap-1 ${(duplicateDetectedPatient.patient_type || duplicateDetectedPatient.patientType || 'OUTPATIENT').toUpperCase() === 'INPATIENT'
                        ? 'bg-purple-100 text-purple-800 border border-purple-200'
                        : 'bg-blue-100 text-blue-800 border border-blue-200'
                      }`}>
                      {(duplicateDetectedPatient.patient_type || duplicateDetectedPatient.patientType || 'OUTPATIENT').toUpperCase() === 'INPATIENT' ? '🛏 Inpatient (IPD)' : '🏥 Outpatient (OPD)'}
                    </span>
                  </div>

                  {/* Grid info */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Phone Number</span>
                      <span className="font-bold text-slate-900">{duplicateDetectedPatient.phone || 'None'}</span>
                    </div>
                    <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Age & Gender</span>
                      <span className="font-bold text-slate-900">{duplicateDetectedPatient.age ? `${duplicateDetectedPatient.age} yrs` : 'N/A'}, {duplicateDetectedPatient.gender || 'Unknown'}</span>
                    </div>
                    <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Blood Group</span>
                      <span className="font-extrabold text-rose-600">🩸 {duplicateDetectedPatient.bloodGroup || duplicateDetectedPatient.blood_group || 'Unknown'}</span>
                    </div>
                    <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Residential Address</span>
                      <span className="font-semibold text-slate-800 truncate block">{duplicateDetectedPatient.address || 'Abudwak'}</span>
                    </div>
                    <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Assigned Doctor</span>
                      <span className="font-semibold text-slate-800 truncate block">{duplicateDetectedPatient.assigned_doctor || duplicateDetectedPatient.doctor || 'Attending Doctor'}</span>
                    </div>
                    <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Registered On</span>
                      <span className="font-semibold text-slate-800 block">
                        {duplicateDetectedPatient.created_at ? new Date(duplicateDetectedPatient.created_at).toLocaleDateString() : 'N/A'}
                      </span>
                    </div>
                  </div>

                  {/* Additional Clinical/Visit History Summary if present */}
                  {duplicateDetectedPatient.stats && (
                    <div className="flex items-center gap-3 pt-1 text-[11px] text-slate-600 font-medium">
                      <span>📊 Total Visits: <strong className="text-slate-900 font-bold">{duplicateDetectedPatient.stats.totalVisits}</strong></span>
                      <span>•</span>
                      <span>📅 Appointments: <strong className="text-slate-900 font-bold">{duplicateDetectedPatient.stats.totalAppointments}</strong></span>
                    </div>
                  )}
                </div>

                {/* Safe override option */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>Is this a completely different individual who shares the same name?</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      setShowDuplicateModal(false)
                      submitNewPatient(e, true)
                    }}
                    className="text-[#1E88E5] hover:text-[#1565C0] font-bold underline cursor-pointer shrink-0"
                  >
                    Proceed with New File Anyway
                  </button>
                </div>
              </div>

              {/* Action Buttons Footer */}
              <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowDuplicateModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition-colors cursor-pointer text-center order-3 sm:order-1 shadow-xs"
                >
                  ✏️ Edit Registration Form
                </button>

                <div className="flex flex-col sm:flex-row items-center gap-2 order-1 sm:order-2">
                  <button
                    type="button"
                    onClick={() => {
                      setViewPatientSource('duplicate_check')
                      setSelectedPatientForView(duplicateDetectedPatient)
                      setActiveModal('view_patient')
                      setShowDuplicateModal(false)
                    }}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-95 text-white font-extrabold text-xs shadow-md shadow-amber-600/20 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <span>👁 View Existing Patient Information</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowDuplicateModal(false)
                      closeModal()
                      setPaymentToastMessage(`Selected existing patient ${duplicateDetectedPatient.name || duplicateDetectedPatient.full_name} (#${formatShortPatientId(duplicateDetectedPatient.patientId || duplicateDetectedPatient.patient_id, duplicateDetectedPatient.id)})!`)
                      setTimeout(() => setPaymentToastMessage(''), 5000)
                      playRealtimeSound('success')
                    }}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <span>✓</span>
                    <span>Use This Patient</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. Book Appointment Modal */}
        {activeModal === 'appointment' && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto">
            <div className="bg-white border border-slate-200/90 rounded-3xl w-[98vw] max-w-4xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-[1300px] shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-slate-900 animate-in fade-in zoom-in-95 duration-200 my-auto">
              {/* Dark Hero Header */}
              <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex items-center justify-between shrink-0 shadow-md">
                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                  <span className="w-11 h-11 rounded-2xl bg-teal-500/20 text-teal-300 font-black text-sm sm:text-base flex items-center justify-center border border-teal-400/30 shrink-0 shadow-inner">
                    <Calendar className="w-5 h-5 text-teal-300" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-xl font-black text-white flex items-center gap-2 truncate tracking-tight">
                      Book Appointment
                    </h3>
                    <p className="text-xs text-teal-200/80 font-medium truncate flex items-center gap-1.5 mt-0.5">
                      <Clock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span>Schedule consultation &amp; doctor appointment</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                  <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black bg-teal-500/20 text-teal-200 border border-teal-400/30">
                    <Sparkles className="w-3.5 h-3.5 text-teal-300" />
                    <span>Real-Time Scheduling</span>
                  </span>
                  <button
                    type="button"
                    onClick={closeModal}
                    className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white font-bold flex items-center justify-center transition-colors cursor-pointer"
                    title="Close"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Form Container with Internal Scrollable Body & Pinned Footer */}
              <form id="appointmentBookingForm" onSubmit={submitNewAppointment} className="flex-1 flex flex-col min-h-0 overflow-hidden">
                {/* Scrollable Modal Body */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 space-y-6 text-xs scrollbar-thin">
                  {/* Row 1: Select Patient */}
                  <div className="bg-gradient-to-br from-slate-50 via-rose-50/10 to-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-2">
                    <label className="flex items-center gap-1.5 text-xs font-black text-slate-800 uppercase tracking-wider">
                      <User className="w-4 h-4 text-blue-600" />
                      <span>Select Registered Patient *</span>
                    </label>
                    <select
                      value={appointmentForm.patientId || ''}
                      onChange={e => {
                        const selId = e.target.value
                        const selectedPat = patients.find(p => String(p.id) === selId || String(p.patient_id) === selId || String(p.patientId) === selId)
                        if (selectedPat) {
                          setAppointmentForm({
                            ...appointmentForm,
                            patientId: String(selectedPat.id),
                            patientName: selectedPat.name || selectedPat.full_name || ''
                          })
                        }
                      }}
                      required
                      className="w-full px-4 py-3 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 focus:from-white focus:to-white border border-slate-300/80 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 rounded-xl font-bold text-slate-900 text-xs sm:text-sm shadow-xs outline-none transition-all cursor-pointer"
                    >
                      <option value="" disabled>-- Select Patient from Master List --</option>
                      {patients.map(p => (
                        <option key={p.id} value={p.id}>
                          ({formatShortPatientId(p.patientId || p.patient_id, p.id)}) {p.name || p.full_name} • {p.phone || 'No phone'}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Row 2: Doctor, Date, Time & Visit Type in a balanced Responsive Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* Doctor Selection */}
                    <div className="space-y-1.5">
                      <label className="flex items-center gap-1.5 text-xs font-black text-slate-800 uppercase tracking-wider">
                        <Stethoscope className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Doctor *</span>
                      </label>
                      <select
                        value={appointmentForm.doctor}
                        onChange={e => setAppointmentForm({ ...appointmentForm, doctor: e.target.value })}
                        required
                        className="w-full px-3.5 py-2.5 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 focus:from-white focus:to-white border border-slate-300/80 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 rounded-xl font-bold text-slate-900 text-xs shadow-xs outline-none transition-all cursor-pointer"
                      >
                        {availableDoctors.map(doc => <option key={doc.name} value={doc.name}>{doc.name}</option>)}
                      </select>
                    </div>

                    {/* Appointment Date */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-1.5 text-xs font-black text-slate-800 uppercase tracking-wider">
                          <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Date *</span>
                        </label>
                        <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                          Today or Future
                        </span>
                      </div>
                      <input
                        value={appointmentForm.date || getTodayLocalDateStr()}
                        min={getTodayLocalDateStr()}
                        onChange={e => {
                          const val = e.target.value
                          const minToday = getTodayLocalDateStr()
                          if (val && val < minToday) {
                            showNotice('Invalid Appointment Date', 'Past dates are not allowed. Please choose today or a future date.', 'warning')
                            setAppointmentForm(prev => ({ ...prev, date: minToday }))
                          } else {
                            setAppointmentForm(prev => ({ ...prev, date: val }))
                          }
                        }}
                        required
                        type="date"
                        className="w-full px-3.5 py-2.5 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 focus:from-white focus:to-white border border-slate-300/80 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 rounded-xl font-bold text-slate-900 text-xs shadow-xs outline-none transition-all cursor-pointer"
                      />
                    </div>

                    {/* Appointment Time with Time Picker */}
                    <div ref={timePickerRef} className="relative space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-1.5 text-xs font-black text-slate-800 uppercase tracking-wider">
                          <Clock className="w-3.5 h-3.5 text-teal-600" />
                          <span>Time *</span>
                        </label>
                        <span className="text-[10px] font-mono font-bold text-teal-800 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
                          {formatTimeTo12H(appointmentForm.time) || '10:00 AM'}
                        </span>
                      </div>

                      {/* Interactive Button Trigger */}
                      <button
                        type="button"
                        onClick={() => setIsTimePickerOpen(prev => !prev)}
                        className={`w-full px-3.5 py-2.5 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 hover:from-white hover:to-white border rounded-xl text-slate-900 flex items-center justify-between transition-all cursor-pointer shadow-xs ${isTimePickerOpen ? 'border-rose-400 ring-4 ring-rose-500/10 bg-white' : 'border-slate-300/80'
                          }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-md bg-teal-500/10 text-teal-700 flex items-center justify-center text-xs font-bold shrink-0">
                            <Clock className="w-3.5 h-3.5" />
                          </span>
                          <span className="font-mono font-black text-xs text-slate-900 tracking-wide">
                            {formatTimeTo12H(appointmentForm.time) || '10:00 AM'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-extrabold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
                            Pick Time
                          </span>
                          <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${isTimePickerOpen ? 'rotate-180 text-teal-600' : ''}`} />
                        </div>
                      </button>

                      {/* Custom Interactive Popover Time Picker */}
                      {isTimePickerOpen && (
                        <div className="absolute top-full left-0 mt-2 z-50 w-72 sm:w-80 bg-white border-2 border-teal-600/30 rounded-2xl shadow-2xl p-3.5 animate-in fade-in zoom-in-95 duration-150 text-slate-900">
                          {/* Popover Header */}
                          <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                            <div>
                              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Consultation Time</div>
                              <div className="text-base font-black font-mono text-teal-700">
                                {formatTimeTo12H(appointmentForm.time) || '10:00 AM'}
                              </div>
                            </div>

                            {/* Segmented AM / PM Switch */}
                            <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                              <button
                                type="button"
                                onClick={() => {
                                  const parts = parseTimeParts(appointmentForm.time)
                                  const newTime = `${String(parts.hour).padStart(2, '0')}:${parts.minute} AM`
                                  setAppointmentForm(prev => ({ ...prev, time: newTime }))
                                }}
                                className={`px-3 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${parseTimeParts(appointmentForm.time).period === 'AM'
                                    ? 'bg-teal-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                  }`}
                              >
                                AM
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const parts = parseTimeParts(appointmentForm.time)
                                  const newTime = `${String(parts.hour).padStart(2, '0')}:${parts.minute} PM`
                                  setAppointmentForm(prev => ({ ...prev, time: newTime }))
                                }}
                                className={`px-3 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${parseTimeParts(appointmentForm.time).period === 'PM'
                                    ? 'bg-teal-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                  }`}
                              >
                                PM
                              </button>
                            </div>
                          </div>

                          {/* Hours Grid (1 to 12) */}
                          <div className="py-2.5">
                            <div className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                              <span>Hour</span>
                              <span className="text-[9px] text-slate-400 font-normal">Select hour</span>
                            </div>
                            <div className="grid grid-cols-6 gap-1">
                              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(h => {
                                const currentParts = parseTimeParts(appointmentForm.time)
                                const isSelected = currentParts.hour === h
                                return (
                                  <button
                                    key={h}
                                    type="button"
                                    onClick={() => {
                                      const newTime = `${String(h).padStart(2, '0')}:${currentParts.minute} ${currentParts.period}`
                                      setAppointmentForm(prev => ({ ...prev, time: newTime }))
                                    }}
                                    className={`py-1.5 rounded-lg font-mono text-xs font-bold transition-all cursor-pointer ${isSelected
                                        ? 'bg-teal-600 text-white shadow-xs scale-105'
                                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/70'
                                      }`}
                                  >
                                    {String(h).padStart(2, '0')}
                                  </button>
                                )
                              })}
                            </div>
                          </div>

                          {/* Minutes Grid (00 to 55) */}
                          <div className="py-2 border-t border-slate-100">
                            <div className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                              <span>Minute</span>
                              <span className="text-[9px] text-slate-400 font-normal">5-min intervals</span>
                            </div>
                            <div className="grid grid-cols-6 gap-1">
                              {['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'].map(m => {
                                const currentParts = parseTimeParts(appointmentForm.time)
                                const isSelected = currentParts.minute === m
                                return (
                                  <button
                                    key={m}
                                    type="button"
                                    onClick={() => {
                                      const newTime = `${String(currentParts.hour).padStart(2, '0')}:${m} ${currentParts.period}`
                                      setAppointmentForm(prev => ({ ...prev, time: newTime }))
                                    }}
                                    className={`py-1.5 rounded-lg font-mono text-[11px] font-bold transition-all cursor-pointer ${isSelected
                                        ? 'bg-teal-600 text-white shadow-xs scale-105'
                                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/70'
                                      }`}
                                  >
                                    :{m}
                                  </button>
                                )
                              })}
                            </div>
                          </div>

                          {/* Popover Footer */}
                          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const nowTime = getDefaultAppointmentTime()
                                setAppointmentForm(prev => ({ ...prev, time: nowTime }))
                              }}
                              className="text-[10px] font-bold text-teal-700 hover:underline cursor-pointer flex items-center gap-1"
                            >
                              <Clock className="w-3 h-3" />
                              <span>Current Time</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsTimePickerOpen(false)}
                              className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs shadow-xs transition-colors cursor-pointer flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Set Time</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Visit Type */}
                    <div className="space-y-1.5">
                      <label className="flex items-center gap-1.5 text-xs font-black text-slate-800 uppercase tracking-wider">
                        <Activity className="w-3.5 h-3.5 text-cyan-600" />
                        <span>Visit Type</span>
                      </label>
                      <select
                        value={appointmentForm.type}
                        onChange={e => {
                          const newType = e.target.value
                          let suggestedFee = appointmentForm.fee
                          if (newType === 'Follow Up') suggestedFee = 0
                          else if (newType === 'Emergency Visit') suggestedFee = 20
                          else if (newType === 'General Consultation' && appointmentForm.fee === 0) suggestedFee = 10
                          setAppointmentForm({
                            ...appointmentForm,
                            type: newType,
                            fee: suggestedFee,
                            payment_status: suggestedFee === 0 ? 'Free' : (appointmentForm.payment_status === 'Free' ? 'Paid' : appointmentForm.payment_status)
                          })
                        }}
                        className="w-full px-3.5 py-2.5 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 focus:from-white focus:to-white border border-slate-300/80 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 rounded-xl font-bold text-slate-900 text-xs shadow-xs outline-none transition-all cursor-pointer"
                      >
                        <option value="General Consultation">General Consultation</option>
                        <option value="Follow Up">Follow Up (Often Free)</option>
                        <option value="Emergency Visit">Emergency Visit</option>
                      </select>
                    </div>
                  </div>

                  {/* Row 3: Consultation Fee & Payment Section */}
                  <div className="bg-gradient-to-br from-slate-50 via-slate-50/80 to-emerald-50/20 border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
                    <div className="flex items-center justify-between">
                      <label className="font-black text-slate-900 flex items-center gap-2 text-xs sm:text-sm uppercase tracking-wider">
                        <DollarSign className="w-4 h-4 text-emerald-600" />
                        <span>Consultation Fee</span>
                        <span className="text-[10px] text-slate-500 font-medium normal-case">(Free, $5, $10, $15, $20)</span>
                      </label>
                      <div className="font-mono font-black text-xs sm:text-sm">
                        {appointmentForm.fee === 0 ? (
                          <span className="text-emerald-700 bg-emerald-100/90 px-3 py-1 rounded-xl border border-emerald-300">Free / Complimentary</span>
                        ) : (
                          <span className="text-teal-900 bg-teal-100/80 px-3 py-1 rounded-xl border border-teal-200 text-sm sm:text-base font-mono font-black">
                            ${Number(appointmentForm.fee || 0).toFixed(2)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Preset Chips & Custom Fee Input */}
                    <div className="flex items-center gap-2 flex-wrap">
                      {[
                        { label: 'Free ($0)', value: 0 },
                        { label: '$5', value: 5 },
                        { label: '$10', value: 10 },
                        { label: '$15', value: 15 },
                        { label: '$20', value: 20 },
                      ].map((tier) => {
                        const isSelected = appointmentForm.fee === tier.value
                        return (
                          <button
                            key={tier.value}
                            type="button"
                            onClick={() => {
                              setAppointmentForm({
                                ...appointmentForm,
                                fee: tier.value,
                                payment_status: tier.value === 0 ? 'Free' : (appointmentForm.payment_status === 'Free' ? 'Paid' : appointmentForm.payment_status)
                              })
                            }}
                            className={`px-4 py-2 rounded-xl font-extrabold text-xs transition-all cursor-pointer ${isSelected
                                ? 'bg-teal-600 text-white shadow-sm ring-2 ring-teal-500/30 scale-105'
                                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300'
                              }`}
                          >
                            {tier.label}
                          </button>
                        )
                      })}

                      {/* Custom Fee Input */}
                      <div className="relative flex-1 min-w-[120px]">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">$</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="1"
                          placeholder="Custom Fee"
                          value={appointmentForm.fee === 0 ? '' : appointmentForm.fee}
                          onKeyDown={blockNonDecimalKeyDown}
                          onChange={(e) => {
                            const cleaned = sanitizeDecimalInput(e.target.value)
                            const val = Math.max(0, parseFloat(cleaned) || 0)
                            setAppointmentForm({
                              ...appointmentForm,
                              fee: val,
                              payment_status: val === 0 ? 'Free' : (appointmentForm.payment_status === 'Free' ? 'Paid' : appointmentForm.payment_status)
                            })
                          }}
                          className="w-full pl-7 pr-3 py-2 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 focus:from-white focus:to-white border border-slate-300/80 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 rounded-xl text-xs font-bold text-slate-900 outline-none"
                        />
                      </div>
                    </div>

                    {/* Payment Option (When fee > 0) */}
                    {appointmentForm.fee > 0 ? (
                      <div className="pt-3 border-t border-slate-200/80 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-bold text-slate-700 mb-1.5 text-xs">Payment Status</label>
                            <div className="grid grid-cols-2 gap-1.5 p-1 bg-white rounded-xl border border-slate-200">
                              <button
                                type="button"
                                onClick={() => setAppointmentForm({ ...appointmentForm, payment_status: 'Paid' })}
                                className={`py-1.5 text-center font-extrabold text-xs rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${appointmentForm.payment_status === 'Paid'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:bg-slate-100'
                                  }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Paid Now</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setAppointmentForm({ ...appointmentForm, payment_status: 'Unpaid' })}
                                className={`py-1.5 text-center font-extrabold text-xs rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${appointmentForm.payment_status === 'Unpaid' || appointmentForm.payment_status === 'Credit'
                                    ? 'bg-amber-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:bg-slate-100'
                                  }`}
                              >
                                <Clock className="w-3.5 h-3.5" />
                                <span>Credit (Invoice)</span>
                              </button>
                            </div>
                          </div>

                          <div>
                            <label className="block font-bold text-slate-700 mb-1.5 text-xs">Payment Method</label>
                            <select
                              value={appointmentForm.payment_method || 'Cash'}
                              onChange={(e) => setAppointmentForm({ ...appointmentForm, payment_method: e.target.value })}
                              disabled={appointmentForm.payment_status === 'Unpaid'}
                              className="w-full px-3.5 py-2 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 focus:from-white focus:to-white border border-slate-300/80 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 rounded-xl text-slate-900 text-xs font-bold outline-none disabled:opacity-50 disabled:bg-slate-100"
                            >
                              <option value="Cash">Cash</option>
                              <option value="EVC Plus">EVC Plus (Hormuud)</option>
                              <option value="Waafi">Waafi</option>
                              <option value="eDahab">eDahab</option>
                              <option value="Credit Card">Credit Card</option>
                              <option value="Bank Transfer">Bank Transfer</option>
                            </select>
                          </div>
                        </div>

                        {/* Transaction / Invoice preview banner */}
                        <div className="text-xs bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-center justify-between gap-2 shadow-2xs">
                          <div className="flex items-center gap-2 text-blue-900 font-medium leading-tight">
                            <Receipt className="w-4 h-4 text-blue-700 shrink-0" />
                            <span>
                              {appointmentForm.payment_status === 'Paid'
                                ? `Invoice will be generated & recorded as PAID in Patient Billing.`
                                : `Invoice will be generated as UNPAID CREDIT (Pending collection at desk).`}
                            </span>
                          </div>
                          <span className="font-mono font-black text-blue-900 shrink-0 text-sm">
                            ${Number(appointmentForm.fee).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center gap-2 shadow-2xs">
                        <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Complimentary / Free Visit — No consultation charge or invoice will be added to this patient.</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Pinned Modal Footer */}
                <div className="p-3.5 sm:p-4 border-t border-slate-200 bg-slate-50/90 flex items-center justify-end gap-3 shrink-0 rounded-b-3xl">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs border border-slate-300 transition-all cursor-pointer shadow-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 active:scale-95 text-white font-extrabold text-xs shadow-md shadow-teal-600/25 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 hover:scale-[1.02]"
                  >
                    <Check className="w-4 h-4" />
                    <span>{saving ? 'Scheduling...' : 'Save Appointment'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* 2b. Collect Appointment Fee Modal */}
        {collectFeeModal.isOpen && collectFeeModal.apt && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 text-slate-900 animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-amber-500"></span>
                  Collect Consultation Fee
                </h3>
                <button
                  type="button"
                  onClick={() => setCollectFeeModal({ isOpen: false, apt: null, paymentMethod: 'Cash', paidAmount: 0, saving: false })}
                  className="text-slate-400 hover:text-slate-700 text-sm cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3.5 text-xs">
                <div className="p-3.5 bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200/80 rounded-2xl flex items-center justify-between shadow-xs">
                  <div>
                    <div className="font-extrabold text-slate-900 text-sm">
                      {collectFeeModal.apt.patientName || collectFeeModal.apt.patient_name}
                    </div>
                    <div className="text-[11px] text-slate-600 font-medium mt-0.5">
                      Doctor: {collectFeeModal.apt.doctor || collectFeeModal.apt.doctor_name || 'Attending Doctor'}
                    </div>
                    {collectFeeModal.apt.invoice_no && (
                      <div className="text-[10px] font-mono text-blue-700 font-bold mt-1 bg-blue-100/60 px-2 py-0.5 rounded-md inline-block">
                        Inv #{collectFeeModal.apt.invoice_no}
                      </div>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] uppercase font-extrabold text-amber-800 tracking-wider">Fee Due</div>
                    <div className="font-mono font-black text-2xl text-amber-600">
                      ${Number(collectFeeModal.apt.fee || 10).toFixed(2)}
                    </div>
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-200/60 px-2 py-0.5 rounded-full">
                      Credit / Unpaid
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount to Collect ($) *</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.5"
                    value={collectFeeModal.paidAmount}
                    onKeyDown={blockNonDecimalKeyDown}
                    onChange={(e) => setCollectFeeModal({ ...collectFeeModal, paidAmount: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-extrabold text-sm focus:ring-2 focus:ring-[#1E88E5] focus:outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Method *</label>
                  <select
                    value={collectFeeModal.paymentMethod}
                    onChange={(e) => setCollectFeeModal({ ...collectFeeModal, paymentMethod: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-semibold focus:ring-2 focus:ring-[#1E88E5] focus:outline-none"
                  >
                    <option value="Cash">Cash</option>
                    <option value="EVC Plus">EVC Plus (Hormuud)</option>
                    <option value="Waafi">Waafi</option>
                    <option value="eDahab">eDahab</option>
                    <option value="Credit Card">Credit Card</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>

                <div className="text-[11px] text-slate-600 bg-blue-50/70 p-3 rounded-2xl border border-blue-200/60 flex items-start gap-2 leading-relaxed">
                  <span className="text-base">ℹ️</span>
                  <span>
                    Collecting this consultation fee will mark Invoice <strong>{collectFeeModal.apt.invoice_no || 'INV-APT-...'}</strong> as <strong>PAID</strong>, update the appointment record, and record the debit transaction in Reception Billing &amp; Finance ledger.
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setCollectFeeModal({ isOpen: false, apt: null, paymentMethod: 'Cash', paidAmount: 0, saving: false })}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={collectFeeModal.saving}
                  onClick={handleConfirmCollectFee}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <span>✓</span>
                  <span>{collectFeeModal.saving ? 'Processing...' : `Collect $${Number(collectFeeModal.paidAmount).toFixed(2)}`}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Check-In Queue Modal */}
        {activeModal === 'queue_checkin' && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-5 text-slate-900 my-8">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-[#7B1FA2]"></span>
                  Check-In Patient to Live Queue
                </h3>
                <button onClick={closeModal} className="text-slate-400 hover:text-slate-700 text-sm cursor-pointer">✕</button>
              </div>

              <form onSubmit={submitQueueCheckIn} className="space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Select Patient *</label>
                  <select
                    value={queueForm.selectedPatientId}
                    onChange={e => setQueueForm({ ...queueForm, selectedPatientId: e.target.value })}
                    required
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#7B1FA2] focus:bg-white focus:outline-none text-xs font-semibold"
                  >
                    <option value="" disabled>-- Select Patient from Master List --</option>
                    {patients.map(p => (
                      <option key={p.id} value={p.id}>
                        ({formatShortPatientId(p.patientId || p.patient_id, p.id)}) {p.name || p.full_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Assigned Physician / Doctor *</label>
                  <select
                    value={queueForm.assignedDoctor}
                    onChange={e => setQueueForm({ ...queueForm, assignedDoctor: e.target.value })}
                    required
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#7B1FA2] focus:bg-white focus:outline-none text-xs font-semibold"
                  >
                    {availableDoctors.map(doc => (
                      <option key={doc.name} value={doc.name}>{doc.name} ({doc.dept})</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                  <button type="button" onClick={closeModal} className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold border border-slate-200 cursor-pointer">Cancel</button>
                  <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-[#7B1FA2] hover:bg-[#6A1B9A] text-white font-extrabold shadow-md cursor-pointer">Check-In Patient</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* 3. Receive Payment / Invoice Modal */}
        {activeModal === 'payment' && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-slate-900">
              {/* Modal Pinned Header */}
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0 bg-slate-50/70">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-[#7B1FA2]"></span>
                  Create Invoice / Record Payment Collection
                </h3>
                <button
                  type="button"
                  onClick={closeModal}
                  className="text-slate-400 hover:text-slate-700 text-sm font-bold w-8 h-8 rounded-full hover:bg-slate-200/70 flex items-center justify-center transition-colors cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Scrollable Form Body */}
              <form onSubmit={submitPayment} className="flex flex-col flex-1 overflow-hidden">
                <div className="p-6 overflow-y-auto space-y-4 flex-1 text-xs">
                  {paymentModalError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between">
                      <span>⚠️ {paymentModalError}</span>
                      <button type="button" onClick={() => setPaymentModalError('')} className="text-rose-500 hover:text-rose-800 text-xs font-bold">✕</button>
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Select Patient *</label>
                    <select
                      value={paymentForm.selectedPatientId}
                      onChange={onPaymentPatientChange}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#7B1FA2] focus:bg-white focus:outline-none font-medium cursor-pointer"
                    >
                      <option value="">-- Choose Registered Patient (or enter below) --</option>
                      {patients.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatShortPatientId(p.patientId, p.id)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Patient Name *</label>
                      <input
                        value={paymentForm.patientName}
                        onKeyDown={blockNumberKeyDown}
                        onChange={e => setPaymentForm({ ...paymentForm, patientName: sanitizeNameInput(e.target.value) })}
                        required
                        type="text"
                        placeholder="e.g. Hodan Jama"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-bold focus:ring-2 focus:ring-[#7B1FA2] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Patient ID</label>
                      <input
                        value={paymentForm.patientId}
                        onChange={e => setPaymentForm({ ...paymentForm, patientId: e.target.value })}
                        type="text"
                        placeholder="NH-0001"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-mono focus:ring-2 focus:ring-[#7B1FA2] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Attending Doctor</label>
                      <select
                        value={paymentForm.doctorName}
                        onChange={e => setPaymentForm({ ...paymentForm, doctorName: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#7B1FA2] focus:bg-white focus:outline-none cursor-pointer"
                      >
                        {availableDoctors.map(doc => (
                          <option key={doc.name} value={doc.name}>{doc.name} ({doc.dept})</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Department</label>
                      <input
                        value={paymentForm.department}
                        onKeyDown={blockNumberKeyDown}
                        onChange={e => setPaymentForm({ ...paymentForm, department: sanitizeNameInput(e.target.value) })}
                        type="text"
                        placeholder="Cardiology / General"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#7B1FA2] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Services / Perception Summary</label>
                    <input
                      value={paymentForm.servicesSummary}
                      onChange={e => setPaymentForm({ ...paymentForm, servicesSummary: e.target.value })}
                      type="text"
                      placeholder="Completed Consultation & Clinical Visit"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#7B1FA2] focus:bg-white focus:outline-none"
                    />
                  </div>

                  {/* Itemized Calculation & Interactive Breakdown Section */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[#7B1FA2] uppercase tracking-wider flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#7B1FA2] animate-ping"></span>
                        Itemized Perception & Services Fee Calculation
                      </span>
                      <span className="text-[10px] text-slate-500 italic hidden sm:inline">
                        Click any category below to view full details
                      </span>
                    </div>

                    {/* Three Interactive Category Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      {/* 1. Consultation ($) */}
                      <div
                        onClick={() => setActiveFeeDetail('consultation')}
                        className={`p-2 sm:p-2.5 rounded-xl border transition-all cursor-pointer ${activeFeeDetail === 'consultation' ? 'border-[#7B1FA2] bg-purple-50/70 shadow-sm ring-2 ring-[#7B1FA2]/30' : 'border-slate-200 bg-white hover:border-purple-300 hover:shadow-xs'}`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setActiveFeeDetail(prev => prev === 'consultation' ? null : 'consultation')
                          }}
                          className="w-full text-left flex items-center justify-between gap-1 mb-1.5 group cursor-pointer whitespace-nowrap overflow-hidden"
                          title="Click to inspect consultation doctor and visit details"
                        >
                          <span className="flex items-center gap-1 text-[10.5px] sm:text-[11px] font-bold text-slate-700 group-hover:text-[#7B1FA2] whitespace-nowrap shrink-0">
                            <span>🩺</span>
                            <span className="whitespace-nowrap">Consultation ($)</span>
                          </span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0 transition-all ${activeFeeDetail === 'consultation' ? 'bg-[#7B1FA2] text-white' : 'bg-purple-100 text-purple-700 group-hover:bg-purple-200'}`}>
                            {activeFeeDetail === 'consultation' ? 'Hide ▴' : 'Details ▾'}
                          </span>
                        </button>
                        <input
                          value={paymentForm.consultationFee}
                          onClick={(e) => {
                            e.stopPropagation()
                            setActiveFeeDetail('consultation')
                          }}
                          onFocus={() => setActiveFeeDetail('consultation')}
                          onKeyDown={blockNonDecimalKeyDown}
                          onChange={e => setPaymentForm({ ...paymentForm, consultationFee: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) })}
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.5"
                          className="w-full px-2.5 py-1.5 bg-slate-50/50 border border-slate-300 rounded-lg text-slate-900 text-xs font-bold focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#7B1FA2]"
                        />
                      </div>

                      {/* 2. Prescriptions ($) */}
                      <div
                        onClick={() => setActiveFeeDetail('prescriptions')}
                        className={`p-2 sm:p-2.5 rounded-xl border transition-all cursor-pointer ${activeFeeDetail === 'prescriptions' ? 'border-blue-600 bg-blue-50/70 shadow-sm ring-2 ring-blue-500/30' : 'border-slate-200 bg-white hover:border-blue-300 hover:shadow-xs'}`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setActiveFeeDetail(prev => prev === 'prescriptions' ? null : 'prescriptions')
                          }}
                          className="w-full text-left flex items-center justify-between gap-1 mb-1.5 group cursor-pointer whitespace-nowrap overflow-hidden"
                          title="Click to inspect all prescribed medications and full clinical details"
                        >
                          <span className="flex items-center gap-1 text-[10.5px] sm:text-[11px] font-bold text-slate-700 group-hover:text-blue-700 whitespace-nowrap shrink-0">
                            <span>💊</span>
                            <span className="whitespace-nowrap">Prescriptions ($)</span>
                          </span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0 transition-all ${activeFeeDetail === 'prescriptions' ? 'bg-blue-600 text-white' : 'bg-blue-100 text-blue-700 group-hover:bg-blue-200'}`}>
                            {paymentPatientItemizedDetails.prescriptions.items.length > 0
                              ? (activeFeeDetail === 'prescriptions' ? `${paymentPatientItemizedDetails.prescriptions.items.length} meds ▴` : `${paymentPatientItemizedDetails.prescriptions.items.length} meds ▾`)
                              : (activeFeeDetail === 'prescriptions' ? 'Hide ▴' : 'Details ▾')}
                          </span>
                        </button>
                        <input
                          value={paymentForm.rxFee}
                          onClick={(e) => {
                            e.stopPropagation()
                            setActiveFeeDetail('prescriptions')
                          }}
                          onFocus={() => setActiveFeeDetail('prescriptions')}
                          onKeyDown={blockNonDecimalKeyDown}
                          onChange={e => setPaymentForm({ ...paymentForm, rxFee: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) })}
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.5"
                          className="w-full px-2.5 py-1.5 bg-slate-50/50 border border-slate-300 rounded-lg text-slate-900 text-xs font-bold focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                        />
                      </div>

                      {/* 3. Lab Tests ($) */}
                      <div
                        onClick={() => setActiveFeeDetail('lab')}
                        className={`p-2 sm:p-2.5 rounded-xl border transition-all cursor-pointer ${activeFeeDetail === 'lab' ? 'border-amber-600 bg-amber-50/70 shadow-sm ring-2 ring-amber-500/30' : 'border-slate-200 bg-white hover:border-amber-300 hover:shadow-xs'}`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setActiveFeeDetail(prev => prev === 'lab' ? null : 'lab')
                          }}
                          className="w-full text-left flex items-center justify-between gap-1 mb-1.5 group cursor-pointer whitespace-nowrap overflow-hidden"
                          title="Click to inspect all ordered diagnostic laboratory tests"
                        >
                          <span className="flex items-center gap-1 text-[10.5px] sm:text-[11px] font-bold text-slate-700 group-hover:text-amber-800 whitespace-nowrap shrink-0">
                            <span>🧪</span>
                            <span className="whitespace-nowrap">Lab Tests ($)</span>
                          </span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0 transition-all ${activeFeeDetail === 'lab' ? 'bg-amber-600 text-white' : 'bg-amber-100 text-amber-800 group-hover:bg-amber-200'}`}>
                            {paymentPatientItemizedDetails.labTests.items.length > 0
                              ? (activeFeeDetail === 'lab' ? `${paymentPatientItemizedDetails.labTests.items.length} tests ▴` : `${paymentPatientItemizedDetails.labTests.items.length} tests ▾`)
                              : (activeFeeDetail === 'lab' ? 'Hide ▴' : 'Details ▾')}
                          </span>
                        </button>
                        <input
                          value={paymentForm.labFee}
                          onClick={(e) => {
                            e.stopPropagation()
                            setActiveFeeDetail('lab')
                          }}
                          onFocus={() => setActiveFeeDetail('lab')}
                          onKeyDown={blockNonDecimalKeyDown}
                          onChange={e => setPaymentForm({ ...paymentForm, labFee: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) })}
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.5"
                          className="w-full px-2.5 py-1.5 bg-slate-50/50 border border-slate-300 rounded-lg text-slate-900 text-xs font-bold focus:bg-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>
                    </div>

                    {/* Expandable Slide-Down Breakdown Panel */}
                    {activeFeeDetail && (
                      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-3 transition-all duration-300">
                        {/* Breakdown Title & Close Button */}
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm">
                              {activeFeeDetail === 'consultation' && '🩺'}
                              {activeFeeDetail === 'prescriptions' && '💊'}
                              {activeFeeDetail === 'lab' && '🧪'}
                            </span>
                            <div>
                              <h4 className="text-xs font-extrabold text-slate-900">
                                {activeFeeDetail === 'consultation' && 'Consultation & Clinical Visit Breakdown'}
                                {activeFeeDetail === 'prescriptions' && 'Prescribed Medications Full Clinical Breakdown'}
                                {activeFeeDetail === 'lab' && 'Diagnostic Laboratory Tests Breakdown'}
                              </h4>
                              <p className="text-[10px] text-slate-500">
                                Patient: <span className="font-bold text-slate-700">{paymentForm.patientName || 'No Patient Selected'}</span> {paymentForm.patientId ? `(${paymentForm.patientId})` : ''}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveFeeDetail(null)}
                            className="text-slate-400 hover:text-slate-700 text-xs font-bold px-2 py-0.5 rounded-md hover:bg-slate-100 cursor-pointer"
                          >
                            ✕ Close
                          </button>
                        </div>

                        {/* Detail 1: Consultation */}
                        {activeFeeDetail === 'consultation' && (
                          <div className="space-y-3">
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 bg-slate-50 p-2.5 rounded-xl text-[11px]">
                              <div>
                                <span className="text-slate-500 block text-[10px]">Attending Doctor</span>
                                <span className="font-bold text-slate-800">{paymentPatientItemizedDetails.consultation.doctor}</span>
                              </div>
                              <div>
                                <span className="text-slate-500 block text-[10px]">Department</span>
                                <span className="font-bold text-slate-800">{paymentPatientItemizedDetails.consultation.department}</span>
                              </div>
                              <div>
                                <span className="text-slate-500 block text-[10px]">Visit Date & Time</span>
                                <span className="font-bold text-slate-800">{paymentPatientItemizedDetails.consultation.date} • {paymentPatientItemizedDetails.consultation.time}</span>
                              </div>
                            </div>

                            <div className="bg-purple-50/50 border border-purple-100 p-2.5 rounded-xl text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <span className="text-[10px] font-semibold text-purple-900 block uppercase">Visit Reason / Clinical Service</span>
                                <p className="font-bold text-slate-800">{paymentPatientItemizedDetails.consultation.reason}</p>
                              </div>
                              <div className="flex items-center gap-2 self-end sm:self-center">
                                <span className="text-xs font-extrabold text-[#7B1FA2]">
                                  ${Number(paymentPatientItemizedDetails.consultation.fee).toFixed(2)} USD
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setPaymentForm(prev => ({ ...prev, consultationFee: paymentPatientItemizedDetails.consultation.fee }))}
                                  className="px-2.5 py-1 bg-[#7B1FA2] hover:bg-[#6A1B9A] text-white rounded-lg text-[10px] font-bold shadow-xs cursor-pointer"
                                >
                                  ✓ Apply to Bill
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Detail 2: Prescriptions Full Clinical View */}
                        {activeFeeDetail === 'prescriptions' && (
                          <div className="space-y-3">
                            {/* Prescription Header Bar with Action Buttons */}
                            <div className="bg-blue-50/80 border border-blue-200/80 p-2.5 rounded-xl flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2">
                                <span className="text-base">💊</span>
                                <div>
                                  <span className="text-[11px] font-extrabold text-blue-900 block">
                                    {paymentPatientItemizedDetails.prescriptions.items.length > 0
                                      ? `${paymentPatientItemizedDetails.prescriptions.items.length} Prescribed Medications Found`
                                      : 'Prescriptions & Clinical Orders'}
                                  </span>
                                  <span className="text-[9px] text-blue-700">
                                    Inspect dosage, administration instructions, quantities and medication fees
                                  </span>
                                </div>
                              </div>
                              {paymentPatientItemizedDetails.prescriptions.items.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const firstItem = paymentPatientItemizedDetails.prescriptions.items[0]
                                    setViewingPrescriptionDetail({
                                      patientName: paymentForm.patientName,
                                      patientId: paymentForm.patientId,
                                      doctorName: firstItem?.doctor || paymentForm.doctorName,
                                      department: paymentForm.department || 'General Medicine',
                                      date: firstItem?.date || 'Today',
                                      rxId: firstItem?.rxId || 'RX-2026-OFFICIAL',
                                      items: paymentPatientItemizedDetails.prescriptions.items,
                                      totalCost: paymentPatientItemizedDetails.prescriptions.totalCost
                                    })
                                  }}
                                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-bold shadow-xs flex items-center gap-1 cursor-pointer transition-all hover:scale-[1.02]"
                                >
                                  <span>📄</span>
                                  <span>View Full Rx Sheet</span>
                                </button>
                              )}
                            </div>

                            {paymentPatientItemizedDetails.prescriptions.items.length > 0 ? (
                              <>
                                <div className="max-h-60 overflow-y-auto space-y-2.5 pr-1">
                                  {paymentPatientItemizedDetails.prescriptions.items.map((item, idx) => (
                                    <div
                                      key={item.id || idx}
                                      onClick={() => {
                                        setViewingPrescriptionDetail({
                                          patientName: paymentForm.patientName,
                                          patientId: paymentForm.patientId,
                                          doctorName: item.doctor || paymentForm.doctorName,
                                          department: paymentForm.department || 'General Medicine',
                                          date: item.date || 'Today',
                                          rxId: item.rxId || `RX-${item.id}`,
                                          items: [item],
                                          totalCost: item.totalPrice
                                        })
                                      }}
                                      className="p-3 rounded-xl border border-blue-100 bg-white hover:border-blue-300 hover:bg-blue-50/40 transition-all cursor-pointer shadow-2xs group"
                                    >
                                      <div className="flex items-start justify-between gap-2">
                                        <div className="space-y-1 min-w-0">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="text-[12px] font-black text-slate-900 group-hover:text-blue-700 transition-colors">
                                              {item.name}
                                            </span>
                                            {item.strength && (
                                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-100 font-bold text-blue-800">
                                                {item.strength}
                                              </span>
                                            )}
                                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-100 font-semibold text-slate-700">
                                              {item.dosageForm || 'Tablet'}
                                            </span>
                                            <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold ${String(item.status).toLowerCase().includes('dispense')
                                                ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                                                : 'bg-amber-100 text-amber-700 border border-amber-200'
                                              }`}>
                                              ● {item.status}
                                            </span>
                                          </div>

                                          {/* Clinical Specs Grid */}
                                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1 text-[10px] text-slate-600">
                                            <div>
                                              <span className="text-slate-400 block text-[9px]">Dose &amp; Route:</span>
                                              <span className="font-bold text-slate-800">{item.dosage || 'Standard'} • {item.route || 'Oral'}</span>
                                            </div>
                                            <div>
                                              <span className="text-slate-400 block text-[9px]">Frequency:</span>
                                              <span className="font-bold text-slate-800">{item.frequency || 'Daily'}</span>
                                            </div>
                                            <div>
                                              <span className="text-slate-400 block text-[9px]">Duration:</span>
                                              <span className="font-bold text-slate-800">{item.duration || '7 Days'}</span>
                                            </div>
                                            <div>
                                              <span className="text-slate-400 block text-[9px]">Prescribed Qty:</span>
                                              <span className="font-bold text-slate-800">{item.quantity} units</span>
                                            </div>
                                          </div>

                                          {/* Directions / Instructions Alert */}
                                          {item.instructions && (
                                            <div className="mt-1.5 p-1.5 rounded-lg bg-amber-50/80 border border-amber-200/80 text-[10px] text-amber-900 flex items-start gap-1.5">
                                              <span className="text-amber-700 font-bold shrink-0">💡 Directions:</span>
                                              <span className="font-medium italic">{item.instructions}</span>
                                            </div>
                                          )}

                                          <div className="flex items-center gap-3 pt-0.5 text-[9px] text-slate-400">
                                            <span>👨‍⚕️ Prescribed by <strong className="text-slate-600">{item.doctor}</strong></span>
                                            <span>📅 {item.date}</span>
                                            <span>🏷️ Code: <strong className="text-blue-600">{item.rxId}</strong></span>
                                          </div>
                                        </div>

                                        {/* Price Column & Quick Sheet Button */}
                                        <div className="text-right shrink-0 flex flex-col items-end justify-between self-stretch">
                                          <div>
                                            <span className="block text-[10px] text-slate-500 font-medium">
                                              {item.quantity} × ${Number(item.unitPrice).toFixed(2)}
                                            </span>
                                            <span className="text-xs font-black text-blue-700">
                                              ${Number(item.totalPrice).toFixed(2)} USD
                                            </span>
                                          </div>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation()
                                              setViewingPrescriptionDetail({
                                                patientName: paymentForm.patientName,
                                                patientId: paymentForm.patientId,
                                                doctorName: item.doctor || paymentForm.doctorName,
                                                department: paymentForm.department || 'General Medicine',
                                                date: item.date || 'Today',
                                                rxId: item.rxId || `RX-${item.id}`,
                                                items: [item],
                                                totalCost: item.totalPrice
                                              })
                                            }}
                                            className="mt-2 text-[9px] font-bold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded border border-blue-200 transition-colors"
                                          >
                                            🔍 View Rx Sheet
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                <div className="pt-2 border-t border-slate-200 flex items-center justify-between bg-blue-50/50 -mx-3.5 -mb-3.5 p-3 rounded-b-2xl">
                                  <div>
                                    <span className="text-xs font-bold text-slate-700 block">
                                      Total Medication Cost ({paymentPatientItemizedDetails.prescriptions.items.length} items):
                                    </span>
                                    <span className="text-[10px] text-blue-600">
                                      Click any medication above to view full clinical sheet
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-sm font-extrabold text-blue-700">
                                      ${Number(paymentPatientItemizedDetails.prescriptions.totalCost).toFixed(2)} USD
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setPaymentForm(prev => ({ ...prev, rxFee: paymentPatientItemizedDetails.prescriptions.totalCost }))}
                                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-bold shadow-xs cursor-pointer transition-all"
                                    >
                                      ✓ Apply to Bill
                                    </button>
                                  </div>
                                </div>
                              </>
                            ) : (
                              <div className="py-3 px-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                                <div className="text-center space-y-1">
                                  <span className="text-xl block">💊</span>
                                  <p className="font-bold text-slate-800 text-xs">
                                    {paymentForm.patientName
                                      ? `No Prescriptions Recorded for ${paymentForm.patientName}`
                                      : 'No Patient Selected'}
                                  </p>
                                  <p className="text-[10px] text-slate-500">
                                    Select a patient above or pick a recent prescription below to automatically inspect all medication details.
                                  </p>
                                </div>

                                {/* Recent Hospital Prescriptions Table for Quick Selection */}
                                {prescriptions.length > 0 && (
                                  <div className="space-y-1.5 pt-2 border-t border-slate-200">
                                    <span className="text-[10px] font-bold text-slate-700 block uppercase tracking-wider">
                                      Recent Hospital Prescriptions (1-Click Inspect):
                                    </span>
                                    <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                                      {prescriptions.slice(0, 5).map((rx: any) => {
                                        const rxMed = Array.isArray(rx.items) && rx.items.length > 0
                                          ? rx.items.map((i: any) => i.medicine_name).join(', ')
                                          : (rx.medication || 'Medication')
                                        const rxCost = Number(rx.total_amount) > 0 ? Number(rx.total_amount) : 15.0
                                        return (
                                          <div
                                            key={rx.id}
                                            className="flex items-center justify-between p-2 rounded-lg bg-white border border-slate-200 hover:border-blue-300 hover:bg-blue-50/50 transition-all text-[11px]"
                                          >
                                            <div className="min-w-0 pr-2">
                                              <p className="font-bold text-slate-800 truncate">
                                                {rx.patient_name || rx.patientName || 'Patient'}
                                                <span className="text-[9px] font-semibold text-slate-500 ml-1">
                                                  ({rx.patient_id || rx.patientId})
                                                </span>
                                              </p>
                                              <p className="text-[10px] text-blue-700 truncate">💊 {rxMed}</p>
                                            </div>
                                            <div className="flex items-center gap-1.5 shrink-0">
                                              <span className="font-bold text-slate-700 text-[10px]">
                                                ${rxCost.toFixed(2)}
                                              </span>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  const matchingPat = patients.find(p =>
                                                    String(p.id) === String(rx.patient_id) ||
                                                    (p.patientId && String(p.patientId).toLowerCase() === String(rx.patient_id).toLowerCase()) ||
                                                    (p.name && p.name.toLowerCase() === String(rx.patient_name || '').toLowerCase())
                                                  )
                                                  if (matchingPat) {
                                                    onPaymentPatientChange({ target: { value: String(matchingPat.id) } } as any)
                                                  } else {
                                                    setPaymentForm(prev => ({
                                                      ...prev,
                                                      selectedPatientId: String(rx.patient_id || ''),
                                                      patientName: rx.patient_name || '',
                                                      patientId: rx.patient_id || '',
                                                      doctorName: rx.doctor_name || prev.doctorName,
                                                      rxFee: rxCost
                                                    }))
                                                  }
                                                  setActiveFeeDetail('prescriptions')
                                                }}
                                                className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white font-bold text-[9px] transition-colors cursor-pointer"
                                              >
                                                Select ➔
                                              </button>
                                            </div>
                                          </div>
                                        )
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Detail 3: Lab Tests */}
                        {activeFeeDetail === 'lab' && (
                          <div className="space-y-2.5">
                            {paymentPatientItemizedDetails.labTests.items.length > 0 ? (
                              <>
                                <div className="max-h-48 overflow-y-auto space-y-2 pr-1 divide-y divide-slate-100">
                                  {paymentPatientItemizedDetails.labTests.items.map((item, idx) => (
                                    <div key={item.id || idx} className="pt-2 first:pt-0 flex items-start justify-between gap-2">
                                      <div className="space-y-0.5 min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span className="font-bold text-slate-900 text-[11px]">{item.testName}</span>
                                          <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold ${item.urgency === 'STAT' || item.urgency === 'Urgent' ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>
                                            {item.urgency}
                                          </span>
                                          <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold ${item.status === 'Completed' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                            {item.status}
                                          </span>
                                        </div>
                                        <p className="text-[9px] text-slate-400">
                                          Ordered by {item.doctor} • Date: {item.date}
                                        </p>
                                      </div>
                                      <div className="text-right shrink-0">
                                        <span className="text-xs font-bold text-amber-800">
                                          ${Number(item.price).toFixed(2)} USD
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                <div className="pt-2 border-t border-slate-200 flex items-center justify-between bg-amber-50/50 -mx-3.5 -mb-3.5 p-3 rounded-b-2xl">
                                  <span className="text-xs font-bold text-slate-700">
                                    Total Lab Tests Fee ({paymentPatientItemizedDetails.labTests.items.length} tests):
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <span className="text-sm font-extrabold text-amber-800">
                                      ${Number(paymentPatientItemizedDetails.labTests.totalCost).toFixed(2)} USD
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setPaymentForm(prev => ({ ...prev, labFee: paymentPatientItemizedDetails.labTests.totalCost }))}
                                      className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[10px] font-bold shadow-xs cursor-pointer"
                                    >
                                      ✓ Apply to Bill
                                    </button>
                                  </div>
                                </div>
                              </>
                            ) : (
                              <div className="py-4 text-center text-slate-500 bg-slate-50 rounded-xl space-y-1">
                                <span className="text-2xl block">🧪</span>
                                <p className="font-semibold text-slate-700">No Lab Tests Ordered</p>
                                <p className="text-[10px] text-slate-500">
                                  Diagnostic tests requested by the attending doctor will automatically appear here.
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Calculated Total Money Summary Bar */}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-200 font-bold text-xs">
                      <div className="flex items-center gap-2">
                        <span className="text-slate-600">Calculated Total Money:</span>
                        <span className="text-[10px] text-slate-400 font-normal">
                          (${Number(paymentForm.consultationFee || 0).toFixed(2)} + ${Number(paymentForm.rxFee || 0).toFixed(2)} + ${Number(paymentForm.labFee || 0).toFixed(2)})
                        </span>
                      </div>
                      <span className="text-base font-black text-[#388E3C]">${calculatedTotalMoney.toFixed(2)} USD</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Payment Method</label>
                      <select
                        value={paymentForm.method}
                        onChange={e => setPaymentForm({ ...paymentForm, method: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#7B1FA2] focus:bg-white focus:outline-none cursor-pointer"
                      >
                        <option value="EVC Plus">EVC Plus</option>
                        <option value="Zaad">Zaad</option>
                        <option value="eDahab">eDahab</option>
                        <option value="Cash">Cash</option>
                        <option value="Credit Card">Credit Card</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Payment Status</label>
                      <select
                        value={paymentForm.status}
                        onChange={e => setPaymentForm({ ...paymentForm, status: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#7B1FA2] focus:bg-white focus:outline-none cursor-pointer"
                      >
                        <option value="Paid">Paid</option>
                        <option value="Pending">Pending</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Modal Pinned Footer */}
                <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-end gap-3 shrink-0 bg-slate-50/80">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold border border-slate-200 cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-xl bg-[#7B1FA2] hover:bg-[#6A1B9A] text-white font-extrabold shadow-md cursor-pointer transition-all disabled:opacity-50"
                  >
                    {saving ? 'Processing...' : 'Save Payment & Issue Receipt'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* 3.5 Edit Payment Modal */}
        {activeModal === 'edit_payment' && editingPayment && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 text-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-slate-900">Edit Payment Record</h3>
                <button onClick={closeModal} className="text-slate-400 hover:text-slate-700 text-sm font-bold">✕</button>
              </div>

              <form onSubmit={saveEditedPayment} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Patient Name</label>
                  <input
                    value={editingPayment.patient_name || editingPayment.patientName || ''}
                    onKeyDown={blockNumberKeyDown}
                    onChange={e => {
                      const clean = sanitizeNameInput(e.target.value)
                      setEditingPayment({ ...editingPayment, patient_name: clean, patientName: clean })
                    }}
                    required
                    type="text"
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-bold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Total Amount ($)</label>
                    <input
                      value={editingPayment.amount ?? ''}
                      onKeyDown={blockNonDecimalKeyDown}
                      onChange={e => setEditingPayment({ ...editingPayment, amount: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) })}
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.5"
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-extrabold text-[#388E3C]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Status</label>
                    <select
                      value={editingPayment.status || 'Paid'}
                      onChange={e => setEditingPayment({ ...editingPayment, status: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-bold"
                    >
                      <option value="Paid">Paid</option>
                      <option value="Pending">Pending</option>
                      <option value="Unpaid">Unpaid</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Method</label>
                  <select
                    value={editingPayment.payment_method || editingPayment.method || 'EVC Plus'}
                    onChange={e => setEditingPayment({ ...editingPayment, payment_method: e.target.value, method: e.target.value })}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900"
                  >
                    <option value="EVC Plus">EVC Plus</option>
                    <option value="Zaad">Zaad</option>
                    <option value="eDahab">eDahab</option>
                    <option value="Cash">Cash</option>
                    <option value="Credit Card">Credit Card</option>
                    <option value="Unpaid">Unpaid</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Services Summary</label>
                  <input
                    value={editingPayment.services_summary || editingPayment.servicesSummary || ''}
                    onChange={e => setEditingPayment({ ...editingPayment, services_summary: e.target.value, servicesSummary: e.target.value })}
                    type="text"
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                  <button type="button" onClick={closeModal} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold">Cancel</button>
                  <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#7B1FA2] text-white font-extrabold shadow-md">Save Changes</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* 4. Notice Board Modal */}
        {activeModal === 'notice' && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-5 text-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-[#00ACC1]"></span>
                  Add Hospital Notice
                </h3>
                <button onClick={closeModal} className="text-slate-400 hover:text-slate-700 text-sm">✕</button>
              </div>

              <form onSubmit={submitNotice} className="space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Notice Title *</label>
                  <input
                    value={noticeForm.title}
                    onChange={e => setNoticeForm({ ...noticeForm, title: e.target.value })}
                    required
                    type="text"
                    placeholder="e.g. Hospital Morning Staff Shift Briefing"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#00ACC1] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Notice Details *</label>
                  <textarea
                    value={noticeForm.content}
                    onChange={e => setNoticeForm({ ...noticeForm, content: e.target.value })}
                    required
                    rows={3}
                    placeholder="Notice message contents..."
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#00ACC1] focus:bg-white focus:outline-none resize-none"
                  ></textarea>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Type</label>
                    <select
                      value={noticeForm.type}
                      onChange={e => setNoticeForm({ ...noticeForm, type: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#00ACC1] focus:bg-white focus:outline-none"
                    >
                      <option value="General">General</option>
                      <option value="Alert">Alert</option>
                      <option value="Event">Event</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Audience</label>
                    <select
                      value={noticeForm.targetRole}
                      onChange={e => setNoticeForm({ ...noticeForm, targetRole: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#00ACC1] focus:bg-white focus:outline-none"
                    >
                      <option value="ALL">All Hospital Staff</option>
                      <option value="DOCTOR">Doctors Only</option>
                      <option value="NURSE">Nurses Only</option>
                      <option value="RECEPTIONIST">Receptionists Only</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                  <button type="button" onClick={closeModal} className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold border border-slate-200">Cancel</button>
                  <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#00ACC1] hover:bg-[#00838F] text-white font-extrabold shadow-md">Publish Notice</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* 5. Dedicated Patient Queue Card Printing Modal */}
        {activeModal === 'print_card' && selectedPatientForPrint && (() => {
          const rawPatId = formatShortPatientId(selectedPatientForPrint.patientId || selectedPatientForPrint.patient_id, selectedPatientForPrint.id).replace(/^#+/, '')
          const patientFullName = selectedPatientForPrint.name || selectedPatientForPrint.full_name || selectedPatientForPrint.patient_name || selectedPatientForPrint.patientName || 'Patient'
          const patientPhone = selectedPatientForPrint.phone || 'N/A'

          const matchedQueue = selectedPatientForPrint.matchedQueueVisit || getPatientActiveQueueVisit(selectedPatientForPrint)
          const rawToken = matchedQueue?.tokenNo || matchedQueue?.token_no || selectedPatientForPrint.tokenNo || selectedPatientForPrint.token_no || rawPatId
          const tokenNumber = String(rawToken).replace(/^#+/, '')
          const queueDoctor = matchedQueue?.doctor_name || matchedQueue?.doctor || selectedPatientForPrint.assigned_doctor || selectedPatientForPrint.doctor || 'Unassigned'
          const cleanDoctor = (queueDoctor && queueDoctor !== 'Unassigned' && queueDoctor !== 'UNASSIGNED') ? queueDoctor : 'Unassigned / Pending Consultation'
          const departmentName = matchedQueue?.department || 'General Consultation'

          const cardData: PatientQueueCardData = {
            hospitalName: HOSPITAL_INFO.name,
            hospitalLogoUrl: '/hospital-logo-color.png',
            patientName: patientFullName,
            patientId: rawPatId,
            doctorName: cleanDoctor,
            phone: patientPhone,
            date: currentDateFormatted || new Date().toLocaleDateString(),
            queueNumber: tokenNumber,
            department: departmentName
          }

          return (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto print:hidden">
              <div className="bg-white border border-slate-200 rounded-3xl max-w-sm w-full p-5 sm:p-6 shadow-2xl space-y-4 text-slate-900 animate-in fade-in zoom-in-95 duration-200 my-auto">

                {/* Card Container Preview */}
                <div className="border-2 border-dashed border-slate-300 rounded-2xl p-4 bg-white text-center space-y-3">
                  {/* Executive Top Accent */}
                  <div className="h-1.5 -mx-4 -mt-4 mb-2 rounded-t-xl bg-gradient-to-r from-[#7A1638] via-[#9F1239] to-[#0F2D59]" />
                  {/* Hospital Header */}
                  <div className="border-b-2 border-dashed border-slate-300 pb-2.5 space-y-1">
                    <div className="flex justify-center">
                      <img
                        src="/hospital-logo-color.png"
                        alt={HOSPITAL_INFO.name}
                        className="h-10 w-auto object-contain"
                        onError={(e) => { (e.target as HTMLElement).style.display = 'none' }}
                      />
                    </div>
                    <h3 className="font-black text-xs uppercase tracking-tight text-[#0F2D59] mt-1">
                      {HOSPITAL_INFO.name}
                    </h3>
                    <p className="text-[9px] font-semibold text-slate-500">{HOSPITAL_INFO.tagline}</p>
                    <span className="inline-block px-3 py-0.5 rounded-full bg-[#FDF2F5] text-[#7A1638] text-[9px] font-extrabold tracking-wide uppercase border border-[#F3C6D3]">
                      Patient Queue Card
                    </span>
                  </div>

                  {/* Queue Number Hero Box */}
                  <div className="p-3 bg-slate-50 border-2 border-slate-900 rounded-xl text-center">
                    <div className="text-[9px] uppercase tracking-widest font-extrabold text-slate-500">QUEUE NO.</div>
                    <div className="text-3xl font-black text-slate-900 tracking-wider font-mono my-0.5">
                      #{tokenNumber}
                    </div>
                    <div className="text-[9.5px] font-bold text-blue-600 uppercase tracking-tight">
                      {departmentName}
                    </div>
                  </div>

                  {/* Core Patient Details (Only Required Items) */}
                  <div className="space-y-1.5 text-left text-xs bg-slate-50/50 p-2.5 rounded-xl border border-slate-200">
                    <div className="flex items-center justify-between gap-2 border-b border-dotted border-slate-200 pb-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase shrink-0">Patient:</span>
                      <span className="font-extrabold text-slate-900 truncate text-right">{patientFullName}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-dotted border-slate-200 pb-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase shrink-0">Patient ID / MRN:</span>
                      <span className="font-mono font-bold text-blue-700 shrink-0">#{rawPatId}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-dotted border-slate-200 pb-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase shrink-0">Doctor:</span>
                      <span className="font-semibold text-slate-800 truncate text-right">{cleanDoctor}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-dotted border-slate-200 pb-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase shrink-0">Phone:</span>
                      <span className="font-mono font-semibold text-slate-800 shrink-0">{patientPhone}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] font-bold text-slate-500 uppercase shrink-0">Date:</span>
                      <span className="font-medium text-slate-700 text-right">{currentDateFormatted || new Date().toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>

                {/* Modal Actions */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-colors cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await printPatientQueueCardPure(cardData)
                    }}
                    className="flex-1 py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
                  >
                    <span>🖨 Print Queue Card</span>
                  </button>
                </div>

              </div>
            </div>
          )
        })()}

        {/* 5.1 Dedicated Appointment Slip Printing Modal */}
        {activeModal === 'print_appointment_slip' && selectedAppointmentForPrint && (() => {
          const slipData = selectedAppointmentForPrint

          return (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto print:hidden">
              <div className="bg-white border border-slate-200 rounded-3xl max-w-sm w-full p-5 sm:p-6 shadow-2xl space-y-4 text-slate-900 animate-in fade-in zoom-in-95 duration-200 my-auto">

                {/* Slip Container Preview */}
                <div className="border-2 border-slate-200 rounded-2xl overflow-hidden bg-white text-center shadow-xs">
                  <div className="h-1.5 w-full bg-gradient-to-r from-[#7A1638] via-[#9F1239] to-[#0F2D59]" />
                  <div className="p-4 space-y-3">
                  {/* Hospital Header */}
                  <div className="border-b-2 border-dashed border-slate-300 pb-2.5 space-y-1">
                    <div className="flex justify-center">
                      <img
                        src={slipData.hospitalLogoUrl || "/hospital-logo-color.png"}
                        alt={slipData.hospitalName || HOSPITAL_INFO.name}
                        className="h-10 w-auto object-contain"
                        onError={(e) => { (e.target as HTMLElement).style.display = 'none' }}
                      />
                    </div>
                    <h3 className="font-black text-xs uppercase tracking-tight text-[#0F2D59] mt-1">
                      {slipData.hospitalName || HOSPITAL_INFO.name}
                    </h3>
                    <p className="text-[9px] font-semibold text-slate-500">{HOSPITAL_INFO.tagline}</p>
                    <span className="inline-block px-3 py-0.5 rounded-full bg-sky-50 text-sky-700 text-[9px] font-extrabold tracking-wide uppercase border border-sky-200">
                      Appointment Slip
                    </span>
                  </div>

                  {/* Appointment ID Hero Box */}
                  <div className="p-2.5 bg-slate-50 border border-slate-900 rounded-xl text-center">
                    <div className="text-[8.5px] uppercase tracking-widest font-extrabold text-slate-500">Appointment ID</div>
                    <div className="text-xl font-black text-slate-900 tracking-wider font-mono my-0.5">
                      APT-{String(slipData.appointmentId).replace(/^APT-?/i, '').padStart(4, '0')}
                    </div>
                  </div>

                  {/* Core Appointment Details (Without Patient ID) */}
                  <div className="space-y-1.5 text-left text-xs bg-slate-50/50 p-2.5 rounded-xl border border-slate-200">
                    <div className="flex items-center justify-between gap-2 border-b border-dotted border-slate-200 pb-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase shrink-0">Patient:</span>
                      <span className="font-extrabold text-slate-900 truncate text-right">{slipData.patientName}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-dotted border-slate-200 pb-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase shrink-0">Doctor:</span>
                      <span className="font-semibold text-slate-800 truncate text-right">{slipData.doctorName || 'Attending Doctor'}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-dotted border-slate-200 pb-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase shrink-0">Department:</span>
                      <span className="font-medium text-slate-800 truncate text-right">{slipData.department || slipData.visitType || 'General Medicine'}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-dotted border-slate-200 pb-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase shrink-0">Date:</span>
                      <span className="font-mono font-bold text-slate-900 text-right">{slipData.appointmentDate}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-dotted border-slate-200 pb-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase shrink-0">Time:</span>
                      <span className="font-mono font-bold text-sky-700 text-right">{slipData.appointmentTime}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-dotted border-slate-200 pb-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase shrink-0">Fee:</span>
                      <span className="font-mono font-semibold text-slate-800 text-right">
                        {Number(slipData.fee) > 0 ? `$${Number(slipData.fee).toFixed(2)}` : 'Free (Complimentary)'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] font-bold text-slate-500 uppercase shrink-0">Payment:</span>
                      <span className={`font-mono font-bold text-right ${slipData.paymentStatus === 'Paid' || slipData.paymentStatus === 'PAID'
                          ? 'text-emerald-600'
                          : (slipData.paymentStatus === 'Free' || Number(slipData.fee) === 0 ? 'text-slate-600' : 'text-amber-600')
                        }`}>
                        {Number(slipData.fee) === 0 ? 'FREE' : (slipData.paymentStatus?.toUpperCase() || 'PAID')}{slipData.paymentMethod ? ` (${slipData.paymentMethod})` : ''}
                      </span>
                    </div>
                  </div>

                  {/* Footer Note with Hospital Helpline */}
                  <div className="text-[9px] text-slate-500 text-center space-y-0.5 pt-2 border-t border-dashed border-slate-300">
                    <p className="font-black text-[#7A1638] uppercase tracking-wide">PLEASE ARRIVE 15 MINUTES EARLY</p>
                    <p className="text-[8.5px] text-slate-500">{HOSPITAL_INFO.address}</p>
                    <p className="text-slate-800 font-mono font-bold text-[9.5px]">
                      Helpline: {HOSPITAL_INFO.phone}
                    </p>
                  </div>
                  </div>
                </div>

                {/* Modal Actions */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-colors cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await printAppointmentSlipPure(slipData)
                    }}
                    className="flex-1 py-2 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-xs shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
                  >
                    <span>🖨 Print Appointment Slip</span>
                  </button>
                </div>

              </div>
            </div>
          )
        })()}

        {/* 6. Printable Official Receipt / Invoice Modal */}
        {activeModal === 'print_invoice' && selectedInvoice && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full overflow-hidden shadow-2xl text-slate-900 my-auto">
              <div className="h-1.5 w-full bg-gradient-to-r from-[#7A1638] via-[#9F1239] to-[#0F2D59]" />
              <div className="p-6 space-y-4">
              <div className="border-b-2 border-dashed border-slate-300 pb-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/hospital-logo-color.png"
                    alt={HOSPITAL_INFO.name}
                    className="h-10 w-auto object-contain shrink-0"
                    onError={(e) => { (e.target as HTMLElement).style.display = 'none' }}
                  />
                  <div>
                    <h3 className="font-black text-sm text-[#0F2D59] uppercase leading-tight">{HOSPITAL_INFO.name}</h3>
                    <p className="text-[10px] text-slate-500 font-semibold">Official Payment Receipt &amp; Bill</p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border ${selectedInvoice.status === 'Paid' || selectedInvoice.status === 'Completed'
                      ? 'bg-[#388E3C]/15 text-[#2E7D32] border-[#388E3C]/30'
                      : 'bg-[#FFA000]/15 text-[#B76E00] border-[#FFA000]/30'
                    }`}>
                    {selectedInvoice.status || 'PAID'}
                  </span>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Patient:</span>
                  <span className="font-bold text-slate-900">{selectedInvoice.patient_name || selectedInvoice.patientName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Doctor / Department:</span>
                  <span className="font-bold text-slate-800">{selectedInvoice.doctor_name || selectedInvoice.doctorName || 'Attending Doctor'} ({selectedInvoice.department || 'Cardiology'})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Payment Method:</span>
                  <span className="font-mono font-bold text-slate-800">{selectedInvoice.payment_method || selectedInvoice.method || 'EVC Plus'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Date:</span>
                  <span className="font-mono text-slate-600">{selectedInvoice.date || currentDateFormatted}</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                <div className="flex justify-between font-bold border-b border-slate-200 pb-1 text-slate-600">
                  <span>Service Description</span>
                  <span>Amount ($)</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>{selectedInvoice.services_summary || selectedInvoice.servicesSummary || 'Clinical Consultation & Prescription Medication'}</span>
                  <span>${Number(selectedInvoice.consultationFee || selectedInvoice.amount || 25).toFixed(2)}</span>
                </div>
                {selectedInvoice.rxFee > 0 && (
                  <div className="flex justify-between text-slate-700">
                    <span>Pharmacy / Prescriptions</span>
                    <span>${Number(selectedInvoice.rxFee).toFixed(2)}</span>
                  </div>
                )}
                {selectedInvoice.labFee > 0 && (
                  <div className="flex justify-between text-slate-700">
                    <span>Laboratory Testing</span>
                    <span>${Number(selectedInvoice.labFee).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-slate-300 font-extrabold text-sm text-[#388E3C]">
                  <span>Total Amount:</span>
                  <span>${Number(selectedInvoice.amount || 25).toFixed(2)} USD</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={closeModal} className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 cursor-pointer">Close</button>
                <button
                  type="button"
                  onClick={async () => {
                    const lineItems: Array<{ label: string; amount: number }> = []
                    lineItems.push({
                      label: selectedInvoice.services_summary || selectedInvoice.servicesSummary || 'Clinical Consultation & Service',
                      amount: Number(selectedInvoice.consultationFee || selectedInvoice.amount || 0),
                    })
                    if (Number(selectedInvoice.rxFee) > 0) lineItems.push({ label: 'Pharmacy / Prescriptions', amount: Number(selectedInvoice.rxFee) })
                    if (Number(selectedInvoice.labFee) > 0) lineItems.push({ label: 'Laboratory Testing', amount: Number(selectedInvoice.labFee) })
                    await printPaymentReceiptPure({
                      invoiceNo: selectedInvoice.invoice_no || selectedInvoice.invoiceNo || `INV-${selectedInvoice.id || Date.now().toString().slice(-6)}`,
                      patientName: selectedInvoice.patient_name || selectedInvoice.patientName || 'Patient',
                      patientId: selectedInvoice.patient_id || selectedInvoice.patientId || null,
                      doctorName: selectedInvoice.doctor_name || selectedInvoice.doctorName || null,
                      department: selectedInvoice.department || 'Outpatient Department',
                      serviceSummary: selectedInvoice.services_summary || selectedInvoice.servicesSummary,
                      items: lineItems,
                      amount: Number(selectedInvoice.amount || 0),
                      subtotal: Number(selectedInvoice.subtotal ?? selectedInvoice.amount ?? 0),
                      discount: Number(selectedInvoice.discount || 0),
                      paymentMethod: selectedInvoice.payment_method || selectedInvoice.method || 'Cash',
                      status: selectedInvoice.status || 'Paid',
                      date: selectedInvoice.created_at || selectedInvoice.date || new Date(),
                      cashierName: selectedInvoice.received_by_name || userName,
                    })
                  }}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#7A1638] hover:bg-[#5E102B] text-white font-extrabold text-xs shadow-md flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                >
                  <span>🖨 Print Official Receipt</span>
                </button>
              </div>
              </div>
            </div>
          </div>
        )}

        {/* 6b. Edit Patient Modal */}
        {activeModal === 'edit_patient' && editingPatient && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-2xl w-full shadow-2xl flex flex-col max-h-[90vh] overflow-hidden text-slate-900 animate-in fade-in zoom-in-95 duration-200">
              {/* Modal Header */}
              <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between shrink-0 bg-white">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-blue-100 text-[#1E88E5] flex items-center justify-center font-bold text-sm">
                    👤
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-extrabold text-slate-900 leading-tight">
                        Edit Patient Registration
                      </h3>
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#1E88E5] font-mono text-[11px] font-extrabold border border-blue-200">
                        #{formatShortPatientId(editingPatient.patient_id || editingPatient.patientId, editingPatient.id)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 font-medium">Update master patient file and medical demographics</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 font-bold flex items-center justify-center text-sm transition-colors cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Scrollable Form Body */}
              <form id="editPatientRegistrationForm" onSubmit={handleUpdatePatient} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 text-xs">
                {/* Patient Classification Selector (Outpatient vs Inpatient) */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">Patient Type / Classification *</label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setEditingPatient({ ...editingPatient, patientType: 'OUTPATIENT', patient_type: 'OUTPATIENT' })}
                      className={`py-2.5 px-3.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${(editingPatient.patientType || editingPatient.patient_type || 'OUTPATIENT').toUpperCase() === 'OUTPATIENT'
                          ? 'bg-[#1E88E5] text-white border-[#1E88E5] shadow-md shadow-[#1E88E5]/20 font-extrabold'
                          : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                    >
                      <span className="text-sm">🏥</span>
                      <span>Outpatient (OPD)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingPatient({ ...editingPatient, patientType: 'INPATIENT', patient_type: 'INPATIENT' })}
                      className={`py-2.5 px-3.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${(editingPatient.patientType || editingPatient.patient_type || 'OUTPATIENT').toUpperCase() === 'INPATIENT'
                          ? 'bg-[#7B1FA2] text-white border-[#7B1FA2] shadow-md shadow-[#7B1FA2]/20 font-extrabold'
                          : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                    >
                      <span className="text-sm">🛏</span>
                      <span>Inpatient (IPD / Ward)</span>
                    </button>
                  </div>
                </div>

                {/* Full Name */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Full Patient Name *</label>
                  <input
                    value={editingPatient.name || editingPatient.full_name || ''}
                    onKeyDown={blockNumberKeyDown}
                    onChange={e => {
                      const clean = sanitizeNameInput(e.target.value)
                      setEditingPatient({ ...editingPatient, name: clean, full_name: clean })
                    }}
                    required
                    type="text"
                    placeholder="e.g. Mohamed Ali Abdi"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#1E88E5] focus:bg-white focus:outline-none placeholder-slate-400 font-medium"
                  />
                </div>

                {/* Gender & Blood Group */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Gender / Sex *</label>
                    <select
                      value={editingPatient.gender || 'Male'}
                      onChange={e => setEditingPatient({ ...editingPatient, gender: e.target.value })}
                      required
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#1E88E5] focus:bg-white focus:outline-none font-medium cursor-pointer"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Blood Group *</label>
                    <select
                      value={editingPatient.bloodGroup || editingPatient.blood_group || 'Unknown'}
                      onChange={e => setEditingPatient({ ...editingPatient, bloodGroup: e.target.value, blood_group: e.target.value })}
                      required
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#1E88E5] focus:bg-white focus:outline-none font-medium cursor-pointer"
                    >
                      {bloodGroupOptions.map(bg => <option key={bg} value={bg}>{bg}</option>)}
                    </select>
                  </div>
                </div>

                {/* Age & Phone Number */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Age * <span className="text-[10px] font-normal text-slate-400">(Years / Months / Days)</span></label>
                    <div className="flex gap-1.5">
                      <input
                        value={editingPatient.age ?? ''}
                        onKeyDown={blockNonIntegerKeyDown}
                        onChange={e => {
                          const u = editingPatient.age_unit || editingPatient.ageUnit || 'Years'
                          const maxAge = u === 'Months' ? 23 : u === 'Days' ? 30 : 130
                          setEditingPatient({ ...editingPatient, age: sanitizeIntegerInput(e.target.value, maxAge, true) })
                        }}
                        required
                        type="number"
                        inputMode="numeric"
                        min={(editingPatient.age_unit || editingPatient.ageUnit) === 'Months' ? '1' : '0'}
                        max={(editingPatient.age_unit || editingPatient.ageUnit) === 'Months' ? '23' : (editingPatient.age_unit || editingPatient.ageUnit) === 'Days' ? '30' : '130'}
                        placeholder="e.g. 28 or 6"
                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#1E88E5] focus:bg-white focus:outline-none placeholder-slate-400 font-medium"
                      />
                      <select
                        value={editingPatient.age_unit || editingPatient.ageUnit || 'Years'}
                        onChange={e => setEditingPatient({ ...editingPatient, age_unit: e.target.value, ageUnit: e.target.value })}
                        className="px-2.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 font-bold text-xs focus:outline-none focus:border-[#1E88E5] cursor-pointer shrink-0"
                      >
                        <option value="Years">Years</option>
                        <option value="Months">Months</option>
                        <option value="Days">Days</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      <span>Phone Number</span>
                      <span className="text-[10px] text-slate-400 font-normal ml-1">(Optional)</span>
                    </label>
                    <input
                      value={editingPatient.phone && editingPatient.phone !== 'N/A' ? editingPatient.phone : ''}
                      onKeyDown={blockLetterKeyDown}
                      onChange={e => setEditingPatient({ ...editingPatient, phone: sanitizePhoneInput(e.target.value) })}
                      type="tel"
                      inputMode="tel"
                      placeholder="+252 61 XXX XXXX"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#1E88E5] focus:bg-white focus:outline-none placeholder-slate-400 font-medium"
                    />
                  </div>
                </div>

                {/* Residential Address */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Residential Address</label>
                  <input
                    value={editingPatient.address || ''}
                    onChange={e => setEditingPatient({ ...editingPatient, address: e.target.value })}
                    type="text"
                    placeholder="e.g. Hodan District, Mogadishu"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#1E88E5] focus:bg-white focus:outline-none placeholder-slate-400 font-medium"
                  />
                </div>

                {/* Emergency Contact */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-slate-700">Emergency Contact</label>
                    <span className="text-[10px] text-slate-400 font-normal">(Optional)</span>
                  </div>
                  <input
                    value={editingPatient.emergencyContact || editingPatient.emergency_contact || ''}
                    onChange={e => setEditingPatient({ ...editingPatient, emergencyContact: e.target.value, emergency_contact: e.target.value })}
                    type="text"
                    placeholder="+252 61 XXX XXXX / Next of Kin"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#1E88E5] focus:bg-white focus:outline-none placeholder-slate-400 font-medium"
                  />
                </div>

                {/* Registration Fee & Payment Collection Section */}
                <div className="pt-2 border-t border-slate-200 space-y-3">
                  <label className="flex items-center gap-2 cursor-pointer select-none bg-emerald-50/70 p-3 rounded-2xl border border-emerald-200 hover:bg-emerald-100/70 transition-colors">
                    <input
                      type="checkbox"
                      checked={!!editingPatient.collectRegFee}
                      onChange={e => setEditingPatient((prev: any) => ({
                        ...prev,
                        collectRegFee: e.target.checked
                      }))}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 cursor-pointer"
                    />
                    <span className="font-bold text-xs text-emerald-950 flex items-center justify-between flex-1">
                      <span className="flex items-center gap-1.5">
                        <span>💳 Collect Registration & Card Fee</span>
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-200 text-emerald-900">
                        {editingPatient.collectRegFee ? `$${editingPatient.regFeeAmount || '5'}.00` : 'Waived / Free'}
                      </span>
                    </span>
                  </label>

                  {editingPatient.collectRegFee && (
                    <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200/90 space-y-3">
                      <div className="text-[11px] font-extrabold text-emerald-900 uppercase tracking-wider flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <span>💵 Registration Payment Details</span>
                        </span>
                        <span className="text-[10px] text-emerald-700 font-semibold">Auto-Generates Invoice</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Fee Amount ($) *</label>
                          <div className="relative">
                            <span className="absolute left-3 top-2 text-slate-400 font-bold text-xs">$</span>
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              step="0.5"
                              placeholder="5.00"
                              value={editingPatient.regFeeAmount || ''}
                              onKeyDown={blockNonDecimalKeyDown}
                              onChange={e => setEditingPatient((prev: any) => ({ ...prev, regFeeAmount: sanitizeDecimalInput(e.target.value) }))}
                              required={editingPatient.collectRegFee}
                              className="w-full pl-7 pr-3 py-2 bg-white border border-emerald-300 rounded-xl text-slate-900 font-extrabold text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Payment Method *</label>
                          <select
                            value={editingPatient.paymentMethod || 'EVC Plus'}
                            onChange={e => setEditingPatient((prev: any) => ({ ...prev, paymentMethod: e.target.value }))}
                            className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-xl text-slate-900 font-bold text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                          >
                            <option value="EVC Plus">📱 EVC Plus</option>
                            <option value="Zaad">📱 Zaad Service</option>
                            <option value="Sahal">📱 Sahal Service</option>
                            <option value="Cash">💵 Cash</option>
                            <option value="Credit Card">💳 Card</option>
                            <option value="Insurance">🏥 Insurance</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Payment Status *</label>
                          <select
                            value={editingPatient.paymentStatus || 'Paid'}
                            onChange={e => setEditingPatient((prev: any) => ({ ...prev, paymentStatus: e.target.value }))}
                            className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-xl text-slate-900 font-bold text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                          >
                            <option value="Paid">✓ Paid (Immediate)</option>
                            <option value="Pending">⏳ Pending (To Pay Later)</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Optional Vital Signs Section */}
                <div className="pt-2 border-t border-slate-200 space-y-3">
                  <label className="flex items-center gap-2 cursor-pointer select-none bg-slate-50 p-3 rounded-2xl border border-slate-200 hover:bg-slate-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={!!editingPatient.recordVitals}
                      onChange={e => setEditingPatient((prev: any) => ({
                        ...prev,
                        recordVitals: e.target.checked,
                        vitals: prev.vitals || { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }
                      }))}
                      className="w-4 h-4 rounded text-[#1E88E5] focus:ring-[#1E88E5] border-slate-300 cursor-pointer"
                    />
                    <span className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                      <span>🩺 Record / Update Vital Signs</span>
                      <span className="text-[10px] text-slate-500 font-medium">(Optional triage check)</span>
                    </span>
                  </label>

                  {editingPatient.recordVitals && (
                    <div className="p-4 rounded-2xl bg-[#1E88E5]/5 border border-[#1E88E5]/20 space-y-3">
                      <div className="text-[11px] font-extrabold text-[#1E88E5] uppercase tracking-wider flex items-center gap-1.5">
                        <span>Vital Signs Entry</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Blood Pressure (BP)</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="e.g. 120/80"
                            value={editingPatient.vitals?.bp || ''}
                            onKeyDown={blockNonBpKeyDown}
                            onChange={e => setEditingPatient((prev: any) => ({
                              ...prev,
                              vitals: { ...(prev.vitals || { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }), bp: sanitizeBpInput(e.target.value) }
                            }))}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#1E88E5] focus:outline-none placeholder-slate-400 text-xs font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Temperature (°C)</label>
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="e.g. 36.8"
                            value={editingPatient.vitals?.temperature || ''}
                            onKeyDown={blockNonDecimalKeyDown}
                            onChange={e => setEditingPatient((prev: any) => ({
                              ...prev,
                              vitals: { ...(prev.vitals || { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }), temperature: sanitizeDecimalInput(e.target.value, 115) }
                            }))}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#1E88E5] focus:outline-none placeholder-slate-400 text-xs font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Pulse Rate (bpm)</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="e.g. 74"
                            value={editingPatient.vitals?.pulse || ''}
                            onKeyDown={blockNonIntegerKeyDown}
                            onChange={e => setEditingPatient((prev: any) => ({
                              ...prev,
                              vitals: { ...(prev.vitals || { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }), pulse: sanitizeIntegerInput(e.target.value, 260) }
                            }))}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#1E88E5] focus:outline-none placeholder-slate-400 text-xs font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">SpO2 (%)</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="e.g. 98"
                            value={editingPatient.vitals?.spo2 || ''}
                            onKeyDown={blockNonIntegerKeyDown}
                            onChange={e => setEditingPatient((prev: any) => ({
                              ...prev,
                              vitals: { ...(prev.vitals || { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }), spo2: sanitizeIntegerInput(e.target.value, 100) }
                            }))}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#1E88E5] focus:outline-none placeholder-slate-400 text-xs font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Resp Rate (/min)</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="e.g. 16"
                            value={editingPatient.vitals?.respRate || ''}
                            onKeyDown={blockNonIntegerKeyDown}
                            onChange={e => setEditingPatient((prev: any) => ({
                              ...prev,
                              vitals: { ...(prev.vitals || { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }), respRate: sanitizeIntegerInput(e.target.value, 70) }
                            }))}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#1E88E5] focus:outline-none placeholder-slate-400 text-xs font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Weight (kg) / Height (cm)</label>
                          <div className="grid grid-cols-2 gap-1">
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="70"
                              value={editingPatient.vitals?.weight || ''}
                              onKeyDown={blockNonDecimalKeyDown}
                              onChange={e => setEditingPatient((prev: any) => ({
                                ...prev,
                                vitals: { ...(prev.vitals || { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }), weight: sanitizeDecimalInput(e.target.value, 400) }
                              }))}
                              className="w-full px-2 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#1E88E5] focus:outline-none placeholder-slate-400 text-xs font-medium"
                            />
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="175"
                              value={editingPatient.vitals?.height || ''}
                              onKeyDown={blockNonDecimalKeyDown}
                              onChange={e => setEditingPatient((prev: any) => ({
                                ...prev,
                                vitals: { ...(prev.vitals || { bp: '', temperature: '', pulse: '', spo2: '', respRate: '', weight: '', height: '' }), height: sanitizeDecimalInput(e.target.value, 260) }
                              }))}
                              className="w-full px-2 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#1E88E5] focus:outline-none placeholder-slate-400 text-xs font-medium"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </form>

              {/* Modal Fixed Footer */}
              <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3 shrink-0 rounded-b-3xl">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs border border-slate-200 transition-all cursor-pointer shadow-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="editPatientRegistrationForm"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-[#1E88E5] hover:bg-[#1565C0] disabled:opacity-50 text-white font-extrabold text-xs shadow-md shadow-[#1E88E5]/20 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <span>✓</span>
                  <span>{saving ? 'Updating...' : 'Update Patient & Save Record'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Universal User Profile & Settings Modal */}
        <UserProfileSettingsModal
          isOpen={showProfileModal}
          onClose={() => setShowProfileModal(false)}
          initialTab={profileModalTab}
          userRoleHint="RECEPTIONIST"
          portalName="Reception & Front Desk Portal"
        />

        {/* 7. View Patient Details & Vital Signs Modal */}
        {activeModal === 'view_patient' && selectedPatientForView && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto">
            <div className="bg-white border border-slate-200/90 rounded-3xl w-[98vw] max-w-4xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-[1300px] shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-slate-900 animate-in fade-in zoom-in-95 duration-200 my-auto">
              {/* Dark Hero Header */}
              <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex items-center justify-between shrink-0 shadow-md">
                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                  <span className="w-11 h-11 rounded-2xl bg-blue-500/20 text-blue-300 font-black text-sm sm:text-base flex items-center justify-center border border-blue-400/30 shrink-0 font-mono shadow-inner">
                    #{formatShortPatientId(selectedPatientForView.patientId || selectedPatientForView.patient_id, selectedPatientForView.id)}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-xl font-black text-white flex items-center gap-2 truncate tracking-tight">
                      {selectedPatientForView.name || selectedPatientForView.full_name}
                    </h3>
                    <p className="text-xs text-blue-200/80 font-medium truncate flex items-center gap-1.5 mt-0.5">
                      <Activity className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span>Patient Master Index &amp; Medical Profile</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                  {(selectedPatientForView.patient_type || selectedPatientForView.patientType || 'OUTPATIENT').toUpperCase() === 'INPATIENT' ? (
                    <span className="px-3 py-1.5 rounded-full text-xs font-black bg-purple-500/20 text-purple-200 border border-purple-400/30 flex items-center gap-1.5 shadow-xs">
                      <Bed className="w-4 h-4 text-purple-300 shrink-0" />
                      <span className="hidden sm:inline">Inpatient</span> (IPD)
                    </span>
                  ) : (
                    <span className="px-3 py-1.5 rounded-full text-xs font-black bg-blue-500/20 text-cyan-200 border border-blue-400/30 flex items-center gap-1.5 shadow-xs">
                      <Building2 className="w-4 h-4 text-cyan-300 shrink-0" />
                      <span className="hidden sm:inline">Outpatient</span> (OPD)
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={closeModal}
                    className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white font-bold flex items-center justify-center transition-colors cursor-pointer"
                    title="Close"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Scrollable Modal Body */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 text-xs scrollbar-thin">
                {/* Duplicate Check Notification Banner inside View Patient */}
                {viewPatientSource === 'duplicate_check' && (
                  <div className="p-4 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border-2 border-amber-300 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs shadow-xs animate-in fade-in duration-150">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-xs">
                        <AlertTriangle className="w-5 h-5 text-white" />
                      </span>
                      <div className="min-w-0">
                        <div className="font-extrabold text-amber-950 text-xs sm:text-sm">
                          Existing Patient Record Verified
                        </div>
                        <p className="text-[11px] sm:text-xs text-amber-900 mt-0.5 font-medium leading-snug">
                          You are reviewing this existing profile to prevent duplicate patient registration.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 self-stretch sm:self-auto justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveModal('patient')
                          setShowDuplicateModal(true)
                          setViewPatientSource(null)
                        }}
                        className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs border border-slate-300 transition-colors cursor-pointer shadow-xs"
                      >
                        ⬅ Back to Duplicate Notice
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          closeModal()
                          setPaymentToastMessage(`Selected existing patient ${selectedPatientForView.name || selectedPatientForView.full_name} (#${formatShortPatientId(selectedPatientForView.patientId || selectedPatientForView.patient_id, selectedPatientForView.id)})!`)
                          setTimeout(() => setPaymentToastMessage(''), 5000)
                          playRealtimeSound('success')
                        }}
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shadow-sm transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <span>Use This Record</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Demographics Summary Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gradient-to-r from-slate-50 via-slate-50/80 to-blue-50/30 p-4 rounded-2xl border border-slate-200/90 text-xs shadow-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      <span>Age &amp; Gender</span>
                    </div>
                    <div className="font-extrabold text-slate-900 text-xs sm:text-sm">
                      {selectedPatientForView.age_display || (selectedPatientForView.age === 0 ? '< 1 Year' : selectedPatientForView.age ? `${selectedPatientForView.age} yrs` : 'N/A')}, {selectedPatientForView.gender}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      <Droplets className="w-3.5 h-3.5 text-rose-500" />
                      <span>Blood Group</span>
                    </div>
                    <div className="font-black text-rose-600 text-xs sm:text-sm flex items-center gap-1">
                      <span className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200">
                        {selectedPatientForView.bloodGroup || selectedPatientForView.blood_group || 'Unknown'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      <Phone className="w-3.5 h-3.5 text-blue-500" />
                      <span>Phone / Contact</span>
                    </div>
                    <div className="font-mono font-bold text-slate-800 text-xs sm:text-sm">
                      {selectedPatientForView.phone || 'N/A'}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Address / City</span>
                    </div>
                    <div className="font-bold text-slate-800 text-xs sm:text-sm truncate">
                      {selectedPatientForView.address || 'Abudwak'}
                    </div>
                  </div>
                </div>

                {/* Vital Signs Section (Clinical Triage Metrics) */}
                <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-blue-50/70 via-indigo-50/30 to-slate-50 border border-blue-200/80 space-y-3.5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs sm:text-sm font-black text-blue-700 uppercase tracking-wider flex items-center gap-2">
                      <HeartPulse className="w-4 h-4 text-blue-600" />
                      <span>Clinical Vital Signs</span>
                    </h4>
                    {selectedPatientForView.vitals?.recorded_by && (
                      <span className="text-[11px] text-slate-500 font-semibold bg-white/80 px-2.5 py-0.5 rounded-full border border-slate-200">
                        Recorded by: {selectedPatientForView.vitals.recorded_by}
                      </span>
                    )}
                  </div>

                  {selectedPatientForView.vitals && (selectedPatientForView.vitals.bp || selectedPatientForView.vitals.temperature || selectedPatientForView.vitals.pulse || selectedPatientForView.vitals.spo2 || selectedPatientForView.vitals.resp_rate || selectedPatientForView.vitals.weight || selectedPatientForView.vitals.height) ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
                      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                        <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1">
                          <Activity className="w-3 h-3 text-rose-500" />
                          <span>Blood Pressure</span>
                        </div>
                        <div className="text-sm sm:text-base font-black text-slate-900 mt-1 font-mono">{selectedPatientForView.vitals.bp || 'N/A'}</div>
                      </div>
                      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                        <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1">
                          <Thermometer className="w-3 h-3 text-amber-500" />
                          <span>Temperature</span>
                        </div>
                        <div className="text-sm sm:text-base font-black text-slate-900 mt-1 font-mono">{selectedPatientForView.vitals.temperature ? `${selectedPatientForView.vitals.temperature}` : 'N/A'}</div>
                      </div>
                      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                        <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1">
                          <HeartPulse className="w-3 h-3 text-red-500" />
                          <span>Pulse Rate</span>
                        </div>
                        <div className="text-sm sm:text-base font-black text-slate-900 mt-1 font-mono">{selectedPatientForView.vitals.pulse ? `${selectedPatientForView.vitals.pulse} bpm` : 'N/A'}</div>
                      </div>
                      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                        <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1">
                          <Activity className="w-3 h-3 text-blue-500" />
                          <span>SpO2 (Oxygen)</span>
                        </div>
                        <div className="text-sm sm:text-base font-black text-slate-900 mt-1 font-mono">{selectedPatientForView.vitals.spo2 ? `${selectedPatientForView.vitals.spo2}` : 'N/A'}</div>
                      </div>
                      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                        <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1">
                          <Activity className="w-3 h-3 text-teal-500" />
                          <span>Resp Rate</span>
                        </div>
                        <div className="text-sm sm:text-base font-black text-slate-900 mt-1 font-mono">{selectedPatientForView.vitals.resp_rate || selectedPatientForView.vitals.respRate || 'N/A'}</div>
                      </div>
                      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                        <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1">
                          <User className="w-3 h-3 text-indigo-500" />
                          <span>Weight / Height</span>
                        </div>
                        <div className="text-sm sm:text-base font-black text-slate-900 mt-1 font-mono">
                          {selectedPatientForView.vitals.weight || 'N/A'} / {selectedPatientForView.vitals.height || 'N/A'}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-white/80 p-5 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                      <Info className="w-4 h-4 text-slate-400" />
                      <span>No vital signs recorded for this patient yet.</span>
                    </div>
                  )}
                </div>

                {/* Assigned Doctor & Medical Notes */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                  {/* Assigned Physician Box */}
                  <div className="p-4 bg-gradient-to-br from-slate-50 via-rose-50/15 to-blue-50/30 rounded-2xl border border-slate-200/90 space-y-2.5 shadow-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] sm:text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <Stethoscope className="w-4 h-4 text-indigo-600" />
                        <span>Assigned Physician / Doctor</span>
                      </span>
                      {isUpdatingPatientDoctor ? (
                        <span className="text-[10px] text-blue-600 font-bold animate-pulse">Saving...</span>
                      ) : (
                        <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-black ${selectedPatientForView.assigned_doctor || selectedPatientForView.doctor
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}>
                          {selectedPatientForView.assigned_doctor || selectedPatientForView.doctor ? 'Assigned' : 'Unassigned'}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <select
                        value={selectedPatientForView.assigned_doctor || selectedPatientForView.doctor || 'UNASSIGNED'}
                        onChange={(e) => handleUpdatePatientDoctorInViewModal(e.target.value)}
                        disabled={isUpdatingPatientDoctor}
                        className="w-full px-3.5 py-2.5 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 focus:from-white focus:to-white border border-slate-300/80 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 rounded-xl font-bold text-slate-800 text-xs shadow-xs outline-none transition-all cursor-pointer"
                      >
                        <option value="UNASSIGNED">-- Select Available Doctor --</option>
                        {availableDoctors.map((doc: any, dIdx: number) => (
                          <option key={doc.id || dIdx} value={doc.name}>
                            {doc.name} • {doc.dept || 'General Medicine'} ({doc.status || 'Available Today'})
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="text-[10px] text-slate-500 font-medium">
                      Select a physician to assign to this patient record (does not affect queue).
                    </p>
                  </div>

                  {/* Allergies / Medical Notes */}
                  <div className="p-4 bg-gradient-to-br from-slate-50 via-slate-50/80 to-amber-50/20 rounded-2xl border border-slate-200/90 space-y-2 shadow-xs">
                    <span className="text-[10px] sm:text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-amber-600" />
                      <span>Allergies / Medical Notes</span>
                    </span>
                    <div className="font-medium text-slate-700 text-xs leading-relaxed p-3 bg-white rounded-xl border border-slate-200 min-h-[52px]">
                      {selectedPatientForView.allergies || selectedPatientForView.medical_history || 'No known drug allergies reported.'}
                    </div>
                  </div>
                </div>

                {/* Patient Billing & Diagnostic Payment History */}
                <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-slate-50 via-slate-50/80 to-purple-50/20 border border-slate-200/90 space-y-3.5 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h4 className="text-xs sm:text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-purple-600" />
                      <span>Billing &amp; Diagnostic Payment History</span>
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        closeModal()
                        openUnifiedDiagnosticPaymentModal(
                          selectedPatientForView.patient_id || selectedPatientForView.patientId || selectedPatientForView.id
                        )
                      }}
                      className="px-3 py-1.5 rounded-xl bg-purple-100 hover:bg-purple-200 text-purple-900 font-extrabold text-xs transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 shadow-2xs"
                    >
                      <CreditCard className="w-3.5 h-3.5 text-purple-700" />
                      <span>Open Payment Center</span>
                    </button>
                  </div>

                  {(() => {
                    const patId = String(selectedPatientForView.patient_id || selectedPatientForView.patientId || selectedPatientForView.id)
                    const patName = selectedPatientForView.name || selectedPatientForView.full_name || ''
                    const historyPayments = payments.filter(p =>
                      String(p.patient_id || p.patientId) === patId ||
                      (patName && (p.patient_name || '').toLowerCase() === patName.toLowerCase())
                    )

                    if (historyPayments.length === 0) {
                      return (
                        <div className="bg-white/80 p-5 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                          <Receipt className="w-4 h-4 text-slate-400" />
                          <span>No billing or invoice transactions found for this patient.</span>
                        </div>
                      )
                    }

                    return (
                      <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                        {historyPayments.map((p, idx) => (
                          <div key={p.id || idx} className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs hover:border-slate-300 transition-colors">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono font-black text-slate-900 text-xs">{p.invoice_no || `INV-${p.id}`}</span>
                                {p.receipt_no && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200 font-mono font-bold">
                                    Rec: {p.receipt_no}
                                  </span>
                                )}
                                <span className="px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-md text-[10px] font-extrabold">
                                  {p.department || 'General'}
                                </span>
                              </div>
                              <div className="text-slate-700 text-xs font-medium">{p.services_summary || 'Medical Care / Consultation Services'}</div>
                              <div className="text-[10px] text-slate-400 font-medium flex items-center gap-1.5">
                                <Calendar className="w-3 h-3 text-slate-400" />
                                <span>{p.created_at ? new Date(p.created_at).toLocaleDateString() : 'Recent'} • {p.payment_method || 'Cash'}</span>
                              </div>
                            </div>
                            <div className="sm:text-right shrink-0 flex sm:flex-col items-center sm:items-end justify-between gap-1">
                              <div className="font-black text-slate-900 text-sm sm:text-base font-mono">${Number(p.amount || 0).toFixed(2)}</div>
                              <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full inline-block ${(p.status || '').toLowerCase() === 'paid' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-amber-100 text-amber-800 border border-amber-200'
                                }`}>
                                {p.status || 'Paid'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )
                  })()}
                </div>
              </div>

              {/* Modal Fixed Footer */}
              <div className="p-3 sm:p-4 border-t border-slate-200 bg-slate-50/90 flex flex-wrap items-center justify-between gap-3 shrink-0 rounded-b-3xl">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs border border-slate-200 transition-all cursor-pointer shadow-xs"
                >
                  Close
                </button>

                <div className="flex flex-wrap items-center gap-2.5">
                  {viewPatientSource === 'duplicate_check' && (
                    <button
                      type="button"
                      onClick={() => {
                        closeModal()
                        setPaymentToastMessage(`Selected existing patient ${selectedPatientForView.name || selectedPatientForView.full_name}!`)
                        setTimeout(() => setPaymentToastMessage(''), 5000)
                        playRealtimeSound('success')
                      }}
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-xs cursor-pointer flex items-center gap-1.5 transition-all hover:scale-[1.02] active:scale-[0.98]"
                    >
                      <Check className="w-4 h-4" />
                      <span>Use This Patient</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => { closeModal(); openEditPatientModal(selectedPatientForView); }}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-50 to-amber-100 hover:from-amber-100 hover:to-amber-200 text-amber-900 font-extrabold text-xs border border-amber-300/80 shadow-xs cursor-pointer flex items-center gap-1.5 transition-all hover:scale-[1.02] active:scale-[0.98]"
                  >
                    <FileText className="w-3.5 h-3.5 text-amber-800" />
                    <span>Edit Patient</span>
                  </button>
                  {(() => {
                    const activeQ = getPatientActiveQueueVisit(selectedPatientForView)
                    if (activeQ) {
                      return (
                        <span className="px-4 py-2.5 rounded-xl bg-blue-50 text-blue-900 font-black text-xs border border-blue-200 flex items-center gap-2 shadow-xs">
                          <Activity className="w-4 h-4 text-blue-600" />
                          <span>Status: In Queue</span>
                          <span className="px-2 py-0.5 rounded-md bg-blue-200/70 text-blue-950 font-mono text-[11px] font-black">
                            #{activeQ.tokenNo || activeQ.token_no}
                          </span>
                        </span>
                      )
                    }

                    return (
                      <button
                        type="button"
                        onClick={() => { closeModal(); addPatientToQueue(selectedPatientForView); }}
                        className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-extrabold text-xs shadow-md cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98] flex items-center gap-1.5"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>Check-In to Queue</span>
                      </button>
                    )
                  })()}
                  <button
                    type="button"
                    onClick={() => { closeModal(); bookAppointmentForPatient(selectedPatientForView); }}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold text-xs shadow-md cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98] flex items-center gap-1.5"
                  >
                    <Calendar className="w-4 h-4" />
                    <span>Book Appointment</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Smart Unified Diagnostic Payment Calculation Screen & Receipt Modal */}
        {isUnifiedPaymentModalOpen && unifiedPaymentPatient && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-2 sm:p-3 md:p-4 overflow-hidden animate-in fade-in duration-200">
            <div className="bg-white border border-slate-200/80 rounded-2xl sm:rounded-3xl w-full max-w-[98vw] md:max-w-4xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-[1260px] shadow-2xl flex flex-col h-[94vh] max-h-[94vh] overflow-hidden text-slate-900 animate-in fade-in zoom-in-95 duration-200">
              
              {/* Modern Dark Hero Header */}
              <div className="px-4 sm:px-6 py-3 sm:py-4 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white shrink-0 border-b border-white/10 shadow-lg relative overflow-hidden">
                <div className="absolute top-0 right-0 w-96 h-full bg-gradient-to-l from-rose-500/10 via-purple-500/10 to-transparent pointer-events-none" />
                
                <div className="flex items-center justify-between gap-3 sm:gap-4 relative z-10">
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                    <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-lg border border-white/20 transition-all ${
                      unifiedModalMode === 'CALCULATE'
                        ? 'bg-gradient-to-br from-purple-500 to-indigo-600 shadow-purple-900/40'
                        : 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-900/40'
                    }`}>
                      {unifiedModalMode === 'CALCULATE' ? (
                        <Calculator className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                      ) : (
                        <CreditCard className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      {/* Title + Status Badge */}
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
                        <h3 className="text-sm sm:text-base md:text-lg font-black tracking-tight text-white leading-tight">
                          {unifiedModalMode === 'CALCULATE' ? 'Diagnostic Price Calculation' : 'Diagnostic Payment Approval & Settlement'}
                        </h3>
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider shrink-0 whitespace-nowrap shadow-xs ${
                          unifiedCalcStatus === 'Paid'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                            : unifiedCalcStatus === 'Calculated'
                              ? 'bg-purple-500/20 text-purple-300 border border-purple-400/40'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                            unifiedCalcStatus === 'Paid' ? 'bg-emerald-400' : unifiedCalcStatus === 'Calculated' ? 'bg-purple-400' : 'bg-amber-400 animate-pulse'
                          }`} />
                          STATUS: {unifiedCalcStatus}
                        </span>
                      </div>

                      {/* Patient & Doctor Meta Chips */}
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mt-1 sm:mt-1.5 text-xs text-slate-300">
                        <span className="inline-flex items-center gap-1.5 bg-white/10 px-2 sm:px-2.5 py-0.5 rounded-lg border border-white/10 text-[11px] sm:text-xs">
                          <User className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-rose-300" />
                          <strong className="text-white font-bold">{unifiedPaymentPatient.name}</strong>
                          <span className="font-mono text-slate-300 text-[10.5px] sm:text-[11px]">(#{unifiedPaymentPatient.patient_id})</span>
                        </span>

                        <span className="inline-flex items-center gap-1.5 bg-white/10 px-2 sm:px-2.5 py-0.5 rounded-lg border border-white/10 text-[11px] sm:text-xs">
                          <Stethoscope className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-sky-300" />
                          <span>Dr. <strong className="text-white">{unifiedPaymentPatient.doctor_name || 'Assigned Physician'}</strong></span>
                        </span>

                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 hidden lg:inline-flex">
                          <Sparkles className="w-3 h-3 text-amber-300" />
                          <span>Dynamic clinical pricing workbench</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Close button */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsUnifiedPaymentModalOpen(false)
                      setUnifiedCompletedReceipt(null)
                    }}
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl sm:rounded-2xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer border border-white/10 shadow-xs shrink-0 active:scale-95"
                    title="Close"
                  >
                    <X className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>
                </div>

                {/* Subheader banner in CALCULATE mode */}
                {!unifiedCompletedReceipt && unifiedModalMode === 'CALCULATE' && (
                  <div className="mt-2.5 pt-2 sm:mt-3 sm:pt-2.5 border-t border-white/10 text-xs flex flex-wrap items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 sm:py-1 rounded-xl bg-purple-500/20 text-purple-200 font-extrabold text-[10.5px] sm:text-[11px] border border-purple-400/30 flex items-center gap-1.5 shadow-2xs">
                      <Calculator className="w-3.5 h-3.5 text-purple-300" />
                      <span>Diagnostic Price Calculation Form</span>
                    </span>
                    <span className="text-[11px] sm:text-[11.5px] text-slate-300 font-medium hidden sm:inline">
                      Verify or customize test pricing below. Click <strong className="text-white">Calculate &amp; Save Total</strong> when complete.
                    </span>
                  </div>
                )}
              </div>

              {/* View 1: Completed Receipt & Official Invoice View */}
              {unifiedCompletedReceipt ? (
                <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 lg:p-6 space-y-3 sm:space-y-4 text-xs">
                  <div className="p-3 sm:p-4 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border border-emerald-300/80 rounded-xl sm:rounded-2xl flex items-center justify-between gap-2.5 sm:gap-3 shadow-xs">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-md">
                        <CheckCircle2 className="w-5 h-5 sm:w-6 sm:h-6" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-black text-emerald-950 text-xs sm:text-base truncate">Payment Approved &amp; Orders Dispatched!</h4>
                        <p className="text-[11px] sm:text-xs text-emerald-800 mt-0.5 truncate sm:whitespace-normal">Laboratory and Radiology orders have been dispatched directly to processing stations.</p>
                      </div>
                    </div>
                    <span className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-emerald-600 text-white font-black text-[11px] sm:text-xs shadow-md shadow-emerald-600/30 shrink-0 uppercase tracking-wider">
                      PAID ✓
                    </span>
                  </div>

                  {/* Printable Bill Container */}
                  <div className="border border-slate-200/90 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 lg:p-6 bg-slate-50/70 space-y-3 sm:space-y-4 shadow-sm">
                    <div className="border-b border-slate-200 pb-2.5 sm:pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="font-black text-slate-900 text-sm sm:text-base">NAAFIC SPECIALIST HOSPITAL</h4>
                        <p className="text-[11px] sm:text-xs text-slate-500 font-medium">Official Diagnostic Services Bill &amp; Financial Receipt</p>
                      </div>
                      <div className="sm:text-right">
                        <span className="font-mono font-black text-purple-900 text-[11px] sm:text-xs block bg-purple-100/70 px-2 py-0.5 rounded-lg border border-purple-200">
                          Inv: {unifiedCompletedReceipt.invoiceNo}
                        </span>
                        <span className="font-mono text-slate-600 text-[11px] sm:text-xs mt-0.5 sm:mt-1 block">Rec: #{unifiedCompletedReceipt.receiptNo}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5 p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white border border-slate-200/80 text-[11px] sm:text-xs text-slate-700">
                      <div>Patient: <strong className="text-slate-950 font-bold block">{unifiedCompletedReceipt.patientName}</strong> (#{unifiedCompletedReceipt.patientId})</div>
                      <div>Doctor: <strong className="text-slate-950 font-bold block">{unifiedCompletedReceipt.doctorName}</strong></div>
                      <div>Date &amp; Time: <span className="font-mono font-bold block">{unifiedCompletedReceipt.paidAt}</span></div>
                      <div>Payment Method: <strong className="text-emerald-700 font-bold block">{unifiedCompletedReceipt.paymentMethod}</strong></div>
                    </div>

                    <div className="border border-slate-200/80 rounded-xl sm:rounded-2xl overflow-hidden bg-white shadow-2xs">
                      <div className="bg-slate-100/80 px-3 sm:px-4 py-2 sm:py-2.5 font-bold text-[11px] sm:text-xs text-slate-700 flex justify-between border-b border-slate-200">
                        <span>Item / Diagnostic Service</span>
                        <span className="hidden sm:inline">Department</span>
                        <span>Price</span>
                      </div>
                      <div className="divide-y divide-slate-100 p-1">
                        {unifiedCompletedReceipt.items.map((it: any, idx: number) => (
                          <div key={idx} className="flex justify-between items-center px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs text-slate-800 gap-2 hover:bg-slate-50 rounded-lg transition-colors">
                            <span className="font-bold flex-1 truncate">{it.name}</span>
                            <span className="text-slate-500 text-[10.5px] sm:text-[11px] font-semibold w-24 sm:w-28 text-center hidden sm:inline bg-slate-100 px-2 py-0.5 rounded-md">{it.department}</span>
                            <span className="font-mono font-black w-20 text-right shrink-0 text-slate-900">${Number(it.price || 0).toFixed(2)}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Summary Totals */}
                    <div className="space-y-1 sm:space-y-1.5 text-xs pt-1 p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white border border-slate-200">
                      {unifiedCompletedReceipt.labTotal > 0 && (
                        <div className="flex justify-between text-slate-600 text-[11px] sm:text-xs">
                          <span className="font-semibold">Laboratory Total:</span>
                          <span className="font-mono font-bold">${unifiedCompletedReceipt.labTotal.toFixed(2)}</span>
                        </div>
                      )}
                      {unifiedCompletedReceipt.radTotal > 0 && (
                        <div className="flex justify-between text-slate-600 text-[11px] sm:text-xs">
                          <span className="font-semibold">Radiology Total:</span>
                          <span className="font-mono font-bold">${unifiedCompletedReceipt.radTotal.toFixed(2)}</span>
                        </div>
                      )}
                      {unifiedCompletedReceipt.discount > 0 && (
                        <div className="flex justify-between text-rose-600 font-bold text-[11px] sm:text-xs">
                          <span>Discount Applied:</span>
                          <span className="font-mono">-${unifiedCompletedReceipt.discount.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center pt-2 sm:pt-2.5 border-t border-slate-200 text-xs sm:text-sm font-black text-emerald-700">
                        <span>Grand Total Paid:</span>
                        <span className="font-mono text-base sm:text-lg">${unifiedCompletedReceipt.grandTotal.toFixed(2)} USD</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1 sm:pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsUnifiedPaymentModalOpen(false)
                        setUnifiedCompletedReceipt(null)
                      }}
                      className="w-full sm:w-auto px-5 sm:px-6 py-2 sm:py-2.5 rounded-xl sm:rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs cursor-pointer text-center shadow-md transition-all active:scale-98"
                    >
                      Done / Close
                    </button>
                  </div>
                </div>
              ) : unifiedModalMode === 'CALCULATE' ? (
                /* WINDOW 1: CLASSIFIED PRICE CALCULATION & QUOTATION WORKBENCH */
                <>
                  <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 md:p-5 lg:p-6 space-y-3 sm:space-y-4 text-xs">
                    {/* Active Filter Notice */}
                    {diagModalityFilter !== 'ALL' && (
                      <div className="p-2.5 sm:p-3 bg-blue-50 border border-blue-200 rounded-xl sm:rounded-2xl flex items-center gap-2 text-blue-900 text-xs shadow-xs">
                        <Info className="w-4 h-4 text-blue-600 shrink-0" />
                        <span className="leading-tight">
                          Filter active: <strong>{diagModalityFilter === 'LAB' ? 'Lab Only' : 'Radiology Only'}</strong>. Calculation applies only to visible {diagModalityFilter === 'LAB' ? 'Laboratory' : 'Radiology'} items.
                        </span>
                      </div>
                    )}

                    {/* TEST & SCANS SECTIONS */}
                    <div className="space-y-3 sm:space-y-4">
                      {/* 1. LAB TESTS GROUP */}
                      {diagModalityFilter !== 'RADIOLOGY' && (
                        <div className="border border-purple-200/90 rounded-2xl sm:rounded-3xl p-3 sm:p-4 lg:p-5 bg-gradient-to-br from-purple-50/40 via-white to-purple-50/20 shadow-xs space-y-2.5 sm:space-y-3">
                          <div className="flex items-center justify-between border-b border-purple-200/70 pb-2 sm:pb-2.5">
                            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-purple-900/20 shrink-0">
                                <FlaskConical className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                              </div>
                              <div className="min-w-0">
                                <h4 className="font-black text-purple-950 text-xs sm:text-sm uppercase tracking-wider truncate">LABORATORY INVESTIGATIONS</h4>
                                <p className="text-[10px] sm:text-[11px] text-purple-700 font-medium truncate sm:whitespace-normal">Doctor requested diagnostic lab tests. Pricing can be verified and adjusted.</p>
                              </div>
                            </div>
                            <span className="px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-purple-100 text-purple-900 text-[10px] sm:text-[11px] font-black border border-purple-200 shrink-0">
                              {unifiedLabRows.length} Tests
                            </span>
                          </div>

                          {unifiedLabRows.length === 0 ? (
                            <div className="p-3 sm:p-4 text-center text-slate-400 text-xs italic bg-white/70 rounded-xl sm:rounded-2xl border border-dashed border-slate-300">
                              No pending laboratory tests for this patient.
                            </div>
                          ) : (
                            <div className="space-y-2 sm:space-y-2.5">
                              {unifiedLabRows.map((row) => (
                                <div
                                  key={row.id}
                                  className="p-2 sm:p-2.5 lg:p-3 rounded-xl sm:rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-2.5 bg-white border-purple-200 shadow-xs hover:border-purple-300"
                                >
                                  {/* Left: Dot + Test Name + Lab Badge */}
                                  <div className="flex items-center gap-2 sm:gap-2.5 flex-1 min-w-0">
                                    <div className="w-2 sm:w-2.5 h-2 sm:h-2.5 rounded-full bg-purple-600 shrink-0" />
                                    <input
                                      type="text"
                                      value={row.name}
                                      onChange={(e) => handleUpdateUnifiedRow('Laboratory', row.id, 'name', e.target.value)}
                                      placeholder="Test Name (e.g. CBC, Blood Sugar...)"
                                      className="flex-1 min-w-0 px-3 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300 text-xs font-bold text-slate-900 focus:from-white focus:to-white focus:border-rose-400 focus:ring-2 focus:ring-rose-500/10 focus:outline-none transition-all placeholder:text-slate-400"
                                    />
                                    <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg bg-purple-100 text-purple-900 font-extrabold text-[10px] sm:text-[10.5px] shrink-0 border border-purple-200">
                                      Lab
                                    </span>
                                  </div>

                                  {/* Right: Notes + Price Input */}
                                  <div className="flex items-center gap-2 sm:gap-2.5 w-full sm:w-auto shrink-0">
                                    <input
                                      type="text"
                                      value={row.notes}
                                      onChange={(e) => handleUpdateUnifiedRow('Laboratory', row.id, 'notes', e.target.value)}
                                      placeholder="Optional Notes"
                                      className="flex-1 sm:w-44 md:w-52 lg:w-60 px-3 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300 text-xs text-slate-700 focus:from-white focus:to-white focus:border-rose-400 focus:ring-2 focus:ring-rose-500/10 focus:outline-none transition-all placeholder:text-slate-400 font-medium"
                                    />
                                    <div
                                      title="Fixed Hospital Laboratory Price (Qiimaha Shaybaarka waa go'an yahay)"
                                      className="flex items-center justify-center gap-1 w-28 sm:w-32 shrink-0 bg-purple-100/80 border border-purple-300 rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 shadow-2xs cursor-not-allowed"
                                    >
                                      <DollarSign className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                                      <input
                                        type="text"
                                        readOnly
                                        value={Number(row.price || 0).toFixed(2)}
                                        className="w-12 bg-transparent text-xs font-black text-purple-950 focus:outline-none text-center font-mono cursor-not-allowed select-none"
                                      />
                                      <span className="px-1.5 py-0.5 rounded bg-purple-700 text-white text-[9px] font-black uppercase tracking-wider shrink-0">
                                        Fixed
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              ))}

                              <div className="flex justify-between items-center pt-2 sm:pt-2.5 px-2 text-xs font-bold text-purple-900 border-t border-purple-200/60 mt-1 sm:mt-1.5">
                                <span className="font-extrabold text-[11px] sm:text-xs">Laboratory Subtotal:</span>
                                <span className="font-mono text-xs sm:text-sm font-black text-purple-950 bg-white px-3 py-0.5 sm:py-1 rounded-xl border border-purple-200 shadow-2xs">
                                  ${liveLabTotal.toFixed(2)}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* 2. RADIOLOGY GROUP */}
                      {diagModalityFilter !== 'LAB' && (
                        <div className="border border-sky-200/90 rounded-2xl sm:rounded-3xl p-3 sm:p-4 lg:p-5 bg-gradient-to-br from-sky-50/40 via-white to-sky-50/20 shadow-xs space-y-2.5 sm:space-y-3">
                          <div className="flex items-center justify-between border-b border-sky-200/70 pb-2 sm:pb-2.5">
                            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-sky-600 to-blue-600 text-white flex items-center justify-center shadow-md shadow-sky-900/20 shrink-0">
                                <Scan className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                              </div>
                              <div className="min-w-0">
                                <h4 className="font-black text-sky-950 text-xs sm:text-sm uppercase tracking-wider truncate">RADIOLOGY &amp; IMAGING</h4>
                                <p className="text-[10px] sm:text-[11px] text-sky-700 font-medium truncate sm:whitespace-normal">Doctor requested diagnostic radiology scans. Pricing can be verified and adjusted.</p>
                              </div>
                            </div>
                            <span className="px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-sky-100 text-sky-900 text-[10px] sm:text-[11px] font-black border border-sky-200 shrink-0">
                              {unifiedRadRows.length} Scans
                            </span>
                          </div>

                          {unifiedRadRows.length === 0 ? (
                            <div className="p-3 sm:p-4 text-center text-slate-400 text-xs italic bg-white/70 rounded-xl sm:rounded-2xl border border-dashed border-slate-300">
                              No pending radiology scans for this patient.
                            </div>
                          ) : (
                            <div className="space-y-2 sm:space-y-2.5">
                              {unifiedRadRows.map((row) => (
                                <div
                                  key={row.id}
                                  className="p-2 sm:p-2.5 lg:p-3 rounded-xl sm:rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-2.5 bg-white border-sky-200 shadow-xs hover:border-sky-300"
                                >
                                  {/* Left: Dot + Scan Name + Radiology Badge */}
                                  <div className="flex items-center gap-2 sm:gap-2.5 flex-1 min-w-0">
                                    <div className="w-2 sm:w-2.5 h-2 sm:h-2.5 rounded-full bg-sky-600 shrink-0" />
                                    <input
                                      type="text"
                                      value={row.name}
                                      onChange={(e) => handleUpdateUnifiedRow('Radiology', row.id, 'name', e.target.value)}
                                      placeholder="Scan Name (e.g. Chest X-Ray, CT...)"
                                      className="flex-1 min-w-0 px-3 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300 text-xs font-bold text-slate-900 focus:from-white focus:to-white focus:border-rose-400 focus:ring-2 focus:ring-rose-500/10 focus:outline-none transition-all placeholder:text-slate-400"
                                    />
                                    <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg bg-sky-100 text-sky-900 font-extrabold text-[10px] sm:text-[10.5px] shrink-0 border border-sky-200">
                                      Radiology
                                    </span>
                                  </div>

                                  {/* Right: Notes + Price Input */}
                                  <div className="flex items-center gap-2 sm:gap-2.5 w-full sm:w-auto shrink-0">
                                    <input
                                      type="text"
                                      value={row.notes}
                                      onChange={(e) => handleUpdateUnifiedRow('Radiology', row.id, 'notes', e.target.value)}
                                      placeholder="Clinical Reason / Notes"
                                      className="flex-1 sm:w-44 md:w-52 lg:w-60 px-3 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300 text-xs text-slate-700 focus:from-white focus:to-white focus:border-rose-400 focus:ring-2 focus:ring-rose-500/10 focus:outline-none transition-all placeholder:text-slate-400 font-medium"
                                    />
                                    <div className="flex items-center justify-center gap-1.5 w-24 sm:w-28 shrink-0 bg-sky-50/80 border border-sky-300/90 rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 shadow-2xs">
                                      <DollarSign className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                                      <input
                                        type="number"
                                        inputMode="decimal"
                                        step="0.5"
                                        min="0"
                                        value={row.price}
                                        onKeyDown={blockNonDecimalKeyDown}
                                        onChange={(e) => handleUpdateUnifiedRow('Radiology', row.id, 'price', sanitizeDecimalInput(e.target.value))}
                                        placeholder="0.00"
                                        className="w-full bg-transparent text-xs font-black text-sky-950 focus:outline-none text-center font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                      />
                                    </div>
                                  </div>
                                </div>
                              ))}

                              <div className="flex justify-between items-center pt-2 sm:pt-2.5 px-2 text-xs font-bold text-sky-900 border-t border-sky-200/60 mt-1 sm:mt-1.5">
                                <span className="font-extrabold text-[11px] sm:text-xs">Radiology Subtotal:</span>
                                <span className="font-mono text-xs sm:text-sm font-black text-sky-950 bg-white px-3 py-0.5 sm:py-1 rounded-xl border border-sky-200 shadow-2xs">
                                  ${liveRadTotal.toFixed(2)}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* LIVE TOTALS PREVIEW CARD */}
                    <div className="p-3 sm:p-4 md:p-5 rounded-2xl sm:rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white space-y-2 text-xs shadow-2xl border border-white/10">
                      <div className="flex justify-between items-center text-slate-300">
                        <span className="font-semibold flex items-center gap-1.5 text-[11px] sm:text-xs">
                          <FlaskConical className="w-3.5 h-3.5 text-purple-400" />
                          Lab Subtotal:
                        </span>
                        <span className="font-mono font-bold text-purple-300 text-xs sm:text-sm">${liveLabTotal.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between items-center text-slate-300">
                        <span className="font-semibold flex items-center gap-1.5 text-[11px] sm:text-xs">
                          <Scan className="w-3.5 h-3.5 text-sky-400" />
                          Radiology Subtotal:
                        </span>
                        <span className="font-mono font-bold text-sky-300 text-xs sm:text-sm">${liveRadTotal.toFixed(2)}</span>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 sm:pt-2.5 border-t border-white/15">
                        <div>
                          <span className="font-black text-white text-xs sm:text-sm md:text-base block">Total Calculated Diagnostic Fee:</span>
                          <span className="text-[10px] sm:text-[11px] text-purple-300/90 font-medium block">Saves pricing to database without collecting payment yet</span>
                        </div>
                        <span className="font-mono text-lg sm:text-2xl lg:text-3xl font-black text-emerald-400 self-start sm:self-auto shrink-0 bg-white/5 px-3 sm:px-4 py-1 sm:py-1.5 rounded-xl sm:rounded-2xl border border-white/10 shadow-inner">
                          ${liveGrandTotal.toFixed(2)} USD
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* WINDOW 1 FOOTER: CALCULATE ONLY */}
                  <div className="px-3 sm:px-5 py-2 sm:py-2.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 sm:gap-3 shrink-0 rounded-b-2xl sm:rounded-b-3xl">
                    <button
                      type="button"
                      onClick={() => setIsUnifiedPaymentModalOpen(false)}
                      className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] sm:text-xs border border-slate-300 transition-all cursor-pointer shadow-xs active:scale-95 flex items-center gap-1.5"
                    >
                      <X className="w-3.5 h-3.5 text-slate-500" />
                      <span>Cancel</span>
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCalculateUnifiedTotal(false)}
                        disabled={saving || (activeModalLabItems.length === 0 && activeModalRadItems.length === 0)}
                        className="px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-purple-600 via-purple-700 to-indigo-700 hover:from-purple-500 hover:to-indigo-600 disabled:opacity-50 text-white font-bold text-[11px] sm:text-xs shadow-md shadow-purple-900/30 flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 whitespace-nowrap"
                        title="Save calculated prices to the database and update order status to Calculated"
                      >
                        <Calculator className="w-3.5 h-3.5 text-white" />
                        <span>Calculate &amp; Save Total (${liveGrandTotal.toFixed(2)})</span>
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                /* WINDOW 2: CLASSIFIED PAYMENT APPROVAL & SETTLEMENT WINDOW */
                <>
                  <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 md:p-5 lg:p-6 space-y-3 sm:space-y-4 text-xs">
                    {/* Verified Order Overview Card */}
                    <div className="p-3 sm:p-4 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border border-emerald-300/80 rounded-xl sm:rounded-2xl flex items-center justify-between gap-2.5 sm:gap-3 shadow-xs">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 sm:gap-2">
                          <CreditCard className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-700 shrink-0" />
                          <h4 className="font-black text-emerald-950 text-xs sm:text-sm whitespace-nowrap truncate">Ready for Payment Approval &amp; Dispatch</h4>
                        </div>
                        <p className="text-[11px] sm:text-xs text-emerald-800 mt-0.5 truncate sm:whitespace-normal">
                          Charges calculated (<strong className="font-mono">${liveGrandTotal.toFixed(2)}</strong>). Select payment method and approve.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUnifiedModalMode('CALCULATE')}
                        className="px-2.5 sm:px-3.5 py-1.5 rounded-lg sm:rounded-xl bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-extrabold text-[11px] sm:text-xs flex items-center gap-1.5 cursor-pointer transition-all shrink-0 shadow-xs whitespace-nowrap active:scale-95"
                      >
                        <Edit3 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-700" />
                        <span>Edit Prices</span>
                      </button>
                    </div>

                    {/* Classified Breakdown Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3.5">
                      {/* Laboratory Verified Items */}
                      {activeModalLabItems.length > 0 && (
                        <div className="border border-purple-200/90 rounded-xl sm:rounded-2xl p-3 sm:p-4 bg-gradient-to-br from-purple-50/50 via-white to-purple-50/20 space-y-2 sm:space-y-2.5 shadow-xs">
                          <div className="flex items-center justify-between border-b border-purple-200/70 pb-2">
                            <span className="font-black text-purple-950 text-xs flex items-center gap-1.5 whitespace-nowrap">
                              <FlaskConical className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-purple-700" />
                              <span>Laboratory Tests ({activeModalLabItems.length})</span>
                            </span>
                            <span className="font-mono font-black text-purple-950 text-xs sm:text-sm whitespace-nowrap">${liveLabTotal.toFixed(2)}</span>
                          </div>
                          <div className="space-y-1.5 pt-0.5 max-h-40 sm:max-h-48 overflow-y-auto">
                            {activeModalLabItems.map((item) => (
                              <div key={item.id} className="flex justify-between items-center bg-white px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-purple-200/80 gap-2 shadow-2xs">
                                <span className="font-bold text-slate-900 text-xs truncate">{item.name}</span>
                                <span className="font-mono font-black text-purple-950 text-xs shrink-0">${Number(item.price || 0).toFixed(2)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Radiology Verified Items */}
                      {activeModalRadItems.length > 0 && (
                        <div className="border border-sky-200/90 rounded-xl sm:rounded-2xl p-3 sm:p-4 bg-gradient-to-br from-sky-50/50 via-white to-sky-50/20 space-y-2 sm:space-y-2.5 shadow-xs">
                          <div className="flex items-center justify-between border-b border-sky-200/70 pb-2">
                            <span className="font-black text-sky-950 text-xs flex items-center gap-1.5 whitespace-nowrap">
                              <Scan className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-700" />
                              <span>Radiology &amp; Imaging ({activeModalRadItems.length})</span>
                            </span>
                            <span className="font-mono font-black text-sky-950 text-xs sm:text-sm whitespace-nowrap">${liveRadTotal.toFixed(2)}</span>
                          </div>
                          <div className="space-y-1.5 pt-0.5 max-h-40 sm:max-h-48 overflow-y-auto">
                            {activeModalRadItems.map((item) => (
                              <div key={item.id} className="flex justify-between items-center bg-white px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-sky-200/80 gap-2 shadow-2xs">
                                <span className="font-bold text-slate-900 text-xs truncate">{item.name}</span>
                                <span className="font-mono font-black text-sky-950 text-xs shrink-0">${Number(item.price || 0).toFixed(2)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Financial Settlement Card */}
                    <div className="p-3 sm:p-4 md:p-5 rounded-2xl sm:rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white space-y-2 sm:space-y-2.5 text-xs shadow-2xl border border-white/10">
                      <div className="flex justify-between items-center text-purple-200">
                        <span className="font-semibold flex items-center gap-1.5 text-[11px] sm:text-xs">
                          <FlaskConical className="w-3.5 h-3.5 text-purple-400" />
                          Lab Subtotal:
                        </span>
                        <span className="font-mono font-bold text-white text-xs sm:text-sm">${liveLabTotal.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between items-center text-sky-200">
                        <span className="font-semibold flex items-center gap-1.5 text-[11px] sm:text-xs">
                          <Scan className="w-3.5 h-3.5 text-sky-400" />
                          Radiology Subtotal:
                        </span>
                        <span className="font-mono font-bold text-white text-xs sm:text-sm">${liveRadTotal.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between items-center text-slate-300">
                        <span className="font-semibold text-[11px] sm:text-xs">Discount ($):</span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-400 text-xs">$</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="1"
                            value={unifiedDiscount}
                            onKeyDown={blockNonDecimalKeyDown}
                            onChange={(e) => setUnifiedDiscount(sanitizeDecimalInput(e.target.value))}
                            className="w-20 sm:w-24 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl bg-white/10 border border-white/20 text-white text-right font-mono font-bold text-xs focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:bg-white/15 transition-all"
                          />
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 sm:pt-2.5 border-t border-white/15">
                        <div>
                          <span className="font-black text-white text-xs sm:text-sm md:text-base block">Total Payable Now:</span>
                          <span className="text-[10px] sm:text-[11px] text-emerald-300/90 font-medium block">Official invoice, receipt &amp; dispatch generated upon approval</span>
                        </div>
                        <span className="font-mono text-lg sm:text-2xl lg:text-3xl font-black text-emerald-400 self-start sm:self-auto shrink-0 bg-white/5 px-3 sm:px-4 py-1 sm:py-1.5 rounded-xl sm:rounded-2xl border border-white/10 shadow-inner">
                          ${liveGrandTotal.toFixed(2)} USD
                        </span>
                      </div>
                    </div>

                    {/* Payment Method Selection */}
                    <div className="space-y-1.5 sm:space-y-2 p-3 sm:p-4 bg-slate-50 border border-slate-200 rounded-xl sm:rounded-2xl">
                      <label className="block text-[11px] sm:text-xs font-black text-slate-900 uppercase tracking-wider">Select Payment Method *</label>
                      <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-5 gap-1.5 sm:gap-2">
                        {['Cash', 'EVC Plus', 'Zaad', 'Sahal', 'Credit Card'].map(m => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setUnifiedPaymentMethod(m)}
                            className={`py-2 sm:py-2.5 px-2.5 sm:px-3 rounded-xl border text-[11px] sm:text-xs font-bold transition-all cursor-pointer text-center ${
                              unifiedPaymentMethod === m
                                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-emerald-600 shadow-md shadow-emerald-900/20 font-black'
                                : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-300'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Dispatch Notice */}
                    <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-emerald-50/70 border border-emerald-200 text-emerald-900 text-[11px] sm:text-xs flex items-center gap-2 sm:gap-2.5 shadow-2xs">
                      <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 shrink-0" />
                      <span className="leading-snug font-medium">Approving payment marks orders as <strong className="font-bold">PAID</strong> and dispatches them immediately to Laboratory and Radiology clinical stations.</span>
                    </div>
                  </div>

                  {/* WINDOW 2 FOOTER: APPROVE PAYMENT ONLY */}
                  <div className="px-3 sm:px-5 py-2 sm:py-2.5 border-t border-slate-200 bg-slate-50 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 shrink-0 rounded-b-2xl sm:rounded-b-3xl">
                    <button
                      type="button"
                      onClick={() => setUnifiedModalMode('CALCULATE')}
                      className="w-full sm:w-auto justify-center px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] sm:text-xs border border-slate-300 transition-all cursor-pointer shadow-xs flex items-center gap-1.5 active:scale-95"
                    >
                      <ArrowRight className="w-3.5 h-3.5 text-slate-500 rotate-180" />
                      <span>Back to Price Workbench</span>
                    </button>
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => setIsUnifiedPaymentModalOpen(false)}
                        className="flex-1 sm:flex-none justify-center px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] sm:text-xs border border-slate-300 transition-all cursor-pointer active:scale-95"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleApproveUnifiedPayment}
                        disabled={saving || liveGrandTotal <= 0 || unifiedCalcStatus === 'Paid'}
                        className="flex-2 sm:flex-none justify-center px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-500 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-[11px] sm:text-xs shadow-md shadow-emerald-900/30 flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 whitespace-nowrap"
                        title={unifiedCalcStatus === 'Paid' ? 'Payment already processed — cannot re-submit' : 'Validate prices, set payment status to PAID, generate Invoice & Receipt, dispatch to Laboratory & Radiology, and lock payment'}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                        <span>{unifiedCalcStatus === 'Paid' ? '✓ Payment Approved' : `Approve Payment ($${liveGrandTotal.toFixed(2)})`}</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}

        {/* 8. MEDICATION PRICING & PAYMENT APPROVAL MODAL (Exactly like Lab & Radiology) */}
        {/* ========================================================================= */}
        {viewingDiagnosticModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150">
            <div className="bg-white border border-slate-200/80 rounded-3xl max-w-lg w-full p-5 sm:p-6 space-y-4 shadow-2xl relative text-slate-900 animate-in fade-in zoom-in-95 duration-150">
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white font-extrabold flex items-center justify-center text-lg shadow-md shadow-purple-900/20">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900">
                      Requested Diagnostic Tests &amp; Scans
                    </h3>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Patient: <strong className="text-slate-900">{viewingDiagnosticModal.patientName}</strong> (#{viewingDiagnosticModal.patientId})
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingDiagnosticModal(null)}
                  className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 font-bold flex items-center justify-center text-sm cursor-pointer transition-all active:scale-95"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Meta Info Card */}
              <div className="grid grid-cols-2 gap-2.5 p-3.5 bg-slate-50/80 border border-slate-200 rounded-2xl text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Ordering Doctor</span>
                  <span className="font-extrabold text-slate-900 flex items-center gap-1 mt-0.5">
                    <Stethoscope className="w-3.5 h-3.5 text-sky-600" />
                    <span>Dr. {viewingDiagnosticModal.doctorName}</span>
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Priority Urgency</span>
                  <span className="font-extrabold text-rose-600 flex items-center gap-1 mt-0.5">
                    <Zap className="w-3.5 h-3.5" />
                    <span>{viewingDiagnosticModal.urgency}</span>
                  </span>
                </div>
              </div>

              {/* Section 1: Laboratory Tests */}
              {viewingDiagnosticModal.labTests.length > 0 && (
                <div className="p-4 rounded-2xl bg-gradient-to-br from-purple-50/70 via-white to-purple-50/30 border border-purple-200 space-y-2.5 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-purple-950 flex items-center gap-1.5">
                      <FlaskConical className="w-4 h-4 text-purple-600" />
                      <span>Laboratory Tests Requested</span>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-900 text-[10.5px] font-black border border-purple-200">
                      {viewingDiagnosticModal.labTests.length} Tests
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {viewingDiagnosticModal.labTests.map((test, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-purple-300 text-purple-950 font-bold text-xs shadow-2xs"
                      >
                        <FlaskConical className="w-3.5 h-3.5 text-purple-600" />
                        <span>{test}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Section 2: Radiology Scans */}
              {viewingDiagnosticModal.radScans.length > 0 && (
                <div className="p-4 rounded-2xl bg-gradient-to-br from-sky-50/70 via-white to-sky-50/30 border border-sky-200 space-y-2.5 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-sky-950 flex items-center gap-1.5">
                      <Scan className="w-4 h-4 text-sky-600" />
                      <span>Radiology Imaging Scans Requested</span>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-900 text-[10.5px] font-black border border-sky-200">
                      {viewingDiagnosticModal.radScans.length} Scans
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {viewingDiagnosticModal.radScans.map((scan, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-sky-300 text-sky-950 font-bold text-xs shadow-2xs"
                      >
                        <Scan className="w-3.5 h-3.5 text-sky-600" />
                        <span>{scan}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Footer */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-medium">Diagnostic Fee:</span>
                  <strong className="font-mono text-slate-900 text-sm">${viewingDiagnosticModal.totalFee.toFixed(2)}</strong>
                  {viewingDiagnosticModal.isPaid ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-black text-[10.5px] border border-emerald-300">
                      ✓ Paid
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-black text-[10.5px] border border-amber-300">
                      Awaiting Payment
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setViewingDiagnosticModal(null)}
                  className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs cursor-pointer transition-all shadow-xs active:scale-95"
                >
                  Close View
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 8B. DEDICATED OFFICIAL CLINICAL PRESCRIPTION SHEET MODAL */}
        {viewingPrescriptionDetail && (
          <div className="fixed inset-0 z-60 bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-slate-900 animate-in fade-in zoom-in-95 duration-200">
              {/* Printable Prescription Document Header */}
              <div className="px-6 py-4 bg-gradient-to-r from-blue-900 via-blue-800 to-indigo-900 text-white flex items-center justify-between shrink-0 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center text-xl font-bold border border-white/20">
                    💊
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-black tracking-wide uppercase">
                        Somali Royal Hospital &amp; Specialist Center
                      </h3>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/40 text-blue-100 font-bold border border-blue-400/30">
                        Rx Official Order
                      </span>
                    </div>
                    <p className="text-[11px] text-blue-200 font-medium">
                      Department of Pharmacy &amp; Clinical Pharmacology • Prescription Verification Sheet
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingPrescriptionDetail(null)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-sm font-bold cursor-pointer transition-all"
                  title="Close"
                >
                  ✕
                </button>
              </div>

              {/* Modal Body (Scrollable) */}
              <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1 text-xs">
                {/* Top Meta Bar: Rx ID, Date, Dispense Status */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200 text-[11px]">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Rx Order Code</span>
                    <span className="font-mono font-extrabold text-blue-700 text-xs">
                      {viewingPrescriptionDetail.rxId || 'RX-2026-OFFICIAL'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Issue Date</span>
                    <span className="font-bold text-slate-800">
                      {viewingPrescriptionDetail.date || 'Today'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Prescribing Doctor</span>
                    <span className="font-bold text-slate-800">
                      👨‍⚕️ {viewingPrescriptionDetail.doctorName || 'Attending Doctor'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Clinic Department</span>
                    <span className="font-bold text-slate-800">
                      🏥 {viewingPrescriptionDetail.department || 'Cardiology'}
                    </span>
                  </div>
                </div>

                {/* Patient Banner */}
                <div className="p-3.5 rounded-2xl bg-blue-50/60 border border-blue-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-blue-800 uppercase tracking-wider block">Patient Information</span>
                    <p className="text-sm font-black text-slate-900">
                      {viewingPrescriptionDetail.patientName || paymentForm.patientName || 'Patient'}
                    </p>
                    <p className="text-[11px] text-slate-600 font-mono">
                      MRN / Patient ID: <strong>{viewingPrescriptionDetail.patientId || paymentForm.patientId || 'P-0001'}</strong>
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">Dispense State</span>
                    <span className="inline-block px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[11px] border border-emerald-300">
                      ✓ Verified by Pharmacy
                    </span>
                  </div>
                </div>

                {/* Medication Table */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <span>📋</span>
                      <span>Prescribed Medications &amp; Dosage Instructions</span>
                    </h4>
                    <span className="text-[11px] text-slate-500 font-bold">
                      {viewingPrescriptionDetail.items.length} item(s)
                    </span>
                  </div>

                  <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-bold">
                          <th className="py-2.5 px-3">#</th>
                          <th className="py-2.5 px-3">Medicine &amp; Strength</th>
                          <th className="py-2.5 px-3">Dosage &amp; Route</th>
                          <th className="py-2.5 px-3">Frequency &amp; Duration</th>
                          <th className="py-2.5 px-3 text-center">Qty</th>
                          <th className="py-2.5 px-3 text-right">Price</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {viewingPrescriptionDetail.items.map((med, idx) => (
                          <tr key={med.id || idx} className="hover:bg-blue-50/30 transition-colors">
                            <td className="py-2.5 px-3 font-mono text-slate-400 font-bold">{idx + 1}</td>
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-slate-900 text-xs">{med.name}</div>
                              <div className="flex items-center gap-1 text-[10px] text-slate-500">
                                {med.strength && <span className="font-semibold text-blue-700">{med.strength}</span>}
                                <span>•</span>
                                <span>{med.dosageForm || 'Tablet'}</span>
                              </div>
                              {med.instructions && (
                                <div className="mt-1 p-1 bg-amber-50 rounded text-[10px] text-amber-900 border border-amber-200/60 italic">
                                  💡 {med.instructions}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="font-semibold text-slate-800 block">{med.dosage || '1 Dose'}</span>
                              <span className="text-[10px] text-slate-500">{med.route || 'Oral'}</span>
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="font-semibold text-slate-800 block">{med.frequency || 'Daily'}</span>
                              <span className="text-[10px] text-slate-500">{med.duration || '7 Days'}</span>
                            </td>
                            <td className="py-2.5 px-3 text-center font-bold text-slate-800">
                              {med.quantity || 1}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <span className="font-bold text-blue-700 block">
                                ${Number(med.totalPrice || ((med.quantity || 1) * (med.unitPrice || 5))).toFixed(2)}
                              </span>
                              <span className="text-[9px] text-slate-400">
                                @${Number(med.unitPrice || 5).toFixed(2)}/ea
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Total Calculation & Verification Box */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="space-y-0.5 text-slate-600">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Clinical Signature &amp; Stamp</span>
                    <p className="text-[11px] font-semibold text-slate-700">
                      Digitally Authorized: <strong>{viewingPrescriptionDetail.doctorName || 'Attending Physician'}</strong>
                    </p>
                    <p className="text-[10px] text-slate-400">
                      Licensed by Ministry of Health • Prescription valid for 30 days
                    </p>
                  </div>
                  <div className="text-right shrink-0 bg-white px-4 py-2 rounded-xl border border-blue-200 shadow-2xs">
                    <span className="text-[10px] uppercase font-bold text-slate-500 block">Total Medication Fee</span>
                    <span className="text-base font-black text-blue-700">
                      ${Number(viewingPrescriptionDetail.totalCost).toFixed(2)} USD
                    </span>
                  </div>
                </div>
              </div>

              {/* Modal Actions Footer */}
              <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
                <button
                  type="button"
                  onClick={() => setViewingPrescriptionDetail(null)}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs border border-slate-300 transition-all cursor-pointer shadow-xs"
                >
                  Close Sheet
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== 'undefined') window.print()
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs border border-slate-300 flex items-center gap-1.5 cursor-pointer transition-all shadow-xs"
                  >
                    <span>🖨️</span>
                    <span>Print Rx</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentForm(prev => ({ ...prev, rxFee: viewingPrescriptionDetail.totalCost }))
                      setPaymentToastMessage(`✓ Applied Prescription Fee of $${viewingPrescriptionDetail.totalCost.toFixed(2)} USD to payment bill`)
                      setTimeout(() => setPaymentToastMessage(''), 4000)
                      setViewingPrescriptionDetail(null)
                    }}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs flex items-center gap-1.5 cursor-pointer transition-all shadow-sm hover:scale-[1.02]"
                  >
                    <span>✓</span>
                    <span>Apply to Bill (${Number(viewingPrescriptionDetail.totalCost).toFixed(2)})</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Appointment Cancellation Modal: Dual Option (Refund vs No Refund) */}
        {cancellingAppointment && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col text-slate-900">
              {/* Modal Header */}
              <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-rose-50 to-white">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 border border-rose-200 flex items-center justify-center text-lg font-bold">
                    ✕
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 leading-tight">
                      Cancel Appointment #{cancellingAppointment.id}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Choose cancellation policy &amp; refund status
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCancellingAppointment(null)}
                  disabled={isCancellingApt}
                  className="w-8 h-8 rounded-full border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-5 space-y-4 text-xs">
                {/* Patient & Appointment Summary Card */}
                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Patient Details</span>
                    <span className="font-mono text-[11px] font-extrabold text-[#1E88E5] bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                      Apt #{cancellingAppointment.id}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-extrabold text-slate-900 text-sm">
                        {cancellingAppointment.patientName || cancellingAppointment.patient_name || 'Patient'}
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium">
                        Physician: <strong className="text-slate-800">{cancellingAppointment.doctor || cancellingAppointment.doctor_name || 'Attending Doctor'}</strong> ({cancellingAppointment.department || 'General Medicine'})
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-bold text-[#1E88E5]">
                        {cancellingAppointment.time || cancellingAppointment.appointment_time || '10:00 AM'}
                      </div>
                      <div className="font-mono text-[10px] text-slate-400">
                        {cancellingAppointment.date || 'Today'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Clarification prompt */}
                <div className="text-slate-700 text-xs font-semibold">
                  Please select how you would like to handle this cancellation:
                </div>

                {/* Option 0: Patient Missed Appointment Time (No Show) */}
                <div className="border-2 border-rose-200 hover:border-rose-400 rounded-2xl p-4 bg-rose-50/50 transition-all space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">⏰</span>
                      <div>
                        <h4 className="font-extrabold text-rose-950 text-sm">Patient Missed Time (No Show / Waqtigii waa la waayay)</h4>
                        <p className="text-[11px] text-rose-800/80 font-medium mt-0.5">
                          Cancel this appointment because the patient did not arrive on time. This immediately <strong>frees the doctor&apos;s time slot</strong> for other patients.
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-end pt-2 border-t border-rose-200/70">
                    <button
                      type="button"
                      onClick={() => handleConfirmCancelAppointment(false, true)}
                      disabled={isCancellingApt}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-md shadow-rose-600/20 transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <span>⏰</span>
                      <span>{isCancellingApt ? 'Processing...' : 'Cancel — Missed Time (No Show)'}</span>
                    </button>
                  </div>
                </div>

                {/* Option 1: Cancel with Refund (only when appointment fee was paid) */}
                {(Number(cancellingAppointment.fee || 0) > 0 && cancellingAppointment.payment_status === 'Paid') && (
                <div className="border-2 border-emerald-200 hover:border-emerald-400 rounded-2xl p-4 bg-emerald-50/40 transition-all space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">💸</span>
                      <div>
                        <h4 className="font-extrabold text-emerald-950 text-sm">Option 1: Cancel &amp; Issue Refund</h4>
                        <p className="text-[11px] text-emerald-800/80 font-medium mt-0.5">
                          Return the registration fee to the patient. This will immediately <strong>subtract the money from the live payment balance</strong> and log a refund invoice in financial reports.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-emerald-200/60">
                    <div className="flex items-center gap-2">
                      <label className="font-bold text-emerald-900 text-[11px]">Fee to Refund ($):</label>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.5"
                        value={cancelRefundAmount}
                        onKeyDown={blockNonDecimalKeyDown}
                        onChange={e => setCancelRefundAmount(sanitizeDecimalInput(e.target.value))}
                        disabled={isCancellingApt}
                        className="w-20 px-2.5 py-1 rounded-lg border border-emerald-300 bg-white font-mono font-extrabold text-emerald-950 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleConfirmCancelAppointment(true)}
                      disabled={isCancellingApt || Number(cancelRefundAmount) <= 0}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <span>💸</span>
                      <span>{isCancellingApt ? 'Processing...' : `Refund $${Number(cancelRefundAmount || 0).toFixed(2)} & Cancel`}</span>
                    </button>
                  </div>
                </div>
                )}

                {/* Option 2: Cancel without Refund */}
                <div className="border-2 border-slate-200 hover:border-slate-300 rounded-2xl p-4 bg-slate-50/60 transition-all space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">🚫</span>
                      <div>
                        <h4 className="font-extrabold text-slate-900 text-sm">Option 2: Cancel Only (No Refund)</h4>
                        <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                          Cancel the appointment normally without refunding any money. <strong>No deduction</strong> will be made from the payment balance or daily collection.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => handleConfirmCancelAppointment(false)}
                      disabled={isCancellingApt}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white font-extrabold text-xs shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <span>✕</span>
                      <span>{isCancellingApt ? 'Processing...' : 'Cancel Appointment (No Refund)'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setCancellingAppointment(null)}
                  disabled={isCancellingApt}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs border border-slate-200 transition-colors cursor-pointer"
                >
                  Keep Appointment
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Attractive Clinical Notice Dialog (Replaces native browser alert) */}
        {clinicalNotice && clinicalNotice.isOpen && (
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md transition-all duration-200"
            onClick={() => setClinicalNotice(null)}
          >
            <div
              className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-100 overflow-hidden transform transition-all duration-200 scale-100"
              onClick={e => e.stopPropagation()}
            >
              {/* Header with decorative accent & glowing icon */}
              <div className={`px-6 pt-6 pb-4 flex items-start gap-4 ${clinicalNotice.type === 'error' ? 'bg-rose-50/90 border-b border-rose-100' :
                  clinicalNotice.type === 'success' ? 'bg-emerald-50/90 border-b border-emerald-100' :
                    clinicalNotice.type === 'info' ? 'bg-sky-50/90 border-b border-sky-100' :
                      'bg-amber-50/90 border-b border-amber-100'
                }`}>
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0 shadow-sm ${clinicalNotice.type === 'error' ? 'bg-rose-500 text-white shadow-rose-500/30' :
                    clinicalNotice.type === 'success' ? 'bg-emerald-500 text-white shadow-emerald-500/30' :
                      clinicalNotice.type === 'info' ? 'bg-sky-500 text-white shadow-sky-500/30' :
                        'bg-amber-500 text-white shadow-amber-500/30'
                  }`}>
                  {clinicalNotice.type === 'error' ? '🚫' : clinicalNotice.type === 'success' ? '✓' : clinicalNotice.type === 'info' ? 'ℹ️' : '⚠️'}
                </div>
                <div className="flex-1 min-w-0 pt-0.5">
                  <span className={`text-[10px] font-black uppercase tracking-widest ${clinicalNotice.type === 'error' ? 'text-rose-700' :
                      clinicalNotice.type === 'success' ? 'text-emerald-700' :
                        clinicalNotice.type === 'info' ? 'text-sky-700' :
                          'text-amber-700'
                    }`}>
                    Hospital Notice
                  </span>
                  <h3 className="text-base font-extrabold text-slate-900 leading-snug mt-0.5">
                    {clinicalNotice.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setClinicalNotice(null)}
                  className="text-slate-400 hover:text-slate-700 rounded-xl p-1 hover:bg-slate-200/60 transition-colors cursor-pointer"
                  title="Close"
                >
                  ✕
                </button>
              </div>

              {/* Notice Body */}
              <div className="p-6 space-y-5">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 text-xs font-semibold text-slate-700 leading-relaxed shadow-inner">
                  {clinicalNotice.message}
                </div>

                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => setClinicalNotice(null)}
                    className={`w-full sm:w-auto px-6 py-2.5 rounded-xl font-black text-xs text-white shadow-md transition-all cursor-pointer ${clinicalNotice.type === 'error' ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/25' :
                        clinicalNotice.type === 'success' ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/25' :
                          clinicalNotice.type === 'info' ? 'bg-sky-600 hover:bg-sky-700 shadow-sky-600/25' :
                            'bg-amber-600 hover:bg-amber-700 shadow-amber-600/25'
                      }`}
                  >
                    Understood
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* DOCTOR PROFILE COMPREHENSIVE MODAL */}
        {showDoctorProfileModal && selectedDoctorProfile && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-md animate-fadeIn">
            <div className="bg-white rounded-3xl shadow-2xl border border-slate-200/90 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-scaleUp">

              {/* Modal Header with Dual Logo Gradient */}
              <div className="bg-gradient-to-r from-[#0a192f] via-[#0f2d59] to-[#1e40af] text-white p-5 sm:p-6 relative overflow-hidden shrink-0">
                <div className="absolute -right-8 -bottom-8 w-40 h-40 rounded-full bg-blue-400/10 pointer-events-none blur-xl"></div>
                <div className="absolute top-0 right-1/4 w-32 h-32 rounded-full bg-cyan-400/10 pointer-events-none blur-lg"></div>

                <div className="flex items-start justify-between gap-4 relative z-10">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-blue-500 via-indigo-600 to-[#0a192f] text-white font-black text-2xl sm:text-3xl flex items-center justify-center shadow-lg shadow-blue-900/40 ring-4 ring-white/20 shrink-0 overflow-hidden relative">
                      {selectedDoctorProfile.avatar_url || selectedDoctorProfile.avatar ? (
                        <img
                          src={selectedDoctorProfile.avatar_url || selectedDoctorProfile.avatar}
                          alt={selectedDoctorProfile.name}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none'
                          }}
                        />
                      ) : (
                        getInitials(selectedDoctorProfile.name)
                      )}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                          {selectedDoctorProfile.name}
                        </h3>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-blue-500/25 border border-blue-400/40 text-blue-100">
                          <svg className="w-3 h-3 text-cyan-300" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                          </svg>
                          Verified Staff
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-1.5 text-xs text-blue-100/90 font-medium">
                        <span className="px-2.5 py-0.5 rounded-lg bg-white/15 backdrop-blur-xs font-bold text-white">
                          {selectedDoctorProfile.dept || 'General Medicine'}
                        </span>
                        <span className="hidden sm:inline opacity-40">•</span>
                        <span className="font-mono text-cyan-200">
                          {selectedDoctorProfile.room || 'Room 101'}
                        </span>
                        <span className="hidden sm:inline opacity-40">•</span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${selectedDoctorProfile.status === 'On Call' ? 'bg-amber-400/25 text-amber-200 border border-amber-400/40' :
                            selectedDoctorProfile.status === 'On Leave' ? 'bg-rose-400/25 text-rose-200 border border-rose-400/40' :
                              'bg-emerald-400/25 text-emerald-200 border border-emerald-400/40'
                          }`}>
                          ● {selectedDoctorProfile.status || 'Available Today'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowDoctorProfileModal(false)}
                    className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
                    title="Close Profile"
                  >
                    ✕
                  </button>
                </div>

                {/* Quick Info Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-5 pt-4 border-t border-white/15 text-xs">
                  <div className="bg-white/10 backdrop-blur-xs rounded-xl p-2.5">
                    <span className="text-[10px] uppercase font-bold text-blue-200/75 block">Duty Shift</span>
                    <span className="font-bold text-white text-xs">{selectedDoctorProfile.shift || 'Morning (8am-2pm)'}</span>
                  </div>
                  <div className="bg-white/10 backdrop-blur-xs rounded-xl p-2.5">
                    <span className="text-[10px] uppercase font-bold text-blue-200/75 block">Phone Contact</span>
                    <span className="font-bold font-mono text-white text-xs">{selectedDoctorProfile.phone || '+252 61 500 0000'}</span>
                  </div>
                  <div className="bg-white/10 backdrop-blur-xs rounded-xl p-2.5">
                    <span className="text-[10px] uppercase font-bold text-blue-200/75 block">Email Address</span>
                    <span className="font-bold text-white text-xs truncate block">{selectedDoctorProfile.email || `${selectedDoctorProfile.name?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'doctor'}@hospital.com`}</span>
                  </div>
                  <div className="bg-white/10 backdrop-blur-xs rounded-xl p-2.5">
                    <span className="text-[10px] uppercase font-bold text-blue-200/75 block">Consultation Fee</span>
                    <span className="font-bold font-mono text-emerald-300 text-xs">$10.00 / Visit</span>
                  </div>
                </div>
              </div>

              {/* Modal Navigation Tabs */}
              <div className="flex items-center gap-1 px-6 border-b border-slate-200 bg-slate-50/80 overflow-x-auto shrink-0">
                {[
                  { id: 'overview', label: 'Overview & Bio', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
                  {
                    id: 'queue',
                    label: 'Queue & Patients Today',
                    badge: queueVisits.filter(q => (q.doctor || q.doctor_name) === selectedDoctorProfile.name && (q.status || '').toLowerCase() === 'waiting').length,
                    icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z'
                  },
                  { id: 'schedule', label: 'Weekly Schedule', icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
                  { id: 'activity', label: 'Diagnostics & Rx', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4' }
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveDoctorProfileTab(tab.id as any)}
                    className={`py-3.5 px-4 font-bold text-xs border-b-2 transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${activeDoctorProfileTab === tab.id
                        ? 'border-[#0D4ED8] text-[#0D4ED8] bg-white font-extrabold shadow-2xs'
                        : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-100/60'
                      }`}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d={tab.icon} />
                    </svg>
                    <span>{tab.label}</span>
                    {tab.badge !== undefined && tab.badge > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-blue-600 text-white">
                        {tab.badge}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {/* Modal Body Content */}
              <div className="p-6 overflow-y-auto max-h-[60vh] space-y-6 bg-slate-50/50 scrollbar-thin">

                {/* TAB 1: Overview & Bio */}
                {activeDoctorProfileTab === 'overview' && (
                  <div className="space-y-6 animate-fadeIn">
                    {/* Summary Metric Cards with Gradient */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div className="bg-gradient-to-br from-[#0a192f] to-[#1e40af] text-white p-4 rounded-2xl shadow-sm space-y-1">
                        <span className="text-[10px] uppercase tracking-wider font-extrabold text-blue-200">Active Queue</span>
                        <div className="text-2xl font-black">
                          {queueVisits.filter(q => (q.doctor || q.doctor_name) === selectedDoctorProfile.name && (q.status || '').toLowerCase() === 'waiting').length}
                        </div>
                        <p className="text-[10px] text-blue-200/80">Patients waiting now</p>
                      </div>

                      <div className="bg-gradient-to-br from-[#0f2d59] to-cyan-700 text-white p-4 rounded-2xl shadow-sm space-y-1">
                        <span className="text-[10px] uppercase tracking-wider font-extrabold text-cyan-200">Total Bookings</span>
                        <div className="text-2xl font-black">
                          {appointments.filter(a => (a.doctor || a.doctor_name) === selectedDoctorProfile.name).length}
                        </div>
                        <p className="text-[10px] text-cyan-200/80">Scheduled appointments</p>
                      </div>

                      <div className="bg-gradient-to-br from-[#1e3a8a] to-indigo-700 text-white p-4 rounded-2xl shadow-sm space-y-1">
                        <span className="text-[10px] uppercase tracking-wider font-extrabold text-indigo-200">Consulted Today</span>
                        <div className="text-2xl font-black">
                          {queueVisits.filter(q => (q.doctor || q.doctor_name) === selectedDoctorProfile.name && ((q.status || '').toLowerCase() === 'completed' || (q.status || '').toLowerCase() === 'signed')).length}
                        </div>
                        <p className="text-[10px] text-indigo-200/80">Visits completed</p>
                      </div>

                      <div className="bg-gradient-to-br from-emerald-800 to-teal-700 text-white p-4 rounded-2xl shadow-sm space-y-1">
                        <span className="text-[10px] uppercase tracking-wider font-extrabold text-emerald-200">Staff Status</span>
                        <div className="text-lg font-black mt-1 truncate">
                          {selectedDoctorProfile.status || 'Active'}
                        </div>
                        <p className="text-[10px] text-emerald-200/80">Duty station ready</p>
                      </div>
                    </div>

                    {/* Doctor Details Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {/* Clinical Details */}
                      <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-4">
                        <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                          <svg className="w-4 h-4 text-[#0D4ED8]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                          </svg>
                          <span>Clinical Department & Office</span>
                        </h4>
                        <div className="space-y-2.5 text-xs">
                          <div className="flex justify-between py-1.5 border-b border-slate-100">
                            <span className="text-slate-500 font-medium">Department / Specialty:</span>
                            <span className="font-extrabold text-slate-900">{selectedDoctorProfile.dept || 'General Medicine'}</span>
                          </div>
                          <div className="flex justify-between py-1.5 border-b border-slate-100">
                            <span className="text-slate-500 font-medium">Duty Room / Office:</span>
                            <span className="font-bold text-slate-900 font-mono">{selectedDoctorProfile.room || 'Room 101'}</span>
                          </div>
                          <div className="flex justify-between py-1.5 border-b border-slate-100">
                            <span className="text-slate-500 font-medium">Assigned Shift:</span>
                            <span className="font-bold text-slate-900">{selectedDoctorProfile.shift || 'Morning (8am-2pm)'}</span>
                          </div>
                          <div className="flex justify-between py-1.5 border-b border-slate-100">
                            <span className="text-slate-500 font-medium">Consultation Type:</span>
                            <span className="font-bold text-slate-900">OPD & Inpatient Consultation</span>
                          </div>
                          <div className="flex justify-between py-1.5">
                            <span className="text-slate-500 font-medium">Staff ID:</span>
                            <span className="font-mono text-slate-700 font-bold">DOC-{String(selectedDoctorProfile.id || '101').padStart(4, '0')}</span>
                          </div>
                        </div>
                      </div>

                      {/* Contact & Bio Information */}
                      <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-4">
                        <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                          <svg className="w-4 h-4 text-[#0D4ED8]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                          </svg>
                          <span>Contact & Communication</span>
                        </h4>
                        <div className="space-y-2.5 text-xs">
                          <div className="flex justify-between py-1.5 border-b border-slate-100">
                            <span className="text-slate-500 font-medium">Direct Phone:</span>
                            <span className="font-bold font-mono text-slate-900">{selectedDoctorProfile.phone || '+252 61 500 0000'}</span>
                          </div>
                          <div className="flex justify-between py-1.5 border-b border-slate-100">
                            <span className="text-slate-500 font-medium">Hospital Email:</span>
                            <span className="font-bold text-slate-900 truncate max-w-[200px]">{selectedDoctorProfile.email || 'doctor@hospital.com'}</span>
                          </div>
                          <div className="flex justify-between py-1.5 border-b border-slate-100">
                            <span className="text-slate-500 font-medium">Intercom Status:</span>
                            <span className="font-bold text-emerald-600 flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                              Connected & Online
                            </span>
                          </div>
                          <div className="flex justify-between py-1.5">
                            <span className="text-slate-500 font-medium">Reception Access:</span>
                            <span className="font-bold text-blue-600">Direct Queue Dispatch Allowed</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Bio & Clinical Background */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-2">
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">Professional Summary & Bio</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {selectedDoctorProfile.name} is a board-certified specialist in {selectedDoctorProfile.dept || 'Medicine'} at Somali Royal Hospital. Responsible for daily OPD clinical assessments, emergency consultations, inpatient rounds, and diagnostic order approvals.
                      </p>
                    </div>
                  </div>
                )}

                {/* TAB 2: Today's Queue & Patients */}
                {activeDoctorProfileTab === 'queue' && (
                  <div className="space-y-4 animate-fadeIn">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">Patients in Queue for {selectedDoctorProfile.name}</h4>
                        <p className="text-[11px] text-slate-500 font-medium">Live queue and assigned consultation visits</p>
                      </div>
                      <span className="px-3 py-1 rounded-full text-xs font-black bg-blue-50 text-blue-700 border border-blue-200">
                        {queueVisits.filter(q => (q.doctor || q.doctor_name) === selectedDoctorProfile.name).length} Total Visits Today
                      </span>
                    </div>

                    {(() => {
                      const docQueue = queueVisits.filter(q => (q.doctor || q.doctor_name) === selectedDoctorProfile.name)
                      if (docQueue.length === 0) {
                        return (
                          <div className="bg-white rounded-2xl p-10 text-center border border-dashed border-slate-200 space-y-2">
                            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center font-bold text-lg">
                              🏥
                            </div>
                            <h5 className="font-bold text-slate-800 text-sm">No Active Patients in Queue</h5>
                            <p className="text-xs text-slate-500 max-w-sm mx-auto">
                              There are currently no patients waiting or assigned to {selectedDoctorProfile.name} in today&apos;s queue.
                            </p>
                          </div>
                        )
                      }

                      return (
                        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 text-[10px] uppercase tracking-wider">
                              <tr>
                                <th className="p-3">Token #</th>
                                <th className="p-3">Patient</th>
                                <th className="p-3">Visit Type</th>
                                <th className="p-3">Priority</th>
                                <th className="p-3">Status</th>
                                <th className="p-3 text-right">Time</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {docQueue.map(v => (
                                <tr key={v.id} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="p-3 font-mono font-black text-blue-700">#{v.token_no || v.tokenNo}</td>
                                  <td className="p-3">
                                    <div className="font-bold text-slate-900">{v.patient_name || v.patientName}</div>
                                    <div className="text-[10px] font-mono text-slate-400">{v.patient_id || v.patientId}</div>
                                  </td>
                                  <td className="p-3 text-slate-700">{v.visit_type || v.visitType || 'General Consultation'}</td>
                                  <td className="p-3">
                                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${(v.priority || '').toLowerCase() === 'emergency' ? 'bg-rose-100 text-rose-800' :
                                        (v.priority || '').toLowerCase() === 'urgent' ? 'bg-amber-100 text-amber-800' :
                                          'bg-slate-100 text-slate-700'
                                      }`}>
                                      {v.priority || 'Normal'}
                                    </span>
                                  </td>
                                  <td className="p-3">
                                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${(v.status || '').toLowerCase() === 'completed' ? 'bg-emerald-100 text-emerald-800' :
                                        (v.status || '').toLowerCase() === 'waiting' ? 'bg-blue-100 text-blue-800' :
                                          'bg-amber-100 text-amber-800'
                                      }`}>
                                      {v.status || 'Waiting'}
                                    </span>
                                  </td>
                                  <td className="p-3 text-right font-mono text-slate-500">{v.time || v.visit_time || 'Today'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )
                    })()}
                  </div>
                )}

                {/* TAB 3: Weekly Schedule */}
                {activeDoctorProfileTab === 'schedule' && (
                  <div className="space-y-4 animate-fadeIn">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">Weekly Duty Timetable & Clinic Hours</h4>
                        <p className="text-[11px] text-slate-500 font-medium">Official hospital duty shifts and consulting room assignments</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {[
                        { day: 'Monday', time: '08:00 AM - 02:00 PM', shift: 'Morning Clinic (OPD)', room: selectedDoctorProfile.room || 'Room 101' },
                        { day: 'Tuesday', time: '08:00 AM - 02:00 PM', shift: 'Morning Clinic (OPD)', room: selectedDoctorProfile.room || 'Room 101' },
                        { day: 'Wednesday', time: '02:00 PM - 08:00 PM', shift: 'Evening Consultations', room: selectedDoctorProfile.room || 'Room 101' },
                        { day: 'Thursday', time: '08:00 AM - 04:00 PM', shift: 'Inpatient Ward Rounds & OPD', room: 'Inpatient Wing' },
                        { day: 'Friday', time: 'OFF DUTY', shift: 'Weekly Rest', room: '-' },
                        { day: 'Saturday', time: '09:00 AM - 03:00 PM', shift: 'Specialist Clinic', room: selectedDoctorProfile.room || 'Room 101' },
                        { day: 'Sunday', time: '08:00 AM - 02:00 PM', shift: 'Morning Clinic (OPD)', room: selectedDoctorProfile.room || 'Room 101' }
                      ].map(s => (
                        <div key={s.day} className={`p-4 rounded-2xl border shadow-sm flex items-center justify-between transition-all ${s.time === 'OFF DUTY' ? 'bg-amber-50/50 border-amber-200/80' : 'bg-white border-slate-200/90 hover:border-blue-300'
                          }`}>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-slate-900 text-sm">{s.day}</span>
                              {s.room !== '-' && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-600">
                                  {s.room}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">{s.shift}</p>
                          </div>
                          <div className="text-right font-mono text-xs">
                            <span className={`font-black ${s.time === 'OFF DUTY' ? 'text-amber-700 bg-amber-100/80 px-2 py-0.5 rounded-md' : 'text-slate-800'}`}>
                              {s.time}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* TAB 4: Diagnostics & Rx Activity */}
                {activeDoctorProfileTab === 'activity' && (
                  <div className="space-y-4 animate-fadeIn">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">Diagnostic Orders & Clinical Activity</h4>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Lab Orders */}
                      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-sm space-y-3">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <span className="font-bold text-xs text-slate-800">Laboratory Requests</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                            {labRequests.filter((l: any) => (l.doctor_name || l.doctorName) === selectedDoctorProfile.name).length} Orders
                          </span>
                        </div>
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {labRequests.filter((l: any) => (l.doctor_name || l.doctorName) === selectedDoctorProfile.name).slice(0, 5).map((l: any) => (
                            <div key={l.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs flex justify-between items-center">
                              <div>
                                <div className="font-bold text-slate-800">{l.test_names || l.testNames || 'Blood Chemistry'}</div>
                                <div className="text-[10px] text-slate-500">{l.patient_name || l.patientName}</div>
                              </div>
                              <span className="font-mono text-[10px] text-purple-700 font-bold">{l.status || 'Pending'}</span>
                            </div>
                          ))}
                          {labRequests.filter((l: any) => (l.doctor_name || l.doctorName) === selectedDoctorProfile.name).length === 0 && (
                            <p className="text-xs text-slate-400 py-4 text-center">No lab requests recorded.</p>
                          )}
                        </div>
                      </div>

                      {/* Radiology Orders */}
                      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-sm space-y-3">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <span className="font-bold text-xs text-slate-800">Radiology & Imaging Scans</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                            {radiologyRequests.filter((r: any) => (r.doctor_name || r.doctorName) === selectedDoctorProfile.name).length} Scans
                          </span>
                        </div>
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {radiologyRequests.filter((r: any) => (r.doctor_name || r.doctorName) === selectedDoctorProfile.name).slice(0, 5).map((r: any) => (
                            <div key={r.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs flex justify-between items-center">
                              <div>
                                <div className="font-bold text-slate-800">{r.scan_type || r.scanType || 'X-Ray Scan'} - {r.body_part || r.bodyPart || 'Chest'}</div>
                                <div className="text-[10px] text-slate-500">{r.patient_name || r.patientName}</div>
                              </div>
                              <span className="font-mono text-[10px] text-sky-700 font-bold">{r.status || 'Pending'}</span>
                            </div>
                          ))}
                          {radiologyRequests.filter((r: any) => (r.doctor_name || r.doctorName) === selectedDoctorProfile.name).length === 0 && (
                            <p className="text-xs text-slate-400 py-4 text-center">No imaging scans recorded.</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

              </div>

              {/* Modal Action Footer */}
              <div className="p-4 sm:p-5 bg-white border-t border-slate-200/90 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
                <div className="text-xs text-slate-500 font-medium">
                  Hospital System • Doctor Profile Viewer
                </div>

                <div className="flex items-center gap-2.5 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setShowDoctorProfileModal(false)}
                    className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
                  >
                    Close Profile
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowDoctorProfileModal(false)
                      setAppointmentForm(prev => ({ ...prev, doctor: selectedDoctorProfile.name }))
                      openModal('appointment')
                    }}
                    className="flex-1 sm:flex-initial px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#0a192f] via-[#0f2d59] to-[#1e40af] hover:from-[#0f2d59] hover:to-[#1e3a8a] text-white font-extrabold text-xs shadow-md shadow-blue-900/20 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <span>Book Appointment with {selectedDoctorProfile.name}</span>
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* Check-In Fee Payment & Queue Dispatch Modal */}
        {checkInPaymentModal.isOpen && checkInPaymentModal.patient && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-md animate-fadeIn">
            <div className="bg-white rounded-3xl shadow-2xl border border-slate-200/90 w-full max-w-lg overflow-hidden animate-scaleUp">

              {/* Header */}
              <div className="bg-gradient-to-r from-[#004D40] via-[#007A55] to-[#009688] text-white p-5 sm:p-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-48 h-48 bg-white/5 rounded-full blur-2xl -mr-16 -mt-16 pointer-events-none" />

                <div className="relative z-10 flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-inner">
                      <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/20 text-white border border-white/20">
                          Workflow Check-In & Fee
                        </span>
                      </div>
                      <h3 className="text-lg sm:text-xl font-black text-white tracking-tight mt-0.5">
                        {checkInPaymentModal.appointment ? 'Appointment Check-In & Payment' : 'Consultation Check-In'}
                      </h3>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setCheckInPaymentModal(prev => ({ ...prev, isOpen: false, patient: null, appointment: null }))}
                    className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <form onSubmit={handleConfirmCheckInPayment} className="p-5 sm:p-6 space-y-4">

                {/* Patient Info Card */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Patient Details</div>
                    <div className="text-sm font-extrabold text-slate-900 truncate">
                      {checkInPaymentModal.patient.full_name || checkInPaymentModal.patient.name}
                    </div>
                    <div className="text-xs text-slate-500 font-mono mt-0.5">
                      {formatShortPatientId(checkInPaymentModal.patient.patient_id, checkInPaymentModal.patient.id)} • {checkInPaymentModal.patient.age_display || (checkInPaymentModal.patient.age === 0 ? '< 1 Year' : checkInPaymentModal.patient.age ? `${checkInPaymentModal.patient.age} yrs` : 'Age N/A')} • {checkInPaymentModal.patient.gender || 'Unknown'}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
                    Ready to Queue
                  </span>
                </div>

                {/* Destination Doctor & Department */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Assign Doctor
                    </label>
                    <select
                      value={checkInPaymentModal.doctor}
                      onChange={e => {
                        const d = e.target.value
                        const matched = hospitalDoctorsList.find(x => x.name === d) || availableDoctors.find(x => x.name === d)
                        setCheckInPaymentModal(prev => ({
                          ...prev,
                          doctor: d,
                          department: matched?.dept || prev.department
                        }))
                      }}
                      className="w-full text-xs font-bold px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                    >
                      <option value="Unassigned">Unassigned (Triage Pool)</option>
                      {hospitalDoctorsList.map(doc => (
                        <option key={doc.name} value={doc.name}>{doc.name} ({doc.dept})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Department
                    </label>
                    <input
                      type="text"
                      value={checkInPaymentModal.department}
                      onKeyDown={blockNumberKeyDown}
                      onChange={e => setCheckInPaymentModal(prev => ({ ...prev, department: sanitizeNameInput(e.target.value) }))}
                      className="w-full text-xs font-bold px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      placeholder="General OPD"
                    />
                  </div>
                </div>

                {/* Consultation Fee & Payment Method */}
                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-emerald-950 flex items-center gap-1.5">
                      <svg className="w-4 h-4 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      Consultation Fee Collection
                    </span>
                    <span className="text-[11px] font-bold text-emerald-700">Records to Ledger</span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Fee Amount ($)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-2 text-slate-400 font-bold text-xs">$</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.5"
                          min="0"
                          value={checkInPaymentModal.feeAmount}
                          onKeyDown={blockNonDecimalKeyDown}
                          onChange={e => setCheckInPaymentModal(prev => ({ ...prev, feeAmount: Math.max(0, parseFloat(sanitizeDecimalInput(e.target.value)) || 0) }))}
                          className="w-full text-xs font-extrabold pl-7 pr-3 py-2 rounded-xl border border-emerald-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          placeholder="5.00"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Payment Method
                      </label>
                      <select
                        value={checkInPaymentModal.paymentMethod}
                        onChange={e => setCheckInPaymentModal(prev => ({ ...prev, paymentMethod: e.target.value }))}
                        className="w-full text-xs font-bold px-3 py-2 rounded-xl border border-emerald-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                      >
                        <option value="Cash">Cash</option>
                        <option value="EVC Plus">EVC Plus (Mobile)</option>
                        <option value="Zaad">Zaad Service</option>
                        <option value="Credit Card">Credit Card</option>
                        <option value="Insurance">Insurance / Covered</option>
                        <option value="Complimentary">Complimentary / Free</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCheckInPaymentModal(prev => ({ ...prev, isOpen: false, patient: null, appointment: null }))}
                    disabled={checkInPaymentModal.isSubmitting}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 font-bold text-xs transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={checkInPaymentModal.isSubmitting}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#004D40] via-[#007A55] to-[#009688] hover:opacity-95 text-white font-extrabold text-xs shadow-md shadow-emerald-900/20 transition-all flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50"
                  >
                    {checkInPaymentModal.isSubmitting ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Checking In...</span>
                      </>
                    ) : (
                      <>
                        <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                        </svg>
                        <span>
                          {checkInPaymentModal.appointment
                            ? (Number(checkInPaymentModal.feeAmount) > 0 ? 'Collect Fee & Send to Doctor' : 'Confirm & Send to Doctor')
                            : 'Collect & Dispatch to Queue'}
                        </span>
                      </>
                    )}
                  </button>
                </div>

              </form>

            </div>
          </div>
        )}

        {/* PRESCRIPTION / MEDICATION PAYMENT COLLECTION MODAL */}
        {isMedicationPaymentModalOpen && medicationPaymentPatient && (
          <div className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-xs overflow-y-auto">
            <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto">
              {/* Executive Header */}
              <div className="bg-gradient-to-r from-[#0a192f] via-[#0f2d59] to-[#047857] text-white px-6 py-4 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-emerald-200">
                    <Pill className="w-3.5 h-3.5" />
                    <span>Reception Prescription Billing &amp; Clearance</span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-black mt-0.5">
                    {medicationPaymentPatient.patient_name}
                  </h3>
                  <p className="text-xs text-sky-100/90 font-medium mt-0.5">
                    Patient ID: <span className="font-mono">{medicationPaymentPatient.patient_id}</span> • Prescribed by {medicationPaymentPatient.doctor_name || 'Attending Doctor'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMedicationPaymentModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto">
                {/* Itemized Prescribed Medications Table (Admin-Locked Prices) */}
                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[11px] font-extrabold text-slate-600 uppercase">
                    <span>Prescribed Medicines ({medicationPricingRows.length})</span>
                    <span className="text-emerald-700">Admin-Locked Pharmacy Prices</span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {medicationPricingRows.map((row) => {
                      const lineTotal = Math.max(0, (Number(row.quantity) || 1) * (Number(row.unitPrice) || 0) - (Number(row.discount) || 0))
                      return (
                        <div key={row.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <div className="font-extrabold text-slate-900 truncate">{row.name}</div>
                            <div className="text-[11px] text-slate-500">
                              Qty: <strong className="font-mono text-slate-700">{row.quantity}</strong> × <strong className="font-mono text-slate-700">${Number(row.unitPrice || 0).toFixed(2)}</strong>
                              {row.notes ? ` • ${row.notes}` : ''}
                            </div>
                          </div>
                          <div className="font-mono font-black text-slate-900 shrink-0 text-sm">
                            ${lineTotal.toFixed(2)}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  <div className="px-4 py-3 bg-emerald-50/70 border-t border-emerald-200 flex items-center justify-between">
                    <span className="text-xs font-black uppercase text-emerald-900">Total Amount Due</span>
                    <span className="text-xl font-black font-mono text-emerald-800">${Number(medicationFee || 0).toFixed(2)}</span>
                  </div>
                </div>

                {/* Payment Method Selector */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-extrabold text-slate-700 uppercase text-[10.5px] mb-1.5">
                      Payment Method *
                    </label>
                    <select
                      value={medicationPaymentMethod}
                      onChange={(e) => setMedicationPaymentMethod(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                    >
                      <option value="Cash">Cash</option>
                      <option value="EVC Plus">EVC Plus</option>
                      <option value="Zaad">Zaad</option>
                      <option value="Sahal">Sahal</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Credit Card">Credit Card</option>
                      <option value="Insurance">Insurance</option>
                    </select>
                  </div>
                  <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 flex items-center text-[11px] text-sky-900 font-semibold leading-relaxed">
                    Once approved, Pharmacy immediately switches this patient from Pending Payment to Ready to Dispense.
                  </div>
                </div>

                {/* Modal Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => handleReferExternalRxFromReception(medicationPaymentPatient)}
                    disabled={saving}
                    className="px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    title="If medicine is not available in Hospital Pharmacy, waive hospital charge and print Doctor's Prescription paper for external purchase"
                  >
                    <Printer className="w-3.5 h-3.5 text-amber-700" />
                    <span>Not in Stock? Buy Outside &amp; Print Doctor&apos;s Rx</span>
                  </button>
                  <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsMedicationPaymentModalOpen(false)}
                    disabled={saving}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleApproveMedicationPayment}
                    disabled={saving}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md active:scale-95 disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{saving ? 'Processing Payment...' : `Approve & Collect ($${Number(medicationFee || 0).toFixed(2)})`}</span>
                  </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </PortalPrivacyGuard>
  )
}

