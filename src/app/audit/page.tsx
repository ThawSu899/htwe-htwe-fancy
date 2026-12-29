'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { useApp } from '@/context/AppContext'
import { SyncQueueAndBackupPanel } from '@/components/audit/SyncQueueAndBackupPanel'
import { downloadCsvFile, generateAuditLogsCsv } from '@/lib/utils/csv'
import { mm } from '@/lib/i18n/mm'
import { auditDal } from '@/lib/dal/audit'
import { AuditLog } from '@/types/database'
import {
  History,
  Search,
  Filter,
  Layers,
  Clock,
  Database,
  ArrowRight,
  Eye,
  ChevronDown,
  ChevronUp,
  Download,
} from 'lucide-react'

export default function AuditPage() {
  const { formatDate, formatNumber } = useApp()
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedTable, setSelectedTable] = useState<string>('all')
  const [expandedLogId, setExpandedLogId] = useState<number | null>(null)

  const loadLogs = useCallback(async () => {
    setLoading(true)
    try {
      const data = await auditDal.getAuditLogs(100, selectedTable)
      setLogs(data)
    } catch (err: unknown) {
      console.error('Failed to load audit logs:', err)
    } finally {
      setLoading(false)
    }
  }, [selectedTable])

  useEffect(() => {
    loadLogs()
  }, [loadLogs])

  const tableFilters = [
    { id: 'all', label: 'အားလုံး' },
    { id: 'items', label: 'ပစ္စည်းများ (items)' },
    { id: 'customers', label: 'ဖောက်သည်များ (customers)' },
    { id: 'rentals', label: 'အငှားများ (rentals)' },
    { id: 'payments', label: 'ငွေပေးချေမှု (payments)' },
    { id: 'sets', label: 'အတွဲများ (sets)' },
    { id: 'repairs', label: 'ပြုပြင်မှု (repairs)' },
  ]

  const getActionBadge = (action: string) => {
    switch (action) {
      case 'INSERT':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 font-sans">
            INSERT (ထည့်သွင်း)
          </span>
        )
      case 'UPDATE':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300 font-sans">
            UPDATE (ပြင်ဆင်)
          </span>
        )
      case 'SOFT_DELETE':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300 font-sans">
            SOFT_DELETE (ဖျက်သိမ်း)
          </span>
        )
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-stone-100 text-stone-700 font-sans">
            {action}
          </span>
        )
    }
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="bg-gradient-to-r from-stone-900 via-stone-800 to-amber-950 rounded-2xl p-5 text-white shadow-lg border border-amber-900/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-wider text-amber-300 font-semibold font-myanmar flex items-center space-x-1">
            <History className="w-4 h-4 text-amber-400" />
            <span>စနစ်လုပ်ဆောင်မှု မှတ်တမ်း</span>
          </span>
          <h2 className="text-2xl font-bold font-myanmar mt-1 text-white">
            Audit History & Security Logs
          </h2>
          <p className="text-xs text-stone-300 font-myanmar mt-0.5">
            ဒေတာဘေ့စ် trigger မှတ်တမ်းတင်ထားသော အပြောင်းအလဲများ စာရင်း
          </p>
        </div>
        <button
          type="button"
          disabled={logs.length === 0}
          aria-label="စနစ်မှတ်တမ်း CSV ထုတ်မည်"
          onClick={() => {
            const csv = generateAuditLogsCsv(logs)
            downloadCsvFile(csv, `HtweHtwe_Audit_${new Date().toISOString().slice(0, 10)}.csv`)
          }}
          className="px-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 border border-amber-500/50 text-amber-200 text-xs font-bold font-myanmar flex items-center space-x-1.5 shadow active:scale-95 transition disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-amber-400" />
          <span>CSV ထုတ်မည်</span>
        </button>
      </div>

      {/* Offline Sync Queue Inspector & Local JSON Backup */}
      <SyncQueueAndBackupPanel />

      {/* Table Filters */}
      <div className="flex space-x-2 overflow-x-auto pb-1 scrollbar-none">
        {tableFilters.map((tab) => {
          const isActive = selectedTable === tab.id
          return (
            <button
              type="button"
              key={tab.id}
              onClick={() => setSelectedTable(tab.id)}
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

      {/* Logs Table */}
      {loading ? (
        <div className="p-12 text-center text-xs text-stone-500 font-myanmar">
          မှတ်တမ်းများကို ရယူနေပါသည်...
        </div>
      ) : logs.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 border border-stone-200 text-center space-y-2 shadow-sm">
          <Database className="w-8 h-8 text-amber-500 mx-auto opacity-70" />
          <h4 className="text-sm font-bold text-stone-800 font-myanmar">မှတ်တမ်း မရှိသေးပါ</h4>
          <p className="text-xs text-stone-500 font-myanmar">
            ရွေးချယ်ထားသော ဇယားတွင် လုပ်ဆောင်မှု မှတ်တမ်း မရှိသေးပါ။
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {logs.map((log) => {
            const isExpanded = expandedLogId === log.id
            return (
              <div
                key={log.id}
                className="bg-white rounded-2xl border border-stone-200/90 p-4 shadow-sm hover:shadow transition space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="font-sans font-bold text-stone-900 bg-stone-100 px-2 py-0.5 rounded text-xs">
                        {log.table_name}
                      </span>
                      {getActionBadge(log.action)}
                    </div>
                    <p className="text-[11px] text-stone-400 font-mono">
                      ID: {log.record_id}
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="text-xs text-stone-600 font-sans block">
                      {new Date(log.created_at).toLocaleString('en-US', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                      className="inline-flex items-center space-x-1 text-xs text-amber-800 hover:text-amber-950 font-myanmar font-semibold mt-1"
                    >
                      <span>{isExpanded ? 'အသေးစိတ် ဝှက်မည်' : 'အသေးစိတ် ကြည့်မည်'}</span>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Expanded JSON diff details */}
                {isExpanded && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-stone-100 text-[11px]">
                    {log.old_data && (
                      <div className="space-y-1">
                        <span className="font-semibold text-rose-800 font-myanmar block">
                          ယခင် အချက်အလက် (Old Data):
                        </span>
                        <pre className="bg-rose-50/50 p-2.5 rounded-xl border border-rose-200 text-stone-800 font-mono overflow-x-auto max-h-48 text-[11px]">
                          {JSON.stringify(log.old_data, null, 2)}
                        </pre>
                      </div>
                    )}
                    {log.new_data && (
                      <div className="space-y-1">
                        <span className="font-semibold text-emerald-800 font-myanmar block">
                          အသစ် ပြောင်းလဲမှု (New Data):
                        </span>
                        <pre className="bg-emerald-50/50 p-2.5 rounded-xl border border-emerald-200 text-stone-800 font-mono overflow-x-auto max-h-48 text-[11px]">
                          {JSON.stringify(log.new_data, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
