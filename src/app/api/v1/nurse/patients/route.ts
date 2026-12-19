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
    const status = searchParams.get('status')
    const search = searchParams.get('search')

    const where: any = { status: { in: ['ADMITTED', 'UNDER_TREATMENT', 'OBSERVATION', 'CRITICAL', 'PENDING_BED_ASSIGNMENT'] } }
    if (wardName && wardName !== 'ALL') {
      where.ward_name = wardName
    }
    if (search) {
      where.OR = [
        { patient_name: { contains: search } },
        { patient_id: { contains: search } },
        { bed_no: { contains: search } },
        { diagnosis: { contains: search } },
        { attending_doctor: { contains: search } }
      ]
    }

    const admissions = await prisma.admission.findMany({
      where,
      orderBy: { created_at: 'desc' }
    })

    const patientIds = admissions.map(a => a.patient_id)

    // Fetch demographics, vitals, active tasks, and active IVs in parallel
    const [patients, vitals, tasks, activeIvs, activeMeds] = await Promise.all([
      prisma.patient.findMany({
        where: { patient_id: { in: patientIds.length > 0 ? patientIds : ['NONE'] } }
      }),
      prisma.vitalSigns.findMany({
        where: { patient_id: { in: patientIds.length > 0 ? patientIds : ['NONE'] } },
        orderBy: { created_at: 'desc' }
      }),
      prisma.nursingTask.findMany({
        where: {
          patient_id: { in: patientIds.length > 0 ? patientIds : ['NONE'] },
          status: { in: ['PENDING', 'IN_PROGRESS'] }
        }
      }),
      prisma.ivMonitoring.findMany({
        where: {
          patient_id: { in: patientIds.length > 0 ? patientIds : ['NONE'] },
          status: 'RUNNING'
        }
      }),
      prisma.prescription.findMany({
        where: {
          patient_id: { in: patientIds.length > 0 ? patientIds : ['NONE'] }
        }
      })
    ])

    const patientMap: Record<string, any> = {}
    for (const p of patients) patientMap[p.patient_id] = p

    const latestVitalsMap: Record<string, any> = {}
    for (const v of vitals) {
      if (!latestVitalsMap[v.patient_id]) {
        latestVitalsMap[v.patient_id] = v
      }
    }

    const taskCountMap: Record<string, number> = {}
    for (const t of tasks) {
      if (t.patient_id) {
        taskCountMap[t.patient_id] = (taskCountMap[t.patient_id] || 0) + 1
      }
    }

    const activeIvMap: Record<string, any> = {}
    for (const iv of activeIvs) {
      activeIvMap[iv.patient_id] = iv
    }

    const activeMedsCountMap: Record<string, number> = {}
    for (const m of activeMeds) {
      activeMedsCountMap[m.patient_id] = (activeMedsCountMap[m.patient_id] || 0) + 1
    }

    // Assemble unified patient nursing roster
    const enrichedPatients = admissions.map(adm => {
      const demo = patientMap[adm.patient_id] || {}
      const v = latestVitalsMap[adm.patient_id] || null
      
      // Determine real-time clinical status
      let clinicalStatus = 'Stable'
      if (v) {
        const tempNum = v.temperature ? parseFloat(String(v.temperature)) : NaN
        const isCritTemp = !isNaN(tempNum) && ((tempNum <= 45 && tempNum >= 39.2) || (tempNum > 45 && tempNum > 102.5))
        const isAbnTemp = !isNaN(tempNum) && ((tempNum <= 45 && tempNum >= 38.0) || (tempNum > 45 && tempNum > 100.4))
        if (v.status === 'CRITICAL' || (v.spo2 && parseInt(v.spo2) < 90) || isCritTemp) {
          clinicalStatus = 'Critical'
        } else if (v.status === 'ABNORMAL' || (v.spo2 && parseInt(v.spo2) < 94) || isAbnTemp) {
          clinicalStatus = 'Abnormal'
        } else if (taskCountMap[adm.patient_id] > 0 || activeIvMap[adm.patient_id]) {
          clinicalStatus = 'Monitoring'
        }
      } else {
        clinicalStatus = 'Monitoring'
      }

      return {
        id: adm.id,
        admission_id: adm.admission_id,
        patient_id: adm.patient_id,
        patient_name: adm.patient_name,
        age: demo.age ?? null,
        gender: demo.gender || 'Unknown',
        blood_group: demo.blood_group || 'Unknown',
        allergies: demo.allergies || 'Not Recorded',
        ward_name: adm.ward_name,
        bed_no: adm.bed_no,
        attending_doctor: adm.attending_doctor,
        admission_date: adm.admission_date,
        admission_reason: adm.admission_reason,
        diagnosis: adm.diagnosis || 'Clinical Inpatient Care',
        treatment_plan: adm.treatment_plan,
        clinical_status: clinicalStatus,
        latest_vitals: v,
        pending_tasks_count: taskCountMap[adm.patient_id] || 0,
        active_iv: activeIvMap[adm.patient_id] || null,
        active_medications_count: activeMedsCountMap[adm.patient_id] || 0
      }
    })

    // Filter by clinical status if requested
    const filtered = status && status !== 'ALL'
      ? enrichedPatients.filter(p => p.clinical_status.toUpperCase() === status.toUpperCase())
      : enrichedPatients

    return NextResponse.json(filtered)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error fetching nurse patients:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch patients' }, { status: 500 })
  }
}
