import type { SummaryId, IsoDateTimeString } from './common'

export interface SummaryRecord {
  summaryId: SummaryId
  text: string
  usesPdf: boolean
  usesQuestions: boolean
  usesNotes: boolean
  usesChats: boolean
  model: string
  generatedAt: IsoDateTimeString
  regeneratedCount: number
  createdAt: IsoDateTimeString
  updatedAt: IsoDateTimeString
}
