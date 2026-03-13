import type {
  ChatId,
  MessageId,
  QuestionId,
  IsoDateTimeString,
} from './common'
import type { CitationRecord } from './citation'

export interface ChatAttachment {
  attachmentId: string
  type: 'image' | 'file'
  fileName: string
  mimeType: string
  storagePath: string
}

export interface ChatSessionRecord {
  chatId: ChatId
  title: string
  messageCount: number
  pinned?: boolean
  createdAt: IsoDateTimeString
  updatedAt: IsoDateTimeString
}

export interface ChatContextRecord {
  pdfMode: 'upload-each-session'
  pdfUploaded: boolean
  uploadedAt?: IsoDateTimeString
  model: string
}

export interface ChatMessageRecord {
  messageId: MessageId
  role: 'user' | 'assistant'
  text: string
  linkedQuestionId?: QuestionId
  citations?: CitationRecord[]
  attachments?: ChatAttachment[]
  createdAt: IsoDateTimeString
}

export interface ChatSessionDetailRecord {
  chatId: ChatId
  title: string
  context: ChatContextRecord
  messages: ChatMessageRecord[]
  createdAt: IsoDateTimeString
  updatedAt: IsoDateTimeString
}
