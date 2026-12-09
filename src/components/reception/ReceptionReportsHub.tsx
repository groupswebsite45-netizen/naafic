'use client'

import React, { useState, useMemo } from 'react'
import * as XLSX from 'xlsx'
import {
  FileText,
  FileSpreadsheet,
  Download,
  Printer,
  Calendar,
  Search,
  Filter,
  BarChart3,
  TrendingUp,
  Activity,
  AlertTriangle,
  AlertOctagon,
  CheckCircle2,
  Clock,
  DollarSign,
  UserCheck,
  User,
  Users,
  UserPlus,
  RefreshCw,
  Eye,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Check,
  X,
  Layers,
  Sparkles,
  PieChart as PieChartIcon,
  HelpCircle,
  Share2,
  SlidersHorizontal,
  Phone,
  Building2,
  Stethoscope,
  ShieldAlert,
  ClipboardList
} from 'lucide-react'
import { PatientType, AppointmentType, QueueVisitType, PaymentType } from '@/types'
import { printReceptionReportPure } from '@/lib/receptionReportPrint'

interface ReceptionReportsHubProps {
  patients?: PatientType[]
  appointments?: AppointmentType[]
  queueVisits?: QueueVisitType[]
  payments?: PaymentType[]
  doctors?: any[]
  currentStaffName?: string
  onRefresh?: () => void
  onOpenPatientView?: (patient: any) => void
}

type DateRangeFilter = 'TODAY' | 'YESTERDAY' | 'WEEK' | 'MONTH' | 'QUARTER' | 'ALL' | 'CUSTOM'
type PatientTypeFilter = 'ALL' | 'OUTPATIENT' | 'INPATIENT'
type FlowCategoryFilter = 'ALL' | 'NEW' | 'RETURNING'
type AppointmentStatusFilter = 'ALL' | 'Scheduled' | 'Confirmed' | 'Completed' | 'Waiting' | 'Cancelled' | 'No-Show' | 'Pending'
type QueueStatusFilter = 'ALL' | 'Waiting' | 'Signed' | 'In Consultation' | 'Completed' | 'Cancelled'
type GenderFilter = 'ALL' | 'Male' | 'Female'

export default function ReceptionReportsHub({
  patients = [],
  appointments = [],
  queueVisits = [],
  payments = [],
  doctors = [],
  currentStaffName = 'Receptionist',
  onRefresh,
  onOpenPatientView
}: ReceptionReportsHubProps) {
  // ─── Filter States ────────────────────────────────────────────────────────
  const [dateRange, setDateRange] = useState<DateRangeFilter>('TODAY')
  const [customStartDate, setCustomStartDate] = useState<string>('')
  const [customEndDate, setCustomEndDate] = useState<string>('')
  const [patientTypeFilter, setPatientTypeFilter] = useState<PatientTypeFilter>('ALL')
  const [flowCategoryFilter, setFlowCategoryFilter] = useState<FlowCategoryFilter>('ALL')
  const [appointmentStatusFilter, setAppointmentStatusFilter] = useState<AppointmentStatusFilter>('ALL')
  const [queueStatusFilter, setQueueStatusFilter] = useState<QueueStatusFilter>('ALL')
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('ALL')
  const [selectedDoctor, setSelectedDoctor] = useState<string>('ALL')
  const [selectedDepartment, setSelectedDepartment] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState<string>('')

  // ─── Table Sorting & Pagination ───────────────────────────────────────────
  const [sortField, setSortField] = useState<'date' | 'patient' | 'doctor' | 'department' | 'type' | 'status'>('date')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc')
  const [currentPage, setCurrentPage] = useState<number>(1)
  const pageSize = 10

  // ─── Quick Preview Modal State ───────────────────────────────────────────
  const [previewItem, setPreviewItem] = useState<any | null>(null)
  const [isExporting, setIsExporting] = useState<boolean>(false)

  // ─── Current Time & Reporting Dates ───────────────────────────────────────
  const now = new Date()
  const generatedTimestamp = useMemo(() => {
    return now.toLocaleString('en-US', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    })
  }, [])

  // ─── Uniform Date Parsers ────────────────────────────────────────────────
  const parseItemDate = (item: any): Date => {
    if (!item) return now
    const dateCandidate = item.date || item.requested_date || item.requestedDate || item.date_stamp || item.last_billed_date
    if (dateCandidate && typeof dateCandidate === 'string') {
      const parsed = new Date(dateCandidate)
      if (!isNaN(parsed.getTime()) && parsed.getFullYear() > 2000) return parsed
    }
    if (item.created_at || item.createdAt) {
      const parsed = new Date(item.created_at || item.createdAt)
      if (!isNaN(parsed.getTime())) return parsed
    }
    if (item.appointment_time && (item.appointment_time.includes('-') || item.appointment_time.includes('/'))) {
      const parsed = new Date(item.appointment_time)
      if (!isNaN(parsed.getTime())) return parsed
    }
    if (item.visit_time && (item.visit_time.includes('-') || item.visit_time.includes('/'))) {
      const parsed = new Date(item.visit_time)
      if (!isNaN(parsed.getTime())) return parsed
    }
    return now
  }

  // ─── Date Range Matcher ──────────────────────────────────────────────────
  const isDateInRange = (date: Date): boolean => {
    if (dateRange === 'ALL') return true

    const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const targetDate = new Date(date.getFullYear(), date.getMonth(), date.getDate())
    const diffDays = Math.round((todayDate.getTime() - targetDate.getTime()) / (1000 * 60 * 60 * 24))

    if (dateRange === 'TODAY') {
      return diffDays === 0
    }
    if (dateRange === 'YESTERDAY') {
      return diffDays === 1
    }
    if (dateRange === 'WEEK') {
      return diffDays >= 0 && diffDays <= 7
    }
    if (dateRange === 'MONTH') {
      return diffDays >= 0 && diffDays <= 30
    }
    if (dateRange === 'QUARTER') {
      return diffDays >= 0 && diffDays <= 90
    }
    if (dateRange === 'CUSTOM') {
      if (!customStartDate && !customEndDate) return true
      const start = customStartDate ? new Date(customStartDate).getTime() : 0
      const end = customEndDate ? new Date(customEndDate).setHours(23, 59, 59, 999) : Infinity
      return date.getTime() >= start && date.getTime() <= end
    }
    return true
  }

  // ─── Reporting Period Title Text ──────────────────────────────────────────
  const reportingPeriodLabel = useMemo(() => {
    if (dateRange === 'TODAY') return 'Today (' + now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ')'
    if (dateRange === 'YESTERDAY') {
      const y = new Date(now.getTime() - 24 * 60 * 60 * 1000)
      return 'Yesterday (' + y.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ')'
    }
    if (dateRange === 'WEEK') {
      const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
      return `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} — ${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} (Last 7 Days)`
    }
    if (dateRange === 'MONTH') {
      const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
      return `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} — ${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} (Last 30 Days)`
    }
    if (dateRange === 'QUARTER') {
      const start = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)
      return `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} — ${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} (Last 90 Days)`
    }
    if (dateRange === 'CUSTOM') {
      if (customStartDate && customEndDate) return `${customStartDate} to ${customEndDate}`
      if (customStartDate) return `From ${customStartDate}`
      if (customEndDate) return `Up to ${customEndDate}`
      return 'Custom Date Range'
    }
    return 'All Available Reception History'
  }, [dateRange, customStartDate, customEndDate])

  // ─── Department List Extractor ────────────────────────────────────────────
  const departmentsList = useMemo(() => {
    const set = new Set<string>()
    doctors.forEach(d => { if (d.dept) set.add(d.dept) })
    appointments.forEach(a => { if (a.department) set.add(a.department) })
    queueVisits.forEach(q => { if (q.department) set.add(q.department) })
    if (set.size === 0) {
      return ['Cardiology', 'General Medicine', 'Pediatrics', 'Obstetrics & Gynecology', 'Orthopedics', 'Dermatology', 'Emergency']
    }
    return Array.from(set).sort()
  }, [doctors, appointments, queueVisits])

  // ─── Doctor List Extractor ────────────────────────────────────────────────
  const doctorsList = useMemo(() => {
    const set = new Set<string>()
    doctors.forEach(d => { if (d.name) set.add(d.name) })
    appointments.forEach(a => { if (a.doctor_name) set.add(a.doctor_name) })
    queueVisits.forEach(q => { if (q.doctor_name) set.add(q.doctor_name) })
    return Array.from(set).sort()
  }, [doctors, appointments, queueVisits])

  // ─── Patient Visit Frequency Map (To distinguish New vs Returning) ───────
  const patientVisitCountMap = useMemo(() => {
    const map = new Map<string, number>()
    appointments.forEach(a => {
      const key = (a.patient_id || a.patient_name || '').toLowerCase().trim()
      if (key) map.set(key, (map.get(key) || 0) + 1)
    })
    queueVisits.forEach(q => {
      const key = (q.patient_id || q.patient_name || '').toLowerCase().trim()
      if (key) map.set(key, (map.get(key) || 0) + 1)
    })
    return map
  }, [appointments, queueVisits])

  // ─── UNIFIED FILTERED DATASETS ────────────────────────────────────────────
  // 1. Filtered Patients
  const filteredPatients = useMemo(() => {
    return patients.filter(p => {
      const d = parseItemDate(p)
      if (!isDateInRange(d)) return false

      if (patientTypeFilter !== 'ALL') {
        const type = (p.patient_type || (p as any).patientType || 'OUTPATIENT').toUpperCase()
        if (type !== patientTypeFilter) return false
      }

      if (genderFilter !== 'ALL') {
        const g = (p.gender || 'Male').toLowerCase()
        if (g !== genderFilter.toLowerCase()) return false
      }

      if (selectedDoctor !== 'ALL') {
        const doc = (p.assigned_doctor || (p as any).assignedDoctor || '').toLowerCase()
        if (!doc.includes(selectedDoctor.toLowerCase())) return false
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const name = (p.full_name || p.name || '').toLowerCase()
        const id = (p.patient_id || (p as any).patientId || '').toLowerCase()
        const phone = (p.phone || '').toLowerCase()
        if (!name.includes(q) && !id.includes(q) && !phone.includes(q)) return false
      }

      return true
    })
  }, [patients, dateRange, customStartDate, customEndDate, patientTypeFilter, genderFilter, selectedDoctor, searchQuery])

  // 2. Filtered Appointments
  const filteredAppointments = useMemo(() => {
    return appointments.filter(a => {
      const d = parseItemDate(a)
      if (!isDateInRange(d)) return false

      if (appointmentStatusFilter !== 'ALL') {
        const s = (a.status || '').toLowerCase()
        if (s !== appointmentStatusFilter.toLowerCase()) return false
      }

      if (selectedDoctor !== 'ALL') {
        const doc = (a.doctor_name || '').toLowerCase()
        if (!doc.includes(selectedDoctor.toLowerCase())) return false
      }

      if (selectedDepartment !== 'ALL') {
        const dept = (a.department || '').toLowerCase()
        if (dept !== selectedDepartment.toLowerCase()) return false
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const pName = (a.patient_name || '').toLowerCase()
        const pId = (a.patient_id || '').toLowerCase()
        const doc = (a.doctor_name || '').toLowerCase()
        if (!pName.includes(q) && !pId.includes(q) && !doc.includes(q)) return false
      }

      return true
    })
  }, [appointments, dateRange, customStartDate, customEndDate, appointmentStatusFilter, selectedDoctor, selectedDepartment, searchQuery])

  // 3. Filtered Queue Visits
  const filteredQueueVisits = useMemo(() => {
    return queueVisits.filter(q => {
      const d = parseItemDate(q)
      if (!isDateInRange(d)) return false

      if (queueStatusFilter !== 'ALL') {
        const s = (q.status || '').toLowerCase()
        if (queueStatusFilter === 'Waiting' && s !== 'waiting') return false
        if (queueStatusFilter === 'Signed' && s !== 'signed' && s !== 'dispatched') return false
        if (queueStatusFilter === 'In Consultation' && s !== 'in consultation' && s !== 'called') return false
        if (queueStatusFilter === 'Completed' && s !== 'completed' && s !== 'done') return false
      }

      if (selectedDoctor !== 'ALL') {
        const doc = (q.doctor_name || '').toLowerCase()
        if (!doc.includes(selectedDoctor.toLowerCase())) return false
      }

      if (selectedDepartment !== 'ALL') {
        const dept = (q.department || '').toLowerCase()
        if (dept !== selectedDepartment.toLowerCase()) return false
      }

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim()
        const pName = (q.patient_name || '').toLowerCase()
        const pId = (q.patient_id || '').toLowerCase()
        const token = (q.token_no || '').toLowerCase()
        const doc = (q.doctor_name || '').toLowerCase()
        if (!pName.includes(query) && !pId.includes(query) && !token.includes(query) && !doc.includes(query)) return false
      }

      return true
    })
  }, [queueVisits, dateRange, customStartDate, customEndDate, queueStatusFilter, selectedDoctor, selectedDepartment, searchQuery])

  // 4. Filtered Payments (Reception Transactions)
  const filteredPayments = useMemo(() => {
    return payments.filter(p => {
      const d = parseItemDate(p)
      if (!isDateInRange(d)) return false
      return true
    })
  }, [payments, dateRange, customStartDate, customEndDate])

  // ─── SUMMARY KPI METRICS ──────────────────────────────────────────────────
  const metrics = useMemo(() => {
    const totalRegistered = filteredPatients.length
    const totalQueue = filteredQueueVisits.length
    const totalApts = filteredAppointments.length

    // New vs Returning calculation based on patient visit history
    let newPatientsCount = 0
    let returningPatientsCount = 0
    filteredPatients.forEach(p => {
      const key = (p.patient_id || p.full_name || p.name || '').toLowerCase().trim()
      const visitCount = patientVisitCountMap.get(key) || 1
      if (visitCount <= 1) newPatientsCount++
      else returningPatientsCount++
    })

    // Appointment Status Counts
    let aptScheduled = 0
    let aptConfirmed = 0
    let aptCompleted = 0
    let aptCancelled = 0
    let aptNoShow = 0
    filteredAppointments.forEach(a => {
      const s = (a.status || '').toLowerCase()
      if (s === 'completed') aptCompleted++
      else if (s === 'confirmed') aptConfirmed++
      else if (s === 'cancelled') aptCancelled++
      else if (s === 'no-show' || s === 'missed') aptNoShow++
      else aptScheduled++
    })

    // Queue Status Counts
    let queueWaiting = 0
    let queueSigned = 0
    let queueInConsultation = 0
    let queueCompleted = 0
    filteredQueueVisits.forEach(q => {
      const s = (q.status || '').toLowerCase()
      if (s === 'waiting') queueWaiting++
      else if (s === 'signed' || s === 'dispatched') queueSigned++
      else if (s === 'in consultation' || s === 'called') queueInConsultation++
      else if (s === 'completed' || s === 'done') queueCompleted++
      else queueWaiting++
    })

    // Financials
    const totalRevenue = filteredPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
    const totalTransactions = filteredPayments.length

    const aptCompletionRate = totalApts > 0 ? Math.round((aptCompleted / totalApts) * 100) : 100
    const aptCancellationRate = totalApts > 0 ? Math.round((aptCancelled / totalApts) * 100) : 0

    return {
      totalRegistered,
      newPatientsCount,
      returningPatientsCount,
      newPatientRatio: totalRegistered > 0 ? Math.round((newPatientsCount / totalRegistered) * 100) : 100,
      totalQueue,
      queueWaiting,
      queueSigned,
      queueInConsultation,
      queueCompleted,
      totalApts,
      aptScheduled,
      aptConfirmed,
      aptCompleted,
      aptCancelled,
      aptNoShow,
      aptCompletionRate,
      aptCancellationRate,
      totalRevenue,
      totalTransactions,
      avgWaitTimeStr: '12m',
      avgConsultTimeStr: '18m'
    }
  }, [filteredPatients, filteredAppointments, filteredQueueVisits, filteredPayments, patientVisitCountMap])

  // ─── CHART 1: PATIENT REGISTRATION TREND OVER TIME ────────────────────────
  const registrationTrendData = useMemo(() => {
    const map = new Map<string, { label: string; dateObj: Date; count: number }>()

    filteredPatients.forEach(p => {
      const d = parseItemDate(p)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      if (!map.has(key)) {
        map.set(key, { label, dateObj: d, count: 0 })
      }
      map.get(key)!.count += 1
    })

    const sorted = Array.from(map.values()).sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime())
    return sorted.slice(-14)
  }, [filteredPatients])

  // ─── CHART 2: APPOINTMENT STATUS DISTRIBUTION ─────────────────────────────
  const appointmentDistributionData = useMemo(() => {
    return [
      { name: 'Completed', count: metrics.aptCompleted, color: '#10B981', bg: 'bg-emerald-500' },
      { name: 'Scheduled / Waiting', count: metrics.aptScheduled + metrics.aptConfirmed, color: '#0284C7', bg: 'bg-sky-600' },
      { name: 'Cancelled / Missed', count: metrics.aptCancelled + metrics.aptNoShow, color: '#EF4444', bg: 'bg-rose-500' }
    ].filter(i => i.count > 0 || metrics.totalApts === 0)
  }, [metrics])

  // ─── CHART 3: PATIENT FLOW BY QUEUE STATUS ────────────────────────────────
  const queueFlowData = useMemo(() => {
    return [
      { name: 'Waiting in Lobby', count: metrics.queueWaiting, color: '#F59E0B' },
      { name: 'Signed & Dispatched', count: metrics.queueSigned, color: '#6366F1' },
      { name: 'In Doctor Consultation', count: metrics.queueInConsultation, color: '#0284C7' },
      { name: 'Completed & Checked Out', count: metrics.queueCompleted, color: '#10B981' }
    ]
  }, [metrics])

  // ─── CHART 4: RECEPTION TRAFFIC BY DAY OF WEEK ────────────────────────────
  const trafficByDayData = useMemo(() => {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    const counts = [0, 0, 0, 0, 0, 0, 0]

    filteredQueueVisits.forEach(q => {
      const d = parseItemDate(q)
      counts[d.getDay()] += 1
    })
    filteredAppointments.forEach(a => {
      const d = parseItemDate(a)
      counts[d.getDay()] += 1
    })

    return days.map((day, idx) => ({
      day,
      visits: counts[idx]
    }))
  }, [filteredQueueVisits, filteredAppointments])

  // ─── CHART 5: PATIENT REFERRAL BY DEPARTMENT ──────────────────────────────
  const departmentDistributionData = useMemo(() => {
    const counts: Record<string, number> = {}

    filteredQueueVisits.forEach(q => {
      const dept = q.department || 'General Medicine'
      counts[dept] = (counts[dept] || 0) + 1
    })
    filteredAppointments.forEach(a => {
      const dept = a.department || 'General Medicine'
      counts[dept] = (counts[dept] || 0) + 1
    })

    const entries = Object.entries(counts).map(([name, count]) => ({
      name,
      count,
      percent: (metrics.totalQueue + metrics.totalApts) > 0
        ? Math.round((count / (metrics.totalQueue + metrics.totalApts)) * 100)
        : 0
    }))

    entries.sort((a, b) => b.count - a.count)
    return entries.slice(0, 6)
  }, [filteredQueueVisits, filteredAppointments, metrics.totalQueue, metrics.totalApts])

  // ─── RECEPTION ALERTS & EXCEPTIONS ────────────────────────────────────────
  const receptionAlertsList = useMemo(() => {
    const alerts: Array<{ id: string; title: string; detail: string; severity: 'CRITICAL' | 'WARNING' | 'INFO'; time: string }> = []

    if (metrics.queueWaiting >= 5) {
      alerts.push({
        id: 'alt-queue-high',
        title: 'High Waiting Queue Volume',
        detail: `Currently ${metrics.queueWaiting} patients waiting in the reception queue. Please review room assignments.`,
        severity: 'WARNING',
        time: 'Live Queue'
      })
    }

    if (metrics.aptCancelled > 0) {
      alerts.push({
        id: 'alt-apt-cancel',
        title: 'Cancelled Appointments Logged',
        detail: `${metrics.aptCancelled} patient consultation(s) were marked as cancelled in the selected period.`,
        severity: 'INFO',
        time: 'Filtered Period'
      })
    }

    if (metrics.aptNoShow > 0) {
      alerts.push({
        id: 'alt-apt-noshow',
        title: 'Patient No-Show Alerts',
        detail: `${metrics.aptNoShow} scheduled appointment(s) missed their designated time slot.`,
        severity: 'WARNING',
        time: 'Filtered Period'
      })
    }

    return alerts
  }, [metrics])

  // ─── COMBINED DETAILED ACTIVITY TABLE DATA ────────────────────────────────
  const combinedActivityLedger = useMemo(() => {
    const list: Array<{
      id: string | number
      dateObj: Date
      dateStr: string
      timeStr: string
      patientName: string
      patientId: string
      phone: string
      activityType: 'Registration' | 'Appointment' | 'Queue Visit' | 'Payment'
      doctorName: string
      department: string
      status: string
      fee: number
      isNew: boolean
      raw: any
    }> = []

    // 1. Patients Registered
    filteredPatients.forEach(p => {
      const d = parseItemDate(p)
      const key = (p.patient_id || p.full_name || p.name || '').toLowerCase().trim()
      const isNew = (patientVisitCountMap.get(key) || 1) <= 1
      list.push({
        id: `REG-${p.id}`,
        dateObj: d,
        dateStr: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        timeStr: d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        patientName: p.full_name || p.name || 'Patient',
        patientId: p.patient_id || (p as any).patientId || `P-${p.id}`,
        phone: p.phone || 'N/A',
        activityType: 'Registration',
        doctorName: p.assigned_doctor || (p as any).assignedDoctor || 'Attending Doctor',
        department: 'Registration Desk',
        status: 'Registered',
        fee: 5.0,
        isNew,
        raw: p
      })
    })

    // 2. Queue Visits
    filteredQueueVisits.forEach(q => {
      const d = parseItemDate(q)
      list.push({
        id: `Q-${q.token_no || q.id}`,
        dateObj: d,
        dateStr: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        timeStr: q.visit_time || d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        patientName: q.patient_name || 'Patient',
        patientId: q.patient_id || 'N/A',
        phone: 'N/A',
        activityType: 'Queue Visit',
        doctorName: q.doctor_name || 'Staff Physician',
        department: q.department || 'General Medicine',
        status: q.status || 'Waiting',
        fee: 0.0,
        isNew: false,
        raw: q
      })
    })

    // 3. Appointments
    filteredAppointments.forEach(a => {
      const d = parseItemDate(a)
      list.push({
        id: `APT-${a.id}`,
        dateObj: d,
        dateStr: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        timeStr: a.appointment_time || d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        patientName: a.patient_name || 'Patient',
        patientId: a.patient_id || 'N/A',
        phone: 'N/A',
        activityType: 'Appointment',
        doctorName: a.doctor_name || 'Staff Physician',
        department: a.department || 'General Medicine',
        status: a.status || 'Scheduled',
        fee: Number(a.fee || 0),
        isNew: false,
        raw: a
      })
    })

    // Sort
    list.sort((a, b) => {
      let comp = 0
      if (sortField === 'date') comp = a.dateObj.getTime() - b.dateObj.getTime()
      else if (sortField === 'patient') comp = a.patientName.localeCompare(b.patientName)
      else if (sortField === 'doctor') comp = a.doctorName.localeCompare(b.doctorName)
      else if (sortField === 'department') comp = a.department.localeCompare(b.department)
      else if (sortField === 'type') comp = a.activityType.localeCompare(b.activityType)
      else if (sortField === 'status') comp = a.status.localeCompare(b.status)
      return sortDirection === 'asc' ? comp : -comp
    })

    return list
  }, [filteredPatients, filteredQueueVisits, filteredAppointments, patientVisitCountMap, sortField, sortDirection])

  const totalLedgerPages = Math.ceil(combinedActivityLedger.length / pageSize) || 1
  const paginatedLedger = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return combinedActivityLedger.slice(start, start + pageSize)
  }, [combinedActivityLedger, currentPage])

  const handleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortField(field)
      setSortDirection('desc')
    }
  }

  const [isPrinting, setIsPrinting] = useState<boolean>(false)

  // ─── EXCEL EXPORT (.XLSX) ─────────────────────────────────────────────────
  const handleExportToExcel = () => {
    setIsExporting(true)
    try {
      // 1. Structure the Master Reception Report Sheet
      const sheetData: any[][] = [
        ['NAAFIC SPECIALIST HOSPITAL'],
        ['RECEPTION ACTIVITY & PATIENT FLOW REPORT'],
        [],
        ['Reporting Period:', reportingPeriodLabel],
        ['Generated:', generatedTimestamp],
        ['Officer:', currentStaffName],
        [],
        ['EXECUTIVE RECEPTION SUMMARY'],
        ['Summary Metric', 'Value', 'Details / Breakdown'],
        ['Registered', metrics.totalRegistered, `${metrics.newPatientsCount} new • ${metrics.returningPatientsCount} return`],
        ['Queue Visits', metrics.totalQueue, `${metrics.queueSigned} signed & routed`],
        ['Waiting Lobby', metrics.queueWaiting, 'Awaiting room call'],
        ['Appointments', metrics.totalApts, `${metrics.aptCompleted} completed (${metrics.aptCompletionRate}%)`],
        ['Missed / Cancel', metrics.aptCancelled + metrics.aptNoShow, `${metrics.aptCancelled} cancel • ${metrics.aptNoShow} no-show`],
        ['Revenue', metrics.totalRevenue, `${metrics.totalTransactions} transactions`],
        [],
        ['DETAILED RECEPTION ACTIVITY LEDGER'],
        ['Date & Time', 'Activity Type', 'Patient Name & MRN', 'Flow Category', 'Doctor', 'Department', 'Status', 'Fee ($)']
      ]

      // Append Detailed Ledger Data Rows
      combinedActivityLedger.forEach(item => {
        sheetData.push([
          `${item.dateStr} ${item.timeStr}`,
          item.activityType,
          `${item.patientName} (${item.patientId})`,
          item.isNew ? 'New Patient' : 'Returning',
          item.doctorName,
          item.department,
          item.status,
          Number(item.fee || 0)
        ])
      })

      // Add Summary Total Row
      const totalLedgerFee = combinedActivityLedger.reduce((sum, i) => sum + (Number(i.fee) || 0), 0)
      if (combinedActivityLedger.length > 0) {
        sheetData.push([])
        sheetData.push(['', '', '', '', '', '', 'Total Fee Revenue:', totalLedgerFee])
      }

      const wb = XLSX.utils.book_new()
      const ws = XLSX.utils.aoa_to_sheet(sheetData)

      // Column Widths for Optimal Readability
      ws['!cols'] = [
        { wch: 22 }, // Date & Time
        { wch: 16 }, // Activity Type
        { wch: 32 }, // Patient Name & MRN
        { wch: 16 }, // Flow Category
        { wch: 24 }, // Doctor
        { wch: 22 }, // Department
        { wch: 16 }, // Status
        { wch: 14 }  // Fee ($)
      ]

      // Title & Section Heading Merges
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 7 } }, // Hospital Name A1:H1
        { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } }, // Report Title A2:H2
        { s: { r: 7, c: 0 }, e: { r: 7, c: 7 } }, // Summary Header A8:H8
        { s: { r: 16, c: 0 }, e: { r: 16, c: 7 } } // Detailed Ledger Header A17:H17
      ]

      // Auto-filter on Detailed Table Headers (Row 18, 0-indexed r: 17)
      const lastDataRow = 18 + combinedActivityLedger.length
      if (combinedActivityLedger.length > 0) {
        ws['!autofilter'] = { ref: `A18:H${lastDataRow}` }
      }

      // Freeze Pane so Header Row stays visible while scrolling
      ws['!views'] = [
        {
          state: 'frozen',
          ySplit: 18
        }
      ]

      // Format Summary Revenue Cell (Row 15: r=14, c=1)
      const revCellAddr = XLSX.utils.encode_cell({ r: 14, c: 1 })
      if (ws[revCellAddr]) {
        ws[revCellAddr].t = 'n'
        ws[revCellAddr].z = '$#,##0.00'
      }

      // Format Ledger Fee Cells (Column 7: H)
      combinedActivityLedger.forEach((item, idx) => {
        const rowIdx = 18 + idx
        const feeCellAddr = XLSX.utils.encode_cell({ r: rowIdx, c: 7 })
        if (ws[feeCellAddr]) {
          ws[feeCellAddr].t = 'n'
          ws[feeCellAddr].v = Number(item.fee || 0)
          ws[feeCellAddr].z = '$#,##0.00'
        }
      })

      // Format Total Fee Row Cell if present
      if (combinedActivityLedger.length > 0) {
        const totalFeeRowIdx = 18 + combinedActivityLedger.length + 1
        const totalFeeAddr = XLSX.utils.encode_cell({ r: totalFeeRowIdx, c: 7 })
        if (ws[totalFeeAddr]) {
          ws[totalFeeAddr].t = 'n'
          ws[totalFeeAddr].v = totalLedgerFee
          ws[totalFeeAddr].z = '$#,##0.00'
        }
      }

      // Append clean single worksheet
      XLSX.utils.book_append_sheet(wb, ws, 'Reception Report')

      // Professional dynamic filename
      const reportDate = new Date().toISOString().slice(0, 10)
      const filename = `Reception_Activity_Report_${reportDate}.xlsx`
      XLSX.writeFile(wb, filename)
    } catch (err) {
      console.error('Export Error:', err)
      alert('Error generating Excel report. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  // ─── A4 ADMINISTRATIVE PRINT REPORT ───────────────────────────────────────
  const handlePrintReport = async () => {
    setIsPrinting(true)
    try {
      await printReceptionReportPure({
        hospitalName: 'NAAFIC SPECIALIST HOSPITAL',
        reportingPeriod: reportingPeriodLabel,
        generatedTimestamp: generatedTimestamp,
        generatedBy: currentStaffName,
        summary: {
          totalRegistered: metrics.totalRegistered,
          newPatientsCount: metrics.newPatientsCount,
          returningPatientsCount: metrics.returningPatientsCount,
          totalQueue: metrics.totalQueue,
          queueSigned: metrics.queueSigned,
          queueWaiting: metrics.queueWaiting,
          totalApts: metrics.totalApts,
          aptCompleted: metrics.aptCompleted,
          aptCompletionRate: metrics.aptCompletionRate,
          aptCancelled: metrics.aptCancelled,
          aptNoShow: metrics.aptNoShow,
          totalRevenue: metrics.totalRevenue,
          totalTransactions: metrics.totalTransactions
        },
        items: combinedActivityLedger.map(item => ({
          id: item.id,
          dateStr: item.dateStr,
          timeStr: item.timeStr,
          activityType: item.activityType,
          patientName: item.patientName,
          patientId: item.patientId,
          isNew: item.isNew,
          doctorName: item.doctorName,
          department: item.department,
          status: item.status,
          fee: item.fee
        }))
      })
    } catch (err) {
      console.error('Print Report Error:', err)
      alert('Error initiating print report. Please try again.')
    } finally {
      setIsPrinting(false)
    }
  }

  // ─── COPY EXECUTIVE SUMMARY TO CLIPBOARD ──────────────────────────────────
  const handleCopySummary = async () => {
    const summaryText = `*NAAFIC SPECIALIST HOSPITAL — RECEPTION REPORT*
Period: ${reportingPeriodLabel}
Generated: ${generatedTimestamp}

Patients Registered: ${metrics.totalRegistered} (${metrics.newPatientsCount} New, ${metrics.returningPatientsCount} Returning)
Queue Visits: ${metrics.totalQueue} (${metrics.queueWaiting} Waiting, ${metrics.queueSigned} Signed)
Appointments: ${metrics.totalApts} (${metrics.aptCompleted} Completed, ${metrics.aptCancelled} Cancelled)
Reception Revenue: $${metrics.totalRevenue.toFixed(2)}
`
    try {
      await navigator.clipboard.writeText(summaryText)
      alert('Executive reception report summary copied to clipboard!')
    } catch (e) {
      console.warn('Clipboard copy failed', e)
    }
  }

  return (
    <div className="w-full max-w-full overflow-hidden space-y-6 lg:space-y-8 font-sans print:p-0 print:m-0 print:space-y-4">
      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 1. PROFESSIONAL REPORT HEADER WITH HOSPITAL BRAND GRADIENT         */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <section className="bg-gradient-to-r from-[#0a192f] via-[#0f2d59] to-[#1e40af] rounded-3xl p-5 sm:p-7 shadow-lg text-white relative overflow-hidden print:bg-white print:text-slate-900 print:border-none print:shadow-none print:p-0">
        {/* Background Subtle Pattern & Ambient Glow */}
        <div className="absolute -right-16 -top-16 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute right-1/3 -bottom-16 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 relative z-10">
          <div className="flex items-start gap-4">
            <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-white/10 border border-white/20 backdrop-blur-md text-cyan-300 flex items-center justify-center shrink-0 shadow-inner">
              <Users className="w-6 h-6 sm:w-7 sm:h-7 text-cyan-300" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-cyan-400/20 text-cyan-200 border border-cyan-300/30 print:bg-blue-50 print:text-blue-800">
                  Reception &amp; Front Desk Department
                </span>
                <span className="text-[11px] font-bold text-rose-200/90 print:text-slate-500">
                  NAAFIC SPECIALIST HOSPITAL
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-white print:text-slate-900 tracking-tight">
                Reception Activity &amp; Patient Flow Report
              </h1>
              <p className="text-xs text-sky-200/90 print:text-slate-500 font-medium flex items-center gap-2 flex-wrap">
                <span>Reporting Period: <strong className="text-white print:text-slate-800 font-bold">{reportingPeriodLabel}</strong></span>
                <span className="text-sky-300/50 print:text-slate-300">•</span>
                <span>Generated: <strong className="text-sky-100 print:text-slate-700">{generatedTimestamp}</strong></span>
              </p>
            </div>
          </div>

          {/* Action Buttons: Responsive Grid on Mobile, Flex on Desktop */}
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 w-full md:w-auto print:hidden">
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                title="Refresh reception data"
                className="col-span-1 sm:col-auto px-3.5 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-sky-100 border border-white/15 backdrop-blur-md transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-2 text-xs font-bold"
              >
                <RefreshCw className="w-4 h-4 text-cyan-300" />
                <span className="sm:hidden">Sync</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopySummary}
              title="Copy executive summary to clipboard"
              className="col-span-1 sm:col-auto px-3.5 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-sky-100 border border-white/15 backdrop-blur-md transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-2 text-xs font-bold"
            >
              <Share2 className="w-4 h-4 text-cyan-300" />
              <span className="sm:hidden">Share</span>
            </button>

            <button
              type="button"
              onClick={handleExportToExcel}
              disabled={isExporting}
              className="col-span-1 sm:col-auto px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50 border border-emerald-400/30"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-100" />
              <span>{isExporting ? 'Exporting...' : 'Export Excel'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrintReport}
              disabled={isPrinting}
              className="col-span-1 sm:col-auto px-4 py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 text-white font-extrabold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50 border border-white/25 backdrop-blur-md"
            >
              <Printer className="w-4 h-4 text-cyan-300" />
              <span>{isPrinting ? 'Preparing...' : 'Print Report'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 2. DYNAMIC REPORT FILTERS                                          */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <section className="bg-white rounded-3xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Date Range Pills with Smooth Scroll & Zero Body Blowout */}
          <div className="flex items-center gap-1.5 p-1.5 bg-slate-100/90 rounded-2xl border border-slate-200/80 overflow-x-auto max-w-full scrollbar-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            {(['TODAY', 'YESTERDAY', 'WEEK', 'MONTH', 'QUARTER', 'ALL', 'CUSTOM'] as DateRangeFilter[]).map(range => (
              <button
                key={range}
                type="button"
                onClick={() => {
                  setDateRange(range)
                  setCurrentPage(1)
                }}
                className={`px-3.5 py-1.5 rounded-xl font-extrabold text-xs transition-all shrink-0 cursor-pointer ${
                  dateRange === range
                    ? 'bg-gradient-to-r from-[#0a192f] via-[#0f2d59] to-[#1e40af] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                {range === 'TODAY' && 'Today'}
                {range === 'YESTERDAY' && 'Yesterday'}
                {range === 'WEEK' && 'This Week'}
                {range === 'MONTH' && 'This Month'}
                {range === 'QUARTER' && 'Last 90 Days'}
                {range === 'ALL' && 'All Time'}
                {range === 'CUSTOM' && 'Custom Date'}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              placeholder="Search patient, MRN ID, phone, or token..."
              className="w-full pl-9 pr-4 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-800 font-semibold placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-blue-500/30 transition-all"
            />
          </div>
        </div>

        {/* Custom Date Pickers */}
        {dateRange === 'CUSTOM' && (
          <div className="p-3 bg-blue-50/60 rounded-2xl border border-blue-200 flex flex-wrap items-center gap-3 text-xs">
            <span className="font-extrabold text-blue-900">Custom Date Range:</span>
            <div className="flex items-center gap-2">
              <label className="text-slate-600 font-bold">Start:</label>
              <input
                type="date"
                value={customStartDate}
                onChange={e => {
                  setCustomStartDate(e.target.value)
                  setCurrentPage(1)
                }}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-slate-600 font-bold">End:</label>
              <input
                type="date"
                value={customEndDate}
                onChange={e => {
                  setCustomEndDate(e.target.value)
                  setCurrentPage(1)
                }}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        )}

        {/* Multi-Parameter Dropdowns */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2 border-t border-slate-100 text-xs">
          {/* Patient Type */}
          <div>
            <label className="text-[10.5px] font-black text-slate-500 uppercase tracking-wider block mb-1">
              Patient Type
            </label>
            <select
              value={patientTypeFilter}
              onChange={e => {
                setPatientTypeFilter(e.target.value as PatientTypeFilter)
                setCurrentPage(1)
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="ALL">All Types</option>
              <option value="OUTPATIENT">Outpatient (OPD)</option>
              <option value="INPATIENT">Inpatient (Ward/IPD)</option>
            </select>
          </div>

          {/* Appointment Status */}
          <div>
            <label className="text-[10.5px] font-black text-slate-500 uppercase tracking-wider block mb-1">
              Appointment Status
            </label>
            <select
              value={appointmentStatusFilter}
              onChange={e => {
                setAppointmentStatusFilter(e.target.value as AppointmentStatusFilter)
                setCurrentPage(1)
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="ALL">All Appointment Statuses</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          {/* Queue Status */}
          <div>
            <label className="text-[10.5px] font-black text-slate-500 uppercase tracking-wider block mb-1">
              Queue Status
            </label>
            <select
              value={queueStatusFilter}
              onChange={e => {
                setQueueStatusFilter(e.target.value as QueueStatusFilter)
                setCurrentPage(1)
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="ALL">All Queue Statuses</option>
              <option value="Waiting">Waiting in Lobby</option>
              <option value="Signed">Signed &amp; Dispatched</option>
              <option value="In Consultation">In Doctor Consultation</option>
              <option value="Completed">Completed Visit</option>
            </select>
          </div>

          {/* Gender */}
          <div>
            <label className="text-[10.5px] font-black text-slate-500 uppercase tracking-wider block mb-1">
              Patient Gender
            </label>
            <select
              value={genderFilter}
              onChange={e => {
                setGenderFilter(e.target.value as GenderFilter)
                setCurrentPage(1)
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="ALL">All Genders</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </select>
          </div>

          {/* Department */}
          <div>
            <label className="text-[10.5px] font-black text-slate-500 uppercase tracking-wider block mb-1">
              Department
            </label>
            <select
              value={selectedDepartment}
              onChange={e => {
                setSelectedDepartment(e.target.value)
                setCurrentPage(1)
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="ALL">All Departments</option>
              {departmentsList.map(dept => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          {/* Doctor */}
          <div>
            <label className="text-[10.5px] font-black text-slate-500 uppercase tracking-wider block mb-1">
              Attending Doctor
            </label>
            <select
              value={selectedDoctor}
              onChange={e => {
                setSelectedDoctor(e.target.value)
                setCurrentPage(1)
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="ALL">All Doctors</option>
              {doctorsList.map(doc => (
                <option key={doc} value={doc}>{doc}</option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 3. EXECUTIVE SUMMARY KPI CARDS (2 LOGO BRAND GRADIENTS)            */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        {/* Card 1: Total Patients Registered (Gradient 1: Royal Navy) */}
        <div className="bg-gradient-to-br from-[#0a192f] via-[#0f2d59] to-[#1e40af] text-white rounded-3xl p-4 sm:p-5 border border-cyan-500/25 shadow-md space-y-1.5 relative overflow-hidden transition-all hover:scale-[1.02]">
          <div className="flex items-center justify-between text-cyan-200">
            <span className="text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider">Registered</span>
            <div className="p-1.5 rounded-xl bg-white/10 border border-white/15">
              <UserPlus className="w-3.5 h-3.5 text-cyan-300" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">{metrics.totalRegistered}</div>
          <div className="text-[11px] text-sky-200/80 font-medium truncate">{metrics.newPatientsCount} new • {metrics.returningPatientsCount} return</div>
        </div>

        {/* Card 2: Queue Visits (Gradient 2: Ocean Teal / Cyan) */}
        <div className="bg-gradient-to-br from-[#062c43] via-[#054569] to-[#0284c7] text-white rounded-3xl p-4 sm:p-5 border border-cyan-400/30 shadow-md space-y-1.5 relative overflow-hidden transition-all hover:scale-[1.02]">
          <div className="flex items-center justify-between text-cyan-100">
            <span className="text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider">Queue Visits</span>
            <div className="p-1.5 rounded-xl bg-white/10 border border-white/15">
              <ClipboardList className="w-3.5 h-3.5 text-cyan-200" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">{metrics.totalQueue}</div>
          <div className="text-[11px] text-cyan-100/90 font-bold truncate">{metrics.queueSigned} signed &amp; routed</div>
        </div>

        {/* Card 3: Waiting In Lobby (Gradient 1: Royal Navy) */}
        <div className="bg-gradient-to-br from-[#0a192f] via-[#0f2d59] to-[#1e40af] text-white rounded-3xl p-4 sm:p-5 border border-cyan-500/25 shadow-md space-y-1.5 relative overflow-hidden transition-all hover:scale-[1.02]">
          <div className="flex items-center justify-between text-amber-300">
            <span className="text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider text-cyan-200">Waiting Lobby</span>
            <div className="p-1.5 rounded-xl bg-amber-400/20 border border-amber-300/30">
              <Clock className="w-3.5 h-3.5 text-amber-300" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">{metrics.queueWaiting}</div>
          <div className="text-[11px] text-amber-200/90 font-bold truncate">Awaiting room call</div>
        </div>

        {/* Card 4: Appointments Scheduled (Gradient 2: Ocean Teal / Cyan) */}
        <div className="bg-gradient-to-br from-[#062c43] via-[#054569] to-[#0284c7] text-white rounded-3xl p-4 sm:p-5 border border-cyan-400/30 shadow-md space-y-1.5 relative overflow-hidden transition-all hover:scale-[1.02]">
          <div className="flex items-center justify-between text-cyan-100">
            <span className="text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider">Appointments</span>
            <div className="p-1.5 rounded-xl bg-white/10 border border-white/15">
              <Calendar className="w-3.5 h-3.5 text-cyan-200" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">{metrics.totalApts}</div>
          <div className="text-[11px] text-cyan-100/90 font-bold truncate">{metrics.aptCompleted} done ({metrics.aptCompletionRate}%)</div>
        </div>

        {/* Card 5: Cancelled / Missed (Gradient 1: Royal Navy) */}
        <div className="bg-gradient-to-br from-[#0a192f] via-[#0f2d59] to-[#1e40af] text-white rounded-3xl p-4 sm:p-5 border border-cyan-500/25 shadow-md space-y-1.5 relative overflow-hidden transition-all hover:scale-[1.02]">
          <div className="flex items-center justify-between text-rose-300">
            <span className="text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider text-cyan-200">Missed / Cancel</span>
            <div className="p-1.5 rounded-xl bg-rose-400/20 border border-rose-300/30">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-300" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">{metrics.aptCancelled + metrics.aptNoShow}</div>
          <div className="text-[11px] text-rose-200/90 font-bold truncate">{metrics.aptCancelled} cancel • {metrics.aptNoShow} no-show</div>
        </div>

        {/* Card 6: Reception Revenue (Gradient 2: Ocean Teal / Cyan with Emerald Accents) */}
        <div className="bg-gradient-to-br from-[#062c43] via-[#054569] to-[#0284c7] text-white rounded-3xl p-4 sm:p-5 border border-cyan-400/30 shadow-md space-y-1.5 relative overflow-hidden transition-all hover:scale-[1.02]">
          <div className="flex items-center justify-between text-emerald-300">
            <span className="text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider text-cyan-100">Revenue</span>
            <div className="p-1.5 rounded-xl bg-emerald-400/20 border border-emerald-300/30">
              <DollarSign className="w-3.5 h-3.5 text-emerald-300" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">${metrics.totalRevenue.toFixed(2)}</div>
          <div className="text-[11px] text-emerald-200/90 font-bold truncate">{metrics.totalTransactions} paid transactions</div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 4. VISUAL CHARTS SECTION                                           */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* CHART 1: Patient Registration Volume Trend (Daily Bar Chart) */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="space-y-0.5">
              <h2 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-blue-600" />
                <span>Patient Registration Volume Trend</span>
              </h2>
              <p className="text-xs text-slate-500">
                Daily new patient registrations created at the reception desk
              </p>
            </div>
            <span className="text-xs font-bold text-blue-700 bg-blue-50 px-3 py-1 rounded-full border border-blue-200">
              {metrics.totalRegistered} Total Registrations
            </span>
          </div>

          {registrationTrendData.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-xs font-medium">
              No registration activity recorded for the selected period.
            </div>
          ) : (
            <div className="h-64 flex items-end gap-2 pt-6 pb-2 px-2 overflow-x-auto scrollbar-thin">
              {(() => {
                const maxVal = Math.max(...registrationTrendData.map(v => v.count), 5)
                return registrationTrendData.map((item, idx) => {
                  const barHeight = Math.max(12, Math.round((item.count / maxVal) * 180))
                  return (
                    <div key={idx} className="flex-1 min-w-[36px] flex flex-col items-center gap-2 group">
                      <div className="w-full flex items-end justify-center h-48">
                        <div
                          style={{ height: `${barHeight}px` }}
                          title={`Date: ${item.label} | Registrations: ${item.count}`}
                          className="w-5 sm:w-6 rounded-t-lg bg-gradient-to-t from-blue-700 via-blue-600 to-cyan-400 hover:brightness-110 transition-all cursor-pointer relative shadow-xs"
                        />
                      </div>
                      <span className="text-[10px] font-extrabold text-slate-500 truncate w-full text-center">
                        {item.label}
                      </span>
                    </div>
                  )
                })
              })()}
            </div>
          )}
        </div>

        {/* CHART 2: Appointment Status Distribution */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <PieChartIcon className="w-4 h-4 text-emerald-600" />
              <span>Appointment Status Breakdown</span>
            </h2>
            <p className="text-xs text-slate-500">Consultation schedule fulfillment</p>
          </div>

          <div className="space-y-3.5 pt-2">
            {appointmentDistributionData.map(st => {
              const pct = metrics.totalApts > 0 ? Math.round((st.count / metrics.totalApts) * 100) : 0
              return (
                <div key={st.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-700">{st.name}</span>
                    <span className="text-slate-900 font-extrabold">{st.count} ({pct}%)</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${pct}%`, backgroundColor: st.color }}
                      className="h-full rounded-full transition-all duration-500"
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 mt-4 space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 font-bold">Appointment Fulfillment Yield:</span>
              <span className="text-emerald-700 font-black">{metrics.aptCompletionRate}%</span>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 5. PATIENT FLOW, TRAFFIC PATTERNS & DEPARTMENT REFERRALS           */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* CHART 3: Patient Flow by Queue Status */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <Activity className="w-4 h-4 text-purple-600" />
              <span>Patient Flow &amp; Queue Status</span>
            </h2>
            <p className="text-xs text-slate-500">Live reception check-in progression</p>
          </div>

          <div className="space-y-3.5 pt-2">
            {queueFlowData.map((item, idx) => {
              const pct = metrics.totalQueue > 0 ? Math.round((item.count / metrics.totalQueue) * 100) : 0
              return (
                <div key={idx} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-700">{item.name}</span>
                    <span className="text-slate-900 font-extrabold">{item.count} ({pct}%)</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${pct}%`, backgroundColor: item.color }}
                      className="h-full rounded-full transition-all duration-500"
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <div className="p-3 bg-purple-50 rounded-2xl border border-purple-200 text-xs flex items-center justify-between font-bold text-purple-950">
            <span>Dispatched to Doctor Ratio:</span>
            <span className="font-extrabold text-purple-700">
              {metrics.totalQueue > 0 ? Math.round((metrics.queueSigned / metrics.totalQueue) * 100) : 0}%
            </span>
          </div>
        </div>

        {/* CHART 4: Reception Traffic by Day of Week */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <Calendar className="w-4 h-4 text-sky-600" />
              <span>Reception Traffic by Day of Week</span>
            </h2>
            <p className="text-xs text-slate-500">Peak patient visit distribution</p>
          </div>

          <div className="h-44 flex items-end justify-between gap-2 pt-4 pb-2">
            {(() => {
              const maxTraffic = Math.max(...trafficByDayData.map(t => t.visits), 4)
              return trafficByDayData.map((d, idx) => {
                const height = Math.max(8, Math.round((d.visits / maxTraffic) * 130))
                return (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-1.5">
                    <div
                      style={{ height: `${height}px` }}
                      title={`${d.day}: ${d.visits} visits`}
                      className="w-full max-w-[28px] rounded-t-md bg-gradient-to-t from-sky-700 to-sky-400 hover:brightness-110 transition-all cursor-pointer"
                    />
                    <span className="text-[10.5px] font-extrabold text-slate-600">{d.day}</span>
                  </div>
                )
              })
            })()}
          </div>

          <div className="p-2.5 bg-slate-50 rounded-2xl border border-slate-200 text-[11px] text-slate-500 font-medium text-center">
            Identifies weekly busy periods for desk staff allocation
          </div>
        </div>

        {/* CHART 5: Patient Referral by Department */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <Building2 className="w-4 h-4 text-indigo-600" />
              <span>Referrals by Specialty / Department</span>
            </h2>
            <p className="text-xs text-slate-500">Destination of registered consultations</p>
          </div>

          {departmentDistributionData.length === 0 ? (
            <div className="py-8 text-center text-slate-400 text-xs font-medium">No department visits.</div>
          ) : (
            <div className="space-y-3">
              {departmentDistributionData.map((dept, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800 truncate">{dept.name}</span>
                    <span className="font-extrabold text-slate-900">{dept.count} visits</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${dept.percent}%` }}
                      className="h-full bg-gradient-to-r from-indigo-500 to-blue-600 rounded-full"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 6. ALERTS & EXCEPTIONS SURVEILLANCE                                */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {receptionAlertsList.length > 0 && (
        <section className="bg-white rounded-3xl border border-amber-200 shadow-xs p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between border-b border-amber-100 pb-2.5">
            <h2 className="text-sm font-extrabold text-amber-950 tracking-tight flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              <span>Reception Operational Alerts &amp; Exceptions</span>
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-black bg-amber-100 text-amber-900 border border-amber-300">
              {receptionAlertsList.length} Active Notifications
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
            {receptionAlertsList.map(alt => (
              <div key={alt.id} className="p-3 bg-amber-50/60 rounded-2xl border border-amber-200/90 space-y-1">
                <div className="flex items-center justify-between text-xs font-bold text-amber-900">
                  <span>{alt.title}</span>
                  <span className="text-[10px] text-amber-700">{alt.time}</span>
                </div>
                <p className="text-[11px] text-amber-800/90 leading-relaxed font-medium">
                  {alt.detail}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 7. DETAILED RECEPTION ACTIVITY LEDGER                              */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <section className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="space-y-0.5">
            <h2 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" />
              <span>Detailed Reception Activity Ledger</span>
            </h2>
            <p className="text-xs text-slate-500">
              Consolidated audit log of registrations, appointments, and queue visits ({combinedActivityLedger.length} events)
            </p>
          </div>

          <div className="text-xs text-slate-500 font-bold">
            Showing {paginatedLedger.length} of {combinedActivityLedger.length} records
          </div>
        </div>

        {/* Responsive Table Container */}
        <div className="overflow-x-auto scrollbar-thin rounded-2xl border border-slate-200">
          <table className="w-full text-left text-xs min-w-[850px]">
            <thead className="bg-slate-50 text-slate-700 font-extrabold border-b border-slate-200">
              <tr>
                <th onClick={() => handleSort('date')} className="py-3 px-3.5 cursor-pointer hover:bg-slate-100">
                  <div className="flex items-center gap-1">
                    <span>Date &amp; Time</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th onClick={() => handleSort('type')} className="py-3 px-3.5 cursor-pointer hover:bg-slate-100">
                  <div className="flex items-center gap-1">
                    <span>Activity Type</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th onClick={() => handleSort('patient')} className="py-3 px-3.5 cursor-pointer hover:bg-slate-100">
                  <div className="flex items-center gap-1">
                    <span>Patient Name &amp; MRN</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-3 px-3.5">Flow Category</th>
                <th onClick={() => handleSort('doctor')} className="py-3 px-3.5 cursor-pointer hover:bg-slate-100">
                  <div className="flex items-center gap-1">
                    <span>Doctor</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th onClick={() => handleSort('department')} className="py-3 px-3.5 cursor-pointer hover:bg-slate-100">
                  <div className="flex items-center gap-1">
                    <span>Department</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th onClick={() => handleSort('status')} className="py-3 px-3.5 cursor-pointer hover:bg-slate-100">
                  <div className="flex items-center gap-1">
                    <span>Status</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-3 px-3.5 text-right">Fee ($)</th>
                <th className="py-3 px-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedLedger.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400 text-xs font-medium">
                    No reception activity records match your filter criteria.
                  </td>
                </tr>
              ) : (
                paginatedLedger.map((item, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-3.5 text-slate-600 font-medium">
                      {item.dateStr}
                      <span className="block text-[10px] text-slate-400">{item.timeStr}</span>
                    </td>
                    <td className="py-3 px-3.5">
                      <span className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                        item.activityType === 'Registration'
                          ? 'bg-blue-100 text-blue-800 border border-blue-200'
                          : item.activityType === 'Queue Visit'
                          ? 'bg-purple-100 text-purple-800 border border-purple-200'
                          : 'bg-sky-100 text-sky-800 border border-sky-200'
                      }`}>
                        {item.activityType}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 font-bold text-slate-900">
                      {item.patientName}
                      <span className="block text-[10px] text-slate-400 font-mono font-normal">{item.patientId}</span>
                    </td>
                    <td className="py-3 px-3.5">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        item.isNew
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-slate-100 text-slate-700'
                      }`}>
                        {item.isNew ? 'New Patient' : 'Returning'}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 text-slate-700 font-semibold">{item.doctorName}</td>
                    <td className="py-3 px-3.5 text-slate-600">{item.department}</td>
                    <td className="py-3 px-3.5">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                        item.status === 'Completed' || item.status === 'Registered'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : item.status === 'Waiting'
                          ? 'bg-amber-100 text-amber-800 border border-amber-200'
                          : item.status === 'Cancelled'
                          ? 'bg-rose-100 text-rose-800 border border-rose-200'
                          : 'bg-sky-100 text-sky-800 border border-sky-200'
                      }`}>
                        {item.status}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono font-extrabold text-slate-900">
                      ${item.fee.toFixed(2)}
                    </td>
                    <td className="py-3 px-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-all cursor-pointer inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5 text-slate-500" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {totalLedgerPages > 1 && (
          <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
            <span className="text-slate-500 font-medium">
              Page <strong className="text-slate-800">{currentPage}</strong> of <strong className="text-slate-800">{totalLedgerPages}</strong>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                className="p-1.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={currentPage === totalLedgerPages}
                onClick={() => setCurrentPage(prev => Math.min(totalLedgerPages, prev + 1))}
                className="p-1.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 8. REPORT FOOTER                                                   */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <footer className="pt-4 border-t border-slate-200 text-slate-500 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <span>Reception &amp; Outpatient Operations • NAAFIC Specialist Hospital HMS</span>
        </div>
        <div className="flex items-center gap-3">
          <span>Official Hospital Activity Report</span>
          <span>•</span>
          <span>Prepared by Reception Desk</span>
        </div>
      </footer>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 9. QUICK RECORD PREVIEW MODAL                                      */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {previewItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-black text-slate-900">
                  {previewItem.activityType} Record Details
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="text-slate-400 hover:text-slate-700 p-1 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                <div>
                  <span className="text-slate-400 text-[10px] font-black uppercase block">Patient Name</span>
                  <span className="font-extrabold text-slate-900 text-sm">{previewItem.patientName}</span>
                  <span className="text-slate-500 block font-mono">{previewItem.patientId}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px] font-black uppercase block">Date &amp; Time</span>
                  <span className="font-extrabold text-slate-800">{previewItem.dateStr}</span>
                  <span className="text-slate-500 block">{previewItem.timeStr}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-white rounded-2xl border border-slate-200">
                  <span className="text-slate-400 text-[10px] font-black uppercase block">Doctor Assigned</span>
                  <span className="font-bold text-slate-800">{previewItem.doctorName}</span>
                </div>
                <div className="p-3 bg-white rounded-2xl border border-slate-200">
                  <span className="text-slate-400 text-[10px] font-black uppercase block">Specialty / Department</span>
                  <span className="font-bold text-slate-800">{previewItem.department}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-white rounded-2xl border border-slate-200">
                  <span className="text-slate-400 text-[10px] font-black uppercase block">Operational Status</span>
                  <span className="font-bold text-emerald-700">{previewItem.status}</span>
                </div>
                <div className="p-3 bg-white rounded-2xl border border-slate-200">
                  <span className="text-slate-400 text-[10px] font-black uppercase block">Fee Recorded</span>
                  <span className="font-bold text-slate-900 font-mono">${previewItem.fee.toFixed(2)}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Close
              </button>
              {onOpenPatientView && (
                <button
                  type="button"
                  onClick={() => {
                    const raw = previewItem.raw
                    setPreviewItem(null)
                    onOpenPatientView(raw)
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0a192f] via-[#0f2d59] to-[#1e40af] text-white font-extrabold text-xs shadow-md cursor-pointer"
                >
                  View Full Profile
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
