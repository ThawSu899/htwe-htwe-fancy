'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useApp } from '@/context/AppContext'
import { downloadCsvFile, generateCustomersCsv } from '@/lib/utils/csv'
import { copyTextToClipboard } from '@/lib/utils/clipboard'
import { mm } from '@/lib/i18n/mm'
import { customersDal } from '@/lib/dal/customers'
import { rentalsDal } from '@/lib/dal/rentals'
import { itemsDal } from '@/lib/dal/items'
import { Customer, Rental } from '@/types/database'
import {
  crmService,
  CustomerCrmProfile,
  CustomerSegmentKey,
  CUSTOMER_SEGMENTS,
  CrmAnalyticsKPIs,
} from '@/lib/crm/crmService'
import {
  MESSAGE_TEMPLATES,
  MessageTemplateType,
  buildBurmeseMessage,
  MessageContext,
} from '@/lib/crm/messageTemplates'
import {
  Search,
  Phone,
  ShieldAlert,
  Plus,
  User,
  History,
  X,
  Flag,
  MapPin,
  Crown,
  Sparkles,
  Award,
  Star,
  Coins,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  MessageSquare,
  Copy,
  Check,
  TrendingUp,
  Users,
  ChevronRight,
  Download,
} from 'lucide-react'

export default function CustomersPage() {
  const { formatCurrency, formatDate, formatNumber } = useApp()
  const [profiles, setProfiles] = useState<CustomerCrmProfile[]>([])
  const [analytics, setAnalytics] = useState<CrmAnalyticsKPIs | null>(null)
  const [loading, setLoading] = useState(true)

  const [searchPhone, setSearchPhone] = useState('')
  const [selectedSegment, setSelectedSegment] = useState<CustomerSegmentKey | 'all'>('all')
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null)

  // Add customer modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [phone2, setPhone2] = useState('')
  const [address, setAddress] = useState('')
  const [notes, setNotes] = useState('')

  // Quick Message modal
  const [isMessageModalOpen, setIsMessageModalOpen] = useState(false)
  const [selectedTemplate, setSelectedTemplate] = useState<MessageTemplateType>('rental_confirmation')
  const [copied, setCopied] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [profData, analData] = await Promise.all([
        crmService.getAllCustomerCrmProfiles(),
        crmService.getCrmAnalytics(),
      ])
      setProfiles(profData)
      setAnalytics(analData)
      if (profData.length > 0) {
        setSelectedCustomerId((prev) => prev || profData[0].customer.id)
      }
    } catch (err) {
      console.error('Failed to load CRM customer data:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    if (!isAddModalOpen && !isMessageModalOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setIsAddModalOpen(false)
      setIsMessageModalOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isAddModalOpen, isMessageModalOpen])

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name || !phone) return

    const created = await customersDal.createCustomer({
      name: name.trim(),
      phone: phone.trim(),
      phone2: phone2.trim() || null,
      address: address.trim() || null,
      notes: notes.trim() || null,
      flagged: false,
    })

    setIsAddModalOpen(false)
    setName('')
    setPhone('')
    setPhone2('')
    setAddress('')
    setNotes('')
    await loadData()
    setSelectedCustomerId(created.id)
  }

  const handleToggleFlag = async (id: string) => {
    await customersDal.toggleFlagCustomer(id, 'ဆိုင်ဝန်ထမ်းမှ မှတ်တမ်းအမှတ်အသား ပြောင်းလဲခဲ့သည်')
    await loadData()
  }

  // Filter profiles by search query and segment
  const filteredProfiles = profiles.filter((p) => {
    const matchesSearch =
      p.customer.name.toLowerCase().includes(searchPhone.toLowerCase()) ||
      p.customer.phone.includes(searchPhone) ||
      (p.customer.phone2 && p.customer.phone2.includes(searchPhone))

    const matchesSegment =
      selectedSegment === 'all' || p.segment.key === selectedSegment

    return matchesSearch && matchesSegment
  })

  const selectedProfile = profiles.find((p) => p.customer.id === selectedCustomerId) || filteredProfiles[0] || null

  // Message template context for selected customer
  const targetRental = selectedProfile?.rentals[0]
  const messageContext: MessageContext = {
    customerName: selectedProfile?.customer.name || '',
    customerPhone: selectedProfile?.customer.phone || '',
    rentalId: targetRental?.id,
    itemNames: targetRental?.rental_items?.map((ri) => (ri.item ? ri.item.name : 'ရတနာ')).join('၊ ') || 'ရတနာပစ္စည်းများ',
    pickupDate: targetRental?.pickup_date,
    returnDate: targetRental?.return_date,
    rentalFee: targetRental?.rental_fee,
    advancePaid: targetRental?.advance_paid,
    outstandingBalance: selectedProfile?.metrics.outstandingBalance || 0,
    discountPercent: selectedProfile?.loyaltyTier.recommendedDiscountPercent,
  }

  const generatedMessage = buildBurmeseMessage(selectedTemplate, messageContext)

  const handleCopyMessage = async () => {
    try {
      await copyTextToClipboard(generatedMessage)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch (err) {
      console.error('Clipboard copy failed:', err)
    }
  }

  return (
    <div className="space-y-4 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <div className="flex items-center space-x-2">
            <h2 className="text-xl font-bold text-stone-900 font-myanmar">
              {mm.customers.title} & CRM
            </h2>
            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 font-myanmar">
              {formatNumber(profiles.length)} ဦး
            </span>
          </div>
          <p className="text-xs text-stone-500 font-myanmar">
            ဖောက်သည် ဆက်ဆံရေး၊ သစ္စာရှိမှုအဆင့်များနှင့် ငှားရမ်းမှုမှတ်တမ်းများ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Export Filtered Customers CSV */}
          <button
            type="button"
            onClick={() => {
              const csv = generateCustomersCsv(filteredProfiles)
              downloadCsvFile(csv, `HtweHtwe_Customers_${new Date().toISOString().slice(0, 10)}.csv`)
            }}
            aria-label="ဖောက်သည်စာရင်း CSV ထုတ်မည်"
            className="px-3 py-1.5 border border-stone-300 rounded-xl text-xs font-semibold bg-white text-stone-700 hover:bg-stone-50 flex items-center space-x-1.5 shadow-sm active:scale-95 transition"
          >
            <Download className="w-3.5 h-3.5 text-stone-600" />
            <span className="font-myanmar">CSV ထုတ်မည်</span>
          </button>

          {/* Link to Analytics page */}
          <Link
            href="/customers/analytics"
            className="px-3 py-1.5 bg-stone-900 hover:bg-stone-800 text-amber-300 rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow active:scale-95 transition font-myanmar border border-amber-900/40"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>CRM သုံးသပ်ချက်များ</span>
          </Link>

          {/* Add Customer Button */}
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1 shadow active:scale-95 transition"
          >
            <Plus className="w-4 h-4" />
            <span className="font-myanmar">ဖောက်သည်အသစ်</span>
          </button>
        </div>
      </div>

      {/* CRM Overview Summary KPI Bar */}
      {analytics && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          <div className="bg-stone-950 text-white rounded-xl p-3 border border-amber-900/40 shadow-sm flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] text-stone-400 font-myanmar">စုစုပေါင်း ဖောက်သည်</div>
              <div className="text-base font-bold text-amber-100 font-myanmar">
                {formatNumber(analytics.totalCustomers)} <span className="text-[11px] font-normal text-stone-400">ဦး</span>
              </div>
            </div>
          </div>

          <div className="bg-stone-950 text-white rounded-xl p-3 border border-amber-900/40 shadow-sm flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-yellow-500/20 text-yellow-400 flex items-center justify-center">
              <Crown className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] text-stone-400 font-myanmar">VIP ဖောက်သည်များ</div>
              <div className="text-base font-bold text-yellow-300 font-myanmar">
                {formatNumber(analytics.vipCount)} <span className="text-[11px] font-normal text-stone-400">ဦး</span>
              </div>
            </div>
          </div>

          <div className="bg-stone-950 text-white rounded-xl p-3 border border-amber-900/40 shadow-sm flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] text-stone-400 font-myanmar">ကျန်ငွေရှိ ဖောက်သည်</div>
              <div className="text-base font-bold text-rose-300 font-myanmar">
                {formatNumber(analytics.outstandingCustomersCount)} <span className="text-[11px] font-normal text-stone-400">ဦး</span>
              </div>
            </div>
          </div>

          <div className="bg-stone-950 text-white rounded-xl p-3 border border-amber-900/40 shadow-sm flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] text-stone-400 font-myanmar">ပြန်လည်ငှားရမ်းမှုနှုန်း</div>
              <div className="text-base font-bold text-emerald-300 font-myanmar">
                {formatNumber(analytics.repeatRentalRate)}%
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Customer Segmentation Filter Pills */}
      <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 text-xs font-myanmar">
        <button
          type="button"
          onClick={() => setSelectedSegment('all')}
          className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
            selectedSegment === 'all'
              ? 'bg-stone-900 text-amber-300 border-amber-500/50 shadow-sm'
              : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
          }`}
        >
          အားလုံး ({formatNumber(profiles.length)})
        </button>

        <button
          type="button"
          onClick={() => setSelectedSegment('vip')}
          className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
            selectedSegment === 'vip'
              ? 'bg-amber-500 text-stone-950 border-amber-600 shadow-sm'
              : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
          }`}
        >
          ⭐ VIP ဖောက်သည် ({formatNumber(profiles.filter((p) => p.segment.key === 'vip').length)})
        </button>

        <button
          type="button"
          onClick={() => setSelectedSegment('regular')}
          className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
            selectedSegment === 'regular'
              ? 'bg-blue-600 text-white border-blue-700 shadow-sm'
              : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
          }`}
        >
          ပုံမှန် ({formatNumber(profiles.filter((p) => p.segment.key === 'regular').length)})
        </button>

        <button
          type="button"
          onClick={() => setSelectedSegment('new')}
          className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
            selectedSegment === 'new'
              ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
              : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
          }`}
        >
          ဖောက်သည်သစ် ({formatNumber(profiles.filter((p) => p.segment.key === 'new').length)})
        </button>

        <button
          type="button"
          onClick={() => setSelectedSegment('outstanding')}
          className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
            selectedSegment === 'outstanding'
              ? 'bg-rose-600 text-white border-rose-700 shadow-sm'
              : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
          }`}
        >
          ⚠️ ကျန်ငွေရှိသူ ({formatNumber(profiles.filter((p) => p.segment.key === 'outstanding').length)})
        </button>

        <button
          type="button"
          onClick={() => setSelectedSegment('inactive')}
          className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
            selectedSegment === 'inactive'
              ? 'bg-stone-700 text-white border-stone-800 shadow-sm'
              : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
          }`}
        >
          ရက်ကြာသူ ({formatNumber(profiles.filter((p) => p.segment.key === 'inactive').length)})
        </button>
      </div>

      {/* Search Bar */}
      <div className="relative bg-white rounded-xl border border-stone-200 shadow-sm">
        <Search className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
        <input
          type="text"
          placeholder="ဖုန်းနံပါတ် သို့မဟုတ် ဖောက်သည်အမည်ဖြင့် ရှာပါ..."
          value={searchPhone}
          onChange={(e) => setSearchPhone(e.target.value)}
          className="w-full pl-9 pr-3 py-2 text-xs rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 font-myanmar"
        />
      </div>

      {/* Customer 2-Column Grid */}
      <div className="grid md:grid-cols-5 gap-3">
        {/* Customer List (Left 2 cols) */}
        <div className="md:col-span-2 space-y-2 max-h-[540px] overflow-y-auto pr-1">
          {filteredProfiles.length === 0 ? (
            <div className="p-6 text-center bg-white rounded-xl border border-stone-200 text-xs text-stone-400 font-myanmar">
              ရှာဖွေမှုနှင့် ကိုက်ညီသော ဖောက်သည် မတွေ့ပါ
            </div>
          ) : (
            filteredProfiles.map((p) => {
              const isSelected = selectedProfile?.customer.id === p.customer.id
              const { customer, metrics, segment, loyaltyTier } = p

              return (
                <div
                  key={customer.id}
                  onClick={() => setSelectedCustomerId(customer.id)}
                  className={`p-3 rounded-xl border cursor-pointer transition ${
                    isSelected
                      ? 'border-amber-600 bg-amber-50/90 shadow-sm'
                      : 'border-stone-200 bg-white hover:bg-stone-50'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start space-x-2.5">
                      <div className="w-8 h-8 rounded-full bg-stone-900 text-amber-300 font-bold flex items-center justify-center text-xs flex-shrink-0 mt-0.5">
                        {customer.name.slice(0, 1)}
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex items-center space-x-1.5 flex-wrap">
                          <h4 className="text-xs font-bold text-stone-900 font-myanmar">
                            {customer.name}
                          </h4>
                          {/* Segment tag */}
                          <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold font-myanmar border ${segment.badgeColor}`}>
                            {segment.label}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-500 font-sans">{customer.phone}</p>
                        
                        <div className="flex items-center space-x-2 text-[10px] text-stone-400 font-myanmar pt-0.5">
                          <span>အငှား: {formatNumber(metrics.totalRentals)} ကြိမ်</span>
                          {metrics.outstandingBalance > 0 && (
                            <span className="text-rose-600 font-bold">
                              • ကျန်ငွေ: {formatCurrency(metrics.outstandingBalance)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end space-y-1">
                      {customer.flagged && (
                        <span className="p-1 rounded-md bg-red-100 text-red-700 font-myanmar" title="သတိပြုရမည့် ဖောက်သည်">
                          <ShieldAlert className="w-3.5 h-3.5 text-red-600" />
                        </span>
                      )}

                      {/* Loyalty Badge Mini */}
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border font-myanmar ${loyaltyTier.badgeBg}`}>
                        {loyaltyTier.label.split(' ')[0]}
                      </span>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Selected Customer Details & History (Right 3 cols) */}
        <div className="md:col-span-3">
          {selectedProfile ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-4">
              {/* Profile Card Header */}
              <div className="flex items-start justify-between border-b pb-3 gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-stone-900 font-myanmar">
                      {selectedProfile.customer.name}
                    </h3>

                    {/* Loyalty Tier Badge */}
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold border font-myanmar ${selectedProfile.loyaltyTier.badgeBg}`}>
                      {selectedProfile.loyaltyTier.label}
                    </span>

                    {/* Segment Badge */}
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold border font-myanmar ${selectedProfile.segment.badgeColor}`}>
                      {selectedProfile.segment.label}
                    </span>

                    {selectedProfile.customer.flagged && (
                      <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold font-myanmar">
                        သတိပြုရန်
                      </span>
                    )}
                  </div>

                  <div className="flex items-center space-x-2 text-xs text-stone-600 font-sans">
                    <a
                      href={`tel:${selectedProfile.customer.phone}`}
                      className="flex items-center space-x-1 text-emerald-700 font-semibold hover:underline"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>{selectedProfile.customer.phone}</span>
                    </a>
                    {selectedProfile.customer.phone2 && (
                      <span>• {selectedProfile.customer.phone2}</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center space-x-1.5">
                  <button
                    type="button"
                    onClick={() => handleToggleFlag(selectedProfile.customer.id)}
                    className={`p-1.5 rounded-lg border text-xs font-myanmar flex items-center space-x-1 active:scale-95 transition ${
                      selectedProfile.customer.flagged
                        ? 'bg-stone-100 text-stone-700 border-stone-300'
                        : 'bg-red-50 text-red-700 border-red-300'
                    }`}
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>{selectedProfile.customer.flagged ? 'Flag ဖြုတ်မည်' : 'Flag မှတ်မည်'}</span>
                  </button>
                </div>
              </div>

              {/* Action Buttons: View Profile & Timeline + Quick Message */}
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href={`/customers/${selectedProfile.customer.id}`}
                  className="flex items-center justify-center space-x-1.5 py-2 px-3 bg-stone-900 text-amber-300 rounded-xl text-xs font-bold font-myanmar hover:bg-stone-800 transition active:scale-95 shadow-sm"
                >
                  <User className="w-3.5 h-3.5" />
                  <span>ကိုယ်ရေးနှင့် လှုပ်ရှားမှုအပြည့်အစုံ</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>

                <button
                  type="button"
                  onClick={() => setIsMessageModalOpen(true)}
                  className="flex items-center justify-center space-x-1.5 py-2 px-3 bg-amber-50 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold font-myanmar hover:bg-amber-100 transition active:scale-95"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-amber-700" />
                  <span>မက်ဆေ့ခ်ျ ပုံစံတို ထုတ်ရန်</span>
                </button>
              </div>

              {/* Financial Snapshot */}
              <div className="grid grid-cols-3 gap-2 bg-stone-50 rounded-xl p-2.5 border border-stone-200 text-center">
                <div>
                  <div className="text-[10px] text-stone-500 font-myanmar">ငှားရမ်းမှု</div>
                  <div className="text-xs font-bold text-stone-900 font-myanmar">
                    {formatNumber(selectedProfile.metrics.totalRentals)} ကြိမ်
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-stone-500 font-myanmar">စုစုပေါင်းပေးချေငွေ (LTV)</div>
                  <div className="text-xs font-bold text-emerald-600 font-myanmar">
                    {formatCurrency(selectedProfile.metrics.totalPaid)}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-stone-500 font-myanmar">ပေးရန်ကျန်ငွေ</div>
                  <div className={`text-xs font-bold font-myanmar ${
                    selectedProfile.metrics.outstandingBalance > 0 ? 'text-rose-600' : 'text-stone-700'
                  }`}>
                    {formatCurrency(selectedProfile.metrics.outstandingBalance)}
                  </div>
                </div>
              </div>

              {selectedProfile.customer.address && (
                <div className="flex items-start space-x-1.5 text-xs text-stone-600 font-myanmar">
                  <MapPin className="w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
                  <span>{selectedProfile.customer.address}</span>
                </div>
              )}

              {selectedProfile.customer.notes && (
                <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200 text-xs text-stone-700 font-myanmar">
                  <span className="font-semibold text-stone-500">မှတ်ချက်: </span>
                  {selectedProfile.customer.notes}
                </div>
              )}

              {/* Rental History snippet */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-stone-800 font-myanmar flex items-center space-x-1.5">
                    <History className="w-4 h-4 text-amber-600" />
                    <span>ငှားရမ်းမှု မှတ်တမ်းများ ({formatNumber(selectedProfile.rentals.length)} ကြိမ်)</span>
                  </h4>

                  <Link
                    href={`/rentals/new?customer_id=${selectedProfile.customer.id}`}
                    className="text-xs text-amber-700 hover:text-amber-800 font-bold font-myanmar flex items-center space-x-0.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>အငှားသစ်</span>
                  </Link>
                </div>

                {selectedProfile.rentals.length === 0 ? (
                  <p className="text-xs text-stone-400 font-myanmar py-2">
                    {mm.customers.noHistory}
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {selectedProfile.rentals.map((r) => {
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
                          className="bg-stone-50 p-2.5 rounded-xl border border-stone-200 text-xs space-y-1 hover:border-amber-300 transition"
                        >
                          <div className="flex justify-between items-center font-myanmar">
                            <span className="font-semibold">
                              {formatDate(r.pickup_date)} မှ {formatDate(r.return_date)} အထိ
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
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
                          </div>

                          <div className="flex justify-between text-stone-500 text-[11px] font-myanmar">
                            <span>ငှားရမ်းခ: {formatCurrency(r.rental_fee)}</span>
                            {balance > 0 ? (
                              <span className="text-rose-600 font-bold">ကျန်ငွေ: {formatCurrency(balance)}</span>
                            ) : (
                              <span className="text-emerald-700">ပေးချေပြီး</span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-xs text-stone-400 font-myanmar">
              ဖောက်သည်တစ်ဦး ရွေးချယ်ပါ
            </div>
          )}
        </div>
      </div>

      {/* Add Customer Modal */}
      {isAddModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={mm.actions.addNewCustomer}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 animate-fade-in"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl border border-stone-200">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="text-base font-bold text-stone-900 font-myanmar">
                {mm.actions.addNewCustomer}
              </h3>
              <button
                type="button"
                aria-label="ပိတ်ရန်"
                onClick={() => setIsAddModalOpen(false)}
              >
                <X className="w-5 h-5 text-stone-500" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomer} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-stone-700 font-myanmar">
                  {mm.customers.customerName} *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full mt-1 p-2 border rounded-lg font-myanmar"
                  placeholder="ဖောက်သည်အမည်"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-stone-700 font-myanmar">
                    {mm.customers.phone} *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full mt-1 p-2 border rounded-lg font-sans"
                    placeholder="09..."
                  />
                </div>
                <div>
                  <label className="font-semibold text-stone-700 font-myanmar">
                    {mm.customers.phone2}
                  </label>
                  <input
                    type="tel"
                    value={phone2}
                    onChange={(e) => setPhone2(e.target.value)}
                    className="w-full mt-1 p-2 border rounded-lg font-sans"
                    placeholder="ရွေးချယ်နိုင်သည်"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-stone-700 font-myanmar">
                  {mm.customers.address}
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full mt-1 p-2 border rounded-lg font-myanmar"
                  placeholder="ဟင်္သာတမြို့နယ်တွင်း လိပ်စာ"
                />
              </div>

              <div>
                <label className="font-semibold text-stone-700 font-myanmar">
                  {mm.customers.notes}
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full mt-1 p-2 border rounded-lg font-myanmar"
                  rows={2}
                />
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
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

      {/* Quick Message Modal */}
      {isMessageModalOpen && selectedProfile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedProfile.customer.name} အတွက် မက်ဆေ့ခ်ျ ပုံစံတိုများ`}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-sm animate-fade-in"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-stone-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center space-x-2">
                <MessageSquare className="w-5 h-5 text-amber-600" />
                <h3 className="font-bold text-base text-stone-900 font-myanmar">
                  {selectedProfile.customer.name} အတွက် မက်ဆေ့ခ်ျ ပုံစံတိုများ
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

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-stone-700 font-myanmar">မက်ဆေ့ခ်ျ အစမ်းကြည့်ရှုချက် -</label>
                <span className="text-[11px] text-stone-400 font-myanmar">SMS / Viber / Telegram သို့ ကူးယူနိုင်ပါသည်</span>
              </div>
              <div className="bg-stone-900 text-amber-100 rounded-xl p-3.5 text-xs font-myanmar leading-relaxed whitespace-pre-wrap border border-amber-900/40 select-all font-mono">
                {generatedMessage}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t">
              <span className="text-[11px] text-stone-500 font-myanmar">
                အလိုအလျောက် ပေးပို့ခြင်းမရှိပါ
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
