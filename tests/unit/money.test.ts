import { describe, it, expect } from 'vitest'
import { calculateMoneySummary } from '@/lib/logic/money'
import { Payment } from '@/types/database'

describe('Money calculations and cash-only rules (Phase 5.7+ schema)', () => {
  it('strictly enforces cash-only advance and balance payments with zero deposits', () => {
    const payments: Payment[] = [
      { id: '1', rental_id: 'r1', type: 'advance', amount: 30000, paid_at: '2026-11-20', payment_method: 'cash' },
      { id: '2', rental_id: 'r1', type: 'balance', amount: 40000, paid_at: '2026-11-22', payment_method: 'cash' },
    ]

    const repairs = [{ cost: 10000 }]

    const result = calculateMoneySummary(payments, repairs)

    // Total income is ONLY advance (30,000) + balance (40,000) = 70,000
    expect(result.totalIncome).toBe(70000)
    // Deposit held is strictly 0 (no deposits in Phase 5.7+)
    expect(result.depositsHeld).toBe(0)
    expect(result.depositIn).toBe(0)
    expect(result.depositRefund).toBe(0)
    // Total repairs is 10,000
    expect(result.totalRepairs).toBe(10000)
    // Net profit = 70,000 - 10,000 = 60,000
    expect(result.netProfit).toBe(60000)
  })

  it('calculates total income including optional damage_fee in cash without charging late fees', () => {
    const payments: Payment[] = [
      { id: '1', rental_id: 'r1', type: 'advance', amount: 50000, paid_at: '2026-11-20', payment_method: 'cash' },
      { id: '2', rental_id: 'r1', type: 'damage_fee', amount: 20000, paid_at: '2026-11-23', payment_method: 'cash' },
    ]

    const result = calculateMoneySummary(payments, [])

    // Income = 50,000 advance + 20,000 damage_fee = 70,000
    expect(result.totalIncome).toBe(70000)
    expect(result.breakdown.advance).toBe(50000)
    expect(result.breakdown.damage_fee).toBe(20000)
    expect(result.breakdown.late_fee).toBe(0)
    expect(result.depositsHeld).toBe(0)
  })

  it('ignores legacy deposit payments and ensures depositsHeld remains 0', () => {
    const payments: Payment[] = [
      { id: '1', rental_id: 'r1', type: 'advance', amount: 20000, paid_at: '2026-11-20', payment_method: 'cash' },
      // Even if legacy deposit_in was present, depositsHeld is strictly 0
      { id: '2', rental_id: 'r1', type: 'deposit_in', amount: 50000, paid_at: '2026-11-20', payment_method: 'cash' },
    ]

    const result = calculateMoneySummary(payments, [])

    expect(result.totalIncome).toBe(20000)
    expect(result.depositsHeld).toBe(0)
  })
})
