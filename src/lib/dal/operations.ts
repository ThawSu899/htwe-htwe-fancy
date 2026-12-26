// Data Access Layer for Phase 12: Staff Operations & Daily Shop Management

import {
  DailyCashRegister,
  DailyCashAdjustment,
  JewelryMovement,
  DailyTask,
  RentalOperationalChecklist,
} from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import {
  isConstraintOrValidationError,
  markBackendOffline,
  shouldSkipRemoteFetch,
} from '@/lib/dal/offlineHelpers'
import { format } from 'date-fns'
import { loadLocalArray, saveLocalArray } from '@/lib/offline/localStore'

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

const OPS_KEYS = {
  registers: 'hh_offline_ops_registers_v1',
  adjustments: 'hh_offline_ops_adjustments_v1',
  movements: 'hh_offline_ops_movements_v1',
  tasks: 'hh_offline_ops_tasks_v1',
  checklists: 'hh_offline_ops_checklists_v1',
}

// SSR-safe localStorage-backed caches so offline entries survive browser refreshes
let registersCache: DailyCashRegister[] | null = null
let adjustmentsCache: DailyCashAdjustment[] | null = null
let movementsCache: JewelryMovement[] | null = null
let tasksCache: DailyTask[] | null = null
let checklistsCache: RentalOperationalChecklist[] | null = null

const getRegisters = () => (registersCache ??= loadLocalArray<DailyCashRegister>(OPS_KEYS.registers, []))
const saveRegisters = (next: DailyCashRegister[]) => { registersCache = next; saveLocalArray(OPS_KEYS.registers, next) }
const getAdjustments = () => (adjustmentsCache ??= loadLocalArray<DailyCashAdjustment>(OPS_KEYS.adjustments, []))
const saveAdjustments = (next: DailyCashAdjustment[]) => { adjustmentsCache = next; saveLocalArray(OPS_KEYS.adjustments, next) }
const getMovements = () => (movementsCache ??= loadLocalArray<JewelryMovement>(OPS_KEYS.movements, []))
const saveMovements = (next: JewelryMovement[]) => { movementsCache = next; saveLocalArray(OPS_KEYS.movements, next) }
const getTasks = () => (tasksCache ??= loadLocalArray<DailyTask>(OPS_KEYS.tasks, []))
const saveTasks = (next: DailyTask[]) => { tasksCache = next; saveLocalArray(OPS_KEYS.tasks, next) }
const getChecklists = () => (checklistsCache ??= loadLocalArray<RentalOperationalChecklist>(OPS_KEYS.checklists, []))
const saveChecklists = (next: RentalOperationalChecklist[]) => { checklistsCache = next; saveLocalArray(OPS_KEYS.checklists, next) }

export const operationsDal = {
  // -------------------------------------------------------------
  // DAILY CASH REGISTER
  // -------------------------------------------------------------
  async getDailyCashRegister(date: string): Promise<DailyCashRegister | null> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('daily_cash_registers')
          .select('*, adjustments:daily_cash_adjustments(*)')
          .eq('date', date)
          .maybeSingle()
        if (error) throw error
        if (data) return data as DailyCashRegister
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[operationsDal] getDailyCashRegister remote failed:', err)
      }
    }
    const found = getRegisters().find((r) => r.date === date)
    if (found) {
      found.adjustments = getAdjustments().filter((a) => a.date === date)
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

    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('daily_cash_registers')
          .insert([newRegister])
          .select('*, adjustments:daily_cash_adjustments(*)')
          .single()
        if (error) throw error
        if (data) return data as DailyCashRegister
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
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
    const regs = getRegisters(); regs.unshift(localReg); saveRegisters(regs)
    return localReg
  },

  async recordCashAdjustment(adjustment: Omit<DailyCashAdjustment, 'id' | 'created_at'>): Promise<DailyCashAdjustment> {
    const now = new Date().toISOString()
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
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
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[operationsDal] recordCashAdjustment remote failed:', err)
      }
    }

    const localAdj: DailyCashAdjustment = {
      ...adjustment,
      id: generateUuid(),
      created_at: now,
    }
    const adjs = getAdjustments(); adjs.unshift(localAdj); saveAdjustments(adjs)

    const regs = getRegisters()
    const reg = regs.find((r) => r.date === adjustment.date)
    if (reg) {
      reg.cash_adjustments = Number(reg.cash_adjustments || 0) + Number(adjustment.amount)
      reg.expected_closing_cash = Number(reg.opening_cash) +
        Number(reg.cash_received_rentals) +
        Number(reg.cash_received_balances) +
        Number(reg.cash_received_damages) -
        Number(reg.cash_refunds) +
        Number(reg.cash_adjustments)
      reg.cash_difference = Number(reg.actual_closing_cash) - Number(reg.expected_closing_cash)
      saveRegisters(regs)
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

    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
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
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[operationsDal] closeDailyCashRegister remote failed:', err)
      }
    }

    const regs = getRegisters()
    const regIdx = regs.findIndex((r) => r.id === register.id)
    if (regIdx !== -1) {
      regs[regIdx] = { ...regs[regIdx], ...updates }
      saveRegisters(regs)
      return regs[regIdx]
    }

    return { ...register, ...updates }
  },

  async getCashRegisterHistory(limit = 30): Promise<DailyCashRegister[]> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('daily_cash_registers')
          .select('*, adjustments:daily_cash_adjustments(*)')
          .order('date', { ascending: false })
          .limit(limit)
        if (error) throw error
        if (data) return data as DailyCashRegister[]
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[operationsDal] getCashRegisterHistory remote failed:', err)
      }
    }
    return getRegisters().slice(0, limit)
  },

  // -------------------------------------------------------------
  // JEWELRY MOVEMENT TRACKING
  // -------------------------------------------------------------
  async getJewelryMovements(itemId?: string, limit = 50): Promise<JewelryMovement[]> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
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
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[operationsDal] getJewelryMovements remote failed:', err)
      }
    }

    const allMoves = getMovements()
    const filtered = itemId ? allMoves.filter((m) => m.item_id === itemId) : allMoves
    return filtered.slice(0, limit)
  },

  async recordJewelryMovement(movement: Omit<JewelryMovement, 'id' | 'timestamp'>): Promise<JewelryMovement> {
    const now = new Date().toISOString()
    const payload = {
      ...movement,
      actor: movement.actor || 'Staff Account',
    }

    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('jewelry_movements')
          .insert([payload])
          .select('*, item:items(*)')
          .single()
        if (error) throw error
        if (data) return data as JewelryMovement
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[operationsDal] recordJewelryMovement remote failed:', err)
      }
    }

    const localMove: JewelryMovement = {
      ...payload,
      id: generateUuid(),
      timestamp: now,
    }
    const moves = getMovements(); moves.unshift(localMove); saveMovements(moves)
    return localMove
  },

  // -------------------------------------------------------------
  // DAILY TASKS & CHECKLISTS
  // -------------------------------------------------------------
  async getDailyTasks(dateStr?: string): Promise<DailyTask[]> {
    const targetDate = dateStr || format(new Date(), 'yyyy-MM-dd')
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('daily_tasks')
          .select('*')
          .eq('date', targetDate)
          .order('created_at', { ascending: true })
        if (error) throw error
        if (data) return data as DailyTask[]
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[operationsDal] getDailyTasks remote failed:', err)
      }
    }
    return getTasks().filter((t) => t.date === targetDate)
  },

  async createDailyTask(task: Omit<DailyTask, 'id' | 'created_at'>): Promise<DailyTask> {
    const now = new Date().toISOString()
    const payload = {
      ...task,
      actor: task.actor || 'Staff Account',
    }

    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('daily_tasks')
          .insert([payload])
          .select()
          .single()
        if (error) throw error
        if (data) return data as DailyTask
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[operationsDal] createDailyTask remote failed:', err)
      }
    }

    const localTask: DailyTask = {
      ...payload,
      id: generateUuid(),
      created_at: now,
    }
    const tasks = getTasks(); tasks.push(localTask); saveTasks(tasks)
    return localTask
  },

  async updateDailyTask(id: string, updates: Partial<DailyTask>): Promise<DailyTask> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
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
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[operationsDal] updateDailyTask remote failed:', err)
      }
    }

    const tasks = getTasks()
    const idx = tasks.findIndex((t) => t.id === id)
    if (idx === -1) throw new Error(`Task ${id} not found`)
    tasks[idx] = { ...tasks[idx], ...updates }
    saveTasks(tasks)
    return tasks[idx]
  },

  async deleteDailyTask(id: string): Promise<void> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { error } = await supabase.from('daily_tasks').delete().eq('id', id)
        if (error) throw error
        return
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[operationsDal] deleteDailyTask remote failed:', err)
      }
    }
    saveTasks(getTasks().filter((t) => t.id !== id))
  },

  // -------------------------------------------------------------
  // RENTAL OPERATIONAL CHECKLISTS
  // -------------------------------------------------------------
  async getRentalChecklist(rentalId: string): Promise<RentalOperationalChecklist | null> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('rental_operational_checklists')
          .select('*')
          .eq('rental_id', rentalId)
          .maybeSingle()
        if (error) throw error
        if (data) return data as RentalOperationalChecklist
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[operationsDal] getRentalChecklist remote failed:', err)
      }
    }
    return getChecklists().find((c) => c.rental_id === rentalId) || null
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

    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('rental_operational_checklists')
          .upsert([payload], { onConflict: 'rental_id' })
          .select()
          .single()
        if (error) throw error
        if (data) return data as RentalOperationalChecklist
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[operationsDal] saveRentalChecklist remote failed:', err)
      }
    }

    const lists = getChecklists()
    const idx = lists.findIndex((c) => c.rental_id === checklist.rental_id)
    if (idx !== -1) {
      lists[idx] = { ...lists[idx], ...payload, updated_at: now }
      saveChecklists(lists)
      return lists[idx]
    }

    const localChecklist: RentalOperationalChecklist = {
      ...payload,
      id: generateUuid(),
      created_at: now,
      updated_at: now,
    }
    lists.push(localChecklist)
    saveChecklists(lists)
    return localChecklist
  },
}
