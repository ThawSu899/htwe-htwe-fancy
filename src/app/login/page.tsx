'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { mm } from '@/lib/i18n/mm'
import { Sparkles, Lock, User, AlertCircle, Shield, Eye, EyeOff, CheckCircle2 } from 'lucide-react'

export default function LoginPage() {
  const router = useRouter()
  const [username, setUsername] = useState<'owner' | 'staff' | string>('owner')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const isConfigured = isSupabaseConfigured()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')
    setLoading(true)

    try {
      if (!isConfigured) {
        // In unconfigured demo mode, go straight to home
        router.push('/')
        return
      }

      const trimmed = username.trim().toLowerCase()
      const email = trimmed.includes('@')
        ? trimmed
        : `${trimmed}@htwehtwe.test`

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) {
        setErrorMsg(error.message === 'Invalid login credentials' 
          ? 'အသုံးပြုသူအမည် သို့မဟုတ် စကားဝှက် မှားယွင်းနေပါသည်။' 
          : error.message || mm.auth.loginError)
        return
      }

      if (data.user) {
        router.push('/')
        router.refresh()
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'အကောင့်ဝင်ရောက်မှု မအောင်မြင်ပါ')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-amber-200 p-6 md:p-8 max-w-md w-full shadow-lg space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-600 to-yellow-400 flex items-center justify-center text-white mx-auto shadow-md">
            <Sparkles className="w-8 h-8 text-amber-950" />
          </div>
          <h2 className="text-xl font-bold text-amber-950 font-myanmar">
            {mm.appName}
          </h2>
          <p className="text-xs text-amber-800 font-myanmar">
            {mm.auth.loginSubtitle}
          </p>
        </div>

        {/* Account Role Selector Buttons */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-stone-700 font-myanmar block">
            အကောင့်အမျိုးအစား ရွေးချယ်ပါ
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setUsername('owner')
                setErrorMsg('')
              }}
              className={`flex items-center justify-center space-x-1.5 py-2.5 px-3 rounded-xl border text-xs font-medium font-myanmar transition ${
                username === 'owner'
                  ? 'bg-amber-600 text-white border-amber-700 shadow-sm font-semibold'
                  : 'bg-stone-50 hover:bg-stone-100 text-stone-700 border-stone-200'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>ဆိုင်ရှင် (Owner)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setUsername('staff')
                setErrorMsg('')
              }}
              className={`flex items-center justify-center space-x-1.5 py-2.5 px-3 rounded-xl border text-xs font-medium font-myanmar transition ${
                username === 'staff'
                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm font-semibold'
                  : 'bg-stone-50 hover:bg-stone-100 text-stone-700 border-stone-200'
              }`}
            >
              <User className="w-4 h-4" />
              <span>ဝန်ထမ်း (Staff)</span>
            </button>
          </div>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-300 rounded-xl text-xs text-red-900 font-myanmar flex items-start space-x-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleLogin} className="space-y-4 text-xs">
          <div>
            <label className="font-semibold text-stone-700 font-myanmar block mb-1">
              အသုံးပြုသူ အမည် (Username)
            </label>
            <div className="relative">
              <User className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="owner သို့မဟုတ် staff"
                className="w-full pl-9 pr-3 py-2.5 border rounded-xl font-sans focus:outline-none focus:ring-2 focus:ring-amber-500 bg-stone-50/50"
              />
            </div>
            <p className="text-[10px] text-stone-500 font-myanmar mt-1">
              စနစ်တွင်း အသုံးပြုရန်: <code className="text-amber-800 font-semibold">owner</code> သို့မဟုတ် <code className="text-amber-800 font-semibold">staff</code>
            </p>
          </div>

          <div>
            <label className="font-semibold text-stone-700 font-myanmar block mb-1">
              {mm.auth.password}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-10 py-2.5 border rounded-xl font-sans focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-2.5 text-stone-400 hover:text-stone-600 p-0.5"
                title={showPassword ? 'ဝှက်မည်' : 'ပြမည်'}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white font-bold rounded-xl text-sm font-myanmar shadow-md active:scale-95 transition flex items-center justify-center space-x-2"
          >
            {loading ? (
              <span>{mm.auth.loggingIn}</span>
            ) : (
              <span>{mm.auth.loginButton}</span>
            )}
          </button>
        </form>

        {/* Security / Store Notice */}
        <div className="pt-2 border-t border-stone-100 text-[11px] text-stone-500 font-myanmar space-y-1">
          <p className="font-bold text-stone-700 flex items-center">
            <Shield className="w-3.5 h-3.5 mr-1 text-amber-700" />
            <span>လုံခြုံရေး အသိပေးချက်</span>
          </p>
          <p className="text-stone-600 leading-relaxed text-[11px]">
            ဆိုင်ရှင်သည် ငွေစာရင်းများကို သီးသန့်ကြည့်ရှုနိုင်ပြီး အရောင်းဝန်ထမ်း စကားဝှက်ကို အချိန်မရွေး ပြန်လည်ပြောင်းလဲ သတ်မှတ်ပေးနိုင်ပါသည်။
          </p>
        </div>
      </div>
    </div>
  )
}
