import fs from 'fs'
import path from 'path'
import { BrowserWindow } from 'electron'
import { CHANNELS } from '@shared/contracts/channels'
import { getSettingsSync } from '../config/settingsService'

let currentWatcher: fs.FSWatcher | null = null
let currentProjectId: string | null = null
let debounceTimer: ReturnType<typeof setTimeout> | null = null

function getQuestionsFilePath(projectId: string): string | null {
  const settings = getSettingsSync()
  if (!settings?.readingRootDir || !settings?.internalDataRootDir) return null

  const metaPath = path.join(settings.internalDataRootDir, projectId, 'metadata', 'project.json')
  if (!fs.existsSync(metaPath)) return null

  try {
    const raw = JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
    const questionsFile = raw.paths?.questionsFileName
    const readingDir = raw.paths?.readingDirRelative
    if (!questionsFile || !readingDir) return null
    return path.join(settings.readingRootDir, readingDir, questionsFile)
  } catch {
    return null
  }
}

function notifyRenderer(projectId: string, reason: 'external-edit' | 'internal-write' | 'watcher-reload') {
  const wins = BrowserWindow.getAllWindows()
  if (wins.length > 0) {
    wins[0].webContents.send(CHANNELS.EVENT_QUESTIONS_CHANGED, {
      projectId,
      changedAt: new Date().toISOString(),
      reason,
    })
  }
}

export function startQuestionsWatcher(projectId: string) {
  stopQuestionsWatcher()

  const filePath = getQuestionsFilePath(projectId)
  if (!filePath || !fs.existsSync(filePath)) {
    console.log(`[watcher] Questions file not found for ${projectId}, skipping watch`)
    return
  }

  currentProjectId = projectId

  try {
    currentWatcher = fs.watch(filePath, (eventType) => {
      if (eventType !== 'change') return

      if (debounceTimer) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => {
        if (currentProjectId) {
          console.log(`[watcher] Questions file changed for ${currentProjectId}`)
          notifyRenderer(currentProjectId, 'external-edit')
        }
      }, 500)
    })

    currentWatcher.on('error', (err) => {
      console.error(`[watcher] Error watching questions file:`, err.message)
    })

    console.log(`[watcher] Started watching questions file for ${projectId}: ${filePath}`)
  } catch (err: any) {
    console.error(`[watcher] Failed to start watcher:`, err.message)
  }
}

export function stopQuestionsWatcher() {
  if (debounceTimer) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
  if (currentWatcher) {
    currentWatcher.close()
    currentWatcher = null
    console.log(`[watcher] Stopped watching questions file for ${currentProjectId}`)
  }
  currentProjectId = null
}
