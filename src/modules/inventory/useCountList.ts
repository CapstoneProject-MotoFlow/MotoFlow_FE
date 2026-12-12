import { useEffect, useState } from 'react'
import axiosClient from '../../shared/api/axiosClient'
import { useQuietRefresh } from '../../shared/live/useLiveReload'
import { useInventoryData, inventoryError, type Query } from './api'
import type { CountList, CountRow, CountRequest } from './countApi'
const OPEN_STATUSES: readonly CountRow['status'][] = [
  'DRAFT',
  'COUNTING',
  'AWAITING_APPROVAL',
]

async function loadGroupedCounts(
  input: { params: Query; openStatuses: readonly CountRow['status'][] },
  signal: AbortSignal,
): Promise<CountList> {
  const rows: CountRow[] = []
  const pending = new Map<number, CountRequest>()
  const query = input.params,
    currentPage = Number(query.page) || 0,
    needed = (currentPage + 1) * 20,
    size = Math.min(100, needed)
  let totalItems = 0
  for (const status of input.openStatuses) {
    let received = 0,
      total: number
    for (let page = 0; ; page++) {
      const { data } = await axiosClient.get<CountList>('/stock-counts', {
        params: {
          ...query,
          status,
          page,
          size,
        },
        signal,
      })
      rows.push(...data.counts.items)
      received += data.counts.items.length
      total = data.counts.totalItems
      data.pendingRequests.forEach((r) => pending.set(r.id, r))
      if (!data.counts.items.length || received >= total || received >= needed)
        break
    }
    totalItems += total
  }
  const all = [...new Map(rows.map((r) => [r.id, r])).values()].sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id,
    ),
    page = Number(query.page) || 0
  return {
    counts: {
      items: all.slice(page * 20, (page + 1) * 20),
      totalItems,
      page,
      size: 20,
    },
    pendingRequests: [...pending.values()],
  }
}

export function useCountList(
  params: Query,
  revision: number,
  enabled = true,
  openStatuses = OPEN_STATUSES,
  live = false,
) {
  const grouped = params.status === 'OPEN',
    key = JSON.stringify({ params, revision, openStatuses }),
    normal = useInventoryData<CountList>(
      '/stock-counts',
      params,
      revision,
      enabled && !grouped,
      { live },
    )
  const [result, setResult] = useState<{
    key: string
    data?: CountList
    error?: string
  }>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled || !grouped) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      loadGroupedCounts(JSON.parse(key), controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) setResult({ key, data })
        })
        .catch((e) => {
          if (!controller.signal.aborted)
            setResult({ key, error: inventoryError(e) })
        })
    }, 150)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [key, enabled, grouped, attempt])
  useQuietRefresh(
    (signal) => {
      const k = key
      loadGroupedCounts(JSON.parse(k), signal)
        .then((data) => {
          if (!signal.aborted)
            setResult((p) =>
              p?.key === k ? { ...p, data, error: undefined } : p,
            )
        })
        .catch(() => {})
    },
    enabled && grouped && live,
  )
  return grouped
    ? {
        data: enabled && result?.key === key ? result.data : undefined,
        error: enabled && result?.key === key ? result.error : undefined,
        loading: enabled && result?.key !== key,
        retry() {
          setResult(undefined)
          setAttempt((previous) => previous + 1)
        },
      }
    : normal
}
