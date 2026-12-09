export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { syncDueAppointmentsToDoctorQueue } from '@/lib/appointmentQueueSync'
import { requireReception } from '@/lib/auth'
import { checkPatientActiveWorkflow } from '@/lib/workflowDuplicateGuard'
import { isAdminRole, getNormalizedRole, getStaffNameVariants } from '@/lib/userIsolation'

const VALID_QUEUE_STATUSES = ['Waiting', 'Called', 'Signed', 'In Progress', 'Completed', 'Cancelled']

export async function GET(req: Request) {
  try {
    const user = await requireReception(req)
    const { searchParams } = new URL(req.url)
    const rawSkip = parseInt(searchParams.get('skip') || '0', 10)
    const rawLimit = parseInt(searchParams.get('limit') || '500', 10)
    const status = searchParams.get('status')?.trim()

    const skip = Math.max(0, isNaN(rawSkip) ? 0 : rawSkip)
    const limit = Math.min(500, Math.max(1, isNaN(rawLimit) ? 500 : rawLimit))

    const where: any = {}
    if (!isAdminRole(user)) {
      const role = getNormalizedRole(user)
      if (role === 'RECEPTIONIST') {
        where.created_by_id = user.id
      } else if (role === 'DOCTOR') {
        const variants = getStaffNameVariants(user)
        where.doctor_name = { in: variants.length > 0 ? variants : ['__NONE__'] }
      }
    }
    if (status && status !== 'ALL') {
      where.status = status
    }

    // Automatically check and transition any appointments whose time has been reached directly into doctor queue
    await syncDueAppointmentsToDoctorQueue()

    const visits = await prisma.queueVisit.findMany({
      where,
      skip,
      take: limit,
      orderBy: { id: 'asc' }
    })

    return NextResponse.json(visits)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('List queue visits error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireReception(req)
    const body = await req.json()
    const {
      token_no,
      token,
      tokenNo,
      patient_name,
      patientName,
      full_name,
      name,
      patient_id,
      patientId,
      doctor_name,
      doctor,
      doctorName,
      department,
      visit_time,
      time,
      visitTime,
      status,
      chief_complaint,
      complaint
    } = body

    let pName = (patient_name || patientName || full_name || name || '').trim()
    const rawPid = patient_id || patientId ? String(patient_id || patientId).trim() : null
    const pId = rawPid ? rawPid.replace(/^#+/, '') : null
    const dName = (doctor_name || doctor || doctorName || 'Unassigned').trim().slice(0, 255)
    const dept = (department || 'General Practice').trim().slice(0, 100)
    const vTime = (visit_time || time || visitTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })).trim().slice(0, 50)
    const complaintText = chief_complaint || complaint ? String(chief_complaint || complaint).trim() : null

    // If patient_name was missing but patient_id was passed, look up patient
    if ((!pName || pName === 'Patient') && pId) {
      const patient = await prisma.patient.findFirst({
        where: {
          OR: [
            { patient_id: pId },
            ...(isNaN(Number(pId)) ? [] : [{ id: Number(pId) }])
          ]
        }
      })
      if (patient) {
        pName = patient.full_name
      }
    }

    if (!pName) {
      return NextResponse.json({ detail: 'Patient name or valid Patient ID is required for queue check-in' }, { status: 400 })
    }

    const finalStatus = status && VALID_QUEUE_STATUSES.includes(status) ? status : 'Waiting'

    let tokenStr = (token_no || token || tokenNo ? String(token_no || token || tokenNo).trim().replace(/^#+/, '') : (pId || '')).slice(0, 50)

    // Check if patient is already active in queue (Waiting, Called, In Progress, Signed, In Room)
    const activeCheckConditions: any[] = []
    if (tokenStr) {
      activeCheckConditions.push({ token_no: tokenStr })
      activeCheckConditions.push({ token_no: `#${tokenStr}` })
    }
    if (pId) {
      activeCheckConditions.push({ patient_id: pId })
      activeCheckConditions.push({ patient_id: `#${pId}` })
    }
    if (pName) {
      activeCheckConditions.push({ patient_name: pName })
    }

    if (activeCheckConditions.length > 0) {
      const activeVisit = await prisma.queueVisit.findFirst({
        where: {
          OR: activeCheckConditions,
          status: { in: ['Waiting', 'Called', 'In Progress', 'Signed', 'In Room'] }
        },
        orderBy: { id: 'desc' }
      })

      if (activeVisit) {
        return NextResponse.json(
          {
            code: 'DUPLICATE_ACTIVE_QUEUE',
            detail: `Patient "${pName}" (#${activeVisit.token_no}) is already active in the queue with status "${activeVisit.status}". Adding duplicate entries is not allowed.`,
            existingVisit: activeVisit
          },
          { status: 409 }
        )
      }
    }

    // SYSTEM-WIDE WORKFLOW GUARD: Block re-entering Queue while patient has unfinished Rx, Lab, Radiology, or active Inpatient Admission
    const wfCheck = await checkPatientActiveWorkflow(pId, pName, {
      checkQueue: false,
      checkAdmission: true,
      checkPrescription: true,
      checkLab: true,
      checkRadiology: true,
      checkAppointment: false
    })
    if (wfCheck.hasActiveWorkflow) {
      return NextResponse.json(
        {
          code: wfCheck.blockingCode,
          stage: wfCheck.blockingStage,
          detail: wfCheck.detail
        },
        { status: 409 }
      )
    }

    const newVisit = await prisma.$transaction(async (tx) => {
      // 1. Acquire mutex lock for this patient to serialize concurrent requests
      if (pId) {
        try {
          await tx.$queryRawUnsafe(`SELECT GET_LOCK(?, 5)`, `hms_queue_lock_${pId}`)
        } catch (e) {}
      }

      try {
        // 2. Concurrency-safe double-check inside transaction
        if (activeCheckConditions.length > 0) {
          const activeVisitInside = await tx.queueVisit.findFirst({
            where: {
              OR: activeCheckConditions,
              status: { in: ['Waiting', 'Called', 'In Progress', 'Signed', 'In Room'] }
            },
            orderBy: { id: 'desc' }
          })
          if (activeVisitInside) {
            return activeVisitInside
          }
        }

        // 3. Concurrency-safe unique token generation: Patient ID = Queue Number
        let finalToken = tokenStr
        if (!finalToken) {
          if (pId) {
            finalToken = pId
          } else {
            const lastVisit = await tx.queueVisit.findFirst({
              orderBy: { id: 'desc' },
              select: { id: true }
            })
            const nextId = (lastVisit?.id || 0) + 1
            finalToken = String(nextId)
          }
        }

        const visit = await tx.queueVisit.create({
          data: {
            token_no: finalToken,
            patient_name: pName.slice(0, 255),
            patient_id: pId || finalToken,
            doctor_name: dName,
            department: dept,
            visit_time: vTime,
            status: finalStatus,
            chief_complaint: complaintText,
            created_by_id: user.id,
            created_by_name: user.full_name || user.email || null
          }
        })

        await tx.auditLog.create({
          data: {
            user_name: user.full_name || user.email,
            user_role: String(user.role),
            action: 'CHECKIN_QUEUE',
            entity: 'QueueVisit',
            entity_id: String(visit.id),
            details: `Queued patient: ${pName} (Queue No #${finalToken}) for ${dName} [${dept}]`
          }
        })

        return visit
      } finally {
        if (pId) {
          try {
            await tx.$queryRawUnsafe(`SELECT RELEASE_LOCK(?)`, `hms_queue_lock_${pId}`)
          } catch (e) {}
        }
      }
    })

    return NextResponse.json(newVisit, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Create queue visit error:', err)
    return NextResponse.json({ detail: 'Failed to process queue check-in. Please try again.' }, { status: 500 })
  }
}
