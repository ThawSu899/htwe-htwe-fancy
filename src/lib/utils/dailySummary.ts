import { MainDashboardKPIs } from '@/lib/dal/analytics'
import { mm } from '@/lib/i18n/mm'
import { Rental } from '@/types/database'

export interface OverdueSummaryEntry {
  rental: Rental
  daysOverdue: number
}

export interface DailyClosingSummaryInput {
  dateLabel: string
  kpis: MainDashboardKPIs
  pickupsToday: Rental[]
  returnsToday: Rental[]
  overdueRentals: OverdueSummaryEntry[]
  formatDate: (isoDate: string) => string
}

const MAX_LISTED_ROWS = 10

function formatRentalItems(rental: Rental): string {
  const names = (rental.rental_items || [])
    .map((ri) => ri.item?.code || ri.item?.name)
    .filter((v): v is string => Boolean(v))
  return names.length > 0 ? names.join('၊ ') : 'ပစ္စည်းအမည်မပါ'
}

function formatRentalRow(rental: Rental, extra: string): string {
  const name = rental.customer?.name || 'ဖောက်သည်'
  const phone = rental.customer?.phone ? ` (${rental.customer.phone})` : ''
  return `- ${name}${phone}: ${formatRentalItems(rental)}${extra}`
}

export function buildDailyClosingSummary({
  dateLabel,
  kpis,
  pickupsToday,
  returnsToday,
  overdueRentals,
  formatDate,
}: DailyClosingSummaryInput): string {
  const lines: string[] = [
    `📋 ${mm.appName} — ယနေ့ ဆိုင်ချုပ်စာရင်း`,
    `📅 ရက်စွဲ: ${dateLabel || '-'}`,
    '',
    '📊 ခြုံငုံအခြေအနေ',
    `- စုစုပေါင်း ပစ္စည်း: ${kpis.totalItems} | ရနိုင်: ${kpis.availableItems} | ငှားဆဲ: ${kpis.rentedItems} | ပျက်စီး: ${kpis.damagedItems}`,
    `- အသက်ဝင် စာချုပ်: ${kpis.activeRentals} | ယနေ့ အငှားသစ်: ${kpis.todayRentalCount}`,
    `- ယနေ့ လာယူရန်: ${pickupsToday.length} | ယနေ့ ပြန်အပ်ရန်: ${returnsToday.length} | ရက်ကျော်: ${overdueRentals.length}`,
  ]

  if (overdueRentals.length > 0) {
    lines.push('', `⚠️ ရက်ကျော် ပြန်အပ်ရန် (${overdueRentals.length})`)
    overdueRentals.slice(0, MAX_LISTED_ROWS).forEach(({ rental, daysOverdue }) => {
      lines.push(
        formatRentalRow(rental, ` — ပြန်အပ်ရက် ${formatDate(rental.return_date)} (${daysOverdue} ရက်ကျော်)`)
      )
    })
    if (overdueRentals.length > MAX_LISTED_ROWS) {
      lines.push(`... နောက်ထပ် ${overdueRentals.length - MAX_LISTED_ROWS} ဦး`)
    }
  }

  if (returnsToday.length > 0) {
    lines.push('', `🔄 ယနေ့ ပြန်အပ်ရမည့်သူများ (${returnsToday.length})`)
    returnsToday.slice(0, MAX_LISTED_ROWS).forEach((rental) => {
      lines.push(formatRentalRow(rental, ''))
    })
    if (returnsToday.length > MAX_LISTED_ROWS) {
      lines.push(`... နောက်ထပ် ${returnsToday.length - MAX_LISTED_ROWS} ဦး`)
    }
  }

  if (pickupsToday.length > 0) {
    lines.push('', `✨ ယနေ့ လာယူမည့်သူများ (${pickupsToday.length})`)
    pickupsToday.slice(0, MAX_LISTED_ROWS).forEach((rental) => {
      lines.push(formatRentalRow(rental, ''))
    })
    if (pickupsToday.length > MAX_LISTED_ROWS) {
      lines.push(`... နောက်ထပ် ${pickupsToday.length - MAX_LISTED_ROWS} ဦး`)
    }
  }

  if (overdueRentals.length === 0 && returnsToday.length === 0 && pickupsToday.length === 0) {
    lines.push('', '✅ ယနေ့ အရေးကြီး လာယူ/ပြန်အပ်/ရက်ကျော် မရှိပါ။')
  }

  return lines.join('\n')
}
