import { useEffect, useRef, type ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'

import { useT } from '../i18n'

interface ConfirmDialogProps {
  title: string
  message: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

// "Are you sure?" popup. Enter does NOT confirm by default: focus starts on
// Cancel so a stray key press (e.g. from a barcode scanner) can't confirm.
export default function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const t = useT()
  const cancelButton = useRef<HTMLButtonElement>(null)
  const latestCancel = useRef(onCancel)

  useEffect(() => {
    latestCancel.current = onCancel
  })

  // Focus Cancel once when the dialog opens; Esc closes it
  useEffect(() => {
    cancelButton.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') latestCancel.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
      >
        <div className="flex items-start gap-3">
          <div
            className={`shrink-0 rounded-full p-2 ${
              danger ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-600'
            }`}
          >
            <AlertTriangle size={20} />
          </div>
          <div>
            <h2 id="confirm-title" className="text-lg font-bold text-slate-900">
              {title}
            </h2>
            <div className="mt-1 text-sm text-slate-600">{message}</div>
          </div>
        </div>

        <div className="mt-6 flex gap-2">
          <button
            ref={cancelButton}
            onClick={onCancel}
            className="flex-1 rounded-lg border border-slate-200 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {cancelLabel ?? t('Cancel')}
          </button>
          <button
            onClick={onConfirm}
            className={`flex-1 rounded-lg py-2.5 text-sm font-semibold text-white ${
              danger ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {confirmLabel ?? t('Confirm')}
          </button>
        </div>
      </div>
    </div>
  )
}
