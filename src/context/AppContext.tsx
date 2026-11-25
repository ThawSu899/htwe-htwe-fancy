'use client'

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { UserRole } from '@/types/database'
import { formatKyat, formatDateDMY, formatThousands } from '@/lib/utils/format'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { User, Session } from '@supabase/supabase-js'
import { useRouter, usePathname } from 'next/navigation'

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
  const router = useRouter()
  const pathname = usePathname()

  const [numeralSystem, setNumeralSystem] = useState<'burmese' | 'western'>('burmese')
  const [userRole, setUserRole] = useState<UserRole>('staff')
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loadingAuth, setLoadingAuth] = useState(true)

  const isConfigured = isSupabaseConfigured()
  const isDemoMode = !isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === 'true'
  const canSwitchRole = process.env.NEXT_PUBLIC_DEMO_MODE === 'true'

  useEffect(() => {
    const savedNumeral = localStorage.getItem('hh_numeral_system') as 'burmese' | 'western' | null
    if (savedNumeral) setNumeralSystem(savedNumeral)

    if (canSwitchRole) {
      const savedRole = localStorage.getItem('hh_user_role') as UserRole | null
      if (savedRole) setUserRole(savedRole)
    }
  }, [canSwitchRole])

  const fetchProfileRole = useCallback(async (userId: string) => {
    try {
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', userId)
        .single()

      if (!error && profile?.role) {
        setUserRole(profile.role)
      }
    } catch (e) {
      console.warn('Failed to fetch profile role:', e)
    }
  }, [])

  // Supabase Auth Listener & Session Guard
  useEffect(() => {
    if (!isConfigured) {
      setLoadingAuth(false)
      return
    }

    let mounted = true

    async function checkSession() {
      try {
        const { data: { session: initialSession } } = await supabase.auth.getSession()
        if (!mounted) return

        setSession(initialSession)
        setUser(initialSession?.user ?? null)

        if (initialSession?.user) {
          await fetchProfileRole(initialSession.user.id)
        } else if (pathname !== '/login' && !isDemoMode) {
          router.push('/login')
        }
      } catch (err) {
        console.error('Auth initialization error:', err)
      } finally {
        if (mounted) setLoadingAuth(false)
      }
    }

    checkSession()

    const { data: authListener } = supabase.auth.onAuthStateChange(async (_event, currentSession) => {
      if (!mounted) return
      setSession(currentSession)
      setUser(currentSession?.user ?? null)

      if (currentSession?.user) {
        await fetchProfileRole(currentSession.user.id)
      } else if (pathname !== '/login' && !isDemoMode) {
        router.push('/login')
      }
    })

    return () => {
      mounted = false
      authListener.subscription.unsubscribe()
    }
  }, [isConfigured, isDemoMode, pathname, router, fetchProfileRole])

  const toggleNumeralSystem = () => {
    setNumeralSystem((prev) => {
      const next = prev === 'burmese' ? 'western' : 'burmese'
      localStorage.setItem('hh_numeral_system', next)
      return next
    })
  }

  const toggleUserRole = () => {
    if (!canSwitchRole) return
    setUserRole((prev) => {
      const next = prev === 'owner' ? 'staff' : 'owner'
      localStorage.setItem('hh_user_role', next)
      return next
    })
  }

  const signOut = async () => {
    try {
      if (isConfigured) {
        await supabase.auth.signOut()
      }
      setUser(null)
      setSession(null)
      router.push('/login')
      router.refresh()
    } catch (err) {
      console.error('Sign out error:', err)
    }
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
