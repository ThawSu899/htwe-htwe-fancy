import { describe, it, expect } from 'vitest'
import { buildCustomerBalanceSummary } from '@/lib/utils/customerSummary'
import { Rental } from '@/types/database'

function makeRental(id: string, overrides: Partial<Rental> = {}): Rental {
  return {
    id,
    customer_id: 'cust-1',
    pickup_date: '2026-12-25',
    return_date: '2026-12-30',
    actual_return_date: null,
    status: 'picked_up',
    rental_fee: 30000,
    advance_paid: 10000,
    deposit_amount: 0,
    notes: null,
    created_at: '2026-12-25T00:00:00Z',
    payments: [
      {
        id: `p-${id}`,
        rental_id: id,
        type: 'advance',
        amount: 10000,
        paid_at: '2026-12-25T00:00:00Z',
        payment_method: 'cash',
      },
    ],
    rental_items: [
      {
        id: `ri-${id}`,
        rental_id: id,
        item_id: `item-${id}`,
        pieces_out: 1,
        condition_out: 'good',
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
          created_at: '2026-12-25T00:00:00Z',
          deleted_at: null,
        },
      },
    ],
    ...overrides,
  }
}

describe('buildCustomerBalanceSummary', () => {
  it('excludes returned, cancelled, and deleted rentals and sums active remaining balances', () => {
    const out = buildCustomerBalanceSummary({
      customer: { name: 'မသီတာ', phone: '09987654321' },
      rentals: [
        makeRental('aaa11111'),
        makeRental('bbb22222', { status: 'returned' }),
        makeRental('ccc33333', { deleted_at: '2026-12-26T00:00:00Z' }),
        makeRental('ddd44444', { status: 'booked', rental_fee: 15000, payments: [] }),
      ],
      formatCurrency: (n) => `${n.toLocaleString('en-US')} ကျပ်`,
      formatDate: (d) => d,
    })

    expect(out).toContain('ဖောက်သည်: မသီတာ (09987654321)')
    expect(out).toContain('အသက်ဝင် စာချုပ်: 2 ခု')
    expect(out).toContain('စုစုပေါင်း ရရန်ကျန်ငွေ: 35,000 ကျပ်')
    expect(out).toContain('#AAA11111')
    expect(out).toContain('#DDD44444')
    expect(out).not.toContain('#BBB22222')
    expect(out).not.toContain('#CCC33333')
  })

  it('ignores soft-deleted payments when calculating remaining balance', () => {
    const out = buildCustomerBalanceSummary({
      customer: { name: 'ဒေါ်မြ', phone: '' },
      rentals: [
        makeRental('eee55555', {
          rental_fee: 20000,
          payments: [
            {
              id: 'p-deleted',
              rental_id: 'eee55555',
              type: 'advance',
              amount: 20000,
              paid_at: '2026-12-25T00:00:00Z',
              payment_method: 'cash',
              deleted_at: '2026-12-26T00:00:00Z',
            },
          ],
        }),
      ],
      formatCurrency: (n) => `${n} MMK`,
      formatDate: (d) => d,
    })

    expect(out).toContain('စုစုပေါင်း ရရန်ကျန်ငွေ: 20000 MMK')
  })

  it('shows a clean no-balance line when there are no active rentals', () => {
    const out = buildCustomerBalanceSummary({
      customer: { name: 'ဦးကျော်', phone: '09111111111' },
      rentals: [],
      formatCurrency: (n) => `${n} MMK`,
      formatDate: (d) => d,
    })

    expect(out).toContain('အသက်ဝင် စာချုပ်: 0 ခု')
    expect(out).toContain('လက်ရှိ အသက်ဝင်စာချုပ်နှင့် လက်ကျန်ငွေ မရှိပါ။')
  })
})
