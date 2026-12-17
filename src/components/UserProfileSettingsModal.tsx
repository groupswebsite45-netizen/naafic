'use client'

import React, { useState, useEffect, useRef } from 'react'
import {
  User,
  KeyRound,
  Lock,
  Mail,
  Phone,
  Shield,
  Camera,
  Check,
  AlertCircle,
  Eye,
  EyeOff,
  X,
  Save,
  CheckCircle2,
  Building,
  Upload,
  ShieldCheck,
  Trash2,
  RefreshCw,
  BadgeCheck
} from 'lucide-react'
import { useAuth } from '@/lib/auth-context'
import UserAvatar from '@/components/UserAvatar'
import userService from '@/services/userService'

export interface UserProfileSettingsModalProps {
  isOpen: boolean
  onClose: () => void
  initialTab?: 'profile' | 'password'
  userRoleHint?: string
  portalName?: string
}

export default function UserProfileSettingsModal({
  isOpen,
  onClose,
  initialTab = 'profile',
  userRoleHint,
  portalName = 'NAAFIC Hospital Portal'
}: UserProfileSettingsModalProps) {
  const { user, updateUserProfile } = useAuth()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [activeTab, setActiveTab] = useState<'profile' | 'password'>(initialTab)

  // Editable Profile Photo State (ONLY editable profile field across all 7 portals)
  const [avatarUrl, setAvatarUrl] = useState('')
  const [isPhotoChanged, setIsPhotoChanged] = useState(false)

  // Password Change State (Requires mandatory Current / Old Password)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showCurrentPw, setShowCurrentPw] = useState(false)
  const [showNewPw, setShowNewPw] = useState(false)
  const [showConfirmPw, setShowConfirmPw] = useState(false)

  // Status feedback
  const [saving, setSaving] = useState(false)
  const [successMsg, setSuccessMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    if (isOpen && user) {
      setActiveTab(initialTab)
      setAvatarUrl(user.avatar_url || '')
      setIsPhotoChanged(false)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setShowCurrentPw(false)
      setShowNewPw(false)
      setShowConfirmPw(false)
      setSuccessMsg('')
      setErrorMsg('')
    }
  }, [isOpen, user, initialTab])

  if (!isOpen) return null

  const fullName = user?.full_name || (user as any)?.name || 'Hospital Staff'
  const email = user?.email || 'staff@naafichospital.so'
  const phone = user?.phone || (user as any)?.phone_number || 'Not Assigned'
  const userRole = String(user?.role || userRoleHint || 'STAFF').replace(/_/g, ' ').toUpperCase()
  const userDepartment = user?.department || portalName || 'Hospital Operations'
  const userStatus = user?.status || 'Active'

  // Upload & compress profile photo from device for direct MySQL storage
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (PNG, JPG, or WebP).')
      e.target.value = ''
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('Selected image is larger than 10MB. Please choose a smaller photo.')
      e.target.value = ''
      return
    }

    const reader = new FileReader()
    reader.onload = (event) => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const MAX_DIM = 512
        let width = img.width
        let height = img.height

        if (width > height) {
          if (width > MAX_DIM) {
            height = Math.round((height * MAX_DIM) / width)
            width = MAX_DIM
          }
        } else {
          if (height > MAX_DIM) {
            width = Math.round((width * MAX_DIM) / height)
            height = MAX_DIM
          }
        }

        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.fillStyle = '#FFFFFF'
          ctx.fillRect(0, 0, width, height)
          ctx.drawImage(img, 0, 0, width, height)
          const optimizedDataUrl = canvas.toDataURL('image/jpeg', 0.85)
          setAvatarUrl(optimizedDataUrl)
          setIsPhotoChanged(true)
          setErrorMsg('')
          setSuccessMsg('')
        }
      }
      img.onerror = () => {
        setErrorMsg('Could not process the selected image. Please try another photo.')
      }
      img.src = event.target?.result as string
    }
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  const handleRemovePhoto = () => {
    setAvatarUrl('')
    setIsPhotoChanged(true)
    setErrorMsg('')
    setSuccessMsg('')
  }

  // Save ONLY Profile Photo to MySQL via strict /api/v1/auth/profile endpoint
  const handleSaveProfilePhoto = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')
    setSuccessMsg('')

    if (!isPhotoChanged) {
      setSuccessMsg('Your profile picture is already up to date.')
      return
    }

    setSaving(true)
    try {
      const updated = await userService.updateMyProfile({
        avatar_url: avatarUrl.trim() || ''
      })

      updateUserProfile({
        avatar_url: updated?.avatar_url ?? (avatarUrl.trim() || '')
      })

      setIsPhotoChanged(false)
      setSuccessMsg('Profile photo saved successfully to database!')
      setTimeout(() => {
        setSuccessMsg('')
        onClose()
      }, 1200)
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.detail ||
          err?.message ||
          'Failed to save profile photo. Please try again.'
      )
    } finally {
      setSaving(false)
    }
  }

  // Save ONLY Password after verifying mandatory Current (Old) Password
  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')
    setSuccessMsg('')

    if (!currentPassword.trim()) {
      setErrorMsg('Please enter your current (old) password first.')
      return
    }

    if (!newPassword.trim() || newPassword.trim().length < 4) {
      setErrorMsg('New password must be at least 4 characters long.')
      return
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('New password and confirmation do not match.')
      return
    }

    if (currentPassword === newPassword) {
      setErrorMsg('New password must be different from your current password.')
      return
    }

    setSaving(true)
    try {
      await userService.updateMyProfile({
        current_password: currentPassword,
        new_password: newPassword.trim()
      })

      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setSuccessMsg('Password updated successfully! Use your new password next time you sign in.')
      setTimeout(() => {
        setSuccessMsg('')
        onClose()
      }, 1500)
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.detail ||
          err?.message ||
          'Failed to update password. Please verify your old password.'
      )
    } finally {
      setSaving(false)
    }
  }

  const getPasswordStrength = (pw: string) => {
    if (!pw) return { level: 0, text: 'None', color: 'bg-slate-200' }
    if (pw.length < 6) return { level: 1, text: 'Weak', color: 'bg-rose-500' }
    if (pw.length < 10) return { level: 2, text: 'Medium', color: 'bg-amber-500' }
    return { level: 3, text: 'Strong', color: 'bg-emerald-500' }
  }

  const pwStrength = getPasswordStrength(newPassword)

  return (
    <div
      className="fixed inset-0 z-[110] bg-[#061B3A]/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 md:p-6 overflow-y-auto animate-in fade-in duration-200 font-poppins"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#061B3A]/15 rounded-3xl max-w-xl w-full shadow-[0_24px_70px_rgba(6,27,58,0.35)] overflow-hidden my-auto max-h-[92vh] flex flex-col text-[#061B3A]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Hot-Pink Brand Accent Bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#061B3A] via-[#F50078] to-[#FF4D9E] shrink-0" />

        {/* Unified NAAFIC Hospital Header Banner */}
        <div
          style={{
            background: 'linear-gradient(135deg, #061B3A 0%, #0C2B5E 60%, #061B3A 100%)'
          }}
          className="p-5 sm:p-6 text-white shrink-0 relative overflow-hidden"
        >
          <div className="absolute -right-10 -top-10 w-40 h-40 bg-[#F50078]/20 rounded-full blur-3xl pointer-events-none" />

          <div className="flex items-start justify-between gap-4 relative z-10">
            <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
              <div className="relative shrink-0">
                <UserAvatar
                  name={fullName}
                  src={avatarUrl}
                  role={userRole}
                  size="xl"
                  className="ring-4 ring-[#F50078]/50 shadow-xl"
                />
                <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-400 ring-2 ring-[#061B3A]" />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h2 className="text-lg sm:text-xl font-black text-white tracking-tight truncate">
                    {fullName}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#F50078] text-white uppercase tracking-wider shadow-xs">
                    {userRole}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-white/75 font-medium">
                  <span className="inline-flex items-center gap-1">
                    <Building className="w-3.5 h-3.5 text-[#FF5CAA]" />
                    <span>{userDepartment}</span>
                  </span>
                  <span className="text-white/35">•</span>
                  <span className="truncate max-w-[200px] sm:max-w-[260px] text-white/90">
                    {email}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-[#F50078] text-white/85 hover:text-white transition-colors shrink-0 cursor-pointer"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Unified 2-Tab Navigation */}
          <div className="flex items-center gap-2 mt-5 pt-3.5 border-t border-white/15 relative z-10">
            <button
              type="button"
              onClick={() => {
                setActiveTab('profile')
                setErrorMsg('')
                setSuccessMsg('')
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-extrabold text-xs transition-all cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-[#F50078] text-white shadow-lg shadow-[#F50078]/35'
                  : 'bg-white/10 hover:bg-white/15 text-white/85 hover:text-white'
              }`}
            >
              <Camera className="w-4 h-4" />
              <span>Edit Profile Photo</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('password')
                setErrorMsg('')
                setSuccessMsg('')
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-extrabold text-xs transition-all cursor-pointer ${
                activeTab === 'password'
                  ? 'bg-[#F50078] text-white shadow-lg shadow-[#F50078]/35'
                  : 'bg-white/10 hover:bg-white/15 text-white/85 hover:text-white'
              }`}
            >
              <KeyRound className="w-4 h-4" />
              <span>Change Password</span>
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5 bg-[#F8FAFC]">
          {/* Feedback Alerts */}
          {successMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2.5 animate-in fade-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-[#FFF0F7] border border-[#F50078]/35 text-[#B40058] text-xs font-bold flex items-center gap-2.5 animate-in fade-in">
              <AlertCircle className="w-5 h-5 text-[#F50078] shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* ===================== TAB 1: PROFILE PHOTO + LOCKED INFO ===================== */}
          {activeTab === 'profile' && (
            <form onSubmit={handleSaveProfilePhoto} className="space-y-5 text-xs">
              {/* Policy Notice */}
              <div className="p-3.5 rounded-2xl bg-[#061B3A]/5 border border-[#061B3A]/15 text-[#061B3A] flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#F50078] shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold text-xs text-[#061B3A]">Account Security Policy</p>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed font-medium">
                    You can update your <strong>Profile Photo</strong> and <strong>Password</strong> only. Your name, email, phone number, role, and department are locked for hospital audit security.
                  </p>
                </div>
              </div>

              {/* Editable Profile Photo Card */}
              <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <UserAvatar
                      name={fullName}
                      src={avatarUrl}
                      role={userRole}
                      size="2xl"
                      className="ring-4 ring-[#F50078]/20 shadow-md shrink-0"
                    />
                    <div>
                      <h4 className="font-extrabold text-[#061B3A] text-sm">Profile Picture</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {avatarUrl
                          ? 'Custom profile photo stored in hospital database.'
                          : 'No photo uploaded yet — showing your initials.'}
                      </p>
                      {isPhotoChanged && (
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#F50078] mt-1">
                          <RefreshCw className="w-3 h-3 animate-spin" /> Unsaved photo change — click Save below
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-col items-stretch gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2.5 rounded-xl bg-[#061B3A] hover:bg-[#0C2B5E] text-white font-extrabold text-xs shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
                    >
                      <Upload className="w-4 h-4 text-[#FF5CAA]" />
                      <span>Upload Photo</span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/webp"
                      onChange={handleFileUpload}
                      className="hidden"
                    />

                    {avatarUrl && (
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        className="px-3.5 py-2 rounded-xl bg-[#FFF0F7] hover:bg-[#F50078] text-[#F50078] hover:text-white font-bold border border-[#F50078]/25 text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove Photo</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Strictly Read-Only Account Identity Section */}
              <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-extrabold text-[#061B3A] uppercase tracking-wider flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-[#F50078]" />
                    <span>Official Account Information</span>
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 inline-flex items-center gap-1">
                    <Lock className="w-3 h-3 text-slate-500" />
                    <span>Read-Only · Locked</span>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-500 text-[11px] mb-1">Full Name</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                      <input
                        type="text"
                        value={fullName}
                        disabled
                        readOnly
                        className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs cursor-not-allowed select-none"
                      />
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-3 pointer-events-none" />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-500 text-[11px] mb-1">Email Address</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                      <input
                        type="text"
                        value={email}
                        disabled
                        readOnly
                        className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs cursor-not-allowed select-none"
                      />
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-3 pointer-events-none" />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-500 text-[11px] mb-1">Phone Number</label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                      <input
                        type="text"
                        value={phone}
                        disabled
                        readOnly
                        className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs cursor-not-allowed select-none"
                      />
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-3 pointer-events-none" />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-500 text-[11px] mb-1">Role &amp; Department</label>
                    <div className="relative">
                      <BadgeCheck className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                      <input
                        type="text"
                        value={`${userRole} • ${userDepartment}`}
                        disabled
                        readOnly
                        className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs cursor-not-allowed select-none"
                      />
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-3 pointer-events-none" />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
                  <span>Account Status</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold">
                    ● {userStatus}
                  </span>
                </div>
              </div>

              {/* Action Bar */}
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={saving || !isPhotoChanged}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F50078] to-[#FF2A92] hover:from-[#D9006A] hover:to-[#F50078] text-white font-extrabold shadow-md shadow-[#F50078]/25 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : 'Save Profile Photo'}</span>
                </button>
              </div>
            </form>
          )}

          {/* ===================== TAB 2: CHANGE PASSWORD (OLD PASSWORD REQUIRED) ===================== */}
          {activeTab === 'password' && (
            <form onSubmit={handleSavePassword} autoComplete="off" className="space-y-4 text-xs">
              <div className="p-3.5 rounded-2xl bg-[#061B3A]/5 border border-[#061B3A]/15 text-[#061B3A] flex items-start gap-2.5">
                <KeyRound className="w-4 h-4 text-[#F50078] shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold text-xs text-[#061B3A]">Current Password Verification Required</p>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed font-medium">
                    To protect hospital records, you must enter and verify your <strong>current (old) password</strong> before saving a new password.
                  </p>
                </div>
              </div>

              <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
                {/* Current (Old) Password — MANDATORY */}
                <div>
                  <label className="block font-extrabold text-[#061B3A] mb-1.5">
                    Current (Old) Password <span className="text-[#F50078]">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 pointer-events-none" />
                    <input
                      type={showCurrentPw ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                      autoComplete="current-password"
                      placeholder="Enter your current password"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#061B3A] font-semibold focus:bg-white focus:border-[#F50078] focus:ring-2 focus:ring-[#F50078]/20 focus:outline-none text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPw((p) => !p)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-[#061B3A] cursor-pointer"
                    >
                      {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* New Password */}
                <div>
                  <label className="block font-extrabold text-[#061B3A] mb-1.5">
                    New Password <span className="text-[#F50078]">*</span>
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 pointer-events-none" />
                    <input
                      type={showNewPw ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      minLength={4}
                      autoComplete="new-password"
                      placeholder="Enter new password (min 4 characters)"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#061B3A] font-semibold focus:bg-white focus:border-[#F50078] focus:ring-2 focus:ring-[#F50078]/20 focus:outline-none text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw((p) => !p)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-[#061B3A] cursor-pointer"
                    >
                      {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {newPassword && (
                    <div className="mt-2 space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-slate-500">Password Strength:</span>
                        <span
                          className={
                            pwStrength.level === 3
                              ? 'text-emerald-600'
                              : pwStrength.level === 2
                              ? 'text-amber-600'
                              : 'text-rose-600'
                          }
                        >
                          {pwStrength.text}
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden flex gap-1">
                        <div className={`h-full flex-1 rounded-full ${pwStrength.level >= 1 ? pwStrength.color : 'bg-transparent'}`} />
                        <div className={`h-full flex-1 rounded-full ${pwStrength.level >= 2 ? pwStrength.color : 'bg-transparent'}`} />
                        <div className={`h-full flex-1 rounded-full ${pwStrength.level >= 3 ? pwStrength.color : 'bg-transparent'}`} />
                      </div>
                    </div>
                  )}
                </div>

                {/* Confirm New Password */}
                <div>
                  <label className="block font-extrabold text-[#061B3A] mb-1.5">
                    Confirm New Password <span className="text-[#F50078]">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 pointer-events-none" />
                    <input
                      type={showConfirmPw ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      minLength={4}
                      autoComplete="new-password"
                      placeholder="Re-enter your new password"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#061B3A] font-semibold focus:bg-white focus:border-[#F50078] focus:ring-2 focus:ring-[#F50078]/20 focus:outline-none text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPw((p) => !p)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-[#061B3A] cursor-pointer"
                    >
                      {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {confirmPassword && (
                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-bold">
                      {newPassword === confirmPassword ? (
                        <span className="text-emerald-600 flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Passwords match
                        </span>
                      ) : (
                        <span className="text-rose-600 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5" /> Passwords do not match
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Action Bar */}
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    saving ||
                    !currentPassword.trim() ||
                    !newPassword.trim() ||
                    newPassword !== confirmPassword
                  }
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#061B3A] to-[#123970] hover:from-[#0C2B5E] hover:to-[#1B4B8F] text-white font-extrabold shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <KeyRound className="w-4 h-4 text-[#FF5CAA]" />
                  <span>{saving ? 'Updating...' : 'Update Password'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
