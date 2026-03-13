import type { CaptureId, PdfRect, IsoDateTimeString } from './common'

export interface CaptureOwner {
  ownerType: 'annotationGroup' | 'question'
  ownerId: string
}

export interface CaptureRecord {
  captureId: CaptureId
  type: 'translation' | 'question'
  fileName: string
  relativePath: string
  page: number
  sourceRect: PdfRect
  owner: CaptureOwner
  createdAt: IsoDateTimeString
}
