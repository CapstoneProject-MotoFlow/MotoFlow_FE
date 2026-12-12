import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../src/modules/inventory/stockGrouping.ts', import.meta.url),
    'utf8',
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  },
)
const { stockTotals, sellableOf } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)
const row = (sellable, available, reserved) => ({
  productId: 1,
  storeId: 1,
  partName: 'Ắc quy',
  sku: 'P1',
  baseUnit: 'Cái',
  availableQty: available,
  ...(sellable == null ? {} : { sellableQty: sellable, reservedQty: reserved }),
  awaitingInspectionQty: 0,
  wrongItemQty: 0,
  damagedQty: 0,
  awaitingSupplierReturnQty: 0,
  inTransitQty: 0,
  onHandQty: available,
  stockValue: null,
})

test('"Có thể bán" reads sellableQty from BE #162 and falls back to availableQty', () => {
  // Available 10, an open order holds 5: BE flags the row low against 5, so the screen shows 5, not 10.
  const held = row(5, 10, 5)
  const old = row(null, 4)
  assert.equal(sellableOf(held), 5)
  assert.equal(sellableOf(old), 4)
  const totals = stockTotals([held, old])
  assert.equal(totals.availableQty, 14)
  assert.equal(totals.sellableQty, 9)
  assert.equal(totals.reservedQty, 5)
})
