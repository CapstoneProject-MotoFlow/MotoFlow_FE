import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, before, test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { createServer } from 'vite'

let server, cache, DocumentPrintPage, afterDepositRoute, resetMixedDepositPrintScroll
const path = (id) => '/documents/PAYMENT/' + id
const result = { ok: true, paymentId: 32, verified: true }

before(async () => {
  cache = await mkdtemp(join(tmpdir(), 'motoflow-deposit-print-test-'))
  server = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    configFile: false,
    cacheDir: cache,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    appType: 'custom',
    plugins: [
      {
        name: 'fixture-deposit-documents',
        enforce: 'pre',
        transform(code, id) {
          if (
            id.replaceAll('\\', '/').endsWith('/src/modules/inventory/api.ts')
          )
            return 'export const useInventoryData = (...args) => globalThis.__mixedDepositPrintFixture(...args)'
        },
      },
    ],
  })
  ;({ default: DocumentPrintPage } = await server.ssrLoadModule(
    '/src/modules/documents/DocumentPrintPage.tsx',
  ))
  ;({ afterDepositRoute } = await server.ssrLoadModule(
    '/src/modules/sales/salesDeposit.ts',
  ))
  ;({ resetMixedDepositPrintScroll } = await server.ssrLoadModule(
    '/src/modules/documents/printScroll.ts',
  ))
})
after(async () => {
  delete globalThis.__mixedDepositPrintFixture
  await server?.close()
  if (cache) await rm(cache, { recursive: true, force: true })
})

function fixtures() {
  const responses = {}
  for (const [id, method, amount] of [
    [31, 'CASH', 125000],
    [32, 'BANK_TRANSFER', 230000],
  ]) {
    responses[path(id)] = {
      data: {
        document: { id, type: 'PAYMENT', printForms: ['PAYMENT_RECEIPT'] },
        content: {
          salesOrderId: 9,
          paymentType: 'DEPOSIT',
          paymentMethod: method,
        },
      },
    }
    responses[path(id) + '/print'] = {
      data: {
        id,
        number: 'PT-' + id,
        documentType: 'PAYMENT',
        form: 'PAYMENT_RECEIPT',
        documentDate: '2026-12-19',
        store: { name: 'Kho' },
        lines: [],
        payment: {
          paymentType: 'DEPOSIT',
          paymentMethod: method,
          amount,
          allocations: [],
        },
      },
    }
  }
  return responses
}
function render(url, responses) {
  const requests = []
  globalThis.__mixedDepositPrintFixture = (
    url,
    params,
    revision,
    enabled = true,
  ) => {
    if (!enabled) return {}
    requests.push([url, params?.form])
    assert.ok(responses[url], 'unexpected API read ' + url)
    return { ...responses[url], retry() {}, reload() {} }
  }
  const html = renderToStaticMarkup(
    h(
      MemoryRouter,
      { initialEntries: [url] },
      h(
        Routes,
        null,
        h(Route, {
          path: '/documents/:type/:id/print',
          element: h(DocumentPrintPage),
        }),
      ),
    ),
  )
  return { html, requests }
}
const mixedPath = () =>
  afterDepositRoute({ ...result, paymentIds: [31, 32], mixed: true }, 9).to

test('verified mixed deposit prints both original receipts, in one view and the server order', () => {
  const { html, requests } = render(mixedPath(), fixtures())
  assert.deepEqual(requests, [
    [path(31), undefined],
    [path(31) + '/print', 'PAYMENT_RECEIPT'],
    [path(32), undefined],
    [path(32) + '/print', 'PAYMENT_RECEIPT'],
  ])
  const sheets = [...html.matchAll(/<article\b.*?<\/article>/gs)].map(
    ([sheet]) => sheet,
  )
  assert.equal(sheets.length, 2)
  assert.match(sheets[0], /PT-31.*Tiền mặt.*125\.000/s)
  assert.match(sheets[1], /PT-32.*Chuyển khoản.*230\.000/s)
  assert.match(html, /In cả hai phiếu/)
  assert.match(html, /href="\/sales-orders\/9"/)
})

test('opening a mixed deposit print page resets the previous page scroll', () => {
  const previous = globalThis.window
  const calls = []
  globalThis.window = { scrollTo: (...args) => calls.push(args) }
  try {
    resetMixedDepositPrintScroll()
    assert.deepEqual(calls, [[0, 0]])
  } finally {
    if (previous === undefined) delete globalThis.window
    else globalThis.window = previous
  }
})

test('one receipt cannot be printed as a complete deposit if the second is missing or loading', () => {
  for (const state of [
    { error: 'Không tải được phiếu chuyển khoản' },
    { loading: true },
  ]) {
    const responses = fixtures()
    responses[path(32) + '/print'] = state
    const { html } = render(mixedPath(), responses)
    assert.doesNotMatch(html, /<article|In cả hai phiếu/)
    assert.match(html, state.error ? /Thử lại/ : /Đang tải/)
  }
})

test('two receipts must belong to the same order and the expected methods', () => {
  for (const patch of [
    { salesOrderId: 22 },
    { paymentMethod: 'CASH' },
    { paymentType: 'REFUND' },
  ]) {
    const responses = fixtures()
    Object.assign(responses[path(32)].data.content, patch)
    const { html, requests } = render(mixedPath(), responses)
    assert.match(html, /không khớp/)
    assert.doesNotMatch(html, /<article|In cả hai phiếu/)
    assert.ok(!requests.some(([url]) => url === path(32) + '/print'))
  }
})

test('one-method and legacy single receipts keep their original print route', () => {
  for (const extra of [{}, { paymentIds: [] }, { paymentIds: [32] }])
    assert.deepEqual(afterDepositRoute({ ...result, ...extra }, 9), {
      to: path(32) + '/print',
    })
})

test('missing or invalid IDs for a confirmed mixed deposit return to the order, not a partial print or retry', () => {
  for (const paymentIds of [undefined, [], [32], [32, 32], [0, 32]]) {
    const route = afterDepositRoute({ ...result, paymentIds, mixed: true }, 9)
    assert.equal(route.to, '/sales-orders/9')
    assert.match(route.notice, /không thu lại/)
  }
})
