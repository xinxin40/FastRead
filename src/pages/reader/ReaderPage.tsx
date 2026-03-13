import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAppStore } from '@/app/store/useAppStore'
import { useReaderWorkspaceStore, type PanelType } from '@/app/store/useReaderWorkspaceStore'
import type { DragHandleProps } from '@/shared/ui'
import { ReaderTopbar } from './components/ReaderTopbar'
import { PdfViewerPanel } from './components/PdfViewerPanel'
import { TranslationPanel } from './components/TranslationPanel'
import { QuestionPanel } from './components/QuestionPanel'
import { ChatPanel } from './components/ChatPanel'
import { HistorySearchPanel } from './components/HistorySearchPanel'

const MIN_PX = 120

const PANEL_COMPONENTS: Record<string, (props: { projectId: string; dragHandleProps?: DragHandleProps }) => React.JSX.Element> = {
  pdf: PdfViewerPanel,
  translation: TranslationPanel,
  questions: QuestionPanel,
  chat: ChatPanel,
  history: HistorySearchPanel,
}

export function ReaderPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const navigate = useNavigate()
  const { setCurrentProject } = useAppStore()
  const { activePanels, reorderPanels, resetWorkspace } = useReaderWorkspaceStore()

  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const [dragOver, setDragOver] = useState<number | null>(null)

  const [colSizes, setColSizes] = useState<number[] | null>(null)
  const [rowSizes, setRowSizes] = useState<[number, number] | null>(null)

  const resizeRef = useRef<{
    axis: 'col' | 'row'
    dividerIdx: number
    startPos: number
    startSizes: number[]
  } | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const prevPanelsKey = useRef('')
  useEffect(() => {
    const key = activePanels.join(',')
    if (key !== prevPanelsKey.current) {
      setColSizes(null)
      setRowSizes(null)
      prevPanelsKey.current = key
    }
  }, [activePanels])

  useEffect(() => {
    if (!projectId) {
      navigate('/library', { replace: true })
      return
    }
    setCurrentProject(projectId)
    resetWorkspace()
    return () => { resetWorkspace() }
  }, [projectId])

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const r = resizeRef.current
      const el = containerRef.current
      if (!r || !el) return

      const rect = el.getBoundingClientRect()
      if (r.axis === 'col') {
        const totalW = rect.width
        const delta = e.clientX - r.startPos
        const newSizes = [...r.startSizes]
        const a = Math.max(MIN_PX, r.startSizes[r.dividerIdx] + delta)
        const b = Math.max(MIN_PX, r.startSizes[r.dividerIdx + 1] - delta)
        const sum = r.startSizes[r.dividerIdx] + r.startSizes[r.dividerIdx + 1]
        newSizes[r.dividerIdx] = Math.min(a, sum - MIN_PX)
        newSizes[r.dividerIdx + 1] = sum - newSizes[r.dividerIdx]
        setColSizes(newSizes)
      } else {
        const totalH = rect.height
        const delta = e.clientY - r.startPos
        const newSizes = [...r.startSizes] as [number, number]
        const a = Math.max(MIN_PX, r.startSizes[0] + delta)
        const b = Math.max(MIN_PX, r.startSizes[1] - delta)
        const sum = r.startSizes[0] + r.startSizes[1]
        newSizes[0] = Math.min(a, sum - MIN_PX)
        newSizes[1] = sum - newSizes[0]
        setRowSizes(newSizes)
      }
    }

    const onUp = () => {
      resizeRef.current = null
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [])

  if (!projectId) return null

  const panelCount = activePanels.length
  const isGrid = panelCount === 4
  const chatVisible = activePanels.includes('chat')

  const startColResize = (dividerIdx: number, sizes: number[]) => (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    resizeRef.current = { axis: 'col', dividerIdx, startPos: e.clientX, startSizes: [...sizes] }
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
  }

  const startRowResize = (sizes: [number, number]) => (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    resizeRef.current = { axis: 'row', dividerIdx: 0, startPos: e.clientY, startSizes: [...sizes] }
    document.body.style.cursor = 'row-resize'
    document.body.style.userSelect = 'none'
  }

  const handlePanelDragStart = (idx: number) => (e: React.DragEvent) => {
    setDragFrom(idx)
    e.dataTransfer.effectAllowed = 'move'
  }
  const handlePanelDragOver = (idx: number) => (e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDragOver(idx)
  }
  const handlePanelDrop = (idx: number) => (e: React.DragEvent) => {
    e.preventDefault()
    if (dragFrom !== null && dragFrom !== idx) reorderPanels(dragFrom, idx)
    setDragFrom(null)
    setDragOver(null)
  }
  const handlePanelDragEnd = () => { setDragFrom(null); setDragOver(null) }

  const dragHandlers = (idx: number) => ({
    draggable: panelCount > 1 ? (true as const) : undefined,
    onDragStart: handlePanelDragStart(idx),
    onDragOver: handlePanelDragOver(idx),
    onDrop: handlePanelDrop(idx),
    onDragEnd: handlePanelDragEnd,
  })

  const renderPanelContent = (panel: PanelType, idx: number) => {
    const PanelComp = PANEL_COMPONENTS[panel]
    const isChat = panel === 'chat'
    const isPdf = panel === 'pdf'
    const dh = dragHandlers(idx)
    const fullDrag = isPdf && panelCount > 1
    return (
      <div
        key={panel}
        draggable={fullDrag || undefined}
        onDragStart={fullDrag ? dh.onDragStart : undefined}
        onDragEnd={fullDrag ? dh.onDragEnd : undefined}
        onDragOver={dh.onDragOver}
        onDrop={dh.onDrop}
        className="flex flex-col h-full w-full overflow-hidden relative"
      >
        {dragOver === idx && dragFrom !== null && dragFrom !== idx && (
          <div className="absolute inset-0 z-20 border-2 border-primary/40 rounded-lg pointer-events-none bg-primary/5" />
        )}
        {isChat ? (
          <ChatPanel projectId={projectId!} dragHandleProps={panelCount > 1 ? dh : undefined} />
        ) : (
          <PanelComp projectId={projectId!} dragHandleProps={panelCount > 1 ? dh : undefined} />
        )}
      </div>
    )
  }

  const colDivider = (idx: number, sizes: number[]) => (
    <div
      key={`cd-${idx}`}
      className="relative shrink-0 z-10 group"
      style={{ width: 5 }}
    >
      <div className="absolute inset-y-0 -left-1 -right-1 cursor-col-resize"
           onMouseDown={startColResize(idx, sizes)} />
      <div className="w-[3px] h-full mx-auto rounded-full bg-slate-200 group-hover:bg-primary/50 transition-colors pointer-events-none" />
    </div>
  )

  const rowDivider = (sizes: [number, number]) => (
    <div
      key="rd"
      className="relative shrink-0 z-10 group"
      style={{ height: 5 }}
    >
      <div className="absolute inset-x-0 -top-1 -bottom-1 cursor-row-resize"
           onMouseDown={startRowResize(sizes)} />
      <div className="h-[3px] w-full my-auto rounded-full bg-slate-200 group-hover:bg-primary/50 transition-colors pointer-events-none"
           style={{ marginTop: 1 }} />
    </div>
  )

  const getColSizes = (count: number): number[] => {
    if (colSizes && colSizes.length === count) return colSizes
    const el = containerRef.current
    if (!el) return Array(count).fill(100)
    const w = el.getBoundingClientRect().width - (count - 1) * 5
    return Array(count).fill(w / count)
  }

  const getRowSizes = (): [number, number] => {
    if (rowSizes) return rowSizes
    const el = containerRef.current
    if (!el) return [400, 400]
    const h = el.getBoundingClientRect().height - 5
    return [h / 2, h / 2]
  }

  const renderFlexLayout = () => {
    const sizes = getColSizes(panelCount)
    const items: React.ReactNode[] = []
    activePanels.forEach((panel, idx) => {
      if (idx > 0) items.push(colDivider(idx - 1, sizes))
      items.push(
        <div key={panel} style={{ width: sizes[idx], flexShrink: 1, flexGrow: 1 }} className="min-w-0 min-h-0 overflow-hidden">
          {renderPanelContent(panel, idx)}
        </div>
      )
    })
    return <div className="flex h-full w-full">{items}</div>
  }

  const renderGridLayout = () => {
    const cSizes = getColSizes(2)
    const rSizes = getRowSizes()
    const top = activePanels.slice(0, 2)
    const bot = activePanels.slice(2, 4)

    const renderRow = (panels: PanelType[], baseIdx: number, height: number) => (
      <div className="flex" style={{ height, flexShrink: 1, flexGrow: 1, minHeight: 0 }}>
        <div style={{ width: cSizes[0], flexShrink: 1, flexGrow: 1 }} className="min-w-0 overflow-hidden">
          {renderPanelContent(panels[0], baseIdx)}
        </div>
        {colDivider(0, cSizes)}
        <div style={{ width: cSizes[1], flexShrink: 1, flexGrow: 1 }} className="min-w-0 overflow-hidden">
          {renderPanelContent(panels[1], baseIdx + 1)}
        </div>
      </div>
    )

    return (
      <div className="flex flex-col h-full w-full">
        {renderRow(top, 0, rSizes[0])}
        {rowDivider(rSizes)}
        {renderRow(bot, 2, rSizes[1])}
      </div>
    )
  }

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background-light">
      <ReaderTopbar projectId={projectId} />
      <main ref={containerRef} className="flex-1 overflow-hidden">
        {isGrid ? renderGridLayout() : renderFlexLayout()}
        {!chatVisible && (
          <div className="hidden">
            <ChatPanel projectId={projectId} />
          </div>
        )}
      </main>
    </div>
  )
}
