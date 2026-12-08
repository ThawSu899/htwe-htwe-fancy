// CRM & Customer Intelligence Module for Htwe Htwe Jewelry Rental
// Computes metrics, segments, loyalty tiers, timelines, and BI metrics

import { Customer, Rental, Payment, Item, ItemStaffView } from '@/types/database'
import { customersDal } from '@/lib/dal/customers'
import { rentalsDal } from '@/lib/dal/rentals'
import { itemsDal } from '@/lib/dal/items'
import { format, differenceInDays, parseISO, startOfMonth, subMonths, isWithinInterval, startOfDay, endOfDay } from 'date-fns'

export type CustomerSegmentKey = 'vip' | 'regular' | 'new' | 'inactive' | 'outstanding'

export interface CustomerSegment {
  key: CustomerSegmentKey
  label: string
  labelEn: string
  badgeColor: string
  description: string
}

export const CUSTOMER_SEGMENTS: Record<CustomerSegmentKey, CustomerSegment> = {
  vip: {
    key: 'vip',
    label: 'VIP ဖောက်သည်',
    labelEn: 'VIP Customer',
    badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/50',
    description: 'ငှားရမ်းမှု အကြိမ်ရေများပြီး အသုံးစရိတ်မြင့်မားသော ဦးစားပေး ဖောက်သည်',
  },
  regular: {
    key: 'regular',
    label: 'ပုံမှန်ဖောက်သည်',
    labelEn: 'Regular Customer',
    badgeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/50',
    description: 'ပုံမှန်လာရောက် ငှားရမ်းနေကျ ဖောက်သည်',
  },
  new: {
    key: 'new',
    label: 'ဖောက်သည်သစ်',
    labelEn: 'New Customer',
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50',
    description: 'မကြာသေးမီကမှ စတင်ငှားရမ်းသော ဖောက်သည်သစ်',
  },
  outstanding: {
    key: 'outstanding',
    label: 'ကျန်ငွေရှိသော ဖောက်သည်',
    labelEn: 'Outstanding Balance Customer',
    badgeColor: 'bg-rose-500/20 text-rose-300 border-rose-500/50',
    description: 'ပေးချေရန် ငှားရမ်းခကျန်ငွေ ရှိနေသော ဖောက်သည်',
  },
  inactive: {
    key: 'inactive',
    label: 'ရက်ကြာဖောက်သည်',
    labelEn: 'Inactive Customer',
    badgeColor: 'bg-stone-500/20 text-stone-300 border-stone-500/50',
    description: 'ရက်ပေါင်း ၉၀ ကျော် ငှားရမ်းမှု မရှိသေးသော ဖောက်သည်',
  },
}

export type LoyaltyTierKey = 'bronze' | 'silver' | 'gold' | 'platinum'

export interface LoyaltyTierConfig {
  key: LoyaltyTierKey
  label: string
  labelEn: string
  minRentals: number
  minLtv: number
  color: string
  badgeBg: string
  recommendedDiscountPercent: number
  benefitsBurmese: string[]
}

export const DEFAULT_LOYALTY_TIERS: Record<LoyaltyTierKey, LoyaltyTierConfig> = {
  bronze: {
    key: 'bronze',
    label: 'ကြေးအဆင့် (Bronze)',
    labelEn: 'Bronze Tier',
    minRentals: 0,
    minLtv: 0,
    color: '#cd7f32',
    badgeBg: 'bg-amber-900/40 text-amber-200 border-amber-800',
    recommendedDiscountPercent: 0,
    benefitsBurmese: ['အခြေခံငှားရမ်းခွင့်', 'ပုံမှန်ပစ္စည်းကြည့်ရှုခွင့်'],
  },
  silver: {
    key: 'silver',
    label: 'ငွေအဆင့် (Silver)',
    labelEn: 'Silver Tier',
    minRentals: 2,
    minLtv: 150000,
    color: '#c0c0c0',
    badgeBg: 'bg-slate-700/50 text-slate-200 border-slate-500',
    recommendedDiscountPercent: 5,
    benefitsBurmese: ['၅% အထူးလျှော့စျေး အကြံပြုခွင့်', 'ဖုန်းဖြင့် ကြိုတင်ဘွတ်ကင် ဦးစားပေးခွင့်'],
  },
  gold: {
    key: 'gold',
    label: 'ရွှေအဆင့် (Gold)',
    labelEn: 'Gold Tier',
    minRentals: 5,
    minLtv: 500000,
    color: '#ffd700',
    badgeBg: 'bg-yellow-600/30 text-yellow-300 border-yellow-500',
    recommendedDiscountPercent: 10,
    benefitsBurmese: ['၁၀% အထူးလျှော့စျေး အကြံပြုခွင့်', 'ရတနာအတွဲအစုံ ဦးစားပေးရွေးချယ်ခွင့်', 'အထူးလက်ဆောင်အိတ်'],
  },
  platinum: {
    key: 'platinum',
    label: 'ပလက်တီနမ်အဆင့် (Platinum)',
    labelEn: 'Platinum Tier',
    minRentals: 10,
    minLtv: 1000000,
    color: '#e5e4e2',
    badgeBg: 'bg-purple-900/40 text-purple-200 border-purple-500',
    recommendedDiscountPercent: 15,
    benefitsBurmese: ['၁၅% အထူးလျှော့စျေး အကြံပြုခွင့်', 'VIP သီးသန့်ရတနာများ ငှားရမ်းခွင့်', 'အရေးပေါ်ဘွတ်ကင် အာမခံ'],
  },
}

export interface SegmentationRules {
  vipMinRentals: number
  vipMinLtv: number
  regularMinRentals: number
  inactiveDays: number
  newCustomerDays: number
}

export const DEFAULT_SEGMENTATION_RULES: SegmentationRules = {
  vipMinRentals: 5,
  vipMinLtv: 500000, // 500,000 MMK
  regularMinRentals: 2,
  inactiveDays: 90,
  newCustomerDays: 30,
}

export interface CustomerMetrics {
  totalRentals: number
  activeRentals: number
  completedRentals: number
  cancelledRentals: number
  totalBilled: number
  totalPaid: number
  outstandingBalance: number
  ltv: number // Lifetime Value (Total paid cash)
  lastRentalDate: string | null
  firstRentalDate: string | null
  rentalFrequencyPerMonth: number
  daysSinceLastRental: number | null
}

export type TimelineEventType = 
  | 'customer_created'
  | 'rental_booked'
  | 'rental_picked_up'
  | 'payment_made'
  | 'rental_returned'
  | 'flag_changed'
  | 'note_added'

export interface CustomerTimelineEvent {
  id: string
  date: string
  type: TimelineEventType
  title: string
  description: string
  amount?: number
  rentalId?: string
  status?: string
}

export interface CustomerCrmProfile {
  customer: Customer
  metrics: CustomerMetrics
  segment: CustomerSegment
  loyaltyTier: LoyaltyTierConfig
  nextTier: LoyaltyTierConfig | null
  rentalsToNextTier: number
  ltvToNextTier: number
  timeline: CustomerTimelineEvent[]
  rentals: Rental[]
}

export interface TopActiveCustomer {
  customerId: string
  name: string
  phone: string
  rentalCount: number
  totalPaid: number
  outstandingBalance: number
  loyaltyTier: LoyaltyTierKey
  segment: CustomerSegmentKey
  lastRentalDate: string | null
}

export interface TopValuableItem {
  itemId: string
  code: string
  name: string
  category: string
  totalRevenue: number
  rentalCount: number
  dailyRentPrice: number
}

export interface CrmAnalyticsKPIs {
  totalCustomers: number
  activeCustomersCount: number
  repeatCustomersCount: number
  repeatRentalRate: number // percentage
  retentionRate: number // percentage
  averageRentalValue: number
  monthlyRentalGrowthRate: number // percentage
  vipCount: number
  outstandingCustomersCount: number
  totalOutstandingAmount: number
  topActiveCustomers: TopActiveCustomer[]
  topRentedItems: TopValuableItem[]
  categoryDistribution: { category: string; count: number; revenue: number }[]
}

/**
 * Pure function: Computes customer financial and rental metrics.
 */
export function computeCustomerMetrics(
  customer: Customer,
  customerRentals: Rental[],
  asOfDate: Date = new Date()
): CustomerMetrics {
  const activeValidRentals = customerRentals.filter(
    (r) => !r.deleted_at && r.status !== 'cancelled'
  )

  const totalRentals = activeValidRentals.length
  const activeRentals = activeValidRentals.filter(
    (r) => r.status === 'booked' || r.status === 'picked_up'
  ).length
  const completedRentals = activeValidRentals.filter(
    (r) => r.status === 'returned'
  ).length
  const cancelledRentals = customerRentals.filter(
    (r) => r.status === 'cancelled' && !r.deleted_at
  ).length

  let totalBilled = 0
  let totalPaid = 0
  let outstandingBalance = 0

  for (const r of activeValidRentals) {
    const fee = Number(r.rental_fee) || 0
    totalBilled += fee

    let paidForRental = 0
    if (r.payments && Array.isArray(r.payments)) {
      for (const p of r.payments) {
        if (!p.deleted_at) {
          paidForRental += Number(p.amount) || 0
        }
      }
    } else {
      paidForRental = Number(r.advance_paid) || 0
    }

    totalPaid += paidForRental
    const balance = Math.max(0, fee - paidForRental)
    outstandingBalance += balance
  }

  // Determine last and first rental dates
  const sortedRentals = [...activeValidRentals].sort((a, b) => 
    new Date(a.pickup_date || a.created_at || '').getTime() - 
    new Date(b.pickup_date || b.created_at || '').getTime()
  )

  const firstRentalDate = sortedRentals.length > 0 ? sortedRentals[0].pickup_date : null
  const lastRentalDate = sortedRentals.length > 0 ? sortedRentals[sortedRentals.length - 1].pickup_date : null

  let daysSinceLastRental: number | null = null
  if (lastRentalDate) {
    try {
      daysSinceLastRental = Math.max(0, differenceInDays(asOfDate, parseISO(lastRentalDate)))
    } catch {
      daysSinceLastRental = null
    }
  }

  // Calculate rental frequency per month
  let rentalFrequencyPerMonth = 0
  if (firstRentalDate && totalRentals > 0) {
    try {
      const daysActive = Math.max(30, differenceInDays(asOfDate, parseISO(firstRentalDate)))
      const monthsActive = daysActive / 30.4375
      rentalFrequencyPerMonth = Number((totalRentals / monthsActive).toFixed(2))
    } catch {
      rentalFrequencyPerMonth = totalRentals
    }
  }

  return {
    totalRentals,
    activeRentals,
    completedRentals,
    cancelledRentals,
    totalBilled,
    totalPaid,
    outstandingBalance,
    ltv: totalPaid,
    lastRentalDate,
    firstRentalDate,
    rentalFrequencyPerMonth,
    daysSinceLastRental,
  }
}

/**
 * Pure function: Assign customer segment based on configurable rules.
 */
export function determineCustomerSegment(
  metrics: CustomerMetrics,
  customerCreatedAt?: string | null,
  rules: SegmentationRules = DEFAULT_SEGMENTATION_RULES,
  asOfDate: Date = new Date()
): CustomerSegment {
  // 1. Outstanding balance takes high priority for business cash collection
  if (metrics.outstandingBalance > 0) {
    return CUSTOMER_SEGMENTS.outstanding
  }

  // 2. VIP: high volume of rentals or high spend
  if (metrics.totalRentals >= rules.vipMinRentals || metrics.ltv >= rules.vipMinLtv) {
    return CUSTOMER_SEGMENTS.vip
  }

  // 3. Inactive: had rentals in the past but none in the last N days
  if (metrics.daysSinceLastRental !== null && metrics.daysSinceLastRental >= rules.inactiveDays) {
    return CUSTOMER_SEGMENTS.inactive
  }

  // If never rented and registered > inactiveDays
  if (metrics.totalRentals === 0 && customerCreatedAt) {
    const daysSinceReg = differenceInDays(asOfDate, parseISO(customerCreatedAt))
    if (daysSinceReg >= rules.inactiveDays) {
      return CUSTOMER_SEGMENTS.inactive
    }
  }

  // 4. Regular: multiple rentals
  if (metrics.totalRentals >= rules.regularMinRentals) {
    return CUSTOMER_SEGMENTS.regular
  }

  // 5. New: 1 rental or recently joined
  return CUSTOMER_SEGMENTS.new
}

/**
 * Pure function: Determine Loyalty Tier.
 */
export function determineLoyaltyTier(
  metrics: CustomerMetrics,
  tiers: Record<LoyaltyTierKey, LoyaltyTierConfig> = DEFAULT_LOYALTY_TIERS
): { tier: LoyaltyTierConfig; nextTier: LoyaltyTierConfig | null; rentalsToNext: number; ltvToNext: number } {
  const { totalRentals, ltv } = metrics

  let tier = tiers.bronze
  let nextTier: LoyaltyTierConfig | null = tiers.silver

  if (totalRentals >= tiers.platinum.minRentals || ltv >= tiers.platinum.minLtv) {
    tier = tiers.platinum
    nextTier = null
  } else if (totalRentals >= tiers.gold.minRentals || ltv >= tiers.gold.minLtv) {
    tier = tiers.gold
    nextTier = tiers.platinum
  } else if (totalRentals >= tiers.silver.minRentals || ltv >= tiers.silver.minLtv) {
    tier = tiers.silver
    nextTier = tiers.gold
  }

  const rentalsToNext = nextTier ? Math.max(0, nextTier.minRentals - totalRentals) : 0
  const ltvToNext = nextTier ? Math.max(0, nextTier.minLtv - ltv) : 0

  return { tier, nextTier, rentalsToNext, ltvToNext }
}

/**
 * Pure function: Generates chronological timeline of events for a customer.
 */
export function generateCustomerTimeline(
  customer: Customer,
  customerRentals: Rental[]
): CustomerTimelineEvent[] {
  const events: CustomerTimelineEvent[] = []

  // 1. Account Created
  if (customer.created_at) {
    events.push({
      id: `evt-cust-created-${customer.id}`,
      date: customer.created_at,
      type: 'customer_created',
      title: 'ဖောက်သည်အကောင့် ဖွင့်လှစ်ခဲ့သည်',
      description: `ဖုန်းနံပါတ် ${customer.phone} ဖြင့် ဖောက်သည်စာရင်းသွင်းခဲ့ပါသည်`,
    })
  }

  // 2. Rental events & payments
  for (const r of customerRentals) {
    if (r.deleted_at) continue

    // Rental Booking
    if (r.created_at) {
      events.push({
        id: `evt-rental-book-${r.id}`,
        date: r.created_at,
        type: 'rental_booked',
        title: `ရတနာငှားရမ်းမှု ဘွတ်ကင်မှတ်တမ်း (#${r.id.slice(0, 8)})`,
        description: `ငှားရမ်းမည့်ရက်: ${r.pickup_date} မှ ${r.return_date} အထိ • စုစုပေါင်းငှားရမ်းခ: ${r.rental_fee.toLocaleString()} ကျပ်`,
        amount: r.rental_fee,
        rentalId: r.id,
        status: r.status,
      })
    }

    // Rental Pickup
    if (r.status === 'picked_up' || r.status === 'returned') {
      events.push({
        id: `evt-rental-pickup-${r.id}`,
        date: `${r.pickup_date}T09:00:00Z`,
        type: 'rental_picked_up',
        title: `ပစ္စည်းထုတ်ယူခဲ့သည် (#${r.id.slice(0, 8)})`,
        description: `ရတနာပစ္စည်းများကို ဆိုင်မှ လာရောက်ထုတ်ယူခဲ့ပါသည်`,
        rentalId: r.id,
        status: 'picked_up',
      })
    }

    // Payments
    if (r.payments && Array.isArray(r.payments)) {
      for (const p of r.payments) {
        if (p.deleted_at) continue
        const typeLabel = 
          p.type === 'advance' ? 'စရန်ငွေ ပေးချေမှု' :
          p.type === 'balance' ? 'ငှားရမ်းခကျန်ငွေ ပေးချေမှု' : 'လျော်ကြေးငွေ ပေးချေမှု'
        events.push({
          id: `evt-pay-${p.id}`,
          date: p.paid_at,
          type: 'payment_made',
          title: `${typeLabel} (#${r.id.slice(0, 8)})`,
          description: `ငွေသားပေးချေမှု: ${Number(p.amount).toLocaleString()} ကျပ်`,
          amount: Number(p.amount),
          rentalId: r.id,
        })
      }
    } else if (r.advance_paid > 0) {
      events.push({
        id: `evt-pay-adv-${r.id}`,
        date: r.created_at || `${r.pickup_date}T09:00:00Z`,
        type: 'payment_made',
        title: `စရန်ငွေ ပေးချေမှု (#${r.id.slice(0, 8)})`,
        description: `ငွေသားပေးချေမှု: ${Number(r.advance_paid).toLocaleString()} ကျပ်`,
        amount: Number(r.advance_paid),
        rentalId: r.id,
      })
    }

    // Rental Returned
    if (r.status === 'returned') {
      const returnDate = r.actual_return_date || r.return_date
      events.push({
        id: `evt-rental-ret-${r.id}`,
        date: `${returnDate}T17:00:00Z`,
        type: 'rental_returned',
        title: `ပစ္စည်းပြန်လည်အပ်နှံပြီး (#${r.id.slice(0, 8)})`,
        description: `ရတနာပစ္စည်းများ စစ်ဆေးပြီး ပြန်လည်လက်ခံခဲ့ပါသည်`,
        rentalId: r.id,
        status: 'returned',
      })
    }
  }

  // 3. Customer Notes or Flags
  if (customer.flagged) {
    events.push({
      id: `evt-flag-${customer.id}`,
      date: customer.created_at || new Date().toISOString(),
      type: 'flag_changed',
      title: 'အထူးသတိပြုရန် သတ်မှတ်ထားသည်',
      description: 'ဆိုင်ဝန်ထမ်းမှ စောင့်ကြည့်ရန် မှတ်တမ်းအမှတ်အသား ပြုလုပ်ထားပါသည်',
    })
  }

  // Sort descending by date
  events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

  return events
}

/**
 * Pure function: Computes CRM Business Intelligence & Rental Analytics.
 */
export function computeCrmAnalytics(
  customers: Customer[],
  rentals: Rental[],
  items: Item[] | ItemStaffView[]
): CrmAnalyticsKPIs {
  const activeCustomers = customers.filter((c) => !c.deleted_at)
  const activeRentals = rentals.filter((r) => !r.deleted_at && r.status !== 'cancelled')

  // Build customer metrics map
  const customerProfiles: TopActiveCustomer[] = []
  let repeatCustomersCount = 0
  let totalBilledSum = 0
  let vipCount = 0
  let outstandingCustomersCount = 0
  let totalOutstandingAmount = 0

  for (const c of activeCustomers) {
    const custRentals = activeRentals.filter((r) => r.customer_id === c.id)
    const metrics = computeCustomerMetrics(c, custRentals)
    const segment = determineCustomerSegment(metrics, c.created_at)
    const loyalty = determineLoyaltyTier(metrics)

    if (metrics.totalRentals >= 2) {
      repeatCustomersCount++
    }
    if (segment.key === 'vip') {
      vipCount++
    }
    if (metrics.outstandingBalance > 0) {
      outstandingCustomersCount++
      totalOutstandingAmount += metrics.outstandingBalance
    }
    totalBilledSum += metrics.totalBilled

    customerProfiles.push({
      customerId: c.id,
      name: c.name,
      phone: c.phone,
      rentalCount: metrics.totalRentals,
      totalPaid: metrics.totalPaid,
      outstandingBalance: metrics.outstandingBalance,
      loyaltyTier: loyalty.tier.key,
      segment: segment.key,
      lastRentalDate: metrics.lastRentalDate,
    })
  }

  // Top active customers (sorted by rental count desc, then total paid desc)
  customerProfiles.sort((a, b) => {
    if (b.rentalCount !== a.rentalCount) {
      return b.rentalCount - a.rentalCount
    }
    return b.totalPaid - a.totalPaid
  })

  // Repeat rental rate (% of customers who rented >= 2 times among customers with >= 1 rental)
  const customersWithRentals = customerProfiles.filter((c) => c.rentalCount > 0).length
  const repeatRentalRate = customersWithRentals > 0 
    ? Number(((repeatCustomersCount / customersWithRentals) * 100).toFixed(1))
    : 0

  // Retention rate (% of active customers who rented in the last 60 days)
  const now = new Date()
  const sixtyDaysAgo = subMonths(now, 2)
  const retainedCount = customerProfiles.filter((c) => {
    if (!c.lastRentalDate) return false
    try {
      return parseISO(c.lastRentalDate) >= sixtyDaysAgo
    } catch {
      return false
    }
  }).length
  const retentionRate = customersWithRentals > 0
    ? Number(((retainedCount / customersWithRentals) * 100).toFixed(1))
    : 0

  // Average Rental Value
  const averageRentalValue = activeRentals.length > 0 
    ? Math.round(totalBilledSum / activeRentals.length)
    : 0

  // Monthly Rental Growth Rate (Compare current month vs last month)
  const thisMonthStart = startOfMonth(now)
  const lastMonthStart = startOfMonth(subMonths(now, 1))
  const lastMonthEnd = startOfMonth(now) // exclusive boundary

  let thisMonthRentalsCount = 0
  let lastMonthRentalsCount = 0

  for (const r of activeRentals) {
    const pickup = parseISO(r.pickup_date)
    if (pickup >= thisMonthStart) {
      thisMonthRentalsCount++
    } else if (pickup >= lastMonthStart && pickup < lastMonthEnd) {
      lastMonthRentalsCount++
    }
  }

  let monthlyRentalGrowthRate = 0
  if (lastMonthRentalsCount > 0) {
    monthlyRentalGrowthRate = Number((((thisMonthRentalsCount - lastMonthRentalsCount) / lastMonthRentalsCount) * 100).toFixed(1))
  } else if (thisMonthRentalsCount > 0) {
    monthlyRentalGrowthRate = 100
  }

  // Most valuable rental items & most frequently rented items
  const itemStatsMap = new Map<string, { rentCount: number; revenue: number }>()

  for (const r of activeRentals) {
    if (r.rental_items && Array.isArray(r.rental_items)) {
      for (const ri of r.rental_items) {
        const existing = itemStatsMap.get(ri.item_id) || { rentCount: 0, revenue: 0 }
        existing.rentCount += 1
        // Share of rental fee or daily price
        existing.revenue += Number(r.rental_fee) / Math.max(1, r.rental_items.length)
        itemStatsMap.set(ri.item_id, existing)
      }
    }
  }

  const itemsMap = new Map<string, Item | ItemStaffView>()
  for (const it of items) {
    itemsMap.set(it.id, it)
  }

  const topRentedItems: TopValuableItem[] = []
  Array.from(itemStatsMap.entries()).forEach(([itemId, stats]) => {
    const it = itemsMap.get(itemId)
    if (it) {
      topRentedItems.push({
        itemId,
        code: it.code,
        name: it.name,
        category: it.set_group || 'အခြား',
        totalRevenue: Math.round(stats.revenue),
        rentalCount: stats.rentCount,
        dailyRentPrice: it.daily_rent_price,
      })
    }
  })

  // Sort top items by revenue desc
  topRentedItems.sort((a, b) => b.totalRevenue - a.totalRevenue)

  // Category distribution
  const categoryMap = new Map<string, { count: number; revenue: number }>()
  for (const it of topRentedItems) {
    const cat = it.category || 'အခြား'
    const curr = categoryMap.get(cat) || { count: 0, revenue: 0 }
    curr.count += it.rentalCount
    curr.revenue += it.totalRevenue
    categoryMap.set(cat, curr)
  }

  const categoryDistribution = Array.from(categoryMap.entries()).map(([category, stats]) => ({
    category,
    count: stats.count,
    revenue: stats.revenue,
  }))

  return {
    totalCustomers: activeCustomers.length,
    activeCustomersCount: customersWithRentals,
    repeatCustomersCount,
    repeatRentalRate,
    retentionRate,
    averageRentalValue,
    monthlyRentalGrowthRate,
    vipCount,
    outstandingCustomersCount,
    totalOutstandingAmount,
    topActiveCustomers: customerProfiles.slice(0, 10),
    topRentedItems: topRentedItems.slice(0, 10),
    categoryDistribution,
  }
}

/**
 * Service object for CRM operations.
 */
export const crmService = {
  async getCustomerCrmProfile(customerId: string): Promise<CustomerCrmProfile | null> {
    const customer = await customersDal.getCustomerById(customerId)
    if (!customer) return null

    const allRentals = await rentalsDal.getRentals()
    const customerRentals = allRentals.filter((r) => r.customer_id === customerId)

    const metrics = computeCustomerMetrics(customer, customerRentals)
    const segment = determineCustomerSegment(metrics, customer.created_at)
    const { tier, nextTier, rentalsToNext, ltvToNext } = determineLoyaltyTier(metrics)
    const timeline = generateCustomerTimeline(customer, customerRentals)

    return {
      customer,
      metrics,
      segment,
      loyaltyTier: tier,
      nextTier,
      rentalsToNextTier: rentalsToNext,
      ltvToNextTier: ltvToNext,
      timeline,
      rentals: customerRentals,
    }
  },

  async getAllCustomerCrmProfiles(): Promise<CustomerCrmProfile[]> {
    const [customers, rentals] = await Promise.all([
      customersDal.getCustomers(),
      rentalsDal.getRentals(),
    ])

    return customers.map((customer) => {
      const customerRentals = rentals.filter((r) => r.customer_id === customer.id)
      const metrics = computeCustomerMetrics(customer, customerRentals)
      const segment = determineCustomerSegment(metrics, customer.created_at)
      const { tier, nextTier, rentalsToNext, ltvToNext } = determineLoyaltyTier(metrics)
      const timeline = generateCustomerTimeline(customer, customerRentals)

      return {
        customer,
        metrics,
        segment,
        loyaltyTier: tier,
        nextTier,
        rentalsToNextTier: rentalsToNext,
        ltvToNextTier: ltvToNext,
        timeline,
        rentals: customerRentals,
      }
    })
  },

  async getCrmAnalytics(): Promise<CrmAnalyticsKPIs> {
    const [customers, rentals, items] = await Promise.all([
      customersDal.getCustomers(),
      rentalsDal.getRentals(),
      itemsDal.getItems(),
    ])

    return computeCrmAnalytics(customers, rentals, items)
  },
}
