import { describe, it, expect } from 'vitest'
import {
  evaluatePromotion,
  computeCampaignStats,
  computeMarketingDashboardKPIs,
  generateMarketingCalendarEvents,
  generateCampaignPerformanceCsv,
  generatePromotionUsageCsv,
} from '@/lib/marketing/marketingService'
import { Campaign, Promotion, PromotionUsage, Rental, Customer } from '@/types/database'

describe('Marketing Intelligence & Promotion Engine Tests', () => {
  const mockCampaign: Campaign = {
    id: 'cmp-thingyan-01',
    name: 'မဟာသင်္ကြန် ရတနာ အထူးပရိုမိုးရှင်း',
    code: 'CMP-THINGYAN-2026',
    description: 'သင်္ကြန်ပွဲတော် အထူးအငှား အစီအစဉ်',
    start_date: '2026-04-01',
    end_date: '2026-04-20',
    budget: 100000,
    status: 'active',
    target_categories: ['necklace', 'earrings'],
    target_segments: ['vip', 'regular'],
    objectives: 'သင်္ကြန်ကာလ အငှားတိုးမြှင့်ရန်',
    inquiries_count: 15,
    created_at: '2026-03-20T10:00:00Z',
    updated_at: '2026-03-20T10:00:00Z',
  }

  const percentagePromo: Promotion = {
    id: 'prm-thingyan-10',
    campaign_id: 'cmp-thingyan-01',
    code: 'THINGYAN10',
    title: 'သင်္ကြန် ၁၀% လျှော့စျေး',
    discount_type: 'percentage',
    discount_value: 10,
    min_rental_fee: 50000,
    start_date: '2026-04-01',
    end_date: '2026-04-20',
    target_categories: ['necklace'],
    target_segments: ['vip', 'regular'],
    max_uses: 50,
    used_count: 5,
    allow_stacking: false,
    is_active: true,
    created_at: '2026-03-20T10:00:00Z',
    updated_at: '2026-03-20T10:00:00Z',
  }

  const fixedAmountPromo: Promotion = {
    id: 'prm-fixed-20k',
    campaign_id: 'cmp-thingyan-01',
    code: 'WEDDING20K',
    title: 'မင်္ဂလာဆောင် ၂၀,၀၀၀ ကျပ် လျှော့စျေး',
    discount_type: 'fixed_amount',
    discount_value: 20000,
    min_rental_fee: 100000,
    start_date: '2026-04-01',
    end_date: '2026-04-20',
    max_uses: 20,
    used_count: 2,
    allow_stacking: false,
    is_active: true,
    created_at: '2026-03-20T10:00:00Z',
    updated_at: '2026-03-20T10:00:00Z',
  }

  describe('Promotion Evaluation & Validation Rules', () => {
    it('applies percentage discount accurately and computes final fee', () => {
      const result = evaluatePromotion(percentagePromo, {
        rentalFee: 80000,
        customerSegment: 'vip',
        currentDate: '2026-04-10',
      })

      expect(result.isValid).toBe(true)
      expect(result.discountAmount).toBe(8000) // 10% of 80,000
      expect(result.finalFee).toBe(72000) // 80,000 - 8,000
    })

    it('applies fixed amount discount accurately', () => {
      const result = evaluatePromotion(fixedAmountPromo, {
        rentalFee: 150000,
        currentDate: '2026-04-10',
      })

      expect(result.isValid).toBe(true)
      expect(result.discountAmount).toBe(20000)
      expect(result.finalFee).toBe(130000)
    })

    it('rejects expired promotions', () => {
      const result = evaluatePromotion(percentagePromo, {
        rentalFee: 80000,
        currentDate: '2026-04-25', // Past 2026-04-20
      })

      expect(result.isValid).toBe(false)
      expect(result.errorMessage).toContain('သက်တမ်းကုန်ဆုံး')
      expect(result.discountAmount).toBe(0)
      expect(result.finalFee).toBe(80000)
    })

    it('rejects promotions not yet started', () => {
      const result = evaluatePromotion(percentagePromo, {
        rentalFee: 80000,
        currentDate: '2026-03-25', // Before 2026-04-01
      })

      expect(result.isValid).toBe(false)
      expect(result.errorMessage).toContain('စတင်အသက်ဝင်ပါမည်')
    })

    it('rejects rental fee below minimum threshold', () => {
      const result = evaluatePromotion(percentagePromo, {
        rentalFee: 30000, // Below 50,000 min
        currentDate: '2026-04-10',
      })

      expect(result.isValid).toBe(false)
      expect(result.errorMessage).toContain('အနည်းဆုံး ငှားရမ်းခ')
    })

    it('prevents unintended discount stacking', () => {
      const result = evaluatePromotion(percentagePromo, {
        rentalFee: 80000,
        currentDate: '2026-04-10',
        existingPromoCodeApplied: 'EARLYBIRD',
      })

      expect(result.isValid).toBe(false)
      expect(result.errorMessage).toContain('ထပ်ဆင့်အသုံးပြုခွင့် မရှိပါ')
    })

    it('enforces customer segment restrictions', () => {
      const result = evaluatePromotion(percentagePromo, {
        rentalFee: 80000,
        customerSegment: 'inactive', // Only vip, regular allowed
        currentDate: '2026-04-10',
      })

      expect(result.isValid).toBe(false)
      expect(result.errorMessage).toContain('သတ်မှတ်ဖောက်သည်အဆင့်များ')
    })

    it('rejects inactive promotions', () => {
      const inactivePromo = { ...percentagePromo, is_active: false }
      const result = evaluatePromotion(inactivePromo, {
        rentalFee: 80000,
        currentDate: '2026-04-10',
      })

      expect(result.isValid).toBe(false)
      expect(result.errorMessage).toContain('ရပ်ဆိုင်းထားပါသည်')
    })
  })

  describe('Campaign Attribution & Performance Calculations', () => {
    const mockCustomers: Customer[] = [
      {
        id: 'cust-new-01',
        name: 'မသီတာ',
        phone: '09111222333',
        flagged: false,
      },
      {
        id: 'cust-ret-02',
        name: 'ဒေါ်လှလှ',
        phone: '09444555666',
        flagged: false,
      },
    ]

    const mockRentals: Rental[] = [
      {
        id: 'r-promo-01',
        customer_id: 'cust-new-01',
        pickup_date: '2026-04-05',
        return_date: '2026-04-07',
        rental_fee: 72000,
        advance_paid: 72000,
        deposit_amount: 0,
        status: 'returned',
        payments: [
          {
            id: 'pay-01',
            rental_id: 'r-promo-01',
            type: 'advance',
            amount: 72000,
            paid_at: '2026-04-05T09:00:00Z',
            payment_method: 'cash',
          },
        ],
      },
      {
        id: 'r-promo-02',
        customer_id: 'cust-ret-02',
        pickup_date: '2026-04-10',
        return_date: '2026-04-12',
        rental_fee: 130000,
        advance_paid: 130000,
        deposit_amount: 0,
        status: 'returned',
        payments: [
          {
            id: 'pay-02',
            rental_id: 'r-promo-02',
            type: 'advance',
            amount: 130000,
            paid_at: '2026-04-10T09:00:00Z',
            payment_method: 'cash',
          },
        ],
      },
      // Previous rental for cust-ret-02 to make them returning
      {
        id: 'r-past-00',
        customer_id: 'cust-ret-02',
        pickup_date: '2026-01-01',
        return_date: '2026-01-03',
        rental_fee: 50000,
        advance_paid: 50000,
        deposit_amount: 0,
        status: 'returned',
      },
    ]

    const mockUsages: PromotionUsage[] = [
      {
        id: 'use-01',
        promotion_id: percentagePromo.id,
        campaign_id: mockCampaign.id,
        rental_id: 'r-promo-01',
        customer_id: 'cust-new-01',
        original_fee: 80000,
        discount_amount: 8000,
        final_fee: 72000,
        applied_at: '2026-04-05T09:00:00Z',
      },
      {
        id: 'use-02',
        promotion_id: fixedAmountPromo.id,
        campaign_id: mockCampaign.id,
        rental_id: 'r-promo-02',
        customer_id: 'cust-ret-02',
        original_fee: 150000,
        discount_amount: 20000,
        final_fee: 130000,
        applied_at: '2026-04-10T09:00:00Z',
      },
    ]

    it('computes campaign stats from actual payment records', () => {
      const stats = computeCampaignStats(
        mockCampaign,
        [percentagePromo, fixedAmountPromo],
        mockUsages,
        mockRentals,
        mockCustomers
      )

      expect(stats.conversionCount).toBe(2)
      expect(stats.attributedRevenue).toBe(202000) // 72,000 + 130,000
      expect(stats.totalDiscountGiven).toBe(28000) // 8,000 + 20,000
      expect(stats.newCustomersCount).toBe(1)
      expect(stats.returningCustomersCount).toBe(1)
      expect(stats.budget).toBe(100000)
      expect(stats.netRevenue).toBe(174000) // 202,000 - 28,000
      expect(stats.roiPercent).toBe(74) // ((202k - 100k - 28k) / 100k) * 100
    })

    it('computes marketing dashboard overview KPIs correctly', () => {
      const kpis = computeMarketingDashboardKPIs(
        [mockCampaign],
        [percentagePromo, fixedAmountPromo],
        mockUsages,
        mockRentals,
        mockCustomers,
        '2026-04-10'
      )

      expect(kpis.totalCampaigns).toBe(1)
      expect(kpis.activePromotionsCount).toBe(2)
      expect(kpis.totalConversions).toBe(2)
      expect(kpis.totalAttributedRevenue).toBe(202000)
      expect(kpis.totalDiscountGiven).toBe(28000)
      expect(kpis.newCustomersAcquired).toBe(1)
      expect(kpis.returningCustomersAttributed).toBe(1)
      expect(kpis.bestPerformingCampaign).not.toBeNull()
      expect(kpis.bestPerformingCampaign?.campaign.code).toBe('CMP-THINGYAN-2026')
    })
  })

  describe('Marketing Calendar & CSV Export Tests', () => {
    it('generates chronological marketing calendar events', () => {
      const events = generateMarketingCalendarEvents(
        [mockCampaign],
        [percentagePromo],
        [],
        '2026-04-10'
      )

      expect(events.length).toBe(2) // 1 campaign, 1 promo
      expect(events[0].startDate).toBe('2026-04-01')
      expect(events[0].status).toBe('active')
    })

    it('exports campaign performance CSV with UTF-8 BOM', () => {
      const stats = [
        computeCampaignStats(
          mockCampaign,
          [percentagePromo],
          [],
          [],
          []
        ),
      ]
      const csv = generateCampaignPerformanceCsv(stats)

      expect(csv.startsWith('\uFEFF')).toBe(true)
      expect(csv).toContain('CMP-THINGYAN-2026')
      expect(csv).toContain('မဟာသင်္ကြန်')
    })

    it('exports promotion usage CSV with UTF-8 BOM', () => {
      const usage: PromotionUsage = {
        id: 'u-test',
        promotion_id: 'prm-thingyan-10',
        original_fee: 100000,
        discount_amount: 10000,
        final_fee: 90000,
        applied_at: '2026-04-10T12:00:00Z',
      }
      const csv = generatePromotionUsageCsv([usage])

      expect(csv.startsWith('\uFEFF')).toBe(true)
      expect(csv).toContain('100000')
      expect(csv).toContain('10000')
      expect(csv).toContain('90000')
    })

    it('neutralizes formula-injection prefixes in promotion usage CSV export', () => {
      const usage: PromotionUsage = {
        id: 'u-formula',
        promotion_id: 'prm-1',
        original_fee: 50000,
        discount_amount: 5000,
        final_fee: 45000,
        applied_at: '2026-04-10T12:00:00Z',
        customer: { name: '=SUM(A1:A2)' } as PromotionUsage['customer'],
      }
      const csv = generatePromotionUsageCsv([usage])
      expect(csv).toContain('"\'=SUM(A1:A2)"')
    })
  })
})
