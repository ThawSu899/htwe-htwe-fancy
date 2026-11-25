import { describe, it, expect } from 'vitest'
import {
  toBurmeseDigits,
  toWesternDigits,
  formatThousands,
  formatKyat,
  formatDateDMY,
} from '@/lib/utils/format'

describe('Burmese Numerals and Formatting Utilities', () => {
  it('converts Western digits to Burmese digits', () => {
    expect(toBurmeseDigits(1234567890)).toBe('၁၂၃၄၅၆၇၈၉၀')
    expect(toBurmeseDigits('N-001')).toBe('N-၀၀၁')
  })

  it('converts Burmese digits to Western digits', () => {
    expect(toWesternDigits('၁၂၃၄၅၆၇၈၉၀')).toBe('1234567890')
  })

  it('formats currency with thousands separators in Burmese and Western digits', () => {
    expect(formatKyat(50000, false)).toBe('50,000 ကျပ်')
    expect(formatKyat(50000, true)).toBe('၅၀,၀၀၀ ကျပ်')
    expect(formatKyat(1250000, true)).toBe('၁,၂၅၀,၀၀၀ ကျပ်')
  })

  it('formats dates as DD/MM/YYYY in Burmese and Western digits', () => {
    expect(formatDateDMY('2026-11-23', false)).toBe('23/11/2026')
    expect(formatDateDMY('2026-11-23', true)).toBe('၂၃/၁၁/၂၀၂၆')
  })
})
