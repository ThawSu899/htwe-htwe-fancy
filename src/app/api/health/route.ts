import { NextResponse } from 'next/server'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { logger } from '@/lib/monitoring/logger'

export const dynamic = 'force-dynamic'

export async function GET() {
  const start = Date.now()

  try {
    let dbConnected = false
    let dbLatencyMs = 0

    if (isSupabaseConfigured()) {
      const dbStart = Date.now()
      const { data, error } = await supabase
        .from('settings')
        .select('id, buffer_days_before, buffer_days_after')
        .limit(1)

      dbLatencyMs = Date.now() - dbStart
      if (!error && data) {
        dbConnected = true
      } else {
        logger.warn('HealthCheck', 'Settings query returned error or null', { error })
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
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    })
  } catch (err: any) {
    logger.error('HealthCheck', 'Health check probe failed', err)
    return NextResponse.json(
      {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: err.message || 'Health check error',
      },
      { status: 500 }
    )
  }
}
