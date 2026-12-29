'use client'

import React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useApp } from '@/context/AppContext'
import { mm } from '@/lib/i18n/mm'
import { useSync } from '@/lib/offline/useSync'
import {
  Sparkles,
  CalendarDays,
  History,
  AlertTriangle,
  RefreshCw,
  WifiOff,
  Megaphone,
  ClipboardCheck,
} from 'lucide-react'

export function Header() {
  const pathname = usePathname()
  const { numeralSystem, toggleNumeralSystem, formatNumber } = useApp()
  const { isOnline, connectivityState, isSyncing, pendingCount, failedCount, syncNow, checkHealthNow } = useSync()

  return (
    <header className="sticky top-0 z-40 bg-stone-950/95 backdrop-blur border-b border-amber-900/40 px-3 sm:px-4 py-2.5 shadow-md text-white">
      <div className="max-w-5xl mx-auto flex items-center justify-between">
        {/* Brand */}
        <Link href="/" className="flex items-center space-x-2.5 group active:scale-95 transition">
          <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-300 flex items-center justify-center text-stone-950 shadow-md border border-amber-400/50">
            <Sparkles className="w-5 h-5 text-stone-950 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-amber-100 font-myanmar leading-tight group-hover:text-amber-300 transition">
              {mm.appName}
            </h1>
            <p className="text-[11px] text-amber-400/90 font-myanmar">
              {mm.storeLocation} • အငှားသီးသန့်
            </p>
          </div>
        </Link>

        {/* Header Right Nav & Controls */}
        <div className="flex items-center space-x-1 sm:space-x-2">
          {/* Online / Offline / Checking / Network Status Badge */}
          <button
            type="button"
            onClick={() => checkHealthNow()}
            className={`flex items-center space-x-1 px-2 py-1 rounded-lg text-xs font-myanmar border transition active:scale-95 ${
              connectivityState === 'online'
                ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-400'
                : connectivityState === 'checking'
                ? 'bg-stone-900/60 border-stone-700/50 text-stone-300'
                : connectivityState === 'network_unavailable'
                ? 'bg-rose-950/50 border-rose-700/60 text-rose-300 animate-pulse'
                : 'bg-amber-950/50 border-amber-700/60 text-amber-300'
            }`}
            title={
              connectivityState === 'online'
                ? 'ဆာဗာနှင့် အွန်လိုင်းချိတ်ဆက်ထားသည်'
                : connectivityState === 'checking'
                ? 'ဆာဗာ အခြေအနေ စစ်ဆေးနေသည်...'
                : connectivityState === 'network_unavailable'
                ? 'အင်တာနက်/ကွန်ရက် ချိတ်ဆက်မှု မရှိပါ'
                : 'ဆာဗာ ချိတ်ဆက်မရပါ (Offline Mode)'
            }
          >
            {connectivityState === 'online' && (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                <span className="hidden md:inline text-[11px] font-semibold">အွန်လိုင်း</span>
              </>
            )}
            {connectivityState === 'checking' && (
              <>
                <RefreshCw className="w-3 h-3 text-amber-400 animate-spin" />
                <span className="hidden md:inline text-[11px]">စစ်ဆေးနေသည်</span>
              </>
            )}
            {connectivityState === 'offline' && (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-[11px] font-bold">Offline</span>
              </>
            )}
            {connectivityState === 'network_unavailable' && (
              <>
                <WifiOff className="w-3.5 h-3.5 text-rose-400" />
                <span className="text-[11px] font-bold">ကွန်ရက်မရှိပါ</span>
              </>
            )}
          </button>

          {/* Sync Status / Manual Trigger Button */}
          {(pendingCount > 0 || failedCount > 0 || isSyncing) && (
            <button
              type="button"
              onClick={() => syncNow()}
              disabled={isSyncing || !isOnline}
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-myanmar font-semibold border transition active:scale-95 ${
                failedCount > 0
                  ? 'bg-rose-900/60 border-rose-600/70 text-rose-200 hover:bg-rose-900'
                  : 'bg-amber-950/60 border-amber-600/60 text-amber-300 hover:bg-amber-900/40'
              } disabled:opacity-60 disabled:cursor-not-allowed`}
              title="ချက်ချင်းချိန်ကိုက်ရန် နှိပ်ပါ (Sync Now)"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  isSyncing ? 'animate-spin text-amber-300' : 'text-amber-400'
                }`}
              />
              <span className="text-[11px]">
                {isSyncing
                  ? 'ချိန်ကိုက်နေ...'
                  : failedCount > 0
                  ? `ပြန်ကြိုးစား (${formatNumber(failedCount)})`
                  : `စောင့်ဆိုင်း (${formatNumber(pendingCount)})`}
              </span>
            </button>
          )}

          {/* Desktop/Tablet secondary nav links (mobile accesses via BottomNav More sheet) */}
          <div className="hidden md:flex items-center space-x-1">
            {/* Booking Conflicts Navigation Link */}
            <Link
              href="/conflicts"
              className={`p-2 rounded-xl text-xs flex items-center space-x-1 font-myanmar transition active:scale-95 ${
                pathname === '/conflicts'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'text-stone-300 hover:text-white hover:bg-stone-900'
              }`}
              title="ဘွတ်ကင်ပဋိပက္ခများ ဖြေရှင်းရန် (Booking Conflicts)"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <span>ပဋိပက္ခ</span>
            </Link>

            {/* Calendar link */}
            <Link
              href="/calendar"
              className={`p-2 rounded-xl text-xs flex items-center space-x-1 font-myanmar transition active:scale-95 ${
                pathname === '/calendar'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'text-stone-300 hover:text-white hover:bg-stone-900'
              }`}
              title="ပြက္ခဒိန် (Calendar)"
            >
              <CalendarDays className="w-4 h-4 text-amber-400" />
              <span>ပြက္ခဒိန်</span>
            </Link>

            {/* Marketing & Promotions link */}
            <Link
              href="/marketing"
              className={`p-2 rounded-xl text-xs flex items-center space-x-1 font-myanmar transition active:scale-95 ${
                pathname === '/marketing'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'text-stone-300 hover:text-white hover:bg-stone-900'
              }`}
              title="မားကတ်တင်းနှင့် ပရိုမိုးရှင်းများ (Marketing & Promotions)"
            >
              <Megaphone className="w-4 h-4 text-amber-400" />
              <span className="hidden lg:inline">မားကတ်တင်း</span>
            </Link>

            {/* Staff Operations link */}
            <Link
              href="/operations"
              className={`p-2 rounded-xl text-xs flex items-center space-x-1 font-myanmar transition active:scale-95 ${
                pathname === '/operations'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'text-stone-300 hover:text-white hover:bg-stone-900'
              }`}
              title="ဆိုင်လုပ်ငန်းဆောင်ရွက်မှုနှင့် ငွေစာရင်း (Staff Operations & Daily Management)"
            >
              <ClipboardCheck className="w-4 h-4 text-amber-400" />
              <span>လုပ်ငန်းများ</span>
            </Link>

            {/* Audit Log link */}
            <Link
              href="/audit"
              className={`p-2 rounded-xl text-xs flex items-center space-x-1 font-myanmar transition active:scale-95 ${
                pathname === '/audit'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'text-stone-300 hover:text-white hover:bg-stone-900'
              }`}
              title="စနစ်မှတ်တမ်း (Audit History)"
            >
              <History className="w-4 h-4 text-amber-400" />
              <span className="hidden lg:inline">မှတ်တမ်း</span>
            </Link>
          </div>

          {/* Numeral Switcher button */}
          <button
            type="button"
            onClick={toggleNumeralSystem}
            className="flex items-center px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-amber-700/60 bg-stone-900 hover:bg-stone-850 text-amber-300 active:scale-95 transition shadow-sm ml-1"
            title={mm.numerals.toggle}
          >
            <span className="font-myanmar text-xs mr-1 font-bold">
              {numeralSystem === 'burmese' ? '၁၂၃' : '123'}
            </span>
            <span className="text-[10px] text-amber-500 font-myanmar font-semibold">
              {numeralSystem === 'burmese' ? 'မြန်မာ' : 'ENG'}
            </span>
          </button>
        </div>
      </div>
    </header>
  )
}
