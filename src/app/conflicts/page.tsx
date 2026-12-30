'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { useApp } from '@/context/AppContext'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import { getErrorMessage } from '@/lib/utils/error'
import { downloadCsvFile, generateConflictsCsv } from '@/lib/utils/csv'
import { mm } from '@/lib/i18n/mm'
import { conflictsDal } from '@/lib/dal/conflicts'
import { itemsDal } from '@/lib/dal/items'
import { OfflineConflict, Item } from '@/types/database'
import {
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Calendar,
  Gem,
  ArrowRight,
  RefreshCw,
  X,
  Phone,
  ShieldAlert,
  Download,
} from 'lucide-react'

export default function ConflictsPage() {
  const { formatCurrency, formatDate, formatNumber } = useApp()
  const { showError } = useFeedback()
  const [conflicts, setConflicts] = useState<OfflineConflict[]>([])
  const [allItems, setAllItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'pending' | 'approved' | 'rejected'>('pending')

  // Resolution Modals
  const [selectedConflict, setSelectedConflict] = useState<OfflineConflict | null>(null)
  const [resolutionMode, setResolutionMode] = useState<'reassign' | 'reschedule' | 'reject' | null>(null)
  const [newItemId, setNewItemId] = useState('')
  const [newPickupDate, setNewPickupDate] = useState('')
  const [newReturnDate, setNewReturnDate] = useState('')
  const [rejectReason, setRejectReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [conflictsData, itemsData] = await Promise.all([
        conflictsDal.getConflicts(activeTab),
        itemsDal.getItems('owner', false),
      ])
      setConflicts(conflictsData)
      setAllItems(itemsData)
    } catch (err: unknown) {
      console.error('Failed to load conflicts:', err)
    } finally {
      setLoading(false)
    }
  }, [activeTab])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    if (!resolutionMode) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setResolutionMode(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [resolutionMode])

  const openReassignModal = (conflict: OfflineConflict) => {
    setSelectedConflict(conflict)
    setResolutionMode('reassign')
    // Pick first available item that is not the conflicting one
    const available = allItems.filter((i) => i.id !== conflict.item_id && i.status === 'available')
    setNewItemId(available.length > 0 ? available[0].id : '')
  }

  const openRescheduleModal = (conflict: OfflineConflict) => {
    setSelectedConflict(conflict)
    setResolutionMode('reschedule')
    setNewPickupDate(conflict.pickup_date)
    setNewReturnDate(conflict.return_date)
  }

  const openRejectModal = (conflict: OfflineConflict) => {
    setSelectedConflict(conflict)
    setResolutionMode('reject')
    setRejectReason('ဖောက်သည်မှ အခြားရက် သို့မဟုတ် အခြားရတနာကို လက်မခံနိုင်ပါသဖြင့် ပယ်ဖျက်သည်')
  }

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedConflict || !selectedConflict.contending_rental_id) return
    setSubmitting(true)

    try {
      if (resolutionMode === 'reassign' && newItemId && selectedConflict.item_id) {
        await conflictsDal.resolveConflictReassignItem(
          selectedConflict.id,
          selectedConflict.contending_rental_id,
          selectedConflict.item_id,
          newItemId
        )
      } else if (resolutionMode === 'reschedule' && newPickupDate && newReturnDate) {
        await conflictsDal.resolveConflictAdjustDates(
          selectedConflict.id,
          selectedConflict.contending_rental_id,
          newPickupDate,
          newReturnDate
        )
      } else if (resolutionMode === 'reject') {
        await conflictsDal.rejectConflict(
          selectedConflict.id,
          selectedConflict.contending_rental_id,
          rejectReason.trim() || 'ပယ်ဖျက်ပြီး'
        )
      }

      setResolutionMode(null)
      setSelectedConflict(null)
      await loadData()
    } catch (err: unknown) {
      showError(`အမှားဖြစ်ပေါ်ပါသည်: ${getErrorMessage(err)}`)
    } finally {
      setSubmitting(false)
    }
  }

  const availableSubstituteItems = allItems.filter(
    (i) => i.id !== selectedConflict?.item_id && i.status === 'available'
  )

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="bg-gradient-to-r from-stone-900 via-stone-800 to-amber-950 rounded-2xl p-5 text-white shadow-lg border border-amber-900/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-wider text-amber-300 font-semibold font-myanmar flex items-center space-x-1.5">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <span>အော့ဖ်လိုင်း အငှားတိုက်ဆိုင်မှု ဖြေရှင်းခြင်း</span>
          </span>
          <h2 className="text-2xl font-bold font-myanmar mt-1 text-white">
            Booking Conflict Resolution
          </h2>
          <p className="text-xs text-stone-300 font-myanmar mt-0.5">
            အင်တာနက်ပြတ်တောက်စဉ် ရက်စွဲထပ်နေသော ငှားရမ်းမှုများကို စစ်ဆေးအတည်ပြုရန်
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={conflicts.length === 0}
            aria-label="ပဋိပက္ခ မှတ်တမ်း CSV ထုတ်မည်"
            onClick={() => {
              const csv = generateConflictsCsv(conflicts)
              downloadCsvFile(csv, `HtweHtwe_Conflicts_${new Date().toISOString().slice(0, 10)}.csv`)
            }}
            className="px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-amber-200 rounded-xl text-xs font-myanmar font-bold flex items-center space-x-1.5 border border-amber-500/50 shadow active:scale-95 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            <span>CSV ထုတ်မည်</span>
          </button>

          <button
            type="button"
            onClick={loadData}
            className="px-3.5 py-2 bg-stone-800 hover:bg-stone-700 text-stone-200 rounded-xl text-xs font-myanmar flex items-center space-x-1.5 border border-stone-700 shadow active:scale-95 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>ပြန်လည်စစ်ဆေးမည်</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex space-x-2 border-b border-stone-200 pb-2">
        {(['pending', 'approved', 'rejected'] as const).map((tab) => {
          const isActive = activeTab === tab
          const label =
            tab === 'pending'
              ? 'ဖြေရှင်းရန်ကျန် (Pending)'
              : tab === 'approved'
              ? 'ဖြေရှင်းပြီး (Approved)'
              : 'ပယ်ဖျက်ပြီး (Rejected)'

          return (
            <button
              type="button"
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-xl text-xs font-myanmar font-semibold transition ${
                isActive
                  ? 'bg-amber-600 text-white shadow-sm font-bold'
                  : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50'
              }`}
            >
              {label}
            </button>
          )
        })}
      </div>

      {/* Conflicts List */}
      {loading ? (
        <div className="p-12 text-center text-xs text-stone-500 font-myanmar">
          တိုက်ဆိုင်မှု မှတ်တမ်းများကို စစ်ဆေးနေပါသည်...
        </div>
      ) : conflicts.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 border border-stone-200 text-center space-y-2 shadow-sm">
          <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
          <h4 className="text-sm font-bold text-stone-800 font-myanmar">တိုက်ဆိုင်မှု မရှိပါ</h4>
          <p className="text-xs text-stone-500 font-myanmar">
            ရက်စွဲထပ်နေသော သို့မဟုတ် ဖြေရှင်းရန်ကျန်သည့် အော့ဖ်လိုင်းအငှားများ မရှိပါ။
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {conflicts.map((conflict) => {
            const ex = conflict.existing_rental
            const con = conflict.contending_rental
            const item = conflict.item

            return (
              <div
                key={conflict.id}
                className="bg-white rounded-2xl border-2 border-amber-300/80 p-5 shadow-sm space-y-4"
              >
                {/* Conflict Notice Banner */}
                <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 flex items-start space-x-2.5 text-xs text-amber-950 font-myanmar">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block">
                      ပစ္စည်းထပ်နေမှု သတိပေးချက် (Booking Overlap):
                    </span>
                    <p className="text-[11px] text-amber-900 mt-0.5">
                      {conflict.conflict_reason}
                    </p>
                  </div>
                </div>

                {/* Conflicting Item Details */}
                {item && (
                  <div className="flex items-center space-x-2 bg-stone-50 px-3 py-2 rounded-xl text-xs">
                    <Gem className="w-4 h-4 text-amber-600" />
                    <span className="font-bold font-sans text-amber-900">{item.code}</span>
                    <span className="font-myanmar text-stone-800 font-semibold">{item.name}</span>
                    <span className="text-stone-500 font-sans">
                      ({formatCurrency(item.daily_rent_price)}/ရက်)
                    </span>
                  </div>
                )}

                {/* Side-by-Side Comparison */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {/* Left: Confirmed Online Rental (Protected) */}
                  <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-3.5 space-y-2">
                    <span className="text-[11px] font-bold text-emerald-900 bg-emerald-100 px-2 py-0.5 rounded font-myanmar block w-fit">
                      ✓ အွန်လိုင်းတွင် အတည်ပြုပြီး စာချုပ် (Existing Confirmed)
                    </span>
                    <div className="font-myanmar space-y-1">
                      <div className="flex justify-between">
                        <span className="text-stone-500">ဖောက်သည်:</span>
                        <span className="font-bold text-stone-800">
                          {ex?.customer?.name || 'ဖောက်သည်'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-stone-500">ငှားရမ်းသည့်ရက်စွဲ:</span>
                        <span className="font-bold text-emerald-800 font-sans">
                          {ex ? `${formatDate(ex.pickup_date)} မှ ${formatDate(ex.return_date)}` : '-'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-stone-500">ငှားရမ်းခ:</span>
                        <span className="font-bold text-stone-900 font-sans">
                          {ex ? formatCurrency(ex.rental_fee) : '-'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Contending Offline Rental (Needs Resolution) */}
                  <div className="bg-amber-50/60 border border-amber-300 rounded-xl p-3.5 space-y-2">
                    <span className="text-[11px] font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded font-myanmar block w-fit">
                      ⚠️ အော့ဖ်လိုင်းမှ စင့်ခ်လုပ်ထားသော စာချုပ် (Contending Offline)
                    </span>
                    <div className="font-myanmar space-y-1">
                      <div className="flex justify-between">
                        <span className="text-stone-500">ဖောက်သည်:</span>
                        <span className="font-bold text-stone-800">
                          {conflict.customer?.name || con?.customer?.name || 'ဖောက်သည်'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-stone-500">ငှားရမ်းမည့်ရက်စွဲ:</span>
                        <span className="font-bold text-amber-900 font-sans">
                          {formatDate(conflict.pickup_date)} မှ {formatDate(conflict.return_date)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-stone-500">ငှားရမ်းခ:</span>
                        <span className="font-bold text-stone-900 font-sans">
                          {formatCurrency(conflict.rental_fee || 0)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Actions (Only for pending conflicts) */}
                {conflict.status === 'pending' && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-stone-100 justify-end">
                    <button
                      type="button"
                      onClick={() => openReassignModal(conflict)}
                      className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs font-myanmar shadow-sm active:scale-95 transition"
                    >
                      အခြားပစ္စည်းဖြင့် အစားထိုးမည်
                    </button>
                    <button
                      type="button"
                      onClick={() => openRescheduleModal(conflict)}
                      className="px-3.5 py-2 bg-stone-800 hover:bg-stone-900 text-white font-bold rounded-xl text-xs font-myanmar shadow-sm active:scale-95 transition"
                    >
                      ရက်စွဲ ပြောင်းလဲသတ်မှတ်မည်
                    </button>
                    <button
                      type="button"
                      onClick={() => openRejectModal(conflict)}
                      className="px-3.5 py-2 bg-red-100 hover:bg-red-200 text-red-800 font-bold rounded-xl text-xs font-myanmar active:scale-95 transition"
                    >
                      ပယ်ဖျက်မည်
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Resolution Modal */}
      {resolutionMode && selectedConflict && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            resolutionMode === 'reassign'
              ? 'အခြားပစ္စည်းဖြင့် အစားထိုး အတည်ပြုခြင်း'
              : resolutionMode === 'reschedule'
              ? 'ရက်စွဲ ပြောင်းလဲ အတည်ပြုခြင်း'
              : 'စာချုပ် ပယ်ဖျက်ခြင်း'
          }
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-amber-200">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="text-base font-bold text-stone-900 font-myanmar flex items-center space-x-1.5">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <span>
                  {resolutionMode === 'reassign'
                    ? 'အခြားပစ္စည်းဖြင့် အစားထိုး အတည်ပြုခြင်း'
                    : resolutionMode === 'reschedule'
                    ? 'ရက်စွဲ ပြောင်းလဲ အတည်ပြုခြင်း'
                    : 'စာချုပ် ပယ်ဖျက်ခြင်း'}
                </span>
              </h3>
              <button
                type="button"
                aria-label="ပိတ်ရန်"
                onClick={() => setResolutionMode(null)}
                className="p-1 rounded-full text-stone-400 hover:text-stone-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleResolve} className="space-y-4 text-xs font-myanmar">
              {resolutionMode === 'reassign' && (
                <div>
                  <label className="font-semibold text-stone-700 block mb-1">
                    အစားထိုးမည့် ရတနာပစ္စည်း ရွေးချယ်ပါ *
                  </label>
                  {availableSubstituteItems.length === 0 ? (
                    <div className="p-3 bg-red-50 text-red-800 rounded-xl text-xs">
                      လက်ရှိတွင် အားလပ်နေသော အခြားအစားထိုးပစ္စည်း မရှိပါ။ ရက်စွဲပြောင်းလဲခြင်း သို့မဟုတ် ပယ်ဖျက်ခြင်းကို ရွေးချယ်ပါ။
                    </div>
                  ) : (
                    <select
                      value={newItemId}
                      onChange={(e) => setNewItemId(e.target.value)}
                      className="w-full p-2.5 border rounded-xl bg-white font-myanmar focus:ring-2 focus:ring-amber-500"
                    >
                      {availableSubstituteItems.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.code} - {i.name} ({formatCurrency(i.daily_rent_price)}/ရက်)
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {resolutionMode === 'reschedule' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-stone-700 block mb-1">
                      ထုတ်ယူမည့်ရက် အသစ် *
                    </label>
                    <input
                      type="date"
                      required
                      value={newPickupDate}
                      onChange={(e) => setNewPickupDate(e.target.value)}
                      className="w-full p-2 border rounded-xl font-sans"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-stone-700 block mb-1">
                      ပြန်အပ်မည့်ရက် အသစ် *
                    </label>
                    <input
                      type="date"
                      required
                      value={newReturnDate}
                      onChange={(e) => setNewReturnDate(e.target.value)}
                      className="w-full p-2 border rounded-xl font-sans"
                    />
                  </div>
                </div>
              )}

              {resolutionMode === 'reject' && (
                <div>
                  <label className="font-semibold text-stone-700 block mb-1">
                    ပယ်ဖျက်ရခြင်း အကြောင်းရင်း *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    className="w-full p-2.5 border rounded-xl"
                  />
                </div>
              )}

              <div className="flex space-x-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setResolutionMode(null)}
                  className="flex-1 py-2 border rounded-xl hover:bg-stone-50"
                >
                  {mm.actions.cancel}
                </button>
                <button
                  type="submit"
                  disabled={submitting || (resolutionMode === 'reassign' && !newItemId)}
                  className="flex-1 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl shadow active:scale-95 transition disabled:opacity-50"
                >
                  {submitting ? 'အတည်ပြုနေပါသည်...' : 'အတည်ပြုမည်'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
