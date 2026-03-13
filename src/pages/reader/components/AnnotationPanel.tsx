import { useEffect, useState } from 'react'
import { PanelHeader, Badge, Button, EmptyState } from '@/shared/ui'
import { unwrapResult, getApi } from '@/shared/api/client'
import type { AnnotationGroupRecord } from '@shared/types/annotation'
import { useReaderWorkspaceStore } from '@/app/store/useReaderWorkspaceStore'
import { getAnnotationColor } from '@/shared/utils/annotationColors'

interface AnnotationPanelProps {
  projectId: string
}

export function AnnotationPanel({ projectId }: AnnotationPanelProps) {
  const [groups, setGroups] = useState<AnnotationGroupRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [translating, setTranslating] = useState<'new' | 'all' | null>(null)
  const {
    setHoveredGroup,
    hoveredGroupId,
    annotationVersion,
    bumpAnnotationVersion,
  } = useReaderWorkspaceStore()

  const loadGroups = async () => {
    setLoading(true)
    try {
      const data = await unwrapResult(getApi().annotations.getAnnotationGroups(projectId))
      setGroups(data.groups.filter((g) => g.status === 'active'))
    } catch { /* ignore */ }
    setLoading(false)
  }

  useEffect(() => {
    loadGroups()
  }, [projectId, annotationVersion])

  const handleTranslateNew = async () => {
    setTranslating('new')
    try {
      const data = await unwrapResult(getApi().annotations.translateNew(projectId))
      setGroups(data.groups.filter((g) => g.status === 'active'))
      bumpAnnotationVersion()
    } catch { /* ignore */ }
    setTranslating(null)
  }

  const handleTranslateAll = async () => {
    setTranslating('all')
    try {
      const data = await unwrapResult(getApi().annotations.translateAll(projectId))
      setGroups(data.groups.filter((g) => g.status === 'active'))
      bumpAnnotationVersion()
    } catch { /* ignore */ }
    setTranslating(null)
  }

  const handleClearAll = async () => {
    try {
      await unwrapResult(getApi().annotations.clearAll(projectId))
      setGroups([])
      bumpAnnotationVersion()
    } catch { /* ignore */ }
  }

  const activeGroups = groups.filter((g) => g.status === 'active')

  return (
    <div className="flex flex-col h-full">
      <PanelHeader
        title="Annotate"
        icon="gesture"
        actions={
          <div className="flex items-center gap-1.5">
            <button
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors disabled:opacity-30 disabled:pointer-events-none"
              onClick={handleClearAll}
              disabled={activeGroups.length === 0}
              title="Clear all annotations"
            >
              <span className="material-symbols-outlined text-[18px]">delete_sweep</span>
            </button>
            <Button
              size="sm"
              onClick={handleTranslateNew}
              loading={translating === 'new'}
              disabled={translating !== null || activeGroups.length === 0}
              icon="bolt"
            >
              New
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={handleTranslateAll}
              loading={translating === 'all'}
              disabled={translating !== null || activeGroups.length === 0}
              icon="auto_awesome"
            >
              All
            </Button>
          </div>
        }
      />

      <div className="flex-1 overflow-y-auto p-4">
        {loading ? (
          <div className="flex justify-center py-8">
            <span className="material-symbols-outlined text-2xl text-primary animate-spin">
              progress_activity
            </span>
          </div>
        ) : activeGroups.length === 0 ? (
          <EmptyState
            icon="gesture"
            title="No annotations yet"
            description="Draw rectangles on the PDF to select areas for translation"
          />
        ) : (
          <div className="space-y-3">
            {activeGroups.map((group) => {
              const color = getAnnotationColor(group.colorToken)
              return (
                <div
                  key={group.groupId}
                  className={`rounded-xl border-l-4 p-3 transition-all ${
                    hoveredGroupId === group.groupId ? 'ring-2 ring-primary/30' : ''
                  }`}
                  style={{
                    backgroundColor: color.fill,
                    borderLeftColor: color.border,
                  }}
                  onMouseEnter={() => setHoveredGroup(group.groupId)}
                  onMouseLeave={() => setHoveredGroup(undefined)}
                >
                  <div className="flex items-center justify-between">
                    <Badge variant="primary">Round {group.order}</Badge>
                    <span className="text-xs text-slate-400">
                      {group.rects.length} region{group.rects.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  {group.translation.status === 'completed' ? (
                    <p className="text-xs text-emerald-600 mt-1.5 flex items-center gap-1">
                      <span className="material-symbols-outlined text-xs">check_circle</span>
                      Translated
                    </p>
                  ) : group.translation.status === 'processing' ? (
                    <p className="text-xs text-slate-400 italic flex items-center gap-1 mt-1.5">
                      <span className="material-symbols-outlined text-xs animate-spin">progress_activity</span>
                      Translating...
                    </p>
                  ) : group.translation.status === 'failed' ? (
                    <p className="text-xs text-red-500 italic mt-1.5">Failed</p>
                  ) : (
                    <p className="text-xs text-slate-400 italic mt-1.5">Pending</p>
                  )}
                </div>
              )
            })}

            <p className="text-[10px] text-slate-300 text-center pt-1">
              A = next group &nbsp;·&nbsp; Ctrl+Z = undo
            </p>
          </div>
        )}
      </div>

    </div>
  )
}
