'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Home, Bell } from 'lucide-react'
import { useAuth } from '@/lib/auth-context'
import HospitalNotificationsHub from '@/components/notifications/HospitalNotificationsHub'

export default function NotificationsPage() {
  const router = useRouter()
  const { user } = useAuth()

  const userRole = (user?.role || 'DOCTOR').toUpperCase()
  const portalName = 
    userRole === 'ADMIN' || userRole === 'SUPER_ADMIN' ? 'Hospital Admin' :
    userRole.includes('DOC') ? 'Doctor' :
    userRole.includes('RECEPT') ? 'Reception' :
    userRole.includes('NURSE') ? 'Nurse' :
    userRole.includes('PHARM') ? 'Pharmacy' :
    userRole.includes('LAB') ? 'Laboratory' :
    userRole.includes('RADIO') ? 'Radiology' : 'Hospital'

  const backRoute = 
    userRole === 'ADMIN' || userRole === 'SUPER_ADMIN' ? '/admin/dashboard' :
    userRole.includes('DOC') ? '/doctor/dashboard' :
    userRole.includes('RECEPT') ? '/reception/dashboard' :
    userRole.includes('NURSE') ? '/nurse/dashboard' :
    userRole.includes('PHARM') ? '/pharmacy/dashboard' :
    userRole.includes('LAB') ? '/lab/dashboard' :
    userRole.includes('RADIO') ? '/radiology/dashboard' : '/'

  return (
    <div className="min-h-screen bg-[#F8FAFC] p-3 sm:p-6 lg:p-8 font-['Poppins',sans-serif]">
      <div className="max-w-7xl mx-auto space-y-4 sm:space-y-6">
        {/* Navigation Breadcrumb Bar */}
        <div className="flex items-center justify-between gap-3 bg-white p-3 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
            <Link
              href={backRoute}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Dashboard</span>
            </Link>
            <span className="text-slate-300">/</span>
            <span className="text-slate-900 font-black">{portalName} Notifications</span>
          </div>
        </div>

        {/* The Unified Notifications Hub Component */}
        <HospitalNotificationsHub portalRole={userRole} portalName={portalName} />
      </div>
    </div>
  )
}
