'use client'

import React, { useCallback, useEffect, useState, useMemo } from 'react'
import Link from 'next/link'
import { format } from 'date-fns'
import { useApp } from '@/context/AppContext'
import { mm } from '@/lib/i18n/mm'
import { useSync } from '@/lib/offline/useSync'
import { operationsDal } from '@/lib/dal/operations'
import { rentalsDal } from '@/lib/dal/rentals'
import { itemsDal } from '@/lib/dal/items'
import { customersDal } from '@/lib/dal/customers'
import {
  DailyCashRegister,
  DailyCashAdjustment,
  JewelryMovement,
  DailyTask,
  RentalOperationalChecklist,
  Rental,
  Item,
  Customer,
  Payment,
  JewelryMovementType,
  TaskCategory,
  TaskPriority,
  TaskStatus,
} from '@/types/database'
import {
  calculateClosingCash,
  validateCashAdjustment,
  getDefaultHandoverChecklist,
  getDefaultReturnChecklist,
  generateDailyCashReportCsv,
  generateJewelryMovementsCsv,
  generateDailyTasksCsv,
  MOVEMENT_LABELS,
  TASK_CATEGORY_LABELS,
  TASK_PRIORITY_LABELS,
} from '@/lib/operations/operationsService'
import {
  ClipboardCheck,
  Coins,
  TrendingUp,
  TrendingDown,
  ArrowRightLeft,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Download,
  Filter,
  Search,
  Gem,
  PackageCheck,
  RefreshCw,
  Layers,
  ChevronRight,
  Eye,
  SlidersHorizontal,
} from 'lucide-react'
import { OperationsModals } from '@/components/operations/OperationsModals'
import {
  OperationsCashTab,
  OperationsChecklistsTab,
  OperationsMovementsTab,
  OperationsOverviewTab,
  OperationsReportsTab,
  OperationsTasksTab,
} from '@/components/operations/OperationsOperationalTabs'

type TabType = 'overview' | 'cash' | 'checklists' | 'movements' | 'tasks' | 'reports'

export default function OperationsPage() {
  const { formatCurrency, formatDate, formatNumber } = useApp()
  const { pendingCount } = useSync()

  const [activeTab, setActiveTab] = useState<TabType>('overview')
  const [isLoading, setIsLoading] = useState(true)

  // Core Data
  const [todayStr] = useState<string>(format(new Date(), 'yyyy-MM-dd'))
  const [register, setRegister] = useState<DailyCashRegister | null>(null)
  const [adjustments, setAdjustments] = useState<DailyCashAdjustment[]>([])
  const [closingHistory, setClosingHistory] = useState<DailyCashRegister[]>([])
  const [movements, setMovements] = useState<JewelryMovement[]>([])
  const [tasks, setTasks] = useState<DailyTask[]>([])
  const [rentals, setRentals] = useState<Rental[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [payments, setPayments] = useState<Payment[]>([])

  // Modals
  const [isAdjModalOpen, setIsAdjModalOpen] = useState(false)
  const [adjAmount, setAdjAmount] = useState<number>(0)
  const [adjType, setAdjType] = useState<'expense' | 'owner_injection' | 'bank_deposit' | 'correction' | 'other'>('expense')
  const [adjReason, setAdjReason] = useState('')
  const [adjError, setAdjError] = useState<string | null>(null)

  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false)
  const [actualCashInput, setActualCashInput] = useState<number>(0)
  const [closingNotes, setClosingNotes] = useState('')

  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false)
  const [taskTitle, setTaskTitle] = useState('')
  const [taskCategory, setTaskCategory] = useState<TaskCategory>('opening_checklist')
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium')
  const [taskDueTime, setTaskDueTime] = useState('10:00')

  const [isMoveModalOpen, setIsMoveModalOpen] = useState(false)
  const [moveItemId, setMoveItemId] = useState('')
  const [moveRentalId, setMoveRentalId] = useState('')
  const [moveType, setMoveType] = useState<JewelryMovementType>('taken_from_storage')
  const [moveLocation, setMoveLocation] = useState('ကောင်တာ')
  const [movePieces, setMovePieces] = useState(1)
  const [moveCondition, setMoveCondition] = useState('ကောင်းမွန်')
  const [moveNotes, setMoveNotes] = useState('')

  // Checklist inspection modal
  const [activeChecklistRental, setActiveChecklistRental] = useState<Rental | null>(null)
  const [checklistMode, setChecklistMode] = useState<'handover' | 'return'>('handover')
  const [tempChecklist, setTempChecklist] = useState<RentalOperationalChecklist | null>(null)

  // Filters
  const [movementFilterType, setMovementFilterType] = useState<string>('all')
  const [taskFilterCategory, setTaskFilterCategory] = useState<string>('all')

  // Load All Operations Data
  const loadData = useCallback(async () => {
    setIsLoading(true)
    try {
      const [
        regData,
        histData,
        moveData,
        taskData,
        rentalsData,
        itemsData,
        customersData,
      ] = await Promise.all([
        operationsDal.getOrCreateTodayCashRegister(100000, todayStr),
        operationsDal.getCashRegisterHistory(14),
        operationsDal.getJewelryMovements(undefined, 50),
        operationsDal.getDailyTasks(todayStr),
        rentalsDal.getRentals ? rentalsDal.getRentals() : [],
        itemsDal.getItems ? itemsDal.getItems() : [],
        customersDal.getCustomers ? customersDal.getCustomers() : [],
      ])

      const allPayments: Payment[] = (rentalsData || []).flatMap((r: Rental) => r.payments || [])

      // Calculate today's payments from actual payment records
      const todayPayments = allPayments.filter((p: Payment) => {
        const pDate = p.paid_at ? format(new Date(p.paid_at), 'yyyy-MM-dd') : ''
        return pDate === todayStr
      })

      let rentalsCash = 0
      let balancesCash = 0
      let damagesCash = 0
      let refundsCash = 0

      for (const p of todayPayments) {
        const amt = Number(p.amount || 0)
        if (p.type === 'advance') rentalsCash += amt
        else if (p.type === 'balance') balancesCash += amt
        else if (p.type === 'damage_fee' || p.type === 'damage_compensation') damagesCash += amt
      }

      // Recompute expected closing cash if not closed
      const currentOpening = Number(regData.opening_cash || 100000)
      const currentAdj = (regData.adjustments || []).reduce((acc: number, a: DailyCashAdjustment) => acc + Number(a.amount || 0), 0)
      const expectedCash = currentOpening + (rentalsCash + balancesCash + damagesCash) - refundsCash + currentAdj

      const updatedReg: DailyCashRegister = {
        ...regData,
        cash_received_rentals: rentalsCash,
        cash_received_balances: balancesCash,
        cash_received_damages: damagesCash,
        cash_refunds: refundsCash,
        cash_adjustments: currentAdj,
        expected_closing_cash: expectedCash,
        cash_difference: Number(regData.actual_closing_cash || expectedCash) - expectedCash,
      }

      setRegister(updatedReg)
      setAdjustments(regData.adjustments || [])
      setClosingHistory(histData || [])
      setMovements(moveData || [])
      setTasks(taskData || [])
      setRentals(rentalsData || [])
      setItems(itemsData || [])
      setCustomers(customersData || [])
      setPayments(todayPayments || [])
      setActualCashInput(updatedReg.actual_closing_cash || expectedCash)
    } catch (err) {
      console.error('Failed to load operations data:', err)
    } finally {
      setIsLoading(false)
    }
  }, [todayStr])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Items lookup map
  const itemsMap = useMemo(() => {
    const map: Record<string, { code: string; name: string }> = {}
    items.forEach((item) => {
      map[item.id] = { code: item.code, name: item.name }
    })
    return map
  }, [items])

  // Calculate High-Level Operations KPIs
  const kpis = useMemo(() => {
    const todayRentals = rentals.filter((r) => r.pickup_date === todayStr)
    const todayReturns = rentals.filter((r) => (r.actual_return_date === todayStr || r.return_date === todayStr) && r.status === 'returned')
    const pendingReturns = rentals.filter((r) => r.status === 'picked_up' && r.return_date >= todayStr)
    const overdueRentals = rentals.filter((r) => r.status === 'picked_up' && r.return_date < todayStr)
    const availableJewelry = items.filter((i) => i.status === 'available')
    const damagedJewelry = items.filter((i) => i.status === 'damaged')

    const totalCollectedCash = payments.reduce((acc, p) => acc + Number(p.amount || 0), 0)

    // Outstanding customer balances
    const outstandingBalances = rentals
      .filter((r) => r.status === 'picked_up' || r.status === 'returned')
      .reduce((acc, r) => {
        const total = Number(r.rental_fee || 0)
        const advance = Number(r.advance_paid || 0)
        const rem = total - advance
        return acc + (rem > 0 ? rem : 0)
      }, 0)

    return {
      todayRentalsCount: todayRentals.length,
      todayReturnsCount: todayReturns.length,
      todayPaymentsCount: payments.length,
      totalCollectedCash,
      pendingReturnsCount: pendingReturns.length,
      overdueRentalsCount: overdueRentals.length,
      availableJewelryCount: availableJewelry.length,
      damagedJewelryCount: damagedJewelry.length,
      outstandingBalances,
      pendingSyncCount: pendingCount || 0,
    }
  }, [rentals, items, payments, todayStr, pendingCount])

  // Active Rentals for Handover/Return Checklists
  const activeRentalsList = useMemo(() => {
    return rentals.filter((r) => r.status === 'picked_up' || r.status === 'booked' || r.pickup_date === todayStr)
  }, [rentals, todayStr])

  // Filtered movements
  const filteredMovements = useMemo(() => {
    if (movementFilterType === 'all') return movements
    return movements.filter((m) => m.movement_type === movementFilterType)
  }, [movements, movementFilterType])

  // Filtered tasks
  const filteredTasks = useMemo(() => {
    if (taskFilterCategory === 'all') return tasks
    return tasks.filter((t) => t.category === taskFilterCategory)
  }, [tasks, taskFilterCategory])

  // Handle Add Cash Adjustment
  const handleAddAdjustment = async () => {
    const val = validateCashAdjustment(adjAmount, adjReason)
    if (!val.valid) {
      setAdjError(val.error || 'အမှားရှိပါသည်')
      return
    }

    try {
      if (!register) return
      await operationsDal.recordCashAdjustment({
        register_id: register.id,
        date: todayStr,
        amount: adjAmount,
        type: adjType,
        reason: adjReason.trim(),
        recorded_by: 'Staff Account',
      })
      setIsAdjModalOpen(false)
      setAdjAmount(0)
      setAdjReason('')
      setAdjError(null)
      await loadData()
    } catch (err) {
      console.error('Failed to add adjustment:', err)
      setAdjError('ငွေညှိနှိုင်းမှု ထည့်သွင်းခြင်း မအောင်မြင်ပါ')
    }
  }

  // Handle Close Cash Register
  const handleCloseRegister = async () => {
    try {
      await operationsDal.closeDailyCashRegister(todayStr, actualCashInput, closingNotes)
      setIsCloseModalOpen(false)
      await loadData()
    } catch (err) {
      console.error('Failed to close register:', err)
    }
  }

  // Handle Add Daily Task
  const handleCreateTask = async () => {
    if (!taskTitle.trim()) return
    try {
      await operationsDal.createDailyTask({
        date: todayStr,
        title: taskTitle.trim(),
        category: taskCategory,
        priority: taskPriority,
        due_time: taskDueTime,
        status: 'pending',
        actor: 'Staff Account',
      })
      setIsTaskModalOpen(false)
      setTaskTitle('')
      await loadData()
    } catch (err) {
      console.error('Failed to create task:', err)
    }
  }

  // Handle Toggle Task Status
  const handleToggleTaskStatus = async (task: DailyTask) => {
    const newStatus: TaskStatus = task.status === 'completed' ? 'pending' : 'completed'
    const completedAt = newStatus === 'completed' ? new Date().toISOString() : null
    try {
      await operationsDal.updateDailyTask(task.id, {
        status: newStatus,
        completed_at: completedAt,
      })
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, status: newStatus, completed_at: completedAt } : t))
      )
    } catch (err) {
      console.error('Failed to toggle task:', err)
    }
  }

  // Handle Record Movement
  const handleRecordMovement = async () => {
    if (!moveItemId) return
    try {
      await operationsDal.recordJewelryMovement({
        item_id: moveItemId,
        rental_id: moveRentalId ? moveRentalId : null,
        movement_type: moveType,
        pieces_count: Number(movePieces || 1),
        location: moveLocation,
        condition_note: moveCondition,
        notes: moveNotes || null,
        actor: 'Staff Account',
      })
      setIsMoveModalOpen(false)
      setMoveItemId('')
      setMoveRentalId('')
      setMoveNotes('')
      await loadData()
    } catch (err) {
      console.error('Failed to record movement:', err)
    }
  }

  // Open Checklist Modal
  const handleOpenChecklist = async (rental: Rental, mode: 'handover' | 'return') => {
    setActiveChecklistRental(rental)
    setChecklistMode(mode)
    let chk = await operationsDal.getRentalChecklist(rental.id)
    if (!chk) {
      chk = {
        id: '',
        rental_id: rental.id,
        handover_condition_verified: false,
        handover_items_verified: false,
        handover_customer_confirmed: false,
        handover_return_date_agreed: false,
        return_pieces_verified: false,
        return_condition_verified: false,
        return_damage_recorded: false,
        return_completed: false,
        actor: 'Staff Account',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }
    }
    setTempChecklist(chk)
  }

  // Save Checklist
  const handleSaveChecklist = async () => {
    if (!tempChecklist || !activeChecklistRental) return
    try {
      await operationsDal.saveRentalChecklist({
        rental_id: activeChecklistRental.id,
        handover_condition_verified: tempChecklist.handover_condition_verified,
        handover_items_verified: tempChecklist.handover_items_verified,
        handover_customer_confirmed: tempChecklist.handover_customer_confirmed,
        handover_return_date_agreed: tempChecklist.handover_return_date_agreed,
        handover_notes: tempChecklist.handover_notes,
        handover_at: tempChecklist.handover_at || (tempChecklist.handover_items_verified ? new Date().toISOString() : null),
        return_pieces_verified: tempChecklist.return_pieces_verified,
        return_condition_verified: tempChecklist.return_condition_verified,
        return_damage_recorded: tempChecklist.return_damage_recorded,
        return_completed: tempChecklist.return_completed,
        return_notes: tempChecklist.return_notes,
        return_at: tempChecklist.return_at || (tempChecklist.return_completed ? new Date().toISOString() : null),
        actor: 'Staff Account',
      })
      setActiveChecklistRental(null)
      setTempChecklist(null)
      await loadData()
    } catch (err) {
      console.error('Failed to save checklist:', err)
    }
  }

  // CSV Export Triggers
  const downloadCsv = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', filename)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const exportCashCsv = () => {
    if (!register) return
    const csv = generateDailyCashReportCsv(register, adjustments)
    downloadCsv(csv, `HtweHtwe_DailyCash_${todayStr}.csv`)
  }

  const exportMovementsCsv = () => {
    const csv = generateJewelryMovementsCsv(movements, itemsMap)
    downloadCsv(csv, `HtweHtwe_Movements_${todayStr}.csv`)
  }

  const exportTasksCsv = () => {
    const csv = generateDailyTasksCsv(tasks)
    downloadCsv(csv, `HtweHtwe_DailyTasks_${todayStr}.csv`)
  }

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100 pb-28 pt-4 px-3 sm:px-6 max-w-7xl mx-auto">
      {/* Top Banner & Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-amber-900/40">
        <div>
          <div className="flex items-center space-x-2 text-amber-400 mb-1">
            <ClipboardCheck className="w-5 h-5 text-amber-400 stroke-[2.2]" />
            <span className="text-xs uppercase tracking-wider font-semibold">Staff Operations & Daily Management</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-myanmar text-white flex items-center gap-2">
            ဆိုင်လုပ်ငန်းဆောင်ရွက်မှုနှင့် နေ့စဉ်ငွေစာရင်း
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-sans">
              {todayStr}
            </span>
          </h1>
          <p className="text-xs text-stone-400 font-myanmar mt-1">
            နေ့စဉ်ငွေသားစာရင်း၊ အငှား/ပြန်အပ်စစ်ဆေးချက်၊ ရတနာလှုပ်ရှားမှုနှင့် လုပ်ငန်းတာဝန်များ စီမံခန့်ခွဲရာစင်တာ
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsAdjModalOpen(true)}
            className="flex items-center space-x-1.5 px-3 py-2 bg-amber-950/70 hover:bg-amber-900/80 text-amber-300 border border-amber-700/60 rounded-xl text-xs font-semibold font-myanmar transition active:scale-95"
          >
            <Coins className="w-3.5 h-3.5" />
            <span>+ ငွေညှိနှိုင်းမှု ထည့်မည်</span>
          </button>

          <button
            type="button"
            onClick={() => setIsTaskModalOpen(true)}
            className="flex items-center space-x-1.5 px-3 py-2 bg-stone-900 hover:bg-stone-850 text-stone-200 border border-stone-800 rounded-xl text-xs font-semibold font-myanmar transition active:scale-95"
          >
            <Plus className="w-3.5 h-3.5 text-amber-400" />
            <span>+ တာဝန်အသစ်</span>
          </button>

          <button
            type="button"
            onClick={() => setIsMoveModalOpen(true)}
            className="flex items-center space-x-1.5 px-3 py-2 bg-stone-900 hover:bg-stone-850 text-stone-200 border border-stone-800 rounded-xl text-xs font-semibold font-myanmar transition active:scale-95"
          >
            <ArrowRightLeft className="w-3.5 h-3.5 text-amber-400" />
            <span>+ ရတနာလှုပ်ရှားမှု</span>
          </button>

          <button
            type="button"
            onClick={exportCashCsv}
            title="ယနေ့ ငွေစာရင်း CSV ဒေါင်းလုဒ်"
            className="flex items-center space-x-1 px-3 py-2 bg-gradient-to-r from-amber-500 to-yellow-400 text-stone-950 rounded-xl text-xs font-bold font-myanmar shadow hover:from-amber-400 hover:to-yellow-300 transition active:scale-95"
          >
            <Download className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>CSV ဒေါင်းလုဒ်</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 my-6">
        {/* Today's Rentals */}
        <div className="p-3.5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
          <span className="text-[11px] text-stone-400 font-myanmar block mb-1">ယနေ့ အငှား (Today Rentals)</span>
          <div className="text-xl font-bold text-amber-300 font-sans">{formatNumber(kpis.todayRentalsCount)} ခု</div>
          <span className="text-[10px] text-amber-400/80 font-myanmar">အသစ်ငှားရမ်းမှုများ</span>
        </div>

        {/* Today's Returns */}
        <div className="p-3.5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
          <span className="text-[11px] text-stone-400 font-myanmar block mb-1">ယနေ့ ပြန်အပ် (Today Returns)</span>
          <div className="text-xl font-bold text-emerald-400 font-sans">{formatNumber(kpis.todayReturnsCount)} ခု</div>
          <span className="text-[10px] text-stone-500 font-myanmar">စစ်ဆေးလက်ခံပြီးစီး</span>
        </div>

        {/* Cash Collected Today */}
        <div className="p-3.5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
          <span className="text-[11px] text-stone-400 font-myanmar block mb-1">ယနေ့ ကောက်ခံရရှိငွေ (Cash)</span>
          <div className="text-xl font-bold text-amber-400 font-sans">{formatCurrency(kpis.totalCollectedCash)}</div>
          <span className="text-[10px] text-emerald-400 font-myanmar">ငွေလက်ခံဖြတ်ပိုင်း {formatNumber(kpis.todayPaymentsCount)} စောင်</span>
        </div>

        {/* Overdue Returns */}
        <div className="p-3.5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
          <span className="text-[11px] text-stone-400 font-myanmar block mb-1">ရက်လွန် အငှားများ (Overdue)</span>
          <div className={`text-xl font-bold font-sans ${kpis.overdueRentalsCount > 0 ? 'text-rose-400' : 'text-stone-300'}`}>
            {formatNumber(kpis.overdueRentalsCount)} မှု
          </div>
          <span className="text-[10px] text-rose-400/80 font-myanmar">ဆက်သွယ်သတိပေးရန်</span>
        </div>

        {/* Available Jewelry */}
        <div className="p-3.5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
          <span className="text-[11px] text-stone-400 font-myanmar block mb-1">အသင့်ရှိ ရတနာ (Available)</span>
          <div className="text-xl font-bold text-amber-300 font-sans">{formatNumber(kpis.availableJewelryCount)} ထည်</div>
          <span className="text-[10px] text-stone-500 font-myanmar">ပျက်စီး {formatNumber(kpis.damagedJewelryCount)} ထည်</span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center space-x-1 sm:space-x-2 border-b border-stone-800 pb-3 overflow-x-auto scrollbar-none">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`px-3 py-2 rounded-xl text-xs font-semibold font-myanmar whitespace-nowrap transition active:scale-95 ${
            activeTab === 'overview'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              : 'text-stone-400 hover:text-white hover:bg-stone-900'
          }`}
        >
          ခြုံငုံသုံးသပ်ချက် (Overview)
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('cash')}
          className={`px-3 py-2 rounded-xl text-xs font-semibold font-myanmar whitespace-nowrap transition active:scale-95 ${
            activeTab === 'cash'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              : 'text-stone-400 hover:text-white hover:bg-stone-900'
          }`}
        >
          ငွေသားစာရင်း အဖွင့်/အပိတ် (Daily Cash)
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('checklists')}
          className={`px-3 py-2 rounded-xl text-xs font-semibold font-myanmar whitespace-nowrap transition active:scale-95 ${
            activeTab === 'checklists'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              : 'text-stone-400 hover:text-white hover:bg-stone-900'
          }`}
        >
          စစ်ဆေးချက်များ (Checklists)
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('movements')}
          className={`px-3 py-2 rounded-xl text-xs font-semibold font-myanmar whitespace-nowrap transition active:scale-95 ${
            activeTab === 'movements'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              : 'text-stone-400 hover:text-white hover:bg-stone-900'
          }`}
        >
          ရတနာလှုပ်ရှားမှု (Movements)
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('tasks')}
          className={`px-3 py-2 rounded-xl text-xs font-semibold font-myanmar whitespace-nowrap transition active:scale-95 ${
            activeTab === 'tasks'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              : 'text-stone-400 hover:text-white hover:bg-stone-900'
          }`}
        >
          နေ့စဉ်တာဝန်များ (Daily Tasks)
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('reports')}
          className={`px-3 py-2 rounded-xl text-xs font-semibold font-myanmar whitespace-nowrap transition active:scale-95 ${
            activeTab === 'reports'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              : 'text-stone-400 hover:text-white hover:bg-stone-900'
          }`}
        >
          အစီရင်ခံစာနှင့် ဒေါင်းလုဒ် (Reports & CSV)
        </button>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="flex items-center justify-center py-20 text-amber-400 space-x-2">
          <RefreshCw className="w-5 h-5 animate-spin" />
          <span className="text-sm font-myanmar">အချက်အလက်များ ရယူနေပါသည်...</span>
        </div>
      )}

      {!isLoading && (
        <div className="mt-6">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <OperationsOverviewTab
              todayStr={todayStr}
              register={register}
              tasks={tasks}
              activeRentalsList={activeRentalsList}
              customers={customers}
              formatCurrency={formatCurrency}
              onOpenAdjModal={() => setIsAdjModalOpen(true)}
              onOpenCloseModal={() => setIsCloseModalOpen(true)}
              onOpenTaskModal={() => setIsTaskModalOpen(true)}
              onToggleTaskStatus={handleToggleTaskStatus}
              onOpenChecklist={handleOpenChecklist}
            />
          )}

          {/* TAB 2: CASH MANAGEMENT */}
          {activeTab === 'cash' && register && (
            <OperationsCashTab
              register={register}
              adjustments={adjustments}
              closingHistory={closingHistory}
              actualCashInput={actualCashInput}
              setActualCashInput={setActualCashInput}
              onCloseRegister={handleCloseRegister}
              onOpenAdjModal={() => setIsAdjModalOpen(true)}
              formatCurrency={formatCurrency}
            />
          )}

          {/* TAB 3: CHECKLISTS */}
          {activeTab === 'checklists' && (
            <OperationsChecklistsTab
              activeRentalsList={activeRentalsList}
              customers={customers}
              formatCurrency={formatCurrency}
              onOpenChecklist={handleOpenChecklist}
            />
          )}

          {/* TAB 4: MOVEMENTS */}
          {activeTab === 'movements' && (
            <OperationsMovementsTab
              movementFilterType={movementFilterType}
              setMovementFilterType={setMovementFilterType}
              filteredMovements={filteredMovements}
              itemsMap={itemsMap}
              onOpenMoveModal={() => setIsMoveModalOpen(true)}
              onExportMovementsCsv={exportMovementsCsv}
            />
          )}

          {/* TAB 5: DAILY TASKS */}
          {activeTab === 'tasks' && (
            <OperationsTasksTab
              taskFilterCategory={taskFilterCategory}
              setTaskFilterCategory={setTaskFilterCategory}
              filteredTasks={filteredTasks}
              onToggleTaskStatus={handleToggleTaskStatus}
              onOpenTaskModal={() => setIsTaskModalOpen(true)}
              onExportTasksCsv={exportTasksCsv}
            />
          )}

          {/* TAB 6: REPORTS & EXPORT */}
          {activeTab === 'reports' && (
            <OperationsReportsTab
              onExportCashCsv={exportCashCsv}
              onExportMovementsCsv={exportMovementsCsv}
              onExportTasksCsv={exportTasksCsv}
            />
          )}
        </div>
      )}

      <OperationsModals
        formatCurrency={formatCurrency}
        register={register}
        items={items}
        isAdjModalOpen={isAdjModalOpen}
        setIsAdjModalOpen={setIsAdjModalOpen}
        adjAmount={adjAmount}
        setAdjAmount={setAdjAmount}
        adjType={adjType}
        setAdjType={setAdjType}
        adjReason={adjReason}
        setAdjReason={setAdjReason}
        adjError={adjError}
        onAddAdjustment={handleAddAdjustment}
        isCloseModalOpen={isCloseModalOpen}
        setIsCloseModalOpen={setIsCloseModalOpen}
        actualCashInput={actualCashInput}
        setActualCashInput={setActualCashInput}
        closingNotes={closingNotes}
        setClosingNotes={setClosingNotes}
        onCloseRegister={handleCloseRegister}
        isTaskModalOpen={isTaskModalOpen}
        setIsTaskModalOpen={setIsTaskModalOpen}
        taskTitle={taskTitle}
        setTaskTitle={setTaskTitle}
        taskCategory={taskCategory}
        setTaskCategory={setTaskCategory}
        taskPriority={taskPriority}
        setTaskPriority={setTaskPriority}
        taskDueTime={taskDueTime}
        setTaskDueTime={setTaskDueTime}
        onCreateTask={handleCreateTask}
        isMoveModalOpen={isMoveModalOpen}
        setIsMoveModalOpen={setIsMoveModalOpen}
        moveItemId={moveItemId}
        setMoveItemId={setMoveItemId}
        moveType={moveType}
        setMoveType={setMoveType}
        moveLocation={moveLocation}
        setMoveLocation={setMoveLocation}
        moveCondition={moveCondition}
        setMoveCondition={setMoveCondition}
        moveNotes={moveNotes}
        setMoveNotes={setMoveNotes}
        onRecordMovement={handleRecordMovement}
        tempChecklist={tempChecklist}
        setTempChecklist={setTempChecklist}
        activeChecklistRental={activeChecklistRental}
        checklistMode={checklistMode}
        onSaveChecklist={handleSaveChecklist}
      />
    </div>
  )
}
