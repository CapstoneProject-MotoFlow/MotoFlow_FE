import PageBackLink from '../../../shared/ui/PageBackLink'
import { AvailabilityButton } from '../../inventory/StockDetails'
/**
 * File: modules/catalog/pages/ProductDetailPage.tsx
 * Loại: MÀN HÌNH — Chi tiết phụ tùng.
 * Đường dẫn: /owner/products/:id, /branch-manager/products/:id, /staff/products/:id.
 * Công dụng: Thông tin phụ tùng, hình ảnh, giá, tương thích xe, tồn; Owner xem nhiều kho; sửa và xác nhận ngừng/mở kinh doanh theo quyền. StockBreakdown là component con giải thích các loại tồn không khả dụng.
 */
import { mapConcurrent } from '../../../shared/utils/mapConcurrent'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../../../shared/hooks/useAuth'
import { canEditCatalog } from '../../../shared/utils/roles'
import axiosClient from '../../../shared/api/axiosClient'
import { apiMessage } from '../../suppliers/supplierService'
import ImageViewer from '../../../shared/ui/ImageViewer'
import { StockSettingsDialog } from '../../inventory/SettingsDialogs'
import type { Page, StockRow } from '../../inventory/types'
import { damagedVariantBaseSku } from '../../../shared/utils/damagedVariant'
import './product-detail.css'
type Stock = {
  lowStockThreshold: number | null
  availableQty: number
  awaitingInspectionQty: number
  wrongItemQty: number
  damagedQty: number
  awaitingSupplierReturnQty: number
  inTransitQty: number
  storageArea: string | null
  binLocation: string | null
}
type Product = {
  id: number
  sku: string
  partName: string
  categoryName: string
  brand: string
  countryOfOrigin: string | null
  baseUnit: string
  specifications: string | null
  status: string
  oemCodes: string[]
  imageUrls: string[]
  vehicleModels: {
    id: number
    manufacturer: string
    modelName: string
    yearFrom: number | null
    yearTo: number | null
  }[]
  retailPrice: number | null
  stock: Stock | null
}
type Store = { id: number; storeName: string; central: boolean }
const stockStates = [
  ['awaitingInspectionQty', 'Chờ kiểm nhận'],
  ['wrongItemQty', 'Giao sai'],
  ['damagedQty', 'Hư hỏng'],
  ['awaitingSupplierReturnQty', 'Chờ trả nhà cung cấp'],
  ['inTransitQty', 'Đang chuyển'],
] as const

/** StockBreakdown: Hiển thị chi tiết số lượng tồn không khả dụng theo từng trạng thái kho. */
function StockBreakdown({ stock, unit }: { stock: Stock; unit: string }) {
  return (
    <details className="product-stock-breakdown">
      <summary>Chi tiết chưa bán được</summary>
      <dl>
        {stockStates.map(([key, label]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>
              {stock[key].toLocaleString('vi-VN')} {unit}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
/** ProductDetailPage: Thông tin phụ tùng, hình ảnh, giá, tương thích xe, tồn; Owner xem nhiều kho; sửa và xác nhận ngừng/mở kinh doanh theo quyền. StockBreakdown là component con giải thích các loại tồn không khả dụng. */
export default function ProductDetailPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const owner = user?.role === 'OWNER'
  const base = owner
    ? '/owner/products'
    : user?.role === 'BRANCH_MANAGER'
      ? '/branch-manager/products'
      : '/staff/products'
  const [data, setData] = useState<Product | null>(null)
  const [stocks, setStocks] = useState<{ store: Store; stock: Stock | null }[]>(
    [],
  )
  const [stockError, setStockError] = useState('')
  const [error, setError] = useState('')
  const [image, setImage] = useState(0)
  const [viewing, setViewing] = useState(false)
  const [revision, setRevision] = useState(0)
  const [settings, setSettings] = useState<{
    row: StockRow
    mode: 'location' | 'threshold'
    areas: string[]
  }>()
  const [settingsError, setSettingsError] = useState('')
  const navigate = useNavigate()
  const manager = user?.role === 'BRANCH_MANAGER'
  const movementsPath = '/inventory/movements?productId=' + id
  useEffect(() => {
    let active = true
    setData(null)
    setError('')
    setStockError('')
    setStocks([])
    setImage(0)
    axiosClient
      .get<Product>(`/products/${id}`)
      .then((r) => {
        if (active) setData(r.data)
      })
      .catch((e) => {
        if (active) setError(apiMessage(e))
      })
    if (owner)
      axiosClient
        .get<Store[]>('/stores')
        .then(async (r) => {
          const result = await mapConcurrent(
            r.data,
            4,
            async (store) => ({
              store,
              stock: (
                await axiosClient.get<Product>(`/products/${id}`, {
                  params: { storeId: store.id },
                })
              ).data.stock,
            }),
            () => active,
          )
          if (active) setStocks(result)
        })
        .catch((e) => {
          if (active) setStockError(apiMessage(e))
        })
    return () => {
      active = false
    }
  }, [id, owner, revision])
  // Kho của tài khoản (BM) hoặc kho được chọn (Owner): tải đúng một dòng tồn để mở hộp thoại Vị trí / Ngưỡng.
  async function openSettings(mode: 'location' | 'threshold', storeId?: number) {
    setSettingsError('')
    try {
      const [rows, areas] = await Promise.all([
        axiosClient.get<Page<StockRow>>('/inventory/stock', {
          params: { productId: id, storeId, includeZero: true, size: 100 },
        }),
        axiosClient.get<string[]>('/inventory/stock/storage-areas', {
          params: { storeId },
        }),
      ])
      const row = rows.data.items[0]
      if (!row) {
        setSettingsError('Chưa có dữ liệu tồn tại kho này.')
        return
      }
      setSettings({ row, mode, areas: areas.data })
    } catch (e) {
      setSettingsError(apiMessage(e))
    }
  }
  const unavailable = (s: Stock) =>
    s.awaitingInspectionQty +
    s.wrongItemQty +
    s.damagedQty +
    s.awaitingSupplierReturnQty +
    s.inTransitQty
  return (
    <main className="dashboard-content product-detail">
      <PageBackLink to={base} />
      <header>
        <h1>{data?.partName || 'Chi tiết phụ tùng'}</h1>
        {data && canEditCatalog(user) && id && (
          <Link className="mf-btn mf-btn--secondary" to={`${base}/${id}/edit`}>
            Sửa
          </Link>
        )}
        {data && damagedVariantBaseSku(data) && (
          <p className="product-variant-label">
            Hàng lỗi của{' '}
            <Link to={`${base}?q=${encodeURIComponent(damagedVariantBaseSku(data)!)}`}>
              {damagedVariantBaseSku(data)}
            </Link>
          </p>
        )}
      </header>
      {error && <p role="alert">{error}</p>}
      {!data && !error ? (
        <p>Đang tải…</p>
      ) : (
        data && (
        <div className="product-detail-grid">
          <div className="product-detail-left">
            <section className="product-detail-panel product-gallery">
              <h2>Ảnh</h2>
              <div className="product-gallery-body">
                <div className="product-main-image">
                  {data.imageUrls[image] ? (
                    <button
                      type="button"
                      className="product-main-image-open"
                      aria-label="Phóng to ảnh"
                      onClick={() => setViewing(true)}
                    >
                      <img src={data.imageUrls[image]} alt={data.partName} />
                    </button>
                  ) : (
                    <span>Chưa có ảnh</span>
                  )}
                </div>
                <div className="product-thumbnails">
                  {data.imageUrls.map((url, i) => (
                    <button
                      key={url}
                      aria-label={`Xem ảnh ${i + 1}`}
                      aria-pressed={image === i}
                      onClick={() => setImage(i)}
                    >
                      <img src={url} alt={`Ảnh ${i + 1}`} />
                    </button>
                  ))}
                </div>
              </div>
              {viewing && (
                <ImageViewer
                  images={data.imageUrls.map((url, i) => ({
                    src: url,
                    name: `${data.partName} · ảnh ${i + 1}`,
                  }))}
                  start={image}
                  onClose={() => setViewing(false)}
                />
              )}
            </section>
            {!owner && (
              <section className="product-detail-panel branch-product-stock">
                <h2>Tồn tại {user?.storeName || 'chi nhánh của bạn'}</h2>
                {data.stock ? (
                  <div className="branch-product-stock-body">
                    <small>Có thể bán</small>
                    <div className="branch-stock-quantity">
                      <strong>
                        {data.stock.availableQty.toLocaleString('vi-VN')}
                      </strong>{' '}
                      {data.baseUnit}
                      {data.stock.lowStockThreshold != null && (
                        <span
                          className={
                            data.stock.availableQty >=
                            data.stock.lowStockThreshold
                              ? 'enough'
                              : 'low'
                          }
                        >
                          {data.stock.availableQty >=
                          data.stock.lowStockThreshold
                            ? 'Đủ hàng'
                            : 'Dưới ngưỡng'}
                        </span>
                      )}
                    </div>
                    <dl>
                      <div>
                        <dt title="Gồm hàng hỏng, giao sai, chờ kiểm, chờ trả nhà cung cấp">
                          Chưa bán được ⓘ
                        </dt>
                        <dd>{unavailable(data.stock)}</dd>
                      </div>
                      <div>
                        <dt>Vị trí (khu – kệ)</dt>
                        <dd>
                          {[data.stock.storageArea, data.stock.binLocation]
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </dd>
                      </div>
                      <div>
                        <dt>Ngưỡng tối thiểu</dt>
                        <dd>{data.stock.lowStockThreshold ?? 'Chưa đặt'}</dd>
                      </div>
                    </dl>
                    <StockBreakdown stock={data.stock} unit={data.baseUnit} />
                    {manager && (
                      <div className="branch-stock-tools">
                        <button
                          type="button"
                          onClick={() => navigate(movementsPath)}
                        >
                          Lịch sử xuất nhập
                        </button>
                        <button
                          type="button"
                          onClick={() => void openSettings('location')}
                        >
                          Đổi vị trí
                        </button>
                        <button
                          type="button"
                          onClick={() => void openSettings('threshold')}
                        >
                          Đặt ngưỡng
                        </button>
                      </div>
                    )}
                    {manager && settingsError && (
                      <p role="alert">{settingsError}</p>
                    )}
                  </div>
                ) : (
                  <p className="product-section-body">
                    Chưa có dữ liệu tồn tại cửa hàng của tài khoản.
                  </p>
                )}
              </section>
            )}
          </div>
          <div className="product-detail-sections">
            <section className="product-detail-panel">
              <div className="product-info-heading">
                <div>
                  <span
                    className={
                      'product-state ' +
                      (data.status === 'ACTIVE' ? 'active' : '')
                    }
                  >
                    {data.status === 'ACTIVE'
                      ? 'Đang kinh doanh'
                      : 'Ngừng kinh doanh'}
                  </span>
                  <h2>Thông tin phụ tùng</h2>
                </div>
              </div>
              <dl className="product-info-grid">
                {[
                  ['SKU', data.sku],
                  ['Tên phụ tùng', data.partName],
                  ['Nhóm phụ tùng', data.categoryName],
                  ['Nhà sản xuất', data.brand],
                  ['Xuất xứ', data.countryOfOrigin],
                  ['Đơn vị tính', data.baseUnit],
                  ['Mã OEM', data.oemCodes.join(' · ')],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value || '—'}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section className="product-detail-panel">
              <h2>Giá bán</h2>
              <dl className="product-info-grid">
                <div>
                  <dt>Giá bán lẻ (toàn chuỗi)</dt>
                  <dd>
                    {data.retailPrice == null
                      ? 'Chưa có giá'
                      : data.retailPrice.toLocaleString('vi-VN') + ' ₫'}
                  </dd>
                </div>
              </dl>
            </section>
            <section className="product-detail-panel">
              <h2>Thông số kỹ thuật</h2>
              <p className="product-section-body">
                {data.specifications || 'Chưa có thông số kỹ thuật.'}
              </p>
            </section>
            <section className="product-detail-panel">
              <h2>Dòng xe tương thích</h2>
              <div className="product-models">
                {data.vehicleModels.map((m) => (
                  <div key={m.id}>
                    {m.manufacturer} {m.modelName}
                    <small>
                      {m.yearFrom ? `Từ ${m.yearFrom}` : ''}
                      {m.yearTo ? ` – ${m.yearTo}` : ''}
                    </small>
                  </div>
                ))}
                {!data.vehicleModels.length && (
                  <p>Chưa có dòng xe tương thích.</p>
                )}
              </div>
            </section>
            {owner && (
              <section className="product-detail-panel">
                <div className="product-stock-heading">
                  <h2>Tồn theo kho</h2>
                  <Link className="product-stock-link" to={movementsPath}>
                    Lịch sử xuất nhập
                  </Link>
                  <AvailabilityButton
                    label="Tra tồn có thể bán"
                    row={{
                      productId: data.id,
                      partName: data.partName,
                      sku: data.sku,
                      baseUnit: data.baseUnit,
                    }}
                  />
                  {owner && !stockError && stocks.length > 0 && (
                    <span>
                      Tổng có thể bán toàn chuỗi:{' '}
                      {stocks
                        .reduce(
                          (sum, row) => sum + (row.stock?.availableQty ?? 0),
                          0,
                        )
                        .toLocaleString('vi-VN')}{' '}
                      {data.baseUnit}
                    </span>
                  )}
                </div>
                {stockError ? (
                  <p role="alert">{stockError}</p>
                ) : (
                  <div className="product-stock-table">
                    <table>
                      <thead>
                        <tr>
                          <th>Kho</th>
                          <th>Có thể bán</th>
                          <th title="Gồm hàng hỏng, giao sai, chờ kiểm, chờ trả nhà cung cấp">
                            Chưa bán được ⓘ
                          </th>
                          <th>Vị trí (khu – kệ)</th>
                          {owner && <th>Thao tác</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {(owner
                          ? stocks
                          : [
                              {
                                store: {
                                  id: user?.storeId ?? 0,
                                  storeName:
                                    user?.storeName || 'Cửa hàng của bạn',
                                  central: false,
                                },
                                stock: data.stock,
                              },
                            ]
                        ).map(({ store, stock }) => (
                          <tr key={store.id}>
                            <td>
                              {store.storeName}
                              {store.central && <small>Kho tổng</small>}
                            </td>
                            <td>{stock?.availableQty ?? '—'}</td>
                            <td>
                              {stock ? (
                                <>
                                  {unavailable(stock).toLocaleString('vi-VN')}
                                  <StockBreakdown
                                    stock={stock}
                                    unit={data.baseUnit}
                                  />
                                </>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td>
                              {[stock?.storageArea, stock?.binLocation]
                                .filter(Boolean)
                                .join(' · ') || '—'}
                            </td>
                            {owner && (
                              <td>
                                {stock && (
                                  <div className="mf-row-actions">
                                    <button
                                      type="button"
                                      className="mf-btn mf-btn--sm mf-btn--secondary"
                                      onClick={() =>
                                        void openSettings('location', store.id)
                                      }
                                    >
                                      Vị trí
                                    </button>
                                    <button
                                      type="button"
                                      className="mf-btn mf-btn--sm mf-btn--secondary"
                                      onClick={() =>
                                        void openSettings('threshold', store.id)
                                      }
                                    >
                                      Ngưỡng
                                    </button>
                                  </div>
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {owner && !stocks.length && <p>Đang tải tồn theo kho…</p>}
                    {owner && settingsError && (
                      <p role="alert">{settingsError}</p>
                    )}
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
        )
      )}
      {settings && (
        <StockSettingsDialog
          row={settings.row}
          mode={settings.mode}
          areas={settings.areas}
          onClose={() => setSettings(undefined)}
          onSaved={() => {
            setSettings(undefined)
            setRevision((value) => value + 1)
          }}
        />
      )}
    </main>
  )
}
