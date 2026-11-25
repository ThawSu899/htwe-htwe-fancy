'use client'

import React, { useEffect, useState } from 'react'
import { useApp } from '@/context/AppContext'
import { mm } from '@/lib/i18n/mm'
import { itemsDal } from '@/lib/dal/items'
import { Item, ItemStaffView, ItemStatus } from '@/types/database'
import { ItemStatusBadge } from '@/components/ConditionBadge'
import Papa from 'papaparse'
import {
  Search,
  Plus,
  Copy,
  Upload,
  Filter,
  Gem,
  Lock,
  Edit2,
  Trash2,
  Check,
  X,
} from 'lucide-react'

export default function ItemsPage() {
  const { formatCurrency, formatNumber, userRole } = useApp()
  const [items, setItems] = useState<(Item | ItemStaffView)[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedStatus, setSelectedStatus] = useState<string>('all')
  const [loading, setLoading] = useState(true)

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<Item | ItemStaffView | null>(null)
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false)
  const [csvText, setCsvText] = useState('')

  // Form fields
  const [formCode, setFormCode] = useState('')
  const [formName, setFormName] = useState('')
  const [formSetGroup, setFormSetGroup] = useState('')
  const [formPiecesCount, setFormPiecesCount] = useState(1)
  const [formDailyRentPrice, setFormDailyRentPrice] = useState(10000)
  const [formLateFeePerDay, setFormLateFeePerDay] = useState(3000)
  const [formPurchasePrice, setFormPurchasePrice] = useState(100000)
  const [formStatus, setFormStatus] = useState<ItemStatus>('in_shop')
  const [formNotes, setFormNotes] = useState('')
  const [formPhotoUrl, setFormPhotoUrl] = useState('')

  const loadItems = async () => {
    setLoading(true)
    try {
      const data = await itemsDal.getItems(userRole)
      setItems(data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadItems()
  }, [userRole])

  const openAddModal = () => {
    setEditingItem(null)
    setFormCode(`JW-${Math.floor(100 + Math.random() * 900)}`)
    setFormName('')
    setFormSetGroup('')
    setFormPiecesCount(1)
    setFormDailyRentPrice(10000)
    setFormLateFeePerDay(3000)
    setFormPurchasePrice(100000)
    setFormStatus('in_shop')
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
    setFormLateFeePerDay(item.late_fee_per_day)
    setFormPurchasePrice('purchase_price' in item ? (item as Item).purchase_price : 0)
    setFormStatus(item.status)
    setFormNotes(item.notes || '')
    setFormPhotoUrl(item.photo_url || '')
    setIsModalOpen(true)
  }

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formCode || !formName) return

    const payload = {
      code: formCode.trim().toUpperCase(),
      name: formName.trim(),
      set_group: formSetGroup.trim() || null,
      pieces_count: Math.max(1, Number(formPiecesCount)),
      daily_rent_price: Number(formDailyRentPrice),
      late_fee_per_day: Number(formLateFeePerDay),
      purchase_price: userRole === 'owner' ? Number(formPurchasePrice) : 0,
      status: formStatus,
      photo_url: formPhotoUrl.trim() || null,
      notes: formNotes.trim() || null,
    }

    if (editingItem) {
      await itemsDal.updateItem(editingItem.id, payload)
    } else {
      await itemsDal.createItem(payload)
    }
    setIsModalOpen(false)
    await loadItems()
  }

  const handleDuplicate = async (id: string) => {
    await itemsDal.duplicateItem(id)
    await loadItems()
  }

  const handleDelete = async (id: string) => {
    if (confirm('ဤပစ္စည်းကို စာရင်းမှ ဖျက်ပစ်ရန် သေချာပါသလား?')) {
      await itemsDal.softDeleteItem(id)
      await loadItems()
    }
  }

  const handleCsvImport = async () => {
    if (!csvText.trim()) return
    const parsed = Papa.parse(csvText.trim(), { header: true, skipEmptyLines: true })
    const rows = parsed.data as any[]

    const itemsToImport = rows.map((r, i) => ({
      code: r.code || `CSV-${i + 1}`,
      name: r.name || 'အမည်မဖော်ပြထားသော ရတနာ',
      set_group: r.set_group || null,
      pieces_count: Math.max(1, parseInt(r.pieces_count, 10) || 1),
      daily_rent_price: parseFloat(r.daily_rent_price) || 10000,
      late_fee_per_day: parseFloat(r.late_fee_per_day) || 3000,
      purchase_price: parseFloat(r.purchase_price) || 0,
      status: (r.status as ItemStatus) || 'in_shop',
      notes: r.notes || null,
      photo_url: r.photo_url || null,
    }))

    await itemsDal.importCsv(itemsToImport)
    setIsCsvModalOpen(false)
    setCsvText('')
    await loadItems()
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

  return (
    <div className="space-y-4 pb-6">
      {/* Top Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-stone-900 font-myanmar">
            {mm.items.title}
          </h2>
          <p className="text-xs text-stone-500 font-myanmar">
            စုစုပေါင်း: {formatNumber(items.length)} မျိုး
          </p>
        </div>
        <div className="flex space-x-2">
          <button
            onClick={() => setIsCsvModalOpen(true)}
            className="px-2.5 py-1.5 border border-stone-300 rounded-xl text-xs font-semibold bg-white text-stone-700 hover:bg-stone-50 flex items-center space-x-1 active:scale-95 transition"
            title="CSV Import"
          >
            <Upload className="w-3.5 h-3.5 text-stone-600" />
            <span className="font-myanmar hidden sm:inline">CSV မှသွင်းမည်</span>
          </button>
          <button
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
            { id: 'in_shop', label: mm.itemStatus.in_shop },
            { id: 'rented', label: mm.itemStatus.rented },
            { id: 'cleaning', label: mm.itemStatus.cleaning },
            { id: 'repair', label: mm.itemStatus.repair },
          ].map((pill) => (
            <button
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
      <div className="grid gap-3">
        {filteredItems.map((item) => {
          const isOwner = userRole === 'owner'
          const hasPurchasePrice = 'purchase_price' in item

          return (
            <div
              key={item.id}
              className="bg-white border border-stone-200 rounded-xl p-3 shadow-sm flex flex-col justify-between space-y-2"
            >
              <div className="flex space-x-3">
                {/* Photo Thumbnail */}
                <div className="w-20 h-20 rounded-lg overflow-hidden bg-stone-100 shrink-0 border border-stone-200 flex items-center justify-center">
                  {item.photo_url ? (
                    <img
                      src={item.photo_url}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Gem className="w-8 h-8 text-amber-500" />
                  )}
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-xs font-bold text-amber-900 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 font-sans">
                        {item.code}
                      </span>
                      <h3 className="text-sm font-bold text-stone-900 font-myanmar truncate mt-1">
                        {item.name}
                      </h3>
                    </div>
                    <ItemStatusBadge status={item.status} />
                  </div>

                  <div className="mt-1 flex items-center space-x-2 text-xs text-stone-600 font-myanmar">
                    <span className="bg-stone-100 px-1.5 py-0.5 rounded">
                      အရေအတွက်: {formatNumber(item.pieces_count)} ခု
                    </span>
                    {item.set_group && (
                      <span className="text-stone-400 truncate">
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
              <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-xs">
                <span className="text-[11px] text-stone-400 font-myanmar">
                  ဒဏ်ကြေး: {formatCurrency(item.late_fee_per_day)}/ရက်
                </span>

                <div className="flex items-center space-x-1.5">
                  <button
                    onClick={() => handleDuplicate(item.id)}
                    className="p-1.5 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 text-xs flex items-center space-x-1 active:scale-95 transition"
                    title={mm.actions.duplicate}
                  >
                    <Copy className="w-3.5 h-3.5 text-amber-700" />
                    <span className="font-myanmar hidden sm:inline">ပုံတူပွား</span>
                  </button>

                  <button
                    onClick={() => openEditModal(item)}
                    className="p-1.5 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 text-xs flex items-center space-x-1 active:scale-95 transition"
                    title={mm.actions.edit}
                  >
                    <Edit2 className="w-3.5 h-3.5 text-blue-600" />
                    <span className="font-myanmar hidden sm:inline">ပြင်မည်</span>
                  </button>

                  {userRole === 'owner' && (
                    <button
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs active:scale-95 transition"
                      title={mm.actions.delete}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="text-base font-bold text-stone-900 font-myanmar">
                {editingItem ? 'ပစ္စည်းအချက်အလက် ပြင်ဆင်မည်' : 'ပစ္စည်းအသစ် ထည့်သွင်းမည်'}
              </h3>
              <button onClick={() => setIsModalOpen(false)}>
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

              <div className="grid grid-cols-2 gap-2">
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
                    className="w-full mt-1 p-2 border rounded-lg font-sans font-bold text-amber-800"
                  />
                </div>

                <div>
                  <label className="font-semibold text-stone-700 font-myanmar">
                    {mm.items.lateFeePerDay} (ကျပ်) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    required
                    value={formLateFeePerDay}
                    onChange={(e) => setFormLateFeePerDay(parseFloat(e.target.value) || 0)}
                    className="w-full mt-1 p-2 border rounded-lg font-sans font-bold text-red-800"
                  />
                </div>
              </div>

              {userRole === 'owner' ? (
                <div>
                  <label className="font-semibold text-stone-700 font-myanmar flex items-center">
                    <span>{mm.items.purchasePrice} (ကျပ်)</span>
                    <span className="ml-1 text-[10px] text-amber-600 bg-amber-100 px-1 rounded">
                      Owner Only
                    </span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formPurchasePrice}
                    onChange={(e) => setFormPurchasePrice(parseFloat(e.target.value) || 0)}
                    className="w-full mt-1 p-2 border rounded-lg font-sans"
                  />
                </div>
              ) : (
                <div className="p-2 bg-stone-100 rounded-lg text-stone-400 flex items-center space-x-1 font-myanmar">
                  <Lock className="w-3.5 h-3.5" />
                  <span>မူရင်းဝယ်ယူတန်ဖိုးကို ဆိုင်ရှင်သာ ထည့်သွင်း/ပြင်ဆင်ခွင့်ရှိသည်</span>
                </div>
              )}

              <div>
                <label className="font-semibold text-stone-700 font-myanmar">
                  {mm.items.photo} (URL)
                </label>
                <input
                  type="url"
                  value={formPhotoUrl}
                  onChange={(e) => setFormPhotoUrl(e.target.value)}
                  className="w-full mt-1 p-2 border rounded-lg"
                  placeholder="https://..."
                />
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
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="text-base font-bold text-stone-900 font-myanmar">
                {mm.actions.importCsv}
              </h3>
              <button onClick={() => setIsCsvModalOpen(false)}>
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
              placeholder="code,name,pieces_count,daily_rent_price,late_fee_per_day&#10;NK-005,စိန်လည်ဆွဲ,1,20000,5000"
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
    </div>
  )
}
