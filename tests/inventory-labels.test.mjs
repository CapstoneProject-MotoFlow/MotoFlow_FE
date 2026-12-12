import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

// Danh sách giá trị lấy từ BE (MovementType, LotSourceType, trước PR #163).
const beMovementTypes = [
  'SALE_ISSUE',
  'RECEIPT_CONFIRMED',
  'EXCESS_ACCEPTED',
  'EXCESS_REJECTED',
  'RETURN_HOLD',
  'RETURN_RELEASE',
  'SUPPLIER_RETURN',
  'TRANSFER_DISPATCH',
  'TRANSFER_EXTRA_DISPATCH',
  'TRANSFER_RECEIPT',
  'ADJUSTMENT',
  'COUNT_ADJUSTMENT',
  'OPENING_BALANCE',
  'DAMAGED_TO_VARIANT',
  'WRONG_ITEM_RECLASSIFIED',
  'TRANSFER_WRONG_ITEM',
  'TRANSFER_SHORT_RETURNED',
  'TRANSFER_RECEIPT_CORRECTED',
]
const beLotSourceTypes = ['RECEIPT', 'OPENING', 'COUNT_SURPLUS', 'DISCREPANCY']

async function withModules(run) {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
  })
  try {
    const presentation = await server.ssrLoadModule(
      '/src/modules/inventory/presentation.ts',
    )
    const documents = await server.ssrLoadModule(
      '/src/modules/inventory/stockDocumentModel.ts',
    )
    return await run({ presentation, documents })
  } finally {
    await server.close()
  }
}

test('every BE movement type and lot source type has a label', async () => {
  await withModules(({ presentation }) => {
    assert.equal(beMovementTypes.length, 18)
    for (const type of beMovementTypes)
      assert.ok(presentation.movementNames[type], type)
    assert.equal(
      presentation.movementNames.DAMAGED_TO_VARIANT,
      'Chuyển hàng hỏng sang mã hàng lỗi',
    )
    assert.equal(
      presentation.movementNames.WRONG_ITEM_RECLASSIFIED,
      'Đổi sang mã hàng giao sai',
    )
    for (const type of beLotSourceTypes)
      assert.ok(presentation.sourceNames[type], type)
    assert.equal(presentation.sourceNames.DISCREPANCY, 'Từ xử lý sai lệch')
  })
})

test('stock document kinds from BE #163 have labels and sit in the right directions', async () => {
  await withModules(({ documents }) => {
    assert.equal(
      documents.kindLabels.TRANSFER_WRONG_ITEM,
      'Hàng giao sai điều chuyển',
    )
    assert.equal(
      documents.kindLabels.TRANSFER_SHORT_RETURNED,
      'Hàng thiếu trả lại kho gửi',
    )
    assert.equal(
      documents.kindLabels.TRANSFER_RECEIPT_CORRECTED,
      'Sửa số nhận điều chuyển',
    )
    // BE tests: WRONG_ITEM goes both ways, SHORT_RETURNED is IN, RECEIPT_CORRECTED can lower a count so it is OUT too.
    for (const kind of [
      'TRANSFER_WRONG_ITEM',
      'TRANSFER_SHORT_RETURNED',
      'TRANSFER_RECEIPT_CORRECTED',
    ])
      assert.ok(documents.inKinds.includes(kind), kind)
    assert.ok(documents.outKinds.includes('TRANSFER_WRONG_ITEM'))
    assert.ok(documents.outKinds.includes('TRANSFER_RECEIPT_CORRECTED'))
    assert.ok(!documents.outKinds.includes('TRANSFER_SHORT_RETURNED'))
  })
})

test('a discrepancy-resolution document with a transfer order opens that order for every role', async () => {
  await withModules(({ documents }) => {
    const row = (extra) => ({
      sourceType: 'DISCREPANCY_RESOLUTION_EVENT',
      sourceId: 9,
      kind: 'TRANSFER_WRONG_ITEM',
      transferOrderId: 5,
      discrepancyReceiptId: null,
      ...extra,
    })
    for (const role of ['OWNER', 'BRANCH_MANAGER', 'STAFF'])
      assert.equal(
        documents.stockDocumentSource(row({}), role),
        '/transfer-orders/5',
        role,
      )
    assert.equal(
      documents.stockDocumentSource(
        row({ transferOrderId: null, discrepancyReceiptId: 3 }),
        'OWNER',
      ),
      '/supplier-discrepancies?receipt=3',
    )
    assert.equal(
      documents.stockDocumentSource(
        row({ transferOrderId: null, discrepancyReceiptId: null }),
        'STAFF',
      ),
      null,
    )
  })
})
