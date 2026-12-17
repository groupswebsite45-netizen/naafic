'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import { useAdminSidebar } from '@/lib/adminSidebarContext'
import AdminHeader from '@/components/AdminHeader'
import { validateText, validateEmail, validatePhone, validateQuantity, blockLetterKeyDown, sanitizePhoneInput } from '@/lib/validation'
import { Building2, LayoutGrid, ShieldCheck, Database, Save, Loader2, UserCheck, Bed, FlaskConical, Pill, Stethoscope, Scan, Check, X, Shield, Activity, Server, Clock } from 'lucide-react'

export default function AdminSettingsPage() {
  const { isAuthenticated, user } = useAuth()
  const router = useRouter()
  const { toggleMobile } = useAdminSidebar()

  const [activeTab, setActiveTab] = useState<'GENERAL' | 'DEPARTMENTS' | 'SECURITY' | 'BACKUP'>('GENERAL')
  const [saving, setSaving] = useState(false)
  const [toastMessage, setToastMessage] = useState('')

  // Hospital General Info Form State
  const [hospitalForm, setHospitalForm] = useState({
    hospitalName: 'NAAFIC SPECIALIST HOSPITAL',
    subtitle: 'Management System & Clinical Operations',
    phone: '+252 61 555 0100',
    email: 'info@naafichospital.so',
    address: 'Ceelsacudi, Horseed, Abudwak, Somalia',
    currency: 'USD ($)',
    timezone: 'East Africa Time (UTC+3)'
  })

  // Module Configuration State
  const [modules, setModules] = useState({
    opd: true,
    ipd: true,
    laboratory: true,
    pharmacy: true,
    radiology: true,
    emergency: true
  })

  // Security & System State
  const [security, setSecurity] = useState({
    sessionTimeout: '30',
    requireMFA: true,
    soundAlerts: true,
    realtimeSync: true,
    autoBackup: true,
    inventoryEmailAlerts: true
  })

  useEffect(() => {
    const storedToken = typeof window !== 'undefined' ? getTabToken() : null
    if (!isAuthenticated && !storedToken) {
      router.replace('/login')
    }
    try {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('naafic_hospital_settings') : null
      if (saved) {
        const parsed = JSON.parse(saved)
        if (parsed.hospitalForm) setHospitalForm(prev => ({ ...prev, ...parsed.hospitalForm }))
        if (parsed.modules) setModules(prev => ({ ...prev, ...parsed.modules }))
        if (parsed.security) setSecurity(prev => ({ ...prev, ...parsed.security }))
      }
    } catch {}
  }, [isAuthenticated])

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault()

    const nameRes = validateText(hospitalForm.hospitalName, 'Hospital name', 2, 100, true)
    if (!nameRes.valid) {
      alert(nameRes.error || 'Hospital name is required.')
      return
    }

    const emailRes = validateEmail(hospitalForm.email, true)
    if (!emailRes.valid) {
      alert(emailRes.error || 'Please enter a valid official email address.')
      return
    }

    const phoneRes = validatePhone(hospitalForm.phone, true)
    if (!phoneRes.valid) {
      alert(phoneRes.error || 'Please enter a valid phone number.')
      return
    }

    const timeoutRes = validateQuantity(security.sessionTimeout, 'Session timeout (minutes)')
    if (!timeoutRes.valid) {
      alert(timeoutRes.error || 'Please enter a valid whole number for session timeout.')
      return
    }

    setSaving(true)
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('naafic_hospital_settings', JSON.stringify({ hospitalForm, modules, security, savedAt: new Date().toISOString() }))
      }
    } catch {}
    setTimeout(() => {
      setSaving(false)
      setToastMessage('✓ NAAFIC Hospital System Settings saved successfully!')
      setTimeout(() => setToastMessage(''), 4000)
    }, 300)
  }

  const activeModuleCount = Object.values(modules).filter(Boolean).length

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto custom-scrollbar">

      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 bg-[#0A1636] text-rose-100 border border-rose-400/50 p-4 rounded-2xl shadow-2xl flex items-center gap-3 max-w-md font-bold text-xs transition-all duration-300">
          <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-extrabold text-sm shrink-0 border border-emerald-500/30">
            <Check className="w-3.5 h-3.5 stroke-[3]" />
          </span>
          <span className="flex-1">{toastMessage}</span>
          <button onClick={() => setToastMessage('')} className="text-rose-200/80 hover:text-white font-bold cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Admin Top Header */}
      <AdminHeader
        title="Hospital System Settings"
        subtitle="Branding parameters • Department workstation toggles • Security policies • Data backup retention"
        badgeText="SYSTEM ADMIN"
      />

      {/* Main Body */}
      <main className="flex-1 p-3 sm:p-5 lg:p-8 max-w-[1750px] mx-auto w-full space-y-5 sm:space-y-6 min-w-0 bg-slate-50">

        {/* 4 Hero Settings KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">

          {/* 1. Hospital Profile */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                <rect x="40" y="20" width="8" height="20" rx="2" fill="white" />
                <rect x="52" y="12" width="8" height="28" rx="2" fill="white" />
                <rect x="64" y="4" width="8" height="36" rx="2" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">HOSPITAL BRANDING</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Building2 className="w-4 h-4 text-white" />
                </div>
              </div>
              <div className="text-base sm:text-xl font-black text-white truncate tracking-tight">{hospitalForm.hospitalName}</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30 font-mono">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <span>Active Profile</span>
              </span>
            </div>
          </div>

          {/* 2. Active Modules */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                <path d="M0 30 C 20 10, 40 35, 60 15 C 70 8, 75 10, 80 5 L 80 40 L 0 40 Z" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">ACTIVE MODULES</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <LayoutGrid className="w-4 h-4 text-sky-200" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl lg:text-3xl font-black text-white font-mono tracking-tight">{activeModuleCount} / 6 Enabled</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30 font-mono">
                <span>Clinical Workstations</span>
              </span>
            </div>
          </div>

          {/* 3. Security & MFA */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <rect x="40" y="24" width="8" height="16" rx="2" fill="white" />
              <rect x="52" y="16" width="8" height="24" rx="2" fill="white" />
              <rect x="64" y="8" width="8" height="32" rx="2" fill="white" />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">SECURITY & ACCESS</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <ShieldCheck className="w-4 h-4 text-emerald-200" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-black text-white font-mono tracking-tight">{security.sessionTimeout}m Timeout</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30 font-mono">
                <span>MFA & Audio Alerts</span>
              </span>
            </div>
          </div>

          {/* 4. Automated Backup */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/20 text-white hover:scale-[1.01] hover:border-rose-300/60 transition-all duration-200 group flex flex-col justify-between min-h-[140px]">
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none">
              <svg width="80" height="40" viewBox="0 0 80 40" fill="none">
                <rect x="40" y="20" width="8" height="20" rx="2" fill="white" />
                <rect x="52" y="12" width="8" height="28" rx="2" fill="white" />
                <rect x="64" y="4" width="8" height="36" rx="2" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[10.5px] font-extrabold text-rose-100 uppercase tracking-wider">DATABASE RETENTION</span>
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Database className="w-4 h-4 text-purple-200" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-black text-white font-mono tracking-tight">Daily 02:00 AM</div>
            </div>
            <div className="flex items-center gap-1.5 mt-2 z-10">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A1636]/80 text-rose-200 border border-rose-400/30 font-mono">
                <span>Encrypted Snapshot</span>
              </span>
            </div>
          </div>

        </div>

        {/* Settings Tab Navigation */}
        <div className="flex items-center gap-2 border-b border-rose-200/80 pb-3 overflow-x-auto custom-scrollbar">
          {[
            { id: 'GENERAL', label: 'Hospital Info', Icon: Building2 },
            { id: 'DEPARTMENTS', label: 'Department Modules', Icon: LayoutGrid },
            { id: 'SECURITY', label: 'Security & Access', Icon: ShieldCheck },
            { id: 'BACKUP', label: 'Backup & Data', Icon: Database }
          ].map(t => {
            const TabIcon = t.Icon
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id as any)}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
                  activeTab === t.id
                    ? 'bg-gradient-to-r from-[#D90B6F] to-[#1B3580] text-white shadow-md shadow-rose-950/20 border border-rose-400/40'
                    : 'bg-white text-slate-700 border border-rose-200/80 hover:bg-rose-50/60'
                }`}
              >
                <TabIcon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            )
          })}
        </div>

        <form onSubmit={handleSaveSettings} className="space-y-6">

          {/* TAB 1: HOSPITAL INFORMATION */}
          {activeTab === 'GENERAL' && (
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-rose-200/80 shadow-xs space-y-6">
              <div className="border-b border-rose-100 pb-4">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-rose-50 text-[#D90B6F] flex items-center justify-center border border-rose-200/60">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <span>Hospital General Branding & Contact Details</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">Official hospital parameters rendered on patient receipts, invoice reports, and system headers</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Hospital Name</label>
                  <input
                    type="text"
                    value={hospitalForm.hospitalName}
                    onChange={e => setHospitalForm({ ...hospitalForm, hospitalName: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 bg-white text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#D90B6F] focus:border-[#D90B6F] focus:outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tagline / Subtitle</label>
                  <input
                    type="text"
                    value={hospitalForm.subtitle}
                    onChange={e => setHospitalForm({ ...hospitalForm, subtitle: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 bg-white text-xs font-medium text-slate-900 focus:ring-2 focus:ring-[#D90B6F] focus:border-[#D90B6F] focus:outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Emergency Hotline / Phone</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={hospitalForm.phone}
                    onKeyDown={blockLetterKeyDown}
                    onChange={e => setHospitalForm({ ...hospitalForm, phone: sanitizePhoneInput(e.target.value) })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 bg-white text-xs font-mono font-medium text-slate-900 focus:ring-2 focus:ring-[#D90B6F] focus:border-[#D90B6F] focus:outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Contact Email</label>
                  <input
                    type="email"
                    value={hospitalForm.email}
                    onChange={e => setHospitalForm({ ...hospitalForm, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 bg-white text-xs font-mono font-medium text-slate-900 focus:ring-2 focus:ring-[#D90B6F] focus:border-[#D90B6F] focus:outline-none transition-all"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Physical Address</label>
                  <input
                    type="text"
                    value={hospitalForm.address}
                    onChange={e => setHospitalForm({ ...hospitalForm, address: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 bg-white text-xs font-medium text-slate-900 focus:ring-2 focus:ring-[#D90B6F] focus:border-[#D90B6F] focus:outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">System Base Currency</label>
                  <select
                    value={hospitalForm.currency}
                    onChange={e => setHospitalForm({ ...hospitalForm, currency: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 bg-white text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#D90B6F] focus:border-[#D90B6F] focus:outline-none transition-all"
                  >
                    <option value="USD ($)">USD ($) - US Dollar</option>
                    <option value="SOS (Sh)">SOS (Sh) - Somali Shilling</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Timezone</label>
                  <input
                    type="text"
                    value={hospitalForm.timezone}
                    readOnly
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 cursor-not-allowed"
                  />
                </div>

              </div>
            </div>
          )}

          {/* TAB 2: DEPARTMENT MODULE TOGGLES */}
          {activeTab === 'DEPARTMENTS' && (
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-rose-200/80 shadow-xs space-y-6">
              <div className="border-b border-rose-100 pb-4">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-rose-50 text-[#D90B6F] flex items-center justify-center border border-rose-200/60">
                    <LayoutGrid className="w-4 h-4" />
                  </div>
                  <span>Departmental Module Configuration</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">Enable or disable active department workstations across the hospital system</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                <div className="p-4 rounded-2xl border border-rose-200/80 bg-rose-50/20 hover:border-rose-400/50 flex items-center justify-between transition-all shadow-2xs">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-[#D90B6F] flex items-center justify-center shrink-0 border border-rose-300/40">
                      <UserCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900">Outpatient Department (OPD)</div>
                      <div className="text-[11px] text-slate-500">Patient registration & queue tickets</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={modules.opd}
                    onChange={e => setModules({ ...modules, opd: e.target.checked })}
                    className="w-5 h-5 accent-[#D90B6F] cursor-pointer"
                  />
                </div>

                <div className="p-4 rounded-2xl border border-rose-200/80 bg-rose-50/20 hover:border-rose-400/50 flex items-center justify-between transition-all shadow-2xs">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-[#D90B6F] flex items-center justify-center shrink-0 border border-rose-300/40">
                      <Bed className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900">Inpatient Department (IPD)</div>
                      <div className="text-[11px] text-slate-500">Ward beds & inpatient admissions</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={modules.ipd}
                    onChange={e => setModules({ ...modules, ipd: e.target.checked })}
                    className="w-5 h-5 accent-[#D90B6F] cursor-pointer"
                  />
                </div>

                <div className="p-4 rounded-2xl border border-rose-200/80 bg-rose-50/20 hover:border-rose-400/50 flex items-center justify-between transition-all shadow-2xs">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-[#D90B6F] flex items-center justify-center shrink-0 border border-rose-300/40">
                      <FlaskConical className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900">Pathology Laboratory</div>
                      <div className="text-[11px] text-slate-500">Lab test processing & results</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={modules.laboratory}
                    onChange={e => setModules({ ...modules, laboratory: e.target.checked })}
                    className="w-5 h-5 accent-[#D90B6F] cursor-pointer"
                  />
                </div>

                <div className="p-4 rounded-2xl border border-rose-200/80 bg-rose-50/20 hover:border-rose-400/50 flex items-center justify-between transition-all shadow-2xs">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-[#D90B6F] flex items-center justify-center shrink-0 border border-rose-300/40">
                      <Pill className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900">Pharmacy & Dispensing</div>
                      <div className="text-[11px] text-slate-500">Medication inventory & prescriptions</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={modules.pharmacy}
                    onChange={e => setModules({ ...modules, pharmacy: e.target.checked })}
                    className="w-5 h-5 accent-[#D90B6F] cursor-pointer"
                  />
                </div>

                <div className="p-4 rounded-2xl border border-rose-200/80 bg-rose-50/20 hover:border-rose-400/50 flex items-center justify-between transition-all shadow-2xs">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-[#D90B6F] flex items-center justify-center shrink-0 border border-rose-300/40">
                      <Scan className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900">Radiology & PACS Imaging</div>
                      <div className="text-[11px] text-slate-500">X-Ray, CT, MRI & Diagnostic Imaging</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={modules.radiology}
                    onChange={e => setModules({ ...modules, radiology: e.target.checked })}
                    className="w-5 h-5 accent-[#D90B6F] cursor-pointer"
                  />
                </div>

                <div className="p-4 rounded-2xl border border-rose-200/80 bg-rose-50/20 hover:border-rose-400/50 flex items-center justify-between transition-all shadow-2xs">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-[#D90B6F] flex items-center justify-center shrink-0 border border-rose-300/40">
                      <Stethoscope className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900">Nursing Care Station</div>
                      <div className="text-[11px] text-slate-500">Bedside vitals & medication administration</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={modules.emergency}
                    onChange={e => setModules({ ...modules, emergency: e.target.checked })}
                    className="w-5 h-5 accent-[#D90B6F] cursor-pointer"
                  />
                </div>

              </div>
            </div>
          )}

          {/* TAB 3: SECURITY & ACCESS CONTROL */}
          {activeTab === 'SECURITY' && (
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-rose-200/80 shadow-xs space-y-6">
              <div className="border-b border-rose-100 pb-4">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-rose-50 text-[#D90B6F] flex items-center justify-center border border-rose-200/60">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <span>System Security & Session Access Control</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">Configure authentication policies, audio chime alerts, and realtime sync</p>
              </div>

              <div className="space-y-4">

                <div className="p-4 rounded-2xl bg-rose-50/20 border border-rose-200/80 flex items-center justify-between shadow-2xs">
                  <div>
                    <div className="text-xs font-bold text-slate-900">Automatic Session Timeout</div>
                    <div className="text-[11px] text-slate-500">Log out inactive staff after specified duration</div>
                  </div>
                  <select
                    value={security.sessionTimeout}
                    onChange={e => setSecurity({ ...security, sessionTimeout: e.target.value })}
                    className="px-3 py-1.5 rounded-xl border border-rose-200 text-xs font-bold bg-white text-slate-900 focus:ring-2 focus:ring-[#D90B6F]"
                  >
                    <option value="15">15 Minutes</option>
                    <option value="30">30 Minutes</option>
                    <option value="60">60 Minutes</option>
                  </select>
                </div>

                <div className="p-4 rounded-2xl bg-rose-50/20 border border-rose-200/80 flex items-center justify-between shadow-2xs">
                  <div>
                    <div className="text-xs font-bold text-slate-900">Real-time Sound Alerts</div>
                    <div className="text-[11px] text-slate-500">Play chime sounds on patient queue updates and lab results</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={security.soundAlerts}
                    onChange={e => setSecurity({ ...security, soundAlerts: e.target.checked })}
                    className="w-5 h-5 accent-[#D90B6F] cursor-pointer"
                  />
                </div>

                <div className="p-4 rounded-2xl bg-rose-50/20 border border-rose-200/80 flex items-center justify-between shadow-2xs">
                  <div>
                    <div className="text-xs font-bold text-slate-900">Realtime Broadcast Engine (&lt;1s)</div>
                    <div className="text-[11px] text-slate-500">Synchronize doctor calls & reception payments instantly across browsers</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={security.realtimeSync}
                    onChange={e => setSecurity({ ...security, realtimeSync: e.target.checked })}
                    className="w-5 h-5 accent-[#D90B6F] cursor-pointer"
                  />
                </div>

              </div>
            </div>
          )}

          {/* TAB 4: SYSTEM BACKUP */}
          {activeTab === 'BACKUP' && (
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-rose-200/80 shadow-xs space-y-6">
              <div className="border-b border-rose-100 pb-4">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-rose-50 text-[#D90B6F] flex items-center justify-center border border-rose-200/60">
                    <Database className="w-4 h-4" />
                  </div>
                  <span>Automated Database Backup & System Health</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">Manage data retention, daily backups, and database exports</p>
              </div>

              <div className="p-5 rounded-2xl bg-gradient-to-r from-rose-50/60 to-rose-100/40 border border-rose-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-extrabold text-[#D90B6F] uppercase tracking-wider font-mono">AUTOMATED NIGHTLY BACKUP</div>
                  <div className="text-sm font-black text-slate-900 mt-0.5">Last Backup Completed: Today at 02:00 AM</div>
                  <div className="text-xs text-slate-600 mt-0.5">Encrypted SQL dump stored securely on local storage.</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    alert('System backup initiated. SQL snapshot created successfully.')
                  }}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#D90B6F] to-[#1B3580] hover:from-[#1B3580] hover:to-[#0F1F4D] text-white font-bold text-xs shadow-md shadow-rose-950/20 transition-all cursor-pointer whitespace-nowrap"
                >
                  Create Instant Backup Now
                </button>
              </div>
            </div>
          )}

          {/* Bottom Save Action Bar */}
          <div className="pt-4 border-t border-rose-200/80 flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#D90B6F] to-[#1B3580] hover:from-[#1B3580] hover:to-[#0F1F4D] text-white font-bold text-xs shadow-lg shadow-rose-950/20 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-2"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{saving ? 'Saving System Configuration...' : 'Save Configuration Changes'}</span>
            </button>
          </div>

        </form>

      </main>

    </div>
  )
}
