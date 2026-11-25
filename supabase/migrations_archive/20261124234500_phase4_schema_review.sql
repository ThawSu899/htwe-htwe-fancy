-- ==============================================================================
-- HTWE HTWE JEWELRY RENTAL (ထွေးထွေး ရတနာ အငှားဆိုင်)
-- Phase 4 Proposed Schema Migration Draft (REVIEW-ONLY - DO NOT EXECUTE YET)
-- Timestamp: 20261124234500
-- ==============================================================================

-- 1. ENUM UPDATES & EXTENSIONS
-- Add 'damaged' status to item_status if not already present
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_enum
        WHERE enumtypid = 'public.item_status'::regtype
          AND enumlabel = 'damaged'
    ) THEN
        ALTER TYPE public.item_status ADD VALUE 'damaged';
    END IF;
END $$;

-- 2. DEDICATED JEWELRY SETS AND SET_ITEMS TABLES
-- Flexible Set Builder supporting Fixed Set Price or Sum of Individual Item Prices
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

-- Set Items junction table: Enforces that one physical item belongs to at most one active set
CREATE TABLE IF NOT EXISTS public.set_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    set_id UUID NOT NULL REFERENCES public.sets(id) ON DELETE CASCADE,
    item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_physical_item_single_set UNIQUE (item_id)
);

CREATE INDEX IF NOT EXISTS idx_set_items_set_id ON public.set_items(set_id);
CREATE INDEX IF NOT EXISTS idx_set_items_item_id ON public.set_items(item_id);

-- Soft delete guard for sets table
CREATE TRIGGER no_hard_delete_sets
    BEFORE DELETE ON public.sets
    FOR EACH ROW EXECUTE FUNCTION public.trg_prevent_hard_delete();

-- 3. PERMANENT DAMAGED STATUS ENFORCEMENT
-- Trigger: Once an item is marked as damaged, it can NEVER revert to available/in_shop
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

-- Guard: Damaged items can NEVER be booked in a rental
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
        RAISE EXCEPTION 'Rental Booking Rejected: Item % is permanently damaged and cannot be rented.', v_code;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_damaged_item_rental ON public.rental_items;
CREATE TRIGGER prevent_damaged_item_rental
    BEFORE INSERT OR UPDATE OF item_id ON public.rental_items
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_prevent_damaged_item_rental();

-- 4. BUSINESS RULES: NO DEPOSITS & LATE FEE ALWAYS 0 MMK
-- Ensure settings defaults late fee to 0 MMK
ALTER TABLE public.settings ALTER COLUMN default_late_fee_per_day SET DEFAULT 0;
UPDATE public.settings SET default_late_fee_per_day = 0;

-- Ensure items default late fee to 0 MMK
ALTER TABLE public.items ALTER COLUMN late_fee_per_day SET DEFAULT 0;

-- Add check on rentals to enforce zero deposit
ALTER TABLE public.rentals DROP CONSTRAINT IF EXISTS chk_zero_deposit;
ALTER TABLE public.rentals ADD CONSTRAINT chk_zero_deposit CHECK (deposit_amount = 0);

-- 5. CASH-ONLY PAYMENTS & TRANSACTION IDEMPOTENCY
-- Add payment_method column defaulting and constrained to 'cash'
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method = 'cash');

-- Add idempotency key to prevent duplicate offline/network syncs
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS idempotency_key TEXT UNIQUE;
ALTER TABLE public.rentals ADD COLUMN IF NOT EXISTS idempotency_key TEXT UNIQUE;

-- Add deleted_by to track which account performed soft delete
ALTER TABLE public.items ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES auth.users(id);
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES auth.users(id);
ALTER TABLE public.rentals ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES auth.users(id);
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES auth.users(id);

-- 6. OFFLINE SYNC CONFLICT MANAGEMENT
-- Tracks concurrent offline bookings of the same item/set for Owner review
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
    conflict_reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    resolved_at TIMESTAMPTZ,
    resolved_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_offline_conflicts_status ON public.offline_conflicts(status);

-- 7. REVISED PERMISSIONS: ALLOW STAFF SOFT-DELETE & RESTORE
-- Updates trigger to permit Staff soft-delete while still protecting prices
CREATE OR REPLACE FUNCTION public.trg_prevent_staff_price_or_delete()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_owner() THEN
        -- Staff cannot edit item prices
        IF (OLD.daily_rent_price IS DISTINCT FROM NEW.daily_rent_price)
           OR (OLD.late_fee_per_day IS DISTINCT FROM NEW.late_fee_per_day)
           OR (OLD.purchase_price IS DISTINCT FROM NEW.purchase_price) THEN
            RAISE EXCEPTION 'Access denied: Staff cannot edit item prices.';
        END IF;
        -- Staff IS permitted to soft-delete (deleted_at) and restore per requirements 4.3 & 13.1
    END IF;
    RETURN NEW;
END;
$$;

-- 8. OWNER-ONLY FINANCIAL DASHBOARD RPC (COMPLIANT WITH ZERO DEPOSIT & CASH RULES)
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
    v_active_rentals_count INT := 0;
    v_overdue_rentals_count INT := 0;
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
    SELECT COUNT(*) INTO v_available_items FROM public.items WHERE deleted_at IS NULL AND status = 'in_shop';
    SELECT COUNT(*) INTO v_rented_items FROM public.items WHERE deleted_at IS NULL AND status = 'rented';
    SELECT COUNT(*) INTO v_damaged_items FROM public.items WHERE deleted_at IS NULL AND status = 'damaged';
    SELECT COUNT(*) INTO v_total_sets FROM public.sets WHERE deleted_at IS NULL;
    SELECT COUNT(*) INTO v_total_customers FROM public.customers WHERE deleted_at IS NULL;

    -- Rental and financial metrics
    SELECT COUNT(*) INTO v_active_rentals_count 
    FROM public.rentals 
    WHERE deleted_at IS NULL AND status IN ('booked', 'picked_up');

    SELECT COUNT(*) INTO v_overdue_rentals_count 
    FROM public.rentals 
    WHERE deleted_at IS NULL AND status = 'picked_up' AND return_date < CURRENT_DATE;

    SELECT COALESCE(SUM(rental_fee), 0) INTO v_total_revenue
    FROM public.rentals
    WHERE deleted_at IS NULL AND status != 'cancelled'
      AND pickup_date >= p_start_date AND pickup_date <= p_end_date;

    SELECT COALESCE(SUM(amount), 0) INTO v_total_payments
    FROM public.payments
    WHERE paid_at::DATE >= p_start_date AND paid_at::DATE <= p_end_date;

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
            'active_rentals', v_active_rentals_count,
            'overdue_rentals', v_overdue_rentals_count,
            'pending_offline_conflicts', v_pending_conflicts
        )
    );
END;
$$;

-- 9. ROW LEVEL SECURITY (RLS) FOR NEW TABLES
ALTER TABLE public.sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.set_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offline_conflicts ENABLE ROW LEVEL SECURITY;

-- Sets: Staff and Owner can select and manage
CREATE POLICY sets_select ON public.sets
    FOR SELECT TO authenticated
    USING (public.is_staff_or_owner());

CREATE POLICY sets_insert ON public.sets
    FOR INSERT TO authenticated
    WITH CHECK (public.is_staff_or_owner());

CREATE POLICY sets_update ON public.sets
    FOR UPDATE TO authenticated
    USING (public.is_staff_or_owner());

-- Set items: Staff and Owner can select and manage
CREATE POLICY set_items_select ON public.set_items
    FOR SELECT TO authenticated
    USING (public.is_staff_or_owner());

CREATE POLICY set_items_insert ON public.set_items
    FOR INSERT TO authenticated
    WITH CHECK (public.is_staff_or_owner());

CREATE POLICY set_items_delete ON public.set_items
    FOR DELETE TO authenticated
    USING (public.is_staff_or_owner());

-- Offline conflicts: Staff can insert; only Owner can update/approve
CREATE POLICY offline_conflicts_select ON public.offline_conflicts
    FOR SELECT TO authenticated
    USING (public.is_staff_or_owner());

CREATE POLICY offline_conflicts_insert ON public.offline_conflicts
    FOR INSERT TO authenticated
    WITH CHECK (public.is_staff_or_owner());

CREATE POLICY offline_conflicts_update_owner_only ON public.offline_conflicts
    FOR UPDATE TO authenticated
    USING (public.is_owner())
    WITH CHECK (public.is_owner());

-- Audit triggers for sets
CREATE TRIGGER audit_sets AFTER INSERT OR UPDATE ON public.sets
FOR EACH ROW EXECUTE FUNCTION public.fn_audit_logger();
