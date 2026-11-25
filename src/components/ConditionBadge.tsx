'use client'

import React from 'react'
import { ItemCondition, ItemStatus } from '@/types/database'
import { mm } from '@/lib/i18n/mm'
import { CheckCircle2, AlertTriangle, AlertCircle, XCircle } from 'lucide-react'

export function ConditionBadge({ condition }: { condition?: ItemCondition | null }) {
  if (!condition) return null

  switch (condition) {
    case 'good':
      return (
        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 font-myanmar">
          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
          <span>{mm.condition.good}</span>
        </span>
      )
    case 'minor_damage':
      return (
        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 font-myanmar">
          <AlertTriangle className="w-3 h-3 text-amber-600" />
          <span>{mm.condition.minor_damage}</span>
        </span>
      )
    case 'damaged':
      return (
        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800 border border-red-300 font-myanmar animate-pulse">
          <AlertCircle className="w-3.5 h-3.5 text-red-600" />
          <span>{mm.condition.damaged}</span>
        </span>
      )
    case 'missing':
      return (
        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-xs font-bold bg-red-600 text-white border border-red-700 font-myanmar animate-pulse">
          <XCircle className="w-3.5 h-3.5" />
          <span>{mm.condition.missing}</span>
        </span>
      )
    default:
      return null
  }
}

export function ItemStatusBadge({ status }: { status: ItemStatus }) {
  switch (status) {
    case 'in_shop':
      return (
        <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-100 text-emerald-800 font-myanmar">
          {mm.itemStatus.in_shop}
        </span>
      )
    case 'rented':
      return (
        <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-100 text-amber-900 font-myanmar">
          {mm.itemStatus.rented}
        </span>
      )
    case 'cleaning':
      return (
        <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-blue-100 text-blue-800 font-myanmar">
          {mm.itemStatus.cleaning}
        </span>
      )
    case 'repair':
      return (
        <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-rose-100 text-rose-800 font-myanmar">
          {mm.itemStatus.repair}
        </span>
      )
  }
}
