'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { getQueuedOperations, SYNC_CHANNEL_NAME } from './db'
import { setBackendState } from './backendState'
import { processSyncQueue, SyncResult } from './sync'
import { QueuedOperation } from '@/types/database'

export type ConnectivityState =
  | 'checking'
  | 'online'
  | 'offline'
  | 'network_unavailable'

export interface SyncStatus {
  isOnline: boolean
  isNetworkConnected: boolean
  connectivityState: ConnectivityState
  isSyncing: boolean
  pendingCount: number
  failedCount: number
  lastSyncTime: Date | null
  lastSyncResult: SyncResult | null
  syncNow: () => Promise<SyncResult | null>
  refreshCounts: () => Promise<void>
  checkHealthNow: () => Promise<void>
}

export function useSync(): SyncStatus {
  const [isNetworkConnected, setIsNetworkConnected] = useState<boolean>(true)
  const [connectivityState, setConnectivityState] = useState<ConnectivityState>('checking')
  const [isSyncing, setIsSyncing] = useState<boolean>(false)
  const [pendingCount, setPendingCount] = useState<number>(0)
  const [failedCount, setFailedCount] = useState<number>(0)
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null)
  const [lastSyncResult, setLastSyncResult] = useState<SyncResult | null>(null)

  const isCheckingRef = useRef<boolean>(false)
  const isSyncingRef = useRef<boolean>(false)
  const autoSyncCooldownUntilRef = useRef<number>(0)
  const requestIdRef = useRef<number>(0)
  const abortControllerRef = useRef<AbortController | null>(null)

  const isOnline = connectivityState === 'online'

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

  const checkHealthNow = useCallback(async () => {
    if (typeof window === 'undefined') return

    // 1. Check OS network connectivity
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsNetworkConnected(false)
      setBackendState('offline')
      setConnectivityState('network_unavailable')
      return
    }

    setIsNetworkConnected(true)

    // 2. Prevent overlapping concurrent requests
    if (isCheckingRef.current) return
    isCheckingRef.current = true

    // 3. Track request sequence to prevent stale out-of-order overrides
    const currentRequestId = ++requestIdRef.current

    try {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
      const controller = new AbortController()
      abortControllerRef.current = controller

      const timeoutId = setTimeout(() => controller.abort(), 2500)

      const res = await fetch('/api/health', {
        method: 'GET',
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
        signal: controller.signal,
      })

      clearTimeout(timeoutId)

      // Discard if a newer health request was initiated
      if (currentRequestId !== requestIdRef.current) return

      if (res.ok) {
        const json = await res.json().catch(() => null)
        if (json && json.status === 'healthy' && json.database?.connected === true) {
          setBackendState('online')
          setConnectivityState('online')
          return
        }
      }

      // Backend unavailable or degraded (HTTP 503 or db connected false)
      setBackendState('offline')
      setConnectivityState('offline')
    } catch {
      if (currentRequestId !== requestIdRef.current) return
      setBackendState('offline')
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsNetworkConnected(false)
        setConnectivityState('network_unavailable')
      } else {
        setConnectivityState('offline')
      }
    } finally {
      isCheckingRef.current = false
    }
  }, [])

  const syncNow = useCallback(async (): Promise<SyncResult | null> => {
    if (typeof window === 'undefined') return null
    if (!navigator.onLine || connectivityState !== 'online') {
      console.log('[useSync] Cannot sync while backend is unavailable')
      return null
    }
    if (isSyncingRef.current) return null

    isSyncingRef.current = true
    setIsSyncing(true)
    try {
      const result = await processSyncQueue()
      setLastSyncTime(new Date())
      setLastSyncResult(result)
      if (!result.lockAcquired || (result.totalProcessed === 0 && result.recoveredCount === 0)) {
        // Prevent tight auto-sync loops when another tab holds the lock or only active leases remain
        autoSyncCooldownUntilRef.current = Date.now() + 10000
      } else {
        autoSyncCooldownUntilRef.current = 0
      }
      await refreshCounts()
      return result
    } catch (err) {
      console.error('[useSync] Sync failed:', err)
      autoSyncCooldownUntilRef.current = Date.now() + 10000
      await refreshCounts()
      return null
    } finally {
      isSyncingRef.current = false
      setIsSyncing(false)
    }
  }, [connectivityState, refreshCounts])

  useEffect(() => {
    if (typeof window === 'undefined') return

    setIsNetworkConnected(navigator.onLine)
    refreshCounts()
    checkHealthNow()

    const handleOnline = () => {
      autoSyncCooldownUntilRef.current = 0
      setIsNetworkConnected(true)
      setConnectivityState('checking')
      checkHealthNow()
    }

    const handleOffline = () => {
      setIsNetworkConnected(false)
      setConnectivityState('network_unavailable')
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }

    const handleQueueUpdated = () => {
      autoSyncCooldownUntilRef.current = 0
      refreshCounts()
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    window.addEventListener('htwe:sync-queue-updated', handleQueueUpdated)

    let channel: BroadcastChannel | null = null
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(SYNC_CHANNEL_NAME)
        channel.onmessage = () => {
          autoSyncCooldownUntilRef.current = 0
          refreshCounts()
        }
      } catch {
        channel = null
      }
    }

    // Periodic health check and count refresh every 20 seconds
    const interval = setInterval(() => {
      refreshCounts()
      checkHealthNow()
    }, 20000)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('htwe:sync-queue-updated', handleQueueUpdated)
      if (channel) {
        channel.close()
      }
      clearInterval(interval)
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }
  }, [checkHealthNow, refreshCounts])

  // Trigger sync on transition to online when pending items exist (respecting cooldown)
  useEffect(() => {
    if (
      connectivityState === 'online' &&
      pendingCount > 0 &&
      !isSyncing &&
      Date.now() >= autoSyncCooldownUntilRef.current
    ) {
      syncNow()
    }
  }, [connectivityState, pendingCount, isSyncing, syncNow])

  return {
    isOnline,
    isNetworkConnected,
    connectivityState,
    isSyncing,
    pendingCount,
    failedCount,
    lastSyncTime,
    lastSyncResult,
    syncNow,
    refreshCounts,
    checkHealthNow,
  }
}
