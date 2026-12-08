import pg from 'pg'
import { requireDatabaseUrl } from './env-loader'

async function applyFix() {
  const pool = new pg.Pool({ connectionString: requireDatabaseUrl() })
  const sql = `
CREATE OR REPLACE FUNCTION public.trg_calculate_blocked_range()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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

    IF v_status::text IN ('cancelled', 'returned', 'pending_conflict') OR v_deleted IS NOT NULL THEN
        NEW.is_active := FALSE;
    ELSE
        NEW.is_active := TRUE;
    END IF;

    RETURN NEW;
END;
$function$;
`
  await pool.query(sql)
  console.log('Successfully aligned trg_calculate_blocked_range with pending_conflict status!')
  await pool.end()
}

applyFix().catch(console.error)
