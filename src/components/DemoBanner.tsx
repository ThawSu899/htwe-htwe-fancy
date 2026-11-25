'use client'

import React from 'react'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { AlertTriangle } from 'lucide-react'

export function DemoBanner() {
  // If Supabase credentials are not configured, show prominent red banner
  if (isSupabaseConfigured()) {
    return null
  }

  return (
    <div className="bg-red-600 text-white px-4 py-2 text-center text-xs font-bold font-myanmar shadow-md flex items-center justify-center space-x-2 sticky top-0 z-50">
      <AlertTriangle className="w-4 h-4 text-yellow-300 animate-pulse shrink-0" />
      <span>စမ်းသပ်မုဒ် - ဒေတာများ သိမ်းမထားပါ (Supabase Cloud သို့ ချိတ်ဆက်ထားခြင်း မရှိပါ)</span>
    </div>
  )
}
