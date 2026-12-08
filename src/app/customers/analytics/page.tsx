'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useApp } from '@/context/AppContext'
import {
  crmService,
  CrmAnalyticsKPIs,
  DEFAULT_LOYALTY_TIERS,
  DEFAULT_SEGMENTATION_RULES,
} from '@/lib/crm/crmService'
import {
  ChevronLeft,
  BarChart3,
  TrendingUp,
  Users,
  Coins,
  Crown,
  Sparkles,
  Award,
  Star,
  Gem,
  Gift,
  Percent,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Calendar,
} from 'lucide-react'

export default function CustomerAnalyticsPage() {
  const { formatCurrency, formatNumber } = useApp()
  const [analytics, setAnalytics] = useState<CrmAnalyticsKPIs | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const loadAnalytics = async () => {
      setLoading(true)
      try {
        const data = await crmService.getCrmAnalytics()
        setAnalytics(data)
      } catch (err) {
        console.error('Failed to load CRM analytics:', err)
      } finally {
        setLoading(false)
      }
    }
    loadAnalytics()
  }, [])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-3">
        <div className="w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-stone-500 font-myanmar text-sm">CRM စာရင်းအင်း သုံးသပ်ချက်များ တွက်ချက်နေပါသည်...</p>
      </div>
    )
  }

  if (!analytics) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-stone-200">
        <p className="text-sm text-stone-500 font-myanmar">စာရင်းအချက်အလက်များ ရှာမတွေ့ပါ</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Top Breadcrumb */}
      <div className="flex items-center justify-between">
        <Link
          href="/customers"
          className="inline-flex items-center space-x-1 text-sm font-semibold text-stone-600 hover:text-amber-600 transition font-myanmar"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>ဖောက်သည်များ စာရင်းသို့ ပြန်သွားရန်</span>
        </Link>
      </div>

      {/* Header Banner */}
      <div className="bg-stone-950 text-white rounded-2xl p-5 border border-amber-900/40 shadow-xl relative overflow-hidden">
        <div className="relative z-10 space-y-1.5">
          <div className="flex items-center space-x-2">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-amber-500 to-yellow-300 text-stone-950 flex items-center justify-center shadow">
              <BarChart3 className="w-5 h-5 stroke-[2.5]" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold font-myanmar text-amber-100">
              CRM & ရတနာအငှား စီးပွားရေး သုံးသပ်ချက်များ
            </h1>
          </div>
          <p className="text-xs text-amber-300/80 font-myanmar max-w-2xl">
            ဖောက်သည် ထိန်းသိမ်းနိုင်မှု၊ ထပ်မံငှားရမ်းမှုနှုန်း၊ ထိပ်တန်းဖောက်သည်များနှင့် ဝင်ငွေအများဆုံး ရတနာများ
          </p>
        </div>
      </div>

      {/* Core KPI Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {/* Repeat Rental Rate */}
        <div className="bg-white rounded-xl p-4 border border-stone-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-medium font-myanmar">ထပ်မံငှားရမ်းမှုနှုန်း</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-emerald-600 font-myanmar">
            {formatNumber(analytics.repeatRentalRate)}%
          </div>
          <div className="text-[11px] text-stone-400 font-myanmar">
            ဖောက်သည် {formatNumber(analytics.repeatCustomersCount)} ဦး ထပ်မံငှားရမ်းခဲ့သည်
          </div>
        </div>

        {/* Retention Rate */}
        <div className="bg-white rounded-xl p-4 border border-stone-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-medium font-myanmar">ဖောက်သည် ထိန်းသိမ်းနိုင်မှု</span>
            <Users className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-blue-600 font-myanmar">
            {formatNumber(analytics.retentionRate)}%
          </div>
          <div className="text-[11px] text-stone-400 font-myanmar">
            လွန်ခဲ့သော (၆၀) ရက်အတွင်း ငှားရမ်းမှုနှုန်း
          </div>
        </div>

        {/* Average Rental Value */}
        <div className="bg-white rounded-xl p-4 border border-stone-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-medium font-myanmar">ပျမ်းမျှ ငှားရမ်းခ တန်ဖိုး</span>
            <Coins className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-stone-900 font-myanmar">
            {formatCurrency(analytics.averageRentalValue)}
          </div>
          <div className="text-[11px] text-stone-400 font-myanmar">
            တစ်ကြိမ်လျှင် ပျမ်းမျှကျသင့်ငွေ
          </div>
        </div>

        {/* Monthly Rental Growth Rate */}
        <div className="bg-white rounded-xl p-4 border border-stone-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-medium font-myanmar">လစဉ် အငှားတိုးတက်မှု</span>
            <Calendar className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-purple-600 font-myanmar">
            {analytics.monthlyRentalGrowthRate >= 0 ? `+${formatNumber(analytics.monthlyRentalGrowthRate)}%` : `${formatNumber(analytics.monthlyRentalGrowthRate)}%`}
          </div>
          <div className="text-[11px] text-stone-400 font-myanmar">
            ယခင်လနှင့် နှိုင်းယှဉ်ချက်
          </div>
        </div>
      </div>

      {/* Top Active Customers */}
      <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Crown className="w-5 h-5 text-yellow-500" />
            <h3 className="font-bold text-sm sm:text-base text-stone-900 font-myanmar">
              ထိပ်တန်း အငှားအများဆုံး ဖောက်သည်များ (Top Active Customers)
            </h3>
          </div>
          <span className="text-xs text-stone-400 font-myanmar">
            စုစုပေါင်း {formatNumber(analytics.topActiveCustomers.length)} ဦး
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs font-myanmar text-left">
            <thead className="bg-stone-50 text-stone-600 uppercase border-y border-stone-200">
              <tr>
                <th className="py-2.5 px-3">အဆင့်</th>
                <th className="py-2.5 px-3">ဖောက်သည်အမည်</th>
                <th className="py-2.5 px-3">ဖုန်းနံပါတ်</th>
                <th className="py-2.5 px-3 text-center">အငှားကြိမ်ရေ</th>
                <th className="py-2.5 px-3 text-right">စုစုပေါင်းပေးချေငွေ (LTV)</th>
                <th className="py-2.5 px-3 text-right">ကျန်ငွေ</th>
                <th className="py-2.5 px-3 text-center">သစ္စာရှိအဆင့်</th>
                <th className="py-2.5 px-3 text-center">အသေးစိတ်</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {analytics.topActiveCustomers.map((cust, idx) => (
                <tr key={cust.customerId} className="hover:bg-amber-50/50 transition">
                  <td className="py-2.5 px-3 font-bold text-stone-400">#{idx + 1}</td>
                  <td className="py-2.5 px-3 font-bold text-stone-900">{cust.name}</td>
                  <td className="py-2.5 px-3 text-stone-600 font-sans">{cust.phone}</td>
                  <td className="py-2.5 px-3 text-center font-bold text-amber-900">
                    {formatNumber(cust.rentalCount)} ကြိမ်
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-emerald-600">
                    {formatCurrency(cust.totalPaid)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold">
                    {cust.outstandingBalance > 0 ? (
                      <span className="text-rose-600">{formatCurrency(cust.outstandingBalance)}</span>
                    ) : (
                      <span className="text-stone-400">၀ ကျပ်</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                      cust.loyaltyTier === 'platinum' ? 'bg-purple-100 text-purple-800 border-purple-300' :
                      cust.loyaltyTier === 'gold' ? 'bg-yellow-100 text-yellow-800 border-yellow-300' :
                      cust.loyaltyTier === 'silver' ? 'bg-slate-100 text-slate-800 border-slate-300' :
                      'bg-amber-100 text-amber-800 border-amber-300'
                    }`}>
                      {DEFAULT_LOYALTY_TIERS[cust.loyaltyTier].label.split(' ')[0]}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <Link
                      href={`/customers/${cust.customerId}`}
                      className="inline-flex items-center space-x-1 text-amber-700 hover:text-amber-800 font-semibold"
                    >
                      <span>ကြည့်ရန်</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Top Valuable & Frequently Rented Items */}
      <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Gem className="w-5 h-5 text-amber-600" />
            <h3 className="font-bold text-sm sm:text-base text-stone-900 font-myanmar">
              ဝင်ငွေအများဆုံးနှင့် အငှားအများဆုံး ရတနာများ (Most Valuable Rental Items)
            </h3>
          </div>
          <span className="text-xs text-stone-400 font-myanmar">
            ထိပ်တန်း {formatNumber(analytics.topRentedItems.length)} မျိုး
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs font-myanmar text-left">
            <thead className="bg-stone-50 text-stone-600 uppercase border-y border-stone-200">
              <tr>
                <th className="py-2.5 px-3">အဆင့်</th>
                <th className="py-2.5 px-3">ကုဒ်</th>
                <th className="py-2.5 px-3">ရတနာအမည်</th>
                <th className="py-2.5 px-3">အမျိုးအစား</th>
                <th className="py-2.5 px-3 text-center">ငှားရမ်းမှု အကြိမ်ရေ</th>
                <th className="py-2.5 px-3 text-right">တစ်ရက်ငှားရမ်းခ</th>
                <th className="py-2.5 px-3 text-right">ရရှိခဲ့သော ဝင်ငွေစုစုပေါင်း</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {analytics.topRentedItems.map((item, idx) => (
                <tr key={item.itemId} className="hover:bg-amber-50/50 transition">
                  <td className="py-2.5 px-3 font-bold text-stone-400">#{idx + 1}</td>
                  <td className="py-2.5 px-3 font-mono font-bold text-stone-700">{item.code}</td>
                  <td className="py-2.5 px-3 font-bold text-stone-900">{item.name}</td>
                  <td className="py-2.5 px-3 text-stone-500">{item.category}</td>
                  <td className="py-2.5 px-3 text-center font-bold text-amber-900">
                    {formatNumber(item.rentalCount)} ကြိမ်
                  </td>
                  <td className="py-2.5 px-3 text-right text-stone-600">
                    {formatCurrency(item.dailyRentPrice)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-emerald-600">
                    {formatCurrency(item.totalRevenue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Category Performance & Distribution */}
      {analytics.categoryDistribution.length > 0 && (
        <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-3">
          <h3 className="font-bold text-sm sm:text-base text-stone-900 font-myanmar">
            ရတနာအမျိုးအစားအလိုက် စွမ်းဆောင်ရည် (Category Performance)
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {analytics.categoryDistribution.map((cat) => (
              <div key={cat.category} className="bg-stone-50 rounded-xl p-3 border border-stone-200 space-y-1">
                <div className="text-xs font-bold text-stone-800 font-myanmar">{cat.category}</div>
                <div className="text-xs text-stone-500 font-myanmar">ငှားရမ်းမှု: {formatNumber(cat.count)} ကြိမ်</div>
                <div className="text-sm font-bold text-emerald-600 font-myanmar">{formatCurrency(cat.revenue)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Loyalty Program Rules & Guidelines */}
      <div className="bg-stone-950 text-white rounded-2xl p-5 border border-amber-900/40 shadow-xl space-y-4">
        <div className="flex items-center space-x-2">
          <Gift className="w-5 h-5 text-amber-400" />
          <h3 className="font-bold text-base text-amber-100 font-myanmar">
            သစ္စာရှိဖောက်သည် သတ်မှတ်ချက်များနှင့် လျှော့စျေး စည်းမျဉ်းများ (Loyalty Framework)
          </h3>
        </div>

        <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-3">
          {Object.values(DEFAULT_LOYALTY_TIERS).map((t) => (
            <div key={t.key} className="bg-stone-900 rounded-xl p-3.5 border border-amber-900/30 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-amber-200 font-myanmar">{t.label}</span>
                {t.recommendedDiscountPercent > 0 && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 font-myanmar">
                    {t.recommendedDiscountPercent}% လျှော့စျေး
                  </span>
                )}
              </div>

              <div className="text-xs text-stone-400 font-myanmar space-y-0.5">
                <div>အနည်းဆုံး: <strong>{formatNumber(t.minRentals)} ကြိမ်</strong></div>
                <div>LTV သတ်မှတ်ချက်: <strong>{formatCurrency(t.minLtv)}</strong></div>
              </div>

              <ul className="text-[11px] text-stone-300 font-myanmar list-disc list-inside space-y-0.5 pt-1 border-t border-stone-800">
                {t.benefitsBurmese.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="flex items-start space-x-2 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-200 font-myanmar">
          <ShieldCheck className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
          <span>
            <strong>စီးပွားရေး စည်းမျဉ်း အာမခံချက်:</strong> ဖောက်သည်များအတွက် လျှော့စျေးများကို စနစ်မှ အလိုအလျောက် ဖြတ်တောက်ခြင်း မပြုလုပ်ပါ။ ဆိုင်ဝန်ထမ်းမှ သတ်မှတ်အဆင့်အလိုက် စိစစ်ပြီး လိုအပ်ပါက အငှားစာရင်းသွင်းချိန်တွင် လက်တွေ့ သတ်မှတ်ပေးရပါမည်။
          </span>
        </div>
      </div>
    </div>
  )
}
