export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireRoles } from '@/lib/auth'
import { calculateMedicationTiming } from '@/lib/medication-timing'

export async function GET(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR', 'RECEPTIONIST'])
    const { searchParams } = new URL(req.url)
    const patientId = searchParams.get('patient_id')
    const date = searchParams.get('date')

    const where: any = {}
    if (patientId) where.patient_id = patientId

    // Fetch MAR records
    const marRecords = await prisma.medicationAdministration.findMany({
      where,
      orderBy: { created_at: 'desc' }
    })

    // Scope prescriptions strictly to active inpatients when no specific patientId is passed
    let prescriptionWhere: any = {}
    if (patientId) {
      prescriptionWhere = { patient_id: patientId }
    } else {
      const activeAdms = await prisma.admission.findMany({
        where: { status: { in: ['ADMITTED', 'UNDER_TREATMENT', 'OBSERVATION', 'CRITICAL'] } },
        select: { patient_id: true }
      })
      const activePids = activeAdms.map(a => a.patient_id)
      prescriptionWhere = { patient_id: { in: activePids.length > 0 ? activePids : ['NONE'] } }
    }
    const prescriptions = await prisma.prescription.findMany({
      where: prescriptionWhere,
      orderBy: { created_at: 'desc' }
    })

    return NextResponse.json({
      marRecords,
      prescriptions
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error fetching MAR records:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch MAR records' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR'])
    const body = await req.json()
    const {
      patient_id,
      admission_id,
      prescription_id,
      medicine_name,
      dosage,
      route,
      frequency,
      scheduled_time,
      administered_time,
      nurse_id,
      nurse_name,
      status, // GIVEN, NOT_GIVEN, REFUSED, HELD, DELAYED
      reason_not_given,
      five_rights_verified,
      notes
    } = body

    if (!patient_id || !medicine_name || !dosage || !status) {
      return NextResponse.json({ detail: 'patient_id, medicine_name, dosage, and status are required' }, { status: 400 })
    }

    // Safety constraint 1: If not given, reason is mandatory
    if (status !== 'GIVEN' && !reason_not_given) {
      return NextResponse.json(
        { detail: 'A clinical reason is mandatory when medication is NOT GIVEN, REFUSED, HELD, or DELAYED.' },
        { status: 400 }
      )
    }

    const now = new Date()

    // Safety constraint 2: Strict Timing & Shift Window Validation
    if (status === 'GIVEN') {
      try {
        let matchingPrescription: any = null
        if (prescription_id && !isNaN(parseInt(String(prescription_id)))) {
          matchingPrescription = await prisma.prescription.findUnique({
            where: { id: parseInt(String(prescription_id)) }
          })
        }

        if (!matchingPrescription && patient_id) {
          const firstWord = medicine_name.trim().split(' ')[0]
          matchingPrescription = await prisma.prescription.findFirst({
            where: {
              patient_id: String(patient_id),
              medication: { contains: firstWord }
            },
            orderBy: { created_at: 'desc' }
          })
        }

        if (matchingPrescription) {
          // Check route compatibility
          if (matchingPrescription.route && route) {
            const normPrescribed = matchingPrescription.route.toLowerCase().replace(/[^a-z]/g, '')
            const normAdmin = route.toLowerCase().replace(/[^a-z]/g, '')

            const isPrescribedOral = normPrescribed.includes('oral') || normPrescribed.includes('po') || normPrescribed.includes('tablet') || normPrescribed.includes('syrup') || normPrescribed.includes('capsule')
            const isAdminOral = normAdmin.includes('oral') || normAdmin.includes('po') || normAdmin.includes('tablet') || normAdmin.includes('syrup') || normAdmin.includes('capsule')

            const isPrescribedIV = normPrescribed.includes('iv') || normPrescribed.includes('intravenous') || normPrescribed.includes('infusion')
            const isAdminIV = normAdmin.includes('iv') || normAdmin.includes('intravenous') || normAdmin.includes('infusion')

            const isPrescribedIM = normPrescribed.includes('im') || normPrescribed.includes('intramuscular')
            const isAdminIM = normAdmin.includes('im') || normAdmin.includes('intramuscular')

            const isPrescribedSC = normPrescribed.includes('subcut') || normPrescribed.includes('sc') || normPrescribed.includes('insulin')
            const isAdminSC = normAdmin.includes('subcut') || normAdmin.includes('sc') || normAdmin.includes('insulin')

            let mismatch = false
            if (isPrescribedOral && !isAdminOral) mismatch = true
            else if (isPrescribedIV && !isAdminIV) mismatch = true
            else if (isPrescribedIM && !isAdminIM) mismatch = true
            else if (isPrescribedSC && !isAdminSC) mismatch = true

            if (mismatch) {
              return NextResponse.json(
                {
                  detail: `Route Safety Violation: This drug is prescribed as "${matchingPrescription.route}". Administering via "${route}" is blocked.`
                },
                { status: 400 }
              )
            }
          }

          // Check timing & interval strictly
          const previousMarRecords = await prisma.medicationAdministration.findMany({
            where: { patient_id: String(patient_id) },
            orderBy: { created_at: 'desc' }
          })

          const timing = calculateMedicationTiming(matchingPrescription, previousMarRecords, now)

          if (!timing.canAdminister) {
            if (timing.status === 'COOLDOWN') {
              return NextResponse.json(
                {
                  detail: `Waqtigeeda ma gaarin! Dawadani waxay ku jirtaa Cooldown (${timing.intervalHours} saacadood). Qiyaasta xigta waxaa la bixin karaa ${timing.remainingHours}h ${timing.remainingMinutes}m ka dib (${timing.nextDueAt?.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}).`
                },
                { status: 400 }
              )
            }
            if (timing.status === 'LOCKED_DAY') {
              return NextResponse.json(
                {
                  detail: `Dawada Habeenka: Dawadan lama bixin karo maalintii (06:00 - 18:00)! Waxay furmaysaa 18:00 habeennimo.`
                },
                { status: 400 }
              )
            }
            if (timing.status === 'LOCKED_NIGHT') {
              return NextResponse.json(
                {
                  detail: `Dawada Maalinta: Dawadan lama bixin karo habeenkii (18:00 - 06:00)! Waxay furmaysaa 06:00 subaxnimo.`
                },
                { status: 400 }
              )
            }
          }
        }
      } catch (checkErr) {
        console.error('Error during timing/route validation:', checkErr)
      }
    }
    const record = await prisma.medicationAdministration.create({
      data: {
        patient_id: String(patient_id),
        admission_id: admission_id ? String(admission_id) : null,
        prescription_id: prescription_id ? String(prescription_id) : null,
        medicine_name,
        dosage,
        route: route || 'Oral',
        frequency: frequency || 'BD',
        scheduled_time: scheduled_time || '08:00 AM',
        administered_time: administered_time || now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        nurse_id: nurse_id ? parseInt(String(nurse_id)) : null,
        nurse_name: nurse_name || 'Staff Nurse',
        status,
        reason_not_given: reason_not_given || '',
        five_rights_verified: Boolean(five_rights_verified !== false),
        notes: notes || ''
      }
    })

    // Audit logging
    await prisma.auditLog.create({
      data: {
        user_name: nurse_name || 'Staff Nurse',
        user_role: 'NURSE',
        action: status === 'GIVEN' ? 'MEDICATION_ADMINISTERED' : 'MEDICATION_NOT_GIVEN',
        entity: 'MedicationAdministration',
        entity_id: String(record.id),
        details: `Medication MAR: ${medicine_name} ${dosage} (${route}) -> [${status}] for Patient ${patient_id}. ${reason_not_given ? 'Reason: ' + reason_not_given : ''}`
      }
    })

    // Auto-complete matching medication nursing task
    if (status === 'GIVEN') {
      try {
        await prisma.nursingTask.updateMany({
          where: {
            patient_id,
            task_type: 'Medication',
            status: { not: 'COMPLETED' }
          },
          data: {
            status: 'COMPLETED',
            completed_at: now
          }
        })
      } catch (taskErr) {
        console.error('Error completing nursing task on MAR:', taskErr)
      }
    }

    return NextResponse.json(record, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error saving MAR record:', err)
    return NextResponse.json({ detail: err.message || 'Failed to record medication administration' }, { status: 500 })
  }
}
