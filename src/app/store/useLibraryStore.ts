import { create } from 'zustand'
import type { ProjectId } from '@shared/types/common'
import type { LibraryCardDto } from '@shared/types/project'
import type { ImportArxivInput } from '@shared/contracts/ipc-types'
import { unwrapResult, getApi } from '@/shared/api/client'

interface LibraryStoreState {
  projects: LibraryCardDto[]
  filteredProjects: LibraryCardDto[]
  searchQuery: string
  status: 'idle' | 'loading' | 'ready' | 'error'
  importStatus: 'idle' | 'importing' | 'success' | 'error'
  error?: string
}

interface LibraryStoreActions {
  loadProjects: () => Promise<void>
  searchProjects: (query: string) => Promise<void>
  clearSearch: () => void
  importFromArxiv: (input: ImportArxivInput) => Promise<ProjectId | null>
}

export const useLibraryStore = create<LibraryStoreState & LibraryStoreActions>(
  (set, get) => ({
    projects: [],
    filteredProjects: [],
    searchQuery: '',
    status: 'idle',
    importStatus: 'idle',

    loadProjects: async () => {
      set({ status: 'loading' })
      try {
        const data = await unwrapResult(getApi().library.listProjects())
        set({ projects: data.projects, filteredProjects: data.projects, status: 'ready' })
      } catch (error: any) {
        set({ status: 'error', error: error.message })
      }
    },

    searchProjects: async (query) => {
      set({ searchQuery: query })
      if (!query.trim()) {
        set((state) => ({ filteredProjects: state.projects }))
        return
      }
      try {
        const data = await unwrapResult(getApi().library.searchProjects(query))
        set({ filteredProjects: data.projects })
      } catch {
        const q = query.toLowerCase()
        set((state) => ({
          filteredProjects: state.projects.filter(
            (p) =>
              p.title.toLowerCase().includes(q) ||
              p.authors.some((a) => a.toLowerCase().includes(q)),
          ),
        }))
      }
    },

    clearSearch: () => set((state) => ({ searchQuery: '', filteredProjects: state.projects })),

    importFromArxiv: async (input) => {
      set({ importStatus: 'importing' })
      try {
        const data = await unwrapResult(getApi().library.importFromArxiv(input))
        set({ importStatus: 'success' })
        await get().loadProjects()
        return data.projectId
      } catch (error: any) {
        set({ importStatus: 'error', error: error.message })
        return null
      }
    },
  }),
)
