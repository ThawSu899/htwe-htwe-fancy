import { Client } from 'pg';
import { requireDatabaseUrl } from './env-loader';

async function main() {
  const client = new Client({
    connectionString: requireDatabaseUrl(),
  });
  await client.connect();

  console.log('--- Applying Anonymous Database Access Migrations ---');

  await client.query('BEGIN');

  try {
    // 1. Grant usage on schema public to anon and authenticated
    await client.query(`
      GRANT USAGE ON SCHEMA public TO anon, authenticated;
      GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
      GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
      GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated;
    `);

    // 2. Update get_owner_financial_dashboard to remove "IF NOT public.is_owner()"
    await client.query(`
      CREATE OR REPLACE FUNCTION public.get_owner_financial_dashboard(
          p_start_date date DEFAULT '1970-01-01'::date,
          p_end_date date DEFAULT '2099-12-31'::date
      )
      RETURNS json
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path TO 'public'
      AS $function$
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
          -- Note: Authentication removed, accessible to public anon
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
      $function$;
    `);

    // 3. Update trg_prevent_staff_price_or_delete to allow price edits when no auth/user
    await client.query(`
      CREATE OR REPLACE FUNCTION public.trg_prevent_staff_price_or_delete()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $function$
      BEGIN
          -- Auth removed: all users have full price editing access
          RETURN NEW;
      END;
      $function$;
    `);

    // 4. Update / Create RLS policies for anon and authenticated
    // Drop existing restrictive policies and create public access policies
    const tables = [
      'items',
      'sets',
      'set_items',
      'customers',
      'rentals',
      'rental_items',
      'payments',
      'repairs',
      'offline_conflicts',
      'settings',
      'audit_log'
    ];

    // Policies to add for anon and authenticated:
    // Items
    await client.query(`
      DROP POLICY IF EXISTS owner_items_select ON public.items;
      DROP POLICY IF EXISTS owner_items_update ON public.items;
      DROP POLICY IF EXISTS staff_items_insert ON public.items;
      DROP POLICY IF EXISTS staff_items_update ON public.items;
      DROP POLICY IF EXISTS anon_items_select ON public.items;
      DROP POLICY IF EXISTS anon_items_insert ON public.items;
      DROP POLICY IF EXISTS anon_items_update ON public.items;

      CREATE POLICY anon_items_select ON public.items FOR SELECT TO anon, authenticated USING (true);
      CREATE POLICY anon_items_insert ON public.items FOR INSERT TO anon, authenticated WITH CHECK (true);
      CREATE POLICY anon_items_update ON public.items FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
    `);

    // Sets
    await client.query(`
      DROP POLICY IF EXISTS sets_select ON public.sets;
      DROP POLICY IF EXISTS sets_insert ON public.sets;
      DROP POLICY IF EXISTS sets_update ON public.sets;
      DROP POLICY IF EXISTS anon_sets_select ON public.sets;
      DROP POLICY IF EXISTS anon_sets_insert ON public.sets;
      DROP POLICY IF EXISTS anon_sets_update ON public.sets;

      CREATE POLICY anon_sets_select ON public.sets FOR SELECT TO anon, authenticated USING (true);
      CREATE POLICY anon_sets_insert ON public.sets FOR INSERT TO anon, authenticated WITH CHECK (true);
      CREATE POLICY anon_sets_update ON public.sets FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
    `);

    // Set Items
    await client.query(`
      DROP POLICY IF EXISTS set_items_select ON public.set_items;
      DROP POLICY IF EXISTS set_items_insert ON public.set_items;
      DROP POLICY IF EXISTS set_items_delete ON public.set_items;
      DROP POLICY IF EXISTS anon_set_items_select ON public.set_items;
      DROP POLICY IF EXISTS anon_set_items_insert ON public.set_items;
      DROP POLICY IF EXISTS anon_set_items_delete ON public.set_items;

      CREATE POLICY anon_set_items_select ON public.set_items FOR SELECT TO anon, authenticated USING (true);
      CREATE POLICY anon_set_items_insert ON public.set_items FOR INSERT TO anon, authenticated WITH CHECK (true);
      CREATE POLICY anon_set_items_delete ON public.set_items FOR DELETE TO anon, authenticated USING (true);
    `);

    // Customers
    await client.query(`
      DROP POLICY IF EXISTS customers_select ON public.customers;
      DROP POLICY IF EXISTS customers_insert ON public.customers;
      DROP POLICY IF EXISTS customers_update ON public.customers;
      DROP POLICY IF EXISTS anon_customers_select ON public.customers;
      DROP POLICY IF EXISTS anon_customers_insert ON public.customers;
      DROP POLICY IF EXISTS anon_customers_update ON public.customers;

      CREATE POLICY anon_customers_select ON public.customers FOR SELECT TO anon, authenticated USING (true);
      CREATE POLICY anon_customers_insert ON public.customers FOR INSERT TO anon, authenticated WITH CHECK (true);
      CREATE POLICY anon_customers_update ON public.customers FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
    `);

    // Rentals
    await client.query(`
      DROP POLICY IF EXISTS rentals_select ON public.rentals;
      DROP POLICY IF EXISTS rentals_insert ON public.rentals;
      DROP POLICY IF EXISTS rentals_update ON public.rentals;
      DROP POLICY IF EXISTS anon_rentals_select ON public.rentals;
      DROP POLICY IF EXISTS anon_rentals_insert ON public.rentals;
      DROP POLICY IF EXISTS anon_rentals_update ON public.rentals;

      CREATE POLICY anon_rentals_select ON public.rentals FOR SELECT TO anon, authenticated USING (true);
      CREATE POLICY anon_rentals_insert ON public.rentals FOR INSERT TO anon, authenticated WITH CHECK (true);
      CREATE POLICY anon_rentals_update ON public.rentals FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
    `);

    // Rental Items
    await client.query(`
      DROP POLICY IF EXISTS rental_items_select ON public.rental_items;
      DROP POLICY IF EXISTS rental_items_insert ON public.rental_items;
      DROP POLICY IF EXISTS rental_items_update ON public.rental_items;
      DROP POLICY IF EXISTS anon_rental_items_select ON public.rental_items;
      DROP POLICY IF EXISTS anon_rental_items_insert ON public.rental_items;
      DROP POLICY IF EXISTS anon_rental_items_update ON public.rental_items;

      CREATE POLICY anon_rental_items_select ON public.rental_items FOR SELECT TO anon, authenticated USING (true);
      CREATE POLICY anon_rental_items_insert ON public.rental_items FOR INSERT TO anon, authenticated WITH CHECK (true);
      CREATE POLICY anon_rental_items_update ON public.rental_items FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
    `);

    // Payments
    await client.query(`
      DROP POLICY IF EXISTS payments_select ON public.payments;
      DROP POLICY IF EXISTS payments_insert ON public.payments;
      DROP POLICY IF EXISTS anon_payments_select ON public.payments;
      DROP POLICY IF EXISTS anon_payments_insert ON public.payments;

      CREATE POLICY anon_payments_select ON public.payments FOR SELECT TO anon, authenticated USING (true);
      CREATE POLICY anon_payments_insert ON public.payments FOR INSERT TO anon, authenticated WITH CHECK (true);
    `);

    // Repairs
    await client.query(`
      DROP POLICY IF EXISTS repairs_select ON public.repairs;
      DROP POLICY IF EXISTS repairs_insert ON public.repairs;
      DROP POLICY IF EXISTS anon_repairs_select ON public.repairs;
      DROP POLICY IF EXISTS anon_repairs_insert ON public.repairs;

      CREATE POLICY anon_repairs_select ON public.repairs FOR SELECT TO anon, authenticated USING (true);
      CREATE POLICY anon_repairs_insert ON public.repairs FOR INSERT TO anon, authenticated WITH CHECK (true);
    `);

    // Offline conflicts
    await client.query(`
      DROP POLICY IF EXISTS offline_conflicts_select ON public.offline_conflicts;
      DROP POLICY IF EXISTS offline_conflicts_insert ON public.offline_conflicts;
      DROP POLICY IF EXISTS offline_conflicts_update_owner_only ON public.offline_conflicts;
      DROP POLICY IF EXISTS anon_offline_conflicts_select ON public.offline_conflicts;
      DROP POLICY IF EXISTS anon_offline_conflicts_insert ON public.offline_conflicts;
      DROP POLICY IF EXISTS anon_offline_conflicts_update ON public.offline_conflicts;

      CREATE POLICY anon_offline_conflicts_select ON public.offline_conflicts FOR SELECT TO anon, authenticated USING (true);
      CREATE POLICY anon_offline_conflicts_insert ON public.offline_conflicts FOR INSERT TO anon, authenticated WITH CHECK (true);
      CREATE POLICY anon_offline_conflicts_update ON public.offline_conflicts FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
    `);

    // Settings
    await client.query(`
      DROP POLICY IF EXISTS settings_select ON public.settings;
      DROP POLICY IF EXISTS settings_update ON public.settings;
      DROP POLICY IF EXISTS anon_settings_select ON public.settings;
      DROP POLICY IF EXISTS anon_settings_update ON public.settings;

      CREATE POLICY anon_settings_select ON public.settings FOR SELECT TO anon, authenticated USING (true);
      CREATE POLICY anon_settings_update ON public.settings FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
    `);

    // Audit log
    await client.query(`
      DROP POLICY IF EXISTS audit_select ON public.audit_log;
      DROP POLICY IF EXISTS anon_audit_select ON public.audit_log;

      CREATE POLICY anon_audit_select ON public.audit_log FOR SELECT TO anon, authenticated USING (true);
    `);

    await client.query('COMMIT');
    console.log('Successfully configured database for public anonymous access.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Failed to configure database, rolled back:', err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main().catch(console.error);
