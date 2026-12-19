import type { DepositStatus } from './salesApi'

/** Ngày hôm nay (YYYY-MM-DD) theo giờ Việt Nam, không phụ thuộc múi giờ của máy. */
export function todayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(now)
}

/** Cộng số ngày vào ngày YYYY-MM-DD bằng toán học UTC thuần (không parse theo giờ địa phương). */
export function addDaysIso(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10)
}

/** Chuỗi tiền do người dùng nhập ("1.500.000 đ", "1,500,000") thành số nguyên VND; không hợp lệ → null. */
export function parseMoney(text: string): number | null {
  const digits = text.replace(/[.,\s₫đĐ]/g, '')
  if (!/^\d+$/.test(digits)) return null
  const value = Number(digits)
  return Number.isSafeInteger(value) ? value : null
}

const MAX_DEPOSIT = 100_000_000_000

/**
 * PM 22/11 + BE #98: một lần cọc nhận cả tiền mặt và chuyển khoản, giống màn thu tiền.
 * Ô trống = 0. Không còn "Tiền khách đưa" và ô "Đã nhận đủ": số ghi là số đã nhận.
 */
export type SplitDepositInput = {
  cash: string
  transfer: string
  reference: string
  expiresOn: string
}

/** Tổng cọc của hai ô; ô trống hoặc không hợp lệ tính là 0. */
export function splitDepositTotal(d: Pick<SplitDepositInput, 'cash' | 'transfer'>) {
  return (parseMoney(d.cash) ?? 0) + (parseMoney(d.transfer) ?? 0)
}

/** Kiểm tra như recordSplitDeposit (MSG333, MSG390). Mã giao dịch là tùy chọn. */
export function validateSplitDeposit(
  d: SplitDepositInput,
  today: string,
  opts: {
    requireExpiry: boolean
    /** deposit.remaining + deposit.unverified của đơn (chưa cộng khoản đang nhập). */
    depositHeld?: number
    /** Tổng tiền đơn (order.total), giống BE so sánh — không phải số còn phải trả. */
    orderTotal?: number
  },
): string | null {
  const cash = parseMoney(d.cash) ?? 0
  const transfer = parseMoney(d.transfer) ?? 0
  if (cash + transfer <= 0)
    return 'Vui lòng nhập số tiền mặt hoặc tiền chuyển khoản lớn hơn 0.'
  if (cash > MAX_DEPOSIT || transfer > MAX_DEPOSIT)
    return 'Mỗi khoản cọc không được vượt 100.000.000.000 đ.'
  if (transfer > 0 && d.reference.trim().length > 100)
    return 'Mã giao dịch tối đa 100 ký tự.'
  // MSG390: tổng cọc (đã xác minh + chờ xác minh + lần này) phải nhỏ hơn tổng tiền đơn.
  if (
    opts.depositHeld != null &&
    opts.orderTotal != null &&
    opts.depositHeld + cash + transfer >= opts.orderTotal
  )
    return (
      'Tiền cọc phải nhỏ hơn tổng tiền đơn (' +
      opts.orderTotal.toLocaleString('vi-VN') +
      ' ₫).'
    )
  if (opts.requireExpiry) {
    if (!d.expiresOn) return 'Vui lòng chọn hạn cọc.'
    if (d.expiresOn <= today) return 'Hạn cọc phải sau hôm nay.'
  }
  return null
}

/** Body của POST /sales-orders/{id}/deposits/split (BE #98, DepositSplitRequest). */
export type DepositSplitRequest = {
  cashAmount: number
  transferAmount: number
  transactionReference: string | null
  depositExpiresOn?: string
  expectedDepositRecorded: number
  evidence: []
}

export function depositSplitPayload(
  d: SplitDepositInput,
  expectedDepositRecorded: number,
  opts: { withExpiry: boolean },
): DepositSplitRequest {
  const transfer = parseMoney(d.transfer) ?? 0
  return {
    cashAmount: parseMoney(d.cash) ?? 0,
    transferAmount: transfer,
    transactionReference: transfer > 0 ? d.reference.trim() || null : null,
    ...(opts.withExpiry ? { depositExpiresOn: d.expiresOn } : {}),
    expectedDepositRecorded,
    evidence: [],
  }
}

function vnd(amount: number) {
  return (
    new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(
      amount,
    ) + ' đ'
  )
}

/**
 * Nhãn cọc trên danh sách đơn. Chỉ dựa vào depositStatus/depositRemaining do BE trả về;
 * danh sách không có số tiền đã mất cọc nên nhãn "Mất cọc" không kèm số tiền.
 */
export function depositBadge(row: {
  status?: string
  depositStatus?: string | null
  depositRemaining?: number | null
}): { text: string; tone: 'info' | 'danger' | 'muted' } | null {
  switch (row.depositStatus) {
    case 'ACTIVE':
      return row.depositRemaining != null && row.depositRemaining > 0
        ? { text: 'Đã cọc ' + vnd(row.depositRemaining), tone: 'info' }
        : null
    case 'EXPIRED':
      return { text: 'Quá hạn cọc', tone: 'danger' }
    case 'FORFEITED':
      return { text: 'Mất cọc', tone: 'muted' }
    default:
      return null
  }
}

export const depositStatusLabels: Record<DepositStatus, string> = {
  NONE: 'Không có cọc',
  ACTIVE: 'Đang giữ cọc',
  EXPIRED: 'Quá hạn cọc',
  FORFEITED: 'Đã mất cọc',
  SETTLED: 'Đã dùng hết cọc',
}

/**
 * Mã đơn chờ để ghi cọc sau khi tạo đơn: lấy từ `split` (BE #79), hoặc chính đơn nếu đơn tạo ra là đơn chờ.
 * Không có đơn chờ thì null (không có gì để ghi cọc).
 */
export function depositTarget(result: {
  id: number
  status: string
  split?: { waitingOrderId: number | null } | null
}): number | null {
  return (
    result.split?.waitingOrderId ??
    (result.status === 'AWAITING_STOCK' ? result.id : null)
  )
}

/** SettlementResult: cash first, transfer second; paymentId is the legacy last receipt. */
export type DepositResult = { paymentId: number; paymentIds?: number[] }

export type DepositRoute = { to: string; notice?: string }

/**
 * Điểm đến sau khi thử ghi cọc: đã xác minh → in phiếu thu; chưa xác minh hoặc lỗi → chi tiết đơn chờ kèm thông báo.
 */
export function afterDepositRoute(
  outcome:
    | ({ ok: true; verified: boolean; mixed?: boolean } & DepositResult)
    | { ok: false; message: string },
  waitingId: number,
): DepositRoute {
  if (!outcome.ok) {
    return {
      to: '/sales-orders/' + waitingId,
      notice:
        'Đơn đã tạo nhưng chưa ghi nhận được cọc: ' +
        outcome.message +
        '. Vui lòng thu cọc ở chi tiết đơn.',
    }
  }
  if (outcome.verified) {
    const ids = outcome.paymentIds?.length ? outcome.paymentIds : [outcome.paymentId]
    if (
      (outcome.mixed && ids.length !== 2) ||
      ids.length > 2 ||
      ids.some((id) => !Number.isSafeInteger(id) || id <= 0) ||
      new Set(ids).size !== ids.length
    ) {
      return {
        to: '/sales-orders/' + waitingId,
        notice: 'Đã ghi nhận cọc nhưng chưa đủ thông tin để in. Kiểm tra phiếu thu trong đơn, không thu lại.',
      }
    }
    const to = '/documents/PAYMENT/' + ids[0] + '/print'
    return { to: ids.length === 2 ? to + '?transferReceipt=' + ids[1] + '&order=' + waitingId : to }
  }
  return {
    to: '/sales-orders/' + waitingId,
    notice:
      'Đã ghi nhận cọc, chờ xác minh. In phiếu thu tiền cọc sau khi xác minh.',
  }
}
