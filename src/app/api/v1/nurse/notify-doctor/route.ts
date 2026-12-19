export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireRoles } from '@/lib/auth'

export async function POST(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR'])
    const body = await req.json()
    const {
      patient_id,
      patient_name,
      doctor_name,
      ward_name,
      bed_no,
      urgency, // 'CRITICAL', 'URGENT', 'HIGH'
      message,
      nurse_name
    } = body

    if (!patient_id || !message) {
      return NextResponse.json({ detail: 'patient_id and message are required' }, { status: 400 })
    }

    // 1. Resolve specific doctor's email if doctor_name is specified
    let targetDoctorEmail: string | null = null
    if (doctor_name) {
      const docUser = await prisma.user.findFirst({
        where: {
          full_name: { contains: doctor_name.replace(/^(Dr\.|Doctor)\s*/i, '').trim() },
          role: 'DOCTOR'
        }
      })
      if (docUser?.email) {
        targetDoctorEmail = docUser.email.toLowerCase().trim()
      }
    }

    // 2. Create high priority notification targeted specifically to that doctor
    const notification = await prisma.notification.create({
      data: {
        title: `${urgency || 'URGENT'} NURSE ALERT: ${patient_name || 'Patient'} (${bed_no || 'Ward'})`,
        message: `From Nurse ${nurse_name || 'Staff'}: ${message}`,
        type: 'DOCTOR_ALERT',
        priority: urgency === 'CRITICAL' ? 'CRITICAL' : 'URGENT',
        recipient_role: 'DOCTOR',
        recipient_email: targetDoctorEmail,
        related_entity: 'Patient',
        related_entity_id: patient_id,
        patient_id
      }
    })

    // 2. Also log in departmental chat messages for instant visibility
    await prisma.chatMessage.create({
      data: {
        sender_name: nurse_name || 'Staff Nurse',
        sender_role: 'NURSE',
        sender_dept: ward_name || 'Inpatient Ward',
        target_dept: 'General Medicine',
        patient_id,
        patient_name: patient_name || 'Inpatient',
        message: `[${urgency || 'URGENT'} ALERT] ${message} (Bed: ${bed_no || 'N/A'})`,
        is_urgent: true
      }
    })

    // 3. Log in Audit Trail
    await prisma.auditLog.create({
      data: {
        user_name: nurse_name || 'Staff Nurse',
        user_role: 'NURSE',
        action: 'DOCTOR_NOTIFIED',
        entity: 'Notification',
        entity_id: String(notification.id),
        details: `Alerted Doctor (${doctor_name || 'Attending'}) regarding Patient ${patient_id}: ${message}`
      }
    })

    return NextResponse.json({
      success: true,
      notification
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error notifying doctor:', err)
    return NextResponse.json({ detail: err.message || 'Failed to dispatch alert' }, { status: 500 })
  }
}
