import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getBackendState,
  isBackendKnownOffline,
  markBackendOffline,
  resetBackendState,
  setBackendState,
} from '@/lib/offline/backendState'
import { shouldSkipRemoteFetch } from '@/lib/dal/offlineHelpers'
import { uploadOrCompressPhoto } from '@/lib/storage/photoUpload'

describe('Backend health state & fast offline fallback', () => {
  beforeEach(() => {
    resetBackendState()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    resetBackendState()
  })

  it('starts in unknown state and does not skip remote fetch by default', () => {
    expect(getBackendState()).toBe('unknown')
    expect(isBackendKnownOffline()).toBe(false)
    expect(shouldSkipRemoteFetch()).toBe(false)
  })

  it('marks backend offline temporarily and auto-expires back to unknown', () => {
    setBackendState('offline', 10_000)
    expect(getBackendState()).toBe('offline')
    expect(isBackendKnownOffline()).toBe(true)
    expect(shouldSkipRemoteFetch()).toBe(true)

    vi.advanceTimersByTime(10_001)
    expect(getBackendState()).toBe('unknown')
    expect(isBackendKnownOffline()).toBe(false)
  })

  it('clears offline cooldown immediately when backend reports online', () => {
    markBackendOffline(15_000)
    expect(isBackendKnownOffline()).toBe(true)

    setBackendState('online')
    expect(getBackendState()).toBe('online')
    expect(isBackendKnownOffline()).toBe(false)
    expect(shouldSkipRemoteFetch()).toBe(false)
  })

  it('skips remote fetch whenever navigator.onLine is false even if backend state is unknown', () => {
    vi.stubGlobal('navigator', { onLine: false })
    expect(shouldSkipRemoteFetch()).toBe(true)
  })

  it('rejects non-image uploads in uploadOrCompressPhoto', async () => {
    const textFile = new File(['not an image'], 'note.txt', { type: 'text/plain' })
    await expect(uploadOrCompressPhoto(textFile)).rejects.toThrow(/Image|ဓာတ်ပုံ/)
  })
})
