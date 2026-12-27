import { describe, expect, it } from 'vitest'
import {
  buildCsvDocument,
  escapeCsvCell,
  generateItemsCsv,
  generateRentalsCsv,
} from '@/lib/utils/csv'
import { Item, Rental } from '@/types/database'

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
})
