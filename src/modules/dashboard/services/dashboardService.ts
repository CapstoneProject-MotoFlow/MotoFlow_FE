/**
 * File: modules/dashboard/services/dashboardService.ts
 * Loại: THÀNH PHẦN / XỬ LÝ HỖ TRỢ — không phải màn hình độc lập.
 * Công dụng: Tải và ghép dữ liệu dashboard; Admin lấy tài khoản/cửa hàng/lịch sử, luồng nghiệp vụ lấy sản phẩm và dữ liệu cần thiết theo role.
 */
import axiosClient from '../../../shared/api/axiosClient'
import type {
  DashboardAccount,
  DashboardData,
  DashboardProduct,
  DashboardStore,
  PermissionHistoryItem,
} from '../types/dashboardTypes'
import { fetchPermissionHistory } from '../../../shared/api/permissionHistoryApi'

type ProductPage = {
  items: DashboardProduct[]
  totalItems: number
  page: number
  size: number
}

export async function loadDashboard(role: string): Promise<DashboardData> {
  if (role === 'ADMIN') return loadAdminDashboard()
  // Owner: tổng quan không dùng số liệu này; ô tìm phụ tùng gọi API khi gõ (searchOwnerProducts).
  if (role === 'OWNER')
    return {
      accounts: [],
      stores: [],
      products: [],
      productCount: 0,
      permissionHistory: [],
    }

  const productsResponse = await axiosClient.get<ProductPage>('/products', {
    params: { page: 0, size: 8 },
  })

  return {
    accounts: [],
    stores: [],
    products: productsResponse.data.items,
    productCount: productsResponse.data.totalItems,
    permissionHistory: [],
  }
}

export async function searchOwnerProducts(q: string, signal: AbortSignal) {
  const { data } = await axiosClient.get<ProductPage>('/products', {
    params: { q, size: 10 },
    signal,
  })
  return data.items
}

async function loadAdminDashboard(): Promise<DashboardData> {
  const [accountsResponse, storesResponse] = await Promise.all([
    axiosClient.get<DashboardAccount[]>('/accounts'),
    axiosClient.get<DashboardStore[]>('/stores'),
  ])
  const accounts = accountsResponse.data
  const history: PermissionHistoryItem[] = []

  // The existing API exposes permission history per account, so load it in small batches.
  for (let start = 0; start < accounts.length; start += 6) {
    const batch = accounts.slice(start, start + 6)
    const results = await Promise.all(
      batch.map(async (account) => {
        try {
          const entries = await fetchPermissionHistory(account.id)
          return entries.map((entry) => ({ ...entry, accountId: account.id }))
        } catch {
          return []
        }
      }),
    )
    history.push(...results.flat())
  }

  history.sort((left, right) => right.changedAt.localeCompare(left.changedAt))

  return {
    accounts,
    stores: storesResponse.data,
    products: [],
    productCount: 0,
    permissionHistory: history,
  }
}
