// Data Access Layer for Phase 11: Marketing Intelligence & Promotion Management

import { Campaign, Promotion, PromotionUsage, MarketingContent } from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { isConstraintOrValidationError, markBackendOffline, shouldSkipRemoteFetch } from '@/lib/dal/offlineHelpers'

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

// In-memory store fallback
let inMemoryCampaigns: Campaign[] = []
let inMemoryPromotions: Promotion[] = []
let inMemoryUsages: PromotionUsage[] = []
let inMemoryContents: MarketingContent[] = []

export const marketingDal = {
  // -------------------------------------------------------------
  // CAMPAIGNS
  // -------------------------------------------------------------
  async getCampaigns(includeDeleted = false): Promise<Campaign[]> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        let q = supabase
          .from('campaigns')
          .select('*, promotions(*)')
          .order('start_date', { ascending: false })
        if (!includeDeleted) {
          q = q.is('deleted_at', null)
        }
        const { data, error } = await q
        if (error) throw error
        if (data) {
          inMemoryCampaigns = data as Campaign[]
          return data as Campaign[]
        }
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[marketingDal] getCampaigns remote failed, fallback:', err)
      }
    }
    return includeDeleted 
      ? inMemoryCampaigns 
      : inMemoryCampaigns.filter((c) => !c.deleted_at)
  },

  async getCampaignById(id: string): Promise<Campaign | null> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('campaigns')
          .select('*, promotions(*)')
          .eq('id', id)
          .is('deleted_at', null)
          .maybeSingle()
        if (error) throw error
        if (data) return data as Campaign
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[marketingDal] getCampaignById remote failed:', err)
      }
    }
    return inMemoryCampaigns.find((c) => c.id === id && !c.deleted_at) || null
  },

  async createCampaign(campaign: Omit<Campaign, 'id' | 'created_at' | 'updated_at' | 'deleted_at'>): Promise<Campaign> {
    const now = new Date().toISOString()
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('campaigns')
          .insert([campaign])
          .select('*, promotions(*)')
          .single()
        if (error) throw error
        if (data) return data as Campaign
      } catch (err) {
        console.warn('[marketingDal] createCampaign remote failed:', err)
      }
    }

    const newCampaign: Campaign = {
      ...campaign,
      id: generateUuid(),
      created_at: now,
      updated_at: now,
      deleted_at: null,
      promotions: [],
    }
    inMemoryCampaigns.unshift(newCampaign)
    return newCampaign
  },

  async updateCampaign(id: string, updates: Partial<Campaign>): Promise<Campaign> {
    const now = new Date().toISOString()
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('campaigns')
          .update({ ...updates, updated_at: now })
          .eq('id', id)
          .select('*, promotions(*)')
          .single()
        if (error) throw error
        if (data) return data as Campaign
      } catch (err) {
        console.warn('[marketingDal] updateCampaign remote failed:', err)
      }
    }

    const idx = inMemoryCampaigns.findIndex((c) => c.id === id)
    if (idx === -1) throw new Error(`Campaign ${id} not found`)
    const updated: Campaign = {
      ...inMemoryCampaigns[idx],
      ...updates,
      updated_at: now,
    }
    inMemoryCampaigns[idx] = updated
    return updated
  },

  async deleteCampaign(id: string): Promise<void> {
    const now = new Date().toISOString()
    if (isSupabaseConfigured()) {
      try {
        const { error } = await supabase
          .from('campaigns')
          .update({ deleted_at: now, status: 'completed' })
          .eq('id', id)
        if (error) throw error
        return
      } catch (err) {
        console.warn('[marketingDal] deleteCampaign remote failed:', err)
      }
    }

    const idx = inMemoryCampaigns.findIndex((c) => c.id === id)
    if (idx !== -1) {
      inMemoryCampaigns[idx].deleted_at = now
      inMemoryCampaigns[idx].status = 'completed'
    }
  },

  // -------------------------------------------------------------
  // PROMOTIONS
  // -------------------------------------------------------------
  async getPromotions(includeInactive = false): Promise<Promotion[]> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        let q = supabase
          .from('promotions')
          .select('*, campaign:campaigns(*)')
          .is('deleted_at', null)
          .order('start_date', { ascending: false })
        if (!includeInactive) {
          q = q.eq('is_active', true)
        }
        const { data, error } = await q
        if (error) throw error
        if (data) {
          inMemoryPromotions = data as Promotion[]
          return data as Promotion[]
        }
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[marketingDal] getPromotions remote failed:', err)
      }
    }
    return includeInactive 
      ? inMemoryPromotions.filter((p) => !p.deleted_at) 
      : inMemoryPromotions.filter((p) => !p.deleted_at && p.is_active)
  },

  async getPromotionByCode(code: string): Promise<Promotion | null> {
    const cleanCode = code.trim().toUpperCase()
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('promotions')
          .select('*, campaign:campaigns(*)')
          .ilike('code', cleanCode)
          .is('deleted_at', null)
          .maybeSingle()
        if (error) throw error
        if (data) return data as Promotion
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[marketingDal] getPromotionByCode remote failed:', err)
      }
    }
    return inMemoryPromotions.find((p) => p.code.toUpperCase() === cleanCode && !p.deleted_at) || null
  },

  async createPromotion(promo: Omit<Promotion, 'id' | 'created_at' | 'updated_at' | 'deleted_at' | 'used_count'>): Promise<Promotion> {
    const now = new Date().toISOString()
    const payload = {
      ...promo,
      code: promo.code.trim().toUpperCase(),
      used_count: 0,
    }

    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('promotions')
          .insert([payload])
          .select('*, campaign:campaigns(*)')
          .single()
        if (error) throw error
        if (data) return data as Promotion
      } catch (err) {
        console.warn('[marketingDal] createPromotion remote failed:', err)
      }
    }

    const newPromo: Promotion = {
      ...payload,
      id: generateUuid(),
      created_at: now,
      updated_at: now,
      deleted_at: null,
    }
    inMemoryPromotions.unshift(newPromo)
    return newPromo
  },

  async updatePromotion(id: string, updates: Partial<Promotion>): Promise<Promotion> {
    const now = new Date().toISOString()
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('promotions')
          .update({ ...updates, updated_at: now })
          .eq('id', id)
          .select('*, campaign:campaigns(*)')
          .single()
        if (error) throw error
        if (data) return data as Promotion
      } catch (err) {
        console.warn('[marketingDal] updatePromotion remote failed:', err)
      }
    }

    const idx = inMemoryPromotions.findIndex((p) => p.id === id)
    if (idx === -1) throw new Error(`Promotion ${id} not found`)
    const updated: Promotion = {
      ...inMemoryPromotions[idx],
      ...updates,
      updated_at: now,
    }
    inMemoryPromotions[idx] = updated
    return updated
  },

  async deletePromotion(id: string): Promise<void> {
    const now = new Date().toISOString()
    if (isSupabaseConfigured()) {
      try {
        const { error } = await supabase
          .from('promotions')
          .update({ deleted_at: now, is_active: false })
          .eq('id', id)
        if (error) throw error
        return
      } catch (err) {
        console.warn('[marketingDal] deletePromotion remote failed:', err)
      }
    }

    const idx = inMemoryPromotions.findIndex((p) => p.id === id)
    if (idx !== -1) {
      inMemoryPromotions[idx].deleted_at = now
      inMemoryPromotions[idx].is_active = false
    }
  },

  // -------------------------------------------------------------
  // PROMOTION USAGES / ATTRIBUTIONS
  // -------------------------------------------------------------
  async recordPromotionUsage(usage: Omit<PromotionUsage, 'id' | 'applied_at'>): Promise<PromotionUsage> {
    const now = new Date().toISOString()
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('promotion_usages')
          .insert([usage])
          .select('*, promotion:promotions(*), campaign:campaigns(*)')
          .single()
        if (error) throw error

        // Increment promotion usage count
        try {
          await supabase.rpc('increment_promotion_usage', { p_id: usage.promotion_id })
        } catch {
          // fallback direct update if rpc doesn't exist
          const { data: p } = await supabase.from('promotions').select('used_count').eq('id', usage.promotion_id).single()
          if (p) {
            await supabase.from('promotions').update({ used_count: (p.used_count || 0) + 1 }).eq('id', usage.promotion_id)
          }
        }

        if (data) return data as PromotionUsage
      } catch (err) {
        console.warn('[marketingDal] recordPromotionUsage remote failed:', err)
      }
    }

    const newUsage: PromotionUsage = {
      ...usage,
      id: generateUuid(),
      applied_at: now,
    }
    inMemoryUsages.unshift(newUsage)

    const promoIdx = inMemoryPromotions.findIndex((p) => p.id === usage.promotion_id)
    if (promoIdx !== -1) {
      inMemoryPromotions[promoIdx].used_count += 1
    }

    return newUsage
  },

  async getPromotionUsages(): Promise<PromotionUsage[]> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('promotion_usages')
          .select('*, promotion:promotions(*), campaign:campaigns(*)')
          .order('applied_at', { ascending: false })
        if (error) throw error
        if (data) {
          inMemoryUsages = data as PromotionUsage[]
          return data as PromotionUsage[]
        }
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[marketingDal] getPromotionUsages remote failed:', err)
      }
    }
    return inMemoryUsages
  },

  // -------------------------------------------------------------
  // MARKETING CONTENTS
  // -------------------------------------------------------------
  async getMarketingContents(includeDeleted = false): Promise<MarketingContent[]> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        let q = supabase
          .from('marketing_contents')
          .select('*, campaign:campaigns(*)')
          .order('created_at', { ascending: false })
        if (!includeDeleted) {
          q = q.is('deleted_at', null)
        }
        const { data, error } = await q
        if (error) throw error
        if (data) {
          inMemoryContents = data as MarketingContent[]
          return data as MarketingContent[]
        }
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[marketingDal] getMarketingContents remote failed:', err)
      }
    }
    return includeDeleted 
      ? inMemoryContents 
      : inMemoryContents.filter((c) => !c.deleted_at)
  },

  async createMarketingContent(content: Omit<MarketingContent, 'id' | 'created_at' | 'updated_at' | 'deleted_at'>): Promise<MarketingContent> {
    const now = new Date().toISOString()
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('marketing_contents')
          .insert([content])
          .select('*, campaign:campaigns(*)')
          .single()
        if (error) throw error
        if (data) return data as MarketingContent
      } catch (err) {
        console.warn('[marketingDal] createMarketingContent remote failed:', err)
      }
    }

    const newContent: MarketingContent = {
      ...content,
      id: generateUuid(),
      created_at: now,
      updated_at: now,
      deleted_at: null,
    }
    inMemoryContents.unshift(newContent)
    return newContent
  },

  async updateMarketingContent(id: string, updates: Partial<MarketingContent>): Promise<MarketingContent> {
    const now = new Date().toISOString()
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('marketing_contents')
          .update({ ...updates, updated_at: now })
          .eq('id', id)
          .select('*, campaign:campaigns(*)')
          .single()
        if (error) throw error
        if (data) return data as MarketingContent
      } catch (err) {
        console.warn('[marketingDal] updateMarketingContent remote failed:', err)
      }
    }

    const idx = inMemoryContents.findIndex((c) => c.id === id)
    if (idx === -1) throw new Error(`MarketingContent ${id} not found`)
    const updated: MarketingContent = {
      ...inMemoryContents[idx],
      ...updates,
      updated_at: now,
    }
    inMemoryContents[idx] = updated
    return updated
  },

  async deleteMarketingContent(id: string): Promise<void> {
    const now = new Date().toISOString()
    if (isSupabaseConfigured()) {
      try {
        const { error } = await supabase
          .from('marketing_contents')
          .update({ deleted_at: now, status: 'archived' })
          .eq('id', id)
        if (error) throw error
        return
      } catch (err) {
        console.warn('[marketingDal] deleteMarketingContent remote failed:', err)
      }
    }

    const idx = inMemoryContents.findIndex((c) => c.id === id)
    if (idx !== -1) {
      inMemoryContents[idx].deleted_at = now
      inMemoryContents[idx].status = 'archived'
    }
  },
}
