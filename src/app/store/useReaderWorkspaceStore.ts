import { create } from 'zustand'
import type { AnnotationGroupId, CaptureId, CitationId, PdfRect } from '@shared/types/common'
import type { PaperSearchHitDto } from '@shared/types/search'

export type PanelType = 'pdf' | 'translation' | 'questions' | 'chat' | 'history'
export type ReaderPanelMode = PanelType | 'annotation'

interface ReaderWorkspaceState {
  activePanels: PanelType[]
  panelMode: ReaderPanelMode
  annotationMode: boolean
  activeGroupId?: AnnotationGroupId
  hoveredGroupId?: AnnotationGroupId
  hoveredCaptureId?: CaptureId
  hoveredCitationId?: CitationId
  activePdfPage?: number
  pdfTotalPages: number
  pdfZoom: number
  scrollToPage?: number
  pendingQuestionDraft?: string
  /** 跳转 AI 时预填：文字 + 可选图片 base64 dataUrls */
  chatPrefill: { text: string; imageDataUrls?: string[] } | null
  searchQuery: string
  searchHits: PaperSearchHitDto[]
  searchActiveIndex: number
  searchOpen: boolean
  annotationVersion: number
  citationHighlightPage?: number
  citationHighlightRects: PdfRect[]
}

interface ReaderWorkspaceActions {
  togglePanel: (panel: PanelType, action: 'add' | 'remove') => void
  reorderPanels: (fromIndex: number, toIndex: number) => void
  setPanelMode: (mode: ReaderPanelMode) => void
  setAnnotationMode: (enabled: boolean) => void
  setActiveGroup: (groupId?: AnnotationGroupId) => void
  setHoveredGroup: (groupId?: AnnotationGroupId) => void
  setHoveredCapture: (captureId?: CaptureId) => void
  setHoveredCitation: (citationId?: CitationId) => void
  setActivePdfPage: (page?: number) => void
  setPdfTotalPages: (total: number) => void
  setPdfZoom: (zoom: number) => void
  setScrollToPage: (page?: number) => void
  setPendingQuestionDraft: (text?: string) => void
  setChatPrefill: (prefill: { text: string; imageDataUrls?: string[] } | null) => void
  setSearchQuery: (query: string) => void
  setSearchHits: (hits: PaperSearchHitDto[]) => void
  setSearchActiveIndex: (index: number) => void
  setSearchOpen: (open: boolean) => void
  bumpAnnotationVersion: () => void
  setCitationHighlight: (page?: number, rects?: PdfRect[]) => void
  resetWorkspace: () => void
}

const MAX_PANELS = 4

const initialState: ReaderWorkspaceState = {
  activePanels: ['pdf', 'translation'],
  panelMode: 'translation',
  annotationMode: false,
  pdfTotalPages: 0,
  pdfZoom: 1,
  chatPrefill: null,
  searchQuery: '',
  searchHits: [],
  searchActiveIndex: -1,
  searchOpen: false,
  annotationVersion: 0,
  citationHighlightRects: [],
}

export const useReaderWorkspaceStore = create<
  ReaderWorkspaceState & ReaderWorkspaceActions
>((set) => ({
  ...initialState,
  togglePanel: (panel, action) =>
    set((s) => {
      if (action === 'remove') {
        if (!s.activePanels.includes(panel)) return s
        const next = s.activePanels.filter((p) => p !== panel)
        if (next.length === 0) return s
        return { activePanels: next, panelMode: next.find((p) => p !== 'pdf') ?? next[0] }
      }
      if (s.activePanels.includes(panel)) return s
      if (s.activePanels.length >= MAX_PANELS) return s
      const next = [...s.activePanels, panel]
      return { activePanels: next, panelMode: next.find((p) => p !== 'pdf') ?? next[0] }
    }),
  reorderPanels: (fromIndex, toIndex) =>
    set((s) => {
      if (fromIndex === toIndex) return s
      const next = [...s.activePanels]
      const [moved] = next.splice(fromIndex, 1)
      next.splice(toIndex, 0, moved)
      return { activePanels: next }
    }),
  setPanelMode: (mode) => {
    if (mode === 'annotation') {
      set({ annotationMode: true })
    } else {
      set((s) => {
        const hasPdf = s.activePanels.includes('pdf')
        if (hasPdf && mode !== 'pdf') {
          return { activePanels: ['pdf', mode], panelMode: mode }
        }
        return { activePanels: [mode], panelMode: mode }
      })
    }
  },
  setAnnotationMode: (enabled) => set({ annotationMode: enabled }),
  setActiveGroup: (groupId) => set({ activeGroupId: groupId }),
  setHoveredGroup: (groupId) => set({ hoveredGroupId: groupId }),
  setHoveredCapture: (captureId) => set({ hoveredCaptureId: captureId }),
  setHoveredCitation: (citationId) => set({ hoveredCitationId: citationId }),
  setActivePdfPage: (page) => set({ activePdfPage: page }),
  setPdfTotalPages: (total) => set({ pdfTotalPages: total }),
  setPdfZoom: (zoom) => set({ pdfZoom: zoom }),
  setScrollToPage: (page) => set({ scrollToPage: page }),
  setPendingQuestionDraft: (text) => set({ pendingQuestionDraft: text }),
  setChatPrefill: (prefill) => set({ chatPrefill: prefill }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  setSearchHits: (hits) => set({ searchHits: hits }),
  setSearchActiveIndex: (index) => set({ searchActiveIndex: index }),
  setSearchOpen: (open) => set({ searchOpen: open }),
  bumpAnnotationVersion: () => set((s) => ({ annotationVersion: s.annotationVersion + 1 })),
  setCitationHighlight: (page, rects) => set({ citationHighlightPage: page, citationHighlightRects: rects ?? [] }),
  resetWorkspace: () => set(initialState),
}))
