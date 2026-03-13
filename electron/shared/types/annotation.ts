import type {
  AnnotationGroupId,
  RectId,
  CaptureId,
  IsoDateTimeString,
  PdfPageRect,
} from './common'

export interface AnnotationRectRecord extends PdfPageRect {
  rectId: RectId
  selectionOrder: number
  captureId: CaptureId
}

export interface TranslationBlockRecord {
  blockId: string
  order: number
  sourceCaptureIds: CaptureId[]
  text: string
}

export interface AnnotationTranslationRecord {
  status: 'idle' | 'processing' | 'completed' | 'failed'
  model?: string
  requestedAt?: IsoDateTimeString
  completedAt?: IsoDateTimeString
  resultBlocks: TranslationBlockRecord[]
  displayText: string
}

export interface AnnotationGroupRecord {
  groupId: AnnotationGroupId
  order: number
  colorToken: string
  status: 'active' | 'deleted'
  createdAt: IsoDateTimeString
  rects: AnnotationRectRecord[]
  translation: AnnotationTranslationRecord
}
