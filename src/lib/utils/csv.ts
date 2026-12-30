import { AuditLog, Customer, Item, ItemStaffView, OfflineConflict, Rental, Set } from '@/types/database'

export interface PaymentCsvInput {
  id: string
  paid_at?: string | null
  type?: string | null
  payment_method?: string | null
  idempotency_key?: string | null
  amount?: number | string | null
  rental?: {
    customer?: {
      name?: string | null
      phone?: string | null
    } | null
  } | null
}

export interface CustomerCsvInput {
  customer: Pick<Customer, 'name' | 'phone' | 'phone2' | 'address' | 'flagged' | 'notes'>
  segment?: { key?: string; label?: string }
  loyaltyTier?: { key?: string; label?: string }
  metrics?: {
    totalRentals: number
    activeRentals: number
    totalBilled: number
    totalPaid: number
    outstandingBalance: number
    ltv: number
    lastRentalDate: string | null
  }
}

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

export function generateCustomersCsv(profiles: CustomerCsvInput[]): string {
  const headers = [
    'name',
    'phone',
    'phone2',
    'address',
    'segment',
    'loyalty_tier',
    'total_rentals',
    'active_rentals',
    'total_billed',
    'total_paid',
    'outstanding_balance',
    'ltv',
    'last_rental_date',
    'flagged',
    'notes',
  ]
  const rows = profiles.map((p) => [
    p.customer.name,
    p.customer.phone,
    p.customer.phone2 || '',
    p.customer.address || '',
    p.segment?.label || p.segment?.key || '',
    p.loyaltyTier?.label || p.loyaltyTier?.key || '',
    p.metrics?.totalRentals ?? 0,
    p.metrics?.activeRentals ?? 0,
    p.metrics?.totalBilled ?? 0,
    p.metrics?.totalPaid ?? 0,
    p.metrics?.outstandingBalance ?? 0,
    p.metrics?.ltv ?? 0,
    p.metrics?.lastRentalDate || '',
    p.customer.flagged ? 'yes' : 'no',
    p.customer.notes || '',
  ])
  return buildCsvDocument(headers, rows)
}

export function generateSetsCsv(sets: Set[]): string {
  const headers = [
    'code',
    'name',
    'pricing_method',
    'effective_daily_price',
    'fixed_price',
    'status',
    'item_count',
    'items',
    'photo_url',
  ]
  const rows = sets.map((set) => {
    const activeItems = (set.items || []).filter((item) => !item.deleted_at)
    const effectivePrice =
      set.pricing_method === 'sum_of_items'
        ? activeItems.reduce((sum, item) => sum + Number(item.daily_rent_price || 0), 0)
        : Number(set.fixed_price || 0)
    const itemSummary = activeItems.map((item) => item.code).join('; ')

    return [
      set.code,
      set.name,
      set.pricing_method,
      effectivePrice,
      Number(set.fixed_price || 0),
      set.status,
      activeItems.length,
      itemSummary,
      set.photo_url && !set.photo_url.startsWith('data:') ? set.photo_url : '',
    ]
  })
  return buildCsvDocument(headers, rows)
}

export function generateAuditLogsCsv(logs: AuditLog[]): string {
  const headers = [
    'id',
    'created_at',
    'table_name',
    'action',
    'record_id',
    'user_id',
    'old_data',
    'new_data',
  ]
  const rows = logs.map((log) => [
    log.id,
    log.created_at,
    log.table_name,
    log.action,
    log.record_id,
    log.user_id || '',
    log.old_data ? JSON.stringify(log.old_data) : '',
    log.new_data ? JSON.stringify(log.new_data) : '',
  ])
  return buildCsvDocument(headers, rows)
}

export function generatePaymentsCsv(payments: PaymentCsvInput[]): string {
  const headers = [
    'id',
    'paid_at',
    'customer_name',
    'customer_phone',
    'type',
    'payment_method',
    'idempotency_key',
    'amount',
  ]
  const rows = payments.map((p) => [
    p.id,
    p.paid_at || '',
    p.rental?.customer?.name || '',
    p.rental?.customer?.phone || '',
    p.type || '',
    p.payment_method || 'cash',
    p.idempotency_key || '',
    Number(p.amount || 0),
  ])
  return buildCsvDocument(headers, rows)
}

export function generateConflictsCsv(conflicts: OfflineConflict[]): string {
  const headers = [
    'id',
    'client_tx_id',
    'status',
    'pickup_date',
    'return_date',
    'rental_fee',
    'advance_paid',
    'customer_id',
    'item_id',
    'set_id',
    'conflict_reason',
    'resolution_notes',
    'created_at',
    'resolved_at',
  ]
  const rows = conflicts.map((c) => [
    c.id,
    c.client_tx_id,
    c.status,
    c.pickup_date,
    c.return_date,
    Number(c.rental_fee || 0),
    Number(c.advance_paid || 0),
    c.customer_id || '',
    c.item_id || '',
    c.set_id || '',
    c.conflict_reason || '',
    c.resolution_notes || '',
    c.created_at || '',
    c.resolved_at || '',
  ])
  return buildCsvDocument(headers, rows)
}
