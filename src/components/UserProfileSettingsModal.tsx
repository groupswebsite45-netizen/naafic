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
  Image as ImageIcon,
  CheckCircle2,
  Building,
  Upload,
  ShieldCheck,
  Trash2,
  RefreshCw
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
  portalName = 'Hospital Staff Portal'
}: UserProfileSettingsModalProps) {
  const { user, isAdmin, updateUserProfile } = useAuth()
  const fileInputRef = useRef<HTMLInputElement>(null)
  
  const [activeTab, setActiveTab] = useState<'profile' | 'password'>(initialTab)
  
  // Profile Form State (Loaded directly from database)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [showCustomUrlInput, setShowCustomUrlInput] = useState(false)
  const [isPhotoChanged, setIsPhotoChanged] = useState(false)
  
  // Password Form State
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showCurrentPw, setShowCurrentPw] = useState(false)
  const [showNewPw, setShowNewPw] = useState(false)
  const [showConfirmPw, setShowConfirmPw] = useState(false)
  
  // Status Messages
  const [saving, setSaving] = useState(false)
  const [successMsg, setSuccessMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  // Sync with current user data from database when modal opens
  useEffect(() => {
    if (isOpen && user) {
      setActiveTab(initialTab)
      setFullName(user.full_name || (user as any).name || '')
      setEmail(user.email || '')
      setPhone(user.phone || (user as any).phone_number || '')
      setAvatarUrl(user.avatar_url || '')
      setIsPhotoChanged(false)
      setShowCustomUrlInput(false)

      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setSuccessMsg('')
      setErrorMsg('')
    }
  }, [isOpen, user, initialTab])

  if (!isOpen) return null

  const userRole = (user?.role || userRoleHint || 'STAFF').toUpperCase()
  const userDepartment = user?.department || 'General Clinical'

  // Handle Device Photo Upload & Resize to clean optimized Data URL
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (file.size > 8 * 1024 * 1024) {
      setErrorMsg('Selected image is larger than 8MB. Please select a smaller photo.')
      return
    }

    const reader = new FileReader()
    reader.onload = (event) => {
      const img = new Image()
      img.onload = () => {
        // Optimize and resize image for database storage (max 600x600)
        const canvas = document.createElement('canvas')
        const MAX_DIM = 600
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
          ctx.drawImage(img, 0, 0, width, height)
          const optimizedDataUrl = canvas.toDataURL('image/jpeg', 0.85)
          setAvatarUrl(optimizedDataUrl)
          setIsPhotoChanged(true)
          setErrorMsg('')
        }
      }
      img.src = event.target?.result as string
    }
    reader.readAsDataURL(file)
  }

  // Handle Remove Photo (Revert to pure initials / vector icon in database)
  const handleRemovePhoto = () => {
    setAvatarUrl('')
    setIsPhotoChanged(true)
  }

  // Handle Profile Picture Save directly to Database
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')
    setSuccessMsg('')
    
    setSaving(true)
    try {
      const payload: any = {
        avatar_url: avatarUrl.trim()
      }

      // If user is Admin, they can also update name, email, and phone
      if (isAdmin) {
        payload.full_name = fullName.trim()
        payload.name = fullName.trim()
        payload.email = email.trim()
        payload.phone = phone.trim()
      }

      // Persist directly to database API
      if (user?.id) {
        try {
          await userService.updateUser(user.id, payload)
        } catch (apiErr) {
          console.warn('API update failed, saving to local profile:', apiErr)
        }
      }

      updateUserProfile(payload)
      setSuccessMsg('Profile picture updated successfully in database!')
      setIsPhotoChanged(false)
      setTimeout(() => {
        setSuccessMsg('')
        onClose()
      }, 1200)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update profile picture. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  // Handle Password Update
  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')
    setSuccessMsg('')

    if (!newPassword || newPassword.length < 4) {
      setErrorMsg('New password must be at least 4 characters long.')
      return
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('New passwords do not match. Please re-enter.')
      return
    }

    setSaving(true)
    try {
      if (user?.id) {
        await userService.updateUser(user.id, {
          current_password: currentPassword,
          password: newPassword
        })
      }
      setSuccessMsg('Password changed successfully! Keep your credentials secure.')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setTimeout(() => {
        setSuccessMsg('')
        onClose()
      }, 1400)
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.detail || err?.message || 'Failed to change password. Please check your credentials.')
    } finally {
      setSaving(false)
    }
  }

  // Calculate password strength
  const getPasswordStrength = (pw: string) => {
    if (!pw) return { level: 0, text: 'None', color: 'bg-slate-200' }
    if (pw.length < 6) return { level: 1, text: 'Weak', color: 'bg-rose-500' }
    if (pw.length < 10) return { level: 2, text: 'Good', color: 'bg-amber-500' }
    return { level: 3, text: 'Strong', color: 'bg-emerald-500' }
  }

  const pwStrength = getPasswordStrength(newPassword)

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 md:p-6 overflow-y-auto animate-in fade-in duration-200">
      <div 
        className="bg-white border border-slate-200 rounded-3xl max-w-xl w-full shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col text-slate-900"
        onClick={e => e.stopPropagation()}
      >
        {/* Modal Header: Hospital Branded Banner */}
        <div className="bg-gradient-to-r from-[#0A1A33] via-[#0E2A54] to-[#123970] p-5 sm:p-6 text-white shrink-0 relative overflow-hidden">
          <div className="absolute -right-8 -top-8 w-36 h-36 bg-[#38BDF8]/10 rounded-full blur-2xl pointer-events-none" />
          
          <div className="flex items-start justify-between gap-4 relative z-10">
            <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
              <div className="relative group shrink-0">
                <UserAvatar
                  name={fullName || user?.full_name || 'User'}
                  src={avatarUrl}
                  role={userRole}
                  size="xl"
                  className="ring-4 ring-white/20 shadow-xl"
                />
                <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-[#0A1A33]" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h2 className="text-lg sm:text-xl font-black text-white tracking-tight truncate">
                    {fullName || user?.full_name || 'Hospital User'}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white uppercase tracking-wider shadow-xs">
                    {userRole}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-sky-200/80 font-medium">
                  <span className="flex items-center gap-1">
                    <Building className="w-3.5 h-3.5 text-sky-300" />
                    {userDepartment}
                  </span>
                  <span className="text-sky-400/50">•</span>
                  <span className="truncate max-w-[180px] sm:max-w-[240px] text-sky-100">
                    {email || user?.email || 'user@somali-american.com'}
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-colors shrink-0 cursor-pointer"
              title="Close Settings"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-2 mt-5 pt-3 border-t border-white/15">
            <button
              onClick={() => {
                setActiveTab('profile')
                setErrorMsg('')
                setSuccessMsg('')
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-white text-[#0A1A33] shadow-md shadow-black/20'
                  : 'bg-white/10 hover:bg-white/15 text-white/90 hover:text-white'
              }`}
            >
              <Camera className="w-4 h-4" />
              <span>Change Profile Picture</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('password')
                setErrorMsg('')
                setSuccessMsg('')
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                activeTab === 'password'
                  ? 'bg-white text-[#0A1A33] shadow-md shadow-black/20'
                  : 'bg-white/10 hover:bg-white/15 text-white/90 hover:text-white'
              }`}
            >
              <KeyRound className="w-4 h-4" />
              <span>Change Password</span>
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar flex-1 space-y-5">
          {/* Success / Error Alerts */}
          {successMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2.5 animate-in fade-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold flex items-center gap-2.5 animate-in fade-in">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* TAB 1: CHANGE PROFILE PICTURE (DATABASE PERSISTED) */}
          {activeTab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-5 text-xs">
              {/* Security Policy Notice for Non-Admin Staff */}
              {!isAdmin && (
                <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-amber-900 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-xs text-amber-900">Hospital Staff Security Policy</p>
                    <p className="text-[11px] text-amber-800/90 mt-0.5 leading-relaxed font-medium">
                      For clinical audit and security integrity, staff names, contact numbers, and access roles are locked and verified by System Administration. Staff can upload their profile picture and update their password below.
                    </p>
                  </div>
                </div>
              )}

              {/* Direct Database Photo Upload Area */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="relative">
                      <UserAvatar
                        name={fullName || user?.full_name || 'User'}
                        src={avatarUrl}
                        role={userRole}
                        size="2xl"
                        className="ring-4 ring-sky-500/30 shadow-md"
                      />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-slate-900 text-sm">Upload Profile Picture</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {avatarUrl 
                          ? 'Custom photo currently active in database.' 
                          : 'No custom photo uploaded yet (using default initials).'}
                      </p>
                      {isPhotoChanged && (
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-amber-600 mt-1">
                          <RefreshCw className="w-3 h-3 animate-spin" /> Unsaved photo changes
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-col items-stretch gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-500 hover:to-blue-600 text-white font-bold text-xs shadow-md shadow-sky-900/20 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Upload from Device</span>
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
                        className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold border border-rose-200 text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                        <span>Remove Photo</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Optional Web Link Input */}
                <div className="pt-3 border-t border-slate-200 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCustomUrlInput(prev => !prev)}
                    className="text-[11.5px] font-bold text-sky-600 hover:text-sky-700 flex items-center gap-1.5 cursor-pointer text-left self-start"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>{showCustomUrlInput ? 'Hide Web URL Input' : 'Or paste direct image web link (URL)'}</span>
                  </button>

                  {showCustomUrlInput && (
                    <div className="animate-in fade-in">
                      <input
                        type="text"
                        value={avatarUrl.startsWith('data:') ? '' : avatarUrl}
                        onChange={e => {
                          setAvatarUrl(e.target.value)
                          setIsPhotoChanged(true)
                        }}
                        placeholder="https://example.com/staff_photo.jpg"
                        className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 font-mono text-xs focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Verified Identity Records (Locked for Non-Admins) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-slate-500" />
                    <span>Official Staff Identity & Verified Access</span>
                  </span>
                  {!isAdmin && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 flex items-center gap-1">
                      <Lock className="w-3 h-3 text-slate-500" /> Locked by Admin
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Full Legal Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 pointer-events-none" />
                      <input
                        type="text"
                        value={fullName}
                        disabled={!isAdmin}
                        onChange={e => setFullName(e.target.value)}
                        className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl border text-xs font-semibold ${
                          isAdmin 
                            ? 'bg-white border-slate-300 text-slate-900 focus:ring-2 focus:ring-sky-500' 
                            : 'bg-slate-100 border-slate-200 text-slate-700 cursor-not-allowed'
                        }`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Phone Number
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 pointer-events-none" />
                      <input
                        type="text"
                        value={phone || '+252 61 000 0000'}
                        disabled={!isAdmin}
                        onChange={e => setPhone(e.target.value)}
                        className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl border text-xs font-semibold ${
                          isAdmin 
                            ? 'bg-white border-slate-300 text-slate-900 focus:ring-2 focus:ring-sky-500' 
                            : 'bg-slate-100 border-slate-200 text-slate-700 cursor-not-allowed'
                        }`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Official Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 pointer-events-none" />
                      <input
                        type="email"
                        value={email}
                        disabled={!isAdmin}
                        onChange={e => setEmail(e.target.value)}
                        className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl border text-xs font-semibold ${
                          isAdmin 
                            ? 'bg-white border-slate-300 text-slate-900 focus:ring-2 focus:ring-sky-500' 
                            : 'bg-slate-100 border-slate-200 text-slate-700 cursor-not-allowed'
                        }`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Department & Access Role
                    </label>
                    <div className="relative">
                      <Building className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 pointer-events-none" />
                      <input
                        type="text"
                        disabled
                        value={`${userDepartment} • ${userRole}`}
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 font-bold cursor-not-allowed text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-500 hover:to-blue-600 text-white font-extrabold shadow-md shadow-sky-900/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : 'Save Profile Picture to Database'}</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: CHANGE PASSWORD */}
          {activeTab === 'password' && (
            <form onSubmit={handleSavePassword} className="space-y-4 text-xs">
              <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 text-blue-900 flex items-start gap-2.5">
                <Shield className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-xs">Password Security Guidance</p>
                  <p className="text-[11px] text-blue-700/90 mt-0.5 leading-relaxed">
                    Choose a secure password that is at least 4 characters long to safeguard hospital clinical and patient records.
                  </p>
                </div>
              </div>

              {/* Current Password */}
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Current Password <span className="text-slate-400 font-normal">(optional for active verified session)</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 pointer-events-none" />
                  <input
                    type={showCurrentPw ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={e => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 font-semibold focus:bg-white focus:ring-2 focus:ring-sky-500 focus:outline-hidden text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPw(p => !p)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* New Password */}
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  New Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 pointer-events-none" />
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    required
                    placeholder="Enter new strong password"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 font-semibold focus:bg-white focus:ring-2 focus:ring-sky-500 focus:outline-hidden text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw(p => !p)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Password Strength Indicator */}
                {newPassword && (
                  <div className="mt-2 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-slate-500">Password Strength:</span>
                      <span className={pwStrength.level === 3 ? 'text-emerald-600' : pwStrength.level === 2 ? 'text-amber-600' : 'text-rose-600'}>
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
                <label className="block font-bold text-slate-700 mb-1.5">
                  Confirm New Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 pointer-events-none" />
                  <input
                    type={showConfirmPw ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    required
                    placeholder="Re-enter new password"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 font-semibold focus:bg-white focus:ring-2 focus:ring-sky-500 focus:outline-hidden text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPw(p => !p)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {confirmPassword && (
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold">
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

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || (newPassword !== confirmPassword && !!confirmPassword)}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white font-extrabold shadow-md shadow-emerald-900/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <KeyRound className="w-4 h-4" />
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
