-- Migration for Phase 12: Staff Operations & Daily Shop Management

-- 1. Daily Cash Registers Table
CREATE TABLE IF NOT EXISTS public.daily_cash_registers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date DATE NOT NULL UNIQUE,
  opening_cash NUMERIC(15, 2) NOT NULL DEFAULT 0,
  cash_received_rentals NUMERIC(15, 2) NOT NULL DEFAULT 0,
  cash_received_balances NUMERIC(15, 2) NOT NULL DEFAULT 0,
  cash_received_damages NUMERIC(15, 2) NOT NULL DEFAULT 0,
  cash_refunds NUMERIC(15, 2) NOT NULL DEFAULT 0,
  cash_adjustments NUMERIC(15, 2) NOT NULL DEFAULT 0,
  expected_closing_cash NUMERIC(15, 2) NOT NULL DEFAULT 0,
  actual_closing_cash NUMERIC(15, 2) NOT NULL DEFAULT 0,
  cash_difference NUMERIC(15, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  notes TEXT,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2. Daily Cash Adjustments Table
CREATE TABLE IF NOT EXISTS public.daily_cash_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  register_id UUID REFERENCES public.daily_cash_registers(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  amount NUMERIC(15, 2) NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('expense', 'owner_injection', 'bank_deposit', 'correction', 'other')),
  reason TEXT NOT NULL,
  recorded_by TEXT NOT NULL DEFAULT 'Staff Account',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3. Jewelry Movements Table
CREATE TABLE IF NOT EXISTS public.jewelry_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  rental_id UUID REFERENCES public.rentals(id) ON DELETE SET NULL,
  movement_type TEXT NOT NULL CHECK (movement_type IN (
    'taken_from_storage',
    'prepared_for_rental',
    'handed_to_customer',
    'returned_to_shop',
    'sent_for_cleaning',
    'sent_for_repair',
    'returned_to_storage'
  )),
  pieces_count INTEGER NOT NULL DEFAULT 1,
  condition_note TEXT,
  location TEXT,
  actor TEXT NOT NULL DEFAULT 'Staff Account',
  timestamp TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  notes TEXT
);

-- 4. Daily Tasks Table
CREATE TABLE IF NOT EXISTS public.daily_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date DATE NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  due_time TEXT,
  category TEXT NOT NULL DEFAULT 'operations' CHECK (category IN (
    'opening_checklist',
    'rental_prep',
    'return_inspection',
    'closing_checklist',
    'cleaning',
    'operations'
  )),
  completed_at TIMESTAMPTZ,
  actor TEXT NOT NULL DEFAULT 'Staff Account',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 5. Rental Operational Checklists Table
CREATE TABLE IF NOT EXISTS public.rental_operational_checklists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rental_id UUID NOT NULL REFERENCES public.rentals(id) ON DELETE CASCADE UNIQUE,
  handover_condition_verified BOOLEAN NOT NULL DEFAULT FALSE,
  handover_items_verified BOOLEAN NOT NULL DEFAULT FALSE,
  handover_customer_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  handover_return_date_agreed BOOLEAN NOT NULL DEFAULT FALSE,
  handover_notes TEXT,
  handover_at TIMESTAMPTZ,
  return_pieces_verified BOOLEAN NOT NULL DEFAULT FALSE,
  return_condition_verified BOOLEAN NOT NULL DEFAULT FALSE,
  return_damage_recorded BOOLEAN NOT NULL DEFAULT FALSE,
  return_completed BOOLEAN NOT NULL DEFAULT FALSE,
  return_notes TEXT,
  return_at TIMESTAMPTZ,
  actor TEXT NOT NULL DEFAULT 'Staff Account',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Enable RLS and public anonymous policies matching Phase 2 no-login architecture
ALTER TABLE public.daily_cash_registers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_cash_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jewelry_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rental_operational_checklists ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow public all daily_cash_registers') THEN
    CREATE POLICY "Allow public all daily_cash_registers" ON public.daily_cash_registers FOR ALL TO public USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow public all daily_cash_adjustments') THEN
    CREATE POLICY "Allow public all daily_cash_adjustments" ON public.daily_cash_adjustments FOR ALL TO public USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow public all jewelry_movements') THEN
    CREATE POLICY "Allow public all jewelry_movements" ON public.jewelry_movements FOR ALL TO public USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow public all daily_tasks') THEN
    CREATE POLICY "Allow public all daily_tasks" ON public.daily_tasks FOR ALL TO public USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow public all rental_operational_checklists') THEN
    CREATE POLICY "Allow public all rental_operational_checklists" ON public.rental_operational_checklists FOR ALL TO public USING (true) WITH CHECK (true);
  END IF;
END $$;
