'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useApp } from '@/context/AppContext'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import { PhotoUploadInput } from '@/components/PhotoUploadInput'
import { ItemStickerSheetModal } from '@/components/items/ItemStickerSheetModal'
import { downloadCsvFile, generateItemsCsv } from '@/lib/utils/csv'
import { getErrorMessage } from '@/lib/utils/error'
import { mm } from '@/lib/i18n/mm'
import { itemsDal } from '@/lib/dal/items'
import { Item, ItemStaffView, ItemStatus } from '@/types/database'
import { ItemStatusBadge } from '@/components/ConditionBadge'
import {
  Search,
  Plus,
  Copy,
  Download,
  Upload,
  Gem,
  Lock,
  Edit2,
  Trash2,
  RotateCcw,
  AlertTriangle,
  X,
  BarChart3,
  Tag,
} from 'lucide-react'

export default function ItemsPage() {
  const { formatCurrency, formatNumber, userRole } = useApp()
  const { showError, confirmAction } = useFeedback()
  const [items, setItems] = useState<(Item | ItemStaffView)[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedStatus, setSelectedStatus] = useState<string>('all')
  const [showDeleted, setShowDeleted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 24

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<Item | ItemStaffView | null>(null)
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false)
  const [isStickerModalOpen, setIsStickerModalOpen] = useState(false)
  const [csvText, setCsvText] = useState('')

  // Form fields
  const [formCode, setFormCode] = useState('')
  const [formName, setFormName] = useState('')
  const [formSetGroup, setFormSetGroup] = useState('')
  const [formPiecesCount, setFormPiecesCount] = useState(1)
  const [formDailyRentPrice, setFormDailyRentPrice] = useState(10000)
  const [formPurchasePrice, setFormPurchasePrice] = useState(100000)
  const [formStatus, setFormStatus] = useState<ItemStatus>('available')
  const [formNotes, setFormNotes] = useState('')
  const [formPhotoUrl, setFormPhotoUrl] = useState('')

  const loadItems = useCallback(async () => {
    setLoading(true)
    try {
      const data = await itemsDal.getItems(userRole, showDeleted)
      setItems(data)
    } finally {
      setLoading(false)
    }
  }, [userRole, showDeleted])

  useEffect(() => {
    loadItems()
  }, [loadItems])

  useEffect(() => {
    if (!isModalOpen && !isCsvModalOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setIsModalOpen(false)
      setIsCsvModalOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isModalOpen, isCsvModalOpen])

  const openAddModal = () => {
    setEditingItem(null)
    setFormCode(`JW-${Math.floor(100 + Math.random() * 900)}`)
    setFormName('')
    setFormSetGroup('')
    setFormPiecesCount(1)
    setFormDailyRentPrice(10000)
    setFormPurchasePrice(100000)
    setFormStatus('available')
    setFormNotes('')
    setFormPhotoUrl('')
    setIsModalOpen(true)
  }

  const openEditModal = (item: Item | ItemStaffView) => {
    setEditingItem(item)
    setFormCode(item.code)
    setFormName(item.name)
    setFormSetGroup(item.set_group || '')
    setFormPiecesCount(item.pieces_count)
    setFormDailyRentPrice(item.daily_rent_price)
    setFormPurchasePrice('purchase_price' in item ? (item as Item).purchase_price : 0)
    setFormStatus(item.status)
    setFormNotes(item.notes || '')
    setFormPhotoUrl(item.photo_url || '')
    setIsModalOpen(true)
  }

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formCode || !formName) return

    const payload: Omit<Item, 'id' | 'created_at' | 'deleted_at'> = {
      code: formCode.trim().toUpperCase(),
      name: formName.trim(),
      set_group: formSetGroup.trim() || null,
      pieces_count: Math.max(1, Number(formPiecesCount)),
      late_fee_per_day: 0, // Strictly 0 in Phase 5.7+
      status: formStatus,
      photo_url: formPhotoUrl.trim() || null,
      notes: formNotes.trim() || null,
      daily_rent_price: Number(formDailyRentPrice),
      purchase_price: Number(formPurchasePrice),
    }

    try {
      if (editingItem) {
        await itemsDal.updateItem(editingItem.id, payload, 'owner')
      } else {
        await itemsDal.createItem({
          ...payload,
          daily_rent_price: Number(formDailyRentPrice),
          purchase_price: Number(formPurchasePrice),
        })
      }
      setIsModalOpen(false)
      await loadItems()
    } catch (err: unknown) {
      showError(`အမှားဖြစ်ပေါ်ပါသည်: ${getErrorMessage(err)}`)
    }
  }

  const handleDuplicate = async (id: string) => {
    await itemsDal.duplicateItem(id)
    await loadItems()
  }

  const handleDelete = async (id: string) => {
    const confirmed = await confirmAction({
      title: 'ပစ္စည်း ဖျက်ရန် အတည်ပြုပါ',
      message: 'ဤပစ္စည်းကို စာရင်းမှ ဖျက်ပစ်ရန် သေချာပါသလား?',
      confirmLabel: 'ဖျက်မည်',
      variant: 'danger',
    })
    if (confirmed) {
      await itemsDal.softDeleteItem(id)
      await loadItems()
    }
  }

  const handleRestore = async (id: string) => {
    const confirmed = await confirmAction({
      title: 'ပစ္စည်း ပြန်ထည့်ရန် အတည်ပြုပါ',
      message: 'ဤပစ္စည်းကို စာရင်းထဲသို့ ပြန်လည်ထည့်သွင်းရန် သေချာပါသလား?',
      confirmLabel: 'ပြန်ထည့်မည်',
      variant: 'primary',
    })
    if (confirmed) {
      await itemsDal.restoreItem(id)
      await loadItems()
    }
  }

  const handleCsvImport = async () => {
    if (!csvText.trim()) return
    try {
      const { default: Papa } = await import('papaparse')
      const parsed = Papa.parse<Record<string, string | undefined>>(csvText.trim(), {
        header: true,
        skipEmptyLines: true,
      })
      const rows = parsed.data

      const itemsToImport = rows.map((r, i) => ({
        code: r.code || `CSV-${i + 1}`,
        name: r.name || 'အမည်မဖော်ပြထားသော ရတနာ',
        set_group: r.set_group || null,
        pieces_count: Math.max(1, parseInt(r.pieces_count ?? '', 10) || 1),
        daily_rent_price: parseFloat(r.daily_rent_price ?? '') || 10000,
        late_fee_per_day: 0, // Strictly 0
        purchase_price: parseFloat(r.purchase_price ?? '') || 0,
        status: (r.status as ItemStatus) || 'available',
        notes: r.notes || null,
        photo_url: r.photo_url || null,
      }))

      await itemsDal.importCsv(itemsToImport)
      setIsCsvModalOpen(false)
      setCsvText('')
      await loadItems()
    } catch (err: unknown) {
      showError(
        `CSV တင်သွင်းရာတွင် အမှားဖြစ်ပေါ်ပါသည် (Offline ဖြစ်နေပါက အင်တာနက်ချိတ်ပြီး ပြန်လည်စမ်းသပ်ပါ): ${getErrorMessage(err)}`
      )
    }
  }

  // Filter items
  const filteredItems = items.filter((item) => {
    const matchesSearch =
      item.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.name.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesStatus =
      selectedStatus === 'all' || item.status === selectedStatus
    return matchesSearch && matchesStatus
  })

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, selectedStatus])

  const totalPages = Math.ceil(filteredItems.length / pageSize) || 1
  const paginatedItems = filteredItems.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  )

  const isEditingDamaged = editingItem?.status === 'damaged'

  return (
    <div className="space-y-4 pb-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-stone-900 font-myanmar">
            {mm.items.title}
          </h2>
          <p className="text-xs text-stone-500 font-myanmar">
            စုစုပေါင်း: {formatNumber(items.length)} မျိုး {showDeleted && '(ဖျက်ထားသော စာရင်းများ)'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/items/analytics"
            className="px-2.5 py-1.5 border border-amber-900/40 rounded-xl text-xs font-bold bg-stone-900 text-amber-300 hover:bg-stone-800 flex items-center space-x-1.5 active:scale-95 transition shadow-sm font-myanmar"
            title="ရတနာ စာရင်းအင်းနှင့် စျေးနှုန်းသုံးသပ်ချက်"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">စျေးနှုန်းနှင့် စာရင်းအင်း</span>
          </Link>
          <button
            type="button"
            onClick={() => setShowDeleted(!showDeleted)}
            className={`px-2.5 py-1.5 border rounded-xl text-xs font-semibold flex items-center space-x-1 active:scale-95 transition ${
              showDeleted
                ? 'bg-amber-100 border-amber-400 text-amber-900'
                : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-50'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="font-myanmar hidden sm:inline">
              {showDeleted ? 'ပုံမှန်စာရင်း' : 'ဖျက်ထားသည်များ'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setIsStickerModalOpen(true)}
            aria-label="ကုဒ်တံဆိပ် Print ထုတ်မည်"
            className="px-2.5 py-1.5 border border-stone-300 rounded-xl text-xs font-semibold bg-white text-stone-700 hover:bg-stone-50 flex items-center space-x-1 active:scale-95 transition"
            title="ကုဒ်တံဆိပ် Print ထုတ်မည် (Code Stickers)"
          >
            <Tag className="w-3.5 h-3.5 text-amber-700" />
            <span className="font-myanmar hidden sm:inline">ကုဒ်တံဆိပ်</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const csv = generateItemsCsv(filteredItems)
              downloadCsvFile(csv, `HtweHtwe_Items_${new Date().toISOString().slice(0, 10)}.csv`)
            }}
            aria-label="ပစ္စည်းစာရင်း CSV ထုတ်မည်"
            className="px-2.5 py-1.5 border border-stone-300 rounded-xl text-xs font-semibold bg-white text-stone-700 hover:bg-stone-50 flex items-center space-x-1 active:scale-95 transition"
            title="ပစ္စည်းစာရင်း CSV ထုတ်မည်"
          >
            <Download className="w-3.5 h-3.5 text-stone-600" />
            <span className="font-myanmar hidden sm:inline">CSV ထုတ်မည်</span>
          </button>
          <button
            type="button"
            onClick={() => setIsCsvModalOpen(true)}
            className="px-2.5 py-1.5 border border-stone-300 rounded-xl text-xs font-semibold bg-white text-stone-700 hover:bg-stone-50 flex items-center space-x-1 active:scale-95 transition"
            title="CSV Import"
          >
            <Upload className="w-3.5 h-3.5 text-stone-600" />
            <span className="font-myanmar hidden sm:inline">CSV မှသွင်းမည်</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1 shadow active:scale-95 transition"
          >
            <Plus className="w-4 h-4" />
            <span className="font-myanmar">ပစ္စည်းအသစ်</span>
          </button>
        </div>
      </div>

      {/* Search & Status Filter Bar */}
      <div className="bg-white p-3 rounded-xl border border-stone-200 shadow-sm space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
          <input
            type="text"
            placeholder="ပစ္စည်းကုဒ် သို့မဟုတ် အမည်ဖြင့် ရှာပါ..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500 font-myanmar"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex space-x-1 overflow-x-auto pb-1 text-xs">
          {[
            { id: 'all', label: 'အားလုံး' },
            { id: 'available', label: 'ငှားရန်ရနိုင်သော' },
            { id: 'in_shop', label: mm.itemStatus.in_shop },
            { id: 'rented', label: mm.itemStatus.rented },
            { id: 'damaged', label: 'ပျက်စီးစာရင်း' },
            { id: 'cleaning', label: mm.itemStatus.cleaning },
            { id: 'repair', label: mm.itemStatus.repair },
          ].map((pill) => (
            <button
              type="button"
              key={pill.id}
              onClick={() => setSelectedStatus(pill.id)}
              className={`px-3 py-1 rounded-full whitespace-nowrap text-xs font-medium font-myanmar transition ${
                selectedStatus === pill.id
                  ? 'bg-amber-700 text-white shadow-sm'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Item List */}
      <div className="grid grid-cols-1 gap-3 min-w-0">
        {paginatedItems.map((item) => {
          const isOwner = userRole === 'owner'
          const hasPurchasePrice = 'purchase_price' in item
          const isItemDamaged = item.status === 'damaged'
          const isDeleted = Boolean(item.deleted_at)

          return (
            <div
              key={item.id}
              className={`min-w-0 bg-white border rounded-xl p-3 shadow-sm flex flex-col justify-between space-y-2 ${
                isDeleted
                  ? 'border-dashed border-stone-300 bg-stone-50/70 opacity-80'
                  : isItemDamaged
                  ? 'border-red-300 bg-red-50/20'
                  : 'border-stone-200'
              }`}
            >
              <div className="flex space-x-3 min-w-0">
                {/* Photo Thumbnail */}
                <div className="w-20 h-20 rounded-lg overflow-hidden bg-stone-100 shrink-0 border border-stone-200 flex items-center justify-center">
                  {item.photo_url ? (
                    <Image
                      src={item.photo_url}
                      alt={item.name}
                      width={80}
                      height={80}
                      unoptimized
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Gem className="w-8 h-8 text-amber-500" />
                  )}
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1">
                      <span className="inline-block text-xs font-bold text-amber-900 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 font-sans max-w-full truncate">
                        {item.code}
                      </span>
                      <h3 className="text-sm font-bold text-stone-900 font-myanmar truncate mt-1">
                        {item.name}
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                      {isDeleted && (
                        <span className="text-[10px] bg-stone-200 text-stone-700 px-1.5 py-0.5 rounded font-myanmar font-semibold">
                          ဖျက်ထားသည်
                        </span>
                      )}
                      <ItemStatusBadge status={item.status} />
                    </div>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-600 font-myanmar min-w-0">
                    <span className="bg-stone-100 px-1.5 py-0.5 rounded shrink-0">
                      အရေအတွက်: {formatNumber(item.pieces_count)} ခု
                    </span>
                    {item.set_group && (
                      <span className="text-stone-400 truncate max-w-full">
                        • {item.set_group}
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    <div>
                      <span className="text-stone-400 font-myanmar">ငှားရမ်းခ: </span>
                      <span className="font-bold text-amber-800">
                        {formatCurrency(item.daily_rent_price)}/ရက်
                      </span>
                    </div>

                    {isOwner && hasPurchasePrice && (
                      <div className="text-stone-500">
                        <span className="font-myanmar text-stone-400">မူရင်းဝယ်ဈေး: </span>
                        <span className="font-semibold text-stone-700">
                          {formatCurrency((item as Item).purchase_price)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2 text-xs min-w-0">
                <span className="text-[11px] text-stone-400 font-myanmar min-w-0">
                  {isItemDamaged ? '⚠️ ပျက်စီးပစ္စည်း (Permanent Damaged)' : 'ဒဏ်ကြေး ကောက်ခံခြင်းမရှိပါ'}
                </span>

                <div className="flex items-center space-x-1.5 shrink-0">
                  {!isDeleted ? (
                    <>
                      <button
                        type="button"
                        aria-label={mm.actions.duplicate}
                        onClick={() => handleDuplicate(item.id)}
                        className="p-1.5 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 text-xs flex items-center space-x-1 active:scale-95 transition"
                        title={mm.actions.duplicate}
                      >
                        <Copy className="w-3.5 h-3.5 text-amber-700" />
                        <span className="font-myanmar hidden sm:inline">ပုံတူပွား</span>
                      </button>

                      <button
                        type="button"
                        aria-label={mm.actions.edit}
                        onClick={() => openEditModal(item)}
                        className="p-1.5 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 text-xs flex items-center space-x-1 active:scale-95 transition"
                        title={mm.actions.edit}
                      >
                        <Edit2 className="w-3.5 h-3.5 text-blue-600" />
                        <span className="font-myanmar hidden sm:inline">ပြင်မည်</span>
                      </button>

                      <button
                        type="button"
                        aria-label={mm.actions.delete}
                        onClick={() => handleDelete(item.id)}
                        className="p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs active:scale-95 transition"
                        title={mm.actions.delete}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleRestore(item.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs flex items-center space-x-1 active:scale-95 transition font-myanmar font-semibold"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-emerald-700" />
                      <span>ပြန်လည်ထည့်သွင်းမည်</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between bg-white px-4 py-3 rounded-2xl border border-stone-200 shadow-sm text-xs font-myanmar">
          <span className="text-stone-500">
            စာမျက်နှာ {formatNumber(currentPage)} / {formatNumber(totalPages)} (စုစုပေါင်း {formatNumber(filteredItems.length)} ခု)
          </span>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-3 py-1.5 rounded-xl border border-stone-200 text-stone-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-stone-50 font-myanmar font-medium"
            >
              နောက်သို့
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-3 py-1.5 rounded-xl border border-stone-200 text-stone-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-stone-50 font-myanmar font-medium"
            >
              ရှေ့သို့
            </button>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingItem ? 'ပစ္စည်းအချက်အလက် ပြင်ဆင်မည်' : 'ပစ္စည်းအသစ် ထည့်သွင်းမည်'}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="text-base font-bold text-stone-900 font-myanmar">
                {editingItem ? 'ပစ္စည်းအချက်အလက် ပြင်ဆင်မည်' : 'ပစ္စည်းအသစ် ထည့်သွင်းမည်'}
              </h3>
              <button
                type="button"
                aria-label="ပိတ်ရန်"
                onClick={() => setIsModalOpen(false)}
              >
                <X className="w-5 h-5 text-stone-500" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-stone-700 font-myanmar">
                  {mm.items.itemCode} *
                </label>
                <input
                  type="text"
                  required
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value)}
                  className="w-full mt-1 p-2 border rounded-lg uppercase font-sans font-bold"
                  placeholder="ဥပမာ- NK-001"
                />
              </div>

              <div>
                <label className="font-semibold text-stone-700 font-myanmar">
                  {mm.items.itemName} *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full mt-1 p-2 border rounded-lg font-myanmar"
                  placeholder="ပစ္စည်းအမည် ရိုက်ထည့်ပါ"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-stone-700 font-myanmar">
                    {mm.items.setGroup}
                  </label>
                  <input
                    type="text"
                    value={formSetGroup}
                    onChange={(e) => setFormSetGroup(e.target.value)}
                    className="w-full mt-1 p-2 border rounded-lg font-myanmar"
                    placeholder="ဥပမာ- မင်္ဂလာဆောင်ဝတ်စုံ"
                  />
                </div>

                <div>
                  <label className="font-semibold text-stone-700 font-myanmar">
                    {mm.items.piecesCount} *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formPiecesCount}
                    onChange={(e) => setFormPiecesCount(parseInt(e.target.value, 10) || 1)}
                    className="w-full mt-1 p-2 border rounded-lg font-sans font-bold"
                  />
                </div>
              </div>

              {/* Status Selector & Permanent Damaged Rule */}
              <div>
                <label className="font-semibold text-stone-700 font-myanmar block">
                  အခြေအနေ (Status) *
                </label>
                <select
                  disabled={isEditingDamaged}
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as ItemStatus)}
                  className={`w-full mt-1 p-2 border rounded-lg font-myanmar text-xs font-semibold ${
                    isEditingDamaged ? 'bg-stone-100 text-stone-500 cursor-not-allowed' : 'bg-white'
                  }`}
                >
                  <option value="available">ငှားရန်ရနိုင်သော (Available)</option>
                  <option value="in_shop">{mm.itemStatus.in_shop}</option>
                  <option value="rented">{mm.itemStatus.rented}</option>
                  <option value="damaged">ပျက်စီးစာရင်း (Damaged)</option>
                  <option value="cleaning">{mm.itemStatus.cleaning}</option>
                  <option value="repair">{mm.itemStatus.repair}</option>
                </select>
                {isEditingDamaged && (
                  <p className="text-[11px] text-red-600 font-myanmar mt-1 flex items-center space-x-1">
                    <AlertTriangle className="w-3.5 h-3.5 inline text-red-500 shrink-0" />
                    <span>ဤပစ္စည်းသည် ပျက်စီးစာရင်းသွင်းထားပြီးဖြစ်၍ အခြားအခြေအနေသို့ ပြန်လည်ပြောင်းလဲ၍ မရပါ (Permanent Damaged)။</span>
                  </p>
                )}
              </div>

              {/* Price fields */}
              <div>
                <label className="font-semibold text-stone-700 font-myanmar">
                  {mm.items.dailyRentPrice} (ကျပ်) *
                </label>
                <input
                  type="number"
                  min="0"
                  step="500"
                  required
                  value={formDailyRentPrice}
                  onChange={(e) => setFormDailyRentPrice(parseFloat(e.target.value) || 0)}
                  className="w-full mt-1 p-2 border rounded-lg font-sans font-bold text-amber-800 bg-white"
                />
              </div>

              <div>
                <label className="font-semibold text-stone-700 font-myanmar block">
                  {mm.items.purchasePrice} (ကျပ်)
                </label>
                <input
                  type="number"
                  min="0"
                  value={formPurchasePrice}
                  onChange={(e) => setFormPurchasePrice(parseFloat(e.target.value) || 0)}
                  className="w-full mt-1 p-2 border rounded-lg font-sans"
                />
              </div>

              <div>
                <label className="font-semibold text-stone-700 font-myanmar block mb-1">
                  {mm.items.photo}
                </label>
                <div className="p-2.5 rounded-xl border border-stone-200 bg-stone-50">
                  <PhotoUploadInput
                    value={formPhotoUrl}
                    onChange={setFormPhotoUrl}
                    bucket="item-photos"
                    prefix={formCode.trim() || 'item'}
                    placeholder="https://..."
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-stone-700 font-myanmar">
                  {mm.items.notes}
                </label>
                <textarea
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full mt-1 p-2 border rounded-lg font-myanmar"
                  rows={2}
                />
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-2 border rounded-xl font-myanmar hover:bg-stone-50"
                >
                  {mm.actions.cancel}
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl font-myanmar shadow"
                >
                  {mm.actions.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {isCsvModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={mm.actions.importCsv}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="text-base font-bold text-stone-900 font-myanmar">
                {mm.actions.importCsv}
              </h3>
              <button
                type="button"
                aria-label="ပိတ်ရန်"
                onClick={() => setIsCsvModalOpen(false)}
              >
                <X className="w-5 h-5 text-stone-500" />
              </button>
            </div>

            <p className="text-xs text-stone-600 font-myanmar">
              {mm.items.csvInstructions}
            </p>

            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="code,name,pieces_count,daily_rent_price&#10;NK-005,စိန်လည်ဆွဲ,1,20000"
              className="w-full p-2 border rounded-xl font-mono text-xs focus:ring-2 focus:ring-amber-500"
            />

            <div className="flex space-x-2 pt-2 text-xs">
              <button
                type="button"
                onClick={() => setIsCsvModalOpen(false)}
                className="flex-1 py-2 border rounded-xl font-myanmar hover:bg-stone-50"
              >
                {mm.actions.cancel}
              </button>
              <button
                type="button"
                onClick={handleCsvImport}
                className="flex-1 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl font-myanmar shadow"
              >
                တင်သွင်းမည်
              </button>
            </div>
          </div>
        </div>
      )}

      <ItemStickerSheetModal
        isOpen={isStickerModalOpen}
        onClose={() => setIsStickerModalOpen(false)}
        items={filteredItems}
      />
    </div>
  )
}
