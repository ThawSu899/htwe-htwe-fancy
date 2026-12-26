import { Customer } from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { getCachedCustomers, setCachedCustomers, enqueueOperation } from '@/lib/offline/db'
import { isConstraintOrValidationError, markBackendOffline, shouldSkipRemoteFetch } from '@/lib/dal/offlineHelpers'

// In-memory mock customers ONLY used in demo mode (no Supabase credentials)
export const INITIAL_SEED_CUSTOMERS: Customer[] = [
  {
    id: 'c1111111-1111-1111-1111-111111111111',
    name: 'နမူနာ ဖောက်သည် (၁)',
    phone: '09000000001',
    phone2: '09000000011',
    address: 'အမှတ် (၀၀၁)၊ စမ်းသပ်လမ်း၊ စမ်းသပ်ရပ်ကွက်၊ ဟင်္သာတမြို့',
    notes: 'စမ်းသပ်ဖောက်သည် ပုံမှန်အကောင့်',
    flagged: false,
    created_at: new Date().toISOString(),
  },
  {
    id: 'c2222222-2222-2222-2222-222222222222',
    name: 'နမူနာ ဖောက်သည် (၂)',
    phone: '09000000002',
    phone2: null,
    address: 'အမှတ် (၀၀၂)၊ စမ်းသပ်လမ်း၊ စမ်းသပ်ရပ်ကွက်၊ ဟင်္သာတမြို့',
    notes: 'စမ်းသပ်ဖောက်သည် ပုံမှန်အကောင့်',
    flagged: false,
    created_at: new Date().toISOString(),
  },
  {
    id: 'c3333333-3333-3333-3333-333333333333',
    name: 'နမူနာ ဖောက်သည် (၃)',
    phone: '09000000003',
    phone2: '09000000033',
    address: 'အမှတ် (၀၀၃)၊ စမ်းသပ်လမ်း၊ စမ်းသပ်ရပ်ကွက်၊ ဟင်္သာတမြို့',
    notes: 'ယခင်က ရက်ကျော်ခဲ့ဖူးသော စမ်းသပ်မှတ်တမ်း',
    flagged: true,
    created_at: new Date().toISOString(),
  },
]

let localCustomersStore: Customer[] = [...INITIAL_SEED_CUSTOMERS]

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

export const customersDal = {
  async getCustomers(): Promise<Customer[]> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('customers')
          .select('*')
          .is('deleted_at', null)
          .order('name', { ascending: true })
        if (error) throw error
        if (data && data.length > 0) {
          setCachedCustomers(data as Customer[]).catch(() => {})
        }
        return data as Customer[]
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[customersDal] Supabase query failed, falling back to offline cache:', err)
        const cached = await getCachedCustomers()
        if (cached && cached.length > 0) {
          return cached.filter((c) => !c.deleted_at)
        }
      }
    }

    const cached = await getCachedCustomers()
    if (cached && cached.length > 0) {
      return cached.filter((c) => !c.deleted_at)
    }

    // Demo Mode Fallback
    return localCustomersStore.filter((c) => !c.deleted_at)
  },

  async findCustomerByPhone(phone: string): Promise<Customer | null> {
    const cleanPhone = phone.trim()
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('customers')
          .select('*')
          .or(`phone.eq.${cleanPhone},phone2.eq.${cleanPhone}`)
          .is('deleted_at', null)
          .maybeSingle()
        if (error) throw error
        if (data) return data
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[customersDal] findCustomerByPhone failed on server, checking cache:', err)
      }
    }

    const cached = await getCachedCustomers()
    const foundCached = cached.find(
      (c) =>
        !c.deleted_at &&
        (c.phone === cleanPhone || (c.phone2 && c.phone2 === cleanPhone))
    )
    if (foundCached) return foundCached

    // Demo Mode Fallback
    return (
      localCustomersStore.find(
        (c) =>
          !c.deleted_at &&
          (c.phone === cleanPhone || (c.phone2 && c.phone2 === cleanPhone))
      ) || null
    )
  },

  async getCustomerById(id: string): Promise<Customer | null> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('customers')
          .select('*')
          .eq('id', id)
          .is('deleted_at', null)
          .maybeSingle()
        if (error) throw error
        if (data) return data
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[customersDal] getCustomerById failed on server, checking cache:', err)
      }
    }

    const cached = await getCachedCustomers()
    const foundCached = cached.find((c) => c.id === id && !c.deleted_at)
    if (foundCached) return foundCached

    // Demo Mode Fallback
    return localCustomersStore.find((c) => c.id === id && !c.deleted_at) || null
  },

  async createCustomer(customer: Omit<Customer, 'id' | 'created_at' | 'deleted_at'>): Promise<Customer> {
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine

    if (isSupabaseConfigured() && !isOffline) {
      try {
        const { data, error } = await supabase
          .from('customers')
          .insert([customer])
          .select()
          .single()
        if (error) throw error
        const created = data as Customer
        const existing = await getCachedCustomers()
        await setCachedCustomers([...existing, created])
        return created
      } catch (err: unknown) {
        const errObj = err && typeof err === 'object' ? (err as { code?: unknown; message?: unknown }) : null
        const code = String(errObj?.code || '')
        const msg = String(errObj?.message || '')
        if (
          code === '23505' ||
          code.startsWith('23') ||
          msg.includes('duplicate key') ||
          msg.includes('violates')
        ) {
          throw err
        }
        console.warn('[customersDal] Server create failed, queuing offline:', err)
      }
    }

    // Offline Queue Fallback
    const tempId = generateUuid()
    const newCustomer: Customer = {
      ...customer,
      id: tempId,
      created_at: new Date().toISOString(),
      deleted_at: null,
    }

    await enqueueOperation({
      type: 'CREATE_CUSTOMER',
      payload: {
        temp_id: tempId,
        name: customer.name,
        phone: customer.phone,
        phone2: customer.phone2 || null,
        address: customer.address || null,
        notes: customer.notes || null,
        flagged: customer.flagged || false,
      },
    })

    const cached = await getCachedCustomers()
    await setCachedCustomers([...cached, newCustomer])
    localCustomersStore.push(newCustomer)
    return newCustomer
  },

  async updateCustomer(id: string, updates: Partial<Customer>): Promise<void> {
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine

    if (isSupabaseConfigured() && !isOffline) {
      try {
        const { error } = await supabase
          .from('customers')
          .update(updates)
          .eq('id', id)
        if (error) throw error
        const cached = await getCachedCustomers()
        await setCachedCustomers(cached.map((c) => (c.id === id ? { ...c, ...updates } : c)))
        return
      } catch (err) {
        console.warn('[customersDal] Server updateCustomer failed, queuing offline:', err)
      }
    }

    // Queue offline update
    await enqueueOperation({
      type: 'UPDATE_CUSTOMER',
      payload: {
        id,
        ...updates,
      },
    })

    const cached = await getCachedCustomers()
    await setCachedCustomers(cached.map((c) => (c.id === id ? { ...c, ...updates } : c)))

    // Demo Mode Fallback
    const idx = localCustomersStore.findIndex((c) => c.id === id)
    if (idx !== -1) {
      localCustomersStore[idx] = { ...localCustomersStore[idx], ...updates }
    }
  },

  async toggleFlagCustomer(id: string, reason?: string): Promise<boolean> {
    const customer = await this.getCustomerById(id)
    if (!customer) throw new Error('Customer not found')

    const newFlagged = !customer.flagged
    const notes = reason
      ? `${customer.notes ? customer.notes + ' | ' : ''}${reason}`
      : customer.notes

    await this.updateCustomer(id, { flagged: newFlagged, notes })
    return newFlagged
  },

  async softDeleteCustomer(id: string): Promise<void> {
    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from('customers')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
    }
    const cached = await getCachedCustomers()
    await setCachedCustomers(
      cached.map((c) => (c.id === id ? { ...c, deleted_at: new Date().toISOString() } : c))
    )
  },

  async restoreCustomer(id: string): Promise<void> {
    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from('customers')
        .update({ deleted_at: null })
        .eq('id', id)
      if (error) throw error
    }
    const cached = await getCachedCustomers()
    await setCachedCustomers(
      cached.map((c) => (c.id === id ? { ...c, deleted_at: null } : c))
    )
  },

  async searchByPhone(phone: string): Promise<Customer | null> {
    return this.findCustomerByPhone(phone)
  },
}
