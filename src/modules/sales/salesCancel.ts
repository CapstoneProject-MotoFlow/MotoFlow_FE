import type { OrderActions, OrderDeposit } from './salesApi'

/** Khách nhận lại cọc (hoàn) hay cửa hàng giữ cọc vì khách bỏ đơn. */
export type DepositChoice = 'REFUND' | 'KEEP'

const VERIFY_MESSAGE = 'Xác nhận đã hoàn tiền cho khách trước khi hủy.'

/** R3 UC-56 AF3: huỷ đơn chờ hàng còn cọc thì người bán phải chọn hoàn hay giữ cọc. */
export function needsDepositChoice(
  actions: Pick<OrderActions, 'cancelForfeitsDeposit'> | undefined,
  deposit: Pick<OrderDeposit, 'remaining'> | null | undefined,
): boolean {
  return !!actions?.cancelForfeitsDeposit && (deposit?.remaining ?? 0) > 0
}

export type CancelRefund = {
  amount: number
  paymentMethod: string
  transactionReference: string | null
  paidToCustomer: boolean
}

export type CancelInput = {
  reason: string
  /** Tiền đã thu của đơn (0 với đơn chờ hàng). */
  netPaid: number
  /** Cọc còn lại; chỉ dùng khi needsDeposit. */
  depositRemaining: number
  needsDeposit: boolean
  depositChoice: DepositChoice | null
  method: string
  /** Mã giao dịch đã cắt khoảng trắng; chuỗi rỗng là không có. */
  reference: string
  /** Checkbox "Đã trả tiền cho khách". */
  verified: boolean
}

export type CancelBody = { reason: string; refund: CancelRefund | null }

/**
 * Body của POST /sales-orders/{id}/cancel.
 * - Đơn chờ có cọc: chưa chọn → lỗi; giữ cọc → refund null; hoàn cọc → refund = toàn bộ cọc còn lại.
 * - Huỷ đơn thường: như cũ, hoàn đúng số đã thu khi đã thu tiền.
 */
export function cancelBody(
  input: CancelInput,
): { body: CancelBody } | { error: string } {
  const reference = input.reference.trim() || null
  if (input.needsDeposit) {
    if (input.depositChoice == null)
      return { error: 'Chọn hoàn cọc hoặc giữ cọc.' }
    if (input.depositChoice === 'KEEP')
      return { body: { reason: input.reason, refund: null } }
    if (!input.verified) return { error: VERIFY_MESSAGE }
    if (input.method === 'BANK_TRANSFER' && !reference)
      return { error: 'Nhập mã giao dịch chuyển khoản.' }
    return {
      body: {
        reason: input.reason,
        refund: {
          amount: input.depositRemaining,
          paymentMethod: input.method,
          transactionReference: reference,
          paidToCustomer: true,
        },
      },
    }
  }
  if (input.netPaid > 0 && !input.verified) return { error: VERIFY_MESSAGE }
  return {
    body: {
      reason: input.reason,
      refund:
        input.netPaid > 0
          ? {
              amount: input.netPaid,
              paymentMethod: input.method,
              transactionReference: reference,
              paidToCustomer: input.verified,
            }
          : null,
    },
  }
}

/** Thông báo sau khi huỷ đơn chờ có cọc; `formattedRemaining` là số tiền đã định dạng. */
export function cancelDepositNotice(
  choice: DepositChoice,
  formattedRemaining: string,
): string {
  return choice === 'REFUND'
    ? 'Đã hủy đơn và hoàn cọc ' + formattedRemaining + '.'
    : 'Đã hủy đơn, cửa hàng giữ cọc ' + formattedRemaining + '.'
}
