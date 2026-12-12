/**
 * File: modules/dashboard/pages/DashboardPage.tsx
 * Loại: MÀN HÌNH — Trang chủ / tổng quan Admin và Owner.
 * Đường dẫn: /dashboard.
 * Công dụng: Điều phối dữ liệu và nội dung dashboard theo role phù hợp; ô tìm kiếm và các khối tổng quan.
 */
import '../dashboard.css'
import { useNavigate } from 'react-router-dom'
import OwnerOverview from '../../owner/pages/OwnerOverview'
import HeaderSearch from '../../../shared/ui/HeaderSearch'
import { useEffect, useState } from 'react'
import { useAuth } from '../../../shared/hooks/useAuth'
import {
  loadDashboard,
  searchOwnerProducts,
} from '../services/dashboardService'
import type { DashboardData, DashboardProduct } from '../types/dashboardTypes'
import AdminDashboardOverview from '../components/AdminDashboardOverview'
import BusinessOverview from '../components/BusinessOverview'
import { roleLabel } from '../../../shared/utils/roles'

/** DashboardPage: Điều phối dữ liệu và nội dung dashboard theo role phù hợp; ô tìm kiếm và các khối tổng quan. */
export default function DashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const role = user?.role || 'STAFF'
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedAccount, setSelectedAccount] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [productQuery, setProductQuery] = useState('')
  const [productHits, setProductHits] = useState<{
    q: string
    items: DashboardProduct[]
  }>()
  const trimmedQuery = productQuery.trim()
  useEffect(() => {
    if (role !== 'OWNER' || !trimmedQuery) return
    const controller = new AbortController()
    // Debounce 300 ms; kết quả của lần gõ cũ bị hủy để không ghi đè.
    const timer = setTimeout(() => {
      searchOwnerProducts(trimmedQuery, controller.signal)
        .then((items) => {
          if (!controller.signal.aborted)
            setProductHits({ q: trimmedQuery, items })
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setProductHits({ q: trimmedQuery, items: [] })
        })
    }, 300)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [role, trimmedQuery])
  const ownerSearching = !!trimmedQuery && productHits?.q !== trimmedQuery
  const ownerProducts = productHits?.q === trimmedQuery ? productHits.items : []
  useEffect(() => {
    let mounted = true
    setLoading(true)
    loadDashboard(role)
      .then((result) => {
        if (mounted) setData(result)
      })
      .catch(() => {
        if (mounted)
          setError(
            'Không tải được dữ liệu. Vui lòng thử lại sau hoặc báo quản trị viên.',
          )
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [role])
  const searchItems =
    role === 'ADMIN'
      ? (data?.accounts || []).map((item) => ({
          id: item.id,
          label: item.fullName,
          meta: item.username,
          select: () => {
            setSelectedAccount(item.id)
            window.requestAnimationFrame(() =>
              document
                .getElementById(`account-${item.id}`)
                ?.scrollIntoView({ block: 'center' }),
            )
          },
        }))
      : (role === 'OWNER' ? ownerProducts : data?.products || []).map(
          (item) => ({
            id: item.id,
            label: item.partName,
            meta: item.sku,
            select: () => {
              if (role === 'OWNER') {
                navigate('/owner/products?sku=' + encodeURIComponent(item.sku))
                return
              }
              const row = document.getElementById(`product-${item.id}`)
              row?.scrollIntoView({ block: 'center' })
              row?.focus()
            },
          }),
        )
  const greetingName = (user?.fullName || user?.username || '')
    .trim()
    .split(/\s+/)
    .at(-1)
  return (
    <>
      <HeaderSearch
        loading={role === 'OWNER' ? ownerSearching : loading}
        onQueryChange={role === 'OWNER' ? setProductQuery : undefined}
        placeholder={
          role === 'ADMIN'
            ? 'Tìm tài khoản theo tên đăng nhập, họ tên…'
            : 'Tìm phụ tùng theo SKU, tên…'
        }
        items={searchItems}
        onClear={() => setSelectedAccount(null)}
      />
      <main
        className={
          role === 'OWNER'
            ? 'dashboard-content owner-content'
            : 'dashboard-content'
        }
        id="overview"
      >
        {role !== 'OWNER' && (
          <>
            <h1 className="dashboard-greeting">Chào {greetingName}</h1>
            <p className="dashboard-role-caption">
              Tổng quan · {roleLabel(role, user?.central)}
            </p>
          </>
        )}
        {loading && role !== 'OWNER' && (
          <div className="dashboard-banner">Đang tải dữ liệu…</div>
        )}
        {error && (
          <div className="dashboard-banner error-banner" role="alert">
            {error}
          </div>
        )}
        {role === 'OWNER' ? (
          <OwnerOverview />
        ) : (
          !loading &&
          !error &&
          data &&
          (role === 'ADMIN' ? (
            <AdminDashboardOverview
              data={data}
              selectedAccount={selectedAccount}
              onClear={() => setSelectedAccount(null)}
            />
          ) : (
            <BusinessOverview data={data} user={user!} role={role} />
          ))
        )}
      </main>
    </>
  )
}
