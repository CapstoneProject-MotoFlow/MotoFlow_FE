import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
const { outputText } = ts.transpileModule(
  readFileSync(
    new URL(
      '../src/modules/branch-manager/services/branchHomeCounts.ts',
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
const { homeShortcutTotal, showHomeCard } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)

const receiving = [
  'RECEIPTS_TO_ASSIGN',
  'RECEIPTS_AWAITING_CONFIRMATION',
  'PURCHASE_ORDERS_TO_ASSIGN',
]
const replenishment = [
  'REPLENISHMENTS_AWAITING_COORDINATION',
  'REPLENISHMENTS_OPEN',
]

/** GET /home của một cửa hàng (không phải kho tổng). */
const branchHome = [
  { key: 'RECEIPTS_TO_ASSIGN', count: 2 },
  { key: 'RECEIPTS_AWAITING_CONFIRMATION', count: 1 },
  { key: 'PURCHASE_ORDERS_TO_ASSIGN', count: 3 },
  { key: 'STOCK_COUNTS_OPEN', count: 4 },
  { key: 'REPLENISHMENTS_OPEN', count: 5 },
]
/** GET /home của kho tổng: không có REPLENISHMENTS_OPEN. */
const centralHome = [
  { key: 'RECEIPTS_TO_ASSIGN', count: 0 },
  { key: 'PURCHASE_ORDERS_TO_ASSIGN', count: 1 },
  { key: 'STOCK_COUNTS_OPEN', count: 0 },
  { key: 'REPLENISHMENTS_AWAITING_COORDINATION', count: 2 },
]

test('receiving card adds the purchase orders waiting for a receiving task', () => {
  assert.equal(homeShortcutTotal(branchHome, receiving), 6)
  assert.equal(homeShortcutTotal(centralHome, receiving), 1)
})

test('stock count card reads the server count of open stock counts', () => {
  assert.equal(homeShortcutTotal(branchHome, ['STOCK_COUNTS_OPEN']), 4)
  assert.equal(homeShortcutTotal(centralHome, ['STOCK_COUNTS_OPEN']), 0)
})

test('replenishment card reads the open count for a branch and the coordination count for the central warehouse', () => {
  assert.equal(homeShortcutTotal(branchHome, replenishment), 5)
  assert.equal(homeShortcutTotal(centralHome, replenishment), 2)
})

test('a card whose keys are missing from /home shows no count', () => {
  assert.equal(homeShortcutTotal(branchHome, ['BM_COUNTS_OPEN']), undefined)
  assert.equal(homeShortcutTotal([], replenishment), undefined)
  assert.equal(
    homeShortcutTotal(centralHome, ['REPLENISHMENTS_OPEN']),
    undefined,
  )
})

test('the replenishment card shows for the central and the branch BM, the others always (review #126 R-01)', () => {
  const central = [{ key: 'REPLENISHMENTS_AWAITING_COORDINATION', count: 1 }]
  const branch = [{ key: 'REPLENISHMENTS_OPEN', count: 1 }]
  assert.equal(showHomeCard(replenishment, central), true)
  assert.equal(showHomeCard(replenishment, branch), true)
  assert.equal(
    showHomeCard(replenishment, [{ key: 'STOCK_COUNTS_OPEN', count: 0 }]),
    false,
  )
  assert.equal(showHomeCard(replenishment, undefined), false)
  assert.equal(showHomeCard(receiving, undefined), true)
  assert.equal(showHomeCard(['ADJUSTMENTS_PENDING'], branch), true)
})
