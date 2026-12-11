import type { CountLine } from './stockCountModel'
export type ImportRow = { id: number; value: string; note: string }
const header = (value: unknown) =>
  String(value ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .toLowerCase()
/** Rows of the count template (screen "Ghi số đếm"): one per SKU/lot of the sheet, count left blank. */
export function countTemplateRows(lines: Pick<CountLine, 'sku' | 'lotCode'>[]) {
  return [
    ['SKU', 'Mã lô', 'Số đếm'],
    ...lines.map((line) => [line.sku, line.lotCode ?? '', '']),
  ]
}
/** Validate the entire sheet before changing any input. A SKU with multiple lots requires a lot code. */
export function mapCountSheet(
  rows: unknown[][],
  lines: CountLine[],
  mode: 'quantity' | 'cost',
): ImportRow[] {
  const headers = (rows[0] ?? []).map(header)
  const sku = headers.findIndex((x) => ['sku', 'ma phu tung'].includes(x))
  const lot = headers.findIndex((x) => ['lo', 'ma lo'].includes(x))
  const value = headers.findIndex((x) =>
    (mode === 'quantity'
      ? ['so dem', 'countedqty']
      : ['gia von', 'gia von ban dau', 'unitcost']
    ).includes(x),
  )
  const note = headers.findIndex((x) => ['ghi chu', 'note'].includes(x))
  if (sku < 0 || value < 0)
    throw new Error(
      'Tệp cần cột SKU và ' +
        (mode === 'quantity' ? 'Số đếm' : 'Giá vốn') +
        '.',
    )
  const result: ImportRow[] = [],
    seen = new Set<number>()
  rows.slice(1).forEach((row, index) => {
    if (row.every((cell) => cell == null || String(cell).trim() === '')) return
    const code = String(row[sku] ?? '').trim()
    const lotCode = String(row[lot] ?? '').trim()
    const candidates = lines.filter(
      (line) =>
        line.sku === code &&
        (mode === 'cost' || !lotCode || line.lotCode === lotCode),
    )
    const matches =
      mode === 'cost'
        ? [
            ...new Map(
              candidates.map((line) => [line.productId, line]),
            ).values(),
          ]
        : candidates
    const fail = (message: string): never => {
      throw new Error('Dòng ' + (index + 2) + ': ' + message)
    }
    if (!matches.length) fail('SKU hoặc mã lô không thuộc phiếu.')
    if (matches.length !== 1) fail('SKU có nhiều lô; hãy điền cột Mã lô.')
    const id = mode === 'cost' ? matches[0].productId : matches[0].id
    if (seen.has(id)) fail('Trùng phụ tùng hoặc lô trong tệp.')
    const raw = row[value],
      number = Number(raw)
    if (
      (typeof raw !== 'number' && typeof raw !== 'string') ||
      (typeof raw === 'string' && !/^\d+$/.test(raw.trim())) ||
      raw == null ||
      String(raw).trim() === '' ||
      !Number.isSafeInteger(number) ||
      number < 0 ||
      number > (mode === 'quantity' ? 2147483647 : Number.MAX_SAFE_INTEGER)
    )
      fail('Giá trị phải là số nguyên không âm hợp lệ.')
    if (mode === 'cost' && number === 0) fail('Giá vốn phải lớn hơn 0.')
    const text = String(row[note] ?? '').trim()
    if (text.length > 255) fail('Ghi chú tối đa 255 ký tự.')
    seen.add(id)
    result.push({ id, value: String(number), note: text })
  })
  if (!result.length) throw new Error('Tệp không có dòng dữ liệu.')
  return result
}
export async function readCountFile(file: File) {
  if (!/\.xlsx$/i.test(file.name))
    throw new Error(
      'Chọn tệp .xlsx. Hãy lưu lại tệp .xls thành .xlsx trước khi nhập.',
    )
  if (file.size > 5 * 1024 * 1024) throw new Error('Tệp tối đa 5 MB.')
  const { readSheet } = await import('read-excel-file/browser')
  return readSheet(file)
}

/** One line of the opening count file: a part and an expiry date, as typed on screen. */
export type OpeningImportRow = {
  sku: string
  expiryDate: string
  countedQty: string
  damagedQty: string
}

/** Mẫu Excel kiểm kê đầu kỳ (PM 06/12): mỗi dòng một phụ tùng và một hạn sử dụng, giống bảng nhập tay. */
export function openingTemplateRows(
  lines: Pick<
    OpeningImportRow,
    'sku' | 'expiryDate' | 'countedQty' | 'damagedQty'
  >[],
) {
  return [
    ['SKU', 'Hạn sử dụng', 'Số đếm', 'Số hỏng'],
    ...lines.map((line) => [
      line.sku,
      line.expiryDate,
      line.countedQty,
      line.damagedQty,
    ]),
  ]
}

const pad = (n: number) => String(n).padStart(2, '0')
const isoDate = (y: number, m: number, d: number) => {
  const value = new Date(Date.UTC(y, m - 1, d))
  return value.getUTCFullYear() === y &&
    value.getUTCMonth() === m - 1 &&
    value.getUTCDate() === d
    ? `${y}-${pad(m)}-${pad(d)}`
    : null
}

/** Ô hạn dùng: để trống, ô ngày của Excel, yyyy-mm-dd hoặc dd/mm/yyyy. Trả null khi không hợp lệ. */
export function readExpiryCell(raw: unknown): string | null {
  if (raw == null || String(raw).trim() === '') return ''
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime())
      ? null
      : isoDate(raw.getUTCFullYear(), raw.getUTCMonth() + 1, raw.getUTCDate())
  }
  const text = String(raw).trim()
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text)
  if (match)
    return isoDate(Number(match[1]), Number(match[2]), Number(match[3]))
  match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text)
  if (match)
    return isoDate(Number(match[3]), Number(match[2]), Number(match[1]))
  return null
}

const wholeNumber = (raw: unknown, allowBlank: boolean) => {
  if (raw == null || String(raw).trim() === '') return allowBlank ? 0 : null
  if (typeof raw !== 'number' && typeof raw !== 'string') return null
  const text = String(raw).trim()
  if (!/^\d+$/.test(text)) return null
  const number = Number(text)
  return Number.isSafeInteger(number) && number <= 2147483647 ? number : null
}

/** Đọc cả tệp trước khi đổi bảng; lỗi ở dòng nào thì báo dòng đó và không nhập gì. */
export function mapOpeningSheet(
  rows: unknown[][],
  knownSkus?: ReadonlySet<string>,
): OpeningImportRow[] {
  const headers = (rows[0] ?? []).map(header)
  const sku = headers.findIndex((x) => ['sku', 'ma phu tung'].includes(x))
  const expiry = headers.findIndex((x) =>
    ['han su dung', 'han dung', 'expirydate'].includes(x),
  )
  const counted = headers.findIndex((x) =>
    ['so dem', 'so dem thuc te', 'countedqty'].includes(x),
  )
  const damaged = headers.findIndex((x) =>
    ['so hong', 'hu hong', 'so hu hong', 'damagedqty'].includes(x),
  )
  if (sku < 0 || expiry < 0 || counted < 0)
    throw new Error('Tệp cần cột SKU, Hạn sử dụng và Số đếm.')
  const result: OpeningImportRow[] = []
  const seen = new Set<string>()
  rows.slice(1).forEach((row, index) => {
    if (row.every((cell) => cell == null || String(cell).trim() === '')) return
    const fail = (message: string): never => {
      throw new Error('Dòng ' + (index + 2) + ': ' + message)
    }
    const code = String(row[sku] ?? '').trim()
    if (!code) fail('Thiếu SKU.')
    if (knownSkus && !knownSkus.has(code.toUpperCase()))
      fail('Không tìm thấy phụ tùng đang kinh doanh có SKU ' + code + '.')
    const expiryDate = readExpiryCell(row[expiry])
    if (expiryDate === null)
      fail('Hạn sử dụng phải là ngày hợp lệ (dd/mm/yyyy) hoặc để trống.')
    const countedQty = wholeNumber(row[counted], false)
    if (countedQty === null) fail('Số đếm phải là số nguyên không âm.')
    const damagedQty = damaged < 0 ? 0 : wholeNumber(row[damaged], true)
    if (damagedQty === null) fail('Số hỏng phải là số nguyên không âm.')
    if ((damagedQty as number) > (countedQty as number))
      fail('Số hỏng không được lớn hơn số đếm.')
    const key = code.toUpperCase() + '|' + expiryDate
    if (seen.has(key)) fail('Trùng SKU và hạn sử dụng trong tệp.')
    seen.add(key)
    result.push({
      sku: code,
      expiryDate: expiryDate as string,
      countedQty: String(countedQty),
      damagedQty: String(damagedQty),
    })
  })
  if (!result.length) throw new Error('Tệp không có dòng dữ liệu.')
  return result
}
