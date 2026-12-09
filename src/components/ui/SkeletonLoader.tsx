import React from 'react'

export function SkeletonCard() {
  return (
    <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs animate-pulse space-y-3">
      <div className="flex items-center justify-between">
        <div className="h-3 w-24 bg-slate-200 rounded-md" />
        <div className="w-8 h-8 rounded-xl bg-slate-200" />
      </div>
      <div className="h-7 w-32 bg-slate-200 rounded-lg" />
      <div className="h-3 w-48 bg-slate-100 rounded-md" />
    </div>
  )
}

export function SkeletonTable({ rows = 5, cols = 4 }: { rows?: number, cols?: number }) {
  return (
    <div className="border border-slate-200/80 rounded-2xl overflow-hidden bg-white shadow-xs animate-pulse">
      <div className="h-10 bg-slate-100 border-b border-slate-200" />
      <div className="divide-y divide-slate-100 p-2">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="py-3 px-4 flex items-center justify-between gap-4">
            {Array.from({ length: cols }).map((_, c) => (
              <div
                key={c}
                className="h-4 bg-slate-200 rounded-md"
                style={{ width: `${Math.max(15, 100 / cols - 5)}%` }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
