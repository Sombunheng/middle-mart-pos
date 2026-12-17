import { QRCodeSVG } from 'qrcode.react'
import type { ReactNode } from 'react'

import { useShop } from '../../../stores/shopSettings'
import { formatKhr, formatUsd, khrTotal, round2 } from '../../../utils/money'
import type { ReceiptData } from './types'

/**
 * A5 invoice (148 × 210 mm) for big sales: shop and customer details,
 * a numbered item table, totals in USD and riel, and signature lines.
 * When there are many items the table continues on the next page and
 * its header row repeats.
 */
export default function A5Invoice({ sale, lines, cashierName, customer }: ReceiptData) {
  const SHOP = useShop()
  const rate = Number(sale.usd_buy_rate) || 0
  const change = Number(sale.change_amount)
  const date = new Date(sale.created_at)

  return (
    <div className="w-[148mm] bg-white p-[8mm] font-sans print:w-auto print:p-0 text-[10px] leading-snug text-black [overflow-wrap:anywhere]">
      {/* Header */}
      <div className="flex items-start justify-between border-b-2 border-black pb-2">
        <div>
          <p className="text-xl font-bold">{SHOP.name_km}</p>
          <p className="text-sm font-semibold">{SHOP.name_en}</p>
          <p>{SHOP.address}</p>
          <p>Tel: {SHOP.phone}</p>
        </div>
        <div className="text-right">
          <p className="text-base font-bold">វិក្កយបត្រ</p>
          <p className="text-base font-bold">INVOICE</p>
        </div>
      </div>

      {/* Invoice + customer info */}
      <div className="mt-3 grid grid-cols-2 gap-4">
        <div className="flex gap-3">
          <div className="min-w-0">
            <p className="font-bold">Bill to / អតិថិជន</p>
            {customer ? (
              <>
                <p>{customer.name}</p>
                {customer.phone && <p>Tel: {customer.phone}</p>}
                {customer.address && <p>{customer.address}</p>}
              </>
            ) : (
              <p>Walk-in customer</p>
            )}
          </div>
          {customer?.map_url && (
            <div className="shrink-0 text-center">
              <QRCodeSVG value={customer.map_url} size={64} level="M" marginSize={0} />
              <p className="mt-0.5 text-[8px]">ទីតាំងផ្ទះ / Home</p>
            </div>
          )}
        </div>
        <table className="ml-auto">
          <tbody>
            <InfoRow label="Invoice No" value={sale.invoice_no} />
            <InfoRow label="Date" value={date.toLocaleDateString()} />
            <InfoRow label="Time" value={date.toLocaleTimeString()} />
            <InfoRow label="Cashier" value={cashierName} />
          </tbody>
        </table>
      </div>

      {/* Items */}
      <table className="mt-3 w-full border-collapse">
        <thead>
          <tr className="bg-gray-100">
            <Th className="w-[7mm] text-center">No</Th>
            <Th className="text-left">Description / ទំនិញ</Th>
            <Th className="w-[12mm] text-right">Qty</Th>
            <Th className="w-[15mm] text-left">Unit</Th>
            <Th className="w-[18mm] text-right">Price</Th>
            <Th className="w-[20mm] text-right">Amount</Th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line, index) => (
            <tr key={line.key} className="break-inside-avoid">
              <Td className="text-center">{index + 1}</Td>
              <Td>
                <span className="text-[11px] font-semibold">
                  {line.product.name_km || line.product.name_en} - {line.variant.name}
                </span>
                {line.product.name_km && (
                  <span className="block text-[8px] text-gray-600">{line.product.name_en}</span>
                )}
              </Td>
              <Td className="text-right">{line.qty}</Td>
              <Td>{line.unit.name_km || line.unit.name_en}</Td>
              <Td className="text-right">{formatUsd(line.unitPrice)}</Td>
              <Td className="text-right">{formatUsd(round2(line.qty * line.unitPrice))}</Td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Totals */}
      <div className="mt-3 flex justify-end break-inside-avoid">
        <table className="w-[65mm]">
          <tbody>
            <TotalRow label="Subtotal" value={formatUsd(sale.subtotal_usd)} />
            {Number(sale.discount_usd) > 0 && (
              <TotalRow label="Discount" value={`-${formatUsd(sale.discount_usd)}`} />
            )}
            <TotalRow label="Total (USD)" value={formatUsd(sale.total_usd)} bold />
            {rate > 0 && (
              <TotalRow
                label="Total (KHR)"
                value={formatKhr(khrTotal(Number(sale.total_usd), rate))}
                bold
              />
            )}
            <TotalRow label="Paid" value={formatUsd(sale.paid_usd)} />
            {change > 0 && (
              <TotalRow
                label="Change"
                value={sale.change_currency === 'USD' ? formatUsd(change) : formatKhr(change)}
              />
            )}
            {Number(sale.debt_usd) > 0 && (
              <TotalRow label="Balance due / នៅជំពាក់" value={formatUsd(sale.debt_usd)} bold />
            )}
          </tbody>
        </table>
      </div>
      {rate > 0 && (
        <p className="mt-1 text-right text-[9px]">Exchange rate: $1 = {rate.toLocaleString()}៛</p>
      )}

      {/* Signatures */}
      <div className="mt-[14mm] grid grid-cols-2 gap-10 text-center break-inside-avoid">
        <div>
          <div className="border-t border-black pt-1">Customer / អតិថិជន</div>
        </div>
        <div>
          <div className="border-t border-black pt-1">Seller / អ្នកលក់</div>
        </div>
      </div>

      {SHOP.receipt_footer && <p className="mt-4 whitespace-pre-line text-center">{SHOP.receipt_footer}</p>}
      <p className={`${SHOP.receipt_footer ? 'mt-1' : 'mt-4'} text-center`}>Thank you for your business! សូមអរគុណ!</p>
    </div>
  )
}

function Th({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <th className={`border border-black px-1 py-1 font-bold ${className}`}>{children}</th>
}

function Td({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <td className={`border border-black px-1 py-0.5 align-top ${className}`}>{children}</td>
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <tr>
      <td className="pr-2 font-semibold">{label}</td>
      <td>: {value}</td>
    </tr>
  )
}

function TotalRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <tr className={bold ? 'font-bold' : ''}>
      <td className="py-0.5">{label}</td>
      <td className="py-0.5 text-right">{value}</td>
    </tr>
  )
}
