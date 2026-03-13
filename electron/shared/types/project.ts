import type { ProjectId, IsoDateTimeString } from './common'
import type { SummaryRecord } from './summary'

export interface ProjectRecord {
  projectId: ProjectId
  arxivId: string
  title: string
  projectName: string
  authors: string[]
  abstract: string
  readingDirRelative: string
  pdfFileName: string
  questionsFileName: string
  notesFileName: string
  importStatus: 'ready' | 'processing' | 'failed'
  questionCount: number
  chatSessionCount: number
  annotationGroupCount: number
  hasSummary: boolean
  lastSummaryGeneratedAt?: IsoDateTimeString
  lastOpenedAt?: IsoDateTimeString
  createdAt: IsoDateTimeString
  updatedAt: IsoDateTimeString
}

export interface LibraryCardDto {
  projectId: ProjectId
  title: string
  authors: string[]
  summaryText?: string
  questionCount: number
  lastOpenedAt?: IsoDateTimeString
}

export interface ProjectOverviewDto {
  project: ProjectRecord
  summary?: SummaryRecord | null
}
