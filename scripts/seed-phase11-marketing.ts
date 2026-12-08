import { Client } from 'pg'
import { requireDatabaseUrl } from './env-loader'

async function seedMarketing() {
  const client = new Client({ connectionString: requireDatabaseUrl() })
  await client.connect()
  console.log('Seeding Phase 11 Marketing Campaigns & Promotions...')

  // Check if campaigns already exist
  const existing = await client.query('SELECT count(*) FROM public.campaigns;')
  if (Number(existing.rows[0].count) > 0) {
    console.log('Campaigns already exist, skipping seed.')
    await client.end()
    return
  }

  // 1. Thingyan Festival Campaign (Active)
  const cmp1 = await client.query(`
    INSERT INTO public.campaigns (name, code, description, start_date, end_date, budget, status, target_categories, target_segments, objectives)
    VALUES (
      'မဟာသင်္ကြန် ရတနာ အထူးပရိုမိုးရှင်း (Thingyan Festival)',
      'CMP-THINGYAN-2026',
      'သင်္ကြန်ကာလ အခမ်းအနားများနှင့် ရိုးရာအလှပြိုင်ပွဲများအတွက် ရတနာအစုံလိုက် အထူးငှားရမ်းခွင့် အစီအစဉ်',
      '2026-04-01',
      '2026-04-20',
      150000,
      'active',
      ARRAY['necklace', 'earrings', 'bracelet', 'other'],
      ARRAY['regular', 'vip', 'new'],
      'သင်္ကြန်ကာလအတွင်း အငှားစာရင်း ၂၀% တိုးတက်စေရန်နှင့် ဝတ်စုံပြည့် ရတနာအတွဲများ ငှားရမ်းမှုမြှင့်တင်ရန်'
    ) RETURNING id;
  `)
  const cmp1Id = cmp1.rows[0].id

  // 2. Thadingyut Lighting Festival Campaign
  const cmp2 = await client.query(`
    INSERT INTO public.campaigns (name, code, description, start_date, end_date, budget, status, target_categories, target_segments, objectives)
    VALUES (
      'သီတင်းကျွတ် မင်္ဂလာအခါတော် အထူးလျှော့စျေး (Thadingyut Festival)',
      'CMP-THADINGYUT-2026',
      'သီတင်းကျွတ် မင်္ဂလာဆောင်ရာသီအတွက် သတို့သမီးဝတ်စုံပြည့် ရတနာအတွဲများ အထူးစျေးနှုန်းဖြင့် ငှားရမ်းခွင့်',
      '2026-10-15',
      '2026-11-05',
      200000,
      'active',
      ARRAY['necklace', 'earrings', 'bracelet', 'ring', 'other'],
      ARRAY['new', 'regular', 'vip'],
      'မင်္ဂလာဆောင်ရာသီ အစောပိုင်း ဘွတ်ကင်များကို အပြည့်အဝရရှိစေရန်'
    ) RETURNING id;
  `)
  const cmp2Id = cmp2.rows[0].id

  // 3. Valentine's Day Special Campaign
  const cmp3 = await client.query(`
    INSERT INTO public.campaigns (name, code, description, start_date, end_date, budget, status, target_categories, target_segments, objectives)
    VALUES (
      'ချစ်သူများနေ့ အထူးမေတ္တာလက်ဆောင် (Valentine Special)',
      'CMP-VALENTINE-2026',
      'ချစ်သူများနေ့ ညစာစားပွဲနှင့် ပါတီများအတွက် စိန်နှင့် ရတနာလက်စွပ်များ အထူးငှားရမ်းခွင့်',
      '2026-02-01',
      '2026-02-16',
      80000,
      'completed',
      ARRAY['ring', 'necklace', 'pendant'],
      ARRAY['new', 'regular'],
      'ဖောက်သည်သစ်များကို ဆွဲဆောင်ရန်နှင့် လက်စွပ်အငှားများ တိုးမြှင့်ရန်'
    ) RETURNING id;
  `)
  const cmp3Id = cmp3.rows[0].id

  // 4. Promotions
  await client.query(`
    INSERT INTO public.promotions (campaign_id, code, title, description, discount_type, discount_value, min_rental_fee, start_date, end_date, target_categories, target_segments, allow_stacking, is_active)
    VALUES
    (
      '${cmp1Id}',
      'THINGYAN10',
      'သင်္ကြန် ၁၀% အထူးလျှော့စျေး',
      'သင်္ကြန်ရတနာ ငှားရမ်းခ ၅၀,၀၀၀ ကျပ်အထက်အတွက် ၁၀% ချက်ချင်း လျှော့စျေး',
      'percentage',
      10,
      50000,
      '2026-04-01',
      '2026-04-20',
      ARRAY['necklace', 'earrings', 'bracelet', 'other'],
      ARRAY['regular', 'vip', 'new'],
      false,
      true
    ),
    (
      '${cmp2Id}',
      'WEDDING20K',
      'သီတင်းကျွတ် မင်္ဂလာ ၂၀,၀၀၀ ကျပ် လျှော့စျေး',
      'မင်္ဂလာဆောင် ဝတ်စုံပြည့် ရတနာငှားရမ်းခ ၁၀၀,၀၀၀ ကျပ်အထက်အတွက် ၂၀,၀၀၀ ကျပ် အထူးနုတ်ယူခွင့်',
      'fixed_amount',
      20000,
      100000,
      '2026-10-15',
      '2026-11-05',
      ARRAY['other', 'necklace', 'bracelet'],
      ARRAY['new', 'regular', 'vip'],
      false,
      true
    ),
    (
      '${cmp3Id}',
      'VALENTINE5K',
      'ချစ်သူများနေ့ ၅,၀၀၀ ကျပ် လက်ဆောင်',
      'လက်စွပ်နှင့် ဆွဲသီးများအတွက် ၅,၀၀၀ ကျပ် လျှော့စျေး',
      'fixed_amount',
      5000,
      20000,
      '2026-02-01',
      '2026-02-16',
      ARRAY['ring', 'pendant'],
      ARRAY['new', 'regular'],
      false,
      false
    );
  `)

  // 5. Marketing Content Library
  await client.query(`
    INSERT INTO public.marketing_contents (campaign_id, title, platform, language, body_burmese, body_english, status, scheduled_date, tags)
    VALUES
    (
      '${cmp1Id}',
      'သင်္ကြန်အလှ ရတနာငှားရမ်းမှု ပို့စ်',
      'facebook',
      'both',
      '💦 သင်္ကြန်ရိုးရာ မင်္ဂလာအလှပြိုင်ပွဲများနှင့် ယဉ်ကျေးမှုပွဲတော်များအတွက် အထူးသင့်လျော်သော ရတနာအတွဲအစုံများကို ထွေးထွေး ရတနာ အငှားဆိုင်တွင် ၁၀% လျှော့စျေးဖြင့် ငှားရမ်းနိုင်ပါပြီရှင်။\n\n✨ ရွှေရောင်ဆွဲကြိုး၊ ပုလဲနားကပ်၊ လက်ကောက်စုံစုံလင်လင် အသင့်ရှိပါသည်။\n📍 ဆိုင်လိပ်စာ: ဟင်္သာတမြို့\n📞 ၀၉-၂၅၀၉၀၂၂၈၀',
      'Celebrate Thingyan Water Festival with our traditional luxury jewelry collection. 10% special discount on all rental sets! Call 09-250902280.',
      'published',
      '2026-04-05',
      ARRAY['#သင်္ကြန်', '#ရတနာအငှား', '#HtweHtweFancy']
    ),
    (
      '${cmp1Id}',
      'TikTok ရတနာဗီဒီယို ကပ်ရှင်',
      'tiktok',
      'my',
      'ဒီနှစ် သင်္ကြန်မှာ အလှဆုံးဖြစ်စေမယ့် ရတနာဆင်ယင်မှုလေး 💖 ငှားရမ်းခ ၅၀,၀၀၀ ကျပ်ကျော်ရင် ၁၀% လျှော့စျေးရမယ့် THINGYAN10 ပရိုမိုးရှင်းနော် #thingyan #jewelryrental #hinthada',
      NULL,
      'published',
      '2026-04-08',
      ARRAY['#thingyan2026', '#myanmarjewelry']
    ),
    (
      '${cmp2Id}',
      'သီတင်းကျွတ် သတို့သမီး မင်္ဂလာကြေညာချက်',
      'facebook',
      'both',
      '💍 သီတင်းကျွတ် မင်္ဂလာရာသီအတွက် သတို့သမီးတို့ စိတ်တိုင်းကျ ရွေးချယ်နိုင်သော စိန်စီ၊ ပုလဲ၊ ရွှေရောင် ရတနာမဟာအတွဲများ အထူး ၂၀,၀၀၀ ကျပ် လျှော့စျေးဖြင့် ကြိုတင်ဘွတ်ကင် စတင်လက်ခံနေပါပြီရှင်။\n\n📌 မင်္ဂလာရက်မတိုင်မီ ကြိုတင်ဘွတ်ကင် ရယူထားနိုင်ပါသည်ရှင်။',
      'Bridal jewelry sets now booking for Thadingyut wedding season! Save 20,000 MMK with code WEDDING20K.',
      'draft',
      '2026-10-18',
      ARRAY['#သီတင်းကျွတ်', '#မင်္ဂလာရတနာ', '#သတို့သမီး']
    );
  `)

  console.log('Seeded campaigns, promotions, and marketing contents successfully!')
  await client.end()
}

seedMarketing().catch(console.error)
