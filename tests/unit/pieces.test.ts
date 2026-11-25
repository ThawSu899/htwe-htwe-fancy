import { describe, it, expect } from 'vitest'
import { checkPiecesAndCondition } from '@/lib/logic/pieces'

describe('Pieces count and condition verification', () => {
  it('returns no warnings when all pieces are returned in good condition', () => {
    const result = checkPiecesAndCondition({
      pieces_out: 5,
      pieces_in: 5,
      condition_in: 'good',
    })

    expect(result.hasMismatch).toBe(false)
    expect(result.isDamagedOrMissing).toBe(false)
    expect(result.warningLevel).toBe('none')
    expect(result.warningMessages).toHaveLength(0)
  })

  it('detects missing pieces and triggers danger warning', () => {
    const result = checkPiecesAndCondition({
      pieces_out: 5,
      pieces_in: 4, // 1 piece missing
      condition_in: 'good',
    })

    expect(result.hasMismatch).toBe(true)
    expect(result.warningLevel).toBe('danger')
    expect(result.warningMessages[0]).toContain('လျော့နည်းနေပါသည်')
    expect(result.warningMessages[0]).toContain('လိုအပ်: 1 ခု')
  })

  it('triggers danger warning if condition is damaged or missing', () => {
    const resultDamaged = checkPiecesAndCondition({
      pieces_out: 2,
      pieces_in: 2,
      condition_in: 'damaged',
    })

    expect(resultDamaged.isDamagedOrMissing).toBe(true)
    expect(resultDamaged.warningLevel).toBe('danger')
    expect(resultDamaged.warningMessages[0]).toContain('ပျက်စီးချွတ်ယွင်းမှု')

    const resultMissing = checkPiecesAndCondition({
      pieces_out: 1,
      pieces_in: 0,
      condition_in: 'missing',
    })

    expect(resultMissing.hasMismatch).toBe(true)
    expect(resultMissing.isDamagedOrMissing).toBe(true)
    expect(resultMissing.warningLevel).toBe('danger')
  })

  it('triggers warning level for minor damage', () => {
    const result = checkPiecesAndCondition({
      pieces_out: 3,
      pieces_in: 3,
      condition_in: 'minor_damage',
    })

    expect(result.hasMismatch).toBe(false)
    expect(result.isDamagedOrMissing).toBe(false)
    expect(result.warningLevel).toBe('warning')
    expect(result.warningMessages[0]).toContain('အနည်းငယ် ထိခိုက်မှုရှိပါသည်')
  })
})
