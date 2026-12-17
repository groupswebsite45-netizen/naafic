export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireReception } from '@/lib/auth'

/**
 * GET /api/v1/patients/take-home-summary?patient_id=...&patient_name=...&prescription_id=...
 * Returns the complete take-home clinical package for a patient:
 *  - Patient demographics
 *  - Prescription(s) & medication items
 *  - Completed / Prescribed Laboratory results
 *  - Completed / Prescribed Radiology reports
 *  - Latest Medical Note (confirmed diagnosis & doctor instructions)
 */
export async function GET(req: Request) {
  try {
    await requireReception(req)
    const { searchParams } = new URL(req.url)
    const patientId = (searchParams.get('patient_id') || searchParams.get('patientId') || '').trim()
    const patientName = (searchParams.get('patient_name') || searchParams.get('patientName') || '').trim()
    const rxIdParam = (searchParams.get('prescription_id') || searchParams.get('prescriptionId') || '').trim()

    let resolvedPatientId = patientId
    let resolvedPatientName = patientName
    let targetPrescription: any = null

    if (rxIdParam) {
      const numericRxId = parseInt(rxIdParam, 10)
      targetPrescription = await prisma.prescription.findFirst({
        where: {
          OR: [
            ...(!isNaN(numericRxId) ? [{ id: numericRxId }] : []),
            { prescription_id: rxIdParam }
          ]
        },
        include: { items: true }
      })
      if (targetPrescription) {
        if (!resolvedPatientId && targetPrescription.patient_id) resolvedPatientId = String(targetPrescription.patient_id).trim()
        if (!resolvedPatientName && targetPrescription.patient_name) resolvedPatientName = String(targetPrescription.patient_name).trim()
      }
    }

    if (!resolvedPatientId && !resolvedPatientName) {
      return NextResponse.json({ detail: 'patient_id, patient_name, or prescription_id is required' }, { status: 400 })
    }

    const patOr: any[] = []
    if (resolvedPatientId) patOr.push({ patient_id: resolvedPatientId })
    if (resolvedPatientName) patOr.push({ patient_name: resolvedPatientName })

    const patientLookupOr: any[] = []
    if (resolvedPatientId) {
      patientLookupOr.push({ patient_id: resolvedPatientId })
      const numPid = parseInt(resolvedPatientId, 10)
      if (!isNaN(numPid)) patientLookupOr.push({ id: numPid })
    }
    if (resolvedPatientName) patientLookupOr.push({ full_name: resolvedPatientName })

    const [patient, prescriptions, labRequests, radiologyRequests, medicalNote] = await Promise.all([
      prisma.patient.findFirst({
        where: { OR: patientLookupOr },
        orderBy: { id: 'desc' }
      }).catch(() => null),
      prisma.prescription.findMany({
        where: {
          OR: patOr,
          status: { notIn: ['Cancelled', 'CANCELLED', 'VOID'] }
        },
        include: { items: true },
        orderBy: { id: 'desc' },
        take: 10
      }).catch(() => []),
      prisma.labRequest.findMany({
        where: {
          OR: patOr,
          status: { notIn: ['Cancelled', 'CANCELLED', 'VOID'] }
        },
        orderBy: { id: 'desc' },
        take: 15
      }).catch(() => []),
      prisma.radiologyRequest.findMany({
        where: {
          OR: patOr,
          status: { notIn: ['Cancelled', 'CANCELLED', 'VOID'] }
        },
        orderBy: { id: 'desc' },
        take: 15
      }).catch(() => []),
      prisma.medicalNote.findFirst({
        where: { OR: patOr },
        orderBy: { id: 'desc' }
      }).catch(() => null)
    ])

    // Filter to completed/prescribed or result-bearing Lab & Radiology reports
    const labResults = labRequests.filter((l: any) => {
      const st = String(l.status || '').toLowerCase()
      return (
        st === 'completed' ||
        st === 'prescribed' ||
        st === 'results ready' ||
        st === 'archived' ||
        Boolean(l.results_summary && String(l.results_summary).trim())
      )
    })

    const radiologyResults = radiologyRequests.filter((r: any) => {
      const st = String(r.status || '').toLowerCase()
      return (
        st === 'completed' ||
        st === 'prescribed' ||
        st === 'results ready' ||
        st === 'archived' ||
        Boolean((r.findings && String(r.findings).trim()) || (r.impression && String(r.impression).trim()))
      )
    })

    const primaryPrescription = targetPrescription || prescriptions[0] || null

    return NextResponse.json({
      success: true,
      patient: patient
        ? {
            id: patient.id,
            patient_id: patient.patient_id,
            full_name: patient.full_name,
            age: patient.age,
            age_unit: (patient as any).age_unit || 'Years',
            age_display: (patient as any).age_display || (patient.age != null ? `${patient.age} ${(patient as any).age_unit || 'Years'}` : null),
            gender: patient.gender,
            phone: patient.phone,
            blood_group: patient.blood_group,
            address: patient.address
          }
        : {
            patient_id: resolvedPatientId || 'PAT',
            full_name: resolvedPatientName || 'Patient',
            age: null,
            age_display: null,
            gender: null,
            phone: null
          },
      prescription: primaryPrescription,
      prescriptions,
      labResults,
      radiologyResults,
      medicalNote
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Take-home summary error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
