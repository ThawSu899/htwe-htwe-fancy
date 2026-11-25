import { describe, it, expect } from 'vitest'
import { calculateLateFee, calculateRentalLateFee } from '@/lib/logic/lateFee'

describe('Late fee calculations', () => {
  const dailyFee = 5000 // 5,000 Kyats/day

  it('charges 0 when returned on the scheduled return date', () => {
    const result = calculateLateFee('2026-11-25', '2026-11-25', dailyFee)
    expect(result.daysLate).toBe(0)
    expect(result.lateFee).toBe(0)
    expect(result.isOverdue).toBe(false)
  })

  it('charges 0 when returned early before scheduled date', () => {
    const result = calculateLateFee('2026-11-25', '2026-11-23', dailyFee)
    expect(result.daysLate).toBe(0)
    expect(result.lateFee).toBe(0)
    expect(result.isOverdue).toBe(false)
  })

  it('calculates 1 day late fee accurately', () => {
    const result = calculateLateFee('2026-11-25', '2026-11-26', dailyFee)
    expect(result.daysLate).toBe(1)
    expect(result.lateFee).toBe(5000)
    expect(result.isOverdue).toBe(true)
  })

  it('calculates multiple days late fee accurately', () => {
    // 3 days late: 25 -> 28
    const result = calculateLateFee('2026-11-25', '2026-11-28', dailyFee)
    expect(result.daysLate).toBe(3)
    expect(result.lateFee).toBe(15000)
    expect(result.isOverdue).toBe(true)
  })

  it('calculates cumulative late fee for multi-item rental', () => {
    const items = [
      { late_fee_per_day: 5000 },
      { late_fee_per_day: 3000 },
      { late_fee_per_day: 2000 },
    ] // Total 10,000/day
    const result = calculateRentalLateFee('2026-11-20', '2026-11-22', items) // 2 days late
    expect(result.daysLate).toBe(2)
    expect(result.lateFee).toBe(20000)
  })
})
