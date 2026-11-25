'use client'

import React from 'react'
import { useApp } from '@/context/AppContext'
import { mm } from '@/lib/i18n/mm'
import { Sparkles, Shield, User, LogOut } from 'lucide-react'

export function Header() {
  const {
    numeralSystem,
    toggleNumeralSystem,
    userRole,
    toggleUserRole,
    user,
    signOut,
    canSwitchRole,
  } = useApp()

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-amber-200 px-4 py-3 shadow-sm">
      <div className="max-w-4xl mx-auto flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center space-x-2">
          <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-300 flex items-center justify-center text-white shadow-md">
            <Sparkles className="w-5 h-5 text-amber-950" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-amber-950 font-myanmar leading-tight">
              {mm.appName}
            </h1>
            <p className="text-xs text-amber-700 font-myanmar">
              {mm.storeLocation} • အငှားသီးသန့်
            </p>
          </div>
        </div>

        {/* Controls: Numeral Switcher, Role Badge, Logout */}
        <div className="flex items-center space-x-2">
          {/* Numeral Switcher button */}
          <button
            onClick={toggleNumeralSystem}
            className="flex items-center px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-amber-300 bg-amber-50 text-amber-900 active:scale-95 transition"
            title={mm.numerals.toggle}
          >
            <span className="font-myanmar text-sm mr-1">
              {numeralSystem === 'burmese' ? '၁၂၃' : '123'}
            </span>
            <span className="text-[10px] text-amber-600 font-myanmar">
              {numeralSystem === 'burmese' ? 'မြန်မာ' : 'ENG'}
            </span>
          </button>

          {/* Role Display / Switcher (Switcher is only active if NEXT_PUBLIC_DEMO_MODE=true) */}
          {canSwitchRole ? (
            <button
              onClick={toggleUserRole}
              className={`flex items-center space-x-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition active:scale-95 ${
                userRole === 'owner'
                  ? 'bg-amber-600 text-white border-amber-700 shadow-sm'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-300'
              }`}
              title={`${mm.roles.switchRole} (Demo Mode)`}
            >
              {userRole === 'owner' ? (
                <>
                  <Shield className="w-3.5 h-3.5" />
                  <span className="font-myanmar">ဆိုင်ရှင်</span>
                </>
              ) : (
                <>
                  <User className="w-3.5 h-3.5" />
                  <span className="font-myanmar">ဝန်ထမ်း</span>
                </>
              )}
            </button>
          ) : (
            <div
              className={`flex items-center space-x-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border ${
                userRole === 'owner'
                  ? 'bg-amber-600 text-white border-amber-700 shadow-sm'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-300'
              }`}
            >
              {userRole === 'owner' ? (
                <>
                  <Shield className="w-3.5 h-3.5" />
                  <span className="font-myanmar">ဆိုင်ရှင်</span>
                </>
              ) : (
                <>
                  <User className="w-3.5 h-3.5" />
                  <span className="font-myanmar">ဝန်ထမ်း</span>
                </>
              )}
            </div>
          )}

          {/* User Sign Out (if user is authenticated) */}
          {user && (
            <button
              onClick={signOut}
              className="p-1.5 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100 active:scale-95 transition"
              title={mm.auth.logout}
            >
              <LogOut className="w-4 h-4 text-stone-600" />
            </button>
          )}
        </div>
      </div>
    </header>
  )
}
