import { NextResponse } from 'next/server'
import { requireRoles } from '@/lib/auth'
import { getPaymentSourceBalances } from '@/lib/paymentSourceService'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(req: Request) {
  try {
    await requireRoles(req, ['ADMIN', 'SUPER_ADMIN', 'ACCOUNTANT', 'RECEPTIONIST', 'DOCTOR', 'NURSE'])
    const balances = await getPaymentSourceBalances()

    const colors: Record<string, string> = {
      'Cash': '#10B981',
      'Bank Transfer': '#3B82F6',
      'EVC Plus': '#F59E0B',
      'Zaad': '#8B5CF6',
      'Sahal': '#EC4899',
      'Mobile Money': '#06B6D4',
      'Credit Card': '#6366F1'
    }

    const sourcesList = Object.values(balances).map(b => ({
      source: b.source,
      displayName: b.displayName,
      balance: b.balance,
      inflow: b.inflows,
      outflow: b.outflows,
      baseFloat: b.baseReserve,
      color: colors[b.source] || '#38BDF8'
    }))

    const totalLiquidity = sourcesList.reduce((acc, s) => acc + s.balance, 0)
    const totalInflows = sourcesList.reduce((acc, s) => acc + s.inflow, 0)
    const totalOutflows = sourcesList.reduce((acc, s) => acc + s.outflow, 0)
    const totalNetFlow = totalInflows - totalOutflows

    return NextResponse.json({
      sources: sourcesList,
      totalLiquidity: Number(totalLiquidity.toFixed(2)),
      totalInflows: Number(totalInflows.toFixed(2)),
      totalOutflows: Number(totalOutflows.toFixed(2)),
      totalNetFlow: Number(totalNetFlow.toFixed(2)),
      balances
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Get payment sources error:', err)
    return NextResponse.json({ detail: err.message || 'Server error' }, { status: 500 })
  }
}
