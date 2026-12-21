import { useEffect, useState } from 'react'
import axiosClient from '../../shared/api/axiosClient'
import { apiError } from '../../shared/api/apiError'
import { useAuth } from '../../shared/hooks/useAuth'
import { useQuietRefresh } from '../../shared/live/useLiveReload'
import { useSearchParams } from 'react-router-dom'
import type { DashboardStore } from '../../shared/types/store'

export type Query = Record<string, string | number | boolean | undefined>
/** Giữ tên cũ để các màn đang import không phải sửa. */
export const inventoryError = apiError

export function useInventoryData<T>(
  path: string,
  params: Query = {},
  revision = 0,
  enabled = true,
  options: { live?: boolean } = {},
) {
  const query = new URLSearchParams(
    Object.entries(params)
      .filter(([, value]) => value !== undefined && value !== '')
      .map(([key, value]) => [key, String(value)]),
  ).toString()
  const [attempt, setAttempt] = useState(0)
  const key = path + '?' + query + '#' + revision + ':' + attempt
  const [response, setResponse] = useState<{
    key: string
    data?: T
    error?: string
  }>()
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      void axiosClient
        .get<T>(path + (query ? '?' + query : ''), {
          signal: controller.signal,
        })
        .then(({ data }) => {
          if (!controller.signal.aborted) setResponse({ key, data })
        })
        .catch((error) => {
          if (!controller.signal.aborted)
            setResponse({ key, error: inventoryError(error) })
        })
    }, 200)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [path, query, key, enabled])
  // Quiet reload: not in key, so data and loading stay as they are.
  useQuietRefresh((signal) => {
    const requestKey = key
    return axiosClient
      .get<T>(path + (query ? '?' + query : ''), { signal })
      .then(({ data }) => {
        if (!signal.aborted)
          setResponse((previous) =>
            previous?.key === requestKey ? { key: requestKey, data } : previous,
          )
      })
      .catch(() => {
        // Keep the old data quietly; a failed background reload shows nothing.
      })
  }, enabled && !!options.live, key)
  function updateData(update: (data: T) => T) {
    setResponse((previous) =>
      previous?.key === key && previous.data
        ? { ...previous, data: update(previous.data) }
        : previous,
    )
  }
  const error = enabled && response?.key === key ? response.error : undefined
  return {
    updateData,
    data: enabled && response?.key === key ? response.data : undefined,
    error,
    loading: enabled && response?.key !== key,
    reload() {
      setAttempt((previous) => previous + 1)
    },
    retry() {
      if (error) setAttempt((previous) => previous + 1)
    },
  }
}

export function useInventoryScope() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const owner = user?.role === 'OWNER'
  const stores = useInventoryData<DashboardStore[]>('/stores', {}, 0, owner)
  const storeId = owner ? (params.get('storeId') ?? '') : ''
  function filter(
    change: Record<string, string | boolean | number | undefined>,
    replace = false,
  ) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        for (const [key, value] of Object.entries(change)) {
          if (value === undefined || value === '' || value === false)
            next.delete(key)
          else next.set(key, String(value))
        }
        next.delete('page')
        return next
      },
      { replace },
    )
  }
  return {
    user,
    owner,
    params,
    setParams,
    filter,
    stores: stores.data ?? [],
    storesError: stores.error,
    retryStores: stores.retry,
    storeId,
    warehouse: owner
      ? (stores.data?.find((store) => String(store.id) === storeId)
          ?.storeName ?? 'Toàn chuỗi')
      : (user?.storeName ?? 'Kho của tôi'),
  }
}

// Load every matching page so broad text searches cannot hide a lot.
export function useCompleteLots(params: Query, enabled = true) {
  const query = new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => [k, String(v)]),
  ).toString()
  const [response, setResponse] = useState<{
    key: string
    data?: import('./types').LotList
    error?: string
  }>()
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    async function load() {
      try {
        let page = 0
        let result: import('./types').LotList | undefined
        do {
          const { data } = await axiosClient.get<import('./types').LotList>(
            '/inventory/lots?' + query,
            { params: { page, size: 100 }, signal: controller.signal },
          )
          if (!result)
            result = {
              ...data,
              page: { ...data.page, items: [...data.page.items] },
            }
          else result.page.items.push(...data.page.items)
          page++
          if (!data.page.items.length || page * 100 >= data.page.totalItems)
            break
        } while (!controller.signal.aborted)
        if (!controller.signal.aborted)
          setResponse({ key: query, data: result })
      } catch (error) {
        if (!controller.signal.aborted)
          setResponse({ key: query, error: inventoryError(error) })
      }
    }
    void load()
    return () => controller.abort()
  }, [query, enabled])
  return {
    data: enabled && response?.key === query ? response.data : undefined,
    error: enabled && response?.key === query ? response.error : undefined,
    loading: enabled && response?.key !== query,
  }
}
