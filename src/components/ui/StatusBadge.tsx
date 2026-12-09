import React from 'react'

export type BadgeVariant = 'green' | 'blue' | 'orange' | 'yellow' | 'red' | 'gray'

export interface StatusBadgeProps {
  status: string
  variant?: BadgeVariant
  icon?: string
  className?: string
  size?: 'sm' | 'md'
}

export function getStatusBadgeVariant(statusStr: string): BadgeVariant {
  const s = String(statusStr || '').toUpperCase().trim()
  if (s.includes('COMPLETED') || s.includes('FULLY DISPENSED') || s === 'DELIVERED' || s === 'ACTIVE' || s === 'IN STOCK' || s === 'VERIFIED') {
    return 'green'
  }
  if (s === 'PAID' || s === 'PAID IN FULL' || s.includes('SETTLED') || s === 'AVAILABLE') {
    return 'blue'
  }
  if (s.includes('PARTIAL') || s.includes('AWAITING') || s === 'LOW STOCK' || s === 'IN PROGRESS') {
    return 'orange'
  }
  if (s.includes('PENDING') || s === 'UNPAID' || s === 'QUEUED') {
    return 'yellow'
  }
  if (s.includes('CANCEL') || s.includes('EXPIRED') || s.includes('SHORTAGE') || s.includes('OUT OF STOCK') || s === 'REJECTED') {
    return 'red'
  }
  return 'gray'
}

export default function StatusBadge({
  status,
  variant,
  icon,
  className = '',
  size = 'md'
}: StatusBadgeProps) {
  const determinedVariant = variant || getStatusBadgeVariant(status)

  const variantStyles: Record<BadgeVariant, { bg: string, text: string, border: string, defaultIcon: string }> = {
    green: {
      bg: 'bg-emerald-50',
      text: 'text-emerald-800',
      border: 'border-emerald-200',
      defaultIcon: '✓'
    },
    blue: {
      bg: 'bg-sky-50',
      text: 'text-sky-800',
      border: 'border-sky-200',
      defaultIcon: '💳'
    },
    orange: {
      bg: 'bg-amber-50',
      text: 'text-amber-900',
      border: 'border-amber-200',
      defaultIcon: '⏳'
    },
    yellow: {
      bg: 'bg-yellow-50',
      text: 'text-yellow-900',
      border: 'border-yellow-200',
      defaultIcon: '⏳'
    },
    red: {
      bg: 'bg-rose-50',
      text: 'text-rose-800',
      border: 'border-rose-200',
      defaultIcon: '✕'
    },
    gray: {
      bg: 'bg-slate-100',
      text: 'text-slate-700',
      border: 'border-slate-200',
      defaultIcon: '•'
    }
  }

  const v = variantStyles[determinedVariant]
  const iconToDisplay = icon !== undefined ? icon : v.defaultIcon
  const paddingClass = size === 'sm' ? 'px-2 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[10px]'

  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-extrabold uppercase tracking-wider border shadow-2xs ${v.bg} ${v.text} ${v.border} ${paddingClass} ${className}`}>
      {iconToDisplay && <span>{iconToDisplay}</span>}
      <span>{status}</span>
    </span>
  )
}
