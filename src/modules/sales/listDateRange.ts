import { addDaysIso } from './salesDeposit'

/**
 * Ô ngày hiển thị của tab Hoàn tất và Đã hủy đơn bán. BE (SalesOrderServiceImpl.list): để trống cả hai là hôm nay,
 * chỉ có "Từ" là từ ngày đó đến hôm nay, chỉ có "Đến" là đúng ngày đó.
 */
export function shownSalesRange(
  from: string,
  to: string,
  today: string,
): { from: string; to: string } {
  if (!from && !to) return { from: today, to: today }
  if (!from) return { from: to, to }
  if (!to) return { from, to: from > today ? from : today }
  return { from, to }
}

/** Ô ngày hiển thị của tab 30 ngày: để trống "Đến" là hôm nay, để trống "Từ" là Đến − (days − 1). */
export function shownRecentRange(
  from: string,
  to: string,
  days: number,
  today: string,
): { from: string; to: string } {
  const end = to || today
  return { from: from || addDaysIso(end, 1 - days), to: end }
}
