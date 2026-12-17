export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { isAdminRole } from '@/lib/userIsolation'

export interface HospitalAlertItem {
  id: string
  category: 'MEDICINE_EXPIRED' | 'MEDICINE_LOW_STOCK' | 'PATIENT_CRITICAL' | 'LAB_URGENT' | 'MESSAGE_URGENT' | 'BILLING_DEBT' | 'SYSTEM'
  categoryLabel: string
  title: string
  description: string
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'INFO'
  badgeColor: string
  entityId?: string | number | null
  patientId?: string | null
  patientName?: string | null
  medicineName?: string | null
  batchNumber?: string | null
  wardBed?: string | null
  amount?: number | null
  actionUrl: string
  actionLabel: string
  createdAt: string
  meta?: Record<string, any>
}

export async function GET(req: NextRequest) {
  try {
    const actor = await getCurrentUser(req)
    if (!actor) {
      return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
    }
    if (!isAdminRole(actor)) {
      return NextResponse.json({ detail: 'Forbidden: Admin access required' }, { status: 403 })
    }
    const { searchParams } = new URL(req.url)
    const categoryFilter = searchParams.get('category') || 'ALL'
    const priorityFilter = searchParams.get('priority') || 'ALL'
    const searchQuery = (searchParams.get('search') || '').toLowerCase().trim()

    const alerts: HospitalAlertItem[] = []
    const now = new Date()
    const todayStr = now.toISOString().split('T')[0]
    
    // 60 days from now for expiring soon medicines
    const in60Days = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000)
    const in60DaysStr = in60Days.toISOString().split('T')[0]

    // 1. QUERY MEDICINES (Low Stock & Expired / Expiring Soon)
    try {
      const medicines = await prisma.medicine.findMany({
        take: 300,
        orderBy: { quantity: 'asc' }
      })

      for (const med of medicines) {
        // A) Out of Stock & Low Stock
        if (med.quantity === 0) {
          alerts.push({
            id: `med-out-${med.id}`,
            category: 'MEDICINE_LOW_STOCK',
            categoryLabel: 'Out of Stock (0 Units)',
            title: `Out of Stock: ${med.name}`,
            description: `This medicine is completely out of stock (0 units). Reorder threshold is ${med.min_threshold} units. Immediate procurement required.`,
            priority: 'CRITICAL',
            badgeColor: 'rose',
            medicineName: med.name,
            batchNumber: med.batch_no,
            actionUrl: `/admin/pharmacy?search=${encodeURIComponent(med.name)}`,
            actionLabel: 'Order Medicine (Pharmacy)',
            createdAt: med.updated_at.toISOString(),
            meta: { stock: 0, minThreshold: med.min_threshold, category: med.category, supplier: med.supplier }
          })
        } else if (med.quantity <= med.min_threshold) {
          alerts.push({
            id: `med-low-${med.id}`,
            category: 'MEDICINE_LOW_STOCK',
            categoryLabel: 'Low Stock Alert',
            title: `Low Stock Alert: ${med.name} (${med.quantity} remaining)`,
            description: `Current inventory has only ${med.quantity} units remaining (Minimum threshold required: ${med.min_threshold} units).`,
            priority: med.quantity <= 5 ? 'CRITICAL' : 'HIGH',
            badgeColor: 'amber',
            medicineName: med.name,
            batchNumber: med.batch_no,
            actionUrl: `/admin/pharmacy?search=${encodeURIComponent(med.name)}`,
            actionLabel: 'View Pharmacy Stock',
            createdAt: med.updated_at.toISOString(),
            meta: { stock: med.quantity, minThreshold: med.min_threshold, category: med.category, supplier: med.supplier }
          })
        }

        // B) Expired & Expiring Soon
        if (med.expiry_date) {
          const expDate = med.expiry_date.trim()
          if (expDate <= todayStr) {
            alerts.push({
              id: `med-exp-${med.id}`,
              category: 'MEDICINE_EXPIRED',
              categoryLabel: 'Expired Medication',
              title: `EXPIRED MEDICINE: ${med.name}`,
              description: `This batch expired on ${expDate}. Remove from active dispensary inventory immediately to ensure patient safety.`,
              priority: 'CRITICAL',
              badgeColor: 'rose',
              medicineName: med.name,
              batchNumber: med.batch_no,
              actionUrl: `/admin/pharmacy?search=${encodeURIComponent(med.name)}`,
              actionLabel: 'Dispose / Quarantine',
              createdAt: med.created_at.toISOString(),
              meta: { expiryDate: expDate, stock: med.quantity, batch: med.batch_no }
            })
          } else if (expDate <= in60DaysStr) {
            alerts.push({
              id: `med-expsoon-${med.id}`,
              category: 'MEDICINE_EXPIRED',
              categoryLabel: 'Expiring Soon (Within 60 Days)',
              title: `Expiring Soon: ${med.name} (${expDate})`,
              description: `This medicine will expire on ${expDate} (less than 60 days remaining). Inventory quantity: ${med.quantity} units.`,
              priority: 'HIGH',
              badgeColor: 'amber',
              medicineName: med.name,
              batchNumber: med.batch_no,
              actionUrl: `/admin/pharmacy?search=${encodeURIComponent(med.name)}`,
              actionLabel: 'Manage Inventory',
              createdAt: med.created_at.toISOString(),
              meta: { expiryDate: expDate, stock: med.quantity, batch: med.batch_no }
            })
          }
        }
      }
    } catch (e) {
      console.warn('Alerts: Error reading medicines', e)
    }

    // 2. QUERY INPATIENT ADMISSIONS & VITAL SIGNS (Critical / ICU Patients)
    try {
      const activeAdmissions = await prisma.admission.findMany({
        where: { status: 'ADMITTED' },
        take: 100,
        orderBy: { created_at: 'desc' }
      })

      for (const adm of activeAdmissions) {
        const isIcu = (adm.ward_name || '').toUpperCase().includes('ICU') || 
                      (adm.room_no || '').toUpperCase().includes('ICU') ||
                      (adm.diagnosis || '').toLowerCase().includes('critical') ||
                      (adm.diagnosis || '').toLowerCase().includes('emergency') ||
                      (adm.diagnosis || '').toLowerCase().includes('severe')

        if (isIcu) {
          alerts.push({
            id: `adm-crit-${adm.id}`,
            category: 'PATIENT_CRITICAL',
            categoryLabel: 'Critical Inpatient (ICU Care)',
            title: `Critical Patient: ${adm.patient_name} (${adm.patient_id})`,
            description: `Admitted in ${adm.ward_name}, Bed ${adm.bed_no}. Diagnosis: ${adm.diagnosis || 'Intensive Care Observation'}. Attending Physician: ${adm.attending_doctor}.`,
            priority: 'CRITICAL',
            badgeColor: 'rose',
            patientId: adm.patient_id,
            patientName: adm.patient_name,
            wardBed: `${adm.ward_name} - ${adm.bed_no}`,
            actionUrl: `/admin/patients?type=INPATIENT&search=${encodeURIComponent(adm.patient_id)}`,
            actionLabel: 'View Patient Bed',
            createdAt: adm.created_at.toISOString(),
            meta: { ward: adm.ward_name, bed: adm.bed_no, doctor: adm.attending_doctor, diagnosis: adm.diagnosis }
          })
        }
      }

      // Query Abnormal Vital Signs
      const criticalVitals = await prisma.vitalSigns.findMany({
        where: {
          OR: [
            { status: 'CRITICAL' },
            { status: 'EMERGENCY' },
            { status: 'ABNORMAL' }
          ]
        },
        take: 30,
        orderBy: { created_at: 'desc' }
      })

      for (const v of criticalVitals) {
        alerts.push({
          id: `vital-crit-${v.id}`,
          category: 'PATIENT_CRITICAL',
          categoryLabel: 'Abnormal Vitals Alert',
          title: `Abnormal Vitals Alert: Patient ${v.patient_id}`,
          description: `SpO2: ${v.spo2 || 'N/A'}, BP: ${v.bp || 'N/A'}, Temp: ${v.temperature || 'N/A'}, Pulse: ${v.pulse || 'N/A'}. Clinical Status: ${v.status || 'Critical'}.`,
          priority: 'CRITICAL',
          badgeColor: 'rose',
          patientId: v.patient_id,
          actionUrl: `/admin/patients?search=${encodeURIComponent(v.patient_id)}`,
          actionLabel: 'Inspect Patient Vitals',
          createdAt: v.created_at.toISOString(),
          meta: { bp: v.bp, spo2: v.spo2, temp: v.temperature, pulse: v.pulse, notes: v.notes }
        })
      }
    } catch (e) {
      console.warn('Alerts: Error reading admissions/vitals', e)
    }

    // 3. QUERY URGENT LAB REQUESTS & RESULTS
    try {
      const urgentLabRequests = await prisma.labRequest.findMany({
        where: {
          OR: [
            { is_critical: true },
            { is_abnormal: true },
            { urgency: 'Urgent' },
            { urgency: 'Emergency' }
          ]
        },
        take: 50,
        orderBy: { created_at: 'desc' }
      })

      for (const lab of urgentLabRequests) {
        alerts.push({
          id: `lab-crit-${lab.id}`,
          category: 'LAB_URGENT',
          categoryLabel: 'Urgent Laboratory Diagnostic',
          title: `Urgent Lab: ${lab.test_names} (${lab.patient_name})`,
          description: `Diagnostic panel: ${lab.test_names}. Summary: ${lab.results_summary || 'Urgent specimen analysis pending'}. Prescribing Doctor: ${lab.doctor_name}.`,
          priority: lab.is_critical ? 'CRITICAL' : 'HIGH',
          badgeColor: lab.is_critical ? 'rose' : 'purple',
          patientId: lab.patient_id,
          patientName: lab.patient_name,
          actionUrl: `/admin/laboratory?search=${encodeURIComponent(lab.patient_id)}`,
          actionLabel: 'Open Lab Order',
          createdAt: lab.created_at.toISOString(),
          meta: { tests: lab.test_names, doctor: lab.doctor_name, status: lab.status }
        })
      }
    } catch (e) {
      console.warn('Alerts: Error reading lab requests', e)
    }

    // 4. QUERY URGENT CLINICAL CHAT MESSAGES
    try {
      const urgentMessages = await prisma.chatMessage.findMany({
        where: {
          is_urgent: true,
          deleted_for_everyone: false
        },
        take: 40,
        orderBy: { created_at: 'desc' }
      })

      for (const msg of urgentMessages) {
        alerts.push({
          id: `msg-urg-${msg.id}`,
          category: 'MESSAGE_URGENT',
          categoryLabel: 'Urgent Clinical Alert',
          title: `Urgent Clinical Broadcast: ${msg.sender_name} (${msg.sender_dept})`,
          description: msg.message || 'Urgent Clinical Emergency alert dispatched.',
          priority: 'CRITICAL',
          badgeColor: 'rose',
          patientName: msg.patient_name || null,
          actionUrl: `/admin/messages`,
          actionLabel: 'Open Messaging Thread',
          createdAt: msg.created_at.toISOString(),
          meta: { sender: msg.sender_name, dept: msg.sender_dept, patient: msg.patient_name }
        })
      }
    } catch (e) {
      console.warn('Alerts: Error reading urgent messages', e)
    }

    // 5. QUERY REAL ACTIVE SYSTEM NOTIFICATIONS (Never DISMISSED, never fake seed records)
    try {
      const FAKE_SEED_PIDS = new Set(['P-1002', 'P-1008', 'P-1015', 'P-1021', 'P-1033'])
      const rawNotifs = await prisma.notification.findMany({
        where: {
          recipient_role: { not: 'DISMISSED' }
        },
        take: 60,
        orderBy: { created_at: 'desc' }
      })
      const validPids = new Set(
        (await prisma.patient.findMany({ select: { patient_id: true } }).catch(() => [])).map(p => String(p.patient_id))
      )
      const seenNotifSig = new Set<string>()
      const systemNotifs = rawNotifs.filter(n => {
        const pid = (n.patient_id || '').trim()
        if (pid && FAKE_SEED_PIDS.has(pid)) return false
        if (pid && !pid.startsWith('CUST-') && validPids.size > 0 && !validPids.has(pid)) return false
        const sig = `${(n.title || '').replace(/^\?+\s*/, '').toLowerCase()}|${pid}|${(n.related_entity || '').toLowerCase()}|${n.related_entity_id || ''}`
        if (seenNotifSig.has(sig)) return false
        seenNotifSig.add(sig)
        return true
      })

      for (const n of systemNotifs) {
        const notifType = (n.type || '').toUpperCase()
        const entity = (n.related_entity || '').toUpperCase()
        const title = (n.title || '').toLowerCase()
        const message = (n.message || '').toLowerCase()
        let patientId = n.patient_id || ''

        // Try extracting patient ID from message/title if not explicitly set (e.g. NH-3557, NH-1002)
        if (!patientId) {
          const m = (n.message + ' ' + n.title).match(/NH-\d+/i)
          if (m) patientId = m[0].toUpperCase()
        }

        // Try extracting patient name if in quotes or parentheses or pattern
        let patientName: string | null = null
        const nameMatch = n.message.match(/([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})\s*\((NH-\d+)\)/)
        if (nameMatch) {
          patientName = nameMatch[1]
          if (!patientId) patientId = nameMatch[2]
        }

        let actionUrl = '/admin/dashboard'
        let actionLabel = 'View Record'
        let category: HospitalAlertItem['category'] = 'SYSTEM'
        let categoryLabel = 'Hospital System Event'
        let badgeColor = n.priority === 'CRITICAL' ? 'rose' : n.priority === 'HIGH' ? 'amber' : 'blue'

        // A) Laboratory orders and diagnostic results
        if (
          notifType.includes('LAB') ||
          entity.includes('LAB') ||
          title.includes('lab') ||
          message.includes('diagnostic') ||
          message.includes('troponin') ||
          message.includes('cbc') ||
          message.includes('blood count')
        ) {
          category = 'LAB_URGENT'
          categoryLabel = 'Laboratory Order'
          badgeColor = 'purple'
          actionUrl = patientId
            ? `/admin/laboratory?search=${encodeURIComponent(patientId)}`
            : '/admin/laboratory'
          actionLabel = 'View Lab Order'
        }
        // B) Inpatients, admissions, bedside vital signs
        else if (
          notifType.includes('VITAL') ||
          notifType.includes('INPATIENT') ||
          notifType.includes('ADMISSION') ||
          entity.includes('VITAL') ||
          entity.includes('ADMISSION') ||
          entity.includes('WARD') ||
          title.includes('vital') ||
          title.includes('bed') ||
          title.includes('ward') ||
          title.includes('admission') ||
          message.includes('vital') ||
          message.includes('bed') ||
          message.includes('ward') ||
          message.includes('admission')
        ) {
          category = 'PATIENT_CRITICAL'
          categoryLabel = 'Inpatient & Vitals'
          badgeColor = 'rose'
          const bedMatch = (n.message + ' ' + n.title).match(/Bed\s*\d+/i)
          const searchParam = patientId || (bedMatch ? bedMatch[0] : '')
          actionUrl = searchParam
            ? `/admin/nursing?search=${encodeURIComponent(searchParam)}`
            : '/admin/nursing'
          actionLabel = 'Inspect Patient & Vitals'
        }
        // C) Queue, waiting patients, check-ins, consultations
        else if (
          notifType.includes('QUEUE') ||
          entity.includes('QUEUE') ||
          title.includes('waiting') ||
          title.includes('check-in') ||
          title.includes('checked in') ||
          title.includes('consultation') ||
          title.includes('queue') ||
          message.includes('consultation') ||
          message.includes('checked in') ||
          message.includes('waiting')
        ) {
          categoryLabel = 'Consultation Queue'
          badgeColor = 'sky'
          actionUrl = patientId
            ? `/admin/patients?search=${encodeURIComponent(patientId)}`
            : '/admin/reception'
          actionLabel = 'View Patient File'
        }
        // D) Prescriptions & Pharmacy dispensary
        else if (
          notifType.includes('PHARM') ||
          notifType.includes('PRESCRIPTION') ||
          entity.includes('PRESCRIPTION') ||
          entity.includes('MEDICINE') ||
          title.includes('prescription') ||
          title.includes('pharmacy') ||
          title.includes('medicine') ||
          message.includes('prescription') ||
          message.includes('amoxicillin')
        ) {
          category = 'MEDICINE_LOW_STOCK'
          categoryLabel = 'Pharmacy Record'
          badgeColor = 'amber'
          actionUrl = patientId
            ? `/admin/pharmacy?search=${encodeURIComponent(patientId)}`
            : '/admin/pharmacy'
          actionLabel = 'Open Pharmacy Record'
        }
        // E) Patient Directory & Registration
        else if (
          notifType.includes('PATIENT') ||
          entity.includes('PATIENT') ||
          title.includes('registration') ||
          title.includes('patient')
        ) {
          categoryLabel = 'Patient Directory'
          badgeColor = 'blue'
          actionUrl = patientId
            ? `/admin/patients?search=${encodeURIComponent(patientId)}`
            : '/admin/patients'
          actionLabel = 'View Patient File'
        }
        // F) Billing, Payments, Debts
        else if (
          notifType.includes('BILLING') ||
          notifType.includes('PAYMENT') ||
          entity.includes('PAYMENT') ||
          entity.includes('DEBT') ||
          title.includes('payment') ||
          title.includes('billing') ||
          title.includes('debt') ||
          message.includes('payment') ||
          message.includes('billing') ||
          message.includes('debt')
        ) {
          categoryLabel = 'Billing & Payments'
          badgeColor = 'emerald'
          actionUrl = patientId
            ? `/admin/payments?search=${encodeURIComponent(patientId)}`
            : '/admin/payments'
          actionLabel = 'View Payment Record'
        }
        // G) Inventory & Assets
        else if (
          notifType.includes('INVENTORY') ||
          entity.includes('INVENTORY') ||
          title.includes('inventory') ||
          title.includes('asset') ||
          title.includes('depot') ||
          title.includes('stock')
        ) {
          categoryLabel = 'Central Depot'
          badgeColor = 'orange'
          actionUrl = '/admin/inventory'
          actionLabel = 'Open Central Depot'
        }
        // H) Radiology & Imaging
        else if (
          notifType.includes('RADIO') ||
          notifType.includes('XRAY') ||
          entity.includes('RADIO') ||
          title.includes('radiology') ||
          title.includes('x-ray') ||
          title.includes('ultrasound')
        ) {
          categoryLabel = 'Radiology Imaging'
          badgeColor = 'indigo'
          actionUrl = patientId
            ? `/admin/radiology?search=${encodeURIComponent(patientId)}`
            : '/admin/radiology'
          actionLabel = 'Open Radiology'
        }
        // I) System Backup & Settings
        else if (
          title.includes('backup') ||
          title.includes('setting') ||
          title.includes('system')
        ) {
          category = 'SYSTEM'
          categoryLabel = 'System Event'
          badgeColor = 'slate'
          actionUrl = '/admin/settings'
          actionLabel = 'View System Settings'
        }
        // J) Fallback with Patient ID
        else if (patientId) {
          actionUrl = `/admin/patients?search=${encodeURIComponent(patientId)}`
          actionLabel = 'View Patient File'
        }

        alerts.push({
          id: `notif-${n.id}`,
          category,
          categoryLabel,
          title: (n.title || '').replace(/^\?+\s*/, '').replace(/Dr\.\s+Dr\./gi, 'Dr.').trim(),
          description: (n.message || '').replace(/Dr\.\s+Dr\./gi, 'Dr.').trim(),
          priority: n.priority === 'CRITICAL' ? 'CRITICAL' : n.priority === 'HIGH' ? 'HIGH' : 'INFO',
          badgeColor,
          patientId: patientId || null,
          patientName: patientName || null,
          actionUrl,
          actionLabel,
          createdAt: n.created_at.toISOString()
        })
      }
    } catch (e) {
      console.warn('Alerts: Error reading system notifications', e)
    }

    // Sort by priority (CRITICAL -> HIGH -> MEDIUM -> INFO) then by date DESC
    const priorityWeight: Record<string, number> = {
      CRITICAL: 4,
      HIGH: 3,
      MEDIUM: 2,
      INFO: 1
    }

    alerts.sort((a, b) => {
      const pDiff = (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0)
      if (pDiff !== 0) return pDiff
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })

    // Calculate Summary Stats
    const stats = {
      totalAlerts: alerts.length,
      criticalCount: alerts.filter(a => a.priority === 'CRITICAL').length,
      highCount: alerts.filter(a => a.priority === 'HIGH').length,
      expiredDrugsCount: alerts.filter(a => a.category === 'MEDICINE_EXPIRED').length,
      lowStockDrugsCount: alerts.filter(a => a.category === 'MEDICINE_LOW_STOCK').length,
      criticalPatientsCount: alerts.filter(a => a.category === 'PATIENT_CRITICAL').length,
      urgentLabCount: alerts.filter(a => a.category === 'LAB_URGENT').length,
      urgentMessagesCount: alerts.filter(a => a.category === 'MESSAGE_URGENT').length
    }

    // Apply Filters
    let filteredAlerts = alerts

    if (categoryFilter !== 'ALL') {
      filteredAlerts = filteredAlerts.filter(a => a.category === categoryFilter)
    }

    if (priorityFilter !== 'ALL') {
      filteredAlerts = filteredAlerts.filter(a => a.priority === priorityFilter)
    }

    if (searchQuery) {
      filteredAlerts = filteredAlerts.filter(a => 
        a.title.toLowerCase().includes(searchQuery) ||
        a.description.toLowerCase().includes(searchQuery) ||
        (a.patientName && a.patientName.toLowerCase().includes(searchQuery)) ||
        (a.patientId && a.patientId.toLowerCase().includes(searchQuery)) ||
        (a.medicineName && a.medicineName.toLowerCase().includes(searchQuery))
      )
    }

    return NextResponse.json({
      success: true,
      stats,
      alerts: filteredAlerts
    })
  } catch (err: any) {
    console.error('Error fetching admin alerts:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
