'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import receptionService from '@/services/receptionService'
import inpatientService from '@/services/inpatientService'
import UnifiedPatientProfileModal from '@/components/UnifiedPatientProfileModal'
import AdminSidebar from '@/components/AdminSidebar'

export default function InpatientsPage() {
  const { isAuthenticated } = useAuth()
  const router = useRouter()
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  const [admissions, setAdmissions] = useState<any[]>([])
  const [wardData, setWardData] = useState<any>({ wards: [], stats: {}, beds: [] })
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'admissions' | 'wards'>('admissions')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null)
  const [showProfileModal, setShowProfileModal] = useState(false)

  // Direct Inpatient Admission Modal
  const [showNewAdmissionModal, setShowNewAdmissionModal] = useState(false)
  const [patientsList, setPatientsList] = useState<any[]>([])
  const [selectedPatient, setSelectedPatient] = useState('')
  const [patientName, setPatientName] = useState('')
  const [selectedWard, setSelectedWard] = useState('Medical Ward')
  const [selectedBed, setSelectedBed] = useState('')
  const [admissionReason, setAdmissionReason] = useState('')
  const [admissionDiagnosis, setAdmissionDiagnosis] = useState('')
  const [attendingDoctor, setAttendingDoctor] = useState('Attending Doctor')
  const [treatmentPlan, setTreatmentPlan] = useState('')
  const [savingAdmission, setSavingAdmission] = useState(false)

  // Inpatient Discharge Modal
  const [showDischargeModal, setShowDischargeModal] = useState(false)
  const [dischargeTarget, setDischargeTarget] = useState<any>(null)
  const [dischargeSummary, setDischargeSummary] = useState('')
  const [dischargeNotes, setDischargeNotes] = useState('')
  const [finalDiagnosis, setFinalDiagnosis] = useState('')
  const [dischargingPatient, setDischargingPatient] = useState(false)

  // Add Daily Progress Note Modal
  const [showDailyNoteModal, setShowDailyNoteModal] = useState(false)
  const [dailyNoteTarget, setDailyNoteTarget] = useState<any>(null)
  const [dailyNoteText, setDailyNoteText] = useState('')
  const [savingDailyNote, setSavingDailyNote] = useState(false)

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace('/login')
    } else {
      loadInpatientData()
    }
  }, [isAuthenticated, statusFilter])

  const loadInpatientData = async () => {
    setLoading(true)
    try {
      const [admissionsRes, wardsRes, patientsRes] = await Promise.allSettled([
        inpatientService.getAdmissions({ status: statusFilter !== 'ALL' ? statusFilter : undefined }),
        inpatientService.getWardsAndBeds(),
        receptionService.getPatients()
      ])

      if (admissionsRes.status === 'fulfilled' && Array.isArray(admissionsRes.value)) {
        setAdmissions(admissionsRes.value)
      }

      if (wardsRes.status === 'fulfilled' && wardsRes.value) {
        setWardData(wardsRes.value)
        if (wardsRes.value.wards?.length > 0) {
          const medWard = wardsRes.value.wards.find((w: any) => w.name === 'Medical Ward') || wardsRes.value.wards[0]
          setSelectedWard(medWard.name)
          const avail = medWard.beds.find((b: any) => b.status === 'AVAILABLE')
          if (avail) setSelectedBed(avail.bed_no)
        }
      }

      if (patientsRes.status === 'fulfilled' && Array.isArray(patientsRes.value)) {
        setPatientsList(patientsRes.value)
      }
    } catch (e) {
      console.error('Error loading inpatient data:', e)
    } finally {
      setLoading(false)
    }
  }

  const openProfile = (patientId?: string) => {
    if (!patientId) return
    setSelectedPatientId(patientId)
    setShowProfileModal(true)
  }

  const openDischargeModal = (admission: any) => {
    setDischargeTarget(admission)
    setFinalDiagnosis(admission.diagnosis || 'Pneumonia / Clinically Resolved')
    setDischargeSummary('Patient has completed the full IV antimicrobial course with stable vital signs, normal SpO2, and clear lung sounds. Discharged in stable condition.')
    setDischargeNotes('Continue oral medication for 5 days. Follow up in Outpatient Clinic in 2 weeks.')
    setShowDischargeModal(true)
  }

  const openDailyNoteModal = (admission: any) => {
    setDailyNoteTarget(admission)
    setDailyNoteText(admission.daily_notes || '')
    setShowDailyNoteModal(true)
  }

  const handleCreateAdmission = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedBed) {
      alert('Please select an available bed.')
      return
    }
    setSavingAdmission(true)
    try {
      const pObj = patientsList.find(p => p.patient_id === selectedPatient)
      const pId = selectedPatient || `PAT-2026-${Math.floor(1000 + Math.random() * 9000)}`
      const pName = pObj?.full_name || patientName || 'Inpatient'

      await inpatientService.createAdmission({
        patient_id: pId,
        patient_name: pName,
        ward_name: selectedWard,
        bed_no: selectedBed,
        attending_doctor: attendingDoctor,
        admission_reason: admissionReason || 'Admitted for specialized hospital care and monitoring',
        diagnosis: admissionDiagnosis || 'Inpatient Assessment',
        treatment_plan: treatmentPlan || 'IV medication protocol, continuous vitals monitoring, oxygen titration.',
        daily_notes: `Day 1: Admitted to ${selectedWard} [${selectedBed}]. Vitals stable.`,
        status: 'UNDER_TREATMENT'
      })

      setShowNewAdmissionModal(false)
      loadInpatientData()
      alert(`Patient ${pName} (${pId}) admitted to ${selectedWard} [${selectedBed}].`)
    } catch (err: any) {
      alert(`Admission failed: ${err.response?.data?.detail || err.message}`)
    } finally {
      setSavingAdmission(false)
    }
  }

  const handleDischargePatient = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!dischargeTarget) return
    setDischargingPatient(true)
    try {
      await inpatientService.dischargePatient(dischargeTarget.admission_id || dischargeTarget.id, {
        final_diagnosis: finalDiagnosis,
        discharge_summary: dischargeSummary,
        discharge_notes: dischargeNotes,
        discharged_by: 'Attending Doctor'
      })

      setShowDischargeModal(false)
      loadInpatientData()
      alert(`Patient ${dischargeTarget.patient_name} successfully discharged. Bed ${dischargeTarget.bed_no} has been released to AVAILABLE!`)
    } catch (err: any) {
      alert(`Discharge failed: ${err.response?.data?.detail || err.message}`)
    } finally {
      setDischargingPatient(false)
    }
  }

  const handleSaveDailyNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!dailyNoteTarget) return
    setSavingDailyNote(true)
    try {
      await inpatientService.updateAdmission(dailyNoteTarget.admission_id || dailyNoteTarget.id, {
        daily_notes: dailyNoteText
      })
      setShowDailyNoteModal(false)
      loadInpatientData()
      alert('Daily progress notes updated successfully.')
    } catch (err: any) {
      alert(`Failed to save note: ${err.message}`)
    } finally {
      setSavingDailyNote(false)
    }
  }

  // KPI calculations
  const currentInpatients = admissions.filter(a => a.status !== 'DISCHARGED').length
  const todayAdmissions = admissions.filter(a => a.admission_date?.includes('Today') || a.admission_date?.includes('Aug 24') || a.admission_date?.includes('Aug 25')).length
  const pendingAdmissions = admissions.filter(a => a.status === 'ADMISSION_PENDING' || a.status === 'PENDING').length
  const criticalPatients = admissions.filter(a => a.status === 'CRITICAL').length
  const todayDischarges = admissions.filter(a => a.status === 'DISCHARGED').length
  const totalBedsCount = wardData.stats?.total || 36
  const availableBedsCount = wardData.stats?.available || 28
  const occupiedBedsCount = wardData.stats?.occupied || currentInpatients

  // Filtered Admissions Table
  const filteredAdmissions = admissions.filter(a => {
    const matchesSearch = !searchQuery ||
      a.patient_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.patient_id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.admission_id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.bed_no?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.ward_name?.toLowerCase().includes(searchQuery.toLowerCase())
    return matchesSearch
  })

  const currentWardBeds = (wardData.wards || []).find((w: { name: string }) => w.name === selectedWard)?.beds || []
  const availableBedsInWard = currentWardBeds.filter((b: { status: string }) => b.status === 'AVAILABLE')

  return (
    <div className="flex h-screen w-screen bg-[#F8FAFC] text-slate-800 font-sans overflow-hidden">
      
      {/* Admin Sidebar Navigation */}
      <AdminSidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Main Workspace Content */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto custom-scrollbar">
        
        {/* Header */}
        <header className="sticky top-0 z-30 w-full border-b border-slate-200 bg-white/95 backdrop-blur-xl px-4 lg:px-8 py-3.5 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
            >
              ☰
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">Inpatient (IPD) Department</h1>
              <p className="text-xs text-slate-500 font-medium hidden sm:block">Ward, Bed Occupancy, & Inpatient Admissions</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/patients"
              className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs hover:bg-slate-200 transition-all flex items-center gap-1"
            >
              <span>👥</span>
              <span>All Patients</span>
            </Link>
            <Link
              href="/outpatients"
              className="px-3 py-1.5 rounded-xl bg-sky-50 text-[#0091EA] border border-sky-200 font-bold text-xs hover:bg-sky-100 transition-all flex items-center gap-1"
            >
              <span>🚶</span>
              <span>Outpatients</span>
            </Link>
            <button
              onClick={() => setShowNewAdmissionModal(true)}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md shadow-indigo-600/25 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span>+</span>
              <span>Admit Patient</span>
            </button>
          </div>
        </header>

      {/* Main Container */}
      <main className="flex-1 p-4 lg:p-8 max-w-7xl mx-auto w-full space-y-6">

        {/* 7 KPI Dashboard Cards */}
        <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {/* Card 1 */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm text-center">
            <span className="text-[10px] font-black text-indigo-600 uppercase tracking-wider block">CURRENT IPD</span>
            <div className="text-xl lg:text-2xl font-extrabold text-indigo-900 mt-1">{currentInpatients}</div>
            <span className="text-[10px] text-slate-400 font-medium">In hospital wards</span>
          </div>

          {/* Card 2 */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm text-center">
            <span className="text-[10px] font-black text-emerald-600 uppercase tracking-wider block">TODAY'S ADMISSIONS</span>
            <div className="text-xl lg:text-2xl font-extrabold text-emerald-600 mt-1">{todayAdmissions}</div>
            <span className="text-[10px] text-emerald-600/80 font-medium">New intake</span>
          </div>

          {/* Card 3 */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm text-center">
            <span className="text-[10px] font-black text-amber-600 uppercase tracking-wider block">PENDING ADM</span>
            <div className="text-xl lg:text-2xl font-extrabold text-amber-600 mt-1">{pendingAdmissions}</div>
            <span className="text-[10px] text-amber-600/80 font-medium">Awaiting bed</span>
          </div>

          {/* Card 4 */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm text-center">
            <span className="text-[10px] font-black text-teal-600 uppercase tracking-wider block">AVAILABLE BEDS</span>
            <div className="text-xl lg:text-2xl font-extrabold text-teal-600 mt-1">{availableBedsCount}</div>
            <span className="text-[10px] text-teal-600/80 font-medium">Ready for intake</span>
          </div>

          {/* Card 5 */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm text-center">
            <span className="text-[10px] font-black text-rose-600 uppercase tracking-wider block">OCCUPIED BEDS</span>
            <div className="text-xl lg:text-2xl font-extrabold text-rose-600 mt-1">{occupiedBedsCount}</div>
            <span className="text-[10px] text-rose-600/80 font-medium">{wardData.stats?.occupancyRate || 22}% capacity</span>
          </div>

          {/* Card 6 */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm text-center">
            <span className="text-[10px] font-black text-red-600 uppercase tracking-wider block">CRITICAL PATIENTS</span>
            <div className="text-xl lg:text-2xl font-extrabold text-red-600 mt-1">{criticalPatients}</div>
            <span className="text-[10px] text-red-600/80 font-medium">ICU monitoring</span>
          </div>

          {/* Card 7 */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm text-center">
            <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">DISCHARGES</span>
            <div className="text-xl lg:text-2xl font-extrabold text-slate-700 mt-1">{todayDischarges}</div>
            <span className="text-[10px] text-slate-400 font-medium">Beds released</span>
          </div>
        </section>

        {/* View Switcher Tabs: Inpatient List vs Visual Ward/Bed Grid */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('admissions')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'admissions'
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              <span>📋</span>
              <span>Admitted Patients List ({currentInpatients})</span>
            </button>
            <button
              onClick={() => setActiveTab('wards')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'wards'
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              <span>🛏️</span>
              <span>Visual Ward & Bed Map ({totalBedsCount} Beds)</span>
            </button>
          </div>

          {activeTab === 'admissions' && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search patient, bed, doctor..."
                className="pl-3 pr-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium w-64"
              />
            </div>
          )}
        </div>

        {/* TAB 1: Inpatients Table */}
        {activeTab === 'admissions' && (
          <div className="bg-white rounded-2xl md:rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] font-black text-slate-500 uppercase tracking-wider">
                    <th className="py-2.5 sm:py-3.5 px-2.5 sm:px-4">Admission ID</th>
                    <th className="py-2.5 sm:py-3.5 px-2 sm:px-4">Patient Name & ID</th>
                    <th className="hidden md:table-cell py-3.5 px-4">Ward & Bed Assignment</th>
                    <th className="hidden md:table-cell py-3.5 px-4">Admitting Doctor</th>
                    <th className="hidden md:table-cell py-3.5 px-4">Diagnosis & Reason</th>
                    <th className="hidden md:table-cell py-3.5 px-3">Admission Date</th>
                    <th className="hidden md:table-cell py-3.5 px-3">Status</th>
                    <th className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400 font-bold">
                        <div className="inline-block animate-spin text-xl mb-2">⏳</div>
                        <div>Loading Inpatient Admissions...</div>
                      </td>
                    </tr>
                  ) : filteredAdmissions.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400 font-medium">
                        No inpatient admission records found.
                      </td>
                    </tr>
                  ) : (
                    filteredAdmissions.map((a) => {
                      const isDischarged = a.status === 'DISCHARGED'
                      const isCritical = a.status === 'CRITICAL'
                      return (
                        <tr key={a.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 sm:py-3.5 px-2.5 sm:px-4 font-mono font-bold text-indigo-700 text-[11px] sm:text-xs">
                            {a.admission_id}
                          </td>
                          <td className="py-2.5 sm:py-3.5 px-2 sm:px-4">
                            <div className="font-bold text-slate-900 text-xs">{a.patient_name}</div>
                            <div className="text-[10px] sm:text-[11px] font-mono text-slate-500">{a.patient_id}</div>
                          </td>
                          <td className="hidden md:table-cell py-3.5 px-4">
                            <div className="font-bold text-slate-800">{a.ward_name}</div>
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono font-black text-[10px]">
                              Bed {a.bed_no}
                            </span>
                          </td>
                          <td className="hidden md:table-cell py-3.5 px-4 font-semibold text-slate-700">
                            {a.attending_doctor}
                          </td>
                          <td className="hidden md:table-cell py-3.5 px-4 max-w-[220px]">
                            <div className="font-bold text-slate-800 truncate">{a.diagnosis || 'Pneumonia'}</div>
                            <div className="text-[10px] text-slate-500 truncate">{a.admission_reason}</div>
                          </td>
                          <td className="hidden md:table-cell py-3.5 px-3 font-mono text-[11px] text-slate-600">
                            {a.admission_date || 'Aug 24, 2026'}
                          </td>
                          <td className="hidden md:table-cell py-3.5 px-3">
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                              isDischarged
                                ? 'bg-slate-100 text-slate-600'
                                : isCritical
                                ? 'bg-red-100 text-red-700 border border-red-200 animate-pulse'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}>
                              {a.status}
                            </span>
                          </td>
                          <td className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">
                            <div className="inline-flex items-center gap-1 sm:gap-1.5">
                              <button
                                onClick={() => openProfile(a.patient_id)}
                                className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0091EA] font-bold text-[10px] sm:text-[11px] border border-sky-200 transition-all cursor-pointer"
                                title="View Consolidated Medical Record"
                              >
                                Record
                              </button>

                              <button
                                onClick={() => openDailyNoteModal(a)}
                                className="hidden sm:inline-flex px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition-all cursor-pointer"
                                title="Add/Edit Daily Progress Notes"
                              >
                                Notes
                              </button>

                              {!isDischarged ? (
                                <button
                                  onClick={() => openDischargeModal(a)}
                                  className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[10px] sm:text-[11px] border border-rose-200 transition-all cursor-pointer"
                                  title="Discharge Patient and Free Bed"
                                >
                                  Discharge
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: Visual Ward & Bed Management Grid */}
        {activeTab === 'wards' && (
          <div className="space-y-6">
            {/* Status Legend Bar */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs font-semibold">
              <div className="flex items-center gap-4">
                <span className="text-slate-500 font-bold uppercase text-[10px]">Bed Status Legend:</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-emerald-500"></span>
                  <span className="text-slate-700">AVAILABLE ({availableBedsCount})</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-rose-500"></span>
                  <span className="text-slate-700">OCCUPIED ({occupiedBedsCount})</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-amber-500"></span>
                  <span className="text-slate-700">MAINTENANCE ({wardData.stats?.maintenance || 2})</span>
                </span>
              </div>
              <span className="text-slate-400 text-[11px]">
                Hospital Capacity: <strong>{totalBedsCount} Total Beds</strong>
              </span>
            </div>

            {/* Wards Container */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {wardData.wards?.map((w: any) => (
                <div key={w.name} className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm">{w.name}</h3>
                      <p className="text-[11px] text-slate-400">{w.total} Total Beds</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-teal-50 text-teal-700 border border-teal-200">
                      {w.available} Free Beds
                    </span>
                  </div>

                  {/* Bed Grid for this ward */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {w.beds.map((b: any) => {
                      const isAvail = b.status === 'AVAILABLE'
                      const isOcc = b.status === 'OCCUPIED'
                      const isMaint = b.status === 'MAINTENANCE'
                      return (
                        <div
                          key={b.bed_no}
                          className={`p-3 rounded-2xl border transition-all text-left relative ${
                            isAvail
                              ? 'bg-emerald-50/50 border-emerald-200 hover:border-emerald-400'
                              : isOcc
                              ? 'bg-rose-50/60 border-rose-200'
                              : 'bg-amber-50/50 border-amber-200'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-mono font-extrabold text-xs text-slate-900">
                              {b.bed_no}
                            </span>
                            <span className={`w-2 h-2 rounded-full ${
                              isAvail ? 'bg-emerald-500' : isOcc ? 'bg-rose-500' : 'bg-amber-500'
                            }`}></span>
                          </div>

                          <div className="text-[10px] font-bold uppercase tracking-wider mb-1">
                            {isAvail ? (
                              <span className="text-emerald-700">AVAILABLE</span>
                            ) : isOcc ? (
                              <span className="text-rose-700">OCCUPIED</span>
                            ) : (
                              <span className="text-amber-700">MAINTENANCE</span>
                            )}
                          </div>

                          {isOcc && b.patient_name ? (
                            <div className="text-[10px] space-y-0.5 pt-1 border-t border-rose-100">
                              <p className="font-bold text-slate-900 truncate">{b.patient_name}</p>
                              <p className="font-mono text-slate-500 truncate">{b.patient_id}</p>
                            </div>
                          ) : isAvail ? (
                            <div className="text-[10px] text-emerald-600/80 pt-1">
                              Ready for admission
                            </div>
                          ) : (
                            <div className="text-[10px] text-amber-600/80 pt-1">
                              Sanitizing / repair
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      </main>

      {/* New Inpatient Admission Modal */}
      {showNewAdmissionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">New Inpatient Hospital Admission</h3>
                <p className="text-xs text-slate-500">Generates Admission ID • Permanent Patient ID Preserved</p>
              </div>
              <button
                onClick={() => setShowNewAdmissionModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateAdmission} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Select Registered Patient *</label>
                <select
                  value={selectedPatient}
                  onChange={e => {
                    setSelectedPatient(e.target.value)
                    const found = patientsList.find(p => p.patient_id === e.target.value)
                    if (found) setPatientName(found.full_name)
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">-- Choose Existing Patient --</option>
                  {patientsList.map(p => (
                    <option key={p.id} value={p.patient_id}>
                      {p.patient_id} - {p.full_name} ({p.patient_type})
                    </option>
                  ))}
                </select>
              </div>

              {!selectedPatient && (
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Patient Full Name (New Admission)</label>
                  <input
                    type="text"
                    value={patientName}
                    onChange={e => setPatientName(e.target.value)}
                    placeholder="e.g. Nimco Abshir Cali"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Ward Assignment *</label>
                  <select
                    value={selectedWard}
                    onChange={e => {
                      setSelectedWard(e.target.value)
                      const ward = wardData.wards?.find((w: any) => w.name === e.target.value)
                      const avail = ward?.beds.find((b: any) => b.status === 'AVAILABLE')
                      setSelectedBed(avail ? avail.bed_no : '')
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {wardData.wards?.map((w: any) => (
                      <option key={w.name} value={w.name}>
                        {w.name} ({w.available} available)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Available Bed *</label>
                  <select
                    value={selectedBed}
                    onChange={e => setSelectedBed(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  >
                    {availableBedsInWard.length === 0 ? (
                      <option value="">No available beds in this ward</option>
                    ) : (
                      availableBedsInWard.map((b: any) => (
                        <option key={b.bed_no} value={b.bed_no}>
                          Bed {b.bed_no} ({b.bed_type || 'Standard'})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Admission Diagnosis *</label>
                  <input
                    type="text"
                    required
                    value={admissionDiagnosis}
                    onChange={e => setAdmissionDiagnosis(e.target.value)}
                    placeholder="e.g. Acute Pneumonia"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Attending Doctor</label>
                  <select
                    value={attendingDoctor}
                    onChange={e => setAttendingDoctor(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="Attending Doctor">Attending Doctor (General Medicine)</option>
                    <option value="Dr. Layla Ibrahim">Dr. Layla Ibrahim (Pediatrics)</option>
                    <option value="Dr. Omar Farooq">Dr. Omar Farooq (Surgery)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Clinical Admission Reason</label>
                <textarea
                  rows={2}
                  required
                  value={admissionReason}
                  onChange={e => setAdmissionReason(e.target.value)}
                  placeholder="Clinical reason for hospital admission..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewAdmissionModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAdmission || !selectedBed}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md shadow-indigo-600/25 transition-all cursor-pointer"
                >
                  {savingAdmission ? 'Admitting...' : 'Confirm Ward Admission'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inpatient Discharge Modal */}
      {showDischargeModal && dischargeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-50 text-rose-700 border border-rose-200">
                  Doctor Discharge Workflow
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1">
                  Discharge {dischargeTarget.patient_name}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  {dischargeTarget.admission_id} • Bed: {dischargeTarget.bed_no} ({dischargeTarget.ward_name})
                </p>
              </div>
              <button
                onClick={() => setShowDischargeModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleDischargePatient} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Final Diagnosis *</label>
                <input
                  type="text"
                  required
                  value={finalDiagnosis}
                  onChange={e => setFinalDiagnosis(e.target.value)}
                  placeholder="e.g. Acute Pneumonia - Resolved"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Treatment & Clinical Summary *</label>
                <textarea
                  rows={3}
                  required
                  value={dischargeSummary}
                  onChange={e => setDischargeSummary(e.target.value)}
                  placeholder="Summary of inpatient stay and treatment outcome..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Discharge Instructions & Follow-up</label>
                <textarea
                  rows={2}
                  value={dischargeNotes}
                  onChange={e => setDischargeNotes(e.target.value)}
                  placeholder="Home medication, dietary advice, follow-up date..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="p-3 bg-rose-50/70 border border-rose-100 rounded-2xl text-[11px] text-rose-900 leading-relaxed font-medium">
                ⚡ <strong>Automatic Bed Release:</strong> Confirming discharge will automatically update Bed <strong>{dischargeTarget.bed_no}</strong> in <strong>{dischargeTarget.ward_name}</strong> to <strong>AVAILABLE</strong> for new patients.
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowDischargeModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={dischargingPatient}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-md shadow-rose-600/25 transition-all cursor-pointer"
                >
                  {dischargingPatient ? 'Processing Discharge...' : 'Confirm Discharge & Free Bed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Daily Note Modal */}
      {showDailyNoteModal && dailyNoteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Daily Ward Progress Note</h3>
                <p className="text-xs text-slate-500">{dailyNoteTarget.patient_name} • Bed: {dailyNoteTarget.bed_no}</p>
              </div>
              <button
                onClick={() => setShowDailyNoteModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveDailyNote} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Ward Progress Notes *</label>
                <textarea
                  rows={5}
                  required
                  value={dailyNoteText}
                  onChange={e => setDailyNoteText(e.target.value)}
                  placeholder="Record patient daily observations, vital trend, response to medication, nursing notes..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowDailyNoteModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDailyNote}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md shadow-indigo-600/25 transition-all cursor-pointer"
                >
                  {savingDailyNote ? 'Saving...' : 'Save Progress Note'}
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
      </div>
    )
}
