import type { SentenceId, BlockId, PdfRect, ChatId, MessageId } from './common'

export interface PdfBlockRecord {
  blockId: BlockId
  text: string
  rects: PdfRect[]
}

export interface PdfPageTextRecord {
  page: number
  blocks: PdfBlockRecord[]
}

export interface SentenceIndexRecord {
  sentenceId: SentenceId
  page: number
  blockId: BlockId
  orderInPage: number
  text: string
  normalizedText: string
  rects: PdfRect[]
}

export interface PaperSearchHitDto {
  sentenceId: SentenceId
  page: number
  snippet: string
  rects: PdfRect[]
}

export interface CitationJumpTargetDto {
  page: number
  rects: PdfRect[]
  sentenceId: SentenceId
}

export interface ChatSearchHitDto {
  chatId: ChatId
  messageId: MessageId
  snippet: string
  score: number
}

export interface ChatSearchGroupDto {
  chatId: ChatId
  chatTitle: string
  hits: ChatSearchHitDto[]
}
