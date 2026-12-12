import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'

let server
let helpers

before(async () => {
  server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
  })
  helpers = await server.ssrLoadModule('/src/modules/sales/listDateRange.ts')
})

after(async () => {
  await server?.close()
})

const TODAY = '2026-12-12'

test('sales range with both dates blank is today only', () => {
  assert.deepEqual(helpers.shownSalesRange('', '', TODAY), {
    from: TODAY,
    to: TODAY,
  })
})

test('sales range with only "from" runs to today, or stays on a future from-date', () => {
  assert.deepEqual(helpers.shownSalesRange('2026-12-01', '', TODAY), {
    from: '2026-12-01',
    to: TODAY,
  })
  assert.deepEqual(helpers.shownSalesRange('2026-12-20', '', TODAY), {
    from: '2026-12-20',
    to: '2026-12-20',
  })
})

test('sales range with only "to" is that one day', () => {
  assert.deepEqual(helpers.shownSalesRange('', '2026-11-30', TODAY), {
    from: '2026-11-30',
    to: '2026-11-30',
  })
})

test('sales range keeps both typed dates', () => {
  assert.deepEqual(helpers.shownSalesRange('2026-11-01', '2026-11-30', TODAY), {
    from: '2026-11-01',
    to: '2026-11-30',
  })
})

test('30-day range with both blank ends today and starts 29 days back', () => {
  assert.deepEqual(helpers.shownRecentRange('', '', 30, TODAY), {
    from: '2026-11-13',
    to: TODAY,
  })
})

test('30-day range with only "to" starts 29 days before that date', () => {
  assert.deepEqual(helpers.shownRecentRange('', '2027-01-10', 30, TODAY), {
    from: '2026-12-12',
    to: '2027-01-10',
  })
})

test('30-day range keeps a typed "from"', () => {
  assert.deepEqual(helpers.shownRecentRange('2026-10-01', '', 30, TODAY), {
    from: '2026-10-01',
    to: TODAY,
  })
})
