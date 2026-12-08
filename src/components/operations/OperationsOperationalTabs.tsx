'use client'

import React from 'react'
import { format } from 'date-fns'
import {
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Download,
  FileSpreadsheet,
  PackageCheck,
  ShieldCheck,
} from 'lucide-react'
import {
  Customer,
  DailyCashAdjustment,
  DailyCashRegister,
  DailyTask,
  JewelryMovement,
  Rental,
} from '@/types/database'
import {
  MOVEMENT_LABELS,
  TASK_CATEGORY_LABELS,
  TASK_PRIORITY_LABELS,
} from '@/lib/operations/operationsService'

interface OperationsCashTabProps {
  register: DailyCashRegister
  adjustments: DailyCashAdjustment[]
  closingHistory: DailyCashRegister[]
  actualCashInput: number
  setActualCashInput: (v: number) => void
  onCloseRegister: () => void
  onOpenAdjModal: () => void
  formatCurrency: (n: number) => string
}

export function OperationsCashTab({
  register,
  adjustments,
  closingHistory,
  actualCashInput,
  setActualCashInput,
  onCloseRegister,
  onOpenAdjModal,
  formatCurrency,
}: OperationsCashTabProps) {
  const diff = actualCashInput - register.expected_closing_cash

  return (
    <div className="space-y-6">
      <div className="p-6 rounded-2xl bg-stone-900/90 border border-amber-900/40">
        <h3 className="text-base font-bold font-myanmar text-amber-300 mb-4 flex items-center gap-2">
          <Coins className="w-5 h-5 text-amber-400" />
          နေ့စဉ် ငွေသားစာရင်း တွက်ချက်မှု (Formula & Breakdown)
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3 bg-stone-950/70 p-4 rounded-xl border border-stone-800">
            <div className="flex justify-between items-center text-xs">
              <span className="text-stone-400 font-myanmar">ကောင်တာ အဖွင့်ငွေသား (Opening Cash):</span>
              <span className="font-bold text-stone-200 font-sans">{formatCurrency(register.opening_cash)}</span>
            </div>

            <div className="flex justify-between items-center text-xs">
              <span className="text-emerald-400 font-myanmar">+ အငှားစပေါ်/ကြိုတင်ငွေ (Advances):</span>
              <span className="font-bold text-emerald-400 font-sans">+{formatCurrency(register.cash_received_rentals)}</span>
            </div>

            <div className="flex justify-between items-center text-xs">
              <span className="text-emerald-400 font-myanmar">+ ကျန်ငွေကောက်ခံရငွေ (Balances):</span>
              <span className="font-bold text-emerald-400 font-sans">+{formatCurrency(register.cash_received_balances)}</span>
            </div>

            <div className="flex justify-between items-center text-xs">
              <span className="text-emerald-400 font-myanmar">+ ပျက်စီးဒဏ်ကြေးရငွေ (Damages):</span>
              <span className="font-bold text-emerald-400 font-sans">+{formatCurrency(register.cash_received_damages)}</span>
            </div>

            <div className="flex justify-between items-center text-xs">
              <span className="text-rose-400 font-myanmar">- ပြန်အမ်းငွေ (Refunds):</span>
              <span className="font-bold text-rose-400 font-sans">-{formatCurrency(register.cash_refunds)}</span>
            </div>

            <div className="flex justify-between items-center text-xs">
              <span className="text-amber-400 font-myanmar">± နေ့စဉ်ငွေညှိနှိုင်းမှုများ (Net Adjustments):</span>
              <span className="font-bold font-sans">
                {register.cash_adjustments >= 0 ? '+' : ''}
                {formatCurrency(register.cash_adjustments)}
              </span>
            </div>

            <div className="pt-3 border-t border-stone-800 flex justify-between items-center text-sm font-bold">
              <span className="text-amber-300 font-myanmar">မျှော်မှန်းစာရင်းပိတ်ငွေ (Expected Closing Cash):</span>
              <span className="text-amber-300 font-sans">{formatCurrency(register.expected_closing_cash)}</span>
            </div>
          </div>

          <div className="space-y-4 bg-stone-950/70 p-4 rounded-xl border border-stone-800 flex flex-col justify-between">
            <div>
              <span className="text-xs text-stone-400 font-myanmar block mb-1">
                လက်တွေ့ကောင်တာရှိငွေ (Actual Closing Cash Input):
              </span>
              <div className="flex items-center space-x-2">
                <input
                  type="number"
                  value={actualCashInput}
                  onChange={(e) => setActualCashInput(Number(e.target.value) || 0)}
                  className="w-full bg-stone-900 border border-amber-800/60 rounded-xl px-3 py-2 text-white font-sans font-bold text-lg focus:outline-none focus:border-amber-400"
                />
                <span className="text-xs font-semibold text-amber-400">MMK</span>
              </div>
            </div>

            <div
              className={`p-4 rounded-xl border ${
                diff === 0
                  ? 'bg-emerald-950/30 border-emerald-800/50 text-emerald-400'
                  : diff < 0
                    ? 'bg-rose-950/30 border-rose-800/50 text-rose-400'
                    : 'bg-amber-950/30 border-amber-800/50 text-amber-300'
              }`}
            >
              <div className="flex justify-between items-center">
                <span className="text-xs font-myanmar font-semibold">
                  {diff === 0
                    ? 'စာရင်း ကိုက်ညီပါသည် (Balanced)'
                    : diff < 0
                      ? 'ငွေလိုငွေ ဖြစ်ပေါ်နေပါသည် (Shortage)'
                      : 'ပိုငွေ ဖြစ်ပေါ်နေပါသည် (Overage)'}
                </span>
                <span className="text-base font-bold font-sans">
                  {diff >= 0 ? '+' : ''}
                  {formatCurrency(diff)}
                </span>
              </div>
            </div>

            <button
              onClick={onCloseRegister}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-stone-950 font-bold font-myanmar text-sm shadow hover:from-amber-400 hover:to-yellow-300 transition active:scale-95"
            >
              ယနေ့ ငွေသားစာရင်း အတည်ပြု ပိတ်သိမ်းမည်
            </button>
          </div>
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
        <div className="flex items-center justify-between pb-3 border-b border-stone-800">
          <h3 className="text-sm font-bold font-myanmar text-amber-300">
            ယနေ့ ငွေညှိနှိုင်းမှု မှတ်တမ်းများ ({adjustments.length})
          </h3>
          <button onClick={onOpenAdjModal} className="text-xs text-amber-400 hover:text-amber-300 font-myanmar">
            + အသစ်ထည့်ရန်
          </button>
        </div>

        <div className="divide-y divide-stone-800 mt-2">
          {adjustments.length === 0 ? (
            <p className="text-xs text-stone-500 font-myanmar py-4 text-center">
              ယနေ့အတွက် အသုံးစရိတ် သို့မဟုတ် ငွေညှိနှိုင်းမှု မရှိသေးပါ
            </p>
          ) : (
            adjustments.map((adj) => (
              <div key={adj.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-myanmar font-semibold text-stone-200 block">{adj.reason}</span>
                  <span className="text-[10px] text-stone-500 font-sans">
                    {format(new Date(adj.created_at), 'hh:mm a')} • {adj.type} • {adj.recorded_by}
                  </span>
                </div>
                <span className={`font-bold font-sans ${adj.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {adj.amount >= 0 ? '+' : ''}
                  {formatCurrency(adj.amount)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
        <h3 className="text-sm font-bold font-myanmar text-amber-300 mb-3">
          ပြီးခဲ့သည့် နေ့စဉ်စာရင်းပိတ် သမိုင်းမှတ်တမ်းများ (History)
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-800 text-stone-400 font-myanmar">
                <th className="py-2 px-3">ရက်စွဲ</th>
                <th className="py-2 px-3">အဖွင့်ငွေ</th>
                <th className="py-2 px-3">ကောက်ခံရငွေ</th>
                <th className="py-2 px-3">မျှော်မှန်းငွေ</th>
                <th className="py-2 px-3">လက်တွေ့ပိတ်ငွေ</th>
                <th className="py-2 px-3">ကွာခြားငွေ</th>
                <th className="py-2 px-3">အခြေအနေ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-800">
              {closingHistory.map((h) => (
                <tr key={h.id} className="hover:bg-stone-850/40">
                  <td className="py-2.5 px-3 font-sans font-semibold text-stone-200">{h.date}</td>
                  <td className="py-2.5 px-3 font-sans">{formatCurrency(h.opening_cash)}</td>
                  <td className="py-2.5 px-3 font-sans text-emerald-400">
                    +{formatCurrency(h.cash_received_rentals + h.cash_received_balances + h.cash_received_damages)}
                  </td>
                  <td className="py-2.5 px-3 font-sans text-amber-300">{formatCurrency(h.expected_closing_cash)}</td>
                  <td className="py-2.5 px-3 font-sans font-bold">{formatCurrency(h.actual_closing_cash)}</td>
                  <td className="py-2.5 px-3 font-sans">
                    <span className={h.cash_difference === 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      {formatCurrency(h.cash_difference)}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] ${
                        h.status === 'closed' ? 'bg-emerald-950 text-emerald-400' : 'bg-amber-950 text-amber-400'
                      }`}
                    >
                      {h.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

interface OperationsChecklistsTabProps {
  activeRentalsList: Rental[]
  customers: Customer[]
  formatCurrency: (n: number) => string
  onOpenChecklist: (rental: Rental, mode: 'handover' | 'return') => void
}

export function OperationsChecklistsTab({
  activeRentalsList,
  customers,
  formatCurrency,
  onOpenChecklist,
}: OperationsChecklistsTabProps) {
  return (
    <div className="space-y-6">
      <div className="p-5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-stone-800">
          <div>
            <h3 className="text-base font-bold font-myanmar text-amber-300 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-amber-400" />
              ရတနာလွှဲပြောင်းနှင့် ပြန်အပ် စစ်ဆေးချက်များ (Operational Checklists)
            </h3>
            <p className="text-xs text-stone-400 font-myanmar mt-0.5">
              ရတနာထုတ်ပေးချိန်နှင့် ပြန်လည်လက်ခံချိန်တွင် အစိတ်အပိုင်းနှင့် အခြေအနေ စစ်ဆေးအတည်ပြုခြင်း
            </p>
          </div>
        </div>

        <div className="divide-y divide-stone-800 mt-3">
          {activeRentalsList.length === 0 ? (
            <p className="text-xs text-stone-500 font-myanmar py-8 text-center">လက်ရှိ စစ်ဆေးရန် အငှားစာရင်း မရှိပါ</p>
          ) : (
            activeRentalsList.map((rental) => {
              const cust = customers.find((c) => c.id === rental.customer_id)
              return (
                <div key={rental.id} className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-sm font-bold text-white font-myanmar">
                        {cust ? cust.name : 'Unknown Customer'}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded bg-stone-800 text-amber-300 font-sans">
                        {rental.id.slice(0, 8)}
                      </span>
                    </div>
                    <div className="text-xs text-stone-400 font-myanmar">
                      ကာလ: {rental.pickup_date} မှ {rental.return_date} အထိ • စုစုပေါင်း: {formatCurrency(rental.rental_fee)}
                    </div>
                  </div>

                  <div className="flex items-center space-x-3">
                    <button
                      onClick={() => onOpenChecklist(rental, 'handover')}
                      className="px-3 py-1.5 rounded-xl bg-amber-950/70 hover:bg-amber-900 text-amber-300 border border-amber-700/60 text-xs font-myanmar font-semibold flex items-center space-x-1.5 transition active:scale-95"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>လွှဲပြောင်း စစ်ဆေးမည် (Handover)</span>
                    </button>

                    <button
                      onClick={() => onOpenChecklist(rental, 'return')}
                      className="px-3 py-1.5 rounded-xl bg-stone-850 hover:bg-stone-800 text-stone-200 border border-stone-700 text-xs font-myanmar font-semibold flex items-center space-x-1.5 transition active:scale-95"
                    >
                      <PackageCheck className="w-3.5 h-3.5" />
                      <span>ပြန်အပ် စစ်ဆေးမည် (Return)</span>
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}

interface OperationsMovementsTabProps {
  movementFilterType: string
  setMovementFilterType: (v: string) => void
  filteredMovements: JewelryMovement[]
  itemsMap: Record<string, { code: string; name: string }>
  onOpenMoveModal: () => void
  onExportMovementsCsv: () => void
}

export function OperationsMovementsTab({
  movementFilterType,
  setMovementFilterType,
  filteredMovements,
  itemsMap,
  onOpenMoveModal,
  onExportMovementsCsv,
}: OperationsMovementsTabProps) {
  return (
    <div className="space-y-6">
      <div className="p-5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-800">
          <div>
            <h3 className="text-base font-bold font-myanmar text-amber-300 flex items-center gap-2">
              <ArrowRightLeft className="w-5 h-5 text-amber-400" />
              ရတနာ လှုပ်ရှားမှု စစ်ဆေးချက်မှတ်တမ်း (Movement Audit Log)
            </h3>
            <p className="text-xs text-stone-400 font-myanmar mt-0.5">
              သိုလှောင်ခန်း၊ ပြင်ဆင်ခန်း၊ ကောင်တာ၊ ဖောက်သည်နှင့် ပြင်ဆင်ရေး လှုပ်ရှားမှုအဆင့်ဆင့်
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={movementFilterType}
              onChange={(e) => setMovementFilterType(e.target.value)}
              className="bg-stone-900 border border-stone-800 rounded-xl px-2.5 py-1.5 text-xs text-stone-200 font-myanmar"
            >
              <option value="all">အားလုံး (All Stages)</option>
              {Object.entries(MOVEMENT_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.my}
                </option>
              ))}
            </select>

            <button
              onClick={onOpenMoveModal}
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold font-myanmar text-xs transition"
            >
              + လှုပ်ရှားမှု အသစ်
            </button>

            <button
              onClick={onExportMovementsCsv}
              className="px-3 py-1.5 rounded-xl bg-stone-850 hover:bg-stone-800 border border-stone-700 text-stone-200 font-myanmar text-xs transition"
            >
              CSV ဒေါင်းလုဒ်
            </button>
          </div>
        </div>

        <div className="divide-y divide-stone-800 mt-3">
          {filteredMovements.length === 0 ? (
            <p className="text-xs text-stone-500 font-myanmar py-8 text-center">လှုပ်ရှားမှု မှတ်တမ်း မရှိသေးပါ</p>
          ) : (
            filteredMovements.map((m) => {
              const item = itemsMap[m.item_id] || { code: 'N/A', name: 'Unknown Item' }
              const typeMeta = MOVEMENT_LABELS[m.movement_type] || { my: m.movement_type, en: m.movement_type }
              return (
                <div key={m.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-bold text-amber-300 font-sans">{item.code}</span>
                      <span className="text-xs font-semibold text-white font-myanmar">{item.name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-stone-800 text-stone-300 font-myanmar">
                        {m.location || 'ကောင်တာ'}
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-400 font-myanmar">
                      အဆင့်: <span className="text-amber-400 font-semibold">{typeMeta.my}</span> • အရေအတွက်:{' '}
                      {m.pieces_count || 1} ခု • အခြေအနေ: {m.condition_note || 'ပုံမှန်'}
                    </div>
                    {m.notes && <div className="text-[10px] text-stone-500 font-myanmar">မှတ်ချက်: {m.notes}</div>}
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] text-stone-500 font-sans block">
                      {format(new Date(m.timestamp), 'yyyy-MM-dd hh:mm a')}
                    </span>
                    <span className="text-[10px] text-amber-500/80 font-sans font-semibold">
                      {m.actor || 'Staff Account'}
                    </span>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}

interface OperationsTasksTabProps {
  taskFilterCategory: string
  setTaskFilterCategory: (v: string) => void
  filteredTasks: DailyTask[]
  onToggleTaskStatus: (task: DailyTask) => void
  onOpenTaskModal: () => void
  onExportTasksCsv: () => void
}

export function OperationsTasksTab({
  taskFilterCategory,
  setTaskFilterCategory,
  filteredTasks,
  onToggleTaskStatus,
  onOpenTaskModal,
  onExportTasksCsv,
}: OperationsTasksTabProps) {
  return (
    <div className="space-y-6">
      <div className="p-5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-800">
          <div>
            <h3 className="text-base font-bold font-myanmar text-amber-300 flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-400" />
              နေ့စဉ် ဆောင်ရွက်ရန် တာဝန်များ (Daily Task Management)
            </h3>
            <p className="text-xs text-stone-400 font-myanmar mt-0.5">
              ဆိုင်ဖွင့်ချိန်၊ ပစ္စည်းပြင်ဆင်ခြင်း၊ စစ်ဆေးခြင်းနှင့် ပိတ်ချိန် လုပ်ငန်းစဉ်များ
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={taskFilterCategory}
              onChange={(e) => setTaskFilterCategory(e.target.value)}
              className="bg-stone-900 border border-stone-800 rounded-xl px-2.5 py-1.5 text-xs text-stone-200 font-myanmar"
            >
              <option value="all">ကဏ္ဍအားလုံး (All Categories)</option>
              {Object.entries(TASK_CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.my}
                </option>
              ))}
            </select>

            <button
              onClick={onOpenTaskModal}
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold font-myanmar text-xs transition"
            >
              + တာဝန်သစ်
            </button>

            <button
              onClick={onExportTasksCsv}
              className="px-3 py-1.5 rounded-xl bg-stone-850 hover:bg-stone-800 border border-stone-700 text-stone-200 font-myanmar text-xs transition"
            >
              CSV ဒေါင်းလုဒ်
            </button>
          </div>
        </div>

        <div className="space-y-2 mt-4">
          {filteredTasks.length === 0 ? (
            <p className="text-xs text-stone-500 font-myanmar py-8 text-center">ယနေ့အတွက် တာဝန်များ မရှိပါ</p>
          ) : (
            filteredTasks.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between p-3 rounded-xl bg-stone-850/60 border border-stone-800 hover:border-amber-900/50 transition"
              >
                <div className="flex items-center space-x-3">
                  <button
                    onClick={() => onToggleTaskStatus(t)}
                    className={`w-5 h-5 rounded-md border flex items-center justify-center transition ${
                      t.status === 'completed'
                        ? 'bg-amber-500 border-amber-400 text-stone-950'
                        : 'border-stone-600 hover:border-amber-400'
                    }`}
                  >
                    {t.status === 'completed' && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </button>
                  <div>
                    <span
                      className={`text-sm font-myanmar font-semibold ${
                        t.status === 'completed' ? 'line-through text-stone-500' : 'text-stone-100'
                      }`}
                    >
                      {t.title}
                    </span>
                    <div className="flex items-center space-x-3 text-xs text-stone-400 font-myanmar mt-1">
                      <span>{TASK_CATEGORY_LABELS[t.category]?.my}</span>
                      {t.due_time && <span>သတ်မှတ်ချိန်: {t.due_time}</span>}
                      {t.completed_at && (
                        <span className="text-emerald-400">ပြီးစီးချိန်: {format(new Date(t.completed_at), 'hh:mm a')}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  <span className={`text-[10px] px-2 py-0.5 rounded border ${TASK_PRIORITY_LABELS[t.priority]?.color}`}>
                    {t.priority}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

interface OperationsOverviewTabProps {
  todayStr: string
  register: DailyCashRegister | null
  tasks: DailyTask[]
  activeRentalsList: Rental[]
  customers: Customer[]
  formatCurrency: (n: number) => string
  onOpenAdjModal: () => void
  onOpenCloseModal: () => void
  onOpenTaskModal: () => void
  onToggleTaskStatus: (task: DailyTask) => void
  onOpenChecklist: (rental: Rental, mode: 'handover' | 'return') => void
}

export function OperationsOverviewTab({
  todayStr,
  register,
  tasks,
  activeRentalsList,
  customers,
  formatCurrency,
  onOpenAdjModal,
  onOpenCloseModal,
  onOpenTaskModal,
  onToggleTaskStatus,
  onOpenChecklist,
}: OperationsOverviewTabProps) {
  return (
    <div className="space-y-6">
      {/* Daily Cash Status Card */}
      {register && (
        <div className="p-5 rounded-2xl bg-gradient-to-b from-stone-900 to-stone-950 border border-amber-900/40">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-800">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300">
                <Coins className="w-5 h-5 stroke-[2.2]" />
              </div>
              <div>
                <h2 className="text-base font-bold font-myanmar text-white">
                  ယနေ့ ငွေသားကောင်တာ စာရင်း ({todayStr})
                </h2>
                <span className={`text-[11px] font-sans font-semibold uppercase px-2 py-0.5 rounded ${
                  register.status === 'closed'
                    ? 'bg-emerald-950 text-emerald-400 border border-emerald-700/50'
                    : 'bg-amber-950 text-amber-400 border border-amber-700/50'
                }`}>
                  {register.status === 'closed' ? 'Closed (စာရင်းပိတ်ပြီး)' : 'Open (စာရင်းဖွင့်လှစ်ထား)'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={onOpenAdjModal}
                className="px-3 py-1.5 bg-stone-850 hover:bg-stone-800 text-stone-200 border border-stone-700/80 rounded-xl text-xs font-myanmar transition"
              >
                + ငွေညှိနှိုင်းမှု
              </button>
              <button
                onClick={onOpenCloseModal}
                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-stone-950 rounded-xl text-xs font-bold font-myanmar transition shadow"
              >
                {register.status === 'closed' ? 'စာရင်းပြန်လည်ချိန်ကိုက်မည်' : 'စာရင်းပိတ်သိမ်းမည်'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-4">
            <div>
              <span className="text-[10px] text-stone-400 font-myanmar block">အဖွင့်ငွေ (Opening)</span>
              <span className="text-sm font-bold text-stone-200 font-sans">{formatCurrency(register.opening_cash)}</span>
            </div>
            <div>
              <span className="text-[10px] text-stone-400 font-myanmar block">အငှားရငွေ (Advances)</span>
              <span className="text-sm font-bold text-emerald-400 font-sans">+{formatCurrency(register.cash_received_rentals)}</span>
            </div>
            <div>
              <span className="text-[10px] text-stone-400 font-myanmar block">ကျန်ငွေပေးသွင်း (Balances)</span>
              <span className="text-sm font-bold text-emerald-400 font-sans">+{formatCurrency(register.cash_received_balances)}</span>
            </div>
            <div>
              <span className="text-[10px] text-stone-400 font-myanmar block">ဒဏ်ကြေးရငွေ (Damages)</span>
              <span className="text-sm font-bold text-emerald-400 font-sans">+{formatCurrency(register.cash_received_damages)}</span>
            </div>
            <div>
              <span className="text-[10px] text-stone-400 font-myanmar block">ညှိနှိုင်းငွေ (Net Adjustments)</span>
              <span className={`text-sm font-bold font-sans ${register.cash_adjustments >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {register.cash_adjustments >= 0 ? '+' : ''}{formatCurrency(register.cash_adjustments)}
              </span>
            </div>
            <div className="bg-stone-850/60 p-2 rounded-xl border border-amber-900/40">
              <span className="text-[10px] text-amber-300 font-myanmar block font-semibold">မျှော်မှန်းလက်ကျန် (Expected)</span>
              <span className="text-sm font-bold text-amber-300 font-sans">{formatCurrency(register.expected_closing_cash)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Priority Tasks & Fast Checklist Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
          <div className="flex items-center justify-between pb-3 border-b border-stone-800">
            <h3 className="text-sm font-bold font-myanmar text-amber-300 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-400" />
              ယနေ့ အရေးကြီးတာဝန်များ ({tasks.length})
            </h3>
            <button
              onClick={onOpenTaskModal}
              className="text-xs text-amber-400 hover:text-amber-300 font-myanmar"
            >
              + အသစ်ထည့်ရန်
            </button>
          </div>

          <div className="space-y-2 mt-3">
            {tasks.length === 0 ? (
              <p className="text-xs text-stone-500 font-myanmar py-4 text-center">ယနေ့အတွက် တာဝန်များ မရှိသေးပါ</p>
            ) : (
              tasks.slice(0, 5).map((t) => (
                <div
                  key={t.id}
                  onClick={() => onToggleTaskStatus(t)}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-stone-850/50 hover:bg-stone-800 border border-stone-800 cursor-pointer transition"
                >
                  <div className="flex items-center space-x-2.5">
                    <div
                      className={`w-4 h-4 rounded-md border flex items-center justify-center transition ${
                        t.status === 'completed'
                          ? 'bg-amber-500 border-amber-400 text-stone-950'
                          : 'border-stone-600'
                      }`}
                    >
                      {t.status === 'completed' && <Check className="w-3 h-3 stroke-[3]" />}
                    </div>
                    <div>
                      <span
                        className={`text-xs font-myanmar ${
                          t.status === 'completed' ? 'line-through text-stone-500' : 'text-stone-200'
                        }`}
                      >
                        {t.title}
                      </span>
                      <div className="flex items-center space-x-2 text-[10px] text-stone-500 font-myanmar mt-0.5">
                        <span>{TASK_CATEGORY_LABELS[t.category]?.my}</span>
                        {t.due_time && <span>• အချိန်: {t.due_time}</span>}
                      </div>
                    </div>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded border ${TASK_PRIORITY_LABELS[t.priority]?.color}`}>
                    {t.priority}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
          <div className="flex items-center justify-between pb-3 border-b border-stone-800">
            <h3 className="text-sm font-bold font-myanmar text-amber-300 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              လွှဲပြောင်းနှင့် ပြန်အပ်စစ်ဆေးရန် ({activeRentalsList.length})
            </h3>
            <span className="text-xs text-stone-400 font-myanmar">အငှားမှတ်တမ်းများ</span>
          </div>

          <div className="space-y-2 mt-3">
            {activeRentalsList.length === 0 ? (
              <p className="text-xs text-stone-500 font-myanmar py-4 text-center">လက်ရှိ အငှားမှတ်တမ်း မရှိပါ</p>
            ) : (
              activeRentalsList.slice(0, 5).map((rental) => {
                const cust = customers.find((c) => c.id === rental.customer_id)
                return (
                  <div
                    key={rental.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-stone-850/50 border border-stone-800"
                  >
                    <div>
                      <span className="text-xs font-semibold text-stone-200 font-myanmar block">
                        {cust ? cust.name : 'Customer'} ({rental.id.slice(0, 8)})
                      </span>
                      <span className="text-[10px] text-stone-400 font-myanmar">
                        {rental.pickup_date} မှ {rental.return_date} အထိ
                      </span>
                    </div>

                    <div className="flex items-center space-x-1.5">
                      <button
                        onClick={() => onOpenChecklist(rental, 'handover')}
                        className="px-2 py-1 rounded bg-amber-950/60 hover:bg-amber-900 border border-amber-700/60 text-amber-300 text-[10px] font-myanmar font-semibold"
                      >
                        လွှဲပြောင်း
                      </button>
                      <button
                        onClick={() => onOpenChecklist(rental, 'return')}
                        className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 text-[10px] font-myanmar font-semibold"
                      >
                        ပြန်အပ်
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

interface OperationsReportsTabProps {
  onExportCashCsv: () => void
  onExportMovementsCsv: () => void
  onExportTasksCsv: () => void
}

export function OperationsReportsTab({
  onExportCashCsv,
  onExportMovementsCsv,
  onExportTasksCsv,
}: OperationsReportsTabProps) {
  return (
    <div className="space-y-6">
      <div className="p-6 rounded-2xl bg-stone-900/80 border border-amber-900/30">
        <h3 className="text-base font-bold font-myanmar text-amber-300 mb-2 flex items-center gap-2">
          <FileSpreadsheet className="w-5 h-5 text-amber-400" />
          နေ့စဉ် လုပ်ငန်းအစီရင်ခံစာနှင့် ဒေါင်းလုဒ်များ (Operational CSV Exports)
        </h3>
        <p className="text-xs text-stone-400 font-myanmar mb-6">
          မြန်မာစာ ယူနီကုတ် အပြည့်အဝပါဝင်သော UTF-8 BOM စာရင်းဇယားဖိုင်များကို စာရင်းစစ်နှင့် ပိုင်ရှင်ထံ တိုက်ရိုက်တင်ပြနိုင်ရန် ဒေါင်းလုဒ်ရယူပါ
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-stone-950 border border-amber-900/40 flex flex-col justify-between">
            <div>
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center mb-3">
                <Coins className="w-5 h-5 stroke-[2.2]" />
              </div>
              <h4 className="text-sm font-bold font-myanmar text-stone-200">နေ့စဉ် ငွေသားစာရင်းပိတ် အစီရင်ခံစာ</h4>
              <p className="text-xs text-stone-400 font-myanmar mt-1">
                အဖွင့်ငွေ၊ အငှားရငွေ၊ ကျန်ငွေ၊ ပျက်စီးကြေး၊ အသုံးစရိတ်နှင့် လက်ကျန်ကွာခြားချက် အပြည့်အစုံ
              </p>
            </div>
            <button
              onClick={onExportCashCsv}
              className="mt-4 w-full py-2 bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold font-myanmar text-xs rounded-xl transition flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>Cash CSV ဒေါင်းလုဒ်</span>
            </button>
          </div>

          <div className="p-5 rounded-2xl bg-stone-950 border border-amber-900/40 flex flex-col justify-between">
            <div>
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center mb-3">
                <ArrowRightLeft className="w-5 h-5 stroke-[2.2]" />
              </div>
              <h4 className="text-sm font-bold font-myanmar text-stone-200">ရတနာ လှုပ်ရှားမှု စစ်ဆေးချက်မှတ်တမ်း</h4>
              <p className="text-xs text-stone-400 font-myanmar mt-1">
                သိုလှောင်ခန်း၊ ကောင်တာ၊ ဖောက်သည်နှင့် ပြင်ဆင်ရေးအဆင့်ဆင့် လွှဲပြောင်းမှု သမိုင်း
              </p>
            </div>
            <button
              onClick={onExportMovementsCsv}
              className="mt-4 w-full py-2 bg-stone-850 hover:bg-stone-800 text-amber-300 border border-amber-700/60 font-bold font-myanmar text-xs rounded-xl transition flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>Movements CSV ဒေါင်းလုဒ်</span>
            </button>
          </div>

          <div className="p-5 rounded-2xl bg-stone-950 border border-amber-900/40 flex flex-col justify-between">
            <div>
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center mb-3">
                <Clock className="w-5 h-5 stroke-[2.2]" />
              </div>
              <h4 className="text-sm font-bold font-myanmar text-stone-200">နေ့စဉ် တာဝန်ဆောင်ရွက်မှု မှတ်တမ်း</h4>
              <p className="text-xs text-stone-400 font-myanmar mt-1">
                ဆိုင်ဖွင့်၊ ဆိုင်ပိတ်နှင့် သန့်ရှင်းရေး တာဝန်များ ပြီးစီးမှုနှင့် သတ်မှတ်ချိန်များ
              </p>
            </div>
            <button
              onClick={onExportTasksCsv}
              className="mt-4 w-full py-2 bg-stone-850 hover:bg-stone-800 text-stone-200 border border-stone-700 font-bold font-myanmar text-xs rounded-xl transition flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>Tasks CSV ဒေါင်းလုဒ်</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
