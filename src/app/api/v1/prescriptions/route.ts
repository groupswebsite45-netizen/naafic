export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validatePatientName, validatePatientId, validatePrescription, validateQuantity, validateNonNumericText, validateAmount } from '@/lib/validation'
import { findMatchingInventoryMedicine } from '@/lib/prescriptionUtils'
import { findActivePatientPrescription } from '@/lib/workflowDuplicateGuard'
import { getCurrentUser } from '@/lib/auth'
import { isAdminRole, getNormalizedRole, getStaffNameVariants, getReceptionistOwnedPatientIds } from '@/lib/userIsolation'

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser(req)
    if (!user) {
      return NextResponse.json({ detail: 'Authentication required' }, { status: 401 })
    }
    const { searchParams } = new URL(req.url)
    const skip = parseInt(searchParams.get('skip') || '0', 10)
    const limit = parseInt(searchParams.get('limit') || '500', 10)

    const where: any = {}
    if (user && !isAdminRole(user)) {
      const role = getNormalizedRole(user)
      if (role === 'DOCTOR') {
        const variants = getStaffNameVariants(user)
        where.OR = [
          { created_by_id: user.id },
          ...(variants.length > 0 ? [{ doctor_name: { in: variants } }] : [])
        ]
      } else if (role === 'RECEPTIONIST') {
        const ownedIds = await getReceptionistOwnedPatientIds(user.id)
        where.patient_id = { in: ownedIds.length > 0 ? ownedIds : ['__NONE__'] }
      } else if (role === 'PHARMACIST') {
        const variants = getStaffNameVariants(user)
        where.OR = [
          { dispensed_by: null },
          { dispensed_by: '' },
          ...(variants.length > 0 ? [{ dispensed_by: { in: variants } }] : [])
        ]
      }
    }

    const rawPrescriptions = await prisma.prescription.findMany({
      where,
      skip,
      take: limit,
      include: {
        items: true
      },
      orderBy: { id: 'desc' }
    })

    // Ensure every prescription has consistent items array even if created before migration
    const prescriptions = rawPrescriptions.map(rx => {
      const items = (rx.items && rx.items.length > 0) ? rx.items : (rx.medication ? [{
        id: rx.id,
        prescription_id: rx.id,
        medicine_name: rx.medication,
        strength: rx.strength || null,
        dosage_form: 'Tablet',
        quantity: rx.quantity || 1,
        dose: rx.dosage,
        frequency: rx.frequency || null,
        duration: rx.duration || '7 Days',
        route: rx.route || 'Oral',
        instructions: rx.instructions || rx.notes || null,
        unit_price: 5.0,
        total_price: (rx.quantity || 1) * 5.0,
        dispense_status: rx.dispense_status || 'PENDING'
      }] : [])

      return {
        ...rx,
        items
      }
    })

    return NextResponse.json(prescriptions)
  } catch (err: any) {
    console.error('List prescriptions error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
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
      patient_name,
      patientName,
      patient_id,
      patientId,
      doctor_name,
      doctorName,
      visit_id,
      visitId,
      medication,
      dosage,
      duration,
      notes,
      total_amount,
      payment_status,
      dispense_status,
      status,
      items
    } = body

    const rawName = patient_name || patientName
    const rawId = patient_id || patientId

    const nameRes = validatePatientName(rawName)
    if (!nameRes.valid) {
      return NextResponse.json({ detail: nameRes.error }, { status: 400 })
    }

    const idRes = validatePatientId(rawId)
    if (!idRes.valid) {
      return NextResponse.json({ detail: idRes.error }, { status: 400 })
    }

    const pName = nameRes.value
    const pId = idRes.value
    const rawDoc = String(doctor_name || doctorName || '').trim()
    const isGenericDoc = !rawDoc || ['general physician', 'attending physician', 'attending doctor', 'hospital physician', 'hospital doctor', 'doctor'].includes(rawDoc.toLowerCase())
    const docName = (user && getNormalizedRole(user) === 'DOCTOR' && user.full_name && isGenericDoc)
      ? user.full_name
      : (rawDoc && !isGenericDoc ? rawDoc : (user?.full_name || 'Attending Physician'))
    const vId = (visit_id !== undefined && visit_id !== null && String(visit_id).trim())
      ? String(visit_id).trim()
      : ((visitId !== undefined && visitId !== null && String(visitId).trim()) ? String(visitId).trim() : null)

    // SYSTEM-WIDE DUPLICATE GUARD: Block creating a second overlapping prescription while this patient still has an unpaid or undispensed prescription
    const existingActiveRx = await findActivePatientPrescription(pId, pName)
    if (existingActiveRx) {
      const rxCode = existingActiveRx.prescription_id || `RX-${existingActiveRx.id}`
      const rxStage =
        (existingActiveRx.payment_status || '').toUpperCase() === 'PAID' || existingActiveRx.reception_verified
          ? 'Ready to Dispense in Pharmacy'
          : 'Pending Payment at Pharmacy'
      return NextResponse.json(
        {
          code: 'DUPLICATE_ACTIVE_PRESCRIPTION',
          detail: `Duplicate Prescription Blocked: Patient "${pName}" already has an active prescription (${rxCode} — ${rxStage}). Complete payment and dispensing before creating another prescription.`,
          existingPrescription: existingActiveRx
        },
        { status: 409 }
      )
    }

    const latestRx = await prisma.prescription.findFirst({ orderBy: { id: 'desc' }, select: { id: true } })
    const presIdStr = `RX-${10025 + (latestRx?.id || 0) + 1}`

    const inventoryMeds = await prisma.medicine.findMany()

    // Case 1: Multiple items provided (or explicit items array)
    if (Array.isArray(items) && items.length > 0) {
      const validItems = items.filter(it => (it.medicine_name || it.medicine || it.name || '').trim())
      if (validItems.length === 0) {
        return NextResponse.json({ detail: 'At least one valid medicine is required in prescription items.' }, { status: 400 })
      }

      // Validate every prescription item (no pure numbers for medicine name, no negative/zero quantity or price)
      for (const it of validItems) {
        const medCheck = validateNonNumericText(it.medicine_name || it.medicine || it.name, 'Medication name', 2, 150, true)
        if (!medCheck.valid) {
          return NextResponse.json({ detail: medCheck.error }, { status: 400 })
        }
        if (it.quantity !== undefined && it.quantity !== null && String(it.quantity).trim() !== '') {
          const qtyCheck = validateQuantity(it.quantity, 'Medication quantity')
          if (!qtyCheck.valid || qtyCheck.value > 500) {
            return NextResponse.json({ detail: qtyCheck.error || 'Medication quantity must be between 1 and 500.' }, { status: 400 })
          }
        }
        if (it.unit_price !== undefined && it.unit_price !== null && String(it.unit_price).trim() !== '') {
          const priceCheck = validateAmount(it.unit_price, 'Unit price', 0)
          if (!priceCheck.valid) {
            return NextResponse.json({ detail: priceCheck.error }, { status: 400 })
          }
        }
      }

      // Map and lock inventory prices
      const processedItems = validItems.map(it => {
        const medName = (it.medicine_name || it.medicine || it.name || 'Medicine').trim()
        const qty = Math.max(1, parseInt(String(it.quantity || 1), 10) || 1)
        const matched = findMatchingInventoryMedicine(medName, inventoryMeds, {
          strength: it.strength,
          dosage_form: it.dosage_form || it.type
        })

        // Unit price: Respect explicit item unit price if provided, otherwise lock from Pharmacy Inventory selling_price
        const uPrice = (Number(it.unit_price) && Number(it.unit_price) > 0)
          ? Number(it.unit_price)
          : (matched && Number(matched.selling_price) > 0 ? Number(matched.selling_price) : 0.50)

        const lineTotal = Number((qty * uPrice).toFixed(2))

        return {
          medicine_name: medName,
          strength: it.strength || matched?.strength || null,
          dosage_form: it.dosage_form || it.type || matched?.dosage_form || 'Tablet',
          quantity: qty,
          dose: it.dose || it.dosage || null,
          frequency: it.frequency || null,
          duration: it.duration || duration || '7 Days',
          route: it.route || 'Oral',
          instructions: it.instructions || it.notes || null,
          unit_price: uPrice,
          total_price: lineTotal,
          dispense_status: it.dispense_status || 'PENDING'
        }
      })

      const totalFee = total_amount !== undefined && Number(total_amount) > 0
        ? Number(total_amount)
        : Number(processedItems.reduce((sum, it) => sum + it.total_price, 0).toFixed(2))

      const medSummary = processedItems.length === 1 
        ? processedItems[0].medicine_name
        : `${processedItems.length} Medicines`

      const firstItem = processedItems[0]

      const newPrescription = await prisma.prescription.create({
        data: {
          prescription_id: presIdStr,
          patient_name: pName,
          patient_id: pId,
          doctor_name: docName,
          visit_id: vId,
          medication: medSummary,
          strength: firstItem.strength || null,
          dosage: firstItem.dose || 'As directed',
          frequency: firstItem.frequency || null,
          duration: firstItem.duration || duration || '7 Days',
          quantity: processedItems.reduce((sum, it) => sum + it.quantity, 0),
          route: firstItem.route || 'Oral',
          instructions: firstItem.instructions || null,
          notes: notes || null,
          total_amount: totalFee,
          status: status || 'Pending',
          payment_status: payment_status || 'Pending',
          dispense_status: dispense_status || 'PENDING',
          created_by_id: user?.id || null,
          items: {
            create: processedItems
          }
        },
        include: {
          items: true
        }
      })

      // Automatically transition completed Diagnostic Results for this patient to 'Prescribed'
      await markCompletedDiagnosticsAsPrescribed(pId, pName)

      // Automatically create linked Pending Pharmacy Payment record in billing queue
      await createPendingPharmacyPayment(newPrescription, totalFee, processedItems)
      await notifyReceptionAndPharmacyNewRx(newPrescription, totalFee, processedItems.length)

      return NextResponse.json(newPrescription, { status: 201 })
    }

    // Case 2: Legacy single-item prescription
    const rxRes = validatePrescription(medication, dosage, duration || '30 Days')
    if (!rxRes.valid) {
      return NextResponse.json({ detail: rxRes.error }, { status: 400 })
    }

    const med = rxRes.value.medication
    const dose = rxRes.value.dosage
    const dur = rxRes.value.duration
    const qty = Number(body.quantity) || 1
    const matched = findMatchingInventoryMedicine(med, inventoryMeds)
    const uPrice = (matched && Number(matched.selling_price) > 0)
      ? Number(matched.selling_price)
      : 0.50
    const totalFee = total_amount !== undefined && Number(total_amount) > 0 
      ? Number(total_amount) 
      : Number((qty * uPrice).toFixed(2))

    const singleItem = [{
      medicine_name: med,
      strength: matched?.strength || null,
      dosage_form: matched?.dosage_form || 'Tablet',
      quantity: qty,
      dose: dose,
      duration: dur,
      unit_price: uPrice,
      total_price: totalFee,
      dispense_status: 'PENDING'
    }]

    const newPrescription = await prisma.prescription.create({
      data: {
        prescription_id: presIdStr,
        patient_name: pName,
        patient_id: pId,
        doctor_name: docName,
        visit_id: vId,
        medication: med,
        strength: matched?.strength || null,
        dosage: dose,
        duration: dur,
        quantity: qty,
        notes: notes || null,
        total_amount: totalFee,
        status: status || 'Pending',
        payment_status: payment_status || 'Pending',
        dispense_status: dispense_status || 'PENDING',
        created_by_id: user?.id || null,
        items: {
          create: singleItem
        }
      },
      include: {
        items: true
      }
    })

    // Automatically transition completed Diagnostic Results for this patient to 'Prescribed'
    await markCompletedDiagnosticsAsPrescribed(pId, pName)

    // Automatically create linked Pending Pharmacy Payment record in Pharmacy billing queue
    await createPendingPharmacyPayment(newPrescription, totalFee, singleItem)
    await notifyReceptionAndPharmacyNewRx(newPrescription, totalFee, 1)

    return NextResponse.json(newPrescription, { status: 201 })
  } catch (err: any) {
    console.error('Create prescription error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

async function markCompletedDiagnosticsAsPrescribed(patientId: string, patientName: string) {
  try {
    const patOr: any[] = []
    if (patientId) patOr.push({ patient_id: patientId })
    if (patientName) patOr.push({ patient_name: patientName })
    if (patOr.length === 0) return

    await Promise.all([
      prisma.labRequest.updateMany({
        where: {
          OR: patOr,
          status: { in: ['Completed', 'COMPLETED', 'Results Ready'] }
        },
        data: { status: 'Prescribed' }
      }).catch(() => {}),
      prisma.radiologyRequest.updateMany({
        where: {
          OR: patOr,
          status: { in: ['Completed', 'COMPLETED', 'Results Ready'] }
        },
        data: { status: 'Prescribed' }
      }).catch(() => {})
    ])
  } catch (err) {
    console.warn('Failed to mark completed diagnostics as Prescribed:', err)
  }
}

async function createPendingPharmacyPayment(prescription: any, fee: number, processedItems: any[]) {
  try {
    // Check if a payment already exists for this prescription (by related_id) to prevent duplicate payment records
    const existing = await prisma.payment.findFirst({
      where: {
        department: 'Pharmacy',
        service_type: 'PRESCRIPTION_BILLING',
        related_id: String(prescription.id)
      }
    })
    if (existing) {
      return existing
    }

    const invoiceNo = `INV-RX-${Date.now().toString().slice(-6)}`

    const paymentMeta = {
      prescription_id: prescription.prescription_id,
      prescription_ids: [prescription.id],
      customer_type: 'PRESCRIPTION_PATIENT',
      payment_status: 'Pending',
      is_debt: false,
      debt_issued: false,
      amount_paid: 0,
      paid_amount: 0,
      outstanding_balance: fee,
      remaining_balance: fee,
      total_amount: fee,
      payment_date: null,
      approved_by: null,
      invoice_no: invoiceNo,
      items: processedItems
    }

    return await prisma.payment.create({
      data: {
        patient_name: prescription.patient_name,
        patient_id: prescription.patient_id,
        doctor_name: prescription.doctor_name,
        visit_id: prescription.visit_id || null,
        department: 'Pharmacy',
        invoice_no: invoiceNo,
        service_type: 'PRESCRIPTION_BILLING',
        related_id: String(prescription.id),
        services_summary: (prescription.medication || 'Prescription Medication').slice(0, 490),
        items_json: JSON.stringify(paymentMeta),
        amount: fee,
        subtotal: 0.0,
        discount: 0.0,
        tax: 0.0,
        payment_method: 'Pending',
        status: 'Pending',
        receipt_no: null,
        reference_no: null,
        received_by_name: null,
        received_by_id: null,
        received_by_role: null
      }
    })
  } catch (paymentErr) {
    console.error('Failed to automatically create pending pharmacy payment:', paymentErr)
    return null
  }
}

async function notifyReceptionAndPharmacyNewRx(prescription: any, fee: number, itemCount: number) {
  try {
    const label = `${itemCount} medication${itemCount === 1 ? '' : 's'} ($${Number(fee || 0).toFixed(2)})`
    await prisma.notification.create({
      data: {
        title: 'New Prescription Awaiting Pharmacy Payment',
        message: `${prescription.doctor_name || 'Doctor'} prescribed ${label} for ${prescription.patient_name} (${prescription.prescription_id}). Collect medication payment and dispense at Pharmacy.`,
        type: 'PRESCRIPTION',
        priority: 'HIGH',
        recipient_role: 'PHARMACIST',
        related_entity: 'Prescription',
        related_entity_id: String(prescription.id),
        patient_id: prescription.patient_id
      }
    })
  } catch (err) {
    console.error('Failed to create prescription notifications:', err)
  }
}
