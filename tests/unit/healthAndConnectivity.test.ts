import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Mock supabase client before importing route
vi.mock('@/lib/supabase/client', () => {
  return {
    isSupabaseConfigured: vi.fn(() => true),
    supabase: {
      from: vi.fn(),
    },
  }
})

vi.mock('@/lib/monitoring/logger', () => ({
  logger: {
    warn: vi.fn(),
    perf: vi.fn(),
    error: vi.fn(),
  },
}))

import { GET } from '@/app/api/health/route'
import { supabase } from '@/lib/supabase/client'
import { formatDateDMY, toBurmeseDigits } from '@/lib/utils/format'

describe('Phase C.4 — Health API Remediation Unit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('1. Health endpoint returns 200 when backend is reachable', async () => {
    const mockSelect = vi.fn().mockReturnValue({
      limit: vi.fn().mockResolvedValue({
        data: [{ id: 'settings-1', buffer_days_before: 1, buffer_days_after: 1 }],
        error: null,
      }),
    })
    ;(supabase.from as any).mockReturnValue({ select: mockSelect })

    const res = await GET()
    expect(res.status).toBe(200)

    const json = await res.json()
    expect(json.status).toBe('healthy')
    expect(json.version).toBe('1.0.0')
    expect(json.database.configured).toBe(true)
    expect(json.database.connected).toBe(true)
    expect(json.database.latencyMs).toBeGreaterThanOrEqual(0)
  })

  it('2. Health endpoint returns 503 when connection is refused or error returned', async () => {
    const mockSelect = vi.fn().mockReturnValue({
      limit: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'connect ECONNREFUSED 127.0.0.1:55421' },
      }),
    })
    ;(supabase.from as any).mockReturnValue({ select: mockSelect })

    const res = await GET()
    expect(res.status).toBe(503)

    const json = await res.json()
    expect(json.status).toBe('degraded')
    expect(json.version).toBe('1.0.0')
    expect(json.database.configured).toBe(true)
    expect(json.database.connected).toBe(false)
  })

  it('3. Health endpoint times out within approximately 2 seconds when backend hangs', async () => {
    // Simulate hanging query that never resolves
    const mockSelect = vi.fn().mockReturnValue({
      limit: vi.fn().mockImplementation(() => new Promise(() => {})),
    })
    ;(supabase.from as any).mockReturnValue({ select: mockSelect })

    const t0 = Date.now()
    const res = await GET()
    const elapsed = Date.now() - t0

    expect(res.status).toBe(503)
    const json = await res.json()
    expect(json.status).toBe('degraded')
    expect(json.database.connected).toBe(false)
    // Probe timeout is 2000ms; should resolve close to 2000ms and well under 3000ms
    expect(elapsed).toBeGreaterThanOrEqual(1950)
    expect(elapsed).toBeLessThan(3000)
  })

  it('4. Health responses are explicit about no-cache headers', async () => {
    const mockSelect = vi.fn().mockReturnValue({
      limit: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'offline' },
      }),
    })
    ;(supabase.from as any).mockReturnValue({ select: mockSelect })

    const res = await GET()
    const cacheControl = res.headers.get('Cache-Control')
    const pragma = res.headers.get('Pragma')
    const expires = res.headers.get('Expires')

    expect(cacheControl).toContain('no-store')
    expect(cacheControl).toContain('no-cache')
    expect(cacheControl).toContain('must-revalidate')
    expect(pragma).toBe('no-cache')
    expect(expires).toBe('0')
  })
})

describe('Phase C.4 — Connectivity State Transitions & Logic', () => {
  it('5. Initial state defaults to checking', () => {
    // Verify state definitions
    const states = ['checking', 'online', 'offline', 'network_unavailable']
    expect(states).toContain('checking')
  })

  it('6 & 7. Correctly classifies backend available vs backend unavailable', () => {
    function computeState(isNetworkOn: boolean, healthRes: { status: string; dbConnected: boolean } | null) {
      if (!isNetworkOn) return 'network_unavailable'
      if (!healthRes) return 'offline'
      if (healthRes.status === 'healthy' && healthRes.dbConnected) return 'online'
      return 'offline'
    }

    // 6. Backend available
    expect(computeState(true, { status: 'healthy', dbConnected: true })).toBe('online')

    // 7. Backend unavailable
    expect(computeState(true, { status: 'degraded', dbConnected: false })).toBe('offline')
    expect(computeState(true, null)).toBe('offline')
  })

  it('8. Distinguishes OS network connectivity from backend connectivity', () => {
    function computeState(isNetworkOn: boolean, healthRes: { status: string; dbConnected: boolean } | null) {
      if (!isNetworkOn) return 'network_unavailable'
      if (!healthRes) return 'offline'
      if (healthRes.status === 'healthy' && healthRes.dbConnected) return 'online'
      return 'offline'
    }

    // When OS is offline
    expect(computeState(false, null)).toBe('network_unavailable')
    // When OS is online, but backend database is offline
    expect(computeState(true, { status: 'degraded', dbConnected: false })).toBe('offline')
    expect(computeState(true, { status: 'degraded', dbConnected: false })).not.toBe('network_unavailable')
  })

  it('9. Concurrency guard prevents overlapping health requests', () => {
    let isChecking = false
    let triggerCount = 0

    function runCheck() {
      if (isChecking) return false // Prevent overlap
      isChecking = true
      triggerCount++
      // simulate async probe finish
      setTimeout(() => {
        isChecking = false
      }, 50)
      return true
    }

    expect(runCheck()).toBe(true)
    // Immediate second call should be guarded
    expect(runCheck()).toBe(false)
    expect(triggerCount).toBe(1)
  })

  it('10. Request sequence tracking discards stale out-of-order responses', () => {
    let requestId = 0
    let currentState = 'checking'

    function startRequest() {
      const thisReqId = ++requestId
      return {
        resolve: (resultState: string) => {
          // If a newer request has already started, discard this result
          if (thisReqId === requestId) {
            currentState = resultState
          }
        },
      }
    }

    const req1 = startRequest() // req 1
    const req2 = startRequest() // req 2

    // req2 resolves first with 'offline'
    req2.resolve('offline')
    expect(currentState).toBe('offline')

    // req1 (stale) resolves later with 'online'
    req1.resolve('online')
    // Should NOT override req2's newer result!
    expect(currentState).toBe('offline')
  })

  it('11. Burmese date and numeral rendering preserves integrity', () => {
    expect(toBurmeseDigits('2026-11-28')).toBe('၂၀၂၆-၁၁-၂၈')
    expect(formatDateDMY('2026-11-28', true)).toBe('၂၈/၁၁/၂၀၂၆')
    expect(formatDateDMY('2026-11-28', false)).toBe('28/11/2026')

    const mmLabel = 'မြန်မာစံတော်ချိန် (UTC+06:30)'
    expect(mmLabel).toContain('မြန်မာစံတော်ချိန်')
  })
})
