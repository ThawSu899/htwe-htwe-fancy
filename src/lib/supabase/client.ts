import { createBrowserClient } from '@supabase/ssr'
import { isBackendKnownOffline, markBackendOffline, setBackendState } from '@/lib/offline/backendState'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder-url.supabase.co'
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key'

const isLocalSupabase =
  supabaseUrl.includes('127.0.0.1') || supabaseUrl.includes('localhost')
const REQUEST_TIMEOUT_MS = isLocalSupabase ? 2500 : 8000

function createTimeoutFetch(): typeof fetch {
  return async (input, init) => {
    // Fast-fail PostgREST internal retries once the backend is known offline
    if (isBackendKnownOffline()) {
      throw new Error('Backend unavailable (offline fast-fail)')
    }

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

    const onExternalAbort = () => controller.abort()
    if (init?.signal) {
      if (init.signal.aborted) {
        controller.abort()
      } else {
        init.signal.addEventListener('abort', onExternalAbort, { once: true })
      }
    }

    try {
      const response = await fetch(input, { ...init, signal: controller.signal })
      setBackendState('online')
      return response
    } catch (err) {
      if (!init?.signal?.aborted) {
        markBackendOffline()
      }
      throw err
    } finally {
      clearTimeout(timeoutId)
      if (init?.signal) {
        init.signal.removeEventListener('abort', onExternalAbort)
      }
    }
  }
}

const timeoutFetch = createTimeoutFetch()

export const isSupabaseConfigured = () => {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_URL !== undefined &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY !== undefined &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL.includes('placeholder')
  )
}

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { fetch: timeoutFetch } }
  )
}

export const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey, {
  global: { fetch: timeoutFetch },
})
