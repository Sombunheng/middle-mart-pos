import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, Printer } from 'lucide-react'

import type { SaleType } from '../../types/pos'
import { formatKhr, formatUsd } from '../../utils/money'
import A5Invoice from './receipts/A5Invoice'
import SmallReceipt from './receipts/SmallReceipt'
import type { ReceiptData } from './receipts/types'
import { printAs } from './receipts/printStyle'
import { useT } from '../../i18n'

interface ReceiptModalProps extends ReceiptData {
  onNewSale: () => void
  // Reprint from Sales History: different heading / button, no change shown
  reprint?: boolean
}

export default function ReceiptModal({ onNewSale, reprint = false, ...data }: ReceiptModalProps) {
  const t = useT()
  const { sale } = data
  const [format, setFormat] = useState<SaleType>(sale.sale_type)

  // Enter starts the next sale, so the cashier can keep both hands busy
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === 'Escape') onNewSale()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onNewSale])

  const change = Number(sale.change_amount)
  const document_ =
    format === 'big' ? <A5Invoice {...data} /> : <SmallReceipt {...data} />

  return (
    <>
    {/* Printed copy: attached straight to <body> so long invoices are not
        cut off by the popup's scroll box. Hidden on screen. */}
    {createPortal(<div id="print-area">{document_}</div>, document.body)}

    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        className={`flex max-h-[95vh] w-full flex-col rounded-2xl bg-white shadow-xl ${
          format === 'big' ? 'max-w-[640px]' : 'max-w-sm'
        }`}
      >
        <div className="flex flex-col items-center gap-1 border-b border-slate-100 p-4">
          {!reprint && <CheckCircle2 size={36} className="text-emerald-600" />}
          <p className="font-bold text-slate-900">
            {reprint ? t('Reprint') : t('Sale completed')} · {sale.invoice_no}
          </p>
          {!reprint && change > 0 && (
            <p className="text-2xl font-bold text-emerald-600">
              {t('Change:')} {sale.change_currency === 'USD' ? formatUsd(change) : formatKhr(change)}
            </p>
          )}
        </div>

        {/* Format switch */}
        <div className="flex justify-center gap-2 border-b border-slate-100 p-3">
          {(
            [
              ['small', 'Small receipt (80mm)'],
              ['big', 'Big invoice (A5)'],
            ] as [SaleType, string][]
          ).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setFormat(value)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                format === value ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {t(label)}
            </button>
          ))}
        </div>

        {/* Screen preview */}
        <div className="min-h-0 flex-1 overflow-auto bg-slate-100 p-4">
          <div className="mx-auto w-fit shadow">{document_}</div>
        </div>

        <div className="flex gap-2 border-t border-slate-100 p-4">
          <button
            onClick={() => printAs(format, sale.invoice_no)}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer size={16} /> {format === 'big' ? t('Print A5') : t('Print receipt')}
          </button>
          <button
            onClick={onNewSale}
            className="flex-1 rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            {reprint ? t('Close') : t('New sale (Enter)')}
          </button>
        </div>
      </div>
    </div>
    </>
  )
}
