import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const store = {
  name: 'Chi nhánh Quận 1',
  address: '1 Lê Lợi, Quận 1',
  phone: '0900000000',
  taxCode: null,
}

const retailSmall = {
  documentType: 'SALES_ORDER',
  form: 'SALES_INVOICE',
  id: 1,
  number: 'DH-0001',
  status: 'COMPLETED',
  documentDate: '2026-11-20T10:30:00',
  printedAt: '2026-11-20T10:31:00',
  printedBy: 'Nguyễn Văn A',
  store,
  counterpart: null,
  lines: [
    {
      no: 1,
      productId: 1,
      sku: 'BUG-1',
      partName: 'Bugi NGK',
      baseUnit: 'cái',
      lotId: null,
      manufacturerLotNo: null,
      quantity: 2,
      unitPrice: 450000,
      amount: 900000,
    },
    {
      no: 2,
      productId: 2,
      sku: 'OIL-1',
      partName: 'Dầu nhớt',
      baseUnit: 'chai',
      lotId: null,
      manufacturerLotNo: null,
      quantity: 3,
      unitPrice: 300000,
      amount: 900000,
    },
  ],
  totals: {
    referenceTotal: 1800000,
    discountAmount: 0,
    discountRate: 0,
    total: 1800000,
    paid: 1800000,
    credit: 0,
    deposit: null,
    amountDue: 1800000,
  },
  payment: null,
  note: 'PAID',
  title: 'Phiếu bán hàng',
  layout: 'SMALL',
}

const wholesaleLarge = {
  ...retailSmall,
  number: 'DH-0002',
  store: { ...store, name: 'Công ty ABC', taxCode: '0101234567' },
  counterpart: {
    name: 'Nguyễn Thị B',
    address: '2 Trần Hưng Đạo',
    phone: null,
    taxCode: '0109876543',
  },
  lines: [
    {
      no: 1,
      productId: 1,
      sku: 'BUG-1',
      partName: 'Bugi NGK',
      baseUnit: 'cái',
      lotId: null,
      manufacturerLotNo: null,
      quantity: 20,
      unitPrice: 95000,
      amount: 1900000,
    },
  ],
  totals: {
    referenceTotal: 2000000,
    discountAmount: 100000,
    discountRate: 5,
    total: 1900000,
    paid: 0,
    credit: 1800000,
    deposit: 100000,
    amountDue: 1800000,
  },
  note: 'CREDIT',
  layout: 'LARGE',
}

const depositReceipt = {
  documentType: 'PAYMENT',
  form: 'PAYMENT_RECEIPT',
  id: 9,
  number: 'PT-0009',
  status: 'CONFIRMED',
  documentDate: '2026-11-22T09:00:00',
  printedAt: '2026-11-22T09:01:00',
  printedBy: 'Trần C',
  store,
  counterpart: { name: 'Lê D', address: null, phone: null, taxCode: null },
  lines: [],
  totals: null,
  payment: {
    paymentType: 'DEPOSIT',
    paymentMethod: 'CASH',
    amount: 500000,
    tenderedAmount: null,
    changeGiven: null,
    transactionReference: null,
    allocations: [],
    depositExpiresOn: '2026-11-30',
  },
  note: null,
  title: 'Phiếu thu tiền cọc',
  layout: null,
}

let server

before(async () => {
  server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
  })
})

after(async () => {
  await server?.close()
})

async function render(file, props) {
  const { default: Sheet } = await server.ssrLoadModule(file)
  return renderToStaticMarkup(createElement(Sheet, props))
}

test('retail slip shows shop header, branch, contact phone, amount in words and no logo', async () => {
  const html = await render(
    '/src/modules/documents/print/PrintSheetSmall.tsx',
    { data: retailSmall },
  )
  assert.match(html, /Phụ Tùng Nga Minh/)
  assert.match(html, /Chi nhánh Quận 1/)
  assert.match(html, /MS\.Nga: 0900000000/)
  assert.doesNotMatch(html, /<img/)
  assert.doesNotMatch(html, /MotoFlow/)
  assert.match(html, /Khách phải trả/)
  assert.match(html, /Bằng chữ: Một triệu tám trăm nghìn đồng chẵn/)
  assert.doesNotMatch(html, /Khách đưa/)
  assert.doesNotMatch(html, /Chiết khấu|Đã cọc/)
})

test('retail slip converts Nga Minh branch name and prefers owner phone when provided', async () => {
  const html = await render(
    '/src/modules/documents/print/PrintSheetSmall.tsx',
    {
      data: {
        ...retailSmall,
        ownerPhone: '0912000002',
        store: { ...store, name: 'Nga Minh Cầu Giấy', phone: '0243 7934 112' },
      },
    },
  )
  assert.match(html, /Phụ Tùng Nga Minh/)
  assert.match(html, /Chi nhánh Cầu Giấy/)
  assert.match(html, /MS\.Nga: 0912000002/)
})

test('retail slip prints total minus deposit as the amount due when nothing is paid yet', async () => {
  const unpaid = {
    ...retailSmall,
    totals: {
      ...retailSmall.totals,
      total: 950000,
      discountAmount: 50000,
      deposit: 300000,
      paid: 0,
      amountDue: 700000,
    },
  }
  const html = await render(
    '/src/modules/documents/print/PrintSheetSmall.tsx',
    { data: unpaid },
  )
  assert.match(html, /Chiết khấu/)
  assert.match(html, /Đã cọc/)
  assert.match(html, /Khách phải trả<\/span><span>650\.000(?!\d)/)
  assert.match(html, /Bằng chữ: Sáu trăm năm mươi nghìn đồng chẵn/)
})

test('retail slip prints total minus deposit as the amount due when the backend sends amountDue 0', async () => {
  const paid = {
    ...retailSmall,
    totals: {
      ...retailSmall.totals,
      total: 950000,
      discountAmount: 50000,
      deposit: 300000,
      paid: 650000,
      amountDue: 0,
    },
  }
  const html = await render(
    '/src/modules/documents/print/PrintSheetSmall.tsx',
    { data: paid },
  )
  assert.match(html, /Chiết khấu/)
  assert.match(html, /Đã cọc/)
  assert.match(html, /Khách phải trả<\/span><span>650\.000(?!\d)/)
})

test('retail slip prints brand, branch, address, tax code and business location code when set', async () => {
  const html = await render(
    '/src/modules/documents/print/PrintSheetSmall.tsx',
    {
      data: {
        ...retailSmall,
        store: {
          ...store,
          name: 'Nga Minh Cầu Giấy',
          address: '88 Trần Thái Tông, Cầu Giấy',
          taxCode: '0101234567',
          businessLocationCode: '00002',
        },
      },
    },
  )
  assert.match(html, /Phụ Tùng Nga Minh/)
  assert.match(html, /Chi nhánh Cầu Giấy/)
  assert.match(html, /88 Trần Thái Tông, Cầu Giấy/)
  assert.match(html, /Mã số thuế: 0101234567/)
  assert.match(html, /Mã địa điểm kinh doanh: 00002/)
  const title = html.indexOf('Phiếu bán hàng')
  assert.ok(html.indexOf('Mã địa điểm kinh doanh') < title)
})

test('retail slip leaves out address, tax code and location lines when they are null', async () => {
  const html = await render(
    '/src/modules/documents/print/PrintSheetSmall.tsx',
    { data: retailSmall },
  )
  assert.doesNotMatch(html, /Mã số thuế|Mã địa điểm kinh doanh/)
  assert.match(html, /1 Lê Lợi, Quận 1/)
})

test('wholesale A5 sheet prints the store business location code under its name', async () => {
  const html = await render(
    '/src/modules/documents/print/PrintSheetLarge.tsx',
    {
      data: {
        ...wholesaleLarge,
        store: { ...wholesaleLarge.store, businessLocationCode: '00001' },
      },
    },
  )
  assert.match(html, /Đơn vị bán hàng: Công ty ABC/)
  assert.match(html, /Mã địa điểm kinh doanh: 00001/)
})

test('standard sheet prints deposit and amount still due when set', async () => {
  const html = await render(
    '/src/modules/documents/print/PrintSheetStandard.tsx',
    {
      data: {
        ...wholesaleLarge,
        layout: null,
        form: 'SALES_INVOICE',
        totals: {
          ...wholesaleLarge.totals,
          deposit: 300000,
          paid: 0,
          credit: 1000000,
          amountDue: 600000,
        },
      },
    },
  )
  assert.match(html, /Tiền cọc<\/dt><dd>300\.000/)
  assert.match(html, /Còn phải trả<\/dt><dd>600\.000/)
})

test('standard sheet hides deposit and amount still due when they are empty or zero', async () => {
  const html = await render(
    '/src/modules/documents/print/PrintSheetStandard.tsx',
    {
      data: {
        ...wholesaleLarge,
        layout: null,
        form: 'SALES_INVOICE',
        totals: {
          ...wholesaleLarge.totals,
          deposit: 0,
          paid: 1900000,
          credit: 0,
          amountDue: 0,
        },
      },
    },
  )
  assert.doesNotMatch(html, /Tiền cọc/)
  assert.doesNotMatch(html, /Còn phải trả/)
})

test('standard sheet prints the business location code of both stores on a transfer', async () => {
  const html = await render(
    '/src/modules/documents/print/PrintSheetStandard.tsx',
    {
      data: {
        ...wholesaleLarge,
        documentType: 'TRANSFER_ORDER',
        form: 'STOCK_ISSUE_NOTE',
        layout: null,
        totals: null,
        payment: null,
        store: {
          ...store,
          name: 'Nga Minh Cầu Giấy',
          businessLocationCode: '00002',
        },
        counterpart: {
          ...store,
          name: 'Kho tổng Nga Minh',
          businessLocationCode: '00001',
        },
        transport: { delivererName: 'Lê Văn C', vehiclePlateNo: '29C1-123.45' },
      },
    },
  )
  assert.match(html, /Mã địa điểm kinh doanh: 00002/)
  assert.match(html, /Mã địa điểm kinh doanh: 00001/)
  assert.match(html, /Người giao hàng<\/dt><dd>Lê Văn C/)
  assert.match(html, /Biển số xe<\/dt><dd>29C1-123\.45/)
})

test('standard sheet prints no transport rows when the backend sends none', async () => {
  const html = await render(
    '/src/modules/documents/print/PrintSheetStandard.tsx',
    {
      data: { ...wholesaleLarge, layout: null, transport: null },
    },
  )
  assert.doesNotMatch(html, /Người giao hàng|Biển số xe/)
})

test('wholesale A5 sheet shows both tax codes, amount in words and signatures', async () => {
  const html = await render(
    '/src/modules/documents/print/PrintSheetLarge.tsx',
    { data: wholesaleLarge },
  )
  assert.match(html, /0101234567/)
  assert.match(html, /0109876543/)
  assert.match(html, /Một triệu tám trăm nghìn đồng chẵn/)
  assert.match(html, /Người mua hàng/)
  assert.match(html, /Người bán hàng/)
  assert.match(html, /Tên đơn vị/)
  for (const header of [
    'STT',
    'Tên hàng',
    'ĐVT',
    'SL',
    'Đơn giá',
    'Thành tiền',
  ])
    assert.match(html, new RegExp(`<th[^>]*>${header}</th>`))
  assert.match(html, /Ghi nợ/)
  assert.match(html, /\(5%\)/)
})

test('wholesale A5 sheet shows total minus deposit even when amountDue is 0', async () => {
  const paid = {
    ...wholesaleLarge,
    totals: {
      ...wholesaleLarge.totals,
      total: 1900000,
      deposit: 100000,
      paid: 500000,
      credit: 0,
      amountDue: 1300000,
    },
  }
  const html = await render(
    '/src/modules/documents/print/PrintSheetLarge.tsx',
    { data: paid },
  )
  assert.match(html, /Khách phải trả<\/span><span>1\.800\.000(?!\d)/)
  assert.match(html, /Số tiền bằng chữ: Một triệu tám trăm nghìn đồng chẵn/)
})

test('fully paid slip shows "Khách phải trả" and "Khách đã trả" in both sizes, with no leftover labels', async () => {
  const sizes = [
    ['/src/modules/documents/print/PrintSheetSmall.tsx', retailSmall],
    ['/src/modules/documents/print/PrintSheetLarge.tsx', wholesaleLarge],
  ]
  for (const [file, base] of sizes) {
    const html = await render(file, {
      data: {
        ...base,
        totals: {
          ...base.totals,
          total: 1800000,
          deposit: null,
          paid: 1800000,
          credit: 0,
          amountDue: 0,
        },
      },
    })
    assert.match(html, /Khách phải trả/)
    assert.match(html, /Khách đã trả/)
    assert.doesNotMatch(html, /Còn phải trả/)
    assert.doesNotMatch(html, /Còn lại/)
    assert.doesNotMatch(html, /Khách cần thanh toán/)
  }
})

test('part-paid slip with no credit shows "Còn lại" for the rest in both sizes', async () => {
  const sizes = [
    ['/src/modules/documents/print/PrintSheetSmall.tsx', retailSmall],
    ['/src/modules/documents/print/PrintSheetLarge.tsx', wholesaleLarge],
  ]
  for (const [file, base] of sizes) {
    const html = await render(file, {
      data: {
        ...base,
        totals: {
          ...base.totals,
          total: 1800000,
          deposit: null,
          paid: 500000,
          credit: 0,
          amountDue: 1300000,
        },
      },
    })
    assert.match(html, /Khách đã trả/)
    assert.match(html, /Còn lại/)
    assert.match(html, /1\.300\.000(?!\d)/)
    assert.doesNotMatch(html, /Còn phải thu/)
  }
})

test('deposit receipt renders its title, type and expiry date', async () => {
  const html = await render(
    '/src/modules/documents/print/PrintSheetStandard.tsx',
    { data: depositReceipt },
  )
  assert.match(html, /Phiếu thu tiền cọc/)
  assert.match(html, /Thu tiền cọc/)
  assert.match(html, /30\/11\/2026/)
})

test('deposit receipt has no signature boxes, other payment receipts keep them', async () => {
  const file = '/src/modules/documents/print/PrintSheetStandard.tsx'
  const deposit = await render(file, { data: depositReceipt })
  assert.doesNotMatch(deposit, /docs-signatures/)
  const orderPayment = await render(file, {
    data: {
      ...depositReceipt,
      title: 'Phiếu thu',
      payment: { ...depositReceipt.payment, paymentType: 'ORDER_PAYMENT' },
    },
  })
  assert.match(orderPayment, /docs-signatures/)
  assert.match(orderPayment, /Người lập/)
})
