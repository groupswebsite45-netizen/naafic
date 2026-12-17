import prisma from '@/lib/prisma'

/**
 * Checks whether an appointment's scheduled date & time has been reached.
 */
export function isAppointmentTimeReached(
  timeStr: string | null | undefined,
  dateStr?: string | null | undefined,
  createdAt?: Date | string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!timeStr) return false

  let effectiveDate = dateStr || ''
  let cleanTime = timeStr.trim()

  // If timeStr has format "YYYY-MM-DD HH:MM AM"
  if (cleanTime.includes(' ')) {
    const parts = cleanTime.split(' ')
    if (parts[0].includes('-')) {
      effectiveDate = parts[0]
      cleanTime = parts.slice(1).join(' ')
    }
  }

  let aptYear = now.getFullYear()
  let aptMonth = now.getMonth()
  let aptDay = now.getDate()

  if (effectiveDate && effectiveDate.includes('-')) {
    const parts = effectiveDate.split('-').map(Number)
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      aptYear = parts[0]
      aptMonth = parts[1] - 1
      aptDay = parts[2]
    }
  } else if (createdAt) {
    const cd = new Date(createdAt)
    if (!isNaN(cd.getTime())) {
      aptYear = cd.getFullYear()
      aptMonth = cd.getMonth()
      aptDay = cd.getDate()
    }
  }

  let hours = 0
  let minutes = 0

  const ampmMatch = cleanTime.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i)
  if (ampmMatch) {
    hours = parseInt(ampmMatch[1], 10)
    minutes = parseInt(ampmMatch[2], 10)
    const modifier = (ampmMatch[3] || '').toUpperCase()

    if (modifier === 'PM' && hours < 12) {
      hours += 12
    } else if (modifier === 'AM' && hours === 12) {
      hours = 0
    }
  } else {
    const parts = cleanTime.split(':')
    if (parts.length >= 2) {
      hours = parseInt(parts[0], 10) || 0
      minutes = parseInt(parts[1], 10) || 0
    }
  }

  const targetDate = new Date(aptYear, aptMonth, aptDay, hours, minutes, 0, 0)
  return now.getTime() >= targetDate.getTime()
}

let isSyncInProgress = false
let lastSyncTimestamp = 0
const SYNC_COOLDOWN_MS = 10000 // Run at most once every 10 seconds

/**
 * Automatically detects appointments whose time has been reached and dispatches
 * them directly into the assigned Doctor's Queue with status 'Signed'.
 * Uses both in-memory mutex and atomic database row locking to prevent duplicate queue entries.
 */
export async function syncDueAppointmentsToDoctorQueue() {
  const nowMs = Date.now()
  if (isSyncInProgress || (nowMs - lastSyncTimestamp < SYNC_COOLDOWN_MS)) {
    return []
  }
  isSyncInProgress = true
  lastSyncTimestamp = nowMs

  try {
    const pendingAppointments = await prisma.appointment.findMany({
      where: {
        status: {
          notIn: ['Arrived', 'Completed', 'Cancelled', 'Cancelled (Refunded)']
        },
        // Online website bookings MUST always go through Reception check-in & payment first
        NOT: [
          { appointment_type: 'Online Website Booking' },
          { payment_status: 'Unpaid' }
        ]
      }
    })

    if (!pendingAppointments || pendingAppointments.length === 0) {
      return []
    }

    const now = new Date()
    const autoQueued: any[] = []

    for (const apt of pendingAppointments) {
      // Extra guard: never auto-dispatch public online bookings or unpaid appointments directly to doctors
      if (
        (apt.appointment_type || '').toLowerCase().includes('online') ||
        (apt.notes || '').includes('[Online Website Booking]') ||
        (apt.payment_status || '').toLowerCase() === 'unpaid'
      ) {
        continue
      }
      if (isAppointmentTimeReached(apt.appointment_time, null, apt.created_at, now)) {
        // Atomic database claim: only ONE concurrent process can succeed
        // If already marked Arrived or Cancelled by another thread, count is 0 and we skip!
        const claimed = await prisma.$executeRawUnsafe(
          `UPDATE appointments SET status = 'Arrived' WHERE id = ? AND status NOT IN ('Arrived', 'Completed', 'Cancelled', 'Cancelled (Refunded)')`,
          apt.id
        )

        if (!claimed || claimed === 0) {
          continue
        }

        // Extract display time without date prefix
        let cleanTime = (apt.appointment_time || '').trim()
        if (cleanTime.includes(' ')) {
          const parts = cleanTime.split(' ')
          if (parts[0].includes('-')) {
            cleanTime = parts.slice(1).join(' ')
          }
        }
        if (!cleanTime) {
          cleanTime = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }

        const tokenStr = `APT-${String(apt.id).padStart(3, '0')}`
        const dName = apt.doctor_name || 'Attending Doctor'
        const dept = apt.department || 'Cardiology'

        // Check if a queue visit already exists for this appointment/patient (by token, patient_id, or name)
        const matchConditions: any[] = [
          { token_no: tokenStr },
          { patient_name: apt.patient_name }
        ]
        if (apt.patient_id) {
          matchConditions.push({ patient_id: apt.patient_id })
        }

        const existingQueue = await prisma.queueVisit.findFirst({
          where: {
            OR: matchConditions,
            status: { notIn: ['Completed', 'COMPLETED', 'Cancelled', 'CANCELLED', 'Discharged', 'DISCHARGED'] }
          },
          orderBy: { id: 'desc' }
        })

        if (!existingQueue) {
          const newVisit = await prisma.queueVisit.create({
            data: {
              token_no: tokenStr,
              patient_name: apt.patient_name,
              patient_id: apt.patient_id || `PAT-${apt.id}`,
              doctor_name: dName,
              department: dept,
              status: 'Signed', // Enters the doctor's queue directly!
              visit_time: cleanTime,
              created_by_id: apt.created_by_id || null,
              created_by_name: apt.created_by_name || null
            }
          })
          autoQueued.push(newVisit)
        } else if (existingQueue.status === 'Waiting') {
          // If already checked in at reception, when appointment time arrives, automatically promote to Signed
          const updated = await prisma.queueVisit.update({
            where: { id: existingQueue.id },
            data: {
              status: 'Signed',
              doctor_name: existingQueue.doctor_name && existingQueue.doctor_name !== 'Unassigned' ? existingQueue.doctor_name : dName
            }
          })
          autoQueued.push(updated)
        }
      }
    }

    return autoQueued
  } catch (err) {
    console.error('Error syncing due appointments to doctor queue:', err)
    return []
  } finally {
    isSyncInProgress = false
  }
}
