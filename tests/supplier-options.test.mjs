import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../src/modules/suppliers/supplierOptions.ts', import.meta.url),
    'utf8',
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  },
)
const {
  supplierOptionParams,
  supplierOptionLabel,
  rememberSupplierOptions,
  supplierChoices,
} = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)

const active = { id: 1, supplierName: 'Honda Việt', status: 'ACTIVE' }
const inactive = { id: 2, supplierName: 'Yamaha Cũ', status: 'INACTIVE' }
const other = { id: 3, supplierName: 'Suzuki', status: 'ACTIVE' }

test('supplier options request sends the trimmed search text and a page of 20', () => {
  assert.deepEqual(supplierOptionParams('  honda '), { q: 'honda', size: 20 })
  assert.deepEqual(supplierOptionParams('   '), { q: undefined, size: 20 })
})

test('inactive suppliers are marked in the filter label', () => {
  assert.equal(supplierOptionLabel(active), 'Honda Việt')
  assert.equal(supplierOptionLabel(inactive), 'Yamaha Cũ (Ngừng giao dịch)')
})

test('the chosen supplier stays in the choices when the latest search does not return it', () => {
  const known = rememberSupplierOptions([], [active, inactive])
  assert.deepEqual(supplierChoices([other], known, '2'), [other, inactive])
  assert.deepEqual(supplierChoices([other], known, ''), [other])
  assert.deepEqual(supplierChoices([inactive, other], known, '2'), [
    inactive,
    other,
  ])
})

test('remembered suppliers keep the newest version of each id', () => {
  const renamed = { ...active, supplierName: 'Honda Việt Nam' }
  const known = rememberSupplierOptions([active, other], [renamed])
  assert.deepEqual(known, [renamed, other])
})
