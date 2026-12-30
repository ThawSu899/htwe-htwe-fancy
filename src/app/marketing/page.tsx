'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useApp } from '@/context/AppContext'
import { mm } from '@/lib/i18n/mm'
import { copyTextToClipboard } from '@/lib/utils/clipboard'
import {
  computeMarketingDashboardKPIs,
  generateMarketingCalendarEvents,
  MarketingDashboardKPIs,
  CampaignPerformanceStats,
  MarketingCalendarEvent,
  generateCampaignPerformanceCsv,
  generatePromotionUsageCsv,
} from '@/lib/marketing/marketingService'
import { marketingDal } from '@/lib/dal/marketing'
import { rentalsDal } from '@/lib/dal/rentals'
import { customersDal } from '@/lib/dal/customers'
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
import { CampaignModal, PromotionModal, ContentModal } from '@/components/marketing/MarketingModals'
import {
  MarketingCampaignsTab,
  MarketingPromotionsTab,
  MarketingCalendarTab,
  MarketingContentTab,
  MarketingTargetingTab,
} from '@/components/marketing/MarketingTabs'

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
      const [campaigns, allPromos, allUsages, allContents, rentals, customers] = await Promise.all([
        marketingDal.getCampaigns(),
        marketingDal.getPromotions(true),
        marketingDal.getPromotionUsages(),
        marketingDal.getMarketingContents(),
        rentalsDal.getRentals(),
        customersDal.getCustomers(),
      ])
      setKpis(computeMarketingDashboardKPIs(campaigns, allPromos, allUsages, rentals, customers))
      setCalendarEvents(generateMarketingCalendarEvents(campaigns, allPromos, allContents))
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
      await copyTextToClipboard(text)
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
            type="button"
            onClick={handleDownloadCampaignCsv}
            className="flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-300 border border-amber-900/40 text-xs font-bold font-myanmar shadow active:scale-95 transition"
            title="ကမ်ပိန်း စွမ်းဆောင်ရည် CSV ဒေါင်းလုဒ်"
          >
            <Download className="w-3.5 h-3.5" />
            <span>ကမ်ပိန်း CSV</span>
          </button>

          {/* New Campaign Button */}
          <button
            type="button"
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
          type="button"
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
          type="button"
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
          type="button"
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
          type="button"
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
          type="button"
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

      {activeTab === 'campaigns' && (
        <MarketingCampaignsTab
          totalCampaigns={kpis?.totalCampaigns || 0}
          campaignStatusFilter={campaignStatusFilter}
          setCampaignStatusFilter={setCampaignStatusFilter}
          filteredCampaigns={filteredCampaigns}
          formatNumber={formatNumber}
          formatCurrency={formatCurrency}
          onEditCampaign={(campaign) => {
            setEditingCampaign(campaign)
            setCampName(campaign.name)
            setCampCode(campaign.code)
            setCampDesc(campaign.description || '')
            setCampStartDate(campaign.start_date)
            setCampEndDate(campaign.end_date)
            setCampBudget(campaign.budget)
            setCampStatus(campaign.status)
            setCampObjectives(campaign.objectives || '')
            setIsCampaignModalOpen(true)
          }}
        />
      )}

      {activeTab === 'promotions' && (
        <MarketingPromotionsTab
          promotions={promotions}
          formatCurrency={formatCurrency}
          formatNumber={formatNumber}
          onDownloadUsageCsv={handleDownloadUsageCsv}
          onOpenNewPromo={() => {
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
          onTogglePromoActive={async (p) => {
            await marketingDal.updatePromotion(p.id, { is_active: !p.is_active })
            await loadData()
          }}
        />
      )}

      {activeTab === 'calendar' && (
        <MarketingCalendarTab calendarEvents={calendarEvents} formatNumber={formatNumber} />
      )}

      {activeTab === 'content' && (
        <MarketingContentTab
          contents={contents}
          copiedContentId={copiedContentId}
          onOpenNewContent={() => {
            setContentTitle('')
            setContentPlatform('facebook')
            setContentBodyBurmese('')
            setContentBodyEnglish('')
            setContentStatus('published')
            setContentScheduledDate(new Date().toISOString().slice(0, 10))
            setIsContentModalOpen(true)
          }}
          onCopyContent={handleCopyContent}
        />
      )}

      {activeTab === 'targeting' && <MarketingTargetingTab />}

      <CampaignModal
        isOpen={isCampaignModalOpen}
        editingCampaign={editingCampaign}
        campName={campName}
        campCode={campCode}
        campStatus={campStatus}
        campStartDate={campStartDate}
        campEndDate={campEndDate}
        campBudget={campBudget}
        campDesc={campDesc}
        setCampName={setCampName}
        setCampCode={setCampCode}
        setCampStatus={setCampStatus}
        setCampStartDate={setCampStartDate}
        setCampEndDate={setCampEndDate}
        setCampBudget={setCampBudget}
        setCampDesc={setCampDesc}
        onClose={() => setIsCampaignModalOpen(false)}
        onSubmit={handleSaveCampaign}
      />

      <PromotionModal
        isOpen={isPromoModalOpen}
        promoCode={promoCode}
        promoDiscountType={promoDiscountType}
        promoTitle={promoTitle}
        promoDiscountValue={promoDiscountValue}
        promoMinFee={promoMinFee}
        promoStartDate={promoStartDate}
        promoEndDate={promoEndDate}
        promoAllowStacking={promoAllowStacking}
        setPromoCode={setPromoCode}
        setPromoDiscountType={setPromoDiscountType}
        setPromoTitle={setPromoTitle}
        setPromoDiscountValue={setPromoDiscountValue}
        setPromoMinFee={setPromoMinFee}
        setPromoStartDate={setPromoStartDate}
        setPromoEndDate={setPromoEndDate}
        setPromoAllowStacking={setPromoAllowStacking}
        onClose={() => setIsPromoModalOpen(false)}
        onSubmit={handleSavePromotion}
      />

      <ContentModal
        isOpen={isContentModalOpen}
        contentPlatform={contentPlatform}
        contentStatus={contentStatus}
        contentTitle={contentTitle}
        contentBodyBurmese={contentBodyBurmese}
        contentBodyEnglish={contentBodyEnglish}
        setContentPlatform={setContentPlatform}
        setContentStatus={setContentStatus}
        setContentTitle={setContentTitle}
        setContentBodyBurmese={setContentBodyBurmese}
        setContentBodyEnglish={setContentBodyEnglish}
        onClose={() => setIsContentModalOpen(false)}
        onSubmit={handleSaveContent}
      />
    </div>
  )
}
