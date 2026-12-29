'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useApp } from '@/context/AppContext'
import { customersDal } from '@/lib/dal/customers'
import { rentalsDal } from '@/lib/dal/rentals'
import { Customer, Rental } from '@/types/database'
import {
  crmService,
  CustomerCrmProfile,
  CustomerTimelineEvent,
  LoyaltyTierConfig,
  CustomerSegment,
} from '@/lib/crm/crmService'
import {
  MESSAGE_TEMPLATES,
  MessageTemplateType,
  buildBurmeseMessage,
  MessageContext,
} from '@/lib/crm/messageTemplates'
import { buildCustomerBalanceSummary } from '@/lib/utils/customerSummary'
import {
  ChevronLeft,
  User,
  Phone,
  MapPin,
  Calendar,
  Coins,
  ShieldAlert,
  Clock,
  Sparkles,
  Award,
  Crown,
  Star,
  Copy,
  Check,
  Plus,
  FileText,
  MessageSquare,
  Gift,
  Percent,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  ExternalLink,
  Edit2,
  Save,
  X,
} from 'lucide-react'

export default function CustomerProfilePage() {
  const params = useParams()
  const router = useRouter()
  const customerId = params?.id as string

  const { formatCurrency, formatDate, formatNumber } = useApp()
  const [profile, setProfile] = useState<CustomerCrmProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'timeline' | 'rentals' | 'notes'>('timeline')

  // Note editing state
  const [isEditingNotes, setIsEditingNotes] = useState(false)
  const [editedNotes, setEditedNotes] = useState('')
  const [isSavingNotes, setIsSavingNotes] = useState(false)

  // Message template modal state
  const [isMessageModalOpen, setIsMessageModalOpen] = useState(false)
  const [selectedTemplate, setSelectedTemplate] = useState<MessageTemplateType>('rental_confirmation')
  const [selectedRentalId, setSelectedRentalId] = useState<string>('')
  const [copied, setCopied] = useState(false)
  const [copiedBalance, setCopiedBalance] = useState(false)

  useEffect(() => {
    if (!isMessageModalOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMessageModalOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isMessageModalOpen])

  const loadCustomerData = useCallback(async () => {
    if (!customerId) return
    setLoading(true)
    try {
      const crmProf = await crmService.getCustomerCrmProfile(customerId)
      if (crmProf) {
        setProfile(crmProf)
        setEditedNotes(crmProf.customer.notes || '')
        if (crmProf.rentals.length > 0) {
          setSelectedRentalId((prev) => prev || crmProf.rentals[0].id)
        }
      }
    } catch (err) {
      console.error('Failed to load customer profile:', err)
    } finally {
      setLoading(false)
    }
  }, [customerId])

  useEffect(() => {
    loadCustomerData()
  }, [loadCustomerData])

  const handleToggleFlag = async () => {
    if (!profile) return
    await customersDal.toggleFlagCustomer(
      profile.customer.id,
      'ဆိုင်ဝန်ထမ်းမှ မှတ်တမ်းအမှတ်အသား ပြောင်းလဲခဲ့သည်'
    )
    await loadCustomerData()
  }

  const handleCopyBalanceSummary = async () => {
    if (!profile) return
    const text = buildCustomerBalanceSummary({
      customer: profile.customer,
      rentals: profile.rentals,
      formatCurrency,
      formatDate,
    })
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text)
      } else {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      }
      setCopiedBalance(true)
      window.setTimeout(() => setCopiedBalance(false), 2000)
    } catch {
      // Clipboard unavailable in restricted browser context
    }
  }

  const handleSaveNotes = async () => {
    if (!profile) return
    setIsSavingNotes(true)
    try {
      await customersDal.updateCustomer(profile.customer.id, {
        notes: editedNotes.trim() || null,
      })
      setIsEditingNotes(false)
      await loadCustomerData()
    } finally {
      setIsSavingNotes(false)
    }
  }

  // Selected rental for message template context
  const targetRental = profile?.rentals.find((r) => r.id === selectedRentalId) || profile?.rentals[0]

  const messageContext: MessageContext = {
    customerName: profile?.customer.name || '',
    customerPhone: profile?.customer.phone || '',
    rentalId: targetRental?.id,
    itemNames: targetRental?.rental_items?.map((ri) => (ri.item ? ri.item.name : 'ရတနာ')).join('၊ ') || 'ရတနာပစ္စည်းများ',
    pickupDate: targetRental?.pickup_date,
    returnDate: targetRental?.return_date,
    rentalFee: targetRental?.rental_fee,
    advancePaid: targetRental?.advance_paid,
    outstandingBalance: profile?.metrics.outstandingBalance || 0,
    discountPercent: profile?.loyaltyTier.recommendedDiscountPercent,
  }

  const generatedMessage = buildBurmeseMessage(selectedTemplate, messageContext)

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(generatedMessage)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch (err) {
      console.error('Clipboard copy failed:', err)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-3">
        <div className="w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-stone-500 font-myanmar text-sm">ဖောက်သည် အချက်အလက်များ ရှာဖွေနေပါသည်...</p>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-stone-200 shadow-sm space-y-4">
        <User className="w-12 h-12 text-stone-300 mx-auto" />
        <h3 className="text-base font-bold text-stone-800 font-myanmar">ဖောက်သည် ရှာမတွေ့ပါ</h3>
        <p className="text-xs text-stone-500 font-myanmar">ဖျက်ထားပြီးဖြစ်နိုင်သည် သို့မဟုတ် မှားယွင်းနေပါသည်</p>
        <Link
          href="/customers"
          className="inline-flex items-center space-x-1.5 px-4 py-2 bg-stone-900 text-amber-300 rounded-lg text-sm font-myanmar hover:bg-stone-800"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>ဖောက်သည်များ စာရင်းသို့ ပြန်သွားရန်</span>
        </Link>
      </div>
    )
  }

  const { customer, metrics, segment, loyaltyTier, nextTier, rentalsToNextTier, ltvToNextTier, timeline, rentals } = profile

  return (
    <div className="space-y-5 pb-12">
      {/* Top Breadcrumb & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/customers"
          className="inline-flex items-center space-x-1 text-sm font-semibold text-stone-600 hover:text-amber-600 transition font-myanmar"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>ဖောက်သည်များ စာရင်း</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {/* Copy Balance Summary Button */}
          <button
            type="button"
            onClick={handleCopyBalanceSummary}
            aria-label="ဖောက်သည် လက်ကျန်ငွေ စာရင်းချုပ် ကူးယူမည်"
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-white text-stone-800 border border-stone-300 text-xs font-bold font-myanmar hover:bg-stone-50 active:scale-95 transition"
          >
            {copiedBalance ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <Copy className="w-4 h-4 text-amber-700" />
            )}
            <span>{copiedBalance ? 'ကူးယူပြီးပါပြီ' : 'လက်ကျန်စာရင်း ကူးယူမည်'}</span>
          </button>

          {/* Quick Message Templates Modal Button */}
          <button
            type="button"
            onClick={() => setIsMessageModalOpen(true)}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 text-amber-900 border border-amber-400 text-xs font-bold font-myanmar hover:bg-amber-500/20 active:scale-95 transition"
          >
            <MessageSquare className="w-4 h-4 text-amber-700" />
            <span>မက်ဆေ့ခ်ျ ပုံစံတိုများ</span>
          </button>

          {/* New Rental Button */}
          <Link
            href={`/rentals/new?customer_id=${customer.id}`}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-stone-900 text-amber-300 text-xs font-bold font-myanmar hover:bg-stone-800 active:scale-95 transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>အငှားသစ် ဖွင့်ရန်</span>
          </Link>
        </div>
      </div>

      {/* Customer Header Card */}
      <div className="bg-stone-950 text-white rounded-2xl p-5 border border-amber-900/40 shadow-xl relative overflow-hidden">
        {/* Subtle decorative background gradient */}
        <div className="absolute -top-16 -right-16 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start space-x-4">
            <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-300 text-stone-950 flex items-center justify-center font-bold text-2xl shadow-lg border-2 border-amber-400 flex-shrink-0">
              {customer.name.slice(0, 1)}
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold font-myanmar text-amber-100">
                  {customer.name}
                </h1>

                {/* Loyalty Tier Badge */}
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border font-myanmar flex items-center space-x-1 ${loyaltyTier.badgeBg}`}>
                  {loyaltyTier.key === 'platinum' ? <Crown className="w-3.5 h-3.5" /> :
                   loyaltyTier.key === 'gold' ? <Sparkles className="w-3.5 h-3.5" /> :
                   loyaltyTier.key === 'silver' ? <Award className="w-3.5 h-3.5" /> :
                   <Star className="w-3.5 h-3.5" />}
                  <span>{loyaltyTier.label}</span>
                </span>

                {/* Segment Badge */}
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border font-myanmar ${segment.badgeColor}`}>
                  {segment.label}
                </span>

                {customer.flagged && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-500/30 text-rose-300 border border-rose-500/50 flex items-center space-x-1 font-myanmar">
                    <ShieldAlert className="w-3 h-3" />
                    <span>သတိပြုရန် စောင့်ကြည့်စာရင်း</span>
                  </span>
                )}
              </div>

              {/* Phone & Address details */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-300 font-myanmar">
                <a
                  href={`tel:${customer.phone}`}
                  className="flex items-center space-x-1.5 hover:text-amber-300 transition"
                >
                  <Phone className="w-3.5 h-3.5 text-amber-400" />
                  <span>{customer.phone}</span>
                </a>

                {customer.phone2 && (
                  <a
                    href={`tel:${customer.phone2}`}
                    className="flex items-center space-x-1.5 hover:text-amber-300 transition"
                  >
                    <Phone className="w-3.5 h-3.5 text-amber-400" />
                    <span>{customer.phone2} (အပိုဖုန်း)</span>
                  </a>
                )}

                {customer.address && (
                  <span className="flex items-center space-x-1.5 text-stone-400">
                    <MapPin className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                    <span className="line-clamp-1">{customer.address}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Toggle Flag Button */}
          <div className="flex items-center space-x-2 self-start md:self-center">
            <button
              type="button"
              onClick={handleToggleFlag}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold font-myanmar border transition ${
                customer.flagged
                  ? 'bg-rose-950/60 border-rose-600 text-rose-300 hover:bg-rose-900/60'
                  : 'bg-stone-900 border-stone-700 text-stone-300 hover:text-rose-300 hover:border-rose-700'
              }`}
            >
              {customer.flagged ? 'သတိပြုရန် အမှတ်အသား ဖယ်ရှားမည်' : 'သတိပြုရန် အမှတ်အသား ပြုလုပ်မည်'}
            </button>
          </div>
        </div>
      </div>

      {/* Loyalty & Tier Progress Card */}
      <div className="bg-gradient-to-br from-stone-900 to-stone-950 text-white rounded-xl p-4 border border-amber-900/30 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-lg">
            <div className="flex items-center space-x-2">
              <Gift className="w-5 h-5 text-amber-400" />
              <h3 className="font-bold text-sm text-amber-200 font-myanmar">
                သစ္စာရှိဖောက်သည် အဆင့်နှင့် အခွင့်အရေးများ (Loyalty & Benefits)
              </h3>
            </div>
            <p className="text-xs text-stone-400 font-myanmar leading-relaxed">
              {loyaltyTier.benefitsBurmese.join(' • ')}
            </p>
            {loyaltyTier.recommendedDiscountPercent > 0 && (
              <div className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-semibold font-myanmar mt-1">
                <Percent className="w-3.5 h-3.5" />
                <span>{loyaltyTier.recommendedDiscountPercent}% အထူးလျှော့စျေး အကြံပြုခွင့် ရရှိပါသည် (အရောင်းဝန်ထမ်းမှ စိစစ်ထည့်သွင်းရန်)</span>
              </div>
            )}
          </div>

          {/* Progress to next tier */}
          {nextTier ? (
            <div className="bg-stone-950/60 border border-stone-800 rounded-lg p-3 min-w-[240px] space-y-1.5">
              <div className="flex justify-between items-center text-xs font-myanmar">
                <span className="text-stone-400">နောက်တစ်ဆင့်: <strong className="text-amber-300">{nextTier.label}</strong></span>
                <span className="text-amber-400 font-bold">{rentalsToNextTier} ကြိမ် လိုအပ်</span>
              </div>
              <div className="w-full bg-stone-800 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-amber-500 to-yellow-400 h-2 rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, Math.round((metrics.totalRentals / nextTier.minRentals) * 100))}%`,
                  }}
                ></div>
              </div>
              <p className="text-[11px] text-stone-500 font-myanmar text-right">
                ငှားရမ်းမှု {formatNumber(metrics.totalRentals)}/{formatNumber(nextTier.minRentals)} ကြိမ်
              </p>
            </div>
          ) : (
            <div className="bg-purple-950/40 border border-purple-800/60 rounded-lg p-3 min-w-[220px] text-center">
              <span className="text-purple-300 text-xs font-bold font-myanmar flex items-center justify-center space-x-1">
                <Crown className="w-4 h-4 text-purple-400" />
                <span>အမြင့်ဆုံး ပလက်တီနမ်အဆင့် ရောက်ရှိပြီး</span>
              </span>
              <p className="text-[11px] text-stone-400 font-myanmar mt-1">
                VIP သီးသန့် အခွင့်အရေးအားလုံး ရရှိပါသည်
              </p>
            </div>
          )}
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {/* Total Rentals */}
        <div className="bg-white rounded-xl p-3.5 border border-stone-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-medium font-myanmar">ငှားရမ်းမှု အကြိမ်ရေ</span>
            <Calendar className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-bold text-stone-900 font-myanmar">
            {formatNumber(metrics.totalRentals)} <span className="text-xs font-normal text-stone-500">ကြိမ်</span>
          </div>
          <div className="text-[11px] text-stone-400 font-myanmar">
            လက်ရှိငှားရမ်းဆဲ: {formatNumber(metrics.activeRentals)} ကြိမ်
          </div>
        </div>

        {/* Total Paid (LTV) */}
        <div className="bg-white rounded-xl p-3.5 border border-stone-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-medium font-myanmar">စုစုပေါင်း ပေးချေငွေ (LTV)</span>
            <Coins className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-emerald-600 font-myanmar">
            {formatCurrency(metrics.totalPaid)}
          </div>
          <div className="text-[11px] text-stone-400 font-myanmar">
            ဘီလ်ဖွင့်ပြီး: {formatCurrency(metrics.totalBilled)}
          </div>
        </div>

        {/* Outstanding Balance */}
        <div className={`bg-white rounded-xl p-3.5 border shadow-sm space-y-1 ${
          metrics.outstandingBalance > 0 ? 'border-rose-300 bg-rose-50/30' : 'border-stone-200'
        }`}>
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-medium font-myanmar">ပေးရန်ကျန်ငွေ</span>
            <AlertTriangle className={`w-4 h-4 ${metrics.outstandingBalance > 0 ? 'text-rose-600' : 'text-stone-400'}`} />
          </div>
          <div className={`text-lg sm:text-xl font-bold font-myanmar ${
            metrics.outstandingBalance > 0 ? 'text-rose-600' : 'text-stone-900'
          }`}>
            {formatCurrency(metrics.outstandingBalance)}
          </div>
          <div className="text-[11px] font-myanmar text-stone-500">
            {metrics.outstandingBalance > 0 ? 'ကျန်ငွေရှင်းရန် လိုအပ်သည်' : 'ကျန်ငွေ မရှိပါ'}
          </div>
        </div>

        {/* Last Rental Date & Frequency */}
        <div className="bg-white rounded-xl p-3.5 border border-stone-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-medium font-myanmar">နောက်ဆုံးငှားရမ်းသည့်ရက်</span>
            <Clock className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-sm font-bold text-stone-900 font-myanmar">
            {metrics.lastRentalDate ? formatDate(metrics.lastRentalDate) : 'မရှိသေးပါ'}
          </div>
          <div className="text-[11px] text-stone-400 font-myanmar">
            {metrics.daysSinceLastRental !== null 
              ? `လွန်ခဲ့သော (${formatNumber(metrics.daysSinceLastRental)}) ရက်က` 
              : 'ငှားရမ်းမှု မရှိသေးပါ'}
          </div>
        </div>
      </div>

      {/* Customer Notes Card */}
      <div className="bg-white rounded-xl p-4 border border-stone-200 shadow-sm space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <FileText className="w-4 h-4 text-amber-600" />
            <h3 className="text-sm font-bold text-stone-900 font-myanmar">ဖောက်သည် မှတ်စု (Internal Notes)</h3>
          </div>
          {!isEditingNotes ? (
            <button
              type="button"
              onClick={() => setIsEditingNotes(true)}
              className="flex items-center space-x-1 text-xs font-semibold text-stone-600 hover:text-amber-600 font-myanmar"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>ပြင်ဆင်ရန်</span>
            </button>
          ) : (
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => {
                  setEditedNotes(customer.notes || '')
                  setIsEditingNotes(false)
                }}
                className="px-2 py-1 text-xs text-stone-500 hover:text-stone-800 font-myanmar"
              >
                မလုပ်တော့ပါ
              </button>
              <button
                type="button"
                onClick={handleSaveNotes}
                disabled={isSavingNotes}
                className="flex items-center space-x-1 px-3 py-1 bg-amber-500 text-stone-950 font-bold rounded-lg text-xs font-myanmar hover:bg-amber-400 active:scale-95 transition"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSavingNotes ? 'သိမ်းနေသည်...' : 'သိမ်းဆည်းမည်'}</span>
              </button>
            </div>
          )}
        </div>

        {isEditingNotes ? (
          <textarea
            value={editedNotes}
            onChange={(e) => setEditedNotes(e.target.value)}
            rows={3}
            placeholder="ဖောက်သည်နှင့် ပတ်သက်သည့် အထူးအချက်များ၊ သတိပြုရန်များကို ဤနေရာတွင် ရေးမှတ်ပါ..."
            className="w-full text-xs font-myanmar p-2.5 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        ) : (
          <p className="text-xs text-stone-600 font-myanmar leading-relaxed">
            {customer.notes || 'မှတ်စု ရေးသားထားခြင်း မရှိသေးပါ။'}
          </p>
        )}
      </div>

      {/* Tabs: Timeline vs Rentals History */}
      <div className="space-y-3">
        <div className="flex items-center space-x-2 border-b border-stone-200">
          <button
            type="button"
            onClick={() => setActiveTab('timeline')}
            className={`pb-2.5 px-3 text-sm font-bold font-myanmar transition border-b-2 ${
              activeTab === 'timeline'
                ? 'border-amber-600 text-amber-700'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            လှုပ်ရှားမှု မှတ်တမ်းအကျဉ်း ({formatNumber(timeline.length)})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rentals')}
            className={`pb-2.5 px-3 text-sm font-bold font-myanmar transition border-b-2 ${
              activeTab === 'rentals'
                ? 'border-amber-600 text-amber-700'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            ငှားရမ်းမှု မှတ်တမ်းများ ({formatNumber(rentals.length)})
          </button>
        </div>

        {/* Tab 1: Timeline */}
        {activeTab === 'timeline' && (
          <div className="bg-white rounded-xl p-4 sm:p-5 border border-stone-200 shadow-sm space-y-4">
            {timeline.length === 0 ? (
              <p className="text-xs text-stone-400 font-myanmar text-center py-6">လှုပ်ရှားမှု မှတ်တမ်း မရှိသေးပါ</p>
            ) : (
              <div className="relative pl-6 space-y-6 before:content-[''] before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-stone-200">
                {timeline.map((evt) => {
                  const isBooking = evt.type === 'rental_booked'
                  const isPayment = evt.type === 'payment_made'
                  const isPickup = evt.type === 'rental_picked_up'
                  const isReturn = evt.type === 'rental_returned'
                  const isFlag = evt.type === 'flag_changed'

                  return (
                    <div key={evt.id} className="relative group">
                      {/* Timeline Node Dot */}
                      <div
                        className={`absolute -left-6 top-0.5 w-5 h-5 rounded-full border-2 border-white flex items-center justify-center shadow-sm ${
                          isPayment
                            ? 'bg-emerald-500 text-white'
                            : isReturn
                            ? 'bg-blue-500 text-white'
                            : isPickup
                            ? 'bg-amber-500 text-white'
                            : isFlag
                            ? 'bg-rose-500 text-white'
                            : 'bg-stone-700 text-white'
                        }`}
                      >
                        {isPayment ? (
                          <Coins className="w-2.5 h-2.5" />
                        ) : isReturn ? (
                          <CheckCircle2 className="w-2.5 h-2.5" />
                        ) : isPickup ? (
                          <Clock className="w-2.5 h-2.5" />
                        ) : (
                          <Calendar className="w-2.5 h-2.5" />
                        )}
                      </div>

                      <div className="bg-stone-50 hover:bg-amber-50/40 transition rounded-lg p-3 border border-stone-200/80 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-stone-900 font-myanmar">{evt.title}</span>
                          <span className="text-[11px] text-stone-400 font-myanmar">
                            {formatDate(evt.date)}
                          </span>
                        </div>
                        <p className="text-xs text-stone-600 font-myanmar">{evt.description}</p>
                        {evt.rentalId && (
                          <Link
                            href={`/rentals/${evt.rentalId}`}
                            className="inline-flex items-center space-x-1 text-[11px] text-amber-700 hover:text-amber-800 font-myanmar font-semibold pt-1"
                          >
                            <span>အသေးစိတ် ကြည့်ရှုရန်</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Rentals List */}
        {activeTab === 'rentals' && (
          <div className="space-y-3">
            {rentals.length === 0 ? (
              <div className="bg-white rounded-xl p-8 text-center border border-stone-200">
                <p className="text-xs text-stone-400 font-myanmar">ငှားရမ်းမှု မှတ်တမ်း မရှိသေးပါ</p>
              </div>
            ) : (
              rentals.map((r) => {
                let paidForRental = 0
                if (r.payments && Array.isArray(r.payments)) {
                  paidForRental = r.payments.reduce((sum, p) => sum + (p.deleted_at ? 0 : Number(p.amount) || 0), 0)
                } else {
                  paidForRental = Number(r.advance_paid) || 0
                }
                const balance = Math.max(0, Number(r.rental_fee) - paidForRental)

                return (
                  <div
                    key={r.id}
                    className="bg-white rounded-xl p-4 border border-stone-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-amber-300 transition"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center space-x-2">
                        <span className="font-mono text-xs font-bold text-stone-600">
                          #{r.id.slice(0, 8)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold font-myanmar ${
                            r.status === 'returned'
                              ? 'bg-blue-100 text-blue-800'
                              : r.status === 'picked_up'
                              ? 'bg-amber-100 text-amber-800'
                              : r.status === 'booked'
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-stone-100 text-stone-700'
                          }`}
                        >
                          {r.status === 'returned'
                            ? 'ပြန်အပ်ပြီး'
                            : r.status === 'picked_up'
                            ? 'ယူသွားဆဲ'
                            : r.status === 'booked'
                            ? 'ဘွတ်ကင်'
                            : r.status}
                        </span>
                        {balance > 0 && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold font-myanmar bg-rose-100 text-rose-800">
                            ကျန်ငွေ {formatCurrency(balance)}
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-stone-600 font-myanmar flex items-center space-x-2">
                        <span>ရက်စွဲ: {formatDate(r.pickup_date)} မှ {formatDate(r.return_date)} အထိ</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end space-x-4 border-t sm:border-t-0 pt-2 sm:pt-0">
                      <div className="text-right">
                        <div className="text-xs text-stone-400 font-myanmar">ငှားရမ်းခ</div>
                        <div className="text-sm font-bold text-stone-900 font-myanmar">
                          {formatCurrency(r.rental_fee)}
                        </div>
                      </div>

                      <Link
                        href={`/rentals/${r.id}`}
                        className="px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-amber-100 text-stone-800 hover:text-amber-900 text-xs font-bold font-myanmar transition"
                      >
                        ကြည့်ရှုရန်
                      </Link>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        )}
      </div>

      {/* Message Templates Drawer / Modal */}
      {isMessageModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ဖောက်သည် ဆက်သွယ်ရေး မက်ဆေ့ခ်ျ ပုံစံတိုများ"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-sm animate-fade-in"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-stone-200 space-y-4 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center space-x-2">
                <MessageSquare className="w-5 h-5 text-amber-600" />
                <h3 className="font-bold text-base text-stone-900 font-myanmar">
                  ဖောက်သည် ဆက်သွယ်ရေး မက်ဆေ့ခ်ျ ပုံစံတိုများ
                </h3>
              </div>
              <button
                type="button"
                aria-label="ပိတ်ရန်"
                onClick={() => setIsMessageModalOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Template Selector Pills */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-700 font-myanmar">မက်ဆေ့ခ်ျ အမျိုးအစား ရွေးချယ်ပါ -</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {(Object.keys(MESSAGE_TEMPLATES) as MessageTemplateType[]).map((tKey) => {
                  const t = MESSAGE_TEMPLATES[tKey]
                  const isSelected = selectedTemplate === tKey
                  return (
                    <button
                      key={tKey}
                      type="button"
                      onClick={() => setSelectedTemplate(tKey)}
                      className={`p-2 rounded-lg text-left text-xs font-myanmar border transition ${
                        isSelected
                          ? 'bg-amber-50 border-amber-500 text-amber-900 font-bold shadow-sm'
                          : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      <div>{t.title}</div>
                      <div className="text-[10px] text-stone-500 font-normal line-clamp-1">{t.description}</div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Rental Selection dropdown if customer has rentals */}
            {rentals.length > 0 && (
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-700 font-myanmar">ချိတ်ဆက်မည့် အငှားမှတ်တမ်း -</label>
                <select
                  value={selectedRentalId}
                  onChange={(e) => setSelectedRentalId(e.target.value)}
                  className="w-full text-xs font-myanmar p-2 rounded-lg border border-stone-300 bg-white"
                >
                  {rentals.map((r) => (
                    <option key={r.id} value={r.id}>
                      #{r.id.slice(0, 8)} ({formatDate(r.pickup_date)} မှ {formatDate(r.return_date)} အထိ - {formatCurrency(r.rental_fee)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Live Message Preview Box */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-stone-700 font-myanmar">မက်ဆေ့ခ်ျ အစမ်းကြည့်ရှုချက် -</label>
                <span className="text-[11px] text-stone-400 font-myanmar">SMS / Viber / Telegram သို့ ကူးယူနိုင်ပါသည်</span>
              </div>
              <div className="bg-stone-900 text-amber-100 rounded-xl p-3.5 text-xs font-myanmar leading-relaxed whitespace-pre-wrap border border-amber-900/40 select-all font-mono">
                {generatedMessage}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-2 border-t">
              <span className="text-[11px] text-stone-500 font-myanmar">
                အလိုအလျောက် ပေးပို့ခြင်းမရှိပါ (ကူးယူပြီး လိုအပ်သလို ပေးပို့နိုင်ပါသည်)
              </span>

              <button
                type="button"
                onClick={handleCopyMessage}
                className="flex items-center space-x-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-amber-500 to-yellow-400 text-stone-950 font-bold text-xs font-myanmar shadow-md hover:from-amber-400 hover:to-yellow-300 active:scale-95 transition"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-950" />
                    <span>ကူးယူပြီးပါပြီ!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-stone-950" />
                    <span>မက်ဆေ့ခ်ျ ကူးယူမည်</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
