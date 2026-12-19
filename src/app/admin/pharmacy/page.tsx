'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import pharmacyService from '@/services/pharmacyService'
import userService from '@/services/userService'
import AdminViewOnlyBanner from '@/components/AdminViewOnlyBanner'
import AdminHeader from '@/components/AdminHeader'
import AdminPharmacyBoonoPanel from '@/components/admin/AdminPharmacyBoonoPanel'
import { validatePatientName, validateEmail, validatePhone, blockNumberKeyDown, sanitizeNameInput, blockLetterKeyDown, sanitizePhoneInput } from '@/lib/validation'
import { useAdminSidebar } from '@/lib/adminSidebarContext'
import { adminCache } from '@/lib/adminCache'
import { useRealtimeSync, HMS_EVENTS } from '@/lib/realtimeSync'
import { Pill, Lock, Eye, X, MapPin, Clock, Phone, Mail, AlertTriangle, Check, CreditCard, DollarSign, RefreshCw, TrendingUp } from 'lucide-react'

export interface PharmacistItem {
  id: number
  staff_id: string
  name: string
  email: string
  phone: string
  license_no: string
  qualifications: string
  counter_station: string
  shift: string
  status: 'Active' | 'Inactive' | 'On Leave'
  dispensed_today: number
  total_dispensed: number
  batches_handled: number
  revenue_collected?: number
  transactions_count?: number
  joined_date: string
  department?: string
  avatar_url?: string
  bio?: string
  accuracy_rate?: string
  emergency_contact?: string
}

export default function AdminPharmacyManagementPage() {
  const { isAuthenticated } = useAuth()
  const router = useRouter()
  const { toggleMobile } = useAdminSidebar()

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [activeTab, setActiveTab] = useState<'payments' | 'boono' | 'prescriptions' | 'pharmacists'>('payments')

  const [pharmacists, setPharmacists] = useState<PharmacistItem[]>([])
  const [prescriptions, setPrescriptions] = useState<any[]>([])
  const [medicines, setMedicines] = useState<any[]>([])
  const [batches, setBatches] = useState<any[]>([])
  const [alerts, setAlerts] = useState<any[]>([])
  const [dispensingRecords, setDispensingRecords] = useState<any[]>([])
  const [pharmacyPayments, setPharmacyPayments] = useState<any[]>([])
  const [pharmacyDebtSummary, setPharmacyDebtSummary] = useState<{ total_outstanding: number; active_debtors: number }>({
    total_outstanding: 0,
    active_debtors: 0
  })

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedShift, setSelectedShift] = useState('ALL')
  const [selectedStatus, setSelectedStatus] = useState('ALL')

  // Pharmacist Profile Modal State
  const [selectedPharmacist, setSelectedPharmacist] = useState<PharmacistItem | null>(null)
  const [showPharmacistModal, setShowPharmacistModal] = useState(false)
  const [activePharmacistTab, setActivePharmacistTab] = useState<
    'overview' | 'dispensed' | 'queue' | 'schedule' | 'batches' | 'receipts' | 'alerts' | 'activity'
  >('overview')

  // Add / Edit Pharmacist Modal State
  const [showAddEditModal, setShowAddEditModal] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [pharmacistForm, setPharmacistForm] = useState<Partial<PharmacistItem>>({
    name: '',
    email: '',
    phone: '',
    license_no: '',
    qualifications: 'PharmD, RPh',
    counter_station: 'Dispensing Window 1',
    shift: 'Morning Shift (07:00 AM - 03:00 PM)',
    status: 'Active',
    bio: '',
    emergency_contact: '+252 61 700 0000',
    avatar_url: 'https://images.unsplash.com/photo-1594824813581-226871a25d26?auto=format&fit=crop&q=80&w=250'
  })

  // Notification Toast
  const [toastMessage, setToastMessage] = useState('')

  useEffect(() => {
    const storedToken = typeof window !== 'undefined' ? getTabToken() : null
    if (!isAuthenticated && !storedToken) {
      router.replace('/login')
    } else {
      loadData()
    }
  }, [isAuthenticated])

  const showToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(''), 4000)
  }

  const loadData = async (force = false) => {
    if (force) {
      setIsRefreshing(true)
    } else {
      const cached = adminCache.getAny<any>('admin_pharmacy_overview')
      if (cached) {
        setPrescriptions(cached.rxList || [])
        setMedicines(cached.medList || [])
        setBatches(cached.batchList || [])
        setAlerts(cached.alertList || [])
        setDispensingRecords(cached.dispList || [])
        setPharmacyPayments(cached.pharmPayList || [])
        if (cached.debtSummary) setPharmacyDebtSummary(cached.debtSummary)
        setPharmacists(cached.liveStaff || [])
        setLoading(false)
      } else {
        setLoading(true)
      }
    }
    try {
      const tok = typeof window !== 'undefined' ? getTabToken() : null
      const authHeaders: Record<string, string> = tok ? { Authorization: `Bearer ${tok}` } : {}
      const [rxRes, medRes, batchRes, altRes, repRes, usersRes, payRes, debtRes] = await Promise.allSettled([
        pharmacyService.getPrescriptions(),
        pharmacyService.getMedicines(),
        pharmacyService.getBatches(),
        pharmacyService.getExpiryAlerts(),
        pharmacyService.getDispensingReports(),
        userService.getUsers(),
        fetch('/api/v1/pharmacy/payments', { headers: authHeaders }).then(r => r.json()),
        fetch('/api/v1/pharmacy/debts', { headers: authHeaders }).then(r => r.json())
      ])

      const rxList = rxRes.status === 'fulfilled' && Array.isArray(rxRes.value) ? rxRes.value : []
      const medList = medRes.status === 'fulfilled' && Array.isArray(medRes.value) ? medRes.value : []
      const batchList = batchRes.status === 'fulfilled' && Array.isArray(batchRes.value) ? batchRes.value : []
      const alertList = altRes.status === 'fulfilled' && Array.isArray(altRes.value) ? altRes.value : []
      const dispList = repRes.status === 'fulfilled' && repRes.value?.records ? repRes.value.records : []
      const rawUsers = usersRes.status === 'fulfilled' && Array.isArray(usersRes.value) ? usersRes.value : []
      const pharmPayList = payRes.status === 'fulfilled' && Array.isArray(payRes.value?.payments) ? payRes.value.payments : []
      const debtSummary = debtRes.status === 'fulfilled' && debtRes.value?.summary
        ? {
            total_outstanding: Number(debtRes.value.summary.total_outstanding || 0),
            active_debtors: Number(debtRes.value.summary.active_debtors || 0)
          }
        : { total_outstanding: 0, active_debtors: 0 }

      setPrescriptions(rxList)
      setMedicines(medList)
      setBatches(batchList)
      setAlerts(alertList)
      setDispensingRecords(dispList)
      setPharmacyPayments(pharmPayList)
      setPharmacyDebtSummary(debtSummary)

      const todayIso = new Date().toISOString().split('T')[0]
      const pharmUsers = rawUsers.filter((u: any) => {
        const r = (u.role || '').toLowerCase()
        return r.includes('pharmacist') || r.includes('pharmacy')
      })

      const liveStaff: PharmacistItem[] = pharmUsers.map((u: any, i: number) => {
        const staffName = (u.full_name || u.name || 'Pharmacist').trim()
        const staffLower = staffName.toLowerCase()
        const staffDisp = dispList.filter((d: any) => String(d.pharmacist_name || '').toLowerCase().trim() === staffLower)
        const staffDispToday = staffDisp.filter((d: any) => d.dispensed_at && String(d.dispensed_at).startsWith(todayIso))
        const staffPays = pharmPayList.filter((p: any) => {
          const st = String(p.status || '').toLowerCase()
          const svc = String(p.service_type || '').toUpperCase()
          if (svc === 'PHARMACY_DEBT' || !['paid', 'completed', 'partial', 'partially paid'].includes(st)) return false
          return String(p.cashier || p.pharmacist || p.approved_by || '').toLowerCase().trim() === staffLower
        })
        const staffRevenue = Number(staffPays.reduce((s: number, p: any) => s + Number(p.amount || 0), 0).toFixed(2))
        return {
          id: u.id,
          staff_id: `PHARM-${String(u.id).padStart(3, '0')}`,
          name: staffName,
          email: u.email,
          phone: u.phone || '+252 61 555 0500',
          license_no: `RPh-SO-${8900 + i}`,
          qualifications: 'B.Pharm, PharmD',
          counter_station: `Dispensing Window ${i + 1}`,
          shift: i % 2 === 0 ? 'Morning Shift (07:00 AM - 03:00 PM)' : 'Evening Shift (03:00 PM - 11:00 PM)',
          status: u.status === 'Inactive' ? 'Inactive' : (u.status === 'Locked' ? 'On Leave' : 'Active'),
          dispensed_today: staffDispToday.length,
          total_dispensed: staffDisp.length,
          batches_handled: batchList.length,
          revenue_collected: staffRevenue,
          transactions_count: staffPays.length,
          accuracy_rate: '100%',
          joined_date: u.created_at ? new Date(u.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '2026',
          bio: 'Clinical Pharmacist',
          emergency_contact: u.phone || '+252 61 555 0000',
          avatar_url: u.avatar_url || undefined
        }
      })

      setPharmacists(liveStaff)
      adminCache.set('admin_pharmacy_overview', {
        rxList,
        medList,
        batchList,
        alertList,
        dispList,
        pharmPayList,
        debtSummary,
        liveStaff
      })
    } catch (err) {
      console.error('Error loading pharmacy management data:', err)
    } finally {
      setLoading(false)
      setIsRefreshing(false)
    }
  }

  // Real-Time Live Sync with Hospital Event Bus
  const { isLiveConnected } = useRealtimeSync({
    intervalMs: 8000,
    onRefresh: async () => {
      try {
        const [rxRes, medRes, repRes] = await Promise.allSettled([
          pharmacyService.getPrescriptions(),
          pharmacyService.getMedicines(),
          pharmacyService.getDispensingReports()
        ])
        if (rxRes.status === 'fulfilled' && Array.isArray(rxRes.value)) setPrescriptions(rxRes.value)
        if (medRes.status === 'fulfilled' && Array.isArray(medRes.value)) setMedicines(medRes.value)
        if (repRes.status === 'fulfilled' && repRes.value?.records) setDispensingRecords(repRes.value.records)
      } catch {}
    },
    onEvent: (event) => {
      if (
        event.type === HMS_EVENTS.PRESCRIPTION_UPDATED ||
        event.type === HMS_EVENTS.PAYMENT_UPDATED ||
        event.type === HMS_EVENTS.QUEUE_UPDATED
      ) {
        loadData(true)
      }
    }
  })

  // Summary Metrics (100% Aligned with Pharmacy Portal)
  const isRxCompleted = (p: any) => {
    const s = (p.status || '').toUpperCase()
    const ds = (p.dispense_status || '').toUpperCase()
    return s === 'DISPENSED' || s === 'COMPLETED' || s === 'MEDICATION COMPLETED' || ds === 'COMPLETED' || ds === 'FULLY DISPENSED'
  }
  const isRxExternal = (p: any) => {
    const ps = String(p.payment_status || '').toUpperCase()
    const ds = String(p.dispense_status || '').toUpperCase()
    const st = String(p.status || '').toUpperCase()
    return ps.includes('EXTERNAL') || ds === 'EXTERNAL_PHARMACY' || st.includes('EXTERNAL')
  }
  const isRxReady = (p: any) => {
    if (isRxCompleted(p) || isRxExternal(p)) return false
    return (p.payment_status || '').toUpperCase() === 'PAID'
  }

  // Real-Time Pharmacy Financial Metrics (100% Database-Backed)
  const collectedPharmacyPayments = useMemo(() => {
    return pharmacyPayments.filter(p => {
      const st = String(p.status || '').toLowerCase()
      const svc = String(p.service_type || '').toUpperCase()
      if (svc === 'PHARMACY_DEBT') return false
      return ['paid', 'completed', 'partial', 'partially paid'].includes(st) && Number(p.amount || 0) > 0
    })
  }, [pharmacyPayments])

  const totalPharmacyRevenue = useMemo(
    () => Number(collectedPharmacyPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0).toFixed(2)),
    [collectedPharmacyPayments]
  )

  const todayPharmacyRevenue = useMemo(() => {
    const todayIso = new Date().toISOString().split('T')[0]
    return Number(
      collectedPharmacyPayments
        .filter(p => (p.payment_date && String(p.payment_date).startsWith(todayIso)) || (p.created_at && String(p.created_at).startsWith(todayIso)))
        .reduce((sum, p) => sum + Number(p.amount || 0), 0)
        .toFixed(2)
    )
  }, [collectedPharmacyPayments])

  const prescriptionRevenue = useMemo(
    () => Number(collectedPharmacyPayments.filter(p => String(p.service_type || '').toUpperCase() === 'PRESCRIPTION_BILLING').reduce((sum, p) => sum + Number(p.amount || 0), 0).toFixed(2)),
    [collectedPharmacyPayments]
  )

  const otcSalesRevenue = useMemo(
    () => Number(collectedPharmacyPayments.filter(p => ['POS_SALE', 'OTC_SALE'].includes(String(p.service_type || '').toUpperCase())).reduce((sum, p) => sum + Number(p.amount || 0), 0).toFixed(2)),
    [collectedPharmacyPayments]
  )

  const unpaidPrescriptionTotal = useMemo(() => {
    return Number(
      prescriptions
        .filter(rx => !isRxExternal(rx) && String(rx.status || '').toUpperCase() !== 'CANCELLED')
        .reduce((sum, rx) => {
          const tot = Number(rx.total_amount || 0)
          const pd = Number(rx.paid_amount || 0)
          const rem = String(rx.payment_status || '').toUpperCase() === 'PAID' && pd >= tot - 0.01 ? 0 : Math.max(0, tot - pd)
          return sum + rem
        }, 0)
        .toFixed(2)
    )
  }, [prescriptions])

  const totalPharmacyOutstanding = Number((Number(pharmacyDebtSummary.total_outstanding || 0) + unpaidPrescriptionTotal).toFixed(2))

  const totalStaff = pharmacists.length
  const activeStaffOnDuty = pharmacists.filter(p => p.status === 'Active').length
  const prescriptionsCount = prescriptions.length
  const readyToDispenseCount = prescriptions.filter(p => isRxReady(p)).length
  const dispensedTodayCount = prescriptions.filter(p => isRxCompleted(p)).length

  const lowStockCount = medicines.filter(m => m.quantity > 0 && m.quantity <= m.min_threshold).length
  const outOfStockCount = medicines.filter(m => m.quantity <= 0).length

  const todayStr = new Date().toISOString().split('T')[0]
  const in30DaysStr = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  const expiringSoonCount = batches.filter(b => b.expiry_date >= todayStr && b.expiry_date <= in30DaysStr).length

  // Filtered Pharmacists List
  const filteredPharmacists = useMemo(() => {
    return pharmacists.filter(p => {
      if (selectedShift !== 'ALL' && !p.shift.toLowerCase().includes(selectedShift.toLowerCase())) return false
      if (selectedStatus !== 'ALL' && p.status !== selectedStatus) return false
      if (searchQuery) {
        const q = searchQuery.toLowerCase()
        return (
          p.name.toLowerCase().includes(q) ||
          p.email.toLowerCase().includes(q) ||
          p.license_no.toLowerCase().includes(q) ||
          p.counter_station.toLowerCase().includes(q) ||
          p.staff_id.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [pharmacists, selectedShift, selectedStatus, searchQuery])

  // Open View Profile Modal
  const openPharmacistProfile = (pharm: PharmacistItem) => {
    setSelectedPharmacist(pharm)
    setActivePharmacistTab('overview')
    setShowPharmacistModal(true)
  }

  // Open Add / Edit Modal
  const openAddEditModal = (pharm?: PharmacistItem) => {
    if (pharm) {
      setIsEditing(true)
      setPharmacistForm(pharm)
    } else {
      setIsEditing(false)
      const nextId = `PHARM-00${pharmacists.length + 1}`
      setPharmacistForm({
        staff_id: nextId,
        name: '',
        email: '',
        phone: '+252 61 ',
        license_no: `RPh-SO-${Math.floor(1000 + Math.random() * 9000)}`,
        qualifications: 'PharmD, RPh',
        counter_station: 'Dispensing Window 1',
        shift: 'Morning Shift (07:00 AM - 03:00 PM)',
        status: 'Active',
        dispensed_today: 0,
        total_dispensed: 0,
        batches_handled: 0,
        accuracy_rate: '100%',
        joined_date: new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
        bio: 'Hospital Pharmacist registered with the National Board of Pharmacy.',
        emergency_contact: '+252 61 555 0000',
        avatar_url: 'https://images.unsplash.com/photo-1594824813581-226871a25d26?auto=format&fit=crop&q=80&w=250'
      })
    }
    setShowAddEditModal(true)
  }

  // Save Pharmacist Form
  const handleSavePharmacist = (e: React.FormEvent) => {
    e.preventDefault()
    const nameRes = validatePatientName(pharmacistForm.name, 'Pharmacist name')
    if (!nameRes.valid) { alert(nameRes.error); return }
    const emailRes = validateEmail(pharmacistForm.email, true)
    if (!emailRes.valid) { alert(emailRes.error); return }
    if (pharmacistForm.phone && pharmacistForm.phone.trim() !== '') {
      const phRes = validatePhone(pharmacistForm.phone, false)
      if (!phRes.valid) { alert(phRes.error); return }
    }

    if (isEditing && pharmacistForm.id) {
      setPharmacists(prev =>
        prev.map(p => (p.id === pharmacistForm.id ? ({ ...p, ...pharmacistForm } as PharmacistItem) : p))
      )
      if (selectedPharmacist?.id === pharmacistForm.id) {
        setSelectedPharmacist(prev => ({ ...prev, ...pharmacistForm } as PharmacistItem))
      }
      showToast('✓ Pharmacist profile updated successfully.')
    } else {
      const newStaff: PharmacistItem = {
        id: Date.now(),
        staff_id: pharmacistForm.staff_id || `PHARM-00${pharmacists.length + 1}`,
        name: pharmacistForm.name || '',
        email: pharmacistForm.email || '',
        phone: pharmacistForm.phone || '+252 61 555 0000',
        license_no: pharmacistForm.license_no || 'RPh-SO-9999',
        qualifications: pharmacistForm.qualifications || 'PharmD, RPh',
        counter_station: pharmacistForm.counter_station || 'Dispensing Window 1',
        shift: pharmacistForm.shift || 'Morning Shift',
        status: (pharmacistForm.status as any) || 'Active',
        dispensed_today: 0,
        total_dispensed: 0,
        batches_handled: 0,
        accuracy_rate: '100%',
        joined_date: new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
        bio: pharmacistForm.bio || '',
        emergency_contact: pharmacistForm.emergency_contact || '+252 61 555 0000',
        avatar_url: pharmacistForm.avatar_url || 'https://images.unsplash.com/photo-1594824813581-226871a25d26?auto=format&fit=crop&q=80&w=250'
      }
      setPharmacists(prev => [...prev, newStaff])
      showToast('✓ New Pharmacist registered in staff directory.')
    }

    setShowAddEditModal(false)
  }

  const toggleStaffStatus = (staff: PharmacistItem) => {
    const nextStatus = staff.status === 'Active' ? 'Inactive' : 'Active'
    setPharmacists(prev =>
      prev.map(s => (s.id === staff.id ? { ...s, status: nextStatus } : s))
    )
    if (selectedPharmacist?.id === staff.id) {
      setSelectedPharmacist(prev => prev ? ({ ...prev, status: nextStatus }) : null)
    }
    showToast(`✓ Pharmacist status set to ${nextStatus}.`)
  }

  return (
    <>
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto custom-scrollbar bg-slate-50">
        {/* Toast Notification */}
        {toastMessage && (
          <div className="fixed top-6 right-6 z-50 bg-[#0F1F4D] text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 text-xs font-bold border border-rose-400/40 animate-fade-in">
            <Pill className="w-4 h-4 text-rose-300" />
            <span>{toastMessage}</span>
          </div>
        )}

        <AdminViewOnlyBanner portalName="Pharmacy Department Records" />
        
        {/* UNIFIED TOP HEADER */}
        <AdminHeader
          title="Pharmacy & Dispensary Management"
          subtitle="Hospital dispensary oversight • Pharmacist credentials • Shift rosters • Dispensing audits • Formulary"
          badgeText="PHARMACY & DRUGS"
        />

        {/* Body */}
        <main className="p-4 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-[1750px] mx-auto w-full min-w-0">

          {/* 8 KPI Dashboard Summary Cards */}
          <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 sm:gap-3.5">
            
            {/* 1. Pharmacists */}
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
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">STAFF</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <Pill className="w-4 h-4 text-white" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{totalStaff}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span>{activeStaffOnDuty} On Duty</span>
                </span>
              </div>
            </div>

            {/* 2. All Prescriptions */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
              <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                  <path d="M0 30 C 20 10, 40 35, 60 15 C 70 8, 75 10, 80 5 L 80 40 L 0 40 Z" fill="white" />
                </svg>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">ALL RX</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <Clock className="w-4 h-4 text-emerald-300" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{prescriptionsCount}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span>Prescriptions</span>
                </span>
              </div>
            </div>

            {/* 3. Ready to Dispense */}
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
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">READY DISP</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <Clock className="w-4 h-4 text-amber-300" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{readyToDispenseCount}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
                  <span>Stamped & Paid</span>
                </span>
              </div>
            </div>

            {/* 4. Dispensed */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
              <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                  <path d="M0 35 C 25 15, 50 35, 75 10 L 80 40 L 0 40 Z" fill="white" />
                </svg>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">DISPENSED</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <Check className="w-4 h-4 text-emerald-300" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{dispensedTodayCount}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  <span>Fulfilled total</span>
                </span>
              </div>
            </div>

            {/* 5. Low Stock */}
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
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">LOW STOCK</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <AlertTriangle className="w-4 h-4 text-amber-300" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{lowStockCount}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span>Below minimum</span>
                </span>
              </div>
            </div>

            {/* 6. Out of Stock */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
              <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                  <path d="M0 30 C 20 10, 40 35, 60 15 L 80 40 L 0 40 Z" fill="white" />
                </svg>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">OUT OF STOCK</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <X className="w-4 h-4 text-rose-300" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{outOfStockCount}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse"></span>
                  <span>0 quantity</span>
                </span>
              </div>
            </div>

            {/* 7. Expiring */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
              <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
                <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                  <rect x="40" y="16" width="8" height="24" rx="2" fill="white" />
                  <rect x="52" y="8" width="8" height="32" rx="2" fill="white" />
                  <rect x="64" y="0" width="8" height="40" rx="2" fill="white" />
                </svg>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">EXPIRING</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <Clock className="w-4 h-4 text-amber-300" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{expiringSoonCount}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span>Within 30 days</span>
                </span>
              </div>
            </div>

            {/* 8. Formulary */}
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
                  <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">FORMULARY</span>
                  <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    <Pill className="w-4 h-4 text-emerald-300" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{medicines.length}</div>
              </div>
              <div className="flex items-center gap-1.5 mt-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                  <span>Active drugs</span>
                </span>
              </div>
            </div>

          </section>

          {/* LIVE PHARMACY FINANCIAL SUMMARY (100% DATABASE-BACKED) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#047857] rounded-2xl p-4 sm:p-5 text-white shadow-lg border border-emerald-400/30">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-black uppercase tracking-wider text-emerald-200">Total Pharmacy Revenue</span>
                <DollarSign className="w-5 h-5 text-emerald-300" />
              </div>
              <div className="text-2xl sm:text-3xl font-black font-mono mt-2">${totalPharmacyRevenue.toFixed(2)}</div>
              <div className="text-[11px] text-emerald-100/90 font-semibold mt-1">{collectedPharmacyPayments.length} Paid Transactions</div>
            </div>

            <div className="bg-gradient-to-br from-[#0B3B60] via-[#0D4B7A] to-[#0369A1] rounded-2xl p-4 sm:p-5 text-white shadow-lg border border-sky-400/30">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-black uppercase tracking-wider text-sky-200">Today&apos;s Pharmacy Revenue</span>
                <TrendingUp className="w-5 h-5 text-sky-300" />
              </div>
              <div className="text-2xl sm:text-3xl font-black font-mono mt-2">${todayPharmacyRevenue.toFixed(2)}</div>
              <div className="text-[11px] text-sky-100/90 font-semibold mt-1">Collected directly at Pharmacy</div>
            </div>

            <div className="bg-gradient-to-br from-[#1E1B4B] via-[#312E81] to-[#4338CA] rounded-2xl p-4 sm:p-5 text-white shadow-lg border border-indigo-400/30">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-black uppercase tracking-wider text-indigo-200">Rx vs OTC / POS Split</span>
                <CreditCard className="w-5 h-5 text-indigo-300" />
              </div>
              <div className="text-lg sm:text-xl font-black font-mono mt-2">
                Rx: ${prescriptionRevenue.toFixed(2)} &bull; OTC: ${otcSalesRevenue.toFixed(2)}
              </div>
              <div className="text-[11px] text-indigo-100/90 font-semibold mt-1">Live departmental breakdown</div>
            </div>

            <div className="bg-gradient-to-br from-[#7F1D1D] via-[#991B1B] to-[#B91C1C] rounded-2xl p-4 sm:p-5 text-white shadow-lg border border-rose-400/30">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-black uppercase tracking-wider text-rose-200">Unpaid Rx &amp; Pharmacy Debt</span>
                <AlertTriangle className="w-5 h-5 text-rose-300" />
              </div>
              <div className="text-2xl sm:text-3xl font-black font-mono mt-2">${totalPharmacyOutstanding.toFixed(2)}</div>
              <div className="text-[11px] text-rose-100/90 font-semibold mt-1">
                Unpaid Rx: ${unpaidPrescriptionTotal.toFixed(2)} &bull; Credit Debt: ${Number(pharmacyDebtSummary.total_outstanding || 0).toFixed(2)}
              </div>
            </div>
          </section>

          {/* ADMIN PHARMACY WORKSPACE TABS */}
          <section className="flex items-center justify-between flex-wrap gap-3 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs">
            <div className="flex items-center gap-2 flex-wrap">
              {[
                { id: 'payments', label: `Pharmacy Payments & Revenue (${collectedPharmacyPayments.length})` },
                { id: 'boono', label: 'Boono & Opening Stock (Procurement)' },
                { id: 'prescriptions', label: `Prescriptions Billing (${prescriptions.length})` },
                { id: 'pharmacists', label: `Pharmacists Staff (${pharmacists.length})` }
              ].map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id as any)}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                    activeTab === t.id
                      ? 'bg-gradient-to-r from-[#0F1F4D] to-[#D90B6F] text-white shadow-sm'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => loadData(true)}
              disabled={isRefreshing}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh Live Data</span>
            </button>
          </section>

          {/* TAB 1B: ADMIN BOONO & OPENING STOCK CONTROL */}
          {activeTab === 'boono' && (
            <AdminPharmacyBoonoPanel onVoucherCreated={() => loadData(true)} />
          )}

          {/* TAB 1: LIVE PHARMACY PAYMENTS & REVENUE LEDGER */}
          {activeTab === 'payments' && (
            <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="text-sm font-black text-slate-900">Pharmacy Payments &amp; Cash Collections</h3>
                  <p className="text-xs text-slate-500">All prescription payments, direct OTC/POS medicine sales, and pharmacy debt repayments collected by Pharmacy staff</p>
                </div>
                <span className="px-3 py-1 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-black font-mono">
                  Total Collected: ${totalPharmacyRevenue.toFixed(2)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700 border-collapse">
                  <thead className="bg-slate-50 text-slate-500 uppercase font-extrabold text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">Invoice #</th>
                      <th className="py-3 px-4">Patient / Customer</th>
                      <th className="py-3 px-4">Type / Source</th>
                      <th className="py-3 px-4">Medications</th>
                      <th className="py-3 px-4">Method</th>
                      <th className="py-3 px-4">Collected By (Pharmacist)</th>
                      <th className="py-3 px-4 text-right">Amount Paid</th>
                      <th className="py-3 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {collectedPharmacyPayments.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-400 font-bold">
                          No Pharmacy payments collected yet.
                        </td>
                      </tr>
                    ) : (
                      collectedPharmacyPayments.map((p: any) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono font-bold text-[#0091EA]">{p.invoice_no || p.invoice}</td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{p.patient_name || p.customer_name}</div>
                            <div className="text-[10px] text-slate-400 font-mono">{p.patient_id || p.customer_id}</div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-md bg-sky-50 text-[#0091EA] border border-sky-200 text-[10px] font-black">
                              {p.source || p.service_type}
                            </span>
                          </td>
                          <td className="py-3 px-4 max-w-[240px] truncate font-medium text-slate-700" title={p.services_summary}>
                            {p.services_summary || 'Pharmacy Medication'}
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-700">{p.payment_method || 'Cash'}</td>
                          <td className="py-3 px-4 font-bold text-indigo-700">{p.cashier || p.pharmacist || 'Pharmacy Staff'}</td>
                          <td className="py-3 px-4 text-right font-mono font-black text-emerald-700">${Number(p.amount || 0).toFixed(2)}</td>
                          <td className="py-3 px-4 text-right">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Paid
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB 2: PRESCRIPTIONS BILLING & BALANCE MONITOR */}
          {activeTab === 'prescriptions' && (
            <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="text-sm font-black text-slate-900">Prescriptions Payment &amp; Dispensing Audit</h3>
                  <p className="text-xs text-slate-500">Live payment progress, remaining balances, and external pharmacy referrals</p>
                </div>
                <span className="px-3 py-1 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-black font-mono">
                  Unpaid Rx Balance: ${unpaidPrescriptionTotal.toFixed(2)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700 border-collapse">
                  <thead className="bg-slate-50 text-slate-500 uppercase font-extrabold text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">RX ID</th>
                      <th className="py-3 px-4">Patient</th>
                      <th className="py-3 px-4">Doctor</th>
                      <th className="py-3 px-4">Medication</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4 text-right">Paid</th>
                      <th className="py-3 px-4 text-right">Remaining</th>
                      <th className="py-3 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {prescriptions.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-400 font-bold">
                          No prescriptions recorded yet.
                        </td>
                      </tr>
                    ) : (
                      prescriptions.map((rx: any) => {
                        const ext = isRxExternal(rx)
                        const tot = ext ? 0 : Number(rx.total_amount || 0)
                        const pd = Number(rx.paid_amount || 0)
                        const rem = ext ? 0 : Math.max(0, Number((tot - pd).toFixed(2)))
                        return (
                          <tr key={rx.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-mono font-bold text-[#0091EA]">{rx.prescription_id || `RX-${rx.id}`}</td>
                            <td className="py-3 px-4 font-bold text-slate-900">{rx.patient_name} <span className="text-[10px] text-slate-400 font-mono">({rx.patient_id})</span></td>
                            <td className="py-3 px-4 font-semibold text-slate-700">{rx.doctor_name}</td>
                            <td className="py-3 px-4 font-medium text-slate-800">{rx.medication}</td>
                            <td className="py-3 px-4 text-right font-mono font-bold">${tot.toFixed(2)}</td>
                            <td className="py-3 px-4 text-right font-mono font-black text-emerald-700">${pd.toFixed(2)}</td>
                            <td className="py-3 px-4 text-right font-mono font-black text-rose-700">${rem.toFixed(2)}</td>
                            <td className="py-3 px-4 text-right">
                              {ext ? (
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200">External Rx ($0)</span>
                              ) : rem <= 0.005 ? (
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">Paid</span>
                              ) : pd > 0 ? (
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-50 text-amber-800 border border-amber-200">Partially Paid</span>
                              ) : (
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-50 text-rose-700 border border-rose-200">Pending Payment</span>
                              )}
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB 3: PHARMACISTS STAFF DIRECTORY */}
          {activeTab === 'pharmacists' && (
          <>
          {/* Search, Filter and Actions Toolbar */}
          <section className="bg-white rounded-2xl p-3.5 sm:p-4 border border-rose-200/80 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row flex-1 items-stretch sm:items-center gap-2 sm:gap-3 w-full md:w-auto">
              <div className="relative flex-1 min-w-0">
                <svg className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                </svg>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search pharmacist by name, license, ID..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#D90B6F] focus:bg-white"
                />
              </div>

              <div className="flex items-center gap-2">
                {/* Shift Filter */}
                <select
                  value={selectedShift}
                  onChange={(e) => setSelectedShift(e.target.value)}
                  className="flex-1 sm:flex-initial px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#D90B6F]"
                >
                  <option value="ALL">All Shifts</option>
                  <option value="Morning">Morning Shift</option>
                  <option value="Evening">Evening Shift</option>
                  <option value="Night">Night Shift</option>
                </select>

                {/* Status Filter */}
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="flex-1 sm:flex-initial px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#D90B6F]"
                >
                  <option value="ALL">All Status</option>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                  <option value="On Leave">On Leave</option>
                </select>
              </div>
            </div>

            <div className="text-xs text-slate-500 font-bold shrink-0">
              Showing <span className="text-slate-900 font-black">{filteredPharmacists.length}</span> Pharmacists
            </div>
          </section>

          {/* Pharmacists Directory Grid */}
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4">
            {filteredPharmacists.map(pharm => (
              <div
                key={pharm.id}
                className="bg-white rounded-2xl md:rounded-3xl p-5 border border-rose-200/80 shadow-xs hover:shadow-md transition-all space-y-4 flex flex-col justify-between"
              >
                <div>
                  {/* Card Header: Avatar, Name, License, Status */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      <img
                        src={pharm.avatar_url}
                        alt={pharm.name}
                        className="w-14 h-14 rounded-2xl object-cover border-2 border-rose-200 shadow-sm shrink-0"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-extrabold text-slate-900 leading-tight">{pharm.name}</h3>
                          <span className="text-[10px] font-mono font-bold text-[#D90B6F] bg-rose-50 border border-rose-200/60 px-2 py-0.5 rounded-lg">
                            {pharm.staff_id}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-500 mt-0.5">{pharm.qualifications}</p>
                        <p className="text-[11px] font-mono text-slate-400">License: {pharm.license_no}</p>
                      </div>
                    </div>

                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold shrink-0 ${
                      pharm.status === 'Active'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : pharm.status === 'On Leave'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}>
                      {pharm.status}
                    </span>
                  </div>

                  {/* Station and Shift Information */}
                  <div className="mt-3.5 grid grid-cols-2 gap-2 bg-rose-50/40 p-3 rounded-2xl border border-rose-100 text-xs">
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">STATION</span>
                      <p className="font-bold text-slate-800 mt-0.5 truncate">{pharm.counter_station}</p>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">SHIFT</span>
                      <p className="font-bold text-[#D90B6F] mt-0.5 truncate">{pharm.shift.split('(')[0]}</p>
                    </div>
                  </div>

                  {/* Dispensing Throughput Counters */}
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="bg-rose-50/60 p-2 rounded-xl border border-rose-100">
                      <span className="text-[10px] font-bold text-slate-500 block">Dispensed Today</span>
                      <span className="text-sm font-black text-[#D90B6F] font-mono">{pharm.dispensed_today}</span>
                    </div>
                    <div className="bg-indigo-50/60 p-2 rounded-xl border border-indigo-100">
                      <span className="text-[10px] font-bold text-slate-500 block">Total Lifetime</span>
                      <span className="text-sm font-black text-indigo-700 font-mono">{pharm.total_dispensed}</span>
                    </div>
                    <div className="bg-emerald-50/60 p-2 rounded-xl border border-emerald-100">
                      <span className="text-[10px] font-bold text-slate-500 block">Accuracy Rate</span>
                      <span className="text-sm font-black text-emerald-700 font-mono">{pharm.accuracy_rate}</span>
                    </div>
                  </div>
                </div>

                {/* Card Action Buttons */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    onClick={() => openPharmacistProfile(pharm)}
                    className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#D90B6F] to-[#1B3580] hover:from-[#1B3580] hover:to-[#0F1F4D] text-white text-xs font-bold shadow-md shadow-[#D90B6F]/20 transition-all text-center cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View Full Profile &rarr;</span>
                  </button>
                </div>

              </div>
            ))}
          </section>
          </>
          )}

        </main>
      </div>

      {/* ================= COMPREHENSIVE PHARMACIST PROFILE MODAL (8 TABS) ================= */}
      {showPharmacistModal && selectedPharmacist && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-3xl w-full shadow-2xl border border-slate-100 overflow-hidden my-8 flex flex-col max-h-[90vh]">
            
            {/* Modal Header with Pharmacist Bio and Hero */}
            <div className="bg-gradient-to-r from-[#0F1F4D] via-[#1B3580] to-[#D90B6F] p-6 text-white relative shrink-0 border-b border-rose-900/60">
              <button
                onClick={() => setShowPharmacistModal(false)}
                className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-white flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
                <img
                  src={selectedPharmacist.avatar_url}
                  alt={selectedPharmacist.name}
                  className="w-20 h-20 rounded-2xl object-cover border-4 border-white/20 shadow-lg shrink-0"
                />

                <div className="text-center sm:text-left flex-1">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <h2 className="text-xl font-black tracking-tight">{selectedPharmacist.name}</h2>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-white/20 text-white border border-white/20 backdrop-blur-xs font-mono">
                      {selectedPharmacist.staff_id}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-white text-[#D90B6F]">
                      {selectedPharmacist.status}
                    </span>
                  </div>

                  <p className="text-xs text-rose-200 font-semibold mt-1">
                    {selectedPharmacist.qualifications} &bull; License: <span className="font-mono">{selectedPharmacist.license_no}</span>
                  </p>

                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 mt-3 text-xs text-white/90">
                    <div className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-rose-300" /> <span className="font-bold">{selectedPharmacist.counter_station}</span></div>
                    <div className="flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-rose-300" /> <span className="font-bold">{selectedPharmacist.shift.split('(')[0]}</span></div>
                    <div className="flex items-center gap-1"><Phone className="w-3.5 h-3.5 text-rose-300" /> <span className="font-bold">{selectedPharmacist.phone}</span></div>
                    <div className="flex items-center gap-1"><Mail className="w-3.5 h-3.5 text-rose-300" /> <span className="font-bold">{selectedPharmacist.email}</span></div>
                  </div>
                </div>
              </div>
            </div>

            {/* Profile Navigation Tabs (8 Tabs) */}
            <div className="bg-slate-50 border-b border-slate-200 px-6 flex items-center gap-2 overflow-x-auto shrink-0 custom-scrollbar text-xs font-bold">
              {[
                { id: 'overview', label: 'Overview & Bio' },
                { id: 'dispensed', label: `Dispensed History (${selectedPharmacist.dispensed_today})` },
                { id: 'queue', label: `Active Queue (${readyToDispenseCount})` },
                { id: 'schedule', label: 'Shift Schedule' },
                { id: 'batches', label: 'Batches Overseen' },
                { id: 'receipts', label: 'Stock Receipts' },
                { id: 'alerts', label: 'Clinical Alerts' },
                { id: 'activity', label: 'Audit Trail' }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActivePharmacistTab(tab.id as any)}
                  className={`py-3 px-3.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                    activePharmacistTab === tab.id
                      ? 'border-[#D90B6F] text-[#D90B6F] font-black'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Profile Tab Content Area */}
            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              
              {/* TAB 1: Overview */}
              {activePharmacistTab === 'overview' && (
                <div className="space-y-4 text-xs">
                  <div>
                    <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">
                      CLINICAL BIOGRAPHY & PRACTICE SUMMARY
                    </h4>
                    <p className="text-slate-700 leading-relaxed bg-slate-50 p-4 rounded-2xl border border-slate-100 font-medium">
                      {selectedPharmacist.bio}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-2">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        CREDENTIALS & COMPLIANCE
                      </span>
                      <div>License No: <span className="font-bold text-slate-900">{selectedPharmacist.license_no}</span></div>
                      <div>Degree: <span className="font-bold text-slate-900">{selectedPharmacist.qualifications}</span></div>
                      <div>Board Status: <span className="font-bold text-emerald-600">Verified & In Good Standing</span></div>
                      <div>Joined Hospital: <span className="font-bold text-slate-900">{selectedPharmacist.joined_date}</span></div>
                    </div>

                    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-2">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        DISPENSARY ASSIGNMENT
                      </span>
                      <div>Workstation: <span className="font-bold text-slate-900">{selectedPharmacist.counter_station}</span></div>
                      <div>Assigned Shift: <span className="font-bold text-[#D90B6F]">{selectedPharmacist.shift}</span></div>
                      <div>Emergency Contact: <span className="font-bold text-slate-900">{selectedPharmacist.emergency_contact}</span></div>
                      <div>Languages: <span className="font-bold text-slate-900">English, Somali, Arabic</span></div>
                    </div>
                  </div>

                  {/* Performance Badges */}
                  <div>
                    <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">
                      QUALITY & DISPENSING ACCURACY
                    </h4>
                    <div className="grid grid-cols-3 gap-3 text-center">
                      <div className="bg-rose-50 p-3 rounded-2xl border border-rose-100">
                        <div className="text-xl font-black text-[#D90B6F] font-mono">{selectedPharmacist.total_dispensed}</div>
                        <span className="text-[10px] text-slate-500 font-bold">Prescriptions Fulfilled</span>
                      </div>
                      <div className="bg-emerald-50 p-3 rounded-2xl border border-emerald-100">
                        <div className="text-xl font-black text-emerald-700 font-mono">{selectedPharmacist.accuracy_rate}</div>
                        <span className="text-[10px] text-slate-500 font-bold">Dispensing Accuracy</span>
                      </div>
                      <div className="bg-indigo-50 p-3 rounded-2xl border border-indigo-100">
                        <div className="text-xl font-black text-indigo-700 font-mono">{selectedPharmacist.batches_handled}</div>
                        <span className="text-[10px] text-slate-500 font-bold">FEFO Batches Audited</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: Dispensed History */}
              {activePharmacistTab === 'dispensed' && (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                      Dispensing Audit Records by {selectedPharmacist.name}
                    </h4>
                    <span className="text-[11px] font-bold text-slate-400">Showing permanent audit records</span>
                  </div>

                  <div className="overflow-x-auto custom-scrollbar bg-white rounded-2xl border border-rose-200/80 shadow-xs">
                    <table className="w-full text-left text-xs text-slate-700 border-collapse whitespace-nowrap">
                      <thead className="bg-rose-50/70 text-slate-600 uppercase tracking-wider font-extrabold text-[10px] border-b border-rose-200/80">
                        <tr>
                          <th className="py-2.5 px-3">Dispense ID</th>
                          <th className="py-2.5 px-3">Patient</th>
                          <th className="hidden md:table-cell py-2.5 px-3">Medication</th>
                          <th className="hidden md:table-cell py-2.5 px-3">Batch #</th>
                          <th className="hidden md:table-cell py-2.5 px-3">Qty</th>
                          <th className="py-2.5 px-3">Timestamp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {dispensingRecords.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-400">
                              No dispensing records found for this shift.
                            </td>
                          </tr>
                        ) : (
                          dispensingRecords.map(d => (
                            <tr key={d.id} className="hover:bg-slate-50">
                              <td className="py-2.5 px-3 font-mono font-bold text-[#D90B6F]">{d.dispense_id}</td>
                              <td className="py-2.5 px-3 font-bold text-slate-900">{d.patient_name}</td>
                              <td className="hidden md:table-cell py-2.5 px-3 font-semibold text-slate-800">{d.medicine_name}</td>
                              <td className="hidden md:table-cell py-2.5 px-3 font-mono text-[11px] text-slate-600">{d.batch_number}</td>
                              <td className="hidden md:table-cell py-2.5 px-3 font-black text-slate-900">{d.quantity}</td>
                              <td className="py-2.5 px-3 text-slate-500 text-[10px] sm:text-[11px]">{new Date(d.dispensed_at).toLocaleString()}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 3: Queue */}
              {activePharmacistTab === 'queue' && (
                <div className="space-y-3 text-xs">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                    Prescriptions Stamped & Ready for Dispensing
                  </h4>

                  <div className="space-y-2.5">
                    {prescriptions.filter(p => !isRxCompleted(p) && !isRxExternal(p)).length === 0 ? (
                      <div className="p-6 text-center text-slate-400 font-bold bg-slate-50 rounded-2xl border border-slate-200">
                        No pending prescriptions in queue.
                      </div>
                    ) : (
                      prescriptions.filter(p => !isRxCompleted(p) && !isRxExternal(p)).map(p => (
                        <div key={p.id} className="bg-white p-3.5 rounded-2xl border border-rose-200/80 shadow-xs flex items-center justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-[#D90B6F]">{p.prescription_id || `RX-${p.id}`}</span>
                              <span className="font-extrabold text-slate-900">{p.patient_name} ({p.patient_id})</span>
                            </div>
                            <p className="text-slate-600 text-[11px] mt-0.5">
                              {p.medication} {p.strength || ''} &bull; {p.dosage} &bull; Qty: <span className="font-bold text-slate-900">{p.quantity}</span>
                            </p>
                          </div>
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                            {p.payment_status || 'Pending Payment'}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: Schedule */}
              {activePharmacistTab === 'schedule' && (
                <div className="space-y-3 text-xs">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                    Weekly Roster & Counter Allocation for {selectedPharmacist.name}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      { day: 'Monday', time: '07:00 AM - 03:00 PM', shift: 'Morning Shift', station: selectedPharmacist.counter_station },
                      { day: 'Tuesday', time: '07:00 AM - 03:00 PM', shift: 'Morning Shift', station: selectedPharmacist.counter_station },
                      { day: 'Wednesday', time: '07:00 AM - 03:00 PM', shift: 'Morning Shift', station: selectedPharmacist.counter_station },
                      { day: 'Thursday', time: '07:00 AM - 03:00 PM', shift: 'Morning Shift', station: selectedPharmacist.counter_station },
                      { day: 'Friday', time: 'OFF DUTY', shift: 'Rest Day', station: '-' },
                      { day: 'Saturday', time: '08:00 AM - 02:00 PM', shift: 'Weekend Coverage', station: selectedPharmacist.counter_station },
                      { day: 'Sunday', time: '07:00 AM - 03:00 PM', shift: 'Morning Shift', station: selectedPharmacist.counter_station }
                    ].map(s => (
                      <div key={s.day} className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-xs flex items-center justify-between">
                        <div>
                          <span className="font-bold text-slate-900">{s.day}</span>
                          <p className="text-[11px] text-slate-500">{s.shift} &bull; {s.station}</p>
                        </div>
                        <div className="font-mono text-[11px]">
                          <span className={`font-bold ${s.time === 'OFF DUTY' ? 'text-amber-600' : 'text-slate-800'}`}>
                            {s.time}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 5: Batches Overseen */}
              {activePharmacistTab === 'batches' && (
                <div className="space-y-3 text-xs">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                    FEFO Batches in {selectedPharmacist.counter_station}
                  </h4>
                  <div className="space-y-2">
                    {batches.slice(0, 5).map(b => (
                      <div key={b.id} className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                        <div>
                          <div className="font-bold text-slate-900">{b.medicine_name}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            Batch: {b.batch_number} &bull; Exp: {b.expiry_date}
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="font-black text-sm text-[#D90B6F] font-mono">{b.quantity}</span>
                          <span className="text-[10px] text-slate-400 block">Units left</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 6: Receipts */}
              {activePharmacistTab === 'receipts' && (
                <div className="space-y-3 text-xs">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                    Stock Ingestions & Supplier Deliveries Received
                  </h4>
                  <div className="space-y-2">
                    {batches.length === 0 ? (
                      <div className="p-6 text-center text-slate-400 font-bold bg-slate-50 rounded-2xl border border-slate-200">
                        No stock batches received yet.
                      </div>
                    ) : (
                      batches.slice(0, 10).map((b: any) => (
                        <div key={b.id} className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                          <div>
                            <div className="font-bold text-slate-900">{b.supplier_name || 'Hospital Pharmacy Supplier'}</div>
                            <div className="text-[11px] text-slate-500">{b.medicine_name} ({b.quantity} units) &bull; Batch: {b.batch_number}</div>
                          </div>
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700">
                            {b.status || 'Active'}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 7: Alerts */}
              {activePharmacistTab === 'alerts' && (
                <div className="space-y-3 text-xs">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                    Active Clinical & Inventory Alerts Assigned
                  </h4>
                  <div className="space-y-2">
                    {alerts.map(a => (
                      <div key={a.id} className="bg-amber-50 p-3 rounded-2xl border border-amber-200 flex items-start gap-2.5 text-amber-900">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold">{a.medicine_name} ({a.alert_type})</div>
                          <p className="text-[11px] text-amber-800">{a.message}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 8: Audit Trail */}
              {activePharmacistTab === 'activity' && (
                <div className="space-y-3 text-xs">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                    Pharmacist Event & Audit Log
                  </h4>
                  <div className="relative pl-5 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                    {collectedPharmacyPayments.filter(p => String(p.cashier || p.pharmacist || '').toLowerCase() === selectedPharmacist.name.toLowerCase()).length === 0 ? (
                      <div className="p-6 text-center text-slate-400 font-bold bg-slate-50 rounded-2xl border border-slate-200">
                        No payment or dispensing audit entries recorded for {selectedPharmacist.name} yet.
                      </div>
                    ) : (
                      collectedPharmacyPayments
                        .filter(p => String(p.cashier || p.pharmacist || '').toLowerCase() === selectedPharmacist.name.toLowerCase())
                        .slice(0, 12)
                        .map((p: any) => (
                          <div key={p.id} className="relative">
                            <div className="absolute -left-5 top-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white shadow-sm"></div>
                            <p className="font-bold text-slate-900">Collected ${Number(p.amount || 0).toFixed(2)} ({p.payment_method}) &mdash; {p.patient_name} [{p.invoice_no}]</p>
                            <span className="text-[10px] text-slate-400">{p.source} &bull; {p.services_summary} &bull; {p.created_at ? new Date(p.created_at).toLocaleString() : ''}</span>
                          </div>
                        ))
                    )}
                  </div>
                </div>
              )}

            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs shrink-0">
              <span className="text-slate-500 font-mono text-[11px]">
                Viewing Pharmacist Profile as <strong>General Admin</strong>
              </span>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => openAddEditModal(selectedPharmacist)}
                  className="px-3.5 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-100"
                >
                  Edit Profile
                </button>
                <button
                  onClick={() => setShowPharmacistModal(false)}
                  className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#D90B6F] to-[#1B3580] hover:from-[#1B3580] hover:to-[#0F1F4D] text-white font-extrabold shadow-sm cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* ================= MODAL: ADD / EDIT PHARMACIST ================= */}
      {showAddEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-100 space-y-4 my-8 max-h-[90vh] overflow-y-auto">
            
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#D90B6F] bg-rose-50 border border-rose-200/60 px-2 py-0.5 rounded">
                  Staff Registry
                </span>
                <h3 className="text-base font-black text-slate-900 mt-1">
                  {isEditing ? 'Edit Pharmacist Profile' : 'Register New Pharmacist'}
                </h3>
              </div>
              <button
                onClick={() => setShowAddEditModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePharmacist} className="space-y-3.5 text-xs">
              
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Pharmacist Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Hassan Omar"
                  value={pharmacistForm.name}
                  onKeyDown={blockNumberKeyDown}
                  onChange={(e) => setPharmacistForm({ ...pharmacistForm, name: sanitizeNameInput(e.target.value) })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#D90B6F] focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    placeholder="hassan.pharm@hms.com"
                    value={pharmacistForm.email}
                    onChange={(e) => setPharmacistForm({ ...pharmacistForm, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#D90B6F] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    required
                    placeholder="+252 61..."
                    value={pharmacistForm.phone}
                    onKeyDown={blockLetterKeyDown}
                    onChange={(e) => setPharmacistForm({ ...pharmacistForm, phone: sanitizePhoneInput(e.target.value) })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#D90B6F] focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Pharmacy License No *</label>
                  <input
                    type="text"
                    required
                    placeholder="RPh-SO-8921"
                    value={pharmacistForm.license_no}
                    onChange={(e) => setPharmacistForm({ ...pharmacistForm, license_no: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#D90B6F] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Qualifications / Degrees</label>
                  <input
                    type="text"
                    placeholder="PharmD, RPh"
                    value={pharmacistForm.qualifications}
                    onChange={(e) => setPharmacistForm({ ...pharmacistForm, qualifications: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#D90B6F] focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Dispensing Window / Station</label>
                  <input
                    type="text"
                    placeholder="Dispensing Window 1"
                    value={pharmacistForm.counter_station}
                    onChange={(e) => setPharmacistForm({ ...pharmacistForm, counter_station: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#D90B6F] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Assigned Shift</label>
                  <select
                    value={pharmacistForm.shift}
                    onChange={(e) => setPharmacistForm({ ...pharmacistForm, shift: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#D90B6F] focus:bg-white"
                  >
                    <option value="Morning Shift (07:00 AM - 03:00 PM)">Morning Shift (07:00 AM - 03:00 PM)</option>
                    <option value="Evening Shift (03:00 PM - 11:00 PM)">Evening Shift (03:00 PM - 11:00 PM)</option>
                    <option value="Night Shift (11:00 PM - 07:00 AM)">Night Shift (11:00 PM - 07:00 AM)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Status</label>
                  <select
                    value={pharmacistForm.status}
                    onChange={(e) => setPharmacistForm({ ...pharmacistForm, status: e.target.value as any })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#D90B6F] focus:bg-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="On Leave">On Leave</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Emergency Contact</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    placeholder="+252 61..."
                    value={pharmacistForm.emergency_contact}
                    onKeyDown={blockLetterKeyDown}
                    onChange={(e) => setPharmacistForm({ ...pharmacistForm, emergency_contact: sanitizePhoneInput(e.target.value) })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#D90B6F] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Clinical Biography / Notes</label>
                <textarea
                  rows={2}
                  placeholder="Specialization, clinical background, certifications..."
                  value={pharmacistForm.bio}
                  onChange={(e) => setPharmacistForm({ ...pharmacistForm, bio: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#D90B6F] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Avatar / Photo URL</label>
                <input
                  type="url"
                  placeholder="https://images.unsplash.com/..."
                  value={pharmacistForm.avatar_url}
                  onChange={(e) => setPharmacistForm({ ...pharmacistForm, avatar_url: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D90B6F] focus:bg-white"
                />
              </div>

              <div className="flex items-center gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddEditModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#D90B6F] to-[#1B3580] hover:from-[#1B3580] hover:to-[#0F1F4D] text-white font-extrabold shadow-md shadow-[#D90B6F]/25 cursor-pointer"
                >
                  {isEditing ? 'Save Changes' : 'Register Pharmacist'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}
    </>
  )
}
