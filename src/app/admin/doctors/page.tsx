'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import userService from '@/services/userService'
import { validatePatientName, validatePhone, validateNonNumericText, blockNumberKeyDown, sanitizeNameInput, blockLetterKeyDown, sanitizePhoneInput } from '@/lib/validation'
import doctorService from '@/services/doctorService'
import receptionService from '@/services/receptionService'
import { validateRealEmail } from '@/lib/roleUtils'
import AdminViewOnlyBanner from '@/components/AdminViewOnlyBanner'
import AdminHeader from '@/components/AdminHeader'
import UnifiedPatientProfileModal from '@/components/UnifiedPatientProfileModal'
import { useAdminSidebar } from '@/lib/adminSidebarContext'
import { adminCache } from '@/lib/adminCache'
import {
  Lock,
  Eye,
  ClipboardList,
  Users,
  Stethoscope,
  Calendar,
  FlaskConical,
  Scan,
  Pill,
  FileText,
  CheckCircle2,
  Phone,
  Mail,
  Building2,
  ShieldCheck,
  Award,
  X,
  Clock,
  AlertCircle,
  Loader2
} from 'lucide-react'

interface DoctorItem {
  id: number
  doctor_id: string
  name: string
  email: string
  phone: string
  department: string
  specialization: string
  status: 'Active' | 'Inactive' | 'On Leave'
  availability: 'Available' | 'In Consultation' | 'Off Duty' | 'On Leave'
  avatar_url?: string
  room_no?: string
  qualifications?: string
  today_patients_count: number
  assigned_patients_count: number
  total_consultations: number
  pending_labs: number
  total_labs: number
  pending_xrays: number
  total_xrays: number
  prescriptions_count: number
  appointments_count: number
  joined_date: string
}

const normalizeDoctorName = (name?: string | null): string =>
  String(name || '')
    .toLowerCase()
    .replace(/^(dr|doctor)\.?\s*/i, '')
    .replace(/[^a-z0-9]/g, '')
    .trim()

const isDoctorMatch = (
  doc: { id: number; name: string },
  recordDocName?: string | null,
  recordDocId?: number | string | null
): boolean => {
  if (
    recordDocId !== undefined &&
    recordDocId !== null &&
    String(recordDocId).trim() !== '' &&
    String(recordDocId).trim() === String(doc.id).trim()
  ) {
    return true
  }
  const docClean = normalizeDoctorName(doc.name)
  const recClean = normalizeDoctorName(recordDocName)
  if (!docClean || !recClean) return false
  if (docClean === recClean) return true
  if (docClean.includes(recClean) || recClean.includes(docClean)) return true

  const docTokens = String(doc.name || '')
    .toLowerCase()
    .replace(/^(dr|doctor)\.?\s*/i, '')
    .split(/\s+/)
    .filter(t => t.length >= 3)
  const recTokens = String(recordDocName || '')
    .toLowerCase()
    .replace(/^(dr|doctor)\.?\s*/i, '')
    .split(/\s+/)
    .filter(t => t.length >= 3)
  if (docTokens.length > 0 && recTokens.length > 0) {
    const common = docTokens.filter(t => recTokens.includes(t))
    const requiredMatches = Math.min(2, docTokens.length, recTokens.length)
    if (common.length >= requiredMatches) return true
  }
  return false
}

const isSameLocalDay = (dateInput?: string | Date | null): boolean => {
  if (!dateInput) return false
  const d = new Date(dateInput)
  if (isNaN(d.getTime())) return false
  const now = new Date()
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  )
}

export default function AdminDoctorsManagementPage() {
  const { isAuthenticated } = useAuth()
  const router = useRouter()
  const { toggleMobile } = useAdminSidebar()

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [doctors, setDoctors] = useState<DoctorItem[]>([])
  const [allPatients, setAllPatients] = useState<any[]>([])
  const [allQueueVisits, setAllQueueVisits] = useState<any[]>([])
  const [allAppointments, setAllAppointments] = useState<any[]>([])
  const [allMedicalNotes, setAllMedicalNotes] = useState<any[]>([])
  const [allLabRequests, setAllLabRequests] = useState<any[]>([])
  const [allRadiologyRequests, setAllRadiologyRequests] = useState<any[]>([])
  const [allPrescriptions, setAllPrescriptions] = useState<any[]>([])

  // Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('ALL')
  const [specializationFilter, setSpecializationFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [availabilityFilter, setAvailabilityFilter] = useState('ALL')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 8

  // Selected Doctor Profile Modal
  const [selectedDoctor, setSelectedDoctor] = useState<DoctorItem | null>(null)
  const [showDoctorModal, setShowDoctorModal] = useState(false)
  const [activeDoctorTab, setActiveDoctorTab] = useState<
    'overview' | 'patients' | 'consultations' | 'schedule' | 'labs' | 'xrays' | 'prescriptions' | 'activity'
  >('overview')

  // Add / Edit Doctor Modal
  const [showAddEditModal, setShowAddEditModal] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [doctorForm, setDoctorForm] = useState({
    id: 0,
    name: '',
    email: '',
    phone: '',
    department: 'Cardiology',
    specialization: 'Cardiologist',
    status: 'Active',
    availability: 'Available',
    room_no: 'Room 204',
    qualifications: 'MBBS, MD (Cardiology)',
    avatar_url: ''
  })
  const [savingDoctor, setSavingDoctor] = useState(false)

  // Patient Profile Modal
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null)
  const [showPatientModal, setShowPatientModal] = useState(false)

  useEffect(() => {
    const storedToken = typeof window !== 'undefined' ? getTabToken() : null
    if (!isAuthenticated && !storedToken) {
      router.replace('/login')
    } else {
      loadData()
    }
  }, [isAuthenticated])

  const loadData = async () => {
    const cached = adminCache.getAny<any>('admin_doctors_data')
    if (cached) {
      if (cached.doctors) setDoctors(cached.doctors)
      if (cached.allPatients) setAllPatients(cached.allPatients)
      if (cached.allQueueVisits) setAllQueueVisits(cached.allQueueVisits)
      if (cached.allAppointments) setAllAppointments(cached.allAppointments)
      if (cached.allMedicalNotes) setAllMedicalNotes(cached.allMedicalNotes)
      if (cached.allLabRequests) setAllLabRequests(cached.allLabRequests)
      if (cached.allRadiologyRequests) setAllRadiologyRequests(cached.allRadiologyRequests)
      if (cached.allPrescriptions) setAllPrescriptions(cached.allPrescriptions)
    } else {
      setLoading(true)
    }

    try {
      const [
        usersRes,
        patientsRes,
        queueRes,
        aptsRes,
        notesRes,
        labsRes,
        radsRes,
        rxsRes
      ] = await Promise.allSettled([
        userService.getUsers(),
        receptionService.getPatients(),
        receptionService.getQueueVisits(),
        receptionService.getAppointments(),
        doctorService.getMedicalNotes(),
        doctorService.getLabRequests(),
        doctorService.getRadiologyRequests(),
        doctorService.getPrescriptions()
      ])

      const rawUsers = usersRes.status === 'fulfilled' && Array.isArray(usersRes.value) ? usersRes.value : []
      const rawPatients = patientsRes.status === 'fulfilled' && Array.isArray(patientsRes.value) ? patientsRes.value : []
      const rawQueue = queueRes.status === 'fulfilled' && Array.isArray(queueRes.value) ? queueRes.value : []
      const rawApts = aptsRes.status === 'fulfilled' && Array.isArray(aptsRes.value) ? aptsRes.value : []
      const rawNotes = notesRes.status === 'fulfilled' && Array.isArray(notesRes.value) ? notesRes.value : []
      const rawLabs = labsRes.status === 'fulfilled' && Array.isArray(labsRes.value) ? labsRes.value : []
      const rawRads = radsRes.status === 'fulfilled' && Array.isArray(radsRes.value) ? radsRes.value : []
      const rawRxs = rxsRes.status === 'fulfilled' && Array.isArray(rxsRes.value) ? rxsRes.value : []

      setAllPatients(rawPatients)
      setAllQueueVisits(rawQueue)
      setAllAppointments(rawApts)
      setAllMedicalNotes(rawNotes)
      setAllLabRequests(rawLabs)
      setAllRadiologyRequests(rawRads)
      setAllPrescriptions(rawRxs)

      const doctorUsers = rawUsers.filter((u: any) => {
        const r = (u.role || '').toLowerCase()
        return r.includes('doctor') || r.includes('physician') || r.includes('cardio')
      })

      const liveDoctors: DoctorItem[] = doctorUsers.map((u: any, i: number) => {
        const docRef = { id: Number(u.id), name: u.full_name || u.name || 'Doctor' }

        // Only real checked-in visits (never Cancelled, never unchecked-in registrations)
        const docQueueVisits = rawQueue.filter(
          (q: any) =>
            String(q.status || '').toLowerCase() !== 'cancelled' &&
            isDoctorMatch(docRef, q.doctor_name || q.doctor, q.doctor_id)
        )

        const todayCheckedInKeys = new Set<string>()
        docQueueVisits.forEach((q: any) => {
          const st = String(q.status || '').toLowerCase()
          const isActiveQueue = ['waiting', 'called', 'signed', 'in room', 'in consultation', 'processing', 'in progress'].includes(st)
          if (isSameLocalDay(q.created_at) || isActiveQueue) {
            const key = String(q.patient_id || q.patient_name || q.id).trim().toLowerCase()
            if (key) todayCheckedInKeys.add(key)
          }
        })

        const docNotes = rawNotes.filter((n: any) =>
          isDoctorMatch(docRef, n.doctor_name || n.doctorName, n.doctor_id ?? n.created_by_id)
        )
        const docLabs = rawLabs.filter((l: any) =>
          isDoctorMatch(docRef, l.doctor_name || l.doctorName, l.doctor_id ?? l.created_by_id)
        )
        const docRads = rawRads.filter((x: any) =>
          isDoctorMatch(docRef, x.doctor_name || x.doctorName, x.doctor_id ?? x.created_by_id)
        )
        const docRxs = rawRxs.filter((r: any) =>
          isDoctorMatch(docRef, r.doctor_name || r.doctorName, r.doctor_id ?? r.created_by_id)
        )
        const docApts = rawApts.filter(
          (a: any) =>
            !String(a.status || '').toLowerCase().includes('cancel') &&
            isDoctorMatch(docRef, a.doctor_name || a.doctor, a.doctor_id)
        )

        // Unique checked-in or clinically consulted patients strictly belonging to this doctor
        const uniquePatientKeys = new Set<string>()
        const addPatKey = (pid?: any, pname?: any) => {
          const key = String(pid || '').trim().toLowerCase() || String(pname || '').trim().toLowerCase()
          if (key) uniquePatientKeys.add(key)
        }
        docQueueVisits.forEach((q: any) => addPatKey(q.patient_id, q.patient_name))
        docNotes.forEach((n: any) => addPatKey(n.patient_id, n.patient_name))
        docLabs.forEach((l: any) => addPatKey(l.patient_id, l.patient_name))
        docRads.forEach((x: any) => addPatKey(x.patient_id, x.patient_name))
        docRxs.forEach((r: any) => addPatKey(r.patient_id, r.patient_name))

        const isPendingDiag = (s?: string) => {
          const st = String(s || '').toLowerCase()
          return !['completed', 'prescribed', 'archived', 'cancelled'].includes(st)
        }

        const isCurrentlyInConsult = docQueueVisits.some((q: any) => {
          const st = String(q.status || '').toLowerCase()
          return ['called', 'in room', 'in consultation', 'processing'].includes(st)
        })

        const computedStatus: DoctorItem['status'] =
          u.status === 'Inactive' ? 'Inactive' : u.status === 'Locked' ? 'On Leave' : 'Active'
        const computedAvailability: DoctorItem['availability'] =
          computedStatus === 'Inactive'
            ? 'Off Duty'
            : computedStatus === 'On Leave'
            ? 'On Leave'
            : isCurrentlyInConsult
            ? 'In Consultation'
            : 'Available'

        return {
          id: u.id,
          doctor_id: `DOC-${String(u.id).padStart(3, '0')}`,
          name: docRef.name,
          email: u.email,
          phone: u.phone || '+252 61 555 0300',
          department: u.department || 'General Medicine',
          specialization: u.department || 'Medical Specialist',
          status: computedStatus,
          availability: computedAvailability,
          room_no: `Room ${101 + i}`,
          qualifications: 'MBBS, MD',
          today_patients_count: todayCheckedInKeys.size,
          assigned_patients_count: uniquePatientKeys.size,
          total_consultations: docNotes.length,
          pending_labs: docLabs.filter((l: any) => isPendingDiag(l.status)).length,
          total_labs: docLabs.length,
          pending_xrays: docRads.filter((x: any) => isPendingDiag(x.status)).length,
          total_xrays: docRads.length,
          prescriptions_count: docRxs.length,
          appointments_count: docApts.length,
          joined_date: u.created_at
            ? new Date(u.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
            : 'N/A',
          avatar_url: u.avatar_url || undefined
        }
      })

      setDoctors(liveDoctors)
      adminCache.set('admin_doctors_data', {
        doctors: liveDoctors,
        allPatients: rawPatients,
        allQueueVisits: rawQueue,
        allAppointments: rawApts,
        allMedicalNotes: rawNotes,
        allLabRequests: rawLabs,
        allRadiologyRequests: rawRads,
        allPrescriptions: rawRxs
      })
    } catch (err) {
      console.error('Error loading doctors data:', err)
    } finally {
      setLoading(false)
    }
  }

  // Dashboard Summary Metrics
  const totalDoctors = doctors.length
  const activeDoctors = doctors.filter(d => d.status === 'Active').length
  const inactiveDoctors = doctors.filter(d => d.status === 'Inactive').length
  const availableDoctors = doctors.filter(d => d.availability === 'Available').length
  const doctorsOnLeave = doctors.filter(d => d.status === 'On Leave' || d.availability === 'On Leave').length
  const doctorsInConsultation = doctors.filter(d => d.availability === 'In Consultation').length
  const doctorsWithPatientsToday = doctors.filter(d => d.today_patients_count > 0).length

  // Filtered Doctors List
  const filteredDoctors = useMemo(() => {
    return doctors.filter(d => {
      const matchesSearch =
        !searchQuery ||
        d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.doctor_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.specialization.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.department.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.email.toLowerCase().includes(searchQuery.toLowerCase())

      const matchesDept = departmentFilter === 'ALL' || d.department === departmentFilter
      const matchesSpec = specializationFilter === 'ALL' || d.specialization.toLowerCase().includes(specializationFilter.toLowerCase())
      const matchesStatus = statusFilter === 'ALL' || d.status === statusFilter
      const matchesAvail = availabilityFilter === 'ALL' || d.availability === availabilityFilter

      return matchesSearch && matchesDept && matchesSpec && matchesStatus && matchesAvail
    })
  }, [doctors, searchQuery, departmentFilter, specializationFilter, statusFilter, availabilityFilter])

  // Pagination
  const totalPages = Math.ceil(filteredDoctors.length / pageSize) || 1
  const paginatedDoctors = filteredDoctors.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  // Strictly scoped live records for selectedDoctor (ONLY checked-in patients & real clinical records — NEVER unchecked-in registrations!)
  const selectedDoctorQueueVisits = useMemo(() => {
    if (!selectedDoctor) return []
    return allQueueVisits.filter(
      (q: any) =>
        String(q.status || '').toLowerCase() !== 'cancelled' &&
        isDoctorMatch(selectedDoctor, q.doctor_name || q.doctor, q.doctor_id)
    )
  }, [selectedDoctor, allQueueVisits])

  const selectedDoctorNotes = useMemo(() => {
    if (!selectedDoctor) return []
    return allMedicalNotes.filter((n: any) =>
      isDoctorMatch(selectedDoctor, n.doctor_name || n.doctorName, n.doctor_id ?? n.created_by_id)
    )
  }, [selectedDoctor, allMedicalNotes])

  const selectedDoctorLabs = useMemo(() => {
    if (!selectedDoctor) return []
    return allLabRequests.filter((l: any) =>
      isDoctorMatch(selectedDoctor, l.doctor_name || l.doctorName, l.doctor_id ?? l.created_by_id)
    )
  }, [selectedDoctor, allLabRequests])

  const selectedDoctorXrays = useMemo(() => {
    if (!selectedDoctor) return []
    return allRadiologyRequests.filter((x: any) =>
      isDoctorMatch(selectedDoctor, x.doctor_name || x.doctorName, x.doctor_id ?? x.created_by_id)
    )
  }, [selectedDoctor, allRadiologyRequests])

  const selectedDoctorPrescriptions = useMemo(() => {
    if (!selectedDoctor) return []
    return allPrescriptions.filter((r: any) =>
      isDoctorMatch(selectedDoctor, r.doctor_name || r.doctorName, r.doctor_id ?? r.created_by_id)
    )
  }, [selectedDoctor, allPrescriptions])

  const selectedDoctorPatients = useMemo(() => {
    if (!selectedDoctor) return []
    const patientMap = new Map<
      string,
      {
        id: number | string
        patient_id: string
        full_name: string
        phone: string
        blood_group: string
        visit_status: string
        last_activity_at: string
      }
    >()

    const findPatientRecord = (pid?: any, pname?: any) => {
      const cleanPid = String(pid || '').trim().toLowerCase()
      const cleanName = String(pname || '').trim().toLowerCase()
      return allPatients.find((p: any) => {
        const mpId = String(p.patient_id || p.id || '').trim().toLowerCase()
        const mpName = String(p.full_name || p.name || '').trim().toLowerCase()
        return (cleanPid && mpId === cleanPid) || (cleanName && mpName === cleanName)
      })
    }

    const upsert = (pid: any, pname: any, statusLabel: string, timestamp?: string) => {
      const matched = findPatientRecord(pid, pname)
      const resolvedId = String(matched?.patient_id || pid || '').trim()
      const resolvedName = String(matched?.full_name || pname || 'Unknown Patient').trim()
      const key = (resolvedId || resolvedName).toLowerCase()
      if (!key) return
      const existing = patientMap.get(key)
      if (!existing) {
        patientMap.set(key, {
          id: matched?.id ?? key,
          patient_id: resolvedId || 'N/A',
          full_name: resolvedName,
          phone: matched?.phone || '—',
          blood_group: matched?.blood_group || 'Unknown',
          visit_status: statusLabel,
          last_activity_at: timestamp || ''
        })
      } else if (timestamp && (!existing.last_activity_at || new Date(timestamp) > new Date(existing.last_activity_at))) {
        existing.visit_status = statusLabel
        existing.last_activity_at = timestamp
      }
    }

    // 1. Checked-in queue visits (most authoritative source of doctor check-in)
    selectedDoctorQueueVisits.forEach((q: any) =>
      upsert(q.patient_id, q.patient_name, q.status || 'Checked In', q.created_at)
    )
    // 2. Real clinical records written by this doctor
    selectedDoctorNotes.forEach((n: any) =>
      upsert(n.patient_id, n.patient_name, 'Consulted', n.created_at)
    )
    selectedDoctorLabs.forEach((l: any) =>
      upsert(l.patient_id, l.patient_name, `Lab: ${l.status || 'Ordered'}`, l.created_at)
    )
    selectedDoctorXrays.forEach((x: any) =>
      upsert(x.patient_id, x.patient_name, `X-Ray: ${x.status || 'Ordered'}`, x.created_at)
    )
    selectedDoctorPrescriptions.forEach((r: any) =>
      upsert(r.patient_id, r.patient_name, `Rx: ${r.status || 'Issued'}`, r.created_at)
    )

    return Array.from(patientMap.values()).sort((a, b) => {
      const ta = a.last_activity_at ? new Date(a.last_activity_at).getTime() : 0
      const tb = b.last_activity_at ? new Date(b.last_activity_at).getTime() : 0
      return tb - ta
    })
  }, [
    selectedDoctor,
    allPatients,
    selectedDoctorQueueVisits,
    selectedDoctorNotes,
    selectedDoctorLabs,
    selectedDoctorXrays,
    selectedDoctorPrescriptions
  ])

  const selectedDoctorActivity = useMemo(() => {
    if (!selectedDoctor) return []
    const events: { id: string; title: string; subtitle: string; timestamp: string; color: string }[] = []

    selectedDoctorQueueVisits.forEach((q: any) => {
      events.push({
        id: `q-${q.id}`,
        title: `Patient Check-In: ${q.patient_name || 'Patient'} (${q.patient_id || 'N/A'}) — ${q.status || 'Waiting'}`,
        subtitle: `Token #${q.token_no || q.id} • ${q.visit_time || ''}`,
        timestamp: q.created_at || '',
        color: 'bg-sky-500'
      })
    })
    selectedDoctorNotes.forEach((n: any) => {
      events.push({
        id: `n-${n.id}`,
        title: `Consultation Note for ${n.patient_name || 'Patient'} (${n.patient_id || 'N/A'})`,
        subtitle: n.diagnosis || 'Clinical assessment recorded',
        timestamp: n.created_at || '',
        color: 'bg-[#D90B6F]'
      })
    })
    selectedDoctorLabs.forEach((l: any) => {
      events.push({
        id: `l-${l.id}`,
        title: `Lab Order (${l.status || 'Pending'}): ${l.test_names || 'Diagnostic Panel'}`,
        subtitle: `Patient: ${l.patient_name || 'Patient'} (${l.patient_id || 'N/A'})`,
        timestamp: l.created_at || '',
        color: 'bg-amber-500'
      })
    })
    selectedDoctorXrays.forEach((x: any) => {
      events.push({
        id: `x-${x.id}`,
        title: `Radiology Order (${x.status || 'Pending'}): ${x.scan_type || 'Imaging Scan'}`,
        subtitle: `Patient: ${x.patient_name || 'Patient'} (${x.patient_id || 'N/A'})`,
        timestamp: x.created_at || '',
        color: 'bg-purple-500'
      })
    })
    selectedDoctorPrescriptions.forEach((r: any) => {
      events.push({
        id: `rx-${r.id}`,
        title: `Prescription Issued (${r.status || 'Pending'}): ${r.rx_number || `RX-${r.id}`}`,
        subtitle: `Patient: ${r.patient_name || 'Patient'} • ${r.medication || 'Medication'}`,
        timestamp: r.created_at || '',
        color: 'bg-emerald-500'
      })
    })

    return events.sort((a, b) => {
      const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0
      const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0
      return tb - ta
    })
  }, [
    selectedDoctor,
    selectedDoctorQueueVisits,
    selectedDoctorNotes,
    selectedDoctorLabs,
    selectedDoctorXrays,
    selectedDoctorPrescriptions
  ])

  // Toggle Doctor Active / Deactive
  const toggleDoctorStatus = (doc: DoctorItem) => {
    const newStatus = doc.status === 'Active' ? 'Inactive' : 'Active'
    setDoctors(prev =>
      prev.map(d => (d.id === doc.id ? { ...d, status: newStatus, availability: newStatus === 'Inactive' ? 'Off Duty' : 'Available' } : d))
    )
  }

  // Open Doctor Profile Modal
  const openDoctorProfile = (doc: DoctorItem) => {
    setSelectedDoctor(doc)
    setActiveDoctorTab('overview')
    setShowDoctorModal(true)
  }

  // Open Edit Doctor Modal
  const openEditDoctor = (doc: DoctorItem) => {
    setDoctorForm({
      id: doc.id,
      name: doc.name,
      email: doc.email,
      phone: doc.phone,
      department: doc.department,
      specialization: doc.specialization,
      status: doc.status,
      availability: doc.availability,
      room_no: doc.room_no || 'Room 204',
      qualifications: doc.qualifications || 'MBBS, MD',
      avatar_url: doc.avatar_url || ''
    })
    setIsEditing(true)
    setShowAddEditModal(true)
  }

  // Open Add Doctor Modal
  const openAddDoctor = () => {
    setDoctorForm({
      id: 0,
      name: '',
      email: '',
      phone: '+252 61 ',
      department: 'Cardiology',
      specialization: 'Cardiologist',
      status: 'Active',
      availability: 'Available',
      room_no: 'Room 205',
      qualifications: 'MBBS, MD',
      avatar_url: ''
    })
    setIsEditing(false)
    setShowAddEditModal(true)
  }

  // Save Doctor
  const handleSaveDoctor = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingDoctor(true)
    try {
      const docNameRes = validatePatientName(doctorForm.name, 'Doctor name')
      if (!docNameRes.valid) {
        alert(`Invalid Doctor Name: ${docNameRes.error}`)
        setSavingDoctor(false)
        return
      }
      if (doctorForm.phone && doctorForm.phone.trim() !== '') {
        const phRes = validatePhone(doctorForm.phone, false)
        if (!phRes.valid) {
          alert(`Invalid Phone: ${phRes.error}`)
          setSavingDoctor(false)
          return
        }
      }
      const specRes = validateNonNumericText(doctorForm.specialization, 'Specialization', 2, 100, true)
      if (!specRes.valid) {
        alert(`Invalid Specialization: ${specRes.error}`)
        setSavingDoctor(false)
        return
      }
      const cleanEmail = (doctorForm.email || '').trim().toLowerCase()
      const emailCheck = validateRealEmail(cleanEmail)
      if (!emailCheck.valid) {
        alert(`Invalid Email: ${emailCheck.error}`)
        setSavingDoctor(false)
        return
      }

      if (isEditing) {
        await userService.updateUser(doctorForm.id, {
          name: doctorForm.name,
          email: cleanEmail,
          phone: doctorForm.phone,
          department: doctorForm.specialization || doctorForm.department,
          status: doctorForm.status
        })
        setDoctors(prev =>
          prev.map(d =>
            d.id === doctorForm.id
              ? {
                  ...d,
                  name: doctorForm.name,
                  email: cleanEmail,
                  phone: doctorForm.phone,
                  department: doctorForm.department,
                  specialization: doctorForm.specialization,
                  status: doctorForm.status as any,
                  availability: doctorForm.availability as any,
                  room_no: doctorForm.room_no,
                  qualifications: doctorForm.qualifications
                }
              : d
          )
        )
      } else {
        const createdUser = await userService.createUser({
          name: doctorForm.name,
          email: cleanEmail,
          phone: doctorForm.phone,
          role: 'Doctor',
          department: doctorForm.specialization || doctorForm.department,
          status: doctorForm.status,
          password: '123'
        })
        const newDoc: DoctorItem = {
          id: createdUser.id,
          doctor_id: `DOC-${String(createdUser.id).padStart(3, '0')}`,
          name: createdUser.full_name || doctorForm.name,
          email: createdUser.email || cleanEmail,
          phone: createdUser.phone || doctorForm.phone,
          department: doctorForm.department,
          specialization: doctorForm.specialization,
          status: doctorForm.status as any,
          availability: doctorForm.availability as any,
          room_no: doctorForm.room_no,
          qualifications: doctorForm.qualifications,
          today_patients_count: 0,
          assigned_patients_count: 0,
          total_consultations: 0,
          pending_labs: 0,
          total_labs: 0,
          pending_xrays: 0,
          total_xrays: 0,
          prescriptions_count: 0,
          appointments_count: 0,
          joined_date: 'Today',
          avatar_url: doctorForm.avatar_url || undefined
        }
        setDoctors(prev => [newDoc, ...prev])
      }
      setShowAddEditModal(false)
    } catch (err: any) {
      alert(`Error saving doctor: ${err.response?.data?.detail || err.message}`)
    } finally {
      setSavingDoctor(false)
    }
  }

  return (
    <>
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto custom-scrollbar bg-slate-50">
        <AdminViewOnlyBanner portalName="Doctors Management & Clinical Directory" />
      
        {/* UNIFIED TOP HEADER */}
        <AdminHeader
          title="Doctors Management & Clinical Directory"
          subtitle="Hospital-wide doctor directory • Specialization metrics • Clinical workloads • Doctor profiles"
          badgeText="CLINICAL STAFF"
        />

        {/* Scrollable Dashboard Body */}
        <main className="p-4 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-[1750px] mx-auto w-full min-w-0">

          {/* 7 KPI Dashboard Summary Cards */}
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3 sm:gap-3.5">
            {/* 1. Total Doctors */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
              <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                  <rect x="40" y="20" width="8" height="20" rx="2" fill="white" />
                  <rect x="52" y="12" width="8" height="28" rx="2" fill="white" />
                  <rect x="64" y="4" width="8" height="36" rx="2" fill="white" />
                </svg>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">TOTAL DOCTORS</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <Stethoscope className="w-4 h-4 text-white" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{totalDoctors}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span>All departments</span>
                </span>
              </div>
            </div>

            {/* 2. Active Doctors */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
              <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                  <path d="M0 30 C 20 10, 40 35, 60 15 C 70 8, 75 10, 80 5 L 80 40 L 0 40 Z" fill="white" />
                </svg>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">ACTIVE</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{activeDoctors}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  <span>Licensed staff</span>
                </span>
              </div>
            </div>

            {/* 3. Inactive Doctors */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
              <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                  <rect x="40" y="24" width="8" height="16" rx="2" fill="white" />
                  <rect x="52" y="16" width="8" height="24" rx="2" fill="white" />
                  <rect x="64" y="8" width="8" height="32" rx="2" fill="white" />
                </svg>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">INACTIVE</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <AlertCircle className="w-4 h-4 text-rose-300" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{inactiveDoctors}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span>Deactivated</span>
                </span>
              </div>
            </div>

            {/* 4. Available Now */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
              <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                  <path d="M0 35 C 25 15, 50 35, 75 10 L 80 40 L 0 40 Z" fill="white" />
                </svg>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">AVAILABLE NOW</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <Clock className="w-4 h-4 text-emerald-300" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{availableDoctors}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span>Ready for patients</span>
                </span>
              </div>
            </div>

            {/* 5. In Consult */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
              <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                  <rect x="40" y="20" width="8" height="20" rx="2" fill="white" />
                  <rect x="52" y="12" width="8" height="28" rx="2" fill="white" />
                  <rect x="64" y="4" width="8" height="36" rx="2" fill="white" />
                </svg>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">IN CONSULT</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <Users className="w-4 h-4 text-amber-300" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{doctorsInConsultation}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
                  <span>With patient</span>
                </span>
              </div>
            </div>

            {/* 6. On Leave */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
              <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                  <path d="M0 30 C 20 10, 40 35, 60 15 L 80 40 L 0 40 Z" fill="white" />
                </svg>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">ON LEAVE</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <Calendar className="w-4 h-4 text-rose-300" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{doctorsOnLeave}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span>Scheduled leave</span>
                </span>
              </div>
            </div>

            {/* 7. Patients Today */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px] col-span-2 sm:col-span-1">
              <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                  <rect x="40" y="16" width="8" height="24" rx="2" fill="white" />
                  <rect x="52" y="8" width="8" height="32" rx="2" fill="white" />
                  <rect x="64" y="0" width="8" height="40" rx="2" fill="white" />
                </svg>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">PATIENTS TODAY</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <ClipboardList className="w-4 h-4 text-emerald-300" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{doctorsWithPatientsToday}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span>Doctors with queue</span>
                </span>
              </div>
            </div>
          </section>

          {/* Search & Filter Toolbar */}
          <section className="bg-white rounded-2xl p-3.5 sm:p-4 border border-rose-200/80 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 text-xs">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <input
                type="text"
                value={searchQuery}
                onChange={e => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                placeholder="Search doctor name, ID, specialization..."
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-300 font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#D90B6F] text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 shrink-0">
              {/* Department Filter */}
              <select
                value={departmentFilter}
                onChange={e => { setDepartmentFilter(e.target.value); setCurrentPage(1); }}
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-semibold text-slate-700 focus:outline-none text-xs"
              >
                <option value="ALL">All Departments</option>
                <option value="Cardiology">Cardiology</option>
                <option value="Pediatrics">Pediatrics</option>
                <option value="General Surgery">General Surgery</option>
                <option value="Neurology">Neurology</option>
                <option value="Orthopedics">Orthopedics</option>
                <option value="Obstetrics & Gynecology">OB/GYN</option>
                <option value="General Medicine">General Medicine</option>
              </select>

              {/* Status Filter */}
              <select
                value={statusFilter}
                onChange={e => { setStatusFilter(e.target.value); setCurrentPage(1); }}
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-semibold text-slate-700 focus:outline-none text-xs"
              >
                <option value="ALL">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="On Leave">On Leave</option>
              </select>

              {/* Availability Filter */}
              <select
                value={availabilityFilter}
                onChange={e => { setAvailabilityFilter(e.target.value); setCurrentPage(1); }}
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-semibold text-slate-700 focus:outline-none text-xs"
              >
                <option value="ALL">All Availability</option>
                <option value="Available">Available</option>
                <option value="In Consultation">In Consultation</option>
                <option value="Off Duty">Off Duty</option>
              </select>
            </div>
          </section>

          {/* Main Doctors Table */}
          <section className="bg-white rounded-2xl md:rounded-3xl border border-rose-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
                <thead>
                  <tr className="bg-rose-50/70 border-b border-rose-200/80 text-[10px] font-black text-slate-600 uppercase tracking-wider whitespace-nowrap">
                    <th className="py-3 px-3 sm:px-4">Doctor ID</th>
                    <th className="py-3 px-3 sm:px-4">Doctor & Photo</th>
                    <th className="py-3.5 px-4 hidden md:table-cell">Department & Specialization</th>
                    <th className="py-3.5 px-4 hidden md:table-cell">Contact Info</th>
                    <th className="py-3.5 px-3 hidden md:table-cell">Status</th>
                    <th className="py-3.5 px-3 hidden md:table-cell">Availability</th>
                    <th className="py-3.5 px-3 text-center hidden md:table-cell">Today's Patients</th>
                    <th className="py-3 px-3 sm:px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rose-100/60 font-medium">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400 font-bold">
                        <Loader2 className="w-7 h-7 animate-spin text-[#D90B6F] mx-auto mb-2" />
                        <div>Loading Doctors Management Directory...</div>
                      </td>
                    </tr>
                  ) : paginatedDoctors.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400 font-medium">
                        No doctors match the selected search/filter criteria.
                      </td>
                    </tr>
                  ) : (
                    paginatedDoctors.map(doc => {
                      const isAvail = doc.availability === 'Available'
                      const isInConsult = doc.availability === 'In Consultation'
                      const isLeave = doc.status === 'On Leave' || doc.availability === 'On Leave'
                      return (
                        <tr key={doc.id} className="hover:bg-rose-50/40 transition-colors">
                          <td className="py-3 px-3 sm:px-4 font-mono font-bold text-[#D90B6F] whitespace-nowrap text-[11px] sm:text-xs">
                            {doc.doctor_id}
                          </td>
                          <td className="py-3 px-3 sm:px-4">
                            <div className="flex items-center gap-2 sm:gap-3">
                              <img
                                src={doc.avatar_url || 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&q=80&w=250'}
                                alt={doc.name}
                                className="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover border border-rose-200 shadow-xs shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 text-xs truncate max-w-[120px] sm:max-w-none">{doc.name}</div>
                                <div className="text-[10px] text-slate-400 truncate">{doc.qualifications}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 hidden md:table-cell">
                            <div className="font-bold text-slate-800">{doc.specialization}</div>
                            <div className="text-[11px] text-slate-500 font-medium">{doc.department}</div>
                          </td>
                          <td className="py-3.5 px-4 text-[11px] hidden md:table-cell">
                            <div className="font-mono text-slate-800 font-semibold">{doc.phone}</div>
                            <div className="text-slate-500 truncate max-w-[160px]">{doc.email}</div>
                          </td>
                          <td className="py-3.5 px-3 hidden md:table-cell">
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                              doc.status === 'Active'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : doc.status === 'On Leave'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-slate-100 text-slate-600'
                            }`}>
                              {doc.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 hidden md:table-cell">
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                              isAvail
                                ? 'bg-teal-50 text-teal-700 border border-teal-200'
                                : isInConsult
                                ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                : isLeave
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}>
                              {doc.availability}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-center hidden md:table-cell">
                            <span className="font-extrabold text-sm text-[#D90B6F] font-mono bg-rose-50 border border-rose-200/60 px-2.5 py-1 rounded-xl">
                              {doc.today_patients_count}
                            </span>
                          </td>
                          <td className="py-3 px-3 sm:px-4 text-right">
                            <button
                              onClick={() => openDoctorProfile(doc)}
                              className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-[#D90B6F] text-[#D90B6F] hover:text-white font-extrabold text-[10px] sm:text-[11px] border border-rose-200 transition-all cursor-pointer flex items-center gap-1 sm:gap-1.5 ml-auto"
                              title="View Comprehensive Doctor Monitoring Profile"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View</span>
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar */}
            <div className="p-4 bg-slate-50/80 border-t border-rose-200/80 flex items-center justify-between text-xs text-slate-500">
              <span>Showing <strong>{paginatedDoctors.length}</strong> of <strong>{filteredDoctors.length}</strong> doctors</span>
              <div className="flex items-center gap-2">
                <button
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage(p => p - 1)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 font-bold text-slate-700 disabled:opacity-40 hover:bg-slate-50"
                >
                  Previous
                </button>
                <span className="font-bold text-slate-800">Page {currentPage} of {totalPages}</span>
                <button
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage(p => p + 1)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 font-bold text-slate-700 disabled:opacity-40 hover:bg-slate-50"
                >
                  Next
                </button>
              </div>
            </div>
          </section>

        </main>
      </div>

      {/* DOCTOR MANAGEMENT / PROFILE MODAL (8 TABS) */}
      {showDoctorModal && selectedDoctor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-950/75 backdrop-blur-md overflow-y-auto font-poppins">
          <div className="bg-white rounded-3xl w-[98vw] max-w-6xl xl:max-w-7xl 2xl:max-w-[1450px] max-h-[92vh] flex flex-col shadow-2xl border border-rose-200/80 overflow-hidden text-slate-800 my-auto animate-in fade-in zoom-in-95 duration-200">
            
            {/* Modal Top Header with Signature NAAFIC Burgundy Gradient */}
            <div className="p-4 sm:p-5 lg:p-6 bg-gradient-to-r from-[#0F1F4D] via-[#1B3580] to-[#D90B6F] text-white flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-rose-900/60 shrink-0">
              
              {/* Left: Doctor Identity */}
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <img
                  src={selectedDoctor.avatar_url || 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&q=80&w=250'}
                  alt={selectedDoctor.name}
                  className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl object-cover border-2 border-rose-300 shadow-lg shadow-rose-950/40 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg sm:text-xl font-black tracking-tight text-white truncate">
                      {selectedDoctor.name}
                    </h2>
                    <span className="font-mono px-2.5 py-0.5 rounded-lg bg-[#0A1636]/80 text-rose-200 border border-rose-400/30 text-[11px] font-bold shadow-inner">
                      ID: {selectedDoctor.doctor_id}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shadow-sm ${
                      selectedDoctor.status === 'Active'
                        ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                        : 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                    }`}>
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{selectedDoctor.status}</span>
                    </span>
                  </div>
                  <p className="text-xs text-rose-200 mt-1 font-medium flex items-center gap-1.5 flex-wrap">
                    <Stethoscope className="w-3.5 h-3.5 text-rose-300 inline" />
                    <span className="font-semibold text-rose-100">{selectedDoctor.specialization}</span>
                    <span className="opacity-50">•</span>
                    <span className="text-rose-200 font-bold">{selectedDoctor.department}</span>
                  </p>
                </div>
              </div>

              {/* Center: Info Cards Distributed Evenly */}
              <div className="flex items-center gap-2.5 sm:gap-3.5 flex-wrap md:flex-nowrap justify-start md:justify-center flex-1 max-w-2xl px-1 sm:px-4">
                {/* Suite / Room */}
                <div className="bg-white/10 hover:bg-white/15 transition-all border border-white/15 rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shadow-sm min-w-[115px]">
                  <div className="w-7 h-7 rounded-xl bg-rose-500/20 border border-rose-400/30 flex items-center justify-center shrink-0">
                    <Building2 className="w-3.5 h-3.5 text-rose-300" />
                  </div>
                  <div>
                    <span className="text-[9px] font-extrabold uppercase tracking-wider text-rose-200 block leading-none">Consultation Room</span>
                    <span className="text-xs font-black text-white mt-1 block font-mono">{selectedDoctor.room_no || 'Room 101'}</span>
                  </div>
                </div>

                {/* Phone Number */}
                <div className="bg-white/10 hover:bg-white/15 transition-all border border-white/15 rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shadow-sm min-w-[145px]">
                  <div className="w-7 h-7 rounded-xl bg-rose-500/20 border border-rose-400/30 flex items-center justify-center shrink-0">
                    <Phone className="w-3.5 h-3.5 text-rose-300" />
                  </div>
                  <div>
                    <span className="text-[9px] font-extrabold uppercase tracking-wider text-rose-200 block leading-none">Doctor Phone</span>
                    <span className="text-xs font-mono font-bold text-white mt-1 block">{selectedDoctor.phone || '+252 61 000 0000'}</span>
                  </div>
                </div>

                {/* Email Address */}
                <div className="bg-white/10 hover:bg-white/15 transition-all border border-white/15 rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shadow-sm min-w-[160px]">
                  <div className="w-7 h-7 rounded-xl bg-rose-500/20 border border-rose-400/30 flex items-center justify-center shrink-0">
                    <Mail className="w-3.5 h-3.5 text-rose-300" />
                  </div>
                  <div>
                    <span className="text-[9px] font-extrabold uppercase tracking-wider text-rose-200 block leading-none">Official Email</span>
                    <span className="text-xs font-mono text-white mt-1 block truncate max-w-[140px]">{selectedDoctor.email || 'doctor@hms.com'}</span>
                  </div>
                </div>
              </div>

              {/* Right: Close Button */}
              <div className="flex items-center shrink-0 self-end md:self-center">
                <button
                  onClick={() => setShowDoctorModal(false)}
                  className="w-10 h-10 rounded-2xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer shrink-0 border border-white/15 hover:scale-105 active:scale-95 shadow-sm"
                  title="Close profile"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Doctor Statistics Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-b border-rose-200/80 bg-rose-50/40 text-center text-xs divide-x divide-y sm:divide-y-0 divide-rose-200/60 shrink-0">
              <div className="p-3.5 flex flex-col items-center justify-center">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">TODAY'S PATIENTS</span>
                <span className="text-xl font-black font-mono text-[#D90B6F] mt-0.5">{selectedDoctor.today_patients_count}</span>
              </div>
              <div className="p-3.5 flex flex-col items-center justify-center">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">CONSULTATIONS</span>
                <span className="text-xl font-black font-mono text-slate-900 mt-0.5">{selectedDoctor.total_consultations}</span>
              </div>
              <div className="p-3.5 flex flex-col items-center justify-center">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">PENDING LABS</span>
                <span className="text-xl font-black font-mono text-amber-600 mt-0.5">{selectedDoctor.pending_labs}</span>
              </div>
              <div className="p-3.5 flex flex-col items-center justify-center">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">PENDING X-RAYS</span>
                <span className="text-xl font-black font-mono text-purple-600 mt-0.5">{selectedDoctor.pending_xrays}</span>
              </div>
              <div className="p-3.5 flex flex-col items-center justify-center">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">PRESCRIPTIONS</span>
                <span className="text-xl font-black font-mono text-emerald-600 mt-0.5">{selectedDoctor.prescriptions_count}</span>
              </div>
              <div className="p-3.5 flex flex-col items-center justify-center">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">APPOINTMENTS</span>
                <span className="text-xl font-black font-mono text-[#D90B6F] mt-0.5">{selectedDoctor.appointments_count}</span>
              </div>
            </div>

            {/* 8 Tabs Navigation */}
            <div className="bg-rose-50/60 border-b border-rose-200/80 px-3 sm:px-6 py-2.5 flex items-center gap-1.5 overflow-x-auto shrink-0 scrollbar-thin">
              {[
                { id: 'overview', label: 'Overview', Icon: ClipboardList, count: null },
                { id: 'patients', label: 'Checked-In Patients', Icon: Users, count: selectedDoctorPatients.length },
                { id: 'consultations', label: 'Consultations', Icon: Stethoscope, count: selectedDoctorNotes.length },
                { id: 'schedule', label: 'Duty Schedule', Icon: Calendar, count: 'Weekly' },
                { id: 'labs', label: 'Lab Requests', Icon: FlaskConical, count: selectedDoctorLabs.length },
                { id: 'xrays', label: 'X-Ray Requests', Icon: Scan, count: selectedDoctorXrays.length },
                { id: 'prescriptions', label: 'Prescriptions', Icon: Pill, count: selectedDoctorPrescriptions.length },
                { id: 'activity', label: 'Activity Logs', Icon: FileText, count: selectedDoctorActivity.length }
              ].map(tab => {
                const TabIcon = tab.Icon
                const isActive = activeDoctorTab === tab.id
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveDoctorTab(tab.id as any)}
                    className={`px-3.5 py-2 rounded-xl text-xs transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer shrink-0 ${
                      isActive
                        ? 'bg-white text-[#D90B6F] shadow-xs border border-rose-200/90 font-black'
                        : 'text-slate-600 hover:text-[#D90B6F] hover:bg-white/60 font-semibold border border-transparent'
                    }`}
                  >
                    <TabIcon className={`w-4 h-4 ${isActive ? 'text-[#D90B6F]' : 'text-slate-500'}`} />
                    <span>{tab.label}</span>
                    {tab.count !== null && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold ${
                          isActive
                            ? 'bg-rose-100 text-[#D90B6F]'
                            : 'bg-slate-200/70 text-slate-700'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            {/* Tab Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 bg-[#F8FAFC]">
              {/* TAB 1: Overview */}
              {activeDoctorTab === 'overview' && (
                <div className="space-y-6 text-xs">
                  <div className="bg-white rounded-3xl p-6 border border-rose-200/80 shadow-xs space-y-4">
                    <div className="flex items-center gap-2 border-b border-rose-100 pb-3">
                      <Award className="w-5 h-5 text-[#D90B6F]" />
                      <h4 className="font-black text-slate-900 text-sm uppercase tracking-wider">
                        Professional Qualifications & Clinical Biography
                      </h4>
                    </div>
                    <p className="text-slate-700 leading-relaxed font-normal text-xs sm:text-sm">
                      {selectedDoctor.name} is a highly accomplished {selectedDoctor.specialization} in the {selectedDoctor.department} Department. Holding credentials in {selectedDoctor.qualifications || 'MBBS, MD, Board Certified Specialist'}, they specialize in comprehensive patient diagnostics, clinical disease management, and emergency medical interventions.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
                      <div className="p-4 bg-rose-50/40 rounded-2xl border border-rose-200/80 space-y-1 hover:border-rose-300 transition-all">
                        <span className="text-[10px] font-bold text-[#D90B6F] uppercase block tracking-wider">Consultation Suite</span>
                        <p className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5 font-mono">
                          <Building2 className="w-4 h-4 text-[#D90B6F]" />
                          {selectedDoctor.room_no}
                        </p>
                      </div>
                      <div className="p-4 bg-rose-50/40 rounded-2xl border border-rose-200/80 space-y-1 hover:border-rose-300 transition-all">
                        <span className="text-[10px] font-bold text-[#D90B6F] uppercase block tracking-wider">Current Availability</span>
                        <p className="font-extrabold text-emerald-600 text-sm flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          {selectedDoctor.availability}
                        </p>
                      </div>
                      <div className="p-4 bg-rose-50/40 rounded-2xl border border-rose-200/80 space-y-1 hover:border-rose-300 transition-all">
                        <span className="text-[10px] font-bold text-[#D90B6F] uppercase block tracking-wider">Joined Date</span>
                        <p className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-indigo-500" />
                          {selectedDoctor.joined_date}
                        </p>
                      </div>
                      <div className="p-4 bg-rose-50/40 rounded-2xl border border-rose-200/80 space-y-1 hover:border-rose-300 transition-all">
                        <span className="text-[10px] font-bold text-[#D90B6F] uppercase block tracking-wider">Doctor ID</span>
                        <p className="font-extrabold font-mono text-[#D90B6F] text-sm flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-[#D90B6F]" />
                          {selectedDoctor.doctor_id}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: Checked-In & Seen Patients (strictly doctor-scoped; excludes unchecked-in registrations) */}
              {activeDoctorTab === 'patients' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-rose-100 pb-3">
                    <div className="flex items-center gap-2">
                      <Users className="w-5 h-5 text-[#D90B6F]" />
                      <h4 className="text-sm font-black uppercase tracking-wider text-slate-800">
                        Checked-In &amp; Consulted Patients — {selectedDoctor.name}
                      </h4>
                    </div>
                    <span className="text-xs text-slate-500 font-medium">Total: {selectedDoctorPatients.length} Checked-In Records</span>
                  </div>

                  <div className="bg-white rounded-3xl border border-rose-200/80 shadow-xs overflow-hidden">
                    <div className="overflow-x-auto custom-scrollbar">
                      <table className="w-full text-left text-xs whitespace-nowrap">
                        <thead className="bg-rose-50/70 border-b border-rose-200/80 text-[10px] font-bold text-slate-600 uppercase">
                          <tr>
                            <th className="py-3 px-4">Patient ID</th>
                            <th className="py-3 px-4">Full Name</th>
                            <th className="py-3 px-4">Phone Number</th>
                            <th className="py-3 px-4">Blood Group</th>
                            <th className="py-3 px-4">Check-In Status</th>
                            <th className="py-3 px-4 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-rose-100/60">
                          {selectedDoctorPatients.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-10 text-center text-slate-400 font-medium">
                                No checked-in or consulted patients for {selectedDoctor.name} yet. Patients only appear here after Reception Check-In.
                              </td>
                            </tr>
                          ) : (
                            selectedDoctorPatients.map(p => (
                              <tr key={String(p.id)} className="hover:bg-rose-50/40 transition-colors">
                                <td className="py-3 px-4 font-mono font-bold text-[#D90B6F]">{p.patient_id}</td>
                                <td className="py-3 px-4 font-bold text-slate-900">{p.full_name}</td>
                                <td className="py-3 px-4 font-mono text-slate-600">{p.phone}</td>
                                <td className="py-3 px-4 font-bold text-rose-600">{p.blood_group}</td>
                                <td className="py-3 px-4">
                                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    {p.visit_status}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-right">
                                  <button
                                    onClick={() => {
                                      setSelectedPatientId(p.patient_id)
                                      setShowPatientModal(true)
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-[#D90B6F] text-[#D90B6F] hover:text-white font-bold text-xs cursor-pointer border border-rose-200 transition-all shadow-2xs"
                                  >
                                    View Medical Record
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: Consultations */}
              {activeDoctorTab === 'consultations' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-rose-100 pb-3">
                    <div className="flex items-center gap-2">
                      <Stethoscope className="w-5 h-5 text-[#D90B6F]" />
                      <h4 className="text-sm font-black uppercase tracking-wider text-slate-800">
                        Clinical Consultations by {selectedDoctor.name}
                      </h4>
                    </div>
                    <span className="text-xs text-slate-500">{selectedDoctorNotes.length} live consultation logs</span>
                  </div>

                  {selectedDoctorNotes.length === 0 ? (
                    <div className="bg-white rounded-3xl p-8 border border-rose-200/80 text-center text-xs text-slate-400 font-medium">
                      No clinical consultations recorded by {selectedDoctor.name} yet.
                    </div>
                  ) : (
                    <div className="space-y-3.5 text-xs">
                      {selectedDoctorNotes.map((n: any) => (
                        <div key={n.id} className="bg-white rounded-3xl p-5 border border-rose-200/80 shadow-xs space-y-2.5 hover:border-rose-300 transition-all">
                          <div className="flex items-center justify-between border-b border-rose-100 pb-2">
                            <span className="font-bold text-slate-900 text-sm">{n.diagnosis || 'Clinical Consultation'}</span>
                            <span className="text-xs font-mono text-slate-600 bg-rose-50 border border-rose-200/60 px-2.5 py-0.5 rounded-full">
                              {n.created_at ? new Date(n.created_at).toLocaleString() : 'Recorded'}
                            </span>
                          </div>
                          <p className="text-slate-700 leading-relaxed">
                            {n.clinical_notes || n.treatment_plan || 'No additional notes entered.'}
                          </p>
                          <div className="flex items-center justify-between pt-1 border-t border-rose-100 text-xs">
                            <span className="font-bold text-[#D90B6F]">
                              Patient: {n.patient_name} ({n.patient_id})
                            </span>
                            <span className="text-emerald-700 font-semibold">Recorded</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: Schedule */}
              {activeDoctorTab === 'schedule' && (
                <div className="space-y-4 text-xs">
                  <div className="flex items-center justify-between border-b border-rose-100 pb-3">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-5 h-5 text-[#D90B6F]" />
                      <h4 className="text-sm font-black uppercase tracking-wider text-slate-800">
                        Weekly Clinical Duty & Consultation Timetable
                      </h4>
                    </div>
                    <span className="text-xs text-slate-500 font-mono">Suite {selectedDoctor.room_no}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {[
                      { day: 'Monday', time: '08:00 AM - 02:00 PM', shift: 'Morning Clinic (OPD)', room: selectedDoctor.room_no },
                      { day: 'Tuesday', time: '08:00 AM - 02:00 PM', shift: 'Morning Clinic (OPD)', room: selectedDoctor.room_no },
                      { day: 'Wednesday', time: '02:00 PM - 08:00 PM', shift: 'Evening Consultations', room: selectedDoctor.room_no },
                      { day: 'Thursday', time: '08:00 AM - 04:00 PM', shift: 'Inpatient Ward Rounds & OPD', room: 'Inpatient Wing' },
                      { day: 'Friday', time: 'OFF DUTY', shift: 'Weekly Rest', room: '-' },
                      { day: 'Saturday', time: '09:00 AM - 03:00 PM', shift: 'Specialist Clinic', room: selectedDoctor.room_no },
                      { day: 'Sunday', time: '08:00 AM - 02:00 PM', shift: 'Morning Clinic (OPD)', room: selectedDoctor.room_no }
                    ].map(s => (
                      <div key={s.day} className="bg-white rounded-2xl p-4 border border-rose-200/80 shadow-xs flex items-center justify-between hover:border-rose-300 transition-all">
                        <div className="space-y-0.5">
                          <span className="font-extrabold text-slate-900 text-sm block">{s.day}</span>
                          <p className="text-[11px] text-slate-500">{s.shift}</p>
                          <span className="text-[10px] text-slate-400 block font-mono">Location: {s.room}</span>
                        </div>
                        <div className="text-right font-mono text-xs">
                          <span className={`px-2.5 py-1 rounded-full font-bold ${
                            s.time === 'OFF DUTY'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-rose-50 text-[#D90B6F] border border-rose-200/80'
                          }`}>
                            {s.time}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 5: Lab Requests */}
              {activeDoctorTab === 'labs' && (
                <div className="space-y-4 text-xs">
                  <div className="flex items-center justify-between border-b border-rose-100 pb-3">
                    <div className="flex items-center gap-2">
                      <FlaskConical className="w-5 h-5 text-amber-600" />
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-800">
                        Diagnostic Pathology &amp; Lab Tests Ordered
                      </h3>
                    </div>
                    <span className="text-xs text-slate-500">{selectedDoctorLabs.length} orders by {selectedDoctor.name}</span>
                  </div>

                  {selectedDoctorLabs.length === 0 ? (
                    <div className="bg-white rounded-3xl p-8 border border-rose-200/80 text-center text-slate-400 font-medium">
                      No laboratory requests ordered by {selectedDoctor.name} yet.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {selectedDoctorLabs.map((l: any) => (
                        <div key={l.id} className="bg-white rounded-2xl p-4 border border-rose-200/80 shadow-xs flex items-center justify-between hover:border-amber-300 transition-all">
                          <div>
                            <div className="font-extrabold text-slate-900 text-sm">{l.test_names || 'Laboratory Test'}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Patient: {l.patient_name} ({l.patient_id}) &bull; Urgency: {l.urgency || 'Normal'}
                            </div>
                          </div>
                          <span className={`px-3 py-1 rounded-full text-xs font-bold border ${
                            ['completed', 'prescribed', 'archived'].includes(String(l.status || '').toLowerCase())
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}>
                            {l.status || 'Pending'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 6: X-Ray Requests */}
              {activeDoctorTab === 'xrays' && (
                <div className="space-y-4 text-xs">
                  <div className="flex items-center justify-between border-b border-rose-100 pb-3">
                    <div className="flex items-center gap-2">
                      <Scan className="w-5 h-5 text-purple-600" />
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-800">
                        Radiology &amp; Diagnostic Scans Ordered
                      </h3>
                    </div>
                    <span className="text-xs text-slate-500">{selectedDoctorXrays.length} scans by {selectedDoctor.name}</span>
                  </div>

                  {selectedDoctorXrays.length === 0 ? (
                    <div className="bg-white rounded-3xl p-8 border border-rose-200/80 text-center text-slate-400 font-medium">
                      No radiology / X-Ray scans ordered by {selectedDoctor.name} yet.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {selectedDoctorXrays.map((x: any) => (
                        <div key={x.id} className="bg-white rounded-2xl p-4 border border-rose-200/80 shadow-xs flex items-center justify-between hover:border-purple-300 transition-all">
                          <div>
                            <div className="font-extrabold text-slate-900 text-sm">{x.scan_type || 'Imaging Scan'}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Patient: {x.patient_name} ({x.patient_id}){x.findings ? ` • Findings: ${x.findings}` : ''}
                            </div>
                          </div>
                          <span className={`px-3 py-1 rounded-full text-xs font-bold border ${
                            ['completed', 'prescribed', 'archived'].includes(String(x.status || '').toLowerCase())
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-purple-50 text-purple-700 border-purple-200'
                          }`}>
                            {x.status || 'Pending'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 7: Prescriptions */}
              {activeDoctorTab === 'prescriptions' && (
                <div className="space-y-4 text-xs">
                  <div className="flex items-center justify-between border-b border-rose-100 pb-3">
                    <div className="flex items-center gap-2">
                      <Pill className="w-5 h-5 text-emerald-600" />
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-800">
                        Prescriptions Issued by {selectedDoctor.name}
                      </h3>
                    </div>
                    <span className="text-xs text-slate-500">{selectedDoctorPrescriptions.length} live e-Prescriptions</span>
                  </div>

                  {selectedDoctorPrescriptions.length === 0 ? (
                    <div className="bg-white rounded-3xl p-8 border border-rose-200/80 text-center text-slate-400 font-medium">
                      No prescriptions issued by {selectedDoctor.name} yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {selectedDoctorPrescriptions.map((rx: any) => (
                        <div key={rx.id} className="bg-white rounded-2xl p-4 border border-rose-200/80 shadow-xs space-y-2 hover:border-emerald-300 transition-all">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-slate-900 text-sm truncate">
                              {rx.rx_number ? `${rx.rx_number} — ` : ''}{rx.medication || 'Prescription'}
                            </span>
                            <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${
                              ['completed', 'dispensed'].includes(String(rx.status || '').toLowerCase())
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}>
                              {rx.status || 'Pending'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600">{rx.dosage || rx.notes || 'As directed'}</p>
                          <p className="text-[11px] text-slate-400 font-medium">
                            Patient: {rx.patient_name} ({rx.patient_id})
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 8: Activity */}
              {activeDoctorTab === 'activity' && (
                <div className="space-y-4 text-xs">
                  <div className="flex items-center justify-between border-b border-rose-100 pb-3">
                    <div className="flex items-center gap-2">
                      <Clock className="w-5 h-5 text-[#D90B6F]" />
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-800">
                        Doctor Audit &amp; Activity Trail
                      </h3>
                    </div>
                    <span className="text-xs text-slate-500">{selectedDoctorActivity.length} live events</span>
                  </div>

                  {selectedDoctorActivity.length === 0 ? (
                    <div className="bg-white rounded-3xl p-8 border border-rose-200/80 text-center text-slate-400 font-medium">
                      No recorded clinical activity for {selectedDoctor.name} yet.
                    </div>
                  ) : (
                    <div className="relative pl-6 space-y-5 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-rose-200">
                      {selectedDoctorActivity.map(ev => (
                        <div key={ev.id} className="relative">
                          <div className={`absolute -left-6 top-1 w-4 h-4 rounded-full ${ev.color} border-2 border-white shadow-sm`}></div>
                          <div className="bg-white p-3.5 rounded-2xl border border-rose-200/80 shadow-2xs space-y-1">
                            <p className="font-bold text-slate-900">{ev.title}</p>
                            <p className="text-[11px] text-slate-600">{ev.subtitle}</p>
                            <span className="text-[11px] text-slate-400 font-mono block">
                              {ev.timestamp ? new Date(ev.timestamp).toLocaleString() : 'Live'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

            </div>

            {/* Modal Footer */}
            <div className="p-4 sm:p-5 bg-white border-t border-rose-200/80 flex items-center justify-between text-xs shrink-0">
              <div className="flex items-center gap-2 text-slate-500 font-mono text-[11px]">
                <ShieldCheck className="w-4 h-4 text-[#D90B6F]" />
                <span>Viewing Management Profile as <strong>General Admin</strong></span>
              </div>
              <button
                onClick={() => setShowDoctorModal(false)}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#D90B6F] to-[#1B3580] hover:from-[#1B3580] hover:to-[#0F1F4D] text-white font-bold text-xs cursor-pointer shadow-md shadow-rose-950/20 transition-all active:scale-95"
              >
                Close Profile
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ADD / EDIT DOCTOR MODAL */}
      {showAddEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{isEditing ? 'Edit Doctor Profile' : 'Register New Doctor'}</h3>
                <p className="text-xs text-slate-500">General Admin Staff Directory</p>
              </div>
              <button
                onClick={() => setShowAddEditModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveDoctor} className="space-y-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Doctor Full Name *</label>
                <input
                  type="text"
                  required
                  value={doctorForm.name}
                  onKeyDown={blockNumberKeyDown}
                  onChange={e => setDoctorForm({ ...doctorForm, name: sanitizeNameInput(e.target.value) })}
                  placeholder="e.g. Attending Doctor"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={doctorForm.email}
                    onChange={e => setDoctorForm({ ...doctorForm, email: e.target.value })}
                    placeholder="doctor@hms.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Phone Number</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={doctorForm.phone}
                    onKeyDown={blockLetterKeyDown}
                    onChange={e => setDoctorForm({ ...doctorForm, phone: sanitizePhoneInput(e.target.value) })}
                    placeholder="+252 61 555 0300"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Department *</label>
                  <select
                    value={doctorForm.department}
                    onChange={e => setDoctorForm({ ...doctorForm, department: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none"
                  >
                    <option value="Cardiology">Cardiology</option>
                    <option value="Pediatrics">Pediatrics</option>
                    <option value="General Surgery">General Surgery</option>
                    <option value="Neurology">Neurology</option>
                    <option value="Orthopedics">Orthopedics</option>
                    <option value="Obstetrics & Gynecology">OB/GYN</option>
                    <option value="General Medicine">General Medicine</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Specialization *</label>
                  <input
                    type="text"
                    required
                    value={doctorForm.specialization}
                    onKeyDown={blockNumberKeyDown}
                    onChange={e => setDoctorForm({ ...doctorForm, specialization: sanitizeNameInput(e.target.value) })}
                    placeholder="e.g. Consultant Cardiologist"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Consultation Room</label>
                  <input
                    type="text"
                    value={doctorForm.room_no}
                    onChange={e => setDoctorForm({ ...doctorForm, room_no: e.target.value })}
                    placeholder="Room 204"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Status</label>
                  <select
                    value={doctorForm.status}
                    onChange={e => setDoctorForm({ ...doctorForm, status: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="On Leave">On Leave</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddEditModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDoctor}
                  className="px-5 py-2.5 rounded-xl bg-[#0091EA] hover:bg-[#0077c2] text-white font-bold text-xs shadow-md shadow-[#0091EA]/25 transition-all cursor-pointer"
                >
                  {savingDoctor ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Doctor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PATIENT FULL PROFILE MODAL */}
      {showPatientModal && selectedPatientId && (
        <UnifiedPatientProfileModal
          patientId={selectedPatientId}
          onClose={() => {
            setShowPatientModal(false)
            setSelectedPatientId(null)
          }}
        />
      )}
    </>
  )
}
