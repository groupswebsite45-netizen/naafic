'use client'

import React, { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import { formatUserRole } from '@/lib/roleUtils'

const DEPARTMENTS = [
  {
    id: 'reception',
    name: 'Reception Desk',
    roleName: 'Receptionist',
    icon: '📋',
    href: '/reception/dashboard',
    color: 'from-emerald-500 to-teal-600',
    badge: 'Front Desk',
    desc: 'Patient check-in, vital signs, digital queue tokens, appointment booking & payments.',
  },
  {
    id: 'doctor',
    name: 'Doctor Portal',
    roleName: 'Doctor',
    icon: '👨‍⚕️',
    href: '/doctor/dashboard',
    color: 'from-violet-500 to-purple-600',
    badge: 'Clinical Care',
    desc: 'Consultations, clinical notes, diagnosis management, lab & X-Ray ordering, e-prescriptions.',
  },
  {
    id: 'lab',
    name: 'Laboratory',
    roleName: 'Lab Technician',
    icon: '🧪',
    href: '/lab/dashboard',
    color: 'from-amber-500 to-orange-600',
    badge: 'Diagnostics',
    desc: 'Pathology test queue, sample processing, diagnostic results entry & critical value alerts.',
  },
  {
    id: 'pharmacy',
    name: 'Pharmacy',
    roleName: 'Pharmacist',
    icon: '💊',
    href: '/pharmacy/dashboard',
    color: 'from-teal-500 to-emerald-600',
    badge: 'Dispensing',
    desc: 'Prescription verification, medicine dispensing, inventory management & low-stock alerts.',
  },
  {
    id: 'radiology',
    name: 'Radiology',
    roleName: 'Radiologist',
    icon: '🩻',
    href: '/radiology/dashboard',
    color: 'from-indigo-500 to-blue-600',
    badge: 'Imaging',
    desc: 'Imaging scan queue, scheduling, examination processing & radiological report authoring.',
  },
]

export default function RoleDashboardPage() {
  const { user, isAuthenticated, logout } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace('/login')
    }
  }, [isAuthenticated, router])

  const formattedRole = formatUserRole(user?.role)

  const handleLogout = () => {
    logout()
    router.push('/login')
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Navigation Header */}
      <header className="w-full border-b border-slate-800 bg-slate-900/95 backdrop-blur-md px-6 py-4 flex items-center justify-between z-10 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center text-white font-bold text-lg shadow-md">
            H
          </div>
          <div>
            <h1 className="text-base font-bold text-white tracking-tight">SOMALI AMERICAN HMS</h1>
            <p className="text-xs text-slate-400 font-medium">Hospital Department Portals</p>
          </div>
        </div>

        {/* User Profile & Logout */}
        <div className="flex items-center gap-4">
          <div className="hidden sm:flex items-center gap-3 border-r border-slate-800 pr-4">
            <div className="w-9 h-9 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 flex items-center justify-center font-bold text-xs shrink-0">
              {user?.full_name?.charAt(0) || 'U'}
            </div>
            <div className="text-left">
              <div className="text-xs font-bold text-white">{user?.full_name || 'Hospital Staff'}</div>
              <div className="text-[11px] text-blue-400 font-semibold">{formattedRole}</div>
            </div>
          </div>

          <Link
            href="/admin/dashboard"
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-all flex items-center gap-1.5"
          >
            <span>⊞</span>
            <span>Admin Control</span>
          </Link>

          <button
            onClick={handleLogout}
            className="px-3.5 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <span>🚪</span>
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-6 md:p-10 space-y-8">
        <div className="text-center space-y-2">
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
            One Patient ID • Integrated Workflow
          </span>
          <h2 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight mt-2">
            Hospital Department Workstations
          </h2>
          <p className="text-xs md:text-sm text-slate-400 max-w-2xl mx-auto">
            Select any department to access its dedicated live dashboard. All requests, patient records, and diagnostics synchronize seamlessly in real time.
          </p>
        </div>

        {/* 5 Department Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {DEPARTMENTS.map((dept) => (
            <Link
              key={dept.id}
              href={dept.href}
              className="group bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-3xl p-6 transition-all duration-300 hover:scale-[1.02] shadow-xl flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${dept.color} flex items-center justify-center text-2xl text-white shadow-lg`}>
                    {dept.icon}
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-slate-800 text-slate-300 border border-slate-700">
                    {dept.badge}
                  </span>
                </div>

                <div>
                  <h3 className="text-lg font-bold text-white group-hover:text-blue-400 transition-colors">
                    {dept.name}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                    {dept.desc}
                  </p>
                </div>
              </div>

              <div className="pt-5 mt-5 border-t border-slate-800/80 flex items-center justify-between text-xs font-bold text-blue-400 group-hover:text-blue-300">
                <span>Enter Workstation</span>
                <span className="transition-transform group-hover:translate-x-1">→</span>
              </div>
            </Link>
          ))}

          {/* Admin Overview Tile */}
          <Link
            href="/admin/dashboard"
            className="group bg-gradient-to-br from-blue-950/40 to-slate-900 border border-blue-900/40 hover:border-blue-700/60 rounded-3xl p-6 transition-all duration-300 hover:scale-[1.02] shadow-xl flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-600 flex items-center justify-center text-2xl text-white shadow-lg">
                  ⚙️
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  Master Admin
                </span>
              </div>

              <div>
                <h3 className="text-lg font-bold text-white group-hover:text-cyan-400 transition-colors">
                  General Administration
                </h3>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Hospital-wide analytics, staff user management, audit trails, and revenue oversight.
                </p>
              </div>
            </div>

            <div className="pt-5 mt-5 border-t border-slate-800/80 flex items-center justify-between text-xs font-bold text-cyan-400 group-hover:text-cyan-300">
              <span>Open Admin Center</span>
              <span className="transition-transform group-hover:translate-x-1">→</span>
            </div>
          </Link>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full py-4 text-center text-xs text-slate-500 border-t border-slate-900 bg-slate-950">
        SOMALI AMERICAN Integrated Hospital Management System &copy; 2026 &bull; All 5 Core Departments Active
      </footer>
    </div>
  )
}
