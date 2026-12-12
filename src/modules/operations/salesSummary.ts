export type SalesFigures = {
  completedOrders: number
  revenue: number
  collectedAtSale: number
  creditOrders: number
  creditSales: number
  debtCollected: number
  totalCollected: number
  confirmedCollected: number
}

export type SalesSummary = {
  from: string
  to: string
  total: SalesFigures
  stores: { storeId: number; storeName: string; figures: SalesFigures }[]
}

/** Thẻ "Kết quả bán hàng" của Owner: đọc từ tổng hợp BE, theo đơn hoàn tất trong kỳ. */
export function ownerSalesCards(total: SalesFigures) {
  return {
    revenue: total.revenue,
    completedOrders: total.completedOrders,
    collectedAtSale: total.collectedAtSale,
    creditSales: total.creditSales,
  }
}

export function storeSalesFigures(summary: SalesSummary, storeId: number) {
  const store = summary.stores.find((row) => row.storeId === storeId)
  return store ? store.figures : undefined
}
