import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../src/modules/admin/taxRules.ts', import.meta.url),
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
  TAX_RULES_LIMITATION_NOTE,
  TAX_RULES_CONFIRM_NOTE,
  draftFromRuleSet,
  validateTaxRuleDraft,
  diffTaxRuleChanges,
  normalizeScheduled,
  summarizePitBands,
  formatRuleDate,
  formatRuleMoney,
  formatRulePercent,
} = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)

const TODAY = '2026-12-09'

const currentSet = {
  id: 1,
  effectiveFrom: '2026-01-01',
  vatRate: 1,
  pitPrepayRate: 0.5,
  exemptLimit: 1_000_000_000,
  monthlyFilingLimit: 50_000_000_000,
  pitBands: [
    { upTo: 3_000_000_000, rate: 15 },
    { upTo: 50_000_000_000, rate: 17 },
    { upTo: null, rate: 20 },
  ],
  note: null,
  setByName: null,
  setAt: '2026-01-01T00:00:00',
}

test('validates a correct tax rule draft and normalizes decimals and VND separators', () => {
  const draft = {
    effectiveFrom: '2026-12-15',
    vatRate: '1,5',
    pitPrepayRate: '0,5',
    exemptLimit: '1.000.000.000',
    monthlyFilingLimit: '50.000.000.000',
    pitBands: [
      { upTo: '3.000.000.000', rate: '15' },
      { upTo: '50.000.000.000', rate: '17,5' },
      { upTo: '', rate: '20' },
    ],
    note: 'Cập nhật theo luật mới',
  }
  const { errors, payload } = validateTaxRuleDraft(draft, TODAY)
  assert.deepEqual(errors, { bandErrors: {} })
  assert.deepEqual(payload, {
    effectiveFrom: '2026-12-15',
    vatRate: 1.5,
    pitPrepayRate: 0.5,
    exemptLimit: 1_000_000_000,
    monthlyFilingLimit: 50_000_000_000,
    pitBands: [
      { upTo: 3_000_000_000, rate: 15 },
      { upTo: 50_000_000_000, rate: 17.5 },
      { upTo: null, rate: 20 },
    ],
    note: 'Cập nhật theo luật mới',
  })
})

test('rejects past effective dates, out-of-range rates, >2 decimals, non-positive limits and bad PIT bands', () => {
  const bad = validateTaxRuleDraft(
    {
      effectiveFrom: '2026-12-08',
      vatRate: '101',
      pitPrepayRate: '0.123',
      exemptLimit: '0',
      monthlyFilingLimit: '-5',
      pitBands: [
        { upTo: '5000000000', rate: '0' },
        { upTo: '3000000000', rate: '17' },
        { upTo: '9000000000', rate: '20' },
      ],
      note: 'a'.repeat(501),
    },
    TODAY,
  )
  assert.equal(bad.payload, null)
  assert.ok(bad.errors.effectiveFrom)
  assert.ok(bad.errors.vatRate)
  assert.ok(bad.errors.pitPrepayRate)
  assert.ok(bad.errors.exemptLimit)
  assert.ok(bad.errors.monthlyFilingLimit)
  assert.ok(bad.errors.bandErrors[0]?.rate)
  assert.ok(bad.errors.bandErrors[1]?.upTo)
  assert.ok(bad.errors.bandErrors[2]?.upTo)
  assert.ok(bad.errors.note)

  const emptyBands = validateTaxRuleDraft(
    { ...draftFromRuleSet(currentSet, TODAY), pitBands: [] },
    TODAY,
  )
  assert.equal(emptyBands.payload, null)
  assert.ok(emptyBands.errors.pitBands)
})

test('prefills draft from current rule set and computes changed fields for confirmation dialog', () => {
  const prefilled = draftFromRuleSet(currentSet, TODAY)
  assert.equal(prefilled.effectiveFrom, TODAY)
  assert.equal(prefilled.vatRate, '1')
  assert.equal(prefilled.pitBands.at(-1)?.upTo, '')

  const unchanged = validateTaxRuleDraft(prefilled, TODAY).payload
  assert.deepEqual(diffTaxRuleChanges(currentSet, unchanged), [])

  const modified = validateTaxRuleDraft(
    {
      ...prefilled,
      vatRate: '2',
      pitBands: [
        { upTo: '5000000000', rate: '15' },
        { upTo: '', rate: '20' },
      ],
    },
    TODAY,
  ).payload
  const changes = diffTaxRuleChanges(currentSet, modified)
  assert.equal(changes.length, 2)
  assert.equal(changes[0].label, 'Thuế suất GTGT (VAT)')
  assert.equal(changes[0].before, '1%')
  assert.equal(changes[0].after, '2%')
  assert.equal(changes[1].label, 'Biểu bậc TNCN')
})

test('normalizes scheduled rules and formats dates, money, percentages and required notices', () => {
  assert.deepEqual(normalizeScheduled(null), [])
  assert.equal(normalizeScheduled(currentSet).length, 1)
  assert.deepEqual(
    normalizeScheduled([
      { ...currentSet, id: 3, effectiveFrom: '2027-01-01' },
      { ...currentSet, id: 2, effectiveFrom: '2026-12-20' },
    ]).map((item) => item.id),
    [2, 3],
  )
  assert.equal(formatRuleDate('2026-12-09'), '09/12/2026')
  assert.equal(formatRuleMoney(1_000_000_000), '1.000.000.000 ₫')
  assert.equal(formatRulePercent(0.5), '0,5%')
  assert.match(summarizePitBands(currentSet.pitBands), /Trên 50\.000\.000\.000 ₫: 20%/)
  assert.equal(
    TAX_RULES_LIMITATION_NOTE,
    'Chỉ đổi tham số. Luật đổi cách tính thì cần cập nhật phần mềm.',
  )
  assert.equal(
    TAX_RULES_CONFIRM_NOTE,
    'Đơn đã hoàn tất giữ VAT cũ; báo cáo thuế ước tính dùng bộ mới từ ngày áp dụng.',
  )
})
