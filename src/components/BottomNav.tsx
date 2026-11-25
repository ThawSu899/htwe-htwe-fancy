'use client'

import React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useApp } from '@/context/AppContext'
import { mm } from '@/lib/i18n/mm'
import {
  CalendarDays,
  Gem,
  PlusCircle,
  Users,
  Coins,
  Home,
  Lock,
} from 'lucide-react'

export function BottomNav() {
  const pathname = usePathname()
  const { userRole } = useApp()

  const navItems = [
    { href: '/', label: mm.nav.today, icon: Home },
    { href: '/items', label: mm.nav.items, icon: Gem },
    {
      href: '/rentals/new',
      label: mm.nav.newRental,
      icon: PlusCircle,
      isPrimary: true,
    },
    { href: '/calendar', label: mm.nav.calendar, icon: CalendarDays },
    { href: '/customers', label: mm.nav.customers, icon: Users },
    {
      href: '/money',
      label: mm.nav.money,
      icon: Coins,
      isOwnerOnly: true,
    },
  ]

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-amber-200 pb-safe shadow-[0_-2px_10px_rgba(0,0,0,0.06)]">
      <div className="max-w-4xl mx-auto flex items-center justify-around px-1 py-1">
        {navItems.map((item) => {
          const isActive =
            item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
          const Icon = item.icon
          const isLocked = item.isOwnerOnly && userRole !== 'owner'

          if (item.isPrimary) {
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex flex-col items-center -mt-4 group active:scale-95 transition"
              >
                <div className="w-13 h-13 rounded-full bg-gradient-to-tr from-amber-600 to-amber-400 text-white flex items-center justify-center shadow-lg border-4 border-white group-hover:from-amber-700 group-hover:to-amber-500">
                  <Icon className="w-7 h-7" />
                </div>
                <span className="text-[11px] font-bold text-amber-900 font-myanmar mt-0.5">
                  {item.label}
                </span>
              </Link>
            )
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center py-1 px-2 rounded-lg transition min-w-[50px] relative active:scale-95 ${
                isActive
                  ? 'text-amber-800 font-bold'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 ${isActive ? 'text-amber-600' : ''}`} />
                {isLocked && (
                  <span className="absolute -top-1 -right-2 bg-stone-100 text-stone-500 p-0.5 rounded-full border border-stone-300">
                    <Lock className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>
              <span className="text-[10px] font-myanmar mt-0.5 whitespace-nowrap">
                {item.label}
              </span>
              {isActive && (
                <div className="w-1.5 h-1.5 rounded-full bg-amber-600 mt-0.5" />
              )}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
