/**
 * File: modules/branch-manager/services/branchHomeCounts.ts
 * Loại: XỬ LÝ HỖ TRỢ — thuần TypeScript, không phụ thuộc React (để test bằng node).
 * Công dụng: cộng số đếm của các khóa shortcut trong GET /home cho một thẻ của BM.
 */
export function homeShortcutTotal(
  shortcuts: { key: string; count: number }[],
  keys: string[],
): number | undefined {
  if (!keys.some((key) => shortcuts.some((item) => item.key === key)))
    return undefined
  return shortcuts
    .filter((item) => keys.includes(item.key))
    .reduce((sum, item) => sum + item.count, 0)
}

const replenishmentKeys = [
  'REPLENISHMENTS_AWAITING_COORDINATION',
  'REPLENISHMENTS_OPEN',
]
/**
 * Thẻ "Bổ sung hàng" chỉ hiện khi /home có số của nó: BM kho tổng có số chờ điều phối, BM chi nhánh có số yêu cầu
 * đã gửi chưa đóng (review PR #126 R-01, PM 13/12). Các thẻ khác luôn hiện.
 */
export function showHomeCard(
  keys: string[],
  shortcuts: { key: string }[] | undefined,
) {
  if (!keys.some((key) => replenishmentKeys.includes(key))) return true
  return !!shortcuts?.some((item) => keys.includes(item.key))
}
