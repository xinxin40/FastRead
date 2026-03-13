import { create } from 'zustand'
import type { ProjectId } from '@shared/types/common'

interface ToastItem {
  id: string
  type: 'info' | 'success' | 'error'
  message: string
}

interface AppStoreState {
  appBootStatus: 'idle' | 'initializing' | 'ready' | 'failed'
  bootError?: string
  currentProjectId?: ProjectId
  toasts: ToastItem[]
}

interface AppStoreActions {
  setBootStatus: (status: AppStoreState['appBootStatus'], error?: string) => void
  setCurrentProject: (projectId?: ProjectId) => void
  pushToast: (type: ToastItem['type'], message: string) => void
  removeToast: (id: string) => void
}

export const useAppStore = create<AppStoreState & AppStoreActions>((set) => ({
  appBootStatus: 'idle',
  currentProjectId: undefined,
  toasts: [],

  setBootStatus: (status, error) => set({ appBootStatus: status, bootError: error }),

  setCurrentProject: (projectId) => set({ currentProjectId: projectId }),

  pushToast: (type, message) =>
    set((state) => ({
      toasts: [
        ...state.toasts,
        { id: `toast_${Date.now()}`, type, message },
      ],
    })),

  removeToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
}))
