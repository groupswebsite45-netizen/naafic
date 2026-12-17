'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import receptionService from '@/services/receptionService'
import radiologyService from '@/services/radiologyService'
import { adminCache } from '@/lib/adminCache'
import AdminHeader from '@/components/AdminHeader'
import AdminViewOnlyBanner from '@/components/AdminViewOnlyBanner'
import {
  CreditCard,
  DollarSign,
  Calendar,
  Clock,
  User,
  UserCheck,
  ShieldCheck,
  FileText,
  Search,
  Filter,
  RefreshCw,
  Eye,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Stethoscope,
  Microscope,
  Pill,
  Bed,
  Printer,
  ChevronRight,
  TrendingUp,
  Receipt,
  Building2,
  Activity,
  Layers,
  Phone,
  Wallet,
  ArrowDownRight,
  Check,
  Lock,
  X
} from 'lucide-react'
import DepartmentRevenueDebtWidget from '@/components/payments/DepartmentRevenueDebtWidget'

interface PaymentRecord {
  id: number
  patient_name: string
  patient_id?: string | null
  visit_id?: string | null
  doctor_name?: string | null
  department?: string | null
  invoice_no?: string | null
  receipt_no?: string | null
  service_type?: string | null
  services_summary?: string | null
  items_json?: string | null
  subtotal?: number | null
  discount?: number | null
  tax?: number | null
  amount: number
  payment_method: string
  status: string
  created_at: string
  processed_by?: string
  received_by_name?: string | null
  received_by_role?: string | null
}

type ServiceCategoryKey = 'ALL' | 'REGISTRATION' | 'LAB' | 'PHARMACY' | 'SURGERY' | 'SALARY' | 'EXPENSE'

function classifyService(p: PaymentRecord): {
  key: ServiceCategoryKey
  categoryName: string
  badgeBg: string
  badgeText: string
  borderColor: string
  icon: any
} {
  const combined = `${p.service_type || ''} ${p.services_summary || ''} ${p.department || ''}`.toLowerCase()

  if (
    combined.includes('salary') ||
    combined.includes('payroll') ||
    p.service_type === 'Staff Salary'
  ) {
    return {
      key: 'SALARY',
      categoryName: 'Staff Salary',
      badgeBg: 'bg-blue-50',
      badgeText: 'text-blue-700',
      borderColor: 'border-blue-200',
      icon: UserCheck
    }
  }

  if (
    combined.includes('expense') ||
    p.service_type === 'Expense' ||
    (Number(p.amount) < 0 && !combined.includes('salary'))
  ) {
    return {
      key: 'EXPENSE',
      categoryName: 'Hospital Expense',
      badgeBg: 'bg-rose-50',
      badgeText: 'text-rose-700',
      borderColor: 'border-rose-200',
      icon: Building2
    }
  }

  if (
    combined.includes('pharm') ||
    combined.includes('med') ||
    combined.includes('drug') ||
    combined.includes('dawo') ||
    combined.includes('dawayn')
  ) {
    return {
      key: 'PHARMACY',
      categoryName: 'Pharmacy & Medications',
      badgeBg: 'bg-emerald-50',
      badgeText: 'text-emerald-700',
      borderColor: 'border-emerald-200',
      icon: Pill
    }
  }

  if (
    combined.includes('lab') ||
    combined.includes('test') ||
    combined.includes('baar') ||
    combined.includes('blood') ||
    combined.includes('scan') ||
    combined.includes('x-ray') ||
    combined.includes('radio') ||
    combined.includes('ultrasound') ||
    combined.includes('ct')
  ) {
    return {
      key: 'LAB',
      categoryName: 'Laboratory & Diagnostics',
      badgeBg: 'bg-cyan-50',
      badgeText: 'text-cyan-700',
      borderColor: 'border-cyan-200',
      icon: Microscope
    }
  }

  if (
    combined.includes('surg') ||
    combined.includes('qall') ||
    combined.includes('theatre') ||
    combined.includes('ward') ||
    combined.includes('bed') ||
    combined.includes('inpatient') ||
    combined.includes('jiif') ||
    combined.includes('operation') ||
    combined.includes('emergency')
  ) {
    return {
      key: 'SURGERY',
      categoryName: 'Surgery & Inpatient Care',
      badgeBg: 'bg-purple-50',
      badgeText: 'text-purple-700',
      borderColor: 'border-purple-200',
      icon: Bed
    }
  }

  // Default: Registration / Card Fee / Consultation
  return {
    key: 'REGISTRATION',
    categoryName: 'Consultation & Card Fee',
    badgeBg: 'bg-indigo-50',
    badgeText: 'text-indigo-700',
    borderColor: 'border-indigo-200',
    icon: Stethoscope
  }
}

function resolveCashierAndRole(p: any): { name: string; role: string } {
  if (!p) return { name: 'Reception Staff', role: 'RECEPTIONIST' }
  
  const isExpense = Number(p.amount) < 0 || 
    (p.patient_id && String(p.patient_id).toUpperCase() === 'EXPENSE') || 
    (p.invoice_no && String(p.invoice_no).toUpperCase().startsWith('EXP-')) ||
    ['SALARY', 'SUPPLIES', 'MAINTENANCE', 'RENT', 'UTILITIES', 'EQUIPMENT', 'EXPENSE'].includes(p.category || '')

  // 1. EXPENSES: Always show Admin
  if (isExpense) {
    const adminName = (p.received_by_role === 'ADMIN' && p.received_by_name) ? p.received_by_name : (p.processed_by || 'System Administrator')
    return { name: adminName, role: 'ADMIN' }
  }

  const dept = `${p.department || ''} ${p.service_type || ''} ${p.services_summary || ''} ${p.invoice_no || ''}`.toLowerCase()
  const isPharmacy = dept.includes('pharm') || dept.includes('med') || dept.includes('prescription') || (p.invoice_no && String(p.invoice_no).startsWith('INV-RX-'))

  // 2. PHARMACY PAYMENTS: Always show the actual Pharmacist who collected payment
  if (isPharmacy) {
    let pharmName = p.received_by_name
    if (!pharmName || pharmName === 'System Administrator' || p.received_by_role === 'ADMIN') {
      pharmName = 'Pharmacy Staff'
    }
    return { name: pharmName, role: 'PHARMACIST' }
  }

  // 3. RECEPTION PAYMENTS (Registration, Card fees, Diagnostics Lab & Rad, Consultation, Ward & Bed):
  // Always show the actual Receptionist who collected payment
  let recepName = p.received_by_name
  if (!recepName || recepName === 'System Administrator' || p.received_by_role === 'ADMIN' || p.received_by_role === 'PHARMACIST') {
    recepName = 'Reception Staff'
  }
  return { name: recepName, role: 'RECEPTIONIST' }
}

function isExpenseRecord(p: any): boolean {
  return Number(p.amount) < 0 ||
    (p.patient_id && String(p.patient_id).toUpperCase() === 'EXPENSE') ||
    (p.invoice_no && String(p.invoice_no).toUpperCase().startsWith('EXP-')) ||
    (p.service_type && String(p.service_type).toLowerCase().includes('salary'))
}

export default function AdminPaymentMonitoringPage() {
  const { isAuthenticated } = useAuth()
  const router = useRouter()

  const cachedPayments = adminCache.get<PaymentRecord[]>('admin:payments')
  const [loading, setLoading] = useState(!cachedPayments)
  const [payments, setPayments] = useState<PaymentRecord[]>(cachedPayments || [])

  // Search and Filter States
  const [searchQuery, setSearchQuery] = useState('')
  const [dateFilter, setDateFilter] = useState<'ALL' | 'TODAY' | 'WEEK' | 'MONTH'>('ALL')
  const [categoryFilter, setCategoryFilter] = useState<ServiceCategoryKey>('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [methodFilter, setMethodFilter] = useState('ALL')

  // Read-Only Payment Detail Modal
  const [selectedPayment, setSelectedPayment] = useState<PaymentRecord | null>(null)
  const [showDetailModal, setShowDetailModal] = useState(false)

  // Department Revenue & Debt Overview States
  const [pharmacyDebtInfo, setPharmacyDebtInfo] = useState<{ totalOutstanding: number; debtorsCount: number }>({
    totalOutstanding: 0,
    debtorsCount: 0
  })
  const [wardAdmissions, setWardAdmissions] = useState<any[]>([])
  const [pharmacyPrescriptions, setPharmacyPrescriptions] = useState<any[]>([])
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  // Reconciled Financials from Live Database
  const [dashboardFinancials, setDashboardFinancials] = useState<{
    revenueTotal: number
    monthRevenue: number
    expensesTotal: number
    monthExpenses: number
    netProfit: number
    monthNetProfit: number
    unpaidTotal?: number
    unpaidCount?: number
  } | null>(null)

  useEffect(() => {
    const storedToken = typeof window !== 'undefined' ? getTabToken() : null
    if (!isAuthenticated && !storedToken) {
      router.replace('/login')
    } else {
      loadPaymentData()
    }
  }, [isAuthenticated])

  const loadPaymentData = async () => {
    if (!adminCache.get('admin:payments')) {
      setLoading(true)
    }
    try {
      const tok = typeof window !== 'undefined' ? getTabToken() : null
      const authHeaders: Record<string, string> = tok ? { Authorization: `Bearer ${tok}` } : {}
      const [data, statsRes, labRes, radRes, debtsRes, admissionsRes, rxRes] = await Promise.all([
        receptionService.getPayments(),
        fetch('/api/v1/admin/dashboard-stats', { headers: authHeaders }).then(r => r.json()).catch(() => null),
        receptionService.getLabRequests().catch(() => []),
        radiologyService.getScanRequests().catch(() => []),
        fetch('/api/v1/pharmacy/debts', { headers: authHeaders }).then(r => r.json()).catch(() => null),
        fetch('/api/v1/admissions', { headers: authHeaders }).then(r => r.json()).catch(() => []),
        fetch('/api/v1/prescriptions', { headers: authHeaders }).then(r => r.json()).catch(() => [])
      ])

      // Synthesize Master Ledger Unpaid/Pending Diagnostic Orders (Lab & Radiology)
      const masterLedgerUnpaidPayments: PaymentRecord[] = []

      if (Array.isArray(labRes)) {
        labRes.forEach((l: any) => {
          const isPaid = (l.payment_status || '').toUpperCase() === 'PAID'
          const isCancelled = (l.status || '').toUpperCase() === 'CANCELLED'
          if (!isPaid && !isCancelled) {
            masterLedgerUnpaidPayments.push({
              id: 900000 + Number(l.id),
              patient_name: l.patient_name || 'Patient',
              patient_id: l.patient_id ? String(l.patient_id) : 'NH-0003',
              doctor_name: l.doctor_name || 'Attending Doctor',
              department: 'Laboratory',
              invoice_no: l.invoice_no || (l.request_id ? `INV-${l.request_id}` : `INV-LAB-${String(l.id).padStart(4, '0')}`),
              service_type: 'Laboratory',
              services_summary: l.test_names || 'Laboratory Diagnostic Investigation',
              amount: Number(l.total_fee || 0),
              payment_method: 'Awaiting Settlement',
              status: 'Unpaid',
              created_at: l.created_at || new Date().toISOString(),
              received_by_name: 'Reception Billing',
              received_by_role: 'RECEPTIONIST'
            })
          }
        })
      }

      if (Array.isArray(radRes)) {
        radRes.forEach((r: any) => {
          const isPaid = (r.payment_status || '').toUpperCase() === 'PAID'
          const isCancelled = (r.status || '').toUpperCase() === 'CANCELLED'
          if (!isPaid && !isCancelled) {
            masterLedgerUnpaidPayments.push({
              id: 950000 + Number(r.id),
              patient_name: r.patient_name || 'Patient',
              patient_id: r.patient_id ? String(r.patient_id) : 'NH-0003',
              doctor_name: r.doctor_name || 'Attending Doctor',
              department: 'Radiology & Imaging',
              service_type: 'Radiology',
              invoice_no: r.invoice_no || (r.request_id ? `INV-${r.request_id}` : `INV-RAD-${String(r.id).padStart(4, '0')}`),
              services_summary: r.scan_type || 'Radiology Imaging Scan',
              amount: Number(r.total_fee || 0),
              payment_method: 'Awaiting Settlement',
              status: 'Unpaid',
              created_at: r.created_at || new Date().toISOString(),
              received_by_name: 'Reception Billing',
              received_by_role: 'RECEPTIONIST'
            })
          }
        })
      }

      const allRecords = [
        ...masterLedgerUnpaidPayments,
        ...(Array.isArray(data) ? data : [])
      ]

      setPayments(allRecords)
      adminCache.set('admin:payments', allRecords, 30000)

      if (statsRes?.success && statsRes.stats) {
        setDashboardFinancials({
          revenueTotal: statsRes.stats.revenueTotal || 0,
          monthRevenue: statsRes.stats.monthRevenue || 0,
          expensesTotal: statsRes.stats.expensesTotal || 0,
          monthExpenses: statsRes.stats.monthExpenses || 0,
          netProfit: statsRes.stats.netProfit || 0,
          monthNetProfit: statsRes.stats.monthNetProfit || 0,
          unpaidTotal: statsRes.stats.unpaidTotal !== undefined ? statsRes.stats.unpaidTotal : undefined,
          unpaidCount: statsRes.stats.unpaidCount !== undefined ? statsRes.stats.unpaidCount : undefined
        })
      }

      if (debtsRes?.summary) {
        setPharmacyDebtInfo({
          totalOutstanding: Number(debtsRes.summary.total_outstanding || 0),
          debtorsCount: Number(debtsRes.summary.active_debtors || 0)
        })
      }

      if (Array.isArray(admissionsRes)) {
        setWardAdmissions(admissionsRes)
      }
      if (Array.isArray(rxRes)) {
        setPharmacyPrescriptions(rxRes)
      }

      setLastUpdated(new Date())
    } catch (err) {
      console.error('Error fetching payments data for Admin:', err)
    } finally {
      setLoading(false)
    }
  }

  // Robust Date Checkers
  const isToday = (dateStr?: string | null) => {
    if (!dateStr) return false
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return false
    const now = new Date()
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    )
  }

  const isThisMonth = (dateStr?: string | null) => {
    if (!dateStr) return false
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return false
    const now = new Date()
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth()
    )
  }

function normalizePaymentMethodName(method?: string | null): string {
  if (!method) return 'Cash'
  const m = method.trim().toLowerCase()
  if (m.includes('cash')) return 'Cash'
  if (m.includes('bank')) return 'Bank Transfer'
  if (m.includes('evc')) return 'EVC Plus'
  if (m.includes('zaad')) return 'Zaad'
  if (m.includes('sahal')) return 'Sahal'
  if (m.includes('card') || m.includes('credit')) return 'Credit Card'
  if (m.includes('mobile')) return 'Mobile Money'
  return method
}

function matchesPaymentMethod(paymentMethod: string | null | undefined, filter: string): boolean {
  if (!filter || filter === 'ALL') return true
  const norm = normalizePaymentMethodName(paymentMethod)
  return norm.toLowerCase() === filter.toLowerCase()
}

  // Filtered Payments List
  const filteredPayments = useMemo(() => {
    const now = new Date()

    return payments.filter(p => {
      // Category Filter (Service Purpose)
      if (categoryFilter !== 'ALL') {
        const classified = classifyService(p)
        if (classified.key !== categoryFilter) return false
      }

      // Search Query Filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const matchName = (p.patient_name || '').toLowerCase().includes(q)
        const matchPatientId = (p.patient_id || '').toLowerCase().includes(q)
        const matchInvoice = (p.invoice_no || '').toLowerCase().includes(q)
        const matchReceipt = (p.receipt_no || '').toLowerCase().includes(q)
        const matchPaymentId = `pay-${p.id}`.toLowerCase().includes(q) || String(p.id).includes(q)
        const matchDoctor = (p.doctor_name || '').toLowerCase().includes(q)
        const matchDept = (p.department || '').toLowerCase().includes(q)
        const matchReason =
          (p.service_type || '').toLowerCase().includes(q) ||
          (p.services_summary || '').toLowerCase().includes(q)
        const matchCashier =
          (p.received_by_name || p.processed_by || '').toLowerCase().includes(q)

        if (
          !matchName &&
          !matchPatientId &&
          !matchInvoice &&
          !matchReceipt &&
          !matchPaymentId &&
          !matchDoctor &&
          !matchDept &&
          !matchReason &&
          !matchCashier
        ) {
          return false
        }
      }

      // Status Filter
      if (statusFilter !== 'ALL') {
        const pStatus = (p.status || '').toLowerCase()
        const target = statusFilter.toLowerCase()
        if (target === 'pending' || target === 'unpaid') {
          if (pStatus !== 'pending' && pStatus !== 'unpaid' && pStatus !== 'partially paid') {
            return false
          }
        } else if (pStatus !== target) {
          return false
        }
      }

      // Method Filter
      if (methodFilter !== 'ALL' && !matchesPaymentMethod(p.payment_method, methodFilter)) {
        return false
      }

      // Date Filter
      if (dateFilter !== 'ALL') {
        if (!p.created_at) return true
        const pDate = new Date(p.created_at)
        if (isNaN(pDate.getTime())) return true

        if (dateFilter === 'TODAY') {
          if (!isToday(p.created_at)) return false
        } else if (dateFilter === 'WEEK') {
          const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
          if (pDate < sevenDaysAgo) return false
        } else if (dateFilter === 'MONTH') {
          if (!isThisMonth(p.created_at)) return false
        }
      }

      return true
    })
  }, [payments, searchQuery, categoryFilter, statusFilter, methodFilter, dateFilter])

  // 1. RECEPTION REVENUE
  const receptionPaidList = useMemo(() => {
    return payments.filter(p => 
      !isExpenseRecord(p) &&
      (p.status === 'Paid' || p.status === 'Completed') &&
      p.department !== 'Pharmacy' &&
      p.service_type !== 'PRESCRIPTION_BILLING' &&
      !p.invoice_no?.startsWith('INV-RX-') &&
      Number(p.amount) > 0
    )
  }, [payments])

  const receptionRevenueTotal = useMemo(() => {
    return receptionPaidList.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  }, [receptionPaidList])

  // 2. PHARMACY REVENUE (Prescriptions, OTC/POS Sales, Debt Repayments — includes Partial cash installments, excludes credit headers)
  const pharmacyPaidList = useMemo(() => {
    return payments.filter(p => {
      if (isExpenseRecord(p) || (p as any).is_void) return false
      const st = String(p.status || '').toLowerCase()
      const svc = String(p.service_type || '').toUpperCase()
      if (svc === 'PHARMACY_DEBT') return false
      const isPharm = p.department === 'Pharmacy' || svc === 'PRESCRIPTION_BILLING' || svc === 'POS_SALE' || svc === 'OTC_SALE' || svc === 'DEBT_REPAYMENT' || p.invoice_no?.startsWith('INV-RX-') || p.invoice_no?.startsWith('INV-POS-')
      if (!isPharm) return false
      return ['paid', 'completed', 'partial', 'partially paid'].includes(st) && Number(p.amount) > 0
    })
  }, [payments])

  const pharmacyRevenueTotal = useMemo(() => {
    return Number(pharmacyPaidList.reduce((sum, p) => sum + (Number(p.amount) || 0), 0).toFixed(2))
  }, [pharmacyPaidList])

  // 3. PHARMACY DEBT (Real Customer Credit Debts + Real Unpaid/Partially-Paid Prescription Balances, excluding External Pharmacy)
  const unpaidPrescriptionBalances = useMemo(() => {
    return pharmacyPrescriptions
      .map(rx => {
        const ps = String(rx.payment_status || '').toUpperCase()
        const ds = String(rx.dispense_status || '').toUpperCase()
        const st = String(rx.status || '').toUpperCase()
        if (st === 'CANCELLED' || ps.includes('EXTERNAL') || ds === 'EXTERNAL_PHARMACY' || st.includes('EXTERNAL')) {
          return 0
        }
        const tot = Number(rx.total_amount || 0)
        const pd = Number(rx.paid_amount || 0)
        return ps === 'PAID' && pd >= tot - 0.01 ? 0 : Math.max(0, Number((tot - pd).toFixed(2)))
      })
      .filter(rem => rem > 0.005)
  }, [pharmacyPrescriptions])

  const pharmacyDebtTotal = useMemo(() => {
    const unpaidRxSum = unpaidPrescriptionBalances.reduce((s, v) => s + v, 0)
    return Number((Number(pharmacyDebtInfo.totalOutstanding || 0) + unpaidRxSum).toFixed(2))
  }, [unpaidPrescriptionBalances, pharmacyDebtInfo.totalOutstanding])

  const pharmacyDebtorsCount = useMemo(() => {
    return Number(pharmacyDebtInfo.debtorsCount || 0) + unpaidPrescriptionBalances.length
  }, [unpaidPrescriptionBalances.length, pharmacyDebtInfo.debtorsCount])

  // 4. RECEPTION WARD DEBT
  const receptionUnpaidInvoices = useMemo(() => {
    return payments.filter(p => 
      p.department !== 'Pharmacy' &&
      p.service_type !== 'PRESCRIPTION_BILLING' &&
      !p.invoice_no?.startsWith('INV-RX-') &&
      (p.status === 'Pending' || p.status === 'Unpaid' || p.status === 'Partially Paid')
    )
  }, [payments])

  const receptionWardDebtTotal = useMemo(() => {
    const unpaidFromPayments = receptionUnpaidInvoices.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
    const unpaidAdmissions = (wardAdmissions || [])
      .filter((a: any) => a.status === 'ADMITTED' || a.status === 'OCCUPIED' || a.status === 'Active')
      .reduce((sum: number, a: any) => sum + (Number(a.daily_rate || 25)), 0)
    return unpaidFromPayments + unpaidAdmissions
  }, [receptionUnpaidInvoices, wardAdmissions])

  const receptionWardDebtCount = useMemo(() => {
    const activeAdmCount = (wardAdmissions || []).filter((a: any) => a.status === 'ADMITTED' || a.status === 'OCCUPIED' || a.status === 'Active').length
    return receptionUnpaidInvoices.length + activeAdmCount
  }, [receptionUnpaidInvoices.length, wardAdmissions])

  // Financial KPI Metrics (Reconciled with live database and dashboard stats)
  const isMethodFiltered = methodFilter !== 'ALL'

  const totalTransactionsCount = useMemo(() => {
    if (!isMethodFiltered) return payments.length
    return payments.filter(p => matchesPaymentMethod(p.payment_method, methodFilter)).length
  }, [payments, methodFilter, isMethodFiltered])

  const totalRevenueSum = useMemo(() => {
    if (!isMethodFiltered && dashboardFinancials?.revenueTotal !== undefined && dashboardFinancials.revenueTotal > 0) {
      return dashboardFinancials.revenueTotal
    }
    return payments
      .filter(p => {
        const isPaid = (p.status || 'Paid').toLowerCase() === 'paid'
        const matchMethod = matchesPaymentMethod(p.payment_method, methodFilter)
        return isPaid && Number(p.amount) > 0 && matchMethod
      })
      .reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0)
  }, [payments, dashboardFinancials, methodFilter, isMethodFiltered])

  const thisMonthRevenueSum = useMemo(() => {
    if (!isMethodFiltered && dashboardFinancials?.monthRevenue !== undefined) {
      return dashboardFinancials.monthRevenue
    }
    return payments
      .filter(p => {
        const isPaid = (p.status || 'Paid').toLowerCase() === 'paid'
        const matchMethod = matchesPaymentMethod(p.payment_method, methodFilter)
        return isPaid && Number(p.amount) > 0 && isThisMonth(p.created_at) && matchMethod
      })
      .reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0)
  }, [payments, dashboardFinancials, methodFilter, isMethodFiltered])

  const totalExpensesSum = useMemo(() => {
    if (!isMethodFiltered && dashboardFinancials?.expensesTotal !== undefined && dashboardFinancials.expensesTotal > 0) {
      return dashboardFinancials.expensesTotal
    }
    return payments
      .filter(p => {
        const isPaid = (p.status || 'Paid').toLowerCase() === 'paid'
        const matchMethod = matchesPaymentMethod(p.payment_method, methodFilter)
        return isPaid && Number(p.amount) < 0 && matchMethod
      })
      .reduce((acc, curr) => acc + Math.abs(Number(curr.amount) || 0), 0)
  }, [payments, dashboardFinancials, methodFilter, isMethodFiltered])

  const thisMonthExpensesSum = useMemo(() => {
    if (!isMethodFiltered && dashboardFinancials?.monthExpenses !== undefined) {
      return dashboardFinancials.monthExpenses
    }
    return payments
      .filter(p => {
        const isPaid = (p.status || 'Paid').toLowerCase() === 'paid'
        const matchMethod = matchesPaymentMethod(p.payment_method, methodFilter)
        return isPaid && Number(p.amount) < 0 && isThisMonth(p.created_at) && matchMethod
      })
      .reduce((acc, curr) => acc + Math.abs(Number(curr.amount) || 0), 0)
  }, [payments, dashboardFinancials, methodFilter, isMethodFiltered])

  const netProfitSum = useMemo(() => {
    if (!isMethodFiltered && dashboardFinancials?.netProfit !== undefined) {
      return dashboardFinancials.netProfit
    }
    return totalRevenueSum - totalExpensesSum
  }, [totalRevenueSum, totalExpensesSum, dashboardFinancials, isMethodFiltered])

  const thisMonthNetProfitSum = useMemo(() => {
    if (!isMethodFiltered && dashboardFinancials?.monthNetProfit !== undefined) {
      return dashboardFinancials.monthNetProfit
    }
    return thisMonthRevenueSum - thisMonthExpensesSum
  }, [thisMonthRevenueSum, thisMonthExpensesSum, dashboardFinancials, isMethodFiltered])

  const todayCollectionSum = useMemo(() => {
    return payments
      .filter(p => {
        const isPaid = (p.status || 'Paid').toLowerCase() === 'paid'
        const matchMethod = matchesPaymentMethod(p.payment_method, methodFilter)
        return isPaid && Number(p.amount) > 0 && isToday(p.created_at) && matchMethod
      })
      .reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0)
  }, [payments, methodFilter, isMethodFiltered])

  const pendingSum = useMemo(() => {
    if (!isMethodFiltered && dashboardFinancials?.unpaidTotal !== undefined && dashboardFinancials.unpaidTotal > 0) {
      return dashboardFinancials.unpaidTotal
    }
    return payments
      .filter(p => {
        const st = (p.status || '').toLowerCase()
        const matchMethod = matchesPaymentMethod(p.payment_method, methodFilter)
        return (st === 'pending' || st === 'unpaid' || st === 'partially paid') && matchMethod
      })
      .reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0)
  }, [payments, methodFilter, isMethodFiltered, dashboardFinancials])

  const pendingCount = useMemo(() => {
    if (!isMethodFiltered && dashboardFinancials?.unpaidCount !== undefined && dashboardFinancials.unpaidCount > 0) {
      return dashboardFinancials.unpaidCount
    }
    return payments.filter(p => {
      const st = (p.status || '').toLowerCase()
      const matchMethod = matchesPaymentMethod(p.payment_method, methodFilter)
      return (st === 'pending' || st === 'unpaid' || st === 'partially paid') && matchMethod
    }).length
  }, [payments, methodFilter, isMethodFiltered, dashboardFinancials])

  const refundedSum = useMemo(() => {
    return payments
      .filter(p => {
        const matchMethod = matchesPaymentMethod(p.payment_method, methodFilter)
        return (p.status || '').toLowerCase() === 'refunded' && matchMethod
      })
      .reduce((acc, curr) => acc + Math.abs(Number(curr.amount) || 0), 0)
  }, [payments, methodFilter, isMethodFiltered])

  // Category Summary Counts
  const categoryCounts = useMemo(() => {
    const counts: Record<string, { count: number; sum: number }> = {
      REGISTRATION: { count: 0, sum: 0 },
      LAB: { count: 0, sum: 0 },
      PHARMACY: { count: 0, sum: 0 },
      SURGERY: { count: 0, sum: 0 },
      SALARY: { count: 0, sum: 0 },
      EXPENSE: { count: 0, sum: 0 }
    }

    payments.forEach(p => {
      const isPaid = (p.status || 'Paid').toLowerCase() === 'paid'
      const cat = classifyService(p).key
      if (counts[cat]) {
        counts[cat].count += 1
        if (isPaid) {
          counts[cat].sum += Math.abs(Number(p.amount) || 0)
        }
      }
    })

    return counts
  }, [payments])

  // Format Date and Time in clean English
  const formatDateTime = (dateStr?: string | null) => {
    if (!dateStr) return { date: 'Today', time: '' }
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return { date: String(dateStr), time: '' }
    return {
      date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      time: d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
    }
  }

  // Print Receipt handler
  const handlePrintReceipt = () => {
    window.print()
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto custom-scrollbar bg-slate-50">
      <AdminViewOnlyBanner portalName="Hospital Payment Activity & Receipts Audit" />

      {/* Modern Top Header */}
      <AdminHeader
        title="Hospital Revenue & Payments Audit"
        subtitle="Patient Billing • Multi-Service Revenue • Cashier Settlements • Financial Audit Logs"
        badgeText="FINANCIAL AUDIT"
        showSearch={false}
      />

      {/* Main Workspace Container */}
      <main className="p-3 sm:p-5 lg:p-8 space-y-5 sm:space-y-6 max-w-[1750px] mx-auto w-full min-w-0 mt-6 sm:mt-7">

        {/* Department Revenue & Debt Overview (Reception Revenue, Pharmacy Revenue, Pharmacy Debt, Reception Ward Debt) */}
        <DepartmentRevenueDebtWidget
          receptionRevenue={receptionRevenueTotal}
          receptionCount={receptionPaidList.length}
          pharmacyRevenue={pharmacyRevenueTotal}
          pharmacyCount={pharmacyPaidList.length}
          pharmacyDebt={pharmacyDebtTotal}
          pharmacyDebtorsCount={pharmacyDebtorsCount}
          receptionWardDebt={receptionWardDebtTotal}
          receptionWardDebtCount={receptionWardDebtCount}
          onRefresh={loadPaymentData}
          loading={loading}
          lastUpdated={lastUpdated}
        />

        {/* 6 Financial Summary KPI Cards Connected Across Dashboards */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
          
          {/* Card 1: Total Revenue */}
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
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">
                  {isMethodFiltered ? `${methodFilter} REVENUE` : 'TOTAL REVENUE'}
                </span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <DollarSign className="w-4 h-4 text-emerald-300" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-black text-white truncate font-mono tracking-tight">
                ${totalRevenueSum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="flex items-center justify-between mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30 font-mono">
                Mo: ${thisMonthRevenueSum.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </span>
              <span className="text-[10px] text-rose-200/80 font-bold">Inflow</span>
            </div>
          </div>

          {/* Card 2: Total Expenses */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                <path d="M0 30 C 20 10, 40 35, 60 15 C 70 8, 75 10, 80 5 L 80 40 L 0 40 Z" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">
                  {isMethodFiltered ? `${methodFilter} EXPENSES` : 'TOTAL EXPENSES'}
                </span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Receipt className="w-4 h-4 text-rose-300" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-black text-white truncate font-mono tracking-tight">
                ${totalExpensesSum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="flex items-center justify-between mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30 font-mono">
                Mo: ${thisMonthExpensesSum.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </span>
              <span className="text-[10px] text-rose-200/80 font-bold">Outflow</span>
            </div>
          </div>

          {/* Card 3: Net Profit / Cash Flow */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <rect x="40" y="16" width="8" height="24" rx="2" fill="white" />
              <rect x="52" y="8" width="8" height="32" rx="2" fill="white" />
              <rect x="64" y="0" width="8" height="40" rx="2" fill="white" />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">
                  {isMethodFiltered ? `${methodFilter} NET` : 'NET BALANCE'}
                </span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Wallet className="w-4 h-4 text-purple-300" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-black text-white truncate font-mono tracking-tight">
                ${netProfitSum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="flex items-center justify-between mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30 font-mono">
                Mo: ${thisMonthNetProfitSum.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </span>
              <span className="text-[10px] text-rose-200/80 font-bold">Net Profit</span>
            </div>
          </div>

          {/* Card 4: Today's Revenue */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <rect x="40" y="24" width="8" height="16" rx="2" fill="white" />
              <rect x="52" y="16" width="8" height="24" rx="2" fill="white" />
              <rect x="64" y="8" width="8" height="32" rx="2" fill="white" />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">TODAY'S SHIFT</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <TrendingUp className="w-4 h-4 text-sky-300" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-black text-white truncate font-mono tracking-tight">
                ${todayCollectionSum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                <span>Settled today</span>
              </span>
            </div>
          </div>

          {/* Card 5: Pending / Unpaid */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <path d="M0 35 C 25 15, 50 35, 75 10 L 80 40 L 0 40 Z" fill="white" />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">PENDING / UNPAID</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <AlertTriangle className="w-4 h-4 text-amber-300" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-black text-white truncate font-mono tracking-tight">
                ${pendingSum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
                <span>{pendingCount > 0 ? `${pendingCount} Unpaid` : 'Settled'}</span>
              </span>
            </div>
          </div>

          {/* Card 6: Total Audited Payments */}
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
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">
                  {isMethodFiltered ? `${methodFilter} AUDIT` : 'TOTAL AUDITED'}
                </span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Receipt className="w-4 h-4 text-white" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-black text-white font-mono tracking-tight">{totalTransactionsCount}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                <span>Audit records</span>
              </span>
            </div>
          </div>
        </section>

        {/* Service Category Quick Selector Tabs */}
        <section className="bg-white rounded-2xl p-3 border border-rose-200/80 shadow-xs flex flex-wrap items-center gap-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 px-2 py-1 flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-[#D90B6F]" />
            <span>Service Category:</span>
          </div>

          <button
            onClick={() => setCategoryFilter('ALL')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              categoryFilter === 'ALL'
                ? 'bg-gradient-to-r from-[#D90B6F] to-[#1B3580] text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>All Services</span>
            <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-black ${
              categoryFilter === 'ALL' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700 font-mono'
            }`}>
              {payments.length}
            </span>
          </button>

          <button
            onClick={() => setCategoryFilter('REGISTRATION')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              categoryFilter === 'REGISTRATION'
                ? 'bg-gradient-to-r from-[#D90B6F] to-[#1B3580] text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Stethoscope className="w-3.5 h-3.5" />
            <span>Consultation & Card Fee</span>
            <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-black ${
              categoryFilter === 'REGISTRATION' ? 'bg-white/20 text-white' : 'bg-rose-100 text-[#D90B6F] font-mono'
            }`}>
              {categoryCounts.REGISTRATION.count} (${categoryCounts.REGISTRATION.sum.toFixed(0)})
            </span>
          </button>

          <button
            onClick={() => setCategoryFilter('LAB')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              categoryFilter === 'LAB'
                ? 'bg-gradient-to-r from-[#D90B6F] to-[#1B3580] text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Microscope className="w-3.5 h-3.5" />
            <span>Laboratory & Diagnostics</span>
            <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-black ${
              categoryFilter === 'LAB' ? 'bg-white/20 text-white' : 'bg-cyan-100 text-cyan-700 font-mono'
            }`}>
              {categoryCounts.LAB.count} (${categoryCounts.LAB.sum.toFixed(0)})
            </span>
          </button>

          <button
            onClick={() => setCategoryFilter('PHARMACY')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              categoryFilter === 'PHARMACY'
                ? 'bg-gradient-to-r from-[#D90B6F] to-[#1B3580] text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Pill className="w-3.5 h-3.5" />
            <span>Pharmacy & Medications</span>
            <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-black ${
              categoryFilter === 'PHARMACY' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-700 font-mono'
            }`}>
              {categoryCounts.PHARMACY.count} (${categoryCounts.PHARMACY.sum.toFixed(0)})
            </span>
          </button>

          <button
            onClick={() => setCategoryFilter('SURGERY')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              categoryFilter === 'SURGERY'
                ? 'bg-gradient-to-r from-[#D90B6F] to-[#1B3580] text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Bed className="w-3.5 h-3.5" />
            <span>Surgery & Inpatient</span>
            <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-black ${
              categoryFilter === 'SURGERY' ? 'bg-white/20 text-white' : 'bg-purple-100 text-purple-700 font-mono'
            }`}>
              {categoryCounts.SURGERY.count} (${categoryCounts.SURGERY.sum.toFixed(0)})
            </span>
          </button>

          <button
            onClick={() => setCategoryFilter('SALARY')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              categoryFilter === 'SALARY'
                ? 'bg-gradient-to-r from-[#D90B6F] to-[#1B3580] text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Staff Salaries</span>
            <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-black ${
              categoryFilter === 'SALARY' ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-700 font-mono'
            }`}>
              {categoryCounts.SALARY.count} (${Math.abs(categoryCounts.SALARY.sum).toFixed(0)})
            </span>
          </button>

          <button
            onClick={() => setCategoryFilter('EXPENSE')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              categoryFilter === 'EXPENSE'
                ? 'bg-gradient-to-r from-[#D90B6F] to-[#1B3580] text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Hospital Expenses</span>
            <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-black ${
              categoryFilter === 'EXPENSE' ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700 font-mono'
            }`}>
              {categoryCounts.EXPENSE.count} (${Math.abs(categoryCounts.EXPENSE.sum).toFixed(0)})
            </span>
          </button>
        </section>

        {/* Search & Multi-Criteria Filters Toolbar */}
        <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 text-xs">
          
          {/* Search Input */}
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by Patient Name, ID (PAT-...), Invoice, Doctor, Cashier, or Department..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0091EA]"
            />
          </div>

          {/* Filter Selectors */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 shrink-0">
            
            {/* Date Filter */}
            <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-300">
              <Calendar className="w-3.5 h-3.5 text-[#0091EA]" />
              <select
                value={dateFilter}
                onChange={e => setDateFilter(e.target.value as any)}
                className="bg-transparent font-bold text-slate-700 focus:outline-none text-xs w-full cursor-pointer"
              >
                <option value="ALL">All Dates</option>
                <option value="TODAY">Today Only</option>
                <option value="WEEK">This Week (7d)</option>
                <option value="MONTH">This Month</option>
              </select>
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-300">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="bg-transparent font-bold text-slate-700 focus:outline-none text-xs w-full cursor-pointer"
              >
                <option value="ALL">All Statuses</option>
                <option value="Paid">Paid (Settled)</option>
                <option value="Pending">Pending / Unpaid ({pendingCount})</option>
                <option value="Partially Paid">Partially Paid</option>
                <option value="Refunded">Refunded</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            {/* Payment Method Filter */}
            <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-300 col-span-2 sm:col-span-1">
              <Wallet className="w-3.5 h-3.5 text-indigo-600" />
              <select
                value={methodFilter}
                onChange={e => setMethodFilter(e.target.value)}
                className="bg-transparent font-bold text-slate-700 focus:outline-none text-xs w-full cursor-pointer"
              >
                <option value="ALL">All Methods</option>
                <option value="EVC Plus">EVC Plus</option>
                <option value="Cash">Cash (Manual)</option>
                <option value="Zaad">Zaad Service</option>
                <option value="Sahal">Sahal Service</option>
                <option value="Credit Card">Credit / Debit Card</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Insurance">Insurance Provider</option>
              </select>
            </div>

          </div>

          <button
            onClick={loadPaymentData}
            title="Refresh Payment Records"
            className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold border border-slate-300 cursor-pointer shrink-0 flex items-center justify-center gap-1"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#0091EA]' : ''}`} />
            <span className="lg:hidden text-xs">Refresh</span>
          </button>

        </section>

        {/* Payments Data Table */}
        <section className="bg-white rounded-2xl md:rounded-3xl border border-rose-200/80 shadow-xs overflow-hidden">
          
          {/* Table Subheader */}
          <div className="p-4 sm:p-5 border-b border-rose-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-slate-900">
                  Hospital Financial Audit Directory
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-50 text-[#D90B6F] border border-rose-200/60">
                  LIVE AUDIT FEED
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Detailed transaction records displaying patient payer, fee amount, timestamp, cashier staff, and service reason
              </p>
            </div>
            
            <div className="text-xs font-bold text-slate-500 bg-rose-50/50 px-3 py-1.5 rounded-xl border border-rose-200/60">
              Showing <strong className="text-slate-900 font-mono">{filteredPayments.length}</strong> of <strong className="text-slate-900 font-mono">{payments.length}</strong> payments
            </div>
          </div>

          {/* Data Table */}
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
              <thead>
                <tr className="bg-rose-50/70 border-b border-rose-200/80 text-[10px] font-black text-slate-600 uppercase tracking-wider whitespace-nowrap">
                  <th className="py-3 px-3 sm:px-4 whitespace-nowrap">Payment Ref</th>
                  <th className="py-3 px-3 sm:px-4 whitespace-nowrap">Patient (Payer)</th>
                  <th className="py-3 px-4 hidden md:table-cell whitespace-nowrap">Service Purpose</th>
                  <th className="py-3 px-3 sm:px-4 text-right whitespace-nowrap">Amount ($)</th>
                  <th className="py-3 px-4 hidden sm:table-cell whitespace-nowrap">Method</th>
                  <th className="py-3 px-4 hidden lg:table-cell whitespace-nowrap">Collected By</th>
                  <th className="py-3 px-3 sm:px-4 whitespace-nowrap">Date & Time</th>
                  <th className="py-3 px-3 sm:px-4 text-center whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 text-center hidden sm:table-cell whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium whitespace-nowrap">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-16 text-center text-slate-400 font-bold whitespace-nowrap">
                      <div className="inline-block animate-spin text-2xl mb-2 text-[#0091EA]">
                        <RefreshCw className="w-7 h-7 mx-auto" />
                      </div>
                      <div className="text-sm">Loading Verified Financial Records...</div>
                    </td>
                  </tr>
                ) : filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-16 text-center text-slate-400 font-medium whitespace-nowrap">
                      <Search className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <div className="text-sm font-bold text-slate-700">No payment records found</div>
                      <div className="text-xs text-slate-400 mt-1">Try adjusting your search query, service category, or date filters.</div>
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map(p => {
                    const isPaid = (p.status || '').toLowerCase() === 'paid'
                    const isPending = (p.status || '').toLowerCase() === 'pending'
                    const isRefunded = (p.status || '').toLowerCase() === 'refunded'
                    const classified = classifyService(p)
                    const CatIcon = classified.icon
                    const dt = formatDateTime(p.created_at)

                    const cashier = resolveCashierAndRole(p)
                    const cashierName = cashier.name
                    const cashierRole = cashier.role

                    return (
                      <tr
                        key={p.id}
                        className="hover:bg-slate-50/80 transition-colors group cursor-default whitespace-nowrap"
                      >
                        {/* 1. Payment & Invoice ID */}
                        <td className="py-3 px-3 sm:px-4 whitespace-nowrap">
                          <div className="font-mono font-black text-[#0091EA] text-xs flex items-center gap-1 whitespace-nowrap">
                            <span>PAY-{String(p.id).padStart(5, '0')}</span>
                          </div>
                          {p.invoice_no && (
                            <div className="text-[10px] font-mono text-slate-400 mt-0.5 whitespace-nowrap">
                              {p.invoice_no}
                            </div>
                          )}
                        </td>

                        {/* 2. Patient (Payer) */}
                        <td className="py-3 px-3 sm:px-4 whitespace-nowrap">
                          <div className="font-bold text-slate-900 text-xs sm:text-sm flex items-center gap-1.5 whitespace-nowrap">
                            {Number(p.amount) < 0 ? (
                              classified.key === 'SALARY' ? (
                                <UserCheck className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                              ) : (
                                <Building2 className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              )
                            ) : (
                              <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <span className="truncate max-w-[140px] sm:max-w-none whitespace-nowrap">{p.patient_name}</span>
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-500 whitespace-nowrap">
                            <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded font-semibold text-slate-700 whitespace-nowrap">
                              {p.patient_id || (Number(p.amount) < 0 ? 'EXPENSE' : 'Walk-In')}
                            </span>
                          </div>
                        </td>

                        {/* 3. Service Purpose & Category Badge */}
                        <td className="py-3 px-4 hidden md:table-cell whitespace-nowrap">
                          <div className="flex flex-col gap-1 whitespace-nowrap">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-black w-max whitespace-nowrap ${classified.badgeBg} ${classified.badgeText} ${classified.borderColor}`}>
                              <CatIcon className="w-3 h-3 shrink-0" />
                              <span>{classified.categoryName}</span>
                            </span>
                            <div className="text-[11px] font-medium text-slate-800 truncate max-w-[220px] whitespace-nowrap" title={p.services_summary || p.service_type || ''}>
                              {p.services_summary || p.service_type || 'General Medical Service'}
                            </div>
                            <div className="text-[10px] text-slate-500 whitespace-nowrap">
                              Department: <strong className="text-slate-700">{p.department || 'Outpatient (OPD)'}</strong>
                            </div>
                          </div>
                        </td>

                        {/* 4. Amount */}
                        <td className="py-3 px-3 sm:px-4 text-right whitespace-nowrap">
                          <div className={`font-mono font-black text-xs sm:text-sm whitespace-nowrap ${Number(p.amount) < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                            {Number(p.amount) < 0 ? `-$${Math.abs(Number(p.amount)).toFixed(2)}` : `$${Number(p.amount).toFixed(2)}`}
                          </div>
                          {Number(p.amount) < 0 ? (
                            <span className="inline-block text-[9px] font-bold text-rose-600 bg-rose-50 px-1 py-0.2 rounded border border-rose-200 mt-0.5 whitespace-nowrap">
                              Outflow
                            </span>
                          ) : null}
                        </td>

                        {/* 5. Payment Method */}
                        <td className="py-3 px-4 hidden sm:table-cell whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 text-slate-700 font-bold text-[11px] border border-slate-200 whitespace-nowrap">
                            <Wallet className="w-3 h-3 text-[#0091EA] shrink-0" />
                            <span>{p.payment_method || 'Cash'}</span>
                          </span>
                        </td>

                        {/* 6. Collected By (Cashier) */}
                        <td className="py-3 px-4 hidden lg:table-cell whitespace-nowrap">
                          <div className="flex items-center gap-1.5 whitespace-nowrap">
                            <div className="w-6 h-6 rounded-full bg-indigo-50 text-indigo-700 font-bold flex items-center justify-center text-[10px] shrink-0 border border-indigo-200">
                              <UserCheck className="w-3.5 h-3.5" />
                            </div>
                            <div className="whitespace-nowrap">
                              <div className="font-bold text-slate-800 text-xs truncate max-w-[130px] whitespace-nowrap">
                                {cashierName}
                              </div>
                              <div className="text-[9px] font-black uppercase tracking-wider text-slate-400 whitespace-nowrap">
                                {cashierRole}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* 7. Date & Time (One single clean line without vertical breaking) */}
                        <td className="py-3 px-3 sm:px-4 text-[11px] font-mono text-slate-600 whitespace-nowrap">
                          <div className="font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap">
                            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:inline" />
                            <span>{dt.date}</span>
                            <span className="text-slate-300">•</span>
                            <span className="text-slate-500 font-medium">{dt.time || 'N/A'}</span>
                          </div>
                        </td>

                        {/* 8. Status */}
                        <td className="py-3 px-3 sm:px-4 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border whitespace-nowrap ${
                              isPaid
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : isPending || (p.status || '').toLowerCase() === 'unpaid'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : isRefunded
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            <span>●</span>
                            <span>{p.status || 'Paid'}</span>
                          </span>
                        </td>

                        {/* 9. Action */}
                        <td className="py-3 px-4 text-center hidden sm:table-cell whitespace-nowrap">
                          <button
                            onClick={() => {
                              setSelectedPayment(p)
                              setShowDetailModal(true)
                            }}
                            className="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#0091EA] font-extrabold text-[11px] border border-sky-200 transition-all cursor-pointer inline-flex items-center gap-1 shadow-xs"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Details</span>
                          </button>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Live Recent Payment Activity Audit Feed */}
        <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#0091EA]" />
                <span>Recent Financial Settlement Stream</span>
              </h3>
              <p className="text-xs text-slate-500">
                Audited stream of completed transactions recorded at the Reception Desk
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              LIVE FEED
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {payments.slice(0, 6).map(p => {
              const classified = classifyService(p)
              const CatIcon = classified.icon
              const dt = formatDateTime(p.created_at)

              return (
                <div
                  key={p.id}
                  onClick={() => {
                    setSelectedPayment(p)
                    setShowDetailModal(true)
                  }}
                  className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 hover:border-[#0091EA]/50 hover:bg-sky-50/20 transition-all cursor-pointer flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl ${classified.badgeBg} ${classified.badgeText} border ${classified.borderColor} flex items-center justify-center shrink-0`}>
                      <CatIcon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 text-xs truncate flex items-center gap-1.5">
                        <span>{p.patient_name}</span>
                        <span className="text-[10px] font-mono text-slate-400">({p.patient_id || 'PAT'})</span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {classified.categoryName} &bull; <strong className="text-slate-700">{p.payment_method}</strong>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        Cashier: {p.received_by_name || p.processed_by || 'Reception Desk'}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-black text-slate-900 text-sm font-mono">
                      ${Number(p.amount).toFixed(2)}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                      {dt.time || 'Today'}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

      </main>

      {/* READ-ONLY AUDIT & RECEIPT DETAILS MODAL (CLEAN WHITE) */}
      {showDetailModal && selectedPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-7 shadow-2xl border border-slate-200 space-y-5 text-slate-800 max-h-[90vh] overflow-y-auto custom-scrollbar">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-sky-50 text-[#0091EA] border border-sky-100 flex items-center justify-center font-black">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 tracking-tight">
                    PAYMENT AUDIT RECEIPT
                  </h3>
                  <p className="font-mono text-xs text-[#0091EA] font-bold">
                    PAY-{String(selectedPayment.id).padStart(5, '0')} &bull; {selectedPayment.invoice_no || `INV-${selectedPayment.id}`}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowDetailModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 font-bold flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 5 Core Information Breakdown */}
            <div className="space-y-4 text-xs">

              {/* 1. AMOUNT COLLECTED / DISBURSED */}
              {Number(selectedPayment.amount) < 0 ? (
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200">
                  <div className="text-[10px] font-black uppercase text-rose-700 tracking-wider">
                    1. FINANCIAL OUTFLOW DISBURSEMENT
                  </div>
                  <div className="flex items-baseline justify-between mt-2">
                    <div className="text-2xl font-black text-rose-700 font-mono">
                      -${Math.abs(Number(selectedPayment.amount)).toFixed(2)}
                    </div>
                    <span className="px-3 py-1 rounded-full text-xs font-black bg-rose-100 text-rose-800 border border-rose-300">
                      Disbursed / Paid
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-rose-200 text-[11px]">
                    <div>
                      <span className="text-rose-600 font-semibold block text-[10px]">Payment Source:</span>
                      <strong className="text-slate-900 font-bold">{selectedPayment.payment_method || 'Cash'}</strong>
                    </div>
                    <div>
                      <span className="text-rose-600 font-semibold block text-[10px]">Expense Ref / No:</span>
                      <strong className="text-rose-700 font-bold">{selectedPayment.invoice_no || selectedPayment.receipt_no || 'N/A'}</strong>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-black uppercase text-slate-500 tracking-wider">
                    1. AMOUNT COLLECTED & SETTLEMENT
                  </div>
                  <div className="flex items-baseline justify-between mt-2">
                    <div className="text-2xl font-black text-slate-900 font-mono">
                      ${Number(selectedPayment.amount).toFixed(2)}
                    </div>
                    <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
                      {selectedPayment.status || 'Paid'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-slate-200 text-[11px]">
                    <div>
                      <span className="text-slate-500 font-semibold block text-[10px]">Payment Method:</span>
                      <strong className="text-slate-900 font-bold">{selectedPayment.payment_method || 'Cash'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 font-semibold block text-[10px]">Discount Given:</span>
                      <strong className="text-emerald-700 font-bold">${Number(selectedPayment.discount || 0).toFixed(2)}</strong>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. PAYER DETAILS (Patient) */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-[10px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#0091EA]" />
                  <span>2. PAYER (PATIENT DETAILS)</span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  <div>
                    <span className="text-slate-500 text-[10px] block">Patient Full Name:</span>
                    <strong className="text-slate-900 font-bold">{selectedPayment.patient_name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[10px] block">Patient ID / MRN:</span>
                    <strong className="font-mono text-[#0091EA] font-bold">{selectedPayment.patient_id || 'Walk-In'}</strong>
                  </div>
                </div>
                {selectedPayment.doctor_name && (
                  <div className="pt-2 border-t border-slate-200 text-xs">
                    <span className="text-slate-500 text-[10px] block">Assigned Doctor:</span>
                    <strong className="text-slate-800 font-bold">{selectedPayment.doctor_name}</strong>
                  </div>
                )}
              </div>

              {/* 3. SERVICE PURPOSE */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-[10px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
                  <Stethoscope className="w-3.5 h-3.5 text-indigo-600" />
                  <span>3. SERVICE PURPOSE & REASON</span>
                </div>
                
                {(() => {
                  const cat = classifyService(selectedPayment)
                  const Icon = cat.icon
                  return (
                    <div className="pt-1 space-y-2">
                      <div className="flex items-center gap-2">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-black ${cat.badgeBg} ${cat.badgeText} ${cat.borderColor}`}>
                          <Icon className="w-3.5 h-3.5" />
                          <span>{cat.categoryName}</span>
                        </span>
                      </div>
                      <div className="text-xs">
                        <span className="text-slate-500 text-[10px] block">Detailed Summary / Item:</span>
                        <p className="font-bold text-slate-900 mt-0.5">
                          {selectedPayment.services_summary || selectedPayment.service_type || 'General Medical Service'}
                        </p>
                      </div>
                      <div className="text-xs">
                        <span className="text-slate-500 text-[10px] block">Department:</span>
                        <p className="font-bold text-slate-800">
                          {selectedPayment.department || 'Outpatient Department (OPD)'}
                        </p>
                      </div>
                    </div>
                  )
                })()}
              </div>

              {/* 4. CASHIER & TIMESTAMP */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1">
                    <UserCheck className="w-3 h-3 text-emerald-600" />
                    <span>4. COLLECTED BY</span>
                  </div>
                    {(() => {
                      const cashier = resolveCashierAndRole(selectedPayment)
                      return (
                        <>
                          <strong className="text-slate-900 font-bold block">
                            {cashier.name}
                          </strong>
                          <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                            {cashier.role}
                          </span>
                        </>
                      )
                    })()}
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1">
                    <Clock className="w-3 h-3 text-indigo-600" />
                    <span>5. TIMESTAMP</span>
                  </div>
                  <div className="mt-1.5 font-mono">
                    <strong className="text-slate-900 font-bold block text-xs">
                      {formatDateTime(selectedPayment.created_at).date}
                    </strong>
                    <span className="text-[10px] text-slate-500 font-medium">
                      {formatDateTime(selectedPayment.created_at).time}
                    </span>
                  </div>
                </div>
              </div>

            </div>

            {/* Read-Only Notice */}
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-[11px] text-amber-800 font-medium flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 text-amber-600" />
              <span>
                <strong>READ ONLY:</strong> Payment auditing is locked for administrative review. Reversals and refunds are processed strictly by Reception.
              </span>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 flex-wrap gap-2">
              <button
                onClick={handlePrintReceipt}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Printer className="w-4 h-4 text-slate-500" />
                <span>Print Receipt Slip</span>
              </button>

              <div className="flex items-center gap-2">
                {(Number(selectedPayment.amount) < 0 || selectedPayment.service_type === 'Staff Salary' || selectedPayment.service_type === 'Expense') && (
                  <button
                    onClick={() => {
                      setShowDetailModal(false)
                      router.push('/admin/expenses')
                    }}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm transition-all"
                  >
                    <DollarSign className="w-4 h-4" />
                    <span>View in Expense Module</span>
                  </button>
                )}

                <button
                  onClick={() => setShowDetailModal(false)}
                  className="px-5 py-2 rounded-xl bg-[#0091EA] hover:bg-[#0081cb] text-white font-bold text-xs cursor-pointer shadow-sm transition-all"
                >
                  Close
                </button>
              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  )
}
