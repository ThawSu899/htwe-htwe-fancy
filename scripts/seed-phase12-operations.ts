import { Client } from 'pg'
import { requireDatabaseUrl } from './env-loader'

async function seedOperations() {
  const client = new Client({ connectionString: requireDatabaseUrl() })
  await client.connect()
  console.log('Seeding Phase 12 Staff Operations & Daily Management...')

  const todayStr = new Date().toISOString().slice(0, 10)

  // 1. Seed or ensure Daily Cash Register for today
  const existingReg = await client.query(`SELECT id FROM public.daily_cash_registers WHERE date = '${todayStr}';`)
  let regId = existingReg.rows[0]?.id

  if (!regId) {
    const regRes = await client.query(`
      INSERT INTO public.daily_cash_registers (
        date, opening_cash, cash_received_rentals, cash_received_balances, cash_received_damages,
        cash_refunds, cash_adjustments, expected_closing_cash, actual_closing_cash, cash_difference, status, notes
      ) VALUES (
        '${todayStr}', 100000, 70000, 30000, 0,
        0, -15000, 185000, 185000, 0, 'open', 'နံနက်ပိုင်း အဖွင့်ငွေသား ၁၀၀,၀၀၀ ကျပ်ဖြင့် စတင်ခဲ့သည်'
      ) RETURNING id;
    `)
    regId = regRes.rows[0].id

    // Seed cash adjustment (e.g. store cleaning supplies expense)
    await client.query(`
      INSERT INTO public.daily_cash_adjustments (register_id, date, amount, type, reason, recorded_by)
      VALUES ('${regId}', '${todayStr}', -15000, 'expense', 'ဆိုင်သုံး သန့်ရှင်းရေးပစ္စည်းများနှင့် ထုပ်ပိုးအိတ်များ ဝယ်ယူခြင်း', 'Staff Account');
    `)
  }

  // 2. Seed Daily Tasks
  const taskCount = await client.query(`SELECT count(*) FROM public.daily_tasks WHERE date = '${todayStr}';`)
  if (Number(taskCount.rows[0].count) === 0) {
    await client.query(`
      INSERT INTO public.daily_tasks (date, title, description, priority, status, due_time, category, actor)
      VALUES
      ('${todayStr}', 'ဆိုင်ဖွင့်ချိန် ရတနာဗီဒိုများနှင့် ပစ္စည်းများ စစ်ဆေးခြင်း', 'မှန်ဗီဒို သော့ဖွင့်ခြင်း၊ အလင်းရောင်နှင့် ရတနာများ စုံလင်မှု စစ်ဆေးခြင်း', 'high', 'completed', '09:00', 'opening_checklist', 'Staff Account'),
      ('${todayStr}', 'ယနေ့ ငှားရမ်းမည့် ရတနာများ ထုတ်ယူစစ်ဆေးထားခြင်း', 'ဘွတ်ကင်ထားရှိသော ရတနာများ အစိတ်အပိုင်း စုံလင်မှု စစ်ဆေးပြင်ဆင်ခြင်း', 'high', 'in_progress', '11:00', 'rental_prep', 'Staff Account'),
      ('${todayStr}', 'ယနေ့ ပြန်လည်အပ်နှံရမည့် ရတနာများ ပြန်လည်လက်ခံစစ်ဆေးခြင်း', 'ပြန်အပ်လာသော ရတနာများ အပျက်အစီးနှင့် ကျောက်မျက်များ အသေးစိတ် စစ်ဆေးခြင်း', 'high', 'pending', '16:00', 'return_inspection', 'Staff Account'),
      ('${todayStr}', 'ညနေပိုင်း ငွေသားစာရင်းအပိတ်နှင့် လက်ကျန်ငွေ ချိန်ကိုက်ခြင်း', 'ယနေ့ရရှိသော ငွေသားနှင့် အပိတ်ငွေစာရင်း တိုက်ဆိုင်စစ်ဆေးခြင်း', 'high', 'pending', '18:00', 'closing_checklist', 'Staff Account'),
      ('${todayStr}', 'ပြန်အပ်ရတနာများ ဆေးကြောသန့်စင်ခြင်း', 'ပြန်လည်လက်ခံရရှိသော ရွှေထည်နှင့် ပုလဲများ သန့်စင်ဆေးကြောခြင်း', 'medium', 'pending', '17:30', 'cleaning', 'Staff Account');
    `)
  }

  // 3. Seed Sample Jewelry Movements
  const itemRes = await client.query(`SELECT id FROM public.items LIMIT 2;`)
  if (itemRes.rows.length > 0) {
    const item1 = itemRes.rows[0].id
    const item2 = itemRes.rows[1]?.id || item1

    const moveCount = await client.query(`SELECT count(*) FROM public.jewelry_movements WHERE item_id = '${item1}';`)
    if (Number(moveCount.rows[0].count) === 0) {
      await client.query(`
        INSERT INTO public.jewelry_movements (item_id, movement_type, pieces_count, condition_note, location, actor, notes)
        VALUES
        ('${item1}', 'taken_from_storage', 1, 'စုံလင်ကောင်းမွန်', 'Safe Storage Room', 'Staff Account', 'နံနက်ပိုင်း သိုလှောင်ခန်းမှ ထုတ်ယူခဲ့သည်'),
        ('${item1}', 'prepared_for_rental', 1, 'စုံလင်ကောင်းမွန်', 'Front Showcase A', 'Staff Account', 'ငှားရမ်းရန်အတွက် စစ်ဆေးပြင်ဆင်ပြီး ဗီဒိုတွင် ပြသထားသည်'),
        ('${item2}', 'returned_to_shop', 2, 'အစင်းရာ အနည်းငယ်ရှိ', 'Inspection Desk', 'Staff Account', 'ဖောက်သည်ထံမှ ပြန်လည်လက်ခံစစ်ဆေးခဲ့သည်');
      `)
    }
  }

  console.log('Seeded Phase 12 operations successfully!')
  await client.end()
}

seedOperations().catch(console.error)
