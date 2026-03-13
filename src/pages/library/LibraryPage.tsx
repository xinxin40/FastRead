import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLibraryStore } from '@/app/store/useLibraryStore'
import { useAppStore } from '@/app/store/useAppStore'
import { Button, SearchInput, Card, Badge, EmptyState, Modal, Input } from '@/shared/ui'

export function LibraryPage() {
  const navigate = useNavigate()
  const {
    filteredProjects,
    status,
    searchQuery,
    importStatus,
    error: importError,
    loadProjects,
    searchProjects,
    importFromArxiv,
  } = useLibraryStore()
  const { setCurrentProject } = useAppStore()
  const [importOpen, setImportOpen] = useState(false)
  const [arxivUrl, setArxivUrl] = useState('')

  useEffect(() => {
    loadProjects()
  }, [])

  const handleSearch = useCallback(
    (value: string) => {
      searchProjects(value)
    },
    [searchProjects],
  )

  const handleOpenProject = (projectId: string) => {
    setCurrentProject(projectId)
    navigate(`/reader/${encodeURIComponent(projectId)}`)
  }

  const handleImport = async () => {
    if (!arxivUrl.trim()) return
    const projectId = await importFromArxiv({ arxivUrl })
    if (projectId) {
      setImportOpen(false)
      setArxivUrl('')
    }
  }

  return (
    <div className="min-h-screen bg-background-light">
      {/* Header */}
      <header className="sticky top-0 z-50 w-full border-b border-slate-200 bg-white/80 backdrop-blur-md px-6 md:px-10 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-8 flex-1">
            <div className="flex items-center gap-2.5">
              <div className="flex items-center justify-center size-9 bg-primary rounded-lg text-white">
                <span className="material-symbols-outlined">auto_stories</span>
              </div>
              <h2 className="text-xl font-extrabold tracking-tight text-slate-900">FastRead</h2>
            </div>
            <div className="hidden md:flex flex-1 max-w-md">
              <SearchInput
                placeholder="Search titles, authors, or keywords..."
                value={searchQuery}
                onSearch={handleSearch}
                className="w-full"
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Button icon="upload_file" onClick={() => setImportOpen(true)}>
              Import via arXiv
            </Button>
            <button
              className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              onClick={() => navigate('/settings')}
            >
              <span className="material-symbols-outlined">settings</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full px-6 md:px-10 py-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <h1 className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight">
              Paper Library
            </h1>
            <p className="text-slate-500 mt-1">
              {filteredProjects.length} paper{filteredProjects.length !== 1 ? 's' : ''} in your
              collection
            </p>
          </div>
        </div>

        {status === 'loading' ? (
          <div className="flex items-center justify-center py-20">
            <span className="material-symbols-outlined text-4xl text-primary animate-spin">
              progress_activity
            </span>
          </div>
        ) : filteredProjects.length === 0 ? (
          <EmptyState
            icon="library_books"
            title="No papers yet"
            description="Import your first paper from arXiv to get started"
            action={
              <Button icon="upload_file" onClick={() => setImportOpen(true)}>
                Import Paper
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredProjects.map((project) => (
              <Card
                key={project.projectId}
                hover
                onClick={() => handleOpenProject(project.projectId)}
              >
                <h3 className="font-bold text-slate-900 text-base leading-tight mb-2 line-clamp-2">
                  {project.title}
                </h3>
                {project.summaryText && (
                  <p className="text-sm text-slate-500 mb-3 line-clamp-2">
                    {project.summaryText}
                  </p>
                )}
                {!project.summaryText && (
                  <p className="text-sm text-slate-400 italic mb-3">No summary yet</p>
                )}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge variant="primary">
                      {project.questionCount} question{project.questionCount !== 1 ? 's' : ''}
                    </Badge>
                  </div>
                  {project.lastOpenedAt && (
                    <span className="text-xs text-slate-400">
                      {new Date(project.lastOpenedAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
                <div className="mt-2 text-xs text-slate-400 truncate">
                  {project.authors.slice(0, 3).join(', ')}
                  {project.authors.length > 3 && ' et al.'}
                </div>
              </Card>
            ))}
          </div>
        )}
      </main>

      {/* Import Modal */}
      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Import from arXiv">
        <div className="space-y-4">
          <Input
            label="arXiv URL or ID"
            placeholder="https://arxiv.org/abs/2401.12345 or 2401.12345"
            value={arxivUrl}
            onChange={(e) => setArxivUrl(e.target.value)}
          />
          {importStatus === 'error' && (
            <p className="text-sm text-red-500">
              {importError || 'Import failed. Please check the URL and try again.'}
            </p>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleImport}
              loading={importStatus === 'importing'}
              disabled={!arxivUrl.trim()}
            >
              Import
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
