/**
 * File: modules/sales/einvoiceFiles.ts
 * Loại: XỬ LÝ HỖ TRỢ (hàm thuần, không gọi DOM) — không phải màn hình độc lập.
 * Công dụng: Dựng file Excel "HDDT" (dữ liệu HĐĐT của một đơn) để kế toán copy sang MISA meInvoice.
 * Hàm không tải file; việc tải do EInvoiceDialog gọi downloadBlob.
 */
import { createXlsx } from '../../shared/utils/xlsx'
import { numberToVietnameseWords } from '../../shared/utils/numberToVietnameseWords'
import type {
  EInvoiceBatchData,
  EInvoiceBatchOrder,
  EInvoiceCause,
  EInvoiceData,
  EInvoiceField,
  EInvoiceLine,
} from './einvoiceApi'
import { einvoiceFieldLabels } from './einvoiceBuyer'

/** Thông tin của lần lưu (PUT) dùng để ghi lý do xuất lại; không có khi chỉ tải lại file. */
export type EInvoiceExportInfo = {
  causes: EInvoiceCause[]
  changedFields: EInvoiceField[]
}

const text = (value: string | null | undefined) =>
  value == null ? '' : String(value)

const paymentMethodNames: Record<string, string> = {
  TM: 'Tiền mặt',
  CK: 'Chuyển khoản',
  'TM/CK': 'Tiền mặt hoặc chuyển khoản',
}

/**
 * paymentMethodLabel: mã hình thức thanh toán kèm nghĩa, ví dụ "TM (Tiền mặt)". Giữ mã vì ô này trên MISA meInvoice
 * chọn theo mã TM, CK, TM/CK; mã lạ giữ nguyên.
 */
export function paymentMethodLabel(code: string | null | undefined) {
  if (!code) return ''
  const name = paymentMethodNames[code]
  return name ? code + ' (' + name + ')' : code
}

/** Tên tiếng Việt của hình thức thanh toán hiển thị trên giao diện (bỏ mã TM/CK/TM/CK). */
export function paymentMethodText(code: string | null | undefined) {
  if (!code) return ''
  return paymentMethodNames[code] ?? code
}

/** Ngày từ chuỗi ISO LocalDateTime (giờ Việt Nam), giữ nguyên ngày; trả null nếu không đọc được. */
function datePart(value: string | null | undefined) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '')
  return match ? { year: match[1], month: match[2], day: match[3] } : null
}

function reasonText(data: EInvoiceData, info?: EInvoiceExportInfo) {
  if (!info) return ''
  const parts: string[] = []
  for (const cause of info.causes) {
    if (cause === 'BUYER_CHANGED') {
      const changed = info.changedFields
        .map((field) => einvoiceFieldLabels[field].toLowerCase())
        .join(', ')
      parts.push(changed ? 'đã sửa ' + changed : 'đã sửa thông tin người mua')
    } else if (cause === 'CORRECTED') {
      parts.push('có điều chỉnh đơn sau lần xuất trước')
    } else if (cause === 'MOVED_FROM_BATCH') {
      parts.push(
        'chuyển từ file khách lẻ' +
          (data.batch ? ' đợt #' + data.batch.id : ''),
      )
    } else if (cause === 'TYPE_CHANGED') {
      parts.push('đã đổi loại người mua')
    }
  }
  return parts.join('; ')
}

/** Thông tin cửa hàng bán (dùng chung cho file một đơn và file đợt). */
function sellerRows(seller: EInvoiceData['seller']): unknown[][] {
  return [
    ['Cửa hàng bán', text(seller.storeName)],
    ['MST người bán (hộ kinh doanh)', text(seller.taxCode)],
    ['Mã địa điểm kinh doanh', text(seller.businessLocationCode)],
    ['Địa chỉ cửa hàng', text(seller.address)],
    ['Số điện thoại cửa hàng', text(seller.phone)],
  ]
}

/** Tiêu đề và dòng hàng của bảng hàng hóa HĐĐT (chiết khấu luôn 0). */
function lineTableRows(lines: EInvoiceLine[]): unknown[][] {
  return [
    [
      'STT',
      'Tên hàng hóa, dịch vụ',
      'Đơn vị tính',
      'Số lượng',
      'Đơn giá',
      'Tiền chiết khấu',
      'Thành tiền',
    ],
    ...lines.map((line) => [
      line.no,
      line.sku + '_' + line.partName,
      line.unit,
      line.quantity,
      line.unitPrice,
      0,
      line.amount,
    ]),
  ]
}

/**
 * buildOrderEInvoiceRows: các dòng của sheet HDDT theo đúng thứ tự: lý do xuất lại (từ lần 2), bảng thông tin,
 * bảng hàng hóa, cộng tiền và số tiền bằng chữ.
 */
export function buildOrderEInvoiceRows(
  data: EInvoiceData,
  info?: EInvoiceExportInfo,
): unknown[][] {
  const rows: unknown[][] = []
  if (data.exportCount >= 2) {
    const reason = reasonText(data, info)
    rows.push(
      ['Xuất lại lần ' + data.exportCount + (reason ? ': ' + reason : '')],
      [],
    )
  }

  const consumer = data.buyerType === 'CONSUMER'
  // Cá nhân: tên nằm ở "Họ tên người mua hàng", ô "Tên đơn vị mua" để trống.
  const individual = data.buyerType === 'INDIVIDUAL'
  const date = datePart(data.completedAt)
  rows.push(
    ['Trường', 'Giá trị'],
    ['Mã đơn MotoFlow', 'SO-' + data.orderId],
    ['Ngày bán', date ? date.day + '/' + date.month + '/' + date.year : ''],
    ...sellerRows(data.seller),
    [
      'Tên đơn vị mua',
      consumer
        ? 'Người mua không cung cấp thông tin'
        : individual
          ? ''
          : text(data.buyer.name),
    ],
    [
      individual ? 'MST / Số định danh người mua' : 'Mã số thuế người mua',
      consumer ? '' : text(data.buyer.taxCode),
    ],
    ['Địa chỉ người mua', consumer ? '' : text(data.buyer.address)],
    [
      'Họ tên người mua hàng',
      consumer
        ? ''
        : individual
          ? text(data.buyer.name)
          : text(data.buyer.contact),
    ],
    ['Số điện thoại người mua', consumer ? '' : text(data.buyer.phone)],
    ['Email nhận hóa đơn', consumer ? '' : text(data.buyer.email)],
    ['Hình thức thanh toán', paymentMethodLabel(data.paymentMethod)],
    [],
    ...lineTableRows(data.lines),
    [],
    ['Cộng tiền hàng', '', '', '', '', '', data.total],
    ['Số tiền viết bằng chữ', numberToVietnameseWords(data.total)],
  )
  return rows
}

/**
 * orderEInvoiceFileName: HDDT_SO-<id>_<yyyyMMdd ngày hoàn tất>[_lan<n>].xlsx; khách lẻ là HDDT_KhachLe_SO-<id>_lan<n>.xlsx.
 */
export function orderEInvoiceFileName(data: EInvoiceData) {
  if (data.buyerType === 'CONSUMER')
    return (
      'HDDT_KhachLe_SO-' + data.orderId + '_lan' + data.exportCount + '.xlsx'
    )
  const date = datePart(data.completedAt)
  const day = date ? date.year + date.month + date.day : ''
  return (
    'HDDT_SO-' +
    data.orderId +
    (day ? '_' + day : '') +
    (data.exportCount >= 2 ? '_lan' + data.exportCount : '') +
    '.xlsx'
  )
}

/** buildOrderEInvoiceFile: tên file và nội dung Excel (sheet HDDT) của một đơn. */
export function buildOrderEInvoiceFile(
  data: EInvoiceData,
  info?: EInvoiceExportInfo,
) {
  return {
    name: orderEInvoiceFileName(data),
    blob: createXlsx([
      { name: 'HDDT', rows: buildOrderEInvoiceRows(data, info) },
    ]),
  }
}

/** yyyyMMdd từ ngày YYYY-MM-DD; chuỗi lạ trả ''. */
function ymd(value: string | null | undefined) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') ? value!.replace(/-/g, '') : ''
}

/** dd/MM/yyyy từ YYYY-MM-DD hoặc ISO LocalDateTime; trả '' nếu không đọc được. */
function dmy(value: string | null | undefined) {
  const date = datePart(value)
  return date ? date.day + '/' + date.month + '/' + date.year : ''
}

/** Tên file đợt: HDDT_KhachLe_CH<storeId>_<yyyyMMdd từ>_<yyyyMMdd đến>_dot<id>.xlsx. */
export function batchEInvoiceFileName(batch: EInvoiceBatchData) {
  return (
    'HDDT_KhachLe_CH' +
    batch.storeId +
    '_' +
    ymd(batch.dateFrom) +
    '_' +
    ymd(batch.dateTo) +
    '_dot' +
    batch.id +
    '.xlsx'
  )
}

/** Ghi chú của một đơn trong sheet TongHop; trống nếu không có gì cần lưu ý. */
function batchOrderNote(order: EInvoiceBatchOrder) {
  if (order.buyerType === 'COMPANY' || order.buyerType === 'INDIVIDUAL') {
    const switched = dmy(order.switchedToCompanyAt)
    const kind =
      order.buyerType === 'INDIVIDUAL'
        ? 'hóa đơn cá nhân ghi tên'
        : 'hóa đơn có MST'
    return (
      'Đã chuyển sang ' +
      kind +
      (switched ? ' ngày ' + switched : '') +
      ', không lập hóa đơn khách lẻ'
    )
  }
  return order.correctedAfterExport
    ? 'Có điều chỉnh sau khi xuất, xuất lại đơn này'
    : ''
}

/** Sheet TongHop: thông tin đợt, một dòng cho mỗi đơn (kể cả đơn đã chuyển) và tổng các đơn khách lẻ. */
function batchSummaryRows(batch: EInvoiceBatchData): unknown[][] {
  const consumers = batch.orders.filter(
    (order) => order.buyerType === 'CONSUMER',
  )
  const total = consumers.reduce((sum, order) => sum + order.total, 0)
  return [
    ['File HĐĐT khách lẻ – đợt #' + batch.id],
    ['Cửa hàng', text(batch.seller.storeName)],
    ['Từ ngày', dmy(batch.dateFrom)],
    ['Đến ngày', dmy(batch.dateTo)],
    ['Người mua', 'Người mua không cung cấp thông tin'],
    [],
    [
      'STT',
      'Mã đơn',
      'Ngày bán',
      'Hình thức thanh toán',
      'Tổng tiền',
      'Ghi chú',
    ],
    ...batch.orders.map((order, index) => [
      index + 1,
      'SO-' + order.orderId,
      dmy(order.completedAt),
      paymentMethodLabel(order.paymentMethod),
      order.total,
      batchOrderNote(order),
    ]),
    [
      'Tổng cộng (' + consumers.length + ' đơn khách lẻ)',
      '',
      '',
      '',
      total,
      '',
    ],
  ]
}

/**
 * Sheet HDDT của đợt: thông tin người bán một lần, rồi mỗi đơn khách lẻ một khối (đơn đã chuyển không có khối).
 */
function batchInvoiceRows(batch: EInvoiceBatchData): unknown[][] {
  const rows: unknown[][] = [
    ['Trường', 'Giá trị'],
    ...sellerRows(batch.seller),
    ['Người mua', 'Người mua không cung cấp thông tin'],
  ]
  const blocks = batch.orders
    .filter((order) => order.buyerType === 'CONSUMER')
    .map((order) => [
      ['Đơn SO-' + order.orderId + ' – ' + dmy(order.completedAt)],
      ['Hình thức thanh toán', paymentMethodLabel(order.paymentMethod)],
      ...lineTableRows(order.lines),
      ['Cộng tiền hàng', '', '', '', '', '', order.total],
      ['Số tiền viết bằng chữ', numberToVietnameseWords(order.total)],
    ])
  for (const block of blocks) rows.push([], ...block)
  return rows
}

/** buildBatchEInvoiceSheets: hai sheet của file đợt: TongHop và HDDT. */
export function buildBatchEInvoiceSheets(batch: EInvoiceBatchData) {
  return [
    { name: 'TongHop', rows: batchSummaryRows(batch) },
    { name: 'HDDT', rows: batchInvoiceRows(batch) },
  ]
}

/** buildBatchEInvoiceFile: tên file và nội dung Excel của một đợt khách lẻ. */
export function buildBatchEInvoiceFile(batch: EInvoiceBatchData) {
  return {
    name: batchEInvoiceFileName(batch),
    blob: createXlsx(buildBatchEInvoiceSheets(batch)),
  }
}
