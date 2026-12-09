/**
 * File: modules/admin/taxRules.ts
 * Loại: XỬ LÝ HỖ TRỢ (hàm thuần, không phụ thuộc React/DOM) — không phải màn hình độc lập.
 * Công dụng: Kiểu dữ liệu, hàm kiểm tra, so sánh thay đổi và định dạng cho trang Admin "Quy tắc thuế"
 * (GET /api/v1/tax-rules, POST /api/v1/tax-rules theo kế hoạch Quy tắc thuế 09/12/2026).
 */

export type TaxPitBand = {
  upTo: number | null
  rate: number
}

export type TaxRuleSet = {
  id: number
  effectiveFrom: string
  vatRate: number
  pitPrepayRate: number
  exemptLimit: number
  monthlyFilingLimit: number
  pitBands: TaxPitBand[]
  note: string | null
  setByName: string | null
  setAt: string | null
}

export type TaxRulesResponse = {
  current: TaxRuleSet | null
  /** BE có thể trả 1 bộ đang hẹn gần nhất hoặc danh sách các bộ đang hẹn. */
  scheduled: TaxRuleSet | TaxRuleSet[] | null
  history: TaxRuleSet[]
}

export type CreateTaxRuleRequest = {
  effectiveFrom: string
  vatRate: number
  pitPrepayRate: number
  exemptLimit: number
  monthlyFilingLimit: number
  pitBands: TaxPitBand[]
  note?: string
}

export type TaxBandDraft = {
  /** Chuỗi rỗng ở bậc cuối ("Trở lên"). */
  upTo: string
  rate: string
}

export type TaxRuleDraft = {
  effectiveFrom: string
  vatRate: string
  pitPrepayRate: string
  exemptLimit: string
  monthlyFilingLimit: string
  pitBands: TaxBandDraft[]
  note: string
}

export type TaxRuleErrors = {
  effectiveFrom?: string
  vatRate?: string
  pitPrepayRate?: string
  exemptLimit?: string
  monthlyFilingLimit?: string
  pitBands?: string
  bandErrors: Record<number, { upTo?: string; rate?: string }>
  note?: string
}

export type TaxRuleChange = {
  label: string
  before: string
  after: string
}

/** Câu cố định trên trang Quy tắc thuế (kế hoạch 09/12, mục 4.2). */
export const TAX_RULES_LIMITATION_NOTE =
  'Chỉ đổi tham số. Luật đổi cách tính thì cần cập nhật phần mềm.'

/** Câu nhắc trong hộp xác nhận trước khi lưu (kế hoạch 09/12, mục 4.2). */
export const TAX_RULES_CONFIRM_NOTE =
  'Đơn đã hoàn tất giữ VAT cũ; báo cáo thuế ước tính dùng bộ mới từ ngày áp dụng.'

const DECIMAL_2 = /^\d+(?:\.\d{1,2})?$/
const POSITIVE_INT = /^\d+$/
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

/** Ngày hôm nay theo giờ Việt Nam (YYYY-MM-DD). */
export function todayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(now)
}

/** "2026-01-01" -> "01/01/2026". */
export function formatRuleDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : iso
}

/** Định dạng tiền tệ tiếng Việt cho các mốc ngưỡng thuế. */
export function formatRuleMoney(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—'
  return Math.round(value).toLocaleString('vi-VN') + ' ₫'
}

/** Định dạng tỷ lệ phần trăm kiểu Việt Nam (VD: 0.5 -> "0,5%"). */
export function formatRulePercent(rate: number | null | undefined): string {
  if (rate == null || !Number.isFinite(rate)) return '—'
  return (
    rate.toLocaleString('vi-VN', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }) + '%'
  )
}

/** Chuẩn hóa trường scheduled từ API về danh sách tăng dần theo ngày áp dụng. */
export function normalizeScheduled(
  scheduled: TaxRuleSet | TaxRuleSet[] | null | undefined,
): TaxRuleSet[] {
  if (!scheduled) return []
  const list = Array.isArray(scheduled) ? scheduled : [scheduled]
  return [...list].sort((a, b) =>
    a.effectiveFrom.localeCompare(b.effectiveFrom),
  )
}

/** Tạo nháp form điền sẵn từ bộ quy tắc đang áp dụng (hoặc giá trị mặc định năm 2026 khi chưa có). */
export function draftFromRuleSet(
  current: TaxRuleSet | null | undefined,
  today: string,
): TaxRuleDraft {
  if (!current) {
    return {
      effectiveFrom: today,
      vatRate: '1',
      pitPrepayRate: '0.5',
      exemptLimit: '1000000000',
      monthlyFilingLimit: '50000000000',
      pitBands: [
        { upTo: '3000000000', rate: '15' },
        { upTo: '50000000000', rate: '17' },
        { upTo: '', rate: '20' },
      ],
      note: '',
    }
  }
  const bands = current.pitBands.length
    ? current.pitBands.map((band, index, arr) => ({
        upTo:
          index === arr.length - 1 || band.upTo == null
            ? ''
            : String(band.upTo),
        rate: String(band.rate),
      }))
    : [{ upTo: '', rate: '15' }]
  return {
    effectiveFrom: today,
    vatRate: String(current.vatRate),
    pitPrepayRate: String(current.pitPrepayRate),
    exemptLimit: String(current.exemptLimit),
    monthlyFilingLimit: String(current.monthlyFilingLimit),
    pitBands: bands,
    note: '',
  }
}

/** Cắt khoảng trắng và dấu phẩy/chấm phân cách nghìn khi người dùng gõ số nguyên VND. */
function cleanIntegerText(raw: string): string {
  return raw.trim().replace(/[.\s_,]/g, '')
}

/** Chấp nhận dấu phẩy hoặc dấu chấm thập phân cho ô tỷ lệ %. */
function cleanRateText(raw: string): string {
  return raw.trim().replace(',', '.')
}

function parsePercent(
  raw: string,
  { allowZero, label }: { allowZero: boolean; label: string },
): { value?: number; error?: string } {
  const cleaned = cleanRateText(raw)
  if (!cleaned) return { error: `Vui lòng nhập ${label}.` }
  if (!DECIMAL_2.test(cleaned)) {
    return { error: `${label} tối đa 2 chữ số thập phân, không âm.` }
  }
  const value = Number(cleaned)
  if (!Number.isFinite(value) || value > 100 || (allowZero ? value < 0 : value <= 0)) {
    return {
      error: allowZero
        ? `${label} phải trong khoảng 0 đến 100%.`
        : `${label} phải lớn hơn 0 và không quá 100%.`,
    }
  }
  return { value }
}

function parsePositiveInt(
  raw: string,
  label: string,
): { value?: number; error?: string } {
  const cleaned = cleanIntegerText(raw)
  if (!cleaned) return { error: `Vui lòng nhập ${label}.` }
  if (!POSITIVE_INT.test(cleaned)) {
    return { error: `${label} phải là số nguyên dương.` }
  }
  const value = Number(cleaned)
  if (!Number.isSafeInteger(value) || value <= 0) {
    return { error: `${label} phải lớn hơn 0.` }
  }
  return { value }
}

/**
 * Kiểm tra form quy tắc thuế giống quy tắc BE (TaxProperties.check + kế hoạch mục 3.2):
 * - Ngày áp dụng >= hôm nay.
 * - VAT và TNCN tạm nộp trong 0–100%, tối đa 2 chữ số thập phân.
 * - Ngưỡng miễn thuế và ngưỡng khai theo tháng > 0.
 * - Bậc TNCN: >= 1 bậc, thuế suất trong (0, 100] tối đa 2 chữ số thập phân, mức doanh thu tăng dần,
 *   chỉ bậc cuối không có giới hạn trên ("Trở lên").
 */
export function validateTaxRuleDraft(
  draft: TaxRuleDraft,
  today: string,
): { errors: TaxRuleErrors; payload: CreateTaxRuleRequest | null } {
  const errors: TaxRuleErrors = { bandErrors: {} }
  const effectiveFrom = draft.effectiveFrom.trim()
  if (!effectiveFrom) {
    errors.effectiveFrom = 'Vui lòng chọn ngày áp dụng.'
  } else if (!ISO_DAY.test(effectiveFrom)) {
    errors.effectiveFrom = 'Ngày áp dụng không hợp lệ.'
  } else if (effectiveFrom < today) {
    errors.effectiveFrom = 'Ngày áp dụng chỉ được là hôm nay hoặc tương lai.'
  }

  const vat = parsePercent(draft.vatRate, {
    allowZero: true,
    label: 'thuế suất GTGT (VAT)',
  })
  if (vat.error) errors.vatRate = vat.error

  const prepay = parsePercent(draft.pitPrepayRate, {
    allowZero: true,
    label: 'tỷ lệ TNCN tạm nộp',
  })
  if (prepay.error) errors.pitPrepayRate = prepay.error

  const exempt = parsePositiveInt(draft.exemptLimit, 'ngưỡng miễn thuế')
  if (exempt.error) errors.exemptLimit = exempt.error

  const monthly = parsePositiveInt(
    draft.monthlyFilingLimit,
    'ngưỡng khai GTGT theo tháng',
  )
  if (monthly.error) errors.monthlyFilingLimit = monthly.error

  const pitBands: TaxPitBand[] = []
  if (!draft.pitBands.length) {
    errors.pitBands = 'Cần có ít nhất 1 bậc thuế TNCN.'
  } else {
    let previous = 0
    for (let i = 0; i < draft.pitBands.length; i++) {
      const band = draft.pitBands[i]
      const last = i === draft.pitBands.length - 1
      const bandError: { upTo?: string; rate?: string } = {}
      const parsedRate = parsePercent(band.rate, {
        allowZero: false,
        label: `thuế suất bậc ${i + 1}`,
      })
      if (parsedRate.error) bandError.rate = parsedRate.error

      let upTo: number | null = null
      if (last) {
        if (cleanIntegerText(band.upTo) !== '') {
          bandError.upTo = 'Bậc cuối không đặt giới hạn trên (Trở lên).'
        }
      } else {
        const parsedUpTo = parsePositiveInt(
          band.upTo,
          `mức doanh thu bậc ${i + 1}`,
        )
        if (parsedUpTo.error) {
          bandError.upTo = parsedUpTo.error
        } else if (parsedUpTo.value! <= previous) {
          bandError.upTo = `Mức doanh thu bậc ${i + 1} phải lớn hơn bậc ${i} (${formatRuleMoney(previous)}).`
        } else {
          upTo = parsedUpTo.value!
          previous = upTo
        }
      }

      if (bandError.upTo || bandError.rate) {
        errors.bandErrors[i] = bandError
      } else if (parsedRate.value != null) {
        pitBands.push({ upTo, rate: parsedRate.value })
      }
    }
  }

  const note = draft.note.trim()
  if (note.length > 500) {
    errors.note = 'Ghi chú tối đa 500 ký tự.'
  }

  const hasErrors =
    Boolean(
      errors.effectiveFrom ||
        errors.vatRate ||
        errors.pitPrepayRate ||
        errors.exemptLimit ||
        errors.monthlyFilingLimit ||
        errors.pitBands ||
        errors.note,
    ) || Object.keys(errors.bandErrors).length > 0

  if (hasErrors) {
    return { errors, payload: null }
  }

  return {
    errors,
    payload: {
      effectiveFrom,
      vatRate: vat.value!,
      pitPrepayRate: prepay.value!,
      exemptLimit: exempt.value!,
      monthlyFilingLimit: monthly.value!,
      pitBands,
      note: note || undefined,
    },
  }
}

/** Tóm tắt một biểu bậc thuế TNCN trên một dòng (dùng cho bảng lịch sử và hộp xác nhận). */
export function summarizePitBands(bands: readonly TaxPitBand[]): string {
  return bands
    .map((band, index) => {
      const rateText = formatRulePercent(band.rate)
      if (band.upTo == null) {
        const prev = index > 0 ? bands[index - 1]?.upTo : null
        return prev != null
          ? `Trên ${formatRuleMoney(prev)}: ${rateText}`
          : `Trở lên: ${rateText}`
      }
      return `Đến ${formatRuleMoney(band.upTo)}: ${rateText}`
    })
    .join(' · ')
}

/** Danh sách các thay đổi giữa bộ quy tắc đang áp dụng và bộ sắp lưu để hiện ở hộp xác nhận. */
export function diffTaxRuleChanges(
  current: TaxRuleSet | null | undefined,
  next: CreateTaxRuleRequest,
): TaxRuleChange[] {
  if (!current) {
    return [
      {
        label: 'Thuế suất GTGT (VAT)',
        before: 'Chưa có',
        after: formatRulePercent(next.vatRate),
      },
      {
        label: 'Tỷ lệ TNCN tạm nộp',
        before: 'Chưa có',
        after: formatRulePercent(next.pitPrepayRate),
      },
      {
        label: 'Ngưỡng miễn thuế',
        before: 'Chưa có',
        after: formatRuleMoney(next.exemptLimit),
      },
      {
        label: 'Ngưỡng khai GTGT theo tháng',
        before: 'Chưa có',
        after: formatRuleMoney(next.monthlyFilingLimit),
      },
      {
        label: 'Biểu bậc TNCN',
        before: 'Chưa có',
        after: summarizePitBands(next.pitBands),
      },
    ]
  }
  const changes: TaxRuleChange[] = []
  if (current.vatRate !== next.vatRate) {
    changes.push({
      label: 'Thuế suất GTGT (VAT)',
      before: formatRulePercent(current.vatRate),
      after: formatRulePercent(next.vatRate),
    })
  }
  if (current.pitPrepayRate !== next.pitPrepayRate) {
    changes.push({
      label: 'Tỷ lệ TNCN tạm nộp',
      before: formatRulePercent(current.pitPrepayRate),
      after: formatRulePercent(next.pitPrepayRate),
    })
  }
  if (current.exemptLimit !== next.exemptLimit) {
    changes.push({
      label: 'Ngưỡng miễn thuế',
      before: formatRuleMoney(current.exemptLimit),
      after: formatRuleMoney(next.exemptLimit),
    })
  }
  if (current.monthlyFilingLimit !== next.monthlyFilingLimit) {
    changes.push({
      label: 'Ngưỡng khai GTGT theo tháng',
      before: formatRuleMoney(current.monthlyFilingLimit),
      after: formatRuleMoney(next.monthlyFilingLimit),
    })
  }
  const bandsChanged =
    current.pitBands.length !== next.pitBands.length ||
    current.pitBands.some(
      (band, index) =>
        band.upTo !== next.pitBands[index]?.upTo ||
        band.rate !== next.pitBands[index]?.rate,
    )
  if (bandsChanged) {
    changes.push({
      label: 'Biểu bậc TNCN',
      before: summarizePitBands(current.pitBands),
      after: summarizePitBands(next.pitBands),
    })
  }
  return changes
}
