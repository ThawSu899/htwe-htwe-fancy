'use client'

import React from 'react'
import {
  DailyRevenuePoint,
  MonthlyRevenuePoint,
  TopRentedItem,
  InventoryDistribution,
  PaymentTypeBreakdown,
} from '@/lib/dal/analytics'

// Helper to format MMK numbers
function formatMMK(amount: number): string {
  return new Intl.NumberFormat('en-US').format(Math.round(amount)) + ' MMK'
}

function formatNum(n: number): string {
  return new Intl.NumberFormat('en-US').format(n)
}

/**
 * 1. DAILY REVENUE CHART (Bar Chart)
 */
export function DailyRevenueChart({ data }: { data: DailyRevenuePoint[] }) {
  if (!data || data.length === 0) {
    return <div className="text-center py-8 text-xs text-stone-500 font-myanmar">မှတ်တမ်းမရှိပါ</div>
  }

  const maxVal = Math.max(...data.map((d) => d.revenue), 10000)
  const chartHeight = 160

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-stone-400 font-myanmar">
        <span>ရက်အလိုက် ငွေသားရငွေ (Daily Cash Revenue)</span>
        <span className="font-sans text-[11px] text-amber-400 font-semibold">
          အများဆုံး: {formatMMK(maxVal)}
        </span>
      </div>

      <div className="bg-stone-950/80 p-4 rounded-2xl border border-stone-800 shadow-inner">
        <div className="flex items-end justify-between gap-1.5 h-44 pt-6 pb-2 px-1">
          {data.map((item, idx) => {
            const heightPercent = Math.max(4, Math.round((item.revenue / maxVal) * 100))
            return (
              <div
                key={idx}
                className="flex-1 flex flex-col items-center group relative h-full justify-end"
              >
                {/* Tooltip on hover */}
                <div className="absolute -top-10 opacity-0 group-hover:opacity-100 transition-opacity bg-stone-900 text-amber-300 text-[10px] font-sans px-2 py-1 rounded-md border border-amber-600/40 pointer-events-none whitespace-nowrap z-20 shadow-lg">
                  {item.date}: {formatMMK(item.revenue)} ({item.paymentCount} ခု)
                </div>

                <div
                  style={{ height: `${heightPercent}%` }}
                  className={`w-full max-w-[28px] rounded-t-md transition-all duration-300 ${
                    item.revenue > 0
                      ? 'bg-gradient-to-t from-amber-600 to-yellow-400 group-hover:from-amber-500 group-hover:to-yellow-300 shadow-sm shadow-amber-500/20'
                      : 'bg-stone-850'
                  }`}
                />
                <span className="text-[10px] text-stone-400 font-sans mt-2 tracking-tighter truncate w-full text-center">
                  {item.label}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/**
 * 2. MONTHLY REVENUE CHART (12 Months Comparison)
 */
export function MonthlyRevenueChart({ data }: { data: MonthlyRevenuePoint[] }) {
  if (!data || data.length === 0) {
    return <div className="text-center py-8 text-xs text-stone-500 font-myanmar">မှတ်တမ်းမရှိပါ</div>
  }

  const maxVal = Math.max(...data.map((d) => d.revenue), 50000)

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-stone-400 font-myanmar">
        <span>လအလိုက် ရငွေ နှိုင်းယှဉ်ချက် (Monthly Revenue)</span>
        <span className="font-sans text-[11px] text-amber-400 font-semibold">
          အများဆုံး: {formatMMK(maxVal)}
        </span>
      </div>

      <div className="bg-stone-950/80 p-4 rounded-2xl border border-stone-800 shadow-inner">
        <div className="flex items-end justify-between gap-1.5 h-44 pt-6 pb-2 px-1">
          {data.map((item, idx) => {
            const heightPercent = Math.max(4, Math.round((item.revenue / maxVal) * 100))
            return (
              <div
                key={idx}
                className="flex-1 flex flex-col items-center group relative h-full justify-end"
              >
                {/* Tooltip */}
                <div className="absolute -top-10 opacity-0 group-hover:opacity-100 transition-opacity bg-stone-900 text-amber-300 text-[10px] font-sans px-2 py-1 rounded-md border border-amber-600/40 pointer-events-none whitespace-nowrap z-20 shadow-lg">
                  {item.label}: {formatMMK(item.revenue)} ({item.rentalCount} ကြိမ်)
                </div>

                <div
                  style={{ height: `${heightPercent}%` }}
                  className={`w-full max-w-[26px] rounded-t-md transition-all duration-300 ${
                    item.revenue > 0
                      ? 'bg-gradient-to-t from-yellow-600 to-amber-300 group-hover:from-yellow-500 group-hover:to-amber-200'
                      : 'bg-stone-850'
                  }`}
                />
                <span className="text-[10px] text-stone-400 font-myanmar mt-2 truncate w-full text-center">
                  {item.label}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/**
 * 3. TOP FREQUENTLY RENTED JEWELRY (Ranked Horizontal Bars)
 */
export function TopRentedJewelryChart({ data }: { data: TopRentedItem[] }) {
  if (!data || data.length === 0) {
    return <div className="text-center py-6 text-xs text-stone-500 font-myanmar">ငှားရမ်းမှုမှတ်တမ်း မရှိသေးပါ</div>
  }

  const maxRent = Math.max(...data.map((d) => d.rentCount), 1)

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-stone-400 font-myanmar">
        <span>လူကြိုက်အများဆုံး ရတနာများ (Most Frequently Rented)</span>
        <span className="text-[11px] text-amber-400 font-sans font-semibold">Top {data.length} Items</span>
      </div>

      <div className="space-y-2.5">
        {data.map((item, idx) => {
          const widthPercent = Math.max(6, Math.round((item.rentCount / maxRent) * 100))
          return (
            <div
              key={item.itemId}
              className="bg-stone-900/90 p-3 rounded-xl border border-stone-800 hover:border-amber-600/40 transition space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center space-x-2">
                  <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-[11px] font-sans">
                    {idx + 1}
                  </span>
                  <div>
                    <span className="font-bold text-amber-100 font-myanmar block">
                      {item.name}
                    </span>
                    <span className="text-[10px] text-stone-400 font-sans">
                      {item.code} • {item.category}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="font-bold font-sans text-amber-300 text-sm block">
                    {formatNum(item.rentCount)} ကြိမ်
                  </span>
                  <span className="text-[10px] text-stone-400 font-sans">
                    {formatMMK(item.totalRevenue)}
                  </span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-stone-950 h-2 rounded-full overflow-hidden border border-stone-800/80">
                <div
                  style={{ width: `${widthPercent}%` }}
                  className="bg-gradient-to-r from-amber-600 to-yellow-400 h-full rounded-full transition-all duration-500"
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/**
 * 4. INVENTORY STATUS DISTRIBUTION (Doughnut / Progress Breakdown)
 */
export function InventoryDistributionChart({ data }: { data: InventoryDistribution }) {
  const total = data.total || 1
  const availPct = Math.round((data.available / total) * 100)
  const rentPct = Math.round((data.rented / total) * 100)
  const damPct = Math.round((data.damaged / total) * 100)

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-stone-400 font-myanmar">
        <span>ပစ္စည်းအခြေအနေ ဖြန့်ကြက်မှု (Inventory Distribution)</span>
        <span className="text-[11px] text-amber-400 font-sans font-semibold">စုစုပေါင်း {formatNum(data.total)} ခု</span>
      </div>

      <div className="bg-stone-900/90 p-4 rounded-2xl border border-stone-800 space-y-4">
        {/* Stacked bar */}
        <div className="w-full h-4 bg-stone-950 rounded-full overflow-hidden flex border border-stone-800">
          <div
            style={{ width: `${availPct}%` }}
            className="bg-emerald-500 h-full transition-all duration-500"
            title={`ငှားရန်ရနိုင်: ${data.available} (${availPct}%)`}
          />
          <div
            style={{ width: `${rentPct}%` }}
            className="bg-amber-400 h-full transition-all duration-500"
            title={`ငှားရမ်းထားဆဲ: ${data.rented} (${rentPct}%)`}
          />
          <div
            style={{ width: `${damPct}%` }}
            className="bg-rose-500 h-full transition-all duration-500"
            title={`ပျက်စီး: ${data.damaged} (${damPct}%)`}
          />
        </div>

        {/* Legend Cards */}
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="bg-stone-950 p-2.5 rounded-xl border border-stone-800/80">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 mr-1.5" />
            <span className="text-stone-300 font-myanmar text-[11px]">အသင့်ရှိ</span>
            <span className="font-bold font-sans text-emerald-400 text-sm block mt-1">
              {formatNum(data.available)} ({availPct}%)
            </span>
          </div>

          <div className="bg-stone-950 p-2.5 rounded-xl border border-stone-800/80">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400 mr-1.5" />
            <span className="text-stone-300 font-myanmar text-[11px]">ငှားထားဆဲ</span>
            <span className="font-bold font-sans text-amber-300 text-sm block mt-1">
              {formatNum(data.rented)} ({rentPct}%)
            </span>
          </div>

          <div className="bg-stone-950 p-2.5 rounded-xl border border-stone-800/80">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-rose-500 mr-1.5" />
            <span className="text-stone-300 font-myanmar text-[11px]">ပျက်စီး</span>
            <span className="font-bold font-sans text-rose-400 text-sm block mt-1">
              {formatNum(data.damaged)} ({damPct}%)
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * 5. PAYMENT TYPE BREAKDOWN (Advance vs Balance vs Damage Fee)
 */
export function PaymentTypeBreakdownChart({ data }: { data: PaymentTypeBreakdown[] }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-stone-400 font-myanmar">
        <span>ငွေပေးချေမှု အမျိုးအစား ခွဲခြမ်းစိတ်ဖြာချက် (Payment Types)</span>
        <span className="text-[11px] text-amber-400 font-sans font-semibold">ငွေသားသီးသန့် (Cash Only)</span>
      </div>

      <div className="space-y-2.5">
        {data.map((item) => (
          <div
            key={item.type}
            className="bg-stone-900/90 p-3 rounded-xl border border-stone-800 space-y-1.5"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-stone-200 font-myanmar">
                {item.label}
              </span>
              <span className="font-bold font-sans text-amber-300">
                {formatMMK(item.amount)} ({item.percentage}%)
              </span>
            </div>

            <div className="w-full bg-stone-950 h-2 rounded-full overflow-hidden border border-stone-800">
              <div
                style={{ width: `${item.percentage}%` }}
                className="bg-gradient-to-r from-amber-600 to-yellow-400 h-full rounded-full transition-all duration-500"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
