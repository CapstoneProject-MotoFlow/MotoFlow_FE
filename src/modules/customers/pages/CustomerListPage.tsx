/**
 * File: modules/customers/pages/CustomerListPage.tsx
 * Loại: THÀNH PHẦN MÀN HÌNH — nội dung được các trang dùng lại, không có route riêng.
 * Công dụng: Danh sách khách; tìm kiếm, lọc mua chịu/đang nợ, phân trang API, mở tạo/sửa. scope quyết định nhãn và cột công nợ theo toàn chuỗi hay cửa hàng.
 */
import { useEffect, useState, useCallback } from 'react'
import EmptyState from '../../../shared/ui/EmptyState'
import { formatMoney } from '../../../shared/utils/format'
import { Link } from 'react-router-dom'
import axiosClient from '../../../shared/api/axiosClient'
import CustomerForm from '../components/CustomerForm'
import type { Customer } from '../types'
import { apiMessage } from '../../suppliers/supplierService'
import { CreditDialog } from '../../receivables/DebtDialog'
import { creditStatusLabels } from '../../../shared/labels/status'
import { customerCreditTones, statusTone } from '../../../shared/labels/statusTones'
import {
  FilterBar,
  FilterField,
  ListCard,
  ListPage,
  Pagination,
  StatusBadge,
} from '../../../shared/ui/list'
import '../customer-list.css'
type Row = Customer & { totalDebt: number; debtAtOwnStore: number | null }
const credit = creditStatusLabels
/** CustomerListPage: Danh sách khách; tìm kiếm, lọc mua chịu/đang nợ, phân trang API, mở tạo/sửa. scope quyết định nhãn và cột công nợ theo toàn chuỗi hay cửa hàng. */
export default function CustomerListPage({
  scope,
}: {
  scope: 'chain' | 'store'
}) {
  const chain = scope === 'chain'
  const base = chain ? '/owner/customers' : '/branch-manager/customers'
  const debtOf = (row: Row) => (chain ? row.totalDebt : row.debtAtOwnStore)
  const scopeLabel = chain
    ? 'Công nợ toàn chuỗi cửa hàng'
    : 'Công nợ tại cửa hàng của bạn'
  const [totalItems, setTotalItems] = useState(0)
  const [rows, setRows] = useState<Row[]>([])
  const [q, setQ] = useState('')
  const [debt, setDebt] = useState(false)
  const [creditOnly, setCreditOnly] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [page, setPage] = useState(0)
  const [editing, setEditing] = useState<Customer | null | undefined>()
  const [creditCustomer, setCreditCustomer] = useState<Row>()
  const close = useCallback(() => setEditing(undefined), [])
  useEffect(() => {
    let active = true
    const timer = setTimeout(async () => {
      setLoading(true)
      setError('')
      try {
        const response = await axiosClient.get<{
          items: Row[]
          totalItems: number
        }>('/customers', {
          params: {
            q,
            creditStatus: creditOnly ? 'ELIGIBLE' : undefined,
            hasDebt: debt || undefined,
            page,
            size: 20,
          },
        })
        if (active) {
          setRows(response.data.items)
          setTotalItems(response.data.totalItems)
        }
      } catch (e) {
        if (active) setError(apiMessage(e))
      } finally {
        if (active) setLoading(false)
      }
    }, 250)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [q, creditOnly, debt, page, revision])
  const visible = rows
  return (
    <ListPage className="branch-customers">
      <ListCard
        title={
          <>
            Danh sách khách hàng{' '}
            <span title={scopeLabel} aria-label={scopeLabel}>
              ⓘ
            </span>
          </>
        }
        actions={
          <button
            className="mf-btn mf-btn--primary"
            onClick={() => setEditing(null)}
          >
            ＋ Thêm khách hàng
          </button>
        }
      >
        <FilterBar>
          <FilterField label="Tìm khách hàng" grow>
            <input
              aria-label="Tìm khách hàng"
              placeholder="Tìm tên, số điện thoại hoặc mã khách"
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setPage(0)
              }}
            />
          </FilterField>
          <label className="mf-filter-check">
            <input
              type="checkbox"
              checked={creditOnly}
              onChange={(event) => {
                setCreditOnly(event.target.checked)
                setPage(0)
              }}
            />
            Chỉ khách được mua chịu
          </label>
          <label className="mf-filter-check">
            <input
              type="checkbox"
              checked={debt}
              onChange={(e) => {
                setLoading(true)
                setDebt(e.target.checked)
                setPage(0)
              }}
            />
            Chỉ khách đang nợ
          </label>
        </FilterBar>
        {error ? (
          <p role="alert" className="branch-customers-message">
            {error}{' '}
            <button onClick={() => setRevision((x) => x + 1)}>Thử lại</button>
          </p>
        ) : loading ? (
          <p role="status" className="branch-customers-message">
            Đang tải khách hàng…
          </p>
        ) : (
          <>
            <div className="mf-table-scroll">
              <table className="mf-table">
                <thead>
                  <tr>
                    <th>Khách hàng</th>
                    <th>Điện thoại</th>
                    <th>Mua chịu</th>
                    <th className="branch-customer-money">
                      {chain ? 'Nợ toàn chuỗi' : 'Nợ tại cửa hàng'}
                    </th>
                    <th className="branch-customer-actions">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <Link to={`${base}/${row.id}`}>{row.customerName}</Link>
                      </td>
                      <td className="mf-nowrap">{row.phone || '—'}</td>
                      <td>
                        <StatusBadge
                          tone={statusTone(
                            customerCreditTones,
                            row.creditStatus,
                          )}
                        >
                          {credit[row.creditStatus] || row.creditStatus}
                        </StatusBadge>
                      </td>
                      <td
                        className={
                          'branch-customer-money ' +
                          (debtOf(row) === 0 ? 'zero' : '')
                        }
                      >
                        {formatMoney(debtOf(row))}
                      </td>
                      <td className="branch-customer-actions">
                        {/* Mục 12 (PM 19/11): bỏ menu "Khác", cấp/thu hồi mua chịu hiện ngay trên dòng. */}
                        <div className="mf-row-actions">
                          <button
                            type="button"
                            className="mf-btn mf-btn--secondary mf-btn--sm"
                            onClick={() => setEditing(row)}
                          >
                            Sửa
                          </button>
                          {chain && (
                            <button
                              type="button"
                              className={
                                'mf-btn mf-btn--sm ' +
                                (row.creditStatus === 'ELIGIBLE'
                                  ? 'mf-btn--danger'
                                  : 'mf-btn--secondary')
                              }
                              onClick={() => setCreditCustomer(row)}
                            >
                              {row.creditStatus === 'ELIGIBLE'
                                ? 'Thu hồi mua chịu'
                                : 'Cấp quyền mua chịu'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!visible.length && (
                <EmptyState
                  icon="users"
                  message="Không tìm thấy khách hàng phù hợp."
                  action={
                    <button
                      type="button"
                      className="mf-btn mf-btn--primary"
                      onClick={() => setEditing(null)}
                    >
                      Thêm khách hàng
                    </button>
                  }
                />
              )}
            </div>
            {/* Như trước: chỉ hiện phân trang khi có hơn một trang (trên 20 khách). */}
            {totalItems > 20 && (
              <Pagination
                total={totalItems}
                page={page}
                size={20}
                loading={loading}
                onPage={setPage}
              />
            )}
          </>
        )}
      </ListCard>
      {creditCustomer && (
        <CreditDialog
          action={
            creditCustomer.creditStatus === 'ELIGIBLE' ? 'revoke' : 'grant'
          }
          data={{
            customerId: creditCustomer.id,
            totalDebt: creditCustomer.totalDebt,
          }}
          onClose={() => setCreditCustomer(undefined)}
          onSaved={() => {
            setCreditCustomer(undefined)
            if (creditOnly) setPage(0)
            setRevision((x) => x + 1)
          }}
        />
      )}
      {editing !== undefined && (
        <CustomerForm
          customer={editing || undefined}
          onClose={close}
          onSaved={() => {
            close()
            setPage(0)
            setRevision((x) => x + 1)
          }}
        />
      )}
    </ListPage>
  )
}
