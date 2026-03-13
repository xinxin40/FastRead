import { CHANNELS } from '@shared/contracts/channels'
import type { ApiResult } from '@shared/types/common'
import type { ProjectOverviewDto } from '@shared/types/project'
import { getSettingsSync } from '../../services/config/settingsService'
import { startQuestionsWatcher } from '../../services/watchers/questionsWatcher'
import { buildPdfIndex } from '../../services/pdf/pdfIndexService'
import fs from 'fs'
import path from 'path'

async function getProject(projectId: string): Promise<ApiResult<ProjectOverviewDto>> {
  try {
    const settings = getSettingsSync()
    if (!settings?.internalDataRootDir) {
      return { ok: false, error: { code: 'SETTINGS_MISSING', message: 'Internal data directory not configured' } }
    }

    const projectDir = path.join(settings.internalDataRootDir, projectId)
    const metaPath = path.join(projectDir, 'metadata', 'project.json')

    if (!fs.existsSync(metaPath)) {
      return { ok: false, error: { code: 'PROJECT_NOT_FOUND', message: `Project ${projectId} not found` } }
    }

    const raw = JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
    const project = {
      projectId: raw.projectId,
      arxivId: raw.arxivId,
      title: raw.title,
      projectName: raw.projectName,
      authors: raw.authors ?? [],
      abstract: raw.abstract ?? '',
      readingDirRelative: raw.paths?.readingDirRelative ?? '',
      pdfFileName: raw.paths?.pdfFileName ?? '',
      questionsFileName: raw.paths?.questionsFileName ?? '',
      notesFileName: raw.paths?.notesFileName ?? '',
      importStatus: raw.importState?.status ?? 'ready',
      questionCount: raw.stats?.questionCount ?? 0,
      chatSessionCount: raw.stats?.chatSessionCount ?? 0,
      annotationGroupCount: raw.stats?.annotationGroupCount ?? 0,
      hasSummary: raw.summaryState?.hasSummary ?? false,
      lastSummaryGeneratedAt: raw.summaryState?.lastGeneratedAt,
      lastOpenedAt: raw.lastOpenedAt,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    }

    let summary = null
    const summaryPath = path.join(projectDir, 'summary', 'summary.json')
    if (fs.existsSync(summaryPath)) {
      try { summary = JSON.parse(fs.readFileSync(summaryPath, 'utf-8')) } catch { /* ignore */ }
    }

    return { ok: true, data: { project, summary } }
  } catch (error: any) {
    return { ok: false, error: { code: 'PROJECT_READ_ERROR', message: error.message } }
  }
}

async function openProject(projectId: string): Promise<ApiResult<ProjectOverviewDto>> {
  const result = await getProject(projectId)
  if (result.ok) {
    try {
      const settings = getSettingsSync()
      if (settings?.internalDataRootDir) {
        const metaPath = path.join(settings.internalDataRootDir, projectId, 'metadata', 'project.json')
        if (fs.existsSync(metaPath)) {
          const raw = JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
          raw.lastOpenedAt = new Date().toISOString()
          raw.updatedAt = raw.lastOpenedAt
          fs.writeFileSync(metaPath, JSON.stringify(raw, null, 2), 'utf-8')
        }
      }
    } catch { /* non-critical */ }

    startQuestionsWatcher(projectId)

    try {
      const settings = getSettingsSync()
      if (settings?.internalDataRootDir && settings?.readingRootDir) {
        const indexDir = path.join(settings.internalDataRootDir, projectId, 'index')
        const pageTextMapPath = path.join(indexDir, 'page-text-map.json')
        if (!fs.existsSync(pageTextMapPath)) {
          console.log(`[project] Index missing for ${projectId}, rebuilding...`)
          const metaPath = path.join(settings.internalDataRootDir, projectId, 'metadata', 'project.json')
          const raw = JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
          const pdfPath = path.join(settings.readingRootDir, raw.paths.readingDirRelative, raw.paths.pdfFileName)
          if (fs.existsSync(pdfPath)) {
            const idxResult = await buildPdfIndex(pdfPath, indexDir, projectId)
            raw.importState.indexBuilt = true
            raw.updatedAt = new Date().toISOString()
            fs.writeFileSync(metaPath, JSON.stringify(raw, null, 2), 'utf-8')
            console.log(`[project] Index rebuilt: ${idxResult.sentenceCount} sentences`)
          }
        }
      }
    } catch (e: any) {
      console.error(`[project] Auto-rebuild index failed:`, e.message, e.stack)
    }
  }
  return result
}

async function getPdfPath(projectId: string): Promise<ApiResult<string>> {
  try {
    const settings = getSettingsSync()
    if (!settings?.internalDataRootDir || !settings?.readingRootDir) {
      return { ok: false, error: { code: 'SETTINGS_MISSING', message: 'Directories not configured' } }
    }

    const metaPath = path.join(settings.internalDataRootDir, projectId, 'metadata', 'project.json')
    if (!fs.existsSync(metaPath)) {
      return { ok: false, error: { code: 'PROJECT_NOT_FOUND', message: `Project ${projectId} not found` } }
    }

    const raw = JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
    const pdfPath = path.join(
      settings.readingRootDir,
      raw.paths.readingDirRelative,
      raw.paths.pdfFileName,
    )

    if (!fs.existsSync(pdfPath)) {
      return { ok: false, error: { code: 'PDF_NOT_FOUND', message: `PDF file not found at ${pdfPath}` } }
    }

    return { ok: true, data: pdfPath }
  } catch (error: any) {
    return { ok: false, error: { code: 'PDF_PATH_ERROR', message: error.message } }
  }
}

export const projectHandlers = {
  [CHANNELS.PROJECT_GET]: getProject,
  [CHANNELS.PROJECT_OPEN]: openProject,
  [CHANNELS.PROJECT_GET_PDF_PATH]: getPdfPath,
}
