/**
 * File: shared/ui/SegmentTabs.tsx
 * Loại: THÀNH PHẦN GIAO DIỆN DÙNG CHUNG — không phải màn hình.
 * Công dụng: Thanh tab lọc một kiểu cho mọi danh sách (nền xám, tab đang chọn nền trắng).
 * Trước 11/12 mỗi module tự viết CSS tab riêng nên lệch nhau; sửa giao diện tab chỉ sửa ở đây và segment-tabs.css.
 */
import type { ReactNode } from 'react'
import './segment-tabs.css'

export type SegmentTab<T extends string> = {
  value: T
  label: ReactNode
  /** Số nhỏ cạnh nhãn; null/undefined thì không hiện. */
  count?: number | string | null
}

export default function SegmentTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  className,
  disabled,
}: {
  tabs: readonly SegmentTab<T>[]
  value: T
  onChange: (value: T) => void
  /** aria-label của nhóm tab. */
  label: string
  /** Lớp bố cục (lề) của từng màn; không dùng để đổi giao diện tab. */
  className?: string
  /** Khóa cả thanh tab, vd khi popup đang lưu. */
  disabled?: boolean
}) {
  return (
    <div
      className={className ? 'mf-tabs ' + className : 'mf-tabs'}
      role="group"
      aria-label={label}
    >
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          className="mf-tabs__tab"
          aria-pressed={tab.value === value}
          disabled={disabled}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
          {tab.count != null && (
            <span className="mf-tabs__count">{tab.count}</span>
          )}
        </button>
      ))}
    </div>
  )
}
