import PageBackLink from '../../../shared/ui/PageBackLink'
/**
 * File: modules/admin/pages/AdminPermissionHistoryPage.tsx
 * Loại: MÀN HÌNH — Lịch sử phân quyền Admin.
 * Đường dẫn: /permission-history.
 * Công dụng: Lịch sử phân quyền; gom dữ liệu lịch sử theo tài khoản, lọc người/loại thay đổi/ngày, phân trang và chức năng xuất dữ liệu trong màn.
 */
/** Admin permission audit screen. Combines each account's existing history endpoint for display/export. */
import '../admin.css'
import HeaderSearch from '../../../shared/ui/HeaderSearch'
import { createXlsx, downloadBlob } from '../../../shared/utils/xlsx'
import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import type {
  DashboardAccount,
  PermissionHistoryItem,
} from '../../../shared/types/account'
import type { DashboardStore } from '../../../shared/types/store'
import {
  listAccountSummaries,
  listPermissionHistory,
  listStores,
} from '../services/accountService'
import { formatDate } from '../../../shared/utils/format'
import { roleNames } from '../../../shared/utils/roles'
import { managerPermissionLabel } from '../../owner/managerPermissions'
import { matchesSearch } from '../../../shared/utils/searchText'
import {
  FilterBar,
  FilterField,
  ListCard,
  ListPage,
  Pagination,
  StatusBadge,
} from '../../../shared/ui/list'
import {
  permissionChangeTones,
  statusTone,
} from '../../../shared/labels/statusTones'

type ChangeFilter =
  | ''
  | 'ACCOUNT_CREATED'
  | 'ROLE_CHANGED'
  | 'STORE_CHANGED'
  | 'PERMISSION_GRANTED'
  | 'PERMISSION_REVOKED'

const changeNames: Record<string, string> = {
  ACCOUNT_CREATED: 'Tạo tài khoản',
  ROLE_CHANGED: 'Đổi vai trò',
  STORE_CHANGED: 'Đổi cửa hàng',
  PERMISSION_GRANTED: 'Cấp quyền',
  PERMISSION_REVOKED: 'Thu hồi quyền',
}

/** AdminPermissionHistoryPage: Lịch sử phân quyền; gom dữ liệu lịch sử theo tài khoản, lọc người/loại thay đổi/ngày, phân trang và chức năng xuất dữ liệu trong màn. */
export default function AdminPermissionHistoryPage() {
  const [accounts, setAccounts] = useState<DashboardAccount[]>([])
  const [stores, setStores] = useState<DashboardStore[]>([])
  const [history, setHistory] = useState<PermissionHistoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [changeFilter, setChangeFilter] = useState<ChangeFilter>('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    let active = true
    async function loadHistory() {
      setLoading(true)
      setError('')
      try {
        const [accountList, storeList] = await Promise.all([
          listAccountSummaries(),
          listStores(),
        ])
        const entries: PermissionHistoryItem[] = []
        for (let offset = 0; offset < accountList.length; offset += 6) {
          const batch = accountList.slice(offset, offset + 6)
          const results = await Promise.all(
            batch.map(async (account) => {
              const items = await listPermissionHistory(account.id)
              return items.map((item) => ({ ...item, accountId: account.id }))
            }),
          )
          entries.push(...results.flat())
        }
        entries.sort((left, right) =>
          right.changedAt.localeCompare(left.changedAt),
        )
        if (active) {
          setAccounts(accountList)
          setStores(storeList)
          setHistory(entries)
        }
      } catch (requestError) {
        if (!active) return
        const message = axios.isAxiosError(requestError)
          ? requestError.response?.data?.message
          : undefined
        setError(
          typeof message === 'string'
            ? message
            : 'Không tải được dữ liệu. Vui lòng thử lại sau hoặc báo quản trị viên.',
        )
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadHistory()
    return () => {
      active = false
    }
  }, [])

  const accountById = useMemo(
    () => new Map(accounts.map((account) => [account.id, account])),
    [accounts],
  )
  const storeById = useMemo(
    () => new Map(stores.map((store) => [String(store.id), store.storeName])),
    [stores],
  )
  const filtered = useMemo(() => {
    return history.filter((item) => {
      const account = accountById.get(item.accountId)
      const matchesQuery = matchesSearch(
        query,
        account?.fullName,
        account?.username,
      )
      const day = item.changedAt.slice(0, 10)
      return (
        matchesQuery &&
        (!changeFilter || item.changeType === changeFilter) &&
        (!fromDate || day >= fromDate) &&
        (!toDate || day <= toDate)
      )
    })
  }, [history, accountById, query, changeFilter, fromDate, toDate])

  const pageSize = 8
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize)

  function exportExcel() {
    const rows = [
      [
        'Thời điểm',
        'Tài khoản',
        'Tên đăng nhập',
        'Thay đổi',
        'Trước',
        'Sau',
        'Lý do',
        'Người thực hiện',
      ],
      ...filtered.map((item) => {
        const account = accountById.get(item.accountId)
        const detail = changeDetail(item, storeById)
        const actor = accountById.get(item.changedBy)
        return [
          formatDate(item.changedAt),
          account?.fullName || account?.username || '(không rõ tên)',
          account?.username || '',
          changeNames[item.changeType] || item.changeType,
          detail.before,
          detail.after,
          item.reason || '',
          `${item.changedByName || '—'}${actor ? ` (${roleNames[actor.role] || actor.role})` : ''}`,
        ]
      }),
    ]
    // Mục B (PM 19/11): xuất Excel thay cho CSV. Ô chữ ghi dạng inline string nên không chạy công thức.
    downloadBlob(
      'lich-su-phan-quyen.xlsx',
      createXlsx([{ name: 'Lich su phan quyen', rows }]),
    )
  }

  return (
    <>
      <HeaderSearch
        loading={loading}
        placeholder="Tìm tài khoản trong lịch sử phân quyền…"
        items={accounts.map((item) => ({
          id: item.id,
          label: item.fullName,
          meta: item.username,
          select: () => {
            setQuery(item.username)
            setPage(1)
          },
        }))}
      />
      <ListPage>
        <PageBackLink to="/accounts" />
        {error && (
          <div className="dashboard-banner error-banner" role="alert">
            {error}
          </div>
        )}
        <ListCard
          title="Lịch sử phân quyền"
          actions={
            <button
              className="mf-btn mf-btn--secondary history-export"
              type="button"
              disabled={loading || filtered.length === 0}
              onClick={exportExcel}
            >
              <span aria-hidden="true">⇧</span> Xuất Excel
            </button>
          }
        >
          <p className="mf-list-note">Lịch sử cấp, đổi và thu hồi quyền</p>
          <FilterBar>
            <FilterField label="Tìm kiếm" grow>
              <input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setPage(1)
                }}
                placeholder="Tìm theo tên hoặc tên đăng nhập"
                aria-label="Tìm theo tên tài khoản"
              />
            </FilterField>
            <FilterField label="Loại thay đổi">
              <select
                aria-label="Lọc loại thay đổi"
                value={changeFilter}
                onChange={(event) => {
                  setChangeFilter(event.target.value as ChangeFilter)
                  setPage(1)
                }}
              >
                <option value="">Tất cả loại thay đổi</option>
                {Object.entries(changeNames).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </FilterField>
            <FilterField label="Từ ngày">
              <input
                type="date"
                aria-label="Từ ngày"
                value={fromDate}
                onChange={(event) => {
                  setFromDate(event.target.value)
                  setPage(1)
                }}
              />
            </FilterField>
            <FilterField label="Đến ngày">
              <input
                type="date"
                aria-label="Đến ngày"
                value={toDate}
                onChange={(event) => {
                  setToDate(event.target.value)
                  setPage(1)
                }}
              />
            </FilterField>
          </FilterBar>
          <div className="mf-table-scroll">
            <table className="mf-table history-table">
              <thead>
                <tr>
                  <th>Thời điểm</th>
                  <th>Tài khoản</th>
                  <th>Thay đổi</th>
                  <th>Trước và sau</th>
                  <th>Lý do</th>
                  <th>Người thực hiện</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} className="mf-table-empty">
                      Đang tải lịch sử phân quyền…
                    </td>
                  </tr>
                ) : visible.length ? (
                  visible.map((item) => {
                    const account = accountById.get(item.accountId)
                    const actor = accountById.get(item.changedBy)
                    const detail = changeDetail(item, storeById)
                    return (
                      <tr key={`${item.accountId}-${item.id}`}>
                        <td className="history-date-cell">
                          {formatDate(item.changedAt)}
                        </td>
                        <td>
                          <strong>
                            {account?.fullName ||
                              account?.username ||
                              '(không rõ tên)'}
                          </strong>
                          <small>
                            {account?.username ||
                              'Tài khoản không còn trong danh sách'}
                          </small>
                        </td>
                        <td>
                          <StatusBadge
                            tone={statusTone(permissionChangeTones, item.changeType)}
                          >
                            {changeNames[item.changeType] || item.changeType}
                          </StatusBadge>
                          {detail.permission && (
                            <small>{detail.permission}</small>
                          )}
                        </td>
                        <td className="history-values">
                          {detail.before} <span>thành</span> {detail.after}
                        </td>
                        <td className="history-reason">{item.reason || '—'}</td>
                        <td>
                          <strong>{item.changedByName || '—'}</strong>
                          <small>
                            {actor ? roleNames[actor.role] || actor.role : '—'}
                          </small>
                        </td>
                      </tr>
                    )
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="mf-table-empty">
                      Không có thay đổi phân quyền phù hợp.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            total={filtered.length}
            page={page - 1}
            size={pageSize}
            loading={false}
            onPage={(next) => setPage(next + 1)}
          />
        </ListCard>
      </ListPage>
    </>
  )
}

function changeDetail(
  item: PermissionHistoryItem,
  stores: Map<string, string>,
) {
  const format = (value: string | null) => {
    if (!value) return '—'
    if (
      item.changeType === 'ROLE_CHANGED' ||
      item.changeType === 'ACCOUNT_CREATED'
    )
      return roleNames[value] || value
    if (item.changeType === 'STORE_CHANGED')
      return stores.get(value) || '(không rõ tên)'
    return value
  }
  if (item.changeType === 'PERMISSION_GRANTED' && !item.oldValue && !item.newValue) {
    return {
      before: 'Chưa cấp',
      after: 'Đã cấp',
      permission: managerPermissionLabel(item.permissionCode),
    }
  }
  if (item.changeType === 'PERMISSION_REVOKED' && !item.oldValue && !item.newValue) {
    return {
      before: 'Đang cấp',
      after: 'Đã thu hồi',
      permission: managerPermissionLabel(item.permissionCode),
    }
  }
  return {
    before: format(item.oldValue),
    after: format(item.newValue),
    permission: managerPermissionLabel(item.permissionCode),
  }
}
