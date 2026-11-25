'use client'

import React from 'react'
import { AlertCircle, AlertTriangle } from 'lucide-react'

interface WarningAlertProps {
  level: 'none' | 'warning' | 'danger'
  messages: string[]
}

export function WarningAlert({ level, messages }: WarningAlertProps) {
  if (level === 'none' || messages.length === 0) return null

  const isDanger = level === 'danger'

  return (
    <div
      className={`p-3 rounded-xl border flex items-start space-x-2.5 my-2 shadow-sm font-myanmar ${
        isDanger
          ? 'bg-red-50 border-red-300 text-red-900'
          : 'bg-amber-50 border-amber-300 text-amber-900'
      }`}
    >
      <div className="shrink-0 mt-0.5">
        {isDanger ? (
          <AlertCircle className="w-5 h-5 text-red-600 animate-bounce" />
        ) : (
          <AlertTriangle className="w-5 h-5 text-amber-600" />
        )}
      </div>
      <div className="text-xs space-y-1">
        <p className="font-bold">
          {isDanger
            ? '⚠️ သတိပြုရန်: ပစ္စည်းပျက်စီး/လျော့နည်းမှု တွေ့ရှိရပါသည်!'
            : 'သတိပေးချက်:'}
        </p>
        <ul className="list-disc list-inside space-y-0.5">
          {messages.map((msg, idx) => (
            <li key={idx}>{msg}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}
