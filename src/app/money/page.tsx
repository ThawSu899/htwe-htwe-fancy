'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '@/context/AppContext'
import { mm } from '@/lib/i18n/mm'
import {
  analyticsDal,
  FinancialDashboardKPIs,
  DailyRevenuePoint,
  MonthlyRevenuePoint,
  TopRentedItem,
  InventoryDistribution,
  PaymentTypeBreakdown,
  DailyBusinessRow,
  MonthlyBusinessRow,
  CustomerRentalHistoryRow,
  OutstandingBalanceRow,
  InventoryReportRow,
  FilterOptions,
} from '@/lib/dal/analytics'
import { repairsDal } from '@/lib/dal/repairs'
import { itemsDal } from '@/lib/dal/items'
import { Item, ItemStaffView, Payment } from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { format, parseISO } from 'date-fns'
import {
  DailyRevenueChart,
  MonthlyRevenueChart,
  TopRentedJewelryChart,
  InventoryDistributionChart,
  PaymentTypeBreakdownChart,
} from '@/components/charts/DashboardCharts'
import {
  Coins,
  Wrench,
  TrendingUp,
  AlertCircle,
  Plus,
  X,
  Package,
  Clock,
  AlertOctagon,
  CheckCircle2,
  Receipt,
  FileText,
  BarChart3,
  Calendar,
  Filter,
  RefreshCw,
  Phone,
  ShieldCheck,
  ArrowUpRight,
  Sparkles,
} from 'lucide-react'

function formatMMK(amount: number): string {
  return new Intl.NumberFormat('en-US').format(Math.round(amount)) + ' MMK'
}

function formatNum(n: number): string {
  return new Intl.NumberFormat('en-US').format(n)
}

export default function MoneyPage() {
  const { formatDate } = useApp()
  const [activeTab, setActiveTab] = useState<'analytics' | 'reports' | 'payments' | 'repairs'>('analytics')
  const [activeReport, setActiveReport] = useState<'daily' | 'monthly' | 'rentals' | 'customers' | 'balances' | 'inventory'>('daily')

  // Loading & Financial KPIs
  const [loading, setLoading] = useState(true)
  const [financialKPIs, setFinancialKPIs] = useState<FinancialDashboardKPIs>({
    todayRevenue: 0,
    thisWeekRevenue: 0,
    thisMonthRevenue: 0,
    totalCollectedPayments: 0,
    totalBilledRevenue: 0,
    outstandingBalances: 0,
    partialPaymentCount: 0,
    fullPaymentCount: 0,
    unpaidCount: 0,
  })

  // Chart datasets
  const [dailyChart, setDailyChart] = useState<DailyRevenuePoint[]>([])
  const [monthlyChart, setMonthlyChart] = useState<MonthlyRevenuePoint[]>([])
  const [topItems, setTopItems] = useState<TopRentedItem[]>([])
  const [invDist, setInvDist] = useState<InventoryDistribution>({ available: 0, rented: 0, damaged: 0, total: 0 })
  const [paymentBreakdown, setPaymentBreakdown] = useState<PaymentTypeBreakdown[]>([])

  // Raw Payments list
  const [payments, setPayments] = useState<any[]>([])
  const [paymentPage, setPaymentPage] = useState(1)
  const paymentPageSize = 25

  const totalPaymentPages = Math.ceil(payments.length / paymentPageSize) || 1
  const paginatedPayments = payments.slice(
    (paymentPage - 1) * paymentPageSize,
    paymentPage * paymentPageSize
  )

  // Filter States
  const [filters, setFilters] = useState<FilterOptions>({
    startDate: '',
    endDate: '',
    month: undefined,
    year: new Date().getFullYear(),
    rentalStatus: 'all',
    paymentStatus: 'all',
    category: 'all',
  })

  // Report Data States
  const [dailyReport, setDailyReport] = useState<DailyBusinessRow[]>([])
  const [monthlyReport, setMonthlyReport] = useState<MonthlyBusinessRow[]>([])
  const [rentalHistoryReport, setRentalHistoryReport] = useState<any[]>([])
  const [customerReport, setCustomerReport] = useState<CustomerRentalHistoryRow[]>([])
  const [balanceReport, setBalanceReport] = useState<OutstandingBalanceRow[]>([])
  const [inventoryReport, setInventoryReport] = useState<InventoryReportRow[]>([])

  // Repair Modal state
  const [items, setItems] = useState<(Item | ItemStaffView)[]>([])
  const [isRepairModalOpen, setIsRepairModalOpen] = useState(false)
  const [repairItemId, setRepairItemId] = useState('')
  const [repairCost, setRepairCost] = useState<number>(5000)
  const [repairDesc, setRepairDesc] = useState('')

  const filtersRef = useRef(filters)
  filtersRef.current = filters

  // Load All Data
  const loadData = useCallback(async () => {
    const activeFilters = filtersRef.current
    setLoading(true)
    try {
      const [
        kpis,
        dChart,
        mChart,
        topItm,
        iDist,
        pBreakdown,
        dailyRep,
        monthlyRep,
        rentalRep,
        custRep,
        balRep,
        invRep,
        itemsData,
        paymentsRes,
      ] = await Promise.all([
        analyticsDal.getFinancialKPIs({
          ...activeFilters,
          year: filters.year,
          month: filters.month,
          rentalStatus: filters.rentalStatus,
          paymentStatus: filters.paymentStatus,
          category: filters.category,
        }),
        analyticsDal.getDailyRevenueChart(14),
        analyticsDal.getMonthlyRevenueChart(filters.year || new Date().getFullYear()),
        analyticsDal.getTopRentedJewelry(6),
        analyticsDal.getInventoryDistribution(),
        analyticsDal.getPaymentTypeBreakdown(),
        analyticsDal.getDailyBusinessReport(activeFilters.startDate || undefined, activeFilters.endDate || undefined),
        analyticsDal.getMonthlyBusinessReport(filters.year || new Date().getFullYear()),
        analyticsDal.getRentalHistoryReport({
          ...activeFilters,
          year: filters.year,
          month: filters.month,
          rentalStatus: filters.rentalStatus,
          paymentStatus: filters.paymentStatus,
          category: filters.category,
        }),
        analyticsDal.getCustomerRentalHistoryReport(),
        analyticsDal.getOutstandingBalanceReport(),
        analyticsDal.getInventoryReport(filters.category),
        itemsDal.getItems('owner'),
        isSupabaseConfigured()
          ? supabase
              .from('payments')
              .select(`
                id,
                amount,
                payment_method,
                type,
                paid_at,
                idempotency_key,
                rental:rentals (
                  id,
                  customer:customers (
                    name,
                    phone
                  )
                )
              `)
              .is('deleted_at', null)
              .order('paid_at', { ascending: false })
          : Promise.resolve({ data: [] }),
      ])

      setFinancialKPIs(kpis)
      setDailyChart(dChart)
      setMonthlyChart(mChart)
      setTopItems(topItm)
      setInvDist(iDist)
      setPaymentBreakdown(pBreakdown)
      setDailyReport(dailyRep)
      setMonthlyReport(monthlyRep)
      setRentalHistoryReport(rentalRep)
      setCustomerReport(custRep)
      setBalanceReport(balRep)
      setInventoryReport(invRep)
      setItems(itemsData)
      setPayments(paymentsRes.data || [])

      if (itemsData.length > 0) {
        setRepairItemId((prev) => prev || itemsData[0].id)
      }
    } catch (err) {
      console.error('[MoneyPage] Error loading analytics data:', err)
    } finally {
      setLoading(false)
    }
  }, [filters.year, filters.month, filters.rentalStatus, filters.paymentStatus, filters.category])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleApplyDateFilters = () => {
    loadData()
  }

  const handleResetFilters = () => {
    setFilters({
      startDate: '',
      endDate: '',
      month: undefined,
      year: new Date().getFullYear(),
      rentalStatus: 'all',
      paymentStatus: 'all',
      category: 'all',
    })
  }

  const handleAddRepair = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!repairItemId || repairCost <= 0) return

    await repairsDal.addRepair({
      item_id: repairItemId,
      cost: repairCost,
      date: new Date().toISOString().split('T')[0],
      description: repairDesc.trim() || 'ပုံမှန် ပြုပြင်ထိန်းသိမ်းမှု',
    })

    setIsRepairModalOpen(false)
    setRepairCost(5000)
    setRepairDesc('')
    await loadData()
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Brand Hero (Modern Black + Gold) */}
      <div className="bg-gradient-to-r from-stone-950 via-stone-900 to-amber-950 rounded-3xl p-6 text-white shadow-xl border border-amber-800/40 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs uppercase tracking-wider text-amber-400 font-bold font-myanmar flex items-center space-x-1.5">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>{mm.appName} • ဘဏ္ဍာရေးနှင့် ဇယားများ</span>
            </span>
            <h1 className="text-2xl font-bold font-myanmar mt-1 text-white">
              ဘဏ္ဍာရေး စာရင်းနှင့် စီးပွားရေး အစီရင်ခံစာများ
            </h1>
            <p className="text-xs text-stone-300 font-myanmar mt-0.5">
              ငွေသားသီးသန့် (Cash Only) • ဒဏ်ကြေး = 0 • စရန်ငွေသီးသန့် = 0 • MMK သီးသန့်
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setIsRepairModalOpen(true)}
              className="bg-stone-900 hover:bg-stone-850 text-amber-300 border border-amber-600/50 font-bold px-3.5 py-2 rounded-xl text-xs flex items-center space-x-1.5 shadow active:scale-95 transition"
            >
              <Wrench className="w-3.5 h-3.5 text-amber-400" />
              <span className="font-myanmar">ပြုပြင်စရိတ် ထည့်မည်</span>
            </button>
            <button
              onClick={loadData}
              className="p-2 rounded-xl bg-stone-900 hover:bg-stone-850 text-amber-400 border border-amber-700/50 active:scale-95 transition"
              title="အချက်အလက် အသစ်ပြန်တင်မည်"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Public Access Notice Pill */}
        <div className="bg-stone-900/90 border border-amber-900/50 rounded-xl px-3.5 py-2 text-[11px] font-myanmar text-amber-200/90 flex items-center space-x-2">
          <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            <strong>အများပြည်သူသုံး စနစ် (Public Anonymous Access Model):</strong> ဤအစီရင်ခံစာသည် စနစ်အတွင်းရှိ အမှန်တကယ် လက်ခံရရှိထားသော ငွေသားပေးချေမှုမှတ်တမ်းများပေါ်တွင်သာ အခြေခံ၍ အတိအကျ တွက်ချက်ထားပါသည်။
          </span>
        </div>

        {/* Financial KPI Cards (English Digits, MMK) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2 border-t border-stone-800">
          {/* Today's Revenue */}
          <div className="bg-stone-900/90 p-3 rounded-2xl border border-stone-800 shadow-sm hover:border-amber-500/40 transition">
            <span className="text-[11px] text-amber-300 font-myanmar font-semibold block">
              ယနေ့ရငွေ
            </span>
            <span className="text-lg font-extrabold font-sans text-amber-400 mt-1 block truncate">
              {formatMMK(financialKPIs.todayRevenue)}
            </span>
            <span className="text-[10px] text-stone-400 font-sans block">Today&apos;s Revenue</span>
          </div>

          {/* This Week's Revenue */}
          <div className="bg-stone-900/90 p-3 rounded-2xl border border-stone-800 shadow-sm hover:border-amber-500/40 transition">
            <span className="text-[11px] text-amber-300 font-myanmar font-semibold block">
              ယခုအပတ်ရငွေ
            </span>
            <span className="text-lg font-extrabold font-sans text-amber-300 mt-1 block truncate">
              {formatMMK(financialKPIs.thisWeekRevenue)}
            </span>
            <span className="text-[10px] text-stone-400 font-sans block">This Week</span>
          </div>

          {/* This Month's Revenue */}
          <div className="bg-stone-900/90 p-3 rounded-2xl border border-stone-800 shadow-sm hover:border-amber-500/40 transition">
            <span className="text-[11px] text-amber-300 font-myanmar font-semibold block">
              ယခုလရငွေ
            </span>
            <span className="text-lg font-extrabold font-sans text-amber-200 mt-1 block truncate">
              {formatMMK(financialKPIs.thisMonthRevenue)}
            </span>
            <span className="text-[10px] text-stone-400 font-sans block">This Month</span>
          </div>

          {/* Total Collected Payments */}
          <div className="bg-stone-900/90 p-3 rounded-2xl border border-stone-800 shadow-sm hover:border-emerald-500/40 transition">
            <span className="text-[11px] text-emerald-300 font-myanmar font-semibold block">
              ရငွေစုစုပေါင်း
            </span>
            <span className="text-lg font-extrabold font-sans text-emerald-400 mt-1 block truncate">
              {formatMMK(financialKPIs.totalCollectedPayments)}
            </span>
            <span className="text-[10px] text-stone-400 font-sans block">Collected Cash</span>
          </div>

          {/* Outstanding Customer Balances */}
          <div className="bg-stone-900/90 p-3 rounded-2xl border border-stone-800 shadow-sm hover:border-rose-500/40 transition">
            <span className="text-[11px] text-rose-300 font-myanmar font-semibold block">
              ဖောက်သည်ပေးရန်ကျန်
            </span>
            <span className="text-lg font-extrabold font-sans text-rose-400 mt-1 block truncate">
              {formatMMK(financialKPIs.outstandingBalances)}
            </span>
            <span className="text-[10px] text-stone-400 font-sans block">Outstanding Balances</span>
          </div>

          {/* Partial & Unpaid Records Count */}
          <div className="bg-stone-900/90 p-3 rounded-2xl border border-stone-800 shadow-sm hover:border-amber-600/40 transition">
            <span className="text-[11px] text-amber-300 font-myanmar font-semibold block">
              ငွေကျန်စာချုပ်များ
            </span>
            <span className="text-lg font-extrabold font-sans text-amber-300 mt-1 block">
              {formatNum(financialKPIs.partialPaymentCount + financialKPIs.unpaidCount)} ခု
            </span>
            <span className="text-[10px] text-stone-400 font-sans block">Partial / Unpaid</span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-stone-800 pt-1 space-x-1 sm:space-x-2 text-xs font-myanmar overflow-x-auto">
          <button
            onClick={() => setActiveTab('analytics')}
            className={`px-3.5 py-2 rounded-t-xl font-bold flex items-center space-x-1.5 transition whitespace-nowrap ${
              activeTab === 'analytics'
                ? 'bg-amber-500 text-stone-950 shadow'
                : 'text-stone-300 hover:text-white hover:bg-stone-850'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>ဘဏ္ဍာရေးနှင့် ဇယားများ (Analytics)</span>
          </button>

          <button
            onClick={() => setActiveTab('reports')}
            className={`px-3.5 py-2 rounded-t-xl font-bold flex items-center space-x-1.5 transition whitespace-nowrap ${
              activeTab === 'reports'
                ? 'bg-amber-500 text-stone-950 shadow'
                : 'text-stone-300 hover:text-white hover:bg-stone-850'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>စီးပွားရေး အစီရင်ခံစာများ (Reports)</span>
          </button>

          <button
            onClick={() => setActiveTab('payments')}
            className={`px-3.5 py-2 rounded-t-xl font-bold flex items-center space-x-1.5 transition whitespace-nowrap ${
              activeTab === 'payments'
                ? 'bg-amber-500 text-stone-950 shadow'
                : 'text-stone-300 hover:text-white hover:bg-stone-850'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>ငွေပေးချေမှု မှတ်တမ်း ({payments.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('repairs')}
            className={`px-3.5 py-2 rounded-t-xl font-bold flex items-center space-x-1.5 transition whitespace-nowrap ${
              activeTab === 'repairs'
                ? 'bg-amber-500 text-stone-950 shadow'
                : 'text-stone-300 hover:text-white hover:bg-stone-850'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>ပြုပြင်စရိတ်</span>
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      {/* TAB 1: ANALYTICS & CHARTS                                      */}
      {/* ============================================================== */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {/* Row 1 Charts: Daily & Monthly Revenue */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-stone-900/90 border border-stone-800 p-5 rounded-3xl shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-amber-200 font-myanmar flex items-center space-x-2">
                <BarChart3 className="w-4 h-4 text-amber-400" />
                <span>၁။ နေ့စဉ်ရငွေ လမ်းကြောင်း (Daily Revenue - Last 14 Days)</span>
              </h3>
              <DailyRevenueChart data={dailyChart} />
            </div>

            <div className="bg-stone-900/90 border border-stone-800 p-5 rounded-3xl shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-amber-200 font-myanmar flex items-center space-x-2">
                <TrendingUp className="w-4 h-4 text-amber-400" />
                <span>၂။ လစဉ်ရငွေ နှိုင်းယှဉ်ချက် ({filters.year} Monthly Comparison)</span>
              </h3>
              <MonthlyRevenueChart data={monthlyChart} />
            </div>
          </div>

          {/* Row 2 Charts: Top Items & Inventory Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-stone-900/90 border border-stone-800 p-5 rounded-3xl shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-amber-200 font-myanmar flex items-center space-x-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>၃။ လူကြိုက်အများဆုံး ရတနာများ (Most Frequently Rented)</span>
              </h3>
              <TopRentedJewelryChart data={topItems} />
            </div>

            <div className="bg-stone-900/90 border border-stone-800 p-5 rounded-3xl shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-amber-200 font-myanmar flex items-center space-x-2">
                <Package className="w-4 h-4 text-amber-400" />
                <span>၄။ ပစ္စည်းစာရင်း ဖြန့်ကြက်မှု (Inventory Status Distribution)</span>
              </h3>
              <InventoryDistributionChart data={invDist} />
            </div>
          </div>

          {/* Row 3: Payment Type Breakdown */}
          <div className="bg-stone-900/90 border border-stone-800 p-5 rounded-3xl shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-amber-200 font-myanmar flex items-center space-x-2">
              <Receipt className="w-4 h-4 text-amber-400" />
              <span>၅။ ငွေပေးချေမှု အမျိုးအစား ခွဲခြမ်းချက် (Payment Collection Trends)</span>
            </h3>
            <PaymentTypeBreakdownChart data={paymentBreakdown} />
          </div>

          {/* Outstanding Balances Quick Callout */}
          <div className="bg-gradient-to-r from-stone-900 via-rose-950/40 to-stone-900 border border-rose-800/50 p-5 rounded-3xl shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <AlertOctagon className="w-5 h-5 text-rose-400" />
                <h3 className="text-sm font-bold text-rose-200 font-myanmar">
                  ပေးရန်ကျန်ငွေရှိသော အငှားစာချုပ်များ (Outstanding Customer Balances)
                </h3>
              </div>
              <button
                onClick={() => {
                  setActiveTab('reports')
                  setActiveReport('balances')
                }}
                className="text-xs text-rose-300 font-myanmar hover:underline flex items-center space-x-1"
              >
                <span>အပြည့်အစုံကြည့်မည်</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {balanceReport.length === 0 ? (
              <p className="text-xs text-stone-400 font-myanmar py-2">
                လက်ရှိတွင် ပေးရန်ကျန်ငွေရှိသော အငှားစာချုပ် မရှိပါ။
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-1">
                {balanceReport.slice(0, 6).map((b) => (
                  <div
                    key={b.rentalId}
                    className="bg-stone-950/80 p-3 rounded-xl border border-stone-800 flex items-center justify-between"
                  >
                    <div>
                      <h4 className="text-xs font-bold text-amber-100 font-myanmar">
                        {b.customerName}
                      </h4>
                      <p className="text-[10px] text-stone-400 font-sans">
                        ဖုန်း: {b.phone}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-bold text-rose-400 font-sans block">
                        {formatMMK(b.balanceDue)}
                      </span>
                      <span className="text-[10px] text-stone-500 font-sans">
                        {b.pickupDate}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2: BUSINESS REPORTS & FILTERS                              */}
      {/* ============================================================== */}
      {activeTab === 'reports' && (
        <div className="space-y-5">
          {/* Multidimensional Filters Bar */}
          <div className="bg-stone-900/90 border border-stone-800 p-4 rounded-2xl space-y-3">
            <div className="flex items-center justify-between text-xs font-myanmar font-bold text-amber-300">
              <span className="flex items-center space-x-1.5">
                <Filter className="w-4 h-4 text-amber-400" />
                <span>စစ်ထုတ်ရန် စံသတ်မှတ်ချက်များ (Multi-Filter Bar)</span>
              </span>
              <button
                onClick={handleResetFilters}
                className="text-stone-400 hover:text-amber-300 text-[11px] underline"
              >
                ပြန်စတင်မည် (Reset)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs font-myanmar">
              {/* Date Range Start */}
              <div>
                <label className="text-[11px] text-stone-400 block mb-1">မှ (Start Date)</label>
                <input
                  type="date"
                  value={filters.startDate || ''}
                  onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-2.5 py-1.5 text-stone-200 text-xs font-sans focus:border-amber-500 focus:outline-none"
                />
              </div>

              {/* Date Range End */}
              <div>
                <label className="text-[11px] text-stone-400 block mb-1">ထိ (End Date)</label>
                <input
                  type="date"
                  value={filters.endDate || ''}
                  onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-2.5 py-1.5 text-stone-200 text-xs font-sans focus:border-amber-500 focus:outline-none"
                />
              </div>

              {/* Year Selector */}
              <div>
                <label className="text-[11px] text-stone-400 block mb-1">ခုနှစ် (Year)</label>
                <select
                  value={filters.year || 2026}
                  onChange={(e) => setFilters({ ...filters, year: Number(e.target.value) })}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-2.5 py-1.5 text-stone-200 text-xs font-sans focus:border-amber-500 focus:outline-none"
                >
                  <option value={2025}>2025</option>
                  <option value={2026}>2026</option>
                  <option value={2027}>2027</option>
                </select>
              </div>

              {/* Rental Status */}
              <div>
                <label className="text-[11px] text-stone-400 block mb-1">အငှားအခြေအနေ (Status)</label>
                <select
                  value={filters.rentalStatus || 'all'}
                  onChange={(e) => setFilters({ ...filters, rentalStatus: e.target.value })}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-2.5 py-1.5 text-stone-200 text-xs font-myanmar focus:border-amber-500 focus:outline-none"
                >
                  <option value="all">အားလုံး (All)</option>
                  <option value="booked">ကြိုတင်ဘွတ်ကင် (Booked)</option>
                  <option value="picked_up">ထုတ်ယူထားဆဲ (Picked Up)</option>
                  <option value="returned">ပြန်အပ်ပြီး (Returned)</option>
                  <option value="cancelled">ပယ်ဖျက်ပြီး (Cancelled)</option>
                  <option value="pending_conflict">ပဋိပက္ခစောင့်ဆိုင်း (Conflict)</option>
                </select>
              </div>

              {/* Payment Status */}
              <div>
                <label className="text-[11px] text-stone-400 block mb-1">ငွေချေမှု (Payment)</label>
                <select
                  value={filters.paymentStatus || 'all'}
                  onChange={(e) => setFilters({ ...filters, paymentStatus: e.target.value as any })}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-2.5 py-1.5 text-stone-200 text-xs font-myanmar focus:border-amber-500 focus:outline-none"
                >
                  <option value="all">အားလုံး (All)</option>
                  <option value="fully_paid">အပြေချေပြီး (Fully Paid)</option>
                  <option value="partially_paid">တစ်စိတ်တစ်ပိုင်း (Partial)</option>
                  <option value="unpaid">မချေရသေး (Unpaid)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                onClick={handleApplyDateFilters}
                className="bg-amber-600 hover:bg-amber-700 text-stone-950 font-bold px-4 py-1.5 rounded-xl text-xs font-myanmar transition"
              >
                စစ်ထုတ်မည် (Apply Filters)
              </button>
            </div>
          </div>

          {/* Sub-Reports Selector Tabs */}
          <div className="flex space-x-1.5 overflow-x-auto pb-1 text-xs font-myanmar">
            {[
              { id: 'daily', label: '၁။ နေ့စဉ်လုပ်ငန်း အစီရင်ခံစာ' },
              { id: 'monthly', label: '၂။ လစဉ်လုပ်ငန်း အစီရင်ခံစာ' },
              { id: 'rentals', label: '၃။ အငှားမှတ်တမ်း အစီရင်ခံစာ' },
              { id: 'customers', label: '၄။ ဖောက်သည်အလိုက် မှတ်တမ်း' },
              { id: 'balances', label: '၅။ ပေးရန်ကျန်ငွေ အစီရင်ခံစာ' },
              { id: 'inventory', label: '၆။ ပစ္စည်းစွမ်းဆောင်ရည်' },
            ].map((rep) => (
              <button
                key={rep.id}
                onClick={() => setActiveReport(rep.id as any)}
                className={`px-3.5 py-2 rounded-xl font-bold whitespace-nowrap transition ${
                  activeReport === rep.id
                    ? 'bg-amber-500 text-stone-950 shadow-md'
                    : 'bg-stone-900 text-stone-300 hover:bg-stone-850 hover:text-white border border-stone-800'
                }`}
              >
                {rep.label}
              </button>
            ))}
          </div>

          {/* REPORT 1: Daily Business Report */}
          {activeReport === 'daily' && (
            <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-stone-300 font-myanmar">
                <span className="font-bold text-amber-300">နေ့စဉ်လုပ်ငန်း အစီရင်ခံစာ (Daily Business Summary)</span>
                <span>မှတ်တမ်း {dailyReport.length} ခု</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-sans text-stone-300 text-left">
                  <thead className="bg-stone-950 text-amber-300 border-b border-stone-800 font-semibold text-[11px]">
                    <tr>
                      <th className="p-2.5">ရက်စွဲ (Date)</th>
                      <th className="p-2.5 text-center">ထုတ်ပေးမှု (Pickups)</th>
                      <th className="p-2.5 text-center">ပြန်အပ်မှု (Returns)</th>
                      <th className="p-2.5 text-right">အငှားကြေး စုစုပေါင်း (Billed)</th>
                      <th className="p-2.5 text-right">ရရှိငွေသား (Cash Collected)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800/60 font-sans">
                    {dailyReport.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-4 text-center text-stone-500 font-myanmar">
                          သတ်မှတ်ရက်အတွင်း အချက်အလက် မရှိပါ
                        </td>
                      </tr>
                    ) : (
                      dailyReport.map((row) => (
                        <tr key={row.date} className="hover:bg-stone-850/60 transition">
                          <td className="p-2.5 font-bold text-amber-100">{row.date}</td>
                          <td className="p-2.5 text-center">{formatNum(row.pickupsCount)}</td>
                          <td className="p-2.5 text-center">{formatNum(row.returnsCount)}</td>
                          <td className="p-2.5 text-right font-semibold">{formatMMK(row.newRentalsBilled)}</td>
                          <td className="p-2.5 text-right font-bold text-emerald-400">{formatMMK(row.cashCollected)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* REPORT 2: Monthly Business Report */}
          {activeReport === 'monthly' && (
            <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-stone-300 font-myanmar">
                <span className="font-bold text-amber-300">လစဉ်လုပ်ငန်း အစီရင်ခံစာ (Monthly Business Summary)</span>
                <span>{filters.year} ခုနှစ်</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-sans text-stone-300 text-left">
                  <thead className="bg-stone-950 text-amber-300 border-b border-stone-800 font-semibold text-[11px]">
                    <tr>
                      <th className="p-2.5">လအမည် (Month)</th>
                      <th className="p-2.5 text-center">အငှားအကြိမ် (Total Rentals)</th>
                      <th className="p-2.5 text-right">အငှားတန်ဖိုး (Billed Revenue)</th>
                      <th className="p-2.5 text-right">ငွေသားကောက်ခံရရှိငွေ (Cash Collected)</th>
                      <th className="p-2.5 text-center">ပြီးစီးမှု ရာခိုင်နှုန်း (Completion)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800/60 font-sans">
                    {monthlyReport.map((row) => (
                      <tr key={row.month} className="hover:bg-stone-850/60 transition">
                        <td className="p-2.5 font-bold text-amber-100 font-myanmar">{row.monthLabel}</td>
                        <td className="p-2.5 text-center">{formatNum(row.totalRentals)}</td>
                        <td className="p-2.5 text-right font-semibold">{formatMMK(row.billedRevenue)}</td>
                        <td className="p-2.5 text-right font-bold text-emerald-400">{formatMMK(row.cashCollected)}</td>
                        <td className="p-2.5 text-center font-bold text-amber-300">{row.completionRate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* REPORT 3: Rental History Report */}
          {activeReport === 'rentals' && (
            <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-stone-300 font-myanmar">
                <span className="font-bold text-amber-300">အငှားမှတ်တမ်း အစီရင်ခံစာ (Rental History Report)</span>
                <span>ရလဒ် {rentalHistoryReport.length} ခု</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-sans text-stone-300 text-left">
                  <thead className="bg-stone-950 text-amber-300 border-b border-stone-800 font-semibold text-[11px]">
                    <tr>
                      <th className="p-2.5">ဖောက်သည် (Customer)</th>
                      <th className="p-2.5">ထုတ်ရက်/အပ်ရက် (Dates)</th>
                      <th className="p-2.5 text-center">အခြေအနေ (Status)</th>
                      <th className="p-2.5 text-right">အငှားခ (Fee)</th>
                      <th className="p-2.5 text-right">ပေးချေပြီး (Paid)</th>
                      <th className="p-2.5 text-right">ပေးရန်ကျန် (Balance)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800/60 font-sans">
                    {rentalHistoryReport.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-4 text-center text-stone-500 font-myanmar">
                          ကိုက်ညီသော အငှားမှတ်တမ်း မရှိပါ
                        </td>
                      </tr>
                    ) : (
                      rentalHistoryReport.map((row) => (
                        <tr key={row.id} className="hover:bg-stone-850/60 transition">
                          <td className="p-2.5">
                            <span className="font-bold text-amber-100 font-myanmar block">{row.customerName}</span>
                            <span className="text-[10px] text-stone-400 font-sans">{row.customerPhone}</span>
                          </td>
                          <td className="p-2.5 text-[11px]">
                            <div>{row.pickupDate} မှ {row.returnDate}</div>
                            {row.actualReturnDate && (
                              <div className="text-[10px] text-emerald-400">အပ်: {row.actualReturnDate}</div>
                            )}
                          </td>
                          <td className="p-2.5 text-center">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-myanmar bg-stone-950 border border-stone-800">
                              {row.status}
                            </span>
                          </td>
                          <td className="p-2.5 text-right font-semibold">{formatMMK(row.rentalFee)}</td>
                          <td className="p-2.5 text-right font-bold text-emerald-400">{formatMMK(row.paidSum)}</td>
                          <td className="p-2.5 text-right font-bold text-rose-400">{formatMMK(row.balance)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* REPORT 4: Customer Rental History Report */}
          {activeReport === 'customers' && (
            <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-stone-300 font-myanmar">
                <span className="font-bold text-amber-300">ဖောက်သည်အလိုက် ငှားရမ်းမှုမှတ်တမ်း (Customer Rental History)</span>
                <span>စုစုပေါင်း {customerReport.length} ဦး</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-sans text-stone-300 text-left">
                  <thead className="bg-stone-950 text-amber-300 border-b border-stone-800 font-semibold text-[11px]">
                    <tr>
                      <th className="p-2.5">ဖောက်သည်အမည် (Customer)</th>
                      <th className="p-2.5">ဖုန်းနံပါတ် (Phone)</th>
                      <th className="p-2.5 text-center">အငှားအကြိမ်ရေ</th>
                      <th className="p-2.5 text-right">စုစုပေါင်း အငှားတန်ဖိုး</th>
                      <th className="p-2.5 text-right">ပေးချေပြီး စုစုပေါင်း</th>
                      <th className="p-2.5 text-right">လက်ကျန်ပေးရန်ငွေ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800/60 font-sans">
                    {customerReport.map((row) => (
                      <tr key={row.customerId} className="hover:bg-stone-850/60 transition">
                        <td className="p-2.5 font-bold text-amber-100 font-myanmar">
                          {row.customerName}
                          {row.flagged && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded text-[9px] bg-rose-900 text-rose-200">
                              မှတ်ချက်ရှိ
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 text-stone-400 font-sans">{row.phone}</td>
                        <td className="p-2.5 text-center font-bold">{formatNum(row.totalRentals)}</td>
                        <td className="p-2.5 text-right font-semibold">{formatMMK(row.totalSpent)}</td>
                        <td className="p-2.5 text-right font-bold text-emerald-400">{formatMMK(row.totalPaid)}</td>
                        <td className="p-2.5 text-right font-bold text-rose-400">{formatMMK(row.outstandingBalance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* REPORT 5: Outstanding Balance Report */}
          {activeReport === 'balances' && (
            <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-stone-300 font-myanmar">
                <span className="font-bold text-rose-300">ပေးရန်ကျန်ငွေ အစီရင်ခံစာ (Outstanding Balance Report)</span>
                <span className="text-rose-400 font-bold">{balanceReport.length} စာချုပ်</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-sans text-stone-300 text-left">
                  <thead className="bg-stone-950 text-rose-300 border-b border-stone-800 font-semibold text-[11px]">
                    <tr>
                      <th className="p-2.5">ဖောက်သည်အမည်</th>
                      <th className="p-2.5">ဖုန်းနံပါတ်</th>
                      <th className="p-2.5">ရက်စွဲ (Dates)</th>
                      <th className="p-2.5 text-right">အငှားခ</th>
                      <th className="p-2.5 text-right">ပေးပြီး</th>
                      <th className="p-2.5 text-right">ပေးရန်ကျန် (Balance Due)</th>
                      <th className="p-2.5 text-center">အရေးယူဆောင်ရွက်ချက်</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800/60 font-sans">
                    {balanceReport.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-4 text-center text-stone-500 font-myanmar">
                          ပေးရန်ကျန်ငွေရှိသော အငှားစာချုပ် မရှိပါ
                        </td>
                      </tr>
                    ) : (
                      balanceReport.map((row) => (
                        <tr key={row.rentalId} className="hover:bg-stone-850/60 transition">
                          <td className="p-2.5 font-bold text-amber-100 font-myanmar">{row.customerName}</td>
                          <td className="p-2.5 text-stone-300 font-sans">{row.phone}</td>
                          <td className="p-2.5 text-[11px] text-stone-400">
                            {row.pickupDate} မှ {row.returnDate}
                          </td>
                          <td className="p-2.5 text-right font-semibold">{formatMMK(row.rentalFee)}</td>
                          <td className="p-2.5 text-right font-semibold text-stone-300">{formatMMK(row.paidAmount)}</td>
                          <td className="p-2.5 text-right font-bold text-rose-400">{formatMMK(row.balanceDue)}</td>
                          <td className="p-2.5 text-center">
                            {row.phone && (
                              <a
                                href={`tel:${row.phone}`}
                                className="inline-flex items-center space-x-1 bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded-lg text-[10px] font-bold font-myanmar shadow"
                              >
                                <Phone className="w-3 h-3" />
                                <span>ဆက်သွယ်မည်</span>
                              </a>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* REPORT 6: Inventory Performance Report */}
          {activeReport === 'inventory' && (
            <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-stone-300 font-myanmar">
                <span className="font-bold text-amber-300">ပစ္စည်းစာရင်း စွမ်းဆောင်ရည် (Inventory Performance Report)</span>
                <span>စုစုပေါင်း {inventoryReport.length} မျိုး</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-sans text-stone-300 text-left">
                  <thead className="bg-stone-950 text-amber-300 border-b border-stone-800 font-semibold text-[11px]">
                    <tr>
                      <th className="p-2.5">ကုဒ် (Code)</th>
                      <th className="p-2.5">ပစ္စည်းအမည် (Name)</th>
                      <th className="p-2.5">အမျိုးအစား (Category)</th>
                      <th className="p-2.5 text-right">နေ့စဉ်ငှားရမ်းခ</th>
                      <th className="p-2.5 text-center">အခြေအနေ</th>
                      <th className="p-2.5 text-center">ငှားရမ်းမှုအကြိမ်</th>
                      <th className="p-2.5 text-right">ရရှိခဲ့သောရငွေ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800/60 font-sans">
                    {inventoryReport.map((row) => (
                      <tr key={row.itemId} className="hover:bg-stone-850/60 transition">
                        <td className="p-2.5 font-bold text-amber-400 font-sans">{row.code}</td>
                        <td className="p-2.5 font-bold text-amber-100 font-myanmar">{row.name}</td>
                        <td className="p-2.5 text-stone-400 font-myanmar">{row.category}</td>
                        <td className="p-2.5 text-right font-semibold">{formatMMK(row.dailyRentPrice)}</td>
                        <td className="p-2.5 text-center">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-sans ${
                            row.status === 'available' ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' :
                            row.status === 'rented' ? 'bg-amber-950 text-amber-400 border border-amber-800' :
                            'bg-rose-950 text-rose-400 border border-rose-800'
                          }`}>
                            {row.status}
                          </span>
                        </td>
                        <td className="p-2.5 text-center font-bold text-amber-300 font-sans">{formatNum(row.timesRented)}</td>
                        <td className="p-2.5 text-right font-bold text-emerald-400 font-sans">{formatMMK(row.totalRevenueGenerated)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 3: PAYMENT HISTORY                                         */}
      {/* ============================================================== */}
      {activeTab === 'payments' && (
        <div className="bg-stone-900/90 border border-stone-800 rounded-3xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-amber-200 font-myanmar">
                ငွေပေးချေမှု မှတ်တမ်းအားလုံး (Payment History Log)
              </h3>
              <p className="text-xs text-stone-400 font-myanmar mt-0.5">
                ငွေသားသီးသန့် (Cash Payments) • ထပ်နေသောငွေချေမှု မရှိစေရန် Idempotency Key ဖြင့် စိစစ်ထားပါသည်
              </p>
            </div>
            <span className="text-xs font-bold font-sans text-amber-400 bg-stone-950 px-3 py-1.5 rounded-xl border border-stone-800">
              စုစုပေါင်း {payments.length} ခု
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs font-sans text-stone-300 text-left">
              <thead className="bg-stone-950 text-amber-300 border-b border-stone-800 font-semibold text-[11px]">
                <tr>
                  <th className="p-2.5">ပေးချေရက်စွဲ (Paid At)</th>
                  <th className="p-2.5">ဖောက်သည် (Customer)</th>
                  <th className="p-2.5">အမျိုးအစား (Type)</th>
                  <th className="p-2.5">ငွေပေးချေနည်း (Method)</th>
                  <th className="p-2.5">စိစစ်ချက်ကုဒ် (Idempotency Key)</th>
                  <th className="p-2.5 text-right">ငွေပမာဏ (Amount)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-800/60 font-sans">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-stone-500 font-myanmar">
                      ငွေပေးချေမှု မှတ်တမ်း မရှိသေးပါ
                    </td>
                  </tr>
                ) : (
                  paginatedPayments.map((p) => (
                    <tr key={p.id} className="hover:bg-stone-850/60 transition">
                      <td className="p-2.5 font-sans text-stone-300">
                        {p.paid_at ? format(parseISO(p.paid_at), 'yyyy-MM-dd HH:mm') : '-'}
                      </td>
                      <td className="p-2.5">
                        <span className="font-bold text-amber-100 font-myanmar block">
                          {p.rental?.customer?.name || 'ဖောက်သည်'}
                        </span>
                        <span className="text-[10px] text-stone-400 font-sans">
                          {p.rental?.customer?.phone || '-'}
                        </span>
                      </td>
                      <td className="p-2.5">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-sans bg-amber-950/70 border border-amber-800/70 text-amber-300">
                          {p.type}
                        </span>
                      </td>
                      <td className="p-2.5">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-sans bg-emerald-950/70 border border-emerald-800/70 text-emerald-300 font-bold">
                          {p.payment_method || 'cash'}
                        </span>
                      </td>
                      <td className="p-2.5 text-stone-400 text-[10px] font-mono truncate max-w-[120px]">
                        {p.idempotency_key || '-'}
                      </td>
                      <td className="p-2.5 text-right font-extrabold text-amber-300 text-sm">
                        {formatMMK(p.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {totalPaymentPages > 1 && (
            <div className="flex items-center justify-between bg-stone-950 px-4 py-3 rounded-2xl border border-stone-800 text-xs font-myanmar text-stone-400">
              <span>
                စာမျက်နှာ {paymentPage} / {totalPaymentPages} (စုစုပေါင်း {payments.length} ခု)
              </span>
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setPaymentPage((p) => Math.max(1, p - 1))}
                  disabled={paymentPage === 1}
                  className="px-3 py-1.5 rounded-xl border border-stone-800 bg-stone-900 text-amber-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-stone-850"
                >
                  နောက်သို့
                </button>
                <button
                  onClick={() => setPaymentPage((p) => Math.min(totalPaymentPages, p + 1))}
                  disabled={paymentPage === totalPaymentPages}
                  className="px-3 py-1.5 rounded-xl border border-stone-800 bg-stone-900 text-amber-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-stone-850"
                >
                  ရှေ့သို့
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 4: REPAIRS MAINTENANCE                                    */}
      {/* ============================================================== */}
      {activeTab === 'repairs' && (
        <div className="bg-stone-900/90 border border-stone-800 rounded-3xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-amber-200 font-myanmar">
                ရတနာပစ္စည်း ပြုပြင်ထိန်းသိမ်းမှု စရိတ်များ (Repairs)
              </h3>
              <p className="text-xs text-stone-400 font-myanmar mt-0.5">
                ပျက်စီးမှုများ ပြင်ဆင်စရိတ်အား ဆိုင်သုံးစရိတ်အဖြစ် စနစ်တကျ မှတ်တမ်းတင်ထားပါသည်
              </p>
            </div>
            <button
              onClick={() => setIsRepairModalOpen(true)}
              className="bg-amber-600 hover:bg-amber-700 text-stone-950 font-bold px-3.5 py-2 rounded-xl text-xs flex items-center space-x-1.5 shadow active:scale-95 transition"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span className="font-myanmar font-extrabold">အသစ်ထည့်မည်</span>
            </button>
          </div>

          <p className="text-xs text-stone-400 font-myanmar">
            ပစ္စည်းပြုပြင်စရိတ်များသည် ဆိုင်ကုန်ကျစရိတ်များဖြစ်ပြီး ဖောက်သည်များထံမှ ရရှိသော ငွေသားရငွေနှင့် သီးခြားခွဲခြားထားပါသည်။
          </p>
        </div>
      )}

      {/* REPAIR MODAL */}
      {isRepairModalOpen && (
        <div className="fixed inset-0 bg-stone-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-stone-900 border border-amber-800/80 rounded-3xl max-w-md w-full p-6 text-white shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-stone-800 pb-3">
              <h3 className="text-base font-bold text-amber-300 font-myanmar flex items-center space-x-2">
                <Wrench className="w-4 h-4 text-amber-400" />
                <span>ပြုပြင်စရိတ် အသစ်ထည့်မည်</span>
              </h3>
              <button
                onClick={() => setIsRepairModalOpen(false)}
                className="p-1 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddRepair} className="space-y-3.5 text-xs font-myanmar">
              <div>
                <label className="text-stone-300 block mb-1">ပြုပြင်သည့် ပစ္စည်း ရွေးချယ်ပါ</label>
                <select
                  value={repairItemId}
                  onChange={(e) => setRepairItemId(e.target.value)}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-100 focus:border-amber-500 focus:outline-none"
                  required
                >
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.code} - {i.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-stone-300 block mb-1">ကုန်ကျစရိတ် (MMK)</label>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={repairCost}
                  onChange={(e) => setRepairCost(Number(e.target.value))}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-amber-300 font-sans font-bold focus:border-amber-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-stone-300 block mb-1">ပြုပြင်မှု အကြောင်းအရာ</label>
                <textarea
                  value={repairDesc}
                  onChange={(e) => setRepairDesc(e.target.value)}
                  placeholder="ဥပမာ- ချိတ်လဲလှယ်ခြင်း၊ ကျောက်စီခြင်း..."
                  rows={2}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsRepairModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-stone-800 text-stone-300 hover:bg-stone-700 transition"
                >
                  မလုပ်တော့ပါ
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 text-stone-950 font-bold hover:bg-amber-400 transition"
                >
                  သိမ်းဆည်းမည်
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
