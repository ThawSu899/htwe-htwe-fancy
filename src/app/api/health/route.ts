import { NextResponse } from 'next/server'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { logger } from '@/lib/monitoring/logger'
import { getErrorMessage } from '@/lib/utils/error'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const fetchCache = 'force-no-store'

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
}

export async function GET() {
  const start = Date.now()

  try {
    let dbConnected = false
    let dbLatencyMs = 0

    if (isSupabaseConfigured()) {
      const dbStart = Date.now()
      let timeoutId: NodeJS.Timeout | undefined

      try {
        const timeoutPromise = new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('Database probe timed out')), 2000)
        })

        const queryPromise = (async () => {
          return await supabase
            .from('settings')
            .select('id, buffer_days_before, buffer_days_after')
            .limit(1)
        })()

        const { data, error } = await Promise.race([queryPromise, timeoutPromise])

        dbLatencyMs = Date.now() - dbStart
        if (!error && data) {
          dbConnected = true
        } else {
          logger.warn('HealthCheck', 'Settings query returned error or null', {
            errorMsg: error?.message || 'Empty data',
          })
        }
      } catch (probeErr: unknown) {
        dbLatencyMs = Date.now() - dbStart
        logger.warn('HealthCheck', 'Database connectivity probe failed or timed out', {
          message: getErrorMessage(probeErr, 'Unknown probe error'),
        })
      } finally {
        if (timeoutId) clearTimeout(timeoutId)
      }
    }

    const totalDurationMs = Date.now() - start

    const healthReport = {
      status: dbConnected ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      version: '1.0.0',
      database: {
        configured: isSupabaseConfigured(),
        connected: dbConnected,
        latencyMs: dbLatencyMs,
      },
      latencyMs: totalDurationMs,
    }

    logger.perf('HealthCheck', 'Health endpoint probe', totalDurationMs, {
      dbConnected,
      dbLatencyMs,
    })

    return NextResponse.json(healthReport, {
      status: dbConnected ? 200 : 503,
      headers: NO_CACHE_HEADERS,
    })
  } catch (err: unknown) {
    logger.error('HealthCheck', 'Health check probe fatal failure', err)
    return NextResponse.json(
      {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: getErrorMessage(err, 'Health check error'),
      },
      {
        status: 500,
        headers: NO_CACHE_HEADERS,
      }
    )
  }
}
