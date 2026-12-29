'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useApp } from '@/context/AppContext'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import { getErrorMessage } from '@/lib/utils/error'
import { mm } from '@/lib/i18n/mm'
import { rentalsDal } from '@/lib/dal/rentals'
import { analyticsDal, MainDashboardKPIs } from '@/lib/dal/analytics'
import { Rental } from '@/types/database'
import { calculateLateFee } from '@/lib/logic/lateFee'
import { buildBurmeseMessage } from '@/lib/crm/messageTemplates'
import { buildDailyClosingSummary } from '@/lib/utils/dailySummary'
import { format, isBefore, parseISO, startOfDay } from 'date-fns'
import {
  RotateCcw,
  AlertOctagon,
  Phone,
  ArrowRight,
  Sparkles,
  Gem,
  Layers,
  Calendar,
  Coins,
  History,
  Users,
  CheckCircle2,
  Clock,
  ShieldAlert,
  BarChart3,
  FileText,
  Copy,
  Check,
} from 'lucide-react'

export default function MainDashboardPage() {
  const { formatDate } = useApp()
  const { showError, showSuccess } = useFeedback()
  const [todayIso, setTodayIso] = useState<string>('')
  const [copiedReminderId, setCopiedReminderId] = useState<string | null>(null)
  const [copiedSummary, setCopiedSummary] = useState(false)
  const [rentals, setRentals] = useState<Rental[]>([])
  const [kpis, setKpis] = useState<MainDashboardKPIs>({
    totalItems: 0,
    availableItems: 0,
    rentedItems: 0,
    damagedItems: 0,
    activeRentals: 0,
    overdueReturns: 0,
    totalCustomers: 0,
    todayRentalCount: 0,
  })
  const [loading, setLoading] = useState(true)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [rentalsData, kpiData] = await Promise.all([
        rentalsDal.getRentals(),
        analyticsDal.getMainDashboardKPIs(),
      ])
      setRentals(rentalsData)
      setKpis(kpiData)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
    setTodayIso(format(new Date(), 'yyyy-MM-dd'))
  }, [loadData])

  const todayDisplay = todayIso ? formatDate(todayIso) : ''
  const todayStr = todayIso
  const todayDate = todayIso ? startOfDay(parseISO(todayIso)) : null

  // 1. Pickups today (booked status, pickup_date = today)
  const pickupsToday = todayStr
    ? rentals.filter((r) => r.status === 'booked' && r.pickup_date === todayStr)
    : []

  // 2. Returns expected today (picked_up status, return_date = today)
  const returnsToday = todayStr
    ? rentals.filter((r) => r.status === 'picked_up' && r.return_date === todayStr)
    : []

  // 3. Overdue rentals (picked_up status, return_date < today)
  const overdueRentals = todayDate
    ? rentals
        .filter((r) => {
          if (r.status !== 'picked_up') return false
          return isBefore(parseISO(r.return_date), todayDate)
        })
        .map((r) => {
          const lateInfo = calculateLateFee(r.return_date, todayStr, 0)
          return { rental: r, ...lateInfo }
        })
    : []

  const handleMarkPickedUp = async (rentalId: string) => {
    try {
      await rentalsDal.updateRentalStatus(rentalId, 'picked_up')
      await loadData()
    } catch (err: unknown) {
      showError(`အမှားဖြစ်ပေါ်ပါသည်: ${getErrorMessage(err)}`)
    }
  }

  const handleCopyReminder = async (
    rental: Rental,
    templateType: 'upcoming_return_reminder' | 'overdue_return_notification',
    daysOverdue?: number
  ) => {
    try {
      const itemNames = (rental.rental_items || [])
        .map((ri) => ri.item?.name || ri.item?.code)
        .filter(Boolean)
        .join('၊ ')
      const text = buildBurmeseMessage(templateType, {
        customerName: rental.customer?.name || 'ဖောက်သည်',
        customerPhone: rental.customer?.phone,
        rentalId: rental.id,
        itemNames: itemNames || undefined,
        pickupDate: formatDate(rental.pickup_date),
        returnDate: formatDate(rental.return_date),
        daysOverdue,
      })
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text)
      } else {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      }
      setCopiedReminderId(rental.id)
      showSuccess('သတိပေးစာ ကူးယူပြီးပါပြီ')
      window.setTimeout(() => {
        setCopiedReminderId((curr) => (curr === rental.id ? null : curr))
      }, 2000)
    } catch {
      showError('သတိပေးစာ ကူးယူရာတွင် မအောင်မြင်ပါ')
    }
  }

  const handleCopyDailySummary = async () => {
    try {
      const text = buildDailyClosingSummary({
        dateLabel: todayDisplay || todayIso,
        kpis,
        pickupsToday,
        returnsToday,
        overdueRentals: overdueRentals.map(({ rental, daysLate }) => ({
          rental,
          daysOverdue: daysLate,
        })),
        formatDate,
      })
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text)
      } else {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      }
      setCopiedSummary(true)
      showSuccess('ယနေ့ ဆိုင်ချုပ်စာရင်း ကူးယူပြီးပါပြီ (Viber/Messenger တွင် Paste ချနိုင်ပါသည်)')
      window.setTimeout(() => setCopiedSummary(false), 2000)
    } catch {
      showError('ဆိုင်ချုပ်စာရင်း ကူးယူရာတွင် မအောင်မြင်ပါ')
    }
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Brand Hero (Modern Black + Gold) */}
      <div className="bg-gradient-to-r from-stone-950 via-stone-900 to-amber-950 rounded-3xl p-6 text-white shadow-xl border border-amber-800/40 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs uppercase tracking-wider text-amber-400 font-bold font-myanmar flex items-center space-x-1.5">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>{mm.appName} • မိန်ဒက်ရှ်ဘုတ်</span>
            </span>
            <h1 className="text-2xl font-bold font-myanmar mt-1 text-white">
              လုပ်ငန်း စီမံခန့်ခွဲမှု မျက်နှာစာ
            </h1>
            <p className="text-xs text-stone-300 font-myanmar mt-0.5">
              မြန်မာစံတော်ချိန် (UTC+06:30){todayDisplay ? ` • ${todayDisplay}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyDailySummary}
              aria-label="ယနေ့ ဆိုင်ချုပ်စာရင်း Viber/Messenger အတွက် ကူးယူမည်"
              className="bg-stone-900/90 hover:bg-stone-800 text-amber-200 border border-amber-500/50 font-bold px-3.5 py-2.5 rounded-xl text-xs flex items-center space-x-1.5 shadow-sm active:scale-95 transition shrink-0"
            >
              {copiedSummary ? (
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <Copy className="w-4 h-4 text-amber-400 shrink-0" />
              )}
              <span className="font-myanmar">
                {copiedSummary ? 'ကူးယူပြီးပါပြီ' : 'ဆိုင်ချုပ်စာရင်း ကူးယူမည်'}
              </span>
            </button>
            <Link
              href="/rentals/new"
              className="bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-stone-950 font-bold px-4 py-2.5 rounded-xl text-xs flex items-center space-x-1.5 shadow-md active:scale-95 transition shrink-0"
            >
              <Sparkles className="w-4 h-4 text-stone-950 stroke-[3]" />
              <span className="font-myanmar font-extrabold">အသစ်ငှားမည်</span>
            </Link>
          </div>
        </div>

        {/* 8 Main Dashboard KPI Cards (English 0–9 Digits as specified) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-stone-800/80">
          {/* 1. Total Jewelry Items */}
          <div className="bg-stone-900/90 p-3.5 rounded-2xl border border-stone-800 shadow-sm hover:border-amber-600/40 transition">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-stone-300 font-myanmar font-semibold">
                စုစုပေါင်း ရတနာပစ္စည်း
              </span>
              <Gem className="w-4 h-4 text-amber-400" />
            </div>
            <span className="text-2xl font-extrabold font-sans text-amber-300 mt-1 block">
              {kpis.totalItems}
            </span>
            <span className="text-[10px] text-stone-400 font-myanmar block mt-0.5">
              Total Jewelry Items
            </span>
          </div>

          {/* 2. Available Items */}
          <div className="bg-stone-900/90 p-3.5 rounded-2xl border border-stone-800 shadow-sm hover:border-emerald-600/40 transition">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-emerald-300 font-myanmar font-semibold">
                ငှားရန်ရနိုင်သော ပစ္စည်း
              </span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <span className="text-2xl font-extrabold font-sans text-emerald-400 mt-1 block">
              {kpis.availableItems}
            </span>
            <span className="text-[10px] text-stone-400 font-myanmar block mt-0.5">
              Available Items
            </span>
          </div>

          {/* 3. Currently Rented Items */}
          <div className="bg-stone-900/90 p-3.5 rounded-2xl border border-stone-800 shadow-sm hover:border-amber-500/40 transition">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-amber-200 font-myanmar font-semibold">
                ငှားရမ်းထားဆဲ ပစ္စည်း
              </span>
              <Clock className="w-4 h-4 text-amber-400" />
            </div>
            <span className="text-2xl font-extrabold font-sans text-white mt-1 block">
              {kpis.rentedItems}
            </span>
            <span className="text-[10px] text-stone-400 font-myanmar block mt-0.5">
              Currently Rented Items
            </span>
          </div>

          {/* 4. Damaged Items */}
          <div className="bg-stone-900/90 p-3.5 rounded-2xl border border-stone-800 shadow-sm hover:border-rose-600/40 transition">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-rose-300 font-myanmar font-semibold">
                ပျက်စီး/စစ်ဆေးဆဲ ပစ္စည်း
              </span>
              <ShieldAlert className="w-4 h-4 text-rose-400" />
            </div>
            <span className="text-2xl font-extrabold font-sans text-rose-400 mt-1 block">
              {kpis.damagedItems}
            </span>
            <span className="text-[10px] text-stone-400 font-myanmar block mt-0.5">
              Damaged Items
            </span>
          </div>

          {/* 5. Active Rentals */}
          <div className="bg-stone-900/90 p-3.5 rounded-2xl border border-stone-800 shadow-sm hover:border-amber-600/40 transition">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-amber-300 font-myanmar font-semibold">
                အသက်ဝင် အငှားစာချုပ်
              </span>
              <Calendar className="w-4 h-4 text-amber-400" />
            </div>
            <span className="text-2xl font-extrabold font-sans text-amber-300 mt-1 block">
              {kpis.activeRentals}
            </span>
            <span className="text-[10px] text-stone-400 font-myanmar block mt-0.5">
              Active Rentals
            </span>
          </div>

          {/* 6. Overdue Returns */}
          <div className="bg-stone-900/90 p-3.5 rounded-2xl border border-stone-800 shadow-sm hover:border-red-600/40 transition">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-red-300 font-myanmar font-semibold">
                ရက်ကျော်လွန်နေသော အငှား
              </span>
              <AlertOctagon className="w-4 h-4 text-red-400" />
            </div>
            <span className="text-2xl font-extrabold font-sans text-red-400 mt-1 block">
              {kpis.overdueReturns}
            </span>
            <span className="text-[10px] text-stone-400 font-myanmar block mt-0.5">
              Overdue Returns
            </span>
          </div>

          {/* 7. Total Customers */}
          <div className="bg-stone-900/90 p-3.5 rounded-2xl border border-stone-800 shadow-sm hover:border-cyan-600/40 transition">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-cyan-200 font-myanmar font-semibold">
                မှတ်ပုံတင် ဖောက်သည်များ
              </span>
              <Users className="w-4 h-4 text-cyan-400" />
            </div>
            <span className="text-2xl font-extrabold font-sans text-white mt-1 block">
              {kpis.totalCustomers}
            </span>
            <span className="text-[10px] text-stone-400 font-myanmar block mt-0.5">
              Total Customers
            </span>
          </div>

          {/* 8. Today's Rental Count */}
          <div className="bg-stone-900/90 p-3.5 rounded-2xl border border-stone-800 shadow-sm hover:border-amber-400/40 transition">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-amber-300 font-myanmar font-semibold">
                ယနေ့ အငှားစာချုပ်အသစ်
              </span>
              <Sparkles className="w-4 h-4 text-amber-300" />
            </div>
            <span className="text-2xl font-extrabold font-sans text-amber-300 mt-1 block">
              {kpis.todayRentalCount}
            </span>
            <span className="text-[10px] text-stone-400 font-myanmar block mt-0.5">
              Today&apos;s Rentals
            </span>
          </div>
        </div>

        {/* Quick Module Navigation Pills */}
        <div className="flex flex-wrap gap-2 pt-2 text-xs font-myanmar border-t border-stone-800/80">
          <Link
            href="/money"
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-600/30 to-amber-700/30 hover:bg-amber-600/50 text-amber-200 border border-amber-600/50 font-bold transition"
          >
            <BarChart3 className="w-3.5 h-3.5 text-amber-400" />
            <span>ဘဏ္ဍာရေးနှင့် ဇယားများ (Analytics)</span>
          </Link>
          <Link
            href="/rentals"
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-stone-800/90 hover:bg-stone-700 text-stone-200 border border-stone-700 transition"
          >
            <Calendar className="w-3.5 h-3.5 text-amber-400" />
            <span>အငှားစာချုပ်များ</span>
          </Link>
          <Link
            href="/items"
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-stone-800/90 hover:bg-stone-700 text-stone-200 border border-stone-700 transition"
          >
            <Gem className="w-3.5 h-3.5 text-amber-400" />
            <span>ပစ္စည်းစာရင်း</span>
          </Link>
          <Link
            href="/sets"
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-stone-800/90 hover:bg-stone-700 text-stone-200 border border-stone-700 transition"
          >
            <Layers className="w-3.5 h-3.5 text-amber-400" />
            <span>အတွဲလိုက်အစုံ</span>
          </Link>
          <Link
            href="/customers"
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-stone-800/90 hover:bg-stone-700 text-stone-200 border border-stone-700 transition"
          >
            <Users className="w-3.5 h-3.5 text-amber-400" />
            <span>ဖောက်သည်များ</span>
          </Link>
          <Link
            href="/conflicts"
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-stone-800/90 hover:bg-stone-700 text-stone-200 border border-stone-700 transition"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
            <span>ပဋိပက္ခစစ်ဆေးချက်</span>
          </Link>
          <Link
            href="/audit"
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-stone-800/90 hover:bg-stone-700 text-stone-200 border border-stone-700 transition"
          >
            <History className="w-3.5 h-3.5 text-amber-400" />
            <span>စနစ်မှတ်တမ်း</span>
          </Link>
        </div>
      </div>

      {/* ⚠️ OVERDUE RENTALS SECTION */}
      <section className="space-y-3">
        <div className="flex items-center space-x-2">
          <div className="p-1.5 rounded-lg bg-red-100 text-red-700">
            <AlertOctagon className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-red-950 font-myanmar flex items-center">
            {mm.today.overdueRentals}
            <span className="ml-2 px-2 py-0.5 rounded-full text-xs bg-red-600 text-white font-sans font-bold">
              {overdueRentals.length}
            </span>
          </h3>
        </div>

        {overdueRentals.length === 0 ? (
          <div className="bg-white rounded-2xl p-4 border border-stone-200 text-center text-xs text-stone-500 font-myanmar shadow-sm">
            {mm.today.noOverdue}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {overdueRentals.map(({ rental, daysLate }) => (
              <div
                key={rental.id}
                className="bg-red-50/70 border-2 border-red-300 rounded-2xl p-4 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-red-800 bg-red-200/80 px-2 py-0.5 rounded-md font-myanmar">
                      ⚠️ {daysLate} {mm.units.days} ကျော်လွန်နေပါသည်
                    </span>
                    <h4 className="text-base font-bold text-stone-900 font-myanmar mt-1">
                      {rental.customer?.name || 'ဖောက်သည်အမည်'}
                    </h4>
                  </div>
                  {rental.customer?.phone && (
                    <a
                      href={`tel:${rental.customer.phone}`}
                      className="flex items-center space-x-1 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold active:scale-95 shadow transition"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span className="font-myanmar">ဖုန်းခေါ်မည်</span>
                    </a>
                  )}
                </div>

                <div className="text-xs text-stone-700 space-y-1 bg-white/80 p-3 rounded-xl border border-red-200 font-myanmar">
                  <div className="flex justify-between">
                    <span className="text-stone-500">သတ်မှတ်ပြန်အပ်ရက်:</span>
                    <span className="font-semibold text-stone-800 font-sans">
                      {formatDate(rental.return_date)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">ရက်ကျော်လွန်မှု:</span>
                    <span className="font-bold text-red-700 font-sans">
                      {daysLate} ရက်
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">ငှားထားသော ပစ္စည်း:</span>
                    <span className="font-semibold text-stone-800">
                      {(rental.rental_items || [])
                        .map((ri) => ri.item?.code || 'ပစ္စည်း')
                        .join(', ')}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyReminder(rental, 'overdue_return_notification', daysLate)
                    }
                    className="flex-1 bg-white hover:bg-red-100 text-red-800 border border-red-300 font-bold py-2.5 px-3 rounded-xl text-xs active:scale-95 transition font-myanmar flex items-center justify-center space-x-1"
                  >
                    {copiedReminderId === rental.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>ကူးယူပြီး</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>သတိပေးစာ ကူးယူရန်</span>
                      </>
                    )}
                  </button>
                  <Link
                    href={`/rentals/${rental.id}/return`}
                    className="flex-1 text-center bg-red-600 hover:bg-red-700 text-white font-bold py-2.5 px-3 rounded-xl text-xs active:scale-95 transition shadow font-myanmar flex items-center justify-center space-x-1"
                  >
                    <span>{mm.actions.returnItem}</span>
                    <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 📥 RETURNS EXPECTED TODAY */}
      <section className="space-y-3">
        <div className="flex items-center space-x-2">
          <div className="p-1.5 rounded-lg bg-amber-100 text-amber-800">
            <RotateCcw className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-amber-950 font-myanmar flex items-center">
            {mm.today.returnsToday}
            <span className="ml-2 px-2 py-0.5 rounded-full text-xs bg-amber-600 text-white font-sans font-bold">
              {returnsToday.length}
            </span>
          </h3>
        </div>

        {returnsToday.length === 0 ? (
          <div className="bg-white rounded-2xl p-4 border border-stone-200 text-center text-xs text-stone-500 font-myanmar shadow-sm">
            {mm.today.noReturns}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {returnsToday.map((rental) => (
              <div
                key={rental.id}
                className="bg-white border border-amber-200 rounded-2xl p-4 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="text-base font-bold text-stone-900 font-myanmar">
                      {rental.customer?.name}
                    </h4>
                    <p className="text-xs text-stone-500 font-sans">
                      ဖုန်း: {rental.customer?.phone}
                    </p>
                  </div>
                  {rental.customer?.phone && (
                    <a
                      href={`tel:${rental.customer.phone}`}
                      className="p-2 rounded-lg bg-stone-100 text-stone-700 hover:bg-amber-100 active:scale-95"
                    >
                      <Phone className="w-4 h-4 text-emerald-700" />
                    </a>
                  )}
                </div>

                <div className="text-xs bg-stone-50 p-2.5 rounded-xl space-y-1 font-myanmar border border-stone-200/60">
                  <div className="flex justify-between">
                    <span className="text-stone-500">ပစ္စည်းများ:</span>
                    <span className="font-semibold text-stone-800">
                      {(rental.rental_items || [])
                        .map((ri) => ri.item?.code)
                        .join(', ')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">အခြေအနေ:</span>
                    <span className="font-semibold text-amber-800">
                      ယနေ့ ပြန်လည်အပ်နှံရမည့် စာရင်း
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyReminder(rental, 'upcoming_return_reminder')}
                    className="flex-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold py-2.5 px-3 rounded-xl text-xs active:scale-95 transition font-myanmar flex items-center justify-center space-x-1"
                  >
                    {copiedReminderId === rental.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>ကူးယူပြီး</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>သတိပေးစာ ကူးယူရန်</span>
                      </>
                    )}
                  </button>
                  <Link
                    href={`/rentals/${rental.id}/return`}
                    className="flex-1 text-center bg-amber-600 hover:bg-amber-700 text-white font-bold py-2.5 px-3 rounded-xl text-xs active:scale-95 transition shadow font-myanmar flex items-center justify-center space-x-1"
                  >
                    <span>{mm.actions.returnItem}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 📤 PICKUPS DUE TODAY */}
      <section className="space-y-3">
        <div className="flex items-center space-x-2">
          <div className="p-1.5 rounded-lg bg-emerald-100 text-emerald-800">
            <Sparkles className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-stone-900 font-myanmar flex items-center">
            {mm.today.pickupsToday}
            <span className="ml-2 px-2 py-0.5 rounded-full text-xs bg-emerald-600 text-white font-sans font-bold">
              {pickupsToday.length}
            </span>
          </h3>
        </div>

        {pickupsToday.length === 0 ? (
          <div className="bg-white rounded-2xl p-4 border border-stone-200 text-center text-xs text-stone-500 font-myanmar shadow-sm">
            {mm.today.noPickups}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {pickupsToday.map((rental) => (
              <div
                key={rental.id}
                className="bg-white border border-stone-200 rounded-2xl p-4 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="text-base font-bold text-stone-900 font-myanmar">
                      {rental.customer?.name}
                    </h4>
                    <p className="text-xs text-stone-500 font-sans">
                      ဖုန်း: {rental.customer?.phone}
                    </p>
                  </div>
                  {rental.customer?.phone && (
                    <a
                      href={`tel:${rental.customer.phone}`}
                      className="p-2 rounded-lg bg-stone-100 text-stone-700 hover:bg-amber-100 active:scale-95"
                    >
                      <Phone className="w-4 h-4 text-emerald-700" />
                    </a>
                  )}
                </div>

                <div className="text-xs bg-stone-50 p-2.5 rounded-xl space-y-1 font-myanmar border border-stone-200/60">
                  <div className="flex justify-between">
                    <span className="text-stone-500">ပစ္စည်းများ:</span>
                    <span className="font-semibold text-stone-800">
                      {(rental.rental_items || [])
                        .map((ri) => ri.item?.code)
                        .join(', ')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">သတ်မှတ်ပြန်အပ်ရက်:</span>
                    <span className="font-semibold text-stone-800 font-sans">
                      {formatDate(rental.return_date)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleMarkPickedUp(rental.id)}
                  className="w-full text-center bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs active:scale-95 transition shadow font-myanmar flex items-center justify-center space-x-1"
                >
                  <span>{mm.actions.markPickedUp} (ထုတ်ပေးပြီး)</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
