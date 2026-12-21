import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import postcss from 'postcss'
const src = new URL('../src/', import.meta.url)
const read = (file) => readFileSync(new URL(file, src), 'utf8')
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name))
      : [join(dir, entry.name)],
  )
}
test('main loads only global CSS and shared UI has no dashboard-only components', () => {
  const imports = [
    ...read('main.tsx').matchAll(/import ['"]([^'"]+\.css)['"]/g),
  ].map((match) => match[1])
  assert.deepEqual(imports, ['./shared/assets/styles/global.css'])
  assert.doesNotMatch(
    read('shared/assets/styles/ui.css'),
    /\.(metric-card|product-panel|recent-login-panel)\b/,
  )
})
test('modules do not import styles from another module', () => {
  for (const file of files(fileURLToPath(new URL('modules/', src))).filter(
    (file) => /\.tsx$/.test(file),
  )) {
    for (const match of readFileSync(file, 'utf8').matchAll(
      /import ['"]([^'"]+\.css)['"]/g,
    )) {
      assert.ok(!match[1].startsWith('../../'), file + ': ' + match[1])
    }
  }
})
test('layout never stretches every button or input and owner notice is owned by layout', () => {
  const layout = read('app/layouts/layouts.css')
  const ast = postcss.parse(layout)
  ast.walkRules((rule) => {
    if (
      !rule.selector
        .split(',')
        .some((selector) =>
          /^\.admin-dashboard (button|input)(:|$)/.test(selector.trim()),
        )
    )
      return
    rule.walkDecls('min-height', () =>
      assert.fail('Unscoped min-height: ' + rule.selector),
    )
  })
  assert.match(layout, /\.owner-notice\s*\{/)
  assert.doesNotMatch(read('modules/owner/owner.css'), /\.owner-notice\s*\{/)
})

test('POS table keeps quantity, total and row actions visible in a narrow sales pane', () => {
  const css = read('modules/sales/sales.css')
  const ast = postcss.parse(css)
  let compact
  ast.walkAtRules('container', (rule) => {
    if (rule.params.startsWith('pos-lines')) compact = rule
  })
  assert.ok(compact, 'the POS card has a compact container layout')
  assert.match(compact.params, /max-width:\s*700px/)
  const rules = new Map()
  compact.walkRules((rule) => rules.set(rule.selector, rule))
  assert.ok(rules.has('.pos-table .pos-col-unit'))
  assert.ok(rules.has('.pos-table .pos-col-total'))
  assert.ok(rules.has('.pos-table .pos-col-action'))
  assert.ok(rules.has('.sales-workspace .pos-unit-price'))
})

test('sales detail line table fits its desktop card and keeps horizontal scroll on mobile', () => {
  const ast = postcss.parse(read('modules/sales/sales.css'))
  let tableRule
  ast.walkRules('.sales-detail-table-scroll .stock-table', (rule) => {
    if (rule.parent.type === 'root') tableRule = rule
  })
  assert.ok(tableRule)
  assert.match(tableRule.toString(), /width:\s*100%/)
  assert.match(tableRule.toString(), /min-width:\s*0/)
  assert.match(tableRule.toString(), /table-layout:\s*fixed/)

  let mobile
  ast.walkAtRules('media', (rule) => {
    if (rule.params === '(max-width: 767px)') mobile = rule
  })
  assert.ok(mobile)
  let fallback
  mobile.walkRules('.sales-detail-table-scroll .stock-table', (rule) => {
    fallback = rule
  })
  assert.match(fallback?.toString() ?? '', /min-width:\s*580px/)
})
