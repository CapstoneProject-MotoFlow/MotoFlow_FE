/**
 * R3 UC-61 AF5 + V-04: ghi nợ bị chặn (MSG171, hết hàng còn hạn) vẫn giữ tiền trả trước.
 * Trả về thông báo khi tiền trả trước đã được giữ, null khi phải giữ hành vi cũ.
 */
export function creditKeptPrepaymentNotice(
  code: string | undefined,
  prepaid: number,
  message: string,
): string | null {
  if (code !== 'MSG171' || prepaid <= 0) return null
  return 'Đã ghi nhận tiền trả trước. Chưa ghi nợ: ' + message
}
