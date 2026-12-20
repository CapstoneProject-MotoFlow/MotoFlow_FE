import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'

let server, paymentCorrectionDisplay, uniqueDocumentLinks

before(async () => {
  server = await createServer({
    configFile: false,
    server: { middlewareMode: true, ws: false, watch: null },
    appType: 'custom',
  })
  ;({ paymentCorrectionDisplay } = await server.ssrLoadModule(
    '/src/modules/documents/correctionDisplay.ts',
  ))
  ;({ uniqueDocumentLinks } = await server.ssrLoadModule(
    '/src/modules/documents/recordLinks.ts',
  ))
})

after(async () => server?.close())

test('payment correction uses the server preview after prior corrections and omits an invented delta before preview', () => {
  const original = 100_000
  const noPreview = paymentCorrectionDisplay(original, undefined, 14)
  assert.deepEqual(noPreview, {
    label: 'Số tiền gốc',
    amount: 100_000,
    delta: null,
  })

  const preview = {
    amountLines: [
      {
        paymentId: 14,
        receivableId: null,
        label: 'Số tiền khoản thu #14',
        before: 80_000,
        amountChange: 10_000,
        after: 90_000,
      },
    ],
    stockLines: [],
    postingDate: null,
    totalValue: null,
  }
  assert.deepEqual(paymentCorrectionDisplay(original, preview, 14), {
    label: 'Đang ghi',
    amount: 80_000,
    delta: 10_000,
  })
  assert.deepEqual(paymentCorrectionDisplay(original, preview, 15), {
    label: 'Số tiền gốc',
    amount: 100_000,
    delta: null,
  })
})

test('document links remove duplicate records by record type and ID only', () => {
  const source = (recordType, id, number) => ({
    recordType,
    id,
    number,
    status: null,
    documentType: null,
    note: null,
  })
  const links = [
    source('RECEIVABLE', 1, '#1'),
    source('RECEIVABLE', 1, '#1'),
    source('SALES_ORDER', 3, '#3'),
    source('PAYMENT', 1, '#1'),
  ]
  assert.deepEqual(uniqueDocumentLinks(links), [links[0], links[2], links[3]])
})
