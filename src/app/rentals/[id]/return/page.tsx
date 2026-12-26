'use client'

import React, { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useApp } from '@/context/AppContext'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import { getErrorMessage } from '@/lib/utils/error'
import { mm } from '@/lib/i18n/mm'
import { rentalsDal } from '@/lib/dal/rentals'
import { Rental, ItemCondition, Item } from '@/types/database'
import { calculateLateFee } from '@/lib/logic/lateFee'
import { checkPiecesAndCondition } from '@/lib/logic/pieces'
import { SideBySidePhoto } from '@/components/SideBySidePhoto'
import { WarningAlert } from '@/components/WarningAlert'
import { RentalVoucherModal } from '@/components/RentalVoucherModal'
import { format } from 'date-fns'
import {
  RotateCcw,
  CheckCircle2,
  Coins,
  AlertCircle,
  Receipt,
} from 'lucide-react'

export default function ReturnFlowPage() {
  const params = useParams()
  const router = useRouter()
  const { formatCurrency, formatDate, formatNumber, userRole } = useApp()
  const { showError, showToast } = useFeedback()

  const rentalId = params.id as string
  const [rental, setRental] = useState<Rental | null>(null)
  const [loading, setLoading] = useState(true)
  const [isVoucherOpen, setIsVoucherOpen] = useState(false)

  const [actualReturnDate, setActualReturnDate] = useState(
    format(new Date(), 'yyyy-MM-dd')
  )

  // Inspection states per item
  const [inspections, setInspections] = useState<
    {
      rental_item_id: string
      item_id: string
      pieces_out: number
      pieces_in: number
      condition_in: ItemCondition
      condition_note: string
      photo_in_url: string
      item_code: string
      purchase_price: number
    }[]
  >([])

  // Financial overrides
  const [damageFee, setDamageFee] = useState<number>(0)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    async function load() {
      setLoading(true)
      try {
        const data = await rentalsDal.getRentalById(rentalId)
        if (data) {
          setRental(data)
          // Initialize inspections
          const initial = (data.rental_items || []).map((ri) => ({
            rental_item_id: ri.id,
            item_id: ri.item_id,
            pieces_out: ri.pieces_out,
            pieces_in: ri.pieces_out, // default to all pieces
            condition_in: 'good' as ItemCondition,
            condition_note: '',
            photo_in_url: ri.photo_in_url || '',
            item_code: ri.item?.code || 'ပစ္စည်း',
            purchase_price: 'purchase_price' in (ri.item || {}) ? (ri.item as Item).purchase_price : 0,
          }))
          setInspections(initial)
        }
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [rentalId])

  if (loading || !rental) {
    return (
      <div className="p-8 text-center text-xs text-stone-500 font-myanmar">
        အချက်အလက်များ ရှာဖွေနေပါသည်...
      </div>
    )
  }

  // Calculate unpaid balance from initial rental
  const totalPaidBeforeReturn = (rental.payments || [])
    .filter((p) => p.type === 'advance' || p.type === 'balance')
    .reduce((sum, p) => sum + Number(p.amount), 0)
  const unpaidRentalBalance = Math.max(0, rental.rental_fee - totalPaidBeforeReturn)

  // Auto-calculated overdue days (Late fee is strictly 0 MMK in Phase 5.7+)
  const autoLateResult = calculateLateFee(
    rental.return_date,
    actualReturnDate,
    0
  )

  // Mismatch & Condition Warnings
  const inspectionWarnings: string[] = []
  let hasCriticalWarning = false

  inspections.forEach((insp) => {
    const check = checkPiecesAndCondition(insp)
    if (check.warningMessages.length > 0) {
      inspectionWarnings.push(...check.warningMessages.map((m) => `[${insp.item_code}] ${m}`))
    }
    if (check.hasMismatch || check.isDamagedOrMissing) {
      hasCriticalWarning = true
    }
  })

  // Suggested damage fee compensation based on purchase_price of missing/damaged pieces
  const suggestedCompensation = inspections.reduce((sum, insp) => {
    if (insp.condition_in === 'missing' || insp.pieces_in < insp.pieces_out) {
      return sum + (insp.purchase_price || 50000)
    } else if (insp.condition_in === 'damaged') {
      return sum + Math.round((insp.purchase_price || 50000) * 0.5)
    }
    return sum
  }, 0)

  // Total cash payable at return = remaining rental balance + damage fee
  const totalPayableCash = unpaidRentalBalance + damageFee

  const handleCompleteReturn = async () => {
    setIsSubmitting(true)
    try {
      await rentalsDal.completeReturn({
        rental_id: rental.id,
        actual_return_date: actualReturnDate,
        items: inspections.map((i) => ({
          rental_item_id: i.rental_item_id,
          item_id: i.item_id,
          pieces_in: i.pieces_in,
          condition_in: i.condition_in,
          condition_note: i.condition_note || undefined,
          photo_in_url: i.photo_in_url || undefined,
        })),
        late_fee: 0, // Never bill late fees
        damage_fee: damageFee,
        deposit_refund_amount: 0, // No deposits
        balance_paid: unpaidRentalBalance,
      })

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        showToast('အော့ဖ်လိုင်း ပြန်အပ်မှု အောင်မြင်စွာ မှတ်တမ်းတင်ပြီးပါပြီ။ အင်တာနက်ပြန်ရပါက အလိုအလျောက် ချိန်ကိုက်ပေးပါမည်။', 'info')
      }

      router.push('/')
    } catch (err: unknown) {
      showError(`အမှားဖြစ်ပေါ်ပါသည်: ${getErrorMessage(err)}`)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-4 pb-8 max-w-xl mx-auto">
      {/* Title */}
      <div className="bg-amber-800 text-white p-4 rounded-2xl shadow-sm flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold font-myanmar flex items-center space-x-1.5">
            <RotateCcw className="w-5 h-5 text-amber-300" />
            <span>{mm.returnFlow.title}</span>
          </h2>
          <p className="text-xs text-amber-200 font-myanmar mt-0.5">
            ဖောက်သည်: {rental.customer?.name} ({rental.customer?.phone})
          </p>
        </div>
        <span className="text-xs bg-amber-900/80 px-2.5 py-1 rounded-lg border border-amber-600 font-sans font-bold">
          {formatDate(actualReturnDate)}
        </span>
      </div>

      {/* Actual Return Date Picker */}
      <div className="bg-white p-3 rounded-xl border border-stone-200 text-xs flex items-center justify-between">
        <span className="font-semibold text-stone-700 font-myanmar">
          အမှန်တကယ် ပြန်အပ်သည့်ရက်စွဲ:
        </span>
        <input
          type="date"
          value={actualReturnDate}
          onChange={(e) => setActualReturnDate(e.target.value)}
          className="p-1.5 border rounded-lg font-sans font-bold"
        />
      </div>

      {/* Global Warning Banner if Mismatch or Damaged */}
      <WarningAlert
        level={hasCriticalWarning ? 'danger' : inspectionWarnings.length > 0 ? 'warning' : 'none'}
        messages={inspectionWarnings}
      />

      {/* Item Inspection Cards */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-stone-900 font-myanmar">
          {mm.returnFlow.inspectItems}
        </h3>

        {(rental.rental_items || []).map((ri, idx) => {
          const currentInsp = inspections[idx] || {
            rental_item_id: ri.id,
            item_id: ri.item_id,
            pieces_out: ri.pieces_out,
            pieces_in: ri.pieces_out,
            condition_in: 'good' as ItemCondition,
            condition_note: '',
            photo_in_url: '',
            item_code: ri.item?.code || 'ပစ္စည်း',
            purchase_price: 0,
          }

          const hasItemMismatch = currentInsp.pieces_in < ri.pieces_out
          const isItemDamaged =
            currentInsp.condition_in === 'damaged' ||
            currentInsp.condition_in === 'missing'

          return (
            <div
              key={ri.id}
              className={`p-4 rounded-2xl border bg-white space-y-3 shadow-sm transition ${
                hasItemMismatch || isItemDamaged
                  ? 'border-2 border-red-400 bg-red-50/30'
                  : 'border-stone-200'
              }`}
            >
              <div className="flex items-center justify-between border-b pb-2">
                <div>
                  <span className="text-xs font-bold font-sans text-amber-900 bg-amber-100 px-2 py-0.5 rounded mr-2">
                    {ri.item?.code}
                  </span>
                  <span className="text-sm font-bold text-stone-900 font-myanmar">
                    {ri.item?.name}
                  </span>
                </div>
                <span className="text-xs text-stone-500 font-myanmar">
                  ထုတ်ပေး: <strong className="text-stone-800">{ri.pieces_out}</strong> ခု
                </span>
              </div>

              {/* Pieces In & Condition Selector */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="font-semibold text-stone-700 font-myanmar">
                    {mm.returnFlow.piecesIn} *
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={ri.pieces_out + 5}
                    value={currentInsp.pieces_in}
                    onChange={(e) => {
                      const copy = [...inspections]
                      copy[idx].pieces_in = parseInt(e.target.value, 10) || 0
                      setInspections(copy)
                    }}
                    className={`w-full mt-1 p-2 border rounded-lg font-sans font-bold text-base ${
                      hasItemMismatch ? 'border-red-500 text-red-600 bg-red-50' : ''
                    }`}
                  />
                </div>

                <div>
                  <label className="font-semibold text-stone-700 font-myanmar">
                    {mm.returnFlow.conditionIn} *
                  </label>
                  <select
                    value={currentInsp.condition_in}
                    onChange={(e) => {
                      const copy = [...inspections]
                      copy[idx].condition_in = e.target.value as ItemCondition
                      setInspections(copy)
                    }}
                    className={`w-full mt-1 p-2 border rounded-lg font-myanmar text-xs font-semibold ${
                      isItemDamaged ? 'border-red-500 text-red-700 bg-red-50' : ''
                    }`}
                  >
                    <option value="good">{mm.condition.good}</option>
                    <option value="minor_damage">{mm.condition.minor_damage}</option>
                    <option value="damaged">{mm.condition.damaged} (Permanent)</option>
                    <option value="missing">{mm.condition.missing}</option>
                  </select>
                </div>
              </div>

              {currentInsp.condition_in === 'damaged' && (
                <div className="p-2 bg-red-50 border border-red-200 rounded-lg text-[11px] text-red-800 font-myanmar flex items-center space-x-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                  <span>သတိပြုရန်: ဤပစ္စည်းအား &apos;damaged&apos; သတ်မှတ်ပါက ပျက်စီးစာရင်းသို့ အပြီးတိုင် ရောက်ရှိသွားမည်ဖြစ်ပါသည်။</span>
                </div>
              )}

              {/* Side-by-side Photo Inspection */}
              <SideBySidePhoto
                photoOutUrl={ri.photo_out_url || ri.item?.photo_url}
                photoInUrl={currentInsp.photo_in_url}
                onPhotoInChange={(url) => {
                  const copy = [...inspections]
                  copy[idx].photo_in_url = url
                  setInspections(copy)
                }}
              />

              {/* Condition Note */}
              <div>
                <input
                  type="text"
                  placeholder="စစ်ဆေးတွေ့ရှိချက် မှတ်ချက် (ရွေးချယ်နိုင်သည်)..."
                  value={currentInsp.condition_note}
                  onChange={(e) => {
                    const copy = [...inspections]
                    copy[idx].condition_note = e.target.value
                    setInspections(copy)
                  }}
                  className="w-full p-2 border rounded-lg text-xs font-myanmar"
                />
              </div>
            </div>
          )
        })}
      </div>

      {/* Return Settlement Section (Cash Only, No Late Fee, No Deposits) */}
      <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-sm space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-stone-900 font-myanmar flex items-center space-x-1">
            <Coins className="w-4 h-4 text-amber-600" />
            <span>ငွေပေးချေမှု ရှင်းတမ်း</span>
          </h3>
          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold font-myanmar">
            ငွေသားသီးသန့် (Cash Only)
          </span>
        </div>

        {/* Days Late Display */}
        <div className="bg-stone-50 p-3 rounded-xl space-y-1 border border-stone-200 font-myanmar">
          <div className="flex justify-between">
            <span className="text-stone-600">ရက်ကျော်လွန်မှု:</span>
            <span
              className={`font-bold ${
                autoLateResult.daysLate > 0 ? 'text-amber-800 font-sans' : 'text-stone-700'
              }`}
            >
              {formatNumber(autoLateResult.daysLate)} ရက်
            </span>
          </div>
          <div className="flex justify-between text-stone-500 text-[11px]">
            <span>ရက်ကျော်ဒဏ်ကြေး:</span>
            <span className="font-semibold text-stone-600">၀ ကျပ် (ကောက်ခံခြင်းမရှိပါ)</span>
          </div>
        </div>

        {/* Optional Damage Fee */}
        <div className="bg-stone-50 p-3 rounded-xl space-y-2 border border-stone-200">
          <div className="flex justify-between items-center font-myanmar">
            <div>
              <span className="font-semibold text-stone-800">
                {mm.returnFlow.damageFeeDue} (ငွေသား):
              </span>
              {suggestedCompensation > 0 && (
                <p className="text-[10px] text-amber-700">
                  {mm.returnFlow.damageFeeSuggest} {formatCurrency(suggestedCompensation)}
                </p>
              )}
            </div>
            <div className="flex items-center space-x-1">
              <input
                type="number"
                min="0"
                step="1000"
                value={damageFee}
                onChange={(e) => setDamageFee(parseFloat(e.target.value) || 0)}
                className="w-28 p-1.5 border rounded text-right font-sans font-bold text-red-700 bg-white"
              />
              <span>ကျပ်</span>
            </div>
          </div>
        </div>

        {/* Settlement Summary */}
        <div className="bg-amber-50/80 p-3.5 rounded-xl border border-amber-200 space-y-2 font-myanmar">
          <div className="flex justify-between text-stone-600 text-xs">
            <span>ငှားရမ်းခကျန်ငွေ:</span>
            <span className="font-bold text-stone-800">{formatCurrency(unpaidRentalBalance)}</span>
          </div>

          {damageFee > 0 && (
            <div className="flex justify-between text-red-700 text-xs">
              <span>ပျက်စီး/ပျောက်ဆုံး လျော်ကြေး:</span>
              <span className="font-bold">{formatCurrency(damageFee)}</span>
            </div>
          )}

          <div className="border-t border-amber-300 pt-2 flex justify-between text-sm font-bold">
            <span className="text-stone-900">အပ်ချိန် ပေးချေရမည့် စုစုပေါင်းငွေသား:</span>
            <span className="text-amber-950 font-sans text-base">
              {formatCurrency(totalPayableCash)}
            </span>
          </div>
        </div>
      </div>

      {/* Completion Actions */}
      <div className="flex flex-col sm:flex-row gap-2">
        <button
          type="button"
          onClick={() => setIsVoucherOpen(true)}
          className="sm:w-44 py-3 bg-stone-900 hover:bg-stone-800 text-amber-300 font-bold rounded-xl text-sm font-myanmar shadow active:scale-95 transition flex items-center justify-center space-x-1.5"
        >
          <Receipt className="w-4 h-4" />
          <span>ဘောင်ချာ / Print</span>
        </button>

        <button
          type="button"
          disabled={isSubmitting}
          onClick={handleCompleteReturn}
          className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-sm font-myanmar shadow-lg active:scale-95 transition flex items-center justify-center space-x-1.5"
        >
          <CheckCircle2 className="w-5 h-5 mr-1" />
          <span>
            {isSubmitting
              ? 'စစ်ဆေးချက် သိမ်းဆည်းနေပါသည်...'
              : mm.returnFlow.completeReturnAction}
          </span>
        </button>
      </div>

      <RentalVoucherModal
        isOpen={isVoucherOpen}
        onClose={() => setIsVoucherOpen(false)}
        rental={rental}
        damageFeeOverride={damageFee}
        actualReturnDateOverride={actualReturnDate}
        title="ပြန်အပ်မှု ဘောင်ချာ"
      />
    </div>
  )
}
