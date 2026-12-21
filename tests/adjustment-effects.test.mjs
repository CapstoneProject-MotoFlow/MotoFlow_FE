import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('phiếu điều chỉnh phân biệt dự kiến, đã ghi sổ và phiếu cũ thiếu số tồn', async () => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, ws: false, watch: null },
    appType: 'custom',
  })
  try {
    const { default: Effects } = await server.ssrLoadModule(
      '/src/modules/documents/AdjustmentEffects.tsx',
    )
    function render(status, overrides = {}) {
      const line = {
        sku: 'A',
        partName: 'Lọc gió',
        stockStatus: 'AVAILABLE',
        baseUnit: 'cái',
        currentQty: 15,
        quantityChange: -1,
        afterQty: 14,
        value: null,
        ...overrides,
      }
      return renderToStaticMarkup(
        createElement(Effects, {
          data: {
            status,
            stockLines: [line],
            amountLines: [],
            totalValue: null,
          },
        }),
      )
    }

    for (const status of [undefined, 'PENDING', 'APPROVED']) {
      const preview = render(status)
      assert.match(preview, /Hiện tại/)
      assert.match(preview, /Dự kiến sau điều chỉnh/)
      assert.doesNotMatch(preview, /Trước điều chỉnh/)
    }
    for (const status of ['REJECTED', 'WITHDRAWN', 'CANCELLED']) {
      assert.match(render(status), /Hiện tại.*Nếu áp dụng/)
    }
    const applied = render('APPLIED')
    assert.match(applied, /Trước điều chỉnh/)
    assert.match(applied, /Sau điều chỉnh/)
    assert.match(applied, /15 cái.*-1 cái.*14 cái/)
    assert.doesNotMatch(applied, /Hiện tại|Dự kiến|Giá trị|Chênh lệch tiền/)
    const empty = render('APPLIED', {
      currentQty: 1,
      afterQty: 0,
      value: -50000,
    })
    assert.match(empty, /Giá trị.*0 cái/)
    assert.doesNotMatch(empty, /Không có dữ liệu/)
    function money(status, before, after) {
      return renderToStaticMarkup(
        createElement(Effects, {
          data: {
            status,
            stockLines: [],
            amountLines: [{ label: 'Nợ', before, after, amountChange: 100000 }],
            totalValue: 100000,
          },
        }),
      )
    }
    assert.match(
      money('PENDING', 500000, 600000),
      /Đang ghi.*Dự kiến sau điều chỉnh/,
    )
    assert.match(
      money('APPLIED', 500000, 600000),
      /Trước điều chỉnh.*Sau điều chỉnh/,
    )
    assert.equal(
      money('APPLIED', null, null).match(/Không có dữ liệu/g)?.length,
      2,
    )
    assert.doesNotMatch(money('APPLIED', 0, 100000), /Không có dữ liệu/)
    const legacy = render('APPLIED', { currentQty: null, afterQty: null })
    assert.equal(legacy.match(/Không có dữ liệu/g)?.length, 2)
    assert.match(legacy, /-1 cái/)
    assert.doesNotMatch(legacy, /0 cái|null/)
  } finally {
    await server.close()
  }
})
