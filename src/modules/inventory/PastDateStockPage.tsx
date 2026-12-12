import { useState } from 'react'
import SearchableFilter from '../../shared/ui/SearchableFilter'
import { useInventoryData, useInventoryScope } from './api'
import { InventoryNotice } from './components'
import {
  FilterBar,
  FilterField,
  ListCard,
  ListPage,
  Pagination,
} from '../../shared/ui/list'
import { today } from './presentation'
import type { Page } from './types'
import { categoryOptions, type Category } from '../catalog/api/searchProducts'
import './inventory.css'
import '../transfers/transfers.css'
type History = {
  date: string
  storeId: number
  storeName: string
  basedOnPeriod: string | null
  page: Page<{
    productId: number
    sku: string
    partName: string
    baseUnit: string
    closingQty: number
  }>
}
function yesterday() {
  const day = new Date(today() + 'T00:00:00Z')
  day.setUTCDate(day.getUTCDate() - 1)
  return day.toISOString().slice(0, 10)
}
export default function PastDateStockPage() {
  const [productSearch, setProductSearch] = useState<string | null>(null)
  const categories = useInventoryData<Category[]>('/part-categories')
  const scope = useInventoryScope()
  const defaultStore =
    scope.stores.find((store) => store.central && store.status === 'ACTIVE') ??
    scope.stores.find((store) => store.status === 'ACTIVE') ??
    scope.stores[0]
  const warehouse =
    scope.stores.find((store) => String(store.id) === scope.storeId) ??
    defaultStore
  const storeId = warehouse ? String(warehouse.id) : ''
  const warehouseName = scope.owner ? warehouse?.storeName : scope.warehouse
  const date = scope.params.get('date') ?? yesterday()
  const page = Math.max(0, Number(scope.params.get('page')) || 0)
  const q = scope.params.get('q') ?? ''
  const includeZero = scope.params.get('includeZero') === 'true'
  const categoryId = scope.params.get('categoryId') ?? ''
  const valid =
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    date < today() &&
    (!scope.owner || !!storeId)
  const filters = { date, storeId, categoryId }
  const r = useInventoryData<History>(
    '/inventory/past-date-stock',
    { ...filters, q, page, size: 20, includeZero },
    0,
    valid,
  )
  const typed = productSearch?.trim() ?? ''
  const suggestions = useInventoryData<History>(
    '/inventory/past-date-stock',
    { ...filters, q: typed, page: 0, size: 10 },
    0,
    valid && productSearch !== null,
  )
  const products = new Map<string, string>()
  if (typed) products.set(typed, 'Tìm “' + typed + '”')
  else products.set('', 'Mọi phụ tùng')
  if (productSearch === null && q) products.set(q, q)
  for (const part of suggestions.data?.page.items ?? []) {
    if (!products.has(part.sku))
      products.set(part.sku, part.sku + ' · ' + part.partName)
  }
  return (
    <ListPage>
      <ListCard
        title={
          <>
            Tồn cuối ngày {date.split('-').reverse().join('/')}
            {warehouseName && ' · ' + warehouseName}
          </>
        }
      >
        <FilterBar>
          {scope.owner && (
            <FilterField as="div" label="Kho">
              <SearchableFilter
                label="Kho"
                value={storeId}
                disabled={!scope.stores.length}
                options={scope.stores.map((store) => ({
                  value: String(store.id),
                  label: store.storeName,
                }))}
                onChange={(value) => scope.filter({ storeId: value })}
              />
            </FilterField>
          )}
          <FilterField as="div" label="Nhóm phụ tùng">
            <SearchableFilter
              label="Nhóm phụ tùng"
              value={categoryId}
              options={[
                { value: '', label: 'Tất cả' },
                ...categoryOptions(categories.data ?? []).map((category) => ({
                  value: String(category.id),
                  label: category.label ?? category.categoryName,
                })),
              ]}
              onChange={(value) => scope.filter({ categoryId: value })}
            />
          </FilterField>
          <FilterField label="Ngày tra cứu">
            <input
              type="date"
              required
              max={yesterday()}
              value={date}
              onChange={(e) => scope.filter({ date: e.target.value })}
            />
          </FilterField>
          <label className="mf-filter-check">
            <input
              type="checkbox"
              checked={includeZero}
              onChange={(e) => scope.filter({ includeZero: e.target.checked })}
            />
            Hiện cả mã tồn bằng 0
          </label>
          <FilterField as="div" label="Tìm phụ tùng">
            <SearchableFilter
              label="Tìm phụ tùng"
              searchPlaceholder="SKU hoặc tên…"
              value={q}
              options={Array.from(products, ([value, label]) => ({
                value,
                label,
              }))}
              disabled={!valid}
              loading={suggestions.loading}
              onSearch={setProductSearch}
              onChange={(value) => scope.filter({ q: value })}
            />
          </FilterField>
        </FilterBar>
        {!valid && (
          <p className="mf-list-note">
            Chọn kho và một ngày trong quá khứ để tra cứu.
          </p>
        )}
        <InventoryNotice
          loading={r.loading}
          error={
            r.error ||
            scope.storesError ||
            categories.error ||
            suggestions.error
          }
        />
        {r.data && (
          <>
            <p className="mf-list-note">
              {r.data.storeName} · Cuối ngày{' '}
              {r.data.date.split('-').reverse().join('/')} ·{' '}
              {r.data.basedOnPeriod
                ? 'Dựa trên kỳ ' + r.data.basedOnPeriod
                : 'Tính từ lịch sử biến động'}
            </p>
            <div className="mf-table-scroll">
              <table className="mf-table mf-table--fit">
                <thead>
                  <tr>
                    <th>Phụ tùng</th>
                    <th className="mf-num">Tồn cuối ngày</th>
                  </tr>
                </thead>
                <tbody>
                  {r.data.page.items.map((l) => (
                    <PastStockLine key={l.productId} line={l} />
                  ))}
                  {!r.data.page.items.length && (
                    <tr>
                      <td colSpan={2} className="mf-table-empty">
                        Không có dữ liệu phù hợp.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              total={r.data.page.totalItems}
              page={page}
              loading={r.loading}
              onPage={(n) =>
                scope.setParams((p) => {
                  const next = new URLSearchParams(p)
                  next.set('page', String(n))
                  return next
                })
              }
            />
          </>
        )}
      </ListCard>
    </ListPage>
  )
}
function PastStockLine({ line }: { line: History['page']['items'][number] }) {
  return (
    <tr>
      <td>
        {line.partName}
        <small>{line.sku}</small>
      </td>
      <td className="mf-num">
        {line.closingQty} {line.baseUnit}
      </td>
    </tr>
  )
}
