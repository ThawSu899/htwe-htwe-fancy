import { describe, it, expect } from 'vitest'
import {
  mapItemToCategory,
  calculatePricingSuggestion,
  classifyInventoryItem,
  computeInventoryIntelligence,
  generateInventoryIntelligenceCsv,
  generateCategoryPerformanceCsv,
  STANDARD_CATEGORIES,
  INVENTORY_CLASSIFICATIONS,
} from '@/lib/inventory/inventoryIntelligenceService'
import { Item, Rental } from '@/types/database'

describe('Inventory Intelligence & Pricing Optimization Tests', () => {
  const mockItems: Item[] = [
    {
      id: 'i-neck-01',
      code: 'NK-101',
      name: 'နန်းဆန်သော ရတနာချိတ် ရွှေရောင်လည်ဆွဲကြီး',
      set_group: 'လည်ဆွဲသီးသန့်',
      pieces_count: 1,
      purchase_price: 200000,
      daily_rent_price: 20000,
      late_fee_per_day: 0,
      status: 'available',
    },
    {
      id: 'i-ear-01',
      code: 'ER-201',
      name: 'နန်းတွင်းစတိုင် တွဲလဲ နားကပ်တစ်စုံ',
      set_group: 'နားကပ်သီးသန့်',
      pieces_count: 2,
      purchase_price: 100000,
      daily_rent_price: 10000,
      late_fee_per_day: 0,
      status: 'available',
    },
    {
      id: 'i-brac-01',
      code: 'BR-301',
      name: 'နဂါးပတ် စိန်စီ လက်ကောက်တစ်စုံ',
      set_group: 'လက်ကောက်သီးသန့်',
      pieces_count: 2,
      purchase_price: 150000,
      daily_rent_price: 15000,
      late_fee_per_day: 0,
      status: 'rented',
    },
    {
      id: 'i-ring-01',
      code: 'RN-401',
      name: 'ဧကရီ စိန်ဖူး လက်စွပ်',
      set_group: 'လက်စွပ်သီးသန့်',
      pieces_count: 1,
      purchase_price: 80000,
      daily_rent_price: 8000,
      late_fee_per_day: 0,
      status: 'available',
    },
    {
      id: 'i-damaged-01',
      code: 'DMG-999',
      name: 'ကျိုးပဲ့သွားသော ရိုးရာဆွဲသီး',
      set_group: 'ဆွဲသီး',
      pieces_count: 1,
      purchase_price: 50000,
      daily_rent_price: 5000,
      late_fee_per_day: 0,
      status: 'damaged',
    },
    {
      id: 'i-unrented-costly',
      code: 'CR-501',
      name: 'မဟာဒေဝီ သရဖူ ခေါင်းဆောင်း',
      set_group: 'ခေါင်းဆောင်းသီးသန့်',
      pieces_count: 1,
      purchase_price: 300000,
      daily_rent_price: 30000,
      late_fee_per_day: 0,
      status: 'available',
    },
  ]

  const mockRentals: Rental[] = [
    // 5 rentals for i-neck-01 (High Demand)
    ...Array.from({ length: 5 }).map((_, idx) => ({
      id: `r-neck-${idx}`,
      customer_id: 'c-01',
      pickup_date: `2026-03-0${idx + 1}`,
      return_date: `2026-03-0${idx + 3}`,
      rental_fee: 40000,
      advance_paid: 20000,
      deposit_amount: 0,
      status: 'returned' as const,
      rental_items: [
        {
          id: `ri-neck-${idx}`,
          rental_id: `r-neck-${idx}`,
          item_id: 'i-neck-01',
          pieces_out: 1,
          condition_out: 'good' as const,
          is_active: true,
        },
      ],
      payments: [
        {
          id: `p-neck-${idx}`,
          rental_id: `r-neck-${idx}`,
          type: 'advance' as const,
          amount: 40000,
          paid_at: `2026-03-0${idx + 1}T10:00:00Z`,
          payment_method: 'cash' as const,
        },
      ],
    })),
    // 2 rentals for i-ear-01 (Medium Demand)
    {
      id: 'r-ear-01',
      customer_id: 'c-02',
      pickup_date: '2026-02-10',
      return_date: '2026-02-12',
      rental_fee: 20000,
      advance_paid: 20000,
      deposit_amount: 0,
      status: 'returned' as const,
      rental_items: [
        {
          id: 'ri-ear-01',
          rental_id: 'r-ear-01',
          item_id: 'i-ear-01',
          pieces_out: 2,
          condition_out: 'good' as const,
          is_active: true,
        },
      ],
      payments: [
        {
          id: 'p-ear-01',
          rental_id: 'r-ear-01',
          type: 'advance' as const,
          amount: 20000,
          paid_at: '2026-02-10T10:00:00Z',
          payment_method: 'cash' as const,
        },
      ],
    },
    {
      id: 'r-ear-02',
      customer_id: 'c-02',
      pickup_date: '2026-02-20',
      return_date: '2026-02-22',
      rental_fee: 20000,
      advance_paid: 20000,
      deposit_amount: 0,
      status: 'returned' as const,
      rental_items: [
        {
          id: 'ri-ear-02',
          rental_id: 'r-ear-02',
          item_id: 'i-ear-01',
          pieces_out: 2,
          condition_out: 'good' as const,
          is_active: true,
        },
      ],
      payments: [
        {
          id: 'p-ear-02',
          rental_id: 'r-ear-02',
          type: 'advance' as const,
          amount: 20000,
          paid_at: '2026-02-20T10:00:00Z',
          payment_method: 'cash' as const,
        },
      ],
    },
    // 1 rental for i-brac-01 (Low Demand)
    {
      id: 'r-brac-01',
      customer_id: 'c-03',
      pickup_date: '2026-03-01',
      return_date: '2026-03-04',
      rental_fee: 45000,
      advance_paid: 45000,
      deposit_amount: 0,
      status: 'picked_up' as const,
      rental_items: [
        {
          id: 'ri-brac-01',
          rental_id: 'r-brac-01',
          item_id: 'i-brac-01',
          pieces_out: 2,
          condition_out: 'good' as const,
          is_active: true,
        },
      ],
      payments: [
        {
          id: 'p-brac-01',
          rental_id: 'r-brac-01',
          type: 'advance' as const,
          amount: 45000,
          paid_at: '2026-03-01T10:00:00Z',
          payment_method: 'cash' as const,
        },
      ],
    },
  ]

  it('correctly maps jewelry items into standard categories', () => {
    expect(mapItemToCategory(mockItems[0])).toBe('necklace')
    expect(mapItemToCategory(mockItems[1])).toBe('earrings')
    expect(mapItemToCategory(mockItems[2])).toBe('bracelet')
    expect(mapItemToCategory(mockItems[3])).toBe('ring')
    expect(mapItemToCategory(mockItems[4])).toBe('pendant')
    expect(mapItemToCategory(mockItems[5])).toBe('other')
  })

  it('calculates pricing suggestions accurately based on historical demand', () => {
    // 1. High demand item (20,000 MMK, 6 rentals) -> +5% to +15%
    const highDemand = calculatePricingSuggestion(20000, 6, 120000, 200000, false)
    expect(highDemand.actionRecommendation).toBe('increase')
    expect(highDemand.suggestedMinPrice).toBeGreaterThanOrEqual(20000)
    expect(highDemand.suggestedMaxPrice).toBeGreaterThanOrEqual(highDemand.suggestedMinPrice)

    // 2. Medium demand item (10,000 MMK, 3 rentals) -> maintain
    const medDemand = calculatePricingSuggestion(10000, 3, 30000, 100000, false)
    expect(medDemand.actionRecommendation).toBe('maintain')
    expect(medDemand.suggestedMinPrice).toBeLessThanOrEqual(10000)
    expect(medDemand.suggestedMaxPrice).toBeGreaterThanOrEqual(10000)

    // 3. Low demand item (15,000 MMK, 1 rental) -> discount
    const lowDemand = calculatePricingSuggestion(15000, 1, 15000, 150000, false)
    expect(lowDemand.actionRecommendation).toBe('discount')
    expect(lowDemand.suggestedMinPrice).toBeLessThan(15000)

    // 4. Never rented item (30,000 MMK, 0 rentals) -> bundle/trial discount
    const neverRented = calculatePricingSuggestion(30000, 0, 0, 300000, false)
    expect(neverRented.actionRecommendation).toBe('bundle')
    expect(neverRented.suggestedMaxPrice).toBeLessThan(30000)

    // 5. Damaged item -> 0 MMK
    const damaged = calculatePricingSuggestion(5000, 0, 0, 50000, true)
    expect(damaged.suggestedMinPrice).toBe(0)
    expect(damaged.suggestedMaxPrice).toBe(0)
  })

  it('classifies inventory items accurately', () => {
    // Damaged
    expect(classifyInventoryItem(mockItems[4], 0, 0, 50000).key).toBe('damaged')

    // High demand (5 rentals)
    expect(classifyInventoryItem(mockItems[0], 5, 200000, 200000).key).toBe('high_demand')

    // High revenue (collected >= 100,000)
    expect(classifyInventoryItem(mockItems[0], 3, 120000, 200000).key).toBe('high_revenue')

    // Medium demand (2 rentals)
    expect(classifyInventoryItem(mockItems[1], 2, 40000, 100000).key).toBe('medium_demand')

    // Low demand (1 rental)
    expect(classifyInventoryItem(mockItems[2], 1, 45000, 150000).key).toBe('low_demand')

    // Underperforming (cost > 100,000, 0 rentals)
    expect(classifyInventoryItem(mockItems[5], 0, 0, 300000).key).toBe('underperforming')
  })

  it('computes full inventory intelligence report correctly', () => {
    const report = computeInventoryIntelligence(mockItems, mockRentals)

    // Verify KPI aggregations
    expect(report.kpis.totalItemsCount).toBe(6)
    expect(report.kpis.permanentlyDamagedCount).toBe(1)
    expect(report.kpis.currentlyRentedCount).toBe(1) // i-brac-01 is picked_up
    expect(report.kpis.availableInventoryCount).toBe(4) // 6 - 1 damaged - 1 rented
    expect(report.kpis.totalInventoryCost).toBe(880000) // 200k+100k+150k+80k+50k+300k
    expect(report.kpis.totalDailyRentalValue).toBe(88000)
    expect(report.kpis.totalCollectedRevenue).toBe(285000) // (5 * 40k) + (2 * 20k) + 45k
    expect(report.kpis.neverRentedCount).toBe(3) // i-ring-01, i-damaged-01, i-unrented-costly

    // Verify most frequently rented item
    expect(report.kpis.mostFrequentlyRentedItem?.item.code).toBe('NK-101')
    expect(report.kpis.mostFrequentlyRentedItem?.rentalCount).toBe(5)

    // Verify category performance breakdown
    const neckCat = report.categoryPerformances.find((c) => c.category === 'necklace')
    expect(neckCat).toBeDefined()
    expect(neckCat?.totalRentalCount).toBe(5)
    expect(neckCat?.totalCollectedRevenue).toBe(200000)

    // Verify recommendations generation
    expect(report.recommendations.length).toBeGreaterThan(0)
    const expansionRec = report.recommendations.find((r) => r.type === 'inventory_expansion')
    expect(expansionRec).toBeDefined()
    expect(expansionRec?.title).toContain('လည်ဆွဲ')
  })

  it('generates UTF-8 BOM CSV exports for Excel compatibility', () => {
    const report = computeInventoryIntelligence(mockItems, mockRentals)
    const itemCsv = generateInventoryIntelligenceCsv(report.itemDetails)
    const catCsv = generateCategoryPerformanceCsv(report.categoryPerformances)

    // UTF-8 BOM check
    expect(itemCsv.startsWith('\uFEFF')).toBe(true)
    expect(catCsv.startsWith('\uFEFF')).toBe(true)

    expect(itemCsv).toContain('NK-101')
    expect(itemCsv).toContain('ER-201')
    expect(itemCsv).toContain('BR-301')

    expect(catCsv).toContain('လည်ဆွဲ / ဆွဲကြိုး')
    expect(catCsv).toContain('နားကပ် / နားဆွဲ')
  })

  it('neutralizes formula-injection prefixes in inventory CSV export', () => {
    const report = computeInventoryIntelligence(
      [{ ...mockItems[0], code: '=NK-999', name: '+Formula Name' }],
      []
    )
    const itemCsv = generateInventoryIntelligenceCsv(report.itemDetails)
    expect(itemCsv).toContain('"\'=NK-999"')
    expect(itemCsv).toContain('"\'+Formula Name"')
  })
})
