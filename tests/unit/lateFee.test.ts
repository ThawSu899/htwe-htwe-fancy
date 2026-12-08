import { describe, it, expect } from 'vitest'
import { calculateLateFee, calculateRentalLateFee } from '@/lib/logic/lateFee'

describe('Late fee and overdue day calculations (Phase 5.7+ schema)', () => {
  it('charges 0 when returned on the scheduled return date', () => {
    const result = calculateLateFee('2026-11-25', '2026-11-25')
    expect(result.daysLate).toBe(0)
    expect(result.lateFee).toBe(0)
    expect(result.isOverdue).toBe(false)
  })

  it('charges 0 when returned early before scheduled date', () => {
    const result = calculateLateFee('2026-11-25', '2026-11-23')
    expect(result.daysLate).toBe(0)
    expect(result.lateFee).toBe(0)
    expect(result.isOverdue).toBe(false)
  })

  it('accurately tracks 1 overdue day while setting late fee strictly to 0 MMK', () => {
    const result = calculateLateFee('2026-11-25', '2026-11-26')
    expect(result.daysLate).toBe(1)
    expect(result.lateFee).toBe(0) // Never bill late fees
    expect(result.isOverdue).toBe(true)
  })

  it('accurately tracks multiple overdue days while setting late fee strictly to 0 MMK', () => {
    // 3 days late: 25 -> 28
    const result = calculateLateFee('2026-11-25', '2026-11-28')
    expect(result.daysLate).toBe(3)
    expect(result.lateFee).toBe(0) // Never bill late fees
    expect(result.isOverdue).toBe(true)
  })

  it('tracks overdue days accurately for multi-item rental while keeping late fee strictly 0 MMK', () => {
    const items = [
      { late_fee_per_day: 0 },
      { late_fee_per_day: 0 },
    ]
    const result = calculateRentalLateFee('2026-11-20', '2026-11-22', items) // 2 days late
    expect(result.daysLate).toBe(2)
    expect(result.lateFee).toBe(0)
    expect(result.isOverdue).toBe(true)
  })
})
