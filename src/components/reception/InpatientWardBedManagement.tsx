'use client'

import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { createPortal } from 'react-dom'
import inpatientService, {
  WardHierarchyData,
  RoomHierarchyData,
  WardBedData,
  AdmissionData,
  BedTransferData,
  AdmissionBillingSummary,
  AdmissionPaymentRecord
} from '@/services/inpatientService'
import receptionService from '@/services/receptionService'
import { PatientType } from '@/types'
import UnifiedPatientProfileModal from '@/components/UnifiedPatientProfileModal'
import PhoneInput from '@/components/ui/PhoneInput'
import { broadcastRealtimeEvent, playRealtimeSound, useRealtimeSync, HMS_EVENTS } from '@/lib/realtimeSync'
import { printPaymentReceiptPure } from '@/lib/universalPrint'
import { dialog } from '@/lib/dialog'
import {
  validatePatientName,
  validateAge,
  validatePhone,
  validateAmount,
  validateNonNumericText,
  blockNumberKeyDown,
  sanitizeNameInput,
  blockNonIntegerKeyDown,
  sanitizeIntegerInput,
  blockNonDecimalKeyDown,
  sanitizeDecimalInput
} from '@/lib/validation'
import {
  Bed,
  UserPlus,
  Search,
  AlertTriangle,
  CreditCard,
  Building2,
  DoorOpen,
  Stethoscope,
  FileText,
  Check,
  X,
  ArrowRight,
  UserCheck,
  ShieldCheck,
  DollarSign,
  Activity,
  CheckCircle2,
  User,
  Zap,
  Flame,
  Plus,
  Printer,
  Wallet,
  Receipt,
  Clock
} from 'lucide-react'

interface Props {
  onBackToDashboard?: () => void
}

export default function InpatientWardBedManagement({ onBackToDashboard }: Props) {
  // Client Mount State for Portals
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    setMounted(true)
  }, [])

  // Main Data States
  const [wards, setWards] = useState<WardHierarchyData[]>([])
  const [allPatients, setAllPatients] = useState<PatientType[]>([])
  const [admissions, setAdmissions] = useState<AdmissionData[]>([])
  const [transfers, setTransfers] = useState<BedTransferData[]>([])
  const [stats, setStats] = useState({
    totalWards: 0,
    totalRooms: 0,
    totalBeds: 0,
    available: 0,
    occupied: 0,
    maintenance: 0,
    reserved: 0,
    occupancyRate: 0
  })
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // View & Filter States
  const [viewMode, setViewMode] = useState<'hierarchy' | 'roster' | 'billing' | 'transfers'>('hierarchy')
  const [billingStatusFilter, setBillingStatusFilter] = useState<'ALL' | 'DUE' | 'PAID'>('ALL')
  const [includeDischargedBilling, setIncludeDischargedBilling] = useState(false)
  const [selectedWardFilter, setSelectedWardFilter] = useState<string>('ALL')
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [expandedWards, setExpandedWards] = useState<Record<string, boolean>>({})

  // Modal States
  const [selectedBedForDetails, setSelectedBedForDetails] = useState<WardBedData | null>(null)
  const [showBedDetailsModal, setShowBedDetailsModal] = useState(false)

  // Admission Modal
  const [showAdmissionModal, setShowAdmissionModal] = useState(false)
  const [admissionForm, setAdmissionForm] = useState({
    patient_id: '',
    patient_name: '',
    ward_name: '',
    room_no: '',
    bed_no: '',
    daily_rate: 25,
    attending_doctor: '',
    admission_reason: '',
    diagnosis: '',
    treatment_plan: '',
    daily_notes: ''
  })
  const [submittingAdmission, setSubmittingAdmission] = useState(false)
  const [showQuickRegDrawer, setShowQuickRegDrawer] = useState(false)
  const [admissionPatientSearch, setAdmissionPatientSearch] = useState('')
  const [quickRegForm, setQuickRegForm] = useState({
    name: '',
    age: '',
    ageUnit: 'Years' as 'Years' | 'Months' | 'Days',
    gender: 'Male',
    phone: '',
    address: 'Abudwak',
    bloodGroup: 'Unknown'
  })
  const [submittingQuickReg, setSubmittingQuickReg] = useState(false)

  // Transfer Modal
  const [showTransferModal, setShowTransferModal] = useState(false)
  const [transferTargetBed, setTransferTargetBed] = useState<WardBedData | null>(null)
  const [transferForm, setTransferForm] = useState({
    to_ward: '',
    to_room: '',
    to_bed: '',
    reason: 'Clinical bed reallocation',
    transferred_by: 'Reception Officer'
  })
  const [submittingTransfer, setSubmittingTransfer] = useState(false)

  // Discharge Modal
  const [showDischargeModal, setShowDischargeModal] = useState(false)
  const [dischargeTarget, setDischargeTarget] = useState<{
    admission_id?: string
    patient_id?: string
    patient_name?: string
    bed_no?: string
    ward_name?: string
  } | null>(null)
  const [dischargeForm, setDischargeForm] = useState({
    discharge_summary: 'Patient successfully treated and clinically stable for discharge.',
    discharge_notes: 'Follow-up outpatient appointment scheduled in 2 weeks. Continue oral prescriptions as advised.',
    final_diagnosis: '',
    discharged_by: 'General Physician'
  })
  const [submittingDischarge, setSubmittingDischarge] = useState(false)
  const [dischargeClearanceLoading, setDischargeClearanceLoading] = useState(false)
  const [dischargeClearance, setDischargeClearance] = useState<AdmissionBillingSummary['clearance'] | null>(null)

  // Create Ward Modal
  const [showAddWardModal, setShowAddWardModal] = useState(false)
  const [wardForm, setWardForm] = useState({
    ward_name: '',
    ward_code: '',
    department: 'Internal Medicine',
    description: ''
  })
  const [submittingWard, setSubmittingWard] = useState(false)

  // Create Room Modal
  const [showAddRoomModal, setShowAddRoomModal] = useState(false)
  const [roomForm, setRoomForm] = useState({
    ward_name: '',
    room_no: '',
    room_name: '',
    room_type: 'General Medical',
    capacity: 4,
    initial_beds: 4,
    daily_rate: 25
  })
  const [submittingRoom, setSubmittingRoom] = useState(false)

  // Expand Room Capacity Modal
  const [showExpandCapacityModal, setShowExpandCapacityModal] = useState(false)
  const [expandCapacityForm, setExpandCapacityForm] = useState({
    ward_name: '',
    room_no: '',
    current_capacity: 4,
    new_capacity: 6,
    existing_beds_count: 4,
    generate_additional_beds: true
  })
  const [submittingExpandCapacity, setSubmittingExpandCapacity] = useState(false)

  // Create Bed Modal
  const [showAddBedModal, setShowAddBedModal] = useState(false)
  const [bedForm, setBedForm] = useState({
    ward_name: '',
    room_no: '',
    bed_no: '',
    bed_type: 'Standard',
    status: 'AVAILABLE',
    notes: ''
  })
  const [submittingBed, setSubmittingBed] = useState(false)

  // Patient Profile Modal
  const [viewProfilePatientId, setViewProfilePatientId] = useState<string | null>(null)
  const [showProfileModal, setShowProfileModal] = useState(false)

  // Inpatient Bed Billing & Payment Control Modal
  const [showBillingModal, setShowBillingModal] = useState(false)
  const [billingLoading, setBillingLoading] = useState(false)
  const [billingSubmitting, setBillingSubmitting] = useState(false)
  const [activeBillingData, setActiveBillingData] = useState<AdmissionBillingSummary | null>(null)
  const [billingForm, setBillingForm] = useState({
    amount: '',
    payment_method: 'Cash',
    notes: ''
  })

  // Lock body scroll when any modal is open
  const isAnyModalOpen = Boolean(
    showBedDetailsModal ||
    showAdmissionModal ||
    showTransferModal ||
    showDischargeModal ||
    showAddWardModal ||
    showAddRoomModal ||
    showExpandCapacityModal ||
    showAddBedModal ||
    showProfileModal ||
    showBillingModal
  )

  useEffect(() => {
    if (isAnyModalOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [isAnyModalOpen])

  // Toast Banner
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type })
    if (type === 'success') playRealtimeSound('ping')
    setTimeout(() => setToast(null), 5000)
  }

  // Load All Inpatient Data
  const loadData = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true)
    else setRefreshing(true)
    try {
      const [wardsRes, patientsRes, admissionsRes, transfersRes] = await Promise.allSettled([
        inpatientService.getWardsAndBeds(),
        receptionService.getPatients(),
        inpatientService.getAdmissions(),
        inpatientService.getBedTransfers({ limit: 40 })
      ])

      if (wardsRes.status === 'fulfilled' && wardsRes.value) {
        setWards(wardsRes.value.wards || [])
        setStats(wardsRes.value.stats || {})

        // Initialize expanded state for all wards
        setExpandedWards(prev => {
          const updated = { ...prev }
          for (const w of wardsRes.value.wards || []) {
            if (updated[w.name] === undefined) {
              updated[w.name] = true
            }
          }
          return updated
        })
      }

      if (patientsRes.status === 'fulfilled' && Array.isArray(patientsRes.value)) {
        setAllPatients(patientsRes.value)
      }

      if (admissionsRes.status === 'fulfilled' && Array.isArray(admissionsRes.value)) {
        setAdmissions(admissionsRes.value)
      }

      if (transfersRes.status === 'fulfilled' && Array.isArray(transfersRes.value)) {
        setTransfers(transfersRes.value)
      }
    } catch (e) {
      console.error('Error fetching ward/bed data:', e)
      showToast('Failed to load latest ward and bed information', 'error')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Real-time auto-sync when Doctor orders Inpatient admission or beds/patients update
  useRealtimeSync({
    onEvent: (event) => {
      if (
        event.type === HMS_EVENTS.WARD_UPDATED ||
        event.type === HMS_EVENTS.ADMISSION_UPDATED ||
        event.type === HMS_EVENTS.PATIENT_REGISTERED
      ) {
        loadData(true)
      }
    }
  })

  // Filtered Wards & Rooms
  const filteredWards = useMemo(() => {
    let list = wards
    if (selectedWardFilter !== 'ALL') {
      list = list.filter(w => w.name === selectedWardFilter)
    }

    const query = searchQuery.trim().toLowerCase()

    return list.map(w => {
      let filteredRooms = w.rooms.map(r => {
        let roomBeds = r.beds
        if (selectedStatusFilter !== 'ALL') {
          roomBeds = roomBeds.filter(b => b.status === selectedStatusFilter)
        }
        if (query) {
          roomBeds = roomBeds.filter(b =>
            b.bed_no.toLowerCase().includes(query) ||
            (b.patient_name && b.patient_name.toLowerCase().includes(query)) ||
            (b.patient_id && b.patient_id.toLowerCase().includes(query)) ||
            (b.doctor_name && b.doctor_name.toLowerCase().includes(query)) ||
            (b.diagnosis && b.diagnosis.toLowerCase().includes(query)) ||
            r.roomNo.toLowerCase().includes(query)
          )
        }
        return {
          ...r,
          beds: roomBeds
        }
      })

      if (query || selectedStatusFilter !== 'ALL') {
        filteredRooms = filteredRooms.filter(r => r.beds.length > 0)
      }

      return {
        ...w,
        rooms: filteredRooms
      }
    }).filter(w => w.rooms.length > 0 || (query === '' && selectedStatusFilter === 'ALL'))
  }, [wards, selectedWardFilter, selectedStatusFilter, searchQuery])

  // Active Inpatients Roster List
  const activeInpatients = useMemo(() => {
    const list: any[] = []
    for (const w of wards) {
      for (const r of w.rooms) {
        for (const b of r.beds) {
          if (b.status === 'OCCUPIED' && b.patient_id) {
            list.push({
              ...b,
              wardName: w.name,
              roomNo: r.roomNo,
              roomName: r.roomName
            })
          }
        }
      }
    }

    const query = searchQuery.trim().toLowerCase()
    if (!query) return list

    return list.filter(p =>
      (p.patient_name && p.patient_name.toLowerCase().includes(query)) ||
      (p.patient_id && p.patient_id.toLowerCase().includes(query)) ||
      (p.bed_no && p.bed_no.toLowerCase().includes(query)) ||
      (p.wardName && p.wardName.toLowerCase().includes(query)) ||
      (p.doctor_name && p.doctor_name.toLowerCase().includes(query))
    )
  }, [wards, searchQuery])

  // Fast Lookup Map from admission_id or active patient_id -> AdmissionData with live billing
  const admissionLookup = useMemo(() => {
    const byAdmissionId = new Map<string, AdmissionData>()
    const byPatientId = new Map<string, AdmissionData>()
    for (const adm of admissions) {
      if (adm.admission_id) byAdmissionId.set(adm.admission_id, adm)
      const isActive = (adm.status || '').toUpperCase() !== 'DISCHARGED'
      if (adm.patient_id && (isActive || !byPatientId.has(adm.patient_id))) {
        byPatientId.set(adm.patient_id, adm)
      }
    }
    return { byAdmissionId, byPatientId }
  }, [admissions])

  const getAdmissionBillingInfo = useCallback(
    (target?: { admission_id?: string | null; patient_id?: string | null; daily_rate?: number | null; dailyRate?: number | null }) => {
      if (!target) return null
      const adm =
        (target.admission_id ? admissionLookup.byAdmissionId.get(target.admission_id) : undefined) ||
        (target.patient_id ? admissionLookup.byPatientId.get(target.patient_id) : undefined)
      if (!adm) return null
      const dailyRate = Number(adm.daily_rate ?? target.daily_rate ?? target.dailyRate ?? 25)
      const daysStayed = Math.max(1, Number(adm.days_stayed ?? 1))
      const totalBill = Number(adm.total_bed_bill ?? (daysStayed * dailyRate))
      const amountPaid = Number(adm.amount_paid ?? 0)
      const remaining = Number(adm.remaining_balance ?? Math.max(0, totalBill - amountPaid))
      const billingStatus: 'PAID' | 'PARTIALLY_PAID' | 'UNPAID' =
        adm.billing_status || (remaining <= 0 ? 'PAID' : amountPaid > 0 ? 'PARTIALLY_PAID' : 'UNPAID')
      return {
        admission: adm,
        admission_id: adm.admission_id || String(adm.id || ''),
        daily_rate: dailyRate,
        days_stayed: daysStayed,
        total_bed_bill: Number(totalBill.toFixed(2)),
        amount_paid: Number(amountPaid.toFixed(2)),
        remaining_balance: Number(remaining.toFixed(2)),
        billing_status: billingStatus,
        payments_count: Number(adm.payments_count ?? 0)
      }
    },
    [admissionLookup]
  )

  // Filtered Admissions for the Dedicated Bed Billing Control Tab
  const filteredBillingAdmissions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return admissions
      .filter(a => {
        if ((a.status || '').toUpperCase() === 'PENDING_BED_ASSIGNMENT') return false
        if (!includeDischargedBilling && (a.status || '').toUpperCase() === 'DISCHARGED') return false
        if (selectedWardFilter !== 'ALL' && a.ward_name !== selectedWardFilter) return false
        const rem = Number(a.remaining_balance ?? 0)
        if (billingStatusFilter === 'DUE' && rem <= 0) return false
        if (billingStatusFilter === 'PAID' && rem > 0) return false
        if (query) {
          return (
            (a.patient_name || '').toLowerCase().includes(query) ||
            (a.patient_id || '').toLowerCase().includes(query) ||
            (a.admission_id || '').toLowerCase().includes(query) ||
            (a.bed_no || '').toLowerCase().includes(query) ||
            (a.ward_name || '').toLowerCase().includes(query) ||
            (a.attending_doctor || '').toLowerCase().includes(query)
          )
        }
        return true
      })
      .sort((a, b) => Number(b.remaining_balance ?? 0) - Number(a.remaining_balance ?? 0))
  }, [admissions, includeDischargedBilling, selectedWardFilter, billingStatusFilter, searchQuery])

  // Live Financial KPIs for Bed Billing Tab (active admissions by default, or filtered scope)
  const billingKpis = useMemo(() => {
    const scoped = admissions.filter(a =>
      (a.status || '').toUpperCase() !== 'PENDING_BED_ASSIGNMENT' &&
      (includeDischargedBilling || (a.status || '').toUpperCase() !== 'DISCHARGED')
    )
    let totalBilled = 0
    let totalPaid = 0
    let totalRemaining = 0
    let unpaidCount = 0
    for (const a of scoped) {
      const bill = Number(a.total_bed_bill ?? (Number(a.daily_rate ?? 25) * Math.max(1, Number(a.days_stayed ?? 1))))
      const paid = Number(a.amount_paid ?? 0)
      const rem = Number(a.remaining_balance ?? Math.max(0, bill - paid))
      totalBilled += bill
      totalPaid += paid
      totalRemaining += rem
      if (rem > 0) unpaidCount += 1
    }
    return {
      totalBilled: Number(totalBilled.toFixed(2)),
      totalPaid: Number(totalPaid.toFixed(2)),
      totalRemaining: Number(totalRemaining.toFixed(2)),
      unpaidCount,
      totalAdmissions: scoped.length
    }
  }, [admissions, includeDischargedBilling])

  // Open Inpatient Bed Billing & Payment Ledger Modal
  const openBillingModal = async (target: { admission_id?: string | null; patient_id?: string | null; id?: number }) => {
    const info = getAdmissionBillingInfo(target)
    const targetId = target.admission_id || info?.admission_id || (target.id ? String(target.id) : '')
    if (!targetId) {
      showToast('No active admission record found for this bed to bill.', 'error')
      return
    }
    setShowBedDetailsModal(false)
    setShowDischargeModal(false)
    setShowBillingModal(true)
    setBillingLoading(true)
    setActiveBillingData(null)
    try {
      const res = await inpatientService.getAdmissionBilling(targetId)
      if (res?.data) {
        setActiveBillingData(res.data)
        setBillingForm({
          amount: res.data.remaining_balance > 0 ? String(res.data.remaining_balance) : '',
          payment_method: 'Cash',
          notes: ''
        })
      }
    } catch (err: any) {
      showToast(err?.response?.data?.detail || err?.message || 'Failed to load bed billing ledger', 'error')
      setShowBillingModal(false)
    } finally {
      setBillingLoading(false)
    }
  }

  // Submit Bed Payment (Partial Deposit or Full Settlement)
  const handleCollectBedPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeBillingData) return
    const amtCheck = validateAmount(billingForm.amount, 'Payment amount', 0.01)
    if (!amtCheck.valid) {
      showToast(amtCheck.error || 'Please enter a valid payment amount greater than $0.00', 'error')
      return
    }

    setBillingSubmitting(true)
    try {
      const res = await inpatientService.collectAdmissionPayment(activeBillingData.admission_id, {
        amount: amtCheck.value,
        payment_method: billingForm.payment_method,
        notes: billingForm.notes.trim() || undefined
      })
      if (res?.data) {
        setActiveBillingData(res.data)
        setBillingForm(prev => ({
          ...prev,
          amount: res.data.remaining_balance > 0 ? String(res.data.remaining_balance) : '',
          notes: ''
        }))
      }
      showToast(
        res?.message || `Collected $${amtCheck.value.toFixed(2)} for ${activeBillingData.patient_name}`,
        'success'
      )
      broadcastRealtimeEvent({
        type: HMS_EVENTS.PAYMENT_UPDATED,
        sender: 'Reception Bed Billing',
        patientId: activeBillingData.patient_id,
        patientName: activeBillingData.patient_name,
        message: `Inpatient bed payment of $${amtCheck.value.toFixed(2)} collected`
      })
      loadData(true)
    } catch (err: any) {
      showToast(err?.response?.data?.detail || err?.message || 'Failed to collect bed payment', 'error')
    } finally {
      setBillingSubmitting(false)
    }
  }

  // Print Official NAAFIC Bed Payment Receipt
  const handlePrintBedReceipt = async (payment: AdmissionPaymentRecord, summary: AdmissionBillingSummary) => {
    await printPaymentReceiptPure({
      invoiceNo: payment.receipt_no || payment.invoice_no,
      patientName: summary.patient_name,
      patientId: summary.patient_id,
      doctorName: summary.attending_doctor || 'Attending Physician',
      department: `Inpatient • ${summary.ward_name} (${summary.bed_no})`,
      serviceSummary: payment.services_summary || `Inpatient Bed Payment — ${summary.ward_name} / Bed ${summary.bed_no}`,
      items: [
        {
          label: `Bed Accommodation (${summary.days_stayed} day(s) × $${summary.daily_rate.toFixed(2)}/day — Total $${summary.total_bed_bill.toFixed(2)})`,
          amount: Number(payment.amount || 0)
        },
        {
          label: `Cumulative Paid: $${summary.amount_paid.toFixed(2)} | Remaining Balance`,
          amount: Number(summary.remaining_balance || 0)
        }
      ],
      amount: Number(payment.amount || 0),
      subtotal: Number(payment.amount || 0),
      paymentMethod: payment.payment_method || 'Cash',
      status: summary.remaining_balance <= 0 ? 'PAID IN FULL' : 'PARTIAL PAID',
      date: payment.created_at,
      cashierName: payment.received_by_name || 'Reception Officer'
    })
  }

  // Toggle Ward Expand/Collapse
  const toggleWard = (wardName: string) => {
    setExpandedWards(prev => ({
      ...prev,
      [wardName]: !prev[wardName]
    }))
  }

  // Handle Quick Bed Click
  const handleBedClick = (bed: WardBedData, wardName: string, roomNo: string) => {
    setSelectedBedForDetails({
      ...bed,
      ward_name: wardName,
      room_no: roomNo
    })
    setShowBedDetailsModal(true)
  }

  // Helper to determine bed/room daily rate
  const getDailyRateForBed = (wName?: string, rNo?: string, bNo?: string): number => {
    const w = wards.find(x => x.name === wName)
    const r = w?.rooms.find(x => x.roomNo === rNo)
    const b = r?.beds.find(x => x.bed_no === bNo)
    if (b?.daily_rate != null) return Number(b.daily_rate)
    if (b?.dailyRate != null) return Number(b.dailyRate)
    if (r?.daily_rate != null) return Number(r.daily_rate)
    if (r?.dailyRate != null) return Number(r.dailyRate)
    const combined = `${wName || ''} ${rNo || ''} ${b?.bed_type || ''} ${r?.roomType || ''}`.toLowerCase()
    if (combined.includes('vip')) return 85
    if (combined.includes('icu') || combined.includes('critical')) return 120
    if (combined.includes('semi-private')) return 50
    return 25
  }

  // Open Direct Admission Modal with prefilled bed
  const openDirectAdmission = (bed?: WardBedData, wardName?: string, roomNo?: string) => {
    const defaultWard = wardName || (wards.find(w => w.availableBeds > 0)?.name || wards[0]?.name || '')
    const wObj = wards.find(w => w.name === defaultWard)
    const targetRoom = roomNo ? wObj?.rooms.find(r => r.roomNo === roomNo) : (wObj?.rooms.find(r => r.availableBeds > 0) || wObj?.rooms[0])
    const defaultRoom = targetRoom?.roomNo || ''
    const defaultBed = bed?.bed_no || targetRoom?.beds.find(b => b.status === 'AVAILABLE')?.bed_no || ''
    const resolvedRate = getDailyRateForBed(defaultWard, defaultRoom, defaultBed)

    setAdmissionForm({
      patient_id: '',
      patient_name: '',
      ward_name: defaultWard,
      room_no: defaultRoom,
      bed_no: defaultBed,
      daily_rate: resolvedRate,
      attending_doctor: 'General Physician',
      admission_reason: 'Inpatient admission and monitoring',
      diagnosis: '',
      treatment_plan: 'Standard inpatient medication & vitals protocol',
      daily_notes: 'Patient admitted via Reception. Initial triage completed.'
    })
    setShowBedDetailsModal(false)
    setShowAdmissionModal(true)
  }

  // Open Transfer Modal for an occupied bed
  const openTransferModal = (bed: WardBedData) => {
    setTransferTargetBed(bed)
    // Default to first other available ward/room
    const otherWard = wards.find(w => w.availableBeds > 0) || wards[0]
    const otherRoom = otherWard?.rooms.find(r => r.availableBeds > 0) || otherWard?.rooms[0]
    const otherBed = otherRoom?.beds.find(b => b.status === 'AVAILABLE')

    setTransferForm({
      to_ward: otherWard?.name || '',
      to_room: otherRoom?.roomNo || '',
      to_bed: otherBed?.bed_no || '',
      reason: 'Clinical condition reassignment',
      transferred_by: 'Reception Desk'
    })
    setShowBedDetailsModal(false)
    setShowTransferModal(true)
  }

  // Open Discharge Modal & Load Live Full Financial Clearance (Bed + Medications + Lab + Radiology + Other)
  const openDischarge = async (bed: WardBedData) => {
    const resolvedInfo = getAdmissionBillingInfo(bed)
    const resolvedAdmId = bed.admission_id || resolvedInfo?.admission_id || undefined
    setDischargeTarget({
      admission_id: resolvedAdmId,
      patient_id: bed.patient_id || undefined,
      patient_name: bed.patient_name || undefined,
      bed_no: bed.bed_no,
      ward_name: bed.ward_name
    })
    setDischargeForm({
      discharge_summary: 'Patient has completed inpatient treatment and is clinically stable.',
      discharge_notes: 'Discharged by Reception. Outpatient follow-up advised in 2 weeks.',
      final_diagnosis: bed.diagnosis || 'Resolved Inpatient Condition',
      discharged_by: bed.doctor_name || 'General Physician'
    })
    setShowBedDetailsModal(false)
    setShowDischargeModal(true)
    setDischargeClearance(null)

    if (resolvedAdmId) {
      setDischargeClearanceLoading(true)
      try {
        const res = await inpatientService.getAdmissionBilling(resolvedAdmId)
        if (res?.data?.clearance) {
          setDischargeClearance(res.data.clearance)
        }
      } catch (err) {
        console.error('Failed to verify discharge clearance:', err)
      } finally {
        setDischargeClearanceLoading(false)
      }
    }
  }

  // Submit Admission
  const handleSubmitAdmission = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!admissionForm.patient_id || !admissionForm.ward_name || !admissionForm.bed_no) {
      showToast('Please select a patient, ward, room, and available bed', 'error')
      return
    }

    const rateRes = validateAmount(admissionForm.daily_rate ?? 0, 'Daily bed fee', 0)
    if (!rateRes.valid) {
      showToast(rateRes.error || 'Daily bed fee must be a valid positive number.', 'error')
      return
    }

    if (admissionForm.diagnosis && admissionForm.diagnosis.trim() !== '') {
      const diagRes = validateNonNumericText(admissionForm.diagnosis, 'Diagnosis', 2, 200, false)
      if (!diagRes.valid) {
        showToast(diagRes.error || 'Diagnosis must contain valid text.', 'error')
        return
      }
    }

    if (admissionForm.admission_reason && admissionForm.admission_reason.trim() !== '') {
      const reasonRes = validateNonNumericText(admissionForm.admission_reason, 'Admission reason', 2, 400, false)
      if (!reasonRes.valid) {
        showToast(reasonRes.error || 'Admission reason must contain valid text.', 'error')
        return
      }
    }

    setSubmittingAdmission(true)
    try {
      const selectedPatientObj = allPatients.find(p => p.patient_id === admissionForm.patient_id)
      const pName = selectedPatientObj?.full_name || admissionForm.patient_name || 'Inpatient'
      const assignedDailyFee = rateRes.value

      const created = await inpatientService.createAdmission({
        patient_id: admissionForm.patient_id,
        patient_name: pName,
        ward_name: admissionForm.ward_name,
        room_no: admissionForm.room_no,
        bed_no: admissionForm.bed_no,
        daily_rate: assignedDailyFee,
        attending_doctor: admissionForm.attending_doctor,
        admission_reason: admissionForm.admission_reason || 'Inpatient admission',
        diagnosis: admissionForm.diagnosis || 'Clinical Assessment',
        treatment_plan: admissionForm.treatment_plan || 'Standard inpatient care',
        daily_notes: admissionForm.daily_notes || 'Patient admitted to bed.',
        status: 'ADMITTED'
      })

      const invoiceMsg = created?.invoice_no ? ` • Inpatient Invoice: ${created.invoice_no} ($${assignedDailyFee.toFixed(2)})` : ''
      showToast(`Patient ${pName} (${admissionForm.patient_id}) admitted to ${admissionForm.ward_name} [${admissionForm.bed_no}] — Daily Fee: $${assignedDailyFee.toFixed(2)}/day${invoiceMsg}`, 'success')
      setShowAdmissionModal(false)
      loadData(true)
    } catch (err: any) {
      console.error('Admission error:', err)
      showToast(err?.response?.data?.detail || err.message || 'Failed to complete admission', 'error')
    } finally {
      setSubmittingAdmission(false)
    }
  }

  // Quick Register Inpatient and Auto-Select for Bed Assignment
  const handleQuickRegisterInpatient = async (e: React.FormEvent) => {
    e.preventDefault()
    const nameRes = validatePatientName(quickRegForm.name)
    if (!nameRes.valid) {
      showToast(nameRes.error || 'Please enter a valid patient name (letters only).', 'error')
      return
    }

    const ageRes = validateAge(quickRegForm.age, quickRegForm.ageUnit)
    if (!ageRes.valid) {
      showToast(ageRes.error || 'Please enter a valid age (for infants under 1 year, choose Months or Days).', 'error')
      return
    }

    let cleanPhone: string | null = null
    if (quickRegForm.phone && quickRegForm.phone.trim() !== '') {
      const phoneRes = validatePhone(quickRegForm.phone, false)
      if (!phoneRes.valid) {
        showToast(phoneRes.error || 'Please enter a valid phone number.', 'error')
        return
      }
      cleanPhone = phoneRes.value
    }

    setSubmittingQuickReg(true)
    try {
      const created = await receptionService.createPatient({
        name: nameRes.value,
        gender: quickRegForm.gender,
        bloodGroup: quickRegForm.bloodGroup,
        age: ageRes.value,
        age_unit: quickRegForm.ageUnit || 'Years',
        phone: cleanPhone,
        address: quickRegForm.address || 'Ceelsacudi, Horseed, Abudwak',
        patientType: 'INPATIENT'
      })

      const normalized: PatientType = {
        ...created,
        id: created.id,
        patient_id: created.patient_id || created.patientId,
        full_name: created.full_name || created.name || quickRegForm.name.trim(),
        name: created.full_name || created.name || quickRegForm.name.trim(),
        gender: created.gender || quickRegForm.gender,
        blood_group: created.blood_group || quickRegForm.bloodGroup,
        age: created.age || (quickRegForm.age ? parseInt(quickRegForm.age) : 30),
        phone: created.phone || quickRegForm.phone,
        address: created.address || quickRegForm.address,
        patient_type: 'INPATIENT',
        patientType: 'INPATIENT'
      }

      setAllPatients(prev => [normalized, ...prev])
      setAdmissionForm(prev => ({
        ...prev,
        patient_id: normalized.patient_id,
        patient_name: normalized.full_name || normalized.name
      }))

      setShowQuickRegDrawer(false)
      setQuickRegForm({ name: '', age: '', ageUnit: 'Years', gender: 'Male', phone: '', address: 'Abudwak', bloodGroup: 'Unknown' })
      showToast(`Patient ${normalized.full_name} (${normalized.patient_id}) registered & selected!`, 'success')
    } catch (err: any) {
      console.error('Quick registration error:', err)
      showToast(err?.response?.data?.detail || err.message || 'Failed to register patient', 'error')
    } finally {
      setSubmittingQuickReg(false)
    }
  }

  // Submit Patient Transfer
  const handleSubmitTransfer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!transferTargetBed || !transferForm.to_ward || !transferForm.to_bed) {
      showToast('Please select target ward and available bed', 'error')
      return
    }
    if (transferForm.reason && transferForm.reason.trim() !== '') {
      const reasonRes = validateNonNumericText(transferForm.reason, 'Transfer reason', 2, 250, false)
      if (!reasonRes.valid) {
        showToast(reasonRes.error || 'Transfer reason must contain descriptive text.', 'error')
        return
      }
    }

    setSubmittingTransfer(true)
    try {
      await inpatientService.transferPatient({
        patient_id: transferTargetBed.patient_id!,
        patient_name: transferTargetBed.patient_name || undefined,
        admission_id: transferTargetBed.admission_id || undefined,
        from_ward: transferTargetBed.ward_name,
        from_room: transferTargetBed.room_no || 'Room 1',
        from_bed: transferTargetBed.bed_no,
        to_ward: transferForm.to_ward,
        to_room: transferForm.to_room,
        to_bed: transferForm.to_bed,
        reason: transferForm.reason,
        transferred_by: transferForm.transferred_by
      })

      showToast(`Transferred ${transferTargetBed.patient_name} to ${transferForm.to_ward} [${transferForm.to_bed}]`, 'success')
      setShowTransferModal(false)
      loadData(true)
    } catch (err: any) {
      console.error('Transfer error:', err)
      showToast(err?.response?.data?.detail || err.message || 'Transfer failed', 'error')
    } finally {
      setSubmittingTransfer(false)
    }
  }

  // Submit Discharge (Hard-blocked until Full Financial Clearance is verified)
  const handleSubmitDischarge = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!dischargeTarget) return
    if (dischargeClearanceLoading) {
      showToast('Please wait while financial clearance is being verified...', 'info')
      return
    }
    if (dischargeClearance && !dischargeClearance.can_discharge) {
      showToast(
        `Discharge Blocked: $${dischargeClearance.total_outstanding.toFixed(2)} unpaid balance remaining. Please collect all bed, medication, and diagnostic bills first.`,
        'error'
      )
      return
    }
    if (dischargeForm.final_diagnosis && dischargeForm.final_diagnosis.trim() !== '') {
      const diagRes = validateNonNumericText(dischargeForm.final_diagnosis, 'Final diagnosis', 2, 200, false)
      if (!diagRes.valid) {
        showToast(diagRes.error || 'Final diagnosis must contain valid text.', 'error')
        return
      }
    }

    const effectiveAdmId = dischargeTarget.admission_id || getAdmissionBillingInfo(dischargeTarget)?.admission_id

    setSubmittingDischarge(true)
    try {
      if (effectiveAdmId) {
        await inpatientService.dischargePatient(effectiveAdmId, {
          discharge_summary: dischargeForm.discharge_summary,
          discharge_notes: dischargeForm.discharge_notes,
          final_diagnosis: dischargeForm.final_diagnosis,
          discharged_by: dischargeForm.discharged_by,
          ward_name: dischargeTarget.ward_name,
          bed_no: dischargeTarget.bed_no
        })
      }

      // Always guarantee direct bed status release (only runs after dischargePatient succeeds!)
      if (dischargeTarget.bed_no && dischargeTarget.ward_name) {
        await inpatientService.updateBedStatus({
          bed_no: dischargeTarget.bed_no,
          ward_name: dischargeTarget.ward_name,
          status: 'AVAILABLE'
        })
      }

      showToast(`Patient ${dischargeTarget.patient_name || dischargeTarget.patient_id} successfully discharged. Bed ${dischargeTarget.bed_no} is now Available.`, 'success')
      setShowDischargeModal(false)
      loadData(true)
    } catch (err: any) {
      console.error('Discharge error:', err)
      if (err?.response?.data?.clearance) {
        setDischargeClearance(err.response.data.clearance)
      }
      showToast(err?.response?.data?.detail || err.message || 'Failed to discharge patient', 'error')
    } finally {
      setSubmittingDischarge(false)
    }
  }

  // Submit Create Ward
  const handleCreateWard = async (e: React.FormEvent) => {
    e.preventDefault()
    const wardNameRes = validateNonNumericText(wardForm.ward_name, 'Ward name', 2, 100, true)
    if (!wardNameRes.valid) {
      showToast(wardNameRes.error || 'Ward name must contain valid text (not numbers only).', 'error')
      return
    }

    // Case-insensitive duplicate check
    const isDupWard = wards.some(w => w.name.trim().toLowerCase() === wardNameRes.value.toLowerCase())
    if (isDupWard) {
      showToast('This Ward already exists. Please use a different Ward name.', 'error')
      return
    }

    setSubmittingWard(true)
    try {
      await inpatientService.createWard({
        ward_name: wardForm.ward_name.trim(),
        ward_code: wardForm.ward_code.trim() || undefined,
        department: wardForm.department,
        description: wardForm.description
      })

      showToast(`Ward "${wardForm.ward_name}" created successfully`, 'success')
      setShowAddWardModal(false)
      setWardForm({ ward_name: '', ward_code: '', department: 'Internal Medicine', description: '' })
      loadData(true)
    } catch (err: any) {
      showToast(err?.response?.data?.detail || 'This Ward already exists. Please use a different Ward name.', 'error')
    } finally {
      setSubmittingWard(false)
    }
  }

  // Submit Create Room
  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!roomForm.ward_name || !roomForm.room_no.trim()) {
      showToast('Please select a ward and enter a room number/name.', 'error')
      return
    }
    const rateRes = validateAmount(roomForm.daily_rate ?? 0, 'Daily room rate', 0)
    if (!rateRes.valid) {
      showToast(rateRes.error || 'Daily room rate cannot be negative.', 'error')
      return
    }
    const capNum = Number(roomForm.capacity)
    if (!Number.isInteger(capNum) || capNum < 1 || capNum > 50) {
      showToast('Room capacity must be a positive whole number between 1 and 50.', 'error')
      return
    }
    const initBedsNum = Number(roomForm.initial_beds)
    if (!Number.isInteger(initBedsNum) || initBedsNum < 0 || initBedsNum > capNum) {
      showToast(`Initial beds must be a whole number between 0 and ${capNum}.`, 'error')
      return
    }

    // Case-insensitive duplicate room check within selected ward
    const targetWard = wards.find(w => w.name === roomForm.ward_name)
    const isDupRoom = targetWard?.rooms.some(r => r.roomNo.trim().toLowerCase() === roomForm.room_no.trim().toLowerCase())
    if (isDupRoom) {
      showToast('This Room already exists in the selected Ward.', 'error')
      return
    }

    setSubmittingRoom(true)
    try {
      await inpatientService.createRoom({
        ward_name: roomForm.ward_name,
        room_no: roomForm.room_no.trim(),
        room_name: roomForm.room_name.trim() || roomForm.room_no.trim(),
        room_type: roomForm.room_type,
        capacity: Number(roomForm.capacity) || 4,
        initial_beds: Number(roomForm.initial_beds) || 0,
        daily_rate: Number(roomForm.daily_rate) || 25
      })

      showToast(`Room "${roomForm.room_no}" added to ${roomForm.ward_name} (Capacity: ${roomForm.capacity}, Generated: ${roomForm.initial_beds} beds, Rate: $${roomForm.daily_rate || 25}/day)`, 'success')
      setShowAddRoomModal(false)
      setRoomForm({ ward_name: '', room_no: '', room_name: '', room_type: 'General Medical', capacity: 4, initial_beds: 4, daily_rate: 25 })
      loadData(true)
    } catch (err: any) {
      showToast(err?.response?.data?.detail || 'This Room already exists in the selected Ward.', 'error')
    } finally {
      setSubmittingRoom(false)
    }
  }

  // Open Expand Capacity Modal
  const openExpandCapacityModal = (wardName: string, roomNo: string, currentCap: number, existingBeds: number) => {
    setExpandCapacityForm({
      ward_name: wardName,
      room_no: roomNo,
      current_capacity: currentCap,
      new_capacity: Math.max(currentCap + 1, existingBeds + 1),
      existing_beds_count: existingBeds,
      generate_additional_beds: true
    })
    setShowExpandCapacityModal(true)
  }

  // Handle Expand Room Capacity Submission
  const handleExpandRoomCapacity = async (e: React.FormEvent) => {
    e.preventDefault()
    if (expandCapacityForm.new_capacity < expandCapacityForm.existing_beds_count) {
      showToast(`Cannot reduce capacity below current bed count (${expandCapacityForm.existing_beds_count} beds)`, 'error')
      return
    }

    setSubmittingExpandCapacity(true)
    try {
      await inpatientService.updateRoom({
        ward_name: expandCapacityForm.ward_name,
        room_no: expandCapacityForm.room_no,
        capacity: expandCapacityForm.new_capacity,
        generate_additional_beds: expandCapacityForm.generate_additional_beds
      })

      showToast(`Room "${expandCapacityForm.room_no}" capacity expanded to ${expandCapacityForm.new_capacity} beds`, 'success')
      setShowExpandCapacityModal(false)
      loadData(true)
    } catch (err: any) {
      showToast(err?.response?.data?.detail || 'Failed to expand room capacity', 'error')
    } finally {
      setSubmittingExpandCapacity(false)
    }
  }

  // Submit Create Bed
  const handleCreateBed = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bedForm.ward_name || !bedForm.bed_no.trim()) return

    setSubmittingBed(true)
    try {
      await inpatientService.createOrUpdateBed({
        bed_no: bedForm.bed_no.trim(),
        ward_name: bedForm.ward_name,
        room_no: bedForm.room_no || 'Room 1',
        bed_type: bedForm.bed_type,
        status: bedForm.status,
        notes: bedForm.notes
      })

      showToast(`Bed ${bedForm.bed_no} saved successfully in ${bedForm.ward_name}`, 'success')
      setShowAddBedModal(false)
      setBedForm({ ward_name: '', room_no: '', bed_no: '', bed_type: 'Standard', status: 'AVAILABLE', notes: '' })
      loadData(true)
    } catch (err: any) {
      showToast(err?.response?.data?.detail || 'Failed to save bed', 'error')
    } finally {
      setSubmittingBed(false)
    }
  }

  // Delete Ward Handler with Occupied Bed Protection
  const handleDeleteWard = async (wardName: string) => {
    const wardObj = wards.find(w => w.name === wardName)
    if (wardObj && wardObj.occupiedBeds > 0) {
      showToast(`Cannot delete "${wardName}" because it currently has ${wardObj.occupiedBeds} occupied bed(s). Please transfer or discharge patients first.`, 'error')
      return
    }

    const ok = await dialog.delete(
      'Delete Hospital Ward',
      `Are you sure you want to delete Ward "${wardName}" and its unassigned rooms/beds?\n\nThis action cannot be undone.`
    )
    if (!ok) return

    try {
      await inpatientService.deleteWard({ name: wardName })
      showToast(`Ward "${wardName}" deleted successfully`, 'success')
      loadData(true)
    } catch (err: any) {
      showToast(err?.response?.data?.detail || err.message || 'Failed to delete ward', 'error')
    }
  }

  // Delete Room Handler with Occupied Bed Protection
  const handleDeleteRoom = async (wardName: string, roomNo: string) => {
    const wardObj = wards.find(w => w.name === wardName)
    const roomObj = wardObj?.rooms.find(r => r.roomNo === roomNo)
    if (roomObj && roomObj.occupiedBeds > 0) {
      showToast(`Cannot delete "${roomNo}" because it currently has ${roomObj.occupiedBeds} occupied bed(s). Please transfer or discharge patients first.`, 'error')
      return
    }

    const ok = await dialog.delete(
      'Delete Ward Room',
      `Are you sure you want to delete Room "${roomNo}" in "${wardName}"?`
    )
    if (!ok) return

    try {
      await inpatientService.deleteRoom({ ward: wardName, room_no: roomNo })
      showToast(`Room "${roomNo}" deleted successfully`, 'success')
      loadData(true)
    } catch (err: any) {
      showToast(err?.response?.data?.detail || err.message || 'Failed to delete room', 'error')
    }
  }

  // Delete Bed Handler
  const handleDeleteBed = async (bed: WardBedData) => {
    if (bed.status === 'OCCUPIED') {
      showToast(`Cannot delete bed "${bed.bed_no}" because it is currently occupied by ${bed.patient_name || bed.patient_id}. Discharge or transfer the patient first.`, 'error')
      return
    }

    const ok = await dialog.delete(
      'Delete Inpatient Bed',
      `Are you sure you want to delete bed "${bed.bed_no}"?`
    )
    if (!ok) return

    try {
      await inpatientService.deleteBed(bed.bed_no, bed.ward_name, bed.id)
      showToast(`Bed "${bed.bed_no}" deleted successfully`, 'success')
      setShowBedDetailsModal(false)
      loadData(true)
    } catch (err: any) {
      showToast(err?.response?.data?.detail || err.message || 'Failed to delete bed', 'error')
    }
  }

  // Search, Filter, Pagination & Collapse for Pending Inpatient Bed Assignments
  const [pendingSearch, setPendingSearch] = useState('')
  const [pendingFilter, setPendingFilter] = useState<'ALL' | 'DOCTOR' | 'UNASSIGNED'>('ALL')
  const [pendingPage, setPendingPage] = useState(1)
  const [pendingPerPage, setPendingPerPage] = useState(6)
  const [pendingCollapsed, setPendingCollapsed] = useState(false)

  // Pending Doctor Inpatient Admission Orders + Any Unassigned INPATIENT Awaiting Bed
  const pendingAdmissionOrders = useMemo(() => {
    const activeOccupiedIds = new Set<string>()
    for (const a of admissions) {
      if (['ADMITTED', 'UNDER_TREATMENT', 'OBSERVATION', 'CRITICAL'].includes((a.status || '').toUpperCase()) && a.patient_id) {
        activeOccupiedIds.add(String(a.patient_id).trim())
      }
    }
    for (const w of wards) {
      for (const r of w.rooms) {
        for (const b of r.beds) {
          if (b.status === 'OCCUPIED' && b.patient_id) {
            activeOccupiedIds.add(String(b.patient_id).trim())
          }
        }
      }
    }

    const list: Array<{
      id: string | number
      admission_id?: string
      patient_id: string
      patient_name: string
      ward_name: string
      attending_doctor: string
      admission_reason: string
      diagnosis: string
      treatment_plan: string
      admission_date?: string
      isDoctorOrder: boolean
    }> = []
    const seenIds = new Set<string>()

    // 1. Explicit Doctor Admission Orders (PENDING_BED_ASSIGNMENT) first
    for (const a of admissions) {
      const pid = String(a.patient_id || '').trim()
      if ((a.status || '').toUpperCase() === 'PENDING_BED_ASSIGNMENT' && pid && !activeOccupiedIds.has(pid) && !seenIds.has(pid)) {
        seenIds.add(pid)
        list.push({
          id: a.admission_id || a.id || pid,
          admission_id: a.admission_id,
          patient_id: pid,
          patient_name: a.patient_name || pid,
          ward_name: a.ward_name || 'General Medical Ward',
          attending_doctor: a.attending_doctor || 'Attending Physician',
          admission_reason: a.admission_reason || 'Doctor ordered inpatient admission',
          diagnosis: a.diagnosis || 'Clinical Assessment',
          treatment_plan: a.treatment_plan || 'Standard inpatient care',
          admission_date: a.admission_date,
          isDoctorOrder: true
        })
      }
    }

    // 2. Also surface any unassigned INPATIENT registered/classified in Patients Directory
    for (const p of allPatients) {
      const pid = String(p.patient_id || p.patientId || '').trim()
      const pType = String(p.patient_type || p.patientType || '').toUpperCase()
      if ((pType === 'INPATIENT' || pType === 'IPD') && pid && !activeOccupiedIds.has(pid) && !seenIds.has(pid)) {
        seenIds.add(pid)
        list.push({
          id: `pat-${pid}`,
          patient_id: pid,
          patient_name: p.full_name || p.name || pid,
          ward_name: 'General Medical Ward',
          attending_doctor: (p as any).assigned_doctor || 'Attending Physician',
          admission_reason: 'Inpatient awaiting bed assignment',
          diagnosis: 'Clinical Observation',
          treatment_plan: 'Standard inpatient care',
          isDoctorOrder: false
        })
      }
    }

    return list
  }, [admissions, allPatients, wards])

  // 1-Click Assign Bed for a Doctor's Pending Admission Order (pre-fills Admit Modal)
  const openAssignBedForOrder = (order: {
    patient_id: string
    patient_name: string
    ward_name: string
    attending_doctor: string
    admission_reason: string
    diagnosis: string
    treatment_plan: string
  }) => {
    const recLower = (order.ward_name || '').toLowerCase().trim()
    const matchedWard =
      wards.find(w => w.availableBeds > 0 && w.name.toLowerCase().trim() === recLower) ||
      wards.find(w => w.availableBeds > 0 && (w.name.toLowerCase().includes(recLower) || recLower.includes(w.name.toLowerCase()))) ||
      wards.find(w => w.availableBeds > 0) ||
      wards[0]

    const matchedRoom = matchedWard?.rooms.find(r => r.availableBeds > 0) || matchedWard?.rooms[0]
    const matchedBed = matchedRoom?.beds.find(b => b.status === 'AVAILABLE')
    const bedRate = matchedBed?.daily_rate ?? matchedBed?.dailyRate ?? matchedRoom?.daily_rate ?? matchedRoom?.dailyRate ?? 25

    setAdmissionForm({
      patient_id: order.patient_id,
      patient_name: order.patient_name,
      ward_name: matchedWard?.name || '',
      room_no: matchedRoom?.roomNo || '',
      bed_no: matchedBed?.bed_no || '',
      daily_rate: bedRate,
      attending_doctor: order.attending_doctor || 'Attending Physician',
      admission_reason: order.admission_reason || 'Inpatient admission',
      diagnosis: order.diagnosis || 'Clinical Assessment',
      treatment_plan: order.treatment_plan || 'Standard inpatient care',
      daily_notes: ''
    })
    setAdmissionPatientSearch('')
    setShowAdmissionModal(true)
  }

  // Filtered patients for admission form: ONLY unassigned INPATIENT patients (including Doctor PENDING_BED_ASSIGNMENT orders)
  const filteredPatientsForAdmission = useMemo(() => {
    // 1. Identify patients who are already admitted or currently occupying a bed
    const activeOccupiedPatientIds = new Set<string>()
    const pendingOrderPatientIds = new Set<string>()
    for (const a of admissions) {
      const st = (a.status || '').toUpperCase()
      if (['ADMITTED', 'UNDER_TREATMENT', 'OBSERVATION', 'CRITICAL'].includes(st) && a.patient_id) {
        activeOccupiedPatientIds.add(String(a.patient_id).trim())
      } else if (st === 'PENDING_BED_ASSIGNMENT' && a.patient_id) {
        pendingOrderPatientIds.add(String(a.patient_id).trim())
      }
    }
    for (const w of wards) {
      for (const r of w.rooms) {
        for (const b of r.beds) {
          if (b.status === 'OCCUPIED' && b.patient_id) {
            activeOccupiedPatientIds.add(String(b.patient_id).trim())
          }
        }
      }
    }

    // 2. Include all INPATIENT patients (case-insensitive) OR patients with a Doctor PENDING_BED_ASSIGNMENT order
    const eligibleInpatients = allPatients.filter(p => {
      const pid = String(p.patient_id || p.patientId || '').trim()
      const pType = String(p.patient_type || p.patientType || '').toUpperCase()
      return (pType === 'INPATIENT' || pType === 'IPD' || pendingOrderPatientIds.has(pid)) && !activeOccupiedPatientIds.has(pid)
    })

    // 3. Search strictly by patient name or patient ID
    if (!admissionPatientSearch.trim()) return eligibleInpatients
    const q = admissionPatientSearch.toLowerCase().trim()
    return eligibleInpatients.filter(p =>
      (p.full_name && p.full_name.toLowerCase().includes(q)) ||
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.patient_id && p.patient_id.toLowerCase().includes(q))
    )
  }, [allPatients, admissions, wards, admissionPatientSearch])

  // Dynamic available rooms for admission form
  const availableRoomsForAdmission = useMemo(() => {
    if (!admissionForm.ward_name) return []
    const selectedW = wards.find(w => w.name === admissionForm.ward_name)
    return selectedW?.rooms || []
  }, [wards, admissionForm.ward_name])

  // Dynamic available beds for admission form
  const availableBedsForAdmission = useMemo(() => {
    if (!admissionForm.ward_name) return []
    const selectedW = wards.find(w => w.name === admissionForm.ward_name)
    if (!selectedW) return []
    if (admissionForm.room_no) {
      const selectedR = selectedW.rooms.find(r => r.roomNo === admissionForm.room_no)
      return selectedR?.beds.filter(b => b.status === 'AVAILABLE') || []
    }
    return selectedW.rooms.flatMap(r => r.beds).filter(b => b.status === 'AVAILABLE')
  }, [wards, admissionForm.ward_name, admissionForm.room_no])

  // Dynamic available rooms for transfer form
  const availableRoomsForTransfer = useMemo(() => {
    if (!transferForm.to_ward) return []
    const targetW = wards.find(w => w.name === transferForm.to_ward)
    return targetW?.rooms || []
  }, [wards, transferForm.to_ward])

  // Dynamic available beds for transfer form
  const availableBedsForTransfer = useMemo(() => {
    if (!transferForm.to_ward) return []
    const targetW = wards.find(w => w.name === transferForm.to_ward)
    if (!targetW) return []
    if (transferForm.to_room) {
      const targetR = targetW.rooms.find(r => r.roomNo === transferForm.to_room)
      return targetR?.beds.filter(b => b.status === 'AVAILABLE') || []
    }
    return targetW.rooms.flatMap(r => r.beds).filter(b => b.status === 'AVAILABLE')
  }, [wards, transferForm.to_ward, transferForm.to_room])

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in text-slate-800 pb-12">
      
      {/* Toast Banner */}
      {mounted && toast && createPortal(
        <div
          role="alert"
          className={`fixed bottom-6 right-6 z-[999999] p-4 rounded-2xl shadow-2xl flex items-center gap-3 border text-sm font-semibold max-w-md animate-bounce-short ${
            toast.type === 'error'
              ? 'bg-rose-50 border-rose-300 text-rose-900'
              : toast.type === 'info'
              ? 'bg-sky-50 border-sky-300 text-sky-900'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          <div className="shrink-0">
            {toast.type === 'error' ? (
              <svg className="w-5 h-5 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            ) : toast.type === 'info' ? (
              <svg className="w-5 h-5 text-sky-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            ) : (
              <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
              </svg>
            )}
          </div>
          <span className="flex-1 leading-snug">{toast.message}</span>
          <button
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-md cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>,
        document.body
      )}

      {/* Header Banner & Breadcrumbs */}
      <div className="bg-gradient-to-r from-[#0a192f] via-[#0f2d59] to-[#1e40af] text-white p-4 sm:p-6 md:p-7 rounded-3xl shadow-xl border border-white/10 relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-5">
        {/* Subtle Decorative Gradient Glowing Orbs */}
        <div className="absolute -right-10 -top-10 w-48 h-48 rounded-full bg-blue-500/20 blur-3xl pointer-events-none" />
        <div className="absolute -left-10 -bottom-10 w-48 h-48 rounded-full bg-emerald-500/20 blur-3xl pointer-events-none" />
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#38BDF8_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />

        <div className="relative z-10 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[10.5px] sm:text-[11px] font-extrabold text-sky-200 uppercase tracking-wider">
            <span className="flex items-center gap-1.5 bg-white/10 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/15">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Live Bed Command</span>
            </span>
            <span className="hidden sm:inline">•</span>
            <span className="text-sky-300/90">Inpatient Care Operations</span>
          </div>
          <h1 className="text-xl sm:text-2xl md:text-3xl font-black tracking-tight text-white flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center text-sky-300 shadow-inner shrink-0">
              <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
            <span className="truncate">Ward & Bed Management</span>
          </h1>
          <p className="text-xs sm:text-sm text-sky-100/85 font-medium max-w-xl leading-relaxed">
            Multi-ward hierarchy, room distribution, real-time bed occupancy, direct patient admissions, and bed transfers.
          </p>
        </div>

        {/* Header Action Buttons */}
        <div className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-2.5 w-full md:w-auto shrink-0">
          <button
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-sm hover:shadow active:scale-95 cursor-pointer disabled:opacity-50 w-full sm:w-auto"
            title="Refresh database live status"
          >
            <svg className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span>{refreshing ? 'Syncing...' : 'Sync Live'}</span>
          </button>

          <button
            onClick={() => openDirectAdmission()}
            className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 hover:from-emerald-600 hover:to-teal-700 text-white text-xs font-black transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/40 hover:shadow-xl hover:shadow-emerald-900/50 active:scale-95 cursor-pointer border border-emerald-400/30 w-full sm:w-auto"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
            </svg>
            <span>Admit Patient</span>
          </button>
        </div>
      </div>

      {/* 1. Statistics Cards Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 sm:gap-3.5">
        
        {/* Card 1: Total Wards */}
        <div className="p-3 sm:p-4 rounded-2xl bg-gradient-to-br from-blue-50/90 via-white to-rose-50/40 border border-slate-200/90 shadow-2xs hover:shadow-md hover:border-blue-300 transition-all flex flex-col justify-between group overflow-hidden relative">
          <div className="h-1 -mt-3 sm:-mt-4 -mx-3 sm:-mx-4 mb-2.5 bg-gradient-to-r from-[#0D4ED8] via-[#7C3AED] to-[#DC2626]" />
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] sm:text-[10.5px] font-extrabold uppercase tracking-wider text-slate-600">Total Wards</span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-blue-100/80 text-[#0D4ED8] border border-blue-200/80 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0 shadow-2xs">
              <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">{stats.totalWards || wards.length}</div>
          <div className="text-[9.5px] sm:text-[10px] text-slate-500 font-semibold mt-1 truncate">Active clinical units</div>
        </div>

        {/* Card 2: Total Rooms */}
        <div className="p-3 sm:p-4 rounded-2xl bg-gradient-to-br from-blue-50/90 via-white to-rose-50/40 border border-slate-200/90 shadow-2xs hover:shadow-md hover:border-sky-300 transition-all flex flex-col justify-between group overflow-hidden relative">
          <div className="h-1 -mt-3 sm:-mt-4 -mx-3 sm:-mx-4 mb-2.5 bg-gradient-to-r from-[#0D4ED8] via-[#7C3AED] to-[#DC2626]" />
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] sm:text-[10.5px] font-extrabold uppercase tracking-wider text-slate-600">Total Rooms</span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-sky-100/80 text-[#0284C7] border border-sky-200/80 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0 shadow-2xs">
              <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 14v.01M12 14v.01M16 14v.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">{stats.totalRooms || 0}</div>
          <div className="text-[9.5px] sm:text-[10px] text-slate-500 font-semibold mt-1 truncate">Across all wards</div>
        </div>

        {/* Card 3: Total Beds */}
        <div className="p-3 sm:p-4 rounded-2xl bg-gradient-to-br from-blue-50/90 via-white to-rose-50/40 border border-slate-200/90 shadow-2xs hover:shadow-md hover:border-indigo-300 transition-all flex flex-col justify-between group overflow-hidden relative">
          <div className="h-1 -mt-3 sm:-mt-4 -mx-3 sm:-mx-4 mb-2.5 bg-gradient-to-r from-[#0D4ED8] via-[#7C3AED] to-[#DC2626]" />
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] sm:text-[10.5px] font-extrabold uppercase tracking-wider text-slate-600">Total Beds</span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-indigo-100/80 text-indigo-700 border border-indigo-200/80 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0 shadow-2xs">
              <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">{stats.totalBeds || 0}</div>
          <div className="text-[10px] sm:text-[10.5px] text-indigo-700 font-black mt-1 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" />
            <span>{stats.occupancyRate}% Occupancy</span>
          </div>
        </div>

        {/* Card 4: Occupied */}
        <div className="p-3 sm:p-4 rounded-2xl bg-gradient-to-br from-rose-50 via-white to-blue-50/40 border border-rose-200/90 shadow-2xs hover:shadow-md hover:border-rose-400 transition-all flex flex-col justify-between group overflow-hidden relative">
          <div className="h-1 -mt-3 sm:-mt-4 -mx-3 sm:-mx-4 mb-2.5 bg-gradient-to-r from-[#DC2626] via-[#E11D48] to-[#0D4ED8]" />
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] sm:text-[10.5px] font-extrabold uppercase tracking-wider text-rose-800">Occupied</span>
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse shadow-xs shadow-rose-500/50" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-rose-950 tracking-tight">{stats.occupied || 0}</div>
          <div className="text-[9.5px] sm:text-[10px] text-rose-700 font-bold mt-1 truncate">Admitted Inpatients</div>
        </div>

        {/* Card 5: Available */}
        <div className="p-3 sm:p-4 rounded-2xl bg-gradient-to-br from-emerald-50 via-white to-blue-50/40 border border-emerald-200/90 shadow-2xs hover:shadow-md hover:border-emerald-400 transition-all flex flex-col justify-between group overflow-hidden relative">
          <div className="h-1 -mt-3 sm:-mt-4 -mx-3 sm:-mx-4 mb-2.5 bg-gradient-to-r from-emerald-500 via-teal-500 to-[#0D4ED8]" />
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] sm:text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-800">Available</span>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 shadow-xs shadow-emerald-500/50" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-emerald-950 tracking-tight">{stats.available || 0}</div>
          <div className="text-[9.5px] sm:text-[10px] text-emerald-700 font-bold mt-1 truncate">Ready for Admission</div>
        </div>

        {/* Card 6: Reserved */}
        <div className="p-3 sm:p-4 rounded-2xl bg-gradient-to-br from-amber-50 via-white to-blue-50/40 border border-amber-200/90 shadow-2xs hover:shadow-md hover:border-amber-400 transition-all flex flex-col justify-between group overflow-hidden relative">
          <div className="h-1 -mt-3 sm:-mt-4 -mx-3 sm:-mx-4 mb-2.5 bg-gradient-to-r from-amber-500 via-orange-500 to-[#0D4ED8]" />
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] sm:text-[10.5px] font-extrabold uppercase tracking-wider text-amber-800">Reserved</span>
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shadow-xs shadow-amber-500/50" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-amber-950 tracking-tight">{stats.reserved || 0}</div>
          <div className="text-[9.5px] sm:text-[10px] text-amber-700 font-bold mt-1 truncate">Planned Admissions</div>
        </div>

        {/* Card 7: Maintenance */}
        <div className="p-3 sm:p-4 rounded-2xl bg-gradient-to-br from-slate-100 via-white to-blue-50/30 border border-slate-300 shadow-2xs hover:shadow-md hover:border-slate-400 transition-all flex flex-col justify-between col-span-2 sm:col-span-1 group overflow-hidden relative">
          <div className="h-1 -mt-3 sm:-mt-4 -mx-3 sm:-mx-4 mb-2.5 bg-gradient-to-r from-slate-500 to-[#0D4ED8]" />
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] sm:text-[10.5px] font-extrabold uppercase tracking-wider text-slate-700">Maintenance</span>
            <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">{stats.maintenance || 0}</div>
          <div className="text-[9.5px] sm:text-[10px] text-slate-600 font-bold mt-1 truncate">Disinfection / Repair</div>
        </div>

      </div>

      {/* 1.5. Doctor Inpatient Admission Orders — Searchable, Filterable, Paginated & Collapsible */}
      {pendingAdmissionOrders.length > 0 && (() => {
        const doctorOrdersCount = pendingAdmissionOrders.filter(o => o.isDoctorOrder).length
        const unassignedCount = pendingAdmissionOrders.length - doctorOrdersCount
        const q = pendingSearch.trim().toLowerCase()
        const filteredPending = pendingAdmissionOrders.filter(ord => {
          if (pendingFilter === 'DOCTOR' && !ord.isDoctorOrder) return false
          if (pendingFilter === 'UNASSIGNED' && ord.isDoctorOrder) return false
          if (!q) return true
          return (
            String(ord.patient_name || '').toLowerCase().includes(q) ||
            String(ord.patient_id || '').toLowerCase().includes(q) ||
            String(ord.admission_id || '').toLowerCase().includes(q) ||
            String(ord.attending_doctor || '').toLowerCase().includes(q) ||
            String(ord.ward_name || '').toLowerCase().includes(q) ||
            String(ord.diagnosis || '').toLowerCase().includes(q)
          )
        })
        const totalPages = Math.max(1, Math.ceil(filteredPending.length / pendingPerPage))
        const safePage = Math.min(pendingPage, totalPages)
        const startIdx = (safePage - 1) * pendingPerPage
        const pagedPending = filteredPending.slice(startIdx, startIdx + pendingPerPage)

        return (
          <div className="rounded-3xl bg-gradient-to-r from-purple-50 via-amber-50/70 to-rose-50/50 border-2 border-purple-200 shadow-sm overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-purple-900 via-[#0f2d59] to-indigo-900 text-white flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping shrink-0" />
                <h2 className="text-xs sm:text-sm font-black tracking-tight">
                  Pending Inpatient Bed Assignments ({pendingAdmissionOrders.length})
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-300/40 text-[10px] font-black uppercase">
                  Action Needed
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="hidden lg:inline text-[11px] text-purple-100/85 font-medium">
                  Search or paginate below — click Assign Bed to place in a Ward
                </span>
                <button
                  type="button"
                  onClick={() => setPendingCollapsed(prev => !prev)}
                  className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-[11px] font-extrabold cursor-pointer transition-colors"
                >
                  {pendingCollapsed ? 'Expand Queue ▼' : 'Hide Queue ▲'}
                </button>
              </div>
            </div>

            {!pendingCollapsed && (
              <div className="p-3 sm:p-4 space-y-3">
                {/* Search + Filter Pills + Per-Page Bar */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 bg-white/90 p-2.5 rounded-2xl border border-purple-200/80">
                  <div className="relative flex-1 min-w-[200px]">
                    <input
                      type="text"
                      value={pendingSearch}
                      onChange={(e) => { setPendingSearch(e.target.value); setPendingPage(1) }}
                      placeholder="Search pending inpatient by name, ID, doctor, or ward..."
                      className="w-full pl-3.5 pr-8 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 focus:bg-white"
                    />
                    {pendingSearch && (
                      <button
                        type="button"
                        onClick={() => { setPendingSearch(''); setPendingPage(1) }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-600 font-black text-xs cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'ALL', label: `All (${pendingAdmissionOrders.length})` },
                      { id: 'DOCTOR', label: `Doctor Orders (${doctorOrdersCount})` },
                      { id: 'UNASSIGNED', label: `Unassigned IPD (${unassignedCount})` },
                    ].map(f => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => { setPendingFilter(f.id as any); setPendingPage(1) }}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold cursor-pointer transition-all ${
                          pendingFilter === f.id
                            ? 'bg-[#0f2d59] text-white shadow-xs'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                    <select
                      value={pendingPerPage}
                      onChange={(e) => { setPendingPerPage(Number(e.target.value)); setPendingPage(1) }}
                      className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200 cursor-pointer"
                      title="Cards per page"
                    >
                      <option value={6}>6 / page</option>
                      <option value={9}>9 / page</option>
                      <option value={12}>12 / page</option>
                    </select>
                  </div>
                </div>

                {/* Paginated Cards Grid */}
                {pagedPending.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-white border border-purple-100 text-center text-xs font-bold text-slate-500">
                    No pending inpatient matches &ldquo;{pendingSearch}&rdquo;.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {pagedPending.map((ord) => (
                      <div
                        key={ord.id}
                        className="p-3.5 rounded-2xl bg-white border border-purple-200/90 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-black text-slate-900 truncate">{ord.patient_name}</div>
                              <div className="text-[11px] font-mono font-bold text-slate-500">
                                ID: {ord.patient_id}{ord.admission_id ? ` • ${ord.admission_id}` : ''}
                              </div>
                            </div>
                            <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase shrink-0 border ${
                              ord.isDoctorOrder
                                ? 'bg-purple-100 text-purple-800 border-purple-200'
                                : 'bg-amber-100 text-amber-800 border-amber-200'
                            }`}>
                              {ord.isDoctorOrder ? 'Doctor Order' : 'Unassigned IPD'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 space-y-0.5 pt-1 border-t border-slate-100">
                            <div>
                              <span className="text-slate-400 font-bold">Recommended Ward:</span>{' '}
                              <span className="font-extrabold text-[#0D4ED8]">{ord.ward_name}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 font-bold">Doctor:</span>{' '}
                              <span className="font-bold text-slate-800">{ord.attending_doctor}</span>
                            </div>
                            {ord.diagnosis && (
                              <div className="truncate" title={ord.diagnosis}>
                                <span className="text-slate-400 font-bold">Diagnosis:</span>{' '}
                                <span className="font-medium text-slate-700">{ord.diagnosis}</span>
                              </div>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openAssignBedForOrder(ord)}
                          className="w-full py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-xs shadow-sm active:scale-[0.99] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Bed className="w-3.5 h-3.5" />
                          <span>Assign Bed Now</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Pagination Footer */}
                {filteredPending.length > pendingPerPage && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                    <span className="text-[11px] font-bold text-slate-600 tabular-nums">
                      Showing {startIdx + 1}–{Math.min(startIdx + pendingPerPage, filteredPending.length)} of {filteredPending.length} pending inpatients
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPendingPage(p => Math.max(1, p - 1))}
                        className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold disabled:opacity-40 cursor-pointer"
                      >
                        ← Prev
                      </button>
                      <span className="px-3 py-1.5 rounded-xl bg-[#0f2d59] text-white font-black text-[11px] tabular-nums">
                        Page {safePage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setPendingPage(p => Math.min(totalPages, p + 1))}
                        className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold disabled:opacity-40 cursor-pointer"
                      >
                        Next →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })()}

      {/* 2. Controls & Search Toolbar */}
      <div className="p-3 sm:p-4 rounded-3xl bg-white border border-slate-200 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 sm:gap-3.5">
        
        {/* Left: View Tabs */}
        <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-100/90 border border-slate-200/90 overflow-x-auto no-scrollbar scroll-smooth w-full lg:w-auto shadow-2xs">
          <button
            onClick={() => setViewMode('hierarchy')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0 flex-1 sm:flex-initial ${
              viewMode === 'hierarchy'
                ? 'bg-white text-[#0D4ED8] shadow-sm font-black border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <svg className={`w-4 h-4 shrink-0 ${viewMode === 'hierarchy' ? 'text-[#0D4ED8]' : 'text-slate-500'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
            <span className="whitespace-nowrap">Ward Hierarchy</span>
          </button>
          <button
            onClick={() => setViewMode('roster')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0 flex-1 sm:flex-initial ${
              viewMode === 'roster'
                ? 'bg-white text-rose-700 shadow-sm font-black border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <svg className={`w-4 h-4 shrink-0 ${viewMode === 'roster' ? 'text-rose-600' : 'text-slate-500'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
            </svg>
            <span className="whitespace-nowrap">Inpatient Roster</span>
            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black border border-rose-200">
              {activeInpatients.length}
            </span>
          </button>
          <button
            onClick={() => setViewMode('billing')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0 flex-1 sm:flex-initial ${
              viewMode === 'billing'
                ? 'bg-white text-emerald-700 shadow-sm font-black border border-emerald-200/90'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <Wallet className={`w-4 h-4 shrink-0 ${viewMode === 'billing' ? 'text-emerald-600' : 'text-slate-500'}`} />
            <span className="whitespace-nowrap">Bed Billing</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
              billingKpis.unpaidCount > 0
                ? 'bg-amber-100 text-amber-800 border-amber-200'
                : 'bg-emerald-100 text-emerald-800 border-emerald-200'
            }`}>
              {billingKpis.unpaidCount > 0 ? `$${billingKpis.totalRemaining.toFixed(0)} Due` : 'All Paid'}
            </span>
          </button>
          <button
            onClick={() => setViewMode('transfers')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0 flex-1 sm:flex-initial ${
              viewMode === 'transfers'
                ? 'bg-white text-[#0D4ED8] shadow-sm font-black border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <svg className={`w-4 h-4 shrink-0 ${viewMode === 'transfers' ? 'text-[#0D4ED8]' : 'text-slate-500'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
            </svg>
            <span className="whitespace-nowrap">Transfer Log</span>
            <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-black border border-blue-200">
              {transfers.length}
            </span>
          </button>
        </div>

        {/* Middle: Search & Filter Inputs */}
        <div className="flex flex-col sm:flex-row flex-1 items-stretch sm:items-center gap-2 sm:gap-2.5 w-full">
          {/* Search Input */}
          <div className="relative flex-1 min-w-0 sm:min-w-[180px]">
            <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search patient, bed (e.g. M-002), doctor..."
              className="w-full pl-9 pr-7 py-2.5 rounded-2xl bg-slate-50/80 border border-slate-200 text-xs font-semibold placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D4ED8] focus:bg-white shadow-2xs"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          {/* Filters: Ward & Status Grid on Mobile */}
          <div className="grid grid-cols-2 sm:flex gap-2 sm:gap-2.5 shrink-0">
            {/* Ward Filter */}
            <select
              value={selectedWardFilter}
              onChange={(e) => setSelectedWardFilter(e.target.value)}
              className="px-3 py-2.5 rounded-2xl bg-slate-50/80 border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0D4ED8] cursor-pointer shadow-2xs truncate"
            >
              <option value="ALL">All Wards ({wards.length})</option>
              {wards.map(w => (
                <option key={w.name} value={w.name}>
                  {w.name} ({w.availableBeds} free)
                </option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={selectedStatusFilter}
              onChange={(e) => setSelectedStatusFilter(e.target.value)}
              className="px-3 py-2.5 rounded-2xl bg-slate-50/80 border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0D4ED8] cursor-pointer shadow-2xs truncate"
            >
              <option value="ALL">All Statuses</option>
              <option value="AVAILABLE">Available Only</option>
              <option value="OCCUPIED">Occupied Only</option>
              <option value="RESERVED">Reserved Only</option>
              <option value="MAINTENANCE">Maintenance Only</option>
            </select>
          </div>
        </div>

        {/* Right: Structure Creation Buttons */}
        <div className="grid grid-cols-3 sm:flex items-center gap-1.5 sm:gap-2 shrink-0 w-full lg:w-auto">
          <button
            onClick={() => setShowAddWardModal(true)}
            className="px-3.5 py-2.5 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 text-xs font-extrabold transition-all border border-slate-200 hover:border-slate-300 flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer shadow-2xs"
            title="Create a new hospital ward"
          >
            <svg className="w-3.5 h-3.5 text-blue-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
            </svg>
            <span>Ward</span>
          </button>
          <button
            onClick={() => {
              if (wards.length > 0) setRoomForm(prev => ({ ...prev, ward_name: wards[0].name }))
              setShowAddRoomModal(true)
            }}
            className="px-3.5 py-2.5 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 text-xs font-extrabold transition-all border border-slate-200 hover:border-slate-300 flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer shadow-2xs"
            title="Create a new room in a ward"
          >
            <svg className="w-3.5 h-3.5 text-sky-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
            </svg>
            <span>Room</span>
          </button>
          <button
            onClick={() => {
              if (wards.length > 0) setBedForm(prev => ({ ...prev, ward_name: wards[0].name, room_no: wards[0].rooms[0]?.roomNo || 'Room 1' }))
              setShowAddBedModal(true)
            }}
            className="px-3.5 py-2.5 rounded-2xl bg-blue-50 hover:bg-blue-100 text-[#0D4ED8] text-xs font-black transition-all border border-blue-200 hover:border-blue-300 flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer shadow-2xs"
            title="Add a bed to a room"
          >
            <svg className="w-3.5 h-3.5 text-[#0D4ED8] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
            </svg>
            <span>Bed</span>
          </button>
        </div>

      </div>

      {/* 3. Main Content Area Based on View Mode */}
      {loading ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 shadow-sm space-y-3">
          <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-bold text-slate-500">Loading Ward & Bed Hierarchy from Database...</p>
        </div>
      ) : viewMode === 'hierarchy' ? (
        /* ======================================================== */
        /* VIEW 1: HIERARCHICAL WARD -> ROOM -> BED CARDS           */
        /* ======================================================== */
        <div className="space-y-4">
          {filteredWards.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto border border-slate-200">
                <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <h2 className="text-base font-black text-slate-800 tracking-tight">No Wards or Beds Match Filter</h2>
              <p className="text-xs text-slate-500">Try changing your search query or selecting a different status filter.</p>
              <button
                onClick={() => {
                  setSelectedWardFilter('ALL')
                  setSelectedStatusFilter('ALL')
                  setSearchQuery('')
                }}
                className="mt-2 px-4 py-2 rounded-xl bg-blue-50 text-blue-700 text-xs font-bold hover:bg-blue-100 transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            filteredWards.map(ward => {
              const isExpanded = expandedWards[ward.name] !== false
              return (
                <div 
                  key={ward.name}
                  className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden transition-all duration-200 hover:border-slate-300"
                >
                  {/* Ward Header Accordion */}
                  <div 
                    onClick={() => toggleWard(ward.name)}
                    className="p-3.5 sm:p-5 bg-gradient-to-r from-slate-50/90 via-slate-50/50 to-white border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 cursor-pointer select-none hover:bg-slate-100/70 transition-colors"
                  >
                    <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
                      <button 
                        type="button"
                        className="w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-700 flex items-center justify-center font-black text-xs shadow-2xs transition-transform shrink-0 mt-0.5 sm:mt-0"
                      >
                        <svg className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" />
                        </svg>
                      </button>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight truncate">
                            {ward.name}
                          </h2>
                          <span className="px-2 py-0.5 rounded-lg bg-blue-50 border border-blue-200 text-[#0D4ED8] text-[9.5px] sm:text-[10px] font-black tracking-wider uppercase font-mono shadow-2xs shrink-0">
                            {ward.code}
                          </span>
                        </div>
                        <p className="text-[10.5px] sm:text-[11px] text-slate-500 font-medium mt-0.5 truncate">
                          {ward.department} • {ward.description || 'Inpatient clinical care unit'}
                        </p>
                      </div>
                    </div>

                    {/* Ward Capacity Pills & Actions */}
                    <div className="flex flex-wrap items-center justify-between sm:justify-start gap-1.5 sm:gap-2.5 text-xs font-bold pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <span className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 shadow-2xs flex items-center gap-1.5 font-semibold text-[11px] sm:text-xs">
                          <svg className="w-3.5 h-3.5 text-slate-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 14v.01M12 14v.01M16 14v.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                          </svg>
                          <span>{ward.rooms.length} Rooms</span>
                        </span>
                        <span className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 shadow-2xs flex items-center gap-1.5 font-semibold text-[11px] sm:text-xs">
                          <svg className="w-3.5 h-3.5 text-indigo-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                          </svg>
                          <span>{ward.totalBeds} Beds</span>
                        </span>
                        <span className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 shadow-2xs flex items-center gap-1.5 font-bold text-[11px] sm:text-xs">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50 shrink-0" />
                          <span>{ward.availableBeds} Avail</span>
                        </span>
                        <span className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 shadow-2xs flex items-center gap-1.5 font-bold text-[11px] sm:text-xs">
                          <span className="w-2 h-2 rounded-full bg-rose-500 shadow-sm shadow-rose-500/50 animate-pulse shrink-0" />
                          <span>{ward.occupiedBeds} Occ</span>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleDeleteWard(ward.name)
                        }}
                        className="w-8 h-8 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 text-slate-400 hover:text-rose-600 flex items-center justify-center transition-colors shadow-2xs cursor-pointer shrink-0 ml-auto md:ml-0"
                        title={ward.occupiedBeds > 0 ? "Cannot delete ward while beds are occupied" : "Delete empty ward"}
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  {/* Ward Rooms Container (Collapsible) */}
                  {isExpanded && (
                    <div className="p-3 sm:p-5 md:p-6 space-y-4 sm:space-y-5 bg-slate-50/50">
                      {ward.rooms.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500 font-medium bg-white rounded-2xl border border-dashed border-slate-300">
                          No rooms registered in {ward.name} yet. Click "+ Room" above to add the first room.
                        </div>
                      ) : (
                        ward.rooms.map(room => (
                          <div 
                            key={room.roomNo}
                            className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-5 shadow-xs space-y-3.5 sm:space-y-4 hover:border-slate-300 transition-all"
                          >
                            {/* Room Header */}
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3 border-b border-slate-100 pb-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-sky-50 text-[#0284C7] border border-sky-200/80 flex items-center justify-center text-xs font-black shadow-2xs shrink-0">
                                  <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 14v.01M12 14v.01M16 14v.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                                  </svg>
                                </span>
                                <div>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs sm:text-sm font-black text-slate-900 tracking-tight">
                                      {room.roomNo}
                                    </span>
                                    {room.roomName && room.roomName !== room.roomNo && (
                                      <span className="text-xs text-slate-500 font-medium">
                                        ({room.roomName})
                                      </span>
                                    )}
                                    <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[9.5px] sm:text-[10px] font-bold border border-slate-200">
                                      {room.roomType}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] sm:text-[10.5px] font-black shadow-2xs inline-flex items-center gap-1">
                                      <svg className="w-3 h-3 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                      </svg>
                                      <span>${room.daily_rate ?? room.dailyRate ?? 25}/day</span>
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-between sm:justify-start gap-1.5 sm:gap-2 text-[11px] font-bold">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-mono text-[9.5px] sm:text-[10px] border border-slate-200 font-bold">
                                    Cap: {room.capacity || room.totalBeds || 4}
                                  </span>
                                  <span className={`px-2 py-0.5 rounded-lg text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider border ${
                                    (room.isFull || (room.occupiedBeds >= (room.capacity || 4)))
                                      ? 'bg-rose-100 text-rose-800 border-rose-200'
                                      : room.occupiedBeds === 0
                                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                      : 'bg-blue-50 text-blue-800 border-blue-200'
                                  }`}>
                                    {room.statusText || `${room.occupiedBeds}/${room.capacity || 4} Occ`}
                                  </span>
                                  <span className="text-emerald-700 font-bold text-[10.5px] sm:text-[11px] px-1">{room.availableBeds} Free</span>
                                </div>

                                <div className="flex items-center gap-1 sm:gap-1.5">
                                  {/* Quick Add Bed button */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBedForm({
                                        ward_name: ward.name,
                                        room_no: room.roomNo,
                                        bed_no: `Bed ${String(ward.totalBeds + 1).padStart(3, '0')}`,
                                        bed_type: room.roomType || 'Standard',
                                        status: 'AVAILABLE',
                                        notes: ''
                                      })
                                      setShowAddBedModal(true)
                                    }}
                                    className="px-2 sm:px-2.5 py-1 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0D4ED8] text-[10px] sm:text-[10.5px] font-black transition-colors cursor-pointer flex items-center gap-1 shadow-2xs border border-blue-200"
                                    title="Add an individual bed to this room"
                                  >
                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
                                    </svg>
                                    <span>Bed</span>
                                  </button>

                                  {/* Expand Capacity button */}
                                  <button
                                    type="button"
                                    onClick={() => openExpandCapacityModal(ward.name, room.roomNo, room.capacity || room.totalBeds || 4, room.beds.length)}
                                    className="px-2 sm:px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] sm:text-[10.5px] font-bold transition-colors cursor-pointer flex items-center gap-1 shadow-2xs border border-slate-200"
                                    title="Expand room capacity"
                                  >
                                    <svg className="w-3 h-3 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                    </svg>
                                    <span className="hidden sm:inline">Capacity</span>
                                    <span className="sm:hidden">Cap</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleDeleteRoom(ward.name, room.roomNo)}
                                    className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                    title="Delete room"
                                  >
                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                  </button>
                                </div>
                              </div>
                            </div>

                            {/* Beds Grid for this Room */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3.5">
                              {room.beds.map(bed => {
                                const isAvailable = bed.status === 'AVAILABLE'
                                const isOccupied = bed.status === 'OCCUPIED'
                                const isReserved = bed.status === 'RESERVED'
                                const isMaint = bed.status === 'MAINTENANCE'

                                return (
                                  <div
                                    key={bed.bed_no}
                                    onClick={() => handleBedClick(bed, ward.name, room.roomNo)}
                                    className={`group p-3.5 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col justify-between relative shadow-2xs hover:shadow-lg hover:-translate-y-1 overflow-hidden ${
                                      isOccupied
                                        ? 'bg-gradient-to-br from-blue-50/60 via-white to-rose-50/80 border-rose-200 hover:border-rose-400'
                                        : isAvailable
                                        ? 'bg-gradient-to-br from-blue-50/80 via-white to-emerald-50/60 border-blue-200 hover:border-blue-400'
                                        : isReserved
                                        ? 'bg-gradient-to-br from-blue-50/70 via-white to-amber-50/70 border-amber-200 hover:border-amber-400'
                                        : 'bg-gradient-to-br from-blue-50/40 via-white to-slate-100 border-slate-300 hover:border-slate-400'
                                    }`}
                                  >
                                    {/* Symmetrical 2-Color Logo Gradient Top Accent Bar */}
                                    <div className="h-1 -mt-3.5 -mx-3.5 mb-2.5 bg-gradient-to-r from-[#0D4ED8] via-[#7C3AED] to-[#DC2626] opacity-90 group-hover:opacity-100 transition-opacity" />

                                    {/* Top Row: Bed No & Status Pill */}
                                    <div className="flex items-center justify-between gap-1 mb-2">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                          isOccupied ? 'bg-rose-500 animate-pulse shadow-xs shadow-rose-500/50' : isAvailable ? 'bg-emerald-500 shadow-xs shadow-emerald-500/50' : isReserved ? 'bg-amber-500' : 'bg-slate-400'
                                        }`} />
                                        <span className="text-xs font-black text-slate-900 font-mono tracking-tight truncate px-1.5 py-0.5 rounded-md bg-slate-100/90 border border-slate-200">
                                          {bed.bed_no}
                                        </span>
                                      </div>
                                      <span
                                        className={`px-2 py-0.5 rounded-md text-[9.5px] font-black uppercase tracking-wider border shrink-0 ${
                                          isOccupied
                                            ? 'bg-rose-100 text-rose-800 border-rose-200'
                                            : isAvailable
                                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                            : isReserved
                                            ? 'bg-amber-100 text-amber-800 border-amber-200'
                                            : 'bg-slate-200 text-slate-700 border-slate-300'
                                        }`}
                                      >
                                        {bed.status}
                                      </span>
                                    </div>

                                    {/* Middle Row: Patient Info if Occupied, or Available prompt */}
                                    <div className="min-h-[46px] flex flex-col justify-center text-left">
                                      {isOccupied ? (
                                        <div className="space-y-0.5">
                                          <div className="text-xs font-black text-slate-900 truncate group-hover:text-rose-900 transition-colors" title={bed.patient_name || ''}>
                                            {bed.patient_name || 'Admitted Patient'}
                                          </div>
                                          <div className="text-[10px] text-slate-500 font-mono font-bold truncate">
                                            ID: {bed.patient_id}
                                          </div>
                                          {bed.doctor_name && (
                                            <div className="text-[10px] text-slate-600 truncate flex items-center gap-1 font-medium">
                                              <svg className="w-3 h-3 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                              </svg>
                                              <span className="truncate">{bed.doctor_name}</span>
                                            </div>
                                          )}
                                          {(() => {
                                            const cardBill = getAdmissionBillingInfo(bed)
                                            if (!cardBill) return null
                                            return (
                                              <div className="pt-1 flex items-center justify-between gap-1 text-[9.5px] font-black">
                                                <span className="text-emerald-700 font-mono">
                                                  Paid ${cardBill.amount_paid.toFixed(0)}
                                                </span>
                                                <span className={`px-1.5 py-0.5 rounded font-mono ${
                                                  cardBill.remaining_balance > 0
                                                    ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                                    : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                                }`}>
                                                  {cardBill.remaining_balance > 0 ? `Left $${cardBill.remaining_balance.toFixed(0)}` : 'Paid Full'}
                                                </span>
                                              </div>
                                            )
                                          })()}
                                        </div>
                                      ) : isAvailable ? (
                                        <div className="space-y-0.5">
                                          <div className="text-xs font-bold text-emerald-800">
                                            Ready for Admission
                                          </div>
                                          <div className="text-[10px] text-emerald-600 font-medium">
                                            Click to assign patient &rarr;
                                          </div>
                                        </div>
                                      ) : isReserved ? (
                                        <div className="text-[11px] text-amber-800 font-bold">
                                          Reserved Admission
                                        </div>
                                      ) : (
                                        <div className="text-[11px] text-slate-600 font-medium">
                                          Under cleaning / repair
                                        </div>
                                      )}
                                    </div>

                                    {/* Bottom Action Footer */}
                                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500 font-semibold">
                                      <span className="truncate max-w-[80px] sm:max-w-[100px]">{bed.bed_type || 'Standard'}</span>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <span className="font-black text-slate-800 bg-gradient-to-r from-blue-50 via-white to-rose-50 border border-slate-200 px-1.5 py-0.5 rounded-md text-[10px] shadow-2xs">
                                          ${bed.daily_rate ?? bed.dailyRate ?? room.daily_rate ?? room.dailyRate ?? 25}/d
                                        </span>
                                        <span className="bg-gradient-to-r from-[#0D4ED8] to-[#DC2626] bg-clip-text text-transparent font-black text-[10.5px] group-hover:underline">
                                          Details &rarr;
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      ) : viewMode === 'roster' ? (
        /* ======================================================== */
        /* VIEW 2: ACTIVE INPATIENT ROSTER TABLE                    */
        /* ======================================================== */
        <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-black text-slate-900">Current Inpatient Roster</h2>
              <p className="text-xs text-slate-500">All currently admitted patients staying across hospital wards and beds.</p>
            </div>
            <span className="px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
              {activeInpatients.length} Active Patients
            </span>
          </div>

          {activeInpatients.length === 0 ? (
            <div className="p-8 sm:p-12 text-center text-slate-500 space-y-2">
              <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <svg className="w-6 h-6 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                </svg>
              </div>
              <p className="text-sm font-bold">No active inpatients found</p>
              <p className="text-xs text-slate-400">All beds are currently available or no admissions match your search.</p>
            </div>
          ) : (
            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3.5 pl-5">Patient Name & ID</th>
                    <th className="p-3.5">Ward & Room</th>
                    <th className="p-3.5">Bed No</th>
                    <th className="p-3.5">Admitted Date</th>
                    <th className="p-3.5">Attending Doctor</th>
                    <th className="p-3.5">Bed Billing (Paid / Left)</th>
                    <th className="p-3.5">Diagnosis</th>
                    <th className="p-3.5 text-right pr-5">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeInpatients.map((item, idx) => {
                    const billInfo = getAdmissionBillingInfo(item)
                    return (
                    <tr key={`${item.bed_no}-${idx}`} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3.5 pl-5">
                        <div className="font-extrabold text-slate-900">{item.patient_name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{item.patient_id}</div>
                      </td>
                      <td className="p-3.5">
                        <div className="font-bold text-slate-800">{item.wardName}</div>
                        <div className="text-[11px] text-slate-500">{item.roomNo}</div>
                      </td>
                      <td className="p-3.5">
                        <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 font-mono font-bold border border-rose-200 text-[11px]">
                          {item.bed_no}
                        </span>
                      </td>
                      <td className="p-3.5 text-slate-600 font-medium">
                        {item.admission_date || 'Active'}
                      </td>
                      <td className="p-3.5 text-slate-800 font-bold">
                        {item.doctor_name || 'General Physician'}
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        {billInfo ? (
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5 text-[11px]">
                              <span className="font-black text-emerald-700">Paid ${billInfo.amount_paid.toFixed(2)}</span>
                              <span className="text-slate-300">/</span>
                              <span className="font-bold text-slate-700">${billInfo.total_bed_bill.toFixed(2)}</span>
                            </div>
                            <div>
                              {billInfo.remaining_balance > 0 ? (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black">
                                  Left: ${billInfo.remaining_balance.toFixed(2)}
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black">
                                  Paid in Full
                                </span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            ${item.daily_rate ?? item.dailyRate ?? 25}/day
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-slate-600 max-w-[180px] truncate" title={item.diagnosis || ''}>
                        {item.diagnosis || 'Under Treatment'}
                      </td>
                      <td className="p-3.5 pr-5 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          onClick={() => openBillingModal(item)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-extrabold text-[11px] transition-colors cursor-pointer"
                        >
                          Billing
                        </button>
                        <button
                          onClick={() => {
                            setViewProfilePatientId(item.patient_id)
                            setShowProfileModal(true)
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition-colors cursor-pointer"
                        >
                          Profile
                        </button>
                        <button
                          onClick={() => openTransferModal(item)}
                          className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#0D4ED8] font-bold text-[11px] transition-colors cursor-pointer"
                        >
                          Transfer
                        </button>
                        <button
                          onClick={() => openDischarge(item)}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] transition-colors cursor-pointer"
                        >
                          Discharge
                        </button>
                      </td>
                    </tr>
                  )})}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : viewMode === 'billing' ? (
        /* ======================================================== */
        /* VIEW 3: INPATIENT BED BILLING & PAYMENT CONTROL          */
        /* ======================================================== */
        <div className="space-y-5">
          {/* 4 Financial KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Total Bed Charges</span>
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#0D4ED8] flex items-center justify-center">
                  <Receipt className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-slate-900 font-mono">${billingKpis.totalBilled.toFixed(2)}</div>
              <div className="text-[11px] text-slate-500 font-semibold mt-1">
                Across {billingKpis.totalAdmissions} {includeDischargedBilling ? 'total' : 'active'} admissions
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/70 via-white to-white border border-emerald-200 shadow-xs">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">Total Paid (Collected)</span>
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-emerald-800 font-mono">${billingKpis.totalPaid.toFixed(2)}</div>
              <div className="text-[11px] text-emerald-700 font-semibold mt-1">
                Verified inpatient bed payments
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-gradient-to-br from-rose-50/80 via-white to-white border border-rose-200 shadow-xs">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-rose-700">Remaining Balance</span>
                <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-rose-800 font-mono">${billingKpis.totalRemaining.toFixed(2)}</div>
              <div className="text-[11px] text-rose-700 font-semibold mt-1">
                Outstanding balance to collect
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-50/80 via-white to-white border border-amber-200 shadow-xs">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800">Unpaid / Partial Beds</span>
                <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-amber-900 font-mono">{billingKpis.unpaidCount}</div>
              <div className="text-[11px] text-amber-800 font-semibold mt-1">
                Patients with remaining bed balance
              </div>
            </div>
          </div>

          {/* Inpatient Billing Control Table Card */}
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-600" />
                  <span>Inpatient Bed Billing & Payment Control</span>
                </h2>
                <p className="text-xs text-slate-500">
                  Track daily accommodation charges, partial deposits, remaining balances, and print official receipts.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200 text-[11px] font-bold">
                  <button
                    onClick={() => setBillingStatusFilter('ALL')}
                    className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${billingStatusFilter === 'ALL' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'}`}
                  >
                    All
                  </button>
                  <button
                    onClick={() => setBillingStatusFilter('DUE')}
                    className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${billingStatusFilter === 'DUE' ? 'bg-white text-rose-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'}`}
                  >
                    Balance Due
                  </button>
                  <button
                    onClick={() => setBillingStatusFilter('PAID')}
                    className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${billingStatusFilter === 'PAID' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'}`}
                  >
                    Fully Paid
                  </button>
                </div>
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-xl cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeDischargedBilling}
                    onChange={(e) => setIncludeDischargedBilling(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <span>Show Discharged</span>
                </label>
              </div>
            </div>

            {filteredBillingAdmissions.length === 0 ? (
              <div className="p-8 sm:p-12 text-center text-slate-500 space-y-2">
                <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-500 flex items-center justify-center mx-auto">
                  <Wallet className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-slate-800">No inpatient billing records match this filter</p>
                <p className="text-xs text-slate-400">Admit a patient to a ward bed or adjust your search/status filter above.</p>
              </div>
            ) : (
              <div className="overflow-x-auto scrollbar-thin">
                <table className="w-full min-w-[900px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3.5 pl-5">Patient & Admission</th>
                      <th className="p-3.5">Ward / Room / Bed</th>
                      <th className="p-3.5">Stay & Daily Rate</th>
                      <th className="p-3.5 text-right">Total Bill</th>
                      <th className="p-3.5 text-right">Amount Paid</th>
                      <th className="p-3.5 text-right">Remaining</th>
                      <th className="p-3.5 text-center">Payment Status</th>
                      <th className="p-3.5 text-right pr-5">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBillingAdmissions.map((adm) => {
                      const days = Math.max(1, Number(adm.days_stayed ?? 1))
                      const rate = Number(adm.daily_rate ?? 25)
                      const totalBill = Number(adm.total_bed_bill ?? (days * rate))
                      const paid = Number(adm.amount_paid ?? 0)
                      const remaining = Number(adm.remaining_balance ?? Math.max(0, totalBill - paid))
                      const status = adm.billing_status || (remaining <= 0 ? 'PAID' : paid > 0 ? 'PARTIALLY_PAID' : 'UNPAID')
                      const isDischarged = (adm.status || '').toUpperCase() === 'DISCHARGED'

                      return (
                        <tr key={adm.admission_id || adm.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-3.5 pl-5">
                            <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                              <span>{adm.patient_name}</span>
                              {isDischarged && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[9px] font-black uppercase">
                                  Discharged
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {adm.patient_id} • {adm.admission_id}
                            </div>
                          </td>
                          <td className="p-3.5">
                            <div className="font-bold text-slate-800">{adm.ward_name}</div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {adm.room_no || 'Room 1'} • Bed {adm.bed_no}
                            </div>
                          </td>
                          <td className="p-3.5">
                            <div className="font-bold text-slate-800">
                              {days} {days === 1 ? 'day' : 'days'} × ${rate.toFixed(2)}/day
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Admitted: {adm.admission_date || 'Active'}
                            </div>
                          </td>
                          <td className="p-3.5 text-right font-mono font-black text-slate-900">
                            ${totalBill.toFixed(2)}
                          </td>
                          <td className="p-3.5 text-right font-mono font-black text-emerald-700">
                            ${paid.toFixed(2)}
                            {Number(adm.payments_count || 0) > 0 && (
                              <div className="text-[10px] font-sans font-semibold text-slate-400">
                                {adm.payments_count} receipt{adm.payments_count === 1 ? '' : 's'}
                              </div>
                            )}
                          </td>
                          <td className="p-3.5 text-right font-mono font-black">
                            <span className={remaining > 0 ? 'text-rose-700' : 'text-emerald-700'}>
                              ${remaining.toFixed(2)}
                            </span>
                          </td>
                          <td className="p-3.5 text-center">
                            {status === 'PAID' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10.5px] font-black uppercase">
                                <Check className="w-3 h-3" /> Paid
                              </span>
                            ) : status === 'PARTIALLY_PAID' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10.5px] font-black uppercase">
                                Partial
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 border border-rose-200 text-[10.5px] font-black uppercase">
                                Unpaid
                              </span>
                            )}
                          </td>
                          <td className="p-3.5 pr-5 text-right whitespace-nowrap">
                            <button
                              onClick={() => openBillingModal({ admission_id: adm.admission_id, patient_id: adm.patient_id, id: adm.id })}
                              className={`px-3 py-1.5 rounded-xl font-extrabold text-[11px] transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-2xs ${
                                remaining > 0
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                              }`}
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>{remaining > 0 ? 'Collect Payment' : 'View Receipts'}</span>
                            </button>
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
      ) : (
        /* ======================================================== */
        /* VIEW 3: BED TRANSFER AUDIT HISTORY LOG                   */
        /* ======================================================== */
        <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-black text-slate-900">Bed Transfer Audit History</h2>
              <p className="text-xs text-slate-500">Chronological tracking record of all inpatient bed and room reassignments.</p>
            </div>
            <span className="px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-[#0D4ED8] text-xs font-bold">
              {transfers.length} Total Moves
            </span>
          </div>

          {transfers.length === 0 ? (
            <div className="p-8 sm:p-12 text-center text-slate-500 space-y-2">
              <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <svg className="w-6 h-6 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                </svg>
              </div>
              <p className="text-sm font-bold">No bed transfer logs found</p>
              <p className="text-xs text-slate-400">All patients are in their original admitted beds.</p>
            </div>
          ) : (
            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3.5 pl-5">Date & Time</th>
                    <th className="p-3.5">Patient</th>
                    <th className="p-3.5">Previous Location</th>
                    <th className="p-3.5"></th>
                    <th className="p-3.5">New Assigned Location</th>
                    <th className="p-3.5">Transfer Reason</th>
                    <th className="p-3.5 pr-5">Transferred By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transfers.map(item => (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3.5 pl-5 font-medium text-slate-500 whitespace-nowrap">
                        {new Date(item.transfer_date).toLocaleString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </td>
                      <td className="p-3.5">
                        <div className="font-extrabold text-slate-900">{item.patient_name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{item.patient_id}</div>
                      </td>
                      <td className="p-3.5">
                        <div className="font-bold text-slate-700">{item.from_ward}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {item.from_room || 'Room 1'} • Bed: {item.from_bed}
                        </div>
                      </td>
                      <td className="p-3.5 text-slate-400 font-bold text-center">
                        <svg className="w-4 h-4 mx-auto text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                        </svg>
                      </td>
                      <td className="p-3.5">
                        <div className="font-bold text-emerald-800">{item.to_ward}</div>
                        <div className="text-[11px] text-emerald-700 font-mono">
                          {item.to_room || 'Room 1'} • Bed: {item.to_bed}
                        </div>
                      </td>
                      <td className="p-3.5 text-slate-600 max-w-[220px] truncate" title={item.reason || ''}>
                        {item.reason || 'Clinical reallocation'}
                      </td>
                      <td className="p-3.5 pr-5 font-semibold text-slate-700">
                        {item.transferred_by || 'Reception Staff'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 1: BED DETAILS & DIRECT ACTION MODAL               */}
      {/* ======================================================== */}
      {mounted && showBedDetailsModal && selectedBedForDetails && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5 animate-scale-up my-auto">
            
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl font-black ${
                  selectedBedForDetails.status === 'OCCUPIED'
                    ? 'bg-rose-100 text-rose-800'
                    : selectedBedForDetails.status === 'AVAILABLE'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-100 text-slate-700'
                }`}>
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                  </svg>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-black text-slate-900">{selectedBedForDetails.bed_no}</h2>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                      selectedBedForDetails.status === 'OCCUPIED'
                        ? 'bg-rose-100 text-rose-800'
                        : selectedBedForDetails.status === 'AVAILABLE'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-800'
                    }`}>
                      {selectedBedForDetails.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium">
                    {selectedBedForDetails.ward_name} • {selectedBedForDetails.room_no || 'Room 1'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowBedDetailsModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Bed Details Content */}
            {selectedBedForDetails.status === 'OCCUPIED' ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Current Patient Details
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-extrabold text-slate-900">
                        {selectedBedForDetails.patient_name}
                      </div>
                      <div className="text-xs text-slate-500 font-mono">
                        ID: {selectedBedForDetails.patient_id}
                      </div>
                    </div>
                    {selectedBedForDetails.admission_id && (
                      <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 text-xs font-mono font-bold">
                        {selectedBedForDetails.admission_id}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-xs text-slate-600">
                    <div>
                      <span className="text-slate-400 block text-[10.5px]">Admission Date</span>
                      <span className="font-semibold">{selectedBedForDetails.admission_date || 'Active'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10.5px]">Attending Doctor</span>
                      <span className="font-semibold">{selectedBedForDetails.doctor_name || 'General Physician'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10.5px]">Accommodation Fee</span>
                      <span className="font-extrabold text-emerald-800">${selectedBedForDetails.daily_rate ?? selectedBedForDetails.dailyRate ?? 25}.00 / day</span>
                    </div>
                  </div>

                  {selectedBedForDetails.diagnosis && (
                    <div className="pt-2 border-t border-slate-200 text-xs">
                      <span className="text-slate-400 block text-[10.5px]">Diagnosis</span>
                      <span className="font-medium text-slate-800">{selectedBedForDetails.diagnosis}</span>
                    </div>
                  )}

                  {/* Live Bed Billing Summary Strip */}
                  {(() => {
                    const bInfo = getAdmissionBillingInfo(selectedBedForDetails)
                    if (!bInfo) return null
                    return (
                      <div className="pt-2.5 border-t border-slate-200">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">
                            Bed Payment Summary ({bInfo.days_stayed}d × ${bInfo.daily_rate.toFixed(2)})
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            bInfo.remaining_balance <= 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : bInfo.amount_paid > 0
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}>
                            {bInfo.remaining_balance <= 0 ? 'Paid in Full' : bInfo.amount_paid > 0 ? 'Partially Paid' : 'Unpaid'}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="p-2 rounded-xl bg-white border border-slate-200">
                            <div className="text-[10px] font-bold text-slate-400 uppercase">Total Bill</div>
                            <div className="text-sm font-black text-slate-900 font-mono">${bInfo.total_bed_bill.toFixed(2)}</div>
                          </div>
                          <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200">
                            <div className="text-[10px] font-bold text-emerald-700 uppercase">Paid</div>
                            <div className="text-sm font-black text-emerald-800 font-mono">${bInfo.amount_paid.toFixed(2)}</div>
                          </div>
                          <div className={`p-2 rounded-xl border ${bInfo.remaining_balance > 0 ? 'bg-rose-50 border-rose-200' : 'bg-slate-50 border-slate-200'}`}>
                            <div className={`text-[10px] font-bold uppercase ${bInfo.remaining_balance > 0 ? 'text-rose-700' : 'text-slate-500'}`}>Remaining</div>
                            <div className={`text-sm font-black font-mono ${bInfo.remaining_balance > 0 ? 'text-rose-800' : 'text-emerald-700'}`}>${bInfo.remaining_balance.toFixed(2)}</div>
                          </div>
                        </div>
                      </div>
                    )
                  })()}
                </div>

                {/* Actions for Occupied Bed */}
                <button
                  onClick={() => openBillingModal(selectedBedForDetails)}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Wallet className="w-4 h-4" />
                  <span>Bed Billing, Collect Payment & Receipts</span>
                </button>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => {
                      if (selectedBedForDetails.patient_id) {
                        setViewProfilePatientId(selectedBedForDetails.patient_id)
                        setShowBedDetailsModal(false)
                        setShowProfileModal(true)
                      }
                    }}
                    className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-all text-center cursor-pointer"
                  >
                    View Profile
                  </button>
                  <button
                    onClick={() => openTransferModal(selectedBedForDetails)}
                    className="py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0D4ED8] text-xs font-bold transition-all text-center cursor-pointer"
                  >
                    Transfer Bed
                  </button>
                  <button
                    onClick={() => openDischarge(selectedBedForDetails)}
                    className="py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition-all text-center cursor-pointer"
                  >
                    Discharge
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className={`p-4 rounded-2xl border text-center space-y-1.5 ${
                  selectedBedForDetails.status === 'AVAILABLE'
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                    : selectedBedForDetails.status === 'RESERVED'
                    ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                    : 'bg-slate-100 border-slate-300 text-slate-800'
                }`}>
                  <div className="flex justify-center mb-1">
                    <span className={`w-4 h-4 rounded-full ${
                      selectedBedForDetails.status === 'AVAILABLE' ? 'bg-emerald-500' : selectedBedForDetails.status === 'RESERVED' ? 'bg-amber-500' : 'bg-slate-400'
                    }`} />
                  </div>
                  <div className="text-sm font-bold flex items-center justify-center gap-2">
                    <span>Bed is {selectedBedForDetails.status}</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-xs font-black">
                      ${selectedBedForDetails.daily_rate ?? selectedBedForDetails.dailyRate ?? 25}.00 / day
                    </span>
                  </div>
                  <p className="text-xs opacity-80 leading-relaxed max-w-sm mx-auto">
                    {selectedBedForDetails.status === 'AVAILABLE'
                      ? 'Ready for direct inpatient admission.'
                      : selectedBedForDetails.status === 'RESERVED'
                      ? 'Marked for planned admission.'
                      : 'Under disinfection / repair.'}
                  </p>
                </div>

                {/* Status Switcher & Delete Bed */}
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <span className="text-[10.5px] font-bold text-slate-500 uppercase tracking-wider block">
                    Update Bed Status
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={async () => {
                        await inpatientService.updateBedStatus({
                          bed_no: selectedBedForDetails.bed_no,
                          ward_name: selectedBedForDetails.ward_name,
                          status: 'AVAILABLE'
                        })
                        showToast(`Bed ${selectedBedForDetails.bed_no} marked AVAILABLE`, 'success')
                        setShowBedDetailsModal(false)
                        loadData(true)
                      }}
                      className="py-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      <span>Available</span>
                    </button>
                    <button
                      onClick={async () => {
                        await inpatientService.updateBedStatus({
                          bed_no: selectedBedForDetails.bed_no,
                          ward_name: selectedBedForDetails.ward_name,
                          status: 'RESERVED'
                        })
                        showToast(`Bed ${selectedBedForDetails.bed_no} marked RESERVED`, 'success')
                        setShowBedDetailsModal(false)
                        loadData(true)
                      }}
                      className="py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span className="w-2 h-2 rounded-full bg-amber-500" />
                      <span>Reserved</span>
                    </button>
                    <button
                      onClick={async () => {
                        if (selectedBedForDetails.status === 'OCCUPIED' || selectedBedForDetails.patient_id) {
                          showToast('This bed is currently occupied. Transfer or discharge the patient before placing the bed into maintenance.', 'error')
                          return
                        }
                        try {
                          await inpatientService.updateBedStatus({
                            bed_no: selectedBedForDetails.bed_no,
                            ward_name: selectedBedForDetails.ward_name,
                            status: 'MAINTENANCE'
                          })
                          showToast(`Bed ${selectedBedForDetails.bed_no} marked MAINTENANCE`, 'success')
                          setShowBedDetailsModal(false)
                          loadData(true)
                        } catch (err: any) {
                          showToast(err?.response?.data?.detail || err.message || 'Failed to update bed status', 'error')
                        }
                      }}
                      className="py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span className="w-2 h-2 rounded-full bg-slate-400" />
                      <span>Maintenance</span>
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  {selectedBedForDetails.status === 'AVAILABLE' && (
                    <button
                      onClick={() => openDirectAdmission(selectedBedForDetails, selectedBedForDetails.ward_name, selectedBedForDetails.room_no || undefined)}
                      className="flex-1 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-extrabold text-xs shadow-md transition-all active:scale-95 cursor-pointer"
                    >
                      + Admit Patient to {selectedBedForDetails.bed_no}
                    </button>
                  )}
                  <button
                    onClick={() => handleDeleteBed(selectedBedForDetails)}
                    className="px-4 py-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs transition-colors cursor-pointer"
                  >
                    Delete Bed
                  </button>
                </div>
              </div>
            )}

          </div>
        </div>,
        document.body
      )}

      {/* ======================================================== */}
      {/* MODAL 2: ADMIT PATIENT (WARD -> ROOM -> BED ASSIGNMENT)  */}
      {/* ======================================================== */}
      {mounted && showAdmissionModal && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-950/75 backdrop-blur-md overflow-y-auto font-poppins">
          <div className="w-[98vw] max-w-4xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-[1300px] bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col max-h-[92vh] overflow-hidden text-slate-900 animate-in fade-in zoom-in-95 duration-200 my-auto">
            
            {/* Modal Top Header (Evenly Distributed) */}
            <div className="p-4 sm:p-5 lg:p-6 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-700/60 shrink-0">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/20 shrink-0 border border-white/10">
                  <Bed className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                      Admit Patient to Bed
                    </h2>
                    <span className="font-mono px-2.5 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[11px] font-bold shadow-inner">
                      Inpatient Bed Assignment
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 font-medium mt-0.5">
                    Step-by-step hierarchical assignment: Ward &rarr; Room &rarr; Available Bed
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAdmissionModal(false)}
                className="w-10 h-10 rounded-2xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer shrink-0 border border-white/10 hover:scale-105 active:scale-95 shadow-sm"
                title="Close admission modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitAdmission} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              {/* Scrollable Modal Body */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-7 space-y-5 text-xs scrollbar-thin">
              
              {/* Step 1: Select or Register Patient */}
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-700">
                    1. Select Registered Patient <span className="text-rose-600">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowQuickRegDrawer(prev => !prev)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-extrabold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showQuickRegDrawer ? 'Close Quick Form' : 'Quick Register New Patient'}</span>
                  </button>
                </div>

                {/* Inline Quick Registration Drawer */}
                {showQuickRegDrawer && (
                  <div className="p-4 sm:p-5 rounded-2xl bg-white border border-emerald-300 shadow-sm space-y-3.5 animate-in fade-in duration-200">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <span className="font-extrabold text-emerald-900 text-xs flex items-center gap-1.5">
                        <UserPlus className="w-4 h-4 text-emerald-700" />
                        <span>Fast Inpatient Registration</span>
                      </span>
                      <span className="text-[10px] text-slate-400 font-bold bg-slate-100 px-2 py-0.5 rounded-full">Auto-creates Inpatient record</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Full Legal Name *</label>
                        <input
                          type="text"
                          required
                          value={quickRegForm.name}
                          onKeyDown={blockNumberKeyDown}
                          onChange={e => setQuickRegForm(prev => ({ ...prev, name: sanitizeNameInput(e.target.value) }))}
                          placeholder="e.g. Sahra Maxamed Cali"
                          className="w-full px-3.5 py-2 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 text-xs font-semibold text-slate-900 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <PhoneInput
                          label="Phone Number"
                          required={false}
                          value={quickRegForm.phone}
                          excludeType="patient"
                          onChange={(fullPhone) => setQuickRegForm(prev => ({ ...prev, phone: fullPhone }))}
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Age * <span className="text-[9.5px] font-normal text-slate-400">(Infant: Months/Days)</span></label>
                        <div className="flex gap-1.5">
                          <input
                            type="number"
                            inputMode="numeric"
                            required
                            min={quickRegForm.ageUnit === 'Months' ? 1 : 0}
                            max={quickRegForm.ageUnit === 'Months' ? 23 : quickRegForm.ageUnit === 'Days' ? 30 : 130}
                            value={quickRegForm.age}
                            onKeyDown={blockNonIntegerKeyDown}
                            onChange={e => {
                              const maxAge = quickRegForm.ageUnit === 'Months' ? 23 : quickRegForm.ageUnit === 'Days' ? 30 : 130
                              setQuickRegForm(prev => ({ ...prev, age: sanitizeIntegerInput(e.target.value, maxAge, true) }))
                            }}
                            placeholder={quickRegForm.ageUnit === 'Months' ? 'e.g. 6' : quickRegForm.ageUnit === 'Days' ? 'e.g. 10' : 'e.g. 28'}
                            className="w-full px-3 py-2 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 text-xs font-semibold text-slate-900 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none"
                          />
                          <select
                            value={quickRegForm.ageUnit}
                            onChange={e => setQuickRegForm(prev => ({ ...prev, ageUnit: e.target.value as 'Years' | 'Months' | 'Days', age: '' }))}
                            className="px-2 py-2 rounded-xl bg-slate-50 border border-slate-300/80 text-xs font-bold text-slate-800 focus:outline-none cursor-pointer shrink-0"
                          >
                            <option value="Years">Years</option>
                            <option value="Months">Months</option>
                            <option value="Days">Days</option>
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Gender</label>
                        <select
                          value={quickRegForm.gender}
                          onChange={e => setQuickRegForm(prev => ({ ...prev, gender: e.target.value }))}
                          className="w-full px-3.5 py-2 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 text-xs font-semibold text-slate-900 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none cursor-pointer"
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Blood Group</label>
                        <select
                          value={quickRegForm.bloodGroup}
                          onChange={e => setQuickRegForm(prev => ({ ...prev, bloodGroup: e.target.value }))}
                          className="w-full px-3.5 py-2 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 text-xs font-semibold text-slate-900 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none cursor-pointer"
                        >
                          <option value="Unknown">Unknown</option>
                          <option value="O+">O+</option>
                          <option value="O-">O-</option>
                          <option value="A+">A+</option>
                          <option value="A-">A-</option>
                          <option value="B+">B+</option>
                          <option value="B-">B-</option>
                          <option value="AB+">AB+</option>
                          <option value="AB-">AB-</option>
                        </select>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={submittingQuickReg}
                      onClick={handleQuickRegisterInpatient}
                      className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold text-xs shadow-sm transition-all active:scale-98 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                    >
                      <Check className="w-4 h-4" />
                      <span>{submittingQuickReg ? 'Registering Patient...' : 'Save & Select Patient for Admission'}</span>
                    </button>
                  </div>
                )}

                {/* Search / Filter Input */}
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={admissionPatientSearch}
                    onChange={e => setAdmissionPatientSearch(e.target.value)}
                    placeholder="Filter registered patients by name or ID..."
                    className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none shadow-2xs"
                  />
                  {admissionPatientSearch && (
                    <button
                      type="button"
                      onClick={() => setAdmissionPatientSearch('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Patient Selector Dropdown */}
                <select
                  value={admissionForm.patient_id}
                  onChange={(e) => {
                    const selId = e.target.value
                    const p = allPatients.find(x => x.patient_id === selId)
                    const pendingOrder = admissions.find(a => a.patient_id === selId && a.status === 'PENDING_BED_ASSIGNMENT')
                    const matchingWard = pendingOrder?.ward_name && wards.find(w => w.name.toLowerCase() === pendingOrder.ward_name.toLowerCase())
                      ? pendingOrder.ward_name
                      : (admissionForm.ward_name || wards.find(w => w.availableBeds > 0)?.name || wards[0]?.name || '')
                    const wObj = wards.find(w => w.name === matchingWard)
                    const targetRoom = wObj?.rooms.find(r => r.availableBeds > 0) || wObj?.rooms[0]
                    const firstRoom = targetRoom?.roomNo || 'Room 1'
                    const firstBed = targetRoom?.beds.find(b => b.status === 'AVAILABLE')?.bed_no || ''
                    const autoRate = getDailyRateForBed(matchingWard, firstRoom, firstBed)

                    setAdmissionForm(prev => ({
                      ...prev,
                      patient_id: selId,
                      patient_name: p?.full_name || p?.name || '',
                      attending_doctor: pendingOrder?.attending_doctor || p?.assigned_doctor || prev.attending_doctor || 'General Physician',
                      admission_reason: pendingOrder?.admission_reason || prev.admission_reason || 'Inpatient admission and clinical monitoring',
                      diagnosis: pendingOrder?.diagnosis || prev.diagnosis || 'Clinical Assessment',
                      treatment_plan: pendingOrder?.treatment_plan || prev.treatment_plan || 'Standard inpatient care',
                      ward_name: matchingWard,
                      room_no: firstRoom,
                      bed_no: firstBed,
                      daily_rate: autoRate
                    }))
                  }}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-bold text-slate-900 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none cursor-pointer text-xs shadow-2xs"
                >
                  <option value="">
                    {filteredPatientsForAdmission.length === 0
                      ? '-- No registered inpatient patients available for admission --'
                      : `-- Select Inpatient Patient (${filteredPatientsForAdmission.length} available) --`}
                  </option>
                  {filteredPatientsForAdmission.map(p => {
                    const pendingOrder = admissions.find(a => a.patient_id === p.patient_id && a.status === 'PENDING_BED_ASSIGNMENT')
                    return (
                      <option key={p.patient_id} value={p.patient_id}>
                        {p.full_name || p.name} — {p.patient_id} {pendingOrder ? `[Dr. Order: ${pendingOrder.ward_name}]` : ''}
                      </option>
                    )
                  })}
                </select>

                {/* Doctor Order Info Banner if present */}
                {(() => {
                  const pendingOrder = admissions.find(a => a.patient_id === admissionForm.patient_id && a.status === 'PENDING_BED_ASSIGNMENT')
                  if (!pendingOrder) return null
                  return (
                    <div className="p-3.5 rounded-2xl bg-purple-50/90 border border-purple-200 text-purple-950 text-xs space-y-1.5 animate-in fade-in">
                      <div className="flex items-center justify-between font-black">
                        <span className="flex items-center gap-2">
                          <Stethoscope className="w-4 h-4 text-purple-700" />
                          <span>Doctor Admission Order: {pendingOrder.attending_doctor}</span>
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-purple-200 text-purple-900 text-[10px] font-bold">
                          Recommended: {pendingOrder.ward_name}
                        </span>
                      </div>
                      <p className="text-[11px] text-purple-900 font-medium">
                        <strong>Diagnosis:</strong> {pendingOrder.diagnosis} • <strong>Reason:</strong> {pendingOrder.admission_reason}
                      </p>
                    </div>
                  )
                })()}

                {filteredPatientsForAdmission.length === 0 && (
                  <div className="p-3 rounded-2xl bg-amber-50/90 border border-amber-200 text-amber-900 text-[11.5px] font-semibold flex items-center gap-2.5 leading-relaxed">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>No registered inpatient patients available for admission. Once a Doctor orders Inpatient Admission during consultation (or Emergency direct triage is registered), patients appear here.</span>
                  </div>
                )}
              </div>

              {/* Step 2-4: Hierarchy Selector (Ward -> Room -> Bed) */}
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-3">
                <div className="flex items-center gap-1.5 text-[11px] font-black text-slate-600 uppercase tracking-wider">
                  <Building2 className="w-3.5 h-3.5 text-[#1E88E5]" />
                  <span>Bed Location Hierarchy</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Step 2: Select Ward */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      2. Ward <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={admissionForm.ward_name}
                      onChange={(e) => {
                        const wName = e.target.value
                        const w = wards.find(x => x.name === wName)
                        const targetRoom = w?.rooms.find(r => r.availableBeds > 0) || w?.rooms[0]
                        const firstRoom = targetRoom?.roomNo || 'Room 1'
                        const firstBed = targetRoom?.beds.find(b => b.status === 'AVAILABLE')?.bed_no || ''
                        const autoRate = getDailyRateForBed(wName, firstRoom, firstBed)
                        setAdmissionForm(prev => ({
                          ...prev,
                          ward_name: wName,
                          room_no: firstRoom,
                          bed_no: firstBed,
                          daily_rate: autoRate
                        }))
                      }}
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-semibold text-slate-900 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none text-xs cursor-pointer shadow-2xs"
                    >
                      <option value="">-- Choose Ward --</option>
                      {wards.map(w => (
                        <option key={w.name} value={w.name}>
                          {w.name} ({w.availableBeds} free)
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Step 3: Select Room */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      3. Room <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={admissionForm.room_no}
                      onChange={(e) => {
                        const rNo = e.target.value
                        const selectedW = wards.find(w => w.name === admissionForm.ward_name)
                        const targetR = selectedW?.rooms.find(r => r.roomNo === rNo)
                        const firstBed = targetR?.beds.find(b => b.status === 'AVAILABLE')?.bed_no || ''
                        const autoRate = getDailyRateForBed(admissionForm.ward_name, rNo, firstBed)
                        setAdmissionForm(prev => ({
                          ...prev,
                          room_no: rNo,
                          bed_no: firstBed,
                          daily_rate: autoRate
                        }))
                      }}
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-semibold text-slate-900 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none text-xs cursor-pointer shadow-2xs"
                    >
                      <option value="">-- Choose Room --</option>
                      {availableRoomsForAdmission.map(r => (
                        <option key={r.roomNo} value={r.roomNo}>
                          {r.roomName || r.roomNo} ({r.availableBeds} free)
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Step 4: Select Bed */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      4. Available Bed <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={admissionForm.bed_no}
                      onChange={(e) => {
                        const bNo = e.target.value
                        const autoRate = getDailyRateForBed(admissionForm.ward_name, admissionForm.room_no, bNo)
                        setAdmissionForm(prev => ({ ...prev, bed_no: bNo, daily_rate: autoRate }))
                      }}
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-extrabold text-[#0D4ED8] focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none text-xs cursor-pointer shadow-2xs"
                    >
                      <option value="">
                        {availableBedsForAdmission.length === 0
                          ? '-- No Beds Available in this Room --'
                          : '-- Select Available Bed --'}
                      </option>
                      {availableBedsForAdmission.map(b => (
                        <option key={b.bed_no} value={b.bed_no}>
                          {b.bed_no} ({b.bed_type || 'Standard Bed'} - ${Number(b.daily_rate || admissionForm.daily_rate || 25).toFixed(2)}/day)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Step 5: Room & Bed Accommodation Daily Fee (Auto-Credited as Inpatient Invoice) */}
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-emerald-50/90 via-teal-50/40 to-emerald-50/90 border border-emerald-300/90 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="px-2.5 py-0.5 rounded-md bg-emerald-200/80 text-emerald-950 text-[10px] font-extrabold uppercase tracking-wider font-mono">
                      Auto-Billed to Inpatient Invoices
                    </span>
                    <label className="block font-black text-slate-900 text-xs mt-1.5">
                      Daily Accommodation Rate / Fee Per Day ($/day) <span className="text-rose-600">*</span>
                    </label>
                  </div>
                  <span className="px-3.5 py-1 rounded-xl bg-emerald-700 text-white font-black text-xs shadow-xs font-mono">
                    ${Number(admissionForm.daily_rate || 25).toFixed(2)} / Day
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <div className="relative flex-1">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-bold text-sm">$</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0"
                      required
                      value={admissionForm.daily_rate}
                      onKeyDown={blockNonDecimalKeyDown}
                      onChange={(e) => setAdmissionForm(prev => ({ ...prev, daily_rate: Math.max(0, Number(sanitizeDecimalInput(e.target.value)) || 0) }))}
                      placeholder="85.00"
                      className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-emerald-300 font-black text-slate-900 text-xs focus:from-white focus:to-white focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 focus:outline-none shadow-2xs"
                    />
                  </div>

                  {/* Preset Rate Chips */}
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { label: 'General ($25)', rate: 25 },
                      { label: 'Semi-Priv ($50)', rate: 50 },
                      { label: 'VIP Room ($85)', rate: 85 },
                      { label: 'ICU Critical ($120)', rate: 120 }
                    ].map(preset => (
                      <button
                        key={preset.rate}
                        type="button"
                        onClick={() => setAdmissionForm(prev => ({ ...prev, daily_rate: preset.rate }))}
                        className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          Number(admissionForm.daily_rate) === preset.rate
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm font-extrabold'
                            : 'bg-white hover:bg-emerald-50 text-slate-700 border-slate-200 shadow-2xs'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-start gap-2.5 text-[11px] text-emerald-950 bg-emerald-100/60 p-3 rounded-xl border border-emerald-200/80 leading-relaxed">
                  <CreditCard className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>Automated Inpatient Credit &amp; Invoice:</strong> Confirming this admission will automatically post a credit transaction of <strong>${Number(admissionForm.daily_rate || 25).toFixed(2)}</strong> and generate an invoice (with status <em>Pending</em>) under Reception Billing.
                  </span>
                </div>
              </div>

              {/* Doctor & Clinical Details */}
              <div className="bg-slate-50/70 rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4">
                <div className="flex items-center gap-1.5 text-[11px] font-black text-slate-600 uppercase tracking-wider">
                  <Stethoscope className="w-3.5 h-3.5 text-[#1E88E5]" />
                  <span>Clinical Care Particulars</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Attending Doctor</label>
                    <select
                      value={admissionForm.attending_doctor}
                      onChange={(e) => setAdmissionForm(prev => ({ ...prev, attending_doctor: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-semibold text-slate-900 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none text-xs cursor-pointer shadow-2xs"
                    >
                      <option value="Attending Doctor">Attending Doctor (Cardiology / Chief)</option>
                      <option value="Attending Doctor">Attending Doctor (General Medicine)</option>
                      <option value="Attending Doctor">Attending Doctor (Internal Medicine)</option>
                      <option value="Attending Doctor">Attending Doctor (Pediatrics)</option>
                      <option value="Dr. Jama Hassan">Dr. Jama Hassan (Radiology)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Primary Diagnosis</label>
                    <input
                      type="text"
                      value={admissionForm.diagnosis}
                      onChange={(e) => setAdmissionForm(prev => ({ ...prev, diagnosis: e.target.value }))}
                      placeholder="e.g. Acute Pneumonia / Severe Dehydration"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-semibold text-slate-900 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none placeholder-slate-400 text-xs shadow-2xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Admission Reason &amp; Clinical Notes</label>
                  <textarea
                    rows={2}
                    value={admissionForm.admission_reason}
                    onChange={(e) => setAdmissionForm(prev => ({ ...prev, admission_reason: e.target.value }))}
                    placeholder="Clinical indication for inpatient admission..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 border border-slate-300/80 font-semibold text-slate-900 focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none placeholder-slate-400 text-xs shadow-2xs"
                  />
                </div>
              </div>

              </div>

              {/* Modal Fixed Footer */}
              <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50/90 flex items-center justify-end gap-3 shrink-0 rounded-b-3xl">
                <button
                  type="button"
                  onClick={() => setShowAdmissionModal(false)}
                  className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs border border-slate-200 transition-all cursor-pointer shadow-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingAdmission || !admissionForm.bed_no}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-md shadow-emerald-600/25 transition-all cursor-pointer flex items-center gap-2 hover:scale-105 active:scale-95"
                >
                  <Check className="w-4 h-4" />
                  <span>{submittingAdmission ? 'Assigning Bed...' : 'Confirm Admission'}</span>
                </button>
              </div>

            </form>

          </div>
        </div>,
        document.body
      )}

      {/* ======================================================== */}
      {/* MODAL 3: TRANSFER PATIENT TO ANOTHER ROOM / BED          */}
      {/* ======================================================== */}
      {mounted && showTransferModal && transferTargetBed && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 sm:p-7 shadow-2xl border border-slate-200 space-y-5 animate-scale-up my-auto">
            
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <span className="px-2 py-0.5 rounded-full bg-blue-100 text-[#0D4ED8] text-[10px] font-extrabold tracking-wider uppercase">
                  Patient Location Transfer
                </span>
                <h2 className="text-xl font-black text-slate-900 mt-1">Transfer Inpatient</h2>
                <p className="text-xs text-slate-500">Atomic move releasing old bed and occupying new destination bed.</p>
              </div>
              <button
                onClick={() => setShowTransferModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Current Source Bed Info */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <div className="text-[10.5px] font-bold text-slate-400 uppercase">Current Bed Location</div>
              <div className="font-extrabold text-slate-900">
                {transferTargetBed.patient_name} ({transferTargetBed.patient_id})
              </div>
              <div className="text-slate-600">
                From: <span className="font-bold text-rose-800">{transferTargetBed.ward_name}</span> &rarr; {transferTargetBed.room_no || 'Room 1'} &rarr; Bed: <span className="font-mono font-bold">{transferTargetBed.bed_no}</span>
              </div>
            </div>

            <form onSubmit={handleSubmitTransfer} className="space-y-4 text-xs">
              
              {/* Destination Hierarchy Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">To Ward *</label>
                  <select
                    value={transferForm.to_ward}
                    onChange={(e) => {
                      const wName = e.target.value
                      const targetW = wards.find(w => w.name === wName)
                      const firstRoom = targetW?.rooms[0]?.roomNo || ''
                      const firstBed = targetW?.rooms[0]?.beds.find(b => b.status === 'AVAILABLE')?.bed_no || ''
                      setTransferForm(prev => ({
                        ...prev,
                        to_ward: wName,
                        to_room: firstRoom,
                        to_bed: firstBed
                      }))
                    }}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900 focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">-- Choose Ward --</option>
                    {wards.map(w => (
                      <option key={w.name} value={w.name}>
                        {w.name} ({w.availableBeds} free)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">To Room *</label>
                  <select
                    value={transferForm.to_room}
                    onChange={(e) => {
                      const rNo = e.target.value
                      const targetW = wards.find(w => w.name === transferForm.to_ward)
                      const targetR = targetW?.rooms.find(r => r.roomNo === rNo)
                      const firstBed = targetR?.beds.find(b => b.status === 'AVAILABLE')?.bed_no || ''
                      setTransferForm(prev => ({
                        ...prev,
                        to_room: rNo,
                        to_bed: firstBed
                      }))
                    }}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900 focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">-- Choose Room --</option>
                    {availableRoomsForTransfer.map(r => (
                      <option key={r.roomNo} value={r.roomNo}>
                        {r.roomNo} ({r.availableBeds} free)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">To Bed *</label>
                  <select
                    value={transferForm.to_bed}
                    onChange={(e) => setTransferForm(prev => ({ ...prev, to_bed: e.target.value }))}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-black text-[#0D4ED8] focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">-- Free Bed --</option>
                    {availableBedsForTransfer.map(b => (
                      <option key={b.bed_no} value={b.bed_no}>
                        {b.bed_no} ({b.bed_type || 'Standard'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Transfer Reason</label>
                <input
                  type="text"
                  value={transferForm.reason}
                  onChange={(e) => setTransferForm(prev => ({ ...prev, reason: e.target.value }))}
                  placeholder="e.g. Upgraded to Private Suite / Transferred to Stepdown"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900 focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTransferModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingTransfer}
                  className="flex-1 py-2.5 rounded-xl bg-[#0D4ED8] hover:bg-blue-700 text-white font-extrabold shadow-md active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  {submittingTransfer ? 'Transferring...' : 'Confirm Transfer'}
                </button>
              </div>

            </form>

          </div>
        </div>,
        document.body
      )}

      {/* ======================================================== */}
      {/* MODAL 4: DISCHARGE INPATIENT MODAL                       */}
      {/* ======================================================== */}
      {mounted && showDischargeModal && dischargeTarget && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 sm:p-7 shadow-2xl border border-slate-200 space-y-5 animate-scale-up my-auto">
            
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-extrabold tracking-wider uppercase">
                  Discharge Patient
                </span>
                <h2 className="text-xl font-black text-slate-900 mt-1">Inpatient Discharge</h2>
                <p className="text-xs text-slate-500">Releases bed to Available and updates patient classification to Outpatient.</p>
              </div>
              <button
                onClick={() => setShowDischargeModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200 text-xs space-y-1">
              <div className="font-extrabold text-rose-900">
                {dischargeTarget.patient_name || dischargeTarget.patient_id}
              </div>
              <div className="text-rose-700 font-medium">
                Ward: {dischargeTarget.ward_name} • Bed: <span className="font-mono font-bold">{dischargeTarget.bed_no}</span>
              </div>
            </div>

            {/* Full Hospital Financial Clearance Gate (Bed + Medications + Lab + Radiology + Other) */}
            {dischargeClearanceLoading ? (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs flex items-center gap-2.5 text-slate-600 font-bold">
                <div className="w-4 h-4 border-2 border-slate-400 border-t-emerald-600 rounded-full animate-spin shrink-0" />
                <span>Verifying Bed, Medication &amp; Diagnostic financial clearance...</span>
              </div>
            ) : dischargeClearance ? (
              !dischargeClearance.can_discharge ? (
                <div className="p-4 rounded-2xl bg-rose-50 border-2 border-rose-300 text-xs space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 text-rose-900 font-black">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>Discharge Blocked — Unpaid Balance Remaining</span>
                    </div>
                    <span className="font-mono font-black text-rose-700 text-sm shrink-0">
                      ${dischargeClearance.total_outstanding.toFixed(2)} Due
                    </span>
                  </div>

                  {/* Category Breakdown Pills */}
                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    <div className={`px-2.5 py-1.5 rounded-xl border flex items-center justify-between font-bold ${
                      dischargeClearance.bed_remaining > 0 ? 'bg-white border-rose-200 text-rose-800' : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    }`}>
                      <span>Bed Charges:</span>
                      <span className="font-mono font-black">{dischargeClearance.bed_remaining > 0 ? `$${dischargeClearance.bed_remaining.toFixed(2)}` : 'Paid ✓'}</span>
                    </div>
                    <div className={`px-2.5 py-1.5 rounded-xl border flex items-center justify-between font-bold ${
                      dischargeClearance.medication_remaining > 0 ? 'bg-white border-rose-200 text-rose-800' : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    }`}>
                      <span>Medications ({dischargeClearance.unpaid_medications_count}):</span>
                      <span className="font-mono font-black">{dischargeClearance.medication_remaining > 0 ? `$${dischargeClearance.medication_remaining.toFixed(2)}` : 'Paid ✓'}</span>
                    </div>
                    {(dischargeClearance.unpaid_lab_count > 0 || dischargeClearance.unpaid_radiology_count > 0) && (
                      <div className="col-span-2 px-2.5 py-1.5 rounded-xl bg-white border border-rose-200 text-rose-800 flex items-center justify-between font-bold">
                        <span>Lab &amp; Radiology ({dischargeClearance.unpaid_lab_count + dischargeClearance.unpaid_radiology_count}):</span>
                        <span className="font-mono font-black">
                          ${(dischargeClearance.lab_remaining + dischargeClearance.radiology_remaining).toFixed(2)}
                          {dischargeClearance.has_uncalculated_orders ? ' (+ Unpriced)' : ''}
                        </span>
                      </div>
                    )}
                    {dischargeClearance.other_remaining > 0 && (
                      <div className="col-span-2 px-2.5 py-1.5 rounded-xl bg-white border border-rose-200 text-rose-800 flex items-center justify-between font-bold">
                        <span>Other Hospital Bills ({dischargeClearance.unpaid_other_count}):</span>
                        <span className="font-mono font-black">${dischargeClearance.other_remaining.toFixed(2)}</span>
                      </div>
                    )}
                  </div>

                  {/* Unpaid Line Items */}
                  {dischargeClearance.items && dischargeClearance.items.length > 0 && (
                    <div className="max-h-28 overflow-y-auto space-y-1 pt-1 border-t border-rose-200/80">
                      {dischargeClearance.items.map((it, idx) => (
                        <div key={`${it.category}-${it.id}-${idx}`} className="flex items-center justify-between gap-2 text-[10.5px] text-rose-900">
                          <span className="truncate font-medium">• {it.label}</span>
                          <span className="font-mono font-black shrink-0">
                            {it.remaining > 0 ? `$${it.remaining.toFixed(2)}` : 'Pending Pricing'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {dischargeClearance.bed_remaining > 0 && (
                      <button
                        type="button"
                        onClick={() => openBillingModal(dischargeTarget)}
                        className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Pay Bed Balance (${dischargeClearance.bed_remaining.toFixed(2)})</span>
                      </button>
                    )}
                    {(dischargeClearance.medication_remaining > 0 || dischargeClearance.unpaid_lab_count > 0 || dischargeClearance.unpaid_radiology_count > 0 || dischargeClearance.other_remaining > 0) && (
                      <div className="w-full text-[10.5px] text-rose-800 font-bold bg-white/80 px-2.5 py-1.5 rounded-xl border border-rose-200">
                        Settle unpaid Medications / Lab / Radiology bills in Reception → Payments &amp; Billing before discharging.
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-xs flex items-center justify-between text-emerald-900">
                  <div className="flex items-center gap-2 font-black">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Full Financial Clearance Verified (Bed, Meds &amp; Labs Paid)</span>
                  </div>
                  <span className="font-mono font-black text-emerald-700">$0.00 Due</span>
                </div>
              )
            ) : null}

            <form onSubmit={handleSubmitDischarge} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Final Clinical Diagnosis</label>
                <input
                  type="text"
                  value={dischargeForm.final_diagnosis}
                  onChange={(e) => setDischargeForm(prev => ({ ...prev, final_diagnosis: e.target.value }))}
                  placeholder="e.g. Acute Pneumonia / Resolved"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900 focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Discharge Summary</label>
                <textarea
                  rows={2}
                  value={dischargeForm.discharge_summary}
                  onChange={(e) => setDischargeForm(prev => ({ ...prev, discharge_summary: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900 focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Discharge & Follow-Up Instructions</label>
                <textarea
                  rows={2}
                  value={dischargeForm.discharge_notes}
                  onChange={(e) => setDischargeForm(prev => ({ ...prev, discharge_notes: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900 focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDischargeModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingDischarge || dischargeClearanceLoading || Boolean(dischargeClearance && !dischargeClearance.can_discharge)}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold shadow-md active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {submittingDischarge
                    ? 'Discharging...'
                    : dischargeClearanceLoading
                    ? 'Checking Clearance...'
                    : dischargeClearance && !dischargeClearance.can_discharge
                    ? `Discharge Blocked ($${dischargeClearance.total_outstanding.toFixed(2)} Due)`
                    : 'Confirm Discharge'}
                </button>
              </div>
            </form>

          </div>
        </div>,
        document.body
      )}

      {/* ======================================================== */}
      {/* MODAL 5: ADD NEW WARD                                    */}
      {/* ======================================================== */}
      {mounted && showAddWardModal && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4 animate-scale-up my-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-black text-slate-900">Create New Ward</h2>
                <p className="text-xs text-slate-500">Add a new clinical department ward.</p>
              </div>
              <button
                onClick={() => setShowAddWardModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleCreateWard} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Ward Name *</label>
                <input
                  type="text"
                  required
                  value={wardForm.ward_name}
                  onKeyDown={blockNumberKeyDown}
                  onChange={(e) => setWardForm(prev => ({ ...prev, ward_name: sanitizeNameInput(e.target.value) }))}
                  placeholder="e.g. Cardiology Ward / VIP Suite Ward"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Ward Code / Prefix</label>
                <input
                  type="text"
                  value={wardForm.ward_code}
                  onChange={(e) => setWardForm(prev => ({ ...prev, ward_code: e.target.value }))}
                  placeholder="e.g. CARD-W / VIP-W"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900 font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Department</label>
                <select
                  value={wardForm.department}
                  onChange={(e) => setWardForm(prev => ({ ...prev, department: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900"
                >
                  <option value="Internal Medicine">Internal Medicine</option>
                  <option value="General Surgery">General Surgery</option>
                  <option value="Pediatrics">Pediatrics</option>
                  <option value="Obstetrics & Gynecology">Obstetrics & Gynecology</option>
                  <option value="Critical Care">Critical Care / ICU</option>
                  <option value="Emergency & Trauma">Emergency & Trauma</option>
                  <option value="Cardiology">Cardiology</option>
                  <option value="Orthopedics">Orthopedics</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  value={wardForm.description}
                  onChange={(e) => setWardForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Short description of facilities"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddWardModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingWard}
                  className="flex-1 py-2.5 rounded-xl bg-[#0D4ED8] hover:bg-blue-700 text-white font-extrabold shadow-md active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  {submittingWard ? 'Saving...' : 'Save Ward'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ======================================================== */}
      {/* MODAL 6: ADD NEW ROOM                                    */}
      {/* ======================================================== */}
      {mounted && showAddRoomModal && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4 animate-scale-up my-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-black text-slate-900">Create New Room</h2>
                <p className="text-xs text-slate-500">Add a room inside an existing ward.</p>
              </div>
              <button
                onClick={() => setShowAddRoomModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleCreateRoom} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Select Ward *</label>
                <select
                  required
                  value={roomForm.ward_name}
                  onChange={(e) => setRoomForm(prev => ({ ...prev, ward_name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900"
                >
                  <option value="">-- Choose Ward --</option>
                  {wards.map(w => (
                    <option key={w.name} value={w.name}>{w.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Room Number / Identifier *</label>
                <input
                  type="text"
                  required
                  value={roomForm.room_no}
                  onChange={(e) => setRoomForm(prev => ({ ...prev, room_no: e.target.value }))}
                  placeholder="e.g. Room 104 or Semi-Private 2"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Room Type</label>
                <select
                  value={roomForm.room_type}
                  onChange={(e) => {
                    const rType = e.target.value
                    let suggested = 25
                    if (rType === 'Private VIP') suggested = 85
                    else if (rType === 'ICU Critical') suggested = 120
                    else if (rType === 'Semi-Private') suggested = 50
                    else if (rType === 'Post-Surgery') suggested = 45
                    else if (rType === 'Pediatric') suggested = 30
                    else if (rType === 'Isolation') suggested = 40
                    setRoomForm(prev => ({ ...prev, room_type: rType, daily_rate: suggested }))
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900"
                >
                  <option value="General Medical">General Medical ($25/day)</option>
                  <option value="Semi-Private">Semi-Private ($50/day)</option>
                  <option value="Private VIP">Private VIP ($85/day)</option>
                  <option value="ICU Critical">ICU Critical ($120/day)</option>
                  <option value="Post-Surgery">Post-Surgery ($45/day)</option>
                  <option value="Pediatric">Pediatric ($30/day)</option>
                  <option value="Isolation">Isolation ($40/day)</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-bold text-slate-700">Daily Accommodation Rate ($/day) *</label>
                  <span className="text-[10px] font-extrabold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded">
                    ${roomForm.daily_rate}/day
                  </span>
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 font-bold">$</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    required
                    value={roomForm.daily_rate}
                    onKeyDown={blockNonDecimalKeyDown}
                    onChange={(e) => setRoomForm(prev => ({ ...prev, daily_rate: Math.max(0, Number(sanitizeDecimalInput(e.target.value)) || 0) }))}
                    placeholder="25.00"
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:bg-white"
                  />
                </div>
                {/* Presets */}
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {[25, 50, 85, 120].map(amt => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setRoomForm(prev => ({ ...prev, daily_rate: amt }))}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                        roomForm.daily_rate === amt ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      ${amt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Max Capacity (Beds) *</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={50}
                    required
                    value={roomForm.capacity}
                    onKeyDown={blockNonIntegerKeyDown}
                    onChange={(e) => {
                      const cleanCap = Math.max(1, Number(sanitizeIntegerInput(e.target.value, 50)) || 1)
                      setRoomForm(prev => ({
                        ...prev,
                        capacity: cleanCap,
                        initial_beds: Math.min(prev.initial_beds, cleanCap)
                      }))
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Initial Beds to Generate</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={roomForm.capacity}
                    value={roomForm.initial_beds}
                    onKeyDown={blockNonIntegerKeyDown}
                    onChange={(e) => {
                      const cleanBeds = Math.max(0, Math.min(roomForm.capacity, Number(sanitizeIntegerInput(e.target.value, roomForm.capacity, true)) || 0))
                      setRoomForm(prev => ({ ...prev, initial_beds: cleanBeds }))
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddRoomModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingRoom}
                  className="flex-1 py-2.5 rounded-xl bg-[#0D4ED8] hover:bg-blue-700 text-white font-extrabold shadow-md active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  {submittingRoom ? 'Saving...' : 'Create Room'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ======================================================== */}
      {/* MODAL 6.5: EXPAND ROOM CAPACITY                          */}
      {/* ======================================================== */}
      {mounted && showExpandCapacityModal && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4 animate-scale-up my-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-black text-slate-900">Expand Room Capacity</h2>
                <p className="text-xs text-slate-500 font-medium">
                  {expandCapacityForm.room_no} • {expandCapacityForm.ward_name}
                </p>
              </div>
              <button
                onClick={() => setShowExpandCapacityModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleExpandRoomCapacity} className="space-y-4 text-xs">
              <div className="p-3 rounded-2xl bg-blue-50/70 border border-blue-200 text-slate-800 space-y-1 text-[11.5px]">
                <div className="flex justify-between font-bold">
                  <span>Current Configured Capacity:</span>
                  <span className="text-blue-900">{expandCapacityForm.current_capacity} Beds</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>Existing Physical Beds:</span>
                  <span className="text-blue-900">{expandCapacityForm.existing_beds_count} Beds</span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  New Bed Capacity (Max Allowed) *
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={expandCapacityForm.existing_beds_count}
                  max={60}
                  required
                  value={expandCapacityForm.new_capacity}
                  onKeyDown={blockNonIntegerKeyDown}
                  onChange={(e) => {
                    const cleanCap = Number(sanitizeIntegerInput(e.target.value, 60)) || expandCapacityForm.existing_beds_count
                    setExpandCapacityForm(prev => ({ ...prev, new_capacity: Math.max(prev.existing_beds_count, cleanCap) }))
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-extrabold text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <p className="text-[10.5px] text-slate-400 mt-1">
                  Capacity can be expanded anytime (minimum {expandCapacityForm.existing_beds_count} beds to preserve existing beds).
                </p>
              </div>

              {expandCapacityForm.new_capacity > expandCapacityForm.existing_beds_count && (
                <div className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 text-emerald-900 font-semibold text-[11px]">
                  <input
                    type="checkbox"
                    id="autoGenBeds"
                    checked={expandCapacityForm.generate_additional_beds}
                    onChange={(e) => setExpandCapacityForm(prev => ({ ...prev, generate_additional_beds: e.target.checked }))}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <label htmlFor="autoGenBeds" className="cursor-pointer select-none">
                    Automatically generate {expandCapacityForm.new_capacity - expandCapacityForm.existing_beds_count} new available bed(s) in this room
                  </label>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowExpandCapacityModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingExpandCapacity}
                  className="flex-1 py-2.5 rounded-xl bg-[#0D4ED8] hover:bg-blue-700 text-white font-extrabold shadow-md active:scale-95 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                  </svg>
                  <span>{submittingExpandCapacity ? 'Expanding...' : 'Confirm Expansion'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ======================================================== */}
      {/* MODAL 7: ADD INDIVIDUAL BED                              */}
      {/* ======================================================== */}
      {mounted && showAddBedModal && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4 animate-scale-up my-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-black text-slate-900">Add Individual Bed</h2>
                <p className="text-xs text-slate-500">Register a new bed in a specific room.</p>
              </div>
              <button
                onClick={() => setShowAddBedModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleCreateBed} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Ward *</label>
                <select
                  required
                  value={bedForm.ward_name}
                  onChange={(e) => {
                    const wName = e.target.value
                    const w = wards.find(x => x.name === wName)
                    setBedForm(prev => ({
                      ...prev,
                      ward_name: wName,
                      room_no: w?.rooms[0]?.roomNo || 'Room 1'
                    }))
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900 cursor-pointer"
                >
                  <option value="">-- Choose Ward --</option>
                  {wards.map(w => (
                    <option key={w.name} value={w.name}>{w.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Room *</label>
                <select
                  required
                  value={bedForm.room_no}
                  onChange={(e) => setBedForm(prev => ({ ...prev, room_no: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900 cursor-pointer"
                >
                  {wards.find(w => w.name === bedForm.ward_name)?.rooms.map(r => (
                    <option key={r.roomNo} value={r.roomNo}>{r.roomNo}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Bed Number / Identifier *</label>
                <input
                  type="text"
                  required
                  value={bedForm.bed_no}
                  onChange={(e) => setBedForm(prev => ({ ...prev, bed_no: e.target.value }))}
                  placeholder="e.g. M-009 or VIP-01"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900 font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Initial Bed Status</label>
                <select
                  value={bedForm.status}
                  onChange={(e) => setBedForm(prev => ({ ...prev, status: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900 cursor-pointer"
                >
                  <option value="AVAILABLE">AVAILABLE</option>
                  <option value="RESERVED">RESERVED</option>
                  <option value="MAINTENANCE">MAINTENANCE</option>
                </select>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddBedModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingBed}
                  className="flex-1 py-2.5 rounded-xl bg-[#0D4ED8] hover:bg-blue-700 text-white font-extrabold shadow-md active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  {submittingBed ? 'Saving...' : 'Add Bed'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ======================================================== */}
      {/* MODAL 9: INPATIENT BED BILLING & PAYMENT CONTROL LEDGER  */}
      {/* ======================================================== */}
      {mounted && showBillingModal && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-scale-up my-auto">
            {/* Dark Executive Header */}
            <div className="bg-gradient-to-r from-[#0a192f] via-[#0f2d59] to-[#047857] text-white px-6 py-4 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-emerald-200">
                  <Wallet className="w-3.5 h-3.5" />
                  <span>Inpatient Bed Billing & Payment Control</span>
                </div>
                <h2 className="text-lg sm:text-xl font-black mt-0.5">
                  {activeBillingData ? activeBillingData.patient_name : 'Loading Patient Billing...'}
                </h2>
                {activeBillingData && (
                  <p className="text-xs text-sky-100/90 font-medium mt-0.5">
                    ID: <span className="font-mono">{activeBillingData.patient_id}</span> • {activeBillingData.admission_id} • {activeBillingData.ward_name} ({activeBillingData.room_no || 'Room 1'} / Bed {activeBillingData.bed_no})
                  </p>
                )}
              </div>
              <button
                onClick={() => setShowBillingModal(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 max-h-[82vh] overflow-y-auto space-y-5">
              {billingLoading || !activeBillingData ? (
                <div className="py-12 text-center space-y-3">
                  <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs font-bold text-slate-500">Calculating bed stay charges & payment history...</p>
                </div>
              ) : (
                <>
                  {/* Stay Breakdown Pill */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
                    <div className="font-bold text-slate-700">
                      Stay Duration: <span className="font-black text-slate-900">{activeBillingData.days_stayed} {activeBillingData.days_stayed === 1 ? 'Day' : 'Days'}</span> × <span className="font-mono font-black text-[#0D4ED8]">${activeBillingData.daily_rate.toFixed(2)}/day</span>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[10.5px] font-black uppercase ${
                      activeBillingData.billing_status === 'PAID'
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : activeBillingData.billing_status === 'PARTIALLY_PAID'
                        ? 'bg-amber-100 text-amber-800 border border-amber-200'
                        : 'bg-rose-100 text-rose-800 border border-rose-200'
                    }`}>
                      {activeBillingData.billing_status === 'PAID'
                        ? 'Paid in Full'
                        : activeBillingData.billing_status === 'PARTIALLY_PAID'
                        ? 'Partially Paid'
                        : 'Unpaid'}
                    </span>
                  </div>

                  {/* 3 Prominent Financial Summary Tiles */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                      <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">Total Bed Bill</div>
                      <div className="text-xl sm:text-2xl font-black text-slate-900 font-mono mt-1">
                        ${activeBillingData.total_bed_bill.toFixed(2)}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center">
                      <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-700">Already Paid</div>
                      <div className="text-xl sm:text-2xl font-black text-emerald-800 font-mono mt-1">
                        ${activeBillingData.amount_paid.toFixed(2)}
                      </div>
                    </div>
                    <div className={`p-3.5 rounded-2xl border text-center ${
                      activeBillingData.remaining_balance > 0
                        ? 'bg-rose-50 border-rose-200'
                        : 'bg-emerald-50/60 border-emerald-200'
                    }`}>
                      <div className={`text-[10.5px] font-extrabold uppercase tracking-wider ${
                        activeBillingData.remaining_balance > 0 ? 'text-rose-700' : 'text-emerald-700'
                      }`}>
                        Remaining Balance
                      </div>
                      <div className={`text-xl sm:text-2xl font-black font-mono mt-1 ${
                        activeBillingData.remaining_balance > 0 ? 'text-rose-800' : 'text-emerald-700'
                      }`}>
                        ${activeBillingData.remaining_balance.toFixed(2)}
                      </div>
                    </div>
                  </div>

                  {/* Collect Payment Form */}
                  <form onSubmit={handleCollectBedPayment} className="p-4 rounded-2xl bg-emerald-50/40 border border-emerald-200 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-black text-slate-900 flex items-center gap-1.5 text-sm">
                        <CreditCard className="w-4 h-4 text-emerald-600" />
                        <span>Record Bed Payment / Deposit</span>
                      </div>
                      {activeBillingData.remaining_balance > 0 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setBillingForm(prev => ({ ...prev, amount: String(Number((activeBillingData.remaining_balance / 2).toFixed(2))) }))}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-extrabold text-[10.5px] cursor-pointer"
                          >
                            50% (${(activeBillingData.remaining_balance / 2).toFixed(2)})
                          </button>
                          <button
                            type="button"
                            onClick={() => setBillingForm(prev => ({ ...prev, amount: String(activeBillingData.remaining_balance) }))}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[10.5px] cursor-pointer"
                          >
                            Pay Full (${activeBillingData.remaining_balance.toFixed(2)})
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Amount to Pay ($) *</label>
                        <input
                          type="text"
                          inputMode="decimal"
                          required
                          value={billingForm.amount}
                          onKeyDown={blockNonDecimalKeyDown}
                          onChange={(e) => setBillingForm(prev => ({ ...prev, amount: sanitizeDecimalInput(e.target.value) }))}
                          placeholder={activeBillingData.remaining_balance > 0 ? activeBillingData.remaining_balance.toFixed(2) : '0.00'}
                          className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-300 font-mono font-black text-sm text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Payment Method *</label>
                        <select
                          value={billingForm.payment_method}
                          onChange={(e) => setBillingForm(prev => ({ ...prev, payment_method: e.target.value }))}
                          className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-300 font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 cursor-pointer"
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
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Payment Reference / Notes (Optional)</label>
                      <input
                        type="text"
                        value={billingForm.notes}
                        onChange={(e) => setBillingForm(prev => ({ ...prev, notes: e.target.value }))}
                        placeholder="e.g. Paid by family member, EVC ref #4412, advance deposit..."
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 font-medium text-slate-900 focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={billingSubmitting}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md active:scale-[0.99] disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{billingSubmitting ? 'Processing Payment...' : 'Collect Payment & Update Balance'}</span>
                    </button>
                  </form>

                  {/* Payment History & Printable Receipts */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-black uppercase tracking-wider text-slate-600">
                        Payment History ({activeBillingData.payments.length})
                      </h3>
                      {activeBillingData.overpaid_credit && activeBillingData.overpaid_credit > 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-black">
                          Advance Credit: +${activeBillingData.overpaid_credit.toFixed(2)}
                        </span>
                      ) : null}
                    </div>

                    {activeBillingData.payments.length === 0 ? (
                      <div className="p-5 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500 font-medium">
                        No bed payments recorded yet for this admission.
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
                        {activeBillingData.payments.map((pay) => (
                          <div key={pay.id} className="p-3 bg-white hover:bg-slate-50/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-black text-emerald-700 text-sm">
                                  ${Number(pay.amount || 0).toFixed(2)}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[10px]">
                                  {pay.payment_method}
                                </span>
                                <span className="font-mono text-[10.5px] text-slate-500">
                                  {pay.receipt_no || pay.invoice_no}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {new Date(pay.created_at).toLocaleString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })} • By {pay.received_by_name || 'Reception'}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handlePrintBedReceipt(pay, activeBillingData)}
                              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-[#0f2d59] text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shadow-2xs"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Print Receipt</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Unified Patient Profile Modal */}
      {showProfileModal && viewProfilePatientId && (
        <UnifiedPatientProfileModal
          patientId={viewProfilePatientId}
          isOpen={showProfileModal}
          onClose={() => {
            setShowProfileModal(false)
            setViewProfilePatientId(null)
          }}
        />
      )}

    </div>
  )
}
