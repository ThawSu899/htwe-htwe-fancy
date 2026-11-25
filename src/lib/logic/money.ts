import { Payment } from '@/types/database'

export interface MoneySummary {
  totalIncome: number // advance + balance + late_fee + damage_fee
  breakdown: {
    advance: number
    balance: number
    late_fee: number
    damage_fee: number
  }
  depositsHeld: number // deposit_in - deposit_refund (kept STRICTLY separate from income)
  depositIn: number
  depositRefund: number
  totalRepairs: number
  unpaidBalances: number
  netProfit: number // totalIncome - totalRepairs
}

/**
 * Computes money summary from payments and repair records.
 * CRITICAL RULE:
 * 1. Income consists ONLY of advance, balance, late_fee, and damage_fee.
 * 2. Deposits held (deposit_in minus deposit_refund) are liabilities / customer funds,
 *    and are NEVER included in totalIncome.
 * 3. Any portion of deposit forfeited for damage or late fee is recorded as damage_fee or late_fee payment,
 *    which legitimately counts towards income while reducing the refunded deposit.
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
      case 'late_fee':
        late_fee += amount
        break
      case 'damage_fee':
        damage_fee += amount
        break
      case 'deposit_in':
        depositIn += amount
        break
      case 'deposit_refund':
        depositRefund += amount
        break
    }
  }

  const totalIncome = advance + balance + late_fee + damage_fee
  const depositsHeld = Math.max(0, depositIn - depositRefund)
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
      late_fee,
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
