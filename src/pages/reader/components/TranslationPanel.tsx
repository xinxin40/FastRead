import { useEffect, useState, useRef, useCallback } from 'react'
import { PanelHeader, EmptyState, type DragHandleProps } from '@/shared/ui'
import { unwrapResult, getApi } from '@/shared/api/client'
import { QuickQuestionPopup } from './QuickQuestionPopup'
import type { AnnotationGroupRecord } from '@shared/types/annotation'
import { useReaderWorkspaceStore } from '@/app/store/useReaderWorkspaceStore'
import { getAnnotationColor } from '@/shared/utils/annotationColors'
import { MarkdownContent } from '@/shared/components/MarkdownContent'

interface TranslationPanelProps {
  projectId: string
  dragHandleProps?: DragHandleProps
}

interface StreamEntry {
  text: string
  done: boolean
}

export function TranslationPanel({ projectId, dragHandleProps }: TranslationPanelProps) {
  const [groups, setGroups] = useState<AnnotationGroupRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [streaming, setStreaming] = useState<Record<string, StreamEntry>>({})
  const [quickQuestion, setQuickQuestion] = useState<{
    contextPreview: string
    screenPos: { x: number; y: number }
  } | null>(null)
  const { setHoveredGroup, hoveredGroupId, annotationVersion } = useReaderWorkspaceStore()
  const scrollRef = useRef<HTMLDivElement>(null)

  const reloadGroups = () => {
    unwrapResult(getApi().annotations.getAnnotationGroups(projectId))
      .then((data) => {
        const active = data.groups.filter((g) => g.status === 'active')
        setGroups(active)
        setStreaming((prev) => {
          const next = { ...prev }
          for (const gid of Object.keys(next)) {
            if (next[gid].done && active.some((g) => g.groupId === gid && g.translation.status === 'completed')) {
              delete next[gid]
            }
          }
          return next
        })
      })
      .catch(() => {})
  }

  useEffect(() => {
    setLoading(true)
    unwrapResult(getApi().annotations.getAnnotationGroups(projectId))
      .then((data) => setGroups(data.groups.filter((g) => g.status === 'active')))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [projectId, annotationVersion])

  useEffect(() => {
    const unsub = getApi().annotations.onTranslationChunk((event) => {
      if (event.projectId !== projectId) return

      if (event.done) {
        setStreaming((prev) => ({
          ...prev,
          [event.groupId]: { text: prev[event.groupId]?.text ?? '', done: true },
        }))
        setHoveredGroup(undefined)
        reloadGroups()
      } else {
        setStreaming((prev) => ({
          ...prev,
          [event.groupId]: {
            text: (prev[event.groupId]?.text ?? '') + event.chunk,
            done: false,
          },
        }))
        setHoveredGroup(event.groupId)
      }
    })
    return unsub
  }, [projectId])

  useEffect(() => {
    if (Object.values(streaming).some((s) => !s.done) && scrollRef.current) {
      const el = scrollRef.current
      const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80
      if (isNearBottom) {
        el.scrollTop = el.scrollHeight
      }
    }
  }, [streaming])

  const allGroupsOrdered = groups.filter((g) => g.status === 'active')

  const hasContent = allGroupsOrdered.some(
    (g) => g.translation.status === 'completed' || streaming[g.groupId],
  )

  const handleContentMouseUp = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0 || !e.altKey) return
      const sel = window.getSelection()
      const text = sel?.toString()?.trim()
      if (!text) return
      setQuickQuestion({ contextPreview: text, screenPos: { x: e.clientX, y: e.clientY } })
    },
    [],
  )

  const handleQuickQuestionSubmit = useCallback(
    async (question: string) => {
      if (!quickQuestion) return
      try {
        await unwrapResult(
          getApi().questions.createQuestion(projectId, {
            pageRefs: [],
            imageRefs: [],
            contextText: quickQuestion.contextPreview,
            question,
          }),
        )
        setQuickQuestion(null)
        window.dispatchEvent(new CustomEvent('fastread:questionsRefresh'))
      } catch (err) {
        console.error('Failed to save quick question:', err)
      }
    },
    [projectId, quickQuestion],
  )

  return (
    <div className="flex flex-col h-full">
      <PanelHeader title="Translation" icon="translate" dragHandleProps={dragHandleProps} />

      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex justify-center py-12">
            <span className="material-symbols-outlined text-2xl text-primary animate-spin">
              progress_activity
            </span>
          </div>
        ) : !hasContent ? (
          <div className="p-4">
            <EmptyState
              icon="translate"
              title="No translations yet"
              description="Annotate regions on the PDF and click Translate in the Annotate panel"
            />
          </div>
        ) : (
          <article
            className="px-5 py-4 text-sm text-slate-800 leading-[1.85] space-y-3"
            onMouseUp={handleContentMouseUp}
          >
            {allGroupsOrdered.map((group) => {
              const streamEntry = streaming[group.groupId]
              const isCompleted = group.translation.status === 'completed' && group.translation.displayText

              if (streamEntry && !isCompleted) {
                return (
                  <StreamingBlock
                    key={group.groupId}
                    text={streamEntry.text}
                    done={streamEntry.done}
                  />
                )
              }

              if (isCompleted) {
                return (
                  <TranslatedGroupBlock
                    key={group.groupId}
                    group={group}
                    isHovered={hoveredGroupId === group.groupId}
                    onHover={setHoveredGroup}
                  />
                )
              }

              return null
            })}
          </article>
        )}
      </div>

      {quickQuestion && (
        <QuickQuestionPopup
          anchorX={quickQuestion.screenPos.x}
          anchorY={quickQuestion.screenPos.y}
          contextPreview={quickQuestion.contextPreview}
          onSubmit={handleQuickQuestionSubmit}
          onCancel={() => setQuickQuestion(null)}
        />
      )}
    </div>
  )
}

function StreamingBlock({ text, done }: { text: string; done: boolean }) {
  return (
    <div className="rounded-md px-2 py-1 -mx-2">
      {text ? (
        <MarkdownContent content={text} className="text-sm" />
      ) : null}
      {!done && (
        <span className="inline-block w-1.5 h-4 bg-primary/60 animate-pulse rounded-sm align-middle ml-0.5" />
      )}
    </div>
  )
}

function TranslatedGroupBlock({
  group,
  isHovered,
  onHover,
}: {
  group: AnnotationGroupRecord
  isHovered: boolean
  onHover: (id?: string) => void
}) {
  const color = getAnnotationColor(group.colorToken)

  return (
    <div
      className="rounded-md px-2 py-1 -mx-2 transition-colors duration-200 cursor-default"
      style={{ backgroundColor: isHovered ? color.fill : 'transparent' }}
      onMouseEnter={() => onHover(group.groupId)}
      onMouseLeave={() => onHover(undefined)}
    >
      <MarkdownContent content={group.translation.displayText ?? ''} className="text-sm" />
    </div>
  )
}
