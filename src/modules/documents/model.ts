import {
  goodsReceiptStatusLabels,
  paymentStatusLabels,
  salesOrderStatusLabels,
  transferStatusLabels,
} from '../../shared/labels/status'
import type { DocumentLink } from './types'
import {
  adjustmentStatusTones,
  goodsReceiptStatusTones,
  paymentStatusTones,
  salesOrderStatusTones,
  statusTone,
  transferStatusTones,
} from '../../shared/labels/statusTones'
import type { StatusTone } from '../../shared/ui/list'

export const documentTypes = {
  SALES_ORDER: 'Đơn bán',
  GOODS_RECEIPT: 'Phiếu nhập kho',
  TRANSFER_ORDER: 'Lệnh điều chuyển',
  PAYMENT: 'Phiếu thu',
  ADJUSTMENT: 'Yêu cầu điều chỉnh',
}

export const printForms = {
  SALES_INVOICE: 'Phiếu bán hàng',
  STOCK_ISSUE_NOTE: 'Phiếu xuất kho',
  GOODS_RECEIPT_NOTE: 'Phiếu nhập kho',
  PAYMENT_RECEIPT: 'Phiếu thu / hoàn tiền',
  ADJUSTMENT_NOTE: 'Phiếu điều chỉnh',
}

export const adjustmentTypes: Record<string, string> = {
  STOCK_LOSS: 'Ghi giảm tồn kho',
  DOCUMENT_CORRECTION: 'Sửa chứng từ',
}

export const adjustmentStatuses: Record<string, string> = {
  DRAFT: 'Nháp',
  PENDING: 'Chờ chủ cửa hàng duyệt',
  APPROVED: 'Đã duyệt, chờ áp dụng',
  APPLIED: 'Đã áp dụng',
  REJECTED: 'Đã từ chối',
  WITHDRAWN: 'Đã rút',
}

export const historyLabels: Record<string, string> = {
  SALES_ORDER_CREATED: 'Đã tạo đơn bán',
  SALES_ORDER_VERSIONED: 'Đã cập nhật đơn bán',
  SALES_ORDER_PICKED: 'Đã soạn hàng',
  SALES_ORDER_CONFIRMED: 'Đã xác nhận đơn bán',
  SALES_ORDER_COMPLETED: 'Đã hoàn tất đơn bán',
  SALES_ORDER_CANCELLED: 'Đã hủy đơn bán',
  SALES_ORDER_EINVOICE_EXPORTED: 'Đã xuất HĐĐT',
  SALES_ORDER_EINVOICE_BATCHED: 'Đã gom vào file HĐĐT khách lẻ',
  SALES_ORDER_EINVOICE_REEXPORTED: 'Đã xuất lại HĐĐT',
  GOODS_RECEIPT_CREATED: 'Đã tạo phiếu nhập',
  GOODS_RECEIPT_RECOUNT: 'Đã yêu cầu kiểm đếm lại',
  GOODS_RECEIPT_SUBMITTED: 'Đã gửi phiếu nhập',
  GOODS_RECEIPT_CONFIRMED: 'Đã xác nhận phiếu nhập',
  TRANSFER_ORDER_CREATED: 'Đã tạo lệnh điều chuyển',
  TRANSFER_ORDER_DISPATCHED: 'Đã xuất kho điều chuyển',
  TRANSFER_ORDER_CLOSED: 'Đã đóng lệnh điều chuyển',
  TRANSFER_EXTRA_DISPATCH_CONFIRMED: 'Đã xác nhận xuất bổ sung',
  TRANSFER_RECEIPT_ARRIVED: 'Đã ghi nhận hàng đến',
  TRANSFER_RECEIPT_CONFIRMED: 'Đã xác nhận phiếu nhận điều chuyển',
  TRANSFER_DISCREPANCY_ACKNOWLEDGED: 'Đã gửi yêu cầu đối soát sai lệch',
  TRANSFER_RECONCILIATION_CONFIRMED: 'Đã xác nhận đối soát sai lệch',
  TRANSFER_WRONG_ITEM_RETURNED: 'Đã gửi hoàn trả hàng giao sai',
  TRANSFER_WRONG_ITEM_CONFIRMED: 'Đã xác nhận xử lý hàng giao sai',
  TRANSFER_WRONG_ITEM_REDISPATCHED: 'Kho gửi đã xác nhận xuất bù đúng mã',
  TRANSFER_WRONG_ITEM_RETURN_CONFIRMED: 'Đã xác nhận hoàn trả hàng giao sai',
  TRANSFER_WRONG_ITEM_RECEIVED: 'Đã nhận hàng giao sai thành phụ tùng',
  TRANSFER_WRONG_ITEM_RECORDED: 'Đã ghi nhận hàng giao sai',
  TRANSFER_WRONG_ITEM_REJECTED: 'Đã từ chối kết quả xử lý hàng giao sai',
  TRANSFER_WRONG_ITEM_RETURN_REJECTED: 'Đã từ chối nhận hàng giao sai trả về',
  TRANSFER_ORDER_DISPATCH_PREPARED: 'Đã ghi số hàng chuẩn bị xuất',
  TRANSFER_RETURN_ARRIVED: 'Đã ghi nhận hàng trả về kho xuất',
  TRANSFER_DISCREPANCY_DECIDED: 'Đã quyết định xử lý sai lệch',
  TRANSFER_RECEIVER_MISCOUNT: 'Đã ghi nhận bên nhận đếm sai',
  TRANSFER_RECONCILIATION_REQUESTED: 'Đã yêu cầu đối soát sai lệch',
  TRANSFER_IN: 'Nhập hàng điều chuyển',
  SALES_ORDER_EXPECTED_DATE_CHANGED: 'Đã đổi ngày dự kiến có hàng',
  SALES_ORDER_DEPOSIT_EXPIRY_CHANGED: 'Đã đổi hạn giữ cọc',
  OPENING_DEBT_RECORDED: 'Đã ghi nợ đầu kỳ',
  CORRECTION_VALUES: 'Đã ghi các giá trị cần sửa',
  SALES_ORDER_PAYMENT_REJECTED: 'Đã từ chối khoản thanh toán',
  DEBT_PAYMENT_RECORDED: 'Đã ghi nhận thu nợ',
  PAYMENT_REALLOCATED: 'Đã phân bổ lại khoản thu',
  ADJUSTMENT_CREATED: 'Đã tạo đề nghị điều chỉnh',
  ADJUSTMENT_SUBMITTED: 'Đã gửi đề nghị điều chỉnh',
  ADJUSTMENT_APPROVED: 'Đã duyệt đề nghị điều chỉnh',
  ADJUSTMENT_REJECTED: 'Đã từ chối đề nghị điều chỉnh',
  ADJUSTMENT_APPLIED: 'Đã áp dụng điều chỉnh',
  ADJUSTMENT_WITHDRAWN: 'Đã rút đề nghị điều chỉnh',
  CREATED: 'Đã tạo',
  SUBMITTED: 'Đã gửi duyệt',
  VERSIONED: 'Đã cập nhật phiên bản',
  PICKER_ASSIGNED: 'Đã giao lấy hàng',
  PICKED: 'Đã lấy hàng',
  RECORDED: 'Đã ghi nhận',
  VERIFIED: 'Đã xác minh',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Đã hoàn tất',
  CANCELLED: 'Đã hủy',
  DISPATCHED: 'Đã xuất kho',
  EXTRA_DISPATCHED: 'Đã xuất bổ sung',
  CLOSED: 'Đã đóng',
  ...adjustmentStatuses,
}

export type DocumentType = keyof typeof documentTypes
export type PrintForm = keyof typeof printForms

const statuses: Record<DocumentType, Record<string, string>> = {
  SALES_ORDER: salesOrderStatusLabels,
  GOODS_RECEIPT: goodsReceiptStatusLabels,
  TRANSFER_ORDER: transferStatusLabels,
  PAYMENT: paymentStatusLabels,
  ADJUSTMENT: adjustmentStatuses,
}

export function documentStatus(type: DocumentType, status: string) {
  return statuses[type][status] ?? status
}

const statusTones: Record<DocumentType, Record<string, StatusTone>> = {
  SALES_ORDER: salesOrderStatusTones,
  GOODS_RECEIPT: goodsReceiptStatusTones,
  TRANSFER_ORDER: transferStatusTones,
  PAYMENT: paymentStatusTones,
  ADJUSTMENT: adjustmentStatusTones,
}

/** Màu badge trạng thái theo loại chứng từ (danh sách Tra cứu chứng từ). */
export function documentStatusTone(type: DocumentType, status: string) {
  return statusTone(statusTones[type] ?? {}, status)
}

export function isDocumentType(type?: string): type is DocumentType {
  return !!type && Object.hasOwn(documentTypes, type)
}

// Giữ riêng với paymentTypeLabels của print/PrintSheetStandard.tsx (cách gọi trên phiếu in trang trọng
// hơn): model.ts chỉ là logic thuần, không kéo theo JSX, để còn kiểm bằng tệp .mjs đơn giản.
const recordTypeLabels: Record<string, string> = {
  ...documentTypes,
  ORDER_PAYMENT: 'Thanh toán đơn bán',
  DEBT_PAYMENT: 'Thu nợ',
  SUPPLIER_DELIVERY: 'Nhận từ nhà cung cấp',
  TRANSFER_IN: 'Nhận hàng điều chuyển',
  RETURN_TO_SOURCE: 'Hàng trả về kho xuất',
  DISCREPANCY_CASE: 'Hồ sơ sai lệch',
  DEPOSIT: 'Tiền cọc',
  DEPOSIT_PAYMENT: 'Thu tiền cọc',
  DEPOSIT_FORFEIT: 'Mất cọc',
  DEPOSIT_REFUND: 'Trả lại tiền cọc',
  REFUND: 'Hoàn tiền',
  RECEIVABLE: 'Khoản nợ',
  PURCHASE_ORDER: 'Đơn nhập hàng',
  GOODS_RECEIPT_NOTE: 'Phiếu nhập kho',
  REPLENISHMENT_REQUEST: 'Yêu cầu bổ sung hàng',
  ADJUSTMENT_REQUEST: 'Yêu cầu điều chỉnh',
}

/**
 * Chữ hiện cho một "Chứng từ gốc"/"Bản ghi phát sinh": số chứng từ (number) khi BE có, hoặc tên loại
 * tiếng Việt khi không (BE trả lại chính mã loại trong number, ví dụ "ORDER_PAYMENT", lúc không có số
 * chứng từ riêng — không hiện mã thô đó, và không để trống khi number rỗng).
 */
export function recordLabel(record: DocumentLink) {
  if (record.number && record.number !== record.recordType) return record.number
  return recordTypeLabels[record.recordType] ?? record.recordType
}

/** Dòng phụ cạnh số: BE trả mã loại thu trong note (ví dụ "DEBT_PAYMENT"); không có note thì hiện tên loại bản ghi. */
export function recordNote(record: DocumentLink) {
  if (record.note) return recordTypeLabels[record.note] ?? record.note
  return record.number?.startsWith('#')
    ? recordTypeLabels[record.recordType]
    : undefined
}

export function documentPath(type: DocumentType, id: number | string) {
  return '/documents/' + type + '/' + id
}

export function adjustmentPath(id: number) {
  return '/adjustments/' + id
}

export function validId(id?: string) {
  return !!id && /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id))
}

export function dateWindow(days: number) {
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date())
  const start = new Date(today + 'T00:00:00Z')
  start.setUTCDate(start.getUTCDate() - days + 1)
  return { from: start.toISOString().slice(0, 10), to: today }
}

export function pageIndex(value: string | null) {
  const page = Number(value)
  return Number.isSafeInteger(page) && page >= 0 ? page : 0
}

export function workPath(type: string, id: number) {
  switch (type) {
    case 'SALES_ORDER':
      return '/sales-orders/' + id
    case 'PURCHASE_ORDER':
      return '/purchase-orders/' + id
    case 'GOODS_RECEIPT_NOTE':
      return '/goods-receipt-notes/' + id
    case 'TRANSFER_ORDER':
      return '/transfer-orders/' + id
    case 'REPLENISHMENT_REQUEST':
      return '/replenishment-requests/' + id
    case 'ADJUSTMENT':
    case 'ADJUSTMENT_REQUEST':
      return adjustmentPath(id)
  }
}
