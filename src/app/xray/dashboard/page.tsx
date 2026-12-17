'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import radiologyService from '@/services/radiologyService'
import PortalPrivacyGuard from '@/components/PortalPrivacyGuard'
import AdminViewOnlyBanner from '@/components/AdminViewOnlyBanner'
import { LabRequestType } from '@/types'
import HospitalNotificationCenter from '@/components/HospitalNotificationCenter'

export default function XRayDashboardPage() {
  const { user, isAuthenticated, isImpersonating, fetchCurrentUser, updateUserProfile, logout } = useAuth()
  const router = useRouter()

  const [activeFilter, setActiveFilter] = useState('ALL')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  // Data
  const [scanRequests, setScanRequests] = useState<LabRequestType[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 8

  const [headerDateString, setHeaderDateString] = useState('')
  const [showNotifications, setShowNotifications] = useState(false)
  const [toastMessage, setToastMessage] = useState('')

  // Report Modal
  const [selectedScan, setSelectedScan] = useState<LabRequestType | null>(null)
  const [isViewingResults, setIsViewingResults] = useState(false)
  const [zoomedImage, setZoomedImage] = useState<string | null>(null)

  const [reportForm, setReportForm] = useState({
    status: 'Completed',
    urgency: 'Normal',
    results_summary: '',
    notes: '',
    performed_by: '',
    attachment_url: ''
  })

  // Profile
  const [showProfileMenu, setShowProfileMenu] = useState(false)
  const [showProfileModal, setShowProfileModal] = useState(false)
  const [profileForm, setProfileForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    avatar_url: '',
    password: ''
  })

  useEffect(() => {
    const now = new Date()
    setHeaderDateString(now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))

    if (!isAuthenticated) {
      router.replace('/login')
    } else {
      if (!isImpersonating) fetchCurrentUser()
      loadRadiologyData()
    }
  }, [isAuthenticated, isImpersonating])

  const loadRadiologyData = async () => {
    setLoading(true)
    try {
      const data = await radiologyService.getScanRequests()
      if (Array.isArray(data)) {
        setScanRequests(data)
      }
    } catch (err) {
      console.warn('Error loading scans:', err)
    } finally {
      setLoading(false)
    }
  }

  const techName = user?.full_name || 'Dr. Jama Hassan'

  const getInitials = (name: string) => {
    if (!name) return 'JH'
    const parts = name.trim().split(' ')
    return parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : name.slice(0, 2).toUpperCase()
  }

  // Counts
  const pendingCount = useMemo(() => scanRequests.filter(s => s.status === 'Pending').length, [scanRequests])
  const inProgressCount = useMemo(() => scanRequests.filter(s => s.status === 'In Progress').length, [scanRequests])
  const completedCount = useMemo(() => scanRequests.filter(s => s.status === 'Completed' || s.status === 'Done' || s.status === 'Finalized' || s.status === 'Prescribed').length, [scanRequests])
  const urgentCount = useMemo(() => scanRequests.filter(s => (s.urgency || '').toUpperCase() === 'STAT' || (s.urgency || '').toUpperCase() === 'URGENT').length, [scanRequests])

  const filteredScans = useMemo(() => {
    let list = [...scanRequests]
    if (activeFilter === 'Pending') list = list.filter(s => s.status === 'Pending')
    else if (activeFilter === 'In Progress') list = list.filter(s => s.status === 'In Progress')
    else if (activeFilter === 'Completed') {
      list = list.filter(s => s.status === 'Completed' || s.status === 'Done' || s.status === 'Finalized' || s.status === 'Prescribed')
      list = list.sort((a, b) => {
        const aDate = a.completed_at || a.updated_at || a.created_at
        const bDate = b.completed_at || b.updated_at || b.created_at
        if (!aDate && !bDate) return 0
        if (!aDate) return 1
        if (!bDate) return -1
        return new Date(bDate).getTime() - new Date(aDate).getTime()
      })
    }
    else if (activeFilter === 'Urgent') list = list.filter(s => (s.urgency || '').toUpperCase() === 'STAT' || (s.urgency || '').toUpperCase() === 'URGENT')

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      list = list.filter(s =>
        ((s.patient_name || s.patientName) && (s.patient_name || s.patientName)!.toLowerCase().includes(q)) ||
        ((s.patient_id || s.patientId) && (s.patient_id || s.patientId)!.toLowerCase().includes(q)) ||
        ((s.test_names || s.testNames) && (s.test_names || s.testNames)!.toLowerCase().includes(q)) ||
        ((s.doctor_name || s.doctorName) && (s.doctor_name || s.doctorName)!.toLowerCase().includes(q))
      )
    }
    return list
  }, [scanRequests, activeFilter, searchQuery])

  const totalPages = Math.ceil(filteredScans.length / pageSize) || 1
  const paginatedScans = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredScans.slice(start, start + pageSize)
  }, [filteredScans, currentPage])

  const startScan = async (scan: LabRequestType) => {
    try {
      const updated = await radiologyService.updateScanRequest(scan.id, {
        status: 'In Progress',
        performed_by: techName
      })
      setScanRequests(prev => prev.map(s => s.id === scan.id ? updated : s))
      setToastMessage(`Started imaging scan for ${scan.patient_name || scan.patientName}!`)
      setTimeout(() => setToastMessage(''), 4000)
    } catch (err: any) {
      alert(`Error starting scan: ${err.message}`)
    }
  }

  const openReportModal = (scan: LabRequestType, isViewOnly = false) => {
    setSelectedScan(scan)
    setIsViewingResults(isViewOnly)
    setReportForm({
      status: scan.status === 'Pending' ? 'Completed' : (scan.status || 'Completed'),
      urgency: scan.urgency || 'Normal',
      results_summary: scan.results_summary || '',
      notes: scan.notes || '',
      performed_by: scan.performed_by || techName,
      attachment_url: scan.attachment_url || ''
    })
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      const reader = new FileReader()
      reader.onloadend = () => {
        setReportForm(prev => ({ ...prev, attachment_url: reader.result as string }))
      }
      reader.readAsDataURL(file)
    }
  }

  const saveReport = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedScan) return
    setSaving(true)
    try {
      const updated = await radiologyService.updateScanRequest(selectedScan.id, {
        status: reportForm.status,
        urgency: reportForm.urgency,
        results_summary: reportForm.results_summary,
        notes: reportForm.notes,
        performed_by: reportForm.performed_by || techName,
        attachment_url: reportForm.attachment_url
      })
      setScanRequests(prev => prev.map(s => s.id === selectedScan.id ? updated : s))
      setToastMessage(`Radiology report for ${selectedScan.patient_name || selectedScan.patientName} saved & dispatched to Doctor!`)
      setTimeout(() => setToastMessage(''), 4000)
      setSelectedScan(null)
    } catch (err: any) {
      alert(`Error saving report: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  const deleteScan = async (scan: LabRequestType) => {
    if (!confirm(`Are you sure you want to delete scan for ${scan.patient_name || scan.patientName}?`)) return
    try {
      await radiologyService.deleteScanRequest(scan.id)
      setScanRequests(prev => prev.filter(s => s.id !== scan.id))
      setToastMessage('Scan record removed.')
      setTimeout(() => setToastMessage(''), 4000)
    } catch (err: any) {
      alert(`Error deleting scan: ${err.message}`)
    }
  }

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#F8FAFC] text-slate-900 flex flex-col font-sans relative selection:bg-[#0091EA] selection:text-white">

      {/* Toast Banner */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 bg-[#388E3C] text-white p-4 rounded-2xl shadow-2xl flex items-center gap-3 max-w-md font-bold text-xs transition-all duration-300">
          <span className="w-6 h-6 rounded-full bg-emerald-200 text-[#388E3C] flex items-center justify-center font-extrabold text-sm shrink-0">✓</span>
          <span className="flex-1">{toastMessage}</span>
          <button onClick={() => setToastMessage('')} className="text-white/80 hover:text-white font-bold">✕</button>
        </div>
      )}

      {/* Global Header */}
      <header className="sticky top-0 z-30 w-full border-b border-[#0E3B33] bg-[#062E28] text-white px-4 lg:px-8 py-3.5 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3.5">
          <button 
            onClick={() => setSidebarOpen(!sidebarOpen)} 
            className="lg:hidden p-2 rounded-xl bg-[#0B3D35] hover:bg-[#114A41] text-emerald-100 hover:text-white border border-[#165045] transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16"/>
            </svg>
          </button>

          <div>
            <h1 className="text-base sm:text-lg font-bold text-white tracking-tight leading-tight">Radiology & X-Ray Workstation</h1>
            <p className="hidden sm:block text-xs font-medium text-emerald-200/70 mt-0.5">NAAFIC SPECIALIST HOSPITAL Control System</p>
          </div>

          <div className="hidden md:flex items-center relative w-72 lg:w-96 ml-4">
            <svg className="w-4 h-4 text-emerald-300/60 absolute left-3.5 top-2.5 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
            </svg>
            <input 
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              type="text" 
              placeholder="Search scan by patient, ID, or scan type..." 
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-[#0B3D35] border border-[#165045] text-xs text-white placeholder-emerald-200/60 focus:outline-none focus:ring-2 focus:ring-[#00E5A3] focus:bg-[#0E473E] transition-all font-medium"
            />
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          <div className="hidden xl:flex items-center gap-2 text-xs text-emerald-100 font-semibold px-3.5 py-1.5 rounded-xl bg-[#0B3D35] border border-[#165045]">
            <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
            </svg>
            <span>{headerDateString}</span>
          </div>

          {/* Hospital Notification Center */}
          <HospitalNotificationCenter 
            portalRole="RADIOLOGY" 
            userEmail={user?.email} 
            userDepartment={user?.department} 
            buttonClassName="!bg-[#0B3D35] hover:!bg-[#114A41] !text-emerald-100 hover:!text-white !border-[#165045]"
          />

          <div className="relative">
            <div 
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              className="flex items-center gap-2 sm:gap-3 pl-2 sm:pl-3 border-l border-[#0E3B33] cursor-pointer"
            >
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#00875A] text-white flex items-center justify-center font-bold text-xs shadow-sm shrink-0">
                {getInitials(techName)}
              </div>
              <div className="hidden sm:block text-left">
                <div className="text-xs font-bold text-white truncate max-w-[130px]">{techName}</div>
                <div className="text-[10px] font-semibold text-[#00E5A3]">Radiologist</div>
              </div>
            </div>

            {showProfileMenu && (
              <>
                <div 
                  className="fixed inset-0 z-40" 
                  onClick={() => setShowProfileMenu(false)}
                  aria-hidden="true" 
                />
                <div className="absolute right-0 mt-3 w-[min(240px,calc(100vw-24px))] bg-white border border-[#D1EBE1] rounded-2xl shadow-2xl p-2.5 z-50 text-xs text-slate-900">
                  <div className="px-3 py-2 border-b border-slate-100 mb-1">
                    <div className="font-bold text-slate-900 truncate">{techName}</div>
                    <div className="text-[10px] text-slate-400">{user?.email || 'radiologist@hms.com'}</div>
                  </div>
                  <button
                    onClick={async () => { await logout(); router.push('/login'); }}
                    className="w-full px-3 py-2 text-left rounded-xl hover:bg-rose-50 font-bold text-rose-600 flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <span>🚪 Sign Out</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden min-h-0 relative">
        {sidebarOpen && (
          <div 
            onClick={() => setSidebarOpen(false)} 
            className="fixed inset-0 bg-[#062E28]/70 backdrop-blur-sm z-30 lg:hidden cursor-pointer"
          />
        )}

        {/* Sidebar */}
        <aside 
          className={`fixed inset-y-0 left-0 z-40 w-68 bg-[#062E28] text-slate-200 border-r border-[#0E3B33] flex flex-col justify-between transition-transform duration-200 lg:static lg:h-full lg:translate-x-0 shrink-0 shadow-2xl overflow-hidden ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="p-3.5 border-b border-[#0E3B33] bg-[#08352E] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#00E5A3] to-[#00B4D8] text-[#062E28] flex items-center justify-center shadow-md font-black text-lg shrink-0">
                🩻
              </div>
              <div>
                <h1 className="font-bold text-white tracking-tight text-xs leading-tight" title="NAAFIC SPECIALIST HOSPITAL">NAAFIC SPECIALIST HOSPITAL</h1>
                <p className="text-[10px] text-[#00E5A3] font-bold tracking-wider uppercase mt-0.5">X-Ray & Radiology</p>
              </div>
            </div>
            <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-slate-400 hover:text-white p-1 rounded-lg">✕</button>
          </div>

          <div className="p-3 space-y-4 overflow-y-auto flex-1 custom-scrollbar">
            <div className="space-y-1">
              <div className="px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#6B9E94]">
                Radiology Console
              </div>

              {['ALL', 'Pending', 'In Progress', 'Completed', 'Urgent'].map(filter => (
                <button 
                  key={filter}
                  onClick={() => { setActiveFilter(filter); setSidebarOpen(false); }}
                  className={`w-full px-3.5 py-2.5 rounded-xl font-semibold text-xs flex items-center justify-between transition-all duration-150 text-left cursor-pointer ${
                    activeFilter === filter 
                      ? 'bg-[#00875A] text-white font-extrabold shadow-md shadow-[#00875A]/30' 
                      : 'text-slate-300 hover:text-white hover:bg-[#0D3830]'
                  }`}
                >
                  <span>{filter === 'ALL' ? 'All Imaging Orders' : filter}</span>
                  {filter === 'Pending' && pendingCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] bg-[#00E5A3] text-[#062E28] font-bold">{pendingCount}</span>
                  )}
                  {filter === 'Urgent' && urgentCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] bg-rose-500 text-white font-bold">STAT</span>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="p-3.5 border-t border-[#0E3B33] bg-[#04221D] shrink-0">
            <button 
              onClick={async () => { await logout(); router.push('/login'); }}
              className="w-full py-2.5 px-3 rounded-xl bg-rose-600/90 hover:bg-rose-600 text-white font-bold text-xs transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/>
              </svg>
              <span>Logout</span>
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto custom-scrollbar p-4 lg:p-8 space-y-8 z-10">

          {/* Hero Banner */}
          <div className="relative overflow-hidden rounded-3xl bg-[#E8FBF2] border border-[#C4EBD8] p-6 lg:p-8 text-slate-900 shadow-sm">
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-[#D0F2E3] text-[#007A55] border border-[#A7E3D0] mb-3">
                  <span className="w-2 h-2 rounded-full bg-[#00A86B] animate-pulse"></span>
                  <span>Diagnostic Radiology & Medical Imaging</span>
                </div>
                <h2 className="text-2xl lg:text-3xl font-extrabold tracking-tight text-slate-900">
                  Welcome to Radiology & Imaging! 🩻
                </h2>
                <p className="text-slate-600 text-xs sm:text-sm mt-1 max-w-xl leading-relaxed">
                  Connected to Doctor consultations. You have <strong className="text-[#007A55] font-extrabold">{pendingCount} pending scans</strong> requiring imaging and radiologist findings report today.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button 
                  onClick={loadRadiologyData} 
                  className="px-4 py-2.5 rounded-xl bg-white/20 hover:bg-white/30 text-white font-bold text-xs border border-white/30 transition-all cursor-pointer flex items-center gap-2"
                >
                  <span>🔄 Refresh Scans</span>
                </button>
              </div>
            </div>
          </div>

          {/* 5 KPI Stat Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-gradient-to-br from-[#0A1A33] via-[#0E2850] to-[#0052CC] rounded-2xl p-5 border border-[#1E4E8C] shadow-lg shadow-[#0052CC]/25 text-white hover:scale-[1.02] transition-all">
              <span className="text-xs font-bold text-sky-200 uppercase">TOTAL SCANS REQUESTED</span>
              <div className="text-2xl lg:text-3xl font-black text-white tracking-tight mt-2">{scanRequests.length}</div>
              <p className="text-[11px] text-sky-300 font-semibold mt-1">Total imaging orders</p>
            </div>

            <div className="bg-gradient-to-br from-[#1E293B] via-[#0F172A] to-[#0284C7] rounded-2xl p-5 border border-sky-700/50 shadow-lg shadow-sky-950/20 text-white hover:scale-[1.02] transition-all">
              <span className="text-xs font-bold text-sky-200 uppercase">PENDING X-RAYS</span>
              <div className="text-2xl lg:text-3xl font-black text-white tracking-tight mt-2">{pendingCount}</div>
              <p className="text-[11px] text-sky-200 font-semibold mt-1">Awaiting examination</p>
            </div>

            <div className="bg-gradient-to-br from-[#08203E] via-[#0E3A6E] to-[#0070F3] rounded-2xl p-5 border border-[#38BDF8]/60 shadow-lg shadow-[#0070F3]/30 text-white hover:scale-[1.02] transition-all">
              <span className="text-xs font-bold text-sky-200 uppercase">IN-PROGRESS SCANS</span>
              <div className="text-2xl lg:text-3xl font-black text-white tracking-tight mt-2">{inProgressCount}</div>
              <p className="text-[11px] text-sky-200 font-semibold mt-1">Currently being scanned</p>
            </div>

            <div className="bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#059669] rounded-2xl p-5 border border-emerald-400/60 shadow-lg shadow-emerald-950/20 text-white hover:scale-[1.02] transition-all">
              <span className="text-xs font-bold text-emerald-200 uppercase">REPORTS DISPATCHED</span>
              <div className="text-2xl lg:text-3xl font-black text-white tracking-tight mt-2">{completedCount}</div>
              <p className="text-[11px] text-emerald-200 font-semibold mt-1">Sent to doctor</p>
            </div>

            <div className="bg-gradient-to-br from-[#7F1D1D] via-[#991B1B] to-[#DC2626] rounded-2xl p-5 border border-rose-500/60 shadow-lg shadow-rose-950/30 text-white hover:scale-[1.02] transition-all">
              <span className="text-xs font-bold text-rose-200 uppercase">CRITICAL STAT SCANS</span>
              <div className="text-2xl lg:text-3xl font-black text-white tracking-tight mt-2">{urgentCount}</div>
              <p className="text-[11px] text-rose-200 font-semibold mt-1">High urgency requests</p>
            </div>
          </section>

          {/* Imaging Orders Table */}
          <section className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-sm text-slate-900">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0091EA] animate-pulse"></span>
                <h3 className="text-base font-extrabold text-slate-900 tracking-tight">Doctor Requested Radiology & Imaging Orders</h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#0091EA]/10 text-[#0091EA]">
                  {filteredScans.length} Total Listed
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {['ALL', 'Pending', 'In Progress', 'Completed', 'Urgent'].map(filter => (
                  <button 
                    key={filter}
                    onClick={() => { setActiveFilter(filter); setCurrentPage(1); }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      activeFilter === filter ? 'bg-[#0091EA] text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {filter}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 w-full max-w-full">
              <table className="w-full text-left text-xs table-fixed sm:table-auto">
                <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider text-[10px] sm:text-[11px] border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 sm:py-3.5 px-3 whitespace-nowrap hidden lg:table-cell">#</th>
                    <th className="py-2.5 sm:py-3.5 px-3 whitespace-nowrap hidden sm:table-cell">PATIENT ID</th>
                    <th className="py-2.5 sm:py-3.5 px-2.5 sm:px-4 w-[50%] sm:w-auto">PATIENT INFORMATION</th>
                    <th className="py-2.5 sm:py-3.5 px-3 whitespace-nowrap hidden md:table-cell">ORDERING DOCTOR</th>
                    <th className="py-2.5 sm:py-3.5 px-3 whitespace-nowrap hidden sm:table-cell">SCAN TYPE / PROCEDURE</th>
                    <th className="py-2.5 sm:py-3.5 px-3 whitespace-nowrap hidden lg:table-cell">DATE</th>
                    <th className="py-2.5 sm:py-3.5 px-3 whitespace-nowrap hidden md:table-cell">URGENCY</th>
                    <th className="py-2.5 sm:py-3.5 px-2 sm:px-4 w-[26%] sm:w-auto">STATUS</th>
                    <th className="py-2.5 sm:py-3.5 px-2 sm:px-4 w-[24%] sm:w-auto text-center whitespace-nowrap">ACTION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {paginatedScans.map((scan, idx) => {
                    const isUrgent = (scan.urgency || '').toUpperCase() === 'STAT' || (scan.urgency || '').toUpperCase() === 'URGENT'
                    return (
                      <tr key={scan.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 sm:py-3.5 px-3 text-slate-400 font-mono hidden lg:table-cell align-middle">{(currentPage - 1) * pageSize + idx + 1}</td>
                        <td className="py-2.5 sm:py-3.5 px-3 font-mono text-[#0091EA] font-bold hidden sm:table-cell align-middle">#{scan.patient_id || scan.patientId}</td>
                        
                        {/* Patient Information Cell */}
                        <td className="py-2.5 sm:py-3.5 px-2.5 sm:px-4 align-middle">
                          <div className="font-bold text-slate-900 text-[13.5px] sm:text-sm leading-tight break-words">{scan.patient_name || scan.patientName}</div>
                          <div className="text-[11px] sm:text-xs text-slate-500 font-medium mt-0.5 flex items-center gap-1 flex-wrap leading-tight sm:hidden">
                            <span>ID: #{scan.patient_id || scan.patientId}</span>
                            <span className="text-[#0091EA] font-mono font-bold">• #{scan.id}</span>
                          </div>
                          <div className="text-[11px] sm:text-xs text-slate-700 font-medium mt-0.5 leading-snug break-words sm:hidden">
                            {scan.test_names || scan.testNames || 'X-Ray / Scan'}
                          </div>
                          {isUrgent && (
                            <div className="mt-1 sm:hidden">
                              <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-600 font-extrabold text-[9.5px] border border-rose-200">
                                🚨 STAT
                              </span>
                            </div>
                          )}
                        </td>

                        <td className="py-2.5 sm:py-3.5 px-3 text-slate-700 hidden md:table-cell align-middle">{scan.doctor_name || scan.doctorName || 'Attending Doctor'}</td>
                        <td className="py-2.5 sm:py-3.5 px-3 font-bold text-[#0091EA] hidden sm:table-cell align-middle">{scan.test_names || scan.testNames}</td>
                        <td className="py-2.5 sm:py-3.5 px-3 font-mono text-slate-500 hidden lg:table-cell align-middle">{scan.requested_date || scan.requestedDate || 'Today'}</td>
                        <td className="py-2.5 sm:py-3.5 px-3 hidden md:table-cell align-middle">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            isUrgent ? 'bg-rose-100 text-[#D32F2F] border border-rose-200' : 'bg-slate-100 text-slate-700'
                          }`}>
                            {scan.urgency || 'Normal'}
                          </span>
                        </td>
                        <td className="py-2.5 sm:py-3.5 px-2 sm:px-4 align-middle">
                          {(() => {
                            const isScanDone = scan.status === 'Completed' || scan.status === 'Done' || scan.status === 'Finalized' || scan.status === 'Prescribed'
                            return (
                              <span className={`px-2 py-1 sm:px-2.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-bold inline-flex items-center gap-1 leading-tight text-center ${
                                scan.status === 'Pending' ? 'bg-[#FFA000]/15 text-[#B76E00] border border-[#FFA000]/30' :
                                scan.status === 'In Progress' ? 'bg-[#00ACC1]/15 text-[#007C91] border border-[#00ACC1]/30' :
                                isScanDone ? 'bg-[#388E3C]/15 text-[#2E7D32] border border-[#388E3C]/30' :
                                'bg-rose-50 text-[#D32F2F]'
                              }`}>
                                <span className="break-words">{scan.status}</span>
                              </span>
                            )
                          })()}
                        </td>
                        <td className="py-2.5 sm:py-3.5 px-2 sm:px-4 text-center align-middle">
                          <div className="flex items-center justify-center gap-1">
                            {scan.status === 'Pending' && (
                              <button 
                                onClick={() => startScan(scan)}
                                className="px-2.5 sm:px-3 py-1.5 rounded-xl sm:rounded-lg bg-[#00ACC1] hover:bg-[#007C91] text-white font-bold text-[10px] sm:text-xs shadow-xs cursor-pointer w-full sm:w-auto"
                              >
                                ▶ Start
                              </button>
                            )}

                            {scan.status === 'In Progress' && (
                              <button 
                                onClick={() => openReportModal(scan, false)}
                                className="px-2.5 sm:px-3.5 py-1.5 rounded-xl sm:rounded-lg bg-[#0091EA] hover:bg-[#0080FF] text-white font-bold text-[10px] sm:text-xs shadow-xs cursor-pointer w-full sm:w-auto"
                              >
                                📝 Report
                              </button>
                            )}

                            {(scan.status === 'Completed' || scan.status === 'Done' || scan.status === 'Finalized' || scan.status === 'Prescribed') && (
                              <button 
                                onClick={() => openReportModal(scan, true)}
                                className="px-2.5 sm:px-3 py-1.5 rounded-xl sm:rounded-lg bg-[#388E3C]/10 hover:bg-[#388E3C]/20 text-[#2E7D32] border border-[#388E3C]/30 font-bold text-[10px] sm:text-xs cursor-pointer w-full sm:w-auto"
                              >
                                👁 View
                              </button>
                            )}

                            <button 
                              onClick={() => deleteScan(scan)}
                              className="px-2 py-1.5 rounded-xl sm:rounded-lg bg-rose-50 hover:bg-rose-100 text-[#D32F2F] border border-rose-200 font-bold text-[10px] sm:text-xs cursor-pointer"
                              title="Delete Order"
                            >
                              🗑
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                  {filteredScans.length === 0 && (
                    <tr>
                      <td colSpan={9} className="text-center py-8 text-slate-400">
                        No radiology scan requests match filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

        </main>
      </div>

      {/* REPORT ENTRY / VIEW MODAL */}
      {selectedScan && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-xl w-full p-6 space-y-5 shadow-2xl relative text-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg bg-sky-50 text-[#0091EA] flex items-center justify-center font-bold">🩻</span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Radiology Imaging Report</h3>
                  <p className="text-[11px] text-slate-500">Order ID: #RAD-{selectedScan.id}</p>
                </div>
              </div>
              <button onClick={() => setSelectedScan(null)} className="text-slate-400 hover:text-slate-700 font-bold p-1">✕</button>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1.5 font-mono">
              <p><strong>Patient:</strong> {selectedScan.patient_name || selectedScan.patientName} ({selectedScan.patient_id || selectedScan.patientId})</p>
              <p><strong>Ordering Doctor:</strong> {selectedScan.doctor_name || selectedScan.doctorName || 'Attending Doctor'}</p>
              <p><strong>Procedure:</strong> <span className="text-[#0091EA] font-bold">{selectedScan.test_names || selectedScan.testNames}</span></p>
            </div>

            {isViewingResults ? (
              <div className="space-y-4 text-xs">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">Radiologist Findings Summary:</span>
                  <p className="text-slate-900 font-medium whitespace-pre-wrap">{selectedScan.results_summary || 'No findings recorded.'}</p>
                </div>

                {selectedScan.attachment_url && (
                  <div className="space-y-2">
                    <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">X-Ray / DICOM Scan Image:</span>
                    <img 
                      src={selectedScan.attachment_url} 
                      alt="Scan Attachment" 
                      onClick={() => setZoomedImage(selectedScan.attachment_url || null)}
                      className="max-h-48 rounded-xl border border-slate-200 object-cover cursor-pointer hover:opacity-90 transition-opacity" 
                    />
                  </div>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                  <span className="text-[11px] text-slate-500">Reported by: <strong className="text-slate-800">{selectedScan.performed_by || techName}</strong></span>
                  <div className="flex items-center gap-2">
                    <button onClick={() => window.print()} className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold">🖨 Print Report</button>
                    <button onClick={() => setSelectedScan(null)} className="px-4 py-2 rounded-xl bg-[#0091EA] text-white font-bold">Close</button>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={saveReport} className="space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Radiology Diagnostic Findings *</label>
                  <textarea 
                    value={reportForm.results_summary}
                    onChange={e => setReportForm({ ...reportForm, results_summary: e.target.value })}
                    required
                    rows={3}
                    placeholder="Enter visual findings, anatomical observations, and radiologist impression..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-[#0091EA] focus:bg-white focus:outline-none"
                  ></textarea>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Upload X-Ray / CT Scan Image</label>
                  <input 
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-sky-100 file:text-[#0091EA]"
                  />
                  {reportForm.attachment_url && (
                    <div className="mt-2">
                      <img src={reportForm.attachment_url} className="h-20 rounded-lg border border-slate-200" alt="Preview" />
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                  <button type="button" onClick={() => setSelectedScan(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold">Cancel</button>
                  <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#0091EA] text-white font-extrabold shadow-md cursor-pointer">
                    {saving ? 'Saving...' : '✓ Complete & Dispatch to Doctor'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Image Lightbox */}
      {zoomedImage && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setZoomedImage(null)}>
          <img src={zoomedImage} className="max-h-[90vh] max-w-[90vw] rounded-2xl shadow-2xl" alt="Zoomed Scan" />
        </div>
      )}

    </div>
  )
}
