import { CHANNELS } from '@shared/contracts/channels'
import type { ApiResult } from '@shared/types/common'
import type { ListProjectsOutput, ImportArxivInput, ImportArxivOutput } from '@shared/contracts/ipc-types'
import type { LibraryCardDto } from '@shared/types/project'
import { getSettingsSync } from '../../services/config/settingsService'
import { buildPdfIndex } from '../../services/pdf/pdfIndexService'
import { net } from 'electron'
import fs from 'fs'
import path from 'path'

function getAllProjectDirs(): string[] {
  const settings = getSettingsSync()
  if (!settings?.internalDataRootDir) return []
  const internalRoot = settings.internalDataRootDir
  if (!fs.existsSync(internalRoot)) return []
  return fs.readdirSync(internalRoot, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => path.join(internalRoot, d.name))
}

function readProjectCard(projectDir: string): LibraryCardDto | null {
  try {
    const metaPath = path.join(projectDir, 'metadata', 'project.json')
    if (!fs.existsSync(metaPath)) return null
    const raw = JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
    let summaryText: string | undefined
    const summaryPath = path.join(projectDir, 'summary', 'summary.json')
    if (fs.existsSync(summaryPath)) {
      try {
        const sumRaw = JSON.parse(fs.readFileSync(summaryPath, 'utf-8'))
        summaryText = sumRaw.text
      } catch { /* ignore */ }
    }
    return {
      projectId: raw.projectId,
      title: raw.title,
      authors: raw.authors ?? [],
      summaryText,
      questionCount: raw.stats?.questionCount ?? 0,
      lastOpenedAt: raw.lastOpenedAt,
    }
  } catch {
    return null
  }
}

async function listProjects(): Promise<ApiResult<ListProjectsOutput>> {
  const dirs = getAllProjectDirs()
  const projects = dirs.map(readProjectCard).filter(Boolean) as LibraryCardDto[]
  projects.sort((a, b) => {
    const ta = a.lastOpenedAt ?? ''
    const tb = b.lastOpenedAt ?? ''
    return tb.localeCompare(ta)
  })
  return { ok: true, data: { projects } }
}

async function searchProjects(query: string): Promise<ApiResult<ListProjectsOutput>> {
  const result = await listProjects()
  if (!result.ok) return result
  const q = query.toLowerCase()
  const filtered = result.data.projects.filter(p =>
    p.title.toLowerCase().includes(q) ||
    p.authors.some(a => a.toLowerCase().includes(q))
  )
  return { ok: true, data: { projects: filtered } }
}

function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  return net.fetch(url, { signal: controller.signal } as any).finally(() => clearTimeout(timer))
}

async function importFromArxiv(input: ImportArxivInput): Promise<ApiResult<ImportArxivOutput>> {
  try {
    const { arxivUrl } = input
    const arxivIdMatch = arxivUrl.match(/(\d{4}\.\d{4,5})(v\d+)?/)
    if (!arxivIdMatch) {
      return { ok: false, error: { code: 'INVALID_ARXIV_URL', message: 'Cannot parse arXiv ID from URL' } }
    }
    const arxivId = arxivIdMatch[1]

    const settings = getSettingsSync()
    if (!settings?.readingRootDir || !settings?.internalDataRootDir) {
      return { ok: false, error: { code: 'SETTINGS_MISSING', message: 'Please configure directories in Settings first' } }
    }

    console.log(`[import] Starting import for arXiv ID: ${arxivId}`)

    // Fetch metadata from arXiv API (30s timeout)
    console.log('[import] Fetching metadata...')
    let metaText: string
    try {
      const metaResp = await fetchWithTimeout(`https://export.arxiv.org/api/query?id_list=${arxivId}`, 30_000)
      if (!metaResp.ok) throw new Error(`arXiv API returned HTTP ${metaResp.status}`)
      metaText = await metaResp.text()
      console.log('[import] Metadata fetched successfully')
    } catch (e: any) {
      const msg = e.name === 'AbortError'
        ? 'Fetching arXiv metadata timed out (30s). Please check your network or try again.'
        : `Failed to fetch arXiv metadata: ${e.message}`
      return { ok: false, error: { code: 'METADATA_FETCH_ERROR', message: msg } }
    }

    const titleMatch = metaText.match(/<title>([\s\S]*?)<\/title>/g)
    let title = titleMatch && titleMatch.length > 1
      ? titleMatch[1].replace(/<\/?title>/g, '').trim()
      : `Paper ${arxivId}`

    const authorsMatch = [...metaText.matchAll(/<name>(.*?)<\/name>/g)]
    const authors = authorsMatch.map(m => m[1].trim())

    const abstractMatch = metaText.match(/<summary>([\s\S]*?)<\/summary>/)
    const abstract = abstractMatch ? abstractMatch[1].trim() : ''

    // Generate project name
    const colonIdx = title.indexOf(':')
    const shortName = colonIdx > 0 ? title.substring(0, colonIdx).trim() : title
    const projectName = `${shortName.replace(/[<>:"/\\|?*]/g, '-')} [${arxivId}]`

    // Create reading directory
    const readingDir = path.join(settings.readingRootDir, projectName)
    if (!fs.existsSync(readingDir)) {
      fs.mkdirSync(readingDir, { recursive: true })
    }

    // Download PDF (120s timeout for large files)
    const pdfFileName = `${projectName}.pdf`
    const pdfPath = path.join(readingDir, pdfFileName)
    if (!fs.existsSync(pdfPath)) {
      console.log('[import] Downloading PDF...')
      try {
        const pdfResp = await fetchWithTimeout(`https://arxiv.org/pdf/${arxivId}.pdf`, 120_000)
        if (!pdfResp.ok) throw new Error(`arXiv PDF returned HTTP ${pdfResp.status}`)
        const pdfBuffer = Buffer.from(await pdfResp.arrayBuffer())
        if (pdfBuffer.length < 1000) throw new Error('Downloaded file is too small, likely not a valid PDF')
        fs.writeFileSync(pdfPath, pdfBuffer)
        console.log(`[import] PDF downloaded: ${(pdfBuffer.length / 1024 / 1024).toFixed(1)} MB`)
      } catch (e: any) {
        if (fs.existsSync(readingDir)) fs.rmSync(readingDir, { recursive: true, force: true })
        const msg = e.name === 'AbortError'
          ? 'Downloading PDF timed out (120s). arXiv may be slow from your region. Try again later or use a VPN.'
          : `Failed to download PDF: ${e.message}`
        return { ok: false, error: { code: 'PDF_DOWNLOAD_ERROR', message: msg } }
      }
    }

    // Init questions.md
    const questionsFileName = `${projectName}.questions.md`
    const questionsPath = path.join(readingDir, questionsFileName)
    if (!fs.existsSync(questionsPath)) {
      fs.writeFileSync(questionsPath, '# Questions\n\n', 'utf-8')
    }

    // Init notes.md
    const notesFileName = `${projectName}.notes.md`
    const notesPath = path.join(readingDir, notesFileName)
    if (!fs.existsSync(notesPath)) {
      fs.writeFileSync(notesPath, `# Notes - ${title}\n\n`, 'utf-8')
    }

    // Create internal data directory
    const internalDir = path.join(settings.internalDataRootDir, arxivId)
    const subDirs = ['metadata', 'annotations', 'captures/images', 'chats', 'index', 'summary']
    for (const sub of subDirs) {
      const fullPath = path.join(internalDir, sub)
      if (!fs.existsSync(fullPath)) {
        fs.mkdirSync(fullPath, { recursive: true })
      }
    }

    // Write project.json
    const now = new Date().toISOString()
    const projectMeta = {
      schemaVersion: 1,
      projectId: arxivId,
      arxivId,
      title,
      projectName,
      authors,
      abstract,
      source: {
        type: 'arxiv',
        url: `https://arxiv.org/abs/${arxivId}`,
        pdfUrl: `https://arxiv.org/pdf/${arxivId}.pdf`,
      },
      paths: {
        readingDirRelative: projectName,
        pdfFileName,
        questionsFileName,
        notesFileName,
      },
      importState: {
        status: 'ready',
        importedAt: now,
        pdfDownloaded: true,
        questionsInitialized: true,
        notesInitialized: true,
        indexBuilt: false,
      },
      stats: { questionCount: 0, chatSessionCount: 0, annotationGroupCount: 0 },
      summaryState: { hasSummary: false },
      lastOpenedAt: now,
      createdAt: now,
      updatedAt: now,
    }

    fs.writeFileSync(
      path.join(internalDir, 'metadata', 'project.json'),
      JSON.stringify(projectMeta, null, 2),
      'utf-8',
    )

    // Init empty annotation-groups.json
    fs.writeFileSync(
      path.join(internalDir, 'annotations', 'annotation-groups.json'),
      JSON.stringify({ schemaVersion: 1, projectId: arxivId, groups: [], updatedAt: now }, null, 2),
      'utf-8',
    )

    // Init empty sessions.json
    fs.writeFileSync(
      path.join(internalDir, 'chats', 'sessions.json'),
      JSON.stringify({ schemaVersion: 1, projectId: arxivId, sessions: [], updatedAt: now }, null, 2),
      'utf-8',
    )

    // Init empty capture-manifest.json
    fs.writeFileSync(
      path.join(internalDir, 'captures', 'capture-manifest.json'),
      JSON.stringify({ schemaVersion: 1, projectId: arxivId, captures: [], updatedAt: now }, null, 2),
      'utf-8',
    )

    // Build PDF text index
    try {
      const indexDir = path.join(internalDir, 'index')
      await buildPdfIndex(pdfPath, indexDir, arxivId)

      const metaPath = path.join(internalDir, 'metadata', 'project.json')
      const metaRaw = JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
      metaRaw.importState.indexBuilt = true
      metaRaw.updatedAt = new Date().toISOString()
      fs.writeFileSync(metaPath, JSON.stringify(metaRaw, null, 2), 'utf-8')
    } catch (indexError: any) {
      console.error('PDF index build failed (non-blocking):', indexError.message, indexError.stack)
    }

    return { ok: true, data: { projectId: arxivId, title } }
  } catch (error: any) {
    return { ok: false, error: { code: 'IMPORT_ERROR', message: error.message } }
  }
}

export const libraryHandlers = {
  [CHANNELS.LIBRARY_LIST]: listProjects,
  [CHANNELS.LIBRARY_SEARCH]: searchProjects,
  [CHANNELS.LIBRARY_IMPORT_ARXIV]: importFromArxiv,
}
