import { Item, ItemStaffView, Rental } from '@/types/database'

const UTF8_BOM = '\uFEFF'
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/

/**
 * Escapes a single CSV field per RFC 4180 and neutralizes spreadsheet formula injection
 * for string cells starting with `=`, `+`, `-`, `@`, tab, or CR.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '""'
  const raw = String(value)
  const neutralized =
    typeof value === 'string' && FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw
  return `"${neutralized.replace(/"/g, '""')}"`
}

export function buildCsvDocument(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ]
  return UTF8_BOM + lines.join('\r\n')
}

export function downloadCsvFile(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function generateItemsCsv(items: (Item | ItemStaffView)[]): string {
  const headers = [
    'code',
    'name',
    'set_group',
    'pieces_count',
    'daily_rent_price',
    'purchase_price',
    'status',
    'notes',
    'photo_url',
  ]
  const rows = items.map((item) => [
    item.code,
    item.name,
    item.set_group || '',
    item.pieces_count,
    item.daily_rent_price,
    'purchase_price' in item ? item.purchase_price : '',
    item.status,
    item.notes || '',
    item.photo_url && !item.photo_url.startsWith('data:') ? item.photo_url : '',
  ])
  return buildCsvDocument(headers, rows)
}

export function generateRentalsCsv(rentals: Rental[]): string {
  const headers = [
    'rental_id',
    'customer_name',
    'customer_phone',
    'items',
    'pickup_date',
    'return_date',
    'actual_return_date',
    'status',
    'rental_fee',
    'total_paid',
    'remaining_balance',
    'notes',
  ]
  const rows = rentals.map((r) => {
    const payments = (r.payments || []).filter((p) => !p.deleted_at)
    const recordedPaid = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
    const totalPaid = recordedPaid > 0 ? recordedPaid : Number(r.advance_paid || 0)
    const rentalFee = Number(r.rental_fee || 0)
    const remaining = Math.max(0, rentalFee - totalPaid)
    const itemSummary = (r.rental_items || [])
      .map((ri) => `${ri.item?.code || 'ITEM'} x${ri.pieces_out}`)
      .join('; ')

    return [
      r.id.slice(0, 8).toUpperCase(),
      r.customer?.name || '',
      r.customer?.phone || '',
      itemSummary,
      r.pickup_date,
      r.return_date,
      r.actual_return_date || '',
      r.status,
      rentalFee,
      totalPaid,
      remaining,
      r.notes || '',
    ]
  })
  return buildCsvDocument(headers, rows)
}
