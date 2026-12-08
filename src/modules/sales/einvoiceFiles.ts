/**
 * File: modules/sales/einvoiceFiles.ts
 * Loại: XỬ LÝ HỖ TRỢ (hàm thuần, không gọi DOM) — không phải màn hình độc lập.
 * Công dụng: Dựng file Excel "HDDT" (dữ liệu HĐĐT của một đơn) để kế toán copy sang MISA meInvoice.
 * Hàm không tải file; việc tải do EInvoiceDialog gọi downloadBlob.
 */
import { createXlsx } from '../../shared/utils/xlsx'
import { numberToVietnameseWords } from '../../shared/utils/numberToVietnameseWords'
import type { EInvoiceCause, EInvoiceData, EInvoiceField } from './einvoiceApi'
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
    }
  }
  return parts.join('; ')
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
  const date = datePart(data.completedAt)
  rows.push(
    ['Trường', 'Giá trị'],
    ['Mã đơn MotoFlow', 'SO-' + data.orderId],
    ['Ngày bán', date ? date.day + '/' + date.month + '/' + date.year : ''],
    ['Cửa hàng bán', text(data.seller.storeName)],
    ['MST người bán (hộ kinh doanh)', text(data.seller.taxCode)],
    ['Mã địa điểm kinh doanh', text(data.seller.businessLocationCode)],
    ['Địa chỉ cửa hàng', text(data.seller.address)],
    ['Số điện thoại cửa hàng', text(data.seller.phone)],
    [
      'Tên đơn vị mua',
      consumer ? 'Người mua không cung cấp thông tin' : text(data.buyer.name),
    ],
    ['Mã số thuế người mua', consumer ? '' : text(data.buyer.taxCode)],
    ['Địa chỉ người mua', consumer ? '' : text(data.buyer.address)],
    ['Họ tên người mua hàng', consumer ? '' : text(data.buyer.contact)],
    ['Số điện thoại người mua', consumer ? '' : text(data.buyer.phone)],
    ['Email nhận hóa đơn', consumer ? '' : text(data.buyer.email)],
    ['Hình thức thanh toán', paymentMethodLabel(data.paymentMethod)],
    [
      'Tỷ lệ % GTGT (tham khảo, không ghi lên hóa đơn bán hàng)',
      data.vatRate ?? '',
    ],
    [],
    [
      'STT',
      'Tên hàng hóa, dịch vụ',
      'Đơn vị tính',
      'Số lượng',
      'Đơn giá',
      'Tiền chiết khấu',
      'Thành tiền',
    ],
  )
  for (const line of data.lines)
    rows.push([
      line.no,
      line.sku + '_' + line.partName,
      line.unit,
      line.quantity,
      line.unitPrice,
      0,
      line.amount,
    ])
  rows.push(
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
