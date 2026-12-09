import React from 'react'

export interface EmptyStateProps {
  icon?: string | React.ReactNode
  title: string
  description?: string
  actionLabel?: string
  onAction?: () => void
  className?: string
}

export default function EmptyState({
  icon = '📋',
  title,
  description,
  actionLabel,
  onAction,
  className = ''
}: EmptyStateProps) {
  return (
    <div className={`p-10 rounded-2xl bg-white border border-dashed border-slate-200 text-center flex flex-col items-center justify-center my-4 ${className}`}>
      <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center text-2xl shadow-2xs mb-3 text-slate-600">
        {icon}
      </div>
      <h3 className="text-sm font-black text-slate-800 tracking-tight">
        {title}
      </h3>
      {description && (
        <p className="text-xs text-slate-500 max-w-sm font-medium mt-1">
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 px-4 py-2 rounded-xl bg-[#0091EA] hover:bg-[#0081cb] text-white font-extrabold text-xs shadow-md shadow-[#0091EA]/20 transition-all hover:scale-105 active:scale-95 cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  )
}
