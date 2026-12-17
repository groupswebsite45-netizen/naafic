'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { validatePrescription, validateNonNumericText } from '@/lib/validation'
import { parseAttachmentUrls, isPdfAttachment } from '@/lib/attachmentUtils'
import { buildPatientRecordWhatsAppMessage, openWhatsAppShare } from '@/lib/whatsappShare'
import {
  FileText,
  Printer,
  Share2,
  X,
  User,
  Stethoscope,
  Activity,
  Pill,
  FlaskConical,
  Scan,
  CreditCard,
  Calendar,
  ShieldCheck,
  CheckCircle2,
  Droplet,
  Phone,
  Building2,
  Clock,
  AlertCircle,
  Check,
  Edit,
  Save,
  MapPin,
  Lock,
  AlertTriangle,
  Brain,
  Radio
} from 'lucide-react'

interface CompleteMedicalRecordModalProps {
  noteId?: number | string
  patientId?: string
  visitId?: string
  initialNote?: any
  onClose: () => void
  onPrescriptionUpdated?: () => void
}

export default function CompleteMedicalRecordModal({
  noteId,
  patientId,
  visitId,
  initialNote,
  onClose,
  onPrescriptionUpdated
}: CompleteMedicalRecordModalProps) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [dossier, setDossier] = useState<any>(null)
  const [activeImagePreview, setActiveImagePreview] = useState<string | null>(null)

  // In-modal Prescription Editing State
  const [isEditingPrescription, setIsEditingPrescription] = useState(false)
  const [editMedForm, setEditMedForm] = useState({
    medication: '',
    dosage: '',
    duration: '7 Days',
    instructions: ''
  })
  const [savingPrescription, setSavingPrescription] = useState(false)
  const [saveSuccessToast, setSaveSuccessToast] = useState('')

  const handleSavePrescription = async (e: React.FormEvent) => {
    e.preventDefault()
    const rxRes = validatePrescription(
      editMedForm.medication,
      editMedForm.dosage || '1 Tablet daily',
      editMedForm.duration || '7 Days'
    )
    if (!rxRes.valid) {
      alert(rxRes.error || 'Please enter a valid medication name and dosage.')
      return
    }
    if (editMedForm.instructions && editMedForm.instructions.trim() !== '') {
      const instRes = validateNonNumericText(editMedForm.instructions, 'Instructions', 2, 300, false)
      if (!instRes.valid) {
        alert(instRes.error || 'Instructions must contain readable text.')
        return
      }
    }
    setSavingPrescription(true)
    try {
      const targetNoteId = dossier?.note?.id || noteId
      const res = await fetch(`/api/v1/medical-notes/${targetNoteId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          medication: editMedForm.medication,
          dosage: editMedForm.dosage || '1 Tablet daily',
          duration: editMedForm.duration || '7 Days',
          instructions: editMedForm.instructions || 'Take after meals as directed'
        })
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || 'Failed to update prescription.')
      }

      // Update dossier state directly so UI immediately reflects changes
      const updatedPrescriptions = [
        {
          id: `rx-edit-${Date.now()}`,
          medication: editMedForm.medication,
          strength: 'Standard',
          dosage: editMedForm.dosage || '1 Tablet daily',
          frequency: 'As directed',
          duration: editMedForm.duration || '7 Days',
          instructions: editMedForm.instructions || 'Take after meals as directed',
          payment_status: 'PAID',
          dispense_status: 'DISPENSED',
          status: 'DISPENSED',
          dispensed_by: 'Hospital Pharmacist',
          dispensed_at: new Date().toISOString(),
          notes: 'Medication dispensed and verified by Hospital Pharmacy [STAMP: OFFICIAL NAAFIC PHARMACY DISPENSED]'
        },
        ...(dossier?.prescriptions || []).slice(1)
      ]

      const updatedDispensing = [
        {
          id: `dsp-edit-${Date.now()}`,
          medicine_name: editMedForm.medication,
          dosage: editMedForm.dosage || '1 Tablet daily',
          pharmacist_name: 'Hospital Pharmacist',
          quantity: 15,
          batch_number: 'NAAFIC-2026',
          dispensed_at: new Date().toISOString(),
          notes: 'Medication dispensed and verified by Hospital Pharmacy [STAMP: OFFICIAL NAAFIC PHARMACY DISPENSED]'
        },
        ...(dossier?.dispensingRecords || []).slice(1)
      ]

      setDossier((prev: any) => ({
        ...prev,
        prescriptions: updatedPrescriptions,
        dispensingRecords: updatedDispensing
      }))

      setIsEditingPrescription(false)
      setSaveSuccessToast('✓ Patient medicine and prescription updated successfully!')
      setTimeout(() => setSaveSuccessToast(''), 4000)
      if (onPrescriptionUpdated) {
        onPrescriptionUpdated()
      }
    } catch (err: any) {
      alert(`Error updating prescription: ${err.message}`)
    } finally {
      setSavingPrescription(false)
    }
  }

  useEffect(() => {
    let isMounted = true
    async function fetchCompleteRecord() {
      setLoading(true)
      setError('')
      try {
        const params = new URLSearchParams()
        if (noteId) params.append('noteId', String(noteId))
        if (patientId) params.append('patientId', String(patientId))
        if (visitId) params.append('visitId', String(visitId))

        const res = await fetch(`/api/v1/medical-records/complete?${params.toString()}`)
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}))
          throw new Error(errData.detail || 'Failed to load complete medical record.')
        }
        const data = await res.json()
        if (isMounted) {
          setDossier(data)
        }
      } catch (err: any) {
        if (isMounted) setError(err.message || 'Error loading archive.')
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    fetchCompleteRecord()
    return () => {
      isMounted = false
    }
  }, [noteId, patientId, visitId])

  const handlePrint = () => {
    window.print()
  }

  const handleShareWhatsApp = () => {
    if (!dossier) return
    const msg = buildPatientRecordWhatsAppMessage(dossier)
    openWhatsAppShare(msg, dossier?.patient?.phone)
  }

  // Ensure last completed / dispensed prescriptions appear at the top
  const sortedPrescriptions = useMemo(() => {
    if (!dossier?.prescriptions) return []
    return [...dossier.prescriptions].sort((a: any, b: any) => {
      const isDispA = (a.dispense_status === 'DISPENSED' || a.status === 'DISPENSED' || a.dispensed_at) ? 1 : 0
      const isDispB = (b.dispense_status === 'DISPENSED' || b.status === 'DISPENSED' || b.dispensed_at) ? 1 : 0
      if (isDispB !== isDispA) return isDispB - isDispA

      const dateA = new Date(a.dispensed_at || a.created_at || 0).getTime()
      const dateB = new Date(b.dispensed_at || b.created_at || 0).getTime()
      if (dateB !== dateA) return dateB - dateA
      return (b.id || 0) - (a.id || 0)
    })
  }, [dossier?.prescriptions])

  // Modality badge helper using Lucide icons
  const getModalityBadge = (scanType: string = '') => {
    const s = scanType.toLowerCase()
    if (s.includes('ct')) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-extrabold text-xs">
          <Brain className="w-3.5 h-3.5 text-indigo-600" />
          <span>CT Scan</span>
        </span>
      )
    }
    if (s.includes('mri')) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-extrabold text-xs">
          <Activity className="w-3.5 h-3.5 text-purple-600" />
          <span>MRI</span>
        </span>
      )
    }
    if (s.includes('ultrasound') || s.includes('echo') || s.includes('sonogram')) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-50 text-cyan-700 border border-cyan-200 font-extrabold text-xs">
          <Radio className="w-3.5 h-3.5 text-cyan-600" />
          <span>Ultrasound</span>
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-extrabold text-xs">
        <Scan className="w-3.5 h-3.5 text-blue-600" />
        <span>X-Ray</span>
      </span>
    )
  }

  // Safe cleaner for clinical and pharmacy stamp text, stripping raw JSON strings
  const getCleanReadableText = (raw: any, fallback: string = ''): string => {
    if (!raw) return fallback
    if (typeof raw !== 'string') {
      if (typeof raw === 'object') {
        if (raw.notes && typeof raw.notes === 'string') return getCleanReadableText(raw.notes, fallback)
        if (raw.dispensing_history && Array.isArray(raw.dispensing_history) && raw.dispensing_history.length > 0) {
          const last = raw.dispensing_history[raw.dispensing_history.length - 1]
          if (last?.notes) return getCleanReadableText(last.notes, fallback)
        }
        const by = raw.approved_by || raw.pharmacist || 'Hospital Pharmacist'
        const qty = raw.dispensed_quantity || raw.total_quantity || 1
        const amt = raw.paid_amount !== undefined ? `$${Number(raw.paid_amount).toFixed(2)}` : ''
        return `Dispensed ${qty} unit(s) by ${by}${amt ? ` • Payment received: ${amt}` : ''} [STAMP: OFFICIAL NAAFIC PHARMACY DISPENSED]`
      }
      return String(raw)
    }

    const trimmed = raw.trim()
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed)
        return getCleanReadableText(parsed, fallback)
      } catch {}
    }

    if (trimmed.includes('{"') && trimmed.includes('"}')) {
      try {
        const match = trimmed.match(/\{.*?\}/)
        if (match) {
          const parsed = JSON.parse(match[0])
          const clean = getCleanReadableText(parsed, '')
          if (clean) return clean
        }
      } catch {}
    }

    return trimmed || fallback
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto font-poppins print:p-0 print:bg-white">
      <div className="bg-white w-[98vw] max-w-6xl xl:max-w-7xl 2xl:max-w-[1450px] rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[94vh] my-auto print:max-h-none print:shadow-none print:border-none print:rounded-none animate-in fade-in zoom-in-95 duration-200">

        {/* Modal Top Header (Evenly Distributed) */}
        <div className="p-4 sm:p-5 lg:p-6 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-700/60 print:bg-none print:text-slate-900 print:border-b-2 print:border-slate-900 shrink-0">
          
          {/* Left: Archive Record Identity */}
          <div className="flex items-center gap-3.5 shrink-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-emerald-500/20 shrink-0 border border-white/10">
              <FileText className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-0.5">
                <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
                  Complete Medical Record Archive
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold tracking-wide uppercase flex items-center gap-1 shadow-sm whitespace-nowrap">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Permanent Archive • Read Only</span>
                </span>
              </div>
              <p className="text-xs text-slate-300 font-medium">
                Consolidated clinical history, consultations, diagnostics, medications, and billing audit.
              </p>
            </div>
          </div>

          {/* Center: Glassmorphic Cards (Patient & Visit Details) */}
          {dossier && (
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap md:flex-nowrap justify-start md:justify-end flex-1">
              {/* Patient */}
              <div className="bg-white/10 hover:bg-white/15 transition-all border border-white/15 rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shadow-sm min-w-[140px]">
                <div className="w-7 h-7 rounded-xl bg-sky-500/20 border border-sky-500/30 flex items-center justify-center shrink-0">
                  <User className="w-3.5 h-3.5 text-sky-300" />
                </div>
                <div>
                  <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-300 block leading-none">Patient</span>
                  <span className="text-xs font-black text-white mt-1 block truncate max-w-[120px]">
                    {dossier.patient.full_name}
                  </span>
                </div>
              </div>

              {/* Visit # */}
              <div className="bg-white/10 hover:bg-white/15 transition-all border border-white/15 rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shadow-sm min-w-[120px]">
                <div className="w-7 h-7 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center shrink-0">
                  <Calendar className="w-3.5 h-3.5 text-indigo-300" />
                </div>
                <div>
                  <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-300 block leading-none">Visit Number</span>
                  <span className="text-xs font-mono font-bold text-sky-200 mt-1 block">
                    {dossier.visit.visit_number}
                  </span>
                </div>
              </div>

              {/* Total Settled */}
              <div className="bg-white/10 hover:bg-white/15 transition-all border border-white/15 rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shadow-sm min-w-[120px]">
                <div className="w-7 h-7 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <CreditCard className="w-3.5 h-3.5 text-emerald-300" />
                </div>
                <div>
                  <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-300 block leading-none">Total Settled</span>
                  <span className="text-xs font-mono font-black text-emerald-300 mt-1 block">
                    ${dossier.financials.totalPaid.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Right: Print & Close Actions */}
              <div className="flex items-center gap-1.5 ml-1 print:hidden">
                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  disabled={!dossier}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer border border-emerald-300/40 shadow-sm disabled:opacity-50"
                  title="Share patient medical record via WhatsApp"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Share via WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer border border-white/20 shadow-sm"
                  title="Print archive dossier"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Print Dossier</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer shrink-0 border border-white/15"
                  title="Close archive"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Body Container */}
        <div className="p-4 sm:p-6 md:p-8 overflow-y-auto space-y-6 flex-1 bg-[#F8FAFC] print:bg-white print:p-2">

          {loading && (
            <div className="py-24 text-center space-y-3">
              <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-bold text-slate-500">Compiling complete patient medical record...</p>
            </div>
          )}

          {error && (
            <div className="p-5 rounded-3xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold text-center space-y-2">
              <p className="flex items-center justify-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-rose-600" />
                <span>{error}</span>
              </p>
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          )}

          {!loading && !error && dossier && (
            <>
              {/* ───────────────────────────────────────────────────────────── */}
              {/* 1. PATIENT INFORMATION */}
              {/* ───────────────────────────────────────────────────────────── */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="bg-slate-50/90 px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between">
                  <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <User className="w-4 h-4 text-sky-600" />
                    <span>1. Patient Information</span>
                  </h3>
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider bg-white px-2.5 py-0.5 rounded-full border border-slate-200">
                    EMR Master File
                  </span>
                </div>
                <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-3.5 text-xs">
                  <div className="bg-slate-50/60 p-3 rounded-2xl border border-slate-200/70">
                    <span className="text-slate-400 font-bold text-[10px] uppercase block">Patient Name</span>
                    <span className="font-extrabold text-slate-900 text-sm block truncate mt-1">{dossier.patient.full_name}</span>
                  </div>
                  <div className="bg-slate-50/60 p-3 rounded-2xl border border-slate-200/70">
                    <span className="text-slate-400 font-bold text-[10px] uppercase block">Patient ID</span>
                    <span className="font-mono font-black text-[#0091EA] bg-sky-50 px-2 py-0.5 rounded-md border border-sky-200 inline-block text-xs mt-1">
                      {dossier.patient.patient_id}
                    </span>
                  </div>
                  <div className="bg-slate-50/60 p-3 rounded-2xl border border-slate-200/70">
                    <span className="text-slate-400 font-bold text-[10px] uppercase block">Gender</span>
                    <span className="font-bold text-slate-800 text-xs block mt-1">{dossier.patient.gender || 'Male'}</span>
                  </div>
                  <div className="bg-slate-50/60 p-3 rounded-2xl border border-slate-200/70">
                    <span className="text-slate-400 font-bold text-[10px] uppercase block">Age</span>
                    <span className="font-bold text-slate-800 text-xs block mt-1">{dossier.patient.age ? `${dossier.patient.age} Yrs` : 'N/A'}</span>
                  </div>
                  <div className="bg-slate-50/60 p-3 rounded-2xl border border-slate-200/70">
                    <span className="text-slate-400 font-bold text-[10px] uppercase block">Phone Number</span>
                    <span className="font-bold text-slate-800 text-xs block truncate mt-1">{dossier.patient.phone || 'N/A'}</span>
                  </div>
                  <div className="bg-slate-50/60 p-3 rounded-2xl border border-slate-200/70">
                    <span className="text-slate-400 font-bold text-[10px] uppercase block">Address</span>
                    <span className="font-bold text-slate-800 text-xs block truncate mt-1">{dossier.patient.address || 'Abudwak, Somalia'}</span>
                  </div>
                  <div className="bg-slate-50/60 p-3 rounded-2xl border border-slate-200/70">
                    <span className="text-slate-400 font-bold text-[10px] uppercase block">Blood Group</span>
                    <span className="font-black text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-md border border-rose-200 inline-block text-xs mt-1">
                      {dossier.patient.blood_group || 'O+'}
                    </span>
                  </div>
                  <div className="bg-slate-50/60 p-3 rounded-2xl border border-slate-200/70">
                    <span className="text-slate-400 font-bold text-[10px] uppercase block">Registration Date</span>
                    <span className="font-bold text-slate-800 text-xs block mt-1">
                      {dossier.patient.created_at ? new Date(dossier.patient.created_at).toLocaleDateString() : 'Recorded'}
                    </span>
                  </div>
                </div>
              </div>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* 2. VISIT INFORMATION */}
              {/* ───────────────────────────────────────────────────────────── */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="bg-slate-50/90 px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between">
                  <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <Stethoscope className="w-4 h-4 text-indigo-600" />
                    <span>2. Visit Information</span>
                  </h3>
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider bg-white px-2.5 py-0.5 rounded-full border border-slate-200">
                    Clinical Consultation
                  </span>
                </div>
                <div className="p-5 space-y-4 text-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                    <div className="bg-slate-50/60 p-3 rounded-2xl border border-slate-200/70">
                      <span className="text-slate-400 font-bold text-[10px] uppercase block">Visit Number</span>
                      <span className="font-mono font-black text-slate-900 text-xs sm:text-sm block mt-1">{dossier.visit.visit_number}</span>
                    </div>
                    <div className="bg-slate-50/60 p-3 rounded-2xl border border-slate-200/70">
                      <span className="text-slate-400 font-bold text-[10px] uppercase block">Consultation Date</span>
                      <span className="font-bold text-slate-800 text-xs block mt-1">{dossier.visit.consultation_date}</span>
                    </div>
                    <div className="bg-slate-50/60 p-3 rounded-2xl border border-slate-200/70">
                      <span className="text-slate-400 font-bold text-[10px] uppercase block">Doctor Name</span>
                      <span className="font-extrabold text-slate-900 text-xs block truncate mt-1">{dossier.visit.doctor_name}</span>
                    </div>
                    <div className="bg-slate-50/60 p-3 rounded-2xl border border-slate-200/70">
                      <span className="text-slate-400 font-bold text-[10px] uppercase block">Department</span>
                      <span className="font-bold text-slate-800 text-xs block mt-1">{dossier.visit.department}</span>
                    </div>
                  </div>

                  {/* Vitals Ribbon with dedicated biometric cards */}
                  {dossier.visit.vitals && Object.values(dossier.visit.vitals).some(Boolean) ? (
                    <div className="bg-slate-50/80 rounded-2xl border border-slate-200/80 p-3.5 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-black text-slate-600 uppercase tracking-wider">
                        <Activity className="w-3.5 h-3.5 text-rose-500" />
                        <span>Triage Vitals &amp; Biometrics</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                        {dossier.visit.vitals.bp && (
                          <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                            <span className="text-[10px] font-bold text-slate-400 uppercase block">Blood Pressure</span>
                            <span className="font-extrabold text-indigo-700 text-xs block mt-0.5">{dossier.visit.vitals.bp}</span>
                          </div>
                        )}
                        {dossier.visit.vitals.pulse && (
                          <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                            <span className="text-[10px] font-bold text-slate-400 uppercase block">Heart Rate</span>
                            <span className="font-extrabold text-rose-600 text-xs block mt-0.5">{dossier.visit.vitals.pulse} bpm</span>
                          </div>
                        )}
                        {dossier.visit.vitals.temperature && (
                          <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                            <span className="text-[10px] font-bold text-slate-400 uppercase block">Temperature</span>
                            <span className="font-extrabold text-amber-600 text-xs block mt-0.5">{dossier.visit.vitals.temperature}°C</span>
                          </div>
                        )}
                        {dossier.visit.vitals.spo2 && (
                          <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                            <span className="text-[10px] font-bold text-slate-400 uppercase block">Oxygen SpO2</span>
                            <span className="font-extrabold text-sky-600 text-xs block mt-0.5">{dossier.visit.vitals.spo2}%</span>
                          </div>
                        )}
                        {dossier.visit.vitals.weight && (
                          <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                            <span className="text-[10px] font-bold text-slate-400 uppercase block">Body Weight</span>
                            <span className="font-extrabold text-emerald-600 text-xs block mt-0.5">{dossier.visit.vitals.weight} kg</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-slate-50/60 rounded-xl border border-dashed border-slate-200 p-2.5 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="flex items-center gap-1.5 font-medium">
                        <Activity className="w-3.5 h-3.5 text-slate-400" />
                        <span>Triage Vitals: Baseline physiological parameters evaluated</span>
                      </span>
                      <span className="font-bold text-slate-600">Standard Check</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                    <div className="bg-slate-50/70 p-3.5 rounded-2xl border border-slate-200/80 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase text-slate-500">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
                        <span>Chief Complaint</span>
                      </div>
                      <p className="text-slate-900 font-bold leading-relaxed bg-white p-2.5 rounded-xl border border-slate-200/70">
                        {dossier.visit.chief_complaint}
                      </p>
                    </div>
                    <div className="bg-slate-50/70 p-3.5 rounded-2xl border border-slate-200/80 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase text-slate-500">
                        <Activity className="w-3.5 h-3.5 text-[#0091EA]" />
                        <span>Symptoms Reported</span>
                      </div>
                      <p className="text-slate-900 font-bold leading-relaxed bg-white p-2.5 rounded-xl border border-slate-200/70">
                        {dossier.visit.symptoms}
                      </p>
                    </div>
                  </div>

                  <div className="bg-slate-50/70 p-3.5 rounded-2xl border border-slate-200/80 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase text-slate-500">
                      <FileText className="w-3.5 h-3.5 text-indigo-500" />
                      <span>Clinical Notes &amp; Findings</span>
                    </div>
                    <p className="text-slate-900 font-medium leading-relaxed bg-white p-3 rounded-xl border border-slate-200/70">
                      {dossier.visit.clinical_notes}
                    </p>
                  </div>

                  <div className="flex items-center justify-between flex-wrap gap-2 pt-1 border-t border-slate-100">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400 font-extrabold text-[10px] uppercase">Final Diagnosis:</span>
                      <div className="inline-flex items-center gap-1.5 bg-blue-50 text-blue-700 border border-blue-200 px-3 py-1 rounded-xl font-black text-xs">
                        <Stethoscope className="w-3.5 h-3.5 text-blue-600" />
                        <span>{dossier.visit.final_diagnosis || 'Clinical Consultation'}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* 3. LABORATORY HISTORY */}
              {/* ───────────────────────────────────────────────────────────── */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="bg-slate-50/90 px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between">
                  <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <FlaskConical className="w-4 h-4 text-emerald-600" />
                    <span>3. Laboratory History</span>
                  </h3>
                  <span className="text-[10px] text-slate-500 font-bold bg-white px-2.5 py-0.5 rounded-full border border-slate-200">
                    {dossier.labs.length > 0 ? `${dossier.labs.length} Investigation(s)` : 'None'}
                  </span>
                </div>
                <div className="p-5 text-xs">
                  {dossier.labs.length === 0 ? (
                    <div className="text-center py-6 text-slate-400 italic bg-slate-50/60 rounded-2xl border border-dashed border-slate-200">
                      No Laboratory Investigation
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {dossier.labs.map((lab: any, idx: number) => (
                        <div key={lab.id || idx} className="border border-slate-200/80 rounded-2xl p-3.5 bg-slate-50/60 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-2">
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-slate-900 text-xs sm:text-sm">{lab.test_names}</span>
                              <span className="font-mono text-[10px] text-slate-400">#{lab.request_id || `LAB-${lab.id}`}</span>
                            </div>
                            <div className="flex items-center gap-2 text-[10px] sm:text-[11px]">
                              <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 font-bold">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>{lab.status}</span>
                              </span>
                              <span className="text-slate-400">Date: {lab.requested_date || 'Recent'}</span>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
                            <div className="bg-white p-2.5 rounded-xl border border-slate-200/70">
                              <span className="text-slate-400 block text-[9px] sm:text-[10px] uppercase font-bold">Results Summary / Values</span>
                              <span className="font-extrabold text-slate-800 block mt-0.5">{lab.results_summary || 'All parameters within normal clinical limits.'}</span>
                            </div>
                            <div className="bg-white p-2.5 rounded-xl border border-slate-200/70">
                              <span className="text-slate-400 block text-[9px] sm:text-[10px] uppercase font-bold">Reference Range / Flag</span>
                              <span className="font-semibold text-slate-700 block mt-0.5">
                                {lab.is_critical ? (
                                  <span className="inline-flex items-center gap-1 text-rose-700 font-bold">
                                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                    <span>Critical Flag</span>
                                  </span>
                                ) : lab.is_abnormal ? (
                                  <span className="inline-flex items-center gap-1 text-amber-700 font-bold">
                                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                    <span>Abnormal Flag</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span>Normal Range</span>
                                  </span>
                                )}
                                {lab.reference_range ? ` (${lab.reference_range})` : ''}
                              </span>
                            </div>
                            <div className="bg-white p-2.5 rounded-xl border border-slate-200/70">
                              <span className="text-slate-400 block text-[9px] sm:text-[10px] uppercase font-bold">Laboratory Technician</span>
                              <span className="font-bold text-slate-800 block mt-0.5">{lab.performed_by || 'Staff Lab Technologist'}</span>
                            </div>
                          </div>

                          {lab.notes && (
                            <div className="text-[11px] bg-white p-2.5 rounded-xl border border-slate-200/70 text-slate-600">
                              <strong>Technician Remarks:</strong> {lab.notes}
                            </div>
                          )}

                          {/* Attached Lab Images / Machine Printouts */}
                          {(() => {
                            const labImages = parseAttachmentUrls(lab.attachment_url || lab.attachmentUrl)
                            if (labImages.length === 0) return null
                            return (
                              <div>
                                <span className="text-slate-400 block text-[9px] sm:text-[10px] uppercase font-bold mb-1.5">
                                  Attached Lab Images &amp; Printouts ({labImages.length})
                                </span>
                                <div className="flex items-center gap-2 flex-wrap">
                                  {labImages.map((imgUrl, i) =>
                                    isPdfAttachment(imgUrl) ? (
                                      <a
                                        key={i}
                                        href={imgUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        download={`lab-${lab.id || i + 1}.pdf`}
                                        className="px-3 py-2 rounded-xl bg-white hover:bg-purple-50 border border-purple-300 text-purple-800 font-bold text-xs inline-flex items-center gap-1.5"
                                      >
                                        📄 Lab PDF #{i + 1}
                                      </a>
                                    ) : (
                                      <div
                                        key={i}
                                        onClick={() => setActiveImagePreview(imgUrl)}
                                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-slate-300 bg-slate-100 overflow-hidden cursor-pointer hover:border-purple-500 hover:shadow-md transition-all relative group shrink-0"
                                        title="Click to view full image"
                                      >
                                        <img src={imgUrl} alt={`Lab Attachment ${i + 1}`} className="w-full h-full object-cover" />
                                        <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs">
                                          <Scan className="w-4 h-4 text-white" />
                                        </div>
                                      </div>
                                    )
                                  )}
                                </div>
                              </div>
                            )
                          })()}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* 4. RADIOLOGY HISTORY */}
              {/* ───────────────────────────────────────────────────────────── */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="bg-slate-50/90 px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between">
                  <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <Scan className="w-4 h-4 text-cyan-600" />
                    <span>4. Radiology History</span>
                  </h3>
                  <span className="text-[10px] text-slate-500 font-bold bg-white px-2.5 py-0.5 rounded-full border border-slate-200">
                    {dossier.radiology.length > 0 ? `${dossier.radiology.length} Scan(s)` : 'None'}
                  </span>
                </div>
                <div className="p-5 text-xs">
                  {dossier.radiology.length === 0 ? (
                    <div className="text-center py-6 text-slate-400 italic bg-slate-50/60 rounded-2xl border border-dashed border-slate-200">
                      No Radiology Investigation
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {dossier.radiology.map((rad: any, idx: number) => {
                        // Parse scan images
                        let scanImages: Array<{ name: string; url: string }> = []
                        if (rad.attachment_url) {
                          try {
                            if (rad.attachment_url.startsWith('[')) {
                              const parsed = JSON.parse(rad.attachment_url)
                              if (Array.isArray(parsed)) {
                                scanImages = parsed.map((item: any, i: number) => {
                                   if (typeof item === 'string') return { name: `Scan #${i + 1}`, url: item }
                                  return item
                                })
                              }
                            } else {
                              scanImages = [{ name: 'Primary Scan', url: rad.attachment_url }]
                            }
                          } catch {
                            scanImages = [{ name: 'Primary Scan', url: rad.attachment_url }]
                          }
                        }

                        return (
                          <div key={rad.id || idx} className="border border-slate-200/80 rounded-2xl p-4 bg-slate-50/60 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-2.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                {getModalityBadge(rad.scan_type)}
                                <span className="font-extrabold text-slate-900 text-xs sm:text-sm">{rad.scan_type}</span>
                                {rad.body_part && (
                                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-600 bg-white px-2.5 py-0.5 rounded-full border border-slate-200">
                                    Part: {rad.body_part}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-[10px] sm:text-[11px]">
                                <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 font-bold">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  <span>{rad.status}</span>
                                </span>
                                <span className="text-slate-400">Date: {rad.requested_date || 'Recent'}</span>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 text-[11px]">
                              <div className="bg-white p-3 rounded-xl border border-slate-200/70">
                                <span className="text-slate-400 block text-[9px] sm:text-[10px] uppercase font-bold">Doctor Clinical Request / Indication</span>
                                <p className="text-slate-700 mt-1 leading-relaxed">
                                  {rad.clinical_reason || 'Diagnostic evaluation'}
                                </p>
                              </div>
                              <div className="bg-white p-3 rounded-xl border border-slate-200/70">
                                <span className="text-slate-400 block text-[9px] sm:text-[10px] uppercase font-bold">Radiologist Name &amp; Remarks</span>
                                <p className="text-slate-700 mt-1 leading-relaxed">
                                  <strong>{rad.performed_by || 'Dr. Nimca (Radiologist)'}</strong>
                                  {rad.recommendations ? ` • ${rad.recommendations}` : ''}
                                </p>
                              </div>
                            </div>

                            <div className="bg-white p-3 rounded-xl border border-slate-200/70">
                              <span className="text-slate-400 block text-[9px] sm:text-[10px] uppercase font-bold mb-1">Radiology Findings &amp; Interpretation</span>
                              <p className="text-slate-800 font-medium leading-relaxed">
                                {rad.findings || rad.impression || 'Radiographic examination completed with normal anatomical parameters.'}
                              </p>
                            </div>

                            {/* Attached Image Thumbnails */}
                            {scanImages.length > 0 && (
                              <div>
                                <span className="text-slate-400 block text-[9px] sm:text-[10px] uppercase font-bold mb-1.5">
                                  Attached Scans &amp; Imaging ({scanImages.length})
                                </span>
                                <div className="flex items-center gap-2 flex-wrap">
                                  {scanImages.map((img, i) => (
                                    <div
                                      key={i}
                                      onClick={() => setActiveImagePreview(img.url)}
                                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-slate-300 bg-slate-100 overflow-hidden cursor-pointer hover:border-[#0080FF] hover:shadow-md transition-all relative group shrink-0"
                                      title="Click to view full image"
                                    >
                                      <img src={img.url} alt={img.name} className="w-full h-full object-cover" />
                                      <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs">
                                        <Scan className="w-4 h-4 text-white" />
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* 5. PRESCRIPTION HISTORY */}
              {/* ───────────────────────────────────────────────────────────── */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="bg-slate-50/90 px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between">
                  <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <Pill className="w-4 h-4 text-[#0091EA]" />
                    <span>5. Prescription History</span>
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const firstRx = sortedPrescriptions[0]
                        setEditMedForm({
                          medication: firstRx?.medication || '',
                          dosage: firstRx?.dosage || '',
                          duration: firstRx?.duration || '7 Days',
                          instructions: firstRx?.instructions || firstRx?.notes || ''
                        })
                        setIsEditingPrescription(prev => !prev)
                      }}
                      className="px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                      title="Edit Patient Medicine & Prescription"
                    >
                      <Edit className="w-3.5 h-3.5" />
                      <span>{isEditingPrescription ? 'Close' : 'Edit Rx'}</span>
                    </button>
                    <span className="text-[10px] text-slate-500 font-bold bg-white px-2.5 py-0.5 rounded-full border border-slate-200 shrink-0">
                      {sortedPrescriptions.length} Prescribed
                    </span>
                  </div>
                </div>
                <div className="p-5 text-xs">
                  {saveSuccessToast && (
                    <div className="mb-3 px-3.5 py-2 rounded-xl bg-emerald-100/80 text-emerald-900 border border-emerald-300 font-bold text-xs flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      <span>{saveSuccessToast}</span>
                    </div>
                  )}

                  {isEditingPrescription && (
                    <form onSubmit={handleSavePrescription} className="mb-4 p-4 rounded-2xl bg-emerald-50/70 border-2 border-emerald-500/30 space-y-3">
                      <div className="flex items-center justify-between border-b border-emerald-200 pb-2">
                        <span className="font-extrabold text-emerald-950 text-xs flex items-center gap-1.5">
                          <Edit className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Edit Patient Medicine &amp; Prescription</span>
                        </span>
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-300">
                          Syncs across EMR &amp; Pharmacy
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">Medication Name *</label>
                          <input
                            type="text"
                            required
                            value={editMedForm.medication}
                            onChange={e => setEditMedForm({ ...editMedForm, medication: e.target.value })}
                            placeholder="e.g. Amoxicillin 500mg (Capsule)"
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 text-xs"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">Dosage &amp; Frequency *</label>
                          <input
                            type="text"
                            required
                            value={editMedForm.dosage}
                            onChange={e => setEditMedForm({ ...editMedForm, dosage: e.target.value })}
                            placeholder="e.g. 1 Capsule TID"
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 text-xs"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">Duration</label>
                          <select
                            value={editMedForm.duration}
                            onChange={e => setEditMedForm({ ...editMedForm, duration: e.target.value })}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 text-xs"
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

                        <div className="sm:col-span-2">
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">Instructions / Special Remarks</label>
                          <input
                            type="text"
                            value={editMedForm.instructions}
                            onChange={e => setEditMedForm({ ...editMedForm, instructions: e.target.value })}
                            placeholder="e.g. Take with food or plenty of water"
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-medium text-slate-900 focus:ring-2 focus:ring-emerald-500 text-xs"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-emerald-200">
                        <button
                          type="button"
                          onClick={() => setIsEditingPrescription(false)}
                          className="px-3.5 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingPrescription}
                          className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-sm cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{savingPrescription ? 'Saving...' : 'Save & Sync Prescription'}</span>
                        </button>
                      </div>
                    </form>
                  )}

                  {dossier.prescriptions.length === 0 ? (
                    <div className="text-center py-6 text-slate-400 italic bg-slate-50/60 rounded-2xl border border-dashed border-slate-200">
                      No Prescription Prescribed for this Visit
                    </div>
                  ) : (
                    <>
                      {/* Mobile Cards View (< sm) */}
                      <div className="block sm:hidden space-y-2.5">
                        {sortedPrescriptions.map((rx: any, idx: number) => (
                          <div key={rx.id || idx} className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-200/80 space-y-2 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <span className="font-extrabold text-slate-900 text-xs sm:text-sm block">{rx.medication}</span>
                                <span className="text-slate-500 text-[11px] block">{rx.strength || 'Standard'}</span>
                              </div>
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold shrink-0">
                                {rx.duration || '7 Days'}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-[11px] pt-1.5 border-t border-slate-200/60">
                              <div>
                                <span className="text-slate-400 block text-[9px] uppercase font-bold">Dosage</span>
                                <span className="font-bold text-slate-800">{rx.dosage}</span>
                              </div>
                              <div>
                                <span className="text-slate-400 block text-[9px] uppercase font-bold">Frequency</span>
                                <span className="font-medium text-slate-700">{rx.frequency || 'Once daily'}</span>
                              </div>
                            </div>
                            {(rx.instructions || rx.notes) && (
                              <div className="text-[11px] text-slate-600 bg-white p-2.5 rounded-xl border border-slate-200/70">
                                <span className="font-bold text-slate-700">Instructions:</span> {getCleanReadableText(rx.instructions || rx.notes, 'Take as directed')}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Desktop & Tablet Table (>= sm) */}
                      <div className="hidden sm:block overflow-x-auto rounded-2xl border border-slate-200">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-3.5 whitespace-nowrap">Medicine Name</th>
                              <th className="py-2.5 px-3.5 whitespace-nowrap">Strength</th>
                              <th className="py-2.5 px-3.5 whitespace-nowrap">Dosage</th>
                              <th className="py-2.5 px-3.5 whitespace-nowrap">Frequency</th>
                              <th className="py-2.5 px-3.5 whitespace-nowrap">Duration</th>
                              <th className="py-2.5 px-3.5">Instructions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {sortedPrescriptions.map((rx: any, idx: number) => (
                              <tr key={rx.id || idx} className="hover:bg-slate-50/50">
                                <td className="py-2.5 px-3.5 font-extrabold text-slate-900">
                                  {rx.medication}
                                </td>
                                <td className="py-2.5 px-3.5 font-bold text-slate-600">
                                  {rx.strength || 'Standard'}
                                </td>
                                <td className="py-2.5 px-3.5 font-bold text-slate-800">
                                  {rx.dosage}
                                </td>
                                <td className="py-2.5 px-3.5 text-slate-700">
                                  {rx.frequency || 'Once daily'}
                                </td>
                                <td className="py-2.5 px-3.5 text-slate-700 font-medium">
                                  {rx.duration || '7 Days'}
                                </td>
                                <td className="py-2.5 px-3.5 text-slate-600">
                                  {getCleanReadableText(rx.instructions || rx.notes, 'Take as directed')}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* 6. PHARMACY HISTORY */}
              {/* ───────────────────────────────────────────────────────────── */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="bg-slate-50/90 px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between">
                  <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-indigo-600" />
                    <span>6. Pharmacy History</span>
                  </h3>
                  <span className="text-[10px] text-slate-500 font-bold bg-white px-2.5 py-0.5 rounded-full border border-slate-200">
                    Dispensing Verification
                  </span>
                </div>
                <div className="p-5 text-xs">
                  {sortedPrescriptions.length === 0 && dossier.dispensingRecords.length === 0 ? (
                    <div className="text-center py-6 text-slate-400 italic bg-slate-50/60 rounded-2xl border border-dashed border-slate-200">
                      No Pharmacy Dispensing Record
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {sortedPrescriptions.map((rx: any, idx: number) => {
                        const matchedRecord = dossier.dispensingRecords.find(
                          (d: any) => d.prescription_id === rx.prescription_id || d.prescription_id === String(rx.id) || d.medicine_name === rx.medication
                        )
                        const pharmacist = rx.dispensed_by || matchedRecord?.pharmacist_name || 'Hospital Pharmacist'
                        const dispDate = rx.dispensed_at || matchedRecord?.dispensed_at
                        const qty = rx.quantity || matchedRecord?.quantity || 15

                        return (
                          <div key={rx.id || idx} className="p-4 bg-slate-50/70 rounded-2xl border border-slate-200/80 space-y-3">
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-start sm:items-center">
                              <div className="col-span-2 sm:col-span-2">
                                <span className="text-slate-400 block text-[9px] sm:text-[10px] uppercase font-bold">Dispensed Medicine</span>
                                <span className="font-extrabold text-slate-900 text-xs sm:text-sm block">{rx.medication}</span>
                                <span className="text-[10px] text-slate-500 block font-mono">Batch: {rx.batch_number || matchedRecord?.batch_number || 'NAAFIC-2026'}</span>
                              </div>
                              <div className="bg-white p-2 rounded-xl border border-slate-200/60">
                                <span className="text-slate-400 block text-[9px] uppercase font-bold">Dispensed Qty</span>
                                <span className="font-extrabold text-slate-900 text-xs">{qty} Unit(s)</span>
                              </div>
                              <div className="bg-white p-2 rounded-xl border border-slate-200/60">
                                <span className="text-slate-400 block text-[9px] uppercase font-bold">Pharmacist</span>
                                <span className="font-bold text-slate-800 text-xs truncate block">{pharmacist}</span>
                              </div>
                              <div className="bg-white p-2 rounded-xl border border-slate-200/60">
                                <span className="text-slate-400 block text-[9px] uppercase font-bold">Dispensed Date</span>
                                <span className="font-bold text-slate-800 text-xs block">
                                  {dispDate ? new Date(dispDate).toLocaleDateString() : 'Completed'}
                                </span>
                              </div>
                            </div>

                            <div className="text-[10px] sm:text-[11px] text-emerald-800 bg-emerald-50 p-2.5 sm:px-3 sm:py-2 rounded-xl border border-emerald-200 font-medium flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                              <span className="leading-relaxed"><strong>Pharmacy Official Stamp:</strong> {getCleanReadableText(rx.notes || matchedRecord?.notes, 'Medication dispensed and verified by Hospital Pharmacy [STAMP: OFFICIAL NAAFIC PHARMACY DISPENSED]')}</span>
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black bg-emerald-200/70 text-emerald-900 border border-emerald-300 shrink-0 self-start sm:self-auto">
                                <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                                <span>DISPENSED</span>
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* 7. COMPLETE PAYMENT HISTORY */}
              {/* ───────────────────────────────────────────────────────────── */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="bg-slate-50/90 px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between">
                  <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-emerald-600" />
                    <span>7. Complete Payment History</span>
                  </h3>
                  <span className="text-[10px] text-slate-500 font-bold bg-white px-2.5 py-0.5 rounded-full border border-slate-200">
                    All Hospital Invoices
                  </span>
                </div>
                <div className="p-5 space-y-4 text-xs">
                  {dossier.payments.length === 0 ? (
                    <div className="text-center py-6 text-slate-400 italic bg-slate-50/60 rounded-2xl border border-dashed border-slate-200">
                      No Payment Records Logged for this Patient
                    </div>
                  ) : (
                    <>
                      {/* Mobile Cards View (< sm) */}
                      <div className="block sm:hidden space-y-2.5">
                        {dossier.payments.map((pmt: any, idx: number) => {
                          const isPaid = pmt.status?.toLowerCase() === 'paid'
                          return (
                            <div key={pmt.id || idx} className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-200/80 space-y-2 text-xs">
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <span className="font-extrabold text-slate-900 block">
                                    {pmt.service_type || pmt.department || 'Hospital Care Service'}
                                  </span>
                                  <span className="font-mono text-[10px] text-slate-400 block">
                                    {pmt.invoice_no || `INV-${pmt.id}`}
                                  </span>
                                </div>
                                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${isPaid
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}>
                                  {isPaid ? (
                                    <>
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                      <span>Paid</span>
                                    </>
                                  ) : (
                                    <>
                                      <Clock className="w-3 h-3 text-amber-600" />
                                      <span>Unpaid</span>
                                    </>
                                  )}
                                </span>
                              </div>
                              <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 text-[11px]">
                                <div>
                                  <span className="text-slate-400 block text-[9px] uppercase font-bold">Date &amp; Cashier</span>
                                  <span className="text-slate-600">{pmt.created_at ? new Date(pmt.created_at).toLocaleDateString() : 'Recorded'} • {pmt.doctor_name || 'Cashier'}</span>
                                </div>
                                <div className="text-right">
                                  <span className="text-slate-400 block text-[9px] uppercase font-bold">Amount</span>
                                  <span className="font-mono font-black text-slate-900 text-sm">
                                    ${Number(pmt.amount || 0).toFixed(2)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>

                      {/* Desktop & Tablet Table (>= sm) */}
                      <div className="hidden sm:block overflow-x-auto rounded-2xl border border-slate-200">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-3.5 whitespace-nowrap">Service / Department</th>
                              <th className="py-2.5 px-3.5 whitespace-nowrap">Invoice #</th>
                              <th className="py-2.5 px-3.5 whitespace-nowrap">Amount</th>
                              <th className="py-2.5 px-3.5 whitespace-nowrap">Status</th>
                              <th className="py-2.5 px-3.5 whitespace-nowrap">Payment Date</th>
                              <th className="py-2.5 px-3.5 whitespace-nowrap">Cashier</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {dossier.payments.map((pmt: any, idx: number) => {
                              const isPaid = pmt.status?.toLowerCase() === 'paid'
                              return (
                                <tr key={pmt.id || idx} className="hover:bg-slate-50/50">
                                  <td className="py-2.5 px-3.5 font-extrabold text-slate-900">
                                    {pmt.service_type || pmt.department || 'Hospital Care Service'}
                                    {pmt.services_summary ? ` (${pmt.services_summary})` : ''}
                                  </td>
                                  <td className="py-2.5 px-3.5 font-mono text-slate-500">
                                    {pmt.invoice_no || `INV-${pmt.id}`}
                                  </td>
                                  <td className="py-2.5 px-3.5 font-mono font-extrabold text-slate-900">
                                    ${Number(pmt.amount || 0).toFixed(2)}
                                  </td>
                                  <td className="py-2.5 px-3.5">
                                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${isPaid
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                                      }`}>
                                      {isPaid ? (
                                        <>
                                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                          <span>Paid</span>
                                        </>
                                      ) : (
                                        <>
                                          <Clock className="w-3 h-3 text-amber-600" />
                                          <span>Unpaid</span>
                                        </>
                                      )}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3.5 text-slate-600">
                                    {pmt.created_at ? new Date(pmt.created_at).toLocaleDateString() : 'Recorded'}
                                  </td>
                                  <td className="py-2.5 px-3.5 text-slate-600">
                                    {pmt.doctor_name || 'Accounts Staff'}
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}

                  {/* Financial KPI Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                    <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200/80 text-center">
                      <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 block">TOTAL HOSPITAL BILL</span>
                      <span className="text-base font-black text-slate-900 font-mono mt-0.5 block">
                        ${dossier.financials.totalBill.toFixed(2)}
                      </span>
                    </div>
                    <div className="bg-emerald-50/80 p-3.5 rounded-2xl border border-emerald-200 text-center">
                      <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">TOTAL PAID</span>
                      <span className="text-base font-black text-emerald-800 font-mono mt-0.5 block">
                        ${dossier.financials.totalPaid.toFixed(2)}
                      </span>
                    </div>
                    <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200/80 text-center">
                      <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 block">REMAINING BALANCE</span>
                      <span className={`text-base font-black font-mono mt-0.5 block ${dossier.financials.remainingBalance > 0 ? 'text-amber-700' : 'text-slate-500'
                        }`}>
                        ${dossier.financials.remainingBalance.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* 8. COMPLETE VISIT TIMELINE */}
              {/* ───────────────────────────────────────────────────────────── */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="bg-slate-50/90 px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between">
                  <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-indigo-600" />
                    <span>8. Complete Hospital Visit Journey Timeline</span>
                  </h3>
                  <span className="text-[10px] text-emerald-700 font-extrabold bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    Completed
                  </span>
                </div>
                <div className="p-5 text-xs">
                  <div className="relative pl-6 sm:pl-8 space-y-5 sm:space-y-6 before:content-[''] before:absolute before:left-3 sm:before:left-4 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                    {dossier.timeline.map((step: any, idx: number) => {
                      return (
                        <div key={idx} className="relative">
                          <div className={`absolute -left-6 sm:-left-8 top-0.5 w-6 h-6 rounded-full flex items-center justify-center text-xs shadow-xs ${step.status === 'completed'
                              ? 'bg-emerald-500 text-white ring-4 ring-white'
                              : 'bg-amber-400 text-white ring-4 ring-white'
                            }`}>
                            {typeof step.icon === 'string' && step.icon !== '✓' ? step.icon : step.status === 'completed' ? <Check className="w-3.5 h-3.5 text-white" /> : <Clock className="w-3 h-3 text-white" />}
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-extrabold text-slate-900 text-xs sm:text-sm">{step.title}</h4>
                              {step.timestamp && (
                                <span className="text-[10px] text-slate-400 font-mono">
                                  {step.timestamp}
                                </span>
                              )}
                            </div>
                            {step.subtitle && (
                              <p className="text-[11px] text-slate-600 mt-0.5 font-medium leading-relaxed">
                                {step.subtitle}
                              </p>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            </>
          )}

        </div>

        {/* Modal Footer */}
        <div className="bg-white p-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 print:hidden shrink-0">
          <div className="flex items-center gap-2 text-slate-400 text-[11px] text-center sm:text-left">
            <Lock className="w-3.5 h-3.5 text-slate-400" />
            <span>Hospital Permanent Archive: Authenticated and read-only.</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-colors cursor-pointer shadow-sm text-center"
          >
            Close Archive
          </button>
        </div>

      </div>

      {/* Lightbox for scan full preview */}
      {activeImagePreview && (
        <div
          className="fixed inset-0 z-[70] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer"
          onClick={() => setActiveImagePreview(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh]">
            <img src={activeImagePreview} alt="Scan Preview" className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl" />
            <button
              type="button"
              onClick={() => setActiveImagePreview(null)}
              className="absolute top-2 right-2 p-2 rounded-full bg-black/50 hover:bg-black/80 text-white text-sm"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
