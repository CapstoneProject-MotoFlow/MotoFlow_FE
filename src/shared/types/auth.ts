/**
 * File: shared/types/auth.ts
 * Loại: THÀNH PHẦN / XỬ LÝ HỖ TRỢ — không phải màn hình độc lập.
 * Công dụng: AuthUser và LoginResponse. Type chỉ giúp kiểm tra lúc phát triển, không tự xác minh JSON lúc chạy.
 */
export type AuthUser = {
  id?: number
  username: string
  fullName?: string
  phone?: string | null
  email?: string | null
  role?: string
  storeId?: number | null
  storeName?: string | null
  central: boolean
  permissions?: string[]
  status?: string | null
  state?: string | null
  lastLoginAt?: string | null
  createdAt?: string | null
  mustChangePassword?: boolean
}

export type LoginResponse = {
  accessToken: string
  user: AuthUser
}
