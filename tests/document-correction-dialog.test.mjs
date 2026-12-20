import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const page = readFileSync(
  new URL('../src/modules/documents/DocumentDetailPage.tsx', import.meta.url),
  'utf8',
)

test('correction preview and submit errors are visible at the top of the dialog body', () => {
  assert.match(page, /body\?\.scrollTo\(\{ top: 0 \}\)/)
  assert.match(
    page,
    /if \(files\.length === 0\) \{\s*setError\('Vui lòng đính kèm ít nhất một tệp bằng chứng\.'\)/,
  )
  const note = page.indexOf('<p className="docs-note">')
  const feedback = page.indexOf('{error && <p role="alert" className="docs-alert">{error}</p>}')
  const preview = page.indexOf('{preview && <AdjustmentEffects data={preview} />}')
  const values = page.indexOf('<div className="docs-facts docs-correction-values">')
  assert.ok(note >= 0 && feedback > note && preview > feedback && values > preview)
})

test('required correction evidence is called out while the preview remains a separate step', () => {
  assert.match(page, /<strong>Chứng cứ<\/strong>\s*<p className="docs-muted">Bắt buộc khi gửi yêu cầu duyệt\.<\/p>/)
  assert.match(page, /if \(!preview\) \{\s*const \{ data: effects \}/)
})
