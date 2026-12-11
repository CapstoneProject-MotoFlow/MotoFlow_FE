/**
 * File: app/layouts/ownerNavigation.ts
 * Loại: THÀNH PHẦN / XỬ LÝ HỖ TRỢ — không phải màn hình độc lập.
 * Công dụng: Dữ liệu cấu hình menu Owner: nhãn, liên kết, nhóm, biểu tượng. Đây là cấu hình, không phải màn hình.
 */
import type { IconName } from '../../shared/ui/Icon'
export type NavItem = {
  label: string
  href: string
  icon: IconName
  group?: string
  pending?: boolean
}
export const ownerNavigation: NavItem[] = [
  { label: 'Thông báo', href: '/notifications', icon: 'bell' },
  {
    label: 'Đơn bán',
    href: '/sales-orders',
    icon: 'receipt',
    group: 'BÁN HÀNG',
  },
  { label: 'Đơn chưa đáp ứng đủ', href: '/unmet-demand', icon: 'clipboard' },
  { label: 'Khách hàng', href: '/owner/customers', icon: 'users' },
  {
    label: 'Công nợ',
    href: '/receivables',
    icon: 'wallet',
    group: 'CÔNG NỢ',
  },
  {
    label: 'Đơn nhập hàng',
    href: '/purchase-orders',
    icon: 'clipboard',
    group: 'NHẬP HÀNG',
  },
  {
    label: 'Phiếu nhập hàng',
    href: '/goods-receipt-notes',
    icon: 'clipboard',
    group: 'NHẬP HÀNG',
  },
  {
    label: 'Yêu cầu bổ sung',
    href: '/replenishment-requests',
    icon: 'transfer',
    group: 'ĐIỀU CHUYỂN',
  },
  {
    label: 'Lệnh điều chuyển',
    href: '/transfer-orders',
    icon: 'truck',
  },
  {
    label: 'Tồn kho',
    href: '/inventory',
    icon: 'box',
    group: 'KHO HÀNG',
  },
  {
    label: 'Lịch sử xuất nhập',
    href: '/inventory/movements',
    icon: 'clock',
  },
  // PM 23/11 (Q8): Quản lý phiếu xuất nhập cho Owner, BM, Staff.
  { label: 'Phiếu xuất nhập', href: '/stock-documents', icon: 'clipboard' },
  { label: 'Lô hàng', href: '/inventory/lots', icon: 'hourglass' },
  {
    label: 'Tồn kho theo ngày',
    href: '/inventory/past-date-stock',
    icon: 'calendar',
  },
  {
    label: 'Kỳ kho',
    href: '/inventory/periods',
    icon: 'calendar',
  },
  { label: 'Kiểm kê', href: '/stock-counts', icon: 'checklist' },
  {
    label: 'Tra cứu chứng từ',
    href: '/documents',
    icon: 'document',
    group: 'CHỨNG TỪ',
  },
  {
    label: 'Yêu cầu điều chỉnh',
    href: '/adjustments',
    icon: 'sliders',
  },
  {
    label: 'Báo cáo bán hàng',
    href: '/reports/sales',
    icon: 'chart',
    group: 'BÁO CÁO',
  },
  {
    label: 'Báo cáo kho hàng',
    href: '/reports/inventory',
    icon: 'scale',
  },
  { label: 'Lợi nhuận', href: '/reports/gross-margin', icon: 'coins' },
  {
    label: 'Thuế ước tính',
    href: '/reports/estimated-tax',
    icon: 'percent',
  },
  {
    label: 'Xuất dữ liệu kế toán',
    href: '/reports/accounting-export',
    icon: 'download',
  },
  {
    label: 'Bảng giá',
    href: '/pricing/retail-prices',
    icon: 'tag',
    group: 'GIÁ BÁN',
  },
  {
    label: 'Quy tắc giá',
    href: '/pricing/rules',
    icon: 'percent',
  },
  {
    label: 'Quyền danh mục và giá',
    href: '/owner/catalog-permissions',
    icon: 'shield',
  },
  {
    label: 'Phụ tùng',
    href: '/owner/products',
    icon: 'tool',
    group: 'DANH MỤC',
  },
  {
    label: 'Nhóm phụ tùng',
    href: '/owner/categories',
    icon: 'layers',
  },
  { label: 'Dòng xe', href: '/owner/vehicles', icon: 'bike' },
  { label: 'Nhà cung cấp', href: '/owner/suppliers', icon: 'truck' },
  { label: 'Cửa hàng', href: '/stores', icon: 'store', group: 'HỆ THỐNG' },
]
