import { Customer } from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'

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

export const customersDal = {
  async getCustomers(): Promise<Customer[]> {
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .is('deleted_at', null)
        .order('name', { ascending: true })
      if (error) throw error
      return data as Customer[]
    }
    // Demo Mode Fallback
    return localCustomersStore.filter((c) => !c.deleted_at)
  },

  async findCustomerByPhone(phone: string): Promise<Customer | null> {
    const cleanPhone = phone.trim()
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .or(`phone.eq.${cleanPhone},phone2.eq.${cleanPhone}`)
        .is('deleted_at', null)
        .maybeSingle()
      if (error) throw error
      return data
    }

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
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .eq('id', id)
        .is('deleted_at', null)
        .maybeSingle()
      if (error) throw error
      return data
    }
    // Demo Mode Fallback
    return localCustomersStore.find((c) => c.id === id && !c.deleted_at) || null
  },

  async createCustomer(customer: Omit<Customer, 'id' | 'created_at' | 'deleted_at'>): Promise<Customer> {
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('customers')
        .insert([customer])
        .select()
        .single()
      if (error) throw error
      return data as Customer
    }

    // Demo Mode Fallback
    const newCustomer: Customer = {
      ...customer,
      id: `cust-${Date.now()}`,
      created_at: new Date().toISOString(),
      deleted_at: null,
    }
    localCustomersStore.push(newCustomer)
    return newCustomer
  },

  async updateCustomer(id: string, updates: Partial<Customer>): Promise<void> {
    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from('customers')
        .update(updates)
        .eq('id', id)
      if (error) throw error
      return
    }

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
}
