import { describe, it, expect } from 'vitest'
import { calculateMoneySummary } from '@/lib/logic/money'
import { Payment } from '@/types/database'

describe('Money calculations and deposit separation', () => {
  it('strictly isolates deposits held from income', () => {
    const payments: Payment[] = [
      { id: '1', rental_id: 'r1', type: 'advance', amount: 30000, paid_at: '2026-11-20' },
      { id: '2', rental_id: 'r1', type: 'balance', amount: 40000, paid_at: '2026-11-22' },
      // Security deposit collected
      { id: '3', rental_id: 'r1', type: 'deposit_in', amount: 50000, paid_at: '2026-11-20' },
      // Security deposit fully refunded
      { id: '4', rental_id: 'r1', type: 'deposit_refund', amount: 50000, paid_at: '2026-11-23' },
    ]

    const repairs = [{ cost: 10000 }]

    const result = calculateMoneySummary(payments, repairs)

    // Total income is ONLY advance (30,000) + balance (40,000) = 70,000
    expect(result.totalIncome).toBe(70000)
    // Deposit held is 0 (50,000 - 50,000)
    expect(result.depositsHeld).toBe(0)
    // Total repairs is 10,000
    expect(result.totalRepairs).toBe(10000)
    // Net profit = 70,000 - 10,000 = 60,000
    expect(result.netProfit).toBe(60000)
  })

  it('keeps un-refunded deposits as held liability without inflating income', () => {
    const payments: Payment[] = [
      { id: '1', rental_id: 'r1', type: 'advance', amount: 20000, paid_at: '2026-11-20' },
      { id: '2', rental_id: 'r1', type: 'deposit_in', amount: 100000, paid_at: '2026-11-20' },
    ]

    const result = calculateMoneySummary(payments, [])

    expect(result.totalIncome).toBe(20000) // Income is NOT 120,000!
    expect(result.depositsHeld).toBe(100000) // 100,000 is safely reported as deposit liability
  })

  it('counts damage deductions from deposit as legitimate income while refunding the remainder', () => {
    // Rental fee = 50,000. Customer paid 50,000 advance + 50,000 deposit.
    // Upon return: 1 piece missing. Owner charges 20,000 damage_fee from the deposit,
    // and refunds remaining 30,000 deposit.
    const payments: Payment[] = [
      { id: '1', rental_id: 'r1', type: 'advance', amount: 50000, paid_at: '2026-11-20' },
      { id: '2', rental_id: 'r1', type: 'deposit_in', amount: 50000, paid_at: '2026-11-20' },
      { id: '3', rental_id: 'r1', type: 'damage_fee', amount: 20000, paid_at: '2026-11-23' },
      { id: '4', rental_id: 'r1', type: 'deposit_refund', amount: 30000, paid_at: '2026-11-23' },
    ]

    const result = calculateMoneySummary(payments, [])

    // Income = 50,000 advance + 20,000 damage compensation = 70,000
    expect(result.totalIncome).toBe(70000)
    // Deposit held = 50,000 in - 30,000 refunded = 20,000 (which transitioned to damage_fee)
    expect(result.depositIn).toBe(50000)
    expect(result.depositRefund).toBe(30000)
  })
})
