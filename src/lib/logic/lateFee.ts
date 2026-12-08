import { parseISO, differenceInCalendarDays } from 'date-fns'

export interface LateFeeResult {
  daysLate: number
  lateFee: number
  isOverdue: boolean
}

/**
 * Calculates late days and fee based on scheduled return date vs actual return date.
 * If actual return date is on or before return date, days late is 0 and fee is 0.
 * In Phase 5.7+, late fee is ALWAYS strictly 0 MMK (never billed).
 */
export function calculateLateFee(
  scheduledReturnDate: string, // YYYY-MM-DD
  actualOrCurrentDate: string,  // YYYY-MM-DD
  _lateFeePerDay: number = 0
): LateFeeResult {
  const scheduled = parseISO(scheduledReturnDate)
  const actual = parseISO(actualOrCurrentDate)

  const diffDays = differenceInCalendarDays(actual, scheduled)

  if (diffDays <= 0) {
    return {
      daysLate: 0,
      lateFee: 0,
      isOverdue: false,
    }
  }

  // Phase 5.7+: Overdue days are tracked accurately, late fee is ALWAYS 0 MMK
  return {
    daysLate: diffDays,
    lateFee: 0,
    isOverdue: true,
  }
}

/**
 * Calculates total late fee for multiple items in a rental.
 * In Phase 5.7+, late fee is ALWAYS strictly 0 MMK.
 */
export function calculateRentalLateFee(
  scheduledReturnDate: string,
  actualOrCurrentDate: string,
  _items: { late_fee_per_day?: number }[] = []
): LateFeeResult {
  const scheduled = parseISO(scheduledReturnDate)
  const actual = parseISO(actualOrCurrentDate)

  const diffDays = differenceInCalendarDays(actual, scheduled)
  if (diffDays <= 0) {
    return {
      daysLate: 0,
      lateFee: 0,
      isOverdue: false,
    }
  }

  return {
    daysLate: diffDays,
    lateFee: 0,
    isOverdue: true,
  }
}
