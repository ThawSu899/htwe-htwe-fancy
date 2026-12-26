'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { mm } from '@/lib/i18n/mm'
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CalendarDays,
  ClipboardCheck,
  Coins,
  Gem,
  History,
  Home,
  Layers,
  Megaphone,
  Menu,
  PlusCircle,
  Users,
  X,
} from 'lucide-react'

const MORE_ITEMS = [
  { href: '/sets', label: 'အတွဲအစုံ', icon: Layers },
  { href: '/money', label: mm.nav.money, icon: Coins },
  { href: '/customers', label: mm.nav.customers, icon: Users },
  { href: '/calendar', label: 'ပြက္ခဒိန်', icon: CalendarDays },
  { href: '/conflicts', label: 'ပဋိပက္ခများ', icon: AlertTriangle },
  { href: '/operations', label: 'လုပ်ငန်းများ', icon: ClipboardCheck },
  { href: '/marketing', label: 'မားကတ်တင်း', icon: Megaphone },
  { href: '/audit', label: 'စနစ်မှတ်တမ်း', icon: History },
  { href: '/items/analytics', label: 'ပစ္စည်း သုံးသပ်ချက်', icon: BarChart3 },
  { href: '/customers/analytics', label: 'ဖောက်သည် သုံးသပ်ချက်', icon: Users },
]

export function BottomNav() {
  const pathname = usePathname()
  const [moreOpen, setMoreOpen] = useState(false)

  useEffect(() => {
    setMoreOpen(false)
  }, [pathname])

  const isSecondaryActive = MORE_ITEMS.some((item) => pathname.startsWith(item.href))

  const isRentalsActive =
    pathname === '/rentals' ||
    (pathname.startsWith('/rentals/') && !pathname.startsWith('/rentals/new'))
  const isItemsActive =
    pathname === '/items' ||
    (pathname.startsWith('/items/') && !pathname.startsWith('/items/analytics'))

  return (
    <>
      {moreOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-label="နောက်ထပ် မီနူးများ"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full max-w-4xl bg-stone-950 border-t border-amber-800/60 rounded-t-3xl p-4 pb-8 shadow-2xl text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="text-sm font-bold text-amber-300 font-myanmar">
                နောက်ထပ် လုပ်ဆောင်ချက်များ
              </span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="မီနူး ပိတ်ရန်"
                className="p-1.5 rounded-full bg-stone-900 hover:bg-stone-800 text-stone-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
              {MORE_ITEMS.map((item) => {
                const Icon = item.icon
                const active = pathname.startsWith(item.href)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl border text-center transition active:scale-95 ${
                      active
                        ? 'bg-amber-500/20 border-amber-400/60 text-amber-300 font-bold'
                        : 'bg-stone-900/90 border-stone-800 text-stone-200 hover:border-amber-700/60 hover:text-amber-200'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${active ? 'text-amber-300' : 'text-amber-400'}`} />
                    <span className="text-[11px] font-myanmar leading-tight">{item.label}</span>
                  </Link>
                )
              })}
            </div>
          </div>
        </div>
      )}

      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-stone-950/95 backdrop-blur border-t border-amber-900/40 pb-safe shadow-[0_-4px_15px_rgba(0,0,0,0.3)]">
        <div className="max-w-4xl mx-auto grid grid-cols-5 items-center px-2 py-1.5 text-white">
          <Link
            href="/"
            className={`flex flex-col items-center py-1 rounded-xl transition active:scale-95 ${
              pathname === '/' ? 'text-amber-400 font-bold' : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[11px] font-myanmar mt-0.5 leading-tight">{mm.nav.today}</span>
            {pathname === '/' && <div className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-0.5" />}
          </Link>

          <Link
            href="/rentals"
            className={`flex flex-col items-center py-1 rounded-xl transition active:scale-95 ${
              isRentalsActive ? 'text-amber-400 font-bold' : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Calendar className="w-5 h-5" />
            <span className="text-[11px] font-myanmar mt-0.5 leading-tight">အငှားများ</span>
            {isRentalsActive && <div className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-0.5" />}
          </Link>

          <Link
            href="/rentals/new"
            className="flex flex-col items-center -mt-6 group active:scale-95 transition justify-self-center"
          >
            <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-400 text-stone-950 flex items-center justify-center shadow-lg border-2 border-stone-900 group-hover:from-amber-400 group-hover:to-yellow-300">
              <PlusCircle className="w-6 h-6 stroke-[2.5]" />
            </div>
            <span className="text-[11px] font-bold text-amber-300 font-myanmar mt-0.5 leading-tight">
              {mm.nav.newRental}
            </span>
          </Link>

          <Link
            href="/items"
            className={`flex flex-col items-center py-1 rounded-xl transition active:scale-95 ${
              isItemsActive ? 'text-amber-400 font-bold' : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Gem className="w-5 h-5" />
            <span className="text-[11px] font-myanmar mt-0.5 leading-tight">{mm.nav.items}</span>
            {isItemsActive && <div className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-0.5" />}
          </Link>

          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            className={`flex flex-col items-center py-1 rounded-xl transition active:scale-95 ${
              moreOpen || isSecondaryActive
                ? 'text-amber-400 font-bold'
                : 'text-stone-400 hover:text-stone-200'
            }`}
            aria-expanded={moreOpen}
          >
            <Menu className="w-5 h-5" />
            <span className="text-[11px] font-myanmar mt-0.5 leading-tight">နောက်ထပ်</span>
            {(moreOpen || isSecondaryActive) && (
              <div className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-0.5" />
            )}
          </button>
        </div>
      </nav>
    </>
  )
}
