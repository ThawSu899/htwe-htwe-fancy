'use client'

import React, { useEffect, useState } from 'react'
import { useApp } from '@/context/AppContext'
import { mm } from '@/lib/i18n/mm'
import { itemsDal } from '@/lib/dal/items'
import { rentalsDal } from '@/lib/dal/rentals'
import { Item, ItemStaffView, Rental } from '@/types/database'
import { parsePostgresDaterange, shiftDate } from '@/lib/logic/booking'
import {
  format,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameDay,
  parseISO,
  isWithinInterval,
} from 'date-fns'
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Info } from 'lucide-react'

export default function CalendarPage() {
  const { formatDate, formatNumber, userRole } = useApp()
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [items, setItems] = useState<(Item | ItemStaffView)[]>([])
  const [rentals, setRentals] = useState<Rental[]>([])
  const [selectedItemCode, setSelectedItemCode] = useState<string>('all')

  useEffect(() => {
    async function loadData() {
      const [itemsData, rentalsData] = await Promise.all([
        itemsDal.getItems(userRole),
        rentalsDal.getRentals(),
      ])
      setItems(itemsData)
      setRentals(rentalsData)
    }
    loadData()
  }, [userRole])

  const monthStart = startOfMonth(currentMonth)
  const monthEnd = endOfMonth(currentMonth)
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd })

  const prevMonth = () => setCurrentMonth(subMonths(currentMonth, 1))
  const nextMonth = () => setCurrentMonth(addMonths(currentMonth, 1))

  // Extract all active bookings per item
  const activeBookings = rentals
    .filter((r) => r.status !== 'cancelled' && r.status !== 'returned' && !r.deleted_at)
    .flatMap((r) => {
      return (r.rental_items || []).map((ri) => {
        const parsed = ri.blocked_range
          ? parsePostgresDaterange(ri.blocked_range)
          : { start: r.pickup_date, end: shiftDate(r.return_date, 1) }

        return {
          rentalId: r.id,
          customerName: r.customer?.name || 'ဖောက်သည်',
          itemId: ri.item_id,
          pickupDate: r.pickup_date,
          returnDate: r.return_date,
          blockedRange: parsed,
          status: r.status,
        }
      })
    })

  const filteredItems =
    selectedItemCode === 'all'
      ? items
      : items.filter((i) => i.code === selectedItemCode)

  return (
    <div className="space-y-4 pb-6">
      {/* Header & Month Controls */}
      <div className="flex items-center justify-between bg-white p-3.5 rounded-2xl border border-stone-200 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-stone-900 font-myanmar flex items-center space-x-1.5">
            <CalendarIcon className="w-5 h-5 text-amber-600" />
            <span>{mm.calendar.title}</span>
          </h2>
          <p className="text-xs text-stone-500 font-myanmar mt-0.5">
            {format(currentMonth, 'MMMM yyyy')}
          </p>
        </div>

        <div className="flex items-center space-x-1">
          <button
            type="button"
            aria-label="ယခင်လ"
            onClick={prevMonth}
            className="p-2 rounded-lg border border-stone-200 hover:bg-stone-50 active:scale-95"
            title="ယခင်လ"
          >
            <ChevronLeft className="w-4 h-4 text-stone-700" />
          </button>
          <button
            type="button"
            aria-label="နောက်လ"
            onClick={nextMonth}
            className="p-2 rounded-lg border border-stone-200 hover:bg-stone-50 active:scale-95"
            title="နောက်လ"
          >
            <ChevronRight className="w-4 h-4 text-stone-700" />
          </button>
        </div>
      </div>

      {/* Item filter selector */}
      <div className="flex items-center space-x-2 bg-white p-2.5 rounded-xl border border-stone-200">
        <span className="text-xs text-stone-500 font-myanmar whitespace-nowrap">
          ပစ္စည်းရွေးချယ်ရန်:
        </span>
        <select
          value={selectedItemCode}
          onChange={(e) => setSelectedItemCode(e.target.value)}
          className="w-full text-xs p-1.5 border rounded-lg bg-stone-50 font-myanmar focus:ring-2 focus:ring-amber-500"
        >
          <option value="all">ရတနာပစ္စည်း အားလုံး</option>
          {items.map((it) => (
            <option key={it.id} value={it.code}>
              {it.code} - {it.name}
            </option>
          ))}
        </select>
      </div>

      {/* Legend / Buffer Note */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start space-x-2 text-xs text-amber-950 font-myanmar">
        <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p>{mm.calendar.bufferNote}</p>
          <div className="flex items-center space-x-4 pt-1 text-[11px]">
            <div className="flex items-center space-x-1">
              <span className="w-3 h-3 rounded bg-amber-500 inline-block" />
              <span>ငှားရမ်းထားသည့်ရက်</span>
            </div>
            <div className="flex items-center space-x-1">
              <span className="w-3 h-3 rounded bg-stone-300 bg-hatch border border-stone-400 inline-block" />
              <span>ကြားခံရက် (Buffer Day)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Timeline Calendar Matrix */}
      <div className="bg-white rounded-2xl border border-stone-200 p-3 shadow-sm overflow-x-auto">
        <div className="min-w-[650px] space-y-3">
          {filteredItems.map((item) => {
            const itemBookings = activeBookings.filter((b) => b.itemId === item.id)

            return (
              <div key={item.id} className="border-b border-stone-100 pb-3 last:border-0 last:pb-0">
                {/* Item label */}
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center space-x-2">
                    <span className="text-xs font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded font-sans">
                      {item.code}
                    </span>
                    <span className="text-xs font-bold text-stone-800 font-myanmar">
                      {item.name}
                    </span>
                  </div>
                  <span className="text-[11px] text-stone-400 font-myanmar">
                    {formatNumber(itemBookings.length)} ကြိမ် ကြိုတင်ငှားထား
                  </span>
                </div>

                {/* Days Grid Strip */}
                <div className="grid grid-cols-7 sm:grid-cols-14 md:grid-cols-31 gap-1">
                  {daysInMonth.map((day) => {
                    const dayStr = format(day, 'yyyy-MM-dd')
                    const dayNum = format(day, 'd')

                    // Find if day falls into rental or buffer
                    let isRentalDay = false
                    let isBufferDay = false
                    let matchedBooking: (typeof activeBookings)[number] | null = null

                    for (const b of itemBookings) {
                      const pickup = parseISO(b.pickupDate)
                      const ret = parseISO(b.returnDate)
                      const blockedStart = parseISO(b.blockedRange.start)
                      const blockedEnd = parseISO(b.blockedRange.end)

                      if (
                        isWithinInterval(day, { start: pickup, end: ret }) ||
                        isSameDay(day, pickup) ||
                        isSameDay(day, ret)
                      ) {
                        isRentalDay = true
                        matchedBooking = b
                        break
                      } else if (
                        isWithinInterval(day, { start: blockedStart, end: blockedEnd })
                      ) {
                        isBufferDay = true
                        matchedBooking = b
                        break
                      }
                    }

                    return (
                      <div
                        key={dayStr}
                        title={
                          matchedBooking
                            ? `${dayStr}: ${matchedBooking.customerName} (${
                                isRentalDay ? 'ငှားရမ်းထား' : 'ကြားခံရက်'
                              })`
                            : `${dayStr}: အားလပ်နေသည်`
                        }
                        className={`h-9 rounded-md flex flex-col items-center justify-center text-[10px] font-sans transition ${
                          isRentalDay
                            ? 'bg-amber-600 text-white font-bold shadow-sm'
                            : isBufferDay
                            ? 'bg-hatch border border-stone-300 text-stone-600 font-semibold'
                            : 'bg-stone-50 hover:bg-stone-100 text-stone-600 border border-stone-200'
                        }`}
                      >
                        <span>{formatNumber(dayNum)}</span>
                        {isRentalDay && <span className="text-[8px] leading-none">ငှား</span>}
                        {isBufferDay && <span className="text-[8px] leading-none text-stone-500">Buffer</span>}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
