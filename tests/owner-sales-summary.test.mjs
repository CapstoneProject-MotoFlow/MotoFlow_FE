import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../src/modules/operations/salesSummary.ts', import.meta.url),
    'utf8',
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  },
)
const { ownerSalesCards, storeSalesFigures } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)
const figures = (overrides) => ({
  completedOrders: 4,
  revenue: 1000,
  collectedAtSale: 300,
  creditOrders: 1,
  creditSales: 700,
  debtCollected: 50,
  totalCollected: 350,
  confirmedCollected: 360,
  ...overrides,
})
test('owner cards read collected at sale and credit sales from the summary total', () => {
  const cards = ownerSalesCards(figures({}))
  assert.equal(cards.revenue, 1000)
  assert.equal(cards.completedOrders, 4)
  // "Tiền đã thu" = collectedAtSale, không phải totalCollected/confirmedCollected.
  assert.equal(cards.collectedAtSale, 300)
  // "Bán chịu" = creditSales, không phải creditOrders.
  assert.equal(cards.creditSales, 700)
})
test('store figures are matched by storeId and absent stores return undefined', () => {
  const summary = {
    from: '2026-12-01',
    to: '2026-12-12',
    total: figures({}),
    stores: [{ storeId: 2, storeName: 'B', figures: figures({ revenue: 99 }) }],
  }
  assert.equal(storeSalesFigures(summary, 2).revenue, 99)
  assert.equal(storeSalesFigures(summary, 1), undefined)
})
