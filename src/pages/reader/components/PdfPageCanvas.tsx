import { useEffect, useRef, useCallback } from 'react'
import type { PDFPageProxy } from 'pdfjs-dist'
import type { PaperSearchHitDto } from '@shared/types/search'
import type { AnnotationGroupRecord } from '@shared/types/annotation'
import { AnnotationOverlay } from './AnnotationOverlay'

interface PdfPageCanvasProps {
  page: PDFPageProxy
  pageNumber: number
  scale: number
  searchHits: PaperSearchHitDto[]
  activeSearchPage?: number
  annotationMode: boolean
  annotationGroups: AnnotationGroupRecord[]
  hoveredGroupId?: string
  onAddRect: (page: number, x: number, y: number, width: number, height: number, captureBase64?: string) => void
  onQuestionCapture?: (page: number, screenshotDataUrl: string, screenPos: { x: number; y: number }) => void
}

export function PdfPageCanvas({
  page,
  pageNumber,
  scale,
  searchHits,
  activeSearchPage,
  annotationMode,
  annotationGroups,
  hoveredGroupId,
  onAddRect,
  onQuestionCapture,
}: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const renderTaskRef = useRef<any>(null)

  const viewport = page.getViewport({ scale })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    if (renderTaskRef.current) {
      renderTaskRef.current.cancel()
    }

    const dpr = window.devicePixelRatio || 1
    const renderViewport = page.getViewport({ scale: scale * dpr })

    canvas.width = Math.floor(renderViewport.width)
    canvas.height = Math.floor(renderViewport.height)
    canvas.style.width = `${viewport.width}px`
    canvas.style.height = `${viewport.height}px`

    const renderTask = page.render({ canvas, viewport: renderViewport })
    renderTaskRef.current = renderTask

    renderTask.promise.catch((err: any) => {
      if (
        err?.name === 'RenderingCancelledException' ||
        err?.message?.includes('Rendering cancelled')
      ) return
      console.error(`Failed to render page ${pageNumber}:`, err)
    })

    return () => {
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel()
        renderTaskRef.current = null
      }
    }
  }, [page, scale])

  const captureRect = useCallback(
    (pdfX: number, pdfY: number, pdfW: number, pdfH: number): string | undefined => {
      try {
        const srcCanvas = canvasRef.current
        if (!srcCanvas) return undefined

        const dpr = window.devicePixelRatio || 1
        const srcSx = Math.round(pdfX * scale * dpr)
        const srcSy = Math.round(pdfY * scale * dpr)
        const srcSw = Math.round(pdfW * scale * dpr)
        const srcSh = Math.round(pdfH * scale * dpr)

        if (srcSw <= 0 || srcSh <= 0) return undefined

        const cropCanvas = document.createElement('canvas')
        cropCanvas.width = srcSw
        cropCanvas.height = srcSh
        const ctx = cropCanvas.getContext('2d')
        if (!ctx) return undefined

        ctx.drawImage(srcCanvas, srcSx, srcSy, srcSw, srcSh, 0, 0, srcSw, srcSh)

        const dataUrl = cropCanvas.toDataURL('image/png')
        return dataUrl.split(',')[1]
      } catch (err) {
        console.error('Failed to capture rect:', err)
        return undefined
      }
    },
    [scale],
  )

  const handleAddRect = useCallback(
    (pg: number, x: number, y: number, w: number, h: number) => {
      const base64 = captureRect(x, y, w, h)
      onAddRect(pg, x, y, w, h, base64)
    },
    [captureRect, onAddRect],
  )

  const handleQuestionCapture = useCallback(
    (_pg: number, rect: { x: number; y: number; w: number; h: number }, screenPos: { x: number; y: number }) => {
      const base64 = captureRect(rect.x, rect.y, rect.w, rect.h)
      if (base64) {
        onQuestionCapture?.(pageNumber, `data:image/png;base64,${base64}`, screenPos)
      }
    },
    [captureRect, pageNumber, onQuestionCapture],
  )

  const pageHits = searchHits.filter((h) => h.page === pageNumber)

  return (
    <div
      className="relative bg-white shadow-md mb-4"
      style={{ width: viewport.width, height: viewport.height }}
      data-page-number={pageNumber}
    >
      <canvas ref={canvasRef} className="block" />

      {pageHits.length > 0 && (
        <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 1 }}>
          {pageHits.map((hit) =>
            hit.rects.map((rect, j) => (
              <div
                key={`${hit.sentenceId}-${j}`}
                className={`absolute rounded-sm ${
                  activeSearchPage === pageNumber
                    ? 'bg-amber-300/50 ring-2 ring-amber-400'
                    : 'bg-amber-200/40'
                }`}
                style={{
                  left: rect.x * (scale / viewport.scale),
                  top: rect.y * (scale / viewport.scale),
                  width: rect.width * (scale / viewport.scale),
                  height: rect.height * (scale / viewport.scale),
                }}
              />
            )),
          )}
        </div>
      )}

      <AnnotationOverlay
        pageNumber={pageNumber}
        scale={scale}
        viewportWidth={viewport.width}
        viewportHeight={viewport.height}
        annotationMode={annotationMode}
        groups={annotationGroups}
        hoveredGroupId={hoveredGroupId}
        onAddRect={handleAddRect}
        onQuestionCapture={handleQuestionCapture}
      />
    </div>
  )
}
