import ProductFacetFilters from '../components/ProductFacetFilters'
import ProductRowActions from '../components/ProductRowActions'
import { categoryOptions, type Category } from '../api/searchProducts'
import { searchProducts } from '../api/searchProducts'
/**
 * File: modules/catalog/pages/PartsSearchPage.tsx
 * Loại: THÀNH PHẦN MÀN HÌNH — nội dung được các trang dùng lại, không có route riêng.
 * Công dụng: Tìm phụ tùng cho BM/Staff; lọc loại xe, nhóm, dòng xe, thương hiệu và hàng còn tồn; mở chi tiết; hiện nút tạo nếu được phép.
 */
import { canEditCatalog } from '../../../shared/utils/roles'
import { useAuth } from '../../../shared/hooks/useAuth'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { damagedVariantBaseSku } from '../../../shared/utils/damagedVariant'
import axiosClient from '../../../shared/api/axiosClient'
import HeaderSearch from '../../../shared/ui/HeaderSearch'
import {
  ListPage,
  ListCard,
  FilterBar,
  FilterField,
  Pagination,
} from '../../../shared/ui/list'
import Icon from '../../../shared/ui/Icon'
import type { DashboardProduct } from '../../dashboard/types/dashboardTypes'
import './parts-search.css'
type Model = { id: number; manufacturer: string; modelName: string }
/** PartsSearchPage: Tìm phụ tùng cho BM/Staff; lọc loại xe, nhóm, dòng xe, thương hiệu và hàng còn tồn; mở chi tiết; hiện nút tạo nếu được phép. */
export default function PartsSearchPage() {
  const { user } = useAuth()
  const canCreate = canEditCatalog(user)
  const base =
    user?.role === 'STAFF' ? '/staff/products' : '/branch-manager/products'
  const [vehicleText, setVehicleText] = useState('')
  const [modelText, setModelText] = useState('')
  const [categoryText, setCategoryText] = useState('')
  const [searchParams] = useSearchParams()
  // BH7: link "Hàng lỗi của <SKU gốc>" mở danh mục với ?q=<SKU gốc>.
  const [q, setQ] = useState(() => searchParams.get('q') ?? '')
  const [filters, setFilters] = useState({
    vehicleType: '',
    categoryId: '',
    vehicleModelId: '',
    brand: '',
    status: 'ACTIVE',
  })
  const [expanded, setExpanded] = useState(true)
  const [page, setPage] = useState(0)
  const [data, setData] = useState<{
    items: DashboardProduct[]
    totalItems: number
    filterPending?: boolean
  }>({ items: [], totalItems: 0 })
  const [categories, setCategories] = useState<Category[]>([])
  const [models, setModels] = useState<Model[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filterError, setFilterError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    Promise.all([
      axiosClient.get<Category[]>('/part-categories'),
      axiosClient.get<Model[]>('/vehicle-models'),
    ])
      .then(([a, b]) => {
        if (active) {
          setCategories(categoryOptions(a.data))
          setModels(b.data)
        }
      })
      .catch(() => {
        if (active)
          setFilterError(
            'Không tải được danh mục bộ lọc. Vui lòng tải lại trang.',
          )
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
  function search(value: string) {
    setQ(value)
    setPage(0)
  }
  return (
    <>
      <HeaderSearch
        placeholder="Tìm phụ tùng theo SKU, tên, mã OEM…"
        loading={loading}
        items={data.items.map((item) => ({
          id: item.id,
          label: item.partName,
          meta: item.sku,
          select: () => search(item.sku),
        }))}
        onClear={() => search('')}
      />
      <ListPage>
        <ListCard
          title="Tìm phụ tùng"
          actions={
            canCreate && (
              <Link className="mf-btn mf-btn--primary" to={`${base}/new`}>
                + Thêm phụ tùng
              </Link>
            )
          }
        >
          <FilterBar>
            <FilterField label="Tìm phụ tùng" grow>
              <input
                type="search"
                aria-label="Tìm phụ tùng"
                placeholder="Tìm theo tên, SKU hoặc mã OEM"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
            </FilterField>
            <button
              className="mf-btn mf-btn--secondary"
              aria-expanded={expanded}
              aria-controls="bm-product-filters"
              onClick={() => setExpanded((value) => !value)}
            >
              <Icon name="sliders" />
              {expanded ? 'Thu gọn bộ lọc' : 'Mở bộ lọc'}
            </button>
            <span className="bm-product-count" aria-live="polite">
              {loading
                ? 'Đang tìm…'
                : error
                  ? 'Chưa tải được số lượng'
                  : data.filterPending
                    ? 'Chọn một gợi ý trong danh sách để lọc'
                    : `Tìm thấy ${data.totalItems.toLocaleString('vi-VN')} phụ tùng`}
            </span>
          </FilterBar>
          {expanded && (
            <FilterBar id="bm-product-filters">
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
            </FilterBar>
          )}
          {filterError && (
            <p className="bm-products-message" role="alert">
              {filterError}
            </p>
          )}
          {error ? (
            <p className="bm-products-message" role="alert">
              {error}{' '}
              <button onClick={() => setRevision((x) => x + 1)}>Thử lại</button>
            </p>
          ) : loading ? (
            <p className="bm-products-message" role="status">
              Đang tải phụ tùng…
            </p>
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
                      <th>Vị trí (khu – kệ)</th>
                      {canCreate && <th>Thao tác</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <Link to={`${base}/${item.id}`}>{item.partName}</Link>
                          <small>{item.sku}</small>
                          {damagedVariantBaseSku(item) && (
                            <small className="product-variant-label">
                              Hàng lỗi của{' '}
                              <Link to={`${base}?q=${encodeURIComponent(damagedVariantBaseSku(item)!)}`}>
                                {damagedVariantBaseSku(item)}
                              </Link>
                            </small>
                          )}
                        </td>
                        <td>{item.categoryName || '—'}</td>
                        <td>{item.brand || '—'}</td>
                        <td className="mf-num">
                          {item.retailPrice == null
                            ? '—'
                            : item.retailPrice.toLocaleString('vi-VN') + ' ₫'}
                        </td>

                        <td>
                          {[item.storageArea, item.binLocation]
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </td>
                        {canCreate && (
                          <td>
                            <ProductRowActions
                              id={item.id}
                              name={item.partName}
                              status={item.status}
                              editHref={`${base}/${item.id}/edit`}
                              onChanged={() =>
                                setRevision((value) => value + 1)
                              }
                            />
                          </td>
                        )}
                      </tr>
                    ))}
                    {!data.items.length && (
                      <tr>
                        <td colSpan={canCreate ? 6 : 5} className="mf-table-empty">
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
    </>
  )
}
