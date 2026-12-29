'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Image from 'next/image'
import { useApp } from '@/context/AppContext'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import { PhotoUploadInput } from '@/components/PhotoUploadInput'
import { downloadCsvFile, generateSetsCsv } from '@/lib/utils/csv'
import { getErrorMessage } from '@/lib/utils/error'
import { mm } from '@/lib/i18n/mm'
import { setsDal } from '@/lib/dal/sets'
import { itemsDal } from '@/lib/dal/items'
import { Set, Item } from '@/types/database'
import {
  Sparkles,
  Plus,
  Search,
  Gem,
  Trash2,
  RotateCcw,
  Edit2,
  X,
  Package,
  Layers,
  Check,
  Download,
} from 'lucide-react'

export default function SetsPage() {
  const { formatCurrency, formatNumber } = useApp()
  const { showError, confirmAction } = useFeedback()
  const [sets, setSets] = useState<Set[]>([])
  const [allItems, setAllItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [showDeleted, setShowDeleted] = useState(false)

  // Modal States
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingSet, setEditingSet] = useState<Set | null>(null)
  const [formCode, setFormCode] = useState('')
  const [formName, setFormName] = useState('')
  const [formPhotoUrl, setFormPhotoUrl] = useState('')
  const [formPricingMethod, setFormPricingMethod] = useState<'fixed' | 'sum_of_items'>('fixed')
  const [formFixedPrice, setFormFixedPrice] = useState<number>(35000)
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [setsData, itemsData] = await Promise.all([
        setsDal.getSets(showDeleted),
        itemsDal.getItems('owner', false),
      ])
      setSets(setsData)
      setAllItems(itemsData)
    } catch (err: unknown) {
      console.error('Failed to load sets data:', err)
    } finally {
      setLoading(false)
    }
  }, [showDeleted])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    if (!isModalOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsModalOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isModalOpen])

  const openAddModal = () => {
    setEditingSet(null)
    setFormCode(`SET-${Math.floor(100 + Math.random() * 900)}`)
    setFormName('')
    setFormPhotoUrl('')
    setFormPricingMethod('fixed')
    setFormFixedPrice(35000)
    setSelectedItemIds([])
    setIsModalOpen(true)
  }

  const openEditModal = (set: Set) => {
    setEditingSet(set)
    setFormCode(set.code)
    setFormName(set.name)
    setFormPhotoUrl(set.photo_url || '')
    setFormPricingMethod(set.pricing_method || 'fixed')
    setFormFixedPrice(Number(set.fixed_price) || 0)
    setSelectedItemIds((set.items || []).map((i) => i.id))
    setIsModalOpen(true)
  }

  const handleToggleItem = (itemId: string) => {
    setSelectedItemIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    )
  }

  const handleSaveSet = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formCode || !formName) return
    setIsSubmitting(true)

    try {
      if (editingSet) {
        await setsDal.updateSet(editingSet.id, {
          code: formCode.trim().toUpperCase(),
          name: formName.trim(),
          photo_url: formPhotoUrl.trim() || null,
          pricing_method: formPricingMethod,
          fixed_price: Number(formFixedPrice) || 0,
        })

        // Sync items: add new ones, remove unselected
        const currentIds = (editingSet.items || []).map((i) => i.id)
        const toAdd = selectedItemIds.filter((id) => !currentIds.includes(id))
        const toRemove = currentIds.filter((id) => !selectedItemIds.includes(id))

        await Promise.all([
          ...toAdd.map((id) => setsDal.addItemToSet(editingSet.id, id)),
          ...toRemove.map((id) => setsDal.removeItemFromSet(editingSet.id, id)),
        ])
      } else {
        await setsDal.createSet({
          code: formCode.trim().toUpperCase(),
          name: formName.trim(),
          photo_url: formPhotoUrl.trim() || null,
          pricing_method: formPricingMethod,
          fixed_price: Number(formFixedPrice) || 0,
          item_ids: selectedItemIds,
        })
      }

      setIsModalOpen(false)
      await loadData()
    } catch (err: unknown) {
      showError(`အမှားဖြစ်ပေါ်ပါသည်: ${getErrorMessage(err)}`)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSoftDelete = async (id: string) => {
    const confirmed = await confirmAction({
      title: 'အတွဲလိုက်အစုံ ဖျက်ရန် အတည်ပြုပါ',
      message: 'ဤအတွဲလိုက်အစုံကို စာရင်းမှ ဖျက်ပစ်ရန် သေချာပါသလား?',
      confirmLabel: 'ဖျက်မည်',
      variant: 'danger',
    })
    if (confirmed) {
      try {
        await setsDal.softDeleteSet(id)
        await loadData()
      } catch (err: unknown) {
        showError(`အမှားဖြစ်ပေါ်ပါသည်: ${getErrorMessage(err)}`)
      }
    }
  }

  const handleRestore = async (id: string) => {
    try {
      await setsDal.restoreSet(id)
      await loadData()
    } catch (err: unknown) {
      showError(`အမှားဖြစ်ပေါ်ပါသည်: ${getErrorMessage(err)}`)
    }
  }

  const filteredSets = sets.filter((s) => {
    const q = searchQuery.toLowerCase().trim()
    if (!q) return true
    return (
      s.code.toLowerCase().includes(q) ||
      s.name.toLowerCase().includes(q) ||
      (s.items || []).some((i) => i.name.toLowerCase().includes(q) || i.code.toLowerCase().includes(q))
    )
  })

  // Items available for sets (filter out damaged items)
  const availableItemsForSets = allItems.filter((i) => i.status !== 'damaged')

  return (
    <div className="space-y-6 pb-12">
      {/* Header & Action */}
      <div className="bg-gradient-to-r from-stone-900 via-stone-800 to-amber-950 rounded-2xl p-5 text-white shadow-lg border border-amber-900/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-wider text-amber-300 font-semibold font-myanmar flex items-center space-x-1">
            <Layers className="w-4 h-4 text-amber-400" />
            <span>လက်ဝတ်ရတနာ အတွဲလိုက် အစုံများ</span>
          </span>
          <h2 className="text-2xl font-bold font-myanmar mt-1 text-white">
            Jewelry Sets Management
          </h2>
          <p className="text-xs text-stone-300 font-myanmar mt-0.5">
            သတို့သမီးဝတ်စုံပြည့်၊ ဧည့်ခံပွဲသုံး ရတနာအစုံလိုက် စီမံခန့်ခွဲမှု
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const csv = generateSetsCsv(filteredSets)
              downloadCsvFile(csv, `HtweHtwe_Sets_${new Date().toISOString().slice(0, 10)}.csv`)
            }}
            aria-label="အတွဲစာရင်း CSV ထုတ်မည်"
            className="bg-stone-900 hover:bg-stone-800 text-amber-300 border border-amber-700/60 font-bold px-3.5 py-2.5 rounded-xl text-xs flex items-center space-x-1.5 shadow-md active:scale-95 transition"
          >
            <Download className="w-4 h-4" />
            <span className="font-myanmar">CSV ထုတ်မည်</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-stone-950 font-bold px-4 py-2.5 rounded-xl text-xs flex items-center space-x-1.5 shadow-md active:scale-95 transition"
          >
            <Plus className="w-4 h-4 text-stone-950 stroke-[3]" />
            <span className="font-myanmar font-extrabold">အတွဲအသစ်ထည့်မည်</span>
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-stone-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="အတွဲအမည် သို့မဟုတ် ကုဒ်ဖြင့် ရှာဖွေပါ..."
            className="w-full pl-9 pr-4 py-2 bg-white border border-stone-200 rounded-xl text-xs font-myanmar focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-sm"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowDeleted(!showDeleted)}
          className={`px-3 py-1.5 rounded-xl text-xs font-myanmar font-semibold border transition ${
            showDeleted
              ? 'bg-amber-100 text-amber-900 border-amber-300'
              : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
          }`}
        >
          {showDeleted ? 'ဖျက်ထားသော အတွဲများ ဖျောက်မည်' : 'ဖျက်ထားသော အတွဲများ ပြမည်'}
        </button>
      </div>

      {/* Sets Grid */}
      {loading ? (
        <div className="p-12 text-center text-xs text-stone-500 font-myanmar">
          အတွဲလိုက် စာရင်းများကို ရယူနေပါသည်...
        </div>
      ) : filteredSets.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 border border-stone-200 text-center space-y-2 shadow-sm">
          <Layers className="w-8 h-8 text-amber-500 mx-auto opacity-70" />
          <h4 className="text-sm font-bold text-stone-800 font-myanmar">အတွဲလိုက်အစုံ မရှိသေးပါ</h4>
          <p className="text-xs text-stone-500 font-myanmar">
            သတို့သမီးနှင့် ပွဲတက်ဝတ်စုံများအတွက် ရတနာအစုံလိုက် သတ်မှတ်ထည့်သွင်းနိုင်ပါသည်။
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredSets.map((set) => {
            const isDeleted = Boolean(set.deleted_at)
            const itemsInSet = set.items || []
            const calculatedSumPrice = itemsInSet.reduce((sum, item) => sum + Number(item.daily_rent_price || 0), 0)
            const effectiveRentPrice = set.pricing_method === 'fixed' ? Number(set.fixed_price) : calculatedSumPrice

            return (
              <div
                key={set.id}
                className={`bg-white rounded-2xl border p-4 shadow-sm flex flex-col justify-between space-y-3 transition ${
                  isDeleted ? 'border-dashed border-stone-300 bg-stone-50/70 opacity-75' : 'border-amber-200/80 hover:shadow-md'
                }`}
              >
                <div className="space-y-3">
                  {/* Top Bar: Code, Name, Status, Actions */}
                  <div className="flex items-start justify-between">
                    <div className="flex items-start space-x-3">
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-stone-100 shrink-0 border border-amber-200/60 flex items-center justify-center">
                        {set.photo_url ? (
                          <Image src={set.photo_url} alt={set.name} width={56} height={56} unoptimized className="w-full h-full object-cover" />
                        ) : (
                          <Gem className="w-7 h-7 text-amber-600" />
                        )}
                      </div>
                      <div>
                        <span className="text-[11px] font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded border border-amber-300 font-sans">
                          {set.code}
                        </span>
                        <h3 className="text-base font-bold text-stone-900 font-myanmar mt-1">
                          {set.name}
                        </h3>
                        <p className="text-xs text-amber-800 font-bold font-sans mt-0.5">
                          {formatCurrency(effectiveRentPrice)}/ရက်{' '}
                          <span className="text-[10px] text-stone-500 font-myanmar font-normal">
                            ({set.pricing_method === 'fixed' ? 'ပုံသေနှုန်း' : 'ပစ္စည်းပေါင်းနှုန်း'})
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-1">
                      {!isDeleted ? (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(set)}
                            className="p-1.5 text-stone-500 hover:text-amber-800 hover:bg-stone-100 rounded-lg transition"
                            title="ပြင်ဆင်မည်"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSoftDelete(set.id)}
                            className="p-1.5 text-stone-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition"
                            title="ဖျက်ပစ်မည်"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRestore(set.id)}
                          className="px-2.5 py-1 text-xs font-myanmar bg-stone-200 text-stone-800 rounded-lg flex items-center space-x-1 hover:bg-stone-300 transition"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>ပြန်လည်ဖော်ထုတ်မည်</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Included Items in this Set */}
                  <div className="bg-stone-50/80 rounded-xl p-3 border border-stone-200/80 space-y-2">
                    <div className="flex justify-between items-center text-xs text-stone-600 font-myanmar">
                      <span className="font-semibold flex items-center space-x-1">
                        <Package className="w-3.5 h-3.5 text-amber-700" />
                        <span>အတွဲတွင်း ပစ္စည်းများ ({formatNumber(itemsInSet.length)} မျိုး)</span>
                      </span>
                    </div>

                    {itemsInSet.length === 0 ? (
                      <p className="text-[11px] text-stone-400 font-myanmar italic">
                        ပစ္စည်းများ ထည့်သွင်းထားခြင်း မရှိသေးပါ။
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {itemsInSet.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs"
                          >
                            <div className="truncate mr-2">
                              <span className="font-bold font-sans text-amber-900 mr-1.5">
                                {item.code}
                              </span>
                              <span className="font-myanmar text-stone-700 truncate">
                                {item.name}
                              </span>
                            </div>
                            <span className="text-[10px] text-stone-500 font-sans shrink-0">
                              {formatCurrency(item.daily_rent_price)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Add / Edit Set Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingSet ? 'အတွဲလိုက်အစုံ ပြင်ဆင်ခြင်း' : 'အတွဲလိုက်အစုံ အသစ်ထည့်သွင်းခြင်း'}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-amber-200">
            <div className="flex justify-between items-center pb-3 border-b border-stone-100">
              <h3 className="text-lg font-bold text-stone-900 font-myanmar flex items-center space-x-2">
                <Layers className="w-5 h-5 text-amber-600" />
                <span>{editingSet ? 'အတွဲလိုက်အစုံ ပြင်ဆင်ခြင်း' : 'အတွဲလိုက်အစုံ အသစ်ထည့်သွင်းခြင်း'}</span>
              </h3>
              <button
                type="button"
                aria-label="ပိတ်ရန်"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSet} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-stone-700 font-myanmar block">
                    အတွဲကုဒ် (Set Code) *
                  </label>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    className="w-full mt-1 p-2 border rounded-xl font-sans font-bold uppercase focus:ring-2 focus:ring-amber-500 outline-none"
                  />
                </div>

                <div>
                  <label className="font-semibold text-stone-700 font-myanmar block">
                    အတွဲအမည် (Set Name) *
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="ဥပမာ- သတို့သမီး ဝတ်စုံပြည့် ရတနာ"
                    className="w-full mt-1 p-2 border rounded-xl font-myanmar focus:ring-2 focus:ring-amber-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-stone-700 font-myanmar block">
                    ဈေးနှုန်းသတ်မှတ်ပုံ (Pricing Method)
                  </label>
                  <select
                    value={formPricingMethod}
                    onChange={(e) =>
                      setFormPricingMethod(e.target.value as 'fixed' | 'sum_of_items')
                    }
                    className="w-full mt-1 p-2 border rounded-xl bg-white font-myanmar focus:ring-2 focus:ring-amber-500 outline-none"
                  >
                    <option value="fixed">ပုံသေငှားရမ်းခနှုန်း (Fixed Price)</option>
                    <option value="sum_of_items">အတွဲတွင်း ပစ္စည်းပေါင်းနှုန်း (Sum of Items)</option>
                  </select>
                </div>

                {formPricingMethod === 'fixed' && (
                  <div>
                    <label className="font-semibold text-stone-700 font-myanmar block">
                      ပုံသေငှားရမ်းခ (ကျပ်/ရက်) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="500"
                      required
                      value={formFixedPrice}
                      onChange={(e) => setFormFixedPrice(parseFloat(e.target.value) || 0)}
                      className="w-full mt-1 p-2 border rounded-xl font-sans font-bold text-amber-900 focus:ring-2 focus:ring-amber-500 outline-none"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="font-semibold text-stone-700 font-myanmar block mb-1">
                  ဓာတ်ပုံ
                </label>
                <div className="p-2.5 rounded-xl border border-stone-200 bg-stone-50">
                  <PhotoUploadInput
                    value={formPhotoUrl}
                    onChange={setFormPhotoUrl}
                    bucket="item-photos"
                    prefix={formCode.trim() || 'set'}
                    placeholder="https://..."
                  />
                </div>
              </div>

              {/* Items Picker */}
              <div className="space-y-2 pt-2">
                <div className="flex justify-between items-center">
                  <label className="font-semibold text-stone-800 font-myanmar block">
                    အတွဲတွင်း ထည့်သွင်းမည့် ပစ္စည်းများ ရွေးချယ်ပါ
                  </label>
                  <span className="text-[11px] text-amber-800 font-bold font-myanmar">
                    ရွေးချယ်ထားသော ပစ္စည်း: {formatNumber(selectedItemIds.length)} ခု
                  </span>
                </div>

                <div className="max-h-48 overflow-y-auto border border-stone-200 rounded-xl p-2 space-y-1 bg-stone-50/50">
                  {availableItemsForSets.map((item) => {
                    const isSelected = selectedItemIds.includes(item.id)
                    return (
                      <div
                        key={item.id}
                        onClick={() => handleToggleItem(item.id)}
                        className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition border text-xs ${
                          isSelected
                            ? 'bg-amber-100/70 border-amber-300 text-amber-950 font-semibold'
                            : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-100'
                        }`}
                      >
                        <div className="flex items-center space-x-2 truncate mr-2">
                          <div
                            className={`w-4 h-4 rounded flex items-center justify-center border ${
                              isSelected ? 'bg-amber-600 border-amber-700 text-white' : 'border-stone-300 bg-white'
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                          <span className="font-sans font-bold text-amber-900">{item.code}</span>
                          <span className="font-myanmar truncate">{item.name}</span>
                        </div>
                        <span className="text-[10px] text-stone-500 font-sans shrink-0">
                          {formatCurrency(item.daily_rent_price)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="flex space-x-3 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-2.5 border border-stone-300 rounded-xl font-myanmar hover:bg-stone-50 font-medium transition"
                >
                  {mm.actions.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl font-myanmar shadow-md active:scale-95 transition disabled:opacity-50"
                >
                  {isSubmitting ? 'သိမ်းဆည်းနေပါသည်...' : mm.actions.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
