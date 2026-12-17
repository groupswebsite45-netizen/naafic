'use client'

import React, { useEffect, useMemo, useState } from 'react'
import {
  CalendarCheck,
  Clock,
  CheckCircle2,
  AlertCircle,
  User,
  Mail,
  Phone,
  Stethoscope,
  Building2,
  MessageSquare,
  Loader2,
  ShieldCheck,
  Sparkles,
  RotateCcw,
  Share2,
} from 'lucide-react'
import { PublicHospitalData } from './types'
import { PublicMagneticButton, PublicReveal, SectionHeading } from './PublicPrimitives'
import { buildBookingWhatsAppMessage, openWhatsAppShare } from '@/lib/whatsappShare'
import {
  validatePatientName,
  validateEmail,
  validatePublicPhone,
  validateNonNumericText,
  blockNumberKeyDown,
  sanitizeNameInput,
  blockLetterKeyDown,
  sanitizePhoneInput,
} from '@/lib/validation'

interface PublicBookingSectionProps {
  data: PublicHospitalData
  preselectedDepartment?: string
  preselectedDoctor?: string
}

interface BookingConfirmation {
  id: number
  reference: string
  patient_name: string
  doctor_name: string
  department: string
  date: string
  time: string
  status: string
}

function getTodayDateString(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export default function PublicBookingSection({
  data,
  preselectedDepartment,
  preselectedDoctor,
}: PublicBookingSectionProps) {
  const todayStr = useMemo(() => getTodayDateString(), [])

  const initialDoctorName = preselectedDoctor || data.doctors[0]?.name || ''
  const initialDoctorObj = data.doctors.find((d) => d.name === initialDoctorName)

  const [patientName, setPatientName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [doctorName, setDoctorName] = useState(initialDoctorName)
  const [department, setDepartment] = useState(
    initialDoctorObj?.department || preselectedDepartment || data.departments[0] || 'General Medicine'
  )
  const [date, setDate] = useState(todayStr)
  const [selectedTime, setSelectedTime] = useState(data.availableSlots[0] || '09:00 AM')
  const [message, setMessage] = useState('')

  const [slots, setSlots] = useState<{ time: string; available: boolean }[]>(
    (data.availableSlots || []).map((t) => ({ time: t, available: true }))
  )
  const [doctorAvailable, setDoctorAvailable] = useState(true)
  const [doctorUnavailableNote, setDoctorUnavailableNote] = useState('')
  const [doctorWorkingDays, setDoctorWorkingDays] = useState<string[]>(
    initialDoctorObj?.workingDays || ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu']
  )
  const [doctorHoursSummary, setDoctorHoursSummary] = useState<string>(
    initialDoctorObj?.hoursSummary || '08:30 AM – 04:30 PM'
  )
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null)
  const [copiedRef, setCopiedRef] = useState(false)

  const selectedDoctorObj = useMemo(
    () => data.doctors.find((d) => d.name === doctorName) || null,
    [data.doctors, doctorName]
  )

  // Always lock Medical Department to the selected doctor's exact specialty/department
  useEffect(() => {
    if (selectedDoctorObj?.department) {
      setDepartment(selectedDoctorObj.department)
    }
  }, [selectedDoctorObj])

  // Sync external pre-selections when user clicks "Book" on a Doctor or Service card
  useEffect(() => {
    if (preselectedDepartment) {
      const deptDoc = data.doctors.find(
        (d) => d.department.toLowerCase() === preselectedDepartment.toLowerCase()
      )
      if (deptDoc && !preselectedDoctor) {
        setDoctorName(deptDoc.name)
        setDepartment(deptDoc.department)
      } else if (!selectedDoctorObj) {
        setDepartment(preselectedDepartment)
      }
    }
  }, [preselectedDepartment, preselectedDoctor, data.doctors])

  useEffect(() => {
    if (preselectedDoctor) {
      setDoctorName(preselectedDoctor)
    }
  }, [preselectedDoctor])

  // Fetch real-time slot availability for the selected date (prevents any two people booking the same time)
  useEffect(() => {
    if (!date) return
    let active = true
    setLoadingSlots(true)
    fetch(
      `/api/v1/public/hospital-info?doctor=${encodeURIComponent(doctorName || '')}&date=${encodeURIComponent(date)}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json) return
        const isDocAvail = json.isAvailable !== false && Array.isArray(json.slots) && json.slots.length > 0
        setDoctorAvailable(isDocAvail)
        setDoctorUnavailableNote(String(json.unavailableNote || ''))
        if (Array.isArray(json.workingDays)) setDoctorWorkingDays(json.workingDays)
        if (typeof json.hoursSummary === 'string' && json.hoursSummary) setDoctorHoursSummary(json.hoursSummary)
        const nextSlots = Array.isArray(json.slots) ? json.slots : []
        setSlots(nextSlots)
        // If currently selected slot became unavailable, auto-select the first available slot
        if (!isDocAvail) {
          setSelectedTime('')
        } else {
          const stillOpen = nextSlots.find(
            (s: { time: string; available: boolean }) => s.time === selectedTime && s.available
          )
          if (!stillOpen) {
            const firstOpen = nextSlots.find((s: { time: string; available: boolean }) => s.available)
            setSelectedTime(firstOpen ? firstOpen.time : '')
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingSlots(false)
      })
    return () => {
      active = false
    }
  }, [doctorName, date])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)

    const nameRes = validatePatientName(patientName, 'Patient full name')
    if (!nameRes.valid) {
      setErrorMsg(nameRes.error || 'Please enter a valid patient full name (letters only).')
      return
    }
    const phoneRes = validatePublicPhone(phone, true)
    if (!phoneRes.valid) {
      setErrorMsg(phoneRes.error || 'Please enter a valid phone number (digits only).')
      return
    }
    const emailRes = validateEmail(email, true)
    if (!emailRes.valid) {
      setErrorMsg(emailRes.error || 'Please enter a valid email address.')
      return
    }
    if (!todayStr || !/^\d{4}-\d{2}-\d{2}$/.test(todayStr)) {
      setErrorMsg('Invalid appointment date.')
      return
    }
    if (!doctorAvailable || slots.length === 0) {
      setErrorMsg(
        `${doctorName || 'This doctor'} is currently Not Available for online booking${doctorUnavailableNote ? ` (${doctorUnavailableNote})` : ''}. Fadlan dooro dhakhtar kale.`
      )
      return
    }
    const activeSlot = slots.find((s) => s.time === selectedTime && s.available)
    if (!activeSlot) {
      setErrorMsg('Please select an available time slot.')
      return
    }
    const msgRes = validateNonNumericText(message, 'Additional notes', 2, 800, false)
    if (!msgRes.valid) {
      setErrorMsg(msgRes.error || 'Additional notes must contain descriptive text.')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/v1/public/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patient_name: nameRes.value,
          email: emailRes.value,
          phone: phoneRes.value,
          department,
          doctor_name: doctorName,
          date,
          time: selectedTime,
          message: msgRes.value,
        }),
      })

      const json = await res.json()
      if (!res.ok) {
        setErrorMsg(json.detail || 'Could not schedule appointment. Please check your details.')
        if (json.code === 'TIME_SLOT_TAKEN' && date) {
          fetch(`/api/v1/public/hospital-info?doctor=${encodeURIComponent(doctorName || '')}&date=${encodeURIComponent(date)}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((refreshed) => {
              if (refreshed?.slots) setSlots(refreshed.slots)
            })
            .catch(() => {})
        }
        return
      }

      setConfirmation(json.appointment)
      // Mark booked slot unavailable immediately in UI
      setSlots((prev) =>
        prev.map((s) => (s.time === selectedTime ? { ...s, available: false } : s))
      )
    } catch {
      setErrorMsg('Network error while connecting to NAAFIC Hospital booking system. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleReset = () => {
    setConfirmation(null)
    setPatientName('')
    setEmail('')
    setPhone('')
    setMessage('')
    setErrorMsg(null)
  }

  return (
    <section id="booking" className="py-16 sm:py-24 lg:py-28 bg-[#F5F7FC] relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-12">
        <PublicReveal>
          <SectionHeading
            eyebrow="Online Scheduling"
            title="Book Your"
            highlight="Appointment"
            subtitle="Schedule directly into NAAFIC Specialist Hospital's live reception & appointment system. Choose your department, preferred specialist, date, and an open time slot."
          />
        </PublicReveal>

        <PublicReveal delayMs={80}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-stretch">
            {/* Left Info & Live Process Card (Deep Navy — appears below form on mobile for instant conversion) */}
            <div
              style={{
                background: 'linear-gradient(155deg, #061B3A 0%, #09234B 58%, #041229 100%)',
              }}
              className="order-2 lg:order-1 lg:col-span-5 rounded-3xl p-6 sm:p-8 lg:p-9 text-white border border-white/10 shadow-[0_24px_60px_-20px_rgba(6,27,58,0.6)] flex flex-col justify-between space-y-6 sm:space-y-8 relative overflow-hidden"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-16 -right-16 w-64 h-64 rounded-full bg-[#F50078]/25 blur-[90px]"
              />

              <div className="relative z-10 space-y-6">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-black uppercase tracking-wider text-[#FF2A92]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Direct Hospital Integration</span>
                </div>

                <h3 className="text-2xl sm:text-3xl font-black leading-tight">
                  Instant Sync With Our Reception Desk
                </h3>

                <p className="text-xs sm:text-sm text-white/75 leading-relaxed font-medium">
                  Every online booking is recorded directly in our hospital appointment ledger and alerts our reception desk immediately — no third-party delays or duplicate forms.
                </p>

                <div className="space-y-4 pt-2">
                  {[
                    {
                      step: '01',
                      title: 'Choose Department & Specialist',
                      desc: 'Select from active NAAFIC Hospital clinics and licensed doctors.',
                    },
                    {
                      step: '02',
                      title: 'Pick a Live Available Slot',
                      desc: 'Real-time availability prevents double bookings automatically.',
                    },
                    {
                      step: '03',
                      title: 'Receive Instant Reference ID',
                      desc: 'Present your APT reference at Ground Floor Reception upon arrival.',
                    },
                  ].map((item) => (
                    <div key={item.step} className="flex items-start gap-3.5">
                      <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F50078] to-[#C80062] text-white font-black text-xs flex items-center justify-center shrink-0 shadow-md">
                        {item.step}
                      </span>
                      <div>
                        <div className="text-sm font-extrabold text-white">{item.title}</div>
                        <div className="text-xs text-white/70 font-medium mt-0.5">{item.desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="relative z-10 p-4 rounded-2xl bg-white/5 border border-white/15 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-black text-[#FF2A92] uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Need Urgent Emergency Help?</span>
                </div>
                <p className="text-xs text-white/80 font-medium">
                  For emergencies, walk directly into our 24/7 Emergency Wing or call{' '}
                  <a
                    href={`tel:${(data.hospital.phone.split('/')[0] || '').replace(/\s+/g, '')}`}
                    className="text-white font-extrabold underline hover:text-[#FF2A92]"
                  >
                    {data.hospital.phone}
                  </a>
                  .
                </p>
              </div>
            </div>

            {/* Right Interactive Booking Form / Confirmation Card (Premium White — first on mobile) */}
            <div className="order-1 lg:order-2 lg:col-span-7 rounded-3xl bg-white border border-[#061B3A]/10 shadow-[0_24px_60px_-22px_rgba(6,27,58,0.16)] p-5 sm:p-8 lg:p-9">
              {confirmation ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-6 space-y-6">
                  <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-[#F50078] to-[#FF2A92] text-white flex items-center justify-center shadow-[0_14px_32px_-8px_rgba(245,0,120,0.65)]">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>

                  <div className="space-y-2 max-w-md">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/25 text-[11px] font-black uppercase tracking-wider">
                      Booking Confirmed in Hospital System
                    </span>
                    <h3 className="text-2xl font-black text-[#061B3A]">
                      Appointment Scheduled!
                    </h3>
                    <p className="text-xs sm:text-sm text-[#061B3A]/70 font-medium">
                      Your appointment has been saved in NAAFIC Specialist Hospital&apos;s reception calendar. Please arrive 15 minutes early with your reference number below.
                    </p>
                  </div>

                  {/* Appointment Confirmation Pass */}
                  <div className="w-full max-w-md rounded-2xl bg-[#061B3A] text-white p-5 text-left space-y-3 shadow-xl">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/15">
                      <div>
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-white/65 block">
                          Unique Booking ID
                        </span>
                        <span className="text-[10px] text-white/55">
                          Show this ID at Reception to look up your booking
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="px-3 py-1 rounded-lg bg-[#F50078] text-white font-mono font-black text-xs tracking-wider">
                          {confirmation.reference}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof navigator !== 'undefined' && navigator.clipboard) {
                              navigator.clipboard.writeText(confirmation.reference).catch(() => {})
                              setCopiedRef(true)
                              setTimeout(() => setCopiedRef(false), 2000)
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[10px] font-bold cursor-pointer transition-colors"
                        >
                          {copiedRef ? 'Copied ✓' : 'Copy'}
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <div className="text-white/55 text-[10px] uppercase font-bold">Patient</div>
                        <div className="font-extrabold mt-0.5">{confirmation.patient_name}</div>
                      </div>
                      <div>
                        <div className="text-white/55 text-[10px] uppercase font-bold">Department</div>
                        <div className="font-extrabold mt-0.5">{confirmation.department}</div>
                      </div>
                      <div>
                        <div className="text-white/55 text-[10px] uppercase font-bold">Specialist</div>
                        <div className="font-extrabold mt-0.5">{confirmation.doctor_name}</div>
                      </div>
                      <div>
                        <div className="text-white/55 text-[10px] uppercase font-bold">Date &amp; Time</div>
                        <div className="font-extrabold text-[#FF2A92] mt-0.5">
                          {confirmation.date} • {confirmation.time}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => openWhatsAppShare(buildBookingWhatsAppMessage(confirmation), phone)}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md cursor-pointer transition-all"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>Share via WhatsApp</span>
                    </button>
                    <PublicMagneticButton
                      type="button"
                      onClick={handleReset}
                      className="px-6 py-3 rounded-2xl bg-[#061B3A] hover:bg-[#0D2D5E] text-white font-bold text-xs cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4 text-[#FF2A92]" />
                      <span>Book Another Appointment</span>
                    </PublicMagneticButton>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="pb-4 border-b border-[#061B3A]/10 flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-lg sm:text-xl font-black text-[#061B3A]">
                        Patient Appointment Request
                      </h3>
                      <p className="text-xs text-[#061B3A]/60 font-medium mt-0.5">
                        All fields marked * are required for confirmed scheduling
                      </p>
                    </div>
                    <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5F7FC] border border-[#061B3A]/10 text-[11px] font-bold text-[#061B3A]">
                      <Clock className="w-3.5 h-3.5 text-[#F50078]" />
                      Live Slots
                    </span>
                  </div>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-2xl bg-[#FFF0F7] border border-[#F50078]/35 text-[#C80062] text-xs font-bold flex items-start gap-2.5"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#F50078]" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {/* Row 1: Patient Name & Phone */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="pub-apt-name" className="block text-xs font-extrabold text-[#061B3A]">
                        Patient Full Name *
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-[#F50078] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="pub-apt-name"
                          type="text"
                          required
                          maxLength={80}
                          value={patientName}
                          onKeyDown={blockNumberKeyDown}
                          onChange={(e) => setPatientName(sanitizeNameInput(e.target.value))}
                          placeholder="e.g. Mohamed Hassan Ali"
                          className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl bg-[#F5F7FC] border border-[#061B3A]/15 text-base sm:text-sm font-semibold text-[#061B3A] placeholder:text-[#061B3A]/40 focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="pub-apt-phone" className="block text-xs font-extrabold text-[#061B3A]">
                        Phone Number *
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-[#F50078] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="pub-apt-phone"
                          type="tel"
                          inputMode="tel"
                          required
                          maxLength={20}
                          value={phone}
                          onKeyDown={blockLetterKeyDown}
                          onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                          placeholder="+252 61 555 0000"
                          className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl bg-[#F5F7FC] border border-[#061B3A]/15 text-base sm:text-sm font-semibold text-[#061B3A] placeholder:text-[#061B3A]/40 focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Row 2: Email & Date */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="pub-apt-email" className="block text-xs font-extrabold text-[#061B3A]">
                        Email Address *
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#F50078] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="pub-apt-email"
                          type="email"
                          required
                          maxLength={160}
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="patient@example.com"
                          className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl bg-[#F5F7FC] border border-[#061B3A]/15 text-base sm:text-sm font-semibold text-[#061B3A] placeholder:text-[#061B3A]/40 focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="pub-apt-date" className="block text-xs font-extrabold text-[#061B3A]">
                        Appointment Date *
                      </label>
                      <input
                        id="pub-apt-date"
                        type="date"
                        required
                        min={todayStr}
                        max={todayStr}
                        value={todayStr}
                        readOnly
                        disabled
                        className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#EEF2F9] border border-[#061B3A]/15 text-base sm:text-sm font-semibold text-[#061B3A]/85 cursor-not-allowed focus:outline-none"
                      />
                      <p className="text-[10.5px] font-semibold text-[#061B3A]/55">
                        Locked to today&apos;s date (Taariikhda maanta — lama beddeli karo)
                      </p>
                    </div>
                  </div>

                  {/* Row 3: Preferred Doctor & Auto-Matched Medical Department */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="pub-apt-doctor" className="block text-xs font-extrabold text-[#061B3A]">
                        Preferred Doctor *
                      </label>
                      <div className="relative">
                        <Stethoscope className="w-4 h-4 text-[#F50078] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <select
                          id="pub-apt-doctor"
                          value={doctorName}
                          onChange={(e) => {
                            const nextName = e.target.value
                            setDoctorName(nextName)
                            const nextDoc = data.doctors.find((d) => d.name === nextName)
                            if (nextDoc?.department) {
                              setDepartment(nextDoc.department)
                            }
                          }}
                          className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl bg-[#F5F7FC] border border-[#061B3A]/15 text-base sm:text-sm font-semibold text-[#061B3A] focus:bg-white focus:outline-none cursor-pointer"
                        >
                          {data.doctors.map((doc) => (
                            <option key={doc.id} value={doc.name}>
                              {doc.name} ({doc.department})
                              {doc.isAvailableForBooking === false ? ' — Not Available' : ''}
                            </option>
                          ))}
                          {data.doctors.length === 0 && (
                            <option value="On-Duty Specialist">On-Duty Specialist</option>
                          )}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="pub-apt-dept" className="block text-xs font-extrabold text-[#061B3A]">
                        Medical Department *
                      </label>
                      <div className="relative">
                        <Building2 className="w-4 h-4 text-[#F50078] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <select
                          id="pub-apt-dept"
                          value={selectedDoctorObj ? selectedDoctorObj.department : department}
                          disabled={Boolean(selectedDoctorObj)}
                          onChange={(e) => setDepartment(e.target.value)}
                          className={`w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl border border-[#061B3A]/15 text-base sm:text-sm font-semibold text-[#061B3A] focus:outline-none ${
                            selectedDoctorObj
                              ? 'bg-[#EEF2F9] text-[#061B3A]/85 cursor-not-allowed'
                              : 'bg-[#F5F7FC] focus:bg-white cursor-pointer'
                          }`}
                        >
                          {selectedDoctorObj ? (
                            <option value={selectedDoctorObj.department}>
                              {selectedDoctorObj.department}
                            </option>
                          ) : (
                            data.departments.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))
                          )}
                        </select>
                      </div>
                      {selectedDoctorObj && (
                        <p className="text-[10.5px] font-semibold text-[#061B3A]/55">
                          Automatically locked to {selectedDoctorObj.name}&apos;s department
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Doctor Working Days & Hours Banner (Maalmaha & Waqtiga Dhakhtarka) */}
                  {doctorName && (
                    <div className="p-3.5 sm:p-4 rounded-2xl bg-[#F5F7FC] border border-[#061B3A]/12 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#061B3A]">
                          <CalendarCheck className="w-4 h-4 text-[#F50078]" />
                          <span>Doctor Working Days &amp; Hours (Maalmaha &amp; Waqtiga Dhakhtarka)</span>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#061B3A]/12 text-[11px] font-extrabold text-[#061B3A]">
                          <Clock className="w-3.5 h-3.5 text-[#F50078]" />
                          <span>{doctorHoursSummary || '08:30 AM – 04:30 PM'}</span>
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { id: 'Sat', label: 'Sat / Sabti' },
                          { id: 'Sun', label: 'Sun / Axad' },
                          { id: 'Mon', label: 'Mon / Isniin' },
                          { id: 'Tue', label: 'Tue / Talaado' },
                          { id: 'Wed', label: 'Wed / Arbaco' },
                          { id: 'Thu', label: 'Thu / Khamiis' },
                          { id: 'Fri', label: 'Fri / Jimco' },
                        ].map((d) => {
                          const works = doctorWorkingDays.includes(d.id)
                          return (
                            <span
                              key={d.id}
                              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold border ${
                                works
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-white/60 text-[#061B3A]/35 border-[#061B3A]/10 line-through'
                              }`}
                            >
                              {d.label}
                            </span>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* Row 4: Live Time Slots */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-extrabold text-[#061B3A]">
                        Select Available Time Slot *
                      </label>
                      {loadingSlots && (
                        <span className="text-[11px] font-bold text-[#F50078] inline-flex items-center gap-1">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          Checking availability...
                        </span>
                      )}
                    </div>
                    {!loadingSlots && (!doctorAvailable || slots.length === 0) ? (
                      <div className="p-4 rounded-2xl bg-[#FFF0F7] border border-[#F50078]/35 text-center space-y-1.5">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F50078]/15 text-[#C80062] text-[11px] font-black uppercase tracking-wider">
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>Not Available</span>
                        </div>
                        <p className="text-xs font-extrabold text-[#061B3A]">
                          {doctorName || 'Selected doctor'} is currently Not Available for online booking.
                        </p>
                        {doctorUnavailableNote && (
                          <p className="text-[11px] font-semibold text-[#C80062]">
                            Note: {doctorUnavailableNote}
                          </p>
                        )}
                        <p className="text-[11px] font-medium text-[#061B3A]/65">
                          Fadlan dooro dhakhtar kale oo available ah ama dib u hubi hadhow.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 sm:gap-2.5">
                        {slots.map((slot) => {
                          const active = selectedTime === slot.time && slot.available
                          return (
                            <button
                              key={slot.time}
                              type="button"
                              disabled={!slot.available}
                              onClick={() => setSelectedTime(slot.time)}
                              className={`min-h-[42px] py-2.5 px-2.5 rounded-xl text-xs font-bold transition-all border ${
                                !slot.available
                                  ? 'bg-[#061B3A]/5 text-[#061B3A]/30 border-[#061B3A]/5 line-through cursor-not-allowed'
                                  : active
                                    ? 'bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white border-[#F50078] shadow-md cursor-pointer'
                                    : 'bg-[#F5F7FC] hover:bg-[#FFF0F7] text-[#061B3A] border-[#061B3A]/10 hover:border-[#F50078]/40 cursor-pointer'
                              }`}
                            >
                              {slot.time}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {/* Row 5: Additional Message */}
                  <div className="space-y-1.5">
                    <label htmlFor="pub-apt-msg" className="block text-xs font-extrabold text-[#061B3A]">
                      Additional Notes / Reason for Visit (Optional)
                    </label>
                    <div className="relative">
                      <MessageSquare className="w-4 h-4 text-[#F50078] absolute left-3.5 top-3.5 pointer-events-none" />
                      <textarea
                        id="pub-apt-msg"
                        rows={3}
                        maxLength={800}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Briefly describe symptoms, follow-up reason, or special assistance needed..."
                        className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#F5F7FC] border border-[#061B3A]/15 text-base sm:text-sm font-medium text-[#061B3A] placeholder:text-[#061B3A]/40 focus:bg-white focus:outline-none resize-none"
                      />
                    </div>
                  </div>

                  {/* Submit CTA */}
                  <PublicMagneticButton
                    type="submit"
                    disabled={submitting || !doctorAvailable || slots.length === 0}
                    className="w-full min-h-[52px] py-4 px-6 rounded-2xl bg-gradient-to-r from-[#F50078] via-[#FF2A92] to-[#C80062] text-white font-extrabold text-sm shadow-[0_14px_34px_-10px_rgba(245,0,120,0.75)] hover:shadow-[0_18px_40px_-8px_rgba(245,0,120,0.9)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Confirming Appointment...</span>
                      </>
                    ) : !doctorAvailable || slots.length === 0 ? (
                      <>
                        <AlertCircle className="w-4 h-4" />
                        <span>Doctor Currently Not Available</span>
                      </>
                    ) : (
                      <>
                        <CalendarCheck className="w-4 h-4" />
                        <span>Confirm Appointment Booking</span>
                      </>
                    )}
                  </PublicMagneticButton>
                </form>
              )}
            </div>
          </div>
        </PublicReveal>
      </div>
    </section>
  )
}
