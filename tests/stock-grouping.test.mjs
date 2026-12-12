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
const {
  readAllStock,
  groupStock,
  stockTotals,
  sortStock,
  keepsStockRow,
  hidesZeroStock,
} = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)
const display = (extra = {}) => ({
  includeZero: false,
  view: '',
  storageArea: '',
  ...extra,
})
const row = (productId, storeId, qty, value, extra = {}) => ({
  productId,
  storeId,
  partName: productId === 1 ? 'Ắc quy' : 'Bugi',
  sku: 'P' + productId,
  baseUnit: 'Cái',
  availableQty: qty,
  awaitingInspectionQty: 0,
  wrongItemQty: 0,
  damagedQty: 0,
  awaitingSupplierReturnQty: 0,
  inTransitQty: 0,
  onHandQty: qty,
  nearExpiryQty: 0,
  expiredQty: 0,
  lowStock: false,
  stockValue: value,
  ...extra,
})
test('Owner groups the same part across every API page before summing and paginating products', async () => {
  const data = [row(1, 1, 10, 100), row(2, 1, 4, 40), row(1, 2, 5, 50)],
    calls = []
  const rows = await readAllStock(async (page) => {
    calls.push(page)
    return {
      items: page === 0 ? data.slice(0, 2) : data.slice(2),
      totalItems: 3,
      page,
      size: 2,
    }
  }, new AbortController().signal)
  const groups = groupStock(rows, rows, display())
  assert.deepEqual(calls, [0, 1])
  assert.equal(groups.length, 2)
  assert.equal(groups[0].rows.length, 2)
  assert.equal(groups[0].totals.availableQty, 15)
  assert.equal(groups[0].totals.stockValue, 150)
})
test('low-stock matching selects a product without dropping its other warehouse from chain totals', () => {
  const rows = [
    row(1, 1, 10, 100),
    row(1, 2, 5, 50, { lowStock: true }),
    row(2, 1, 4, 40),
  ]
  const groups = groupStock(rows, [rows[1]], display({ view: 'lowStock' }))
  assert.equal(groups.length, 1)
  assert.equal(groups[0].lowStores, 1)
  assert.equal(groups[0].totals.availableQty, 15)
  assert.equal(groups[0].rows.length, 2)
})
test('unknown cost marks the known subtotal as incomplete and in-transit does not inflate physical stock', () => {
  const rows = [row(1, 1, 10, 100, { inTransitQty: 3 }), row(1, 2, 5, null)]
  assert.equal(stockTotals(rows).stockValue, 100)
  assert.equal(stockTotals(rows).incompleteCost, true)
  assert.equal(stockTotals(rows).onHandQty, 15)
  assert.equal(stockTotals(rows).inTransitQty, 3)
})
test('incomplete, duplicate or changing pagination never produces partial totals', async () => {
  await assert.rejects(
    readAllStock(
      async (page) =>
        page === 0
          ? { items: [row(1, 1, 1, 1)], totalItems: 2 }
          : { items: [], totalItems: 2 },
      new AbortController().signal,
    ),
  )
  await assert.rejects(
    readAllStock(
      async () => ({ items: [row(1, 1, 1, 1)], totalItems: 2 }),
      new AbortController().signal,
    ),
  )
  await assert.rejects(
    readAllStock(
      async (page) => ({
        items: [row(page + 1, 1, 1, 1)],
        totalItems: page === 0 ? 2 : 3,
      }),
      new AbortController().signal,
    ),
  )
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(
    readAllStock(async () => ({ items: [], totalItems: 0 }), controller.signal),
  )
})
test('zero-stock display and value sorting preserve zero, unknown values and source order', () => {
  const rows = [row(1, 1, 0, 0), row(2, 1, 4, 40), row(3, 1, 2, null)]
  assert.equal(groupStock(rows, rows, display()).length, 2)
  assert.equal(groupStock(rows, rows, display({ includeZero: true })).length, 3)
  assert.deepEqual(
    sortStock(
      rows,
      (r) => r,
      (r) => r.stockValue,
      'value',
    ).map((r) => r.productId),
    [2, 1, 3],
  )
  assert.deepEqual(
    rows.map((r) => r.productId),
    [1, 2, 3],
  )
})

test('unpriced empty stock contributes zero without marking known totals incomplete', () => {
  const total = stockTotals([row(1, 1, 0, null), row(2, 1, 5, 50)])
  assert.equal(total.stockValue, 50)
  assert.equal(total.incompleteCost, false)
  assert.equal(
    stockTotals([row(1, 1, 0, null, { inTransitQty: 1 })]).incompleteCost,
    true,
  )
})

test('zero rows are hidden by the BE rule in every warehouse mode, with its exceptions', () => {
  const damagedOnly = row(1, 1, 0, 0, { damagedQty: 2, onHandQty: 2 })
  const inTransitOnly = row(1, 1, 0, 0, { inTransitQty: 3 })
  assert.equal(keepsStockRow(damagedOnly, display()), false)
  assert.equal(keepsStockRow(inTransitOnly, display()), false)
  assert.equal(keepsStockRow(damagedOnly, display({ includeZero: true })), true)
  for (const view of ['lowStock', 'unavailable', 'expiryAlert'])
    assert.equal(keepsStockRow(damagedOnly, display({ view })), true, view)
  assert.equal(keepsStockRow(damagedOnly, display({ minQty: 0 })), true)
  assert.equal(keepsStockRow(damagedOnly, display({ minQty: 1 })), false)
  assert.equal(
    keepsStockRow(damagedOnly, display({ storageArea: 'Khu hàng lỗi' })),
    true,
  )
  assert.equal(
    keepsStockRow(damagedOnly, display({ storageArea: ' khu hàng lỗi ' })),
    true,
  )
  assert.equal(
    keepsStockRow(damagedOnly, display({ storageArea: 'Kệ A1' })),
    false,
  )
  assert.equal(hidesZeroStock(display({ view: 'other' })), true)
})

test('zero-stock hiding in grouped mode groups the part that only has damaged stock the same as single-warehouse mode', () => {
  const rows = [
    row(1, 1, 0, 0, { damagedQty: 2, onHandQty: 2 }),
    row(1, 2, 3, 30),
  ]
  const groups = groupStock(rows, rows, display())
  assert.equal(groups.length, 1)
  assert.deepEqual(
    groups[0].rows.map((r) => r.storeId),
    [2],
  )
  assert.equal(groups[0].totals.onHandQty, 3)
  assert.equal(
    groupStock(rows, rows, display({ includeZero: true }))[0].rows.length,
    2,
  )
})

test('quantity range keeps a warehouse row only when its own available qty is in range', () => {
  const rows = [
    row(1, 1, 10, 100),
    row(1, 2, 5, 50, { lowStock: true }),
    row(2, 1, 4, 40),
    row(3, 1, 2, 20),
    row(3, 2, 9, 90),
  ]
  const groups = groupStock(rows, rows, display({ minQty: 3, maxQty: 6 }))
  assert.deepEqual(
    groups.map((g) => g.product.productId),
    [1, 2],
  )
  assert.deepEqual(
    groups[0].rows.map((r) => r.storeId),
    [2],
  )
  assert.equal(groups[0].totals.availableQty, 5)
  assert.equal(groups[0].lowStores, 1)
  assert.equal(groups[1].totals.availableQty, 4)
})

test('quantity range sums the rows that are kept, so two in-range rows make the group total', () => {
  const rows = [row(1, 1, 2, 20), row(1, 2, 2, 20), row(1, 3, 7, 70)]
  const groups = groupStock(rows, rows, display({ minQty: 2, maxQty: 2 }))
  assert.equal(groups.length, 1)
  assert.equal(groups[0].rows.length, 2)
  assert.equal(groups[0].totals.availableQty, 4)
  assert.equal(groups[0].totals.stockValue, 40)
})

test('quantity range with a lower bound of 0 keeps zero rows like the BE does', () => {
  const rows = [row(1, 1, 0, 0, { damagedQty: 1 }), row(1, 2, 5, 50)]
  const kept = groupStock(rows, rows, display({ minQty: 0, maxQty: 0 }))
  assert.equal(kept.length, 1)
  assert.equal(kept[0].rows.length, 1)
  assert.equal(
    groupStock(rows, rows, display({ minQty: 2, maxQty: 9 }))[0].rows.length,
    1,
  )
})
