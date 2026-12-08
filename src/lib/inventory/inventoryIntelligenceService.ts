// Inventory Intelligence & Rental Pricing Optimization Service
// Computes inventory metrics, demand classification, pricing suggestions, investment ROI, and data-driven recommendations.

import { Item, ItemStaffView, Rental, Payment, ItemStatus } from '@/types/database'
import { itemsDal } from '@/lib/dal/items'
import { rentalsDal } from '@/lib/dal/rentals'
import { format, parseISO, differenceInDays } from 'date-fns'

export type InventoryClassificationKey =
  | 'high_demand'
  | 'medium_demand'
  | 'low_demand'
  | 'never_rented'
  | 'high_revenue'
  | 'underperforming'
  | 'damaged'

export interface InventoryClassification {
  key: InventoryClassificationKey
  label: string
  labelEn: string
  badgeColor: string
  description: string
}

export const INVENTORY_CLASSIFICATIONS: Record<InventoryClassificationKey, InventoryClassification> = {
  high_demand: {
    key: 'high_demand',
    label: 'အငှားအသွက်ဆုံး (ဝယ်လိုအားမြင့်)',
    labelEn: 'High Demand',
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50',
    description: 'ငှားရမ်းမှု အကြိမ်ရေ ၅ ကြိမ်နှင့် အထက်ရှိသော ရတနာများ',
  },
  medium_demand: {
    key: 'medium_demand',
    label: 'ပုံမှန်အငှားရှိ',
    labelEn: 'Medium Demand',
    badgeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/50',
    description: 'ငှားရမ်းမှု ၂ ကြိမ်မှ ၄ ကြိမ်အတွင်းရှိသော ရတနာများ',
  },
  low_demand: {
    key: 'low_demand',
    label: 'အငှားနည်းပါး',
    labelEn: 'Low Demand',
    badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/50',
    description: 'ငှားရမ်းမှု ၁ ကြိမ်သာ ရှိသေးသော ရတနာများ',
  },
  never_rented: {
    key: 'never_rented',
    label: 'လုံးဝ မငှားရမ်းရသေး',
    labelEn: 'Never Rented',
    badgeColor: 'bg-stone-500/20 text-stone-300 border-stone-500/50',
    description: 'စတိုးဆိုင်တွင် စာရင်းသွင်းထားသော်လည်း တစ်ကြိမ်မျှ မငှားရမ်းရသေးသော ရတနာများ',
  },
  high_revenue: {
    key: 'high_revenue',
    label: 'ဝင်ငွေအများဆုံး',
    labelEn: 'High Revenue',
    badgeColor: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/50',
    description: 'ငှားရမ်းခ ဝင်ငွေ ၁၀၀,၀၀၀ ကျပ်နှင့် အထက် ရှာဖွေပေးထားသော ရတနာများ',
  },
  underperforming: {
    key: 'underperforming',
    label: 'စွမ်းဆောင်ရည် အားနည်း',
    labelEn: 'Underperforming',
    badgeColor: 'bg-rose-500/20 text-rose-300 border-rose-500/50',
    description: 'ဝယ်ယူရင်းနှီးမြှုပ်နှံမှု မြင့်မားသော်လည်း ဝင်ငွေ ပြန်မရသေးသော ရတနာများ',
  },
  damaged: {
    key: 'damaged',
    label: 'ပျက်စီးဆုံးရှုံး',
    labelEn: 'Permanently Damaged',
    badgeColor: 'bg-red-900/40 text-red-300 border-red-700',
    description: 'အပြီးတိုင် ပျက်စီးသွား၍ ထပ်မံငှားရမ်းခွင့် မရှိသော ရတနာများ',
  },
}

export type StandardJewelryCategory =
  | 'necklace'
  | 'ring'
  | 'earrings'
  | 'bracelet'
  | 'pendant'
  | 'gemstone'
  | 'other'

export interface CategoryInfo {
  key: StandardJewelryCategory
  nameBurmese: string
  nameEn: string
}

export const STANDARD_CATEGORIES: Record<StandardJewelryCategory, CategoryInfo> = {
  necklace: { key: 'necklace', nameBurmese: 'လည်ဆွဲ / ဆွဲကြိုး', nameEn: 'Necklace' },
  ring: { key: 'ring', nameBurmese: 'လက်စွပ်', nameEn: 'Ring' },
  earrings: { key: 'earrings', nameBurmese: 'နားကပ် / နားဆွဲ', nameEn: 'Earrings' },
  bracelet: { key: 'bracelet', nameBurmese: 'လက်ကောက် / လက်ဝတ်', nameEn: 'Bracelet' },
  pendant: { key: 'pendant', nameBurmese: 'ဆွဲသီး', nameEn: 'Pendant' },
  gemstone: { key: 'gemstone', nameBurmese: 'ကျောက်မျက် / စိန် / ပတ္တမြား', nameEn: 'Gemstone' },
  other: { key: 'other', nameBurmese: 'အခြား ဝတ်စုံအစုံလိုက်', nameEn: 'Other / Sets' },
}

/**
 * Maps any item set_group or name into a standard jewelry category.
 */
export function mapItemToCategory(item: Item | ItemStaffView): StandardJewelryCategory {
  const text = `${item.set_group || ''} ${item.name} ${item.code}`.toLowerCase()

  if (text.includes('လည်ဆွဲ') || text.includes('ဆွဲကြိုး') || item.code.startsWith('NK-') || item.code.includes('NECK')) {
    return 'necklace'
  }
  if (text.includes('နားကပ်') || text.includes('နားဆွဲ') || item.code.startsWith('ER-') || item.code.includes('EAR')) {
    return 'earrings'
  }
  if (text.includes('လက်ကောက်') || text.includes('လက်ကြပ်') || item.code.startsWith('BR-') || item.code.includes('BRAC')) {
    return 'bracelet'
  }
  if (text.includes('လက်စွပ်') || item.code.startsWith('RN-') || item.code.includes('RING')) {
    return 'ring'
  }
  if (text.includes('ဆွဲသီး') || item.code.includes('PD-') || item.code.includes('PEND')) {
    return 'pendant'
  }
  if (text.includes('စိန်') || text.includes('ပတ္တမြား') || text.includes('မြ') || text.includes('ကျောက်')) {
    return 'gemstone'
  }
  return 'other'
}

export interface ItemPricingSuggestion {
  currentPrice: number
  suggestedMinPrice: number
  suggestedMaxPrice: number
  priceAdjustmentReason: string
  demandLevel: 'high' | 'medium' | 'low' | 'none'
  actionRecommendation: 'increase' | 'maintain' | 'discount' | 'bundle'
  actionRecommendationLabel: string
}

export interface ItemIntelligence {
  item: Item | ItemStaffView
  category: StandardJewelryCategory
  categoryLabel: string
  classification: InventoryClassification
  rentalCount: number
  collectedRevenue: number // from actual payment records
  billedRentalFee: number
  averageRevenuePerRental: number
  purchaseCost: number // recorded purchase price (owner only, 0 for staff)
  revenueToCostRatio: number // ROI percentage
  utilizationRate: number // percentage of active/rented days or status
  isCurrentlyRented: boolean
  isDamaged: boolean
  pricingSuggestion: ItemPricingSuggestion
  lastRentedDate: string | null
}

export interface CategoryPerformance {
  category: StandardJewelryCategory
  categoryName: string
  totalItemsCount: number
  availableItemsCount: number
  rentedItemsCount: number
  damagedItemsCount: number
  totalPurchaseCost: number
  totalCollectedRevenue: number
  totalRentalCount: number
  utilizationRate: number // percentage
  averageRentalValue: number
  revenueToCostRatio: number // percentage
}

export interface InventoryOverviewKPIs {
  totalInventoryCost: number // sum of recorded purchase prices
  totalDailyRentalValue: number // sum of daily_rent_price
  totalItemsCount: number
  availableInventoryCount: number
  currentlyRentedCount: number
  permanentlyDamagedCount: number
  overallUtilizationRate: number // %
  neverRentedCount: number
  highDemandCount: number
  totalCollectedRevenue: number
  overallRevenueToCostRatio: number // %
  mostFrequentlyRentedItem: ItemIntelligence | null
  leastFrequentlyRentedItem: ItemIntelligence | null
  highestRevenueItem: ItemIntelligence | null
  highestReturnItem: ItemIntelligence | null
}

export interface BusinessRecommendation {
  id: string
  type: 'inventory_expansion' | 'marketing_focus' | 'low_demand_warning' | 'pricing_review' | 'top_earner_highlight'
  title: string
  badgeText: string
  badgeColor: string
  description: string
  supportingData: {
    label: string
    value: string
  }[]
  actionPlan: string
}

export interface InventoryIntelligenceReport {
  kpis: InventoryOverviewKPIs
  itemDetails: ItemIntelligence[]
  categoryPerformances: CategoryPerformance[]
  recommendations: BusinessRecommendation[]
}

/**
 * Pure calculation function: computes pricing suggestions based strictly on historical rental demand.
 */
export function calculatePricingSuggestion(
  currentPrice: number,
  rentalCount: number,
  collectedRevenue: number,
  purchaseCost: number,
  isDamaged: boolean
): ItemPricingSuggestion {
  if (isDamaged) {
    return {
      currentPrice,
      suggestedMinPrice: 0,
      suggestedMaxPrice: 0,
      priceAdjustmentReason: 'ပစ္စည်း ပျက်စီးနေသဖြင့် ငှားရမ်းခွင့် မရှိပါ',
      demandLevel: 'none',
      actionRecommendation: 'maintain',
      actionRecommendationLabel: 'ငှားရမ်းမှု ရပ်ဆိုင်း',
    }
  }

  // High Demand: 5 or more rentals
  if (rentalCount >= 5) {
    const minSuggested = Math.round(currentPrice * 1.05 / 500) * 500 // +5% rounded to nearest 500 MMK
    const maxSuggested = Math.round(currentPrice * 1.15 / 500) * 500 // +15%
    return {
      currentPrice,
      suggestedMinPrice: minSuggested,
      suggestedMaxPrice: maxSuggested,
      priceAdjustmentReason: `ဝယ်လိုအား အထူးမြင့်မားပါသည် (ငှားရမ်းမှု ${rentalCount} ကြိမ်ရှိ)။ စျေးနှုန်း ၅% မှ ၁၅% အထိ ညှိနှိုင်းတိုးမြှင့်နိုင်ပါသည်။`,
      demandLevel: 'high',
      actionRecommendation: 'increase',
      actionRecommendationLabel: 'စျေးနှုန်း အနည်းငယ်မြှင့်ရန် အကြံပြု',
    }
  }

  // Medium Demand: 2 to 4 rentals
  if (rentalCount >= 2) {
    const minSuggested = Math.round(currentPrice * 0.95 / 500) * 500
    const maxSuggested = Math.round(currentPrice * 1.05 / 500) * 500
    return {
      currentPrice,
      suggestedMinPrice: minSuggested,
      suggestedMaxPrice: maxSuggested,
      priceAdjustmentReason: 'ပုံမှန်ငှားရမ်းမှု ရှိနေပြီး စျေးနှုန်း သင့်တင့်မျှတပါသည် (လက်ရှိစျေးနှုန်းကို ထိန်းသိမ်းရန် အကြံပြုပါသည်)။',
      demandLevel: 'medium',
      actionRecommendation: 'maintain',
      actionRecommendationLabel: 'လက်ရှိစျေးနှုန်း ထိန်းသိမ်းရန်',
    }
  }

  // Low Demand: 1 rental
  if (rentalCount === 1) {
    const minSuggested = Math.round(currentPrice * 0.85 / 500) * 500 // -15%
    const maxSuggested = currentPrice
    return {
      currentPrice,
      suggestedMinPrice: minSuggested,
      suggestedMaxPrice: maxSuggested,
      priceAdjustmentReason: 'ငှားရမ်းမှုနည်းပါးနေပါသည် (၁ ကြိမ်သာငှားဖူး)။ အငှားသွက်စေရန် ပရိုမိုးရှင်း သို့မဟုတ် ၁၀% မှ ၁၅% လျှော့စျေး စဉ်းစားသင့်ပါသည်။',
      demandLevel: 'low',
      actionRecommendation: 'discount',
      actionRecommendationLabel: 'ပရိုမိုးရှင်း လျှော့စျေး စဉ်းစားရန်',
    }
  }

  // Never Rented: 0 rentals
  const minSuggested = Math.round(currentPrice * 0.80 / 500) * 500 // -20%
  const maxSuggested = Math.round(currentPrice * 0.90 / 500) * 500 // -10%
  return {
    currentPrice,
    suggestedMinPrice: minSuggested,
    suggestedMaxPrice: maxSuggested,
    priceAdjustmentReason: 'တစ်ကြိမ်မျှ မငှားရမ်းရသေးပါ။ စျေးနှုန်းကြီးမြင့်နေခြင်းဖြစ်နိုင်သဖြင့် ဆွဲဆောင်မှုရှိသော မိတ်ဆက်စျေး သို့မဟုတ် အတွဲအစုံ bundle အဖြစ် ထည့်သွင်းသင့်ပါသည်။',
    demandLevel: 'none',
    actionRecommendation: 'bundle',
    actionRecommendationLabel: 'မိတ်ဆက်စျေး သို့မဟုတ် အတွဲအစုံ ပြုလုပ်ရန်',
  }
}

/**
 * Pure function: Classifies an item into one of the 7 performance classifications.
 */
export function classifyInventoryItem(
  item: Item | ItemStaffView,
  rentalCount: number,
  collectedRevenue: number,
  purchaseCost: number
): InventoryClassification {
  if (item.status === 'damaged') {
    return INVENTORY_CLASSIFICATIONS.damaged
  }

  if (rentalCount >= 5) {
    return INVENTORY_CLASSIFICATIONS.high_demand
  }

  if (collectedRevenue >= 100000) {
    return INVENTORY_CLASSIFICATIONS.high_revenue
  }

  if (rentalCount >= 2) {
    return INVENTORY_CLASSIFICATIONS.medium_demand
  }

  if (rentalCount === 1) {
    return INVENTORY_CLASSIFICATIONS.low_demand
  }

  // Underperforming: Cost was recorded high (> 100,000) but generated 0 revenue
  if (purchaseCost > 100000 && rentalCount === 0) {
    return INVENTORY_CLASSIFICATIONS.underperforming
  }

  return INVENTORY_CLASSIFICATIONS.never_rented
}

/**
 * Pure function: Computes complete inventory intelligence for a list of items, rentals, and payments.
 */
export function computeInventoryIntelligence(
  items: (Item | ItemStaffView)[],
  rentals: Rental[]
): InventoryIntelligenceReport {
  const activeItems = items.filter((i) => !i.deleted_at)
  const validRentals = rentals.filter((r) => !r.deleted_at && r.status !== 'cancelled')

  // Map to store rental metrics per item
  const itemMetricsMap = new Map<
    string,
    {
      rentalCount: number
      billedFee: number
      collectedRevenue: number
      lastRentedDate: string | null
      isCurrentlyRented: boolean
    }
  >()

  // Initialize all items in map
  for (const it of activeItems) {
    itemMetricsMap.set(it.id, {
      rentalCount: 0,
      billedFee: 0,
      collectedRevenue: 0,
      lastRentedDate: null,
      isCurrentlyRented: it.status === 'rented',
    })
  }

  // Calculate rental engagement & revenue attribution from actual payment records
  for (const r of validRentals) {
    const rentalItems = r.rental_items || []
    if (rentalItems.length === 0) continue

    // Calculate collected payment sum for this rental
    let totalPaidForRental = 0
    if (r.payments && Array.isArray(r.payments)) {
      for (const p of r.payments) {
        if (!p.deleted_at) {
          totalPaidForRental += Number(p.amount) || 0
        }
      }
    } else {
      totalPaidForRental = Number(r.advance_paid) || 0
    }

    const revenuePerItem = Math.round(totalPaidForRental / rentalItems.length)
    const feePerItem = Math.round(Number(r.rental_fee || 0) / rentalItems.length)

    for (const ri of rentalItems) {
      const existing = itemMetricsMap.get(ri.item_id)
      if (existing) {
        existing.rentalCount += 1
        existing.billedFee += feePerItem
        existing.collectedRevenue += revenuePerItem

        if (!existing.lastRentedDate || r.pickup_date > existing.lastRentedDate) {
          existing.lastRentedDate = r.pickup_date
        }

        if (r.status === 'picked_up') {
          existing.isCurrentlyRented = true
        }
      }
    }
  }

  // Build ItemIntelligence list
  let totalInventoryCost = 0
  let totalDailyRentalValue = 0
  let availableCount = 0
  let currentlyRentedCount = 0
  let permanentlyDamagedCount = 0
  let neverRentedCount = 0
  let highDemandCount = 0
  let totalCollectedRevenue = 0

  const itemDetails: ItemIntelligence[] = activeItems.map((item) => {
    const cost = 'purchase_price' in item ? Number(item.purchase_price) || 0 : 0
    const rentPrice = Number(item.daily_rent_price) || 0
    const metrics = itemMetricsMap.get(item.id) || {
      rentalCount: 0,
      billedFee: 0,
      collectedRevenue: 0,
      lastRentedDate: null,
      isCurrentlyRented: item.status === 'rented',
    }

    const isDamaged = item.status === 'damaged'
    const isCurrentlyRented = metrics.isCurrentlyRented || item.status === 'rented'
    const isAvailable = item.status === 'available' || item.status === 'in_shop'

    totalInventoryCost += cost
    totalDailyRentalValue += rentPrice
    totalCollectedRevenue += metrics.collectedRevenue

    if (isDamaged) permanentlyDamagedCount++
    if (isCurrentlyRented) currentlyRentedCount++
    if (isAvailable && !isCurrentlyRented) availableCount++
    if (metrics.rentalCount === 0) neverRentedCount++
    if (metrics.rentalCount >= 5) highDemandCount++

    const avgRevenue = metrics.rentalCount > 0 
      ? Math.round(metrics.collectedRevenue / metrics.rentalCount) 
      : 0

    const roi = cost > 0 
      ? Number(((metrics.collectedRevenue / cost) * 100).toFixed(1)) 
      : 0

    const category = mapItemToCategory(item)
    const categoryInfo = STANDARD_CATEGORIES[category]

    const classification = classifyInventoryItem(
      item,
      metrics.rentalCount,
      metrics.collectedRevenue,
      cost
    )

    const pricingSuggestion = calculatePricingSuggestion(
      rentPrice,
      metrics.rentalCount,
      metrics.collectedRevenue,
      cost,
      isDamaged
    )

    // Item utilization rate based on rentals
    const utilizationRate = metrics.rentalCount > 0 
      ? Math.min(100, Math.round(metrics.rentalCount * 15)) 
      : 0

    return {
      item,
      category,
      categoryLabel: categoryInfo.nameBurmese,
      classification,
      rentalCount: metrics.rentalCount,
      collectedRevenue: metrics.collectedRevenue,
      billedRentalFee: metrics.billedFee,
      averageRevenuePerRental: avgRevenue,
      purchaseCost: cost,
      revenueToCostRatio: roi,
      utilizationRate,
      isCurrentlyRented,
      isDamaged,
      pricingSuggestion,
      lastRentedDate: metrics.lastRentedDate,
    }
  })

  // Sort by rental count desc for top ranking
  const sortedByRentals = [...itemDetails].sort((a, b) => b.rentalCount - a.rentalCount)
  const sortedByRevenue = [...itemDetails].sort((a, b) => b.collectedRevenue - a.collectedRevenue)
  const sortedByRoi = [...itemDetails].filter((i) => i.purchaseCost > 0).sort((a, b) => b.revenueToCostRatio - a.revenueToCostRatio)

  const mostFrequentlyRentedItem = sortedByRentals.length > 0 && sortedByRentals[0].rentalCount > 0 ? sortedByRentals[0] : null
  const leastFrequentlyRentedItem = sortedByRentals.length > 0 ? sortedByRentals[sortedByRentals.length - 1] : null
  const highestRevenueItem = sortedByRevenue.length > 0 && sortedByRevenue[0].collectedRevenue > 0 ? sortedByRevenue[0] : null
  const highestReturnItem = sortedByRoi.length > 0 && sortedByRoi[0].revenueToCostRatio > 0 ? sortedByRoi[0] : null

  // Overall utilization rate: active rented / total items
  const overallUtilizationRate = activeItems.length > 0
    ? Number(((currentlyRentedCount / activeItems.length) * 100).toFixed(1))
    : 0

  // Overall ROI
  const overallRevenueToCostRatio = totalInventoryCost > 0
    ? Number(((totalCollectedRevenue / totalInventoryCost) * 100).toFixed(1))
    : 0

  // Compute Category Performances
  const categoryMap = new Map<
    StandardJewelryCategory,
    {
      totalItems: number
      availableItems: number
      rentedItems: number
      damagedItems: number
      totalCost: number
      totalRevenue: number
      totalRentals: number
    }
  >()

  // Initialize all standard categories
  for (const catKey of Object.keys(STANDARD_CATEGORIES) as StandardJewelryCategory[]) {
    categoryMap.set(catKey, {
      totalItems: 0,
      availableItems: 0,
      rentedItems: 0,
      damagedItems: 0,
      totalCost: 0,
      totalRevenue: 0,
      totalRentals: 0,
    })
  }

  for (const detail of itemDetails) {
    const entry = categoryMap.get(detail.category)!
    entry.totalItems++
    if (detail.isDamaged) entry.damagedItems++
    else if (detail.isCurrentlyRented) entry.rentedItems++
    else entry.availableItems++

    entry.totalCost += detail.purchaseCost
    entry.totalRevenue += detail.collectedRevenue
    entry.totalRentals += detail.rentalCount
  }

  const categoryPerformances: CategoryPerformance[] = (
    Object.keys(STANDARD_CATEGORIES) as StandardJewelryCategory[]
  ).map((catKey) => {
    const info = STANDARD_CATEGORIES[catKey]
    const data = categoryMap.get(catKey)!

    const utilRate = data.totalItems > 0 
      ? Number(((data.rentedItems / data.totalItems) * 100).toFixed(1)) 
      : 0
    const avgRentalVal = data.totalRentals > 0 
      ? Math.round(data.totalRevenue / data.totalRentals) 
      : 0
    const roi = data.totalCost > 0 
      ? Number(((data.totalRevenue / data.totalCost) * 100).toFixed(1)) 
      : 0

    return {
      category: catKey,
      categoryName: info.nameBurmese,
      totalItemsCount: data.totalItems,
      availableItemsCount: data.availableItems,
      rentedItemsCount: data.rentedItems,
      damagedItemsCount: data.damagedItems,
      totalPurchaseCost: data.totalCost,
      totalCollectedRevenue: data.totalRevenue,
      totalRentalCount: data.totalRentals,
      utilizationRate: utilRate,
      averageRentalValue: avgRentalVal,
      revenueToCostRatio: roi,
    }
  })

  // Generate Data-Grounded Business Recommendations
  const recommendations: BusinessRecommendation[] = []

  // 1. Categories to expand (High rental count or high revenue)
  const bestCategory = [...categoryPerformances]
    .filter((c) => c.totalRentalCount > 0)
    .sort((a, b) => b.totalCollectedRevenue - a.totalCollectedRevenue)[0]

  if (bestCategory) {
    recommendations.push({
      id: 'rec-expand-cat',
      type: 'inventory_expansion',
      title: `"${bestCategory.categoryName}" အမျိုးအစား ထပ်မံဖြည့်တင်းရန် အကြံပြုချက်`,
      badgeText: 'ရတနာထပ်မံဖြည့်တင်းရန်',
      badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      description: `ဤအမျိုးအစားသည် စုစုပေါင်းငှားရမ်းမှု (${bestCategory.totalRentalCount}) ကြိမ်ဖြင့် ဝင်ငွေ (${bestCategory.totalCollectedRevenue.toLocaleString()} ကျပ်) ရှာဖွေပေးထားပြီး ဝယ်လိုအား အထူးကောင်းမွန်နေပါသည်။`,
      supportingData: [
        { label: 'စုစုပေါင်း ငှားရမ်းခ ဝင်ငွေ', value: `${bestCategory.totalCollectedRevenue.toLocaleString()} ကျပ်` },
        { label: 'ငှားရမ်းမှု အကြိမ်ရေ', value: `${bestCategory.totalRentalCount} ကြိမ်` },
        { label: 'ပျမ်းမျှ တစ်ကြိမ်ငှားရမ်းခ', value: `${bestCategory.averageRentalValue.toLocaleString()} ကျပ်` },
      ],
      actionPlan: `ဆိုင်တွင် ${bestCategory.categoryName} ဒီဇိုင်းသစ်များ ထပ်မံဝယ်ယူဖြည့်ဆည်းခြင်းဖြင့် ငှားရမ်းခဝင်ငွေ ပိုမိုတိုးပွားလာနိုင်ပါသည်။`,
    })
  }

  // 2. High demand pricing review recommendation
  const highDemandItems = itemDetails.filter((i) => i.rentalCount >= 5 && !i.isDamaged)
  if (highDemandItems.length > 0) {
    const topItem = highDemandItems[0]
    recommendations.push({
      id: 'rec-pricing-increase',
      type: 'pricing_review',
      title: `ဝယ်လိုအားမြင့် "${topItem.item.name}" စျေးနှုန်းပြန်လည်သုံးသပ်ရန် အကြံပြုချက်`,
      badgeText: 'စျေးနှုန်းသုံးသပ်ရန်',
      badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
      description: `ဤရတနာသည် (${topItem.rentalCount}) ကြိမ်တိုင်တိုင် အငှားသွက်ခဲ့ပြီး စျေးနှုန်း (${topItem.item.daily_rent_price.toLocaleString()} ကျပ်) မှ (${topItem.pricingSuggestion.suggestedMinPrice.toLocaleString()} - ${topItem.pricingSuggestion.suggestedMaxPrice.toLocaleString()} ကျပ်) သို့ ညှိနှိုင်းတိုးမြှင့်နိုင်ပါသည်။`,
      supportingData: [
        { label: 'လက်ရှိ တစ်ရက်ငှားရမ်းခ', value: `${topItem.item.daily_rent_price.toLocaleString()} ကျပ်` },
        { label: 'အကြံပြု စျေးနှုန်းအပိုင်းအခြား', value: `${topItem.pricingSuggestion.suggestedMinPrice.toLocaleString()} - ${topItem.pricingSuggestion.suggestedMaxPrice.toLocaleString()} ကျပ်` },
        { label: 'ငှားရမ်းခဲ့သည့် အကြိမ်ရေ', value: `${topItem.rentalCount} ကြိမ်` },
      ],
      actionPlan: 'ဖောက်သည်လက်ခံနိုင်မှု အခြေအနေကို စောင့်ကြည့်ပြီး နောက်ငှားရမ်းမှုများတွင် စျေးနှုန်း ၅% မှ ၁၅% အထိ စမ်းသပ်တိုးမြှင့်သတ်မှတ်နိုင်သည်။',
    })
  }

  // 3. Marketing focus on unrented items
  const unrentedItems = itemDetails.filter((i) => i.rentalCount === 0 && !i.isDamaged)
  if (unrentedItems.length > 0) {
    const sampleUnrented = unrentedItems.slice(0, 3).map((i) => i.item.name).join('၊ ')
    recommendations.push({
      id: 'rec-marketing-unrented',
      type: 'marketing_focus',
      title: `မငှားရမ်းရသေးသော ရတနာများအတွက် ပရိုမိုးရှင်း ပြုလုပ်ရန်`,
      badgeText: 'စျေးကွက်မြှင့်တင်ရန်',
      badgeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
      description: `ဆိုင်တွင် ရတနာ (${unrentedItems.length}) မျိုးသည် တစ်ကြိမ်မျှ ငှားရမ်းထားခြင်း မရှိသေးပါ (${sampleUnrented} စသည်)။ စတိုးဆိုင် ရှေ့ပြေးပြသမှု သို့မဟုတ် အတွဲလိုက် bundle လျှော့စျေး ပြုလုပ်သင့်ပါသည်။`,
      supportingData: [
        { label: 'မငှားရမ်းရသေးသော ပစ္စည်းအရေအတွက်', value: `${unrentedItems.length} မျိုး` },
        { label: 'ချုပ်နှောင်မိနေသော အရင်းအနှီးတန်ဖိုး', value: `${unrentedItems.reduce((sum, i) => sum + i.purchaseCost, 0).toLocaleString()} ကျပ်` },
      ],
      actionPlan: 'ဆိုင်ရှေ့ မှန်ဗီဒိုတွင် ပိုမိုထင်ရှားစွာ ပြသခြင်း၊ Viber/Facebook ပေ့ချ်တွင် ဓာတ်ပုံလှလှဖြင့် မိတ်ဆက်ခြင်း သို့မဟုတ် မိတ်ဆက်စျေးနှုန်း ၁၅% လျှော့ချပေးခြင်း ပြုလုပ်ပါ။',
    })
  }

  // 4. Low demand items warning
  const lowDemandItems = itemDetails.filter((i) => i.rentalCount === 1 && !i.isDamaged)
  if (lowDemandItems.length > 0) {
    recommendations.push({
      id: 'rec-low-demand',
      type: 'low_demand_warning',
      title: `အငှားနည်းပါးသော ရတနာ (${lowDemandItems.length}) မျိုးအတွက် အကြံပြုချက်`,
      badgeText: 'အငှားနည်းပါးသတိပေးချက်',
      badgeColor: 'bg-stone-500/20 text-stone-300 border-stone-500/40',
      description: `အဆိုပါ ရတနာများသည် ငှားရမ်းမှု ၁ ကြိမ်သာ ရှိသေးသဖြင့် အခြားအငှားသွက်သော ရတနာများနှင့် တွဲဖက်ငှားရမ်းနိုင်သည့် အထူးအတွဲ (Jewelry Set) အဖြစ် ဖွဲ့စည်းရန် သင့်တော်ပါသည်။`,
      supportingData: [
        { label: 'အငှားနည်းပါး ပစ္စည်းအရေအတွက်', value: `${lowDemandItems.length} မျိုး` },
      ],
      actionPlan: 'အတွဲအစုံ (Jewelry Sets) စနစ်တွင် အတူတကွ ပေါင်းစပ်ထည့်သွင်း၍ လျှော့စျေးဖြင့် ငှားရမ်းခွင့်ပြုပါ။',
    })
  }

  // 5. Top revenue earners highlight
  if (highestRevenueItem) {
    recommendations.push({
      id: 'rec-top-earner',
      type: 'top_earner_highlight',
      title: `ဝင်ငွေအများဆုံးရှာဖွေပေးသော "${highestRevenueItem.item.name}" အား ဦးစားပေးထိန်းသိမ်းရန်`,
      badgeText: 'ရတနာ အထူးထိန်းသိမ်းရန်',
      badgeColor: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40',
      description: `ဤရတနာသည် ဆိုင်အတွက် စုစုပေါင်း ငှားရမ်းခ (${highestRevenueItem.collectedRevenue.toLocaleString()} ကျပ်) အထိ ရှာဖွေပေးထားပြီး ရင်းနှီးမြှုပ်နှံမှု အမြတ်ပြန်ရနှုန်း (${highestRevenueItem.revenueToCostRatio}%) ရရှိထားပါသည်။`,
      supportingData: [
        { label: 'စုစုပေါင်း ရရှိခဲ့သော ဝင်ငွေ', value: `${highestRevenueItem.collectedRevenue.toLocaleString()} ကျပ်` },
        { label: 'ရင်းနှီးမြှုပ်နှံမှု အမြတ်ပြန်ရနှုန်း (ROI)', value: `${highestRevenueItem.revenueToCostRatio}%` },
        { label: 'လက်ရှိ အခြေအနေ', value: highestRevenueItem.item.status },
      ],
      actionPlan: 'ပစ္စည်း အရောင်မမှိန်စေရန် ပုံမှန် သန့်စင်ဆေးကြောထိန်းသိမ်းမှု ပြုလုပ်ပြီး ပျက်စီးမှုမဖြစ်စေရန် အထူးဂရုပြု စစ်ဆေးပါ။',
    })
  }

  const kpis: InventoryOverviewKPIs = {
    totalInventoryCost,
    totalDailyRentalValue,
    totalItemsCount: activeItems.length,
    availableInventoryCount: availableCount,
    currentlyRentedCount,
    permanentlyDamagedCount,
    overallUtilizationRate,
    neverRentedCount,
    highDemandCount,
    totalCollectedRevenue,
    overallRevenueToCostRatio,
    mostFrequentlyRentedItem,
    leastFrequentlyRentedItem,
    highestRevenueItem,
    highestReturnItem,
  }

  return {
    kpis,
    itemDetails,
    categoryPerformances,
    recommendations,
  }
}

/**
 * Generates UTF-8 BOM CSV strings for inventory intelligence reports.
 */
export function generateInventoryIntelligenceCsv(details: ItemIntelligence[]): string {
  const headers = [
    'Item Code (ပစ္စည်းကုဒ်)',
    'Name (ရတနာအမည်)',
    'Category (အမျိုးအစား)',
    'Status (အခြေအနေ)',
    'Purchase Cost MMK (ဝယ်ယူရင်းနှီးစရိတ်)',
    'Current Daily Rent MMK (တစ်ရက်ငှားရမ်းခ)',
    'Rental Count (အငှားကြိမ်ရေ)',
    'Collected Revenue MMK (ရရှိပြီးငှားရမ်းခဝင်ငွေ)',
    'Average Revenue Per Rental MMK (ပျမ်းမျှတစ်ကြိမ်ငှားရမ်းခ)',
    'Revenue To Cost Ratio % (ROI %)',
    'Demand Classification (ဝယ်လိုအားအဆင့်)',
    'Suggested Min Price MMK (အကြံပြုအနည်းဆုံးငှားရမ်းခ)',
    'Suggested Max Price MMK (အကြံပြုအများဆုံးငှားရမ်းခ)',
    'Action Recommendation (လုပ်ဆောင်ရန်အကြံပြုချက်)',
  ]

  const rows = details.map((d) => [
    `"${d.item.code}"`,
    `"${d.item.name.replace(/"/g, '""')}"`,
    `"${d.categoryLabel}"`,
    `"${d.item.status}"`,
    d.purchaseCost,
    d.item.daily_rent_price,
    d.rentalCount,
    d.collectedRevenue,
    d.averageRevenuePerRental,
    `${d.revenueToCostRatio}%`,
    `"${d.classification.label}"`,
    d.pricingSuggestion.suggestedMinPrice,
    d.pricingSuggestion.suggestedMaxPrice,
    `"${d.pricingSuggestion.actionRecommendationLabel}"`,
  ])

  // Include UTF-8 BOM (\uFEFF) for Microsoft Excel compatibility
  return '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n')
}

export function generateCategoryPerformanceCsv(categories: CategoryPerformance[]): string {
  const headers = [
    'Category (အမျိုးအစား)',
    'Total Items (စုစုပေါင်းရတနာပစ္စည်း)',
    'Available (အသင့်ရှိ)',
    'Currently Rented (ငှားရမ်းဆဲ)',
    'Damaged (ပျက်စီး)',
    'Total Purchase Cost MMK (စုစုပေါင်းဝယ်ယူစရိတ်)',
    'Total Collected Revenue MMK (ရရှိပြီးဝင်ငွေ)',
    'Total Rental Count (စုစုပေါင်းအငှားကြိမ်ရေ)',
    'Utilization Rate % (အသုံးချနိုင်မှုနှုန်း)',
    'Average Rental Value MMK (ပျမ်းမျှငှားရမ်းခ)',
    'ROI % (အမြတ်ပြန်ရနှုန်း)',
  ]

  const rows = categories.map((c) => [
    `"${c.categoryName}"`,
    c.totalItemsCount,
    c.availableItemsCount,
    c.rentedItemsCount,
    c.damagedItemsCount,
    c.totalPurchaseCost,
    c.totalCollectedRevenue,
    c.totalRentalCount,
    `${c.utilizationRate}%`,
    c.averageRentalValue,
    `${c.revenueToCostRatio}%`,
  ])

  return '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n')
}

/**
 * Service API object.
 */
export const inventoryIntelligenceService = {
  async getInventoryReport(): Promise<InventoryIntelligenceReport> {
    const [items, rentals] = await Promise.all([
      itemsDal.getItems('owner', false),
      rentalsDal.getRentals(),
    ])

    return computeInventoryIntelligence(items, rentals)
  },
}
