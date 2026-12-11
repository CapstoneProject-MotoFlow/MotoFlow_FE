/**
 * File: app/layouts/BusinessSidebarNav.tsx
 * Loại: THÀNH PHẦN / XỬ LÝ HỖ TRỢ — không phải màn hình độc lập.
 * Công dụng: Dựng menu nghiệp vụ dạng nhóm mở/đóng; lọc mục theo quyền; xử lý mục chưa có màn nghiệp vụ hoàn chỉnh.
 */
import { canEditCatalog as hasCatalogPermission } from '../../shared/utils/roles'
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Icon, { type IconName } from '../../shared/ui/Icon'
import { ownerNavigation as ownerItems, type NavItem } from './ownerNavigation'
import { branchManagerNavigation } from './branchManagerNavigation'
import { useAuth } from '../../shared/hooks/useAuth'
const groups: { label: string; icon: IconName; labels: string[] }[] = [
  {
    label: 'Bán hàng',
    icon: 'receipt',
    labels: ['Đơn bán', 'Đơn chưa đáp ứng đủ', 'Khách hàng'],
  },
  {
    // IT-FE05-64 (11/12): danh sách phiếu nhập NCC trước đây không có đường vào từ menu.
    label: 'Nhập hàng',
    icon: 'clipboard',
    labels: ['Đơn nhập hàng', 'Phiếu nhập hàng'],
  },
  {
    label: 'Điều chuyển',
    icon: 'transfer',
    labels: ['Yêu cầu bổ sung', 'Lệnh điều chuyển'],
  },
  {
    label: 'Kho hàng',
    icon: 'box',
    labels: [
      'Tồn kho',
      'Lịch sử xuất nhập',
      'Phiếu xuất nhập',
      'Lô hàng',
      'Tồn kho theo ngày',
      'Kỳ kho',
      'Kiểm kê',
    ],
  },
  {
    label: 'Chứng từ',
    icon: 'document',
    labels: ['Tra cứu chứng từ', 'Yêu cầu điều chỉnh'],
  },
  {
    label: 'Báo cáo',
    icon: 'chart',
    labels: [
      'Báo cáo bán hàng',
      'Báo cáo kho hàng',
      'Lợi nhuận',
      'Thuế ước tính',
      'Xuất dữ liệu kế toán',
    ],
  },
  {
    label: 'Giá bán',
    icon: 'tag',
    labels: ['Bảng giá', 'Quy tắc giá', 'Quyền danh mục và giá'],
  },
  {
    label: 'Danh mục',
    icon: 'tool',
    labels: ['Phụ tùng', 'Nhóm phụ tùng', 'Dòng xe', 'Nhà cung cấp'],
  },
]
/** PM 22/11: "Tạo đơn bán" là mục riêng trên sidebar (BM + Owner), không nằm trong nhóm Bán hàng. */
const createSalesOrderHref = '/sales-orders/new'

/** BusinessSidebarNav: Dựng menu nghiệp vụ dạng nhóm mở/đóng; lọc mục theo quyền; xử lý mục chưa có màn nghiệp vụ hoàn chỉnh. */
export default function BusinessSidebarNav({
  owner,
  collapsed,
  onNotice,
}: {
  owner: boolean
  collapsed: boolean
  onNotice: (message: string) => void
}) {
  const { user } = useAuth()
  const canEditCatalog = hasCatalogPermission(user)
  // Review C4: mục chưa có màn (pending) không hiện trên menu, tránh bấm vào "không có gì".
  const ownerNavigation: NavItem[] = (
    owner
      ? ownerItems
      : [
          ...branchManagerNavigation,
          ...(canEditCatalog
            ? [
                {
                  label: 'Nhóm phụ tùng',
                  href: '/branch-manager/categories',
                  icon: 'tool' as const,
                },
                {
                  label: 'Dòng xe',
                  href: '/branch-manager/vehicles',
                  icon: 'tool' as const,
                },
              ]
            : []),
        ]
  ).filter((item) => !item.pending)
  const availableGroups = groups.map((group) => ({
    ...group,
    labels: group.labels.filter((label) =>
      ownerNavigation.some((item) => item.label === label),
    ),
  }))
  const location = useLocation()
  const active = (href: string) =>
    href.includes('?')
      ? location.pathname + location.search === href
      : href.includes('#')
      ? location.pathname + location.hash === href
      : location.pathname === href ||
        (href !== '/owner/inventory' &&
          href !== '/inventory' &&
          // Tạo đơn bán là mục riêng trên sidebar, không làm sáng mục Đơn bán.
          location.pathname !== createSalesOrderHref &&
          location.pathname.startsWith(href + '/'))
  // Review C5: chỉ mở một nhóm mỗi lúc (accordion) để menu không bị đẩy xuống dưới thẻ phạm vi.
  const [open, setOpen] = useState<string[]>(() => {
    const current = availableGroups.find((group) =>
      ownerNavigation.some(
        (item) => group.labels.includes(item.label) && active(item.href),
      ),
    )
    return current ? [current.label] : []
  })
  const find = (label: string) =>
    ownerNavigation.find((item) => item.label === label)
  function link(item: NavItem | undefined, child = false) {
    if (!item) return null
    return (
      <Link
        key={item.href}
        to={item.href}
        title={collapsed ? item.label : undefined}
        className={`sidebar-link${child ? ' owner-child-link' : ''}${active(item.href) ? ' is-active' : ''}`}
        onClick={(event) => {
          if (item.pending) {
            event.preventDefault()
            onNotice(`${item.label}: chưa có dữ liệu hiển thị.`)
          }
        }}
      >
        {!child && <Icon name={item.icon} />}
        {!collapsed && <span>{item.label}</span>}
      </Link>
    )
  }
  function group(label: string) {
    const entry = availableGroups.find((item) => item.label === label)!
    if (!entry.labels.length) return null
    if (entry.labels.length === 1) return link(find(entry.labels[0]))
    const expanded = open.includes(label)
    return (
      <div key={label} className="owner-nav-group">
        <button
          type="button"
          className={
            'sidebar-link owner-group-toggle' + (expanded ? ' is-open' : '')
          }
          title={collapsed ? label : undefined}
          aria-expanded={expanded && !collapsed}
          aria-controls={`owner-nav-${entry.icon}`}
          onClick={() => setOpen((old) => (old.includes(label) ? [] : [label]))}
        >
          <Icon name={entry.icon} />
          {!collapsed && (
            <>
              <span>{label}</span>
              <svg
                className={
                  expanded ? 'owner-nav-caret expanded' : 'owner-nav-caret'
                }
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="m5 7 5 5 5-5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </>
          )}
        </button>
        {!collapsed && expanded && (
          <div id={`owner-nav-${entry.icon}`} className="owner-submenu">
            {entry.labels.map((name) => link(find(name), true))}
          </div>
        )}
      </div>
    )
  }
  return (
    <nav
      className="sidebar-nav owner-accordion"
      aria-label={
        owner ? 'Điều hướng chủ cửa hàng' : 'Điều hướng quản lý cửa hàng'
      }
    >
      {link({ label: 'Tổng quan', href: '/dashboard', icon: 'grid' })}
      {link(find('Thông báo'))}
      {link({
        label: 'Tạo đơn bán',
        href: createSalesOrderHref,
        icon: 'plus',
      })}
      {group('Bán hàng')}
      {link(find('Công nợ'))}
      {group('Nhập hàng')}
      {group('Điều chuyển')}
      {group('Kho hàng')}
      {group('Chứng từ')}
      {group('Báo cáo')}
      {owner ? group('Giá bán') : link(find('Bảng giá'))}
      {owner || canEditCatalog ? group('Danh mục') : link(find('Phụ tùng'))}
      {owner && link(find('Cửa hàng'))}
    </nav>
  )
}
