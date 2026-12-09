/**
 * File: modules/stores/services/storeService.ts
 * Loại: THÀNH PHẦN / XỬ LÝ HỖ TRỢ — không phải màn hình độc lập.
 * Công dụng: Kiểu payload và API danh sách/lưu cửa hàng, chọn tạo mới/sao chép/cập nhật theo thao tác.
 */
import axiosClient from '../../../shared/api/axiosClient'
import type { DashboardStore } from '../../../shared/types/store'

export type StorePayload = {
  storeName: string
  address: string
  phone: string
  businessLocationCode?: string | null
  central: boolean
  status?: DashboardStore['status']
}

export async function listStores(params?: {
  q?: string
  status?: string
  central?: boolean
}) {
  return (await axiosClient.get<DashboardStore[]>('/stores', { params })).data
}
export async function saveStoreRequest(
  id: number | null,
  payload: StorePayload,
) {
  if (id !== null)
    return (await axiosClient.put<DashboardStore>(`/stores/${id}`, payload))
      .data
  return (await axiosClient.post<DashboardStore>('/stores', payload)).data
}

export async function setStoreOwnerManager(id: number, ownerId: number | null) {
  return (
    await axiosClient.put<DashboardStore>(`/stores/${id}/owner-manager`, {
      ownerId,
    })
  ).data
}
