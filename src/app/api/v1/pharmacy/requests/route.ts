export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET(req: Request) {
  try {
    const alerts = await prisma.pharmacyAlert.findMany({
      where: {
        alert_type: 'PRESCRIPTION_REQUEST'
      },
      orderBy: {
        created_at: 'desc'
      }
    })

    const requests = alerts.map(alert => {
      let details: any = {}
      try {
        details = JSON.parse(alert.message)
      } catch (e) {
        details = { text: alert.message }
      }

      return {
        id: alert.id,
        requestId: alert.alert_id,
        patientName: details.patient_name || details.patientName || 'Unknown Patient',
        patientId: details.patient_id || details.patientId || 'N/A',
        prescriptionId: details.prescription_id || details.prescriptionId || 'N/A',
        doctorName: details.doctor_name || details.doctorName || 'Doctor',
        medicine: alert.medicine_name || details.medicine || 'Medicine',
        strength: details.strength || '',
        dosageForm: details.dosage_form || details.dosageForm || 'Tablet',
        quantityRequested: details.quantity_requested || details.quantityRequested || 1,
        priority: details.priority || (alert.severity === 'CRITICAL' ? 'High' : 'Normal'),
        status: details.status || 'Pending',
        notes: details.notes || '',
        createdAt: alert.created_at,
        isRead: alert.is_read
      }
    })

    return NextResponse.json(requests)
  } catch (err: any) {
    console.error('Fetch pharmacy requests error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const {
      patientName,
      patientId,
      prescriptionId,
      doctorName,
      medicine,
      strength,
      dosageForm,
      quantityRequested,
      priority,
      notes
    } = body

    if (!medicine) {
      return NextResponse.json({ error: 'Medicine name is required' }, { status: 400 })
    }

    const alertId = `REQ-${Date.now()}-${Math.floor(Math.random() * 1000)}`
    const medDisplayName = `${medicine}${strength ? ` ${strength}` : ''}`.trim()
    const qty = parseInt(quantityRequested) || 1

    const payload = {
      patient_name: patientName || 'Patient',
      patient_id: patientId || 'P-001',
      prescription_id: prescriptionId || `RX-${Date.now().toString().slice(-5)}`,
      doctor_name: doctorName || 'Doctor',
      medicine,
      strength: strength || '',
      dosage_form: dosageForm || 'Tablet',
      quantity_requested: qty,
      priority: priority || 'High',
      status: 'Pending',
      notes: notes || 'Shortage / Out of stock request by physician'
    }

    const alert = await prisma.pharmacyAlert.create({
      data: {
        alert_id: alertId,
        alert_type: 'PRESCRIPTION_REQUEST',
        medicine_name: medDisplayName,
        message: JSON.stringify(payload),
        severity: priority === 'High' ? 'CRITICAL' : 'WARNING',
        is_read: false
      }
    })

    // Also create system Notification for pharmacists
    try {
      await prisma.notification.create({
        data: {
          title: `Prescription Request: ${medDisplayName}`,
          message: `${payload.doctor_name} requested supply of ${qty} ${payload.dosage_form}s of ${medDisplayName} for ${payload.patient_name} (${payload.patient_id})`,
          type: 'PRESCRIPTION_REQUEST',
          priority: priority === 'High' ? 'HIGH' : 'NORMAL',
          recipient_role: 'PHARMACIST',
          related_entity: 'PRESCRIPTION_REQUEST',
          related_entity_id: alertId,
          patient_id: payload.patient_id
        }
      })
    } catch (notifErr) {
      console.warn('Could not create notification record:', notifErr)
    }

    return NextResponse.json({
      success: true,
      requestId: alertId,
      request: {
        id: alert.id,
        requestId: alertId,
        ...payload,
        createdAt: alert.created_at
      }
    })
  } catch (err: any) {
    console.error('Create pharmacy request error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  try {
    const body = await req.json()
    const { requestId, status, pharmacistNotes } = body

    if (!requestId || !status) {
      return NextResponse.json({ error: 'requestId and status are required' }, { status: 400 })
    }

    const alert = await prisma.pharmacyAlert.findUnique({
      where: { alert_id: requestId }
    })

    if (!alert) {
      return NextResponse.json({ error: 'Request not found' }, { status: 404 })
    }

    let payload: any = {}
    try {
      payload = JSON.parse(alert.message)
    } catch (e) {
      payload = { text: alert.message }
    }

    payload.status = status
    if (pharmacistNotes) {
      payload.pharmacist_notes = pharmacistNotes
    }
    payload.updated_at = new Date().toISOString()

    const updated = await prisma.pharmacyAlert.update({
      where: { alert_id: requestId },
      data: {
        message: JSON.stringify(payload),
        is_read: true
      }
    })

    return NextResponse.json({
      success: true,
      request: {
        id: updated.id,
        requestId: updated.alert_id,
        ...payload
      }
    })
  } catch (err: any) {
    console.error('Update pharmacy request error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
