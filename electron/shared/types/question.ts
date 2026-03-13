import type { QuestionId, CaptureId, IsoDateTimeString } from './common'

export interface QuestionRecord {
  id: QuestionId
  createdAt: IsoDateTimeString
  pageRefs: number[]
  imageRefs: CaptureId[]
  contextText?: string
  question: string
  answer: string
}

export interface QuestionListItemDto {
  id: QuestionId
  title: string
  createdAt: IsoDateTimeString
  pageRefs: number[]
  imageCount: number
  hasAnswer: boolean
  answerStatus: 'answered' | 'pending'
}
