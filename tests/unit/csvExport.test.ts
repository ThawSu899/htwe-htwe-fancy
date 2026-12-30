import { describe, expect, it } from 'vitest'
import {
  buildCsvDocument,
  escapeCsvCell,
  generateAuditLogsCsv,
  generateConflictsCsv,
  generateCustomersCsv,
  generateItemsCsv,
  generatePaymentsCsv,
  generateRentalsCsv,
  generateSetsCsv,
} from '@/lib/utils/csv'
import { AuditLog, Item, OfflineConflict, Rental, Set } from '@/types/database'

describe('Safe UTF-8 CSV export helpers', () => {
  it('prepends UTF-8 BOM for Myanmar Unicode compatibility in Excel', () => {
    const csv = buildCsvDocument(['name'], [['ရတနာ']])
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('"ရတနာ"')
  })

  it('escapes quotes, commas, and newlines per RFC 4180', () => {
    expect(escapeCsvCell('a,"b"\nc')).toBe('"a,""b""\nc"')
    expect(escapeCsvCell(null)).toBe('""')
    expect(escapeCsvCell(undefined)).toBe('""')
  })

  it('neutralizes spreadsheet formula injection on string values', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe('"\'=SUM(A1:A2)"')
    expect(escapeCsvCell('+cmd')).toBe('"\'+cmd"')
    expect(escapeCsvCell('-10')).toBe('"\'-10"')
    expect(escapeCsvCell('@evil')).toBe('"\'@evil"')
    expect(escapeCsvCell(-10)).toBe('"-10"')
  })

  it('generates items CSV matching import header columns and strips inline data URLs', () => {
    const items: Item[] = [
      {
        id: 'i1',
        code: 'ST-001',
        name: 'မင်္ဂလာအစုံ',
        set_group: 'Bridal',
        pieces_count: 5,
        purchase_price: 200000,
        daily_rent_price: 35000,
        late_fee_per_day: 0,
        status: 'available',
        notes: 'စုံလင်',
        photo_url: 'data:image/jpeg;base64,AAAA',
      },
    ]
    const csv = generateItemsCsv(items)
    expect(csv).toContain('"code","name","set_group","pieces_count","daily_rent_price","purchase_price","status","notes","photo_url"')
    expect(csv).toContain('"ST-001","မင်္ဂလာအစုံ","Bridal","5","35000","200000","available","စုံလင်",""')
  })

  it('generates rentals CSV with accurate paid total, balance, and item summary', () => {
    const rentals: Rental[] = [
      {
        id: '12345678-aaaa-bbbb-cccc-123456789012',
        customer_id: 'c1',
        pickup_date: '2026-12-27',
        return_date: '2026-12-29',
        rental_fee: 70000,
        advance_paid: 30000,
        deposit_amount: 0,
        status: 'booked',
        customer: {
          id: 'c1',
          name: 'ဒေါ်အေး',
          phone: '09000000001',
          flagged: false,
        },
        rental_items: [
          {
            id: 'ri1',
            rental_id: '12345678-aaaa-bbbb-cccc-123456789012',
            item_id: 'i1',
            pieces_out: 5,
            condition_out: 'good',
            is_active: true,
            item: {
              id: 'i1',
              code: 'ST-001',
              name: 'အစုံလိုက်',
              pieces_count: 5,
              daily_rent_price: 35000,
              late_fee_per_day: 0,
              status: 'available',
            },
          },
        ],
      },
    ]
    const csv = generateRentalsCsv(rentals)
    expect(csv).toContain('"12345678","ဒေါ်အေး","09000000001","ST-001 x5","2026-12-27","2026-12-29","","booked","70000","30000","40000",""')
  })

  it('generates customers CSV with CRM metrics and neutralizes formula prefixes', () => {
    const csv = generateCustomersCsv([
      {
        customer: {
          name: '=မမ',
          phone: '09000000002',
          phone2: null,
          address: 'ဟင်္သာတ',
          flagged: true,
          notes: '+VIP note',
        },
        segment: { label: 'VIP ဖောက်သည်' },
        loyaltyTier: { label: 'Gold' },
        metrics: {
          totalRentals: 6,
          activeRentals: 1,
          totalBilled: 300000,
          totalPaid: 250000,
          outstandingBalance: 50000,
          ltv: 250000,
          lastRentalDate: '2026-12-20',
        },
      },
    ])
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('"\'=မမ","09000000002","","ဟင်္သာတ","VIP ဖောက်သည်","Gold","6","1","300000","250000","50000","250000","2026-12-20","yes","\'+VIP note"')
  })

  it('generates sets CSV with fixed and sum_of_items pricing excluding deleted items', () => {
    const sets: Set[] = [
      {
        id: 's1',
        code: 'SET-101',
        name: 'မင်္ဂလာအတွဲ',
        pricing_method: 'sum_of_items',
        fixed_price: 99999,
        status: 'available',
        photo_url: 'data:image/jpeg;base64,BBBB',
        items: [
          {
            id: 'i1',
            code: 'NK-1',
            name: 'လည်ဆွဲ',
            pieces_count: 1,
            purchase_price: 100000,
            daily_rent_price: 15000,
            late_fee_per_day: 0,
            status: 'available',
          },
          {
            id: 'i2',
            code: 'ER-2',
            name: 'နားကပ်',
            pieces_count: 2,
            purchase_price: 50000,
            daily_rent_price: 8000,
            late_fee_per_day: 0,
            status: 'available',
            deleted_at: '2026-12-01T00:00:00Z',
          },
        ],
      },
    ]
    const csv = generateSetsCsv(sets)
    expect(csv).toContain('"SET-101","မင်္ဂလာအတွဲ","sum_of_items","15000","99999","available","1","NK-1",""')
  })

  it('generates UTF-8 BOM audit logs CSV with serialized JSON snapshots', () => {
    const logs: AuditLog[] = [
      {
        id: 7,
        table_name: 'rentals',
        record_id: 'r-123',
        action: 'UPDATE',
        old_data: { status: 'booked' },
        new_data: { status: 'picked_up', note: 'မှတ်ချက်' },
        user_id: null,
        created_at: '2026-12-29T10:00:00Z',
      },
    ]
    const csv = generateAuditLogsCsv(logs)
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('"7","2026-12-29T10:00:00Z","rentals","UPDATE","r-123","","{""status"":""booked""}","{""status"":""picked_up"",""note"":""မှတ်ချက်""}"')
  })

  it('generates UTF-8 BOM payments CSV with formula-safe customer name', () => {
    const csv = generatePaymentsCsv([
      {
        id: 'pay-1',
        paid_at: '2026-12-29T12:00:00Z',
        type: 'advance',
        payment_method: 'cash',
        idempotency_key: 'idem-1',
        amount: 25000,
        rental: {
          customer: {
            name: '=ဒေါ်စု',
            phone: '09123456789',
          },
        },
      },
    ])
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('"pay-1","2026-12-29T12:00:00Z","\'=ဒေါ်စု","09123456789","advance","cash","idem-1","25000"')
  })

  it('generates UTF-8 BOM conflicts CSV with formula-safe reason text', () => {
    const conflicts: OfflineConflict[] = [
      {
        id: 'cf-1',
        client_tx_id: 'tx-1',
        status: 'pending',
        pickup_date: '2026-12-30',
        return_date: '2027-01-02',
        rental_fee: 40000,
        advance_paid: 15000,
        customer_id: 'c-1',
        item_id: 'i-1',
        conflict_reason: '=ရက်ထပ်',
        resolution_notes: 'ပြန်စစ်ရန်',
        created_at: '2026-12-30T00:00:00Z',
      },
    ]
    const csv = generateConflictsCsv(conflicts)
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('"cf-1","tx-1","pending","2026-12-30","2027-01-02","40000","15000","c-1","i-1","","\'=ရက်ထပ်","ပြန်စစ်ရန်","2026-12-30T00:00:00Z",""')
  })
})
