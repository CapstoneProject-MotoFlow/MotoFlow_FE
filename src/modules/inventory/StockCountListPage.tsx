import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useInventoryData, useInventoryScope, inventoryError } from './api'
import { InventoryNotice } from './components'
import {
  FilterBar,
  FilterField,
  ListCard,
  ListPage,
  Pagination,
  StatusBadge,
  StoreFilter,
} from '../../shared/ui/list'
import SegmentTabs from '../../shared/ui/SegmentTabs'
import {
  stockCountRequestTones,
  stockCountStatusTones,
  statusTone,
} from '../../shared/labels/statusTones'
import { StockCountFormDialog } from './StockCountFormDialog'
import { countScope, type CountList, type CountRequest } from './countApi'
import { money } from './presentation'
import {
  stockCountStatusLabels as countStateNames,
  stockCountTypeLabels as countTypeNames,
} from '../../shared/labels/status'
import axiosClient from '../../shared/api/axiosClient'
import { date, dateTime } from './presentation'
import './stock-count.css'
import { useCountList } from './useCountList'
import ConfirmDialog from '../../shared/ui/ConfirmDialog'
import { documentCode } from '../../shared/utils/documentCode'
const countTabs = [
  ['OPEN', 'Đang mở'],
  ['COMPLETED', 'Hoàn tất'],
  ['CANCELLED', 'Đã hủy'],
  ['ALL', 'Tất cả'],
] as const

export default function StockCountListPage() {
  const scope = useInventoryScope(),
    staff = scope.user?.role === 'STAFF',
    p = scope.params
  const [dialog, setDialog] = useState(false),
    [requestId, setRequestId] = useState<number | undefined>(() => {
      const value = Number(p.get('requestId'))
      return Number.isSafeInteger(value) && value > 0 ? value : undefined
    }),
    [revision, setRevision] = useState(0),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [cancelId, setCancelId] = useState<number>()
  const lock = useRef(false),
    page = Math.max(0, Number(p.get('page')) || 0),
    requestedStatus = p.get('status'),
    status =
      countTabs.find(([value]) => value === requestedStatus)?.[0] ?? 'OPEN',
    invalid = !!p.get('from') && !!p.get('to') && p.get('from')! > p.get('to')!
  const filters = {
    storeId: scope.storeId,
    countType: p.get('countType') ?? '',
    from: p.get('from') ?? '',
    to: p.get('to') ?? '',
  }
  const r = useCountList(
    {
      ...filters,
      status: status === 'ALL' ? undefined : status,
      page,
      size: 20,
    },
    revision,
    !invalid,
    undefined,
    true,
  )
  const totalQuery = { ...filters, page: 0, size: 1 }
  const all = useInventoryData<CountList>(
    '/stock-counts',
    totalQuery,
    revision,
    !invalid,
    { live: true },
  )
  const completed = useInventoryData<CountList>(
    '/stock-counts',
    { ...totalQuery, status: 'COMPLETED' },
    revision,
    !invalid,
    { live: true },
  )
  const cancelled = useInventoryData<CountList>(
    '/stock-counts',
    { ...totalQuery, status: 'CANCELLED' },
    revision,
    !invalid,
    { live: true },
  )
  const allTotal = all.data?.counts.totalItems
  const completedTotal = completed.data?.counts.totalItems
  const cancelledTotal = cancelled.data?.counts.totalItems
  const tabTotals = {
    OPEN:
      allTotal == null || completedTotal == null || cancelledTotal == null
        ? undefined
        : Math.max(0, allTotal - completedTotal - cancelledTotal),
    COMPLETED: completedTotal,
    CANCELLED: cancelledTotal,
    ALL: allTotal,
  }
  const ownerRequests = useInventoryData<CountRequest[]>(
    '/stock-count-requests',
    { storeId: scope.storeId },
    revision,
    scope.owner,
    { live: true },
  )
  const requests = scope.owner
    ? ownerRequests
    : { data: r.data?.pendingRequests, error: r.error, loading: r.loading }
  async function cancel(id: number) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await axiosClient.post(`/stock-count-requests/${id}/cancel`)
      setCancelId(undefined)
      setRevision((n) => n + 1)
    } catch (e) {
      setError(inventoryError(e))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <ListPage>
      {/* Review C6: trang Kiểm kê có tiêu đề và breadcrumb như các trang khác. */}
      <ListCard
        title={
          staff
            ? 'Việc kiểm kê của tôi'
            : scope.owner
              ? 'Phiếu kiểm kê các kho'
              : 'Phiếu kiểm kê · ' + scope.warehouse
        }
        actions={
          !staff && (
            <button
              type="button"
              className="mf-btn mf-btn--primary"
              onClick={() => {
                setRequestId(undefined)
                setDialog(true)
              }}
            >
              Tạo phiếu kiểm kê
            </button>
          )
        }
      >
        <SegmentTabs
          label="Trạng thái kiểm kê"
          value={status}
          tabs={countTabs.map(([value, label]) => ({
            value,
            label,
            count: tabTotals[value] ?? '—',
          }))}
          onChange={(value) => scope.filter({ status: value })}
        />
        <FilterBar>
          <StoreFilter
            owner={scope.owner}
            stores={scope.stores}
            value={scope.storeId}
            onChange={(storeId) => scope.filter({ storeId })}
          />
          <FilterField label="Loại kiểm kê">
            <select
              value={p.get('countType') ?? ''}
              onChange={(e) => scope.filter({ countType: e.target.value })}
            >
              <option value="">Tất cả</option>
              {Object.entries(countTypeNames).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="Từ ngày">
            <input
              type="date"
              value={p.get('from') ?? ''}
              onChange={(e) => scope.filter({ from: e.target.value })}
            />
          </FilterField>
          <FilterField label="Đến ngày">
            <input
              type="date"
              value={p.get('to') ?? ''}
              onChange={(e) => scope.filter({ to: e.target.value })}
            />
          </FilterField>
        </FilterBar>
        <InventoryNotice
          loading={r.loading}
          error={
            invalid
              ? 'Ngày bắt đầu phải trước ngày kết thúc.'
              : r.error ||
                scope.storesError ||
                all.error ||
                completed.error ||
                cancelled.error
          }
          onRetry={() => {
            r.retry()
            scope.retryStores()
            all.retry()
            completed.retry()
            cancelled.retry()
          }}
        />
        <div className="mf-table-scroll">
          <table className="mf-table">
            <thead>
              <tr>
                <th>Phiếu</th>
                {scope.owner && <th>Kho</th>}
                <th>Phạm vi, ngày</th>
                <th>{staff ? 'Số dòng' : 'Người đếm'}</th>
                {/* Review C1: gộp giá trị chênh lệch thành dòng phụ để bảng vừa khung. */}
                {!staff && <th className="mf-num">Chênh lệch</th>}
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {r.data?.counts.items.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link to={`/stock-counts/${c.id}`}>
                      {documentCode('KK', c.id)}
                    </Link>
                    <small>{countTypeNames[c.countType]}</small>
                  </td>
                  {scope.owner && <td>{c.storeName}</td>}
                  <td>
                    {countScope(c.scopeType, c.scopeNote)}
                    <small>{date(c.countDate)}</small>
                  </td>
                  <td>
                    {staff
                      ? (c.lineCount ?? '—')
                      : c.counterNames?.join(', ') ||
                        (c.status === 'COMPLETED' ? 'Đã hoàn tất' : 'Chưa ghi nhận')}
                  </td>
                  {!staff && (
                    <td className="mf-num">
                      {c.differenceLineCount == null
                        ? '—'
                        : c.differenceLineCount === 0
                          ? 'Khớp'
                          : c.differenceLineCount + ' dòng'}
                      {scope.owner && c.differenceValue != null && (
                        <small>{money.format(c.differenceValue)}</small>
                      )}
                    </td>
                  )}
                  <td>
                    <StatusBadge
                      tone={statusTone(stockCountStatusTones, c.status)}
                    >
                      {countStateNames[c.status]}
                    </StatusBadge>
                  </td>
                  <td>
                    <div className="mf-row-actions">
                      <Link
                        className="mf-btn mf-btn--sm mf-btn--secondary"
                        to={`/stock-counts/${c.id}`}
                      >
                        Xem phiếu
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
              {r.data && !r.data.counts.items.length && (
                <tr>
                  <td
                    colSpan={5 + (scope.owner ? 1 : 0) + (staff ? 0 : 1)}
                    className="mf-table-empty"
                  >
                    Không có phiếu phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {r.data && (
          <Pagination
            total={r.data.counts.totalItems}
            page={page}
            loading={r.loading}
            onPage={(n) =>
              scope.setParams((previous) => {
                const next = new URLSearchParams(previous)
                next.set('page', String(n))
                return next
              })
            }
          />
        )}
      </ListCard>
      {!staff && (
        <ListCard
          title={
            scope.owner
              ? 'Yêu cầu kiểm kê đã gửi'
              : 'Yêu cầu kiểm kê của chủ cửa hàng'
          }
        >
          <InventoryNotice
            loading={requests.loading}
            error={error || requests.error}
          />
          <div className="mf-table-scroll">
            <table className="mf-table">
              <thead>
                <tr>
                  <th>Yêu cầu</th>
                  {scope.owner && <th>Kho</th>}
                  <th>Phạm vi</th>
                  <th>Lý do / Người yêu cầu</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {requests.data?.map((q) => (
                  <tr key={q.id}>
                    <td>
                      {documentCode('YCKK', q.id)}
                      <small>{dateTime(q.requestedAt)}</small>
                    </td>
                    {scope.owner && <td>{q.storeName}</td>}
                    <td>{countScope(q.scopeType, q.scopeNote)}</td>
                    <td>
                      {q.reason}
                      <small>
                        {q.requestedByName} · {dateTime(q.requestedAt)}
                      </small>
                    </td>
                    <td>
                      <StatusBadge
                        tone={statusTone(stockCountRequestTones, q.status)}
                      >
                        {
                          {
                            PENDING: 'Chờ tạo phiếu',
                            DONE: 'Đã tạo phiếu',
                            CANCELLED: 'Đã hủy',
                          }[q.status]
                        }
                      </StatusBadge>
                    </td>
                    <td>
                      {q.status === 'PENDING' && (
                        <div className="mf-row-actions">
                          {scope.owner ? (
                            <button
                              type="button"
                              className="mf-btn mf-btn--sm mf-btn--danger"
                              disabled={busy}
                              onClick={() => setCancelId(q.id)}
                            >
                              Hủy yêu cầu
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="mf-btn mf-btn--sm mf-btn--primary"
                              onClick={() => {
                                setRequestId(q.id)
                                setDialog(true)
                              }}
                            >
                              Tạo phiếu từ yêu cầu
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {requests.data && !requests.data.length && (
                  <tr>
                    <td colSpan={5 + (scope.owner ? 1 : 0)} className="mf-table-empty">
                      Chưa có yêu cầu.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </ListCard>
      )}
      {(dialog || p.get('action') === (scope.owner ? 'request' : 'create')) &&
        !staff && (
          <StockCountFormDialog
            owner={scope.owner}
            storeId={scope.user?.storeId}
            requestId={requestId}
            onSaved={() => setRevision((n) => n + 1)}
            onClose={() => {
              setDialog(false)
              setRequestId(undefined)
              scope.filter({ action: '', requestId: '' })
            }}
          />
        )}
      {cancelId != null && (
        <ConfirmDialog
          title="Hủy yêu cầu kiểm kê"
          message="Bạn muốn hủy yêu cầu này? Thao tác không hoàn tác được và sẽ thông báo cho quản lý kho."
          confirmLabel="Hủy yêu cầu"
          danger
          onCancel={() => setCancelId(undefined)}
          onConfirm={() => cancel(cancelId)}
        />
      )}
    </ListPage>
  )
}
