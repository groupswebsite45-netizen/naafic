export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { isAdminRole, getNormalizedRole, getStaffNameVariants } from '@/lib/userIsolation'

// Vital Signs Threshold Evaluator
function evaluateVitalStatus(vitals: {
  temperature?: string
  bp?: string
  pulse?: string
  spo2?: string
  resp_rate?: string
  blood_sugar?: string
  pain_score?: number
}) {
  let isCritical = false
  let isAbnormal = false

  // SpO2 check
  if (vitals.spo2) {
    const spo2Val = parseInt(vitals.spo2)
    if (!isNaN(spo2Val)) {
      if (spo2Val < 90) isCritical = true
      else if (spo2Val < 95) isAbnormal = true
    }
  }

  // Temperature check (auto-detect °C vs °F)
  if (vitals.temperature) {
    const tempVal = parseFloat(vitals.temperature)
    if (!isNaN(tempVal)) {
      if (tempVal <= 45) {
        // Celsius (°C): Normal 36.0-38.0, Abnormal >38.0 or <36.0, Critical >=39.5 or <35.0
        if (tempVal >= 39.5 || tempVal < 35.0) isCritical = true
        else if (tempVal > 38.0 || tempVal < 36.0) isAbnormal = true
      } else {
        // Fahrenheit (°F)
        if (tempVal >= 103.0 || tempVal < 95.0) isCritical = true
        else if (tempVal > 100.4 || tempVal < 96.8) isAbnormal = true
      }
    }
  }

  // Pulse check
  if (vitals.pulse) {
    const pulseVal = parseInt(vitals.pulse)
    if (!isNaN(pulseVal)) {
      if (pulseVal > 130 || pulseVal < 45) isCritical = true
      else if (pulseVal > 100 || pulseVal < 60) isAbnormal = true
    }
  }

  // Blood Pressure check (e.g. "190/115" or "80/50")
  if (vitals.bp && vitals.bp.includes('/')) {
    const [sysStr, diaStr] = vitals.bp.split('/')
    const sys = parseInt(sysStr)
    const dia = parseInt(diaStr)
    if (!isNaN(sys) && !isNaN(dia)) {
      if (sys >= 180 || sys < 85 || dia >= 110 || dia < 50) isCritical = true
      else if (sys >= 140 || sys < 90 || dia >= 90 || dia < 60) isAbnormal = true
    }
  }

  // Respiratory Rate check
  if (vitals.resp_rate) {
    const rrVal = parseInt(vitals.resp_rate)
    if (!isNaN(rrVal)) {
      if (rrVal > 30 || rrVal < 8) isCritical = true
      else if (rrVal > 22 || rrVal < 12) isAbnormal = true
    }
  }

  // Blood Sugar check (mg/dL)
  if (vitals.blood_sugar) {
    const bsVal = parseFloat(vitals.blood_sugar)
    if (!isNaN(bsVal)) {
      if (bsVal > 350 || bsVal < 60) isCritical = true
      else if (bsVal > 180 || bsVal < 70) isAbnormal = true
    }
  }

  if (isCritical) return 'CRITICAL'
  if (isAbnormal) return 'ABNORMAL'
  return 'NORMAL'
}

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
    }
    const { searchParams } = new URL(req.url)
    const patientId = searchParams.get('patient_id')
    const limit = parseInt(searchParams.get('limit') || '50')

    const where: any = {}
    if (patientId) where.patient_id = patientId

    const vitals = await prisma.vitalSigns.findMany({
      where,
      orderBy: { created_at: 'desc' },
      take: limit
    })

    return NextResponse.json(vitals)
  } catch (err: any) {
    console.error('Error fetching vitals:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch vitals' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ detail: 'Authentication required to record vital signs.' }, { status: 401 })
    }
    const body = await req.json()
    const {
      patient_id,
      admission_id,
      recorded_by,
      temperature,
      bp,
      pulse,
      spo2,
      resp_rate,
      weight,
      height,
      blood_sugar,
      pain_score,
      consciousness,
      notes
    } = body

    if (!patient_id) {
      return NextResponse.json({ detail: 'patient_id is required' }, { status: 400 })
    }

    // Strict Data Type & Physiological Bounds Validation
    // 1. Blood Pressure Validation
    if (bp) {
      const bpPattern = /^\s*(\d{2,3})\s*\/\s*(\d{2,3})\s*$/
      const match = String(bp).match(bpPattern)
      if (!match) {
        return NextResponse.json(
          { detail: 'Invalid Blood Pressure (BP). Must be numeric in Systolic/Diastolic format (e.g. 120/80).' },
          { status: 400 }
        )
      }
      const sys = parseInt(match[1])
      const dia = parseInt(match[2])
      if (sys < 50 || sys > 260 || dia < 30 || dia > 160) {
        return NextResponse.json(
          { detail: `Blood Pressure out of physiological limits (Systolic: 50-260, Diastolic: 30-160 mmHg). Received: ${bp}` },
          { status: 400 }
        )
      }
      if (sys <= dia) {
        return NextResponse.json(
          { detail: `Systolic pressure (${sys}) must be greater than Diastolic pressure (${dia}).` },
          { status: 400 }
        )
      }
    }

    // 2. Temperature Validation
    if (temperature) {
      const cleanTempStr = String(temperature).replace(/[^\d.-]/g, '')
      const tempNum = parseFloat(cleanTempStr)
      if (isNaN(tempNum) || tempNum <= 0) {
        return NextResponse.json(
          { detail: 'Invalid Temperature. Must be a valid numeric decimal (e.g. 98.6 or 37.0).' },
          { status: 400 }
        )
      }
      const isValidF = tempNum >= 85.0 && tempNum <= 112.0
      const isValidC = tempNum >= 30.0 && tempNum <= 44.0
      if (!isValidF && !isValidC) {
        return NextResponse.json(
          { detail: `Temperature out of valid clinical range (85.0°F - 112.0°F or 30.0°C - 44.0°C). Received: ${temperature}` },
          { status: 400 }
        )
      }
    }

    // 3. SpO2 Validation
    if (spo2) {
      const spo2Num = parseInt(String(spo2).replace(/[^\d]/g, ''))
      if (isNaN(spo2Num) || spo2Num < 40 || spo2Num > 100) {
        return NextResponse.json(
          { detail: `Invalid Oxygen Saturation (SpO2). Must be an integer percentage between 40% and 100%. Received: ${spo2}` },
          { status: 400 }
        )
      }
    }

    // 4. Pulse Validation
    if (pulse) {
      const pulseNum = parseInt(String(pulse).replace(/[^\d]/g, ''))
      if (isNaN(pulseNum) || pulseNum < 25 || pulseNum > 260) {
        return NextResponse.json(
          { detail: `Invalid Pulse Rate. Must be an integer between 25 and 260 BPM. Received: ${pulse}` },
          { status: 400 }
        )
      }
    }

    // 5. Respiratory Rate Validation
    if (resp_rate) {
      const rrNum = parseInt(String(resp_rate).replace(/[^\d]/g, ''))
      if (isNaN(rrNum) || rrNum < 4 || rrNum > 70) {
        return NextResponse.json(
          { detail: `Invalid Respiratory Rate. Must be an integer between 4 and 70 breaths/min. Received: ${resp_rate}` },
          { status: 400 }
        )
      }
    }

    // 6. Blood Sugar Validation
    if (blood_sugar) {
      const bsNum = parseFloat(String(blood_sugar).replace(/[^\d.-]/g, ''))
      if (isNaN(bsNum) || bsNum < 15 || bsNum > 900) {
        return NextResponse.json(
          { detail: `Invalid Blood Glucose. Must be a numeric value between 15 and 900 mg/dL. Received: ${blood_sugar}` },
          { status: 400 }
        )
      }
    }

    // 7. Pain Score Validation
    if (pain_score !== undefined && pain_score !== '') {
      const psNum = parseInt(String(pain_score))
      if (isNaN(psNum) || psNum < 0 || psNum > 10) {
        return NextResponse.json(
          { detail: 'Invalid Pain Score. Must be an integer between 0 and 10.' },
          { status: 400 }
        )
      }
    }

    const calculatedStatus = evaluateVitalStatus({
      temperature,
      bp,
      pulse,
      spo2,
      resp_rate,
      blood_sugar,
      pain_score: pain_score ? parseInt(pain_score) : 0
    })

    const newVitals = await prisma.vitalSigns.create({
      data: {
        patient_id,
        admission_id: admission_id || null,
        recorded_by: user?.full_name || recorded_by || 'Nurse Staff',
        temperature: temperature || null,
        bp: bp || null,
        pulse: pulse || null,
        spo2: spo2 || null,
        resp_rate: resp_rate || null,
        weight: weight || null,
        height: height || null,
        blood_sugar: blood_sugar || null,
        pain_score: pain_score !== undefined ? parseInt(pain_score) : 0,
        consciousness: consciousness || 'Alert & Oriented',
        status: calculatedStatus,
        notes: notes || ''
      }
    })

    // Log in Audit Trail
    await prisma.auditLog.create({
      data: {
        user_name: recorded_by || 'Nurse Staff',
        user_role: 'NURSE',
        action: 'VITAL_SIGN_RECORDED',
        entity: 'VitalSigns',
        entity_id: String(newVitals.id),
        details: `Recorded vitals for Patient ${patient_id}: BP ${bp || 'N/A'}, Temp ${temperature || 'N/A'}, SpO2 ${spo2 || 'N/A'}% [${calculatedStatus}]`
      }
    })

    // If critical, trigger notification to Doctor
    if (calculatedStatus === 'CRITICAL') {
      let targetDocEmail: string | null = null
      const patient = await prisma.patient.findFirst({
        where: { patient_id: String(patient_id) }
      })
      if (patient?.assigned_doctor) {
        const docUser = await prisma.user.findFirst({
          where: {
            full_name: { contains: patient.assigned_doctor.replace(/^(Dr\.|Doctor)\s*/i, '').trim() },
            role: 'DOCTOR'
          }
        })
        if (docUser?.email) targetDocEmail = docUser.email.toLowerCase().trim()
      }

      await prisma.notification.create({
        data: {
          title: `CRITICAL VITALS: Patient ${patient?.full_name || patient_id}`,
          message: `Critical vital reading recorded by ${recorded_by || 'Nurse'}: BP ${bp || 'N/A'}, SpO2 ${spo2 || 'N/A'}%, Temp ${temperature || 'N/A'}. Immediate review requested.`,
          type: 'CRITICAL_ALERT',
          priority: 'URGENT',
          recipient_role: 'DOCTOR',
          recipient_email: targetDocEmail,
          related_entity: 'VitalSigns',
          related_entity_id: String(newVitals.id),
          patient_id
        }
      })
    }

    // Auto-complete matching Vitals Check nursing tasks (only complete Blood Sugar if actually recorded)
    try {
      const completedTypes = ['Vitals']
      if (blood_sugar && String(blood_sugar).trim() !== '') {
        completedTypes.push('Blood Sugar')
      }
      await prisma.nursingTask.updateMany({
        where: {
          patient_id,
          task_type: { in: completedTypes },
          status: { not: 'COMPLETED' }
        },
        data: {
          status: 'COMPLETED',
          completed_at: new Date()
        }
      })
    } catch (taskErr) {
      console.error('Error completing nursing task on vitals:', taskErr)
    }

    return NextResponse.json(newVitals, { status: 201 })
  } catch (err: any) {
    console.error('Error saving vital signs:', err)
    return NextResponse.json({ detail: err.message || 'Failed to record vital signs' }, { status: 500 })
  }
}
