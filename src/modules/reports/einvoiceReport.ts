/**
 * File: modules/reports/einvoiceReport.ts
 * Loại: THÀNH PHẦN / XỬ LÝ HỖ TRỢ — không phải màn hình độc lập.
 * Công dụng: Kiểu và hàm thuần cho tab "HĐĐT theo ngày" của báo cáo bán hàng: nhãn người mua, kiểm tra khoảng ngày,
 * dòng và tên file Excel "Xuất danh sách". Không import gì để test chạy trực tiếp bằng transpile.
 */

export type EInvoiceBuyerType = 'COMPANY' | 'CONSUMER'

export type EInvoiceReportRow = {
  orderId: number
  completedAt: string
  storeId: number
  storeName: string
  buyerType: EInvoiceBuyerType | null
  buyerName: string | null
  buyerTaxCode: string | null
  lastExportedAt: string | null
  exportCount: number
  batchId: number | null
  amount: number
  vatRate: number | null
  openCorrection: boolean
  correctedAfterExport: boolean
}

export type EInvoiceReport = {
  from: string
  to: string
  startDate: string
  storeId: number | null
  rows: EInvoiceReportRow[]
  totals: {
    orders: number
    exported: number
    notExported: number
    amount: number
  }
}

/** Nhãn đường xuất: có MST, khách lẻ, hoặc chưa xuất (đơn chưa có loại người mua). */
export function buyerTypeLabel(type: EInvoiceBuyerType | null | undefined) {
  if (type === 'COMPANY') return 'Có MST'
  if (type === 'CONSUMER') return 'Khách lẻ'
  return 'Chưa xuất'
}

/** PM 08/12: đơn chưa xuất mà điều chỉnh về 0 đ thì không cần xuất HĐĐT. */
export function noExportNeeded(
  row: Pick<EInvoiceReportRow, 'buyerType' | 'amount'>,
) {
  return row.buyerType == null && row.amount <= 0
}

/** Nhãn đường xuất của một đơn, kể cả "Không cần xuất" cho đơn 0 đ chưa xuất. */
export function exportPathLabel(
  row: Pick<EInvoiceReportRow, 'buyerType' | 'amount'>,
) {
  return noExportNeeded(row) ? 'Không cần xuất' : buyerTypeLabel(row.buyerType)
}

/**
 * Dòng tổng cho bảng và file Excel. BE đếm đơn 0 đ chưa xuất vào notExported; tách chúng ra
 * thành "không cần xuất" để khớp nhãn từng dòng.
 */
export function einvoiceTotalsText(
  report: Pick<EInvoiceReport, 'rows' | 'totals'>,
) {
  const { orders, exported, notExported } = report.totals
  const noNeed = report.rows.filter(noExportNeeded).length
  return (
    `Tổng: ${orders} đơn · đã xuất ${exported} · chưa xuất ${notExported - noNeed}` +
    (noNeed ? ` · không cần xuất ${noNeed}` : '')
  )
}

const MAX_DAYS = 31

/** "2026-11-05" -> "05/11/2026". */
function dmy(date: string) {
  return date.slice(0, 10).split('-').reverse().join('/')
}

/** Số ngày giữa hai ngày "YYYY-MM-DD" (to - from). */
function dayDiff(from: string, to: string) {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  )
}

/**
 * Thông báo lỗi của khoảng ngày xem danh sách HĐĐT, hoặc '' khi hợp lệ.
 * from < startDate không lỗi vì BE tự kẹp from; to < startDate thì lỗi vì không còn dữ liệu nào để xem.
 */
export function einvoiceRangeError(
  from: string,
  to: string,
  startDate?: string | null,
) {
  if (!from || !to) return 'Chọn đủ từ ngày và đến ngày.'
  if (from > to) return 'Từ ngày phải trước hoặc bằng đến ngày.'
  if (dayDiff(from, to) + 1 > MAX_DAYS) return 'Mỗi lần xem tối đa 31 ngày.'
  if (startDate && to < startDate)
    return `Danh sách HĐĐT bắt đầu từ ${dmy(startDate)}.`
  return ''
}

/** "2026-11-19T15:07:00" -> "19/11/2026 15:07"; trống khi không có giá trị. */
function dateTimeText(value: string | null | undefined) {
  if (!value) return ''
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(value)
  if (!match) return value
  const [, year, month, day, hour, minute] = match
  return `${day}/${month}/${year} ${hour}:${minute}`
}

function warningText(row: EInvoiceReportRow) {
  const flags: string[] = []
  if (row.openCorrection) flags.push('Đang điều chỉnh')
  if (row.correctedAfterExport) flags.push('Điều chỉnh sau khi xuất')
  return flags.join('; ')
}

/**
 * Dòng cho file Excel "Xuất danh sách": tiêu đề, dòng tiêu đề cột, mỗi đơn một dòng, dòng tổng.
 * Cột Cửa hàng chỉ có khi showStore (xem toàn chuỗi). Tiền hàng và % GTGT là số, còn lại là chuỗi.
 */
export function buildEInvoiceListRows(
  report: EInvoiceReport,
  showStore: boolean,
): unknown[][] {
  const head = [
    'Ngày hoàn tất',
    'Mã đơn',
    ...(showStore ? ['Cửa hàng'] : []),
    'Đường',
    'Người mua',
    'MST',
    'Lần xuất gần nhất',
    'Số lần xuất',
    'Đợt',
    'Tiền hàng',
    '% GTGT',
    'Cảnh báo',
  ]
  const body = report.rows.map((row) => [
    dateTimeText(row.completedAt),
    `SO-${row.orderId}`,
    ...(showStore ? [row.storeName] : []),
    exportPathLabel(row),
    row.buyerName ?? '',
    row.buyerTaxCode ?? '',
    dateTimeText(row.lastExportedAt),
    row.exportCount,
    row.batchId == null ? '' : `#${row.batchId}`,
    row.amount,
    row.vatRate ?? '',
    warningText(row),
  ])
  const total = [einvoiceTotalsText(report), ...Array(head.length - 1).fill('')]
  total[head.indexOf('Tiền hàng')] = report.totals.amount
  return [
    ['Danh sách HĐĐT theo ngày'],
    ['Từ ngày', dmy(report.from)],
    ['Đến ngày', dmy(report.to)],
    [],
    head,
    ...body,
    total,
  ]
}

/** "HDDT_DanhSach_20261201_20261231.xlsx". */
export function einvoiceListFileName(from: string, to: string) {
  return `HDDT_DanhSach_${from.replaceAll('-', '')}_${to.replaceAll('-', '')}.xlsx`
}

/** Ngày bắt đầu của đợt sau khi BE kẹp: from nhỏ hơn startDate thì dùng startDate. */
export function batchFromDate(from: string, startDate?: string | null) {
  return startDate && from < startDate ? startDate : from
}

/** Câu hỏi xác nhận trước khi gom đợt khách lẻ; from/to là ngày đã kẹp (xem batchFromDate). */
export function batchConfirmMessage(
  storeName: string,
  from: string,
  to: string,
) {
  return `Gom các đơn khách lẻ chưa xuất HĐĐT của cửa hàng ${storeName} từ ${dmy(from)} đến ${dmy(to)} vào một đợt mới và tải file. Các đơn này sẽ có dấu Đã xuất HĐĐT. Đơn của khách cần hóa đơn có MST thì xuất HĐĐT có MST trước khi gom.`
}

/**
 * Lý do nút "Xuất file khách lẻ" bị khóa, hoặc null khi được bấm.
 * Owner đang xem toàn chuỗi thì phải chọn một cửa hàng; lỗi khoảng ngày thì trả chính câu lỗi đó.
 */
export function batchDisabledReason(input: {
  owner: boolean
  storeId: number | null | undefined
  rangeError: string
}) {
  if (!input.storeId)
    return input.owner
      ? 'Chọn một cửa hàng để xuất file khách lẻ.'
      : 'Tài khoản chưa gắn cửa hàng.'
  return input.rangeError || null
}

/** MSG380 (không có đơn khách lẻ nào để gom) là thông báo trung tính, còn lại là lỗi. */
export function batchErrorTone(code: string | null | undefined) {
  return code === 'MSG380' ? ('info' as const) : ('error' as const)
}

/**
 * Nút "Xuất lại đơn này" chỉ hiện cho đơn khách lẻ đã có điều chỉnh sau lần xuất, không còn yêu cầu đang mở,
 * và còn tiền hàng (đơn không còn gì sau điều chỉnh thì BE trả MSG382).
 */
export function canReexportConsumer(
  row: Pick<
    EInvoiceReportRow,
    'buyerType' | 'correctedAfterExport' | 'openCorrection' | 'amount'
  >,
) {
  return (
    row.buyerType === 'CONSUMER' &&
    row.correctedAfterExport &&
    !row.openCorrection &&
    row.amount > 0
  )
}
