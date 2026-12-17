export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validatePatientName, validateAmount } from '@/lib/validation'
import { getCurrentUser } from '@/lib/auth'
import { isAdminRole, getNormalizedRole, getStaffNameVariants, getReceptionistOwnedPatientIds } from '@/lib/userIsolation'

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
    }
    const { searchParams } = new URL(req.url)
    const status = searchParams.get('status')
    const patientId = searchParams.get('patient_id')
    const wardName = searchParams.get('ward')
    const search = searchParams.get('search')

    const andConditions: any[] = []
    if (user && !isAdminRole(user)) {
      const role = getNormalizedRole(user)
      if (role === 'RECEPTIONIST') {
        const ownedIds = await getReceptionistOwnedPatientIds(user.id)
        andConditions.push({
          OR: [
            { created_by_id: user.id },
            ...(ownedIds.length > 0 ? [{ patient_id: { in: ownedIds } }] : [])
          ]
        })
      } else if (role === 'DOCTOR') {
        const variants = getStaffNameVariants(user)
        andConditions.push({
          OR: [
            { created_by_id: user.id },
            ...(variants.length > 0 ? [{ attending_doctor: { in: variants } }] : [])
          ]
        })
      }
    }
    if (status && status !== 'ALL') {
      andConditions.push({ status })
    }
    if (patientId) {
      andConditions.push({ patient_id: patientId })
    }
    if (wardName) {
      andConditions.push({ ward_name: wardName })
    }
    if (search) {
      andConditions.push({
        OR: [
          { patient_name: { contains: search } },
          { patient_id: { contains: search } },
          { admission_id: { contains: search } },
          { bed_no: { contains: search } },
          { attending_doctor: { contains: search } }
        ]
      })
    }
    const where: any = andConditions.length > 0 ? { AND: andConditions } : {}

    const admissions = await prisma.admission.findMany({
      where,
      orderBy: { created_at: 'desc' }
    })

    // Enrich each admission with live bed billing totals (days stayed, total bill, paid, remaining balance)
    const admissionIds = admissions.map(a => a.admission_id).filter(Boolean)
    const invoiceNos = admissions.map(a => a.invoice_no).filter(Boolean) as string[]
    const relatedPayments = (admissionIds.length > 0 || invoiceNos.length > 0)
      ? await prisma.payment.findMany({
          where: {
            OR: [
              ...(admissionIds.length > 0 ? [{ related_id: { in: admissionIds } }] : []),
              ...(invoiceNos.length > 0 ? [{ invoice_no: { in: invoiceNos } }] : [])
            ],
            NOT: { is_void: true }
          },
          orderBy: { created_at: 'desc' }
        }).catch(() => [])
      : []

    const enrichedAdmissions = admissions.map(adm => {
      const start = adm.created_at ? new Date(adm.created_at) : new Date()
      let end = new Date()
      if ((adm.status || '').toUpperCase() === 'DISCHARGED' && adm.discharge_date) {
        const parsedEnd = new Date(adm.discharge_date)
        if (!isNaN(parsedEnd.getTime())) end = parsedEnd
      }
      const daysStayed = Math.max(1, Math.ceil(Math.max(0, end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)))
      const dailyRate = Math.max(0, Number(adm.daily_rate ?? 25))
      const totalBedBill = Number((daysStayed * dailyRate).toFixed(2))

      const matchingPaid = relatedPayments.filter(p => {
        const matchesAdm = p.related_id === adm.admission_id || (adm.invoice_no && p.invoice_no === adm.invoice_no)
        const st = (p.status || '').toLowerCase()
        return matchesAdm && (st === 'paid' || st === 'completed') && Number(p.amount || 0) > 0
      })
      const amountPaid = Number(matchingPaid.reduce((sum, p) => sum + Number(p.amount || 0), 0).toFixed(2))
      const remainingBalance = Number(Math.max(0, totalBedBill - amountPaid).toFixed(2))
      const billingStatus = (totalBedBill === 0 || remainingBalance <= 0)
        ? 'PAID'
        : (amountPaid > 0 ? 'PARTIALLY_PAID' : 'UNPAID')

      return {
        ...adm,
        days_stayed: daysStayed,
        total_bed_bill: totalBedBill,
        amount_paid: amountPaid,
        remaining_balance: remainingBalance,
        billing_status: billingStatus,
        payments_count: matchingPaid.length
      }
    })

    return NextResponse.json(enrichedAdmissions)
  } catch (err: any) {
    console.error('Error fetching admissions:', err)
    return NextResponse.json({ detail: err.message || 'Failed to fetch admissions' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
    }
    const body = await req.json()
    const {
      patient_id,
      patient_name,
      visit_id,
      ward_name,
      room_no,
      bed_no,
      daily_rate,
      attending_doctor,
      admission_reason,
      diagnosis,
      treatment_plan,
      daily_notes,
      status
    } = body

    if (!patient_id || !patient_name || !ward_name || !bed_no) {
      return NextResponse.json(
        { detail: 'patient_id, patient_name, ward_name, and bed_no are required' },
        { status: 400 }
      )
    }

    const nameRes = validatePatientName(patient_name)
    if (!nameRes.valid) {
      return NextResponse.json({ detail: nameRes.error }, { status: 400 })
    }

    if (daily_rate !== undefined && daily_rate !== null && String(daily_rate).trim() !== '') {
      const rateRes = validateAmount(daily_rate, 'Daily bed fee', 0)
      if (!rateRes.valid) {
        return NextResponse.json({ detail: rateRes.error }, { status: 400 })
      }
    }

    const cleanBedNo = bed_no.trim()
    const cleanWard = ward_name.trim()
    const cleanRoom = (room_no || 'Room 1').trim()

    // Transactional admission execution with double-assignment & concurrency prevention
    const newAdmission = await prisma.$transaction(async (tx) => {
      // 1. RULE 11: Check if patient is already actively admitted in another bed
      const activeAdmission = await tx.admission.findFirst({
        where: {
          patient_id,
          status: { in: ['ADMITTED', 'UNDER_TREATMENT', 'OBSERVATION', 'CRITICAL'] }
        }
      })

      if (activeAdmission) {
        throw new Error(
          `This patient is already admitted in ${activeAdmission.ward_name}, ${activeAdmission.room_no || 'Room 1'}, Bed ${activeAdmission.bed_no}. Please use the Transfer workflow instead.`
        )
      }

      // 2. Check if bed exists and is available
      const targetBed = await tx.wardBed.findFirst({
        where: { ward_name: cleanWard, bed_no: cleanBedNo }
      })

      if (targetBed) {
        if (targetBed.status === 'MAINTENANCE') {
          throw new Error(`Bed ${cleanBedNo} is unavailable — currently under maintenance.`)
        }
        if (targetBed.status === 'OCCUPIED') {
          throw new Error(`Bed ${cleanBedNo} is already occupied by another patient.`)
        }
        if (targetBed.status === 'RESERVED') {
          throw new Error(`Bed ${cleanBedNo} is currently reserved.`)
        }
      }

      // 3. RULE 2: Check room capacity
      const room = await tx.room.findFirst({
        where: {
          ward_name: cleanWard,
          room_no: cleanRoom
        }
      })

      const occupiedInRoom = await tx.wardBed.count({
        where: {
          ward_name: cleanWard,
          room_no: cleanRoom,
          status: 'OCCUPIED'
        }
      })

      const roomCapacity = room?.capacity || 4
      if (occupiedInRoom >= roomCapacity) {
        throw new Error(`Room "${cleanRoom}" is Full (${occupiedInRoom}/${roomCapacity} occupied). Cannot admit additional patients to this room.`)
      }

      // 4. Resolve daily rate (Priority: explicitly supplied > bed rate > room rate > type-based default)
      let resolvedDailyRate: number
      if (daily_rate !== undefined && daily_rate !== null && !isNaN(Number(daily_rate))) {
        resolvedDailyRate = Number(daily_rate)
      } else if (targetBed?.daily_rate != null) {
        resolvedDailyRate = Number(targetBed.daily_rate)
      } else if (room?.daily_rate != null) {
        resolvedDailyRate = Number(room.daily_rate)
      } else {
        const combined = `${cleanWard} ${cleanRoom} ${targetBed?.bed_type || ''}`.toLowerCase()
        if (combined.includes('vip')) resolvedDailyRate = 85.0
        else if (combined.includes('icu') || combined.includes('critical')) resolvedDailyRate = 120.0
        else if (combined.includes('semi-private')) resolvedDailyRate = 50.0
        else if (combined.includes('maternity')) resolvedDailyRate = 35.0
        else if (combined.includes('surgical')) resolvedDailyRate = 45.0
        else if (combined.includes('pediatric')) resolvedDailyRate = 30.0
        else resolvedDailyRate = 25.0
      }

      // 5. Generate unique Admission ID and Invoice Number
      const count = await tx.admission.count()
      const randomSuffix = Math.floor(1000 + Math.random() * 9000)
      const admission_id = `ADM-2026-${String(count + 1).padStart(2, '0')}${randomSuffix}`
      const invoiceNo = `INV-INP-${Date.now().toString().slice(-6)}${Math.floor(100 + Math.random() * 900)}`
      const txNo = `TXN-INP-${Date.now().toString().slice(-6)}${Math.floor(100 + Math.random() * 900)}`

      const now = new Date()
      const admission_date = now.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })

      // Check for pending doctor admission order
      const pendingOrder = await tx.admission.findFirst({
        where: {
          patient_id,
          status: 'PENDING_BED_ASSIGNMENT'
        }
      })

      let createdAdm
      if (pendingOrder) {
        createdAdm = await tx.admission.update({
          where: { id: pendingOrder.id },
          data: {
            ward_name: cleanWard,
            room_no: cleanRoom,
            bed_no: cleanBedNo,
            daily_rate: resolvedDailyRate,
            invoice_no: invoiceNo,
            attending_doctor: attending_doctor || pendingOrder.attending_doctor || 'Attending Physician',
            admission_reason: admission_reason || pendingOrder.admission_reason || 'Inpatient care and monitoring required',
            diagnosis: diagnosis || pendingOrder.diagnosis || 'Clinical Observation',
            treatment_plan: treatment_plan || pendingOrder.treatment_plan,
            daily_notes: daily_notes || pendingOrder.daily_notes,
            status: status || 'ADMITTED',
            created_by_id: user?.id ?? pendingOrder.created_by_id ?? null,
            created_by_name: user?.full_name || user?.email || pendingOrder.created_by_name || null
          }
        })
      } else {
        createdAdm = await tx.admission.create({
          data: {
            admission_id,
            patient_id,
            patient_name,
            visit_id: visit_id || `VIS-2026-${randomSuffix}`,
            ward_name: cleanWard,
            room_no: cleanRoom,
            bed_no: cleanBedNo,
            daily_rate: resolvedDailyRate,
            invoice_no: invoiceNo,
            attending_doctor: attending_doctor || 'Attending Physician',
            admission_date,
            admission_reason: admission_reason || 'Inpatient care and monitoring required',
            diagnosis: diagnosis || 'Clinical Observation',
            treatment_plan: treatment_plan || 'Standard inpatient care protocol',
            daily_notes: daily_notes || 'Patient admitted to ward. Initial vitals and assessment completed.',
            status: status || 'ADMITTED',
            created_by_id: user?.id || null,
            created_by_name: user?.full_name || user?.email || null
          }
        })
      }

      // 6. Update patient classification to INPATIENT
      await tx.patient.updateMany({
        where: { patient_id },
        data: {
          patient_type: 'INPATIENT',
          assigned_doctor: attending_doctor || 'Attending Physician'
        }
      })

      // 7. Update bed status to OCCUPIED and sync daily_rate
      await tx.wardBed.updateMany({
        where: { ward_name: cleanWard, bed_no: cleanBedNo },
        data: {
          ward_name: cleanWard,
          room_no: cleanRoom,
          status: 'OCCUPIED',
          patient_id,
          patient_name,
          admission_id: createdAdm.admission_id,
          admission_date,
          doctor_name: attending_doctor || 'Attending Physician',
          daily_rate: resolvedDailyRate
        }
      })

      // 8. AUTOMATICALLY ADD FEE AS CREDIT ADDING INPATIENT TRANSACTION AS INVOICE
      // 8a. Add to unified Payment billing model (shows under General Invoices in Reception dashboard)
      await tx.payment.create({
        data: {
          patient_name,
          patient_id,
          visit_id: createdAdm.visit_id || `VIS-2026-${randomSuffix}`,
          doctor_name: attending_doctor || 'Attending Physician',
          department: 'Inpatient',
          service_type: 'Inpatient Bed Charge',
          invoice_no: invoiceNo,
          related_id: createdAdm.admission_id,
          services_summary: `Inpatient Accommodation Fee: ${cleanWard} - ${cleanRoom} (${cleanBedNo}) at $${resolvedDailyRate.toFixed(2)}/day`,
          items_json: JSON.stringify([
            {
              item_name: `Room/Bed Daily Fee (${cleanWard} - ${cleanRoom} [${cleanBedNo}])`,
              description: `Initial bed charge for admission #${createdAdm.admission_id}`,
              quantity: 1,
              unit_price: resolvedDailyRate,
              amount: resolvedDailyRate
            }
          ]),
          subtotal: resolvedDailyRate,
          discount: 0,
          tax: 0,
          amount: resolvedDailyRate,
          payment_method: 'Credit / Account',
          status: 'Pending',
          created_by_id: user?.id || null
        }
      })

      // 8b. Add formal Invoice record in invoices table
      try {
        await tx.invoice.create({
          data: {
            invoice_no: invoiceNo,
            patient_id,
            patient_name,
            department: 'Inpatient',
            service_type: 'Inpatient Accommodation',
            subtotal: resolvedDailyRate,
            total_amount: resolvedDailyRate,
            balance_due: resolvedDailyRate,
            amount_paid: 0,
            status: 'UNPAID',
            notes: `Auto-generated inpatient admission invoice for bed ${cleanBedNo} in ${cleanWard} (${cleanRoom}) at $${resolvedDailyRate.toFixed(2)}/day`,
            created_by_name: attending_doctor || 'Reception Staff',
            created_by_role: 'Staff',
            items: {
              create: [
                {
                  item_name: `Inpatient Bed Charge - ${cleanWard} [${cleanRoom} / ${cleanBedNo}]`,
                  description: `Inpatient accommodation charge for admission ${createdAdm.admission_id}`,
                  quantity: 1,
                  unit_price: resolvedDailyRate,
                  amount: resolvedDailyRate
                }
              ]
            }
          }
        })
      } catch (e) {
        console.warn('Could not write to invoice table (optional):', e)
      }

      // 8c. Add Finance Transaction (credit transaction on patient account)
      try {
        await tx.financeTransaction.create({
          data: {
            transaction_no: txNo,
            patient_id,
            patient_name,
            type: 'INVOICE_CHARGE',
            action_performed: `Inpatient Bed Charge Added (${cleanWard} - ${cleanBedNo})`,
            reference_no: invoiceNo,
            debit: 0,
            credit: resolvedDailyRate,
            net_amount: resolvedDailyRate,
            payment_method: 'Credit / Account',
            staff_name: attending_doctor || 'Reception Staff',
            staff_role: 'Staff',
            department: 'Inpatient',
            notes: `Auto-generated inpatient bed charge of $${resolvedDailyRate.toFixed(2)}/day for admission #${createdAdm.admission_id}`
          }
        })
      } catch (e) {
        console.warn('Could not write to finance_transactions table (optional):', e)
      }

      return createdAdm
    })

    // Record in Audit Log
    await prisma.auditLog.create({
      data: {
        user_name: attending_doctor || 'Hospital Staff',
        user_role: 'DOCTOR',
        action: 'PATIENT_ADMISSION',
        entity: 'Admission',
        entity_id: newAdmission.admission_id,
        details: `Admitted ${patient_name} (${patient_id}) to ${ward_name}, Bed: ${bed_no}. Admission ID: ${newAdmission.admission_id}`
      }
    })

    // Create Notification for Nursing Staff
    await prisma.notification.create({
      data: {
        title: 'New Inpatient Admission',
        message: `${patient_name} (${patient_id}) was admitted to ${ward_name} [${bed_no}] under ${attending_doctor || 'Attending Physician'}.`,
        type: 'ADMISSION',
        priority: 'NORMAL',
        recipient_role: 'NURSE',
        recipient_email: null,
        related_entity: 'Admission',
        related_entity_id: newAdmission.admission_id,
        patient_id
      }
    })

    return NextResponse.json(newAdmission, { status: 201 })
  } catch (err: any) {
    console.error('Error creating admission:', err)
    return NextResponse.json({ detail: err.message || 'Failed to create admission' }, { status: 500 })
  }
}
