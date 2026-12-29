import { mm } from '@/lib/i18n/mm'
import { Customer, Rental } from '@/types/database'

export interface CustomerBalanceSummaryInput {
  customer: Pick<Customer, 'name' | 'phone'>
  rentals: Rental[]
  formatCurrency: (amount: number) => string
  formatDate: (isoDate: string) => string
}

export function buildCustomerBalanceSummary({
  customer,
  rentals,
  formatCurrency,
  formatDate,
}: CustomerBalanceSummaryInput): string {
  const activeRentals = rentals.filter(
    (r) => !r.deleted_at && (r.status === 'booked' || r.status === 'picked_up')
  )

  const rentalBalances = activeRentals.map((r) => {
    const totalPaid = (r.payments || [])
      .filter((p) => !p.deleted_at)
      .reduce((sum, p) => sum + Number(p.amount || 0), 0)
    const remaining = Math.max(0, Number(r.rental_fee || 0) - totalPaid)
    return { rental: r, totalPaid, remaining }
  })

  const totalRemaining = rentalBalances.reduce((sum, entry) => sum + entry.remaining, 0)
  const phoneLine = customer.phone ? ` (${customer.phone})` : ''

  const lines: string[] = [
    `💎 ${mm.appName} — လက်ကျန်ငွေ စာရင်းချုပ်`,
    `👤 ဖောက်သည်: ${customer.name}${phoneLine}`,
    `📌 အသက်ဝင် စာချုပ်: ${activeRentals.length} ခု`,
    `💰 စုစုပေါင်း ရရန်ကျန်ငွေ: ${formatCurrency(totalRemaining)}`,
  ]

  if (rentalBalances.length > 0) {
    lines.push('', '📋 စာချုပ်အသေးစိတ်')
    rentalBalances.slice(0, 10).forEach(({ rental, remaining }) => {
      const code = rental.id.slice(0, 8).toUpperCase()
      const items = (rental.rental_items || [])
        .map((ri) => ri.item?.code || ri.item?.name)
        .filter((v): v is string => Boolean(v))
        .join('၊ ')
      const itemText = items ? ` • ${items}` : ''
      lines.push(
        `- #${code}${itemText} (ပြန်အပ်ရက်: ${formatDate(rental.return_date)}) — လက်ကျန် ${formatCurrency(remaining)}`
      )
    })
    if (rentalBalances.length > 10) {
      lines.push(`... နောက်ထပ် ${rentalBalances.length - 10} ခု`)
    }
  } else {
    lines.push('', '✅ လက်ရှိ အသက်ဝင်စာချုပ်နှင့် လက်ကျန်ငွေ မရှိပါ။')
  }

  return lines.join('\n')
}
