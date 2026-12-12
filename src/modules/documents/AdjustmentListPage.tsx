import { Link } from 'react-router-dom'
import { useInventoryData, useInventoryScope } from '../inventory/api'
import type { Page } from '../inventory/types'
import Hint from '../../shared/ui/Hint'
import {
  FilterBar,
  FilterField,
  ListCard,
  ListPage,
  Pagination,
  StatusBadge,
} from '../../shared/ui/list'
import SegmentTabs from '../../shared/ui/SegmentTabs'
import {
  adjustmentStatusTones,
  statusTone,
} from '../../shared/labels/statusTones'
import { formatDateTime, formatMoney } from '../../shared/utils/format'
import { Result } from './DocumentUi'
import {
  adjustmentPath,
  adjustmentStatuses,
  adjustmentTypes,
  pageIndex,
} from './model'
import type { AdjustmentSummary } from './types'

export default function AdjustmentListPage() {
  const {
    owner,
    warehouse,
    stores,
    storesError,
    storeId,
    params,
    setParams,
    filter,
  } = useInventoryScope()
  // PM 06/12: phiếu không còn lưu nháp, tab đầu của Owner và BM đều là phiếu chờ duyệt.
  const tabs = [
    ['open', 'Chờ duyệt', 'PENDING'],
    ['approved', 'Đã duyệt', 'APPROVED'],
    ['applied', 'Đã áp dụng', 'APPLIED'],
    ['closed', 'Từ chối / Đã rút', 'REJECTED,WITHDRAWN'],
    ['all', 'Tất cả', ''],
  ]
  const [current, , status] =
    tabs.find(([key]) => key === params.get('tab')) ?? tabs[0]
  const type = params.get('type') ?? ''
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const dateError = !!from && !!to && from > to
  const request = useInventoryData<Page<AdjustmentSummary>>(
    '/adjustment-requests',
    {
      type: Object.hasOwn(adjustmentTypes, type) ? type : '',
      status,
      storeId,
      from,
      to,
      page: pageIndex(params.get('page')),
      size: 20,
    },
    0,
    !dateError,
    { live: true },
  )
  return (
    <ListPage>
      <ListCard
        title={
          owner
            ? 'Yêu cầu điều chỉnh các cửa hàng'
            : 'Yêu cầu điều chỉnh · ' + warehouse
        }
        actions={
          <Link className="mf-btn mf-btn--primary" to="/adjustments/new">
            Báo mất, hỏng hàng
          </Link>
        }
      >
        <Hint>
          Chênh lệch kiểm kê được ghi thẳng vào tồn kho khi Chủ cửa hàng duyệt
          phiếu; xem ở{' '}
          <Link to="/inventory/movements?movementType=COUNT_ADJUSTMENT">
            Lịch sử xuất nhập
          </Link>
          , loại Điều chỉnh kiểm kê.
        </Hint>
        <SegmentTabs
          label="Trạng thái yêu cầu"
          value={current}
          tabs={tabs.map(([value, label]) => ({ value, label }))}
          onChange={(value) => filter({ tab: value })}
        />
        <FilterBar>
          <FilterField label="Loại">
            <select
              value={type}
              onChange={(event) => filter({ type: event.target.value })}
            >
              <option value="">Mọi loại</option>
              {Object.entries(adjustmentTypes).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </FilterField>
          {owner && (
            <FilterField label="Cửa hàng">
              <select
                value={storeId}
                onChange={(event) => filter({ storeId: event.target.value })}
              >
                <option value="">Mọi cửa hàng</option>
                {stores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.storeName}
                  </option>
                ))}
              </select>
            </FilterField>
          )}
          <FilterField label="Từ ngày">
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => filter({ from: event.target.value })}
            />
          </FilterField>
          <FilterField label="Đến ngày">
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => filter({ to: event.target.value })}
            />
          </FilterField>
        </FilterBar>
        {storesError && (
          <p role="alert" className="docs-muted">
            Không tải được danh sách cửa hàng.
          </p>
        )}
        {dateError ? (
          <p role="alert" className="docs-alert">
            Từ ngày phải trước hoặc bằng đến ngày.
          </p>
        ) : (
          <Result request={request}>
            {(page) => (
              <>
                <div className="mf-table-scroll">
                  <table
                    className="mf-table"
                    aria-label="Danh sách yêu cầu điều chỉnh"
                  >
                    <thead>
                      <tr>
                        <th scope="col">Yêu cầu</th>
                        {owner && <th scope="col">Cửa hàng</th>}
                        <th scope="col">Nội dung</th>
                        {owner && (
                          <th scope="col" className="mf-num">
                            Chênh lệch tiền
                          </th>
                        )}
                        <th scope="col">Người đề nghị</th>
                        <th scope="col">Trạng thái</th>
                        <th scope="col">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {page.items.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <Link to={adjustmentPath(item.id)}>
                              {item.number}
                            </Link>
                            <small>
                              {adjustmentTypes[item.adjustmentType] ??
                                item.adjustmentType}
                            </small>
                          </td>
                          {owner && <td>{item.storeName}</td>}
                          <td>
                            {item.reason}
                            {item.source && (
                              <small>Chứng từ gốc {item.source.number}</small>
                            )}
                          </td>
                          {owner && (
                            <td className="mf-num">
                              {item.totalValue != null
                                ? formatMoney(item.totalValue)
                                : ''}
                            </td>
                          )}
                          <td>
                            {item.requestedBy?.fullName}
                            <small>{formatDateTime(item.submittedAt)}</small>
                          </td>
                          <td>
                            <StatusBadge
                              tone={statusTone(
                                adjustmentStatusTones,
                                item.status,
                              )}
                            >
                              {adjustmentStatuses[item.status] ?? item.status}
                            </StatusBadge>
                          </td>
                          <td>
                            <div className="mf-row-actions">
                              <Link
                                className={
                                  owner && item.status === 'PENDING'
                                    ? 'mf-btn mf-btn--sm mf-btn--primary'
                                    : 'mf-btn mf-btn--sm mf-btn--secondary'
                                }
                                to={adjustmentPath(item.id)}
                              >
                                {owner && item.status === 'PENDING'
                                  ? 'Xem và duyệt'
                                  : 'Xem'}
                              </Link>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {!page.items.length && (
                        <tr>
                          <td
                            colSpan={owner ? 7 : 5}
                            className="mf-table-empty"
                          >
                            Không có yêu cầu phù hợp.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  total={page.totalItems}
                  page={page.page}
                  size={page.size}
                  loading={false}
                  onPage={(index) =>
                    setParams((previous) => {
                      const next = new URLSearchParams(previous)
                      next.set('page', String(index))
                      return next
                    })
                  }
                />
              </>
            )}
          </Result>
        )}
      </ListCard>
    </ListPage>
  )
}
