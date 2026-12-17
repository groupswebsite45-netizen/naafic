import prisma from '@/lib/prisma'

// Grace period (minutes) after the booked slot before an unpaid, un-checked-in booking is auto-cancelled
export const MISSED_APPOINTMENT_GRACE_MINUTES = 30

const OPEN_APPOINTMENT_STATUSES = ['Scheduled', 'Pending', 'Waiting', 'Confirmed']
const AUTO_CANCEL_MARKER = '[Auto-Cancelled: Patient missed appointment time]'

let lastRunMs = 0
const RUN_COOLDOWN_MS = 60 * 1000

/** Current date (YYYY-MM-DD) and minutes-of-day in Somalia time (Africa/Mogadishu, UTC+3). */
export function getHospitalNow(): { dateStr: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Mogadishu',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date())
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00'
  const hour = Number(get('hour')) % 24
  return {
    dateStr: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: hour * 60 + Number(get('minute')),
  }
}

/** Converts a slot label like "09:30 AM" / "2:00 PM" into minutes of day. Returns null if unparseable. */
export function slotLabelToMinutes(label: string): number | null {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(String(label || '').trim())
  if (!m) return null
  let h = Number(m[1])
  const min = Number(m[2])
  const ampm = (m[3] || '').toUpperCase()
  if (ampm === 'PM' && h < 12) h += 12
  if (ampm === 'AM' && h === 12) h = 0
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

function toHospitalDateStr(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Mogadishu',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}

/** Splits stored appointment_time ("2026-12-11 09:30 AM" or "09:30 AM") into date + slot. */
export function splitAppointmentTime(raw: string | null | undefined, createdAt?: Date | null): { dateStr: string; slot: string } {
  const val = String(raw || '').trim()
  const m = /^(\d{4}-\d{2}-\d{2})\s+(.+)$/.exec(val)
  if (m) return { dateStr: m[1], slot: m[2].trim() }
  return { dateStr: createdAt ? toHospitalDateStr(new Date(createdAt)) : '', slot: val }
}

/** True when the booked slot (+ grace) is already in the past. */
export function isAppointmentMissed(
  raw: string | null | undefined,
  createdAt?: Date | null,
  graceMinutes = MISSED_APPOINTMENT_GRACE_MINUTES
): boolean {
  const { dateStr, slot } = splitAppointmentTime(raw, createdAt)
  if (!dateStr) return false
  const now = getHospitalNow()
  if (dateStr < now.dateStr) return true
  if (dateStr > now.dateStr) return false
  const slotMin = slotLabelToMinutes(slot)
  if (slotMin === null) return false
  return slotMin + graceMinutes < now.minutes
}

/**
 * Auto-cancels UNPAID bookings whose time has passed (patient never arrived / never checked in).
 * Paid bookings are NEVER auto-cancelled — Reception decides manually (refund or no refund).
 * Throttled to run at most once per minute.
 */
export async function autoCancelMissedAppointments(force = false): Promise<number> {
  const nowMs = Date.now()
  if (!force && nowMs - lastRunMs < RUN_COOLDOWN_MS) return 0
  lastRunMs = nowMs

  try {
    const candidates = await prisma.appointment.findMany({
      where: { status: { in: OPEN_APPOINTMENT_STATUSES } },
      select: {
        id: true,
        patient_name: true,
        doctor_name: true,
        appointment_time: true,
        payment_status: true,
        notes: true,
        created_at: true,
      },
      take: 500,
    })

    let cancelled = 0
    for (const apt of candidates) {
      if ((apt.payment_status || '').toLowerCase() === 'paid') continue
      if (!isAppointmentMissed(apt.appointment_time, apt.created_at)) continue

      const newNotes = apt.notes && apt.notes.includes(AUTO_CANCEL_MARKER)
        ? apt.notes
        : [apt.notes, AUTO_CANCEL_MARKER].filter(Boolean).join(' | ')

      const res = await prisma.appointment.updateMany({
        where: { id: apt.id, status: { in: OPEN_APPOINTMENT_STATUSES } },
        data: { status: 'Cancelled', notes: newNotes },
      })
      if (res.count > 0) {
        cancelled += 1
        await prisma.auditLog
          .create({
            data: {
              user_name: 'NAAFIC HMS System',
              user_role: 'SYSTEM',
              action: 'AUTO_CANCEL_MISSED_APPOINTMENT',
              entity: 'Appointment',
              entity_id: String(apt.id),
              details: `Auto-cancelled appointment #${apt.id} (${apt.patient_name} with ${apt.doctor_name} at ${apt.appointment_time}) — patient missed the booked time.`,
            },
          })
          .catch(() => {})
      }
    }
    return cancelled
  } catch (err) {
    console.warn('autoCancelMissedAppointments warning:', err)
    return 0
  }
}
