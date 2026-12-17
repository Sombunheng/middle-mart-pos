import { QRCodeSVG } from 'qrcode.react'
import { useShop } from '../../../stores/shopSettings'
import { formatKhr, formatUsd, khrTotal, round2 } from '../../../utils/money'
import type { ReceiptData } from './types'

/** 80mm thermal receipt for everyday small sales. */
export default function SmallReceipt({ sale, lines, cashierName, customer }: ReceiptData) {
  const SHOP = useShop()
  const rate = Number(sale.usd_buy_rate) || 0
  const change = Number(sale.change_amount)

  return (
    // break-words: a long name with no spaces wraps instead of running off the paper
    <div className="w-[80mm] overflow-hidden bg-white p-[4mm] font-sans text-[11px] leading-snug text-black [overflow-wrap:anywhere]">
      <div className="text-center">
        <p className="text-base font-bold">{SHOP.name_km}</p>
        <p className="text-[10px] font-semibold">{SHOP.name_en}</p>
        <p>{SHOP.address}</p>
        <p>Tel: {SHOP.phone}</p>
        <p className="mt-1">{sale.invoice_no}</p>
        <p>{new Date(sale.created_at).toLocaleString()}</p>
        <p>Cashier: {cashierName}</p>
        {customer && <p>Customer: {customer.name}</p>}
      </div>

      <Divider />

      {lines.map((line) => (
        <div key={line.key} className="mb-1">
          <p className="text-[12px] font-semibold">
            {line.product.name_km || line.product.name_en} - {line.variant.name}
          </p>
          {line.product.name_km && <p className="text-[9px] text-gray-600">{line.product.name_en}</p>}
          <div className="flex items-start justify-between gap-2">
            <span className="min-w-0">
              {line.qty} {line.unit.name_km || line.unit.name_en} × {formatUsd(line.unitPrice)}
            </span>
            <span className="shrink-0 whitespace-nowrap font-semibold">{formatUsd(round2(line.qty * line.unitPrice))}</span>
          </div>
        </div>
      ))}

      <Divider />

      <Row label="Subtotal" value={formatUsd(sale.subtotal_usd)} />
      {Number(sale.discount_usd) > 0 && (
        <Row label="Discount" value={`-${formatUsd(sale.discount_usd)}`} />
      )}
      <Row label="TOTAL" value={formatUsd(sale.total_usd)} bold />
      {rate > 0 && (
        <Row label="TOTAL (៛)" value={formatKhr(khrTotal(Number(sale.total_usd), rate))} bold />
      )}
      <Row label="Paid" value={formatUsd(sale.paid_usd)} />
      {change > 0 && (
        <Row
          label="Change"
          value={sale.change_currency === 'USD' ? formatUsd(change) : formatKhr(change)}
        />
      )}
      {Number(sale.debt_usd) > 0 && <Row label="Debt" value={formatUsd(sale.debt_usd)} bold />}
      {rate > 0 && <p className="mt-1 text-center">Rate: $1 = {rate.toLocaleString()}៛</p>}

      {customer?.map_url && (
        <>
          <Divider />
          <div className="flex flex-col items-center">
            <QRCodeSVG value={customer.map_url} size={96} level="M" marginSize={0} />
            <p className="mt-1 font-semibold">ស្កេនទីតាំងផ្ទះអតិថិជន</p>
            <p className="text-[9px]">Scan for customer home location</p>
          </div>
        </>
      )}

      <Divider />
      {SHOP.receipt_footer && <p className="whitespace-pre-line text-center">{SHOP.receipt_footer}</p>}
      <p className="text-center">Thank you! សូមអរគុណ!</p>
    </div>
  )
}

function Divider() {
  return <div className="my-2 border-t border-dashed border-black" />
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex items-start justify-between gap-2 ${bold ? 'font-bold' : ''}`}>
      <span className="min-w-0">{label}</span>
      <span className="shrink-0 whitespace-nowrap">{value}</span>
    </div>
  )
}
