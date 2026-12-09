'use client'

import { getTabToken } from '@/lib/tabAuthStorage'
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-context'
import PortalPrivacyGuard from '@/components/PortalPrivacyGuard'
import AdminViewOnlyBanner from '@/components/AdminViewOnlyBanner'
import radiologyService from '@/services/radiologyService'
import userService from '@/services/userService'
import { broadcastRealtimeEvent, useRealtimeSync, RealtimePayload, HMS_EVENTS, playRealtimeSound } from '@/lib/realtimeSync'
import { RadiologyRequestType } from '@/types'
import { cleanScanType } from '@/lib/roleUtils'
import { validateText, validatePhone, validatePatientName, validateNonNumericText, blockNumberKeyDown, sanitizeNameInput, blockLetterKeyDown, sanitizePhoneInput } from '@/lib/validation'
import HospitalMessagingDashboard from '@/components/HospitalMessagingDashboard'
import { useUnreadMessagesCount } from '@/lib/useUnreadMessagesCount'
import HospitalNotificationCenter from '@/components/HospitalNotificationCenter'
import { executeUniversalPrint } from '@/lib/universalPrint'
import {
  ScanLine,
  Clock,
  Activity,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  LogOut,
  Menu,
  X,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
  ChevronRight,
  User,
  RefreshCw,
  Eye,
  Lock,
  FileText,
  Sparkles,
  Radio,
  FolderArchive,
  Settings,
  RotateCcw,
} from 'lucide-react'
import {
  AdminMagneticButton,
  AdminSpotlightCard,
  AdminTitleCard,
} from '@/components/admin/AdminPremiumPrimitives'

// Built-in Medical Imaging Sample Library for DICOM Studio Preview
const SAMPLE_SCANS = [
  {
    id: 'chest_pa_01',
    title: 'PA Chest X-Ray Normal Bi-lateral Fields',
    modality: 'X-Ray',
    bodyPart: 'Chest / Thorax',
    url: 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&q=80&w=800'
  },
  {
    id: 'ct_head_01',
    title: 'Axial Brain CT Scan Matrix',
    modality: 'CT Scan',
    bodyPart: 'Head / Brain',
    url: 'https://images.unsplash.com/photo-1530497610245-94d3c16cda28?auto=format&fit=crop&q=80&w=800'
  },
  {
    id: 'mri_lumbar_01',
    title: 'Sagittal Lumbar Spine MRI',
    modality: 'MRI',
    bodyPart: 'Spine / Lumbar',
    url: 'https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&q=80&w=800'
  },
  {
    id: 'ultrasound_abd',
    title: 'Abdominal Ultrasound Hepatorenal View',
    modality: 'Ultrasound',
    bodyPart: 'Abdomen / Liver',
    url: 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?auto=format&fit=crop&q=80&w=800'
  }
]

const normalizeRadiologyTab = (raw: string | null | undefined): 'worklist' | 'viewer' | 'reports' | 'archive' | 'messages' | 'settings' => {
  if (!raw) return 'worklist'
  const clean = raw.trim().toLowerCase()
  if (clean === 'dashboard' || clean === 'worklist') return 'worklist'
  if (clean === 'viewer') return 'viewer'
  if (clean === 'reports' || clean === 'report') return 'reports'
  if (clean === 'archive') return 'archive'
  if (clean === 'messages') return 'messages'
  if (clean === 'settings') return 'settings'
  return 'worklist'
}

const getRadiologyUrlPathForTab = (tab: string): string => {
  if (tab === 'worklist') return '/radiology/dashboard'
  return `/radiology/${tab}`
}

function getInitialRadiologyTab(pathname?: string | null): 'worklist' | 'viewer' | 'reports' | 'archive' | 'messages' | 'settings' {
  let path = pathname
  if (!path && typeof window !== 'undefined') {
    path = window.location.pathname
  }
  if (path) {
    const segments = path.split('/').filter(Boolean)
    if (segments.length >= 2 && segments[0] === 'radiology') {
      return normalizeRadiologyTab(segments[1])
    }
  }
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search)
    const tabParam = params.get('tab')
    if (tabParam) {
      return normalizeRadiologyTab(tabParam)
    }
  }
  return 'worklist'
}

export default function RadiologyDashboardPage() {
  const { user, isAuthenticated, isImpersonating, fetchCurrentUser, updateUserProfile, logout } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  // Navigation & Active Tab synchronized with URL
  const [activeTab, _setActiveTab] = useState<'worklist' | 'viewer' | 'reports' | 'archive' | 'messages' | 'settings'>(() => getInitialRadiologyTab(pathname))

  const setActiveTab = useCallback((newTabOrFn: any, updateUrl: boolean = true) => {
    _setActiveTab((prev: any) => {
      const nextTab = typeof newTabOrFn === 'function' ? newTabOrFn(prev) : newTabOrFn
      const norm = normalizeRadiologyTab(nextTab)
      if (updateUrl && typeof window !== 'undefined') {
        const targetPath = getRadiologyUrlPathForTab(norm)
        if (window.location.pathname !== targetPath) {
          window.history.pushState({ tab: norm }, '', targetPath)
        }
      }
      return norm
    })
  }, [])
  const unreadMessagesCount = useUnreadMessagesCount()
  const [activeFilter, setActiveFilter] = useState('ALL')
  const [selectedModality, setSelectedModality] = useState('ALL')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    try {
      const saved = localStorage.getItem('naafic_radiology_sidebar_collapsed')
      if (saved === 'true') setSidebarCollapsed(true)
    } catch {}
  }, [])

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed(prev => {
      const next = !prev
      try {
        localStorage.setItem('naafic_radiology_sidebar_collapsed', String(next))
      } catch {}
      return next
    })
  }, [])

  // Data
  const [scanRequests, setScanRequests] = useState<RadiologyRequestType[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [reportsSearchQuery, setReportsSearchQuery] = useState('')
  const [reportsModalityFilter, setReportsModalityFilter] = useState('ALL')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 8

  // Header & Date State
  const [currentTimeString, setCurrentTimeString] = useState('')
  const [currentDateString, setCurrentDateString] = useState('')
  const [toastMessage, setToastMessage] = useState('')

  // Report Modal / Findings Studio
  const [selectedScan, setSelectedScan] = useState<RadiologyRequestType | null>(null)
  const [showFindingsModal, setShowFindingsModal] = useState(false)
  const [showPrintModal, setShowPrintModal] = useState(false)
  const [showRequestModal, setShowRequestModal] = useState(false)
  const [selectedImagePreview, setSelectedImagePreview] = useState<string>(SAMPLE_SCANS[0].url)
  const [imageBrightness, setImageBrightness] = useState(100)
  const [imageContrast, setImageContrast] = useState(100)
  const [imageInvert, setImageInvert] = useState(false)
  const [imageZoom, setImageZoom] = useState(1)

  // Multi-image upload state for findings
  const [uploadedImages, setUploadedImages] = useState<Array<{ name: string; type: string; url: string }>>([])
  const [showRadUploadMenu, setShowRadUploadMenu] = useState(false)
  const radFileInputRef = useRef<HTMLInputElement>(null)
  const radCameraInputRef = useRef<HTMLInputElement>(null)
  // In-browser camera capture
  const [showCameraModal, setShowCameraModal] = useState(false)
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null)
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  // Findings Form State
  const [findingsForm, setFindingsForm] = useState({
    status: 'Completed',
    urgency: 'Normal',
    scan_type: '',
    body_part: '',
    clinical_reason: '',
    findings: '',
    impression: '',
    conclusion: '',
    radiologist_notes: '',
    recommendations: '',
    performed_by: '',
    report_date: new Date().toISOString().split('T')[0],
    attachment_url: ''
  })


  // Profile Modal State
  const [showProfileMenu, setShowProfileMenu] = useState(false)
  const [showProfileModal, setShowProfileModal] = useState(false)
  const [profileForm, setProfileForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    avatar_url: '',
    password: ''
  })
  const [profileSuccessMsg, setProfileSuccessMsg] = useState('')

  // Live Clock Effect
  useEffect(() => {
    const updateTime = () => {
      const now = new Date()
      setCurrentTimeString(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }))
      setCurrentDateString(now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))
    }
    updateTime()
    const timer = setInterval(updateTime, 1000)
    return () => clearInterval(timer)
  }, [])

  // Initial Auth & Fetch
  useEffect(() => {
    const storedToken = typeof window !== 'undefined' ? getTabToken() : null
    if (!isAuthenticated && !storedToken) {
      router.replace('/login')
    } else {
      if (!isImpersonating) fetchCurrentUser()
      loadRadiologyData()
    }
  }, [isAuthenticated, isImpersonating])

  useEffect(() => {
    const handlePopState = () => {
      const tab = getInitialRadiologyTab(window.location.pathname)
      _setActiveTab(tab)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    const tab = getInitialRadiologyTab(pathname)
    _setActiveTab(tab)
  }, [pathname])

  const loadRadiologyData = async () => {
    setLoading(true)
    try {
      const data = await radiologyService.getScanRequests()
      if (Array.isArray(data)) {
        setScanRequests(data)
      }
    } catch (err) {
      console.warn('Error loading scans:', err)
    } finally {
      setLoading(false)
    }
  }

  // Silent sync callback for 1-second auto refresh
  const silentRadiologySync = useCallback(async () => {
    try {
      const data = await radiologyService.getScanRequests()
      if (Array.isArray(data)) {
        setScanRequests(data)
      }
    } catch (err) {}
  }, [])

  // Real-Time Sync Hook (1000ms Heartbeat + Instant Event Bus)
  const { isLiveConnected, syncPulse } = useRealtimeSync({
    intervalMs: 1000,
    onRefresh: silentRadiologySync,
    onEvent: (event: RealtimePayload) => {
      if (event.type === HMS_EVENTS.LAB_UPDATED || event.type === HMS_EVENTS.PAYMENT_UPDATED) {
        playRealtimeSound('call')
        setToastMessage(`🩻 ${event.message || 'New scan order dispatched to Radiology!'}`)
        setTimeout(() => setToastMessage(''), 6000)
        silentRadiologySync()
      } else if (event.type === HMS_EVENTS.DIRECT_ALERT) {
        playRealtimeSound('urgent')
        setToastMessage(`🚨 STAT ALERT: ${event.message}`)
        setTimeout(() => setToastMessage(''), 8000)
      }
    }
  })

  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    setMounted(true)
  }, [])

  const techName = (mounted && (user?.full_name || user?.name)) 
    ? (user?.full_name || user?.name) 
    : (mounted && user?.email ? user.email.split('@')[0] : 'Dr. Nimca (Radiologist)')

  const getInitials = (name: string) => {
    if (!name) return 'NR'
    const parts = name.trim().split(' ')
    return parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : name.slice(0, 2).toUpperCase()
  }

  // All doctor scan orders reach the Radiology staff immediately alongside Reception
  const allScanRequests = useMemo(() => {
    return scanRequests
  }, [scanRequests])

  // Counts Calculation
  const counts = useMemo(() => {
    return {
      all: allScanRequests.length,
      pending: allScanRequests.filter(s => s.status === 'Pending' || s.status === 'Ready for Imaging' || s.status === 'Awaiting Payment').length,
      inProgress: allScanRequests.filter(s => s.status === 'In Progress').length,
      completed: allScanRequests.filter(s => s.status === 'Completed' || s.status === 'Done' || s.status === 'Finalized' || s.status === 'Prescribed').length,
      urgent: allScanRequests.filter(s => {
        const u = (s.urgency || '').toUpperCase()
        return u === 'STAT' || u === 'URGENT'
      }).length
    }
  }, [allScanRequests])

  // Filtered Scans List
  const filteredScans = useMemo(() => {
    let list = [...allScanRequests]

    // Status Tab Filter
    if (activeFilter === 'Pending') list = list.filter(s => s.status === 'Pending' || s.status === 'Ready for Imaging' || s.status === 'Awaiting Payment')
    else if (activeFilter === 'In Progress') list = list.filter(s => s.status === 'In Progress')
    else if (activeFilter === 'Completed') {
      list = list.filter(s => s.status === 'Completed' || s.status === 'Done' || s.status === 'Finalized' || s.status === 'Prescribed')
      list = list.sort((a, b) => {
        const aDate = a.completed_at || a.updated_at || a.created_at
        const bDate = b.completed_at || b.updated_at || b.created_at
        if (!aDate && !bDate) return 0
        if (!aDate) return 1
        if (!bDate) return -1
        return new Date(bDate).getTime() - new Date(aDate).getTime()
      })
    }
    else if (activeFilter === 'Urgent') {
      list = list.filter(s => {
        const u = (s.urgency || '').toUpperCase()
        return u === 'STAT' || u === 'URGENT'
      })
    }

    // Modality Pill Filter
    if (selectedModality !== 'ALL') {
      list = list.filter(s => {
        const type = (s.scan_type || s.scanType || '').toLowerCase()
        return type.includes(selectedModality.toLowerCase())
      })
    }

    // Search Query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      list = list.filter(s => 
        (s.patient_name || s.patientName || '').toLowerCase().includes(q) ||
        (s.patient_id || s.patientId || '').toLowerCase().includes(q) ||
        (s.scan_type || s.scanType || '').toLowerCase().includes(q) ||
        (s.doctor_name || s.doctorName || '').toLowerCase().includes(q) ||
        String(s.id).includes(q)
      )
    }

    return list
  }, [allScanRequests, activeFilter, selectedModality, searchQuery])

  const totalPages = Math.ceil(filteredScans.length / pageSize) || 1
  const paginatedScans = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredScans.slice(start, start + pageSize)
  }, [filteredScans, currentPage, pageSize])

  // Open Findings Studio
  const openFindingsModal = (scan: RadiologyRequestType) => {
    if (scan.status !== 'Completed' && scan.payment_status !== 'PAID' && scan.payment_status !== 'Paid') {
      alert(`⚠️ Payment Required: The radiology scan fee for ${scan.patient_name || scan.patientName} has not been approved by Reception yet. Imaging capture cannot proceed until payment is approved.`)
      return
    }
    setSelectedScan(scan)
    const scanName = scan.scan_type || scan.scanType || 'X-Ray Chest PA'
    const matchedSample = SAMPLE_SCANS.find(s => scanName.toLowerCase().includes(s.modality.toLowerCase())) || SAMPLE_SCANS[0]
    
    // Parse existing scan images
    let initialImages: Array<{ name: string; type: string; url: string }> = []
    const existingUrl = scan.attachment_url || scan.attachmentUrl
    if (existingUrl) {
      try {
        if (existingUrl.startsWith('[')) {
          const parsed = JSON.parse(existingUrl)
          if (Array.isArray(parsed)) {
            initialImages = parsed.map((item: any, idx: number) => {
              if (typeof item === 'string') {
                return { name: `Scan Image #${idx + 1}`, type: 'image/jpeg', url: item }
              }
              return item
            })
          }
        } else {
          initialImages = [{ name: 'Primary Scan', type: 'image/jpeg', url: existingUrl }]
        }
      } catch (e) {
        initialImages = [{ name: 'Primary Scan', type: 'image/jpeg', url: existingUrl }]
      }
    }
    if (initialImages.length === 0) {
      initialImages = [{ name: matchedSample.title, type: 'image/jpeg', url: matchedSample.url }]
    }
    setUploadedImages(initialImages)
    setSelectedImagePreview(initialImages[0]?.url || matchedSample.url)

    // Dynamic defaults tailored to scan type if not yet entered
    const stLower = scanName.toLowerCase()
    let defaultImpression = 'Normal study without acute pathology.'
    let defaultFindings = 'Visualized anatomical structures demonstrate normal morphology without acute diagnostic abnormality.'

    if (stLower.includes('cervical') || stLower.includes('spine')) {
      defaultImpression = 'Normal vertebral alignment and disc spaces. No acute fracture or dislocation identified.'
      defaultFindings = 'Vertebral body heights and alignment are maintained. Disc spaces are preserved. No prevertebral soft tissue swelling.'
    } else if (stLower.includes('brain') || stLower.includes('head')) {
      defaultImpression = 'No acute intracranial hemorrhage, mass effect, or midline shift identified. Ventricles within normal limits.'
      defaultFindings = 'Cerebral hemispheres demonstrate symmetric attenuation without acute focal lesion. Basal cisterns and ventricular system are unremarkable.'
    } else if (stLower.includes('ankle') || stLower.includes('foot') || stLower.includes('knee') || stLower.includes('wrist') || stLower.includes('bone') || stLower.includes('extremity')) {
      defaultImpression = 'No acute fracture, dislocation, or joint effusion identified. Intact cortical margins.'
      defaultFindings = 'Visualized bony architecture demonstrates intact cortex without cortical disruption. Joint spaces are preserved.'
    } else if (stLower.includes('ultrasound') || stLower.includes('abdomen')) {
      defaultImpression = 'Normal sonographic examination of visualized organs. No focal lesion or free peritoneal fluid.'
      defaultFindings = 'Liver, gallbladder, spleen, and bilateral kidneys demonstrate normal parenchymal echogenicity. No hydronephrosis or ascites.'
    } else if (stLower.includes('chest') || stLower.includes('thorax') || stLower.includes('lung')) {
      defaultImpression = 'Normal chest radiographic appearance without acute cardiopulmonary abnormality.'
      defaultFindings = 'Cardiac silhouette is within normal limits. Both lung fields appear clear without focal consolidation, pneumothorax, or significant effusion. Costophrenic angles are sharp.'
    }

    // Extract Impression and Conclusion if joined
    let rawImpression = scan.impression || defaultImpression
    let rawConclusion = 'Normal study'
    if (rawImpression.includes('[Conclusion]:')) {
      const parts = rawImpression.split('[Conclusion]:')
      rawImpression = parts[0].trim()
      rawConclusion = parts[1].trim()
    }

    // Extract Recommendations and Radiologist Notes if joined
    let rawRecs = scan.recommendations || 'Correlate clinically. Follow up if symptoms persist.'
    let rawNotes = 'Routine diagnostic protocol followed.'
    if (rawRecs.includes('[Radiologist Notes]:')) {
      const parts = rawRecs.split('[Radiologist Notes]:')
      rawRecs = parts[0].trim()
      rawNotes = parts[1].trim()
    }

    setFindingsForm({
      status: 'Completed',
      urgency: scan.urgency || 'Normal',
      scan_type: scanName,
      body_part: scan.body_part || scan.bodyPart || 'Chest',
      clinical_reason: scan.clinical_reason || scan.clinicalReason || 'Clinical Diagnostic Evaluation',
      findings: scan.findings || defaultFindings,
      impression: rawImpression,
      conclusion: rawConclusion,
      radiologist_notes: rawNotes,
      recommendations: rawRecs,
      performed_by: scan.performed_by || scan.performedBy || techName,
      report_date: new Date().toISOString().split('T')[0],
      attachment_url: scan.attachment_url || scan.attachmentUrl || matchedSample.url
    })
    setShowFindingsModal(true)
  }

  // Handle Multi-file Upload (PNG, JPG, JPEG, WEBP, DICOM, PDF)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    Array.from(files).forEach(file => {
      const isDicom = file.name.toLowerCase().endsWith('.dcm') || file.name.toLowerCase().endsWith('.dicom')
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
      
      const reader = new FileReader()
      reader.onload = (event) => {
        const dataUrl = event.target?.result as string
        if (dataUrl) {
          setUploadedImages(prev => [
            ...prev,
            {
              name: file.name,
              type: isDicom ? 'application/dicom' : isPdf ? 'application/pdf' : file.type || 'image/jpeg',
              url: dataUrl
            }
          ])
          if (!isPdf) {
            setSelectedImagePreview(dataUrl)
          }
        }
      }
      reader.readAsDataURL(file)
    })
  }

  const handleRemoveImage = (index: number) => {
    setUploadedImages(prev => {
      const updated = prev.filter((_, idx) => idx !== index)
      if (updated.length > 0 && selectedImagePreview === prev[index]?.url) {
        setSelectedImagePreview(updated[0].url)
      }
      return updated
    })
  }

  // ── In-browser Camera Capture ──────────────────────────────────────────────
  const openCamera = async () => {
    setShowRadUploadMenu(false)
    setCapturedPhoto(null)
    setShowCameraModal(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      setCameraStream(stream)
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.play()
        }
      }, 100)
    } catch {
      alert('Camera access denied or not available on this device.')
      setShowCameraModal(false)
    }
  }

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return
    const video = videoRef.current
    const canvas = canvasRef.current
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d')?.drawImage(video, 0, 0)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92)
    setCapturedPhoto(dataUrl)
  }

  const saveCapturedPhoto = () => {
    if (!capturedPhoto) return
    const name = `Camera-${new Date().toISOString().replace(/[:.]/g, '-')}.jpg`
    setUploadedImages(prev => [...prev, { name, type: 'image/jpeg', url: capturedPhoto }])
    setSelectedImagePreview(capturedPhoto)
    closeCamera()
  }

  const closeCamera = () => {
    cameraStream?.getTracks().forEach(t => t.stop())
    setCameraStream(null)
    setCapturedPhoto(null)
    setShowCameraModal(false)
  }

  // Open Print Modal
  const openPrintModal = (scan: RadiologyRequestType) => {
    setSelectedScan(scan)
    setShowPrintModal(true)
  }

  // Submit Findings & Transmit to Doctor
  const handleTransmitReport = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedScan) return

    const findingsRes = validateNonNumericText(findingsForm.findings, 'Diagnostic findings', 3, 5000, true)
    if (!findingsRes.valid) {
      alert(`⚠️ Radiology Validation Error:\n\n${findingsRes.error || 'Diagnostic findings must contain descriptive clinical text.'}`)
      return
    }

    const impressionRes = validateNonNumericText(findingsForm.impression, 'Radiologist impression', 2, 3000, true)
    if (!impressionRes.valid) {
      alert(`⚠️ Radiology Validation Error:\n\n${impressionRes.error || 'Radiologist impression must contain descriptive clinical text.'}`)
      return
    }

    if (findingsForm.performed_by && findingsForm.performed_by.trim() !== '') {
      const perfRes = validatePatientName(findingsForm.performed_by, 'Radiologist name')
      if (!perfRes.valid) {
        alert(`⚠️ Radiology Validation Error:\n\n${perfRes.error}`)
        return
      }
    }

    setSaving(true)
    try {
      const structuredImpression = findingsForm.conclusion
        ? `${findingsForm.impression}\n\n[Conclusion]: ${findingsForm.conclusion}`
        : findingsForm.impression

      const structuredRecommendations = findingsForm.radiologist_notes
        ? `${findingsForm.recommendations}\n\n[Radiologist Notes]: ${findingsForm.radiologist_notes}`
        : findingsForm.recommendations

      const imagesArray = uploadedImages.map(img => img.url)
      const finalAttachmentUrl = imagesArray.length > 0 ? JSON.stringify(imagesArray) : selectedImagePreview

      const updated = await radiologyService.updateScanRequest(selectedScan.id, {
        status: 'Completed',
        scan_type: findingsForm.scan_type,
        body_part: findingsForm.body_part,
        findings: findingsForm.findings,
        impression: structuredImpression,
        recommendations: structuredRecommendations,
        performed_by: findingsForm.performed_by || techName,
        attachment_url: finalAttachmentUrl
      })

      setScanRequests(prev => prev.map(s => s.id === selectedScan.id ? { ...s, ...updated, status: 'Completed' } : s))

      const pName = selectedScan.patient_name || selectedScan.patientName || 'Patient'

      broadcastRealtimeEvent({
        type: HMS_EVENTS.LAB_UPDATED,
        sender: techName,
        patientName: pName,
        patientId: selectedScan.patient_id || selectedScan.patientId,
        doctorName: selectedScan.doctor_name || selectedScan.doctorName,
        message: `Radiology Report finalized for ${pName} (${findingsForm.scan_type}) with ${imagesArray.length} image(s).`,
        data: { ...selectedScan, ...updated, status: 'Completed' }
      })

      playRealtimeSound('success')
      setToastMessage(`✓ Diagnostic Imaging Report for ${pName} finalized & transmitted to Doctor!`)
      setTimeout(() => setToastMessage(''), 5000)
      setShowFindingsModal(false)
    } catch (err: any) {
      alert(`Error updating scan report: ${err.message || 'Failed'}`)
    } finally {
      setSaving(false)
    }
  }


  // Save Profile Handler
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) return

    const nameRes = validatePatientName(profileForm.full_name, 'Full name')
    if (!nameRes.valid) {
      alert(`⚠️ Profile Validation Error:\n\n${nameRes.error || 'Full name must contain letters only.'}`)
      return
    }

    let cleanPhone = profileForm.phone
    if (profileForm.phone && profileForm.phone.trim() !== '') {
      const phoneRes = validatePhone(profileForm.phone, false)
      if (!phoneRes.valid) {
        alert(`⚠️ Profile Validation Error:\n\n${phoneRes.error || 'Please enter a valid Somali phone number.'}`)
        return
      }
      cleanPhone = phoneRes.value
    }

    if (profileForm.password && profileForm.password.trim() !== '' && profileForm.password.trim().length < 6) {
      alert('⚠️ Profile Validation Error:\n\nNew password must be at least 6 characters long.')
      return
    }

    setSaving(true)
    try {
      const updateData: any = {
        name: nameRes.value,
        phone: cleanPhone,
        avatar_url: profileForm.avatar_url
      }
      if (profileForm.password) updateData.password = profileForm.password
      await userService.updateUser(user.id, updateData)
      updateUserProfile(updateData)
      setProfileSuccessMsg('Radiology profile updated successfully!')
      setTimeout(() => {
        setProfileSuccessMsg('')
        setShowProfileModal(false)
      }, 2000)
    } catch (err: any) {
      alert(`Failed to update profile: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  const handleLogout = async () => {
    try {
      await logout()
      router.push('/login')
    } catch {
      router.push('/login')
    }
  }

  const handleNotificationNavigate = (targetRoute: string, entityId?: string | null) => {
    if (targetRoute.includes('/radiology')) {
      if (targetRoute.includes('tab=reports')) {
        setActiveTab('reports')
      } else if (targetRoute.includes('tab=messages')) {
        setActiveTab('messages')
      } else {
        setActiveTab('worklist')
        if (entityId) {
          setSearchQuery(entityId)
        }
      }
      return true
    }
    return false
  }

  const menuLinks = [
    { id: 'all', label: 'All Requests', filter: 'ALL', tab: 'worklist', badge: counts.all > 0 ? String(counts.all) : undefined, Icon: ScanLine },
    { id: 'pending', label: 'Pending Requests', filter: 'Pending', tab: 'worklist', badge: counts.pending > 0 ? String(counts.pending) : undefined, Icon: Clock },
    { id: 'progress', label: 'In Progress', filter: 'In Progress', tab: 'worklist', badge: counts.inProgress > 0 ? String(counts.inProgress) : undefined, Icon: Activity },
    { id: 'completed', label: 'Completed Results', filter: 'Completed', tab: 'worklist', badge: counts.completed > 0 ? String(counts.completed) : undefined, Icon: CheckCircle2 },
    { id: 'urgent', label: 'Urgent STAT', filter: 'Urgent', tab: 'worklist', badge: counts.urgent > 0 ? String(counts.urgent) : undefined, Icon: AlertTriangle }
  ]

  return (
    <PortalPrivacyGuard allowedRoles={['RADIOLOGIST']} portalName="Radiology & Diagnostic Imaging">
      <div className="flex h-screen w-full overflow-hidden bg-[#F5F7FC] text-[#061B3A] font-sans relative selection:bg-[#F50078] selection:text-white">
        {/* Floating Realtime Toast Banner */}
        {toastMessage && (
          <div className="fixed top-4 right-3 left-3 sm:right-6 sm:left-auto z-[70] bg-[#061B3A] border border-[#F50078]/60 text-white p-4 rounded-2xl shadow-2xl flex items-center gap-3 max-w-md font-bold text-xs transition-all duration-300">
            <span className="w-6 h-6 rounded-full bg-[#F50078] text-white flex items-center justify-center font-extrabold text-sm shrink-0">✓</span>
            <span className="flex-1">{toastMessage}</span>
            <button onClick={() => setToastMessage('')} className="text-white/75 hover:text-white font-bold cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Mobile Backdrop for Sidebar Drawer */}
        {sidebarOpen && (
          <div
            className="lg:hidden fixed inset-0 bg-[#041229]/70 backdrop-blur-sm z-40 transition-opacity cursor-pointer"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
        )}

        {/* ================= LEFT SIDEBAR (Deep Navy • Collapsible Sticky) ================= */}
        <aside
          aria-label="Radiology Navigation"
          style={{
            background: 'linear-gradient(180deg, #061B3A 0%, #09234B 52%, #041229 100%)',
          }}
          className={`fixed lg:sticky top-0 left-0 z-50 h-screen text-white border-r border-white/10 flex flex-col justify-between transition-all duration-300 ease-out shrink-0 shadow-[12px_0_40px_-16px_rgba(6,27,58,0.55)] overflow-hidden ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          } ${sidebarCollapsed ? 'w-72 lg:w-[84px]' : 'w-72 lg:w-[272px]'}`}
        >
          {/* Decorative Pink Accent Line on Top Edge */}
          <div
            className="h-1 w-full shrink-0"
            style={{ background: 'linear-gradient(90deg, #F50078 0%, #FF2A92 50%, #061B3A 100%)' }}
          />

          {/* Brand Header */}
          <div className="p-3.5 border-b border-white/10 bg-[#041229]/60 shrink-0">
            <div className={`flex items-center ${sidebarCollapsed ? 'lg:justify-center justify-between' : 'justify-between'} gap-2`}>
              <div
                className={`flex items-center justify-center rounded-2xl bg-white border border-white/90 shadow-md overflow-hidden transition-all duration-300 ${
                  sidebarCollapsed ? 'lg:w-12 lg:h-12 lg:p-1.5 flex-1 px-2.5 py-2' : 'flex-1 px-2.5 py-2'
                }`}
              >
                <img
                  src="/naafic-logo.png"
                  alt="NAAFIC SPECIALIST HOSPITAL"
                  className={`${sidebarCollapsed ? 'lg:hidden' : ''} h-10 w-auto max-w-full object-contain`}
                />
                {sidebarCollapsed && (
                  <img
                    src="/hospital-emblem-color.png"
                    alt="NAAFIC"
                    className="hidden lg:block w-8 h-8 object-contain"
                  />
                )}
              </div>

              {/* Mobile close button */}
              <button
                onClick={() => setSidebarOpen(false)}
                aria-label="Close Navigation"
                className="lg:hidden p-2 rounded-xl bg-white/10 hover:bg-[#F50078] text-white transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Desktop Collapse / Expand Toggle */}
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`hidden lg:flex mt-2.5 w-full items-center ${
                sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-3'
              } py-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-[11px] font-bold text-white/80 hover:text-white transition-all cursor-pointer`}
            >
              {!sidebarCollapsed && <span className="uppercase tracking-[0.14em]">Collapse Menu</span>}
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4 text-[#FF2A92]" />
              ) : (
                <PanelLeftClose className="w-4 h-4 text-[#FF2A92]" />
              )}
            </button>
          </div>

          {/* Navigation Body */}
          <nav className="p-3 space-y-4 flex-1 flex flex-col min-h-0 overflow-y-auto rad-navy-scroll">
            <div>
              {!sidebarCollapsed && (
                <div className="px-3 mb-2.5 flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]" />
                  <h3 className="text-[10.5px] font-extrabold text-white/60 uppercase tracking-[0.16em]">
                    Radiology Console
                  </h3>
                </div>
              )}
              <div className="space-y-1.5">
                {menuLinks.map(link => {
                  const isSelected = (link.tab === 'messages' && activeTab === 'messages') || (activeTab === 'worklist' && activeFilter === link.filter)
                  const IconComp = link.Icon
                  return (
                    <button
                      key={link.id}
                      title={sidebarCollapsed ? link.label : undefined}
                      onClick={() => {
                        if (link.tab === 'messages') {
                          setActiveTab('messages')
                        } else {
                          setActiveTab('worklist')
                          setActiveFilter(link.filter)
                          setCurrentPage(1)
                        }
                        setSidebarOpen(false)
                      }}
                      style={
                        isSelected
                          ? { background: 'linear-gradient(90deg, #F50078 0%, #FF2A92 100%)' }
                          : undefined
                      }
                      className={`group relative w-full flex items-center ${
                        sidebarCollapsed ? 'lg:justify-center justify-between lg:px-2 px-3' : 'justify-between px-3'
                      } py-2.5 rounded-xl transition-all duration-200 text-[13px] font-semibold active:scale-[0.98] text-left cursor-pointer ${
                        isSelected
                          ? 'text-white font-bold shadow-[0_10px_24px_-8px_rgba(245,0,120,0.75)] ring-1 ring-white/25'
                          : 'bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/5 hover:border-white/15'
                      }`}
                    >
                      <div className={`flex items-center ${sidebarCollapsed ? 'lg:justify-center gap-3 lg:gap-0' : 'gap-3'} min-w-0`}>
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-all duration-200 ${
                            isSelected
                              ? 'bg-white/20 text-white'
                              : 'bg-white/10 text-white/85 group-hover:bg-[#F50078]/25 group-hover:text-white'
                          }`}
                        >
                          <IconComp className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                        </div>
                        <span className={`${sidebarCollapsed ? 'lg:hidden' : ''} tracking-wide truncate`}>
                          {link.label}
                        </span>
                      </div>

                      <div className={`${sidebarCollapsed ? 'lg:hidden' : ''} flex items-center gap-1.5 shrink-0`}>
                        {link.badge && (
                          <span
                            className={`px-2 py-0.5 text-[10.5px] font-black rounded-full ${
                              isSelected ? 'bg-white text-[#F50078]' : 'bg-[#F50078] text-white'
                            }`}
                          >
                            {link.badge}
                          </span>
                        )}
                        <ChevronRight
                          className={`w-3.5 h-3.5 transition-transform duration-200 ${
                            isSelected ? 'text-white translate-x-0.5' : 'text-white/40 group-hover:text-white group-hover:translate-x-0.5'
                          }`}
                        />
                      </div>

                      {sidebarCollapsed && link.badge && (
                        <span className="hidden lg:flex absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 items-center justify-center rounded-full bg-[#F50078] text-white text-[9px] font-black ring-2 ring-[#061B3A]">
                          {link.badge}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          </nav>

          {/* Sidebar Footer: Magnetic Sign Out */}
          <div className="p-3.5 border-t border-white/10 bg-[#041229]/70 shrink-0">
            <AdminMagneticButton
              onClick={handleLogout}
              title="Sign Out"
              className={`w-full py-2.5 ${sidebarCollapsed ? 'lg:px-0 px-3' : 'px-3'} rounded-xl bg-gradient-to-r from-[#F50078] to-[#C80062] text-white font-bold text-xs shadow-[0_10px_24px_-8px_rgba(245,0,120,0.65)] hover:shadow-[0_14px_28px_-6px_rgba(245,0,120,0.85)] border border-white/15 transition-all flex items-center justify-center gap-2 cursor-pointer`}
            >
              <LogOut className="w-4 h-4 shrink-0" strokeWidth={2.2} />
              <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Sign Out</span>
            </AdminMagneticButton>
          </div>
        </aside>

        {/* ================= RIGHT SHELL: TOP NAVBAR + SCROLLABLE MAIN ================= */}
        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
          <AdminViewOnlyBanner portalName="Radiology & Diagnostic Imaging" />

          {/* Sticky Frosted-Glass Navy Top Navbar */}
          <header
            style={{
              background: 'linear-gradient(90deg, rgba(6, 27, 58, 0.94) 0%, rgba(9, 35, 75, 0.92) 55%, rgba(6, 27, 58, 0.94) 100%)',
              backdropFilter: 'blur(18px)',
              WebkitBackdropFilter: 'blur(18px)',
            }}
            className="sticky top-0 z-40 w-full border-b border-white/15 text-white px-3 sm:px-5 lg:px-7 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-3 shadow-[0_10px_30px_-14px_rgba(6,27,58,0.65)] shrink-0"
          >
            {/* Left Header: Mobile Menu Toggle & Title */}
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                aria-label="Toggle Navigation"
                className="lg:hidden p-2 rounded-xl bg-white/10 hover:bg-[#F50078] text-white border border-white/15 transition-colors shrink-0 cursor-pointer active:scale-95"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-sm sm:text-base lg:text-lg font-black text-white tracking-tight leading-tight truncate">
                    Radiology &amp; Diagnostic Imaging
                  </h1>
                  <span
                    style={{ background: 'linear-gradient(90deg, #F50078 0%, #FF2A92 100%)' }}
                    className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider text-white shadow-sm shrink-0"
                  >
                    <Radio className="w-3 h-3" />
                    RADIOLOGY
                  </span>
                </div>
                <p className="hidden sm:block text-[11px] font-semibold text-white/65 mt-0.5 truncate tracking-wide">
                  NAAFIC SPECIALIST HOSPITAL • Digital Radiology &amp; PACS Console
                </p>
              </div>

              {/* Center Search Bar (Tablet & Desktop) */}
              <div className="hidden md:flex items-center ml-2 lg:ml-4">
                <div className="relative w-60 lg:w-72 xl:w-80">
                  <Search className="w-4 h-4 text-[#F50078] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    value={searchQuery}
                    onChange={e => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                    type="text"
                    placeholder="Search patient, ID, doctor..."
                    className="w-full pl-9 pr-7 py-1.5 rounded-xl bg-white text-xs text-[#061B3A] font-semibold placeholder:text-[#061B3A]/45 focus:outline-none transition-all shadow-sm"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => { setSearchQuery(''); setCurrentPage(1); }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#061B3A]/50 hover:text-[#F50078] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Right Header: Mobile Search, PACS Status, Live Clock, Notifications & Radiologist Profile */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {/* Mobile Search Toggle */}
              <button
                type="button"
                onClick={() => setMobileSearchOpen(prev => !prev)}
                aria-label="Search scans"
                className="md:hidden p-2 rounded-xl bg-white/10 hover:bg-[#F50078] text-white border border-white/15 transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>

              {/* Realtime Status Pulse */}
              <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-[11px] font-bold text-white shadow-xs">
                <span className="relative flex h-2 w-2">
                  <span className={`absolute inline-flex h-full w-full rounded-full bg-[#F50078] opacity-75 ${syncPulse ? 'scale-125' : 'animate-ping'}`} />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF2A92]" />
                </span>
                <span>PACS Link Active (&lt; 1s Realtime)</span>
              </div>

              {/* Live Clock / Date Display */}
              <div className="hidden lg:flex items-center gap-2 text-xs text-white/90 font-semibold px-3 py-1.5 rounded-xl bg-white/10 border border-white/15">
                <Clock className="w-3.5 h-3.5 text-[#FF2A92] shrink-0" />
                <span>{currentTimeString} • {currentDateString}</span>
              </div>

              {/* Hospital Notification Center */}
              <HospitalNotificationCenter
                portalRole="RADIOLOGY"
                userEmail={user?.email}
                userDepartment={user?.department}
                onNavigateTab={handleNotificationNavigate}
                buttonClassName="!bg-white/10 hover:!bg-[#F50078] !text-white !border-white/15 !rounded-xl"
              />

              {/* Profile Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setShowProfileMenu(prev => !prev)}
                  className="flex items-center gap-2 sm:gap-2.5 p-1 sm:p-1.5 pr-2.5 sm:pr-3 rounded-2xl bg-white/5 hover:bg-white/15 transition-all cursor-pointer border border-white/10 hover:border-[#F50078]/60 active:scale-[0.98]"
                >
                  <div
                    suppressHydrationWarning
                    style={{ background: 'linear-gradient(135deg, #F50078 0%, #FF2A92 100%)' }}
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl text-white font-black text-xs sm:text-sm flex items-center justify-center shadow-sm shrink-0 border border-white/25"
                  >
                    {user?.avatar_url ? (
                      <img src={user.avatar_url} alt="Avatar" className="w-full h-full rounded-xl object-cover" />
                    ) : (
                      getInitials(techName)
                    )}
                  </div>
                  <div className="hidden md:block text-left">
                    <div suppressHydrationWarning className="text-xs font-bold text-white leading-tight truncate max-w-[130px]">{techName}</div>
                    <div suppressHydrationWarning className="text-[10px] text-[#FF2A92] font-extrabold tracking-wider uppercase">Radiologist</div>
                  </div>
                  <ChevronDown className={`w-3.5 h-3.5 text-white/75 transition-transform duration-200 ${showProfileMenu ? 'rotate-180' : ''}`} />
                </button>

                {showProfileMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-40 bg-transparent"
                      onClick={() => setShowProfileMenu(false)}
                      aria-hidden="true"
                    />
                    <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-2xl shadow-2xl border border-[#061B3A]/15 p-2 z-50 text-[#061B3A]">
                      {/* User Info Header */}
                      <div className="px-3.5 py-3 rounded-xl bg-[#061B3A] text-white mb-1.5">
                        <div className="flex items-center gap-2.5">
                          <div
                            style={{ background: 'linear-gradient(135deg, #F50078 0%, #FF2A92 100%)' }}
                            className="w-9 h-9 rounded-xl text-white font-black text-xs flex items-center justify-center shadow-xs shrink-0"
                          >
                            {getInitials(techName)}
                          </div>
                          <div className="min-w-0">
                            <div suppressHydrationWarning className="text-xs font-bold text-white truncate">{techName}</div>
                            <div className="text-[10.5px] text-white/70 truncate">{user?.email || 'radiology@hospital.com'}</div>
                          </div>
                        </div>
                        <div className="mt-2.5 pt-2 border-t border-white/15 flex items-center justify-between text-[10px]">
                          <span className="font-bold text-white/65 uppercase tracking-wider">Role</span>
                          <span className="px-2 py-0.5 rounded-full bg-[#F50078] text-white font-black uppercase tracking-wider">
                            Radiology Specialist
                          </span>
                        </div>
                      </div>

                      {/* Menu Actions */}
                      <div className="space-y-1">
                        <button
                          onClick={() => {
                            setProfileForm({
                              full_name: user?.full_name || '',
                              email: user?.email || '',
                              phone: user?.phone || '',
                              avatar_url: user?.avatar_url || '',
                              password: ''
                            })
                            setShowProfileModal(true)
                            setShowProfileMenu(false)
                          }}
                          className="w-full px-3 py-2 text-left rounded-xl hover:bg-[#F5F7FC] font-semibold text-[#061B3A] flex items-center gap-2.5 cursor-pointer transition-colors text-xs"
                        >
                          <div className="w-7 h-7 rounded-lg bg-[#061B3A]/10 text-[#061B3A] flex items-center justify-center shrink-0">
                            <User className="w-3.5 h-3.5" />
                          </div>
                          <span>Edit Profile</span>
                        </button>

                        <button
                          onClick={handleLogout}
                          className="w-full px-3 py-2 text-left rounded-xl hover:bg-[#FFF0F7] font-bold text-[#F50078] flex items-center gap-2.5 cursor-pointer transition-colors text-xs border-t border-[#061B3A]/10 pt-2"
                        >
                          <div className="w-7 h-7 rounded-lg bg-[#FFF0F7] text-[#F50078] flex items-center justify-center shrink-0">
                            <LogOut className="w-3.5 h-3.5" />
                          </div>
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </header>

          {/* Expandable Mobile Search Bar */}
          {mobileSearchOpen && (
            <div className="md:hidden px-3 py-2.5 bg-[#061B3A] border-b border-white/10 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-[#F50078] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={searchQuery}
                  onChange={e => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                  type="text"
                  placeholder="Search patient, ID, doctor..."
                  className="w-full pl-9 pr-8 py-2 rounded-xl bg-white text-xs text-[#061B3A] font-semibold placeholder:text-[#061B3A]/45 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    onClick={() => { setSearchQuery(''); setCurrentPage(1); }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#061B3A]/50 hover:text-[#F50078] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ================= MAIN CONTENT WORKSPACE ================= */}
          <main className="flex-1 flex flex-col overflow-y-auto rad-light-scroll p-3.5 sm:p-5 lg:p-7 min-w-0 bg-[#F5F7FC]">
            <div className="max-w-[1600px] w-full mx-auto space-y-5 sm:space-y-6">
          
          {/* Top Hero Welcome Banner + KPI Metrics Row (Only visible on "All Requests" view) */}
          {activeTab === 'worklist' && activeFilter === 'ALL' && (
            <>
              {/* Premium Hero / Welcome Banner */}
              <AdminSpotlightCard
                variant="white"
                className="rad-animate-enter rounded-3xl bg-white border border-[#061B3A]/10 shadow-[0_20px_50px_-24px_rgba(6,27,58,0.18)] overflow-hidden"
                backdrop={
                  <>
                    {/* Left Signature Vertical Accent */}
                    <div
                      className="absolute inset-y-0 left-0 w-1.5"
                      style={{ background: 'linear-gradient(180deg, #061B3A 0%, #F50078 100%)' }}
                    />
                    {/* Soft Pink/White Radial Bloom */}
                    <div
                      className="absolute inset-0"
                      style={{
                        background:
                          'radial-gradient(circle at 12% 18%, rgba(245, 0, 120, 0.08) 0%, transparent 45%), linear-gradient(115deg, #FFFFFF 0%, #FFFFFF 55%, #FFF0F7 100%)',
                      }}
                    />
                    {/* Hospital Exterior Right Image Blend */}
                    <div className="hidden md:block absolute inset-y-0 right-0 w-[44%] lg:w-[40%] overflow-hidden">
                      <img
                        src="/hospital_exterior.jpg"
                        alt="NAAFIC Specialist Hospital"
                        className="w-full h-full object-cover object-center opacity-90"
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(90deg, #FFFFFF 0%, rgba(255,255,255,0.85) 22%, rgba(6,27,58,0.18) 100%)',
                        }}
                      />
                    </div>
                  </>
                }
              >
                <div className="p-5 sm:p-7 lg:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
                  <div className="max-w-xl space-y-2.5">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFF0F7] border border-[#F50078]/25 text-[11px] font-black uppercase tracking-[0.14em] text-[#F50078]">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Digital Radiology &amp; PACS Workstation</span>
                    </div>
                    <h2 className="text-xl sm:text-2xl lg:text-3xl font-black text-[#061B3A] tracking-tight leading-tight">
                      Welcome back, <span className="text-[#F50078]">{techName}</span>
                    </h2>
                    <p className="text-xs sm:text-sm text-[#061B3A]/70 font-medium leading-relaxed">
                      Monitor incoming imaging requisitions, coordinate X-Ray, CT, MRI &amp; Ultrasound exams, and transmit finalized diagnostic reports in real time.
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <AdminMagneticButton
                      type="button"
                      onClick={() => loadRadiologyData()}
                      disabled={loading}
                      className="px-4 sm:px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#061B3A] to-[#0D2D5E] text-white font-bold text-xs shadow-[0_12px_28px_-10px_rgba(6,27,58,0.55)] hover:shadow-[0_16px_32px_-8px_rgba(245,0,120,0.45)] border border-white/15 inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 text-[#FF2A92] ${loading ? 'animate-spin' : ''}`} />
                      <span>{loading ? 'Syncing...' : 'Refresh Scans'}</span>
                    </AdminMagneticButton>
                  </div>
                </div>
              </AdminSpotlightCard>

              {/* 4 Alternating Navy / Hot-Pink KPI Statistic Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 rad-animate-enter rad-delay-1">
                {/* KPI 1: Pending Scans (Deep Navy) */}
                <div onClick={() => setActiveFilter('Pending')} className="cursor-pointer">
                  <AdminSpotlightCard
                    variant="navy"
                    style={{ background: 'linear-gradient(135deg, #061B3A 0%, #09234B 60%, #0D2D5E 100%)' }}
                    className="group h-full rounded-2xl sm:rounded-3xl border border-white/10 shadow-[0_16px_36px_-16px_rgba(6,27,58,0.65)] hover:-translate-y-1 transition-all duration-300 text-white overflow-hidden"
                    backdrop={
                      <svg className="absolute bottom-0 left-0 right-0 w-full h-16 opacity-20" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                        <path d="M0,45 C65,15 135,75 215,35 C255,15 280,35 300,25 L300,80 L0,80 Z" fill="#F50078" />
                      </svg>
                    }
                  >
                    <div className="p-4 sm:p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] sm:text-xs font-extrabold text-white/75 uppercase tracking-wider line-clamp-1">Pending Scans</span>
                        <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/15 border border-white/20 text-white flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                          <Clock className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={2.2} />
                        </span>
                      </div>
                      <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white mt-2 tracking-tight">{counts.pending}</div>
                      <div className="text-[10.5px] sm:text-xs text-white/75 font-semibold mt-1 truncate">Awaiting acquisition</div>
                    </div>
                  </AdminSpotlightCard>
                </div>

                {/* KPI 2: In Progress (Hot Pink) */}
                <div onClick={() => setActiveFilter('In Progress')} className="cursor-pointer">
                  <AdminSpotlightCard
                    variant="pink"
                    style={{ background: 'linear-gradient(135deg, #F50078 0%, #FF2A92 55%, #C80062 100%)' }}
                    className="group h-full rounded-2xl sm:rounded-3xl border border-white/15 shadow-[0_16px_36px_-16px_rgba(245,0,120,0.65)] hover:-translate-y-1 transition-all duration-300 text-white overflow-hidden"
                    backdrop={
                      <svg className="absolute bottom-0 left-0 right-0 w-full h-16 opacity-20" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                        <path d="M0,35 C75,70 150,10 225,45 C265,65 285,40 300,35 L300,80 L0,80 Z" fill="#FFFFFF" />
                      </svg>
                    }
                  >
                    <div className="p-4 sm:p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] sm:text-xs font-extrabold text-white/85 uppercase tracking-wider line-clamp-1">In Progress</span>
                        <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/20 border border-white/30 text-white flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                          <Activity className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={2.2} />
                        </span>
                      </div>
                      <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white mt-2 tracking-tight">{counts.inProgress}</div>
                      <div className="text-[10.5px] sm:text-xs text-white/85 font-semibold mt-1 truncate">Under examination</div>
                    </div>
                  </AdminSpotlightCard>
                </div>

                {/* KPI 3: STAT / Urgent (Deep Navy) */}
                <div onClick={() => setActiveFilter('Urgent')} className="cursor-pointer">
                  <AdminSpotlightCard
                    variant="navy"
                    style={{ background: 'linear-gradient(135deg, #061B3A 0%, #09234B 60%, #0D2D5E 100%)' }}
                    className="group h-full rounded-2xl sm:rounded-3xl border border-white/10 shadow-[0_16px_36px_-16px_rgba(6,27,58,0.65)] hover:-translate-y-1 transition-all duration-300 text-white overflow-hidden"
                    backdrop={
                      <svg className="absolute bottom-0 left-0 right-0 w-full h-16 opacity-20" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                        <path d="M0,50 C70,20 140,70 210,30 C250,10 280,35 300,20 L300,80 L0,80 Z" fill="#F50078" />
                      </svg>
                    }
                  >
                    <div className="p-4 sm:p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] sm:text-xs font-extrabold text-white/75 uppercase tracking-wider line-clamp-1">STAT / Urgent</span>
                        <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#F50078]/30 border border-[#FF2A92]/60 text-white flex items-center justify-center shrink-0 animate-pulse group-hover:scale-110 transition-transform">
                          <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={2.2} />
                        </span>
                      </div>
                      <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white mt-2 tracking-tight">{counts.urgent}</div>
                      <div className="text-[10.5px] sm:text-xs text-[#FF2A92] font-bold mt-1 truncate">Priority emergency</div>
                    </div>
                  </AdminSpotlightCard>
                </div>

                {/* KPI 4: Completed Reports (Hot Pink) */}
                <div onClick={() => setActiveFilter('Completed')} className="cursor-pointer">
                  <AdminSpotlightCard
                    variant="pink"
                    style={{ background: 'linear-gradient(135deg, #F50078 0%, #FF2A92 55%, #C80062 100%)' }}
                    className="group h-full rounded-2xl sm:rounded-3xl border border-white/15 shadow-[0_16px_36px_-16px_rgba(245,0,120,0.65)] hover:-translate-y-1 transition-all duration-300 text-white overflow-hidden"
                    backdrop={
                      <svg className="absolute bottom-0 left-0 right-0 w-full h-16 opacity-20" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
                        <path d="M0,40 C80,15 155,70 230,30 C265,15 285,35 300,28 L300,80 L0,80 Z" fill="#FFFFFF" />
                      </svg>
                    }
                  >
                    <div className="p-4 sm:p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] sm:text-xs font-extrabold text-white/85 uppercase tracking-wider line-clamp-1">Completed Reports</span>
                        <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/20 border border-white/30 text-white flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                          <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={2.2} />
                        </span>
                      </div>
                      <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white mt-2 tracking-tight">{counts.completed}</div>
                      <div className="text-[10.5px] sm:text-xs text-white/85 font-semibold mt-1 truncate">Transmitted to doctor</div>
                    </div>
                  </AdminSpotlightCard>
                </div>
              </div>
            </>
          )}

          {/* ================= WORKLIST / VIEWER PANEL ================= */}
          {activeTab === 'worklist' && (
            <div className="rad-animate-enter rad-delay-2 bg-white rounded-2xl sm:rounded-3xl border border-[#061B3A]/10 shadow-sm p-4 sm:p-6 space-y-4 sm:space-y-5 min-w-0">

              {/* Header & Filter Row */}
              <AdminTitleCard
                title="Diagnostic Imaging Worklist"
                subtitle="Real-time scan requests, DICOM acquisition, and diagnostic reporting"
                badge={
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/25 text-[10.5px] font-black uppercase tracking-wider">
                    PACS Queue
                  </span>
                }
                actions={
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
                    {['ALL', 'X-Ray', 'CT', 'MRI', 'Ultrasound'].map(mod => (
                      <button
                        key={mod}
                        onClick={() => { setSelectedModality(mod); setCurrentPage(1); }}
                        style={
                          selectedModality === mod
                            ? { background: 'linear-gradient(90deg, #F50078 0%, #FF2A92 100%)' }
                            : undefined
                        }
                        className={`px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                          selectedModality === mod
                            ? 'text-white shadow-sm font-extrabold'
                            : 'bg-[#F5F7FC] text-[#061B3A]/75 hover:bg-[#061B3A] hover:text-white border border-[#061B3A]/10'
                        }`}
                      >
                        {mod === 'ALL' ? 'All Modalities' : mod}
                      </button>
                    ))}
                  </div>
                }
              />

              {/* Status Filter Tabs & Search Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">

                {/* Status Tabs (Only visible on "All Requests" view, hidden on specific filtered views) */}
                {activeFilter === 'ALL' ? (
                  <div className="flex items-center bg-[#F5F7FC] p-1 rounded-2xl border border-[#061B3A]/10 text-xs font-semibold overflow-x-auto scrollbar-none max-w-full">
                    {[
                      { id: 'ALL', label: 'All', count: counts.all },
                      { id: 'Pending', label: 'Pending', count: counts.pending },
                      { id: 'In Progress', label: 'In Progress', count: counts.inProgress },
                      { id: 'Urgent', label: 'STAT', count: counts.urgent },
                      { id: 'Completed', label: 'Completed', count: counts.completed }
                    ].map(tab => (
                      <button
                        key={tab.id}
                        onClick={() => { setActiveFilter(tab.id); setCurrentPage(1); }}
                        className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap text-[11px] sm:text-xs shrink-0 ${
                          activeFilter === tab.id
                            ? 'bg-[#061B3A] text-white shadow-xs font-extrabold'
                            : 'text-[#061B3A]/70 hover:text-[#061B3A] hover:bg-white'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                            activeFilter === tab.id
                              ? 'bg-[#F50078] text-white'
                              : 'bg-[#061B3A]/10 text-[#061B3A]'
                          }`}
                        >
                          {tab.count}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[#061B3A]/60">Active View:</span>
                    <span className="px-3 py-1 rounded-xl bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/25 text-xs font-bold flex items-center gap-1.5">
                      <span>{activeFilter === 'Pending' ? 'Pending Requests' : activeFilter === 'In Progress' ? 'In Progress' : activeFilter === 'Urgent' ? 'STAT / Urgent' : 'Completed Results'}</span>
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-[#F50078] text-white font-extrabold">{filteredScans.length}</span>
                    </span>
                    <button
                      onClick={() => { setActiveFilter('ALL'); setCurrentPage(1); }}
                      className="text-xs font-bold text-[#061B3A]/65 hover:text-[#F50078] underline ml-1 cursor-pointer"
                    >
                      Show All
                    </button>
                  </div>
                )}

                {/* Search Bar */}
                <div className="relative w-full sm:w-auto sm:min-w-[240px]">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                    placeholder="Search patient, scan, doctor..."
                    className="w-full px-3.5 py-2 pl-9 bg-[#F5F7FC] border border-[#061B3A]/15 rounded-xl text-xs text-[#061B3A] font-semibold placeholder:text-[#061B3A]/45 focus:bg-white focus:outline-none"
                  />
                  <Search className="w-4 h-4 text-[#F50078] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

              </div>

              {/* Worklist Table Container with Horizontal Scroll & Single-Line Formatting */}
              <div className="overflow-x-auto border border-[#061B3A]/10 rounded-2xl w-full max-w-full rad-light-scroll bg-white shadow-xs">
                <table className="w-full text-left text-xs min-w-[960px]">
                  <thead className="bg-[#061B3A] text-white font-extrabold uppercase tracking-wider text-[10.5px] sticky top-0 z-10">
                    <tr>
                      <th className="py-3.5 px-4 whitespace-nowrap">Req # / Token</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Patient Information</th>
                      <th className="py-3.5 px-4 whitespace-nowrap text-center">Modality / Scan Type</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Referring Doctor</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Urgency</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Payment Status</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Scan Status</th>
                      <th className="py-3.5 px-4 whitespace-nowrap text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#061B3A]/10 font-medium">
                    {paginatedScans.map((scan) => {
                      const isUrgent = (scan.urgency || '').toUpperCase() === 'STAT' || (scan.urgency || '').toUpperCase() === 'URGENT'
                      const isPaid = scan.payment_status === 'PAID' || scan.payment_status === 'Paid'
                      return (
                        <tr key={scan.id} className="hover:bg-[#FFF0F7]/40 transition-colors">

                          {/* Req ID / Token */}
                          <td className="py-3.5 px-4 font-mono font-bold text-[#061B3A] whitespace-nowrap align-middle">
                            <span className="px-2.5 py-1 rounded-xl bg-[#F5F7FC] border border-[#061B3A]/15 text-xs inline-block">
                              {scan.request_id || scan.requestId || `RAD-${scan.id}`}
                            </span>
                          </td>

                          {/* Patient Info */}
                          <td className="py-3.5 px-4 whitespace-nowrap align-middle">
                            <div className="font-extrabold text-[#061B3A] text-sm whitespace-nowrap">
                              {scan.patient_name || scan.patientName}
                            </div>
                            <div className="text-xs text-[#061B3A]/60 font-semibold mt-0.5 flex items-center gap-1.5 whitespace-nowrap">
                              <span>Patient ID: #{scan.patient_id || scan.patientId}</span>
                            </div>
                          </td>

                          {/* Modality & Body Part */}
                          <td className="py-3.5 px-4 whitespace-nowrap text-center align-middle">
                            <div className="inline-flex items-center gap-2">
                              <span className="px-2.5 py-1 rounded-lg bg-[#061B3A]/5 text-[#061B3A] font-bold text-xs border border-[#061B3A]/15 whitespace-nowrap">
                                {cleanScanType(scan.scan_type || scan.scanType || 'Scan')}
                              </span>
                              <button
                                type="button"
                                onClick={() => { setSelectedScan(scan); setShowRequestModal(true) }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFF0F7] hover:bg-[#F50078] text-[#F50078] hover:text-white font-bold text-[11px] border border-[#F50078]/25 transition-all cursor-pointer whitespace-nowrap"
                                title="View doctor's radiology requisition / request details"
                              >
                                <Eye className="w-3 h-3" />
                                View
                              </button>
                            </div>
                          </td>

                          {/* Doctor */}
                          <td className="py-3.5 px-4 whitespace-nowrap text-[#061B3A] align-middle">
                            <div className="font-bold text-[#061B3A] whitespace-nowrap">{scan.doctor_name || scan.doctorName || 'Attending Doctor'}</div>
                            <div className="text-[11px] text-[#061B3A]/55 whitespace-nowrap">{scan.requested_date || 'Today'}</div>
                          </td>

                          {/* Urgency */}
                          <td className="py-3.5 px-4 whitespace-nowrap align-middle">
                            {isUrgent ? (
                              <span className="px-2.5 py-1 rounded-full text-[10.5px] font-black bg-[#F50078] text-white animate-pulse inline-flex items-center gap-1 whitespace-nowrap shadow-xs">
                                <AlertTriangle className="w-3 h-3" /> STAT / Urgent
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-[#F5F7FC] text-[#061B3A]/75 border border-[#061B3A]/15 whitespace-nowrap">
                                Routine
                              </span>
                            )}
                          </td>

                          {/* Payment Status */}
                          <td className="py-3.5 px-4 whitespace-nowrap align-middle">
                            {isPaid ? (
                              <span className="px-2.5 py-1 rounded-full text-[10.5px] font-black bg-[#061B3A] text-white inline-flex items-center gap-1 whitespace-nowrap">
                                <CheckCircle2 className="w-3 h-3 text-[#FF2A92]" /> Payment Approved
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/30 inline-flex items-center gap-1 animate-pulse whitespace-nowrap">
                                <Clock className="w-3 h-3" /> Awaiting Payment Approval
                              </span>
                            )}
                          </td>

                          {/* Scan Status */}
                          <td className="py-3.5 px-4 whitespace-nowrap align-middle">
                            {(() => {
                              const isScanDone = scan.status === 'Completed' || scan.status === 'Done' || scan.status === 'Finalized' || scan.status === 'Prescribed'
                              return (
                                <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
                                  isScanDone ? 'bg-[#061B3A] text-white' :
                                  scan.status === 'In Progress' ? 'bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/30' :
                                  'bg-[#F5F7FC] text-[#061B3A] border border-[#061B3A]/15'
                                }`}>
                                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    isScanDone ? 'bg-[#FF2A92]' :
                                    scan.status === 'In Progress' ? 'bg-[#F50078]' : 'bg-[#061B3A]/60'
                                  }`}></span>
                                  <span>{scan.status || 'Pending'}</span>
                                </span>
                              )
                            })()}
                          </td>

                          {/* Actions */}
                          <td className="py-3.5 px-4 whitespace-nowrap text-center align-middle">
                            <div className="flex items-center justify-center whitespace-nowrap">
                              {(() => {
                                const isScanDone = scan.status === 'Completed' || scan.status === 'Done' || scan.status === 'Finalized' || scan.status === 'Prescribed'
                                if (!isScanDone && !isPaid) {
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => alert(`⚠️ Payment Approval Required:\n\nThe imaging fee for "${cleanScanType(scan.scan_type || scan.scanType || '')}" ordered by ${scan.doctor_name || scan.doctorName || 'the doctor'} for patient ${scan.patient_name || scan.patientName} has not yet been approved by Reception.\n\nRadiology imaging cannot be performed until Reception approves payment.`)}
                                      title="Payment must be approved by Reception before scan testing can begin."
                                      className="px-3.5 py-1.5 rounded-full bg-[#FFF0F7] hover:bg-[#F50078]/15 text-[#F50078] font-bold text-xs border border-[#F50078]/35 transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                                    >
                                      <Lock className="w-3 h-3" />
                                      <span>Awaiting Payment</span>
                                    </button>
                                  )
                                }
                                return (
                                  <button
                                    onClick={() => openFindingsModal(scan)}
                                    style={
                                      !isScanDone
                                        ? { background: 'linear-gradient(90deg, #F50078 0%, #FF2A92 100%)' }
                                        : undefined
                                    }
                                    className={`px-4 py-1.5 rounded-full font-bold text-xs transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                                      isScanDone
                                        ? 'bg-[#061B3A] text-white hover:bg-[#0D2D5E] shadow-xs'
                                        : 'text-white shadow-[0_8px_20px_-6px_rgba(245,0,120,0.55)] hover:opacity-95'
                                    }`}
                                  >
                                    {isScanDone ? (
                                      <>
                                        <Eye className="w-3.5 h-3.5 text-[#FF2A92]" />
                                        <span>View Findings</span>
                                      </>
                                    ) : (
                                      <>
                                        <FileText className="w-3.5 h-3.5" />
                                        <span>Report Findings</span>
                                      </>
                                    )}
                                  </button>
                                )
                              })()}
                            </div>
                          </td>

                        </tr>
                      )
                    })}

                    {filteredScans.length === 0 && (
                      <tr>
                        <td colSpan={8} className="text-center py-12 text-[#061B3A]/50 font-semibold whitespace-nowrap">
                          No radiology scan orders match your filter criteria.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-3 border-t border-[#061B3A]/10 text-xs text-[#061B3A]/70 font-semibold">
                  <div>Showing {paginatedScans.length} of {filteredScans.length} requests</div>
                  <div className="flex items-center gap-1.5">
                    <button
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      className="px-3.5 py-1.5 rounded-xl bg-[#F5F7FC] hover:bg-[#061B3A] hover:text-white text-[#061B3A] border border-[#061B3A]/15 disabled:opacity-40 cursor-pointer font-bold text-xs transition-colors"
                    >
                      Previous
                    </button>
                    <span className="px-3.5 py-1.5 rounded-xl bg-[#061B3A] text-white font-bold text-xs">
                      Page {currentPage} of {totalPages}
                    </span>
                    <button
                      disabled={currentPage === totalPages}
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      className="px-3.5 py-1.5 rounded-xl bg-[#F5F7FC] hover:bg-[#061B3A] hover:text-white text-[#061B3A] border border-[#061B3A]/15 disabled:opacity-40 cursor-pointer font-bold text-xs transition-colors"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}

            </div>
          )}

          {/* ================= DICOM VIEWER / STUDIO TAB ================= */}
          {activeTab === 'viewer' && (
            <div className="rad-animate-enter bg-white rounded-2xl sm:rounded-3xl border border-[#061B3A]/10 shadow-sm p-4 sm:p-6 space-y-4 sm:space-y-6 min-w-0">
              <AdminTitleCard
                title="Interactive DICOM & PACS Viewer Studio"
                subtitle="High-resolution radiographic analysis with contrast adjustment, inversion, and magnification"
                badge={
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/25 text-[10.5px] font-black uppercase tracking-wider">
                    DICOM 3.0
                  </span>
                }
                actions={
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[#061B3A]/75">Sample Scan:</span>
                    <select
                      onChange={(e) => {
                        const sample = SAMPLE_SCANS.find(s => s.id === e.target.value)
                        if (sample) setSelectedImagePreview(sample.url)
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#F5F7FC] border border-[#061B3A]/15 text-xs font-bold text-[#061B3A] focus:outline-none"
                    >
                      {SAMPLE_SCANS.map(s => (
                        <option key={s.id} value={s.id}>{s.title}</option>
                      ))}
                    </select>
                  </div>
                }
              />

              {/* Studio Canvas Area */}
              <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 sm:gap-6">

                {/* Left Preview Screen */}
                <div className="lg:col-span-3 bg-[#041229] rounded-2xl sm:rounded-3xl p-3 sm:p-4 flex flex-col items-center justify-center min-h-[300px] sm:min-h-[420px] lg:min-h-[460px] relative overflow-hidden border border-[#061B3A] shadow-2xl">

                  {/* Image with Dynamic Filters */}
                  <img
                    src={selectedImagePreview}
                    alt="Radiograph Preview"
                    style={{
                      filter: `brightness(${imageBrightness}%) contrast(${imageContrast}%) ${imageInvert ? 'invert(1)' : ''}`,
                      transform: `scale(${imageZoom})`,
                      transition: 'filter 0.15s ease'
                    }}
                    className="max-h-[260px] sm:max-h-[380px] object-contain rounded-xl shadow-2xl transition-transform duration-100"
                  />

                  {/* Top Left Overlay Meta HUD */}
                  <div className="absolute top-3 sm:top-4 left-3 sm:left-4 font-mono text-[9.5px] sm:text-[11px] text-[#FF2A92] bg-[#061B3A]/85 backdrop-blur-md px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-[#F50078]/35 space-y-0.5 pointer-events-none">
                    <div>MODALITY: DICOM 3.0</div>
                    <div>MATRIX: 2048x2048 • 16-BIT</div>
                    <div>W/L: {imageBrightness} / {imageContrast}</div>
                  </div>

                  {/* Bottom Tool Overlay */}
                  <div className="absolute bottom-3 sm:bottom-4 inset-x-3 sm:inset-x-4 flex items-center justify-center gap-1.5 sm:gap-3 bg-[#061B3A]/85 backdrop-blur-md p-1.5 sm:p-2 rounded-2xl border border-white/15 max-w-md mx-auto flex-wrap">
                    <button
                      onClick={() => setImageZoom(z => Math.max(0.8, z - 0.2))}
                      className="px-2.5 sm:px-3 py-1 bg-white/15 hover:bg-[#F50078] text-white rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer transition-colors"
                    >
                      Zoom -
                    </button>
                    <button
                      onClick={() => setImageZoom(1)}
                      className="px-2.5 sm:px-3 py-1 bg-white/15 hover:bg-[#F50078] text-white rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer transition-colors"
                    >
                      Reset ({Math.round(imageZoom * 100)}%)
                    </button>
                    <button
                      onClick={() => setImageZoom(z => Math.min(2.5, z + 0.2))}
                      className="px-2.5 sm:px-3 py-1 bg-white/15 hover:bg-[#F50078] text-white rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer transition-colors"
                    >
                      Zoom +
                    </button>
                    <button
                      onClick={() => setImageInvert(!imageInvert)}
                      className={`px-2.5 sm:px-3 py-1 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer transition-colors ${
                        imageInvert ? 'bg-[#F50078] text-white' : 'bg-white/15 hover:bg-[#F50078] text-white'
                      }`}
                    >
                      Invert
                    </button>
                  </div>

                </div>

                {/* Right Adjustments & Measurements Panel */}
                <div className="space-y-4 bg-[#F5F7FC] p-4 sm:p-5 rounded-2xl sm:rounded-3xl border border-[#061B3A]/10">
                  <h3 className="text-xs font-extrabold text-[#061B3A] uppercase tracking-wider">Imaging Controls</h3>

                  <div>
                    <div className="flex justify-between text-xs font-bold text-[#061B3A] mb-1">
                      <span>Brightness (Window Level)</span>
                      <span className="text-[#F50078]">{imageBrightness}%</span>
                    </div>
                    <input
                      type="range"
                      min="50"
                      max="200"
                      value={imageBrightness}
                      onChange={e => setImageBrightness(Number(e.target.value))}
                      className="w-full accent-[#F50078] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-bold text-[#061B3A] mb-1">
                      <span>Contrast (Window Width)</span>
                      <span className="text-[#F50078]">{imageContrast}%</span>
                    </div>
                    <input
                      type="range"
                      min="50"
                      max="200"
                      value={imageContrast}
                      onChange={e => setImageContrast(Number(e.target.value))}
                      className="w-full accent-[#F50078] cursor-pointer"
                    />
                  </div>

                  <div className="pt-3 border-t border-[#061B3A]/10 space-y-2">
                    <button
                      onClick={() => {
                        setImageBrightness(100)
                        setImageContrast(100)
                        setImageInvert(false)
                        setImageZoom(1)
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#061B3A] hover:bg-[#F50078] text-white text-xs font-bold cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Calibration</span>
                    </button>
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* ================= COMPLETED REPORTS TAB (Table / List View with Columns) ================= */}
          {activeTab === 'reports' && (() => {
            const completedList = scanRequests.filter(s => s.status === 'Completed' || s.status === 'Done' || s.status === 'Finalized' || s.status === 'Prescribed').filter(s => {
              if (reportsModalityFilter !== 'ALL') {
                const type = (s.scan_type || s.scanType || '').toLowerCase()
                if (!type.includes(reportsModalityFilter.toLowerCase())) return false
              }
              if (reportsSearchQuery.trim()) {
                const q = reportsSearchQuery.toLowerCase().trim()
                const match = (s.patient_name || s.patientName || '').toLowerCase().includes(q) ||
                  (s.patient_id || s.patientId || '').toLowerCase().includes(q) ||
                  (s.scan_type || s.scanType || '').toLowerCase().includes(q) ||
                  (s.performed_by || s.performedBy || '').toLowerCase().includes(q) ||
                  (s.doctor_name || s.doctorName || '').toLowerCase().includes(q) ||
                  String(s.id).includes(q)
                if (!match) return false
              }
              return true
            })

            return (
              <div className="rad-animate-enter bg-white rounded-2xl sm:rounded-3xl border border-[#061B3A]/10 shadow-sm p-4 sm:p-6 space-y-4 sm:space-y-5 min-w-0">
                {/* Header Row */}
                <AdminTitleCard
                  title="Diagnostic Reports Archive"
                  subtitle='Structured list of finalized imaging reports. Click "View / Edit" on any row to inspect complete clinical findings.'
                  badge={
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FFF0F7] text-[#F50078] border border-[#F50078]/25 text-[10.5px] font-black uppercase tracking-wider">
                      {counts.completed} Reports Ready
                    </span>
                  }
                  actions={
                    <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
                      {/* Modality Filter Pills */}
                      <div className="flex items-center gap-1 bg-[#F5F7FC] p-1 rounded-xl border border-[#061B3A]/10 overflow-x-auto scrollbar-none">
                        {['ALL', 'X-Ray', 'CT', 'MRI', 'Ultrasound'].map(m => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setReportsModalityFilter(m)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                              reportsModalityFilter === m
                                ? 'bg-[#061B3A] text-white shadow-xs'
                                : 'text-[#061B3A]/70 hover:text-[#061B3A]'
                            }`}
                          >
                            {m === 'ALL' ? 'All Modalities' : m}
                          </button>
                        ))}
                      </div>

                      {/* Search Input */}
                      <div className="relative w-full sm:w-auto sm:min-w-[200px]">
                        <input
                          type="text"
                          value={reportsSearchQuery}
                          onChange={e => setReportsSearchQuery(e.target.value)}
                          placeholder="Search completed reports..."
                          className="w-full px-3 py-1.5 pl-8 bg-[#F5F7FC] border border-[#061B3A]/15 rounded-xl text-xs text-[#061B3A] font-semibold placeholder:text-[#061B3A]/45 focus:bg-white focus:outline-none"
                        />
                        <Search className="w-3.5 h-3.5 text-[#F50078] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>
                  }
                />

                {/* Completed Reports Table Container with Horizontal Scroll & Single-Line Formatting */}
                <div className="overflow-x-auto border border-[#061B3A]/10 rounded-2xl w-full max-w-full rad-light-scroll bg-white shadow-xs">
                  <table className="w-full text-left text-xs min-w-[960px]">
                    <thead className="bg-[#061B3A] text-white font-extrabold uppercase tracking-wider text-[10.5px] sticky top-0 z-10">
                      <tr>
                        <th className="py-3.5 px-4 whitespace-nowrap">Report ID</th>
                        <th className="py-3.5 px-4 whitespace-nowrap">Patient Details</th>
                        <th className="py-3.5 px-4 whitespace-nowrap text-center">Modality &amp; Study</th>
                        <th className="py-3.5 px-4 whitespace-nowrap">Conclusion &amp; Assessment</th>
                        <th className="py-3.5 px-4 whitespace-nowrap">Signed-Off By</th>
                        <th className="py-3.5 px-4 whitespace-nowrap">Date Completed</th>
                        <th className="py-3.5 px-4 whitespace-nowrap text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#061B3A]/10 font-medium">
                      {completedList.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-[#061B3A]/50 italic whitespace-nowrap">
                            No finalized diagnostic reports found matching your criteria.
                          </td>
                        </tr>
                      ) : (
                        completedList.map(scan => {
                          let rawImp = scan.impression || ''
                          let conclusionStr = ''
                          if (rawImp.includes('[Conclusion]:')) {
                            const parts = rawImp.split('[Conclusion]:')
                            rawImp = parts[0].trim()
                            conclusionStr = parts[1].trim()
                          }
                          const displayFindings = scan.findings || rawImp || 'Normal study without acute pathology.'

                          return (
                            <tr key={scan.id} className="hover:bg-[#FFF0F7]/40 transition-colors">
                              {/* Report ID */}
                              <td className="py-3.5 px-4 font-mono font-bold text-[#061B3A] whitespace-nowrap align-middle">
                                <span className="px-2.5 py-1 rounded-xl bg-[#F5F7FC] border border-[#061B3A]/15 text-xs inline-block">
                                  {scan.request_id || scan.requestId || `RAD-${scan.id}`}
                                </span>
                              </td>

                              {/* Patient Details */}
                              <td className="py-3.5 px-4 whitespace-nowrap align-middle">
                                <div className="font-extrabold text-[#061B3A] text-sm whitespace-nowrap">{scan.patient_name || scan.patientName}</div>
                                <div className="text-xs text-[#061B3A]/60 font-semibold mt-0.5 flex items-center gap-1.5 whitespace-nowrap">
                                  <span>Patient ID: #{scan.patient_id || scan.patientId || 'P-0001'}</span>
                                </div>
                              </td>

                              {/* Modality & Study */}
                              <td className="py-3.5 px-4 text-center whitespace-nowrap align-middle">
                                <div className="inline-flex items-center gap-2">
                                  <span className="px-2.5 py-1 rounded-lg bg-[#061B3A]/5 text-[#061B3A] font-bold text-xs border border-[#061B3A]/15 whitespace-nowrap">
                                    {cleanScanType(scan.scan_type || scan.scanType || 'Study')}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => { setSelectedScan(scan); setShowRequestModal(true) }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFF0F7] hover:bg-[#F50078] text-[#F50078] hover:text-white font-bold text-[11px] border border-[#F50078]/25 transition-all cursor-pointer whitespace-nowrap"
                                    title="View full study requisition and diagnostic results"
                                  >
                                    <Eye className="w-3 h-3" />
                                    View
                                  </button>
                                </div>
                              </td>

                              {/* Conclusion & Assessment */}
                              <td className="py-3.5 px-4 whitespace-nowrap align-middle">
                                <div className="flex items-center gap-2 whitespace-nowrap">
                                  {conclusionStr ? (
                                    <span className="px-2.5 py-0.5 rounded-full bg-[#061B3A] text-white text-[10.5px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap">
                                      <CheckCircle2 className="w-3 h-3 text-[#FF2A92]" />
                                      <span>{conclusionStr}</span>
                                    </span>
                                  ) : (
                                    <span className="px-2.5 py-0.5 rounded-full bg-[#F5F7FC] text-[#061B3A] border border-[#061B3A]/15 text-[10.5px] font-bold inline-flex items-center gap-1 whitespace-nowrap">
                                      <CheckCircle2 className="w-3 h-3 text-[#F50078]" />
                                      <span>Completed Study</span>
                                    </span>
                                  )}
                                  <span className="text-xs text-[#061B3A]/65 font-medium italic truncate max-w-[220px]" title={displayFindings}>
                                    — {displayFindings}
                                  </span>
                                </div>
                              </td>

                              {/* Signed-Off By */}
                              <td className="py-3.5 px-4 whitespace-nowrap align-middle">
                                <div className="font-bold text-[#061B3A] text-xs flex items-center gap-1.5 whitespace-nowrap">
                                  <span className="w-5 h-5 rounded-full bg-[#FFF0F7] text-[#F50078] flex items-center justify-center">
                                    <User className="w-3 h-3" />
                                  </span>
                                  <span>{scan.performed_by || scan.performedBy || techName}</span>
                                </div>
                                <div className="text-[10px] text-[#061B3A]/50 mt-0.5 whitespace-nowrap">Radiologist Digital Sign-off</div>
                              </td>

                              {/* Date Completed */}
                              <td className="py-3.5 px-4 whitespace-nowrap text-[#061B3A]/80 font-semibold text-xs align-middle">
                                <div className="whitespace-nowrap">{scan.requested_date || 'Today'}</div>
                                <div className="text-[10px] text-[#F50078] font-bold flex items-center gap-1 mt-0.5 whitespace-nowrap">
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#F50078]"></span>
                                  <span>Archived</span>
                                </div>
                              </td>

                              {/* Actions */}
                              <td className="py-3.5 px-4 text-center whitespace-nowrap align-middle">
                                <div className="flex items-center justify-center whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => openFindingsModal(scan)}
                                    className="px-4 py-1.5 rounded-full bg-[#061B3A] text-white hover:bg-[#F50078] font-bold text-xs shadow-xs transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                                    title="View complete clinical findings, images, and impressions"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>View / Edit</span>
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
              </div>
            )
          })()}{/* HOSPITAL-WIDE MESSAGING SYSTEM */}
          {activeTab === 'messages' && (
            <div className="space-y-4">
              <HospitalMessagingDashboard
                portalRole="RADIOLOGIST"
                portalDepartment="Radiology"
              />
            </div>
          )}

          {/* ================= MODALITY SETTINGS / ARCHIVE TAB ================= */}
          {(activeTab === 'archive' || activeTab === 'settings') && (
            <div className="rad-animate-enter bg-white rounded-3xl border border-[#061B3A]/10 shadow-sm p-8 text-center space-y-4">
              <div
                style={{ background: 'linear-gradient(135deg, #061B3A 0%, #F50078 100%)' }}
                className="w-14 h-14 rounded-2xl text-white flex items-center justify-center mx-auto shadow-lg"
              >
                {activeTab === 'archive' ? <FolderArchive className="w-6 h-6" /> : <Settings className="w-6 h-6" />}
              </div>
              <h3 className="text-base font-black text-[#061B3A] capitalize">{activeTab} Workspace Active</h3>
              <p className="text-xs text-[#061B3A]/65 max-w-md mx-auto">
                Connected to hospital PACS gateway, DICOM modality worklists, and imaging equipment.
              </p>
              <AdminMagneticButton
                onClick={() => setActiveTab('worklist')}
                className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#F50078] to-[#FF2A92] text-white font-bold text-xs shadow-md cursor-pointer inline-flex items-center gap-2"
              >
                Return to Active Worklist
              </AdminMagneticButton>
            </div>
          )}

          </div>
        </main>

      </div>

      {/* ================= FINDINGS & DIAGNOSTIC REPORT MODAL ================= */}
      {showFindingsModal && selectedScan && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
          <div className="bg-white w-[94vw] sm:w-full max-w-4xl rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 my-auto max-h-[92vh] flex flex-col">
            
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-[#0A1A33] via-[#0B2144] to-[#0A1E3D] text-white p-3.5 sm:p-5 sm:p-6 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-white/20 flex items-center justify-center text-base sm:text-xl shrink-0">
                  🩻
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base md:text-lg font-bold truncate">Diagnostic Radiology Report Studio</h3>
                  <p className="text-[11px] sm:text-xs text-sky-100 truncate">
                    Patient: <strong>{selectedScan.patient_name || selectedScan.patientName}</strong> • {findingsForm.scan_type}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setShowFindingsModal(false)}
                className="p-1.5 sm:p-2 rounded-xl bg-white/20 hover:bg-white/30 text-white transition-colors cursor-pointer shrink-0 ml-2"
              >
                ✕
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleTransmitReport} className="p-3.5 sm:p-5 space-y-3 sm:space-y-4 overflow-y-auto flex-1 custom-scrollbar">

              {/* ── DOCTOR REQUEST (READ-ONLY) ─────────────────────────────── */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden">
                {/* Header row */}
                <div className="flex items-center justify-between px-3.5 sm:px-4 py-2 sm:py-2.5 bg-slate-100 border-b border-slate-200">
                  <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Doctor Request — Read Only</span>
                  <span className="text-[9.5px] sm:text-[10px] bg-amber-50 text-amber-700 border border-amber-200 font-bold px-2 py-0.5 rounded-full">🔒 Cannot Edit</span>
                </div>

                <div className="p-3 sm:p-4 space-y-2.5 sm:space-y-3">
                  {/* Imaging Modality badge */}
                  <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wide">Imaging Modality:</span>
                    <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-[#0052CC]/10 text-[#0052CC] border border-[#0052CC]/25 font-extrabold text-[11px] sm:text-[12px]">
                      {(() => {
                        const st = (findingsForm.scan_type || '').toLowerCase()
                        if (st.includes('ct')) return '🧠 CT Scan'
                        if (st.includes('mri')) return '🧲 MRI'
                        if (st.includes('ultrasound') || st.includes('echo')) return '📡 Ultrasound'
                        return '🩻 X-Ray'
                      })()}
                      {findingsForm.body_part ? ` (${findingsForm.body_part})` : ''}
                    </span>
                    {(findingsForm.urgency && findingsForm.urgency !== 'Normal') && (
                      <span className="px-2 sm:px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-black text-[9.5px] sm:text-[10px] uppercase animate-pulse">
                        ⚡ {findingsForm.urgency}
                      </span>
                    )}
                  </div>

                  {/* Info grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 font-medium block text-[9.5px] sm:text-[10px] uppercase mb-0.5">Patient</span>
                      <span className="font-bold text-slate-800 text-xs sm:text-sm">{selectedScan.patient_name || selectedScan.patientName}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium block text-[9.5px] sm:text-[10px] uppercase mb-0.5">Patient ID</span>
                      <span className="font-mono font-bold text-[#0052CC]">#{selectedScan.patient_id || selectedScan.patientId}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium block text-[9.5px] sm:text-[10px] uppercase mb-0.5">Ordering Doctor</span>
                      <span className="font-bold text-slate-800">{selectedScan.doctor_name || selectedScan.doctorName || 'Attending Doctor'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium block text-[9.5px] sm:text-[10px] uppercase mb-0.5">Order Date</span>
                      <span className="font-bold text-slate-800">{selectedScan.requested_date || new Date().toLocaleDateString()}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium block text-[9.5px] sm:text-[10px] uppercase mb-0.5">Payment</span>
                      {(selectedScan.payment_status === 'PAID' || selectedScan.payment_status === 'Paid') ? (
                        <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 inline-block text-[10px]">✓ Paid</span>
                      ) : (
                        <span className="font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 inline-block text-[10px]">⏳ Unpaid</span>
                      )}
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium block text-[9.5px] sm:text-[10px] uppercase mb-0.5">Priority</span>
                      <span className="font-bold text-slate-800">{findingsForm.urgency || 'Normal'}</span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-400 font-medium block text-[9.5px] sm:text-[10px] uppercase mb-0.5">Requested Body Part</span>
                      <span className="font-bold text-slate-800">{findingsForm.body_part || 'Not specified'}</span>
                    </div>
                  </div>

                  {/* Doctor Clinical Notes */}
                  {findingsForm.clinical_reason && (
                    <div>
                      <span className="text-[10px] font-extrabold uppercase text-slate-500 mb-1 block">Doctor Clinical Notes / Indication</span>
                      <p className="text-xs text-slate-700 bg-white border border-slate-200 rounded-xl px-3 py-2 leading-relaxed">
                        {findingsForm.clinical_reason}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* ── SECTION 1: IMAGE ATTACHMENT ───────────────────────────── */}
              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <div className="flex items-center justify-between px-3.5 sm:px-4 py-2 sm:py-2.5 bg-sky-50 border-b border-slate-200">
                  <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-sky-700 flex items-center gap-1.5">
                    <span>📎</span> Upload Radiology Image
                  </span>
                  <span className="text-[10px] text-slate-400 font-semibold">{uploadedImages.length} attached</span>
                </div>

                <div className="p-3 sm:p-4 space-y-2.5 sm:space-y-3">
                  {/* Hidden inputs */}
                  <input ref={radFileInputRef} type="file" multiple accept="image/png,image/jpeg,image/jpg,image/webp,.dcm,.dicom,application/pdf" onChange={handleFileUpload} className="hidden" />
                  <input ref={radCameraInputRef} type="file" accept="image/*" capture="environment" onChange={handleFileUpload} className="hidden" />

                  {/* Single button + dropdown */}
                  <div className="relative inline-block">
                    <button
                      type="button"
                      onClick={() => setShowRadUploadMenu(prev => !prev)}
                      className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-[#0052CC] hover:bg-[#0047AB] text-white font-bold text-xs shadow-xs cursor-pointer transition-all active:scale-[0.98]"
                    >
                      <span>📎</span>
                      <span>Upload Radiology Image</span>
                      <span className="text-[10px] opacity-70">▼</span>
                    </button>

                    {showRadUploadMenu && (
                      <div className="absolute left-0 mt-1.5 w-48 bg-white border border-slate-200 rounded-2xl shadow-xl z-30 py-1 text-xs overflow-hidden">
                        <button
                          type="button"
                          onClick={() => { setShowRadUploadMenu(false); radFileInputRef.current?.click() }}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-sky-50 flex items-center gap-2.5 text-slate-800 font-semibold cursor-pointer transition-colors"
                        >
                          <span className="w-7 h-7 rounded-lg bg-sky-100 text-[#0052CC] flex items-center justify-center text-sm">📁</span>
                          <div>
                            <div className="font-bold text-slate-900">Choose File</div>
                            <div className="text-[10px] text-slate-400">Upload from device</div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={openCamera}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-emerald-50 flex items-center gap-2.5 text-slate-800 font-semibold cursor-pointer transition-colors"
                        >
                          <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center text-sm">📷</span>
                          <div>
                            <div className="font-bold text-slate-900">Camera Capture</div>
                            <div className="text-[10px] text-slate-400">Take photo directly</div>
                          </div>
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-400 font-medium">
                    X-Ray · CT · MRI · Ultrasound · PDF · JPEG · PNG — multiple images allowed
                  </p>

                  {/* Thumbnail grid */}
                  {uploadedImages.length > 0 && (
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 pt-1">
                      {uploadedImages.map((img, idx) => {
                        const isDicom = img.type.includes('dicom') || img.name.toLowerCase().endsWith('.dcm')
                        const isPdf = img.type.includes('pdf') || img.name.toLowerCase().endsWith('.pdf')
                        return (
                          <div key={idx} className="relative group rounded-xl border border-slate-200 bg-slate-50 p-1.5 hover:border-[#0052CC] transition-all">
                            <div className="w-full h-16 sm:h-20 rounded-lg bg-slate-100 flex items-center justify-center overflow-hidden">
                              {isDicom ? (
                                <div className="text-center"><div className="text-xl sm:text-2xl">🩻</div><div className="text-[9px] font-black text-sky-700 mt-0.5">DICOM</div></div>
                              ) : isPdf ? (
                                <div className="text-center"><div className="text-xl sm:text-2xl">📄</div><div className="text-[9px] font-black text-rose-700 mt-0.5">PDF</div></div>
                              ) : (
                                <img src={img.url} alt={img.name} className="w-full h-full object-cover cursor-pointer" onClick={() => setSelectedImagePreview(img.url)} />
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveImage(idx)}
                              className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                              title="Remove"
                            >✕</button>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {uploadedImages.length === 0 && (
                    <div className="text-center py-3 sm:py-4 text-slate-400 text-[11px] italic border border-dashed border-slate-300 rounded-xl bg-slate-50">
                      No images attached yet. Click the button above to upload.
                    </div>
                  )}
                </div>
              </div>

              {/* ── SECTION 2: RADIOLOGY FINDINGS / NOTES ────────────────── */}
              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-3.5 sm:px-4 py-2 sm:py-2.5 bg-emerald-50 border-b border-slate-200">
                  <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">Radiology Findings / Notes</span>
                </div>
                <div className="p-3 sm:p-4">
                  <textarea
                    rows={4}
                    required
                    value={findingsForm.findings}
                    onChange={e => setFindingsForm({ ...findingsForm, findings: e.target.value })}
                    placeholder="Describe the imaging findings and interpretation..."
                    className="w-full px-3.5 py-2.5 sm:py-3 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:ring-2 focus:ring-[#0052CC] focus:bg-white focus:outline-none leading-relaxed resize-none"
                  />
                </div>
              </div>

              {/* ── ACTION BUTTONS ────────────────────────────────────────── */}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-slate-200 shrink-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowFindingsModal(false)}
                    className="w-full sm:w-auto px-4 sm:px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 cursor-pointer transition-colors text-center"
                  >
                    Cancel
                  </button>
                  {(selectedScan.status === 'Completed' || selectedScan.status === 'Done' || selectedScan.status === 'Finalized' || selectedScan.status === 'Prescribed' || selectedScan.findings || selectedScan.impression) && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowFindingsModal(false)
                        openPrintModal(selectedScan)
                      }}
                      className="w-full sm:w-auto px-3.5 sm:px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold border border-slate-300 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-all"
                      title="Print Formal Diagnostic Report"
                    >
                      <span>🖨</span>
                      <span>Print Document / Report</span>
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full sm:w-auto px-5 sm:px-6 py-2.5 rounded-xl bg-[#0052CC] hover:bg-[#0047AB] text-white text-xs font-bold shadow-md shadow-sky-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <span>🚀</span>
                  <span>{saving ? 'Transmitting...' : 'Finalize & Transmit Report'}</span>
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* ── IN-BROWSER CAMERA CAPTURE MODAL ── */}
      {showCameraModal && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl w-[94vw] sm:w-full max-w-md overflow-hidden my-auto">
            {/* Header */}
            <div className="flex items-center justify-between px-4 sm:px-5 py-3 sm:py-3.5 bg-slate-900 text-white">
              <span className="font-bold text-xs sm:text-sm flex items-center gap-2">📷 Camera Capture</span>
              <button type="button" onClick={closeCamera} className="p-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white cursor-pointer">✕</button>
            </div>

            {/* Video / Preview */}
            <div className="relative bg-black aspect-video">
              {capturedPhoto ? (
                <img src={capturedPhoto} alt="Captured" className="w-full h-full object-contain" />
              ) : (
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              )}
              <canvas ref={canvasRef} className="hidden" />
            </div>

            {/* Controls */}
            <div className="p-3.5 sm:p-4 flex items-center justify-center gap-3">
              {capturedPhoto ? (
                <>
                  <button
                    type="button"
                    onClick={() => setCapturedPhoto(null)}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 cursor-pointer"
                  >
                    🔄 Retake
                  </button>
                  <button
                    type="button"
                    onClick={saveCapturedPhoto}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-sm"
                  >
                    ✓ Use This Photo
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={capturePhoto}
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white border-4 border-slate-300 hover:border-[#0052CC] shadow-lg flex items-center justify-center cursor-pointer transition-all active:scale-95"
                  title="Capture photo"
                >
                  <span className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-[#0052CC] block" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= PRINT OFFICIAL RADIOLOGY REPORT MODAL ================= */}
      {showPrintModal && selectedScan && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
          <div className="bg-white w-[94vw] sm:w-full max-w-2xl rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden p-4 sm:p-8 space-y-4 sm:space-y-6 max-h-[92vh] overflow-y-auto my-auto custom-scrollbar">
            
            {/* Hospital Printable Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 sm:pb-4 border-b-2 border-slate-900">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-white border border-slate-200 p-1 flex items-center justify-center shrink-0">
                  <img src="/naafic-logo.png" alt="NAAFIC SPECIALIST HOSPITAL" className="w-full h-full object-contain" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg lg:text-xl font-black text-slate-900 tracking-tight">NAAFIC SPECIALIST HOSPITAL</h2>
                  <p className="text-[10px] sm:text-xs text-slate-500 font-bold">DEPARTMENT OF RADIOLOGY &amp; CLINICAL IMAGING</p>
                </div>
              </div>
              <div className="text-left sm:text-right">
                <div className="text-xs font-mono font-bold text-[#0052CC]">REPORT #{selectedScan.request_id || `RAD-${selectedScan.id}`}</div>
                <div className="text-[11px] text-slate-400">{selectedScan.requested_date || new Date().toLocaleDateString()}</div>
              </div>
            </div>

            {/* Patient Header Box */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 p-3 sm:p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs">
              <div>
                <span className="text-slate-400 font-semibold block text-[10px] uppercase">PATIENT NAME:</span>
                <span className="font-bold text-slate-900 text-xs sm:text-sm">{selectedScan.patient_name || selectedScan.patientName}</span>
              </div>
              <div>
                <span className="text-slate-400 font-semibold block text-[10px] uppercase">PATIENT ID:</span>
                <span className="font-bold text-slate-900">#{selectedScan.patient_id || selectedScan.patientId}</span>
              </div>
              <div>
                <span className="text-slate-400 font-semibold block text-[10px] uppercase">EXAMINATION:</span>
                <span className="font-bold text-[#0052CC]">{selectedScan.scan_type || selectedScan.scanType}</span>
              </div>
              <div>
                <span className="text-slate-400 font-semibold block text-[10px] uppercase">REFERRING DOCTOR:</span>
                <span className="font-bold text-slate-900">{selectedScan.doctor_name || selectedScan.doctorName || 'Attending Doctor'}</span>
              </div>
            </div>

            {/* Findings Content */}
            <div className="space-y-3 text-xs text-slate-800 leading-relaxed">
              <div>
                <h4 className="font-black uppercase tracking-wider text-slate-900 text-[10px] sm:text-[11px] mb-1">CLINICAL FINDINGS:</h4>
                <p className="bg-slate-50/70 p-3 rounded-xl border border-slate-200">{selectedScan.findings || 'No abnormal consolidation, effusion, or fracture identified.'}</p>
              </div>

              <div>
                <h4 className="font-black uppercase tracking-wider text-slate-900 text-[10px] sm:text-[11px] mb-1">IMPRESSION / CONCLUSION:</h4>
                <p className="bg-sky-50/70 p-3 rounded-xl border border-sky-200 font-bold text-slate-900">{selectedScan.impression || 'Normal study without acute abnormality.'}</p>
              </div>

              {selectedScan.recommendations && (
                <div>
                  <h4 className="font-black uppercase tracking-wider text-slate-900 text-[10px] sm:text-[11px] mb-1">RECOMMENDATIONS:</h4>
                  <p className="text-slate-600">{selectedScan.recommendations}</p>
                </div>
              )}
            </div>

            {/* Radiologist Digital Signature */}
            <div className="pt-3 sm:pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-[10px] text-slate-400 uppercase font-bold">Electronically Signed By:</div>
                <div className="text-xs font-black text-slate-900">{selectedScan.performed_by || selectedScan.performedBy || techName}</div>
                <div className="text-[10px] text-slate-400">Consultant Radiologist</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const refId = selectedScan.request_id || `RAD-${selectedScan.id}`
                    const scanTitle = selectedScan.scan_type || selectedScan.scanType || 'Diagnostic Imaging'
                    const bodyPart = selectedScan.body_part || selectedScan.bodyPart || 'Unspecified'
                    const reason = selectedScan.clinical_reason || selectedScan.clinicalReason || 'Diagnostic evaluation'
                    const findingsText = selectedScan.findings || 'No abnormal consolidation, effusion, or fracture identified.'
                    const impressionText = selectedScan.impression || 'Normal study without acute abnormality.'
                    const recText = selectedScan.recommendations || ''
                    executeUniversalPrint({
                      title: 'Official Radiology & Imaging Report',
                      documentType: 'RADIOLOGY',
                      referenceNo: refId,
                      patientName: selectedScan.patient_name || selectedScan.patientName || 'Patient',
                      patientId: String(selectedScan.patient_id || selectedScan.patientId || 'N/A'),
                      doctorName: selectedScan.doctor_name || selectedScan.doctorName || 'Attending Physician',
                      department: 'Radiology & Clinical Imaging',
                      date: selectedScan.requested_date || new Date().toLocaleDateString(),
                      printedBy: selectedScan.performed_by || selectedScan.performedBy || techName,
                      contentHtml: `
                        <div class="print-card">
                          <div class="print-card-title">Examination Details</div>
                          <table class="print-table">
                            <tbody>
                              <tr><td style="width:28%;font-weight:700;">Examination / Modality</td><td><strong>${scanTitle}</strong></td></tr>
                              <tr><td style="font-weight:700;">Anatomical Region</td><td>${bodyPart}</td></tr>
                              <tr><td style="font-weight:700;">Clinical Indication</td><td>${reason}</td></tr>
                              <tr><td style="font-weight:700;">Reporting Radiologist</td><td>${selectedScan.performed_by || selectedScan.performedBy || techName}</td></tr>
                            </tbody>
                          </table>
                        </div>
                        <div class="print-card">
                          <div class="print-card-title">Clinical Findings</div>
                          <p style="font-size:10pt;color:#1e293b;line-height:1.6;white-space:pre-line;">${findingsText}</p>
                        </div>
                        <div class="print-card" style="border-left:4px solid #0284c7;background:#f0f9ff;">
                          <div class="print-card-title" style="color:#0369a1;">Radiologist Impression / Conclusion</div>
                          <p style="font-size:10.5pt;font-weight:800;color:#0f172a;line-height:1.5;white-space:pre-line;">${impressionText}</p>
                        </div>
                        ${recText ? `<div class="print-card"><div class="print-card-title">Clinical Recommendations</div><p style="font-size:9.5pt;color:#334155;line-height:1.5;">${recText}</p></div>` : ''}
                      `,
                    })
                  }}
                  className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#0F2D59] hover:bg-[#0A1F3D] text-white font-bold text-xs shadow-md cursor-pointer text-center"
                >
                  🖨 Print Document
                </button>
                <button 
                  onClick={() => setShowPrintModal(false)}
                  className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer text-center"
                >
                  Close
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* ================= EDIT PROFILE MODAL ================= */}
      {showProfileModal && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white w-[94vw] sm:w-full max-w-md rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 p-4 sm:p-6 space-y-4 animate-in fade-in zoom-in-95 my-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm sm:text-base font-bold text-slate-900">Edit Radiologist Profile</h3>
              <button onClick={() => setShowProfileModal(false)} className="text-slate-400 hover:text-slate-700 font-bold">✕</button>
            </div>

            {profileSuccessMsg && (
              <div className="p-3 bg-emerald-50 text-emerald-700 rounded-xl text-xs font-bold border border-emerald-200">
                {profileSuccessMsg}
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Full Name</label>
                <input 
                  type="text" 
                  required
                  value={profileForm.full_name} 
                  onKeyDown={blockNumberKeyDown}
                  onChange={e => setProfileForm({ ...profileForm, full_name: sanitizeNameInput(e.target.value) })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#0052CC]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Phone</label>
                <input 
                  type="tel" 
                  inputMode="tel"
                  placeholder="+252 61 XXX XXXX"
                  value={profileForm.phone} 
                  onKeyDown={blockLetterKeyDown}
                  onChange={e => setProfileForm({ ...profileForm, phone: sanitizePhoneInput(e.target.value) })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#0052CC]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">New Password</label>
                <input 
                  type="password" 
                  minLength={6}
                  placeholder="Leave blank to keep current (min 6 chars)"
                  value={profileForm.password} 
                  onChange={e => setProfileForm({ ...profileForm, password: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#0052CC]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button 
                  type="button" 
                  onClick={() => setShowProfileModal(false)} 
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#0052CC] text-white font-bold text-xs shadow-md cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= DOCTOR RADIOLOGY REQUISITION & DIAGNOSTIC REPORT MODAL ================= */}
      {showRequestModal && selectedScan && (() => {
        let rawImp = selectedScan.impression || ''
        let conclusionStr = ''
        if (rawImp.includes('[Conclusion]:')) {
          const parts = rawImp.split('[Conclusion]:')
          rawImp = parts[0].trim()
          conclusionStr = parts[1].trim()
        }
        const hasResults = Boolean(selectedScan.status === 'Completed' || selectedScan.findings || selectedScan.impression)

        // Parse images if any
        let reqImages: Array<{ name: string; url: string }> = []
        const existingUrl = selectedScan.attachment_url || selectedScan.attachmentUrl
        if (existingUrl) {
          try {
            if (existingUrl.startsWith('[')) {
              const parsed = JSON.parse(existingUrl)
              if (Array.isArray(parsed)) {
                reqImages = parsed.map((item: any, idx: number) => {
                  if (typeof item === 'string') return { name: `Scan Image #${idx + 1}`, url: item }
                  return { name: item.name || `Scan Image #${idx + 1}`, url: item.url }
                })
              }
            } else {
              reqImages = [{ name: 'Primary Scan Image', url: existingUrl }]
            }
          } catch(e) {}
        }

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
            <div className="bg-white w-[94vw] sm:w-full max-w-2xl rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 my-auto max-h-[92vh] flex flex-col">

              {/* Header */}
              <div className="bg-gradient-to-r from-[#0A1A33] via-[#0B2144] to-[#0A1E3D] text-white p-3.5 sm:p-5 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-white/20 flex items-center justify-center text-base sm:text-xl shrink-0">📋</div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-bold truncate">
                      {hasResults ? 'Radiology Study & Diagnostic Findings' : 'Doctor Radiology Requisition'}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-sky-100 truncate">
                      Request #{selectedScan.request_id || `RAD-${selectedScan.id}`} • Status: <strong>{selectedScan.status || 'Completed'}</strong>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRequestModal(false)}
                  className="p-1.5 sm:p-2 rounded-xl bg-white/20 hover:bg-white/30 text-white transition-colors cursor-pointer shrink-0 ml-2"
                >
                  ✕
                </button>
              </div>

              {/* Body (Scrollable) */}
              <div className="p-3.5 sm:p-6 space-y-3 sm:space-y-4 overflow-y-auto flex-1 text-xs custom-scrollbar">

                {/* Patient Banner */}
                <div className="flex items-center justify-between p-3 sm:p-4 bg-slate-50 rounded-2xl border border-slate-200 gap-2 flex-wrap">
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#0052CC] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center shrink-0">
                      {(selectedScan.patient_name || selectedScan.patientName || 'PT').trim().split(' ').slice(0, 2).map((w: string) => w[0]).join('').toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 text-xs sm:text-sm truncate">{selectedScan.patient_name || selectedScan.patientName}</p>
                      <p className="font-mono text-[10px] sm:text-[11px] text-[#0052CC] mt-0.5">ID: #{selectedScan.patient_id || selectedScan.patientId || 'P-0001'}</p>
                    </div>
                  </div>
                  {hasResults && (
                    <span className="px-2.5 sm:px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold text-[11px] sm:text-xs flex items-center gap-1.5 shadow-2xs shrink-0">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      <span>Finalized Report Ready</span>
                    </span>
                  )}
                </div>

                {/* ── PART 1: STUDY REQUISITION DETAILS ── */}
                <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4 space-y-2.5 sm:space-y-3 shadow-2xs">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                      <span>📄</span>
                      <span>1. Study Requisition / Order Details</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-semibold">Doctor Order</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                    <div className="p-2.5 sm:p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[9.5px] sm:text-[10px] font-bold text-slate-400 uppercase block mb-0.5">Referring Physician</span>
                      <p className="font-bold text-slate-900 text-xs">🩺 {selectedScan.doctor_name || selectedScan.doctorName || 'Attending Doctor'}</p>
                    </div>
                    <div className="p-2.5 sm:p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[9.5px] sm:text-[10px] font-bold text-slate-400 uppercase block mb-0.5">Request Date</span>
                      <p className="font-bold text-slate-900 text-xs">📅 {selectedScan.requested_date || 'N/A'}</p>
                    </div>
                  </div>

                  <div className="p-3 sm:p-3.5 bg-sky-50/80 rounded-xl border border-sky-200">
                    <span className="text-[10px] font-black text-sky-700 uppercase block mb-1">Requested Study &amp; Target Area</span>
                    <p className="font-extrabold text-slate-900 text-xs sm:text-sm">🩻 {cleanScanType(selectedScan.scan_type || selectedScan.scanType || 'X-Ray')}</p>
                    <p className="text-xs text-slate-600 font-medium mt-0.5">
                      Body Part / Modality: <strong>{selectedScan.body_part || selectedScan.bodyPart || 'Not specified'}</strong>
                    </p>
                  </div>

                  {(selectedScan.clinical_reason || selectedScan.clinicalReason || selectedScan.notes) && (
                    <div className="p-3 sm:p-3.5 bg-amber-50/70 rounded-xl border border-amber-200">
                      <span className="text-[10px] font-black text-amber-800 uppercase block mb-1">Doctor Clinical Indication / Notes</span>
                      <p className="text-xs text-slate-800 leading-relaxed font-medium">
                        {selectedScan.clinical_reason || selectedScan.clinicalReason || selectedScan.notes}
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                    <div className="p-2.5 sm:p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[9.5px] sm:text-[10px] font-bold text-slate-400 uppercase block mb-0.5">Urgency</span>
                      {(selectedScan.urgency || '').toUpperCase() === 'STAT' || (selectedScan.urgency || '').toUpperCase() === 'URGENT' ? (
                        <span className="px-2 sm:px-2.5 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-black bg-rose-50 text-rose-700 border border-rose-200 inline-flex items-center gap-1">
                          🚨 {selectedScan.urgency || 'STAT'}
                        </span>
                      ) : (
                        <span className="px-2 sm:px-2.5 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 inline-flex items-center gap-1">
                          📋 {selectedScan.urgency || 'Routine'}
                        </span>
                      )}
                    </div>
                    <div className="p-2.5 sm:p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[9.5px] sm:text-[10px] font-bold text-slate-400 uppercase block mb-0.5">Payment Status</span>
                      {selectedScan.payment_status === 'PAID' || selectedScan.payment_status === 'Paid' ? (
                        <span className="px-2 sm:px-2.5 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                          ✓ Approved
                        </span>
                      ) : (
                        <span className="px-2 sm:px-2.5 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 inline-flex items-center gap-1">
                          ⏳ Awaiting Approval
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* ── PART 2: DIAGNOSTIC REPORT RESULT & FINDINGS (when completed) ── */}
                {hasResults && (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3 sm:p-4 space-y-3 sm:space-y-3.5 shadow-2xs">
                    <div className="flex items-center justify-between border-b border-emerald-200/80 pb-2">
                      <span className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                        <span>🔬</span>
                        <span>2. Diagnostic Result &amp; Findings</span>
                      </span>
                      {conclusionStr ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[9.5px] sm:text-[10px] font-black">
                          ✓ {conclusionStr}
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[9.5px] sm:text-[10px] font-black">
                          ✓ Completed Report
                        </span>
                      )}
                    </div>

                    {/* Clinical Findings */}
                    <div>
                      <span className="text-[10px] font-extrabold uppercase text-slate-500 mb-1 block">Clinical Findings / Notes:</span>
                      <p className="text-xs text-slate-900 bg-white border border-emerald-200 rounded-xl px-3 sm:px-3.5 py-2 sm:py-2.5 leading-relaxed font-medium whitespace-pre-wrap">
                        {selectedScan.findings || 'Normal study without acute pathology.'}
                      </p>
                    </div>

                    {/* Impression */}
                    {rawImp && (
                      <div>
                        <span className="text-[10px] font-extrabold uppercase text-slate-500 mb-1 block">Diagnostic Impression:</span>
                        <p className="text-xs text-sky-950 bg-sky-50/70 border border-sky-200 rounded-xl px-3 sm:px-3.5 py-2 sm:py-2.5 leading-relaxed font-bold whitespace-pre-wrap">
                          {rawImp}
                        </p>
                      </div>
                    )}

                    {/* Attached Images */}
                    {reqImages.length > 0 && (
                      <div>
                        <span className="text-[10px] font-extrabold uppercase text-slate-500 mb-1.5 block">
                          Attached Imaging Series ({reqImages.length} Image{reqImages.length > 1 ? 's' : ''}):
                        </span>
                        <div className="flex gap-2 overflow-x-auto py-1">
                          {reqImages.map((img, idx) => (
                            <div key={idx} className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border border-slate-200 bg-white p-1 overflow-hidden shrink-0 shadow-2xs">
                              <img src={img.url} alt={img.name} className="w-full h-full object-cover rounded-lg" />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Radiologist Sign-Off */}
                    <div className="pt-2 border-t border-emerald-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[10px] sm:text-[11px] text-emerald-900">
                      <span className="font-semibold">
                        Signed-off by: <strong>{selectedScan.performed_by || selectedScan.performedBy || techName}</strong>
                      </span>
                      <span className="font-bold text-emerald-700 flex items-center gap-1">
                        <span>✓</span>
                        <span>Digital Radiologist Signature Verified</span>
                      </span>
                    </div>
                  </div>
                )}

              </div>

              {/* Footer */}
              <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-50/50 shrink-0">
                <div>
                  {hasResults && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowRequestModal(false)
                        openPrintModal(selectedScan)
                      }}
                      className="w-full sm:w-auto px-4 py-2 sm:py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold border border-slate-300 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-all"
                      title="Print Formal Diagnostic Report"
                    >
                      <span>🖨</span>
                      <span>Print Document / Report</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {(selectedScan.payment_status === 'PAID' || selectedScan.payment_status === 'Paid') && selectedScan.status !== 'Completed' && (
                    <button
                      type="button"
                      onClick={() => { setShowRequestModal(false); openFindingsModal(selectedScan) }}
                      className="w-full sm:w-auto px-5 py-2 sm:py-2.5 rounded-xl bg-[#0052CC] hover:bg-[#0047AB] text-white font-bold text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
                    >
                      <span>🔬</span>
                      <span>Capture &amp; Report Scan</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowRequestModal(false)}
                    className="w-full sm:w-auto px-5 py-2 sm:py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer text-center"
                  >
                    Close
                  </button>
                </div>
              </div>

            </div>
          </div>
        )
      })()}

    </div>
    </PortalPrivacyGuard>
  )
}
