export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireReception, forbidAdminMutation } from '@/lib/auth'
import { validatePatientName, validateAndNormalizePatientAge, formatPatientAge, validatePhone, validatePatientId, validateNonNumericText, validateBloodPressure, validateVitalSign, validateBodyMetric } from '@/lib/validation'
import { checkGlobalPhoneUniqueness } from '@/lib/phoneUniqueness'
import { isAdminRole, getNormalizedRole, getDoctorOwnedPatientIds } from '@/lib/userIsolation'

const VALID_BLOOD_GROUPS = ['Unknown', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
const VALID_GENDERS = ['Male', 'Female', 'Other']
const VALID_PATIENT_TYPES = ['OUTPATIENT', 'INPATIENT']

export async function GET(req: Request) {
  try {
    const user = await requireReception(req)
    const { searchParams } = new URL(req.url)
    const search = searchParams.get('search')?.trim()
    const type = searchParams.get('type') // ALL | OUTPATIENT | INPATIENT
    const status = searchParams.get('status') // ALL | ACTIVE | DISCHARGED
    const rawSkip = parseInt(searchParams.get('skip') || '0', 10)
    const rawLimit = parseInt(searchParams.get('limit') || '500', 10)

    const skip = Math.max(0, isNaN(rawSkip) ? 0 : rawSkip)
    const limit = Math.min(500, Math.max(1, isNaN(rawLimit) ? 500 : rawLimit))

    const eligibleInpatient = searchParams.get('eligible_inpatient') === 'true' || searchParams.get('eligible_for_admission') === 'true'

    const andConditions: any[] = []

    // Strict Per-User Workspace Isolation (Admin retains full hospital-wide visibility)
    if (!isAdminRole(user)) {
      const role = getNormalizedRole(user)
      if (role === 'RECEPTIONIST') {
        andConditions.push({ created_by_id: user.id })
      } else if (role === 'DOCTOR') {
        const docOwnedIds = await getDoctorOwnedPatientIds(user)
        andConditions.push({ patient_id: { in: docOwnedIds.length > 0 ? docOwnedIds : ['__NONE__'] } })
      }
    }

    if (eligibleInpatient) {
      andConditions.push({ patient_type: 'INPATIENT' })
      const activeAdmissions = await prisma.admission.findMany({
        where: { status: { in: ['ADMITTED', 'UNDER_TREATMENT', 'OBSERVATION', 'CRITICAL'] } },
        select: { patient_id: true }
      })
      const occupiedPatientIds = activeAdmissions.map(a => a.patient_id).filter(Boolean)
      if (occupiedPatientIds.length > 0) {
        andConditions.push({ patient_id: { notIn: occupiedPatientIds } })
      }
    } else if (type && type !== 'ALL') {
      const upperType = type.toUpperCase()
      if (VALID_PATIENT_TYPES.includes(upperType)) {
        andConditions.push({ patient_type: upperType })
      }
    }

    if (search) {
      andConditions.push({
        OR: [
          { full_name: { contains: search } },
          { patient_id: { contains: search } },
          { phone: { contains: search } },
          { assigned_doctor: { contains: search } }
        ]
      })
    }

    const where: any = andConditions.length > 0 ? { AND: andConditions } : {}

    const patients = await prisma.patient.findMany({
      where,
      skip,
      take: limit,
      orderBy: { id: 'desc' }
    })

    // Fetch active admissions, visits, and vital signs for each patient safely
    const patientIds = patients.map(p => p.patient_id).filter(Boolean)
    const [admissions, visits, vitalsList] = await Promise.all([
      prisma.admission.findMany({
        where: { patient_id: { in: patientIds } },
        orderBy: { created_at: 'desc' }
      }).catch(() => []),
      prisma.queueVisit.findMany({
        where: { patient_id: { in: patientIds } },
        orderBy: { created_at: 'desc' }
      }).catch(() => []),
      prisma.vitalSigns.findMany({
        where: { patient_id: { in: patientIds } },
        orderBy: { created_at: 'desc' }
      }).catch(() => [])
    ])

    const admissionsByPatient: Record<string, any> = {}
    for (const adm of admissions) {
      if (!admissionsByPatient[adm.patient_id]) {
        admissionsByPatient[adm.patient_id] = adm
      }
    }

    const visitsByPatient: Record<string, any> = {}
    for (const v of visits) {
      if (!visitsByPatient[v.patient_id || '']) {
        visitsByPatient[v.patient_id || ''] = v
      }
    }

    const vitalsByPatient: Record<string, any> = {}
    for (const vit of vitalsList) {
      if (!vitalsByPatient[vit.patient_id]) {
        vitalsByPatient[vit.patient_id] = vit
      }
    }

    const enriched = patients.map(p => {
      const pid = p.patient_id || String(p.id)
      const latestAdmission = admissionsByPatient[pid] || admissionsByPatient[p.patient_id]
      const latestVisit = visitsByPatient[pid] || visitsByPatient[p.patient_id]
      const latestVitalsRecord = vitalsByPatient[pid] || vitalsByPatient[p.patient_id]
      const patientType = (p.patient_type || 'OUTPATIENT').toUpperCase() === 'INPATIENT' ? 'INPATIENT' : 'OUTPATIENT'

      let careStatus = 'Active'
      if (patientType === 'INPATIENT') {
        careStatus = latestAdmission ? latestAdmission.status : 'Admitted'
      } else {
        careStatus = latestVisit ? latestVisit.status : 'Registered'
      }

      // Consolidate vitals from VitalSigns table or queueVisit fallback
      const consolidatedVitals = latestVitalsRecord ? {
        bp: latestVitalsRecord.bp,
        temperature: latestVitalsRecord.temperature,
        pulse: latestVitalsRecord.pulse,
        spo2: latestVitalsRecord.spo2,
        resp_rate: latestVitalsRecord.resp_rate,
        weight: latestVitalsRecord.weight,
        height: latestVitalsRecord.height,
        notes: latestVitalsRecord.notes,
        recorded_by: latestVitalsRecord.recorded_by,
        created_at: latestVitalsRecord.created_at
      } : (latestVisit && (latestVisit.bp || latestVisit.temperature || latestVisit.pulse || latestVisit.spo2)) ? {
        bp: latestVisit.bp,
        temperature: latestVisit.temperature,
        pulse: latestVisit.pulse,
        spo2: latestVisit.spo2,
        resp_rate: latestVisit.resp_rate,
        weight: latestVisit.weight,
        height: latestVisit.height,
        notes: latestVisit.chief_complaint,
        recorded_by: 'Triage / Reception',
        created_at: latestVisit.created_at
      } : null

      return {
        ...p,
        name: p.full_name || (p as any).name || 'Patient',
        full_name: p.full_name || (p as any).name || 'Patient',
        age_unit: p.age_unit || 'Years',
        age_months: p.age_months ?? null,
        age_display: formatPatientAge(p),
        patient_id: p.patient_id,
        patientId: p.patient_id,
        blood_group: p.blood_group || 'Unknown',
        bloodGroup: p.blood_group || 'Unknown',
        patient_type: patientType,
        patientType: patientType,
        current_visit_id: latestVisit?.visit_id || latestVisit?.token_no || null,
        current_admission_id: latestAdmission?.admission_id || null,
        ward: latestAdmission?.ward_name || null,
        bed: latestAdmission?.bed_no || null,
        status: careStatus,
        last_visit_date: latestVisit?.visit_time || null,
        admission_date: latestAdmission?.admission_date || null,
        vitals: consolidatedVitals
      }
    })

    // Apply status filter if requested
    let result = enriched
    if (status && status !== 'ALL') {
      if (status.toUpperCase() === 'DISCHARGED') {
        result = enriched.filter(p => p.status === 'DISCHARGED' || p.status === 'Discharged')
      } else if (status.toUpperCase() === 'ACTIVE') {
        result = enriched.filter(p => p.status !== 'DISCHARGED' && p.status !== 'Discharged' && p.status !== 'Cancelled')
      }
    }

    return NextResponse.json(result)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('List patients error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireReception(req)
    forbidAdminMutation(user)
    const body = await req.json()
    const {
      patient_id,
      patientId,
      full_name,
      name,
      phone,
      blood_group,
      bloodGroup,
      age,
      age_unit,
      ageUnit,
      age_months,
      ageMonths,
      gender,
      address,
      assigned_doctor,
      doctor,
      patient_type,
      allergies,
      medical_history,
      vitals
    } = body

    // Name validation
    const nameRes = validatePatientName(full_name || name)
    if (!nameRes.valid) {
      return NextResponse.json({ detail: nameRes.error }, { status: 400 })
    }
    const fullName = nameRes.value

    // Age validation: supports Adults (Years), Children, Infants (Months / 0 Years), and Newborns (Days)
    const ageRes = validateAndNormalizePatientAge(age, age_unit ?? ageUnit, age_months ?? ageMonths)
    if (!ageRes.valid) {
      return NextResponse.json({ detail: ageRes.error }, { status: 400 })
    }
    const validatedAge = ageRes.value.age
    const validatedAgeUnit = ageRes.value.age_unit
    const validatedAgeMonths = ageRes.value.age_months
    const validatedAgeDisplay = ageRes.value.age_display

    // Gender validation
    const cleanGender = gender ? String(gender).trim() : 'Male'
    const finalGender = VALID_GENDERS.includes(cleanGender) ? cleanGender : 'Other'

    // Blood group validation
    const rawBlood = (blood_group || bloodGroup || 'Unknown').trim()
    const finalBlood = VALID_BLOOD_GROUPS.includes(rawBlood) ? rawBlood : 'Unknown'

    // Patient type validation
    const rawType = (patient_type || body.patientType || 'OUTPATIENT').trim().toUpperCase()
    const finalType = VALID_PATIENT_TYPES.includes(rawType) ? rawType : 'OUTPATIENT'

    // Somali Phone validation & global uniqueness check
    let cleanPhone: string | null = null
    if (phone && String(phone).trim() !== '') {
      const phoneRes = validatePhone(phone, false)
      if (!phoneRes.valid) {
        return NextResponse.json({ detail: phoneRes.error }, { status: 400 })
      }
      cleanPhone = phoneRes.value
      
      const uniqueness = await checkGlobalPhoneUniqueness(cleanPhone)
      if (uniqueness.isDuplicate) {
        if (uniqueness.entityType === 'Patient') {
          const existingPat = await prisma.patient.findFirst({
            where: {
              OR: [
                { patient_id: String(uniqueness.id) },
                { id: isNaN(Number(uniqueness.id)) ? -1 : Number(uniqueness.id) }
              ]
            }
          })
          return NextResponse.json(
            {
              code: 'DUPLICATE_PATIENT_GLOBAL',
              detail: 'This patient is already registered in NAAFIC Hospital. Duplicate registration is not allowed.',
              message: 'This patient is already registered in NAAFIC Hospital. Duplicate registration is not allowed.',
              isDuplicate: true,
              matchType: 'PHONE',
              existingPatient: existingPat ? { patient_id: existingPat.patient_id, full_name: existingPat.full_name } : null
            },
            { status: 409 }
          )
        }
        return NextResponse.json(
          { detail: `This phone number is already registered to a ${uniqueness.entityType} (${uniqueness.name}).` },
          { status: 400 }
        )
      }
    }

    // GLOBAL DUPLICATE IDENTITY CHECK across ALL reception desks (even when phone is omitted or changed)
    const existingByIdentity = await prisma.patient.findFirst({
      where: {
        full_name: fullName,
        age: validatedAge,
        ...(validatedAge === 0 && validatedAgeMonths !== null ? { age_months: validatedAgeMonths } : {}),
        gender: finalGender
      },
      select: { patient_id: true, full_name: true }
    })
    if (existingByIdentity) {
      return NextResponse.json(
        {
          code: 'DUPLICATE_PATIENT_GLOBAL',
          detail: 'This patient is already registered in NAAFIC Hospital. Duplicate registration is not allowed.',
          message: 'This patient is already registered in NAAFIC Hospital. Duplicate registration is not allowed.',
          isDuplicate: true,
          matchType: 'IDENTITY',
          existingPatient: { patient_id: existingByIdentity.patient_id, full_name: existingByIdentity.full_name }
        },
        { status: 409 }
      )
    }

    // Sanitized strings
    let cleanAddress: string | null = null
    if (address && String(address).trim() !== '') {
      const addrRes = validateNonNumericText(address, 'Address', 2, 255, false)
      if (!addrRes.valid) {
        return NextResponse.json({ detail: addrRes.error }, { status: 400 })
      }
      cleanAddress = addrRes.value
    }
    const cleanDoctor = assigned_doctor || doctor ? String(assigned_doctor || doctor).trim().slice(0, 255) : null
    const cleanAllergies = allergies ? String(allergies).trim() : null
    const cleanHistory = medical_history ? String(medical_history).trim() : null

    // Validate optional initial vitals if supplied
    if (vitals && typeof vitals === 'object') {
      if (vitals.bp && String(vitals.bp).trim() !== '') {
        const bpRes = validateBloodPressure(vitals.bp, false)
        if (!bpRes.valid) return NextResponse.json({ detail: bpRes.error }, { status: 400 })
      }
      if (vitals.temperature && String(vitals.temperature).trim() !== '') {
        const tempRes = validateVitalSign('temp', vitals.temperature, false)
        if (!tempRes.valid) return NextResponse.json({ detail: tempRes.error }, { status: 400 })
      }
      if (vitals.pulse && String(vitals.pulse).trim() !== '') {
        const pulseRes = validateVitalSign('pulse', vitals.pulse, false)
        if (!pulseRes.valid) return NextResponse.json({ detail: pulseRes.error }, { status: 400 })
      }
      if (vitals.spo2 && String(vitals.spo2).trim() !== '') {
        const spo2Res = validateVitalSign('spo2', vitals.spo2, false)
        if (!spo2Res.valid) return NextResponse.json({ detail: spo2Res.error }, { status: 400 })
      }
      const rawResp = vitals.resp_rate ?? vitals.respRate
      if (rawResp && String(rawResp).trim() !== '') {
        const rrRes = validateVitalSign('resp', rawResp, false)
        if (!rrRes.valid) return NextResponse.json({ detail: rrRes.error }, { status: 400 })
      }
      if (vitals.weight && String(vitals.weight).trim() !== '') {
        const wtRes = validateBodyMetric('weight', vitals.weight, false)
        if (!wtRes.valid) return NextResponse.json({ detail: wtRes.error }, { status: 400 })
      }
      if (vitals.height && String(vitals.height).trim() !== '') {
        const htRes = validateBodyMetric('height', vitals.height, false)
        if (!htRes.valid) return NextResponse.json({ detail: htRes.error }, { status: 400 })
      }
    }

    // Check manual patient_id uniqueness if specified
    if (patient_id || patientId) {
      const rawPid = String(patient_id || patientId).trim()
      const pidRes = validatePatientId(rawPid)
      if (!pidRes.valid) {
        return NextResponse.json({ detail: pidRes.error }, { status: 400 })
      }
      const existingPatientWithId = await prisma.patient.findUnique({
        where: { patient_id: pidRes.value }
      })
      if (existingPatientWithId) {
        return NextResponse.json(
          { detail: `Patient ID "${pidRes.value}" is already registered (${existingPatientWithId.full_name}). Please choose a unique ID.` },
          { status: 400 }
        )
      }
    }

    // Execute Patient Creation, Initial Vitals, and Audit Log in a single transaction
    const result = await prisma.$transaction(async (tx) => {
      // Robust unique Patient ID generation
      let pId = patient_id || patientId
      if (!pId) {
        const lastPatient = await tx.patient.findFirst({
          orderBy: { id: 'desc' },
          select: { id: true, patient_id: true }
        })
        let nextNum = 1
        if (lastPatient) {
          const parsedPId = parseInt(String(lastPatient.patient_id || '').replace(/\D/g, ''), 10)
          const highest = Math.max(lastPatient.id, isNaN(parsedPId) ? 0 : parsedPId)
          nextNum = highest + 1
        }
        pId = String(nextNum)
      } else {
        pId = String(pId).trim()
      }

      const newPatient = await tx.patient.create({
        data: {
          patient_id: pId,
          full_name: fullName,
          phone: cleanPhone,
          blood_group: finalBlood,
          age: validatedAge,
          age_unit: validatedAgeUnit,
          age_months: validatedAgeMonths,
          age_display: validatedAgeDisplay,
          gender: finalGender,
          address: cleanAddress,
          assigned_doctor: cleanDoctor,
          patient_type: finalType,
          allergies: cleanAllergies,
          medical_history: cleanHistory,
          created_by_id: user.id,
          created_by_name: user.full_name || user.email || null
        }
      })

      // If initial vitals were provided, record in VitalSigns
      if (vitals && (vitals.bp || vitals.temperature || vitals.pulse || vitals.spo2 || vitals.resp_rate || vitals.respRate || vitals.weight || vitals.height)) {
        await tx.vitalSigns.create({
          data: {
            patient_id: pId,
            recorded_by: `${user.full_name || 'Reception Desk'} (${user.role})`,
            bp: vitals.bp ? String(vitals.bp).trim().slice(0, 30) : null,
            temperature: vitals.temperature ? String(vitals.temperature).trim().slice(0, 30) : null,
            pulse: vitals.pulse ? String(vitals.pulse).trim().slice(0, 30) : null,
            spo2: vitals.spo2 ? String(vitals.spo2).trim().slice(0, 30) : null,
            resp_rate: vitals.resp_rate || vitals.respRate ? String(vitals.resp_rate || vitals.respRate).trim().slice(0, 30) : null,
            weight: vitals.weight ? String(vitals.weight).trim().slice(0, 30) : null,
            height: vitals.height ? String(vitals.height).trim().slice(0, 30) : null,
            notes: 'Initial registration vitals'
          }
        })
      }

      // Record AuditLog
      await tx.auditLog.create({
        data: {
          user_name: user.full_name || user.email,
          user_role: String(user.role),
          action: 'REGISTER_PATIENT',
          entity: 'Patient',
          entity_id: pId,
          details: `Registered patient: ${fullName} (${pId}), Type: ${finalType}`
        }
      })

      return newPatient
    })

    return NextResponse.json(result, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Create patient error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
