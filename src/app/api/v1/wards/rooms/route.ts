export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateAmount } from '@/lib/validation'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { ward_name, room_no, room_name, room_type, capacity, initial_beds, daily_rate, status, notes } = body

    if (!ward_name || !ward_name.trim()) {
      return NextResponse.json({ detail: 'Ward name is required' }, { status: 400 })
    }

    if (!room_no || !room_no.trim()) {
      return NextResponse.json({ detail: 'Room number is required' }, { status: 400 })
    }

    const cleanWard = ward_name.trim()
    const cleanRoom = room_no.trim()

    // Determine default rate based on room type / keywords if not explicitly provided
    let parsedDailyRate: number | undefined = undefined
    if (daily_rate !== undefined && daily_rate !== null && String(daily_rate).trim() !== '') {
      const rateRes = validateAmount(daily_rate, 'Daily room rate', 0)
      if (!rateRes.valid) {
        return NextResponse.json({ detail: rateRes.error }, { status: 400 })
      }
      parsedDailyRate = rateRes.value
    }
    if (parsedDailyRate == null || isNaN(parsedDailyRate)) {
      const combined = `${room_type || ''} ${cleanRoom} ${cleanWard}`.toLowerCase()
      if (combined.includes('vip')) parsedDailyRate = 85.0
      else if (combined.includes('icu') || combined.includes('critical')) parsedDailyRate = 120.0
      else if (combined.includes('semi-private')) parsedDailyRate = 50.0
      else if (combined.includes('maternity')) parsedDailyRate = 35.0
      else if (combined.includes('surgical')) parsedDailyRate = 45.0
      else if (combined.includes('pediatric')) parsedDailyRate = 30.0
      else parsedDailyRate = 25.0
    }

    // 1. Ensure Ward exists
    let ward = await prisma.ward.findFirst({
      where: { ward_name: cleanWard }
    })

    if (!ward) {
      const code = cleanWard.replace(/[^A-Za-z0-9]/g, '').substring(0, 5).toUpperCase() + '-W'
      ward = await prisma.ward.create({
        data: {
          ward_code: code,
          ward_name: cleanWard,
          description: `${cleanWard} Unit`,
          department: 'Inpatient',
          status: 'ACTIVE'
        }
      })
    }

    // 2. Case-insensitive duplicate room check within the same ward
    const existingRoomsInWard = await prisma.room.findMany({
      where: { ward_name: cleanWard }
    })
    const isDuplicateRoom = existingRoomsInWard.some(
      r => r.room_no.trim().toLowerCase() === cleanRoom.toLowerCase()
    )

    if (isDuplicateRoom) {
      return NextResponse.json(
        { detail: 'This Room already exists in the selected Ward.' },
        { status: 409 }
      )
    }

    // 3. Validate Capacity and Initial Beds
    const parsedCapacity = capacity ? Number(capacity) : (initial_beds ? Number(initial_beds) : 4)
    if (isNaN(parsedCapacity) || parsedCapacity < 1 || !Number.isInteger(parsedCapacity)) {
      return NextResponse.json({ detail: 'Room capacity must be a positive whole integer (minimum 1).' }, { status: 400 })
    }

    const bedCount = initial_beds !== undefined ? Number(initial_beds) : parsedCapacity
    if (isNaN(bedCount) || bedCount < 0 || !Number.isInteger(bedCount)) {
      return NextResponse.json({ detail: 'Initial beds count must be a positive whole integer.' }, { status: 400 })
    }

    if (bedCount > parsedCapacity) {
      return NextResponse.json({ detail: `Initial beds (${bedCount}) cannot exceed room capacity (${parsedCapacity}).` }, { status: 400 })
    }

    // 4. Create the Room
    const createdRoom = await prisma.room.create({
      data: {
        room_no: cleanRoom,
        room_name: room_name || cleanRoom,
        room_type: room_type || 'Standard',
        capacity: parsedCapacity,
        daily_rate: parsedDailyRate,
        ward_id: ward.id,
        ward_name: cleanWard,
        status: status || 'AVAILABLE',
        notes: notes || ''
      }
    })

    // 5. Create initial beds if requested
    if (bedCount > 0) {
      const wardPrefix = ward.ward_code.replace('-W', '') || cleanWard.substring(0, 3).toUpperCase()
      const existingBedsCount = await prisma.wardBed.count({
        where: { ward_name: cleanWard }
      })

      for (let i = 1; i <= bedCount; i++) {
        const bedNum = existingBedsCount + i
        const bedNo = `Bed ${String(bedNum).padStart(3, '0')}`

        // Ensure unique bed_no
        const bedExists = await prisma.wardBed.findFirst({ where: { ward_name: cleanWard, bed_no: bedNo } })
        const finalBedNo = bedExists ? `${cleanWard} - Bed ${String(bedNum).padStart(3, '0')}` : bedNo

        await prisma.wardBed.create({
          data: {
            bed_no: finalBedNo,
            ward_name: cleanWard,
            room_id: createdRoom.id,
            room_no: cleanRoom,
            bed_type: room_type || 'Standard',
            daily_rate: parsedDailyRate,
            status: 'AVAILABLE'
          }
        })
      }
    }

    // 6. Audit Log
    await prisma.auditLog.create({
      data: {
        user_name: 'Reception Staff',
        user_role: 'RECEPTIONIST',
        action: 'CREATE_ROOM',
        entity: 'Room',
        entity_id: String(createdRoom.id),
        details: `Created ${cleanRoom} in ${cleanWard} (Capacity: ${parsedCapacity}, Generated Beds: ${bedCount})`
      }
    })

    return NextResponse.json(createdRoom, { status: 201 })
  } catch (err: any) {
    console.error('Error creating room:', err)
    return NextResponse.json({ detail: err.message || 'Failed to create room' }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json()
    const { id, ward_name, room_no, room_name, room_type, capacity, daily_rate, update_beds_rate, generate_additional_beds, status, notes } = body

    if (!id && (!ward_name || !room_no)) {
      return NextResponse.json({ detail: 'Room ID or ward_name + room_no is required' }, { status: 400 })
    }

    const roomOr: any[] = []
    if (id && !isNaN(Number(id))) roomOr.push({ id: Number(id) })
    if (ward_name && room_no) roomOr.push({ ward_name: ward_name.trim(), room_no: room_no.trim() })
    const room = roomOr.length > 0
      ? await prisma.room.findFirst({
          where: { OR: roomOr },
          include: {
            ward: true,
            beds: true
          }
        })
      : null

    if (!room) {
      return NextResponse.json({ detail: 'Room not found' }, { status: 404 })
    }

    // Count existing and occupied beds in this room
    const existingBedsInRoom = await prisma.wardBed.count({
      where: {
        ward_name: room.ward_name,
        room_no: room.room_no
      }
    })

    const occupiedInRoom = await prisma.wardBed.count({
      where: {
        ward_name: room.ward_name,
        room_no: room.room_no,
        status: 'OCCUPIED'
      }
    })

    // Capacity validation & expandable capacity logic
    let updatedCapacity = room.capacity
    if (capacity !== undefined) {
      const newCap = Number(capacity)
      if (isNaN(newCap) || newCap < 1 || !Number.isInteger(newCap)) {
        return NextResponse.json({ detail: 'Room capacity must be a positive whole integer (minimum 1).' }, { status: 400 })
      }

      // 1. Cannot reduce capacity below number of existing beds in room
      if (newCap < existingBedsInRoom) {
        return NextResponse.json({
          detail: `Cannot reduce room capacity to ${newCap} because ${existingBedsInRoom} bed(s) currently exist in this room. Please delete unused available beds first.`
        }, { status: 400 })
      }

      // 2. Cannot reduce capacity below occupied beds count
      if (newCap < occupiedInRoom) {
        return NextResponse.json({
          detail: `Cannot reduce room capacity to ${newCap} because ${occupiedInRoom} bed(s) are currently occupied by patients. Discharge or transfer patients first.`
        }, { status: 400 })
      }

      // 3. If capacity increased and generate_additional_beds is requested, safely create extra beds
      if (newCap > existingBedsInRoom && generate_additional_beds) {
        const delta = newCap - existingBedsInRoom
        const wardPrefix = room.ward?.ward_code.replace('-W', '') || room.ward_name.substring(0, 3).toUpperCase()
        const totalWardsBeds = await prisma.wardBed.count({ where: { ward_name: room.ward_name } })

        for (let i = 1; i <= delta; i++) {
          const bedNum = totalWardsBeds + i
          const bedNo = `Bed ${String(bedNum).padStart(3, '0')}`
          const bedExists = await prisma.wardBed.findFirst({ where: { ward_name: room.ward_name, bed_no: bedNo } })
          const finalBedNo = bedExists ? `${room.ward_name} - Bed ${String(bedNum).padStart(3, '0')}` : bedNo

          await prisma.wardBed.create({
            data: {
              bed_no: finalBedNo,
              ward_name: room.ward_name,
              room_id: room.id,
              room_no: room.room_no,
              bed_type: room_type || room.room_type || 'Standard',
              daily_rate: daily_rate !== undefined ? Number(daily_rate) : (room.daily_rate ?? 25.0),
              status: 'AVAILABLE'
            }
          })
        }
      }

      updatedCapacity = newCap
    }

    const parsedDailyRate = daily_rate !== undefined ? Number(daily_rate) : room.daily_rate

    const updated = await prisma.room.update({
      where: { id: room.id },
      data: {
        room_name: room_name !== undefined ? room_name.trim() : room.room_name,
        room_type: room_type || room.room_type,
        capacity: updatedCapacity,
        daily_rate: parsedDailyRate,
        status: status || room.status,
        notes: notes !== undefined ? notes : room.notes
      }
    })

    // If room daily rate was updated and update_beds_rate is true (or default true), update beds in this room
    if (daily_rate !== undefined && (update_beds_rate === undefined || update_beds_rate === true)) {
      await prisma.wardBed.updateMany({
        where: { ward_name: room.ward_name, room_no: room.room_no },
        data: { daily_rate: Number(daily_rate) }
      })
    }

    await prisma.auditLog.create({
      data: {
        user_name: 'Reception Staff',
        user_role: 'RECEPTIONIST',
        action: 'UPDATE_ROOM',
        entity: 'Room',
        entity_id: String(room.id),
        details: `Updated ${room.room_no} in ${room.ward_name} (Capacity: ${updatedCapacity})`
      }
    })

    return NextResponse.json(updated)
  } catch (err: any) {
    console.error('Error updating room:', err)
    return NextResponse.json({ detail: err.message || 'Failed to update room' }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')
    const wardName = searchParams.get('ward')
    const roomNo = searchParams.get('room_no')

    if (!id && (!wardName || !roomNo)) {
      return NextResponse.json({ detail: 'Room ID or ward + room_no is required' }, { status: 400 })
    }

    const delRoomOr: any[] = []
    if (id && !isNaN(Number(id))) delRoomOr.push({ id: Number(id) })
    if (wardName && roomNo) delRoomOr.push({ ward_name: wardName.trim(), room_no: roomNo.trim() })
    const room = delRoomOr.length > 0
      ? await prisma.room.findFirst({ where: { OR: delRoomOr } })
      : null

    const targetWard = room?.ward_name || wardName?.trim()
    const targetRoom = room?.room_no || roomNo?.trim()

    if (!targetWard || !targetRoom) {
      return NextResponse.json({ detail: 'Room not found' }, { status: 404 })
    }

    // SAFETY CHECK: Ensure no bed in this room is OCCUPIED
    const occupiedInRoom = await prisma.wardBed.count({
      where: {
        ward_name: targetWard,
        room_no: targetRoom,
        status: 'OCCUPIED'
      }
    })

    if (occupiedInRoom > 0) {
      return NextResponse.json({
        detail: `Cannot delete room "${targetRoom}" because it currently has ${occupiedInRoom} occupied bed(s) with admitted inpatients. Please transfer or discharge patients first.`
      }, { status: 400 })
    }

    // Safe delete
    await prisma.$transaction(async (tx) => {
      await tx.wardBed.deleteMany({
        where: {
          ward_name: targetWard,
          room_no: targetRoom
        }
      })

      if (room) {
        await tx.room.delete({
          where: { id: room.id }
        })
      }
    })

    await prisma.auditLog.create({
      data: {
        user_name: 'Reception Staff',
        user_role: 'RECEPTIONIST',
        action: 'DELETE_ROOM',
        entity: 'Room',
        entity_id: String(room?.id || targetRoom),
        details: `Deleted room ${targetRoom} and its unassigned beds in ${targetWard}`
      }
    })

    return NextResponse.json({ success: true, message: `Room "${targetRoom}" deleted successfully.` })
  } catch (err: any) {
    console.error('Error deleting room:', err)
    return NextResponse.json({ detail: err.message || 'Failed to delete room' }, { status: 500 })
  }
}
