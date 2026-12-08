'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useApp } from '@/context/AppContext'
import { mm } from '@/lib/i18n/mm'
import {
  marketingService,
  MarketingDashboardKPIs,
  CampaignPerformanceStats,
  MarketingCalendarEvent,
  generateCampaignPerformanceCsv,
  generatePromotionUsageCsv,
} from '@/lib/marketing/marketingService'
import { marketingDal } from '@/lib/dal/marketing'
import {
  Campaign,
  Promotion,
  MarketingContent,
  PromotionUsage,
  CampaignStatus,
  PromotionDiscountType,
  ContentPlatform,
  ContentLanguage,
  ContentStatus,
} from '@/types/database'
import {
  Sparkles,
  TrendingUp,
  Calendar,
  Tag,
  Coins,
  Percent,
  Plus,
  Search,
  Filter,
  Download,
  Copy,
  Check,
  Edit2,
  Trash2,
  X,
  Share2,
  Users,
  Target,
  Megaphone,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  MessageSquare,
  Globe,
  ChevronRight,
  Gift,
  Award,
} from 'lucide-react'

export default function MarketingPage() {
  const { formatCurrency, formatDate, formatNumber } = useApp()
  const [kpis, setKpis] = useState<MarketingDashboardKPIs | null>(null)
  const [calendarEvents, setCalendarEvents] = useState<MarketingCalendarEvent[]>([])
  const [promotions, setPromotions] = useState<Promotion[]>([])
  const [contents, setContents] = useState<MarketingContent[]>([])
  const [usages, setUsages] = useState<PromotionUsage[]>([])
  const [loading, setLoading] = useState(true)

  // Tabs: 'campaigns' | 'promotions' | 'calendar' | 'content' | 'targeting'
  const [activeTab, setActiveTab] = useState<'campaigns' | 'promotions' | 'calendar' | 'content' | 'targeting'>('campaigns')
  const [campaignStatusFilter, setCampaignStatusFilter] = useState<CampaignStatus | 'all'>('all')
  const [copiedContentId, setCopiedContentId] = useState<string | null>(null)

  // Modals
  const [isCampaignModalOpen, setIsCampaignModalOpen] = useState(false)
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null)
  const [campName, setCampName] = useState('')
  const [campCode, setCampCode] = useState('')
  const [campDesc, setCampDesc] = useState('')
  const [campStartDate, setCampStartDate] = useState('')
  const [campEndDate, setCampEndDate] = useState('')
  const [campBudget, setCampBudget] = useState(100000)
  const [campStatus, setCampStatus] = useState<CampaignStatus>('active')
  const [campObjectives, setCampObjectives] = useState('')

  const [isPromoModalOpen, setIsPromoModalOpen] = useState(false)
  const [promoCampaignId, setPromoCampaignId] = useState('')
  const [promoCode, setPromoCode] = useState('')
  const [promoTitle, setPromoTitle] = useState('')
  const [promoDiscountType, setPromoDiscountType] = useState<PromotionDiscountType>('percentage')
  const [promoDiscountValue, setPromoDiscountValue] = useState(10)
  const [promoMinFee, setPromoMinFee] = useState(50000)
  const [promoStartDate, setPromoStartDate] = useState('')
  const [promoEndDate, setPromoEndDate] = useState('')
  const [promoAllowStacking, setPromoAllowStacking] = useState(false)

  const [isContentModalOpen, setIsContentModalOpen] = useState(false)
  const [contentTitle, setContentTitle] = useState('')
  const [contentPlatform, setContentPlatform] = useState<ContentPlatform>('facebook')
  const [contentBodyBurmese, setContentBodyBurmese] = useState('')
  const [contentBodyEnglish, setContentBodyEnglish] = useState('')
  const [contentStatus, setContentStatus] = useState<ContentStatus>('published')
  const [contentScheduledDate, setContentScheduledDate] = useState('')

  const loadData = async () => {
    setLoading(true)
    try {
      const [dashKpis, calEvts, allPromos, allContents, allUsages] = await Promise.all([
        marketingService.getDashboardData(),
        marketingService.getCalendarEvents(),
        marketingDal.getPromotions(true),
        marketingDal.getMarketingContents(),
        marketingDal.getPromotionUsages(),
      ])
      setKpis(dashKpis)
      setCalendarEvents(calEvts)
      setPromotions(allPromos)
      setContents(allContents)
      setUsages(allUsages)
    } catch (err) {
      console.error('Failed to load marketing data:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  // CSV Exports
  const handleDownloadCampaignCsv = () => {
    if (!kpis) return
    const csv = generateCampaignPerformanceCsv(kpis.campaignsList)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `HtweHtwe_Marketing_Campaigns_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleDownloadUsageCsv = () => {
    const csv = generatePromotionUsageCsv(usages)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `HtweHtwe_Promotion_Usages_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  // Copy content helper
  const handleCopyContent = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedContentId(id)
      setTimeout(() => setCopiedContentId(null), 2500)
    } catch (err) {
      console.error('Clipboard copy failed:', err)
    }
  }

  // Save Campaign Handler
  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!campName || !campCode || !campStartDate || !campEndDate) return

    const payload = {
      name: campName.trim(),
      code: campCode.trim().toUpperCase(),
      description: campDesc.trim() || null,
      start_date: campStartDate,
      end_date: campEndDate,
      budget: Number(campBudget) || 0,
      status: campStatus,
      objectives: campObjectives.trim() || null,
      target_categories: ['necklace', 'earrings', 'bracelet', 'other'],
      target_segments: ['regular', 'vip', 'new'],
      inquiries_count: 0,
    }

    if (editingCampaign) {
      await marketingDal.updateCampaign(editingCampaign.id, payload)
    } else {
      await marketingDal.createCampaign(payload)
    }

    setIsCampaignModalOpen(false)
    await loadData()
  }

  // Save Promotion Handler
  const handleSavePromotion = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!promoCode || !promoTitle || !promoStartDate || !promoEndDate) return

    await marketingDal.createPromotion({
      campaign_id: promoCampaignId || null,
      code: promoCode.trim().toUpperCase(),
      title: promoTitle.trim(),
      discount_type: promoDiscountType,
      discount_value: Number(promoDiscountValue) || 0,
      min_rental_fee: Number(promoMinFee) || 0,
      start_date: promoStartDate,
      end_date: promoEndDate,
      allow_stacking: promoAllowStacking,
      is_active: true,
      target_categories: ['necklace', 'earrings', 'bracelet', 'ring', 'other'],
      target_segments: ['vip', 'regular', 'new'],
    })

    setIsPromoModalOpen(false)
    setPromoCode('')
    setPromoTitle('')
    await loadData()
  }

  // Save Content Handler
  const handleSaveContent = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!contentTitle || !contentBodyBurmese) return

    await marketingDal.createMarketingContent({
      title: contentTitle.trim(),
      platform: contentPlatform,
      language: contentBodyEnglish ? 'both' : 'my',
      body_burmese: contentBodyBurmese.trim(),
      body_english: contentBodyEnglish.trim() || null,
      status: contentStatus,
      scheduled_date: contentScheduledDate || null,
      tags: ['#HtweHtweFancy', '#JewelryRental'],
    })

    setIsContentModalOpen(false)
    setContentTitle('')
    setContentBodyBurmese('')
    setContentBodyEnglish('')
    await loadData()
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-3">
        <div className="w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-stone-500 font-myanmar text-sm">မားကတ်တင်း အချက်အလက်များ ရှာဖွေနေပါသည်...</p>
      </div>
    )
  }

  const filteredCampaigns = kpis?.campaignsList.filter((c) => {
    return campaignStatusFilter === 'all' || c.campaign.status === campaignStatusFilter
  }) || []

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header & Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-xl sm:text-2xl font-bold font-myanmar text-stone-900">
              မားကတ်တင်း စီမံခန့်ခွဲမှုနှင့် ပရိုမိုးရှင်းများ
            </h1>
            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 font-myanmar">
              {formatNumber(kpis?.totalCampaigns || 0)} ခု
            </span>
          </div>
          <p className="text-xs text-stone-500 font-myanmar">
            Marketing Intelligence, Seasonal Campaigns, Promo Codes & Content Library
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Export CSV Button */}
          <button
            onClick={handleDownloadCampaignCsv}
            className="flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-300 border border-amber-900/40 text-xs font-bold font-myanmar shadow active:scale-95 transition"
            title="ကမ်ပိန်း စွမ်းဆောင်ရည် CSV ဒေါင်းလုဒ်"
          >
            <Download className="w-3.5 h-3.5" />
            <span>ကမ်ပိန်း CSV</span>
          </button>

          {/* New Campaign Button */}
          <button
            onClick={() => {
              setEditingCampaign(null)
              setCampName('')
              setCampCode(`CMP-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`)
              setCampDesc('')
              setCampStartDate(new Date().toISOString().slice(0, 10))
              setCampEndDate(new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().slice(0, 10))
              setCampBudget(100000)
              setCampStatus('active')
              setCampObjectives('')
              setIsCampaignModalOpen(true)
            }}
            className="flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold font-myanmar shadow active:scale-95 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>ကမ်ပိန်းအသစ်</span>
          </button>
        </div>
      </div>

      {/* Overview KPI Bar */}
      {kpis && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {/* Active Campaigns & Promos */}
          <div className="bg-white rounded-xl p-3.5 border border-stone-200 shadow-sm space-y-1">
            <div className="flex items-center justify-between text-stone-500">
              <span className="text-xs font-medium font-myanmar">ကမ်ပိန်းနှင့် ပရိုမိုးရှင်း</span>
              <Megaphone className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-lg sm:text-xl font-bold text-stone-900 font-myanmar">
              {formatNumber(kpis.totalCampaigns)} <span className="text-xs font-normal text-stone-500">ကမ်ပိန်း</span>
            </div>
            <div className="text-[11px] text-emerald-700 font-myanmar">
              အသက်ဝင်ဆဲ ပရိုမိုးရှင်း: {formatNumber(kpis.activePromotionsCount)} ခု
            </div>
          </div>

          {/* Attributed Revenue */}
          <div className="bg-white rounded-xl p-3.5 border border-stone-200 shadow-sm space-y-1">
            <div className="flex items-center justify-between text-stone-500">
              <span className="text-xs font-medium font-myanmar">ကမ်ပိန်းမှ ရရှိသောငွေ</span>
              <Coins className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-lg sm:text-xl font-bold text-emerald-600 font-myanmar">
              {formatCurrency(kpis.totalAttributedRevenue)}
            </div>
            <div className="text-[11px] text-stone-400 font-myanmar">
              ပေးခဲ့သော လျှော့စျေး: {formatCurrency(kpis.totalDiscountGiven)}
            </div>
          </div>

          {/* Rental Conversions */}
          <div className="bg-white rounded-xl p-3.5 border border-stone-200 shadow-sm space-y-1">
            <div className="flex items-center justify-between text-stone-500">
              <span className="text-xs font-medium font-myanmar">အငှားပြောင်းလဲမှု (Conversions)</span>
              <TrendingUp className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-lg sm:text-xl font-bold text-blue-600 font-myanmar">
              {formatNumber(kpis.totalConversions)} <span className="text-xs font-normal text-stone-500">ကြိမ်</span>
            </div>
            <div className="text-[11px] text-stone-400 font-myanmar">
              လက်တွေ့ဘွတ်ကင် အငှားစာရင်းများ
            </div>
          </div>

          {/* New vs Returning Customers */}
          <div className="bg-white rounded-xl p-3.5 border border-stone-200 shadow-sm space-y-1">
            <div className="flex items-center justify-between text-stone-500">
              <span className="text-xs font-medium font-myanmar">ဖောက်သည်သစ် / ပုံမှန်</span>
              <Users className="w-4 h-4 text-purple-600" />
            </div>
            <div className="text-lg sm:text-xl font-bold text-purple-700 font-myanmar flex items-center space-x-1">
              <span>{formatNumber(kpis.newCustomersAcquired)} သစ်</span>
              <span className="text-stone-400 text-xs">•</span>
              <span>{formatNumber(kpis.returningCustomersAttributed)} ပုံမှန်</span>
            </div>
            <div className="text-[11px] text-stone-400 font-myanmar">
              ကမ်ပိန်းဖြင့် ဆွဲဆောင်နိုင်မှု
            </div>
          </div>
        </div>
      )}

      {/* Tab Navigation */}
      <div className="flex items-center space-x-2 border-b border-stone-200 overflow-x-auto pb-1 text-xs font-myanmar">
        <button
          onClick={() => setActiveTab('campaigns')}
          className={`pb-2 px-3 font-bold transition border-b-2 whitespace-nowrap ${
            activeTab === 'campaigns'
              ? 'border-amber-600 text-amber-700'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          ကမ်ပိန်းများ စီမံခန့်ခွဲမှု ({formatNumber(kpis?.totalCampaigns || 0)})
        </button>

        <button
          onClick={() => setActiveTab('promotions')}
          className={`pb-2 px-3 font-bold transition border-b-2 whitespace-nowrap ${
            activeTab === 'promotions'
              ? 'border-amber-600 text-amber-700'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          ပရိုမိုးရှင်းကုဒ်များနှင့် လျှော့စျေးများ ({formatNumber(promotions.length)})
        </button>

        <button
          onClick={() => setActiveTab('calendar')}
          className={`pb-2 px-3 font-bold transition border-b-2 whitespace-nowrap ${
            activeTab === 'calendar'
              ? 'border-amber-600 text-amber-700'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          မားကတ်တင်း ပြက္ခဒိန် (UTC+06:30)
        </button>

        <button
          onClick={() => setActiveTab('content')}
          className={`pb-2 px-3 font-bold transition border-b-2 whitespace-nowrap ${
            activeTab === 'content'
              ? 'border-amber-600 text-amber-700'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          အကြောင်းအရာ စာကြည့်တိုက် (Content Library)
        </button>

        <button
          onClick={() => setActiveTab('targeting')}
          className={`pb-2 px-3 font-bold transition border-b-2 whitespace-nowrap ${
            activeTab === 'targeting'
              ? 'border-amber-600 text-amber-700'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          🎯 ဖောက်သည် ပစ်မှတ်သတ်မှတ်ချက်များ (Targeting)
        </button>
      </div>

      {/* TAB 1: Campaigns Management */}
      {activeTab === 'campaigns' && (
        <div className="space-y-4">
          {/* Status Filter Pills */}
          <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 text-xs font-myanmar">
            <button
              onClick={() => setCampaignStatusFilter('all')}
              className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
                campaignStatusFilter === 'all'
                  ? 'bg-stone-900 text-amber-300 border-amber-500/50 shadow-sm'
                  : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
              }`}
            >
              အားလုံး ({formatNumber(kpis?.totalCampaigns || 0)})
            </button>

            <button
              onClick={() => setCampaignStatusFilter('active')}
              className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
                campaignStatusFilter === 'active'
                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                  : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
              }`}
            >
              အသက်ဝင်ဆဲ (Active)
            </button>

            <button
              onClick={() => setCampaignStatusFilter('draft')}
              className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
                campaignStatusFilter === 'draft'
                  ? 'bg-amber-500 text-stone-950 border-amber-600 shadow-sm'
                  : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
              }`}
            >
              မူကြမ်း (Draft)
            </button>

            <button
              onClick={() => setCampaignStatusFilter('completed')}
              className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
                campaignStatusFilter === 'completed'
                  ? 'bg-stone-700 text-white border-stone-800 shadow-sm'
                  : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
              }`}
            >
              ပြီးဆုံးပြီး (Completed)
            </button>

            <button
              onClick={() => setCampaignStatusFilter('paused')}
              className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
                campaignStatusFilter === 'paused'
                  ? 'bg-rose-600 text-white border-rose-700 shadow-sm'
                  : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
              }`}
            >
              ခေတ္တရပ်ဆိုင်း (Paused)
            </button>
          </div>

          {/* Campaigns Grid */}
          <div className="grid gap-3">
            {filteredCampaigns.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center border border-stone-200 text-xs text-stone-400 font-myanmar">
                ကမ်ပိန်း မှတ်တမ်း မရှိသေးပါ
              </div>
            ) : (
              filteredCampaigns.map((c) => (
                <div
                  key={c.campaign.id}
                  className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-3 hover:border-amber-400 transition"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="font-mono text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                          {c.campaign.code}
                        </span>
                        <h3 className="font-bold text-base text-stone-900 font-myanmar">
                          {c.campaign.name}
                        </h3>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold font-myanmar ${
                          c.campaign.status === 'active' ? 'bg-emerald-100 text-emerald-800' :
                          c.campaign.status === 'completed' ? 'bg-stone-100 text-stone-700' :
                          c.campaign.status === 'draft' ? 'bg-amber-100 text-amber-800' :
                          'bg-rose-100 text-rose-800'
                        }`}>
                          {c.campaign.status === 'active' ? 'အသက်ဝင်ဆဲ' :
                           c.campaign.status === 'completed' ? 'ပြီးဆုံးပြီး' :
                           c.campaign.status === 'draft' ? 'မူကြမ်း' : 'ရပ်ဆိုင်းထား'}
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 font-myanmar">{c.campaign.description}</p>
                    </div>

                    <div className="text-xs text-stone-500 font-myanmar flex items-center space-x-2 self-start sm:self-center">
                      <Calendar className="w-3.5 h-3.5 text-stone-400" />
                      <span>{c.campaign.start_date} မှ {c.campaign.end_date} အထိ</span>
                    </div>
                  </div>

                  {/* Financial & Conversion Metrics Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-myanmar">
                    <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                      <span className="text-stone-400 text-[10px] block">အငှားပြောင်းလဲမှု</span>
                      <strong className="text-stone-900 font-bold text-sm">{formatNumber(c.conversionCount)} ကြိမ်</strong>
                    </div>

                    <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                      <span className="text-stone-400 text-[10px] block">ရရှိပြီး ငှားရမ်းခ</span>
                      <strong className="text-emerald-600 font-bold text-sm">{formatCurrency(c.attributedRevenue)}</strong>
                    </div>

                    <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                      <span className="text-stone-400 text-[10px] block">ပေးခဲ့သော လျှော့စျေး</span>
                      <strong className="text-rose-600 font-bold text-sm">{formatCurrency(c.totalDiscountGiven)}</strong>
                    </div>

                    <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                      <span className="text-stone-400 text-[10px] block">လျာထားဘတ်ဂျက်</span>
                      <strong className="text-stone-800 font-bold text-sm">{formatCurrency(c.budget)}</strong>
                    </div>
                  </div>

                  {/* Target Segments and Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center space-x-1.5 text-xs font-myanmar">
                      <Target className="w-3.5 h-3.5 text-amber-600" />
                      <span className="text-stone-500">ပစ်မှတ်ဖောက်သည်:</span>
                      {c.campaign.target_segments?.map((seg) => (
                        <span key={seg} className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 text-[10px] font-bold">
                          {seg.toUpperCase()}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => {
                          setEditingCampaign(c.campaign)
                          setCampName(c.campaign.name)
                          setCampCode(c.campaign.code)
                          setCampDesc(c.campaign.description || '')
                          setCampStartDate(c.campaign.start_date)
                          setCampEndDate(c.campaign.end_date)
                          setCampBudget(c.campaign.budget)
                          setCampStatus(c.campaign.status)
                          setCampObjectives(c.campaign.objectives || '')
                          setIsCampaignModalOpen(true)
                        }}
                        className="px-3 py-1 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-lg text-xs font-bold font-myanmar transition"
                      >
                        ပြင်ဆင်မည်
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Promotions & Promo Codes */}
      {activeTab === 'promotions' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-stone-900 font-myanmar">
                ပရိုမိုးရှင်းကုဒ်များနှင့် လျှော့စျေး သတ်မှတ်ချက်များ
              </h3>
              <p className="text-xs text-stone-500 font-myanmar">
                အငှားဘွတ်ကင်ဖွင့်ချိန်တွင် အသုံးပြုနိုင်သည့် လျှော့စျေးကုဒ်များ
              </p>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={handleDownloadUsageCsv}
                className="px-3 py-1.5 rounded-xl bg-stone-100 text-stone-700 border border-stone-300 text-xs font-bold font-myanmar flex items-center space-x-1 hover:bg-stone-200 active:scale-95 transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>အသုံးပြုမှု CSV</span>
              </button>

              <button
                onClick={() => {
                  setPromoCode(`SAVE-${Math.floor(10 + Math.random() * 90)}`)
                  setPromoTitle('')
                  setPromoDiscountType('percentage')
                  setPromoDiscountValue(10)
                  setPromoMinFee(50000)
                  setPromoStartDate(new Date().toISOString().slice(0, 10))
                  setPromoEndDate(new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().slice(0, 10))
                  setPromoAllowStacking(false)
                  setIsPromoModalOpen(true)
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold font-myanmar flex items-center space-x-1 active:scale-95 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>ပရိုမိုးရှင်းအသစ် ဖွင့်မည်</span>
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {promotions.map((p) => (
              <div
                key={p.id}
                className={`bg-white rounded-2xl p-4 border shadow-sm space-y-3 transition ${
                  p.is_active ? 'border-amber-300' : 'border-stone-200 opacity-70'
                }`}
              >
                <div className="flex items-start justify-between border-b pb-2">
                  <div>
                    <span className="font-mono text-sm font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-300">
                      {p.code}
                    </span>
                    <h4 className="text-xs font-bold text-stone-900 font-myanmar mt-1.5">
                      {p.title}
                    </h4>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold font-myanmar ${
                    p.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-100 text-stone-500'
                  }`}>
                    {p.is_active ? 'အသက်ဝင်ဆဲ' : 'ရပ်ဆိုင်း'}
                  </span>
                </div>

                <div className="space-y-1 text-xs font-myanmar text-stone-600">
                  <div className="flex justify-between">
                    <span>လျှော့စျေး ပုံစံ:</span>
                    <strong className="text-stone-900">
                      {p.discount_type === 'percentage'
                        ? `${p.discount_value}% ရာခိုင်နှုန်း`
                        : `${formatCurrency(p.discount_value)} တိတိ`}
                    </strong>
                  </div>

                  <div className="flex justify-between">
                    <span>အနည်းဆုံး ငှားရမ်းခ:</span>
                    <strong className="text-stone-900">{formatCurrency(p.min_rental_fee)}</strong>
                  </div>

                  <div className="flex justify-between">
                    <span>သက်တမ်း:</span>
                    <span className="text-[11px] text-stone-500">{p.start_date} မှ {p.end_date} အထိ</span>
                  </div>

                  <div className="flex justify-between">
                    <span>အသုံးပြုပြီး အကြိမ်ရေ:</span>
                    <strong className="text-amber-800">{formatNumber(p.used_count)} ကြိမ်</strong>
                  </div>

                  <div className="flex justify-between">
                    <span>ထပ်ဆင့်အသုံးပြုခွင့်:</span>
                    <span className="text-stone-500">{p.allow_stacking ? 'ခွင့်ပြုသည်' : 'ခွင့်မပြု (Stacking တားမြစ်)'}</span>
                  </div>
                </div>

                <div className="pt-2 border-t flex justify-end">
                  <button
                    onClick={async () => {
                      await marketingDal.updatePromotion(p.id, { is_active: !p.is_active })
                      await loadData()
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-bold font-myanmar transition ${
                      p.is_active
                        ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                        : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    {p.is_active ? 'ပရိုမိုးရှင်း ရပ်ဆိုင်းမည်' : 'ပြန်လည်ဖွင့်မည်'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Marketing Calendar */}
      {activeTab === 'calendar' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <div className="flex items-center space-x-2">
                <Calendar className="w-5 h-5 text-amber-600" />
                <h3 className="font-bold text-base text-stone-900 font-myanmar">
                  မားကတ်တင်းနှင့် ပရိုမိုးရှင်း အချိန်ဇယား (မြန်မာစံတော်ချိန် UTC+06:30)
                </h3>
              </div>
              <span className="text-xs text-stone-400 font-myanmar">
                အစီအစဉ် {formatNumber(calendarEvents.length)} ခု
              </span>
            </div>

            <div className="space-y-3">
              {calendarEvents.map((evt) => (
                <div
                  key={evt.id}
                  className="bg-stone-50 rounded-xl p-3 border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:border-amber-400 transition"
                >
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-700 flex items-center justify-center font-bold text-xs flex-shrink-0">
                      {evt.type === 'campaign' ? <Megaphone className="w-4 h-4" /> :
                       evt.type === 'promotion' ? <Tag className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-stone-900 font-myanmar">{evt.title}</h4>
                      <p className="text-[11px] text-stone-500 font-sans">
                        {evt.startDate} မှ {evt.endDate} အထိ
                      </p>
                    </div>
                  </div>

                  <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold border font-myanmar self-start sm:self-center ${evt.badgeColor}`}>
                    {evt.status === 'active' ? 'လက်ရှိ အသက်ဝင်ဆဲ' :
                     evt.status === 'upcoming' ? 'မကြာမီ စတင်မည်' :
                     evt.status === 'completed' ? 'ပြီးဆုံး' : evt.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Content Library */}
      {activeTab === 'content' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-stone-900 font-myanmar">
                လူမှုကွန်ရက်နှင့် ပရိုမိုးရှင်း အကြောင်းအရာ စာကြည့်တိုက်
              </h3>
              <p className="text-xs text-stone-500 font-myanmar">
                Facebook, TikTok, စာတိုကပ်ရှင်များနှင့် ဖောက်သည်ဆက်သွယ်ရေး ကြော်ငြာစာသားများ
              </p>
            </div>

            <button
              onClick={() => {
                setContentTitle('')
                setContentPlatform('facebook')
                setContentBodyBurmese('')
                setContentBodyEnglish('')
                setContentStatus('published')
                setContentScheduledDate(new Date().toISOString().slice(0, 10))
                setIsContentModalOpen(true)
              }}
              className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold font-myanmar flex items-center space-x-1 active:scale-95 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>အကြောင်းအရာ အသစ်ရေးမည်</span>
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {contents.map((cnt) => (
              <div
                key={cnt.id}
                className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm space-y-3 hover:border-amber-400 transition"
              >
                <div className="flex items-start justify-between border-b pb-2">
                  <div>
                    <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 font-mono text-[10px] font-bold uppercase">
                      {cnt.platform}
                    </span>
                    <h4 className="text-sm font-bold text-stone-900 font-myanmar mt-1">
                      {cnt.title}
                    </h4>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold font-myanmar ${
                    cnt.status === 'published' ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-100 text-stone-500'
                  }`}>
                    {cnt.status === 'published' ? 'ထုတ်ဝေပြီး' : 'မူကြမ်း'}
                  </span>
                </div>

                {/* Burmese Body */}
                <div className="bg-stone-50 p-3 rounded-xl border border-stone-200 text-xs font-myanmar leading-relaxed whitespace-pre-wrap select-all">
                  {cnt.body_burmese}
                </div>

                {/* English Body if present */}
                {cnt.body_english && (
                  <div className="bg-stone-50/60 p-2.5 rounded-xl border border-stone-200 text-xs font-sans text-stone-700 leading-relaxed whitespace-pre-wrap select-all">
                    <span className="text-[10px] font-bold text-stone-400 block mb-0.5">English Translation:</span>
                    {cnt.body_english}
                  </div>
                )}

                <div className="flex items-center justify-between pt-1 border-t">
                  <span className="text-[10px] text-stone-400 font-myanmar">
                    {cnt.scheduled_date ? `ရက်စွဲ: ${cnt.scheduled_date}` : ''}
                  </span>

                  <button
                    onClick={() => handleCopyContent(cnt.id, cnt.body_burmese)}
                    className="flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-stone-900 text-amber-300 text-xs font-bold font-myanmar hover:bg-stone-800 active:scale-95 transition"
                  >
                    {copiedContentId === cnt.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>ကူးယူပြီးပါပြီ!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>စာသား ကူးယူမည်</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: Customer Targeting */}
      {activeTab === 'targeting' && (
        <div className="space-y-4">
          <div className="bg-stone-950 text-white rounded-2xl p-5 border border-amber-900/40 shadow-xl space-y-3">
            <h3 className="font-bold text-base text-amber-100 font-myanmar flex items-center space-x-2">
              <Target className="w-5 h-5 text-amber-400" />
              <span>CRM အချက်အလက်များအပေါ် အခြေခံသော ဖောက်သည် ပစ်မှတ်သတ်မှတ်ချက်များ</span>
            </h3>
            <p className="text-xs text-stone-400 font-myanmar leading-relaxed">
              ကမ်ပိန်းများနှင့် ပရိုမိုးရှင်းများကို သက်ဆိုင်ရာ ဖောက်သည်အုပ်စုအလိုက် တိကျစွာ ခွဲခြားသတ်မှတ်ထားပါသည်။ ဖောက်သည်များထံသို့ မက်ဆေ့ခ်ျ သို့မဟုတ် အီးမေးလ်များကို အလိုအလျောက် ပေးပို့ခြင်း မပြုဘဲ ဝန်ထမ်းမှ စိစစ်ပြီး လိုအပ်သလို အသုံးပြုရပါမည်။
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="bg-white rounded-xl p-4 border border-stone-200 shadow-sm space-y-2">
              <span className="px-2 py-0.5 rounded text-xs font-bold bg-amber-500/20 text-amber-900 border border-amber-400 font-myanmar">
                ⭐ VIP ဖောက်သည်များ
              </span>
              <p className="text-xs text-stone-600 font-myanmar leading-relaxed">
                ငှားရမ်းမှု ၅ ကြိမ်နှင့်အထက် ရှိသော ဖောက်သည်များအတွက် အထူးသီးသန့် ပရိုမိုးရှင်းများ ရည်ရွယ်သည်။
              </p>
            </div>

            <div className="bg-white rounded-xl p-4 border border-stone-200 shadow-sm space-y-2">
              <span className="px-2 py-0.5 rounded text-xs font-bold bg-blue-500/20 text-blue-900 border border-blue-400 font-myanmar">
                ပုံမှန်ဖောက်သည်များ (Regular)
              </span>
              <p className="text-xs text-stone-600 font-myanmar leading-relaxed">
                ၂ ကြိမ်မှ ၄ ကြိမ်အတွင်း လာရောက်ငှားရမ်းနေကျ ဖောက်သည်များအား သစ္စာရှိမှု ဆက်လက်ထိန်းသိမ်းရန်။
              </p>
            </div>

            <div className="bg-white rounded-xl p-4 border border-stone-200 shadow-sm space-y-2">
              <span className="px-2 py-0.5 rounded text-xs font-bold bg-emerald-500/20 text-emerald-900 border border-emerald-400 font-myanmar">
                ဖောက်သည်သစ်များ (New)
              </span>
              <p className="text-xs text-stone-600 font-myanmar leading-relaxed">
                စတိုးဆိုင်သို့ ပထမဆုံးအကြိမ် လာရောက်သော ဖောက်သည်သစ်များအတွက် မိတ်ဆက်လက်ဆောင် ပရိုမိုးရှင်းများ။
              </p>
            </div>

            <div className="bg-white rounded-xl p-4 border border-stone-200 shadow-sm space-y-2">
              <span className="px-2 py-0.5 rounded text-xs font-bold bg-stone-500/20 text-stone-900 border border-stone-400 font-myanmar">
                ရက်ကြာဖောက်သည်များ (Inactive)
              </span>
              <p className="text-xs text-stone-600 font-myanmar leading-relaxed">
                ရက်ပေါင်း ၉၀ ကျော် ငှားရမ်းမှု မရှိသေးသော ဖောက်သည်ဟောင်းများအား ဆိုင်သို့ ပြန်လည်ဆွဲဆောင်ရန်။
              </p>
            </div>

            <div className="bg-white rounded-xl p-4 border border-stone-200 shadow-sm space-y-2">
              <span className="px-2 py-0.5 rounded text-xs font-bold bg-rose-500/20 text-rose-900 border border-rose-400 font-myanmar">
                ⚠️ ကျန်ငွေရှိသူများ (Outstanding)
              </span>
              <p className="text-xs text-stone-600 font-myanmar leading-relaxed">
                ငှားရမ်းခကျန်ငွေ ရှင်းလင်းပေးချေနိုင်စေရန် သီးသန့် အသိပေးစာရင်းများအတွက် အသုံးပြုသည်။
              </p>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT CAMPAIGN MODAL */}
      {isCampaignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-stone-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-base text-stone-900 font-myanmar">
                {editingCampaign ? 'ကမ်ပိန်း အချက်အလက် ပြင်ဆင်ရန်' : 'ကမ်ပိန်း အသစ်ဖွင့်လှစ်ရန်'}
              </h3>
              <button
                onClick={() => setIsCampaignModalOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCampaign} className="space-y-3 text-xs font-myanmar">
              <div>
                <label className="font-bold text-stone-700 block mb-1">ကမ်ပိန်း အမည် *</label>
                <input
                  type="text"
                  required
                  value={campName}
                  onChange={(e) => setCampName(e.target.value)}
                  placeholder="ဥပမာ: သင်္ကြန် ရတနာ အထူးပရိုမိုးရှင်း"
                  className="w-full p-2 border rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-stone-700 block mb-1">ကမ်ပိန်း ကုဒ် *</label>
                  <input
                    type="text"
                    required
                    value={campCode}
                    onChange={(e) => setCampCode(e.target.value)}
                    placeholder="CMP-..."
                    className="w-full p-2 border rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="font-bold text-stone-700 block mb-1">အခြေအနေ *</label>
                  <select
                    value={campStatus}
                    onChange={(e) => setCampStatus(e.target.value as any)}
                    className="w-full p-2 border rounded-lg bg-white"
                  >
                    <option value="active">အသက်ဝင်ဆဲ (Active)</option>
                    <option value="draft">မူကြမ်း (Draft)</option>
                    <option value="completed">ပြီးဆုံး (Completed)</option>
                    <option value="paused">ရပ်ဆိုင်း (Paused)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-stone-700 block mb-1">စတင်မည့်ရက် *</label>
                  <input
                    type="date"
                    required
                    value={campStartDate}
                    onChange={(e) => setCampStartDate(e.target.value)}
                    className="w-full p-2 border rounded-lg"
                  />
                </div>

                <div>
                  <label className="font-bold text-stone-700 block mb-1">ပြီးဆုံးမည့်ရက် *</label>
                  <input
                    type="date"
                    required
                    value={campEndDate}
                    onChange={(e) => setCampEndDate(e.target.value)}
                    className="w-full p-2 border rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-stone-700 block mb-1">လျာထားဘတ်ဂျက် (MMK)</label>
                <input
                  type="number"
                  value={campBudget}
                  onChange={(e) => setCampBudget(Number(e.target.value))}
                  className="w-full p-2 border rounded-lg"
                />
              </div>

              <div>
                <label className="font-bold text-stone-700 block mb-1">ရှင်းလင်းချက် / ရည်ရွယ်ချက်</label>
                <textarea
                  rows={2}
                  value={campDesc}
                  onChange={(e) => setCampDesc(e.target.value)}
                  placeholder="ကမ်ပိန်းနှင့် ပတ်သက်သည့် အသေးစိတ်ဖော်ပြချက်..."
                  className="w-full p-2 border rounded-lg"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setIsCampaignModalOpen(false)}
                  className="px-4 py-2 border rounded-xl text-stone-600 hover:bg-stone-50"
                >
                  မလုပ်တော့ပါ
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-600 text-white font-bold rounded-xl shadow hover:bg-amber-700"
                >
                  သိမ်းဆည်းမည်
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE PROMOTION MODAL */}
      {isPromoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-stone-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-base text-stone-900 font-myanmar">
                ပရိုမိုးရှင်း အသစ်ဖွင့်လှစ်ရန်
              </h3>
              <button
                onClick={() => setIsPromoModalOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePromotion} className="space-y-3 text-xs font-myanmar">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-stone-700 block mb-1">ပရိုမိုးရှင်း ကုဒ် *</label>
                  <input
                    type="text"
                    required
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    placeholder="ဥပမာ: THINGYAN10"
                    className="w-full p-2 border rounded-lg font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="font-bold text-stone-700 block mb-1">လျှော့စျေး ပုံစံ *</label>
                  <select
                    value={promoDiscountType}
                    onChange={(e) => setPromoDiscountType(e.target.value as any)}
                    className="w-full p-2 border rounded-lg bg-white"
                  >
                    <option value="percentage">ရာခိုင်နှုန်း (%)</option>
                    <option value="fixed_amount">ငွေသားတန်ဖိုး တိတိ (MMK)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-stone-700 block mb-1">ပရိုမိုးရှင်း ခေါင်းစဉ် *</label>
                <input
                  type="text"
                  required
                  value={promoTitle}
                  onChange={(e) => setPromoTitle(e.target.value)}
                  placeholder="ဥပမာ: သင်္ကြန် ၁၀% အထူးလျှော့စျေး"
                  className="w-full p-2 border rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-stone-700 block mb-1">လျှော့စျေး ပမာဏ *</label>
                  <input
                    type="number"
                    required
                    value={promoDiscountValue}
                    onChange={(e) => setPromoDiscountValue(Number(e.target.value))}
                    className="w-full p-2 border rounded-lg font-bold"
                  />
                </div>

                <div>
                  <label className="font-bold text-stone-700 block mb-1">အနည်းဆုံး ငှားရမ်းခ (MMK)</label>
                  <input
                    type="number"
                    value={promoMinFee}
                    onChange={(e) => setPromoMinFee(Number(e.target.value))}
                    className="w-full p-2 border rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-stone-700 block mb-1">စတင်မည့်ရက် *</label>
                  <input
                    type="date"
                    required
                    value={promoStartDate}
                    onChange={(e) => setPromoStartDate(e.target.value)}
                    className="w-full p-2 border rounded-lg"
                  />
                </div>

                <div>
                  <label className="font-bold text-stone-700 block mb-1">ပြီးဆုံးမည့်ရက် *</label>
                  <input
                    type="date"
                    required
                    value={promoEndDate}
                    onChange={(e) => setPromoEndDate(e.target.value)}
                    className="w-full p-2 border rounded-lg"
                  />
                </div>
              </div>

              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="promoStacking"
                  checked={promoAllowStacking}
                  onChange={(e) => setPromoAllowStacking(e.target.checked)}
                  className="rounded border-stone-300 text-amber-600 focus:ring-amber-500"
                />
                <label htmlFor="promoStacking" className="text-stone-700 font-semibold cursor-pointer">
                  အခြားပရိုမိုးရှင်းများနှင့် ထပ်ဆင့်အသုံးပြုခွင့် ပေးမည် (Stacking)
                </label>
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setIsPromoModalOpen(false)}
                  className="px-4 py-2 border rounded-xl text-stone-600 hover:bg-stone-50"
                >
                  မလုပ်တော့ပါ
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-600 text-white font-bold rounded-xl shadow hover:bg-amber-700"
                >
                  သိမ်းဆည်းမည်
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE CONTENT MODAL */}
      {isContentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-stone-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-base text-stone-900 font-myanmar">
                အကြောင်းအရာ အသစ်ရေးသားရန်
              </h3>
              <button
                onClick={() => setIsContentModalOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveContent} className="space-y-3 text-xs font-myanmar">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-stone-700 block mb-1">ပလက်ဖောင်း *</label>
                  <select
                    value={contentPlatform}
                    onChange={(e) => setContentPlatform(e.target.value as any)}
                    className="w-full p-2 border rounded-lg bg-white"
                  >
                    <option value="facebook">Facebook Post</option>
                    <option value="tiktok">TikTok Caption</option>
                    <option value="caption">Promotional Caption</option>
                    <option value="product_description">Product Description</option>
                    <option value="announcement">Announcement</option>
                    <option value="notification">Customer Notification</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-stone-700 block mb-1">အခြေအနေ *</label>
                  <select
                    value={contentStatus}
                    onChange={(e) => setContentStatus(e.target.value as any)}
                    className="w-full p-2 border rounded-lg bg-white"
                  >
                    <option value="published">ထုတ်ဝေပြီး (Published)</option>
                    <option value="draft">မူကြမ်း (Draft)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-stone-700 block mb-1">ခေါင်းစဉ် *</label>
                <input
                  type="text"
                  required
                  value={contentTitle}
                  onChange={(e) => setContentTitle(e.target.value)}
                  placeholder="ဥပမာ: သင်္ကြန် ရတနာ အလှပြိုင်ပွဲ ပို့စ်"
                  className="w-full p-2 border rounded-lg"
                />
              </div>

              <div>
                <label className="font-bold text-stone-700 block mb-1">မြန်မာစာ စာသား *</label>
                <textarea
                  rows={4}
                  required
                  value={contentBodyBurmese}
                  onChange={(e) => setContentBodyBurmese(e.target.value)}
                  placeholder="လူမှုကွန်ရက်တွင် တင်မည့် စာသားအပြည့်အစုံ..."
                  className="w-full p-2 border rounded-lg font-myanmar"
                />
              </div>

              <div>
                <label className="font-bold text-stone-700 block mb-1">အင်္ဂလိပ်ဘာသာပြန် (ရွေးချယ်နိုင်သည်)</label>
                <textarea
                  rows={2}
                  value={contentBodyEnglish}
                  onChange={(e) => setContentBodyEnglish(e.target.value)}
                  placeholder="English translation..."
                  className="w-full p-2 border rounded-lg font-sans"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setIsContentModalOpen(false)}
                  className="px-4 py-2 border rounded-xl text-stone-600 hover:bg-stone-50"
                >
                  မလုပ်တော့ပါ
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-600 text-white font-bold rounded-xl shadow hover:bg-amber-700"
                >
                  သိမ်းဆည်းမည်
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
