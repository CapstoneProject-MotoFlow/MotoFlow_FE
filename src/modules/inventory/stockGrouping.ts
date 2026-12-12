import type { Page, StockRow } from './types'

/** A complete stock result is required before totals or SKU grouping are displayed. */
export async function readAllStock(
  fetchPage: (page: number) => Promise<Page<StockRow>>,
  signal: AbortSignal,
) {
  const rows: StockRow[] = []
  const seen = new Set<string>()
  let total: number | undefined
  for (let page = 0; ; page++) {
    signal.throwIfAborted()
    const result = await fetchPage(page)
    signal.throwIfAborted()
    if (
      !Number.isSafeInteger(result.totalItems) ||
      result.totalItems < 0 ||
      !Array.isArray(result.items)
    )
      throw new Error(
        'Không tải được số liệu tồn kho đầy đủ. Vui lòng thử lại.',
      )
    total ??= result.totalItems
    if (
      total !== result.totalItems ||
      (!result.items.length && rows.length < total)
    )
      throw new Error(
        'Tồn kho vừa thay đổi. Vui lòng tải lại để xem số liệu đầy đủ.',
      )
    for (const row of result.items) {
      const key = stockKey(row)
      if (seen.has(key))
        throw new Error(
          'Tồn kho vừa thay đổi. Vui lòng tải lại để xem số liệu đầy đủ.',
        )
      seen.add(key)
      rows.push(row)
    }
    if (rows.length > total)
      throw new Error(
        'Không tải được số liệu tồn kho đầy đủ. Vui lòng thử lại.',
      )
    if (rows.length === total) return rows
  }
}
export const stockKey = (row: StockRow) => row.storeId + ':' + row.productId
export const unavailableQty = (row: StockRow) =>
  row.awaitingInspectionQty +
  row.wrongItemQty +
  row.damagedQty +
  row.awaitingSupplierReturnQty
/** "Có thể bán" của một dòng: sellableQty của BE (#162), hoặc availableQty với BE cũ. */
export const sellableOf = (row: StockRow) => row.sellableQty ?? row.availableQty
export function stockTotals(rows: StockRow[]) {
  return {
    availableQty: rows.reduce((sum, row) => sum + row.availableQty, 0),
    sellableQty: rows.reduce((sum, row) => sum + sellableOf(row), 0),
    reservedQty: rows.reduce((sum, row) => sum + (row.reservedQty ?? 0), 0),
    unavailableQty: rows.reduce((sum, row) => sum + unavailableQty(row), 0),
    inTransitQty: rows.reduce((sum, row) => sum + row.inTransitQty, 0),
    onHandQty: rows.reduce((sum, row) => sum + row.onHandQty, 0),
    stockValue: rows.reduce((sum, row) => sum + (row.stockValue ?? 0), 0),
    incompleteCost: rows.some(
      (row) => row.stockValue == null && row.onHandQty + row.inTransitQty > 0,
    ),
  }
}
export function matchesStockView(row: StockRow, view: string) {
  return view === 'lowStock'
    ? row.lowStock
    : view === 'unavailable'
      ? unavailableQty(row) > 0
      : view === 'expiryAlert'
        ? row.nearExpiryQty + row.expiredQty > 0
        : true
}
export type StockGroup = {
  product: StockRow
  rows: StockRow[]
  totals: ReturnType<typeof stockTotals>
  lowStores: number
}
/** The list filters that decide which rows show, the same ones the BE gets in single-warehouse mode. */
export type StockDisplay = {
  includeZero: boolean
  view: string
  storageArea: string
  minQty?: number
  maxQty?: number
}
const stockOnlyViews = ['lowStock', 'unavailable', 'expiryAlert']
const isDefectiveArea = (area: string) =>
  area.normalize('NFC').trim().toLowerCase() === 'khu hàng lỗi'
/** Mirrors BE StockSearch.hidesZeroStock and the defective area exception in InventoryServiceImpl.stockFilter. */
export function hidesZeroStock(display: StockDisplay) {
  return (
    !display.includeZero &&
    !stockOnlyViews.includes(display.view) &&
    (display.minQty === undefined || display.minQty > 0) &&
    !isDefectiveArea(display.storageArea)
  )
}
/** A warehouse row the list keeps: not hidden as zero stock, and its own available qty inside the range. */
export function keepsStockRow(row: StockRow, display: StockDisplay) {
  return (
    !(hidesZeroStock(display) && row.availableQty <= 0) &&
    (display.minQty === undefined || row.availableQty >= display.minQty) &&
    (display.maxQty === undefined || row.availableQty <= display.maxQty)
  )
}
export function groupStock(
  rows: StockRow[],
  matchingRows: StockRow[],
  display: StockDisplay,
): StockGroup[] {
  const matches = new Set(
    matchingRows
      .filter(
        (row) =>
          keepsStockRow(row, display) && matchesStockView(row, display.view),
      )
      .map((row) => row.productId),
  )
  const groups = new Map<number, StockRow[]>()
  for (const row of rows) {
    if (!matches.has(row.productId) || !keepsStockRow(row, display)) continue
    const group = groups.get(row.productId) ?? []
    group.push(row)
    groups.set(row.productId, group)
  }
  return [...groups.values()].map((group) => ({
    product: group[0],
    rows: group,
    totals: stockTotals(group),
    lowStores: group.filter((row) => row.lowStock).length,
  }))
}
export function sortStock<T>(
  rows: T[],
  product: (row: T) => StockRow,
  value: (row: T) => number | null,
  sort: string,
) {
  return [...rows].sort((a, b) => {
    if (sort === 'value') {
      const av = value(a),
        bv = value(b)
      if (av == null && bv != null) return 1
      if (bv == null && av != null) return -1
      if (av != null && bv != null && av !== bv) return bv - av
    }
    return (
      product(a).partName.localeCompare(product(b).partName, 'vi') ||
      product(a).productId - product(b).productId
    )
  })
}
