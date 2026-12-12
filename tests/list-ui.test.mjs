import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

test('shared list components render the agreed markup', async () => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
  })
  try {
    const list = await server.ssrLoadModule('/src/shared/ui/list/index.ts')
    const inventory = await server.ssrLoadModule(
      '/src/modules/inventory/components.tsx',
    )

    const card = renderToStaticMarkup(
      h(
        list.ListCard,
        { title: 'Danh sách đơn', actions: h('button', null, 'Tạo đơn') },
        h('p', null, 'nội dung'),
      ),
    )
    assert.equal(
      card,
      '<section class="mf-list-card"><header class="mf-list-card-head"><h2>Danh sách đơn</h2>' +
        '<div class="mf-list-card-actions"><button>Tạo đơn</button></div></header><p>nội dung</p></section>',
    )
    assert.equal(
      renderToStaticMarkup(h(list.ListCard, null, h('p', null, 'x'))),
      '<section class="mf-list-card"><p>x</p></section>',
    )

    assert.equal(
      renderToStaticMarkup(
        h(list.ListPage, { className: 'sales-workspace' }, 'x'),
      ),
      '<main class="mf-list-page sales-workspace">x</main>',
    )

    assert.equal(
      renderToStaticMarkup(
        h(list.FilterField, { label: 'Kho', grow: true }, h('select', null)),
      ),
      '<label class="mf-filter mf-filter--grow"><span class="mf-filter-label">Kho</span><select></select></label>',
    )
    assert.match(
      renderToStaticMarkup(
        h(list.FilterField, { label: 'Từ ngày', as: 'div' }, h('input', null)),
      ),
      /^<div class="mf-filter">/,
    )
    assert.match(
      renderToStaticMarkup(h(list.FilterBar, { label: 'Lọc đơn' }, 'x')),
      /^<div class="mf-filters" role="group" aria-label="Lọc đơn">/,
    )

    assert.equal(
      renderToStaticMarkup(
        h(list.StatusBadge, { tone: 'success' }, 'Hoàn tất'),
      ),
      '<span class="mf-badge mf-badge--success">Hoàn tất</span>',
    )

    const pager = renderToStaticMarkup(
      h(list.Pagination, {
        total: 57,
        page: 1,
        loading: false,
        onPage: () => {},
      }),
    )
    assert.match(
      pager,
      /^<footer class="mf-pagination"><span>21–40 trên 57<\/span>/,
    )
    assert.doesNotMatch(pager, /disabled/)
    const last = renderToStaticMarkup(
      h(list.Pagination, {
        total: 57,
        page: 2,
        loading: false,
        onPage: () => {},
      }),
    )
    assert.match(last, /41–57 trên 57/)

    // ?page= past the last page: the range is clamped to the last page.
    assert.match(
      renderToStaticMarkup(
        h(list.Pagination, {
          total: 15,
          page: 3,
          loading: false,
          onPage: () => {},
        }),
      ),
      /1–15 trên 15/,
    )
    assert.match(last, /aria-label="Trang sau" disabled=""/)
    assert.match(
      renderToStaticMarkup(
        h(list.Pagination, {
          total: 0,
          page: 0,
          loading: true,
          onPage: () => {},
        }),
      ),
      /Đang tải…/,
    )

    // Màn kho chưa đổi kiểu vẫn giữ class cũ để CSS riêng của kho còn áp dụng.
    assert.match(
      renderToStaticMarkup(
        h(inventory.Pagination, {
          total: 0,
          page: 0,
          loading: false,
          onPage: () => {},
        }),
      ),
      /^<footer class="mf-pagination stock-pagination"><span>Không có kết quả<\/span>/,
    )
  } finally {
    await server.close()
  }
})
