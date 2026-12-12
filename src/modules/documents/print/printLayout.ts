import type { PrintLayout, PrintTransport } from '../types'

/** Dòng "Mã địa điểm kinh doanh" in dưới tên cửa hàng; rỗng khi chưa có mã. */
export function businessLocationLabel(
  party: { businessLocationCode?: string | null } | null | undefined,
): string {
  const code = party?.businessLocationCode?.trim()
  return code ? `Mã địa điểm kinh doanh: ${code}` : ''
}

/** Người giao hàng và biển số xe trên phiếu giao chuyển kho; bỏ dòng trống. */
export function transportRows(
  transport: PrintTransport | null | undefined,
): { label: string; value: string }[] {
  const rows: [string, string | null | undefined][] = [
    ['Người giao hàng', transport?.delivererName],
    ['Biển số xe', transport?.vehiclePlateNo],
  ]
  return rows.flatMap(([label, value]) =>
    value?.trim() ? [{ label, value: value.trim() }] : [],
  )
}

export const RETAIL_SHOP_NAME = 'Phụ Tùng Nga Minh'

/**
 * Tên chi nhánh hiển thị dưới tên cửa hàng trên phiếu nhiệt 80 mm:
 * "Nga Minh Cầu Giấy" → "Chi nhánh Cầu Giấy"; giữ nguyên nếu đã có "Chi nhánh ..." hoặc là kho tổng/tên khác.
 */
export function retailBranchLabel(storeName: string | null | undefined): string {
  const trimmed = (storeName ?? '').trim()
  if (!trimmed) return ''
  if (/^chi\s+nhánh\b/i.test(trimmed)) return trimmed
  const match = /^(?:phụ\s+tùng\s+)?nga\s+minh\s+(.+)$/i.exec(trimmed)
  return match ? `Chi nhánh ${match[1].trim()}` : trimmed
}

/** Số liên hệ in ở dòng MS.Nga trên phiếu 80 mm: ưu tiên ownerPhone (khi BE bổ sung), tạm dùng SĐT cửa hàng. */
export function retailContactPhone(data: {
  ownerPhone?: string | null
  store: { ownerPhone?: string | null; phone?: string | null }
}): string {
  return (data.ownerPhone || data.store.ownerPhone || data.store.phone || '').trim()
}

export const printLayouts: Record<PrintLayout, string> = {
  SMALL: 'Phiếu nhỏ (80mm)',
  LARGE: 'Phiếu A5',
}

/**
 * Chrome ignores `size: 80mm auto`, so the small slip gets an explicit height:
 * the measured content height plus the 3 mm top and bottom margins.
 * Without a measurement it falls back to a full A4-length page.
 */
export function pageCss(layout: PrintLayout | null, heightMm?: number): string {
  switch (layout) {
    case 'SMALL': {
      const height =
        heightMm != null && Number.isFinite(heightMm) && heightMm > 0
          ? Math.ceil(heightMm + 6)
          : 297
      return `@media print { @page { size: 80mm ${height}mm; margin: 3mm } }`
    }
    case 'LARGE':
      return '@media print { @page { size: A5; margin: 8mm } }'
    default:
      return ''
  }
}

export function parseLayout(value: string | null): PrintLayout | null {
  return value === 'SMALL' || value === 'LARGE' ? value : null
}

/** Print request params: a layout is only sent for the sales invoice form. */
export function printParams(
  selected: string | undefined,
  layout: PrintLayout | null,
): Record<string, string | undefined> {
  return {
    form: selected,
    layout: selected === 'SALES_INVOICE' && layout ? layout : undefined,
  }
}

/**
 * Order amount the customer still owes at the till, after the deposit.
 * It stays the "Khách phải trả" figure; the backend's amountDue is shown only by settlementRows.
 */
export function amountAfterDeposit(
  totals: { total: number | null; deposit: number | null } | null,
): number {
  return Math.max(0, (totals?.total ?? 0) - (totals?.deposit ?? 0))
}

/**
 * Dòng thanh toán thêm sau khi đã thu hoặc ghi nợ (sau dòng số tiền phải trả).
 * Chưa thu và chưa ghi nợ thì show = false, phiếu in giống như trước.
 */
export function settlementRows(
  totals: {
    paid: number | null
    credit: number | null
    amountDue: number | null
  } | null,
): { label: string; value: number | null | undefined; show: boolean; strong?: boolean }[] {
  const paid = totals?.paid ?? 0
  const credit = totals?.credit ?? 0
  const due = totals?.amountDue ?? 0
  return [
    { label: 'Khách đã trả', value: totals?.paid, show: paid > 0 },
    { label: 'Ghi nợ', value: totals?.credit, show: credit > 0 },
    // amountDue đã trừ phần ghi nợ: chỉ in khi còn tiền phải thu, tránh "Ghi nợ 55.000 / Còn lại 0".
    {
      label: 'Còn lại',
      value: totals?.amountDue,
      show: (paid > 0 || credit > 0) && due > 0,
      strong: true,
    },
  ]
}

export function paymentTitle(
  payment: { paymentType: string } | null,
  fallback: string,
  title?: string | null,
): string {
  if (title) return title
  if (!payment) return fallback
  switch (payment.paymentType) {
    case 'REFUND':
    case 'DEPOSIT_REFUND':
      return 'Phiếu chi'
    case 'DEPOSIT':
      return 'Phiếu thu tiền cọc'
    default:
      return 'Phiếu thu'
  }
}
