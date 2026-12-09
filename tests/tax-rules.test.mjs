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
  bandRangeLabel,
  draftBandsFromApi,
  draftFromRuleSet,
  validateTaxRuleDraft,
  diffTaxRuleChanges,
  replacedSets,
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
  effectiveTo: null,
  state: 'ACTIVE',
  vatRate: 1,
  pitPrepayRate: 0.5,
  exemptLimit: 1_000_000_000,
  monthlyFilingLimit: 50_000_000_000,
  pitBands: [
    { revenueAbove: 1_000_000_000, rate: 15 },
    { revenueAbove: 3_000_000_000, rate: 17 },
    { revenueAbove: 50_000_000_000, rate: 20 },
  ],
  note: null,
  setById: null,
  setByName: null,
  setAt: '2026-01-01T00:00:00',
}

function scheduledSet(effectiveFrom) {
  return {
    ...currentSet,
    id: 2,
    effectiveFrom,
    state: 'SCHEDULED',
    setById: 7,
    setByName: 'Admin',
  }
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
    effectiveDate: '2026-12-15',
    vatRate: 1.5,
    pitPrepayRate: 0.5,
    exemptLimit: 1_000_000_000,
    monthlyFilingLimit: 50_000_000_000,
    pitBands: [
      { revenueAbove: 1_000_000_000, rate: 15 },
      { revenueAbove: 3_000_000_000, rate: 17.5 },
      { revenueAbove: 50_000_000_000, rate: 20 },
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
      note: 'a'.repeat(256),
    },
    TODAY,
  )
  assert.equal(bad.payload, null)
  assert.ok(bad.errors.effectiveFrom)
  assert.match(bad.errors.vatRate, /^Thuế suất/)
  assert.match(bad.errors.pitPrepayRate, /^Tỷ lệ/)
  assert.match(bad.errors.exemptLimit, /^Ngưỡng/)
  assert.match(bad.errors.monthlyFilingLimit, /^Ngưỡng/)
  assert.match(bad.errors.bandErrors[0]?.rate, /^Thuế suất/)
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

test('draft bands come from the API shape: upper limit of band i is revenueAbove of band i + 1', () => {
  assert.deepEqual(draftBandsFromApi(currentSet.pitBands), [
    { upTo: '3000000000', rate: '15' },
    { upTo: '50000000000', rate: '17' },
    { upTo: '', rate: '20' },
  ])

  assert.deepEqual(draftFromRuleSet(currentSet, TODAY).pitBands, [
    { upTo: '3000000000', rate: '15' },
    { upTo: '50000000000', rate: '17' },
    { upTo: '', rate: '20' },
  ])
})

test('round trip of the 2026 set: draft gives the same API bands back', () => {
  const { errors, payload } = validateTaxRuleDraft(
    draftFromRuleSet(currentSet, TODAY),
    TODAY,
  )
  assert.deepEqual(errors, { bandErrors: {} })
  assert.equal(payload.effectiveDate, TODAY)
  assert.deepEqual(payload.pitBands, [
    { revenueAbove: 1_000_000_000, rate: 15 },
    { revenueAbove: 3_000_000_000, rate: 17 },
    { revenueAbove: 50_000_000_000, rate: 20 },
  ])
})

test('band 1 upper limit must be greater than the exempt limit', () => {
  const { errors, payload } = validateTaxRuleDraft(
    {
      ...draftFromRuleSet(currentSet, TODAY),
      pitBands: [
        { upTo: '1000000000', rate: '15' },
        { upTo: '', rate: '20' },
      ],
    },
    TODAY,
  )
  assert.equal(payload, null)
  assert.equal(
    errors.bandErrors[0]?.upTo,
    'Mức doanh thu bậc 1 phải lớn hơn ngưỡng miễn thuế (1.000.000.000 ₫).',
  )
})

test('more than 10 PIT bands is rejected on pitBands', () => {
  const bands = Array.from({ length: 10 }, (_, index) => ({
    upTo: String((index + 2) * 1_000_000_000),
    rate: '1',
  }))
  bands.push({ upTo: '', rate: '1' })
  const { errors, payload } = validateTaxRuleDraft(
    { ...draftFromRuleSet(currentSet, TODAY), pitBands: bands },
    TODAY,
  )
  assert.equal(payload, null)
  assert.equal(errors.pitBands, 'Tối đa 10 bậc thuế TNCN.')
})

test('note limit is 255 characters', () => {
  const draft = draftFromRuleSet(currentSet, TODAY)
  const tooLong = validateTaxRuleDraft(
    { ...draft, note: 'a'.repeat(256) },
    TODAY,
  )
  assert.equal(tooLong.payload, null)
  assert.equal(tooLong.errors.note, 'Ghi chú tối đa 255 ký tự.')

  const ok = validateTaxRuleDraft({ ...draft, note: 'a'.repeat(255) }, TODAY)
  assert.equal(ok.errors.note, undefined)
  assert.notEqual(ok.payload, null)
})

test('replacedSets: which saved sets a new rule set replaces', () => {
  const waiting = scheduledSet('2026-12-20')

  // Ngày sau hôm nay: bộ đang hẹn bị thay.
  assert.deepEqual(replacedSets(currentSet, waiting, '2026-12-15', TODAY), {
    scheduled: waiting,
    today: null,
  })

  // Hôm nay, bộ hiện tại lưu hôm nay: bộ hiện tại bị thay, bộ đang hẹn giữ nguyên.
  const savedToday = { ...currentSet, effectiveFrom: TODAY }
  assert.deepEqual(replacedSets(savedToday, waiting, TODAY, TODAY), {
    scheduled: null,
    today: savedToday,
  })

  // Hôm nay, bộ hiện tại từ ngày trước: không bộ nào bị thay.
  assert.deepEqual(replacedSets(currentSet, null, TODAY, TODAY), {
    scheduled: null,
    today: null,
  })

  // Hôm nay, có bộ đang hẹn: bộ đang hẹn không bị thay.
  assert.deepEqual(replacedSets(currentSet, waiting, TODAY, TODAY), {
    scheduled: null,
    today: null,
  })
})

test('summarizePitBands and bandRangeLabel read API bands by lower bound', () => {
  assert.equal(
    summarizePitBands(currentSet.pitBands),
    'Trên 1.000.000.000 ₫ đến 3.000.000.000 ₫: 15% · Trên 3.000.000.000 ₫ đến 50.000.000.000 ₫: 17% · Trên 50.000.000.000 ₫: 20%',
  )
  assert.equal(
    bandRangeLabel(currentSet.pitBands, 0),
    'Trên 1.000.000.000 ₫ đến 3.000.000.000 ₫',
  )
  assert.equal(bandRangeLabel(currentSet.pitBands, 2), 'Trên 50.000.000.000 ₫')
  assert.equal(bandRangeLabel(currentSet.pitBands, 5), '')
})

test('rates are prefilled with a decimal comma, and a comma draft validates to the API value', () => {
  const withDecimal = {
    ...currentSet,
    vatRate: 1.2,
    pitPrepayRate: 0.5,
    pitBands: [
      { revenueAbove: 1_000_000_000, rate: 15 },
      { revenueAbove: 3_000_000_000, rate: 17.5 },
    ],
  }
  const prefilled = draftFromRuleSet(withDecimal, TODAY)
  assert.equal(prefilled.vatRate, '1,2')
  assert.equal(prefilled.pitPrepayRate, '0,5')
  assert.deepEqual(prefilled.pitBands, [
    { upTo: '3000000000', rate: '15' },
    { upTo: '', rate: '17,5' },
  ])

  const { errors, payload } = validateTaxRuleDraft(
    { ...prefilled, vatRate: '1,2' },
    TODAY,
  )
  assert.deepEqual(errors, { bandErrors: {} })
  assert.equal(payload.vatRate, 1.2)
  assert.equal(payload.pitBands[1].rate, 17.5)
  assert.deepEqual(diffTaxRuleChanges(withDecimal, payload), [])
})

test('formats dates, money, percentages and required notices', () => {
  assert.equal(formatRuleDate('2026-12-09'), '09/12/2026')
  assert.equal(formatRuleMoney(1_000_000_000), '1.000.000.000 ₫')
  assert.equal(formatRulePercent(0.5), '0,5%')
  assert.equal(
    TAX_RULES_LIMITATION_NOTE,
    'Chỉ đổi tham số. Luật đổi cách tính thì cần cập nhật phần mềm.',
  )
  assert.equal(
    TAX_RULES_CONFIRM_NOTE,
    'Đơn đã hoàn tất giữ VAT cũ; báo cáo thuế ước tính dùng bộ mới từ ngày áp dụng.',
  )
})
