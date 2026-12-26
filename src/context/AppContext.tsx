'use client'

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { UserRole } from '@/types/database'
import { formatKyat, formatDateDMY, formatThousands } from '@/lib/utils/format'

interface AppContextType {
  numeralSystem: 'burmese' | 'western'
  toggleNumeralSystem: () => void
  userRole: UserRole
  formatCurrency: (amount: number | string) => string
  formatDate: (dateStr: string | Date) => string
  formatNumber: (n: number | string) => string
}

const AppContext = createContext<AppContextType | undefined>(undefined)

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [numeralSystem, setNumeralSystem] = useState<'burmese' | 'western'>('burmese')
  const userRole: UserRole = 'owner'

  useEffect(() => {
    try {
      const savedNumeral = localStorage.getItem('hh_numeral_system')
      if (savedNumeral === 'burmese' || savedNumeral === 'western') {
        setNumeralSystem(savedNumeral)
      }
    } catch {
      // Ignore storage access errors in restricted webviews
    }
  }, [])

  const toggleNumeralSystem = useCallback(() => {
    setNumeralSystem((prev) => {
      const next = prev === 'burmese' ? 'western' : 'burmese'
      try {
        localStorage.setItem('hh_numeral_system', next)
      } catch {
        // Ignore storage write errors
      }
      return next
    })
  }, [])

  const isBurmese = numeralSystem === 'burmese'

  const formatCurrency = useCallback(
    (amount: number | string) => formatKyat(amount, isBurmese),
    [isBurmese]
  )

  const formatDate = useCallback(
    (dateStr: string | Date) => formatDateDMY(dateStr, isBurmese),
    [isBurmese]
  )

  const formatNumber = useCallback(
    (n: number | string) => formatThousands(n, isBurmese),
    [isBurmese]
  )

  const value = useMemo<AppContextType>(
    () => ({
      numeralSystem,
      toggleNumeralSystem,
      userRole,
      formatCurrency,
      formatDate,
      formatNumber,
    }),
    [numeralSystem, toggleNumeralSystem, formatCurrency, formatDate, formatNumber]
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const context = useContext(AppContext)
  if (!context) {
    throw new Error('useApp must be used within an AppProvider')
  }
  return context
}

