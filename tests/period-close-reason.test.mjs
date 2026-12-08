import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'

const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../src/modules/inventory/periodRules.ts', import.meta.url),
    'utf8',
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  },
)
const { periodCloseReason } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)

test('period close reason maps BE message codes to readable text', () => {
  assert.equal(
    periodCloseReason('MSG294'),
    'phải đóng kỳ mở cũ nhất trước',
  )
  assert.equal(
    periodCloseReason('MSG295'),
    'còn phiếu kiểm kê đang làm hoặc chờ duyệt',
  )
  assert.equal(periodCloseReason('MSG296'), 'kỳ đã đóng')
  assert.equal(periodCloseReason('MSG297'), 'tháng chưa kết thúc')
})

test('period close reason falls back for null, undefined and unknown codes', () => {
  const fallback = 'cần xử lý điều kiện trước'
  assert.equal(periodCloseReason(null), fallback)
  assert.equal(periodCloseReason(undefined), fallback)
  assert.equal(periodCloseReason('MSG999'), fallback)
  assert.equal(periodCloseReason(''), fallback)
})
