export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireRoles } from '@/lib/auth'

export async function GET(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR', 'RECEPTIONIST'])
    const { searchParams } = new URL(req.url)
    const wardName = searchParams.get('ward')
    const nurseIdStr = searchParams.get('nurse_id')

    // 1. Fetch active inpatient count (ADMITTED, UNDER_TREATMENT, OBSERVATION, CRITICAL)
    const whereAdmission: any = { status: { in: ['ADMITTED', 'UNDER_TREATMENT', 'OBSERVATION', 'CRITICAL'] } }
    if (wardName && wardName !== 'ALL') {
      whereAdmission.ward_name = wardName
    }

    const admissions = await prisma.admission.findMany({
      where: whereAdmission,
      orderBy: { created_at: 'desc' }
    })

    const patientIds = admissions.map(a => a.patient_id)

    // 2. Fetch latest vital signs for these patients
    const vitals = await prisma.vitalSigns.findMany({
      where: { patient_id: { in: patientIds.length > 0 ? patientIds : ['NONE'] } },
      orderBy: { created_at: 'desc' }
    })

    // Group latest vitals by patient
    const latestVitalsByPatient: Record<string, any> = {}
    for (const v of vitals) {
      if (!latestVitalsByPatient[v.patient_id]) {
        latestVitalsByPatient[v.patient_id] = v
      }
    }

    // Critical and abnormal patient classification
    let criticalCount = 0
    let abnormalCount = 0
    const criticalPatientsList: any[] = []

    for (const adm of admissions) {
      const v = latestVitalsByPatient[adm.patient_id]
      if (v) {
        const tempNum = v.temperature ? parseFloat(String(v.temperature)) : NaN
        const isCriticalFever = !isNaN(tempNum) && ((tempNum <= 45 && tempNum >= 39.2) || (tempNum > 45 && tempNum > 102.5))
        if (v.status === 'CRITICAL' || (v.spo2 && parseInt(v.spo2) < 90) || isCriticalFever) {
          criticalCount++
          criticalPatientsList.push({
            patient_id: adm.patient_id,
            patient_name: adm.patient_name,
            ward_name: adm.ward_name,
            bed_no: adm.bed_no,
            attending_doctor: adm.attending_doctor,
            diagnosis: adm.diagnosis,
            vitals: v,
            reason: `SpO2: ${v.spo2 || 'N/A'}% • BP: ${v.bp || 'N/A'} • Temp: ${v.temperature ? `${v.temperature}${parseFloat(String(v.temperature)) <= 45 ? '°C' : '°F'}` : 'N/A'}`
          })
        } else if (v.status === 'ABNORMAL') {
          abnormalCount++
        }
      }
    }

    // 3. Medications due / pending MAR
    const prescriptions = await prisma.prescription.findMany({
      where: {
        patient_id: { in: patientIds.length > 0 ? patientIds : ['NONE'] },
        dispense_status: { in: ['DISPENSED', 'VERIFIED', 'PENDING'] }
      }
    })

    const startOfToday = new Date()
    startOfToday.setHours(0, 0, 0, 0)
    const administeredToday = await prisma.medicationAdministration.findMany({
      where: {
        patient_id: { in: patientIds.length > 0 ? patientIds : ['NONE'] },
        status: 'GIVEN',
        created_at: { gte: startOfToday }
      }
    })

    const medsDueCount = Math.max(0, prescriptions.length - administeredToday.length)

    // 4. Pending Nursing Tasks
    const whereTasks: any = { status: { in: ['PENDING', 'IN_PROGRESS'] } }
    if (wardName && wardName !== 'ALL') {
      whereTasks.ward_name = wardName
    }

    const pendingTasks = await prisma.nursingTask.findMany({
      where: whereTasks,
      orderBy: [{ priority: 'desc' }, { created_at: 'asc' }]
    })

    const urgentTasksCount = pendingTasks.filter(t => t.priority === 'URGENT' || t.priority === 'CRITICAL').length

    // 5. Active Shift Info
    let activeShift = null
    if (nurseIdStr) {
      const nurseId = parseInt(nurseIdStr)
      if (!isNaN(nurseId)) {
        activeShift = await prisma.nurseShift.findFirst({
          where: { nurse_id: nurseId, status: 'ACTIVE' },
          orderBy: { start_time: 'desc' }
        })
      }
    }

    // 6. Ward Bed Occupancy Stats (scoped to ward filter when selected)
    const wardBeds = await prisma.wardBed.findMany({
      where: wardName && wardName !== 'ALL' ? { ward_name: wardName } : undefined,
      orderBy: [{ ward_name: 'asc' }, { bed_no: 'asc' }]
    })

    const totalBeds = wardBeds.length
    const occupiedBeds = wardBeds.filter(b => b.status === 'OCCUPIED').length
    const availableBeds = wardBeds.filter(b => b.status === 'AVAILABLE').length

    // 7. Recent critical lab results
    const criticalLabs = await prisma.labRequest.findMany({
      where: {
        patient_id: { in: patientIds.length > 0 ? patientIds : ['NONE'] },
        is_critical: true
      },
      orderBy: { created_at: 'desc' },
      take: 5
    })

    return NextResponse.json({
      stats: {
        myPatientsCount: admissions.length,
        medicationsDueCount: medsDueCount,
        vitalsDueCount: Math.max(0, admissions.length - Object.keys(latestVitalsByPatient).length),
        pendingTasksCount: pendingTasks.length,
        urgentTasksCount,
        criticalCount,
        abnormalCount,
        totalBeds,
        occupiedBeds,
        availableBeds
      },
      criticalPatients: criticalPatientsList,
      criticalLabs,
      pendingTasks: pendingTasks.slice(0, 10),
      activeShift,
      admissions: admissions.slice(0, 10)
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error fetching nurse dashboard data:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch nurse dashboard' }, { status: 500 })
  }
}
