import { create } from 'zustand'
import type { SaveSettingsInput } from '@shared/types/settings'
import { unwrapResult, getApi } from '@/shared/api/client'

interface SettingsStoreState {
  settings?: SaveSettingsInput
  status: 'idle' | 'loading' | 'ready' | 'saving' | 'error'
  error?: string
}

interface SettingsStoreActions {
  loadSettings: () => Promise<void>
  saveSettings: (input: SaveSettingsInput) => Promise<boolean>
  validateSettings: (input: SaveSettingsInput) => Promise<boolean>
  isConfigured: () => boolean
}

export const useSettingsStore = create<SettingsStoreState & SettingsStoreActions>(
  (set, get) => ({
    status: 'idle',

    loadSettings: async () => {
      set({ status: 'loading' })
      try {
        const data = await unwrapResult(getApi().settings.getSettings())
        set({ settings: data, status: 'ready' })
      } catch (error: any) {
        set({ status: 'error', error: error.message })
      }
    },

    saveSettings: async (input) => {
      set({ status: 'saving' })
      try {
        await unwrapResult(getApi().settings.saveSettings(input))
        set({ settings: input, status: 'ready' })
        return true
      } catch (error: any) {
        set({ status: 'error', error: error.message })
        return false
      }
    },

    validateSettings: async (input) => {
      try {
        await unwrapResult(getApi().settings.validateSettings(input))
        return true
      } catch {
        return false
      }
    },

    isConfigured: () => {
      const s = get().settings
      return !!(s?.readingRootDir && s?.internalDataRootDir && s?.baseUrl && s?.apiKey)
    },
  }),
)
