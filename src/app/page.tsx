'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useApp } from '@/context/AppContext'
import { mm } from '@/lib/i18n/mm'
import { rentalsDal } from '@/lib/dal/rentals'
import { Rental } from '@/types/database'
import { calculateLateFee } from '@/lib/logic/lateFee'
import { format, isToday, isBefore, parseISO, startOfDay } from 'date-fns'
import {
  PackageCheck,
  RotateCcw,
  AlertOctagon,
  Phone,
  Clock,
  ArrowRight,
  Sparkles,
} from 'lucide-react'

export default function TodayPage() {
  const { formatCurrency, formatDate, formatNumber } = useApp()
  const [rentals, setRentals] = useState<Rental[]>([])
  const [loading, setLoading] = useState(true)

  const loadData = async () => {
    setLoading(true)
    try {
      const data = await rentalsDal.getRentals()
      setRentals(data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const todayStr = format(new Date(), 'yyyy-MM-dd')
  const todayDate = startOfDay(new Date())

  // 1. Pickups today (booked status, pickup_date = today)
  const pickupsToday = rentals.filter(
    (r) => r.status === 'booked' && r.pickup_date === todayStr
  )

  // 2. Returns expected today (picked_up status, return_date = today)
  const returnsToday = rentals.filter(
    (r) => r.status === 'picked_up' && r.return_date === todayStr
  )

  // 3. Overdue rentals (picked_up status, return_date < today)
  const overdueRentals = rentals
    .filter((r) => {
      if (r.status !== 'picked_up') return false
      return isBefore(parseISO(r.return_date), todayDate)
    })
    .map((r) => {
      // Calculate total daily late fee
      const totalDailyLateFee = (r.rental_items || []).reduce(
        (sum, ri) => sum + (Number(ri.item?.late_fee_per_day) || 5000),
        0
      )
      const lateInfo = calculateLateFee(r.return_date, todayStr, totalDailyLateFee)
      return { rental: r, ...lateInfo }
    })

  const handleMarkPickedUp = async (rentalId: string) => {
    await rentalsDal.updateRentalStatus(rentalId, 'picked_up')
    await loadData()
  }

  return (
    <div className="space-y-6 pb-6">
      {/* Title & Today's Banner */}
      <div className="bg-gradient-to-r from-amber-700 via-amber-600 to-yellow-600 rounded-2xl p-4 text-white shadow-md flex items-center justify-between">
        <div>
          <span className="text-xs uppercase tracking-wider text-amber-200 font-semibold font-myanmar">
            ယနေ့ရက်စွဲ: {formatDate(new Date())}
          </span>
          <h2 className="text-xl font-bold font-myanmar mt-0.5">
            {mm.today.title}
          </h2>
        </div>
        <Link
          href="/rentals/new"
          className="bg-white text-amber-900 font-bold px-3 py-2 rounded-xl text-xs flex items-center space-x-1 shadow hover:bg-amber-50 active:scale-95 transition"
        >
          <Sparkles className="w-4 h-4 text-amber-600" />
          <span className="font-myanmar">အသစ်ငှားမည်</span>
        </Link>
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
              {formatNumber(overdueRentals.length)}
            </span>
          </h3>
        </div>

        {overdueRentals.length === 0 ? (
          <div className="bg-white rounded-xl p-4 border border-stone-200 text-center text-xs text-stone-500 font-myanmar">
            {mm.today.noOverdue}
          </div>
        ) : (
          <div className="grid gap-3">
            {overdueRentals.map(({ rental, daysLate, lateFee }) => (
              <div
                key={rental.id}
                className="bg-red-50/70 border-2 border-red-300 rounded-xl p-3.5 shadow-sm space-y-2.5"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-red-800 bg-red-200/80 px-2 py-0.5 rounded-md font-myanmar">
                      ⚠️ {formatNumber(daysLate)} {mm.units.days} ကျော်လွန်နေပါသည်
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

                <div className="text-xs text-stone-700 space-y-1 bg-white/80 p-2.5 rounded-lg border border-red-200">
                  <div className="flex justify-between">
                    <span className="text-stone-500 font-myanmar">
                      သတ်မှတ်ပြန်အပ်ရက်:
                    </span>
                    <span className="font-semibold text-stone-800">
                      {formatDate(rental.return_date)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-red-700 font-bold font-myanmar">
                      ကျသင့်ဒဏ်ကြေး (ယခုအထိ):
                    </span>
                    <span className="font-bold text-red-700">
                      {formatCurrency(lateFee)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500 font-myanmar">ငှားထားသော ပစ္စည်း:</span>
                    <span className="font-semibold text-stone-800">
                      {(rental.rental_items || [])
                        .map((ri) => ri.item?.code || 'ပစ္စည်း')
                        .join(', ')}
                    </span>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <Link
                    href={`/rentals/${rental.id}/return`}
                    className="w-full text-center bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-4 rounded-xl text-xs active:scale-95 transition shadow font-myanmar flex items-center justify-center space-x-1"
                  >
                    <span>{mm.actions.returnItem} စစ်ဆေးလက်ခံမည်</span>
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
              {formatNumber(returnsToday.length)}
            </span>
          </h3>
        </div>

        {returnsToday.length === 0 ? (
          <div className="bg-white rounded-xl p-4 border border-stone-200 text-center text-xs text-stone-500 font-myanmar">
            {mm.today.noReturns}
          </div>
        ) : (
          <div className="grid gap-3">
            {returnsToday.map((rental) => (
              <div
                key={rental.id}
                className="bg-white border border-amber-200 rounded-xl p-3.5 shadow-sm space-y-2.5"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="text-base font-bold text-stone-900 font-myanmar">
                      {rental.customer?.name}
                    </h4>
                    <p className="text-xs text-stone-500">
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

                <div className="text-xs bg-stone-50 p-2 rounded-lg space-y-1">
                  <div className="flex justify-between">
                    <span className="text-stone-500 font-myanmar">ပစ္စည်းများ:</span>
                    <span className="font-semibold">
                      {(rental.rental_items || [])
                        .map((ri) => ri.item?.code)
                        .join(', ')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500 font-myanmar">စပေါ်ငွေ:</span>
                    <span className="font-semibold text-amber-800">
                      {formatCurrency(rental.deposit_amount)}
                    </span>
                  </div>
                </div>

                <Link
                  href={`/rentals/${rental.id}/return`}
                  className="w-full text-center bg-amber-600 hover:bg-amber-700 text-white font-bold py-2 px-4 rounded-xl text-xs active:scale-95 transition shadow font-myanmar flex items-center justify-center space-x-1"
                >
                  <span>{mm.actions.returnItem}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 📤 PICKUPS SCHEDULED TODAY */}
      <section className="space-y-3">
        <div className="flex items-center space-x-2">
          <div className="p-1.5 rounded-lg bg-emerald-100 text-emerald-800">
            <PackageCheck className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-stone-900 font-myanmar flex items-center">
            {mm.today.pickupsToday}
            <span className="ml-2 px-2 py-0.5 rounded-full text-xs bg-emerald-600 text-white font-sans font-bold">
              {formatNumber(pickupsToday.length)}
            </span>
          </h3>
        </div>

        {pickupsToday.length === 0 ? (
          <div className="bg-white rounded-xl p-4 border border-stone-200 text-center text-xs text-stone-500 font-myanmar">
            {mm.today.noPickups}
          </div>
        ) : (
          <div className="grid gap-3">
            {pickupsToday.map((rental) => (
              <div
                key={rental.id}
                className="bg-white border border-stone-200 rounded-xl p-3.5 shadow-sm space-y-2.5"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="text-base font-bold text-stone-900 font-myanmar">
                      {rental.customer?.name}
                    </h4>
                    <p className="text-xs text-stone-500">
                      ဖုန်း: {rental.customer?.phone}
                    </p>
                  </div>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-800 font-myanmar">
                    ကြိုတင်စာရင်း
                  </span>
                </div>

                <div className="text-xs bg-stone-50 p-2 rounded-lg space-y-1">
                  <div className="flex justify-between">
                    <span className="text-stone-500 font-myanmar">ငှားရမ်းခ စုစုပေါင်း:</span>
                    <span className="font-semibold">
                      {formatCurrency(rental.rental_fee)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500 font-myanmar">ပေးပြီး စရန်ငွေ:</span>
                    <span className="font-semibold text-emerald-700">
                      {formatCurrency(rental.advance_paid)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500 font-myanmar">ပစ္စည်းစုံလင်မှု:</span>
                    <span className="font-semibold">
                      {(rental.rental_items || [])
                        .map((ri) => `${ri.item?.code} (${ri.pieces_out} ခု)`)
                        .join(', ')}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => handleMarkPickedUp(rental.id)}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-4 rounded-xl text-xs active:scale-95 transition shadow font-myanmar flex items-center justify-center space-x-1"
                >
                  <PackageCheck className="w-4 h-4 mr-1" />
                  <span>{mm.actions.markPickedUp}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
