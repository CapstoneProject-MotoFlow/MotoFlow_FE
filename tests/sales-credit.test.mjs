import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../src/modules/sales/salesCredit.ts', import.meta.url),
    'utf8',
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  },
)
const { creditKeptPrepaymentNotice } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)

test('MSG171 after a prepayment was kept reports the prepayment and the blocked credit', () => {
  assert.equal(
    creditKeptPrepaymentNotice(
      'MSG171',
      200000,
      'Hàng không đủ tồn còn hạn cho dòng: Bugi',
    ),
    'Đã ghi nhận tiền trả trước. Chưa ghi nợ: Hàng không đủ tồn còn hạn cho dòng: Bugi',
  )
})

test('MSG171 without a prepayment keeps the old behaviour', () => {
  assert.equal(creditKeptPrepaymentNotice('MSG171', 0, 'Hết hàng'), null)
})

test('other error codes keep the old behaviour, even with a prepayment', () => {
  assert.equal(creditKeptPrepaymentNotice('MSG190', 200000, 'Lệch'), null)
  assert.equal(creditKeptPrepaymentNotice(undefined, 200000, 'Lỗi'), null)
})
