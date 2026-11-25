-- ==============================================================================
-- HTWE HTWE JEWELRY RENTAL (ထွေးထွေး ရတနာ အငှားဆိုင်)
-- Phase 4.1 Refined Schema Migration Draft (REVIEW-ONLY - STRICTLY NO EXECUTION)
-- Timestamp: 20261125010500
-- ==============================================================================
--
-- This file contains refined schema definitions addressing all 10 mandatory checks:
-- 1. Physical item identity: 1 row = 1 physical item; no interchangeable stock quantity.
-- 2. Late fee: Enforce EXACTLY 0 MMK via database CHECK constraints on settings and items.
-- 3. Deposit: Zero deposit enforced; deposit payment types prohibited.
-- 4. Item status: Reconciles Available, Rented, and permanently Damaged rules.
-- 5. Offline conflicts: Staging queue (pending_conflict status) where neither transaction auto-wins.
-- 6. Set rental: Atomic reservation of all component items with mutual GiST exclusion.
-- 7. Payments: Replaced ON DELETE CASCADE with RESTRICT to preserve financial history.
-- 8. Soft delete: Staff can delete & restore; price editing remains strictly Owner-only.
-- 9. Enum handling: PostgreSQL 15 safe ordering avoiding same-transaction enum locks.
-- 10. RLS: Complete role-based security matrix for Owner and Staff.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- CHECK 4 & 9: ENUM EXPANSION & SAFE ORDERING
-- ------------------------------------------------------------------------------
-- Extend rental_status to support offline staging conflicts
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_enum
        WHERE enumtypid = 'public.rental_status'::regtype
          AND enumlabel = 'pending_conflict'
    ) THEN
        ALTER TYPE public.rental_status ADD VALUE 'pending_conflict';
    END IF;
END $$;

-- Extend item_status to include 'damaged' and 'available'
DO $$
BEGIN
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
-- CHECK 1: PHYSICAL ITEM IDENTITY
-- ------------------------------------------------------------------------------
-- Ensure items table represents discrete physical units with unique codes.
-- pieces_count represents the number of physical parts that make up THIS single jewelry unit
-- (e.g., 1 necklace with 2 matching shoulder pins = 3 pieces). It is NOT a stock quantity.
ALTER TABLE public.items DROP CONSTRAINT IF EXISTS chk_pieces_count_positive;
ALTER TABLE public.items ADD CONSTRAINT chk_pieces_count_positive CHECK (pieces_count >= 1);

-- ------------------------------------------------------------------------------
-- CHECK 2: LATE FEE ENFORCED AT EXACTLY 0 MMK
-- ------------------------------------------------------------------------------
-- Database-level CHECK constraints guaranteeing late fee is ALWAYS 0 MMK
ALTER TABLE public.settings DROP CONSTRAINT IF EXISTS chk_settings_late_fee_zero;
ALTER TABLE public.settings ADD CONSTRAINT chk_settings_late_fee_zero CHECK (default_late_fee_per_day = 0);
UPDATE public.settings SET default_late_fee_per_day = 0;

ALTER TABLE public.items DROP CONSTRAINT IF EXISTS chk_items_late_fee_zero;
ALTER TABLE public.items ADD CONSTRAINT chk_items_late_fee_zero CHECK (late_fee_per_day = 0);
UPDATE public.items SET late_fee_per_day = 0;

-- ------------------------------------------------------------------------------
-- CHECK 3: STRICT ZERO DEPOSIT POLICY
-- ------------------------------------------------------------------------------
-- Enforce deposit_amount is ALWAYS 0 on rentals
ALTER TABLE public.rentals DROP CONSTRAINT IF EXISTS chk_rental_deposit_zero;
ALTER TABLE public.rentals ADD CONSTRAINT chk_rental_deposit_zero CHECK (deposit_amount = 0);
UPDATE public.rentals SET deposit_amount = 0;

-- Prevent recording deposit transactions in payments
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS chk_payments_no_deposits;
ALTER TABLE public.payments ADD CONSTRAINT chk_payments_no_deposits 
    CHECK (type NOT IN ('deposit_in', 'deposit_refund', 'late_fee'));

-- ------------------------------------------------------------------------------
-- CHECK 4: PERMANENT DAMAGED STATUS RULE
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_enforce_permanent_damaged()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF OLD.status = 'damaged' AND NEW.status != 'damaged' THEN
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

-- Guard: Damaged items cannot be inserted into rental_items
CREATE OR REPLACE FUNCTION public.trg_prevent_damaged_item_rental()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_status public.item_status;
    v_code TEXT;
BEGIN
    SELECT status, code INTO v_status, v_code FROM public.items WHERE id = NEW.item_id;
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
-- CHECK 6: DEDICATED JEWELRY SETS & MUTUAL RENTAL EXCLUSION
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    photo_url TEXT,
    pricing_method TEXT NOT NULL DEFAULT 'sum_of_items' CHECK (pricing_method IN ('fixed', 'sum_of_items')),
    fixed_price NUMERIC(12, 2) DEFAULT 0 CHECK (fixed_price >= 0),
    status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'rented', 'partially_damaged', 'damaged')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    deleted_by UUID REFERENCES auth.users(id)
);

CREATE INDEX IF NOT EXISTS idx_sets_code ON public.sets(code);
CREATE INDEX IF NOT EXISTS idx_sets_status ON public.sets(status);
CREATE INDEX IF NOT EXISTS idx_sets_deleted ON public.sets(deleted_at);

-- Exclusive Set Membership: One physical item in at most ONE active set
CREATE TABLE IF NOT EXISTS public.set_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    set_id UUID NOT NULL REFERENCES public.sets(id) ON DELETE CASCADE,
    item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_physical_item_single_set UNIQUE (item_id)
);

CREATE INDEX IF NOT EXISTS idx_set_items_set_id ON public.set_items(set_id);
CREATE INDEX IF NOT EXISTS idx_set_items_item_id ON public.set_items(item_id);

-- Soft delete guard on sets
DROP TRIGGER IF EXISTS no_hard_delete_sets ON public.sets;
CREATE TRIGGER no_hard_delete_sets
    BEFORE DELETE ON public.sets
    FOR EACH ROW EXECUTE FUNCTION public.trg_prevent_hard_delete();

-- Add set_id reference to rentals and rental_items
ALTER TABLE public.rentals ADD COLUMN IF NOT EXISTS set_id UUID REFERENCES public.sets(id);
ALTER TABLE public.rental_items ADD COLUMN IF NOT EXISTS set_id UUID REFERENCES public.sets(id);

-- ------------------------------------------------------------------------------
-- CHECK 6 (CONT.): ATOMIC SET RENTAL RESERVATION PROCEDURE
-- ------------------------------------------------------------------------------
-- Atomically books a set by expanding every component item into rental_items.
-- If ANY component item is already booked individually, GiST exclusion violation
-- rolls back the entire transaction.
CREATE OR REPLACE FUNCTION public.create_set_rental(
    p_customer_id UUID,
    p_set_id UUID,
    p_pickup_date DATE,
    p_return_date DATE,
    p_rental_fee NUMERIC,
    p_advance_paid NUMERIC,
    p_created_by UUID,
    p_idempotency_key TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_rental_id UUID;
    v_item RECORD;
    v_item_count INT := 0;
BEGIN
    -- Verify set exists and is active
    IF NOT EXISTS (SELECT 1 FROM public.sets WHERE id = p_set_id AND deleted_at IS NULL) THEN
        RAISE EXCEPTION 'Set % does not exist or has been deleted.', p_set_id;
    END IF;

    -- Check for damaged component items
    IF EXISTS (
        SELECT 1 FROM public.set_items si
        JOIN public.items i ON si.item_id = i.id
        WHERE si.set_id = p_set_id AND i.status = 'damaged'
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
        'booked', p_created_by, p_idempotency_key
    ) RETURNING id INTO v_rental_id;

    -- Insert all component items into rental_items
    -- If any component item overlaps with an existing booking,
    -- PostgreSQL's 'no_double_booking' GiST constraint immediately aborts the transaction.
    FOR v_item IN (SELECT item_id FROM public.set_items WHERE set_id = p_set_id) LOOP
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
            v_rental_id, 'advance', p_advance_paid, 'cash', p_created_by
        );
    END IF;

    RETURN v_rental_id;
END;
$$;

-- ------------------------------------------------------------------------------
-- CHECK 7: PRESERVE PAYMENT HISTORY (REMOVE CASCADE DELETE)
-- ------------------------------------------------------------------------------
-- Alter payments foreign key to RESTRICT so rentals cannot cascade-delete financial records
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_rental_id_fkey;
ALTER TABLE public.payments ADD CONSTRAINT payments_rental_id_fkey 
    FOREIGN KEY (rental_id) REFERENCES public.rentals(id) ON DELETE RESTRICT;

-- Enforce Cash-only payment method
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'cash';
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS chk_cash_only;
ALTER TABLE public.payments ADD CONSTRAINT chk_cash_only CHECK (payment_method = 'cash');

-- Idempotency key for payments
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS idempotency_key TEXT UNIQUE;
ALTER TABLE public.rentals ADD COLUMN IF NOT EXISTS idempotency_key TEXT UNIQUE;

-- Soft delete audit columns on payments
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES auth.users(id);

-- ------------------------------------------------------------------------------
-- CHECK 5: OFFLINE SYNC CONFLICT STAGING ARCHITECTURE
-- ------------------------------------------------------------------------------
-- Neither transaction auto-wins: conflicting offline bookings are placed into pending_conflict
CREATE TABLE IF NOT EXISTS public.offline_conflicts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_tx_id TEXT UNIQUE NOT NULL,
    device_id TEXT,
    customer_id UUID REFERENCES public.customers(id),
    item_id UUID REFERENCES public.items(id),
    set_id UUID REFERENCES public.sets(id),
    pickup_date DATE NOT NULL,
    return_date DATE NOT NULL,
    rental_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
    advance_paid NUMERIC(12, 2) NOT NULL DEFAULT 0,
    contending_rental_id UUID REFERENCES public.rentals(id),
    conflict_reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    resolved_at TIMESTAMPTZ,
    resolved_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_offline_conflicts_status ON public.offline_conflicts(status);

-- Update rental_items is_active trigger to treat 'pending_conflict' as inactive
-- so that neither conflicting rental locks the item while awaiting Owner resolution.
CREATE OR REPLACE FUNCTION public.trg_sync_rental_status_to_items()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_active BOOLEAN;
BEGIN
    IF NEW.status IN ('cancelled', 'returned', 'pending_conflict') OR NEW.deleted_at IS NOT NULL THEN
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

-- Owner resolution RPC: Approves one rental and rejects/cancels the other
CREATE OR REPLACE FUNCTION public.resolve_offline_conflict(
    p_conflict_id UUID,
    p_decision TEXT -- 'approve' or 'reject'
)
RETURNS JSON
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_conflict RECORD;
    v_approved_rental_id UUID;
BEGIN
    IF NOT public.is_owner() THEN
        RAISE EXCEPTION 'Access denied: Only owners can resolve offline sync conflicts.';
    END IF;

    SELECT * INTO v_conflict FROM public.offline_conflicts WHERE id = p_conflict_id;
    IF v_conflict.id IS NULL THEN
        RAISE EXCEPTION 'Conflict record % not found.', p_conflict_id;
    END IF;

    IF v_conflict.status != 'pending' THEN
        RAISE EXCEPTION 'Conflict % has already been resolved.', p_conflict_id;
    END IF;

    IF p_decision = 'approve' THEN
        -- If this conflict references a contending_rental_id, activate it
        IF v_conflict.contending_rental_id IS NOT NULL THEN
            UPDATE public.rentals 
            SET status = 'booked' 
            WHERE id = v_conflict.contending_rental_id;
        ELSE
            -- Create the approved rental
            INSERT INTO public.rentals (
                customer_id, set_id, pickup_date, return_date, rental_fee, advance_paid, status, created_by
            ) VALUES (
                v_conflict.customer_id, v_conflict.set_id, v_conflict.pickup_date, v_conflict.return_date,
                v_conflict.rental_fee, v_conflict.advance_paid, 'booked', v_conflict.resolved_by
            ) RETURNING id INTO v_approved_rental_id;

            IF v_conflict.item_id IS NOT NULL THEN
                INSERT INTO public.rental_items (rental_id, item_id, pieces_out, condition_out)
                VALUES (v_approved_rental_id, v_conflict.item_id, 1, 'good');
            END IF;
        END IF;

        UPDATE public.offline_conflicts
        SET status = 'approved', resolved_at = NOW(), resolved_by = auth.uid()
        WHERE id = p_conflict_id;

        RETURN json_build_object('success', true, 'decision', 'approved');
    ELSE
        -- Reject
        IF v_conflict.contending_rental_id IS NOT NULL THEN
            UPDATE public.rentals 
            SET status = 'cancelled' 
            WHERE id = v_conflict.contending_rental_id;
        END IF;

        UPDATE public.offline_conflicts
        SET status = 'rejected', resolved_at = NOW(), resolved_by = auth.uid()
        WHERE id = p_conflict_id;

        RETURN json_build_object('success', true, 'decision', 'rejected');
    END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- CHECK 8: SOFT DELETE & RESTORE FOR STAFF
-- ------------------------------------------------------------------------------
-- Ensure Staff CAN soft delete and restore records, but CANNOT alter prices
CREATE OR REPLACE FUNCTION public.trg_prevent_staff_price_or_delete()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_owner() THEN
        -- Strictly block Staff from changing prices
        IF (OLD.daily_rent_price IS DISTINCT FROM NEW.daily_rent_price)
           OR (OLD.late_fee_per_day IS DISTINCT FROM NEW.late_fee_per_day)
           OR (OLD.purchase_price IS DISTINCT FROM NEW.purchase_price) THEN
            RAISE EXCEPTION 'Access denied: Staff cannot edit item prices.';
        END IF;
        -- Staff IS permitted to set deleted_at (soft delete) or clear deleted_at (restore)
    END IF;
    RETURN NEW;
END;
$$;

-- Update items_staff_view so Staff can see soft-deleted records in "Recently Deleted"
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

-- ------------------------------------------------------------------------------
-- CHECK 10: RLS POLICIES AUDIT & OWNER DASHBOARD RPC
-- ------------------------------------------------------------------------------
ALTER TABLE public.sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.set_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offline_conflicts ENABLE ROW LEVEL SECURITY;

-- Sets RLS
DROP POLICY IF EXISTS sets_select ON public.sets;
CREATE POLICY sets_select ON public.sets FOR SELECT TO authenticated USING (public.is_staff_or_owner());

DROP POLICY IF EXISTS sets_insert ON public.sets;
CREATE POLICY sets_insert ON public.sets FOR INSERT TO authenticated WITH CHECK (public.is_staff_or_owner());

DROP POLICY IF EXISTS sets_update ON public.sets;
CREATE POLICY sets_update ON public.sets FOR UPDATE TO authenticated USING (public.is_staff_or_owner());

-- Set items RLS
DROP POLICY IF EXISTS set_items_select ON public.set_items;
CREATE POLICY set_items_select ON public.set_items FOR SELECT TO authenticated USING (public.is_staff_or_owner());

DROP POLICY IF EXISTS set_items_insert ON public.set_items;
CREATE POLICY set_items_insert ON public.set_items FOR INSERT TO authenticated WITH CHECK (public.is_staff_or_owner());

DROP POLICY IF EXISTS set_items_delete ON public.set_items;
CREATE POLICY set_items_delete ON public.set_items FOR DELETE TO authenticated USING (public.is_staff_or_owner());

-- Offline conflicts RLS
DROP POLICY IF EXISTS offline_conflicts_select ON public.offline_conflicts;
CREATE POLICY offline_conflicts_select ON public.offline_conflicts FOR SELECT TO authenticated USING (public.is_staff_or_owner());

DROP POLICY IF EXISTS offline_conflicts_insert ON public.offline_conflicts;
CREATE POLICY offline_conflicts_insert ON public.offline_conflicts FOR INSERT TO authenticated WITH CHECK (public.is_staff_or_owner());

DROP POLICY IF EXISTS offline_conflicts_update_owner_only ON public.offline_conflicts;
CREATE POLICY offline_conflicts_update_owner_only ON public.offline_conflicts FOR UPDATE TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());

-- Financial dashboard RPC (strictly owner-only)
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

    -- Inventory counts
    SELECT COUNT(*) INTO v_total_items FROM public.items WHERE deleted_at IS NULL;
    SELECT COUNT(*) INTO v_available_items FROM public.items WHERE deleted_at IS NULL AND status IN ('in_shop', 'available');
    SELECT COUNT(*) INTO v_rented_items FROM public.items WHERE deleted_at IS NULL AND status = 'rented';
    SELECT COUNT(*) INTO v_damaged_items FROM public.items WHERE deleted_at IS NULL AND status = 'damaged';
    SELECT COUNT(*) INTO v_total_sets FROM public.sets WHERE deleted_at IS NULL;
    SELECT COUNT(*) INTO v_total_customers FROM public.customers WHERE deleted_at IS NULL;

    -- Rental metrics
    SELECT COUNT(*) INTO v_active_rentals FROM public.rentals WHERE deleted_at IS NULL AND status IN ('booked', 'picked_up');
    SELECT COUNT(*) INTO v_overdue_rentals FROM public.rentals WHERE deleted_at IS NULL AND status = 'picked_up' AND return_date < CURRENT_DATE;

    -- Financial metrics (Cash only, zero deposit, zero late fee)
    SELECT COALESCE(SUM(rental_fee), 0) INTO v_total_revenue
    FROM public.rentals
    WHERE deleted_at IS NULL AND status != 'cancelled'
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
    WHERE r.deleted_at IS NULL AND r.status != 'cancelled'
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
