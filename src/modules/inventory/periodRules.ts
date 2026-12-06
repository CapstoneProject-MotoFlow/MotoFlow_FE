const closeReasons: Record<string, string> = {
  MSG294: 'phải đóng kỳ mở cũ nhất trước',
  MSG295: 'còn phiếu kiểm kê đang làm hoặc chờ duyệt',
  MSG296: 'kỳ đã đóng',
  MSG297: 'tháng chưa kết thúc',
}

/** Đổi mã thông báo BE (reason của xem trước đóng kỳ) thành lý do hiển thị. */
export function periodCloseReason(code: string | null | undefined): string {
  return (code && closeReasons[code]) || 'cần xử lý điều kiện trước'
}
