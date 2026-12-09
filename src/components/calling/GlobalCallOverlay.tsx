'use client'

import React, { useEffect, useRef, useState, useCallback } from 'react'
import { useCall } from '@/context/CallContext'
import { useAuth } from '@/lib/auth-context'
import HospitalCallModal from '@/components/HospitalCallModal'

const IPHONE_NOTES: Array<{ note: number; time: number; dur: number }> = [
  { note: 739.99, time: 0.00, dur: 0.16 }, // F#5
  { note: 880.00, time: 0.14, dur: 0.16 }, // A5
  { note: 1108.73, time: 0.28, dur: 0.16 }, // C#6
  { note: 1318.51, time: 0.42, dur: 0.20 }, // E6
  { note: 1174.66, time: 0.58, dur: 0.16 }, // D6
  { note: 987.77, time: 0.72, dur: 0.16 }, // B5
  { note: 830.61, time: 0.86, dur: 0.16 }, // G#5
  { note: 880.00, time: 1.00, dur: 0.20 }, // A5
  { note: 739.99, time: 1.18, dur: 0.16 }, // F#5
  { note: 554.37, time: 1.34, dur: 0.18 }, // C#5
  { note: 739.99, time: 1.52, dur: 0.45 }, // F#5
]

export default function GlobalCallOverlay() {
  const { user } = useAuth()
  const { activeCall, incomingCall, acceptCall, declineCall, closeCallModal } = useCall()

  const audioContextRef = useRef<AudioContext | null>(null)
  const ringtoneIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const autoTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  const currentUserId = user?.id ? Number(user.id) : 0
  const currentUserName = user?.full_name || 'Hospital User'

  // Play an iPhone Marimba Note
  const playIphoneNote = useCallback((freq: number, startDelay: number, duration: number) => {
    if (!audioContextRef.current) return
    const ctx = audioContextRef.current
    if (ctx.state === 'closed') return

    try {
      const now = ctx.currentTime + startDelay

      const osc1 = ctx.createOscillator()
      osc1.type = 'sine'
      osc1.frequency.setValueAtTime(freq, now)

      const osc2 = ctx.createOscillator()
      osc2.type = 'triangle'
      osc2.frequency.setValueAtTime(freq * 2, now)

      const gain1 = ctx.createGain()
      gain1.gain.setValueAtTime(0.0001, now)
      gain1.gain.linearRampToValueAtTime(0.32, now + 0.005)
      gain1.gain.exponentialRampToValueAtTime(0.0001, now + duration)

      const gain2 = ctx.createGain()
      gain2.gain.setValueAtTime(0.0001, now)
      gain2.gain.linearRampToValueAtTime(0.12, now + 0.003)
      gain2.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(duration * 0.4, 0.10))

      osc1.connect(gain1)
      gain1.connect(ctx.destination)
      osc2.connect(gain2)
      gain2.connect(ctx.destination)

      osc1.start(now)
      osc1.stop(now + duration + 0.05)
      osc2.start(now)
      osc2.stop(now + duration + 0.05)
    } catch (e) {}
  }, [])

  // Start / Stop Ringtone for Incoming Calls
  useEffect(() => {
    if (incomingCall) {
      // 1. Start audio ringtone
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
        if (AudioCtx && !audioContextRef.current) {
          audioContextRef.current = new AudioCtx()
        }
        if (audioContextRef.current?.state === 'suspended') {
          audioContextRef.current.resume().catch(() => {})
        }

        const playPhrase = () => {
          if (!audioContextRef.current || audioContextRef.current.state === 'closed') return
          IPHONE_NOTES.forEach((m) => {
            playIphoneNote(m.note, m.time, m.dur)
          })
        }

        playPhrase()
        ringtoneIntervalRef.current = setInterval(playPhrase, 2400)
      } catch (err) {
        console.warn('Ringtone AudioContext warning:', err)
      }

      // 2. 35-second missed call auto-timeout
      autoTimeoutRef.current = setTimeout(() => {
        declineCall()
      }, 35000)
    } else {
      // Cleanup ringtone
      if (ringtoneIntervalRef.current) {
        clearInterval(ringtoneIntervalRef.current)
        ringtoneIntervalRef.current = null
      }
      if (autoTimeoutRef.current) {
        clearTimeout(autoTimeoutRef.current)
        autoTimeoutRef.current = null
      }
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {})
        audioContextRef.current = null
      }
    }

    return () => {
      if (ringtoneIntervalRef.current) {
        clearInterval(ringtoneIntervalRef.current)
        ringtoneIntervalRef.current = null
      }
      if (autoTimeoutRef.current) {
        clearTimeout(autoTimeoutRef.current)
        autoTimeoutRef.current = null
      }
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {})
        audioContextRef.current = null
      }
    }
  }, [incomingCall, declineCall, playIphoneNote])

  return (
    <>
      {/* 1. High-Urgency WhatsApp/iOS Style Incoming Call Banner (Pops over ANY HMS page) */}
      {incomingCall && !activeCall && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in zoom-in-95 duration-200">
          <div className="w-full max-w-sm bg-gradient-to-b from-slate-900 to-slate-950 text-white rounded-3xl p-6 shadow-2xl border border-slate-700/60 flex flex-col items-center text-center">
            {/* Header Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold uppercase tracking-wider mb-6 animate-pulse">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              Incoming Voice Call
            </div>

            {/* Caller Profile Avatar */}
            <div className="relative mb-5">
              <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-teal-600 to-cyan-500 flex items-center justify-center text-white text-3xl font-black shadow-lg ring-4 ring-emerald-500/30 animate-pulse">
                {incomingCall.caller_name ? incomingCall.caller_name.charAt(0).toUpperCase() : 'U'}
              </div>
              <div className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-slate-900 border-2 border-slate-700 flex items-center justify-center text-base shadow">
                📞
              </div>
            </div>

            {/* Real Caller Name & Department/Role */}
            <h2 className="text-xl font-bold text-slate-100 tracking-tight mb-1">
              {incomingCall.caller_name || 'Hospital Staff'}
            </h2>
            <p className="text-sm font-medium text-slate-400 mb-8">
              {incomingCall.caller_role || incomingCall.caller_dept || 'Medical Staff'}
            </p>

            {/* Call Action Buttons: Decline (Red) & Accept (Green) */}
            <div className="flex items-center justify-center gap-12 w-full pt-2">
              {/* Decline Button */}
              <button
                type="button"
                onClick={declineCall}
                className="flex flex-col items-center gap-2 group cursor-pointer"
              >
                <div className="w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-500 active:scale-95 text-white flex items-center justify-center text-2xl shadow-lg shadow-rose-900/50 transition-all">
                  ❌
                </div>
                <span className="text-xs font-semibold text-rose-300 group-hover:text-rose-200">Decline</span>
              </button>

              {/* Accept Button */}
              <button
                type="button"
                onClick={acceptCall}
                className="flex flex-col items-center gap-2 group cursor-pointer"
              >
                <div className="w-16 h-16 rounded-full bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-white flex items-center justify-center text-2xl shadow-lg shadow-emerald-900/50 transition-all animate-bounce">
                  📞
                </div>
                <span className="text-xs font-semibold text-emerald-300 group-hover:text-emerald-200">Accept</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Full-Screen WebRTC Voice & Video Dedicated Call Screen */}
      {activeCall && (
        <HospitalCallModal
          call={activeCall}
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          onClose={closeCallModal}
          onCallEnded={closeCallModal}
        />
      )}
    </>
  )
}
