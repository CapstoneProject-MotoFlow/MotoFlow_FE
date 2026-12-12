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
const { creditKeptPrepaymentNotice, plusDays, minCreditDueDate, creditDueDateMessage } =
  await import(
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

test('plusDays adds plain calendar days, rolling over month/year', () => {
  assert.equal(plusDays('2026-12-25', 7), '2027-01-01')
  assert.equal(plusDays('2026-01-01', 7), '2026-01-08')
})

test('minCreditDueDate is today plus one week', () => {
  assert.equal(minCreditDueDate('2026-12-12'), '2026-12-19')
})

test('creditDueDateMessage states the minimum date and the one-week rule', () => {
  assert.equal(
    creditDueDateMessage('2026-12-19'),
    'Hạn trả phải từ 19/12/2026 trở đi (ít nhất 1 tuần).',
  )
})
