import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
})
const {
  normalizeTaxCode,
  validateEInvoiceBuyer,
  einvoiceOpenCorrectionReason,
  buildBuyerBody,
  saveResultMessage,
  hasPrefilledBuyer,
  consumerMoveNotice,
  moveNoticeShown,
  reasonFieldLabel,
  markTouched,
  errorToShow,
  validateIndividualBuyer,
  buildIndividualBody,
  defaultTab,
  typeChangeNotice,
  einvoiceTabLabels,
  taxCodeFits,
  switchTaxCode,
  einvoiceHistoryLabels,
} = await server.ssrLoadModule('/src/modules/sales/einvoiceBuyer.ts')
const { orderFromDto } = await server.ssrLoadModule(
  '/src/modules/sales/salesApi.ts',
)
const {
  buildOrderEInvoiceRows,
  orderEInvoiceFileName,
  buildOrderEInvoiceFile,
  paymentMethodLabel,
  paymentMethodText,
} = await server.ssrLoadModule('/src/modules/sales/einvoiceFiles.ts')
const { SalesOrderDetailView } = await server.ssrLoadModule(
  '/src/modules/sales/SalesPages.tsx',
)
await server.close()

const validBuyer = {
  name: 'Công ty TNHH Vật tư',
  taxCode: '0101234567',
  address: '12 Lê Lợi',
}

test('normalizeTaxCode inserts a dash after the tenth digit of 13 digits', () => {
  assert.equal(normalizeTaxCode('0123456789001'), '0123456789-001')
  assert.equal(normalizeTaxCode(' 0123456789-001 '), '0123456789-001')
  assert.equal(normalizeTaxCode(' 0101234567 '), '0101234567')
  assert.equal(normalizeTaxCode('   '), '')
  assert.equal(normalizeTaxCode(null), '')
  assert.equal(normalizeTaxCode('12345'), '12345')
})

test('buyer tax code accepts 10, 13 (with or without dash) and 12 digits', () => {
  for (const taxCode of [
    '0101234567',
    '0101234567-001',
    '0101234567001',
    '012345678901',
  ])
    assert.deepEqual(validateEInvoiceBuyer({ ...validBuyer, taxCode }), {})
})

test('buyer tax code rejects 11 digits, 14 digits and letters with the BE message', () => {
  const message =
    'Mã số thuế người mua gồm 10 chữ số, 13 chữ số (có dấu - sau chữ số thứ 10) hoặc 12 chữ số.'
  for (const taxCode of ['01012345678', '01012345670011', 'ABC1234567'])
    assert.equal(
      validateEInvoiceBuyer({ ...validBuyer, taxCode }).taxCode,
      message,
    )
  assert.equal(
    validateEInvoiceBuyer({ ...validBuyer, taxCode: '' }).taxCode,
    'Vui lòng nhập mã số thuế người mua.',
  )
})

test('buyer name, address, phone and email report the BE messages', () => {
  assert.equal(
    validateEInvoiceBuyer({ ...validBuyer, name: '  ' }).name,
    'Vui lòng nhập tên đơn vị mua.',
  )
  assert.equal(
    validateEInvoiceBuyer({ ...validBuyer, name: 'a'.repeat(401) }).name,
    'Tên đơn vị mua tối đa 400 ký tự.',
  )
  assert.equal(
    validateEInvoiceBuyer({ ...validBuyer, address: '' }).address,
    'Vui lòng nhập địa chỉ người mua.',
  )
  assert.equal(
    validateEInvoiceBuyer({ ...validBuyer, phone: '123' }).phone,
    'Số điện thoại gồm 8–20 chữ số.',
  )
  assert.deepEqual(validateEInvoiceBuyer({ ...validBuyer, phone: '' }), {})
  assert.equal(
    validateEInvoiceBuyer({ ...validBuyer, email: 'abc' }).email,
    'Email không đúng định dạng.',
  )
  assert.equal(
    validateEInvoiceBuyer({
      ...validBuyer,
      email: 'a'.repeat(96) + '@x.vn',
    }).email,
    'Email tối đa 100 ký tự.',
  )
  // Giống BE (@Email của Hibernate): miền không có dấu chấm vẫn hợp lệ.
  assert.deepEqual(
    validateEInvoiceBuyer({ ...validBuyer, email: 'ketoan@localhost' }),
    {},
  )
  for (const email of ['a b@c', 'abc'])
    assert.equal(
      validateEInvoiceBuyer({ ...validBuyer, email }).email,
      'Email không đúng định dạng.',
    )
  assert.equal(
    validateEInvoiceBuyer({ ...validBuyer, reason: 'x'.repeat(501) }).reason,
    'Lý do tối đa 500 ký tự.',
  )
  assert.match(einvoiceOpenCorrectionReason, /^Đơn đang có yêu cầu điều chỉnh/)
})

const company = {
  orderId: 12,
  storeId: 2,
  completedAt: '2026-12-07T15:30:00',
  seller: {
    taxCode: '0109999999',
    storeName: 'Cửa hàng Quận 1',
    businessLocationCode: '0001',
    address: '5 Nguyễn Huệ',
    phone: '0901234567',
  },
  buyerType: 'COMPANY',
  buyer: {
    name: 'Công ty ABC',
    taxCode: '0101234567-001',
    address: '12 Lê Lợi',
    contact: null,
    phone: null,
    email: 'ke.toan@abc.vn',
  },
  prefilled: false,
  paymentMethod: 'TM/CK',
  lines: [
    {
      no: 1,
      productId: 3,
      sku: 'PT-01',
      partName: 'Lọc gió',
      unit: 'cái',
      quantity: 2,
      unitPrice: 150000,
      amount: 300000,
    },
  ],
  total: 300000,
  exportCount: 1,
  lastExportedAt: null,
  lastExportedById: null,
  lastExportedBy: null,
  batch: null,
  openCorrection: false,
  correctedAfterExport: false,
}

const rowValue = (rows, label) => rows.find((row) => row[0] === label)?.[1]

test('export file name adds _lan<n> from the second export', () => {
  assert.equal(orderEInvoiceFileName(company), 'HDDT_SO-12_20261207.xlsx')
  assert.equal(
    orderEInvoiceFileName({ ...company, exportCount: 2 }),
    'HDDT_SO-12_20261207_lan2.xlsx',
  )
  assert.equal(
    orderEInvoiceFileName({ ...company, exportCount: 3 }),
    'HDDT_SO-12_20261207_lan3.xlsx',
  )
  assert.equal(
    orderEInvoiceFileName({
      ...company,
      buyerType: 'CONSUMER',
      exportCount: 2,
    }),
    'HDDT_KhachLe_SO-12_lan2.xlsx',
  )
})

test('export rows keep seller tax code and phone as text and total as a number', () => {
  const rows = buildOrderEInvoiceRows(company)
  assert.equal(rowValue(rows, 'MST người bán (hộ kinh doanh)'), '0109999999')
  assert.equal(typeof rowValue(rows, 'MST người bán (hộ kinh doanh)'), 'string')
  assert.equal(rowValue(rows, 'Số điện thoại cửa hàng'), '0901234567')
  assert.equal(rowValue(rows, 'Mã địa điểm kinh doanh'), '0001')
  assert.equal(rowValue(rows, 'Ngày bán'), '07/12/2026')
  assert.equal(rowValue(rows, 'Họ tên người mua hàng'), '')
  assert.equal(
    rowValue(rows, 'Hình thức thanh toán'),
    'TM/CK (Tiền mặt hoặc chuyển khoản)',
  )
  const total = rows.find((row) => row[0] === 'Cộng tiền hàng')
  assert.equal(total[6], 300000)
  assert.equal(typeof total[6], 'number')
  const words = rows.find((row) => row[0] === 'Số tiền viết bằng chữ')
  assert.equal(typeof words[1], 'string')
  assert.ok(words[1].length > 0)
  assert.deepEqual(rows.at(-2).slice(0, 2), ['Cộng tiền hàng', ''])
  assert.equal(
    rows.some((row) => String(row[0]).startsWith('Tỷ lệ % GTGT')),
    false,
  )
  assert.equal(
    rows.some(
      (row) => typeof row[0] === 'string' && row[0].startsWith('Xuất lại'),
    ),
    false,
  )
})

test('re-export header lists the causes in Vietnamese', () => {
  const rows = buildOrderEInvoiceRows(
    { ...company, exportCount: 2 },
    {
      causes: ['BUYER_CHANGED', 'CORRECTED'],
      changedFields: ['address'],
    },
  )
  assert.equal(
    rows[0][0],
    'Xuất lại lần 2: đã sửa địa chỉ; có điều chỉnh đơn sau lần xuất trước',
  )
  assert.deepEqual(rows[1], [])
  const moved = buildOrderEInvoiceRows(
    {
      ...company,
      exportCount: 3,
      batch: { id: 4, dateFrom: '2026-12-01', dateTo: '2026-12-07' },
    },
    { causes: ['MOVED_FROM_BATCH'], changedFields: [] },
  )
  assert.equal(moved[0][0], 'Xuất lại lần 3: chuyển từ file khách lẻ đợt #4')
  const plain = buildOrderEInvoiceRows({ ...company, exportCount: 2 })
  assert.equal(plain[0][0], 'Xuất lại lần 2')
})

test('consumer export writes the placeholder buyer name and leaves other buyer cells empty', () => {
  const rows = buildOrderEInvoiceRows({
    ...company,
    buyerType: 'CONSUMER',
    buyer: {
      name: null,
      taxCode: null,
      address: null,
      contact: null,
      phone: null,
      email: null,
    },
  })
  assert.equal(
    rowValue(rows, 'Tên đơn vị mua'),
    'Người mua không cung cấp thông tin',
  )
  assert.equal(rowValue(rows, 'Mã số thuế người mua'), '')
  assert.equal(rowValue(rows, 'Email nhận hóa đơn'), '')
})

test('buildOrderEInvoiceFile returns the file name and an xlsx blob', () => {
  const file = buildOrderEInvoiceFile(company)
  assert.equal(file.name, 'HDDT_SO-12_20261207.xlsx')
  assert.ok(file.blob instanceof Blob)
  assert.equal(
    file.blob.type,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
})

test('buildBuyerBody normalises the tax code, drops blank optional fields and sends reason only after export', () => {
  const buyer = {
    name: '  Công ty ABC ',
    taxCode: '0101234567001',
    address: ' 12 Lê Lợi ',
    contact: '  ',
    phone: '',
    email: ' ke.toan@abc.vn ',
  }
  const first = buildBuyerBody(buyer, ' sửa gì đó ', false)
  assert.deepEqual(first, {
    name: 'Công ty ABC',
    taxCode: '0101234567-001',
    address: '12 Lê Lợi',
    contact: undefined,
    phone: undefined,
    email: 'ke.toan@abc.vn',
    reason: undefined,
  })
  assert.equal('reason' in JSON.parse(JSON.stringify(first)), false)
  const again = buildBuyerBody(buyer, ' đã sửa địa chỉ ', true)
  assert.equal(again.reason, 'đã sửa địa chỉ')
  assert.equal(buildBuyerBody(buyer, '   ', true).reason, undefined)
})

test('saveResultMessage tells apart a counted save, an unchanged reload and a warning', () => {
  assert.deepEqual(saveResultMessage({ counted: true, warning: null }), {
    message: 'Đã lưu và tải file HĐĐT.',
    warning: null,
  })
  assert.deepEqual(saveResultMessage({ counted: false, warning: 'Cảnh báo' }), {
    message: 'Không có thông tin nào thay đổi, chỉ tải lại file.',
    warning: 'Cảnh báo',
  })
})

test('orderFromDto passes einvoice and canExportEInvoice through', () => {
  const einvoice = {
    exported: true,
    buyerType: 'COMPANY',
    exportCount: 2,
    lastExportedAt: '2026-12-07T16:00:00',
    lastExportedById: 1,
    lastExportedBy: 'Chủ',
    batchId: null,
    openCorrection: false,
    correctedAfterExport: true,
  }
  const dto = {
    id: 12,
    version: 3,
    status: 'COMPLETED',
    storeId: 1,
    storeName: 'Kho',
    customerId: 5,
    customerName: 'Công ty ABC',
    customerPhone: null,
    priceType: 'RETAIL',
    discountRate: 0,
    createdAt: '2026-12-07',
    picker: null,
    total: 300000,
    money: null,
    actions: { canUpdate: false, canExportEInvoice: true },
    einvoice,
    history: [],
    lines: [],
  }
  const order = orderFromDto(dto)
  assert.deepEqual(order.einvoice, einvoice)
  assert.equal(order.actions.canExportEInvoice, true)
  // Staff/đơn chưa COMPLETED: BE trả null, FE giữ null.
  assert.equal(orderFromDto({ ...dto, einvoice: undefined }).einvoice, null)
})

test('orderFromDto keeps the buyer type of an e-invoice export in the history', () => {
  const dto = {
    id: 13,
    version: 1,
    status: 'COMPLETED',
    storeId: 1,
    storeName: 'Kho',
    customerId: null,
    customerName: null,
    customerPhone: null,
    priceType: 'RETAIL',
    discountRate: 0,
    createdAt: '2026-12-11',
    picker: null,
    total: 100000,
    money: null,
    actions: {},
    einvoice: null,
    history: [
      {
        action: 'COMPLETED',
        actorName: 'Chủ',
        occurredAt: '2026-12-11T09:00:00',
      },
      {
        action: 'EINVOICE_EXPORTED',
        actorName: 'Chủ',
        occurredAt: '2026-12-11T10:00:00',
        buyerType: 'INDIVIDUAL',
      },
    ],
    lines: [],
  }
  const events = orderFromDto(dto).events
  assert.equal(events[0].buyerType, null)
  assert.equal(events[1].text, 'EINVOICE_EXPORTED')
  assert.equal(events[1].buyerType, 'INDIVIDUAL')
})

test('prefilled note needs prefilled data and at least one buyer value', () => {
  const empty = {
    name: null,
    taxCode: null,
    address: '',
    contact: ' ',
    phone: null,
    email: null,
  }
  assert.equal(hasPrefilledBuyer({ prefilled: true, buyer: empty }), false)
  assert.equal(
    hasPrefilledBuyer({ prefilled: false, buyer: { ...empty, name: 'ABC' } }),
    false,
  )
  assert.equal(
    hasPrefilledBuyer({ prefilled: true, buyer: { ...empty, name: 'ABC' } }),
    true,
  )
  assert.equal(
    hasPrefilledBuyer({
      prefilled: true,
      buyer: { ...empty, email: 'a@b.vn' },
    }),
    true,
  )
})

test('focus and blur without typing do not mark a field touched', () => {
  const dirtyName = { name: true }
  assert.deepEqual(markTouched({}, {}, 'name'), {})
  assert.deepEqual(markTouched({}, dirtyName, 'name'), { name: true })
  assert.deepEqual(markTouched({}, dirtyName, 'taxCode'), {})
  const already = { name: true }
  assert.equal(markTouched(already, dirtyName, 'name'), already)
})

test('errors show only after blur of an edited field or after a submit attempt', () => {
  const message = 'Vui lòng nhập tên đơn vị mua.'
  assert.equal(
    errorToShow(message, { attempted: false, touched: false }),
    undefined,
  )
  assert.equal(
    errorToShow(message, { attempted: false, touched: true }),
    message,
  )
  assert.equal(
    errorToShow(message, { attempted: true, touched: false }),
    message,
  )
  assert.equal(
    errorToShow(undefined, { attempted: true, touched: true }),
    undefined,
  )
})

const detailOrder = (overrides) => ({
  id: 12,
  code: 'SO-12',
  version: 3,
  storeName: 'Cửa hàng Quận 1',
  customerName: 'Công ty ABC',
  customerId: 5,
  priceType: 'RETAIL',
  discount: 0,
  status: 'COMPLETED',
  createdAt: '2026-12-07',
  actions: { canExportEInvoice: true, canCancel: false },
  netPaid: 300000,
  depositApplied: 0,
  credit: 0,
  lines: [],
  versions: [],
  events: [],
  einvoice: {
    exported: true,
    buyerType: 'COMPANY',
    exportCount: 1,
    lastExportedAt: '2026-12-07T16:00:00',
    lastExportedById: 1,
    lastExportedBy: 'Chủ',
    batchId: null,
    openCorrection: false,
    correctedAfterExport: true,
  },
  ...overrides,
})

const renderDetail = (order, role) =>
  renderToStaticMarkup(
    createElement(
      MemoryRouter,
      null,
      createElement(SalesOrderDetailView, { order, role }),
    ),
  )

const buttonTag = (html, label) =>
  html.match(new RegExp('<button[^>]*>' + label + '</button>'))?.[0]

test('completed order shows export badges and the re-export button for the owner', () => {
  const html = renderDetail(detailOrder(), 'OWNER')
  assert.match(html, /Đã xuất HĐĐT/)
  assert.match(html, /Điều chỉnh sau khi xuất/)
  const button = buttonTag(html, 'Sửa và xuất lại')
  assert.ok(button)
  assert.doesNotMatch(button, /disabled/)
})

test('staff never sees the export button', () => {
  const html = renderDetail(detailOrder({ einvoice: null }), 'STAFF')
  assert.doesNotMatch(html, /Sửa và xuất lại|>Xuất HĐĐT</)
})

test('open correction shows the badge and no export button (BE drops canExportEInvoice)', () => {
  const html = renderDetail(
    detailOrder({
      actions: { canExportEInvoice: false, canCancel: false },
      einvoice: {
        exported: true,
        buyerType: 'COMPANY',
        exportCount: 1,
        lastExportedAt: null,
        lastExportedById: null,
        lastExportedBy: null,
        batchId: null,
        openCorrection: true,
        correctedAfterExport: false,
      },
    }),
    'BRANCH_MANAGER',
  )
  assert.match(html, /Đang điều chỉnh/)
  assert.doesNotMatch(html, /Sửa và xuất lại|>Xuất HĐĐT</)
})

test('consumer order and not yet exported company order show the right button', () => {
  const consumer = renderDetail(
    detailOrder({
      einvoice: { ...detailOrder().einvoice, buyerType: 'CONSUMER' },
    }),
    'OWNER',
  )
  assert.doesNotMatch(consumer, /Sửa và xuất lại/)
  const fresh = renderDetail(
    detailOrder({
      einvoice: {
        ...detailOrder().einvoice,
        exported: false,
        exportCount: 0,
        correctedAfterExport: false,
      },
    }),
    'OWNER',
  )
  assert.ok(buttonTag(fresh, 'Xuất HĐĐT'))
  assert.doesNotMatch(fresh, /Đã xuất HĐĐT/)
})

test('payment method codes keep the code and say what it means', () => {
  assert.equal(paymentMethodLabel('TM'), 'TM (Tiền mặt)')
  assert.equal(paymentMethodLabel('CK'), 'CK (Chuyển khoản)')
  assert.equal(
    paymentMethodLabel('TM/CK'),
    'TM/CK (Tiền mặt hoặc chuyển khoản)',
  )
  assert.equal(paymentMethodLabel('XYZ'), 'XYZ')
  assert.equal(paymentMethodLabel(null), '')
})

test('payment method text for UI drops the TM/CK code and keeps the Vietnamese label', () => {
  assert.equal(paymentMethodText('TM'), 'Tiền mặt')
  assert.equal(paymentMethodText('CK'), 'Chuyển khoản')
  assert.equal(paymentMethodText('TM/CK'), 'Tiền mặt hoặc chuyển khoản')
  assert.equal(paymentMethodText('XYZ'), 'XYZ')
  assert.equal(paymentMethodText(null), '')
})

test('move notice names the batch and its dates, and drops them without a batch', () => {
  assert.equal(
    consumerMoveNotice({ id: 9, dateFrom: '2026-12-01', dateTo: '2026-12-07' }),
    'Đơn này đã nằm trong file khách lẻ đợt #9 (01/12/2026 – 07/12/2026). Lưu thì đơn chuyển sang hóa đơn có MST. Nếu kế toán đã lập hóa đơn khách lẻ cho đơn này, báo kế toán xử lý hóa đơn đó.',
  )
  assert.equal(
    consumerMoveNotice(null),
    'Đơn này đã nằm trong file khách lẻ. Lưu thì đơn chuyển sang hóa đơn có MST. Nếu kế toán đã lập hóa đơn khách lẻ cho đơn này, báo kế toán xử lý hóa đơn đó.',
  )
})

const consumerEInvoice = (overrides) => ({
  exported: true,
  buyerType: 'CONSUMER',
  exportCount: 1,
  lastExportedAt: '2026-12-07T16:00:00',
  lastExportedById: 1,
  lastExportedBy: 'Chủ',
  batchId: 9,
  openCorrection: false,
  correctedAfterExport: false,
  ...overrides,
})

test('consumer order shows batch download, re-export and move buttons for owner and branch manager', () => {
  for (const role of ['OWNER', 'BRANCH_MANAGER']) {
    const html = renderDetail(
      detailOrder({
        actions: { canExportEInvoice: true, canCancel: false },
        einvoice: consumerEInvoice(),
      }),
      role,
    )
    for (const label of [
      'Tải lại file đợt',
      'Xuất lại đơn này',
      'Xuất riêng đơn này',
    ]) {
      const tag = buttonTag(html, label)
      assert.ok(tag, label + ' ' + role)
      assert.doesNotMatch(tag, /disabled/)
    }
    assert.doesNotMatch(html, /Sửa và xuất lại|>Xuất HĐĐT</)
  }
})

test('consumer order without export permission keeps only the batch download', () => {
  const html = renderDetail(
    detailOrder({
      actions: { canExportEInvoice: false, canCancel: false },
      einvoice: consumerEInvoice(),
    }),
    'OWNER',
  )
  assert.ok(buttonTag(html, 'Tải lại file đợt'))
  assert.doesNotMatch(html, /Xuất lại đơn này|Xuất riêng đơn này/)
})

test('staff never sees consumer export buttons', () => {
  const html = renderDetail(
    detailOrder({
      actions: { canExportEInvoice: true, canCancel: false },
      einvoice: consumerEInvoice(),
    }),
    'STAFF',
  )
  assert.doesNotMatch(
    html,
    /Tải lại file đợt|Xuất lại đơn này|Xuất riêng đơn này/,
  )
})

test('company order keeps only the re-export-with-MST button', () => {
  const html = renderDetail(
    detailOrder({
      actions: { canExportEInvoice: true, canCancel: false },
      einvoice: consumerEInvoice({ buyerType: 'COMPANY', batchId: null }),
    }),
    'OWNER',
  )
  assert.ok(buttonTag(html, 'Sửa và xuất lại'))
  assert.doesNotMatch(
    html,
    /Tải lại file đợt|Xuất lại đơn này|Xuất riêng đơn này/,
  )
})

test('move notice is shown only before saving a consumer order', () => {
  assert.equal(moveNoticeShown(true, false), true)
  assert.equal(moveNoticeShown(true, true), false)
  assert.equal(moveNoticeShown(false, false), false)
})

test('reason field is labelled for a move and for a correction', () => {
  assert.equal(reasonFieldLabel(true), 'Lý do chuyển')
  assert.equal(reasonFieldLabel(false), 'Lý do sửa')
})

test('individual buyer needs only a name; tax code is optional and must be 10 or 12 digits', () => {
  const individual = {
    name: 'Nguyễn Văn A',
    taxCode: '',
    address: '',
    phone: '',
    email: '',
    reason: '',
  }
  assert.deepEqual(validateIndividualBuyer(individual), {})
  assert.equal(
    validateIndividualBuyer({ ...individual, name: '  ' }).name,
    'Vui lòng nhập họ tên người mua.',
  )
  assert.equal(
    validateIndividualBuyer({ ...individual, name: 'a'.repeat(401) }).name,
    'Họ tên người mua tối đa 400 ký tự.',
  )
  for (const taxCode of ['0101234567', '012345678901', ' 012345678901 '])
    assert.deepEqual(validateIndividualBuyer({ ...individual, taxCode }), {})
  for (const taxCode of [
    '01012345678',
    '0101234567001',
    '0101234567-001',
    'ABC1234567',
  ])
    assert.equal(
      validateIndividualBuyer({ ...individual, taxCode }).taxCode,
      'Số định danh cá nhân gồm 12 chữ số, hoặc mã số thuế cá nhân gồm 10 chữ số.',
    )
  assert.equal(
    validateIndividualBuyer({ ...individual, address: 'x'.repeat(501) })
      .address,
    'Địa chỉ tối đa 500 ký tự.',
  )
  assert.equal(
    validateIndividualBuyer({ ...individual, reason: 'x'.repeat(501) }).reason,
    'Lý do tối đa 500 ký tự.',
  )
})

test('buildIndividualBody sends no contact, drops blank fields and reason only after export', () => {
  const buyer = {
    name: '  Nguyễn Văn A ',
    taxCode: ' 012345678901 ',
    address: '  ',
    phone: '',
    email: ' a@b.vn ',
    contact: 'bỏ qua',
  }
  const first = buildIndividualBody(buyer, ' sửa ', false)
  assert.deepEqual(first, {
    name: 'Nguyễn Văn A',
    taxCode: '012345678901',
    address: undefined,
    phone: undefined,
    email: 'a@b.vn',
    reason: undefined,
  })
  assert.equal('contact' in first, false)
  assert.equal(buildIndividualBody(buyer, ' đổi SĐT ', true).reason, 'đổi SĐT')
  assert.equal(buildIndividualBody(buyer, '  ', true).reason, undefined)
})

test('defaultTab keeps the saved type and opens the company tab only for a 10-digit tax code', () => {
  assert.equal(
    defaultTab({ buyerType: 'INDIVIDUAL', buyer: { taxCode: '0101234567' } }),
    'INDIVIDUAL',
  )
  assert.equal(
    defaultTab({ buyerType: 'COMPANY', buyer: { taxCode: null } }),
    'COMPANY',
  )
  assert.equal(
    defaultTab({ buyerType: null, buyer: { taxCode: '0101234567' } }),
    'COMPANY',
  )
  assert.equal(
    defaultTab({ buyerType: null, buyer: { taxCode: '0101234567-001' } }),
    'COMPANY',
  )
  assert.equal(
    defaultTab({ buyerType: 'CONSUMER', buyer: { taxCode: '0123456789001' } }),
    'COMPANY',
  )
  assert.equal(
    defaultTab({ buyerType: null, buyer: { taxCode: '012345678901' } }),
    'INDIVIDUAL',
  )
  assert.equal(
    defaultTab({ buyerType: null, buyer: { taxCode: '' } }),
    'INDIVIDUAL',
  )
})

test('tab labels and the type-change notice cover both directions and stay empty for the same type', () => {
  assert.deepEqual(einvoiceTabLabels, {
    COMPANY: 'Khách có MST',
    INDIVIDUAL: 'Cá nhân',
  })
  assert.equal(
    typeChangeNotice('COMPANY', 'INDIVIDUAL'),
    'Đơn sẽ đổi từ hóa đơn có MST sang hóa đơn cá nhân; báo kế toán nếu đã lập hóa đơn.',
  )
  assert.equal(
    typeChangeNotice('INDIVIDUAL', 'COMPANY'),
    'Đơn sẽ đổi từ hóa đơn cá nhân sang hóa đơn có MST; báo kế toán nếu đã lập hóa đơn.',
  )
  assert.equal(typeChangeNotice('COMPANY', 'COMPANY'), '')
})

test('saveResultMessage says the type changed only for a counted save with TYPE_CHANGED', () => {
  assert.equal(
    saveResultMessage({
      counted: true,
      warning: null,
      causes: ['TYPE_CHANGED'],
    }).message,
    'Đã đổi loại người mua và tải file HĐĐT.',
  )
  assert.equal(
    saveResultMessage({
      counted: true,
      warning: null,
      causes: ['BUYER_CHANGED'],
    }).message,
    'Đã lưu và tải file HĐĐT.',
  )
  assert.equal(
    saveResultMessage({
      counted: false,
      warning: null,
      causes: ['TYPE_CHANGED'],
    }).message,
    'Không có thông tin nào thay đổi, chỉ tải lại file.',
  )
})

test('move notice on the individual tab says the order becomes a named individual invoice', () => {
  const text = consumerMoveNotice(null, 'INDIVIDUAL')
  assert.equal(
    text,
    'Đơn này đã nằm trong file khách lẻ. Lưu thì đơn chuyển sang hóa đơn cá nhân ghi tên. Nếu kế toán đã lập hóa đơn khách lẻ cho đơn này, báo kế toán xử lý hóa đơn đó.',
  )
  assert.doesNotMatch(text, /có MST/)
})

test('individual export rows leave the company name empty and put the person name in the contact row', () => {
  const rows = buildOrderEInvoiceRows({
    ...company,
    buyerType: 'INDIVIDUAL',
    buyer: {
      name: 'Nguyễn Văn A',
      taxCode: '012345678901',
      address: null,
      contact: null,
      phone: '0901234567',
      email: null,
    },
  })
  assert.equal(rowValue(rows, 'Tên đơn vị mua'), '')
  assert.equal(
    rows.some((row) => row[0] === 'Mã số thuế người mua'),
    false,
  )
  assert.equal(rowValue(rows, 'MST / Số định danh người mua'), '012345678901')
  assert.equal(rowValue(rows, 'Họ tên người mua hàng'), 'Nguyễn Văn A')
})

test('re-export header names a change of buyer type', () => {
  const rows = buildOrderEInvoiceRows(
    { ...company, exportCount: 2 },
    { causes: ['TYPE_CHANGED'], changedFields: [] },
  )
  assert.equal(rows[0][0], 'Xuất lại lần 2: đã đổi loại người mua')
})

test('a tax code fits a tab: company 10 or 10-3 digits, person 12 or 10 digits, empty fits both', () => {
  assert.equal(taxCodeFits('COMPANY', '0123456789'), true)
  assert.equal(taxCodeFits('COMPANY', '0123456789-001'), true)
  assert.equal(taxCodeFits('COMPANY', '0123456789001'), true)
  assert.equal(taxCodeFits('COMPANY', '001203004567'), false)
  assert.equal(taxCodeFits('INDIVIDUAL', '001203004567'), true)
  assert.equal(taxCodeFits('INDIVIDUAL', '0123456789'), true)
  assert.equal(taxCodeFits('INDIVIDUAL', '0123456789-001'), false)
  assert.equal(taxCodeFits('INDIVIDUAL', ' '), true)
})

test('switching tabs stashes a tax code the new tab cannot take and brings it back', () => {
  // 10-3 digits -> Cá nhân: the box is empty, no error before typing; back -> filled again.
  let step = switchTaxCode('COMPANY', 'INDIVIDUAL', '0123456789-001', {})
  assert.deepEqual(step, { taxCode: '', stash: { COMPANY: '0123456789-001' } })
  step = switchTaxCode('INDIVIDUAL', 'COMPANY', step.taxCode, step.stash)
  assert.deepEqual(step, { taxCode: '0123456789-001', stash: {} })
  // 12-digit ID -> Có MST and back.
  step = switchTaxCode('INDIVIDUAL', 'COMPANY', '001203004567', {})
  assert.deepEqual(step, { taxCode: '', stash: { INDIVIDUAL: '001203004567' } })
  step = switchTaxCode('COMPANY', 'INDIVIDUAL', '', step.stash)
  assert.deepEqual(step, { taxCode: '001203004567', stash: {} })
  // 10 digits fit both tabs: kept as is.
  assert.deepEqual(switchTaxCode('COMPANY', 'INDIVIDUAL', '0123456789', {}), {
    taxCode: '0123456789',
    stash: {},
  })
  // Typed a new value on the other tab: what was typed wins, the stash for that tab is dropped.
  step = switchTaxCode('COMPANY', 'INDIVIDUAL', '0123456789-001', {})
  step = switchTaxCode('INDIVIDUAL', 'COMPANY', '0987654321', step.stash)
  assert.deepEqual(step, { taxCode: '0987654321', stash: {} })
})

test('history labels a re-export that changes the buyer type or leaves the walk-in batch', () => {
  // BE order: newest first.
  const events = [
    {
      text: 'EINVOICE_REEXPORTED',
      at: '2026-12-12T12:00:00',
      buyerType: 'INDIVIDUAL',
    },
    {
      text: 'EINVOICE_REEXPORTED',
      at: '2026-12-12T11:00:00',
      buyerType: 'COMPANY',
    },
    {
      text: 'EINVOICE_REEXPORTED',
      at: '2026-12-12T10:30:00',
      buyerType: 'COMPANY',
    },
    { text: 'EINVOICE_BATCHED', at: '2026-12-12T10:00:00', buyerType: null },
    { text: 'COMPLETED', at: '2026-12-12T09:00:00', buyerType: null },
  ]
  assert.deepEqual(einvoiceHistoryLabels(events), [
    'Xuất lại HĐĐT (đổi sang cá nhân)',
    'Xuất lại HĐĐT (có MST)',
    'Xuất riêng HĐĐT (có MST)',
    null,
    null,
  ])
  assert.deepEqual(
    einvoiceHistoryLabels([
      {
        text: 'EINVOICE_REEXPORTED',
        at: '2026-12-12T11:00:00',
        buyerType: 'COMPANY',
      },
      {
        text: 'EINVOICE_EXPORTED',
        at: '2026-12-12T10:00:00',
        buyerType: 'INDIVIDUAL',
      },
    ]),
    ['Xuất lại HĐĐT (đổi sang có MST)', 'Xuất HĐĐT (cá nhân)'],
  )
  // A re-export of a walk-in order inside its batch has no buyer type: default label.
  assert.deepEqual(
    einvoiceHistoryLabels([
      {
        text: 'EINVOICE_REEXPORTED',
        at: '2026-12-12T11:00:00',
        buyerType: null,
      },
      { text: 'EINVOICE_BATCHED', at: '2026-12-12T10:00:00', buyerType: null },
    ]),
    [null, null],
  )
  // A first export recorded before 11/12 has no buyer type: only companies were exported on their own then.
  assert.deepEqual(
    einvoiceHistoryLabels([
      {
        text: 'EINVOICE_REEXPORTED',
        at: '2026-12-12T11:00:00',
        buyerType: 'INDIVIDUAL',
      },
      { text: 'EINVOICE_EXPORTED', at: '2026-12-10T10:00:00', buyerType: null },
    ]),
    ['Xuất lại HĐĐT (đổi sang cá nhân)', null],
  )
  // Same buyer type again: the type is still shown.
  assert.deepEqual(
    einvoiceHistoryLabels([
      {
        text: 'EINVOICE_REEXPORTED',
        at: '2026-12-12T11:00:00',
        buyerType: 'INDIVIDUAL',
      },
      {
        text: 'EINVOICE_EXPORTED',
        at: '2026-12-12T10:00:00',
        buyerType: 'INDIVIDUAL',
      },
    ]),
    ['Xuất lại HĐĐT (cá nhân)', 'Xuất HĐĐT (cá nhân)'],
  )
})
