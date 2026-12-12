import ProductFacetFilters from '../../catalog/components/ProductFacetFilters'
import {
  categoryOptions,
  type Category,
} from '../../catalog/api/searchProducts'
import ProductRowActions from '../../catalog/components/ProductRowActions'
import { searchProducts } from '../../catalog/api/searchProducts'
/**
 * File: modules/owner/pages/OwnerWorkspacePage.tsx
 * Loại: MÀN HÌNH — Tìm kiếm phụ tùng của Owner.
 * Đường dẫn: /owner/products.
 * Công dụng: Tìm phụ tùng toàn danh mục cho Owner; bộ lọc cửa hàng để xem tồn; mở tạo/chi tiết phụ tùng.
 */
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import axiosClient from '../../../shared/api/axiosClient'
import {
  ListPage,
  ListCard,
  FilterBar,
  FilterField,
  StatusBadge,
  Pagination,
} from '../../../shared/ui/list'
import {
  activeStatusTones,
  statusTone,
} from '../../../shared/labels/statusTones'

import type { DashboardProduct } from '../../dashboard/types/dashboardTypes'
import '../owner.css'
import './products.css'

type Model = { id: number; manufacturer: string; modelName: string }
/** OwnerWorkspacePage: Tìm phụ tùng toàn danh mục cho Owner; bộ lọc cửa hàng để xem tồn; mở tạo/chi tiết phụ tùng. */
export default function OwnerWorkspacePage({
  inventory = false,
}: {
  inventory?: boolean
}) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [vehicleText, setVehicleText] = useState('')
  const [modelText, setModelText] = useState('')
  const [categoryText, setCategoryText] = useState('')
  const [q, setQ] = useState(params.get('sku') || '')
  const [filters, setFilters] = useState({
    storeId: inventory ? params.get('storeId') || '' : '',
    vehicleType: '',
    categoryId: '',
    vehicleModelId: '',
    brand: '',
    status: 'ACTIVE',
    inStockOnly: inventory && params.get('inStockOnly') === 'true',
  })
  const [page, setPage] = useState(0)
  const [data, setData] = useState<{
    items: DashboardProduct[]
    totalItems: number
    filterPending?: boolean
  }>({ items: [], totalItems: 0 })
  const [categories, setCategories] = useState<Category[]>([])
  const [stores, setStores] = useState<{ id: number; storeName: string }[]>([])
  const [models, setModels] = useState<Model[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([
      axiosClient.get<Category[]>('/part-categories'),
      axiosClient.get<Model[]>('/vehicle-models'),
      axiosClient.get<{ id: number; storeName: string }[]>('/stores'),
    ])
      .then(([a, b, c]) => {
        if (active) {
          setCategories(categoryOptions(a.data))
          setModels(b.data)
          setStores(c.data)
        }
      })
      .catch(() => {
        if (active)
          setError('Không tải được bộ lọc danh mục. Vui lòng tải lại trang.')
      })
    return () => {
      active = false
    }
  }, [])
  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setLoading(true)
      setError('')
      searchProducts(
        {
          ...Object.fromEntries(
            Object.entries(filters).filter(([, value]) => value !== ''),
          ),
          q,
          page,
          size: 20,
        },
        categoryText,
        categories,
        controller.signal,
        vehicleText,
        modelText,
        models,
      )
        .then((result) => {
          if (active) setData(result)
        })
        .catch(() => {
          if (active) setError('Không tải được phụ tùng. Vui lòng thử lại.')
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    }, 250)
    return () => {
      active = false
      controller.abort()
      clearTimeout(timer)
    }
  }, [
    q,
    filters,
    page,
    revision,
    categoryText,
    categories,
    vehicleText,
    modelText,
    models,
  ])
  function filter(key: string, value: string | boolean) {
    setFilters((old) => ({ ...old, [key]: value }))
    setPage(0)
  }
  return (
    <ListPage>
      <ListCard
        title={inventory ? 'Tra cứu tồn kho' : 'Tìm phụ tùng'}
        actions={
          !inventory && (
            <button
              className="mf-btn mf-btn--primary"
              onClick={() => {
                navigate('/owner/products/new')
              }}
            >
              ＋ Thêm phụ tùng
            </button>
          )
        }
      >
        <FilterBar>
          <FilterField label="Tìm phụ tùng" grow>
            <input
              aria-label="Tìm phụ tùng"
              placeholder="Tìm theo tên, SKU hoặc mã OEM"
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setPage(0)
              }}
            />
          </FilterField>
          {inventory && (
            <FilterField label="Cửa hàng">
              <select
                aria-label="Cửa hàng"
                value={filters.storeId}
                onChange={(e) => {
                  filter('storeId', e.target.value)
                  if (!e.target.value) filter('inStockOnly', false)
                }}
              >
                <option value="">Chọn cửa hàng</option>
                {stores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.storeName}
                  </option>
                ))}
              </select>
            </FilterField>
          )}
          <ProductFacetFilters
            categories={categories}
            models={models}
            vehicle={vehicleText}
            category={categoryText}
            model={modelText}
            onVehicle={(value) => {
              setVehicleText(value)
              setCategoryText('')
              setPage(0)
            }}
            onCategory={(value) => {
              setCategoryText(value)
              setPage(0)
            }}
            onModel={(value) => {
              setModelText(value)
              setPage(0)
            }}
          />
          <FilterField label="Nhà sản xuất">
            <input
              aria-label="Nhà sản xuất"
              placeholder="Nhà sản xuất"
              value={filters.brand}
              onChange={(e) => filter('brand', e.target.value)}
            />
          </FilterField>
          <FilterField label="Trạng thái">
            <select
              aria-label="Trạng thái"
              value={filters.status}
              onChange={(e) => filter('status', e.target.value)}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="ACTIVE">Đang kinh doanh</option>
              <option value="DISCONTINUED">Ngừng kinh doanh</option>
            </select>
          </FilterField>
          {inventory && (
            <label className="mf-filter-check">
              <input
                type="checkbox"
                disabled={!filters.storeId}
                checked={filters.inStockOnly}
                onChange={(e) => filter('inStockOnly', e.target.checked)}
              />{' '}
              Chỉ hiện hàng còn bán được
            </label>
          )}
        </FilterBar>
        <p className="parts-count" aria-live="polite">
          {loading
            ? 'Đang tìm…'
            : data.filterPending
              ? 'Chọn một gợi ý trong danh sách để lọc'
              : `Tìm thấy ${data.totalItems} phụ tùng`}
        </p>
        {error ? (
          <div className="empty-state" role="alert">
            {error}{' '}
            <button onClick={() => setRevision((x) => x + 1)}>Thử lại</button>
          </div>
        ) : loading ? (
          <p className="empty-state">Đang tải phụ tùng…</p>
        ) : (
          <>
            <div className="mf-table-scroll">
              <table className="mf-table">
                <thead>
                  <tr>
                    <th>Phụ tùng</th>
                    <th>Nhóm</th>
                    <th>Nhà sản xuất</th>
                    <th className="mf-num">Giá lẻ chuẩn</th>
                    {inventory && <th className="mf-num">Có thể bán</th>}
                    <th>Trạng thái</th>
                    {!inventory && <th>Thao tác</th>}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <Link to={`/owner/products/${item.id}`}>
                          {item.partName}
                        </Link>
                        <small>{item.sku}</small>
                      </td>
                      <td>{item.categoryName}</td>
                      <td>{item.brand}</td>
                      <td className="mf-num">
                        {item.retailPrice == null
                          ? '—'
                          : item.retailPrice.toLocaleString('vi-VN') + ' ₫'}
                      </td>
                      {inventory && (
                        <td className="mf-num">
                          {item.availableQty == null
                            ? '—'
                            : `${item.availableQty.toLocaleString('vi-VN')} ${item.baseUnit}`}
                        </td>
                      )}
                      <td>
                        <StatusBadge
                          tone={statusTone(activeStatusTones, item.status)}
                        >
                          {item.status === 'ACTIVE'
                            ? 'Đang kinh doanh'
                            : 'Ngừng kinh doanh'}
                        </StatusBadge>
                      </td>
                      {!inventory && (
                        <td>
                          <ProductRowActions
                            id={item.id}
                            editHref={`/owner/products/${item.id}/edit`}
                            name={item.partName}
                            status={item.status}
                            onChanged={() => setRevision((value) => value + 1)}
                          />
                        </td>
                      )}
                    </tr>
                  ))}
                  {!data.items.length && (
                    <tr>
                      <td colSpan={6} className="mf-table-empty">
                        {data.filterPending
                          ? 'Chọn một gợi ý trong danh sách để lọc'
                          : 'Không tìm thấy phụ tùng phù hợp.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              total={data.totalItems}
              page={page}
              size={20}
              loading={loading}
              onPage={setPage}
            />
          </>
        )}
      </ListCard>
    </ListPage>
  )
}
