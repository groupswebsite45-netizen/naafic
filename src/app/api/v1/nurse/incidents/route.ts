export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireRoles } from '@/lib/auth'

export async function GET(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR', 'RECEPTIONIST'])
    const { searchParams } = new URL(req.url)
    const status = searchParams.get('status')
    const type = searchParams.get('type')

    const where: any = {}
    if (status && status !== 'ALL') where.status = status
    if (type && type !== 'ALL') where.incident_type = type

    const incidents = await prisma.incidentReport.findMany({
      where,
      orderBy: { created_at: 'desc' }
    })

    return NextResponse.json(incidents)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error fetching incident reports:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch incidents' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    await requireRoles(req, ['NURSE', 'DOCTOR'])
    const body = await req.json()
    const {
      patient_id,
      patient_name,
      admission_id,
      incident_type,
      incident_date,
      incident_time,
      location,
      description,
      immediate_action,
      nurse_id,
      nurse_name,
      supervisor_notified,
      supervisor_name
    } = body

    if (!incident_type || !location || !description || !immediate_action) {
      return NextResponse.json({ detail: 'incident_type, location, description, and immediate_action are required' }, { status: 400 })
    }

    const now = new Date()
    const incident = await prisma.incidentReport.create({
      data: {
        patient_id: patient_id || null,
        patient_name: patient_name || null,
        admission_id: admission_id || null,
        incident_type,
        incident_date: incident_date || now.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }),
        incident_time: incident_time || now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        location,
        description,
        immediate_action,
        nurse_id: nurse_id ? parseInt(nurse_id) : null,
        nurse_name: nurse_name || 'Staff Nurse',
        supervisor_notified: Boolean(supervisor_notified !== false),
        supervisor_name: supervisor_name || 'Matron / Nurse Supervisor',
        status: 'REPORTED'
      }
    })

    // Log in Audit Trail
    await prisma.auditLog.create({
      data: {
        user_name: nurse_name || 'Staff Nurse',
        user_role: 'NURSE',
        action: 'INCIDENT_REPORTED',
        entity: 'IncidentReport',
        entity_id: String(incident.id),
        details: `Safety incident reported: ${incident_type} at ${location}. Immediate action: ${immediate_action}`
      }
    })

    // Trigger urgent alert to Supervisor & Admin
    await prisma.notification.create({
      data: {
        title: `SAFETY INCIDENT: ${incident_type}`,
        message: `Incident reported at ${location} by ${nurse_name || 'Nurse'}: ${description}. Immediate action taken: ${immediate_action}`,
        type: 'INCIDENT_ALERT',
        priority: 'CRITICAL',
        recipient_role: 'ADMIN',
        related_entity: 'IncidentReport',
        related_entity_id: String(incident.id),
        patient_id: patient_id || null
      }
    })

    return NextResponse.json(incident, { status: 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error reporting incident:', err)
    return NextResponse.json({ detail: err.message || 'Failed to submit incident report' }, { status: 500 })
  }
}
