// TypeScript definitions for Htwe Htwe Jewelry Rental Manager

export type ItemStatus = 'in_shop' | 'rented' | 'cleaning' | 'repair'
export type RentalStatus = 'booked' | 'picked_up' | 'returned' | 'cancelled'
export type PaymentType = 'advance' | 'balance' | 'deposit_in' | 'deposit_refund' | 'late_fee' | 'damage_fee'
export type ItemCondition = 'good' | 'minor_damage' | 'damaged' | 'missing'
export type UserRole = 'owner' | 'staff'

export interface Profile {
  id: string
  email?: string | null
  role: UserRole
  created_at?: string
}

export interface Item {
  id: string
  code: string
  name: string
  set_group?: string | null
  pieces_count: number
  purchase_price: number // Available to owner only
  daily_rent_price: number
  late_fee_per_day: number
  status: ItemStatus
  photo_url?: string | null
  notes?: string | null
  created_at?: string
  deleted_at?: string | null
}

// Safe item type exposed to staff (omits purchase_price)
export type ItemStaffView = Omit<Item, 'purchase_price'>

export interface Customer {
  id: string
  name: string
  phone: string
  phone2?: string | null
  address?: string | null
  nrc_photo_url?: string | null
  notes?: string | null
  flagged: boolean
  created_at?: string
  deleted_at?: string | null
}

export interface Rental {
  id: string
  customer_id: string
  pickup_date: string // YYYY-MM-DD
  return_date: string // YYYY-MM-DD
  actual_return_date?: string | null
  rental_fee: number
  advance_paid: number
  deposit_amount: number
  status: RentalStatus
  notes?: string | null
  created_by?: string | null
  created_at?: string
  deleted_at?: string | null
  // Joins
  customer?: Customer
  rental_items?: RentalItemDetail[]
  payments?: Payment[]
}

export interface RentalItem {
  id: string
  rental_id: string
  item_id: string
  pieces_out: number
  pieces_in?: number | null
  condition_out: ItemCondition
  condition_in?: ItemCondition | null
  condition_note?: string | null
  photo_out_url?: string | null
  photo_in_url?: string | null
  blocked_range?: string // e.g. '[2026-11-25, 2026-11-28]'
  is_active: boolean
  created_at?: string
}

export interface RentalItemDetail extends RentalItem {
  item?: Item | ItemStaffView
}

export interface Payment {
  id: string
  rental_id: string
  type: PaymentType
  amount: number
  paid_at: string
  created_by?: string | null
}

export interface Repair {
  id: string
  item_id: string
  date: string
  cost: number
  description?: string | null
  created_at?: string
  item?: Item | ItemStaffView
}

export interface Settings {
  id: string
  buffer_days_before: number
  buffer_days_after: number
  default_late_fee_per_day: number
  updated_at?: string
}

export interface AuditLog {
  id: number
  table_name: string
  record_id: string
  action: 'INSERT' | 'UPDATE' | 'DELETE' | 'SOFT_DELETE'
  old_data?: Record<string, unknown> | null
  new_data?: Record<string, unknown> | null
  user_id?: string | null
  created_at: string
}

export interface MoneyReport {
  start_date: string
  end_date: string
  total_income: number // advance + balance + late_fee + damage_fee
  breakdown: {
    advance: number
    balance: number
    late_fee: number
    damage_fee: number
  }
  deposits_held: number // deposit_in - deposit_refund (shown strictly separate)
  deposit_in: number
  deposit_refund: number
  total_repairs: number
  unpaid_balances: number
  net_balance: number // total_income - total_repairs
  item_stats: {
    id: string
    code: string
    name: string
    purchase_price: number
    total_rent_income: number
    total_repair_cost: number
    net_profit: number
  }[]
}
