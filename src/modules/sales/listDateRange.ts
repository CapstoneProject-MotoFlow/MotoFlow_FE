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

/**
 * Ngày gửi lên GET /sales-orders. Tab Hoàn tất có ngày hoàn tất thì chỉ gửi ngày đó (không gửi ngày tạo);
 * còn lại như cũ: tab đã đóng lọc theo ngày tạo, tab khác không lọc ngày.
 */
export function salesDateFilter(
  tab: string,
  from: string,
  to: string,
  completedFrom: string,
  completedTo: string,
) {
  if (tab === 'COMPLETED' && (completedFrom || completedTo))
    return {
      byCompletion: true,
      createdFrom: '',
      createdTo: '',
      completedFrom,
      completedTo,
    }
  const closed = ['COMPLETED', 'CANCELLED'].includes(tab)
  return {
    byCompletion: false,
    createdFrom: closed ? from : '',
    createdTo: closed ? to : '',
    completedFrom: '',
    completedTo: '',
  }
}

/** Ghi chú lọc theo ngày hoàn tất (Owner, từ thẻ doanh thu): "Hoàn tất từ 01/12/2026 đến 12/12/2026"; "" khi không lọc. */
export function completedRangeNote(from: string, to: string) {
  const day = (iso: string) => iso.split('-').reverse().join('/')
  const parts = [from && 'từ ' + day(from), to && 'đến ' + day(to)].filter(
    Boolean,
  )
  return parts.length ? 'Hoàn tất ' + parts.join(' ') : ''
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
