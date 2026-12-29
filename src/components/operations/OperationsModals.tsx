'use client'

import React, { useEffect } from 'react'
import { Coins, ShieldCheck, X } from 'lucide-react'
import {
  DailyCashRegister,
  Item,
  JewelryMovementType,
  Rental,
  RentalOperationalChecklist,
  TaskCategory,
  TaskPriority,
} from '@/types/database'
import { MOVEMENT_LABELS, TASK_CATEGORY_LABELS } from '@/lib/operations/operationsService'

export type AdjustmentType =
  | 'expense'
  | 'owner_injection'
  | 'bank_deposit'
  | 'correction'
  | 'other'

export interface OperationsModalsProps {
  formatCurrency: (amount: number) => string
  register: DailyCashRegister | null
  items: Item[]
  // Modal 1: Add Cash Adjustment
  isAdjModalOpen: boolean
  setIsAdjModalOpen: (open: boolean) => void
  adjAmount: number
  setAdjAmount: (val: number) => void
  adjType: AdjustmentType
  setAdjType: (val: AdjustmentType) => void
  adjReason: string
  setAdjReason: (val: string) => void
  adjError: string | null
  onAddAdjustment: () => void
  // Modal 2: Close Cash Register
  isCloseModalOpen: boolean
  setIsCloseModalOpen: (open: boolean) => void
  actualCashInput: number
  setActualCashInput: (val: number) => void
  closingNotes: string
  setClosingNotes: (val: string) => void
  onCloseRegister: () => void
  // Modal 3: Create Daily Task
  isTaskModalOpen: boolean
  setIsTaskModalOpen: (open: boolean) => void
  taskTitle: string
  setTaskTitle: (val: string) => void
  taskCategory: TaskCategory
  setTaskCategory: (val: TaskCategory) => void
  taskPriority: TaskPriority
  setTaskPriority: (val: TaskPriority) => void
  taskDueTime: string
  setTaskDueTime: (val: string) => void
  onCreateTask: () => void
  // Modal 4: Record Movement
  isMoveModalOpen: boolean
  setIsMoveModalOpen: (open: boolean) => void
  moveItemId: string
  setMoveItemId: (val: string) => void
  moveType: JewelryMovementType
  setMoveType: (val: JewelryMovementType) => void
  moveLocation: string
  setMoveLocation: (val: string) => void
  moveCondition: string
  setMoveCondition: (val: string) => void
  moveNotes: string
  setMoveNotes: (val: string) => void
  onRecordMovement: () => void
  // Modal 5: Checklist Inspection
  tempChecklist: RentalOperationalChecklist | null
  setTempChecklist: (val: RentalOperationalChecklist | null) => void
  activeChecklistRental: Rental | null
  checklistMode: 'handover' | 'return'
  onSaveChecklist: () => void
}

/**
 * Renders the 5 operational modals (cash adjustment, register close, task creation,
 * movement logging, and handover/return checklist inspection).
 */
export function OperationsModals({
  formatCurrency,
  register,
  items,
  isAdjModalOpen,
  setIsAdjModalOpen,
  adjAmount,
  setAdjAmount,
  adjType,
  setAdjType,
  adjReason,
  setAdjReason,
  adjError,
  onAddAdjustment,
  isCloseModalOpen,
  setIsCloseModalOpen,
  actualCashInput,
  setActualCashInput,
  closingNotes,
  setClosingNotes,
  onCloseRegister,
  isTaskModalOpen,
  setIsTaskModalOpen,
  taskTitle,
  setTaskTitle,
  taskCategory,
  setTaskCategory,
  taskPriority,
  setTaskPriority,
  taskDueTime,
  setTaskDueTime,
  onCreateTask,
  isMoveModalOpen,
  setIsMoveModalOpen,
  moveItemId,
  setMoveItemId,
  moveType,
  setMoveType,
  moveLocation,
  setMoveLocation,
  moveCondition,
  setMoveCondition,
  moveNotes,
  setMoveNotes,
  onRecordMovement,
  tempChecklist,
  setTempChecklist,
  activeChecklistRental,
  checklistMode,
  onSaveChecklist,
}: OperationsModalsProps) {
  useEffect(() => {
    const anyOpen =
      isAdjModalOpen ||
      isCloseModalOpen ||
      isTaskModalOpen ||
      isMoveModalOpen ||
      Boolean(tempChecklist)
    if (!anyOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (isAdjModalOpen) setIsAdjModalOpen(false)
      if (isCloseModalOpen) setIsCloseModalOpen(false)
      if (isTaskModalOpen) setIsTaskModalOpen(false)
      if (isMoveModalOpen) setIsMoveModalOpen(false)
      if (tempChecklist) setTempChecklist(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    isAdjModalOpen,
    isCloseModalOpen,
    isTaskModalOpen,
    isMoveModalOpen,
    tempChecklist,
    setIsAdjModalOpen,
    setIsCloseModalOpen,
    setIsTaskModalOpen,
    setIsMoveModalOpen,
    setTempChecklist,
  ])

  return (
    <>
      {/* MODAL 1: ADD CASH ADJUSTMENT */}
      {isAdjModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ငွေညှိနှိုင်းမှု ထည့်သွင်းခြင်း"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div className="bg-stone-900 border border-amber-900/60 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-stone-800">
              <h3 className="text-base font-bold font-myanmar text-amber-300 flex items-center gap-2">
                <Coins className="w-4 h-4 text-amber-400" />
                ငွေညှိနှိုင်းမှု ထည့်သွင်းခြင်း
              </h3>
              <button
                type="button"
                aria-label="ပိတ်ရန်"
                onClick={() => setIsAdjModalOpen(false)}
                className="text-stone-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {adjError && (
              <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-300 text-xs font-myanmar">
                {adjError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-stone-400 font-myanmar block mb-1">ညှိနှိုင်းမှု အမျိုးအစား (Type):</label>
                <select
                  value={adjType}
                  onChange={(e) => setAdjType(e.target.value as AdjustmentType)}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                >
                  <option value="expense">ဆိုင်အသုံးစရိတ် / ပစ္စည်းဝယ်ယူငွေ (Expense)</option>
                  <option value="owner_injection">ပိုင်ရှင်ထပ်ဖြည့်ငွေ (Owner Injection)</option>
                  <option value="bank_deposit">ဘဏ်သို့ ငွေသွင်းခြင်း (Bank Deposit)</option>
                  <option value="correction">စာရင်းပြင်ဆင်ချက် (Correction)</option>
                  <option value="other">အခြား (Other)</option>
                </select>
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">
                  ငွေပမာဏ (MMK) - အသုံးစရိတ်ဖြစ်ပါက အနှုတ် (-) ထည့်ရန်:
                </label>
                <input
                  type="number"
                  value={adjAmount}
                  onChange={(e) => setAdjAmount(Number(e.target.value) || 0)}
                  placeholder="ဥပမာ: -5000"
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-sans font-bold"
                />
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">အကြောင်းပြချက် (မဖြစ်မနေ ထည့်ရန်):</label>
                <textarea
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="ဥပမာ: ဆိုင်သန့်ရှင်းရေးသုံး ပစ္စည်းဝယ်ယူစရိတ်"
                  rows={3}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAdjModalOpen(false)}
                className="px-4 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-xl text-xs font-myanmar"
              >
                မလုပ်ဆောင်ပါ
              </button>
              <button
                type="button"
                onClick={onAddAdjustment}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold font-myanmar rounded-xl text-xs"
              >
                ထည့်သွင်းအတည်ပြုမည်
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: CLOSE CASH REGISTER */}
      {isCloseModalOpen && register && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="နေ့စဉ် ငွေသားစာရင်း ပိတ်သိမ်းခြင်း"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div className="bg-stone-900 border border-amber-900/60 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-stone-800">
              <h3 className="text-base font-bold font-myanmar text-amber-300">
                နေ့စဉ် ငွေသားစာရင်း ပိတ်သိမ်းခြင်း
              </h3>
              <button
                type="button"
                aria-label="ပိတ်ရန်"
                onClick={() => setIsCloseModalOpen(false)}
                className="text-stone-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-stone-950 border border-stone-800">
                <div className="flex justify-between mb-1">
                  <span className="text-stone-400 font-myanmar">မျှော်မှန်းလက်ကျန်ငွေ:</span>
                  <span className="font-bold text-amber-300 font-sans">{formatCurrency(register.expected_closing_cash)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-400 font-myanmar">လက်တွေ့ကောင်တာရှိငွေ:</span>
                  <span className="font-bold text-white font-sans">{formatCurrency(actualCashInput)}</span>
                </div>
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">လက်တွေ့ငွေသား ပြန်လည်စစ်ဆေးထည့်သွင်းရန်:</label>
                <input
                  type="number"
                  value={actualCashInput}
                  onChange={(e) => setActualCashInput(Number(e.target.value) || 0)}
                  className="w-full bg-stone-950 border border-amber-700/60 rounded-xl px-3 py-2 text-white font-sans font-bold text-base"
                />
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">မှတ်ချက် (Notes):</label>
                <textarea
                  value={closingNotes}
                  onChange={(e) => setClosingNotes(e.target.value)}
                  placeholder="စာရင်းပိတ်သိမ်းခြင်း မှတ်ချက်..."
                  rows={2}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsCloseModalOpen(false)}
                className="px-4 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-xl text-xs font-myanmar"
              >
                မလုပ်ဆောင်ပါ
              </button>
              <button
                type="button"
                onClick={onCloseRegister}
                className="px-4 py-2 bg-gradient-to-r from-amber-500 to-yellow-400 text-stone-950 font-bold font-myanmar rounded-xl text-xs"
              >
                အတည်ပြု ပိတ်သိမ်းမည်
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: CREATE DAILY TASK */}
      {isTaskModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="တာဝန်သစ် ထည့်သွင်းခြင်း"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div className="bg-stone-900 border border-amber-900/60 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-stone-800">
              <h3 className="text-base font-bold font-myanmar text-amber-300">တာဝန်သစ် ထည့်သွင်းခြင်း</h3>
              <button
                type="button"
                aria-label="ပိတ်ရန်"
                onClick={() => setIsTaskModalOpen(false)}
                className="text-stone-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-stone-400 font-myanmar block mb-1">တာဝန်အမည် (Title):</label>
                <input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="ဥပမာ: ဆွဲကြိုးထည့် သေတ္တာများ သန့်ရှင်းရေး"
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                />
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">ကဏ္ဍ (Category):</label>
                <select
                  value={taskCategory}
                  onChange={(e) => setTaskCategory(e.target.value as TaskCategory)}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                >
                  {Object.entries(TASK_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v.my}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">အရေးကြီးမှု (Priority):</label>
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                >
                  <option value="high">အရေးကြီး (High)</option>
                  <option value="medium">အလယ်အလတ် (Medium)</option>
                  <option value="low">သာမန် (Low)</option>
                </select>
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">သတ်မှတ်ပြီးစီးချိန် (Due Time):</label>
                <input
                  type="text"
                  value={taskDueTime}
                  onChange={(e) => setTaskDueTime(e.target.value)}
                  placeholder="10:00 AM"
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-sans"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsTaskModalOpen(false)}
                className="px-4 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-xl text-xs font-myanmar"
              >
                မလုပ်ဆောင်ပါ
              </button>
              <button
                type="button"
                onClick={onCreateTask}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold font-myanmar rounded-xl text-xs"
              >
                သိမ်းဆည်းမည်
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: RECORD MOVEMENT */}
      {isMoveModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ရတနာလှုပ်ရှားမှု မှတ်တမ်းတင်ခြင်း"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div className="bg-stone-900 border border-amber-900/60 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-stone-800">
              <h3 className="text-base font-bold font-myanmar text-amber-300">ရတနာလှုပ်ရှားမှု မှတ်တမ်းတင်ခြင်း</h3>
              <button
                type="button"
                aria-label="ပိတ်ရန်"
                onClick={() => setIsMoveModalOpen(false)}
                className="text-stone-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-stone-400 font-myanmar block mb-1">ရတနာပစ္စည်း ရွေးချယ်ပါ:</label>
                <select
                  value={moveItemId}
                  onChange={(e) => setMoveItemId(e.target.value)}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                >
                  <option value="">ရွေးချယ်ပါ...</option>
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.code} - {i.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">လှုပ်ရှားမှု အဆင့် (Movement Stage):</label>
                <select
                  value={moveType}
                  onChange={(e) => setMoveType(e.target.value as JewelryMovementType)}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                >
                  {Object.entries(MOVEMENT_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v.my}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">တည်နေရာ (Location):</label>
                <input
                  type="text"
                  value={moveLocation}
                  onChange={(e) => setMoveLocation(e.target.value)}
                  placeholder="ဥပမာ: ကောင်တာ / သိုလှောင်ခန်း / ပြင်ဆင်ခန်း"
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                />
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">အခြေအနေ (Condition):</label>
                <input
                  type="text"
                  value={moveCondition}
                  onChange={(e) => setMoveCondition(e.target.value)}
                  placeholder="ဥပမာ: အသစ်ကဲ့သို့ / ကောင်းမွန် / ဆေးကြောရန်လိုအပ်"
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                />
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">အပိုဆောင်းမှတ်ချက် (Notes):</label>
                <input
                  type="text"
                  value={moveNotes}
                  onChange={(e) => setMoveNotes(e.target.value)}
                  placeholder="ဖောက်သည် မင်္ဂလာပွဲအတွက် ထုတ်ယူ..."
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsMoveModalOpen(false)}
                className="px-4 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-xl text-xs font-myanmar"
              >
                မလုပ်ဆောင်ပါ
              </button>
              <button
                type="button"
                onClick={onRecordMovement}
                disabled={!moveItemId}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-stone-950 font-bold font-myanmar rounded-xl text-xs"
              >
                မှတ်တမ်းတင်မည်
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: CHECKLIST INSPECTION */}
      {tempChecklist && activeChecklistRental && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={checklistMode === 'handover' ? 'ရတနာ လွှဲပြောင်းစစ်ဆေးချက်' : 'ရတနာ ပြန်အပ်စစ်ဆေးချက်'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div className="bg-stone-900 border border-amber-900/60 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-stone-800">
              <h3 className="text-base font-bold font-myanmar text-amber-300 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-amber-400" />
                {checklistMode === 'handover' ? 'ရတနာ လွှဲပြောင်းစစ်ဆေးချက်' : 'ရတနာ ပြန်အပ်စစ်ဆေးချက်'}
              </h3>
              <button
                type="button"
                aria-label="ပိတ်ရန်"
                onClick={() => setTempChecklist(null)}
                className="text-stone-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-stone-400 font-myanmar">
              အငှားကုဒ်: <span className="text-white font-sans font-bold">{activeChecklistRental.id.slice(0, 8)}</span>
            </div>

            {checklistMode === 'handover' ? (
              <div className="space-y-3 pt-2">
                <label className="flex items-center space-x-3 p-3 rounded-xl bg-stone-950/60 border border-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tempChecklist.handover_items_verified}
                    onChange={(e) =>
                      setTempChecklist({ ...tempChecklist, handover_items_verified: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-amber-500 focus:ring-0"
                  />
                  <span className="text-xs font-myanmar text-stone-200">
                    ရတနာပစ္စည်း ကုဒ်နှင့် အချက်အလက် ကိုက်ညီမှု စစ်ဆေးခြင်း
                  </span>
                </label>

                <label className="flex items-center space-x-3 p-3 rounded-xl bg-stone-950/60 border border-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tempChecklist.handover_condition_verified}
                    onChange={(e) =>
                      setTempChecklist({ ...tempChecklist, handover_condition_verified: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-amber-500 focus:ring-0"
                  />
                  <span className="text-xs font-myanmar text-stone-200">
                    ကျောက်မျက်နှင့် ရွှေထည်ချိတ်တွဲမှု မပျက်မစီးကြောင်း စစ်ဆေးခြင်း
                  </span>
                </label>

                <label className="flex items-center space-x-3 p-3 rounded-xl bg-stone-950/60 border border-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tempChecklist.handover_customer_confirmed}
                    onChange={(e) =>
                      setTempChecklist({ ...tempChecklist, handover_customer_confirmed: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-amber-500 focus:ring-0"
                  />
                  <span className="text-xs font-myanmar text-stone-200">
                    ဖောက်သည်အား ရတနာအခြေအနေပြသ၍ အတည်ပြုချက်ရယူခြင်း
                  </span>
                </label>

                <label className="flex items-center space-x-3 p-3 rounded-xl bg-stone-950/60 border border-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tempChecklist.handover_return_date_agreed}
                    onChange={(e) =>
                      setTempChecklist({ ...tempChecklist, handover_return_date_agreed: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-amber-500 focus:ring-0"
                  />
                  <span className="text-xs font-myanmar text-stone-200">
                    ပြန်လည်အပ်နှံရမည့် ရက်စွဲနှင့် အချိန် သဘောတူညီချက်ရယူခြင်း
                  </span>
                </label>
              </div>
            ) : (
              <div className="space-y-3 pt-2">
                <label className="flex items-center space-x-3 p-3 rounded-xl bg-stone-950/60 border border-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tempChecklist.return_pieces_verified}
                    onChange={(e) =>
                      setTempChecklist({ ...tempChecklist, return_pieces_verified: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-amber-500 focus:ring-0"
                  />
                  <span className="text-xs font-myanmar text-stone-200">
                    ရတနာအစုံအလင် ပါရှိမှု စစ်ဆေးခြင်း (Pieces Verified)
                  </span>
                </label>

                <label className="flex items-center space-x-3 p-3 rounded-xl bg-stone-950/60 border border-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tempChecklist.return_condition_verified}
                    onChange={(e) =>
                      setTempChecklist({ ...tempChecklist, return_condition_verified: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-amber-500 focus:ring-0"
                  />
                  <span className="text-xs font-myanmar text-stone-200">
                    မျက်နှာပြင်နှင့် ကျောက်တွယ်မှု ခိုင်ခံ့မှု စစ်ဆေးခြင်း (Condition Verified)
                  </span>
                </label>

                <label className="flex items-center space-x-3 p-3 rounded-xl bg-stone-950/60 border border-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tempChecklist.return_damage_recorded}
                    onChange={(e) =>
                      setTempChecklist({ ...tempChecklist, return_damage_recorded: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-amber-500 focus:ring-0"
                  />
                  <span className="text-xs font-myanmar text-stone-200">
                    ပျက်စီးမှုရှိပါက ဒဏ်ကြေး/ပြင်ဆင်စရိတ် မှတ်တမ်းတင်ခြင်း
                  </span>
                </label>

                <label className="flex items-center space-x-3 p-3 rounded-xl bg-stone-950/60 border border-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tempChecklist.return_completed}
                    onChange={(e) =>
                      setTempChecklist({ ...tempChecklist, return_completed: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-amber-500 focus:ring-0"
                  />
                  <span className="text-xs font-myanmar text-stone-200 font-bold">
                    ပြန်အပ်လုပ်ငန်းစဉ် အောင်မြင်စွာ ပြီးဆုံးကြောင်း အတည်ပြုခြင်း
                  </span>
                </label>
              </div>
            )}

            <div className="flex justify-end space-x-2 pt-4">
              <button
                type="button"
                onClick={() => setTempChecklist(null)}
                className="px-4 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-xl text-xs font-myanmar"
              >
                မလုပ်ဆောင်ပါ
              </button>
              <button
                type="button"
                onClick={onSaveChecklist}
                className="px-4 py-2 bg-gradient-to-r from-amber-500 to-yellow-400 text-stone-950 font-bold font-myanmar rounded-xl text-xs shadow"
              >
                စစ်ဆေးချက် သိမ်းဆည်းမည်
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
