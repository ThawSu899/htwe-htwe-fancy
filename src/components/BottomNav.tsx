'use client'

import React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { mm } from '@/lib/i18n/mm'
import {
  Calendar,
  Gem,
  PlusCircle,
  Users,
  Coins,
  Home,
  Layers,
} from 'lucide-react'

export function BottomNav() {
  const pathname = usePathname()

  const navItems = [
    { href: '/', label: mm.nav.today, icon: Home },
    { href: '/rentals', label: 'အငှားများ', icon: Calendar },
    {
      href: '/rentals/new',
      label: mm.nav.newRental,
      icon: PlusCircle,
      isPrimary: true,
    },
    { href: '/items', label: mm.nav.items, icon: Gem },
    { href: '/sets', label: 'အတွဲအစုံ', icon: Layers },
    { href: '/money', label: mm.nav.money, icon: Coins },
    { href: '/customers', label: mm.nav.customers, icon: Users },
  ]

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-stone-950/95 backdrop-blur border-t border-amber-900/40 pb-safe shadow-[0_-4px_15px_rgba(0,0,0,0.3)]">
      <div className="max-w-4xl mx-auto flex items-center justify-between px-1 py-1 text-white">
        {navItems.map((item) => {
          const isActive =
            item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
          const Icon = item.icon

          if (item.isPrimary) {
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex flex-col items-center -mt-5 group active:scale-95 transition"
              >
                <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-400 text-stone-950 flex items-center justify-center shadow-lg border-2 border-stone-900 group-hover:from-amber-400 group-hover:to-yellow-300">
                  <Icon className="w-6 h-6 stroke-[2.5]" />
                </div>
                <span className="text-[10px] font-bold text-amber-300 font-myanmar mt-0.5">
                  {item.label}
                </span>
              </Link>
            )
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center py-1 px-1.5 rounded-lg transition min-w-[44px] relative active:scale-95 ${
                isActive
                  ? 'text-amber-400 font-bold'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <div className="relative">
                <Icon className={`w-4 h-4 ${isActive ? 'text-amber-400' : 'text-stone-400'}`} />
              </div>
              <span className="text-[9.5px] font-myanmar mt-0.5 whitespace-nowrap">
                {item.label}
              </span>
              {isActive && (
                <div className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-0.5 shadow-sm shadow-amber-400/50" />
              )}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
