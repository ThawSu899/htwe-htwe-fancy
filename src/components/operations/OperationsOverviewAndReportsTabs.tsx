'use client'

import React from 'react'
import {
  ArrowRightLeft,
  Check,
  Clock,
  Coins,
  Download,
  FileSpreadsheet,
  ShieldCheck,
} from 'lucide-react'
import { Customer, DailyCashRegister, DailyTask, Rental } from '@/types/database'
import {
  TASK_CATEGORY_LABELS,
  TASK_PRIORITY_LABELS,
} from '@/lib/operations/operationsService'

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
                <span
                  className={`text-[11px] font-sans font-semibold uppercase px-2 py-0.5 rounded ${
                    register.status === 'closed'
                      ? 'bg-emerald-950 text-emerald-400 border border-emerald-700/50'
                      : 'bg-amber-950 text-amber-400 border border-amber-700/50'
                  }`}
                >
                  {register.status === 'closed'
                    ? 'Closed (စာရင်းပိတ်ပြီး)'
                    : 'Open (စာရင်းဖွင့်လှစ်ထား)'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenAdjModal}
                className="px-3 py-1.5 bg-stone-850 hover:bg-stone-800 text-stone-200 border border-stone-700/80 rounded-xl text-xs font-myanmar transition"
              >
                + ငွေညှိနှိုင်းမှု
              </button>
              <button
                type="button"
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
              <span className="text-sm font-bold text-stone-200 font-sans">
                {formatCurrency(register.opening_cash)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-stone-400 font-myanmar block">အငှားရငွေ (Advances)</span>
              <span className="text-sm font-bold text-emerald-400 font-sans">
                +{formatCurrency(register.cash_received_rentals)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-stone-400 font-myanmar block">
                ကျန်ငွေပေးသွင်း (Balances)
              </span>
              <span className="text-sm font-bold text-emerald-400 font-sans">
                +{formatCurrency(register.cash_received_balances)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-stone-400 font-myanmar block">ဒဏ်ကြေးရငွေ (Damages)</span>
              <span className="text-sm font-bold text-emerald-400 font-sans">
                +{formatCurrency(register.cash_received_damages)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-stone-400 font-myanmar block">
                ညှိနှိုင်းငွေ (Net Adjustments)
              </span>
              <span
                className={`text-sm font-bold font-sans ${
                  register.cash_adjustments >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {register.cash_adjustments >= 0 ? '+' : ''}
                {formatCurrency(register.cash_adjustments)}
              </span>
            </div>
            <div className="bg-stone-850/60 p-2 rounded-xl border border-amber-900/40">
              <span className="text-[10px] text-amber-300 font-myanmar block font-semibold">
                မျှော်မှန်းလက်ကျန် (Expected)
              </span>
              <span className="text-sm font-bold text-amber-300 font-sans">
                {formatCurrency(register.expected_closing_cash)}
              </span>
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
              type="button"
              onClick={onOpenTaskModal}
              className="text-xs text-amber-400 hover:text-amber-300 font-myanmar"
            >
              + အသစ်ထည့်ရန်
            </button>
          </div>

          <div className="space-y-2 mt-3">
            {tasks.length === 0 ? (
              <p className="text-xs text-stone-500 font-myanmar py-4 text-center">
                ယနေ့အတွက် တာဝန်များ မရှိသေးပါ
              </p>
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
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded border ${TASK_PRIORITY_LABELS[t.priority]?.color}`}
                  >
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
              <p className="text-xs text-stone-500 font-myanmar py-4 text-center">
                လက်ရှိ အငှားမှတ်တမ်း မရှိပါ
              </p>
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
                        type="button"
                        onClick={() => onOpenChecklist(rental, 'handover')}
                        className="px-2 py-1 rounded bg-amber-950/60 hover:bg-amber-900 border border-amber-700/60 text-amber-300 text-[10px] font-myanmar font-semibold"
                      >
                        လွှဲပြောင်း
                      </button>
                      <button
                        type="button"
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
              <h4 className="text-sm font-bold font-myanmar text-stone-200">
                နေ့စဉ် ငွေသားစာရင်းပိတ် အစီရင်ခံစာ
              </h4>
              <p className="text-xs text-stone-400 font-myanmar mt-1">
                အဖွင့်ငွေ၊ အငှားရငွေ၊ ကျန်ငွေ၊ ပျက်စီးကြေး၊ အသုံးစရိတ်နှင့် လက်ကျန်ကွာခြားချက် အပြည့်အစုံ
              </p>
            </div>
            <button
              type="button"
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
              <h4 className="text-sm font-bold font-myanmar text-stone-200">
                ရတနာ လှုပ်ရှားမှု စစ်ဆေးချက်မှတ်တမ်း
              </h4>
              <p className="text-xs text-stone-400 font-myanmar mt-1">
                သိုလှောင်ခန်း၊ ကောင်တာ၊ ဖောက်သည်နှင့် ပြင်ဆင်ရေးအဆင့်ဆင့် လွှဲပြောင်းမှု သမိုင်း
              </p>
            </div>
            <button
              type="button"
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
              <h4 className="text-sm font-bold font-myanmar text-stone-200">
                နေ့စဉ် တာဝန်ဆောင်ရွက်မှု မှတ်တမ်း
              </h4>
              <p className="text-xs text-stone-400 font-myanmar mt-1">
                ဆိုင်ဖွင့်၊ ဆိုင်ပိတ်နှင့် သန့်ရှင်းရေး တာဝန်များ ပြီးစီးမှုနှင့် သတ်မှတ်ချိန်များ
              </p>
            </div>
            <button
              type="button"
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
