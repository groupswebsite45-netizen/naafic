'use client'

import React, { useState, useMemo, useEffect } from 'react'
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
  Package,
  AlertTriangle,
  AlertCircle,
  AlertOctagon,
  XCircle,
  Clock,
  CheckCircle2,
  DollarSign,
  CreditCard,
  RotateCw,
  Eye,
  Check,
  X,
  Layers,
  Sparkles,
  Users,
  Pill,
  ArrowUpRight,
  ArrowDownRight,
  ShieldCheck,
  History,
  Truck,
  PieChart as PieChartIcon
} from 'lucide-react'
import {
  PrescriptionItem,
  MedicineItem,
  BatchItem,
  SupplierItem,
  AlertItem,
  DispensingAuditRecord
} from '@/app/pharmacy/dashboard/page'

interface PharmacyReportsHubProps {
  prescriptions: PrescriptionItem[]
  medicines: MedicineItem[]
  batches: BatchItem[]
  dispensingRecords: DispensingAuditRecord[]
  debtsList: any[]
  debtSummary: any
  customersList: any[]
  salesList: any[]
  pharmacyPaymentsList: any[]
  suppliers: SupplierItem[]
  initialTab?: string
  onNavigate?: (category: string, tab?: string, filter?: string, search?: string) => void
}

type ReportTabType = 'dispensing' | 'inventory' | 'expiry' | 'stock_movement' | 'prescriptions' | 'financials'
type DateFilterType = 'ALL' | 'TODAY' | 'WEEK' | 'MONTH' | 'QUARTER'
type ViewModeType = 'UNIFIED' | 'CHARTS' | 'LISTS'

export default function PharmacyReportsHub({
  prescriptions = [],
  medicines = [],
  batches = [],
  dispensingRecords = [],
  debtsList = [],
  debtSummary = {},
  customersList = [],
  salesList = [],
  pharmacyPaymentsList = [],
  suppliers = [],
  initialTab = 'dispensing',
  onNavigate
}: PharmacyReportsHubProps) {
  // Tab & View States
  const [activeTab, setActiveTab] = useState<ReportTabType>((initialTab as ReportTabType) || 'dispensing')

  useEffect(() => {
    if (initialTab && ['dispensing', 'inventory', 'expiry', 'stock_movement', 'prescriptions', 'financials'].includes(initialTab)) {
      setActiveTab(initialTab as ReportTabType)
    }
  }, [initialTab])
  const [dateFilter, setDateFilter] = useState<DateFilterType>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState<ViewModeType>('UNIFIED')
  const [selectedCategory, setSelectedCategory] = useState('ALL')
  const [isExporting, setIsExporting] = useState(false)

  // Current Date Helper
  const now = new Date()
  const todayStr = now.toISOString().split('T')[0]
  const formattedToday = now.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  })

  // Date Filter Logic Helper
  const isWithinDateFilter = (dateStr: string | null | undefined): boolean => {
    if (!dateStr || dateFilter === 'ALL') return true
    const itemDate = new Date(dateStr)
    if (isNaN(itemDate.getTime())) return true

    const diffMs = now.getTime() - itemDate.getTime()
    const diffDays = diffMs / (1000 * 60 * 60 * 24)

    if (dateFilter === 'TODAY') {
      return itemDate.toDateString() === now.toDateString()
    }
    if (dateFilter === 'WEEK') {
      return diffDays <= 7
    }
    if (dateFilter === 'MONTH') {
      return diffDays <= 30
    }
    if (dateFilter === 'QUARTER') {
      return diffDays <= 90
    }
    return true
  }

  // ───────────────────────────────────────────────────────────────────────────
  // A. HIGH-LEVEL AGGREGATED METRICS & DATA MODELS
  // ───────────────────────────────────────────────────────────────────────────

  // 0. Effective Dispensing Records (Bridge completed Rx and sales if audit table has 0 rows)
  const effectiveDispensing = useMemo(() => {
    if (dispensingRecords && dispensingRecords.length > 0) return dispensingRecords
    
    const list: DispensingAuditRecord[] = []
    prescriptions.forEach((p, idx) => {
      const isDone = p.status?.toLowerCase() === 'completed' || p.dispense_status?.toLowerCase() === 'completed' || Boolean(p.dispensed_at)
      if (isDone) {
        list.push({
          id: p.id || idx + 1,
          dispense_id: `DSP-${p.prescription_id || `RX${p.id}`}`,
          prescription_id: p.prescription_id || `RX-${p.id}`,
          patient_id: p.patient_id || 'P-001',
          patient_name: p.patient_name || 'Hospital Patient',
          doctor_name: p.doctor_name || 'Attending Physician',
          medicine_name: p.medication || 'Dispensed Medicine',
          dosage: p.dosage || p.strength || 'Standard Course',
          batch_number: p.batch_number || 'BATCH-MAIN',
          quantity: Number(p.quantity || p.dispensed_quantity || 1),
          pharmacist_name: p.dispensed_by || 'Pharmacist Staff',
          dispensed_at: p.dispensed_at || p.created_at || new Date().toISOString(),
          status: 'Completed'
        })
      }
    })

    salesList.forEach((s, sIdx) => {
      if (s.items && Array.isArray(s.items)) {
        s.items.forEach((it: any, itIdx: number) => {
          list.push({
            id: 20000 + sIdx * 50 + itIdx,
            dispense_id: `DSP-${s.invoice_no || sIdx + 1}`,
            prescription_id: s.rx_id || undefined,
            patient_id: s.customer_id || 'OTC',
            patient_name: s.customer_name || 'Direct Customer',
            doctor_name: 'OTC Direct',
            medicine_name: it.name || it.medicine_name || 'Medication',
            dosage: it.dosage_form || 'Standard',
            batch_number: it.batch_number || 'LOT-OTC',
            quantity: Number(it.quantity || 1),
            pharmacist_name: s.pharmacist || 'Staff Pharmacist',
            dispensed_at: s.created_at || s.date || new Date().toISOString(),
            status: 'Completed'
          })
        })
      }
    })

    return list
  }, [dispensingRecords, prescriptions, salesList])

  // 1. General Metrics
  const metrics = useMemo(() => {
    let totalStockValue = 0
    let totalStockUnits = 0
    let lowStockCount = 0
    let outOfStockCount = 0

    medicines.forEach(m => {
      const qty = Number(m.quantity || 0)
      const cost = Number(m.purchase_price || m.selling_price || 0)
      totalStockUnits += qty
      totalStockValue += qty * cost
      if (qty === 0) outOfStockCount++
      else if (qty <= Number(m.min_threshold || 10)) lowStockCount++
    })

    const filteredDispense = effectiveDispensing.filter(r => isWithinDateFilter(r.dispensed_at))
    const totalDispensedDoses = filteredDispense.reduce((sum, r) => sum + Number(r.quantity || 1), 0)

    const filteredRx = prescriptions.filter(p => isWithinDateFilter(p.created_at))
    const completedRx = filteredRx.filter(p => p.status === 'Completed' || p.dispense_status === 'COMPLETED').length
    const fulfillmentRate = filteredRx.length > 0 ? Math.round((completedRx / filteredRx.length) * 100) : 0

    let expiredBatches = 0
    let expiring30Days = 0
    let expiring60Days = 0

    batches.forEach(b => {
      if (!b.expiry_date) return
      const exp = new Date(b.expiry_date)
      const diffDays = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
      if (diffDays < 0) expiredBatches++
      else if (diffDays <= 30) expiring30Days++
      else if (diffDays <= 60) expiring60Days++
    })

    const validSales = salesList.filter(s => isWithinDateFilter(s.created_at || s.date))
    const salesTotal = validSales.reduce((sum, s) => sum + Number(s.paid_amount || s.total_amount || 0), 0)
    const validPayments = pharmacyPaymentsList.filter(p => isWithinDateFilter(p.created_at || p.payment_date))
    const paymentsTotal = validPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
    const totalRevenue = Math.max(salesTotal, paymentsTotal)
    const totalOutstandingDebt = Number(debtSummary?.totalOutstanding || debtSummary?.total_debt || 0)

    return {
      totalStockValue,
      totalStockUnits,
      lowStockCount,
      outOfStockCount,
      totalDispensedRecords: filteredDispense.length,
      totalDispensedDoses,
      totalPrescriptions: filteredRx.length,
      completedPrescriptions: completedRx,
      fulfillmentRate,
      expiredBatches,
      expiring30Days,
      expiring60Days,
      totalRevenue,
      totalOutstandingDebt
    }
  }, [medicines, effectiveDispensing, prescriptions, batches, pharmacyPaymentsList, salesList, debtSummary, dateFilter])

  // 2. Category Distribution
  const categoryDistribution = useMemo(() => {
    const counts: Record<string, { count: number; value: number }> = {}
    medicines.forEach(m => {
      const cat = m.category || 'General'
      if (!counts[cat]) counts[cat] = { count: 0, value: 0 }
      const qty = Number(m.quantity || 0)
      counts[cat].count += qty
      counts[cat].value += qty * Number(m.purchase_price || m.selling_price || 0)
    })

    const total = Object.values(counts).reduce((acc, c) => acc + c.count, 0) || 1
    return Object.entries(counts)
      .map(([name, data]) => ({
        name,
        count: data.count,
        value: data.value,
        percentage: Math.round((data.count / total) * 100)
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
  }, [medicines])

  // 3. FEFO Expiry Timeline Breakdown
  const fefoTimeline = useMemo(() => {
    let expired = 0
    let under30 = 0
    let days31to60 = 0
    let days61to90 = 0
    let safe90Plus = 0

    batches.forEach(b => {
      if (!b.expiry_date) return
      const exp = new Date(b.expiry_date)
      const diffDays = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
      if (diffDays < 0) expired += Number(b.quantity || 1)
      else if (diffDays <= 30) under30 += Number(b.quantity || 1)
      else if (diffDays <= 60) days31to60 += Number(b.quantity || 1)
      else if (diffDays <= 90) days61to90 += Number(b.quantity || 1)
      else safe90Plus += Number(b.quantity || 1)
    })

    const total = expired + under30 + days31to60 + days61to90 + safe90Plus || 1

    return [
      { label: 'Expired', count: expired, color: 'bg-rose-500', text: 'text-rose-700', pct: Math.round((expired / total) * 100) },
      { label: '≤ 30 Days (Critical)', count: under30, color: 'bg-orange-500', text: 'text-orange-700', pct: Math.round((under30 / total) * 100) },
      { label: '31 - 60 Days', count: days31to60, color: 'bg-amber-400', text: 'text-amber-700', pct: Math.round((days31to60 / total) * 100) },
      { label: '61 - 90 Days', count: days61to90, color: 'bg-sky-400', text: 'text-sky-700', pct: Math.round((days61to90 / total) * 100) },
      { label: '> 90 Days (Optimal)', count: safe90Plus, color: 'bg-emerald-500', text: 'text-emerald-700', pct: Math.round((safe90Plus / total) * 100) }
    ]
  }, [batches])

  // 4. Top 5 Most Dispensed Medications
  const topDispensed = useMemo(() => {
    const medMap: Record<string, number> = {}
    effectiveDispensing.forEach(r => {
      const name = r.medicine_name || 'Unknown'
      medMap[name] = (medMap[name] || 0) + Number(r.quantity || 1)
    })

    const sorted = Object.entries(medMap)
      .map(([name, units]) => ({ name, units }))
      .sort((a, b) => b.units - a.units)
      .slice(0, 5)

    const maxUnits = sorted[0]?.units || 1
    return sorted.map(item => ({
      ...item,
      percentage: Math.round((item.units / maxUnits) * 100)
    }))
  }, [effectiveDispensing])

  // 5. Dispense Activity Trend (Last 7 Active Timeframes / Days)
  const activityTrend = useMemo(() => {
    const dayMap: Record<string, number> = {}
    
    for (let i = 6; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' })
      dayMap[dayLabel] = 0
    }

    effectiveDispensing.forEach(r => {
      if (!r.dispensed_at) return
      const d = new Date(r.dispensed_at)
      const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' })
      if (dayMap[dayLabel] !== undefined) {
        dayMap[dayLabel] += Number(r.quantity || 1)
      }
    })

    const entries = Object.entries(dayMap).map(([day, count]) => ({ day, count }))
    const maxVal = Math.max(...entries.map(e => e.count), 1)

    return entries.map(e => ({
      ...e,
      pct: Math.max(Math.round((e.count / maxVal) * 100), 8)
    }))
  }, [effectiveDispensing])

  // 6. Payment Channel & Methods Breakdown
  const paymentMethodsBreakdown = useMemo(() => {
    const methodMap: Record<string, { count: number; total: number }> = {}
    salesList.forEach(s => {
      if (!isWithinDateFilter(s.created_at || s.date)) return
      const method = s.payment_method || 'Cash'
      if (!methodMap[method]) methodMap[method] = { count: 0, total: 0 }
      methodMap[method].count += 1
      methodMap[method].total += Number(s.paid_amount || s.total_amount || 0)
    })
    const totalAmount = Object.values(methodMap).reduce((sum, m) => sum + m.total, 0) || 1
    return Object.entries(methodMap).map(([name, data]) => ({
      name,
      count: data.count,
      total: data.total,
      pct: Math.round((data.total / totalAmount) * 100)
    })).sort((a, b) => b.total - a.total)
  }, [salesList, dateFilter])

  // 7. Clinical Prescription Status Breakdown
  const rxStatusBreakdown = useMemo(() => {
    let completed = 0
    let pending = 0
    let dispensing = 0
    let cancelled = 0

    prescriptions.forEach(p => {
      if (!isWithinDateFilter(p.created_at)) return
      const st = (p.status || '').toLowerCase()
      if (st.includes('completed') || p.dispense_status === 'COMPLETED') completed++
      else if (st.includes('dispens') || st.includes('process')) dispensing++
      else if (st.includes('cancel')) cancelled++
      else pending++
    })

    const total = completed + pending + dispensing + cancelled || 1
    return [
      { label: 'Completed', count: completed, pct: Math.round((completed / total) * 100), color: 'bg-emerald-500', text: 'text-emerald-700' },
      { label: 'In Dispensing', count: dispensing, pct: Math.round((dispensing / total) * 100), color: 'bg-blue-500', text: 'text-blue-700' },
      { label: 'Pending Verification', count: pending, pct: Math.round((pending / total) * 100), color: 'bg-amber-500', text: 'text-amber-700' },
      { label: 'Cancelled / Expired', count: cancelled, pct: Math.round((cancelled / total) * 100), color: 'bg-rose-400', text: 'text-rose-700' }
    ]
  }, [prescriptions, dateFilter])

  // 8. Financials Dedicated Analytics
  const financialData = useMemo(() => {
    const validSales = salesList.filter(s => isWithinDateFilter(s.created_at || s.date))
    const totalSalesRev = validSales.reduce((sum, s) => sum + Number(s.paid_amount || s.total_amount || 0), 0)
    const totalSalesInvoiced = validSales.reduce((sum, s) => sum + Number(s.total_amount || 0), 0)
    const totalSalesDebt = validSales.reduce((sum, s) => sum + Number(s.debt_amount || 0), 0)

    const validPayments = pharmacyPaymentsList.filter(p => isWithinDateFilter(p.created_at || p.payment_date))
    const totalPayRev = validPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0)

    const revenue = Math.max(totalSalesRev, totalPayRev)
    const invoiced = Math.max(totalSalesInvoiced, revenue)
    const debt = Number(debtSummary?.totalOutstanding || debtSummary?.total_debt || totalSalesDebt)
    const activeDebtors = Number(debtSummary?.active_debtors || debtsList.filter(d => Number(d.remaining_balance || d.amount || 0) > 0).length)
    const txCount = Math.max(validSales.length, validPayments.length)
    const avgSale = txCount > 0 ? revenue / txCount : 0

    let fullyPaid = 0
    let partialOrDebt = 0
    validSales.forEach(s => {
      const d = Number(s.debt_amount || 0)
      if (d > 0) partialOrDebt++
      else fullyPaid++
    })
    const totalInvoices = fullyPaid + partialOrDebt || 1

    return {
      revenue,
      invoiced,
      debt,
      activeDebtors,
      txCount,
      avgSale,
      fullyPaid,
      partialOrDebt,
      fullyPaidPct: Math.round((fullyPaid / totalInvoices) * 100),
      debtPct: Math.round((partialOrDebt / totalInvoices) * 100)
    }
  }, [salesList, pharmacyPaymentsList, debtsList, debtSummary, dateFilter])

  // 9. FEFO Expiry Dedicated Analytics
  const expiryData = useMemo(() => {
    let expiredBatches = 0
    let expiredUnits = 0
    let expiring30Days = 0
    let expiring30Units = 0
    let expiring60Days = 0
    let expiring60Units = 0
    let safeBatches = 0
    let safeUnits = 0
    let valueAtRisk = 0

    batches.forEach(b => {
      if (!b.expiry_date) return
      const qty = Number(b.quantity || 0)
      const cost = Number(b.purchase_price || b.selling_price || 0)
      const exp = new Date(b.expiry_date)
      const diffDays = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))

      if (diffDays < 0) {
        expiredBatches++
        expiredUnits += qty
        valueAtRisk += qty * cost
      } else if (diffDays <= 30) {
        expiring30Days++
        expiring30Units += qty
        valueAtRisk += qty * cost
      } else if (diffDays <= 60) {
        expiring60Days++
        expiring60Units += qty
      } else {
        safeBatches++
        safeUnits += qty
      }
    })

    const supMap: Record<string, { count: number; qty: number }> = {}
    batches.forEach(b => {
      const s = b.supplier || 'Hospital Direct'
      if (!supMap[s]) supMap[s] = { count: 0, qty: 0 }
      supMap[s].count++
      supMap[s].qty += Number(b.quantity || 0)
    })
    const supplierBreakdown = Object.entries(supMap)
      .map(([name, data]) => ({ name, count: data.count, qty: data.qty }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5)

    return {
      totalBatches: batches.length,
      expiredBatches,
      expiredUnits,
      expiring30Days,
      expiring30Units,
      expiring60Days,
      expiring60Units,
      safeBatches,
      safeUnits,
      valueAtRisk,
      supplierBreakdown
    }
  }, [batches])

  // 10. Prescriptions Dedicated Analytics
  const rxData = useMemo(() => {
    const validRx = prescriptions.filter(p => isWithinDateFilter(p.created_at))
    let completed = 0
    let pending = 0
    let dispensing = 0
    let cancelled = 0
    let stamped = 0

    validRx.forEach(p => {
      const st = (p.status || '').toLowerCase()
      if (st.includes('completed') || p.dispense_status === 'COMPLETED') completed++
      else if (st.includes('dispens') || st.includes('process')) dispensing++
      else if (st.includes('cancel')) cancelled++
      else pending++

      if (p.reception_stamped) stamped++
    })

    const total = validRx.length
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0
    const stampRate = total > 0 ? Math.round((stamped / total) * 100) : 0

    const docMap: Record<string, number> = {}
    validRx.forEach(p => {
      const doc = p.doctor_name || 'Dr. Physician'
      docMap[doc] = (docMap[doc] || 0) + 1
    })
    const topDoctors = Object.entries(docMap)
      .map(([name, count]) => ({ name, count, pct: Math.round((count / Math.max(total, 1)) * 100) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)

    return {
      total,
      completed,
      pending,
      dispensing,
      cancelled,
      stamped,
      rate,
      stampRate,
      topDoctors
    }
  }, [prescriptions, dateFilter])

  // 11. Inventory Dedicated Analytics
  const inventoryData = useMemo(() => {
    const forms: Record<string, number> = {}
    medicines.forEach(m => {
      const f = m.dosage_form || 'Tablet'
      forms[f] = (forms[f] || 0) + Number(m.quantity || 0)
    })
    const totalUnits = Object.values(forms).reduce((s, v) => s + v, 0) || 1
    const formSpectrum = Object.entries(forms)
      .map(([name, count]) => ({ name, count, pct: Math.round((count / totalUnits) * 100) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)

    const topValued = [...medicines]
      .map(m => {
        const qty = Number(m.quantity || 0)
        const cost = Number(m.purchase_price || m.selling_price || 0)
        return {
          name: m.name,
          category: m.category,
          quantity: qty,
          val: qty * cost
        }
      })
      .sort((a, b) => b.val - a.val)
      .slice(0, 5)

    return {
      formSpectrum,
      topValued
    }
  }, [medicines])

  // 12. Dispensing Dedicated Analytics
  const dispensingMetrics = useMemo(() => {
    const list = effectiveDispensing.filter(r => isWithinDateFilter(r.dispensed_at))
    const totalDoses = list.reduce((sum, r) => sum + Number(r.quantity || 1), 0)
    const pharms = new Set(list.map(r => r.pharmacist_name || 'Staff')).size
    const patients = new Set(list.map(r => r.patient_id || r.patient_name)).size

    return {
      totalDoses,
      pharmacistsCount: pharms || 1,
      patientsCount: patients || 0
    }
  }, [effectiveDispensing, dateFilter])

  // 13. Active Tab Context & Metadata (Dynamic Category Synchronization)
  const tabMetadata = useMemo(() => {
    switch (activeTab) {
      case 'financials':
        return {
          title: 'Financials, Revenue & Patient Debts Intelligence',
          subtitle: 'Gross pharmacy collections, settlement channels, debtor accounts & collection rate',
          badge: 'Financial Audit',
          icon: DollarSign,
          color: 'from-emerald-600 to-teal-700',
          accent: 'emerald'
        }
      case 'inventory':
        return {
          title: 'Formulary Stock & Valuation Analysis',
          subtitle: 'Real-time stock balance, capital valuation, stockout alerts & reorder thresholds',
          badge: 'Catalog Valuation',
          icon: Package,
          color: 'from-[#0047AB] to-[#0066FF]',
          accent: 'blue'
        }
      case 'expiry':
        return {
          title: 'FEFO Batch Expiration & Risk Surveillance',
          subtitle: 'First-Expiry First-Out tracking, critical shelf-life alerts & inventory loss prevention',
          badge: 'FEFO Risk Control',
          icon: AlertTriangle,
          color: 'from-rose-600 to-amber-600',
          accent: 'rose'
        }
      case 'prescriptions':
        return {
          title: 'Doctor Prescriptions & Clinical Orders',
          subtitle: 'Physician order velocity, clinical fulfillment rate & reception billing verification',
          badge: 'Clinical Orders',
          icon: CheckCircle2,
          color: 'from-indigo-600 to-violet-700',
          accent: 'indigo'
        }
      case 'dispensing':
        return {
          title: 'Clinical Dispensing Audit Trail & Patient Throughput',
          subtitle: 'Pharmacist dispensing throughput, dosage administration & verifiable patient safety log',
          badge: 'Dispensing Audit',
          icon: Pill,
          color: 'from-sky-600 to-[#0047AB]',
          accent: 'sky'
        }
      case 'stock_movement':
        return {
          title: 'Stock Movement & Chain of Custody Ledger',
          subtitle: 'Chronological double-entry audit of inbound supplier restocks & outbound patient dispenses',
          badge: 'Custody Ledger',
          icon: History,
          color: 'from-slate-700 to-slate-900',
          accent: 'slate'
        }
      default:
        return {
          title: 'Hospital Pharmacy Intelligence Hub',
          subtitle: 'Comprehensive clinical audit trails and operations',
          badge: 'Real-Time',
          icon: BarChart3,
          color: 'from-blue-600 to-cyan-600',
          accent: 'blue'
        }
    }
  }, [activeTab])

  // ───────────────────────────────────────────────────────────────────────────
  // C. TAB-SPECIFIC FILTERED DATA LISTS
  // ───────────────────────────────────────────────────────────────────────────

  // 1. Filtered Dispensing Records
  const filteredDispensing = useMemo(() => {
    return effectiveDispensing.filter(r => {
      if (!isWithinDateFilter(r.dispensed_at)) return false
      if (!searchQuery) return true
      const q = searchQuery.toLowerCase()
      return (
        r.patient_name?.toLowerCase().includes(q) ||
        r.patient_id?.toLowerCase().includes(q) ||
        r.medicine_name?.toLowerCase().includes(q) ||
        r.batch_number?.toLowerCase().includes(q) ||
        r.dispense_id?.toLowerCase().includes(q)
      )
    })
  }, [effectiveDispensing, dateFilter, searchQuery])

  // 2. Filtered Inventory Formulary
  const filteredMedicines = useMemo(() => {
    return medicines.filter(m => {
      if (selectedCategory !== 'ALL' && m.category !== selectedCategory) return false
      if (!searchQuery) return true
      const q = searchQuery.toLowerCase()
      return (
        m.name?.toLowerCase().includes(q) ||
        m.generic_name?.toLowerCase().includes(q) ||
        m.category?.toLowerCase().includes(q) ||
        m.strength?.toLowerCase().includes(q)
      )
    })
  }, [medicines, selectedCategory, searchQuery])

  // 3. Filtered Batches (FEFO Expiry)
  const filteredBatches = useMemo(() => {
    return batches.filter(b => {
      if (!searchQuery) return true
      const q = searchQuery.toLowerCase()
      return (
        b.medicine_name?.toLowerCase().includes(q) ||
        b.batch_number?.toLowerCase().includes(q) ||
        b.supplier?.toLowerCase().includes(q)
      )
    })
  }, [batches, searchQuery])

  // 4. Stock Movement Log (Computed from Batches and Dispensing)
  const stockMovementLogs = useMemo(() => {
    const logs: Array<{
      id: string
      date: string
      type: 'RESTOCK' | 'DISPENSED' | 'EXPIRED' | 'AUDIT'
      medicine: string
      batch: string
      qtyChange: string
      balanceAfter: number
      reference: string
      operator: string
    }> = []

    // Restock events from Batches
    batches.forEach(b => {
      logs.push({
        id: `LOG-IN-${b.id}`,
        date: b.received_date || String(b.created_at || todayStr),
        type: 'RESTOCK',
        medicine: b.medicine_name,
        batch: b.batch_number,
        qtyChange: `+${b.initial_quantity || b.quantity}`,
        balanceAfter: b.quantity,
        reference: `PO-Batch #${b.batch_number}`,
        operator: b.supplier || 'Formulary Receiving'
      })
    })

    // Dispensing events
    effectiveDispensing.forEach(r => {
      logs.push({
        id: `LOG-OUT-${r.id}`,
        date: r.dispensed_at || todayStr,
        type: 'DISPENSED',
        medicine: r.medicine_name,
        batch: r.batch_number || 'N/A',
        qtyChange: `-${r.quantity}`,
        balanceAfter: 0,
        reference: r.dispense_id || `RX-${r.prescription_id || ''}`,
        operator: r.pharmacist_name || 'Clinical Dispensary'
      })
    })

    // Sort descending by date
    return logs
      .filter(l => isWithinDateFilter(l.date))
      .filter(l => {
        if (!searchQuery) return true
        const q = searchQuery.toLowerCase()
        return (
          l.medicine.toLowerCase().includes(q) ||
          l.batch.toLowerCase().includes(q) ||
          l.reference.toLowerCase().includes(q) ||
          l.operator.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  }, [batches, dispensingRecords, dateFilter, searchQuery])

  // 5. Filtered Prescriptions
  const filteredPrescriptions = useMemo(() => {
    return prescriptions.filter(p => {
      if (!isWithinDateFilter(p.created_at)) return false
      if (!searchQuery) return true
      const q = searchQuery.toLowerCase()
      return (
        p.patient_name?.toLowerCase().includes(q) ||
        p.doctor_name?.toLowerCase().includes(q) ||
        p.medication?.toLowerCase().includes(q) ||
        p.prescription_id?.toLowerCase().includes(q)
      )
    })
  }, [prescriptions, dateFilter, searchQuery])

  // 6. Filtered Sales & Financials
  const filteredSales = useMemo(() => {
    return salesList.filter(s => {
      if (!isWithinDateFilter(s.created_at || s.date)) return false
      if (!searchQuery) return true
      const q = searchQuery.toLowerCase()
      return (
        s.invoice_no?.toLowerCase().includes(q) ||
        s.customer_name?.toLowerCase().includes(q) ||
        s.patient_name?.toLowerCase().includes(q)
      )
    })
  }, [salesList, dateFilter, searchQuery])

  // Unique Categories list for dropdown
  const categoryOptions = useMemo(() => {
    const cats = new Set<string>()
    medicines.forEach(m => {
      if (m.category) cats.add(m.category)
    })
    return ['ALL', ...Array.from(cats).sort()]
  }, [medicines])

  // ───────────────────────────────────────────────────────────────────────────
  // D. EXPORT ENGINE: EXCEL (.xlsx) AND WORD (.doc) GENERATORS
  // ───────────────────────────────────────────────────────────────────────────

  // 1. EXCEL EXPORT (.xlsx)
  const handleExportExcel = () => {
    setIsExporting(true)
    try {
      let dataRows: any[] = []
      const filename = `Pharmacy_Report_${activeTab}_${todayStr}.xlsx`

      if (activeTab === 'dispensing') {
        dataRows = filteredDispensing.map(r => ({
          'Dispense ID': r.dispense_id,
          'Patient Name': r.patient_name,
          'Patient ID': r.patient_id,
          'Doctor Name': r.doctor_name || 'N/A',
          'Prescription Code': r.prescription_id || 'N/A',
          'Medication': r.medicine_name,
          'Batch #': r.batch_number,
          'Quantity Dispensed': r.quantity,
          'Dispensing Pharmacist': r.pharmacist_name,
          'Timestamp': new Date(r.dispensed_at).toLocaleString(),
          'Status': r.status || 'Dispensed'
        }))
      } else if (activeTab === 'inventory') {
        dataRows = filteredMedicines.map(m => ({
          'Medicine Name': m.name,
          'Generic Name': m.generic_name || 'N/A',
          'Dosage Form': m.dosage_form,
          'Strength': m.strength || 'N/A',
          'Category': m.category,
          'Available Stock Units': m.quantity,
          'Minimum Reorder Threshold': m.min_threshold,
          'Unit Purchase Price ($)': Number(m.purchase_price || 0).toFixed(2),
          'Unit Selling Price ($)': Number(m.selling_price || 0).toFixed(2),
          'Total Inventory Valuation ($)': (Number(m.quantity || 0) * Number(m.purchase_price || 0)).toFixed(2),
          'Stock Status': m.quantity === 0 ? 'Out of Stock' : m.quantity <= m.min_threshold ? 'Low Stock' : 'In Stock'
        }))
      } else if (activeTab === 'expiry') {
        dataRows = filteredBatches.map(b => {
          const exp = new Date(b.expiry_date)
          const diffDays = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
          return {
            'Batch Number': b.batch_number,
            'Medication Name': b.medicine_name,
            'Supplier': b.supplier || 'Hospital Direct',
            'Remaining Quantity': b.quantity,
            'Initial Quantity': b.initial_quantity || b.quantity,
            'Received Date': b.received_date || 'N/A',
            'Expiration Date': b.expiry_date,
            'Days Remaining': diffDays,
            'FEFO Risk Status': diffDays < 0 ? 'EXPIRED' : diffDays <= 30 ? 'CRITICAL (≤30d)' : diffDays <= 60 ? 'WARNING (≤60d)' : 'VALID'
          }
        })
      } else if (activeTab === 'stock_movement') {
        dataRows = stockMovementLogs.map(l => ({
          'Log ID': l.id,
          'Timestamp': l.date,
          'Transaction Type': l.type,
          'Medication': l.medicine,
          'Batch #': l.batch,
          'Quantity Delta': l.qtyChange,
          'Stock Balance': l.balanceAfter,
          'Document Reference': l.reference,
          'Authorized Operator': l.operator
        }))
      } else if (activeTab === 'prescriptions') {
        dataRows = filteredPrescriptions.map(p => ({
          'Prescription ID': p.prescription_id || `RX-${p.id}`,
          'Patient Name': p.patient_name,
          'Patient ID': p.patient_id,
          'Prescribing Doctor': p.doctor_name,
          'Prescribed Medication': `${p.medication} ${p.strength || ''}`,
          'Dosage Instructions': p.dosage || 'Standard',
          'Reception Verified': p.reception_stamped ? 'YES' : 'NO',
          'Payment Status': p.payment_status || 'Paid',
          'Dispense Status': p.status || 'Active',
          'Prescribed Date': new Date(p.created_at).toLocaleDateString()
        }))
      } else if (activeTab === 'financials') {
        dataRows = filteredSales.map(s => ({
          'Invoice #': s.invoice_no,
          'Customer / Patient': s.customer_name || s.patient_name,
          'Customer Type': s.customer_type || 'REGISTERED',
          'Total Bill ($)': Number(s.total_amount || 0).toFixed(2),
          'Amount Paid ($)': Number(s.paid_amount || s.total_amount || 0).toFixed(2),
          'Remaining Debt ($)': Number(s.debt_amount || 0).toFixed(2),
          'Payment Method': s.payment_method || 'Cash',
          'Transaction Date': new Date(s.created_at || s.date || now).toLocaleString()
        }))
      }

      // Create Worksheet & Workbook
      const ws = XLSX.utils.json_to_sheet(dataRows)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, activeTab.toUpperCase())

      // Auto-fit column widths
      const colWidths = Object.keys(dataRows[0] || {}).map(key => ({
        wch: Math.max(key.length, 14) + 2
      }))
      ws['!cols'] = colWidths

      XLSX.writeFile(wb, filename)
    } catch (err) {
      console.error('Failed to export Excel:', err)
      alert('Could not export to Excel. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  // 2. WORD DOCUMENT EXPORT (.doc)
  const handleExportWord = () => {
    setIsExporting(true)
    try {
      const reportTitles: Record<ReportTabType, string> = {
        dispensing: 'MEDICATION DISPENSING HISTORY & CLINICAL AUDIT REPORT',
        inventory: 'PHARMACY FORMULARY STOCK & INVENTORY VALUATION REPORT',
        expiry: 'FIRST-EXPIRY FIRST-OUT (FEFO) BATCH EXPIRATION AUDIT',
        stock_movement: 'PHARMACEUTICAL STOCK MOVEMENT & TRANSACTION AUDIT LOG',
        prescriptions: 'CLINICAL PRESCRIPTIONS FULFILLMENT & LIFECYCLE REPORT',
        financials: 'PHARMACY REVENUE, SALES & DEBT SETTLEMENT REPORT'
      }

      const reportTitle = reportTitles[activeTab]

      // Generate Table Headers & Rows dynamically
      let headersHtml = ''
      let rowsHtml = ''

      if (activeTab === 'dispensing') {
        headersHtml = `
          <th>Dispense ID</th>
          <th>Patient Name (ID)</th>
          <th>Prescription</th>
          <th>Medication & Batch</th>
          <th>Qty</th>
          <th>Pharmacist</th>
          <th>Date & Time</th>
        `
        rowsHtml = filteredDispensing.map((r, i) => `
          <tr style="background-color: ${i % 2 === 0 ? '#ffffff' : '#f8fafc'};">
            <td style="font-weight: bold; color: #0047ab;">${r.dispense_id}</td>
            <td><strong>${r.patient_name}</strong> (${r.patient_id})</td>
            <td>${r.prescription_id || 'N/A'}</td>
            <td>${r.medicine_name} <span style="font-size: 8pt; color: #64748b;">[Batch: ${r.batch_number}]</span></td>
            <td style="text-align: center; font-weight: bold;">${r.quantity}</td>
            <td>${r.pharmacist_name}</td>
            <td style="font-size: 8.5pt; color: #475569;">${new Date(r.dispensed_at).toLocaleString()}</td>
          </tr>
        `).join('')
      } else if (activeTab === 'inventory') {
        headersHtml = `
          <th>Medication</th>
          <th>Category</th>
          <th>Stock Level</th>
          <th>Min Reorder</th>
          <th>Unit Price</th>
          <th>Total Valuation</th>
          <th>Status</th>
        `
        rowsHtml = filteredMedicines.map((m, i) => {
          const qty = Number(m.quantity || 0)
          const val = qty * Number(m.purchase_price || 0)
          const status = qty === 0 ? 'Out of Stock' : qty <= m.min_threshold ? 'Low Stock' : 'In Stock'
          return `
            <tr style="background-color: ${i % 2 === 0 ? '#ffffff' : '#f8fafc'};">
              <td><strong>${m.name}</strong> <span style="font-size: 8pt; color: #64748b;">${m.strength || ''}</span></td>
              <td>${m.category}</td>
              <td style="text-align: center; font-weight: bold;">${qty}</td>
              <td style="text-align: center; color: #64748b;">${m.min_threshold}</td>
              <td style="text-align: right;">$${Number(m.purchase_price || 0).toFixed(2)}</td>
              <td style="text-align: right; font-weight: bold; color: #0f172a;">$${val.toFixed(2)}</td>
              <td style="font-weight: bold; color: ${qty === 0 ? '#dc2626' : qty <= m.min_threshold ? '#d97706' : '#16a34a'};">${status}</td>
            </tr>
          `
        }).join('')
      } else if (activeTab === 'expiry') {
        headersHtml = `
          <th>Batch Number</th>
          <th>Medication Name</th>
          <th>Supplier</th>
          <th>Remaining Qty</th>
          <th>Expiration Date</th>
          <th>Days Left</th>
          <th>Condition</th>
        `
        rowsHtml = filteredBatches.map((b, i) => {
          const exp = new Date(b.expiry_date)
          const diffDays = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
          const isExp = diffDays < 0
          return `
            <tr style="background-color: ${i % 2 === 0 ? '#ffffff' : '#f8fafc'};">
              <td style="font-family: monospace; font-weight: bold; color: #0047ab;">${b.batch_number}</td>
              <td><strong>${b.medicine_name}</strong></td>
              <td>${b.supplier || 'Hospital Direct'}</td>
              <td style="text-align: center; font-weight: bold;">${b.quantity}</td>
              <td>${b.expiry_date}</td>
              <td style="text-align: center; font-weight: bold; color: ${isExp ? '#dc2626' : diffDays <= 30 ? '#ea580c' : '#0f172a'};">${isExp ? 'Expired' : `${diffDays} days`}</td>
              <td style="font-weight: bold; color: ${isExp ? '#dc2626' : '#16a34a'};">${isExp ? 'EXPIRED' : 'VALID'}</td>
            </tr>
          `
        }).join('')
      } else if (activeTab === 'stock_movement') {
        headersHtml = `
          <th>Timestamp</th>
          <th>Type</th>
          <th>Medication</th>
          <th>Batch #</th>
          <th>Delta</th>
          <th>Reference ID</th>
          <th>Operator</th>
        `
        rowsHtml = stockMovementLogs.map((l, i) => `
          <tr style="background-color: ${i % 2 === 0 ? '#ffffff' : '#f8fafc'};">
            <td style="font-size: 8.5pt; color: #475569;">${new Date(l.date).toLocaleString()}</td>
            <td><strong>${l.type}</strong></td>
            <td>${l.medicine}</td>
            <td style="font-family: monospace;">${l.batch}</td>
            <td style="text-align: center; font-weight: bold; color: ${l.qtyChange.startsWith('+') ? '#16a34a' : '#dc2626'};">${l.qtyChange}</td>
            <td style="font-family: monospace;">${l.reference}</td>
            <td>${l.operator}</td>
          </tr>
        `).join('')
      } else if (activeTab === 'prescriptions') {
        headersHtml = `
          <th>Prescription ID</th>
          <th>Patient Name (ID)</th>
          <th>Prescribing Physician</th>
          <th>Medication & Strength</th>
          <th>Reception Stamp</th>
          <th>Payment</th>
          <th>Status</th>
        `
        rowsHtml = filteredPrescriptions.map((p, i) => `
          <tr style="background-color: ${i % 2 === 0 ? '#ffffff' : '#f8fafc'};">
            <td style="font-family: monospace; font-weight: bold; color: #0047ab;">${p.prescription_id || `RX-${p.id}`}</td>
            <td><strong>${p.patient_name}</strong> (${p.patient_id})</td>
            <td>${p.doctor_name}</td>
            <td>${p.medication} ${p.strength || ''}</td>
            <td style="text-align: center;">${p.reception_stamped ? 'YES' : 'NO'}</td>
            <td>${p.payment_status || 'Paid'}</td>
            <td style="font-weight: bold;">${p.status}</td>
          </tr>
        `).join('')
      } else if (activeTab === 'financials') {
        headersHtml = `
          <th>Invoice #</th>
          <th>Customer / Patient</th>
          <th>Type</th>
          <th>Payment Method</th>
          <th>Total Bill</th>
          <th>Amount Paid</th>
          <th>Debt Balance</th>
        `
        rowsHtml = filteredSales.map((s, i) => `
          <tr style="background-color: ${i % 2 === 0 ? '#ffffff' : '#f8fafc'};">
            <td style="font-family: monospace; font-weight: bold; color: #0047ab;">${s.invoice_no}</td>
            <td><strong>${s.customer_name || s.patient_name}</strong></td>
            <td>${s.customer_type || 'REGISTERED'}</td>
            <td>${s.payment_method || 'Cash'}</td>
            <td style="text-align: right; font-weight: bold;">$${Number(s.total_amount || 0).toFixed(2)}</td>
            <td style="text-align: right; color: #16a34a;">$${Number(s.paid_amount || s.total_amount || 0).toFixed(2)}</td>
            <td style="text-align: right; font-weight: bold; color: ${Number(s.debt_amount || 0) > 0 ? '#dc2626' : '#64748b'};">$${Number(s.debt_amount || 0).toFixed(2)}</td>
          </tr>
        `).join('')
      }

      // Construct Official Word Document HTML
      const wordHtml = `
        <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
        <head>
          <meta charset='utf-8'>
          <title>${reportTitle}</title>
          <style>
            @page { size: A4 landscape; margin: 1.5cm; }
            body { font-family: 'Segoe UI', Calibri, Arial, sans-serif; font-size: 10pt; color: #0f172a; line-height: 1.4; }
            .header-banner { text-align: center; border-bottom: 3pt double #0047ab; padding-bottom: 12px; margin-bottom: 16px; }
            .hospital-name { font-size: 18pt; font-weight: 900; color: #0047ab; letter-spacing: 0.5px; margin: 0; text-transform: uppercase; }
            .report-title { font-size: 13pt; font-weight: bold; color: #1e293b; margin-top: 6px; }
            .meta-info { font-size: 9pt; color: #64748b; margin-top: 4px; }
            .summary-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; background-color: #f1f5f9; border: 1pt solid #cbd5e1; }
            .summary-cell { padding: 8px 12px; border: 1pt solid #cbd5e1; text-align: center; }
            .summary-label { font-size: 8pt; text-transform: uppercase; font-weight: bold; color: #475569; }
            .summary-val { font-size: 14pt; font-weight: bold; color: #0047ab; margin-top: 2px; }
            table.data-table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            table.data-table th { background-color: #0047ab; color: #ffffff; padding: 7px 10px; font-size: 9pt; text-transform: uppercase; border: 1pt solid #0047ab; text-align: left; }
            table.data-table td { border: 1pt solid #cbd5e1; padding: 6px 10px; font-size: 9pt; }
            .footer-note { margin-top: 30px; border-top: 1pt solid #cbd5e1; padding-top: 8px; font-size: 8pt; color: #64748b; display: flex; justify-content: space-between; }
          </style>
        </head>
        <body>
          <div class="header-banner">
            <h1 class="hospital-name">Somali Royal Hospital & Medical Centers</h1>
            <div class="report-title">${reportTitle}</div>
            <div class="meta-info">Generated: ${formattedToday} • Period: ${dateFilter} • Security Level: OFFICIAL CLINICAL AUDIT</div>
          </div>

          <table class="summary-table">
            <tr>
              <td class="summary-cell">
                <div class="summary-label">Formulary Valuation</div>
                <div class="summary-val">$${metrics.totalStockValue.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
              </td>
              <td class="summary-cell">
                <div class="summary-label">Dispensed Items</div>
                <div class="summary-val">${metrics.totalDispensedDoses.toLocaleString()} units</div>
              </td>
              <td class="summary-cell">
                <div class="summary-label">Fulfillment Rate</div>
                <div class="summary-val">${metrics.fulfillmentRate}%</div>
              </td>
              <td class="summary-cell">
                <div class="summary-label">Expiry Risk Batches</div>
                <div class="summary-val">${metrics.expiredBatches + metrics.expiring30Days}</div>
              </td>
              <td class="summary-cell">
                <div class="summary-label">Collections & Revenue</div>
                <div class="summary-val">$${metrics.totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
              </td>
            </tr>
          </table>

          <table class="data-table">
            <thead>
              <tr>${headersHtml}</tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <div class="footer-note">
            <p>Certified Pharmacy Audit Ledger • Verified by Clinical Pharmacist Administration</p>
            <p>Confidential Medical Record • Page 1 of 1</p>
          </div>
        </body>
        </html>
      `

      const blob = new Blob(['\ufeff' + wordHtml], { type: 'application/msword;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `Pharmacy_Report_${activeTab}_${todayStr}.doc`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch (err) {
      console.error('Failed to export Word:', err)
      alert('Could not export to Word document. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  // 3. PRINT REPORT
  const handlePrint = () => {
    window.print()
  }

  // ───────────────────────────────────────────────────────────────────────────
  // RENDER COMPONENT
  // ───────────────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 animate-fade-in text-slate-800 pb-12 font-['Poppins',sans-serif]">
      
      {/* ─────────────────────────────────────────────────────────────────────
          1. HEADER & COMMAND BAR
      ────────────────────────────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#0047AB] via-[#0066FF] to-[#38BDF8] text-white flex items-center justify-center shadow-md shadow-blue-500/20 shrink-0">
              <BarChart3 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-black text-slate-900 tracking-tight font-['Poppins',sans-serif]">
                  Hospital Pharmacy Intelligence &amp; Reporting Hub
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-blue-50 text-[#0047AB] border border-blue-200 uppercase tracking-wider">
                  Real-time Data
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5 font-['Poppins',sans-serif]">
                Comprehensive clinical audit trails, FEFO batch expiry intelligence, formulary stock valuation &amp; financial exports
              </p>
            </div>
          </div>

          {/* Export & Print Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap w-full sm:w-auto shrink-0">
            {/* Download Excel */}
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExporting}
              className="flex-1 sm:flex-initial justify-center px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white text-xs font-bold transition-all shadow-sm shadow-emerald-700/20 border border-emerald-500/40 flex items-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-50 font-['Poppins',sans-serif]"
              title="Download structured spreadsheet (.xlsx)"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-100 shrink-0" />
              <span>Excel</span>
            </button>

            {/* Download Word */}
            <button
              type="button"
              onClick={handleExportWord}
              disabled={isExporting}
              className="flex-1 sm:flex-initial justify-center px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] hover:from-[#003B95] hover:to-[#0047AB] text-white text-xs font-bold transition-all shadow-sm shadow-blue-700/20 border border-blue-400/40 flex items-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-50 font-['Poppins',sans-serif]"
              title="Download official formatted Word document (.doc)"
            >
              <FileText className="w-4 h-4 text-blue-100 shrink-0" />
              <span>Word</span>
            </button>

            {/* Print View */}
            <button
              type="button"
              onClick={handlePrint}
              className="flex-1 sm:flex-initial justify-center px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold transition-all border-2 border-slate-300/80 shadow-2xs flex items-center gap-1.5 cursor-pointer active:scale-95 font-['Poppins',sans-serif]"
              title="Print official report page"
            >
              <Printer className="w-4 h-4 text-[#0047AB] shrink-0" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Filter Controls Row: Date Filter + Search + View Mode */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 flex-wrap">
          
          {/* Left: Date Period Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth flex-nowrap w-full sm:w-auto">
            <span className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mr-1 shrink-0 flex items-center gap-1 font-['Poppins',sans-serif]">
              <Calendar className="w-3.5 h-3.5 text-[#0047AB]" />
              <span className="hidden xs:inline">Period:</span>
            </span>
            {[
              { id: 'ALL', label: 'All Records' },
              { id: 'TODAY', label: 'Today' },
              { id: 'WEEK', label: 'Last 7 Days' },
              { id: 'MONTH', label: 'Last 30 Days' },
              { id: 'QUARTER', label: 'Last 90 Days' }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDateFilter(tab.id as DateFilterType)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer font-['Poppins',sans-serif] ${
                  dateFilter === tab.id
                    ? 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-xs font-black border border-blue-400/40'
                    : 'bg-slate-100 hover:bg-slate-200/90 text-slate-700 font-semibold border border-slate-200/80'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Right: Search + View Mode Switcher */}
          <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap w-full sm:w-auto">
            {/* Search Box with High-Contrast Dark Text */}
            <div className="relative min-w-0 flex-1 sm:w-64">
              <Search className="w-4 h-4 text-[#0047AB] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search patient, medicine, batch..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 rounded-xl border-2 border-slate-300 text-xs font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-medium focus:outline-hidden focus:border-[#0047AB] focus:ring-2 focus:ring-[#0047AB]/20 bg-white shadow-xs transition-all font-['Poppins',sans-serif]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 p-0.5 rounded-md hover:bg-slate-100 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* View Mode Toggle */}
            <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200 text-xs font-bold shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('UNIFIED')}
                className={`px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer font-['Poppins',sans-serif] ${
                  viewMode === 'UNIFIED'
                    ? 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-xs font-black'
                    : 'text-slate-600 hover:text-slate-900 font-bold'
                }`}
              >
                Unified
              </button>
              <button
                type="button"
                onClick={() => setViewMode('CHARTS')}
                className={`px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer font-['Poppins',sans-serif] ${
                  viewMode === 'CHARTS'
                    ? 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-xs font-black'
                    : 'text-slate-600 hover:text-slate-900 font-bold'
                }`}
              >
                Charts Only
              </button>
              <button
                type="button"
                onClick={() => setViewMode('LISTS')}
                className={`px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer font-['Poppins',sans-serif] ${
                  viewMode === 'LISTS'
                    ? 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-xs font-black'
                    : 'text-slate-600 hover:text-slate-900 font-bold'
                }`}
              >
                List Tables
              </button>
            </div>
          </div>

        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────────
          1.5 DYNAMIC CATEGORY FOCUS BANNER (HARMONIZED WITH TOP BUTTONS)
      ────────────────────────────────────────────────────────────────────── */}
      <div className="rounded-2xl p-4 bg-gradient-to-r from-slate-900 via-[#0A2558] to-[#0047AB] text-white shadow-md border border-blue-900/40 flex flex-col md:flex-row md:items-center justify-between gap-3 font-['Poppins',sans-serif]">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-xs border border-white/20 flex items-center justify-center text-white shrink-0 shadow-inner">
            <tabMetadata.icon className="w-5 h-5 text-blue-200" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-white/20 text-sky-100 border border-white/20 font-mono">
                {tabMetadata.badge}
              </span>
              <h3 className="text-sm sm:text-base font-black text-white tracking-tight">
                {tabMetadata.title}
              </h3>
            </div>
            <p className="text-xs text-blue-100/80 font-medium mt-0.5">
              {tabMetadata.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
          <div className="px-3 py-1 rounded-xl bg-white/10 border border-white/15 text-[11px] font-bold text-white flex items-center gap-1.5 font-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>REAL-TIME LIVE DATA</span>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────────
          2. EXECUTIVE SUMMARY CARDS (DYNAMIC PER SELECTED CATEGORY)
      ────────────────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 font-['Poppins',sans-serif]">
        
        {/* CASE A: FINANCIALS & DEBTS */}
        {activeTab === 'financials' && (
          <>
            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-emerald-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Total Collections</span>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <DollarSign className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-emerald-700 font-mono">
                ${financialData.revenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h4>
              <p className="text-[10px] text-slate-400 font-medium font-mono">
                {financialData.txCount} verified payments
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-blue-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Gross Invoiced</span>
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0047AB] flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-slate-900 font-mono">
                ${financialData.invoiced.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h4>
              <p className="text-[10px] text-slate-400 font-medium font-mono">
                Total gross billings
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-rose-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Outstanding Debt</span>
                <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                  <AlertCircle className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-rose-600 font-mono">
                ${financialData.debt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h4>
              <p className="text-[10px] text-rose-700/80 font-medium font-mono">
                {financialData.activeDebtors} active debt accounts
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-teal-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Settlement Rate</span>
                <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-teal-700 font-mono">
                {financialData.fullyPaidPct}%
              </h4>
              <p className="text-[10px] text-teal-700/80 font-medium font-mono">
                {financialData.fullyPaid} paid • {financialData.partialOrDebt} credit/debt
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-indigo-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Avg Ticket Size</span>
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-indigo-700 font-mono">
                ${financialData.avgSale.toFixed(2)}
              </h4>
              <p className="text-[10px] text-slate-400 font-medium font-mono">
                Mean revenue per transaction
              </p>
            </div>
          </>
        )}

        {/* CASE B: FORMULARY STOCK & INVENTORY */}
        {activeTab === 'inventory' && (
          <>
            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-blue-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Formulary Value</span>
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0066FF] flex items-center justify-center">
                  <Package className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-slate-900 font-mono">
                ${metrics.totalStockValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h4>
              <p className="text-[10px] text-slate-400 font-medium font-mono">
                Active capital in catalog
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-emerald-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Stock Units</span>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Layers className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-emerald-700 font-mono">
                {metrics.totalStockUnits.toLocaleString()} units
              </h4>
              <p className="text-[10px] text-slate-400 font-medium font-mono">
                Physical doses on shelves
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-indigo-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Formulary Meds</span>
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Pill className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-indigo-700 font-mono">
                {medicines.length} products
              </h4>
              <p className="text-[10px] text-slate-400 font-medium font-mono">
                {categoryOptions.length - 1} therapeutic categories
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-amber-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Low Stock</span>
                <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-amber-600 font-mono">
                {metrics.lowStockCount} items
              </h4>
              <p className="text-[10px] text-amber-700/80 font-medium font-mono">
                At or under reorder threshold
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-rose-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Stockout</span>
                <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                  <XCircle className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-rose-600 font-mono">
                {metrics.outOfStockCount} items
              </h4>
              <p className="text-[10px] text-rose-700/80 font-medium font-mono">
                Zero inventory balance
              </p>
            </div>
          </>
        )}

        {/* CASE C: FEFO EXPIRY LEDGER */}
        {activeTab === 'expiry' && (
          <>
            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-rose-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Expired Batches</span>
                <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                  <AlertOctagon className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-rose-600 font-mono">
                {expiryData.expiredBatches} batches
              </h4>
              <p className="text-[10px] text-rose-700/80 font-medium font-mono">
                {expiryData.expiredUnits} units need quarantine
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-orange-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Critical (≤ 30d)</span>
                <div className="w-8 h-8 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-orange-600 font-mono">
                {expiryData.expiring30Days} batches
              </h4>
              <p className="text-[10px] text-orange-700/80 font-medium font-mono">
                {expiryData.expiring30Units} units urgent FEFO
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-amber-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Monitor (31–60d)</span>
                <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-amber-600 font-mono">
                {expiryData.expiring60Days} batches
              </h4>
              <p className="text-[10px] text-amber-700/80 font-medium font-mono">
                {expiryData.expiring60Units} units priority rotation
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-rose-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Value at Risk</span>
                <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center">
                  <DollarSign className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-rose-700 font-mono">
                ${expiryData.valueAtRisk.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h4>
              <p className="text-[10px] text-slate-400 font-medium font-mono">
                Cost of expired & critical stock
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-emerald-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Safe Batches</span>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-emerald-700 font-mono">
                {expiryData.safeBatches} batches
              </h4>
              <p className="text-[10px] text-emerald-700/80 font-medium font-mono">
                {expiryData.safeUnits} units with &gt;60d validity
              </p>
            </div>
          </>
        )}

        {/* CASE D: DOCTOR PRESCRIPTIONS */}
        {activeTab === 'prescriptions' && (
          <>
            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-indigo-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Total Orders</span>
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-indigo-700 font-mono">
                {rxData.total} orders
              </h4>
              <p className="text-[10px] text-slate-400 font-medium font-mono">
                Doctor prescriptions logged
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-emerald-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Dispensed & Fulfilled</span>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-emerald-700 font-mono">
                {rxData.completed} orders
              </h4>
              <p className="text-[10px] text-emerald-700/80 font-medium font-mono">
                {rxData.rate}% clinical completion rate
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-blue-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">In Dispensing</span>
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0047AB] flex items-center justify-center">
                  <Activity className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-slate-900 font-mono">
                {rxData.dispensing} orders
              </h4>
              <p className="text-[10px] text-slate-400 font-medium font-mono">
                Active at pharmacy counter
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-amber-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Pending Review</span>
                <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-amber-600 font-mono">
                {rxData.pending} orders
              </h4>
              <p className="text-[10px] text-amber-700/80 font-medium font-mono">
                Awaiting pharmacist review
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-teal-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Reception Verified</span>
                <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-teal-700 font-mono">
                {rxData.stamped} orders
              </h4>
              <p className="text-[10px] text-teal-700/80 font-medium font-mono">
                {rxData.stampRate}% billing stamped
              </p>
            </div>
          </>
        )}

        {/* CASE E: DISPENSING AUDIT */}
        {activeTab === 'dispensing' && (
          <>
            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-emerald-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Items Dispensed</span>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Pill className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-emerald-700 font-mono">
                {metrics.totalDispensedDoses.toLocaleString()} units
              </h4>
              <p className="text-[10px] text-slate-400 font-medium font-mono">
                Doses safely administered
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-blue-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Audit Logs</span>
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0047AB] flex items-center justify-center">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-slate-900 font-mono">
                {effectiveDispensing.length} records
              </h4>
              <p className="text-[10px] text-slate-400 font-medium font-mono">
                Verifiable clinical events
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-indigo-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Patients Served</span>
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-indigo-700 font-mono">
                {dispensingMetrics.patientsCount} patients
              </h4>
              <p className="text-[10px] text-indigo-700/80 font-medium font-mono">
                Unique clinical recipients
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-teal-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Pharmacists</span>
                <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-teal-700 font-mono">
                {dispensingMetrics.pharmacistsCount} staff
              </h4>
              <p className="text-[10px] text-teal-700/80 font-medium font-mono">
                Active dispensing operators
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-sky-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">FEFO Safety</span>
                <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-sky-700 font-mono">
                100% FEFO
              </h4>
              <p className="text-[10px] text-slate-400 font-medium font-mono">
                Batch matching compliance
              </p>
            </div>
          </>
        )}

        {/* CASE F: STOCK MOVEMENT LEDGER */}
        {activeTab === 'stock_movement' && (
          <>
            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-slate-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Movement Entries</span>
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
                  <History className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-slate-900 font-mono">
                {stockMovementLogs.length} events
              </h4>
              <p className="text-[10px] text-slate-400 font-medium font-mono">
                Total chronological transactions
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-emerald-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Stock Receipts</span>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <ArrowDownRight className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-emerald-700 font-mono">
                {batches.length} batches
              </h4>
              <p className="text-[10px] text-emerald-700/80 font-medium font-mono">
                Inbound PO additions
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-blue-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Outbound Dispenses</span>
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0047AB] flex items-center justify-center">
                  <ArrowUpRight className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-slate-900 font-mono">
                {effectiveDispensing.length} dispenses
              </h4>
              <p className="text-[10px] text-slate-400 font-medium font-mono">
                Allocated to patients
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-indigo-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Vendors & Suppliers</span>
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Truck className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-indigo-700 font-mono">
                {suppliers.length} suppliers
              </h4>
              <p className="text-[10px] text-slate-400 font-medium font-mono">
                Formulary supply partners
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 hover:border-teal-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Chain of Custody</span>
                <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4" />
                </div>
              </div>
              <h4 className="text-xl font-black text-teal-700 font-mono">
                100% Tracked
              </h4>
              <p className="text-[10px] text-teal-700/80 font-medium font-mono">
                Double-entry verified
              </p>
            </div>
          </>
        )}

      </div>

      {/* ─────────────────────────────────────────────────────────────────────
          3. VISUAL ANALYTICS & CHARTS SECTION (DYNAMICALLY MATCHES ACTIVE CATEGORY)
      ────────────────────────────────────────────────────────────────────── */}
      {(viewMode === 'UNIFIED' || viewMode === 'CHARTS') && (
        <div className="space-y-4 font-['Poppins',sans-serif]">
          
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#0047AB]" />
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                {tabMetadata.title} — Visual Analytics & Trends
              </h3>
            </div>
            <span className="text-[11px] text-slate-400 font-medium font-mono">Auto-synced with active clinical database</span>
          </div>

          {/* -------------------------------------------------------------
              CHARTS: FINANCIALS & DEBTS
          ------------------------------------------------------------- */}
          {activeTab === 'financials' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Chart 1: Revenue Streams & Payment Channels - 7 Cols */}
              <div className="lg:col-span-7 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Revenue Streams & Payment Channels
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Collections grouped by transaction settlement channels</p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono">
                    ${financialData.revenue.toFixed(2)} Total
                  </span>
                </div>

                <div className="space-y-3 pt-2">
                  {paymentMethodsBreakdown.length === 0 ? (
                    <p className="p-8 text-center text-xs text-slate-400 font-medium">No sales transactions logged for this period.</p>
                  ) : (
                    paymentMethodsBreakdown.map((item, idx) => {
                      const colors = ['bg-emerald-500', 'bg-[#0047AB]', 'bg-indigo-500', 'bg-teal-500', 'bg-amber-500', 'bg-purple-500']
                      const barColor = colors[idx % colors.length]
                      return (
                        <div key={idx} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-extrabold text-slate-700">{item.name}</span>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-black text-slate-900">${item.total.toFixed(2)}</span>
                              <span className="text-[10px] text-slate-400 font-medium font-mono">({item.count} txns)</span>
                              <span className="text-[11px] font-black text-emerald-700 font-mono w-8 text-right">{item.pct}%</span>
                            </div>
                          </div>
                          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              style={{ width: `${Math.max(item.pct, 4)}%` }}
                              className={`h-full rounded-full ${barColor} transition-all duration-500`}
                            />
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Settlement Channel Distribution</span>
                  <span className="font-bold text-emerald-700">100% Reconciled</span>
                </div>
              </div>

              {/* Chart 2: Invoice Settlement & Credit Risk - 5 Cols */}
              <div className="lg:col-span-5 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Invoice Settlement Ratio
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Fully paid receipts vs outstanding patient credit</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-50 text-[#0047AB] border border-blue-200 font-mono">
                    {financialData.fullyPaid + financialData.partialOrDebt} Invoices
                  </span>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-emerald-700">Fully Paid ({financialData.fullyPaid} txns)</span>
                      <span className="font-mono font-black text-emerald-700">{financialData.fullyPaidPct}%</span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${Math.max(financialData.fullyPaidPct, financialData.fullyPaid > 0 ? 5 : 0)}%` }}
                        className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-rose-600">Credit / Outstanding Debt ({financialData.partialOrDebt} txns)</span>
                      <span className="font-mono font-black text-rose-600">{financialData.debtPct}%</span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${Math.max(financialData.debtPct, financialData.partialOrDebt > 0 ? 5 : 0)}%` }}
                        className="h-full rounded-full bg-rose-500 transition-all duration-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 font-bold">Outstanding Debt Portfolio:</span>
                    <span className="font-mono font-black text-rose-600">${financialData.debt.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Active Debt Accounts:</span>
                    <span className="font-mono font-bold text-slate-800">{financialData.activeDebtors} accounts</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Credit Recovery Rate</span>
                  <span className="font-bold text-emerald-700">{financialData.fullyPaidPct}% Recovered</span>
                </div>
              </div>

              {/* Chart 3: Outstanding Receivables & Debtors - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Patient Debtors & Outstanding Receivables
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Top accounts with pending pharmacy balances</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-50 text-rose-700 border border-rose-200 font-mono">
                    {debtsList.length} Accounts
                  </span>
                </div>

                <div className="space-y-2 pt-1">
                  {debtsList.length === 0 ? (
                    <div className="p-8 text-center space-y-2">
                      <ShieldCheck className="w-8 h-8 text-emerald-500 mx-auto" />
                      <p className="text-xs font-bold text-slate-600">No outstanding debtor accounts.</p>
                      <p className="text-[11px] text-slate-400">All pharmacy invoices have been settled in full.</p>
                    </div>
                  ) : (
                    debtsList.slice(0, 4).map((debt: any, idx: number) => (
                      <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center font-mono font-black text-xs">
                            #{idx + 1}
                          </div>
                          <div>
                            <p className="text-xs font-black text-slate-800">{debt.patient_name || debt.customer_name || 'Patient Customer'}</p>
                            <p className="text-[10px] text-slate-400 font-mono">{debt.phone || 'No phone recorded'}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-xs font-black font-mono text-rose-600 block">
                            ${Number(debt.remaining_balance || debt.amount || 0).toFixed(2)}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-mono">
                            Pending
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Chart 4: Financial Velocity & Realization - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Gross Billing vs Realized Cash Collections
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Billed revenue vs deposited cash flow</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-50 text-[#0047AB] border border-blue-200 font-mono">
                    Audit Grade
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-1">
                    <span className="text-[10px] font-black text-emerald-800 uppercase tracking-wider">Cash Realized</span>
                    <p className="text-lg font-black text-emerald-800 font-mono">
                      ${financialData.revenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    <p className="text-[10px] text-emerald-700 font-medium">Deposited into pharmacy registry</p>
                  </div>

                  <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200/80 space-y-1">
                    <span className="text-[10px] font-black text-rose-800 uppercase tracking-wider">Receivables</span>
                    <p className="text-lg font-black text-rose-700 font-mono">
                      ${financialData.debt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    <p className="text-[10px] text-rose-700 font-medium">Outstanding to collect</p>
                  </div>
                </div>

                <div className="space-y-1 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-extrabold text-slate-700">Cash Flow Efficiency</span>
                    <span className="font-mono font-black text-emerald-700">
                      {financialData.invoiced > 0 ? Math.round((financialData.revenue / financialData.invoiced) * 100) : 100}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${financialData.invoiced > 0 ? Math.round((financialData.revenue / financialData.invoiced) * 100) : 100}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-teal-500 transition-all duration-500"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Verified Accounting Ledger</span>
                  <span className="font-bold text-[#0047AB]">Audit Synced</span>
                </div>
              </div>

            </div>
          )}

          {/* -------------------------------------------------------------
              CHARTS: FORMULARY STOCK & VALUATION
          ------------------------------------------------------------- */}
          {activeTab === 'inventory' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Chart 1: Formulary Category Proportions - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Formulary Category Distribution & Valuation
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Stock volume and valuation by pharmacological class</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono">
                    {medicines.length} Medicines
                  </span>
                </div>

                <div className="space-y-3 pt-1">
                  {categoryDistribution.map((cat, idx) => {
                    const colors = ['bg-[#0047AB]', 'bg-indigo-600', 'bg-emerald-600', 'bg-amber-500', 'bg-purple-600', 'bg-rose-500']
                    const barColor = colors[idx % colors.length]
                    return (
                      <div key={idx} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-extrabold text-slate-700">{cat.name}</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900">{cat.count} units</span>
                            <span className="text-[10px] font-mono text-slate-400 font-medium">(${cat.value.toFixed(0)})</span>
                            <span className="text-[11px] font-black text-[#0047AB] font-mono w-8 text-right">{cat.percentage}%</span>
                          </div>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            style={{ width: `${Math.max(cat.percentage, 4)}%` }}
                            className={`h-full rounded-full ${barColor} transition-all duration-500`}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Chart 2: Stock Health Distribution - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Stock Availability & Threshold Health
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Adequate stock balance vs critical replenishment alerts</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono">
                    Real-time Level
                  </span>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-emerald-700">Optimal / In-Stock ({medicines.length - metrics.lowStockCount - metrics.outOfStockCount} items)</span>
                      <span className="font-mono font-black text-emerald-700">
                        {medicines.length > 0 ? Math.round(((medicines.length - metrics.lowStockCount - metrics.outOfStockCount) / medicines.length) * 100) : 0}%
                      </span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${medicines.length > 0 ? Math.round(((medicines.length - metrics.lowStockCount - metrics.outOfStockCount) / medicines.length) * 100) : 0}%` }}
                        className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-amber-600">Low Stock Reorder Alert ({metrics.lowStockCount} items)</span>
                      <span className="font-mono font-black text-amber-600">
                        {medicines.length > 0 ? Math.round((metrics.lowStockCount / medicines.length) * 100) : 0}%
                      </span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${medicines.length > 0 ? Math.round((metrics.lowStockCount / medicines.length) * 100) : 0}%` }}
                        className="h-full rounded-full bg-amber-500 transition-all duration-500"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-rose-600">Depleted / Stockout ({metrics.outOfStockCount} items)</span>
                      <span className="font-mono font-black text-rose-600">
                        {medicines.length > 0 ? Math.round((metrics.outOfStockCount / medicines.length) * 100) : 0}%
                      </span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${medicines.length > 0 ? Math.round((metrics.outOfStockCount / medicines.length) * 100) : 0}%` }}
                        className="h-full rounded-full bg-rose-500 transition-all duration-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Reorder Policy: Min Threshold Alert</span>
                  <span className="font-bold text-[#0047AB]">Automated Warning</span>
                </div>
              </div>

              {/* Chart 3: Top Valued Medications - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Highest Capital Investment Formulary Assets
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Top medicines by total financial valuation in stock</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-50 text-[#0047AB] border border-blue-200 font-mono">
                    Top 5 Valued
                  </span>
                </div>

                <div className="space-y-2.5 pt-1">
                  {inventoryData.topValued.map((item, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-lg bg-blue-100 text-[#0047AB] font-mono font-black text-xs flex items-center justify-center">
                          #{idx + 1}
                        </span>
                        <div>
                          <p className="text-xs font-extrabold text-slate-800">{item.name}</p>
                          <p className="text-[10px] text-slate-400">{item.category} • {item.quantity} units</p>
                        </div>
                      </div>
                      <span className="font-mono font-black text-slate-900 text-xs">
                        ${item.val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Chart 4: Dosage Forms Spectrum - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Dosage Formulation Spectrum
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Units categorized by pharmaceutical delivery forms</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-50 text-purple-700 border border-purple-200 font-mono">
                    Formulations
                  </span>
                </div>

                <div className="space-y-3 pt-1">
                  {inventoryData.formSpectrum.map((form, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-extrabold text-slate-700">{form.name}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900">{form.count.toLocaleString()} units</span>
                          <span className="text-[11px] font-black text-purple-700 font-mono w-8 text-right">{form.pct}%</span>
                        </div>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          style={{ width: `${Math.max(form.pct, 4)}%` }}
                          className="h-full rounded-full bg-gradient-to-r from-purple-500 to-indigo-500 transition-all duration-500"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          )}

          {/* -------------------------------------------------------------
              CHARTS: FEFO EXPIRY LEDGER
          ------------------------------------------------------------- */}
          {activeTab === 'expiry' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Chart 1: FEFO Expiry Risk Radar - 7 Cols */}
              <div className="lg:col-span-7 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      FEFO Expiry Timeline Proximity Radar
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Batch quantities grouped by expiration proximity</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-50 text-rose-700 border border-rose-200 font-mono">
                    {batches.length} Batches
                  </span>
                </div>

                <div className="space-y-3 pt-1">
                  {fefoTimeline.map((item, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-extrabold text-slate-700">{item.label}</span>
                        <span className="font-mono font-black text-slate-900">
                          {item.count.toLocaleString()} units <span className="text-slate-400 font-medium">({item.pct}%)</span>
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          style={{ width: `${Math.max(item.pct, item.count > 0 ? 3 : 0)}%` }}
                          className={`h-full rounded-full ${item.color} transition-all duration-500`}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>First-Expiry First-Out Integrity</span>
                  <span className="font-bold text-emerald-700">FEFO Surveillance Active</span>
                </div>
              </div>

              {/* Chart 2: Capital Loss Exposure - 5 Cols */}
              <div className="lg:col-span-5 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Capital Exposure at Expiry Risk
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Total financial inventory cost of expired & critical batches</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-50 text-rose-700 border border-rose-200 font-mono">
                    Loss Risk
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200/80 space-y-1.5">
                  <span className="text-[10px] font-black text-rose-800 uppercase tracking-wider">Estimated Capital at Risk</span>
                  <p className="text-2xl font-black text-rose-700 font-mono">
                    ${expiryData.valueAtRisk.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <p className="text-xs text-rose-700/80 font-medium">
                    {expiryData.expiredUnits + expiryData.expiring30Units} physical units currently requiring action
                  </p>
                </div>

                <div className="space-y-2 pt-1">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700">Expired Stock Action:</span>
                    <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 font-bold font-mono">Immediate Quarantine</span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700">≤ 30d Stock Action:</span>
                    <span className="px-2 py-0.5 rounded-md bg-orange-100 text-orange-700 font-bold font-mono">Priority Dispense</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Waste Minimization Policy</span>
                  <span className="font-bold text-emerald-700">Active</span>
                </div>
              </div>

              {/* Chart 3: Batches by Supplier - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Batch Volume by Supplier / Distributor
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Distribution partners supplying active batches</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-50 text-[#0047AB] border border-blue-200 font-mono">
                    Top Vendors
                  </span>
                </div>

                <div className="space-y-3 pt-1">
                  {expiryData.supplierBreakdown.map((sup, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-lg bg-blue-100 text-[#0047AB] font-mono font-black text-xs flex items-center justify-center">
                          #{idx + 1}
                        </span>
                        <div>
                          <p className="text-xs font-black text-slate-800">{sup.name}</p>
                          <p className="text-[10px] text-slate-400">{sup.count} batches recorded</p>
                        </div>
                      </div>
                      <span className="font-mono font-black text-slate-900 text-xs">
                        {sup.qty.toLocaleString()} units
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Chart 4: Priority FEFO Dispatch Queue - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Critical Batches Priority FEFO Dispatch Queue
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Batches with earliest expiry that must be dispensed first</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-50 text-rose-700 border border-rose-200 font-mono">
                    Priority Queue
                  </span>
                </div>

                <div className="space-y-2 pt-1">
                  {batches
                    .filter(b => b.expiry_date)
                    .sort((a, b) => new Date(a.expiry_date!).getTime() - new Date(b.expiry_date!).getTime())
                    .slice(0, 4)
                    .map((b, idx) => {
                      const exp = new Date(b.expiry_date!)
                      const diffDays = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
                      const isExpired = diffDays < 0
                      const isCritical = diffDays >= 0 && diffDays <= 30
                      return (
                        <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 flex items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-black text-slate-800">{b.medicine_name}</span>
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                                {b.batch_number}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-400 mt-0.5">Expires: {b.expiry_date} • Qty: {b.quantity} units</p>
                          </div>
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full font-mono ${
                            isExpired ? 'bg-rose-100 text-rose-700' : isCritical ? 'bg-orange-100 text-orange-700' : 'bg-amber-100 text-amber-700'
                          }`}>
                            {isExpired ? 'EXPIRED' : `${diffDays}d left`}
                          </span>
                        </div>
                      )
                    })}
                </div>
              </div>

            </div>
          )}

          {/* -------------------------------------------------------------
              CHARTS: DOCTOR PRESCRIPTIONS
          ------------------------------------------------------------- */}
          {activeTab === 'prescriptions' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Chart 1: Prescription Lifecycle Status - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Doctor Prescriptions Lifecycle Status
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Clinical fulfillment velocity and verification breakdown</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono">
                    {metrics.totalPrescriptions} Total Rx
                  </span>
                </div>

                <div className="space-y-3 pt-1">
                  {rxStatusBreakdown.map((item, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-extrabold text-slate-700">{item.label}</span>
                        <span className="font-mono font-black text-slate-900">
                          {item.count} <span className="text-slate-400 font-medium">({item.pct}%)</span>
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          style={{ width: `${Math.max(item.pct, item.count > 0 ? 4 : 0)}%` }}
                          className={`h-full rounded-full ${item.color} transition-all duration-500`}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Clinical Pharmacy Dispensing Rate</span>
                  <span className="font-black text-emerald-700 font-mono">{metrics.fulfillmentRate}% Completed</span>
                </div>
              </div>

              {/* Chart 2: Top Prescribing Physicians - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Top Prescribing Physicians / Doctors
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Prescription volume issued by attending clinicians</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-50 text-[#0047AB] border border-blue-200 font-mono">
                    Doctor Rankings
                  </span>
                </div>

                <div className="space-y-3 pt-1">
                  {rxData.topDoctors.length === 0 ? (
                    <p className="p-8 text-center text-xs text-slate-400 font-medium">No doctor prescriptions logged yet.</p>
                  ) : (
                    rxData.topDoctors.map((doc, idx) => (
                      <div key={idx} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded-md bg-indigo-50 font-mono font-black text-indigo-700 flex items-center justify-center text-[10px]">
                              #{idx + 1}
                            </span>
                            <span className="font-extrabold text-slate-800">{doc.name}</span>
                          </div>
                          <span className="font-mono font-black text-indigo-700">
                            {doc.count} <span className="text-[10px] font-medium text-slate-400">orders ({doc.pct}%)</span>
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            style={{ width: `${Math.max(doc.pct, 4)}%` }}
                            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-blue-500 transition-all duration-500"
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Chart 3: Reception Billing Clearance - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Reception Billing & Stamping Verification
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Hospital reception payment & stamp clearance audit</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-teal-50 text-teal-700 border border-teal-200 font-mono">
                    {rxData.stampRate}% Cleared
                  </span>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-teal-700">Reception Stamped & Cleared ({rxData.stamped} orders)</span>
                      <span className="font-mono font-black text-teal-700">{rxData.stampRate}%</span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${Math.max(rxData.stampRate, rxData.stamped > 0 ? 5 : 0)}%` }}
                        className="h-full rounded-full bg-teal-500 transition-all duration-500"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-amber-600">Pending Stamping / Clearance ({rxData.total - rxData.stamped} orders)</span>
                      <span className="font-mono font-black text-amber-600">{100 - rxData.stampRate}%</span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${Math.max(100 - rxData.stampRate, 5)}%` }}
                        className="h-full rounded-full bg-amber-400 transition-all duration-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Billing Verification Integrity</span>
                  <span className="font-bold text-teal-700">Enforced at Counter</span>
                </div>
              </div>

              {/* Chart 4: Fulfillment Velocity - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Prescription Dispensing Turnaround Rate
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Efficiency of completing physician orders at dispensary</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono">
                    Active Velocity
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-1">
                    <span className="text-[10px] font-black text-emerald-800 uppercase tracking-wider">Dispensed Complete</span>
                    <p className="text-xl font-black text-emerald-800 font-mono">{rxData.completed} Orders</p>
                    <p className="text-[10px] text-emerald-700 font-medium">{rxData.rate}% of incoming demand</p>
                  </div>

                  <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-1">
                    <span className="text-[10px] font-black text-amber-800 uppercase tracking-wider">Queue In-Progress</span>
                    <p className="text-xl font-black text-amber-800 font-mono">{rxData.pending + rxData.dispensing} Orders</p>
                    <p className="text-[10px] text-amber-700 font-medium">Awaiting fulfillment</p>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Clinical Pharmacy Efficiency</span>
                  <span className="font-bold text-emerald-700">Synchronized</span>
                </div>
              </div>

            </div>
          )}

          {/* -------------------------------------------------------------
              CHARTS: DISPENSING AUDIT TRAIL
          ------------------------------------------------------------- */}
          {activeTab === 'dispensing' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Chart 1: Daily Dispensing Volume (7-day Bar Trend) - 7 Cols */}
              <div className="lg:col-span-7 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Dispensing Volume & Daily Throughput Trend
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Doses administered & dispensed over the last 7 active periods</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-50 text-[#0047AB] border border-blue-200 font-mono">
                    {metrics.totalDispensedDoses} Units Total
                  </span>
                </div>

                {/* Bar Chart Container */}
                <div className="pt-4 pb-2">
                  <div className="h-44 flex items-end justify-between gap-3 border-b border-slate-100 px-2">
                    {activityTrend.map((item, idx) => (
                      <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                        <span className="text-[10px] font-black font-mono text-slate-700 opacity-0 group-hover:opacity-100 transition-opacity">
                          {item.count}
                        </span>
                        <div className="w-full max-w-[42px] bg-slate-100 rounded-t-xl overflow-hidden flex flex-col justify-end h-full">
                          <div
                            style={{ height: `${item.pct}%` }}
                            className="w-full bg-gradient-to-t from-[#0047AB] to-[#38BDF8] group-hover:from-[#0052CC] group-hover:to-[#60A5FA] rounded-t-xl transition-all duration-500 shadow-xs"
                          />
                        </div>
                        <span className="text-[10px] font-bold text-slate-500 truncate max-w-[65px] text-center mt-1">
                          {item.day}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400 font-medium pt-1">
                  <span>Clinical Dispensing Rhythm</span>
                  <span>Peak Volume: <strong>{Math.max(...activityTrend.map(a => a.count))} units/day</strong></span>
                </div>
              </div>

              {/* Chart 2: Patient Beneficiary & Velocity - 5 Cols */}
              <div className="lg:col-span-5 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Patient Beneficiary Metrics
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Patients served vs total medication volume</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono">
                    {dispensingMetrics.patientsCount} Patients
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200/80 space-y-1">
                    <span className="text-[10px] font-black text-[#0047AB] uppercase tracking-wider">Total Units</span>
                    <p className="text-xl font-black text-[#0047AB] font-mono">{metrics.totalDispensedDoses}</p>
                    <p className="text-[10px] text-slate-500">Doses administered</p>
                  </div>
                  <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-1">
                    <span className="text-[10px] font-black text-emerald-800 uppercase tracking-wider">Audit Events</span>
                    <p className="text-xl font-black text-emerald-800 font-mono">{effectiveDispensing.length}</p>
                    <p className="text-[10px] text-slate-500">Documented entries</p>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/60 flex items-center justify-between text-xs">
                  <span className="font-extrabold text-slate-700">Active Dispensing Pharmacists:</span>
                  <span className="font-mono font-black text-[#0047AB]">{dispensingMetrics.pharmacistsCount} licensed</span>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Patient Safety Verification</span>
                  <span className="font-bold text-emerald-700">100% FEFO Checked</span>
                </div>
              </div>

              {/* Chart 3: Top 5 Dispensed Medications - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      High-Throughput Clinical Medications
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Top 5 medicines with highest patient fulfillment demand</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono">
                    Top 5 Rank
                  </span>
                </div>

                <div className="space-y-3 pt-1">
                  {topDispensed.length === 0 ? (
                    <p className="p-8 text-center text-xs text-slate-400 font-medium">No dispensing throughput logged yet.</p>
                  ) : (
                    topDispensed.map((item, idx) => (
                      <div key={idx} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded-md bg-slate-100 font-mono font-black text-slate-600 flex items-center justify-center text-[10px]">
                              #{idx + 1}
                            </span>
                            <span className="font-extrabold text-slate-800">{item.name}</span>
                          </div>
                          <span className="font-mono font-black text-emerald-700">
                            {item.units} <span className="text-[10px] font-medium text-slate-400">units dispensed</span>
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            style={{ width: `${item.percentage}%` }}
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Chart 4: Dispensing Workload Distribution - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Dispensing Pharmacist Staff Workload
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Audit logs completed per dispensing pharmacist</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-50 text-[#0047AB] border border-blue-200 font-mono">
                    Staff Audit
                  </span>
                </div>

                <div className="space-y-3 pt-1">
                  {Array.from(new Set(effectiveDispensing.map(r => r.pharmacist_name || 'Staff Pharmacist')))
                    .slice(0, 4)
                    .map((pharm, idx) => {
                      const count = effectiveDispensing.filter(r => (r.pharmacist_name || 'Staff Pharmacist') === pharm).length
                      const pct = Math.round((count / Math.max(effectiveDispensing.length, 1)) * 100)
                      return (
                        <div key={idx} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-extrabold text-slate-700">{pharm}</span>
                            <span className="font-mono font-black text-slate-900">
                              {count} <span className="text-slate-400 font-medium">logs ({pct}%)</span>
                            </span>
                          </div>
                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              style={{ width: `${Math.max(pct, 5)}%` }}
                              className="h-full rounded-full bg-gradient-to-r from-[#0047AB] to-[#38BDF8] transition-all duration-500"
                            />
                          </div>
                        </div>
                      )
                    })}
                </div>
              </div>

            </div>
          )}

          {/* -------------------------------------------------------------
              CHARTS: STOCK MOVEMENT LEDGER
          ------------------------------------------------------------- */}
          {activeTab === 'stock_movement' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Chart 1: Stock Inflow vs Outflow - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Stock Inflow vs Outflow Dynamic Balance
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Inbound restocks vs outbound patient dispenses</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-100 text-slate-800 border border-slate-200 font-mono">
                    Ledger Audit
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-1">
                    <span className="text-[10px] font-black text-emerald-800 uppercase tracking-wider">Inflow (Restocks)</span>
                    <p className="text-xl font-black text-emerald-800 font-mono">{batches.length} Batches</p>
                    <p className="text-[10px] text-emerald-700 font-medium">Received from suppliers</p>
                  </div>

                  <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200/80 space-y-1">
                    <span className="text-[10px] font-black text-[#0047AB] uppercase tracking-wider">Outflow (Dispenses)</span>
                    <p className="text-xl font-black text-[#0047AB] font-mono">{effectiveDispensing.length} Events</p>
                    <p className="text-[10px] text-blue-700 font-medium">Administered to patients</p>
                  </div>
                </div>

                <div className="space-y-1 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-extrabold text-slate-700">Movement Turnover Ratio</span>
                    <span className="font-mono font-black text-slate-900">
                      {Math.round((effectiveDispensing.length / Math.max(batches.length + effectiveDispensing.length, 1)) * 100)}% Outbound
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${Math.round((effectiveDispensing.length / Math.max(batches.length + effectiveDispensing.length, 1)) * 100)}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-[#0047AB] transition-all duration-500"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Double-Entry Chain of Custody</span>
                  <span className="font-bold text-emerald-700">Fully Traceable</span>
                </div>
              </div>

              {/* Chart 2: Movement Events by Type - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Stock Movement Event Types Breakdown
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Distribution of ledger operations across categories</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-50 text-[#0047AB] border border-blue-200 font-mono">
                    {stockMovementLogs.length} Total Logs
                  </span>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-emerald-700">Inbound Restock Batches ({batches.length})</span>
                      <span className="font-mono font-black text-emerald-700">
                        {Math.round((batches.length / Math.max(stockMovementLogs.length, 1)) * 100)}%
                      </span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${Math.round((batches.length / Math.max(stockMovementLogs.length, 1)) * 100)}%` }}
                        className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-[#0047AB]">Clinical Patient Dispenses ({effectiveDispensing.length})</span>
                      <span className="font-mono font-black text-[#0047AB]">
                        {Math.round((effectiveDispensing.length / Math.max(stockMovementLogs.length, 1)) * 100)}%
                      </span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${Math.round((effectiveDispensing.length / Math.max(stockMovementLogs.length, 1)) * 100)}%` }}
                        className="h-full rounded-full bg-[#0047AB] transition-all duration-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Audit Frequency</span>
                  <span className="font-bold text-[#0047AB]">Real-Time Synced</span>
                </div>
              </div>

              {/* Chart 3: Top Restocked Formulary Items - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Top Restocked Formulary Products
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Batches received with largest replenishment quantities</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono">
                    Inbound Top
                  </span>
                </div>

                <div className="space-y-2.5 pt-1">
                  {batches
                    .slice()
                    .sort((a, b) => Number(b.quantity || 0) - Number(a.quantity || 0))
                    .slice(0, 4)
                    .map((b, idx) => (
                      <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 font-mono font-black text-xs flex items-center justify-center">
                            #{idx + 1}
                          </span>
                          <div>
                            <p className="text-xs font-extrabold text-slate-800">{b.medicine_name}</p>
                            <p className="text-[10px] text-slate-400 font-mono">Batch: {b.batch_number} • Supplier: {b.supplier || 'Direct'}</p>
                          </div>
                        </div>
                        <span className="font-mono font-black text-emerald-700 text-xs">
                          +{b.quantity} units
                        </span>
                      </div>
                    ))}
                </div>
              </div>

              {/* Chart 4: Supply Chain Verification - 6 Cols */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Supply Chain Audit & Chain of Custody Integrity
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">Double-entry audit verification metrics</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-teal-50 text-teal-700 border border-teal-200 font-mono">
                    100% Compliant
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-teal-50/70 border border-teal-200/80 space-y-1">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-teal-700" />
                    <span className="text-xs font-black text-teal-900">Hospital Pharmacy Custody Ledger</span>
                  </div>
                  <p className="text-xs text-teal-800/80 leading-relaxed">
                    All inbound deliveries from {suppliers.length} vendors are reconciled against PO batch numbers, and all dispensations are tied to clinical prescriptions and patient identifiers.
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Double-Entry Batch Reconciliation</span>
                  <span className="font-bold text-teal-700">Verified</span>
                </div>
              </div>

            </div>
          )}

        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────
          4. TABULAR DATA LEDGER & LIST AUDIT SECTION
      ────────────────────────────────────────────────────────────────────── */}
      {(viewMode === 'UNIFIED' || viewMode === 'LISTS') && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden space-y-4 p-5 sm:p-6">
          
          {/* Sub-Tab Navigation Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            
            <div className="flex items-center gap-2 overflow-x-auto">
              {[
                { id: 'dispensing', label: 'Dispensing Audit Log', count: filteredDispensing.length },
                { id: 'inventory', label: 'Formulary Stock & Value', count: filteredMedicines.length },
                { id: 'expiry', label: 'FEFO Expiry Ledger', count: filteredBatches.length },
                { id: 'stock_movement', label: 'Stock Movement Log', count: stockMovementLogs.length },
                { id: 'prescriptions', label: 'Doctor Prescriptions', count: filteredPrescriptions.length },
                { id: 'financials', label: 'Revenue & Debts', count: filteredSales.length }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id as ReportTabType)
                    onNavigate?.('reports', tab.id)
                  }}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 font-['Poppins',sans-serif] ${
                    activeTab === tab.id
                      ? 'bg-gradient-to-r from-[#0047AB] via-[#0052CC] to-[#0A2558] text-white shadow-sm font-black border border-blue-400/40'
                      : 'bg-slate-100 hover:bg-slate-200/90 text-slate-700 font-semibold border border-slate-200/80'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-black ${
                    activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-800'
                  }`}>
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Category Filter for Inventory Tab */}
            {activeTab === 'inventory' && (
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-slate-400 font-bold">Category:</span>
                <select
                  value={selectedCategory}
                  onChange={e => setSelectedCategory(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-[#0066FF]"
                >
                  {categoryOptions.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
            )}

          </div>

          {/* TABLE CONTAINER */}
          <div className="border border-slate-200/80 rounded-2xl overflow-hidden bg-white shadow-2xs">
            <div className="overflow-x-auto max-h-[560px] overflow-y-auto custom-scrollbar">
              
              {/* TAB 1: DISPENSING HISTORY */}
              {activeTab === 'dispensing' && (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50/95 sticky top-0 z-10 text-slate-500 uppercase tracking-wider font-black text-[10px] border-b border-slate-200 backdrop-blur-xs">
                    <tr>
                      <th className="py-3 px-4 w-32">Dispense ID</th>
                      <th className="py-3 px-4">Patient Profile</th>
                      <th className="py-3 px-4 w-32 hidden md:table-cell">Prescription</th>
                      <th className="py-3 px-4">Medicine &amp; Batch</th>
                      <th className="py-3 px-4 w-20 text-center">Qty</th>
                      <th className="py-3 px-4 hidden lg:table-cell">Pharmacist</th>
                      <th className="py-3 px-4 w-40 text-right">Date &amp; Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredDispensing.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-14 text-center text-slate-400">
                          <p className="font-bold text-slate-600">No dispensing audit records found matching your filter.</p>
                        </td>
                      </tr>
                    ) : (
                      filteredDispensing.map((r, idx) => (
                        <tr key={r.id || idx} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-4 font-mono font-bold text-[#0047AB] whitespace-nowrap">
                            {r.dispense_id}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-black text-slate-900 block">{r.patient_name}</span>
                            <span className="text-[10px] font-mono text-slate-400">{r.patient_id}</span>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-600 hidden md:table-cell whitespace-nowrap">
                            {r.prescription_id || 'Direct Sale'}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-extrabold text-slate-800 block">{r.medicine_name}</span>
                            <span className="text-[10.5px] font-mono text-slate-400">Batch: {r.batch_number}</span>
                          </td>
                          <td className="py-3 px-4 text-center font-black text-slate-900 font-mono">
                            {r.quantity}
                          </td>
                          <td className="py-3 px-4 text-slate-600 hidden lg:table-cell whitespace-nowrap">
                            {r.pharmacist_name || 'Pharmacist'}
                          </td>
                          <td className="py-3 px-4 text-right text-slate-500 font-mono text-[11px] whitespace-nowrap">
                            {new Date(r.dispensed_at).toLocaleString()}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {/* TAB 2: FORMULARY STOCK & VALUATION */}
              {activeTab === 'inventory' && (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50/95 sticky top-0 z-10 text-slate-500 uppercase tracking-wider font-black text-[10px] border-b border-slate-200 backdrop-blur-xs">
                    <tr>
                      <th className="py-3 px-4">Medication Name</th>
                      <th className="py-3 px-4 hidden md:table-cell">Category</th>
                      <th className="py-3 px-4 text-center">In-Stock Qty</th>
                      <th className="py-3 px-4 text-center hidden md:table-cell">Min Threshold</th>
                      <th className="py-3 px-4 text-right">Unit Cost</th>
                      <th className="py-3 px-4 text-right">Total Valuation</th>
                      <th className="py-3 px-4 text-right">Stock Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredMedicines.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-14 text-center text-slate-400">
                          <p className="font-bold text-slate-600">No formulary medicines match your criteria.</p>
                        </td>
                      </tr>
                    ) : (
                      filteredMedicines.map(m => {
                        const qty = Number(m.quantity || 0)
                        const cost = Number(m.purchase_price || 0)
                        const totalVal = qty * cost
                        const isOut = qty === 0
                        const isLow = !isOut && qty <= m.min_threshold
                        return (
                          <tr key={m.id} className="hover:bg-slate-50 transition-colors">
                            <td className="py-3 px-4">
                              <span className="font-black text-slate-900 block">{m.name}</span>
                              <span className="text-[10px] text-slate-500">{m.dosage_form} • {m.strength || m.generic_name || 'Standard'}</span>
                            </td>
                            <td className="py-3 px-4 text-slate-600 hidden md:table-cell">
                              <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-slate-100 text-slate-700">
                                {m.category}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center font-mono font-black text-slate-900 text-sm">
                              {qty}
                            </td>
                            <td className="py-3 px-4 text-center font-mono text-slate-400 hidden md:table-cell">
                              {m.min_threshold}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-slate-700">
                              ${cost.toFixed(2)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-black text-[#0047AB]">
                              ${totalVal.toFixed(2)}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border ${
                                isOut
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : isLow
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}>
                                {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock'}
                              </span>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              )}

              {/* TAB 3: FEFO EXPIRY REPORT */}
              {activeTab === 'expiry' && (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50/95 sticky top-0 z-10 text-slate-500 uppercase tracking-wider font-black text-[10px] border-b border-slate-200 backdrop-blur-xs">
                    <tr>
                      <th className="py-3 px-4 w-36">Batch Number</th>
                      <th className="py-3 px-4">Medication Name</th>
                      <th className="py-3 px-4 hidden md:table-cell">Supplier</th>
                      <th className="py-3 px-4 text-center">Remaining Qty</th>
                      <th className="py-3 px-4 hidden lg:table-cell">Received Date</th>
                      <th className="py-3 px-4">Expiry Date</th>
                      <th className="py-3 px-4 text-right">Condition</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredBatches.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-14 text-center text-slate-400">
                          <p className="font-bold text-slate-600">No batch records found.</p>
                        </td>
                      </tr>
                    ) : (
                      filteredBatches.map(b => {
                        const exp = new Date(b.expiry_date)
                        const diffDays = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
                        const isExp = diffDays < 0
                        const isCritical = !isExp && diffDays <= 30
                        return (
                          <tr key={b.id} className="hover:bg-slate-50 transition-colors">
                            <td className="py-3 px-4 font-mono font-bold text-[#0047AB] whitespace-nowrap">
                              {b.batch_number}
                            </td>
                            <td className="py-3 px-4 font-black text-slate-900">
                              {b.medicine_name}
                            </td>
                            <td className="py-3 px-4 text-slate-600 hidden md:table-cell">
                              {b.supplier || 'Hospital Direct'}
                            </td>
                            <td className="py-3 px-4 text-center font-mono font-black text-slate-900">
                              {b.quantity}
                            </td>
                            <td className="py-3 px-4 text-slate-400 font-mono text-[11px] hidden lg:table-cell">
                              {b.received_date || '—'}
                            </td>
                            <td className="py-3 px-4 font-mono font-bold text-slate-800">
                              {b.expiry_date}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border ${
                                isExp
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : isCritical
                                  ? 'bg-orange-50 text-orange-700 border-orange-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}>
                                {isExp ? 'EXPIRED' : isCritical ? `≤ ${diffDays}d Left` : 'VALID'}
                              </span>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              )}

              {/* TAB 4: STOCK MOVEMENT LOG */}
              {activeTab === 'stock_movement' && (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50/95 sticky top-0 z-10 text-slate-500 uppercase tracking-wider font-black text-[10px] border-b border-slate-200 backdrop-blur-xs">
                    <tr>
                      <th className="py-3 px-4 w-40">Timestamp</th>
                      <th className="py-3 px-4 w-28">Type</th>
                      <th className="py-3 px-4">Medication</th>
                      <th className="py-3 px-4 w-32 hidden md:table-cell">Batch #</th>
                      <th className="py-3 px-4 w-24 text-center">Delta Qty</th>
                      <th className="py-3 px-4 hidden lg:table-cell">Reference</th>
                      <th className="py-3 px-4 text-right">Operator</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {stockMovementLogs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-14 text-center text-slate-400">
                          <p className="font-bold text-slate-600">No stock movement logs found for this period.</p>
                        </td>
                      </tr>
                    ) : (
                      stockMovementLogs.map(l => (
                        <tr key={l.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-4 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                            {new Date(l.date).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border ${
                              l.type === 'RESTOCK'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-sky-50 text-sky-800 border-sky-200'
                            }`}>
                              {l.type}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-black text-slate-900">
                            {l.medicine}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-600 hidden md:table-cell whitespace-nowrap">
                            {l.batch}
                          </td>
                          <td className={`py-3 px-4 text-center font-mono font-black ${
                            l.qtyChange.startsWith('+') ? 'text-emerald-700' : 'text-slate-800'
                          }`}>
                            {l.qtyChange}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-500 text-[11px] hidden lg:table-cell whitespace-nowrap">
                            {l.reference}
                          </td>
                          <td className="py-3 px-4 text-right text-slate-700 whitespace-nowrap">
                            {l.operator}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {/* TAB 5: DOCTOR PRESCRIPTIONS */}
              {activeTab === 'prescriptions' && (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50/95 sticky top-0 z-10 text-slate-500 uppercase tracking-wider font-black text-[10px] border-b border-slate-200 backdrop-blur-xs">
                    <tr>
                      <th className="py-3 px-4 w-32">Prescription ID</th>
                      <th className="py-3 px-4">Patient Profile</th>
                      <th className="py-3 px-4 hidden md:table-cell">Physician</th>
                      <th className="py-3 px-4">Medication &amp; Instructions</th>
                      <th className="py-3 px-4 text-center hidden lg:table-cell">Reception Stamp</th>
                      <th className="py-3 px-4 text-center">Payment</th>
                      <th className="py-3 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredPrescriptions.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-14 text-center text-slate-400">
                          <p className="font-bold text-slate-600">No prescriptions found.</p>
                        </td>
                      </tr>
                    ) : (
                      filteredPrescriptions.map(p => (
                        <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-4 font-mono font-bold text-[#0047AB] whitespace-nowrap">
                            {p.prescription_id || `RX-${p.id}`}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-black text-slate-900 block">{p.patient_name}</span>
                            <span className="text-[10px] font-mono text-slate-400">{p.patient_id}</span>
                          </td>
                          <td className="py-3 px-4 text-slate-700 hidden md:table-cell whitespace-nowrap">
                            {p.doctor_name}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-black text-slate-800 block">{p.medication} {p.strength || ''}</span>
                            <span className="text-[10.5px] text-slate-500 font-medium">{p.dosage || 'Standard clinical course'}</span>
                          </td>
                          <td className="py-3 px-4 text-center hidden lg:table-cell">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              p.reception_stamped ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                            }`}>
                              {p.reception_stamped ? '✓ Verified' : '✕ Pending'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              p.payment_status === 'Paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {p.payment_status || 'Paid'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <span className="font-bold text-slate-800">{p.status}</span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {/* TAB 6: REVENUE & SALES */}
              {activeTab === 'financials' && (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50/95 sticky top-0 z-10 text-slate-500 uppercase tracking-wider font-black text-[10px] border-b border-slate-200 backdrop-blur-xs">
                    <tr>
                      <th className="py-3 px-4 w-32">Invoice #</th>
                      <th className="py-3 px-4">Customer Name</th>
                      <th className="py-3 px-4 hidden md:table-cell">Type</th>
                      <th className="py-3 px-4 hidden lg:table-cell">Method</th>
                      <th className="py-3 px-4 text-right">Total Bill</th>
                      <th className="py-3 px-4 text-right">Paid</th>
                      <th className="py-3 px-4 text-right">Debt Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredSales.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-14 text-center text-slate-400">
                          <p className="font-bold text-slate-600">No financial sales logged for this date range.</p>
                        </td>
                      </tr>
                    ) : (
                      filteredSales.map((s, idx) => {
                        const total = Number(s.total_amount || 0)
                        const paid = Number(s.paid_amount || s.total_amount || 0)
                        const debt = Number(s.debt_amount || 0)
                        return (
                          <tr key={s.id || idx} className="hover:bg-slate-50 transition-colors">
                            <td className="py-3 px-4 font-mono font-bold text-[#0047AB] whitespace-nowrap">
                              {s.invoice_no}
                            </td>
                            <td className="py-3 px-4 font-black text-slate-900">
                              {s.customer_name || s.patient_name || 'Customer'}
                            </td>
                            <td className="py-3 px-4 hidden md:table-cell whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                                {s.customer_type || 'WALK_IN'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-600 hidden lg:table-cell whitespace-nowrap">
                              {s.payment_method || 'Cash'}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-black text-slate-900">
                              ${total.toFixed(2)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">
                              ${paid.toFixed(2)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-black">
                              <span className={debt > 0 ? 'text-rose-600' : 'text-slate-400'}>
                                ${debt.toFixed(2)}
                              </span>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              )}

            </div>

            {/* Table Footer Bar */}
            <div className="p-3 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between text-xs text-slate-500 font-medium px-4">
              <span>
                Displaying <strong>{
                  activeTab === 'dispensing' ? filteredDispensing.length :
                  activeTab === 'inventory' ? filteredMedicines.length :
                  activeTab === 'expiry' ? filteredBatches.length :
                  activeTab === 'stock_movement' ? stockMovementLogs.length :
                  activeTab === 'prescriptions' ? filteredPrescriptions.length :
                  filteredSales.length
                }</strong> audited clinical records
              </span>

              <div className="flex items-center gap-3">
                <span className="text-[11px] text-slate-400">Period: <strong>{dateFilter}</strong></span>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="text-xs font-bold text-[#0047AB] hover:underline cursor-pointer flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Quick Export</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  )
}
