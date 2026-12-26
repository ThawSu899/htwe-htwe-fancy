import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { shouldSkipRemoteFetch } from '@/lib/dal/offlineHelpers'
import { itemsDal } from './items'
import { rentalsDal } from './rentals'
import { customersDal } from './customers'
import { Item, Rental, Customer, Payment, RentalStatus } from '@/types/database'
import { format, parseISO, startOfWeek, endOfWeek, startOfMonth, endOfMonth, isWithinInterval, subDays } from 'date-fns'

type PaymentAmountDate = Pick<Payment, 'amount' | 'paid_at'>
type PaymentAmountType = Pick<Payment, 'amount' | 'type'>
type PaymentSummary = Pick<Payment, 'id' | 'rental_id' | 'amount' | 'paid_at' | 'type' | 'payment_method'>
type RentalSummary = Pick<Rental, 'id' | 'customer_id' | 'rental_fee' | 'status' | 'pickup_date' | 'return_date'>
type RentalDateStatus = Pick<Rental, 'pickup_date' | 'status'>
type RentalItemWithMeta = {
  item_id: string
  rental?: { status?: RentalStatus | null; rental_fee?: number | null; deleted_at?: string | null } | null
}

export interface RentalHistoryRow {
  id: string
  customerName: string
  customerPhone: string
  pickupDate: string
  returnDate: string
  actualReturnDate: string | null
  status: RentalStatus
  rentalFee: number
  paidSum: number
  balance: number
  paymentStatus: 'fully_paid' | 'partially_paid' | 'unpaid'
  itemCount: number
  notes: string
}

export interface MainDashboardKPIs {
  totalItems: number
  availableItems: number
  rentedItems: number
  damagedItems: number
  activeRentals: number
  overdueReturns: number
  totalCustomers: number
  todayRentalCount: number
}

export interface FinancialDashboardKPIs {
  todayRevenue: number
  thisWeekRevenue: number
  thisMonthRevenue: number
  totalCollectedPayments: number
  totalBilledRevenue: number
  outstandingBalances: number
  partialPaymentCount: number
  fullPaymentCount: number
  unpaidCount: number
}

export interface DailyRevenuePoint {
  date: string
  label: string
  revenue: number
  paymentCount: number
}

export interface MonthlyRevenuePoint {
  month: string
  label: string
  revenue: number
  rentalCount: number
}

export interface RentalTrendPoint {
  period: string
  label: string
  bookedCount: number
  completedCount: number
  activeCount: number
}

export interface TopRentedItem {
  itemId: string
  code: string
  name: string
  category: string
  rentCount: number
  totalRevenue: number
  dailyRentPrice: number
  status: string
}

export interface InventoryDistribution {
  available: number
  rented: number
  damaged: number
  total: number
}

export interface PaymentTypeBreakdown {
  type: string
  label: string
  amount: number
  percentage: number
}

export interface FilterOptions {
  startDate?: string
  endDate?: string
  month?: number // 1 - 12
  year?: number
  rentalStatus?: string
  paymentStatus?: 'all' | 'fully_paid' | 'partially_paid' | 'unpaid'
  category?: string
}

export interface DailyBusinessRow {
  date: string
  pickupsCount: number
  returnsCount: number
  cashCollected: number
  newRentalsBilled: number
}

export interface MonthlyBusinessRow {
  month: string
  monthLabel: string
  totalRentals: number
  cashCollected: number
  billedRevenue: number
  completionRate: number
}

export interface CustomerRentalHistoryRow {
  customerId: string
  customerName: string
  phone: string
  totalRentals: number
  totalSpent: number
  totalPaid: number
  outstandingBalance: number
  flagged: boolean
  lastRentalDate: string | null
}

export interface OutstandingBalanceRow {
  rentalId: string
  customerId: string
  customerName: string
  phone: string
  pickupDate: string
  returnDate: string
  status: RentalStatus
  rentalFee: number
  paidAmount: number
  balanceDue: number
}

export interface InventoryReportRow {
  itemId: string
  code: string
  name: string
  category: string
  pieces: number
  dailyRentPrice: number
  status: string
  timesRented: number
  totalRevenueGenerated: number
}

/**
 * Returns YYYY-MM-DD string according to Myanmar Timezone (UTC+06:30)
 */
export function getMyanmarDateStr(date: Date = new Date()): string {
  const utc = date.getTime() + date.getTimezoneOffset() * 60000
  const myanmarDate = new Date(utc + 6.5 * 3600000)
  return format(myanmarDate, 'yyyy-MM-dd')
}

export function getMyanmarDateTime(date: Date = new Date()): Date {
  const utc = date.getTime() + date.getTimezoneOffset() * 60000
  return new Date(utc + 6.5 * 3600000)
}

export const analyticsDal = {
  /**
   * 1. MAIN DASHBOARD KPIS
   */
  async getMainDashboardKPIs(): Promise<MainDashboardKPIs> {
    const todayMm = getMyanmarDateStr()

    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const [itemsRes, rentalsRes, customersRes] = await Promise.all([
          supabase.from('items').select('id, status').is('deleted_at', null),
          supabase
            .from('rentals')
            .select('id, status, pickup_date, return_date')
            .is('deleted_at', null),
          supabase.from('customers').select('id', { count: 'exact', head: true }).is('deleted_at', null),
        ])

        const items = itemsRes.data || []
        const rentals = rentalsRes.data || []
        const totalCustomers = customersRes.count || 0

        const totalItems = items.length
        const availableItems = items.filter(
          (i) => i.status === 'available' || (i.status === 'in_shop')
        ).length
        const rentedItems = items.filter((i) => i.status === 'rented').length
        const damagedItems = items.filter((i) => i.status === 'damaged').length

        const activeRentals = rentals.filter(
          (r) => r.status === 'booked' || r.status === 'picked_up'
        ).length

        const overdueReturns = rentals.filter(
          (r) => r.status === 'picked_up' && r.return_date < todayMm
        ).length

        const todayRentalCount = rentals.filter(
          (r) =>
            r.pickup_date === todayMm &&
            r.status !== 'cancelled' &&
            r.status !== 'pending_conflict'
        ).length

        return {
          totalItems,
          availableItems,
          rentedItems,
          damagedItems,
          activeRentals,
          overdueReturns,
          totalCustomers,
          todayRentalCount,
        }
      } catch (err) {
        console.warn('[analyticsDal] Supabase query failed, using local cache:', err)
      }
    }

    // Fallback using DALs
    const items = await itemsDal.getItems('owner')
    const rentals = await rentalsDal.getRentals()
    const customers = await customersDal.getCustomers()

    return {
      totalItems: items.length,
      availableItems: items.filter((i) => i.status === 'available' || (i.status === 'in_shop')).length,
      rentedItems: items.filter((i) => i.status === 'rented').length,
      damagedItems: items.filter((i) => i.status === 'damaged').length,
      activeRentals: rentals.filter((r) => r.status === 'booked' || r.status === 'picked_up').length,
      overdueReturns: rentals.filter((r) => r.status === 'picked_up' && r.return_date < todayMm).length,
      totalCustomers: customers.length,
      todayRentalCount: rentals.filter(
        (r) => r.pickup_date === todayMm && r.status !== 'cancelled' && r.status !== 'pending_conflict'
      ).length,
    }
  },

  /**
   * 2. FINANCIAL DASHBOARD KPIS (MMK, Cash Only, Zero Late Fee, Zero Deposit)
   * Strictly based on actual payment records.
   */
  async getFinancialKPIs(filters?: FilterOptions): Promise<FinancialDashboardKPIs> {
    const todayMm = getMyanmarDateStr()
    const nowMm = getMyanmarDateTime()

    // Week range (Monday - Sunday) in Myanmar time
    const weekStartStr = format(startOfWeek(nowMm, { weekStartsOn: 1 }), 'yyyy-MM-dd')
    const weekEndStr = format(endOfWeek(nowMm, { weekStartsOn: 1 }), 'yyyy-MM-dd')

    // Month range in Myanmar time
    const monthStartStr = format(startOfMonth(nowMm), 'yyyy-MM-dd')
    const monthEndStr = format(endOfMonth(nowMm), 'yyyy-MM-dd')

    let allPayments: PaymentSummary[] = []
    let allRentals: RentalSummary[] = []

    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const [payRes, rentRes] = await Promise.all([
          supabase
            .from('payments')
            .select('id, rental_id, amount, paid_at, type, payment_method')
            .is('deleted_at', null),
          supabase
            .from('rentals')
            .select('id, customer_id, rental_fee, status, pickup_date, return_date')
            .is('deleted_at', null),
        ])
        allPayments = payRes.data || []
        allRentals = rentRes.data || []
      } catch (err) {
        console.warn('[analyticsDal] Supabase query for financials failed:', err)
      }
    }

    if (allPayments.length === 0 && allRentals.length === 0) {
      const rentals = await rentalsDal.getRentals()
      allRentals = rentals
      allPayments = rentals.flatMap((r) => r.payments || [])
    }

    // Map payments sum per rental
    const paidPerRental = new Map<string, number>()
    let totalCollectedPayments = 0
    let todayRevenue = 0
    let thisWeekRevenue = 0
    let thisMonthRevenue = 0

    for (const p of allPayments) {
      const amt = Number(p.amount) || 0
      totalCollectedPayments += amt

      const paidDate = p.paid_at ? format(parseISO(p.paid_at), 'yyyy-MM-dd') : ''

      if (paidDate === todayMm) {
        todayRevenue += amt
      }
      if (paidDate >= weekStartStr && paidDate <= weekEndStr) {
        thisWeekRevenue += amt
      }
      if (paidDate >= monthStartStr && paidDate <= monthEndStr) {
        thisMonthRevenue += amt
      }

      if (p.rental_id) {
        paidPerRental.set(p.rental_id, (paidPerRental.get(p.rental_id) || 0) + amt)
      }
    }

    // Compute billings and balances from non-cancelled, non-conflict rentals
    let totalBilledRevenue = 0
    let outstandingBalances = 0
    let partialPaymentCount = 0
    let fullPaymentCount = 0
    let unpaidCount = 0

    for (const r of allRentals) {
      if (r.status === 'cancelled' || r.status === 'pending_conflict') continue

      const fee = Number(r.rental_fee) || 0
      const paid = paidPerRental.get(r.id) || 0
      totalBilledRevenue += fee

      const diff = fee - paid
      if (diff > 0) {
        outstandingBalances += diff
      }

      if (paid === 0) {
        unpaidCount++
      } else if (paid < fee) {
        partialPaymentCount++
      } else {
        fullPaymentCount++
      }
    }

    return {
      todayRevenue,
      thisWeekRevenue,
      thisMonthRevenue,
      totalCollectedPayments,
      totalBilledRevenue,
      outstandingBalances,
      partialPaymentCount,
      fullPaymentCount,
      unpaidCount,
    }
  },

  /**
   * 3. DAILY REVENUE CHART DATA (Last 14 or 30 days)
   */
  async getDailyRevenueChart(days = 14): Promise<DailyRevenuePoint[]> {
    const points: DailyRevenuePoint[] = []
    const nowMm = getMyanmarDateTime()

    // Initialize days map
    const dayMap = new Map<string, { revenue: number; count: number }>()
    for (let i = days - 1; i >= 0; i--) {
      const d = subDays(nowMm, i)
      const dStr = format(d, 'yyyy-MM-dd')
      dayMap.set(dStr, { revenue: 0, count: 0 })
    }

    let payments: PaymentAmountDate[] = []
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data } = await supabase
          .from('payments')
          .select('amount, paid_at')
          .is('deleted_at', null)
        payments = data || []
      } catch (err) {
        console.warn(err)
      }
    }

    if (payments.length === 0) {
      const rentals = await rentalsDal.getRentals()
      payments = rentals.flatMap((r) => r.payments || [])
    }

    for (const p of payments) {
      if (!p.paid_at) continue
      const dStr = format(parseISO(p.paid_at), 'yyyy-MM-dd')
      if (dayMap.has(dStr)) {
        const current = dayMap.get(dStr)!
        current.revenue += Number(p.amount) || 0
        current.count += 1
      }
    }

    Array.from(dayMap.entries()).forEach(([date, val]) => {
      // E.g. '11/25'
      const label = format(parseISO(date), 'MM/dd')
      points.push({
        date,
        label,
        revenue: val.revenue,
        paymentCount: val.count,
      })
    })

    return points
  },

  /**
   * 4. MONTHLY REVENUE CHART DATA (Current Year 12 Months)
   */
  async getMonthlyRevenueChart(year: number = new Date().getFullYear()): Promise<MonthlyRevenuePoint[]> {
    const monthNames = ['ဇန်', 'ဖေ', 'မတ်', 'ဧပြီ', 'မေ', 'ဇွန်', 'ဇူ', 'ဩဂုတ်', 'စက်', 'အောက်', 'နို', 'ဒီ']
    const monthMap = new Map<number, { revenue: number; rentals: number }>()

    for (let m = 1; m <= 12; m++) {
      monthMap.set(m, { revenue: 0, rentals: 0 })
    }

    let payments: PaymentAmountDate[] = []
    let rentals: RentalDateStatus[] = []

    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const [pRes, rRes] = await Promise.all([
          supabase.from('payments').select('amount, paid_at').is('deleted_at', null),
          supabase.from('rentals').select('pickup_date, status').is('deleted_at', null),
        ])
        payments = pRes.data || []
        rentals = rRes.data || []
      } catch (err) {
        console.warn(err)
      }
    }

    if (payments.length === 0 && rentals.length === 0) {
      const localRentals = await rentalsDal.getRentals()
      rentals = localRentals
      payments = localRentals.flatMap((r) => r.payments || [])
    }

    for (const p of payments) {
      if (!p.paid_at) continue
      const pDate = parseISO(p.paid_at)
      if (pDate.getFullYear() === year) {
        const m = pDate.getMonth() + 1
        const entry = monthMap.get(m)
        if (entry) entry.revenue += Number(p.amount) || 0
      }
    }

    for (const r of rentals) {
      if (r.status === 'cancelled' || r.status === 'pending_conflict') continue
      if (!r.pickup_date) continue
      const rDate = parseISO(r.pickup_date)
      if (rDate.getFullYear() === year) {
        const m = rDate.getMonth() + 1
        const entry = monthMap.get(m)
        if (entry) entry.rentals += 1
      }
    }

    const points: MonthlyRevenuePoint[] = []
    for (let m = 1; m <= 12; m++) {
      const entry = monthMap.get(m)!
      points.push({
        month: `${year}-${String(m).padStart(2, '0')}`,
        label: monthNames[m - 1],
        revenue: entry.revenue,
        rentalCount: entry.rentals,
      })
    }

    return points
  },

  /**
   * 5. TOP FREQUENTLY RENTED JEWELRY
   */
  async getTopRentedJewelry(limit = 6): Promise<TopRentedItem[]> {
    let items: Item[] = []
    let rentalItems: RentalItemWithMeta[] = []

    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const [iRes, riRes] = await Promise.all([
          supabase.from('items').select('*').is('deleted_at', null),
          supabase
            .from('rental_items')
            .select('item_id, rental:rentals(status, rental_fee, deleted_at)'),
        ])
        items = (iRes.data || []) as Item[]
        rentalItems = (riRes.data || []) as RentalItemWithMeta[]
      } catch (err) {
        console.warn(err)
      }
    }

    if (items.length === 0) {
      items = await itemsDal.getItems('owner')
      const allR = await rentalsDal.getRentals()
      rentalItems = allR.flatMap((r) =>
        (r.rental_items || []).map((ri) => ({
          item_id: ri.item_id,
          rental: { status: r.status, rental_fee: r.rental_fee, deleted_at: r.deleted_at },
        }))
      )
    }

    const countMap = new Map<string, { rentCount: number; totalRevenue: number }>()

    for (const ri of rentalItems) {
      if (!ri.rental || ri.rental.deleted_at || ri.rental.status === 'cancelled') continue
      const current = countMap.get(ri.item_id) || { rentCount: 0, totalRevenue: 0 }
      current.rentCount += 1
      countMap.set(ri.item_id, current)
    }

    const results: TopRentedItem[] = items.map((item) => {
      const stats = countMap.get(item.id) || { rentCount: 0, totalRevenue: 0 }
      return {
        itemId: item.id,
        code: item.code,
        name: item.name,
        category: item.set_group || 'အခြား',
        rentCount: stats.rentCount,
        totalRevenue: stats.rentCount * Number(item.daily_rent_price || 0),
        dailyRentPrice: Number(item.daily_rent_price || 0),
        status: item.status,
      }
    })

    results.sort((a, b) => b.rentCount - a.rentCount || b.totalRevenue - a.totalRevenue)
    return results.slice(0, limit)
  },

  /**
   * 6. INVENTORY STATUS DISTRIBUTION
   */
  async getInventoryDistribution(): Promise<InventoryDistribution> {
    const items = await itemsDal.getItems('owner')
    const available = items.filter((i) => i.status === 'available' || (i.status === 'in_shop')).length
    const rented = items.filter((i) => i.status === 'rented').length
    const damaged = items.filter((i) => i.status === 'damaged').length

    return {
      available,
      rented,
      damaged,
      total: items.length,
    }
  },

  /**
   * 7. PAYMENT TYPE BREAKDOWN
   */
  async getPaymentTypeBreakdown(): Promise<PaymentTypeBreakdown[]> {
    let payments: PaymentAmountType[] = []
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data } = await supabase
          .from('payments')
          .select('amount, type')
          .is('deleted_at', null)
        payments = data || []
      } catch (err) {
        console.warn(err)
      }
    }

    if (payments.length === 0) {
      const rentals = await rentalsDal.getRentals()
      payments = rentals.flatMap((r) => r.payments || [])
    }

    let advanceSum = 0
    let balanceSum = 0
    let damageSum = 0
    let total = 0

    for (const p of payments) {
      const amt = Number(p.amount) || 0
      total += amt
      if (p.type === 'advance') advanceSum += amt
      else if (p.type === 'damage_compensation') damageSum += amt
      else balanceSum += amt
    }

    if (total === 0) {
      return [
        { type: 'advance', label: 'စရန်ငွေ (Advance)', amount: 0, percentage: 0 },
        { type: 'balance', label: 'လက်ကျန်ငွေ (Balance)', amount: 0, percentage: 0 },
        { type: 'damage_compensation', label: 'ပျက်စီးကြေး (Damage)', amount: 0, percentage: 0 },
      ]
    }

    return [
      {
        type: 'advance',
        label: 'စရန်ငွေ (Advance)',
        amount: advanceSum,
        percentage: Math.round((advanceSum / total) * 100),
      },
      {
        type: 'balance',
        label: 'လက်ကျန်ငွေ (Balance)',
        amount: balanceSum,
        percentage: Math.round((balanceSum / total) * 100),
      },
      {
        type: 'damage_compensation',
        label: 'ပျက်စီးကြေး (Damage)',
        amount: damageSum,
        percentage: Math.round((damageSum / total) * 100),
      },
    ]
  },

  /**
   * 8. COMPREHENSIVE REPORTS GENERATION
   */

  // A. Daily Business Report
  async getDailyBusinessReport(startDate?: string, endDate?: string): Promise<DailyBusinessRow[]> {
    const end = endDate || getMyanmarDateStr()
    const start = startDate || format(subDays(parseISO(end), 14), 'yyyy-MM-dd')

    const [rentals, payments] = await Promise.all([
      rentalsDal.getRentals(),
      isSupabaseConfigured() && !shouldSkipRemoteFetch()
        ? supabase.from('payments').select('*').is('deleted_at', null).then((res) => res.data || [])
        : Promise.resolve([]),
    ])

    const dayMap = new Map<string, DailyBusinessRow>()
    let cur = parseISO(start)
    const endD = parseISO(end)

    while (cur <= endD) {
      const dStr = format(cur, 'yyyy-MM-dd')
      dayMap.set(dStr, {
        date: dStr,
        pickupsCount: 0,
        returnsCount: 0,
        cashCollected: 0,
        newRentalsBilled: 0,
      })
      cur = new Date(cur.getTime() + 24 * 3600 * 1000)
    }

    for (const r of rentals) {
      if (r.deleted_at || r.status === 'cancelled' || r.status === 'pending_conflict') continue

      if (r.pickup_date && dayMap.has(r.pickup_date)) {
        const row = dayMap.get(r.pickup_date)!
        row.pickupsCount += 1
        row.newRentalsBilled += Number(r.rental_fee) || 0
      }

      if (r.actual_return_date && dayMap.has(r.actual_return_date)) {
        const row = dayMap.get(r.actual_return_date)!
        row.returnsCount += 1
      }
    }

    const payList = payments.length > 0 ? payments : rentals.flatMap((r) => r.payments || [])
    for (const p of payList) {
      if (!p.paid_at) continue
      const dStr = format(parseISO(p.paid_at), 'yyyy-MM-dd')
      if (dayMap.has(dStr)) {
        const row = dayMap.get(dStr)!
        row.cashCollected += Number(p.amount) || 0
      }
    }

    return Array.from(dayMap.values()).reverse()
  },

  // B. Monthly Business Report
  async getMonthlyBusinessReport(year: number = new Date().getFullYear()): Promise<MonthlyBusinessRow[]> {
    const monthNames = ['ဇန်နဝါရီ', 'ဖေဖော်ဝါရီ', 'မတ်', 'ဧပြီ', 'မေ', 'ဇွန်', 'ဇူလိုင်', 'ဩဂုတ်', 'စက်တင်ဘာ', 'အောက်တိုဘာ', 'နိုဝင်ဘာ', 'ဒီဇင်ဘာ']
    const rows: MonthlyBusinessRow[] = []

    const rentals = await rentalsDal.getRentals()
    const payList = rentals.flatMap((r) => r.payments || [])

    for (let m = 1; m <= 12; m++) {
      const mStr = `${year}-${String(m).padStart(2, '0')}`
      let totalRentals = 0
      let billedRevenue = 0
      let completedRentals = 0
      let cashCollected = 0

      for (const r of rentals) {
        if (r.deleted_at || r.status === 'cancelled' || r.status === 'pending_conflict') continue
        if (r.pickup_date && r.pickup_date.startsWith(mStr)) {
          totalRentals += 1
          billedRevenue += Number(r.rental_fee) || 0
          if (r.status === 'returned') {
            completedRentals += 1
          }
        }
      }

      for (const p of payList) {
        if (p.paid_at && p.paid_at.startsWith(mStr)) {
          cashCollected += Number(p.amount) || 0
        }
      }

      const completionRate = totalRentals > 0 ? Math.round((completedRentals / totalRentals) * 100) : 0

      rows.push({
        month: mStr,
        monthLabel: `${year} ${monthNames[m - 1]}`,
        totalRentals,
        cashCollected,
        billedRevenue,
        completionRate,
      })
    }

    return rows.reverse()
  },

  // C. Rental History Report with Filters
  async getRentalHistoryReport(filters?: FilterOptions): Promise<RentalHistoryRow[]> {
    let rentals = await rentalsDal.getRentals()

    if (filters?.startDate) {
      rentals = rentals.filter((r) => r.pickup_date >= filters.startDate!)
    }
    if (filters?.endDate) {
      rentals = rentals.filter((r) => r.pickup_date <= filters.endDate!)
    }
    if (filters?.year) {
      const yStr = String(filters.year)
      rentals = rentals.filter((r) => r.pickup_date.startsWith(yStr))
    }
    if (filters?.month && filters?.year) {
      const ymStr = `${filters.year}-${String(filters.month).padStart(2, '0')}`
      rentals = rentals.filter((r) => r.pickup_date.startsWith(ymStr))
    }
    if (filters?.rentalStatus && filters.rentalStatus !== 'all') {
      rentals = rentals.filter((r) => r.status === filters.rentalStatus)
    }

    return rentals.map((r) => {
      const paidSum = (r.payments || []).reduce((sum, p) => sum + Number(p.amount || 0), 0)
      const fee = Number(r.rental_fee) || 0
      const balance = Math.max(0, fee - paidSum)

      let pStatus: 'fully_paid' | 'partially_paid' | 'unpaid' = 'unpaid'
      if (paidSum >= fee) pStatus = 'fully_paid'
      else if (paidSum > 0) pStatus = 'partially_paid'

      return {
        id: r.id,
        customerName: r.customer?.name || 'မသိရှိ',
        customerPhone: r.customer?.phone || '-',
        pickupDate: r.pickup_date,
        returnDate: r.return_date,
        actualReturnDate: r.actual_return_date || null,
        status: r.status,
        rentalFee: fee,
        paidSum,
        balance,
        paymentStatus: pStatus,
        itemCount: (r.rental_items || []).length,
        notes: r.notes || '-',
      }
    }).filter((row) => {
      if (filters?.paymentStatus && filters.paymentStatus !== 'all') {
        return row.paymentStatus === filters.paymentStatus
      }
      return true
    })
  },

  // D. Customer Rental History Report
  async getCustomerRentalHistoryReport(): Promise<CustomerRentalHistoryRow[]> {
    const [customers, rentals] = await Promise.all([
      customersDal.getCustomers(),
      rentalsDal.getRentals(),
    ])

    return customers.map((c) => {
      const custRentals = rentals.filter(
        (r) => r.customer_id === c.id && r.status !== 'cancelled' && r.status !== 'pending_conflict'
      )

      let totalSpent = 0
      let totalPaid = 0
      let lastPickup: string | null = null

      for (const r of custRentals) {
        totalSpent += Number(r.rental_fee) || 0
        const pPaid = (r.payments || []).reduce((sum, p) => sum + Number(p.amount || 0), 0)
        totalPaid += pPaid
        if (!lastPickup || r.pickup_date > lastPickup) {
          lastPickup = r.pickup_date
        }
      }

      return {
        customerId: c.id,
        customerName: c.name,
        phone: c.phone,
        totalRentals: custRentals.length,
        totalSpent,
        totalPaid,
        outstandingBalance: Math.max(0, totalSpent - totalPaid),
        flagged: c.flagged,
        lastRentalDate: lastPickup,
      }
    }).sort((a, b) => b.totalSpent - a.totalSpent)
  },

  // E. Outstanding Balance Report
  async getOutstandingBalanceReport(): Promise<OutstandingBalanceRow[]> {
    const rentals = await rentalsDal.getRentals()
    const rows: OutstandingBalanceRow[] = []

    for (const r of rentals) {
      if (r.deleted_at || r.status === 'cancelled' || r.status === 'pending_conflict') continue

      const fee = Number(r.rental_fee) || 0
      const paid = (r.payments || []).reduce((sum, p) => sum + Number(p.amount || 0), 0)
      const balanceDue = fee - paid

      if (balanceDue > 0) {
        rows.push({
          rentalId: r.id,
          customerId: r.customer_id,
          customerName: r.customer?.name || 'ဖောက်သည်',
          phone: r.customer?.phone || '-',
          pickupDate: r.pickup_date,
          returnDate: r.return_date,
          status: r.status,
          rentalFee: fee,
          paidAmount: paid,
          balanceDue,
        })
      }
    }

    return rows.sort((a, b) => b.balanceDue - a.balanceDue)
  },

  // F. Inventory Performance Report
  async getInventoryReport(categoryFilter?: string): Promise<InventoryReportRow[]> {
    let items = await itemsDal.getItems('owner')
    const rentals = await rentalsDal.getRentals()

    if (categoryFilter && categoryFilter !== 'all') {
      items = items.filter((i) => (i.set_group || 'အခြား') === categoryFilter)
    }

    // Count usage per item
    const itemUsageMap = new Map<string, { count: number; revenue: number }>()

    for (const r of rentals) {
      if (r.deleted_at || r.status === 'cancelled' || r.status === 'pending_conflict') continue

      for (const ri of r.rental_items || []) {
        const cur = itemUsageMap.get(ri.item_id) || { count: 0, revenue: 0 }
        cur.count += 1
        itemUsageMap.set(ri.item_id, cur)
      }
    }

    return items.map((i) => {
      const stats = itemUsageMap.get(i.id) || { count: 0, revenue: 0 }
      const revenue = stats.count * Number(i.daily_rent_price || 0)
      return {
        itemId: i.id,
        code: i.code,
        name: i.name,
        category: i.set_group || 'အခြား',
        pieces: i.pieces_count || 1,
        dailyRentPrice: Number(i.daily_rent_price) || 0,
        status: i.status,
        timesRented: stats.count,
        totalRevenueGenerated: revenue,
      }
    }).sort((a, b) => b.timesRented - a.timesRented || b.totalRevenueGenerated - a.totalRevenueGenerated)
  },
}
