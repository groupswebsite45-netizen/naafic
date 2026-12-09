export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireReception } from '@/lib/auth'
import { isAdminRole, getNormalizedRole } from '@/lib/userIsolation'
import { normalizeSomaliPhone, extractSomaliSubscriberDigits } from '@/lib/somaliPhone'

export async function GET(req: Request) {
  try {
    const user = await requireReception(req)
    const { searchParams } = new URL(req.url)

    const rawName = searchParams.get('name')?.trim() || ''
    const rawPhone = searchParams.get('phone')?.trim() || ''
    const rawAgeParam = searchParams.get('age')
    const rawAge = rawAgeParam !== null && rawAgeParam.trim() !== '' ? parseInt(rawAgeParam, 10) : null
    const rawGender = searchParams.get('gender')?.trim() || ''
    const excludeId = searchParams.get('exclude_id')?.trim()

    const result = await performDuplicateCheck({
      user,
      name: rawName,
      phone: rawPhone,
      age: rawAge,
      gender: rawGender,
      excludeId
    })

    return NextResponse.json(result)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Check duplicate patient error:', err)
    return NextResponse.json({ exists: false, isDuplicate: false, error: err.message }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireReception(req)
    const body = await req.json()

    const rawName = body.name?.trim() || body.full_name?.trim() || ''
    const rawPhone = body.phone?.trim() || ''
    const rawAge = (body.age !== undefined && body.age !== null && String(body.age).trim() !== '') ? parseInt(String(body.age), 10) : null
    const rawGender = body.gender?.trim() || ''
    const excludeId = body.exclude_id || body.excludeId

    const result = await performDuplicateCheck({
      user,
      name: rawName,
      phone: rawPhone,
      age: rawAge,
      gender: rawGender,
      excludeId
    })

    return NextResponse.json(result)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Check duplicate patient error:', err)
    return NextResponse.json({ exists: false, isDuplicate: false, error: err.message }, { status: 500 })
  }
}

async function performDuplicateCheck({
  user,
  name,
  phone,
  age,
  gender,
  excludeId
}: {
  user?: any
  name: string
  phone: string
  age: number | null
  gender: string
  excludeId?: string | number | null
}) {
  const hasPhone = Boolean(phone && phone.trim().length >= 5)
  const hasIdentity = Boolean(name && name.trim().length >= 2 && age !== null && !isNaN(age) && gender)
  if (!hasPhone && !hasIdentity) {
    return { exists: false, isDuplicate: false, message: 'Insufficient patient data for duplicate check.' }
  }

  // Normalize phone if provided
  let normalizedPhone = ''
  let subscriberDigits = ''
  if (phone) {
    normalizedPhone = normalizeSomaliPhone(phone)
    subscriberDigits = extractSomaliSubscriberDigits(phone)
  }

  // Base exclusion filter if editing existing patient
  const exclusionWhere: any = {}
  if (excludeId) {
    if (!isNaN(Number(excludeId))) {
      exclusionWhere.id = { not: Number(excludeId) }
    } else {
      exclusionWhere.patient_id = { not: String(excludeId) }
    }
  }

  let matchedPatient: any = null
  let matchReason = ''
  let matchType: 'PHONE' | 'IDENTITY' = 'PHONE'

  // CHECK BY PHONE ONLY (Condition is true only for phone number, not the name)
  if (normalizedPhone || (subscriberDigits && subscriberDigits.length >= 7)) {
    const phoneConditions: any[] = []
    if (normalizedPhone) {
      phoneConditions.push({ phone: normalizedPhone })
    }
    if (subscriberDigits && subscriberDigits.length >= 7) {
      phoneConditions.push({ phone: subscriberDigits })
      phoneConditions.push({ phone: { contains: subscriberDigits } })
      // Formatted with standard Somali spaces: e.g. +252 61 511 2233 or 61 511 2233
      if (subscriberDigits.length === 9) {
        const p1 = subscriberDigits.slice(0, 2)
        const p2 = subscriberDigits.slice(2, 5)
        const p3 = subscriberDigits.slice(5)
        phoneConditions.push({ phone: `+252 ${p1} ${p2} ${p3}` })
        phoneConditions.push({ phone: `+252 ${p1} ${p2}${p3}` })
        phoneConditions.push({ phone: `0${p1} ${p2} ${p3}` })
        phoneConditions.push({ phone: `${p1} ${p2} ${p3}` })
        phoneConditions.push({ phone: `0${subscriberDigits}` })
      }
    }
    if (phone) {
      phoneConditions.push({ phone: phone })
    }

    let patientByPhone = await prisma.patient.findFirst({
      where: {
        AND: [
          exclusionWhere,
          { OR: phoneConditions }
        ]
      },
      orderBy: { id: 'desc' }
    })

    // Fallback: If spaces vary in DB, check by last 6 digits and verify digits match
    if (!patientByPhone && subscriberDigits && subscriberDigits.length >= 7) {
      const candidates = await prisma.patient.findMany({
        where: {
          AND: [
            exclusionWhere,
            { phone: { contains: subscriberDigits.slice(-6) } }
          ]
        },
        take: 10
      })
      for (const cand of candidates) {
        const candDigits = extractSomaliSubscriberDigits(cand.phone)
        if (candDigits && candDigits === subscriberDigits) {
          patientByPhone = cand
          break
        }
      }
    }

    if (patientByPhone) {
      matchedPatient = patientByPhone
      matchType = 'PHONE'
      matchReason = 'This patient is already registered in NAAFIC Hospital. Duplicate registration is not allowed.'
    }
  }

  if (!matchedPatient && hasIdentity) {
    const patientByIdentity = await prisma.patient.findFirst({
      where: {
        AND: [
          exclusionWhere,
          { full_name: name.trim(), age: age!, gender: gender.trim() }
        ]
      },
      orderBy: { id: 'desc' }
    })
    if (patientByIdentity) {
      matchedPatient = patientByIdentity
      matchType = 'IDENTITY'
      matchReason = 'This patient is already registered in NAAFIC Hospital. Duplicate registration is not allowed.'
    }
  }

  if (!matchedPatient) {
    return {
      exists: false,
      isDuplicate: false
    }
  }

  // Privacy guard: block cross-reception duplicate WITHOUT leaking private file details
  const isExternalWorkspace = Boolean(
    user &&
    !isAdminRole(user) &&
    getNormalizedRole(user) === 'RECEPTIONIST' &&
    matchedPatient.created_by_id !== user.id
  )
  if (isExternalWorkspace) {
    return {
      exists: true,
      isDuplicate: true,
      isExternalWorkspace: true,
      matchType,
      reason: 'This patient is already registered in NAAFIC Hospital. Duplicate registration is not allowed.',
      message: 'This patient is already registered in NAAFIC Hospital. Duplicate registration is not allowed.',
      existingPatient: {
        patient_id: matchedPatient.patient_id,
        patientId: matchedPatient.patient_id,
        full_name: matchedPatient.full_name,
        name: matchedPatient.full_name
      }
    }
  }

  // Fetch enriched details: latest visit, admission, and vitals
  const pid = matchedPatient.patient_id || String(matchedPatient.id)
  const [latestVisit, latestAdmission, latestVitals, totalVisitsCount, totalAppointmentsCount] = await Promise.all([
    prisma.queueVisit.findFirst({
      where: { patient_id: pid },
      orderBy: { created_at: 'desc' }
    }).catch(() => null),
    prisma.admission.findFirst({
      where: { patient_id: pid },
      orderBy: { created_at: 'desc' }
    }).catch(() => null),
    prisma.vitalSigns.findFirst({
      where: { patient_id: pid },
      orderBy: { created_at: 'desc' }
    }).catch(() => null),
    prisma.queueVisit.count({
      where: { patient_id: pid }
    }).catch(() => 0),
    prisma.appointment.count({
      where: {
        OR: [
          { patient_id: pid },
          { patient_name: matchedPatient.full_name }
        ]
      }
    }).catch(() => 0)
  ])

  const enrichedPatient = {
    ...matchedPatient,
    name: matchedPatient.full_name,
    patientId: matchedPatient.patient_id,
    bloodGroup: matchedPatient.blood_group || 'Unknown',
    patientType: matchedPatient.patient_type || 'OUTPATIENT',
    latestVisit: latestVisit ? {
      visit_id: latestVisit.visit_id || latestVisit.token_no,
      status: latestVisit.status,
      doctor: latestVisit.doctor_name,
      department: latestVisit.department,
      date: latestVisit.visit_time || latestVisit.created_at
    } : null,
    latestAdmission: latestAdmission ? {
      admission_id: latestAdmission.admission_id,
      ward: latestAdmission.ward_name,
      bed: latestAdmission.bed_no,
      status: latestAdmission.status,
      date: latestAdmission.admission_date
    } : null,
    vitals: latestVitals ? {
      bp: latestVitals.bp,
      temperature: latestVitals.temperature,
      pulse: latestVitals.pulse,
      spo2: latestVitals.spo2,
      resp_rate: latestVitals.resp_rate,
      weight: latestVitals.weight,
      height: latestVitals.height
    } : null,
    stats: {
      totalVisits: totalVisitsCount,
      totalAppointments: totalAppointmentsCount
    }
  }

  return {
    exists: true,
    isDuplicate: true,
    matchType,
    reason: matchReason,
    message: 'This patient has already been registered.',
    existingPatient: enrichedPatient
  }
}
