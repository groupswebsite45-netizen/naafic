'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import userService from '@/services/userService'
import PhoneInput from '@/components/ui/PhoneInput'
import { validateSomaliPhone } from '@/lib/somaliPhone'

export default function RegisterPage() {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState('DOCTOR')
  const [department, setDepartment] = useState('General Medicine')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  const router = useRouter()

  const departmentOptions: Record<string, string[]> = {
    DOCTOR: ['Cardiology', 'Pediatrics', 'Neurology', 'Orthopedics', 'General Medicine', 'Gynecology', 'Surgery', 'Dermatology'],
    RECEPTIONIST: ['Front Desk', 'Emergency Reception', 'Outpatient Registration', 'Admission Desk'],
    LAB_TECHNICIAN: ['Hematology', 'Microbiology', 'Biochemistry', 'Pathology', 'General Laboratory'],
    NURSE: ['ICU', 'Emergency Ward', 'Pediatric Ward', 'General Ward', 'Maternity Ward'],
    PHARMACIST: ['Main Pharmacy', 'Inpatient Pharmacy', 'Emergency Dispensary'],
    ACCOUNTANT: ['Billing & Invoicing', 'Finance Department', 'Insurance & Claims'],
    ADMIN: ['Hospital Administration', 'Operations Management', 'IT & Systems'],
    PATIENT: ['Outpatient Department']
  }

  const handleRoleChange = (newRole: string) => {
    setRole(newRole)
    const depts = departmentOptions[newRole] || ['General Medicine']
    setDepartment(depts[0])
  }

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage('')
    setSuccessMessage('')

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please re-enter.')
      return
    }

    if (password.length < 3) {
      setErrorMessage('Password must be at least 3 characters long.')
      return
    }

    if (phone && phone.trim() !== '') {
      const phoneVal = validateSomaliPhone(phone, false)
      if (!phoneVal.valid) {
        setErrorMessage(phoneVal.error || 'Please enter a valid Somali phone number (+25261XXXXXXX).')
        return
      }
    }

    setLoading(true)
    try {
      await userService.registerUser({
        full_name: fullName,
        email,
        phone: phone || null,
        role,
        department,
        password
      })

      setSuccessMessage('Account registered successfully! Redirecting to login...')
      setTimeout(() => {
        router.push('/login')
      }, 1500)
    } catch (err: any) {
      let detail = 'Registration failed. Please check your details.'
      if (err.response?.data?.detail) {
        detail = err.response.data.detail
      } else if (err.message) {
        detail = err.message
      }
      setErrorMessage(detail)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-slate-950 overflow-hidden font-sans">
      
      {/* LEFT SIDE: Blurred Hospital Building & Clean Blue/White Clinical Hero */}
      <div className="lg:w-6/12 relative flex flex-col justify-between p-8 sm:p-12 lg:p-16 text-white overflow-hidden select-none border-b lg:border-b-0 lg:border-r border-blue-900/40">
        
        {/* REAL HOSPITAL BUILDING BACKGROUND (BLURRED) */}
        <div 
          className="absolute inset-0 bg-cover bg-center bg-no-repeat scale-105 filter blur-md transform transition-transform duration-1000"
          style={{ backgroundImage: "url('/hospital_building.jpg')" }}
        ></div>

        {/* BLUE & WHITE HOSPITAL GRADIENT OVERLAY */}
        <div className="absolute inset-0 bg-gradient-to-br from-slate-950/90 via-blue-950/85 to-slate-900/90 backdrop-blur-xl"></div>
        
        {/* Ambient Glow Blobs */}
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-blue-600/20 rounded-full blur-[130px] pointer-events-none"></div>
        <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-sky-500/20 rounded-full blur-[150px] pointer-events-none"></div>

        {/* Subtle Grid Pattern Overlay */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#3b82f610_1px,transparent_1px),linear-gradient(to_bottom,#3b82f610_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_50%,#000_80%,transparent_100%)] pointer-events-none"></div>

        {/* TOP HEADER BRANDING */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-sky-400 p-0.5 shadow-xl shadow-blue-500/30">
              <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center">
                <svg className="w-7 h-7 text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.8" d="M12 4v16m8-8H4"/>
                </svg>
              </div>
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2">
                SOMALI AMERICAN <span className="text-sky-400">HMS</span>
              </h1>
              <p className="text-xs text-sky-200/80 font-medium tracking-wide">Hospital Management System</p>
            </div>
          </div>

          <Link
            href="/login"
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-blue-500/15 border border-blue-400/30 text-sky-300 text-xs font-bold hover:bg-blue-500/25 transition-all shadow-lg shadow-blue-950/40"
          >
            <span>Existing Staff? Sign In</span>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/>
            </svg>
          </Link>
        </div>

        {/* MAIN HERO CONTENT */}
        <div className="relative z-10 my-10 lg:my-0 max-w-xl">
          <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-blue-500/15 border border-blue-400/30 text-sky-300 text-xs font-bold mb-6 backdrop-blur-md shadow-inner">
            <svg className="w-4 h-4 text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"/>
            </svg>
            Staff & User Onboarding Portal
          </div>

          <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight leading-[1.15] mb-4">
            Create Your Official <span className="bg-clip-text text-transparent bg-gradient-to-r from-blue-400 via-sky-300 to-white">Hospital Workstation Account</span>
          </h2>

          <p className="text-slate-300 text-sm leading-relaxed mb-6 font-normal">
            Register new medical staff, receptionists, lab technicians, and admin personnel with immediate role permissions and secure credentials.
          </p>

          {/* Feature List */}
          <div className="space-y-3 mb-6">
            <div className="flex items-center gap-3 text-xs text-slate-200">
              <div className="w-6 h-6 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-300 flex items-center justify-center shrink-0">
                ✓
              </div>
              <span>Instant Role Provisioning (Doctor, Reception, Lab Tech, Admin, Patient)</span>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-200">
              <div className="w-6 h-6 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-300 flex items-center justify-center shrink-0">
                ✓
              </div>
              <span>Department-level Access Control & Centralized Records</span>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-200">
              <div className="w-6 h-6 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-300 flex items-center justify-center shrink-0">
                ✓
              </div>
              <span>End-to-End HIPAA Data Encryption & Protection</span>
            </div>
          </div>
        </div>

        {/* FOOTER */}
        <div className="relative z-10 pt-4 border-t border-blue-900/50 flex items-center justify-between text-xs text-slate-300">
          <span className="text-sky-300 font-medium">NAAFIC SPECIALIST HOSPITAL HMS &bull; Registration System</span>
          <span className="text-sky-400/80 font-mono text-[11px]">v2.4</span>
        </div>

      </div>

      {/* RIGHT SIDE: Create Account Form Card */}
      <div className="lg:w-6/12 flex items-center justify-center p-6 sm:p-10 lg:p-12 bg-slate-900/50 backdrop-blur-xl relative overflow-y-auto max-h-screen">
        
        <div className="w-full max-w-lg my-auto">
          
          <div className="bg-white rounded-3xl p-8 sm:p-10 shadow-2xl shadow-blue-950/40 border border-blue-100 relative overflow-hidden">
            
            <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-blue-600 via-sky-500 to-blue-700"></div>

            <div className="mb-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold mb-2">
                <svg className="w-3.5 h-3.5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"/>
                </svg>
                Account Registration
              </div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">Create Staff Account</h2>
              <p className="text-slate-500 text-xs mt-1 font-medium">
                Fill in the details below to register your profile in the hospital management database.
              </p>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div className="mb-5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5 animate-fade-in font-semibold">
                <svg className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
                </svg>
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Success Message */}
            {successMessage && (
              <div className="mb-5 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-start gap-2.5 animate-fade-in font-semibold">
                <svg className="w-4 h-4 shrink-0 text-emerald-500 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"/>
                </svg>
                <span>{successMessage}</span>
              </div>
            )}

            <form onSubmit={handleRegister} className="space-y-4">
              
              {/* Full Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Full Name
                </label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  type="text"
                  required
                  placeholder="Dr. Amina Hassan"
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 text-xs font-semibold"
                />
              </div>

              {/* Email & Phone in 2 Cols */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Email Address
                  </label>
                  <input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    type="email"
                    required
                    placeholder="amina@hms.com"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 text-xs font-semibold"
                  />
                </div>
                <div>
                  <PhoneInput
                    label="Phone Number"
                    required={false}
                    value={phone}
                    excludeType="user"
                    onChange={(fullPhone) => setPhone(fullPhone)}
                  />
                </div>
              </div>

              {/* Role & Department in 2 Cols */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Hospital Role
                  </label>
                  <select
                    value={role}
                    onChange={(e) => handleRoleChange(e.target.value)}
                    className="w-full px-3.5 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 text-xs font-semibold cursor-pointer"
                  >
                    <option value="DOCTOR">Doctor</option>
                    <option value="RECEPTIONIST">Receptionist</option>
                    <option value="LAB_TECHNICIAN">Lab Technician</option>
                    <option value="NURSE">Nurse</option>
                    <option value="PHARMACIST">Pharmacist</option>
                    <option value="ACCOUNTANT">Accountant</option>
                    <option value="ADMIN">Administrator</option>
                    <option value="PATIENT">Patient</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Department
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3.5 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 text-xs font-semibold cursor-pointer"
                  >
                    {(departmentOptions[role] || ['General Medicine']).map((dept) => (
                      <option key={dept} value={dept}>{dept}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Password & Confirm Password */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Password
                  </label>
                  <input
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="••••••••"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="••••••••"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 text-xs font-semibold"
                  />
                </div>
              </div>

              {/* Show password toggle */}
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="show-pwd"
                  checked={showPassword}
                  onChange={(e) => setShowPassword(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <label htmlFor="show-pwd" className="text-xs text-slate-600 font-medium cursor-pointer">
                  Show passwords
                </label>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-5 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-xl shadow-lg shadow-blue-600/30 transition-all duration-200 disabled:opacity-60 flex items-center justify-center gap-2 text-sm mt-4 cursor-pointer"
              >
                {loading ? (
                  <>
                    <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span>Creating Account...</span>
                  </>
                ) : (
                  <>
                    <span>Create Hospital Account</span>
                    <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M14 5l7 7m0 0l-7 7m7-7H3"/>
                    </svg>
                  </>
                )}
              </button>
            </form>

            <div className="mt-5 text-center pt-4 border-t border-slate-100">
              <p className="text-xs text-slate-500 font-medium">
                Already registered?
                <Link href="/login" className="text-blue-600 font-bold hover:underline ml-1">
                  Sign In to Workstation
                </Link>
              </p>
            </div>

          </div>
        </div>

      </div>

    </div>
  )
}
