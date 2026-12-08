import { describe, it, expect } from 'vitest'
import {
  computeCustomerMetrics,
  determineCustomerSegment,
  determineLoyaltyTier,
  generateCustomerTimeline,
  computeCrmAnalytics,
  DEFAULT_SEGMENTATION_RULES,
  DEFAULT_LOYALTY_TIERS,
} from '@/lib/crm/crmService'
import {
  buildBurmeseMessage,
  MESSAGE_TEMPLATES,
} from '@/lib/crm/messageTemplates'
import { Customer, Rental, Item } from '@/types/database'

describe('CRM Service & Metrics Unit Tests', () => {
  const mockCustomer: Customer = {
    id: 'c-test-01',
    name: 'ဒေါ်အေးအေး',
    phone: '0912345678',
    phone2: '0987654321',
    address: 'ဟင်္သာတမြို့',
    notes: 'ဖောက်သည်ဟောင်း',
    flagged: false,
    created_at: '2026-01-01T10:00:00Z',
    deleted_at: null,
  }

  const mockRentals: Rental[] = [
    {
      id: 'r-01',
      customer_id: 'c-test-01',
      pickup_date: '2026-02-01',
      return_date: '2026-02-03',
      actual_return_date: '2026-02-03',
      rental_fee: 100000,
      advance_paid: 50000,
      deposit_amount: 0,
      status: 'returned',
      created_at: '2026-01-28T09:00:00Z',
      payments: [
        {
          id: 'p-01',
          rental_id: 'r-01',
          type: 'advance',
          amount: 50000,
          paid_at: '2026-01-28T09:00:00Z',
          payment_method: 'cash',
        },
        {
          id: 'p-02',
          rental_id: 'r-01',
          type: 'balance',
          amount: 50000,
          paid_at: '2026-02-03T16:00:00Z',
          payment_method: 'cash',
        },
      ],
    },
    {
      id: 'r-02',
      customer_id: 'c-test-01',
      pickup_date: '2026-03-01',
      return_date: '2026-03-04',
      actual_return_date: null,
      rental_fee: 150000,
      advance_paid: 50000,
      deposit_amount: 0,
      status: 'picked_up',
      created_at: '2026-02-25T11:00:00Z',
      payments: [
        {
          id: 'p-03',
          rental_id: 'r-02',
          type: 'advance',
          amount: 50000,
          paid_at: '2026-02-25T11:00:00Z',
          payment_method: 'cash',
        },
      ],
    },
  ]

  it('correctly computes customer financial and rental metrics', () => {
    const fixedNow = new Date('2026-03-10T12:00:00Z')
    const metrics = computeCustomerMetrics(mockCustomer, mockRentals, fixedNow)

    expect(metrics.totalRentals).toBe(2)
    expect(metrics.activeRentals).toBe(1)
    expect(metrics.completedRentals).toBe(1)
    expect(metrics.totalBilled).toBe(250000) // 100,000 + 150,000
    expect(metrics.totalPaid).toBe(150000) // 100,000 + 50,000
    expect(metrics.outstandingBalance).toBe(100000) // 150,000 - 50,000
    expect(metrics.ltv).toBe(150000)
    expect(metrics.lastRentalDate).toBe('2026-03-01')
    expect(metrics.firstRentalDate).toBe('2026-02-01')
    expect(metrics.daysSinceLastRental).toBe(9) // 2026-03-01 to 2026-03-10
  })

  it('determines customer segment correctly for outstanding balance', () => {
    const metrics = computeCustomerMetrics(mockCustomer, mockRentals)
    const segment = determineCustomerSegment(metrics, mockCustomer.created_at)

    expect(segment.key).toBe('outstanding')
    expect(segment.label).toContain('ကျန်ငွေရှိသော')
  })

  it('determines VIP customer segment when rentals or LTV threshold is met', () => {
    const vipMetrics = {
      totalRentals: 6,
      activeRentals: 1,
      completedRentals: 5,
      cancelledRentals: 0,
      totalBilled: 600000,
      totalPaid: 600000,
      outstandingBalance: 0,
      ltv: 600000,
      lastRentalDate: '2026-03-01',
      firstRentalDate: '2026-01-01',
      rentalFrequencyPerMonth: 2,
      daysSinceLastRental: 5,
    }

    const segment = determineCustomerSegment(vipMetrics, '2026-01-01')
    expect(segment.key).toBe('vip')
    expect(segment.label).toBe('VIP ဖောက်သည်')
  })

  it('determines Inactive customer segment when no rental for over 90 days', () => {
    const inactiveMetrics = {
      totalRentals: 2,
      activeRentals: 0,
      completedRentals: 2,
      cancelledRentals: 0,
      totalBilled: 100000,
      totalPaid: 100000,
      outstandingBalance: 0,
      ltv: 100000,
      lastRentalDate: '2025-10-01',
      firstRentalDate: '2025-08-01',
      rentalFrequencyPerMonth: 0.5,
      daysSinceLastRental: 150,
    }

    const segment = determineCustomerSegment(inactiveMetrics, '2025-08-01')
    expect(segment.key).toBe('inactive')
  })

  it('determines Regular and New customer segments accurately', () => {
    const regularMetrics = {
      totalRentals: 3,
      activeRentals: 0,
      completedRentals: 3,
      cancelledRentals: 0,
      totalBilled: 200000,
      totalPaid: 200000,
      outstandingBalance: 0,
      ltv: 200000,
      lastRentalDate: '2026-03-01',
      firstRentalDate: '2026-01-01',
      rentalFrequencyPerMonth: 1,
      daysSinceLastRental: 10,
    }
    const regularSegment = determineCustomerSegment(regularMetrics)
    expect(regularSegment.key).toBe('regular')

    const newMetrics = {
      totalRentals: 1,
      activeRentals: 1,
      completedRentals: 0,
      cancelledRentals: 0,
      totalBilled: 50000,
      totalPaid: 50000,
      outstandingBalance: 0,
      ltv: 50000,
      lastRentalDate: '2026-03-05',
      firstRentalDate: '2026-03-05',
      rentalFrequencyPerMonth: 1,
      daysSinceLastRental: 2,
    }
    const newSegment = determineCustomerSegment(newMetrics)
    expect(newSegment.key).toBe('new')
  })

  it('computes loyalty tiers and progress correctly', () => {
    // Bronze: 0 rentals
    const bronze = determineLoyaltyTier({
      totalRentals: 0,
      activeRentals: 0,
      completedRentals: 0,
      cancelledRentals: 0,
      totalBilled: 0,
      totalPaid: 0,
      outstandingBalance: 0,
      ltv: 0,
      lastRentalDate: null,
      firstRentalDate: null,
      rentalFrequencyPerMonth: 0,
      daysSinceLastRental: null,
    })
    expect(bronze.tier.key).toBe('bronze')
    expect(bronze.nextTier?.key).toBe('silver')
    expect(bronze.rentalsToNext).toBe(2)

    // Silver: 2 rentals, 150k
    const silver = determineLoyaltyTier({
      totalRentals: 3,
      activeRentals: 0,
      completedRentals: 3,
      cancelledRentals: 0,
      totalBilled: 200000,
      totalPaid: 200000,
      outstandingBalance: 0,
      ltv: 200000,
      lastRentalDate: null,
      firstRentalDate: null,
      rentalFrequencyPerMonth: 1,
      daysSinceLastRental: null,
    })
    expect(silver.tier.key).toBe('silver')
    expect(silver.tier.recommendedDiscountPercent).toBe(5)
    expect(silver.nextTier?.key).toBe('gold')
    expect(silver.rentalsToNext).toBe(2) // Needs 5 for Gold

    // Gold: 6 rentals
    const gold = determineLoyaltyTier({
      totalRentals: 6,
      activeRentals: 0,
      completedRentals: 6,
      cancelledRentals: 0,
      totalBilled: 600000,
      totalPaid: 600000,
      outstandingBalance: 0,
      ltv: 600000,
      lastRentalDate: null,
      firstRentalDate: null,
      rentalFrequencyPerMonth: 2,
      daysSinceLastRental: null,
    })
    expect(gold.tier.key).toBe('gold')
    expect(gold.tier.recommendedDiscountPercent).toBe(10)
    expect(gold.nextTier?.key).toBe('platinum')

    // Platinum: 11 rentals
    const platinum = determineLoyaltyTier({
      totalRentals: 11,
      activeRentals: 0,
      completedRentals: 11,
      cancelledRentals: 0,
      totalBilled: 1200000,
      totalPaid: 1200000,
      outstandingBalance: 0,
      ltv: 1200000,
      lastRentalDate: null,
      firstRentalDate: null,
      rentalFrequencyPerMonth: 3,
      daysSinceLastRental: null,
    })
    expect(platinum.tier.key).toBe('platinum')
    expect(platinum.tier.recommendedDiscountPercent).toBe(15)
    expect(platinum.nextTier).toBeNull()
    expect(platinum.rentalsToNext).toBe(0)
  })

  it('generates customer activity timeline in reverse chronological order', () => {
    const timeline = generateCustomerTimeline(mockCustomer, mockRentals)
    expect(timeline.length).toBeGreaterThan(0)

    // Dates should be sorted descending
    for (let i = 0; i < timeline.length - 1; i++) {
      const cur = new Date(timeline[i].date).getTime()
      const nxt = new Date(timeline[i + 1].date).getTime()
      expect(cur).toBeGreaterThanOrEqual(nxt)
    }

    const types = timeline.map((e) => e.type)
    expect(types).toContain('customer_created')
    expect(types).toContain('rental_booked')
    expect(types).toContain('payment_made')
    expect(types).toContain('rental_returned')
  })

  it('computes CRM Analytics and BI KPIs accurately', () => {
    const mockItems: Item[] = [
      {
        id: 'i-01',
        code: 'NECK-001',
        name: 'ရတနာလည်ဆွဲ',
        set_group: 'လည်ဆွဲတွဲ',
        pieces_count: 1,
        purchase_price: 500000,
        daily_rent_price: 30000,
        late_fee_per_day: 0,
        status: 'available',
      },
    ]

    const analytics = computeCrmAnalytics([mockCustomer], mockRentals, mockItems)

    expect(analytics.totalCustomers).toBe(1)
    expect(analytics.activeCustomersCount).toBe(1)
    expect(analytics.repeatCustomersCount).toBe(1)
    expect(analytics.repeatRentalRate).toBe(100)
    expect(analytics.averageRentalValue).toBe(125000) // (100k + 150k) / 2
    expect(analytics.topActiveCustomers.length).toBe(1)
    expect(analytics.topActiveCustomers[0].name).toBe('ဒေါ်အေးအေး')
  })
})

describe('Burmese Communication Templates Unit Tests', () => {
  const context = {
    customerName: 'ဒေါ်နီနီ',
    customerPhone: '09777888999',
    shopName: 'ထွေးထွေး ရတနာ အငှားဆိုင်',
    shopPhone: '၀၉-၂၅၀၉၀၂၂၈၀',
    shopAddress: 'ဟင်္သာတမြို့',
    itemNames: 'မင်္ဂလာရွှေဆွဲကြိုး နှင့် နားကပ်စုံ',
    pickupDate: '2026-12-01',
    returnDate: '2026-12-03',
    rentalFee: 80000,
    advancePaid: 30000,
    outstandingBalance: 50000,
    daysOverdue: 2,
    discountPercent: 10,
  }

  it('generates rental confirmation message correctly', () => {
    const msg = buildBurmeseMessage('rental_confirmation', context)
    expect(msg).toContain('မင်္ဂလာပါ ဒေါ်နီနီ ရှင့်')
    expect(msg).toContain('ထွေးထွေး ရတနာ အငှားဆိုင်')
    expect(msg).toContain('မင်္ဂလာရွှေဆွဲကြိုး နှင့် နားကပ်စုံ')
    expect(msg).toContain('80,000 ကျပ်')
    expect(msg).toContain('30,000 ကျပ်')
    expect(msg).toContain('50,000 ကျပ်')
  })

  it('generates upcoming return reminder message correctly', () => {
    const msg = buildBurmeseMessage('upcoming_return_reminder', context)
    expect(msg).toContain('ပြန်လည်အပ်နှံရမည့်ရက် ရောက်ရှိတော့မည် ဖြစ်ပါသဖြင့်')
    expect(msg).toContain('2026-12-03')
  })

  it('generates overdue return notification correctly', () => {
    const msg = buildBurmeseMessage('overdue_return_notification', context)
    expect(msg).toContain('ရက်ကျော်လွန်မှု အသိပေးချက်')
    expect(msg).toContain('(2) ရက် ကျော်လွန်နေပါပြီ')
    expect(msg).toContain('အမြန်ဆုံး လာရောက်အပ်နှံပေးပါရန်')
  })

  it('generates payment balance reminder correctly', () => {
    const msg = buildBurmeseMessage('payment_balance_reminder', context)
    expect(msg).toContain('ကျန်ရှိသော ငွေပမာဏမှာ စုစုပေါင်း (50,000) ကျပ်')
  })

  it('generates return completion message with VIP discount note', () => {
    const msg = buildBurmeseMessage('return_completion', context)
    expect(msg).toContain('စုံလင်ကောင်းမွန်စွာ ပြန်လည်လက်ခံရရှိပြီး ဖြစ်ပါသည်ရှင့်')
    expect(msg).toContain('10% လျှော့စျေး အခွင့်အရေး ရရှိပါမည်ရှင့်')
  })
})
