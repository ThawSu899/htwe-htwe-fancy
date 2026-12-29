'use client'

import React, { useEffect } from 'react'
import { X } from 'lucide-react'
import {
  Campaign,
  CampaignStatus,
  ContentPlatform,
  ContentStatus,
  PromotionDiscountType,
} from '@/types/database'

interface CampaignModalProps {
  isOpen: boolean
  editingCampaign: Campaign | null
  campName: string
  campCode: string
  campStatus: CampaignStatus
  campStartDate: string
  campEndDate: string
  campBudget: number
  campDesc: string
  setCampName: (v: string) => void
  setCampCode: (v: string) => void
  setCampStatus: (v: CampaignStatus) => void
  setCampStartDate: (v: string) => void
  setCampEndDate: (v: string) => void
  setCampBudget: (v: number) => void
  setCampDesc: (v: string) => void
  onClose: () => void
  onSubmit: (e: React.FormEvent) => void
}

export function CampaignModal({
  isOpen,
  editingCampaign,
  campName,
  campCode,
  campStatus,
  campStartDate,
  campEndDate,
  campBudget,
  campDesc,
  setCampName,
  setCampCode,
  setCampStatus,
  setCampStartDate,
  setCampEndDate,
  setCampBudget,
  setCampDesc,
  onClose,
  onSubmit,
}: CampaignModalProps) {
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingCampaign ? 'ကမ်ပိန်း အချက်အလက် ပြင်ဆင်ရန်' : 'ကမ်ပိန်း အသစ်ဖွင့်လှစ်ရန်'}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-sm animate-fade-in"
    >
      <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-stone-200 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b pb-3">
          <h3 className="font-bold text-base text-stone-900 font-myanmar">
            {editingCampaign ? 'ကမ်ပိန်း အချက်အလက် ပြင်ဆင်ရန်' : 'ကမ်ပိန်း အသစ်ဖွင့်လှစ်ရန်'}
          </h3>
          <button
            type="button"
            aria-label="ပိတ်ရန်"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-3 text-xs font-myanmar">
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
                onChange={(e) => setCampStatus(e.target.value as CampaignStatus)}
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
              onClick={onClose}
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
  )
}

interface PromotionModalProps {
  isOpen: boolean
  promoCode: string
  promoDiscountType: PromotionDiscountType
  promoTitle: string
  promoDiscountValue: number
  promoMinFee: number
  promoStartDate: string
  promoEndDate: string
  promoAllowStacking: boolean
  setPromoCode: (v: string) => void
  setPromoDiscountType: (v: PromotionDiscountType) => void
  setPromoTitle: (v: string) => void
  setPromoDiscountValue: (v: number) => void
  setPromoMinFee: (v: number) => void
  setPromoStartDate: (v: string) => void
  setPromoEndDate: (v: string) => void
  setPromoAllowStacking: (v: boolean) => void
  onClose: () => void
  onSubmit: (e: React.FormEvent) => void
}

export function PromotionModal({
  isOpen,
  promoCode,
  promoDiscountType,
  promoTitle,
  promoDiscountValue,
  promoMinFee,
  promoStartDate,
  promoEndDate,
  promoAllowStacking,
  setPromoCode,
  setPromoDiscountType,
  setPromoTitle,
  setPromoDiscountValue,
  setPromoMinFee,
  setPromoStartDate,
  setPromoEndDate,
  setPromoAllowStacking,
  onClose,
  onSubmit,
}: PromotionModalProps) {
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ပရိုမိုးရှင်း အသစ်ဖွင့်လှစ်ရန်"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-sm animate-fade-in"
    >
      <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-stone-200 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b pb-3">
          <h3 className="font-bold text-base text-stone-900 font-myanmar">
            ပရိုမိုးရှင်း အသစ်ဖွင့်လှစ်ရန်
          </h3>
          <button
            type="button"
            aria-label="ပိတ်ရန်"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-3 text-xs font-myanmar">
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
                onChange={(e) => setPromoDiscountType(e.target.value as PromotionDiscountType)}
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
              onClick={onClose}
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
  )
}

interface ContentModalProps {
  isOpen: boolean
  contentPlatform: ContentPlatform
  contentStatus: ContentStatus
  contentTitle: string
  contentBodyBurmese: string
  contentBodyEnglish: string
  setContentPlatform: (v: ContentPlatform) => void
  setContentStatus: (v: ContentStatus) => void
  setContentTitle: (v: string) => void
  setContentBodyBurmese: (v: string) => void
  setContentBodyEnglish: (v: string) => void
  onClose: () => void
  onSubmit: (e: React.FormEvent) => void
}

export function ContentModal({
  isOpen,
  contentPlatform,
  contentStatus,
  contentTitle,
  contentBodyBurmese,
  contentBodyEnglish,
  setContentPlatform,
  setContentStatus,
  setContentTitle,
  setContentBodyBurmese,
  setContentBodyEnglish,
  onClose,
  onSubmit,
}: ContentModalProps) {
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="အကြောင်းအရာ အသစ်ရေးသားရန်"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-sm animate-fade-in"
    >
      <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-stone-200 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b pb-3">
          <h3 className="font-bold text-base text-stone-900 font-myanmar">
            အကြောင်းအရာ အသစ်ရေးသားရန်
          </h3>
          <button
            type="button"
            aria-label="ပိတ်ရန်"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-3 text-xs font-myanmar">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="font-bold text-stone-700 block mb-1">ပလက်ဖောင်း *</label>
              <select
                value={contentPlatform}
                onChange={(e) => setContentPlatform(e.target.value as ContentPlatform)}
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
                onChange={(e) => setContentStatus(e.target.value as ContentStatus)}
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
              onClick={onClose}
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
  )
}
