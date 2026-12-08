// Privacy-safe monitoring and diagnostic logger for Htwe Htwe Jewelry Rental
// Enforces sanitization of sensitive customer data, tokens, and passwords.

export type LogLevel = 'info' | 'warn' | 'error' | 'perf'

export interface LogEntry {
  level: LogLevel
  category: string
  message: string
  timestamp: string
  durationMs?: number
  details?: Record<string, any>
  error?: {
    name?: string
    message?: string
    stack?: string
  }
}

// Sensitive fields that MUST NEVER appear in client or server logs
const SENSITIVE_KEYS = new RegExp(
  '^(password|token|key|secret|auth|nrc|nrc_photo|phone|customer_name|address|access_token|service_role)',
  'i'
)

function sanitizeValue(key: string, value: any): any {
  if (value === null || value === undefined) return value
  if (SENSITIVE_KEYS.test(key)) {
    return '[REDACTED]'
  }
  if (typeof value === 'object') {
    if (Array.isArray(value)) {
      return value.map((item) => (typeof item === 'object' ? sanitizeObject(item) : item))
    }
    return sanitizeObject(value)
  }
  return value
}

function sanitizeObject(obj: Record<string, any>): Record<string, any> {
  const sanitized: Record<string, any> = {}
  for (const [k, v] of Object.entries(obj)) {
    sanitized[k] = sanitizeValue(k, v)
  }
  return sanitized
}

class AppLogger {
  private inMemoryLogs: LogEntry[] = []
  private maxInMemory = 100

  private record(entry: LogEntry) {
    this.inMemoryLogs.push(entry)
    if (this.inMemoryLogs.length > this.maxInMemory) {
      this.inMemoryLogs.shift()
    }

    const prefix = `[${entry.timestamp}] [${entry.level.toUpperCase()}] [${entry.category}]`
    const detailsStr = entry.details ? JSON.stringify(entry.details) : ''

    if (entry.level === 'error') {
      console.error(`${prefix} ${entry.message}`, detailsStr, entry.error || '')
    } else if (entry.level === 'warn') {
      console.warn(`${prefix} ${entry.message}`, detailsStr)
    } else if (entry.level === 'perf') {
      console.info(`${prefix} ${entry.message} (${entry.durationMs}ms)`, detailsStr)
    } else {
      console.log(`${prefix} ${entry.message}`, detailsStr)
    }
  }

  info(category: string, message: string, details?: Record<string, any>) {
    this.record({
      level: 'info',
      category,
      message,
      timestamp: new Date().toISOString(),
      details: details ? sanitizeObject(details) : undefined,
    })
  }

  warn(category: string, message: string, details?: Record<string, any>) {
    this.record({
      level: 'warn',
      category,
      message,
      timestamp: new Date().toISOString(),
      details: details ? sanitizeObject(details) : undefined,
    })
  }

  error(category: string, message: string, err?: any, details?: Record<string, any>) {
    this.record({
      level: 'error',
      category,
      message,
      timestamp: new Date().toISOString(),
      details: details ? sanitizeObject(details) : undefined,
      error: err
        ? {
            name: err.name || 'Error',
            message: err.message || String(err),
            stack: err.stack ? err.stack.split('\n').slice(0, 3).join('\n') : undefined,
          }
        : undefined,
    })
  }

  perf(category: string, operationName: string, durationMs: number, details?: Record<string, any>) {
    this.record({
      level: 'perf',
      category,
      message: `Operation ${operationName} finished`,
      durationMs,
      timestamp: new Date().toISOString(),
      details: details ? sanitizeObject(details) : undefined,
    })
  }

  // Profile an async operation and record its duration
  async measure<T>(category: string, operationName: string, fn: () => Promise<T>): Promise<T> {
    const start = Date.now()
    try {
      const result = await fn()
      const durationMs = Date.now() - start
      this.perf(category, operationName, durationMs)
      return result
    } catch (err: any) {
      const durationMs = Date.now() - start
      this.error(category, `Failed ${operationName} after ${durationMs}ms`, err)
      throw err
    }
  }

  getRecentLogs(): LogEntry[] {
    return [...this.inMemoryLogs]
  }
}

export const logger = new AppLogger()
