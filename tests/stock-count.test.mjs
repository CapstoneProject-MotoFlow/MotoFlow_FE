import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../src/modules/inventory/stockCountModel.ts', import.meta.url),
    'utf8',
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  },
)
const { validCountQuantity } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)

test('blind counts accept zero and whole quantities but reject invalid numeric text', () => {
  for (const value of ['0', '12', '2147483647'])
    assert.equal(validCountQuantity(value), true, value)
  for (const value of [
    '',
    ' ',
    '-1',
    '1.5',
    '1e3',
    '12abc',
    'Infinity',
    '2147483648',
  ])
    assert.equal(validCountQuantity(value), false, value)
})
