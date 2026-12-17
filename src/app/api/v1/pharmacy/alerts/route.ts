export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getLocalIsoDate } from '@/lib/validation'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const type = searchParams.get('type')
    const severity = searchParams.get('severity')
    const rawDays = parseInt(searchParams.get('days') || '30', 10)
    const windowDays = !isNaN(rawDays) && rawDays > 0 && rawDays <= 365 ? rawDays : 30

    const todayStr = getLocalIsoDate(0)
    const inWindowStr = getLocalIsoDate(windowDays)
    const todayMidnight = new Date(`${todayStr}T00:00:00`).getTime()

    const [storedAlerts, batches, medicines] = await Promise.all([
      prisma.pharmacyAlert.findMany({ orderBy: { created_at: 'desc' } }),
      prisma.medicineBatch.findMany({ orderBy: { expiry_date: 'asc' } }),
      prisma.medicine.findMany({ orderBy: { name: 'asc' } })
    ])

    const dynamicAlerts: any[] = []
    const seenKeys = new Set<string>()
    const medIdsWithBatches = new Set<number>()

    // 1. Live Batch Expiry & Expiring Soon Alerts
    for (const b of batches) {
      if (b.medicine_id) medIdsWithBatches.add(b.medicine_id)
      const exp = (b.expiry_date || '').trim().slice(0, 10)
      if (!exp || !/^\d{4}-\d{2}-\d{2}$/.test(exp)) continue
      const qty = Number(b.quantity || 0)
      const diffDays = Math.round((new Date(`${exp}T00:00:00`).getTime() - todayMidnight) / 86400000)

      if (exp < todayStr) {
        const key = `EXPIRED-${b.id}`
        seenKeys.add(key)
        dynamicAlerts.push({
          id: 900000 + b.id,
          alert_id: `LIVE-${key}`,
          alert_type: 'EXPIRED',
          severity: 'CRITICAL',
          medicine_id: b.medicine_id || null,
          medicine_name: b.medicine_name,
          batch_number: b.batch_number,
          expiry_date: exp,
          days_until_expiry: diffDays,
          message: `Batch #${b.batch_number} of ${b.medicine_name} expired on ${exp} (${Math.abs(diffDays)} days ago). Stock: ${qty} units.`,
          is_read: false,
          created_at: b.created_at || new Date()
        })
      } else if (exp >= todayStr && exp <= inWindowStr && qty > 0) {
        const key = `EXPIRING_SOON-${b.id}`
        seenKeys.add(key)
        dynamicAlerts.push({
          id: 800000 + b.id,
          alert_id: `LIVE-${key}`,
          alert_type: 'EXPIRING_SOON',
          severity: diffDays <= 7 ? 'CRITICAL' : 'WARNING',
          medicine_id: b.medicine_id || null,
          medicine_name: b.medicine_name,
          batch_number: b.batch_number,
          expiry_date: exp,
          days_until_expiry: diffDays,
          message: `Batch #${b.batch_number} of ${b.medicine_name} expires in ${diffDays} day(s) (${exp}). Remaining stock: ${qty} units. Prioritize FEFO dispensing.`,
          is_read: false,
          created_at: b.created_at || new Date()
        })
      }
    }

    // 2. Fallback for Medicines without batches (or master-level expiry) + Stock Alerts
    for (const m of medicines) {
      const qty = Number(m.quantity || 0)
      const min = Number(m.min_threshold || 10)
      if (!medIdsWithBatches.has(m.id) && m.expiry_date) {
        const exp = m.expiry_date.trim().slice(0, 10)
        if (/^\d{4}-\d{2}-\d{2}$/.test(exp)) {
          const diffDays = Math.round((new Date(`${exp}T00:00:00`).getTime() - todayMidnight) / 86400000)
          if (exp < todayStr) {
            dynamicAlerts.push({
              id: 700000 + m.id,
              alert_id: `LIVE-MED-EXPIRED-${m.id}`,
              alert_type: 'EXPIRED',
              severity: 'CRITICAL',
              medicine_id: m.id,
              medicine_name: m.name,
              batch_number: m.batch_no || 'MASTER',
              expiry_date: exp,
              days_until_expiry: diffDays,
              message: `${m.name} expired on ${exp}. Stock: ${qty} units.`,
              is_read: false,
              created_at: m.created_at || new Date()
            })
          } else if (exp >= todayStr && exp <= inWindowStr && qty > 0) {
            dynamicAlerts.push({
              id: 600000 + m.id,
              alert_id: `LIVE-MED-EXPIRING-${m.id}`,
              alert_type: 'EXPIRING_SOON',
              severity: diffDays <= 7 ? 'CRITICAL' : 'WARNING',
              medicine_id: m.id,
              medicine_name: m.name,
              batch_number: m.batch_no || 'MASTER',
              expiry_date: exp,
              days_until_expiry: diffDays,
              message: `${m.name} expires in ${diffDays} day(s) (${exp}). Remaining stock: ${qty} units.`,
              is_read: false,
              created_at: m.created_at || new Date()
            })
          }
        }
      }

      if (qty <= 0) {
        dynamicAlerts.push({
          id: 500000 + m.id,
          alert_id: `LIVE-OOS-${m.id}`,
          alert_type: 'OUT_OF_STOCK',
          severity: 'CRITICAL',
          medicine_id: m.id,
          medicine_name: m.name,
          message: `${m.name} is completely out of stock (0 units remaining).`,
          is_read: false,
          created_at: m.updated_at || new Date()
        })
      } else if (qty <= min) {
        dynamicAlerts.push({
          id: 400000 + m.id,
          alert_id: `LIVE-LOW-${m.id}`,
          alert_type: 'LOW_STOCK',
          severity: 'WARNING',
          medicine_id: m.id,
          medicine_name: m.name,
          message: `${m.name} is running low (${qty} units left, reorder threshold: ${min}).`,
          is_read: false,
          created_at: m.updated_at || new Date()
        })
      }
    }

    // Merge stored alerts (avoiding duplicates)
    const combined = [...dynamicAlerts]
    for (const sa of storedAlerts) {
      if (!combined.some(a => a.alert_id === sa.alert_id || (a.alert_type === sa.alert_type && a.medicine_name === sa.medicine_name && a.batch_number === (sa as any).batch_number))) {
        combined.push(sa)
      }
    }

    let result = combined
    if (type && type !== 'ALL') {
      result = result.filter(a => String(a.alert_type || '').toUpperCase() === type.toUpperCase())
    }
    if (severity && severity !== 'ALL') {
      result = result.filter(a => String(a.severity || '').toUpperCase() === severity.toUpperCase())
    }

    return NextResponse.json(result)
  } catch (err: any) {
    console.error('List pharmacy alerts error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  try {
    const body = await req.json()
    const { alert_id, mark_all_read } = body

    if (mark_all_read) {
      await prisma.pharmacyAlert.updateMany({
        data: { is_read: true }
      })
      return NextResponse.json({ success: true, message: 'All alerts marked as read' })
    }

    if (alert_id) {
      if (String(alert_id).startsWith('LIVE-')) {
        return NextResponse.json({ success: true, alert_id, is_read: true, virtual: true })
      }
      const existingAlert = await prisma.pharmacyAlert.findUnique({ where: { alert_id } })
      if (!existingAlert) {
        return NextResponse.json({ success: true, alert_id, is_read: true, not_persisted: true })
      }
      const updated = await prisma.pharmacyAlert.update({
        where: { alert_id },
        data: { is_read: true }
      })
      return NextResponse.json(updated)
    }

    return NextResponse.json({ detail: 'alert_id or mark_all_read is required' }, { status: 400 })
  } catch (err: any) {
    console.error('Update pharmacy alert error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
