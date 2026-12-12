/**
 * Nhãn loại phiếu, chiều nhập / xuất và đường dẫn màn nghiệp vụ gốc của phiếu kho (dùng chung với StockDocumentsPage).
 */
export const kindLabels: Record<string, string> = {
  SALE: 'Xuất bán',
  SUPPLIER_RECEIPT: 'Nhập nhà cung cấp',
  SUPPLIER_RETURN: 'Trả nhà cung cấp',
  TRANSFER_DISPATCH: 'Xuất điều chuyển',
  TRANSFER_RECEIPT: 'Nhận điều chuyển',
  TRANSFER_RETURN: 'Nhận hàng trả về kho nguồn',
  TRANSFER_EXCESS_DISPATCH: 'Xuất hàng thừa điều chuyển',
  ADJUSTMENT: 'Điều chỉnh tồn',
  STOCK_COUNT: 'Kiểm kê',
  TRANSFER_WRONG_ITEM: 'Hàng giao sai điều chuyển',
  TRANSFER_SHORT_RETURNED: 'Hàng thiếu trả lại kho gửi',
  TRANSFER_RECEIPT_CORRECTED: 'Sửa số nhận điều chuyển',
}
export const inKinds = [
  'SUPPLIER_RECEIPT',
  'TRANSFER_RECEIPT',
  'TRANSFER_RETURN',
  'TRANSFER_WRONG_ITEM',
  'TRANSFER_SHORT_RETURNED',
  'TRANSFER_RECEIPT_CORRECTED',
  'ADJUSTMENT',
  'STOCK_COUNT',
]
export const outKinds = [
  'SALE',
  'SUPPLIER_RETURN',
  'TRANSFER_DISPATCH',
  'TRANSFER_EXCESS_DISPATCH',
  'TRANSFER_WRONG_ITEM',
  'TRANSFER_RECEIPT_CORRECTED',
  'ADJUSTMENT',
  'STOCK_COUNT',
]

/** Màn nghiệp vụ gốc của phiếu; null khi vai trò không mở được màn đó. */
export function stockDocumentSource(
  row: {
    sourceType: string
    sourceId: number
    kind: string
    transferOrderId: number | null
    discrepancyReceiptId?: number | null
  },
  role: string,
): string | null {
  const staff = role === 'STAFF'
  switch (row.sourceType) {
    case 'SALES_ORDER':
      // Review #73 (73-5): Staff chỉ mở được đơn mình được giao lấy hàng (BE trả 403 với đơn khác).
      return staff ? null : '/sales-orders/' + row.sourceId
    case 'GOODS_RECEIPT_NOTE':
      return row.transferOrderId != null
        ? '/transfer-orders/' +
            row.transferOrderId +
            '/receipts/' +
            row.sourceId
        : '/goods-receipt-notes/' + row.sourceId
    case 'TRANSFER_ORDER':
      return '/transfer-orders/' + row.sourceId
    case 'STOCK_COUNT':
      return '/stock-counts/' + row.sourceId
    case 'ADJUSTMENT_REQUEST':
      return staff ? null : '/adjustments/' + row.sourceId
    case 'DISCREPANCY_RESOLUTION_EVENT':
      // Phiếu điều chuyển (BE #163) mở màn lệnh điều chuyển, như mọi phiếu điều chuyển.
      if (row.transferOrderId != null)
        return '/transfer-orders/' + row.transferOrderId
      // Review #73 (73-5): mở thẳng màn xử lý sai lệch của phiếu nhập gốc.
      return staff
        ? null
        : row.discrepancyReceiptId != null
          ? '/supplier-discrepancies?receipt=' + row.discrepancyReceiptId
          : '/supplier-discrepancies'
    default:
      return null
  }
}
