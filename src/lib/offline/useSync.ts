'use client'

import { useState, useEffect, useCallback } from 'react'
import { getQueuedOperations } from './db'
import { processSyncQueue, SyncResult } from './sync'
import { QueuedOperation } from '@/types/database'

export interface SyncStatus {
  isOnline: boolean
  isSyncing: boolean
  pendingCount: number
  failedCount: number
  lastSyncTime: Date | null
  lastSyncResult: SyncResult | null
  syncNow: () => Promise<SyncResult | null>
  refreshCounts: () => Promise<void>
}

export function useSync(): SyncStatus {
  const [isOnline, setIsOnline] = useState<boolean>(true)
  const [isSyncing, setIsSyncing] = useState<boolean>(false)
  const [pendingCount, setPendingCount] = useState<number>(0)
  const [failedCount, setFailedCount] = useState<number>(0)
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null)
  const [lastSyncResult, setLastSyncResult] = useState<SyncResult | null>(null)

  const refreshCounts = useCallback(async () => {
    if (typeof window === 'undefined') return
    try {
      const ops = await getQueuedOperations()
      const pending = ops.filter((op) => op.status === 'pending' || op.status === 'syncing').length
      const failed = ops.filter((op) => op.status === 'failed').length
      setPendingCount(pending)
      setFailedCount(failed)
    } catch (err) {
      console.warn('[useSync] Failed to read queue counts:', err)
    }
  }, [])

  const syncNow = useCallback(async (): Promise<SyncResult | null> => {
    if (typeof window === 'undefined') return null
    if (!navigator.onLine) {
      console.log('[useSync] Cannot sync while offline')
      return null
    }
    if (isSyncing) return null

    setIsSyncing(true)
    try {
      const result = await processSyncQueue()
      setLastSyncTime(new Date())
      setLastSyncResult(result)
      await refreshCounts()
      return result
    } catch (err) {
      console.error('[useSync] Sync failed:', err)
      await refreshCounts()
      return null
    } finally {
      setIsSyncing(false)
    }
  }, [isSyncing, refreshCounts])

  useEffect(() => {
    if (typeof window === 'undefined') return

    setIsOnline(navigator.onLine)
    refreshCounts()

    const handleOnline = () => {
      setIsOnline(true)
      // Auto-trigger sync on reconnection
      syncNow()
    }

    const handleOffline = () => {
      setIsOnline(false)
    }

    const handleQueueUpdated = () => {
      refreshCounts()
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    window.addEventListener('htwe:sync-queue-updated', handleQueueUpdated)

    // Periodic check every 20 seconds
    const interval = setInterval(() => {
      refreshCounts()
      if (navigator.onLine && pendingCount > 0 && !isSyncing) {
        syncNow()
      }
    }, 20000)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('htwe:sync-queue-updated', handleQueueUpdated)
      clearInterval(interval)
    }
  }, [pendingCount, isSyncing, syncNow, refreshCounts])

  return {
    isOnline,
    isSyncing,
    pendingCount,
    failedCount,
    lastSyncTime,
    lastSyncResult,
    syncNow,
    refreshCounts,
  }
}
