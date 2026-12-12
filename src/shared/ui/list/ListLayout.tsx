/**
 * File: shared/ui/list/ListLayout.tsx
 * Loại: THÀNH PHẦN GIAO DIỆN DÙNG CHUNG — không phải màn hình.
 * Công dụng: Khung trang danh sách theo kiểu mẫu "Đơn bán" (plan 11/12): ListPage bọc cả trang, ListCard là khung trắng
 * có tiêu đề h2 16px và nút bên phải, FilterBar/FilterField là hàng lọc, StatusBadge là nhãn trạng thái có màu.
 */
import type { ReactNode } from 'react'
import './list.css'

/** ListPage: thẻ main của trang danh sách, rộng tối đa 1240px, căn giữa. */
export function ListPage({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <main className={'mf-list-page' + (className ? ' ' + className : '')}>
      {children}
    </main>
  )
}

/** ListCard: khung danh sách. Tiêu đề là h2 (16px, kiểu chung ui.css); actions nằm bên phải tiêu đề. */
export function ListCard({
  title,
  actions,
  className,
  children,
}: {
  title?: ReactNode
  actions?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section className={'mf-list-card' + (className ? ' ' + className : '')}>
      {(title || actions) && (
        <header className="mf-list-card-head">
          {title ? <h2>{title}</h2> : <span />}
          {actions && <div className="mf-list-card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  )
}

/** FilterBar: hàng lọc, các ô xếp ngang, tự xuống dòng khi hẹp. */
export function FilterBar({
  id,
  className,
  label,
  hidden,
  children,
}: {
  /** Cho nút mở/thu bộ lọc trỏ tới (aria-controls). */
  id?: string
  className?: string
  label?: string
  /** Ẩn hàng lọc nhưng giữ trạng thái các ô (như thuộc tính hidden của HTML). */
  hidden?: boolean
  children: ReactNode
}) {
  return (
    <div
      id={id}
      className={'mf-filters' + (className ? ' ' + className : '')}
      role={label ? 'group' : undefined}
      aria-label={label}
      hidden={hidden}
    >
      {children}
    </div>
  )
}

/**
 * FilterField: một ô lọc gồm nhãn 12px phía trên và control phía dưới.
 * Mặc định bọc bằng label; dùng as="div" khi bên trong đã có label riêng hoặc nhiều control.
 */
export function FilterField({
  label,
  grow,
  as = 'label',
  className,
  children,
}: {
  label: ReactNode
  grow?: boolean
  as?: 'label' | 'div'
  className?: string
  children: ReactNode
}) {
  const Tag = as
  return (
    <Tag
      className={
        'mf-filter' +
        (grow ? ' mf-filter--grow' : '') +
        (className ? ' ' + className : '')
      }
    >
      <span className="mf-filter-label">{label}</span>
      {children}
    </Tag>
  )
}

/**
 * StoreFilter: ô chọn kho trong hàng lọc. Chỉ Owner thấy (BM, Staff chỉ có một kho); thay cho WarehouseFilter của kho.
 */
export function StoreFilter({
  owner,
  stores,
  value,
  onChange,
}: {
  owner: boolean
  stores: ReadonlyArray<{ id: number; storeName: string }>
  value: string
  onChange: (value: string) => void
}) {
  if (!owner) return null
  return (
    <FilterField label="Kho">
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Mọi kho</option>
        {stores.map((store) => (
          <option key={store.id} value={store.id}>
            {store.storeName}
          </option>
        ))}
      </select>
    </FilterField>
  )
}

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'muted'

/** StatusBadge: nhãn trạng thái có màu (mf-badge trong ui.css). */
export function StatusBadge({
  tone,
  title,
  children,
}: {
  tone: StatusTone
  title?: string
  children: ReactNode
}) {
  return (
    <span className={'mf-badge mf-badge--' + tone} title={title}>
      {children}
    </span>
  )
}
