import type { DocumentLink } from './types'

export function uniqueDocumentLinks(records: DocumentLink[]) {
  const seen = new Set<string>()
  return records.filter((record) => {
    const key = `${record.recordType}:${record.id}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
