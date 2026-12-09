'use client'

import React, { useEffect, useRef, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { chatService } from '@/services/chatService'
const broadcastRealtimeEvent = (event: any) => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('hms:realtime', { detail: event }))
  }
}

interface HospitalCallModalProps {
  call: {
    id: string | number
    caller_id?: number
    caller_name?: string
    caller_role?: string
    caller_dept?: string
    receiver_id?: number
    receiver_name?: string
    receiver_role?: string
    receiver_dept?: string
    call_type?: 'VOICE' | 'VIDEO' | string
    status?: string
    conversation_id?: string
    created_at?: string
    [key: string]: any
  }
  currentUserId: number
  currentUserName: string
  onClose: () => void
  onCallEnded?: (call: any) => void
}

// SVG Icons
const Phone = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
)

const PhoneOff = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
)

const Mic = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
)

const MicOff = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><line x1="1" y1="1" x2="23" y2="23"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"/><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
)

const Volume2 = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
)

const VolumeX = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>
)

const Bell = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
)

const BellOff = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="M18.63 13A17.89 17.89 0 0 1 18 8"/><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"/><path d="M18 8a6 6 0 0 0-9.33-5"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
)

const Check = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>
)

const Shield = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
)

const User = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
)

const Clock = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
)

const Radio = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14"/></svg>
)

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' }
  ],
  iceCandidatePoolSize: 10
}

// Authentic iPhone Marimba Motif
const IPHONE_NOTES: Array<{ note: number; time: number; dur: number }> = [
  { note: 739.99, time: 0.00, dur: 0.16 },
  { note: 880.00, time: 0.14, dur: 0.16 },
  { note: 1108.73, time: 0.28, dur: 0.16 },
  { note: 1318.51, time: 0.42, dur: 0.20 },
  { note: 1174.66, time: 0.58, dur: 0.16 },
  { note: 987.77, time: 0.72, dur: 0.16 },
  { note: 830.61, time: 0.86, dur: 0.16 },
  { note: 880.00, time: 1.00, dur: 0.20 },
  { note: 739.99, time: 1.18, dur: 0.16 },
  { note: 554.37, time: 1.34, dur: 0.18 },
  { note: 739.99, time: 1.52, dur: 0.45 },
]

export default function HospitalCallModal({
  call,
  currentUserId,
  currentUserName,
  onClose,
  onCallEnded
}: HospitalCallModalProps) {
  const isCaller = String(call.caller_id) === String(currentUserId)
  const otherPartyName = isCaller ? call.receiver_name : call.caller_name
  const [mounted, setMounted] = useState<boolean>(false)

  const rawInitialStatus = (call.status || 'CALLING').toUpperCase()
  const isInitialConnected = rawInitialStatus === 'ACCEPTED' || rawInitialStatus === 'CONNECTED'
  const [callStatus, setCallStatus] = useState<string>(isInitialConnected ? 'CONNECTED' : rawInitialStatus)
  const [duration, setDuration] = useState<number>(0)
  const [isMuted, setIsMuted] = useState<boolean>(false)
  const [isSpeakerMuted, setIsSpeakerMuted] = useState<boolean>(false)
  const [connectionQuality, setConnectionQuality] = useState<'GOOD' | 'CONNECTING' | 'RECONNECTING' | 'POOR'>('CONNECTING')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [isRingtoneMuted, setIsRingtoneMuted] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        return localStorage.getItem('hms_ringtone_enabled') === 'false'
      } catch (e) {}
    }
    return false
  })

  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null)

  const remoteAudioRef = useRef<HTMLAudioElement>(null)
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null)
  const localStreamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<NodeJS.Timeout | null>(null)
  const pollingRef = useRef<NodeJS.Timeout | null>(null)

  // Audio Ringtone State Refs
  const audioContextRef = useRef<AudioContext | null>(null)
  const ringtoneIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const isRingtoneMutedRef = useRef<boolean>(false)

  // Stable callback refs
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const onCallEndedRef = useRef(onCallEnded)
  onCallEndedRef.current = onCallEnded
  const callRef = useRef(call)
  callRef.current = call
  const isInitiatedRef = useRef(false)
  const callStatusRef = useRef(isInitialConnected ? 'CONNECTED' : rawInitialStatus)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    isRingtoneMutedRef.current = isRingtoneMuted
    try {
      localStorage.setItem('hms_ringtone_enabled', (!isRingtoneMuted).toString())
    } catch (e) {}
  }, [isRingtoneMuted])

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60)
    const remSecs = secs % 60
    return `${mins.toString().padStart(2, '0')}:${remSecs.toString().padStart(2, '0')}`
  }

  // Audio Ringtone Generator (Caller dial tone & Receiver iPhone Marimba ringtone)
  const playMarimbaNote = (ctx: AudioContext, freq: number, startTime: number, duration: number) => {
    try {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, startTime)

      gain.gain.setValueAtTime(0.001, startTime)
      gain.gain.exponentialRampToValueAtTime(0.35, startTime + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(startTime)
      osc.stop(startTime + duration + 0.05)
    } catch (e) {}
  }

  const playCallingBeep = (ctx: AudioContext, startTime: number) => {
    try {
      const osc1 = ctx.createOscillator()
      const osc2 = ctx.createOscillator()
      const gain = ctx.createGain()

      osc1.type = 'sine'
      osc2.type = 'sine'
      osc1.frequency.setValueAtTime(440, startTime)
      osc2.frequency.setValueAtTime(480, startTime)

      gain.gain.setValueAtTime(0.001, startTime)
      gain.gain.linearRampToValueAtTime(0.12, startTime + 0.05)
      gain.gain.setValueAtTime(0.12, startTime + 1.2)
      gain.gain.linearRampToValueAtTime(0.001, startTime + 1.3)

      osc1.connect(gain)
      osc2.connect(gain)
      gain.connect(ctx.destination)

      osc1.start(startTime)
      osc2.start(startTime)
      osc1.stop(startTime + 1.35)
      osc2.stop(startTime + 1.35)
    } catch (e) {}
  }

  const startRingtone = useCallback((type: 'CALLING' | 'INCOMING') => {
    if (ringtoneIntervalRef.current) {
      clearInterval(ringtoneIntervalRef.current)
      ringtoneIntervalRef.current = null
    }

    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext
    if (!AudioContextClass) return

    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContextClass()
    }

    const ctx = audioContextRef.current
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }

    const playPattern = () => {
      if (isRingtoneMutedRef.current || !audioContextRef.current) return
      const currentCtx = audioContextRef.current
      if (currentCtx.state === 'suspended') {
        currentCtx.resume().catch(() => {})
      }

      const now = currentCtx.currentTime
      if (type === 'INCOMING') {
        IPHONE_NOTES.forEach(n => {
          playMarimbaNote(currentCtx, n.note, now + n.time, n.dur)
        })
      } else {
        playCallingBeep(currentCtx, now)
      }
    }

    playPattern()
    const intervalMs = type === 'INCOMING' ? 3200 : 4000
    ringtoneIntervalRef.current = setInterval(playPattern, intervalMs)
  }, [])

  const stopRingtone = useCallback(() => {
    if (ringtoneIntervalRef.current) {
      clearInterval(ringtoneIntervalRef.current)
      ringtoneIntervalRef.current = null
    }
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close().catch(() => {})
      } catch (e) {}
      audioContextRef.current = null
    }
  }, [])

  const cleanupMedia = useCallback(() => {
    stopRingtone()
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (pollingRef.current) {
      clearInterval(pollingRef.current)
      pollingRef.current = null
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop())
      localStreamRef.current = null
    }
    setLocalStream(null)
    setRemoteStream(null)
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close()
      peerConnectionRef.current = null
    }
  }, [stopRingtone])

  // Acquire voice audio media
  const acquireHardwareMedia = async (): Promise<MediaStream | null> => {
    if (typeof navigator === 'undefined') return null

    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const aStream = await navigator.mediaDevices.getUserMedia({ audio: true })
        if (aStream) return aStream
      } catch (e) {
        console.warn('Standard getUserMedia audio failed:', e)
      }
    }

    // Web Audio silent fallback to ensure WebRTC SDP & ICE negotiates cleanly if mic is absent
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
      if (AudioCtx) {
        const ctx = new AudioCtx()
        const dest = ctx.createMediaStreamDestination()
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(440, ctx.currentTime)
        gain.gain.setValueAtTime(0, ctx.currentTime)
        osc.connect(gain)
        gain.connect(dest)
        osc.start()
        return dest.stream
      }
    } catch (e) {
      console.warn('Web Audio fallback error:', e)
    }

    return null
  }

  // Setup Peer Connection
  const setupPeerConnection = useCallback(async () => {
    setErrorMessage(null)

    let pc: RTCPeerConnection | null = null
    try {
      pc = new RTCPeerConnection(ICE_SERVERS)
      peerConnectionRef.current = pc

      pc.onicecandidate = async (event) => {
        if (event.candidate) {
          try {
            await chatService.sendCallSignal(call.id, { ice_candidate: event.candidate, sender_id: currentUserId })
          } catch (e) {
            console.error('Failed to send ICE candidate', e)
          }
        }
      }

      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          setConnectionQuality('GOOD')
        } else if (pc.iceConnectionState === 'checking') {
          setConnectionQuality('CONNECTING')
        } else if (pc.iceConnectionState === 'disconnected') {
          setConnectionQuality('RECONNECTING')
        } else if (pc.iceConnectionState === 'failed') {
          setConnectionQuality('POOR')
        }
      }

      pc.ontrack = (event) => {
        let rStream = event.streams && event.streams[0]
        if (!rStream) {
          rStream = new MediaStream([event.track])
        }
        setRemoteStream(rStream)
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = rStream
          remoteAudioRef.current.play().catch(() => {})
        }
      }

      const stream = await acquireHardwareMedia()
      if (stream) {
        localStreamRef.current = stream
        setLocalStream(stream)

        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream!)
        })
      }

      return pc
    } catch (err: any) {
      console.error('Peer connection setup error:', err)
      return pc
    }
  }, [call.id, currentUserId])

  // Handle answering incoming call
  const handleAllowAndAccept = async () => {
    stopRingtone()

    const pc = await setupPeerConnection()
    if (!pc) return

    setCallStatus('CONNECTED')
    setConnectionQuality('CONNECTING')

    try {
      const signals = await chatService.getCallSignals(call.id)
      if (signals.offer_sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: signals.offer_sdp }))

        const answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        await chatService.sendCallSignal(call.id, { answer_sdp: answer.sdp, sender_id: currentUserId })

        if (Array.isArray(signals.ice_candidates)) {
          for (const item of signals.ice_candidates) {
            try {
              if (item?.sender_id && Number(item.sender_id) === Number(currentUserId)) continue
              const candPayload = item?.candidate?.candidate ? item.candidate : (item?.candidate || item)
              if (candPayload && (candPayload.candidate || typeof candPayload === 'string')) {
                await pc.addIceCandidate(new RTCIceCandidate(candPayload))
              }
            } catch (e) {}
          }
        }
      }

      await chatService.updateCallStatus(call.id, 'CONNECTED')
      broadcastRealtimeEvent({ type: 'HMS_CALL_EVENT', data: { call_id: call.id, status: 'CONNECTED' } })

      if (!timerRef.current) {
        timerRef.current = setInterval(() => {
          setDuration((prev) => prev + 1)
        }, 1000)
      }
    } catch (err: any) {
      console.error('Failed to accept call:', err)
      setErrorMessage('Failed to establish audio session.')
    }
  }

  // Handle declining
  const handleDeclineOrDeny = async () => {
    cleanupMedia()
    try {
      await chatService.updateCallStatus(call.id, 'DECLINED')
      broadcastRealtimeEvent({ type: 'HMS_CALL_EVENT', data: { call_id: call.id, status: 'DECLINED' } })
    } catch (e) {
      console.error(e)
    }
    onCloseRef.current?.()
  }

  // Handle ending call
  const handleEndCall = async () => {
    cleanupMedia()
    try {
      await chatService.updateCallStatus(call.id, 'ENDED', duration)
      broadcastRealtimeEvent({ type: 'HMS_CALL_EVENT', data: { call_id: call.id, status: 'ENDED' } })
    } catch (e) {
      console.error(e)
    }
    onCallEndedRef.current?.({ ...callRef.current, status: 'ENDED', duration_seconds: duration })
    onCloseRef.current?.()
  }

  // Toggle Microphone Mute
  const handleToggleMute = () => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0]
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled
        setIsMuted(!audioTrack.enabled)
      }
    }
  }

  // Toggle Speaker Output
  const handleToggleSpeaker = () => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = !remoteAudioRef.current.muted
      setIsSpeakerMuted(remoteAudioRef.current.muted)
    }
  }

  // Lifecycle: Caller initiates WebRTC offer
  useEffect(() => {
    let isMounted = true

    if (!isInitiatedRef.current) {
      isInitiatedRef.current = true

      const normStatus = (call.status || 'CALLING').toUpperCase()
      if (isCaller && (normStatus === 'CALLING' || normStatus === 'RINGING')) {
        startRingtone('CALLING')
        setupPeerConnection().then(async (pc) => {
          if (!pc || !isMounted) return
          try {
            const offer = await pc.createOffer()
            await pc.setLocalDescription(offer)
            await chatService.sendCallSignal(call.id, { offer_sdp: offer.sdp, sender_id: currentUserId })
          } catch (err) {
            console.error('Error creating offer SDP:', err)
          }
        })
      } else if (!isCaller && (normStatus === 'CALLING' || normStatus === 'RINGING')) {
        startRingtone('INCOMING')
      } else if (normStatus === 'CONNECTED' || normStatus === 'ACCEPTED') {
        stopRingtone()
        setCallStatus('CONNECTED')
        if (!timerRef.current) {
          timerRef.current = setInterval(() => {
            setDuration((prev) => prev + 1)
          }, 1000)
        }
        if (!isCaller) {
          setupPeerConnection().then(async (pc) => {
            if (!pc || !isMounted) return
            try {
              const signals = await chatService.getCallSignals(call.id)
              if (signals.offer_sdp && !pc.remoteDescription) {
                await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: signals.offer_sdp }))
                const answer = await pc.createAnswer()
                await pc.setLocalDescription(answer)
                await chatService.sendCallSignal(call.id, { answer_sdp: answer.sdp, sender_id: currentUserId })
              }
            } catch (err) {
              console.error('Error setting up accepted peer connection:', err)
            }
          })
        }
      }
    }

    // Polling call status & signaling
    if (!pollingRef.current) {
      pollingRef.current = setInterval(async () => {
        try {
          const res = await chatService.getCall(call.id)
          if (!res.call || !isMounted) return

          const currentStatus = (res.call.status || '').toUpperCase()
          if (currentStatus === 'DECLINED' || currentStatus === 'ENDED' || currentStatus === 'MISSED' || currentStatus === 'FAILED' || currentStatus === 'CANCELLED') {
            cleanupMedia()
            onCloseRef.current?.()
            return
          }

          if (currentStatus === 'CONNECTED' || currentStatus === 'ACCEPTED') {
            if (callStatusRef.current !== 'CONNECTED') {
              callStatusRef.current = 'CONNECTED'
              setCallStatus('CONNECTED')
              stopRingtone()
              if (!timerRef.current) {
                timerRef.current = setInterval(() => {
                  setDuration((prev) => prev + 1)
                }, 1000)
              }
            }

            const pc = peerConnectionRef.current
            if (pc) {
              const sigs = await chatService.getCallSignals(call.id)

              if (isCaller && !pc.remoteDescription && sigs.answer_sdp) {
                await pc.setRemoteDescription(
                  new RTCSessionDescription({ type: 'answer', sdp: sigs.answer_sdp })
                )
              }

              if (!isCaller && !pc.remoteDescription && sigs.offer_sdp) {
                await pc.setRemoteDescription(
                  new RTCSessionDescription({ type: 'offer', sdp: sigs.offer_sdp })
                )
                const answer = await pc.createAnswer()
                await pc.setLocalDescription(answer)
                await chatService.sendCallSignal(call.id, { answer_sdp: answer.sdp, sender_id: currentUserId })
              }

              if (Array.isArray(sigs.ice_candidates)) {
                for (const item of sigs.ice_candidates) {
                  try {
                    if (item?.sender_id && Number(item.sender_id) === Number(currentUserId)) continue
                    const candPayload = item?.candidate?.candidate ? item.candidate : (item?.candidate || item)
                    if (candPayload && (candPayload.candidate || typeof candPayload === 'string')) {
                      await pc.addIceCandidate(new RTCIceCandidate(candPayload))
                    }
                  } catch (e) {}
                }
              }
            }
          } else if (callStatusRef.current !== currentStatus) {
            callStatusRef.current = currentStatus
            setCallStatus(currentStatus)
          }
        } catch (e) {
          console.error('Call polling error', e)
        }
      }, 1500)
    }

    // Instant Real-time WebRTC Signal & Status Listener
    const handleRealtimeSignal = async (e: Event) => {
      const customEvent = e as CustomEvent<any>
      const event = customEvent.detail
      if (!event || !isMounted) return

      const eventCallId = event.call_id || event.payload?.call_id
      if (eventCallId && String(eventCallId) === String(call.id)) {
        if (event.type === 'HMS_CALL_STATUS_CHANGED' || event.type === 'HMS_CALL_EVENT') {
          const status = (event.status || event.payload?.status || event.data?.status || '').toUpperCase()
          if (['DECLINED', 'ENDED', 'MISSED', 'FAILED', 'CANCELLED'].includes(status)) {
            cleanupMedia()
            onCloseRef.current?.()
          } else if (status === 'ACCEPTED' || status === 'CONNECTED') {
            stopRingtone()
            callStatusRef.current = 'CONNECTED'
            setCallStatus('CONNECTED')
            if (!timerRef.current) {
              timerRef.current = setInterval(() => setDuration(prev => prev + 1), 1000)
            }
          }
        } else if (event.type === 'HMS_CALL_SIGNAL') {
          const pc = peerConnectionRef.current
          if (!pc) return

          const offerSdp = event.offer_sdp || event.payload?.offer_sdp
          const answerSdp = event.answer_sdp || event.payload?.answer_sdp
          const iceCandidate = event.ice_candidate || event.candidate || event.payload?.ice_candidate || event.payload?.candidate
          const eventSender = event.sender_id || event.payload?.sender_id

          if (offerSdp && !isCaller && !pc.remoteDescription) {
            try {
              await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: offerSdp }))
              const answer = await pc.createAnswer()
              await pc.setLocalDescription(answer)
              await chatService.sendCallSignal(call.id, { answer_sdp: answer.sdp, sender_id: currentUserId })
            } catch (e) {
              console.error('Failed to set remote offer SDP in realtime listener:', e)
            }
          }

          if (answerSdp && isCaller && !pc.remoteDescription) {
            try {
              await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: answerSdp }))
              stopRingtone()
              callStatusRef.current = 'CONNECTED'
              setCallStatus('CONNECTED')
              if (!timerRef.current) {
                timerRef.current = setInterval(() => setDuration(prev => prev + 1), 1000)
              }
            } catch (e) {}
          }

          if (iceCandidate) {
            try {
              if (eventSender && Number(eventSender) === Number(currentUserId)) return
              const candPayload = iceCandidate?.candidate?.candidate ? iceCandidate.candidate : (iceCandidate?.candidate || iceCandidate)
              if (candPayload && (candPayload.candidate || typeof candPayload === 'string')) {
                await pc.addIceCandidate(new RTCIceCandidate(candPayload))
              }
            } catch (e) {}
          }
        }
      }
    }

    window.addEventListener('hms:realtime', handleRealtimeSignal)

    return () => {
      isMounted = false
      window.removeEventListener('hms:realtime', handleRealtimeSignal)
      cleanupMedia()
    }
  }, [call.id, isCaller, setupPeerConnection, startRingtone, stopRingtone, cleanupMedia, currentUserId])

  if (!mounted) return null

  return createPortal(
    <div 
      className="fixed inset-0 z-[99999] w-screen h-screen bg-slate-950 text-slate-100 flex flex-col justify-between overflow-hidden select-none"
      onClick={() => {
        if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
          audioContextRef.current.resume().catch(() => {})
        }
      }}
    >
      {/* Remote Audio element */}
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* ================= 1. TOP HEADER BAR ================= */}
      <div className="shrink-0 w-full relative z-30 flex items-center justify-between px-4 py-3 sm:px-8 bg-slate-900/90 border-b border-slate-800/80 backdrop-blur-md">
        <div className="flex items-center space-x-3 min-w-0 mr-2">
          <div className="p-2 sm:p-2.5 rounded-2xl bg-teal-500/20 text-teal-400 border border-teal-500/30 shrink-0">
            <Shield className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center space-x-2">
              <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-teal-400 truncate">
                HMS Secure Voice Call
              </span>
              {callStatus === 'CONNECTED' ? (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-[10px] sm:text-[11px] font-bold text-emerald-300 flex items-center gap-1.5 shrink-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span>Connected</span>
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-teal-500/20 border border-teal-500/40 text-[10px] sm:text-[11px] font-bold text-teal-300 flex items-center gap-1 shrink-0 animate-pulse">
                  <Radio className="w-3 h-3" />
                  <span>{callStatus === 'CALLING' ? 'Calling...' : isCaller ? 'Ringing...' : 'Incoming...'}</span>
                </span>
              )}
            </div>
            <p className="text-[10px] sm:text-xs text-slate-400 truncate">
              {otherPartyName} &bull; End-to-End Hospital Protected Media
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
          {/* Ringtone Mute/Unmute Toggle */}
          {(callStatus === 'CALLING' || callStatus === 'RINGING') && (
            <button
              type="button"
              onClick={() => setIsRingtoneMuted(!isRingtoneMuted)}
              className={`p-2 rounded-xl border transition-all cursor-pointer ${
                isRingtoneMuted
                  ? 'bg-rose-500/20 border-rose-500/40 text-rose-300 hover:bg-rose-500/30'
                  : 'bg-slate-800/90 border-slate-700 text-teal-300 hover:bg-slate-700'
              }`}
              title={isRingtoneMuted ? 'Unmute Ringtone' : 'Mute Ringtone'}
            >
              {isRingtoneMuted ? <BellOff className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
            </button>
          )}

          {/* Top Header Live Duration Counter */}
          {callStatus === 'CONNECTED' && (
            <div className="flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-emerald-950/60 border border-emerald-500/40 text-xs sm:text-sm font-black text-emerald-300 shadow-sm">
              <Clock className="w-4 h-4 text-emerald-400 animate-pulse" />
              <span className="font-mono tracking-wider">{formatTime(duration)}</span>
            </div>
          )}

          {/* Header Close/End Call Button */}
          <button
            type="button"
            onClick={handleEndCall}
            className="p-2 rounded-xl bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border border-slate-700 hover:border-rose-500/40 transition-colors cursor-pointer"
            title="End Call"
          >
            <PhoneOff className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ================= 2. CENTER WORKSPACE (PURE VOICE CALL STAGE) ================= */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden flex flex-col items-center justify-center p-4 sm:p-8">
        <div className="flex flex-col items-center justify-center text-center max-w-lg w-full my-auto animate-in fade-in zoom-in-95 duration-200">
          <div className="relative mb-6 sm:mb-8">
            {(callStatus === 'CALLING' || callStatus === 'RINGING') && (
              <>
                <div className="absolute inset-0 -m-8 sm:-m-12 rounded-full border-2 border-teal-500/30 animate-ping opacity-60" />
                <div className="absolute inset-0 -m-14 sm:-m-18 rounded-full border border-teal-500/20 animate-pulse" />
              </>
            )}
            {callStatus === 'CONNECTED' && (
              <>
                <div className="absolute inset-0 -m-6 sm:-m-8 rounded-full border-2 border-emerald-500/40 animate-pulse" />
                <div className="absolute inset-0 -m-12 sm:-m-16 rounded-full border border-emerald-500/20 animate-ping opacity-40" />
              </>
            )}
            <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-full bg-gradient-to-tr from-teal-600 via-emerald-600 to-cyan-600 flex items-center justify-center text-white text-5xl sm:text-6xl font-black shadow-2xl border-4 border-slate-800/90 ring-4 ring-emerald-500/20">
              {otherPartyName?.charAt(0) || <User className="w-16 h-16" />}
            </div>
            <div className="absolute bottom-1 right-1 p-3 rounded-full bg-slate-800 border-2 border-slate-700 text-teal-400 shadow-xl">
              <Phone className="w-6 h-6" />
            </div>
          </div>

          <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight mb-1 truncate max-w-md">
            {otherPartyName}
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 font-semibold mb-6">
            {isCaller ? (call.receiver_role || 'Hospital Staff Member') : (call.caller_role || call.caller_dept || 'Hospital Staff Member')}
          </p>

          {/* Main Center Duration Display When Connected */}
          {callStatus === 'CONNECTED' ? (
            <div className="flex flex-col items-center gap-3 animate-in fade-in zoom-in-95">
              <div className="inline-flex items-center space-x-2 px-3.5 py-1 rounded-full bg-emerald-950/80 border border-emerald-500/40 text-[11px] font-bold text-emerald-400 shadow-inner">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <span>Live Voice Call Active</span>
              </div>
              <div className="flex items-center justify-center space-x-3 px-6 py-2.5 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-xl">
                <Clock className="w-6 h-6 text-emerald-400 animate-pulse" />
                <span className="text-3xl sm:text-4xl font-black font-mono tracking-widest text-emerald-300">
                  {formatTime(duration)}
                </span>
              </div>
            </div>
          ) : (
            <div className="inline-flex items-center space-x-2.5 px-4 py-1.5 rounded-full bg-slate-900/90 border border-slate-800 text-xs sm:text-sm font-bold text-teal-300 shadow-inner">
              <Radio className="w-4 h-4 text-teal-400" />
              <span>
                {callStatus === 'CALLING'
                  ? 'Calling...'
                  : callStatus === 'RINGING'
                  ? isCaller
                    ? 'Ringing...'
                    : 'Incoming Voice Call...'
                  : callStatus}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ================= 3. BOTTOM ACTION & CALL CONTROLS ================= */}
      <div className="shrink-0 w-full relative z-30 p-4 sm:p-6 bg-slate-900/95 border-t border-slate-800/80 backdrop-blur-md flex items-center justify-center">
        {!isCaller && (callStatus === 'CALLING' || callStatus === 'RINGING') ? (
          <div className="flex items-center justify-center gap-4 max-w-md w-full mx-auto">
            <button
              type="button"
              onClick={handleDeclineOrDeny}
              className="flex-1 py-3.5 sm:py-4 rounded-2xl bg-rose-600/90 hover:bg-rose-600 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-rose-600/30 active:scale-95 transition-all cursor-pointer border border-rose-500/40"
            >
              <PhoneOff className="w-5 h-5" />
              <span>Decline</span>
            </button>

            <button
              type="button"
              onClick={handleAllowAndAccept}
              className="flex-1 py-3.5 sm:py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/30 active:scale-95 transition-all cursor-pointer"
            >
              <Check className="w-5 h-5" />
              <span>Accept</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-center space-x-4 sm:space-x-6">
            {/* Microphone Button */}
            <button
              type="button"
              onClick={handleToggleMute}
              className={`p-3.5 sm:p-4 rounded-2xl border transition-all duration-200 cursor-pointer ${
                isMuted
                  ? 'bg-rose-500/20 border-rose-500/40 text-rose-400 hover:bg-rose-500/30'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white'
              }`}
              title={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
            >
              {isMuted ? <MicOff className="w-5 h-5 sm:w-6 sm:h-6" /> : <Mic className="w-5 h-5 sm:w-6 sm:h-6" />}
            </button>

            {/* Speaker Output Button */}
            <button
              type="button"
              onClick={handleToggleSpeaker}
              className={`p-3.5 sm:p-4 rounded-2xl border transition-all duration-200 cursor-pointer ${
                isSpeakerMuted
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-400 hover:bg-amber-500/30'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white'
              }`}
              title={isSpeakerMuted ? 'Unmute Speaker' : 'Mute Speaker'}
            >
              {isSpeakerMuted ? <VolumeX className="w-5 h-5 sm:w-6 sm:h-6" /> : <Volume2 className="w-5 h-5 sm:w-6 sm:h-6" />}
            </button>

            {/* End Call Button */}
            <button
              type="button"
              onClick={handleEndCall}
              className="flex items-center space-x-2 px-6 sm:px-8 py-3.5 sm:py-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-sm sm:text-base shadow-lg shadow-rose-600/30 transition-all transform hover:scale-105 cursor-pointer"
              title="End Call"
            >
              <PhoneOff className="w-5 h-5 sm:w-6 sm:h-6" />
              <span>End Call</span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
