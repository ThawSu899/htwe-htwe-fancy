import { OwnerFinancialDashboard, MoneyReport, UserRole } from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import {
  isConstraintOrValidationError,
  markBackendOffline,
  shouldSkipRemoteFetch,
} from '@/lib/dal/offlineHelpers'
import { rentalsDal } from './rentals'
import { itemsDal } from './items'

export const moneyDal = {
  async getOwnerFinancialDashboard(
    startDate = '1970-01-01',
    endDate = '2099-12-31',
    role: UserRole = 'owner'
  ): Promise<OwnerFinancialDashboard> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        // Direct call to server-side RPC get_owner_financial_dashboard
        const { data, error } = await supabase.rpc('get_owner_financial_dashboard', {
          p_start_date: startDate,
          p_end_date: endDate,
        })
        if (error) throw error
        return data as OwnerFinancialDashboard
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[moneyDal] Remote dashboard RPC failed, falling back to local cache:', err)
      }
    }

    // Demo Mode Fallback ONLY
    const rentals = await rentalsDal.getRentals()
    const allPayments = rentals.flatMap((r) => r.payments || [])
    const items = await itemsDal.getItems('owner')

    const totalRevenue = rentals
      .filter((r) => !r.deleted_at && r.status !== 'cancelled' && r.status !== 'pending_conflict')
      .reduce((sum, r) => sum + Number(r.rental_fee), 0)

    const totalPayments = allPayments
      .filter((p) => !p.deleted_at)
      .reduce((sum, p) => sum + Number(p.amount), 0)

    const outstandingBalance = Math.max(0, totalRevenue - totalPayments)

    return {
      start_date: startDate,
      end_date: endDate,
      inventory: {
        total_items: items.length,
        available_items: items.filter((i) => i.status === 'available' || i.status === 'in_shop').length,
        rented_items: items.filter((i) => i.status === 'rented').length,
        damaged_items: items.filter((i) => i.status === 'damaged').length,
        total_sets: 0,
        total_customers: 2,
      },
      financials: {
        total_rental_revenue: totalRevenue,
        total_payments_received: totalPayments,
        outstanding_balance: outstandingBalance,
      },
      rentals: {
        active_rentals: rentals.filter((r) => r.status === 'booked' || r.status === 'picked_up').length,
        overdue_rentals: rentals.filter((r) => r.status === 'picked_up' && r.return_date < new Date().toISOString().split('T')[0]).length,
        pending_offline_conflicts: 0,
      },
    }
  },

  // Retain legacy method signature for compatibility
  async getMoneyReport(
    startDate = '1970-01-01',
    endDate = '2099-12-31',
    role: UserRole = 'staff'
  ): Promise<MoneyReport> {
    const dash = await this.getOwnerFinancialDashboard(startDate, endDate, role)
    return {
      start_date: startDate,
      end_date: endDate,
      total_income: dash.financials.total_payments_received,
      breakdown: {
        advance: dash.financials.total_payments_received,
        balance: 0,
        late_fee: 0,
        damage_fee: 0,
      },
      deposits_held: 0,
      deposit_in: 0,
      deposit_refund: 0,
      total_repairs: 0,
      unpaid_balances: dash.financials.outstanding_balance,
      net_balance: dash.financials.total_payments_received,
      item_stats: [],
    }
  },
}
