/**
 * File: shared/hooks/useUrlSearch.ts
 * Loại: HOOK DÙNG CHUNG — ô tìm kiếm và số trang của danh sách.
 * Công dụng: giữ chữ tìm (?q=) và trang (?page=) trong URL để mở một bản ghi rồi bấm Quay lại vẫn còn.
 * Ô nhập dùng useSearchBox nên gõ tiếng Việt không mất chữ.
 */
import { useSearchParams } from 'react-router-dom'
import { useSearchBox } from './useSearchBox'

export function useUrlSearch() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const page = Math.max(0, Math.floor(Number(params.get('page')) || 0))
  const write = (nextQ: string, nextPage: number) => {
    if (nextQ === q && nextPage === page) return
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        if (nextQ) next.set('q', nextQ)
        else next.delete('q')
        if (nextPage > 0) next.set('page', String(nextPage))
        else next.delete('page')
        return next
      },
      { replace: true },
    )
  }
  const search = useSearchBox(q, (value) => write(value, 0))
  return {
    q,
    page,
    search,
    setQ: (value: string) => write(value, 0),
    setPage: (value: number) => write(q, value),
  }
}
