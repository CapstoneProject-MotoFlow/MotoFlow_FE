import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../src/modules/sales/salesVersions.ts', import.meta.url),
    'utf8',
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  },
)
const { compareVersion, lineAmount, versionCauseLabel } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)

const line = (
  productId,
  requestedQty,
  actualUnitPrice,
  deliveredQty = null,
) => ({
  productId,
  sku: 'P' + productId,
  partName: 'Phụ tùng ' + productId,
  requestedQty,
  deliveredQty,
  referencePrice: actualUnitPrice,
  actualUnitPrice,
})

const version = (number, lines, extra = {}) => ({
  version: number,
  cause: number === 1 ? 'CREATED' : 'UPDATE',
  savedById: 7,
  savedBy: 'Quản lý A',
  savedAt: '2026-12-08T09:00:00',
  customerId: 3,
  customerName: 'Garage Minh',
  customerPhone: '0901000003',
  priceType: 'WHOLESALE',
  discountRate: 5,
  referenceTotal: 0,
  total: 0,
  lines,
  ...extra,
})

const states = (compared) => compared.lines.map((l) => [l.productId, l.state])

test('the first version has nothing to compare, so every line is the same', () => {
  const compared = compareVersion(version(1, [line(1, 2, 100), line(2, 1, 50)]))
  assert.deepEqual(states(compared), [
    [1, 'same'],
    [2, 'same'],
  ])
  assert.equal(compared.customerChanged, false)
  assert.equal(compared.priceTypeChanged, false)
  assert.equal(compared.discountChanged, false)
})

test('an unchanged version stays the same, line by line', () => {
  const lines = [line(1, 2, 100), line(2, 1, 50)]
  const compared = compareVersion(version(2, lines), version(1, lines))
  assert.deepEqual(states(compared), [
    [1, 'same'],
    [2, 'same'],
  ])
  assert.equal(compared.lines[0].previousRequestedQty, undefined)
  assert.equal(compared.lines[0].previousUnitPrice, undefined)
})

test('a part added to the order is marked added', () => {
  const compared = compareVersion(
    version(2, [line(1, 2, 100), line(3, 4, 20)]),
    version(1, [line(1, 2, 100)]),
  )
  assert.deepEqual(states(compared), [
    [1, 'same'],
    [3, 'added'],
  ])
})

test('a part taken off the order comes last, marked removed, with its old values', () => {
  const compared = compareVersion(
    version(2, [line(2, 1, 50)]),
    version(1, [line(1, 2, 100), line(2, 1, 50)]),
  )
  assert.deepEqual(states(compared), [
    [2, 'same'],
    [1, 'removed'],
  ])
  assert.equal(compared.lines[1].requestedQty, 2)
  assert.equal(compared.lines[1].actualUnitPrice, 100)
})

test('lines are matched by part, not by position', () => {
  const compared = compareVersion(
    version(2, [line(2, 1, 50), line(1, 2, 100)]),
    version(1, [line(1, 2, 100), line(2, 1, 50)]),
  )
  assert.deepEqual(states(compared), [
    [2, 'same'],
    [1, 'same'],
  ])
})

test('a new quantity keeps the old one to show struck through', () => {
  const compared = compareVersion(
    version(2, [line(1, 5, 100)]),
    version(1, [line(1, 2, 100)]),
  )
  assert.equal(compared.lines[0].state, 'changed')
  assert.equal(compared.lines[0].previousRequestedQty, 2)
  assert.equal(compared.lines[0].previousUnitPrice, undefined)
})

test('a new unit price keeps the old one to show struck through', () => {
  const compared = compareVersion(
    version(2, [line(1, 2, 95)]),
    version(1, [line(1, 2, 100)]),
  )
  assert.equal(compared.lines[0].state, 'changed')
  assert.equal(compared.lines[0].previousUnitPrice, 100)
  assert.equal(compared.lines[0].previousRequestedQty, undefined)
})

test('a short delivery is flagged, and a first delivered quantity is not an edit', () => {
  const compared = compareVersion(
    version(3, [line(1, 5, 100, 3), line(2, 1, 50, 1)], { cause: 'DELIVERY' }),
    version(2, [line(1, 5, 100), line(2, 1, 50)]),
  )
  assert.deepEqual(states(compared), [
    [1, 'same'],
    [2, 'same'],
  ])
  assert.equal(compared.lines[0].short, true)
  assert.equal(compared.lines[0].previousDeliveredQty, undefined)
  assert.equal(compared.lines[1].short, false)
})

test('a delivered quantity that changes between two deliveries is an edit', () => {
  const compared = compareVersion(
    version(4, [line(1, 5, 100, 2)]),
    version(3, [line(1, 5, 100, 3)]),
  )
  assert.equal(compared.lines[0].state, 'changed')
  assert.equal(compared.lines[0].previousDeliveredQty, 3)
})

test('customer, price type and discount changes are reported apart', () => {
  const before = version(1, [line(1, 2, 100)])
  assert.equal(
    compareVersion(version(2, [line(1, 2, 100)], { customerId: 4 }), before)
      .customerChanged,
    true,
  )
  assert.equal(
    compareVersion(
      version(2, [line(1, 2, 100)], { customerId: null, customerName: null }),
      before,
    ).customerChanged,
    true,
  )
  const retail = compareVersion(
    version(2, [line(1, 2, 100)], { priceType: 'RETAIL', discountRate: 0 }),
    before,
  )
  assert.equal(retail.priceTypeChanged, true)
  assert.equal(retail.discountChanged, true)
  const discount = compareVersion(
    version(2, [line(1, 2, 100)], { discountRate: 8 }),
    before,
  )
  assert.equal(discount.priceTypeChanged, false)
  assert.equal(discount.discountChanged, true)
  // A missing rate reads as 0, as on a retail order.
  assert.equal(
    compareVersion(
      version(2, [line(1, 2, 100)], {
        priceType: 'RETAIL',
        discountRate: null,
      }),
      version(1, [line(1, 2, 100)], { priceType: 'RETAIL', discountRate: 0 }),
    ).discountChanged,
    false,
  )
})

test('a line amount uses the delivered quantity once there is one', () => {
  assert.equal(lineAmount(line(1, 5, 100)), 500)
  assert.equal(lineAmount(line(1, 5, 100, 3)), 300)
  assert.equal(lineAmount(line(1, 5, 100, 0)), 0)
})

test('every saving cause has a label', () => {
  assert.equal(versionCauseLabel.CREATED, 'Tạo đơn')
  assert.equal(versionCauseLabel.UPDATE, 'Sửa đơn')
  assert.equal(versionCauseLabel.DELIVERY, 'Giao thiếu khi xác nhận')
  assert.equal(versionCauseLabel.RELEASE, 'Chuyển sang soạn')
})
