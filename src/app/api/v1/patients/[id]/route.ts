export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireReception, requireAdmin } from '@/lib/auth'
import { validatePatientName, validateAndNormalizePatientAge, formatPatientAge, validatePhone } from '@/lib/validation'
import { checkGlobalPhoneUniqueness } from '@/lib/phoneUniqueness'
import { isAdminRole, getNormalizedRole, getDoctorOwnedPatientIds } from '@/lib/userIsolation'

const VALID_BLOOD_GROUPS = ['Unknown', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
const VALID_GENDERS = ['Male', 'Female', 'Other']
const VALID_PATIENT_TYPES = ['OUTPATIENT', 'INPATIENT']

async function resolvePatient(id: string) {
  const rawId = decodeURIComponent(String(id || '')).trim()
  if (!rawId) return null

  // 1. Try exact patient_id match
  const byPatId = await prisma.patient.findFirst({
    where: { patient_id: rawId }
  })
  if (byPatId) return byPatId

  // 2. Try integer row ID
  if (!isNaN(Number(rawId))) {
    const byIntId = await prisma.patient.findFirst({
      where: { id: Number(rawId) }
    })
    if (byIntId) return byIntId
  }

  // 3. Try full name match
  const byName = await prisma.patient.findFirst({
    where: { full_name: rawId }
  })
  if (byName) return byName

  return null
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const user = await requireReception(req)
    const resolvedParams = await Promise.resolve(params)
    const { id } = resolvedParams

    const patient = await resolvePatient(id)
    if (!patient) {
      return NextResponse.json({ detail: 'Patient not found' }, { status: 404 })
    }

    if (!isAdminRole(user)) {
      const role = getNormalizedRole(user)
      if (role === 'RECEPTIONIST' && patient.created_by_id !== user.id) {
        return NextResponse.json({ detail: 'Access denied: this patient belongs to another reception workspace.' }, { status: 403 })
      }
      if (role === 'DOCTOR') {
        const owned = await getDoctorOwnedPatientIds(user)
        if (!owned.includes(patient.patient_id)) {
          return NextResponse.json({ detail: 'Access denied: this patient is not assigned to your doctor workspace.' }, { status: 403 })
        }
      }
    }

    return NextResponse.json(patient)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Fetch patient error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const user = await requireReception(req)
    const resolvedParams = await Promise.resolve(params)
    const { id } = resolvedParams
    const body = await req.json()

    const targetPatient = await resolvePatient(id)
    if (!targetPatient) {
      return NextResponse.json({ detail: 'Patient not found' }, { status: 404 })
    }

    if (!isAdminRole(user)) {
      const role = getNormalizedRole(user)
      if (role === 'RECEPTIONIST' && targetPatient.created_by_id !== user.id) {
        return NextResponse.json({ detail: 'Access denied: cannot edit a patient belonging to another reception workspace.' }, { status: 403 })
      }
      if (role === 'DOCTOR') {
        const owned = await getDoctorOwnedPatientIds(user)
        if (!owned.includes(targetPatient.patient_id)) {
          return NextResponse.json({ detail: 'Access denied: this patient is not assigned to your doctor workspace.' }, { status: 403 })
        }
      }
    }

    const {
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
      patientType,
      allergies,
      medical_history
    } = body

    // Name validation
    const nameRes = validatePatientName(full_name || name || targetPatient.full_name)
    if (!nameRes.valid) {
      return NextResponse.json({ detail: nameRes.error }, { status: 400 })
    }
    const updatedName = nameRes.value

    // Age validation (supports Adults, Children, Infants in Months, and Newborns in Days)
    let updatedAge: number | null = targetPatient.age
    let updatedAgeUnit: string | null = targetPatient.age_unit || 'Years'
    let updatedAgeMonths: number | null = targetPatient.age_months ?? null
    let updatedAgeDisplay: string | null = targetPatient.age_display || formatPatientAge(targetPatient)
    if (age !== undefined && age !== null && String(age).trim() !== '') {
      const ageRes = validateAndNormalizePatientAge(
        age,
        age_unit ?? ageUnit ?? targetPatient.age_unit,
        age_months ?? ageMonths
      )
      if (!ageRes.valid) {
        return NextResponse.json({ detail: ageRes.error }, { status: 400 })
      }
      updatedAge = ageRes.value.age
      updatedAgeUnit = ageRes.value.age_unit
      updatedAgeMonths = ageRes.value.age_months
      updatedAgeDisplay = ageRes.value.age_display
    }

    // Somali Phone validation & global uniqueness check
    let cleanPhone: string | null = targetPatient.phone
    if (phone !== undefined) {
      if (phone && String(phone).trim() !== '') {
        const phoneRes = validatePhone(phone, false)
        if (!phoneRes.valid) {
          return NextResponse.json({ detail: phoneRes.error }, { status: 400 })
        }
        cleanPhone = phoneRes.value
        
        const uniqueness = await checkGlobalPhoneUniqueness(cleanPhone, {
          entityType: 'patient',
          id: targetPatient.id
        })
        if (uniqueness.isDuplicate) {
          return NextResponse.json({
            detail: 'This phone number is already registered.'
          }, { status: 400 })
        }
      } else {
        cleanPhone = null
      }
    }

    const rawBlood = blood_group || bloodGroup || targetPatient.blood_group
    const finalBlood = VALID_BLOOD_GROUPS.includes(String(rawBlood).trim()) ? String(rawBlood).trim() : targetPatient.blood_group

    const rawGender = gender ? String(gender).trim() : targetPatient.gender
    const finalGender = VALID_GENDERS.includes(rawGender) ? rawGender : targetPatient.gender

    const rawType = (patient_type || patientType || targetPatient.patient_type || 'OUTPATIENT').trim().toUpperCase()
    const finalType = VALID_PATIENT_TYPES.includes(rawType) ? rawType : targetPatient.patient_type

    const updated = await prisma.$transaction(async (tx) => {
      const p = await tx.patient.update({
        where: { id: targetPatient.id },
        data: {
          full_name: updatedName.slice(0, 255),
          phone: cleanPhone,
          blood_group: finalBlood,
          age: updatedAge,
          age_unit: updatedAgeUnit,
          age_months: updatedAgeMonths,
          age_display: updatedAgeDisplay,
          gender: finalGender,
          address: address !== undefined ? (address ? String(address).trim().slice(0, 255) : null) : targetPatient.address,
          assigned_doctor: assigned_doctor || doctor ? String(assigned_doctor || doctor).trim().slice(0, 255) : targetPatient.assigned_doctor,
          patient_type: finalType,
          allergies: allergies !== undefined ? (allergies ? String(allergies).trim() : null) : targetPatient.allergies,
          medical_history: medical_history !== undefined ? (medical_history ? String(medical_history).trim() : null) : targetPatient.medical_history
        }
      })

      // If classified as OUTPATIENT, delete any unfulfilled pending bed requests for this patient
      if (finalType === 'OUTPATIENT') {
        await tx.admission.deleteMany({
          where: {
            patient_id: targetPatient.patient_id,
            status: 'PENDING_BED_ASSIGNMENT'
          }
        })
      }

      await tx.auditLog.create({
        data: {
          user_name: user.full_name || user.email,
          user_role: String(user.role),
          action: 'UPDATE_PATIENT',
          entity: 'Patient',
          entity_id: targetPatient.patient_id,
          details: `Patient ${targetPatient.patient_id} (${updatedName}) classification updated to ${finalType}`
        }
      })

      return p
    })

    return NextResponse.json({
      ...updated,
      name: updated.full_name,
      patientId: updated.patient_id,
      patientType: updated.patient_type,
      bloodGroup: updated.blood_group
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Update patient error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const user = await requireAdmin(req)
    const resolvedParams = await Promise.resolve(params)
    const { id } = resolvedParams

    const targetPatient = await resolvePatient(id)
    if (!targetPatient) {
      return NextResponse.json({ detail: 'Patient not found' }, { status: 404 })
    }

    // Check for associated clinical or financial records before attempting deletion
    const [admissionCount, visitCount, paymentCount] = await Promise.all([
      prisma.admission.count({ where: { patient_id: targetPatient.patient_id } }),
      prisma.queueVisit.count({ where: { patient_id: targetPatient.patient_id } }),
      prisma.payment.count({ where: { patient_id: targetPatient.patient_id } })
    ])

    if (admissionCount > 0 || visitCount > 0 || paymentCount > 0) {
      return NextResponse.json({
        detail: `Cannot delete patient record because active medical/financial records exist (${admissionCount} admissions, ${visitCount} visits, ${paymentCount} payments). Archive or preserve the patient file.`
      }, { status: 409 })
    }

    await prisma.$transaction(async (tx) => {
      await tx.vitalSigns.deleteMany({ where: { patient_id: targetPatient.patient_id } })
      await tx.patient.delete({ where: { id: targetPatient.id } })

      await tx.auditLog.create({
        data: {
          user_name: user.full_name || user.email,
          user_role: String(user.role),
          action: 'DELETE_PATIENT',
          entity: 'Patient',
          entity_id: targetPatient.patient_id,
          details: `Admin deleted patient file: ${targetPatient.full_name} (${targetPatient.patient_id})`
        }
      })
    })

    return NextResponse.json({ success: true, message: 'Patient record deleted successfully' })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Delete patient error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
