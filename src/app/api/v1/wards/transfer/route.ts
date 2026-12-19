export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireRoles } from '@/lib/auth'

export async function POST(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR', 'RECEPTIONIST'])
    const body = await req.json()
    const {
      patient_id,
      patient_name,
      admission_id,
      from_ward,
      from_room,
      from_bed,
      to_ward,
      to_room,
      to_bed,
      reason,
      transferred_by
    } = body

    if (!patient_id || !from_bed || !to_bed || !to_ward) {
      return NextResponse.json(
        { detail: 'patient_id, from_bed, to_ward, and to_bed are required for transfer' },
        { status: 400 }
      )
    }

    if (from_bed === to_bed && from_ward === to_ward) {
      return NextResponse.json(
        { detail: 'Patient is already assigned to this bed.' },
        { status: 400 }
      )
    }

    // 2. Perform Transactional Transfer with atomic concurrency protection
    const result = await prisma.$transaction(async (tx) => {
      // 1. Verify target bed exists and is available inside transaction
      const targetBed = await tx.wardBed.findFirst({
        where: { ward_name: to_ward, bed_no: to_bed }
      })

      if (!targetBed) {
        throw new Error(`Target bed ${to_bed} does not exist in ${to_ward}.`)
      }

      if (targetBed.status === 'MAINTENANCE') {
        throw new Error(`Target bed ${to_bed} is unavailable — currently under maintenance.`)
      }

      if (targetBed.status === 'OCCUPIED' && targetBed.patient_id !== patient_id) {
        throw new Error(`Target bed ${to_bed} is already occupied by another patient.`)
      }

      if (targetBed.status === 'RESERVED') {
        throw new Error(`Target bed ${to_bed} is currently reserved.`)
      }

      // Check target room capacity if transferring across rooms
      const targetRoomNo = to_room || targetBed.room_no || 'Room 1'
      const isDifferentRoom = (from_ward !== to_ward) || (from_room !== targetRoomNo)
      if (isDifferentRoom) {
        const targetRoom = await tx.room.findFirst({
          where: { ward_name: to_ward, room_no: targetRoomNo }
        })
        const occupiedInTarget = await tx.wardBed.count({
          where: { ward_name: to_ward, room_no: targetRoomNo, status: 'OCCUPIED' }
        })
        const cap = targetRoom?.capacity || 4
        if (occupiedInTarget >= cap) {
          throw new Error(`Target room "${targetRoomNo}" in ${to_ward} is Full (${occupiedInTarget}/${cap} occupied). Cannot transfer patient to this room.`)
        }
      }

      // A. Release Old Bed
      await tx.wardBed.updateMany({
        where: { ward_name: from_ward, bed_no: from_bed },
        data: {
          status: 'AVAILABLE',
          patient_id: null,
          patient_name: null,
          admission_id: null,
          admission_date: null,
          doctor_name: null
        }
      })

      // B. Acquire New Bed
      const now = new Date()
      const transferDateStr = now.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
      await tx.wardBed.updateMany({
        where: { ward_name: to_ward, bed_no: to_bed },
        data: {
          ward_name: to_ward,
          room_no: to_room || targetBed.room_no || 'Room 1',
          status: 'OCCUPIED',
          patient_id,
          patient_name: patient_name || 'Inpatient',
          admission_id: admission_id || null,
          admission_date: transferDateStr
        }
      })

      // C. Update Admission Record if exists
      if (admission_id) {
        await tx.admission.updateMany({
          where: { admission_id },
          data: {
            ward_name: to_ward,
            room_no: to_room || targetBed.room_no || 'Room 1',
            bed_no: to_bed
          }
        })
      } else {
        // Fallback update by active patient_id
        await tx.admission.updateMany({
          where: {
            patient_id,
            status: { in: ['ADMITTED', 'UNDER_TREATMENT', 'OBSERVATION', 'CRITICAL'] }
          },
          data: {
            ward_name: to_ward,
            room_no: to_room || targetBed.room_no || 'Room 1',
            bed_no: to_bed
          }
        })
      }

      // D. Record Transfer History
      const transferRecord = await tx.bedTransfer.create({
        data: {
          patient_id,
          patient_name: patient_name || 'Inpatient',
          admission_id: admission_id || null,
          from_ward: from_ward || 'Unknown Ward',
          from_room: from_room || 'Room 1',
          from_bed,
          to_ward,
          to_room: to_room || targetBed.room_no || 'Room 1',
          to_bed,
          reason: reason || 'Clinical bed reallocation / condition change',
          transferred_by: transferred_by || 'Reception Staff'
        }
      })

      // E. Audit Log
      await tx.auditLog.create({
        data: {
          user_name: transferred_by || 'Reception Staff',
          user_role: 'RECEPTIONIST',
          action: 'PATIENT_BED_TRANSFER',
          entity: 'BedTransfer',
          entity_id: String(transferRecord.id),
          details: `Transferred ${patient_name || patient_id} from ${from_ward} [${from_bed}] to ${to_ward} [${to_bed}]. Reason: ${reason || 'Clinical transfer'}`
        }
      })

      // F. System Notification
      await tx.notification.create({
        data: {
          title: 'Patient Bed Transfer',
          message: `${patient_name || patient_id} was transferred from ${from_ward} (${from_bed}) to ${to_ward} (${to_bed}).`,
          type: 'ADMISSION',
          priority: 'NORMAL',
          recipient_role: 'ALL',
          related_entity: 'BedTransfer',
          related_entity_id: String(transferRecord.id),
          patient_id
        }
      })

      return { transferRecord }
    })

    return NextResponse.json({
      success: true,
      message: `Patient successfully transferred to ${to_ward} [${to_bed}]`,
      ...result
    })
  } catch (err: any) {
    console.error('Error during bed transfer:', err)
    return NextResponse.json(
      { detail: err.message || 'Bed transfer failed' },
      { status: 500 }
    )
  }
}
