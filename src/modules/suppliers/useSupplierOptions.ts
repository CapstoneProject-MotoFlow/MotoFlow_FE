import { useEffect, useState } from 'react'
import axiosClient from '../../shared/api/axiosClient'
import {
  rememberSupplierOptions,
  supplierChoices,
  supplierOptionParams,
  type SupplierOption,
} from './supplierOptions'
import { apiMessage } from './supplierService'

/**
 * Ô lọc NCC: tìm theo chữ đã gõ (debounce 300 ms) qua GET /suppliers/options.
 * BE chỉ mở cho Owner và BM: màn khác truyền enabled = false để không gọi.
 */
export function useSupplierOptions(selectedId: string, enabled = true) {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<SupplierOption[]>([])
  const [known, setKnown] = useState<SupplierOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setLoading(true)
      axiosClient
        .get<SupplierOption[]>('/suppliers/options', {
          params: supplierOptionParams(query),
          signal: controller.signal,
        })
        .then(({ data }) => {
          if (controller.signal.aborted) return
          setFound(data)
          setKnown((previous) => rememberSupplierOptions(previous, data))
          setError('')
        })
        .catch((failure) => {
          if (!controller.signal.aborted) setError(apiMessage(failure))
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    }, 300)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, enabled])

  return {
    options: supplierChoices(found, known, selectedId),
    loading: enabled && loading,
    error: enabled ? error : '',
    /** null khi ô đóng: giữ nguyên chữ đang tìm. */
    search: (value: string | null) => {
      if (value !== null) setQuery(value)
    },
  }
}
