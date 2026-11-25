import { parseISO, differenceInCalendarDays } from 'date-fns'

export interface LateFeeResult {
  daysLate: number
  lateFee: number
  isOverdue: boolean
}

/**
 * Calculates late days and fee based on scheduled return date vs actual return date.
 * If actual return date is on or before return date, days late is 0 and fee is 0.
 */
export function calculateLateFee(
  scheduledReturnDate: string, // YYYY-MM-DD
  actualOrCurrentDate: string,  // YYYY-MM-DD
  lateFeePerDay: number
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

  const fee = diffDays * Math.max(0, lateFeePerDay)
  return {
    daysLate: diffDays,
    lateFee: fee,
    isOverdue: true,
  }
}

/**
 * Calculates total late fee for multiple items in a rental.
 */
export function calculateRentalLateFee(
  scheduledReturnDate: string,
  actualOrCurrentDate: string,
  items: { late_fee_per_day: number }[]
): LateFeeResult {
  const scheduled = parseISO(scheduledReturnDate)
  const actual = parseISO(actualOrCurrentDate)

  const diffDays = differenceInCalendarDays(actual, scheduled)
  if (diffDays <= 0 || items.length === 0) {
    return {
      daysLate: 0,
      lateFee: 0,
      isOverdue: false,
    }
  }

  const combinedDailyLateFee = items.reduce(
    (sum, item) => sum + Math.max(0, item.late_fee_per_day),
    0
  )
  return {
    daysLate: diffDays,
    lateFee: diffDays * combinedDailyLateFee,
    isOverdue: true,
  }
}
