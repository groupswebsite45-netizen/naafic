'use client'

import React, { Suspense } from 'react'
import ReceptionDashboardPage from '../dashboard/page'

export default function DynamicReceptionTabPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-400 font-bold text-xs">Loading Reception...</div>}>
      <ReceptionDashboardPage />
    </Suspense>
  )
}
