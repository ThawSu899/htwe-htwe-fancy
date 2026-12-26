'use client'

import React, { useMemo, useState } from 'react'
import { Check, Copy, Printer, X } from 'lucide-react'
import { Rental } from '@/types/database'
import { mm } from '@/lib/i18n/mm'
import { useApp } from '@/context/AppContext'
import { useFeedback } from '@/components/ui/FeedbackProvider'

interface RentalVoucherModalProps {
  isOpen: boolean
  onClose: () => void
  rental: Rental | null
  damageFeeOverride?: number
  actualReturnDateOverride?: string
  title?: string
}

const STATUS_LABELS_MM: Record<Rental['status'], string> = {
  booked: 'ကြိုတင်ဘွတ်ကင်',
  picked_up: 'ထုတ်ယူပြီး',
  returned: 'ပြန်အပ်ပြီး',
  cancelled: 'ပယ်ဖျက်ပြီး',
  pending_conflict: 'ပဋိပက္ခ စစ်ဆေးဆဲ',
}

export function RentalVoucherModal({
  isOpen,
  onClose,
  rental,
  damageFeeOverride,
  actualReturnDateOverride,
  title = 'ငှားရမ်းမှု ဘောင်ချာ',
}: RentalVoucherModalProps) {
  const { formatCurrency, formatDate, formatNumber } = useApp()
  const { showSuccess, showError } = useFeedback()
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>('80mm')
  const [copied, setCopied] = useState(false)

  const summary = useMemo(() => {
    if (!rental) return null
    const items = rental.rental_items || []
    const payments = (rental.payments || []).filter((p) => !p.deleted_at)
    const recordedPaid = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
    const advanceAmount = Number(rental.advance_paid || 0)
    const totalPaid = recordedPaid > 0 ? recordedPaid : advanceAmount
    const depositAmount = Number(rental.deposit_amount || 0)
    const rentalFee = Number(rental.rental_fee || 0)
    const recordedDamage = payments
      .filter((p) => p.type === 'damage_fee' || p.type === 'damage_compensation')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0)
    const damageFee = damageFeeOverride !== undefined ? Math.max(0, damageFeeOverride) : recordedDamage
    const totalDue = rentalFee + (damageFeeOverride !== undefined ? damageFee : 0)
    const remainingBalance = Math.max(0, totalDue - totalPaid)
    const voucherCode = rental.id.slice(0, 8).toUpperCase()
    const effectiveReturnDate = actualReturnDateOverride || rental.actual_return_date || null

    return {
      items,
      advanceAmount,
      totalPaid,
      depositAmount,
      rentalFee,
      damageFee,
      remainingBalance,
      voucherCode,
      effectiveReturnDate,
    }
  }, [rental, damageFeeOverride, actualReturnDateOverride])

  const shareText = useMemo(() => {
    if (!rental || !summary) return ''
    const itemLines =
      summary.items.length > 0
        ? summary.items.map((ri, idx) => {
            const label = [ri.item?.code, ri.item?.name].filter(Boolean).join(' - ') || 'ရတနာပစ္စည်း'
            const qty =
              ri.pieces_in !== null && ri.pieces_in !== undefined
                ? `${formatNumber(ri.pieces_out)} ခု (ပြန်အပ် ${formatNumber(ri.pieces_in)})`
                : `${formatNumber(ri.pieces_out)} ခု`
            return `${formatNumber(idx + 1)}. ${label} × ${qty}`
          })
        : ['(ပစ္စည်းစာရင်း မပါဝင်ပါ)']

    const lines = [
      `✨ ${mm.appName} (${mm.storeLocation})`,
      `ဘောင်ချာနံပါတ်: #${summary.voucherCode}`,
      `အခြေအနေ: ${STATUS_LABELS_MM[rental.status] || rental.status}`,
      '--------------------',
      `ဖောက်သည်: ${rental.customer?.name || 'ဖောက်သည်'}`,
      ...(rental.customer?.phone ? [`ဖုန်း: ${rental.customer.phone}`] : []),
      `ထုတ်ရက်: ${formatDate(rental.pickup_date)}`,
      `ပြန်အပ်ရက်: ${formatDate(rental.return_date)}`,
      ...(summary.effectiveReturnDate
        ? [`လက်တွေ့အပ်ရက်: ${formatDate(summary.effectiveReturnDate)}`]
        : []),
      '--------------------',
      'ပစ္စည်းစာရင်း:',
      ...itemLines,
      '--------------------',
      `ငှားရမ်းခ: ${formatCurrency(summary.rentalFee)}`,
      ...(summary.damageFee > 0 ? [`ပျက်စီး/လျော်ကြေး: ${formatCurrency(summary.damageFee)}`] : []),
      `စပေါ်ငွေ: ${formatCurrency(summary.depositAmount)}`,
      `ကြိုတင်ငွေ: ${formatCurrency(summary.advanceAmount)}`,
      `ပေးချေပြီး စုစုပေါင်း: ${formatCurrency(summary.totalPaid)}`,
      `လက်ကျန်ငွေ: ${formatCurrency(summary.remainingBalance)}`,
      '--------------------',
      'ကျေးဇူးတင်ပါသည်။',
    ]
    return lines.join('\n')
  }, [rental, summary, formatCurrency, formatDate, formatNumber])

  if (!isOpen || !rental || !summary) return null

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareText)
      } else {
        const ta = document.createElement('textarea')
        ta.value = shareText
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      }
      setCopied(true)
      showSuccess('Viber/Messenger အတွက် ဘောင်ချာစာသား ကူးယူပြီးပါပြီ')
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      showError('စာသား ကူးယူရာတွင် မအောင်မြင်ပါ')
    }
  }

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-stone-100 rounded-2xl shadow-2xl border border-stone-300 overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="bg-stone-950 text-white px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-sm font-myanmar text-amber-300">{title}</h3>
            <div className="flex items-center rounded-lg bg-stone-800 p-0.5 text-[10px] font-sans">
              <button
                type="button"
                onClick={() => setPaperWidth('58mm')}
                className={`px-2 py-0.5 rounded-md font-bold transition ${
                  paperWidth === '58mm' ? 'bg-amber-500 text-stone-950' : 'text-stone-300'
                }`}
              >
                58mm
              </button>
              <button
                type="button"
                onClick={() => setPaperWidth('80mm')}
                className={`px-2 py-0.5 rounded-md font-bold transition ${
                  paperWidth === '80mm' ? 'bg-amber-500 text-stone-950' : 'text-stone-300'
                }`}
              >
                80mm
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ပိတ်ရန်"
            className="p-1 rounded-full hover:bg-stone-800 text-stone-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Printable Receipt Preview */}
        <div className="p-4 overflow-y-auto flex justify-center bg-stone-200/70">
          <div
            id="hh-thermal-receipt"
            className={`bg-white text-black rounded-lg border border-stone-300 shadow-sm p-4 font-myanmar leading-relaxed ${
              paperWidth === '58mm' ? 'receipt-58mm w-[58mm] text-[10px]' : 'receipt-80mm w-[80mm] text-xs'
            }`}
          >
            <div className="text-center border-b border-dashed border-stone-400 pb-2 mb-2">
              <div className="font-bold text-sm">{mm.appName}</div>
              <div className="text-[11px] text-stone-700">{mm.storeLocation}</div>
              <div className="font-mono text-[10px] mt-1">
                #{summary.voucherCode} • {STATUS_LABELS_MM[rental.status] || rental.status}
              </div>
            </div>

            <div className="space-y-0.5 border-b border-dashed border-stone-400 pb-2 mb-2">
              <div className="flex justify-between gap-2">
                <span className="text-stone-600">ဖောက်သည်:</span>
                <span className="font-bold text-right">{rental.customer?.name || 'ဖောက်သည်'}</span>
              </div>
              {rental.customer?.phone && (
                <div className="flex justify-between gap-2">
                  <span className="text-stone-600">ဖုန်း:</span>
                  <span className="font-sans text-right">{rental.customer.phone}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-stone-600">ထုတ်ရက်:</span>
                <span className="font-sans text-right">{formatDate(rental.pickup_date)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-stone-600">ပြန်အပ်ရက်:</span>
                <span className="font-sans text-right">{formatDate(rental.return_date)}</span>
              </div>
              {summary.effectiveReturnDate && (
                <div className="flex justify-between gap-2">
                  <span className="text-stone-600">လက်တွေ့အပ်ရက်:</span>
                  <span className="font-sans text-right">{formatDate(summary.effectiveReturnDate)}</span>
                </div>
              )}
            </div>

            <div className="border-b border-dashed border-stone-400 pb-2 mb-2">
              <div className="font-bold mb-1">ပစ္စည်းစာရင်း</div>
              {summary.items.length === 0 ? (
                <div className="text-stone-500">ပစ္စည်းစာရင်း မပါဝင်ပါ</div>
              ) : (
                <ul className="space-y-1">
                  {summary.items.map((ri) => (
                    <li key={ri.id} className="flex justify-between gap-2">
                      <span className="flex-1">
                        {ri.item?.code ? `${ri.item.code} - ` : ''}
                        {ri.item?.name || 'ရတနာပစ္စည်း'}
                      </span>
                      <span className="font-sans font-semibold shrink-0">
                        ×{formatNumber(ri.pieces_out)}
                        {ri.pieces_in !== null && ri.pieces_in !== undefined
                          ? ` (အပ် ${formatNumber(ri.pieces_in)})`
                          : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-1 border-b border-dashed border-stone-400 pb-2 mb-2">
              <div className="flex justify-between">
                <span>ငှားရမ်းခ:</span>
                <span className="font-sans">{formatCurrency(summary.rentalFee)}</span>
              </div>
              {summary.damageFee > 0 && (
                <div className="flex justify-between">
                  <span>ပျက်စီး/လျော်ကြေး:</span>
                  <span className="font-sans">{formatCurrency(summary.damageFee)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>စပေါ်ငွေ:</span>
                <span className="font-sans">{formatCurrency(summary.depositAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span>ကြိုတင်ငွေ:</span>
                <span className="font-sans">{formatCurrency(summary.advanceAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span>ပေးချေပြီး စုစုပေါင်း:</span>
                <span className="font-sans font-semibold">{formatCurrency(summary.totalPaid)}</span>
              </div>
              <div className="flex justify-between font-bold border-t border-stone-300 pt-1">
                <span>လက်ကျန်ငွေ:</span>
                <span className="font-sans">{formatCurrency(summary.remainingBalance)}</span>
              </div>
            </div>

            <div className="text-center text-[10px] text-stone-600">
              ကျေးဇူးတင်ပါသည်။ ပစ္စည်းများအား ဂရုတစိုက် အသုံးပြုပေးပါရန် မေတ္တာရပ်ခံပါသည်။
            </div>
          </div>
        </div>

        {/* Actions Footer */}
        <div className="p-3 bg-white border-t border-stone-200 flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 py-2.5 px-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-300 text-xs font-bold font-myanmar flex items-center justify-center gap-1.5 active:scale-95 transition"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'ကူးယူပြီးပါပြီ' : 'Viber/Messenger ကူးယူရန်'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold font-myanmar flex items-center justify-center gap-1.5 active:scale-95 transition"
          >
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </button>
        </div>
      </div>
    </div>
  )
}
