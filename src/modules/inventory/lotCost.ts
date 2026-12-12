/**
 * File: modules/inventory/lotCost.ts
 * Loại: XỬ LÝ HỖ TRỢ — thuần TypeScript, không phụ thuộc React (để test bằng node).
 * Công dụng: chữ của ô "Giá vốn lô" trong danh sách lô (Owner).
 */
export function lotCostText(
  price: number | null,
  format: (value: number) => string,
) {
  return price == null ? 'Chưa có giá vốn' : format(price)
}
