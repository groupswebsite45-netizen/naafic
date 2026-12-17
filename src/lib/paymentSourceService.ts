import prisma from '@/lib/prisma'

export interface PaymentSourceBalance {
  source: string
  displayName: string
  baseReserve: number
  inflows: number
  outflows: number
  balance: number
  transactionCount: number
}

export const BASE_RESERVES: Record<string, number> = {
  'Cash': 0.00,
  'Bank Transfer': 0.00,
  'EVC Plus': 0.00,
  'Zaad': 0.00,
  'Sahal': 0.00,
  'Mobile Money': 0.00,
  'Credit Card': 0.00,
  'Other': 0.00
}

export const SUPPORTED_PAYMENT_SOURCES = [
  'Cash',
  'Bank Transfer',
  'EVC Plus',
  'Zaad',
  'Sahal',
  'Mobile Money',
  'Credit Card'
] as const

// Standardize payment method naming
export function normalizePaymentSource(method?: string | null): string {
  if (!method) return 'Cash'
  const m = method.trim().toLowerCase()
  if (m.includes('cash')) return 'Cash'
  if (m.includes('bank')) return 'Bank Transfer'
  if (m.includes('evc')) return 'EVC Plus'
  if (m.includes('zaad')) return 'Zaad'
  if (m.includes('sahal')) return 'Sahal'
  if (m.includes('card') || m.includes('credit')) return 'Credit Card'
  if (m.includes('mobile')) return 'Mobile Money'
  return 'Cash'
}

/**
 * Calculates current balance for all payment sources
 * Balance = Base Reserve + Inflows (Patient Collections) - Outflows (Expenses & Salaries)
 */
export async function getPaymentSourceBalances(): Promise<Record<string, PaymentSourceBalance>> {
  try {
    const db = prisma as any
    const [payments, legacyExpenses] = await Promise.all([
      db.payment.findMany({
        where: {
          status: { in: ['Paid', 'PAID', 'paid', 'Completed', 'COMPLETED', 'completed', 'Partial', 'Partially Paid'] },
          OR: [{ service_type: null }, { service_type: { not: 'PHARMACY_DEBT' } }],
          NOT: { is_void: true }
        },
        select: {
          amount: true,
          payment_method: true
        }
      }).catch((e: any) => {
        console.error('Error querying payments for balances:', e)
        return []
      }),
      db.expense.findMany({
        where: {
          payment_status: { in: ['Paid', 'PAID', 'paid', 'Completed', 'COMPLETED', 'completed'] },
          NOT: { is_void: true },
          payment_id: null // only count legacy expenses that don't already have a linked Payment record
        },
        select: {
          amount: true,
          payment_method: true
        }
      }).catch((e: any) => {
        console.error('Error querying legacy expenses for balances:', e)
        return []
      })
    ])

    const balances: Record<string, PaymentSourceBalance> = {}

    for (const src of SUPPORTED_PAYMENT_SOURCES) {
      const base = BASE_RESERVES[src] || 0
      balances[src] = {
        source: src,
        displayName: src === 'Cash' ? 'Cash Account' : src === 'Bank Transfer' ? 'Bank Account' : src,
        baseReserve: base,
        inflows: 0,
        outflows: 0,
        balance: base,
        transactionCount: 0
      }
    }

    // Aggregate from payments table
    for (const p of payments) {
      const src = normalizePaymentSource(p.payment_method)
      if (!balances[src]) {
        balances[src] = {
          source: src,
          displayName: src,
          baseReserve: BASE_RESERVES[src] || 0,
          inflows: 0,
          outflows: 0,
          balance: BASE_RESERVES[src] || 0,
          transactionCount: 0
        }
      }

      const amt = Number(p.amount) || 0
      balances[src].transactionCount += 1

      if (amt >= 0) {
        balances[src].inflows += amt
        balances[src].balance += amt
      } else {
        const outflowAbs = Math.abs(amt)
        balances[src].outflows += outflowAbs
        balances[src].balance -= outflowAbs
      }
    }

    // Aggregate from legacy expenses that did not have a linked Payment row
    for (const exp of legacyExpenses) {
      const src = normalizePaymentSource(exp.payment_method)
      if (balances[src]) {
        const outflowAbs = Math.abs(Number(exp.amount) || 0)
        balances[src].outflows += outflowAbs
        balances[src].balance -= outflowAbs
        balances[src].transactionCount += 1
      }
    }

    // Round values to 2 decimals
    for (const key of Object.keys(balances)) {
      balances[key].balance = Number(balances[key].balance.toFixed(2))
      balances[key].inflows = Number(balances[key].inflows.toFixed(2))
      balances[key].outflows = Number(balances[key].outflows.toFixed(2))
    }

    return balances
  } catch (err) {
    console.error('getPaymentSourceBalances unexpected error:', err)
    // Return empty zeroed balances structure on complete failure
    const fallback: Record<string, PaymentSourceBalance> = {}
    for (const src of SUPPORTED_PAYMENT_SOURCES) {
      const base = BASE_RESERVES[src] || 0
      fallback[src] = {
        source: src,
        displayName: src === 'Cash' ? 'Cash Account' : src === 'Bank Transfer' ? 'Bank Account' : src,
        baseReserve: base,
        inflows: 0,
        outflows: 0,
        balance: base,
        transactionCount: 0
      }
    }
    return fallback
  }
}

/**
 * Verifies if a payment source has sufficient funds for a disbursement
 */
export async function checkPaymentSourceBalance(
  source: string,
  requiredAmount: number
): Promise<{ sufficient: boolean; available: number; required: number; shortfall: number }> {
  const normSource = normalizePaymentSource(source)
  const balances = await getPaymentSourceBalances()
  const current = balances[normSource]?.balance ?? (BASE_RESERVES[normSource] || 0)

  const req = Math.max(0, requiredAmount)
  const sufficient = current >= req
  const shortfall = sufficient ? 0 : Number((req - current).toFixed(2))

  return {
    sufficient,
    available: current,
    required: req,
    shortfall
  }
}
