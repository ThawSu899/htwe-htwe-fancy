import { Payment } from '@/types/database'

export interface MoneySummary {
  totalIncome: number // advance + balance + damage_fee (Cash only)
  breakdown: {
    advance: number
    balance: number
    late_fee: number // Always 0 in Phase 5.7+
    damage_fee: number
  }
  depositsHeld: number // Always 0 in Phase 5.7+ (no deposits collected)
  depositIn: number
  depositRefund: number
  totalRepairs: number
  unpaidBalances: number
  netProfit: number // totalIncome - totalRepairs
}

/**
 * Computes money summary from payments and repair records according to Phase 5.7+ rules:
 * 1. Cash-only payment rules (all payments are cash).
 * 2. Late fee is strictly 0 MMK (never collected).
 * 3. Deposits are 0 MMK / not collected (deposits_held is 0).
 * 4. Total income consists of advance, balance, and damage_fee.
 */
export function calculateMoneySummary(
  payments: Payment[],
  repairs: { cost: number }[],
  unpaidRentals: { rental_fee: number; paid_so_far: number }[] = []
): MoneySummary {
  let advance = 0
  let balance = 0
  let late_fee = 0
  let damage_fee = 0
  let depositIn = 0
  let depositRefund = 0

  for (const p of payments) {
    const amount = Number(p.amount) || 0
    switch (p.type) {
      case 'advance':
        advance += amount
        break
      case 'balance':
        balance += amount
        break
      case 'damage_fee':
        damage_fee += amount
        break
      case 'late_fee':
        // Late fees are forbidden in Phase 5.7+; if encountered, treated as 0
        late_fee += 0
        break
      case 'deposit_in':
        // Deposits are not collected in Phase 5.7+
        depositIn += 0
        break
      case 'deposit_refund':
        depositRefund += 0
        break
    }
  }

  const totalIncome = advance + balance + damage_fee
  const depositsHeld = 0 // Phase 5.7+ deposits are 0
  const totalRepairs = repairs.reduce((sum, r) => sum + (Number(r.cost) || 0), 0)

  const unpaidBalances = unpaidRentals.reduce((sum, r) => {
    const diff = (Number(r.rental_fee) || 0) - (Number(r.paid_so_far) || 0)
    return sum + Math.max(0, diff)
  }, 0)

  return {
    totalIncome,
    breakdown: {
      advance,
      balance,
      late_fee: 0,
      damage_fee,
    },
    depositsHeld,
    depositIn,
    depositRefund,
    totalRepairs,
    unpaidBalances,
    netProfit: totalIncome - totalRepairs,
  }
}
