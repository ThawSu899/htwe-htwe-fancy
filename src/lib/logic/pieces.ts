import { ItemCondition } from '@/types/database'

export interface PiecesConditionCheckResult {
  hasMismatch: boolean
  isDamagedOrMissing: boolean
  warningLevel: 'none' | 'warning' | 'danger'
  warningMessages: string[]
}

/**
 * Checks for missing pieces or damaged condition during item return.
 * Returns clear warning indicators and messages.
 */
export function checkPiecesAndCondition(item: {
  pieces_out: number
  pieces_in?: number | null
  condition_in?: ItemCondition | null
}): PiecesConditionCheckResult {
  const messages: string[] = []
  let hasMismatch = false
  let isDamagedOrMissing = false

  if (item.pieces_in !== undefined && item.pieces_in !== null) {
    if (item.pieces_in < item.pieces_out) {
      hasMismatch = true
      const missingCount = item.pieces_out - item.pieces_in
      messages.push(`ပစ္စည်း အရေအတွက် လျော့နည်းနေပါသည် (ထုတ်ပေး: ${item.pieces_out} ခု၊ ပြန်အပ်: ${item.pieces_in} ခု၊ လိုအပ်: ${missingCount} ခု)`)
    } else if (item.pieces_in > item.pieces_out) {
      messages.push(`ပြန်အပ်သည့် အရေအတွက် ထုတ်ပေးခဲ့သည်ထက် ပိုနေပါသည် (${item.pieces_in} > ${item.pieces_out})`)
    }
  }

  if (item.condition_in) {
    if (item.condition_in === 'missing') {
      isDamagedOrMissing = true
      messages.push('ပစ္စည်း ပျောက်ဆုံးနေပါသည်!')
    } else if (item.condition_in === 'damaged') {
      isDamagedOrMissing = true
      messages.push('ပစ္စည်း ပျက်စီးချွတ်ယွင်းမှု တွေ့ရှိရပါသည်!')
    } else if (item.condition_in === 'minor_damage') {
      messages.push('အနည်းငယ် ထိခိုက်မှုရှိပါသည်')
    }
  }

  let warningLevel: 'none' | 'warning' | 'danger' = 'none'
  if (hasMismatch || isDamagedOrMissing) {
    warningLevel = 'danger'
  } else if (item.condition_in === 'minor_damage') {
    warningLevel = 'warning'
  }

  return {
    hasMismatch,
    isDamagedOrMissing,
    warningLevel,
    warningMessages: messages,
  }
}
