// Operations Service: Business logic for Staff Operations & Daily Shop Management
// Phase 12 - Htwe Htwe Jewelry Rental

import {
  DailyCashRegister,
  DailyCashAdjustment,
  JewelryMovement,
  DailyTask,
  RentalOperationalChecklist,
  JewelryMovementType,
  TaskCategory,
  TaskPriority,
  TaskStatus,
} from '@/types/database'

export interface CashCalculationResult {
  openingCash: number
  totalCashReceived: number
  cashRefunds: number
  netAdjustments: number
  expectedClosingCash: number
  actualClosingCash: number
  cashDifference: number
  isBalanced: boolean
}

/**
 * Expected Closing Cash Formula:
 * Expected Closing Cash = Opening Cash + Cash Received - Cash Refunds + Adjustments
 *
 * Cash Received is only derived from verified payments (advances, balances, damages).
 */
export function calculateClosingCash(params: {
  openingCash: number
  cashReceivedRentals: number
  cashReceivedBalances: number
  cashReceivedDamages: number
  cashRefunds: number
  cashAdjustments: number
  actualClosingCash: number
}): CashCalculationResult {
  const openingCash = Math.max(0, Math.round(params.openingCash || 0))
  const cashReceivedRentals = Math.max(0, Math.round(params.cashReceivedRentals || 0))
  const cashReceivedBalances = Math.max(0, Math.round(params.cashReceivedBalances || 0))
  const cashReceivedDamages = Math.max(0, Math.round(params.cashReceivedDamages || 0))
  const cashRefunds = Math.max(0, Math.round(params.cashRefunds || 0))
  const netAdjustments = Math.round(params.cashAdjustments || 0)
  const actualClosingCash = Math.max(0, Math.round(params.actualClosingCash || 0))

  const totalCashReceived = cashReceivedRentals + cashReceivedBalances + cashReceivedDamages
  const expectedClosingCash = openingCash + totalCashReceived - cashRefunds + netAdjustments
  const cashDifference = actualClosingCash - expectedClosingCash

  return {
    openingCash,
    totalCashReceived,
    cashRefunds,
    netAdjustments,
    expectedClosingCash,
    actualClosingCash,
    cashDifference,
    isBalanced: cashDifference === 0,
  }
}

/**
 * Validate cash adjustment: reason is mandatory.
 */
export function validateCashAdjustment(amount: number, reason: string): { valid: boolean; error?: string } {
  if (amount === 0) {
    return { valid: false, error: 'ငွေပမာဏသည် သုညမဖြစ်ရပါ။ (Amount cannot be zero)' }
  }
  if (!reason || reason.trim().length === 0) {
    return { valid: false, error: 'ညှိနှိုင်းရသည့် အကြောင်းပြချက် မဖြစ်မနေ ထည့်သွင်းရပါမည်။ (Reason is mandatory)' }
  }
  return { valid: true }
}

/**
 * Movement Type Burmese Display Labels
 */
export const MOVEMENT_LABELS: Record<JewelryMovementType, { my: string; en: string }> = {
  taken_from_storage: { my: 'သိုလှောင်ခန်းမှ ထုတ်ယူခြင်း', en: 'Taken from Storage' },
  prepared_for_rental: { my: 'အငှားအတွက် ပြင်ဆင်ပြီးစီးခြင်း', en: 'Prepared for Rental' },
  handed_to_customer: { my: 'ဖောက်သည်ထံ လွှဲပြောင်းပေးအပ်ခြင်း', en: 'Handed to Customer' },
  returned_to_shop: { my: 'ဆိုင်သို့ ပြန်လည်အပ်နှံခြင်း', en: 'Returned to Shop' },
  sent_for_cleaning: { my: 'ဆေးကြောသန့်စင်ရန် ပို့ဆောင်ခြင်း', en: 'Sent for Cleaning' },
  sent_for_repair: { my: 'ပြင်ဆင်ထိန်းသိမ်းရန် ပို့ဆောင်ခြင်း', en: 'Sent for Repair' },
  returned_to_storage: { my: 'သိုလှောင်ခန်းသို့ ပြန်လည်သိမ်းဆည်းခြင်း', en: 'Returned to Storage' },
}

/**
 * Task Category Labels
 */
export const TASK_CATEGORY_LABELS: Record<TaskCategory, { my: string; en: string }> = {
  opening_checklist: { my: 'ဆိုင်ဖွင့်ချိန် စစ်ဆေးချက်များ', en: 'Opening Checklist' },
  rental_prep: { my: 'အငှားပစ္စည်း ပြင်ဆင်ခြင်း', en: 'Rental Prep' },
  return_inspection: { my: 'ပြန်အပ်ပစ္စည်း စစ်ဆေးခြင်း', en: 'Return Inspection' },
  closing_checklist: { my: 'ဆိုင်ပိတ်ချိန် စစ်ဆေးချက်များ', en: 'Closing Checklist' },
  cleaning: { my: 'သန့်ရှင်းရေးနှင့် ထိန်းသိမ်းခြင်း', en: 'Cleaning & Maintenance' },
  operations: { my: 'အထွေထွေ စီမံခန့်ခွဲမှု', en: 'General Operations' },
}

/**
 * Priority Labels
 */
export const TASK_PRIORITY_LABELS: Record<TaskPriority, { my: string; color: string }> = {
  high: { my: 'အရေးကြီး (High)', color: 'text-rose-400 bg-rose-950/60 border-rose-800/60' },
  medium: { my: 'အလယ်အလတ် (Medium)', color: 'text-amber-400 bg-amber-950/60 border-amber-800/60' },
  low: { my: 'သာမန် (Low)', color: 'text-emerald-400 bg-emerald-950/60 border-emerald-800/60' },
}

/**
 * Default Handover Checklist template
 */
export function getDefaultHandoverChecklist() {
  return [
    { key: 'handover_items_verified', label_my: 'ရတနာပစ္စည်း ကုဒ်နှင့် အချက်အလက် ကိုက်ညီမှု စစ်ဆေးခြင်း', completed: false },
    { key: 'handover_condition_verified', label_my: 'ကျောက်မျက်နှင့် ရွှေထည်ချိတ်တွဲမှု မပျက်မစီးကြောင်း စစ်ဆေးခြင်း', completed: false },
    { key: 'handover_customer_confirmed', label_my: 'ဖောက်သည်အား ရတနာအခြေအနေပြသ၍ အတည်ပြုချက်ရယူခြင်း', completed: false },
    { key: 'handover_return_date_agreed', label_my: 'ပြန်လည်အပ်နှံရမည့် ရက်စွဲနှင့် အချိန် သဘောတူညီချက်ရယူခြင်း', completed: false },
  ]
}

/**
 * Default Return Inspection Checklist template
 */
export function getDefaultReturnChecklist() {
  return [
    { key: 'return_pieces_verified', label_my: 'ရတနာအစုံအလင် ပါရှိမှု စစ်ဆေးခြင်း', completed: false },
    { key: 'return_condition_verified', label_my: 'မျက်နှာပြင်နှင့် ကျောက်တွယ်မှု ခိုင်ခံ့မှု စစ်ဆေးခြင်း', completed: false },
    { key: 'return_damage_recorded', label_my: 'ပျက်စီးမှုရှိပါက ဒဏ်ကြေး/ပြင်ဆင်စရိတ် မှတ်တမ်းတင်ခြင်း', completed: false },
    { key: 'return_completed', label_my: 'ပြန်အပ်လုပ်ငန်းစဉ် အောင်မြင်စွာ ပြီးဆုံးကြောင်း အတည်ပြုခြင်း', completed: false },
  ]
}

/**
 * Check if checklist items are 100% complete
 */
export function isChecklistAllDone(items: { key: string; completed: boolean }[]): boolean {
  if (!items || items.length === 0) return false
  return items.every((i) => i.completed)
}

/**
 * CSV Helpers with UTF-8 BOM
 */
function escapeCsv(val: unknown): string {
  if (val === null || val === undefined) return ''
  const str = String(val).replace(/"/g, '""')
  return `"${str}"`
}

/**
 * Export Daily Cash Register Report CSV
 */
export function generateDailyCashReportCsv(
  register: DailyCashRegister,
  adjustments: DailyCashAdjustment[] = []
): string {
  const BOM = '\uFEFF'
  const rows: string[] = []

  // Header summary
  rows.push('--- HTWE HTWE JEWELRY RENTAL - DAILY CASH CLOSING REPORT ---')
  rows.push(`Date,${escapeCsv(register.date)}`)
  rows.push(`Status,${escapeCsv(register.status === 'closed' ? 'Closed' : 'Open')}`)
  rows.push(`Closed At,${escapeCsv(register.closed_at || 'N/A')}`)
  rows.push('')
  rows.push('Line Item,Amount (MMK)')
  rows.push(`Opening Cash Balance,${register.opening_cash}`)
  rows.push(`Cash Received from Advance Payments,${register.cash_received_rentals}`)
  rows.push(`Cash Received from Outstanding Balances,${register.cash_received_balances}`)
  rows.push(`Cash Received from Damage Fees,${register.cash_received_damages}`)
  rows.push(`Cash Refunds Issued,${register.cash_refunds}`)
  rows.push(`Net Cash Adjustments,${register.cash_adjustments}`)
  rows.push(`Expected Closing Cash,${register.expected_closing_cash}`)
  rows.push(`Actual Closing Cash,${register.actual_closing_cash}`)
  rows.push(`Cash Difference (Shortage / Overage),${register.cash_difference}`)
  rows.push('')

  // Adjustments section
  rows.push('--- DAILY CASH ADJUSTMENTS ---')
  rows.push('Time,Type,Amount (MMK),Reason,Actor')
  if (adjustments.length === 0) {
    rows.push('No adjustments recorded today')
  } else {
    for (const adj of adjustments) {
      rows.push(
        [
          escapeCsv(adj.created_at),
          escapeCsv(adj.type),
          adj.amount,
          escapeCsv(adj.reason),
          escapeCsv(adj.recorded_by),
        ].join(',')
      )
    }
  }

  return BOM + rows.join('\r\n')
}

/**
 * Export Jewelry Movements CSV
 */
export function generateJewelryMovementsCsv(
  movements: JewelryMovement[],
  itemsMap: Record<string, { code: string; name: string }> = {}
): string {
  const BOM = '\uFEFF'
  const rows: string[] = []

  rows.push('--- HTWE HTWE JEWELRY RENTAL - JEWELRY MOVEMENT AUDIT LOG ---')
  rows.push('Movement ID,Timestamp,Item Code,Item Name,Movement Type,Actor,Pieces,Location,Condition Note,Notes')

  for (const m of movements) {
    const item = itemsMap[m.item_id] || { code: 'N/A', name: 'Unknown Item' }
    const typeLabel = MOVEMENT_LABELS[m.movement_type]?.my || m.movement_type
    rows.push(
      [
        escapeCsv(m.id),
        escapeCsv(m.timestamp),
        escapeCsv(item.code),
        escapeCsv(item.name),
        escapeCsv(typeLabel),
        escapeCsv(m.actor),
        m.pieces_count || 1,
        escapeCsv(m.location || '-'),
        escapeCsv(m.condition_note || '-'),
        escapeCsv(m.notes || ''),
      ].join(',')
    )
  }

  return BOM + rows.join('\r\n')
}

/**
 * Export Daily Tasks CSV
 */
export function generateDailyTasksCsv(tasks: DailyTask[]): string {
  const BOM = '\uFEFF'
  const rows: string[] = []

  rows.push('--- HTWE HTWE JEWELRY RENTAL - DAILY TASKS CHECKLIST ---')
  rows.push('Task ID,Date,Title,Category,Priority,Due Time,Status,Completed At,Actor')

  for (const t of tasks) {
    const catLabel = TASK_CATEGORY_LABELS[t.category]?.my || t.category
    const prioLabel = TASK_PRIORITY_LABELS[t.priority]?.my || t.priority
    rows.push(
      [
        escapeCsv(t.id),
        escapeCsv(t.date),
        escapeCsv(t.title),
        escapeCsv(catLabel),
        escapeCsv(prioLabel),
        escapeCsv(t.due_time || '-'),
        escapeCsv(t.status),
        escapeCsv(t.completed_at || '-'),
        escapeCsv(t.actor || 'Staff Account'),
      ].join(',')
    )
  }

  return BOM + rows.join('\r\n')
}
