import { app } from 'electron'
import fs from 'fs'
import path from 'path'
import type { SaveSettingsInput } from '@shared/types/settings'

let cachedSettings: SaveSettingsInput | null = null

export function getSettingsPath(): string {
  return path.join(app.getPath('userData'), 'settings.json')
}

export function getSettingsSync(): SaveSettingsInput | null {
  if (cachedSettings) return cachedSettings
  try {
    const settingsPath = getSettingsPath()
    if (!fs.existsSync(settingsPath)) return null
    cachedSettings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'))
    return cachedSettings
  } catch {
    return null
  }
}

export function invalidateSettingsCache() {
  cachedSettings = null
}
