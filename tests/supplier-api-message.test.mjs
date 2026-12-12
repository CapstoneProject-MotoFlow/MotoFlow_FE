import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

test('apiMessage joins fieldErrors first, then the BE message, then the default text', async () => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
  })
  try {
    const { apiMessage } = await server.ssrLoadModule(
      '/src/modules/suppliers/supplierService.ts',
    )
    assert.equal(
      apiMessage({
        response: {
          data: {
            message: 'Dữ liệu không hợp lệ',
            fieldErrors: { name: 'Tên là bắt buộc.', taxCode: 'MST sai.' },
          },
        },
      }),
      'Tên là bắt buộc. MST sai.',
    )
    assert.equal(
      apiMessage({
        response: { data: { message: 'Nhà cung cấp đang dùng.' } },
      }),
      'Nhà cung cấp đang dùng.',
    )
    assert.equal(
      apiMessage({ response: { data: { fieldErrors: {} } } }),
      'Không thực hiện được. Vui lòng thử lại.',
    )
    assert.equal(
      apiMessage(new Error('boom')),
      'Không thực hiện được. Vui lòng thử lại.',
    )
  } finally {
    await server.close()
  }
})
