'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import {
  Clock,
  Activity,
  Bed,
  Stethoscope,
  FlaskConical,
  Scan,
  Pill,
  CreditCard,
  UserCheck,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  X,
  Phone,
  Droplet,
  Calendar,
  Thermometer,
  HeartPulse,
  Wind,
  FileText,
  Sparkles,
  ClipboardList,
  Check,
  Building2,
  DollarSign,
  Info,
  ShieldCheck,
  ArrowRight
} from 'lucide-react'
import inpatientService from '@/services/inpatientService'

interface UnifiedPatientProfileModalProps {
  patientId: string
  isOpen?: boolean
  onClose: () => void
}

/**
 * Robust parser for Doctor Consultation notes, treatment plans, and JSON payloads.
 */
function parseClinicalData(note: any) {
  let chiefComplaint = note?.chief_complaint || ''
  let clinicalNotes = note?.clinical_notes || note?.notes || ''
  let diagnosis = note?.diagnosis || 'Clinical Consultation'
  let doctorName = note?.doctor_name || 'Attending Physician'
  let treatmentPlanText = ''
  let medications: any[] = []
  let labResults: any = null
  let radiologyResults: any = null

  // 1. Check note.treatment_plan
  if (note?.treatment_plan) {
    if (typeof note.treatment_plan === 'object' && note.treatment_plan !== null) {
      const tp = note.treatment_plan
      if (tp.chief_complaint && !chiefComplaint) chiefComplaint = tp.chief_complaint
      if (tp.clinical_notes && !clinicalNotes) clinicalNotes = tp.clinical_notes
      if (tp.diagnosis && !diagnosis) diagnosis = tp.diagnosis
      if (tp.doctor_name && !doctorName) doctorName = tp.doctor_name
      if (Array.isArray(tp.medications)) medications = tp.medications
      if (tp.lab_results) labResults = tp.lab_results
      if (tp.radiology_results) radiologyResults = tp.radiology_results
      if (tp.plan) treatmentPlanText = tp.plan
    } else if (typeof note.treatment_plan === 'string') {
      const raw = note.treatment_plan.trim()
      if (raw.startsWith('{') || raw.startsWith('[')) {
        try {
          const tp = JSON.parse(raw)
          if (tp.chief_complaint && !chiefComplaint) chiefComplaint = tp.chief_complaint
          if (tp.clinical_notes && !clinicalNotes) clinicalNotes = tp.clinical_notes
          if (tp.diagnosis && !diagnosis) diagnosis = tp.diagnosis
          if (tp.doctor_name && !doctorName) doctorName = tp.doctor_name
          if (Array.isArray(tp.medications)) medications = tp.medications
          if (tp.lab_results) labResults = tp.lab_results
          if (tp.radiology_results) radiologyResults = tp.radiology_results
          if (tp.plan) treatmentPlanText = tp.plan
        } catch {
          treatmentPlanText = raw
        }
      } else {
        treatmentPlanText = raw
      }
    }
  }

  // 2. Check if clinical_notes itself is JSON
  if (typeof clinicalNotes === 'string') {
    const raw = clinicalNotes.trim()
    if (raw.startsWith('{') || raw.startsWith('[')) {
      try {
        const parsed = JSON.parse(raw)
        if (parsed.chief_complaint && !chiefComplaint) chiefComplaint = parsed.chief_complaint
        if (parsed.clinical_notes) clinicalNotes = parsed.clinical_notes
        if (Array.isArray(parsed.medications) && medications.length === 0) medications = parsed.medications
        if (parsed.lab_results && !labResults) labResults = parsed.lab_results
        if (parsed.radiology_results && !radiologyResults) radiologyResults = parsed.radiology_results
      } catch {}
    }
  }

  // Fallback if clinical notes is generic repetition
  if (clinicalNotes === `Consultation recorded for ${note?.patient_name}`) {
    if (chiefComplaint) {
      clinicalNotes = `Patient presented with ${chiefComplaint}. Evaluated and managed according to clinical protocol.`
    }
  }

  return {
    chiefComplaint,
    clinicalNotes,
    diagnosis,
    doctorName,
    treatmentPlanText,
    medications,
    labResults,
    radiologyResults
  }
}

export default function UnifiedPatientProfileModal({
  patientId,
  isOpen = true,
  onClose
}: UnifiedPatientProfileModalProps) {
  const [profileData, setProfileData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<
    'timeline' | 'vitals' | 'admissions' | 'notes' | 'labs' | 'radiology' | 'prescriptions' | 'payments'
  >('timeline')

  useEffect(() => {
    if (patientId) {
      loadProfile()
    }
  }, [patientId])

  const loadProfile = async () => {
    setLoading(true)
    try {
      const data = await inpatientService.getPatientFullProfile(patientId)
      setProfileData(data)
    } catch (err) {
      console.error('Error fetching patient profile:', err)
    } finally {
      setLoading(false)
    }
  }

  if (!isOpen) return null

  const patient = profileData?.patient || {}
  const isInpatient = patient.is_admitted || patient.patient_type === 'INPATIENT'
  const currentAdm = patient.current_admission

  const vitalsList = Array.isArray(profileData?.vitals) ? profileData.vitals : []
  const admissionsList = Array.isArray(profileData?.admissions) ? profileData.admissions : []
  const notesList = Array.isArray(profileData?.notes) ? profileData.notes : []
  const labRequestsList = Array.isArray(profileData?.labRequests) ? profileData.labRequests : []
  const radiologyRequestsList = Array.isArray(profileData?.radiologyRequests) ? profileData.radiologyRequests : []
  const prescriptionsList = Array.isArray(profileData?.prescriptions) ? profileData.prescriptions : []
  const paymentsList = Array.isArray(profileData?.payments) ? profileData.payments : []
  const timelineList = Array.isArray(profileData?.timeline) ? profileData.timeline : []

  // Helper for timeline icons
  const getTimelineIcon = (type: string) => {
    switch (type) {
      case 'REGISTRATION':
        return <UserPlus className="w-4 h-4 text-blue-600" />
      case 'OUTPATIENT_VISIT':
        return <UserCheck className="w-4 h-4 text-sky-600" />
      case 'INPATIENT_ADMISSION':
        return <Bed className="w-4 h-4 text-indigo-600" />
      case 'DISCHARGE':
        return <CheckCircle2 className="w-4 h-4 text-emerald-600" />
      case 'VITALS':
        return <Activity className="w-4 h-4 text-rose-500" />
      case 'CLINICAL_NOTE':
        return <Stethoscope className="w-4 h-4 text-teal-600" />
      case 'LAB_TEST':
        return <FlaskConical className="w-4 h-4 text-amber-600" />
      case 'RADIOLOGY':
        return <Scan className="w-4 h-4 text-purple-600" />
      case 'PRESCRIPTION':
        return <Pill className="w-4 h-4 text-emerald-600" />
      case 'PAYMENT':
        return <CreditCard className="w-4 h-4 text-green-600" />
      default:
        return <Clock className="w-4 h-4 text-slate-500" />
    }
  }

  const tabsConfig = [
    { id: 'timeline', label: 'Timeline', count: timelineList.length, icon: Clock },
    { id: 'vitals', label: 'Vitals', count: vitalsList.length, icon: Activity },
    { id: 'admissions', label: 'Inpatient Wards', count: admissionsList.length, icon: Bed },
    { id: 'notes', label: 'Consultations', count: notesList.length, icon: Stethoscope },
    { id: 'labs', label: 'Lab Tests', count: labRequestsList.length, icon: FlaskConical },
    { id: 'radiology', label: 'X-Ray / Scans', count: radiologyRequestsList.length, icon: Scan },
    { id: 'prescriptions', label: 'Meds', count: prescriptionsList.length, icon: Pill },
    { id: 'payments', label: 'Billing', count: paymentsList.length, icon: CreditCard }
  ]

  const modalContent = (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-950/75 backdrop-blur-md overflow-y-auto font-poppins"
      style={{ height: '100dvh' }}
    >
      <div className="bg-white rounded-3xl w-[98vw] max-w-6xl xl:max-w-7xl 2xl:max-w-[1450px] max-h-[92dvh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden text-slate-800 my-auto">
        
        {/* Modal Top Header */}
        <div className="p-4 sm:p-5 lg:p-6 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-700/60 shrink-0">
          
          {/* Left: Patient Identity */}
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#0091EA] via-sky-600 to-indigo-600 flex items-center justify-center text-xl sm:text-2xl font-black text-white shadow-lg shadow-sky-500/20 shrink-0 border border-white/10">
              {patient.full_name?.charAt(0) || 'P'}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-black tracking-tight text-white truncate capitalize">
                  {patient.full_name || 'Patient Profile'}
                </h2>
                <span className="font-mono px-2.5 py-0.5 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-400/30 text-[11px] font-bold shadow-inner">
                  ID: {patient.patient_id || patientId}
                </span>
                {isInpatient ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/25 text-indigo-200 border border-indigo-400/40 inline-flex items-center gap-1 shadow-sm">
                    <Bed className="w-3 h-3 text-indigo-300" />
                    <span>INPATIENT</span>
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 inline-flex items-center gap-1 shadow-sm">
                    <UserCheck className="w-3 h-3 text-emerald-300" />
                    <span>OUTPATIENT</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-1 font-medium flex items-center">
                <span>{patient.gender || 'Gender N/A'}</span>
                <span className="mx-2 opacity-50">•</span>
                <span>{patient.age ? `${patient.age} yrs` : 'Age N/A'}</span>
              </p>
            </div>
          </div>

          {/* Center: Info Cards Distributed Evenly */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 flex-wrap md:flex-nowrap justify-start md:justify-center flex-1 max-w-2xl px-1 sm:px-4">
            {/* Blood Group */}
            <div className="bg-white/10 hover:bg-white/15 transition-all border border-white/10 rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shadow-sm min-w-[115px]">
              <div className="w-7 h-7 rounded-xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center shrink-0">
                <Droplet className="w-3.5 h-3.5 text-rose-400" />
              </div>
              <div>
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block leading-none">Blood Group</span>
                <span className="text-xs font-black text-white mt-1 block">{patient.blood_group || 'Unknown'}</span>
              </div>
            </div>

            {/* Phone Number */}
            <div className="bg-white/10 hover:bg-white/15 transition-all border border-white/10 rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shadow-sm min-w-[145px]">
              <div className="w-7 h-7 rounded-xl bg-sky-500/20 border border-sky-500/30 flex items-center justify-center shrink-0">
                <Phone className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <div>
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block leading-none">Phone Contact</span>
                <span className="text-xs font-mono font-bold text-slate-200 mt-1 block">{patient.phone || '+252 61 000 0000'}</span>
              </div>
            </div>

            {/* Doctor */}
            <div className="bg-white/10 hover:bg-white/15 transition-all border border-white/10 rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shadow-sm min-w-[155px]">
              <div className="w-7 h-7 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center shrink-0">
                <Stethoscope className="w-3.5 h-3.5 text-indigo-400" />
              </div>
              <div>
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block leading-none">Doctor</span>
                <span className="text-xs font-bold text-sky-200 mt-1 block truncate max-w-[140px]">{patient.assigned_doctor || 'Attending Physician'}</span>
              </div>
            </div>
          </div>

          {/* Right: Close Button */}
          <div className="flex items-center shrink-0 self-end md:self-center">
            <button
              onClick={onClose}
              className="w-10 h-10 rounded-2xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer shrink-0 border border-white/10 hover:scale-105 active:scale-95 shadow-sm"
              title="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Active Inpatient Banner if Patient is Admitted */}
        {isInpatient && currentAdm && (
          <div className="bg-gradient-to-r from-indigo-50 via-blue-50 to-indigo-50 border-b border-indigo-200/80 px-6 py-3.5 flex items-center justify-between flex-wrap gap-3 text-xs shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-md shrink-0">
                <Bed className="w-4 h-4" />
              </div>
              <div>
                <span className="font-black text-indigo-950 uppercase text-[11px] tracking-wider block">CURRENT INPATIENT ADMISSION</span>
                <span className="font-semibold text-indigo-900">
                  Ward: <strong className="text-indigo-950 font-bold">{currentAdm.ward_name}</strong> &bull; Bed: <strong className="font-mono text-indigo-950 font-black px-1.5 py-0.5 rounded bg-indigo-100">{currentAdm.bed_no}</strong> &bull; Reason: {currentAdm.diagnosis || currentAdm.admission_reason}
                </span>
              </div>
            </div>
            <span className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white font-mono font-bold text-xs shadow-sm flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              {currentAdm.admission_id}
            </span>
          </div>
        )}

        {/* Modal Navigation Tabs (Full visibility, clean Lucide icons, responsive layout) */}
        <div className="bg-slate-100/90 border-b border-slate-200 px-3 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto shrink-0 scrollbar-thin">
          {tabsConfig.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-white text-sky-700 shadow-sm border border-slate-200/90 font-black'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-sky-600' : 'text-slate-500'}`} />
                <span>{tab.label}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold ${
                    isActive
                      ? 'bg-sky-100 text-sky-800'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>

        {/* Modal Tab Content Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 bg-[#F8FAFC]">
          {loading ? (
            <div className="py-24 text-center text-slate-400 font-bold flex flex-col items-center justify-center gap-3">
              <div className="w-10 h-10 border-4 border-sky-500 border-t-transparent rounded-full animate-spin"></div>
              <div className="text-sm text-slate-600">Retrieving Consolidated Patient Medical Record...</div>
            </div>
          ) : (
            <div className="space-y-6">
              
              {/* TAB 1: Unified Chronological Timeline */}
              {activeTab === 'timeline' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Clock className="w-5 h-5 text-sky-600" />
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-800">
                        Consolidated Activity Timeline
                      </h3>
                    </div>
                    <span className="text-xs text-slate-500 font-medium bg-slate-100 px-3 py-1 rounded-full">
                      All visits, doctor consultations, admissions & diagnostic orders
                    </span>
                  </div>

                  {timelineList.length === 0 ? (
                    <div className="bg-white rounded-2xl p-10 text-center border border-slate-200 text-slate-400">
                      <Clock className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="text-sm font-semibold">No activity timeline recorded for this patient.</p>
                    </div>
                  ) : (
                    <div className="relative pl-8 space-y-6 before:absolute before:left-3.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
                      {timelineList.map((ev: any, idx: number) => {
                        const isConsultation = ev.type === 'CLINICAL_NOTE' || (typeof ev.title === 'string' && ev.title.toLowerCase().includes('consultation'))
                        
                        // Parse details cleanly using robust extractor
                        let clinicalInfo: any = null
                        if (isConsultation) {
                          let sourceData = ev.details || {}
                          // If details is empty or incomplete, try parsing from ev.description
                          if (!sourceData.chief_complaint && typeof ev.description === 'string' && (ev.description.includes('{') || ev.description.includes('Plan:'))) {
                            const jsonMatch = ev.description.match(/\{[\s\S]*\}/)
                            if (jsonMatch) {
                              try {
                                const parsedObj = JSON.parse(jsonMatch[0])
                                sourceData = { ...sourceData, ...parsedObj, treatment_plan: parsedObj }
                              } catch {}
                            }
                          }
                          clinicalInfo = parseClinicalData(sourceData)
                        }

                        // Sanitize fallback description so raw JSON is never shown
                        const getCleanDescription = (raw: string) => {
                          if (!raw) return ''
                          if (raw.includes('Plan: {') || raw.includes('Plan: [{')) {
                            return raw.split('Plan:')[0].replace(/\|\s*$/, '').trim()
                          }
                          return raw
                        }

                        return (
                          <div key={idx} className="relative group">
                            {/* Timeline Bullet */}
                            <div className="absolute -left-8 top-1.5 w-7 h-7 rounded-full bg-white border-2 border-sky-500 flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform">
                              {getTimelineIcon(ev.type)}
                            </div>

                            <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-sm space-y-3 hover:border-sky-300 hover:shadow-md transition-all">
                              <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-2.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-extrabold text-slate-900 text-sm">
                                    {isConsultation && clinicalInfo?.diagnosis ? `Consultation: ${clinicalInfo.diagnosis}` : ev.title}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="px-2.5 py-0.5 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 text-xs font-bold">
                                    {ev.badge || ev.department}
                                  </span>
                                  <span className="text-xs text-slate-400 font-medium flex items-center gap-1">
                                    <Calendar className="w-3.5 h-3.5" />
                                    {new Date(ev.timestamp).toLocaleString('en-US', {
                                      day: 'numeric',
                                      month: 'short',
                                      year: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit'
                                    })}
                                  </span>
                                </div>
                              </div>

                              {/* Structured rendering for Doctor Consultations (Pure patient data) */}
                              {isConsultation && clinicalInfo ? (
                                <div className="space-y-2.5 pt-0.5">
                                  {/* Doctor Info */}
                                  <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
                                    <Stethoscope className="w-3.5 h-3.5 text-teal-600" />
                                    <span>Physician: <strong className="text-slate-800 font-bold">{clinicalInfo.doctorName || 'Attending Physician'}</strong></span>
                                  </div>

                                  {/* Chief Complaint */}
                                  {clinicalInfo.chiefComplaint && (
                                    <div className="bg-amber-50/70 border border-amber-200/70 rounded-xl p-3 text-xs">
                                      <span className="font-bold text-amber-900 block mb-0.5 uppercase text-[10px] tracking-wider">
                                        Chief Complaint & Symptoms:
                                      </span>
                                      <p className="text-amber-950 font-semibold">{clinicalInfo.chiefComplaint}</p>
                                    </div>
                                  )}

                                  {/* Clinical Notes & Assessment */}
                                  {clinicalInfo.clinicalNotes && (
                                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
                                      <span className="font-bold text-slate-600 block mb-0.5 uppercase text-[10px] tracking-wider">
                                        Clinical Assessment & Notes:
                                      </span>
                                      <p className="text-slate-800 leading-relaxed font-normal">{clinicalInfo.clinicalNotes}</p>
                                    </div>
                                  )}

                                  {/* Prescribed Medications */}
                                  {Array.isArray(clinicalInfo.medications) && clinicalInfo.medications.length > 0 && (
                                    <div className="bg-emerald-50/60 border border-emerald-200/70 rounded-xl p-3 text-xs space-y-1.5">
                                      <span className="font-bold text-emerald-900 block uppercase text-[10px] tracking-wider flex items-center gap-1">
                                        <Pill className="w-3.5 h-3.5 text-emerald-600" />
                                        Prescribed Medications ({clinicalInfo.medications.length}):
                                      </span>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {clinicalInfo.medications.map((m: any, mIdx: number) => (
                                          <div key={mIdx} className="bg-white p-2.5 rounded-lg border border-emerald-100 shadow-2xs space-y-0.5">
                                            <div className="font-bold text-emerald-950">{m.name || m.medication}</div>
                                            <div className="text-[11px] text-slate-600">
                                              Dose: <strong>{m.dosage || m.dose || '1 Tab'}</strong> &bull; {m.frequency || 'OD'} &bull; {m.duration || '7 Days'}
                                            </div>
                                            {m.notes && <div className="text-[10px] text-slate-400 italic">{m.notes}</div>}
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {/* Treatment Plan Text */}
                                  {clinicalInfo.treatmentPlanText && (
                                    <div className="text-xs text-sky-900 bg-sky-50/80 p-2.5 rounded-xl border border-sky-100 font-medium">
                                      <strong className="text-sky-950 font-bold uppercase text-[10px] tracking-wider block mb-0.5">Treatment Plan:</strong>
                                      <span>{clinicalInfo.treatmentPlanText}</span>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <p className="text-xs text-slate-700 leading-relaxed font-normal">
                                  {getCleanDescription(ev.description)}
                                </p>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: Vital Signs */}
              {activeTab === 'vitals' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Activity className="w-5 h-5 text-rose-500" />
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-800">
                        Clinical Vital Signs Record
                      </h3>
                    </div>
                    <span className="text-xs text-slate-500">Triage & ward vitals progression</span>
                  </div>

                  {vitalsList.length === 0 ? (
                    <div className="bg-white rounded-2xl p-10 text-center border border-slate-200 text-slate-400">
                      <Activity className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="text-sm font-semibold">No recorded vital signs for this patient.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {vitalsList.map((vit: any) => (
                        <div key={vit.id} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3 hover:border-slate-300 transition-all">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                            <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                              <Activity className="w-4 h-4 text-rose-500" />
                              Triage Vitals Check
                            </span>
                            <span className="text-xs font-mono text-slate-400">
                              {new Date(vit.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-3 text-xs">
                            <div className="bg-rose-50/50 p-2.5 rounded-xl border border-rose-100">
                              <span className="text-[10px] text-rose-700 font-bold uppercase block">Blood Pressure</span>
                              <div className="text-sm font-black text-rose-950 flex items-center gap-1 mt-0.5">
                                <HeartPulse className="w-3.5 h-3.5 text-rose-500" />
                                <span>{vit.bp || '120/80'}</span>
                              </div>
                            </div>

                            <div className="bg-amber-50/50 p-2.5 rounded-xl border border-amber-100">
                              <span className="text-[10px] text-amber-700 font-bold uppercase block">Temperature</span>
                              <div className="text-sm font-black text-amber-950 flex items-center gap-1 mt-0.5">
                                <Thermometer className="w-3.5 h-3.5 text-amber-500" />
                                <span>{vit.temperature || '36.8'}°C</span>
                              </div>
                            </div>

                            <div className="bg-sky-50/50 p-2.5 rounded-xl border border-sky-100">
                              <span className="text-[10px] text-sky-700 font-bold uppercase block">Pulse / Heart Rate</span>
                              <div className="text-sm font-black text-sky-950 flex items-center gap-1 mt-0.5">
                                <Activity className="w-3.5 h-3.5 text-sky-500" />
                                <span>{vit.pulse || '72'} bpm</span>
                              </div>
                            </div>

                            <div className="bg-teal-50/50 p-2.5 rounded-xl border border-teal-100">
                              <span className="text-[10px] text-teal-700 font-bold uppercase block">Oxygen SpO2</span>
                              <div className="text-sm font-black text-teal-950 flex items-center gap-1 mt-0.5">
                                <Wind className="w-3.5 h-3.5 text-teal-500" />
                                <span>{vit.spo2 || '98%'}</span>
                              </div>
                            </div>
                          </div>

                          {(vit.weight || vit.height) && (
                            <div className="text-[11px] text-slate-500 pt-1 flex items-center justify-between border-t border-slate-100">
                              <span>Weight: <strong>{vit.weight ? `${vit.weight} kg` : 'N/A'}</strong></span>
                              <span>Height: <strong>{vit.height ? `${vit.height} cm` : 'N/A'}</strong></span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: Inpatient Admissions & Wards */}
              {activeTab === 'admissions' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Bed className="w-5 h-5 text-indigo-600" />
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-800">
                        Inpatient Hospital Admissions & Ward Stays
                      </h3>
                    </div>
                    <span className="text-xs text-slate-500">Ward history & bed management</span>
                  </div>

                  {admissionsList.length === 0 ? (
                    <div className="bg-white rounded-2xl p-10 text-center border border-slate-200 text-slate-400">
                      <Bed className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="text-sm font-semibold">No inpatient admissions recorded for this patient.</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {admissionsList.map((adm: any) => (
                        <div key={adm.id} className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4 text-xs hover:border-indigo-300 transition-all">
                          <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center font-bold">
                                <Bed className="w-5 h-5" />
                              </div>
                              <div>
                                <span className="font-mono font-black text-indigo-900 text-base">{adm.admission_id}</span>
                                <span className="text-slate-600 ml-2 font-bold">
                                  {adm.ward_name} &bull; Bed: <strong className="text-indigo-950 font-mono font-black">{adm.bed_no}</strong>
                                </span>
                              </div>
                            </div>
                            <span className={`px-3.5 py-1 rounded-full text-xs font-black uppercase ${
                              adm.status === 'DISCHARGED'
                                ? 'bg-slate-100 text-slate-700 border border-slate-300'
                                : 'bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-2xs'
                            }`}>
                              {adm.status}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200/80">
                              <span className="text-[10px] font-bold text-slate-400 uppercase block">Diagnosis:</span>
                              <p className="font-bold text-slate-900 mt-0.5">{adm.diagnosis || 'Clinical Diagnosis'}</p>
                            </div>
                            <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200/80">
                              <span className="text-[10px] font-bold text-slate-400 uppercase block">Attending Doctor:</span>
                              <p className="font-semibold text-slate-800 mt-0.5">{adm.attending_doctor || 'Attending Physician'}</p>
                            </div>
                            <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200/80">
                              <span className="text-[10px] font-bold text-slate-400 uppercase block">Admission Date:</span>
                              <p className="font-mono text-slate-800 mt-0.5">
                                {adm.admission_date ? new Date(adm.admission_date).toLocaleString() : new Date(adm.created_at).toLocaleString()}
                              </p>
                            </div>
                          </div>

                          <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Admission Reason:</span>
                            <p className="text-slate-700 bg-slate-50/60 p-3 rounded-xl border border-slate-200/60 leading-relaxed font-medium">
                              {adm.admission_reason}
                            </p>
                          </div>

                          {adm.treatment_plan && (
                            <div>
                              <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Inpatient Treatment Plan:</span>
                              <p className="text-slate-800 bg-sky-50/50 p-3 rounded-xl border border-sky-100 leading-relaxed font-medium">
                                {adm.treatment_plan}
                              </p>
                            </div>
                          )}

                          {adm.daily_notes && (
                            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
                              <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Daily Ward Progress Notes:</span>
                              <p className="text-slate-700 font-mono text-[11px] leading-relaxed">{adm.daily_notes}</p>
                            </div>
                          )}

                          {adm.status === 'DISCHARGED' && (
                            <div className="p-4 bg-emerald-50/80 rounded-2xl border border-emerald-200 text-emerald-950 space-y-1.5 shadow-2xs">
                              <span className="text-xs font-black uppercase text-emerald-800 flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                Official Discharge Summary
                              </span>
                              <p className="text-xs font-medium leading-relaxed">{adm.discharge_summary || 'Patient successfully treated and discharged.'}</p>
                              {adm.discharge_notes && (
                                <p className="text-[11px] text-emerald-800 italic pt-1">Follow-up Notes: {adm.discharge_notes}</p>
                              )}
                              {adm.discharged_by && (
                                <p className="text-[10px] text-emerald-700 font-mono pt-1">Discharged By: {adm.discharged_by}</p>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: Doctor Clinical Notes / Consultations */}
              {activeTab === 'notes' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Stethoscope className="w-5 h-5 text-teal-600" />
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-800">
                        Doctor Consultations & Clinical Assessments
                      </h3>
                    </div>
                    <span className="text-xs text-slate-500">Structured patient consultations</span>
                  </div>

                  {notesList.length === 0 ? (
                    <div className="bg-white rounded-2xl p-10 text-center border border-slate-200 text-slate-400">
                      <Stethoscope className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="text-sm font-semibold">No clinical consultation notes recorded for this patient.</p>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {notesList.map((n: any) => {
                        const parsed = parseClinicalData(n)

                        return (
                          <div key={n.id} className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4 text-xs hover:border-teal-300 hover:shadow-md transition-all">
                            {/* Card Header */}
                            <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center font-bold shadow-2xs">
                                  <Stethoscope className="w-5 h-5" />
                                </div>
                                <div>
                                  <span className="font-extrabold text-slate-900 text-sm block">
                                    {parsed.diagnosis}
                                  </span>
                                  <span className="text-slate-500 text-[11px] font-medium">
                                    Consulting Physician: <strong className="text-teal-700 font-bold">{parsed.doctorName}</strong>
                                  </span>
                                </div>
                              </div>
                              <span className="text-xs text-slate-400 font-mono bg-slate-100 px-3 py-1 rounded-full flex items-center gap-1">
                                <Calendar className="w-3.5 h-3.5" />
                                {new Date(n.created_at).toLocaleString('en-US', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                              </span>
                            </div>

                            {/* Section 1: Chief Complaint */}
                            {parsed.chiefComplaint && (
                              <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 space-y-1">
                                <span className="text-[10px] font-black uppercase tracking-wider text-amber-900 flex items-center gap-1">
                                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                                  Chief Complaint & Symptoms:
                                </span>
                                <p className="text-xs font-semibold text-amber-950 leading-relaxed">
                                  {parsed.chiefComplaint}
                                </p>
                              </div>
                            )}

                            {/* Section 2: Clinical Assessment & Notes */}
                            {parsed.clinicalNotes && (
                              <div className="bg-slate-50/80 border border-slate-200 rounded-2xl p-4 space-y-1">
                                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
                                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                                  Clinical Assessment & Examination Notes:
                                </span>
                                <p className="text-xs text-slate-800 leading-relaxed font-normal whitespace-pre-line">
                                  {parsed.clinicalNotes}
                                </p>
                              </div>
                            )}

                            {/* Section 3: Prescribed Medications */}
                            {parsed.medications.length > 0 && (
                              <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-4 space-y-3">
                                <span className="text-xs font-black uppercase tracking-wider text-emerald-950 flex items-center gap-1.5">
                                  <Pill className="w-4 h-4 text-emerald-600" />
                                  Prescribed Medications ({parsed.medications.length}):
                                </span>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  {parsed.medications.map((m: any, mIdx: number) => (
                                    <div key={mIdx} className="bg-white rounded-xl p-3 border border-emerald-100 shadow-2xs space-y-1">
                                      <div className="font-extrabold text-emerald-950 text-xs flex items-center justify-between">
                                        <span>{m.name || m.medication}</span>
                                        {m.strength && (
                                          <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 rounded font-mono text-[10px]">
                                            {m.strength}
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-[11px] text-slate-700">
                                        Dosage: <strong>{m.dosage || m.dose || '1 Tablet'}</strong> &bull; Frequency: <strong>{m.frequency || 'OD'}</strong> &bull; Route: <strong>{m.route || 'Oral'}</strong>
                                      </p>
                                      <div className="text-[10px] text-slate-500 flex items-center justify-between pt-0.5">
                                        <span>Duration: {m.duration || '7 Days'}</span>
                                        {m.notes && <span className="italic text-emerald-700">Instructions: {m.notes}</span>}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Section 4: Lab & Radiology Findings if attached */}
                            {(parsed.labResults || parsed.radiologyResults) && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                                {parsed.labResults && (
                                  <div className="bg-amber-50/60 border border-amber-200/80 rounded-2xl p-3.5 space-y-1.5 text-xs">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-900 flex items-center gap-1">
                                      <FlaskConical className="w-3.5 h-3.5 text-amber-600" />
                                      Lab Investigation Findings:
                                    </span>
                                    <div className="font-bold text-slate-900">{parsed.labResults.test_names || 'Diagnostic Tests'}</div>
                                    <p className="text-[11px] text-slate-700 whitespace-pre-line leading-relaxed">
                                      {parsed.labResults.summary || 'Results verified'}
                                    </p>
                                    {parsed.labResults.performed_by && (
                                      <span className="text-[10px] text-slate-400 font-mono block">By: {parsed.labResults.performed_by}</span>
                                    )}
                                  </div>
                                )}

                                {parsed.radiologyResults && (
                                  <div className="bg-purple-50/60 border border-purple-200/80 rounded-2xl p-3.5 space-y-1.5 text-xs">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-purple-900 flex items-center gap-1">
                                      <Scan className="w-3.5 h-3.5 text-purple-600" />
                                      Radiology / Scan Findings:
                                    </span>
                                    <div className="font-bold text-slate-900">{parsed.radiologyResults.scan_type || 'Radiology Study'}</div>
                                    <p className="text-[11px] text-slate-700 leading-relaxed">
                                      {parsed.radiologyResults.findings || parsed.radiologyResults.impression || 'Normal study'}
                                    </p>
                                    {parsed.radiologyResults.performed_by && (
                                      <span className="text-[10px] text-slate-400 font-mono block">Radiologist: {parsed.radiologyResults.performed_by}</span>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Section 5: Treatment Plan Summary */}
                            {parsed.treatmentPlanText && (
                              <div className="bg-sky-50/80 border border-sky-200/80 rounded-2xl p-3.5 text-xs text-sky-950 space-y-1">
                                <span className="text-[10px] font-black uppercase tracking-wider text-sky-800 flex items-center gap-1">
                                  <Sparkles className="w-3.5 h-3.5 text-sky-600" />
                                  Doctor Treatment Plan & Next Steps:
                                </span>
                                <p className="leading-relaxed font-medium">{parsed.treatmentPlanText}</p>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: Lab Tests */}
              {activeTab === 'labs' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <FlaskConical className="w-5 h-5 text-amber-600" />
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-800">
                        Diagnostic Pathology & Laboratory Tests
                      </h3>
                    </div>
                    <span className="text-xs text-slate-500">Ordered pathology investigations</span>
                  </div>

                  {labRequestsList.length === 0 ? (
                    <div className="bg-white rounded-2xl p-10 text-center border border-slate-200 text-slate-400">
                      <FlaskConical className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="text-sm font-semibold">No laboratory test orders recorded for this patient.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {labRequestsList.map((l: any) => (
                        <div key={l.id} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3 text-xs hover:border-amber-300 transition-all">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                            <div className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                              <FlaskConical className="w-4 h-4 text-amber-600" />
                              {l.test_names}
                            </div>
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              (l.status === 'Completed' || l.status === 'Done' || l.status === 'Finalized' || l.status === 'Prescribed')
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}>
                              {l.status}
                            </span>
                          </div>

                          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                            <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Analysis / Findings:</span>
                            <p className="text-slate-800 whitespace-pre-line leading-relaxed font-medium">
                              {l.results_summary || 'Findings pending from laboratory analysis'}
                            </p>
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                            <span>Urgency: <strong className="text-slate-700">{l.urgency || 'Normal'}</strong></span>
                            <span>{new Date(l.created_at).toLocaleDateString()}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 6: Radiology */}
              {activeTab === 'radiology' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Scan className="w-5 h-5 text-purple-600" />
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-800">
                        X-Ray, CT & Radiology Scans
                      </h3>
                    </div>
                    <span className="text-xs text-slate-500">Medical imaging & diagnostic radiology</span>
                  </div>

                  {radiologyRequestsList.length === 0 ? (
                    <div className="bg-white rounded-2xl p-10 text-center border border-slate-200 text-slate-400">
                      <Scan className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="text-sm font-semibold">No radiology examinations recorded for this patient.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {radiologyRequestsList.map((rad: any) => (
                        <div key={rad.id} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3 text-xs hover:border-purple-300 transition-all">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                            <div className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                              <Scan className="w-4 h-4 text-purple-600" />
                              {rad.scan_type} ({rad.body_part || 'General'})
                            </div>
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              (rad.status === 'Completed' || rad.status === 'Done' || rad.status === 'Finalized' || rad.status === 'Prescribed')
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-blue-50 text-blue-700 border border-blue-200'
                            }`}>
                              {rad.status}
                            </span>
                          </div>

                          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                            <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Imaging Findings & Conclusion:</span>
                            <p className="text-slate-800 leading-relaxed font-medium">
                              {rad.findings || 'Imaging acquisition and radiologist interpretation in progress'}
                            </p>
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                            <span>Type: <strong className="text-slate-700">{rad.scan_type}</strong></span>
                            <span>{new Date(rad.created_at).toLocaleDateString()}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 7: Prescriptions */}
              {activeTab === 'prescriptions' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Pill className="w-5 h-5 text-emerald-600" />
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-800">
                        Prescription & Pharmacy History
                      </h3>
                    </div>
                    <span className="text-xs text-slate-500">e-Prescriptions & dispensed medications</span>
                  </div>

                  {prescriptionsList.length === 0 ? (
                    <div className="bg-white rounded-2xl p-10 text-center border border-slate-200 text-slate-400">
                      <Pill className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="text-sm font-semibold">No prescriptions recorded for this patient.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {prescriptionsList.map((rx: any) => (
                        <div key={rx.id} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-2.5 text-xs hover:border-emerald-300 transition-all">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <span className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                              <Pill className="w-4 h-4 text-emerald-600" />
                              {rx.medication}
                            </span>
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              (rx.dispense_status === 'DISPENSED' || rx.dispense_status === 'COMPLETED' || rx.status === 'DISPENSED')
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-teal-50 text-teal-700 border border-teal-200'
                            }`}>
                              {rx.dispense_status || rx.status || 'PENDING'}
                            </span>
                          </div>

                          <div className="space-y-1">
                            <p className="text-[12px] text-slate-700">
                              Dosage: <strong className="text-slate-900">{rx.dosage}</strong> &bull; {rx.duration || '7 Days'}
                            </p>
                            {rx.instructions && (
                              <p className="text-[11px] text-slate-500 italic bg-slate-50 p-2 rounded-lg">
                                {rx.instructions}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-100">
                            <span>Doctor: {rx.doctor_name || 'Attending Physician'}</span>
                            <span className="font-mono">{new Date(rx.created_at).toLocaleDateString()}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 8: Billing */}
              {activeTab === 'payments' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <CreditCard className="w-5 h-5 text-emerald-600" />
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-800">
                        Billing Invoices, Payments & Receipts
                      </h3>
                    </div>
                    <span className="text-xs text-slate-500">Financial transaction history</span>
                  </div>

                  {paymentsList.length === 0 ? (
                    <div className="bg-white rounded-2xl p-10 text-center border border-slate-200 text-slate-400">
                      <CreditCard className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="text-sm font-semibold">No billing receipts recorded for this patient.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {paymentsList.map((p: any) => (
                        <div key={p.id} className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm flex items-center justify-between gap-4 text-xs hover:border-slate-300 transition-all">
                          <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center font-bold shrink-0">
                              <DollarSign className="w-5 h-5" />
                            </div>
                            <div>
                              <div className="font-extrabold text-slate-900 text-sm">
                                {p.services_summary || p.service_type || 'Hospital Consultation & Medical Care'}
                              </div>
                              <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                                Invoice: <strong className="text-slate-700">{p.invoice_no || 'INV-001'}</strong> &bull; Method: <strong className="text-slate-700">{p.payment_method || 'Cash'}</strong> &bull; {new Date(p.created_at).toLocaleDateString()}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="font-black text-slate-900 text-base sm:text-lg">${p.amount}</div>
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              p.status?.toLowerCase() === 'paid'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}>
                              {p.status || 'PAID'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 bg-white border-t border-slate-200 flex items-center justify-between text-xs shrink-0">
          <div className="flex items-center gap-2 text-slate-500 font-mono text-[11px]">
            <Building2 className="w-4 h-4 text-slate-400" />
            <span>Permanent Hospital Patient ID: <strong className="text-slate-800 font-bold">{patient.patient_id || patientId}</strong></span>
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer shadow-md transition-all active:scale-95"
          >
            Close Record
          </button>
        </div>

      </div>
    </div>
  )

  if (typeof document === 'undefined') return null
  return createPortal(modalContent, document.body)
}
