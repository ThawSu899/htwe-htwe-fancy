-- ==============================================================================
-- Htwe Htwe Jewelry Rental Manager (ထွေးထွေး ရတနာ အငှားဆိုင်)
-- Complete Supabase PostgreSQL Schema Migration
-- NOTE: Intended ONLY for fresh, empty Supabase projects.
-- DO NOT RUN AGAINST EXISTING PRODUCTION DATABASES (Contains DROP CASCADE).
-- ==============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- Clean drop of previous definitions (Fresh setup idempotency)
DROP VIEW IF EXISTS public.items_staff_view CASCADE;
DROP TABLE IF EXISTS public.audit_log CASCADE;
DROP TABLE IF EXISTS public.repairs CASCADE;
DROP TABLE IF EXISTS public.payments CASCADE;
DROP TABLE IF EXISTS public.rental_items CASCADE;
DROP TABLE IF EXISTS public.rentals CASCADE;
DROP TABLE IF EXISTS public.customers CASCADE;
DROP TABLE IF EXISTS public.items CASCADE;
DROP TABLE IF EXISTS public.settings CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;

DROP TYPE IF EXISTS public.item_status CASCADE;
DROP TYPE IF EXISTS public.rental_status CASCADE;
DROP TYPE IF EXISTS public.payment_type CASCADE;
DROP TYPE IF EXISTS public.item_condition CASCADE;
DROP TYPE IF EXISTS public.user_role_enum CASCADE;

-- 1. ENUM Types
CREATE TYPE public.item_status AS ENUM ('in_shop', 'rented', 'cleaning', 'repair');
CREATE TYPE public.rental_status AS ENUM ('booked', 'picked_up', 'returned', 'cancelled');
CREATE TYPE public.payment_type AS ENUM ('advance', 'balance', 'deposit_in', 'deposit_refund', 'late_fee', 'damage_fee');
CREATE TYPE public.item_condition AS ENUM ('good', 'minor_damage', 'damaged', 'missing');
CREATE TYPE public.user_role_enum AS ENUM ('owner', 'staff');

-- 2. PROFILES (Maps auth.users to roles: 'owner' or 'staff')
-- NOTE: Primary key is id (matching auth.users.id). No redundant email column is stored.
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    role public.user_role_enum NOT NULL DEFAULT 'staff',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Helper to check if current user is owner
CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'owner'
    );
$$;

-- Helper to check if current user is staff or owner
CREATE OR REPLACE FUNCTION public.is_staff_or_owner()
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role IN ('owner', 'staff')
    );
$$;

-- Trigger: Automatically create a profile entry with 'staff' role when a user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, role)
    VALUES (new.id, 'staff')
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- Trigger: Reject role changes by non-owners, with secure bootstrap mechanism
-- BOOTSTRAP LOGIC & PRIVILEGE ESCALATION PREVENTION:
-- 1. SECURITY DEFINER CAVEAT: Inside a SECURITY DEFINER function, PostgreSQL switches
--    current_user to the function owner ('postgres'). Therefore, checking current_user alone
--    is INSUFFICIENT and unsafe.
-- 2. Instead, we inspect session_user, auth.uid(), request.jwt.claims, request.jwt.claim.sub,
--    and the active session role to determine whether the call originates from an API / JWT context.
-- 3. When ZERO owners exist:
--    - Any authenticated staff or API request is STRICTLY REJECTED.
--    - Only a direct administrative session in Supabase SQL Editor (session_user in 'postgres', 'supabase_admin'
--      with no API/JWT context) can bootstrap the initial owner.
-- 4. When >= 1 owner exists:
--    - API requests strictly require an authenticated existing owner (is_owner() = true).
--    - Administrative SQL Editor sessions remain permitted.
CREATE OR REPLACE FUNCTION public.trg_prevent_unauthorized_role_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_owner_count INT;
    v_jwt_claims TEXT;
    v_jwt_sub TEXT;
    v_session_role TEXT;
    v_is_api_request BOOLEAN;
BEGIN
    IF (OLD.role IS DISTINCT FROM NEW.role) THEN
        SELECT COUNT(*) INTO v_owner_count FROM public.profiles WHERE role = 'owner';

        -- Inspect session context to detect API / PostgREST / JWT callers
        v_jwt_claims := NULLIF(current_setting('request.jwt.claims', true), '');
        v_jwt_sub    := NULLIF(current_setting('request.jwt.claim.sub', true), '');

        BEGIN
            v_session_role := current_setting('role', true);
        EXCEPTION WHEN OTHERS THEN
            v_session_role := NULL;
        END;

        v_is_api_request := (
            auth.uid() IS NOT NULL
            OR v_jwt_claims IS NOT NULL
            OR v_jwt_sub IS NOT NULL
            OR session_user = 'authenticator'
            OR v_session_role IN ('authenticated', 'anon')
        );

        IF v_owner_count > 0 THEN
            -- System already has at least one owner:
            IF v_is_api_request THEN
                IF NOT public.is_owner() THEN
                    RAISE EXCEPTION 'Access denied: Only an owner can change a user role.';
                END IF;
            ELSE
                IF session_user NOT IN ('postgres', 'supabase_admin') THEN
                    RAISE EXCEPTION 'Access denied: Only an owner can change a user role.';
                END IF;
            END IF;
        ELSE
            -- Bootstrap phase: ZERO owners exist.
            -- Authenticated staff or API callers must NEVER use the bootstrap path!
            IF v_is_api_request THEN
                RAISE EXCEPTION 'Access denied: Staff cannot self-promote. Initial owner bootstrap cannot be performed via API or authenticated session.';
            END IF;

            -- Only allow if executed by direct database admin session in Supabase SQL Editor
            IF session_user NOT IN ('postgres', 'supabase_admin') THEN
                RAISE EXCEPTION 'Access denied: Initial owner bootstrap must be executed by direct database administrator in Supabase SQL Editor.';
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER prevent_unauthorized_role_change
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_prevent_unauthorized_role_change();

-- 3. SETTINGS
CREATE TABLE public.settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    buffer_days_before INT NOT NULL DEFAULT 0,
    buffer_days_after INT NOT NULL DEFAULT 1,
    default_late_fee_per_day NUMERIC(12, 2) NOT NULL DEFAULT 5000,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert default settings row if not present
INSERT INTO public.settings (buffer_days_before, buffer_days_after, default_late_fee_per_day)
VALUES (0, 1, 5000);

-- 4. ITEMS (Jewelry inventory)
CREATE TABLE public.items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    set_group TEXT,
    pieces_count INT NOT NULL DEFAULT 1 CHECK (pieces_count >= 1),
    purchase_price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
    daily_rent_price NUMERIC(12, 2) NOT NULL CHECK (daily_rent_price >= 0),
    late_fee_per_day NUMERIC(12, 2) NOT NULL CHECK (late_fee_per_day >= 0),
    status public.item_status NOT NULL DEFAULT 'in_shop',
    photo_url TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_items_code ON public.items(code);
CREATE INDEX idx_items_status ON public.items(status);
CREATE INDEX idx_items_deleted ON public.items(deleted_at);

-- Trigger: Prevent staff from modifying prices or deleting items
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

        IF (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL) THEN
            RAISE EXCEPTION 'Access denied: Staff cannot delete items.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER check_item_update_permissions
    BEFORE UPDATE ON public.items
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_prevent_staff_price_or_delete();

-- 5. STAFF SAFE VIEW (Hides purchase_price and automatically excludes soft-deleted items)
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
    deleted_at
FROM public.items
WHERE deleted_at IS NULL;

-- 6. CUSTOMERS
CREATE TABLE public.customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    phone TEXT UNIQUE NOT NULL,
    phone2 TEXT,
    address TEXT,
    nrc_photo_url TEXT,
    notes TEXT,
    flagged BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_customers_phone ON public.customers(phone);
CREATE INDEX idx_customers_flagged ON public.customers(flagged);

-- 7. RENTALS
CREATE TABLE public.rentals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES public.customers(id),
    pickup_date DATE NOT NULL,
    return_date DATE NOT NULL,
    actual_return_date DATE,
    rental_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (rental_fee >= 0),
    advance_paid NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (advance_paid >= 0),
    deposit_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (deposit_amount >= 0),
    status public.rental_status NOT NULL DEFAULT 'booked',
    notes TEXT,
    created_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT chk_rental_dates CHECK (return_date >= pickup_date)
);

CREATE INDEX idx_rentals_dates ON public.rentals(pickup_date, return_date);
CREATE INDEX idx_rentals_status ON public.rentals(status);

-- 8. RENTAL ITEMS
CREATE TABLE public.rental_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rental_id UUID NOT NULL REFERENCES public.rentals(id) ON DELETE CASCADE,
    item_id UUID NOT NULL REFERENCES public.items(id),
    pieces_out INT NOT NULL DEFAULT 1 CHECK (pieces_out >= 1),
    pieces_in INT CHECK (pieces_in IS NULL OR pieces_in >= 0),
    condition_out public.item_condition NOT NULL DEFAULT 'good',
    condition_in public.item_condition,
    condition_note TEXT,
    photo_out_url TEXT,
    photo_in_url TEXT,
    blocked_range DATERANGE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Exclusion constraint: prevents double-booking at the database level
ALTER TABLE public.rental_items
ADD CONSTRAINT no_double_booking
EXCLUDE USING gist (
    item_id WITH =,
    blocked_range WITH &&
)
WHERE (is_active = TRUE);

CREATE INDEX idx_rental_items_rental ON public.rental_items(rental_id);
CREATE INDEX idx_rental_items_item ON public.rental_items(item_id);

-- 9. PAYMENTS
CREATE TABLE public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rental_id UUID NOT NULL REFERENCES public.rentals(id) ON DELETE CASCADE,
    type public.payment_type NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    paid_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id)
);

CREATE INDEX idx_payments_rental ON public.payments(rental_id);
CREATE INDEX idx_payments_type ON public.payments(type);

-- 10. REPAIRS
CREATE TABLE public.repairs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL REFERENCES public.items(id),
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    cost NUMERIC(12, 2) NOT NULL CHECK (cost >= 0),
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_repairs_item ON public.repairs(item_id);

-- 11. AUDIT LOG
CREATE TABLE public.audit_log (
    id BIGSERIAL PRIMARY KEY,
    table_name TEXT NOT NULL,
    record_id UUID NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE', 'SOFT_DELETE')),
    old_data JSONB,
    new_data JSONB,
    user_id UUID,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_audit_table_record ON public.audit_log(table_name, record_id);

-- ==============================================================================
-- STRICT SOFT DELETE: PROHIBIT HARD DELETE VIA TRIGGER
-- Enforces that hard DELETE is rejected across all operational tables.
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.trg_prevent_hard_delete()
RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'Hard DELETE is strictly prohibited on %. Please use soft delete (deleted_at).', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER no_hard_delete_items
    BEFORE DELETE ON public.items
    FOR EACH ROW EXECUTE FUNCTION public.trg_prevent_hard_delete();

CREATE TRIGGER no_hard_delete_customers
    BEFORE DELETE ON public.customers
    FOR EACH ROW EXECUTE FUNCTION public.trg_prevent_hard_delete();

CREATE TRIGGER no_hard_delete_rentals
    BEFORE DELETE ON public.rentals
    FOR EACH ROW EXECUTE FUNCTION public.trg_prevent_hard_delete();

CREATE TRIGGER no_hard_delete_rental_items
    BEFORE DELETE ON public.rental_items
    FOR EACH ROW EXECUTE FUNCTION public.trg_prevent_hard_delete();

CREATE TRIGGER no_hard_delete_payments
    BEFORE DELETE ON public.payments
    FOR EACH ROW EXECUTE FUNCTION public.trg_prevent_hard_delete();

CREATE TRIGGER no_hard_delete_repairs
    BEFORE DELETE ON public.repairs
    FOR EACH ROW EXECUTE FUNCTION public.trg_prevent_hard_delete();

-- ==============================================================================
-- TRIGGERS & FUNCTIONS
-- ==============================================================================

-- Trigger A: Calculate blocked_range on rental_items BEFORE INSERT or UPDATE
CREATE OR REPLACE FUNCTION public.trg_calculate_blocked_range()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_pickup DATE;
    v_return DATE;
    v_status public.rental_status;
    v_buf_before INT;
    v_buf_after INT;
    v_deleted TIMESTAMPTZ;
BEGIN
    SELECT pickup_date, return_date, status, deleted_at
    INTO v_pickup, v_return, v_status, v_deleted
    FROM public.rentals
    WHERE id = NEW.rental_id;

    IF v_pickup IS NULL OR v_return IS NULL THEN
        RAISE EXCEPTION 'Parent rental % does not exist or has invalid dates', NEW.rental_id;
    END IF;

    SELECT buffer_days_before, buffer_days_after
    INTO v_buf_before, v_buf_after
    FROM public.settings
    LIMIT 1;

    IF v_buf_before IS NULL THEN v_buf_before := 0; END IF;
    IF v_buf_after IS NULL THEN v_buf_after := 1; END IF;

    NEW.blocked_range := daterange(v_pickup - v_buf_before, v_return + v_buf_after, '[]');

    IF v_status IN ('cancelled', 'returned') OR v_deleted IS NOT NULL THEN
        NEW.is_active := FALSE;
    ELSE
        NEW.is_active := TRUE;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER set_rental_item_blocked_range
    BEFORE INSERT OR UPDATE OF rental_id, item_id ON public.rental_items
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_calculate_blocked_range();

-- Trigger B: Keep rental_items.is_active in sync with rentals.status and deleted_at
CREATE OR REPLACE FUNCTION public.trg_sync_rental_status_to_items()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_active BOOLEAN;
BEGIN
    IF NEW.status IN ('cancelled', 'returned') OR NEW.deleted_at IS NOT NULL THEN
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
            SET blocked_range = daterange(NEW.pickup_date - v_buf_before, NEW.return_date + v_buf_after, '[]')
            WHERE rental_id = NEW.id;
        END;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER sync_rental_status_to_items
    AFTER UPDATE OF status, deleted_at, pickup_date, return_date ON public.rentals
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_sync_rental_status_to_items();

-- Trigger C: Generic Audit Logger Trigger Function
CREATE OR REPLACE FUNCTION public.fn_audit_logger()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_action TEXT;
    v_record_id UUID;
    v_user_id UUID;
BEGIN
    v_user_id := auth.uid();

    IF TG_OP = 'INSERT' THEN
        v_action := 'INSERT';
        v_record_id := NEW.id;
        INSERT INTO public.audit_log (table_name, record_id, action, new_data, user_id)
        VALUES (TG_TABLE_NAME, v_record_id, v_action, to_jsonb(NEW), v_user_id);
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
        IF (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL) THEN
            v_action := 'SOFT_DELETE';
        ELSE
            v_action := 'UPDATE';
        END IF;
        v_record_id := NEW.id;
        INSERT INTO audit_log (table_name, record_id, action, old_data, new_data, user_id)
        VALUES (TG_TABLE_NAME, v_record_id, v_action, to_jsonb(OLD), to_jsonb(NEW), v_user_id);
        RETURN NEW;
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER audit_items AFTER INSERT OR UPDATE ON public.items
FOR EACH ROW EXECUTE FUNCTION public.fn_audit_logger();

CREATE TRIGGER audit_customers AFTER INSERT OR UPDATE ON public.customers
FOR EACH ROW EXECUTE FUNCTION public.fn_audit_logger();

CREATE TRIGGER audit_rentals AFTER INSERT OR UPDATE ON public.rentals
FOR EACH ROW EXECUTE FUNCTION public.fn_audit_logger();

CREATE TRIGGER audit_rental_items AFTER INSERT OR UPDATE ON public.rental_items
FOR EACH ROW EXECUTE FUNCTION public.fn_audit_logger();

CREATE TRIGGER audit_payments AFTER INSERT OR UPDATE ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.fn_audit_logger();

CREATE TRIGGER audit_repairs AFTER INSERT OR UPDATE ON public.repairs
FOR EACH ROW EXECUTE FUNCTION public.fn_audit_logger();

-- ==============================================================================
-- OWNER-ONLY RPC: MONEY REPORT
-- SERVER-SIDE SECURITY DEFINER: verifies is_owner() before returning financial data.
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.get_money_report(
    p_start_date DATE DEFAULT '1970-01-01',
    p_end_date DATE DEFAULT '2099-12-31'
)
RETURNS JSON
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_total_advance NUMERIC := 0;
    v_total_balance NUMERIC := 0;
    v_total_late_fee NUMERIC := 0;
    v_total_damage_fee NUMERIC := 0;
    v_total_income NUMERIC := 0;
    v_total_deposit_in NUMERIC := 0;
    v_total_deposit_refund NUMERIC := 0;
    v_deposits_held NUMERIC := 0;
    v_total_repairs NUMERIC := 0;
    v_unpaid_balances NUMERIC := 0;
    v_item_stats JSON;
BEGIN
    IF NOT public.is_owner() THEN
        RAISE EXCEPTION 'Access denied. Only owners can access the Money report.';
    END IF;

    SELECT
        COALESCE(SUM(CASE WHEN type = 'advance' THEN amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN type = 'balance' THEN amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN type = 'late_fee' THEN amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN type = 'damage_fee' THEN amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN type = 'deposit_in' THEN amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN type = 'deposit_refund' THEN amount ELSE 0 END), 0)
    INTO
        v_total_advance,
        v_total_balance,
        v_total_late_fee,
        v_total_damage_fee,
        v_total_deposit_in,
        v_total_deposit_refund
    FROM public.payments
    WHERE paid_at::DATE >= p_start_date AND paid_at::DATE <= p_end_date;

    v_total_income := v_total_advance + v_total_balance + v_total_late_fee + v_total_damage_fee;
    v_deposits_held := v_total_deposit_in - v_total_deposit_refund;

    SELECT COALESCE(SUM(cost), 0)
    INTO v_total_repairs
    FROM public.repairs
    WHERE date >= p_start_date AND date <= p_end_date;

    SELECT COALESCE(SUM(GREATEST(0, r.rental_fee - COALESCE(p.paid_sum, 0))), 0)
    INTO v_unpaid_balances
    FROM public.rentals r
    LEFT JOIN (
        SELECT rental_id, SUM(amount) AS paid_sum
        FROM public.payments
        WHERE type IN ('advance', 'balance')
        GROUP BY rental_id
    ) p ON r.id = p.rental_id
    WHERE r.deleted_at IS NULL
      AND r.status != 'cancelled'
      AND r.pickup_date >= p_start_date AND r.pickup_date <= p_end_date;

    SELECT json_agg(item_row)
    INTO v_item_stats
    FROM (
        SELECT
            i.id,
            i.code,
            i.name,
            i.purchase_price,
            COALESCE(rent_rev.total_rent, 0) AS total_rent_income,
            COALESCE(rep.total_repairs, 0) AS total_repair_cost,
            (COALESCE(rent_rev.total_rent, 0) - COALESCE(rep.total_repairs, 0)) AS net_profit
        FROM public.items i
        LEFT JOIN (
            SELECT ri.item_id, SUM(r.rental_fee) AS total_rent
            FROM public.rental_items ri
            JOIN rentals r ON ri.rental_id = r.id
            WHERE r.status != 'cancelled' AND r.deleted_at IS NULL
            GROUP BY ri.item_id
        ) rent_rev ON i.id = rent_rev.item_id
        LEFT JOIN (
            SELECT item_id, SUM(cost) AS total_repairs
            FROM public.repairs
            GROUP BY item_id
        ) rep ON i.id = rep.item_id
        WHERE i.deleted_at IS NULL
        ORDER BY net_profit DESC
    ) item_row;

    RETURN json_build_object(
        'start_date', p_start_date,
        'end_date', p_end_date,
        'total_income', v_total_income,
        'breakdown', json_build_object(
            'advance', v_total_advance,
            'balance', v_total_balance,
            'late_fee', v_total_late_fee,
            'damage_fee', v_total_damage_fee
        ),
        'deposits_held', v_deposits_held,
        'deposit_in', v_total_deposit_in,
        'deposit_refund', v_total_deposit_refund,
        'total_repairs', v_total_repairs,
        'unpaid_balances', v_unpaid_balances,
        'net_balance', (v_total_income - v_total_repairs),
        'item_stats', COALESCE(v_item_stats, '[]'::json)
    );
END;
$$;

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) & ACCESS CONTROLS
-- ==============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rentals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rental_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repairs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- 1. PROFILES table
CREATE POLICY profiles_select ON public.profiles
    FOR SELECT TO authenticated
    USING (id = auth.uid() OR public.is_owner());

-- Only owner can UPDATE profiles via authenticated API
CREATE POLICY profiles_update_owner_only ON public.profiles
    FOR UPDATE TO authenticated
    USING (public.is_owner())
    WITH CHECK (public.is_owner());

-- 2. ITEMS table
-- Direct SELECT on items is restricted to owner ONLY (protects purchase_price)
CREATE POLICY owner_items_select ON public.items
    FOR SELECT TO authenticated
    USING (public.is_owner());

-- Owner can update (including soft delete)
CREATE POLICY owner_items_update ON public.items
    FOR UPDATE TO authenticated
    USING (public.is_owner())
    WITH CHECK (public.is_owner());

-- Staff can insert items
CREATE POLICY staff_items_insert ON public.items
    FOR INSERT TO authenticated
    WITH CHECK (public.is_staff_or_owner());

-- Staff can update non-price/non-deleted fields on active items
CREATE POLICY staff_items_update ON public.items
    FOR UPDATE TO authenticated
    USING (public.is_staff_or_owner() AND deleted_at IS NULL)
    WITH CHECK (public.is_staff_or_owner() AND deleted_at IS NULL);

-- Explicit Grants on safe view: authenticated can SELECT, anon is revoked
REVOKE ALL ON public.items_staff_view FROM public, anon;
GRANT SELECT ON public.items_staff_view TO authenticated;

-- 3. CUSTOMERS
CREATE POLICY customers_select ON public.customers
    FOR SELECT TO authenticated
    USING (public.is_staff_or_owner());

CREATE POLICY customers_insert ON public.customers
    FOR INSERT TO authenticated
    WITH CHECK (public.is_staff_or_owner());

CREATE POLICY customers_update ON public.customers
    FOR UPDATE TO authenticated
    USING (public.is_staff_or_owner() AND (public.is_owner() OR deleted_at IS NULL))
    WITH CHECK (public.is_staff_or_owner() AND (public.is_owner() OR deleted_at IS NULL));

-- 4. RENTALS & RENTAL_ITEMS
CREATE POLICY rentals_select ON public.rentals
    FOR SELECT TO authenticated
    USING (public.is_staff_or_owner());

CREATE POLICY rentals_insert ON rentals
    FOR INSERT TO authenticated
    WITH CHECK (public.is_staff_or_owner());

CREATE POLICY rentals_update ON public.rentals
    FOR UPDATE TO authenticated
    USING (public.is_staff_or_owner() AND (public.is_owner() OR deleted_at IS NULL));

CREATE POLICY rental_items_select ON public.rental_items
    FOR SELECT TO authenticated
    USING (public.is_staff_or_owner());

CREATE POLICY rental_items_insert ON public.rental_items
    FOR INSERT TO authenticated
    WITH CHECK (public.is_staff_or_owner());

CREATE POLICY rental_items_update ON public.rental_items
    FOR UPDATE TO authenticated
    USING (public.is_staff_or_owner());

-- 5. PAYMENTS & REPAIRS
CREATE POLICY payments_select ON public.payments
    FOR SELECT TO authenticated
    USING (public.is_staff_or_owner());

CREATE POLICY payments_insert ON public.payments
    FOR INSERT TO authenticated
    WITH CHECK (public.is_staff_or_owner());

CREATE POLICY repairs_select ON public.repairs
    FOR SELECT TO authenticated
    USING (public.is_staff_or_owner());

CREATE POLICY repairs_insert ON public.repairs
    FOR INSERT TO authenticated
    WITH CHECK (public.is_staff_or_owner());

-- 6. SETTINGS
CREATE POLICY settings_select ON public.settings
    FOR SELECT TO authenticated
    USING (public.is_staff_or_owner());

CREATE POLICY settings_update ON public.settings
    FOR UPDATE TO authenticated
    USING (public.is_owner());

-- 7. AUDIT LOG (Only owner can read audit logs)
CREATE POLICY audit_select ON public.audit_log
    FOR SELECT TO authenticated
    USING (public.is_owner());
