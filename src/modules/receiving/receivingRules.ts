export type WorkReceipt = {
  id: number
  purchaseOrderId: number
  status: string
  assigneeName: string | null
  deliveryDocumentNo: string | null
}

export function receiptWork(receipts: WorkReceipt[], orderId: number) {
  const matches = receipts.filter(
    (receipt) => receipt.purchaseOrderId === orderId,
  )
  return (
    matches.find((receipt) => receipt.status === 'AWAITING_CONFIRMATION') ??
    matches.find(
      (receipt) =>
        ['AWAITING_INSPECTION', 'AWAITING_RECOUNT'].includes(receipt.status) &&
        !receipt.assigneeName,
    )
  )
}

export function inspectionQuantitiesValid(values: number[]) {
  const [document, delivered, wrong, damaged] = values
  return (
    values.length === 4 &&
    values.every(
      (value) => Number.isInteger(value) && value >= 0 && value <= 1_000_000,
    ) &&
    wrong + damaged <= delivered &&
    document >= 0
  )
}

export const inspectionCountFields = [
  ['documentQty', 'Số lượng trên chứng từ'],
  ['deliveredQty', 'Thực giao'],
  ['wrongItemQty', 'Giao sai'],
  ['damagedQty', 'Hư hỏng'],
] as const

export const inspectionResultFields = [
  ['passedQty', 'Đạt'],
  ['shortQty', 'Thiếu'],
  ['excessQty', 'Thừa'],
] as const

export function inspectionResult(values: string[], expectedQty: number) {
  if (values.some((value) => value.trim() === '')) return null
  const quantities = values.map(Number)
  if (!inspectionQuantitiesValid(quantities)) return null
  const [documentQty, deliveredQty, wrongItemQty, damagedQty] = quantities
  const passedQty = deliveredQty - wrongItemQty - damagedQty
  return {
    documentQty,
    deliveredQty,
    wrongItemQty,
    damagedQty,
    passedQty,
    // BR-24: thiếu = chứng từ − thực giao; hàng giao sai đã tính ở cột Sai.
    shortQty: Math.max(documentQty - deliveredQty, 0),
    // BR-67: the order or replacement case determines how much passed stock is still needed.
    excessQty: Math.max(passedQty - expectedQty, 0),
  }
}

/** MSG389: ngày sản xuất phải trước hôm nay (so sánh chuỗi YYYY-MM-DD, không qua Date). */
export function manufactureDateError(
  manufactureDate: string,
  today: string,
): string | null {
  return manufactureDate && manufactureDate >= today
    ? 'Ngày sản xuất phải trước ngày hôm nay.'
    : null
}

/**
 * MSG388: hạn dùng đã qua mà số "Đạt" (thực giao trừ sai và hư hỏng) vẫn còn dương thì không
 * được nhận vào kho — phải ghi số đó vào cột Hư hỏng để trả nhà cung cấp.
 */
export function expiredGoodsError(
  expiryDate: string | null | undefined,
  today: string,
  goodQty: number,
): string | null {
  return expiryDate && expiryDate < today && goodQty > 0
    ? 'Hàng đã hết hạn, không được nhận vào kho. Ghi số này vào cột hư hỏng để trả nhà cung cấp.'
    : null
}

export function receiptDateLimits(now = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0')
  const date = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
  ].join('-')
  return {
    date,
    dateTime: date + 'T' + pad(now.getHours()) + ':' + pad(now.getMinutes()),
  }
}

export function receiptDatesInFuture(
  documentDate: string,
  arrivedAt: string,
  now = new Date(),
) {
  const limits = receiptDateLimits(now)
  return documentDate > limits.date || arrivedAt > limits.dateTime
}

/** Một dòng của form đơn nhập hàng khi kiểm trước khi gửi. */
export type PurchaseOrderFormLine = {
  /** Cách gọi dòng trong câu báo, ví dụ "dòng 2" hoặc "của BUG-NGK-CPR9". */
  label: string
  /** undefined: dòng đã có sẵn phụ tùng (popup); 0 hoặc NaN: chưa chọn phụ tùng. */
  productId?: number
  quantity: string
  price: string
  /** Popup chuyển mua cho nhập 0 để bỏ dòng, tối đa là số còn thiếu. */
  allowZero?: boolean
  maxQuantity?: number
}

const purchaseNumber = new Intl.NumberFormat('vi-VN')

/**
 * Nháp cũng cần NCC, kho và ≥1 dòng (D2): BE chặn nháp thiếu, nên kiểm trước để báo đúng ô còn thiếu.
 */
export function purchaseDraftFormError(form: {
  supplier: boolean
  store: boolean
  lineCount: number
}) {
  if (!form.supplier) return 'Vui lòng chọn nhà cung cấp.'
  if (!form.store) return 'Vui lòng chọn kho nhận.'
  if (!form.lineCount) return 'Vui lòng thêm ít nhất một phụ tùng.'
  return ''
}

/**
 * Mục 1 (PM 19/11): popup "Lập đơn nhập hàng" (từ yêu cầu bổ sung) và màn "Tạo đơn nhập hàng" báo cùng một kiểu
 * câu, chỉ đúng ô còn thiếu hoặc sai, thay cho câu chung hoặc bong bóng của trình duyệt. Hợp lệ thì trả chuỗi rỗng.
 */
export function purchaseOrderFormError(form: {
  supplier: boolean
  store: boolean
  lines: PurchaseOrderFormLine[]
}) {
  const missing = purchaseDraftFormError({
    supplier: form.supplier,
    store: form.store,
    lineCount: form.lines.length,
  })
  if (missing) return missing
  for (const line of form.lines) {
    if (line.productId !== undefined && !(line.productId > 0))
      return `Vui lòng chọn phụ tùng ${line.label}.`
    if (line.quantity.trim() === '')
      return `Vui lòng nhập số lượng ${line.label}.`
    const min = line.allowZero ? 0 : 1
    const max = line.maxQuantity ?? 1_000_000
    const quantity = Number(line.quantity)
    if (!Number.isInteger(quantity) || quantity < min || quantity > max)
      return `Số lượng ${line.label} phải là số nguyên từ ${min} đến ${purchaseNumber.format(max)}.`
    if (quantity === 0) continue
    if (line.price.trim() === '') return `Vui lòng nhập giá nhập ${line.label}.`
    const price = Number(line.price)
    if (!Number.isSafeInteger(price) || price < 1 || price > 10_000_000_000)
      return `Giá nhập ${line.label} phải từ 1 đến 10.000.000.000 ₫.`
  }
  if (form.lines.every((line) => Number(line.quantity) === 0))
    return 'Vui lòng nhập số lượng mua cho ít nhất một phụ tùng.'
  return ''
}

/** Số dòng hàng thừa chưa chọn Chấp nhận/Từ chối. */
export function excessUndecidedCount(
  rows: { id: number }[],
  decisions: Record<number, string>,
) {
  return rows.filter((row) => !decisions[row.id]).length
}

/**
 * W-02 (R3 UC-45): Owner chấp nhận hoặc từ chối từng dòng hàng thừa; từ chối bắt buộc có lý do (BE trả 400 nếu thiếu).
 * Trả body gửi POST excess-decision, hoặc câu lỗi nếu có dòng từ chối thiếu lý do.
 */
export function excessDecisionBody(
  rows: { id: number }[],
  decisions: Record<number, string>,
  reasons: Record<number, string>,
):
  | string
  | { lines: { lineId: number; decision: string; reason: string | null }[] } {
  const lines: { lineId: number; decision: string; reason: string | null }[] =
    []
  for (const row of rows) {
    const decision = decisions[row.id] ?? ''
    const reason = (reasons[row.id] ?? '').trim()
    if (!decision) return 'Còn dòng chưa chọn cách xử lý.'
    if (decision === 'REJECTED' && !reason)
      return 'Vui lòng nhập lý do không nhận phần hàng thừa.'
    lines.push({
      lineId: row.id,
      decision,
      reason: decision === 'REJECTED' ? reason : null,
    })
  }
  return { lines }
}
