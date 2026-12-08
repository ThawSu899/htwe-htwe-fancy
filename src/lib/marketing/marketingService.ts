// Marketing Intelligence & Promotion Management Service
// Computes campaign attribution, validates promotions, prevents stacking, customer targeting, and calendar scheduling.

import {
  Campaign,
  Promotion,
  PromotionUsage,
  MarketingContent,
  Customer,
  Rental,
  Payment,
} from '@/types/database'
import { marketingDal } from '@/lib/dal/marketing'
import { rentalsDal } from '@/lib/dal/rentals'
import { customersDal } from '@/lib/dal/customers'
import { itemsDal } from '@/lib/dal/items'
import { crmService, CustomerSegmentKey, CustomerCrmProfile } from '@/lib/crm/crmService'
import { format, parseISO, isWithinInterval, startOfMonth, endOfMonth, isBefore, isAfter } from 'date-fns'

export interface PromotionValidationResult {
  isValid: boolean
  errorMessage?: string
  discountAmount: number
  finalFee: number
  promotion?: Promotion
}

export interface CampaignPerformanceStats {
  campaign: Campaign
  promotionsCount: number
  conversionCount: number // actual rentals booked with promo
  attributedRevenue: number // actual cash payments collected
  totalDiscountGiven: number
  newCustomersCount: number
  returningCustomersCount: number
  inquiriesCount: number
  budget: number
  netRevenue: number // attributedRevenue - totalDiscountGiven
  roiPercent: number // (attributedRevenue - budget - discount) / budget * 100% (or net revenue if budget is 0)
}

export interface MarketingDashboardKPIs {
  totalCampaigns: number
  activePromotionsCount: number
  totalConversions: number
  totalAttributedRevenue: number
  totalDiscountGiven: number
  newCustomersAcquired: number
  returningCustomersAttributed: number
  bestPerformingCampaign: CampaignPerformanceStats | null
  campaignsList: CampaignPerformanceStats[]
}

export interface MarketingCalendarEvent {
  id: string
  title: string
  type: 'campaign' | 'promotion' | 'content_publish'
  startDate: string
  endDate: string
  status: 'active' | 'upcoming' | 'completed' | 'paused' | 'draft'
  campaignName?: string
  badgeColor: string
}

/**
 * Pure function: Evaluates and validates if a promotion can be applied to a rental.
 * Strictly enforces date validity, stacking rules, minimum spend, usage limits, and segment targeting.
 */
export function evaluatePromotion(
  promotion: Promotion,
  context: {
    rentalFee: number
    customerSegment?: CustomerSegmentKey | string
    itemCategory?: string
    itemIds?: string[]
    currentDate?: string // YYYY-MM-DD
    existingPromoCodeApplied?: string | null
  }
): PromotionValidationResult {
  const todayStr = context.currentDate || format(new Date(), 'yyyy-MM-dd')

  // 1. Check active status
  if (!promotion.is_active) {
    return {
      isValid: false,
      errorMessage: 'ဤပရိုမိုးရှင်းသည် လက်ရှိတွင် ရပ်ဆိုင်းထားပါသည် (Inactive)',
      discountAmount: 0,
      finalFee: context.rentalFee,
    }
  }

  // 2. Check Date Validity (Prevent expired promotions)
  if (todayStr < promotion.start_date) {
    return {
      isValid: false,
      errorMessage: `ဤပရိုမိုးရှင်းသည် ${promotion.start_date} ရက်စွဲတွင်မှ စတင်အသက်ဝင်ပါမည်`,
      discountAmount: 0,
      finalFee: context.rentalFee,
    }
  }

  if (todayStr > promotion.end_date) {
    return {
      isValid: false,
      errorMessage: `ဤပရိုမိုးရှင်းသည် ${promotion.end_date} ရက်စွဲတွင် သက်တမ်းကုန်ဆုံးသွားပါပြီ (Expired)`,
      discountAmount: 0,
      finalFee: context.rentalFee,
    }
  }

  // 3. Check Usage Limits
  if (promotion.max_uses && promotion.used_count >= promotion.max_uses) {
    return {
      isValid: false,
      errorMessage: `ဤပရိုမိုးရှင်း အသုံးပြုနိုင်သည့် အကြိမ်ရေ (${promotion.max_uses} ကြိမ်) ကုန်ဆုံးသွားပါပြီ`,
      discountAmount: 0,
      finalFee: context.rentalFee,
    }
  }

  // 4. Check Minimum Rental Fee
  if (context.rentalFee < promotion.min_rental_fee) {
    return {
      isValid: false,
      errorMessage: `အနည်းဆုံး ငှားရမ်းခ ${promotion.min_rental_fee.toLocaleString()} ကျပ် ပြည့်မီရန် လိုအပ်ပါသည် (လက်ရှိ: ${context.rentalFee.toLocaleString()} ကျပ်)`,
      discountAmount: 0,
      finalFee: context.rentalFee,
    }
  }

  // 5. Check Stacking Prevention
  if (context.existingPromoCodeApplied && !promotion.allow_stacking) {
    return {
      isValid: false,
      errorMessage: 'အခြားပရိုမိုးရှင်းနှင့် ထပ်ဆင့်အသုံးပြုခွင့် မရှိပါ (No Discount Stacking)',
      discountAmount: 0,
      finalFee: context.rentalFee,
    }
  }

  // 6. Check Customer Segment Targeting
  if (
    promotion.target_segments &&
    promotion.target_segments.length > 0 &&
    context.customerSegment &&
    !promotion.target_segments.includes(context.customerSegment)
  ) {
    return {
      isValid: false,
      errorMessage: `ဤပရိုမိုးရှင်းသည် သတ်မှတ်ဖောက်သည်အဆင့်များ (${promotion.target_segments.join(', ')}) အတွက်သာ အကျုံးဝင်ပါသည်`,
      discountAmount: 0,
      finalFee: context.rentalFee,
    }
  }

  // 7. Calculate Discount Amount
  let discountAmount = 0
  if (promotion.discount_type === 'percentage') {
    discountAmount = Math.round((context.rentalFee * Number(promotion.discount_value)) / 100)
  } else if (promotion.discount_type === 'fixed_amount') {
    discountAmount = Math.min(context.rentalFee, Number(promotion.discount_value))
  } else if (promotion.discount_type === 'special_offer') {
    discountAmount = Number(promotion.discount_value) || 0
  }

  const finalFee = Math.max(0, context.rentalFee - discountAmount)

  return {
    isValid: true,
    discountAmount,
    finalFee,
    promotion,
  }
}

/**
 * Pure function: Computes Campaign Performance Statistics strictly from actual records.
 */
export function computeCampaignStats(
  campaign: Campaign,
  promotions: Promotion[],
  usages: PromotionUsage[],
  rentals: Rental[],
  customers: Customer[]
): CampaignPerformanceStats {
  const campPromos = promotions.filter((p) => p.campaign_id === campaign.id)
  const promoIds = new Set(campPromos.map((p) => p.id))

  const campUsages = usages.filter(
    (u) => u.campaign_id === campaign.id || (u.promotion_id && promoIds.has(u.promotion_id))
  )

  const conversionCount = campUsages.length
  let totalDiscountGiven = 0
  let attributedRevenue = 0

  const customerRentalCountMap = new Map<string, number>()
  for (const r of rentals) {
    if (!r.deleted_at && r.status !== 'cancelled') {
      const c = customerRentalCountMap.get(r.customer_id) || 0
      customerRentalCountMap.set(r.customer_id, c + 1)
    }
  }

  let newCustomersCount = 0
  let returningCustomersCount = 0
  const countedCustomerIds = new Set<string>()

  // Build rental payment map
  const rentalPaymentsMap = new Map<string, number>()
  for (const r of rentals) {
    let paid = 0
    if (r.payments && Array.isArray(r.payments)) {
      paid = r.payments.reduce((sum, p) => sum + (p.deleted_at ? 0 : Number(p.amount) || 0), 0)
    } else {
      paid = Number(r.advance_paid) || 0
    }
    rentalPaymentsMap.set(r.id, paid)
  }

  for (const u of campUsages) {
    totalDiscountGiven += Number(u.discount_amount) || 0

    if (u.rental_id) {
      const actualPaid = rentalPaymentsMap.get(u.rental_id) || Number(u.final_fee) || 0
      attributedRevenue += actualPaid
    } else {
      attributedRevenue += Number(u.final_fee) || 0
    }

    if (u.customer_id && !countedCustomerIds.has(u.customer_id)) {
      countedCustomerIds.add(u.customer_id)
      const count = customerRentalCountMap.get(u.customer_id) || 1
      if (count <= 1) {
        newCustomersCount++
      } else {
        returningCustomersCount++
      }
    }
  }

  const budget = Number(campaign.budget) || 0
  const netRevenue = Math.max(0, attributedRevenue - totalDiscountGiven)

  let roiPercent = 0
  if (budget > 0) {
    roiPercent = Number((((attributedRevenue - budget - totalDiscountGiven) / budget) * 100).toFixed(1))
  } else if (attributedRevenue > 0) {
    roiPercent = 100
  }

  return {
    campaign,
    promotionsCount: campPromos.length,
    conversionCount,
    attributedRevenue,
    totalDiscountGiven,
    newCustomersCount,
    returningCustomersCount,
    inquiriesCount: campaign.inquiries_count || 0,
    budget,
    netRevenue,
    roiPercent,
  }
}

/**
 * Pure function: Computes Marketing Dashboard Overview KPIs.
 */
export function computeMarketingDashboardKPIs(
  campaigns: Campaign[],
  promotions: Promotion[],
  usages: PromotionUsage[],
  rentals: Rental[],
  customers: Customer[],
  todayStr: string = format(new Date(), 'yyyy-MM-dd')
): MarketingDashboardKPIs {
  const activePromos = promotions.filter(
    (p) => !p.deleted_at && p.is_active && todayStr >= p.start_date && todayStr <= p.end_date
  )

  const campaignsList: CampaignPerformanceStats[] = campaigns.map((camp) =>
    computeCampaignStats(camp, promotions, usages, rentals, customers)
  )

  let totalConversions = 0
  let totalAttributedRevenue = 0
  let totalDiscountGiven = 0
  let newCustomersAcquired = 0
  let returningCustomersAttributed = 0

  for (const c of campaignsList) {
    totalConversions += c.conversionCount
    totalAttributedRevenue += c.attributedRevenue
    totalDiscountGiven += c.totalDiscountGiven
    newCustomersAcquired += c.newCustomersCount
    returningCustomersAttributed += c.returningCustomersCount
  }

  // Best performing campaign by attributed revenue
  const sortedCampaigns = [...campaignsList].sort(
    (a, b) => b.attributedRevenue - a.attributedRevenue || b.conversionCount - a.conversionCount
  )
  const bestPerformingCampaign = sortedCampaigns.length > 0 && sortedCampaigns[0].attributedRevenue > 0
    ? sortedCampaigns[0]
    : null

  return {
    totalCampaigns: campaigns.length,
    activePromotionsCount: activePromos.length,
    totalConversions,
    totalAttributedRevenue,
    totalDiscountGiven,
    newCustomersAcquired,
    returningCustomersAttributed,
    bestPerformingCampaign,
    campaignsList,
  }
}

/**
 * Generates marketing calendar events for visualization.
 */
export function generateMarketingCalendarEvents(
  campaigns: Campaign[],
  promotions: Promotion[],
  contents: MarketingContent[],
  todayStr: string = format(new Date(), 'yyyy-MM-dd')
): MarketingCalendarEvent[] {
  const events: MarketingCalendarEvent[] = []

  // 1. Campaign events
  for (const c of campaigns) {
    let status: 'active' | 'upcoming' | 'completed' | 'paused' | 'draft' = c.status
    if (c.status === 'active') {
      if (todayStr < c.start_date) status = 'upcoming'
      else if (todayStr > c.end_date) status = 'completed'
    }

    events.push({
      id: `cal-cmp-${c.id}`,
      title: c.name,
      type: 'campaign',
      startDate: c.start_date,
      endDate: c.end_date,
      status,
      badgeColor:
        status === 'active'
          ? 'bg-amber-500 text-stone-950 border-amber-600'
          : status === 'upcoming'
          ? 'bg-blue-600 text-white border-blue-700'
          : 'bg-stone-700 text-white border-stone-800',
    })
  }

  // 2. Promotion events
  for (const p of promotions) {
    if (!p.is_active) continue
    let status: 'active' | 'upcoming' | 'completed' | 'paused' = 'active'
    if (todayStr < p.start_date) status = 'upcoming'
    else if (todayStr > p.end_date) status = 'completed'

    events.push({
      id: `cal-prm-${p.id}`,
      title: `[${p.code}] ${p.title}`,
      type: 'promotion',
      startDate: p.start_date,
      endDate: p.end_date,
      status,
      badgeColor: 'bg-emerald-600 text-white border-emerald-700',
    })
  }

  // 3. Scheduled Content Publishing events
  for (const cnt of contents) {
    if (cnt.scheduled_date && cnt.status === 'published') {
      events.push({
        id: `cal-cnt-${cnt.id}`,
        title: `📱 ${cnt.platform.toUpperCase()}: ${cnt.title}`,
        type: 'content_publish',
        startDate: cnt.scheduled_date,
        endDate: cnt.scheduled_date,
        status: 'completed',
        badgeColor: 'bg-purple-600 text-white border-purple-700',
      })
    }
  }

  return events.sort((a, b) => a.startDate.localeCompare(b.startDate))
}

/**
 * Generates CSV Export strings with UTF-8 BOM.
 */
export function generateCampaignPerformanceCsv(stats: CampaignPerformanceStats[]): string {
  const headers = [
    'Campaign Name (ကမ်ပိန်းအမည်)',
    'Code (ကုဒ်)',
    'Status (အခြေအနေ)',
    'Start Date (စတင်ရက်)',
    'End Date (ပြီးဆုံးရက်)',
    'Budget MMK (လျာထားဘတ်ဂျက်)',
    'Conversions (အငှားပြောင်းလဲမှုကြိမ်ရေ)',
    'Attributed Revenue MMK (ရရှိပြီးငှားရမ်းခဝင်ငွေ)',
    'Total Discount Given MMK (ပေးခဲ့သောလျှော့စျေးစုစုပေါင်း)',
    'Net Revenue MMK (အသားတင်ဝင်ငွေ)',
    'New Customers (ဖောက်သည်သစ်)',
    'Returning Customers (ပုံမှန်ဖောက်သည်)',
    'Inquiries (မေးမြန်းမှုများ)',
    'ROI % (အမြတ်ပြန်ရနှုန်း)',
  ]

  const rows = stats.map((s) => [
    `"${s.campaign.name.replace(/"/g, '""')}"`,
    `"${s.campaign.code}"`,
    `"${s.campaign.status}"`,
    s.campaign.start_date,
    s.campaign.end_date,
    s.budget,
    s.conversionCount,
    s.attributedRevenue,
    s.totalDiscountGiven,
    s.netRevenue,
    s.newCustomersCount,
    s.returningCustomersCount,
    s.inquiriesCount,
    `${s.roiPercent}%`,
  ])

  return '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n')
}

export function generatePromotionUsageCsv(usages: PromotionUsage[]): string {
  const headers = [
    'Promotion Code (ပရိုမိုးရှင်းကုဒ်)',
    'Rental ID (အငှားနံပါတ်)',
    'Customer (ဖောက်သည်)',
    'Original Fee MMK (မူလငှားရမ်းခ)',
    'Discount Amount MMK (လျှော့စျေးငွေ)',
    'Final Fee MMK (ပေးချေရမည့်ငှားရမ်းခ)',
    'Applied Date (အသုံးပြုသည့်ရက်စွဲ)',
  ]

  const rows = usages.map((u) => [
    `"${u.promotion?.code || u.promotion_id}"`,
    `"${u.rental_id || '-'}"`,
    `"${u.customer?.name || u.customer_id || '-'}"`,
    u.original_fee,
    u.discount_amount,
    u.final_fee,
    u.applied_at,
  ])

  return '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n')
}

/**
 * Service API facade.
 */
export const marketingService = {
  async getDashboardData(): Promise<MarketingDashboardKPIs> {
    const [campaigns, promotions, usages, rentals, customers] = await Promise.all([
      marketingDal.getCampaigns(),
      marketingDal.getPromotions(true),
      marketingDal.getPromotionUsages(),
      rentalsDal.getRentals(),
      customersDal.getCustomers(),
    ])

    return computeMarketingDashboardKPIs(campaigns, promotions, usages, rentals, customers)
  },

  async getCalendarEvents(): Promise<MarketingCalendarEvent[]> {
    const [campaigns, promotions, contents] = await Promise.all([
      marketingDal.getCampaigns(),
      marketingDal.getPromotions(true),
      marketingDal.getMarketingContents(),
    ])

    return generateMarketingCalendarEvents(campaigns, promotions, contents)
  },
}
