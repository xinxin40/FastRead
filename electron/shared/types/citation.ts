import type { CitationId, SentenceId, PdfRect, IsoDateTimeString } from './common'

export interface AnswerSpan {
  start: number
  end: number
}

export interface CitationResolvedLocation {
  page: number
  sentenceId: SentenceId
  rects: PdfRect[]
}

export interface CitationRecord {
  citationId: CitationId
  quoteText: string
  pageHint?: number
  answerSpan?: AnswerSpan
  matchState: 'resolved' | 'unresolved' | 'corrected'
  resolvedLocation?: CitationResolvedLocation
  userCorrected: boolean
  correctedAt?: IsoDateTimeString
  correctedBy?: 'user'
}
