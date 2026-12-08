import { AuditLog } from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'

export const auditDal = {
  async getAuditLogs(limit = 100, tableName?: string): Promise<AuditLog[]> {
    if (isSupabaseConfigured()) {
      let query = supabase
        .from('audit_log')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit)

      if (tableName && tableName !== 'all') {
        query = query.eq('table_name', tableName)
      }

      const { data, error } = await query
      if (error) throw error
      return (data || []) as AuditLog[]
    }

    return []
  },
}
