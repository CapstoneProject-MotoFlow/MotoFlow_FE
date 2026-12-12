import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../src/modules/inventory/lotCost.ts', import.meta.url),
    'utf8',
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  },
)
const { lotCostText } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)
const format = (value) => value.toLocaleString('en-US') + ' đ'

test('the lot list cost cell shows the Owner price from the list row, or the no-cost text when BE sends null', () => {
  assert.equal(lotCostText(1250000, format), '1,250,000 đ')
  assert.equal(lotCostText(null, format), 'Chưa có giá vốn')
})
