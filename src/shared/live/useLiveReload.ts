/**
 * File: shared/live/useLiveReload.ts
 * Loại: THÀNH PHẦN / XỬ LÝ HỖ TRỢ — không phải màn hình độc lập.
 * Công dụng: Hook cho màn hình nhận tín hiệu làm mới ngầm, và hook tạm giữ tín hiệu khi popup đang mở.
 */
import { useEffect, useEffectEvent, useLayoutEffect } from 'react'
import { holdLiveReload, scheduleQuietRefresh, subscribeLiveChanged } from './liveSignal'

/** Calls onChange on each live signal while enabled. */
export function useLiveReload(onChange: () => void, enabled = true) {
  const handle = useEffectEvent(onChange)
  useEffect(() => {
    if (!enabled) return
    return subscribeLiveChanged(() => handle())
  }, [enabled])
}

/** Holds live reloads while active (e.g. while a dialog is open). */
export function useLiveReloadPause(active = true) {
  useLayoutEffect(() => (active ? holdLiveReload() : undefined), [active])
}

/** On each live signal while enabled, calls refresh 200 ms later with an AbortSignal; a newer signal or unmount aborts it. */
export function useQuietRefresh(
  refresh: (signal: AbortSignal) => void | Promise<void>,
  enabled: boolean,
  resourceKey?: string,
) {
  const run = useEffectEvent(refresh)
  useEffect(() => {
    if (!enabled) return
    let cancel: (() => void) | undefined
    const unsubscribe = subscribeLiveChanged(() => {
      cancel?.()
      cancel = scheduleQuietRefresh((signal) => run(signal))
    })
    return () => {
      unsubscribe()
      cancel?.()
    }
  }, [enabled, resourceKey])
}
