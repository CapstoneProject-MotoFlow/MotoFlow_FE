import { useEffect, useEffectEvent, useState } from 'react'

type RequestState<T> = {
  key: string
  data?: T
  error: string
}

/** Loads one page resource and hides a previous key's result while the next key is pending. */
export function usePageRequest<T>(
  key: string,
  load: (signal: AbortSignal) => Promise<T>,
  errorMessage: (error: unknown) => string,
  enabled = true,
  debounceMs = 0,
) {
  const [state, setState] = useState<RequestState<T>>({ key, error: '' })
  if (state.key !== key) setState({ key, error: '' })
  const run = useEffectEvent(load)
  const describeError = useEffectEvent(errorMessage)

  useEffect(() => {
    if (!enabled) return
    let active = true
    const controller = new AbortController()
    const start = () => run(controller.signal)
      .then((data) => {
        if (active) setState({ key, data, error: '' })
      })
      .catch((error: unknown) => {
        if (active) setState({ key, error: describeError(error) })
      })
    const timer = debounceMs ? setTimeout(start, debounceMs) : undefined
    if (!debounceMs) void start()
    return () => {
      active = false
      controller.abort()
      if (timer !== undefined) clearTimeout(timer)
    }
  }, [enabled, key, debounceMs])

  const current = enabled && state.key === key ? state : null
  return {
    data: current?.data,
    error: current?.error ?? '',
    loading: enabled && current?.data === undefined && !current?.error,
  }
}
