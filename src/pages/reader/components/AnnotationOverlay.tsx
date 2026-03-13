import { useRef, useState, useCallback, useEffect } from 'react'
import type { AnnotationGroupRecord } from '@shared/types/annotation'
import { getAnnotationColor } from '@/shared/utils/annotationColors'
import { useReaderWorkspaceStore } from '@/app/store/useReaderWorkspaceStore'

interface AnnotationOverlayProps {
  pageNumber: number
  scale: number
  viewportWidth: number
  viewportHeight: number
  annotationMode: boolean
  groups: AnnotationGroupRecord[]
  hoveredGroupId?: string
  onAddRect: (page: number, x: number, y: number, width: number, height: number) => void
  onQuestionCapture?: (page: number, rect: { x: number; y: number; w: number; h: number }, screenPos: { x: number; y: number }) => void
}

interface DrawingRect {
  startX: number
  startY: number
  currentX: number
  currentY: number
}

export function AnnotationOverlay({
  pageNumber,
  scale,
  groups,
  hoveredGroupId,
  onAddRect,
  onQuestionCapture,
}: AnnotationOverlayProps) {
  const overlayRef = useRef<HTMLDivElement>(null)
  const [drawing, setDrawing] = useState<DrawingRect | null>(null)
  const [questionDrawing, setQuestionDrawing] = useState<DrawingRect | null>(null)
  const [altHeld, setAltHeld] = useState(false)
  const annotationMode = useReaderWorkspaceStore((s) => s.annotationMode)
  const activePanels = useReaderWorkspaceStore((s) => s.activePanels)

  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.key === 'Alt') setAltHeld(true) }
    const up = (e: KeyboardEvent) => { if (e.key === 'Alt') setAltHeld(false) }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  const getRelativePos = useCallback(
    (e: React.MouseEvent) => {
      const el = overlayRef.current
      if (!el) return { x: 0, y: 0 }
      const rect = el.getBoundingClientRect()
      return { x: e.clientX - rect.left, y: e.clientY - rect.top }
    },
    [],
  )

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return
      if (!useReaderWorkspaceStore.getState().annotationMode) return
      e.preventDefault()
      const pos = getRelativePos(e)
      setDrawing({ startX: pos.x, startY: pos.y, currentX: pos.x, currentY: pos.y })
    },
    [getRelativePos],
  )

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!drawing) return
      e.preventDefault()
      const pos = getRelativePos(e)
      setDrawing((prev) => (prev ? { ...prev, currentX: pos.x, currentY: pos.y } : null))
    },
    [drawing, getRelativePos],
  )

  const handleMouseUp = useCallback(
    (e: React.MouseEvent) => {
      if (!drawing) return
      e.preventDefault()
      const x = Math.min(drawing.startX, drawing.currentX)
      const y = Math.min(drawing.startY, drawing.currentY)
      const w = Math.abs(drawing.currentX - drawing.startX)
      const h = Math.abs(drawing.currentY - drawing.startY)
      setDrawing(null)
      if (w < 5 || h < 5) return
      if (!useReaderWorkspaceStore.getState().annotationMode) return
      onAddRect(pageNumber, x / scale, y / scale, w / scale, h / scale)
    },
    [drawing, scale, pageNumber, onAddRect],
  )

  const handleQMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0 || !e.altKey) return
      e.preventDefault()
      e.stopPropagation()
      const pos = getRelativePos(e)
      setQuestionDrawing({ startX: pos.x, startY: pos.y, currentX: pos.x, currentY: pos.y })
    },
    [getRelativePos],
  )

  const handleQMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!questionDrawing) return
      e.preventDefault()
      const pos = getRelativePos(e)
      setQuestionDrawing((prev) => (prev ? { ...prev, currentX: pos.x, currentY: pos.y } : null))
    },
    [questionDrawing, getRelativePos],
  )

  const handleQMouseUp = useCallback(
    (e: React.MouseEvent) => {
      if (!questionDrawing) return
      e.preventDefault()
      const x = Math.min(questionDrawing.startX, questionDrawing.currentX)
      const y = Math.min(questionDrawing.startY, questionDrawing.currentY)
      const w = Math.abs(questionDrawing.currentX - questionDrawing.startX)
      const h = Math.abs(questionDrawing.currentY - questionDrawing.startY)
      setQuestionDrawing(null)
      if (w < 5 || h < 5) return
      onQuestionCapture?.(pageNumber, { x: x / scale, y: y / scale, w: w / scale, h: h / scale }, { x: e.clientX, y: e.clientY })
    },
    [questionDrawing, scale, pageNumber, onQuestionCapture],
  )

  const activeGroups = groups.filter((g) => g.status === 'active')
  const showAllRects = annotationMode
  const showHoveredOnly = activePanels.includes('translation')

  const drawingStyle = drawing
    ? {
        left: Math.min(drawing.startX, drawing.currentX),
        top: Math.min(drawing.startY, drawing.currentY),
        width: Math.abs(drawing.currentX - drawing.startX),
        height: Math.abs(drawing.currentY - drawing.startY),
      }
    : null

  const qDrawingStyle = questionDrawing
    ? {
        left: Math.min(questionDrawing.startX, questionDrawing.currentX),
        top: Math.min(questionDrawing.startY, questionDrawing.currentY),
        width: Math.abs(questionDrawing.currentX - questionDrawing.startX),
        height: Math.abs(questionDrawing.currentY - questionDrawing.startY),
      }
    : null

  const showQuestionOverlay = (altHeld && !annotationMode) || questionDrawing !== null

  return (
    <>
      {/* Visual layer: always present, never interactive */}
      <div className="absolute inset-0" style={{ pointerEvents: 'none', zIndex: 2 }}>
        {activeGroups.map((group) => {
          const isHovered = hoveredGroupId === group.groupId
          const shouldShow = showAllRects || (showHoveredOnly && isHovered)
          if (!shouldShow) return null

          const color = getAnnotationColor(group.colorToken)
          return group.rects
            .filter((r) => r.page === pageNumber)
            .map((r) => (
              <div
                key={r.rectId}
                className="absolute transition-all duration-200 ease-out"
                style={{
                  left: r.x * scale,
                  top: r.y * scale,
                  width: r.width * scale,
                  height: r.height * scale,
                  backgroundColor: isHovered
                    ? color.fill.replace(/[\d.]+\)$/, '0.35)')
                    : color.fill,
                  border: `1.5px solid ${isHovered ? color.border.replace(/[\d.]+\)$/, '0.9)') : color.border}`,
                  borderRadius: 3,
                  boxShadow: isHovered
                    ? `0 0 12px 2px ${color.border.replace(/[\d.]+\)$/, '0.25)')}, inset 0 0 8px ${color.border.replace(/[\d.]+\)$/, '0.1)')}`
                    : 'none',
                  transform: isHovered ? 'scale(1.005)' : 'scale(1)',
                }}
              />
            ))
        })}
      </div>

      {/* Annotation interactive layer */}
      {annotationMode && (
        <div
          ref={overlayRef}
          className="absolute inset-0"
          style={{ pointerEvents: 'auto', cursor: 'crosshair', zIndex: 3 }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => { if (drawing) setDrawing(null) }}
        >
          {drawingStyle && (
            <div
              className="absolute"
              style={{
                ...drawingStyle,
                border: '2px dashed rgba(17,82,212,0.8)',
                backgroundColor: 'rgba(17,82,212,0.08)',
                borderRadius: 3,
                pointerEvents: 'none',
              }}
            />
          )}
        </div>
      )}

      {/* Question capture layer: Alt+drag when not in annotation mode */}
      {showQuestionOverlay && (
        <div
          ref={overlayRef}
          className="absolute inset-0"
          style={{ pointerEvents: 'auto', cursor: 'crosshair', zIndex: 3 }}
          onMouseDown={handleQMouseDown}
          onMouseMove={handleQMouseMove}
          onMouseUp={handleQMouseUp}
          onMouseLeave={() => { if (questionDrawing) setQuestionDrawing(null) }}
        >
          {qDrawingStyle && (
            <div
              className="absolute"
              style={{
                ...qDrawingStyle,
                border: '2px dashed rgba(17,82,212,0.8)',
                backgroundColor: 'rgba(17,82,212,0.08)',
                borderRadius: 3,
                pointerEvents: 'none',
              }}
            />
          )}
        </div>
      )}
    </>
  )
}
