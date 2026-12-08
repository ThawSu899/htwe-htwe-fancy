// Customer Communication Message Templates for Htwe Htwe Jewelry Rental
// Burmese-first templates with variable interpolation.
// In-app previewable & copyable. Never sent automatically.

export type MessageTemplateType =
  | 'rental_confirmation'
  | 'upcoming_return_reminder'
  | 'overdue_return_notification'
  | 'payment_balance_reminder'
  | 'return_completion'

export interface MessageContext {
  customerName: string
  customerPhone?: string
  shopName?: string
  shopPhone?: string
  shopAddress?: string
  rentalId?: string
  itemNames?: string
  pickupDate?: string
  returnDate?: string
  actualReturnDate?: string
  rentalFee?: number
  advancePaid?: number
  outstandingBalance?: number
  daysOverdue?: number
  discountPercent?: number
}

export interface MessageTemplateDefinition {
  type: MessageTemplateType
  title: string
  titleEn: string
  description: string
  badgeColor: string
  generate: (ctx: MessageContext) => string
}

export const DEFAULT_SHOP_INFO = {
  name: 'ထွေးထွေး ရတနာ အငှားဆိုင်',
  phone: '၀၉-၂၅၀၉၀၂၂၈၀ / ၀၉-၇၈၈၄၂၂၆၆၅',
  address: 'အမှတ် (၁၂)၊ ဗိုလ်ချုပ်လမ်း၊ ဟင်္သာတမြို့',
}

export const MESSAGE_TEMPLATES: Record<MessageTemplateType, MessageTemplateDefinition> = {
  rental_confirmation: {
    type: 'rental_confirmation',
    title: 'ငှားရမ်းမှု အတည်ပြုချက်',
    titleEn: 'Rental Confirmation',
    description: 'ရတနာငှားရမ်းမှု ဘွတ်ကင်အတည်ပြုသည့် မက်ဆေ့ခ်ျ',
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    generate: (ctx: MessageContext) => {
      const shop = ctx.shopName || DEFAULT_SHOP_INFO.name
      const phone = ctx.shopPhone || DEFAULT_SHOP_INFO.phone
      const addr = ctx.shopAddress || DEFAULT_SHOP_INFO.address
      const fee = (ctx.rentalFee || 0).toLocaleString()
      const adv = (ctx.advancePaid || 0).toLocaleString()
      const bal = (ctx.outstandingBalance || 0).toLocaleString()
      const items = ctx.itemNames || 'ရတနာပစ္စည်းများ'

      return `မင်္ဂလာပါ ${ctx.customerName} ရှင့် -

${shop} မှ ရတနာငှားရမ်းမှုအား အောင်မြင်စွာ မှတ်တမ်းတင်ထားရှိပြီး ဖြစ်ပါသည်ရှင့်။

📌 ငှားရမ်းမှု အချက်အလက်များ -
• ငှားရမ်းသည့်ရတနာ: ${items}
• ထုတ်ယူမည့်ရက်: ${ctx.pickupDate || '-'}
• ပြန်လည်အပ်နှံရမည့်ရက်: ${ctx.returnDate || '-'}
• စုစုပေါင်း ငှားရမ်းခ: ${fee} ကျပ်
• ပေးချေပြီး စရန်ငွေ: ${adv} ကျပ်
• ပစ္စည်းယူချိန် ပေးချေရန်ကျန်ငွေ: ${bal} ကျပ်

ဆိုင်လိပ်စာ: ${addr}
ဆက်သွယ်ရန်ဖုန်း: ${phone}

ထွေးထွေး ရတနာ အငှားဆိုင်ကို ရွေးချယ်အားပေးမှုအတွက် အထူးကျေးဇူးတင်ရှိပါသည်ရှင့်။`
    },
  },

  upcoming_return_reminder: {
    type: 'upcoming_return_reminder',
    title: 'ပစ္စည်းပြန်အပ်ရန် သတိပေးချက်',
    titleEn: 'Upcoming Return Reminder',
    description: 'သတ်မှတ်ရက် မတိုင်မီ ပစ္စည်းပြန်လည်အပ်နှံရန် သတိပေးသည့် မက်ဆေ့ခ်ျ',
    badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    generate: (ctx: MessageContext) => {
      const shop = ctx.shopName || DEFAULT_SHOP_INFO.name
      const phone = ctx.shopPhone || DEFAULT_SHOP_INFO.phone
      const items = ctx.itemNames || 'ငှားရမ်းထားသော ရတနာပစ္စည်းများ'

      return `မင်္ဂလာပါ ${ctx.customerName} ရှင့် -

📌 【ပစ္စည်းပြန်အပ်ရန် သတိပေးချက်】
${shop} မှ လေးစားစွာ သတိပေးအပ်ပါသည်ရှင့်။

လူကြီးမင်း ငှားရမ်းထားသော ရတနာ (${items}) သည် မနက်ဖြန် (${ctx.returnDate || 'သတ်မှတ်ရက်'}) တွင် ပြန်လည်အပ်နှံရမည့်ရက် ရောက်ရှိတော့မည် ဖြစ်ပါသဖြင့် သတ်မှတ်ချိန်အတွင်း ဆိုင်သို့ လာရောက်အပ်နှံပေးပါရန် မေတ္တာရပ်ခံအပ်ပါသည်ရှင့်။

အခက်အခဲ တစ်စုံတစ်ရာ ရှိပါက ဆိုင်ဖုန်း ${phone} သို့ ကြိုတင် ဆက်သွယ်အကြောင်းကြားပေးပါရန် မေတ္တာရပ်ခံပါသည်ရှင့်။

ကျေးဇူးတင်ပါသည်ရှင့်။`
    },
  },

  overdue_return_notification: {
    type: 'overdue_return_notification',
    title: 'ရက်ကျော်လွန်မှု အသိပေးချက်',
    titleEn: 'Overdue Return Notification',
    description: 'သတ်မှတ်ရက် ကျော်လွန်နေသော အငှားများအတွက် အရေးပေါ် အသိပေးသည့် မက်ဆေ့ခ်ျ',
    badgeColor: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    generate: (ctx: MessageContext) => {
      const shop = ctx.shopName || DEFAULT_SHOP_INFO.name
      const phone = ctx.shopPhone || DEFAULT_SHOP_INFO.phone
      const items = ctx.itemNames || 'ရတနာပစ္စည်းများ'
      const overdueText = ctx.daysOverdue ? `(${ctx.daysOverdue}) ရက် ကျော်လွန်နေပါပြီ` : 'ရက်ကျော်လွန်နေပါပြီ'

      return `မင်္ဂလာပါ ${ctx.customerName} ရှင့် -

⚠️ 【ရက်ကျော်လွန်မှု အသိပေးချက်】
${shop} မှ အသိပေး အကြောင်းကြားအပ်ပါသည်ရှင့်။

လူကြီးမင်း ငှားရမ်းထားသော ရတနာ (${items}) သည် ပြန်အပ်ရမည့်ရက် (${ctx.returnDate || '-'}) ထက် ${overdueText} ဖြစ်ပါသဖြင့် ဆိုင်သို့ အမြန်ဆုံး လာရောက်အပ်နှံပေးပါရန် အလေးအနက် အသိပေးအပ်ပါသည်ရှင့်။

အခြားဖောက်သည်များ ငှားရမ်းရန် စောင့်ဆိုင်းနေပါသဖြင့် ဆိုင်ဖုန်း ${phone} သို့ အမြန်ဆုံး ဆက်သွယ်ပေးပါရန် မေတ္တာရပ်ခံပါသည်ရှင့်။`
    },
  },

  payment_balance_reminder: {
    type: 'payment_balance_reminder',
    title: 'ကျန်ငွေပေးချေရန် သတိပေးချက်',
    titleEn: 'Payment Balance Reminder',
    description: 'ငှားရမ်းခကျန်ငွေ ပေးချေရန် ကျန်ရှိနေကြောင်း သတိပေးသည့် မက်ဆေ့ခ်ျ',
    badgeColor: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40',
    generate: (ctx: MessageContext) => {
      const shop = ctx.shopName || DEFAULT_SHOP_INFO.name
      const phone = ctx.shopPhone || DEFAULT_SHOP_INFO.phone
      const bal = (ctx.outstandingBalance || 0).toLocaleString()

      return `မင်္ဂလာပါ ${ctx.customerName} ရှင့် -

${shop} မှ ငှားရမ်းခကျန်ငွေနှင့် ပတ်သက်၍ အသိပေးအပ်ပါသည်ရှင့်။

လူကြီးမင်း၏ ရတနာငှားရမ်းမှုအတွက် ပေးချေရန်ကျန်ရှိသော ငွေပမာဏမှာ စုစုပေါင်း (${bal}) ကျပ် ဖြစ်ပါသည်ရှင့်။

ဆိုင်သို့ လာရောက်၍ဖြစ်စေ၊ ဆိုင်သို့ ဆက်သွယ်၍ဖြစ်စေ အမြန်ဆုံး ရှင်းလင်းပေးချေပေးပါရန် မေတ္တာရပ်ခံအပ်ပါသည်ရှင့်။

ဆက်သွယ်ရန်ဖုန်း: ${phone}
ကျေးဇူးတင်ရှိပါသည်ရှင့်။`
    },
  },

  return_completion: {
    type: 'return_completion',
    title: 'ပစ္စည်းပြန်လည်လက်ခံရရှိမှုနှင့် ကျေးဇူးတင်လွှာ',
    titleEn: 'Return Completion & Thank You',
    description: 'ပစ္စည်းများ စုံလင်စွာ ပြန်လည်လက်ခံရရှိပြီးနောက် ပေးပို့သည့် ကျေးဇူးတင်လွှာ',
    badgeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
    generate: (ctx: MessageContext) => {
      const shop = ctx.shopName || DEFAULT_SHOP_INFO.name
      const discountNote = ctx.discountPercent 
        ? `\n🌟 လူကြီးမင်းသည် အဆင့်မြင့်ဖောက်သည်ဖြစ်ပါသဖြင့် နောက်တစ်ကြိမ် ငှားရမ်းမှုတွင် ${ctx.discountPercent}% လျှော့စျေး အခွင့်အရေး ရရှိပါမည်ရှင့်။` 
        : ''

      return `မင်္ဂလာပါ ${ctx.customerName} ရှင့် -

${shop} မှ ငှားရမ်းထားသော ရတနာပစ္စည်းများကို စုံလင်ကောင်းမွန်စွာ ပြန်လည်လက်ခံရရှိပြီး ဖြစ်ပါသည်ရှင့်။

ကျန်ငွေနှင့် အငှားစာရင်းအားလုံး စနစ်တကျ ပြီးပြတ်သိမ်းဆည်းပြီး ဖြစ်ပါသည်ရှင့်။${discountNote}

ကျွန်မတို့ ${shop} ကို ယုံကြည်စိတ်ချစွာ အစဉ်တစိုက် အားပေးမှုအတွက် လှိုက်လှဲစွာ ကျေးဇူးတင်ရှိပါသည်ရှင့်။ နောက်နောင်လည်း မင်္ဂလာအခမ်းအနားများတွင် ထပ်မံကြိုဆိုလျက် ရှိပါသည်ရှင့်။`
    },
  },
}

/**
 * Generates populated message string for a given template type and context.
 */
export function buildBurmeseMessage(
  templateType: MessageTemplateType,
  context: MessageContext
): string {
  const template = MESSAGE_TEMPLATES[templateType]
  if (!template) {
    throw new Error(`Unknown template type: ${templateType}`)
  }
  return template.generate(context)
}
