'use client'

import React, { useEffect } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[Global Error]:', error.message || 'Fatal root error')
  }, [error])

  return (
    <html lang="my">
      <body className="min-h-screen bg-stone-950 text-white flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-stone-900 border border-red-900/50 rounded-3xl p-6 text-center shadow-2xl space-y-4">
          <div className="w-14 h-14 bg-red-950 border border-red-700 rounded-2xl flex items-center justify-center mx-auto text-red-400">
            <AlertTriangle className="w-8 h-8" />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-white">
              စနစ်ကြီးတစ်ခုလုံး ချို့ယွင်းမှု ဖြစ်ပေါ်ခဲ့သည်
            </h1>
            <p className="text-xs text-stone-300 leading-relaxed">
              အပလီကေးရှင်း မဖွင့်နိုင်ပါ။ ကျေးဇူးပြု၍ စာမျက်နှာကို ပြန်လည် refresh ပြုလုပ်ပေးပါ။
            </p>
          </div>

          <button
            type="button"
            onClick={() => reset()}
            className="w-full px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold rounded-xl text-xs flex items-center justify-center space-x-1.5 shadow active:scale-95 transition"
          >
            <RefreshCw className="w-4 h-4" />
            <span>ပြန်လည်စတင်မည်</span>
          </button>
        </div>
      </body>
    </html>
  )
}
