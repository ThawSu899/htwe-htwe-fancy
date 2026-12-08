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
  Clock,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Download,
  Filter,
  Search,
  Gem,
  PackageCheck,
  ShieldCheck,
  RefreshCw,
  X,
  FileSpreadsheet,
  Layers,
  ChevronRight,
  Eye,
  Check,
  SlidersHorizontal,
} from 'lucide-react'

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
            onClick={() => setIsAdjModalOpen(true)}
            className="flex items-center space-x-1.5 px-3 py-2 bg-amber-950/70 hover:bg-amber-900/80 text-amber-300 border border-amber-700/60 rounded-xl text-xs font-semibold font-myanmar transition active:scale-95"
          >
            <Coins className="w-3.5 h-3.5" />
            <span>+ ငွေညှိနှိုင်းမှု ထည့်မည်</span>
          </button>

          <button
            onClick={() => setIsTaskModalOpen(true)}
            className="flex items-center space-x-1.5 px-3 py-2 bg-stone-900 hover:bg-stone-850 text-stone-200 border border-stone-800 rounded-xl text-xs font-semibold font-myanmar transition active:scale-95"
          >
            <Plus className="w-3.5 h-3.5 text-amber-400" />
            <span>+ တာဝန်အသစ်</span>
          </button>

          <button
            onClick={() => setIsMoveModalOpen(true)}
            className="flex items-center space-x-1.5 px-3 py-2 bg-stone-900 hover:bg-stone-850 text-stone-200 border border-stone-800 rounded-xl text-xs font-semibold font-myanmar transition active:scale-95"
          >
            <ArrowRightLeft className="w-3.5 h-3.5 text-amber-400" />
            <span>+ ရတနာလှုပ်ရှားမှု</span>
          </button>

          <button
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
            <div className="space-y-6">
              {/* Daily Cash Status Card */}
              {register && (
                <div className="p-5 rounded-2xl bg-gradient-to-b from-stone-900 to-stone-950 border border-amber-900/40">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-800">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300">
                        <Coins className="w-5 h-5 stroke-[2.2]" />
                      </div>
                      <div>
                        <h2 className="text-base font-bold font-myanmar text-white">
                          ယနေ့ ငွေသားကောင်တာ စာရင်း ({todayStr})
                        </h2>
                        <span className={`text-[11px] font-sans font-semibold uppercase px-2 py-0.5 rounded ${
                          register.status === 'closed'
                            ? 'bg-emerald-950 text-emerald-400 border border-emerald-700/50'
                            : 'bg-amber-950 text-amber-400 border border-amber-700/50'
                        }`}>
                          {register.status === 'closed' ? 'Closed (စာရင်းပိတ်ပြီး)' : 'Open (စာရင်းဖွင့်လှစ်ထား)'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setIsAdjModalOpen(true)}
                        className="px-3 py-1.5 bg-stone-850 hover:bg-stone-800 text-stone-200 border border-stone-700/80 rounded-xl text-xs font-myanmar transition"
                      >
                        + ငွေညှိနှိုင်းမှု
                      </button>
                      <button
                        onClick={() => setIsCloseModalOpen(true)}
                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-stone-950 rounded-xl text-xs font-bold font-myanmar transition shadow"
                      >
                        {register.status === 'closed' ? 'စာရင်းပြန်လည်ချိန်ကိုက်မည်' : 'စာရင်းပိတ်သိမ်းမည်'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-4">
                    <div>
                      <span className="text-[10px] text-stone-400 font-myanmar block">အဖွင့်ငွေ (Opening)</span>
                      <span className="text-sm font-bold text-stone-200 font-sans">{formatCurrency(register.opening_cash)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-stone-400 font-myanmar block">အငှားရငွေ (Advances)</span>
                      <span className="text-sm font-bold text-emerald-400 font-sans">+{formatCurrency(register.cash_received_rentals)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-stone-400 font-myanmar block">ကျန်ငွေပေးသွင်း (Balances)</span>
                      <span className="text-sm font-bold text-emerald-400 font-sans">+{formatCurrency(register.cash_received_balances)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-stone-400 font-myanmar block">ဒဏ်ကြေးရငွေ (Damages)</span>
                      <span className="text-sm font-bold text-emerald-400 font-sans">+{formatCurrency(register.cash_received_damages)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-stone-400 font-myanmar block">ညှိနှိုင်းငွေ (Net Adjustments)</span>
                      <span className={`text-sm font-bold font-sans ${register.cash_adjustments >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {register.cash_adjustments >= 0 ? '+' : ''}{formatCurrency(register.cash_adjustments)}
                      </span>
                    </div>
                    <div className="bg-stone-850/60 p-2 rounded-xl border border-amber-900/40">
                      <span className="text-[10px] text-amber-300 font-myanmar block font-semibold">မျှော်မှန်းလက်ကျန် (Expected)</span>
                      <span className="text-sm font-bold text-amber-300 font-sans">{formatCurrency(register.expected_closing_cash)}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Priority Tasks & Fast Checklist Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Daily Tasks Quick Widget */}
                <div className="p-5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
                  <div className="flex items-center justify-between pb-3 border-b border-stone-800">
                    <h3 className="text-sm font-bold font-myanmar text-amber-300 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-amber-400" />
                      ယနေ့ အရေးကြီးတာဝန်များ ({tasks.length})
                    </h3>
                    <button
                      onClick={() => setIsTaskModalOpen(true)}
                      className="text-xs text-amber-400 hover:text-amber-300 font-myanmar"
                    >
                      + အသစ်ထည့်ရန်
                    </button>
                  </div>

                  <div className="space-y-2 mt-3">
                    {tasks.length === 0 ? (
                      <p className="text-xs text-stone-500 font-myanmar py-4 text-center">ယနေ့အတွက် တာဝန်များ မရှိသေးပါ</p>
                    ) : (
                      tasks.slice(0, 5).map((t) => (
                        <div
                          key={t.id}
                          onClick={() => handleToggleTaskStatus(t)}
                          className="flex items-center justify-between p-2.5 rounded-xl bg-stone-850/50 hover:bg-stone-800 border border-stone-800 cursor-pointer transition"
                        >
                          <div className="flex items-center space-x-2.5">
                            <div
                              className={`w-4 h-4 rounded-md border flex items-center justify-center transition ${
                                t.status === 'completed'
                                  ? 'bg-amber-500 border-amber-400 text-stone-950'
                                  : 'border-stone-600'
                              }`}
                            >
                              {t.status === 'completed' && <Check className="w-3 h-3 stroke-[3]" />}
                            </div>
                            <div>
                              <span
                                className={`text-xs font-myanmar ${
                                  t.status === 'completed' ? 'line-through text-stone-500' : 'text-stone-200'
                                }`}
                              >
                                {t.title}
                              </span>
                              <div className="flex items-center space-x-2 text-[10px] text-stone-500 font-myanmar mt-0.5">
                                <span>{TASK_CATEGORY_LABELS[t.category]?.my}</span>
                                {t.due_time && <span>• အချိန်: {t.due_time}</span>}
                              </div>
                            </div>
                          </div>
                          <span className={`text-[10px] px-2 py-0.5 rounded border ${TASK_PRIORITY_LABELS[t.priority]?.color}`}>
                            {t.priority}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Handover & Return Quick Actions */}
                <div className="p-5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
                  <div className="flex items-center justify-between pb-3 border-b border-stone-800">
                    <h3 className="text-sm font-bold font-myanmar text-amber-300 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-amber-400" />
                      လွှဲပြောင်းနှင့် ပြန်အပ်စစ်ဆေးရန် ({activeRentalsList.length})
                    </h3>
                    <span className="text-xs text-stone-400 font-myanmar">အငှားမှတ်တမ်းများ</span>
                  </div>

                  <div className="space-y-2 mt-3">
                    {activeRentalsList.length === 0 ? (
                      <p className="text-xs text-stone-500 font-myanmar py-4 text-center">လက်ရှိ အငှားမှတ်တမ်း မရှိပါ</p>
                    ) : (
                      activeRentalsList.slice(0, 5).map((rental) => {
                        const cust = customers.find((c) => c.id === rental.customer_id)
                        return (
                          <div
                            key={rental.id}
                            className="flex items-center justify-between p-2.5 rounded-xl bg-stone-850/50 border border-stone-800"
                          >
                            <div>
                              <span className="text-xs font-semibold text-stone-200 font-myanmar block">
                                {cust ? cust.name : 'Customer'} ({rental.id.slice(0, 8)})
                              </span>
                              <span className="text-[10px] text-stone-400 font-myanmar">
                                {rental.pickup_date} မှ {rental.return_date} အထိ
                              </span>
                            </div>

                            <div className="flex items-center space-x-1.5">
                              <button
                                onClick={() => handleOpenChecklist(rental, 'handover')}
                                className="px-2 py-1 rounded bg-amber-950/60 hover:bg-amber-900 border border-amber-700/60 text-amber-300 text-[10px] font-myanmar font-semibold"
                              >
                                လွှဲပြောင်း
                              </button>
                              <button
                                onClick={() => handleOpenChecklist(rental, 'return')}
                                className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 text-[10px] font-myanmar font-semibold"
                              >
                                ပြန်အပ်
                              </button>
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CASH MANAGEMENT */}
          {activeTab === 'cash' && register && (
            <div className="space-y-6">
              {/* Cash Register Detailed Breakdown */}
              <div className="p-6 rounded-2xl bg-stone-900/90 border border-amber-900/40">
                <h3 className="text-base font-bold font-myanmar text-amber-300 mb-4 flex items-center gap-2">
                  <Coins className="w-5 h-5 text-amber-400" />
                  နေ့စဉ် ငွေသားစာရင်း တွက်ချက်မှု (Formula & Breakdown)
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Left Column: Line Items */}
                  <div className="space-y-3 bg-stone-950/70 p-4 rounded-xl border border-stone-800">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-stone-400 font-myanmar">ကောင်တာ အဖွင့်ငွေသား (Opening Cash):</span>
                      <span className="font-bold text-stone-200 font-sans">{formatCurrency(register.opening_cash)}</span>
                    </div>

                    <div className="flex justify-between items-center text-xs">
                      <span className="text-emerald-400 font-myanmar">+ အငှားစပေါ်/ကြိုတင်ငွေ (Advances):</span>
                      <span className="font-bold text-emerald-400 font-sans">+{formatCurrency(register.cash_received_rentals)}</span>
                    </div>

                    <div className="flex justify-between items-center text-xs">
                      <span className="text-emerald-400 font-myanmar">+ ကျန်ငွေကောက်ခံရငွေ (Balances):</span>
                      <span className="font-bold text-emerald-400 font-sans">+{formatCurrency(register.cash_received_balances)}</span>
                    </div>

                    <div className="flex justify-between items-center text-xs">
                      <span className="text-emerald-400 font-myanmar">+ ပျက်စီးဒဏ်ကြေးရငွေ (Damages):</span>
                      <span className="font-bold text-emerald-400 font-sans">+{formatCurrency(register.cash_received_damages)}</span>
                    </div>

                    <div className="flex justify-between items-center text-xs">
                      <span className="text-rose-400 font-myanmar">- ပြန်အမ်းငွေ (Refunds):</span>
                      <span className="font-bold text-rose-400 font-sans">-{formatCurrency(register.cash_refunds)}</span>
                    </div>

                    <div className="flex justify-between items-center text-xs">
                      <span className="text-amber-400 font-myanmar">± နေ့စဉ်ငွေညှိနှိုင်းမှုများ (Net Adjustments):</span>
                      <span className="font-bold font-sans">
                        {register.cash_adjustments >= 0 ? '+' : ''}{formatCurrency(register.cash_adjustments)}
                      </span>
                    </div>

                    <div className="pt-3 border-t border-stone-800 flex justify-between items-center text-sm font-bold">
                      <span className="text-amber-300 font-myanmar">မျှော်မှန်းစာရင်းပိတ်ငွေ (Expected Closing Cash):</span>
                      <span className="text-amber-300 font-sans">{formatCurrency(register.expected_closing_cash)}</span>
                    </div>
                  </div>

                  {/* Right Column: Actual vs Difference */}
                  <div className="space-y-4 bg-stone-950/70 p-4 rounded-xl border border-stone-800 flex flex-col justify-between">
                    <div>
                      <span className="text-xs text-stone-400 font-myanmar block mb-1">
                        လက်တွေ့ကောင်တာရှိငွေ (Actual Closing Cash Input):
                      </span>
                      <div className="flex items-center space-x-2">
                        <input
                          type="number"
                          value={actualCashInput}
                          onChange={(e) => setActualCashInput(Number(e.target.value) || 0)}
                          className="w-full bg-stone-900 border border-amber-800/60 rounded-xl px-3 py-2 text-white font-sans font-bold text-lg focus:outline-none focus:border-amber-400"
                        />
                        <span className="text-xs font-semibold text-amber-400">MMK</span>
                      </div>
                    </div>

                    {/* Difference Card */}
                    <div className={`p-4 rounded-xl border ${
                      actualCashInput - register.expected_closing_cash === 0
                        ? 'bg-emerald-950/30 border-emerald-800/50 text-emerald-400'
                        : actualCashInput - register.expected_closing_cash < 0
                        ? 'bg-rose-950/30 border-rose-800/50 text-rose-400'
                        : 'bg-amber-950/30 border-amber-800/50 text-amber-300'
                    }`}>
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-myanmar font-semibold">
                          {actualCashInput - register.expected_closing_cash === 0
                            ? 'စာရင်း ကိုက်ညီပါသည် (Balanced)'
                            : actualCashInput - register.expected_closing_cash < 0
                            ? 'ငွေလိုငွေ ဖြစ်ပေါ်နေပါသည် (Shortage)'
                            : 'ပိုငွေ ဖြစ်ပေါ်နေပါသည် (Overage)'}
                        </span>
                        <span className="text-base font-bold font-sans">
                          {actualCashInput - register.expected_closing_cash >= 0 ? '+' : ''}
                          {formatCurrency(actualCashInput - register.expected_closing_cash)}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={handleCloseRegister}
                      className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-stone-950 font-bold font-myanmar text-sm shadow hover:from-amber-400 hover:to-yellow-300 transition active:scale-95"
                    >
                      ယနေ့ ငွေသားစာရင်း အတည်ပြု ပိတ်သိမ်းမည်
                    </button>
                  </div>
                </div>
              </div>

              {/* Adjustments Log */}
              <div className="p-5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
                <div className="flex items-center justify-between pb-3 border-b border-stone-800">
                  <h3 className="text-sm font-bold font-myanmar text-amber-300">
                    ယနေ့ ငွေညှိနှိုင်းမှု မှတ်တမ်းများ ({adjustments.length})
                  </h3>
                  <button
                    onClick={() => setIsAdjModalOpen(true)}
                    className="text-xs text-amber-400 hover:text-amber-300 font-myanmar"
                  >
                    + အသစ်ထည့်ရန်
                  </button>
                </div>

                <div className="divide-y divide-stone-800 mt-2">
                  {adjustments.length === 0 ? (
                    <p className="text-xs text-stone-500 font-myanmar py-4 text-center">
                      ယနေ့အတွက် အသုံးစရိတ် သို့မဟုတ် ငွေညှိနှိုင်းမှု မရှိသေးပါ
                    </p>
                  ) : (
                    adjustments.map((adj) => (
                      <div key={adj.id} className="py-2.5 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-myanmar font-semibold text-stone-200 block">{adj.reason}</span>
                          <span className="text-[10px] text-stone-500 font-sans">
                            {format(new Date(adj.created_at), 'hh:mm a')} • {adj.type} • {adj.recorded_by}
                          </span>
                        </div>
                        <span className={`font-bold font-sans ${adj.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {adj.amount >= 0 ? '+' : ''}{formatCurrency(adj.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Past Closing History */}
              <div className="p-5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
                <h3 className="text-sm font-bold font-myanmar text-amber-300 mb-3">
                  ပြီးခဲ့သည့် နေ့စဉ်စာရင်းပိတ် သမိုင်းမှတ်တမ်းများ (History)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-stone-800 text-stone-400 font-myanmar">
                        <th className="py-2 px-3">ရက်စွဲ</th>
                        <th className="py-2 px-3">အဖွင့်ငွေ</th>
                        <th className="py-2 px-3">ကောက်ခံရငွေ</th>
                        <th className="py-2 px-3">မျှော်မှန်းငွေ</th>
                        <th className="py-2 px-3">လက်တွေ့ပိတ်ငွေ</th>
                        <th className="py-2 px-3">ကွာခြားငွေ</th>
                        <th className="py-2 px-3">အခြေအနေ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-800">
                      {closingHistory.map((h) => (
                        <tr key={h.id} className="hover:bg-stone-850/40">
                          <td className="py-2.5 px-3 font-sans font-semibold text-stone-200">{h.date}</td>
                          <td className="py-2.5 px-3 font-sans">{formatCurrency(h.opening_cash)}</td>
                          <td className="py-2.5 px-3 font-sans text-emerald-400">
                            +{formatCurrency(h.cash_received_rentals + h.cash_received_balances + h.cash_received_damages)}
                          </td>
                          <td className="py-2.5 px-3 font-sans text-amber-300">{formatCurrency(h.expected_closing_cash)}</td>
                          <td className="py-2.5 px-3 font-sans font-bold">{formatCurrency(h.actual_closing_cash)}</td>
                          <td className="py-2.5 px-3 font-sans">
                            <span className={h.cash_difference === 0 ? 'text-emerald-400' : 'text-rose-400'}>
                              {formatCurrency(h.cash_difference)}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] ${
                              h.status === 'closed' ? 'bg-emerald-950 text-emerald-400' : 'bg-amber-950 text-amber-400'
                            }`}>
                              {h.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: CHECKLISTS */}
          {activeTab === 'checklists' && (
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-stone-800">
                  <div>
                    <h3 className="text-base font-bold font-myanmar text-amber-300 flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-amber-400" />
                      ရတနာလွှဲပြောင်းနှင့် ပြန်အပ် စစ်ဆေးချက်များ (Operational Checklists)
                    </h3>
                    <p className="text-xs text-stone-400 font-myanmar mt-0.5">
                      ရတနာထုတ်ပေးချိန်နှင့် ပြန်လည်လက်ခံချိန်တွင် အစိတ်အပိုင်းနှင့် အခြေအနေ စစ်ဆေးအတည်ပြုခြင်း
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-stone-800 mt-3">
                  {activeRentalsList.length === 0 ? (
                    <p className="text-xs text-stone-500 font-myanmar py-8 text-center">လက်ရှိ စစ်ဆေးရန် အငှားစာရင်း မရှိပါ</p>
                  ) : (
                    activeRentalsList.map((rental) => {
                      const cust = customers.find((c) => c.id === rental.customer_id)
                      return (
                        <div key={rental.id} className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                          <div className="space-y-1">
                            <div className="flex items-center space-x-2">
                              <span className="text-sm font-bold text-white font-myanmar">
                                {cust ? cust.name : 'Unknown Customer'}
                              </span>
                              <span className="text-xs px-2 py-0.5 rounded bg-stone-800 text-amber-300 font-sans">
                                {rental.id.slice(0, 8)}
                              </span>
                            </div>
                            <div className="text-xs text-stone-400 font-myanmar">
                              ကာလ: {rental.pickup_date} မှ {rental.return_date} အထိ • စုစုပေါင်း: {formatCurrency(rental.rental_fee)}
                            </div>
                          </div>

                          <div className="flex items-center space-x-3">
                            <button
                              onClick={() => handleOpenChecklist(rental, 'handover')}
                              className="px-3 py-1.5 rounded-xl bg-amber-950/70 hover:bg-amber-900 text-amber-300 border border-amber-700/60 text-xs font-myanmar font-semibold flex items-center space-x-1.5 transition active:scale-95"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>လွှဲပြောင်း စစ်ဆေးမည် (Handover)</span>
                            </button>

                            <button
                              onClick={() => handleOpenChecklist(rental, 'return')}
                              className="px-3 py-1.5 rounded-xl bg-stone-850 hover:bg-stone-800 text-stone-200 border border-stone-700 text-xs font-myanmar font-semibold flex items-center space-x-1.5 transition active:scale-95"
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              <span>ပြန်အပ် စစ်ဆေးမည် (Return)</span>
                            </button>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: MOVEMENTS */}
          {activeTab === 'movements' && (
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-800">
                  <div>
                    <h3 className="text-base font-bold font-myanmar text-amber-300 flex items-center gap-2">
                      <ArrowRightLeft className="w-5 h-5 text-amber-400" />
                      ရတနာ လှုပ်ရှားမှု စစ်ဆေးချက်မှတ်တမ်း (Movement Audit Log)
                    </h3>
                    <p className="text-xs text-stone-400 font-myanmar mt-0.5">
                      သိုလှောင်ခန်း၊ ပြင်ဆင်ခန်း၊ ကောင်တာ၊ ဖောက်သည်နှင့် ပြင်ဆင်ရေး လှုပ်ရှားမှုအဆင့်ဆင့်
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={movementFilterType}
                      onChange={(e) => setMovementFilterType(e.target.value)}
                      className="bg-stone-900 border border-stone-800 rounded-xl px-2.5 py-1.5 text-xs text-stone-200 font-myanmar"
                    >
                      <option value="all">အားလုံး (All Stages)</option>
                      {Object.entries(MOVEMENT_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>{v.my}</option>
                      ))}
                    </select>

                    <button
                      onClick={() => setIsMoveModalOpen(true)}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold font-myanmar text-xs transition"
                    >
                      + လှုပ်ရှားမှု အသစ်
                    </button>

                    <button
                      onClick={exportMovementsCsv}
                      className="px-3 py-1.5 rounded-xl bg-stone-850 hover:bg-stone-800 border border-stone-700 text-stone-200 font-myanmar text-xs transition"
                    >
                      CSV ဒေါင်းလုဒ်
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-stone-800 mt-3">
                  {filteredMovements.length === 0 ? (
                    <p className="text-xs text-stone-500 font-myanmar py-8 text-center">လှုပ်ရှားမှု မှတ်တမ်း မရှိသေးပါ</p>
                  ) : (
                    filteredMovements.map((m) => {
                      const item = itemsMap[m.item_id] || { code: 'N/A', name: 'Unknown Item' }
                      const typeMeta = MOVEMENT_LABELS[m.movement_type] || { my: m.movement_type, en: m.movement_type }
                      return (
                        <div key={m.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex items-center space-x-2">
                              <span className="text-xs font-bold text-amber-300 font-sans">{item.code}</span>
                              <span className="text-xs font-semibold text-white font-myanmar">{item.name}</span>
                              <span className="text-[10px] px-2 py-0.5 rounded bg-stone-800 text-stone-300 font-myanmar">
                                {m.location || 'ကောင်တာ'}
                              </span>
                            </div>
                            <div className="text-[11px] text-stone-400 font-myanmar">
                              အဆင့်: <span className="text-amber-400 font-semibold">{typeMeta.my}</span> • အရေအတွက်: {m.pieces_count || 1} ခု • အခြေအနေ: {m.condition_note || 'ပုံမှန်'}
                            </div>
                            {m.notes && <div className="text-[10px] text-stone-500 font-myanmar">မှတ်ချက်: {m.notes}</div>}
                          </div>

                          <div className="text-right">
                            <span className="text-[10px] text-stone-500 font-sans block">
                              {format(new Date(m.timestamp), 'yyyy-MM-dd hh:mm a')}
                            </span>
                            <span className="text-[10px] text-amber-500/80 font-sans font-semibold">
                              {m.actor || 'Staff Account'}
                            </span>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: DAILY TASKS */}
          {activeTab === 'tasks' && (
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-stone-900/80 border border-amber-900/30">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-800">
                  <div>
                    <h3 className="text-base font-bold font-myanmar text-amber-300 flex items-center gap-2">
                      <Clock className="w-5 h-5 text-amber-400" />
                      နေ့စဉ် ဆောင်ရွက်ရန် တာဝန်များ (Daily Task Management)
                    </h3>
                    <p className="text-xs text-stone-400 font-myanmar mt-0.5">
                      ဆိုင်ဖွင့်ချိန်၊ ပစ္စည်းပြင်ဆင်ခြင်း၊ စစ်ဆေးခြင်းနှင့် ပိတ်ချိန် လုပ်ငန်းစဉ်များ
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={taskFilterCategory}
                      onChange={(e) => setTaskFilterCategory(e.target.value)}
                      className="bg-stone-900 border border-stone-800 rounded-xl px-2.5 py-1.5 text-xs text-stone-200 font-myanmar"
                    >
                      <option value="all">ကဏ္ဍအားလုံး (All Categories)</option>
                      {Object.entries(TASK_CATEGORY_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>{v.my}</option>
                      ))}
                    </select>

                    <button
                      onClick={() => setIsTaskModalOpen(true)}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold font-myanmar text-xs transition"
                    >
                      + တာဝန်သစ်
                    </button>

                    <button
                      onClick={exportTasksCsv}
                      className="px-3 py-1.5 rounded-xl bg-stone-850 hover:bg-stone-800 border border-stone-700 text-stone-200 font-myanmar text-xs transition"
                    >
                      CSV ဒေါင်းလုဒ်
                    </button>
                  </div>
                </div>

                <div className="space-y-2 mt-4">
                  {filteredTasks.length === 0 ? (
                    <p className="text-xs text-stone-500 font-myanmar py-8 text-center">ယနေ့အတွက် တာဝန်များ မရှိပါ</p>
                  ) : (
                    filteredTasks.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between p-3 rounded-xl bg-stone-850/60 border border-stone-800 hover:border-amber-900/50 transition"
                      >
                        <div className="flex items-center space-x-3">
                          <button
                            onClick={() => handleToggleTaskStatus(t)}
                            className={`w-5 h-5 rounded-md border flex items-center justify-center transition ${
                              t.status === 'completed'
                                ? 'bg-amber-500 border-amber-400 text-stone-950'
                                : 'border-stone-600 hover:border-amber-400'
                            }`}
                          >
                            {t.status === 'completed' && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </button>
                          <div>
                            <span
                              className={`text-sm font-myanmar font-semibold ${
                                t.status === 'completed' ? 'line-through text-stone-500' : 'text-stone-100'
                              }`}
                            >
                              {t.title}
                            </span>
                            <div className="flex items-center space-x-3 text-xs text-stone-400 font-myanmar mt-1">
                              <span>{TASK_CATEGORY_LABELS[t.category]?.my}</span>
                              {t.due_time && <span>သတ်မှတ်ချိန်: {t.due_time}</span>}
                              {t.completed_at && (
                                <span className="text-emerald-400">ပြီးစီးချိန်: {format(new Date(t.completed_at), 'hh:mm a')}</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center space-x-2">
                          <span className={`text-[10px] px-2 py-0.5 rounded border ${TASK_PRIORITY_LABELS[t.priority]?.color}`}>
                            {t.priority}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: REPORTS & EXPORT */}
          {activeTab === 'reports' && (
            <div className="space-y-6">
              <div className="p-6 rounded-2xl bg-stone-900/80 border border-amber-900/30">
                <h3 className="text-base font-bold font-myanmar text-amber-300 mb-2 flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-amber-400" />
                  နေ့စဉ် လုပ်ငန်းအစီရင်ခံစာနှင့် ဒေါင်းလုဒ်များ (Operational CSV Exports)
                </h3>
                <p className="text-xs text-stone-400 font-myanmar mb-6">
                  မြန်မာစာ ယူနီကုတ် အပြည့်အဝပါဝင်သော UTF-8 BOM စာရင်းဇယားဖိုင်များကို စာရင်းစစ်နှင့် ပိုင်ရှင်ထံ တိုက်ရိုက်တင်ပြနိုင်ရန် ဒေါင်းလုဒ်ရယူပါ
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Daily Cash Closing Report */}
                  <div className="p-5 rounded-2xl bg-stone-950 border border-amber-900/40 flex flex-col justify-between">
                    <div>
                      <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center mb-3">
                        <Coins className="w-5 h-5 stroke-[2.2]" />
                      </div>
                      <h4 className="text-sm font-bold font-myanmar text-stone-200">နေ့စဉ် ငွေသားစာရင်းပိတ် အစီရင်ခံစာ</h4>
                      <p className="text-xs text-stone-400 font-myanmar mt-1">
                        အဖွင့်ငွေ၊ အငှားရငွေ၊ ကျန်ငွေ၊ ပျက်စီးကြေး၊ အသုံးစရိတ်နှင့် လက်ကျန်ကွာခြားချက် အပြည့်အစုံ
                      </p>
                    </div>
                    <button
                      onClick={exportCashCsv}
                      className="mt-4 w-full py-2 bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold font-myanmar text-xs rounded-xl transition flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-4 h-4" />
                      <span>Cash CSV ဒေါင်းလုဒ်</span>
                    </button>
                  </div>

                  {/* Movements Report */}
                  <div className="p-5 rounded-2xl bg-stone-950 border border-amber-900/40 flex flex-col justify-between">
                    <div>
                      <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center mb-3">
                        <ArrowRightLeft className="w-5 h-5 stroke-[2.2]" />
                      </div>
                      <h4 className="text-sm font-bold font-myanmar text-stone-200">ရတနာ လှုပ်ရှားမှု စစ်ဆေးချက်မှတ်တမ်း</h4>
                      <p className="text-xs text-stone-400 font-myanmar mt-1">
                        သိုလှောင်ခန်း၊ ကောင်တာ၊ ဖောက်သည်နှင့် ပြင်ဆင်ရေးအဆင့်ဆင့် လွှဲပြောင်းမှု သမိုင်း
                      </p>
                    </div>
                    <button
                      onClick={exportMovementsCsv}
                      className="mt-4 w-full py-2 bg-stone-850 hover:bg-stone-800 text-amber-300 border border-amber-700/60 font-bold font-myanmar text-xs rounded-xl transition flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-4 h-4" />
                      <span>Movements CSV ဒေါင်းလုဒ်</span>
                    </button>
                  </div>

                  {/* Daily Tasks Report */}
                  <div className="p-5 rounded-2xl bg-stone-950 border border-amber-900/40 flex flex-col justify-between">
                    <div>
                      <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center mb-3">
                        <Clock className="w-5 h-5 stroke-[2.2]" />
                      </div>
                      <h4 className="text-sm font-bold font-myanmar text-stone-200">နေ့စဉ် တာဝန်ဆောင်ရွက်မှု မှတ်တမ်း</h4>
                      <p className="text-xs text-stone-400 font-myanmar mt-1">
                        ဆိုင်ဖွင့်၊ ဆိုင်ပိတ်နှင့် သန့်ရှင်းရေး တာဝန်များ ပြီးစီးမှုနှင့် သတ်မှတ်ချိန်များ
                      </p>
                    </div>
                    <button
                      onClick={exportTasksCsv}
                      className="mt-4 w-full py-2 bg-stone-850 hover:bg-stone-800 text-stone-200 border border-stone-700 font-bold font-myanmar text-xs rounded-xl transition flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-4 h-4" />
                      <span>Tasks CSV ဒေါင်းလုဒ်</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: ADD CASH ADJUSTMENT */}
      {isAdjModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-stone-900 border border-amber-900/60 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-stone-800">
              <h3 className="text-base font-bold font-myanmar text-amber-300 flex items-center gap-2">
                <Coins className="w-4 h-4 text-amber-400" />
                ငွေညှိနှိုင်းမှု ထည့်သွင်းခြင်း
              </h3>
              <button onClick={() => setIsAdjModalOpen(false)} className="text-stone-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {adjError && (
              <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-300 text-xs font-myanmar">
                {adjError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-stone-400 font-myanmar block mb-1">ညှိနှိုင်းမှု အမျိုးအစား (Type):</label>
                <select
                  value={adjType}
                  onChange={(e: any) => setAdjType(e.target.value)}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                >
                  <option value="expense">ဆိုင်အသုံးစရိတ် / ပစ္စည်းဝယ်ယူငွေ (Expense)</option>
                  <option value="owner_injection">ပိုင်ရှင်ထပ်ဖြည့်ငွေ (Owner Injection)</option>
                  <option value="bank_deposit">ဘဏ်သို့ ငွေသွင်းခြင်း (Bank Deposit)</option>
                  <option value="correction">စာရင်းပြင်ဆင်ချက် (Correction)</option>
                  <option value="other">အခြား (Other)</option>
                </select>
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">
                  ငွေပမာဏ (MMK) - အသုံးစရိတ်ဖြစ်ပါက အနှုတ် (-) ထည့်ရန်:
                </label>
                <input
                  type="number"
                  value={adjAmount}
                  onChange={(e) => setAdjAmount(Number(e.target.value) || 0)}
                  placeholder="ဥပမာ: -5000"
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-sans font-bold"
                />
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">အကြောင်းပြချက် (မဖြစ်မနေ ထည့်ရန်):</label>
                <textarea
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="ဥပမာ: ဆိုင်သန့်ရှင်းရေးသုံး ပစ္စည်းဝယ်ယူစရိတ်"
                  rows={3}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2">
              <button
                onClick={() => setIsAdjModalOpen(false)}
                className="px-4 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-xl text-xs font-myanmar"
              >
                မလုပ်ဆောင်ပါ
              </button>
              <button
                onClick={handleAddAdjustment}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold font-myanmar rounded-xl text-xs"
              >
                ထည့်သွင်းအတည်ပြုမည်
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: CLOSE CASH REGISTER */}
      {isCloseModalOpen && register && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-stone-900 border border-amber-900/60 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-stone-800">
              <h3 className="text-base font-bold font-myanmar text-amber-300">
                နေ့စဉ် ငွေသားစာရင်း ပိတ်သိမ်းခြင်း
              </h3>
              <button onClick={() => setIsCloseModalOpen(false)} className="text-stone-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-stone-950 border border-stone-800">
                <div className="flex justify-between mb-1">
                  <span className="text-stone-400 font-myanmar">မျှော်မှန်းလက်ကျန်ငွေ:</span>
                  <span className="font-bold text-amber-300 font-sans">{formatCurrency(register.expected_closing_cash)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-400 font-myanmar">လက်တွေ့ကောင်တာရှိငွေ:</span>
                  <span className="font-bold text-white font-sans">{formatCurrency(actualCashInput)}</span>
                </div>
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">လက်တွေ့ငွေသား ပြန်လည်စစ်ဆေးထည့်သွင်းရန်:</label>
                <input
                  type="number"
                  value={actualCashInput}
                  onChange={(e) => setActualCashInput(Number(e.target.value) || 0)}
                  className="w-full bg-stone-950 border border-amber-700/60 rounded-xl px-3 py-2 text-white font-sans font-bold text-base"
                />
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">မှတ်ချက် (Notes):</label>
                <textarea
                  value={closingNotes}
                  onChange={(e) => setClosingNotes(e.target.value)}
                  placeholder="စာရင်းပိတ်သိမ်းခြင်း မှတ်ချက်..."
                  rows={2}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2">
              <button
                onClick={() => setIsCloseModalOpen(false)}
                className="px-4 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-xl text-xs font-myanmar"
              >
                မလုပ်ဆောင်ပါ
              </button>
              <button
                onClick={handleCloseRegister}
                className="px-4 py-2 bg-gradient-to-r from-amber-500 to-yellow-400 text-stone-950 font-bold font-myanmar rounded-xl text-xs"
              >
                အတည်ပြု ပိတ်သိမ်းမည်
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: CREATE DAILY TASK */}
      {isTaskModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-stone-900 border border-amber-900/60 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-stone-800">
              <h3 className="text-base font-bold font-myanmar text-amber-300">တာဝန်သစ် ထည့်သွင်းခြင်း</h3>
              <button onClick={() => setIsTaskModalOpen(false)} className="text-stone-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-stone-400 font-myanmar block mb-1">တာဝန်အမည် (Title):</label>
                <input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="ဥပမာ: ဆွဲကြိုးထည့် သေတ္တာများ သန့်ရှင်းရေး"
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                />
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">ကဏ္ဍ (Category):</label>
                <select
                  value={taskCategory}
                  onChange={(e: any) => setTaskCategory(e.target.value)}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                >
                  {Object.entries(TASK_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v.my}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">အရေးကြီးမှု (Priority):</label>
                <select
                  value={taskPriority}
                  onChange={(e: any) => setTaskPriority(e.target.value)}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                >
                  <option value="high">အရေးကြီး (High)</option>
                  <option value="medium">အလယ်အလတ် (Medium)</option>
                  <option value="low">သာမန် (Low)</option>
                </select>
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">သတ်မှတ်ပြီးစီးချိန် (Due Time):</label>
                <input
                  type="text"
                  value={taskDueTime}
                  onChange={(e) => setTaskDueTime(e.target.value)}
                  placeholder="10:00 AM"
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-sans"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2">
              <button
                onClick={() => setIsTaskModalOpen(false)}
                className="px-4 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-xl text-xs font-myanmar"
              >
                မလုပ်ဆောင်ပါ
              </button>
              <button
                onClick={handleCreateTask}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold font-myanmar rounded-xl text-xs"
              >
                သိမ်းဆည်းမည်
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: RECORD MOVEMENT */}
      {isMoveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-stone-900 border border-amber-900/60 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-stone-800">
              <h3 className="text-base font-bold font-myanmar text-amber-300">ရတနာလှုပ်ရှားမှု မှတ်တမ်းတင်ခြင်း</h3>
              <button onClick={() => setIsMoveModalOpen(false)} className="text-stone-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-stone-400 font-myanmar block mb-1">ရတနာပစ္စည်း ရွေးချယ်ပါ:</label>
                <select
                  value={moveItemId}
                  onChange={(e) => setMoveItemId(e.target.value)}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                >
                  <option value="">ရွေးချယ်ပါ...</option>
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.code} - {i.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">လှုပ်ရှားမှု အဆင့် (Movement Stage):</label>
                <select
                  value={moveType}
                  onChange={(e: any) => setMoveType(e.target.value)}
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                >
                  {Object.entries(MOVEMENT_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v.my}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">တည်နေရာ (Location):</label>
                <input
                  type="text"
                  value={moveLocation}
                  onChange={(e) => setMoveLocation(e.target.value)}
                  placeholder="ဥပမာ: ကောင်တာ / သိုလှောင်ခန်း / ပြင်ဆင်ခန်း"
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                />
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">အခြေအနေ (Condition):</label>
                <input
                  type="text"
                  value={moveCondition}
                  onChange={(e) => setMoveCondition(e.target.value)}
                  placeholder="ဥပမာ: အသစ်ကဲ့သို့ / ကောင်းမွန် / ဆေးကြောရန်လိုအပ်"
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                />
              </div>

              <div>
                <label className="text-stone-400 font-myanmar block mb-1">အပိုဆောင်းမှတ်ချက် (Notes):</label>
                <input
                  type="text"
                  value={moveNotes}
                  onChange={(e) => setMoveNotes(e.target.value)}
                  placeholder="ဖောက်သည် မင်္ဂလာပွဲအတွက် ထုတ်ယူ..."
                  className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-stone-200 font-myanmar"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2">
              <button
                onClick={() => setIsMoveModalOpen(false)}
                className="px-4 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-xl text-xs font-myanmar"
              >
                မလုပ်ဆောင်ပါ
              </button>
              <button
                onClick={handleRecordMovement}
                disabled={!moveItemId}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-stone-950 font-bold font-myanmar rounded-xl text-xs"
              >
                မှတ်တမ်းတင်မည်
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: CHECKLIST INSPECTION */}
      {tempChecklist && activeChecklistRental && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-stone-900 border border-amber-900/60 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-stone-800">
              <h3 className="text-base font-bold font-myanmar text-amber-300 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-amber-400" />
                {checklistMode === 'handover' ? 'ရတနာ လွှဲပြောင်းစစ်ဆေးချက်' : 'ရတနာ ပြန်အပ်စစ်ဆေးချက်'}
              </h3>
              <button onClick={() => setTempChecklist(null)} className="text-stone-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-stone-400 font-myanmar">
              အငှားကုဒ်: <span className="text-white font-sans font-bold">{activeChecklistRental.id.slice(0, 8)}</span>
            </div>

            {checklistMode === 'handover' ? (
              <div className="space-y-3 pt-2">
                <label className="flex items-center space-x-3 p-3 rounded-xl bg-stone-950/60 border border-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tempChecklist.handover_items_verified}
                    onChange={(e) =>
                      setTempChecklist({ ...tempChecklist, handover_items_verified: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-amber-500 focus:ring-0"
                  />
                  <span className="text-xs font-myanmar text-stone-200">
                    ရတနာပစ္စည်း ကုဒ်နှင့် အချက်အလက် ကိုက်ညီမှု စစ်ဆေးခြင်း
                  </span>
                </label>

                <label className="flex items-center space-x-3 p-3 rounded-xl bg-stone-950/60 border border-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tempChecklist.handover_condition_verified}
                    onChange={(e) =>
                      setTempChecklist({ ...tempChecklist, handover_condition_verified: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-amber-500 focus:ring-0"
                  />
                  <span className="text-xs font-myanmar text-stone-200">
                    ကျောက်မျက်နှင့် ရွှေထည်ချိတ်တွဲမှု မပျက်မစီးကြောင်း စစ်ဆေးခြင်း
                  </span>
                </label>

                <label className="flex items-center space-x-3 p-3 rounded-xl bg-stone-950/60 border border-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tempChecklist.handover_customer_confirmed}
                    onChange={(e) =>
                      setTempChecklist({ ...tempChecklist, handover_customer_confirmed: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-amber-500 focus:ring-0"
                  />
                  <span className="text-xs font-myanmar text-stone-200">
                    ဖောက်သည်အား ရတနာအခြေအနေပြသ၍ အတည်ပြုချက်ရယူခြင်း
                  </span>
                </label>

                <label className="flex items-center space-x-3 p-3 rounded-xl bg-stone-950/60 border border-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tempChecklist.handover_return_date_agreed}
                    onChange={(e) =>
                      setTempChecklist({ ...tempChecklist, handover_return_date_agreed: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-amber-500 focus:ring-0"
                  />
                  <span className="text-xs font-myanmar text-stone-200">
                    ပြန်လည်အပ်နှံရမည့် ရက်စွဲနှင့် အချိန် သဘောတူညီချက်ရယူခြင်း
                  </span>
                </label>
              </div>
            ) : (
              <div className="space-y-3 pt-2">
                <label className="flex items-center space-x-3 p-3 rounded-xl bg-stone-950/60 border border-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tempChecklist.return_pieces_verified}
                    onChange={(e) =>
                      setTempChecklist({ ...tempChecklist, return_pieces_verified: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-amber-500 focus:ring-0"
                  />
                  <span className="text-xs font-myanmar text-stone-200">
                    ရတနာအစုံအလင် ပါရှိမှု စစ်ဆေးခြင်း (Pieces Verified)
                  </span>
                </label>

                <label className="flex items-center space-x-3 p-3 rounded-xl bg-stone-950/60 border border-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tempChecklist.return_condition_verified}
                    onChange={(e) =>
                      setTempChecklist({ ...tempChecklist, return_condition_verified: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-amber-500 focus:ring-0"
                  />
                  <span className="text-xs font-myanmar text-stone-200">
                    မျက်နှာပြင်နှင့် ကျောက်တွယ်မှု ခိုင်ခံ့မှု စစ်ဆေးခြင်း (Condition Verified)
                  </span>
                </label>

                <label className="flex items-center space-x-3 p-3 rounded-xl bg-stone-950/60 border border-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tempChecklist.return_damage_recorded}
                    onChange={(e) =>
                      setTempChecklist({ ...tempChecklist, return_damage_recorded: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-amber-500 focus:ring-0"
                  />
                  <span className="text-xs font-myanmar text-stone-200">
                    ပျက်စီးမှုရှိပါက ဒဏ်ကြေး/ပြင်ဆင်စရိတ် မှတ်တမ်းတင်ခြင်း
                  </span>
                </label>

                <label className="flex items-center space-x-3 p-3 rounded-xl bg-stone-950/60 border border-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tempChecklist.return_completed}
                    onChange={(e) =>
                      setTempChecklist({ ...tempChecklist, return_completed: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-amber-500 focus:ring-0"
                  />
                  <span className="text-xs font-myanmar text-stone-200 font-bold">
                    ပြန်အပ်လုပ်ငန်းစဉ် အောင်မြင်စွာ ပြီးဆုံးကြောင်း အတည်ပြုခြင်း
                  </span>
                </label>
              </div>
            )}

            <div className="flex justify-end space-x-2 pt-4">
              <button
                onClick={() => setTempChecklist(null)}
                className="px-4 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-xl text-xs font-myanmar"
              >
                မလုပ်ဆောင်ပါ
              </button>
              <button
                onClick={handleSaveChecklist}
                className="px-4 py-2 bg-gradient-to-r from-amber-500 to-yellow-400 text-stone-950 font-bold font-myanmar rounded-xl text-xs shadow"
              >
                စစ်ဆေးချက် သိမ်းဆည်းမည်
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
