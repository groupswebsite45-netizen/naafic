'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import userService from '@/services/userService'
import { formatUserRole, parseUserRole, getRoleRoute } from '@/lib/roleUtils'
import { validateGmailAddress } from '@/lib/emailValidation'
import { validateText, validateEmail, validatePhone, validateSelect, sanitizeNameInput, blockNumberKeyDown, sanitizePhoneInput, blockLetterKeyDown, validateSomaliPhone } from '@/lib/validation'
import PhoneInput from '@/components/ui/PhoneInput'
import { UserType } from '@/types'
import { useAdminSidebar } from '@/lib/adminSidebarContext'
import { adminCache } from '@/lib/adminCache'
import { Stethoscope, Lock, Users, ShieldCheck, Zap, AlertTriangle, Eye, EyeOff, Pencil, X, Check, Camera, Upload, Trash2 } from 'lucide-react'

import AdminHeader from '@/components/AdminHeader'

export default function UserManagementPage() {
  const { user: currentUser, isAuthenticated, isAdmin, impersonateUser, updateUserProfile, fetchCurrentUser, logout } = useAuth()
  const router = useRouter()
  const { toggleMobile } = useAdminSidebar()

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [usersList, setUsersList] = useState<UserType[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  // Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [sortBy, setSortBy] = useState('id-asc')

  // Pagination
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  // Modals
  const [showAddEditModal, setShowAddEditModal] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [selectedUser, setSelectedUser] = useState<UserType | null>(null)
  const [showViewModal, setShowViewModal] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)

  // Custom Doctor Type Dropdown State
  const [docTypeDropdownOpen, setDocTypeDropdownOpen] = useState(false)
  const [docTypeSearch, setDocTypeSearch] = useState('')

  // Form State
  const [userForm, setUserForm] = useState({
    id: 0,
    name: '',
    email: '',
    phone: '',
    role: 'Doctor',
    specialization: 'General',
    status: 'Active',
    avatar_url: '',
    password: ''
  })

  // Gmail Validation & Verification State
  const [gmailStatus, setGmailStatus] = useState<'IDLE' | 'CHECKING' | 'VALID' | 'INVALID'>('IDLE')
  const [gmailErrorMsg, setGmailErrorMsg] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  // Profile Photo Upload State (stored directly in MySQL as optimized Base64 Data URI)
  const avatarInputRef = useRef<HTMLInputElement | null>(null)
  const [avatarProcessing, setAvatarProcessing] = useState(false)
  const [avatarError, setAvatarError] = useState('')

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setAvatarError('')
    if (!file.type.startsWith('image/')) {
      setAvatarError('Please select a valid image file (PNG, JPG, WebP, or GIF).')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setAvatarError('Image file must be smaller than 10 MB.')
      return
    }

    setAvatarProcessing(true)
    const reader = new FileReader()
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : ''
      if (!rawDataUrl) {
        setAvatarError('Failed to read selected image.')
        setAvatarProcessing(false)
        return
      }

      const img = new Image()
      img.onload = () => {
        try {
          const targetSize = 320
          const canvas = document.createElement('canvas')
          canvas.width = targetSize
          canvas.height = targetSize
          const ctx = canvas.getContext('2d')
          if (!ctx) {
            setUserForm(prev => ({ ...prev, avatar_url: rawDataUrl }))
            setAvatarProcessing(false)
            return
          }

          // White background for transparent PNGs
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, targetSize, targetSize)

          // Center-crop to square so portrait/landscape photos never stretch
          const minSide = Math.min(img.width, img.height)
          const sx = (img.width - minSide) / 2
          const sy = (img.height - minSide) / 2
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize)

          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.86)
          setUserForm(prev => ({ ...prev, avatar_url: compressedDataUrl }))
        } catch {
          setUserForm(prev => ({ ...prev, avatar_url: rawDataUrl }))
        } finally {
          setAvatarProcessing(false)
        }
      }
      img.onerror = () => {
        setAvatarError('Could not process this image file. Please try another photo.')
        setAvatarProcessing(false)
      }
      img.src = rawDataUrl
    }
    reader.onerror = () => {
      setAvatarError('Failed to read selected image file.')
      setAvatarProcessing(false)
    }
    reader.readAsDataURL(file)
  }

  // Real-time Somali Phone Validation
  const phoneValidation = useMemo(() => {
    const raw = (userForm.phone || '').trim()
    if (!raw) {
      return { valid: true, error: '' }
    }
    const val = validateSomaliPhone(raw, false)
    return { valid: val.valid, error: val.error || '' }
  }, [userForm.phone])

  // Real-time Password Requirements & Strength
  const passwordChecks = useMemo(() => {
    const pwd = userForm.password || ''
    const hasMinLen = pwd.length >= 8
    const hasUpper = /[A-Z]/.test(pwd)
    const hasLower = /[a-z]/.test(pwd)
    const hasNumber = /[0-9]/.test(pwd)
    const hasSpecial = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(pwd)

    const satisfiedCount = [hasMinLen, hasUpper, hasLower, hasNumber, hasSpecial].filter(Boolean).length

    let strength: 'POOR' | 'NORMAL' | 'STRONG' = 'POOR'
    let scorePercent = 0

    if (!pwd) {
      strength = 'POOR'
      scorePercent = 0
    } else if (satisfiedCount <= 2 || pwd.length < 8) {
      strength = 'POOR'
      scorePercent = Math.max(20, (satisfiedCount / 5) * 35)
    } else if (satisfiedCount === 3 || satisfiedCount === 4) {
      strength = 'NORMAL'
      scorePercent = 65
    } else if (satisfiedCount === 5) {
      strength = 'STRONG'
      scorePercent = pwd.length >= 10 ? 100 : 85
    }

    const isAllSatisfied = hasMinLen && hasUpper && hasLower && hasNumber && hasSpecial

    return {
      hasMinLen,
      hasUpper,
      hasLower,
      hasNumber,
      hasSpecial,
      satisfiedCount,
      strength,
      scorePercent,
      isAllSatisfied
    }
  }, [userForm.password])

  // Debounced Backend Gmail Verification Effect (400ms delay)
  useEffect(() => {
    if (isEditing) {
      setGmailStatus('VALID')
      setGmailErrorMsg('')
      return
    }

    const cleanEmail = (userForm.email || '').trim().toLowerCase()
    if (!cleanEmail) {
      setGmailStatus('IDLE')
      setGmailErrorMsg('')
      return
    }

    setGmailStatus('CHECKING')
    setGmailErrorMsg('')

    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/v1/auth/verify-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail })
        })

        const data = await res.json()
        if (res.ok && data.verified) {
          setGmailStatus('VALID')
          setGmailErrorMsg('')
        } else {
          setGmailStatus('INVALID')
          setGmailErrorMsg(data.detail || 'Invalid Gmail address.')
        }
      } catch (err: any) {
        setGmailStatus('INVALID')
        setGmailErrorMsg('Invalid Gmail address.')
      }
    }, 400)

    return () => clearTimeout(timer)
  }, [userForm.email, isEditing])

  // Allowed Roles for User Creation
  const CREATION_ROLES = [
    'Doctor',
    'Receptionist',
    'Lab Technician',
    'Radiologist',
    'Nurse',
    'Pharmacist',
    'Admin'
  ]

  // Doctor Types / Specializations (Only appears when Role === Doctor)
  const DOCTOR_TYPES = [
    'General',
    'General Surgeon',
    'Emergency Medicine Physician',
    'Cardiologist',
    'Neurologist',
    'Gastroenterologist',
    'Nephrologist',
    'Pulmonologist',
    'Endocrinologist',
    'Pediatrician',
    'Obstetrician / Gynecologist (OB/GYN)',
    'Orthopedic Surgeon',
    'Dermatologist',
    'Ophthalmologist',
    'Psychiatrist',
    'Oncologist',
    'Anesthesiologist',
    'Radiologist',
    'Urologist',
    'ENT Specialist (Otolaryngologist)',
    'Rheumatologist',
    'Hematologist',
    'Pathologist',
    'Allergist / Immunologist'
  ]

  const filteredDoctorTypes = useMemo(() => {
    if (!docTypeSearch.trim()) return DOCTOR_TYPES
    return DOCTOR_TYPES.filter(t => t.toLowerCase().includes(docTypeSearch.toLowerCase().trim()))
  }, [docTypeSearch])

  // Presets
  const avatarPresets = [
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=250',
    'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&q=80&w=250',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=250',
    'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&q=80&w=250',
    'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&q=80&w=250',
    'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&q=80&w=250'
  ]

  useEffect(() => {
    const storedToken = typeof window !== 'undefined' ? getTabToken() : null
    if (!isAuthenticated && !storedToken) {
      router.replace('/login')
    } else {
      loadUsers()
    }
  }, [isAuthenticated])

  const loadUsers = async () => {
    const cached = adminCache.getAny<UserType[]>('admin_users_list')
    if (cached && Array.isArray(cached) && cached.length > 0) {
      setUsersList(cached)
    } else {
      setLoading(true)
    }
    try {
      const data = await userService.getUsers()
      if (Array.isArray(data)) {
        setUsersList(data)
        adminCache.set('admin_users_list', data)
      }
    } catch (err) {
      console.error('Error loading users:', err)
    } finally {
      setLoading(false)
    }
  }

  // Metrics
  const metricStats = useMemo(() => {
    const total = usersList.length
    const active = usersList.filter(u => u.status === 'Active' || (u.is_active && u.status !== 'Locked' && u.status !== 'Inactive')).length
    const inactive = usersList.filter(u => u.status === 'Inactive' || (!u.is_active && u.status !== 'Locked')).length
    const locked = usersList.filter(u => u.status === 'Locked').length
    return { total, active, inactive, locked }
  }, [usersList])

  // Filtered & Sorted Users
  const filteredUsers = useMemo(() => {
    let result = [...usersList]

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(u =>
        (u.full_name && u.full_name.toLowerCase().includes(q)) ||
        (u.name && u.name.toLowerCase().includes(q)) ||
        (u.email && u.email.toLowerCase().includes(q)) ||
        (u.phone && u.phone.toLowerCase().includes(q)) ||
        (u.department && u.department.toLowerCase().includes(q))
      )
    }

    if (roleFilter !== 'ALL') {
      result = result.filter(u => {
        const rDisplay = formatUserRole(u.role).toLowerCase()
        const rEnum = parseUserRole(u.role).toLowerCase()
        const target = roleFilter.toLowerCase()
        return rDisplay === target || rEnum === target || rDisplay.includes(target)
      })
    }

    if (statusFilter !== 'ALL') {
      result = result.filter(u => u.status === statusFilter)
    }

    if (sortBy === 'id-asc') result.sort((a, b) => a.id - b.id)
    else if (sortBy === 'id-desc') result.sort((a, b) => b.id - a.id)
    else if (sortBy === 'name-asc') result.sort((a, b) => (a.full_name || a.name || '').localeCompare(b.full_name || b.name || ''))
    else if (sortBy === 'name-desc') result.sort((a, b) => (b.full_name || b.name || '').localeCompare(a.full_name || a.name || ''))

    return result
  }, [usersList, searchQuery, roleFilter, statusFilter, sortBy])

  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredUsers.slice(start, start + pageSize)
  }, [filteredUsers, currentPage, pageSize])

  const totalPages = Math.ceil(filteredUsers.length / pageSize) || 1

  const isSuperAdminUser = (u: UserType | null) => {
    if (!u) return false
    const r = (u.role || '').toString().toUpperCase()
    return u.email === 'admin@hms.com' || r.includes('SUPER') || r === 'SUPER_ADMIN' || r === 'SUPER ADMINISTRATOR'
  }

  const openAddModal = () => {
    setIsEditing(false)
    setSelectedUser(null)
    setUserForm({
      id: 0,
      name: '',
      email: '',
      phone: '',
      role: 'Doctor',
      specialization: 'General',
      status: 'Active',
      avatar_url: '',
      password: ''
    })
    setGmailStatus('IDLE')
    setGmailErrorMsg('')
    setAvatarError('')
    setShowPassword(false)
    setShowAddEditModal(true)
  }

  const openEditModal = (u: UserType) => {
    setIsEditing(true)
    setSelectedUser(u)
    const formattedRole = formatUserRole(u.role)
    setUserForm({
      id: u.id,
      name: u.full_name || u.name || '',
      email: u.email,
      phone: u.phone || '',
      role: CREATION_ROLES.includes(formattedRole) ? formattedRole : 'Doctor',
      specialization: u.department || (u as any).specialization || 'General',
      status: u.status || 'Active',
      avatar_url: u.avatar_url || '',
      password: ''
    })
    setGmailStatus('VALID')
    setGmailErrorMsg('')
    setAvatarError('')
    setShowPassword(false)
    setShowAddEditModal(true)
  }

  const saveUser = async (e: React.FormEvent) => {
    e.preventDefault()

    const nameRes = validateText(userForm.name, 'Staff name', 2, 80, true)
    if (!nameRes.valid) {
      alert(nameRes.error || 'Staff name is required.')
      return
    }

    const emailRes = validateEmail(userForm.email, true)
    if (!emailRes.valid) {
      alert(emailRes.error || 'Please enter a valid email address.')
      return
    }

    if (userForm.phone && !phoneValidation.valid) {
      alert(phoneValidation.error || 'Please enter a valid phone number.')
      return
    }

    const roleRes = validateSelect(userForm.role, ['', '-- Choose Role --'], 'Role')
    if (!roleRes.valid) {
      alert(roleRes.error || 'Please select a valid role.')
      return
    }

    if (!isEditing && (!userForm.password || userForm.password.length < 6)) {
      alert('Please enter a password with at least 6 characters.')
      return
    }

    if (isEditing && userForm.password && userForm.password.length < 6) {
      alert('New password must be at least 6 characters.')
      return
    }
    setSaving(true)
    try {
      const cleanEmail = (userForm.email || '').trim().toLowerCase()
      const payload = {
        ...userForm,
        email: cleanEmail,
        department: userForm.role === 'Doctor' ? userForm.specialization : userForm.role,
        specialization: userForm.role === 'Doctor' ? userForm.specialization : undefined
      }
      if (isEditing) {
        const updated = await userService.updateUser(userForm.id, payload)
        setUsersList(prev => {
          const next = prev.map(item => item.id === userForm.id ? {
            ...item,
            full_name: updated.full_name,
            email: updated.email,
            phone: updated.phone,
            role: updated.role,
            department: updated.department,
            status: updated.status,
            avatar_url: updated.avatar_url,
            lastLogin: 'Today'
          } : item)
          adminCache.set('admin_users_list', next)
          return next
        })

        if (currentUser && (currentUser.id === updated.id || currentUser.email === updated.email)) {
          updateUserProfile(updated)
        }
      } else {
        const created = await userService.createUser(payload)
        setUsersList(prev => {
          const next = [created, ...prev]
          adminCache.set('admin_users_list', next)
          return next
        })
      }
      setShowAddEditModal(false)
    } catch (err: any) {
      console.error('Error saving user:', err)
      let detail = 'Failed to save user'
      if (err.response?.data?.detail) detail = err.response.data.detail
      else if (err.message) detail = err.message
      alert(`Error: ${detail}`)
    } finally {
      setSaving(false)
    }
  }

  const openViewModal = (u: UserType) => {
    setSelectedUser(u)
    setShowViewModal(true)
  }

  const openDeleteModal = (u: UserType) => {
    setSelectedUser(u)
    setShowDeleteModal(true)
  }

  const toggleLockUser = async (u: UserType) => {
    if (isSuperAdminUser(u)) {
      alert('Security Restriction: Super Administrator account cannot be locked.')
      return
    }
    try {
      const newStatus = u.status === 'Locked' ? 'Active' : 'Locked'
      const updated = await userService.updateUser(u.id, { status: newStatus })
      setUsersList(prev => prev.map(item => item.id === u.id ? { ...item, status: updated.status || newStatus } : item))
    } catch (err: any) {
      console.error('Error toggling lock:', err)
      alert(`Failed to update status: ${err.response?.data?.detail || err.message || 'Error'}`)
    }
  }

  const confirmDeleteUser = async () => {
    if (!selectedUser) return
    if (isSuperAdminUser(selectedUser)) {
      alert('Security Restriction: Super Administrator account cannot be deleted.')
      setShowDeleteModal(false)
      return
    }

    try {
      await userService.deleteUser(selectedUser.id)
      setUsersList(prev => prev.filter(item => item.id !== selectedUser.id))
    } catch (err: any) {
      console.error('Error deleting user:', err)
      alert(`Error: ${err.response?.data?.detail || err.message || 'Failed to delete user'}`)
    } finally {
      setShowDeleteModal(false)
      setSelectedUser(null)
    }
  }

  const getInitials = (name?: string) => {
    if (!name) return 'U'
    const clean = name.replace(/^(Dr|Nurse|Pharm|Tech|Accountant|Receptionist|Patient)\.\s*/i, '')
    return clean.split(' ').map((n) => n[0]).join('').toUpperCase().substring(0, 2)
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto custom-scrollbar bg-[#FAF5F8]">

      {/* Top Navbar */}
      <AdminHeader
        title="User Management"
        subtitle="NAAFIC HOSPITAL Control System"
        badgeText="USER MANAGEMENT"
        showSearch={false}
      />

      {/* Main Content Area */}
      <main className="flex-1 p-3 sm:p-5 lg:p-8 space-y-4 sm:space-y-6 max-w-[1750px] mx-auto w-full min-w-0">

        {/* Action Row */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">Staff & User Directory</h2>
            <p className="text-xs text-slate-500">Configure roles, permissions, and department access for hospital personnel.</p>
          </div>
          <button
            onClick={openAddModal}
            className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#E11D48] to-[#BE185D] hover:from-[#BE185D] hover:to-[#9D174D] active:scale-[0.98] text-white font-extrabold text-xs shadow-md shadow-rose-950/25 flex items-center gap-2 transition-all cursor-pointer border border-rose-400/40 shrink-0"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
            </svg>
            <span>Add New User</span>
          </button>
        </div>

        {/* ================= METRIC CARDS (Matching Dashboard Cards) ================= */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">

          {/* Total Users */}
          <div className="bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/25 hover:border-rose-300 transition-all text-white">
            <div className="flex items-center justify-between">
              <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">Total Users</span>
              <div className="w-8 h-8 rounded-full bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-sm">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              </div>
            </div>
            <div className="mt-2 sm:mt-3">
              <h3 className="text-2xl sm:text-3xl font-black text-white">{metricStats.total}</h3>
              <div className="flex items-center gap-1.5 mt-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/70 text-rose-200 border border-rose-400/30">
                  <span>Registered accounts</span>
                </span>
              </div>
            </div>
          </div>

          {/* Active Users */}
          <div className="bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/25 hover:border-rose-300 transition-all text-white">
            <div className="flex items-center justify-between">
              <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">Active Users</span>
              <div className="w-8 h-8 rounded-full bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-sm">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
            </div>
            <div className="mt-2 sm:mt-3">
              <h3 className="text-2xl sm:text-3xl font-black text-white">{metricStats.active}</h3>
              <div className="flex items-center gap-1.5 mt-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/70 text-rose-200 border border-rose-400/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Online / Active</span>
                </span>
              </div>
            </div>
          </div>

          {/* Inactive Users */}
          <div className="bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/25 hover:border-rose-300 transition-all text-white">
            <div className="flex items-center justify-between">
              <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">Inactive Users</span>
              <div className="w-8 h-8 rounded-full bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-sm">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
            </div>
            <div className="mt-2 sm:mt-3">
              <h3 className="text-2xl sm:text-3xl font-black text-white">{metricStats.inactive}</h3>
              <div className="flex items-center gap-1.5 mt-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/70 text-rose-200 border border-rose-400/30">
                  <span>Inactive</span>
                </span>
              </div>
            </div>
          </div>

          {/* Locked Users */}
          <div className="bg-gradient-to-br from-[#152B6E] via-[#223F94] to-[#FF1E8A] rounded-2xl p-4 sm:p-5 border border-rose-400/40 shadow-lg shadow-rose-950/25 hover:border-rose-300 transition-all text-white">
            <div className="flex items-center justify-between">
              <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-100 uppercase tracking-wider">Locked Users</span>
              <div className="w-8 h-8 rounded-full bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0 shadow-sm">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
            </div>
            <div className="mt-2 sm:mt-3">
              <h3 className="text-2xl sm:text-3xl font-black text-white">{metricStats.locked}</h3>
              <div className="flex items-center gap-1.5 mt-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#0A1636]/70 text-rose-200 border border-rose-400/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
                  <span>Security locked</span>
                </span>
              </div>
            </div>
          </div>

        </div>

        {/* ================= USERS DIRECTORY SECTION ================= */}
        <div className="bg-white rounded-3xl p-4 sm:p-6 border border-rose-200/80 shadow-sm space-y-4 sm:space-y-6">

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 sm:pb-4 border-b border-rose-100">
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900">Hospital Staff Accounts</h2>
              <p className="text-[11px] sm:text-xs text-slate-500 font-medium">Manage credentials, permissions, and departmental assignments</p>
            </div>
            {loading && (
              <div className="text-xs text-[#E11D48] font-bold flex items-center gap-2">
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                </svg>
                <span>Syncing user list...</span>
              </div>
            )}
          </div>

          {/* Filters Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3">
            <div className="sm:col-span-2 lg:col-span-2 relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                placeholder="Search by name, email, or phone..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-rose-200 text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E11D48] focus:border-[#E11D48]"
              />
              <svg className="w-4 h-4 text-rose-400 absolute left-3.5 top-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>

            <div>
              <select
                value={roleFilter}
                onChange={(e) => { setRoleFilter(e.target.value); setCurrentPage(1); }}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-50 border border-rose-200 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E11D48] focus:border-[#E11D48] cursor-pointer"
              >
                <option value="ALL">All Roles</option>
                <option value="Admin">Admin</option>
                <option value="Receptionist">Receptionist</option>
                <option value="Doctor">Doctor</option>
                <option value="Lab Technician">Lab Technician</option>
                <option value="Radiologist">Radiologist</option>
                <option value="Pharmacist">Pharmacist</option>
                <option value="Nurse">Nurse</option>
              </select>
            </div>

            <div>
              <select
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-50 border border-rose-200 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E11D48] focus:border-[#E11D48] cursor-pointer"
              >
                <option value="ALL">All Status</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Locked">Locked</option>
              </select>
            </div>

            <div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-50 border border-rose-200 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E11D48] focus:border-[#E11D48] cursor-pointer"
              >
                <option value="id-asc">Sort: ID (Asc)</option>
                <option value="id-desc">Sort: ID (Desc)</option>
                <option value="name-asc">Sort: Name (A-Z)</option>
                <option value="name-desc">Sort: Name (Z-A)</option>
              </select>
            </div>
          </div>

          {/* ================= USERS TABLE ================= */}
          <div className="overflow-x-auto border border-rose-100 rounded-2xl custom-scrollbar">
            <table className="w-full text-left text-xs text-slate-600 whitespace-nowrap">
              <thead className="bg-[#FFF0F7] text-[#D90B6F] uppercase font-bold text-[10px] sm:text-[11px] border-b border-rose-200 whitespace-nowrap">
                <tr>
                  <th className="px-3 sm:px-4 py-3 sm:py-3.5">Staff Member</th>
                  <th className="px-4 py-3.5 hidden md:table-cell">Actual Login Email</th>
                  <th className="px-4 py-3.5 hidden md:table-cell">Assigned Role</th>
                  <th className="px-4 py-3.5 hidden md:table-cell">Specialization / Data Scope</th>
                  <th className="px-4 py-3.5 hidden md:table-cell">Status</th>
                  <th className="px-3 sm:px-4 py-3 sm:py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rose-50">
                {paginatedUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 font-medium">
                      No users match the selected search or filter criteria.
                    </td>
                  </tr>
                ) : (
                  paginatedUsers.map((u) => {
                    const roleName = formatUserRole(u.role)
                    const isDoctor = roleName === 'Doctor' || (u.role || '').toString().toUpperCase() === 'DOCTOR'
                    const isNurse = roleName === 'Nurse' || (u.role || '').toString().toUpperCase() === 'NURSE'
                    return (
                      <tr key={u.id} className="hover:bg-rose-50/40 transition-colors">
                        <td className="px-3 sm:px-4 py-3 sm:py-3.5">
                          <div className="flex items-center gap-2 sm:gap-3">
                            {u.avatar_url ? (
                              <img src={u.avatar_url} alt={u.full_name} className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl object-cover border border-rose-200 shrink-0" />
                            ) : (
                              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-rose-100 text-[#D90B6F] font-extrabold flex items-center justify-center text-xs shrink-0 border border-rose-200">
                                {getInitials(u.full_name || u.name)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 text-xs truncate max-w-[120px] sm:max-w-none">{u.full_name || u.name}</div>
                              <div className="text-[10px] text-slate-400 font-mono">ID: #{u.id}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 hidden md:table-cell">
                          <div className="font-medium text-slate-900">{u.email}</div>
                          <div className="text-[11px] text-slate-400 font-mono">{u.phone || 'N/A'}</div>
                        </td>
                        <td className="px-4 py-3.5 hidden md:table-cell">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                            roleName.toLowerCase().includes('super')
                              ? 'bg-rose-100 text-rose-900 border-rose-300 font-extrabold'
                              : roleName.toLowerCase().includes('admin')
                              ? 'bg-purple-50 text-purple-800 border-purple-200'
                              : roleName.toLowerCase().includes('doctor')
                              ? 'bg-rose-50 text-[#D90B6F] border-rose-200 font-bold'
                              : roleName.toLowerCase().includes('nurse')
                              ? 'bg-pink-50 text-pink-800 border-pink-200'
                              : roleName.toLowerCase().includes('pharm')
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : roleName.toLowerCase().includes('lab')
                              ? 'bg-teal-50 text-teal-800 border-teal-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}>
                            {roleName}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-medium text-slate-700 hidden md:table-cell">
                          {isDoctor ? (
                            <span className="inline-flex items-center gap-1.5 font-extrabold text-[#D90B6F] bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200">
                              <Stethoscope className="w-3.5 h-3.5 text-[#E11D48] shrink-0" />
                              <span>{u.department || (u as any).specialization || 'General'}</span>
                            </span>
                          ) : isNurse ? (
                            <span className="inline-flex items-center gap-1.5 font-bold text-teal-800 bg-teal-50 px-2.5 py-1 rounded-lg border border-teal-100 text-[11px]">
                              <Lock className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                              <span>Dedicated Private Space</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-slate-500 text-[11px]">
                              <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>Shared Role Data Pool</span>
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 hidden md:table-cell">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            u.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : u.status === 'Locked'
                              ? 'bg-rose-100 text-rose-800 border border-rose-300'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}>
                            {u.status || 'Active'}
                          </span>
                        </td>
                        <td className="px-3 sm:px-4 py-3 sm:py-3.5 text-right">
                          <div className="flex items-center justify-end gap-1 sm:gap-1.5">
                            {/* View details */}
                            <button
                              onClick={() => openViewModal(u)}
                              title="View User Details"
                              className="p-1.5 sm:p-2 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-[#D90B6F] transition-colors cursor-pointer border border-slate-200 hover:border-rose-200"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                              </svg>
                            </button>

                            {/* Edit user */}
                            <button
                              onClick={() => openEditModal(u)}
                              title="Edit User"
                              className="p-1.5 sm:p-2 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-[#D90B6F] transition-colors cursor-pointer border border-slate-200 hover:border-rose-200"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 00-2 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                              </svg>
                            </button>

                            {/* Lock / Unlock */}
                            <button
                              onClick={() => toggleLockUser(u)}
                              disabled={isSuperAdminUser(u)}
                              title={u.status === 'Locked' ? 'Unlock Account' : 'Lock Account'}
                              className={`p-1.5 sm:p-2 rounded-xl transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                u.status === 'Locked'
                                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                              }`}
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                              </svg>
                            </button>

                            {/* Delete user */}
                            <button
                              onClick={() => openDeleteModal(u)}
                              disabled={isSuperAdminUser(u)}
                              title="Delete User"
                              className="p-1.5 sm:p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 text-xs text-slate-500 font-medium border-t border-rose-100">
            <div>
              Showing {filteredUsers.length > 0 ? (currentPage - 1) * pageSize + 1 : 0} to {Math.min(currentPage * pageSize, filteredUsers.length)} of {filteredUsers.length} users
            </div>
            <div className="flex items-center gap-2 self-center sm:self-auto">
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50/50 hover:bg-rose-100 text-slate-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer font-bold"
              >
                Previous
              </button>
              <span className="font-extrabold text-[#D90B6F] text-xs">Page {currentPage} of {totalPages}</span>
              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50/50 hover:bg-rose-100 text-slate-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer font-bold"
              >
                Next
              </button>
            </div>
          </div>

        </div>

      </main>

      {/* ================= MODAL: ADD / EDIT USER ================= */}
      {showAddEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl sm:max-w-3xl w-full shadow-2xl border border-rose-200 max-h-[90vh] overflow-y-auto custom-scrollbar">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-rose-100 mb-6">
              <div>
                <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                  {isEditing ? 'Edit User Profile' : 'Add New Hospital User'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure staff credentials, role permissions, and NAAFIC Hospital system access.
                </p>
              </div>
              <button
                onClick={() => setShowAddEditModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-rose-100 text-slate-500 hover:text-[#D90B6F] font-bold flex items-center justify-center cursor-pointer transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={saveUser} autoComplete="off" className="space-y-5">
              {/* Invisible inputs to prevent browser autofill */}
              <input type="text" name="prevent_autofill_username" style={{ display: 'none' }} tabIndex={-1} aria-hidden="true" />
              <input type="password" name="prevent_autofill_password" style={{ display: 'none' }} tabIndex={-1} aria-hidden="true" />

              {/* Profile Photo Upload Card (Saved Directly to MySQL Database) */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-rose-50/70 via-white to-slate-50 border border-rose-200/80 flex flex-col sm:flex-row items-center gap-4">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleAvatarFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  title="Click to upload profile photo"
                  className="relative group w-20 h-20 rounded-2xl overflow-hidden border-2 border-rose-200 bg-rose-100 flex items-center justify-center shrink-0 shadow-sm cursor-pointer hover:border-[#E11D48] transition-all"
                >
                  {userForm.avatar_url ? (
                    <img
                      src={userForm.avatar_url}
                      alt={userForm.name || 'Profile Preview'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xl font-black text-[#D90B6F]">
                      {getInitials(userForm.name || 'U')}
                    </span>
                  )}
                  <div className="absolute inset-0 bg-slate-900/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                    <Camera className="w-5 h-5" />
                  </div>
                </button>

                <div className="flex-1 min-w-0 text-center sm:text-left space-y-1.5">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <span className="text-xs font-black text-slate-900 uppercase tracking-wide">
                      Profile Photo
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                      Saved directly in Database
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Upload a staff photo (JPG, PNG, or WebP). Auto-cropped &amp; optimized for crisp display across all portals.
                  </p>
                  {avatarError && (
                    <p className="text-[11px] font-bold text-rose-600">{avatarError}</p>
                  )}
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={avatarProcessing}
                      onClick={() => avatarInputRef.current?.click()}
                      className="px-3.5 py-1.5 rounded-xl bg-[#0F2D59] hover:bg-[#1e40af] text-white text-[11px] font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{avatarProcessing ? 'Processing...' : (userForm.avatar_url ? 'Change Photo' : 'Upload Photo')}</span>
                    </button>
                    {userForm.avatar_url && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserForm(prev => ({ ...prev, avatar_url: '' }))
                          setAvatarError('')
                        }}
                        className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
              
              {/* 2-Column Responsive Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                
                {/* Full Name */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    name="new_staff_fullname"
                    autoComplete="off"
                    value={userForm.name || ''}
                    onKeyDown={blockNumberKeyDown}
                    onChange={(e) => setUserForm({ ...userForm, name: sanitizeNameInput(e.target.value) })}
                    placeholder="e.g. Dr. Marian Hassan or Ahmed Ali"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:bg-white focus:ring-2 focus:ring-[#E11D48] focus:border-[#E11D48] focus:outline-none transition-all"
                  />
                </div>

                {/* Email Address */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    name="new_staff_email_address"
                    autoComplete="off"
                    value={userForm.email || ''}
                    onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                    placeholder="doctor@example.com or user@gmail.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:bg-white focus:ring-2 focus:ring-[#E11D48] focus:border-[#E11D48] focus:outline-none transition-all"
                  />
                </div>

                {/* Phone Number */}
                <div>
                  <PhoneInput
                    label="Phone Number"
                    required={false}
                    value={userForm.phone || ''}
                    excludeId={isEditing ? userForm.id : undefined}
                    excludeType="user"
                    onChange={(fullPhone) => setUserForm(prev => ({ ...prev, phone: fullPhone }))}
                  />
                </div>

                {/* Assigned Role */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                    Assigned Role *
                  </label>
                  <select
                    value={userForm.role}
                    onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-[#E11D48] focus:border-[#E11D48] focus:outline-none cursor-pointer"
                  >
                    <option value="Admin">Admin</option>
                    <option value="Receptionist">Receptionist</option>
                    <option value="Doctor">Doctor</option>
                    <option value="Lab Technician">Lab Technician</option>
                    <option value="Radiologist">Radiologist</option>
                    <option value="Pharmacist">Pharmacist</option>
                    <option value="Nurse">Nurse</option>
                  </select>
                </div>

                {/* Doctor Specialization (if Doctor) */}
                {userForm.role === 'Doctor' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                      Doctor Specialization *
                    </label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setDocTypeDropdownOpen(!docTypeDropdownOpen)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-rose-50/70 hover:bg-rose-50 border border-rose-200 text-xs font-bold text-[#D90B6F] flex items-center justify-between shadow-2xs transition-all cursor-pointer"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <Stethoscope className="w-4 h-4 text-[#E11D48] shrink-0" />
                          <span className="truncate">{userForm.specialization || 'General'}</span>
                        </div>
                        <span className="text-rose-400 text-xs ml-2">▼</span>
                      </button>

                      {docTypeDropdownOpen && (
                        <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-white rounded-2xl shadow-2xl border border-rose-200 p-2 max-h-60 overflow-y-auto custom-scrollbar">
                          <div className="sticky top-0 bg-white pb-2 pt-1 border-b border-rose-100 mb-1">
                            <input
                              type="text"
                              value={docTypeSearch}
                              onChange={(e) => setDocTypeSearch(e.target.value)}
                              placeholder="Search doctor specialization..."
                              className="w-full px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:bg-white focus:ring-2 focus:ring-[#E11D48] focus:outline-none"
                            />
                          </div>
                          {DOCTOR_TYPES.filter(t => t.toLowerCase().includes(docTypeSearch.toLowerCase())).map((type) => (
                            <div
                              key={type}
                              onClick={() => {
                                setUserForm({ ...userForm, specialization: type })
                                setDocTypeDropdownOpen(false)
                                setDocTypeSearch('')
                              }}
                              className={`px-3 py-2 rounded-xl text-xs font-medium cursor-pointer transition-colors flex items-center justify-between ${
                                userForm.specialization === type
                                  ? 'bg-[#E11D48] text-white font-bold'
                                  : 'hover:bg-rose-50 text-slate-700'
                              }`}
                            >
                              <span>{type}</span>
                              {userForm.specialization === type && <span>✓</span>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Account Status */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                    Account Status
                  </label>
                  <select
                    value={userForm.status}
                    onChange={(e) => setUserForm({ ...userForm, status: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-[#E11D48] focus:border-[#E11D48] focus:outline-none cursor-pointer"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Locked">Locked</option>
                  </select>
                </div>

                {/* Password Input */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                    {isEditing ? 'New Password (Leave blank to keep current)' : 'Password *'}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name="new_staff_security_pass"
                      autoComplete="new-password"
                      value={userForm.password || ''}
                      onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                      placeholder={isEditing ? 'Leave blank to retain password' : 'Enter password (min 6 characters)'}
                      className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:bg-white focus:ring-2 focus:ring-[#E11D48] focus:border-[#E11D48] focus:outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-[#D90B6F] text-xs font-bold p-0.5 cursor-pointer flex items-center justify-center"
                      title={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Avatar Presets */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                    Or Choose Quick Avatar Preset
                  </label>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {avatarPresets.map((url, i) => (
                      <img
                        key={i}
                        src={url}
                        alt="Preset"
                        onClick={() => setUserForm({ ...userForm, avatar_url: url })}
                        className={`w-10 h-10 rounded-xl object-cover cursor-pointer border-2 transition-all ${
                          userForm.avatar_url === url
                            ? 'border-[#E11D48] ring-2 ring-rose-400/50 scale-105'
                            : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>

              </div>

              {/* Form Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-rose-100">
                <button
                  type="button"
                  onClick={() => setShowAddEditModal(false)}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#BE185D] hover:from-[#BE185D] hover:to-[#9D174D] text-white text-xs font-bold shadow-md shadow-rose-950/20 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {saving ? 'Saving...' : (isEditing ? 'Update User' : 'Create User')}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: VIEW USER ================= */}
      {showViewModal && selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl border border-rose-200">
            <div className="flex items-center justify-between pb-3 border-b border-rose-100">
              <div>
                <h3 className="text-base font-black text-slate-900">User Profile Details</h3>
                <p className="text-[11px] text-slate-400">NAAFIC Hospital System Account</p>
              </div>
              <button onClick={() => setShowViewModal(false)} className="text-slate-400 hover:text-rose-600 font-bold text-sm p-1.5 rounded-xl hover:bg-rose-50 cursor-pointer">✕</button>
            </div>

            <div className="py-4 space-y-4">
              <div className="flex items-center gap-3.5">
                {selectedUser.avatar_url ? (
                  <img src={selectedUser.avatar_url} alt={selectedUser.full_name} className="w-14 h-14 rounded-2xl object-cover border border-rose-200 shrink-0" />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-rose-100 text-[#D90B6F] font-black flex items-center justify-center text-lg shrink-0 border border-rose-200">
                    {getInitials(selectedUser.full_name || selectedUser.name)}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="text-base font-bold text-slate-900 truncate">{selectedUser.full_name || selectedUser.name}</h4>
                    <span className="text-[10px] font-mono font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-md">#{selectedUser.id}</span>
                  </div>
                  <p className="text-xs text-slate-500 font-mono truncate">{selectedUser.email}</p>
                  <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-[#D90B6F] border border-rose-200">
                      {formatUserRole(selectedUser.role)}
                    </span>
                    <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${selectedUser.status === 'Active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                        selectedUser.status === 'Locked' ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                          'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                      {selectedUser.status || 'Active'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-rose-100 text-xs space-y-2.5">
                <div className="flex justify-between items-center"><span className="text-slate-500 font-medium">Phone:</span><span className="text-slate-900 font-mono font-semibold">{selectedUser.phone || 'N/A'}</span></div>
                <div className="flex justify-between items-center"><span className="text-slate-500 font-medium">Department / Specialty:</span><span className="text-slate-900 font-semibold">{selectedUser.department || (selectedUser as any).specialization || 'General'}</span></div>
                <div className="flex justify-between items-center"><span className="text-slate-500 font-medium">Data Scope:</span><span className="text-slate-700 font-medium">{formatUserRole(selectedUser.role) === 'Doctor' || formatUserRole(selectedUser.role) === 'Nurse' ? <span className="inline-flex items-center gap-1 text-[#D90B6F] font-semibold"><Lock className="w-3.5 h-3.5 inline" /> Dedicated Private Workspace</span> : <span className="inline-flex items-center gap-1 text-slate-700"><Users className="w-3.5 h-3.5 inline" /> Shared Department Pool</span>}</span></div>
                <div className="flex justify-between items-center"><span className="text-slate-500 font-medium">Superuser:</span><span className="text-slate-900 font-medium">{selectedUser.is_superuser ? 'Yes (Full System Access)' : 'No'}</span></div>
                <div className="flex justify-between items-center pt-1 border-t border-rose-100"><span className="text-slate-500 font-medium">Last Activity:</span><span className="text-slate-700">{selectedUser.lastLogin || selectedUser.last_login || 'Active recently'}</span></div>
              </div>
            </div>

            <div className="pt-3 border-t border-rose-100 flex items-center justify-between">
              <button
                onClick={() => {
                  setShowViewModal(false)
                  openEditModal(selectedUser)
                }}
                className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-[#D90B6F] text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 border border-rose-200"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit User</span>
              </button>
              <button
                onClick={() => setShowViewModal(false)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#BE185D] hover:from-[#BE185D] hover:to-[#9D174D] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: DELETE CONFIRMATION ================= */}
      {showDeleteModal && selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-rose-200 text-center">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-3">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h3 className="text-base font-bold text-slate-900">Delete User Account</h3>
            <p className="text-xs text-slate-500 mt-1 mb-5">
              Are you sure you want to delete <strong className="text-slate-800">{selectedUser.full_name || selectedUser.name}</strong> (#{selectedUser.id})? This action cannot be undone.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => setShowDeleteModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={confirmDeleteUser}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
