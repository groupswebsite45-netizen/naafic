'use client'

import React from 'react'

export default function AdminLoading() {
  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#F5F7FC] animate-pulse">
      {/* Sticky Navy Header Skeleton */}
      <div
        style={{
          background: 'linear-gradient(90deg, rgba(6, 27, 58, 0.94) 0%, rgba(10, 36, 77, 0.92) 55%, rgba(6, 27, 58, 0.95) 100%)',
        }}
        className="w-full h-16 px-6 flex items-center justify-between border-b border-white/10 shrink-0"
      >
        <div className="space-y-2">
          <div className="h-4 w-44 rounded-lg bg-white/20" />
          <div className="h-2.5 w-32 rounded-md bg-white/10" />
        </div>
        <div className="flex items-center gap-3">
          <div className="h-9 w-28 rounded-xl bg-white/10 hidden sm:block" />
          <div className="h-9 w-9 rounded-xl bg-white/15" />
          <div className="h-9 w-28 rounded-xl bg-white/15" />
        </div>
      </div>

      {/* Main Content Skeleton */}
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] w-full mx-auto">
        <div className="h-28 rounded-3xl bg-white border border-[#061B3A]/10 shadow-xs" />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="h-32 rounded-3xl bg-[#061B3A]/90" />
          <div className="h-32 rounded-3xl bg-[#F50078]/85" />
          <div className="h-32 rounded-3xl bg-[#061B3A]/90" />
          <div className="h-32 rounded-3xl bg-[#F50078]/85" />
        </div>

        <div className="h-72 rounded-3xl bg-white border border-[#061B3A]/10 shadow-xs p-6 space-y-4">
          <div className="h-5 w-52 rounded-lg bg-[#061B3A]/10" />
          <div className="space-y-3">
            <div className="h-10 w-full rounded-xl bg-[#061B3A]/5" />
            <div className="h-10 w-full rounded-xl bg-[#061B3A]/5" />
            <div className="h-10 w-full rounded-xl bg-[#061B3A]/5" />
          </div>
        </div>
      </div>
    </div>
  )
}
