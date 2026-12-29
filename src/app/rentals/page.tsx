'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useApp } from '@/context/AppContext'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import { RentalVoucherModal } from '@/components/RentalVoucherModal'
import { downloadCsvFile, generateRentalsCsv } from '@/lib/utils/csv'
import { getErrorMessage } from '@/lib/utils/error'
import { mm } from '@/lib/i18n/mm'
import { rentalsDal } from '@/lib/dal/rentals'
import { Rental, RentalStatus } from '@/types/database'
import { calculateLateFee } from '@/lib/logic/lateFee'
import { buildBurmeseMessage } from '@/lib/crm/messageTemplates'
import { format, isBefore, parseISO, startOfDay } from 'date-fns'
import {
  Sparkles,
  Plus,
  Search,
  Calendar,
  Phone,
  ArrowRight,
  Clock,
  CheckCircle2,
  AlertOctagon,
  XCircle,
  Gem,
  Coins,
  ChevronRight,
  Receipt,
  Download,
  Copy,
  Check,
} from 'lucide-react'

export default function RentalsListPage() {
  const { formatCurrency, formatDate, formatNumber } = useApp()
  const { showError, showSuccess } = useFeedback()
  const [rentals, setRentals] = useState<Rental[]>([])
  const [voucherRental, setVoucherRental] = useState<Rental | null>(null)
  const [copiedReminderId, setCopiedReminderId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 20

  const loadData = async () => {
    setLoading(true)
    try {
      const data = await rentalsDal.getRentals()
      setRentals(data)
    } catch (err: unknown) {
      console.error('Failed to load rentals:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleMarkPickedUp = async (rentalId: string) => {
    try {
      await rentalsDal.updateRentalStatus(rentalId, 'picked_up')
      await loadData()
    } catch (err: unknown) {
      showError(`အမှားဖြစ်ပေါ်ပါသည်: ${getErrorMessage(err)}`)
    }
  }

  const todayStr = format(new Date(), 'yyyy-MM-dd')
  const todayDate = startOfDay(new Date())

  const filteredRentals = rentals.filter((r) => {
    const q = searchQuery.toLowerCase().trim()
    const matchesSearch =
      !q ||
      r.customer?.name.toLowerCase().includes(q) ||
      (r.customer?.phone && r.customer.phone.includes(q)) ||
      (r.notes && r.notes.toLowerCase().includes(q)) ||
      (r.rental_items || []).some((ri) =>
        ri.item?.name?.toLowerCase().includes(q) || ri.item?.code?.toLowerCase().includes(q)
      )

    if (!matchesSearch) return false

    if (statusFilter === 'all') return true
    if (statusFilter === 'overdue') {
      return r.status === 'picked_up' && isBefore(parseISO(r.return_date), todayDate)
    }
    return r.status === statusFilter
  })

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, statusFilter])

  const totalPages = Math.ceil(filteredRentals.length / pageSize) || 1
  const paginatedRentals = filteredRentals.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  )

  const getStatusBadge = (r: Rental) => {
    const isOverdue = r.status === 'picked_up' && isBefore(parseISO(r.return_date), todayDate)
    if (isOverdue) {
      const lateInfo = calculateLateFee(r.return_date, todayStr, 0)
      return (
        <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800 border border-red-300 font-myanmar">
          <AlertOctagon className="w-3.5 h-3.5 text-red-600" />
          <span>ရက်လွန် ({formatNumber(lateInfo.daysLate)} ရက်)</span>
        </span>
      )
    }

    switch (r.status) {
      case 'booked':
        return (
          <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300 font-myanmar">
            <Clock className="w-3.5 h-3.5 text-amber-700" />
            <span>စရန်တင်ပြီး (Booked)</span>
          </span>
        )
      case 'picked_up':
        return (
          <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-900 border border-blue-300 font-myanmar">
            <Sparkles className="w-3.5 h-3.5 text-blue-700" />
            <span>ထုတ်ယူထားဆဲ (Active)</span>
          </span>
        )
      case 'returned':
        return (
          <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300 font-myanmar">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
            <span>အပ်နှံပြီး (Completed)</span>
          </span>
        )
      case 'cancelled':
        return (
          <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-stone-100 text-stone-600 border border-stone-300 font-myanmar">
            <XCircle className="w-3.5 h-3.5 text-stone-500" />
            <span>ပယ်ဖျက်ပြီး (Cancelled)</span>
          </span>
        )
      default:
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-stone-100 text-stone-700 font-sans">
            {r.status}
          </span>
        )
    }
  }

  const filterTabs = [
    { id: 'all', label: 'အားလုံး' },
    { id: 'booked', label: 'စရန်တင်ပြီး' },
    { id: 'picked_up', label: 'ထုတ်ယူထားဆဲ' },
    { id: 'overdue', label: 'ရက်လွန်' },
    { id: 'returned', label: 'အပ်နှံပြီး' },
    { id: 'cancelled', label: 'ပယ်ဖျက်ပြီး' },
  ]

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="bg-gradient-to-r from-stone-900 via-stone-800 to-amber-950 rounded-2xl p-5 text-white shadow-lg border border-amber-900/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-wider text-amber-300 font-semibold font-myanmar flex items-center space-x-1">
            <Calendar className="w-4 h-4 text-amber-400" />
            <span>အငှားစာချုပ်များ စီမံခန့်ခွဲမှု</span>
          </span>
          <h2 className="text-2xl font-bold font-myanmar mt-1 text-white">
            Rentals Management
          </h2>
          <p className="text-xs text-stone-300 font-myanmar mt-0.5">
            ငှားရမ်းမှု၊ ထုတ်ယူမှုနှင့် ပြန်လည်အပ်နှံမှု စာရင်းအားလုံး
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const csv = generateRentalsCsv(filteredRentals)
              downloadCsvFile(csv, `HtweHtwe_Rentals_${new Date().toISOString().slice(0, 10)}.csv`)
            }}
            className="bg-stone-900 hover:bg-stone-800 text-amber-300 border border-amber-700/60 font-bold px-3.5 py-2.5 rounded-xl text-xs flex items-center space-x-1.5 shadow-md active:scale-95 transition"
          >
            <Download className="w-4 h-4" />
            <span className="font-myanmar">CSV ထုတ်မည်</span>
          </button>

          <Link
            href="/rentals/new"
            className="bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-stone-950 font-bold px-4 py-2.5 rounded-xl text-xs flex items-center space-x-1.5 shadow-md active:scale-95 transition"
          >
            <Plus className="w-4 h-4 text-stone-950 stroke-[3]" />
            <span className="font-myanmar font-extrabold">ငှားရမ်းမှုအသစ်ပြုမည်</span>
          </Link>
        </div>
      </div>

      {/* Search & Status Filters */}
      <div className="space-y-3">
        <div className="relative w-full">
          <Search className="absolute left-3.5 top-3 w-4 h-4 text-stone-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ဖောက်သည်အမည်၊ ဖုန်းနံပါတ် သို့မဟုတ် ပစ္စည်းကုဒ်ဖြင့် ရှာဖွေပါ..."
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-stone-200 rounded-xl text-xs font-myanmar focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-sm"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex space-x-2 overflow-x-auto pb-1 scrollbar-none">
          {filterTabs.map((tab) => {
            const isActive = statusFilter === tab.id
            return (
              <button
                type="button"
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-myanmar whitespace-nowrap transition active:scale-95 font-medium ${
                  isActive
                    ? 'bg-amber-600 text-white shadow-sm font-bold'
                    : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Rentals List */}
      {loading ? (
        <div className="p-12 text-center text-xs text-stone-500 font-myanmar">
          ငှားရမ်းမှု မှတ်တမ်းများကို ရယူနေပါသည်...
        </div>
      ) : filteredRentals.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 border border-stone-200 text-center space-y-2 shadow-sm">
          <Calendar className="w-8 h-8 text-amber-500 mx-auto opacity-70" />
          <h4 className="text-sm font-bold text-stone-800 font-myanmar">ငှားရမ်းမှု မှတ်တမ်း မတွေ့ရှိပါ</h4>
          <p className="text-xs text-stone-500 font-myanmar">
            ရွေးချယ်ထားသော အခြေအနေ သို့မဟုတ် ရှာဖွေမှုနှင့် ကိုက်ညီသော စာချုပ်မရှိသေးပါ။
          </p>
        </div>
      ) : (
        <>
          <div className="space-y-3">
          {paginatedRentals.map((rental) => {
            const totalPaid = (rental.payments || [])
              .filter((p) => !p.deleted_at)
              .reduce((sum, p) => sum + Number(p.amount), 0)
            const remainingBalance = Math.max(0, Number(rental.rental_fee) - totalPaid)
            const items = rental.rental_items || []
            const isPickedUp = rental.status === 'picked_up'
            const isBooked = rental.status === 'booked'
            const isOverdue = isPickedUp && isBefore(parseISO(rental.return_date), todayDate)
            const lateDays = isOverdue ? calculateLateFee(rental.return_date, todayStr, 0).daysLate : 0
            const phone = rental.customer?.phone?.trim() || ''

            const handleCopyRentalReminder = async () => {
              try {
                const itemNames = items
                  .map((ri) => ri.item?.name || ri.item?.code)
                  .filter(Boolean)
                  .join('၊ ')
                const templateType = isBooked
                  ? 'rental_confirmation'
                  : isOverdue
                  ? 'overdue_return_notification'
                  : 'upcoming_return_reminder'
                const text = buildBurmeseMessage(templateType, {
                  customerName: rental.customer?.name || 'ဖောက်သည်',
                  customerPhone: phone || undefined,
                  rentalId: rental.id,
                  itemNames: itemNames || undefined,
                  pickupDate: formatDate(rental.pickup_date),
                  returnDate: formatDate(rental.return_date),
                  daysOverdue: isOverdue ? lateDays : undefined,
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

            return (
              <div
                key={rental.id}
                className="bg-white rounded-2xl border border-stone-200/90 p-4 shadow-sm hover:shadow transition space-y-3"
              >
                {/* Header: Customer, Status, Phone */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-stone-900 font-myanmar flex items-center space-x-2">
                      <span>{rental.customer?.name || 'ဖောက်သည်'}</span>
                    </h3>
                    <p className="text-xs text-stone-500 font-sans flex items-center space-x-1 mt-0.5">
                      {phone ? (
                        <a
                          href={`tel:${phone}`}
                          className="text-amber-800 hover:underline font-medium"
                        >
                          {phone}
                        </a>
                      ) : (
                        <span>ဖုန်းနံပါတ်မရှိ</span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center space-x-2">
                    {rental.customer?.phone && (
                      <a
                        href={`tel:${rental.customer.phone}`}
                        className="p-1.5 rounded-lg bg-stone-100 text-stone-700 hover:bg-amber-100 transition active:scale-95"
                        title="ဖုန်းခေါ်မည်"
                      >
                        <Phone className="w-3.5 h-3.5 text-emerald-700" />
                      </a>
                    )}
                    {getStatusBadge(rental)}
                  </div>
                </div>

                {/* Date & Items Overview */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-stone-50 p-3 rounded-xl border border-stone-200/60 font-myanmar">
                  <div className="space-y-1">
                    <div className="flex justify-between">
                      <span className="text-stone-500">ထုတ်ယူမည့်ရက်:</span>
                      <span className="font-semibold text-stone-800 font-sans">
                        {formatDate(rental.pickup_date)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">ပြန်အပ်မည့်ရက်:</span>
                      <span className="font-semibold text-stone-800 font-sans">
                        {formatDate(rental.return_date)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1 sm:border-l sm:border-stone-200 sm:pl-3">
                    <div className="flex justify-between">
                      <span className="text-stone-500">စုစုပေါင်း ငှားရမ်းခ:</span>
                      <span className="font-bold text-stone-900 font-sans">
                        {formatCurrency(rental.rental_fee)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">ပေးသွင်းပြီး:</span>
                      <span className="font-semibold text-emerald-700 font-sans">
                        {formatCurrency(totalPaid)}
                      </span>
                    </div>
                    {remainingBalance > 0 && (
                      <div className="flex justify-between">
                        <span className="text-stone-500">ရရန်ကျန်ငွေ:</span>
                        <span className="font-bold text-rose-700 font-sans">
                          {formatCurrency(remainingBalance)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Items chips */}
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {items.map((ri) => (
                    <span
                      key={ri.id}
                      className="inline-flex items-center space-x-1 bg-amber-50 text-amber-900 border border-amber-200/80 px-2 py-0.5 rounded-lg text-[11px]"
                    >
                      <Gem className="w-3 h-3 text-amber-600" />
                      <span className="font-bold font-sans">{ri.item?.code || 'JW'}</span>
                      <span className="font-myanmar truncate max-w-[140px]">
                        {ri.item?.name}
                      </span>
                      <span className="text-stone-400 font-sans">({ri.pieces_out} ခု)</span>
                    </span>
                  ))}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap justify-end gap-2 pt-1 border-t border-stone-100">
                  {(isBooked || isPickedUp) && phone && (
                    <a
                      href={`tel:${phone}`}
                      aria-label={`${rental.customer?.name || 'ဖောက်သည်'} သို့ ဖုန်းခေါ်မည်`}
                      className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 font-bold rounded-xl text-xs font-myanmar active:scale-95 transition flex items-center space-x-1"
                    >
                      <Phone className="w-3.5 h-3.5 text-sky-700" />
                      <span>ဖုန်းခေါ်</span>
                    </a>
                  )}

                  {(isBooked || isPickedUp) && (
                    <button
                      type="button"
                      onClick={handleCopyRentalReminder}
                      aria-label="သတိပေးစာ ကူးယူမည်"
                      className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold rounded-xl text-xs font-myanmar active:scale-95 transition flex items-center space-x-1"
                    >
                      {copiedReminderId === rental.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-amber-700" />
                      )}
                      <span>{copiedReminderId === rental.id ? 'ကူးပြီး' : 'သတိပေးစာ'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setVoucherRental(rental)}
                    className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-300 font-bold rounded-xl text-xs font-myanmar active:scale-95 transition flex items-center space-x-1"
                  >
                    <Receipt className="w-3.5 h-3.5 text-amber-700" />
                    <span>ဘောင်ချာ</span>
                  </button>

                  {isBooked && (
                    <button
                      type="button"
                      onClick={() => handleMarkPickedUp(rental.id)}
                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs font-myanmar shadow-sm active:scale-95 transition"
                    >
                      ထုတ်ပေးပြီး (Mark Picked Up)
                    </button>
                  )}

                  {isPickedUp && (
                    <Link
                      href={`/rentals/${rental.id}/return`}
                      className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs font-myanmar shadow-sm active:scale-95 transition flex items-center space-x-1"
                    >
                      <span>{mm.actions.returnItem}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between bg-white px-4 py-3 rounded-2xl border border-stone-200 shadow-sm text-xs font-myanmar">
            <span className="text-stone-500">
              စာမျက်နှာ {currentPage} / {totalPages} (စုစုပေါင်း {filteredRentals.length} ခု)
            </span>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 rounded-xl border border-stone-200 text-stone-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-stone-50 font-medium"
              >
                နောက်သို့
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="px-3 py-1.5 rounded-xl border border-stone-200 text-stone-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-stone-50 font-medium"
              >
                ရှေ့သို့
              </button>
            </div>
          </div>
        )}
      </>
      )}

      <RentalVoucherModal
        isOpen={Boolean(voucherRental)}
        onClose={() => setVoucherRental(null)}
        rental={voucherRental}
      />
    </div>
  )
}
