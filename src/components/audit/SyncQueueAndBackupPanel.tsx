'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Clock,
  Download,
  RefreshCw,
  Trash2,
  CheckCircle2,
  HardDrive,
  Upload,
} from 'lucide-react'
import { QueuedOperation } from '@/types/database'
import {
  getQueuedOperations,
  removeQueuedOperation,
  updateQueuedOperation,
} from '@/lib/offline/db'
import {
  buildLocalBackupPayload,
  parseAndValidateBackup,
  restoreLocalBackup,
} from '@/lib/offline/backup'
import { processSyncQueue } from '@/lib/offline/sync'
import { useSync } from '@/lib/offline/useSync'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import { getErrorMessage } from '@/lib/utils/error'

export function SyncQueueAndBackupPanel() {
  const { isOnline, refreshCounts } = useSync()
  const { showSuccess, showError, showToast, confirmAction } = useFeedback()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [ops, setOps] = useState<QueuedOperation[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [restoring, setRestoring] = useState(false)

  const loadQueue = useCallback(async () => {
    setLoading(true)
    try {
      const list = await getQueuedOperations()
      setOps(list)
    } catch (err: unknown) {
      console.error('[SyncQueuePanel] Failed to read queue:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadQueue()
  }, [loadQueue])

  const actionableOps = ops.filter((op) => op.status !== 'synced')
  const syncedCount = ops.filter((op) => op.status === 'synced').length

  const handleRetryOp = async (op: QueuedOperation) => {
    setBusyId(op.id)
    try {
      await updateQueuedOperation(op.id, {
        status: 'pending',
        error_message: null,
      })
      if (isOnline) {
        const res = await processSyncQueue()
        if (res.failedCount > 0) {
          showError(`Sync ပြန်ကြိုးစားမှု မအောင်မြင်ပါ: ${res.errors[0] || 'Unknown error'}`)
        } else {
          showSuccess('Sync ပြန်ကြိုးစားမှု အောင်မြင်ပါပြီ')
        }
      } else {
        showToast('Pending အဖြစ် ပြန်ထားပြီးပါပြီ (Online ဖြစ်ချိန် အလိုအလျောက် Sync လုပ်ပါမည်)', 'info')
      }
      await Promise.all([loadQueue(), refreshCounts()])
    } catch (err: unknown) {
      showError(`Retry မအောင်မြင်ပါ: ${getErrorMessage(err)}`)
    } finally {
      setBusyId(null)
    }
  }

  const handleDeleteOp = async (op: QueuedOperation) => {
    const confirmed = await confirmAction({
      title: 'Queued Operation ဖျက်ရန် အတည်ပြုပါ',
      message: `${op.type} (${op.id.slice(0, 8)}) ကို Offline Queue မှ အပြီးအပိုင် ဖျက်ပစ်ရန် သေချာပါသလား?`,
      confirmLabel: 'ဖျက်မည်',
      variant: 'danger',
    })
    if (!confirmed) return

    setBusyId(op.id)
    try {
      await removeQueuedOperation(op.id)
      showSuccess('Queue မှ ဖျက်ပြီးပါပြီ')
      await Promise.all([loadQueue(), refreshCounts()])
    } catch (err: unknown) {
      showError(`ဖျက်ရာတွင် အမှားဖြစ်ပေါ်ပါသည်: ${getErrorMessage(err)}`)
    } finally {
      setBusyId(null)
    }
  }

  const handleDownloadBackup = async () => {
    setExporting(true)
    try {
      const now = new Date()
      const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(
        now.getMinutes()
      ).padStart(2, '0')}`

      const payload = await buildLocalBackupPayload(now)

      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `htwe-htwe-backup-${stamp}.json`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      showSuccess('Local JSON Backup ဖိုင် ဒေါင်းလုဒ်ဆွဲပြီးပါပြီ')
    } catch (err: unknown) {
      showError(`Backup ထုတ်ရာတွင် အမှားဖြစ်ပေါ်ပါသည်: ${getErrorMessage(err)}`)
    } finally {
      setExporting(false)
    }
  }

  const handleRestoreFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setRestoring(true)
    try {
      const rawText = await file.text()
      const validated = parseAndValidateBackup(rawText)
      const confirmed = await confirmAction({
        title: 'Local JSON Backup ပြန်သွင်းရန် အတည်ပြုပါ',
        message: `ပစ္စည်း ${validated.indexed_db.items.length} ခု၊ ဖောက်သည် ${validated.indexed_db.customers.length} ဦး၊ အငှား ${validated.indexed_db.rentals.length} ခု၊ အတွဲ ${validated.indexed_db.sets.length} ခု ကို local cache ထဲသို့ ပြန်သွင်းပါမည်။ (လက်ရှိ Sync Queue ကို မထိပါ။)`,
        confirmLabel: 'ပြန်သွင်းမည်',
        variant: 'primary',
      })
      if (!confirmed) return

      const summary = await restoreLocalBackup(validated)
      showSuccess(
        `Backup ပြန်သွင်းပြီးပါပြီ (ပစ္စည်း ${summary.items}၊ ဖောက်သည် ${summary.customers}၊ အငှား ${summary.rentals})`
      )
      await Promise.all([loadQueue(), refreshCounts()])
    } catch (err: unknown) {
      showError(`Backup ပြန်သွင်းရာတွင် မအောင်မြင်ပါ: ${getErrorMessage(err)}`)
    } finally {
      setRestoring(false)
    }
  }

  return (
    <section className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-stone-900 font-myanmar flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-amber-600" />
            <span>Offline Sync Queue နှင့် Local JSON Backup</span>
          </h3>
          <p className="text-[11px] text-stone-500 font-myanmar mt-0.5">
            စောင့်ဆိုင်း/မအောင်မြင်သေးသော Offline လုပ်ဆောင်ချက်များ ({actionableOps.length}) • Synced ပြီးစီး ({syncedCount})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleRestoreFileSelected}
            className="hidden"
          />

          <button
            type="button"
            onClick={loadQueue}
            disabled={loading}
            className="px-3 py-1.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-bold font-myanmar flex items-center gap-1.5 active:scale-95 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>ပြန်စစ်</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={restoring}
            className="px-3 py-1.5 rounded-xl border border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold font-myanmar flex items-center gap-1.5 active:scale-95 transition disabled:opacity-60"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{restoring ? 'သွင်းနေသည်...' : 'Backup ပြန်သွင်း'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadBackup}
            disabled={exporting}
            className="px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-300 text-xs font-bold font-myanmar flex items-center gap-1.5 active:scale-95 transition disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting ? 'ထုတ်နေသည်...' : 'JSON Backup ဒေါင်းလုဒ်'}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-6 text-center text-xs text-stone-500 font-myanmar">
          Offline Queue ကို စစ်ဆေးနေပါသည်...
        </div>
      ) : actionableOps.length === 0 ? (
        <div className="py-5 px-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-800 font-myanmar flex items-center justify-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Pending သို့မဟုတ် Failed ဖြစ်နေသော Offline Operation မရှိပါ။</span>
        </div>
      ) : (
        <div className="space-y-2.5">
          {actionableOps.map((op) => {
            const isFailed = op.status === 'failed'
            const isBusy = busyId === op.id
            return (
              <div
                key={op.id}
                className={`p-3 rounded-xl border text-xs space-y-2 ${
                  isFailed
                    ? 'bg-red-50/70 border-red-200'
                    : 'bg-amber-50/60 border-amber-200'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-bold text-stone-900 bg-white px-2 py-0.5 rounded border border-stone-200">
                        {op.type}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                          isFailed
                            ? 'bg-red-100 text-red-800 border border-red-300'
                            : 'bg-amber-100 text-amber-800 border border-amber-300'
                        }`}
                      >
                        {isFailed ? (
                          <AlertTriangle className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        {op.status}
                      </span>
                      <span className="text-[10px] text-stone-500 font-mono">
                        #{op.id.slice(0, 8)} • retry: {op.retry_count || 0}
                      </span>
                    </div>

                    <p className="text-[11px] text-stone-500 font-sans">
                      {new Date(op.created_at).toLocaleString('en-US')}
                    </p>

                    {op.error_message && (
                      <p className="text-[11px] text-red-800 font-sans bg-white/80 p-2 rounded-lg border border-red-200 break-words">
                        {op.error_message}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRetryOp(op)}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold font-myanmar flex items-center gap-1 active:scale-95 transition disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3 h-3 ${isBusy ? 'animate-spin' : ''}`} />
                      <span>ပြန်ကြိုးစား</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDeleteOp(op)}
                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-red-50 text-red-700 border border-red-200 text-[11px] font-bold font-myanmar flex items-center gap-1 active:scale-95 transition disabled:opacity-60"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>ဖျက်</span>
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
