import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BACKUP_APP_ID,
  LOCAL_BACKUP_STORAGE_MAP,
  parseAndValidateBackup,
  restoreLocalBackup,
} from '@/lib/offline/backup'

function createMemoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear() {
      map.clear()
    },
    getItem(k: string) {
      return map.has(k) ? map.get(k)! : null
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null
    },
    removeItem(k: string) {
      map.delete(k)
    },
    setItem(k: string, v: string) {
      map.set(k, String(v))
    },
  }
}

describe('Local JSON backup validation & restore', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('parses a valid backup payload cleanly', () => {
    const raw = JSON.stringify({
      app: BACKUP_APP_ID,
      exported_at: '2026-12-27T11:00:00.000Z',
      indexed_db: {
        items: [{ id: 'i1', code: 'ST-001' }],
        customers: [],
        rentals: [],
        sets: [],
        sync_queue: [],
      },
      local_storage: {
        repairs: [{ id: 'r1', cost: 5000 }],
      },
    })

    const parsed = parseAndValidateBackup(raw)
    expect(parsed.app).toBe(BACKUP_APP_ID)
    expect(parsed.indexed_db.items).toHaveLength(1)
    expect(parsed.local_storage.repairs).toHaveLength(1)
    expect(parsed.local_storage.operations_tasks).toEqual([])
  })

  it('rejects corrupt JSON, wrong app id, and malformed slice types', () => {
    expect(() => parseAndValidateBackup('{bad-json')).toThrow(/Invalid JSON/)
    expect(() =>
      parseAndValidateBackup(JSON.stringify({ app: 'other-app', indexed_db: {} }))
    ).toThrow(/Htwe Htwe/)
    expect(() =>
      parseAndValidateBackup(
        JSON.stringify({
          app: BACKUP_APP_ID,
          indexed_db: { items: 'not-array', customers: [], rentals: [], sets: [] },
        })
      )
    ).toThrow(/indexed_db\.items/)
    expect(() =>
      parseAndValidateBackup(
        JSON.stringify({
          app: BACKUP_APP_ID,
          indexed_db: { items: [], customers: [], rentals: [], sets: [] },
          local_storage: { repairs: { bad: true } },
        })
      )
    ).toThrow(/local_storage\.repairs/)
  })

  it('restores local_storage slices and returns accurate summary counts', async () => {
    const ls = createMemoryStorage()
    vi.stubGlobal('window', { localStorage: ls })

    const payload = parseAndValidateBackup(
      JSON.stringify({
        app: BACKUP_APP_ID,
        exported_at: '2026-12-27T11:00:00.000Z',
        indexed_db: {
          items: [{ id: 'i1' }, { id: 'i2' }],
          customers: [{ id: 'c1' }],
          rentals: [],
          sets: [],
        },
        local_storage: {
          repairs: [{ id: 'rep1' }],
          operations_tasks: [{ id: 't1' }, { id: 't2' }],
          marketing_campaigns: [{ id: 'm1' }],
        },
      })
    )

    const summary = await restoreLocalBackup(payload)
    expect(summary).toEqual({
      items: 2,
      customers: 1,
      rentals: 0,
      sets: 0,
      repairs: 1,
      operationsRecords: 2,
      marketingRecords: 1,
    })
    expect(JSON.parse(ls.getItem(LOCAL_BACKUP_STORAGE_MAP.repairs) || '[]')).toHaveLength(1)
    expect(
      JSON.parse(ls.getItem(LOCAL_BACKUP_STORAGE_MAP.operations_tasks) || '[]')
    ).toHaveLength(2)
    expect(
      JSON.parse(ls.getItem(LOCAL_BACKUP_STORAGE_MAP.marketing_campaigns) || '[]')
    ).toHaveLength(1)
  })
})
