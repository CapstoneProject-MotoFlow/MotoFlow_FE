/**
 * File: shared/ui/list/Pagination.tsx
 * Loại: THÀNH PHẦN GIAO DIỆN DÙNG CHUNG — không phải màn hình.
 * Công dụng: Phân trang cuối danh sách ("1–20 trên 57", nút trang trước/sau). Chuyển từ modules/inventory/components.tsx
 * sang đây (plan 11/12); inventory vẫn xuất lại để các màn kho chưa đổi vẫn chạy như cũ.
 */
import './list.css'

export type PaginationProps = {
  total: number
  page: number
  size?: number
  loading: boolean
  onPage: (page: number) => void
  className?: string
}

export function Pagination({
  total,
  page,
  size = 20,
  loading,
  onPage,
  className,
}: PaginationProps) {
  // ?page= vượt trang cuối (vd page 3 khi chỉ có 15 dòng): khoảng hiển thị kẹp về trang cuối, không ra "61–15".
  const shown = total ? Math.min(page, Math.ceil(total / size) - 1) : 0
  return (
    <footer className={'mf-pagination' + (className ? ' ' + className : '')}>
      <span>
        {loading
          ? 'Đang tải…'
          : total
            ? shown * size +
              1 +
              '–' +
              Math.min((shown + 1) * size, total) +
              ' trên ' +
              total
            : 'Không có kết quả'}
      </span>
      <button
        type="button"
        title="Trang trước"
        aria-label="Trang trước"
        disabled={!page || loading}
        onClick={() => onPage(page - 1)}
      >
        ‹
      </button>
      <span>{page + 1}</span>
      <button
        type="button"
        title="Trang sau"
        aria-label="Trang sau"
        disabled={loading || (page + 1) * size >= total}
        onClick={() => onPage(page + 1)}
      >
        ›
      </button>
    </footer>
  )
}
