import type { SaleType } from '../../../types/pos'

/**
 * CSS @page rules used while printing.
 *
 * small: no margins (the receipt is 80mm wide with its own padding).
 *        The paper size is left to the receipt printer's roll setting,
 *        because CSS cannot describe "80mm wide, as long as needed".
 * big:   A5 with a margin on every page, and a footer on every page with
 *        the invoice number and "Page X of Y", so loose pages of a long
 *        invoice can always be matched together.
 */
export function pageStyle(type: SaleType, invoiceNo: string): string {
  if (type === 'small') {
    return '@page { margin: 0; }'
  }

  const safeInvoice = invoiceNo.replace(/["\\]/g, '')
  return `
    @page {
      size: A5 portrait;
      margin: 8mm 8mm 12mm 8mm;

      @bottom-center {
        content: "${safeInvoice}  ·  Page " counter(page) " of " counter(pages);
        font-family: 'Kantumruy Pro Variable', ui-sans-serif, system-ui, sans-serif;
        font-size: 8pt;
        color: #444;
      }
    }
  `
}

// Print the #print-area element with the paper settings for this invoice type
export function printAs(type: SaleType, invoiceNo: string) {
  const style = document.createElement('style')
  style.textContent = pageStyle(type, invoiceNo)
  document.head.appendChild(style)
  window.print()
  style.remove()
}
