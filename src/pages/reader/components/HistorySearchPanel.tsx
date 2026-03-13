import { useState, useRef, useCallback, useEffect } from 'react'
import { PanelHeader, EmptyState, type DragHandleProps } from '@/shared/ui'
import { unwrapResult, getApi } from '@/shared/api/client'
import type { ChatSearchGroupDto } from '@shared/types/search'
import { useReaderWorkspaceStore } from '@/app/store/useReaderWorkspaceStore'

interface HistorySearchPanelProps {
  projectId: string
  dragHandleProps?: DragHandleProps
}

export function HistorySearchPanel({ projectId, dragHandleProps }: HistorySearchPanelProps) {
  const [query, setQuery] = useState('')
  const [groups, setGroups] = useState<ChatSearchGroupDto[]>([])
  const [searching, setSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout>>()
  const { setPanelMode } = useReaderWorkspaceStore()

  const doSearch = useCallback(async (q: string) => {
    const trimmed = q.trim()
    if (!trimmed) {
      setGroups([])
      setHasSearched(false)
      return
    }
    setSearching(true)
    try {
      const data = await unwrapResult(
        getApi().chats.searchHistory(projectId, { query: trimmed }),
      )
      setGroups(data.groups)
    } catch {
      setGroups([])
    }
    setSearching(false)
    setHasSearched(true)
  }, [projectId])

  const handleInputChange = useCallback((value: string) => {
    setQuery(value)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => doSearch(value), 400)
  }, [doSearch])

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  const handleJumpToMessage = useCallback((chatId: string) => {
    setPanelMode('chat')
  }, [setPanelMode])

  const totalHits = groups.reduce((sum, g) => sum + g.hits.length, 0)

  return (
    <div className="flex flex-col h-full">
      <PanelHeader title="History Search" icon="manage_search" dragHandleProps={dragHandleProps} />

      <div className="px-3 py-2">
        <div className="relative">
          <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-lg">
            search
          </span>
          <input
            type="text"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            placeholder="Search across sessions..."
            value={query}
            onChange={(e) => handleInputChange(e.target.value)}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {searching ? (
          <div className="flex justify-center py-8">
            <span className="material-symbols-outlined text-2xl text-primary animate-spin">
              progress_activity
            </span>
          </div>
        ) : !hasSearched ? (
          <EmptyState
            icon="manage_search"
            title="Search chat history"
            description="Enter keywords to search across all conversations for this paper"
          />
        ) : groups.length === 0 ? (
          <EmptyState
            icon="search_off"
            title="No results found"
            description={`No matches for "${query}"`}
          />
        ) : (
          <div className="px-3 pb-3">
            <p className="text-xs text-slate-400 mb-2">
              {totalHits} result{totalHits !== 1 ? 's' : ''} in {groups.length} session{groups.length !== 1 ? 's' : ''}
            </p>
            <div className="space-y-3">
              {groups.map((group) => (
                <div key={group.chatId} className="rounded-lg border border-slate-200 overflow-hidden">
                  <div className="bg-slate-50 px-3 py-2 border-b border-slate-100">
                    <p className="text-xs font-medium text-slate-600 truncate">
                      <span className="material-symbols-outlined text-xs mr-1 align-middle">chat_bubble</span>
                      {group.chatTitle}
                    </p>
                  </div>
                  <div className="divide-y divide-slate-50">
                    {group.hits.map((hit) => (
                      <button
                        key={`${hit.chatId}-${hit.messageId}`}
                        className="w-full text-left px-3 py-2.5 hover:bg-slate-50 transition-colors group"
                        onClick={() => handleJumpToMessage(hit.chatId)}
                      >
                        <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                          <HighlightSnippet snippet={hit.snippet} query={query} />
                        </p>
                        <div className="flex items-center justify-between mt-1">
                          <span className="text-[10px] text-slate-400">{hit.messageId}</span>
                          <span className="text-[10px] text-primary opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5">
                            Jump to message
                            <span className="material-symbols-outlined text-xs">arrow_forward</span>
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function HighlightSnippet({ snippet, query }: { snippet: string; query: string }) {
  if (!query.trim()) return <>{snippet}</>

  const keywords = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const escaped = keywords.map(kw => kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const pattern = new RegExp(`(${escaped.join('|')})`, 'gi')
  const parts = snippet.split(pattern)

  return (
    <>
      {parts.map((part, i) => {
        const isMatch = keywords.some(kw => part.toLowerCase() === kw)
        return isMatch ? (
          <span key={i} className="bg-primary/20 text-primary font-medium rounded px-0.5">{part}</span>
        ) : (
          <span key={i}>{part}</span>
        )
      })}
    </>
  )
}
