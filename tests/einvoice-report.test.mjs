import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../src/modules/reports/einvoiceReport.ts', import.meta.url),
    'utf8',
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  },
)
const {
  buyerTypeLabel,
  buyerTypeCell,
  noExportNeeded,
  exportPathLabel,
  einvoiceStatus,
  einvoiceTotalsText,
  einvoiceRangeError,
  buildEInvoiceListRows,
  einvoiceListFileName,
  batchFromDate,
  batchBlockReason,
  batchConfirmMessage,
  batchDisabledReason,
  batchErrorTone,
  canReexportConsumer,
  canSelectForBatch,
  keepSelectable,
  MAX_BATCH_ORDERS,
  onlyCorrectedAfterExport,
  selectBlockReason,
} = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)

const row = (overrides = {}) => ({
  orderId: 12,
  completedAt: '2026-12-01T15:07:00',
  storeId: 1,
  storeName: 'Cửa hàng Bình Tân',
  buyerType: 'COMPANY',
  buyerName: 'Công ty ABC',
  buyerTaxCode: '0123456789-001',
  lastExportedAt: null,
  exportCount: 0,
  batchId: null,
  amount: 1250000,
  openCorrection: false,
  correctedAfterExport: false,
  ...overrides,
})
const report = {
  from: '2026-12-01',
  to: '2026-12-02',
  startDate: '2026-12-01',
  storeId: null,
  rows: [
    row(),
    row({
      orderId: 13,
      storeId: 2,
      storeName: 'Cửa hàng Thủ Đức',
      buyerType: null,
      buyerName: null,
      buyerTaxCode: null,
      amount: 300000,
      openCorrection: true,
      batchId: null,
    }),
    row({
      orderId: 14,
      buyerType: 'CONSUMER',
      buyerName: null,
      buyerTaxCode: null,
      exportCount: 2,
      lastExportedAt: '2026-12-02T09:30:00',
      batchId: 7,
      correctedAfterExport: true,
    }),
  ],
  totals: { orders: 3, exported: 1, notExported: 2, amount: 1550000 },
}

test('buyer type label follows the three export paths', () => {
  assert.equal(buyerTypeLabel('COMPANY'), 'Có MST')
  assert.equal(buyerTypeLabel('CONSUMER'), 'Khách lẻ')
  assert.equal(buyerTypeLabel(null), 'Chưa xuất')
  assert.equal(buyerTypeLabel(undefined), 'Chưa xuất')
})

test('range needs both dates and an order from-to', () => {
  assert.equal(
    einvoiceRangeError('', '2026-12-02'),
    'Chọn đủ từ ngày và đến ngày.',
  )
  assert.equal(
    einvoiceRangeError('2026-12-01', ''),
    'Chọn đủ từ ngày và đến ngày.',
  )
  assert.equal(
    einvoiceRangeError('2026-12-03', '2026-12-02'),
    'Từ ngày phải trước hoặc bằng đến ngày.',
  )
  assert.equal(einvoiceRangeError('2026-12-02', '2026-12-02'), '')
})

test('range allows at most 31 days counting both ends', () => {
  assert.equal(einvoiceRangeError('2026-12-01', '2026-12-31'), '')
  assert.equal(
    einvoiceRangeError('2026-12-01', '2027-01-01'),
    'Mỗi lần xem tối đa 31 ngày.',
  )
  // Tháng 1/2028 có đủ 31 ngày; 1/1 đến 1/2 là 32 ngày.
  assert.equal(einvoiceRangeError('2028-01-01', '2028-01-31'), '')
  assert.equal(
    einvoiceRangeError('2028-01-01', '2028-02-01'),
    'Mỗi lần xem tối đa 31 ngày.',
  )
})

test('range before the start date is clamped by BE, but ending before it is an error', () => {
  assert.equal(einvoiceRangeError('2026-11-20', '2026-12-08', '2026-12-07'), '')
  assert.equal(einvoiceRangeError('2026-12-07', '2026-12-07', '2026-12-07'), '')
  assert.equal(
    einvoiceRangeError('2026-11-20', '2026-12-06', '2026-12-07'),
    'Danh sách HĐĐT bắt đầu từ 07/12/2026.',
  )
  // Chưa biết startDate (lần tải đầu) thì không kiểm tra mốc này.
  assert.equal(einvoiceRangeError('2026-11-20', '2026-11-25'), '')
  assert.equal(einvoiceRangeError('2026-11-20', '2026-11-25', null), '')
})

test('list rows have a title, header, one row per order and a total row', () => {
  const rows = buildEInvoiceListRows(report, true)
  const header = rows[4]
  assert.equal(header[0], 'Ngày hoàn tất')
  assert.equal(header[2], 'Cửa hàng')
  assert.equal(header.includes('Hình thức xuất'), true)
  assert.equal(header.includes('Đường'), false)
  assert.equal(rows.length, 5 + report.rows.length + 1)
  const first = rows[5]
  assert.equal(first[1], 'SO-12')
  assert.equal(first[3], 'Có MST')
  assert.equal(first[5], '0123456789-001')
  assert.equal(typeof first[5], 'string')
  assert.equal(first[9], 1250000)
  assert.equal(typeof first[9], 'number')
  assert.equal(header.includes('% GTGT'), false)
  assert.equal(header[10], 'Cảnh báo')
  assert.equal(rows[6][3], 'Chưa xuất')
  assert.equal(rows[6][10], 'Đang điều chỉnh')
  assert.equal(rows[7][8], '#7')
  assert.equal(rows[7][10], 'Điều chỉnh sau khi xuất')
  const total = rows[rows.length - 1]
  assert.equal(total[0], 'Tổng: 3 đơn · đã xuất 1 · chưa xuất 2')
  assert.equal(total[9], 1550000)
})

test('an unexported order adjusted down to 0 needs no e-invoice', () => {
  const zero = row({
    buyerType: null,
    buyerName: null,
    buyerTaxCode: null,
    amount: 0,
  })
  assert.equal(noExportNeeded(zero), true)
  assert.equal(exportPathLabel(zero), 'Không cần xuất')
  assert.equal(noExportNeeded(row({ buyerType: null, amount: 300000 })), false)
  assert.equal(
    exportPathLabel(row({ buyerType: null, amount: 300000 })),
    'Chưa xuất',
  )
  // Đã xuất rồi mới điều chỉnh về 0 đ thì vẫn là đơn đã xuất.
  assert.equal(noExportNeeded(row({ buyerType: 'CONSUMER', amount: 0 })), false)
  assert.equal(
    exportPathLabel(row({ buyerType: 'CONSUMER', amount: 0 })),
    'Khách lẻ',
  )
})

test('the total row counts 0 đ orders as not needing export, not as unexported', () => {
  const withZero = {
    ...report,
    rows: [
      ...report.rows,
      row({
        orderId: 15,
        buyerType: null,
        buyerName: null,
        buyerTaxCode: null,
        amount: 0,
      }),
    ],
    totals: { orders: 4, exported: 1, notExported: 3, amount: 1550000 },
  }
  assert.equal(
    einvoiceTotalsText(withZero),
    'Tổng: 4 đơn · đã xuất 1 · chưa xuất 2 · không cần xuất 1',
  )
  const rows = buildEInvoiceListRows(withZero, true)
  assert.equal(rows[8][3], 'Không cần xuất')
  assert.equal(
    rows.at(-1)[0],
    'Tổng: 4 đơn · đã xuất 1 · chưa xuất 2 · không cần xuất 1',
  )
  // Không có đơn 0 đ thì dòng tổng giữ nguyên như cũ.
  assert.equal(
    einvoiceTotalsText(report),
    'Tổng: 3 đơn · đã xuất 1 · chưa xuất 2',
  )
})

test('the store column appears only when showStore is true', () => {
  const withStore = buildEInvoiceListRows(report, true)[4]
  const withoutStore = buildEInvoiceListRows(report, false)[4]
  assert.ok(withStore.includes('Cửa hàng'))
  assert.ok(!withoutStore.includes('Cửa hàng'))
  assert.equal(withoutStore.length, withStore.length - 1)
  const dataRow = buildEInvoiceListRows(report, false)[5]
  assert.equal(dataRow[2], 'Có MST')
  // Dòng tổng vẫn thẳng cột tiền hàng khi không có cột cửa hàng.
  const total = buildEInvoiceListRows(report, false).at(-1)
  assert.equal(total[8], 1550000)
})

test('list file name uses compact start and end dates', () => {
  assert.equal(
    einvoiceListFileName('2026-12-01', '2026-12-31'),
    'HDDT_DanhSach_20261201_20261231.xlsx',
  )
})

test('batch from is clamped to the start date', () => {
  assert.equal(batchFromDate('2026-11-20', '2026-12-07'), '2026-12-07')
  assert.equal(batchFromDate('2026-12-08', '2026-12-07'), '2026-12-08')
  assert.equal(batchFromDate('2026-12-01', undefined), '2026-12-01')
})

test('batch confirm message names the store and the number of ticked orders', () => {
  assert.equal(
    batchConfirmMessage('Cửa hàng Bình Tân', 3),
    'Gom 3 đơn đã chọn của cửa hàng Cửa hàng Bình Tân vào một đợt mới và tải file. Các đơn này sẽ có dấu Đã xuất HĐĐT. Đơn của khách cần hóa đơn có MST hoặc hóa đơn cá nhân ghi tên thì bỏ chọn và xuất riêng ở trang chi tiết đơn.',
  )
})

test('only unexported, not-under-correction orders with an amount can be ticked', () => {
  const base = { buyerType: null, openCorrection: false, amount: 100000 }
  assert.equal(canSelectForBatch(base), true)
  assert.equal(canSelectForBatch({ ...base, buyerType: 'CONSUMER' }), false)
  assert.equal(canSelectForBatch({ ...base, buyerType: 'COMPANY' }), false)
  assert.equal(canSelectForBatch({ ...base, openCorrection: true }), false)
  assert.equal(canSelectForBatch({ ...base, amount: 0 }), false)
})

test('the status cell says an unexported 0 đ order needs no export, in a neutral tone', () => {
  assert.deepEqual(einvoiceStatus({ buyerType: 'COMPANY', amount: 0 }), {
    label: 'Đã xuất',
    tone: 'done',
  })
  assert.deepEqual(einvoiceStatus({ buyerType: null, amount: 0 }), {
    label: 'Không cần xuất',
    tone: 'none',
  })
  assert.deepEqual(einvoiceStatus({ buyerType: null, amount: 100000 }), {
    label: 'Chưa xuất',
    tone: 'todo',
  })
})

test('a row that cannot be ticked says why', () => {
  const base = { buyerType: null, openCorrection: false, amount: 100000 }
  assert.equal(selectBlockReason(base), null)
  assert.equal(
    selectBlockReason({ ...base, buyerType: 'CONSUMER', openCorrection: true }),
    'Đơn đã xuất HĐĐT.',
  )
  assert.equal(
    selectBlockReason({ ...base, openCorrection: true }),
    'Đơn đang điều chỉnh, chưa gom được.',
  )
  assert.equal(
    selectBlockReason({ ...base, amount: 0 }),
    'Đơn không còn tiền hàng sau điều chỉnh.',
  )
  assert.equal(MAX_BATCH_ORDERS, 1000)
})

test('the tick column is blocked only by the store and the date range, not by the ticks', () => {
  assert.equal(
    batchBlockReason({ owner: true, storeId: null, rangeError: '' }),
    'Chọn một cửa hàng để xuất file khách lẻ.',
  )
  assert.equal(
    batchBlockReason({ owner: false, storeId: 2, rangeError: 'Quá 31 ngày.' }),
    'Quá 31 ngày.',
  )
  assert.equal(
    batchBlockReason({ owner: false, storeId: 2, rangeError: '' }),
    null,
  )
})

test('keepSelectable keeps only ticked ids still listed and selectable, without touching the input', () => {
  const rows = [
    { orderId: 1, buyerType: null, openCorrection: false, amount: 10 },
    { orderId: 2, buyerType: 'CONSUMER', openCorrection: false, amount: 10 },
    { orderId: 3, buyerType: null, openCorrection: true, amount: 10 },
    { orderId: 4, buyerType: null, openCorrection: false, amount: 10 },
  ]
  const selected = new Set([1, 2, 3, 9])
  const kept = keepSelectable(selected, rows)
  assert.deepEqual([...kept].sort(), [1])
  assert.deepEqual([...selected].sort(), [1, 2, 3, 9])
  assert.notEqual(kept, selected)
  assert.equal(keepSelectable(new Set(), rows).size, 0)
})

test('batch button is disabled for an owner viewing all stores, an invalid range, or no ticked order', () => {
  assert.equal(
    batchDisabledReason({
      owner: true,
      storeId: null,
      rangeError: '',
      selected: 2,
    }),
    'Chọn một cửa hàng để xuất file khách lẻ.',
  )
  assert.equal(
    batchDisabledReason({
      owner: true,
      storeId: 0,
      rangeError: '',
      selected: 2,
    }),
    'Chọn một cửa hàng để xuất file khách lẻ.',
  )
  assert.equal(
    batchDisabledReason({
      owner: true,
      storeId: 3,
      rangeError: 'Mỗi lần xem tối đa 31 ngày.',
      selected: 2,
    }),
    'Mỗi lần xem tối đa 31 ngày.',
  )
  assert.equal(
    batchDisabledReason({
      owner: false,
      storeId: 5,
      rangeError: '',
      selected: 0,
    }),
    'Tick các đơn khách lẻ cần xuất.',
  )
  assert.equal(
    batchDisabledReason({
      owner: false,
      storeId: 5,
      rangeError: '',
      selected: 1,
    }),
    null,
  )
  assert.equal(
    batchDisabledReason({
      owner: false,
      storeId: undefined,
      rangeError: '',
      selected: 1,
    }),
    'Tài khoản chưa gắn cửa hàng.',
  )
})

test('MSG380 is an info notice, every other batch error is an error notice', () => {
  assert.equal(batchErrorTone('MSG380'), 'info')
  assert.equal(batchErrorTone('MSG05'), 'error')
  assert.equal(batchErrorTone(undefined), 'error')
})

test('re-export button only for consumer orders corrected after export and not under open correction', () => {
  const base = {
    buyerType: 'CONSUMER',
    correctedAfterExport: true,
    openCorrection: false,
    amount: 300000,
  }
  assert.equal(canReexportConsumer(base), true)
  // Không còn tiền hàng sau điều chỉnh: BE trả MSG382, nên không hiện nút.
  assert.equal(canReexportConsumer({ ...base, amount: 0 }), false)
  assert.equal(canReexportConsumer({ ...base, buyerType: 'COMPANY' }), false)
  assert.equal(
    canReexportConsumer({ ...base, correctedAfterExport: false }),
    false,
  )
  assert.equal(canReexportConsumer({ ...base, openCorrection: true }), false)
})

test('IT-FE11-29: filter "Điều chỉnh sau khi xuất" keeps corrected orders and recomputes totals', () => {
  const source = {
    ...report,
    rows: [
      row({ orderId: 1, amount: 100000, correctedAfterExport: true }),
      row({ orderId: 2, amount: 200000 }),
      row({ orderId: 3, amount: 50000, correctedAfterExport: true }),
    ],
    totals: { orders: 3, exported: 3, notExported: 0, amount: 350000 },
  }
  const filtered = onlyCorrectedAfterExport(source)
  assert.deepEqual(
    filtered.rows.map((item) => item.orderId),
    [1, 3],
  )
  assert.deepEqual(filtered.totals, {
    orders: 2,
    exported: 2,
    notExported: 0,
    amount: 150000,
  })
  assert.equal(filtered.from, source.from)
})

test('individual buyer type reads Cá nhân in the path column and the list file', () => {
  assert.equal(buyerTypeLabel('INDIVIDUAL'), 'Cá nhân')
  assert.equal(exportPathLabel(row({ buyerType: 'INDIVIDUAL' })), 'Cá nhân')
  assert.equal(
    einvoiceStatus(row({ buyerType: 'INDIVIDUAL' })).label,
    'Đã xuất',
  )
  const listed = buildEInvoiceListRows(
    { ...report, rows: [row({ buyerType: 'INDIVIDUAL' })] },
    false,
  )
  assert.equal(listed[5][2], 'Cá nhân')
})

test('the Loại column leaves unexported orders as a dash, the status column says Chưa xuất', () => {
  assert.equal(buyerTypeCell(row({ buyerType: null, amount: 300000 })), '—')
  assert.equal(
    buyerTypeCell(row({ buyerType: null, amount: 0 })),
    'Không cần xuất',
  )
  assert.equal(buyerTypeCell(row({ buyerType: 'INDIVIDUAL' })), 'Cá nhân')
  assert.equal(buyerTypeCell(row({ buyerType: 'COMPANY' })), 'Có MST')
})
