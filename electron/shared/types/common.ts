export type ProjectId = string
export type QuestionId = string
export type AnnotationGroupId = string
export type RectId = string
export type CaptureId = string
export type ChatId = string
export type MessageId = string
export type CitationId = string
export type SummaryId = string
export type SentenceId = string
export type BlockId = string

export type IsoDateTimeString = string

export interface PdfRect {
  x: number
  y: number
  width: number
  height: number
}

export interface PdfPageRect extends PdfRect {
  page: number
}

export interface AppError {
  code: string
  message: string
  details?: Record<string, unknown>
}

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: AppError }

export interface PageResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}
