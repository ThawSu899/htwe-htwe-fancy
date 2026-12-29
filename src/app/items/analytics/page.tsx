'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useApp } from '@/context/AppContext'
import {
  inventoryIntelligenceService,
  InventoryIntelligenceReport,
  ItemIntelligence,
  CategoryPerformance,
  InventoryClassificationKey,
  INVENTORY_CLASSIFICATIONS,
  STANDARD_CATEGORIES,
  StandardJewelryCategory,
  generateInventoryIntelligenceCsv,
  generateCategoryPerformanceCsv,
} from '@/lib/inventory/inventoryIntelligenceService'
import {
  ChevronLeft,
  Gem,
  Coins,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Download,
  Filter,
  Search,
  CheckCircle2,
  HelpCircle,
  ArrowRight,
  ShieldAlert,
  Sparkles,
  Layers,
  Award,
  Crown,
  Tag,
  DollarSign,
  Percent,
  X,
  ExternalLink,
  Edit2,
  Info,
} from 'lucide-react'

export default function InventoryAnalyticsPage() {
  const { formatCurrency, formatNumber, userRole } = useApp()
  const [report, setReport] = useState<InventoryIntelligenceReport | null>(null)
  const [loading, setLoading] = useState(true)

  // Filters
  const [activeTab, setActiveTab] = useState<'items' | 'categories' | 'roi' | 'recommendations'>('items')
  const [selectedClassification, setSelectedClassification] = useState<InventoryClassificationKey | 'all'>('all')
  const [selectedCategory, setSelectedCategory] = useState<StandardJewelryCategory | 'all'>('all')
  const [searchQuery, setSearchQuery] = useState('')

  // Item inspection modal
  const [selectedItemDetail, setSelectedItemDetail] = useState<ItemIntelligence | null>(null)

  useEffect(() => {
    const loadReport = async () => {
      setLoading(true)
      try {
        const rep = await inventoryIntelligenceService.getInventoryReport()
        setReport(rep)
      } catch (err) {
        console.error('Failed to load inventory intelligence report:', err)
      } finally {
        setLoading(false)
      }
    }
    loadReport()
  }, [])

  useEffect(() => {
    if (!selectedItemDetail) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedItemDetail(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [selectedItemDetail])

  // CSV Export functions
  const handleDownloadItemsCsv = () => {
    if (!report) return
    const csv = generateInventoryIntelligenceCsv(report.itemDetails)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `HtweHtwe_Inventory_Intelligence_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleDownloadCategoryCsv = () => {
    if (!report) return
    const csv = generateCategoryPerformanceCsv(report.categoryPerformances)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `HtweHtwe_Category_Performance_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-3">
        <div className="w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-stone-500 font-myanmar text-sm">ရတနာ စာရင်းအင်းနှင့် စျေးနှုန်းသုံးသပ်ချက်များ တွက်ချက်နေပါသည်...</p>
      </div>
    )
  }

  if (!report) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-stone-200">
        <p className="text-sm text-stone-500 font-myanmar">စာရင်းအချက်အလက်များ ရှာမတွေ့ပါ</p>
      </div>
    )
  }

  const { kpis, itemDetails, categoryPerformances, recommendations } = report

  // Filtered items list
  const filteredItems = itemDetails.filter((d) => {
    const matchesSearch =
      d.item.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.item.name.toLowerCase().includes(searchQuery.toLowerCase())

    const matchesClassification =
      selectedClassification === 'all' || d.classification.key === selectedClassification

    const matchesCategory =
      selectedCategory === 'all' || d.category === selectedCategory

    return matchesSearch && matchesClassification && matchesCategory
  })

  return (
    <div className="space-y-6 pb-12">
      {/* Top Breadcrumb & CSV Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link
          href="/items"
          className="inline-flex items-center space-x-1 text-sm font-semibold text-stone-600 hover:text-amber-600 transition font-myanmar"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>ရတနာပစ္စည်းများ စာရင်းသို့ ပြန်သွားရန်</span>
        </Link>

        {/* CSV Export Buttons */}
        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={handleDownloadItemsCsv}
            className="flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-300 border border-amber-900/40 text-xs font-bold font-myanmar shadow active:scale-95 transition"
            title="Excel တွင် ဖွင့်ရန် မြန်မာယူနီကုဒ် အထောက်အပံ့ပါဝင်သော CSV"
          >
            <Download className="w-3.5 h-3.5" />
            <span>ပစ္စည်းစာရင်း CSV ဒေါင်းလုဒ်</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadCategoryCsv}
            className="flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold font-myanmar shadow active:scale-95 transition"
            title="အမျိုးအစားအလိုက် စွမ်းဆောင်ရည် CSV"
          >
            <Download className="w-3.5 h-3.5" />
            <span>အမျိုးအစား စွမ်းဆောင်ရည် CSV</span>
          </button>
        </div>
      </div>

      {/* Header Banner */}
      <div className="bg-stone-950 text-white rounded-2xl p-5 border border-amber-900/40 shadow-xl relative overflow-hidden">
        <div className="relative z-10 space-y-1.5">
          <div className="flex items-center space-x-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-yellow-300 text-stone-950 flex items-center justify-center shadow-lg border border-amber-400">
              <Gem className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold font-myanmar text-amber-100">
                ရတနာပစ္စည်း စာရင်းအင်းနှင့် ငှားရမ်းခ စျေးနှုန်း သုံးသပ်ချက်များ
              </h1>
              <p className="text-xs text-amber-400/90 font-myanmar">
                Inventory Intelligence, Demand Classification & Pricing Optimization
              </p>
            </div>
          </div>
          <p className="text-xs text-stone-400 font-myanmar max-w-2xl leading-relaxed pt-1">
            ဆိုင်ရှိ ရတနာများ၏ ဝယ်လိုအား အဆင့်ခွဲခြားမှု၊ တစ်ရက်ငှားရမ်းခ သင့်တင့်မျှတမှု အကြံပြုချက်များ၊ ဝယ်ယူရင်းနှီးမြှုပ်နှံမှု အမြတ်ပြန်ရနှုန်း (ROI) နှင့် အမျိုးအစားအလိုက် စွမ်းဆောင်ရည်များကို စနစ်တကျ သုံးသပ်နိုင်ပါသည်။
          </p>
        </div>
      </div>

      {/* Inventory Intelligence KPI Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {/* Total Inventory Recorded Cost */}
        <div className="bg-white rounded-xl p-3.5 border border-stone-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-medium font-myanmar">ဝယ်ယူရင်းနှီးစရိတ် စုစုပေါင်း</span>
            <Coins className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-stone-900 font-myanmar">
            {formatCurrency(kpis.totalInventoryCost)}
          </div>
          <div className="text-[11px] text-stone-400 font-myanmar">
            မှတ်တမ်းဝင် ရတနာ {formatNumber(kpis.totalItemsCount)} မျိုး
          </div>
        </div>

        {/* Total Collected Rental Revenue */}
        <div className="bg-white rounded-xl p-3.5 border border-stone-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-medium font-myanmar">ရရှိပြီး ငှားရမ်းခ ဝင်ငွေ</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-emerald-600 font-myanmar">
            {formatCurrency(kpis.totalCollectedRevenue)}
          </div>
          <div className="text-[11px] text-stone-400 font-myanmar">
            ROI အမြတ်ပြန်ရနှုန်း: <strong className="text-emerald-700">{formatNumber(kpis.overallRevenueToCostRatio)}%</strong>
          </div>
        </div>

        {/* Utilization Rate */}
        <div className="bg-white rounded-xl p-3.5 border border-stone-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-medium font-myanmar">လက်ရှိ အသုံးချနိုင်မှုနှုန်း</span>
            <Percent className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-blue-600 font-myanmar">
            {formatNumber(kpis.overallUtilizationRate)}%
          </div>
          <div className="text-[11px] text-stone-400 font-myanmar">
            အသင့်ရှိ: {formatNumber(kpis.availableInventoryCount)} | ငှားရမ်းဆဲ: {formatNumber(kpis.currentlyRentedCount)}
          </div>
        </div>

        {/* Never Rented & Damaged */}
        <div className="bg-white rounded-xl p-3.5 border border-stone-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-medium font-myanmar">မငှားဖူးသေး / ပျက်စီး</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-stone-900 font-myanmar flex items-center space-x-2">
            <span className="text-stone-600">{formatNumber(kpis.neverRentedCount)} <span className="text-xs font-normal">မငှားဖူး</span></span>
            <span className="text-xs text-stone-400">•</span>
            <span className="text-rose-600">{formatNumber(kpis.permanentlyDamagedCount)} <span className="text-xs font-normal">ပျက်စီး</span></span>
          </div>
          <div className="text-[11px] text-stone-400 font-myanmar">
            ဝယ်လိုအားမြင့်: {formatNumber(kpis.highDemandCount)} မျိုး
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center space-x-2 border-b border-stone-200 overflow-x-auto pb-1 text-xs font-myanmar">
        <button
          type="button"
          onClick={() => setActiveTab('items')}
          className={`pb-2 px-3 font-bold transition border-b-2 whitespace-nowrap ${
            activeTab === 'items'
              ? 'border-amber-600 text-amber-700'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          ရတနာတစ်မျိုးချင်း သုံးသပ်ချက်နှင့် စျေးနှုန်းအကြံပြုချက် ({formatNumber(itemDetails.length)})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('categories')}
          className={`pb-2 px-3 font-bold transition border-b-2 whitespace-nowrap ${
            activeTab === 'categories'
              ? 'border-amber-600 text-amber-700'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          ရတနာအမျိုးအစားအလိုက် စွမ်းဆောင်ရည် ({formatNumber(categoryPerformances.length)})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('roi')}
          className={`pb-2 px-3 font-bold transition border-b-2 whitespace-nowrap ${
            activeTab === 'roi'
              ? 'border-amber-600 text-amber-700'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          ရင်းနှီးမြှုပ်နှံမှုနှင့် အမြတ်ပြန်ရနှုန်း (ROI)
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('recommendations')}
          className={`pb-2 px-3 font-bold transition border-b-2 whitespace-nowrap ${
            activeTab === 'recommendations'
              ? 'border-amber-600 text-amber-700'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          💡 စီးပွားရေး အကြံပြုချက်များ ({formatNumber(recommendations.length)})
        </button>
      </div>

      {/* TAB 1: Items List & Pricing Optimization */}
      {activeTab === 'items' && (
        <div className="space-y-4">
          {/* Classification Filter Pills */}
          <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 text-xs font-myanmar">
            <button
              type="button"
              onClick={() => setSelectedClassification('all')}
              className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
                selectedClassification === 'all'
                  ? 'bg-stone-900 text-amber-300 border-amber-500/50 shadow-sm'
                  : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
              }`}
            >
              အားလုံး ({formatNumber(itemDetails.length)})
            </button>

            <button
              type="button"
              onClick={() => setSelectedClassification('high_demand')}
              className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
                selectedClassification === 'high_demand'
                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                  : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
              }`}
            >
              🔥 အငှားအသွက်ဆုံး ({formatNumber(itemDetails.filter((i) => i.classification.key === 'high_demand').length)})
            </button>

            <button
              type="button"
              onClick={() => setSelectedClassification('medium_demand')}
              className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
                selectedClassification === 'medium_demand'
                  ? 'bg-blue-600 text-white border-blue-700 shadow-sm'
                  : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
              }`}
            >
              ပုံမှန်အငှားရှိ ({formatNumber(itemDetails.filter((i) => i.classification.key === 'medium_demand').length)})
            </button>

            <button
              type="button"
              onClick={() => setSelectedClassification('low_demand')}
              className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
                selectedClassification === 'low_demand'
                  ? 'bg-amber-500 text-stone-950 border-amber-600 shadow-sm'
                  : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
              }`}
            >
              အငှားနည်းပါး ({formatNumber(itemDetails.filter((i) => i.classification.key === 'low_demand').length)})
            </button>

            <button
              type="button"
              onClick={() => setSelectedClassification('never_rented')}
              className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
                selectedClassification === 'never_rented'
                  ? 'bg-stone-700 text-white border-stone-800 shadow-sm'
                  : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
              }`}
            >
              မငှားဖူးသေး ({formatNumber(itemDetails.filter((i) => i.classification.key === 'never_rented').length)})
            </button>

            <button
              type="button"
              onClick={() => setSelectedClassification('high_revenue')}
              className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
                selectedClassification === 'high_revenue'
                  ? 'bg-yellow-600 text-white border-yellow-700 shadow-sm'
                  : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
              }`}
            >
              ⭐ ဝင်ငွေအများဆုံး ({formatNumber(itemDetails.filter((i) => i.classification.key === 'high_revenue').length)})
            </button>

            <button
              type="button"
              onClick={() => setSelectedClassification('damaged')}
              className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
                selectedClassification === 'damaged'
                  ? 'bg-rose-600 text-white border-rose-700 shadow-sm'
                  : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
              }`}
            >
              ⚠️ ပျက်စီးဆုံးရှုံး ({formatNumber(itemDetails.filter((i) => i.classification.key === 'damaged').length)})
            </button>
          </div>

          {/* Search & Category Filter Row */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 bg-white rounded-xl border border-stone-200 shadow-sm">
              <Search className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
              <input
                type="text"
                placeholder="ကုဒ် သို့မဟုတ် ရတနာအမည်ဖြင့် ရှာပါ..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 font-myanmar"
              />
            </div>

            <select
              value={selectedCategory}
              onChange={(e) =>
                setSelectedCategory(e.target.value as StandardJewelryCategory | 'all')
              }
              className="px-3 py-2 bg-white rounded-xl border border-stone-200 text-xs font-myanmar shadow-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="all">အမျိုးအစားအားလုံး</option>
              {Object.values(STANDARD_CATEGORIES).map((c) => (
                <option key={c.key} value={c.key}>{c.nameBurmese}</option>
              ))}
            </select>
          </div>

          {/* Items & Pricing Optimization Table */}
          <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-myanmar text-left">
                <thead className="bg-stone-50 text-stone-600 uppercase border-b border-stone-200">
                  <tr>
                    <th className="py-3 px-3">ကုဒ် / ရတနာအမည်</th>
                    <th className="py-3 px-3">အမျိုးအစား</th>
                    <th className="py-3 px-3 text-right">လက်ရှိ တစ်ရက်ငှားခ</th>
                    <th className="py-3 px-3 text-center">အငှားကြိမ်ရေ</th>
                    <th className="py-3 px-3 text-right">ရရှိပြီးဝင်ငွေ</th>
                    <th className="py-3 px-3 text-center">ဝယ်လိုအား အဆင့်</th>
                    <th className="py-3 px-3 text-center">အကြံပြု စျေးနှုန်းအပိုင်းအခြား</th>
                    <th className="py-3 px-3 text-center">လုပ်ဆောင်ချက် အကြံပြုချက်</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-stone-400 font-myanmar">
                        ရှာဖွေမှုနှင့် ကိုက်ညီသော ရတနာ မတွေ့ပါ
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((d) => (
                      <tr
                        key={d.item.id}
                        onClick={() => setSelectedItemDetail(d)}
                        className="hover:bg-amber-50/50 cursor-pointer transition"
                      >
                        <td className="py-3 px-3">
                          <div className="font-mono font-bold text-stone-700">{d.item.code}</div>
                          <div className="font-bold text-stone-900 line-clamp-1">{d.item.name}</div>
                        </td>

                        <td className="py-3 px-3 text-stone-600">
                          {d.categoryLabel}
                        </td>

                        <td className="py-3 px-3 text-right font-bold text-stone-900">
                          {formatCurrency(d.item.daily_rent_price)}
                        </td>

                        <td className="py-3 px-3 text-center font-bold">
                          <span className={`px-2 py-0.5 rounded text-[11px] ${
                            d.rentalCount >= 5 ? 'bg-emerald-100 text-emerald-800' :
                            d.rentalCount >= 2 ? 'bg-blue-100 text-blue-800' :
                            d.rentalCount === 1 ? 'bg-amber-100 text-amber-800' :
                            'bg-stone-100 text-stone-500'
                          }`}>
                            {formatNumber(d.rentalCount)} ကြိမ်
                          </span>
                        </td>

                        <td className="py-3 px-3 text-right font-bold text-emerald-600">
                          {formatCurrency(d.collectedRevenue)}
                        </td>

                        <td className="py-3 px-3 text-center">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${d.classification.badgeColor}`}>
                            {d.classification.label}
                          </span>
                        </td>

                        <td className="py-3 px-3 text-center">
                          {d.isDamaged ? (
                            <span className="text-stone-400">ငှားရမ်းမှု ရပ်ဆိုင်း</span>
                          ) : (
                            <span className="font-semibold text-stone-900">
                              {formatCurrency(d.pricingSuggestion.suggestedMinPrice)} - {formatCurrency(d.pricingSuggestion.suggestedMaxPrice)}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3 text-center">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            d.pricingSuggestion.actionRecommendation === 'increase'
                              ? 'bg-emerald-500/10 text-emerald-800 border-emerald-400'
                              : d.pricingSuggestion.actionRecommendation === 'discount'
                              ? 'bg-amber-500/10 text-amber-800 border-amber-400'
                              : d.pricingSuggestion.actionRecommendation === 'bundle'
                              ? 'bg-purple-500/10 text-purple-800 border-purple-400'
                              : 'bg-stone-100 text-stone-700 border-stone-300'
                          }`}>
                            {d.pricingSuggestion.actionRecommendationLabel}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Category Performance Analytics */}
      {activeTab === 'categories' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {categoryPerformances.map((cat) => (
              <div
                key={cat.category}
                className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm space-y-3 hover:border-amber-300 transition"
              >
                <div className="flex items-center justify-between border-b pb-2">
                  <div className="flex items-center space-x-2">
                    <Gem className="w-4 h-4 text-amber-600" />
                    <h3 className="font-bold text-stone-900 text-sm font-myanmar">
                      {cat.categoryName}
                    </h3>
                  </div>
                  <span className="text-xs font-bold text-stone-500 font-myanmar">
                    {formatNumber(cat.totalItemsCount)} မျိုး
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs font-myanmar">
                  <div className="bg-stone-50 p-2 rounded-lg">
                    <span className="text-stone-400 text-[10px] block">စုစုပေါင်း ဝင်ငွေ</span>
                    <strong className="text-emerald-600 font-bold text-sm">{formatCurrency(cat.totalCollectedRevenue)}</strong>
                  </div>

                  <div className="bg-stone-50 p-2 rounded-lg">
                    <span className="text-stone-400 text-[10px] block">အငှားကြိမ်ရေ</span>
                    <strong className="text-stone-900 font-bold text-sm">{formatNumber(cat.totalRentalCount)} ကြိမ်</strong>
                  </div>

                  <div className="bg-stone-50 p-2 rounded-lg">
                    <span className="text-stone-400 text-[10px] block">ပျမ်းမျှ တစ်ကြိမ်ငှားခ</span>
                    <strong className="text-stone-800">{formatCurrency(cat.averageRentalValue)}</strong>
                  </div>

                  <div className="bg-stone-50 p-2 rounded-lg">
                    <span className="text-stone-400 text-[10px] block">အမြတ်ပြန်ရနှုန်း (ROI)</span>
                    <strong className="text-amber-800">{formatNumber(cat.revenueToCostRatio)}%</strong>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-stone-500 font-myanmar pt-1">
                  <span>အသင့်ရှိ: {formatNumber(cat.availableItemsCount)}</span>
                  <span>ငှားရမ်းဆဲ: {formatNumber(cat.rentedItemsCount)}</span>
                  <span>ပျက်စီး: {formatNumber(cat.damagedItemsCount)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Investment & Financial ROI */}
      {activeTab === 'roi' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-3">
            <h3 className="font-bold text-base text-stone-900 font-myanmar flex items-center space-x-2">
              <Coins className="w-5 h-5 text-amber-600" />
              <span>ရတနာ ဝယ်ယူရင်းနှီးမြှုပ်နှံမှုနှင့် ဝင်ငွေ အချိုး (Revenue-to-Cost ROI Analysis)</span>
            </h3>
            <p className="text-xs text-stone-500 font-myanmar leading-relaxed">
              မှတ်တမ်းဝင် ဝယ်ယူရင်းနှီးစရိတ် (Recorded Purchase Cost) နှင့် လက်တွေ့ကောက်ခံရရှိပြီးသော ငှားရမ်းခဝင်ငွေ (Collected Rental Revenue) ကို နှိုင်းယှဉ်တွက်ချက်ထားပါသည်။ ခန့်မှန်းပေါက်စျေး မဟုတ်ဘဲ အမှန်တကယ် စာရင်းဝင် စရိတ်များသာ ဖြစ်ပါသည်။
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="bg-stone-50 p-3 rounded-xl border border-stone-200">
                <span className="text-xs text-stone-400 font-myanmar block">စုစုပေါင်း ဝယ်ယူရင်းနှီးစရိတ်</span>
                <span className="text-lg font-bold text-stone-900 font-myanmar">{formatCurrency(kpis.totalInventoryCost)}</span>
              </div>

              <div className="bg-stone-50 p-3 rounded-xl border border-stone-200">
                <span className="text-xs text-stone-400 font-myanmar block">စုစုပေါင်း ရရှိပြီးငှားရမ်းခ</span>
                <span className="text-lg font-bold text-emerald-600 font-myanmar">{formatCurrency(kpis.totalCollectedRevenue)}</span>
              </div>

              <div className="bg-stone-50 p-3 rounded-xl border border-stone-200">
                <span className="text-xs text-stone-400 font-myanmar block">စုစုပေါင်း အမြတ်ပြန်ရနှုန်း (Overall ROI)</span>
                <span className="text-lg font-bold text-amber-700 font-myanmar">{formatNumber(kpis.overallRevenueToCostRatio)}%</span>
              </div>
            </div>
          </div>

          {/* Top Return Items Table */}
          <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-3">
            <h4 className="font-bold text-sm text-stone-900 font-myanmar flex items-center space-x-2">
              <Award className="w-4 h-4 text-amber-600" />
              <span>အမြတ်ပြန်ရနှုန်း အမြင့်ဆုံး ရတနာများ (Top Return Items)</span>
            </h4>

            <div className="overflow-x-auto">
              <table className="w-full text-xs font-myanmar text-left">
                <thead className="bg-stone-50 text-stone-600 uppercase border-y border-stone-200">
                  <tr>
                    <th className="py-2.5 px-3">အဆင့်</th>
                    <th className="py-2.5 px-3">ကုဒ် / ရတနာအမည်</th>
                    <th className="py-2.5 px-3 text-right">ဝယ်ယူရင်းနှီးစရိတ်</th>
                    <th className="py-2.5 px-3 text-center">အငှားကြိမ်ရေ</th>
                    <th className="py-2.5 px-3 text-right">ရရှိပြီး ငှားရမ်းခ</th>
                    <th className="py-2.5 px-3 text-right">အမြတ်ပြန်ရနှုန်း (ROI)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {itemDetails
                    .filter((d) => d.purchaseCost > 0)
                    .sort((a, b) => b.revenueToCostRatio - a.revenueToCostRatio)
                    .slice(0, 8)
                    .map((d, idx) => (
                      <tr key={d.item.id} className="hover:bg-amber-50/50">
                        <td className="py-2.5 px-3 font-bold text-stone-400">#{idx + 1}</td>
                        <td className="py-2.5 px-3">
                          <span className="font-mono font-bold text-stone-700">{d.item.code}</span> - <span className="font-bold text-stone-900">{d.item.name}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right text-stone-600">{formatCurrency(d.purchaseCost)}</td>
                        <td className="py-2.5 px-3 text-center font-bold">{formatNumber(d.rentalCount)} ကြိမ်</td>
                        <td className="py-2.5 px-3 text-right font-bold text-emerald-600">{formatCurrency(d.collectedRevenue)}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-amber-800">{formatNumber(d.revenueToCostRatio)}%</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Business Recommendations */}
      {activeTab === 'recommendations' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 min-w-0">
            {recommendations.map((rec) => (
              <div
                key={rec.id}
                className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                  <div className="flex items-center space-x-2">
                    <Sparkles className="w-5 h-5 text-amber-600" />
                    <h3 className="font-bold text-base text-stone-900 font-myanmar">
                      {rec.title}
                    </h3>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border font-myanmar ${rec.badgeColor}`}>
                    {rec.badgeText}
                  </span>
                </div>

                <p className="text-xs text-stone-600 font-myanmar leading-relaxed">
                  {rec.description}
                </p>

                {/* Supporting Data Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 bg-stone-50 rounded-xl p-3 border border-stone-200">
                  {rec.supportingData.map((d, i) => (
                    <div key={i}>
                      <span className="text-[10px] text-stone-400 font-myanmar block">{d.label}</span>
                      <strong className="text-xs font-bold text-stone-800 font-myanmar">{d.value}</strong>
                    </div>
                  ))}
                </div>

                <div className="p-3 bg-amber-500/10 rounded-xl border border-amber-500/30 text-xs text-amber-950 font-myanmar leading-relaxed">
                  <strong>လက်တွေ့ လုပ်ဆောင်ရန် အကြံပြုချက်:</strong> {rec.actionPlan}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Item Detail & Pricing Modal */}
      {selectedItemDetail && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedItemDetail.item.name}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-sm animate-fade-in"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-stone-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center space-x-2">
                <Gem className="w-5 h-5 text-amber-600" />
                <div>
                  <h3 className="font-bold text-base text-stone-900 font-myanmar">
                    {selectedItemDetail.item.name}
                  </h3>
                  <span className="font-mono text-xs text-stone-500">
                    {selectedItemDetail.item.code} • {selectedItemDetail.categoryLabel}
                  </span>
                </div>
              </div>
              <button
                type="button"
                aria-label="ပိတ်ရန်"
                onClick={() => setSelectedItemDetail(null)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Badges row */}
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border font-myanmar ${selectedItemDetail.classification.badgeColor}`}>
                {selectedItemDetail.classification.label}
              </span>
              <span className="px-2 py-0.5 rounded text-xs font-bold bg-stone-100 text-stone-700 font-myanmar">
                အခြေအနေ: {selectedItemDetail.item.status}
              </span>
            </div>

            {/* Financial & Rental Performance Grid */}
            <div className="grid grid-cols-2 gap-2 text-xs font-myanmar">
              <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                <span className="text-stone-400 text-[10px] block">ဝယ်ယူရင်းနှီးစရိတ်</span>
                <strong className="text-stone-900 font-bold text-sm">{formatCurrency(selectedItemDetail.purchaseCost)}</strong>
              </div>

              <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                <span className="text-stone-400 text-[10px] block">ရရှိပြီး ငှားရမ်းခဝင်ငွေ</span>
                <strong className="text-emerald-600 font-bold text-sm">{formatCurrency(selectedItemDetail.collectedRevenue)}</strong>
              </div>

              <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                <span className="text-stone-400 text-[10px] block">ငှားရမ်းခဲ့သည့် အကြိမ်ရေ</span>
                <strong className="text-stone-900 font-bold">{formatNumber(selectedItemDetail.rentalCount)} ကြိမ်</strong>
              </div>

              <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                <span className="text-stone-400 text-[10px] block">အမြတ်ပြန်ရနှုန်း (ROI)</span>
                <strong className="text-amber-800 font-bold">{formatNumber(selectedItemDetail.revenueToCostRatio)}%</strong>
              </div>
            </div>

            {/* Pricing Recommendation Section */}
            <div className="bg-stone-950 text-white rounded-xl p-4 border border-amber-900/40 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-200 font-myanmar">ငှားရမ်းခ စျေးနှုန်း အကြံပြုချက်</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 font-myanmar">
                  {selectedItemDetail.pricingSuggestion.actionRecommendationLabel}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs font-myanmar pt-1">
                <span className="text-stone-400">လက်ရှိ တစ်ရက်ငှားရမ်းခ:</span>
                <strong className="text-amber-100 font-bold text-sm">{formatCurrency(selectedItemDetail.item.daily_rent_price)}</strong>
              </div>

              {!selectedItemDetail.isDamaged && (
                <div className="flex items-center justify-between text-xs font-myanmar">
                  <span className="text-stone-400">အကြံပြု စျေးနှုန်းအပိုင်းအခြား:</span>
                  <strong className="text-emerald-400 font-bold text-sm">
                    {formatCurrency(selectedItemDetail.pricingSuggestion.suggestedMinPrice)} - {formatCurrency(selectedItemDetail.pricingSuggestion.suggestedMaxPrice)}
                  </strong>
                </div>
              )}

              <p className="text-[11px] text-stone-300 font-myanmar leading-relaxed pt-1 border-t border-stone-800">
                {selectedItemDetail.pricingSuggestion.priceAdjustmentReason}
              </p>
            </div>

            {/* Safety policy warning */}
            <div className="flex items-start space-x-2 text-[11px] text-stone-500 font-myanmar bg-stone-50 p-2.5 rounded-lg border border-stone-200">
              <Info className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <span>
                စည်းမျဉ်းအရ စနစ်မှ စျေးနှုန်းကို အလိုအလျောက် ပြောင်းလဲခြင်း မရှိပါ။ လိုအပ်ပါက ဆိုင်ရှင်မှ ရတနာပြင်ဆင်ရန် စာမျက်နှာတွင် စိစစ်ပြီး ကိုယ်တိုင် ပြင်ဆင်သတ်မှတ်ရပါမည်။
              </span>
            </div>

            <div className="flex justify-end pt-2">
              <Link
                href="/items"
                className="px-4 py-2 bg-stone-900 text-amber-300 font-bold rounded-xl text-xs font-myanmar hover:bg-stone-800 transition shadow"
              >
                ရတနာစာရင်း စာမျက်နှာသို့ သွားရန်
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
