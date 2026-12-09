import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../src/modules/profile/profileInfo.ts', import.meta.url),
    'utf8',
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  },
)
const { accountStatusInfo, latestSessionSignIn } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)

test('maps account status and state to Vietnamese badges with active default', () => {
  assert.deepEqual(accountStatusInfo(null, null), {
    label: 'Đang hoạt động',
    tone: 'active',
  })
  assert.deepEqual(accountStatusInfo('ACTIVE', 'ACTIVE'), {
    label: 'Đang hoạt động',
    tone: 'active',
  })
  assert.deepEqual(accountStatusInfo('ACTIVE', 'TEMPORARILY_LOCKED'), {
    label: 'Khóa tạm thời',
    tone: 'warn',
  })
  assert.deepEqual(accountStatusInfo('LOCKED', 'LOCKED'), {
    label: 'Đang khóa',
    tone: 'locked',
  })
  assert.deepEqual(accountStatusInfo('INACTIVE', null), {
    label: 'Ngừng hoạt động',
    tone: 'locked',
  })
})

test('picks the current session sign-in time, falling back to the newest session', () => {
  assert.equal(
    latestSessionSignIn([
      {
        id: 2,
        signedInAt: '2026-12-09T11:00:00',
        lastRefreshedAt: null,
        ipAddress: null,
        device: 'Chrome',
        current: false,
      },
      {
        id: 1,
        signedInAt: '2026-12-09T10:00:00',
        lastRefreshedAt: null,
        ipAddress: null,
        device: 'Edge',
        current: true,
      },
    ]),
    '2026-12-09T10:00:00',
  )
  assert.equal(
    latestSessionSignIn([
      {
        id: 2,
        signedInAt: '2026-12-09T11:00:00',
        lastRefreshedAt: null,
        ipAddress: null,
        device: 'Chrome',
        current: false,
      },
    ]),
    '2026-12-09T11:00:00',
  )
  assert.equal(latestSessionSignIn([]), null)
})
