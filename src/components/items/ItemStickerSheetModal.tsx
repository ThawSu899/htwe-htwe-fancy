'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { Printer, Tag, X } from 'lucide-react'
import { Item, ItemStaffView } from '@/types/database'
import { useApp } from '@/context/AppContext'
import { mm } from '@/lib/i18n/mm'
import {
  buildStickerEntries,
  clampStickerCopies,
  MAX_STICKER_COPIES,
  MIN_STICKER_COPIES,
  StickerLayout,
} from '@/lib/utils/stickers'

interface ItemStickerSheetModalProps {
  isOpen: boolean
  onClose: () => void
  items: (Item | ItemStaffView)[]
}

export function ItemStickerSheetModal({
  isOpen,
  onClose,
  items,
}: ItemStickerSheetModalProps) {
  const { formatCurrency, formatNumber } = useApp()
  const [layout, setLayout] = useState<StickerLayout>('a4-grid')
  const [copiesPerItem, setCopiesPerItem] = useState<number>(1)
  const [showPrice, setShowPrice] = useState<boolean>(true)
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  useEffect(() => {
    if (isOpen) {
      setSelectedIds(items.map((item) => item.id))
    }
  }, [isOpen, items])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  const entries = useMemo(
    () => buildStickerEntries(items, selectedIds, copiesPerItem),
    [items, selectedIds, copiesPerItem]
  )

  if (!isOpen) return null

  const toggleItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((itemId) => itemId !== id) : [...prev, id]
    )
  }

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ပစ္စည်းကုဒ်တံဆိပ် စာရွက် (Code Sticker Sheet)"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-stone-100 rounded-2xl shadow-2xl border border-stone-300 overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-stone-950 text-white px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Tag className="w-4 h-4 text-amber-400 shrink-0" />
            <h3 className="font-bold text-sm font-myanmar text-amber-300 leading-snug truncate">
              ပစ္စည်းကုဒ်တံဆိပ် စာရွက် (Code Stickers)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ပိတ်ရန်"
            className="p-1 rounded-full hover:bg-stone-800 text-stone-300 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Controls */}
        <div className="bg-white border-b border-stone-200 p-3 space-y-3 text-xs font-myanmar">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <div className="flex items-center rounded-lg bg-stone-100 p-0.5 border border-stone-200 font-sans">
              <button
                type="button"
                onClick={() => setLayout('a4-grid')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                  layout === 'a4-grid'
                    ? 'bg-stone-900 text-amber-300'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                A4 Grid
              </button>
              <button
                type="button"
                onClick={() => setLayout('thermal-58mm')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                  layout === 'thermal-58mm'
                    ? 'bg-stone-900 text-amber-300'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Thermal 58mm
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="sticker-copies-input" className="text-stone-700 font-semibold">
                တစ်မျိုးလျှင် အရေအတွက်:
              </label>
              <input
                id="sticker-copies-input"
                type="number"
                min={MIN_STICKER_COPIES}
                max={MAX_STICKER_COPIES}
                value={copiesPerItem}
                onChange={(e) => setCopiesPerItem(clampStickerCopies(Number(e.target.value)))}
                className="w-16 px-2 py-1 border border-stone-300 rounded-lg text-center font-sans font-bold text-stone-900 bg-white"
              />
            </div>

            <label
              htmlFor="sticker-show-price"
              className="inline-flex items-center gap-2 text-stone-700 cursor-pointer shrink-0 pr-1"
            >
              <input
                id="sticker-show-price"
                type="checkbox"
                checked={showPrice}
                onChange={(e) => setShowPrice(e.target.checked)}
                className="rounded border-stone-300 text-amber-600 focus:ring-amber-500 shrink-0"
              />
              <span className="leading-normal py-0.5 pl-0.5 whitespace-nowrap">ငှားခ ပြမည်</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-stone-600">
              ရွေးချယ်ထားသည်: <strong className="text-stone-900">{formatNumber(selectedIds.length)}</strong> / {formatNumber(items.length)} မျိုး • စုစုပေါင်း တံဆိပ် <strong className="text-amber-800">{formatNumber(entries.length)}</strong> ခု
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds(items.map((item) => item.id))}
                className="px-2.5 py-1 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-700 font-semibold"
              >
                အားလုံးရွေးမည်
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-2.5 py-1 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-600"
              >
                အားလုံးဖြုတ်မည်
              </button>
            </div>
          </div>

          {items.length > 0 && (
            <div className="max-h-28 overflow-y-auto border border-stone-200 rounded-xl p-2 bg-stone-50/70 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {items.map((item) => {
                const checkboxId = `sticker-item-${item.id}`
                const checked = selectedIds.includes(item.id)
                return (
                  <label
                    key={item.id}
                    htmlFor={checkboxId}
                    className={`flex items-center gap-2 px-2 py-1 rounded-lg border text-[11px] cursor-pointer transition ${
                      checked
                        ? 'bg-amber-50 border-amber-300 text-stone-900'
                        : 'bg-white border-stone-200 text-stone-500'
                    }`}
                  >
                    <input
                      id={checkboxId}
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleItem(item.id)}
                      className="rounded border-stone-300 text-amber-600 focus:ring-amber-500 shrink-0"
                    />
                    <span className="font-mono font-bold text-amber-900 shrink-0">{item.code}</span>
                    <span className="truncate flex-1">{item.name}</span>
                  </label>
                )
              })}
            </div>
          )}
        </div>

        {/* Printable Preview */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 bg-stone-200/70 flex justify-center">
          {entries.length === 0 ? (
            <div className="bg-white rounded-xl border border-stone-300 p-6 text-center text-xs text-stone-500 font-myanmar self-center">
              Print ထုတ်ရန် ပစ္စည်းအနည်းဆုံး ၁ မျိုး ရွေးချယ်ပေးပါ။
            </div>
          ) : (
            <div
              id="hh-sticker-sheet"
              className={`bg-white text-black rounded-lg border border-stone-300 shadow-sm p-2.5 h-fit ${
                layout === 'thermal-58mm'
                  ? 'sticker-thermal-58mm w-[58mm] max-w-full grid grid-cols-1 gap-2'
                  : 'sticker-a4 w-full grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2'
              }`}
            >
              {entries.map(({ key, item }) => (
                <div
                  key={key}
                  className="border border-dashed border-stone-500 rounded-md p-2 text-center flex flex-col justify-between gap-1 break-inside-avoid bg-white"
                >
                  <div className="text-[9px] text-stone-600 font-myanmar leading-tight">
                    {mm.appName}
                  </div>
                  <div className="font-mono font-extrabold text-sm tracking-wide text-black border-y border-stone-300 py-0.5 break-all">
                    {item.code}
                  </div>
                  <div className="text-[10px] font-myanmar font-semibold text-stone-900 leading-snug line-clamp-2">
                    {item.name}
                  </div>
                  <div className="flex items-center justify-center gap-2 text-[9px] text-stone-700 font-myanmar pt-0.5">
                    <span>× {formatNumber(item.pieces_count)} {mm.units.pieces}</span>
                    {showPrice && (
                      <span className="font-bold text-black">
                        • {formatCurrency(item.daily_rent_price)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-white border-t border-stone-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-bold font-myanmar active:scale-95 transition"
          >
            {mm.actions.cancel}
          </button>
          <button
            type="button"
            disabled={entries.length === 0}
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold font-myanmar flex items-center gap-1.5 shadow active:scale-95 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Printer className="w-4 h-4" />
            <span>Print ({formatNumber(entries.length)})</span>
          </button>
        </div>
      </div>
    </div>
  )
}
