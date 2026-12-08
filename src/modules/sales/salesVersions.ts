/**
 * PM 06/12: xem các phiên bản đã lưu của một đơn bán (GET /sales-orders/{id}/versions).
 * Chỉ dùng `import type` để test chuyển một file này là chạy được.
 */

export type SalesOrderVersionLine = {
  productId: number
  sku: string
  partName: string
  requestedQty: number
  /** Chỉ có ở phiên bản lưu lúc xác nhận giao thiếu. */
  deliveredQty: number | null
  referencePrice: number
  actualUnitPrice: number
}

export type SalesOrderVersionDto = {
  version: number
  cause: 'CREATED' | 'UPDATE' | 'DELIVERY' | 'RELEASE' | string
  savedById: number | null
  savedBy: string | null
  savedAt: string
  customerId: number | null
  customerName: string | null
  customerPhone: string | null
  priceType: 'RETAIL' | 'WHOLESALE'
  /** Phần trăm chiết khấu, 0 với giá bán lẻ. */
  discountRate: number | null
  referenceTotal: number
  total: number
  lines: SalesOrderVersionLine[]
}

export const versionCauseLabel: Record<string, string> = {
  CREATED: 'Tạo đơn',
  UPDATE: 'Sửa đơn',
  DELIVERY: 'Giao thiếu khi xác nhận',
  // GVHD 20/11: đơn chờ hàng chuyển một phần hay cả đơn sang soạn, tính lại theo giá lúc chuyển.
  RELEASE: 'Chuyển sang soạn',
}

/** Thành tiền một dòng: số đã giao nếu có, không thì số yêu cầu, nhân đơn giá thực. */
export function lineAmount(line: SalesOrderVersionLine) {
  return (line.deliveredQty ?? line.requestedQty) * line.actualUnitPrice
}

export type VersionLineState = 'same' | 'added' | 'changed' | 'removed'

export type ComparedLine = SalesOrderVersionLine & {
  state: VersionLineState
  /** Giao ít hơn số yêu cầu (phiên bản lưu lúc xác nhận giao thiếu). */
  short: boolean
  /** Giá trị ở phiên bản trước, chỉ điền khi khác. */
  previousRequestedQty?: number
  previousDeliveredQty?: number
  previousUnitPrice?: number
}

export type ComparedVersion = {
  customerChanged: boolean
  priceTypeChanged: boolean
  discountChanged: boolean
  lines: ComparedLine[]
}

const rate = (value: number | null | undefined) => Number(value ?? 0)
const short = (line: SalesOrderVersionLine) =>
  line.deliveredQty != null && line.deliveredQty < line.requestedQty

/**
 * So một phiên bản với phiên bản ngay trước, theo từng phụ tùng (một dòng một phụ tùng, MSG158).
 * Dòng bị bỏ khỏi đơn đứng cuối. Phiên bản đầu không có gì để so nên mọi dòng là 'same'.
 */
export function compareVersion(
  current: SalesOrderVersionDto,
  previous?: SalesOrderVersionDto,
): ComparedVersion {
  if (!previous)
    return {
      customerChanged: false,
      priceTypeChanged: false,
      discountChanged: false,
      lines: current.lines.map((line) => ({
        ...line,
        state: 'same',
        short: short(line),
      })),
    }
  const before = new Map(previous.lines.map((line) => [line.productId, line]))
  const lines: ComparedLine[] = current.lines.map((line) => {
    const old = before.get(line.productId)
    if (!old) return { ...line, state: 'added', short: short(line) }
    const compared: ComparedLine = {
      ...line,
      state: 'same',
      short: short(line),
    }
    if (old.requestedQty !== line.requestedQty)
      compared.previousRequestedQty = old.requestedQty
    // Số giao chỉ có từ lúc xác nhận: lần đầu có số giao không tính là sửa, dòng giao thiếu được tô riêng.
    if (
      old.deliveredQty != null &&
      line.deliveredQty != null &&
      old.deliveredQty !== line.deliveredQty
    )
      compared.previousDeliveredQty = old.deliveredQty
    if (old.actualUnitPrice !== line.actualUnitPrice)
      compared.previousUnitPrice = old.actualUnitPrice
    if (
      compared.previousRequestedQty !== undefined ||
      compared.previousDeliveredQty !== undefined ||
      compared.previousUnitPrice !== undefined
    )
      compared.state = 'changed'
    return compared
  })
  const kept = new Set(current.lines.map((line) => line.productId))
  for (const line of previous.lines)
    if (!kept.has(line.productId))
      lines.push({ ...line, state: 'removed', short: false })
  return {
    customerChanged:
      (previous.customerId ?? null) !== (current.customerId ?? null),
    priceTypeChanged: previous.priceType !== current.priceType,
    discountChanged: rate(previous.discountRate) !== rate(current.discountRate),
    lines,
  }
}
