export type BackendAvailabilityState = 'unknown' | 'online' | 'offline'

const DEFAULT_OFFLINE_TTL_MS = 25_000

let currentState: BackendAvailabilityState = 'unknown'
let offlineUntilMs = 0

export function setBackendState(state: BackendAvailabilityState, ttlMs = DEFAULT_OFFLINE_TTL_MS): void {
  currentState = state
  if (state === 'offline') {
    offlineUntilMs = Date.now() + ttlMs
  } else {
    offlineUntilMs = 0
  }
}

export function markBackendOffline(cooldownMs = 15_000): void {
  currentState = 'offline'
  offlineUntilMs = Date.now() + cooldownMs
}

export function getBackendState(): BackendAvailabilityState {
  if (currentState === 'offline' && Date.now() >= offlineUntilMs) {
    currentState = 'unknown'
    offlineUntilMs = 0
  }
  return currentState
}

export function isBackendKnownOffline(): boolean {
  return getBackendState() === 'offline'
}

export function resetBackendState(): void {
  currentState = 'unknown'
  offlineUntilMs = 0
}
