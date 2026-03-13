import { net } from 'electron'
import { CHANNELS } from '@shared/contracts/channels'
import type { ApiResult } from '@shared/types/common'
import type { SummaryRecord } from '@shared/types/summary'
import { getSettingsSync } from '../../services/config/settingsService'
import { loadPdfFullText } from '../../services/ai/chatClient'
import fs from 'fs'
import path from 'path'

function getSummaryDir(projectId: string): string | null {
  const settings = getSettingsSync()
  if (!settings?.internalDataRootDir) return null
  return path.join(settings.internalDataRootDir, projectId, 'summary')
}

function getSummaryPath(projectId: string): string | null {
  const dir = getSummaryDir(projectId)
  if (!dir) return null
  return path.join(dir, 'summary.json')
}

function loadQuestionsText(projectId: string): string {
  const settings = getSettingsSync()
  if (!settings?.readingRootDir || !settings?.internalDataRootDir) return ''

  const metaPath = path.join(settings.internalDataRootDir, projectId, 'metadata', 'project.json')
  if (!fs.existsSync(metaPath)) return ''

  try {
    const raw = JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
    const questionsFile = raw.paths?.questionsFileName
    const readingDir = raw.paths?.readingDirRelative
    if (!questionsFile || !readingDir) return ''
    const questionsPath = path.join(settings.readingRootDir, readingDir, questionsFile)
    if (!fs.existsSync(questionsPath)) return ''
    return fs.readFileSync(questionsPath, 'utf-8')
  } catch {
    return ''
  }
}

async function getSummary(projectId: string): Promise<ApiResult<SummaryRecord | null>> {
  const summaryPath = getSummaryPath(projectId)
  if (!summaryPath || !fs.existsSync(summaryPath)) {
    return { ok: true, data: null }
  }

  try {
    const raw = JSON.parse(fs.readFileSync(summaryPath, 'utf-8'))
    return { ok: true, data: raw }
  } catch {
    return { ok: true, data: null }
  }
}

async function generateSummary(projectId: string): Promise<ApiResult<SummaryRecord>> {
  const settings = getSettingsSync()
  if (!settings) return { ok: false, error: { code: 'SETTINGS_MISSING', message: 'Settings not configured' } }

  const { baseUrl, apiKey, summaryModel, defaultModel } = settings
  if (!baseUrl || !apiKey) {
    return { ok: false, error: { code: 'API_NOT_CONFIGURED', message: 'API base URL and key must be configured' } }
  }

  const model = summaryModel || defaultModel
  if (!model) {
    return { ok: false, error: { code: 'MODEL_NOT_CONFIGURED', message: 'No summary model configured' } }
  }

  const pdfText = loadPdfFullText(projectId)
  if (!pdfText) {
    return { ok: false, error: { code: 'INDEX_NOT_FOUND', message: 'PDF text index not found. Please reimport the paper.' } }
  }

  const questionsText = loadQuestionsText(projectId)

  const truncatedPdf = pdfText.length > 60_000 ? pdfText.slice(0, 60_000) + '\n...[truncated]' : pdfText

  const systemPrompt = `You are a research paper summarizer. Generate a single concise sentence (in Chinese) that captures the core contribution and approach of this paper. The summary should be useful for quickly recalling what this paper is about.

Requirements:
1. Output ONLY the one-sentence summary, nothing else.
2. The summary must be in Chinese.
3. Focus on the paper's main contribution, method, or finding.
4. Keep it under 100 characters if possible.`

  const userContent = questionsText
    ? `Paper content:\n${truncatedPdf}\n\nReader's questions about this paper:\n${questionsText}`
    : `Paper content:\n${truncatedPdf}`

  const endpoint = `${baseUrl.replace(/\/+$/, '')}/chat/completions`

  console.log(`[summary] Generating summary for ${projectId}, model=${model}`)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 120_000)

  try {
    const response = await net.fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
        max_tokens: 256,
        temperature: 0.3,
      }),
      signal: controller.signal,
    } as any)

    if (!response.ok) {
      const errText = await response.text().catch(() => '')
      throw new Error(`API returned HTTP ${response.status}: ${errText.slice(0, 500)}`)
    }

    const json = await response.json()
    const summaryText = (json.choices?.[0]?.message?.content ?? '').trim()

    if (!summaryText) {
      return { ok: false, error: { code: 'EMPTY_RESPONSE', message: 'AI returned an empty summary' } }
    }

    const existingSummary = await getSummary(projectId)
    const existingData = existingSummary.ok ? existingSummary.data : null
    const now = new Date().toISOString()

    const summaryRecord: SummaryRecord = {
      summaryId: existingData?.summaryId || 'sum_001',
      text: summaryText,
      usesPdf: true,
      usesQuestions: !!questionsText,
      usesNotes: false,
      usesChats: false,
      model,
      generatedAt: now,
      regeneratedCount: (existingData?.regeneratedCount ?? 0) + (existingData ? 1 : 0),
      createdAt: existingData?.createdAt || now,
      updatedAt: now,
    }

    const dir = getSummaryDir(projectId)
    if (dir) {
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify(summaryRecord, null, 2), 'utf-8')
    }

    // Update project.json summaryState
    try {
      const metaPath = path.join(settings.internalDataRootDir, projectId, 'metadata', 'project.json')
      if (fs.existsSync(metaPath)) {
        const raw = JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
        raw.summaryState = { hasSummary: true, lastGeneratedAt: now }
        raw.updatedAt = now
        fs.writeFileSync(metaPath, JSON.stringify(raw, null, 2), 'utf-8')
      }
    } catch { /* non-critical */ }

    console.log(`[summary] Generated summary for ${projectId}: ${summaryText.slice(0, 60)}...`)

    return { ok: true, data: summaryRecord }
  } catch (err: any) {
    if (err.name === 'AbortError') {
      return { ok: false, error: { code: 'TIMEOUT', message: 'Summary generation timed out (120s)' } }
    }
    return { ok: false, error: { code: 'AI_ERROR', message: err.message } }
  } finally {
    clearTimeout(timer)
  }
}

export const summaryHandlers = {
  [CHANNELS.SUMMARY_GET]: getSummary,
  [CHANNELS.SUMMARY_GENERATE]: generateSummary,
}
