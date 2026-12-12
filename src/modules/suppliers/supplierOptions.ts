/**
 * File: modules/suppliers/supplierOptions.ts
 * Loại: XỬ LÝ HỖ TRỢ — thuần TypeScript, không phụ thuộc React (để test bằng node).
 * Công dụng: tham số và danh sách lựa chọn của GET /suppliers/options (ô lọc nhà cung cấp của Owner và BM).
 */
export type SupplierOption = {
  id: number
  supplierName: string
  status: 'ACTIVE' | 'INACTIVE'
}

export function supplierOptionParams(query: string) {
  return { q: query.trim() || undefined, size: 20 }
}

export function supplierOptionLabel(option: SupplierOption) {
  return option.status === 'INACTIVE'
    ? `${option.supplierName} (Ngừng giao dịch)`
    : option.supplierName
}

/** Gộp các NCC đã từng hiện trong ô lọc, giữ bản mới nhất của từng NCC. */
export function rememberSupplierOptions(
  known: SupplierOption[],
  found: SupplierOption[],
) {
  const byId = new Map(known.map((option) => [option.id, option]))
  for (const option of found) byId.set(option.id, option)
  return [...byId.values()]
}

/**
 * Kết quả tìm mới, cộng thêm NCC đang chọn nếu kết quả không có: ô lọc vẫn hiện đúng tên đã chọn.
 */
export function supplierChoices(
  found: SupplierOption[],
  known: SupplierOption[],
  selectedId: string,
) {
  const selected = known.find((option) => String(option.id) === selectedId)
  if (!selected || found.some((option) => option.id === selected.id))
    return found
  return [...found, selected]
}
