import { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import * as pdfjsLib from 'pdfjs-dist'
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import { useReaderWorkspaceStore } from '@/app/store/useReaderWorkspaceStore'
import { unwrapResult, getApi } from '@/shared/api/client'
import { PdfPageCanvas } from './PdfPageCanvas'
import { QuickQuestionPopup } from './QuickQuestionPopup'
import type { AnnotationGroupRecord } from '@shared/types/annotation'

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString()

interface PdfViewerPanelProps {
  projectId: string
  dragHandleProps?: unknown
}

export function PdfViewerPanel({ projectId }: PdfViewerPanelProps) {
  const {
    pdfZoom,
    setPdfZoom,
    activePdfPage,
    setActivePdfPage,
    setPdfTotalPages,
    scrollToPage,
    setScrollToPage,
    searchHits,
    searchActiveIndex,
    annotationMode,
    hoveredGroupId,
    annotationVersion,
    bumpAnnotationVersion,
  } = useReaderWorkspaceStore()

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null)
  const [pages, setPages] = useState<PDFPageProxy[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [annotationGroups, setAnnotationGroups] = useState<AnnotationGroupRecord[]>([])
  const [statusBarVisible, setStatusBarVisible] = useState(false)
  const [containerWidth, setContainerWidth] = useState(0)
  const [fitWidthMode, setFitWidthMode] = useState(true)
  const [quickQuestion, setQuickQuestion] = useState<{
    screenshotDataUrl: string
    page: number
    screenPos: { x: number; y: number }
  } | null>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map())

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setPdfDoc(null)
    setPages([])
    setFitWidthMode(true)

    loadPdf(cancelled)

    return () => {
      cancelled = true
      if (pdfDoc) {
        pdfDoc.destroy()
      }
    }
  }, [projectId])

  const loadPdf = async (cancelled: boolean) => {
    try {
      const pdfPath = await unwrapResult(getApi().project.getPdfPath(projectId))
      if (cancelled) return

      const url = `fastread-file://host/${encodeURIComponent(pdfPath)}`

      const doc = await pdfjsLib.getDocument({ url }).promise
      if (cancelled) {
        doc.destroy()
        return
      }

      setPdfDoc(doc)
      setPdfTotalPages(doc.numPages)
      setActivePdfPage(1)

      const loadedPages: PDFPageProxy[] = []
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i)
        if (cancelled) return
        loadedPages.push(page)
      }

      setPages(loadedPages)
      setLoading(false)
    } catch (err: any) {
      if (!cancelled) {
        setError(err?.message || 'Failed to load PDF')
        setLoading(false)
      }
    }
  }

  useEffect(() => {
    const el = scrollContainerRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width)
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [loading])

  useEffect(() => {
    if (!fitWidthMode || pages.length === 0 || containerWidth <= 0) return
    const naturalWidth = pages[0].getViewport({ scale: 1 }).width
    const padding = 16
    const fitZoom = (containerWidth - padding) / naturalWidth
    setPdfZoom(Math.max(0.5, Math.min(3, fitZoom)))
  }, [fitWidthMode, pages, containerWidth])

  const reloadAnnotationGroups = useCallback(async () => {
    try {
      const data = await unwrapResult(getApi().annotations.getAnnotationGroups(projectId))
      setAnnotationGroups(data.groups)
    } catch { /* ignore */ }
  }, [projectId])

  useEffect(() => {
    reloadAnnotationGroups()
  }, [projectId, annotationVersion])

  const handleAddRect = useCallback(
    async (page: number, x: number, y: number, width: number, height: number, captureBase64?: string) => {
      try {
        await unwrapResult(getApi().annotations.addRect(projectId, { page, x, y, width, height, captureBase64 }))
        bumpAnnotationVersion()
      } catch (err) {
        console.error('Failed to add annotation rect:', err)
      }
    },
    [projectId, bumpAnnotationVersion],
  )

  const handleQuestionCapture = useCallback(
    (page: number, screenshotDataUrl: string, screenPos: { x: number; y: number }) => {
      setQuickQuestion({ screenshotDataUrl, page, screenPos })
    },
    [],
  )

  const handleQuickQuestionSubmit = useCallback(
    async (question: string) => {
      if (!quickQuestion) return
      const api = getApi()
      const saveCapture = api?.questions?.saveQuestionCapture
      if (typeof saveCapture !== 'function') {
        alert('请重启应用以加载最新功能（saveQuestionCapture 不可用）')
        return
      }
      try {
        const base64 = quickQuestion.screenshotDataUrl.split(',')[1]
        if (!base64) return
        const { captureId } = await unwrapResult(
          saveCapture(projectId, { captureBase64: base64 }),
        )
        await unwrapResult(
          api.questions.createQuestion(projectId, {
            pageRefs: [quickQuestion.page],
            imageRefs: [captureId],
            question,
          }),
        )
        setQuickQuestion(null)
        window.dispatchEvent(new CustomEvent('fastread:questionsRefresh'))
      } catch (err: any) {
        console.error('Failed to save quick question:', err)
        alert(err?.message || '保存失败，请重试')
      }
    },
    [projectId, quickQuestion],
  )

  useEffect(() => {
    if (scrollToPage && scrollToPage > 0) {
      scrollToPageElement(scrollToPage)
      setScrollToPage(undefined)
    }
  }, [scrollToPage])

  const scrollToPageElement = useCallback((pageNum: number) => {
    const container = scrollContainerRef.current
    if (!container) return

    const pageEl = container.querySelector(`[data-page-number="${pageNum}"]`)
    if (pageEl) {
      pageEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container || pages.length === 0) return

    const handleScroll = () => {
      const containerRect = container.getBoundingClientRect()
      const containerCenter = containerRect.top + containerRect.height / 2

      let closestPage = 1
      let closestDistance = Infinity

      for (const [pageNum, el] of pageRefs.current) {
        const rect = el.getBoundingClientRect()
        const pageCenter = rect.top + rect.height / 2
        const distance = Math.abs(pageCenter - containerCenter)
        if (distance < closestDistance) {
          closestDistance = distance
          closestPage = pageNum
        }
      }

      setActivePdfPage(closestPage)
    }

    container.addEventListener('scroll', handleScroll, { passive: true })
    return () => container.removeEventListener('scroll', handleScroll)
  }, [pages])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return

      if (e.key === 'a' || e.key === 'A') {
        if (e.ctrlKey || e.metaKey || e.altKey) return
        if (!useReaderWorkspaceStore.getState().annotationMode) return
        e.preventDefault()
        getApi()
          .annotations.nextGroup(projectId)
          .then(() => bumpAnnotationVersion())
          .catch((err: any) => console.error('nextGroup failed:', err))
        return
      }

      if (e.key === 'z' && (e.ctrlKey || e.metaKey) && !e.shiftKey) {
        if (!useReaderWorkspaceStore.getState().annotationMode) return
        e.preventDefault()
        getApi()
          .annotations.undoCurrentSession(projectId)
          .then(() => bumpAnnotationVersion())
          .catch((err: any) => console.error('undo failed:', err))
        return
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [projectId, bumpAnnotationVersion])

  useEffect(() => {
    const el = scrollContainerRef.current
    if (!el) return

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      e.stopPropagation()

      setFitWidthMode(false)
      const current = useReaderWorkspaceStore.getState().pdfZoom
      const delta = e.deltaY > 0 ? -0.1 : 0.1
      const next = Math.round((current + delta) * 10) / 10
      setPdfZoom(Math.max(0.5, Math.min(3, next)))
    }

    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleWheel)
  }, [loading])

  const activeSearchHitPage =
    searchActiveIndex >= 0 && searchActiveIndex < useReaderWorkspaceStore.getState().searchHits.length
      ? useReaderWorkspaceStore.getState().searchHits[searchActiveIndex]?.page
      : undefined

  const registerPageRef = useCallback(
    (pageNumber: number, el: HTMLDivElement | null) => {
      if (el) {
        pageRefs.current.set(pageNumber, el)
      } else {
        pageRefs.current.delete(pageNumber)
      }
    },
    [],
  )

  const handleFitWidth = useCallback(() => {
    setFitWidthMode((prev) => !prev)
  }, [])

  if (loading) {
    return (
      <div className="flex-1 flex flex-col bg-slate-50 overflow-hidden">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center text-slate-400">
            <span className="material-symbols-outlined text-4xl mb-3 block animate-spin">
              progress_activity
            </span>
            <p className="text-sm">Loading PDF...</p>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex-1 flex flex-col bg-slate-50 overflow-hidden">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center text-red-400 p-8">
            <span className="material-symbols-outlined text-4xl mb-3 block">error</span>
            <p className="text-sm font-medium mb-1">Failed to load PDF</p>
            <p className="text-xs text-red-300">{error}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col bg-slate-50 overflow-hidden relative">
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-auto flex flex-col items-center py-4 px-2 select-none"
      >
        {pages.map((page, index) => {
          const pageNumber = index + 1
          return (
            <div
              key={pageNumber}
              ref={(el) => registerPageRef(pageNumber, el)}
              data-page-number={pageNumber}
            >
              <PdfPageCanvas
                page={page}
                pageNumber={pageNumber}
                scale={pdfZoom}
                searchHits={searchHits}
                activeSearchPage={activeSearchHitPage}
                annotationMode={annotationMode}
                annotationGroups={annotationGroups}
                hoveredGroupId={hoveredGroupId}
                onAddRect={handleAddRect}
                onQuestionCapture={handleQuestionCapture}
              />
            </div>
          )
        })}
      </div>

      {/* Floating status bar */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center">
        {statusBarVisible ? (
          <div className="flex items-center gap-2 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-full shadow-lg px-3 py-1.5 transition-all">
            <button
              className="p-1 hover:bg-slate-100 rounded-full transition-colors"
              onClick={() => { setFitWidthMode(false); setPdfZoom(Math.max(0.5, Math.round((pdfZoom - 0.1) * 10) / 10)) }}
              title="Zoom out"
            >
              <span className="material-symbols-outlined text-sm text-slate-500">remove</span>
            </button>
            <span className="text-xs font-semibold text-slate-600 w-10 text-center tabular-nums">
              {Math.round(pdfZoom * 100)}%
            </span>
            <button
              className="p-1 hover:bg-slate-100 rounded-full transition-colors"
              onClick={() => { setFitWidthMode(false); setPdfZoom(Math.min(3, Math.round((pdfZoom + 0.1) * 10) / 10)) }}
              title="Zoom in"
            >
              <span className="material-symbols-outlined text-sm text-slate-500">add</span>
            </button>
            <div className="h-4 w-px bg-slate-200" />
            <button
              className={`p-1 rounded-full transition-colors ${
                fitWidthMode
                  ? 'bg-primary/15 text-primary ring-1 ring-primary/30'
                  : 'hover:bg-slate-100 text-slate-500'
              }`}
              onClick={handleFitWidth}
              title={fitWidthMode ? 'Exit fit-width mode' : 'Fit to width'}
            >
              <span className="material-symbols-outlined text-sm">fit_width</span>
            </button>
            <div className="h-4 w-px bg-slate-200" />
            <button
              className="p-1 hover:bg-slate-100 rounded-full transition-colors disabled:opacity-30"
              disabled={!activePdfPage || activePdfPage <= 1}
              onClick={() => {
                if (activePdfPage && activePdfPage > 1) setScrollToPage(activePdfPage - 1)
              }}
              title="Previous page"
            >
              <span className="material-symbols-outlined text-sm text-slate-500">keyboard_arrow_up</span>
            </button>
            <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
              {activePdfPage ?? 1} / {pdfDoc?.numPages ?? 0}
            </span>
            <button
              className="p-1 hover:bg-slate-100 rounded-full transition-colors disabled:opacity-30"
              disabled={!activePdfPage || !pdfDoc || activePdfPage >= pdfDoc.numPages}
              onClick={() => {
                if (activePdfPage && pdfDoc && activePdfPage < pdfDoc.numPages) setScrollToPage(activePdfPage + 1)
              }}
              title="Next page"
            >
              <span className="material-symbols-outlined text-sm text-slate-500">keyboard_arrow_down</span>
            </button>
            <div className="h-4 w-px bg-slate-200" />
            <button
              className="p-0.5 hover:bg-slate-100 rounded-full transition-colors"
              onClick={() => setStatusBarVisible(false)}
              title="Minimize"
            >
              <span className="material-symbols-outlined text-sm text-slate-400">close</span>
            </button>
          </div>
        ) : (
          <button
            className="flex items-center gap-1 bg-white/90 backdrop-blur-sm border border-slate-200 rounded-full shadow-md px-3 py-1.5 hover:bg-white transition-all"
            onClick={() => setStatusBarVisible(true)}
            title="Show toolbar"
          >
            <span className="material-symbols-outlined text-sm text-slate-500">unfold_more</span>
            <span className="text-xs text-slate-500 tabular-nums">
              {activePdfPage ?? 1} / {pdfDoc?.numPages ?? 0}
            </span>
          </button>
        )}
      </div>

      {quickQuestion && (
        <QuickQuestionPopup
          anchorX={quickQuestion.screenPos.x}
          anchorY={quickQuestion.screenPos.y}
          screenshotDataUrl={quickQuestion.screenshotDataUrl}
          onSubmit={handleQuickQuestionSubmit}
          onCancel={() => setQuickQuestion(null)}
        />
      )}
    </div>
  )
}
