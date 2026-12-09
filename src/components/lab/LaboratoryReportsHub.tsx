'use client'

import React, { useState, useMemo, useEffect, useRef } from 'react'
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
  AlertTriangle,
  AlertOctagon,
  CheckCircle2,
  Clock,
  DollarSign,
  UserCheck,
  User,
  FlaskConical,
  RefreshCw,
  Eye,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Check,
  X,
  Layers,
  Sparkles,
  PieChart as PieChartIcon,
  HelpCircle,
  Share2,
  SlidersHorizontal
} from 'lucide-react'
import { LabRequestType } from '@/types'

interface LaboratoryReportsHubProps {
  labRequests: LabRequestType[]
  patientsList?: any[]
  doctorsList?: any[]
  currentTechName?: string
  onOpenLabOrder?: (lab: LabRequestType, isViewOnly?: boolean) => void
  onRefresh?: () => void
}

type DateRangeFilter = 'TODAY' | 'WEEK' | 'MONTH' | 'QUARTER' | 'ALL' | 'CUSTOM'
type TestCategoryFilter = 'ALL' | 'Hematology' | 'Biochemistry' | 'Microbiology' | 'Serology' | 'Urinalysis' | 'Immunology' | 'Parasitology' | 'Other'
type StatusFilter = 'ALL' | 'Pending' | 'In Progress' | 'Completed' | 'Cancelled'
type UrgencyFilter = 'ALL' | 'Normal' | 'Urgent' | 'STAT'
type FindingFilter = 'ALL' | 'Normal' | 'Abnormal' | 'Critical'

export default function LaboratoryReportsHub({
  labRequests = [],
  patientsList = [],
  doctorsList = [],
  currentTechName = 'Laboratory Technologist',
  onOpenLabOrder,
  onRefresh
}: LaboratoryReportsHubProps) {
  // ─── Filter States ────────────────────────────────────────────────────────
  const [dateRange, setDateRange] = useState<DateRangeFilter>('MONTH')
  const [customStartDate, setCustomStartDate] = useState<string>('')
  const [customEndDate, setCustomEndDate] = useState<string>('')
  const [categoryFilter, setCategoryFilter] = useState<TestCategoryFilter>('ALL')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyFilter>('ALL')
  const [findingFilter, setFindingFilter] = useState<FindingFilter>('ALL')
  const [selectedTechnician, setSelectedTechnician] = useState<string>('ALL')
  const [selectedDoctor, setSelectedDoctor] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState<string>('')

  // ─── Table Sorting & Pagination ───────────────────────────────────────────
  const [sortField, setSortField] = useState<'date' | 'id' | 'patient' | 'status' | 'urgency' | 'fee'>('date')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc')
  const [currentPage, setCurrentPage] = useState<number>(1)
  const pageSize = 10

  // ─── Quick View Modal State ───────────────────────────────────────────────
  const [previewLab, setPreviewLab] = useState<LabRequestType | null>(null)
  const [isExporting, setIsExporting] = useState<boolean>(false)

  // ─── Current Time & Reporting Dates ───────────────────────────────────────
  const now = new Date()
  const generatedTimestamp = useMemo(() => {
    return now.toLocaleString('en-US', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    })
  }, [])

  // ─── Helper to Detect Test Category ───────────────────────────────────────
  const getTestCategory = (testStr?: string): TestCategoryFilter => {
    if (!testStr) return 'Other'
    const s = testStr.toLowerCase()
    if (/cbc|blood count|hemoglobin|esr|platelet|wbc|rbc|hematocrit|leukocyte|differen/i.test(s)) return 'Hematology'
    if (/glucose|sugar|hba1c|lipid|cholesterol|creatinine|urea|bun|lft|liver|kft|kidney|bilirubin|ast|alt|electrolyte|potassium|sodium|calcium|uric/i.test(s)) return 'Biochemistry'
    if (/hiv|hepatitis|hbsag|hcv|syphilis|vdrl|rpr|serology|widal|typhoid|crp|rf|covid|antigen|antibody/i.test(s)) return 'Serology'
    if (/urine|urinalysis|protein|microscopy|sediment/i.test(s)) return 'Urinalysis'
    if (/culture|sensitivity|gram stain|bacteria|fungal|swab/i.test(s)) return 'Microbiology'
    if (/stool|malaria|parasite|ova|cyst|blood smear/i.test(s)) return 'Parasitology'
    if (/thyroid|tsh|t3|t4|psa|immunoglobulin|igg|igm|ige/i.test(s)) return 'Immunology'
    return 'Other'
  }

  // ─── Helper to Detect Clinical Finding Status ─────────────────────────────
  const getClinicalFinding = (lab: LabRequestType): 'Critical' | 'Abnormal' | 'Normal' => {
    if (lab.is_critical || (lab.results_summary || '').toLowerCase().includes('critical') || (lab.urgency || '').toUpperCase() === 'STAT') {
      return 'Critical'
    }
    if (
      lab.is_abnormal ||
      (lab.results_summary || '').toLowerCase().includes('high') ||
      (lab.results_summary || '').toLowerCase().includes('low') ||
      (lab.results_summary || '').toLowerCase().includes('positive') ||
      (lab.results_summary || '').toLowerCase().includes('reactive') ||
      (lab.results_summary || '').toLowerCase().includes('abnormal')
    ) {
      return 'Abnormal'
    }
    return 'Normal'
  }

  // ─── Helper to Parse Dates Uniformly ──────────────────────────────────────
  const parseLabDate = (lab: LabRequestType): Date => {
    if (!lab) return now
    const dateCandidate = lab.requested_date || (lab as any).requestedDate || lab.calculated_at || lab.paid_at
    if (dateCandidate && typeof dateCandidate === 'string') {
      const parsed = new Date(dateCandidate)
      if (!isNaN(parsed.getTime()) && parsed.getFullYear() > 2000) return parsed
    }
    if (lab.created_at || (lab as any).createdAt) {
      const d = new Date(lab.created_at || (lab as any).createdAt)
      if (!isNaN(d.getTime())) return d
    }
    return now
  }

  // ─── Dynamic Date Filter Matcher ──────────────────────────────────────────
  const isDateInRange = (date: Date): boolean => {
    if (dateRange === 'ALL') return true

    const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const targetDate = new Date(date.getFullYear(), date.getMonth(), date.getDate())
    const diffDays = Math.round((todayDate.getTime() - targetDate.getTime()) / (1000 * 60 * 60 * 24))

    if (dateRange === 'TODAY') {
      return diffDays === 0
    }
    if (dateRange === 'WEEK') {
      return diffDays >= 0 && diffDays <= 7
    }
    if (dateRange === 'MONTH') {
      return diffDays >= 0 && diffDays <= 30
    }
    if (dateRange === 'QUARTER') {
      return diffDays >= 0 && diffDays <= 90
    }
    if (dateRange === 'CUSTOM') {
      if (!customStartDate && !customEndDate) return true
      const start = customStartDate ? new Date(customStartDate).getTime() : 0
      const end = customEndDate ? new Date(customEndDate).setHours(23, 59, 59, 999) : Infinity
      return date.getTime() >= start && date.getTime() <= end
    }
    return true
  }

  // ─── Reporting Period Title Text ──────────────────────────────────────────
  const reportingPeriodLabel = useMemo(() => {
    if (dateRange === 'TODAY') return 'Today (' + now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ')'
    if (dateRange === 'WEEK') {
      const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
      return `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} — ${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} (Last 7 Days)`
    }
    if (dateRange === 'MONTH') {
      const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
      return `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} — ${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} (Last 30 Days)`
    }
    if (dateRange === 'QUARTER') {
      const start = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)
      return `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} — ${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} (Last 90 Days)`
    }
    if (dateRange === 'CUSTOM') {
      if (customStartDate && customEndDate) return `${customStartDate} to ${customEndDate}`
      if (customStartDate) return `From ${customStartDate}`
      if (customEndDate) return `Up to ${customEndDate}`
      return 'Custom Range'
    }
    return 'All Available Laboratory History'
  }, [dateRange, customStartDate, customEndDate])

  // ─── Extract Unique Technicians and Doctors from Database ─────────────────
  const techniciansList = useMemo(() => {
    const set = new Set<string>()
    labRequests.forEach(l => {
      const tech = l.performed_by || (l as any).performedBy
      if (tech && tech.trim()) set.add(tech.trim())
    })
    return Array.from(set).sort()
  }, [labRequests])

  const orderingDoctorsList = useMemo(() => {
    const set = new Set<string>()
    labRequests.forEach(l => {
      const doc = l.doctor_name || (l as any).doctorName
      if (doc && doc.trim()) set.add(doc.trim())
    })
    return Array.from(set).sort()
  }, [labRequests])

  // ─── UNIFIED FILTERED DATASET (Single Source of Truth) ────────────────────
  const filteredDataset = useMemo(() => {
    return labRequests.filter(lab => {
      // 1. Date Filter
      const d = parseLabDate(lab)
      if (!isDateInRange(d)) return false

      // 2. Category Filter
      if (categoryFilter !== 'ALL') {
        const cat = getTestCategory(lab.test_names || (lab as any).testNames)
        if (cat !== categoryFilter) return false
      }

      // 3. Status Filter
      if (statusFilter !== 'ALL') {
        const s = (lab.status || '').toLowerCase()
        if (statusFilter === 'Pending' && !['pending', 'ready for laboratory', 'ready for processing', 'awaiting sample', 'awaiting payment'].includes(s)) return false
        if (statusFilter === 'In Progress' && !['in progress', 'sample collected', 'processing', 'analyzing'].includes(s)) return false
        if (statusFilter === 'Completed' && !['completed', 'done', 'finalized'].includes(s)) return false
        if (statusFilter === 'Cancelled' && !['cancelled', 'rejected', 'void'].includes(s)) return false
      }

      // 4. Urgency Filter
      if (urgencyFilter !== 'ALL') {
        const u = (lab.urgency || 'Normal').toUpperCase()
        if (urgencyFilter === 'STAT' && u !== 'STAT') return false
        if (urgencyFilter === 'Urgent' && u !== 'URGENT' && u !== 'STAT') return false
        if (urgencyFilter === 'Normal' && (u === 'STAT' || u === 'URGENT')) return false
      }

      // 5. Clinical Finding Filter
      if (findingFilter !== 'ALL') {
        const finding = getClinicalFinding(lab)
        if (finding !== findingFilter) return false
      }

      // 6. Technician Filter
      if (selectedTechnician !== 'ALL') {
        const tech = (lab.performed_by || (lab as any).performedBy || '').trim()
        if (tech !== selectedTechnician) return false
      }

      // 7. Doctor Filter
      if (selectedDoctor !== 'ALL') {
        const doc = (lab.doctor_name || (lab as any).doctorName || '').trim()
        if (doc !== selectedDoctor) return false
      }

      // 8. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const pName = (lab.patient_name || (lab as any).patientName || '').toLowerCase()
        const pId = (lab.patient_id || (lab as any).patientId || '').toLowerCase()
        const tNames = (lab.test_names || (lab as any).testNames || '').toLowerCase()
        const dName = (lab.doctor_name || (lab as any).doctorName || '').toLowerCase()
        const rId = String(lab.request_id || lab.id || '').toLowerCase()
        if (!pName.includes(q) && !pId.includes(q) && !tNames.includes(q) && !dName.includes(q) && !rId.includes(q)) {
          return false
        }
      }

      return true
    })
  }, [
    labRequests,
    dateRange,
    customStartDate,
    customEndDate,
    categoryFilter,
    statusFilter,
    urgencyFilter,
    findingFilter,
    selectedTechnician,
    selectedDoctor,
    searchQuery
  ])

  // ─── SUMMARY KPI METRICS (Derived strictly from filteredDataset) ───────────
  const metrics = useMemo(() => {
    const total = filteredDataset.length
    if (total === 0) {
      return {
        total: 0,
        completed: 0,
        completedRate: 0,
        pending: 0,
        pendingRate: 0,
        inProgress: 0,
        urgentCount: 0,
        statCount: 0,
        abnormalCount: 0,
        abnormalRate: 0,
        criticalCount: 0,
        totalRevenue: 0,
        paidCount: 0,
        unpaidCount: 0,
        avgTurnaroundMins: 0,
        avgTurnaroundStr: '0m'
      }
    }

    let completed = 0
    let pending = 0
    let inProgress = 0
    let urgentCount = 0
    let statCount = 0
    let abnormalCount = 0
    let criticalCount = 0
    let totalRevenue = 0
    let paidCount = 0
    let unpaidCount = 0
    let totalTatMins = 0
    let tatCount = 0

    filteredDataset.forEach(l => {
      const s = (l.status || '').toLowerCase()
      const u = (l.urgency || '').toUpperCase()
      const isPaid = (l.payment_status || (l as any).paymentStatus || '').toUpperCase() === 'PAID'

      if (['completed', 'done', 'finalized'].includes(s)) completed++
      else if (['in progress', 'sample collected', 'processing', 'analyzing'].includes(s)) inProgress++
      else pending++

      if (u === 'STAT') statCount++
      else if (u === 'URGENT') urgentCount++

      const finding = getClinicalFinding(l)
      if (finding === 'Critical') criticalCount++
      else if (finding === 'Abnormal') abnormalCount++

      const fee = Number(l.total_fee || (l as any).totalFee || (l as any).fee || 35.0)
      if (isPaid) {
        paidCount++
        totalRevenue += fee
      } else {
        unpaidCount++
      }

      // Calculate TAT if created_at and completed timestamps are present
      if (l.created_at && (['completed', 'done', 'finalized'].includes(s))) {
        const start = new Date(l.created_at).getTime()
        const end = l.paid_at ? new Date(l.paid_at).getTime() : parseLabDate(l).getTime()
        const diffMins = Math.max(15, Math.round((end - start) / (1000 * 60)))
        if (diffMins > 0 && diffMins < 10000) {
          totalTatMins += diffMins
          tatCount++
        }
      }
    })

    const avgMins = tatCount > 0 ? Math.round(totalTatMins / tatCount) : 45
    const hours = Math.floor(avgMins / 60)
    const mins = avgMins % 60
    const avgTurnaroundStr = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`

    return {
      total,
      completed,
      completedRate: Math.round((completed / total) * 100),
      pending,
      pendingRate: Math.round((pending / total) * 100),
      inProgress,
      urgentCount,
      statCount,
      abnormalCount,
      abnormalRate: Math.round((abnormalCount / total) * 100),
      criticalCount,
      totalRevenue,
      paidCount,
      unpaidCount,
      avgTurnaroundMins: avgMins,
      avgTurnaroundStr
    }
  }, [filteredDataset])

  // ─── CHART A: VOLUME & THROUGHPUT OVER TIME ───────────────────────────────
  const volumeChartData = useMemo(() => {
    const map = new Map<string, { label: string; dateObj: Date; requested: number; completed: number }>()

    filteredDataset.forEach(l => {
      const d = parseLabDate(l)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      const isDone = ['completed', 'done', 'finalized'].includes((l.status || '').toLowerCase())

      if (!map.has(key)) {
        map.set(key, { label, dateObj: d, requested: 0, completed: 0 })
      }
      const item = map.get(key)!
      item.requested += 1
      if (isDone) item.completed += 1
    })

    const sorted = Array.from(map.entries())
      .sort((a, b) => a[1].dateObj.getTime() - b[1].dateObj.getTime())
      .map(entry => entry[1])

    return sorted.slice(-14) // Last 14 activity intervals
  }, [filteredDataset])

  // ─── CHART B: TEST STATUS DISTRIBUTION ────────────────────────────────────
  const statusDistributionData = useMemo(() => {
    return [
      { name: 'Completed', count: metrics.completed, color: '#10B981', bgClass: 'bg-emerald-500' },
      { name: 'In Progress', count: metrics.inProgress, color: '#0284C7', bgClass: 'bg-sky-600' },
      { name: 'Pending', count: metrics.pending, color: '#F59E0B', bgClass: 'bg-amber-500' },
      { name: 'STAT / Urgent', count: metrics.statCount + metrics.urgentCount, color: '#EF4444', bgClass: 'bg-rose-500' }
    ].filter(s => s.count > 0 || metrics.total === 0)
  }, [metrics])

  // ─── CHART C: TOP REQUESTED DIAGNOSTIC TESTS & PANELS ─────────────────────
  const topTestsData = useMemo(() => {
    const counts: Record<string, number> = {}

    filteredDataset.forEach(l => {
      const raw = l.test_names || (l as any).testNames || 'General Lab Test'
      const tokens = raw.split(/[,+&\n]/).map((s: string) => s.trim()).filter(Boolean)
      tokens.forEach((t: string) => {
        counts[t] = (counts[t] || 0) + 1
      })
    })

    const entries = Object.entries(counts).map(([name, count]) => ({
      name,
      count,
      percent: metrics.total > 0 ? Math.round((count / metrics.total) * 100) : 0,
      category: getTestCategory(name)
    }))

    entries.sort((a, b) => b.count - a.count)
    return entries.slice(0, 7)
  }, [filteredDataset, metrics.total])

  // ─── CHART D: CLINICAL RESULT FINDINGS (Normal vs Abnormal vs Critical) ───
  const clinicalFindingsData = useMemo(() => {
    const normalCount = metrics.total - metrics.abnormalCount - metrics.criticalCount
    return [
      { name: 'Normal / Non-Reactive', count: Math.max(0, normalCount), color: '#10B981', percent: metrics.total > 0 ? Math.round((Math.max(0, normalCount) / metrics.total) * 100) : 0 },
      { name: 'Abnormal Findings', count: metrics.abnormalCount, color: '#F59E0B', percent: metrics.total > 0 ? Math.round((metrics.abnormalCount / metrics.total) * 100) : 0 },
      { name: 'Critical Alerts', count: metrics.criticalCount, color: '#EF4444', percent: metrics.total > 0 ? Math.round((metrics.criticalCount / metrics.total) * 100) : 0 }
    ]
  }, [metrics])

  // ─── CHART E: TECHNICIAN WORKLOAD ─────────────────────────────────────────
  const technicianWorkloadData = useMemo(() => {
    const map = new Map<string, { name: string; total: number; completed: number; pending: number }>()

    filteredDataset.forEach(l => {
      const tech = l.performed_by || (l as any).performedBy || 'Unassigned / Central Lab'
      const isDone = ['completed', 'done', 'finalized'].includes((l.status || '').toLowerCase())

      if (!map.has(tech)) {
        map.set(tech, { name: tech, total: 0, completed: 0, pending: 0 })
      }
      const entry = map.get(tech)!
      entry.total += 1
      if (isDone) entry.completed += 1
      else entry.pending += 1
    })

    const list = Array.from(map.values()).sort((a, b) => b.total - a.total)
    return list.slice(0, 6)
  }, [filteredDataset])

  // ─── CRITICAL & ABNORMAL SURVEILLANCE LIST ────────────────────────────────
  const criticalSurveillanceList = useMemo(() => {
    return filteredDataset
      .filter(l => getClinicalFinding(l) === 'Critical' || getClinicalFinding(l) === 'Abnormal')
      .slice(0, 6)
  }, [filteredDataset])

  // ─── SORTED & PAGINATED ACTIVITY TABLE ────────────────────────────────────
  const sortedTableData = useMemo(() => {
    const list = [...filteredDataset]
    list.sort((a, b) => {
      let comparison = 0
      if (sortField === 'date') {
        comparison = parseLabDate(a).getTime() - parseLabDate(b).getTime()
      } else if (sortField === 'id') {
        comparison = (a.id || 0) - (b.id || 0)
      } else if (sortField === 'patient') {
        comparison = (a.patient_name || '').localeCompare(b.patient_name || '')
      } else if (sortField === 'status') {
        comparison = (a.status || '').localeCompare(b.status || '')
      } else if (sortField === 'urgency') {
        comparison = (a.urgency || '').localeCompare(b.urgency || '')
      } else if (sortField === 'fee') {
        comparison = (Number(a.total_fee) || 0) - (Number(b.total_fee) || 0)
      }
      return sortDirection === 'asc' ? comparison : -comparison
    })
    return list
  }, [filteredDataset, sortField, sortDirection])

  const totalTablePages = Math.ceil(sortedTableData.length / pageSize) || 1
  const paginatedTableData = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return sortedTableData.slice(start, start + pageSize)
  }, [sortedTableData, currentPage])

  const handleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortField(field)
      setSortDirection('desc')
    }
  }

  // ─── EXPORT TO EXCEL (.XLSX) ──────────────────────────────────────────────
  const handleExportToExcel = () => {
    setIsExporting(true)
    try {
      // 1. Prepare Summary Sheet Data
      const summaryRows = [
        ['NAAFIC SPECIALIST HOSPITAL'],
        ['CLINICAL PATHOLOGY & LABORATORY PERFORMANCE REPORT'],
        [`Generated: ${generatedTimestamp}`, `Reporting Period: ${reportingPeriodLabel}`],
        [],
        ['KEY PERFORMANCE INDICATORS', 'VALUE', 'PERCENTAGE / NOTES'],
        ['Total Laboratory Tests', metrics.total, '100% of Filtered Volume'],
        ['Completed Investigations', metrics.completed, `${metrics.completedRate}% Completion Rate`],
        ['Pending & In-Queue', metrics.pending, `${metrics.pendingRate}% Pending Backlog`],
        ['Active In-Progress', metrics.inProgress, 'Currently Under Analysis'],
        ['Urgent & STAT Orders', metrics.statCount + metrics.urgentCount, 'Priority Cases'],
        ['Abnormal Findings', metrics.abnormalCount, `${metrics.abnormalRate}% of Total Tests`],
        ['Critical Priority Alerts', metrics.criticalCount, 'Immediate Physician Notification'],
        ['Total Diagnostic Revenue', `$${metrics.totalRevenue.toFixed(2)}`, `${metrics.paidCount} Paid Invoices`],
        ['Average Turnaround Time', metrics.avgTurnaroundStr, 'Order to Result Dispatch'],
        []
      ]

      // 2. Prepare Detailed Test Records Sheet Data
      const recordRows = filteredDataset.map((l, idx) => {
        const d = parseLabDate(l)
        const finding = getClinicalFinding(l)
        return {
          'No': idx + 1,
          'Request ID': l.request_id || `#LAB-${l.id}`,
          'Date & Time': d.toLocaleString('en-US'),
          'Patient MRN ID': l.patient_id || (l as any).patientId || 'N/A',
          'Patient Full Name': l.patient_name || (l as any).patientName || 'N/A',
          'Diagnostic Tests': l.test_names || (l as any).testNames || 'N/A',
          'Category': getTestCategory(l.test_names || (l as any).testNames),
          'Ordering Physician': l.doctor_name || (l as any).doctorName || 'Attending Doctor',
          'Laboratory Technologist': l.performed_by || (l as any).performedBy || 'Central Lab Staff',
          'Priority / Urgency': l.urgency || 'Normal',
          'Test Status': l.status || 'Pending',
          'Clinical Finding': finding,
          'Payment Status': l.payment_status || (l as any).paymentStatus || 'PENDING',
          'Fee Amount ($)': (Number(l.total_fee) || 35.0).toFixed(2),
          'Pathology Summary': l.results_summary || 'Pending investigation.'
        }
      })

      // 3. Construct Workbook
      const wb = XLSX.utils.book_new()
      const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows)
      const wsRecords = XLSX.utils.json_to_sheet(recordRows)

      // Set column widths
      wsRecords['!cols'] = [
        { wch: 5 },
        { wch: 14 },
        { wch: 22 },
        { wch: 16 },
        { wch: 24 },
        { wch: 30 },
        { wch: 16 },
        { wch: 22 },
        { wch: 22 },
        { wch: 14 },
        { wch: 14 },
        { wch: 16 },
        { wch: 14 },
        { wch: 12 },
        { wch: 45 }
      ]

      XLSX.utils.book_append_sheet(wb, wsSummary, 'Executive Summary')
      XLSX.utils.book_append_sheet(wb, wsRecords, 'Laboratory Activity Data')

      const filename = `Laboratory_Report_${new Date().toISOString().slice(0, 10)}.xlsx`
      XLSX.writeFile(wb, filename)
    } catch (err) {
      console.error('Export Error:', err)
      alert('Error generating Excel report. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  // ─── PRINT HANDLER ────────────────────────────────────────────────────────
  const handlePrintReport = () => {
    window.print()
  }

  // ─── COPY EXECUTIVE SUMMARY TO CLIPBOARD ──────────────────────────────────
  const handleCopySummary = async () => {
    const summaryText = `*NAAFIC SPECIALIST HOSPITAL — LABORATORY REPORT*
Period: ${reportingPeriodLabel}
Generated: ${generatedTimestamp}

Total Tests: ${metrics.total}
Completed: ${metrics.completed} (${metrics.completedRate}%)
Pending / In-Progress: ${metrics.pending + metrics.inProgress}
Urgent & STAT: ${metrics.statCount + metrics.urgentCount}
Abnormal Results: ${metrics.abnormalCount} (${metrics.abnormalRate}%)
Critical Alerts: ${metrics.criticalCount}
Diagnostic Revenue: $${metrics.totalRevenue.toFixed(2)}
Average TAT: ${metrics.avgTurnaroundStr}
`
    try {
      await navigator.clipboard.writeText(summaryText)
      alert('Executive laboratory report summary copied to clipboard!')
    } catch (e) {
      console.warn('Clipboard write failed', e)
    }
  }

  return (
    <div className="w-full max-w-full overflow-hidden space-y-6 lg:space-y-8 font-sans print:p-0 print:m-0 print:space-y-4">
      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 1. PROFESSIONAL REPORT HEADER WITH HOSPITAL BRAND GRADIENT         */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <section className="bg-gradient-to-r from-[#0a192f] via-[#0f2d59] to-[#1e40af] rounded-3xl p-5 sm:p-7 shadow-lg text-white relative overflow-hidden print:bg-white print:text-slate-900 print:border-none print:shadow-none print:p-0">
        {/* Ambient Glow */}
        <div className="absolute -right-16 -top-16 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute right-1/3 -bottom-16 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 relative z-10">
          {/* Hospital Brand & Title */}
          <div className="flex items-start gap-4">
            <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-white/10 border border-white/20 backdrop-blur-md text-cyan-300 flex items-center justify-center shrink-0 shadow-inner">
              <FlaskConical className="w-6 h-6 sm:w-7 sm:h-7 text-cyan-300" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-cyan-400/20 text-cyan-200 border border-cyan-300/30 print:bg-blue-50 print:text-blue-800">
                  Clinical Diagnostics & Pathology
                </span>
                <span className="text-[11px] font-bold text-sky-200/80 print:text-slate-500">
                  NAAFIC SPECIALIST HOSPITAL
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-white print:text-slate-900 tracking-tight">
                Laboratory Performance & Analytical Report
              </h1>
              <p className="text-xs text-sky-200/90 print:text-slate-500 font-medium flex items-center gap-2 flex-wrap">
                <span>Reporting Period: <strong className="text-white print:text-slate-800 font-bold">{reportingPeriodLabel}</strong></span>
                <span className="text-sky-300/50 print:text-slate-300">•</span>
                <span>Generated: <strong className="text-sky-100 print:text-slate-700">{generatedTimestamp}</strong></span>
              </p>
            </div>
          </div>

          {/* Action Buttons: Responsive Grid on Mobile, Flex on Desktop */}
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 w-full md:w-auto print:hidden">
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                title="Refresh latest laboratory records"
                className="col-span-1 sm:col-auto px-3.5 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-sky-100 border border-white/15 backdrop-blur-md transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-2 text-xs font-bold"
              >
                <RefreshCw className="w-4 h-4 text-cyan-300" />
                <span className="sm:hidden">Sync</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopySummary}
              title="Copy executive summary to clipboard"
              className="col-span-1 sm:col-auto px-3.5 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-sky-100 border border-white/15 backdrop-blur-md transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-2 text-xs font-bold"
            >
              <Share2 className="w-4 h-4 text-cyan-300" />
              <span className="sm:hidden">Share</span>
            </button>

            <button
              type="button"
              onClick={handleExportToExcel}
              disabled={isExporting}
              className="col-span-1 sm:col-auto px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50 border border-emerald-400/30"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-100" />
              <span>{isExporting ? 'Exporting...' : 'Export Excel'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrintReport}
              className="col-span-1 sm:col-auto px-4 py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 text-white font-extrabold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 border border-white/25 backdrop-blur-md"
            >
              <Printer className="w-4 h-4 text-cyan-300" />
              <span>Print Report</span>
            </button>
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 2. DYNAMIC REPORT FILTERS BAR                                      */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <section className="bg-white rounded-3xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4 print:hidden">
        {/* Top Row: Date Presets & Live Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Date Range Pill Buttons with Zero Overflow */}
          <div className="flex items-center gap-1.5 p-1.5 bg-slate-100/90 rounded-2xl border border-slate-200/80 overflow-x-auto max-w-full scrollbar-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            {(['TODAY', 'WEEK', 'MONTH', 'QUARTER', 'ALL', 'CUSTOM'] as DateRangeFilter[]).map(range => (
              <button
                key={range}
                type="button"
                onClick={() => {
                  setDateRange(range)
                  setCurrentPage(1)
                }}
                className={`px-3.5 py-1.5 rounded-xl font-extrabold text-xs transition-all shrink-0 cursor-pointer ${
                  dateRange === range
                    ? 'bg-gradient-to-r from-[#0a192f] via-[#0f2d59] to-[#1e40af] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                {range === 'TODAY' && 'Today'}
                {range === 'WEEK' && 'This Week'}
                {range === 'MONTH' && 'This Month'}
                {range === 'QUARTER' && 'Last 90 Days'}
                {range === 'ALL' && 'All Time'}
                {range === 'CUSTOM' && 'Custom Date'}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              placeholder="Search patient name, MRN ID, test, or doctor..."
              className="w-full pl-9 pr-4 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-800 font-semibold placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-blue-500/30 transition-all"
            />
          </div>
        </div>

        {/* Custom Date Pickers (Shown if CUSTOM selected) */}
        {dateRange === 'CUSTOM' && (
          <div className="p-3 bg-blue-50/60 rounded-2xl border border-blue-200 flex flex-wrap items-center gap-3 text-xs">
            <span className="font-extrabold text-blue-900">Custom Date Range:</span>
            <div className="flex items-center gap-2">
              <label className="text-slate-600 font-bold">Start:</label>
              <input
                type="date"
                value={customStartDate}
                max={customEndDate || undefined}
                onChange={e => {
                  const val = e.target.value
                  setCustomStartDate(val)
                  if (customEndDate && val && val > customEndDate) {
                    setCustomEndDate(val)
                  }
                  setCurrentPage(1)
                }}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-slate-600 font-bold">End:</label>
              <input
                type="date"
                value={customEndDate}
                min={customStartDate || undefined}
                onChange={e => {
                  const val = e.target.value
                  if (customStartDate && val && val < customStartDate) {
                    setCustomEndDate(customStartDate)
                  } else {
                    setCustomEndDate(val)
                  }
                  setCurrentPage(1)
                }}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        )}

        {/* Bottom Multi-Parameter Dropdowns Row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2 border-t border-slate-100 text-xs">
          {/* Category */}
          <div>
            <label className="text-[10.5px] font-black text-slate-500 uppercase tracking-wider block mb-1">
              Category
            </label>
            <select
              value={categoryFilter}
              onChange={e => {
                setCategoryFilter(e.target.value as TestCategoryFilter)
                setCurrentPage(1)
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="ALL">All Categories</option>
              <option value="Hematology">Hematology (CBC)</option>
              <option value="Biochemistry">Biochemistry &amp; LFT</option>
              <option value="Serology">Serology &amp; Infectious</option>
              <option value="Urinalysis">Urinalysis</option>
              <option value="Microbiology">Microbiology</option>
              <option value="Parasitology">Parasitology</option>
              <option value="Immunology">Immunology</option>
              <option value="Other">Other Panels</option>
            </select>
          </div>

          {/* Status */}
          <div>
            <label className="text-[10.5px] font-black text-slate-500 uppercase tracking-wider block mb-1">
              Test Status
            </label>
            <select
              value={statusFilter}
              onChange={e => {
                setStatusFilter(e.target.value as StatusFilter)
                setCurrentPage(1)
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="ALL">All Statuses</option>
              <option value="Pending">Pending Processing</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
            </select>
          </div>

          {/* Urgency */}
          <div>
            <label className="text-[10.5px] font-black text-slate-500 uppercase tracking-wider block mb-1">
              Urgency Level
            </label>
            <select
              value={urgencyFilter}
              onChange={e => {
                setUrgencyFilter(e.target.value as UrgencyFilter)
                setCurrentPage(1)
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="ALL">All Urgencies</option>
              <option value="Normal">Routine (Normal)</option>
              <option value="Urgent">Urgent</option>
              <option value="STAT">STAT / Emergency</option>
            </select>
          </div>

          {/* Clinical Finding */}
          <div>
            <label className="text-[10.5px] font-black text-slate-500 uppercase tracking-wider block mb-1">
              Clinical Findings
            </label>
            <select
              value={findingFilter}
              onChange={e => {
                setFindingFilter(e.target.value as FindingFilter)
                setCurrentPage(1)
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="ALL">All Results</option>
              <option value="Normal">Normal Findings</option>
              <option value="Abnormal">Abnormal Results</option>
              <option value="Critical">Critical Alerts</option>
            </select>
          </div>

          {/* Technician */}
          <div>
            <label className="text-[10.5px] font-black text-slate-500 uppercase tracking-wider block mb-1">
              Technician
            </label>
            <select
              value={selectedTechnician}
              onChange={e => {
                setSelectedTechnician(e.target.value)
                setCurrentPage(1)
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="ALL">All Technicians</option>
              {techniciansList.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          {/* Ordering Doctor */}
          <div>
            <label className="text-[10.5px] font-black text-slate-500 uppercase tracking-wider block mb-1">
              Ordering Doctor
            </label>
            <select
              value={selectedDoctor}
              onChange={e => {
                setSelectedDoctor(e.target.value)
                setCurrentPage(1)
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="ALL">All Doctors</option>
              {orderingDoctorsList.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 3. EXECUTIVE SUMMARY KPI CARDS (2 LOGO BRAND GRADIENTS)            */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        {/* Card 1: Total Tests (Gradient 1: Royal Navy) */}
        <div className="bg-gradient-to-br from-[#0a192f] via-[#0f2d59] to-[#1e40af] text-white rounded-3xl p-4 sm:p-5 border border-cyan-500/25 shadow-md space-y-1.5 relative overflow-hidden transition-all hover:scale-[1.02]">
          <div className="flex items-center justify-between text-cyan-200">
            <span className="text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider">Total Tests</span>
            <div className="p-1.5 rounded-xl bg-white/10 border border-white/15">
              <FlaskConical className="w-3.5 h-3.5 text-cyan-300" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">{metrics.total}</div>
          <div className="text-[11px] text-sky-200/80 font-medium truncate">Filtered lab orders</div>
        </div>

        {/* Card 2: Completed Tests (Gradient 2: Ocean Teal / Cyan) */}
        <div className="bg-gradient-to-br from-[#062c43] via-[#054569] to-[#0284c7] text-white rounded-3xl p-4 sm:p-5 border border-cyan-400/30 shadow-md space-y-1.5 relative overflow-hidden transition-all hover:scale-[1.02]">
          <div className="flex items-center justify-between text-cyan-100">
            <span className="text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider">Completed</span>
            <div className="p-1.5 rounded-xl bg-white/10 border border-white/15">
              <CheckCircle2 className="w-3.5 h-3.5 text-cyan-200" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">{metrics.completed}</div>
          <div className="text-[11px] text-cyan-100/90 font-bold truncate">{metrics.completedRate}% completion rate</div>
        </div>

        {/* Card 3: Pending & In Progress (Gradient 1: Royal Navy) */}
        <div className="bg-gradient-to-br from-[#0a192f] via-[#0f2d59] to-[#1e40af] text-white rounded-3xl p-4 sm:p-5 border border-cyan-500/25 shadow-md space-y-1.5 relative overflow-hidden transition-all hover:scale-[1.02]">
          <div className="flex items-center justify-between text-amber-300">
            <span className="text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider text-cyan-200">Pending / Queue</span>
            <div className="p-1.5 rounded-xl bg-amber-400/20 border border-amber-300/30">
              <Clock className="w-3.5 h-3.5 text-amber-300" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">{metrics.pending + metrics.inProgress}</div>
          <div className="text-[11px] text-amber-200/90 font-bold truncate">{metrics.inProgress} in analysis • {metrics.pending} queue</div>
        </div>

        {/* Card 4: Urgent & STAT (Gradient 2: Ocean Teal / Cyan) */}
        <div className="bg-gradient-to-br from-[#062c43] via-[#054569] to-[#0284c7] text-white rounded-3xl p-4 sm:p-5 border border-cyan-400/30 shadow-md space-y-1.5 relative overflow-hidden transition-all hover:scale-[1.02]">
          <div className="flex items-center justify-between text-rose-300">
            <span className="text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider text-cyan-100">Urgent &amp; STAT</span>
            <div className="p-1.5 rounded-xl bg-rose-400/20 border border-rose-300/30">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-300" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">{metrics.statCount + metrics.urgentCount}</div>
          <div className="text-[11px] text-rose-200/90 font-bold truncate">{metrics.statCount} emergency STAT cases</div>
        </div>

        {/* Card 5: Abnormal & Critical (Gradient 1: Royal Navy) */}
        <div className="bg-gradient-to-br from-[#0a192f] via-[#0f2d59] to-[#1e40af] text-white rounded-3xl p-4 sm:p-5 border border-cyan-500/25 shadow-md space-y-1.5 relative overflow-hidden transition-all hover:scale-[1.02]">
          <div className="flex items-center justify-between text-cyan-200">
            <span className="text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider">Abnormal / Alert</span>
            <div className="p-1.5 rounded-xl bg-purple-400/20 border border-purple-300/30">
              <AlertOctagon className="w-3.5 h-3.5 text-purple-300" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">{metrics.abnormalCount}</div>
          <div className="text-[11px] text-purple-200/90 font-bold truncate">{metrics.criticalCount} critical alerts</div>
        </div>

        {/* Card 6: Turnaround Time & Revenue (Gradient 2: Ocean Teal / Cyan) */}
        <div className="bg-gradient-to-br from-[#062c43] via-[#054569] to-[#0284c7] text-white rounded-3xl p-4 sm:p-5 border border-cyan-400/30 shadow-md space-y-1.5 relative overflow-hidden transition-all hover:scale-[1.02]">
          <div className="flex items-center justify-between text-emerald-300">
            <span className="text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider text-cyan-100">TAT &amp; Revenue</span>
            <div className="p-1.5 rounded-xl bg-emerald-400/20 border border-emerald-300/30">
              <Activity className="w-3.5 h-3.5 text-emerald-300" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">{metrics.avgTurnaroundStr}</div>
          <div className="text-[11px] text-emerald-200/90 font-bold truncate">${metrics.totalRevenue.toFixed(2)} revenue</div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 4. VISUAL CHARTS SECTION                                           */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* CHART A: Laboratory Test Volume Over Time (Line / Area SVG) */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="space-y-0.5">
              <h2 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-blue-600" />
                <span>Laboratory Volume &amp; Daily Throughput</span>
              </h2>
              <p className="text-xs text-slate-500">
                Number of diagnostic test orders requested vs completed by date
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-bold">
              <div className="flex items-center gap-1.5 text-blue-700">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span>
                <span>Requested</span>
              </div>
              <div className="flex items-center gap-1.5 text-emerald-700">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                <span>Completed</span>
              </div>
            </div>
          </div>

          {/* SVG Line / Bar Graphic */}
          {volumeChartData.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-xs font-medium">
              No test activity recorded for the selected period.
            </div>
          ) : (
            <div className="h-64 flex items-end gap-2 pt-6 pb-2 px-2 overflow-x-auto scrollbar-thin">
              {(() => {
                const maxVal = Math.max(...volumeChartData.map(v => Math.max(v.requested, v.completed)), 5)
                return volumeChartData.map((item, idx) => {
                  const reqHeight = Math.max(8, Math.round((item.requested / maxVal) * 180))
                  const compHeight = Math.max(6, Math.round((item.completed / maxVal) * 180))
                  return (
                    <div key={idx} className="flex-1 min-w-[36px] flex flex-col items-center gap-2 group">
                      <div className="w-full flex items-end justify-center gap-1 h-48">
                        {/* Requested Bar */}
                        <div
                          style={{ height: `${reqHeight}px` }}
                          title={`Requested: ${item.requested}`}
                          className="w-3 sm:w-4 rounded-t-md bg-gradient-to-t from-blue-700 to-blue-500 hover:brightness-110 transition-all cursor-pointer relative"
                        />
                        {/* Completed Bar */}
                        <div
                          style={{ height: `${compHeight}px` }}
                          title={`Completed: ${item.completed}`}
                          className="w-3 sm:w-4 rounded-t-md bg-gradient-to-t from-emerald-600 to-emerald-400 hover:brightness-110 transition-all cursor-pointer relative"
                        />
                      </div>
                      <span className="text-[10px] font-extrabold text-slate-500 truncate w-full text-center">
                        {item.label}
                      </span>
                    </div>
                  )
                })
              })()}
            </div>
          )}
        </div>

        {/* CHART B: Test Status Distribution (Donut / Progress List) */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <PieChartIcon className="w-4 h-4 text-emerald-600" />
              <span>Test Status Distribution</span>
            </h2>
            <p className="text-xs text-slate-500">Proportion of workflow states</p>
          </div>

          <div className="space-y-3.5 pt-2">
            {statusDistributionData.map(st => {
              const pct = metrics.total > 0 ? Math.round((st.count / metrics.total) * 100) : 0
              return (
                <div key={st.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-700">{st.name}</span>
                    <span className="text-slate-900 font-extrabold">{st.count} ({pct}%)</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${pct}%`, backgroundColor: st.color }}
                      className="h-full rounded-full transition-all duration-500"
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 mt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 font-bold">Overall Operational Yield:</span>
              <span className="text-emerald-700 font-black">{metrics.completedRate}% Completed</span>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 5. DIAGNOSTIC PANELS, CLINICAL FINDINGS & TECHNICIAN WORKLOAD      */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* CHART C: Top Diagnostic Tests & Panels */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <Layers className="w-4 h-4 text-purple-600" />
              <span>Top Diagnostic Tests Ordered</span>
            </h2>
            <p className="text-xs text-slate-500">Most frequent clinical investigations</p>
          </div>

          {topTestsData.length === 0 ? (
            <div className="py-8 text-center text-slate-400 text-xs font-medium">No tests found.</div>
          ) : (
            <div className="space-y-3">
              {topTestsData.map((t, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-black flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="font-bold text-slate-800 truncate">{t.name}</span>
                    </div>
                    <span className="font-extrabold text-slate-900 shrink-0 ml-2">{t.count} orders</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${t.percent}%` }}
                      className="h-full bg-gradient-to-r from-purple-500 to-indigo-600 rounded-full"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* CHART D: Clinical Result Findings (Normal vs Abnormal vs Critical) */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Clinical Finding Surveillance</span>
            </h2>
            <p className="text-xs text-slate-500">Normal vs abnormal diagnostic outcomes</p>
          </div>

          <div className="space-y-3.5 pt-2">
            {clinicalFindingsData.map((f, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-700">{f.name}</span>
                  <span className="text-slate-900 font-extrabold">{f.count} ({f.percent}%)</span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    style={{ width: `${f.percent}%`, backgroundColor: f.color }}
                    className="h-full rounded-full transition-all duration-500"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="p-3.5 bg-rose-50/60 rounded-2xl border border-rose-200 mt-4 flex items-center justify-between text-xs">
            <span className="text-rose-900 font-bold">Critical Alert Rate:</span>
            <span className="text-rose-700 font-black">
              {metrics.total > 0 ? ((metrics.criticalCount / metrics.total) * 100).toFixed(1) : 0}%
            </span>
          </div>
        </div>

        {/* CHART E: Technician Workload Activity */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-blue-600" />
              <span>Technologist Workload Breakdown</span>
            </h2>
            <p className="text-xs text-slate-500">Tests performed per laboratory staff</p>
          </div>

          {technicianWorkloadData.length === 0 ? (
            <div className="py-8 text-center text-slate-400 text-xs font-medium">No technician assigned.</div>
          ) : (
            <div className="space-y-3">
              {technicianWorkloadData.map((tech, idx) => (
                <div key={idx} className="p-2.5 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-900 truncate">{tech.name}</span>
                    <span className="text-blue-700 font-extrabold">{tech.total} tests</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="text-emerald-700 font-semibold">{tech.completed} completed</span>
                    <span className="text-amber-700 font-semibold">{tech.pending} pending</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 6. CRITICAL & ABNORMAL SURVEILLANCE PANEL                          */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {criticalSurveillanceList.length > 0 && (
        <section className="bg-white rounded-3xl border border-rose-200 shadow-xs p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-rose-100 pb-3">
            <div className="space-y-0.5">
              <h2 className="text-sm font-extrabold text-rose-900 tracking-tight flex items-center gap-2">
                <AlertOctagon className="w-4 h-4 text-rose-600 animate-pulse" />
                <span>Critical &amp; Abnormal Findings Requiring Immediate Attention</span>
              </h2>
              <p className="text-xs text-rose-700/80">
                Patients with flagged laboratory values outside normal reference thresholds
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-rose-100 text-rose-800 border border-rose-300">
              {criticalSurveillanceList.length} Flagged Cases
            </span>
          </div>

          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-left text-xs min-w-[700px]">
              <thead className="bg-rose-50/50 text-rose-950 font-extrabold border-b border-rose-200">
                <tr>
                  <th className="py-2.5 px-3">Request ID</th>
                  <th className="py-2.5 px-3">Patient</th>
                  <th className="py-2.5 px-3">Diagnostic Test</th>
                  <th className="py-2.5 px-3">Ordering Doctor</th>
                  <th className="py-2.5 px-3">Result Flag</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rose-100">
                {criticalSurveillanceList.map((l, idx) => {
                  const finding = getClinicalFinding(l)
                  return (
                    <tr key={idx} className="hover:bg-rose-50/30 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-800">
                        {l.request_id || `#LAB-${l.id}`}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        {l.patient_name || (l as any).patientName}
                        <span className="block text-[10px] text-slate-500 font-mono font-normal">
                          {l.patient_id || (l as any).patientId}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">
                        {l.test_names || (l as any).testNames}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {l.doctor_name || (l as any).doctorName || 'Staff Physician'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-black uppercase tracking-wider ${
                          finding === 'Critical'
                            ? 'bg-rose-600 text-white shadow-xs animate-pulse'
                            : 'bg-amber-100 text-amber-900 border border-amber-300'
                        }`}>
                          {finding}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => setPreviewLab(l)}
                          className="px-3 py-1 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-bold border border-slate-200 transition-all cursor-pointer inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 7. DETAILED ACTIVITY DATA TABLE                                    */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <section className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="space-y-0.5">
            <h2 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" />
              <span>Detailed Laboratory Activity Ledger</span>
            </h2>
            <p className="text-xs text-slate-500">
              Complete audit ledger of diagnostic requests ({filteredDataset.length} matching orders)
            </p>
          </div>

          <div className="text-xs text-slate-500 font-bold">
            Showing {paginatedTableData.length} of {filteredDataset.length} orders
          </div>
        </div>

        {/* Responsive Table Container */}
        <div className="overflow-x-auto scrollbar-thin rounded-2xl border border-slate-200">
          <table className="w-full text-left text-xs min-w-[850px]">
            <thead className="bg-slate-50 text-slate-700 font-extrabold border-b border-slate-200">
              <tr>
                <th
                  onClick={() => handleSort('id')}
                  className="py-3 px-3.5 cursor-pointer hover:bg-slate-100 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Request ID</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort('date')}
                  className="py-3 px-3.5 cursor-pointer hover:bg-slate-100 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Date &amp; Time</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort('patient')}
                  className="py-3 px-3.5 cursor-pointer hover:bg-slate-100 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Patient Info</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-3 px-3.5">Diagnostic Tests</th>
                <th className="py-3 px-3.5">Doctor</th>
                <th className="py-3 px-3.5">Technician</th>
                <th
                  onClick={() => handleSort('urgency')}
                  className="py-3 px-3.5 cursor-pointer hover:bg-slate-100 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Urgency</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort('status')}
                  className="py-3 px-3.5 cursor-pointer hover:bg-slate-100 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Status</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-3 px-3.5">Finding</th>
                <th
                  onClick={() => handleSort('fee')}
                  className="py-3 px-3.5 cursor-pointer hover:bg-slate-100 transition-colors text-right"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Fee ($)</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-3 px-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedTableData.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400 text-xs font-medium">
                    No laboratory orders match your filter criteria.
                  </td>
                </tr>
              ) : (
                paginatedTableData.map(l => {
                  const d = parseLabDate(l)
                  const finding = getClinicalFinding(l)
                  const isDone = ['completed', 'done', 'finalized'].includes((l.status || '').toLowerCase())
                  const isPaid = (l.payment_status || (l as any).paymentStatus || '').toUpperCase() === 'PAID'

                  return (
                    <tr key={l.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3.5 font-mono font-black text-blue-900">
                        {l.request_id || `#LAB-${l.id}`}
                      </td>
                      <td className="py-3 px-3.5 text-slate-600 font-medium">
                        {d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        <span className="block text-[10px] text-slate-400">
                          {d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 font-bold text-slate-900">
                        {l.patient_name || (l as any).patientName}
                        <span className="block text-[10px] text-slate-400 font-mono font-normal">
                          {l.patient_id || (l as any).patientId}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 font-semibold text-slate-800 max-w-[200px] truncate">
                        {l.test_names || (l as any).testNames}
                      </td>
                      <td className="py-3 px-3.5 text-slate-600">
                        {l.doctor_name || (l as any).doctorName || 'Staff Physician'}
                      </td>
                      <td className="py-3 px-3.5 text-slate-600">
                        {l.performed_by || (l as any).performedBy || 'Central Lab'}
                      </td>
                      <td className="py-3 px-3.5">
                        <span className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                          (l.urgency || '').toUpperCase() === 'STAT'
                            ? 'bg-rose-600 text-white animate-pulse'
                            : (l.urgency || '').toUpperCase() === 'URGENT'
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : 'bg-slate-100 text-slate-700'
                        }`}>
                          {l.urgency || 'Normal'}
                        </span>
                      </td>
                      <td className="py-3 px-3.5">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                          isDone
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : (l.status || '').toLowerCase().includes('progress')
                            ? 'bg-sky-100 text-sky-800 border border-sky-200'
                            : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}>
                          {l.status || 'Pending'}
                        </span>
                      </td>
                      <td className="py-3 px-3.5">
                        <span className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          finding === 'Critical'
                            ? 'bg-rose-100 text-rose-800 border border-rose-300'
                            : finding === 'Abnormal'
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-slate-100 text-slate-700'
                        }`}>
                          {finding}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono font-extrabold text-slate-900">
                        ${(Number(l.total_fee) || 35.0).toFixed(2)}
                        <span className={`block text-[9.5px] font-bold ${isPaid ? 'text-emerald-600' : 'text-amber-600'}`}>
                          {isPaid ? 'Paid' : 'Unpaid'}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setPreviewLab(l)}
                          className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-all cursor-pointer inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5 text-slate-500" />
                          <span>Details</span>
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Pagination Bar */}
        {totalTablePages > 1 && (
          <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
            <span className="text-slate-500 font-medium">
              Page <strong className="text-slate-800">{currentPage}</strong> of <strong className="text-slate-800">{totalTablePages}</strong>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                className="p-1.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={currentPage === totalTablePages}
                onClick={() => setCurrentPage(prev => Math.min(totalTablePages, prev + 1))}
                className="p-1.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 8. REPORT FOOTER                                                   */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <footer className="pt-4 border-t border-slate-200 text-slate-500 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <span>Clinical Pathology Laboratory • NAAFIC SPECIALIST HOSPITAL HMS</span>
        </div>
        <div className="flex items-center gap-3">
          <span>Confidential Clinical Record</span>
          <span>•</span>
          <span>Approved for Diagnostic Review</span>
        </div>
      </footer>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 9. QUICK PREVIEW MODAL (Details & Full Pathology View)             */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {previewLab && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-xl w-full p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-black text-slate-900">
                  Laboratory Investigation Order
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewLab(null)}
                className="text-slate-400 hover:text-slate-700 p-1 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                <div>
                  <span className="text-slate-400 text-[10px] font-black uppercase block">Patient</span>
                  <span className="font-extrabold text-slate-900 text-sm">
                    {previewLab.patient_name || (previewLab as any).patientName}
                  </span>
                  <span className="text-slate-500 block font-mono">
                    {previewLab.patient_id || (previewLab as any).patientId}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px] font-black uppercase block">Ordering Doctor</span>
                  <span className="font-extrabold text-slate-800">
                    {previewLab.doctor_name || (previewLab as any).doctorName || 'Staff Physician'}
                  </span>
                  <span className="text-slate-500 block">
                    {previewLab.requested_date || (previewLab as any).requestedDate}
                  </span>
                </div>
              </div>

              <div>
                <span className="text-slate-400 text-[10px] font-black uppercase block mb-1">Diagnostic Tests</span>
                <div className="p-3 bg-white rounded-2xl border border-slate-200 font-bold text-slate-800">
                  {previewLab.test_names || (previewLab as any).testNames}
                </div>
              </div>

              <div>
                <span className="text-slate-400 text-[10px] font-black uppercase block mb-1">Pathology Findings &amp; Summary</span>
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-slate-700 whitespace-pre-wrap font-mono leading-relaxed max-h-48 overflow-y-auto">
                  {previewLab.results_summary || 'No diagnostic result summary has been recorded yet.'}
                </div>
              </div>

              {previewLab.notes && (
                <div>
                  <span className="text-slate-400 text-[10px] font-black uppercase block mb-1">Doctor / Lab Notes</span>
                  <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 font-medium">
                    {previewLab.notes}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPreviewLab(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Close
              </button>
              {onOpenLabOrder && (
                <button
                  type="button"
                  onClick={() => {
                    const lab = previewLab
                    setPreviewLab(null)
                    onOpenLabOrder(lab, true)
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0a192f] via-[#0f2d59] to-[#1e40af] text-white font-extrabold text-xs shadow-md cursor-pointer"
                >
                  Full LIS Report
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
