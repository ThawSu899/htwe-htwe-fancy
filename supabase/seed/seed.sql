-- ============================================================================
-- HTWE HTWE JEWELRY RENTAL MANAGER — SEED DATA (PHASE 5.7 COMPLIANT)
-- Location: Hinthada, Myanmar (ဟင်္သာတမြို့)
-- All constraints enforced:
--   - chk_cash_only: payment_method = 'cash'
--   - chk_items_late_fee_zero: late_fee_per_day = 0
--   - chk_rental_deposit_zero: deposit_amount = 0
--   - chk_payments_no_deposits: payments type NOT IN ('deposit_in', 'deposit_refund', 'late_fee')
--   - chk_pieces_count_positive: pieces_count >= 1
--   - uq_physical_item_single_set: 1 physical item can belong to at most 1 set
-- ============================================================================

-- 1. Synthetic Sample Customers in Hinthada
INSERT INTO public.customers (id, name, phone, phone2, address, notes, flagged)
VALUES
    ('11111111-1111-1111-1111-111111111111', 'ဒေါ်ခင်ခင်မြင့်', '09250111222', '09250111223', 'အမှတ် (၁၂)၊ ပုသိမ်လမ်း၊ သာယာကုန်းရပ်ကွက်၊ ဟင်္သာတမြို့', 'ပုံမှန်ဖောက်သည်ကောင်း', false),
    ('11111111-1111-1111-1111-111111111112', 'မအေးအေးသင်း', '09420333444', NULL, 'အမှတ် (၄၅)၊ ကမ်းနားလမ်း၊ လယ်တီရပ်ကွက်၊ ဟင်္သာတမြို့', 'မင်္ဂလာဆောင်အတွက် မကြာခဏငှားရမ်းသူ', false),
    ('11111111-1111-1111-1111-111111111113', 'ဒေါ်သန်းသန်းဆင့်', '09790555666', '09790555667', 'အမှတ် (၇၈)၊ တာငါးဆယ်လမ်း၊ မင်္ဂလာရပ်ကွက်၊ ဟင်္သာတမြို့', 'ယခင်က ပစ္စည်းပြန်အပ်ရန် ၂ ရက်နောက်ကျခဲ့ဖူးပါသည်', true)
ON CONFLICT (phone) DO UPDATE SET
    name = EXCLUDED.name,
    address = EXCLUDED.address,
    notes = EXCLUDED.notes,
    flagged = EXCLUDED.flagged;

-- 2. Sample Costume / Fancy Jewelry Items
-- Note: late_fee_per_day is strictly 0 and pieces_count >= 1 per Phase 4/5 policy
INSERT INTO public.items (id, code, name, set_group, pieces_count, purchase_price, daily_rent_price, late_fee_per_day, status, notes)
VALUES
    ('22222222-2222-2222-2222-222222222221', 'NK-101', 'နန်းဆန်သော ရတနာချိတ် ရွှေရောင်လည်ဆွဲကြီး', 'လည်ဆွဲသီးသန့်', 1, 180000, 15000, 0, 'in_shop', 'ကျောက်ဖြူစီ လည်ဆွဲကြီး ၁ ကုံး'),
    ('22222222-2222-2222-2222-222222222222', 'ER-201', 'နန်းတွင်းစတိုင် တွဲလဲ နားကပ်တစ်စုံ', 'နားကပ်သီးသန့်', 2, 85000, 8000, 0, 'in_shop', 'လက်ရာမြောက် တွဲလဲနားကပ် ၂ ဖက်'),
    ('22222222-2222-2222-2222-222222222223', 'BR-301', 'နဂါးပတ် စိန်စီ လက်ကောက်တစ်စုံ', 'လက်ကောက်သီးသန့်', 2, 220000, 18000, 0, 'in_shop', 'အဖွင့်အပိတ် ကလစ်ပါသော လက်ကောက် ၂ ကွင်း'),
    ('22222222-2222-2222-2222-222222222224', 'RN-401', 'ဧကရီ စိန်ဖူး လက်စွပ်', 'လက်စွပ်သီးသန့်', 1, 60000, 5000, 0, 'in_shop', 'လက်စွပ်ဆိုဒ် ၆.၅'),
    ('22222222-2222-2222-2222-222222222225', 'CR-501', 'မဟာဒေဝီ သရဖူ ခေါင်းဆောင်း', 'ခေါင်းဆောင်းသီးသန့်', 1, 280000, 25000, 0, 'in_shop', 'မင်္ဂလာသတို့သမီးသုံး သရဖူ ၁ ခု'),
    -- Set component items (part of SET-WEDDING-01)
    ('22222222-2222-2222-2222-222222222226', 'SET-NK-01', 'မဟာမင်္ဂလာ ပုလဲလည်ဆွဲ (အစုံသုံး)', 'မင်္ဂလာဆောင် ဝတ်စုံပြည့်', 1, 200000, 20000, 0, 'in_shop', 'ပုလဲတုနှင့် စိန်စီ လည်ဆွဲ'),
    ('22222222-2222-2222-2222-222222222227', 'SET-ER-01', 'မဟာမင်္ဂလာ ပုလဲနားကပ် (အစုံသုံး)', 'မင်္ဂလာဆောင် ဝတ်စုံပြည့်', 2, 90000, 10000, 0, 'in_shop', 'ပုလဲနားဆွဲ ၂ ဖက်'),
    ('22222222-2222-2222-2222-222222222228', 'SET-BR-01', 'မဟာမင်္ဂလာ ပုလဲလက်ကောက် (အစုံသုံး)', 'မင်္ဂလာဆောင် ဝတ်စုံပြည့်', 2, 160000, 15000, 0, 'in_shop', 'ပုလဲလက်ကောက် ၂ ကွင်း')
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    pieces_count = EXCLUDED.pieces_count,
    purchase_price = EXCLUDED.purchase_price,
    daily_rent_price = EXCLUDED.daily_rent_price,
    late_fee_per_day = 0,
    status = EXCLUDED.status,
    notes = EXCLUDED.notes;

-- 3. Jewelry Sets
INSERT INTO public.sets (id, code, name, pricing_method, fixed_price, status)
VALUES
    ('33333333-3333-3333-3333-333333333331', 'SET-WEDDING-01', 'မဟာမင်္ဂလာ ရတနာဝတ်စုံပြည့် အစုံလိုက်', 'fixed', 40000, 'available')
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    pricing_method = EXCLUDED.pricing_method,
    fixed_price = EXCLUDED.fixed_price,
    status = EXCLUDED.status;

-- 4. Set Items Membership
INSERT INTO public.set_items (id, set_id, item_id)
VALUES
    ('44444444-4444-4444-4444-444444444441', '33333333-3333-3333-3333-333333333331', '22222222-2222-2222-2222-222222222226'),
    ('44444444-4444-4444-4444-444444444442', '33333333-3333-3333-3333-333333333331', '22222222-2222-2222-2222-222222222227'),
    ('44444444-4444-4444-4444-444444444443', '33333333-3333-3333-3333-333333333331', '22222222-2222-2222-2222-222222222228')
ON CONFLICT (item_id) DO NOTHING;

-- 5. Sample Booked Rental
-- Note: deposit_amount is strictly 0 per Phase 4/5 cash-only policy
INSERT INTO public.rentals (id, customer_id, pickup_date, return_date, rental_fee, advance_paid, deposit_amount, status, notes)
VALUES (
    '55555555-5555-5555-5555-555555555551',
    '11111111-1111-1111-1111-111111111111',
    CURRENT_DATE + 2,
    CURRENT_DATE + 4,
    46000,
    20000,
    0,
    'booked',
    'မင်္ဂလာဆောင်ဧည့်ခံပွဲအတွက် ကြိုတင်ငှားရမ်းမှု'
) ON CONFLICT (id) DO NOTHING;

-- 6. Rental Items for the Booked Rental
INSERT INTO public.rental_items (id, rental_id, item_id, pieces_out, condition_out, condition_note, blocked_range)
VALUES
    (
        '66666666-6666-6666-6666-666666666661',
        '55555555-5555-5555-5555-555555555551',
        '22222222-2222-2222-2222-222222222221',
        1,
        'good',
        'အသစ်အတိုင်း စုံလင်ကောင်းမွန်',
        daterange(CURRENT_DATE + 2, CURRENT_DATE + 5, '[]')
    ),
    (
        '66666666-6666-6666-6666-666666666662',
        '55555555-5555-5555-5555-555555555551',
        '22222222-2222-2222-2222-222222222223',
        2,
        'good',
        'ကျောက်ဖြူစုံလင် ကလစ်ကောင်းမွန်',
        daterange(CURRENT_DATE + 2, CURRENT_DATE + 5, '[]')
    )
ON CONFLICT (id) DO NOTHING;

-- 7. Advance Cash Payment
-- Note: payment_method is strictly 'cash' and type is 'advance'
INSERT INTO public.payments (id, rental_id, type, amount, payment_method)
VALUES
    ('77777777-7777-7777-7777-777777777771', '55555555-5555-5555-5555-555555555551', 'advance', 20000, 'cash')
ON CONFLICT (id) DO NOTHING;

-- 8. Sample Maintenance / Repair Record
INSERT INTO public.repairs (id, item_id, cost, date, description)
VALUES
    ('88888888-8888-8888-8888-888888888881', '22222222-2222-2222-2222-222222222224', 3000, CURRENT_DATE - 5, 'လက်စွပ်ကွင်း အချောပြန်လည်ကိုင်တွယ်ခြင်း')
ON CONFLICT (id) DO NOTHING;
