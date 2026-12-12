import type { ReactNode } from 'react'
import {
  Pagination as SharedPagination,
  type PaginationProps,
} from '../../shared/ui/list/Pagination'
import { StatusBadge } from '../../shared/ui/list'
import { lotStateTones, statusTone } from '../../shared/labels/statusTones'
import { lotStates } from './presentation'
import './inventory.css'

export function InventoryHeader({
  title,
  children,
}: {
  title: string
  children?: ReactNode
}) {
  return (
    <header className="stock-heading">
      <h1>{title}</h1>
      <div className="stock-heading-actions">
        {children}
      </div>
    </header>
  )
}
export function InventoryPanel({
  title,
  children,
  action,
}: {
  title: string
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <section className="stock-panel">
      <header className="stock-panel-heading">
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  )
}
/** Phân trang: dùng bản chung ở shared/ui/list; giữ class stock-pagination cho các màn kho chưa đổi kiểu. */
export function Pagination(props: PaginationProps) {
  return <SharedPagination className="stock-pagination" {...props} />
}
export function LotState({ state }: { state: string }) {
  return (
    <StatusBadge tone={statusTone(lotStateTones, state)}>
      {lotStates[state] ?? state}
    </StatusBadge>
  )
}
export function InventoryNotice({
  loading,
  error,
  onRetry,
}: {
  loading?: boolean
  error?: string
  onRetry?: () => void
}) {
  return (
    <>
      {loading && (
        <p className="stock-notice" role="status">
          Đang tải dữ liệu…
        </p>
      )}
      {error && (
        <p className="stock-notice stock-error">
          <span role="alert">{error}</span>
          {onRetry && (
            <button
              className="stock-notice-retry"
              type="button"
              onClick={onRetry}
            >
              Thử lại
            </button>
          )}
        </p>
      )}
    </>
  )
}
export function WarehouseFilter({
  owner,
  stores,
  value,
  onChange,
}: {
  owner: boolean
  stores: { id: number; storeName: string }[]
  value: string
  onChange: (value: string) => void
}) {
  return owner ? (
    <label className="stock-filter">
      <span>Kho</span>
      <select
        aria-label="Kho"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Mọi kho</option>
        {stores.map((store) => (
          <option key={store.id} value={store.id}>
            {store.storeName}
          </option>
        ))}
      </select>
    </label>
  ) : null
}
