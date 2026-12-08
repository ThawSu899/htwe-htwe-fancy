'use client'

import React, { createContext, useContext, useState, useEffect } from 'react'
import { UserRole } from '@/types/database'
import { formatKyat, formatDateDMY, formatThousands } from '@/lib/utils/format'
import { User, Session } from '@supabase/supabase-js'

interface AppContextType {
  numeralSystem: 'burmese' | 'western'
  toggleNumeralSystem: () => void
  userRole: UserRole
  setUserRole: (role: UserRole) => void
  toggleUserRole: () => void
  formatCurrency: (amount: number | string) => string
  formatDate: (dateStr: string | Date) => string
  formatNumber: (n: number | string) => string
  user: User | null
  session: Session | null
  loadingAuth: boolean
  signOut: () => Promise<void>
  isDemoMode: boolean
  canSwitchRole: boolean
}

const AppContext = createContext<AppContextType | undefined>(undefined)

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [numeralSystem, setNumeralSystem] = useState<'burmese' | 'western'>('burmese')
  const [userRole, setUserRole] = useState<UserRole>('owner')
  const user: User | null = null
  const session: Session | null = null
  const loadingAuth = false

  const isDemoMode = false
  const canSwitchRole = false

  useEffect(() => {
    const savedNumeral = localStorage.getItem('hh_numeral_system') as 'burmese' | 'western' | null
    if (savedNumeral) setNumeralSystem(savedNumeral)
  }, [])

  const toggleNumeralSystem = () => {
    setNumeralSystem((prev) => {
      const next = prev === 'burmese' ? 'western' : 'burmese'
      localStorage.setItem('hh_numeral_system', next)
      return next
    })
  }

  const toggleUserRole = () => {
    // No-op since auth and role distinctions are removed
  }

  const signOut = async () => {
    // No-op since auth is removed
  }

  const isBurmese = numeralSystem === 'burmese'

  return (
    <AppContext.Provider
      value={{
        numeralSystem,
        toggleNumeralSystem,
        userRole,
        setUserRole,
        toggleUserRole,
        formatCurrency: (amount) => formatKyat(amount, isBurmese),
        formatDate: (dateStr) => formatDateDMY(dateStr, isBurmese),
        formatNumber: (n) => formatThousands(n, isBurmese),
        user,
        session,
        loadingAuth,
        signOut,
        isDemoMode,
        canSwitchRole,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const context = useContext(AppContext)
  if (!context) {
    throw new Error('useApp must be used within an AppProvider')
  }
  return context
}

