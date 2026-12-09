/**
 * File: modules/profile/profileInfo.ts
 * Loại: XỬ LÝ HỖ TRỢ (hàm thuần) — không phải màn hình độc lập.
 * Công dụng: Nhãn trạng thái tài khoản và lấy thời điểm đăng nhập gần nhất cho màn Thông tin cá nhân.
 */
import type { Session } from '../../shared/types/session'

export type AccountProfile = {
  id: number
  username: string
  fullName: string
  phone: string | null
  email: string | null
  role: string
  storeId: number | null
  storeName: string | null
  central: boolean
  status: string
  state: string
  permissions: string[]
  mustChangePassword: boolean
  lastLoginAt: string | null
  createdAt: string
}

export type AccountStatusInfo = {
  label: string
  tone: 'active' | 'locked' | 'warn'
}

/** Nhãn và tông màu trạng thái tài khoản; tài khoản đang đăng nhập mặc định là đang hoạt động. */
export function accountStatusInfo(
  status?: string | null,
  state?: string | null,
): AccountStatusInfo {
  const key = (state || status || 'ACTIVE').toUpperCase()
  if (key === 'LOCKED') return { label: 'Đang khóa', tone: 'locked' }
  if (key === 'TEMPORARILY_LOCKED')
    return { label: 'Khóa tạm thời', tone: 'warn' }
  if (key === 'INACTIVE') return { label: 'Ngừng hoạt động', tone: 'locked' }
  return { label: 'Đang hoạt động', tone: 'active' }
}

/** Lấy thời điểm đăng nhập gần nhất từ danh sách phiên khi /accounts/me chưa có lastLoginAt. */
export function latestSessionSignIn(
  sessions: readonly Session[],
): string | null {
  const current = sessions.find((session) => session.current)
  return current?.signedInAt ?? sessions[0]?.signedInAt ?? null
}
