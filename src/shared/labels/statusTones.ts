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

/**
 * Đơn nhập hàng và việc kiểm nhận trên màn Đơn nhập hàng (Status trong PurchaseOrdersPage), cùng màu
 * .receiving-status--* cũ: chờ giao/được giao cam, đang nhận/đã gửi kết quả xanh, đã nhận đủ/đã xác nhận xanh lá.
 */
export const receivingStatusTones: Record<string, StatusTone> = {
  AWAITING_DELIVERY: 'warning',
  ASSIGNED: 'warning',
  RECEIVING: 'info',
  RESULT_SUBMITTED: 'info',
  FULLY_RECEIVED: 'success',
  CONFIRMED: 'success',
  DISCREPANCY_OPEN: 'danger',
  CANCELLED: 'muted',
}

/** Phiếu nhập (goodsReceiptStatusLabels), cùng màu bảng cũ của màn Phiếu nhập. */
export const goodsReceiptStatusTones: Record<string, StatusTone> = {
  ASSIGNED: 'warning',
  AWAITING_INSPECTION: 'warning',
  RESULT_SUBMITTED: 'info',
  AWAITING_CONFIRMATION: 'info',
  AWAITING_RECOUNT: 'danger',
  CONFIRMED: 'success',
  DONE: 'success',
  CANCELLED: 'muted',
}

/**
 * Yêu cầu bổ sung và lệnh điều chuyển (transferStatusLabels), cùng màu .tf-status-* cũ: chờ điều phối/chờ xuất cam,
 * đang chuyển xanh, đang xử lý chênh lệch đỏ, đã đóng xám; trạng thái chưa có màu riêng trước đây là xanh (info).
 */
export const transferStatusTones: Record<string, StatusTone> = {
  DRAFT: 'muted',
  AWAITING_COORDINATION: 'warning',
  IN_PROGRESS: 'info',
  AWAITING_DISPATCH: 'warning',
  IN_TRANSIT: 'info',
  RECONCILING: 'danger',
  CLOSED: 'muted',
  AWAITING_INSPECTION: 'warning',
  AWAITING_CONFIRMATION: 'info',
  AWAITING_RECOUNT: 'danger',
  INSPECTING: 'info',
  RESULT_SUBMITTED: 'info',
  CONFIRMED: 'success',
  OPEN: 'warning',
  RESOLVED: 'success',
}

/** Nhà cung cấp: đang giao dịch / ngừng giao dịch. */
export const supplierStatusTones: Record<string, StatusTone> = {
  ACTIVE: 'success',
  INACTIVE: 'muted',
}

/** Lô hàng (lotStates): còn hạn xanh, sắp hết hạn vàng, hết hạn đỏ như .stock-badge--* cũ. */
export const lotStateTones: Record<string, StatusTone> = {
  NO_EXPIRY: 'muted',
  OK: 'success',
  NEAR_EXPIRY: 'warning',
  EXPIRED: 'danger',
  DEPLETED: 'muted',
}

/** Phiếu kiểm kê (stockCountStatusLabels), cùng màu .count-status-* cũ. */
export const stockCountStatusTones: Record<string, StatusTone> = {
  DRAFT: 'muted',
  COUNTING: 'info',
  AWAITING_APPROVAL: 'warning',
  COMPLETED: 'success',
  CANCELLED: 'muted',
}

/** Yêu cầu kiểm kê của chủ cửa hàng: chờ tạo phiếu / đã tạo phiếu / đã hủy. */
export const stockCountRequestTones: Record<string, StatusTone> = {
  PENDING: 'warning',
  DONE: 'success',
  CANCELLED: 'muted',
}

/** Kỳ kho: đang mở / đã đóng. */
export const inventoryPeriodStatusTones: Record<string, StatusTone> = {
  OPEN: 'info',
  CLOSED: 'success',
}

/** Yêu cầu điều chỉnh (adjustmentStatuses), cùng màu .docs-status cũ. */
export const adjustmentStatusTones: Record<string, StatusTone> = {
  DRAFT: 'muted',
  PENDING: 'warning',
  APPROVED: 'warning',
  APPLIED: 'success',
  REJECTED: 'danger',
  WITHDRAWN: 'muted',
}

/** Phiếu thu (paymentStatusLabels). */
export const paymentStatusTones: Record<string, StatusTone> = {
  UNVERIFIED: 'warning',
  VERIFIED: 'success',
  REJECTED: 'danger',
}

/** Phụ tùng, nhóm phụ tùng, dòng xe: đang dùng / ngừng dùng. */
export const activeStatusTones: Record<string, StatusTone> = {
  ACTIVE: 'success',
  INACTIVE: 'muted',
}

/** Cửa hàng: đang hoạt động xanh lá, đang chuẩn bị xanh dương, ngừng hoạt động đỏ (như nhãn ở trang Tổng quan). */
export const storeStatusTones: Record<string, StatusTone> = {
  ACTIVE: 'success',
  PLANNED: 'info',
  INACTIVE: 'danger',
}

/** Tài khoản: hoạt động xanh lá, đã khóa đỏ, tạm khóa vàng. */
export const accountStateTones: Record<string, StatusTone> = {
  ACTIVE: 'success',
  LOCKED: 'danger',
  TEMPORARILY_LOCKED: 'warning',
}

/** Lịch sử phân quyền: cấp quyền xanh lá, thu quyền đỏ, còn lại xanh dương. */
export const permissionChangeTones: Record<string, StatusTone> = {
  ACCOUNT_CREATED: 'info',
  ROLE_CHANGED: 'info',
  STORE_CHANGED: 'info',
  PERMISSION_GRANTED: 'success',
  PERMISSION_REVOKED: 'danger',
}

/** Phiên bản quy tắc giá, quy tắc thuế: đang áp dụng / sắp áp dụng / đã thay. */
export const ruleStateTones: Record<string, StatusTone> = {
  ACTIVE: 'success',
  SCHEDULED: 'info',
  SUPERSEDED: 'muted',
}

/** Màu của một trạng thái; mã lạ (BE thêm trạng thái mới) thì xám. */
export function statusTone(
  tones: Record<string, StatusTone>,
  status: string | null | undefined,
): StatusTone {
  return (status && tones[status]) || 'muted'
}
