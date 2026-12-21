import type { CountDto } from './countApi'

type CountLine = Pick<CountDto['lines'][number], 'id' | 'countedQty' | 'damagedQty' | 'recountRequested'>
type CountSnapshot = Pick<CountDto, 'countingRound' | 'lines'>

export function recordingRows({ lines }: CountSnapshot) {
  const requested = lines.filter((line) => line.recountRequested)
  return requested.length ? requested : lines
}

/** The opening sheet was already replaced. Submit only the identities returned by that save. */
export function openingSubmission(saved: CountSnapshot) {
  return {
    expectedLineIds: saved.lines.map((line) => line.id),
    expectedCountingRound: saved.countingRound,
  }
}

export function countRequest(
  draft: CountSnapshot,
  values: Record<number, string>,
  damaged: Record<number, string>,
  submit: boolean,
) {
  return {
    expectedCountingRound: draft.countingRound,
    lines: countChanges(recordingRows(draft), values, damaged, submit),
  }
}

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
export function changedCountRows(previous: CountSnapshot, current: CountSnapshot) {
  if (previous.countingRound !== current.countingRound) return null
  const byId = new Map(previous.lines.map((line) => [line.id, line]))
  if (byId.size !== current.lines.length) return null
  const changed: CountDto['lines'] = []
  for (const line of current.lines) {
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
