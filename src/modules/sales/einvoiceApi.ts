/**
 * File: modules/sales/einvoiceApi.ts
 * Loại: API / DỮ LIỆU — không phải màn hình.
 * Công dụng: Gọi API xuất dữ liệu HĐĐT của đơn bán (đường A: người mua có MST). MotoFlow không phát hành hóa đơn,
 * BE chỉ trả dữ liệu để kế toán nhập sang MISA.
 */
import axiosClient from '../../shared/api/axiosClient'

export type EInvoiceLine = {
  no: number
  productId: number
  sku: string
  partName: string
  unit: string
  quantity: number
  unitPrice: number
  amount: number
}

/** Dữ liệu xuất HĐĐT của một đơn (GET /sales-orders/{id}/einvoice). */
export type EInvoiceData = {
  orderId: number
  storeId: number
  /** ISO LocalDateTime */
  completedAt: string
  seller: {
    taxCode: string | null
    storeName: string
    businessLocationCode: string | null
    address: string | null
    phone: string | null
  }
  buyerType: 'COMPANY' | 'CONSUMER' | null
  buyer: {
    name: string | null
    taxCode: string | null
    address: string | null
    contact: string | null
    phone: string | null
    email: string | null
  }
  /** true: buyer là dữ liệu điền sẵn (hồ sơ khách/đơn), chưa lưu. */
  prefilled: boolean
  paymentMethod: 'TM' | 'CK' | 'TM/CK'
  /** % GTGT, chỉ để tham khảo. */
  vatRate: number | null
  lines: EInvoiceLine[]
  total: number
  exportCount: number
  lastExportedAt: string | null
  lastExportedById: number | null
  lastExportedBy: string | null
  batch: { id: number; dateFrom: string; dateTo: string } | null
  openCorrection: boolean
  correctedAfterExport: boolean
}

export type EInvoiceBuyerInput = {
  name: string
  taxCode: string
  address: string
  contact?: string
  phone?: string
  email?: string
  reason?: string
}

export type EInvoiceField =
  'name' | 'taxCode' | 'address' | 'contact' | 'phone' | 'email'

export type EInvoiceCause = 'BUYER_CHANGED' | 'CORRECTED' | 'MOVED_FROM_BATCH'

/** Kết quả lưu (PUT): data là dữ liệu mới nhất sau khi lưu. */
export type EInvoiceExport = {
  data: EInvoiceData
  /** false: không có gì đổi, chỉ tải lại file (không tăng số lần xuất). */
  counted: boolean
  changedFields: EInvoiceField[]
  causes: EInvoiceCause[]
  /** MSG381: đơn vốn nằm trong file khách lẻ, hiện cho người dùng sau khi lưu. */
  warning: string | null
}

export async function getEInvoice(orderId: number) {
  const { data } = await axiosClient.get<EInvoiceData>(
    '/sales-orders/' + orderId + '/einvoice',
  )
  return data
}

export async function exportEInvoice(
  orderId: number,
  body: EInvoiceBuyerInput,
) {
  const { data } = await axiosClient.put<EInvoiceExport>(
    '/sales-orders/' + orderId + '/einvoice',
    body,
  )
  return data
}

/** Một đơn trong đợt khách lẻ (sau điều chỉnh đã áp dụng). */
export type EInvoiceBatchOrder = {
  orderId: number
  /** ISO LocalDateTime */
  completedAt: string
  paymentMethod: 'TM' | 'CK' | 'TM/CK'
  vatRate: number | null
  lines: EInvoiceLine[]
  total: number
  /** COMPANY = đơn đã chuyển sang hóa đơn có MST, vẫn nằm trong đợt. */
  buyerType: 'COMPANY' | 'CONSUMER'
  /** Lúc chuyển sang MST (khi buyerType COMPANY). */
  switchedToCompanyAt: string | null
  exportCount: number
  lastExportedAt: string | null
  lastExportedById: number | null
  lastExportedBy: string | null
  correctedAfterExport: boolean
}

/** Đơn bị bỏ qua khi tạo đợt; chỉ có khi vừa tạo (GET trả []). */
export type EInvoiceBatchSkipped = {
  orderId: number
  /** ISO LocalDateTime */
  completedAt: string
  /** ALREADY_EXPORTED: đơn được tick nhưng đã có người xuất trước khi tạo đợt. */
  reason: 'OPEN_CORRECTION' | 'NOTHING_LEFT' | 'ALREADY_EXPORTED'
}

/** Đợt xuất file khách lẻ của một cửa hàng (POST/GET /einvoice-batches). */
export type EInvoiceBatchData = {
  id: number
  storeId: number
  /** YYYY-MM-DD (đã kẹp) */
  dateFrom: string
  dateTo: string
  createdById: number
  createdBy: string | null
  /** ISO LocalDateTime */
  createdAt: string
  seller: EInvoiceData['seller']
  /** Cũ nhất trước. */
  orders: EInvoiceBatchOrder[]
  skipped: EInvoiceBatchSkipped[]
}

/** Tạo đợt từ các đơn được tick (orderIds bắt buộc, khác rỗng); BE chỉ gom những đơn này. */
export async function createEInvoiceBatch(body: {
  storeId: number
  from: string
  to: string
  orderIds: number[]
}) {
  const { data } = await axiosClient.post<EInvoiceBatchData>(
    '/einvoice-batches',
    body,
  )
  return data
}

export async function getEInvoiceBatch(id: number) {
  const { data } = await axiosClient.get<EInvoiceBatchData>(
    '/einvoice-batches/' + id,
  )
  return data
}

/** Xuất lại một đơn khách lẻ (không body); chỉ ghi khi có điều chỉnh sau lần xuất gần nhất. */
export async function reexportConsumerOrder(orderId: number) {
  const { data } = await axiosClient.post<EInvoiceExport>(
    '/sales-orders/' + orderId + '/einvoice/consumer-reexport',
  )
  return data
}
