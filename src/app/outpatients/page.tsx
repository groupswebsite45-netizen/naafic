'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import receptionService from '@/services/receptionService'
import inpatientService from '@/services/inpatientService'
import UnifiedPatientProfileModal from '@/components/UnifiedPatientProfileModal'
import AdminSidebar from '@/components/AdminSidebar'

export default function OutpatientsPage() {
  const { isAuthenticated } = useAuth()
  const router = useRouter()
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  const [visits, setVisits] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null)
  const [showProfileModal, setShowProfileModal] = useState(false)

  // New Outpatient Visit Registration Modal
  const [showNewVisitModal, setShowNewVisitModal] = useState(false)
  const [patientsList, setPatientsList] = useState<any[]>([])
  const [selectedPatient, setSelectedPatient] = useState('')
  const [patientName, setPatientName] = useState('')
  const [doctorName, setDoctorName] = useState('General OPD')
  const [department, setDepartment] = useState('General Medicine')
  const [chiefComplaint, setChiefComplaint] = useState('')
  const [vitals, setVitals] = useState({ bp: '120/80', temp: '36.8', pulse: '74', spo2: '98%' })
  const [savingVisit, setSavingVisit] = useState(false)

  // Outpatient to Inpatient Conversion Modal
  const [showAdmitModal, setShowAdmitModal] = useState(false)
  const [admitTarget, setAdmitTarget] = useState<any>(null)
  const [wardList, setWardList] = useState<any[]>([])
  const [selectedWard, setSelectedWard] = useState('Medical Ward')
  const [selectedBed, setSelectedBed] = useState('')
  const [admissionReason, setAdmissionReason] = useState('')
  const [admissionDiagnosis, setAdmissionDiagnosis] = useState('')
  const [savingAdmission, setSavingAdmission] = useState(false)

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace('/login')
    } else {
      loadOutpatientData()
      loadWards()
    }
  }, [isAuthenticated, statusFilter])

  const loadOutpatientData = async () => {
    setLoading(true)
    try {
      const [queueRes, patientsRes] = await Promise.allSettled([
        receptionService.getQueueVisits(),
        receptionService.getPatients({ type: 'OUTPATIENT' })
      ])

      if (queueRes.status === 'fulfilled' && Array.isArray(queueRes.value)) {
        setVisits(queueRes.value)
      }

      if (patientsRes.status === 'fulfilled' && Array.isArray(patientsRes.value)) {
        setPatientsList(patientsRes.value)
      }
    } catch (e) {
      console.error('Error loading outpatient data:', e)
    } finally {
      setLoading(false)
    }
  }

  const loadWards = async () => {
    try {
      const wardData = await inpatientService.getWardsAndBeds()
      if (wardData && wardData.wards) {
        setWardList(wardData.wards)
        const medWard = wardData.wards.find((w: any) => w.name === 'Medical Ward') || wardData.wards[0]
        if (medWard) {
          setSelectedWard(medWard.name)
          const avail = medWard.beds.find((b: any) => b.status === 'AVAILABLE')
          if (avail) setSelectedBed(avail.bed_no)
        }
      }
    } catch (e) {
      console.warn('Wards load warning:', e)
    }
  }

  const openProfile = (patientId?: string) => {
    if (!patientId) return
    setSelectedPatientId(patientId)
    setShowProfileModal(true)
  }

  const openAdmitModal = (visit: any) => {
    setAdmitTarget(visit)
    setAdmissionDiagnosis(visit.chief_complaint || 'Outpatient Consultation Assessment')
    setAdmissionReason('Doctor determined hospital admission and ward care is required.')
    setShowAdmitModal(true)
  }

  const handleCreateVisit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingVisit(true)
    try {
      const pObj = patientsList.find(p => p.patient_id === selectedPatient)
      const pId = selectedPatient || `PAT-2026-${Math.floor(1000 + Math.random() * 9000)}`
      const pName = pObj?.full_name || patientName || 'Outpatient'

      await receptionService.createQueueVisit({
        patient_id: pId,
        patient_name: pName,
        doctor_name: doctorName,
        department,
        chief_complaint: chiefComplaint,
        bp: vitals.bp,
        temperature: vitals.temp,
        pulse: vitals.pulse,
        spo2: vitals.spo2,
        patient_type: 'OUTPATIENT',
        status: 'Waiting'
      })

      setShowNewVisitModal(false)
      setChiefComplaint('')
      loadOutpatientData()
    } catch (err: any) {
      alert(`Error creating visit: ${err.message}`)
    } finally {
      setSavingVisit(false)
    }
  }

  const handleConvertAdmission = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!admitTarget || !selectedBed) {
      alert('Please select an available bed.')
      return
    }
    setSavingAdmission(true)
    try {
      await inpatientService.createAdmission({
        patient_id: admitTarget.patient_id || 'PAT-2026-000124',
        patient_name: admitTarget.patient_name,
        visit_id: admitTarget.visit_id || admitTarget.token_no,
        ward_name: selectedWard,
        bed_no: selectedBed,
        attending_doctor: admitTarget.doctor_name || 'General OPD',
        admission_reason: admissionReason,
        diagnosis: admissionDiagnosis,
        treatment_plan: 'Inpatient observation and prescribed IV protocol.',
        daily_notes: `Transferred from outpatient visit ${admitTarget.token_no} to ${selectedWard} [${selectedBed}].`
      })

      // Update visit status to Admitted
      if (admitTarget.id) {
        await receptionService.updateQueueStatus(admitTarget.id, 'Admitted')
      }

      setShowAdmitModal(false)
      loadOutpatientData()
      loadWards()
      alert(`Patient ${admitTarget.patient_name} successfully admitted to ${selectedWard} [${selectedBed}].`)
    } catch (err: any) {
      alert(`Admission conversion error: ${err.response?.data?.detail || err.message}`)
    } finally {
      setSavingAdmission(false)
    }
  }

  // Filtered visits
  const filteredVisits = visits.filter(v => {
    const matchesStatus = statusFilter === 'ALL' || v.status?.toUpperCase() === statusFilter.toUpperCase()
    const matchesSearch = !searchQuery ||
      v.patient_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      v.patient_id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      v.token_no?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      v.doctor_name?.toLowerCase().includes(searchQuery.toLowerCase())
    return matchesStatus && matchesSearch
  })

  // KPI Calculations
  const todayOutpatients = visits.length
  const waitingForDoctor = visits.filter(v => v.status === 'Waiting' || v.status === 'Registered').length
  const inConsultation = visits.filter(v => v.status === 'In Room' || v.status === 'In Consultation').length
  const waitingForLab = visits.filter(v => v.status === 'Lab Pending' || v.status === 'Lab Order').length
  const waitingForXray = visits.filter(v => v.status === 'X-Ray Pending' || v.status === 'Radiology Order').length
  const waitingForPharmacy = visits.filter(v => v.status === 'Pharmacy' || v.status === 'Prescription Pending').length
  const completedVisits = visits.filter(v => v.status === 'Completed' || v.status === 'Discharged').length

  const currentWardBeds = wardList.find(w => w.name === selectedWard)?.beds || []
  const availableBedsInWard = currentWardBeds.filter((b: any) => b.status === 'AVAILABLE')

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
              <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">Outpatient (OPD) Department</h1>
              <p className="text-xs text-slate-500 font-medium hidden sm:block">Clinical Queue, Consultations, & Intake</p>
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
            href="/inpatients"
            className="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-xs hover:bg-indigo-100 transition-all flex items-center gap-1"
          >
            <span>🛏️</span>
            <span>Inpatients</span>
          </Link>
          <button
            onClick={() => setShowNewVisitModal(true)}
            className="px-3.5 py-2 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] text-white font-bold text-xs shadow-md shadow-[#0091EA]/25 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <span>+</span>
            <span>New Outpatient Visit</span>
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 p-4 lg:p-8 max-w-7xl mx-auto w-full space-y-6">

        {/* 7 KPI Dashboard Cards */}
        <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {/* Card 1 */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm text-center">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">TODAY'S OPD</span>
            <div className="text-xl lg:text-2xl font-extrabold text-slate-900 mt-1">{todayOutpatients}</div>
            <span className="text-[10px] text-slate-400 font-medium">Total visits</span>
          </div>

          {/* Card 2 */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm text-center">
            <span className="text-[10px] font-black text-amber-600 uppercase tracking-wider block">WAITING DOCTOR</span>
            <div className="text-xl lg:text-2xl font-extrabold text-amber-600 mt-1">{waitingForDoctor}</div>
            <span className="text-[10px] text-amber-600/80 font-medium">In waiting lounge</span>
          </div>

          {/* Card 3 */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm text-center">
            <span className="text-[10px] font-black text-violet-600 uppercase tracking-wider block">IN CONSULTATION</span>
            <div className="text-xl lg:text-2xl font-extrabold text-violet-600 mt-1">{inConsultation}</div>
            <span className="text-[10px] text-violet-600/80 font-medium">Doctor with patient</span>
          </div>

          {/* Card 4 */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm text-center">
            <span className="text-[10px] font-black text-orange-600 uppercase tracking-wider block">WAITING LAB</span>
            <div className="text-xl lg:text-2xl font-extrabold text-orange-600 mt-1">{waitingForLab}</div>
            <span className="text-[10px] text-orange-600/80 font-medium">Sample / Testing</span>
          </div>

          {/* Card 5 */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm text-center">
            <span className="text-[10px] font-black text-blue-600 uppercase tracking-wider block">WAITING X-RAY</span>
            <div className="text-xl lg:text-2xl font-extrabold text-blue-600 mt-1">{waitingForXray}</div>
            <span className="text-[10px] text-blue-600/80 font-medium">Imaging queue</span>
          </div>

          {/* Card 6 */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm text-center">
            <span className="text-[10px] font-black text-emerald-600 uppercase tracking-wider block">WAITING PHARMACY</span>
            <div className="text-xl lg:text-2xl font-extrabold text-emerald-600 mt-1">{waitingForPharmacy}</div>
            <span className="text-[10px] text-emerald-600/80 font-medium">Dispensing meds</span>
          </div>

          {/* Card 7 */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm text-center">
            <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">COMPLETED</span>
            <div className="text-xl lg:text-2xl font-extrabold text-slate-700 mt-1">{completedVisits}</div>
            <span className="text-[10px] text-slate-400 font-medium">Gone home</span>
          </div>
        </section>

        {/* Visual Outpatient Workflow Ribbon */}
        <section className="bg-gradient-to-r from-sky-600 via-[#0091EA] to-teal-600 rounded-3xl p-5 text-white shadow-md">
          <div className="flex items-center justify-between mb-3 border-b border-white/20 pb-2.5">
            <span className="text-xs font-black uppercase tracking-wider text-sky-100">Standard Outpatient Care Pathway (No Bed Required)</span>
            <span className="text-[11px] bg-white/20 px-2.5 py-0.5 rounded-full font-bold">One Patient ID • Integrated Steps</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-center text-xs">
            <div className="bg-white/10 rounded-2xl p-2.5 backdrop-blur-sm">
              <span className="text-lg">📋</span>
              <div className="font-bold mt-1">1. Register</div>
              <div className="text-[10px] text-sky-100">ID & Token</div>
            </div>
            <div className="bg-white/10 rounded-2xl p-2.5 backdrop-blur-sm">
              <span className="text-lg">🩺</span>
              <div className="font-bold mt-1">2. Vitals</div>
              <div className="text-[10px] text-sky-100">BP, Temp, SpO2</div>
            </div>
            <div className="bg-white/10 rounded-2xl p-2.5 backdrop-blur-sm">
              <span className="text-lg">👨‍⚕️</span>
              <div className="font-bold mt-1">3. Consult</div>
              <div className="text-[10px] text-sky-100">Clinical Exam</div>
            </div>
            <div className="bg-white/10 rounded-2xl p-2.5 backdrop-blur-sm">
              <span className="text-lg">🧪</span>
              <div className="font-bold mt-1">4. Lab / Scan</div>
              <div className="text-[10px] text-sky-100">Diagnostics</div>
            </div>
            <div className="bg-white/10 rounded-2xl p-2.5 backdrop-blur-sm">
              <span className="text-lg">📊</span>
              <div className="font-bold mt-1">5. Review</div>
              <div className="text-[10px] text-sky-100">Doctor Notes</div>
            </div>
            <div className="bg-white/10 rounded-2xl p-2.5 backdrop-blur-sm">
              <span className="text-lg">📝</span>
              <div className="font-bold mt-1">6. Prescribe</div>
              <div className="text-[10px] text-sky-100">e-Prescription</div>
            </div>
            <div className="bg-white/10 rounded-2xl p-2.5 backdrop-blur-sm">
              <span className="text-lg">💊</span>
              <div className="font-bold mt-1">7. Pharmacy</div>
              <div className="text-[10px] text-sky-100">Dispense Meds</div>
            </div>
            <div className="bg-white/20 rounded-2xl p-2.5 backdrop-blur-sm border border-white/30">
              <span className="text-lg">🏠</span>
              <div className="font-bold mt-1">8. Home</div>
              <div className="text-[10px] text-sky-100">Visit Complete</div>
            </div>
          </div>
        </section>

        {/* Filter & Search Bar */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
            {['ALL', 'WAITING', 'IN ROOM', 'LAB PENDING', 'PHARMACY', 'COMPLETED'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-[#0091EA] text-white shadow-sm'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                }`}
              >
                {st === 'ALL' ? 'All OPD Visits' : st}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-80">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search token, patient ID, doctor..."
              className="w-full pl-3 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0091EA] focus:bg-white transition-all font-medium"
            />
          </div>
        </div>

        {/* Outpatient Visits Table */}
        <div className="bg-white rounded-2xl md:rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] font-black text-slate-500 uppercase tracking-wider">
                  <th className="py-2.5 sm:py-3.5 px-2.5 sm:px-4">Token / Visit ID</th>
                  <th className="py-2.5 sm:py-3.5 px-2 sm:px-4">Patient Name & ID</th>
                  <th className="hidden md:table-cell py-3.5 px-3">Triage Vitals</th>
                  <th className="hidden md:table-cell py-3.5 px-4">Doctor & Department</th>
                  <th className="hidden md:table-cell py-3.5 px-4">Chief Complaint</th>
                  <th className="hidden md:table-cell py-3.5 px-3">Status</th>
                  <th className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400 font-bold">
                      <div className="inline-block animate-spin text-xl mb-2">⏳</div>
                      <div>Loading Outpatient Queue...</div>
                    </td>
                  </tr>
                ) : filteredVisits.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400 font-medium">
                      No outpatient visits matching the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredVisits.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 sm:py-3.5 px-2.5 sm:px-4">
                        <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg sm:rounded-xl bg-sky-50 text-[#0091EA] border border-sky-200 font-mono font-extrabold text-[11px] sm:text-xs">
                          {v.token_no}
                        </span>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5 sm:mt-1 hidden sm:block">{v.visit_time || 'Today'}</div>
                      </td>
                      <td className="py-2.5 sm:py-3.5 px-2 sm:px-4">
                        <div className="font-bold text-slate-900 text-xs">{v.patient_name}</div>
                        <div className="text-[10px] sm:text-[11px] font-mono text-slate-500">{v.patient_id || 'PAT-2026-000124'}</div>
                      </td>
                      <td className="hidden md:table-cell py-3.5 px-3 font-mono text-[11px] text-slate-600">
                        <div>BP: <strong className="text-slate-800">{v.bp || '120/80'}</strong></div>
                        <div>SpO2: <strong className="text-slate-800">{v.spo2 || '98%'}</strong> • Temp: {v.temperature || '36.8°C'}</div>
                      </td>
                      <td className="hidden md:table-cell py-3.5 px-4">
                        <div className="font-bold text-slate-800">{v.doctor_name || 'General OPD'}</div>
                        <div className="text-[10px] text-slate-500">{v.department || 'General Medicine'}</div>
                      </td>
                      <td className="hidden md:table-cell py-3.5 px-4 text-slate-600 max-w-[200px] truncate">
                        {v.chief_complaint || 'General medical consultation'}
                      </td>
                      <td className="hidden md:table-cell py-3.5 px-3">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                          v.status === 'Completed' || v.status === 'Discharged'
                            ? 'bg-slate-100 text-slate-600'
                            : v.status === 'In Room' || v.status === 'In Consultation'
                            ? 'bg-violet-50 text-violet-700 border border-violet-200'
                            : v.status === 'Lab Pending'
                            ? 'bg-orange-50 text-orange-700 border border-orange-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}>
                          {v.status || 'Waiting'}
                        </span>
                      </td>
                      <td className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">
                        <div className="inline-flex items-center gap-1 sm:gap-1.5">
                          <button
                            onClick={() => openProfile(v.patient_id)}
                            className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0091EA] font-bold text-[10px] sm:text-[11px] border border-sky-200 transition-all cursor-pointer"
                          >
                            Record
                          </button>
                          <button
                            onClick={() => openAdmitModal(v)}
                            className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[10px] sm:text-[11px] border border-indigo-200 transition-all cursor-pointer"
                            title="Transfer / Admit Outpatient to Inpatient Ward"
                          >
                            Admit
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* New Outpatient Visit Modal */}
      {showNewVisitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Create Outpatient Visit</h3>
                <p className="text-xs text-slate-500">Assigns Queue Token & records Triage Vitals</p>
              </div>
              <button
                onClick={() => setShowNewVisitModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateVisit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Select Registered Patient *</label>
                <select
                  value={selectedPatient}
                  onChange={e => {
                    setSelectedPatient(e.target.value)
                    const found = patientsList.find(p => p.patient_id === e.target.value)
                    if (found) setPatientName(found.full_name)
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                >
                  <option value="">-- Choose Existing Patient --</option>
                  {patientsList.map(p => (
                    <option key={p.id} value={p.patient_id}>
                      {p.patient_id} - {p.full_name} ({p.phone || 'No phone'})
                    </option>
                  ))}
                </select>
              </div>

              {!selectedPatient && (
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Patient Full Name (Walk-in)</label>
                  <input
                    type="text"
                    value={patientName}
                    onChange={e => setPatientName(e.target.value)}
                    placeholder="e.g. Abdirahman Ali"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Consulting Doctor</label>
                  <select
                    value={doctorName}
                    onChange={e => setDoctorName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  >
                    <option value="Attending Doctor">Attending Doctor (General)</option>
                    <option value="Dr. Layla Ibrahim">Dr. Layla Ibrahim (Pediatrics)</option>
                    <option value="Dr. Omar Farooq">Dr. Omar Farooq (Surgery)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Department</label>
                  <select
                    value={department}
                    onChange={e => setDepartment(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  >
                    <option value="General Medicine">General Medicine</option>
                    <option value="Cardiology">Cardiology</option>
                    <option value="Pediatrics">Pediatrics</option>
                    <option value="Orthopedics">Orthopedics</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Chief Complaint *</label>
                <textarea
                  rows={2}
                  required
                  value={chiefComplaint}
                  onChange={e => setChiefComplaint(e.target.value)}
                  placeholder="Primary reason for outpatient visit..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                />
              </div>

              {/* Triage Vitals */}
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Triage Vital Signs</label>
                <div className="grid grid-cols-4 gap-2">
                  <input
                    type="text"
                    value={vitals.bp}
                    onChange={e => setVitals({ ...vitals, bp: e.target.value })}
                    placeholder="BP (120/80)"
                    className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono text-center focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                  <input
                    type="text"
                    value={vitals.temp}
                    onChange={e => setVitals({ ...vitals, temp: e.target.value })}
                    placeholder="Temp (36.8°C)"
                    className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono text-center focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                  <input
                    type="text"
                    value={vitals.pulse}
                    onChange={e => setVitals({ ...vitals, pulse: e.target.value })}
                    placeholder="Pulse (72)"
                    className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono text-center focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                  <input
                    type="text"
                    value={vitals.spo2}
                    onChange={e => setVitals({ ...vitals, spo2: e.target.value })}
                    placeholder="SpO2 (98%)"
                    className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono text-center focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewVisitModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingVisit}
                  className="px-5 py-2.5 rounded-xl bg-[#0091EA] hover:bg-[#0080FF] text-white font-bold text-xs shadow-md shadow-[#0091EA]/25 transition-all cursor-pointer"
                >
                  {savingVisit ? 'Issuing Token...' : 'Issue Queue Token'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Outpatient to Inpatient Conversion Modal */}
      {showAdmitModal && admitTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
                  Convert Outpatient → Inpatient
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1">
                  Admit {admitTarget.patient_name}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  Permanent Patient ID: {admitTarget.patient_id || 'PAT-2026-000124'}
                </p>
              </div>
              <button
                onClick={() => setShowAdmitModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConvertAdmission} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Ward Assignment *</label>
                  <select
                    value={selectedWard}
                    onChange={e => {
                      setSelectedWard(e.target.value)
                      const ward = wardList.find(w => w.name === e.target.value)
                      const avail = ward?.beds.find((b: any) => b.status === 'AVAILABLE')
                      setSelectedBed(avail ? avail.bed_no : '')
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {wardList.map(w => (
                      <option key={w.name} value={w.name}>
                        {w.name} ({w.available} beds free)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Select Available Bed *</label>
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

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Admission Diagnosis *</label>
                <input
                  type="text"
                  required
                  value={admissionDiagnosis}
                  onChange={e => setAdmissionDiagnosis(e.target.value)}
                  placeholder="e.g. Severe Dehydration / Bronchitis"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Clinical Indication / Reason</label>
                <textarea
                  rows={2}
                  required
                  value={admissionReason}
                  onChange={e => setAdmissionReason(e.target.value)}
                  placeholder="Doctor notes on why patient requires inpatient admission..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="p-3 bg-indigo-50/70 border border-indigo-100 rounded-2xl text-[11px] text-indigo-900 leading-relaxed font-medium">
                🔒 <strong>History Preservation:</strong> The existing outpatient visit records, vitals, and notes will seamlessly merge into the inpatient timeline under Patient ID: <code>{admitTarget.patient_id || 'PAT-2026-000124'}</code>.
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAdmitModal(false)}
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
