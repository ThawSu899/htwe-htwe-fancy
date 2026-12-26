'use client'

import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'

type ToastType = 'success' | 'error' | 'info'

interface ToastItem {
  id: number
  message: string
  type: ToastType
}

export interface ConfirmOptions {
  title?: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'danger' | 'primary'
}

interface FeedbackContextValue {
  showToast: (message: string, type?: ToastType) => void
  showError: (message: string) => void
  showSuccess: (message: string) => void
  confirmAction: (options: ConfirmOptions) => Promise<boolean>
}

const FeedbackContext = createContext<FeedbackContextValue | undefined>(undefined)

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null)
  const toastIdRef = useRef(0)
  const resolverRef = useRef<((accepted: boolean) => void) | null>(null)

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const showToast = useCallback(
    (message: string, type: ToastType = 'info') => {
      const id = ++toastIdRef.current
      setToasts((prev) => [...prev.slice(-3), { id, message, type }])
      window.setTimeout(() => {
        dismissToast(id)
      }, type === 'error' ? 5000 : 3500)
    },
    [dismissToast]
  )

  const showError = useCallback(
    (message: string) => showToast(message, 'error'),
    [showToast]
  )

  const showSuccess = useCallback(
    (message: string) => showToast(message, 'success'),
    [showToast]
  )

  const confirmAction = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      if (resolverRef.current) {
        resolverRef.current(false)
      }
      resolverRef.current = resolve
      setConfirmState(options)
    })
  }, [])

  const resolveConfirm = useCallback((accepted: boolean) => {
    const resolver = resolverRef.current
    resolverRef.current = null
    setConfirmState(null)
    if (resolver) resolver(accepted)
  }, [])

  const value = useMemo<FeedbackContextValue>(
    () => ({ showToast, showError, showSuccess, confirmAction }),
    [showToast, showError, showSuccess, confirmAction]
  )

  return (
    <FeedbackContext.Provider value={value}>
      {children}

      {/* Toast Container */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed top-16 right-3 left-3 sm:left-auto sm:w-96 z-[80] flex flex-col gap-2 pointer-events-none"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-2.5 px-3.5 py-3 rounded-xl shadow-xl border text-xs font-myanmar transition ${
                t.type === 'error'
                  ? 'bg-red-950/95 border-red-700/80 text-red-50'
                  : t.type === 'success'
                  ? 'bg-emerald-950/95 border-emerald-700/80 text-emerald-50'
                  : 'bg-stone-900/95 border-amber-700/70 text-amber-50'
              }`}
            >
              {t.type === 'error' && (
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              )}
              {t.type === 'success' && (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              )}
              {t.type === 'info' && (
                <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              )}
              <span className="flex-1 leading-relaxed">{t.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="ပိတ်ရန်"
                className="text-stone-400 hover:text-white p-0.5 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmState && (
        <div
          className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => resolveConfirm(false)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-stone-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 space-y-2.5">
              <div className="flex items-center gap-2">
                <AlertTriangle
                  className={`w-5 h-5 shrink-0 ${
                    confirmState.variant === 'danger' ? 'text-red-600' : 'text-amber-600'
                  }`}
                />
                <h3 className="font-bold text-sm text-stone-900 font-myanmar">
                  {confirmState.title || 'အတည်ပြုပါ'}
                </h3>
              </div>
              <p className="text-xs text-stone-700 font-myanmar leading-relaxed">
                {confirmState.message}
              </p>
            </div>
            <div className="bg-stone-50 px-5 py-3 flex items-center justify-end gap-2 border-t border-stone-200">
              <button
                type="button"
                onClick={() => resolveConfirm(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold font-myanmar text-stone-700 bg-white border border-stone-300 hover:bg-stone-100 active:scale-95 transition"
              >
                {confirmState.cancelLabel || 'မလုပ်တော့ပါ'}
              </button>
              <button
                type="button"
                onClick={() => resolveConfirm(true)}
                className={`px-4 py-2 rounded-xl text-xs font-bold font-myanmar text-white active:scale-95 transition ${
                  confirmState.variant === 'danger'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {confirmState.confirmLabel || 'အတည်ပြုသည်'}
              </button>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  )
}

export function useFeedback() {
  const ctx = useContext(FeedbackContext)
  if (!ctx) {
    throw new Error('useFeedback must be used within a FeedbackProvider')
  }
  return ctx
}
