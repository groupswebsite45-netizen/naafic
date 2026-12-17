export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { bed_no, ward_name, room_no, bed_type, daily_rate, status, notes } = body

    if (!bed_no || !bed_no.trim()) {
      return NextResponse.json({ detail: 'Bed number is required' }, { status: 400 })
    }

    if (!ward_name || !ward_name.trim()) {
      return NextResponse.json({ detail: 'Ward name is required' }, { status: 400 })
    }

    const cleanBedNo = bed_no.trim()
    const cleanWard = ward_name.trim()
    const cleanRoom = (room_no || 'Room 1').trim()

    // 1. Find or verify Room
    let room = await prisma.room.findFirst({
      where: {
        ward_name: cleanWard,
        room_no: cleanRoom
      }
    })

    if (!room) {
      // Find ward
      let ward = await prisma.ward.findFirst({
        where: { ward_name: cleanWard }
      })
      if (!ward) {
        ward = await prisma.ward.create({
          data: {
            ward_code: cleanWard.substring(0, 4).toUpperCase() + '-W',
            ward_name: cleanWard,
            description: `${cleanWard} Unit`,
            department: 'Inpatient',
            status: 'ACTIVE'
          }
        })
      }

      const defaultRate = cleanWard.toLowerCase().includes('vip') || (bed_type && bed_type.toLowerCase().includes('vip')) ? 85.0 : 25.0

      room = await prisma.room.create({
        data: {
          room_no: cleanRoom,
          room_name: cleanRoom,
          room_type: bed_type || 'Standard',
          daily_rate: daily_rate !== undefined ? Number(daily_rate) : defaultRate,
          ward_id: ward.id,
          ward_name: cleanWard,
          status: 'AVAILABLE'
        }
      })
    }

    const resolvedRate = daily_rate !== undefined && daily_rate !== null ? Number(daily_rate) : (room.daily_rate ?? 25.0)

    // 2. Check if Bed already exists
    const existingBed = await prisma.wardBed.findFirst({
      where: { ward_name: cleanWard, bed_no: cleanBedNo }
    })

    if (existingBed) {
      // SAFETY CHECK: If moving to MAINTENANCE, ensure bed is NOT currently OCCUPIED
      if (status === 'MAINTENANCE' && (existingBed.status === 'OCCUPIED' || existingBed.patient_id)) {
        return NextResponse.json({
          detail: 'This bed is currently occupied. Transfer or discharge the patient before placing the bed into maintenance.'
        }, { status: 400 })
      }

      // If updating status, ensure we don't accidentally wipe out an active admission unless explicitly intended
      const updated = await prisma.wardBed.update({
        where: { id: existingBed.id },
        data: {
          ward_name: cleanWard,
          room_id: room.id,
          room_no: cleanRoom,
          bed_type: bed_type || existingBed.bed_type,
          daily_rate: daily_rate !== undefined ? Number(daily_rate) : (existingBed.daily_rate ?? resolvedRate),
          status: status || existingBed.status,
          notes: notes !== undefined ? notes : existingBed.notes
        }
      })

      // Audit Log
      await prisma.auditLog.create({
        data: {
          user_name: 'Reception Staff',
          user_role: 'RECEPTIONIST',
          action: 'UPDATE_BED',
          entity: 'WardBed',
          entity_id: cleanBedNo,
          details: `Updated bed ${cleanBedNo} in ${cleanWard} (${cleanRoom}) to status ${status || existingBed.status} (rate: $${updated.daily_rate || resolvedRate}/day)`
        }
      })

      return NextResponse.json(updated)
    }

    // 3. AUTO-EXPAND CAPACITY: If adding a bed exceeds current configured capacity, seamlessly expand room capacity
    const currentBedsInRoom = await prisma.wardBed.count({
      where: {
        ward_name: cleanWard,
        room_no: cleanRoom
      }
    })

    const roomCapacity = room.capacity || 4
    if (currentBedsInRoom >= roomCapacity) {
      await prisma.room.update({
        where: { id: room.id },
        data: { capacity: currentBedsInRoom + 1 }
      })
    }

    // 4. Create new Bed
    const createdBed = await prisma.wardBed.create({
      data: {
        bed_no: cleanBedNo,
        ward_name: cleanWard,
        room_id: room.id,
        room_no: cleanRoom,
        bed_type: bed_type || 'Standard',
        daily_rate: resolvedRate,
        status: status || 'AVAILABLE',
        notes: notes || ''
      }
    })

    // Audit Log
    await prisma.auditLog.create({
      data: {
        user_name: 'Reception Staff',
        user_role: 'RECEPTIONIST',
        action: 'CREATE_BED',
        entity: 'WardBed',
        entity_id: cleanBedNo,
        details: `Created bed ${cleanBedNo} in ${cleanWard} (${cleanRoom})`
      }
    })

    return NextResponse.json(createdBed, { status: 201 })
  } catch (err: any) {
    console.error('Error creating/updating bed:', err)
    return NextResponse.json({ detail: err.message || 'Failed to save bed' }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const idParam = searchParams.get('id')
    const bedNo = searchParams.get('bed_no')
    const wardParam = searchParams.get('ward') || searchParams.get('ward_name')

    if (!idParam && (!bedNo || !bedNo.trim())) {
      return NextResponse.json({ detail: 'Bed ID or bed number is required for deletion' }, { status: 400 })
    }

    const cleanBedNo = (bedNo || '').trim()
    const bedWhere: any = {}
    if (idParam && !isNaN(Number(idParam))) {
      bedWhere.id = Number(idParam)
    } else {
      bedWhere.bed_no = cleanBedNo
      if (wardParam && wardParam.trim()) {
        bedWhere.ward_name = wardParam.trim()
      }
    }
    const bed = await prisma.wardBed.findFirst({ where: bedWhere })

    if (!bed) {
      return NextResponse.json({ detail: 'Bed not found' }, { status: 404 })
    }

    // SAFETY CHECK: Prevent deletion if bed is OCCUPIED
    if (bed.status === 'OCCUPIED') {
      return NextResponse.json({
        detail: `Cannot delete bed "${cleanBedNo}" because it is currently occupied by patient ${bed.patient_name || bed.patient_id}. Please discharge or transfer the patient before removing this bed.`
      }, { status: 400 })
    }

    await prisma.wardBed.delete({
      where: { id: bed.id }
    })

    await prisma.auditLog.create({
      data: {
        user_name: 'Reception Staff',
        user_role: 'RECEPTIONIST',
        action: 'DELETE_BED',
        entity: 'WardBed',
        entity_id: cleanBedNo,
        details: `Deleted empty bed ${cleanBedNo} from ${bed.ward_name} (${bed.room_no || 'Room 1'})`
      }
    })

    return NextResponse.json({ success: true, message: `Bed "${cleanBedNo}" deleted successfully.` })
  } catch (err: any) {
    console.error('Error deleting bed:', err)
    return NextResponse.json({ detail: err.message || 'Failed to delete bed' }, { status: 500 })
  }
}
