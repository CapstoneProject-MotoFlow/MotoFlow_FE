import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../src/modules/sales/salesCancel.ts', import.meta.url),
    'utf8',
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  },
)
const { cancelBody, cancelDepositNotice, needsDepositChoice } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)

const base = {
  reason: 'Khách bỏ đơn',
  netPaid: 0,
  depositRemaining: 0,
  needsDeposit: false,
  depositChoice: null,
  method: 'CASH',
  reference: '',
  verified: false,
}

test('needsDepositChoice is true only for a waiting order that still holds a deposit', () => {
  const actions = { cancelForfeitsDeposit: true }
  assert.equal(needsDepositChoice(actions, { remaining: 500000 }), true)
  assert.equal(needsDepositChoice(actions, { remaining: 0 }), false)
  assert.equal(needsDepositChoice(actions, null), false)
  assert.equal(needsDepositChoice({}, { remaining: 500000 }), false)
  assert.equal(needsDepositChoice(undefined, undefined), false)
})

test('refunding the deposit sends the whole remaining deposit with method and reference', () => {
  const built = cancelBody({
    ...base,
    needsDeposit: true,
    depositRemaining: 1500000,
    depositChoice: 'REFUND',
    method: 'BANK_TRANSFER',
    reference: '  FT0001  ',
    verified: true,
  })
  assert.deepEqual(built, {
    body: {
      reason: 'Khách bỏ đơn',
      refund: {
        amount: 1500000,
        paymentMethod: 'BANK_TRANSFER',
        transactionReference: 'FT0001',
        paidToCustomer: true,
      },
    },
  })
})

test('refunding the deposit in cash sends a null reference', () => {
  const built = cancelBody({
    ...base,
    needsDeposit: true,
    depositRemaining: 800000,
    depositChoice: 'REFUND',
    verified: true,
  })
  assert.deepEqual(built.body.refund, {
    amount: 800000,
    paymentMethod: 'CASH',
    transactionReference: null,
    paidToCustomer: true,
  })
})

test('keeping the deposit sends refund null', () => {
  assert.deepEqual(
    cancelBody({
      ...base,
      needsDeposit: true,
      depositRemaining: 800000,
      depositChoice: 'KEEP',
    }),
    { body: { reason: 'Khách bỏ đơn', refund: null } },
  )
})

test('a deposit cancel without a choice is a validation error', () => {
  assert.deepEqual(
    cancelBody({ ...base, needsDeposit: true, depositRemaining: 800000 }),
    { error: 'Chọn hoàn cọc hoặc giữ cọc.' },
  )
})

test('refunding the deposit requires confirmation but accepts a blank transfer reference', () => {
  assert.deepEqual(
    cancelBody({
      ...base,
      needsDeposit: true,
      depositRemaining: 800000,
      depositChoice: 'REFUND',
      verified: false,
    }),
    { error: 'Xác nhận đã hoàn tiền cho khách trước khi hủy.' },
  )
  assert.deepEqual(
    cancelBody({
      ...base,
      needsDeposit: true,
      depositRemaining: 800000,
      depositChoice: 'REFUND',
      method: 'BANK_TRANSFER',
      reference: '   ',
      verified: true,
    }),
    {
      body: {
        reason: base.reason,
        refund: {
          amount: 800000,
          paymentMethod: 'BANK_TRANSFER',
          transactionReference: null,
          paidToCustomer: true,
        },
      },
    },
  )
})

test('an ordinary cancel with money collected refunds exactly the net paid, as before', () => {
  assert.deepEqual(
    cancelBody({
      ...base,
      netPaid: 2000000,
      method: 'BANK_TRANSFER',
      reference: 'REF9',
      verified: true,
    }),
    {
      body: {
        reason: 'Khách bỏ đơn',
        refund: {
          amount: 2000000,
          paymentMethod: 'BANK_TRANSFER',
          transactionReference: 'REF9',
          paidToCustomer: true,
        },
      },
    },
  )
  assert.deepEqual(cancelBody({ ...base, netPaid: 2000000 }), {
    error: 'Xác nhận đã hoàn tiền cho khách trước khi hủy.',
  })
})

test('an ordinary cancel without money collected sends refund null', () => {
  assert.deepEqual(cancelBody({ ...base }), {
    body: { reason: 'Khách bỏ đơn', refund: null },
  })
})

test('the cancel notice names the outcome and the amount', () => {
  assert.equal(
    cancelDepositNotice('REFUND', '1.500.000 ₫'),
    'Đã hủy đơn và hoàn cọc 1.500.000 ₫.',
  )
  assert.equal(
    cancelDepositNotice('KEEP', '1.500.000 ₫'),
    'Đã hủy đơn, cửa hàng giữ cọc 1.500.000 ₫.',
  )
})
