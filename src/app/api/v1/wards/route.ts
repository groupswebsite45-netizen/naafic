export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateNonNumericText } from '@/lib/validation'
import { getCurrentUser } from '@/lib/auth'
import { isAdminRole, getNormalizedRole, getStaffNameVariants, getReceptionistOwnedPatientIds } from '@/lib/userIsolation'

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser(req)
    let ownedPatientSet: Set<string> | null = null
    let doctorVariants: string[] | null = null
    const userRole = user ? getNormalizedRole(user) : ''
    if (user && !isAdminRole(user)) {
      if (userRole === 'RECEPTIONIST') {
        ownedPatientSet = new Set(await getReceptionistOwnedPatientIds(user.id))
      } else if (userRole === 'DOCTOR') {
        doctorVariants = getStaffNameVariants(user)
      }
    }
    const { searchParams } = new URL(req.url)
    const wardParam = searchParams.get('ward')
    const roomParam = searchParams.get('room')
    const statusParam = searchParams.get('status')
    const search = searchParams.get('search')?.toLowerCase()

    // 1. Fetch DB Wards, Rooms, and WardBeds
    const dbWards = await prisma.ward.findMany({
      include: {
        rooms: {
          include: {
            beds: true
          },
          orderBy: { room_no: 'asc' }
        }
      },
      orderBy: { ward_name: 'asc' }
    })

    // Fetch all rooms directly as well to ensure all standalone or preconfigured rooms are captured
    const allDbRooms = await prisma.room.findMany({
      orderBy: [{ ward_name: 'asc' }, { room_no: 'asc' }]
    })

    const allBeds = await prisma.wardBed.findMany({
      orderBy: [{ ward_name: 'asc' }, { room_no: 'asc' }, { bed_no: 'asc' }]
    })

    // Also fetch all active admissions to ensure bed-patient sync is 100% accurate
    const activeAdmissions = await prisma.admission.findMany({
      where: {
        status: { in: ['ADMITTED', 'UNDER_TREATMENT', 'OBSERVATION', 'CRITICAL'] }
      }
    })
    const admissionByBed = new Map<string, any>()
    for (const adm of activeAdmissions) {
      if (adm.bed_no) {
        const wKey = (adm.ward_name || (adm as any).ward || '').trim().toLowerCase()
        const bKey = adm.bed_no.trim().toLowerCase()
        admissionByBed.set(`${wKey}::${bKey}`, adm)
      }
    }

    // Helper to determine reasonable default daily rate if not explicitly set
    const getRoomDefaultRate = (roomType?: string | null, roomNo?: string | null, wardName?: string | null): number => {
      const combined = `${roomType || ''} ${roomNo || ''} ${wardName || ''}`.toLowerCase()
      if (combined.includes('vip')) return 85.0
      if (combined.includes('icu') || combined.includes('critical')) return 120.0
      if (combined.includes('semi-private')) return 50.0
      if (combined.includes('maternity')) return 35.0
      if (combined.includes('surgical')) return 45.0
      if (combined.includes('pediatric')) return 30.0
      if (combined.includes('isolation')) return 60.0
      return 25.0
    }

    // Combine into robust hierarchical structure
    const wardMap = new Map<string, {
      id?: number
      code: string
      name: string
      description: string
      department: string
      status: string
      rooms: Map<string, {
        id?: number
        roomNo: string
        roomName: string
        roomType: string
        capacity: number
        dailyRate: number
        status: string
        notes?: string
        beds: any[]
      }>
    }>()

    // Seed/Populate from dbWards
    for (const w of dbWards) {
      if (!wardMap.has(w.ward_name)) {
        wardMap.set(w.ward_name, {
          id: w.id,
          code: w.ward_code,
          name: w.ward_name,
          description: w.description || '',
          department: w.department || 'Inpatient',
          status: w.status,
          rooms: new Map()
        })
      }
      const wEntry = wardMap.get(w.ward_name)!
      for (const r of w.rooms) {
        if (!wEntry.rooms.has(r.room_no)) {
          const rate = r.daily_rate != null ? Number(r.daily_rate) : getRoomDefaultRate(r.room_type, r.room_no, w.ward_name)
          wEntry.rooms.set(r.room_no, {
            id: r.id,
            roomNo: r.room_no,
            roomName: r.room_name || r.room_no,
            roomType: r.room_type || 'Standard',
            capacity: (r as any).capacity || 4,
            dailyRate: rate,
            status: r.status || 'AVAILABLE',
            notes: r.notes || '',
            beds: []
          })
        }
      }
    }

    // Also populate from allDbRooms in case room exists without explicit ward relation
    for (const r of allDbRooms) {
      const wardName = r.ward_name || 'General Ward'
      if (!wardMap.has(wardName)) {
        const generatedCode = wardName.replace(/[^A-Za-z0-9]/g, '').substring(0, 4).toUpperCase() + '-W'
        wardMap.set(wardName, {
          code: generatedCode,
          name: wardName,
          description: `${wardName} Inpatient Unit`,
          department: 'Inpatient',
          status: 'ACTIVE',
          rooms: new Map()
        })
      }
      const wEntry = wardMap.get(wardName)!
      if (!wEntry.rooms.has(r.room_no)) {
        const rate = r.daily_rate != null ? Number(r.daily_rate) : getRoomDefaultRate(r.room_type, r.room_no, wardName)
        wEntry.rooms.set(r.room_no, {
          id: r.id,
          roomNo: r.room_no,
          roomName: r.room_name || r.room_no,
          roomType: r.room_type || 'Standard',
          capacity: r.capacity || 4,
          dailyRate: rate,
          status: r.status || 'AVAILABLE',
          notes: r.notes || '',
          beds: []
        })
      }
    }

    // Now populate beds into the wards/rooms
    for (const b of allBeds) {
      const wardName = b.ward_name || 'General Ward'
      const roomNo = b.room_no || 'Room 1'

      if (!wardMap.has(wardName)) {
        const generatedCode = wardName.replace(/[^A-Za-z0-9]/g, '').substring(0, 4).toUpperCase() + '-W'
        wardMap.set(wardName, {
          code: generatedCode,
          name: wardName,
          description: `${wardName} Inpatient Unit`,
          department: 'Inpatient',
          status: 'ACTIVE',
          rooms: new Map()
        })
      }

      const wEntry = wardMap.get(wardName)!
      if (!wEntry.rooms.has(roomNo)) {
        const rate = getRoomDefaultRate(b.bed_type, roomNo, wardName)
        wEntry.rooms.set(roomNo, {
          roomNo: roomNo,
          roomName: roomNo,
          roomType: b.bed_type || 'Standard',
          capacity: 4,
          dailyRate: rate,
          status: 'AVAILABLE',
          beds: []
        })
      }

      const parentRoom = wEntry.rooms.get(roomNo)
      const bedDailyRate = b.daily_rate != null ? Number(b.daily_rate) : (parentRoom?.dailyRate ?? 25.0)

      const activeAdm = admissionByBed.get(`${wardName.trim().toLowerCase()}::${b.bed_no.trim().toLowerCase()}`)
      const occPid = b.patient_id || activeAdm?.patient_id || null
      const occDoc = b.doctor_name || activeAdm?.attending_doctor || null
      let hideOccupantDetails = false
      if (b.status === 'OCCUPIED' && user && !isAdminRole(user)) {
        if (ownedPatientSet) {
          const isMine = (occPid && ownedPatientSet.has(occPid)) || (activeAdm?.created_by_id === user.id)
          if (!isMine) hideOccupantDetails = true
        } else if (doctorVariants) {
          const isMine = (occDoc && doctorVariants.includes(occDoc)) || (activeAdm?.created_by_id === user.id)
          if (!isMine) hideOccupantDetails = true
        }
      }

      const normalizedBedStatus = String(b.status || 'AVAILABLE').trim().toUpperCase()
      const enrichedBed = {
        ...b,
        status: normalizedBedStatus,
        ward_name: wardName,
        room_no: roomNo,
        daily_rate: bedDailyRate,
        dailyRate: bedDailyRate,
        patient_id: hideOccupantDetails ? null : occPid,
        patient_name: hideOccupantDetails ? 'Occupied (Private Workspace)' : (b.patient_name || activeAdm?.patient_name || null),
        admission_id: hideOccupantDetails ? null : (b.admission_id || activeAdm?.admission_id || null),
        admission_date: hideOccupantDetails ? null : (b.admission_date || activeAdm?.admission_date || null),
        doctor_name: hideOccupantDetails ? null : occDoc,
        diagnosis: hideOccupantDetails ? null : (activeAdm?.diagnosis || null),
        admission_reason: hideOccupantDetails ? null : (activeAdm?.admission_reason || null),
        is_private_occupant: hideOccupantDetails
      }

      wEntry.rooms.get(roomNo)!.beds.push(enrichedBed)
    }

    // Convert map to array and apply filters if any
    let resultWards = Array.from(wardMap.values()).map(w => {
      const roomsArray = Array.from(w.rooms.values()).map(r => {
        let beds = r.beds
        if (statusParam && statusParam !== 'ALL') {
          beds = beds.filter(b => b.status === statusParam)
        }
        if (search) {
          beds = beds.filter(b => 
            b.bed_no.toLowerCase().includes(search) ||
            (b.patient_name && b.patient_name.toLowerCase().includes(search)) ||
            (b.patient_id && b.patient_id.toLowerCase().includes(search)) ||
            (b.doctor_name && b.doctor_name.toLowerCase().includes(search)) ||
            r.roomNo.toLowerCase().includes(search)
          )
        }

        const totalB = r.beds.length
        const availB = r.beds.filter(b => String(b.status || '').toUpperCase() === 'AVAILABLE').length
        const occB = r.beds.filter(b => String(b.status || '').toUpperCase() === 'OCCUPIED').length
        const maintB = r.beds.filter(b => String(b.status || '').toUpperCase() === 'MAINTENANCE').length
        const resB = r.beds.filter(b => String(b.status || '').toUpperCase() === 'RESERVED').length
        const roomCap = r.capacity || totalB || 4

        const isRoomFull = (occB >= roomCap) || (availB === 0 && totalB > 0)
        let roomStatusText = `${occB} / ${roomCap} Occupied`
        if (occB >= roomCap && roomCap > 0) {
          roomStatusText = 'FULL'
        } else if (occB === 0) {
          roomStatusText = 'EMPTY / AVAILABLE'
        }

        return {
          id: r.id,
          roomNo: r.roomNo,
          roomName: r.roomName,
          roomType: r.roomType,
          capacity: roomCap,
          daily_rate: r.dailyRate,
          dailyRate: r.dailyRate,
          status: isRoomFull ? 'FULL' : (maintB === totalB && totalB > 0 ? 'MAINTENANCE' : r.status || 'AVAILABLE'),
          statusText: roomStatusText,
          isFull: isRoomFull,
          notes: r.notes,
          totalBeds: totalB,
          availableBeds: availB,
          occupiedBeds: occB,
          maintenanceBeds: maintB,
          reservedBeds: resB,
          beds
        }
      })

      // Ward-level aggregates
      const allWardBeds = roomsArray.flatMap(r => r.beds)
      const totalB = allWardBeds.length
      const availB = allWardBeds.filter(b => String(b.status || '').toUpperCase() === 'AVAILABLE').length
      const occB = allWardBeds.filter(b => String(b.status || '').toUpperCase() === 'OCCUPIED').length
      const maintB = allWardBeds.filter(b => String(b.status || '').toUpperCase() === 'MAINTENANCE').length
      const resB = allWardBeds.filter(b => String(b.status || '').toUpperCase() === 'RESERVED').length

      return {
        id: w.id,
        code: w.code,
        name: w.name,
        description: w.description,
        department: w.department,
        status: w.status,
        totalRooms: roomsArray.length,
        totalBeds: totalB,
        availableBeds: availB,
        occupiedBeds: occB,
        maintenanceBeds: maintB,
        reservedBeds: resB,
        occupancyRate: totalB > 0 ? Math.round((occB / totalB) * 100) : 0,
        rooms: roomsArray
      }
    })

    if (wardParam && wardParam !== 'ALL') {
      resultWards = resultWards.filter(w => w.name === wardParam)
    }

    if (roomParam && roomParam !== 'ALL') {
      resultWards = resultWards.map(w => ({
        ...w,
        rooms: w.rooms.filter(r => r.roomNo === roomParam)
      })).filter(w => w.rooms.length > 0)
    }

    // Global Stats
    const flatBeds = allBeds
    const totalBeds = flatBeds.length
    const occupiedBeds = flatBeds.filter(b => b.status === 'OCCUPIED').length
    const availableBeds = flatBeds.filter(b => b.status === 'AVAILABLE').length
    const maintenanceBeds = flatBeds.filter(b => b.status === 'MAINTENANCE').length
    const reservedBeds = flatBeds.filter(b => b.status === 'RESERVED').length
    const totalRooms = Array.from(wardMap.values()).reduce((acc, w) => acc + w.rooms.size, 0)
    const totalWards = wardMap.size

    return NextResponse.json({
      wards: resultWards,
      rawBeds: allBeds,
      stats: {
        totalWards,
        totalRooms,
        totalBeds,
        available: availableBeds,
        occupied: occupiedBeds,
        maintenance: maintenanceBeds,
        reserved: reservedBeds,
        occupancyRate: totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0
      }
    })
  } catch (err: any) {
    console.error('Error fetching wards hierarchy:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch wards and rooms' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { ward_name, ward_code, description, department, status } = body

    const wardNameRes = validateNonNumericText(ward_name, 'Ward name', 2, 100, true)
    if (!wardNameRes.valid) {
      return NextResponse.json({ detail: wardNameRes.error }, { status: 400 })
    }

    const cleanName = wardNameRes.value
    if (cleanName.length < 2 || cleanName.length > 100) {
      return NextResponse.json({ detail: 'Ward name must be between 2 and 100 characters' }, { status: 400 })
    }

    const cleanCode = (ward_code || cleanName.replace(/[^A-Za-z0-9]/g, '').substring(0, 5).toUpperCase() + '-W').trim()

    // 1. CASE-INSENSITIVE UNIQUE WARD NAME CHECK
    const allExistingWards = await prisma.ward.findMany()
    const duplicateWard = allExistingWards.find(
      w => w.ward_name.trim().toLowerCase() === cleanName.toLowerCase() ||
           w.ward_code.trim().toLowerCase() === cleanCode.toLowerCase()
    )

    if (duplicateWard) {
      return NextResponse.json(
        { detail: 'This Ward already exists. Please use a different Ward name.' },
        { status: 409 }
      )
    }

    const created = await prisma.ward.create({
      data: {
        ward_code: cleanCode,
        ward_name: cleanName,
        description: description || `Inpatient ward for ${department || 'general care'}`,
        department: department || 'Inpatient',
        status: status || 'ACTIVE'
      }
    })

    // Also record audit log
    await prisma.auditLog.create({
      data: {
        user_name: 'Reception Staff',
        user_role: 'RECEPTIONIST',
        action: 'CREATE_WARD',
        entity: 'Ward',
        entity_id: String(created.id),
        details: `Created new ward ${cleanName} (${cleanCode}) in ${department || 'Inpatient'}`
      }
    })

    return NextResponse.json(created, { status: 201 })
  } catch (err: any) {
    console.error('Error creating ward:', err)
    return NextResponse.json({ detail: err.message || 'Failed to create ward' }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json()
    const { id, ward_name, ward_code, description, department, status } = body

    if (!id && !ward_name) {
      return NextResponse.json({ detail: 'Ward ID or name is required for update' }, { status: 400 })
    }

    const wardOr: any[] = []
    if (id && !isNaN(Number(id))) wardOr.push({ id: Number(id) })
    if (ward_name && String(ward_name).trim()) wardOr.push({ ward_name: String(ward_name).trim() })
    const existingWard = wardOr.length > 0
      ? await prisma.ward.findFirst({ where: { OR: wardOr } })
      : null

    if (!existingWard) {
      return NextResponse.json({ detail: 'Ward not found' }, { status: 404 })
    }

    const updated = await prisma.ward.update({
      where: { id: existingWard.id },
      data: {
        ward_code: ward_code ? ward_code.trim() : existingWard.ward_code,
        ward_name: ward_name ? ward_name.trim() : existingWard.ward_name,
        description: description !== undefined ? description : existingWard.description,
        department: department !== undefined ? department : existingWard.department,
        status: status || existingWard.status
      }
    })

    await prisma.auditLog.create({
      data: {
        user_name: 'Reception Staff',
        user_role: 'RECEPTIONIST',
        action: 'UPDATE_WARD',
        entity: 'Ward',
        entity_id: String(existingWard.id),
        details: `Updated ward details for ${updated.ward_name}`
      }
    })

    return NextResponse.json(updated)
  } catch (err: any) {
    console.error('Error updating ward:', err)
    return NextResponse.json({ detail: err.message || 'Failed to update ward' }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')
    const wardName = searchParams.get('name')

    if (!id && !wardName) {
      return NextResponse.json({ detail: 'Ward ID or name is required for deletion' }, { status: 400 })
    }

    const delWardOr: any[] = []
    if (id && !isNaN(Number(id))) delWardOr.push({ id: Number(id) })
    if (wardName && wardName.trim()) delWardOr.push({ ward_name: wardName.trim() })
    const ward = delWardOr.length > 0
      ? await prisma.ward.findFirst({ where: { OR: delWardOr } })
      : null

    const targetWardName = ward?.ward_name || wardName?.trim()

    if (!targetWardName) {
      return NextResponse.json({ detail: 'Ward not found' }, { status: 404 })
    }

    // SAFETY CHECK: Prevent deletion if any bed in this ward is OCCUPIED
    const occupiedBedsCount = await prisma.wardBed.count({
      where: {
        ward_name: targetWardName,
        status: 'OCCUPIED'
      }
    })

    if (occupiedBedsCount > 0) {
      return NextResponse.json({
        detail: `Cannot delete ward "${targetWardName}" because it currently contains ${occupiedBedsCount} occupied bed(s) with active inpatients. Please discharge or transfer all patients before removing this ward.`
      }, { status: 400 })
    }

    // Safe deletion inside transaction
    await prisma.$transaction(async (tx) => {
      // 1. Delete associated beds
      await tx.wardBed.deleteMany({
        where: { ward_name: targetWardName }
      })

      // 2. Delete associated rooms
      await tx.room.deleteMany({
        where: { ward_name: targetWardName }
      })

      // 3. Delete ward record if in DB
      if (ward) {
        await tx.ward.delete({
          where: { id: ward.id }
        })
      }
    })

    await prisma.auditLog.create({
      data: {
        user_name: 'Reception Staff',
        user_role: 'RECEPTIONIST',
        action: 'DELETE_WARD',
        entity: 'Ward',
        entity_id: String(ward?.id || targetWardName),
        details: `Safely deleted empty ward "${targetWardName}" and its unassigned rooms/beds`
      }
    })

    return NextResponse.json({ success: true, message: `Ward "${targetWardName}" deleted successfully.` })
  } catch (err: any) {
    console.error('Error deleting ward:', err)
    return NextResponse.json({ detail: err.message || 'Failed to delete ward' }, { status: 500 })
  }
}
