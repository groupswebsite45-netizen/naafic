export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const actor = await getCurrentUser(req)
    if (!actor) {
      return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
    }
    const rawId = params.id

    // Find patient by patient_id or numerical ID
    const patient = await prisma.patient.findFirst({
      where: {
        OR: [
          { patient_id: rawId },
          { id: isNaN(Number(rawId)) ? -1 : Number(rawId) }
        ]
      }
    })

    if (!patient) {
      return NextResponse.json({ detail: 'Patient record not found' }, { status: 404 })
    }

    const patientId = patient.patient_id

    // Fetch all records concurrently
    const [
      admissions,
      visits,
      vitals,
      notes,
      prescriptions,
      labRequests,
      radiologyRequests,
      payments,
      auditLogs
    ] = await Promise.all([
      prisma.admission.findMany({ where: { patient_id: patientId }, orderBy: { created_at: 'desc' } }),
      prisma.queueVisit.findMany({ where: { patient_id: patientId }, orderBy: { created_at: 'desc' } }),
      prisma.vitalSigns.findMany({ where: { patient_id: patientId }, orderBy: { created_at: 'desc' } }),
      prisma.medicalNote.findMany({ where: { patient_id: patientId }, orderBy: { created_at: 'desc' } }),
      prisma.prescription.findMany({ where: { patient_id: patientId }, orderBy: { created_at: 'desc' } }),
      prisma.labRequest.findMany({ where: { patient_id: patientId }, orderBy: { created_at: 'desc' } }),
      prisma.radiologyRequest.findMany({ where: { patient_id: patientId }, orderBy: { created_at: 'desc' } }),
      prisma.payment.findMany({ where: { patient_id: patientId }, orderBy: { created_at: 'desc' } }),
      prisma.auditLog.findMany({ where: { entity_id: patientId }, orderBy: { created_at: 'desc' } })
    ])

    // Fetch current active bed assignment if any
    const currentBed = await prisma.wardBed.findFirst({
      where: { patient_id: patientId, status: 'OCCUPIED' }
    })

    const activeAdmission = admissions.find(a => a.status !== 'DISCHARGED')

    // Construct unified chronological timeline
    const timelineEvents: any[] = []

    // 1. Patient Registration event
    timelineEvents.push({
      id: `reg-${patient.id}`,
      type: 'REGISTRATION',
      department: 'Reception',
      icon: '📋',
      title: 'Patient Registered',
      description: `Permanent Patient ID assigned: ${patient.patient_id}`,
      timestamp: patient.created_at,
      badge: 'Front Desk'
    })

    // 2. Visits
    for (const v of visits) {
      timelineEvents.push({
        id: `vis-${v.id}`,
        type: 'OUTPATIENT_VISIT',
        department: v.department || 'Outpatient Clinic',
        icon: '🚶',
        title: `Outpatient Visit Token: ${v.token_no}`,
        description: `Chief Complaint: ${v.chief_complaint || 'General Checkup'} | Status: ${v.status} | Doctor: ${v.doctor_name}`,
        timestamp: v.created_at,
        badge: 'Outpatient'
      })
    }

    // 3. Admissions
    for (const adm of admissions) {
      timelineEvents.push({
        id: `adm-${adm.id}`,
        type: 'INPATIENT_ADMISSION',
        department: adm.ward_name,
        icon: '🛏️',
        title: `Inpatient Admission: ${adm.admission_id}`,
        description: `Admitted to ${adm.ward_name}, Bed: ${adm.bed_no}. Reason: ${adm.admission_reason} | Status: ${adm.status}`,
        timestamp: adm.created_at,
        badge: 'Inpatient'
      })

      if (adm.status === 'DISCHARGED' && adm.discharge_date) {
        timelineEvents.push({
          id: `dis-${adm.id}`,
          type: 'DISCHARGE',
          department: adm.ward_name,
          icon: '✅',
          title: `Patient Discharged (${adm.admission_id})`,
          description: `Discharged by ${adm.discharged_by || 'Attending Physician'}. Summary: ${adm.discharge_summary || 'Treatment completed.'} | Bed ${adm.bed_no} released.`,
          timestamp: adm.created_at, // or discharge time
          badge: 'Discharge'
        })
      }
    }

    // 4. Vitals
    for (const vit of vitals) {
      timelineEvents.push({
        id: `vit-${vit.id}`,
        type: 'VITALS',
        department: 'Triage / Ward',
        icon: '🩺',
        title: 'Vital Signs Recorded',
        description: `BP: ${vit.bp || 'N/A'} | Temp: ${vit.temperature || 'N/A'} | Pulse: ${vit.pulse || 'N/A'} | SpO2: ${vit.spo2 || 'N/A'}`,
        timestamp: vit.created_at,
        badge: 'Clinical Vitals'
      })
    }

    // 5. Clinical Notes
    for (const n of notes) {
      let parsedChiefComplaint = ''
      let parsedClinicalNotes = n.clinical_notes || ''
      let parsedDiagnosis = n.diagnosis || 'Clinical Consultation'
      let parsedPlanText = ''
      let parsedMeds: any[] = []

      if (n.treatment_plan) {
        if (typeof n.treatment_plan === 'string') {
          const raw = n.treatment_plan.trim()
          if (raw.startsWith('{') || raw.startsWith('[')) {
            try {
              const tp = JSON.parse(raw)
              if (tp.chief_complaint) parsedChiefComplaint = tp.chief_complaint
              if (tp.clinical_notes) parsedClinicalNotes = tp.clinical_notes
              if (tp.diagnosis) parsedDiagnosis = tp.diagnosis
              if (tp.plan) parsedPlanText = tp.plan
              if (Array.isArray(tp.medications)) parsedMeds = tp.medications
            } catch {
              parsedPlanText = raw
            }
          } else {
            parsedPlanText = raw
          }
        } else if (typeof n.treatment_plan === 'object' && n.treatment_plan !== null) {
          const tp = n.treatment_plan
          if (tp.chief_complaint) parsedChiefComplaint = tp.chief_complaint
          if (tp.clinical_notes) parsedClinicalNotes = tp.clinical_notes
          if (tp.diagnosis) parsedDiagnosis = tp.diagnosis
          if (tp.plan) parsedPlanText = tp.plan
          if (Array.isArray(tp.medications)) parsedMeds = tp.medications
        }
      }

      // Check if clinical_notes itself is generic repetition
      if (parsedClinicalNotes.startsWith('Consultation recorded for') && parsedChiefComplaint) {
        parsedClinicalNotes = `Patient presented with ${parsedChiefComplaint}. Evaluated and clinical management initiated.`
      }

      // Construct clean human-readable summary
      const descParts: string[] = []
      descParts.push(`Doctor: ${n.doctor_name || 'Attending Physician'}`)
      if (parsedChiefComplaint) descParts.push(`Chief Complaint: ${parsedChiefComplaint}`)
      if (parsedClinicalNotes) descParts.push(`Notes: ${parsedClinicalNotes}`)
      if (parsedPlanText) descParts.push(`Plan: ${parsedPlanText}`)

      timelineEvents.push({
        id: `note-${n.id}`,
        type: 'CLINICAL_NOTE',
        department: 'Consultation',
        icon: '👨‍⚕️',
        title: `Consultation: ${parsedDiagnosis}`,
        description: descParts.join(' | '),
        timestamp: n.created_at,
        badge: 'Doctor',
        details: {
          doctor_name: n.doctor_name || 'Attending Physician',
          chief_complaint: parsedChiefComplaint,
          clinical_notes: parsedClinicalNotes,
          diagnosis: parsedDiagnosis,
          plan: parsedPlanText,
          medications: parsedMeds
        }
      })
    }

    // 6. Lab Requests
    for (const l of labRequests) {
      timelineEvents.push({
        id: `lab-${l.id}`,
        type: 'LAB_TEST',
        department: 'Laboratory',
        icon: '🧪',
        title: `Lab Test: ${l.test_names}`,
        description: `Status: ${l.status} | Urgency: ${l.urgency || 'Normal'}${l.results_summary ? ` | Findings: ${l.results_summary}` : ''}`,
        timestamp: l.created_at,
        badge: l.is_critical ? 'CRITICAL LAB' : 'Laboratory'
      })
    }

    // 7. Radiology
    for (const rad of radiologyRequests) {
      timelineEvents.push({
        id: `rad-${rad.id}`,
        type: 'RADIOLOGY',
        department: 'X-Ray / Radiology',
        icon: '🩻',
        title: `Radiology: ${rad.scan_type} (${rad.body_part || 'General'})`,
        description: `Status: ${rad.status}${rad.findings ? ` | Findings: ${rad.findings}` : ''}`,
        timestamp: rad.created_at,
        badge: 'Radiology'
      })
    }

    // 8. Prescriptions
    for (const rx of prescriptions) {
      timelineEvents.push({
        id: `rx-${rx.id}`,
        type: 'PRESCRIPTION',
        department: 'Pharmacy',
        icon: '💊',
        title: `Prescription: ${rx.medication} (${rx.dosage})`,
        description: `Dispense Status: ${rx.dispense_status} | Instructions: ${rx.instructions || 'As prescribed'}`,
        timestamp: rx.created_at,
        badge: 'Pharmacy'
      })
    }

    // 9. Payments
    for (const pay of payments) {
      timelineEvents.push({
        id: `pay-${pay.id}`,
        type: 'PAYMENT',
        department: 'Billing',
        icon: '💳',
        title: `Payment: $${pay.amount} (${pay.service_type || 'Services'})`,
        description: `Invoice: ${pay.invoice_no || 'INV-001'} | Method: ${pay.payment_method} | Status: ${pay.status}`,
        timestamp: pay.created_at,
        badge: 'Billing'
      })
    }

    // Sort timeline descending (most recent first)
    timelineEvents.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())

    return NextResponse.json({
      patient: {
        ...patient,
        current_admission: activeAdmission || null,
        current_bed: currentBed || null,
        is_admitted: !!activeAdmission
      },
      admissions,
      visits,
      vitals,
      notes,
      prescriptions,
      labRequests,
      radiologyRequests,
      payments,
      timeline: timelineEvents
    })
  } catch (err: any) {
    console.error('Error fetching full patient profile:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
