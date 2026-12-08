// TypeScript definitions for Htwe Htwe Jewelry Rental Manager

export type ItemStatus = 'available' | 'in_shop' | 'rented' | 'cleaning' | 'repair' | 'damaged'
export type RentalStatus = 'booked' | 'picked_up' | 'returned' | 'cancelled' | 'pending_conflict'
// Active allowed types in Phase 5.7+ (deposit_in, deposit_refund, late_fee are legacy / forbidden by DB check constraint)
export type PaymentType = 'advance' | 'balance' | 'damage_fee' | 'damage_compensation' | 'deposit_in' | 'deposit_refund' | 'late_fee'
export type AllowedPaymentType = 'advance' | 'balance' | 'damage_fee' | 'damage_compensation'
export type PaymentMethod = 'cash'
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
  late_fee_per_day: number // Always 0 in Phase 5.7+
  status: ItemStatus
  photo_url?: string | null
  notes?: string | null
  created_at?: string
  deleted_at?: string | null
  deleted_by?: string | null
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
  deposit_amount: number // Always 0 in Phase 5.7+
  status: RentalStatus
  notes?: string | null
  created_by?: string | null
  created_at?: string
  deleted_at?: string | null
  deleted_by?: string | null
  idempotency_key?: string | null
  set_id?: string | null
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
  idempotency_key?: string | null
  deleted_at?: string | null
  deleted_by?: string | null
  payment_method: PaymentMethod
}

export interface Set {
  id: string
  code: string
  name: string
  photo_url?: string | null
  pricing_method: 'fixed' | 'sum_of_items'
  fixed_price: number
  status: 'available' | 'rented' | 'partially_damaged' | 'damaged'
  created_at?: string
  deleted_at?: string | null
  deleted_by?: string | null
  items?: Item[]
}

export interface SetItem {
  id: string
  set_id: string
  item_id: string
  created_at?: string
  item?: Item | ItemStaffView
}

export interface OfflineConflict {
  id: string
  client_tx_id: string
  device_id?: string | null
  customer_id?: string | null
  item_id?: string | null
  set_id?: string | null
  pickup_date: string
  return_date: string
  rental_fee?: number
  advance_paid?: number
  existing_rental_id?: string | null
  contending_rental_id?: string | null
  conflict_reason?: string | null
  status: 'pending' | 'approved' | 'rejected'
  resolution_notes?: string | null
  created_at?: string
  resolved_at?: string | null
  resolved_by?: string | null
  // Joins
  customer?: Customer
  item?: Item
  existing_rental?: Rental
  contending_rental?: Rental
}

export type QueuedOperationType =
  | 'CREATE_CUSTOMER'
  | 'UPDATE_CUSTOMER'
  | 'CREATE_ITEM'
  | 'UPDATE_ITEM'
  | 'SOFT_DELETE_ITEM'
  | 'CREATE_SET'
  | 'UPDATE_SET'
  | 'SOFT_DELETE_SET'
  | 'ADD_ITEM_TO_SET'
  | 'REMOVE_ITEM_FROM_SET'
  | 'CREATE_RENTAL'
  | 'UPDATE_RENTAL_STATUS'
  | 'CREATE_PAYMENT'
  | 'RETURN_RENTAL'
  | 'UPDATE_ITEM_STATUS'

export interface QueuedOperation {
  id: string
  idempotency_key: string
  type: QueuedOperationType
  payload: any
  created_at: string
  status: 'pending' | 'syncing' | 'synced' | 'failed'
  retry_count: number
  error_message?: string | null
  dependencies?: string[]
  syncing_started_at?: string | null
  lease_owner?: string | null
  lease_expires_at?: string | null
}

export type IdMappingEntityType = 'customer' | 'rental' | 'item' | 'set'

export interface IdMappingRecord {
  temp_id: string
  server_id: string
  entity_type: IdMappingEntityType
  source_operation_id?: string | null
  created_at: string
  updated_at: string
}

export interface OwnerFinancialDashboard {
  start_date: string
  end_date: string
  inventory: {
    total_items: number
    available_items: number
    rented_items: number
    damaged_items: number
    total_sets: number
    total_customers: number
  }
  financials: {
    total_rental_revenue: number
    total_payments_received: number
    outstanding_balance: number
  }
  rentals: {
    active_rentals: number
    overdue_rentals: number
    pending_offline_conflicts: number
  }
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
  total_income: number
  breakdown: {
    advance: number
    balance: number
    late_fee: number
    damage_fee: number
  }
  deposits_held: number
  deposit_in: number
  deposit_refund: number
  total_repairs: number
  unpaid_balances: number
  net_balance: number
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

// -------------------------------------------------------------
// Phase 11: Marketing Intelligence & Promotion Management Types
// -------------------------------------------------------------

export type CampaignStatus = 'draft' | 'active' | 'completed' | 'paused'
export type PromotionDiscountType = 'percentage' | 'fixed_amount' | 'special_offer'
export type ContentPlatform = 'facebook' | 'tiktok' | 'caption' | 'product_description' | 'announcement' | 'notification'
export type ContentLanguage = 'my' | 'en' | 'both'
export type ContentStatus = 'draft' | 'published' | 'archived'

export interface Campaign {
  id: string
  name: string
  code: string
  description?: string | null
  start_date: string // YYYY-MM-DD
  end_date: string // YYYY-MM-DD
  budget: number
  status: CampaignStatus
  target_categories?: string[]
  target_item_ids?: string[]
  target_segments?: string[]
  objectives?: string | null
  inquiries_count: number
  created_at: string
  updated_at: string
  deleted_at?: string | null
  // Joins
  promotions?: Promotion[]
}

export interface Promotion {
  id: string
  campaign_id?: string | null
  code: string
  title: string
  description?: string | null
  discount_type: PromotionDiscountType
  discount_value: number
  min_rental_fee: number
  start_date: string // YYYY-MM-DD
  end_date: string // YYYY-MM-DD
  target_categories?: string[]
  target_item_ids?: string[]
  target_segments?: string[]
  max_uses?: number | null
  used_count: number
  allow_stacking: boolean
  is_active: boolean
  created_at: string
  updated_at: string
  deleted_at?: string | null
  // Joins
  campaign?: Campaign
}

export interface PromotionUsage {
  id: string
  promotion_id: string
  campaign_id?: string | null
  rental_id?: string | null
  customer_id?: string | null
  original_fee: number
  discount_amount: number
  final_fee: number
  applied_at: string
  // Joins
  promotion?: Promotion
  campaign?: Campaign
  rental?: Rental
  customer?: Customer
}

export interface MarketingContent {
  id: string
  campaign_id?: string | null
  title: string
  platform: ContentPlatform
  language: ContentLanguage
  body_burmese: string
  body_english?: string | null
  status: ContentStatus
  scheduled_date?: string | null
  published_at?: string | null
  tags?: string[]
  created_at: string
  updated_at: string
  deleted_at?: string | null
  // Joins
  campaign?: Campaign
}

// -------------------------------------------------------------
// Phase 12: Staff Operations & Daily Shop Management Types
// -------------------------------------------------------------

export type CashRegisterStatus = 'open' | 'closed'
export type CashAdjustmentType = 'expense' | 'owner_injection' | 'bank_deposit' | 'correction' | 'other'
export type JewelryMovementType =
  | 'taken_from_storage'
  | 'prepared_for_rental'
  | 'handed_to_customer'
  | 'returned_to_shop'
  | 'sent_for_cleaning'
  | 'sent_for_repair'
  | 'returned_to_storage'
export type TaskPriority = 'high' | 'medium' | 'low'
export type TaskStatus = 'pending' | 'in_progress' | 'completed'
export type TaskCategory =
  | 'opening_checklist'
  | 'rental_prep'
  | 'return_inspection'
  | 'closing_checklist'
  | 'cleaning'
  | 'operations'

export interface DailyCashRegister {
  id: string
  date: string // YYYY-MM-DD
  opening_cash: number
  cash_received_rentals: number
  cash_received_balances: number
  cash_received_damages: number
  cash_refunds: number
  cash_adjustments: number
  expected_closing_cash: number
  actual_closing_cash: number
  cash_difference: number
  status: CashRegisterStatus
  notes?: string | null
  closed_at?: string | null
  created_at: string
  updated_at: string
  adjustments?: DailyCashAdjustment[]
}

export interface DailyCashAdjustment {
  id: string
  register_id?: string | null
  date: string // YYYY-MM-DD
  amount: number // positive for cash in, negative for expenses/out
  type: CashAdjustmentType
  reason: string
  recorded_by: string
  created_at: string
}

export interface JewelryMovement {
  id: string
  item_id: string
  rental_id?: string | null
  movement_type: JewelryMovementType
  pieces_count: number
  condition_note?: string | null
  location?: string | null
  actor: string
  timestamp: string
  notes?: string | null
  item?: Item | ItemStaffView
  rental?: Rental
}

export interface DailyTask {
  id: string
  date: string // YYYY-MM-DD
  title: string
  description?: string | null
  priority: TaskPriority
  status: TaskStatus
  due_time?: string | null
  category: TaskCategory
  completed_at?: string | null
  actor: string
  created_at: string
}

export interface RentalOperationalChecklist {
  id: string
  rental_id: string
  handover_condition_verified: boolean
  handover_items_verified: boolean
  handover_customer_confirmed: boolean
  handover_return_date_agreed: boolean
  handover_notes?: string | null
  handover_at?: string | null
  return_pieces_verified: boolean
  return_condition_verified: boolean
  return_damage_recorded: boolean
  return_completed: boolean
  return_notes?: string | null
  return_at?: string | null
  actor: string
  created_at: string
  updated_at: string
  rental?: Rental
}


