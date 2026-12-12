import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

test('apiError joins BE field errors and keeps the fixed messages', async () => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
  })
  try {
    const { apiError } = await server.ssrLoadModule(
      '/src/shared/api/apiError.ts',
    )
    const { inventoryError } = await server.ssrLoadModule(
      '/src/modules/inventory/api.ts',
    )
    assert.equal(inventoryError, apiError)
    assert.equal(
      apiError({
        isAxiosError: true,
        response: {
          status: 400,
          data: {
            message: 'Dữ liệu không hợp lệ',
            fieldErrors: {
              brand: 'Nhà sản xuất là bắt buộc.',
              sku: 'Mã SKU đã tồn tại.',
            },
          },
        },
      }),
      'Nhà sản xuất là bắt buộc. Mã SKU đã tồn tại.',
    )
    assert.equal(
      apiError({
        isAxiosError: true,
        response: { status: 409, data: { message: 'Đơn đã được xác nhận.' } },
      }),
      'Đơn đã được xác nhận.',
    )
    assert.equal(
      apiError({
        isAxiosError: true,
        response: { status: 400, data: { code: 'MSG70' } },
      }),
      'Chức năng hiện chưa sẵn sàng. Vui lòng thử lại sau.',
    )
    assert.equal(
      apiError({ isAxiosError: true, code: 'ERR_NETWORK' }),
      'Kết nối đến máy chủ bị gián đoạn.',
    )
    assert.equal(
      apiError({ isAxiosError: true, response: { status: 503 } }),
      'Kết nối đến máy chủ bị gián đoạn.',
    )
    assert.equal(
      apiError({
        isAxiosError: true,
        response: { status: 500 },
        config: { method: 'get' },
      }),
      'Không tải được dữ liệu do lỗi máy chủ. Vui lòng thử lại sau.',
    )
    assert.equal(
      apiError({ isAxiosError: true, response: { status: 500 } }),
      'Không tải được dữ liệu. Vui lòng thử lại.',
    )
    assert.equal(apiError(new Error('Lỗi cục bộ')), 'Lỗi cục bộ')
    assert.equal(
      apiError('không rõ'),
      'Không thực hiện được. Vui lòng thử lại.',
    )
  } finally {
    await server.close()
  }
})
