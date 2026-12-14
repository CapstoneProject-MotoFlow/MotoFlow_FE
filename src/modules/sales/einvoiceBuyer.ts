/**
 * File: modules/sales/einvoiceBuyer.ts
 * Loại: XỬ LÝ HỖ TRỢ (hàm thuần) — không phải màn hình độc lập.
 * Công dụng: Chuẩn hóa và kiểm tra thông tin người mua cho HĐĐT, đúng luật của BE (PUT /sales-orders/{id}/einvoice).
 */
import type {
  EInvoiceBuyerInput,
  EInvoiceCause,
  EInvoiceData,
  EInvoiceExport,
  EInvoiceField,
  EInvoiceIndividualInput,
} from './einvoiceApi'

/** Tab loại người mua trong popup xuất HĐĐT: có MST (doanh nghiệp) hoặc cá nhân có tên. */
export type EInvoiceTab = 'COMPANY' | 'INDIVIDUAL'

/** Nhãn các tab; dùng chung cho popup và test. */
export const einvoiceTabLabels: Record<EInvoiceTab, string> = {
  COMPANY: 'Khách có MST',
  INDIVIDUAL: 'Cá nhân',
}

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
const phonePattern = /^(?=(?:[^0-9]*[0-9]){8})[0-9+ ]{8,20}$/
// Người mua cá nhân: số định danh 12 số hoặc MST cá nhân 10 số (không có đuôi -001).
const individualTaxCodePattern = /^([0-9]{10}|[0-9]{12})$/
// MST doanh nghiệp: 10 số hoặc 10 số kèm -000 đến -999 (chỉ dùng để mở đúng tab).
const companyTaxCodePattern = /^[0-9]{10}(-[0-9]{3})?$/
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

/**
 * validateIndividualBuyer: kiểm người mua cá nhân (PM 11/12). Chỉ bắt buộc họ tên; MST/số định danh chỉ kiểm khi có nhập
 * và chỉ trim (không chèn "-"). Câu báo khớp với BE (EInvoiceIndividualRequest).
 */
export function validateIndividualBuyer(input: {
  name?: string | null
  taxCode?: string | null
  address?: string | null
  phone?: string | null
  email?: string | null
  reason?: string | null
}): EInvoiceBuyerErrors {
  const errors: EInvoiceBuyerErrors = {}
  const name = (input.name ?? '').trim()
  const taxCode = (input.taxCode ?? '').trim()
  const address = (input.address ?? '').trim()
  const phone = (input.phone ?? '').trim()
  const email = (input.email ?? '').trim()
  const reason = (input.reason ?? '').trim()

  if (!name) errors.name = 'Vui lòng nhập họ tên người mua.'
  else if (name.length > 400) errors.name = 'Họ tên người mua tối đa 400 ký tự.'

  if (taxCode && !individualTaxCodePattern.test(taxCode))
    errors.taxCode =
      'Số định danh cá nhân gồm 12 chữ số, hoặc mã số thuế cá nhân gồm 10 chữ số.'

  if (address.length > 500) errors.address = 'Địa chỉ tối đa 500 ký tự.'

  if (phone && !phonePattern.test(phone))
    errors.phone = 'Số điện thoại gồm 8–20 chữ số.'

  if (email) {
    if (!emailPattern.test(email)) errors.email = 'Email không đúng định dạng.'
    else if (email.length > 100) errors.email = 'Email tối đa 100 ký tự.'
  }

  if (reason.length > 500) errors.reason = 'Lý do tối đa 500 ký tự.'

  return errors
}

/**
 * buildIndividualBody: body PUT /einvoice/individual. Cắt khoảng trắng, ô trống bỏ (undefined); không gửi contact;
 * reason chỉ gửi khi đơn đã xuất rồi và có nhập.
 */
export function buildIndividualBody(
  buyer: {
    name: string
    taxCode: string
    address: string
    phone: string
    email: string
  },
  reason: string,
  exported: boolean,
): EInvoiceIndividualInput {
  return {
    name: buyer.name.trim(),
    taxCode: buyer.taxCode.trim() || undefined,
    address: buyer.address.trim() || undefined,
    phone: buyer.phone.trim() || undefined,
    email: buyer.email.trim() || undefined,
    reason: exported ? reason.trim() || undefined : undefined,
  }
}

/**
 * defaultTab: tab mở đầu. Đơn đã xuất giữ loại đã lưu; đơn khách lẻ hoặc chưa xuất: MST 10 số (hoặc 10-3) thì
 * mở "Khách có MST", còn trống, 12 số hay lạ thì mở "Cá nhân".
 */
export function defaultTab(data: {
  buyerType: EInvoiceData['buyerType']
  buyer: { taxCode: string | null }
}): EInvoiceTab {
  if (data.buyerType === 'INDIVIDUAL') return 'INDIVIDUAL'
  if (data.buyerType === 'COMPANY') return 'COMPANY'
  return companyTaxCodePattern.test(normalizeTaxCode(data.buyer.taxCode))
    ? 'COMPANY'
    : 'INDIVIDUAL'
}

/**
 * taxCodeFits: MST đang có dùng được ở tab này không. Có MST: 10 số hoặc 10-3 (13 số tự chèn "-").
 * Cá nhân: 12 số định danh hoặc 10 số MST cá nhân. Trống thì hợp với cả hai tab.
 */
export function taxCodeFits(tab: EInvoiceTab, value: string) {
  const text = tab === 'COMPANY' ? normalizeTaxCode(value) : value.trim()
  if (!text) return true
  return tab === 'COMPANY'
    ? companyTaxCodePattern.test(text)
    : individualTaxCodePattern.test(text)
}

/**
 * switchTaxCode: ô MST khi đổi tab. MST không hợp với tab mới được cất lại cho tab cũ và ô để trống; quay
 * lại tab cũ thì điền lại. MST hợp cả hai tab (10 số) giữ nguyên. Chỉ giữ trong state của popup, không lưu đi đâu.
 */
export function switchTaxCode(
  from: EInvoiceTab,
  to: EInvoiceTab,
  taxCode: string,
  stash: Partial<Record<EInvoiceTab, string>>,
): { taxCode: string; stash: Partial<Record<EInvoiceTab, string>> } {
  if (from === to) return { taxCode, stash }
  const kept = { ...stash }
  if (taxCodeFits(to, taxCode)) {
    // Ô trống mà tab mới có MST cất từ trước: điền lại.
    if (!taxCode.trim() && kept[to]) {
      const back = kept[to] ?? ''
      delete kept[to]
      return { taxCode: back, stash: kept }
    }
    delete kept[to]
    return { taxCode, stash: kept }
  }
  kept[from] = taxCode
  const back = kept[to] ?? ''
  delete kept[to]
  return { taxCode: back, stash: kept }
}

/**
 * einvoiceHistoryLabel: nhãn lịch sử của một lần xuất HĐĐT, theo loại người mua của lần này và lần xuất riêng
 * hoặc gom đợt ngay trước đó. Đổi giữa có MST và cá nhân: "Xuất lại HĐĐT (đổi sang ...)". Đơn đã gom vào file
 * khách lẻ rồi xuất riêng: "Xuất riêng HĐĐT (...)". Xuất lại cùng loại: "Xuất lại HĐĐT (cá nhân / có MST)".
 * Xuất lại trong file khách lẻ (không có loại người mua): giữ nhãn mặc định.
 */
export function einvoiceHistoryLabel(
  event: { text: string; buyerType?: string | null },
  previous: string | null,
): string | null {
  const type = event.buyerType ?? null
  const kind =
    type === 'INDIVIDUAL' ? 'cá nhân' : type === 'COMPANY' ? 'có MST' : null
  if (event.text === 'EINVOICE_EXPORTED')
    return type === 'INDIVIDUAL' ? 'Xuất HĐĐT (cá nhân)' : null
  if (event.text !== 'EINVOICE_REEXPORTED' || !kind) return null
  if (previous === 'CONSUMER') return 'Xuất riêng HĐĐT (' + kind + ')'
  if (previous && previous !== type)
    return 'Xuất lại HĐĐT (đổi sang ' + kind + ')'
  return 'Xuất lại HĐĐT (' + kind + ')'
}

/**
 * einvoiceHistoryLabels: nhãn của từng bước lịch sử (cùng thứ tự với events, null là dùng nhãn mặc định).
 * events từ BE xếp mới nhất trước; loại trước đó lấy từ bước xuất gần nhất cũ hơn (gom đợt là CONSUMER). Bước xuất
 * đầu tiên ghi trước 11/12 không có loại người mua: khi đó chỉ xuất riêng cho đơn vị có MST, nên tính là COMPANY.
 */
export function einvoiceHistoryLabels(
  events: ReadonlyArray<{
    text: string
    at: string
    buyerType?: string | null
  }>,
): (string | null)[] {
  const order = events
    .map((event, index) => ({ event, index }))
    .sort((a, b) =>
      a.event.at < b.event.at
        ? -1
        : a.event.at > b.event.at
          ? 1
          : b.index - a.index,
    )
  const labels: (string | null)[] = events.map(() => null)
  let previous: string | null = null
  for (const { event, index } of order) {
    labels[index] = einvoiceHistoryLabel(event, previous)
    if (event.text === 'EINVOICE_BATCHED') previous = 'CONSUMER'
    else if (event.text === 'EINVOICE_EXPORTED')
      previous = event.buyerType ?? 'COMPANY'
    else if (event.text === 'EINVOICE_REEXPORTED' && event.buyerType)
      previous = event.buyerType
  }
  return labels
}

/**
 * typeChangeNotice: nhắc khi đơn đã xuất đổi loại người mua (COMPANY <-> INDIVIDUAL). Cùng loại thì ''.
 */
export function typeChangeNotice(from: EInvoiceTab, to: EInvoiceTab) {
  if (from === to) return ''
  if (from === 'COMPANY')
    return 'Đơn sẽ đổi từ hóa đơn có MST sang hóa đơn cá nhân; báo kế toán nếu đã lập hóa đơn.'
  return 'Đơn sẽ đổi từ hóa đơn cá nhân sang hóa đơn có MST; báo kế toán nếu đã lập hóa đơn.'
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
  saved: Pick<EInvoiceExport, 'counted' | 'warning'> & {
    causes?: EInvoiceCause[]
  },
) {
  const typeChanged = !!saved.causes?.includes('TYPE_CHANGED')
  return {
    message: saved.counted
      ? typeChanged
        ? 'Đã đổi loại người mua và tải file HĐĐT.'
        : 'Đã lưu và tải file HĐĐT.'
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

/** dd/MM/yyyy từ YYYY-MM-DD; chuỗi lạ trả ''. */
function dmyDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  return match ? match[3] + '/' + match[2] + '/' + match[1] : ''
}

/**
 * consumerMoveNotice: câu cảnh báo đầu popup khi chuyển đơn khách lẻ (đã nằm trong đợt) sang HĐĐT có MST.
 * Không có đợt (batch null) thì bỏ phần "đợt #… (từ – đến)".
 */
export function consumerMoveNotice(
  batch: { id: number; dateFrom: string; dateTo: string } | null,
  tab: EInvoiceTab = 'COMPANY',
) {
  const from = batch ? dmyDate(batch.dateFrom) : ''
  const to = batch ? dmyDate(batch.dateTo) : ''
  const where = batch
    ? ' đợt #' + batch.id + (from && to ? ' (' + from + ' – ' + to + ')' : '')
    : ''
  return (
    'Đơn này đã nằm trong file khách lẻ' +
    where +
    '. Lưu thì đơn chuyển sang hóa đơn ' +
    (tab === 'INDIVIDUAL' ? 'cá nhân ghi tên' : 'có MST') +
    '. Nếu kế toán đã lập hóa đơn khách lẻ cho đơn này, báo kế toán xử lý hóa đơn đó.'
  )
}

/** Cảnh báo chuyển đơn khách lẻ chỉ hiện trước khi lưu; sau khi lưu đã có câu MSG381 trong khối kết quả. */
export function moveNoticeShown(move: boolean, done: boolean) {
  return move && !done
}

/** Nhãn ô lý do: đơn khách lẻ đang chuyển sang MST gọi là "Lý do chuyển", các trường hợp khác "Lý do sửa". */
export function reasonFieldLabel(move: boolean) {
  return move ? 'Lý do chuyển' : 'Lý do sửa'
}
