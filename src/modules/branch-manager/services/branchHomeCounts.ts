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
