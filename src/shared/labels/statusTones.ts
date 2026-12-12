/**
 * File: shared/labels/statusTones.ts
 * Loại: THÀNH PHẦN / XỬ LÝ HỖ TRỢ — không phải màn hình độc lập.
 * Công dụng: Màu nhãn trạng thái trên trang danh sách (plan đồng bộ giao diện 11/12, D2). Quy ước chung:
 * xong = success, cần người xử lý = warning, đang chạy theo quy trình = info, lỗi/trễ = danger, nháp/đã hủy = muted.
 * Trạng thái đã có màu riêng ở màn chi tiết hoặc trên màn cũ thì giữ màu đó, để danh sách và chi tiết cùng màu.
 * Mỗi loại chứng từ một map, cùng khóa với map nhãn trong status.ts.
 */
import type { StatusTone } from '../ui/list/ListLayout'

/** Đơn bán (SO): cùng màu với nhãn trạng thái ở màn chi tiết đơn (.sales-status-*). */
export const salesOrderStatusTones: Record<string, StatusTone> = {
  DRAFT: 'muted',
  AWAITING_STOCK: 'warning',
  AWAITING_PICKING: 'info',
  PICKED: 'info',
  CONFIRMED: 'info',
  COMPLETED: 'success',
  CANCELLED: 'danger',
}

/** Đơn chờ hàng (Nhu cầu theo cửa hàng, WaitingState). */
export const unmetDemandStateTones: Record<string, StatusTone> = {
  WAITING: 'warning',
  READY: 'success',
  RELEASED: 'info',
  CANCELLED: 'muted',
}

/** Mua chịu của khách (creditStatusLabels). */
export const customerCreditTones: Record<string, StatusTone> = {
  ELIGIBLE: 'success',
  NOT_GRANTED: 'muted',
  REVOKED: 'danger',
}

/** Màu của một trạng thái; mã lạ (BE thêm trạng thái mới) thì xám. */
export function statusTone(
  tones: Record<string, StatusTone>,
  status: string | null | undefined,
): StatusTone {
  return (status && tones[status]) || 'muted'
}
