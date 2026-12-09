import React from 'react'

export interface ProgressBarProps {
  progress: number // 0 to 100
  variant?: 'green' | 'orange' | 'blue'
  label?: string
  sublabel?: string
  showPercentage?: boolean
  className?: string
  height?: number // default 10px
}

export default function ProgressBar({
  progress,
  variant = 'blue',
  label,
  sublabel,
  showPercentage = true,
  className = '',
  height = 10
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, Math.round(progress || 0)))

  const colors = {
    green: {
      bar: 'bg-emerald-500',
      text: 'text-emerald-700'
    },
    orange: {
      bar: 'bg-amber-500',
      text: 'text-amber-700'
    },
    blue: {
      bar: 'bg-[#0091EA]',
      text: 'text-[#0091EA]'
    }
  }[variant]

  return (
    <div className={`space-y-1.5 ${className}`}>
      {(label || showPercentage) && (
        <div className="flex items-center justify-between text-xs">
          {label && (
            <span className="font-bold text-slate-700 flex items-center gap-1">
              {label}
            </span>
          )}
          <div className="flex items-center gap-2">
            {sublabel && <span className="text-[11px] text-slate-500 font-medium">{sublabel}</span>}
            {showPercentage && (
              <span className={`font-mono font-black ${colors.text}`}>
                {clamped}%
              </span>
            )}
          </div>
        </div>
      )}

      <div 
        className="w-full bg-slate-200/80 rounded-full overflow-hidden shadow-inner"
        style={{ height: `${height}px` }}
      >
        <div
          className={`h-full rounded-full transition-all duration-500 ease-out ${colors.bar}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  )
}
