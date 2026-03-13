import { useEffect, useState, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useReaderWorkspaceStore, type PanelType } from '@/app/store/useReaderWorkspaceStore'
import { unwrapResult, getApi } from '@/shared/api/client'
import { useAppStore } from '@/app/store/useAppStore'

interface ReaderTopbarProps {
  projectId: string
}

const PANEL_TABS: { mode: PanelType; icon: string; label: string }[] = [
  { mode: 'pdf', icon: 'picture_as_pdf', label: 'PDF' },
  { mode: 'translation', icon: 'translate', label: 'Translation' },
  { mode: 'questions', icon: 'quiz', label: 'Questions' },
  { mode: 'chat', icon: 'chat_bubble', label: 'AI Chat' },
  { mode: 'history', icon: 'manage_search', label: 'History' },
]

export function ReaderTopbar({ projectId }: ReaderTopbarProps) {
  const navigate = useNavigate()
  const {
    activePanels,
    togglePanel,
    annotationMode,
    setAnnotationMode,
    bumpAnnotationVersion,
    searchOpen,
    setSearchOpen,
    searchQuery,
    setSearchQuery,
    searchHits,
    setSearchHits,
    searchActiveIndex,
    setSearchActiveIndex,
    setScrollToPage,
  } = useReaderWorkspaceStore()

  const { pushToast } = useAppStore()
  const [title, setTitle] = useState('Loading...')
  const [searching, setSearching] = useState(false)
  const [generatingSummary, setGeneratingSummary] = useState(false)
  const [clearingAnnotations, setClearingAnnotations] = useState(false)
  const [translatingAll, setTranslatingAll] = useState(false)
  const [translatingNew, setTranslatingNew] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null)

  useEffect(() => {
    unwrapResult(getApi().project.getProject(projectId))
      .then((data) => setTitle(data.project.title))
      .catch(() => setTitle(projectId))
  }, [projectId])

  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      searchInputRef.current.focus()
    }
  }, [searchOpen])

  const doSearch = useCallback(
    async (query: string) => {
      if (!query.trim()) {
        setSearchHits([])
        setSearchActiveIndex(-1)
        return
      }
      setSearching(true)
      try {
        const data = await unwrapResult(
          getApi().search.searchInPaper(projectId, { query: query.trim() }),
        )
        setSearchHits(data.hits)
        if (data.hits.length > 0) {
          setSearchActiveIndex(0)
          setScrollToPage(data.hits[0].page)
        } else {
          setSearchActiveIndex(-1)
        }
      } catch {
        setSearchHits([])
        setSearchActiveIndex(-1)
      }
      setSearching(false)
    },
    [projectId],
  )

  const handleSearchInput = (value: string) => {
    setSearchQuery(value)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => doSearch(value), 300)
  }

  const handleSearchKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setSearchOpen(false)
      setSearchQuery('')
      setSearchHits([])
      setSearchActiveIndex(-1)
    } else if (e.key === 'Enter') {
      if (searchHits.length > 0) {
        const nextIdx = e.shiftKey
          ? (searchActiveIndex - 1 + searchHits.length) % searchHits.length
          : (searchActiveIndex + 1) % searchHits.length
        setSearchActiveIndex(nextIdx)
        setScrollToPage(searchHits[nextIdx].page)
      }
    }
  }

  const handleGenerateSummary = async () => {
    setGeneratingSummary(true)
    try {
      const summary = await unwrapResult(getApi().summary.generateSummary(projectId))
      pushToast('success', `Summary generated: ${summary.text.slice(0, 60)}...`)
    } catch (err: any) {
      pushToast('error', err.message || 'Failed to generate summary')
    }
    setGeneratingSummary(false)
  }

  const navigateHit = (direction: 'prev' | 'next') => {
    if (searchHits.length === 0) return
    const nextIdx =
      direction === 'next'
        ? (searchActiveIndex + 1) % searchHits.length
        : (searchActiveIndex - 1 + searchHits.length) % searchHits.length
    setSearchActiveIndex(nextIdx)
    setScrollToPage(searchHits[nextIdx].page)
  }

  const handleClearAnnotations = async () => {
    setClearingAnnotations(true)
    try {
      await unwrapResult(getApi().annotations.clearAll(projectId))
      bumpAnnotationVersion()
      pushToast('success', 'All annotations cleared')
    } catch (err: any) {
      pushToast('error', err.message || 'Failed to clear annotations')
    }
    setClearingAnnotations(false)
  }

  const handleTranslateAll = async () => {
    setTranslatingAll(true)
    try {
      await unwrapResult(getApi().annotations.translateAll(projectId))
      bumpAnnotationVersion()
      pushToast('success', 'All annotations translated')
    } catch (err: any) {
      pushToast('error', err.message || 'Failed to translate')
    }
    setTranslatingAll(false)
  }

  const handleTranslateNew = async () => {
    setTranslatingNew(true)
    try {
      await unwrapResult(getApi().annotations.translateNew(projectId))
      bumpAnnotationVersion()
      pushToast('success', 'New annotations translated')
    } catch (err: any) {
      pushToast('error', err.message || 'Failed to translate')
    }
    setTranslatingNew(false)
  }

  return (
    <header className="h-14 flex items-center justify-between border-b border-slate-200 bg-white px-4 shrink-0">
      <div className="flex items-center gap-4 min-w-0">
        <button
          className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
          onClick={() => navigate('/library')}
        >
          <span className="material-symbols-outlined text-slate-600">arrow_back</span>
        </button>
        <div className="h-5 w-px bg-slate-200" />
        <div className="flex items-center gap-2 min-w-0">
          <span className="material-symbols-outlined text-primary">description</span>
          <h1 className="font-bold text-slate-900 truncate max-w-[400px] text-sm">{title}</h1>
        </div>
      </div>

      <div className="flex items-center gap-1">
        {/* Search */}
        {searchOpen ? (
          <div className="flex items-center gap-2 bg-slate-100 rounded-lg px-3 py-1.5">
            <span className="material-symbols-outlined text-sm text-slate-400">search</span>
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchInput(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search in paper..."
              className="bg-transparent text-sm text-slate-900 placeholder:text-slate-400 outline-none w-48"
            />
            {searching && (
              <span className="material-symbols-outlined text-sm text-primary animate-spin">
                progress_activity
              </span>
            )}
            {searchHits.length > 0 && (
              <>
                <span className="text-xs text-slate-500 whitespace-nowrap">
                  {searchActiveIndex + 1}/{searchHits.length}
                </span>
                <button
                  className="p-0.5 hover:bg-slate-200 rounded"
                  onClick={() => navigateHit('prev')}
                >
                  <span className="material-symbols-outlined text-sm text-slate-500">
                    keyboard_arrow_up
                  </span>
                </button>
                <button
                  className="p-0.5 hover:bg-slate-200 rounded"
                  onClick={() => navigateHit('next')}
                >
                  <span className="material-symbols-outlined text-sm text-slate-500">
                    keyboard_arrow_down
                  </span>
                </button>
              </>
            )}
            {!searching && searchQuery && searchHits.length === 0 && (
              <span className="text-xs text-slate-400">No results</span>
            )}
            <button
              className="p-0.5 hover:bg-slate-200 rounded"
              onClick={() => {
                setSearchOpen(false)
                setSearchQuery('')
                setSearchHits([])
                setSearchActiveIndex(-1)
              }}
            >
              <span className="material-symbols-outlined text-sm text-slate-500">close</span>
            </button>
          </div>
        ) : (
          <button
            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
            onClick={() => setSearchOpen(true)}
            title="Search in paper (Ctrl+F)"
          >
            <span className="material-symbols-outlined text-slate-500">search</span>
          </button>
        )}

        <div className="h-5 w-px bg-slate-200 mx-1" />

        {/* Summary button */}
        <button
          className="p-2 hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-50"
          onClick={handleGenerateSummary}
          disabled={generatingSummary}
          title="Generate one-sentence summary"
        >
          {generatingSummary ? (
            <span className="material-symbols-outlined text-primary text-[20px] animate-spin">progress_activity</span>
          ) : (
            <span className="material-symbols-outlined text-slate-500 text-[20px]">auto_awesome</span>
          )}
        </button>

        <div className="h-5 w-px bg-slate-200 mx-1" />

        {/* Annotation toggle + sub-buttons */}
        <button
          className={`p-2 rounded-lg transition-colors ${
            annotationMode
              ? 'bg-primary/10 text-primary'
              : 'hover:bg-slate-100 text-slate-500'
          }`}
          onClick={() => setAnnotationMode(!annotationMode)}
          title="Annotate"
        >
          <span className="material-symbols-outlined text-[20px]">gesture</span>
        </button>

        <div
          className="flex items-center overflow-hidden transition-all duration-300 ease-in-out"
          style={{
            maxWidth: annotationMode ? '140px' : '0px',
            opacity: annotationMode ? 1 : 0,
          }}
        >
          <button
            className="p-2 rounded-lg transition-colors hover:bg-red-50 text-red-500 disabled:opacity-50"
            onClick={handleClearAnnotations}
            disabled={clearingAnnotations}
            title="Delete all annotations"
          >
            {clearingAnnotations ? (
              <span className="material-symbols-outlined text-[20px] animate-spin">progress_activity</span>
            ) : (
              <span className="material-symbols-outlined text-[20px]">delete_sweep</span>
            )}
          </button>
          <button
            className="p-2 rounded-lg transition-colors hover:bg-primary/10 text-primary disabled:opacity-50"
            onClick={handleTranslateAll}
            disabled={translatingAll}
            title="Translate all annotations"
          >
            {translatingAll ? (
              <span className="material-symbols-outlined text-[20px] animate-spin">progress_activity</span>
            ) : (
              <span className="material-symbols-outlined text-[20px]">g_translate</span>
            )}
          </button>
          <button
            className="p-2 rounded-lg transition-colors hover:bg-primary/10 text-primary disabled:opacity-50"
            onClick={handleTranslateNew}
            disabled={translatingNew}
            title="Translate new annotations only"
          >
            {translatingNew ? (
              <span className="material-symbols-outlined text-[20px] animate-spin">progress_activity</span>
            ) : (
              <span className="material-symbols-outlined text-[20px]">translate</span>
            )}
          </button>
        </div>

        <div className="h-5 w-px bg-slate-200 mx-1" />

        {/* Panel mode tabs (multi-select with Ctrl+Click) */}
        <div className="flex gap-1 p-1 bg-slate-100 rounded-xl">
          {PANEL_TABS.map((tab) => (
            <button
              key={tab.mode}
              className={`p-1.5 rounded-lg transition-colors ${
                activePanels.includes(tab.mode)
                  ? 'bg-white text-primary shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
              onClick={() => togglePanel(tab.mode, 'add')}
              onContextMenu={(e) => {
                e.preventDefault()
                togglePanel(tab.mode, 'remove')
              }}
              title={`${tab.label}${'\n'}Left click: add | Right click: remove`}
            >
              <span className="material-symbols-outlined text-[20px]">{tab.icon}</span>
            </button>
          ))}
        </div>
      </div>
    </header>
  )
}
