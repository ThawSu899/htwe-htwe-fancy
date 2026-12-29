'use client'

import React from 'react'
import { Filter, Phone } from 'lucide-react'
import {
  CustomerRentalHistoryRow,
  DailyBusinessRow,
  FilterOptions,
  InventoryReportRow,
  MonthlyBusinessRow,
  OutstandingBalanceRow,
  RentalHistoryRow,
} from '@/lib/dal/analytics'

export type MoneyReportKey = 'daily' | 'monthly' | 'rentals' | 'customers' | 'balances' | 'inventory'

interface MoneyReportsSectionProps {
  activeReport: MoneyReportKey
  setActiveReport: (report: MoneyReportKey) => void
  filters: FilterOptions
  setFilters: React.Dispatch<React.SetStateAction<FilterOptions>>
  onApplyFilters: () => void
  onResetFilters: () => void
  dailyReport: DailyBusinessRow[]
  monthlyReport: MonthlyBusinessRow[]
  rentalHistoryReport: RentalHistoryRow[]
  customerReport: CustomerRentalHistoryRow[]
  balanceReport: OutstandingBalanceRow[]
  inventoryReport: InventoryReportRow[]
  formatMMK: (amount: number) => string
  formatNum: (n: number) => string
}

export function MoneyReportsSection({
  activeReport,
  setActiveReport,
  filters,
  setFilters,
  onApplyFilters,
  onResetFilters,
  dailyReport,
  monthlyReport,
  rentalHistoryReport,
  customerReport,
  balanceReport,
  inventoryReport,
  formatMMK,
  formatNum,
}: MoneyReportsSectionProps) {
  return (
    <div className="space-y-5">
      {/* Multidimensional Filters Bar */}
      <div className="bg-stone-900/90 border border-stone-800 p-4 rounded-2xl space-y-3">
        <div className="flex items-center justify-between text-xs font-myanmar font-bold text-amber-300">
          <span className="flex items-center space-x-1.5">
            <Filter className="w-4 h-4 text-amber-400" />
            <span>စစ်ထုတ်ရန် စံသတ်မှတ်ချက်များ (Multi-Filter Bar)</span>
          </span>
          <button
            type="button"
            onClick={onResetFilters}
            className="text-stone-400 hover:text-amber-300 text-[11px] underline"
          >
            ပြန်စတင်မည် (Reset)
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs font-myanmar">
          <div>
            <label className="text-[11px] text-stone-400 block mb-1">မှ (Start Date)</label>
            <input
              type="date"
              value={filters.startDate || ''}
              onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-2.5 py-1.5 text-stone-200 text-xs font-sans focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="text-[11px] text-stone-400 block mb-1">ထိ (End Date)</label>
            <input
              type="date"
              value={filters.endDate || ''}
              onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-2.5 py-1.5 text-stone-200 text-xs font-sans focus:border-amber-500 focus:outline-none"
            />
          </div>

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

          <div>
            <label className="text-[11px] text-stone-400 block mb-1">ငွေချေမှု (Payment)</label>
            <select
              value={filters.paymentStatus || 'all'}
              onChange={(e) => setFilters({ ...filters, paymentStatus: e.target.value as FilterOptions['paymentStatus'] })}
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
            type="button"
            onClick={onApplyFilters}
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
            type="button"
            key={rep.id}
            onClick={() => setActiveReport(rep.id as MoneyReportKey)}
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
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-sans ${
                          row.status === 'available'
                            ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                            : row.status === 'rented'
                              ? 'bg-amber-950 text-amber-400 border border-amber-800'
                              : 'bg-rose-950 text-rose-400 border border-rose-800'
                        }`}
                      >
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
  )
}
