/**
 * File: shared/api/axiosClient.ts
 * Loại: THÀNH PHẦN / XỬ LÝ HỖ TRỢ — không phải màn hình độc lập.
 * Công dụng: Axios cấu hình /api/v1, gửi cookie/token, gắn Authorization và xử lý 401 bằng refresh rồi thử lại request một lần. refreshClient tách riêng để không tự gọi interceptor lặp; pendingRefresh gom request trong tab, Web Locks tuần tự refresh giữa tab khi trình duyệt hỗ trợ.
 */
import axios, { type InternalAxiosRequestConfig } from 'axios'
import { getAccessToken, setAccessToken, clearAccessToken } from './accessToken'
import type { LoginResponse } from '../types/auth'
// Local dev leaves this unset and uses the Vite proxy. Cloudflare Pages sets the full API root.
const configured = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '')
const apiBaseUrl = configured && configured.length > 0 ? configured : '/api/v1'
const axiosClient = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})
// Separate transport avoids recursively intercepting refresh failures.
const refreshClient = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
})
let pendingRefresh: Promise<LoginResponse> | null = null
/** refreshSession: Làm mới access token qua cookie, gom request trong tab và tuần tự hóa giữa tab bằng Web Locks khi có hỗ trợ. */
export function refreshSession() {
  if (!pendingRefresh)
    pendingRefresh = Promise.resolve(
      navigator.locks
        ? navigator.locks.request('motoflow-refresh', () =>
            refreshClient.post<LoginResponse>('/auth/refresh'),
          )
        : refreshClient.post<LoginResponse>('/auth/refresh'),
    )
      .then((response) => {
        setAccessToken(response.data.accessToken)
        return response.data
      })
      .catch((error) => {
        // Network failures and server outages do not prove that the session expired.
        if (
          axios.isAxiosError(error) &&
          [401, 403].includes(error.response?.status ?? 0)
        ) {
          clearAccessToken()
          // Trang đăng nhập hiện đúng lý do (MSG06 hết phiên, MSG10 khóa tài khoản…) khi BE có gửi.
          const message = error.response?.data?.message
          window.dispatchEvent(
            new CustomEvent('auth-session-expired', {
              detail: typeof message === 'string' ? message : undefined,
            }),
          )
        }
        throw error
      })
      .finally(() => {
        pendingRefresh = null
      })
  return pendingRefresh
}
axiosClient.interceptors.request.use((config) => {
  const token = getAccessToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})
axiosClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config as
      | (InternalAxiosRequestConfig & {
          _retried?: boolean
          _readRetries?: number
        })
      | undefined
    const status = error.response?.status
    if (
      config?.method === 'get' &&
      !config.signal?.aborted &&
      (error.code === 'ERR_NETWORK' || [502, 503, 504].includes(status)) &&
      (config._readRetries ?? 0) < 2
    ) {
      const retries = (config._readRetries ?? 0) + 1
      config._readRetries = retries
      await new Promise<void>((resolve) =>
        setTimeout(resolve, retries === 1 ? 250 : 750),
      )
      if (config.signal?.aborted) throw error
      return axiosClient(config)
    }
    if (
      status !== 401 ||
      !config ||
      config._retried ||
      /\/auth\/(login|refresh|logout)(\?|$)/.test(config.url || '')
    )
      throw error
    config._retried = true
    const sent = config.headers.Authorization
    const current = getAccessToken()
    // A concurrent request may already have refreshed the token.
    const token =
      current && sent !== `Bearer ${current}`
        ? current
        : (await refreshSession()).accessToken
    config.headers.Authorization = `Bearer ${token}`
    return axiosClient(config)
  },
)
export default axiosClient
