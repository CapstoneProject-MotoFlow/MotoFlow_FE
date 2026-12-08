/**
 * File: modules/sales/einvoiceBuyer.ts
 * Loại: XỬ LÝ HỖ TRỢ (hàm thuần) — không phải màn hình độc lập.
 * Công dụng: Chuẩn hóa và kiểm tra thông tin người mua cho HĐĐT, đúng luật của BE (PUT /sales-orders/{id}/einvoice).
 */
import type {
  EInvoiceBuyerInput,
  EInvoiceExport,
  EInvoiceField,
} from './einvoiceApi'

export type EInvoiceBuyerErrors = Partial<
  Record<EInvoiceField | 'reason', string>
>

/** Nhãn tiếng Việt của các ô người mua, dùng trong file Excel và form. */
export const einvoiceFieldLabels: Record<EInvoiceField, string> = {
  name: 'Tên đơn vị mua',
  taxCode: 'Mã số thuế',
  address: 'Địa chỉ',
  contact: 'Họ tên người mua hàng',
  phone: 'Số điện thoại',
  email: 'Email nhận hóa đơn',
}

const taxCodePattern = /^([0-9]{10}(-?[0-9]{3})?|[0-9]{12})$/
const phonePattern = /^[0-9+ ]{8,20}$/
// Giống BE (@Email của Hibernate): chấp nhận cả miền không có dấu chấm như ketoan@localhost.
const emailPattern = /^[^\s@]+@[^\s@]+$/

/**
 * normalizeTaxCode: cắt khoảng trắng; đúng 13 chữ số thì chèn "-" sau chữ số thứ 10 (0123456789001 → 0123456789-001).
 * Trống trả ''. Giá trị khác giữ nguyên (đã trim) để báo lỗi.
 */
export function normalizeTaxCode(value: string | null | undefined) {
  const text = (value ?? '').trim()
  if (!text) return ''
  return /^[0-9]{13}$/.test(text)
    ? text.slice(0, 10) + '-' + text.slice(10)
    : text
}

/**
 * validateEInvoiceBuyer: trả lỗi theo từng ô (rỗng nghĩa là hợp lệ). Câu báo khớp với BE.
 * Các ô không bắt buộc (contact, phone, email) chỉ kiểm tra khi có nhập.
 */
export function validateEInvoiceBuyer(input: {
  name?: string | null
  taxCode?: string | null
  address?: string | null
  contact?: string | null
  phone?: string | null
  email?: string | null
  reason?: string | null
}): EInvoiceBuyerErrors {
  const errors: EInvoiceBuyerErrors = {}
  const name = (input.name ?? '').trim()
  const taxCode = normalizeTaxCode(input.taxCode)
  const address = (input.address ?? '').trim()
  const contact = (input.contact ?? '').trim()
  const phone = (input.phone ?? '').trim()
  const email = (input.email ?? '').trim()
  const reason = (input.reason ?? '').trim()

  if (!name) errors.name = 'Vui lòng nhập tên đơn vị mua.'
  else if (name.length > 400) errors.name = 'Tên đơn vị mua tối đa 400 ký tự.'

  if (!taxCode) errors.taxCode = 'Vui lòng nhập mã số thuế người mua.'
  else if (!taxCodePattern.test(taxCode))
    errors.taxCode =
      'Mã số thuế người mua gồm 10 chữ số, 13 chữ số (có dấu - sau chữ số thứ 10) hoặc 12 chữ số.'

  if (!address) errors.address = 'Vui lòng nhập địa chỉ người mua.'
  else if (address.length > 500) errors.address = 'Địa chỉ tối đa 500 ký tự.'

  if (contact.length > 100)
    errors.contact = 'Họ tên người mua hàng tối đa 100 ký tự.'

  if (phone && !phonePattern.test(phone))
    errors.phone = 'Số điện thoại gồm 8–20 chữ số.'

  if (email) {
    if (!emailPattern.test(email)) errors.email = 'Email không đúng định dạng.'
    else if (email.length > 100) errors.email = 'Email tối đa 100 ký tự.'
  }

  if (reason.length > 500) errors.reason = 'Lý do tối đa 500 ký tự.'

  return errors
}

/** Lý do khóa nút xuất HĐĐT khi đơn đang có yêu cầu điều chỉnh chưa áp dụng. */
export const einvoiceOpenCorrectionReason =
  'Đơn đang có yêu cầu điều chỉnh chưa áp dụng. Xử lý xong yêu cầu đó rồi mới xuất HĐĐT.'

/**
 * buildBuyerBody: body gửi PUT. Cắt khoảng trắng, chuẩn hóa MST; ô không bắt buộc để trống thì bỏ (undefined);
 * reason chỉ gửi khi đơn đã xuất rồi (exported) và có nhập.
 */
export function buildBuyerBody(
  buyer: {
    name: string
    taxCode: string
    address: string
    contact: string
    phone: string
    email: string
  },
  reason: string,
  exported: boolean,
): EInvoiceBuyerInput {
  return {
    name: buyer.name.trim(),
    taxCode: normalizeTaxCode(buyer.taxCode),
    address: buyer.address.trim(),
    contact: buyer.contact.trim() || undefined,
    phone: buyer.phone.trim() || undefined,
    email: buyer.email.trim() || undefined,
    reason: exported ? reason.trim() || undefined : undefined,
  }
}

/** saveResultMessage: câu thông báo sau khi lưu (counted=false: chỉ tải lại file) và câu cảnh báo (nếu có). */
export function saveResultMessage(
  saved: Pick<EInvoiceExport, 'counted' | 'warning'>,
) {
  return {
    message: saved.counted
      ? 'Đã lưu và tải file HĐĐT.'
      : 'Không có thông tin nào thay đổi, chỉ tải lại file.',
    warning: saved.warning,
  }
}

/** Ghi chú "điền sẵn" chỉ hiện khi BE điền sẵn và có ít nhất một ô người mua có dữ liệu (đơn khách lẻ để trống thì không hiện). */
export function hasPrefilledBuyer(data: {
  prefilled: boolean
  buyer: Record<string, string | null | undefined>
}) {
  return (
    data.prefilled &&
    Object.values(data.buyer).some((value) => !!value && value.trim() !== '')
  )
}

/** markTouched: đánh dấu ô đã rời khi người dùng có sửa nó; ô chỉ bị focus/blur (không sửa) thì không tính. */
export function markTouched<K extends string>(
  touched: Partial<Record<K, boolean>>,
  dirty: Partial<Record<K, boolean>>,
  key: K,
): Partial<Record<K, boolean>> {
  return dirty[key] && !touched[key] ? { ...touched, [key]: true } : touched
}

/** errorToShow: lỗi tự kiểm chỉ hiện sau khi ô đã được rời (có sửa) hoặc sau lần bấm Lưu đầu tiên. */
export function errorToShow(
  message: string | undefined,
  state: { attempted: boolean; touched: boolean },
) {
  return state.attempted || state.touched ? message : undefined
}
