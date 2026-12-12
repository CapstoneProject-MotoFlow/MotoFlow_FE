/**
 * File: modules/reports/einvoiceReport.ts
 * Loại: THÀNH PHẦN / XỬ LÝ HỖ TRỢ — không phải màn hình độc lập.
 * Công dụng: Kiểu và hàm thuần cho tab "HĐĐT theo ngày" của báo cáo bán hàng: nhãn người mua, kiểm tra khoảng ngày,
 * dòng và tên file Excel "Xuất danh sách". Không import gì để test chạy trực tiếp bằng transpile.
 */

/** INDIVIDUAL = cá nhân có tên, xuất riêng từng đơn. */
export type EInvoiceBuyerType = 'COMPANY' | 'CONSUMER' | 'INDIVIDUAL'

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

/**
 * IT-FE11-29: lọc "Điều chỉnh sau khi xuất". BE chỉ lọc đã/chưa xuất, nên FE gọi exported=true rồi giữ
 * các đơn có correctedAfterExport và tính lại dòng tổng cho đúng danh sách đang hiện.
 */
export function onlyCorrectedAfterExport(report: EInvoiceReport): EInvoiceReport {
  const rows = report.rows.filter((row) => row.correctedAfterExport)
  return {
    ...report,
    rows,
    totals: {
      orders: rows.length,
      exported: rows.length,
      notExported: 0,
      amount: rows.reduce((sum, row) => sum + row.amount, 0),
    },
  }
}

/** Nhãn đường xuất: có MST, cá nhân, khách lẻ, hoặc chưa xuất (đơn chưa có loại người mua). */
export function buyerTypeLabel(type: EInvoiceBuyerType | null | undefined) {
  if (type === 'COMPANY') return 'Có MST'
  if (type === 'INDIVIDUAL') return 'Cá nhân'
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

/** Cột "Loại" của bảng: như exportPathLabel nhưng đơn chưa xuất để "—" (cột Trạng thái đã ghi "Chưa xuất"). */
export function buyerTypeCell(
  row: Pick<EInvoiceReportRow, 'buyerType' | 'amount'>,
) {
  return row.buyerType == null && !noExportNeeded(row)
    ? '—'
    : exportPathLabel(row)
}

/** Ô "Trạng thái" của bảng: đã xuất, chưa xuất, hoặc không cần xuất (đơn 0 đ chưa xuất, nhãn trung tính). */
export function einvoiceStatus(
  row: Pick<EInvoiceReportRow, 'buyerType' | 'amount'>,
): { label: string; tone: 'done' | 'todo' | 'none' } {
  if (row.buyerType != null) return { label: 'Đã xuất', tone: 'done' }
  if (noExportNeeded(row)) return { label: 'Không cần xuất', tone: 'none' }
  return { label: 'Chưa xuất', tone: 'todo' }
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
 * Cột Cửa hàng chỉ có khi showStore (xem toàn chuỗi). Tiền hàng là số, còn lại là chuỗi.
 */
export function buildEInvoiceListRows(
  report: EInvoiceReport,
  showStore: boolean,
): unknown[][] {
  const head = [
    'Ngày hoàn tất',
    'Mã đơn',
    ...(showStore ? ['Cửa hàng'] : []),
    'Hình thức xuất',
    'Người mua',
    'MST',
    'Lần xuất gần nhất',
    'Số lần xuất',
    'Đợt',
    'Tiền hàng',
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

/** Câu hỏi xác nhận trước khi gom các đơn đã tick vào một đợt khách lẻ. */
export function batchConfirmMessage(storeName: string, count: number) {
  return `Gom ${count} đơn đã chọn của cửa hàng ${storeName} vào một đợt mới và tải file. Các đơn này sẽ có dấu Đã xuất HĐĐT. Đơn của khách cần hóa đơn có MST hoặc hóa đơn cá nhân ghi tên thì bỏ chọn và xuất riêng ở trang chi tiết đơn.`
}

/** Số đơn tối đa của một đợt (BE trả 400 nếu gửi quá). */
export const MAX_BATCH_ORDERS = 1000

/** Lý do một đơn không tick được để gom đợt khách lẻ (hiện ở ô tick), hoặc null khi tick được. */
export function selectBlockReason(
  row: Pick<EInvoiceReportRow, 'buyerType' | 'openCorrection' | 'amount'>,
) {
  if (row.buyerType != null) return 'Đơn đã xuất HĐĐT.'
  if (row.openCorrection) return 'Đơn đang điều chỉnh, chưa gom được.'
  if (row.amount <= 0) return 'Đơn không còn tiền hàng sau điều chỉnh.'
  return null
}

/** Một đơn có được tick để gom vào đợt khách lẻ: chưa xuất, không đang điều chỉnh, còn tiền hàng. */
export function canSelectForBatch(
  row: Pick<EInvoiceReportRow, 'buyerType' | 'openCorrection' | 'amount'>,
) {
  return selectBlockReason(row) === null
}

/**
 * Giữ lại các đơn đã tick vẫn còn trong danh sách và vẫn gom được (đổi bộ lọc hoặc đơn vừa xuất nơi khác thì bỏ chọn).
 * Trả về Set mới, không sửa Set đầu vào.
 */
export function keepSelectable(
  selected: ReadonlySet<number>,
  rows: readonly Pick<
    EInvoiceReportRow,
    'orderId' | 'buyerType' | 'openCorrection' | 'amount'
  >[],
) {
  const kept = new Set<number>()
  for (const row of rows)
    if (selected.has(row.orderId) && canSelectForBatch(row))
      kept.add(row.orderId)
  return kept
}

/**
 * Lý do cả cột tick bị khóa, hoặc null khi tick được: chưa chọn cửa hàng (Owner xem toàn chuỗi), lỗi khoảng ngày.
 */
export function batchBlockReason(input: {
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

/**
 * Lý do nút "Xuất file khách lẻ" bị khóa, hoặc null khi được bấm.
 * Thứ tự: chưa chọn cửa hàng, lỗi khoảng ngày (batchBlockReason), chưa tick đơn nào.
 */
export function batchDisabledReason(input: {
  owner: boolean
  storeId: number | null | undefined
  rangeError: string
  selected: number
}) {
  const blocked = batchBlockReason(input)
  if (blocked) return blocked
  if (input.selected === 0) return 'Tick các đơn khách lẻ cần xuất.'
  return null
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
