import prisma from '@/lib/prisma'

export interface ActiveWorkflowCheckResult {
  hasActiveWorkflow: boolean
  blockingCode?: string
  blockingStage?: string
  detail?: string
  activeQueue?: any
  activeAdmission?: any
  activePrescription?: any
  activeLab?: any
  activeRadiology?: any
  activeAppointment?: any
}

function buildPatientWhere(patientId?: string | null, patientName?: string | null) {
  const cleanId = patientId ? String(patientId).trim().replace(/^#+/, '') : ''
  const cleanName = patientName ? String(patientName).trim() : ''
  const or: any[] = []
  if (cleanId) {
    or.push({ patient_id: cleanId })
    or.push({ patient_id: `#${cleanId}` })
  }
  if (cleanName && cleanName.toLowerCase() !== 'patient') {
    or.push({ patient_name: cleanName })
  }
  return { cleanId, cleanName, or }
}

/**
 * Checks whether a patient currently has an active/incomplete prescription
 * (either unpaid OR paid-but-not-yet-dispensed).
 */
export async function findActivePatientPrescription(patientId?: string | null, patientName?: string | null) {
  const { cleanId, cleanName } = buildPatientWhere(patientId, patientName)
  const or: any[] = []
  if (cleanId) {
    or.push({ patient_id: cleanId })
    or.push({ patient_id: `#${cleanId}` })
  }
  if (!cleanId && cleanName && cleanName.toLowerCase() !== 'patient') {
    or.push({ patient_name: cleanName })
  }
  if (or.length === 0) return null

  const recent = await prisma.prescription.findMany({
    where: {
      OR: or,
      status: { notIn: ['Completed', 'COMPLETED', 'Medication Completed', 'Completed (External Rx)', 'DISPENSED', 'Dispensed', 'Cancelled', 'CANCELLED', 'VOID'] },
      dispense_status: { notIn: ['DISPENSED', 'COMPLETED', 'EXTERNAL_PHARMACY', 'CANCELLED', 'VOID'] }
    },
    orderBy: { id: 'desc' },
    take: 5
  })

  return recent[0] || null
}

/**
 * System-wide active workflow guard:
 * Prevents a single patient from repeating active tasks or re-entering Queue / Appointments
 * while they still have an unfinished visit, admission, prescription, lab test, or radiology scan.
 */
export async function checkPatientActiveWorkflow(
  patientId?: string | null,
  patientName?: string | null,
  options?: {
    checkQueue?: boolean
    checkAdmission?: boolean
    checkPrescription?: boolean
    checkLab?: boolean
    checkRadiology?: boolean
    checkAppointment?: boolean
  }
): Promise<ActiveWorkflowCheckResult> {
  const opts = {
    checkQueue: options?.checkQueue ?? true,
    checkAdmission: options?.checkAdmission ?? true,
    checkPrescription: options?.checkPrescription ?? true,
    checkLab: options?.checkLab ?? true,
    checkRadiology: options?.checkRadiology ?? true,
    checkAppointment: options?.checkAppointment ?? false
  }

  const { cleanId, cleanName, or } = buildPatientWhere(patientId, patientName)
  if (or.length === 0) {
    return { hasActiveWorkflow: false }
  }

  const idOnlyOr = cleanId ? [{ patient_id: cleanId }, { patient_id: `#${cleanId}` }] : or
  const label = cleanName || cleanId || 'This patient'

  const [activeQueue, activeAdmission, activePrescription, activeLab, activeRadiology, activeAppointment] =
    await Promise.all([
      opts.checkQueue
        ? prisma.queueVisit.findFirst({
            where: {
              OR: or,
              status: { in: ['Waiting', 'Called', 'In Progress', 'Signed', 'In Room'] }
            },
            orderBy: { id: 'desc' }
          })
        : Promise.resolve(null),

      opts.checkAdmission
        ? prisma.admission.findFirst({
            where: {
              OR: idOnlyOr,
              status: { in: ['ADMITTED', 'UNDER_TREATMENT', 'OBSERVATION', 'CRITICAL', 'PENDING_BED_ASSIGNMENT'] }
            },
            orderBy: { id: 'desc' }
          })
        : Promise.resolve(null),

      opts.checkPrescription
        ? findActivePatientPrescription(cleanId, cleanName)
        : Promise.resolve(null),

      opts.checkLab
        ? prisma.labRequest.findFirst({
            where: {
              OR: idOnlyOr,
              status: { notIn: ['Completed', 'COMPLETED', 'Cancelled', 'CANCELLED'] }
            },
            orderBy: { id: 'desc' }
          })
        : Promise.resolve(null),

      opts.checkRadiology
        ? prisma.radiologyRequest.findFirst({
            where: {
              OR: idOnlyOr,
              status: { notIn: ['Completed', 'COMPLETED', 'Cancelled', 'CANCELLED'] }
            },
            orderBy: { id: 'desc' }
          })
        : Promise.resolve(null),

      opts.checkAppointment
        ? prisma.appointment.findFirst({
            where: {
              OR: or,
              status: { in: ['Scheduled', 'Confirmed', 'Waiting', 'Arrived', 'In Progress'] }
            },
            orderBy: { id: 'desc' }
          })
        : Promise.resolve(null)
    ])

  if (activeQueue) {
    return {
      hasActiveWorkflow: true,
      blockingCode: 'DUPLICATE_ACTIVE_QUEUE',
      blockingStage: 'Doctor Queue',
      detail: `Patient "${label}" (#${activeQueue.token_no}) is already active in the queue (${activeQueue.status}). Complete the current visit before creating a duplicate entry.`,
      activeQueue
    }
  }

  if (activeAdmission) {
    const loc =
      activeAdmission.status === 'PENDING_BED_ASSIGNMENT'
        ? `Pending Bed Assignment (${activeAdmission.ward_name})`
        : `${activeAdmission.ward_name} — Bed ${activeAdmission.bed_no}`
    return {
      hasActiveWorkflow: true,
      blockingCode: 'DUPLICATE_ACTIVE_ADMISSION',
      blockingStage: 'Inpatient Ward',
      detail: `Patient "${label}" is currently an active Inpatient (${loc}, ${activeAdmission.admission_id}). Discharge the patient before starting a new outpatient visit.`,
      activeAdmission
    }
  }

  if (activePrescription) {
    const rxCode = activePrescription.prescription_id || `RX-${activePrescription.id}`
    const rxStage =
      (activePrescription.payment_status || '').toUpperCase() === 'PAID' || activePrescription.reception_verified
        ? 'Ready to Dispense in Pharmacy'
        : 'Pending Payment at Reception / Pharmacy'
    return {
      hasActiveWorkflow: true,
      blockingCode: 'DUPLICATE_ACTIVE_PRESCRIPTION',
      blockingStage: 'Pharmacy Prescription',
      detail: `Patient "${label}" still has an active incomplete prescription (${rxCode} — ${rxStage}). Pay and dispense the current prescription before repeating this workflow.`,
      activePrescription
    }
  }

  if (activeLab) {
    return {
      hasActiveWorkflow: true,
      blockingCode: 'DUPLICATE_ACTIVE_LAB',
      blockingStage: 'Laboratory',
      detail: `Patient "${label}" still has an active Laboratory order (${activeLab.test_names} — ${activeLab.status}). Complete the current lab test before repeating this workflow.`,
      activeLab
    }
  }

  if (activeRadiology) {
    return {
      hasActiveWorkflow: true,
      blockingCode: 'DUPLICATE_ACTIVE_RADIOLOGY',
      blockingStage: 'Radiology',
      detail: `Patient "${label}" still has an active Radiology scan (${activeRadiology.scan_type} — ${activeRadiology.status}). Complete the current imaging order before repeating this workflow.`,
      activeRadiology
    }
  }

  if (activeAppointment) {
    return {
      hasActiveWorkflow: true,
      blockingCode: 'DUPLICATE_ACTIVE_APPOINTMENT',
      blockingStage: 'Appointment',
      detail: `Patient "${label}" already has an active appointment (Apt #${activeAppointment.id} at ${activeAppointment.appointment_time}, Status: ${activeAppointment.status}). Complete or cancel it before booking another.`,
      activeAppointment
    }
  }

  return { hasActiveWorkflow: false }
}
