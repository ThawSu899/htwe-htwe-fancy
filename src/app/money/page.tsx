'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '@/context/AppContext'
import { mm } from '@/lib/i18n/mm'
import { downloadCsvFile, generatePaymentsCsv } from '@/lib/utils/csv'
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
import { Item, ItemStaffView } from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { format, parseISO } from 'date-fns'
import {
  DailyRevenueChart,
  MonthlyRevenueChart,
  TopRentedJewelryChart,
  InventoryDistributionChart,
  PaymentTypeBreakdownChart,
} from '@/components/charts/DashboardCharts'
import { RepairModal } from '@/components/money/RepairModal'
import { MoneyReportKey, MoneyReportsSection } from '@/components/money/MoneyReportsSection'
import {
  Coins,
  Wrench,
  TrendingUp,
  AlertCircle,
  Plus,
  Package,
  Clock,
  AlertOctagon,
  CheckCircle2,
  Receipt,
  FileText,
  BarChart3,
  Calendar,
  RefreshCw,
  ShieldCheck,
  ArrowUpRight,
  Sparkles,
  Download,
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
  const [activeReport, setActiveReport] = useState<MoneyReportKey>('daily')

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
  const [rentalHistoryReport, setRentalHistoryReport] = useState<
    Awaited<ReturnType<typeof analyticsDal.getRentalHistoryReport>>
  >([])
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
              type="button"
              onClick={() => setIsRepairModalOpen(true)}
              className="bg-stone-900 hover:bg-stone-850 text-amber-300 border border-amber-600/50 font-bold px-3.5 py-2 rounded-xl text-xs flex items-center space-x-1.5 shadow active:scale-95 transition"
            >
              <Wrench className="w-3.5 h-3.5 text-amber-400" />
              <span className="font-myanmar">ပြုပြင်စရိတ် ထည့်မည်</span>
            </button>
            <button
              type="button"
              aria-label="အချက်အလက် အသစ်ပြန်တင်မည်"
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
            type="button"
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
            type="button"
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
            type="button"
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
            type="button"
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
                type="button"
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
        <MoneyReportsSection
          activeReport={activeReport}
          setActiveReport={setActiveReport}
          filters={filters}
          setFilters={setFilters}
          onApplyFilters={handleApplyDateFilters}
          onResetFilters={handleResetFilters}
          dailyReport={dailyReport}
          monthlyReport={monthlyReport}
          rentalHistoryReport={rentalHistoryReport}
          customerReport={customerReport}
          balanceReport={balanceReport}
          inventoryReport={inventoryReport}
          formatMMK={formatMMK}
          formatNum={formatNum}
        />
      )}

      {/* ============================================================== */}
      {/* TAB 3: PAYMENT HISTORY                                         */}
      {/* ============================================================== */}
      {activeTab === 'payments' && (
        <div className="bg-stone-900/90 border border-stone-800 rounded-3xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-amber-200 font-myanmar">
                ငွေပေးချေမှု မှတ်တမ်းအားလုံး (Payment History Log)
              </h3>
              <p className="text-xs text-stone-400 font-myanmar mt-0.5">
                ငွေသားသီးသန့် (Cash Payments) • ထပ်နေသောငွေချေမှု မရှိစေရန် Idempotency Key ဖြင့် စိစစ်ထားပါသည်
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={payments.length === 0}
                aria-label="ငွေပေးချေမှု မှတ်တမ်း CSV ထုတ်မည်"
                onClick={() => {
                  const csv = generatePaymentsCsv(payments)
                  downloadCsvFile(csv, `HtweHtwe_Payments_${new Date().toISOString().slice(0, 10)}.csv`)
                }}
                className="px-3 py-1.5 rounded-xl bg-stone-950 hover:bg-stone-800 border border-amber-600/50 text-amber-200 text-xs font-bold font-myanmar flex items-center space-x-1.5 transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Download className="w-3.5 h-3.5 text-amber-400" />
                <span>CSV ထုတ်မည်</span>
              </button>
              <span className="text-xs font-bold font-sans text-amber-400 bg-stone-950 px-3 py-1.5 rounded-xl border border-stone-800">
                စုစုပေါင်း {payments.length} ခု
              </span>
            </div>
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
                  type="button"
                  onClick={() => setPaymentPage((p) => Math.max(1, p - 1))}
                  disabled={paymentPage === 1}
                  className="px-3 py-1.5 rounded-xl border border-stone-800 bg-stone-900 text-amber-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-stone-850"
                >
                  နောက်သို့
                </button>
                <button
                  type="button"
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
              type="button"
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

      <RepairModal
        isOpen={isRepairModalOpen}
        items={items}
        repairItemId={repairItemId}
        repairCost={repairCost}
        repairDesc={repairDesc}
        setRepairItemId={setRepairItemId}
        setRepairCost={setRepairCost}
        setRepairDesc={setRepairDesc}
        onClose={() => setIsRepairModalOpen(false)}
        onSubmit={handleAddRepair}
      />
    </div>
  )
}
