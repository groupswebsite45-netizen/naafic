'use client'

import React, { useEffect, useState } from 'react'
import { getTabToken } from '@/lib/tabAuthStorage'
import {
  Clock,
  CheckCircle2,
  X,
  Plus,
  Power,
  Save,
  AlertCircle,
  CalendarClock,
  Sparkles,
} from 'lucide-react'

const STANDARD_SLOTS = [
  '08:30 AM',
  '09:00 AM',
  '09:30 AM',
  '10:00 AM',
  '10:30 AM',
  '11:00 AM',
  '11:30 AM',
  '02:00 PM',
  '02:30 PM',
  '03:00 PM',
  '03:30 PM',
  '04:00 PM',
  '04:30 PM',
]

const WEEK_DAYS: { id: string; label: string; so: string }[] = [
  { id: 'Sat', label: 'Sat', so: 'Sabti' },
  { id: 'Sun', label: 'Sun', so: 'Axad' },
  { id: 'Mon', label: 'Mon', so: 'Isniin' },
  { id: 'Tue', label: 'Tue', so: 'Talaado' },
  { id: 'Wed', label: 'Wed', so: 'Arbaco' },
  { id: 'Thu', label: 'Thu', so: 'Khamiis' },
  { id: 'Fri', label: 'Fri', so: 'Jimco' },
]

const DEFAULT_DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu']

export interface DoctorAvailabilityState {
  is_available: boolean
  available_slots: string[]
  working_days?: string[]
  hours_summary?: string
  unavailable_note: string
}

interface DoctorAvailabilityModalProps {
  isOpen: boolean
  onClose: () => void
  doctorName?: string
  initialState?: DoctorAvailabilityState
  onSaved?: (next: DoctorAvailabilityState) => void
}

export default function DoctorAvailabilityModal({
  isOpen,
  onClose,
  doctorName = 'Attending Doctor',
  initialState,
  onSaved,
}: DoctorAvailabilityModalProps) {
  const [isAvailable, setIsAvailable] = useState(true)
  const [selectedSlots, setSelectedSlots] = useState<string[]>([...STANDARD_SLOTS])
  const [selectedDays, setSelectedDays] = useState<string[]>([...DEFAULT_DAYS])
  const [customSlots, setCustomSlots] = useState<string[]>([])
  const [newCustomTime, setNewCustomTime] = useState('')
  const [unavailableNote, setUnavailableNote] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  useEffect(() => {
    if (!isOpen) return
    setErrorMsg('')
    setSuccessMsg('')
    setLoading(true)

    const token = getTabToken()
    fetch('/api/v1/doctor/availability', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          const slots: string[] = Array.isArray(data.available_slots) ? data.available_slots : [...STANDARD_SLOTS]
          const days: string[] = Array.isArray(data.working_days) && data.working_days.length > 0 ? data.working_days : [...DEFAULT_DAYS]
          setIsAvailable(Boolean(data.is_available))
          setSelectedSlots(slots)
          setSelectedDays(days)
          const extras = slots.filter((s) => !STANDARD_SLOTS.includes(s))
          setCustomSlots(extras)
          setUnavailableNote(data.unavailable_note || '')
        } else if (initialState) {
          setIsAvailable(initialState.is_available)
          setSelectedSlots(initialState.available_slots)
          setSelectedDays(initialState.working_days?.length ? initialState.working_days : [...DEFAULT_DAYS])
          setUnavailableNote(initialState.unavailable_note || '')
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [isOpen])

  if (!isOpen) return null

  const allDisplaySlots = Array.from(new Set([...STANDARD_SLOTS, ...customSlots]))

  const toggleSlot = (slot: string) => {
    setSelectedSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
    )
    setErrorMsg('')
  }

  const handleAddCustomSlot = () => {
    const clean = newCustomTime.trim().replace(/\s+/g, ' ').toUpperCase()
    if (!clean) return
    if (!/^(0?[1-9]|1[0-2]):[0-5][0-9]\s?(AM|PM)$/i.test(clean)) {
      setErrorMsg('Use time format like "05:00 PM" or "08:00 AM".')
      return
    }
    const parts = clean.replace(/(AM|PM)$/i, ' $1').replace(/\s+/g, ' ').trim()
    const [hm, ampm] = parts.split(' ')
    const [h, m] = hm.split(':')
    const formatted = `${h.padStart(2, '0')}:${m} ${ampm.toUpperCase()}`
    if (!STANDARD_SLOTS.includes(formatted) && !customSlots.includes(formatted)) {
      setCustomSlots((prev) => [...prev, formatted])
    }
    if (!selectedSlots.includes(formatted)) {
      setSelectedSlots((prev) => [...prev, formatted])
    }
    setNewCustomTime('')
    setErrorMsg('')
  }

  const toggleDay = (dayId: string) => {
    setSelectedDays((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]
    )
    setErrorMsg('')
  }

  const handleSave = async () => {
    setErrorMsg('')
    setSuccessMsg('')
    if (isAvailable && selectedDays.length === 0) {
      setErrorMsg('Select at least one working day, or switch Online Booking OFF (Not Available).')
      return
    }
    if (isAvailable && selectedSlots.length === 0) {
      setErrorMsg('Select at least one available time slot, or switch Online Booking OFF (Not Available).')
      return
    }

    setSaving(true)
    try {
      const token = getTabToken()
      const res = await fetch('/api/v1/doctor/availability', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          is_available: isAvailable,
          available_slots: selectedSlots,
          working_days: selectedDays,
          unavailable_note: unavailableNote.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErrorMsg(data.detail || 'Failed to save booking schedule.')
        return
      }
      const nextState: DoctorAvailabilityState = {
        is_available: Boolean(data.is_available),
        available_slots: Array.isArray(data.available_slots) ? data.available_slots : selectedSlots,
        working_days: Array.isArray(data.working_days) ? data.working_days : selectedDays,
        hours_summary: data.hours_summary || '',
        unavailable_note: data.unavailable_note || '',
      }
      onSaved?.(nextState)
      setSuccessMsg(data.message || 'Online booking schedule updated live!')
      setTimeout(() => {
        setSuccessMsg('')
        onClose()
      }, 1100)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Network error saving schedule.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[110] bg-[#061B3A]/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150 font-poppins"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#061B3A]/15 rounded-3xl max-w-xl w-full shadow-[0_24px_70px_rgba(6,27,58,0.35)] overflow-hidden my-auto max-h-[92vh] flex flex-col text-[#061B3A]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#061B3A] via-[#F50078] to-[#FF4D9E] shrink-0" />

        {/* Header */}
        <div
          style={{ background: 'linear-gradient(135deg, #061B3A 0%, #0C2B5E 65%, #061B3A 100%)' }}
          className="p-5 sm:p-6 text-white flex items-start justify-between gap-3 shrink-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#F50078] text-white flex items-center justify-center shadow-lg shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-black tracking-tight truncate">
                Online Booking Availability
              </h3>
              <p className="text-xs text-white/75 truncate">
                {doctorName} • Live Public Website Schedule
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-[#F50078] text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5 bg-[#F8FAFC] text-xs">
          {loading ? (
            <div className="py-10 text-center text-slate-500 font-bold">Loading your schedule...</div>
          ) : (
            <>
              {successMsg && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              {errorMsg && (
                <div className="p-3.5 rounded-2xl bg-[#FFF0F7] border border-[#F50078]/35 text-[#B40058] font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#F50078] shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Master ON / OFF Switch */}
              <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isAvailable
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    <Power className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-extrabold text-sm text-[#061B3A]">
                      {isAvailable ? 'Available for Online Booking (ON)' : 'Not Available (OFF)'}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {isAvailable
                        ? 'Your selected time slots below appear live on the NAAFIC public website.'
                        : 'Public website will show "Not Available" when patients select you.'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsAvailable((prev) => !prev)}
                  className={`relative inline-flex h-8 w-16 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    isAvailable ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                  aria-pressed={isAvailable}
                >
                  <span
                    className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-md transition-transform ${
                      isAvailable ? 'translate-x-9' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Working Days + Time Slots Selector (Shown when ON) */}
              {isAvailable ? (
                <div className="space-y-4">
                  {/* Working Days Selector */}
                  <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-extrabold text-[#061B3A] flex items-center gap-1.5">
                        <CalendarClock className="w-4 h-4 text-[#F50078]" />
                        <span>Working Days / Maalmaha Shaqada ({selectedDays.length} days)</span>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedDays([...DEFAULT_DAYS])}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#061B3A] font-bold text-[10.5px] cursor-pointer"
                        >
                          Sat–Thu
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedDays(WEEK_DAYS.map((d) => d.id))}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-[10.5px] cursor-pointer"
                        >
                          All 7 Days
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                      {WEEK_DAYS.map((day) => {
                        const active = selectedDays.includes(day.id)
                        return (
                          <button
                            key={day.id}
                            type="button"
                            onClick={() => toggleDay(day.id)}
                            className={`py-2 px-1.5 rounded-xl border text-center transition-all cursor-pointer ${
                              active
                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                : 'bg-slate-50 text-slate-400 border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div className="font-extrabold text-[11px]">{day.label}</div>
                            <div className={`text-[9px] font-semibold ${active ? 'text-emerald-100' : 'text-slate-400'}`}>
                              {day.so}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Time Slots Selector */}
                  <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-extrabold text-[#061B3A] flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-[#F50078]" />
                      <span>Select Your Available Times ({selectedSlots.length} ON)</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedSlots([...allDisplaySlots])}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#061B3A] font-bold text-[10.5px] cursor-pointer"
                      >
                        Full Day
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedSlots(allDisplaySlots.filter((s) => s.includes('AM')))}
                        className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 font-bold text-[10.5px] cursor-pointer"
                      >
                        Morning
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedSlots(allDisplaySlots.filter((s) => s.includes('PM')))}
                        className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-800 font-bold text-[10.5px] cursor-pointer"
                      >
                        Afternoon
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedSlots([])}
                        className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[10.5px] cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {allDisplaySlots.map((slot) => {
                      const active = selectedSlots.includes(slot)
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => toggleSlot(slot)}
                          className={`px-2.5 py-2 rounded-xl font-mono font-extrabold text-[11px] border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                            active
                              ? 'bg-[#061B3A] text-white border-[#F50078] shadow-sm'
                              : 'bg-slate-50 text-slate-400 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              active ? 'bg-emerald-400' : 'bg-slate-300'
                            }`}
                          />
                          <span>{slot}</span>
                        </button>
                      )
                    })}
                  </div>

                  {/* Add Custom Time Slot */}
                  <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                    <input
                      type="text"
                      value={newCustomTime}
                      onChange={(e) => setNewCustomTime(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleAddCustomSlot()
                        }
                      }}
                      placeholder="Add custom time (e.g. 05:00 PM)"
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#061B3A] font-mono text-xs focus:bg-white focus:border-[#F50078] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomSlot}
                      className="px-3.5 py-2 rounded-xl bg-[#061B3A] hover:bg-[#0C2B5E] text-white font-bold text-xs inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#FF5CAA]" />
                      <span>Add Time</span>
                    </button>
                  </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-2.5">
                  <div className="font-extrabold text-rose-900 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-rose-600" />
                    <span>Unavailable Message for Patients (Optional)</span>
                  </div>
                  <input
                    type="text"
                    value={unavailableNote}
                    onChange={(e) => setUnavailableNote(e.target.value)}
                    placeholder="e.g. Currently in Surgery / Out of Clinic today"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-rose-200 text-slate-900 text-xs font-semibold focus:border-[#F50078] focus:outline-none"
                  />
                </div>
              )}

              {/* Footer */}
              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F50078] to-[#FF2A92] hover:from-[#D9006A] hover:to-[#F50078] text-white font-extrabold shadow-md shadow-[#F50078]/25 inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : 'Save Live Schedule'}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
