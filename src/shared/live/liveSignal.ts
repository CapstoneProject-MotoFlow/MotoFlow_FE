/**
 * File: shared/live/liveSignal.ts
 * Loại: THÀNH PHẦN / XỬ LÝ HỖ TRỢ — không phải màn hình độc lập.
 * Công dụng: Tín hiệu "dữ liệu có thể đã đổi" dùng chung; tạm giữ khi có popup đang mở và gửi một lần khi popup đóng.
 */
// Internal target, not window, so the module also runs in node tests.
const target = new EventTarget()
const EVENT = 'live-changed'
const PAUSE = 'live-pause'
let holds = 0
let pending = false

/** Sends the signal now, or once the last hold is released. */
export function emitLiveChanged(): void {
  if (holds > 0) {
    pending = true
    return
  }
  target.dispatchEvent(new Event(EVENT))
}

/** Holds the signal; returns release (calling release twice is a no-op). */
export function holdLiveReload(): () => void {
  holds++
  if (holds === 1) target.dispatchEvent(new Event(PAUSE))
  let released = false
  return () => {
    if (released) return
    released = true
    holds = Math.max(0, holds - 1)
    if (holds === 0 && pending) {
      pending = false
      target.dispatchEvent(new Event(EVENT))
    }
  }
}

/** Discard a late response if editing starts during the debounce or request.
 * When the last editor releases its hold, fetch the current data once. */
export function scheduleQuietRefresh(
  refresh: (signal: AbortSignal) => void | Promise<void>,
  delay = 200,
) {
  const controller = new AbortController()
  const stop = () => {
    clearTimeout(timer)
    controller.abort()
    target.removeEventListener(PAUSE, pause)
  }
  const pause = () => {
    pending = true
    stop()
  }
  const timer = setTimeout(async () => {
    try {
      await refresh(controller.signal)
    } finally {
      target.removeEventListener(PAUSE, pause)
    }
  }, delay)
  if (holds > 0) pause()
  else target.addEventListener(PAUSE, pause)
  return stop
}

export function subscribeLiveChanged(listener: () => void): () => void {
  target.addEventListener(EVENT, listener)
  return () => target.removeEventListener(EVENT, listener)
}
