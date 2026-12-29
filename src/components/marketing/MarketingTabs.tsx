'use client'

import React from 'react'
import {
  Calendar,
  Check,
  Copy,
  Download,
  Megaphone,
  Plus,
  Share2,
  Tag,
  Target,
} from 'lucide-react'
import {
  Campaign,
  CampaignStatus,
  MarketingContent,
  Promotion,
} from '@/types/database'
import {
  CampaignPerformanceStats,
  MarketingCalendarEvent,
} from '@/lib/marketing/marketingService'

interface MarketingCampaignsTabProps {
  totalCampaigns: number
  campaignStatusFilter: CampaignStatus | 'all'
  setCampaignStatusFilter: (status: CampaignStatus | 'all') => void
  filteredCampaigns: CampaignPerformanceStats[]
  formatNumber: (n: number | string) => string
  formatCurrency: (n: number | string) => string
  onEditCampaign: (campaign: Campaign) => void
}

export function MarketingCampaignsTab({
  totalCampaigns,
  campaignStatusFilter,
  setCampaignStatusFilter,
  filteredCampaigns,
  formatNumber,
  formatCurrency,
  onEditCampaign,
}: MarketingCampaignsTabProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 text-xs font-myanmar">
        <button
          type="button"
          onClick={() => setCampaignStatusFilter('all')}
          className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-bold transition ${
            campaignStatusFilter === 'all'
              ? 'bg-stone-900 text-amber-300 border-amber-500/50 shadow-sm'
              : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
          }`}
        >
          အားလုံး ({formatNumber(totalCampaigns)})
        </button>

        <button
          type="button"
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
          type="button"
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
          type="button"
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
          type="button"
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

      <div className="grid grid-cols-1 gap-3 min-w-0">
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
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold font-myanmar ${
                        c.campaign.status === 'active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : c.campaign.status === 'completed'
                          ? 'bg-stone-100 text-stone-700'
                          : c.campaign.status === 'draft'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {c.campaign.status === 'active'
                        ? 'အသက်ဝင်ဆဲ'
                        : c.campaign.status === 'completed'
                        ? 'ပြီးဆုံးပြီး'
                        : c.campaign.status === 'draft'
                        ? 'မူကြမ်း'
                        : 'ရပ်ဆိုင်းထား'}
                    </span>
                  </div>
                  <p className="text-xs text-stone-500 font-myanmar">{c.campaign.description}</p>
                </div>

                <div className="text-xs text-stone-500 font-myanmar flex items-center space-x-2 self-start sm:self-center">
                  <Calendar className="w-3.5 h-3.5 text-stone-400" />
                  <span>
                    {c.campaign.start_date} မှ {c.campaign.end_date} အထိ
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-myanmar">
                <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                  <span className="text-stone-400 text-[10px] block">အငှားပြောင်းလဲမှု</span>
                  <strong className="text-stone-900 font-bold text-sm">
                    {formatNumber(c.conversionCount)} ကြိမ်
                  </strong>
                </div>

                <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                  <span className="text-stone-400 text-[10px] block">ရရှိပြီး ငှားရမ်းခ</span>
                  <strong className="text-emerald-600 font-bold text-sm">
                    {formatCurrency(c.attributedRevenue)}
                  </strong>
                </div>

                <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                  <span className="text-stone-400 text-[10px] block">ပေးခဲ့သော လျှော့စျေး</span>
                  <strong className="text-rose-600 font-bold text-sm">
                    {formatCurrency(c.totalDiscountGiven)}
                  </strong>
                </div>

                <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                  <span className="text-stone-400 text-[10px] block">လျာထားဘတ်ဂျက်</span>
                  <strong className="text-stone-800 font-bold text-sm">
                    {formatCurrency(c.budget)}
                  </strong>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center space-x-1.5 text-xs font-myanmar">
                  <Target className="w-3.5 h-3.5 text-amber-600" />
                  <span className="text-stone-500">ပစ်မှတ်ဖောက်သည်:</span>
                  {c.campaign.target_segments?.map((seg) => (
                    <span
                      key={seg}
                      className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 text-[10px] font-bold"
                    >
                      {seg.toUpperCase()}
                    </span>
                  ))}
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => onEditCampaign(c.campaign)}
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
  )
}

interface MarketingPromotionsTabProps {
  promotions: Promotion[]
  formatCurrency: (n: number | string) => string
  formatNumber: (n: number | string) => string
  onDownloadUsageCsv: () => void
  onOpenNewPromo: () => void
  onTogglePromoActive: (promotion: Promotion) => void
}

export function MarketingPromotionsTab({
  promotions,
  formatCurrency,
  formatNumber,
  onDownloadUsageCsv,
  onOpenNewPromo,
  onTogglePromoActive,
}: MarketingPromotionsTabProps) {
  return (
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
            type="button"
            onClick={onDownloadUsageCsv}
            className="px-3 py-1.5 rounded-xl bg-stone-100 text-stone-700 border border-stone-300 text-xs font-bold font-myanmar flex items-center space-x-1 hover:bg-stone-200 active:scale-95 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>အသုံးပြုမှု CSV</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewPromo}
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
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold font-myanmar ${
                  p.is_active
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-stone-100 text-stone-500'
                }`}
              >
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
                <span className="text-[11px] text-stone-500">
                  {p.start_date} မှ {p.end_date} အထိ
                </span>
              </div>

              <div className="flex justify-between">
                <span>အသုံးပြုပြီး အကြိမ်ရေ:</span>
                <strong className="text-amber-800">{formatNumber(p.used_count)} ကြိမ်</strong>
              </div>

              <div className="flex justify-between">
                <span>ထပ်ဆင့်အသုံးပြုခွင့်:</span>
                <span className="text-stone-500">
                  {p.allow_stacking ? 'ခွင့်ပြုသည်' : 'ခွင့်မပြု (Stacking တားမြစ်)'}
                </span>
              </div>
            </div>

            <div className="pt-2 border-t flex justify-end">
              <button
                type="button"
                onClick={() => onTogglePromoActive(p)}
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
  )
}

interface MarketingCalendarTabProps {
  calendarEvents: MarketingCalendarEvent[]
  formatNumber: (n: number | string) => string
}

export function MarketingCalendarTab({
  calendarEvents,
  formatNumber,
}: MarketingCalendarTabProps) {
  return (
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
                  {evt.type === 'campaign' ? (
                    <Megaphone className="w-4 h-4" />
                  ) : evt.type === 'promotion' ? (
                    <Tag className="w-4 h-4" />
                  ) : (
                    <Share2 className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <h4 className="text-xs font-bold text-stone-900 font-myanmar">{evt.title}</h4>
                  <p className="text-[11px] text-stone-500 font-sans">
                    {evt.startDate} မှ {evt.endDate} အထိ
                  </p>
                </div>
              </div>

              <span
                className={`px-2.5 py-0.5 rounded text-[10px] font-bold border font-myanmar self-start sm:self-center ${evt.badgeColor}`}
              >
                {evt.status === 'active'
                  ? 'လက်ရှိ အသက်ဝင်ဆဲ'
                  : evt.status === 'upcoming'
                  ? 'မကြာမီ စတင်မည်'
                  : evt.status === 'completed'
                  ? 'ပြီးဆုံး'
                  : evt.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

interface MarketingContentTabProps {
  contents: MarketingContent[]
  copiedContentId: string | null
  onOpenNewContent: () => void
  onCopyContent: (id: string, text: string) => void
}

export function MarketingContentTab({
  contents,
  copiedContentId,
  onOpenNewContent,
  onCopyContent,
}: MarketingContentTabProps) {
  return (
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
          type="button"
          onClick={onOpenNewContent}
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
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold font-myanmar ${
                  cnt.status === 'published'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-stone-100 text-stone-500'
                }`}
              >
                {cnt.status === 'published' ? 'ထုတ်ဝေပြီး' : 'မူကြမ်း'}
              </span>
            </div>

            <div className="bg-stone-50 p-3 rounded-xl border border-stone-200 text-xs font-myanmar leading-relaxed whitespace-pre-wrap select-all">
              {cnt.body_burmese}
            </div>

            {cnt.body_english && (
              <div className="bg-stone-50/60 p-2.5 rounded-xl border border-stone-200 text-xs font-sans text-stone-700 leading-relaxed whitespace-pre-wrap select-all">
                <span className="text-[10px] font-bold text-stone-400 block mb-0.5">
                  English Translation:
                </span>
                {cnt.body_english}
              </div>
            )}

            <div className="flex items-center justify-between pt-1 border-t">
              <span className="text-[10px] text-stone-400 font-myanmar">
                {cnt.scheduled_date ? `ရက်စွဲ: ${cnt.scheduled_date}` : ''}
              </span>

              <button
                type="button"
                onClick={() => onCopyContent(cnt.id, cnt.body_burmese)}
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
  )
}

export function MarketingTargetingTab() {
  return (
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
  )
}
