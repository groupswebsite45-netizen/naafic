'use client'

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react'
import { useAuth } from '@/lib/auth-context'
import chatService, { CallLogType } from '@/services/chatService'
import { broadcastRealtimeEvent, playRealtimeSound } from '@/lib/realtimeSync'

interface StartCallParams {
  recipientId?: number | null
  recipientName: string
  recipientRole?: string
  recipientDept?: string
  conversationId: string
  callType: 'VOICE' | 'VIDEO'
}

interface CallContextType {
  activeCall: CallLogType | null
  incomingCall: CallLogType | null
  startCall: (params: StartCallParams) => Promise<void>
  acceptCall: () => Promise<void>
  declineCall: () => Promise<void>
  cancelCall: () => Promise<void>
  endCall: (durationSec?: number) => Promise<void>
  closeCallModal: () => void
}

const CallContext = createContext<CallContextType | undefined>(undefined)

export function CallProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const [activeCall, setActiveCall] = useState<CallLogType | null>(null)
  const [incomingCall, setIncomingCall] = useState<CallLogType | null>(null)

  const currentUserId = user?.id ? Number(user.id) : null
  const currentUserName = user?.full_name || 'Hospital User'
  const currentUserRole = user?.role || 'Staff'
  const currentUserDept = user?.department || 'General'

  const activeCallRef = useRef<CallLogType | null>(null)
  activeCallRef.current = activeCall

  const incomingCallRef = useRef<CallLogType | null>(null)
  incomingCallRef.current = incomingCall

  // 1. Listen for Realtime Call Events across entire HMS
  useEffect(() => {
    if (!currentUserId) return

    const handleRealtime = (e: Event) => {
      const customEvent = e as CustomEvent<any>
      const event = customEvent.detail
      if (!event) return

      // A. Incoming Call Notification
      if (event.type === 'HMS_CALL_INCOMING' || (event.type === 'HMS_CALL_EVENT' && event.status === 'CALLING')) {
        const callData = event.call || event.payload?.call || event
        const callId = event.call_id || callData?.id
        const targetUserId = event.targetUserId || event.receiver_id || callData?.receiver_id

        // Only handle if directed to current user and current user is NOT caller
        if (targetUserId && Number(targetUserId) === currentUserId && Number(callData?.caller_id) !== currentUserId) {
          // If already on a call, return BUSY status
          if (activeCallRef.current && activeCallRef.current.status !== 'ENDED') {
            if (callId) {
              chatService.updateCallStatus(callId, 'DECLINED').catch(() => {})
            }
            return
          }

          // Set incoming call
          if (callData && callData.id) {
            setIncomingCall(callData)
          } else if (callId) {
            chatService.getCall(callId).then(res => {
              if (res?.call) {
                setIncomingCall(res.call)
              }
            }).catch(() => {})
          }
        }
      }

      // B. Call Status Updates (Declined, Ended, Cancelled, Missed)
      if (event.type === 'HMS_CALL_STATUS_CHANGED' || event.type === 'HMS_CALL_EVENT') {
        const cId = event.call_id || event.payload?.call_id || event.data?.call_id
        const newStatus = (event.status || event.payload?.status || event.data?.status || '').toUpperCase()

        if (cId) {
          // If incoming call was cancelled by caller
          if (incomingCallRef.current && String(incomingCallRef.current.id) === String(cId)) {
            if (['CANCELLED', 'ENDED', 'DECLINED', 'MISSED'].includes(newStatus)) {
              setIncomingCall(null)
            }
          }

          // If active call was updated by peer
          if (activeCallRef.current && String(activeCallRef.current.id) === String(cId)) {
            if (['DECLINED', 'CANCELLED', 'MISSED', 'ENDED'].includes(newStatus)) {
              setActiveCall(prev => prev ? { ...prev, status: newStatus as any } : null)
            } else if (newStatus === 'ACCEPTED' || newStatus === 'CONNECTED') {
              setActiveCall(prev => prev ? { ...prev, status: 'CONNECTED' as any } : null)
            }
          }
        }
      }
    }

    window.addEventListener('hms:realtime', handleRealtime)
    return () => {
      window.removeEventListener('hms:realtime', handleRealtime)
    }
  }, [currentUserId])

  // 2. Start Call Action (Outgoing)
  const startCall = useCallback(async ({
    recipientId,
    recipientName,
    recipientRole,
    recipientDept,
    conversationId,
    callType
  }: StartCallParams) => {
    if (!currentUserId) {
      alert('You must be logged in to place a call.')
      return
    }

    try {
      const res = await chatService.startCall({
        conversation_id: conversationId,
        caller_id: currentUserId,
        caller_name: currentUserName,
        caller_role: currentUserRole,
        caller_dept: currentUserDept,
        receiver_id: recipientId || null,
        receiver_name: recipientName,
        receiver_role: recipientRole || recipientDept || 'Staff',
        call_type: callType
      })

      if (res?.call) {
        setActiveCall(res.call)
      }
    } catch (err: any) {
      console.error('Failed to start call:', err)
      alert(err?.response?.data?.detail || 'Failed to place call. Please try again.')
    }
  }, [currentUserId, currentUserName, currentUserRole, currentUserDept])

  // 3. Accept Incoming Call
  const acceptCall = useCallback(async () => {
    if (!incomingCall) return
    const callToAccept = incomingCall
    setIncomingCall(null)

    try {
      await chatService.updateCallStatus(callToAccept.id, 'CONNECTED')
      setActiveCall({ ...callToAccept, status: 'CONNECTED' })
    } catch (err) {
      console.error('Failed to accept call:', err)
      setActiveCall({ ...callToAccept, status: 'CONNECTED' })
    }
  }, [incomingCall])

  // 4. Decline Incoming Call
  const declineCall = useCallback(async () => {
    if (!incomingCall) return
    const callId = incomingCall.id
    setIncomingCall(null)

    try {
      await chatService.updateCallStatus(callId, 'DECLINED')
    } catch (err) {
      console.error('Failed to decline call:', err)
    }
  }, [incomingCall])

  // 5. Cancel Outgoing Call (caller hangs up before answer)
  const cancelCall = useCallback(async () => {
    if (!activeCall) return
    const callId = activeCall.id
    setActiveCall(null)

    try {
      await chatService.updateCallStatus(callId, 'CANCELLED')
    } catch (err) {
      console.error('Failed to cancel call:', err)
    }
  }, [activeCall])

  // 6. End Active Call
  const endCall = useCallback(async (durationSec = 0) => {
    if (!activeCall) return
    const callId = activeCall.id
    setActiveCall(null)

    try {
      await chatService.updateCallStatus(callId, 'ENDED', durationSec)
    } catch (err) {
      console.error('Failed to end call:', err)
    }
  }, [activeCall])

  const closeCallModal = useCallback(() => {
    setActiveCall(null)
  }, [])

  return (
    <CallContext.Provider
      value={{
        activeCall,
        incomingCall,
        startCall,
        acceptCall,
        declineCall,
        cancelCall,
        endCall,
        closeCallModal
      }}
    >
      {children}
    </CallContext.Provider>
  )
}

export function useCall() {
  const context = useContext(CallContext)
  if (!context) {
    throw new Error('useCall must be used within a CallProvider')
  }
  return context
}
