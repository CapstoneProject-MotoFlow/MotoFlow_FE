export type Assignment = {
  documentId: number
  canAssign: boolean
  blockedMessage: string | null
  noticeMessage: string | null
  current: { assigneeId: number; assigneeName: string } | null
  eligibleAssignees: {
    id: number
    username: string
    fullName: string
    self: boolean
    openTasks: number
  }[]
  history: {
    id: number
    assigneeName: string
    assignedByName: string
    assignedAt: string
  }[]
}
