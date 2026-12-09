'use client'

import React, { useState, useEffect } from 'react'
import { User, Stethoscope, Shield, Pill, FlaskConical, Activity, HeartPulse } from 'lucide-react'

interface UserAvatarProps {
  src?: string | null
  name?: string
  role?: 'DOCTOR' | 'NURSE' | 'ADMIN' | 'RECEPTIONIST' | 'LAB_TECHNICIAN' | 'PHARMACIST' | 'RADIOLOGIST' | 'PATIENT' | string
  gender?: 'Male' | 'Female' | string
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'custom'
  customSizeClass?: string
  className?: string
  showStatus?: boolean
  statusColor?: string
  alt?: string
}

export default function UserAvatar({
  src,
  name = '',
  role = 'PATIENT',
  gender,
  size = 'md',
  customSizeClass = '',
  className = '',
  showStatus = false,
  statusColor = 'bg-emerald-500',
  alt = 'Avatar'
}: UserAvatarProps) {
  const [mounted, setMounted] = useState(false)
  const [imgError, setImgError] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    setImgError(false)
  }, [src])

  // Determine size classes
  const sizeClasses = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-12 h-12 text-base',
    xl: 'w-16 h-16 text-lg',
    '2xl': 'w-20 h-20 text-xl',
    custom: customSizeClass
  }[size] || 'w-10 h-10 text-sm'

  // Extract up to 2 initials cleanly
  const getInitials = (text: string) => {
    if (!text) return ''
    const clean = text.replace(/^(Dr\.|Mr\.|Mrs\.|Ms\.|RN|Dr)\s+/i, '').trim()
    const parts = clean.split(/\s+/).filter(Boolean)
    if (parts.length === 0) return text.slice(0, 2).toUpperCase()
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  }

  const initials = getInitials(name)

  // Color schemes and vector icon based on role
  const getTheme = () => {
    const r = (role || '').toUpperCase()
    if (r.includes('DOC')) {
      return {
        gradient: 'from-[#0a192f] via-[#0f2d59] to-[#1e40af]',
        ring: 'ring-blue-200',
        text: 'text-cyan-200',
        border: 'border-cyan-500/30',
        Icon: Stethoscope
      }
    }
    if (r.includes('NURSE')) {
      return {
        gradient: 'from-[#004d40] via-[#00695c] to-[#00897b]',
        ring: 'ring-teal-200',
        text: 'text-teal-200',
        border: 'border-teal-400/30',
        Icon: HeartPulse
      }
    }
    if (r.includes('ADMIN')) {
      return {
        gradient: 'from-[#0b1e3d] via-[#122e5d] to-[#1e40af]',
        ring: 'ring-slate-300',
        text: 'text-cyan-200',
        border: 'border-cyan-400/30',
        Icon: Shield
      }
    }
    if (r.includes('RECEPT')) {
      return {
        gradient: 'from-[#0a192f] via-[#0f2d59] to-[#1e40af]',
        ring: 'ring-sky-200',
        text: 'text-cyan-200',
        border: 'border-cyan-400/30',
        Icon: User
      }
    }
    if (r.includes('LAB') || r.includes('TECH')) {
      return {
        gradient: 'from-[#4a148c] via-[#6a1b9a] to-[#8e24aa]',
        ring: 'ring-purple-200',
        text: 'text-purple-200',
        border: 'border-purple-400/30',
        Icon: FlaskConical
      }
    }
    if (r.includes('PHARM')) {
      return {
        gradient: 'from-[#e65100] via-[#f57c00] to-[#ff9800]',
        ring: 'ring-amber-200',
        text: 'text-amber-100',
        border: 'border-amber-400/30',
        Icon: Pill
      }
    }
    if (r.includes('RAD') || r.includes('XRAY')) {
      return {
        gradient: 'from-[#01579b] via-[#0277bd] to-[#0288d1]',
        ring: 'ring-sky-200',
        text: 'text-sky-100',
        border: 'border-sky-400/30',
        Icon: Activity
      }
    }
    // Default / Patient
    return {
      gradient: 'from-[#0a192f] via-[#0f2d59] to-[#1e40af]',
      ring: 'ring-slate-200',
      text: 'text-cyan-200',
      border: 'border-cyan-500/25',
      Icon: User
    }
  }

  const theme = getTheme()
  const RoleIcon = theme.Icon

  // Is valid real professional photo (not a cartoon sticker)
  const isRealPhoto = src && typeof src === 'string' && (src.startsWith('data:image') || src.includes('.jpg') || src.includes('.jpeg') || src.includes('.webp') || src.includes('doctor_') || src.includes('admin_')) && !src.includes('sticker') && !src.includes('cartoon') && !src.includes('avatar5')

  // Clean Default Real Vector Avatar SVG with Hospital Gradient
  const renderVectorFallback = () => (
    <div
      suppressHydrationWarning
      className={`w-full h-full flex flex-col items-center justify-center bg-gradient-to-br ${theme.gradient} ${theme.text} font-black select-none tracking-tight shadow-inner`}
    >
      {initials ? (
        <span suppressHydrationWarning className="font-extrabold tracking-wider">{initials}</span>
      ) : (
        <RoleIcon className="w-1/2 h-1/2 opacity-90" />
      )}
    </div>
  )

  return (
    <div
      suppressHydrationWarning
      className={`relative shrink-0 rounded-2xl overflow-hidden border ${theme.border} shadow-sm ${sizeClasses} ${className}`}
    >
      {mounted && isRealPhoto && !imgError ? (
        <img
          src={src}
          alt={alt || name || 'User Profile'}
          onError={() => setImgError(true)}
          className="w-full h-full object-cover rounded-2xl"
        />
      ) : (
        renderVectorFallback()
      )}

      {showStatus && (
        <span
          className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ${statusColor} ring-2 ring-white`}
          title="Active Status"
        />
      )}
    </div>
  )
}
