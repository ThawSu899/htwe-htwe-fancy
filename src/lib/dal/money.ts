import { MoneyReport, UserRole } from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { calculateMoneySummary } from '@/lib/logic/money'
import { rentalsDal } from './rentals'
import { repairsDal } from './repairs'

export const moneyDal = {
  async getMoneyReport(
    startDate = '1970-01-01',
    endDate = '2099-12-31',
    role: UserRole = 'staff'
  ): Promise<MoneyReport> {
    if (role !== 'owner') {
      throw new Error('ခွင့်ပြုချက်မရှိပါ: ငွေစာရင်း အစီရင်ခံစာကို ဆိုင်ရှင် (Owner) သာ ကြည့်ရှုခွင့်ရှိပါသည်။')
    }

    if (isSupabaseConfigured()) {
      // Direct call to owner-only secure server-side RPC
      const { data, error } = await supabase.rpc('get_money_report', {
        p_start_date: startDate,
        p_end_date: endDate,
      })
      if (error) throw error
      return data as MoneyReport
    }

    // Demo Mode Fallback ONLY
    const rentals = await rentalsDal.getRentals()
    const allPayments = rentals.flatMap((r) => r.payments || [])
    const repairs = await repairsDal.getRepairs()

    const unpaid = rentals.map((r) => {
      const paid = (r.payments || [])
        .filter((p) => p.type === 'advance' || p.type === 'balance')
        .reduce((s, p) => s + Number(p.amount), 0)
      return { rental_fee: r.rental_fee, paid_so_far: paid }
    })

    const summary = calculateMoneySummary(allPayments, repairs, unpaid)

    return {
      start_date: startDate,
      end_date: endDate,
      total_income: summary.totalIncome,
      breakdown: summary.breakdown,
      deposits_held: summary.depositsHeld,
      deposit_in: summary.depositIn,
      deposit_refund: summary.depositRefund,
      total_repairs: summary.totalRepairs,
      unpaid_balances: summary.unpaidBalances,
      net_balance: summary.netProfit,
      item_stats: [
        {
          id: 'i1111111-1111-1111-1111-111111111111',
          code: 'ST-001',
          name: 'ရတနာ မင်္ဂလာမဟာအစုံလိုက် (ပုလဲ + စိန်ကုံးစုံ)',
          purchase_price: 450000,
          total_rent_income: 70000,
          total_repair_cost: 0,
          net_profit: 70000,
        },
      ],
    }
  },
}
