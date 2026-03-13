import type { ProjectId, QuestionId, CaptureId, CitationId, SentenceId, PdfRect } from '../types/common'

export interface ImportArxivInput {
  arxivUrl: string
}

export interface ImportArxivOutput {
  projectId: ProjectId
  title: string
}

export interface CreateQuestionInput {
  pageRefs: number[]
  imageRefs: CaptureId[]
  contextText?: string
  question: string
}

export interface SaveQuestionCaptureInput {
  captureBase64: string
}

export interface SaveQuestionCaptureOutput {
  captureId: CaptureId
}

export interface UpdateQuestionAnswerInput {
  questionId: QuestionId
  answer: string
}

export interface AddAnnotationRectInput {
  page: number
  x: number
  y: number
  width: number
  height: number
  captureBase64?: string
}

export interface UploadAttachmentInput {
  fileName: string
  mimeType: string
  base64: string
}

export interface UploadAttachmentIpcPayload {
  fileName: string
  mimeType: string
  tmpPath: string
}

export interface UploadAttachmentOutput {
  attachment: import('../types/chat').ChatAttachment
  dataUrl: string
}

export interface SendChatMessageInput {
  text: string
  linkedQuestionId?: QuestionId
  attachmentIds?: string[]
}

export interface RegenerateChatInput {
  messageId: string
  newText: string
  attachmentIds?: string[]
}

export interface RenameChatInput {
  chatId: string
  title: string
}

export interface PinChatInput {
  chatId: string
  pinned: boolean
}

export interface DeleteChatInput {
  chatId: string
}

export interface GenerateTitleInput {
  chatId: string
  userMessage: string
  aiResponse: string
}

export interface SearchChatHistoryInput {
  query: string
}

export interface CorrectCitationInput {
  citationId: CitationId
  page: number
  sentenceId: SentenceId
  rects: PdfRect[]
}

export interface SearchInPaperInput {
  query: string
}

export interface ListProjectsOutput {
  projects: import('../types/project').LibraryCardDto[]
}

export interface ListQuestionsOutput {
  items: import('../types/question').QuestionListItemDto[]
}

export interface GetQuestionDetailOutput {
  question: import('../types/question').QuestionRecord
  captures: import('../types/capture').CaptureRecord[]
  /** Base64 data URLs for question screenshots (from imageRefs) */
  imageDataUrls: string[]
}

export interface GetAnnotationGroupsOutput {
  groups: import('../types/annotation').AnnotationGroupRecord[]
}

export interface TranslateAllAnnotationGroupsOutput {
  groups: import('../types/annotation').AnnotationGroupRecord[]
}

export interface ListChatSessionsOutput {
  sessions: import('../types/chat').ChatSessionRecord[]
}

export interface GetChatSessionOutput {
  session: import('../types/chat').ChatSessionDetailRecord
}

export interface SearchInPaperOutput {
  hits: import('../types/search').PaperSearchHitDto[]
}

export interface SearchChatHistoryOutput {
  groups: import('../types/search').ChatSearchGroupDto[]
}

// Events
export interface QuestionsFileChangedEvent {
  projectId: ProjectId
  changedAt: string
  reason: 'external-edit' | 'internal-write' | 'watcher-reload'
}

export interface ProjectImportProgressEvent {
  projectId?: ProjectId
  stage:
    | 'parseArxivId'
    | 'fetchMetadata'
    | 'downloadPdf'
    | 'initReadingDir'
    | 'initInternalDir'
    | 'buildIndex'
    | 'completed'
    | 'failed'
  message: string
  progress?: number
}

export interface TranslationChunkEvent {
  projectId: ProjectId
  groupId: string
  chunk: string
  done: boolean
}

export interface ChatChunkEvent {
  projectId: ProjectId
  chatId: string
  chunk: string
  done: boolean
}
