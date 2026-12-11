import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
})
const {
  batchEInvoiceFileName,
  buildBatchEInvoiceFile,
  buildBatchEInvoiceSheets,
} = await server.ssrLoadModule('/src/modules/sales/einvoiceFiles.ts')
const {
  batchResultMessage,
  consumerReexportMessage,
  EInvoiceFileError,
  finishBatchFile,
  finishReexportFile,
} = await server.ssrLoadModule('/src/modules/sales/einvoiceActions.ts')
await server.close()

const seller = {
  taxCode: '0109999999',
  storeName: 'Cửa hàng Quận 1',
  businessLocationCode: '0001',
  address: '5 Nguyễn Huệ',
  phone: '0901234567',
}

const line = (amount) => ({
  no: 1,
  productId: 3,
  sku: 'PT-01',
  partName: 'Lọc gió',
  unit: 'cái',
  quantity: 2,
  unitPrice: amount / 2,
  amount,
})

const order = (overrides) => ({
  completedAt: '2026-12-02T10:00:00',
  paymentMethod: 'TM',
  lines: [line(300000)],
  total: 300000,
  buyerType: 'CONSUMER',
  switchedToCompanyAt: null,
  exportCount: 1,
  lastExportedAt: '2026-12-02T10:05:00',
  lastExportedById: 1,
  lastExportedBy: 'Chủ',
  correctedAfterExport: false,
  ...overrides,
})

const batch = {
  id: 9,
  storeId: 2,
  dateFrom: '2026-12-01',
  dateTo: '2026-12-07',
  createdById: 1,
  createdBy: 'Chủ',
  createdAt: '2026-12-08T08:00:00',
  seller,
  orders: [
    order({ orderId: 21 }),
    order({
      orderId: 22,
      completedAt: '2026-12-03T09:00:00',
      paymentMethod: 'CK',
      lines: [line(100000)],
      total: 100000,
      buyerType: 'COMPANY',
      switchedToCompanyAt: '2026-12-05T10:00:00',
    }),
    order({
      orderId: 23,
      completedAt: '2026-12-04T11:00:00',
      paymentMethod: 'TM/CK',
      lines: [line(450000)],
      total: 450000,
      correctedAfterExport: true,
      exportCount: 2,
    }),
  ],
  skipped: [
    {
      orderId: 24,
      completedAt: '2026-12-04T12:00:00',
      reason: 'OPEN_CORRECTION',
    },
    { orderId: 25, completedAt: '2026-12-04T13:00:00', reason: 'NOTHING_LEFT' },
  ],
}

const [tongHop, hddt] = buildBatchEInvoiceSheets(batch)

test('batch file name carries store, date range and batch id', () => {
  assert.equal(
    batchEInvoiceFileName(batch),
    'HDDT_KhachLe_CH2_20261201_20261207_dot9.xlsx',
  )
  const file = buildBatchEInvoiceFile(batch)
  assert.equal(file.name, 'HDDT_KhachLe_CH2_20261201_20261207_dot9.xlsx')
  assert.ok(file.blob instanceof Blob)
})

test('TongHop sheet lists every order with notes and sums only consumer orders', () => {
  assert.equal(tongHop.name, 'TongHop')
  const rows = tongHop.rows
  assert.deepEqual(rows[0], ['File HĐĐT khách lẻ – đợt #9'])
  assert.deepEqual(rows[1], ['Cửa hàng', 'Cửa hàng Quận 1'])
  assert.deepEqual(rows[2], ['Từ ngày', '01/12/2026'])
  assert.deepEqual(rows[3], ['Đến ngày', '07/12/2026'])
  assert.deepEqual(rows[4], ['Người mua', 'Người mua không cung cấp thông tin'])
  assert.deepEqual(rows[5], [])
  assert.deepEqual(rows[6], [
    'STT',
    'Mã đơn',
    'Ngày bán',
    'Hình thức thanh toán',
    'Tổng tiền',
    'Ghi chú',
  ])
  assert.deepEqual(rows[7], [
    1,
    'SO-21',
    '02/12/2026',
    'TM (Tiền mặt)',
    300000,
    '',
  ])
  assert.deepEqual(rows[8], [
    2,
    'SO-22',
    '03/12/2026',
    'CK (Chuyển khoản)',
    100000,
    'Đã chuyển sang hóa đơn có MST ngày 05/12/2026, không lập hóa đơn khách lẻ',
  ])
  assert.deepEqual(rows[9], [
    3,
    'SO-23',
    '04/12/2026',
    'TM/CK (Tiền mặt hoặc chuyển khoản)',
    450000,
    'Có điều chỉnh sau khi xuất, xuất lại đơn này',
  ])
  assert.deepEqual(rows[10], [
    'Tổng cộng (2 đơn khách lẻ)',
    '',
    '',
    '',
    750000,
    '',
  ])
  assert.equal(typeof rows[7][0], 'number')
  assert.equal(typeof rows[7][4], 'number')
  assert.equal(typeof rows[10][4], 'number')
})

test('HDDT sheet has the seller block once, one block per consumer order and no block for the moved order', () => {
  assert.equal(hddt.name, 'HDDT')
  const rows = hddt.rows
  assert.deepEqual(rows[0], ['Trường', 'Giá trị'])
  assert.equal(rows.filter((row) => row[0] === 'Cửa hàng bán').length, 1)
  const tax = rows.find((row) => row[0] === 'MST người bán (hộ kinh doanh)')
  assert.equal(tax[1], '0109999999')
  assert.equal(typeof tax[1], 'string')
  assert.equal(
    typeof rows.find((row) => row[0] === 'Số điện thoại cửa hàng')[1],
    'string',
  )
  assert.deepEqual(
    rows.find((row) => row[0] === 'Người mua'),
    ['Người mua', 'Người mua không cung cấp thông tin'],
  )
  assert.equal(
    rows.some((row) => String(row[0]).includes('SO-22')),
    false,
  )

  const titles = rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => String(row[0]).startsWith('Đơn SO-'))
  assert.deepEqual(
    titles.map(({ row }) => row[0]),
    ['Đơn SO-21 – 02/12/2026', 'Đơn SO-23 – 04/12/2026'],
  )
  // Mỗi khối được ngăn bằng một dòng trống (kể cả khối đầu, sau phần người bán).
  assert.deepEqual(rows[titles[0].index - 1], [])
  assert.deepEqual(rows[titles[1].index - 1], [])
  assert.equal(rows.filter((row) => row.length === 0).length, 2)

  const headers = rows.filter(
    (row) =>
      row[0] === 'STT' &&
      row[1] === 'Tên hàng hóa, dịch vụ' &&
      row.length === 7,
  )
  assert.equal(headers.length, 2)
  const payments = ['TM (Tiền mặt)', 'TM/CK (Tiền mặt hoặc chuyển khoản)']
  for (const [position, { index }] of titles.entries()) {
    assert.deepEqual(rows[index + 1], [
      'Hình thức thanh toán',
      payments[position],
    ])
    const totalRow = rows
      .slice(index)
      .find((row) => row[0] === 'Cộng tiền hàng')
    assert.equal(typeof totalRow[6], 'number')
    const words = rows
      .slice(index)
      .find((row) => row[0] === 'Số tiền viết bằng chữ')
    assert.equal(typeof words[1], 'string')
    assert.ok(words[1].length > 0)
  }
  const firstTotal = rows
    .slice(titles[0].index)
    .find((row) => row[0] === 'Cộng tiền hàng')
  assert.equal(firstTotal[6], 300000)
  const secondTotal = rows
    .slice(titles[1].index)
    .find((row) => row[0] === 'Cộng tiền hàng')
  assert.equal(secondTotal[6], 450000)
  assert.equal(
    rows.some((row) => String(row[0]).startsWith('Tỷ lệ % GTGT')),
    false,
  )
})

test('batch result messages cover skipped orders and the no-skip case', () => {
  assert.deepEqual(batchResultMessage(batch), {
    message: 'Đã xuất file khách lẻ đợt #9: 2 đơn.',
    skipped:
      'Bỏ qua 2 đơn: SO-24 (đang điều chỉnh), SO-25 (không còn hàng sau điều chỉnh). Đơn đang điều chỉnh xử lý xong thì xuất ở đợt sau.',
  })
  assert.equal(batchResultMessage({ ...batch, skipped: [] }).skipped, null)
  assert.equal(
    batchResultMessage({
      ...batch,
      skipped: [
        {
          orderId: 26,
          completedAt: '2026-12-05T10:00:00',
          reason: 'ALREADY_EXPORTED',
        },
      ],
    }).skipped,
    'Bỏ qua 1 đơn: SO-26 (đã được xuất trước đó).',
  )
})

test('consumer re-export message depends on whether the export was counted', () => {
  const data = { orderId: 23, exportCount: 2 }
  assert.equal(
    consumerReexportMessage({ data, counted: true, causes: ['CORRECTED'] }),
    'Đã xuất lại đơn SO-23 (lần 2).',
  )
  assert.equal(
    consumerReexportMessage({ data, counted: false, causes: [] }),
    'Đơn SO-23 chưa có điều chỉnh mới, đã tải lại file (không tính thêm lần xuất).',
  )
})

const failing = () => {
  throw new Error('không dựng được file')
}

test('a saved batch whose file fails rejects with EInvoiceFileError, counted, naming the batch', () => {
  assert.throws(
    () => finishBatchFile(batch, failing, () => {}),
    (error) => {
      assert.ok(error instanceof EInvoiceFileError)
      assert.equal(error.counted, true)
      assert.match(error.message, /#9/)
      assert.equal(
        error.message,
        'Đã gom đợt #9 nhưng không tạo được file. Bấm Đợt #9 ở cột Trạng thái để tải lại file.',
      )
      return true
    },
  )
  // Tải file lỗi cũng là lỗi sau khi đã lưu.
  assert.throws(
    () =>
      finishBatchFile(batch, buildBatchEInvoiceFile, () => {
        throw new Error('trình duyệt chặn tải')
      }),
    EInvoiceFileError,
  )
})

test('a successful batch file returns the batch and downloads the named file', () => {
  let downloaded
  const returned = finishBatchFile(batch, buildBatchEInvoiceFile, (name) => {
    downloaded = name
  })
  assert.equal(returned, batch)
  assert.equal(downloaded, 'HDDT_KhachLe_CH2_20261201_20261207_dot9.xlsx')
})

test('a re-export whose file fails keeps the counted flag of the saved result', () => {
  const saved = (counted) => ({
    data: { orderId: 23, exportCount: 2 },
    counted,
    causes: counted ? ['CORRECTED'] : [],
    changedFields: [],
    warning: null,
  })
  for (const counted of [true, false]) {
    assert.throws(
      () => finishReexportFile(saved(counted), failing, () => {}),
      (error) => {
        assert.ok(error instanceof EInvoiceFileError)
        assert.equal(error.counted, counted)
        assert.equal(
          error.message,
          'Đã lưu nhưng không tạo được file. Bấm Xuất lại đơn này để tải lại.',
        )
        return true
      },
    )
  }
  const result = saved(true)
  assert.equal(
    finishReexportFile(
      result,
      () => ({ name: 'a.xlsx', blob: new Blob() }),
      () => {},
    ),
    result,
  )
})

test('an individual order kept in the batch file gets its own note and no consumer block', () => {
  const [summary, invoice] = buildBatchEInvoiceSheets({
    ...batch,
    orders: [
      order({
        orderId: 31,
        buyerType: 'INDIVIDUAL',
        switchedToCompanyAt: '2026-12-06T09:00:00',
      }),
    ],
  })
  assert.equal(
    summary.rows[7][5],
    'Đã chuyển sang hóa đơn cá nhân ghi tên ngày 06/12/2026, không lập hóa đơn khách lẻ',
  )
  assert.equal(
    invoice.rows.some((row) => String(row[0]).startsWith('Đơn SO-31')),
    false,
  )
})
