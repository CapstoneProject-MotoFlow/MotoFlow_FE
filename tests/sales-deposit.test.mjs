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
  depositStatusLabels,
  depositTarget,
  afterDepositRoute,
} = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)

const base = {
  amount: '500000',
  method: 'CASH',
  reference: '',
  expiresOn: '2026-12-01',
}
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
