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

/** YYYY-MM-DD + số ngày, cộng trực tiếp trên số năm/tháng/ngày — không qua chuỗi Date để tránh lệch múi giờ. */
export function plusDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d + days)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** MSG178: hạn trả tối thiểu hôm nay + 1 tuần. */
export function minCreditDueDate(todayIso: string) {
  return plusDays(todayIso, 7)
}

/** Câu báo tại ô hạn trả khi chọn ngày sớm hơn hạn tối thiểu. */
export function creditDueDateMessage(minIso: string) {
  return (
    'Hạn trả phải từ ' +
    minIso.split('-').reverse().join('/') +
    ' trở đi (ít nhất 1 tuần).'
  )
}
