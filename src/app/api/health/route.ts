import { NextResponse } from 'next/server'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { logger } from '@/lib/monitoring/logger'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const fetchCache = 'force-no-store'

export async function GET() {
  const start = Date.now()

  try {
    let dbConnected = false
    let dbLatencyMs = 0

    if (isSupabaseConfigured()) {
      const dbStart = Date.now()

      try {
        let timeoutId: NodeJS.Timeout | undefined
        const timeoutPromise = new Promise<{ data: null; error: Error }>((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('Database probe timed out')), 2000)
        })

        const queryPromise = (async () => {
          return await supabase
            .from('settings')
            .select('id, buffer_days_before, buffer_days_after')
            .limit(1)
        })()

        const { data, error } = await Promise.race([queryPromise, timeoutPromise])
        if (timeoutId) clearTimeout(timeoutId)

        dbLatencyMs = Date.now() - dbStart
        if (!error && data) {
          dbConnected = true
        } else {
          logger.warn('HealthCheck', 'Settings query returned error or null', {
            errorMsg: error?.message || 'Empty data',
          })
        }
      } catch (probeErr: any) {
        dbLatencyMs = Date.now() - dbStart
        logger.warn('HealthCheck', 'Database connectivity probe failed or timed out', {
          message: probeErr?.message || 'Unknown probe error',
        })
      }
    }

    const totalDurationMs = Date.now() - start
    const mem = process.memoryUsage()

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
      system: {
        nodeVersion: process.version,
        platform: process.platform,
        memory: {
          heapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 100) / 100,
          heapTotalMb: Math.round((mem.heapTotal / 1024 / 1024) * 100) / 100,
          rssMb: Math.round((mem.rss / 1024 / 1024) * 100) / 100,
        },
      },
      latencyMs: totalDurationMs,
    }

    logger.perf('HealthCheck', 'Health endpoint probe', totalDurationMs, {
      dbConnected,
      dbLatencyMs,
    })

    return NextResponse.json(healthReport, {
      status: dbConnected ? 200 : 503,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        Pragma: 'no-cache',
        Expires: '0',
      },
    })
  } catch (err: any) {
    logger.error('HealthCheck', 'Health check probe fatal failure', err)
    return NextResponse.json(
      {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: err.message || 'Health check error',
      },
      {
        status: 500,
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
          Pragma: 'no-cache',
          Expires: '0',
        },
      }
    )
  }
}
