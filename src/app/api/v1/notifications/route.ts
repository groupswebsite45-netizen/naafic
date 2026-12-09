export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { getReceptionistOwnedPatientIds, getDoctorOwnedPatientIds } from '@/lib/userIsolation'

// Helper function to map notification type/entity to direct target route based on user role
function resolveTargetRoute(notif: any, userRole: string): string {
  const role = (userRole || '').toUpperCase()
  const entity = (notif.related_entity || '').toUpperCase()
  const entityId = notif.related_entity_id || ''
  const patientId = notif.patient_id || ''
  const type = (notif.type || '').toUpperCase()

  // 1. Queue / Waiting Patients
  if (type === 'QUEUE' || entity === 'QUEUE' || entity === 'QUEUE_VISIT') {
    if (role.includes('ADMIN')) {
      return patientId ? `/admin/patients?search=${encodeURIComponent(patientId)}` : '/admin/reception'
    }
    if (role.includes('DOC')) {
      return patientId ? `/doctor/dashboard?menu=queue&patient_id=${encodeURIComponent(patientId)}` : '/doctor/dashboard?menu=queue'
    }
    if (role.includes('RECEPT')) {
      return '/reception/dashboard?tab=queue'
    }
    if (role.includes('NURSE')) {
      return patientId ? `/nurse/dashboard?tab=overview&patient_id=${encodeURIComponent(patientId)}` : '/nurse/dashboard?tab=overview'
    }
    return '/reception/dashboard?tab=queue'
  }

  // 2. Laboratory Orders & Results
  if (type === 'LAB' || type === 'LAB_RESULT' || entity === 'LAB' || entity === 'LAB_REQUEST') {
    if (role.includes('ADMIN')) {
      return patientId ? `/admin/laboratory?search=${encodeURIComponent(patientId)}` : '/admin/laboratory'
    }
    if (role.includes('DOC')) {
      return entityId ? `/doctor/dashboard?menu=results&lab_id=${encodeURIComponent(entityId)}` : '/doctor/dashboard?menu=results'
    }
    if (role.includes('LAB')) {
      return entityId ? `/lab/dashboard?tab=worklist&request_id=${encodeURIComponent(entityId)}` : '/lab/dashboard?tab=worklist'
    }
    if (role.includes('RECEPT')) {
      return '/reception/dashboard?tab=records'
    }
    if (role.includes('NURSE')) {
      return patientId ? `/nurse/dashboard?tab=overview&patient_id=${encodeURIComponent(patientId)}` : '/nurse/dashboard?tab=overview'
    }
    return '/lab/dashboard'
  }

  // 3. Radiology Scans & Imaging
  if (type === 'RADIOLOGY' || type === 'XRAY' || entity === 'RADIOLOGY' || entity === 'RADIOLOGY_REQUEST') {
    if (role.includes('ADMIN')) {
      return patientId ? `/admin/radiology?search=${encodeURIComponent(patientId)}` : '/admin/radiology'
    }
    if (role.includes('DOC')) {
      return entityId ? `/doctor/dashboard?menu=results&rad_id=${encodeURIComponent(entityId)}` : '/doctor/dashboard?menu=results'
    }
    if (role.includes('RADIO') || role.includes('XRAY')) {
      return entityId ? `/radiology/dashboard?tab=worklist&request_id=${encodeURIComponent(entityId)}` : '/radiology/dashboard?tab=worklist'
    }
    if (role.includes('RECEPT')) {
      return '/reception/dashboard?tab=records'
    }
    return '/radiology/dashboard'
  }

  // 4. Prescriptions & Pharmacy Orders / Debts
  if (type === 'PHARMACY' || type === 'PRESCRIPTION' || type === 'DEBT_REMINDER' || entity === 'PRESCRIPTION' || entity === 'PHARMACY_DEBT') {
    if (role.includes('ADMIN')) {
      return patientId ? `/admin/pharmacy?search=${encodeURIComponent(patientId)}` : '/admin/pharmacy'
    }
    if (role.includes('PHARMACIST')) {
      if (type === 'DEBT_REMINDER' || entity === 'PHARMACY_DEBT') {
        return '/pharmacy/dashboard?category=debts'
      }
      return entityId ? `/pharmacy/dashboard?category=prescriptions&prescription_id=${encodeURIComponent(entityId)}` : '/pharmacy/dashboard?category=prescriptions'
    }
    if (role.includes('DOC')) {
      return patientId ? `/doctor/dashboard?menu=prescriptions&patient_id=${encodeURIComponent(patientId)}` : '/doctor/dashboard?menu=prescriptions'
    }
    if (role.includes('NURSE')) {
      return patientId ? `/nurse/dashboard?tab=mar&patient_id=${encodeURIComponent(patientId)}` : '/nurse/dashboard?tab=mar'
    }
    if (role.includes('RECEPT')) {
      return '/reception/dashboard?tab=billing'
    }
    return '/pharmacy/dashboard'
  }

  // 5. Inpatients / Ward & Bed Admissions
  if (type === 'INPATIENT' || type === 'ADMISSION' || entity === 'ADMISSION' || entity === 'WARD') {
    if (role.includes('ADMIN')) {
      return patientId ? `/admin/patients?type=INPATIENT&search=${encodeURIComponent(patientId)}` : '/admin/nursing'
    }
    if (role.includes('NURSE')) {
      return patientId ? `/nurse/dashboard?tab=overview&patient_id=${encodeURIComponent(patientId)}` : '/nurse/dashboard?tab=overview'
    }
    if (role.includes('RECEPT')) {
      return entityId ? `/reception/dashboard?tab=inpatients&admission_id=${encodeURIComponent(entityId)}` : '/reception/dashboard?tab=inpatients'
    }
    if (role.includes('DOC')) {
      return patientId ? `/doctor/dashboard?menu=patients&patient_id=${encodeURIComponent(patientId)}` : '/doctor/dashboard?menu=patients'
    }
    return '/reception/dashboard?tab=inpatients'
  }

  // 6. Patient Registered / Directory
  if (type === 'PATIENT' || entity === 'PATIENT') {
    if (role.includes('ADMIN')) {
      return patientId ? `/admin/patients?search=${encodeURIComponent(patientId)}` : '/admin/patients'
    }
    if (role.includes('RECEPT')) {
      return patientId ? `/reception/dashboard?tab=patients&patient_id=${encodeURIComponent(patientId)}` : '/reception/dashboard?tab=patients'
    }
    if (role.includes('DOC')) {
      return patientId ? `/doctor/dashboard?menu=patients&patient_id=${encodeURIComponent(patientId)}` : '/doctor/dashboard?menu=patients'
    }
    return '/reception/dashboard?tab=patients'
  }

  // 7. Vitals / Critical Alerts
  if (type === 'VITALS' || type === 'ALERT' || entity === 'VITAL_SIGNS' || entity === 'INCIDENT') {
    if (role.includes('ADMIN')) {
      return patientId ? `/admin/nursing?search=${encodeURIComponent(patientId)}` : '/admin/nursing'
    }
    if (role.includes('NURSE')) {
      return patientId ? `/nurse/dashboard?tab=vitals&patient_id=${encodeURIComponent(patientId)}` : '/nurse/dashboard?tab=vitals'
    }
    if (role.includes('DOC')) {
      return patientId ? `/doctor/dashboard?menu=patients&patient_id=${encodeURIComponent(patientId)}` : '/doctor/dashboard?menu=patients'
    }
    return '/nurse/dashboard'
  }

  // 8. Inventory / Low Stock
  if (type === 'INVENTORY' || entity === 'INVENTORY' || entity === 'MEDICINE') {
    if (role.includes('ADMIN')) {
      return '/admin/inventory'
    }
    if (role.includes('PHARMACIST')) {
      return '/pharmacy/dashboard?category=inventory'
    }
    return '/pharmacy/dashboard?category=inventory'
  }

  // 9. Messaging
  if (type === 'MESSAGE' || entity === 'MESSAGE') {
    if (role.includes('ADMIN')) return '/admin/messages'
    if (role.includes('DOC')) return '/doctor/messages'
    if (role.includes('NURSE')) return '/nurse/dashboard?tab=messages'
    if (role.includes('PHARMACIST')) return '/pharmacy/messages'
    if (role.includes('LAB')) return '/lab/messages'
    if (role.includes('RADIO')) return '/radiology/messages'
    if (role.includes('RECEPT')) return '/reception/messages'
    return '/messages'
  }

  // Default fallback route based on role
  if (role.includes('DOC')) return '/doctor/dashboard'
  if (role.includes('RECEPT')) return '/reception/dashboard'
  if (role.includes('NURSE')) return '/nurse/dashboard'
  if (role.includes('LAB')) return '/lab/dashboard'
  if (role.includes('PHARMACIST')) return '/pharmacy/dashboard'
  if (role.includes('RADIO')) return '/radiology/dashboard'
  if (role.includes('ADMIN')) return '/admin/dashboard'
  return '/role/dashboard'
}

// Build strict authorized role lists and audience query filters for a user
function buildAudienceFilters(userRole: string, userEmail: string, userDept?: string | null) {
  const normRole = (userRole || '').toUpperCase()
  const normEmail = (userEmail || '').toLowerCase().trim()
  const normDept = (userDept || '').trim()

  const portalRoles: string[] = []
  if (normRole === 'SUPER_ADMIN' || normRole === 'ADMIN') {
    portalRoles.push('ADMIN', 'SUPER_ADMIN', 'ALL')
  } else if (normRole.includes('DOC')) {
    portalRoles.push('DOCTOR')
  } else if (normRole.includes('RECEPT')) {
    portalRoles.push('RECEPTIONIST', 'RECEPTION')
  } else if (normRole.includes('NURSE')) {
    portalRoles.push('NURSE')
  } else if (normRole.includes('PHARMACIST') || normRole.includes('PHARMACY')) {
    portalRoles.push('PHARMACIST', 'PHARMACY')
  } else if (normRole.includes('LAB')) {
    portalRoles.push('LAB_TECHNICIAN', 'LABORATORY', 'LAB')
  } else if (normRole.includes('RADIO') || normRole.includes('XRAY')) {
    portalRoles.push('RADIOLOGIST', 'RADIOLOGY', 'XRAY')
  }

  const audienceConditions: any[] = [
    // 1. User Scope: Specifically targeted to this authenticated user's email
    { recipient_email: normEmail },
    
    // 2. Portal Scope: Broadcast to this portal only (where recipient_email is null/empty)
    {
      AND: [
        { OR: [{ recipient_email: null }, { recipient_email: '' }] },
        { recipient_role: { in: portalRoles } }
      ]
    },

    // 3. Hospital-Wide Scope: Explicitly marked for all staff (where recipient_email is null/empty)
    {
      AND: [
        { OR: [{ recipient_email: null }, { recipient_email: '' }] },
        { recipient_role: 'HOSPITAL_WIDE' }
      ]
    }
  ]

  // 4. Department Scope: If doctor/nurse has a department (e.g. Cardiology), allow 'DOCTOR:Cardiology'
  if (normDept) {
    audienceConditions.push({
      AND: [
        { OR: [{ recipient_email: null }, { recipient_email: '' }] },
        {
          OR: [
            { recipient_role: `${normRole}:${normDept}` },
            { recipient_role: `${normRole}:${normDept.toUpperCase()}` }
          ]
        }
      ]
    })
  }

  return {
    portalRoles,
    whereAudience: { OR: audienceConditions }
  }
}

// Ensure live hospital state (real queue, real labs, real radiology, real vitals) syncs to notification table
async function syncLiveHospitalWorkflows(userRole: string, userEmail: string) {
  try {
    const normRole = (userRole || '').toUpperCase()

    // 1. Check for live Waiting / In-Progress Queue Patients
    const activeQueueVisits = await prisma.queueVisit.findMany({
      where: {
        status: { in: ['Waiting', 'Processing', 'In-Progress'] }
      },
      orderBy: { created_at: 'desc' },
      take: 6
    }).catch(() => [])

    for (const q of activeQueueVisits) {
      const existing = await prisma.notification.findFirst({
        where: {
          related_entity: 'QUEUE_VISIT',
          related_entity_id: String(q.id)
        }
      }).catch(() => null)

      if (!existing) {
        const isUrgent = (q.temperature && parseFloat(q.temperature) >= 38.5) || (q.bp && q.bp.includes('150/'))
        await prisma.notification.create({
          data: {
            title: isUrgent ? `URGENT: Patient In Queue - Token #${q.token_no}` : `Patient Arrived: Token #${q.token_no}`,
            message: `${q.patient_name} (${q.patient_id || 'Walk-in'}) waiting in ${q.department || 'General'} queue (${q.doctor_name || 'Assigned Doctor'}).`,
            type: isUrgent ? 'ALERT' : 'QUEUE',
            priority: isUrgent ? 'HIGH' : 'NORMAL',
            recipient_role: 'DOCTOR',
            recipient_email: null,
            related_entity: 'QUEUE_VISIT',
            related_entity_id: String(q.id),
            patient_id: q.patient_id || null,
            is_read: false
          }
        }).catch(() => {})
      }
    }

    // Auto-dismiss stale QUEUE_VISIT waiting alerts once the visit is Completed or Cancelled
    const finishedVisits = await prisma.queueVisit.findMany({
      where: { status: { in: ['Completed', 'Cancelled'] } },
      select: { id: true },
      orderBy: { id: 'desc' },
      take: 40
    }).catch(() => [])
    if (finishedVisits.length > 0) {
      await prisma.notification.updateMany({
        where: {
          related_entity: 'QUEUE_VISIT',
          related_entity_id: { in: finishedVisits.map(v => String(v.id)) },
          recipient_role: { not: 'DISMISSED' }
        },
        data: { recipient_role: 'DISMISSED', is_read: true }
      }).catch(() => {})
    }

    // 2. Check for completed or critical Lab Results
    const recentLabRequests = await prisma.labRequest.findMany({
      where: {
        status: { in: ['Completed', 'Results Ready', 'Pending'] }
      },
      orderBy: { created_at: 'desc' },
      take: 8
    }).catch(() => [])

    for (const lab of recentLabRequests) {
      const existing = await prisma.notification.findFirst({
        where: {
          related_entity: 'LAB_REQUEST',
          related_entity_id: String(lab.id)
        }
      }).catch(() => null)

      if (!existing) {
        const isCritical = lab.is_critical || lab.is_abnormal || (lab.urgency || '').toUpperCase() === 'EMERGENCY' || (lab.urgency || '').toUpperCase() === 'URGENT'
        const isReady = lab.status === 'Completed' || lab.status === 'Results Ready'

        await prisma.notification.create({
          data: {
            title: isCritical 
              ? `CRITICAL LAB ALERT: ${lab.test_names}` 
              : isReady ? `Lab Results Ready: ${lab.test_names}` : `New Lab Order: ${lab.test_names}`,
            message: isReady 
              ? `Lab diagnostics (${lab.test_names}) finalized for ${lab.patient_name} (${lab.patient_id || 'ID N/A'}). ${lab.results_summary ? 'Findings: ' + lab.results_summary : ''}`
              : `Lab test order placed by ${lab.doctor_name || 'Attending Physician'} for ${lab.patient_name}. Urgency: ${lab.urgency || 'Normal'}.`,
            type: isCritical ? 'ALERT' : (isReady ? 'LAB_RESULT' : 'LAB'),
            priority: isCritical ? 'CRITICAL' : 'NORMAL',
            recipient_role: isReady ? 'DOCTOR' : 'LAB_TECHNICIAN',
            recipient_email: null,
            related_entity: 'LAB_REQUEST',
            related_entity_id: String(lab.id),
            patient_id: lab.patient_id || null,
            is_read: false
          }
        }).catch(() => {})
      }
    }

    // 3. Check for live Pending & Completed Radiology Requests (real records only)
    const recentRadRequests = await prisma.radiologyRequest.findMany({
      where: {
        status: { in: ['Pending', 'In Progress', 'Completed', 'Report Ready'] }
      },
      orderBy: { created_at: 'desc' },
      take: 8
    }).catch(() => [])

    for (const rad of recentRadRequests) {
      const isReady = rad.status === 'Completed' || rad.status === 'Report Ready'
      const targetRole = isReady ? 'DOCTOR' : 'RADIOLOGIST'
      const existing = await prisma.notification.findFirst({
        where: {
          related_entity: 'RADIOLOGY_REQUEST',
          related_entity_id: String(rad.id),
          recipient_role: { in: [targetRole, 'DISMISSED'] }
        }
      }).catch(() => null)

      if (!existing) {
        const isUrgent = ['EMERGENCY', 'URGENT', 'STAT'].includes((rad.urgency || '').toUpperCase())
        await prisma.notification.create({
          data: {
            title: isReady
              ? `Radiology Report Ready: ${rad.scan_type}`
              : isUrgent ? `URGENT SCAN ORDER: ${rad.scan_type}` : `New Radiology Request: ${rad.scan_type}`,
            message: isReady
              ? `Imaging findings for ${rad.patient_name} (${rad.patient_id || 'ID N/A'}) completed by Radiology. ${rad.impression ? 'Impression: ' + rad.impression : ''}`
              : `Scan (${rad.scan_type}) requested for ${rad.patient_name} (${rad.patient_id || 'ID N/A'}) by ${rad.doctor_name || 'Attending Physician'}.`,
            type: isUrgent ? 'ALERT' : 'RADIOLOGY',
            priority: isUrgent ? 'HIGH' : 'NORMAL',
            recipient_role: targetRole,
            recipient_email: null,
            related_entity: 'RADIOLOGY_REQUEST',
            related_entity_id: String(rad.id),
            patient_id: rad.patient_id || null,
            is_read: false
          }
        }).catch(() => {})
      }
    }

    // 4. Check for Critical Vital Signs
    const criticalVitals = await prisma.vitalSigns.findMany({
      where: {
        status: { in: ['CRITICAL', 'ABNORMAL'] }
      },
      orderBy: { created_at: 'desc' },
      take: 4
    }).catch(() => [])

    for (const v of criticalVitals) {
      const existing = await prisma.notification.findFirst({
        where: {
          related_entity: 'VITAL_SIGNS',
          related_entity_id: String(v.id)
        }
      }).catch(() => null)

      if (!existing) {
        const pat = await prisma.patient.findFirst({ where: { patient_id: v.patient_id }, select: { full_name: true } }).catch(() => null)
        if (!pat) continue
        await prisma.notification.create({
          data: {
            title: `VITAL SIGNS ALERT: ${pat.full_name} (#${v.patient_id})`,
            message: `Abnormal vitals recorded for ${pat.full_name} (BP: ${v.bp || 'N/A'}, Temp: ${v.temperature || 'N/A'}, Pulse: ${v.pulse || 'N/A'} bpm, SpO2: ${v.spo2 || 'N/A'}%). Immediate review recommended.`,
            type: 'VITALS',
            priority: 'CRITICAL',
            recipient_role: 'DOCTOR',
            recipient_email: null,
            related_entity: 'VITAL_SIGNS',
            related_entity_id: String(v.id),
            patient_id: v.patient_id || null,
            is_read: false
          }
        }).catch(() => {})
      }
    }

    // 5. Check for Inpatient Ward Admissions
    const recentAdmissions = await prisma.admission.findMany({
      where: {
        status: 'ADMITTED'
      },
      orderBy: { created_at: 'desc' },
      take: 5
    }).catch(() => [])

    for (const adm of recentAdmissions) {
      const existing = await prisma.notification.findFirst({
        where: {
          related_entity: 'ADMISSION',
          related_entity_id: String(adm.id)
        }
      }).catch(() => null)

      if (!existing) {
        await prisma.notification.create({
          data: {
            title: `Ward Admission: ${adm.ward_name} (Bed ${adm.bed_no})`,
            message: `Patient ${adm.patient_name} (${adm.patient_id}) admitted to ${adm.ward_name}, Room ${adm.room_no || '1'}, Bed ${adm.bed_no}. Attending: ${adm.attending_doctor}. Reason: ${adm.admission_reason || 'Inpatient Care'}.`,
            type: 'INPATIENT',
            priority: 'NORMAL',
            recipient_role: 'DOCTOR',
            recipient_email: null,
            related_entity: 'ADMISSION',
            related_entity_id: String(adm.id),
            patient_id: adm.patient_id || null,
            is_read: false
          }
        }).catch(() => {})
      }
    }

    // 6. Check for Scheduled Appointments
    const upcomingAppointments = await prisma.appointment.findMany({
      where: {
        status: { in: ['Scheduled', 'Confirmed'] }
      },
      orderBy: { created_at: 'desc' },
      take: 5
    }).catch(() => [])

    for (const apt of upcomingAppointments) {
      const existing = await prisma.notification.findFirst({
        where: {
          related_entity: 'APPOINTMENT',
          related_entity_id: String(apt.id)
        }
      }).catch(() => null)

      if (!existing) {
        await prisma.notification.create({
          data: {
            title: `Scheduled Consultation: ${apt.patient_name}`,
            message: `Appointment set for ${apt.appointment_time} with ${apt.doctor_name} (${apt.department || 'General Medicine'}). Type: ${apt.appointment_type || 'Consultation'}.`,
            type: 'NOTIFICATION',
            priority: 'NORMAL',
            recipient_role: 'DOCTOR',
            recipient_email: null,
            related_entity: 'APPOINTMENT',
            related_entity_id: String(apt.id),
            patient_id: apt.patient_id || null,
            is_read: false
          }
        }).catch(() => {})
      }
    }

    // 7. Check for Dispensed Pharmacy Prescriptions
    const dispensedPrescriptions = await prisma.prescription.findMany({
      where: {
        dispense_status: { in: ['DISPENSED', 'COMPLETED'] }
      },
      orderBy: { created_at: 'desc' },
      take: 6
    }).catch(() => [])

    const processedRxPatients = new Set<string>()

    for (const rx of dispensedPrescriptions) {
      const pKey = String(rx.patient_id || rx.patient_name || '').trim().toLowerCase()
      if (processedRxPatients.has(pKey)) {
        continue
      }
      processedRxPatients.add(pKey)

      const existing = await prisma.notification.findFirst({
        where: {
          OR: [
            {
              related_entity: 'PRESCRIPTION',
              related_entity_id: String(rx.id)
            },
            {
              title: `Prescription Dispensed: ${rx.patient_name}`,
              recipient_role: 'DOCTOR'
            },
            {
              title: { contains: rx.patient_name },
              related_entity: 'PRESCRIPTION'
            }
          ]
        }
      }).catch(() => null)

      if (!existing) {
        await prisma.notification.create({
          data: {
            title: `Prescription Dispensed: ${rx.patient_name}`,
            message: `Pharmacy completed medication dispensation for ${rx.patient_name} (${rx.patient_id || 'Walk-in'}). Dispensed by: ${rx.dispensed_by || 'Pharmacy Team'}.`,
            type: 'PHARMACY',
            priority: 'NORMAL',
            recipient_role: 'DOCTOR',
            recipient_email: null,
            related_entity: 'PRESCRIPTION',
            related_entity_id: String(rx.id),
            patient_id: rx.patient_id || null,
            is_read: false
          }
        }).catch(() => {})
      }
    }

    // 8. ZERO FAKE DATA POLICY: Never inject synthetic/demo/starter notifications!
    // Every notification must come strictly from real hospital records in the database.
  } catch (err) {
    console.warn('Live workflows notification sync notice:', err)
  }
}

// GET /api/v1/notifications - Strictly scoped to authenticated portal & user with live hospital synchronization
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 })
    }

    const userRole = (user.role || '').toUpperCase()
    const userEmail = (user.email || '').toLowerCase().trim()
    const userDept = user.department || null

    // Sync live hospital activities (Queue, Labs, X-Ray, Vitals)
    await syncLiveHospitalWorkflows(userRole, userEmail)

    const { searchParams } = new URL(req.url)
    const portalRoleParam = searchParams.get('portalRole') || ''
    const filter = searchParams.get('filter') || 'ALL' // ALL, UNREAD, READ
    const categoryParam = searchParams.get('category') || 'ALL' // ALL, ALERT, NOTIFICATION
    const typeFilter = searchParams.get('type') || 'ALL'
    const limit = parseInt(searchParams.get('limit') || '60', 10)
    const isAdmin = userRole === 'ADMIN' || userRole === 'SUPER_ADMIN'

    // Build strict database-level audience query
    let whereAudience = buildAudienceFilters(userRole, userEmail, userDept).whereAudience
    if (isAdmin && portalRoleParam && portalRoleParam !== 'ALL') {
      const targetRoleFilters = buildAudienceFilters(portalRoleParam, '', null).whereAudience
      whereAudience = {
        OR: [
          whereAudience,
          targetRoleFilters
        ]
      }
    }

    const andFilters: any[] = [whereAudience]

    if (filter === 'UNREAD') {
      andFilters.push({ is_read: false })
    } else if (filter === 'READ') {
      andFilters.push({ is_read: true })
    }

    if (categoryParam === 'ALERT') {
      andFilters.push({
        OR: [
          { priority: 'CRITICAL' },
          { priority: 'HIGH' },
          { type: { in: ['ALERT', 'CRITICAL', 'VITALS', 'EMERGENCY'] } }
        ]
      })
    } else if (categoryParam === 'NOTIFICATION') {
      andFilters.push({
        AND: [
          { priority: { notIn: ['CRITICAL', 'HIGH'] } },
          { type: { notIn: ['ALERT', 'CRITICAL', 'VITALS', 'EMERGENCY'] } }
        ]
      })
    }

    if (typeFilter !== 'ALL') {
      andFilters.push({ type: typeFilter })
    }

    const finalWhereClause = { AND: andFilters }

    let rawNotifications = await prisma.notification.findMany({
      where: finalWhereClause,
      orderBy: { created_at: 'desc' },
      take: Math.max(limit * 3, 100)
    })

    // Verify real-data integrity: exclude DISMISSED, fake legacy seed IDs, or deleted patients
    const FAKE_SEED_PIDS = new Set(['P-1002', 'P-1008', 'P-1015', 'P-1021', 'P-1033'])
    const referencedPids = Array.from(
      new Set(
        rawNotifications
          .map(n => (n.patient_id || '').trim())
          .filter(pid => pid && !pid.startsWith('CUST-') && !FAKE_SEED_PIDS.has(pid))
      )
    )
    const existingPatients = referencedPids.length > 0
      ? await prisma.patient.findMany({
          where: { patient_id: { in: referencedPids } },
          select: { patient_id: true }
        }).catch(() => [])
      : []
    const validPatientIdSet = new Set(existingPatients.map(p => String(p.patient_id)))

    rawNotifications = rawNotifications.filter((n) => {
      if ((n.recipient_role || '').toUpperCase() === 'DISMISSED') return false
      const pid = (n.patient_id || '').trim()
      if (pid && FAKE_SEED_PIDS.has(pid)) return false
      if (pid && !pid.startsWith('CUST-') && referencedPids.length > 0 && !validPatientIdSet.has(pid)) {
        return false
      }
      return true
    })

    // Per-User Notification Isolation: Receptionists & Doctors only see patient notifications belonging to their own workspace
    if (!isAdmin && (userRole === 'RECEPTIONIST' || userRole === 'DOCTOR')) {
      const ownedPids = new Set(
        userRole === 'RECEPTIONIST'
          ? await getReceptionistOwnedPatientIds(user.id)
          : await getDoctorOwnedPatientIds(user)
      )
      rawNotifications = rawNotifications.filter((n) => {
        if (n.recipient_email && n.recipient_email.toLowerCase().trim() === userEmail) return true
        if (!n.patient_id) return true
        return ownedPids.has(String(n.patient_id))
      })
    }

    // Deduplicate notifications by semantic signature (Title + Message excerpt + Patient ID)
    const seenSignatures = new Set<string>()
    const deduplicatedNotifs: typeof rawNotifications = []
    const duplicateIdsToDelete: number[] = []

    for (const notif of rawNotifications) {
      const normTitle = (notif.title || '').trim().toLowerCase()
      const normMsg = (notif.message || '').slice(0, 50).trim().toLowerCase()
      const normPid = (notif.patient_id || '').trim().toLowerCase()
      const normEntity = (notif.related_entity || '').trim().toUpperCase()
      const normEntityId = (notif.related_entity_id || '').trim()

      const sig1 = `${normTitle}|${normPid}|${normMsg}`
      const sig2 = normEntity && normEntityId ? `${normEntity}|${normEntityId}` : ''

      if (seenSignatures.has(sig1) || (sig2 && seenSignatures.has(sig2))) {
        duplicateIdsToDelete.push(notif.id)
      } else {
        seenSignatures.add(sig1)
        if (sig2) seenSignatures.add(sig2)
        deduplicatedNotifs.push(notif)
      }
    }

    // Clean up duplicate entries from database in the background
    if (duplicateIdsToDelete.length > 0) {
      prisma.notification.deleteMany({
        where: { id: { in: duplicateIdsToDelete } }
      }).catch(() => {})
    }

    const limitedNotifs = deduplicatedNotifs.slice(0, limit)

    // Calculate counts based on deduplicated items
    const totalUnread = deduplicatedNotifs.filter(n => !n.is_read).length
    const totalCount = deduplicatedNotifs.length
    const alertCount = deduplicatedNotifs.filter(notif => {
      const p = (notif.priority || '').toUpperCase()
      const t = (notif.type || '').toUpperCase()
      return p === 'CRITICAL' || p === 'HIGH' || t === 'ALERT' || t === 'CRITICAL' || t === 'VITALS' || t === 'EMERGENCY' || t.includes('ALERT')
    }).length
    const notifCount = Math.max(0, totalCount - alertCount)

    // Enrich notifications with resolved target routes & classification
    const enriched = limitedNotifs.map(notif => {
      const targetRoute = resolveTargetRoute(notif, userRole)
      const p = (notif.priority || '').toUpperCase()
      const t = (notif.type || '').toUpperCase()
      const isAlert = p === 'CRITICAL' || p === 'HIGH' || t === 'ALERT' || t === 'CRITICAL' || t === 'VITALS' || t === 'EMERGENCY' || t.includes('ALERT')

      // Sanitize any legacy corrupted MySQL emoji '?' prefixes or double 'Dr. Dr.' strings
      const cleanTitle = (notif.title || '').replace(/^\?+\s*/, '').replace(/Dr\.\s+Dr\./gi, 'Dr.').trim()
      const cleanMessage = (notif.message || '').replace(/Dr\.\s+Dr\./gi, 'Dr.').trim()

      return {
        id: notif.id,
        title: cleanTitle,
        message: cleanMessage,
        type: notif.type || 'NOTIFICATION',
        priority: notif.priority || 'NORMAL',
        category: isAlert ? 'ALERT' : 'NOTIFICATION',
        recipientRole: notif.recipient_role,
        recipientEmail: notif.recipient_email,
        relatedEntity: notif.related_entity,
        relatedEntityId: notif.related_entity_id,
        patientId: notif.patient_id,
        isRead: notif.is_read,
        createdAt: notif.created_at,
        targetRoute
      }
    })

    return NextResponse.json({
      notifications: enriched,
      unreadCount: totalUnread,
      totalCount: totalCount,
      alertCount: alertCount,
      notificationCount: notifCount
    })
  } catch (err: any) {
    console.error('Notifications fetch error:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch notifications' }, { status: 500 })
  }
}

// PATCH /api/v1/notifications - Strictly updates only the user's authorized notifications
export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const { id, markAllAsRead, portalRole } = body

    const userRole = (user.role || '').toUpperCase()
    const userEmail = (user.email || '').toLowerCase().trim()
    const userDept = user.department || null
    const isAdmin = userRole === 'ADMIN' || userRole === 'SUPER_ADMIN'

    let effectiveAudience = buildAudienceFilters(userRole, userEmail, userDept).whereAudience

    // If admin is managing a specific portal's notifications (e.g. RADIOLOGY)
    if (isAdmin && portalRole && portalRole !== 'ALL') {
      const targetRoleFilters = buildAudienceFilters(portalRole, '', null).whereAudience
      effectiveAudience = {
        OR: [
          effectiveAudience,
          targetRoleFilters
        ]
      }
    }

    if (markAllAsRead) {
      // Mark as read notifications authorized for this user/portal
      await prisma.notification.updateMany({
        where: {
          AND: [
            effectiveAudience,
            { is_read: false }
          ]
        },
        data: {
          is_read: true
        }
      })

      return NextResponse.json({ success: true, message: 'All authorized notifications marked as read' })
    }

    if (id) {
      // Find the notification ensuring it matches the user's audience authorization
      const notif = await prisma.notification.findFirst({
        where: isAdmin ? { id: Number(id) } : {
          AND: [
            { id: Number(id) },
            effectiveAudience
          ]
        }
      })

      if (!notif) {
        return NextResponse.json({ detail: 'Notification not found or unauthorized' }, { status: 404 })
      }

      const updated = await prisma.notification.update({
        where: { id: Number(id) },
        data: { is_read: true }
      })

      return NextResponse.json({ success: true, notification: updated })
    }

    return NextResponse.json({ detail: 'Missing id or markAllAsRead parameter' }, { status: 400 })
  } catch (err: any) {
    console.error('Notifications update error:', err)
    return NextResponse.json({ detail: err.message || 'Failed to update notification status' }, { status: 500 })
  }
}

// DELETE /api/v1/notifications - Clear all, clear read, or delete single notification
export async function DELETE(req: NextRequest) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')
    const clearAll = searchParams.get('clearAll') === 'true'
    const clearRead = searchParams.get('clearRead') === 'true'
    const category = searchParams.get('category') // 'ALERT' | 'NOTIFICATION'

    const userRole = (user.role || '').toUpperCase()
    const userEmail = (user.email || '').toLowerCase().trim()
    const userDept = user.department || null
    const isAdmin = userRole === 'ADMIN' || userRole === 'SUPER_ADMIN'

    const effectiveAudience = buildAudienceFilters(userRole, userEmail, userDept).whereAudience

    if (id) {
      // Mark single notification as DISMISSED so sync will not recreate it
      await prisma.notification.updateMany({
        where: isAdmin ? { id: Number(id) } : {
          AND: [
            { id: Number(id) },
            effectiveAudience
          ]
        },
        data: {
          recipient_role: 'DISMISSED',
          is_read: true
        }
      })
      return NextResponse.json({ success: true, message: 'Notification deleted' })
    }

    if (clearAll || clearRead) {
      const deleteConditions: any[] = [effectiveAudience]
      if (clearRead && !clearAll) {
        deleteConditions.push({ is_read: true })
      }
      if (category === 'ALERT') {
        deleteConditions.push({
          OR: [
            { priority: 'CRITICAL' },
            { priority: 'HIGH' },
            { type: { in: ['ALERT', 'CRITICAL', 'VITALS', 'EMERGENCY'] } }
          ]
        })
      } else if (category === 'NOTIFICATION') {
        deleteConditions.push({
          AND: [
            { priority: { notIn: ['CRITICAL', 'HIGH'] } },
            { type: { notIn: ['ALERT', 'CRITICAL', 'VITALS', 'EMERGENCY'] } }
          ]
        })
      }

      const deleted = await prisma.notification.updateMany({
        where: { AND: deleteConditions },
        data: {
          recipient_role: 'DISMISSED',
          is_read: true
        }
      })

      return NextResponse.json({ success: true, count: deleted.count })
    }

    return NextResponse.json({ detail: 'Missing id or clear action parameter' }, { status: 400 })
  } catch (err: any) {
    console.error('Notifications delete error:', err)
    return NextResponse.json({ detail: err.message || 'Failed to delete notifications' }, { status: 500 })
  }
}

// POST /api/v1/notifications - Create a new notification securely targeted to specific audience
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 })
    }

    const body = await req.json()
    const {
      title,
      message,
      type = 'NOTIFICATION',
      priority = 'NORMAL',
      recipient_role = 'HOSPITAL_WIDE',
      recipient_email,
      related_entity,
      related_entity_id,
      patient_id
    } = body

    if (!title || !message) {
      return NextResponse.json({ detail: 'Title and message are required' }, { status: 400 })
    }

    const created = await prisma.notification.create({
      data: {
        title,
        message,
        type,
        priority,
        recipient_role: recipient_role || 'HOSPITAL_WIDE',
        recipient_email: recipient_email ? String(recipient_email).toLowerCase().trim() : null,
        related_entity: related_entity || null,
        related_entity_id: related_entity_id ? String(related_entity_id) : null,
        patient_id: patient_id ? String(patient_id) : null,
        is_read: false
      }
    })

    return NextResponse.json({ success: true, notification: created }, { status: 201 })
  } catch (err: any) {
    console.error('Notification creation error:', err)
    return NextResponse.json({ detail: err.message || 'Failed to create notification' }, { status: 500 })
  }
}
