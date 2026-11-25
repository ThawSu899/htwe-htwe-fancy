-- ==============================================================================
-- HTWE HTWE JEWELRY RENTAL (ထွေးထွေး ရတနာ အငှားဆိုင်)
-- Phase 5.2 Final NULL Safety & Constraint Migration Proposal (REVIEW-ONLY)
-- Timestamp: 20261125014000
-- ==============================================================================
--
-- This revision provides complete NULL safety and constraint hardening:
-- 1. Explicit A -> B -> C -> D -> E sequencing on all target columns:
--    A. Correct existing data (UPDATE ... WHERE ...).
--    B. Set column defaults (ALTER COLUMN SET DEFAULT ...).
--    C. Enforce column non-nullability (ALTER COLUMN SET NOT NULL).
--    D. Drop existing constraint if present (DROP CONSTRAINT IF EXISTS ...).
--    E. Add explicit CHECK constraint including IS NOT NULL guard.
-- 2. Eliminates PostgreSQL NULL-bypass on CHECK constraints:
--    In PostgreSQL, CHECK (x = 0) evaluates to UNKNOWN (pass) if x is NULL!
--    All constraints now explicitly guard against NULL.
-- 3. Strict business rules enforced:
--    - Late fee: default_late_fee_per_day and late_fee_per_day MUST be 0 and NOT NULL.
--    - Deposit: deposit_amount MUST be 0 and NOT NULL.
--    - Pieces count: pieces_count MUST be >= 1 and NOT NULL.
--    - Payment method: payment_method MUST be 'cash' and NOT NULL.
--    - Payment type: type MUST NOT be deposit_in, deposit_refund, or late_fee, and NOT NULL.
--    - Set fixed_price: fixed_price MUST be >= 0 and NOT NULL DEFAULT 0.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- SECTION 1: ENUM EXPANSIONS (IDEMPOTENT & ORDERED)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_enum
        WHERE enumtypid = 'public.rental_status'::regtype
          AND enumlabel = 'pending_conflict'
    ) THEN
        ALTER TYPE public.rental_status ADD VALUE 'pending_conflict';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_enum
        WHERE enumtypid = 'public.item_status'::regtype
          AND enumlabel = 'damaged'
    ) THEN
        ALTER TYPE public.item_status ADD VALUE 'damaged';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_enum
        WHERE enumtypid = 'public.item_status'::regtype
          AND enumlabel = 'available'
    ) THEN
        ALTER TYPE public.item_status ADD VALUE 'available';
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- SECTION 2: COLUMN ADDITIONS & AUDIT METADATA
-- ------------------------------------------------------------------------------
-- Idempotency keys for network retry safety
ALTER TABLE public.rentals ADD COLUMN IF NOT EXISTS idempotency_key TEXT UNIQUE;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS idempotency_key TEXT UNIQUE;

CREATE INDEX IF NOT EXISTS idx_rentals_idempotency_key ON public.rentals(idempotency_key);
CREATE INDEX IF NOT EXISTS idx_payments_idempotency_key ON public.payments(idempotency_key);

-- Soft delete audit columns
ALTER TABLE public.items ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES auth.users(id);
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES auth.users(id);
ALTER TABLE public.rentals ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES auth.users(id);
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES auth.users(id);

-- Cash-only constraint on payments (ORDER: Add -> Update -> Default -> NOT NULL -> Drop -> Add CHECK)
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS payment_method TEXT;
UPDATE public.payments SET payment_method = 'cash' WHERE payment_method IS NULL OR payment_method != 'cash';
ALTER TABLE public.payments ALTER COLUMN payment_method SET DEFAULT 'cash';
ALTER TABLE public.payments ALTER COLUMN payment_method SET NOT NULL;
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS chk_cash_only;
ALTER TABLE public.payments ADD CONSTRAINT chk_cash_only CHECK (payment_method IS NOT NULL AND payment_method = 'cash');

-- Foreign key restrict on payments (PREVENTS ACCIDENTAL CASCADE DELETION OF FINANCIAL HISTORY)
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_rental_id_fkey;
ALTER TABLE public.payments ADD CONSTRAINT payments_rental_id_fkey 
    FOREIGN KEY (rental_id) REFERENCES public.rentals(id) ON DELETE RESTRICT;

-- ------------------------------------------------------------------------------
-- SECTION 3: STRICT ZERO DEPOSIT & ZERO LATE FEE (COMPLETE NULL-SAFE ORDERING)
-- ------------------------------------------------------------------------------
-- 3.1 Rentals Deposit: Update -> Default -> NOT NULL -> Drop -> Add CHECK
UPDATE public.rentals SET deposit_amount = 0 WHERE deposit_amount IS NULL OR deposit_amount != 0;
ALTER TABLE public.rentals ALTER COLUMN deposit_amount SET DEFAULT 0;
ALTER TABLE public.rentals ALTER COLUMN deposit_amount SET NOT NULL;
ALTER TABLE public.rentals DROP CONSTRAINT IF EXISTS chk_rental_deposit_zero;
ALTER TABLE public.rentals ADD CONSTRAINT chk_rental_deposit_zero CHECK (deposit_amount IS NOT NULL AND deposit_amount = 0);

-- 3.2 Payments Type: Ensure NOT NULL and forbid deposit/late_fee types
ALTER TABLE public.payments ALTER COLUMN type SET NOT NULL;
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS chk_payments_no_deposits;
ALTER TABLE public.payments ADD CONSTRAINT chk_payments_no_deposits 
    CHECK (type IS NOT NULL AND type NOT IN ('deposit_in', 'deposit_refund', 'late_fee'));

-- 3.3 Settings Late Fee: Update -> Default -> NOT NULL -> Drop -> Add CHECK
UPDATE public.settings SET default_late_fee_per_day = 0 WHERE default_late_fee_per_day IS NULL OR default_late_fee_per_day != 0;
ALTER TABLE public.settings ALTER COLUMN default_late_fee_per_day SET DEFAULT 0;
ALTER TABLE public.settings ALTER COLUMN default_late_fee_per_day SET NOT NULL;
ALTER TABLE public.settings DROP CONSTRAINT IF EXISTS chk_settings_late_fee_zero;
ALTER TABLE public.settings ADD CONSTRAINT chk_settings_late_fee_zero CHECK (default_late_fee_per_day IS NOT NULL AND default_late_fee_per_day = 0);

-- 3.4 Items Late Fee: Update -> Default -> NOT NULL -> Drop -> Add CHECK
UPDATE public.items SET late_fee_per_day = 0 WHERE late_fee_per_day IS NULL OR late_fee_per_day != 0;
ALTER TABLE public.items ALTER COLUMN late_fee_per_day SET DEFAULT 0;
ALTER TABLE public.items ALTER COLUMN late_fee_per_day SET NOT NULL;
ALTER TABLE public.items DROP CONSTRAINT IF EXISTS chk_items_late_fee_zero;
ALTER TABLE public.items ADD CONSTRAINT chk_items_late_fee_zero CHECK (late_fee_per_day IS NOT NULL AND late_fee_per_day = 0);

-- ------------------------------------------------------------------------------
-- SECTION 4: PHYSICAL ITEM IDENTITY & STATUS MIGRATION
-- ------------------------------------------------------------------------------
-- 4.1 Items pieces count: Update -> Default -> NOT NULL -> Drop -> Add CHECK
UPDATE public.items SET pieces_count = 1 WHERE pieces_count IS NULL OR pieces_count < 1;
ALTER TABLE public.items ALTER COLUMN pieces_count SET DEFAULT 1;
ALTER TABLE public.items ALTER COLUMN pieces_count SET NOT NULL;
ALTER TABLE public.items DROP CONSTRAINT IF EXISTS chk_pieces_count_positive;
ALTER TABLE public.items ADD CONSTRAINT chk_pieces_count_positive CHECK (pieces_count IS NOT NULL AND pieces_count >= 1);

-- 4.2 Reconcile legacy in_shop status to standardized available state
UPDATE public.items SET status = 'available' WHERE status::text = 'in_shop';

-- ------------------------------------------------------------------------------
-- SECTION 5: NON-BYPASSABLE PERMANENT DAMAGED STATUS RULE
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_enforce_permanent_damaged()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF OLD.status::text = 'damaged' AND NEW.status::text != 'damaged' THEN
        RAISE EXCEPTION 'Permanent Damaged Rule: Item % is permanently marked damaged and cannot be set back to %.', OLD.code, NEW.status;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_permanent_damaged ON public.items;
CREATE TRIGGER enforce_permanent_damaged
    BEFORE UPDATE OF status ON public.items
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_enforce_permanent_damaged();

CREATE OR REPLACE FUNCTION public.trg_prevent_damaged_item_rental()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_status TEXT;
    v_code TEXT;
BEGIN
    SELECT status::text, code INTO v_status, v_code FROM public.items WHERE id = NEW.item_id;
    IF v_status = 'damaged' THEN
        RAISE EXCEPTION 'Rental Rejected: Item % is permanently damaged and cannot be rented.', v_code;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_damaged_item_rental ON public.rental_items;
CREATE TRIGGER prevent_damaged_item_rental
    BEFORE INSERT OR UPDATE OF item_id ON public.rental_items
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_prevent_damaged_item_rental();

-- ------------------------------------------------------------------------------
-- SECTION 6: JEWELRY SETS & SET_ITEMS JUNCTION TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    photo_url TEXT,
    pricing_method TEXT NOT NULL DEFAULT 'sum_of_items' CHECK (pricing_method IN ('fixed', 'sum_of_items')),
    fixed_price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (fixed_price >= 0),
    status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'rented', 'partially_damaged', 'damaged')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    deleted_by UUID REFERENCES auth.users(id)
);

CREATE INDEX IF NOT EXISTS idx_sets_code ON public.sets(code);
CREATE INDEX IF NOT EXISTS idx_sets_status ON public.sets(status);
CREATE INDEX IF NOT EXISTS idx_sets_deleted ON public.sets(deleted_at);

-- Exclusive Set Membership: One physical item belongs to at most ONE set
CREATE TABLE IF NOT EXISTS public.set_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    set_id UUID NOT NULL REFERENCES public.sets(id) ON DELETE CASCADE,
    item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_physical_item_single_set UNIQUE (item_id)
);

CREATE INDEX IF NOT EXISTS idx_set_items_set_id ON public.set_items(set_id);
CREATE INDEX IF NOT EXISTS idx_set_items_item_id ON public.set_items(item_id);

CREATE OR REPLACE FUNCTION public.trg_prevent_damaged_in_set()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_status TEXT;
    v_code TEXT;
BEGIN
    SELECT status::text, code INTO v_status, v_code FROM public.items WHERE id = NEW.item_id;
    IF v_status = 'damaged' THEN
        RAISE EXCEPTION 'Set Builder Rejected: Item % is damaged and cannot be included in a set.', v_code;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_damaged_in_set ON public.set_items;
CREATE TRIGGER prevent_damaged_in_set
    BEFORE INSERT OR UPDATE OF item_id ON public.set_items
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_prevent_damaged_in_set();

DROP TRIGGER IF EXISTS no_hard_delete_sets ON public.sets;
CREATE TRIGGER no_hard_delete_sets
    BEFORE DELETE ON public.sets
    FOR EACH ROW EXECUTE FUNCTION public.trg_prevent_hard_delete();

-- Reference set_id in rentals and rental_items
ALTER TABLE public.rentals ADD COLUMN IF NOT EXISTS set_id UUID REFERENCES public.sets(id) ON DELETE RESTRICT;
ALTER TABLE public.rental_items ADD COLUMN IF NOT EXISTS set_id UUID REFERENCES public.sets(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_rentals_set_id ON public.rentals(set_id);
CREATE INDEX IF NOT EXISTS idx_rental_items_set_id ON public.rental_items(set_id);

-- ------------------------------------------------------------------------------
-- SECTION 7: ATOMIC SET RENTAL (DEADLOCK-FREE ASCENDING ROW LOCKING)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_set_rental(
    p_customer_id UUID,
    p_set_id UUID,
    p_pickup_date DATE,
    p_return_date DATE,
    p_rental_fee NUMERIC,
    p_advance_paid NUMERIC,
    p_idempotency_key TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_rental_id UUID;
    v_item RECORD;
    v_item_count INT := 0;
BEGIN
    v_user_id := auth.uid();

    -- Verify set exists and is active
    IF NOT EXISTS (SELECT 1 FROM public.sets WHERE id = p_set_id AND deleted_at IS NULL) THEN
        RAISE EXCEPTION 'Set % does not exist or has been deleted.', p_set_id;
    END IF;

    -- Concurrency Deadlock Prevention: Deterministic sorted row locking
    PERFORM id FROM public.items 
    WHERE id IN (SELECT item_id FROM public.set_items WHERE set_id = p_set_id)
    ORDER BY id ASC
    FOR UPDATE;

    -- Verify no component items are marked damaged
    IF EXISTS (
        SELECT 1 FROM public.set_items si
        JOIN public.items i ON si.item_id = i.id
        WHERE si.set_id = p_set_id AND i.status::text = 'damaged'
    ) THEN
        RAISE EXCEPTION 'Set rental rejected: One or more component items in set % are damaged.', p_set_id;
    END IF;

    -- Insert parent rental
    INSERT INTO public.rentals (
        customer_id, set_id, pickup_date, return_date,
        rental_fee, advance_paid, deposit_amount,
        status, created_by, idempotency_key
    ) VALUES (
        p_customer_id, p_set_id, p_pickup_date, p_return_date,
        p_rental_fee, p_advance_paid, 0,
        'booked', v_user_id, p_idempotency_key
    ) RETURNING id INTO v_rental_id;

    -- Atomically expand and insert all component items into rental_items
    -- Native GiST constraint 'no_double_booking' rolls back entire transaction if any item is booked
    FOR v_item IN (
        SELECT item_id FROM public.set_items WHERE set_id = p_set_id ORDER BY item_id ASC
    ) LOOP
        INSERT INTO public.rental_items (
            rental_id, item_id, set_id, pieces_out, condition_out
        ) VALUES (
            v_rental_id, v_item.item_id, p_set_id, 1, 'good'
        );
        v_item_count := v_item_count + 1;
    END LOOP;

    IF v_item_count = 0 THEN
        RAISE EXCEPTION 'Set % has no component items.', p_set_id;
    END IF;

    -- Record initial advance cash payment if provided
    IF p_advance_paid > 0 THEN
        INSERT INTO public.payments (
            rental_id, type, amount, payment_method, created_by
        ) VALUES (
            v_rental_id, 'advance', p_advance_paid, 'cash', v_user_id
        );
    END IF;

    RETURN v_rental_id;
END;
$$;

-- ------------------------------------------------------------------------------
-- SECTION 8: OFFLINE SYNC CONFLICT MANAGEMENT (STRICT SCENARIO A & B RULES)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.offline_conflicts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_tx_id TEXT UNIQUE NOT NULL,
    device_id TEXT,
    customer_id UUID REFERENCES public.customers(id),
    item_id UUID REFERENCES public.items(id),
    set_id UUID REFERENCES public.sets(id),
    pickup_date DATE NOT NULL,
    return_date DATE NOT NULL,
    rental_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (rental_fee >= 0),
    advance_paid NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (advance_paid >= 0),
    existing_rental_id UUID REFERENCES public.rentals(id),
    contending_rental_id UUID REFERENCES public.rentals(id),
    conflict_reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    resolved_at TIMESTAMPTZ,
    resolved_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_offline_conflicts_tx ON public.offline_conflicts(client_tx_id);
CREATE INDEX IF NOT EXISTS idx_offline_conflicts_status ON public.offline_conflicts(status);

-- PG15 Transaction Safe: use ::text to check 'pending_conflict'
CREATE OR REPLACE FUNCTION public.trg_sync_rental_status_to_items()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_active BOOLEAN;
BEGIN
    IF (NEW.status::text IN ('cancelled', 'returned', 'pending_conflict')) OR NEW.deleted_at IS NOT NULL THEN
        v_active := FALSE;
    ELSE
        v_active := TRUE;
    END IF;

    UPDATE public.rental_items
    SET is_active = v_active
    WHERE rental_id = NEW.id;

    IF (OLD.pickup_date IS DISTINCT FROM NEW.pickup_date) OR (OLD.return_date IS DISTINCT FROM NEW.return_date) THEN
        DECLARE
            v_buf_before INT;
            v_buf_after INT;
        BEGIN
            SELECT buffer_days_before, buffer_days_after
            INTO v_buf_before, v_buf_after
            FROM public.settings
            LIMIT 1;

            UPDATE public.rental_items
            SET blocked_range = daterange(NEW.pickup_date - COALESCE(v_buf_before, 0), NEW.return_date + COALESCE(v_buf_after, 1), '[]')
            WHERE rental_id = NEW.id;
        END;
    END IF;

    RETURN NEW;
END;
$$;

-- Secure Offline Sync Procedure with Explicit Row Locking
CREATE OR REPLACE FUNCTION public.sync_offline_rental(
    p_client_tx_id TEXT,
    p_device_id TEXT,
    p_customer_id UUID,
    p_item_id UUID,
    p_pickup_date DATE,
    p_return_date DATE,
    p_rental_fee NUMERIC,
    p_advance_paid NUMERIC
)
RETURNS JSON
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_existing_rental RECORD;
    v_new_rental_id UUID;
    v_conflict_id UUID;
    v_blocked_range DATERANGE;
    v_buf_before INT;
    v_buf_after INT;
    v_is_existing_confirmed BOOLEAN := FALSE;
BEGIN
    v_user_id := auth.uid();

    -- Scenario C: Idempotency check across rentals and offline_conflicts
    IF EXISTS (SELECT 1 FROM public.rentals WHERE idempotency_key = p_client_tx_id) 
       OR EXISTS (SELECT 1 FROM public.offline_conflicts WHERE client_tx_id = p_client_tx_id) THEN
        RETURN json_build_object('status', 'already_synced', 'tx_id', p_client_tx_id);
    END IF;

    -- Scenario D: Explicit row lock on the physical item to serialize concurrent syncs
    PERFORM id FROM public.items WHERE id = p_item_id FOR UPDATE;

    SELECT buffer_days_before, buffer_days_after INTO v_buf_before, v_buf_after FROM public.settings LIMIT 1;
    v_blocked_range := daterange(p_pickup_date - COALESCE(v_buf_before, 0), p_return_date + COALESCE(v_buf_after, 1), '[]');

    -- Inspect active overlapping rental for this physical item
    SELECT r.id, r.status::text AS status, r.idempotency_key INTO v_existing_rental
    FROM public.rental_items ri
    JOIN public.rentals r ON ri.rental_id = r.id
    WHERE ri.item_id = p_item_id
      AND ri.is_active = TRUE
      AND ri.blocked_range && v_blocked_range
      AND r.deleted_at IS NULL
    LIMIT 1;

    IF v_existing_rental.id IS NOT NULL THEN
        v_is_existing_confirmed := (v_existing_rental.status IN ('picked_up', 'booked'));

        IF v_is_existing_confirmed AND v_existing_rental.idempotency_key IS NULL THEN
            -- SCENARIO B: Existing booking is a confirmed ONLINE reservation.
            -- It must NEVER be demoted!
            INSERT INTO public.rentals (
                customer_id, pickup_date, return_date, rental_fee, advance_paid, deposit_amount,
                status, created_by, idempotency_key
            ) VALUES (
                p_customer_id, p_pickup_date, p_return_date, p_rental_fee, p_advance_paid, 0,
                'pending_conflict', v_user_id, p_client_tx_id
            ) RETURNING id INTO v_new_rental_id;

            INSERT INTO public.rental_items (rental_id, item_id, pieces_out, condition_out, is_active, blocked_range)
            VALUES (v_new_rental_id, p_item_id, 1, 'good', FALSE, v_blocked_range);

            INSERT INTO public.offline_conflicts (
                client_tx_id, device_id, customer_id, item_id, pickup_date, return_date,
                rental_fee, advance_paid, existing_rental_id, contending_rental_id, conflict_reason
            ) VALUES (
                p_client_tx_id, p_device_id, p_customer_id, p_item_id, p_pickup_date, p_return_date,
                p_rental_fee, p_advance_paid, v_existing_rental.id, v_new_rental_id,
                'Offline booking collided with confirmed online reservation. Existing reservation was preserved.'
            ) RETURNING id INTO v_conflict_id;

            RETURN json_build_object('status', 'conflict_staged_online_preserved', 'conflict_id', v_conflict_id);
        ELSE
            -- SCENARIO A: Concurrent offline syncs or unconfirmed bookings.
            -- Demote existing rental so neither automatically wins:
            UPDATE public.rentals SET status = 'pending_conflict' WHERE id = v_existing_rental.id;

            INSERT INTO public.rentals (
                customer_id, pickup_date, return_date, rental_fee, advance_paid, deposit_amount,
                status, created_by, idempotency_key
            ) VALUES (
                p_customer_id, p_pickup_date, p_return_date, p_rental_fee, p_advance_paid, 0,
                'pending_conflict', v_user_id, p_client_tx_id
            ) RETURNING id INTO v_new_rental_id;

            INSERT INTO public.rental_items (rental_id, item_id, pieces_out, condition_out, is_active, blocked_range)
            VALUES (v_new_rental_id, p_item_id, 1, 'good', FALSE, v_blocked_range);

            INSERT INTO public.offline_conflicts (
                client_tx_id, device_id, customer_id, item_id, pickup_date, return_date,
                rental_fee, advance_paid, existing_rental_id, contending_rental_id, conflict_reason
            ) VALUES (
                p_client_tx_id, p_device_id, p_customer_id, p_item_id, p_pickup_date, p_return_date,
                p_rental_fee, p_advance_paid, v_existing_rental.id, v_new_rental_id,
                'Concurrent offline booking collision: neither automatically wins. Both staged for Owner decision.'
            ) RETURNING id INTO v_conflict_id;

            RETURN json_build_object('status', 'conflict_staged', 'conflict_id', v_conflict_id);
        END IF;
    ELSE
        -- Clean sync: No conflicts
        INSERT INTO public.rentals (
            customer_id, pickup_date, return_date, rental_fee, advance_paid, deposit_amount,
            status, created_by, idempotency_key
        ) VALUES (
            p_customer_id, p_pickup_date, p_return_date, p_rental_fee, p_advance_paid, 0,
            'booked', v_user_id, p_client_tx_id
        ) RETURNING id INTO v_new_rental_id;

        INSERT INTO public.rental_items (rental_id, item_id, pieces_out, condition_out)
        VALUES (v_new_rental_id, p_item_id, 1, 'good');

        IF p_advance_paid > 0 THEN
            INSERT INTO public.payments (rental_id, type, amount, payment_method, created_by)
            VALUES (v_new_rental_id, 'advance', p_advance_paid, 'cash', v_user_id);
        END IF;

        RETURN json_build_object('status', 'synced_booked', 'rental_id', v_new_rental_id);
    END IF;
END;
$$;

-- Secure Owner Conflict Resolution RPC
CREATE OR REPLACE FUNCTION public.resolve_offline_conflict(
    p_conflict_id UUID,
    p_decision TEXT -- 'approve_contending' or 'approve_existing' or 'reject_both'
)
RETURNS JSON
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_c RECORD;
    v_owner_id UUID;
BEGIN
    IF NOT public.is_owner() THEN
        RAISE EXCEPTION 'Access denied: Only owners can resolve offline sync conflicts.';
    END IF;

    v_owner_id := auth.uid();

    SELECT * INTO v_c FROM public.offline_conflicts WHERE id = p_conflict_id FOR UPDATE;
    IF v_c.id IS NULL THEN
        RAISE EXCEPTION 'Conflict % not found.', p_conflict_id;
    END IF;

    IF v_c.status != 'pending' THEN
        RAISE EXCEPTION 'Conflict % is already resolved.', p_conflict_id;
    END IF;

    IF p_decision = 'approve_contending' THEN
        UPDATE public.rentals SET status = 'booked' WHERE id = v_c.contending_rental_id;
        IF v_c.existing_rental_id IS NOT NULL THEN
            UPDATE public.rentals SET status = 'cancelled' WHERE id = v_c.existing_rental_id;
        END IF;
        UPDATE public.offline_conflicts SET status = 'approved', resolved_at = NOW(), resolved_by = v_owner_id WHERE id = p_conflict_id;
    ELSIF p_decision = 'approve_existing' THEN
        IF v_c.existing_rental_id IS NOT NULL THEN
            UPDATE public.rentals SET status = 'booked' WHERE id = v_c.existing_rental_id;
        END IF;
        UPDATE public.rentals SET status = 'cancelled' WHERE id = v_c.contending_rental_id;
        UPDATE public.offline_conflicts SET status = 'approved', resolved_at = NOW(), resolved_by = v_owner_id WHERE id = p_conflict_id;
    ELSE
        -- Reject both
        IF v_c.existing_rental_id IS NOT NULL THEN
            UPDATE public.rentals SET status = 'cancelled' WHERE id = v_c.existing_rental_id;
        END IF;
        UPDATE public.rentals SET status = 'cancelled' WHERE id = v_c.contending_rental_id;
        UPDATE public.offline_conflicts SET status = 'rejected', resolved_at = NOW(), resolved_by = v_owner_id WHERE id = p_conflict_id;
    END IF;

    RETURN json_build_object('success', true, 'decision', p_decision);
END;
$$;

-- ------------------------------------------------------------------------------
-- SECTION 9: STAFF PERMISSIONS (SOFT DELETE & RESTORE WITHOUT PRICE EDITS)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_prevent_staff_price_or_delete()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_owner() THEN
        IF (OLD.daily_rent_price IS DISTINCT FROM NEW.daily_rent_price)
           OR (OLD.late_fee_per_day IS DISTINCT FROM NEW.late_fee_per_day)
           OR (OLD.purchase_price IS DISTINCT FROM NEW.purchase_price) THEN
            RAISE EXCEPTION 'Access denied: Staff cannot edit item prices.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE VIEW public.items_staff_view
WITH (security_barrier = true) AS
SELECT
    id,
    code,
    name,
    set_group,
    pieces_count,
    daily_rent_price,
    late_fee_per_day,
    status,
    photo_url,
    notes,
    created_at,
    deleted_at,
    deleted_by
FROM public.items;

REVOKE ALL ON public.items_staff_view FROM public, anon;
GRANT SELECT ON public.items_staff_view TO authenticated;

-- ------------------------------------------------------------------------------
-- SECTION 10: OWNER FINANCIAL DASHBOARD RPC (SECURITY DEFINER & OWNER PRIVILEGED)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_owner_financial_dashboard(
    p_start_date DATE DEFAULT '1970-01-01',
    p_end_date DATE DEFAULT '2099-12-31'
)
RETURNS JSON
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_total_revenue NUMERIC := 0;
    v_total_payments NUMERIC := 0;
    v_outstanding_balance NUMERIC := 0;
    v_active_rentals INT := 0;
    v_overdue_rentals INT := 0;
    v_total_items INT := 0;
    v_available_items INT := 0;
    v_rented_items INT := 0;
    v_damaged_items INT := 0;
    v_total_sets INT := 0;
    v_total_customers INT := 0;
    v_pending_conflicts INT := 0;
BEGIN
    IF NOT public.is_owner() THEN
        RAISE EXCEPTION 'Access denied: Only owners can access the Business Dashboard financial data.';
    END IF;

    SELECT COUNT(*) INTO v_total_items FROM public.items WHERE deleted_at IS NULL;
    SELECT COUNT(*) INTO v_available_items FROM public.items WHERE deleted_at IS NULL AND status::text IN ('in_shop', 'available');
    SELECT COUNT(*) INTO v_rented_items FROM public.items WHERE deleted_at IS NULL AND status::text = 'rented';
    SELECT COUNT(*) INTO v_damaged_items FROM public.items WHERE deleted_at IS NULL AND status::text = 'damaged';
    SELECT COUNT(*) INTO v_total_sets FROM public.sets WHERE deleted_at IS NULL;
    SELECT COUNT(*) INTO v_total_customers FROM public.customers WHERE deleted_at IS NULL;

    SELECT COUNT(*) INTO v_active_rentals FROM public.rentals WHERE deleted_at IS NULL AND status::text IN ('booked', 'picked_up');
    SELECT COUNT(*) INTO v_overdue_rentals FROM public.rentals WHERE deleted_at IS NULL AND status::text = 'picked_up' AND return_date < CURRENT_DATE;

    SELECT COALESCE(SUM(rental_fee), 0) INTO v_total_revenue
    FROM public.rentals
    WHERE deleted_at IS NULL AND status::text NOT IN ('cancelled', 'pending_conflict')
      AND pickup_date >= p_start_date AND pickup_date <= p_end_date;

    SELECT COALESCE(SUM(amount), 0) INTO v_total_payments
    FROM public.payments
    WHERE deleted_at IS NULL
      AND paid_at::DATE >= p_start_date AND paid_at::DATE <= p_end_date;

    SELECT COALESCE(SUM(GREATEST(0, r.rental_fee - COALESCE(p.paid_sum, 0))), 0)
    INTO v_outstanding_balance
    FROM public.rentals r
    LEFT JOIN (
        SELECT rental_id, SUM(amount) AS paid_sum
        FROM public.payments
        WHERE deleted_at IS NULL
        GROUP BY rental_id
    ) p ON r.id = p.rental_id
    WHERE r.deleted_at IS NULL AND r.status::text NOT IN ('cancelled', 'pending_conflict')
      AND r.pickup_date >= p_start_date AND r.pickup_date <= p_end_date;

    SELECT COUNT(*) INTO v_pending_conflicts
    FROM public.offline_conflicts
    WHERE status = 'pending';

    RETURN json_build_object(
        'start_date', p_start_date,
        'end_date', p_end_date,
        'inventory', json_build_object(
            'total_items', v_total_items,
            'available_items', v_available_items,
            'rented_items', v_rented_items,
            'damaged_items', v_damaged_items,
            'total_sets', v_total_sets,
            'total_customers', v_total_customers
        ),
        'financials', json_build_object(
            'total_rental_revenue', v_total_revenue,
            'total_payments_received', v_total_payments,
            'outstanding_balance', v_outstanding_balance
        ),
        'rentals', json_build_object(
            'active_rentals', v_active_rentals,
            'overdue_rentals', v_overdue_rentals,
            'pending_offline_conflicts', v_pending_conflicts
        )
    );
END;
$$;

-- Privilege boundaries: Revoke public/anon, grant to authenticated
REVOKE ALL ON FUNCTION public.get_owner_financial_dashboard FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_owner_financial_dashboard TO authenticated;

REVOKE ALL ON FUNCTION public.sync_offline_rental FROM public, anon;
GRANT EXECUTE ON FUNCTION public.sync_offline_rental TO authenticated;

REVOKE ALL ON FUNCTION public.resolve_offline_conflict FROM public, anon;
GRANT EXECUTE ON FUNCTION public.resolve_offline_conflict TO authenticated;

REVOKE ALL ON FUNCTION public.create_set_rental FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_set_rental TO authenticated;

-- ------------------------------------------------------------------------------
-- SECTION 11: ROW LEVEL SECURITY FOR SETS AND OFFLINE CONFLICTS
-- ------------------------------------------------------------------------------
ALTER TABLE public.sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.set_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offline_conflicts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sets_select ON public.sets;
CREATE POLICY sets_select ON public.sets FOR SELECT TO authenticated USING (public.is_staff_or_owner());

DROP POLICY IF EXISTS sets_insert ON public.sets;
CREATE POLICY sets_insert ON public.sets FOR INSERT TO authenticated WITH CHECK (public.is_staff_or_owner());

DROP POLICY IF EXISTS sets_update ON public.sets;
CREATE POLICY sets_update ON public.sets FOR UPDATE TO authenticated USING (public.is_staff_or_owner());

DROP POLICY IF EXISTS set_items_select ON public.set_items;
CREATE POLICY set_items_select ON public.set_items FOR SELECT TO authenticated USING (public.is_staff_or_owner());

DROP POLICY IF EXISTS set_items_insert ON public.set_items;
CREATE POLICY set_items_insert ON public.set_items FOR INSERT TO authenticated WITH CHECK (public.is_staff_or_owner());

DROP POLICY IF EXISTS set_items_delete ON public.set_items;
CREATE POLICY set_items_delete ON public.set_items FOR DELETE TO authenticated USING (public.is_staff_or_owner());

DROP POLICY IF EXISTS offline_conflicts_select ON public.offline_conflicts;
CREATE POLICY offline_conflicts_select ON public.offline_conflicts FOR SELECT TO authenticated USING (public.is_staff_or_owner());

DROP POLICY IF EXISTS offline_conflicts_insert ON public.offline_conflicts;
CREATE POLICY offline_conflicts_insert ON public.offline_conflicts FOR INSERT TO authenticated WITH CHECK (public.is_staff_or_owner());

DROP POLICY IF EXISTS offline_conflicts_update_owner_only ON public.offline_conflicts;
CREATE POLICY offline_conflicts_update_owner_only ON public.offline_conflicts FOR UPDATE TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());

DROP TRIGGER IF EXISTS audit_sets ON public.sets;
CREATE TRIGGER audit_sets AFTER INSERT OR UPDATE ON public.sets
FOR EACH ROW EXECUTE FUNCTION public.fn_audit_logger();
