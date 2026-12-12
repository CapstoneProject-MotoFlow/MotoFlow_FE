import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
const source = readFileSync(
  new URL('../src/modules/receiving/receivingRules.ts', import.meta.url),
  'utf8',
)
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
})
const {
  receiptWork,
  inspectionQuantitiesValid,
  inspectionResult,
  receiptDateLimits,
  receiptDatesInFuture,
  purchaseOrderFormError,
  excessDecisionBody,
  manufactureDateError,
  expiredGoodsError,
  excessUndecidedCount,
  purchaseDraftFormError,
} = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)
test('quantity validation rejects nonintegers, negatives and defects exceeding delivered goods', () => {
  assert.ok(inspectionQuantitiesValid([10, 8, 2, 1]))
  for (const values of [
    [10, 8, 7, 2],
    [0, -1, 0, 0],
    [1, 1.5, 0, 0],
    [1, NaN, 0, 0],
  ]) {
    assert.equal(inspectionQuantitiesValid(values), false)
  }
})
test('supplier inspection separates document shortages from excess against outstanding quantity', () => {
  assert.deepEqual(inspectionResult(['12', '10', '1', '2'], 5), {
    documentQty: 12,
    deliveredQty: 10,
    wrongItemQty: 1,
    damagedQty: 2,
    passedQty: 7,
    shortQty: 2,
    excessQty: 2,
  })
  assert.deepEqual(inspectionResult(['7', '8', '3', '3'], 7), {
    documentQty: 7,
    deliveredQty: 8,
    wrongItemQty: 3,
    damagedQty: 3,
    passedQty: 2,
    shortQty: 0,
    excessQty: 0,
  })
  assert.deepEqual(inspectionResult(['8', '12', '4', '3'], 8), {
    documentQty: 8,
    deliveredQty: 12,
    wrongItemQty: 4,
    damagedQty: 3,
    passedQty: 5,
    shortQty: 0,
    excessQty: 0,
  })
  // BR-24 (W-15): giao đủ 10, sai 2 → thiếu 0, sai 2
  assert.equal(inspectionResult(['10', '10', '2', '0'], 10).shortQty, 0)
  assert.equal(inspectionResult(['', '0', '0', '0'], 5), null)
  assert.equal(inspectionResult(['12', '2', '1', '2'], 5), null)
  assert.equal(inspectionResult(['0', '0', '0', '0'], 5).shortQty, 0)
})
test('receipt dates use the local day and reject a future date or arrival', () => {
  const now = new Date(2026, 10, 11, 0, 5, 30)
  assert.deepEqual(receiptDateLimits(now), {
    date: '2026-11-11',
    dateTime: '2026-11-11T00:05',
  })
  assert.equal(receiptDatesInFuture('2026-11-12', '', now), true)
  assert.equal(
    receiptDatesInFuture('2026-11-11', '2026-11-11T00:06', now),
    true,
  )
  assert.equal(
    receiptDatesInFuture('2026-11-11', '2026-11-11T00:05', now),
    false,
  )
  assert.equal(receiptDatesInFuture('2026-11-10', '', now), false)
})
test('BM action prefers confirmation, then unassigned inspection and stays within the PO', () => {
  const receipt = (id, purchaseOrderId, status, assigneeName = null) => ({
    id,
    purchaseOrderId,
    status,
    assigneeName,
    deliveryDocumentNo: String(id),
  })
  const receipts = [
    receipt(1, 4, 'AWAITING_INSPECTION'),
    receipt(2, 4, 'AWAITING_CONFIRMATION'),
    receipt(3, 7, 'AWAITING_CONFIRMATION'),
  ]
  assert.equal(receiptWork(receipts, 4).id, 2)
  assert.equal(receiptWork([receipts[0]], 4).id, 1)
  assert.equal(
    receiptWork([receipt(1, 4, 'AWAITING_INSPECTION', 'Lan')], 4),
    undefined,
  )
  assert.equal(receiptWork(receipts, 8), undefined)
})

test('purchase order form names the missing field (mục 1)', () => {
  const line = { label: 'dòng 1', productId: 5, quantity: '2', price: '1000' }
  assert.equal(
    purchaseOrderFormError({ supplier: false, store: true, lines: [line] }),
    'Vui lòng chọn nhà cung cấp.',
  )
  assert.equal(
    purchaseOrderFormError({ supplier: true, store: false, lines: [line] }),
    'Vui lòng chọn kho nhận.',
  )
  assert.equal(
    purchaseOrderFormError({ supplier: true, store: true, lines: [] }),
    'Vui lòng thêm ít nhất một phụ tùng.',
  )
  assert.equal(
    purchaseOrderFormError({
      supplier: true,
      store: true,
      lines: [{ ...line, productId: 0 }],
    }),
    'Vui lòng chọn phụ tùng dòng 1.',
  )
  assert.equal(
    purchaseOrderFormError({
      supplier: true,
      store: true,
      lines: [{ ...line, price: '' }],
    }),
    'Vui lòng nhập giá nhập dòng 1.',
  )
  assert.equal(
    purchaseOrderFormError({
      supplier: true,
      store: true,
      lines: [{ ...line, quantity: '0' }],
    }),
    'Số lượng dòng 1 phải là số nguyên từ 1 đến 1.000.000.',
  )
  assert.equal(
    purchaseOrderFormError({ supplier: true, store: true, lines: [line] }),
    '',
  )
})

test('replenishment purchase popup skips zero lines but needs one', () => {
  const line = {
    label: 'của BUG-1',
    quantity: '0',
    price: '',
    allowZero: true,
    maxQuantity: 20,
  }
  assert.equal(
    purchaseOrderFormError({ supplier: true, store: true, lines: [line] }),
    'Vui lòng nhập số lượng mua cho ít nhất một phụ tùng.',
  )
  assert.equal(
    purchaseOrderFormError({
      supplier: true,
      store: true,
      lines: [{ ...line, quantity: '21' }],
    }),
    'Số lượng của BUG-1 phải là số nguyên từ 0 đến 20.',
  )
  assert.equal(
    purchaseOrderFormError({
      supplier: true,
      store: true,
      lines: [{ ...line, quantity: '3' }],
    }),
    'Vui lòng nhập giá nhập của BUG-1.',
  )
})

test('W-02: Owner từ chối hàng thừa phải có lý do; chấp nhận thì lý do là null', () => {
  const rows = [{ id: 1 }, { id: 2 }]
  assert.equal(
    excessDecisionBody(rows, { 1: 'REJECTED', 2: 'ACCEPTED' }, { 2: 'x' }),
    'Vui lòng nhập lý do không nhận phần hàng thừa.',
  )
  assert.equal(
    excessDecisionBody(rows, { 1: 'REJECTED', 2: 'ACCEPTED' }, { 1: '   ' }),
    'Vui lòng nhập lý do không nhận phần hàng thừa.',
  )
  assert.deepEqual(
    excessDecisionBody(
      rows,
      { 1: 'REJECTED', 2: 'ACCEPTED' },
      { 1: '  NCC không nhận lại  ', 2: 'bỏ' },
    ),
    {
      lines: [
        { lineId: 1, decision: 'REJECTED', reason: 'NCC không nhận lại' },
        { lineId: 2, decision: 'ACCEPTED', reason: null },
      ],
    },
  )
})

test('manufactureDateError rejects today or a future manufacture date (MSG389)', () => {
  assert.equal(
    manufactureDateError('2026-12-12', '2026-12-12'),
    'Ngày sản xuất phải trước ngày hôm nay.',
  )
  assert.equal(
    manufactureDateError('2026-12-13', '2026-12-12'),
    'Ngày sản xuất phải trước ngày hôm nay.',
  )
  assert.equal(manufactureDateError('2026-12-11', '2026-12-12'), null)
  assert.equal(manufactureDateError('', '2026-12-12'), null)
})

test('expiredGoodsError blocks expired stock only when some of it is still marked good (MSG388)', () => {
  assert.equal(
    expiredGoodsError('2026-12-11', '2026-12-12', 3),
    'Hàng đã hết hạn, không được nhận vào kho. Ghi số này vào cột hư hỏng để trả nhà cung cấp.',
  )
  // Hết hạn nhưng đã ghi hết vào hư hỏng (Đạt = 0): không chặn.
  assert.equal(expiredGoodsError('2026-12-11', '2026-12-12', 0), null)
  // Còn hạn: không chặn dù còn Đạt.
  assert.equal(expiredGoodsError('2026-12-12', '2026-12-12', 3), null)
  assert.equal(expiredGoodsError(null, '2026-12-12', 3), null)
})

test('draft purchase order needs supplier, store and at least one line, with the submit messages', () => {
  assert.equal(
    purchaseDraftFormError({ supplier: false, store: true, lineCount: 1 }),
    'Vui lòng chọn nhà cung cấp.',
  )
  assert.equal(
    purchaseDraftFormError({ supplier: true, store: false, lineCount: 1 }),
    'Vui lòng chọn kho nhận.',
  )
  assert.equal(
    purchaseDraftFormError({ supplier: true, store: true, lineCount: 0 }),
    'Vui lòng thêm ít nhất một phụ tùng.',
  )
  assert.equal(
    purchaseDraftFormError({ supplier: true, store: true, lineCount: 2 }),
    '',
  )
})
test('excess decisions must be chosen for every line before saving', () => {
  const rows = [{ id: 1 }, { id: 2 }]
  assert.equal(excessUndecidedCount(rows, {}), 2)
  assert.equal(excessUndecidedCount(rows, { 1: 'ACCEPTED' }), 1)
  assert.equal(excessUndecidedCount(rows, { 1: 'ACCEPTED', 2: 'REJECTED' }), 0)
  assert.equal(
    excessDecisionBody(rows, { 1: 'ACCEPTED' }, {}),
    'Còn dòng chưa chọn cách xử lý.',
  )
})
