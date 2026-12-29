'use client'

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useApp } from '@/context/AppContext'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import { PhotoUploadInput } from '@/components/PhotoUploadInput'
import { RentalVoucherModal } from '@/components/RentalVoucherModal'
import { getErrorMessage } from '@/lib/utils/error'
import { mm } from '@/lib/i18n/mm'
import { itemsDal } from '@/lib/dal/items'
import { customersDal } from '@/lib/dal/customers'
import { rentalsDal } from '@/lib/dal/rentals'
import { Customer, Item, ItemStaffView, Rental } from '@/types/database'
import {
  checkItemAvailability,
  parsePostgresDaterange,
} from '@/lib/logic/booking'
import { differenceInCalendarDays, format, addDays } from 'date-fns'
import {
  Search,
  UserCheck,
  UserPlus,
  AlertTriangle,
  CheckCircle,
  Camera,
  ArrowRight,
  ShieldAlert,
  Coins,
} from 'lucide-react'

export default function NewRentalPage() {
  const router = useRouter()
  const { formatCurrency, formatDate, formatNumber } = useApp()
  const { showError, showToast } = useFeedback()
  const [createdRental, setCreatedRental] = useState<Rental | null>(null)

  // Step state
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)

  // 1. Customer state
  const [phoneSearch, setPhoneSearch] = useState('')
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [isNewCustomer, setIsNewCustomer] = useState(false)
  const [newName, setNewName] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [newAddress, setNewAddress] = useState('')

  // 2. Dates state (Defaults to today and 2 days later)
  const [pickupDate, setPickupDate] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [returnDate, setReturnDate] = useState(
    format(addDays(new Date(), 2), 'yyyy-MM-dd')
  )

  // 3. Items and availability
  const [allItems, setAllItems] = useState<(Item | ItemStaffView)[]>([])
  const [activeBookings, setActiveBookings] = useState<any[]>([])
  const [selectedItems, setSelectedItems] = useState<
    { item: Item | ItemStaffView; pieces_out: number; photo_out_url?: string }[]
  >([])

  // 4. Financials (Cash only, No deposits in Phase 5.7+)
  const [advancePaid, setAdvancePaid] = useState<number>(30000)
  const [rentalNotes, setRentalNotes] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Load all items and bookings
  useEffect(() => {
    async function init() {
      const [items, bookings] = await Promise.all([
        itemsDal.getItems(),
        rentalsDal.getActiveBookings(),
      ])
      setAllItems(items)
      setActiveBookings(bookings)
    }
    init()
  }, [])

  // Calculate rental days
  const rentalDays = Math.max(
    1,
    differenceInCalendarDays(new Date(returnDate), new Date(pickupDate))
  )

  // Filter available items: only items not in conflict for selected dates + buffers and not damaged/in repair
  const availableItems = allItems.filter((item) => {
    if (item.status === 'repair' || item.status === 'damaged') return false

    const bookingsForAvailability = activeBookings.map((b) => ({
      itemId: b.itemId,
      blockedRange: parsePostgresDaterange(b.blockedRange),
      isActive: true,
    }))

    const check = checkItemAvailability(
      item.id,
      pickupDate,
      returnDate,
      bookingsForAvailability,
      0,
      1
    )
    return check.isAvailable
  })

  // Customer phone lookup
  const handlePhoneLookup = async () => {
    if (!phoneSearch.trim()) return
    const found = await customersDal.findCustomerByPhone(phoneSearch)
    if (found) {
      setCustomer(found)
      setIsNewCustomer(false)
    } else {
      setCustomer(null)
      setIsNewCustomer(true)
      setNewPhone(phoneSearch.trim())
    }
  }

  // Create new customer inline
  const handleCreateCustomerInline = async () => {
    if (!newName.trim() || !newPhone.trim()) return
    const created = await customersDal.createCustomer({
      name: newName.trim(),
      phone: newPhone.trim(),
      address: newAddress.trim() || null,
      flagged: false,
      notes: 'အသစ်ငှားရမ်းချိန် စာရင်းသွင်းခဲ့သည်',
    })
    setCustomer(created)
    setIsNewCustomer(false)
  }

  // Toggle item selection
  const handleToggleSelectItem = (item: Item | ItemStaffView) => {
    const exists = selectedItems.find((s) => s.item.id === item.id)
    if (exists) {
      setSelectedItems(selectedItems.filter((s) => s.item.id !== item.id))
    } else {
      setSelectedItems([
        ...selectedItems,
        {
          item,
          pieces_out: item.pieces_count,
          photo_out_url: item.photo_url || undefined,
        },
      ])
    }
  }

  // Calculate total rental fee
  const totalRentalFee = selectedItems.reduce((sum, s) => {
    return sum + s.item.daily_rent_price * rentalDays
  }, 0)

  // Remaining balance
  const remainingBalance = Math.max(0, totalRentalFee - advancePaid)

  // Final submit
  const handleConfirmAndSave = async () => {
    if (!customer) return
    if (selectedItems.length === 0) return

    setIsSubmitting(true)
    try {
      const created = await rentalsDal.createRental({
        customer_id: customer.id,
        pickup_date: pickupDate,
        return_date: returnDate,
        rental_fee: totalRentalFee,
        advance_paid: advancePaid,
        deposit_amount: 0, // Strictly 0
        notes: rentalNotes.trim() || undefined,
        items: selectedItems.map((s) => ({
          item_id: s.item.id,
          pieces_out: s.pieces_out,
          condition_out: 'good',
          photo_out_url: s.photo_out_url,
        })),
      })

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        showToast('အော့ဖ်လိုင်းအဖြစ် အောင်မြင်စွာ မှတ်တမ်းတင်ပြီးပါပြီ။ အင်တာနက်ပြန်ရပါက စနစ်သို့ အလိုအလျောက် ချိန်ကိုက်ပေးပါမည်။', 'info')
      }

      const hydratedRental: Rental = {
        ...created,
        customer: created.customer || customer,
        rental_items:
          created.rental_items && created.rental_items.length > 0
            ? created.rental_items.map((ri) => ({
                ...ri,
                item:
                  ri.item ||
                  selectedItems.find((s) => s.item.id === ri.item_id)?.item,
              }))
            : selectedItems.map((s, idx) => ({
                id: `ri-local-${idx}`,
                rental_id: created.id,
                item_id: s.item.id,
                pieces_out: s.pieces_out,
                condition_out: 'good',
                photo_out_url: s.photo_out_url || null,
                is_active: true,
                item: s.item,
              })),
      }
      setCreatedRental(hydratedRental)
    } catch (err: unknown) {
      showError(`ငှားရမ်းမှု သိမ်းဆည်းရာတွင် အမှားဖြစ်ပေါ်ပါသည်: ${getErrorMessage(err)}`)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-4 pb-8 max-w-xl mx-auto">
      {/* Step Bar */}
      <div className="bg-white p-3 rounded-2xl border border-stone-200 shadow-sm flex items-center justify-between text-xs font-myanmar font-semibold">
        <span className={step === 1 ? 'text-amber-800 font-bold' : 'text-stone-400'}>
          ၁။ ဖောက်သည်
        </span>
        <span>→</span>
        <span className={step === 2 ? 'text-amber-800 font-bold' : 'text-stone-400'}>
          ၂။ ရက်စွဲ/ပစ္စည်း
        </span>
        <span>→</span>
        <span className={step === 3 ? 'text-amber-800 font-bold' : 'text-stone-400'}>
          ၃။ ငွေကြေး
        </span>
        <span>→</span>
        <span className={step === 4 ? 'text-amber-800 font-bold' : 'text-stone-400'}>
          ၄။ အတည်ပြုချက်
        </span>
      </div>

      {/* STEP 1: CUSTOMER LOOKUP */}
      {step === 1 && (
        <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-stone-900 font-myanmar">
            {mm.newRental.step1}
          </h3>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-stone-700 font-myanmar">
              {mm.newRental.phoneLookup}
            </label>
            <div className="flex space-x-2">
              <input
                type="tel"
                placeholder="09..."
                value={phoneSearch}
                onChange={(e) => setPhoneSearch(e.target.value)}
                className="flex-1 p-2.5 text-sm border rounded-xl font-sans focus:ring-2 focus:ring-amber-500"
              />
              <button
                type="button"
                onClick={handlePhoneLookup}
                className="bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-xl text-xs font-bold font-myanmar active:scale-95 transition"
              >
                ရှာမည်
              </button>
            </div>
          </div>

          {/* Found Customer Card */}
          {customer && (
            <div className="bg-emerald-50/70 border-2 border-emerald-300 rounded-xl p-3.5 space-y-2">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[11px] font-bold text-emerald-800 font-myanmar flex items-center">
                    <UserCheck className="w-3.5 h-3.5 mr-1" />
                    ဖောက်သည် မှတ်တမ်းတွေ့ရှိပါသည်
                  </span>
                  <h4 className="text-base font-bold text-stone-900 font-myanmar mt-0.5">
                    {customer.name}
                  </h4>
                  <p className="text-xs text-stone-600 font-sans">{customer.phone}</p>
                </div>

                {customer.flagged && (
                  <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold font-myanmar flex items-center">
                    <ShieldAlert className="w-3 h-3 mr-1" />
                    သတိပြုရန်
                  </span>
                )}
              </div>

              {customer.address && (
                <p className="text-xs text-stone-600 font-myanmar">
                  လိပ်စာ: {customer.address}
                </p>
              )}

              {customer.flagged && (
                <div className="bg-red-100 p-2 rounded-lg text-xs text-red-900 font-myanmar flex items-start space-x-1">
                  <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  <span>
                    သတိပေးချက်: ဤဖောက်သည်သည် ယခင်က ရက်ကျော်ခြင်း/ပစ္စည်းပျက်စီးမှု စသည့် မှတ်တမ်းရှိခဲ့ဖူးပါသည်!
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Inline New Customer Creation */}
          {isNewCustomer && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center space-x-1.5 text-amber-900 text-xs font-bold font-myanmar">
                <UserPlus className="w-4 h-4" />
                <span>ဖောက်သည်အသစ် စာရင်းသွင်းရန်</span>
              </div>

              <div className="space-y-2 text-xs">
                <div>
                  <label className="font-semibold text-stone-700 font-myanmar">အမည် *</label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="w-full mt-1 p-2 border rounded-lg bg-white font-myanmar"
                    placeholder="ဖောက်သည် အမည် ရိုက်ထည့်ပါ"
                  />
                </div>
                <div>
                  <label className="font-semibold text-stone-700 font-myanmar">ဖုန်းနံပါတ် *</label>
                  <input
                    type="tel"
                    required
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    className="w-full mt-1 p-2 border rounded-lg bg-white font-sans"
                  />
                </div>
                <div>
                  <label className="font-semibold text-stone-700 font-myanmar">နေရပ်လိပ်စာ</label>
                  <input
                    type="text"
                    value={newAddress}
                    onChange={(e) => setNewAddress(e.target.value)}
                    className="w-full mt-1 p-2 border rounded-lg bg-white font-myanmar"
                    placeholder="ဟင်္သာတမြို့နယ်တွင်း လိပ်စာ"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleCreateCustomerInline}
                  className="w-full py-2 bg-amber-700 text-white font-bold rounded-xl font-myanmar hover:bg-amber-800"
                >
                  ဖောက်သည်အဖြစ် ထည့်သွင်းမည်
                </button>
              </div>
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              disabled={!customer}
              onClick={() => setStep(2)}
              className="px-5 py-2.5 bg-amber-600 disabled:opacity-40 hover:bg-amber-700 text-white font-bold rounded-xl text-xs font-myanmar flex items-center space-x-1.5 shadow"
            >
              <span>{mm.actions.next}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: DATES & ITEM PICKER */}
      {step === 2 && (
        <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-stone-900 font-myanmar">
            {mm.newRental.step2}
          </h3>

          {/* Dates Picker */}
          <div className="grid grid-cols-2 gap-3 text-xs bg-stone-50 p-3 rounded-xl border border-stone-200">
            <div>
              <label className="font-semibold text-stone-700 font-myanmar">
                {mm.newRental.pickupDate}
              </label>
              <input
                type="date"
                required
                value={pickupDate}
                onChange={(e) => setPickupDate(e.target.value)}
                className="w-full mt-1 p-2 border rounded-lg font-sans"
              />
            </div>
            <div>
              <label className="font-semibold text-stone-700 font-myanmar">
                {mm.newRental.returnDate}
              </label>
              <input
                type="date"
                required
                value={returnDate}
                min={pickupDate}
                onChange={(e) => setReturnDate(e.target.value)}
                className="w-full mt-1 p-2 border rounded-lg font-sans"
              />
            </div>
            <div className="col-span-2 text-right text-stone-500 font-myanmar text-[11px]">
              ငှားရမ်းသည့်ကာလ: <span className="font-bold text-amber-800">{formatNumber(rentalDays)}</span> {mm.units.days}
            </div>
          </div>

          {/* Item Selector */}
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <label className="text-xs font-bold text-stone-800 font-myanmar">
                {mm.newRental.selectItems} ({formatNumber(availableItems.length)} မျိုး အားလပ်နေသည်)
              </label>
              <span className="text-[10px] text-emerald-700 font-myanmar font-semibold">
                ✓ Buffer ရက် ထည့်သွင်းစစ်ဆေးပြီး
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 max-h-72 overflow-y-auto pr-1 min-w-0">
              {availableItems.map((item) => {
                const isSelected = selectedItems.some((s) => s.item.id === item.id)

                return (
                  <div
                    key={item.id}
                    onClick={() => handleToggleSelectItem(item)}
                    className={`p-3 rounded-xl border cursor-pointer transition flex items-center justify-between gap-2 min-w-0 ${
                      isSelected
                        ? 'border-amber-600 bg-amber-50/80 shadow-sm'
                        : 'border-stone-200 bg-white hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5 min-w-0 flex-1">
                      <div
                        className={`w-5 h-5 shrink-0 rounded-md flex items-center justify-center border ${
                          isSelected
                            ? 'bg-amber-600 border-amber-700 text-white'
                            : 'border-stone-300 bg-white'
                        }`}
                      >
                        {isSelected && <CheckCircle className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                          <span className="text-xs font-bold text-amber-950 font-sans shrink-0">
                            {item.code}
                          </span>
                          <span className="text-xs text-stone-800 font-myanmar font-semibold truncate">
                            {item.name}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-500 font-myanmar">
                          {formatNumber(item.pieces_count)} ခုပါဝင် • {formatCurrency(item.daily_rent_price)}/ရက်
                        </p>
                      </div>
                    </div>

                    <span className="text-xs font-bold text-amber-800 font-sans shrink-0">
                      {formatCurrency(item.daily_rent_price * rentalDays)}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-4 py-2 border rounded-xl text-xs font-myanmar"
            >
              {mm.actions.back}
            </button>
            <button
              type="button"
              disabled={selectedItems.length === 0}
              onClick={() => setStep(3)}
              className="px-5 py-2.5 bg-amber-600 disabled:opacity-40 hover:bg-amber-700 text-white font-bold rounded-xl text-xs font-myanmar flex items-center space-x-1.5 shadow"
            >
              <span>{mm.actions.next}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: FINANCIALS (CASH ONLY, NO DEPOSITS) */}
      {step === 3 && (
        <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-stone-900 font-myanmar">
              {mm.newRental.step3}
            </h3>
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold font-myanmar flex items-center space-x-1">
              <Coins className="w-3.5 h-3.5" />
              <span>ငွေသားသီးသန့် (Cash Only)</span>
            </span>
          </div>

          <div className="bg-amber-50 p-3.5 rounded-xl border border-amber-200 text-xs space-y-2">
            <div className="flex justify-between font-myanmar">
              <span className="text-stone-600">{mm.newRental.totalRentalFee}:</span>
              <span className="font-bold text-base text-amber-900 font-sans">
                {formatCurrency(totalRentalFee)}
              </span>
            </div>
            <div className="flex justify-between text-stone-500 text-[11px] font-myanmar">
              <span>ရက်အရေအတွက်:</span>
              <span>{formatNumber(rentalDays)} ရက်</span>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <div className="flex justify-between items-center">
                <label className="font-semibold text-stone-700 font-myanmar">
                  {mm.newRental.advancePaid} (ကျပ်) *
                </label>
                <span className="text-[10px] text-stone-500 font-myanmar">ငွေသားပေးချေမှု</span>
              </div>
              <input
                type="number"
                min="0"
                step="1000"
                value={advancePaid}
                onChange={(e) => setAdvancePaid(parseFloat(e.target.value) || 0)}
                className="w-full mt-1 p-2 border rounded-lg font-sans font-bold text-emerald-800"
              />
            </div>

            <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 text-xs flex justify-between font-myanmar">
              <span className="text-stone-600">{mm.newRental.remainingBalance}:</span>
              <span className="font-bold text-stone-900 font-sans">
                {formatCurrency(remainingBalance)}
              </span>
            </div>
          </div>

          {/* Checkout Baseline Photos */}
          <div className="space-y-2 pt-2 border-t text-xs">
            <label className="font-bold text-stone-800 font-myanmar flex items-center">
              <Camera className="w-4 h-4 mr-1 text-amber-600" />
              <span>ထုတ်ပေးချိန် ပစ္စည်းဓာတ်ပုံ (Baseline Photo Out)</span>
            </label>

            {selectedItems.map((s, idx) => (
              <div
                key={s.item.id}
                className="p-2.5 rounded-xl border border-stone-200 bg-stone-50"
              >
                <PhotoUploadInput
                  label={s.item.code}
                  value={s.photo_out_url || ''}
                  bucket="inspection-photos"
                  prefix={`out-${s.item.code}`}
                  placeholder="ဓာတ်ပုံ URL (ရွေးချယ်နိုင်သည်)"
                  onChange={(url) => {
                    setSelectedItems((prev) =>
                      prev.map((entry, i) =>
                        i === idx ? { ...entry, photo_out_url: url } : entry
                      )
                    )
                  }}
                />
              </div>
            ))}
          </div>

          <div>
            <label className="text-xs font-semibold text-stone-700 font-myanmar">
              {mm.items.notes}
            </label>
            <textarea
              value={rentalNotes}
              onChange={(e) => setRentalNotes(e.target.value)}
              placeholder="အထူးမှတ်ချက် ရိုက်ထည့်ပါ..."
              className="w-full mt-1 p-2 border rounded-xl text-xs font-myanmar"
              rows={2}
            />
          </div>

          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-4 py-2 border rounded-xl text-xs font-myanmar"
            >
              {mm.actions.back}
            </button>
            <button
              type="button"
              onClick={() => setStep(4)}
              className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs font-myanmar flex items-center space-x-1.5 shadow"
            >
              <span>{mm.actions.next}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: FINAL CONFIRMATION SUMMARY */}
      {step === 4 && (
        <div className="bg-white p-5 rounded-2xl border-2 border-amber-400 shadow-md space-y-4">
          <div className="text-center pb-2 border-b border-amber-200">
            <h3 className="text-lg font-bold text-amber-950 font-myanmar">
              {mm.newRental.reviewSummary}
            </h3>
            <p className="text-xs text-stone-500 font-myanmar">
              ငှားရမ်းမှု မသိမ်းဆည်းမီ အချက်အလက်များ ပြန်လည်စစ်ဆေးပါ
            </p>
          </div>

          <div className="space-y-3 text-xs">
            {/* Customer info */}
            <div className="bg-stone-50 p-3 rounded-xl space-y-1">
              <span className="text-[10px] uppercase font-bold text-stone-400 font-sans">
                CUSTOMER
              </span>
              <p className="text-sm font-bold text-stone-900 font-myanmar">
                {customer?.name}
              </p>
              <p className="text-stone-600 font-sans">{customer?.phone}</p>
            </div>

            {/* Dates */}
            <div className="grid grid-cols-2 gap-2 bg-stone-50 p-3 rounded-xl">
              <div>
                <span className="text-stone-500 font-myanmar">စတင်ထုတ်ယူရက်:</span>
                <p className="font-bold text-stone-800 font-sans">
                  {formatDate(pickupDate)}
                </p>
              </div>
              <div>
                <span className="text-stone-500 font-myanmar">ပြန်လည်အပ်နှံရက်:</span>
                <p className="font-bold text-stone-800 font-sans">
                  {formatDate(returnDate)}
                </p>
              </div>
            </div>

            {/* Items */}
            <div className="bg-stone-50 p-3 rounded-xl space-y-1.5">
              <span className="text-stone-500 font-myanmar font-semibold">
                ငှားရမ်းမည့် ပစ္စည်းများ:
              </span>
              <ul className="divide-y divide-stone-200">
                {selectedItems.map((s) => (
                  <li key={s.item.id} className="py-1 flex justify-between">
                    <span className="font-myanmar">
                      {s.item.code} - {s.item.name} ({s.pieces_out} ခု)
                    </span>
                    <span className="font-bold">
                      {formatCurrency(s.item.daily_rent_price * rentalDays)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Financial summary (Cash only, No deposits) */}
            <div className="bg-amber-50 p-3.5 rounded-xl border border-amber-200 space-y-1.5 font-myanmar">
              <div className="flex justify-between items-center pb-1 border-b border-amber-200/60">
                <span className="text-xs font-bold text-amber-950">ငွေပေးချေမှုစနစ်:</span>
                <span className="font-bold text-emerald-800 text-xs">ငွေသားသီးသန့် (Cash Only)</span>
              </div>
              <div className="flex justify-between">
                <span>စုစုပေါင်း ငှားရမ်းခ:</span>
                <span className="font-bold">{formatCurrency(totalRentalFee)}</span>
              </div>
              <div className="flex justify-between text-emerald-800">
                <span>လက်ခံရရှိ စရန်ငွေ (ငွေသား):</span>
                <span className="font-bold">{formatCurrency(advancePaid)}</span>
              </div>
              <div className="flex justify-between border-t border-amber-200 pt-1 font-bold text-stone-900">
                <span>အပ်ချိန်ပေးရန်ကျန်ငွေ:</span>
                <span>{formatCurrency(remainingBalance)}</span>
              </div>
            </div>
          </div>

          <div className="flex space-x-2 pt-2">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="flex-1 py-2.5 border rounded-xl text-xs font-myanmar hover:bg-stone-50"
            >
              {mm.actions.back}
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleConfirmAndSave}
              className="flex-2 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs font-myanmar shadow active:scale-95 transition"
            >
              {isSubmitting ? 'သိမ်းဆည်းနေပါသည်...' : 'ငှားရမ်းမှု အတည်ပြုသိမ်းဆည်းမည်'}
            </button>
          </div>
        </div>
      )}

      <RentalVoucherModal
        isOpen={Boolean(createdRental)}
        onClose={() => {
          setCreatedRental(null)
          router.push('/')
        }}
        rental={createdRental}
        title="ငှားရမ်းမှု အသစ် ဘောင်ချာ"
      />
    </div>
  )
}
