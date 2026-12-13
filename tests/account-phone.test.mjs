import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'

const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../src/modules/admin/accountValidation.ts', import.meta.url),
    'utf8',
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  },
)
const { phoneError } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)
const message = 'Số điện thoại chỉ gồm số, dấu + và khoảng trắng (8–20 ký tự)'

test('account phone accepts optional digits, plus and spaces only', () => {
  assert.equal(phoneError(''), '')
  assert.equal(phoneError('   '), '')
  assert.equal(phoneError('0912345678'), '')
  assert.equal(phoneError('+84 912 345 678'), '')
  assert.equal(phoneError('12345678'), '')
  assert.equal(phoneError('1'.repeat(20)), '')
  for (const value of [
    '1234567',
    '1'.repeat(21),
    '0912-345-678',
    '09a12345678',
    '(028) 3822',
    '++++++++',
    '+ + + + +',
    '+84 912',
  ])
    assert.equal(phoneError(value), message, value)
})
