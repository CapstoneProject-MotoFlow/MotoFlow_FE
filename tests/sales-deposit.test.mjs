import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../src/modules/sales/salesDeposit.ts', import.meta.url),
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
  todayIso,
  addDaysIso,
  parseMoney,
  depositBadge,
  splitDepositTotal,
  validateSplitDeposit,
  depositSplitPayload,
  depositStatusLabels,
  depositTarget,
  afterDepositRoute,
} = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)

const TODAY = '2026-11-22'

test('todayIso uses the Vietnam calendar day, not the machine zone', () => {
  // 18:30 UTC on 21/11 is 01:30 on 22/11 in Ho Chi Minh City.
  assert.equal(todayIso(new Date('2026-11-21T18:30:00Z')), '2026-11-22')
  // 16:30 UTC on 21/11 is still 23:30 on 21/11 in Ho Chi Minh City.
  assert.equal(todayIso(new Date('2026-11-21T16:30:00Z')), '2026-11-21')
})

test('addDaysIso does pure calendar math across month and year ends', () => {
  assert.equal(addDaysIso('2026-11-22', 8), '2026-11-30')
  assert.equal(addDaysIso('2026-11-22', 9), '2026-12-01')
  assert.equal(addDaysIso('2026-12-31', 1), '2027-01-01')
  assert.equal(addDaysIso('2028-02-28', 1), '2028-02-29')
  assert.equal(addDaysIso('2027-02-28', 1), '2027-03-01')
  assert.equal(addDaysIso('2026-11-22', 0), '2026-11-22')
  assert.equal(addDaysIso('2026-03-01', -1), '2026-02-28')
})

test('parseMoney accepts grouped Vietnamese money and rejects anything else', () => {
  assert.equal(parseMoney('1.500.000'), 1500000)
  assert.equal(parseMoney('1,500,000'), 1500000)
  assert.equal(parseMoney(' 2 000 000 ₫'), 2000000)
  assert.equal(parseMoney('300đ'), 300)
  assert.equal(parseMoney('0'), 0)
  for (const value of [
    '',
    '   ',
    'abc',
    '12a',
    '-5',
    '1.5.5x',
    '9999999999999999999999',
  ])
    assert.equal(parseMoney(value), null, value)
})

test('depositBadge shows remaining deposit, expiry and forfeiture only when there is something to say', () => {
  assert.deepEqual(
    depositBadge({
      status: 'AWAITING_STOCK',
      depositStatus: 'ACTIVE',
      depositRemaining: 1500000,
    }),
    { text: 'Đã cọc 1.500.000 đ', tone: 'info' },
  )
  assert.equal(
    depositBadge({
      status: 'AWAITING_STOCK',
      depositStatus: 'ACTIVE',
      depositRemaining: 0,
    }),
    null,
  )
  assert.deepEqual(
    depositBadge({
      status: 'AWAITING_STOCK',
      depositStatus: 'EXPIRED',
      depositRemaining: 500000,
    }),
    { text: 'Quá hạn cọc', tone: 'danger' },
  )
  assert.deepEqual(
    depositBadge({
      status: 'CANCELLED',
      depositStatus: 'FORFEITED',
      depositRemaining: null,
    }),
    { text: 'Mất cọc', tone: 'muted' },
  )
  for (const depositStatus of ['SETTLED', 'NONE', null, undefined])
    assert.equal(
      depositBadge({ status: 'COMPLETED', depositStatus, depositRemaining: 0 }),
      null,
    )
})

test('deposit status labels cover every BE status in Vietnamese', () => {
  assert.deepEqual(depositStatusLabels, {
    NONE: 'Không có cọc',
    ACTIVE: 'Đang giữ cọc',
    EXPIRED: 'Quá hạn cọc',
    FORFEITED: 'Đã mất cọc',
    SETTLED: 'Đã dùng hết cọc',
  })
})

const splitBase = {
  cash: '500000',
  transfer: '',
  reference: '',
  expiresOn: '2026-12-01',
}
const notRequired = { requireExpiry: false }

test('splitDepositTotal sums cash and transfer, treating blank or invalid amounts as 0', () => {
  assert.equal(
    splitDepositTotal({ cash: '1.000.000', transfer: '500.000' }),
    1500000,
  )
  assert.equal(splitDepositTotal({ cash: '', transfer: '' }), 0)
  assert.equal(splitDepositTotal({ cash: 'abc', transfer: '300000' }), 300000)
  assert.equal(splitDepositTotal({ cash: '250000', transfer: '  ' }), 250000)
})

test('validateSplitDeposit needs a positive cash or transfer amount', () => {
  const message = 'Vui lòng nhập số tiền mặt hoặc tiền chuyển khoản lớn hơn 0.'
  for (const [cash, transfer] of [
    ['', ''],
    ['0', '0'],
    ['abc', ' '],
  ])
    assert.equal(
      validateSplitDeposit({ ...splitBase, cash, transfer }, TODAY, notRequired),
      message,
      cash + '|' + transfer,
    )
})

test('validateSplitDeposit caps each part at 100 billion VND', () => {
  const message = 'Mỗi khoản cọc không được vượt 100.000.000.000 đ.'
  assert.equal(
    validateSplitDeposit({ ...splitBase, cash: '100000000000' }, TODAY, notRequired),
    null,
  )
  assert.equal(
    validateSplitDeposit({ ...splitBase, cash: '100000000001' }, TODAY, notRequired),
    message,
  )
  assert.equal(
    validateSplitDeposit(
      { ...splitBase, cash: '', transfer: '100000000001', reference: 'FT1' },
      TODAY,
      notRequired,
    ),
    message,
  )
})

test('validateSplitDeposit requires a transfer reference only when a transfer is given', () => {
  const message = 'Vui lòng nhập mã giao dịch chuyển khoản.'
  for (const reference of ['', '   '])
    assert.equal(
      validateSplitDeposit(
        { ...splitBase, transfer: '300000', reference },
        TODAY,
        notRequired,
      ),
      message,
      JSON.stringify(reference),
    )
  assert.equal(
    validateSplitDeposit(
      { ...splitBase, transfer: '300000', reference: 'FT123' },
      TODAY,
      notRequired,
    ),
    null,
  )
  assert.equal(
    validateSplitDeposit({ ...splitBase, reference: '' }, TODAY, notRequired),
    null,
  )
})

test('validateSplitDeposit requires an expiry after today only when asked to', () => {
  const required = { requireExpiry: true }
  assert.equal(
    validateSplitDeposit({ ...splitBase, expiresOn: '' }, TODAY, required),
    'Vui lòng chọn hạn cọc.',
  )
  assert.equal(
    validateSplitDeposit({ ...splitBase, expiresOn: TODAY }, TODAY, required),
    'Hạn cọc phải sau hôm nay.',
  )
  assert.equal(
    validateSplitDeposit({ ...splitBase, expiresOn: '2026-11-23' }, TODAY, required),
    null,
  )
  assert.equal(
    validateSplitDeposit({ ...splitBase, expiresOn: '' }, TODAY, notRequired),
    null,
  )
})

test('validateSplitDeposit blocks a deposit that would reach or pass the order total (MSG390)', () => {
  const opts = { ...notRequired, depositHeld: 400000, orderTotal: 1000000 }
  assert.equal(
    validateSplitDeposit({ ...splitBase, cash: '600000' }, TODAY, opts),
    'Tiền cọc phải nhỏ hơn tổng tiền đơn (1.000.000 ₫).',
  )
  assert.equal(
    validateSplitDeposit({ ...splitBase, cash: '599999' }, TODAY, opts),
    null,
  )
})

test('validateSplitDeposit skips the order-total check when the figures are not given', () => {
  assert.equal(
    validateSplitDeposit({ ...splitBase, cash: '999999999' }, TODAY, notRequired),
    null,
  )
})

test('validateSplitDeposit accepts cash only, transfer only, or both', () => {
  assert.equal(
    validateSplitDeposit(
      { cash: '500000', transfer: '', reference: '', expiresOn: '' },
      TODAY,
      notRequired,
    ),
    null,
  )
  assert.equal(
    validateSplitDeposit(
      { cash: '', transfer: '500000', reference: 'FT1', expiresOn: '' },
      TODAY,
      notRequired,
    ),
    null,
  )
  assert.equal(
    validateSplitDeposit(
      { cash: '300000', transfer: '200000', reference: 'FT1', expiresOn: '' },
      TODAY,
      notRequired,
    ),
    null,
  )
})

test('depositSplitPayload sends cash only with zero transfer and no reference', () => {
  const body = depositSplitPayload(
    { cash: '1.500.000', transfer: '', reference: ' ignored ', expiresOn: '2026-12-01' },
    0,
    { withExpiry: true },
  )
  assert.deepEqual(body, {
    cashAmount: 1500000,
    transferAmount: 0,
    transactionReference: null,
    depositExpiresOn: '2026-12-01',
    expectedDepositRecorded: 0,
    evidence: [],
  })
})

test('depositSplitPayload sends the trimmed reference and the grouped transfer amount', () => {
  const body = depositSplitPayload(
    { cash: '', transfer: '2.000.000', reference: '  FT-9  ', expiresOn: '2026-12-01' },
    0,
    { withExpiry: false },
  )
  assert.equal(body.cashAmount, 0)
  assert.equal(body.transferAmount, 2000000)
  assert.equal(body.transactionReference, 'FT-9')
})

test('depositSplitPayload includes depositExpiresOn only when withExpiry is set', () => {
  const withExpiry = depositSplitPayload(splitBase, 0, { withExpiry: true })
  assert.equal(withExpiry.depositExpiresOn, '2026-12-01')
  const withoutExpiry = depositSplitPayload(splitBase, 0, { withExpiry: false })
  assert.equal('depositExpiresOn' in withoutExpiry, false)
})

test('depositSplitPayload passes expectedDepositRecorded through and always sends empty evidence', () => {
  const body = depositSplitPayload(splitBase, 150000, { withExpiry: false })
  assert.equal(body.expectedDepositRecorded, 150000)
  assert.deepEqual(body.evidence, [])
})

test('depositTarget takes the waiting order from split, or the order itself when it is waiting', () => {
  assert.equal(
    depositTarget({
      id: 5,
      status: 'AWAITING_STOCK',
      split: { waitingOrderId: 9 },
    }),
    9,
  )
  assert.equal(
    depositTarget({ id: 5, status: 'AWAITING_STOCK', split: null }),
    5,
  )
  assert.equal(
    depositTarget({
      id: 5,
      status: 'CONFIRMED',
      split: { waitingOrderId: null },
    }),
    null,
  )
})

test('afterDepositRoute opens the receipt for a verified deposit', () => {
  assert.deepEqual(
    afterDepositRoute({ ok: true, paymentId: 42, verified: true }, 9),
    { to: '/documents/PAYMENT/42/print' },
  )
})

test('afterDepositRoute opens the waiting order with a notice for an unverified deposit', () => {
  assert.deepEqual(
    afterDepositRoute({ ok: true, paymentId: 42, verified: false }, 9),
    {
      to: '/sales-orders/9',
      notice:
        'Đã ghi nhận cọc, chờ xác minh. In phiếu thu tiền cọc sau khi xác minh.',
    },
  )
})

test('afterDepositRoute opens the waiting order with the failure reason when the deposit request fails', () => {
  assert.deepEqual(
    afterDepositRoute({ ok: false, message: 'Hết hạn phiên' }, 9),
    {
      to: '/sales-orders/9',
      notice:
        'Đơn đã tạo nhưng chưa ghi nhận được cọc: Hết hạn phiên. Vui lòng thu cọc ở chi tiết đơn.',
    },
  )
})
