export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { validateAmount, validateNonNumericText, validatePatientName } from '@/lib/validation'
import { getCurrentUser } from '@/lib/auth'
import { getNormalizedRole } from '@/lib/userIsolation'

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  return handleUpdate(req, params.id)
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  return handleUpdate(req, params.id)
}

async function handleUpdate(req: Request, idStr: string) {
  try {
    const user = await getCurrentUser(req)
    const requestId = parseInt(idStr, 10)
    if (isNaN(requestId)) {
      return NextResponse.json({ detail: 'Invalid request ID' }, { status: 400 })
    }

    const labReq = await prisma.labRequest.findUnique({
      where: { id: requestId }
    })

    if (!labReq) {
      return NextResponse.json({ detail: 'Lab request not found' }, { status: 404 })
    }

    const body = await req.json()
    const { 
      status, 
      urgency, 
      test_names, 
      testNames, 
      payment_status, 
      paymentStatus, 
      results_summary, 
      resultsSummary, 
      notes, 
      performed_by, 
      performedBy, 
      attachment_url, 
      attachmentUrl,
      total_fee,
      totalFee,
      fee,
      lab_fee,
      test_prices_json,
      testPricesJson,
      items_json,
      itemsJson,
      calculated_at,
      paid_at,
      // CBC / Panel structured result items
      panel_items,
      panelItems
    } = body

    // 3-HOUR RESULT LOCK GUARD:
    // Once a lab result is Completed/Returned, laboratory results CANNOT be modified after 3 hours (10,800,000 ms).
    // Doctors transitioning status -> Prescribed/Archived without altering results remain allowed.
    const RESULT_LOCK_WINDOW_MS = 3 * 60 * 60 * 1000
    const existingStatusLower = String(labReq.status || '').trim().toLowerCase()
    const isAlreadyCompletedLab = ['completed', 'done', 'finalized', 'prescribed', 'archived', 'returned', 'dispatched'].includes(existingStatusLower)
    const isMutatingResultData =
      results_summary !== undefined ||
      resultsSummary !== undefined ||
      panel_items !== undefined ||
      panelItems !== undefined ||
      attachment_url !== undefined ||
      attachmentUrl !== undefined ||
      (status !== undefined && ['in progress', 'pending', 'completed'].includes(String(status).trim().toLowerCase()))

    if (isAlreadyCompletedLab && isMutatingResultData) {
      const refTime = (labReq as any).updated_at || (labReq as any).calculated_at || labReq.created_at
      const elapsedMs = refTime ? Date.now() - new Date(refTime).getTime() : RESULT_LOCK_WINDOW_MS + 1
      if (elapsedMs >= RESULT_LOCK_WINDOW_MS) {
        return NextResponse.json(
          {
            code: 'RESULT_EDIT_WINDOW_EXPIRED',
            detail: 'Waqtigii wax-ka-beddelka natiijada (3 saacadood) wuu dhammaaday. This lab result is permanently locked after 3 hours and cannot be modified.',
          },
          { status: 403 }
        )
      }
    }

    const updateData: any = {}
    if (status !== undefined) updateData.status = status
    if (urgency !== undefined) updateData.urgency = urgency
    if (test_names !== undefined || testNames !== undefined) {
      const rawTests = test_names ?? testNames
      if (rawTests && String(rawTests).trim() !== '') {
        const tRes = validateNonNumericText(rawTests, 'Laboratory test names', 2, 500, true)
        if (!tRes.valid) return NextResponse.json({ detail: tRes.error }, { status: 400 })
        updateData.test_names = tRes.value
      }
    }
    if (payment_status !== undefined || paymentStatus !== undefined) {
      updateData.payment_status = payment_status ?? paymentStatus
      if (updateData.payment_status?.toUpperCase() === 'PAID') {
        updateData.paid_at = paid_at ? new Date(paid_at) : new Date()
      }
    }
    if (results_summary !== undefined || resultsSummary !== undefined) {
      updateData.results_summary = results_summary ?? resultsSummary
    }
    if (notes !== undefined) updateData.notes = notes
    if (performed_by !== undefined || performedBy !== undefined) {
      const rawPerf = performed_by ?? performedBy
      if (rawPerf && String(rawPerf).trim() !== '') {
        const perfRes = validatePatientName(rawPerf, 'Lab technologist name')
        if (!perfRes.valid) return NextResponse.json({ detail: perfRes.error }, { status: 400 })
        updateData.performed_by = perfRes.value
      } else {
        updateData.performed_by = null
      }
    }
    if (attachment_url !== undefined || attachmentUrl !== undefined) {
      updateData.attachment_url = attachment_url ?? attachmentUrl
    }

    const feeVal = total_fee ?? totalFee ?? fee ?? lab_fee
    if (feeVal !== undefined && feeVal !== null && String(feeVal).trim() !== '') {
      const feeRes = validateAmount(feeVal, 'Laboratory fee', 0)
      if (!feeRes.valid) return NextResponse.json({ detail: feeRes.error }, { status: 400 })
      updateData.total_fee = feeRes.value
      if (!updateData.calculated_at) {
        updateData.calculated_at = new Date()
      }
    }

    const testPricesVal = test_prices_json ?? testPricesJson ?? items_json ?? itemsJson
    if (testPricesVal !== undefined) {
      // Enforce fixed Laboratory test prices from lab_test_master for billing items
      const parsedBillItems = typeof testPricesVal === 'string'
        ? (() => { try { return JSON.parse(testPricesVal) } catch { return null } })()
        : testPricesVal
      if (Array.isArray(parsedBillItems) && parsedBillItems.length > 0 && !parsedBillItems[0]?.inputType) {
        try {
          const masterList = await prisma.labTestMaster.findMany({
            select: { test_name: true, test_code: true, price: true },
          })
          if (masterList.length > 0) {
            let fixedSum = 0
            const lockedItems = parsedBillItems.map((it: any) => {
              const nameNorm = String(it?.name || it?.test_name || '').trim().toLowerCase()
              const matched = masterList.find((m) => {
                const mn = m.test_name.toLowerCase()
                const mc = m.test_code.toLowerCase()
                return mn === nameNorm || mc === nameNorm || (nameNorm && (mn.includes(nameNorm) || nameNorm.includes(mn)))
              })
              const fixedPrice = matched && Number(matched.price) > 0 ? Number(matched.price) : (Number(it?.price) || 0)
              fixedSum += fixedPrice
              return { ...it, price: fixedPrice }
            })
            updateData.test_prices_json = JSON.stringify(lockedItems)
            if (fixedSum > 0) {
              updateData.total_fee = Number(fixedSum.toFixed(2))
            }
          } else {
            updateData.test_prices_json = typeof testPricesVal === 'string' ? testPricesVal : JSON.stringify(testPricesVal)
          }
        } catch {
          updateData.test_prices_json = typeof testPricesVal === 'string' ? testPricesVal : JSON.stringify(testPricesVal)
        }
      } else {
        updateData.test_prices_json = typeof testPricesVal === 'string' ? testPricesVal : JSON.stringify(testPricesVal)
      }
    }

    // If panel_items are provided (CBC / structured panel results), they take priority
    // and are stored as the test_prices_json value for structured retrieval
    const panelItemsVal = panel_items ?? panelItems
    if (panelItemsVal !== undefined && panelItemsVal !== null) {
      const parsedItems = typeof panelItemsVal === 'string'
        ? (() => { try { return JSON.parse(panelItemsVal) } catch { return null } })()
        : panelItemsVal
      if (Array.isArray(parsedItems)) {
        for (const item of parsedItems) {
          if (item && item.inputType === 'number' && item.value !== undefined && item.value !== null && String(item.value).trim() !== '') {
            const vStr = String(item.value).trim()
            if (vStr.startsWith('-') || !/^\d+(\.\d+)?$/.test(vStr)) {
              return NextResponse.json(
                { detail: `Invalid numeric lab result for "${item.label || item.key || 'parameter'}": must be a non-negative number.` },
                { status: 400 }
              )
            }
          }
        }
      }
      updateData.test_prices_json = typeof panelItemsVal === 'string' ? panelItemsVal : JSON.stringify(panelItemsVal)
    }

    if (calculated_at !== undefined) {
      updateData.calculated_at = calculated_at ? new Date(calculated_at) : new Date()
    }
    if (paid_at !== undefined) {
      updateData.paid_at = paid_at ? new Date(paid_at) : new Date()
    }

    if (user && getNormalizedRole(user) === 'LAB_TECHNICIAN' && updateData.performed_by === undefined && !labReq.performed_by) {
      updateData.performed_by = user.full_name || user.email
    }

    const updated = await prisma.labRequest.update({
      where: { id: requestId },
      data: updateData as any
    })

    // Notify ordering Doctor when laboratory results are completed
    if (status === 'Completed' || status === 'Results Ready') {
      const isUrgentLab = ['STAT', 'URGENT', 'EMERGENCY'].includes((updated.urgency || '').toUpperCase())
      let targetDocEmail: string | null = null
      if ((updated as any).created_by_id) {
        const docUser = await prisma.user.findUnique({
          where: { id: Number((updated as any).created_by_id) },
          select: { email: true }
        }).catch(() => null)
        targetDocEmail = docUser?.email || null
      }
      await prisma.notification.create({
        data: {
          title: `Lab Results Ready: ${updated.test_names || 'Diagnostic Panel'}`,
          message: `Laboratory results for ${updated.patient_name} (${updated.patient_id}) have been completed by ${updated.performed_by || 'Laboratory'}.`,
          type: 'LAB_RESULT',
          priority: isUrgentLab ? 'HIGH' : 'NORMAL',
          recipient_role: 'DOCTOR',
          recipient_email: targetDocEmail,
          related_entity: 'LAB_REQUEST',
          related_entity_id: String(updated.id),
          patient_id: updated.patient_id,
          is_read: false
        }
      }).catch(e => console.warn('Doctor lab result notification error:', e))
    }

    return NextResponse.json(updated)
  } catch (err: any) {
    console.error('Update lab request error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const requestId = parseInt(params.id, 10)
    if (isNaN(requestId)) {
      return NextResponse.json({ detail: 'Invalid request ID' }, { status: 400 })
    }

    const labReq = await prisma.labRequest.findUnique({
      where: { id: requestId }
    })

    if (!labReq) {
      return NextResponse.json({ detail: 'Lab request not found' }, { status: 404 })
    }

    await prisma.labRequest.delete({
      where: { id: requestId }
    })

    return NextResponse.json({ message: `Lab request #${requestId} deleted successfully` })
  } catch (err: any) {
    console.error('Delete lab request error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
