import { describe, it, expect } from 'vitest'
import { buildDailyClosingSummary } from '@/lib/utils/dailySummary'
import { MainDashboardKPIs } from '@/lib/dal/analytics'
import { Rental } from '@/types/database'

const BASE_KPIS: MainDashboardKPIs = {
  totalItems: 20,
  availableItems: 14,
  rentedItems: 5,
  damagedItems: 1,
  activeRentals: 4,
  overdueReturns: 1,
  totalCustomers: 30,
  todayRentalCount: 2,
}

function makeRental(id: string, overrides: Partial<Rental> = {}): Rental {
  return {
    id,
    customer_id: `cust-${id}`,
    pickup_date: '2026-12-29',
    return_date: '2026-12-29',
    actual_return_date: null,
    status: 'picked_up',
    rental_fee: 20000,
    advance_paid: 10000,
    deposit_amount: 0,
    notes: null,
    created_at: '2026-12-29T00:00:00Z',
    customer: {
      id: `cust-${id}`,
      name: `ဒေါ်စု ${id}`,
      phone: '09123456789',
      phone2: null,
      address: null,
      notes: null,
      flagged: false,
      created_at: '2026-12-29T00:00:00Z',
    },
    rental_items: [
      {
        id: `ri-${id}`,
        rental_id: id,
        item_id: `item-${id}`,
        pieces_out: 1,
        pieces_in: null,
        condition_out: 'good',
        condition_in: null,
        is_active: true,
        item: {
          id: `item-${id}`,
          code: `NK-${id}`,
          name: 'စိန်လည်ဆွဲ',
          set_group: null,
          pieces_count: 1,
          daily_rent_price: 10000,
          late_fee_per_day: 0,
          purchase_price: 100000,
          status: 'rented',
          photo_url: null,
          notes: null,
          created_at: '2026-12-29T00:00:00Z',
          deleted_at: null,
        },
      },
    ],
    ...overrides,
  }
}

describe('buildDailyClosingSummary', () => {
  it('formats an empty day cleanly with KPI counts and reassuring status line', () => {
    const out = buildDailyClosingSummary({
      dateLabel: '29/12/2026',
      kpis: { ...BASE_KPIS, overdueReturns: 0 },
      pickupsToday: [],
      returnsToday: [],
      overdueRentals: [],
      formatDate: (d) => d,
    })

    expect(out).toContain('ယနေ့ ဆိုင်ချုပ်စာရင်း')
    expect(out).toContain('29/12/2026')
    expect(out).toContain('စုစုပေါင်း ပစ္စည်း: 20 | ရနိုင်: 14 | ငှားဆဲ: 5 | ပျက်စီး: 1')
    expect(out).toContain('ယနေ့ အရေးကြီး လာယူ/ပြန်အပ်/ရက်ကျော် မရှိပါ။')
  })

  it('includes overdue, return, and pickup customer details with safe fallbacks', () => {
    const out = buildDailyClosingSummary({
      dateLabel: '29/12/2026',
      kpis: BASE_KPIS,
      overdueRentals: [
        {
          rental: makeRental('1', { return_date: '2026-12-26' }),
          daysOverdue: 3,
        },
      ],
      returnsToday: [
        makeRental('2', {
          customer: undefined,
          rental_items: [],
        }),
      ],
      pickupsToday: [makeRental('3', { status: 'booked' })],
      formatDate: (d) => d,
    })

    expect(out).toContain('ဒေါ်စု 1 (09123456789): NK-1 — ပြန်အပ်ရက် 2026-12-26 (3 ရက်ကျော်)')
    expect(out).toContain('- ဖောက်သည်: ပစ္စည်းအမည်မပါ')
    expect(out).toContain('- ဒေါ်စု 3 (09123456789): NK-3')
  })

  it('caps each customer section at 10 rows and appends a remaining count note', () => {
    const overdues = Array.from({ length: 12 }, (_, idx) => ({
      rental: makeRental(String(idx + 1)),
      daysOverdue: 1,
    }))

    const out = buildDailyClosingSummary({
      dateLabel: '29/12/2026',
      kpis: BASE_KPIS,
      overdueRentals: overdues,
      returnsToday: [],
      pickupsToday: [],
      formatDate: (d) => d,
    })

    expect(out).toContain('NK-10')
    expect(out).not.toContain('NK-11')
    expect(out).toContain('... နောက်ထပ် 2 ဦး')
  })
})
