import { format, parseISO } from 'date-fns'

const BURMESE_DIGITS = ['၀', '၁', '၂', '၃', '၄', '၅', '၆', '၇', '၈', '၉']

/**
 * Converts Western digits (0-9) to Burmese Unicode digits (၀-၉).
 */
export function toBurmeseDigits(input: string | number): string {
  const str = String(input)
  return str.replace(/[0-9]/g, (digit) => BURMESE_DIGITS[parseInt(digit, 10)])
}

/**
 * Converts Burmese digits (၀-၉) to Western digits (0-9).
 */
export function toWesternDigits(input: string): string {
  return input.replace(/[၀-၉]/g, (digit) => String(BURMESE_DIGITS.indexOf(digit)))
}

/**
 * Formats a number with comma separators (e.g. 1,500,000).
 * Optionally converts to Burmese digits.
 */
export function formatThousands(
  amount: number | string,
  useBurmeseDigits = false
): string {
  const num = typeof amount === 'string' ? parseFloat(amount) || 0 : amount
  const formatted = num.toLocaleString('en-US')
  return useBurmeseDigits ? toBurmeseDigits(formatted) : formatted
}

/**
 * Formats Kyat currency (e.g. ၁,၅၀၀,၀၀၀ ကျပ် or 1,500,000 Ks).
 */
export function formatKyat(
  amount: number | string,
  useBurmeseDigits = false
): string {
  const formatted = formatThousands(amount, useBurmeseDigits)
  return `${formatted} ကျပ်`
}

/**
 * Formats date into DD/MM/YYYY (e.g. 23/11/2026).
 * Optionally converts numerals to Burmese digits.
 */
export function formatDateDMY(
  dateInput: string | Date,
  useBurmeseDigits = false
): string {
  if (!dateInput) return '-'
  try {
    const d = typeof dateInput === 'string' ? parseISO(dateInput) : dateInput
    const formatted = format(d, 'dd/MM/yyyy')
    return useBurmeseDigits ? toBurmeseDigits(formatted) : formatted
  } catch (e) {
    return String(dateInput)
  }
}
