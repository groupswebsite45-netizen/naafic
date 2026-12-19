'use client'

import React, { useState, useEffect, Suspense } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import receptionService from '@/services/receptionService'
import inpatientService from '@/services/inpatientService'
import UnifiedPatientProfileModal from '@/components/UnifiedPatientProfileModal'
import AdminSidebar from '@/components/AdminSidebar'
import AdminHeader from '@/components/AdminHeader'
import { adminCache } from '@/lib/adminCache'
import { useAdminSidebar } from '@/lib/adminSidebarContext'
import {
  validatePatientName,
  validateAge,
  validatePhone,
  validateNonNumericText,
  blockNumberKeyDown,
  sanitizeNameInput,
  blockLetterKeyDown,
  sanitizePhoneInput,
  blockNonIntegerKeyDown,
  sanitizeIntegerInput
} from '@/lib/validation'
import {
  Users,
  UserCheck,
  Bed,
  Activity,
  Search,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Calendar,
  ArrowRight,
  ShieldCheck,
  Eye,
  HeartPulse,
  UserPlus
} from 'lucide-react'

interface PatientsDirectoryProps {
  isInsideAdminLayout?: boolean
}

export function PatientsDirectoryContent({ isInsideAdminLayout = false }: PatientsDirectoryProps) {
  const { user, isAuthenticated, logout } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()
  const adminSidebar = useAdminSidebar()

  const initialType = searchParams?.get('type') || 'ALL'
  const initialSearch = searchParams?.get('search') || ''
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [patients, setPatients] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [filterType, setFilterType] = useState(initialType) // ALL, OUTPATIENT, INPATIENT, ACTIVE, DISCHARGED
  const [searchQuery, setSearchQuery] = useState(initialSearch)

  useEffect(() => {
    const queryType = searchParams?.get('type')
    if (queryType && queryType !== filterType) {
      setFilterType(queryType)
    }
    const q = searchParams?.get('search')
    if (q !== null && q !== undefined) {
      setSearchQuery(q)
    }
  }, [searchParams])
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null)
  const [showProfileModal, setShowProfileModal] = useState(false)

  // New Patient Registration Modal
  const [showNewPatientModal, setShowNewPatientModal] = useState(false)
  const [newPatientForm, setNewPatientForm] = useState({
    full_name: '',
    phone: '',
    blood_group: 'Unknown',
    age: '',
    age_unit: 'Years' as 'Years' | 'Months' | 'Days',
    gender: 'Male',
    address: '',
    assigned_doctor: 'General Physician',
    patient_type: 'OUTPATIENT',
    allergies: '',
    medical_history: ''
  })
  const [savingPatient, setSavingPatient] = useState(false)

  // Quick Inpatient Admission Modal
  const [showAdmitModal, setShowAdmitModal] = useState(false)
  const [admitPatientTarget, setAdmitPatientTarget] = useState<any>(null)
  const [wardList, setWardList] = useState<any[]>([])
  const [selectedWard, setSelectedWard] = useState('Medical Ward')
  const [selectedBed, setSelectedBed] = useState('')
  const [admissionReason, setAdmissionReason] = useState('')
  const [admissionDiagnosis, setAdmissionDiagnosis] = useState('')
  const [admittingDoctor, setAdmittingDoctor] = useState('General Physician')
  const [savingAdmission, setSavingAdmission] = useState(false)

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace('/login')
    } else {
      loadPatients()
      loadWards()
    }
  }, [isAuthenticated, filterType])

  const loadPatients = async () => {
    if (!searchQuery.trim()) {
      const cached = adminCache.getAny<any[]>('admin_patients_' + filterType)
      if (cached && Array.isArray(cached) && cached.length > 0) {
        setPatients(cached)
      } else {
        setLoading(true)
      }
    } else {
      setLoading(true)
    }

    try {
      const data = await receptionService.getPatients({
        type: filterType,
        search: searchQuery
      })
      if (Array.isArray(data)) {
        setPatients(data)
        if (!searchQuery.trim()) {
          adminCache.set('admin_patients_' + filterType, data)
        }
      }
    } catch (err) {
      console.error('Error fetching patients:', err)
    } finally {
      setLoading(false)
    }
  }

  const getWardAvailableBeds = (ward: any) => {
    if (!ward) return []
    if (Array.isArray(ward.beds)) {
      return ward.beds.filter((b: any) => b.status === 'AVAILABLE')
    }
    if (Array.isArray(ward.rooms)) {
      return ward.rooms
        .flatMap((r: any) => (Array.isArray(r.beds) ? r.beds : []))
        .filter((b: any) => b.status === 'AVAILABLE')
    }
    return []
  }

  const loadWards = async () => {
    try {
      const wardData = await inpatientService.getWardsAndBeds()
      if (wardData && Array.isArray(wardData.wards)) {
        setWardList(wardData.wards)
        const medWard = wardData.wards.find((w: any) => w.name === 'Medical Ward') || wardData.wards[0]
        if (medWard) {
          setSelectedWard(medWard.name)
          const avail = getWardAvailableBeds(medWard)
          if (avail.length > 0) setSelectedBed(avail[0].bed_no)
        }
      }
    } catch (e) {
      console.warn('Wards load warning:', e)
    }
  }

  const handleSavePatient = async (e: React.FormEvent) => {
    e.preventDefault()
    const nameRes = validatePatientName(newPatientForm.full_name)
    if (!nameRes.valid) {
      alert(nameRes.error || 'Please enter a valid patient full name (letters only).')
      return
    }
    const phoneRes = validatePhone(newPatientForm.phone, true)
    if (!phoneRes.valid) {
      alert(phoneRes.error || 'Please enter a valid Somali phone number.')
      return
    }
    const ageRes = validateAge(newPatientForm.age, newPatientForm.age_unit)
    if (!ageRes.valid) {
      alert(ageRes.error || 'Please enter a valid age (for infants under 1 year, choose Months or Days).')
      return
    }
    if (newPatientForm.assigned_doctor && newPatientForm.assigned_doctor.trim() !== '') {
      const docRes = validatePatientName(newPatientForm.assigned_doctor, 'Assigned doctor name')
      if (!docRes.valid) {
        alert(docRes.error || 'Assigned doctor name cannot contain numbers.')
        return
      }
    }
    setSavingPatient(true)
    try {
      await receptionService.createPatient({
        ...newPatientForm,
        full_name: nameRes.value,
        phone: phoneRes.value,
        age: ageRes.value
      })
      setShowNewPatientModal(false)
      setNewPatientForm({
        full_name: '',
        phone: '',
        blood_group: 'Unknown',
        age: '',
        age_unit: 'Years',
        gender: 'Male',
        address: '',
        assigned_doctor: 'General Physician',
        patient_type: 'OUTPATIENT',
        allergies: '',
        medical_history: ''
      })
      loadPatients()
    } catch (err: any) {
      if (err?.response?.status === 409 && err?.response?.data?.isDuplicate) {
        const existing = err.response.data.existingPatient
        alert(`⚠️ DUPLICATE PATIENT DETECTED\n\nThis patient has already been registered in the system!\n\nExisting Patient File:\n• Name: ${existing?.full_name || newPatientForm.full_name}\n• Patient ID: #${existing?.patient_id || existing?.id}\n• Phone: ${existing?.phone || 'N/A'}\n• Demographics: ${existing?.age ? `${existing.age} yrs` : 'N/A'}, ${existing?.gender || 'N/A'}\n• Registered: ${existing?.created_at ? new Date(existing.created_at).toLocaleDateString() : 'Active'}\n\nPlease search for #${existing?.patient_id} in the directory to view their complete profile.`)
        if (existing?.patient_id) {
          setSearchQuery(existing.patient_id)
        }
        return
      }
      alert(err?.response?.data?.detail || err.message || 'Error registering new patient')
    } finally {
      setSavingPatient(false)
    }
  }

  const handleOpenAdmitModal = (pat: any) => {
    setAdmitPatientTarget(pat)
    setAdmissionDiagnosis(pat.diagnosis || '')
    setShowAdmitModal(true)
  }

  const handleConfirmAdmission = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!admitPatientTarget) return
    if (admissionDiagnosis && admissionDiagnosis.trim() !== '') {
      const diagRes = validateNonNumericText(admissionDiagnosis, 'Diagnosis', 2, 200, false)
      if (!diagRes.valid) {
        alert(diagRes.error || 'Diagnosis must contain valid text.')
        return
      }
    }
    if (admissionReason && admissionReason.trim() !== '') {
      const reasonRes = validateNonNumericText(admissionReason, 'Admission reason', 2, 400, false)
      if (!reasonRes.valid) {
        alert(reasonRes.error || 'Admission reason must contain valid text.')
        return
      }
    }
    setSavingAdmission(true)
    try {
      await inpatientService.createAdmission({
        patient_id: admitPatientTarget.patient_id || admitPatientTarget.id,
        patient_name: admitPatientTarget.full_name,
        ward_name: selectedWard,
        bed_no: selectedBed,
        diagnosis: admissionDiagnosis,
        admission_reason: admissionReason,
        attending_doctor: admittingDoctor
      })
      setShowAdmitModal(false)
      setAdmitPatientTarget(null)
      setAdmissionReason('')
      setAdmissionDiagnosis('')
      loadPatients()
      loadWards()
    } catch (err: any) {
      alert(err.message || 'Error admitting patient to ward')
    } finally {
      setSavingAdmission(false)
    }
  }

  // Filter & Search Logic
  const safePatients = Array.isArray(patients) ? patients : []
  const filteredPatients = safePatients.filter(p => {
    if (!p) return false
    const matchesSearch = !searchQuery.trim() ||
      (p.full_name && p.full_name.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.patient_id && p.patient_id.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.phone && p.phone.includes(searchQuery))

    if (!matchesSearch) return false

    if (filterType === 'OUTPATIENT') return (p.patient_type || 'OUTPATIENT').toUpperCase() === 'OUTPATIENT'
    if (filterType === 'INPATIENT') return (p.patient_type || '').toUpperCase() === 'INPATIENT'
    if (filterType === 'ACTIVE') return p.care_status === 'Active' || p.care_status === 'Admitted'
    if (filterType === 'DISCHARGED') return p.care_status === 'Discharged'

    return true
  })

  const totalPatients = safePatients.length
  const totalOutpatients = safePatients.filter(p => (p.patient_type || 'OUTPATIENT').toUpperCase() === 'OUTPATIENT').length
  const totalInpatients = safePatients.filter(p => p.patient_type === 'INPATIENT').length
  const totalActiveCare = safePatients.filter(p => p.care_status === 'Active' || p.care_status === 'Admitted').length

  const content = (
    <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto custom-scrollbar bg-slate-50">
      {/* Navigation Header */}
      {isInsideAdminLayout ? (
        <AdminHeader
          title="Central Patient Master Directory"
          subtitle="Unified Master Records • One Permanent Patient ID • Electronic Health Records"
          badgeText="PATIENTS DIRECTORY"
        />
      ) : (
        <header className="sticky top-0 z-30 w-full border-b px-3 sm:px-4 lg:px-8 py-2.5 sm:py-3.5 flex items-center justify-between shadow-md border-slate-200 bg-white/95 backdrop-blur-xl text-slate-900">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open Navigation"
              className="lg:hidden p-2 rounded-xl font-bold text-xs shrink-0 border bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base lg:text-lg font-bold tracking-tight leading-tight truncate text-slate-900">
                Central Patient Directory
              </h1>
              <p className="text-[11px] sm:text-xs font-medium hidden sm:block truncate text-slate-500">
                Unified Master Records • One Permanent Patient ID
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              onClick={() => setFilterType('ALL')}
              className={`hidden md:flex px-3 py-1.5 rounded-xl border font-bold text-xs transition-all items-center gap-1 cursor-pointer ${filterType === 'ALL'
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
            >
              <span>All ({totalPatients})</span>
            </button>

            <button
              onClick={() => setShowNewPatientModal(true)}
              className="px-3.5 sm:px-4 py-2 rounded-xl bg-gradient-to-r from-[#D90B6F] to-[#FF1E8A] hover:brightness-110 text-white font-bold text-xs shadow-md shadow-[#D90B6F]/20 flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer shrink-0"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Register Patient</span>
              <span className="sm:hidden">Register</span>
            </button>
          </div>
        </header>
      )}

      {/* Main Container */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-[1750px] mx-auto w-full">
        {/* KPI Strip with Signature Dashboard Gradient Theme */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
          {/* 1. Total Directory */}
          <div
            onClick={() => setFilterType('ALL')}
            className={`relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border transition-all duration-200 cursor-pointer group flex flex-col justify-between min-h-[140px] text-white shadow-lg shadow-rose-950/20 hover:scale-[1.01] ${
              filterType === 'ALL'
                ? 'border-rose-300 ring-2 ring-rose-300/50'
                : 'border-rose-400/40 hover:border-rose-300'
            }`}
          >
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="100" height="50" viewBox="0 0 100 50" fill="none">
                <rect x="55" y="25" width="8" height="25" rx="2" fill="white" />
                <rect x="67" y="15" width="8" height="35" rx="2" fill="white" />
                <rect x="79" y="8" width="8" height="42" rx="2" fill="white" />
                <rect x="91" y="0" width="8" height="50" rx="2" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">TOTAL DIRECTORY</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Users className="w-4 h-4 text-white" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{totalPatients}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2.5 z-10">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span className="w-1.5 h-1.5 rounded-full bg-[#E11D48] animate-pulse"></span>
                <span>Master Permanent Files</span>
              </span>
            </div>
          </div>

          {/* 2. Outpatients (OPD) */}
          <div
            onClick={() => setFilterType('OUTPATIENT')}
            className={`relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border transition-all duration-200 cursor-pointer group flex flex-col justify-between min-h-[140px] text-white shadow-lg shadow-rose-950/20 hover:scale-[1.01] ${
              filterType === 'OUTPATIENT'
                ? 'border-rose-300 ring-2 ring-rose-300/50'
                : 'border-rose-400/40 hover:border-rose-300'
            }`}
          >
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="100" height="50" viewBox="0 0 100 50" fill="none">
                <path d="M0 45 C 30 20, 60 55, 90 25 C 105 10, 115 15, 120 10 L 120 60 L 0 60 Z" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">OUTPATIENTS (OPD)</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <UserCheck className="w-4 h-4 text-white" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{totalOutpatients}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2.5 z-10">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span>Walk-in & Clinic Consults</span>
              </span>
            </div>
          </div>

          {/* 3. Inpatients (IPD) */}
          <div
            onClick={() => setFilterType('INPATIENT')}
            className={`relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border transition-all duration-200 cursor-pointer group flex flex-col justify-between min-h-[140px] text-white shadow-lg shadow-rose-950/20 hover:scale-[1.01] ${
              filterType === 'INPATIENT'
                ? 'border-rose-300 ring-2 ring-rose-300/50'
                : 'border-rose-400/40 hover:border-rose-300'
            }`}
          >
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="100" height="50" viewBox="0 0 100 50" fill="none">
                <rect x="55" y="30" width="8" height="20" rx="2" fill="white" />
                <rect x="67" y="20" width="8" height="30" rx="2" fill="white" />
                <rect x="79" y="10" width="8" height="40" rx="2" fill="white" />
                <rect x="91" y="2" width="8" height="48" rx="2" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">INPATIENTS (IPD)</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Bed className="w-4 h-4 text-white" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{totalInpatients}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2.5 z-10">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-300"></span>
                <span>Currently Admitted</span>
              </span>
            </div>
          </div>

          {/* 4. Active Care Episodes */}
          <div
            onClick={() => setFilterType('ACTIVE')}
            className={`relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border transition-all duration-200 cursor-pointer group flex flex-col justify-between min-h-[140px] text-white shadow-lg shadow-rose-950/20 hover:scale-[1.01] ${
              filterType === 'ACTIVE'
                ? 'border-rose-300 ring-2 ring-rose-300/50'
                : 'border-rose-400/40 hover:border-rose-300'
            }`}
          >
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="100" height="50" viewBox="0 0 100 50" fill="none">
                <path d="M0 45 C 30 20, 60 55, 90 25 C 105 10, 115 15, 120 10 L 120 60 L 0 60 Z" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">ACTIVE CARE</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <HeartPulse className="w-4 h-4 text-emerald-300" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{totalActiveCare}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2.5 z-10">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                <span>Under Immediate Care</span>
              </span>
            </div>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="bg-white p-3.5 sm:p-4.5 rounded-2xl border border-rose-200/80 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <input
              type="text"
              placeholder="Search by name, phone, Patient ID..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-[#D90B6F] focus:ring-2 focus:ring-[#D90B6F]/20 focus:bg-white text-slate-900 transition-all"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            {[
              { label: 'All', val: 'ALL', count: totalPatients },
              { label: 'Outpatients', val: 'OUTPATIENT', count: totalOutpatients },
              { label: 'Inpatients', val: 'INPATIENT', count: totalInpatients },
              { label: 'Active Care', val: 'ACTIVE', count: totalActiveCare },
              { label: 'Discharged', val: 'DISCHARGED', count: safePatients.filter(p => p.care_status === 'Discharged').length }
            ].map(tab => (
              <button
                key={tab.val}
                onClick={() => setFilterType(tab.val)}
                className={`px-3.5 py-2 rounded-xl font-bold text-xs whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${filterType === tab.val
                    ? 'bg-gradient-to-r from-[#E11D48] to-[#BE185D] text-white font-extrabold shadow-md shadow-rose-950/20'
                    : 'bg-rose-50/60 hover:bg-rose-100/80 text-slate-800 border border-rose-200/60'
                  }`}
              >
                <span>{tab.label}</span>
                <span className={`px-1.5 py-0.2 text-[10px] font-black rounded-full ${
                  filterType === tab.val ? 'bg-white/20 text-white' : 'bg-rose-200/60 text-rose-900'
                }`}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Patients Table Container */}
        <div className="bg-white rounded-2xl border border-rose-200/80 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-rose-100/80 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">Showing {filteredPatients.length} Patient Records</span>
            {loading && <span className="text-xs font-semibold text-[#D90B6F] animate-pulse">Syncing directory...</span>}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-rose-50/70 border-b border-rose-200/80 text-[10.5px] font-extrabold text-slate-700 uppercase tracking-wider">
                  <th className="py-3 px-4">Permanent ID</th>
                  <th className="py-3 px-4">Patient Name & Demographics</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Current Ward / Location</th>
                  <th className="py-3 px-4">Assigned Doctor</th>
                  <th className="py-3 px-4">Care Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
                {filteredPatients.map(pat => {
                  const pid = pat.patient_id || pat.patientId || `NH-${pat.id}`
                  const isAdmitted = (pat.patient_type || '').toUpperCase() === 'INPATIENT'
                  return (
                    <tr key={pat.id} className="hover:bg-rose-50/30 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-[#D90B6F]">
                        {pid}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{pat.full_name || pat.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {(pat as any).age_display || (pat.age === 0 ? '< 1 Year' : pat.age ? `${pat.age} yrs` : 'N/A')} • {pat.gender || 'Unknown'} • {pat.phone || '+252 61 555 0000'}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wide uppercase ${isAdmitted ? 'bg-purple-100 text-purple-800 border border-purple-200' : 'bg-rose-100/80 text-[#D90B6F] border border-rose-200'
                          }`}>
                          {pat.patient_type || 'OUTPATIENT'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {isAdmitted ? (
                          <div className="font-bold text-purple-950">
                            {pat.active_admission?.ward_name || pat.assigned_ward || 'Inpatient Ward'}
                            <span className="text-[10.5px] font-semibold text-purple-700 block">
                              Bed {pat.active_admission?.bed_no || pat.assigned_bed || 'Allocated'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-500 text-[11px]">OPD Consultation Area</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-800">{pat.assigned_doctor || 'General Physician'}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${pat.care_status === 'Admitted'
                            ? 'bg-purple-100 text-purple-800'
                            : pat.care_status === 'Discharged'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${pat.care_status === 'Admitted' ? 'bg-purple-600' : pat.care_status === 'Discharged' ? 'bg-slate-400' : 'bg-emerald-600'
                            }`} />
                          {pat.care_status || 'Active'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Quick Admit Button only for clinical staff (hidden for Admin view-only oversight) */}
                          {!isInsideAdminLayout && !['ADMIN', 'SUPER_ADMIN'].includes(String(user?.role || '').toUpperCase()) && !isAdmitted && (
                            <button
                              onClick={() => handleOpenAdmitModal(pat)}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-[#D90B6F] border border-rose-200 font-bold text-[11px] transition-colors cursor-pointer flex items-center gap-1"
                              title="Admit to Inpatient Ward"
                            >
                              <Bed className="w-3.5 h-3.5 text-[#D90B6F]" />
                              <span>Admit</span>
                            </button>
                          )}

                          {/* Unified 360 Profile Trigger */}
                          <button
                            onClick={() => {
                              setSelectedPatientId(pid)
                              setShowProfileModal(true)
                            }}
                            className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#D90B6F] to-[#FF1E8A] hover:brightness-110 text-white font-bold text-xs shadow-xs transition-all cursor-pointer flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5 text-white" />
                            <span>View 360° Profile</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}

                {filteredPatients.length === 0 && !loading && (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400 font-semibold">
                      No matching patient records found in master directory.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* MODAL 1: Register New Patient */}
      {showNewPatientModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Register Permanent Patient</h3>
                <p className="text-xs text-slate-400">Issues a single lifelong ID for OPD and IPD care</p>
              </div>
              <button
                onClick={() => setShowNewPatientModal(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSavePatient} className="space-y-3.5 text-xs font-semibold text-slate-700">
              <div>
                <label className="block mb-1">Full Legal Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sahra Ahmed Mohamed"
                  value={newPatientForm.full_name}
                  onKeyDown={blockNumberKeyDown}
                  onChange={e => setNewPatientForm({ ...newPatientForm, full_name: sanitizeNameInput(e.target.value) })}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00875A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1">Somali Phone Number *</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    required
                    placeholder="+252 61 555 1234"
                    value={newPatientForm.phone}
                    onKeyDown={blockLetterKeyDown}
                    onChange={e => setNewPatientForm({ ...newPatientForm, phone: sanitizePhoneInput(e.target.value) })}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00875A]"
                  />
                </div>
                <div>
                  <label className="block mb-1">Age * <span className="text-[10px] font-normal text-slate-400">(Infant &lt; 1yr: Months/Days)</span></label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      inputMode="numeric"
                      required
                      min={newPatientForm.age_unit === 'Months' ? 1 : 0}
                      max={newPatientForm.age_unit === 'Months' ? 23 : newPatientForm.age_unit === 'Days' ? 30 : 130}
                      placeholder={newPatientForm.age_unit === 'Months' ? '6' : newPatientForm.age_unit === 'Days' ? '10' : '28'}
                      value={newPatientForm.age}
                      onKeyDown={blockNonIntegerKeyDown}
                      onChange={e => {
                        const maxAge = newPatientForm.age_unit === 'Months' ? 23 : newPatientForm.age_unit === 'Days' ? 30 : 130
                        setNewPatientForm({ ...newPatientForm, age: sanitizeIntegerInput(e.target.value, maxAge, true) })
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00875A]"
                    />
                    <select
                      value={newPatientForm.age_unit}
                      onChange={e => setNewPatientForm({ ...newPatientForm, age_unit: e.target.value as 'Years' | 'Months' | 'Days', age: '' })}
                      className="px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs text-slate-800 focus:outline-none cursor-pointer shrink-0"
                    >
                      <option value="Years">Years</option>
                      <option value="Months">Months</option>
                      <option value="Days">Days</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1">Gender</label>
                  <select
                    value={newPatientForm.gender}
                    onChange={e => setNewPatientForm({ ...newPatientForm, gender: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00875A]"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block mb-1">Blood Group</label>
                  <select
                    value={newPatientForm.blood_group}
                    onChange={e => setNewPatientForm({ ...newPatientForm, blood_group: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00875A]"
                  >
                    <option value="Unknown">Unknown</option>
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block mb-1">Primary Assigned Doctor</label>
                <input
                  type="text"
                  value={newPatientForm.assigned_doctor}
                  onKeyDown={blockNumberKeyDown}
                  onChange={e => setNewPatientForm({ ...newPatientForm, assigned_doctor: sanitizeNameInput(e.target.value) })}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00875A]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewPatientModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-bold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPatient}
                  className="px-5 py-2 rounded-xl bg-[#00875A] hover:bg-[#007A55] text-white font-bold shadow-md shadow-[#00875A]/20 transition-all disabled:opacity-50"
                >
                  {savingPatient ? 'Saving...' : 'Register Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Quick Admission to Inpatient Ward */}
      {showAdmitModal && admitPatientTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Admit Patient to Ward</h3>
                <p className="text-xs text-slate-400">
                  {admitPatientTarget.full_name} ({admitPatientTarget.patient_id})
                </p>
              </div>
              <button
                onClick={() => setShowAdmitModal(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmAdmission} className="space-y-3.5 text-xs font-semibold text-slate-700">
              <div>
                <label className="block mb-1">Select Target Ward *</label>
                <select
                  value={selectedWard}
                  onChange={e => {
                    setSelectedWard(e.target.value)
                    const ward = wardList.find((w: any) => w.name === e.target.value)
                    if (ward) {
                      const avail = getWardAvailableBeds(ward)
                      if (avail.length > 0) setSelectedBed(avail[0].bed_no)
                    }
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {wardList.map((w: any) => (
                    <option key={w.id || w.name} value={w.name}>
                      {w.name} ({w.type || w.department || 'Ward'}) — {w.available_beds ?? getWardAvailableBeds(w).length} beds free
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block mb-1">Select Bed Number *</label>
                <select
                  value={selectedBed}
                  onChange={e => setSelectedBed(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {getWardAvailableBeds(wardList.find((w: any) => w.name === selectedWard)).map((b: any) => (
                    <option key={b.id || b.bed_no} value={b.bed_no}>
                      Bed {b.bed_no} (Available)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block mb-1">Admission Diagnosis</label>
                <input
                  type="text"
                  placeholder="e.g. Acute Appendicitis / Severe Pneumonia"
                  value={admissionDiagnosis}
                  onChange={e => setAdmissionDiagnosis(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block mb-1">Reason for Inpatient Admission</label>
                <textarea
                  rows={2}
                  placeholder="Clinical indication for hospital admission..."
                  value={admissionReason}
                  onChange={e => setAdmissionReason(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAdmitModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-bold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAdmission}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-md shadow-indigo-600/20 transition-all disabled:opacity-50"
                >
                  {savingAdmission ? 'Admitting...' : 'Confirm Admission'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Unified Patient Profile Modal */}
      {showProfileModal && selectedPatientId && (
        <UnifiedPatientProfileModal
          patientId={selectedPatientId}
          onClose={() => {
            setShowProfileModal(false)
            setSelectedPatientId(null)
          }}
        />
      )}
    </div>
  )

  if (isInsideAdminLayout) {
    return content
  }

  return (
    <div className="flex h-screen w-screen bg-[#F8FAFC] text-slate-800 font-sans overflow-hidden">
      {/* Admin Sidebar Navigation */}
      <AdminSidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />
      {content}
    </div>
  )
}

export default function PatientsDirectory({ isInsideAdminLayout = false }: PatientsDirectoryProps) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-8 font-bold text-slate-500">Loading Directory...</div>}>
      <PatientsDirectoryContent isInsideAdminLayout={isInsideAdminLayout} />
    </Suspense>
  )
}
