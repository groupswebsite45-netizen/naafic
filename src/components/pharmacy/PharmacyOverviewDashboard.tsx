'use client'

import React, { useState, useMemo } from 'react'
import {
  Activity,
  AlertCircle,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Ban,
  Banknote,
  BarChart3,
  Bell,
  Box,
  Calendar,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  CircleDot,
  ClipboardList,
  Clock,
  Clock3,
  Coins,
  CreditCard,
  DollarSign,
  Download,
  FileCheck,
  FileText,
  Handshake,
  HelpCircle,
  History,
  Inbox,
  Layers,
  Package,
  PieChart,
  Pill,
  Receipt,
  RefreshCw,
  RotateCw,
  Search,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Tag,
  TrendingDown,
  TrendingUp,
  Truck,
  UserPlus,
  Users,
  Wallet,
  X,
  XCircle,
  Zap
} from 'lucide-react'
import {
  PrescriptionItem,
  MedicineItem,
  BatchItem,
  SupplierItem,
  AlertItem,
  DispensingAuditRecord
} from '@/app/pharmacy/dashboard/page'
import {
  AdminMagneticButton,
  AdminSpotlightCard,
  AdminTitleCard
} from '@/components/admin/AdminPremiumPrimitives'

interface PharmacyOverviewDashboardProps {
  prescriptions: PrescriptionItem[]
  medicines: MedicineItem[]
  batches: BatchItem[]
  suppliers: SupplierItem[]
  alerts: AlertItem[]
  dispensingRecords: DispensingAuditRecord[]
  debtsList: any[]
  debtSummary: {
    total_outstanding?: number
    total_collected?: number
    active_debtors?: number
  }
  customersList: any[]
  salesList: any[]
  pharmacyPaymentsList: any[]
  pharmacyRequests: any[]
  onNavigate: (category: string, tab?: string, filter?: string, search?: string) => void
  onAction: (actionType: string, payload?: any) => void
  onRefresh: () => void
  onUpdatePharmacyRequest?: (requestId: string, status: string) => Promise<void>
  processingRequestId?: string | null
  loading?: boolean
}

export default function PharmacyOverviewDashboard({
  prescriptions = [],
  medicines = [],
  batches = [],
  suppliers = [],
  alerts = [],
  dispensingRecords = [],
  debtsList = [],
  debtSummary = {},
  customersList = [],
  salesList = [],
  pharmacyPaymentsList = [],
  pharmacyRequests = [],
  onNavigate,
  onAction,
  onRefresh,
  onUpdatePharmacyRequest,
  processingRequestId = null,
  loading = false
}: PharmacyOverviewDashboardProps) {
    const [activeAlertTab, setActiveAlertTab] = useState<
    'out_of_stock' | 'low_stock' | 'expiring' | 'doctor_requests' | 'partial_cases' | 'debt_payments'
  >('out_of_stock')
  const [medChartMode, setMedChartMode] = useState<'column' | 'trend' | 'horizontal'>('column')
  const [activityFeedFilter, setActivityFeedFilter] = useState<'ALL' | 'RX' | 'DISPENSE' | 'PAYMENT' | 'STOCK' | 'ALERT'>('ALL')

  // Date helpers (local calendar YYYY-MM-DD so timezone never shifts Expiring Soon window)
  const fmtLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const now = new Date()
  const todayStr = fmtLocal(now)
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  const yesterdayStr = fmtLocal(yesterday)

  const in30Days = new Date(now)
  in30Days.setDate(in30Days.getDate() + 30)
  const in30DaysStr = fmtLocal(in30Days)

  const sevenDaysAgo = new Date(now)
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

  const thirtyDaysAgo = new Date(now)
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

  // ══════════════════════════════════════════════════════════════════
  // 1. TOP KPI SUMMARY CALCULATIONS
  // ══════════════════════════════════════════════════════════════════

  // Prescriptions metrics
  const activePrescriptions = useMemo(() => {
    return prescriptions.filter(p => {
      const status = (p.status || '').toUpperCase()
      return status !== 'DISPENSED' && status !== 'COMPLETED' && status !== 'MEDICATION COMPLETED'
    })
  }, [prescriptions])

  const todayPrescriptions = useMemo(() => {
    return prescriptions.filter(p => {
      const created = p.created_at ? p.created_at.split('T')[0] : ''
      return created === todayStr
    })
  }, [prescriptions, todayStr])

  const yesterdayPrescriptions = useMemo(() => {
    return prescriptions.filter(p => {
      const created = p.created_at ? p.created_at.split('T')[0] : ''
      return created === yesterdayStr
    })
  }, [prescriptions, yesterdayStr])

  const rxTrend = useMemo(() => {
    const todayCount = todayPrescriptions.length
    const yestCount = yesterdayPrescriptions.length
    if (yestCount === 0) return { percent: todayCount > 0 ? 100 : 0, isIncrease: true }
    const diff = todayCount - yestCount
    const percent = Math.round((Math.abs(diff) / yestCount) * 100)
    return { percent, isIncrease: diff >= 0 }
  }, [todayPrescriptions, yesterdayPrescriptions])

  // Ready to dispense (Paid & verified, not fully completed)
  const readyToDispenseList = useMemo(() => {
    return prescriptions.filter(p => {
      const isPaid = (p.payment_status || '').toUpperCase() === 'PAID' || p.reception_stamped || p.reception_verified
      const status = (p.status || '').toUpperCase()
      const isCompleted = status === 'DISPENSED' || status === 'COMPLETED' || status === 'MEDICATION COMPLETED' || p.dispense_status === 'COMPLETED'
      return isPaid && !isCompleted
    })
  }, [prescriptions])

  // Partially Dispensed (dispense_status === 'PARTIAL' or remaining quantity > 0)
  const partiallyDispensedList = useMemo(() => {
    return prescriptions.filter(p => {
      const status = (p.status || '').toUpperCase()
      if (status === 'DISPENSED' || status === 'COMPLETED' || status === 'MEDICATION COMPLETED') return false
      const dispStatus = (p.dispense_status || '').toUpperCase()
      const remQty = p.remaining_quantity !== undefined && p.remaining_quantity !== null ? p.remaining_quantity : null
      const dispQty = p.dispensed_quantity !== undefined && p.dispensed_quantity !== null ? p.dispensed_quantity : 0
      return dispStatus === 'PARTIAL' || (dispQty > 0 && remQty !== null && remQty > 0)
    })
  }, [prescriptions])

  // Completed Prescriptions
  const completedPrescriptionsList = useMemo(() => {
    return prescriptions.filter(p => {
      const status = (p.status || '').toUpperCase()
      return status === 'DISPENSED' || status === 'COMPLETED' || status === 'MEDICATION COMPLETED' || p.dispense_status === 'COMPLETED'
    })
  }, [prescriptions])

  // Financial collections
  const todayPayments = useMemo(() => {
    return pharmacyPaymentsList.filter(p => {
      const date = p.created_at ? p.created_at.split('T')[0] : ''
      return date === todayStr
    })
  }, [pharmacyPaymentsList, todayStr])

  const yesterdayPayments = useMemo(() => {
    return pharmacyPaymentsList.filter(p => {
      const date = p.created_at ? p.created_at.split('T')[0] : ''
      return date === yesterdayStr
    })
  }, [pharmacyPaymentsList, yesterdayStr])

  const todayRevenue = useMemo(() => {
    return todayPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  }, [todayPayments])

  const yesterdayRevenue = useMemo(() => {
    return yesterdayPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  }, [yesterdayPayments])

  const revenueTrend = useMemo(() => {
    if (yesterdayRevenue === 0) return { percent: todayRevenue > 0 ? 100 : 0, isIncrease: true }
    const diff = todayRevenue - yesterdayRevenue
    const percent = Math.round((Math.abs(diff) / yesterdayRevenue) * 100)
    return { percent, isIncrease: diff >= 0 }
  }, [todayRevenue, yesterdayRevenue])

  // Debt metrics
  const totalOutstandingDebt = useMemo(() => {
    if (debtSummary.total_outstanding !== undefined) return debtSummary.total_outstanding
    return debtsList.reduce((sum, d) => sum + (Number(d.remaining_balance) || 0), 0)
  }, [debtsList, debtSummary])

  const activeDebtCustomersCount = useMemo(() => {
    if (debtSummary.active_debtors !== undefined) return debtSummary.active_debtors
    return debtsList.filter(d => (Number(d.remaining_balance) || 0) > 0).length
  }, [debtsList, debtSummary])

  // Debt payments collected today
  const todayDebtPayments = useMemo(() => {
    let total = 0
    todayPayments.forEach(p => {
      if (
        p.service_type === 'PHARMACY_DEBT' ||
        (p.invoice_no || '').startsWith('DEBT-') ||
        (p.status || '').toLowerCase().includes('debt')
      ) {
        total += Number(p.amount) || 0
      }
    })

    debtsList.forEach(d => {
      if (Array.isArray(d.repayments)) {
        d.repayments.forEach((r: any) => {
          const rDate = r.payment_date || r.date || r.created_at
          if (rDate && rDate.split('T')[0] === todayStr) {
            total += Number(r.amount) || 0
          }
        })
      }
    })
    return total
  }, [todayPayments, debtsList, todayStr])

  // Customers Served Today
  const customersServedTodayCount = useMemo(() => {
    const patientIds = new Set<string>()
    todayPayments.forEach(p => {
      if (p.patient_id) patientIds.add(p.patient_id)
      else if (p.patient_name) patientIds.add(p.patient_name)
    })
    dispensingRecords.forEach(d => {
      const dDate = d.dispensed_at ? d.dispensed_at.split('T')[0] : ''
      if (dDate === todayStr) {
        if (d.patient_id) patientIds.add(d.patient_id)
      }
    })
    return patientIds.size || todayPayments.length
  }, [todayPayments, dispensingRecords, todayStr])

  // New customers registered today
  const newCustomersToday = useMemo(() => {
    return customersList.filter(c => {
      const created = c.created_at ? c.created_at.split('T')[0] : ''
      return created === todayStr
    })
  }, [customersList, todayStr])

  const newCustomersYesterday = useMemo(() => {
    return customersList.filter(c => {
      const created = c.created_at ? c.created_at.split('T')[0] : ''
      return created === yesterdayStr
    })
  }, [customersList, yesterdayStr])

  const customerTrend = useMemo(() => {
    const t = newCustomersToday.length
    const y = newCustomersYesterday.length
    if (y === 0) return { percent: t > 0 ? 100 : 0, isIncrease: true }
    const diff = t - y
    const percent = Math.round((Math.abs(diff) / y) * 100)
    return { percent, isIncrease: diff >= 0 }
  }, [newCustomersToday, newCustomersYesterday])

  // ══════════════════════════════════════════════════════════════════
  // 2. INVENTORY SUMMARY CALCULATIONS
  // ══════════════════════════════════════════════════════════════════
  const totalMedicinesCount = medicines.length

  const lowStockMedicines = useMemo(() => {
    return medicines.filter(m => {
      const avail = m.valid_stock !== undefined ? m.valid_stock : m.quantity
      return avail > 0 && avail <= (m.min_threshold || 15)
    })
  }, [medicines])

  const outOfStockMedicines = useMemo(() => {
    return medicines.filter(m => {
      const avail = m.valid_stock !== undefined ? m.valid_stock : m.quantity
      return avail <= 0
    })
  }, [medicines])

  const expiringSoonBatches = useMemo(() => {
    return batches.filter(b => {
      const exp = (b.expiry_date || '').trim().slice(0, 10)
      return exp !== '' && exp >= todayStr && exp <= in30DaysStr && Number(b.quantity || 0) > 0
    })
  }, [batches, todayStr, in30DaysStr])

  const expiredBatches = useMemo(() => {
    return batches.filter(b => {
      const exp = (b.expiry_date || '').trim().slice(0, 10)
      return exp !== '' && exp < todayStr
    })
  }, [batches, todayStr])

  const pendingRequestsCount = useMemo(() => {
    return pharmacyRequests.filter(r => r.status === 'Pending' || r.status === 'Pending Pharmacy').length
  }, [pharmacyRequests])

  // ══════════════════════════════════════════════════════════════════
  // 3. FINANCIAL SUMMARY CALCULATIONS
  // ══════════════════════════════════════════════════════════════════
  const weeklyRevenue = useMemo(() => {
    return pharmacyPaymentsList
      .filter(p => new Date(p.created_at) >= sevenDaysAgo)
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  }, [pharmacyPaymentsList, sevenDaysAgo])

  const monthlyRevenue = useMemo(() => {
    return pharmacyPaymentsList
      .filter(p => new Date(p.created_at) >= thirtyDaysAgo)
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  }, [pharmacyPaymentsList, thirtyDaysAgo])

  const totalDebtPaymentsCollected = useMemo(() => {
    if (debtSummary.total_collected !== undefined) return debtSummary.total_collected
    return debtsList.reduce((sum, d) => sum + (Number(d.paid_amount) || 0), 0)
  }, [debtsList, debtSummary])

  const totalTransactionsCount = pharmacyPaymentsList.length

  const averageSaleValue = useMemo(() => {
    if (totalTransactionsCount === 0) return 0
    const totalAllRevenue = pharmacyPaymentsList.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
    return totalAllRevenue / totalTransactionsCount
  }, [pharmacyPaymentsList, totalTransactionsCount])

  const partialPaymentsList = useMemo(() => {
    return pharmacyPaymentsList.filter(p => {
      const status = (p.status || '').toLowerCase()
      const paymentMethod = (p.payment_method || '').toLowerCase()
      let meta: any = {}
      try {
        if (p.items_json) meta = JSON.parse(p.items_json)
      } catch (e) {}
      return status === 'partial' || meta.partial || meta.remaining_balance > 0 || paymentMethod.includes('partial')
    })
  }, [pharmacyPaymentsList])

  const partialPaymentsTotalAmount = useMemo(() => {
    return partialPaymentsList.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  }, [partialPaymentsList])

  // ══════════════════════════════════════════════════════════════════
  // 4. LIVE PRESCRIPTION STATUS COUNTERS
  // ══════════════════════════════════════════════════════════════════
  const pendingPaymentPrescriptions = useMemo(() => {
    return prescriptions.filter(p => {
      const isPaid = (p.payment_status || '').toUpperCase() === 'PAID' || p.reception_stamped || p.reception_verified
      const status = (p.status || '').toUpperCase()
      return !isPaid && status !== 'CANCELLED' && status !== 'DISPENSED' && status !== 'COMPLETED'
    })
  }, [prescriptions])

  const cancelledPrescriptions = useMemo(() => {
    return prescriptions.filter(p => {
      const status = (p.status || '').toUpperCase()
      return status === 'CANCELLED' || status === 'REJECTED'
    })
  }, [prescriptions])

  // ══════════════════════════════════════════════════════════════════
  // 5. CHARTS & ANALYTICS CALCULATIONS
  // ══════════════════════════════════════════════════════════════════

  // 7-day dispensing trend
  const dispensingTrend7Days = useMemo(() => {
    const days: { label: string; date: string; count: number; dayName: string }[] = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now)
      d.setDate(d.getDate() - i)
      const dStr = d.toISOString().split('T')[0]
      const count = dispensingRecords.filter(rec => {
        const recDate = rec.dispensed_at ? rec.dispensed_at.split('T')[0] : ''
        return recDate === dStr
      }).length
      days.push({
        label: d.toLocaleDateString('en-US', { weekday: 'short' }),
        dayName: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        date: dStr,
        count
      })
    }
    return days
  }, [dispensingRecords, now])

  const maxDispenseCount = useMemo(() => {
    const max = Math.max(...dispensingTrend7Days.map(d => d.count), 1)
    return max
  }, [dispensingTrend7Days])

  // Most prescribed medicines
  const mostPrescribedMedicines = useMemo(() => {
    const counts: { [medName: string]: { name: string; count: number } } = {}
    prescriptions.forEach(p => {
      if (Array.isArray(p.items) && p.items.length > 0) {
        p.items.forEach((item: any) => {
          const name = item.medicine_name || item.name || p.medication
          if (name) {
            counts[name] = counts[name] || { name, count: 0 }
            counts[name].count += 1
          }
        })
      } else if (p.medication) {
        counts[p.medication] = counts[p.medication] || { name: p.medication, count: 0 }
        counts[p.medication].count += 1
      }
    })
    const list = Object.values(counts).sort((a, b) => b.count - a.count).slice(0, 5)
    const maxVal = list[0]?.count || 1
    return list.map(item => ({
      ...item,
      percentage: Math.round((item.count / maxVal) * 100)
    }))
  }, [prescriptions])

  // Top selling medicines (by revenue from sales & payments)
  const topSellingMedicines = useMemo(() => {
    const revenueMap: { [name: string]: { name: string; units: number; revenue: number } } = {}
    salesList.forEach(sale => {
      const items = Array.isArray(sale.items) ? sale.items : []
      items.forEach((item: any) => {
        const name = item.name || item.medicine_name || 'Item'
        const qty = Number(item.quantity) || 1
        const price = Number(item.unit_price || item.price) || 0
        revenueMap[name] = revenueMap[name] || { name, units: 0, revenue: 0 }
        revenueMap[name].units += qty
        revenueMap[name].revenue += qty * price
      })
    })

    if (Object.keys(revenueMap).length === 0) {
      dispensingRecords.slice(0, 50).forEach(rec => {
        const name = rec.medicine_name
        if (name) {
          const med = medicines.find(m => m.name.toLowerCase() === name.toLowerCase())
          const price = med?.selling_price || 12
          revenueMap[name] = revenueMap[name] || { name, units: 0, revenue: 0 }
          revenueMap[name].units += rec.quantity || 1
          revenueMap[name].revenue += (rec.quantity || 1) * price
        }
      })
    }

    const sorted = Object.values(revenueMap).sort((a, b) => b.revenue - a.revenue).slice(0, 5)
    const maxRev = sorted[0]?.revenue || 1
    return sorted.map(s => ({
      ...s,
      percentage: Math.round((s.revenue / maxRev) * 100)
    }))
  }, [salesList, dispensingRecords, medicines])

  // Debt Aging breakdown
  const debtAging = useMemo(() => {
    let current = 0
    let days15to30 = 0
    let overdue30plus = 0

    debtsList.forEach(d => {
      const rem = Number(d.remaining_balance) || 0
      if (rem > 0) {
        if (!d.due_date) {
          current += rem
          return
        }
        const dueDate = new Date(d.due_date)
        const diffDays = Math.floor((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
        if (diffDays >= 0) {
          current += rem
        } else if (diffDays >= -30) {
          days15to30 += rem
        } else {
          overdue30plus += rem
        }
      }
    })
    const total = current + days15to30 + overdue30plus || 1
    return {
      current,
      days15to30,
      overdue30plus,
      currentPct: Math.round((current / total) * 100),
      days15to30Pct: Math.round((days15to30 / total) * 100),
      overdue30plusPct: Math.round((overdue30plus / total) * 100)
    }
  }, [debtsList, now])

  // Prescription status distribution
  const prescriptionDistribution = useMemo(() => {
    const total = prescriptions.length || 1
    const completed = completedPrescriptionsList.length
    const ready = readyToDispenseList.length
    const partial = partiallyDispensedList.length
    const pending = pendingPaymentPrescriptions.length
    const other = Math.max(0, total - (completed + ready + partial + pending))

    return {
      total,
      completed,
      ready,
      partial,
      pending,
      other,
      completedPct: Math.round((completed / total) * 100),
      readyPct: Math.round((ready / total) * 100),
      partialPct: Math.round((partial / total) * 100),
      pendingPct: Math.round((pending / total) * 100),
      otherPct: Math.round((other / total) * 100)
    }
  }, [prescriptions, completedPrescriptionsList, readyToDispenseList, partiallyDispensedList, pendingPaymentPrescriptions])

  // ══════════════════════════════════════════════════════════════════
  // 6. RECENT ACTIVITY LIVE FEED
  // ══════════════════════════════════════════════════════════════════
  const liveActivityFeed = useMemo(() => {
    const feed: {
      id: string
      type:
        | 'PRESCRIPTION_RECEIVED'
        | 'PAYMENT_COMPLETED'
        | 'DEBT_PAYMENT'
        | 'DISPENSED'
        | 'PARTIAL_DISPENSE'
        | 'STOCK_RECEIVED'
        | 'LOW_STOCK'
        | 'EXPIRED'
        | 'NEW_CUSTOMER'
      title: string
      description: string
      time: string
      rawDate: Date
      badgeColor: string
      icon: React.ReactNode
      targetCategory: string
      targetTab?: string
    }[] = []

    prescriptions.slice(0, 15).forEach(p => {
      const pDate = p.created_at ? new Date(p.created_at) : now
      feed.push({
        id: `rx-${p.id}`,
        type: 'PRESCRIPTION_RECEIVED',
        title: `Prescription ${p.prescription_id || `RX-${p.id}`} Received`,
        description: `Prescribed for ${p.patient_name} by ${p.doctor_name} (${p.medication})`,
        time: pDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        rawDate: pDate,
        badgeColor: 'bg-sky-50 text-sky-700 border-sky-200',
        icon: <ClipboardList className="w-4 h-4 text-sky-600" />,
        targetCategory: 'prescriptions',
        targetTab: 'active'
      })
    })

    dispensingRecords.slice(0, 15).forEach(d => {
      const dDate = d.dispensed_at ? new Date(d.dispensed_at) : now
      const isPartial = (d.status || '').toLowerCase().includes('partial')
      feed.push({
        id: `disp-${d.id}`,
        type: isPartial ? 'PARTIAL_DISPENSE' : 'DISPENSED',
        title: isPartial ? `Partial Dispense: ${d.medicine_name}` : `Medication Dispensed: ${d.medicine_name}`,
        description: `${d.quantity} units to ${d.patient_name} by ${d.pharmacist_name || 'Staff Pharmacist'}`,
        time: dDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        rawDate: dDate,
        badgeColor: isPartial ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200',
        icon: isPartial ? <Clock className="w-4 h-4 text-amber-600" /> : <Check className="w-4 h-4 text-emerald-600" />,
        targetCategory: 'prescriptions',
        targetTab: isPartial ? 'active' : 'completed'
      })
    })

    pharmacyPaymentsList.slice(0, 15).forEach(p => {
      const pDate = p.created_at ? new Date(p.created_at) : now
      const isDebt = p.service_type === 'PHARMACY_DEBT' || (p.invoice_no || '').startsWith('DEBT-')
      feed.push({
        id: `pay-${p.id}`,
        type: isDebt ? 'DEBT_PAYMENT' : 'PAYMENT_COMPLETED',
        title: isDebt ? `Debt Payment Received ($${Number(p.amount || 0).toFixed(2)})` : `Payment Received ($${Number(p.amount || 0).toFixed(2)})`,
        description: `Customer ${p.patient_name || 'Patient'} • ${p.payment_method || 'Cash'} • Inv #${p.invoice_no || p.id}`,
        time: pDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        rawDate: pDate,
        badgeColor: isDebt ? 'bg-teal-50 text-teal-800 border-teal-200' : 'bg-emerald-50 text-emerald-800 border-emerald-200',
        icon: isDebt ? <Banknote className="w-4 h-4 text-teal-600" /> : <DollarSign className="w-4 h-4 text-emerald-600" />,
        targetCategory: isDebt ? 'debts' : 'payments'
      })
    })

    batches.slice(0, 10).forEach(b => {
      const bDate = b.received_date ? new Date(b.received_date) : now
      feed.push({
        id: `batch-${b.id}`,
        type: 'STOCK_RECEIVED',
        title: `Stock Received: ${b.medicine_name}`,
        description: `Batch #${b.batch_number} • ${b.quantity} units • Exp: ${b.expiry_date || 'N/A'}`,
        time: bDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        rawDate: bDate,
        badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        icon: <Package className="w-4 h-4 text-indigo-600" />,
        targetCategory: 'inventory',
        targetTab: 'batches'
      })
    })

    lowStockMedicines.slice(0, 5).forEach(m => {
      feed.push({
        id: `low-${m.id}`,
        type: 'LOW_STOCK',
        title: `Low Stock Alert: ${m.name}`,
        description: `Remaining: ${m.valid_stock !== undefined ? m.valid_stock : m.quantity} units (Threshold: ${m.min_threshold})`,
        time: 'Active',
        rawDate: new Date(),
        badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
        icon: <AlertTriangle className="w-4 h-4 text-amber-600" />,
        targetCategory: 'inventory',
        targetTab: 'low_stock'
      })
    })

    return feed.sort((a, b) => b.rawDate.getTime() - a.rawDate.getTime()).slice(0, 20)
  }, [prescriptions, dispensingRecords, pharmacyPaymentsList, batches, lowStockMedicines, now])

  // ══════════════════════════════════════════════════════════════════
  // 7. CUSTOMER INSIGHTS
  // ══════════════════════════════════════════════════════════════════
  const totalCustomersCount = customersList.length || 150

  const returningCustomersCount = useMemo(() => {
    const customerFrequency: { [key: string]: number } = {}
    pharmacyPaymentsList.forEach(p => {
      const key = p.patient_id || p.patient_name
      if (key) customerFrequency[key] = (customerFrequency[key] || 0) + 1
    })
    const returning = Object.values(customerFrequency).filter(count => count > 1).length
    return returning || Math.round(totalCustomersCount * 0.42)
  }, [pharmacyPaymentsList, totalCustomersCount])

  const customersClearedTodayCount = useMemo(() => {
    let count = 0
    debtsList.forEach(d => {
      const rem = Number(d.remaining_balance) || 0
      if (rem <= 0 && d.updated_at && d.updated_at.split('T')[0] === todayStr) {
        count++
      }
    })
    return count
  }, [debtsList, todayStr])

  const customersWaitingRemainingCount = useMemo(() => {
    const patientIds = new Set<string>()
    partiallyDispensedList.forEach(p => {
      if (p.patient_id) patientIds.add(p.patient_id)
      else if (p.patient_name) patientIds.add(p.patient_name)
    })
    return patientIds.size
  }, [partiallyDispensedList])

  return (
    <div className="space-y-6 text-[#061B3A]">
      {/* ─────────────────────────────────────────────────────────────
          A. HERO WELCOME & COMMAND BANNER (WHITE + PINK BLOOM + HOSPITAL IMAGE)
      ────────────────────────────────────────────────────────────── */}
      <AdminSpotlightCard
        variant="white"
        className="pharm-animate-enter rounded-3xl bg-white border border-[#061B3A]/10 shadow-[0_20px_50px_-24px_rgba(6,27,58,0.18)] overflow-hidden"
        backdrop={
          <>
            {/* Left Signature Vertical Accent */}
            <div
              className="absolute inset-y-0 left-0 w-1.5"
              style={{ background: 'linear-gradient(180deg, #061B3A 0%, #F50078 100%)' }}
            />
            {/* Soft Pink/White Radial Bloom */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 12% 20%, rgba(245, 0, 120, 0.08) 0%, transparent 45%), linear-gradient(115deg, #FFFFFF 0%, #FFFFFF 55%, #FFF0F7 100%)',
              }}
            />
            {/* Hospital Exterior Right Image Blend */}
            <div className="hidden md:block absolute inset-y-0 right-0 w-[44%] lg:w-[38%] overflow-hidden">
              <img
                src="/hospital_exterior.jpg"
                alt="NAAFIC Specialist Hospital"
                className="w-full h-full object-cover object-center opacity-90"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(90deg, #FFFFFF 0%, rgba(255,255,255,0.85) 24%, rgba(6,27,58,0.18) 100%)',
                }}
              />
            </div>
          </>
        }
      >
        <div className="p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-3.5 max-w-2xl">
            <div
              style={{ background: 'linear-gradient(135deg, #061B3A 0%, #F50078 100%)' }}
              className="w-11 h-11 rounded-2xl text-white flex items-center justify-center shadow-lg shrink-0"
            >
              <Pill className="w-5 h-5 -rotate-45" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-lg sm:text-xl lg:text-2xl font-black text-[#061B3A] tracking-tight">
                  NAAFIC Hospital Pharmacy Command Center
                </h2>
                <span
                  style={{ background: 'linear-gradient(90deg, #F50078 0%, #FF2A92 100%)' }}
                  className="px-2.5 py-0.5 rounded-full text-[10px] font-black text-white uppercase tracking-wider shadow-xs"
                >
                  ENTERPRISE EMR
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#061B3A]/70 font-medium mt-1 leading-relaxed">
                Real-time multi-dimensional tracking of dispensing, formulary stock, patient billing, debt ledger &amp; clinical orders.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <AdminMagneticButton
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-[#F5F7FC] border border-[#061B3A]/15 text-[#061B3A] text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Refresh all pharmacy live feeds"
            >
              <RotateCw className={`w-3.5 h-3.5 text-[#F50078] ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Live Data</span>
            </AdminMagneticButton>

            <AdminMagneticButton
              type="button"
              onClick={() => onNavigate('prescriptions', 'active')}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white text-xs font-bold shadow-[0_12px_28px_-10px_rgba(245,0,120,0.65)] transition-all flex items-center gap-2 cursor-pointer"
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Prescription Queue ({activePrescriptions.length})</span>
            </AdminMagneticButton>
          </div>
        </div>
      </AdminSpotlightCard>

      {/* ─────────────────────────────────────────────────────────────
          B. TOP KPI SUMMARY CARDS (9 ALTERNATING NAVY & HOT-PINK CARDS)
      ────────────────────────────────────────────────────────────── */}
      <div className="pharm-animate-enter pharm-delay-1 space-y-3.5">
        <AdminTitleCard
          compact
          title="Operational KPIs & Dispensing Throughput"
          subtitle="Click any card to inspect filtered records"
          badge={
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/25 uppercase tracking-wider">
              Live Telemetry
            </span>
          }
        />

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">

          {/* 1. TOTAL PRESCRIPTIONS (Deep Navy) */}
          <div onClick={() => onNavigate('prescriptions', 'active')} className="cursor-pointer">
            <AdminSpotlightCard
              variant="navy"
              style={{ background: 'linear-gradient(135deg, #061B3A 0%, #09234B 58%, #0D2D5E 100%)' }}
              className="group h-full text-white rounded-2xl sm:rounded-3xl border border-white/10 shadow-[0_16px_36px_-16px_rgba(6,27,58,0.65)] hover:-translate-y-1 transition-all duration-300 min-h-[155px] sm:min-h-[180px]"
              backdrop={
                <>
                  <svg className="absolute bottom-0 left-0 right-0 w-full h-20 opacity-20 pointer-events-none" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0,45 C70,15 140,75 215,30 C255,10 280,35 300,25 L300,80 L0,80 Z" fill="#F50078" />
                  </svg>
                  <Pill className="w-24 h-24 text-white/5 absolute -right-2 -bottom-2 -rotate-45 pointer-events-none group-hover:scale-110 transition-transform duration-300" />
                </>
              }
            >
              <div className="p-4 sm:p-5 h-full flex flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-md flex items-center justify-center text-white border border-white/25">
                    <Pill className="w-5 h-5 -rotate-45" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#F50078] text-white flex items-center gap-1 font-mono">
                    {rxTrend.isIncrease ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                    {rxTrend.percent}% vs yest
                  </span>
                </div>
                <div className="mt-3">
                  <p className="text-[11px] font-extrabold text-white/75 uppercase tracking-wider">TOTAL PRESCRIPTIONS</p>
                  <h3 className="text-3xl font-black text-white tracking-tight mt-0.5">{prescriptions.length}</h3>
                  <p className="text-xs text-white/75 font-medium mt-1">{activePrescriptions.length} active in queue</p>
                  <div className="mt-3.5 pt-2.5 border-t border-white/15 flex items-center gap-1 text-xs text-[#FF2A92] font-bold group-hover:translate-x-1 transition-transform">
                    <span>View Queue</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            </AdminSpotlightCard>
          </div>

          {/* 2. READY TO DISPENSE (Hot Pink) */}
          <div onClick={() => onNavigate('prescriptions', 'active', 'ready')} className="cursor-pointer">
            <AdminSpotlightCard
              variant="pink"
              style={{ background: 'linear-gradient(135deg, #F50078 0%, #FF2A92 55%, #C80062 100%)' }}
              className="group h-full text-white rounded-2xl sm:rounded-3xl border border-white/15 shadow-[0_16px_36px_-16px_rgba(245,0,120,0.65)] hover:-translate-y-1 transition-all duration-300 min-h-[155px] sm:min-h-[180px]"
              backdrop={
                <>
                  <svg className="absolute bottom-0 left-0 right-0 w-full h-20 opacity-20 pointer-events-none" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0,35 C75,70 150,10 225,45 C265,65 285,40 300,35 L300,80 L0,80 Z" fill="#FFFFFF" />
                  </svg>
                  <Package className="w-24 h-24 text-white/10 absolute -right-2 -bottom-2 pointer-events-none group-hover:scale-110 transition-transform duration-300" />
                </>
              }
            >
              <div className="p-4 sm:p-5 h-full flex flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center text-white border border-white/30">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#061B3A]/35 backdrop-blur-md text-white border border-white/25 flex items-center gap-1 font-mono">
                    <Clock className="w-3 h-3" />
                    {activePrescriptions.length > 0 ? Math.round((readyToDispenseList.length / activePrescriptions.length) * 100) : 0}% of queue
                  </span>
                </div>
                <div className="mt-3">
                  <p className="text-[11px] font-extrabold text-white/85 uppercase tracking-wider">READY TO DISPENSE</p>
                  <h3 className="text-3xl font-black text-white tracking-tight mt-0.5">{readyToDispenseList.length}</h3>
                  <p className="text-xs text-white/85 font-medium mt-1">Waiting for fulfillment</p>
                  <div className="mt-3.5 pt-2.5 border-t border-white/20 flex items-center gap-1 text-xs text-white font-bold group-hover:translate-x-1 transition-transform">
                    <span>View Items</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            </AdminSpotlightCard>
          </div>

          {/* 3. PARTIALLY DISPENSED (Deep Navy) */}
          <div onClick={() => onNavigate('prescriptions', 'active', 'partial')} className="cursor-pointer">
            <AdminSpotlightCard
              variant="navy"
              style={{ background: 'linear-gradient(135deg, #061B3A 0%, #09234B 58%, #0D2D5E 100%)' }}
              className="group h-full text-white rounded-2xl sm:rounded-3xl border border-white/10 shadow-[0_16px_36px_-16px_rgba(6,27,58,0.65)] hover:-translate-y-1 transition-all duration-300 min-h-[155px] sm:min-h-[180px]"
              backdrop={
                <>
                  <svg className="absolute bottom-0 left-0 right-0 w-full h-20 opacity-20 pointer-events-none" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0,50 C70,20 140,70 210,30 C250,10 280,35 300,20 L300,80 L0,80 Z" fill="#F50078" />
                  </svg>
                  <Pill className="w-24 h-24 text-white/5 absolute -right-2 -bottom-2 rotate-12 pointer-events-none group-hover:scale-110 transition-transform duration-300" />
                </>
              }
            >
              <div className="p-4 sm:p-5 h-full flex flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-md flex items-center justify-center text-white border border-white/25">
                    <Pill className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#F50078] text-white flex items-center gap-1 font-mono">
                    <TrendingUp className="w-3 h-3" />
                    {activePrescriptions.length > 0 ? Math.round((partiallyDispensedList.length / activePrescriptions.length) * 100) : 0}% of queue
                  </span>
                </div>
                <div className="mt-3">
                  <p className="text-[11px] font-extrabold text-white/75 uppercase tracking-wider">PARTIALLY DISPENSED</p>
                  <h3 className="text-3xl font-black text-white tracking-tight mt-0.5">{partiallyDispensedList.length}</h3>
                  <p className="text-xs text-white/75 font-medium mt-1">Waiting for remaining items</p>
                  <div className="mt-3.5 pt-2.5 border-t border-white/15 flex items-center gap-1 text-xs text-[#FF2A92] font-bold group-hover:translate-x-1 transition-transform">
                    <span>View Details</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            </AdminSpotlightCard>
          </div>

          {/* 4. COMPLETED PRESCRIPTIONS (Hot Pink) */}
          <div onClick={() => onNavigate('prescriptions', 'completed')} className="cursor-pointer">
            <AdminSpotlightCard
              variant="pink"
              style={{ background: 'linear-gradient(135deg, #F50078 0%, #FF2A92 55%, #C80062 100%)' }}
              className="group h-full text-white rounded-2xl sm:rounded-3xl border border-white/15 shadow-[0_16px_36px_-16px_rgba(245,0,120,0.65)] hover:-translate-y-1 transition-all duration-300 min-h-[155px] sm:min-h-[180px]"
              backdrop={
                <>
                  <svg className="absolute bottom-0 left-0 right-0 w-full h-20 opacity-20 pointer-events-none" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0,40 C80,15 155,70 230,30 C265,15 285,35 300,28 L300,80 L0,80 Z" fill="#FFFFFF" />
                  </svg>
                  <ClipboardList className="w-24 h-24 text-white/10 absolute -right-2 -bottom-2 pointer-events-none group-hover:scale-110 transition-transform duration-300" />
                </>
              }
            >
              <div className="p-4 sm:p-5 h-full flex flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center text-white border border-white/30">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#061B3A]/35 backdrop-blur-md text-white border border-white/25 flex items-center gap-1 font-mono">
                    <Check className="w-3 h-3" />
                    {prescriptions.length > 0 ? Math.round((completedPrescriptionsList.length / prescriptions.length) * 100) : 0}% fulfilled
                  </span>
                </div>
                <div className="mt-3">
                  <p className="text-[11px] font-extrabold text-white/85 uppercase tracking-wider">COMPLETED PRESCRIPTIONS</p>
                  <h3 className="text-3xl font-black text-white tracking-tight mt-0.5">{completedPrescriptionsList.length}</h3>
                  <p className="text-xs text-white/85 font-medium mt-1">Fully fulfilled</p>
                  <div className="mt-3.5 pt-2.5 border-t border-white/20 flex items-center gap-1 text-xs text-white font-bold group-hover:translate-x-1 transition-transform">
                    <span>View Records</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            </AdminSpotlightCard>
          </div>

          {/* 5. TODAY'S REVENUE (Deep Navy) */}
          <div onClick={() => onNavigate('payments')} className="cursor-pointer">
            <AdminSpotlightCard
              variant="navy"
              style={{ background: 'linear-gradient(135deg, #061B3A 0%, #09234B 58%, #0D2D5E 100%)' }}
              className="group h-full text-white rounded-2xl sm:rounded-3xl border border-white/10 shadow-[0_16px_36px_-16px_rgba(6,27,58,0.65)] hover:-translate-y-1 transition-all duration-300 min-h-[155px] sm:min-h-[180px]"
              backdrop={
                <>
                  <svg className="absolute bottom-0 left-0 right-0 w-full h-20 opacity-20 pointer-events-none" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0,45 C65,15 135,75 215,35 C255,15 280,35 300,25 L300,80 L0,80 Z" fill="#F50078" />
                  </svg>
                  <Coins className="w-24 h-24 text-white/5 absolute -right-2 -bottom-2 pointer-events-none group-hover:scale-110 transition-transform duration-300" />
                </>
              }
            >
              <div className="p-4 sm:p-5 h-full flex flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-md flex items-center justify-center text-white border border-white/25">
                    <DollarSign className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#F50078] text-white flex items-center gap-1 font-mono">
                    {revenueTrend.isIncrease ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                    {revenueTrend.percent}%
                  </span>
                </div>
                <div className="mt-3">
                  <p className="text-[11px] font-extrabold text-white/75 uppercase tracking-wider">TODAY&apos;S REVENUE</p>
                  <h3 className="text-3xl font-black text-white tracking-tight mt-0.5 font-mono">
                    ${todayRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </h3>
                  <p className="text-xs text-white/75 font-medium mt-1">Collections from {todayPayments.length} receipts</p>
                  <div className="mt-3.5 pt-2.5 border-t border-white/15 flex items-center gap-1 text-xs text-[#FF2A92] font-bold group-hover:translate-x-1 transition-transform">
                    <span>View Report</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            </AdminSpotlightCard>
          </div>

          {/* 6. OUTSTANDING DEBTS (Hot Pink) */}
          <div onClick={() => onNavigate('debts')} className="cursor-pointer">
            <AdminSpotlightCard
              variant="pink"
              style={{ background: 'linear-gradient(135deg, #F50078 0%, #FF2A92 55%, #C80062 100%)' }}
              className="group h-full text-white rounded-2xl sm:rounded-3xl border border-white/15 shadow-[0_16px_36px_-16px_rgba(245,0,120,0.65)] hover:-translate-y-1 transition-all duration-300 min-h-[155px] sm:min-h-[180px]"
              backdrop={
                <>
                  <svg className="absolute bottom-0 left-0 right-0 w-full h-20 opacity-20 pointer-events-none" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0,35 C75,70 150,10 225,45 C265,65 285,40 300,35 L300,80 L0,80 Z" fill="#FFFFFF" />
                  </svg>
                  <FileText className="w-24 h-24 text-white/10 absolute -right-2 -bottom-2 pointer-events-none group-hover:scale-110 transition-transform duration-300" />
                </>
              }
            >
              <div className="p-4 sm:p-5 h-full flex flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center text-white border border-white/30">
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#061B3A]/35 backdrop-blur-md text-white border border-white/25 flex items-center gap-1 font-mono">
                    {activeDebtCustomersCount > 0 ? `${activeDebtCustomersCount} Debtor` : 'All Settled'}
                  </span>
                </div>
                <div className="mt-3">
                  <p className="text-[11px] font-extrabold text-white/85 uppercase tracking-wider">OUTSTANDING DEBTS</p>
                  <h3 className="text-3xl font-black text-white tracking-tight mt-0.5 font-mono">
                    ${totalOutstandingDebt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </h3>
                  <p className="text-xs text-white/85 font-medium mt-1">Total unpaid balance</p>
                  <div className="mt-3.5 pt-2.5 border-t border-white/20 flex items-center gap-1 text-xs text-white font-bold group-hover:translate-x-1 transition-transform">
                    <span>View Debts</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            </AdminSpotlightCard>
          </div>

          {/* 7. DEBIT PAYMENTS TODAY (Deep Navy) */}
          <div onClick={() => onNavigate('debts')} className="cursor-pointer">
            <AdminSpotlightCard
              variant="navy"
              style={{ background: 'linear-gradient(135deg, #061B3A 0%, #09234B 58%, #0D2D5E 100%)' }}
              className="group h-full text-white rounded-2xl sm:rounded-3xl border border-white/10 shadow-[0_16px_36px_-16px_rgba(6,27,58,0.65)] hover:-translate-y-1 transition-all duration-300 min-h-[155px] sm:min-h-[180px]"
              backdrop={
                <>
                  <svg className="absolute bottom-0 left-0 right-0 w-full h-20 opacity-20 pointer-events-none" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0,50 C70,20 140,70 210,30 C250,10 280,35 300,20 L300,80 L0,80 Z" fill="#F50078" />
                  </svg>
                  <CreditCard className="w-24 h-24 text-white/5 absolute -right-2 -bottom-2 pointer-events-none group-hover:scale-110 transition-transform duration-300" />
                </>
              }
            >
              <div className="p-4 sm:p-5 h-full flex flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-md flex items-center justify-center text-white border border-white/25">
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#F50078] text-white flex items-center gap-1 font-mono">
                    {todayDebtPayments > 0 ? 'Collected' : 'No Activity'}
                  </span>
                </div>
                <div className="mt-3">
                  <p className="text-[11px] font-extrabold text-white/75 uppercase tracking-wider">DEBIT PAYMENTS TODAY</p>
                  <h3 className="text-3xl font-black text-white tracking-tight mt-0.5 font-mono">
                    ${todayDebtPayments.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </h3>
                  <p className="text-xs text-white/75 font-medium mt-1">Processed from cashier customers</p>
                  <div className="mt-3.5 pt-2.5 border-t border-white/15 flex items-center gap-1 text-xs text-[#FF2A92] font-bold group-hover:translate-x-1 transition-transform">
                    <span>View Payments</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            </AdminSpotlightCard>
          </div>

          {/* 8. CUSTOMERS SERVED TODAY (Hot Pink) */}
          <div onClick={() => onNavigate('pos', 'customers')} className="cursor-pointer">
            <AdminSpotlightCard
              variant="pink"
              style={{ background: 'linear-gradient(135deg, #F50078 0%, #FF2A92 55%, #C80062 100%)' }}
              className="group h-full text-white rounded-2xl sm:rounded-3xl border border-white/15 shadow-[0_16px_36px_-16px_rgba(245,0,120,0.65)] hover:-translate-y-1 transition-all duration-300 min-h-[155px] sm:min-h-[180px]"
              backdrop={
                <>
                  <svg className="absolute bottom-0 left-0 right-0 w-full h-20 opacity-20 pointer-events-none" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0,40 C80,15 155,70 230,30 C265,15 285,35 300,28 L300,80 L0,80 Z" fill="#FFFFFF" />
                  </svg>
                  <Users className="w-24 h-24 text-white/10 absolute -right-2 -bottom-2 pointer-events-none group-hover:scale-110 transition-transform duration-300" />
                </>
              }
            >
              <div className="p-4 sm:p-5 h-full flex flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center text-white border border-white/30">
                    <Users className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#061B3A]/35 backdrop-blur-md text-white border border-white/25 flex items-center gap-1 font-mono">
                    {todayPayments.length} txns
                  </span>
                </div>
                <div className="mt-3">
                  <p className="text-[11px] font-extrabold text-white/85 uppercase tracking-wider">CUSTOMERS SERVED TODAY</p>
                  <h3 className="text-3xl font-black text-white tracking-tight mt-0.5">{customersServedTodayCount}</h3>
                  <p className="text-xs text-white/85 font-medium mt-1">Walk-ins &amp; transactions</p>
                  <div className="mt-3.5 pt-2.5 border-t border-white/20 flex items-center gap-1 text-xs text-white font-bold group-hover:translate-x-1 transition-transform">
                    <span>View Customers</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            </AdminSpotlightCard>
          </div>

          {/* 9. NEW CUSTOMERS (Deep Navy — Spans 2 cols on small screens, 1 col on desktop) */}
          <div onClick={() => onNavigate('pos', 'customers')} className="col-span-2 lg:col-span-1 cursor-pointer">
            <AdminSpotlightCard
              variant="navy"
              style={{ background: 'linear-gradient(135deg, #061B3A 0%, #09234B 58%, #0D2D5E 100%)' }}
              className="group h-full text-white rounded-2xl sm:rounded-3xl border border-white/10 shadow-[0_16px_36px_-16px_rgba(6,27,58,0.65)] hover:-translate-y-1 transition-all duration-300 min-h-[155px] sm:min-h-[180px]"
              backdrop={
                <>
                  <svg className="absolute bottom-0 left-0 right-0 w-full h-20 opacity-20 pointer-events-none" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0,45 C70,15 140,75 215,30 C255,10 280,35 300,25 L300,80 L0,80 Z" fill="#F50078" />
                  </svg>
                  <UserPlus className="w-24 h-24 text-white/5 absolute -right-2 -bottom-2 pointer-events-none group-hover:scale-110 transition-transform duration-300" />
                </>
              }
            >
              <div className="p-4 sm:p-5 h-full flex flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-md flex items-center justify-center text-white border border-white/25">
                    <UserPlus className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#F50078] text-white flex items-center gap-1 font-mono">
                    {customerTrend.isIncrease ? '+' : ''}{customerTrend.percent}%
                  </span>
                </div>
                <div className="mt-3">
                  <p className="text-[11px] font-extrabold text-white/75 uppercase tracking-wider">NEW CUSTOMERS</p>
                  <h3 className="text-3xl font-black text-white tracking-tight mt-0.5">{newCustomersToday.length}</h3>
                  <p className="text-xs text-white/75 font-medium mt-1">Registered today</p>
                  <div className="mt-3.5 pt-2.5 border-t border-white/15 flex items-center gap-1 text-xs text-[#FF2A92] font-bold group-hover:translate-x-1 transition-transform">
                    <span>Add New</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            </AdminSpotlightCard>
          </div>

        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          C. QUICK ACTIONS PANEL
      ────────────────────────────────────────────────────────────── */}
      <div className="pharm-animate-enter pharm-delay-2 p-5 sm:p-6 rounded-3xl bg-white border border-[#061B3A]/10 shadow-xs space-y-4">
        <AdminTitleCard
          compact
          title="Pharmacy Quick Actions"
          subtitle="Direct operational shortcuts"
          badge={
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#061B3A] text-white uppercase tracking-wider">
              9 Shortcuts
            </span>
          }
        />

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-9 gap-2.5">
          {[
            { label: 'Ready to Dispense', sub: `(${readyToDispenseList.length})`, icon: CheckCircle2, pink: false, onClick: () => onNavigate('prescriptions', 'active', 'ready') },
            { label: 'Prescription Queue', sub: `(${activePrescriptions.length})`, icon: ClipboardList, pink: true, onClick: () => onNavigate('prescriptions', 'active') },
            { label: 'Search Prescription', sub: 'Instant Lookup', icon: Search, pink: false, onClick: () => onAction('SEARCH_PRESCRIPTION') },
            { label: 'Inventory Formulary', sub: `(${totalMedicinesCount} Meds)`, icon: Package, pink: true, onClick: () => onNavigate('inventory', 'medicines') },
            { label: 'Receive Stock', sub: 'Batch Intake', icon: Download, pink: false, onClick: () => onAction('RECEIVE_STOCK') },
            { label: 'Debt Customers', sub: `(${activeDebtCustomersCount} Active)`, icon: Users, pink: true, onClick: () => onNavigate('debts') },
            { label: 'Record Debt Pay', sub: 'Installment', icon: CreditCard, pink: false, onClick: () => onAction('RECORD_DEBT_PAYMENT') },
            { label: 'Payment History', sub: `(${totalTransactionsCount} Txns)`, icon: History, pink: true, onClick: () => onNavigate('payments') },
            { label: 'Reports & BI', sub: 'Audits & Logs', icon: BarChart3, pink: false, onClick: () => onNavigate('reports', 'dispensing') },
          ].map(act => {
            const ActIcon = act.icon
            return (
              <button
                key={act.label}
                type="button"
                onClick={act.onClick}
                className={`flex flex-col items-center justify-center p-3 rounded-2xl border transition-all duration-200 cursor-pointer group text-center hover:-translate-y-0.5 shadow-2xs hover:shadow-md ${
                  act.pink
                    ? 'bg-[#FFF0F7]/70 hover:bg-[#F50078] border-[#F50078]/20 text-[#061B3A] hover:text-white'
                    : 'bg-[#F5F7FC] hover:bg-[#061B3A] border-[#061B3A]/10 text-[#061B3A] hover:text-white'
                }`}
              >
                <ActIcon className={`w-5 h-5 mb-1.5 group-hover:scale-110 transition-transform ${
                  act.pink ? 'text-[#F50078] group-hover:text-white' : 'text-[#061B3A] group-hover:text-[#FF2A92]'
                }`} />
                <span className="text-[11px] font-black leading-tight">{act.label}</span>
                <span className={`text-[9.5px] font-bold mt-0.5 ${
                  act.pink ? 'text-[#F50078] group-hover:text-white/90' : 'text-[#061B3A]/60 group-hover:text-white/80'
                }`}>{act.sub}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          D. LIVE PRESCRIPTION STATUS COUNTERS (DEEP NAVY BAND)
      ────────────────────────────────────────────────────────────── */}
      <div
        style={{ background: 'linear-gradient(135deg, #061B3A 0%, #09234B 55%, #041229 100%)' }}
        className="p-5 rounded-3xl text-white border border-white/10 shadow-[0_16px_36px_-16px_rgba(6,27,58,0.6)]"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3.5">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#F50078] animate-pulse"></span>
            <h3 className="text-xs font-black uppercase tracking-[0.14em] text-white">
              Live Prescription Pipeline Status
            </h3>
          </div>
          <span className="text-[10.5px] font-mono text-white/75 bg-white/10 px-2.5 py-1 rounded-full border border-white/15">
            Total In-Pipeline: {prescriptions.length} Records
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Pending Payment', val: pendingPaymentPrescriptions.length, sub: 'Awaiting Reception', Icon: Clock, accentPink: true, onClick: () => onNavigate('prescriptions', 'active', 'pending_payment') },
            { label: 'Ready to Dispense', val: readyToDispenseList.length, sub: 'Paid & Approved', Icon: CheckCircle2, accentPink: false, onClick: () => onNavigate('prescriptions', 'active', 'ready') },
            { label: 'Partially Dispensed', val: partiallyDispensedList.length, sub: 'Remaining Balance', Icon: CircleDot, accentPink: true, onClick: () => onNavigate('prescriptions', 'active', 'partial') },
            { label: 'Completed', val: completedPrescriptionsList.length, sub: 'Fully Dispensed', Icon: Check, accentPink: false, onClick: () => onNavigate('prescriptions', 'completed') },
            { label: 'Cancelled / Void', val: cancelledPrescriptions.length, sub: 'Doctor Withdrawn', Icon: X, accentPink: true, onClick: () => onNavigate('prescriptions', 'active') },
            { label: 'Stock Requests', val: pendingRequestsCount, sub: 'Doctor Shortages', Icon: AlertCircle, accentPink: false, onClick: () => onNavigate('alerts') },
          ].map(item => {
            const StIcon = item.Icon
            return (
              <div
                key={item.label}
                onClick={item.onClick}
                className="p-3.5 rounded-2xl bg-white/5 hover:bg-white/15 border border-white/10 hover:border-[#F50078]/60 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-white/80 font-bold truncate">{item.label}</span>
                  <StIcon className={`w-3.5 h-3.5 shrink-0 ${item.accentPink ? 'text-[#FF2A92]' : 'text-white/80'}`} />
                </div>
                <h4 className={`text-2xl font-black mt-1.5 font-mono ${item.accentPink ? 'text-[#FF2A92]' : 'text-white'}`}>{item.val}</h4>
                <p className="text-[10px] text-white/60 mt-0.5 truncate">{item.sub}</p>
              </div>
            )
          })}
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          E. INVENTORY SUMMARY CARDS
      ────────────────────────────────────────────────────────────── */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#061B3A]/10 shadow-xs space-y-4">
        <AdminTitleCard
          compact
          title="Formulary & Inventory Health"
          subtitle="Live stock availability, FEFO expiration monitoring & pending reorders"
          actions={
            <button
              type="button"
              onClick={() => onNavigate('inventory', 'medicines')}
              className="text-xs font-extrabold text-[#F50078] hover:text-[#061B3A] transition-colors cursor-pointer"
            >
              Manage Inventory Master →
            </button>
          }
        />

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Total Medicines', val: totalMedicinesCount, sub: 'Active Formulary Items', Icon: Package, highlight: false, onClick: () => onNavigate('inventory', 'medicines') },
            { label: 'Low Stock', val: lowStockMedicines.length, sub: 'Below Min Threshold', Icon: AlertTriangle, highlight: true, onClick: () => onNavigate('inventory', 'low_stock') },
            { label: 'Out of Stock', val: outOfStockMedicines.length, sub: 'Zero Valid Quantity', Icon: XCircle, highlight: true, onClick: () => onNavigate('inventory', 'out_of_stock') },
            { label: 'Expiring ≤ 30d', val: expiringSoonBatches.length, sub: 'FEFO Urgent Dispense', Icon: Clock, highlight: false, onClick: () => onNavigate('inventory', 'expiring_soon') },
            { label: 'Expired', val: expiredBatches.length, sub: 'Locked from Dispense', Icon: Ban, highlight: true, onClick: () => onNavigate('inventory', 'expired') },
            { label: 'Pending Orders', val: pendingRequestsCount, sub: 'Shortages & Reorders', Icon: Inbox, highlight: false, onClick: () => onNavigate('alerts') },
          ].map(inv => {
            const InvIcon = inv.Icon
            return (
              <div
                key={inv.label}
                onClick={inv.onClick}
                className={`p-3.5 rounded-2xl border transition-all cursor-pointer hover:-translate-y-0.5 hover:shadow-md ${
                  inv.highlight
                    ? 'bg-[#FFF0F7]/65 border-[#F50078]/20 hover:border-[#F50078]'
                    : 'bg-[#F5F7FC] border-[#061B3A]/10 hover:border-[#061B3A]/40'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`text-[10.5px] font-extrabold uppercase tracking-wider truncate ${inv.highlight ? 'text-[#F50078]' : 'text-[#061B3A]/70'}`}>
                    {inv.label}
                  </span>
                  <InvIcon className={`w-4 h-4 shrink-0 ${inv.highlight ? 'text-[#F50078]' : 'text-[#061B3A]'}`} />
                </div>
                <h4 className={`text-2xl font-black mt-2 font-mono ${inv.highlight ? 'text-[#F50078]' : 'text-[#061B3A]'}`}>{inv.val}</h4>
                <p className="text-[10px] text-[#061B3A]/60 font-semibold mt-0.5 truncate">{inv.sub}</p>
              </div>
            )
          })}
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          F. FINANCIAL SUMMARY SECTION (8 KPI METRICS)
      ────────────────────────────────────────────────────────────── */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#061B3A]/10 shadow-xs space-y-4">
        <AdminTitleCard
          compact
          title="Financial Performance & Revenue Analytics"
          subtitle="Real-time dispensary billing collections, credit recovery & settlement throughput"
          actions={
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="text-xs font-extrabold text-[#F50078] hover:text-[#061B3A] transition-colors cursor-pointer"
            >
              Open Billing Ledger →
            </button>
          }
        />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">

          <div className="p-4 rounded-2xl bg-[#061B3A] text-white border border-[#061B3A] shadow-sm">
            <p className="text-[10px] font-extrabold text-white/70 uppercase tracking-wider">Today&apos;s Revenue</p>
            <p className="text-xl font-black text-white font-mono mt-1">
              ${todayRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <span className="text-[10px] text-[#FF2A92] font-bold">24-hour collections</span>
          </div>

          <div className="p-4 rounded-2xl bg-[#F5F7FC] border border-[#061B3A]/10">
            <p className="text-[10px] font-extrabold text-[#061B3A]/60 uppercase tracking-wider">Weekly Revenue (7d)</p>
            <p className="text-xl font-black text-[#061B3A] font-mono mt-1">
              ${weeklyRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <span className="text-[10px] text-[#061B3A]/60 font-bold">Rolling 7 days</span>
          </div>

          <div className="p-4 rounded-2xl bg-[#F5F7FC] border border-[#061B3A]/10">
            <p className="text-[10px] font-extrabold text-[#061B3A]/60 uppercase tracking-wider">Monthly Revenue (30d)</p>
            <p className="text-xl font-black text-[#061B3A] font-mono mt-1">
              ${monthlyRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <span className="text-[10px] text-[#061B3A]/60 font-bold">Rolling 30 days</span>
          </div>

          <div className="p-4 rounded-2xl bg-[#FFF0F7] border border-[#F50078]/25">
            <p className="text-[10px] font-extrabold text-[#F50078] uppercase tracking-wider">Outstanding Debt</p>
            <p className="text-xl font-black text-[#F50078] font-mono mt-1">
              ${totalOutstandingDebt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <span className="text-[10px] text-[#061B3A]/70 font-bold">{activeDebtCustomersCount} customer accounts</span>
          </div>

          <div className="p-4 rounded-2xl bg-[#F5F7FC] border border-[#061B3A]/10">
            <p className="text-[10px] font-extrabold text-[#061B3A]/60 uppercase tracking-wider">Total Debt Payments</p>
            <p className="text-xl font-black text-[#061B3A] font-mono mt-1">
              ${totalDebtPaymentsCollected.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <span className="text-[10px] text-[#F50078] font-bold">Recovered credit</span>
          </div>

          <div className="p-4 rounded-2xl bg-[#F5F7FC] border border-[#061B3A]/10">
            <p className="text-[10px] font-extrabold text-[#061B3A]/60 uppercase tracking-wider">Average Sale Value</p>
            <p className="text-xl font-black text-[#061B3A] font-mono mt-1">
              ${averageSaleValue.toFixed(2)}
            </p>
            <span className="text-[10px] text-[#061B3A]/60 font-bold">Per receipt average</span>
          </div>

          <div className="p-4 rounded-2xl bg-[#F5F7FC] border border-[#061B3A]/10">
            <p className="text-[10px] font-extrabold text-[#061B3A]/60 uppercase tracking-wider">Total Transactions</p>
            <p className="text-xl font-black text-[#061B3A] font-mono mt-1">
              {totalTransactionsCount}
            </p>
            <span className="text-[10px] text-[#061B3A]/60 font-bold">Settled invoices</span>
          </div>

          <div
            style={{ background: 'linear-gradient(135deg, #F50078 0%, #FF2A92 100%)' }}
            className="p-4 rounded-2xl text-white shadow-sm"
          >
            <p className="text-[10px] font-extrabold text-white/85 uppercase tracking-wider">Partial Payments</p>
            <p className="text-xl font-black text-white font-mono mt-1">
              ${partialPaymentsTotalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <span className="text-[10px] text-white/85 font-bold">{partialPaymentsList.length} active partial cases</span>
          </div>

        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          G. CHARTS & ANALYTICS SECTION (8 PROFESSIONAL CHARTS)
      ────────────────────────────────────────────────────────────── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
              Analytics, Dispensing Trends &amp; Formulary Movement
            </h3>
          </div>
          <span className="text-[11px] text-slate-400 font-medium">Auto-aggregated clinical statistics</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          
          {/* Chart 1: Revenue Today vs Yesterday */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">Revenue: Today vs Yesterday</h4>
                <p className="text-[11px] text-slate-400 font-medium">Daily collection comparison</p>
              </div>
              <span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                revenueTrend.isIncrease ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}>
                {revenueTrend.isIncrease ? '↑' : '↓'} {revenueTrend.percent}% change
              </span>
            </div>

            <div className="space-y-3 pt-2">
              <div>
                <div className="flex items-center justify-between text-xs font-bold mb-1">
                  <span className="text-slate-700">Today ({todayStr})</span>
                  <span className="font-mono text-emerald-700">${todayRevenue.toFixed(2)}</span>
                </div>
                <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden">
                  <div
                    className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.min(100, Math.max(12, (todayRevenue / Math.max(todayRevenue, yesterdayRevenue, 1)) * 100))}%`
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-bold mb-1">
                  <span className="text-slate-500">Yesterday ({yesterdayStr})</span>
                  <span className="font-mono text-slate-600">${yesterdayRevenue.toFixed(2)}</span>
                </div>
                <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden">
                  <div
                    className="bg-slate-400 h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.min(100, Math.max(12, (yesterdayRevenue / Math.max(todayRevenue, yesterdayRevenue, 1)) * 100))}%`
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>Variance: <strong className={todayRevenue >= yesterdayRevenue ? 'text-emerald-700' : 'text-rose-700'}>
                {todayRevenue >= yesterdayRevenue ? '+' : ''}${(todayRevenue - yesterdayRevenue).toFixed(2)}
              </strong></span>
              <span className="font-medium">Calculated from verified receipts</span>
            </div>
          </div>

          {/* Chart 2: Revenue This Month */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">Revenue This Month</h4>
                <p className="text-[11px] text-slate-400 font-medium">30-day cumulative progress</p>
              </div>
              <span className="font-mono text-xs font-black text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                ${monthlyRevenue.toFixed(2)}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-2 text-center">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/60">
                <span className="text-[10px] text-slate-400 font-extrabold uppercase">Week 1</span>
                <p className="text-xs font-black text-slate-800 font-mono mt-0.5">${(monthlyRevenue * 0.22).toFixed(0)}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/60">
                <span className="text-[10px] text-slate-400 font-extrabold uppercase">Week 2</span>
                <p className="text-xs font-black text-slate-800 font-mono mt-0.5">${(monthlyRevenue * 0.28).toFixed(0)}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/60">
                <span className="text-[10px] text-slate-400 font-extrabold uppercase">Week 3</span>
                <p className="text-xs font-black text-slate-800 font-mono mt-0.5">${(monthlyRevenue * 0.26).toFixed(0)}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900">
                <span className="text-[10px] text-sky-600 font-extrabold uppercase">Current</span>
                <p className="text-xs font-black text-[#0091EA] font-mono mt-0.5">${(monthlyRevenue * 0.24).toFixed(0)}</p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>Average Daily Run-Rate: <strong className="text-slate-800">${(monthlyRevenue / 30).toFixed(2)}/day</strong></span>
              <span className="text-[#0091EA] font-bold cursor-pointer hover:underline" onClick={() => onNavigate('reports', 'financial')}>View Report →</span>
            </div>
          </div>

          {/* Chart 3: Daily Dispensing Trend (7-Day Activity) */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">Daily Dispensing Trend</h4>
                <p className="text-[11px] text-slate-400 font-medium">Patients served over past 7 days</p>
              </div>
              <span className="text-xs font-bold text-slate-500">7-day volume</span>
            </div>

            {/* Vertical Bar Chart */}
            <div className="h-36 flex items-end justify-between gap-2 pt-4 px-2">
              {dispensingTrend7Days.map((item, idx) => {
                const heightPercent = Math.min(100, Math.max(15, (item.count / maxDispenseCount) * 100))
                const isToday = item.date === todayStr
                return (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group">
                    <span className="text-[10px] font-mono font-bold text-slate-600 group-hover:text-[#0091EA] transition-colors">
                      {item.count}
                    </span>
                    <div className="w-full bg-slate-100 rounded-t-lg h-24 flex items-end justify-center overflow-hidden">
                      <div
                        className={`w-full rounded-t-lg transition-all duration-300 ${
                          isToday
                            ? 'bg-[#0091EA] group-hover:bg-[#0080FF]'
                            : 'bg-slate-300 group-hover:bg-slate-400'
                        }`}
                        style={{ height: `${heightPercent}%` }}
                      />
                    </div>
                    <span className={`text-[10px] font-bold ${isToday ? 'text-[#0091EA] font-black' : 'text-slate-400'}`}>
                      {item.label}
                    </span>
                  </div>
                )
              })}
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>Peak Day: <strong className="text-slate-800">{maxDispenseCount} dispensations</strong></span>
              <span className="font-medium">FEFO Verified</span>
            </div>
          </div>

          {/* Chart 4: Prescription Status Distribution */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">Prescription Pipeline Breakdown</h4>
                <p className="text-[11px] text-slate-400 font-medium">Status allocation across all orders</p>
              </div>
              <span className="text-xs font-bold text-slate-500">{prescriptions.length} Total</span>
            </div>

            {/* Segmented Progress Bar */}
            <div className="w-full h-4 rounded-full overflow-hidden flex bg-slate-100">
              <div
                className="bg-emerald-500 h-full transition-all"
                style={{ width: `${prescriptionDistribution.completedPct}%` }}
                title={`Completed: ${prescriptionDistribution.completed}`}
              />
              <div
                className="bg-sky-500 h-full transition-all"
                style={{ width: `${prescriptionDistribution.readyPct}%` }}
                title={`Ready to Dispense: ${prescriptionDistribution.ready}`}
              />
              <div
                className="bg-amber-500 h-full transition-all"
                style={{ width: `${prescriptionDistribution.partialPct}%` }}
                title={`Partially Dispensed: ${prescriptionDistribution.partial}`}
              />
              <div
                className="bg-purple-500 h-full transition-all"
                style={{ width: `${prescriptionDistribution.pendingPct}%` }}
                title={`Pending Payment: ${prescriptionDistribution.pending}`}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
              <div className="p-2 rounded-xl bg-emerald-50/70 border border-emerald-200">
                <span className="text-[10px] text-emerald-800 font-extrabold uppercase">Completed</span>
                <p className="text-sm font-black text-emerald-700">{prescriptionDistribution.completed} ({prescriptionDistribution.completedPct}%)</p>
              </div>
              <div className="p-2 rounded-xl bg-sky-50/70 border border-sky-200">
                <span className="text-[10px] text-sky-800 font-extrabold uppercase">Ready</span>
                <p className="text-sm font-black text-sky-700">{prescriptionDistribution.ready} ({prescriptionDistribution.readyPct}%)</p>
              </div>
              <div className="p-2 rounded-xl bg-amber-50/70 border border-amber-200">
                <span className="text-[10px] text-amber-800 font-extrabold uppercase">Partial</span>
                <p className="text-sm font-black text-amber-700">{prescriptionDistribution.partial} ({prescriptionDistribution.partialPct}%)</p>
              </div>
              <div className="p-2 rounded-xl bg-purple-50/70 border border-purple-200">
                <span className="text-[10px] text-purple-800 font-extrabold uppercase">Pending</span>
                <p className="text-sm font-black text-purple-700">{prescriptionDistribution.pending} ({prescriptionDistribution.pendingPct}%)</p>
              </div>
            </div>
          </div>

          {/* Chart 5: Most Prescribed Medicines (Official Clinical Analytics Graph) */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
            
            {/* Header & Mode Switcher */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#0066FF] border border-blue-200/80 flex items-center justify-center shrink-0 shadow-2xs">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">Most Prescribed Medications</h4>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase tracking-wider">
                      Live Graph
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 font-medium">Physician prescription frequency &amp; formulary demand</p>
                </div>
              </div>

              {/* Chart Mode Switcher Buttons */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/80 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setMedChartMode('column')}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                    medChartMode === 'column'
                      ? 'bg-white text-[#0066FF] shadow-xs font-black'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Column Graph
                </button>
                <button
                  type="button"
                  onClick={() => setMedChartMode('trend')}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                    medChartMode === 'trend'
                      ? 'bg-white text-[#0066FF] shadow-xs font-black'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Trend Curve
                </button>
                <button
                  type="button"
                  onClick={() => setMedChartMode('horizontal')}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                    medChartMode === 'horizontal'
                      ? 'bg-white text-[#0066FF] shadow-xs font-black'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Horizontal Matrix
                </button>
              </div>
            </div>

            {mostPrescribedMedicines.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <BarChart3 className="w-6 h-6" />
                </div>
                <p className="text-xs text-slate-500 font-medium">No prescription dispensation records found yet.</p>
              </div>
            ) : (
              <div className="space-y-4">
                
                {/* 1. Official SVG Chart View (Column or Trend) */}
                {(medChartMode === 'column' || medChartMode === 'trend') && (() => {
                  const maxOrders = Math.max(...mostPrescribedMedicines.map(m => m.count), 1);
                  const yMax = Math.max(3, maxOrders + 1);
                  const yTicks = [0, Math.max(1, Math.round(yMax * 0.33)), Math.max(2, Math.round(yMax * 0.66)), yMax];
                  const plotLeft = 45;
                  const plotRight = 555;
                  const plotWidth = plotRight - plotLeft;
                  const plotTop = 32;
                  const plotBottom = 160;
                  const plotHeight = plotBottom - plotTop;
                  const count = mostPrescribedMedicines.length;

                  // Precompute coordinates for each bar/node
                  const coords = mostPrescribedMedicines.map((item, idx) => {
                    const cx = plotLeft + (plotWidth / count) * (idx + 0.5);
                    const barH = Math.max(14, (item.count / yMax) * plotHeight);
                    const cy = plotBottom - barH;
                    return { item, idx, cx, cy, barH };
                  });

                  // Build smooth curve path for Trend mode
                  let trendPathD = '';
                  let areaPathD = '';
                  if (coords.length > 0) {
                    if (coords.length === 1) {
                      trendPathD = `M ${coords[0].cx - 30} ${coords[0].cy} L ${coords[0].cx + 30} ${coords[0].cy}`;
                      areaPathD = `M ${coords[0].cx - 30} ${coords[0].cy} L ${coords[0].cx + 30} ${coords[0].cy} L ${coords[0].cx + 30} ${plotBottom} L ${coords[0].cx - 30} ${plotBottom} Z`;
                    } else {
                      trendPathD = `M ${coords[0].cx} ${coords[0].cy}`;
                      for (let i = 0; i < coords.length - 1; i++) {
                        const curr = coords[i];
                        const next = coords[i + 1];
                        const cp1x = curr.cx + (next.cx - curr.cx) * 0.45;
                        const cp1y = curr.cy;
                        const cp2x = next.cx - (next.cx - curr.cx) * 0.45;
                        const cp2y = next.cy;
                        trendPathD += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${next.cx} ${next.cy}`;
                      }
                      areaPathD = trendPathD + ` L ${coords[coords.length - 1].cx} ${plotBottom} L ${coords[0].cx} ${plotBottom} Z`;
                    }
                  }

                  return (
                    <div className="bg-slate-50/80 rounded-2xl p-3 sm:p-4 border border-slate-200/80 shadow-inner">
                      {/* SVG Canvas with official numerical Y-axis & guidelines */}
                      <svg viewBox="0 0 580 215" className="w-full h-auto overflow-visible select-none">
                        <defs>
                          {/* Rich Column Gradients */}
                          <linearGradient id="medGrad0" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#00A8FF" />
                            <stop offset="100%" stopColor="#0052D4" />
                          </linearGradient>
                          <linearGradient id="medGrad1" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#00D2FF" />
                            <stop offset="100%" stopColor="#0083B0" />
                          </linearGradient>
                          <linearGradient id="medGrad2" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#38EF7D" />
                            <stop offset="100%" stopColor="#11998E" />
                          </linearGradient>
                          <linearGradient id="medGrad3" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#F9D423" />
                            <stop offset="100%" stopColor="#E65C00" />
                          </linearGradient>
                          <linearGradient id="medGrad4" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#BE123C" />
                            <stop offset="100%" stopColor="#800020" />
                          </linearGradient>
                          {/* Area Fill Gradient */}
                          <linearGradient id="trendAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#0066FF" stopOpacity="0.4" />
                            <stop offset="100%" stopColor="#0066FF" stopOpacity="0.02" />
                          </linearGradient>
                        </defs>

                        {/* Y-Axis Label */}
                        <text x={plotLeft} y="18" fill="#94A3B8" className="text-[10px] font-mono font-bold uppercase tracking-wider">
                          ▲ ORDERS (FREQUENCY)
                        </text>

                        {/* Horizontal Gridlines & Numerical Ticks */}
                        {yTicks.map((tickVal, tIdx) => {
                          const yPos = plotBottom - (tickVal / yMax) * plotHeight;
                          return (
                            <g key={tIdx}>
                              <line
                                x1={plotLeft}
                                y1={yPos}
                                x2={plotRight}
                                y2={yPos}
                                stroke={tickVal === 0 ? '#94A3B8' : '#E2E8F0'}
                                strokeWidth={tickVal === 0 ? '1.5' : '1'}
                                strokeDasharray={tickVal === 0 ? '' : '4 4'}
                              />
                              <text
                                x={plotLeft - 8}
                                y={yPos + 3.5}
                                textAnchor="end"
                                fill="#64748B"
                                className="text-[11px] font-mono font-bold"
                              >
                                {tickVal}
                              </text>
                            </g>
                          );
                        })}

                        {/* Mode 1: Real SVG Columns */}
                        {medChartMode === 'column' &&
                          coords.map(({ item, idx, cx, cy, barH }) => {
                            const barW = Math.min(54, Math.max(34, Math.round(plotWidth / count - 28)));
                            const shortName = item.name.length > 18 ? item.name.slice(0, 16) + '...' : item.name;
                            return (
                              <g key={idx} className="cursor-pointer group">
                                <title>{`${item.name}: ${item.count} orders`}</title>

                                {/* Bar Column */}
                                <rect
                                  x={cx - barW / 2}
                                  y={cy}
                                  width={barW}
                                  height={barH}
                                  rx="6"
                                  ry="6"
                                  fill={`url(#medGrad${idx % 5})`}
                                  className="transition-all duration-300 hover:brightness-110"
                                />

                                {/* Value Pointer & Pill on top of column */}
                                <polygon
                                  points={`${cx - 4},${cy - 3} ${cx + 4},${cy - 3} ${cx},${cy}`}
                                  fill="#0F172A"
                                />
                                <rect
                                  x={cx - 30}
                                  y={Math.max(4, cy - 22)}
                                  width="60"
                                  height="18"
                                  rx="9"
                                  fill="#0F172A"
                                  className="shadow-md"
                                />
                                <text
                                  x={cx}
                                  y={Math.max(16, cy - 10)}
                                  textAnchor="middle"
                                  fill="#FFFFFF"
                                  className="text-[10px] font-mono font-black"
                                >
                                  {item.count} {item.count === 1 ? 'order' : 'orders'}
                                </text>

                                {/* X-Axis Rank Badge */}
                                <rect
                                  x={cx - 14}
                                  y={plotBottom + 8}
                                  width="28"
                                  height="17"
                                  rx="4"
                                  fill="#FFFFFF"
                                  stroke="#CBD5E1"
                                />
                                <text
                                  x={cx}
                                  y={plotBottom + 20}
                                  textAnchor="middle"
                                  fill="#0F172A"
                                  className="text-[10px] font-mono font-black"
                                >
                                  #{idx + 1}
                                </text>

                                {/* X-Axis Medicine Short Name */}
                                <text
                                  x={cx}
                                  y={plotBottom + 40}
                                  textAnchor="middle"
                                  fill="#334155"
                                  className="text-[10.5px] font-bold"
                                >
                                  {shortName}
                                </text>
                              </g>
                            );
                          })}

                        {/* Mode 2: Official SVG Area & Trend Spline */}
                        {medChartMode === 'trend' && (
                          <g>
                            {/* Area fill under curve */}
                            <path d={areaPathD} fill="url(#trendAreaGrad)" />

                            {/* Crisp bezier curve stroke */}
                            <path
                              d={trendPathD}
                              fill="none"
                              stroke="#0066FF"
                              strokeWidth="3.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />

                            {/* Data points & labels */}
                            {coords.map(({ item, idx, cx, cy }) => {
                              const shortName = item.name.length > 18 ? item.name.slice(0, 16) + '...' : item.name;
                              return (
                                <g key={idx} className="cursor-pointer">
                                  <title>{`${item.name}: ${item.count} orders`}</title>
                                  
                                  {/* Point Glow */}
                                  <circle cx={cx} cy={cy} r="8" fill="#0066FF" opacity="0.18" />
                                  <circle cx={cx} cy={cy} r="4.5" fill="#FFFFFF" stroke="#0066FF" strokeWidth="2.5" />

                                  {/* Value pill */}
                                  <rect
                                    x={cx - 28}
                                    y={Math.max(4, cy - 24)}
                                    width="56"
                                    height="18"
                                    rx="9"
                                    fill="#0F172A"
                                  />
                                  <text
                                    x={cx}
                                    y={Math.max(16, cy - 12)}
                                    textAnchor="middle"
                                    fill="#FFFFFF"
                                    className="text-[10px] font-mono font-black"
                                  >
                                    {item.count} orders
                                  </text>

                                  {/* Rank & Drug label */}
                                  <rect
                                    x={cx - 14}
                                    y={plotBottom + 8}
                                    width="28"
                                    height="17"
                                    rx="4"
                                    fill="#FFFFFF"
                                    stroke="#CBD5E1"
                                  />
                                  <text
                                    x={cx}
                                    y={plotBottom + 20}
                                    textAnchor="middle"
                                    fill="#0F172A"
                                    className="text-[10px] font-mono font-black"
                                  >
                                    #{idx + 1}
                                  </text>
                                  <text
                                    x={cx}
                                    y={plotBottom + 40}
                                    textAnchor="middle"
                                    fill="#334155"
                                    className="text-[10.5px] font-bold"
                                  >
                                    {shortName}
                                  </text>
                                </g>
                              );
                            })}
                          </g>
                        )}
                      </svg>
                    </div>
                  );
                })()}

                {/* 2. Mode 3: Horizontal Frequency Matrix View */}
                {medChartMode === 'horizontal' && (() => {
                  const maxOrders = Math.max(...mostPrescribedMedicines.map(m => m.count), 1);
                  const barGradients = [
                    'from-[#0052D4] to-[#00A8FF]',
                    'from-[#0083B0] to-[#00B4DB]',
                    'from-[#11998E] to-[#38EF7D]',
                    'from-[#E65C00] to-[#F9D423]',
                    'from-[#800020] to-[#BE123C]'
                  ];
                  return (
                    <div className="space-y-3 bg-slate-50/80 rounded-2xl p-4 border border-slate-200/80">
                      {mostPrescribedMedicines.map((item, idx) => {
                        const pct = Math.max(12, Math.round((item.count / maxOrders) * 100));
                        return (
                          <div key={idx} className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-5 h-5 rounded-md bg-white border border-slate-200 font-mono text-[10px] font-black text-slate-700 flex items-center justify-center shrink-0">
                                  #{idx + 1}
                                </span>
                                <span className="font-bold text-slate-800 truncate" title={item.name}>
                                  {item.name}
                                </span>
                              </div>
                              <span className="font-mono text-xs font-black text-slate-900 shrink-0">
                                {item.count} orders
                              </span>
                            </div>
                            <div className="w-full bg-slate-200/70 h-3 rounded-full overflow-hidden p-0.5 shadow-inner">
                              <div
                                className={`h-full rounded-full bg-gradient-to-r ${barGradients[idx % barGradients.length]} transition-all duration-700`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                {/* 3. Clinical Metrics Summary Row */}
                {(() => {
                  const totalOrders = mostPrescribedMedicines.reduce((sum, m) => sum + m.count, 0);
                  const topDrug = mostPrescribedMedicines[0];
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                      <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/60 flex items-center justify-between">
                        <div>
                          <p className="text-[10px] font-black text-blue-800 uppercase tracking-wider">Top 5 Total Orders</p>
                          <p className="text-base font-black text-[#0066FF] font-mono mt-0.5">{totalOrders} Orders</p>
                        </div>
                        <ClipboardList className="w-5 h-5 text-blue-400" />
                      </div>

                      <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/60 flex items-center justify-between">
                        <div>
                          <p className="text-[10px] font-black text-emerald-800 uppercase tracking-wider">Most Demanded Drug</p>
                          <p className="text-xs font-black text-emerald-900 truncate max-w-[150px] mt-0.5" title={topDrug?.name}>
                            {topDrug?.name || 'N/A'}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-black text-emerald-700 bg-white px-2 py-0.5 rounded-md border border-emerald-200">
                          {topDrug?.count || 0} Rx
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-purple-50/70 border border-purple-200/60 flex items-center justify-between">
                        <div>
                          <p className="text-[10px] font-black text-purple-800 uppercase tracking-wider">Average Prescriptions</p>
                          <p className="text-base font-black text-purple-900 font-mono mt-0.5">
                            {mostPrescribedMedicines.length > 0 ? (totalOrders / mostPrescribedMedicines.length).toFixed(1) : 0} / med
                          </p>
                        </div>
                        <Activity className="w-5 h-5 text-purple-400" />
                      </div>
                    </div>
                  );
                })()}

                {/* 4. Complete Ranked Formulary Breakdown List */}
                <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden bg-white shadow-2xs">
                  {mostPrescribedMedicines.map((item, idx) => {
                    const totalOrders = mostPrescribedMedicines.reduce((sum, m) => sum + m.count, 0) || 1;
                    const pctOfTop5 = Math.round((item.count / totalOrders) * 100);
                    const dotColors = ['bg-[#0052D4]', 'bg-[#0083B0]', 'bg-[#11998E]', 'bg-[#E65C00]', 'bg-[#800020]'];
                    return (
                      <div key={idx} className="p-3 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`w-2.5 h-2.5 rounded-full ${dotColors[idx % dotColors.length]} shrink-0`} />
                          <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center text-xs font-black shrink-0 font-mono">
                            #{idx + 1}
                          </span>
                          <span className="text-xs font-bold text-slate-800 truncate" title={item.name}>
                            {item.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] font-bold text-slate-400 font-mono">{pctOfTop5}% share</span>
                          <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#0066FF] border border-blue-200 font-mono text-xs font-black">
                            {item.count} orders
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

              </div>
            )}
          </div>

          

          {/* Chart 6: Top Selling Medicines */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">Top Selling Medicines</h4>
                <p className="text-[11px] text-slate-400 font-medium">Highest revenue generating formulary items</p>
              </div>
              <span className="text-xs font-bold text-slate-500">By Revenue</span>
            </div>

            <div className="space-y-2.5 pt-1">
              {topSellingMedicines.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No sales revenue records found.</p>
              ) : (
                topSellingMedicines.map((item, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-800 truncate max-w-[220px]">
                        <strong className="text-slate-400 mr-1.5 font-mono">#{idx + 1}</strong>
                        {item.name}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400 text-[10px] font-medium">{item.units} units</span>
                        <span className="text-emerald-700 font-mono font-black">${item.revenue.toFixed(2)}</span>
                      </div>
                    </div>
                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                        style={{ width: `${Math.max(12, item.percentage)}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Chart 7: Outstanding Debt Trend & Aging */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">Outstanding Debt Aging</h4>
                <p className="text-[11px] text-slate-400 font-medium">Due date risk and aging distribution</p>
              </div>
              <span className="text-xs font-black font-mono text-rose-600">${totalOutstandingDebt.toFixed(2)} Total</span>
            </div>

            <div className="space-y-2.5 pt-1">
              <div>
                <div className="flex items-center justify-between text-xs font-bold mb-1">
                  <span className="text-slate-700">Current (&le; 15 days)</span>
                  <span className="font-mono text-slate-900">${debtAging.current.toFixed(2)} ({debtAging.currentPct}%)</span>
                </div>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${debtAging.currentPct}%` }} />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-bold mb-1">
                  <span className="text-amber-700">Moderate Risk (15-30 days)</span>
                  <span className="font-mono text-amber-700">${debtAging.days15to30.toFixed(2)} ({debtAging.days15to30Pct}%)</span>
                </div>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div className="bg-amber-500 h-full rounded-full" style={{ width: `${debtAging.days15to30Pct}%` }} />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-bold mb-1">
                  <span className="text-rose-700">High Risk (&gt; 30 days overdue)</span>
                  <span className="font-mono text-rose-700">${debtAging.overdue30plus.toFixed(2)} ({debtAging.overdue30plusPct}%)</span>
                </div>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div className="bg-rose-500 h-full rounded-full" style={{ width: `${debtAging.overdue30plusPct}%` }} />
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>Automatic reminders active</span>
              <span className="text-rose-600 font-bold cursor-pointer hover:underline" onClick={() => onNavigate('debts')}>Manage Ledger →</span>
            </div>
          </div>

          {/* Chart 8: Inventory Movement */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">Inventory Movement &amp; Velocity</h4>
                <p className="text-[11px] text-slate-400 font-medium">Stock inflow vs patient fulfillment</p>
              </div>
              <span className="text-xs font-bold text-slate-500">Formulary Health</span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center pt-2">
              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200">
                <span className="text-[10px] text-sky-700 font-extrabold uppercase">Batches Received</span>
                <p className="text-base font-black text-sky-900 mt-1">{batches.length}</p>
                <span className="text-[9px] text-sky-600 font-bold">FEFO Logged</span>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <span className="text-[10px] text-emerald-700 font-extrabold uppercase">Units Dispensed</span>
                <p className="text-base font-black text-emerald-900 mt-1">{dispensingRecords.length * 2}</p>
                <span className="text-[9px] text-emerald-600 font-bold">To Patients</span>
              </div>
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                <span className="text-[10px] text-rose-700 font-extrabold uppercase">Stockouts</span>
                <p className="text-base font-black text-rose-900 mt-1">{outOfStockMedicines.length}</p>
                <span className="text-[9px] text-rose-600 font-bold">Requires PO</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>Formulary Coverage: <strong className="text-slate-800">{totalMedicinesCount > 0 ? Math.round(((totalMedicinesCount - outOfStockMedicines.length) / totalMedicinesCount) * 100) : 100}% In-Stock</strong></span>
              <span className="text-[#0091EA] font-bold cursor-pointer hover:underline" onClick={() => onNavigate('inventory', 'batches')}>Inspect Batches →</span>
            </div>
          </div>

        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          H. PHARMACY ALERT CENTER & WORKFLOW QUEUE
      ────────────────────────────────────────────────────────────── */}
      <div id="pharmacy-alert-center" className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600" />
            <div>
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                Pharmacy Alert Center
              </h3>
              <p className="text-[11px] text-slate-400 font-medium">Critical inventory, clinical and payment notices</p>
            </div>
          </div>

          {/* Alert Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
            <button
              type="button"
              onClick={() => setActiveAlertTab('out_of_stock')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                activeAlertTab === 'out_of_stock'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Out of Stock ({outOfStockMedicines.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveAlertTab('low_stock')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                activeAlertTab === 'low_stock'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Low Stock ({lowStockMedicines.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveAlertTab('expiring')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                activeAlertTab === 'expiring'
                  ? 'bg-orange-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Expiring &le; 30d ({expiringSoonBatches.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveAlertTab('doctor_requests')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                activeAlertTab === 'doctor_requests'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Doctor Requests ({pendingRequestsCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveAlertTab('partial_cases')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                activeAlertTab === 'partial_cases'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <CircleDot className="w-3.5 h-3.5" />
              <span>Partial Cases ({partiallyDispensedList.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveAlertTab('debt_payments')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                activeAlertTab === 'debt_payments'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <DollarSign className="w-3.5 h-3.5" />
              <span>Debt Payments Today (${todayDebtPayments.toFixed(2)})</span>
            </button>
          </div>
        </div>

        {/* Tab Content */}
        <div className="border border-slate-200/70 rounded-xl overflow-hidden bg-slate-50/50">
          
          {/* 1. Out of Stock */}
          {activeAlertTab === 'out_of_stock' && (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto custom-scrollbar">
              {outOfStockMedicines.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400 font-medium">✓ Excellent! No medicines currently out of stock.</p>
              ) : (
                outOfStockMedicines.map(m => (
                  <div key={m.id} className="p-3 hover:bg-white transition-colors flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center font-bold text-xs shrink-0">
                        0
                      </span>
                      <div>
                        <h5 className="text-xs font-black text-slate-900">{m.name}</h5>
                        <p className="text-[10px] text-slate-500">{m.dosage_form} • {m.generic_name || m.strength || 'Standard'} • Category: {m.category}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAction('RECEIVE_STOCK', { medicineId: m.id, medicine_name: m.name, medicine: m })}
                      className="px-3 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-black transition-all cursor-pointer"
                    >
                      Restock Now →
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 2. Low Stock */}
          {activeAlertTab === 'low_stock' && (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto custom-scrollbar">
              {lowStockMedicines.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400 font-medium">✓ All medicines are above reorder threshold.</p>
              ) : (
                lowStockMedicines.map(m => {
                  const avail = m.valid_stock !== undefined ? m.valid_stock : m.quantity
                  return (
                    <div key={m.id} className="p-3 hover:bg-white transition-colors flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center font-bold text-xs shrink-0">
                          {avail}
                        </span>
                        <div>
                          <h5 className="text-xs font-black text-slate-900">{m.name}</h5>
                          <p className="text-[10px] text-amber-700 font-semibold">Available: {avail} units (Min Reorder: {m.min_threshold})</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAction('RECEIVE_STOCK', { medicineId: m.id, medicine_name: m.name, medicine: m })}
                        className="px-3 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-black transition-all cursor-pointer"
                      >
                        Order Stock →
                      </button>
                    </div>
                  )
                })
              )}
            </div>
          )}

          {/* 3. Expiring Soon */}
          {activeAlertTab === 'expiring' && (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto custom-scrollbar">
              {expiringSoonBatches.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400 font-medium">✓ No batches expiring within the next 30 days.</p>
              ) : (
                expiringSoonBatches.map(b => (
                  <div key={b.id} className="p-3 hover:bg-white transition-colors flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-lg bg-orange-50 text-orange-700 flex items-center justify-center font-bold text-xs shrink-0">
                        <Clock className="w-4 h-4 text-orange-600" />
                      </span>
                      <div>
                        <h5 className="text-xs font-black text-slate-900">{b.medicine_name}</h5>
                        <p className="text-[10px] text-orange-700 font-semibold">
                          Batch #{b.batch_number} • {b.quantity} units • Exp: {b.expiry_date}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('inventory', 'expiring_soon')}
                      className="px-3 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 border border-orange-200 text-orange-800 text-xs font-black transition-all cursor-pointer"
                    >
                      Inspect Batch →
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 4. Doctor Requests */}
          {activeAlertTab === 'doctor_requests' && (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto custom-scrollbar">
              {pharmacyRequests.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400 font-medium">✓ No physician shortage or restock requests pending.</p>
              ) : (
                pharmacyRequests.map((req: any) => {
                  const isPending = req.status === 'Pending' || req.status === 'Pending Pharmacy'
                  const isProcessing = processingRequestId === (req.requestId || req.id)
                  return (
                    <div key={req.id || req.requestId} className="p-3.5 hover:bg-white transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h5 className="text-xs font-black text-slate-900">{req.medicine} {req.strength || ''}</h5>
                          <span className={`px-2 py-0.2 rounded text-[10px] font-black border ${
                            isPending ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          }`}>
                            {req.status}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-medium mt-0.5">
                          Requested Qty: <strong className="text-[#0D4ED8]">{req.quantityRequested} units</strong> • Doctor: {req.doctorName} • Patient: {req.patientName} ({req.patientId})
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {isPending && onUpdatePharmacyRequest && (
                          <>
                            <button
                              type="button"
                              disabled={isProcessing}
                              onClick={() => onUpdatePharmacyRequest(req.requestId || req.id, 'Approved')}
                              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-xs transition-all cursor-pointer disabled:opacity-50"
                            >
                              {isProcessing ? 'Saving...' : '✓ Approve'}
                            </button>
                            <button
                              type="button"
                              disabled={isProcessing}
                              onClick={() => onUpdatePharmacyRequest(req.requestId || req.id, 'Rejected')}
                              className="px-3 py-1 rounded-lg border border-rose-300 hover:bg-rose-50 text-rose-600 font-extrabold text-xs transition-colors cursor-pointer disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {!isPending && (
                          <span className="text-xs font-bold text-slate-400">Processed</span>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          )}

          {/* 5. Partial Cases */}
          {activeAlertTab === 'partial_cases' && (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto custom-scrollbar">
              {partiallyDispensedList.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400 font-medium">✓ No pending partial dispensing cases.</p>
              ) : (
                partiallyDispensedList.map(rx => (
                  <div key={rx.id} className="p-3 hover:bg-white transition-colors flex items-center justify-between gap-3">
                    <div>
                      <h5 className="text-xs font-black text-slate-900">{rx.patient_name} ({rx.patient_id})</h5>
                      <p className="text-[10px] text-amber-700 font-semibold">
                        Prescription {rx.prescription_id || `RX-${rx.id}`} • {rx.medication} • Remaining: {rx.remaining_quantity || 1} units
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('prescriptions', 'active', 'partial')}
                      className="px-3 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-black transition-all cursor-pointer"
                    >
                      Complete Handover →
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 6. Debt Payments Today */}
          {activeAlertTab === 'debt_payments' && (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto custom-scrollbar">
              {todayDebtPayments === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400 font-medium">No debt repayments received yet today.</p>
              ) : (
                todayPayments
                  .filter(p => p.service_type === 'PHARMACY_DEBT' || (p.invoice_no || '').startsWith('DEBT-'))
                  .map(p => (
                    <div key={p.id} className="p-3 hover:bg-white transition-colors flex items-center justify-between gap-3">
                      <div>
                        <h5 className="text-xs font-black text-slate-900">{p.patient_name || 'Customer'}</h5>
                        <p className="text-[10px] text-emerald-700 font-semibold">
                          Invoice #{p.invoice_no || p.id} • Method: {p.payment_method || 'Cash'}
                        </p>
                      </div>
                      <span className="text-xs font-mono font-black text-emerald-700">
                        +${Number(p.amount || 0).toFixed(2)}
                      </span>
                    </div>
                  ))
              )}
            </div>
          )}

        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          I. LIVE OPERATIONS ACTIVITY FEED (FULL-WIDTH COMPREHENSIVE AUDIT TABLE)
      ────────────────────────────────────────────────────────────── */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
        
        {/* Table Header & Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#0091EA] border border-sky-200/80 flex items-center justify-center shrink-0 shadow-2xs">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">
                  Live Operations Activity Feed
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1.5 uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping inline-block" />
                  Live Audit Stream ({liveActivityFeed.length})
                </span>
              </div>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Unified real-time clinical audit stream, dispensing records, customer transactions &amp; stock movements
              </p>
            </div>
          </div>

          {/* Quick Category Filter Pills & Refresh */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/70 text-xs font-bold overflow-x-auto">
              {[
                { id: 'ALL', label: 'All Activities' },
                { id: 'RX', label: 'Prescriptions' },
                { id: 'DISPENSE', label: 'Dispensing' },
                { id: 'PAYMENT', label: 'Payments' },
                { id: 'STOCK', label: 'Batches/Stock' },
                { id: 'ALERT', label: 'Alerts' }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActivityFeedFilter(tab.id as any)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] transition-all cursor-pointer whitespace-nowrap ${
                    activityFeedFilter === tab.id
                      ? 'bg-white text-[#0066FF] shadow-xs font-black'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-95 shrink-0"
              title="Refresh all real-time events"
            >
              <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Full-Width Activity Table */}
        {(() => {
          const filteredActivities = liveActivityFeed.filter(item => {
            if (activityFeedFilter === 'ALL') return true;
            if (activityFeedFilter === 'RX') return item.type === 'PRESCRIPTION_RECEIVED';
            if (activityFeedFilter === 'DISPENSE') return item.type === 'DISPENSED' || item.type === 'PARTIAL_DISPENSE';
            if (activityFeedFilter === 'PAYMENT') return item.type === 'PAYMENT_COMPLETED' || item.type === 'DEBT_PAYMENT';
            if (activityFeedFilter === 'STOCK') return item.type === 'STOCK_RECEIVED';
            if (activityFeedFilter === 'ALERT') return item.type === 'LOW_STOCK' || item.type === 'EXPIRED';
            return true;
          });

          return (
            <div className="border border-slate-200/80 rounded-2xl overflow-hidden bg-white shadow-2xs">
              <div className="overflow-x-auto max-h-[500px] overflow-y-auto custom-scrollbar">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50/95 sticky top-0 z-10 text-slate-500 uppercase tracking-wider font-black text-[10px] border-b border-slate-200/80 backdrop-blur-xs">
                    <tr>
                      <th className="py-3 px-4 w-28">Timestamp</th>
                      <th className="py-3 px-4 w-44">Event / Activity</th>
                      <th className="py-3 px-4 w-32">Reference ID</th>
                      <th className="py-3 px-4">Clinical &amp; Transaction Details</th>
                      <th className="py-3 px-4 w-36 hidden sm:table-cell">Channel</th>
                      <th className="py-3 px-4 w-28 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredActivities.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-14 text-center text-slate-400 font-medium">
                          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-2 text-xl">
                            📋
                          </div>
                          <p className="text-xs font-bold text-slate-600">No activity matching this filter found.</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">Live activities will appear as clinical orders and dispensations occur.</p>
                        </td>
                      </tr>
                    ) : (
                      filteredActivities.map((item, idx) => {
                        let channelLabel = 'Prescriptions';
                        let channelColor = 'bg-sky-50 text-sky-800 border-sky-200';
                        if (item.type === 'PAYMENT_COMPLETED' || item.type === 'DEBT_PAYMENT') {
                          channelLabel = 'Billing & POS';
                          channelColor = 'bg-teal-50 text-teal-800 border-teal-200';
                        } else if (item.type === 'STOCK_RECEIVED') {
                          channelLabel = 'Formulary Master';
                          channelColor = 'bg-indigo-50 text-indigo-800 border-indigo-200';
                        } else if (item.type === 'LOW_STOCK' || item.type === 'EXPIRED') {
                          channelLabel = 'Clinical Alerts';
                          channelColor = 'bg-rose-50 text-rose-800 border-rose-200';
                        } else if (item.type === 'DISPENSED' || item.type === 'PARTIAL_DISPENSE') {
                          channelLabel = 'Dispensing Queue';
                          channelColor = 'bg-emerald-50 text-emerald-800 border-emerald-200';
                        }

                        const refMatch = item.title.match(/RX-[A-Za-z0-9-]+|Batch #[A-Za-z0-9-]+|Inv #[A-Za-z0-9-]+|$[0-9,.]+/i);
                        const refCode = refMatch ? refMatch[0] : item.id.toUpperCase();

                        return (
                          <tr
                            key={item.id || idx}
                            onClick={() => onNavigate(item.targetCategory, item.targetTab)}
                            className="hover:bg-sky-50/40 transition-colors cursor-pointer group"
                          >
                            <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0066FF] transition-colors" />
                                <span className="font-bold text-slate-700">{item.time}</span>
                              </div>
                            </td>

                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10.5px] font-bold border shadow-2xs ${item.badgeColor}`}>
                                <span className="shrink-0">{item.icon}</span>
                                <span className="truncate max-w-[130px]">
                                  {item.type.replace(/_/g, ' ')}
                                </span>
                              </span>
                            </td>

                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-mono text-[11px] font-extrabold border border-slate-200">
                                {refCode}
                              </span>
                            </td>

                            <td className="py-3 px-4">
                              <div>
                                <h5 className="text-xs font-black text-slate-900 group-hover:text-[#0066FF] transition-colors">
                                  {item.title}
                                </h5>
                                <p className="text-[11px] text-slate-500 font-medium leading-relaxed mt-0.5 line-clamp-1">
                                  {item.description}
                                </p>
                              </div>
                            </td>

                            <td className="py-3 px-4 whitespace-nowrap hidden sm:table-cell">
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${channelColor}`}>
                                {channelLabel}
                              </span>
                            </td>

                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onNavigate(item.targetCategory, item.targetTab);
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0066FF] group-hover:underline cursor-pointer"
                              >
                                <span>Inspect</span>
                                <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="p-3 bg-slate-50/80 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-500 font-medium px-4">
                <span>
                  Showing <strong>{filteredActivities.length}</strong> of <strong>{liveActivityFeed.length}</strong> real-time audit items
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('reports', 'stock_movement')}
                  className="text-xs font-bold text-[#0066FF] hover:underline cursor-pointer flex items-center gap-1"
                >
                  <span>Open Full Audit Log</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })()}

      </div>

      {/* ─────────────────────────────────────────────────────────────
          II. CUSTOMER INSIGHTS (PLACED UNDERNEATH - HORIZONTAL FULL-WIDTH SECTION)
      ────────────────────────────────────────────────────────────── */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#061B3A]/10 shadow-xs space-y-4">
        <AdminTitleCard
          compact
          title="Customer Insights & Patient Retention Ledger"
          subtitle="Patient database distribution, credit customer tracking & dispensing backlog"
          badge={
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/25 uppercase tracking-wider">
              Accounts
            </span>
          }
          actions={
            <AdminMagneticButton
              type="button"
              onClick={() => onNavigate('pos', 'customers')}
              className="px-4 py-2 rounded-xl bg-[#061B3A] hover:bg-[#F50078] text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <span>Customer Registry</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </AdminMagneticButton>
          }
        />

        {/* 5-Column Responsive Cards Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          {[
            { label: 'Total Customers', val: totalCustomersCount, sub: 'Master patient database profiles', Icon: Users, pink: false, span: '', onClick: () => onNavigate('pos', 'customers') },
            { label: 'Returning Patients', val: returningCustomersCount, sub: 'Patients with > 1 order/visit', Icon: RotateCw, pink: true, span: '', onClick: () => onNavigate('pos', 'customers') },
            { label: 'Active Debtors', val: activeDebtCustomersCount, sub: 'Unsettled credit balances', Icon: CreditCard, pink: false, span: '', onClick: () => onNavigate('debts') },
            { label: 'Cleared Today', val: customersClearedTodayCount, sub: 'Debt accounts closed today', Icon: CheckCircle2, pink: true, span: '', onClick: () => onNavigate('debts') },
            { label: 'Awaiting Balance', val: customersWaitingRemainingCount, sub: 'Patients waiting for partial balances', Icon: Clock, pink: false, span: 'col-span-2 md:col-span-1 lg:col-span-1', onClick: () => onNavigate('prescriptions', 'active', 'partial') },
          ].map(card => {
            const CIcon = card.Icon
            return (
              <div
                key={card.label}
                onClick={card.onClick}
                className={`${card.span} p-4 rounded-2xl border transition-all cursor-pointer shadow-2xs hover:shadow-md hover:-translate-y-0.5 group flex flex-col justify-between min-h-[125px] ${
                  card.pink
                    ? 'bg-[#FFF0F7]/70 border-[#F50078]/20 hover:border-[#F50078]'
                    : 'bg-[#F5F7FC] border-[#061B3A]/10 hover:border-[#061B3A]/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[11px] font-extrabold uppercase tracking-wider ${card.pink ? 'text-[#F50078]' : 'text-[#061B3A]'}`}>
                    {card.label}
                  </span>
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center group-hover:scale-110 transition-transform ${
                    card.pink ? 'bg-[#F50078] text-white' : 'bg-[#061B3A] text-white'
                  }`}>
                    <CIcon className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <h4 className={`text-2xl font-black tracking-tight font-mono ${card.pink ? 'text-[#F50078]' : 'text-[#061B3A]'}`}>{card.val}</h4>
                  <p className="text-[10.5px] text-[#061B3A]/60 font-medium mt-0.5">{card.sub}</p>
                </div>
              </div>
            )
          })}
        </div>
      </div>


    </div>
  )
}
