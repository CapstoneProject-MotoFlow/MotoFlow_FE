import {
  hasManagerPermission,
  managerPermissionChange,
  managerPermissionCodes,
  managerPermissionLabels,
  readManagers,
  type Manager,
  type ManagerPermission,
} from '../managerPermissions'
/**
 * File: modules/owner/pages/OwnerPermissionsPage.tsx
 * Loại: MÀN HÌNH — Quyền danh mục và giá.
 * Đường dẫn: /owner/catalog-permissions.
 * Công dụng: Bảng quyền danh mục/giá của BM; lọc cửa hàng, công tắc và popup xác nhận (lý do không bắt buộc); lưu API; hiển thị thay đổi thành công trong phiên. Không phải toàn bộ lịch sử từ máy chủ.
 */
import { useAuth } from '../../../shared/hooks/useAuth'
import { useEffect, useState } from 'react'
import axiosClient from '../../../shared/api/axiosClient'
import FormDialog from '../../../shared/ui/FormDialog'
import PageHeader from '../../../shared/ui/PageHeader'
import {
  FilterBar,
  FilterField,
  ListCard,
  ListPage,
  StatusBadge,
} from '../../../shared/ui/list'
import { apiMessage } from '../../suppliers/supplierService'
import './owner-permissions.css'
import { formatDateTime } from '../../../shared/utils/format'
/** OwnerPermissionsPage: Bảng quyền danh mục/giá của BM; lọc cửa hàng, công tắc và popup xác nhận (lý do không bắt buộc); lưu API; hiển thị thay đổi thành công trong phiên. Không phải toàn bộ lịch sử từ máy chủ. */
export default function OwnerPermissionsPage() {
  const { user } = useAuth()
  const [history, setHistory] = useState<
    {
      name: string
      granted: boolean
      permission: string
      reason: string
      at: string
      actor: string
    }[]
  >([])
  const [rows, setRows] = useState<Manager[]>([])
  const [stores, setStores] = useState<
    { id: number; storeName: string; central?: boolean }[]
  >([])
  const [storeId, setStoreId] = useState('')
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pending, setPending] = useState<{
    row: Manager
    permission: ManagerPermission
  } | null>(null)
  const [busy, setBusy] = useState(false)
  const [storeError, setStoreError] = useState('')
  const [formError, setFormError] = useState('')
  useEffect(() => {
    let active = true
    axiosClient
      .get('/stores')
      .then((r) => {
        if (active) setStores(r.data)
      })
      .catch(() => {
        if (active)
          setStoreError('Không tải được cửa hàng. Vui lòng tải lại trang.')
      })
    return () => {
      active = false
    }
  }, [])
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    axiosClient
      .get<Manager[]>('/branch-managers', {
        params: { storeId: storeId || undefined },
      })
      .then((r) => {
        if (active) setRows(readManagers(r.data))
      })
      .catch((e) => {
        if (active)
          setError(
            e instanceof Error && !('isAxiosError' in e)
              ? e.message
              : apiMessage(e),
          )
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [storeId, revision])
  return (
    <ListPage className="owner-permissions-page">
      <PageHeader title="Quyền danh mục và giá" />
      <ListCard title="Quản lý cửa hàng">
        <FilterBar>
          <FilterField label="Cửa hàng">
            <select
              aria-label="Cửa hàng"
              value={storeId}
              onChange={(e) => setStoreId(e.target.value)}
            >
              <option value="">Tất cả cửa hàng</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.storeName}
                </option>
              ))}
            </select>
          </FilterField>
        </FilterBar>
        {storeError && <p role="alert">{storeError}</p>}
        {error && (
          <p role="alert">
            {error}
            <button
              type="button"
              className="mf-btn mf-btn--link"
              onClick={() => setRevision((x) => x + 1)}
            >
              Thử lại
            </button>
          </p>
        )}
        {loading ? (
          <p role="status" className="mf-list-note">
            Đang tải…
          </p>
        ) : !error ? (
          <div className="mf-table-scroll">
            <table className="mf-table">
              <thead>
                <tr>
                  <th>Tài khoản</th>
                  <th>Cửa hàng</th>
                  <th>Sửa danh mục</th>
                  <th>Sửa giá bán lẻ</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <div className="permission-account">
                        <span className="permission-avatar" aria-hidden="true">
                          {(row.fullName || row.username)
                            .trim()
                            .split(/\s+/)
                            .slice(-2)
                            .map((part) => part[0])
                            .join('')
                            .toUpperCase()}
                        </span>
                        <span>
                          <strong>{row.fullName || row.username}</strong>
                          <small>{row.username}</small>
                        </span>
                      </div>
                    </td>
                    <td>
                      {row.storeName || 'Chưa phân cửa hàng'}
                      {stores.find((store) => store.id === row.storeId)
                        ?.central && (
                        <div className="mf-badges permission-central">
                          <StatusBadge tone="info">Kho tổng</StatusBadge>
                        </div>
                      )}
                    </td>
                    {managerPermissionCodes.map((permission) => (
                      <td key={permission}>
                        <label className="permission-control">
                          <input
                            role="switch"
                            type="checkbox"
                            aria-label={
                              row.username +
                              ': ' +
                              managerPermissionLabels[permission]
                            }
                            checked={hasManagerPermission(row, permission)}
                            onChange={() => {
                              setFormError('')
                              setPending({ row, permission })
                            }}
                          />
                          <span
                            className="permission-toggle"
                            aria-hidden="true"
                          />
                          <span>
                            {hasManagerPermission(row, permission)
                              ? 'Đã có quyền'
                              : 'Không có quyền'}
                          </span>
                        </label>
                      </td>
                    ))}
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={4} className="mf-table-empty">
                      Không có quản lý chi nhánh.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : null}
      </ListCard>
      <ListCard title="Thay đổi gần đây" className="permission-history">
        {history.length ? (
          <ol>
            {history.map((event, index) => (
              <li
                key={index}
                className={event.granted ? 'is-granted' : 'is-revoked'}
              >
                <span className="permission-event-icon" aria-hidden="true">
                  {event.granted ? '✓' : '×'}
                </span>
                <div>
                  <p>
                    {event.granted ? 'Cấp' : 'Thu hồi'} quyền{' '}
                    {event.permission === 'CATALOG_EDIT'
                      ? 'sửa danh mục'
                      : 'sửa giá bán lẻ'}{' '}
                    của {event.name}
                  </p>
                  <small>
                    {formatDateTime(event.at)} · {event.actor}
                  </small>
                  {event.reason && <blockquote>{event.reason}</blockquote>}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="permission-history-empty">
            Chưa có thay đổi trong phiên làm việc này.
          </p>
        )}
        <p className="permission-history-note">
          Hiển thị thay đổi trong phiên này.
        </p>
      </ListCard>
      {pending && (
        <FormDialog
          busy={busy}
          title="Xác nhận thay đổi quyền"
          formId="manager-permissions"
          submitLabel={busy ? 'Đang lưu…' : 'Lưu thay đổi'}
          onClose={() => {
            if (!busy) setPending(null)
          }}
        >
          <form
            id="manager-permissions"
            onSubmit={async (e) => {
              e.preventDefault()
              if (busy) return
              const reason = String(
                new FormData(e.currentTarget).get('reason') || '',
              ).trim()
              setBusy(true)
              setFormError('')
              try {
                const { data: updated } = await axiosClient.put<Manager>(
                  '/branch-managers/' + pending.row.id + '/permissions',
                  managerPermissionChange(
                    pending.row,
                    pending.permission,
                    reason,
                  ),
                )
                const saved = readManagers([updated])[0]
                setHistory((previous) => [
                  {
                    name: pending.row.fullName || pending.row.username,
                    granted: hasManagerPermission(saved, pending.permission),
                    permission: pending.permission,
                    reason,
                    at: new Date().toISOString(),
                    actor: user?.fullName || user?.username || 'Chủ cửa hàng',
                  },
                  ...previous,
                ])
                setPending(null)
                setRevision((x) => x + 1)
              } catch (error) {
                setFormError(apiMessage(error))
              } finally {
                setBusy(false)
              }
            }}
          >
            <p>
              {pending.row.fullName || pending.row.username}:{' '}
              {hasManagerPermission(pending.row, pending.permission)
                ? 'Thu hồi'
                : 'Cấp'}{' '}
              quyền{' '}
              {pending.permission === 'CATALOG_EDIT'
                ? 'sửa danh mục'
                : 'sửa giá bán lẻ'}
            </p>
            <label>
              Lý do (không bắt buộc)
              <textarea name="reason" maxLength={255} disabled={busy} />
            </label>
            {formError && <p role="alert">{formError}</p>}
          </form>
        </FormDialog>
      )}
    </ListPage>
  )
}
