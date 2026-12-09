/**
 * File: modules/reports/estimatedTax.ts
 * Loại: XỬ LÝ HỖ TRỢ (hàm thuần, không phụ thuộc React/DOM) — không phải màn hình độc lập.
 * Công dụng: Kiểu dữ liệu và hàm định dạng/tính mốc ngưỡng cho trang Owner "Thuế ước tính"
 * (GET /api/v1/reports/estimated-tax?year=). Không dùng trường toSettle theo chốt 09/12/2026.
 */

export type PitBand = {
  /** Doanh thu năm phải vượt mức này thì áp dụng bậc (bậc đầu = ngưỡng miễn thuế). */
  revenueAbove: number
  rate: number
}

export type TaxRulesUsed = {
  /** Ngày hiệu lực của bộ quy tắc đang dùng cho báo cáo (BE luôn trả về). */
  effectiveFrom: string
  exemptLimit: number
  monthlyFilingLimit: number
  pitBands: PitBand[]
  vatRateNow: number
  pitPrepayRateNow: number
}

export type QuarterStoreFigures = {
  storeId: number
  storeName: string
  revenue: number
  vat: number
}

export type TaxQuarter = {
  quarter: number
  started: boolean
  revenue: number
  cumulativeRevenue: number
  vat: number
  pitPrepay: number
  stores: QuarterStoreFigures[]
}

export type TaxTotal = {
  revenue: number
  vat: number
  pitPrepay: number
  cost: number
  depositsForfeited: number
  estimatedIncome: number
  pitRate: number | null
  pitEstimate: number
}

export type ThresholdKind = 'VAT_EXEMPT' | 'PIT_BAND' | 'MONTHLY_FILING'

export type TaxThreshold = {
  amount: number
  kinds: ThresholdKind[]
  crossedOn: string | null
}

export type EstimatedTaxReport = {
  year: number
  asOf: string
  rules: TaxRulesUsed
  quarters: TaxQuarter[]
  total: TaxTotal
  thresholds: TaxThreshold[]
  ordersWithoutVat: number
}

/** Câu cố định trên trang Thuế ước tính (kế hoạch Quy tắc thuế 09/12, mục 4.3). */
export const ESTIMATED_TAX_DISCLAIMER =
  'Số ước tính để tham khảo; việc nộp và quyết toán do kế toán thực hiện.'

const thresholdKindNames: Record<ThresholdKind, string> = {
  VAT_EXEMPT: 'Ngưỡng miễn thuế GTGT và TNCN',
  PIT_BAND: 'Chuyển bậc thuế suất TNCN',
  MONTHLY_FILING: 'Khai thuế GTGT theo tháng',
}

/** Định dạng tiền tệ tiếng Việt đầy đủ (VD: 1.000.000.000 ₫), dấu trừ chuẩn "−". */
export function formatTaxMoney(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—'
  const rounded = Math.round(value)
  const text = Math.abs(rounded).toLocaleString('vi-VN') + ' ₫'
  return rounded < 0 ? '−' + text : text
}

/** Định dạng phần trăm theo kiểu Việt Nam (VD: 0.5 -> "0,5%", 1 -> "1%"). */
export function formatTaxPercent(rate: number | null | undefined): string {
  if (rate == null || !Number.isFinite(rate)) return 'Miễn thuế (0%)'
  return (
    rate.toLocaleString('vi-VN', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }) + '%'
  )
}

/** "2026-12-09" -> "09/12/2026". */
export function formatTaxDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : iso
}

/** Phần doanh thu còn thiếu để vượt một mốc ngưỡng (không âm). */
export function remainingToThreshold(limit: number, revenue: number): number {
  if (!Number.isFinite(limit) || limit <= 0) return 0
  const current = Number.isFinite(revenue) ? Math.max(0, revenue) : 0
  return Math.max(0, limit - current)
}

/** Tỷ lệ tiến độ đạt mốc ngưỡng (0–100%). */
export function thresholdProgressPercent(
  limit: number,
  revenue: number,
): number {
  if (!Number.isFinite(limit) || limit <= 0) return 0
  const current = Number.isFinite(revenue) ? Math.max(0, revenue) : 0
  return Math.min(100, Math.round((current / limit) * 100))
}

/** Nhãn ý nghĩa của một mốc ngưỡng (ghép các loại nếu trùng cùng một mốc tiền). */
export function thresholdKindsLabel(kinds: readonly ThresholdKind[]): string {
  return kinds.map((kind) => thresholdKindNames[kind] ?? kind).join(' · ')
}

/** Trạng thái mốc ngưỡng: đã vượt ngày nào hoặc còn bao nhiêu nữa thì vượt. */
export function thresholdStatusText(
  threshold: TaxThreshold,
  revenue: number,
): { crossed: boolean; text: string } {
  if (threshold.crossedOn) {
    return {
      crossed: true,
      text: `Đã vượt ngày ${formatTaxDate(threshold.crossedOn)}`,
    }
  }
  const remaining = remainingToThreshold(threshold.amount, revenue)
  return {
    crossed: false,
    text:
      remaining === 0
        ? 'Đã chạm mốc ngưỡng'
        : `Còn ${formatTaxMoney(remaining)} nữa thì vượt`,
  }
}

/**
 * Nhãn khoảng doanh thu của bậc thuế TNCN thứ index (từ thấp đến cao, theo biểu API):
 * "Trên X đến Y" cho mọi bậc trừ bậc cuối, "Trên X (trở lên)" cho bậc cuối.
 */
export function pitBandRangeLabel(
  bands: readonly PitBand[],
  index: number,
): string {
  const band = bands[index]
  if (!band) return ''
  const next = bands[index + 1]
  return next
    ? `Trên ${formatTaxMoney(band.revenueAbove)} đến ${formatTaxMoney(next.revenueAbove)}`
    : `Trên ${formatTaxMoney(band.revenueAbove)} (trở lên)`
}

/** Danh sách năm trong bộ lọc (năm hiện tại lùi về 3 năm trước). */
export function taxYearOptions(currentYear: number): number[] {
  return [currentYear, currentYear - 1, currentYear - 2, currentYear - 3]
}
