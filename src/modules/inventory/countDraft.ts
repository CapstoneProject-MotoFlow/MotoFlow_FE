import type { CountDto } from './countApi'

type CountLine = Pick<CountDto['lines'][number], 'id' | 'countedQty' | 'damagedQty' | 'recountRequested'>

export function localCountEdits(
  rows: CountLine[],
  values: Record<number, string>,
  field: 'countedQty' | 'damagedQty',
) {
  return Object.fromEntries(rows.flatMap((line) => {
    const value = values[line.id]
    const original = String(line[field] ?? (field === 'countedQty' ? '' : 0))
    return value == null || value === original ? [] : [[line.id, value] as const]
  }))
}

/** Show the latest persisted quantities before the counter decides whether to keep a draft. */
export function changedCountRows<T extends CountLine>(previous: CountLine[], current: T[]) {
  const byId = new Map(previous.map((line) => [line.id, line]))
  if (byId.size !== current.length) return null
  const changed: T[] = []
  for (const line of current) {
    const old = byId.get(line.id)
    if (!old || old.recountRequested !== line.recountRequested) return null
    if (old.countedQty !== line.countedQty || old.damagedQty !== line.damagedQty)
      changed.push(line)
  }
  return changed
}

/** Drafts update only edited lines. Submission checks the whole set the counter confirmed. */
export function countChanges(
  rows: CountLine[],
  values: Record<number, string>,
  damaged: Record<number, string>,
  submit: boolean,
) {
  return rows.flatMap((line) => {
    const countedQty = values[line.id] === '' ? null : Number(values[line.id])
    const damagedQty = Number(damaged[line.id] ?? 0)
    const expected = {
      countedQty: line.countedQty,
      damagedQty: line.damagedQty ?? 0,
      recountRequested: line.recountRequested,
    }
    if (!submit && countedQty === expected.countedQty && damagedQty === expected.damagedQty)
      return []
    return [{ lineId: line.id, countedQty, damagedQty, expected }]
  })
}
