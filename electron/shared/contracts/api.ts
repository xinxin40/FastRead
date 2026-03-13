import type { ApiResult, ProjectId, QuestionId, ChatId, CitationId } from '../types/common'
import type { SaveSettingsInput } from '../types/settings'
import type { ProjectOverviewDto } from '../types/project'
import type { QuestionRecord } from '../types/question'
import type { AnnotationGroupRecord } from '../types/annotation'
import type { ChatSessionRecord } from '../types/chat'
import type { SummaryRecord } from '../types/summary'
import type { CitationJumpTargetDto } from '../types/search'
import type {
  ImportArxivInput,
  ImportArxivOutput,
  ListProjectsOutput,
  CreateQuestionInput,
  UpdateQuestionAnswerInput,
  ListQuestionsOutput,
  GetQuestionDetailOutput,
  AddAnnotationRectInput,
  GetAnnotationGroupsOutput,
  TranslateAllAnnotationGroupsOutput,
  ListChatSessionsOutput,
  GetChatSessionOutput,
  SendChatMessageInput,
  RegenerateChatInput,
  RenameChatInput,
  PinChatInput,
  DeleteChatInput,
  UploadAttachmentInput,
  UploadAttachmentOutput,
  SearchChatHistoryInput,
  SearchChatHistoryOutput,
  CorrectCitationInput,
  SearchInPaperInput,
  SearchInPaperOutput,
  QuestionsFileChangedEvent,
} from './ipc-types'

export interface SettingsAPI {
  getSettings(): Promise<ApiResult<SaveSettingsInput>>
  saveSettings(input: SaveSettingsInput): Promise<ApiResult<void>>
  validateSettings(input: SaveSettingsInput): Promise<ApiResult<void>>
}

export interface LibraryAPI {
  listProjects(): Promise<ApiResult<ListProjectsOutput>>
  searchProjects(query: string): Promise<ApiResult<ListProjectsOutput>>
  importFromArxiv(input: ImportArxivInput): Promise<ApiResult<ImportArxivOutput>>
}

export interface ProjectAPI {
  getProject(projectId: ProjectId): Promise<ApiResult<ProjectOverviewDto>>
  openProject(projectId: ProjectId): Promise<ApiResult<ProjectOverviewDto>>
  getPdfPath(projectId: ProjectId): Promise<ApiResult<string>>
}

export interface QuestionsAPI {
  listQuestions(projectId: ProjectId): Promise<ApiResult<ListQuestionsOutput>>
  getQuestionDetail(
    projectId: ProjectId,
    questionId: QuestionId,
  ): Promise<ApiResult<GetQuestionDetailOutput>>
  createQuestion(
    projectId: ProjectId,
    input: CreateQuestionInput,
  ): Promise<ApiResult<QuestionRecord>>
  updateQuestionAnswer(
    projectId: ProjectId,
    input: UpdateQuestionAnswerInput,
  ): Promise<ApiResult<QuestionRecord>>
  deleteQuestion(projectId: ProjectId, questionId: QuestionId): Promise<ApiResult<void>>
  sendQuestionToChat(
    projectId: ProjectId,
    questionId: QuestionId,
  ): Promise<ApiResult<SendChatMessageInput>>
  saveQuestionCapture(
    projectId: ProjectId,
    input: import('./ipc-types').SaveQuestionCaptureInput,
  ): Promise<ApiResult<import('./ipc-types').SaveQuestionCaptureOutput>>
  onQuestionsFileChanged(
    callback: (event: QuestionsFileChangedEvent) => void,
  ): () => void
}

export interface AnnotationsAPI {
  getAnnotationGroups(
    projectId: ProjectId,
  ): Promise<ApiResult<GetAnnotationGroupsOutput>>
  startAnnotationSession(projectId: ProjectId): Promise<ApiResult<void>>
  addRect(
    projectId: ProjectId,
    input: AddAnnotationRectInput,
  ): Promise<ApiResult<AnnotationGroupRecord>>
  nextGroup(projectId: ProjectId): Promise<ApiResult<AnnotationGroupRecord>>
  undoCurrentSession(
    projectId: ProjectId,
  ): Promise<ApiResult<GetAnnotationGroupsOutput>>
  deleteLastGroup(
    projectId: ProjectId,
  ): Promise<ApiResult<GetAnnotationGroupsOutput>>
  clearAll(
    projectId: ProjectId,
  ): Promise<ApiResult<void>>
  translateNew(
    projectId: ProjectId,
  ): Promise<ApiResult<TranslateAllAnnotationGroupsOutput>>
  translateAll(
    projectId: ProjectId,
  ): Promise<ApiResult<TranslateAllAnnotationGroupsOutput>>
  clearSession(projectId: ProjectId): Promise<ApiResult<void>>
  onTranslationChunk(
    callback: (event: import('./ipc-types').TranslationChunkEvent) => void,
  ): () => void
}

export interface ChatsAPI {
  listSessions(projectId: ProjectId): Promise<ApiResult<ListChatSessionsOutput>>
  createSession(projectId: ProjectId): Promise<ApiResult<ChatSessionRecord>>
  getSession(
    projectId: ProjectId,
    chatId: ChatId,
  ): Promise<ApiResult<GetChatSessionOutput>>
  sendMessage(
    projectId: ProjectId,
    chatId: ChatId,
    input: SendChatMessageInput,
  ): Promise<ApiResult<GetChatSessionOutput>>
  searchHistory(
    projectId: ProjectId,
    input: SearchChatHistoryInput,
  ): Promise<ApiResult<SearchChatHistoryOutput>>
  correctCitation(
    projectId: ProjectId,
    chatId: ChatId,
    input: CorrectCitationInput,
  ): Promise<ApiResult<GetChatSessionOutput>>
  regenerate(
    projectId: ProjectId,
    chatId: ChatId,
    input: RegenerateChatInput,
  ): Promise<ApiResult<GetChatSessionOutput>>
  uploadAttachment(
    projectId: ProjectId,
    chatId: ChatId,
    input: UploadAttachmentInput,
  ): Promise<ApiResult<UploadAttachmentOutput>>
  readAttachment(
    projectId: ProjectId,
    storagePath: string,
  ): Promise<ApiResult<{ dataUrl: string }>>
  renameSession(
    projectId: ProjectId,
    input: RenameChatInput,
  ): Promise<ApiResult<void>>
  pinSession(
    projectId: ProjectId,
    input: PinChatInput,
  ): Promise<ApiResult<void>>
  deleteSession(
    projectId: ProjectId,
    input: DeleteChatInput,
  ): Promise<ApiResult<void>>
  generateTitle(
    projectId: ProjectId,
    input: import('./ipc-types').GenerateTitleInput,
  ): Promise<ApiResult<{ title: string }>>
  onChatChunk(
    callback: (event: import('./ipc-types').ChatChunkEvent) => void,
  ): () => void
}

export interface SummaryAPI {
  getSummary(projectId: ProjectId): Promise<ApiResult<SummaryRecord | null>>
  generateSummary(projectId: ProjectId): Promise<ApiResult<SummaryRecord>>
}

export interface SearchAPI {
  searchInPaper(
    projectId: ProjectId,
    input: SearchInPaperInput,
  ): Promise<ApiResult<SearchInPaperOutput>>
  jumpToCitation(
    projectId: ProjectId,
    citationId: CitationId,
  ): Promise<ApiResult<CitationJumpTargetDto>>
}

export interface FastreadAPI {
  settings: SettingsAPI
  library: LibraryAPI
  project: ProjectAPI
  questions: QuestionsAPI
  annotations: AnnotationsAPI
  chats: ChatsAPI
  summary: SummaryAPI
  search: SearchAPI
}
