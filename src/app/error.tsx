'use client'

import React, { useEffect } from 'react'
import Link from 'next/link'
import { AlertCircle, RefreshCw, Home } from 'lucide-react'

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    // Log sanitized error message without sensitive state
    console.error('[Application ErrorBoundary]:', error.message || 'Unknown runtime error')
  }, [error])

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center p-4">
      <div className="max-w-md w-full bg-stone-900 border border-amber-900/40 rounded-3xl p-6 text-center shadow-xl space-y-4">
        <div className="w-14 h-14 bg-red-950/80 border border-red-700/60 rounded-2xl flex items-center justify-center mx-auto text-red-400">
          <AlertCircle className="w-8 h-8" />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-xl font-bold text-white font-myanmar">
            စနစ်လုပ်ဆောင်ချက် အမှားတစ်ခု ဖြစ်ပေါ်ခဲ့သည်
          </h2>
          <p className="text-xs text-stone-300 font-myanmar leading-relaxed">
            တောင်းပန်ပါသည်။ လုပ်ဆောင်ချက် မအောင်မြင်ပါ။ အင်တာနက်လိုင်း သို့မဟုတ် ကွန်ရက်ချိတ်ဆက်မှုကို စစ်ဆေးပြီး ပြန်လည်စမ်းသပ်ကြည့်ပါ။
          </p>
        </div>

        {error.message && (
          <div className="bg-stone-950 p-3 rounded-xl border border-stone-800 text-[11px] text-stone-400 font-mono text-left break-all max-h-24 overflow-y-auto">
            {error.message}
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full sm:w-auto px-4 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-stone-950 font-bold rounded-xl text-xs font-myanmar flex items-center justify-center space-x-1.5 shadow active:scale-95 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>ပြန်လည်စမ်းသပ်မည်</span>
          </button>

          <Link
            href="/"
            className="w-full sm:w-auto px-4 py-2.5 bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 rounded-xl text-xs font-myanmar flex items-center justify-center space-x-1.5 active:scale-95 transition"
          >
            <Home className="w-3.5 h-3.5" />
            <span>ပင်မစာမျက်နှာ</span>
          </Link>
        </div>
      </div>
    </div>
  )
}
