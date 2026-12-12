import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

test('bản ghi phát sinh và lịch sử hiện tên tiếng Việt, không hiện mã', async () => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, ws: false, watch: null },
    appType: 'custom',
  })
  try {
    const { historyLabels, recordNote } = await server.ssrLoadModule(
      '/src/modules/documents/model.ts',
    )
    const record = { recordType: 'PAYMENT', id: 4, number: '#4' }
    assert.equal(recordNote({ ...record, note: 'DEBT_PAYMENT' }), 'Thu nợ')
    assert.equal(
      recordNote({ ...record, recordType: 'RECEIVABLE', note: null }),
      'Khoản nợ',
    )
    assert.equal(
      historyLabels.TRANSFER_ORDER_DISPATCH_PREPARED,
      'Đã ghi số hàng chuẩn bị xuất',
    )
  } finally {
    await server.close()
  }
})
