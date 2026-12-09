'use client'

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { getTabUser } from '@/lib/tabAuthStorage'
import { useAuth } from '@/lib/auth-context'
import { useCall } from '@/context/CallContext'
import chatService, { ChatMessageType, ConversationSummary, CallLogType } from '@/services/chatService'
import userService from '@/services/userService'
import { useRealtimeSync, broadcastRealtimeEvent, HMS_EVENTS, playRealtimeSound } from '@/lib/realtimeSync'
import { UserType } from '@/types'
import { STANDARD_DEPARTMENTS } from '@/lib/deptUtils'
import MedicalEmojiPicker from '@/components/MedicalEmojiPicker'
import VoiceMessagePlayer from '@/components/VoiceMessagePlayer'
import VoiceRecorderComposer from '@/components/VoiceRecorderComposer'
import { Phone, Video, Mic, Image as ImageIcon, Video as VideoIcon, FileText, Ban } from 'lucide-react'

interface HospitalMessagingDashboardProps {
  portalRole?: string
  portalDepartment?: string
  initialConversationId?: string
}

export default function HospitalMessagingDashboard({
  portalRole,
  portalDepartment,
  initialConversationId
}: HospitalMessagingDashboardProps) {
  const { user } = useAuth()
  const { startCall: initiateGlobalCall } = useCall()

  // Active state
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [activeConvId, setActiveConvId] = useState<string | null>(initialConversationId || 'dept_all_staff')
  const [messages, setMessages] = useState<ChatMessageType[]>([])
  const [loadingConv, setLoadingConv] = useState(true)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [sending, setSending] = useState(false)

  // Granular Unread Message Counters
  const [totalUnread, setTotalUnread] = useState(0)
  const [unreadDirect, setUnreadDirect] = useState(0)
  const [unreadDepartments, setUnreadDepartments] = useState(0)
  const [unreadGroups, setUnreadGroups] = useState(0)
  const [unreadAnnouncements, setUnreadAnnouncements] = useState(0)

  // Filter & Search
  const [searchQuery, setSearchQuery] = useState('')
  const [filterTab, setFilterTab] = useState<'ALL' | 'DIRECT' | 'DEPARTMENTS' | 'GROUPS' | 'ANNOUNCEMENTS' | 'ARCHIVED'>('ALL')

  // Message Composer
  const [inputText, setInputText] = useState('')
  const [isUrgent, setIsUrgent] = useState(false)
  const [attachment, setAttachment] = useState<{ url: string; name: string; type: string; size: string; mode: 'IMAGE' | 'VIDEO' | 'FILE' } | null>(null)
  const [showAttachMenu, setShowAttachMenu] = useState(false)
  const [showEmojiPicker, setShowEmojiPicker] = useState(false)
  const [isVoiceRecording, setIsVoiceRecording] = useState(false)
  const [lightboxImage, setLightboxImage] = useState<{ url: string; name?: string } | null>(null)

  // WhatsApp-Style Calling & Reply & Presence States
  const [activeCall, setActiveCall] = useState<CallLogType | null>(null)
  const [replyingTo, setReplyingTo] = useState<ChatMessageType | null>(null)
  const [otherUserPresence, setOtherUserPresence] = useState<{ is_online: boolean; last_seen: string | null } | null>(null)
  const [typingUser, setTypingUser] = useState<string | null>(null)
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const lastTypingBroadcastRef = useRef<number>(0)

  // Mobile layout state
  const [mobileShowChat, setMobileShowChat] = useState(false)

  // In-Chat Search State (WhatsApp Chat Search)
  const [showInChatSearch, setShowInChatSearch] = useState(false)
  const [inChatSearchQuery, setInChatSearchQuery] = useState('')

  // Chat Options Dropdown Menu & Contact/Channel Info Drawer
  const [showChatMenu, setShowChatMenu] = useState(false)
  const [showChatInfoDrawer, setShowChatInfoDrawer] = useState(false)

  // Helper to render last message type indicator chip
  const renderLastMessageTypeChip = (conv: ConversationSummary) => {
    const mType = (conv.lastMessageType || '').toUpperCase()
    if (mType === 'CALL') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-black text-teal-700 bg-teal-50 border border-teal-200/80 px-1.5 py-0.5 rounded-md shrink-0">
          <Phone className="w-2.5 h-2.5 shrink-0" />
          <span>Voice Call</span>
        </span>
      )
    }
    if (mType === 'VIDEO_CALL') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-black text-cyan-700 bg-cyan-50 border border-cyan-200/80 px-1.5 py-0.5 rounded-md shrink-0">
          <Video className="w-2.5 h-2.5 shrink-0" />
          <span>Video Call</span>
        </span>
      )
    }
    if (mType === 'VOICE') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-black text-indigo-700 bg-indigo-50 border border-indigo-200/80 px-1.5 py-0.5 rounded-md shrink-0">
          <Mic className="w-2.5 h-2.5 shrink-0" />
          <span>Voice</span>
        </span>
      )
    }
    if (mType === 'IMAGE') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-black text-sky-700 bg-sky-50 border border-sky-200/80 px-1.5 py-0.5 rounded-md shrink-0">
          <ImageIcon className="w-2.5 h-2.5 shrink-0" />
          <span>Photo</span>
        </span>
      )
    }
    if (mType === 'VIDEO') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-black text-purple-700 bg-purple-50 border border-purple-200/80 px-1.5 py-0.5 rounded-md shrink-0">
          <VideoIcon className="w-2.5 h-2.5 shrink-0" />
          <span>Video</span>
        </span>
      )
    }
    if (mType === 'FILE') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-black text-amber-800 bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 rounded-md shrink-0">
          <FileText className="w-2.5 h-2.5 shrink-0" />
          <span>File</span>
        </span>
      )
    }
    if (mType === 'DELETED') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-md shrink-0 italic">
          <Ban className="w-2.5 h-2.5 shrink-0" />
          <span>Deleted</span>
        </span>
      )
    }
    return null
  }

  // Dedicated New Group Creation State
  const [showNewGroupModal, setShowNewGroupModal] = useState(false)
  const [groupName, setGroupName] = useState('')
  const [groupDescription, setGroupDescription] = useState('')
  const [selectedMemberIds, setSelectedMemberIds] = useState<number[]>([])
  const [groupMemberSearch, setGroupMemberSearch] = useState('')
  const [isCreatingGroup, setIsCreatingGroup] = useState(false)

  // Directory Search State (Hospital Staff & Departments)
  const [directoryResults, setDirectoryResults] = useState<{
    users: Array<{ id: number; full_name: string; email: string; role: string; department?: string; avatar_url?: string }>
    departments: Array<{ slug: string; name: string; deptName: string; label: string }>
  }>({ users: [], departments: [] })
  const [isSearchingDirectory, setIsSearchingDirectory] = useState(false)

  // Department & Group Members in Profile Info Drawer
  const [departmentMembers, setDepartmentMembers] = useState<Array<{
    id: number
    full_name: string
    email: string
    role: string
    department?: string
    avatar_url?: string
    status?: string
    phone?: string
  }>>([])
  const [loadingDeptMembers, setLoadingDeptMembers] = useState<boolean>(false)

  // Message Deletion State
  const [contextMenu, setContextMenu] = useState<{
    x: number
    y: number
    msg: ChatMessageType
  } | null>(null)
  const [deleteConfirmMsg, setDeleteConfirmMsg] = useState<ChatMessageType | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  // Message Editing & Forwarding & Toast State
  const [editingMessage, setEditingMessage] = useState<ChatMessageType | null>(null)
  const [forwardModalMsg, setForwardModalMsg] = useState<ChatMessageType | null>(null)
  const [forwardTargetConv, setForwardTargetConv] = useState<ConversationSummary | null>(null)
  const [forwardSearchQuery, setForwardSearchQuery] = useState('')
  const [isForwarding, setIsForwarding] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  // Scroll & Viewport Refs and State
  const messagesContainerRef = useRef<HTMLDivElement | null>(null)
  const messagesEndRef = useRef<HTMLDivElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const photoInputRef = useRef<HTMLInputElement | null>(null)
  const videoInputRef = useRef<HTMLInputElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [visualHeight, setVisualHeight] = useState<number | null>(null)
  const [newMessagesCount, setNewMessagesCount] = useState<number>(0)
  const [isUserScrolledUp, setIsUserScrolledUp] = useState<boolean>(false)
  const lastMessageCountRef = useRef<number>(0)
  const isInitialLoadRef = useRef<boolean>(true)

  // Track mobile visual viewport (handles on-screen keyboard expanding/collapsing)
  useEffect(() => {
    if (typeof window === 'undefined') return

    const handleViewportChange = () => {
      if (window.innerWidth < 768) {
        const h = window.visualViewport ? window.visualViewport.height : window.innerHeight
        setVisualHeight(h)
        if (mobileShowChat) {
          window.scrollTo(0, 0)
        }
      } else {
        setVisualHeight(null)
      }
    }

    handleViewportChange()

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleViewportChange)
      window.visualViewport.addEventListener('scroll', handleViewportChange)
    }
    window.addEventListener('resize', handleViewportChange)

    return () => {
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleViewportChange)
        window.visualViewport.removeEventListener('scroll', handleViewportChange)
      }
      window.removeEventListener('resize', handleViewportChange)
    }
  }, [mobileShowChat])

  // Scroll to bottom when viewport shrinks (e.g. keyboard opens)
  useEffect(() => {
    if (mobileShowChat && visualHeight) {
      const timer = setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
      }, 100)
      return () => clearTimeout(timer)
    }
  }, [visualHeight, mobileShowChat])

  // Prevent background scroll when mobile chat is open
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (mobileShowChat && window.innerWidth < 768) {
      window.scrollTo(0, 0)
      const prevOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = prevOverflow
      }
    }
  }, [mobileShowChat])

  const currentUserId = user?.id ? Number(user.id) : null
  const currentUserName = user?.full_name || user?.name || 'Staff Member'
  const currentUserRole = user?.role || portalRole || 'STAFF'
  const currentUserDept = user?.department || portalDepartment || 'General'

  const [staffList, setStaffList] = useState<UserType[]>([])

  // Quick Emoji Presets
  const quickEmojis = ['👍', '✅', '🏥', '⚠️', '🩺', '💊', '🔬', '📋', '🚨', '🙏']

    // Helper to extract file extension, icon, and colors for file cards
  const getFileMeta = (fileName: string) => {
    const ext = (fileName || '').split('.').pop()?.toLowerCase() || ''
    if (ext === 'pdf') return { icon: '📕', label: 'PDF Document', ext: 'PDF', badgeColor: 'bg-rose-100 text-rose-700 border-rose-200' }
    if (['doc', 'docx'].includes(ext)) return { icon: '📘', label: 'Word Document', ext: 'DOC', badgeColor: 'bg-blue-100 text-blue-700 border-blue-200' }
    if (['xls', 'xlsx', 'csv'].includes(ext)) return { icon: '📊', label: 'Spreadsheet', ext: 'XLS', badgeColor: 'bg-emerald-100 text-emerald-700 border-emerald-200' }
    if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return { icon: '🗜️', label: 'Archive File', ext: 'ZIP', badgeColor: 'bg-amber-100 text-amber-700 border-amber-200' }
    if (['txt', 'rtf', 'log'].includes(ext)) return { icon: '📄', label: 'Text Document', ext: 'TXT', badgeColor: 'bg-slate-100 text-slate-700 border-slate-200' }
    if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext)) return { icon: '🖼️', label: 'Image File', ext: ext.toUpperCase(), badgeColor: 'bg-indigo-100 text-indigo-700 border-indigo-200' }
    if (['mp4', 'mov', 'webm', 'avi', 'mkv'].includes(ext)) return { icon: '🎥', label: 'Video File', ext: ext.toUpperCase(), badgeColor: 'bg-purple-100 text-purple-700 border-purple-200' }
    return { icon: '📎', label: 'Attachment File', ext: (ext || 'FILE').toUpperCase(), badgeColor: 'bg-slate-100 text-slate-700 border-slate-200' }
  }

  // Helper to detect deleted item type
  const getDeletedItemName = (msg: ChatMessageType) => {
    if (msg.msg_type === 'VOICE' || (msg.attachment_name || '').toLowerCase().includes('voice note')) return 'voice message'
    if (msg.msg_type === 'IMAGE' || (msg.attachment_type || '').startsWith('image/')) return 'photo'
    if (msg.msg_type === 'VIDEO' || (msg.attachment_type || '').startsWith('video/')) return 'video'
    if (msg.msg_type === 'FILE') return 'file'
    return 'message'
  }

  // Helper to show transient toast feedback
  const showToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3000)
  }

  // Handle copying complete message text & emojis to clipboard
  const handleCopyText = (text: string) => {
    if (!text) return
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text)
      showToast('✓ Message copied to clipboard')
    }
    setContextMenu(null)
  }

  // Handle direct file / media / voice download
  const handleDownloadAttachment = (url: string, fileName?: string) => {
    if (!url) return
    const a = document.createElement('a')
    a.href = url
    a.download = fileName || 'download'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    setContextMenu(null)
    showToast('✓ Download started')
  }

  // Handle start editing sent text message (strictly checks 15-minute window)
  const handleStartEdit = (msg: ChatMessageType) => {
    const elapsedMinutes = (Date.now() - new Date(msg.created_at).getTime()) / (1000 * 60)
    if (elapsedMinutes > 15 && currentUserRole !== 'ADMIN' && currentUserRole !== 'SUPER_ADMIN') {
      alert('Messages can only be edited within 15 minutes of sending.')
      setContextMenu(null)
      return
    }
    setEditingMessage(msg)
    setInputText(msg.message)
    setAttachment(null)
    setIsVoiceRecording(false)
    setShowEmojiPicker(false)
    setShowAttachMenu(false)
    setContextMenu(null)
    setTimeout(() => {
      inputRef.current?.focus()
    }, 100)
  }

  // Handle saving edited text message
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingMessage || !inputText.trim()) return
    try {
      setSending(true)
      const res = await chatService.editMessage(
        editingMessage.id,
        inputText.trim(),
        currentUserId || undefined,
        currentUserRole
      )
      // Update local message list
      setMessages(prev => prev.map(m => m.id === editingMessage.id ? {
        ...m,
        message: inputText.trim(),
        is_edited: true,
        edited_at: new Date().toISOString()
      } : m))
      broadcastRealtimeEvent({ type: HMS_EVENTS.MESSAGE_SENT })
      setEditingMessage(null)
      setInputText('')
      showToast('✓ Message updated')
      loadConversations(true)
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Failed to update message.')
    } finally {
      setSending(false)
    }
  }

  // Handle open forward modal
  const handleOpenForwardModal = (msg: ChatMessageType) => {
    setForwardModalMsg(msg)
    setForwardTargetConv(null)
    setForwardSearchQuery('')
    setContextMenu(null)
  }

  // Handle confirm message forwarding to target conversation
  const handleConfirmForward = async () => {
    if (!forwardModalMsg || !forwardTargetConv) return
    try {
      setIsForwarding(true)
      const targetDept = forwardTargetConv.department || forwardTargetConv.name.replace(/[^a-zA-Z0-9 ]/g, '').trim()

      await chatService.sendMessage({
        sender_id: currentUserId,
        sender_name: currentUserName,
        sender_role: currentUserRole,
        sender_dept: currentUserDept,
        target_dept: targetDept,
        recipient_id: forwardTargetConv.otherUserId || null,
        recipient_name: forwardTargetConv.otherUserName || null,
        recipient_role: forwardTargetConv.otherUserRole || null,
        conversation_id: forwardTargetConv.conversation_id,
        msg_type: forwardModalMsg.msg_type,
        message: forwardModalMsg.message,
        is_urgent: forwardModalMsg.is_urgent,
        is_forwarded: true,
        attachment_url: forwardModalMsg.attachment_url,
        attachment_name: forwardModalMsg.attachment_name,
        attachment_type: forwardModalMsg.attachment_type,
        attachment_size: forwardModalMsg.attachment_size
      })

      broadcastRealtimeEvent({ type: HMS_EVENTS.MESSAGE_SENT })
      showToast(`✓ Message forwarded to ${forwardTargetConv.name}`)
      setForwardModalMsg(null)
      setForwardTargetConv(null)
      loadConversations(true)
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Failed to forward message.')
    } finally {
      setIsForwarding(false)
    }
  }

  const handleOpenContextMenu = (e: React.MouseEvent, msg: ChatMessageType) => {
    e.preventDefault()
    e.stopPropagation()
    const clientX = e.clientX || (e.nativeEvent as any).touches?.[0]?.clientX || window.innerWidth / 2
    const clientY = e.clientY || (e.nativeEvent as any).touches?.[0]?.clientY || window.innerHeight / 2
    setContextMenu({
      x: Math.min(clientX, window.innerWidth - 230),
      y: Math.min(clientY, window.innerHeight - 200),
      msg
    })
  }

  const handleDeleteForMe = async (msg: ChatMessageType) => {
    try {
      setIsDeleting(true)
      await chatService.deleteMessage(msg.id, 'delete_for_me', currentUserId || undefined, currentUserRole)
      setMessages(prev => prev.filter(m => m.id !== msg.id))
      setContextMenu(null)
      loadConversations(true)
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Failed to remove message.')
    } finally {
      setIsDeleting(false)
    }
  }

  const handleConfirmDeleteForEveryone = async () => {
    if (!deleteConfirmMsg) return
    try {
      setIsDeleting(true)
      await chatService.deleteMessage(deleteConfirmMsg.id, 'delete_for_everyone', currentUserId || undefined, currentUserRole)
      broadcastRealtimeEvent({ type: HMS_EVENTS.MESSAGE_SENT })
      // Update local state to mark deleted for everyone (leaves visible placeholder)
      setMessages(prev => prev.map(m => m.id === deleteConfirmMsg.id ? { ...m, deleted_for_everyone: true, message: 'This message was deleted', attachment_url: null } : m))
      setDeleteConfirmMsg(null)
      setContextMenu(null)
      loadConversations(true)
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Failed to delete message for everyone.')
    } finally {
      setIsDeleting(false)
    }
  }

  // Load Conversations List
  const loadConversations = async (silent = false) => {
    if (!silent) setLoadingConv(true)
    try {
      const res = await chatService.getConversations({
        user_id: currentUserId || undefined,
        user_role: currentUserRole,
        user_dept: currentUserDept,
        user_name: currentUserName
      })
      if (res && Array.isArray(res.conversations)) {
        // Active conversation viewed right now has 0 unread on screen
        const updatedList = res.conversations.map(c => {
          if (c.conversation_id === activeConvId) {
            return { ...c, unreadCount: 0 }
          }
          return c
        })
        setConversations(updatedList)
        setTotalUnread(res.totalUnread || 0)
        setUnreadDirect(res.unreadDirect || 0)
        setUnreadDepartments(res.unreadDepartments || 0)
        setUnreadGroups(res.unreadGroups || 0)
        setUnreadAnnouncements(res.unreadAnnouncements || 0)
      }
    } catch (err) {
      console.warn('Error loading conversations:', err)
    } finally {
      if (!silent) setLoadingConv(false)
    }
  }

  // Load Messages for current active conversation
  const loadMessages = async (convId: string, silent = false) => {
    if (!silent) setLoadingMessages(true)
    try {
      const list = await chatService.getMessages({
        conversation_id: convId,
        user_id: currentUserId || undefined,
        user_role: currentUserRole,
        user_dept: currentUserDept
      })
      if (Array.isArray(list)) {
        setMessages(list)
        // Mark conversation as read
        chatService.markConversationAsRead(convId, currentUserId || undefined, currentUserRole, currentUserDept).catch(() => {})
      }
    } catch (err) {
      console.warn('Error loading messages:', err)
    } finally {
      if (!silent) setLoadingMessages(false)
    }
  }

  // Request browser notification permission on mount
  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {})
      }
    }
  }, [])

  // State for Top Emergency Alert Banner
  const [activeEmergencyAlert, setActiveEmergencyAlert] = useState<{
    id: number
    sender: string
    dept: string
    message: string
  } | null>(null)
  const handleAcknowledgeEmergency = () => setActiveEmergencyAlert(null)

  // Play Emergency Medical Alert Alarm Chime & Physical Vibration & Trigger System Notification
  const triggerEmergencyAlert = (senderName: string, dept: string, messageText: string, msgId: number) => {
    // 1. Audio Alarm Ring (Pulsing high-urgency clinical siren: 900Hz -> 700Hz -> 900Hz -> 700Hz)
    try {
      if (typeof window !== 'undefined') {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
        if (AudioCtx) {
          const ctx = new AudioCtx()
          if (ctx.state === 'suspended') ctx.resume()

          const osc = ctx.createOscillator()
          const gain = ctx.createGain()

          osc.type = 'sawtooth'
          osc.frequency.setValueAtTime(880, ctx.currentTime)
          osc.frequency.setValueAtTime(660, ctx.currentTime + 0.2)
          osc.frequency.setValueAtTime(880, ctx.currentTime + 0.4)
          osc.frequency.setValueAtTime(660, ctx.currentTime + 0.6)
          osc.frequency.setValueAtTime(950, ctx.currentTime + 0.8)

          gain.gain.setValueAtTime(0.35, ctx.currentTime)
          gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 1.4)

          osc.connect(gain)
          gain.connect(ctx.destination)

          osc.start(ctx.currentTime)
          osc.stop(ctx.currentTime + 1.4)
        }
      }
    } catch (err) {
      console.warn('Audio alarm error:', err)
    }

    // 2. Physical Vibration
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([400, 150, 400, 150, 800, 200, 800])
      }
    } catch (err) {
      console.warn('Vibration error:', err)
    }

    // 3. System Browser Notification
    try {
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        new Notification('🚨 HOSPITAL EMERGENCY ALERT', {
          body: `${senderName} (${dept}): ${messageText || 'Urgent Voice / Medical Alert'}`,
          icon: '/favicon.ico',
          tag: `emergency-${msgId}`
        })
      }
    } catch (err) {
      console.warn('Notification error:', err)
    }

    // 4. UI Top Floating Emergency Banner
    setActiveEmergencyAlert({
      id: msgId,
      sender: senderName,
      dept: dept,
      message: messageText || 'Emergency Voice / Clinical Message'
    })
  }

  // Initial Load
  useEffect(() => {
    loadConversations()
    // Fetch staff directory for New Message dialog
    userService.getUsers().then((res: any) => {
      const list = Array.isArray(res) ? res : res?.data || []
      setStaffList(list)
    }).catch(() => {})
  }, [user])

  // Change conversation and reset initial scroll flag
  useEffect(() => {
    isInitialLoadRef.current = true
    setNewMessagesCount(0)
    setIsUserScrolledUp(false)
    lastMessageCountRef.current = 0
    if (activeConvId) {
      loadMessages(activeConvId)
    }
  }, [activeConvId])

  // Smart Auto-Scroll Logic: Never force-scroll if user is reading older messages
  useEffect(() => {
    if (!messagesContainerRef.current) return
    const container = messagesContainerRef.current
    const prevCount = lastMessageCountRef.current
    const currentCount = messages.length

    if (isInitialLoadRef.current && currentCount > 0) {
      // First load of a conversation -> jump cleanly to latest message
      container.scrollTop = container.scrollHeight
      isInitialLoadRef.current = false
      setNewMessagesCount(0)
      setIsUserScrolledUp(false)
    } else if (currentCount > prevCount && prevCount > 0) {
      // New message(s) arrived
      const latestMsg = messages[messages.length - 1]
      const isSentByMe = currentUserId ? latestMsg?.sender_id === currentUserId : latestMsg?.sender_name === currentUserName

      if (isSentByMe || !isUserScrolledUp) {
        // User sent message OR user is already at bottom -> auto-scroll smoothly
        container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' })
        setNewMessagesCount(0)
      } else {
        // User is reading older messages -> PRESERVE POSITION and increment badge
        setNewMessagesCount(prev => prev + (currentCount - prevCount))
      }
    }
    lastMessageCountRef.current = currentCount
  }, [messages, currentUserId, currentUserName, isUserScrolledUp])

  // Scroll listener to detect when user scrolls up vs returns to bottom
  const handleMessageScroll = () => {
    if (!messagesContainerRef.current) return
    const { scrollTop, scrollHeight, clientHeight } = messagesContainerRef.current
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 120
    setIsUserScrolledUp(!isNearBottom)
    if (isNearBottom) {
      setNewMessagesCount(0)
    }
  }

  // Real-Time Event Sync across tabs & windows
  useRealtimeSync({
    intervalMs: 1500,
    onRefresh: () => {
      loadConversations(true)
      if (activeConvId) {
        loadMessages(activeConvId, true)
      }
    },
    onEvent: (event) => {
      const convId = event.data?.conversation_id || event.conversation_id || event.conversationId
      if (event.type === HMS_EVENTS.MESSAGE_SENT) {
        loadConversations(true)
        if (event.is_urgent || event.data?.is_urgent) {
          triggerEmergencyAlert(
            event.sender || 'Medical Staff',
            event.senderDept || 'Emergency',
            (typeof event.message === 'object' ? (event.message as any)?.message : event.message) || '🚨 Urgent Clinical Alert',
            Date.now()
          )
        } else {
          playRealtimeSound('message')
        }
        if (activeConvId && convId === activeConvId) {
          // If the full message object was passed in the event, optimistically append it if missing
          const incomingMsg = event.payload?.message || event.message
          if (incomingMsg && typeof incomingMsg === 'object' && incomingMsg.id) {
            setMessages(prev => {
              if (prev.some(m => m.id === incomingMsg.id)) return prev
              return [...prev, incomingMsg]
            })
          }
          loadMessages(activeConvId, true)
        }
      } else if (event.type === 'HMS_MESSAGES_READ') {
        if (activeConvId && convId === activeConvId) {
          setMessages(prev => prev.map(m => ({ ...m, is_read: true, status: 'READ' })))
          loadConversations(true)
        }
      } else if (event.type === 'HMS_CALL_EVENT') {
        if (event.data?.call_id || event.call_id) {
          const cId = event.data?.call_id || event.call_id
          chatService.getCall(cId).then(res => {
            if (res.call && String(res.call.receiver_id) === String(currentUserId) && (res.call.status === 'CALLING' || res.call.status === 'RINGING')) {
              setActiveCall(prev => (prev?.id === res.call.id && prev?.status === res.call.status ? prev : res.call))
            }
          }).catch(() => {})
        }
      } else if (event.type === 'HMS_TYPING') {
        if (convId === activeConvId && (event.data?.user_name || event.user_name) !== currentUserName) {
          setTypingUser(event.data?.user_name || event.user_name)
          if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
          typingTimeoutRef.current = setTimeout(() => {
            setTypingUser(null)
          }, 3500)
        }
      }
    }
  })

  // User Presence Heartbeat (every 25 seconds)
  useEffect(() => {
    if (!currentUserId) return
    chatService.sendPresenceHeartbeat(currentUserId).catch(() => {})
    const interval = setInterval(() => {
      chatService.sendPresenceHeartbeat(currentUserId).catch(() => {})
    }, 25000)
    return () => clearInterval(interval)
  }, [currentUserId])

  // Poll for incoming calls (including direct calls, department calls, and group calls)
  useEffect(() => {
    if (!currentUserId) return
    const checkCall = async () => {
      try {
        const res = await chatService.getActiveCallForUser(currentUserId, currentUserDept, currentUserRole)
        if (res?.call && (res.call.status === 'CALLING' || res.call.status === 'RINGING')) {
          if (String(res.call.caller_id) !== String(currentUserId)) {
            setActiveCall(prev => (prev?.id === res.call.id && prev?.status === res.call.status ? prev : res.call))
          }
        } else if (!res?.call) {
          setActiveCall(prev => {
            if (prev && String(prev.caller_id) !== String(currentUserId) && (prev.status === 'CALLING' || prev.status === 'RINGING')) {
              return null
            }
            return prev
          })
        }
      } catch (e) {
        // ignore
      }
    }
    checkCall()
    const intv = setInterval(checkCall, 2500)
    return () => clearInterval(intv)
  }, [currentUserId, currentUserDept, currentUserRole])

  // Check presence of other user in active direct conversation
  useEffect(() => {
    const activeConv = conversations.find(c => c.conversation_id === activeConvId)
    if (activeConv?.type === 'DIRECT' && activeConv.otherUserId) {
      chatService.getPresence([String(activeConv.otherUserId)]).then(res => {
        const p = res?.presence?.[String(activeConv.otherUserId)]
        if (p) setOtherUserPresence(p)
      }).catch(() => {})
    } else {
      setOtherUserPresence(null)
    }
  }, [activeConvId, conversations])

  // Fetch department members or group members when contact/profile drawer opens
  useEffect(() => {
    const activeConv = conversations.find(c => c.conversation_id === activeConvId)
    if (!showChatInfoDrawer || !activeConv) {
      setDepartmentMembers([])
      return
    }

    if (activeConv.type === 'DEPARTMENT') {
      setLoadingDeptMembers(true)
      chatService.getDepartmentMembers({
        department: activeConv.department || activeConv.name,
        conversation_id: activeConv.conversation_id,
        viewer_dept: currentUserDept,
        viewer_role: currentUserRole
      })
        .then(res => {
          if (res?.members) {
            setDepartmentMembers(res.members)
          }
        })
        .catch(err => {
          console.warn('Failed to load department members:', err)
        })
        .finally(() => {
          setLoadingDeptMembers(false)
        })
    } else if (activeConv.type === 'GROUP') {
      setLoadingDeptMembers(true)
      chatService.getGroups(currentUserId || 0)
        .then(res => {
          const grp = res?.groups?.find((g: any) => g.id === activeConv.conversation_id)
          if (grp?.members_json) {
            try {
              const parsed = JSON.parse(grp.members_json)
              setDepartmentMembers(parsed.map((m: any) => ({
                id: m.id || m,
                full_name: m.name || m.full_name || 'Staff Member',
                role: m.role || 'Member',
                department: m.dept || 'Hospital Group',
                email: m.email || ''
              })))
            } catch {}
          }
        })
        .catch(() => {})
        .finally(() => setLoadingDeptMembers(false))
    }
  }, [showChatInfoDrawer, activeConvId, conversations, currentUserDept, currentUserRole, currentUserId])

  // Close profile drawer on Escape key press
  useEffect(() => {
    if (!showChatInfoDrawer) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowChatInfoDrawer(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [showChatInfoDrawer])

  // Call Initiation Handler (supports Direct Staff, Departments, and Groups)
  const handleStartCall = async (callType: 'VOICE' | 'VIDEO') => {
    const activeConv = conversations.find(c => c.conversation_id === activeConvId)
    if (!activeConv || !currentUserId) {
      alert('Unable to place call: no active channel selected.')
      return
    }

    if (activeConv.type === 'ANNOUNCEMENT') {
      alert('Calls cannot be placed in the hospital announcement channel.')
      return
    }

    let targetUserId = activeConv.otherUserId || null
    if (!targetUserId && activeConv.conversation_id?.startsWith('direct_')) {
      const parts = activeConv.conversation_id.replace('direct_', '').split('_').map(Number)
      if (parts.length === 2 && currentUserId) {
        targetUserId = parts.find(id => id !== currentUserId) || parts[1]
      }
    }

    try {
      await initiateGlobalCall({
        conversationId: activeConv.conversation_id,
        recipientId: targetUserId,
        recipientName: activeConv.otherUserName || activeConv.name,
        recipientRole: activeConv.otherUserRole || activeConv.role || activeConv.department || 'Staff',
        recipientDept: activeConv.department,
        callType
      })
    } catch (err: any) {
      console.error('Failed to initiate call:', err)
    }
  }

  const handleCloseCall = useCallback(() => {
    setActiveCall(null)
  }, [])

  const handleCallEnded = useCallback((endedCall: CallLogType) => {
    setActiveCall(null)
    loadMessages(activeConvId || endedCall.conversation_id, true)
    loadConversations(true)
  }, [activeConvId, loadMessages, loadConversations])

  // Toggle emoji reactions
  const handleToggleReaction = async (messageId: number, emoji: string) => {
    if (!currentUserId) return
    try {
      const res = await chatService.toggleReaction(messageId, currentUserId, currentUserName, emoji)
      setMessages(prev => prev.map(m => m.id === messageId ? {
        ...m,
        reactions_json: JSON.stringify(res.reactions)
      } : m))
      broadcastRealtimeEvent({ type: HMS_EVENTS.MESSAGE_SENT, data: { conversation_id: activeConvId } })
    } catch (e) {
      console.error('Error toggling reaction', e)
    }
  }

  // Reply handler
  const handleStartReply = (msg: ChatMessageType) => {
    setReplyingTo(msg)
    setContextMenu(null)
    setTimeout(() => {
      inputRef.current?.focus()
    }, 100)
  }

  // Pin toggle handler
  const handleTogglePin = async (conv: ConversationSummary, e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    if (!currentUserId) return
    const newPinned = !conv.isPinned
    try {
      await chatService.setPreference(conv.conversation_id, currentUserId, { is_pinned: newPinned })
      setConversations(prev => prev.map(c => c.conversation_id === conv.conversation_id ? { ...c, isPinned: newPinned } : c))
      showToast(newPinned ? '📌 Pinned conversation' : 'Unpinned conversation')
    } catch (err) {
      console.error(err)
    }
  }

  // Mute notifications toggle handler
  const handleToggleMute = async (conv: ConversationSummary, e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    if (!currentUserId) return
    const newMuted = !conv.isMuted
    try {
      await chatService.setPreference(conv.conversation_id, currentUserId, { is_muted: newMuted })
      setConversations(prev => prev.map(c => c.conversation_id === conv.conversation_id ? { ...c, isMuted: newMuted } : c))
      showToast(newMuted ? '🔇 Notifications muted' : '🔔 Notifications unmuted')
    } catch (err) {
      console.error(err)
    }
  }

  // Archive conversation toggle handler
  const handleToggleArchive = async (conv: ConversationSummary, e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    if (!currentUserId) return
    const newArchived = !conv.isArchived
    try {
      await chatService.setPreference(conv.conversation_id, currentUserId, { is_archived: newArchived })
      setConversations(prev => prev.map(c => c.conversation_id === conv.conversation_id ? { ...c, isArchived: newArchived } : c))
      showToast(newArchived ? '🗄️ Conversation archived' : 'Conversation unarchived')
      if (newArchived && activeConvId === conv.conversation_id) {
        setMobileShowChat(false)
      }
    } catch (err) {
      console.error(err)
    }
  }

  // Select a conversation
  const handleSelectConversation = (conv: ConversationSummary) => {
    setActiveConvId(conv.conversation_id)
    setMobileShowChat(true)
    const prevCount = conv.unreadCount || 0
    if (prevCount > 0) {
      setTotalUnread(prev => Math.max(0, prev - prevCount))
      if (conv.type === 'DIRECT') {
        setUnreadDirect(prev => Math.max(0, prev - prevCount))
      } else if (conv.type === 'ANNOUNCEMENT') {
        setUnreadAnnouncements(prev => Math.max(0, prev - prevCount))
      } else if (conv.type === 'GROUP') {
        setUnreadGroups(prev => Math.max(0, prev - prevCount))
      } else {
        setUnreadDepartments(prev => Math.max(0, prev - prevCount))
      }
      chatService.markConversationAsRead(conv.conversation_id, currentUserId || undefined, currentUserRole, currentUserDept).catch(() => {})
    }
    // Mark as read in local state
    setConversations(prev =>
      prev.map(c => c.conversation_id === conv.conversation_id ? { ...c, unreadCount: 0 } : c)
    )
  }

  // Send message in current active conversation
  // Send a Voice Message
  const handleSendVoiceMessage = async (audioDataUrl: string, durationSec: number, durationFormatted: string) => {
    setIsVoiceRecording(false)
    setSending(true)
    try {
      const activeConv = conversations.find(c => c.conversation_id === activeConvId)
      
      let msgType = 'VOICE'
      let targetDept = activeConv?.department || 'ALL'
      let recipientId: number | null = null
      let recipientName: string | null = null
      let recipientRole: string | null = null

      if (activeConv?.type === 'DIRECT') {
        recipientId = activeConv.otherUserId || null
        recipientName = activeConv.otherUserName || activeConv.name || null
        recipientRole = activeConv.otherUserRole || null
      } else if (activeConv?.type === 'ANNOUNCEMENT') {
        targetDept = 'ALL'
      } else if (activeConv?.type === 'GROUP' || activeConvId?.startsWith('group_')) {
        targetDept = activeConv?.name || 'Group'
      }

      const newMsg = await chatService.sendMessage({
        sender_id: currentUserId,
        sender_name: currentUserName,
        sender_role: currentUserRole,
        sender_dept: currentUserDept,
        target_dept: targetDept,
        recipient_id: recipientId,
        recipient_name: recipientName,
        recipient_role: recipientRole,
        conversation_id: activeConvId || undefined,
        msg_type: 'VOICE',
        message: `🎙️ Voice Note (${durationFormatted})`,
        is_urgent: isUrgent,
        attachment_url: audioDataUrl,
        attachment_name: `Voice Note (${durationFormatted})`,
        attachment_type: 'audio/webm',
        attachment_size: durationFormatted
      })

      // Add to local message list immediately
      setMessages(prev => [...prev, newMsg])
      setIsUrgent(false)

      // Broadcast real-time message event
      broadcastRealtimeEvent({
        type: HMS_EVENTS.MESSAGE_SENT,
        sender: currentUserName,
        senderRole: currentUserRole,
        senderDept: currentUserDept,
        message: `🎙️ Voice Note (${durationFormatted})`,
        data: { conversation_id: activeConvId }
      })

      // Optimistically update conversation list as outgoing message with 0 unread for sender
      setConversations(prev => prev.map(c => {
        if (c.conversation_id === activeConvId) {
          return {
            ...c,
            lastMessage: `🎤 Voice note (${durationFormatted})`,
            lastMessageAt: new Date().toISOString(),
            lastMessageType: 'VOICE',
            lastMessageSentByMe: true,
            lastMessageRead: false,
            lastMessageStatus: 'SENT',
            unreadCount: 0
          }
        }
        return c
      }))

      loadConversations(true)
    } catch (err: any) {
      alert('Failed to send voice message: ' + (err.message || 'Server error'))
    } finally {
      setSending(false)
    }
  }

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const text = inputText.trim()
    if (!text && !attachment) return

    setSending(true)
    try {
      const activeConv = conversations.find(c => c.conversation_id === activeConvId)
      
      let msgType = activeConv?.type || 'DEPARTMENT'
      if (attachment) {
        if (attachment.mode === 'IMAGE') msgType = 'IMAGE'
        else if (attachment.mode === 'VIDEO') msgType = 'VIDEO'
        else if (attachment.mode === 'FILE') msgType = 'FILE'
      }
      let targetDept = activeConv?.department || 'ALL'
      let recipientId: number | null = null
      let recipientName: string | null = null
      let recipientRole: string | null = null

      if (activeConv?.type === 'DIRECT') {
        msgType = 'DIRECT'
        recipientId = activeConv.otherUserId || null
        recipientName = activeConv.otherUserName || activeConv.name || null
        recipientRole = activeConv.otherUserRole || null
      } else if (activeConv?.type === 'ANNOUNCEMENT') {
        msgType = 'ANNOUNCEMENT'
        targetDept = 'ALL'
      } else if (activeConv?.type === 'GROUP' || activeConvId?.startsWith('group_')) {
        msgType = 'GROUP'
        targetDept = activeConv?.name || 'Group'
      }

      const newMsg = await chatService.sendMessage({
        sender_id: currentUserId,
        sender_name: currentUserName,
        sender_role: currentUserRole,
        sender_dept: currentUserDept,
        target_dept: targetDept,
        recipient_id: recipientId,
        recipient_name: recipientName,
        recipient_role: recipientRole,
        conversation_id: activeConvId || undefined,
        msg_type: msgType,
        message: text,
        is_urgent: isUrgent,
        attachment_url: attachment?.url,
        attachment_name: attachment?.name,
        attachment_type: attachment?.type,
        attachment_size: attachment?.size,
        reply_to_id: replyingTo?.id || null,
        reply_to_snippet: replyingTo ? (replyingTo.message?.slice(0, 100) || (replyingTo.attachment_name ? `📎 ${replyingTo.attachment_name}` : 'Attachment')) : null,
        reply_to_sender: replyingTo?.sender_name || null
      })

      // Add to local message list immediately
      setMessages(prev => [...prev, newMsg])
      setInputText('')
      setIsUrgent(false)
      setAttachment(null)
      setShowEmojiPicker(false)
      setReplyingTo(null)

      // Broadcast real-time message event to all hospital portals
      broadcastRealtimeEvent({
        type: HMS_EVENTS.MESSAGE_SENT,
        sender: currentUserName,
        senderRole: currentUserRole,
        senderDept: currentUserDept,
        message: text,
        data: { conversation_id: activeConvId }
      })

      // Optimistically update conversation list as outgoing message with 0 unread for sender
      setConversations(prev => prev.map(c => {
        if (c.conversation_id === activeConvId) {
          const previewText = text || (attachment ? (attachment.mode === 'IMAGE' ? `📷 ${attachment.name || 'Photo'}` : attachment.mode === 'VIDEO' ? `🎥 ${attachment.name || 'Video'}` : `📎 ${attachment.name || 'Attachment'}`) : 'Sent an attachment')
          return {
            ...c,
            lastMessage: previewText,
            lastMessageAt: new Date().toISOString(),
            lastMessageType: msgType,
            lastMessageSentByMe: true,
            lastMessageRead: false,
            lastMessageStatus: 'SENT',
            unreadCount: 0
          }
        }
        return c
      }))

      loadConversations(true)
    } catch (err: any) {
      alert('Failed to send message: ' + (err.message || 'Server error'))
    } finally {
      setSending(false)
    }
  }

  // Handle file attachment selection with mode ('IMAGE' | 'VIDEO' | 'FILE')
  const handleAttachmentUpload = (e: React.ChangeEvent<HTMLInputElement>, mode: 'IMAGE' | 'VIDEO' | 'FILE' = 'FILE') => {
    const file = e.target.files?.[0]
    if (!file) return

    // Validate size (max 25MB)
    if (file.size > 25 * 1024 * 1024) {
      alert('File is too large. Maximum attachment size is 25 MB.')
      return
    }

    // Validate type (reject executables)
    const dangerousExtensions = ['.exe', '.bat', '.cmd', '.sh', '.msi', '.vbs', '.js', '.jar']
    const isDangerous = dangerousExtensions.some(ext => file.name.toLowerCase().endsWith(ext))
    if (isDangerous) {
      alert('Executable and script files are strictly blocked for hospital security.')
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      const base64Url = reader.result as string
      const sizeStr = file.size > 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.round(file.size / 1024)} KB`
      
      setAttachment({
        url: base64Url,
        name: file.name,
        type: file.type || (mode === 'IMAGE' ? 'image/jpeg' : mode === 'VIDEO' ? 'video/mp4' : 'application/octet-stream'),
        size: sizeStr,
        mode
      })
      setShowAttachMenu(false)
    }
    reader.readAsDataURL(file)
    // Clear input so same file can be selected again
    e.target.value = ''
  }

  // Debounced search across hospital users & departments
  useEffect(() => {
    if (!searchQuery.trim()) {
      setDirectoryResults({ users: [], departments: [] })
      setIsSearchingDirectory(false)
      return
    }

    setIsSearchingDirectory(true)
    const timer = setTimeout(async () => {
      try {
        const res = await chatService.searchDirectory(searchQuery.trim(), currentUserId || undefined)
        if (res && res.success) {
          setDirectoryResults({
            users: res.users || [],
            departments: res.departments || []
          })
        }
      } catch (err) {
        console.warn('Directory search error:', err)
      } finally {
        setIsSearchingDirectory(false)
      }
    }, 200)

    return () => clearTimeout(timer)
  }, [searchQuery, currentUserId])

  // Instant + Server-Merged Matching Staff Users
  const matchingStaffUsers = useMemo(() => {
    if (!searchQuery.trim()) return []
    const rawQ = searchQuery.toLowerCase().trim()
    const cleanQ = rawQ.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, ' ')
    const tokens = cleanQ.split(/\s+/).filter(Boolean)

    // 1. Instant local matching against staffList
    const localMatches = staffList.filter(s => {
      const name = (s.full_name || s.name || '').toLowerCase()
      const email = (s.email || '').toLowerCase()
      const role = (s.role || '').toLowerCase()
      const dept = (s.department || '').toLowerCase()
      const phone = (s.phone || '').toLowerCase()

      // Full substring match
      if (name.includes(rawQ) || email.includes(rawQ) || role.includes(rawQ) || dept.includes(rawQ) || phone.includes(rawQ)) {
        return true
      }

      // Token match: all entered tokens must match at least one attribute
      if (tokens.length > 0) {
        const allTokensMatch = tokens.every(tok => {
          if (name.includes(tok) || email.includes(tok) || dept.includes(tok) || phone.includes(tok)) return true
          if (role.includes(tok)) return true
          if ((tok === 'dr' || tok === 'doc' || tok === 'doctor') && (role.includes('doc') || name.includes('dr'))) return true
          if ((tok === 'nurse' || tok === 'nur') && role.includes('nur')) return true
          if ((tok === 'pharm' || tok === 'pharma') && (role.includes('pharm') || dept.includes('pharm'))) return true
          if (tok === 'lab' && (role.includes('lab') || dept.includes('lab'))) return true
          if ((tok === 'rad' || tok === 'xray' || tok === 'x-ray') && (role.includes('rad') || dept.includes('rad'))) return true
          if ((tok === 'rec' || tok === 'reception') && (role.includes('rec') || dept.includes('rec'))) return true
          if ((tok === 'admin' || tok === 'super') && role.includes('admin')) return true
          return false
        })
        if (allTokensMatch) return true
      }
      return false
    }).map(s => ({
      id: Number(s.id),
      full_name: s.full_name || s.name || 'Hospital Staff',
      email: s.email || '',
      role: s.role || 'Staff',
      department: s.department || 'General',
      avatar_url: s.avatar_url,
      isSelf: currentUserId ? Number(s.id) === currentUserId : false
    }))

    // 2. Merge with server directory results (deduplicate by id)
    const map = new Map<number, { id: number; full_name: string; email: string; role: string; department?: string; avatar_url?: string; isSelf?: boolean }>()
    localMatches.forEach(u => map.set(u.id, u))
    directoryResults.users.forEach(u => {
      if (!map.has(u.id)) {
        map.set(u.id, {
          ...u,
          isSelf: currentUserId ? u.id === currentUserId : false
        })
      }
    })

    return Array.from(map.values())
  }, [searchQuery, staffList, directoryResults.users, currentUserId])

  // Instant + Server-Merged Matching Departments
  const matchingDepartmentList = useMemo(() => {
    if (!searchQuery.trim()) return []
    const rawQ = searchQuery.toLowerCase().trim()
    const cleanQ = rawQ.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, ' ')
    const tokens = cleanQ.split(/\s+/).filter(Boolean)

    const localDeptMatches = STANDARD_DEPARTMENTS.filter(d => {
      const name = d.name.toLowerCase()
      const dept = d.deptName.toLowerCase()
      const label = d.label.toLowerCase()
      const slug = d.slug.toLowerCase()

      if (name.includes(rawQ) || dept.includes(rawQ) || label.includes(rawQ) || slug.includes(rawQ)) {
        return true
      }
      return tokens.some(tok => name.includes(tok) || dept.includes(tok) || label.includes(tok) || slug.includes(tok))
    })

    const map = new Map<string, { slug: string; name: string; deptName: string; label: string }>()
    localDeptMatches.forEach(d => map.set(d.slug, d))
    directoryResults.departments.forEach(d => {
      if (!map.has(d.slug)) {
        map.set(d.slug, d)
      }
    })

    return Array.from(map.values())
  }, [searchQuery, directoryResults.departments])

  // Start or open a direct chat with a staff member from directory search
  const handleStartDirectChatWithUser = (u: { id: number; full_name: string; role?: string; department?: string }) => {
    const myId = currentUserId || (typeof window !== 'undefined' ? Number(getTabUser()?.id || 0) : 1) || 1
    const minId = Math.min(myId, u.id)
    const maxId = Math.max(myId, u.id)
    const convId = `direct_${minId}_${maxId}`

    const existing = conversations.find(c => c.conversation_id === convId || c.otherUserId === u.id)
    if (existing) {
      handleSelectConversation(existing)
    } else {
      const optimisticConv: ConversationSummary = {
        conversation_id: convId,
        type: 'DIRECT',
        name: u.full_name,
        role: u.role || 'Staff',
        department: u.department || 'General',
        lastMessage: 'Direct conversation initiated',
        lastMessageType: 'TEXT',
        lastMessageAt: new Date().toISOString(),
        unreadCount: 0,
        otherUserId: u.id,
        otherUserName: u.full_name,
        otherUserRole: u.role || 'Staff',
        isUrgent: false,
        lastMessageSentByMe: true,
        lastMessageRead: true,
        lastMessageStatus: 'SENT'
      }
      setConversations(prev => [optimisticConv, ...prev.filter(c => c.conversation_id !== convId)])
      setActiveConvId(convId)
      setMobileShowChat(true)
    }
    setSearchQuery('')
  }

  // Start or open a department conversation from directory search
  const handleStartDeptChat = (dept: { slug: string; name: string; deptName: string }) => {
    let convId = 'dept_all_staff'
    if (dept.slug !== 'all' && dept.slug !== 'general') {
      const getLocalSlug = (d: string, r?: string) => {
        const dl = (d || '').toLowerCase()
        const ru = (r || '').toUpperCase()
        if (dl.includes('pharm') || ru === 'PHARMACIST') return 'pharmacy'
        if (dl.includes('recept') || dl.includes('front') || ru === 'RECEPTIONIST') return 'reception'
        if (dl.includes('doc') || dl.includes('cardio') || ru === 'DOCTOR') return 'doctors'
        if (dl.includes('nurs') || ru === 'NURSE') return 'nurses'
        if (dl.includes('lab') || ru === 'LAB_TECHNICIAN') return 'laboratory'
        if (dl.includes('radio') || ru === 'RADIOLOGIST') return 'radiology'
        if (dl.includes('admin') || ru === 'ADMIN' || ru === 'SUPER_ADMIN') return 'admin'
        return dl.replace(/[^a-z0-9]/g, '_') || 'general'
      }

      const sSlug = getLocalSlug(currentUserDept, currentUserRole)
      const tSlug = dept.slug
      if (sSlug !== tSlug) {
        const pair = [sSlug, tSlug].sort()
        convId = `dept_${pair[0]}_${pair[1]}`
      } else {
        convId = `dept_${tSlug}`
      }
    }

    const existing = conversations.find(c => c.conversation_id === convId)
    if (existing) {
      handleSelectConversation(existing)
    } else {
      const optimisticConv: ConversationSummary = {
        conversation_id: convId,
        type: 'DEPARTMENT',
        name: dept.name,
        role: dept.deptName,
        department: dept.deptName,
        lastMessage: 'Department channel opened',
        lastMessageType: 'TEXT',
        lastMessageAt: new Date().toISOString(),
        unreadCount: 0,
        isUrgent: false,
        lastMessageSentByMe: true,
        lastMessageRead: true,
        lastMessageStatus: 'SENT'
      }
      setConversations(prev => [optimisticConv, ...prev.filter(c => c.conversation_id !== convId)])
      setActiveConvId(convId)
      setMobileShowChat(true)
    }
    setSearchQuery('')
  }

  // Handle New Group Creation
  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!groupName.trim()) {
      alert('Please enter a group subject / name.')
      return
    }
    if (!currentUserId) {
      alert('User authentication error.')
      return
    }

    try {
      setIsCreatingGroup(true)
      const members = staffList
        .filter(s => selectedMemberIds.includes(Number(s.id)))
        .map(s => ({
          id: Number(s.id),
          name: s.full_name || s.name,
          role: s.role,
          dept: s.department
        }))

      const res = await chatService.createGroup({
        name: groupName.trim(),
        description: groupDescription.trim() || undefined,
        created_by: currentUserId,
        creator_name: currentUserName,
        creator_role: currentUserRole,
        creator_dept: currentUserDept,
        members
      })

      if (res && res.success && res.group) {
        showToast(`✓ Group "${res.group.name}" created!`)
        setShowNewGroupModal(false)
        setGroupName('')
        setGroupDescription('')
        setSelectedMemberIds([])
        setGroupMemberSearch('')

        // Reload conversations and select newly created group
        await loadConversations(true)
        setActiveConvId(res.group.id)
        setMobileShowChat(true)
        broadcastRealtimeEvent({ type: HMS_EVENTS.MESSAGE_SENT })
      }
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Failed to create group.')
    } finally {
      setIsCreatingGroup(false)
    }
  }

  // Archived Conversations Count
  const archivedCount = useMemo(() => conversations.filter(c => c.isArchived).length, [conversations])

  // Filtered Conversations List
  const filteredConversations = useMemo(() => {
    const list = conversations.filter(conv => {
      // Archived Filter: if tab is ARCHIVED, show only archived; otherwise exclude archived!
      if (filterTab === 'ARCHIVED') {
        if (!conv.isArchived) return false
      } else {
        if (conv.isArchived) return false
      }

      // Type Filter
      if (filterTab === 'DIRECT' && conv.type !== 'DIRECT') return false
      if (filterTab === 'DEPARTMENTS' && conv.type !== 'DEPARTMENT') return false
      if (filterTab === 'GROUPS' && conv.type !== 'GROUP') return false
      if (filterTab === 'ANNOUNCEMENTS' && conv.type !== 'ANNOUNCEMENT') return false

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchName = conv.name.toLowerCase().includes(q)
        const matchDept = (conv.department || '').toLowerCase().includes(q)
        const matchRole = (conv.role || '').toLowerCase().includes(q)
        const matchMsg = conv.lastMessage.toLowerCase().includes(q)
        return matchName || matchDept || matchRole || matchMsg
      }
      return true
    })

    return [...list].sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1
      if (!a.isPinned && b.isPinned) return 1
      return new Date(b.lastMessageAt || 0).getTime() - new Date(a.lastMessageAt || 0).getTime()
    })
  }, [conversations, filterTab, searchQuery])

  // In-Chat Filtered Messages
  const displayedMessages = useMemo(() => {
    if (!inChatSearchQuery.trim()) return messages
    const q = inChatSearchQuery.toLowerCase().trim()
    return messages.filter(m =>
      (m.message || '').toLowerCase().includes(q) ||
      (m.sender_name || '').toLowerCase().includes(q) ||
      (m.attachment_name || '').toLowerCase().includes(q)
    )
  }, [messages, inChatSearchQuery])

  // Shared Media in Active Conversation
  const sharedMedia = useMemo(() => {
    return messages.filter(m => m.attachment_url || m.msg_type === 'IMAGE' || m.msg_type === 'FILE' || m.msg_type === 'VOICE')
  }, [messages])

  // Active Conversation Details
  const activeConversation = conversations.find(c => c.conversation_id === activeConvId)

  // Reusable Conversation Card renderer
  const renderConversationCard = (conv: ConversationSummary) => {
    const isActive = conv.conversation_id === activeConvId
    const isAnnouncement = conv.type === 'ANNOUNCEMENT'
    const isDept = conv.type === 'DEPARTMENT'
    const isDirect = conv.type === 'DIRECT'
    const isGroup = conv.type === 'GROUP' || conv.conversation_id?.startsWith('group_')

    return (
      <div
        key={conv.conversation_id}
        onClick={() => handleSelectConversation(conv)}
        className={`group p-3.5 flex items-start gap-3 cursor-pointer transition-all border-l-4 ${
          isActive
            ? 'bg-blue-50/70 border-[#1E88E5]'
            : conv.unreadCount > 0
            ? 'border-rose-400 bg-rose-50/20 hover:bg-rose-50/40'
            : 'border-transparent hover:bg-slate-50'
        }`}
      >
        {/* Channel / Staff Avatar */}
        <div className="relative shrink-0">
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black text-base shadow-sm ${
            isAnnouncement
              ? 'bg-amber-100 text-amber-700'
              : isGroup
              ? 'bg-purple-100 text-purple-700'
              : isDept
              ? 'bg-blue-100 text-blue-700'
              : 'bg-emerald-100 text-emerald-800'
          }`}>
            {isAnnouncement ? '📢' : isGroup ? '👥' : isDept ? '🏥' : (conv.name.charAt(0) || '👤')}
          </div>
          {/* Online dot for direct staff */}
          {isDirect && (
            <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-500 border-2 border-white rounded-full" />
          )}
        </div>

        {/* Content Details */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              {conv.isPinned && (
                <span className="text-[10px] text-amber-500 shrink-0" title="Pinned to top">
                  📌
                </span>
              )}
              {conv.isMuted && (
                <span className="text-[10px] text-slate-400 shrink-0" title="Notifications muted">
                  🔇
                </span>
              )}
              <h4 className={`text-xs truncate ${isActive ? 'font-black text-blue-900' : (conv.unreadCount > 0 && !conv.lastMessageSentByMe && conv.conversation_id !== activeConvId) ? 'font-black text-slate-900' : 'font-bold text-slate-800'}`}>
                {conv.name}
              </h4>
              {isDirect && (
                <span className="px-1.5 py-0.2 rounded bg-indigo-50 border border-indigo-200/70 text-indigo-700 text-[9px] font-extrabold shrink-0">
                  🔒 Private
                </span>
              )}
              {isGroup && (
                <span className="px-1.5 py-0.2 rounded bg-purple-50 border border-purple-200/70 text-purple-700 text-[9px] font-extrabold shrink-0">
                  👥 Group
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0 ml-1">
              {conv.lastMessageAt && (
                <span className={`text-[10px] font-semibold ${(conv.unreadCount > 0 && !conv.lastMessageSentByMe && conv.conversation_id !== activeConvId) ? 'text-[#25D366] font-bold' : 'text-slate-400'}`}>
                  {new Date(conv.lastMessageAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
              <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition-opacity">
                <button
                  type="button"
                  onClick={(e) => handleToggleMute(conv, e)}
                  className="p-1 rounded text-[11px] hover:bg-slate-200/70 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                  title={conv.isMuted ? 'Unmute notifications' : 'Mute notifications'}
                >
                  {conv.isMuted ? '🔔' : '🔇'}
                </button>
                <button
                  type="button"
                  onClick={(e) => handleTogglePin(conv, e)}
                  className="p-1 rounded text-[11px] hover:bg-slate-200/70 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                  title={conv.isPinned ? 'Unpin' : 'Pin conversation'}
                >
                  📌
                </button>
                <button
                  type="button"
                  onClick={(e) => handleToggleArchive(conv, e)}
                  className="p-1 rounded text-[11px] hover:bg-slate-200/70 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                  title={conv.isArchived ? 'Unarchive' : 'Archive conversation'}
                >
                  🗄️
                </button>
              </div>
            </div>
          </div>

          {/* Role & Department subtext */}
          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-bold mb-1 flex-wrap">
            {conv.role && (
              <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 uppercase text-[9px]">
                {conv.role}
              </span>
            )}
            {conv.department && (
              <span className="truncate">{conv.department}</span>
            )}
          </div>

          {/* Last Message snippet + WhatsApp Ticks + Unread Badge */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
              {conv.isUrgent && (
                <span className="inline-flex items-center gap-0.5 text-[9px] font-black text-rose-700 bg-rose-100 border border-rose-200 px-1 py-0.2 rounded shrink-0 animate-pulse">
                  🚨 Urgent
                </span>
              )}
              {renderLastMessageTypeChip(conv)}
              <div className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden">
                {/* WhatsApp Outgoing Ticks: single grey ✓, double grey ✓✓, double blue ✓✓ */}
                {conv.lastMessageSentByMe && conv.lastMessage !== 'No messages yet in this channel.' && (
                  <span className="shrink-0 text-[11px] font-bold select-none leading-none" title={conv.lastMessageRead || conv.lastMessageStatus === 'READ' ? 'Read by recipient' : 'Sent'}>
                    {conv.lastMessageRead || conv.lastMessageStatus === 'READ' ? (
                      <span className="text-[#53bdeb] font-black">✓✓</span>
                    ) : conv.lastMessageStatus === 'DELIVERED' ? (
                      <span className="text-slate-400">✓✓</span>
                    ) : (
                      <span className="text-slate-400">✓</span>
                    )}
                  </span>
                )}
                <p className={`text-[11px] truncate ${(conv.unreadCount > 0 && !conv.lastMessageSentByMe && conv.conversation_id !== activeConvId) ? 'font-black text-slate-950' : 'text-slate-500'}`}>
                  {conv.lastMessage}
                </p>
              </div>
            </div>
            {/* WhatsApp-style Unread Counter Badge (ONLY for receiver on incoming unread messages!) */}
            {conv.unreadCount > 0 && !conv.lastMessageSentByMe && conv.conversation_id !== activeConvId && (
              <span className="min-w-[19px] h-[19px] px-1 text-[10px] font-black rounded-full bg-[#25D366] text-white shadow-xs shrink-0 flex items-center justify-center animate-pulse">
                <span>{conv.unreadCount > 99 ? '99+' : conv.unreadCount}</span>
              </span>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full md:h-[calc(100vh-80px)] lg:h-[calc(100vh-100px)] bg-transparent rounded-none md:rounded-3xl overflow-hidden border-0 md:border md:border-slate-200/80 shadow-none md:shadow-lg w-full max-w-full">
      
      {/* Top Floating Emergency Notification Alert Banner */}
      {activeEmergencyAlert && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[120] max-w-xl w-[92%] bg-rose-600 text-white p-3.5 rounded-2xl shadow-2xl border-2 border-rose-300 flex items-center justify-between gap-3 animate-bounce">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-2xl animate-pulse">🚨</span>
            <div className="min-w-0">
              <p className="font-black text-xs uppercase tracking-wider text-rose-100">
                EMERGENCY ALERT: {activeEmergencyAlert.sender} ({activeEmergencyAlert.dept})
              </p>
              <p className="font-bold text-xs truncate text-white">
                {activeEmergencyAlert.message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAcknowledgeEmergency}
            className="px-3 py-1 bg-white text-rose-700 font-black text-xs rounded-xl shadow-sm hover:bg-rose-50 cursor-pointer shrink-0"
          >
            Acknowledge ✓
          </button>
        </div>
      )}

      {/* ================= MAIN TWO-PANEL CONTAINER ================= */}
      <div className="flex flex-1 min-h-0 relative">
        
        {/* ================= LEFT PANEL: CONVERSATION DIRECTORY ================= */}
        <div className={`w-full md:w-80 lg:w-96 bg-white border-r border-slate-200 flex flex-col shrink-0 ${
          mobileShowChat ? 'hidden md:flex' : 'flex'
        }`}>
          
          {/* Top Bar: Title & New Message Button */}
          <div className="p-3 sm:p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-[#1E88E5]/10 text-[#1E88E5] flex items-center justify-center font-black text-sm sm:text-lg shrink-0 relative">
                💬
                {totalUnread > 0 && (
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-rose-500 border-2 border-white animate-ping" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-xs sm:text-sm font-black text-slate-900 tracking-tight leading-tight truncate">Conversations</h2>
                  {totalUnread > 0 && (
                    <span className="inline-flex items-center px-1.5 py-0.2 rounded-full text-[9px] font-black bg-rose-500 text-white shadow-xs animate-pulse shrink-0">
                      {totalUnread > 99 ? '99+' : totalUnread} new
                    </span>
                  )}
                </div>
                <p className="text-[10px] sm:text-[11px] font-bold text-slate-400 truncate">
                  {totalUnread > 0 ? `${totalUnread} unread across all channels` : 'Staff & Channels'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => setShowNewGroupModal(true)}
                className="px-3 py-1.5 sm:py-2 rounded-xl bg-[#1E88E5] hover:bg-[#1976D2] text-white text-xs font-black shadow-sm shadow-blue-500/20 transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 shrink-0"
                title="Create a new hospital group"
              >
                <span>＋</span>
                <span>New</span>
              </button>
            </div>
          </div>

          {/* Search Bar */}
          <div className="p-3 border-b border-slate-100">
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-slate-400 text-xs">🔍</span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search staff, dept, or messages..."
                className="w-full pl-8 pr-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E88E5]"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-xs text-slate-400 hover:text-slate-600"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1 px-3 py-2 border-b border-slate-100 bg-slate-50/30 overflow-x-auto text-[11px] font-bold">
            {[
              { id: 'ALL', label: 'All', count: totalUnread },
              { id: 'DIRECT', label: 'Direct', count: unreadDirect },
              { id: 'DEPARTMENTS', label: 'Departments', count: unreadDepartments },
              { id: 'GROUPS', label: 'Groups', count: unreadGroups },
              { id: 'ANNOUNCEMENTS', label: '📢 News', count: unreadAnnouncements },
              ...(archivedCount > 0 ? [{ id: 'ARCHIVED', label: `🗄️ Archived (${archivedCount})`, count: 0 }] : [])
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setFilterTab(tab.id as any)}
                className={`px-3 py-1.5 rounded-lg whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  filterTab === tab.id
                    ? 'bg-[#1E88E5] text-white font-black shadow-sm'
                    : 'text-slate-600 hover:bg-slate-200/60'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-black leading-tight ${
                    filterTab === tab.id ? 'bg-white/30 text-white' : 'bg-rose-500 text-white shadow-xs'
                  }`}>
                    {tab.count > 99 ? '99+' : tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Conversation List & Directory Search Results */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
            {searchQuery.trim() ? (
              <div className="p-2 space-y-3">
                {isSearchingDirectory && (
                  <div className="p-3 text-center text-xs font-semibold text-slate-400 flex items-center justify-center gap-2">
                    <span className="w-3.5 h-3.5 border-2 border-[#1E88E5] border-t-transparent rounded-full animate-spin" />
                    <span>Searching hospital directory...</span>
                  </div>
                )}

                {/* MATCHING HOSPITAL STAFF MEMBERS */}
                {matchingStaffUsers.length > 0 && (
                  <div className="bg-slate-50/70 rounded-2xl p-2.5 border border-slate-200/60">
                    <div className="px-2 py-1 text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center justify-between mb-1">
                      <span>👥 Hospital Staff</span>
                      <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full text-[9px] font-black">{matchingStaffUsers.length}</span>
                    </div>
                    <div className="space-y-1">
                      {matchingStaffUsers.map(u => (
                        <div
                          key={`dir-user-${u.id}`}
                          onClick={() => handleStartDirectChatWithUser(u)}
                          className="p-2.5 rounded-xl hover:bg-white transition-all flex items-center gap-2.5 cursor-pointer group shadow-2xs hover:shadow-xs border border-transparent hover:border-blue-100"
                        >
                          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-xs">
                            {u.full_name?.charAt(0)?.toUpperCase() || 'U'}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-black text-slate-900 group-hover:text-[#1E88E5] truncate">{u.full_name}</p>
                            <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-semibold truncate">
                              <span className="text-[#1E88E5] font-bold">{u.role || 'Staff'}</span>
                              <span>•</span>
                              <span>{u.department || 'Hospital'}</span>
                            </div>
                          </div>
                          <span className="text-[11px] text-[#1E88E5] font-black opacity-0 group-hover:opacity-100 transition-opacity pr-1">
                            Message →
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* MATCHING HOSPITAL DEPARTMENTS */}
                {matchingDepartmentList.length > 0 && (
                  <div className="bg-slate-50/70 rounded-2xl p-2.5 border border-slate-200/60">
                    <div className="px-2 py-1 text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center justify-between mb-1">
                      <span>🏥 Hospital Departments</span>
                      <span className="bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full text-[9px] font-black">{matchingDepartmentList.length}</span>
                    </div>
                    <div className="space-y-1">
                      {matchingDepartmentList.map(d => (
                        <div
                          key={`dir-dept-${d.slug}`}
                          onClick={() => handleStartDeptChat(d)}
                          className="p-2.5 rounded-xl hover:bg-white transition-all flex items-center gap-2.5 cursor-pointer group shadow-2xs hover:shadow-xs border border-transparent hover:border-emerald-100"
                        >
                          <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 font-black text-xs flex items-center justify-center shrink-0 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                            🏥
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-black text-slate-900 group-hover:text-emerald-700 truncate">{d.name}</p>
                            <p className="text-[10px] text-slate-400 font-semibold truncate">Click to message department</p>
                          </div>
                          <span className="text-[11px] text-emerald-600 font-black opacity-0 group-hover:opacity-100 transition-opacity pr-1">
                            Open →
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* MATCHING RECENT CONVERSATIONS */}
                {filteredConversations.length > 0 && (
                  <div className="space-y-1">
                    <div className="px-2 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center justify-between">
                      <span>💬 Matching Chats</span>
                      <span className="bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded-md font-black">{filteredConversations.length}</span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {filteredConversations.map(conv => renderConversationCard(conv))}
                    </div>
                  </div>
                )}

                {!isSearchingDirectory && matchingStaffUsers.length === 0 && matchingDepartmentList.length === 0 && filteredConversations.length === 0 && (
                  <div className="p-8 text-center text-slate-400 space-y-2">
                    <span className="text-3xl">🔍</span>
                    <p className="text-xs font-bold text-slate-700">No results found</p>
                    <p className="text-[11px] text-slate-400">
                      No staff member or department matches "{searchQuery}".
                    </p>
                  </div>
                )}
              </div>
            ) : loadingConv && conversations.length === 0 ? (
              <div className="p-6 text-center text-slate-400 text-xs font-bold animate-pulse">
                Loading hospital channels...
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="p-8 text-center text-slate-400 space-y-2">
                <span className="text-3xl">🔍</span>
                <p className="text-xs font-bold text-slate-700">No conversations found</p>
                <p className="text-[11px] text-slate-400">
                  {filterTab === 'GROUPS' ? 'No groups yet. Click "New" to create a group.' : 'Try another filter or click "New" to start a group.'}
                </p>
              </div>
            ) : (
              filteredConversations.map(conv => renderConversationCard(conv))
            )}
          </div>
        </div>

        {/* ================= RIGHT PANEL: ACTIVE CHAT THREAD ================= */}
        <div 
          style={mobileShowChat && visualHeight ? { height: `${visualHeight}px` } : undefined}
          className={`flex-1 bg-transparent flex flex-col min-w-0 ${
            mobileShowChat 
              ? 'fixed top-0 left-0 right-0 z-50 md:relative md:top-auto md:left-auto md:right-auto md:z-auto flex h-[100dvh] md:h-auto bg-slate-50' 
              : 'hidden md:flex'
          }`}
        >
          
          {activeConversation ? (
            <>
              {/* Thread Header */}
              <div className="relative z-30 px-3 py-2.5 sm:px-4 sm:py-3 lg:px-5 bg-white/95 backdrop-blur-md border-b border-slate-200/80 flex items-center justify-between shrink-0 shadow-2xs">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  {/* Back button for mobile */}
                  <button
                    onClick={() => setMobileShowChat(false)}
                    className="md:hidden px-2.5 py-1.5 rounded-xl bg-slate-100 active:bg-slate-200 flex items-center gap-1.5 text-slate-700 font-bold text-xs shrink-0 transition-colors"
                    title="Back to Conversations"
                    aria-label="Back"
                  >
                    <span className="text-sm">←</span>
                    <span className="text-[11px] font-bold hidden xs:inline">Chats</span>
                    {totalUnread > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center">
                        {totalUnread > 99 ? '99+' : totalUnread}
                      </span>
                    )}
                  </button>

                  <div
                    onClick={() => setShowChatInfoDrawer(true)}
                    className="flex items-center gap-2.5 sm:gap-3 min-w-0 cursor-pointer hover:opacity-90 transition-opacity"
                    title="Click to view contact & channel info"
                  >
                    <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl flex items-center justify-center font-black text-base shadow-xs shrink-0 ${
                      activeConversation.type === 'ANNOUNCEMENT'
                        ? 'bg-amber-100 text-amber-700'
                        : activeConversation.type === 'GROUP'
                        ? 'bg-purple-100 text-purple-700'
                        : activeConversation.type === 'DEPARTMENT'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}>
                      {activeConversation.type === 'ANNOUNCEMENT' ? '📢' : activeConversation.type === 'GROUP' ? '👥' : activeConversation.type === 'DEPARTMENT' ? '🏥' : (activeConversation.name?.charAt(0) || '👤')}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-xs sm:text-sm font-black text-slate-900 tracking-tight truncate leading-snug">
                          {activeConversation.name}
                        </h3>
                        {activeConversation.type === 'DIRECT' && (
                          <span className="px-1.5 py-0.2 rounded bg-indigo-50 border border-indigo-200/70 text-indigo-700 text-[9px] font-extrabold shrink-0">
                            🔒 Private Direct
                          </span>
                        )}
                        {activeConversation.type === 'GROUP' && (
                          <span className="px-1.5 py-0.2 rounded bg-purple-50 border border-purple-200/70 text-purple-700 text-[9px] font-extrabold shrink-0">
                            👥 Group
                          </span>
                        )}
                        {activeConversation.isMuted && (
                          <span className="text-xs text-slate-400 shrink-0" title="Notifications muted">
                            🔇
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] text-slate-500 font-semibold truncate">
                        {activeConversation.role && (
                          <span className="px-1.5 py-0.2 rounded bg-blue-50 text-[#1E88E5] font-bold text-[9px] sm:text-[10px] shrink-0">
                            {activeConversation.role}
                          </span>
                        )}
                        <span className="truncate">{activeConversation.department || 'Hospital Network'}</span>

                        {/* Typing indicator or Presence indicator */}
                        {typingUser ? (
                          <span className="text-emerald-600 font-bold flex items-center gap-1 shrink-0 animate-pulse">
                            <span>✍️</span>
                            <span>{typingUser} is typing...</span>
                          </span>
                        ) : activeConversation.type === 'DIRECT' && otherUserPresence ? (
                          otherUserPresence.is_online ? (
                            <span className="text-emerald-600 font-bold flex items-center gap-1 shrink-0">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block animate-pulse" />
                              Online
                            </span>
                          ) : (
                            <span className="text-slate-400 font-medium text-[10px] truncate">
                              {otherUserPresence.last_seen ? `Last seen ${new Date(otherUserPresence.last_seen).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Offline'}
                            </span>
                          )
                        ) : (
                          <span className="text-emerald-600 font-bold flex items-center gap-1 shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block animate-pulse" />
                            Live
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Header: Call Action Buttons, Search & Menu */}
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  {/* WhatsApp Voice & Video Call Buttons (Available for direct chats, departments, and groups) */}
                  {activeConversation.type !== 'ANNOUNCEMENT' && (
                    <div className="flex items-center gap-1 sm:gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleStartCall('VOICE')}
                        className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-700 font-bold text-xs flex items-center gap-1.5 border border-teal-200/80 shadow-2xs active:scale-95 transition-all cursor-pointer"
                        title={activeConversation.type === 'DEPARTMENT' ? `Start Department Voice Call with ${activeConversation.name}` : activeConversation.type === 'GROUP' ? `Start Group Voice Call` : `Start Secure Voice Call`}
                      >
                        <span className="text-sm">📞</span>
                        <span className="hidden md:inline text-[11px]">Voice Call</span>
                      </button>
                    </div>
                  )}

                  {/* In-Chat Search Button */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowInChatSearch(prev => !prev)
                      if (showInChatSearch) setInChatSearchQuery('')
                    }}
                    className={`p-2 rounded-xl text-xs transition-colors cursor-pointer ${
                      showInChatSearch ? 'bg-blue-100 text-[#1E88E5] font-black' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                    title="Search in this conversation"
                  >
                    🔍
                  </button>

                  {/* Three-Dots Menu */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowChatMenu(prev => !prev)}
                      className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
                      title="More options"
                    >
                      ⋮
                    </button>

                    {showChatMenu && (
                      <>
                        {/* Transparent backdrop to close menu on outside click */}
                        <div 
                          className="fixed inset-0 z-40" 
                          onClick={() => setShowChatMenu(false)} 
                        />
                        <div className="absolute right-0 top-full mt-1.5 w-52 bg-white rounded-2xl shadow-2xl border border-slate-200/90 py-1.5 z-50 text-xs font-semibold animate-in fade-in zoom-in-95 duration-150">
                        <button
                          type="button"
                          onClick={() => {
                            setShowChatInfoDrawer(true)
                            setShowChatMenu(false)
                          }}
                          className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                        >
                          <span>ℹ️</span>
                          <span>Contact & Channel Info</span>
                        </button>
                        {activeConversation.type !== 'ANNOUNCEMENT' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setShowChatMenu(false)
                                handleStartCall('VOICE')
                              }}
                              className="w-full px-3.5 py-2 text-left hover:bg-teal-50 flex items-center gap-2 text-teal-700 font-semibold cursor-pointer"
                            >
                              <span>📞</span>
                              <span>Voice Call</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setShowInChatSearch(true)
                            setShowChatMenu(false)
                          }}
                          className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                        >
                          <span>🔍</span>
                          <span>Search in Chat</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleToggleMute(activeConversation)
                            setShowChatMenu(false)
                          }}
                          className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                        >
                          <span>{activeConversation.isMuted ? '🔔' : '🔇'}</span>
                          <span>{activeConversation.isMuted ? 'Unmute Notifications' : 'Mute Notifications'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleTogglePin(activeConversation)
                            setShowChatMenu(false)
                          }}
                          className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                        >
                          <span>📌</span>
                          <span>{activeConversation.isPinned ? 'Unpin Conversation' : 'Pin Conversation'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleToggleArchive(activeConversation)
                            setShowChatMenu(false)
                          }}
                          className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                        >
                          <span>🗄️</span>
                          <span>{activeConversation.isArchived ? 'Unarchive Conversation' : 'Archive Conversation'}</span>
                        </button>
                      </div>
                    </>
                  )}
                  </div>
                </div>
              </div>

              {/* In-Chat Search Bar */}
              {showInChatSearch && (
                <div className="px-4 py-2.5 bg-slate-50/90 border-b border-slate-200/80 flex items-center gap-2.5 animate-in slide-in-from-top duration-200 shrink-0">
                  <span className="text-xs text-slate-400">🔍</span>
                  <input
                    type="text"
                    value={inChatSearchQuery}
                    onChange={(e) => setInChatSearchQuery(e.target.value)}
                    placeholder="Search messages in this conversation..."
                    className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E88E5]"
                    autoFocus
                  />
                  {inChatSearchQuery && (
                    <span className="text-[10px] font-bold text-slate-500 shrink-0">
                      {displayedMessages.length} {displayedMessages.length === 1 ? 'match' : 'matches'}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowInChatSearch(false)
                      setInChatSearchQuery('')
                    }}
                    className="p-1 rounded-lg hover:bg-slate-200 text-slate-400 hover:text-slate-700 text-xs cursor-pointer"
                    title="Close search"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Messages Stream Container with Smart Scroll */}
              <div
                ref={messagesContainerRef}
                onScroll={handleMessageScroll}
                className="flex-1 overflow-y-auto p-4 lg:p-6 space-y-3 custom-scrollbar bg-transparent relative z-10"
              >
                {loadingMessages ? (
                  <div className="h-full flex items-center justify-center text-slate-400 text-xs font-bold animate-pulse">
                    Loading conversation history...
                  </div>
                ) : displayedMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-2 p-6">
                    <span className="text-4xl">{inChatSearchQuery ? '🔍' : '💬'}</span>
                    <p className="text-sm font-bold text-slate-700">
                      {inChatSearchQuery ? `No messages matching "${inChatSearchQuery}"` : 'No messages yet'}
                    </p>
                    <p className="text-xs text-slate-400 max-w-xs text-center">
                      {inChatSearchQuery ? 'Try searching with different keywords.' : `Send a message below to start communicating with ${activeConversation.name}.`}
                    </p>
                  </div>
                ) : (
                  displayedMessages.map((msg, index) => {
                    const isMe = Boolean(
                      (currentUserId && msg.sender_id === currentUserId) ||
                      (currentUserName && msg.sender_name && msg.sender_name.toLowerCase().trim() === currentUserName.toLowerCase().trim()) ||
                      (currentUserDept && msg.sender_dept && msg.sender_dept.toLowerCase().trim() === currentUserDept.toLowerCase().trim() && msg.msg_type !== 'DIRECT')
                    )
                    const timeStr = new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    const isMedia = msg.msg_type === 'VOICE' || msg.msg_type === 'IMAGE' || msg.msg_type === 'VIDEO' || msg.msg_type === 'FILE' || Boolean(msg.attachment_url)

                    return (
                      <div
                        key={msg.id || index}
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        {/* Sender info (for group channels) */}
                        {!isMe && (
                          <div className="flex items-center gap-1.5 mb-1 px-1 text-[10px] font-bold text-slate-500">
                            <span className="text-slate-800 font-extrabold">{msg.sender_name}</span>
                            <span className="px-1.5 py-0.2 rounded bg-slate-200 text-slate-700 text-[9px]">
                              {msg.sender_role}
                            </span>
                            {msg.sender_dept && <span className="text-slate-400">• {msg.sender_dept}</span>}
                          </div>
                        )}

                        {/* Urgent Alert Banner */}
                        {msg.is_urgent && (
                          <div className="mb-1.5 px-3 py-1 rounded-xl bg-rose-600 text-white font-black text-[10px] flex items-center gap-1.5 shadow-md shadow-rose-500/30 animate-pulse">
                            <span>🚨</span>
                            <span>URGENT CLINICAL ALERT</span>
                          </div>
                        )}

                        {/* WhatsApp Call Log Timeline Record */}
                        {(msg.msg_type === 'CALL' || msg.msg_type === 'VIDEO_CALL' || msg.call_id) ? (
                          <div className={`my-1 p-3 rounded-2xl flex items-center gap-3 border shadow-2xs max-w-sm ${
                            msg.message.toLowerCase().includes('missed') || msg.message.toLowerCase().includes('declined')
                              ? 'bg-rose-50/90 border-rose-200 text-rose-800'
                              : 'bg-emerald-50/90 border-emerald-200 text-emerald-900'
                          }`}>
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-lg shrink-0 ${
                              msg.message.toLowerCase().includes('missed') || msg.message.toLowerCase().includes('declined')
                                ? 'bg-rose-100 text-rose-600'
                                : 'bg-emerald-100 text-emerald-600'
                            }`}>
                              {msg.msg_type === 'VIDEO_CALL' ? '📹' : '📞'}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-black truncate">{msg.message}</p>
                                <span className="text-[10px] text-slate-400 font-bold shrink-0">{timeStr}</span>
                              </div>
                              <p className="text-[10px] text-slate-500 font-medium">
                                {msg.sender_name} • {msg.sender_role || 'Hospital Staff'}{msg.sender_dept ? ` (${msg.sender_dept})` : ''}
                              </p>
                            </div>
                          </div>
                        ) : msg.deleted_for_everyone ? (
                          /* Delete for Everyone Placeholder Indicator */
                          <div
                            className={`relative max-w-[85%] sm:max-w-md rounded-2xl px-3.5 py-2.5 text-xs shadow-2xs select-none border transition-all ${
                              isMe
                                ? 'bg-slate-100/90 text-slate-500 border-slate-200/80 rounded-tr-xs'
                                : 'bg-slate-50 text-slate-500 border-slate-200/80 rounded-tl-xs'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2 text-slate-500 italic font-medium">
                                <span className="text-sm">🗑️</span>
                                <span>
                                  {isMe
                                    ? `You deleted this ${getDeletedItemName(msg)}`
                                    : `${msg.sender_name || 'Sender'} deleted this ${getDeletedItemName(msg)}`}
                                </span>
                              </div>
                              <span className="text-[9px] font-bold text-slate-400 shrink-0 select-none">
                                {timeStr}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div
                            onDoubleClick={(e) => handleOpenContextMenu(e, msg)}
                            onContextMenu={(e) => handleOpenContextMenu(e, msg)}
                            title="Double-click or tap for message options"
                            className={`relative group max-w-[85%] sm:max-w-md lg:max-w-lg rounded-2xl text-xs shadow-sm select-none cursor-pointer transition-all ${
                              msg.is_urgent
                                ? `bg-rose-600 text-white border-2 border-rose-400 shadow-rose-500/25 px-3.5 py-2.5 ${isMe ? 'rounded-tr-xs' : 'rounded-tl-xs'}`
                                : (msg.msg_type === 'IMAGE' || (msg.attachment_type?.startsWith('image/') && msg.msg_type !== 'FILE'))
                                ? `bg-transparent border-0 shadow-none p-0 overflow-hidden ${isMe ? 'items-end' : 'items-start'}`
                                : (msg.msg_type === 'VIDEO' || (msg.attachment_type?.startsWith('video/') && msg.msg_type !== 'FILE'))
                                ? `bg-transparent border-0 shadow-none p-0 overflow-hidden ${isMe ? 'items-end' : 'items-start'}`
                                : msg.msg_type === 'FILE'
                                ? `bg-white text-slate-800 border border-slate-200/90 shadow-sm p-1.5 ${isMe ? 'rounded-tr-xs' : 'rounded-tl-xs'}`
                                : isMe
                                ? 'bg-[#1E88E5] text-white rounded-tr-xs shadow-blue-500/15 border border-blue-400/40 px-3.5 py-2'
                                : 'bg-white text-slate-800 border border-slate-200/90 rounded-tl-xs shadow-2xs px-3.5 py-2'
                            }`}
                          >
                            {/* WhatsApp Floating Emoji Reactions Bar on Hover */}
                            <div className={`absolute -top-7 ${isMe ? 'right-2' : 'left-2'} hidden group-hover:flex items-center gap-1 bg-white/95 backdrop-blur-md rounded-full px-2 py-1 shadow-lg border border-slate-200/90 z-20 animate-in fade-in zoom-in-95`}>
                              {['👍', '❤️', '😂', '😮', '😢', '🙏'].map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleToggleReaction(msg.id, emoji)
                                  }}
                                  className="text-sm hover:scale-125 active:scale-95 transition-transform p-0.5 cursor-pointer"
                                  title={`React ${emoji}`}
                                >
                                  {emoji}
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleStartReply(msg)
                                }}
                                className="text-xs hover:scale-120 active:scale-95 transition-transform p-0.5 ml-1 text-slate-500 hover:text-[#1E88E5] cursor-pointer font-bold"
                                title="Reply to message"
                              >
                                ↩
                              </button>
                            </div>

                            {/* Options Trigger Chip */}
                            <button
                              onClick={(e) => handleOpenContextMenu(e, msg)}
                              className={`absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 px-1.5 py-0.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                                isMe && !isMedia && !msg.is_urgent ? 'bg-white/20 text-white hover:bg-white/30' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                              }`}
                              title="Message Options"
                            >
                              •••
                            </button>

                            {/* Quoted Message Reference */}
                            {msg.reply_to_snippet && (
                              <div className={`mb-1.5 p-2 rounded-xl border-l-4 text-[11px] leading-tight ${
                                isMe ? 'bg-white/15 border-white text-white' : 'bg-slate-100 border-[#1E88E5] text-slate-800'
                              }`}>
                                <p className="font-extrabold text-[10px] opacity-90">↩ {msg.reply_to_sender || 'Staff'}</p>
                                <p className="truncate italic font-medium opacity-85">{msg.reply_to_snippet}</p>
                              </div>
                            )}

                            {/* Forwarded Message Indicator */}
                            {msg.is_forwarded && (
                              <div className={`flex items-center gap-1 text-[10px] font-extrabold italic mb-1 select-none ${
                                isMe && !isMedia && !msg.is_urgent ? 'text-blue-100' : 'text-slate-400'
                              }`}>
                                <span>↗</span>
                                <span>Forwarded</span>
                              </div>
                            )}

                            {/* Patient Handover Reference */}
                            {msg.patient_name && (
                              <div className={`mb-1.5 p-1.5 sm:p-2 rounded-xl text-[10px] font-bold flex items-center gap-1.5 ${
                                isMe ? 'bg-white/15 text-white' : 'bg-blue-50 text-blue-900'
                              }`}>
                                <span>🏥</span>
                                <span className="truncate">Patient Reference: <strong className="underline">{msg.patient_name}</strong></span>
                              </div>
                            )}

                            {/* Media / Attachment Rendering (Voice, Image, Video, File/Document) */}
                            {msg.attachment_url && (() => {
                              const isVoice = msg.msg_type === 'VOICE' || msg.attachment_type?.startsWith('audio/') || (msg.attachment_name || '').toLowerCase().includes('voice note')
                              const isNormalImage = msg.msg_type === 'IMAGE' || (msg.attachment_type?.startsWith('image/') && msg.msg_type !== 'FILE')
                              const isNormalVideo = msg.msg_type === 'VIDEO' || (msg.attachment_type?.startsWith('video/') && msg.msg_type !== 'FILE')

                              // 1. Voice Message Bubble
                              if (isVoice) {
                                return (
                                  <div className="mb-1.5">
                                    <VoiceMessagePlayer
                                      audioUrl={msg.attachment_url}
                                      durationLabel={msg.attachment_size}
                                      isMe={isMe}
                                      isUrgent={msg.is_urgent}
                                    />
                                  </div>
                                )
                              }

                              // 2. Standalone Clean Image (No outer background card)
                              if (isNormalImage) {
                                return (
                                  <div className="rounded-2xl overflow-hidden border border-slate-200/90 shadow-sm bg-slate-900/5 transition-all">
                                    <img
                                      src={msg.attachment_url}
                                      alt={msg.attachment_name || 'Attached Image'}
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        setLightboxImage({ url: msg.attachment_url!, name: msg.attachment_name || 'Image' })
                                      }}
                                      className="max-h-80 w-auto max-w-full rounded-2xl object-cover cursor-zoom-in hover:scale-[1.01] transition-transform"
                                    />
                                    {/* Sleek bottom meta bar */}
                                    <div className="px-2.5 py-1.5 bg-slate-900/70 text-white flex items-center justify-between text-[10px] font-bold backdrop-blur-xs">
                                      <span className="truncate">{msg.attachment_name || 'Photo'}</span>
                                      <div className="flex items-center gap-2 shrink-0">
                                        {msg.attachment_size && <span>{msg.attachment_size}</span>}
                                        <span className="text-slate-300">{timeStr}</span>
                                      </div>
                                    </div>
                                  </div>
                                )
                              }

                              // 3. Normal Video Message (Inline Playable Video)
                              if (isNormalVideo) {
                                return (
                                  <div className="mb-1.5 rounded-2xl overflow-hidden border border-slate-200/50 bg-black/90">
                                    <video
                                      src={msg.attachment_url}
                                      controls
                                      playsInline
                                      onClick={(e) => e.stopPropagation()}
                                      className="max-h-72 w-full rounded-2xl bg-black"
                                    />
                                    <div className="p-1.5 px-2.5 flex items-center justify-between text-[10px] text-white/80 font-bold">
                                      <span className="truncate">{msg.attachment_name || 'Video'}</span>
                                      {msg.attachment_size && <span className="shrink-0">{msg.attachment_size}</span>}
                                    </div>
                                  </div>
                                )
                              }

                              // 4. File Attachment Card (Images as Files, Videos as Files, PDFs, DOCX, XLSX, ZIP, etc.)
                              const meta = getFileMeta(msg.attachment_name || '')
                              return (
                                <div className="mb-1.5 p-2.5 rounded-2xl flex items-center justify-between gap-3 border transition-all bg-slate-50 border-slate-200 text-slate-800 shadow-2xs">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0 border ${meta.badgeColor}`}>
                                      {meta.icon}
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold truncate">{msg.attachment_name || 'Attached File'}</p>
                                      <p className={`text-[10px] font-medium ${isMe ? 'text-blue-100' : 'text-slate-500'}`}>
                                        {meta.label} {msg.attachment_size ? `• ${msg.attachment_size}` : ''}
                                      </p>
                                    </div>
                                  </div>
                                  <a
                                    href={msg.attachment_url}
                                    download={msg.attachment_name || 'attachment'}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider shrink-0 shadow-xs transition-all active:scale-95 ${
                                      isMe ? 'bg-white text-[#1E88E5] hover:bg-white/90' : 'bg-[#1E88E5] text-white hover:bg-[#1976D2]'
                                    }`}
                                  >
                                    Download
                                  </a>
                                </div>
                              )
                            })()}

                            {/* Message Body & Inline Timestamp */}
                            {(!msg.message.startsWith('🎙️ Voice Note') || !msg.attachment_url) && msg.message && (
                              <div className="flex flex-wrap items-end justify-between gap-x-2.5 gap-y-0.5">
                                <p className="whitespace-pre-wrap leading-relaxed break-words font-medium text-xs sm:text-[13px] flex-1 min-w-[24px] pr-1">
                                  {msg.message}
                                </p>
                                <div className={`flex items-center gap-1 text-[9px] sm:text-[10px] font-bold shrink-0 select-none ml-auto pb-0.5 ${
                                  isMe && !isMedia && !msg.is_urgent ? 'text-blue-100' : 'text-slate-400'
                                }`}>
                                  <span>{timeStr}</span>
                                  {msg.is_edited && (
                                    <span className="font-normal italic opacity-85 select-none">(edited)</span>
                                  )}
                                  {isMe && (
                                    <span title={msg.is_read || msg.status === 'READ' ? 'Read by recipient' : msg.status === 'DELIVERED' ? 'Delivered' : 'Sent'} className="text-[11px] leading-none select-none">
                                      {msg.is_read || msg.status === 'READ' ? (
                                        <span className="text-[#53bdeb] font-black tracking-tighter">✓✓</span>
                                      ) : msg.status === 'DELIVERED' ? (
                                        <span className="opacity-75 tracking-tighter">✓✓</span>
                                      ) : (
                                        <span className="opacity-75">✓</span>
                                      )}
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}

                            {/* Timestamp for standalone voice/media if text was hidden */}
                            {(msg.message.startsWith('🎙️ Voice Note') && msg.attachment_url) && (
                              <div className={`flex items-center justify-end gap-1 text-[9px] font-bold select-none pt-0.5 ${
                                isMe && !isMedia && !msg.is_urgent ? 'text-blue-100' : 'text-slate-400'
                              }`}>
                                <span>{timeStr}</span>
                                {isMe && (
                                  <span title={msg.is_read || msg.status === 'READ' ? 'Read by recipient' : msg.status === 'DELIVERED' ? 'Delivered' : 'Sent'} className="text-[11px] leading-none select-none">
                                    {msg.is_read || msg.status === 'READ' ? (
                                      <span className="text-[#53bdeb] font-black tracking-tighter">✓✓</span>
                                    ) : msg.status === 'DELIVERED' ? (
                                      <span className="opacity-75 tracking-tighter">✓✓</span>
                                    ) : (
                                      <span className="opacity-75">✓</span>
                                    )}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* WhatsApp Emoji Reactions Badge List */}
                        {msg.reactions_json && (() => {
                          try {
                            const reacts = JSON.parse(msg.reactions_json || '{}')
                            const entries = Object.entries(reacts).filter(([_, users]: [string, any]) => Array.isArray(users) && users.length > 0)
                            if (entries.length === 0) return null
                            return (
                              <div className={`flex flex-wrap items-center gap-1 mt-1 z-10 ${isMe ? 'justify-end' : 'justify-start'}`}>
                                {entries.map(([emoji, users]: [string, any]) => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleToggleReaction(msg.id, emoji)
                                    }}
                                    title={users.map((u: any) => u.name || u.user_name || 'Staff').join(', ')}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-200/90 shadow-2xs text-[11px] font-bold text-slate-700 hover:scale-105 active:scale-95 transition-transform"
                                  >
                                    <span>{emoji}</span>
                                    <span className="text-[10px] text-slate-500 font-semibold">{users.length}</span>
                                  </button>
                                ))}
                              </div>
                            )
                          } catch (e) {
                            return null
                          }
                        })()}
                      </div>
                    )
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Floating "↓ New Messages" Button */}
                {newMessagesCount > 0 && isUserScrolledUp && (
                  <div className="absolute -top-12 left-1/2 -translate-x-1/2 z-40 animate-bounce">
                    <button
                      type="button"
                      onClick={() => {
                        if (messagesContainerRef.current) {
                          messagesContainerRef.current.scrollTo({
                            top: messagesContainerRef.current.scrollHeight,
                            behavior: 'smooth'
                          })
                          setNewMessagesCount(0)
                          setIsUserScrolledUp(false)
                        }
                      }}
                      className="px-4 py-1.5 rounded-full bg-[#1E88E5] hover:bg-[#1976D2] text-white font-extrabold text-xs shadow-xl flex items-center gap-1.5 cursor-pointer transition-all active:scale-95"
                    >
                      <span>↓</span>
                      <span>{newMessagesCount === 1 ? 'New message' : `${newMessagesCount} new messages`}</span>
                    </button>
                  </div>
                )}

                {/* Bottom Message Composer */}
              <div className="relative p-2.5 sm:p-3 lg:p-4 bg-white/80 backdrop-blur-md border-t border-slate-200/80 shrink-0">
                
                {/* Floating Medical Emoji Picker Popover */}
                <MedicalEmojiPicker
                  isOpen={showEmojiPicker}
                  onClose={() => setShowEmojiPicker(false)}
                  onSelectEmoji={(em) => setInputText(prev => prev + em)}
                />

                {/* Attachment Type Selector Popover (📷 Photo / 🎥 Video / 📎 File) */}
                {showAttachMenu && (
                  <div
                    className="absolute bottom-full left-12 mb-2.5 z-50 w-52 bg-white rounded-2xl border border-slate-200 shadow-2xl p-1.5 space-y-1 animate-in fade-in zoom-in-95 select-none"
                    style={{ filter: 'drop-shadow(0 10px 25px rgba(15, 23, 42, 0.15))' }}
                  >
                    <div className="px-3 py-1.5 border-b border-slate-100 text-[10px] font-black uppercase text-slate-400 tracking-wider">
                      Attach Media / File
                    </div>

                    {/* Option 1: Normal Image */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowAttachMenu(false)
                        photoInputRef.current?.click()
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-[#1E88E5] flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <span className="text-base">📷</span>
                      <div>
                        <p className="leading-tight">Photo / Image</p>
                        <p className="text-[9px] text-slate-400 font-normal">Displays directly in chat</p>
                      </div>
                    </button>

                    {/* Option 2: Normal Video */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowAttachMenu(false)
                        videoInputRef.current?.click()
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-[#1E88E5] flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <span className="text-base">🎥</span>
                      <div>
                        <p className="leading-tight">Video</p>
                        <p className="text-[9px] text-slate-400 font-normal">Plays directly in chat</p>
                      </div>
                    </button>

                    {/* Option 3: File / Document */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowAttachMenu(false)
                        fileInputRef.current?.click()
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-[#1E88E5] flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <span className="text-base">📎</span>
                      <div>
                        <p className="leading-tight">Document / File</p>
                        <p className="text-[9px] text-slate-400 font-normal">PDF, DOC, XLS, ZIP, or media as file</p>
                      </div>
                    </button>
                  </div>
                )}

                {/* Hidden File Inputs for 3 Distinct Modes */}
                <input
                  ref={photoInputRef}
                  type="file"
                  onChange={(e) => handleAttachmentUpload(e, 'IMAGE')}
                  className="hidden"
                  accept="image/*"
                />
                <input
                  ref={videoInputRef}
                  type="file"
                  onChange={(e) => handleAttachmentUpload(e, 'VIDEO')}
                  className="hidden"
                  accept="video/*"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={(e) => handleAttachmentUpload(e, 'FILE')}
                  className="hidden"
                  accept="*"
                />

                {/* Pre-Send Attachment Preview Card */}
                {attachment && (
                  <div className="mb-2.5 p-2.5 bg-gradient-to-r from-blue-50/80 to-slate-50 border border-blue-200/90 rounded-2xl flex items-center justify-between text-xs shadow-xs animate-in fade-in">
                    <div className="flex items-center gap-3 min-w-0">
                      {attachment.mode === 'IMAGE' ? (
                        <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-blue-200 shrink-0 bg-black/5">
                          <img src={attachment.url} alt="Preview" className="w-full h-full object-cover" />
                        </div>
                      ) : attachment.mode === 'VIDEO' ? (
                        <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-blue-200 shrink-0 bg-black">
                          <video src={attachment.url} className="w-full h-full object-cover" />
                          <span className="absolute inset-0 flex items-center justify-center text-white text-xs font-bold bg-black/30">▶</span>
                        </div>
                      ) : (
                        <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0 border ${getFileMeta(attachment.name).badgeColor}`}>
                          {getFileMeta(attachment.name).icon}
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-black uppercase tracking-wider bg-blue-100 text-blue-800">
                            {attachment.mode === 'IMAGE' ? '📷 Normal Photo' : attachment.mode === 'VIDEO' ? '🎥 Normal Video' : `📎 ${getFileMeta(attachment.name).ext} File`}
                          </span>
                          <span className="text-[10px] text-slate-500 font-semibold">{attachment.size}</span>
                        </div>
                        <p className="font-bold text-slate-800 truncate mt-0.5">{attachment.name}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setAttachment(null)}
                      className="w-7 h-7 rounded-full hover:bg-rose-100 text-slate-400 hover:text-rose-600 font-bold text-xs flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      title="Remove Attachment"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {/* WhatsApp Replying-to Preview Banner */}
                {replyingTo && (
                  <div className="mb-2 p-2.5 px-3 bg-blue-50/90 border-l-4 border-[#1E88E5] rounded-r-2xl flex items-center justify-between text-xs text-blue-900 shadow-2xs animate-in fade-in">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="text-xs font-black text-[#1E88E5]">↩ Replying to {replyingTo.sender_name}</span>
                        <span className="text-[10px] text-slate-400">({replyingTo.sender_role})</span>
                      </div>
                      <p className="truncate text-slate-700 italic font-medium">
                        {replyingTo.message || (replyingTo.attachment_name ? `📎 ${replyingTo.attachment_name}` : 'Voice or Media')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyingTo(null)}
                      className="text-slate-400 hover:text-rose-600 font-bold px-2 py-1 cursor-pointer text-xs shrink-0 rounded-full hover:bg-slate-200/50"
                      title="Cancel reply"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {/* Active Edit Mode Banner */}
                {editingMessage && (
                  <div className="mb-2 p-2 px-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between text-xs text-amber-900 animate-in fade-in">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-base font-bold">✏️</span>
                      <span className="font-bold truncate">Editing sent message</span>
                      <span className="text-[10px] text-amber-700 hidden sm:inline">(within 15-minute window)</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMessage(null)
                        setInputText('')
                      }}
                      className="text-slate-400 hover:text-rose-600 font-bold px-2 py-0.5 cursor-pointer text-xs"
                    >
                      Cancel ✕
                    </button>
                  </div>
                )}

                {/* Unified Voice Recording Composer Bar */}
                {isVoiceRecording ? (
                  <VoiceRecorderComposer
                    onSendVoice={handleSendVoiceMessage}
                    onCancel={() => setIsVoiceRecording(false)}
                  />
                ) : (
                  <form onSubmit={editingMessage ? handleSaveEdit : handleSendMessage} className="space-y-1.5 sm:space-y-2">
                    <div className="flex items-center gap-1.5 sm:gap-2">
                      
                      {/* Emoji Toggle (Opens Medical Emoji Picker) */}
                      <button
                        type="button"
                        onClick={() => {
                          setShowAttachMenu(false)
                          setShowEmojiPicker(!showEmojiPicker)
                        }}
                        className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 text-base ${
                          showEmojiPicker ? 'bg-blue-100 border-[#1E88E5] text-[#1E88E5]' : 'border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900'
                        }`}
                        title="Hospital Medical Emoji Picker"
                      >
                        😊
                      </button>

                      {/* Attachment Menu Toggle (Photo, Video, File) */}
                      <button
                        type="button"
                        onClick={() => {
                          setShowEmojiPicker(false)
                          setShowAttachMenu(!showAttachMenu)
                        }}
                        className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 text-base ${
                          showAttachMenu ? 'bg-blue-100 border-[#1E88E5] text-[#1E88E5]' : 'border-slate-200 hover:bg-slate-100 text-slate-500 hover:text-slate-800'
                        }`}
                        title="Attach Photo, Video, or Document"
                      >
                        📎
                      </button>

                      {/* Microphone Voice Recording Button */}
                      <button
                        type="button"
                        onClick={() => {
                          setShowEmojiPicker(false)
                          setShowAttachMenu(false)
                          setIsVoiceRecording(true)
                        }}
                        className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-slate-200 hover:bg-rose-50 hover:border-rose-300 text-slate-500 hover:text-rose-600 flex items-center justify-center transition-all cursor-pointer shrink-0 text-base active:scale-95"
                        title="Record Voice Message"
                      >
                        🎤
                      </button>

                      {/* Message Input Box */}
                      <input
                        ref={inputRef}
                        type="text"
                        value={inputText}
                        onChange={(e) => {
                          setInputText(e.target.value)
                          const now = Date.now()
                          if (now - lastTypingBroadcastRef.current > 2000 && activeConvId) {
                            lastTypingBroadcastRef.current = now
                            broadcastRealtimeEvent({
                              type: 'HMS_TYPING',
                              data: { conversation_id: activeConvId, user_name: currentUserName }
                            })
                          }
                        }}
                        onFocus={() => {
                          setShowEmojiPicker(false)
                          setShowAttachMenu(false)
                          setTimeout(() => {
                            window.scrollTo(0, 0)
                            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
                            inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
                          }, 200)
                        }}
                        placeholder="Write a message or record voice..."
                        className="flex-1 min-w-0 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-xs sm:text-sm font-medium text-slate-900 placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-[#1E88E5] focus:outline-none transition-all"
                      />

                      {/* Send Button */}
                      <button
                        type="submit"
                        disabled={sending || (!inputText.trim() && !attachment)}
                        className="min-w-[42px] h-9 sm:h-10 px-3 sm:px-5 rounded-xl bg-[#1E88E5] hover:bg-[#1976D2] disabled:opacity-40 text-white font-extrabold text-xs shadow-md shadow-blue-500/25 transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0 active:scale-95"
                        title="Send Message"
                      >
                        <span className="hidden sm:inline">{sending ? (editingMessage ? 'Updating...' : 'Sending...') : (editingMessage ? 'Update' : 'Send')}</span>
                        <span className="text-sm">➤</span>
                      </button>
                    </div>

                    {/* Urgent Alert Option & Enter Hint */}
                    <div className="flex items-center justify-between text-[11px] px-1 text-slate-400">
                      <label className="flex items-center gap-1.5 cursor-pointer text-slate-600 font-semibold select-none text-[10.5px] sm:text-[11px]">
                        <input
                          type="checkbox"
                          checked={isUrgent}
                          onChange={(e) => setIsUrgent(e.target.checked)}
                          className="rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer w-3.5 h-3.5"
                        />
                        <span>Urgent Clinical Alert 🚨</span>
                      </label>
                      <span className="text-[10px] hidden sm:inline">Press Enter to send</span>
                    </div>
                  </form>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-slate-400 space-y-3">
              <span className="text-5xl">💬</span>
              <h3 className="text-sm font-black text-slate-800">Select a Conversation</h3>
              <p className="text-xs text-slate-400 max-w-sm text-center">
                Select a chat from the left sidebar, use the Search bar to message any hospital staff member or department, or click "+ New" to create a new group.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ================= LIGHTBOX IMAGE PREVIEW MODAL ================= */}
      {lightboxImage && (
        <div 
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
        >
          <div className="relative max-w-4xl w-full max-h-[90vh] flex flex-col items-center justify-center" onClick={(e) => e.stopPropagation()}>
            <div className="w-full flex items-center justify-between text-white pb-3">
              <span className="text-sm font-bold truncate">{lightboxImage.name || 'Image Preview'}</span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <img
              src={lightboxImage.url}
              alt="Lightbox Preview"
              className="max-h-[80vh] w-auto object-contain rounded-2xl shadow-2xl border border-white/20"
            />
          </div>
        </div>
      )}

      {/* ================= MODAL: CREATE NEW HOSPITAL GROUP ================= */}
      {showNewGroupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 max-h-[90vh] flex flex-col">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center text-lg font-black shrink-0">
                  👥
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-900">Create New Group</h3>
                  <p className="text-[11px] text-slate-500 font-semibold">Collaborate with doctors, nurses, and hospital staff</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowNewGroupModal(false)
                  setGroupName('')
                  setGroupDescription('')
                  setSelectedMemberIds([])
                  setGroupMemberSearch('')
                }}
                className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 font-bold text-sm flex items-center justify-center cursor-pointer transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateGroup} className="space-y-4 text-xs flex-1 overflow-y-auto pr-1 custom-scrollbar">
              {/* Group Name Input */}
              <div>
                <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1">
                  Group Subject / Name *
                </label>
                <input
                  type="text"
                  required
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="e.g. ICU Shift Coordination, ER Trauma Unit, Cardiology Consult"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 font-bold focus:ring-2 focus:ring-[#1E88E5] focus:bg-white focus:outline-none"
                />
              </div>

              {/* Group Description Input */}
              <div>
                <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1">
                  Description <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={groupDescription}
                  onChange={(e) => setGroupDescription(e.target.value)}
                  placeholder="e.g. Clinical handovers, team schedules, and departmental updates"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 focus:ring-2 focus:ring-[#1E88E5] focus:bg-white focus:outline-none"
                />
              </div>

              {/* Member Selection Section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">
                    Add Members ({selectedMemberIds.length} selected)
                  </label>
                  {selectedMemberIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedMemberIds([])}
                      className="text-[10px] font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
                    >
                      Clear selected
                    </button>
                  )}
                </div>

                {/* Selected Members Badges Preview */}
                {selectedMemberIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 p-2 bg-slate-50 rounded-xl border border-slate-200/80 max-h-24 overflow-y-auto custom-scrollbar">
                    {selectedMemberIds.map(id => {
                      const m = staffList.find(s => Number(s.id) === id)
                      if (!m) return null
                      return (
                        <span
                          key={`badge-${id}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-100 text-purple-700 font-bold text-[11px] border border-purple-200/80"
                        >
                          <span>{m.full_name || m.name}</span>
                          <button
                            type="button"
                            onClick={() => setSelectedMemberIds(prev => prev.filter(i => i !== id))}
                            className="hover:text-rose-600 font-black cursor-pointer ml-0.5"
                          >
                            ✕
                          </button>
                        </span>
                      )
                    })}
                  </div>
                )}

                {/* Staff Search Filter Input */}
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-slate-400 text-xs">🔍</span>
                  <input
                    type="text"
                    value={groupMemberSearch}
                    onChange={(e) => setGroupMemberSearch(e.target.value)}
                    placeholder="Search staff by name, role, or department..."
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E88E5]"
                  />
                  {groupMemberSearch && (
                    <button
                      type="button"
                      onClick={() => setGroupMemberSearch('')}
                      className="absolute right-2.5 top-2.5 text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Staff List Checkboxes */}
                <div className="border border-slate-200 rounded-2xl max-h-52 overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
                  {staffList
                    .filter(s => {
                      if (currentUserId && Number(s.id) === currentUserId) return false
                      if (!groupMemberSearch.trim()) return true
                      const q = groupMemberSearch.toLowerCase()
                      const matchName = (s.full_name || s.name || '').toLowerCase().includes(q)
                      const matchRole = (s.role || '').toLowerCase().includes(q)
                      const matchDept = (s.department || '').toLowerCase().includes(q)
                      return matchName || matchRole || matchDept
                    })
                    .map(s => {
                      const sid = Number(s.id)
                      const isSelected = selectedMemberIds.includes(sid)
                      return (
                        <div
                          key={s.id}
                          onClick={() => {
                            setSelectedMemberIds(prev =>
                              isSelected ? prev.filter(i => i !== sid) : [...prev, sid]
                            )
                          }}
                          className={`p-2.5 flex items-center gap-3 cursor-pointer transition-colors ${
                            isSelected ? 'bg-purple-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}} // Controlled by parent div click
                            className="rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                          />
                          <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 font-black text-xs flex items-center justify-center shrink-0">
                            {(s.full_name || s.name || 'U').charAt(0).toUpperCase()}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">{s.full_name || s.name}</p>
                            <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-semibold truncate">
                              <span className="text-[#1E88E5] font-bold">{s.role || 'Staff'}</span>
                              <span>•</span>
                              <span>{s.department || 'Hospital'}</span>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowNewGroupModal(false)
                    setGroupName('')
                    setGroupDescription('')
                    setSelectedMemberIds([])
                    setGroupMemberSearch('')
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!groupName.trim() || isCreatingGroup}
                  className="px-5 py-2 rounded-xl bg-[#1E88E5] hover:bg-[#1976D2] text-white font-black shadow-md shadow-blue-500/20 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                >
                  {isCreatingGroup ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <span>Create Group</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MESSAGE CONTEXT MENU ================= */}
      {contextMenu && (() => {
        const msg = contextMenu.msg
        const isMe = currentUserId ? msg.sender_id === currentUserId : msg.sender_name === currentUserName
        const isAdmin = currentUserRole === 'ADMIN' || currentUserRole === 'SUPER_ADMIN'
        const isTextOnly = (!msg.attachment_url || msg.msg_type === 'TEXT' || msg.msg_type === 'DEPARTMENT' || msg.msg_type === 'DIRECT' || msg.msg_type === 'ANNOUNCEMENT') && msg.msg_type !== 'VOICE'
        const elapsedMinutes = (Date.now() - new Date(msg.created_at).getTime()) / (1000 * 60)
        const canEdit = (isMe || isAdmin) && isTextOnly && !msg.deleted_for_everyone && (elapsedMinutes <= 15 || isAdmin)
        const canCopy = !msg.deleted_for_everyone && Boolean(msg.message && !msg.message.startsWith('🎙️ Voice Note'))
        const canDownload = !msg.deleted_for_everyone && Boolean(msg.attachment_url)
        const canForward = !msg.deleted_for_everyone
        const canDeleteForEveryone = !msg.deleted_for_everyone && (isMe || isAdmin)

        return (
          <>
            {/* Backdrop to dismiss menu */}
            <div
              className="fixed inset-0 z-[90] bg-black/5"
              onClick={() => setContextMenu(null)}
              onContextMenu={(e) => { e.preventDefault(); setContextMenu(null); }}
            />

            <div
              className="fixed z-[95] bg-white rounded-2xl border border-slate-200 shadow-2xl p-1.5 min-w-[220px] text-xs font-bold text-slate-800 space-y-0.5 animate-in fade-in zoom-in-95 duration-100"
              style={{ top: contextMenu.y, left: contextMenu.x }}
            >
              <div className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400 border-b border-slate-100 mb-1 flex items-center justify-between">
                <span>Message Actions</span>
                {canEdit && (
                  <span className="text-[9px] text-amber-600 font-bold bg-amber-50 px-1.5 py-0.5 rounded">
                    {Math.max(1, Math.round(15 - elapsedMinutes))}m left
                  </span>
                )}
              </div>

              {/* WhatsApp Quick Reactions Bar */}
              <div className="flex items-center justify-between px-2 py-1.5 bg-slate-50 rounded-xl border border-slate-100 mb-1">
                {['👍', '❤️', '😂', '😮', '😢', '🙏'].map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      handleToggleReaction(msg.id, emoji)
                      setContextMenu(null)
                    }}
                    className="text-base hover:scale-130 active:scale-95 transition-transform p-1 cursor-pointer"
                    title={`React ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              {/* Reply to Message */}
              <button
                type="button"
                onClick={() => handleStartReply(msg)}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-blue-50 text-slate-700 hover:text-[#1E88E5] font-bold flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <span className="text-base">↩</span>
                <span>Reply to message</span>
              </button>

              {/* 1. Edit Option (Text only, within 15 minutes) */}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => handleStartEdit(msg)}
                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-blue-50 text-slate-700 hover:text-[#1E88E5] font-bold flex items-center justify-between transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-base">✏️</span>
                    <span>Edit message</span>
                  </div>
                  <span className="text-[9px] font-semibold text-slate-400">15m rule</span>
                </button>
              )}

              {/* 2. Copy Option (Text / Emojis) */}
              {canCopy && (
                <button
                  type="button"
                  onClick={() => handleCopyText(msg.message)}
                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 text-slate-700 font-bold flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <span className="text-base">📋</span>
                  <span>Copy text</span>
                </button>
              )}

              {/* 3. Forward Option (All non-deleted messages) */}
              {canForward && (
                <button
                  type="button"
                  onClick={() => handleOpenForwardModal(msg)}
                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-blue-50 text-slate-700 hover:text-[#1E88E5] font-bold flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <span className="text-base">↗</span>
                  <span>Forward message</span>
                </button>
              )}

              {/* 4. Download Option (Images, Videos, Voice, Files) */}
              {canDownload && (
                <button
                  type="button"
                  onClick={() => handleDownloadAttachment(msg.attachment_url!, msg.attachment_name || (msg.msg_type === 'VOICE' ? 'voice_note.webm' : 'download'))}
                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 font-bold flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <span className="text-base">⬇️</span>
                  <span>Download file / media</span>
                </button>
              )}

              {/* 5. Delete for Me */}
              <button
                type="button"
                onClick={() => handleDeleteForMe(msg)}
                disabled={isDeleting}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 text-slate-600 font-bold flex items-center gap-2.5 transition-colors cursor-pointer border-t border-slate-100 mt-1"
              >
                <span className="text-base">👁️‍🗨️</span>
                <span>Delete for me (hide)</span>
              </button>

              {/* 6. Delete for Everyone (Sender or Admin) */}
              {canDeleteForEveryone && (
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null)
                    setDeleteConfirmMsg(msg)
                  }}
                  disabled={isDeleting}
                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-rose-50 text-rose-600 font-bold flex items-center justify-between transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-base">🗑️</span>
                    <span>Delete for everyone</span>
                  </div>
                  <span className="text-[9px] font-bold text-rose-500 uppercase">Revoke</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setContextMenu(null)}
                className="w-full text-left px-3 py-1.5 rounded-xl hover:bg-slate-100 text-slate-400 font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span>✕</span>
                <span>Cancel</span>
              </button>
            </div>
          </>
        )
      })()}

      {/* ================= CONFIRMATION MODAL: DELETE FOR EVERYONE ================= */}
      {deleteConfirmMsg && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full border border-slate-200 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center text-xl font-black shrink-0">
                🗑
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                  Delete message for everyone?
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5 leading-relaxed">
                  This message will be removed for all participants.
                </p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80 text-xs font-medium text-slate-700 italic max-h-24 overflow-y-auto">
              "{deleteConfirmMsg.message || 'Attachment'}"
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteConfirmMsg(null)}
                disabled={isDeleting}
                className="px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 font-extrabold text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteForEveryone}
                disabled={isDeleting}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs shadow-md shadow-rose-600/20 transition-all cursor-pointer flex items-center gap-1.5"
              >
                {isDeleting ? (
                  <span>Deleting...</span>
                ) : (
                  <span>Delete for everyone</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ================= FORWARDING MODAL DIALOG ================= */}
      {forwardModalMsg && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 max-h-[90vh] flex flex-col">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-xl">↗</span>
                <h3 className="font-black text-sm text-slate-900">Forward Message</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setForwardModalMsg(null)
                  setForwardTargetConv(null)
                }}
                className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 font-bold text-sm flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Message Preview Card */}
            <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-2xl shrink-0 text-xs">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                <span>↗</span>
                <span>Forwarding Content:</span>
              </div>
              {forwardModalMsg.msg_type === 'VOICE' ? (
                <div className="flex items-center gap-2 text-[#1E88E5] font-bold">
                  <span>🎤 Voice Note ({forwardModalMsg.attachment_size || '00:08'})</span>
                </div>
              ) : forwardModalMsg.msg_type === 'IMAGE' ? (
                <div className="flex items-center gap-2">
                  <span className="text-base">🖼️</span>
                  <span className="font-bold text-slate-800 truncate">{forwardModalMsg.attachment_name || 'Photo'}</span>
                </div>
              ) : forwardModalMsg.msg_type === 'VIDEO' ? (
                <div className="flex items-center gap-2">
                  <span className="text-base">🎥</span>
                  <span className="font-bold text-slate-800 truncate">{forwardModalMsg.attachment_name || 'Video'}</span>
                </div>
              ) : forwardModalMsg.msg_type === 'FILE' ? (
                <div className="flex items-center gap-2">
                  <span className="text-base">📎</span>
                  <span className="font-bold text-slate-800 truncate">{forwardModalMsg.attachment_name || 'File'}</span>
                </div>
              ) : (
                <p className="text-slate-800 font-medium line-clamp-3 italic">
                  "{forwardModalMsg.message}"
                </p>
              )}
            </div>

            {/* Target Search Box */}
            <div className="shrink-0">
              <input
                type="text"
                value={forwardSearchQuery}
                onChange={(e) => setForwardSearchQuery(e.target.value)}
                placeholder="Search department channel or staff member..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-[#1E88E5]"
              />
            </div>

            {/* Select Destination Conversation List */}
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar min-h-[160px]">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-1">
                Select Destination:
              </div>
              {conversations
                .filter(c => {
                  if (!forwardSearchQuery.trim()) return true
                  const q = forwardSearchQuery.toLowerCase()
                  return (c.name || '').toLowerCase().includes(q) || (c.department || '').toLowerCase().includes(q) || (c.otherUserName || '').toLowerCase().includes(q)
                })
                .map(conv => {
                  const isSelected = forwardTargetConv?.conversation_id === conv.conversation_id
                  return (
                    <button
                      key={conv.conversation_id}
                      type="button"
                      onClick={() => setForwardTargetConv(conv)}
                      className={`w-full text-left p-2.5 rounded-2xl border transition-all flex items-center justify-between cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50 border-[#1E88E5] text-blue-900 shadow-xs'
                          : 'bg-white border-slate-200/80 hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${
                          conv.type === 'DIRECT' ? 'bg-indigo-100 text-indigo-700' : 'bg-blue-100 text-blue-700'
                        }`}>
                          {conv.type === 'DIRECT' ? '👤' : '👥'}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{conv.name}</p>
                          <p className="text-[10px] text-slate-400 font-medium truncate">{conv.department || conv.role || 'Hospital Channel'}</p>
                        </div>
                      </div>
                      {isSelected && (
                        <span className="w-5 h-5 rounded-full bg-[#1E88E5] text-white flex items-center justify-center text-xs font-black">
                          ✓
                        </span>
                      )}
                    </button>
                  )
                })}
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 shrink-0">
              <span className="text-[11px] text-slate-500 font-semibold truncate">
                {forwardTargetConv ? `To: ${forwardTargetConv.name}` : 'Choose a destination above'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setForwardModalMsg(null)
                    setForwardTargetConv(null)
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!forwardTargetConv || isForwarding}
                  onClick={handleConfirmForward}
                  className="px-5 py-2 rounded-xl bg-[#1E88E5] hover:bg-[#1976D2] disabled:opacity-40 text-white font-extrabold text-xs shadow-md shadow-blue-500/20 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  {isForwarding ? 'Forwarding...' : 'Send Forward ↗'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= CONTACT / CHANNEL INFO DRAWER ================= */}
      {showChatInfoDrawer && activeConversation && (
        <div 
          onClick={() => setShowChatInfoDrawer(false)}
          className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex justify-end animate-in fade-in duration-200 cursor-pointer"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-white h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 cursor-default"
          >
            {/* Drawer Header (Always Sticky with Back & Close Buttons) */}
            <div className="shrink-0 px-4 py-3.5 border-b border-slate-200 flex items-center justify-between bg-white z-20 shadow-2xs">
              <button
                type="button"
                onClick={() => setShowChatInfoDrawer(false)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                title="Back to conversation"
              >
                <span className="text-base font-black">←</span>
                <span>Back</span>
              </button>

              <div className="flex items-center gap-1.5 min-w-0 px-2 text-center">
                <span className="text-base">
                  {activeConversation.type === 'DIRECT' ? '👤' : activeConversation.type === 'GROUP' ? '👥' : activeConversation.type === 'DEPARTMENT' ? '🏥' : '📢'}
                </span>
                <h3 className="text-sm font-black text-slate-900 truncate">
                  {activeConversation.type === 'DIRECT' ? 'Contact Info' : activeConversation.type === 'GROUP' ? 'Group Details' : 'Department Profile'}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setShowChatInfoDrawer(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-600 flex items-center justify-center font-black text-sm cursor-pointer active:scale-95 transition-all"
                title="Close (✕)"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            {/* Drawer Body (Scrollable) */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6 custom-scrollbar">
              {/* Profile Card */}
              <div className="relative flex flex-col items-center text-center p-4 bg-slate-50 rounded-2xl border border-slate-100">
                {/* Secondary In-Card Close Button */}
                <button
                  type="button"
                  onClick={() => setShowChatInfoDrawer(false)}
                  className="absolute top-3 right-3 w-7 h-7 rounded-full bg-white hover:bg-rose-100 border border-slate-200 text-slate-400 hover:text-rose-600 flex items-center justify-center font-black text-xs cursor-pointer active:scale-95 transition-all shadow-2xs"
                  title="Close (✕)"
                >
                  ✕
                </button>

                <div className={`w-20 h-20 rounded-3xl flex items-center justify-center text-3xl font-black shadow-md mb-3 ${
                  activeConversation.type === 'ANNOUNCEMENT'
                    ? 'bg-amber-100 text-amber-700'
                    : activeConversation.type === 'GROUP'
                    ? 'bg-purple-100 text-purple-700'
                    : activeConversation.type === 'DEPARTMENT'
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-emerald-100 text-emerald-800'
                }`}>
                  {activeConversation.type === 'ANNOUNCEMENT' ? '📢' : activeConversation.type === 'GROUP' ? '👥' : activeConversation.type === 'DEPARTMENT' ? '🏥' : (activeConversation.name?.charAt(0) || '👤')}
                </div>
                <h4 className="text-base font-black text-slate-900 mb-1">{activeConversation.name}</h4>
                <p className="text-xs font-bold text-slate-500 mb-2">{activeConversation.role || activeConversation.department || 'Hospital Staff'}</p>
                
                {/* Online Status Pill */}
                {activeConversation.type === 'DIRECT' ? (
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                    otherUserPresence?.is_online
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-200 text-slate-600'
                  }`}>
                    <span className={`w-2 h-2 rounded-full ${otherUserPresence?.is_online ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                    <span>{otherUserPresence?.is_online ? 'Online Now' : (otherUserPresence?.last_seen ? `Last seen ${new Date(otherUserPresence.last_seen).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Direct Contact')}</span>
                  </span>
                ) : activeConversation.type === 'GROUP' ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-700">
                    <span>👥</span>
                    <span>Hospital Group Chat ({activeConversation.department || 'Members'})</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-[#1E88E5]">
                    <span>🏥</span>
                    <span>Hospital Department Channel</span>
                  </span>
                )}
              </div>

              {/* Quick Communication Actions (WhatsApp Style) */}
              <div className="grid grid-cols-3 gap-2">
                {activeConversation.type !== 'ANNOUNCEMENT' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setShowChatInfoDrawer(false)
                        handleStartCall('VOICE')
                      }}
                      className="p-3 rounded-2xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 flex flex-col items-center gap-1 font-bold text-xs cursor-pointer active:scale-95 transition-all"
                    >
                      <span className="text-xl">📞</span>
                      <span>Voice Call</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowChatInfoDrawer(false)
                    setShowInChatSearch(true)
                  }}
                  className={`p-3 rounded-2xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 flex flex-col items-center gap-1 font-bold text-xs cursor-pointer active:scale-95 transition-all ${
                    activeConversation.type === 'ANNOUNCEMENT' ? 'col-span-3' : ''
                  }`}
                >
                  <span className="text-xl">🔍</span>
                  <span>Search</span>
                </button>
              </div>

              {/* Department Members / Group Members Section */}
              {(activeConversation.type === 'DEPARTMENT' || activeConversation.type === 'GROUP') && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <span>👥</span>
                      <span>
                        {activeConversation.type === 'DEPARTMENT' ? 'Department Members' : 'Group Members'}
                      </span>
                      {!loadingDeptMembers && departmentMembers.length > 0 && (
                        <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-[#1E88E5]">
                          {departmentMembers.length}
                        </span>
                      )}
                    </h5>
                    <span className="text-[10px] font-semibold text-slate-400">
                      {activeConversation.type === 'DEPARTMENT' ? 'Department Staff' : 'Participants'}
                    </span>
                  </div>

                  {loadingDeptMembers ? (
                    <div className="p-4 rounded-2xl bg-slate-50 text-center text-xs font-bold text-slate-400 flex items-center justify-center gap-2">
                      <span className="w-3.5 h-3.5 border-2 border-[#1E88E5] border-t-transparent rounded-full animate-spin" />
                      <span>Loading members...</span>
                    </div>
                  ) : departmentMembers.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-slate-50 text-center text-xs font-semibold text-slate-400">
                      No staff members registered in this department yet.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-64 overflow-y-auto custom-scrollbar p-0.5">
                      {departmentMembers.map(m => (
                        <div
                          key={`dept-member-${m.id}`}
                          className="p-2.5 rounded-2xl bg-slate-50 hover:bg-white border border-slate-200/60 hover:border-blue-200 transition-all flex items-center justify-between gap-2.5 shadow-2xs group"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-xs">
                              {m.full_name?.charAt(0)?.toUpperCase() || 'S'}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-black text-slate-900 group-hover:text-[#1E88E5] truncate">
                                {m.full_name}
                              </p>
                              <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-semibold truncate">
                                <span className="text-[#1E88E5] font-bold">{m.role || 'Staff'}</span>
                                {m.department && (
                                  <>
                                    <span>•</span>
                                    <span className="truncate">{m.department}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Quick Message & Direct Call Actions */}
                          {m.id !== currentUserId && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setShowChatInfoDrawer(false)
                                  handleStartDirectChatWithUser({
                                    id: m.id,
                                    full_name: m.full_name,
                                    role: m.role,
                                    department: m.department
                                  })
                                }}
                                className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#1E88E5] font-black text-[10px] transition-colors cursor-pointer"
                                title={`Direct Message ${m.full_name}`}
                              >
                                Message
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setShowChatInfoDrawer(false)
                                  handleStartDirectChatWithUser({
                                    id: m.id,
                                    full_name: m.full_name,
                                    role: m.role,
                                    department: m.department
                                  })
                                  setTimeout(() => {
                                    handleStartCall('VOICE')
                                  }, 250)
                                }}
                                className="w-7 h-7 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-700 font-bold text-xs flex items-center justify-center transition-colors cursor-pointer"
                                title={`Voice Call ${m.full_name}`}
                              >
                                📞
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Preferences: Pin, Mute, Archive */}
              <div className="bg-slate-50 rounded-2xl border border-slate-100 divide-y divide-slate-100 overflow-hidden text-xs">
                <div 
                  onClick={() => handleTogglePin(activeConversation)}
                  className="p-3.5 flex items-center justify-between hover:bg-slate-100/70 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2.5 font-bold text-slate-800">
                    <span className="text-base">📌</span>
                    <span>Pinned to Top</span>
                  </div>
                  <span className={`font-black text-xs ${activeConversation.isPinned ? 'text-[#1E88E5]' : 'text-slate-400'}`}>
                    {activeConversation.isPinned ? 'Yes' : 'No'}
                  </span>
                </div>

                <div 
                  onClick={() => handleToggleMute(activeConversation)}
                  className="p-3.5 flex items-center justify-between hover:bg-slate-100/70 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2.5 font-bold text-slate-800">
                    <span className="text-base">🔇</span>
                    <span>Mute Notifications</span>
                  </div>
                  <span className={`font-black text-xs ${activeConversation.isMuted ? 'text-rose-600' : 'text-slate-400'}`}>
                    {activeConversation.isMuted ? 'Muted' : 'Sound On'}
                  </span>
                </div>

                <div 
                  onClick={() => handleToggleArchive(activeConversation)}
                  className="p-3.5 flex items-center justify-between hover:bg-slate-100/70 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2.5 font-bold text-slate-800">
                    <span className="text-base">🗄️</span>
                    <span>Archived Chat</span>
                  </div>
                  <span className={`font-black text-xs ${activeConversation.isArchived ? 'text-amber-600' : 'text-slate-400'}`}>
                    {activeConversation.isArchived ? 'Archived' : 'Active'}
                  </span>
                </div>
              </div>

              {/* Shared Media, Links & Docs */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h5 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Shared Media & Files ({sharedMedia.length})
                  </h5>
                </div>
                {sharedMedia.length === 0 ? (
                  <p className="text-xs text-slate-400 italic bg-slate-50 p-3 rounded-xl text-center">
                    No files or media shared in this chat yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {sharedMedia.slice(0, 6).map((m, i) => (
                      <div 
                        key={m.id || i}
                        onClick={() => {
                          if (m.attachment_url) {
                            if (m.msg_type === 'IMAGE') {
                              setLightboxImage({ url: m.attachment_url, name: m.attachment_name || undefined })
                            } else {
                              handleDownloadAttachment(m.attachment_url, m.attachment_name || 'file')
                            }
                          }
                        }}
                        className="aspect-square bg-slate-100 rounded-xl overflow-hidden border border-slate-200 hover:opacity-90 cursor-pointer flex flex-col items-center justify-center p-2 text-center"
                        title={m.attachment_name || m.message}
                      >
                        {m.msg_type === 'IMAGE' && m.attachment_url ? (
                          <img src={m.attachment_url} alt="thumbnail" className="w-full h-full object-cover" />
                        ) : m.msg_type === 'VOICE' ? (
                          <span className="text-2xl">🎤</span>
                        ) : (
                          <span className="text-2xl">📄</span>
                        )}
                        <span className="text-[9px] font-bold text-slate-600 truncate w-full mt-1">
                          {m.attachment_name || m.msg_type}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Hospital Privacy & Security Notice */}
              <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-100 text-indigo-900 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-black text-[11px]">
                  <span>🔒</span>
                  <span>Hospital RBAC Privacy Protected</span>
                </div>
                <p className="text-[10px] text-indigo-700 leading-relaxed">
                  Conversations and medical attachments are protected by role-based access control. Only authorized members of this communication thread have access.
                </p>
              </div>
            </div>

            {/* Drawer Bottom Footer: Back Button */}
            <div className="shrink-0 p-3.5 border-t border-slate-200 bg-slate-50/90 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowChatInfoDrawer(false)}
                className="w-full py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-black text-xs flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-all shadow-xs"
              >
                <span className="text-base font-black">←</span>
                <span>Back to Conversation</span>
              </button>
            </div>
          </div>
        </div>
      )}




      {/* ================= FLOATING TOAST CONFIRMATION ================= */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[110] px-4 py-2 rounded-2xl bg-slate-900/90 text-white text-xs font-bold shadow-2xl backdrop-blur-sm flex items-center gap-2 animate-in fade-in slide-in-from-bottom-3 duration-200">
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  )
}
