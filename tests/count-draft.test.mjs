import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'

const { outputText } = ts.transpileModule(
  readFileSync(new URL('../src/modules/inventory/countDraft.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } },
)
const { countChanges, changedCountRows, localCountEdits, countRequest, openingSubmission } =
  await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'))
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

test('opening submission checks the new IDs returned by the replacement and never writes lines', () => {
  const saved = { countingRound: 0, lines: [{ ...rows[0], id: 91, countedQty: 5 }] }
  assert.deepEqual(openingSubmission(saved), { expectedLineIds: [91], expectedCountingRound: 0 })
})

test('both save and submit keep the draft round even if identical lines are recounted again', () => {
  const lines = [{ ...rows[0], recountRequested: true }]
  const draft = { countingRound: 1, lines }
  for (const submit of [false, true]) {
    const body = countRequest(draft, { 80: '11' }, {}, submit)
    assert.equal(body.expectedCountingRound, 1)
    assert.equal(body.lines[0].countedQty, 11)
    assert.deepEqual(body.lines[0].expected, { countedQty: null, damagedQty: 0, recountRequested: true })
  }
  assert.equal(changedCountRows(draft, { countingRound: 2, lines }), null)
  const changed = [{ ...lines[0], countedQty: 12 }]
  assert.equal(changedCountRows(draft, { countingRound: 2, lines: changed }), null)
  assert.deepEqual(changedCountRows(draft, { countingRound: 1, lines: changed }), changed)
})

test('a recount of opening stock sends only the requested rows', () => {
  const draft = { countingRound: 1, lines: [rows[0], { ...rows[1], recountRequested: true }] }
  const body = countRequest(draft, { 81: '9' }, { 81: '1' }, true)
  assert.deepEqual(body.lines.map((line) => line.lineId), [81])
  assert.equal(body.expectedCountingRound, 1)
})

test('accepting updates compares IDs and damage without treating reordered rows as edits', () => {
  const changed = { ...rows[1], damagedQty: 1 }
  const sheet = (lines) => ({ countingRound: 0, lines })
  assert.deepEqual(changedCountRows(sheet(rows), sheet([rows[2], changed, rows[0]])), [changed])
  assert.equal(changedCountRows(sheet(rows), sheet([rows[0]])), null)
  assert.equal(changedCountRows(sheet(rows), sheet(rows.map((r) => ({ ...r, recountRequested: true })))), null)
  assert.deepEqual(localCountEdits(rows, { 80: '0', 81: '16', 82: '' }, 'countedQty'), { 80: '0' })
})
