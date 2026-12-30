import { describe, it, expect } from 'vitest'
import {
  calculateClosingCash,
  validateCashAdjustment,
  getDefaultHandoverChecklist,
  getDefaultReturnChecklist,
  isChecklistAllDone,
  generateDailyCashReportCsv,
  generateJewelryMovementsCsv,
  generateDailyTasksCsv,
  MOVEMENT_LABELS,
  TASK_CATEGORY_LABELS,
  TASK_PRIORITY_LABELS,
} from '@/lib/operations/operationsService'
import { DailyCashRegister, DailyCashAdjustment, JewelryMovement, DailyTask } from '@/types/database'

describe('Phase 12: Operations Service & Business Logic', () => {
  describe('Cash Register Calculations', () => {
    it('accurately calculates expected closing cash and difference when balanced', () => {
      const result = calculateClosingCash({
        openingCash: 100000,
        cashReceivedRentals: 50000,
        cashReceivedBalances: 30000,
        cashReceivedDamages: 10000,
        cashRefunds: 0,
        cashAdjustments: -5000,
        actualClosingCash: 185000,
      })

      expect(result.openingCash).toBe(100000)
      expect(result.totalCashReceived).toBe(90000)
      expect(result.netAdjustments).toBe(-5000)
      expect(result.expectedClosingCash).toBe(185000)
      expect(result.actualClosingCash).toBe(185000)
      expect(result.cashDifference).toBe(0)
      expect(result.isBalanced).toBe(true)
    })

    it('correctly detects cash shortage when actual cash is less than expected', () => {
      const result = calculateClosingCash({
        openingCash: 100000,
        cashReceivedRentals: 40000,
        cashReceivedBalances: 0,
        cashReceivedDamages: 0,
        cashRefunds: 10000,
        cashAdjustments: 0,
        actualClosingCash: 125000,
      })

      expect(result.expectedClosingCash).toBe(130000)
      expect(result.actualClosingCash).toBe(125000)
      expect(result.cashDifference).toBe(-5000)
      expect(result.isBalanced).toBe(false)
    })

    it('correctly detects cash overage when actual cash is greater than expected', () => {
      const result = calculateClosingCash({
        openingCash: 50000,
        cashReceivedRentals: 20000,
        cashReceivedBalances: 10000,
        cashReceivedDamages: 0,
        cashRefunds: 0,
        cashAdjustments: 2000,
        actualClosingCash: 85000,
      })

      expect(result.expectedClosingCash).toBe(82000)
      expect(result.actualClosingCash).toBe(85000)
      expect(result.cashDifference).toBe(3000)
      expect(result.isBalanced).toBe(false)
    })
  })

  describe('Cash Adjustment Validation', () => {
    it('validates adjustments with valid amounts and reasons', () => {
      const res = validateCashAdjustment(-5000, 'ဝယ်ယူစရိတ် (Shop cleaning expense)')
      expect(res.valid).toBe(true)
      expect(res.error).toBeUndefined()
    })

    it('rejects adjustments with zero amount', () => {
      const res = validateCashAdjustment(0, 'Some reason')
      expect(res.valid).toBe(false)
      expect(res.error).toContain('သုညမဖြစ်ရ')
    })

    it('rejects adjustments with empty or whitespace-only reason', () => {
      const res1 = validateCashAdjustment(5000, '')
      expect(res1.valid).toBe(false)
      expect(res1.error).toContain('မဖြစ်မနေ ထည့်သွင်းရပါမည်')

      const res2 = validateCashAdjustment(-2000, '   ')
      expect(res2.valid).toBe(false)
      expect(res2.error).toContain('မဖြစ်မနေ ထည့်သွင်းရပါမည်')
    })
  })

  describe('Rental Operations Checklists', () => {
    it('generates standard handover checklist items initialized to false', () => {
      const handover = getDefaultHandoverChecklist()
      expect(handover.length).toBe(4)
      expect(handover.every((item) => item.completed === false)).toBe(true)
      expect(handover.some((item) => item.key === 'handover_items_verified')).toBe(true)
      expect(handover.some((item) => item.key === 'handover_customer_confirmed')).toBe(true)
    })

    it('generates standard return inspection checklist items initialized to false', () => {
      const returnCheck = getDefaultReturnChecklist()
      expect(returnCheck.length).toBe(4)
      expect(returnCheck.every((item) => item.completed === false)).toBe(true)
      expect(returnCheck.some((item) => item.key === 'return_pieces_verified')).toBe(true)
      expect(returnCheck.some((item) => item.key === 'return_condition_verified')).toBe(true)
    })

    it('correctly identifies when all checklist items are completed', () => {
      const items = [
        { key: 'item1', completed: true },
        { key: 'item2', completed: true },
        { key: 'item3', completed: true },
      ]
      expect(isChecklistAllDone(items)).toBe(true)

      items[1].completed = false
      expect(isChecklistAllDone(items)).toBe(false)
    })
  })

  describe('Movements & Task Labels', () => {
    it('has full Burmese labels for all jewelry movement types', () => {
      expect(MOVEMENT_LABELS.taken_from_storage.my).toContain('သိုလှောင်ခန်း')
      expect(MOVEMENT_LABELS.prepared_for_rental.my).toContain('ပြင်ဆင်')
      expect(MOVEMENT_LABELS.handed_to_customer.my).toContain('လွှဲပြောင်း')
      expect(MOVEMENT_LABELS.returned_to_shop.my).toContain('ပြန်လည်အပ်နှံ')
      expect(MOVEMENT_LABELS.sent_for_cleaning.my).toContain('သန့်စင်')
      expect(MOVEMENT_LABELS.sent_for_repair.my).toContain('ပြင်ဆင်')
      expect(MOVEMENT_LABELS.returned_to_storage.my).toContain('သိုလှောင်ခန်းသို့')
    })

    it('has valid categories and priority styles for tasks', () => {
      expect(TASK_CATEGORY_LABELS.opening_checklist.my).toContain('ဆိုင်ဖွင့်ချိန်')
      expect(TASK_CATEGORY_LABELS.closing_checklist.my).toContain('ဆိုင်ပိတ်ချိန်')
      expect(TASK_PRIORITY_LABELS.high.my).toContain('အရေးကြီး')
    })
  })

  describe('CSV Exports with UTF-8 BOM', () => {
    const mockRegister: DailyCashRegister = {
      id: 'reg-001',
      date: '2026-11-26',
      opening_cash: 100000,
      cash_received_rentals: 50000,
      cash_received_balances: 20000,
      cash_received_damages: 5000,
      cash_refunds: 0,
      cash_adjustments: -3000,
      expected_closing_cash: 172000,
      actual_closing_cash: 172000,
      cash_difference: 0,
      status: 'closed',
      notes: 'Balanced end of day',
      closed_at: '2026-11-26T18:00:00Z',
      created_at: '2026-11-26T09:00:00Z',
      updated_at: '2026-11-26T18:00:00Z',
    }

    const mockAdjustments: DailyCashAdjustment[] = [
      {
        id: 'adj-001',
        register_id: 'reg-001',
        date: '2026-11-26',
        amount: -3000,
        type: 'expense',
        reason: 'ဆိုင်သန့်ရှင်းရေး အသုံးစရိတ်',
        recorded_by: 'Staff Account',
        created_at: '2026-11-26T14:00:00Z',
      },
    ]

    it('exports daily cash report with BOM (\\uFEFF) and accurate numbers', () => {
      const csv = generateDailyCashReportCsv(mockRegister, mockAdjustments)
      expect(csv.startsWith('\uFEFF')).toBe(true)
      expect(csv).toContain('Opening Cash Balance,100000')
      expect(csv).toContain('Expected Closing Cash,172000')
      expect(csv).toContain('Actual Closing Cash,172000')
      expect(csv).toContain('ဆိုင်သန့်ရှင်းရေး အသုံးစရိတ်')
      expect(csv).toContain('Staff Account')
    })

    it('exports jewelry movements CSV with BOM (\\uFEFF) and item names', () => {
      const mockMovements: JewelryMovement[] = [
        {
          id: 'mov-001',
          item_id: 'item-101',
          rental_id: 'rent-201',
          movement_type: 'handed_to_customer',
          pieces_count: 1,
          condition_note: 'Perfect condition',
          location: 'ကောင်တာ',
          actor: 'Staff Account',
          notes: 'Customer picked up for wedding',
          timestamp: '2026-11-26T11:00:00Z',
        },
      ]
      const itemsMap = {
        'item-101': { code: 'JW-001', name: 'ရွှေဆွဲကြိုး (Gold Necklace)' },
      }

      const csv = generateJewelryMovementsCsv(mockMovements, itemsMap)
      expect(csv.startsWith('\uFEFF')).toBe(true)
      expect(csv).toContain('JW-001')
      expect(csv).toContain('ရွှေဆွဲကြိုး (Gold Necklace)')
      expect(csv).toContain('လွှဲပြောင်းပေးအပ်ခြင်း')
      expect(csv).toContain('Staff Account')
    })

    it('exports daily tasks CSV with BOM (\\uFEFF) and task status', () => {
      const mockTasks: DailyTask[] = [
        {
          id: 'task-001',
          date: '2026-11-26',
          title: 'မနက်ခင်း ကောင်တာငွေစာရင်း အဖွင့်စစ်ဆေးခြင်း',
          description: null,
          category: 'opening_checklist',
          priority: 'high',
          due_time: '09:00',
          status: 'completed',
          completed_at: '2026-11-26T09:15:00Z',
          actor: 'Staff Account',
          created_at: '2026-11-26T08:30:00Z',
        },
      ]

      const csv = generateDailyTasksCsv(mockTasks)
      expect(csv.startsWith('\uFEFF')).toBe(true)
      expect(csv).toContain('မနက်ခင်း ကောင်တာငွေစာရင်း အဖွင့်စစ်ဆေးခြင်း')
      expect(csv).toContain('completed')
      expect(csv).toContain('Staff Account')
    })

    it('neutralizes formula-injection prefixes via shared escapeCsvCell', () => {
      const csv = generateDailyTasksCsv([
        {
          id: 'task-formula',
          date: '2026-11-26',
          title: '=SUM(A1:A5)',
          description: null,
          category: 'opening_checklist',
          priority: 'high',
          due_time: '09:00',
          status: 'pending',
          completed_at: null,
          actor: '+Staff',
          created_at: '2026-11-26T08:30:00Z',
        },
      ])
      expect(csv).toContain('"\'=SUM(A1:A5)"')
      expect(csv).toContain('"\'+Staff"')
    })
  })
})
