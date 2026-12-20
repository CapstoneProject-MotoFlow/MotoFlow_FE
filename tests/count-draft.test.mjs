import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'

const { outputText } = ts.transpileModule(
  readFileSync(new URL('../src/modules/inventory/countDraft.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } },
)
const { countChanges, changedCountRows, localCountEdits } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'))
const rows = [
  { id: 80, countedQty: null, damagedQty: 0, recountRequested: false },
  { id: 81, countedQty: 16, damagedQty: 2, recountRequested: false },
  { id: 82, countedQty: null, damagedQty: 0, recountRequested: false },
]

test('a partial save never clears a different session’s untouched lines', () => {
  assert.deepEqual(countChanges(rows, { 80: '12', 81: '16', 82: '' }, { 80: '1', 81: '2' }, false), [
    { lineId: 80, countedQty: 12, damagedQty: 1,
      expected: { countedQty: null, damagedQty: 0, recountRequested: false } },
  ])
})

test('zero, clearing a count and editing damage only are distinct changes', () => {
  const edits = countChanges(rows, { 80: '0', 81: '', 82: '' }, {}, false)
  assert.deepEqual(edits.map((line) => line.countedQty), [0, null])
  const damage = countChanges(rows, { 80: '', 81: '16', 82: '' }, { 81: '1' }, false)
  assert.equal(damage.length, 1)
  assert.equal(damage[0].expected.damagedQty, 2)
  assert.equal(damage[0].damagedQty, 1)
})

test('a submission sends all confirmed lines including an unchanged recount', () => {
  const recount = [{...rows[1], recountRequested: true}]
  assert.deepEqual(countChanges(recount, { 81: '16' }, { 81: '2' }, false), [])
  const sent = countChanges(recount, { 81: '16' }, { 81: '2' }, true)
  assert.equal(sent.length, 1)
  assert.equal(sent[0].expected.recountRequested, true)
})

test('accepting updates compares IDs and damage without treating reordered rows as edits', () => {
  const changed = { ...rows[1], damagedQty: 1 }
  assert.deepEqual(changedCountRows(rows, [rows[2], changed, rows[0]]), [changed])
  assert.equal(changedCountRows(rows, [rows[0]]), null)
  assert.equal(changedCountRows(rows, rows.map((r) => ({ ...r, recountRequested: true }))), null)
  assert.deepEqual(localCountEdits(rows, { 80: '0', 81: '16', 82: '' }, 'countedQty'), { 80: '0' })
})
