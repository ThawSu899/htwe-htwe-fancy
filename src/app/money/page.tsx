'use client'

import React, { useEffect, useState } from 'react'
import { useApp } from '@/context/AppContext'
import { mm } from '@/lib/i18n/mm'
import { moneyDal } from '@/lib/dal/money'
import { repairsDal } from '@/lib/dal/repairs'
import { itemsDal } from '@/lib/dal/items'
import { MoneyReport, Item, ItemStaffView } from '@/types/database'
import {
  Coins,
  ShieldCheck,
  Lock,
  Wrench,
  TrendingUp,
  AlertCircle,
  Plus,
  X,
  FileSpreadsheet,
  KeyRound,
  CheckCircle2,
} from 'lucide-react'

export default function MoneyPage() {
  const { formatCurrency, formatNumber, userRole } = useApp()
  const [report, setReport] = useState<MoneyReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState<(Item | ItemStaffView)[]>([])

  // Repair Modal
  const [isRepairModalOpen, setIsRepairModalOpen] = useState(false)
  const [repairItemId, setRepairItemId] = useState('')
  const [repairCost, setRepairCost] = useState<number>(5000)
  const [repairDesc, setRepairDesc] = useState('')

  // Staff Password Reset States
  const [staffNewPw, setStaffNewPw] = useState('')
  const [staffResetLoading, setStaffResetLoading] = useState(false)
  const [staffResetMsg, setStaffResetMsg] = useState('')
  const [staffResetError, setStaffResetError] = useState('')

  const handleResetStaffPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!staffNewPw || staffNewPw.length < 6) {
      setStaffResetError('စကားဝှက်သည် အနည်းဆုံး ၆ လုံး ရှိရပါမည်။')
      return
    }
    setStaffResetLoading(true)
    setStaffResetMsg('')
    setStaffResetError('')
    try {
      const res = await fetch('/api/admin/reset-staff-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword: staffNewPw }),
      })
      const data = await res.json()
      if (!res.ok) {
        setStaffResetError(data.error || 'စကားဝှက် ပြောင်းလဲခြင်း မအောင်မြင်ပါ။')
      } else {
        setStaffResetMsg('အရောင်းဝန်ထမ်း စကားဝှက် အောင်မြင်စွာ ပြောင်းလဲပြီး ဖြစ်ပါသည် (ယခင် ဖွင့်ထားသော session အားလုံးကို ဖျက်သိမ်းပြီးပါပြီ)။')
        setStaffNewPw('')
      }
    } catch (err: any) {
      setStaffResetError(err.message || 'ဆာဗာ ချိတ်ဆက်မှု မအောင်မြင်ပါ။')
    } finally {
      setStaffResetLoading(false)
    }
  }

  const loadReport = async () => {
    if (userRole !== 'owner') {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const [rData, itemsData] = await Promise.all([
        moneyDal.getMoneyReport('1970-01-01', '2099-12-31', userRole),
        itemsDal.getItems('owner'),
      ])
      setReport(rData)
      setItems(itemsData)
      if (itemsData.length > 0 && !repairItemId) {
        setRepairItemId(itemsData[0].id)
      }
    } catch (err: any) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadReport()
  }, [userRole])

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
    await loadReport()
  }

  // 1. Staff Access Guard
  if (userRole !== 'owner') {
    return (
      <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center space-y-3 max-w-md mx-auto mt-6 shadow-sm">
        <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-stone-900 font-myanmar">
          {mm.money.ownerOnlyNote}
        </h3>
        <p className="text-xs text-stone-500 font-myanmar">
          အရောင်းဝန်ထမ်း (Staff) အကောင့်ဖြင့် ငွေစာရင်းနှင့် အမြတ်အစွန်းဆိုင်ရာ အချက်အလက်များကို ဝင်ရောက်ကြည့်ရှုခွင့် မရှိပါ။
        </p>
      </div>
    )
  }

  if (loading || !report) {
    return (
      <div className="p-8 text-center text-xs text-stone-500 font-myanmar">
        ငွေစာရင်း အစီရင်ခံစာ ရယူနေပါသည်...
      </div>
    )
  }

  return (
    <div className="space-y-5 pb-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-stone-900 font-myanmar flex items-center space-x-1.5">
            <Coins className="w-5 h-5 text-amber-600" />
            <span>{mm.money.title}</span>
          </h2>
          <p className="text-xs text-stone-500 font-myanmar">
            ဆိုင်ရှင် သီးသန့် အစီရင်ခံစာ (ဟင်္သာတမြို့)
          </p>
        </div>

        <button
          onClick={() => setIsRepairModalOpen(true)}
          className="px-3 py-1.5 bg-stone-800 hover:bg-stone-900 text-white rounded-xl text-xs font-bold flex items-center space-x-1 shadow active:scale-95 transition"
        >
          <Plus className="w-4 h-4" />
          <span className="font-myanmar">ပြင်ဆင်စရိတ်ထည့်မည်</span>
        </button>
      </div>

      {/* TOP METRIC CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* 1. ACTUAL INCOME */}
        <div className="bg-gradient-to-br from-emerald-600 to-emerald-800 text-white rounded-2xl p-4 shadow-sm space-y-1">
          <span className="text-xs text-emerald-200 font-semibold font-myanmar">
            {mm.money.totalIncome}
          </span>
          <h3 className="text-2xl font-bold font-sans">
            {formatCurrency(report.total_income)}
          </h3>
          <p className="text-[11px] text-emerald-100 font-myanmar pt-1">
            စရန်ငွေ + ကျန်ငွေ + ဒဏ်ကြေး + လျော်ကြေး
          </p>
        </div>

        {/* 2. DEPOSITS HELD (STRICTLY SEPARATE SECTION) */}
        <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 shadow-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-950 font-myanmar flex items-center">
              <ShieldCheck className="w-4 h-4 mr-1 text-amber-700" />
              {mm.money.depositsHeld}
            </span>
            <span className="text-[10px] bg-amber-200/80 text-amber-900 px-2 py-0.5 rounded font-myanmar font-semibold">
              သီးခြားထိန်းသိမ်းငွေ
            </span>
          </div>
          <h3 className="text-2xl font-bold text-amber-900 font-sans">
            {formatCurrency(report.deposits_held)}
          </h3>
          <p className="text-[10px] text-stone-600 font-myanmar pt-1 leading-snug">
            {mm.money.depositsHeldDescription}
          </p>
        </div>
      </div>

      {/* Income Breakdown & Expenses */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        {/* Unpaid Balances */}
        <div className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-sm space-y-1 font-myanmar">
          <span className="text-stone-500">{mm.money.unpaidBalances}</span>
          <p className="text-lg font-bold text-amber-900 font-sans">
            {formatCurrency(report.unpaid_balances)}
          </p>
        </div>

        {/* Total Repairs */}
        <div className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-sm space-y-1 font-myanmar">
          <span className="text-stone-500">{mm.money.totalRepairs}</span>
          <p className="text-lg font-bold text-rose-700 font-sans">
            {formatCurrency(report.total_repairs)}
          </p>
        </div>

        {/* Net Profit */}
        <div className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-sm space-y-1 font-myanmar">
          <span className="text-stone-500">{mm.money.netProfit}</span>
          <p className="text-lg font-bold text-emerald-700 font-sans">
            {formatCurrency(report.net_balance)}
          </p>
        </div>
      </div>

      {/* Detailed Income Composition */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-2 text-xs font-myanmar">
        <h4 className="font-bold text-stone-900 text-sm">
          ရရှိသော ဝင်ငွေ အမျိုးအစား ခွဲခြမ်းစိတ်ဖြာချက်
        </h4>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          <div className="p-2.5 bg-stone-50 rounded-xl">
            <span className="text-stone-500">စရန်ငွေ ရရှိမှု:</span>
            <p className="font-bold text-stone-800 font-sans mt-0.5">
              {formatCurrency(report.breakdown?.advance || 0)}
            </p>
          </div>
          <div className="p-2.5 bg-stone-50 rounded-xl">
            <span className="text-stone-500">ငှားရမ်းခကျန်ငွေ:</span>
            <p className="font-bold text-stone-800 font-sans mt-0.5">
              {formatCurrency(report.breakdown?.balance || 0)}
            </p>
          </div>
          <div className="p-2.5 bg-stone-50 rounded-xl">
            <span className="text-stone-500">ရက်ကျော်ဒဏ်ကြေး:</span>
            <p className="font-bold text-stone-800 font-sans mt-0.5">
              {formatCurrency(report.breakdown?.late_fee || 0)}
            </p>
          </div>
          <div className="p-2.5 bg-stone-50 rounded-xl">
            <span className="text-stone-500">ပျက်စီး/ပျောက်ဆုံး လျော်ကြေး:</span>
            <p className="font-bold text-stone-800 font-sans mt-0.5">
              {formatCurrency(report.breakdown?.damage_fee || 0)}
            </p>
          </div>
        </div>
      </div>

      {/* PER-ITEM RENTAL VS REPAIR ROI TABLE */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-stone-900 text-sm font-myanmar flex items-center space-x-1.5">
            <TrendingUp className="w-4 h-4 text-amber-600" />
            <span>{mm.money.itemRoiTitle}</span>
          </h4>
          <span className="text-xs text-stone-400 font-myanmar">
            အမြတ်အများဆုံး အစဉ်လိုက်
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-sans">
            <thead>
              <tr className="border-b border-stone-200 text-stone-400 font-myanmar text-[11px]">
                <th className="pb-2">{mm.money.itemCode}</th>
                <th className="pb-2">ပစ္စည်းအမည်</th>
                <th className="pb-2 text-right">{mm.items.purchasePrice}</th>
                <th className="pb-2 text-right">{mm.money.itemRentIncome}</th>
                <th className="pb-2 text-right">{mm.money.itemRepairCost}</th>
                <th className="pb-2 text-right">{mm.money.itemNet}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {items.map((item) => {
                const stat = (report.item_stats || []).find((s) => s.id === item.id)
                const rentInc = stat ? stat.total_rent_income : item.daily_rent_price * 2
                const repCost = stat ? stat.total_repair_cost : 0
                const net = rentInc - repCost
                const pPrice = 'purchase_price' in item ? (item as Item).purchase_price : 0

                return (
                  <tr key={item.id} className="hover:bg-stone-50/70">
                    <td className="py-2.5 font-bold text-amber-900">{item.code}</td>
                    <td className="py-2.5 font-myanmar font-semibold text-stone-800 max-w-[140px] truncate">
                      {item.name}
                    </td>
                    <td className="py-2.5 text-right text-stone-500">
                      {formatCurrency(pPrice)}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-emerald-700">
                      {formatCurrency(rentInc)}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-rose-600">
                      {formatCurrency(repCost)}
                    </td>
                    <td className="py-2.5 text-right font-bold text-stone-900">
                      {formatCurrency(net)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Staff Password Reset Management (Owner Only) */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 shadow-sm">
        <div className="flex items-center space-x-2 pb-2 border-b border-stone-100">
          <KeyRound className="w-5 h-5 text-amber-700" />
          <h3 className="font-bold text-stone-900 font-myanmar text-sm">
            အရောင်းဝန်ထမ်း စကားဝှက် စီမံခန့်ခွဲခြင်း (Staff Password Reset)
          </h3>
        </div>

        <p className="text-xs text-stone-600 font-myanmar leading-relaxed">
          အရောင်းဝန်ထမ်း အကောင့် (<code className="text-amber-800 font-semibold bg-amber-50 px-1 py-0.5 rounded">staff</code>) အတွက် စကားဝှက်အသစ် သတ်မှတ်ပေးနိုင်ပါသည်။ စကားဝှက် အသစ်သတ်မှတ်ပြီးသည်နှင့် ယခင် ချိတ်ဆက်ထားသော ဖုန်းနှင့် စက်အားလုံးမှ အလိုအလျောက် ထွက်သွားမည် ဖြစ်ပါသည်။
        </p>

        {staffResetError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-900 font-myanmar flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{staffResetError}</span>
          </div>
        )}

        {staffResetMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 font-myanmar flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{staffResetMsg}</span>
          </div>
        )}

        <form onSubmit={handleResetStaffPassword} className="space-y-3 text-xs max-w-sm">
          <div>
            <label className="font-semibold text-stone-700 font-myanmar block mb-1">
              စကားဝှက် အသစ် (အနည်းဆုံး ၆ လုံး)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={staffNewPw}
              onChange={(e) => setStaffNewPw(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 border rounded-xl font-sans focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <button
            type="submit"
            disabled={staffResetLoading}
            className="w-full py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs font-myanmar shadow active:scale-95 transition disabled:opacity-50"
          >
            {staffResetLoading ? 'သတ်မှတ်နေပါသည်...' : 'စကားဝှက် ပြောင်းလဲပြီး Session များ ဖျက်သိမ်းမည်'}
          </button>
        </form>
      </div>

      {/* Add Repair Modal */}
      {isRepairModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="text-base font-bold text-stone-900 font-myanmar flex items-center space-x-1.5">
                <Wrench className="w-4 h-4 text-amber-600" />
                <span>{mm.actions.addRepair}</span>
              </h3>
              <button onClick={() => setIsRepairModalOpen(false)}>
                <X className="w-5 h-5 text-stone-500" />
              </button>
            </div>

            <form onSubmit={handleAddRepair} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-stone-700 font-myanmar">
                  ပြင်ဆင်မည့် ပစ္စည်းရွေးပါ *
                </label>
                <select
                  value={repairItemId}
                  onChange={(e) => setRepairItemId(e.target.value)}
                  className="w-full mt-1 p-2 border rounded-lg bg-stone-50 font-myanmar"
                >
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.code} - {i.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-stone-700 font-myanmar">
                  ကုန်ကျစရိတ် (ကျပ်) *
                </label>
                <input
                  type="number"
                  min="0"
                  step="500"
                  required
                  value={repairCost}
                  onChange={(e) => setRepairCost(parseFloat(e.target.value) || 0)}
                  className="w-full mt-1 p-2 border rounded-lg font-sans font-bold text-rose-700"
                />
              </div>

              <div>
                <label className="font-semibold text-stone-700 font-myanmar">
                  ပြုပြင်မှု အကြောင်းအရာ
                </label>
                <textarea
                  value={repairDesc}
                  onChange={(e) => setRepairDesc(e.target.value)}
                  placeholder="ဥပမာ- ချိတ်လဲလှယ်ခြင်း၊ ကျောက်ဖြူပြန်စီခြင်း"
                  className="w-full mt-1 p-2 border rounded-lg font-myanmar"
                  rows={2}
                />
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsRepairModalOpen(false)}
                  className="flex-1 py-2 border rounded-xl font-myanmar hover:bg-stone-50"
                >
                  {mm.actions.cancel}
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl font-myanmar shadow"
                >
                  {mm.actions.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
