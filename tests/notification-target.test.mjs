import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
const { outputText } = ts.transpileModule(
  readFileSync(
    new URL(
      '../src/modules/notifications/notificationModel.ts',
      import.meta.url,
    ),
    'utf8',
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  },
)
const { noticeTarget } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)
test('inventory notices only open lot and product screens allowed by the current role', () => {
  assert.deepEqual(noticeTarget({ refType: 'LOT', refId: 17 }, 'OWNER'), {
    path: '/inventory/lots/17',
  })
  assert.deepEqual(
    noticeTarget({ refType: 'LOT', refId: 17 }, 'BRANCH_MANAGER'),
    { path: '/inventory/lots/17' },
  )
  assert.equal(noticeTarget({ refType: 'LOT', refId: 17 }, 'STAFF'), undefined)
  assert.deepEqual(noticeTarget({ refType: 'PRODUCT', refId: 17 }, 'STAFF'), {
    path: '/staff/products/17',
  })
  assert.deepEqual(noticeTarget({ refType: 'PRODUCT', refId: 17 }, 'OWNER'), {
    path: '/owner/products/17',
  })
})
test('count references open the count screen and receipt references open the real receipt dialog', () => {
  assert.deepEqual(
    noticeTarget({ refType: 'STOCK_COUNT', refId: 4 }, 'STAFF'),
    { path: '/stock-counts/4' },
  )
  assert.deepEqual(
    noticeTarget(
      { refType: 'STOCK_COUNT_REQUEST', refId: 2 },
      'BRANCH_MANAGER',
    ),
    { path: '/stock-counts' },
  )
  assert.equal(
    noticeTarget({ refType: 'STOCK_COUNT_REQUEST', refId: 2 }, 'STAFF'),
    undefined,
  )
  assert.deepEqual(
    noticeTarget({ refType: 'GOODS_RECEIPT_NOTE', refId: 3 }, 'OWNER'),
    { path: '/goods-receipt-notes/3' },
  )
})
test('unknown references, invalid IDs and Admin never create invented or external document links', () => {
  for (const id of [null, 0, -1, Infinity, 1.5, '17'])
    assert.equal(
      noticeTarget({ refType: 'LOT', refId: id }, 'OWNER'),
      undefined,
    )
  for (const refType of ['https://example.com', 'UNKNOWN_DOCUMENT', null])
    assert.equal(noticeTarget({ refType, refId: 1 }, 'OWNER'), undefined)
  assert.equal(
    noticeTarget({ refType: 'PRODUCT', refId: 1 }, 'ADMIN'),
    undefined,
  )
})

test('purchasing notifications open implemented FE-05 routes only for Owner and BM', () => {
  for (const role of ['OWNER', 'BRANCH_MANAGER']) {
    assert.deepEqual(
      noticeTarget({ refType: 'PURCHASE_ORDER', refId: 8 }, role),
      { path: '/purchase-orders/8' },
    )
    assert.deepEqual(
      noticeTarget({ refType: 'GOODS_RECEIPT_NOTE', refId: 8 }, role),
      { path: '/goods-receipt-notes/8' },
    )
    assert.equal(
      noticeTarget({ refType: 'SUPPLIER_DISCREPANCY', refId: 8 }, role),
      undefined,
    )
    assert.deepEqual(
      noticeTarget({ refType: 'REPLENISHMENT_REQUEST', refId: 8 }, role),
      { path: '/replenishment-requests/8' },
    )
  }
  assert.equal(
    noticeTarget({ refType: 'PURCHASE_ORDER', refId: 8 }, 'STAFF'),
    undefined,
  )
  assert.deepEqual(
    noticeTarget({ refType: 'GOODS_RECEIPT_NOTE', refId: 8 }, 'STAFF'),
    { path: '/goods-receipt-notes/8' },
  )
})

test('discrepancy type routes Owner to resolution', () => {
  const notice = {
    type: 'SUPPLIER_DISCREPANCY_OPENED',
    refType: 'GOODS_RECEIPT_NOTE',
    refId: 8,
  }
  assert.deepEqual(noticeTarget(notice, 'OWNER'), {
    path: '/supplier-discrepancies?receipt=8',
  })
  for (const role of ['STAFF', 'BRANCH_MANAGER'])
    assert.deepEqual(noticeTarget(notice, role), {
      path: '/goods-receipt-notes/8',
    })
})

test('sales order notices open FE07 for all business roles', () => {
  for (const role of ['OWNER', 'BRANCH_MANAGER', 'STAFF'])
    assert.deepEqual(noticeTarget({ refType: 'SALES_ORDER', refId: 9 }, role), {
      path: '/sales-orders/9',
    })
})

test('transfer and replenishment notifications use the implemented role routes', () => {
  assert.deepEqual(
    noticeTarget({ refType: 'TRANSFER_ORDER', refId: 4 }, 'STAFF'),
    { path: '/transfer-orders/4' },
  )
  assert.deepEqual(
    noticeTarget(
      { refType: 'REPLENISHMENT_REQUEST', refId: 5 },
      'BRANCH_MANAGER',
    ),
    { path: '/replenishment-requests/5' },
  )
  assert.equal(
    noticeTarget({ refType: 'REPLENISHMENT_REQUEST', refId: 5 }, 'STAFF'),
    undefined,
  )
})
test('staff receiving assignments open the receipt create screen, other transfer tasks keep the order link', () => {
  assert.deepEqual(
    noticeTarget(
      {
        type: 'TASK_ASSIGNED',
        refType: 'PURCHASE_ORDER',
        refId: 7,
        message: 'Bạn được giao nhận hàng và lập phiếu nhập cho đơn nhập hàng DNH-0007',
      },
      'STAFF',
    ),
    { path: '/purchase-orders/7/receipts/new' },
  )
  assert.deepEqual(
    noticeTarget(
      {
        type: 'TASK_ASSIGNED',
        refType: 'TRANSFER_ORDER',
        refId: 3,
        message: 'Bạn được giao nhận hàng điều chuyển cho lệnh #3',
      },
      'STAFF',
    ),
    { path: '/transfer-orders/3/receipts/new' },
  )
  assert.deepEqual(
    noticeTarget(
      {
        type: 'TASK_ASSIGNED',
        refType: 'TRANSFER_ORDER',
        refId: 3,
        message: 'Bạn được giao chuẩn bị hàng xuất cho phiếu chuyển kho #3',
      },
      'STAFF',
    ),
    { path: '/transfer-orders/3' },
  )
  assert.equal(
    noticeTarget({ refType: 'PURCHASE_ORDER', refId: 7 }, 'STAFF'),
    undefined,
  )
  assert.deepEqual(
    noticeTarget(
      { type: 'TASK_ASSIGNED', refType: 'PURCHASE_ORDER', refId: 7 },
      'BRANCH_MANAGER',
    ),
    { path: '/purchase-orders/7' },
  )
})

test('acceptance notices open the receipt discrepancy screen for Owner and BM only', () => {
  for (const type of [
    'DISCREPANCY_ACCEPTANCE_REQUESTED',
    'DISCREPANCY_ACCEPTANCE_REJECTED',
  ]) {
    const notice = { type, refType: 'GOODS_RECEIPT_NOTE', refId: 12 }
    for (const role of ['OWNER', 'BRANCH_MANAGER'])
      assert.deepEqual(noticeTarget(notice, role), {
        path: '/supplier-discrepancies?receipt=12',
      })
    assert.deepEqual(noticeTarget(notice, 'STAFF'), {
      path: '/goods-receipt-notes/12',
    })
  }
})

test('old discrepancy case notices open the list without a receipt id', () => {
  const notice = { refType: 'DISCREPANCY_CASE', refId: 5 }
  for (const role of ['OWNER', 'BRANCH_MANAGER'])
    assert.deepEqual(noticeTarget(notice, role), {
      path: '/supplier-discrepancies',
    })
  assert.equal(noticeTarget(notice, 'STAFF'), undefined)
})

test('a reassigned staff task opens the staff dashboard, not the document', () => {
  const notice = {
    type: 'TASK_REASSIGNED',
    refType: 'PURCHASE_ORDER',
    refId: 7,
  }
  assert.deepEqual(noticeTarget(notice, 'STAFF'), { path: '/dashboard' })
  assert.deepEqual(
    noticeTarget({ ...notice, refType: 'SALES_ORDER', refId: 9 }, 'STAFF'),
    { path: '/dashboard' },
  )
  assert.deepEqual(noticeTarget(notice, 'BRANCH_MANAGER'), {
    path: '/purchase-orders/7',
  })
})
