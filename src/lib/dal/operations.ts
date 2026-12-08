// Data Access Layer for Phase 12: Staff Operations & Daily Shop Management

import {
  DailyCashRegister,
  DailyCashAdjustment,
  JewelryMovement,
  DailyTask,
  RentalOperationalChecklist,
} from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { format } from 'date-fns'

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

// In-memory fallbacks
let inMemoryRegisters: DailyCashRegister[] = []
let inMemoryAdjustments: DailyCashAdjustment[] = []
let inMemoryMovements: JewelryMovement[] = []
let inMemoryTasks: DailyTask[] = []
let inMemoryChecklists: RentalOperationalChecklist[] = []

export const operationsDal = {
  // -------------------------------------------------------------
  // DAILY CASH REGISTER
  // -------------------------------------------------------------
  async getDailyCashRegister(date: string): Promise<DailyCashRegister | null> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('daily_cash_registers')
          .select('*, adjustments:daily_cash_adjustments(*)')
          .eq('date', date)
          .maybeSingle()
        if (error) throw error
        if (data) return data as DailyCashRegister
      } catch (err) {
        console.warn('[operationsDal] getDailyCashRegister remote failed:', err)
      }
    }
    const found = inMemoryRegisters.find((r) => r.date === date)
    if (found) {
      found.adjustments = inMemoryAdjustments.filter((a) => a.date === date)
      return found
    }
    return null
  },

  async getOrCreateTodayCashRegister(openingCash = 100000, dateStr?: string): Promise<DailyCashRegister> {
    const today = dateStr || format(new Date(), 'yyyy-MM-dd')
    const existing = await this.getDailyCashRegister(today)
    if (existing) return existing

    const newRegister: Omit<DailyCashRegister, 'id' | 'created_at' | 'updated_at'> = {
      date: today,
      opening_cash: openingCash,
      cash_received_rentals: 0,
      cash_received_balances: 0,
      cash_received_damages: 0,
      cash_refunds: 0,
      cash_adjustments: 0,
      expected_closing_cash: openingCash,
      actual_closing_cash: openingCash,
      cash_difference: 0,
      status: 'open',
      notes: null,
      closed_at: null,
    }

    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('daily_cash_registers')
          .insert([newRegister])
          .select('*, adjustments:daily_cash_adjustments(*)')
          .single()
        if (error) throw error
        if (data) return data as DailyCashRegister
      } catch (err) {
        console.warn('[operationsDal] createTodayCashRegister remote failed:', err)
      }
    }

    const localReg: DailyCashRegister = {
      ...newRegister,
      id: generateUuid(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      adjustments: [],
    }
    inMemoryRegisters.unshift(localReg)
    return localReg
  },

  async recordCashAdjustment(adjustment: Omit<DailyCashAdjustment, 'id' | 'created_at'>): Promise<DailyCashAdjustment> {
    const now = new Date().toISOString()
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('daily_cash_adjustments')
          .insert([adjustment])
          .select()
          .single()
        if (error) throw error

        // Update register expected cash
        const register = await this.getDailyCashRegister(adjustment.date)
        if (register) {
          const newAdjTotal = Number(register.cash_adjustments || 0) + Number(adjustment.amount)
          const newExpected = Number(register.opening_cash) +
            Number(register.cash_received_rentals) +
            Number(register.cash_received_balances) +
            Number(register.cash_received_damages) -
            Number(register.cash_refunds) +
            newAdjTotal

          await supabase
            .from('daily_cash_registers')
            .update({
              cash_adjustments: newAdjTotal,
              expected_closing_cash: newExpected,
              cash_difference: Number(register.actual_closing_cash) - newExpected,
              updated_at: now,
            })
            .eq('id', register.id)
        }

        if (data) return data as DailyCashAdjustment
      } catch (err) {
        console.warn('[operationsDal] recordCashAdjustment remote failed:', err)
      }
    }

    const localAdj: DailyCashAdjustment = {
      ...adjustment,
      id: generateUuid(),
      created_at: now,
    }
    inMemoryAdjustments.unshift(localAdj)

    const reg = inMemoryRegisters.find((r) => r.date === adjustment.date)
    if (reg) {
      reg.cash_adjustments = Number(reg.cash_adjustments || 0) + Number(adjustment.amount)
      reg.expected_closing_cash = Number(reg.opening_cash) +
        Number(reg.cash_received_rentals) +
        Number(reg.cash_received_balances) +
        Number(reg.cash_received_damages) -
        Number(reg.cash_refunds) +
        Number(reg.cash_adjustments)
      reg.cash_difference = Number(reg.actual_closing_cash) - Number(reg.expected_closing_cash)
    }

    return localAdj
  },

  async closeDailyCashRegister(
    date: string,
    actualClosingCash: number,
    notes?: string
  ): Promise<DailyCashRegister> {
    const register = await this.getOrCreateTodayCashRegister(100000, date)
    const now = new Date().toISOString()

    const expected = Number(register.expected_closing_cash)
    const diff = Number(actualClosingCash) - expected

    const updates = {
      actual_closing_cash: Number(actualClosingCash),
      cash_difference: diff,
      status: 'closed' as const,
      notes: notes || register.notes,
      closed_at: now,
      updated_at: now,
    }

    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('daily_cash_registers')
          .update(updates)
          .eq('id', register.id)
          .select('*, adjustments:daily_cash_adjustments(*)')
          .single()
        if (error) throw error
        if (data) return data as DailyCashRegister
      } catch (err) {
        console.warn('[operationsDal] closeDailyCashRegister remote failed:', err)
      }
    }

    const regIdx = inMemoryRegisters.findIndex((r) => r.id === register.id)
    if (regIdx !== -1) {
      inMemoryRegisters[regIdx] = {
        ...inMemoryRegisters[regIdx],
        ...updates,
      }
      return inMemoryRegisters[regIdx]
    }

    return { ...register, ...updates }
  },

  async getCashRegisterHistory(limit = 30): Promise<DailyCashRegister[]> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('daily_cash_registers')
          .select('*, adjustments:daily_cash_adjustments(*)')
          .order('date', { ascending: false })
          .limit(limit)
        if (error) throw error
        if (data) return data as DailyCashRegister[]
      } catch (err) {
        console.warn('[operationsDal] getCashRegisterHistory remote failed:', err)
      }
    }
    return inMemoryRegisters.slice(0, limit)
  },

  // -------------------------------------------------------------
  // JEWELRY MOVEMENT TRACKING
  // -------------------------------------------------------------
  async getJewelryMovements(itemId?: string, limit = 50): Promise<JewelryMovement[]> {
    if (isSupabaseConfigured()) {
      try {
        let q = supabase
          .from('jewelry_movements')
          .select('*, item:items(*)')
          .order('timestamp', { ascending: false })
          .limit(limit)
        if (itemId) {
          q = q.eq('item_id', itemId)
        }
        const { data, error } = await q
        if (error) throw error
        if (data) return data as JewelryMovement[]
      } catch (err) {
        console.warn('[operationsDal] getJewelryMovements remote failed:', err)
      }
    }

    const filtered = itemId 
      ? inMemoryMovements.filter((m) => m.item_id === itemId) 
      : inMemoryMovements
    return filtered.slice(0, limit)
  },

  async recordJewelryMovement(movement: Omit<JewelryMovement, 'id' | 'timestamp'>): Promise<JewelryMovement> {
    const now = new Date().toISOString()
    const payload = {
      ...movement,
      actor: movement.actor || 'Staff Account',
    }

    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('jewelry_movements')
          .insert([payload])
          .select('*, item:items(*)')
          .single()
        if (error) throw error
        if (data) return data as JewelryMovement
      } catch (err) {
        console.warn('[operationsDal] recordJewelryMovement remote failed:', err)
      }
    }

    const localMove: JewelryMovement = {
      ...payload,
      id: generateUuid(),
      timestamp: now,
    }
    inMemoryMovements.unshift(localMove)
    return localMove
  },

  // -------------------------------------------------------------
  // DAILY TASKS & CHECKLISTS
  // -------------------------------------------------------------
  async getDailyTasks(dateStr?: string): Promise<DailyTask[]> {
    const targetDate = dateStr || format(new Date(), 'yyyy-MM-dd')
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('daily_tasks')
          .select('*')
          .eq('date', targetDate)
          .order('created_at', { ascending: true })
        if (error) throw error
        if (data) return data as DailyTask[]
      } catch (err) {
        console.warn('[operationsDal] getDailyTasks remote failed:', err)
      }
    }
    return inMemoryTasks.filter((t) => t.date === targetDate)
  },

  async createDailyTask(task: Omit<DailyTask, 'id' | 'created_at'>): Promise<DailyTask> {
    const now = new Date().toISOString()
    const payload = {
      ...task,
      actor: task.actor || 'Staff Account',
    }

    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('daily_tasks')
          .insert([payload])
          .select()
          .single()
        if (error) throw error
        if (data) return data as DailyTask
      } catch (err) {
        console.warn('[operationsDal] createDailyTask remote failed:', err)
      }
    }

    const localTask: DailyTask = {
      ...payload,
      id: generateUuid(),
      created_at: now,
    }
    inMemoryTasks.push(localTask)
    return localTask
  },

  async updateDailyTask(id: string, updates: Partial<DailyTask>): Promise<DailyTask> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('daily_tasks')
          .update(updates)
          .eq('id', id)
          .select()
          .single()
        if (error) throw error
        if (data) return data as DailyTask
      } catch (err) {
        console.warn('[operationsDal] updateDailyTask remote failed:', err)
      }
    }

    const idx = inMemoryTasks.findIndex((t) => t.id === id)
    if (idx === -1) throw new Error(`Task ${id} not found`)
    inMemoryTasks[idx] = { ...inMemoryTasks[idx], ...updates }
    return inMemoryTasks[idx]
  },

  async deleteDailyTask(id: string): Promise<void> {
    if (isSupabaseConfigured()) {
      try {
        const { error } = await supabase.from('daily_tasks').delete().eq('id', id)
        if (error) throw error
        return
      } catch (err) {
        console.warn('[operationsDal] deleteDailyTask remote failed:', err)
      }
    }
    inMemoryTasks = inMemoryTasks.filter((t) => t.id !== id)
  },

  // -------------------------------------------------------------
  // RENTAL OPERATIONAL CHECKLISTS
  // -------------------------------------------------------------
  async getRentalChecklist(rentalId: string): Promise<RentalOperationalChecklist | null> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('rental_operational_checklists')
          .select('*')
          .eq('rental_id', rentalId)
          .maybeSingle()
        if (error) throw error
        if (data) return data as RentalOperationalChecklist
      } catch (err) {
        console.warn('[operationsDal] getRentalChecklist remote failed:', err)
      }
    }
    return inMemoryChecklists.find((c) => c.rental_id === rentalId) || null
  },

  async saveRentalChecklist(
    checklist: Omit<RentalOperationalChecklist, 'id' | 'created_at' | 'updated_at'>
  ): Promise<RentalOperationalChecklist> {
    const now = new Date().toISOString()
    const payload = {
      ...checklist,
      actor: checklist.actor || 'Staff Account',
      updated_at: now,
    }

    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('rental_operational_checklists')
          .upsert([payload], { onConflict: 'rental_id' })
          .select()
          .single()
        if (error) throw error
        if (data) return data as RentalOperationalChecklist
      } catch (err) {
        console.warn('[operationsDal] saveRentalChecklist remote failed:', err)
      }
    }

    const idx = inMemoryChecklists.findIndex((c) => c.rental_id === checklist.rental_id)
    if (idx !== -1) {
      inMemoryChecklists[idx] = {
        ...inMemoryChecklists[idx],
        ...payload,
        updated_at: now,
      }
      return inMemoryChecklists[idx]
    }

    const localChecklist: RentalOperationalChecklist = {
      ...payload,
      id: generateUuid(),
      created_at: now,
      updated_at: now,
    }
    inMemoryChecklists.push(localChecklist)
    return localChecklist
  },
}
