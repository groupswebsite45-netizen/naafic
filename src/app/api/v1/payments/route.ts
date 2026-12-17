export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireReception, forbidAdminMutation } from '@/lib/auth'
import { validatePatientName } from '@/lib/validation'
import { isAdminRole, getNormalizedRole, getStaffNameVariants, getReceptionistOwnedPatientIds } from '@/lib/userIsolation'

const VALID_PAYMENT_METHODS = ['Cash', 'EVC Plus', 'Zaad', 'Sahal', 'Credit Card', 'Insurance', 'Bank Transfer', 'Other']
const VALID_PAYMENT_STATUSES = ['Paid', 'Pending', 'Partially Paid', 'Cancelled', 'Refunded']

export async function GET(req: Request) {
  try {
    const user = await requireReception(req)
    const { searchParams } = new URL(req.url)
    const rawSkip = parseInt(searchParams.get('skip') || '0', 10)
    const rawLimit = parseInt(searchParams.get('limit') || '500', 10)
    const status = searchParams.get('status')?.trim()
    const method = searchParams.get('method')?.trim()
    const search = searchParams.get('search')?.trim()

    const skip = Math.max(0, isNaN(rawSkip) ? 0 : rawSkip)
    const limit = Math.min(500, Math.max(1, isNaN(rawLimit) ? 500 : rawLimit))

    const andConditions: any[] = []
    if (!isAdminRole(user)) {
      const role = getNormalizedRole(user)
      if (role === 'RECEPTIONIST') {
        const ownedIds = await getReceptionistOwnedPatientIds(user.id)
        andConditions.push({
          AND: [
            { OR: [{ department: null }, { department: { not: 'Pharmacy' } }] },
            {
              OR: [
                { service_type: null },
                {
                  service_type: {
                    notIn: ['PRESCRIPTION_BILLING', 'POS_SALE', 'OTC_SALE', 'PHARMACY_DEBT', 'DEBT_REPAYMENT']
                  }
                }
              ]
            },
            {
              OR: [
                { created_by_id: user.id },
                { received_by_id: user.id },
                ...(ownedIds.length > 0 ? [{ patient_id: { in: ownedIds } }] : [])
              ]
            }
          ]
        })
      } else if (role === 'DOCTOR') {
        const variants = getStaffNameVariants(user)
        andConditions.push({ doctor_name: { in: variants.length > 0 ? variants : ['__NONE__'] } })
      } else if (role === 'PHARMACIST') {
        const variants = getStaffNameVariants(user)
        andConditions.push({
          department: 'Pharmacy',
          OR: [
            { received_by_id: user.id },
            ...(variants.length > 0 ? [{ received_by_name: { in: variants } }] : []),
            { status: 'Pending' }
          ]
        })
      }
    }
    if (status && status !== 'ALL') {
      andConditions.push({ status })
    }
    if (method && method !== 'ALL') {
      andConditions.push({ payment_method: method })
    }
    if (search) {
      andConditions.push({
        OR: [
          { patient_name: { contains: search } },
          { patient_id: { contains: search } },
          { invoice_no: { contains: search } },
          { receipt_no: { contains: search } }
        ]
      })
    }
    const where: any = andConditions.length > 0 ? { AND: andConditions } : {}

    const payments = await prisma.payment.findMany({
      where,
      skip,
      take: limit,
      orderBy: { id: 'desc' }
    })

    return NextResponse.json(payments)
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('List payments error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireReception(req)
    forbidAdminMutation(user)
    const body = await req.json()
    const {
      patient_name,
      patientName,
      patient_id,
      patientId,
      visit_id,
      visitId,
      doctor_name,
      doctorName,
      department,
      invoice_no,
      invoiceNo,
      service_type,
      serviceType,
      related_id,
      relatedId,
      services_summary,
      servicesSummary,
      items_json,
      itemsJson,
      subtotal,
      discount,
      tax,
      amount,
      payment_method,
      method,
      status,
      received_by_name,
      receivedByName,
      received_by_role,
      receivedByRole
    } = body

    const nameRes = validatePatientName(patient_name || patientName)
    if (!nameRes.valid) {
      return NextResponse.json({ detail: nameRes.error || 'Valid patient name is required for payment' }, { status: 400 })
    }
    const pName = nameRes.value

    const isRefund = status === 'Refunded' || 
      (services_summary && String(services_summary).toLowerCase().includes('refund')) || 
      (servicesSummary && String(servicesSummary).toLowerCase().includes('refund')) ||
      (service_type && String(service_type).toLowerCase().includes('refund')) ||
      (typeof amount === 'number' && amount < 0) ||
      (typeof subtotal === 'number' && subtotal < 0)

    let finalAmount = 0
    let cleanSubtotal = 0
    let cleanDiscount = 0
    let cleanTax = 0

    if (isRefund) {
      const rawAmt = amount !== undefined ? Number(amount) : (subtotal !== undefined ? Number(subtotal) : 0)
      if (isNaN(rawAmt)) {
        return NextResponse.json({ detail: 'Refund amount must be a valid number' }, { status: 400 })
      }
      finalAmount = -Math.abs(rawAmt)
      cleanSubtotal = -Math.abs(subtotal !== undefined ? Number(subtotal) : rawAmt)
      cleanDiscount = 0
      cleanTax = 0
    } else {
      const rawSub = subtotal !== undefined ? Number(subtotal) : (amount !== undefined ? Number(amount) : 0)
      if (isNaN(rawSub) || rawSub < 0) {
        return NextResponse.json({ detail: 'Subtotal must be a valid non-negative number' }, { status: 400 })
      }
      cleanSubtotal = rawSub

      const rawDisc = discount !== undefined ? Number(discount) : 0
      if (isNaN(rawDisc) || rawDisc < 0) {
        return NextResponse.json({ detail: 'Discount must be a valid non-negative number' }, { status: 400 })
      }
      cleanDiscount = Math.min(rawDisc, cleanSubtotal)

      const rawTax = tax !== undefined ? Number(tax) : 0
      if (isNaN(rawTax) || rawTax < 0) {
        return NextResponse.json({ detail: 'Tax must be a valid non-negative number' }, { status: 400 })
      }
      cleanTax = rawTax

      const calculatedTotal = Math.max(0, cleanSubtotal - cleanDiscount + cleanTax)
      const rawAmt = amount !== undefined ? Number(amount) : calculatedTotal
      if (isNaN(rawAmt) || rawAmt < 0) {
        return NextResponse.json({ detail: 'Payment amount must be a positive number' }, { status: 400 })
      }
      finalAmount = rawAmt
    }

    const rawMethod = payment_method || method || 'Cash'
    const finalMethod = VALID_PAYMENT_METHODS.includes(rawMethod) ? rawMethod : 'Cash'

    const rawStatus = status || (isRefund ? 'Refunded' : 'Paid')
    const finalStatus = VALID_PAYMENT_STATUSES.includes(rawStatus) ? rawStatus : (isRefund ? 'Refunded' : 'Paid')

    const invNo = (invoice_no || invoiceNo || `INV-${Date.now()}`).trim().slice(0, 100)
    const itemsStr = items_json || (itemsJson ? (typeof itemsJson === 'string' ? itemsJson : JSON.stringify(itemsJson)) : null)

    const isPaidOrRefund = finalStatus === 'Paid' || finalStatus === 'Refunded'
    const isRegistration = (service_type || serviceType || '').toLowerCase().includes('reg') ||
      (services_summary || servicesSummary || '').toLowerCase().includes('card')

    const rawSvcType = String(service_type || serviceType || '').trim()
    const rawSvcTypeUpper = rawSvcType.toUpperCase()
    const isPharmacy = (department && String(department).toLowerCase().includes('pharm')) ||
      rawSvcTypeUpper.includes('PRESCRIPTION') ||
      ['POS_SALE', 'OTC_SALE', 'PHARMACY_DEBT', 'DEBT_REPAYMENT'].includes(rawSvcTypeUpper) ||
      invNo.toUpperCase().startsWith('INV-RX-') ||
      invNo.toUpperCase().startsWith('INV-POS-') ||
      invNo.toUpperCase().startsWith('DEBT-')

    const isExpense = finalAmount < 0 || isRefund ||
      String(patient_id || patientId || '').trim().toUpperCase() === 'EXPENSE' ||
      invNo.toUpperCase().startsWith('EXP-')

    const actorRole = getNormalizedRole(user)
    if (isPharmacy && actorRole !== 'PHARMACIST') {
      return NextResponse.json(
        {
          code: 'ROLE_SEPARATION_VIOLATION',
          detail: 'Pharmacy payments (prescriptions, OTC sales, pharmacy debts) must be collected directly by Pharmacy staff, not Reception or Admin.'
        },
        { status: 403 }
      )
    }
    if (!isPharmacy && !isExpense && actorRole !== 'RECEPTIONIST') {
      return NextResponse.json(
        {
          code: 'ROLE_SEPARATION_VIOLATION',
          detail: 'Hospital service fees (Laboratory, Radiology, Registration, Appointments, Ward & Bed) must be collected exclusively by Reception staff.'
        },
        { status: 403 }
      )
    }

    let collectorName: string | null = null
    let collectorRole: string | null = null

    if (isPaidOrRefund) {
      if (isExpense) {
        collectorName = user.full_name || user.email || 'Hospital Staff'
        collectorRole = actorRole || String(user.role || 'STAFF')
      } else if (isPharmacy) {
        collectorName = user.full_name || user.email || 'Pharmacy Staff'
        collectorRole = 'PHARMACIST'
      } else {
        collectorName = user.full_name || user.email || 'Reception Staff'
        collectorRole = actorRole || 'RECEPTIONIST'
      }
    }

    const cleanRelatedId = (related_id || relatedId) ? String(related_id || relatedId).trim().slice(0, 100) : null
    const cleanVisitId = (visit_id || visitId) ? String(visit_id || visitId).trim().slice(0, 50) : null
    const cleanPatientId = (patient_id || patientId) ? String(patient_id || patientId).trim().slice(0, 100) : null
    const isRegPayment = isRegistration || invNo.toUpperCase().startsWith('INV-REG-')
    const cleanDepartment = department
      ? String(department).trim().slice(0, 255)
      : (isPharmacy ? 'Pharmacy' : (isRegPayment ? 'Registration' : 'General'))
    const cleanServiceType = rawSvcType
      ? (rawSvcType === 'General' && isRegPayment ? 'Registration' : rawSvcType.slice(0, 50))
      : (isRegPayment ? 'Registration' : cleanDepartment.slice(0, 50))

    // Extract diagnostic order tokens (e.g. LAB-12, RAD-5) so single & unified payments never double-charge the same order
    const extractOrderTokens = (rel: string | null, dept: string | null): string[] => {
      if (!rel) return []
      const tokens = new Set<string>()
      const raw = rel.trim()
      tokens.add(raw)
      const explicitMatches = raw.match(/(?:LAB|RAD)-\d+/gi) || []
      explicitMatches.forEach(m => tokens.add(m.toUpperCase()))
      if (/^\d+$/.test(raw) && dept) {
        const dLower = dept.toLowerCase()
        if (dLower.includes('lab')) tokens.add(`LAB-${raw}`)
        if (dLower.includes('rad') || dLower.includes('imag')) tokens.add(`RAD-${raw}`)
      }
      return Array.from(tokens)
    }

    const lockKey = `pay_${(cleanPatientId || pName).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 28)}_${(cleanRelatedId || cleanDepartment || 'gen').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20)}`

    // Run anti-double-charge verification & payment creation atomically under MySQL advisory lock
    const txResult = await prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe(`SELECT GET_LOCK(?, 5)`, lockKey).catch(() => {})
      try {
        // Guard 1: Check already-Paid invoice_no
        const paidSameInvoice = await tx.payment.findFirst({
          where: { invoice_no: invNo, NOT: { is_void: true } },
          orderBy: { id: 'desc' }
        })
        if (paidSameInvoice && finalStatus === 'Paid' && (paidSameInvoice.status === 'Paid' || paidSameInvoice.status === 'Completed')) {
          return {
            conflict: true,
            code: 'ALREADY_PAID',
            detail: `Invoice ${invNo} has already been paid ($${Number(paidSameInvoice.amount || 0).toFixed(2)}). Duplicate charge blocked.`
          }
        }

        // Guard 2: Check already-Paid related_id or overlapping LAB-/RAD- diagnostic order IDs
        if (finalStatus === 'Paid' && !isRefund && cleanRelatedId) {
          const orderTokens = extractOrderTokens(cleanRelatedId, cleanDepartment)
          const numericIds = orderTokens
            .map(t => t.replace(/^(?:LAB|RAD)-/i, ''))
            .filter(t => /^\d+$/.test(t))

          const paidRelatedCandidates = await tx.payment.findMany({
            where: {
              NOT: { is_void: true },
              status: { in: ['Paid', 'Completed'] },
              OR: [
                { related_id: cleanRelatedId },
                ...orderTokens.map(tok => ({ related_id: { contains: tok } })),
                ...(numericIds.length > 0 && cleanDepartment
                  ? [{ related_id: { in: numericIds }, department: cleanDepartment }]
                  : [])
              ]
            },
            orderBy: { id: 'desc' },
            take: 10
          })

          const conflictingRelated = paidRelatedCandidates.find(p => {
            if (!p.related_id) return false
            if (p.related_id === cleanRelatedId) {
              if (!cleanDepartment || !p.department) return true
              return p.department === cleanDepartment || p.service_type === cleanServiceType
            }
            const existingTokens = extractOrderTokens(p.related_id, p.department)
            return orderTokens.some(t => existingTokens.includes(t))
          })

          if (conflictingRelated) {
            return {
              conflict: true,
              code: 'ALREADY_PAID',
              detail: `This service (${cleanRelatedId}) was already paid under Invoice ${conflictingRelated.invoice_no || conflictingRelated.id} ($${Number(conflictingRelated.amount || 0).toFixed(2)}). Charging the patient twice is blocked.`
            }
          }
        }

        // Guard 3: Rapid double-click / duplicate identical payment within 20 seconds
        if (finalStatus === 'Paid' && !isRefund && finalAmount > 0) {
          const recentCutoff = new Date(Date.now() - 20 * 1000)
          const recentDuplicate = await tx.payment.findFirst({
            where: {
              NOT: { is_void: true },
              status: { in: ['Paid', 'Completed'] },
              ...(cleanPatientId ? { patient_id: cleanPatientId } : { patient_name: pName }),
              department: cleanDepartment,
              service_type: cleanServiceType,
              amount: { gte: finalAmount - 0.01, lte: finalAmount + 0.01 },
              created_at: { gte: recentCutoff }
            },
            orderBy: { id: 'desc' }
          })

          if (recentDuplicate) {
            return {
              conflict: true,
              code: 'DUPLICATE_PAYMENT',
              detail: `Duplicate payment blocked: ${pName} was already charged $${Number(recentDuplicate.amount || 0).toFixed(2)} for ${cleanDepartment || cleanServiceType} moments ago (Invoice ${recentDuplicate.invoice_no || recentDuplicate.id}).`
            }
          }
        }

        // Check if a Pending payment for this invoice_no, related_id, or visit_id exists to settle it cleanly
        const pendingOrConditions: any[] = [{ invoice_no: invNo, status: 'Pending' }]
        if (cleanRelatedId) {
          pendingOrConditions.push({ related_id: cleanRelatedId, status: 'Pending' })
        }
        if (cleanVisitId && cleanDepartment) {
          pendingOrConditions.push({ visit_id: cleanVisitId, department: cleanDepartment, status: 'Pending' })
        }

        const existingPending = await tx.payment.findFirst({
          where: {
            NOT: { is_void: true },
            OR: pendingOrConditions
          },
          orderBy: { id: 'desc' }
        })

        if (existingPending && finalStatus === 'Paid') {
          const up = await tx.payment.update({
            where: { id: existingPending.id },
            data: {
              invoice_no: invNo,
              receipt_no: body.receipt_no || body.receiptNo || existingPending.receipt_no,
              service_type: cleanServiceType || existingPending.service_type,
              department: cleanDepartment || existingPending.department,
              related_id: cleanRelatedId || existingPending.related_id,
              visit_id: cleanVisitId || existingPending.visit_id,
              status: 'Paid',
              amount: finalAmount,
              subtotal: cleanSubtotal || finalAmount,
              discount: cleanDiscount,
              tax: cleanTax,
              payment_method: finalMethod,
              items_json: itemsStr || existingPending.items_json,
              services_summary: (services_summary || servicesSummary) || existingPending.services_summary,
              received_by_id: user.id,
              received_by_name: collectorName || user.full_name || user.email || 'Reception Staff',
              received_by_role: collectorRole || actorRole || 'RECEPTIONIST'
            }
          })

          if (cleanRelatedId) {
            await tx.payment.deleteMany({
              where: {
                id: { not: existingPending.id },
                related_id: cleanRelatedId,
                status: 'Pending'
              }
            }).catch(() => {})
          }

          await tx.financeTransaction.create({
            data: {
              transaction_no: `TXN-PAY-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`,
              patient_id: cleanPatientId || up.patient_id || null,
              patient_name: pName,
              type: 'PAYMENT_RECEIVED',
              action_performed: `${cleanServiceType || 'Service'} Payment Collected ($${Math.abs(finalAmount).toFixed(2)})`,
              reference_no: invNo,
              debit: Math.abs(finalAmount),
              credit: 0,
              net_amount: Math.abs(finalAmount),
              payment_method: finalMethod,
              staff_name: collectorName || user.full_name || user.email || 'Reception Staff',
              staff_role: collectorRole || actorRole || String(user.role),
              department: cleanDepartment || 'General',
              notes: `${(services_summary || servicesSummary || up.services_summary || cleanServiceType).slice(0, 250)} [${invNo}]`
            }
          }).catch(() => {})

          await tx.auditLog.create({
            data: {
              user_name: collectorName || user.full_name || user.email,
              user_role: collectorRole || actorRole || String(user.role),
              action: 'COLLECT_PAYMENT',
              entity: 'Payment',
              entity_id: String(up.id),
              details: `Collected payment of $${Math.abs(finalAmount).toFixed(2)} (${finalMethod}) for ${pName} [${invNo}]`
            }
          })

          return { conflict: false, payment: up, statusCode: 200 }
        }

        const payment = await tx.payment.create({
        data: {
          patient_name: pName,
          patient_id: patient_id || patientId ? String(patient_id || patientId).trim().slice(0, 100) : null,
          visit_id: visit_id || visitId ? String(visit_id || visitId).trim().slice(0, 50) : null,
          doctor_name: doctor_name || doctorName ? String(doctor_name || doctorName).trim().slice(0, 255) : null,
          department: cleanDepartment,
          invoice_no: invNo,
          receipt_no: body.receipt_no || body.receiptNo || null,
          service_type: cleanServiceType,
          related_id: related_id || relatedId ? String(related_id || relatedId).trim().slice(0, 100) : null,
          services_summary: services_summary || servicesSummary ? String(services_summary || servicesSummary).trim().slice(0, 500) : 'Registration & Card Fee',
          items_json: itemsStr,
          subtotal: cleanSubtotal,
          discount: cleanDiscount,
          tax: cleanTax,
          amount: finalAmount,
          payment_method: finalMethod,
          status: finalStatus,
          created_by_id: user.id,
          received_by_id: isPaidOrRefund ? user.id : null,
          received_by_name: collectorName,
          received_by_role: collectorRole
        }
      })

      // Sync FinanceTransaction + AuditLog whenever money was actually collected or refunded
      if (isPaidOrRefund && Math.abs(finalAmount) > 0) {
        await tx.financeTransaction.create({
          data: {
            transaction_no: `TXN-PAY-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`,
            patient_id: cleanPatientId || null,
            patient_name: pName,
            type: isRefund ? 'REFUND' : 'PAYMENT_RECEIVED',
            action_performed: `${isRefund ? 'Refund' : cleanServiceType} ($${Math.abs(finalAmount).toFixed(2)})`,
            reference_no: invNo,
            debit: isRefund ? 0 : Math.abs(finalAmount),
            credit: isRefund ? Math.abs(finalAmount) : 0,
            net_amount: isRefund ? -Math.abs(finalAmount) : Math.abs(finalAmount),
            payment_method: finalMethod,
            staff_name: collectorName || user.full_name || user.email || 'Reception Staff',
            staff_role: collectorRole || actorRole || String(user.role),
            department: cleanDepartment,
            notes: `${(services_summary || servicesSummary || cleanServiceType).slice(0, 250)} [${invNo}]`
          }
        }).catch(() => {})

        await tx.auditLog.create({
          data: {
            user_name: collectorName || user.full_name || user.email,
            user_role: collectorRole || String(user.role),
            action: isRefund ? 'REFUND_PAYMENT' : 'CREATE_PAYMENT',
            entity: 'Payment',
            entity_id: String(payment.id),
            details: `${isRefund ? 'Processed refund of' : 'Collected payment of'} $${Math.abs(finalAmount).toFixed(2)} (${finalMethod}) for ${pName} [${invNo}]`
          }
        })
      }

      return { conflict: false, payment, statusCode: 201 }
      } finally {
        await tx.$queryRawUnsafe(`SELECT RELEASE_LOCK(?)`, lockKey).catch(() => {})
      }
    })

    if (txResult.conflict) {
      return NextResponse.json(
        { code: txResult.code, detail: txResult.detail, error: txResult.detail },
        { status: 409 }
      )
    }

    return NextResponse.json(txResult.payment, { status: txResult.statusCode || 201 })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Create payment error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
