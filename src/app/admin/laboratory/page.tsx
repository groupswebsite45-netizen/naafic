'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect, useCallback, useMemo, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import labService from '@/services/labService'
import userService from '@/services/userService'
import { useAdminSidebar } from '@/lib/adminSidebarContext'
import AdminViewOnlyBanner from '@/components/AdminViewOnlyBanner'
import AdminHeader from '@/components/AdminHeader'
import { adminCache } from '@/lib/adminCache'
import { useRealtimeSync, HMS_EVENTS } from '@/lib/realtimeSync'
import { Droplets, Bug, Shield, Dna, FlaskConical, TestTube, Microscope, ClipboardList, Check, X, Search, Copy, Eye, LucideIcon } from 'lucide-react'

interface LabStaffItem {
  id: number
  staff_id: string
  name: string
  email: string
  phone: string
  specialty: string
  shift: string
  status: 'Active' | 'Inactive'
  processed_today: number
  avatar_url?: string
}

// Category metadata for organizing diagnostic pathology tests
const CATEGORY_DEFINITIONS: {
  key: string
  label: string
  Icon: LucideIcon
  colorBadge: string
  cardBorder: string
  cardBg: string
  chipBorder: string
  matchKeywords: string[]
}[] = [
  {
    key: 'hematology',
    label: 'Hematology & Blood Studies',
    Icon: Droplets,
    colorBadge: 'bg-rose-100 text-rose-800 border-rose-200',
    cardBorder: 'border-rose-200',
    cardBg: 'bg-rose-50/50',
    chipBorder: 'border-rose-200 hover:border-rose-400',
    matchKeywords: ['cbc', 'full blood count', 'esr', 'hb', 'hemoglobin', 'haemoglobin', 'blood group', 'rh factor', 'platelet', 'wbc', 'rbc', 'pbf', 'reticulocyte']
  },
  {
    key: 'serology',
    label: 'Infectious Diseases & Serology',
    Icon: Bug,
    colorBadge: 'bg-amber-100 text-amber-800 border-amber-200',
    cardBorder: 'border-amber-200',
    cardBg: 'bg-amber-50/50',
    chipBorder: 'border-amber-200 hover:border-amber-400',
    matchKeywords: ['hbsag', 'hepatitis', 'anti-hcv', 'hcv', 'hiv', 'syphilis', 'vdrl', 'rpr', 'malaria test', 'malaria', 'toxoplasma', 'brucella', 'h.pylori', 'hpylori', 'widal', 'typhoid', 'dengue', 'tuberculosis', 'tb']
  },
  {
    key: 'immunology',
    label: 'Inflammation & Immunology',
    Icon: Shield,
    colorBadge: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    cardBorder: 'border-indigo-200',
    cardBg: 'bg-indigo-50/50',
    chipBorder: 'border-indigo-200 hover:border-indigo-400',
    matchKeywords: ['crp', 'c-reactive', 'rf', 'rheumatoid factor', 'aso', 'ana', 'anti-nuclear', 'ferritin', 'procalcitonin']
  },
  {
    key: 'endocrinology',
    label: 'Hormones & Endocrinology',
    Icon: Dna,
    colorBadge: 'bg-purple-100 text-purple-800 border-purple-200',
    cardBorder: 'border-purple-200',
    cardBg: 'bg-purple-50/50',
    chipBorder: 'border-purple-200 hover:border-purple-400',
    matchKeywords: ['tsh', 'ft4', 'ft3', 't3', 't4', 'thyroid', 'fsh', 'lh', 'prolactin', 'estradiol', 'e2', 'progesterone', 'testosterone', 'vitamin d', 'vit d', 'b12', 'hba1c', 'cortisol', 'psa']
  },
  {
    key: 'biochemistry',
    label: 'Biochemistry, Electrolytes & Organ Panels',
    Icon: FlaskConical,
    colorBadge: 'bg-sky-100 text-sky-800 border-sky-200',
    cardBorder: 'border-sky-200',
    cardBg: 'bg-sky-50/50',
    chipBorder: 'border-sky-200 hover:border-sky-400',
    matchKeywords: ['rbs', 'random blood sugar', 'fbs', 'fasting blood sugar', 'glucose', 'creatinine', 'uric acid', 'urea', 'bun', 'sodium', 'na', 'potassium', 'k', 'calcium', 'ca', 'magnesium', 'mg', 'chloride', 'lft', 'liver function', 'ast', 'sgot', 'alt', 'sgpt', 'alp', 'bilirubin', 'albumin', 'total protein', 'lipid profile', 'cholesterol', 'triglycerides', 'hdl', 'ldl', 'amylase', 'lipase']
  },
  {
    key: 'urinalysis',
    label: 'Urinalysis & Renal Fluid',
    Icon: TestTube,
    colorBadge: 'bg-yellow-100 text-yellow-800 border-yellow-200',
    cardBorder: 'border-yellow-200',
    cardBg: 'bg-yellow-50/50',
    chipBorder: 'border-yellow-200 hover:border-yellow-400',
    matchKeywords: ['urinalysis', 'urine', 'urine r/e', 'urine re', 'urine routine', 'urine microscopy', 'urine pregnancy', 'upt', 'microalbuminuria']
  },
  {
    key: 'stool',
    label: 'Stool & Parasitology',
    Icon: Microscope,
    colorBadge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    cardBorder: 'border-emerald-200',
    cardBg: 'bg-emerald-50/50',
    chipBorder: 'border-emerald-200 hover:border-emerald-400',
    matchKeywords: ['stool', 'stool r/e', 'stool re', 'stool routine', 'stool occult', 'fecal occult', 'ova', 'parasite']
  },
  {
    key: 'other',
    label: 'General & Specialized Tests',
    Icon: ClipboardList,
    colorBadge: 'bg-slate-100 text-slate-800 border-slate-200',
    cardBorder: 'border-slate-200',
    cardBg: 'bg-slate-50/50',
    chipBorder: 'border-slate-200 hover:border-slate-400',
    matchKeywords: []
  }
]

function parseTestNames(testString?: string): string[] {
  if (!testString) return []
  return testString
    .split(',')
    .map(t => t.trim())
    .filter(Boolean)
}

function getTestCategory(test: string) {
  const normalized = ` ${test.toLowerCase().replace(/[^a-z0-9]/g, ' ')} `
  for (const cat of CATEGORY_DEFINITIONS) {
    if (cat.key === 'other') continue
    for (const kw of cat.matchKeywords) {
      const kwNorm = kw.toLowerCase().replace(/[^a-z0-9]/g, ' ').trim()
      if (normalized.includes(` ${kwNorm} `)) {
        return cat
      }
      if (kwNorm.length >= 4 && normalized.includes(kwNorm)) {
        return cat
      }
    }
  }
  return CATEGORY_DEFINITIONS.find(c => c.key === 'other')!
}

function groupTestsByCategory(testString?: string, searchFilter = '') {
  const tests = parseTestNames(testString)
  const query = searchFilter.toLowerCase().trim()
  
  const groups: Record<string, { cat: typeof CATEGORY_DEFINITIONS[0]; tests: string[] }> = {}
  
  for (const t of tests) {
    if (query && !t.toLowerCase().includes(query)) {
      continue
    }
    const cat = getTestCategory(t)
    if (!groups[cat.key]) {
      groups[cat.key] = { cat, tests: [] }
    }
    groups[cat.key].tests.push(t)
  }

  return CATEGORY_DEFINITIONS
    .filter(cat => groups[cat.key] && groups[cat.key].tests.length > 0)
    .map(cat => groups[cat.key])
}

function formatTestPreview(testString?: string): string {
  const list = parseTestNames(testString)
  if (list.length === 0) return 'No tests specified'
  if (list.length <= 2) return list.join(', ')
  return `${list.slice(0, 2).join(', ')} + ${list.length - 2} more`
}

function countTests(testString?: string): number {
  return parseTestNames(testString).length
}

function AdminLaboratoryContent() {
  const { isAuthenticated } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { toggleMobile } = useAdminSidebar()

  const initialSearch = searchParams?.get('search') || ''
  const cachedData = adminCache.get<{ requests: any[]; staff: LabStaffItem[] }>('admin:laboratory')
  const [loading, setLoading] = useState(!cachedData)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [labStaff, setLabStaff] = useState<LabStaffItem[]>(cachedData?.staff || [])
  const [labRequests, setLabRequests] = useState<any[]>(cachedData?.requests || [])
  const [searchQuery, setSearchQuery] = useState(initialSearch)
  const [statusFilter, setStatusFilter] = useState('ALL')

  useEffect(() => {
    const q = searchParams?.get('search')
    if (q !== null && q !== undefined) {
      setSearchQuery(q)
    }
  }, [searchParams])

  // Modal State
  const [selectedStaff, setSelectedStaff] = useState<LabStaffItem | null>(null)
  const [showStaffModal, setShowStaffModal] = useState(false)
  const [selectedTestOrder, setSelectedTestOrder] = useState<any | null>(null)
  const [testSearchQuery, setTestSearchQuery] = useState('')
  const [copiedTests, setCopiedTests] = useState(false)

  const loadData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setIsRefreshing(true)
    } else if (!adminCache.get('admin:laboratory')) {
      setLoading(true)
    }
    try {
      const [res, usersRes] = await Promise.allSettled([
        labService.getLabRequests(),
        userService.getUsers()
      ])
      const requests = res.status === 'fulfilled' && Array.isArray(res.value) ? res.value : []
      const rawUsers = usersRes.status === 'fulfilled' && Array.isArray(usersRes.value) ? usersRes.value : []
      
      // Sort newest requests first
      const sortedRequests = [...requests].sort((a: any, b: any) => {
        const idA = Number(a.id) || 0
        const idB = Number(b.id) || 0
        return idB - idA
      })
      setLabRequests(sortedRequests)

      const labUsers = rawUsers.filter((u: any) => {
        const r = (u.role || '').toLowerCase()
        return r.includes('lab') || r.includes('technician')
      })

      // Count completed tests processed per technician or in total
      const liveStaff: LabStaffItem[] = labUsers.map((u: any, i: number) => {
        const uName = (u.full_name || u.name || '').toLowerCase()
        const myProcessed = requests.filter((r: any) => {
          const isDone = r.status === 'Completed' || r.status === 'Done' || r.status === 'Finalized' || r.status === 'Prescribed'
          const perf = (r.performed_by || '').toLowerCase()
          return isDone && (perf.includes(uName) || !r.performed_by)
        }).length

        return {
          id: u.id,
          staff_id: `LAB-${String(u.id).padStart(3, '0')}`,
          name: u.full_name || u.name || 'Lab Technician',
          email: u.email,
          phone: u.phone || '+252 61 555 0400',
          specialty: u.department || 'Clinical Pathology',
          shift: i % 2 === 0 ? 'Morning Shift (07:00 AM - 03:00 PM)' : 'Evening Shift (03:00 PM - 11:00 PM)',
          status: u.status === 'Inactive' ? 'Inactive' : 'Active',
          processed_today: myProcessed,
          avatar_url: u.avatar_url || undefined
        }
      })

      setLabStaff(liveStaff)
      adminCache.set('admin:laboratory', { requests: sortedRequests, staff: liveStaff }, 10000)
    } catch (err) {
      console.error('Error loading laboratory management data:', err)
    } finally {
      setLoading(false)
      setIsRefreshing(false)
    }
  }, [])

  useEffect(() => {
    const storedToken = typeof window !== 'undefined' ? getTabToken() : null
    if (!isAuthenticated && !storedToken) {
      router.replace('/login')
    } else {
      loadData()
    }
  }, [isAuthenticated, loadData, router])

  // Sub-8-Second Live Real-Time Data Sync with Hospital Lab Event Bus
  const { isLiveConnected } = useRealtimeSync({
    intervalMs: 8000,
    onRefresh: async () => {
      try {
        const res = await labService.getLabRequests()
        if (Array.isArray(res)) {
          const sorted = [...res].sort((a: any, b: any) => (Number(b.id) || 0) - (Number(a.id) || 0))
          setLabRequests(sorted)
        }
      } catch {}
    },
    onEvent: (event) => {
      if (
        event.type === HMS_EVENTS.LAB_UPDATED ||
        event.type === HMS_EVENTS.PAYMENT_UPDATED ||
        event.type === HMS_EVENTS.QUEUE_UPDATED ||
        event.type === HMS_EVENTS.RADIOLOGY_UPDATED
      ) {
        loadData(true)
      }
    }
  })

  // Filter Staff
  const filteredStaff = useMemo(() => {
    return labStaff.filter(s => {
      const matchesSearch =
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.specialty.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.staff_id.toLowerCase().includes(searchQuery.toLowerCase())
      const matchesStatus = statusFilter === 'ALL' || s.status === statusFilter
      return matchesSearch && matchesStatus
    })
  }, [labStaff, searchQuery, statusFilter])

  // Real, Live-connected KPI Metrics matching the Laboratory Workstation exactly
  const totalStaff = labStaff.length
  const activeStaff = labStaff.filter(s => s.status === 'Active').length
  
  // Pending: Pending, Ready for Laboratory, Ready for Processing, Awaiting Sample, Awaiting Payment
  const pendingRequests = useMemo(() => {
    return labRequests.filter(r => {
      const s = (r.status || '').toLowerCase()
      return s.includes('pending') || s.includes('awaiting') || s.includes('ready')
    }).length
  }, [labRequests])

  // In-Progress: In Progress, Sample Collected, Processing, Analyzing
  const processingRequests = useMemo(() => {
    return labRequests.filter(r => {
      const s = (r.status || '').toLowerCase()
      return s.includes('progress') || s.includes('processing') || s.includes('analyzing') || s.includes('sample collected')
    }).length
  }, [labRequests])

  // Completed: Completed, Done, Finalized, Prescribed
  const completedTests = useMemo(() => {
    return labRequests.filter(r => {
      const s = (r.status || '').toLowerCase()
      return s.includes('completed') || s.includes('done') || s.includes('finalized') || s.includes('prescribed')
    }).length
  }, [labRequests])

  // Critical / Urgent STAT: Urgent, STAT, is_critical
  const criticalResults = useMemo(() => {
    return labRequests.filter(r => {
      const u = (r.urgency || '').toUpperCase()
      return u === 'URGENT' || u === 'STAT' || r.is_critical === true
    }).length
  }, [labRequests])

  const toggleStaffStatus = (staff: LabStaffItem) => {
    setLabStaff(prev =>
      prev.map(s => (s.id === staff.id ? { ...s, status: s.status === 'Active' ? 'Inactive' : 'Active' } : s))
    )
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto custom-scrollbar bg-slate-50">
      <AdminViewOnlyBanner portalName="Laboratory Department Records" />
      
      {/* UNIFIED TOP HEADER */}
      <AdminHeader
        title="Laboratory & Diagnostic Pathology"
        subtitle="Live pathology order queue • Real-time diagnostic throughput • Clinical lab technicians"
        badgeText="PATHOLOGY & LAB"
      />

      {/* Body */}
      <main className="p-4 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-[1750px] mx-auto w-full min-w-0">

        {/* 6 KPI Dashboard Summary Cards */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-3.5">
          {/* 1. Lab Technicians */}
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
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">LAB TECHNICIANS</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Microscope className="w-4 h-4 text-white" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{totalStaff}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span>Pathology team</span>
              </span>
            </div>
          </div>

          {/* 2. Active On Shift */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                <path d="M0 30 C 20 10, 40 35, 60 15 C 70 8, 75 10, 80 5 L 80 40 L 0 40 Z" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">ACTIVE ON SHIFT</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <FlaskConical className="w-4 h-4 text-emerald-300" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{activeStaff}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                <span>Processing tests</span>
              </span>
            </div>
          </div>

          {/* 3. Pending Requests */}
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
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">PENDING REQUESTS</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <TestTube className="w-4 h-4 text-amber-300" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{pendingRequests}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
                <span>Awaiting specimen</span>
              </span>
            </div>
          </div>

          {/* 4. Processing */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                <path d="M0 35 C 25 15, 50 35, 75 10 L 80 40 L 0 40 Z" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">PROCESSING</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Dna className="w-4 h-4 text-emerald-300" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{processingRequests}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span>In analyzers</span>
              </span>
            </div>
          </div>

          {/* 5. Completed Today */}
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
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">COMPLETED TODAY</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Droplets className="w-4 h-4 text-emerald-300" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{completedTests}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span>Results dispatched</span>
              </span>
            </div>
          </div>

          {/* 6. Critical Results */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-4.5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                <path d="M0 30 C 20 10, 40 35, 60 15 L 80 40 L 0 40 Z" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">CRITICAL RESULTS</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Shield className="w-4 h-4 text-rose-300" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">{criticalResults}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse"></span>
                <span>Doctor alerts</span>
              </span>
            </div>
          </div>
        </section>

        {/* Lab Personnel Table */}
        <section className="bg-white rounded-2xl md:rounded-3xl border border-rose-200/80 shadow-xs overflow-hidden">
          <div className="p-3.5 sm:p-5 border-b border-rose-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">Laboratory Technical Staff</h3>
              <p className="text-[11px] sm:text-xs text-slate-500">Pathologists, biochemists, and lab technicians</p>
            </div>
          </div>

          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
              <thead>
                <tr className="bg-rose-50/70 border-b border-rose-200/80 text-[10px] font-black text-slate-600 uppercase tracking-wider">
                  <th className="py-2.5 sm:py-3.5 px-2.5 sm:px-4">Staff ID</th>
                  <th className="py-2.5 sm:py-3.5 px-2 sm:px-4">Name & Profile</th>
                  <th className="hidden md:table-cell py-3.5 px-4">Laboratory Specialty</th>
                  <th className="hidden md:table-cell py-3.5 px-4">Shift Schedule</th>
                  <th className="hidden md:table-cell py-3.5 px-3">Status</th>
                  <th className="hidden md:table-cell py-3.5 px-3 text-center">Tests Processed</th>
                  <th className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">Access</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rose-100/60 font-medium">
                {filteredStaff.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No laboratory staff found matching your criteria.
                    </td>
                  </tr>
                ) : (
                  filteredStaff.map(staff => (
                  <tr key={staff.id} className="hover:bg-rose-50/40 transition-colors">
                    <td className="py-2.5 sm:py-3.5 px-2.5 sm:px-4 font-mono font-bold text-[#D90B6F] text-[11px] sm:text-xs">{staff.staff_id}</td>
                    <td className="py-2.5 sm:py-3.5 px-2 sm:px-4">
                      <div className="flex items-center gap-2 sm:gap-3">
                        <img
                          src={staff.avatar_url || "https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&q=80&w=150"}
                          alt={staff.name}
                          className="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover border border-rose-200 shadow-xs shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 text-xs truncate">{staff.name}</div>
                          <div className="text-[10px] sm:text-[11px] text-slate-400 font-mono truncate">{staff.phone}</div>
                        </div>
                      </div>
                    </td>
                    <td className="hidden md:table-cell py-3.5 px-4 font-bold text-slate-800">{staff.specialty}</td>
                    <td className="hidden md:table-cell py-3.5 px-4 text-[11px] text-slate-600">{staff.shift}</td>
                    <td className="hidden md:table-cell py-3.5 px-3">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                        staff.status === 'Active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {staff.status}
                      </span>
                    </td>
                    <td className="hidden md:table-cell py-3.5 px-3 text-center">
                      <span className="font-extrabold text-sm text-[#D90B6F] font-mono bg-rose-50 border border-rose-200/60 px-2.5 py-1 rounded-xl">
                        {staff.processed_today}
                      </span>
                    </td>
                    <td className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">
                      <span className="px-2 sm:px-2.5 py-1 rounded-lg sm:rounded-xl bg-slate-100 text-slate-600 font-bold text-[10px]">
                        Read-Only
                      </span>
                    </td>
                  </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Diagnostic Orders Queue */}
        <section className="bg-white rounded-2xl md:rounded-3xl border border-rose-200/80 shadow-xs overflow-hidden">
          <div className="p-3.5 sm:p-5 border-b border-rose-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">Hospital-Wide Diagnostic Pathology Orders</h3>
              <p className="text-[11px] sm:text-xs text-slate-500">Live order queue from Doctors and Inpatient Wards</p>
            </div>
          </div>

          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
              <thead>
                <tr className="bg-rose-50/70 border-b border-rose-200/80 text-[10px] font-black text-slate-600 uppercase tracking-wider">
                  <th className="py-2.5 sm:py-3.5 px-2.5 sm:px-4">Test Names</th>
                  <th className="py-2.5 sm:py-3.5 px-2 sm:px-4">Patient Name & ID</th>
                  <th className="hidden md:table-cell py-3.5 px-4">Ordering Doctor</th>
                  <th className="hidden md:table-cell py-3.5 px-3">Urgency</th>
                  <th className="hidden md:table-cell py-3.5 px-4">Findings / Summary</th>
                  <th className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rose-100/60 font-medium">
                {(() => {
                  const filtered = labRequests.filter(r => {
                    if (!searchQuery.trim()) return true
                    const q = searchQuery.toLowerCase()
                    return (
                      (r.test_names && r.test_names.toLowerCase().includes(q)) ||
                      (r.patient_name && r.patient_name.toLowerCase().includes(q)) ||
                      (r.patient_id && r.patient_id.toLowerCase().includes(q)) ||
                      (r.doctor_name && r.doctor_name.toLowerCase().includes(q))
                    )
                  })

                  if (filtered.length === 0) {
                    return (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400">
                          No laboratory orders found {searchQuery ? `matching "${searchQuery}"` : ''}.
                        </td>
                      </tr>
                    )
                  }

                  return filtered.map(r => (
                    <tr key={r.id} className="hover:bg-rose-50/40 transition-colors">
                      <td className="py-2.5 sm:py-3.5 px-2.5 sm:px-4">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedTestOrder(r)
                              setTestSearchQuery('')
                            }}
                            title="View all tests in organized layout"
                            aria-label="View organized test breakdown"
                            className="p-1.5 sm:p-2 rounded-xl bg-rose-50 hover:bg-[#D90B6F] text-[#D90B6F] hover:text-white border border-rose-200 hover:border-[#D90B6F] shadow-2xs hover:shadow-xs transition-all flex items-center justify-center shrink-0 cursor-pointer group"
                          >
                            <Eye className="w-4 h-4 transition-transform group-hover:scale-110" />
                          </button>
                          <div className="min-w-0 max-w-[280px]">
                            <div
                              onClick={() => {
                                setSelectedTestOrder(r)
                                setTestSearchQuery('')
                              }}
                              className="font-bold text-slate-800 text-xs truncate hover:text-[#D90B6F] cursor-pointer"
                              title={r.test_names}
                            >
                              {formatTestPreview(r.test_names)}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-rose-50 text-[#D90B6F] border border-rose-200/80">
                                <TestTube className="w-3 h-3 inline text-[#D90B6F]" />
                                <span>{countTests(r.test_names)} {countTests(r.test_names) === 1 ? 'Test' : 'Tests'}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTestOrder(r)
                                  setTestSearchQuery('')
                                }}
                                className="text-[10px] text-[#D90B6F] hover:underline font-bold cursor-pointer"
                              >
                                View All
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 sm:py-3.5 px-2 sm:px-4">
                        <div className="font-bold text-slate-800 text-xs">{r.patient_name}</div>
                        <div className="text-[10px] sm:text-[11px] font-mono text-slate-400">{r.patient_id}</div>
                      </td>
                      <td className="hidden md:table-cell py-3.5 px-4 font-semibold text-slate-700">{r.doctor_name}</td>
                      <td className="hidden md:table-cell py-3.5 px-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                          r.urgency === 'Urgent' ? 'bg-rose-100 text-rose-700 border border-rose-200' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {r.urgency || 'Routine'}
                        </span>
                      </td>
                      <td className="hidden md:table-cell py-3.5 px-4 text-slate-600 max-w-[240px] truncate">
                        {r.results_summary || 'Analysis in progress'}
                      </td>
                      <td className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-right">
                        <span className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] font-black ${
                          r.status === 'Completed'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}>
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))
                })()}
              </tbody>
            </table>
          </div>
        </section>

      </main>

      {/* Organized Laboratory Tests View Modal */}
      {selectedTestOrder && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setSelectedTestOrder(null)}
        >
          <div 
            className="bg-white rounded-3xl border border-rose-200/80 shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-4 sm:p-6 border-b border-rose-900/60 flex items-start justify-between gap-4 bg-gradient-to-r from-[#0F1F4D] via-[#1B3580] to-[#D90B6F] text-white">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-white/15 text-white border border-white/25 flex items-center justify-center shadow-xs shrink-0">
                  <Microscope className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base sm:text-lg font-black text-white tracking-tight">
                      Organized Pathology Tests
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30">
                      {countTests(selectedTestOrder.test_names)} Tests Total
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      selectedTestOrder.urgency === 'Urgent' 
                        ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40' 
                        : 'bg-white/15 text-white border border-white/20'
                    }`}>
                      {selectedTestOrder.urgency || 'Routine'}
                    </span>
                  </div>
                  <p className="text-xs text-rose-200/80 mt-0.5 truncate">
                    Patient: <strong className="text-white font-bold">{selectedTestOrder.patient_name}</strong> ({selectedTestOrder.patient_id}) • Ordered by <strong className="text-rose-100">{selectedTestOrder.doctor_name}</strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedTestOrder(null)}
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center font-bold text-sm transition-all cursor-pointer shrink-0 border border-white/15"
              >
                ✕
              </button>
            </div>

            {/* Filter & Action Toolbar */}
            <div className="px-4 sm:px-6 py-3 border-b border-rose-100 bg-rose-50/40 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <input
                  type="text"
                  value={testSearchQuery}
                  onChange={e => setTestSearchQuery(e.target.value)}
                  placeholder="Filter ordered tests..."
                  className="w-full pl-9 pr-8 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#D90B6F]"
                />
                <svg className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                {testSearchQuery && (
                  <button 
                    type="button"
                    onClick={() => setTestSearchQuery('')}
                    className="absolute right-3 top-2.5 text-xs text-slate-400 hover:text-slate-600 font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (selectedTestOrder.test_names) {
                      navigator.clipboard.writeText(selectedTestOrder.test_names)
                      setCopiedTests(true)
                      setTimeout(() => setCopiedTests(false), 2000)
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-[#D90B6F] text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  {copiedTests ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#D90B6F]" />
                      <span>Copy Tests</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Modal Body - Categorized Organized Cards */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
              {groupTestsByCategory(selectedTestOrder.test_names, testSearchQuery).length === 0 ? (
                <div className="text-center py-12 text-slate-400">
                  <Search className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <div className="font-bold text-slate-700 text-sm">No tests match &ldquo;{testSearchQuery}&rdquo;</div>
                  <div className="text-xs text-slate-400 mt-1">Try another keyword or clear the search filter</div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {groupTestsByCategory(selectedTestOrder.test_names, testSearchQuery).map(group => {
                    const CatIcon = group.cat.Icon
                    return (
                      <div
                        key={group.cat.key}
                        className={`rounded-2xl border ${group.cat.cardBorder} ${group.cat.cardBg} p-4 shadow-2xs space-y-3`}
                      >
                        {/* Category Header */}
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="p-1 rounded-lg bg-white shadow-xs">
                              <CatIcon className="w-4 h-4 text-slate-800" />
                            </div>
                            <h4 className="font-black text-xs sm:text-sm text-slate-900 tracking-tight">
                              {group.cat.label}
                            </h4>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${group.cat.colorBadge}`}>
                            {group.tests.length}
                          </span>
                        </div>

                        {/* Tests Badges */}
                        <div className="flex flex-wrap gap-1.5 sm:gap-2">
                          {group.tests.map((t, idx) => (
                            <div
                              key={idx}
                              className={`px-2.5 py-1.5 rounded-xl bg-white border ${group.cat.chipBorder} text-slate-800 text-xs font-bold shadow-2xs flex items-center gap-1.5 transition-all`}
                            >
                              <span className="w-4 h-4 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center text-[10px] font-black">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                              <span>{t}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3.5 sm:p-5 border-t border-rose-100 bg-rose-50/40 flex items-center justify-between gap-3">
              <div className="text-[11px] text-slate-500 truncate">
                Status: <strong className="text-slate-800 font-bold">{selectedTestOrder.status}</strong> • Requested: <span className="font-mono">{selectedTestOrder.requested_date || 'Today'}</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTestOrder(null)}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#D90B6F] to-[#1B3580] hover:from-[#1B3580] hover:to-[#0F1F4D] text-white font-bold text-xs shadow-sm transition-all cursor-pointer"
              >
                Close View
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function AdminLaboratoryManagementPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading Laboratory Department...</div>}>
      <AdminLaboratoryContent />
    </Suspense>
  )
}
