'use client'

import React, { useEffect } from 'react'
import { Wrench, X } from 'lucide-react'
import { Item, ItemStaffView } from '@/types/database'

interface RepairModalProps {
  isOpen: boolean
  items: (Item | ItemStaffView)[]
  repairItemId: string
  repairCost: number
  repairDesc: string
  setRepairItemId: (v: string) => void
  setRepairCost: (v: number) => void
  setRepairDesc: (v: string) => void
  onClose: () => void
  onSubmit: (e: React.FormEvent) => void
}

export function RepairModal({
  isOpen,
  items,
  repairItemId,
  repairCost,
  repairDesc,
  setRepairItemId,
  setRepairCost,
  setRepairDesc,
  onClose,
  onSubmit,
}: RepairModalProps) {
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ပြုပြင်စရိတ် အသစ်ထည့်မည်"
      className="fixed inset-0 bg-stone-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
    >
      <div className="bg-stone-900 border border-amber-800/80 rounded-3xl max-w-md w-full p-6 text-white shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-stone-800 pb-3">
          <h3 className="text-base font-bold text-amber-300 font-myanmar flex items-center space-x-2">
            <Wrench className="w-4 h-4 text-amber-400" />
            <span>ပြုပြင်စရိတ် အသစ်ထည့်မည်</span>
          </h3>
          <button
            type="button"
            aria-label="ပိတ်ရန်"
            onClick={onClose}
            className="p-1 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-3.5 text-xs font-myanmar">
          <div>
            <label className="text-stone-300 block mb-1">ပြုပြင်သည့် ပစ္စည်း ရွေးချယ်ပါ</label>
            <select
              value={repairItemId}
              onChange={(e) => setRepairItemId(e.target.value)}
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-100 focus:border-amber-500 focus:outline-none"
              required
            >
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.code} - {i.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-stone-300 block mb-1">ကုန်ကျစရိတ် (MMK)</label>
            <input
              type="number"
              min="0"
              step="500"
              value={repairCost}
              onChange={(e) => setRepairCost(Number(e.target.value))}
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-amber-300 font-sans font-bold focus:border-amber-500 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="text-stone-300 block mb-1">ပြုပြင်မှု အကြောင်းအရာ</label>
            <textarea
              value={repairDesc}
              onChange={(e) => setRepairDesc(e.target.value)}
              placeholder="ဥပမာ- ချိတ်လဲလှယ်ခြင်း၊ ကျောက်စီခြင်း..."
              rows={2}
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end space-x-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-stone-800 text-stone-300 hover:bg-stone-700 transition"
            >
              မလုပ်တော့ပါ
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-amber-500 text-stone-950 font-bold hover:bg-amber-400 transition"
            >
              သိမ်းဆည်းမည်
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
