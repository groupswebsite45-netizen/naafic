import React from 'react'

export interface StatCardProps {
  title: string
  value: string | number
  subtitle?: string
  icon: string | React.ReactNode
  trend?: {
    value: string
    isPositive?: boolean
    label?: string
  }
  variant?: 'blue' | 'green' | 'amber' | 'purple' | 'rose' | 'slate'
  className?: string
  onClick?: () => void
}

export default function StatCard({
  title,
  value,
  subtitle,
  icon,
  trend,
  variant = 'blue',
  className = '',
  onClick
}: StatCardProps) {
  const variantStyles = {
    blue: {
      bg: 'bg-white',
      border: 'border-slate-200/80',
      iconBg: 'bg-sky-50 text-[#0091EA]',
      valColor: 'text-slate-900',
      glow: 'hover:border-sky-300 hover:shadow-md'
    },
    green: {
      bg: 'bg-white',
      border: 'border-slate-200/80',
      iconBg: 'bg-emerald-50 text-emerald-600',
      valColor: 'text-slate-900',
      glow: 'hover:border-emerald-300 hover:shadow-md'
    },
    amber: {
      bg: 'bg-white',
      border: 'border-slate-200/80',
      iconBg: 'bg-amber-50 text-amber-600',
      valColor: 'text-slate-900',
      glow: 'hover:border-amber-300 hover:shadow-md'
    },
    purple: {
      bg: 'bg-white',
      border: 'border-slate-200/80',
      iconBg: 'bg-purple-50 text-purple-600',
      valColor: 'text-slate-900',
      glow: 'hover:border-purple-300 hover:shadow-md'
    },
    rose: {
      bg: 'bg-white',
      border: 'border-slate-200/80',
      iconBg: 'bg-rose-50 text-rose-600',
      valColor: 'text-slate-900',
      glow: 'hover:border-rose-300 hover:shadow-md'
    },
    slate: {
      bg: 'bg-white',
      border: 'border-slate-200/80',
      iconBg: 'bg-slate-100 text-slate-700',
      valColor: 'text-slate-900',
      glow: 'hover:border-slate-300 hover:shadow-md'
    }
  }[variant]

  return (
    <div
      onClick={onClick}
      className={`p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs transition-all duration-200 ${variantStyles.glow} ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          {title}
        </span>
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg font-bold shadow-2xs ${variantStyles.iconBg}`}>
          {icon}
        </div>
      </div>

      <div className="mt-2.5">
        <div className={`text-2xl font-black font-mono tracking-tight ${variantStyles.valColor}`}>
          {value}
        </div>
        {subtitle && (
          <p className="text-xs text-slate-500 font-medium mt-0.5 truncate">
            {subtitle}
          </p>
        )}
      </div>

      {trend && (
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center gap-1.5 text-xs font-bold">
          <span className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] ${
            trend.isPositive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
          }`}>
            {trend.isPositive ? '↑' : '↓'} {trend.value}
          </span>
          {trend.label && (
            <span className="text-[11px] text-slate-400 font-medium">{trend.label}</span>
          )}
        </div>
      )}
    </div>
  )
}
