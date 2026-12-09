'use client'

import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { validateAmount, validateNonNumericText, blockNonDecimalKeyDown, sanitizeDecimalInput } from '@/lib/validation'
import {
  DollarSign,
  Plus,
  Search,
  Filter,
  Calendar,
  CreditCard,
  Building2,
  Zap,
  Droplet,
  Globe,
  Wrench,
  Package,
  UserCheck,
  FileSpreadsheet,
  Download,
  Eye,
  Edit2,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  X,
  Upload,
  FileText,
  BarChart3,
  PieChart,
  TrendingDown,
  Info,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  ArrowUpDown,
  Receipt,
  Users,
  Wallet,
  Menu,
  Banknote,
  Smartphone,
  ShieldCheck,
  ChevronDown,
  Pencil
} from 'lucide-react'
import Link from 'next/link'
import { useAdminSidebar } from '@/lib/adminSidebarContext'
import { adminCache } from '@/lib/adminCache'
import PaymentSourceBalancesWidget from '@/components/expenses/PaymentSourceBalancesWidget'
import StaffPayrollView from '@/components/expenses/StaffPayrollView'
import PendingPaymentsView from '@/components/expenses/PendingPaymentsView'
import PayPendingExpenseModal from '@/components/expenses/PayPendingExpenseModal'

// Currency format helper
const formatMoney = (amount: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(amount)
}

const CATEGORIES = [
  'Staff Salaries',
  'Rent',
  'Electricity',
  'Water',
  'Internet',
  'Maintenance & Repairs',
  'Other Expenses'
] as const

const OTHER_SUBCATEGORIES = [
  'Medical / Office Supplies',
  'Transportation',
  'Communication',
  'Food & Refreshments',
  'Cleaning',
  'Other'
] as const

const MAINTENANCE_SUBCATEGORIES = [
  'Medical equipment repairs',
  'IT equipment repairs',
  'Furniture repairs',
  'Building/facility repairs',
  'General maintenance',
  'Other repairs'
] as const

const PAYMENT_METHODS = [
  'Cash',
  'Bank Transfer',
  'EVC Plus',
  'Zaad',
  'Sahal',
  'Mobile Money',
  'Credit Card',
  'Other'
]

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]

const parseSalaryMonth = (str: string) => {
  if (!str) {
    const d = new Date()
    return { month: MONTH_NAMES[d.getMonth()], year: d.getFullYear() }
  }
  const parts = str.trim().split(/\s+/)
  if (parts.length >= 2) {
    const m = parts[0]
    const y = parseInt(parts[1], 10)
    if (MONTH_NAMES.includes(m) && !isNaN(y)) {
      return { month: m, year: y }
    }
  }
  const d = new Date(str)
  if (!isNaN(d.getTime())) {
    return { month: MONTH_NAMES[d.getMonth()], year: d.getFullYear() }
  }
  const now = new Date()
  return { month: MONTH_NAMES[now.getMonth()], year: now.getFullYear() }
}

const toMonthInputValue = (str: string) => {
  const { month, year } = parseSalaryMonth(str)
  const idx = MONTH_NAMES.indexOf(month)
  const mStr = String(idx + 1).padStart(2, '0')
  return `${year}-${mStr}`
}

const fromMonthInputValue = (val: string) => {
  if (!val) {
    const d = new Date()
    return `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`
  }
  const [y, m] = val.split('-')
  const monthIdx = parseInt(m, 10) - 1
  if (monthIdx >= 0 && monthIdx < 12) {
    return `${MONTH_NAMES[monthIdx]} ${y}`
  }
  const d = new Date()
  return `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`
}

interface EmployeeUser {
  id: number
  full_name: string
  email: string
  role: string
  department: string
  phone?: string
}

interface Expense {
  id: number
  expense_no: string
  category: string
  sub_category?: string | null
  title: string
  description?: string | null
  amount: number
  expense_date: string
  paid_to: string
  employee_id?: number | null
  employee_name?: string | null
  department?: string | null
  salary_month?: string | null
  basic_salary?: number | null
  allowance?: number | null
  bonus?: number | null
  deduction?: number | null
  net_salary?: number | null
  payment_method: string
  payment_status: 'Paid' | 'Pending'
  payment_date?: string | null
  reference_no?: string | null
  attachment_url?: string | null
  attachment_name?: string | null
  created_by_id?: number | null
  created_by_name?: string | null
  updated_by_name?: string | null
  is_void: boolean
  void_reason?: string | null
  voided_at?: string | null
  voided_by?: string | null
  created_at: string
  updated_at: string
  employee?: EmployeeUser | null
}

interface SummaryData {
  totalRevenue?: number
  todayRevenue?: number
  allTimeRevenue?: number
  allTimeExpenses?: number
  allTimeNetProfit?: number
  netProfit?: number
  profitMargin?: number
  totalExpenses: number
  staffSalaries: number
  rent: number
  utilities: number
  electricity: number
  water: number
  internet: number
  maintenance: number
  otherExpenses: number
  totalPaid: number
  totalPending: number
}

interface MonthlyTrendItem {
  month: string
  label: string
  total: number
  salaries: number
  operational: number
}

interface CategoryBreakdownItem {
  category: string
  total: number
  count: number
  percentage: number
}

interface OtherSubBreakdownItem {
  subCategory: string
  total: number
  count: number
  percentage: number
}

export default function ExpensesPage() {
  const { toggleMobile } = useAdminSidebar()

  // Data States
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [employees, setEmployees] = useState<EmployeeUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState<SummaryData>({
    totalRevenue: 0,
    todayRevenue: 0,
    allTimeRevenue: 0,
    allTimeExpenses: 0,
    allTimeNetProfit: 0,
    netProfit: 0,
    profitMargin: 0,
    totalExpenses: 0,
    staffSalaries: 0,
    rent: 0,
    utilities: 0,
    electricity: 0,
    water: 0,
    internet: 0,
    maintenance: 0,
    otherExpenses: 0,
    totalPaid: 0,
    totalPending: 0
  })

  // Pagination & Filtering
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(20)
  const [totalCount, setTotalCount] = useState(0)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [subCategoryFilter, setSubCategoryFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [methodFilter, setMethodFilter] = useState('ALL')
  const [datePreset, setDatePreset] = useState<'all' | 'today' | 'this_week' | 'this_month' | 'last_month' | 'custom'>('this_month')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [includeVoid, setIncludeVoid] = useState(false)
  const [showMobileFilters, setShowMobileFilters] = useState(false)

  const activeFilterCount = useMemo(() => {
    let count = 0
    if (categoryFilter !== 'ALL') count++
    if (statusFilter !== 'ALL') count++
    if (methodFilter !== 'ALL') count++
    if (includeVoid) count++
    return count
  }, [categoryFilter, statusFilter, methodFilter, includeVoid])

  // Module Navigation Tabs State
  const [activeTab, setActiveTab] = useState<'all' | 'payroll' | 'pending'>('all')

  // Modals
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create')
  const [editingExpenseId, setEditingExpenseId] = useState<number | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null)
  const [isVoidModalOpen, setIsVoidModalOpen] = useState(false)
  const [expenseToVoid, setExpenseToVoid] = useState<Expense | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidSubmitting, setVoidSubmitting] = useState(false)
  const [isReportsOpen, setIsReportsOpen] = useState(false)

  // Pay Pending Modal State
  const [selectedExpenseForPay, setSelectedExpenseForPay] = useState<any | null>(null)
  const [isPayPendingModalOpen, setIsPayPendingModalOpen] = useState(false)

  // Analytics & Summary Details from /summary
  const [monthlyTrends, setMonthlyTrends] = useState<MonthlyTrendItem[]>([])
  const [categoryBreakdown, setCategoryBreakdown] = useState<CategoryBreakdownItem[]>([])
  const [otherSubBreakdown, setOtherSubBreakdown] = useState<OtherSubBreakdownItem[]>([])

  // Toast Notification
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'warning' } | null>(null)

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'warning' = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }, [])

  // Form State
  const defaultMonth = () => {
    const d = new Date()
    return d.toLocaleString('en-US', { month: 'long', year: 'numeric' })
  }

  const [formData, setFormData] = useState({
    category: 'Staff Salaries',
    subCategory: '',
    title: '',
    description: '',
    amount: '',
    expenseDate: new Date().toISOString().split('T')[0],
    paidTo: '',
    paymentMethod: 'Cash',
    paymentStatus: 'Paid' as 'Paid' | 'Pending',
    referenceNo: '',
    attachmentUrl: '',
    attachmentName: '',
    // Staff Salary fields
    employeeId: '',
    salaryMonth: defaultMonth(),
    basicSalary: '',
    allowance: '',
    bonus: '',
    deduction: '',
    netSalary: 0
  })

  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null)
  const [uploadingFile, setUploadingFile] = useState(false)
  const [formSubmitting, setFormSubmitting] = useState(false)
  const [isEmpSelectOpen, setIsEmpSelectOpen] = useState(false)
  const [empSearchQuery, setEmpSearchQuery] = useState('')

  // Fetch Employees for Salary Dropdown
  const fetchEmployees = async () => {
    const cachedEmps = adminCache.get<EmployeeUser[]>('admin_expenses_employees', 60000)
    if (cachedEmps) {
      setEmployees(cachedEmps)
      return
    }
    try {
      const res = await fetch('/api/v1/users?limit=500')
      if (res.ok) {
        const data = await res.json()
        setEmployees(data)
        adminCache.set('admin_expenses_employees', data)
      }
    } catch (err) {
      console.warn('Failed to fetch employees list', err)
    }
  }

  // Fetch Expenses with current filters
  const fetchExpenses = useCallback(async () => {
    const params = new URLSearchParams()
    params.set('page', String(page))
    params.set('limit', String(limit))
    if (search.trim()) params.set('search', search.trim())
    if (categoryFilter !== 'ALL') params.set('category', categoryFilter)
    if (subCategoryFilter !== 'ALL') params.set('sub_category', subCategoryFilter)
    if (statusFilter !== 'ALL') params.set('payment_status', statusFilter)
    if (methodFilter !== 'ALL') params.set('payment_method', methodFilter)
    if (datePreset !== 'all') params.set('date_preset', datePreset)
    if (datePreset === 'custom' && startDate && endDate) {
      params.set('start_date', startDate)
      params.set('end_date', endDate)
    }
    if (includeVoid) params.set('include_void', 'true')

    const cacheKey = `admin_expenses_${params.toString()}`
    const cached = adminCache.getAny<any>(cacheKey)
    if (cached) {
      setExpenses(cached.expenses || [])
      setTotalCount(cached.pagination?.totalCount || 0)
      if (cached.summary) setSummary(cached.summary)
      setLoading(false)
    } else {
      setLoading(true)
    }
    setError(null)
    try {
      const res = await fetch(`/api/v1/admin/expenses?${params.toString()}`)
      if (!res.ok) {
        const errData = await res.json()
        throw new Error(errData.detail || 'Failed to fetch expenses')
      }
      const data = await res.json()
      setExpenses(data.expenses || [])
      setTotalCount(data.pagination?.totalCount || 0)
      if (data.summary) {
        setSummary(data.summary)
      }
      adminCache.set(cacheKey, data)
    } catch (err: any) {
      setError(err.message || 'An error occurred while loading expenses.')
    } finally {
      setLoading(false)
    }
  }, [page, limit, search, categoryFilter, subCategoryFilter, statusFilter, methodFilter, datePreset, startDate, endDate, includeVoid])

  // Fetch Summary Analytics for Charts & Reports
  const fetchSummaryAnalytics = async () => {
    const cachedSummary = adminCache.getAny<any>('admin_expenses_summary')
    if (cachedSummary) {
      setMonthlyTrends(cachedSummary.monthlyTrends || [])
      setCategoryBreakdown(cachedSummary.categoryBreakdown || [])
      setOtherSubBreakdown(cachedSummary.otherSubCategoryBreakdown || [])
    }
    try {
      const res = await fetch('/api/v1/admin/expenses/summary')
      if (res.ok) {
        const data = await res.json()
        setMonthlyTrends(data.monthlyTrends || [])
        setCategoryBreakdown(data.categoryBreakdown || [])
        setOtherSubBreakdown(data.otherSubCategoryBreakdown || [])
        adminCache.set('admin_expenses_summary', data)
      }
    } catch (err) {
      console.warn('Failed to load summary analytics', err)
    }
  }

  useEffect(() => {
    fetchExpenses()
  }, [fetchExpenses])

  useEffect(() => {
    fetchEmployees()
    fetchSummaryAnalytics()
  }, [])

  // Auto-calculate Net Salary: Basic + Allowance + Bonus - Deduction
  const computedNetSalary = useMemo(() => {
    const basic = Math.max(0, parseFloat(formData.basicSalary) || 0)
    const allow = Math.max(0, parseFloat(formData.allowance) || 0)
    const bon = Math.max(0, parseFloat(formData.bonus) || 0)
    const ded = Math.max(0, parseFloat(formData.deduction) || 0)
    return Math.max(0, basic + allow + bon - ded)
  }, [formData.basicSalary, formData.allowance, formData.bonus, formData.deduction])

  // Check Duplicate Salary dynamically
  useEffect(() => {
    let active = true
    if (formData.category === 'Staff Salaries' && formData.employeeId && formData.salaryMonth) {
      const checkDup = async () => {
        try {
          const url = `/api/v1/admin/expenses/check-duplicate-salary?employee_id=${formData.employeeId}&salary_month=${encodeURIComponent(formData.salaryMonth)}${editingExpenseId ? `&exclude_id=${editingExpenseId}` : ''}`
          const res = await fetch(url)
          if (res.ok && active) {
            const data = await res.json()
            if (data.exists) {
              setDuplicateWarning(data.message)
            } else {
              setDuplicateWarning(null)
            }
          }
        } catch {
          // ignore check error
        }
      }
      const timer = setTimeout(checkDup, 300)
      return () => {
        active = false
        clearTimeout(timer)
      }
    } else {
      setDuplicateWarning(null)
    }
  }, [formData.category, formData.employeeId, formData.salaryMonth, editingExpenseId])

  // Open Add Expense modal
  const handleOpenAddExpense = (preselectedCategory = 'Rent') => {
    setFormMode('create')
    setEditingExpenseId(null)
    setFormData({
      category: preselectedCategory,
      subCategory: '',
      title: '',
      description: '',
      amount: '',
      expenseDate: new Date().toISOString().split('T')[0],
      paidTo: '',
      paymentMethod: 'Cash',
      paymentStatus: 'Paid',
      referenceNo: '',
      attachmentUrl: '',
      attachmentName: '',
      employeeId: '',
      salaryMonth: defaultMonth(),
      basicSalary: '',
      allowance: '',
      bonus: '',
      deduction: '',
      netSalary: 0
    })
    setDuplicateWarning(null)
    setIsEmpSelectOpen(false)
    setEmpSearchQuery('')
    setIsFormOpen(true)
  }

  // Open Add Salary shortcut
  const handleOpenAddSalary = () => {
    handleOpenAddExpense('Staff Salaries')
  }

  // Open Edit Expense modal
  const handleOpenEdit = (exp: Expense) => {
    if (exp.is_void) {
      showToast('Voided expenses cannot be edited.', 'error')
      return
    }
    setFormMode('edit')
    setEditingExpenseId(exp.id)
    setFormData({
      category: exp.category,
      subCategory: exp.sub_category || '',
      title: exp.title,
      description: exp.description || '',
      amount: String(exp.amount),
      expenseDate: exp.expense_date.split('T')[0],
      paidTo: exp.paid_to,
      paymentMethod: exp.payment_method || 'Cash',
      paymentStatus: exp.payment_status || 'Paid',
      referenceNo: exp.reference_no || '',
      attachmentUrl: exp.attachment_url || '',
      attachmentName: exp.attachment_name || '',
      employeeId: exp.employee_id ? String(exp.employee_id) : '',
      salaryMonth: exp.salary_month || defaultMonth(),
      basicSalary: exp.basic_salary ? String(exp.basic_salary) : '',
      allowance: exp.allowance ? String(exp.allowance) : '',
      bonus: exp.bonus ? String(exp.bonus) : '',
      deduction: exp.deduction ? String(exp.deduction) : '',
      netSalary: exp.net_salary || exp.amount
    })
    setDuplicateWarning(null)
    setIsEmpSelectOpen(false)
    setEmpSearchQuery('')
    setIsFormOpen(true)
  }

  // Employee Selection Handler
  const handleEmployeeChange = (empIdStr: string) => {
    const emp = employees.find(e => String(e.id) === empIdStr)
    if (emp) {
      setFormData(prev => ({
        ...prev,
        employeeId: empIdStr,
        paidTo: emp.full_name,
        title: `${formData.salaryMonth || defaultMonth()} Salary - ${emp.full_name}`
      }))
    } else {
      setFormData(prev => ({ ...prev, employeeId: empIdStr }))
    }
  }

  // File Upload Handler
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploadingFile(true)
    try {
      const uploadData = new FormData()
      uploadData.append('file', file)

      const res = await fetch('/api/v1/admin/expenses/upload', {
        method: 'POST',
        body: uploadData
      })

      if (!res.ok) {
        const errJson = await res.json()
        throw new Error(errJson.detail || 'File upload failed')
      }

      const json = await res.json()
      setFormData(prev => ({
        ...prev,
        attachmentUrl: json.url,
        attachmentName: json.filename
      }))
      showToast('Document uploaded successfully!', 'success')
    } catch (err: any) {
      showToast(err.message || 'File upload failed', 'error')
    } finally {
      setUploadingFile(false)
    }
  }

  // Submit Expense Form (Create or Edit)
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (duplicateWarning) {
      showToast(duplicateWarning, 'error')
      return
    }

    if (formData.category === 'Staff Salaries') {
      if (!formData.employeeId) {
        showToast('Please select an employee.', 'error')
        return
      }
      if (!formData.salaryMonth.trim()) {
        showToast('Salary month is required.', 'error')
        return
      }
      const { month: smMonth, year: smYear } = parseSalaryMonth(formData.salaryMonth)
      const now = new Date()
      const isFutureMonth =
        smYear > now.getFullYear() ||
        (smYear === now.getFullYear() && MONTH_NAMES.indexOf(smMonth) > now.getMonth())
      if (isFutureMonth) {
        showToast(`Cannot disburse salary for a future month (${formData.salaryMonth}).`, 'error')
        return
      }
      for (const [val, label] of [
        [formData.basicSalary || '0', 'Basic salary'],
        [formData.allowance || '0', 'Allowance'],
        [formData.bonus || '0', 'Bonus'],
        [formData.deduction || '0', 'Deduction'],
      ] as const) {
        const res = validateAmount(val, label, 0)
        if (!res.valid) {
          showToast(res.error || `${label} cannot be negative.`, 'error')
          return
        }
      }
      if (computedNetSalary <= 0) {
        showToast('Net Salary must be greater than zero.', 'error')
        return
      }
    } else {
      const amtRes = validateAmount(formData.amount, 'Expense amount', 0.01)
      if (!amtRes.valid) {
        showToast(amtRes.error || 'Amount must be greater than zero.', 'error')
        return
      }
      const paidToRes = validateNonNumericText(formData.paidTo, 'Paid To', 2, 150, true)
      if (!paidToRes.valid) {
        showToast(paidToRes.error || 'Paid To must contain valid text.', 'error')
        return
      }
    }

    const finalTitle = formData.category === 'Staff Salaries'
      ? (formData.title.trim() || `${formData.salaryMonth || defaultMonth()} Salary - ${formData.paidTo}`)
      : formData.title.trim()

    const titleRes = validateNonNumericText(finalTitle, 'Expense title', 2, 180, true)
    if (!titleRes.valid) {
      showToast(titleRes.error || 'Expense title must contain valid descriptive text.', 'error')
      return
    }

    setFormSubmitting(true)
    try {
      const payload: any = {
        category: formData.category,
        sub_category: formData.subCategory.trim() || null,
        title: finalTitle,
        description: formData.description.trim() || null,
        expense_date: formData.expenseDate,
        paid_to: formData.paidTo.trim(),
        payment_method: formData.paymentMethod,
        payment_status: formData.paymentStatus,
        reference_no: formData.referenceNo.trim() || null,
        attachment_url: formData.attachmentUrl || null,
        attachment_name: formData.attachmentName || null
      }

      if (formData.category === 'Staff Salaries') {
        payload.employee_id = parseInt(formData.employeeId, 10)
        payload.salary_month = formData.salaryMonth.trim()
        payload.basic_salary = parseFloat(formData.basicSalary) || 0
        payload.allowance = parseFloat(formData.allowance) || 0
        payload.bonus = parseFloat(formData.bonus) || 0
        payload.deduction = parseFloat(formData.deduction) || 0
        payload.amount = computedNetSalary
      } else {
        payload.amount = parseFloat(formData.amount)
      }

      const url = formMode === 'create'
        ? '/api/v1/admin/expenses'
        : `/api/v1/admin/expenses/${editingExpenseId}`

      const method = formMode === 'create' ? 'POST' : 'PUT'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })

      if (!res.ok) {
        const errJson = await res.json()
        throw new Error(errJson.detail || 'Failed to save expense')
      }

      showToast(
        formMode === 'create'
          ? (formData.category === 'Staff Salaries' ? 'Staff salary recorded successfully!' : 'Expense recorded successfully!')
          : 'Expense updated successfully!',
        'success'
      )
      setIsFormOpen(false)
      fetchExpenses()
      fetchSummaryAnalytics()
    } catch (err: any) {
      showToast(err.message || 'Operation failed', 'error')
    } finally {
      setFormSubmitting(false)
    }
  }

  // Void Expense
  const handleConfirmVoid = async () => {
    if (!expenseToVoid) return
    if (!voidReason.trim()) {
      showToast('Please provide a reason for voiding this expense.', 'error')
      return
    }

    setVoidSubmitting(true)
    try {
      const res = await fetch(`/api/v1/admin/expenses/${expenseToVoid.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: voidReason.trim() })
      })

      if (!res.ok) {
        const errJson = await res.json()
        throw new Error(errJson.detail || 'Failed to void expense')
      }

      showToast('Expense has been voided successfully.', 'success')
      setIsVoidModalOpen(false)
      setExpenseToVoid(null)
      setVoidReason('')
      fetchExpenses()
      fetchSummaryAnalytics()
    } catch (err: any) {
      showToast(err.message || 'Failed to void expense', 'error')
    } finally {
      setVoidSubmitting(false)
    }
  }

  // Export to Excel / CSV (dynamically imports xlsx only when exporting)
  const handleExport = async (type: 'xlsx' | 'csv' = 'xlsx') => {
    if (expenses.length === 0) {
      showToast('No expenses available to export.', 'warning')
      return
    }
    const XLSX = await import('xlsx')

    const exportRows = expenses.map(e => ({
      'Expense No': e.expense_no,
      'Date': e.expense_date.split('T')[0],
      'Category': e.category,
      'Sub-Category': e.sub_category || '-',
      'Title': e.title,
      'Paid To': e.paid_to,
      'Employee': e.employee_name || '-',
      'Department': e.department || '-',
      'Salary Month': e.salary_month || '-',
      'Amount ($)': e.amount,
      'Payment Method': e.payment_method,
      'Status': e.payment_status,
      'Reference No': e.reference_no || '-',
      'Created By': e.created_by_name || '-',
      'Created Date': new Date(e.created_at).toLocaleString(),
      'Void Status': e.is_void ? `Voided: ${e.void_reason || 'Yes'}` : 'Active'
    }))

    const worksheet = XLSX.utils.json_to_sheet(exportRows)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Expenses')

    const filename = `Expenses_Report_${new Date().toISOString().split('T')[0]}.${type}`
    if (type === 'csv') {
      XLSX.writeFile(workbook, filename, { bookType: 'csv' })
    } else {
      XLSX.writeFile(workbook, filename, { bookType: 'xlsx' })
    }
    showToast(`Exported ${expenses.length} records to ${type.toUpperCase()}`, 'success')
  }

  return (
    <div className="flex-1 min-w-0 h-full overflow-y-auto custom-scrollbar bg-[#071326] text-slate-100 p-3 sm:p-5 md:p-7 space-y-5 sm:space-y-6 pb-28">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed top-4 right-4 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-2xl text-sm font-semibold transition-all border ${
            toast.type === 'success'
              ? 'bg-emerald-950/95 text-emerald-200 border-emerald-500/50 shadow-emerald-950/50'
              : toast.type === 'error'
              ? 'bg-rose-950/95 text-rose-200 border-rose-500/50 shadow-rose-950/50'
              : 'bg-amber-950/95 text-amber-200 border-amber-500/50 shadow-amber-950/50'
          }`}
        >
          {toast.type === 'success' && <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />}
          {toast.type === 'error' && <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />}
          {toast.type === 'warning' && <Info className="w-5 h-5 text-amber-400 shrink-0" />}
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="ml-2 opacity-60 hover:opacity-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Banner & Quick Actions */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-gradient-to-r from-[#0C1E3C] via-[#0E2850] to-[#0A1A33] border border-[#1C4378] p-4 sm:p-5 lg:p-6 rounded-2xl shadow-xl">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={toggleMobile}
            className="lg:hidden p-2.5 rounded-xl bg-[#0E2850] hover:bg-[#143B75] text-sky-200 hover:text-white border border-[#1C4378] shrink-0 transition-all cursor-pointer shadow-sm active:scale-95"
            aria-label="Toggle Navigation Menu"
            title="Toggle Menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 flex items-center justify-center text-white shadow-lg shadow-rose-600/30 shrink-0">
            <DollarSign className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-black text-white tracking-tight flex items-center gap-2 flex-wrap">
              <span>Expense Management</span>
              <span className="text-[11px] sm:text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 font-mono font-bold">
                USD ($)
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 font-medium truncate sm:whitespace-normal">
              Hospital operating expenses, staff payroll disbursements, utility tracking & ledger audit.
            </p>
          </div>
        </div>

        {/* Action Buttons - Fully Responsive 2x2 grid on mobile, row on tablet/desktop */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            onClick={() => setIsReportsOpen(true)}
            className="flex items-center justify-center gap-1.5 sm:gap-2 px-3 py-2.5 rounded-xl bg-[#122A4E] hover:bg-[#183868] text-slate-200 hover:text-white border border-[#1E4378] text-xs sm:text-sm font-bold shadow-md transition-all active:scale-[0.98] cursor-pointer"
          >
            <BarChart3 className="w-4 h-4 text-[#38BDF8]" />
            <span>Reports & Analytics</span>
          </button>

          <button
            onClick={() => handleExport('xlsx')}
            className="flex items-center justify-center gap-1.5 sm:gap-2 px-3 py-2.5 rounded-xl bg-[#122A4E] hover:bg-[#183868] text-slate-200 hover:text-white border border-[#1E4378] text-xs sm:text-sm font-bold shadow-md transition-all active:scale-[0.98] cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-400" />
            <span>Export Excel</span>
          </button>

          <button
            onClick={handleOpenAddSalary}
            className="flex items-center justify-center gap-1.5 sm:gap-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs sm:text-sm font-bold shadow-lg shadow-blue-600/30 transition-all active:scale-[0.98] cursor-pointer"
          >
            <UserCheck className="w-4 h-4" />
            <span>Add Salary</span>
          </button>

          <button
            onClick={() => handleOpenAddExpense('Rent')}
            className="flex items-center justify-center gap-1.5 sm:gap-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 via-red-600 to-rose-700 hover:from-rose-500 hover:to-red-500 text-white text-xs sm:text-sm font-bold shadow-lg shadow-rose-600/30 transition-all active:scale-[0.98] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Expense</span>
          </button>
        </div>
      </div>

      {/* Live Payment Sources Balances & Liquidity Guard */}
      <PaymentSourceBalancesWidget
        onRefresh={fetchExpenses}
        selectedSource={methodFilter}
        onSelectSource={(source) => {
          setMethodFilter(source)
          setPage(1)
        }}
      />

      {/* ========================================================================= */}
      {/* 4 HERO FINANCIAL & REVENUE BALANCE CARDS (CONNECTED TO LIVE REVENUE) */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {/* 1. Hospital Revenue (Inflow) */}
        <div className="hidden sm:flex flex-col justify-between min-h-[140px] bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] border border-rose-400/40 p-4 sm:p-5 rounded-2xl sm:rounded-3xl shadow-lg shadow-rose-950/20 relative overflow-hidden group hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200">
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30 font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <span className="truncate">HOSPITAL REVENUE</span>
            </span>
            <Link
              href="/admin/payments"
              title="Open Payment Monitoring"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#0A1636]/80 text-rose-200 border border-rose-400/30 flex items-center justify-center hover:bg-[#0A1636] hover:text-white transition-all cursor-pointer shrink-0"
            >
              <DollarSign className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </Link>
          </div>
          <div>
            <div className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight font-mono">
              {formatMoney(summary.totalRevenue || 0)}
            </div>
            <div className="text-[10px] sm:text-[11px] text-rose-200/90 mt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 font-medium font-mono">
              <span className="truncate">{datePreset === 'all' ? 'All-Time Inflow' : 'Period Inflow'}</span>
              <Link
                href="/admin/payments"
                className="text-rose-100 hover:text-white font-bold bg-[#0A1636]/80 hover:bg-[#0A1636] px-1.5 py-0.5 rounded border border-rose-400/30 transition-all flex items-center gap-1 cursor-pointer w-fit text-[9px] sm:text-[10px]"
              >
                <span className="truncate">Lifetime: {formatMoney(summary.allTimeRevenue || 0)}</span>
                <span>→</span>
              </Link>
            </div>
          </div>
        </div>

        {/* 2. Total Hospital Expenses (Outflow) */}
        <div className="flex flex-col justify-between min-h-[140px] bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] border border-rose-400/40 p-4 sm:p-5 rounded-2xl sm:rounded-3xl shadow-lg shadow-rose-950/20 relative overflow-hidden group hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200">
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30 font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
              <span className="truncate">TOTAL EXPENSES</span>
            </span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#0A1636]/80 text-rose-200 border border-rose-400/30 flex items-center justify-center shrink-0">
              <Receipt className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div>
            <div className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight font-mono">
              {formatMoney(summary.totalExpenses)}
            </div>
            <div className="text-[10px] sm:text-[11px] text-rose-200/90 mt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 font-medium font-mono">
              <span className="text-emerald-300 font-bold truncate">Paid: {formatMoney(summary.totalPaid)}</span>
              <span className="text-rose-200 font-bold bg-[#0A1636]/80 px-1.5 py-0.5 rounded border border-rose-400/30 w-fit text-[9px] sm:text-[10px] truncate">
                Lifetime: {formatMoney(summary.allTimeExpenses || summary.totalExpenses)}
              </span>
            </div>
          </div>
        </div>

        {/* 3. Net Hospital Profit / Cash Flow */}
        <div className="flex flex-col justify-between min-h-[140px] bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] border border-rose-400/40 p-4 sm:p-5 rounded-2xl sm:rounded-3xl shadow-lg shadow-rose-950/20 relative overflow-hidden group hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200">
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30 font-mono">
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                (summary.totalRevenue || 0) >= summary.totalPaid ? 'bg-emerald-400' : 'bg-amber-400'
              }`} />
              <span className="truncate">NET PROFIT / CASH FLOW</span>
            </span>
            <Link
              href="/admin/dashboard"
              title="Open Admin Dashboard"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#0A1636]/80 text-rose-200 border border-rose-400/30 flex items-center justify-center hover:bg-[#0A1636] hover:text-white transition-all cursor-pointer shrink-0"
            >
              <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </Link>
          </div>
          <div>
            <div className={`text-xl sm:text-2xl lg:text-3xl font-black tracking-tight font-mono ${
              (summary.totalRevenue || 0) >= summary.totalPaid ? 'text-emerald-300' : 'text-amber-300'
            }`}>
              {formatMoney((summary.totalRevenue || 0) - summary.totalPaid)}
            </div>
            <div className="text-[10px] sm:text-[11px] text-rose-200/90 mt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 font-medium font-mono">
              <span className="text-rose-100 font-medium truncate">Margin: {summary.profitMargin !== undefined ? `${summary.profitMargin}%` : 'N/A'}</span>
              <Link
                href="/admin/dashboard"
                className="font-bold px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] bg-[#0A1636]/80 hover:bg-[#0A1636] text-rose-200 hover:text-white border border-rose-400/30 transition-all flex items-center gap-1 cursor-pointer w-fit"
              >
                <span className="truncate">Lifetime: {formatMoney(summary.allTimeNetProfit || ((summary.allTimeRevenue || 0) - (summary.allTimeExpenses || summary.totalExpenses)))}</span>
                <span>→</span>
              </Link>
            </div>
          </div>
        </div>

        {/* 4. Staff Payroll & Salaries */}
        <div className="hidden sm:flex flex-col justify-between min-h-[140px] bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] border border-rose-400/40 p-4 sm:p-5 rounded-2xl sm:rounded-3xl shadow-lg shadow-rose-950/20 relative overflow-hidden group hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200">
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30 font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
              <span className="truncate">STAFF SALARIES</span>
            </span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#0A1636]/80 text-rose-200 border border-rose-400/30 flex items-center justify-center shrink-0">
              <UserCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div>
            <div className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight font-mono">
              {formatMoney(summary.staffSalaries)}
            </div>
            <div className="text-[10px] sm:text-[11px] text-rose-200/90 mt-2 flex items-center justify-between font-medium font-mono">
              <span className="truncate">Disbursements</span>
              <button 
                onClick={() => setActiveTab('payroll')} 
                className="text-rose-100 hover:text-white font-bold underline cursor-pointer text-[10px] sm:text-xs"
              >
                Staff List →
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Operating Expense Breakdown Row */}
      <div className="hidden sm:grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Rent */}
        <div className="bg-[#180812]/90 border border-rose-900/50 p-3.5 rounded-2xl flex items-center justify-between hover:border-rose-400/40 transition-all shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-300 flex items-center justify-center shrink-0 border border-rose-500/30">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-rose-200/70 uppercase tracking-wider font-mono">Facilities / Rent</p>
              <p className="text-sm font-black text-white font-mono">{formatMoney(summary.rent)}</p>
            </div>
          </div>
        </div>

        {/* Utilities */}
        <div className="bg-[#180812]/90 border border-rose-900/50 p-3.5 rounded-2xl flex items-center justify-between hover:border-rose-400/40 transition-all shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-300 flex items-center justify-center shrink-0 border border-rose-500/30">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-rose-200/70 uppercase tracking-wider font-mono">Utilities</p>
              <p className="text-sm font-black text-white font-mono">{formatMoney(summary.utilities)}</p>
            </div>
          </div>
        </div>

        {/* Maintenance */}
        <div className="bg-[#180812]/90 border border-rose-900/50 p-3.5 rounded-2xl flex items-center justify-between hover:border-rose-400/40 transition-all shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-300 flex items-center justify-center shrink-0 border border-rose-500/30">
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-rose-200/70 uppercase tracking-wider font-mono">Maintenance</p>
              <p className="text-sm font-black text-white font-mono">{formatMoney(summary.maintenance)}</p>
            </div>
          </div>
        </div>

        {/* Other */}
        <div className="bg-[#180812]/90 border border-rose-900/50 p-3.5 rounded-2xl flex items-center justify-between hover:border-rose-400/40 transition-all shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-300 flex items-center justify-center shrink-0 border border-rose-500/30">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-rose-200/70 uppercase tracking-wider font-mono">Other Supplies</p>
              <p className="text-sm font-black text-white font-mono">{formatMoney(summary.otherExpenses)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Module Navigation Tabs */}
      <div className="shrink-0 w-full border-b border-rose-900/40 pb-3 pt-1 overflow-x-auto custom-scrollbar">
        <div className="flex items-center gap-2.5 min-w-max py-0.5">
          <button
            onClick={() => setActiveTab('all')}
            className={`shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer select-none ${
              activeTab === 'all'
                ? 'bg-gradient-to-r from-[#D90B6F] to-[#1B3580] text-white shadow-md shadow-rose-950/40 border border-rose-400/40'
                : 'bg-[#180812]/80 hover:bg-[#280D1F] text-rose-200/80 border border-rose-900/50'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>All Expenses</span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/40 text-rose-100 font-mono">
              {totalCount || expenses.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('payroll')}
            className={`shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer select-none ${
              activeTab === 'payroll'
                ? 'bg-gradient-to-r from-[#D90B6F] to-[#1B3580] text-white shadow-md shadow-rose-950/40 border border-rose-400/40'
                : 'bg-[#180812]/80 hover:bg-[#280D1F] text-rose-200/80 border border-rose-900/50'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Staff Salaries / Payroll</span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#0A1636] text-rose-200 border border-rose-400/30 font-mono">
              Staff Directory
            </span>
          </button>

          <button
            onClick={() => setActiveTab('pending')}
            className={`shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer select-none ${
              activeTab === 'pending'
                ? 'bg-gradient-to-r from-[#D90B6F] to-[#1B3580] text-white shadow-md shadow-rose-950/40 border border-rose-400/40'
                : 'bg-[#180812]/80 hover:bg-[#280D1F] text-rose-200/80 border border-rose-900/50'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Pending Payments</span>
            {summary.totalPending > 0 && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-500/30 text-rose-200 border border-rose-500/40 font-mono font-bold">
                {formatMoney(summary.totalPending)}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Tab View: Staff Payroll */}
      {activeTab === 'payroll' && (
        <StaffPayrollView
          showToast={showToast}
          onExpenseCreated={() => {
            fetchExpenses()
            fetchSummaryAnalytics()
          }}
        />
      )}

      {/* Tab View: Pending Payments */}
      {activeTab === 'pending' && (
        <PendingPaymentsView
          showToast={showToast}
          onExpensePaid={() => {
            fetchExpenses()
            fetchSummaryAnalytics()
          }}
        />
      )}

      {/* Tab View: All Expenses */}
      {activeTab === 'all' && (
        <>

      {/* Search, Filter & Date Preset Bar */}
      <div className="bg-[#0B1E3B] border border-[#1C4378] p-3 sm:p-4 rounded-2xl shadow-lg space-y-3">
        {/* Date presets & quick tabs: Horizontal scrollable on mobile */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-[#16335C] pb-3">
          <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar no-scrollbar py-0.5">
            <span className="text-slate-400 text-xs font-bold shrink-0 flex items-center gap-1 mr-1">
              <Calendar className="w-3.5 h-3.5 text-rose-400" />
              <span className="hidden sm:inline">Period:</span>
            </span>
            {(['all', 'today', 'this_week', 'this_month', 'last_month', 'custom'] as const).map(preset => (
              <button
                key={preset}
                onClick={() => {
                  setDatePreset(preset)
                  setPage(1)
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all capitalize cursor-pointer ${
                  datePreset === preset
                    ? 'bg-rose-600 text-white font-bold shadow-md shadow-rose-600/30'
                    : 'bg-[#122A4E] text-slate-300 hover:text-white hover:bg-[#183868]'
                }`}
              >
                {preset.replace('_', ' ')}
              </button>
            ))}
          </div>

          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeVoid}
                onChange={e => {
                  setIncludeVoid(e.target.checked)
                  setPage(1)
                }}
                className="rounded bg-[#08152B] border-[#1C4378] text-rose-600 focus:ring-rose-500"
              />
              <span>Show Voided</span>
            </label>
            <button
              onClick={() => fetchExpenses()}
              title="Refresh Expenses"
              className="p-1.5 rounded-lg bg-[#122A4E] hover:bg-[#183868] text-slate-300 hover:text-white border border-[#1E4378] cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-rose-400' : ''}`} />
            </button>
          </div>
        </div>

        {/* Custom date range if selected */}
        {datePreset === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 p-2.5 rounded-xl bg-[#08152B] border border-[#16335C]">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">Start Date:</span>
              <input
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={e => {
                  const v = e.target.value
                  setStartDate(v)
                  if (endDate && v && v > endDate) setEndDate(v)
                  setPage(1)
                }}
                className="bg-[#0D2447] border border-[#1C4378] rounded-lg px-2.5 py-1 text-slate-100 text-xs focus:ring-1 focus:ring-rose-500 outline-none"
              />
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">End Date:</span>
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={e => {
                  const v = e.target.value
                  if (startDate && v && v < startDate) setEndDate(startDate)
                  else setEndDate(v)
                  setPage(1)
                }}
                className="bg-[#0D2447] border border-[#1C4378] rounded-lg px-2.5 py-1 text-slate-100 text-xs focus:ring-1 focus:ring-rose-500 outline-none"
              />
            </div>
          </div>
        )}

        {/* Mobile Search & Filter Header (< sm screens) */}
        <div className="sm:hidden flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search expenses by ID, payee, ref..."
              value={search}
              onChange={e => {
                setSearch(e.target.value)
                setPage(1)
              }}
              className="w-full pl-9 pr-8 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-rose-500"
            />
            {search && (
              <button
                onClick={() => {
                  setSearch('')
                  setPage(1)
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            onClick={() => setShowMobileFilters(prev => !prev)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors shrink-0 cursor-pointer ${
              showMobileFilters || activeFilterCount > 0
                ? 'bg-rose-600 text-white border-rose-500 shadow-md shadow-rose-600/30'
                : 'bg-[#122A4E] text-slate-300 hover:text-white border-[#1C4378]'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-white text-rose-700 text-[10px] font-black flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>

          <button
            onClick={() => fetchExpenses()}
            title="Refresh Expenses"
            className="p-2 rounded-xl bg-[#122A4E] hover:bg-[#183868] text-slate-300 hover:text-white border border-[#1C4378] shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-rose-400' : ''}`} />
          </button>
        </div>

        {/* Collapsible Mobile Filters Drawer (< sm screens) */}
        {showMobileFilters && (
          <div className="sm:hidden p-3 rounded-xl bg-[#08152B] border border-[#16335C] space-y-2.5 animate-in fade-in duration-200">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-300">Filter By</span>
              {activeFilterCount > 0 && (
                <button
                  onClick={() => {
                    setCategoryFilter('ALL')
                    setSubCategoryFilter('ALL')
                    setStatusFilter('ALL')
                    setMethodFilter('ALL')
                    setIncludeVoid(false)
                    setPage(1)
                  }}
                  className="text-[11px] font-bold text-rose-400 hover:text-rose-300 cursor-pointer"
                >
                  Reset All Filters
                </button>
              )}
            </div>

            <div className="space-y-2">
              <select
                value={categoryFilter}
                onChange={e => {
                  setCategoryFilter(e.target.value)
                  setSubCategoryFilter('ALL')
                  setPage(1)
                }}
                className="w-full px-3 py-2 bg-[#0D2447] border border-[#1C4378] rounded-xl text-xs text-slate-200 focus:outline-none focus:border-rose-500 cursor-pointer"
              >
                <option value="ALL">All Categories</option>
                {CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={e => {
                  setStatusFilter(e.target.value)
                  setPage(1)
                }}
                className="w-full px-3 py-2 bg-[#0D2447] border border-[#1C4378] rounded-xl text-xs text-slate-200 focus:outline-none focus:border-rose-500 cursor-pointer"
              >
                <option value="ALL">All Statuses</option>
                <option value="Paid">Paid</option>
                <option value="Pending">Pending</option>
              </select>

              <select
                value={methodFilter}
                onChange={e => {
                  setMethodFilter(e.target.value)
                  setPage(1)
                }}
                className="w-full px-3 py-2 bg-[#0D2447] border border-[#1C4378] rounded-xl text-xs text-slate-200 focus:outline-none focus:border-rose-500 cursor-pointer"
              >
                <option value="ALL">All Methods</option>
                {PAYMENT_METHODS.map(m => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>

              <label className="flex items-center gap-2 pt-1 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeVoid}
                  onChange={e => {
                    setIncludeVoid(e.target.checked)
                    setPage(1)
                  }}
                  className="rounded bg-[#0D2447] border-[#1C4378] text-rose-600 focus:ring-rose-500"
                />
                <span>Include Voided Expenses</span>
              </label>
            </div>
          </div>
        )}

        {/* Desktop Search and Filters grid (>= sm screens) */}
        <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-12 gap-2.5 sm:gap-3">
          {/* Search box */}
          <div className="sm:col-span-2 lg:col-span-4 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by ID, title, payee, employee, ref #..."
              value={search}
              onChange={e => {
                setSearch(e.target.value)
                setPage(1)
              }}
              className="w-full pl-9 pr-8 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
            />
            {search && (
              <button
                onClick={() => {
                  setSearch('')
                  setPage(1)
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category Filter */}
          <div className="lg:col-span-3">
            <select
              value={categoryFilter}
              onChange={e => {
                setCategoryFilter(e.target.value)
                setSubCategoryFilter('ALL')
                setPage(1)
              }}
              className="w-full px-3 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-slate-200 focus:outline-none focus:border-rose-500 cursor-pointer"
            >
              <option value="ALL">All Categories</option>
              {CATEGORIES.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {/* Payment Status Filter */}
          <div className="lg:col-span-2">
            <select
              value={statusFilter}
              onChange={e => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              className="w-full px-3 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-slate-200 focus:outline-none focus:border-rose-500 cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Pending">Pending</option>
            </select>
          </div>

          {/* Payment Method Filter */}
          <div className="lg:col-span-3">
            <select
              value={methodFilter}
              onChange={e => {
                setMethodFilter(e.target.value)
                setPage(1)
              }}
              className="w-full px-3 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-slate-200 focus:outline-none focus:border-rose-500 cursor-pointer"
            >
              <option value="ALL">All Methods</option>
              {PAYMENT_METHODS.map(m => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Sub-Category filter if category is Other Expenses or Maintenance */}
        {(categoryFilter === 'Other Expenses' || categoryFilter === 'Maintenance & Repairs') && (
          <div className="flex items-center gap-2 pt-1 border-t border-[#16335C]">
            <span className="text-xs text-slate-400 font-medium">Sub-Category:</span>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => {
                  setSubCategoryFilter('ALL')
                  setPage(1)
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  subCategoryFilter === 'ALL'
                    ? 'bg-rose-600 text-white'
                    : 'bg-[#08152B] text-slate-400 hover:text-white'
                }`}
              >
                All
              </button>
              {(categoryFilter === 'Other Expenses' ? OTHER_SUBCATEGORIES : MAINTENANCE_SUBCATEGORIES).map(sub => (
                <button
                  key={sub}
                  onClick={() => {
                    setSubCategoryFilter(sub)
                    setPage(1)
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    subCategoryFilter === sub
                      ? 'bg-rose-600 text-white'
                      : 'bg-[#08152B] text-slate-400 hover:text-white'
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Main Expense Table / Cards */}
      <div className="bg-[#0B1E3B] border border-[#1C4378] rounded-2xl shadow-xl overflow-hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3">
            <RefreshCw className="w-8 h-8 text-rose-500 animate-spin" />
            <span className="text-sm text-slate-400 font-medium">Loading hospital expenses...</span>
          </div>
        ) : error ? (
          <div className="py-16 px-4 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto mb-3">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white mb-1">Failed to Load Expenses</h3>
            <p className="text-xs text-rose-300 max-w-md mx-auto mb-4">{error}</p>
            <button
              onClick={() => fetchExpenses()}
              className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold text-xs hover:bg-rose-500"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table View (>= md screens) */}
            <div className="hidden md:block overflow-x-auto custom-scrollbar">
              <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[1100px] whitespace-nowrap border border-[#1C4378]">
                <thead className="sticky top-0 z-10 bg-[#08152B]">
                  <tr className="text-slate-300 text-[11px] font-extrabold uppercase tracking-wider">
                    <th className="py-3 px-3.5 border border-[#1C4378] bg-[#08152B]">Expense ID</th>
                    <th className="py-3 px-3.5 border border-[#1C4378] bg-[#08152B]">Date</th>
                    <th className="py-3 px-3.5 border border-[#1C4378] bg-[#08152B] min-w-[170px]">Category</th>
                    <th className="py-3 px-3.5 border border-[#1C4378] bg-[#08152B] min-w-[210px]">Expense Details</th>
                    <th className="py-3 px-3.5 border border-[#1C4378] bg-[#08152B] min-w-[180px]">Paid To / Recipient</th>
                    <th className="py-3 px-3.5 border border-[#1C4378] bg-[#08152B] text-right">Amount</th>
                    <th className="py-3 px-3.5 border border-[#1C4378] bg-[#08152B] text-center">Payment Method</th>
                    <th className="py-3 px-3.5 border border-[#1C4378] bg-[#08152B] text-center">Status</th>
                    <th className="py-3 px-3.5 border border-[#1C4378] bg-[#08152B] min-w-[130px]">Created By</th>
                    <th className="py-3 px-3.5 border border-[#1C4378] text-center sticky right-0 z-20 bg-[#08152B] shadow-[-6px_0_10px_-3px_rgba(0,0,0,0.5)]">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C4378]">
                  {expenses.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-16 px-4 text-center border border-[#16335C]">
                        <div className="w-14 h-14 rounded-2xl bg-[#122A4E] text-slate-400 flex items-center justify-center mx-auto mb-3 border border-[#1E4378]">
                          <Package className="w-7 h-7" />
                        </div>
                        <h4 className="text-base font-bold text-white mb-1">No expenses found</h4>
                        <p className="text-xs text-slate-400 max-w-sm mx-auto mb-4">
                          No expense records match your current filter parameters or none have been recorded yet.
                        </p>
                        <button
                          onClick={() => handleOpenAddExpense('Rent')}
                          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white text-xs font-bold shadow-lg shadow-rose-600/30 cursor-pointer"
                        >
                          + Add Expense
                        </button>
                      </td>
                    </tr>
                  ) : (
                    expenses.map(exp => {
                      const isStaff = exp.category === 'Staff Salaries'
                      const methodLower = exp.payment_method?.toLowerCase() || ''
                      let MethodIcon = CreditCard
                      let methodStyle = 'bg-[#122A4E] text-slate-300 border-[#1E4378]'
                      if (methodLower.includes('cash')) {
                        MethodIcon = Banknote
                        methodStyle = 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                      } else if (methodLower.includes('bank')) {
                        MethodIcon = Building2
                        methodStyle = 'bg-blue-950/60 text-blue-300 border-blue-500/40'
                      } else if (methodLower.includes('evc') || methodLower.includes('zaad') || methodLower.includes('sahal') || methodLower.includes('mobile')) {
                        MethodIcon = Smartphone
                        methodStyle = 'bg-cyan-950/60 text-cyan-300 border-cyan-500/40'
                      } else if (methodLower.includes('card')) {
                        MethodIcon = CreditCard
                        methodStyle = 'bg-purple-950/60 text-purple-300 border-purple-500/40'
                      }

                      return (
                        <tr
                          key={exp.id}
                          className={`hover:bg-[#11294F]/70 transition-colors group ${
                            exp.is_void ? 'opacity-50 bg-slate-950/30' : ''
                          }`}
                        >
                          {/* Expense ID */}
                          <td className="py-3.5 px-3.5 border border-[#16335C] font-mono font-bold text-slate-200">
                            <button
                              onClick={() => {
                                setSelectedExpense(exp)
                                setIsDetailsOpen(true)
                              }}
                              title="Click to view full receipt"
                              className="text-sky-400 hover:text-sky-300 hover:underline flex items-center gap-1 cursor-pointer transition-colors text-xs sm:text-sm"
                            >
                              <span>#{exp.expense_no}</span>
                            </button>
                            {exp.is_void && (
                              <span className="inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.2 rounded bg-rose-950 text-rose-300 border border-rose-800 font-sans">
                                VOIDED
                              </span>
                            )}
                          </td>

                          {/* Date */}
                          <td className="py-3.5 px-3.5 border border-[#16335C] text-slate-300 font-medium whitespace-nowrap">
                            <div className="flex items-center gap-1.5 text-xs sm:text-sm">
                              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>
                                {new Date(exp.expense_date).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric'
                                })}
                              </span>
                            </div>
                          </td>

                          {/* Category */}
                          <td className="py-3.5 px-3.5 border border-[#16335C]">
                            {isStaff ? (
                              <div className="space-y-1">
                                <span className="inline-block px-2.5 py-0.5 rounded-md bg-blue-950/90 text-blue-300 border border-blue-800 text-xs font-semibold">
                                  Staff Salaries
                                </span>
                                {exp.salary_month && (
                                  <div>
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#122A4E] text-sky-200 border border-[#1E4378] text-[11px] font-medium">
                                      <Calendar className="w-3 h-3 text-sky-400" />
                                      <span>Period: <strong className="text-white">{exp.salary_month}</strong></span>
                                    </span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#122A4E] text-[#38BDF8] border border-[#1E4378] text-xs font-medium">
                                  {exp.category}
                                </span>
                                {exp.sub_category && (
                                  <div>
                                    <span className="inline-block px-2 py-0.5 rounded-md bg-[#16335C] text-slate-300 text-[11px] font-medium">
                                      {exp.sub_category}
                                    </span>
                                  </div>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Expense Details */}
                          <td className="py-3.5 px-3.5 border border-[#16335C]">
                            <div className="font-bold text-white text-xs sm:text-sm">
                              {isStaff ? 'Staff Salary Disbursement' : exp.title}
                            </div>
                            {exp.description && (
                              <div className="text-[11px] text-slate-400 truncate max-w-xs mt-0.5">
                                {exp.description}
                              </div>
                            )}
                            {exp.reference_no && (
                              <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                Ref: {exp.reference_no}
                              </div>
                            )}
                          </td>

                          {/* Paid To / Recipient */}
                          <td className="py-3.5 px-3.5 border border-[#16335C] text-slate-200">
                            <div className="font-bold text-white text-xs sm:text-sm">{exp.paid_to}</div>
                            {isStaff ? (
                              <div className="text-[11px] text-sky-300 font-medium mt-0.5">
                                {exp.department || 'Hospital Staff'}
                              </div>
                            ) : (
                              <div className="text-[11px] text-slate-400 font-medium mt-0.5">
                                Vendor / Payee
                              </div>
                            )}
                          </td>

                          {/* Amount */}
                          <td className="py-3.5 px-3.5 border border-[#16335C] text-right whitespace-nowrap">
                            <div className={`font-mono font-black text-sm sm:text-base ${
                              exp.is_void ? 'line-through text-slate-500' : 'text-emerald-400'
                            }`}>
                              {formatMoney(exp.amount)}
                            </div>
                            <div className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                              {exp.is_void ? 'Cancelled' : 'Disbursed'}
                            </div>
                          </td>

                          {/* Payment Method */}
                          <td className="py-3.5 px-3.5 border border-[#16335C] text-center whitespace-nowrap">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${methodStyle}`}>
                              <MethodIcon className="w-3.5 h-3.5 shrink-0" />
                              <span>{exp.payment_method}</span>
                            </span>
                          </td>

                          {/* Status */}
                          <td className="py-3.5 px-3.5 border border-[#16335C] text-center whitespace-nowrap">
                            {exp.is_void ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-800 text-slate-400 border border-slate-700">
                                Voided
                              </span>
                            ) : exp.payment_status === 'Paid' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Paid
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                <Clock className="w-3.5 h-3.5" />
                                Pending
                              </span>
                            )}
                          </td>

                          {/* Created By */}
                          <td className="py-3.5 px-3.5 border border-[#16335C] text-slate-400 text-xs whitespace-nowrap">
                            <div className="flex items-center gap-1.5 text-xs text-slate-300 font-medium" title={`Recorded by ${exp.created_by_name || 'System Admin'}`}>
                              <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate max-w-[120px]">{exp.created_by_name || 'Admin'}</span>
                            </div>
                          </td>

                          {/* Sticky Actions */}
                          <td className="py-3.5 px-3.5 border border-[#16335C] text-center sticky right-0 z-10 bg-[#0B1E3B] group-hover:bg-[#11294F] shadow-[-6px_0_10px_-3px_rgba(0,0,0,0.5)] transition-colors whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => {
                                  setSelectedExpense(exp)
                                  setIsDetailsOpen(true)
                                }}
                                title="View Details"
                                className="p-1.5 rounded-lg bg-[#122A4E] hover:bg-[#1C4378] text-slate-300 hover:text-white transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>

                              {!exp.is_void && (
                                <>
                                  {exp.payment_status === 'Pending' && (
                                    <button
                                      onClick={() => {
                                        setSelectedExpenseForPay({
                                          id: exp.id,
                                          expense_no: exp.expense_no,
                                          category: exp.category,
                                          title: exp.title,
                                          amount: exp.amount,
                                          paid_to: exp.paid_to,
                                          expense_date: exp.expense_date,
                                          payment_method: exp.payment_method,
                                          reference_no: exp.reference_no,
                                          description: exp.description
                                        })
                                        setIsPayPendingModalOpen(true)
                                      }}
                                      title="Pay Pending Expense"
                                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition-all cursor-pointer mr-0.5"
                                    >
                                      <DollarSign className="w-3 h-3" />
                                      <span>Pay</span>
                                    </button>
                                  )}
                                  <button
                                    onClick={() => handleOpenEdit(exp)}
                                    title="Edit Expense"
                                    className="p-1.5 rounded-lg bg-[#122A4E] hover:bg-blue-900/60 text-blue-300 hover:text-blue-100 transition-colors cursor-pointer"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    onClick={() => {
                                      setExpenseToVoid(exp)
                                      setVoidReason('')
                                      setIsVoidModalOpen(true)
                                    }}
                                    title="Void Expense"
                                    className="p-1.5 rounded-lg bg-[#122A4E] hover:bg-rose-900/60 text-rose-300 hover:text-rose-100 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards View (< md screens) */}
            <div className="md:hidden p-3 space-y-3 bg-[#08152B]/60">
              {expenses.length === 0 ? (
                <div className="py-12 px-4 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-[#122A4E] text-slate-400 flex items-center justify-center mx-auto mb-2 border border-[#1E4378]">
                    <Package className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm font-bold text-white mb-1">No expenses found</h4>
                  <p className="text-xs text-slate-400 mb-3">No expenses match your current filters.</p>
                </div>
              ) : (
                expenses.map(exp => {
                  const isStaff = exp.category === 'Staff Salaries'
                  const methodLower = exp.payment_method?.toLowerCase() || ''
                  let MethodIcon = CreditCard
                  let methodStyle = 'bg-[#122A4E] text-slate-300 border-[#1E4378]'
                  if (methodLower.includes('cash')) {
                    MethodIcon = Banknote
                    methodStyle = 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                  } else if (methodLower.includes('bank')) {
                    MethodIcon = Building2
                    methodStyle = 'bg-blue-950/60 text-blue-300 border-blue-500/40'
                  } else if (methodLower.includes('evc') || methodLower.includes('zaad') || methodLower.includes('sahal') || methodLower.includes('mobile')) {
                    MethodIcon = Smartphone
                    methodStyle = 'bg-cyan-950/60 text-cyan-300 border-cyan-500/40'
                  } else if (methodLower.includes('card')) {
                    MethodIcon = CreditCard
                    methodStyle = 'bg-purple-950/60 text-purple-300 border-purple-500/40'
                  }

                  return (
                    <div
                      key={exp.id}
                      className={`p-3.5 rounded-2xl bg-[#0B1E3B] border border-[#1C4378] shadow-md transition-all space-y-3 ${
                        exp.is_void ? 'opacity-60 border-slate-700 bg-slate-900/50' : 'hover:border-[#285b9e]'
                      }`}
                    >
                      {/* Top Row: Ref ID + Category Pill + Status Badge */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono text-xs font-bold text-sky-400 shrink-0">
                            #{exp.expense_no}
                          </span>
                          <span className="px-2 py-0.5 rounded-lg bg-[#122A4E] text-[#38BDF8] border border-[#1E4378] text-[11px] font-semibold truncate">
                            {exp.category}
                          </span>
                          {isStaff && exp.salary_month && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-blue-950/80 text-blue-300 border border-blue-800 text-[10px] font-medium shrink-0">
                              <Calendar className="w-2.5 h-2.5 text-sky-400" />
                              <span>{exp.salary_month}</span>
                            </span>
                          )}
                        </div>
                        <div className="shrink-0">
                          {exp.is_void ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-800 text-slate-400 border border-slate-700">
                              Voided
                            </span>
                          ) : exp.payment_status === 'Paid' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                              <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Paid
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                              <Clock className="w-3 h-3 text-amber-400" /> Pending
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Main Row: Recipient/Title on Left, Amount on Right */}
                      <div className="flex items-start justify-between gap-3 pt-1 border-t border-[#16335C]/60">
                        <div className="min-w-0 flex-1">
                          <h4 className="font-bold text-white text-sm truncate">
                            {exp.paid_to || (isStaff ? 'Staff Member' : 'Hospital Expense')}
                          </h4>
                          <p className="text-xs text-slate-300 truncate mt-0.5">
                            {isStaff ? (exp.department ? `${exp.department} • Staff Salary` : 'Staff Salary Disbursement') : exp.title}
                          </p>
                          {exp.description && (
                            <p className="text-[11px] text-slate-400 truncate mt-0.5">
                              {exp.description}
                            </p>
                          )}
                          <div className="flex items-center gap-2 text-[11px] text-slate-400 font-medium mt-1">
                            <span>{new Date(exp.expense_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                            {exp.reference_no && (
                              <>
                                <span>•</span>
                                <span className="font-mono text-slate-400 truncate max-w-[120px]">Ref: {exp.reference_no}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className={`font-mono font-black text-base sm:text-lg ${
                            exp.is_void ? 'line-through text-slate-500' : 'text-emerald-400'
                          }`}>
                            {formatMoney(exp.amount)}
                          </div>
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-semibold mt-1 ${methodStyle}`}>
                            <MethodIcon className="w-3 h-3" />
                            <span>{exp.payment_method}</span>
                          </span>
                        </div>
                      </div>

                      {/* Bottom Row: Actions */}
                      <div className="flex items-center justify-between pt-2 border-t border-[#16335C]/60 text-xs">
                        <div className="text-[11px] text-slate-400 flex items-center gap-1 truncate">
                          <ShieldCheck className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[110px]">{exp.created_by_name || 'Admin'}</span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => {
                              setSelectedExpense(exp)
                              setIsDetailsOpen(true)
                            }}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#122A4E] hover:bg-[#1C4378] text-slate-200 text-xs font-semibold cursor-pointer border border-[#1E4378] transition-colors"
                          >
                            <Eye className="w-3 h-3 text-sky-400" />
                            <span>Details</span>
                          </button>

                          {!exp.is_void && (
                            <>
                              {exp.payment_status === 'Pending' && (
                                <button
                                  onClick={() => {
                                    setSelectedExpenseForPay({
                                      id: exp.id,
                                      expense_no: exp.expense_no,
                                      category: exp.category,
                                      title: exp.title,
                                      amount: exp.amount,
                                      paid_to: exp.paid_to,
                                      expense_date: exp.expense_date,
                                      payment_method: exp.payment_method,
                                      reference_no: exp.reference_no,
                                      description: exp.description
                                    })
                                    setIsPayPendingModalOpen(true)
                                  }}
                                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer shadow-sm shadow-emerald-600/30 transition-colors"
                                >
                                  <DollarSign className="w-3 h-3" />
                                  <span>Pay</span>
                                </button>
                              )}

                              <button
                                onClick={() => handleOpenEdit(exp)}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-900/40 hover:bg-blue-800/60 text-blue-200 text-xs font-semibold cursor-pointer border border-blue-800/60 transition-colors"
                              >
                                <Edit2 className="w-3 h-3 text-blue-300" />
                                <span>Edit</span>
                              </button>

                              <button
                                onClick={() => {
                                  setExpenseToVoid(exp)
                                  setVoidReason('')
                                  setIsVoidModalOpen(true)
                                }}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-900/40 hover:bg-rose-800/60 text-rose-200 text-xs font-semibold cursor-pointer border border-rose-800/60 transition-colors"
                              >
                                <Trash2 className="w-3 h-3 text-rose-400" />
                                <span>Void</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
            </div>


            {/* Pagination Controls */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 bg-[#08152B] border-t border-[#16335C] text-xs">
              <span className="text-slate-400">
                Showing {expenses.length} of {totalCount} records (Page {page} of {Math.ceil(totalCount / limit) || 1})
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg bg-[#122A4E] hover:bg-[#183868] text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
                <button
                  disabled={page >= Math.ceil(totalCount / limit)}
                  onClick={() => setPage(p => p + 1)}
                  className="px-3 py-1.5 rounded-lg bg-[#122A4E] hover:bg-[#183868] text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
        </>
      )}

      {/* ========================================================================= */}
      {/* ADD / EDIT EXPENSE MODAL */}
      {/* ========================================================================= */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-hidden">
          <div className="w-full max-w-2xl bg-[#0B1E3B] border border-[#1C4378] rounded-2xl shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh] sm:max-h-[90vh]">
            {/* Modal Header */}
            <div className="shrink-0 p-4 sm:p-5 bg-gradient-to-r from-[#0C1E3C] to-[#0A1A33] border-b border-[#16335C] flex items-center justify-between">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                  {formMode === 'create' ? (
                    formData.category === 'Staff Salaries' ? (
                      <>
                        <Users className="w-5 h-5 text-indigo-400" />
                        <span>Record Staff Salary</span>
                      </>
                    ) : (
                      <>
                        <DollarSign className="w-5 h-5 text-emerald-400" />
                        <span>Record New Expense</span>
                      </>
                    )
                  ) : (
                    <>
                      <Pencil className="w-5 h-5 text-sky-400" />
                      <span>Edit Expense Record</span>
                    </>
                  )}
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-400">
                  Fill in all required financial transaction details. Financial ledger will update automatically.
                </p>
              </div>
              <button
                onClick={() => {
                  setIsFormOpen(false)
                  setIsEmpSelectOpen(false)
                }}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-[#122A4E] shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleFormSubmit} className="flex flex-col min-h-0 flex-1 overflow-hidden">
              {/* Scrollable Form Body */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 custom-scrollbar">
              {/* Category Selection */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Expense Category <span className="text-rose-400">*</span>
                </label>
                <select
                  value={formData.category}
                  onChange={e => {
                    const newCat = e.target.value
                    setFormData(prev => ({
                      ...prev,
                      category: newCat,
                      subCategory: '',
                      title: newCat === 'Staff Salaries' ? `${prev.salaryMonth || defaultMonth()} Salary` : prev.title
                    }))
                    setIsEmpSelectOpen(false)
                  }}
                  className="w-full px-3 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-rose-500 font-semibold"
                >
                  {CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              {/* Sub-Category for Other Expenses */}
              {formData.category === 'Other Expenses' && (
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Sub-Category <span className="text-rose-400">*</span>
                  </label>
                  <select
                    value={formData.subCategory}
                    onChange={e => setFormData({ ...formData, subCategory: e.target.value })}
                    className="w-full px-3 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-rose-500"
                  >
                    <option value="">Select Sub-category</option>
                    {OTHER_SUBCATEGORIES.map(sub => (
                      <option key={sub} value={sub}>{sub}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Sub-Category for Maintenance & Repairs */}
              {formData.category === 'Maintenance & Repairs' && (
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Maintenance Sub-Category
                  </label>
                  <select
                    value={formData.subCategory}
                    onChange={e => setFormData({ ...formData, subCategory: e.target.value })}
                    className="w-full px-3 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-rose-500"
                  >
                    <option value="">Select Maintenance Type</option>
                    {MAINTENANCE_SUBCATEGORIES.map(sub => (
                      <option key={sub} value={sub}>{sub}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* STAFF SALARIES SPECIALIZED SECTION */}
              {/* ------------------------------------------------------------- */}
              {formData.category === 'Staff Salaries' && (
                <div className="p-4 rounded-2xl bg-[#08152B] border border-[#1E4378] space-y-4">
                  <div className="flex items-center gap-2 border-b border-[#16335C] pb-2">
                    <UserCheck className="w-4 h-4 text-blue-400" />
                    <span className="text-xs font-bold text-blue-300 uppercase tracking-wider">
                      Staff Salary & Payroll Details
                    </span>
                  </div>

                  {duplicateWarning && (
                    <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-950/80 border border-rose-600 text-rose-200 text-xs">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{duplicateWarning}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Searchable Custom Employee Picker */}
                    <div className="relative">
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Select Employee / User <span className="text-rose-400">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setIsEmpSelectOpen(!isEmpSelectOpen)}
                        className="w-full px-3 py-2 bg-[#0D2447] border border-[#1C4378] hover:border-blue-500 rounded-xl text-xs sm:text-sm text-left flex items-center justify-between text-white transition-all cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        {(() => {
                          const selectedEmp = employees.find(e => String(e.id) === formData.employeeId)
                          if (selectedEmp) {
                            return (
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-[10px] shrink-0">
                                  {selectedEmp.full_name.charAt(0).toUpperCase()}
                                </div>
                                <span className="font-bold text-white truncate">{selectedEmp.full_name}</span>
                                <span className="text-[11px] text-blue-300/80 font-normal shrink-0">
                                  ({selectedEmp.role} • {selectedEmp.department})
                                </span>
                              </div>
                            )
                          }
                          return <span className="text-slate-400">-- Choose Employee --</span>
                        })()}
                        <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 ml-1 transition-transform ${isEmpSelectOpen ? 'rotate-180' : ''}`} />
                      </button>

                      {/* Dropdown Panel */}
                      {isEmpSelectOpen && (
                        <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-[#091B33] border border-[#1E4378] rounded-xl shadow-2xl overflow-hidden backdrop-blur-md">
                          {/* Search Input */}
                          <div className="p-2 border-b border-[#16335C] bg-[#07162C]">
                            <div className="relative flex items-center">
                              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                              <input
                                type="text"
                                placeholder="Search by name, role, dept..."
                                value={empSearchQuery}
                                onChange={e => setEmpSearchQuery(e.target.value)}
                                autoFocus
                                className="w-full pl-8 pr-3 py-1.5 bg-[#0D2447] border border-[#1C4378] rounded-lg text-xs text-white placeholder-slate-400 focus:outline-none focus:border-blue-500"
                              />
                            </div>
                          </div>

                          {/* Options List */}
                          <div className="max-h-48 overflow-y-auto custom-scrollbar divide-y divide-[#132A4D]">
                            {employees.filter(emp => {
                              if (!empSearchQuery.trim()) return true
                              const q = empSearchQuery.toLowerCase()
                              return (
                                emp.full_name.toLowerCase().includes(q) ||
                                emp.role.toLowerCase().includes(q) ||
                                emp.department.toLowerCase().includes(q)
                              )
                            }).length === 0 ? (
                              <div className="p-3 text-center text-xs text-slate-400">
                                No personnel found matching &quot;{empSearchQuery}&quot;
                              </div>
                            ) : (
                              employees
                                .filter(emp => {
                                  if (!empSearchQuery.trim()) return true
                                  const q = empSearchQuery.toLowerCase()
                                  return (
                                    emp.full_name.toLowerCase().includes(q) ||
                                    emp.role.toLowerCase().includes(q) ||
                                    emp.department.toLowerCase().includes(q)
                                  )
                                })
                                .map(emp => (
                                  <button
                                    key={emp.id}
                                    type="button"
                                    onClick={() => {
                                      handleEmployeeChange(String(emp.id))
                                      setIsEmpSelectOpen(false)
                                      setEmpSearchQuery('')
                                    }}
                                    className={`w-full text-left p-2 flex items-center justify-between hover:bg-[#13325C] transition-colors cursor-pointer ${
                                      formData.employeeId === String(emp.id) ? 'bg-[#153B6E]/70' : ''
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <div className="w-6 h-6 rounded-full bg-blue-600/40 text-blue-300 border border-blue-500/50 flex items-center justify-center font-bold text-xs shrink-0">
                                        {emp.full_name.charAt(0).toUpperCase()}
                                      </div>
                                      <div className="min-w-0">
                                        <div className="font-bold text-white text-xs truncate">{emp.full_name}</div>
                                        <div className="text-[10px] text-slate-400 truncate">
                                          {emp.role} • {emp.department}
                                        </div>
                                      </div>
                                    </div>
                                    {formData.employeeId === String(emp.id) && (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 ml-1.5" />
                                    )}
                                  </button>
                                ))
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Dynamic Salary Month with Full Validation */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5 min-h-[22px]">
                        <div className="flex items-center gap-1.5">
                          <label className="block text-xs font-bold text-slate-300">
                            Salary Month <span className="text-rose-400">*</span>
                          </label>
                          {(() => {
                            const { month, year } = parseSalaryMonth(formData.salaryMonth)
                            const now = new Date()
                            const isCurrent = year === now.getFullYear() && month === MONTH_NAMES[now.getMonth()]
                            const isFuture =
                              year > now.getFullYear() ||
                              (year === now.getFullYear() && MONTH_NAMES.indexOf(month) > now.getMonth())
                            if (isCurrent) {
                              return (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                  Current
                                </span>
                              )
                            }
                            if (isFuture) {
                              return (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                  Future (Locked)
                                </span>
                              )
                            }
                            return (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-800 text-slate-400 border border-slate-700">
                                Past Period
                              </span>
                            )
                          })()}
                        </div>

                        <div className="flex items-center gap-2">
                          {(() => {
                            const { month, year } = parseSalaryMonth(formData.salaryMonth)
                            const now = new Date()
                            const isCurrent = year === now.getFullYear() && month === MONTH_NAMES[now.getMonth()]
                            if (!isCurrent) {
                              return (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const newM = defaultMonth()
                                    setFormData(prev => ({
                                      ...prev,
                                      salaryMonth: newM,
                                      title: prev.category === 'Staff Salaries' ? `${newM} Salary` : prev.title
                                    }))
                                  }}
                                  className="text-[10px] text-cyan-400 hover:text-cyan-300 font-semibold underline cursor-pointer"
                                  title="Reset to current calendar month"
                                >
                                  Current Month
                                </button>
                              )
                            }
                            return null
                          })()}
                          {formData.expenseDate && (
                            <button
                              type="button"
                              onClick={() => {
                                const d = new Date(formData.expenseDate)
                                if (!isNaN(d.getTime())) {
                                  const now = new Date()
                                  const targetDate = d > now ? now : d
                                  const m = MONTH_NAMES[targetDate.getMonth()]
                                  const y = targetDate.getFullYear()
                                  const newM = `${m} ${y}`
                                  setFormData(prev => ({
                                    ...prev,
                                    salaryMonth: newM,
                                    title: prev.category === 'Staff Salaries' ? `${newM} Salary` : prev.title
                                  }))
                                }
                              }}
                              className="text-[10px] text-slate-400 hover:text-cyan-300 underline cursor-pointer"
                              title="Match Salary Month with selected Disbursement Date"
                            >
                              Match Date
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Unified Sleek Month Navigator */}
                      <div className="flex items-center bg-[#07172E] border border-[#1C4378] hover:border-blue-500/80 rounded-xl p-1 transition-all shadow-inner">
                        {/* Previous Month button */}
                        <button
                          type="button"
                          onClick={() => {
                            const { month, year } = parseSalaryMonth(formData.salaryMonth)
                            const idx = MONTH_NAMES.indexOf(month)
                            const prevDate = new Date(year, idx - 1, 1)
                            const newM = `${MONTH_NAMES[prevDate.getMonth()]} ${prevDate.getFullYear()}`
                            setFormData(prev => ({
                              ...prev,
                              salaryMonth: newM,
                              title: prev.category === 'Staff Salaries' ? `${newM} Salary` : prev.title
                            }))
                          }}
                          className="w-8 h-8 rounded-lg bg-[#0F284C] hover:bg-[#183E75] text-slate-300 hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                          title="Previous Month"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>

                        {/* Center Display with Interactive Month Calendar Trigger */}
                        <div className="relative flex-1 mx-1.5 min-w-0">
                          <div className="w-full flex items-center justify-center gap-2 py-1.5 px-3 rounded-lg bg-[#0D2447] hover:bg-[#12315D] border border-[#1E457A] transition-colors cursor-pointer group">
                            <Calendar className="w-4 h-4 text-cyan-400 shrink-0 group-hover:scale-110 transition-transform" />
                            <span className="text-xs sm:text-sm font-bold text-white tracking-wide truncate">
                              {formData.salaryMonth || defaultMonth()}
                            </span>
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-cyan-300 shrink-0" />
                          </div>

                          {/* Native Calendar Month Picker positioned over center button with max constraint */}
                          <input
                            type="month"
                            value={toMonthInputValue(formData.salaryMonth)}
                            max={(() => {
                              const now = new Date()
                              return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
                            })()}
                            onChange={e => {
                              if (e.target.value) {
                                const now = new Date()
                                const maxVal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
                                if (e.target.value > maxVal) {
                                  showToast('Future salary months are not allowed for advance disbursement.', 'warning')
                                  return
                                }
                                const newM = fromMonthInputValue(e.target.value)
                                setFormData(prev => ({
                                  ...prev,
                                  salaryMonth: newM,
                                  title: prev.category === 'Staff Salaries' ? `${newM} Salary` : prev.title
                                }))
                              }
                            }}
                            className="absolute inset-0 opacity-0 w-full h-full cursor-pointer z-10"
                            title="Click to select month and year"
                          />
                        </div>

                        {/* Next Month button (Disabled for Current & Future Months) */}
                        {(() => {
                          const { month, year } = parseSalaryMonth(formData.salaryMonth)
                          const now = new Date()
                          const isCurrentOrFuture =
                            year > now.getFullYear() ||
                            (year === now.getFullYear() && MONTH_NAMES.indexOf(month) >= now.getMonth())

                          return (
                            <button
                              type="button"
                              disabled={isCurrentOrFuture}
                              onClick={() => {
                                if (isCurrentOrFuture) return
                                const idx = MONTH_NAMES.indexOf(month)
                                const nextDate = new Date(year, idx + 1, 1)
                                const newM = `${MONTH_NAMES[nextDate.getMonth()]} ${nextDate.getFullYear()}`
                                setFormData(prev => ({
                                  ...prev,
                                  salaryMonth: newM,
                                  title: prev.category === 'Staff Salaries' ? `${newM} Salary` : prev.title
                                }))
                              }}
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                                isCurrentOrFuture
                                  ? 'bg-[#0B1A30] text-slate-600 cursor-not-allowed opacity-40'
                                  : 'bg-[#0F284C] hover:bg-[#183E75] text-slate-300 hover:text-white cursor-pointer'
                              }`}
                              title={isCurrentOrFuture ? 'Cannot advance past current month' : 'Next Month'}
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          )
                        })()}
                      </div>

                      {/* Future Month Validation Banner */}
                      {(() => {
                        const { month, year } = parseSalaryMonth(formData.salaryMonth)
                        const now = new Date()
                        const isFuture =
                          year > now.getFullYear() ||
                          (year === now.getFullYear() && MONTH_NAMES.indexOf(month) > now.getMonth())

                        if (!isFuture) return null

                        return (
                          <div className="mt-1.5 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-950/50 border border-amber-500/40 text-amber-300 text-[11px]">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                            <span>Future month selected. Salary cannot be disbursed in advance.</span>
                          </div>
                        )
                      })()}
                    </div>
                  </div>

                  {/* Salary breakdown math */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">Basic Salary ($) *</label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={formData.basicSalary}
                        onKeyDown={blockNonDecimalKeyDown}
                        onChange={e => setFormData({ ...formData, basicSalary: sanitizeDecimalInput(e.target.value) })}
                        className="w-full px-3 py-2 bg-[#0D2447] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-white font-mono focus:border-blue-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">Allowance ($)</label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={formData.allowance}
                        onKeyDown={blockNonDecimalKeyDown}
                        onChange={e => setFormData({ ...formData, allowance: sanitizeDecimalInput(e.target.value) })}
                        className="w-full px-3 py-2 bg-[#0D2447] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-white font-mono focus:border-blue-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">Bonus ($)</label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={formData.bonus}
                        onKeyDown={blockNonDecimalKeyDown}
                        onChange={e => setFormData({ ...formData, bonus: sanitizeDecimalInput(e.target.value) })}
                        className="w-full px-3 py-2 bg-[#0D2447] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-white font-mono focus:border-blue-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">Deduction ($)</label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={formData.deduction}
                        onKeyDown={blockNonDecimalKeyDown}
                        onChange={e => setFormData({ ...formData, deduction: sanitizeDecimalInput(e.target.value) })}
                        className="w-full px-3 py-2 bg-[#0D2447] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-white font-mono focus:border-blue-500 outline-none"
                      />
                    </div>
                  </div>

                  {/* Net Salary Preview Banner */}
                  <div className="p-3 rounded-xl bg-blue-950/60 border border-blue-500/40 flex items-center justify-between">
                    <div>
                      <span className="text-xs text-blue-300 font-bold uppercase">Calculated Net Salary:</span>
                      <p className="text-[10px] text-slate-400">Basic + Allowance + Bonus - Deduction</p>
                    </div>
                    <div className="text-lg font-black font-mono text-emerald-400">
                      {formatMoney(computedNetSalary)}
                    </div>
                  </div>
                </div>
              )}

              {/* Fields for Non-Salary Expenses */}
              {formData.category !== 'Staff Salaries' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Expense Title <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. September Electricity Bill"
                        value={formData.title}
                        onChange={e => setFormData({ ...formData, title: e.target.value })}
                        className="w-full px-3 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-rose-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Amount ($) <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0.01"
                        placeholder="0.00"
                        value={formData.amount}
                        onKeyDown={blockNonDecimalKeyDown}
                        onChange={e => setFormData({ ...formData, amount: sanitizeDecimalInput(e.target.value) })}
                        className="w-full px-3 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-white font-mono font-bold focus:outline-none focus:border-rose-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Expense Date <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="date"
                        value={formData.expenseDate}
                        onChange={e => setFormData({ ...formData, expenseDate: e.target.value })}
                        className="w-full px-3 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-rose-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Paid To <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Somali Power Co, Landlord, Technician..."
                        value={formData.paidTo}
                        onChange={e => setFormData({ ...formData, paidTo: e.target.value })}
                        className="w-full px-3 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-rose-500"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Disbursement Date for Staff Salaries */}
              {formData.category === 'Staff Salaries' && (
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Disbursement Date <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.expenseDate}
                    onChange={e => setFormData({ ...formData, expenseDate: e.target.value })}
                    className="w-full px-3 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-rose-500"
                  />
                </div>
              )}

              {/* Payment Method, Status & Reference */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Payment Method</label>
                  <select
                    value={formData.paymentMethod}
                    onChange={e => setFormData({ ...formData, paymentMethod: e.target.value })}
                    className="w-full px-3 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-rose-500"
                  >
                    {PAYMENT_METHODS.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Payment Status</label>
                  <select
                    value={formData.paymentStatus}
                    onChange={e => setFormData({ ...formData, paymentStatus: e.target.value as any })}
                    className="w-full px-3 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-rose-500"
                  >
                    <option value="Paid">Paid</option>
                    <option value="Pending">Pending</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Reference / Receipt #</label>
                  <input
                    type="text"
                    placeholder="Optional ref no."
                    value={formData.referenceNo}
                    onChange={e => setFormData({ ...formData, referenceNo: e.target.value })}
                    className="w-full px-3 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              {/* Description / Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Description / Notes</label>
                <textarea
                  rows={2}
                  placeholder="Additional details regarding this expenditure..."
                  value={formData.description}
                  onChange={e => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-rose-500 resize-none"
                />
              </div>

              {/* Attachment upload */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Supporting Document / Receipt</label>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#122A4E] hover:bg-[#183868] text-slate-200 text-xs font-semibold cursor-pointer border border-[#1E4378]">
                    <Upload className="w-3.5 h-3.5 text-rose-400" />
                    <span>{uploadingFile ? 'Uploading...' : 'Choose File (PDF/Image)'}</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={handleFileUpload}
                      className="hidden"
                      disabled={uploadingFile}
                    />
                  </label>
                  {formData.attachmentUrl && (
                    <span className="text-xs text-emerald-400 flex items-center gap-1 truncate max-w-xs">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{formData.attachmentName || 'Document attached'}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Pinned Action Footer */}
            <div className="shrink-0 flex items-center justify-end gap-2.5 px-4 sm:px-6 py-3.5 bg-[#08172E] border-t border-[#16335C]">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#122A4E] hover:bg-[#183868] text-slate-300 font-bold text-xs cursor-pointer transition-all"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={formSubmitting || !!duplicateWarning || (() => {
                  if (formData.category !== 'Staff Salaries') return false
                  const { month, year } = parseSalaryMonth(formData.salaryMonth)
                  const now = new Date()
                  return year > now.getFullYear() || (year === now.getFullYear() && MONTH_NAMES.indexOf(month) > now.getMonth())
                })()}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 disabled:opacity-50 text-white font-bold text-xs shadow-lg shadow-rose-600/30 flex items-center gap-1.5 cursor-pointer transition-all"
              >
                {formSubmitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>{formMode === 'create' ? 'Record Expense' : 'Save Changes'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    )}

      {/* ========================================================================= */}
      {/* EXPENSE DETAILS MODAL */}
      {/* ========================================================================= */}
      {isDetailsOpen && selectedExpense && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-hidden">
          <div className="w-full max-w-2xl bg-[#0B1E3B] border border-[#1C4378] rounded-2xl shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh] sm:max-h-[90vh]">
            <div className="shrink-0 p-4 sm:p-5 bg-gradient-to-r from-[#0C1E3C] to-[#0A1A33] border-b border-[#16335C] flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <span>Expense Details: #{selectedExpense.expense_no}</span>
                  {selectedExpense.is_void && (
                    <span className="text-xs px-2 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-800">
                      VOIDED
                    </span>
                  )}
                </h3>
                <p className="text-xs text-slate-400">
                  Full transaction audit profile and accounting breakdown.
                </p>
              </div>
              <button
                onClick={() => setIsDetailsOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-[#122A4E]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 space-y-4 text-xs sm:text-sm">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-[#08152B] p-4 rounded-xl border border-[#16335C]">
                <div>
                  <span className="text-slate-400 text-[11px] block">Category:</span>
                  <span className="font-bold text-white">{selectedExpense.category}</span>
                </div>
                {selectedExpense.sub_category && (
                  <div>
                    <span className="text-slate-400 text-[11px] block">Sub-Category:</span>
                    <span className="font-bold text-slate-200">{selectedExpense.sub_category}</span>
                  </div>
                )}
                <div>
                  <span className="text-slate-400 text-[11px] block">Amount:</span>
                  <span className="font-mono font-bold text-emerald-400 text-base">
                    {formatMoney(selectedExpense.amount)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px] block">Expense Date:</span>
                  <span className="font-semibold text-slate-200">
                    {new Date(selectedExpense.expense_date).toLocaleDateString()}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px] block">Payment Method:</span>
                  <span className="font-semibold text-slate-200">{selectedExpense.payment_method}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px] block">Payment Status:</span>
                  <span className={`font-bold ${selectedExpense.payment_status === 'Paid' ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {selectedExpense.payment_status}
                  </span>
                </div>
              </div>

              {/* Salary Breakdown (If Staff Salaries) */}
              {selectedExpense.category === 'Staff Salaries' && (
                <div className="bg-[#08152B] p-4 rounded-xl border border-blue-500/30 space-y-2.5">
                  <div className="font-bold text-blue-400 text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4" />
                    <span>Staff Salary Information</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 text-[11px] block">Employee:</span>
                      <span className="font-bold text-white">{selectedExpense.paid_to}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[11px] block">Department:</span>
                      <span className="font-semibold text-slate-200">{selectedExpense.department || 'N/A'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[11px] block">Salary Month:</span>
                      <span className="font-semibold text-blue-300">{selectedExpense.salary_month}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[11px] block">Basic Salary:</span>
                      <span className="font-mono">{formatMoney(selectedExpense.basic_salary || 0)}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[11px] block">Allowance:</span>
                      <span className="font-mono text-emerald-400">+{formatMoney(selectedExpense.allowance || 0)}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[11px] block">Bonus:</span>
                      <span className="font-mono text-emerald-400">+{formatMoney(selectedExpense.bonus || 0)}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[11px] block">Deduction:</span>
                      <span className="font-mono text-rose-400">-{formatMoney(selectedExpense.deduction || 0)}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[11px] block">Net Salary:</span>
                      <span className="font-mono font-extrabold text-emerald-400 text-sm">
                        {formatMoney(selectedExpense.net_salary || selectedExpense.amount)}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Title & Description */}
              <div className="space-y-1">
                <span className="text-slate-400 text-xs font-semibold">Title:</span>
                <p className="font-bold text-white">{selectedExpense.title}</p>
                {selectedExpense.description && (
                  <p className="text-xs text-slate-300 bg-[#08152B] p-2.5 rounded-lg border border-[#16335C] mt-1">
                    {selectedExpense.description}
                  </p>
                )}
              </div>

              {/* Attachment Preview */}
              {selectedExpense.attachment_url && (
                <div className="p-3 rounded-xl bg-[#08152B] border border-[#16335C] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-rose-400" />
                    <span className="font-medium text-slate-200 text-xs">
                      {selectedExpense.attachment_name || 'Receipt Document'}
                    </span>
                  </div>
                  <a
                    href={selectedExpense.attachment_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1 rounded bg-[#122A4E] hover:bg-[#183868] text-rose-300 text-xs font-bold"
                  >
                    View / Download
                  </a>
                </div>
              )}

              {/* Audit Trail */}
              <div className="border-t border-[#16335C] pt-3 text-[11px] text-slate-400 space-y-1">
                <div>Created by: <span className="text-slate-200 font-semibold">{selectedExpense.created_by_name || 'Admin'}</span> on {new Date(selectedExpense.created_at).toLocaleString()}</div>
                {selectedExpense.updated_by_name && (
                  <div>Last modified by: <span className="text-slate-200 font-semibold">{selectedExpense.updated_by_name}</span> on {new Date(selectedExpense.updated_at).toLocaleString()}</div>
                )}
                {selectedExpense.is_void && (
                  <div className="p-2.5 rounded-lg bg-rose-950/70 border border-rose-800 text-rose-200 mt-2">
                    <div className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                      <span>Void Audit Record:</span>
                    </div>
                    <div>Voided by: {selectedExpense.voided_by || 'Admin'} on {selectedExpense.voided_at ? new Date(selectedExpense.voided_at).toLocaleString() : 'N/A'}</div>
                    <div>Reason: {selectedExpense.void_reason}</div>
                  </div>
                )}
              </div>
            </div>

            <div className="shrink-0 p-4 bg-[#08152B] border-t border-[#16335C] flex justify-end">
              <button
                onClick={() => setIsDetailsOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#122A4E] hover:bg-[#183868] text-white font-bold text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VOID CONFIRMATION MODAL */}
      {/* ========================================================================= */}
      {isVoidModalOpen && expenseToVoid && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#0B1E3B] border border-rose-500/50 rounded-2xl shadow-2xl p-5 space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <div className="w-10 h-10 rounded-xl bg-rose-500/20 flex items-center justify-center">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Void Financial Expense</h3>
                <p className="text-xs text-slate-400">Expense #{expenseToVoid.expense_no}</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Are you sure you want to void this expense of <strong className="text-white font-mono">{formatMoney(expenseToVoid.amount)}</strong> paid to <strong className="text-white">{expenseToVoid.paid_to}</strong>?
            </p>

            <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/30 text-amber-200 text-xs">
              <p className="font-semibold mb-0.5">Audit Trail & Accounting Safeguard:</p>
              This transaction will not be permanently erased. It will be flagged as Voided in financial records, and if previously marked as Paid, an offsetting reversal will be posted to the hospital ledger.
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Reason for Voiding <span className="text-rose-400">*</span>
              </label>
              <textarea
                rows={2}
                required
                placeholder="State the reason for voiding (e.g. Duplicate entry, wrong amount, billing error)..."
                value={voidReason}
                onChange={e => setVoidReason(e.target.value)}
                className="w-full px-3 py-2 bg-[#08152B] border border-[#1C4378] rounded-xl text-xs text-white focus:outline-none focus:border-rose-500 resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsVoidModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#122A4E] hover:bg-[#183868] text-slate-300 font-bold text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={voidSubmitting || !voidReason.trim()}
                onClick={handleConfirmVoid}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold text-xs shadow-lg shadow-rose-600/30 flex items-center gap-1.5"
              >
                {voidSubmitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Void</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* REPORTS & VISUAL ANALYTICS MODAL */}
      {/* ========================================================================= */}
      {isReportsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-hidden">
          <div className="w-full max-w-4xl bg-[#0B1E3B] border border-[#1C4378] rounded-2xl shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh] sm:max-h-[90vh]">
            <div className="shrink-0 p-4 sm:p-5 bg-gradient-to-r from-[#0C1E3C] to-[#0A1A33] border-b border-[#16335C] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-rose-500" />
                <h3 className="text-lg font-bold text-white">Expense Reports & Visual Analytics</h3>
              </div>
              <button
                onClick={() => setIsReportsOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-[#122A4E]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 space-y-6">
              {/* Financial Health Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-[#08152B] border border-[#16335C]">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span>Hospital Revenue</span>
                  </span>
                  <p className="text-xl font-black text-white">{formatMoney(summary.totalRevenue || 0)}</p>
                  <p className="text-[10px] text-slate-400">Total hospital service receipts</p>
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                    <span>Expenses & Payroll</span>
                  </span>
                  <p className="text-xl font-black text-white">{formatMoney(summary.totalExpenses)}</p>
                  <p className="text-[10px] text-slate-400">Paid: {formatMoney(summary.totalPaid)}</p>
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
                    <span>Net Profit / Cash Flow</span>
                  </span>
                  <p className={`text-xl font-black ${(summary.totalRevenue || 0) >= summary.totalPaid ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {formatMoney((summary.totalRevenue || 0) - summary.totalPaid)}
                  </p>
                  <p className="text-[10px] text-slate-400">{summary.profitMargin !== undefined ? `${summary.profitMargin}% Margin` : 'Net Balance'}</p>
                </div>
              </div>

              {/* Category Breakdown Table */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-2">
                  <PieChart className="w-4 h-4 text-[#38BDF8]" />
                  <span>Category Expense Distribution</span>
                </h4>
                <div className="overflow-x-auto custom-scrollbar rounded-xl border border-[#16335C]">
                  <table className="w-full text-left text-xs whitespace-nowrap">
                    <thead>
                      <tr className="bg-[#08152B] text-slate-400 font-extrabold uppercase tracking-wider border-b border-[#16335C]">
                        <th className="py-2.5 px-3">Category</th>
                        <th className="py-2.5 px-3 text-center">Transactions</th>
                        <th className="py-2.5 px-3 text-right">Total ($)</th>
                        <th className="py-2.5 px-3 text-right">Share (%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#132A4D]">
                      {categoryBreakdown.map(item => (
                        <tr key={item.category} className="hover:bg-[#122A4E]/50">
                          <td className="py-2 px-3 font-semibold text-white">{item.category}</td>
                          <td className="py-2 px-3 text-center text-slate-300 font-mono">{item.count}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-emerald-400">{formatMoney(item.total)}</td>
                          <td className="py-2 px-3 text-right font-mono text-slate-300">
                            <div className="flex items-center justify-end gap-2">
                              <span>{item.percentage}%</span>
                              <div className="w-16 bg-[#08152B] rounded-full h-1.5 overflow-hidden">
                                <div className="bg-rose-500 h-full rounded-full" style={{ width: `${Math.min(100, item.percentage)}%` }} />
                              </div>
                            </div>
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-[#08152B] font-extrabold text-white border-t border-[#1C4378]">
                        <td className="py-2.5 px-3">Grand Total</td>
                        <td className="py-2.5 px-3 text-center font-mono">
                          {categoryBreakdown.reduce((acc, c) => acc + c.count, 0)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-emerald-400">
                          {formatMoney(summary.totalExpenses)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">100%</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Other Expenses Subcategory Table */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-2">
                  <Package className="w-4 h-4 text-emerald-400" />
                  <span>Other Expenses Sub-Category Breakdown</span>
                </h4>
                <div className="overflow-x-auto custom-scrollbar rounded-xl border border-[#16335C]">
                  <table className="w-full text-left text-xs whitespace-nowrap">
                    <thead>
                      <tr className="bg-[#08152B] text-slate-400 font-extrabold uppercase tracking-wider border-b border-[#16335C]">
                        <th className="py-2.5 px-3">Sub-Category</th>
                        <th className="py-2.5 px-3 text-center">Transactions</th>
                        <th className="py-2.5 px-3 text-right">Total ($)</th>
                        <th className="py-2.5 px-3 text-right">Share of Other Expenses</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#132A4D]">
                      {otherSubBreakdown.map(item => (
                        <tr key={item.subCategory} className="hover:bg-[#122A4E]/50">
                          <td className="py-2 px-3 font-semibold text-white">{item.subCategory}</td>
                          <td className="py-2 px-3 text-center text-slate-300 font-mono">{item.count}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-emerald-400">{formatMoney(item.total)}</td>
                          <td className="py-2 px-3 text-right font-mono text-slate-300">
                            <div className="flex items-center justify-end gap-2">
                              <span>{item.percentage}%</span>
                              <div className="w-16 bg-[#08152B] rounded-full h-1.5 overflow-hidden">
                                <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${Math.min(100, item.percentage)}%` }} />
                              </div>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Monthly Trend Visual Bars */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-2">
                  <TrendingDown className="w-4 h-4 text-rose-400" />
                  <span>6-Month Expenditure Trend</span>
                </h4>
                <div className="p-4 rounded-xl bg-[#08152B] border border-[#16335C] space-y-3">
                  {monthlyTrends.map(m => {
                    const maxVal = Math.max(...monthlyTrends.map(t => t.total), 1)
                    const percent = Math.min(100, Math.round((m.total / maxVal) * 100))
                    return (
                      <div key={m.month} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-300">{m.label}</span>
                          <span className="font-mono font-bold text-white">{formatMoney(m.total)}</span>
                        </div>
                        <div className="w-full bg-[#122A4E] h-3 rounded-full overflow-hidden flex">
                          <div
                            className="bg-gradient-to-r from-rose-500 to-red-600 h-full rounded-full transition-all duration-500"
                            style={{ width: `${percent}%` }}
                            title={`Total: ${formatMoney(m.total)}`}
                          />
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-500">
                          <span>Salaries: {formatMoney(m.salaries)}</span>
                          <span>Operational: {formatMoney(m.operational)}</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="shrink-0 p-4 bg-[#08152B] border-t border-[#16335C] flex items-center justify-between">
              <button
                onClick={() => handleExport('xlsx')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#122A4E] hover:bg-[#183868] text-emerald-400 text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Report</span>
              </button>
              <button
                onClick={() => setIsReportsOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#122A4E] hover:bg-[#183868] text-white font-bold text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 1-Click Pay Pending Expense Modal */}
      {isPayPendingModalOpen && selectedExpenseForPay && (
        <PayPendingExpenseModal
          isOpen={isPayPendingModalOpen}
          onClose={() => {
            setIsPayPendingModalOpen(false)
            setSelectedExpenseForPay(null)
          }}
          expense={selectedExpenseForPay}
          onSuccess={() => {
            fetchExpenses()
            fetchSummaryAnalytics()
          }}
          showToast={showToast}
        />
      )}
    </div>
  )
}
