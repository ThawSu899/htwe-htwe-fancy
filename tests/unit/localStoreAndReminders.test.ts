import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadLocalArray, saveLocalArray } from '@/lib/offline/localStore'
import { buildBurmeseMessage } from '@/lib/crm/messageTemplates'
import { resetBackendState, setBackendState } from '@/lib/offline/backendState'

function createMemoryLocalStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear() {
      store.clear()
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null
    },
    removeItem(key: string) {
      store.delete(key)
    },
    setItem(key: string, value: string) {
      store.set(key, String(value))
    },
  }
}

describe('SSR-safe localStore & offline DAL persistence', () => {
  beforeEach(() => {
    vi.resetModules()
    resetBackendState()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    resetBackendState()
  })

  it('returns fallback cleanly when window/localStorage is unavailable (SSR)', () => {
    expect(loadLocalArray('hh_test_key', ['fallback'])).toEqual(['fallback'])
    expect(() => saveLocalArray('hh_test_key', ['item'])).not.toThrow()
  })

  it('persists and reads JSON arrays and recovers from corrupt JSON', () => {
    const ls = createMemoryLocalStorage()
    vi.stubGlobal('window', { localStorage: ls })

    saveLocalArray('hh_test_list', [{ id: '1', name: 'ရတနာ' }])
    expect(loadLocalArray<{ id: string; name: string }>('hh_test_list')).toEqual([
      { id: '1', name: 'ရတနာ' },
    ])

    ls.setItem('hh_corrupt', '{not-json')
    expect(loadLocalArray('hh_corrupt', ['safe'])).toEqual(['safe'])

    ls.setItem('hh_non_array', JSON.stringify({ foo: 'bar' }))
    expect(loadLocalArray('hh_non_array', ['safe'])).toEqual(['safe'])
  })

  it('swallows localStorage quota write errors without crashing', () => {
    const throwingStorage = {
      ...createMemoryLocalStorage(),
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    }
    vi.stubGlobal('window', { localStorage: throwingStorage })
    expect(() => saveLocalArray('hh_quota', [1, 2, 3])).not.toThrow()
  })

  it('persists offline repairs and operations tasks across module reload', async () => {
    const ls = createMemoryLocalStorage()
    vi.stubGlobal('window', { localStorage: ls })
    setBackendState('offline', 60_000)

    const { repairsDal } = await import('@/lib/dal/repairs')
    const { operationsDal } = await import('@/lib/dal/operations')

    const createdRepair = await repairsDal.addRepair({
      item_id: 'item-1',
      cost: 5000,
      description: 'ကျောက်ပြန်တပ်',
      date: '2026-12-27',
    })
    const createdTask = await operationsDal.createDailyTask({
      date: '2026-12-27',
      title: 'ဆိုင်ဖွင့် စစ်ဆေးခြင်း',
      category: 'opening_checklist',
      priority: 'high',
      status: 'pending',
      actor: 'Staff Account',
    })

    // Simulate browser refresh by clearing module cache
    vi.resetModules()
    const { repairsDal: repairsAfterReload } = await import('@/lib/dal/repairs')
    const { operationsDal: opsAfterReload } = await import('@/lib/dal/operations')

    const repairs = await repairsAfterReload.getRepairs()
    const tasks = await opsAfterReload.getDailyTasks('2026-12-27')

    expect(repairs.some((r) => r.id === createdRepair.id)).toBe(true)
    expect(tasks.some((t) => t.id === createdTask.id)).toBe(true)
  })
})

describe('Dashboard CRM reminder templates', () => {
  it('generates Burmese overdue return notification with days overdue and item names', () => {
    const msg = buildBurmeseMessage('overdue_return_notification', {
      customerName: 'မမ',
      itemNames: 'ST-001',
      returnDate: '25/12/2026',
      daysOverdue: 2,
    })
    expect(msg).toContain('မမ')
    expect(msg).toContain('ST-001')
    expect(msg).toContain('25/12/2026')
    expect(msg).toContain('(2) ရက်')
  })

  it('generates Burmese upcoming return reminder cleanly', () => {
    const msg = buildBurmeseMessage('upcoming_return_reminder', {
      customerName: 'ဒေါ်အေး',
      itemNames: 'NK-101',
      returnDate: '27/12/2026',
    })
    expect(msg).toContain('ဒေါ်အေး')
    expect(msg).toContain('NK-101')
    expect(msg).toContain('27/12/2026')
  })
})
