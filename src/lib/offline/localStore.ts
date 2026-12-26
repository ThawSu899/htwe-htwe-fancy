function canUseLocalStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

export function loadLocalArray<T>(key: string, fallback: T[] = []): T[] {
  if (!canUseLocalStorage()) return fallback
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : fallback
  } catch {
    return fallback
  }
}

export function saveLocalArray<T>(key: string, items: T[]): void {
  if (!canUseLocalStorage()) return
  try {
    window.localStorage.setItem(key, JSON.stringify(items))
  } catch {
    // Ignore quota or restricted-webview storage errors
  }
}
