import { CHANNELS } from '@shared/contracts/channels'
import type { ApiResult } from '@shared/types/common'
import type { SaveSettingsInput } from '@shared/types/settings'
import { app, session } from 'electron'
import { invalidateSettingsCache } from '../../services/config/settingsService'
import fs from 'fs'
import path from 'path'

function getSettingsPath(): string {
  return path.join(app.getPath('userData'), 'settings.json')
}

async function getSettings(): Promise<ApiResult<SaveSettingsInput>> {
  try {
    const settingsPath = getSettingsPath()
    if (!fs.existsSync(settingsPath)) {
      return {
        ok: true,
        data: {
          readingRootDir: '',
          internalDataRootDir: '',
          proxyUrl: '',
          baseUrl: '',
          apiKey: '',
          defaultModel: '',
          translationModel: '',
          chatModel: '',
          summaryModel: '',
        },
      }
    }
    const raw = fs.readFileSync(settingsPath, 'utf-8')
    return { ok: true, data: JSON.parse(raw) }
  } catch (error: any) {
    return { ok: false, error: { code: 'SETTINGS_READ_ERROR', message: error.message } }
  }
}

async function saveSettings(input: SaveSettingsInput): Promise<ApiResult<void>> {
  try {
    const settingsPath = getSettingsPath()
    const dir = path.dirname(settingsPath)
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }

    if (input.readingRootDir && !fs.existsSync(input.readingRootDir)) {
      fs.mkdirSync(input.readingRootDir, { recursive: true })
    }
    if (input.internalDataRootDir && !fs.existsSync(input.internalDataRootDir)) {
      fs.mkdirSync(input.internalDataRootDir, { recursive: true })
    }

    fs.writeFileSync(settingsPath, JSON.stringify(input, null, 2), 'utf-8')
    invalidateSettingsCache()
    await applyProxy(input.proxyUrl)
    return { ok: true, data: undefined }
  } catch (error: any) {
    return { ok: false, error: { code: 'SETTINGS_WRITE_ERROR', message: error.message } }
  }
}

async function validateSettings(input: SaveSettingsInput): Promise<ApiResult<void>> {
  const errors: string[] = []
  if (!input.readingRootDir) errors.push('Reading directory is required')
  if (!input.internalDataRootDir) errors.push('Internal data directory is required')
  if (!input.baseUrl) errors.push('API Base URL is required')
  if (!input.apiKey) errors.push('API Key is required')
  if (!input.defaultModel) errors.push('Default model is required')

  if (input.readingRootDir && !fs.existsSync(input.readingRootDir)) {
    errors.push('Reading directory does not exist')
  }

  if (errors.length > 0) {
    return { ok: false, error: { code: 'VALIDATION_ERROR', message: errors.join('; ') } }
  }
  return { ok: true, data: undefined }
}

export async function applyProxy(proxyUrl?: string) {
  const ses = session.defaultSession
  if (proxyUrl?.trim()) {
    console.log(`[proxy] Setting proxy: ${proxyUrl.trim()}`)
    await ses.setProxy({ proxyRules: proxyUrl.trim() })
  } else {
    console.log('[proxy] Using system proxy')
    await ses.setProxy({ mode: 'system' as any })
  }
}

export const settingsHandlers = {
  [CHANNELS.SETTINGS_GET]: getSettings,
  [CHANNELS.SETTINGS_SAVE]: saveSettings,
  [CHANNELS.SETTINGS_VALIDATE]: validateSettings,
}
