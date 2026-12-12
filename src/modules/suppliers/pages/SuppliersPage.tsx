/**
 * File: modules/suppliers/pages/SuppliersPage.tsx
 * Loại: MÀN HÌNH — Danh sách nhà cung cấp.
 * Đường dẫn: /owner/suppliers.
 * Công dụng: Danh sách/tìm/lọc nhà cung cấp; mở form và thao tác đổi trạng thái.
 */
import '../supplier-redesign.css'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import SupplierForm from '../components/SupplierForm'
import {
  FilterBar,
  FilterField,
  ListCard,
  ListPage,
  Pagination,
  StatusBadge,
} from '../../../shared/ui/list'
import { statusTone, supplierStatusTones } from '../../../shared/labels/statusTones'
import type { Supplier } from '../types'
import { supplierService, apiMessage } from '../supplierService'
import '../suppliers.css'
/** SuppliersPage: Danh sách/tìm/lọc nhà cung cấp; mở form và thao tác đổi trạng thái. */
export default function SuppliersPage() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('ACTIVE')
  const [page, setPage] = useState(0)
  const [revision, setRevision] = useState(0)
  const [hiddenCount, setHiddenCount] = useState<number | null>(null)
  useEffect(() => {
    let active = true
    setHiddenCount(null)
    if (status !== 'ACTIVE') return
    const timer = setTimeout(() => {
      supplierService
        .list({ q: query, status: 'INACTIVE', page: 0 })
        .then((result) => {
          if (active) setHiddenCount(result.totalItems)
        })
        .catch(() => {
          if (active) setHiddenCount(null)
        })
    }, 250)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [status, query, revision])
  const [data, setData] = useState<{ items: Supplier[]; totalItems: number }>({
    items: [],
    totalItems: 0,
  })
  const [editing, setEditing] = useState<Supplier | null | undefined>()
  const [loading, setLoading] = useState(true)

  const [error, setError] = useState('')
  const close = useCallback(() => setEditing(undefined), [])
  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      setLoading(true)
      setError('')
      supplierService
        .list({ q: query, status, page })
        .then((value) => {
          if (active) setData(value)
        })
        .catch((error) => {
          if (active) setError(apiMessage(error))
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    }, 250)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [query, status, page, revision])
  return (
    <ListPage className="suppliers-page supplier-redesign">
      <ListCard
        title="Nhà cung cấp"
        actions={
          <button
            className="mf-btn mf-btn--primary"
            onClick={() => setEditing(null)}
          >
            ＋ Thêm nhà cung cấp
          </button>
        }
      >
        <FilterBar>
          <FilterField label="Tìm nhà cung cấp" grow>
            <input
              aria-label="Tìm nhà cung cấp"
              placeholder="Tìm theo tên hoặc số điện thoại"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(0)
              }}
            />
          </FilterField>
          <FilterField label="Trạng thái">
            <select
              aria-label="Trạng thái"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value)
                setPage(0)
              }}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="ACTIVE">Đang giao dịch</option>
              <option value="INACTIVE">Ngừng giao dịch</option>
            </select>
          </FilterField>
          {status === 'ACTIVE' && hiddenCount !== null && hiddenCount > 0 && (
            <span className="supplier-hidden-notice">
              {hiddenCount} nhà cung cấp ngừng giao dịch đang ẩn ·{' '}
              <button
                type="button"
                onClick={() => {
                  setStatus('')
                  setPage(0)
                }}
              >
                Hiện cả nhà cung cấp ngừng giao dịch
              </button>
            </span>
          )}
        </FilterBar>
        {error && (
          <p role="alert">
            {error}
            <button onClick={() => setRevision((x) => x + 1)}>Thử lại</button>
          </p>
        )}
        {loading ? (
          <p className="suppliers-empty">Đang tải…</p>
        ) : (
          <div className="mf-table-scroll">
            <table
              className={
                'mf-table supplier-list-table ' +
                (status === 'ACTIVE' ? 'active-only' : 'with-status')
              }
            >
              <thead>
                <tr>
                  <th>Nhà cung cấp</th>
                  <th>Người liên hệ</th>
                  <th>Điện thoại</th>
                  {status !== 'ACTIVE' && <th>Trạng thái</th>}
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <Link
                        className="supplier-name-link"
                        to={`/owner/suppliers/${s.id}`}
                      >
                        {s.supplierName}
                      </Link>
                    </td>
                    <td>{s.contactName || '—'}</td>
                    <td>{s.phone || '—'}</td>
                    {status !== 'ACTIVE' && (
                      <td>
                        <StatusBadge
                          tone={statusTone(supplierStatusTones, s.status)}
                        >
                          {s.status === 'ACTIVE'
                            ? 'Đang giao dịch'
                            : 'Ngừng giao dịch'}
                        </StatusBadge>
                      </td>
                    )}
                    <td>
                      <div className="mf-row-actions">
                        <button
                          type="button"
                          className="mf-btn mf-btn--sm mf-btn--secondary"
                          onClick={() => setEditing(s)}
                        >
                          Sửa
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.items.length && !error && (
              <p className="suppliers-empty">
                Không tìm thấy nhà cung cấp phù hợp.
              </p>
            )}
          </div>
        )}
        <Pagination
          total={data.totalItems}
          page={page}
          size={20}
          loading={loading}
          onPage={setPage}
        />
      </ListCard>
      {editing !== undefined && (
        <SupplierForm
          supplier={editing || undefined}
          onClose={close}
          onSaved={() => {
            close()
            setRevision((x) => x + 1)
          }}
        />
      )}
    </ListPage>
  )
}
