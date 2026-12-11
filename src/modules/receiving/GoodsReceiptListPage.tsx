/**
 * File: modules/receiving/GoodsReceiptListPage.tsx
 * Loại: MÀN HÌNH — Danh sách phiếu nhập hàng NCC (UC-107, route /goods-receipt-notes).
 */
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useInventoryData, useInventoryScope } from '../inventory/api'
import { InventoryNotice } from '../inventory/components'
import PageHeader from '../../shared/ui/PageHeader'
import EmptyState from '../../shared/ui/EmptyState'
import SegmentTabs from '../../shared/ui/SegmentTabs'
import { documentCode } from '../../shared/utils/documentCode'
import { formatDateTime } from '../../shared/utils/format'
import { purchaseOrderSearch } from './receivingPresentation'
import './receiving.css'

type ReceiptSummary = {
  id: number
  status: string
  replacement: boolean
  purchaseOrderId: number
  supplierName: string
  storeName: string
  deliveryDocumentNo: string | null
  arrivedAt: string | null
  assigneeName: string | null
  lineCount: number
  excessAwaiting: boolean
  openDiscrepancies: number
}

type PageResult = {
  items: ReceiptSummary[]
  page: number
  size: number
  totalItems: number
}

const PAGE_SIZE = 20

const statusLabels: Record<string, string> = {
  AWAITING_INSPECTION: 'Chờ kiểm nhận',
  AWAITING_CONFIRMATION: 'Chờ xác nhận',
  AWAITING_RECOUNT: 'Chờ kiểm lại',
  CONFIRMED: 'Đã xác nhận',
}

const statusTones: Record<string, string> = {
  AWAITING_INSPECTION: 'mf-badge mf-badge--warning',
  AWAITING_CONFIRMATION: 'mf-badge mf-badge--info',
  AWAITING_RECOUNT: 'mf-badge mf-badge--danger',
  CONFIRMED: 'mf-badge mf-badge--success',
}

const TABS = [
  { value: '', label: 'Tất cả' },
  { value: 'AWAITING_INSPECTION', label: 'Chờ kiểm nhận' },
  { value: 'AWAITING_CONFIRMATION', label: 'Chờ xác nhận' },
  { value: 'AWAITING_RECOUNT', label: 'Chờ kiểm lại' },
  { value: 'CONFIRMED', label: 'Đã xác nhận' },
]

export default function GoodsReceiptListPage() {
  const scope = useInventoryScope()
  const owner = scope.user?.role === 'OWNER'
  const [status, setStatus] = useState('')
  const [storeId, setStoreId] = useState('')
  const [excessOnly, setExcessOnly] = useState(false)
  const [unassignedOnly, setUnassignedOnly] = useState(false)
  const [page, setPage] = useState(0)
  // IT-FE05-64: lọc theo đơn nhập hàng; nhận "DNH-12" hoặc "12", mở sẵn từ ?purchaseOrderId=.
  const [params] = useSearchParams()
  const [purchaseOrderQuery, setPurchaseOrderQuery] = useState(
    () => params.get('purchaseOrderId') ?? '',
  )
  const purchaseOrderId = purchaseOrderSearch(purchaseOrderQuery)
  const purchaseOrderInvalid = !!purchaseOrderId && !/^\d+$/.test(purchaseOrderId)

  const list = useInventoryData<PageResult>(
    '/goods-receipt-notes',
    {
      status: status || undefined,
      storeId: owner && storeId ? storeId : undefined,
      purchaseOrderId:
        purchaseOrderId && !purchaseOrderInvalid ? purchaseOrderId : undefined,
      excessAwaiting: excessOnly ? true : undefined,
      unassigned: unassignedOnly ? true : undefined,
      page,
      size: PAGE_SIZE,
    },
    0,
    true,
    { live: true },
  )

  const items = list.data?.items ?? []
  const totalPages = Math.max(
    1,
    Math.ceil((list.data?.totalItems ?? 0) / PAGE_SIZE),
  )

  return (
    <main className="dashboard-content receiving-page receiving-bm-list">
      <PageHeader
        title="Phiếu nhập hàng nhà cung cấp"
        subtitle="Theo dõi và mở nhanh phiếu kiểm nhận từ đơn nhập hàng"
        actions={
          <Link className="mf-btn mf-btn--secondary" to="/purchase-orders">
            Đơn nhập hàng
          </Link>
        }
      />
      <section className="receiving-panel">
        <SegmentTabs
          className="receiving-views"
          label="Trạng thái phiếu nhập"
          tabs={TABS}
          value={status}
          onChange={(value) => {
            setStatus(value)
            setPage(0)
          }}
        />
        <div className="receiving-filters" style={{ padding: '12px 18px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
          <input
            type="search"
            aria-label="Lọc theo đơn nhập hàng"
            aria-invalid={purchaseOrderInvalid || undefined}
            placeholder="Mã đơn nhập hàng, vd DNH-0011"
            value={purchaseOrderQuery}
            onChange={(event) => {
              setPurchaseOrderQuery(event.target.value)
              setPage(0)
            }}
          />
          {owner && (
            <select
              aria-label="Lọc theo kho"
              value={storeId}
              onChange={(event) => {
                setStoreId(event.target.value)
                setPage(0)
              }}
            >
              <option value="">Mọi kho nhận</option>
              {scope.stores.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.storeName}
                </option>
              ))}
            </select>
          )}
          <label className="receiving-inline">
            <input
              type="checkbox"
              checked={excessOnly}
              onChange={(event) => {
                setExcessOnly(event.target.checked)
                setPage(0)
              }}
            />{' '}
            Có hàng thừa chờ duyệt
          </label>
          <label className="receiving-inline">
            <input
              type="checkbox"
              checked={unassignedOnly}
              onChange={(event) => {
                setUnassignedOnly(event.target.checked)
                setPage(0)
              }}
            />{' '}
            Chưa giao người kiểm
          </label>
        </div>
        <InventoryNotice
          loading={list.loading}
          error={list.error}
          onRetry={list.retry}
        />
        {!list.loading && !list.error && !items.length ? (
          <EmptyState message="Không có phiếu nhập hàng phù hợp bộ lọc." />
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Mã phiếu</th>
                  <th>Đơn nhập</th>
                  <th>Nhà cung cấp</th>
                  {owner && <th>Kho nhận</th>}
                  <th>Chứng từ giao</th>
                  <th>Người kiểm nhận</th>
                  <th className="mf-num">Số dòng</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <tr key={row.id}>
                    <td className="mf-nowrap">
                      <Link to={`/goods-receipt-notes/${row.id}`}>
                        {documentCode('PN', row.id)}
                      </Link>
                      {row.replacement && <small>Giao bù / đổi</small>}
                    </td>
                    <td className="mf-nowrap">
                      <Link to={`/purchase-orders/${row.purchaseOrderId}`}>
                        {documentCode('DNH', row.purchaseOrderId)}
                      </Link>
                    </td>
                    <td>{row.supplierName}</td>
                    {owner && <td>{row.storeName}</td>}
                    <td className="mf-nowrap">
                      {row.deliveryDocumentNo || '—'}
                      {row.arrivedAt && <small>{formatDateTime(row.arrivedAt)}</small>}
                    </td>
                    <td>{row.assigneeName || 'Chưa giao'}</td>
                    <td className="mf-num">{row.lineCount}</td>
                    <td>
                      <span className={statusTones[row.status] ?? 'mf-badge'}>
                        {statusLabels[row.status] ?? row.status}
                      </span>
                      {row.excessAwaiting && <small>Chờ duyệt hàng thừa</small>}
                    </td>
                    <td>
                      <div className="mf-row-actions">
                        <Link
                          className="mf-btn mf-btn--secondary mf-btn--sm"
                          to={`/goods-receipt-notes/${row.id}`}
                        >
                          Xem phiếu
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {list.data && list.data.totalItems > 0 && (
          <div className="receiving-pagination" style={{ padding: '12px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>
              Trang {page + 1} / {totalPages} ({list.data.totalItems} phiếu)
            </span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="mf-btn mf-btn--secondary mf-btn--sm"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Trước
              </button>
              <button
                type="button"
                className="mf-btn mf-btn--secondary mf-btn--sm"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Sau
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  )
}
