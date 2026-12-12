import { useEffect, useState } from 'react'
import axiosClient from '../../shared/api/axiosClient'
import { inventoryError } from '../inventory/api'
import type { Page } from '../inventory/types'
import type { Debtor } from '../receivables/types'

async function readPages<T>(url: string, signal: AbortSignal) {
  const items: T[] = []
  let page = 0
  while (true) {
    const { data } = await axiosClient.get<Page<T>>(url, {
      params: { page, size: 100 },
      signal,
    })
    items.push(...data.items)
    page += 1
    if (!data.items.length || page * data.size >= data.totalItems) return items
  }
}

function useTotals<T>(
  url: string,
  load: (url: string, signal: AbortSignal) => Promise<T>,
  revision = 0,
) {
  const [attempt, setAttempt] = useState(0)
  const key = url + '#' + attempt + '#' + revision
  const [result, setResult] = useState<{
    key: string
    data?: T
    error?: string
  }>()
  useEffect(() => {
    const controller = new AbortController()
    void load(url, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, data })
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setResult({ key, error: inventoryError(error) })
      })
    return () => controller.abort()
  }, [key, url, load])
  const error = result?.key === key ? result.error : undefined
  return {
    data: result?.key === key ? result.data : undefined,
    error,
    loading: result?.key !== key,
    retry() {
      if (error) setAttempt((previous) => previous + 1)
    },
  }
}

const isoDay = (date: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
    date,
  )
async function debtTotals(url: string, signal: AbortSignal) {
  const debtors = await readPages<Debtor>(url, signal)
  const today = isoDay(new Date())
  const week = isoDay(new Date(Date.now() + 7 * 86_400_000))
  return debtors.reduce(
    (totals, debtor) => ({
      debt: totals.debt + debtor.debt,
      overdueDebt: totals.overdueDebt + debtor.overdueDebt,
      dueSoonCustomers:
        totals.dueSoonCustomers +
        (debtor.earliestDueDate &&
        debtor.earliestDueDate >= today &&
        debtor.earliestDueDate <= week
          ? 1
          : 0),
    }),
    { debt: 0, overdueDebt: 0, dueSoonCustomers: 0 },
  )
}

/** Review C3: Tổng quan và màn Công nợ dùng chung một cách tính, nên số luôn khớp nhau. */
export function useOwnerDebtTotals(
  storeId?: number | string,
  revision = 0,
) {
  const scope =
    storeId === undefined || storeId === '' ? '' : `?storeId=${storeId}`
  return useTotals('/receivables/customers' + scope, debtTotals, revision)
}
