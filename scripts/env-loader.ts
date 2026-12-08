import * as fs from 'fs'
import * as path from 'path'

let envLoaded = false

/**
 * Loads key-value pairs from .env.local into process.env if not already defined.
 */
export function loadLocalEnv(): void {
  if (envLoaded) return
  envLoaded = true

  const envPath = path.resolve(process.cwd(), '.env.local')
  if (!fs.existsSync(envPath)) return

  const content = fs.readFileSync(envPath, 'utf8')
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIndex = trimmed.indexOf('=')
    if (eqIndex <= 0) continue

    const key = trimmed.slice(0, eqIndex).trim()
    let val = trimmed.slice(eqIndex + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }

    if (key && process.env[key] === undefined) {
      process.env[key] = val
    }
  }
}

/**
 * Returns DATABASE_URL from process.env / .env.local or throws a fail-closed error.
 */
export function requireDatabaseUrl(): string {
  loadLocalEnv()
  const dbUrl = (process.env.DATABASE_URL || '').trim()
  if (!dbUrl) {
    throw new Error(
      'DATABASE_URL environment variable is required (set it in process.env or .env.local).'
    )
  }
  return dbUrl
}

/**
 * Returns Supabase URL and anon/service keys from process.env / .env.local.
 */
export function requireSupabaseApiConfig(options: { requireServiceRole?: boolean } = {}): {
  supabaseUrl: string
  anonKey: string
  serviceRoleKey: string
} {
  loadLocalEnv()
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim()
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim()
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()

  if (!supabaseUrl) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL environment variable is required.')
  }
  if (options.requireServiceRole) {
    if (!serviceRoleKey) {
      throw new Error('SUPABASE_SERVICE_ROLE_KEY environment variable is required.')
    }
  } else if (!anonKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_ANON_KEY environment variable is required.')
  }

  return { supabaseUrl, anonKey, serviceRoleKey }
}

/**
 * Redacts userinfo credentials in a database URL for safe console output.
 */
export function redactDatabaseUrl(rawUrl: string): string {
  return rawUrl.replace(/:[^:@]+@/, ':****@')
}
