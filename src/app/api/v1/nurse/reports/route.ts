export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireRoles } from '@/lib/auth'

export async function GET(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR'])
    const { searchParams } = new URL(req.url)
    const wardName = searchParams.get('ward')
    const reportType = searchParams.get('type') || 'DAILY_SUMMARY'
    const date = searchParams.get('date')

    // Fetch live ward admissions
    const whereAdm: any = { status: { in: ['ADMITTED', 'UNDER_TREATMENT', 'OBSERVATION', 'CRITICAL'] } }
    if (wardName && wardName !== 'ALL') whereAdm.ward_name = wardName

    const admissions = await prisma.admission.findMany({
      where: whereAdm,
      orderBy: { created_at: 'desc' }
    })

    const patientIds = admissions.map(a => a.patient_id)

    const [vitals, mars, ivs, tasks, notes, handovers, incidents] = await Promise.all([
      prisma.vitalSigns.findMany({
        where: { patient_id: { in: patientIds.length > 0 ? patientIds : ['NONE'] } },
        orderBy: { created_at: 'desc' },
        take: 100
      }),
      prisma.medicationAdministration.findMany({
        where: { patient_id: { in: patientIds.length > 0 ? patientIds : ['NONE'] } },
        orderBy: { created_at: 'desc' },
        take: 100
      }),
      prisma.ivMonitoring.findMany({
        where: { patient_id: { in: patientIds.length > 0 ? patientIds : ['NONE'] } },
        orderBy: { created_at: 'desc' }
      }),
      prisma.nursingTask.findMany({
        where: { patient_id: { in: patientIds.length > 0 ? patientIds : ['NONE'] } },
        orderBy: { created_at: 'desc' }
      }),
      prisma.nursingNote.findMany({
        where: { patient_id: { in: patientIds.length > 0 ? patientIds : ['NONE'] } },
        orderBy: { created_at: 'desc' },
        take: 50
      }),
      prisma.nursingHandover.findMany({
        where: wardName && wardName !== 'ALL' ? { ward_name: wardName } : {},
        orderBy: { created_at: 'desc' },
        take: 20
      }),
      prisma.incidentReport.findMany({
        orderBy: { created_at: 'desc' },
        take: 20
      })
    ])

    const marGivenCount = mars.filter(m => m.status === 'GIVEN').length
    const marRefusedCount = mars.filter(m => m.status === 'REFUSED' || m.status === 'NOT_GIVEN').length
    const criticalVitalsCount = vitals.filter(v => v.status === 'CRITICAL').length
    const tasksCompletedCount = tasks.filter(t => t.status === 'COMPLETED').length
    const tasksPendingCount = tasks.filter(t => t.status === 'PENDING').length

    return NextResponse.json({
      reportType,
      generatedAt: new Date().toISOString(),
      wardFilter: wardName || 'ALL',
      summary: {
        totalAdmittedPatients: admissions.length,
        vitalsRecorded: vitals.length,
        criticalVitalsCount,
        marGivenCount,
        marRefusedCount,
        activeIvCount: ivs.filter(i => i.status === 'RUNNING').length,
        tasksCompletedCount,
        tasksPendingCount,
        notesLogged: notes.length,
        incidentsCount: incidents.length
      },
      admissions,
      vitals: vitals.slice(0, 20),
      mars: mars.slice(0, 20),
      ivs,
      tasks: tasks.slice(0, 20),
      notes: notes.slice(0, 15),
      handovers,
      incidents
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error generating nursing reports:', err)
    return NextResponse.json({ detail: err.message || 'Failed to generate report' }, { status: 500 })
  }
}
