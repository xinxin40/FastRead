import { CHANNELS } from '@shared/contracts/channels'
import type { ApiResult } from '@shared/types/common'
import type { SearchInPaperInput, SearchInPaperOutput } from '@shared/contracts/ipc-types'
import type { CitationJumpTargetDto, PaperSearchHitDto, SentenceIndexRecord } from '@shared/types/search'
import { getSettingsSync } from '../../services/config/settingsService'
import { findCitationInSessions, resolveCitation } from '../../services/citation/citationService'
import fs from 'fs'
import path from 'path'

function getSentenceIndex(projectId: string): SentenceIndexRecord[] | null {
  const settings = getSettingsSync()
  if (!settings?.internalDataRootDir) return null
  const indexPath = path.join(
    settings.internalDataRootDir,
    projectId,
    'index',
    'sentence-index.json',
  )
  if (!fs.existsSync(indexPath)) return null
  try {
    const raw = JSON.parse(fs.readFileSync(indexPath, 'utf-8'))
    return raw.sentences ?? null
  } catch {
    return null
  }
}

async function searchInPaper(
  projectId: string,
  input: SearchInPaperInput,
): Promise<ApiResult<SearchInPaperOutput>> {
  const query = input.query.trim().toLowerCase()
  if (!query) {
    return { ok: true, data: { hits: [] } }
  }

  const sentences = getSentenceIndex(projectId)
  if (!sentences) {
    return {
      ok: false,
      error: { code: 'INDEX_NOT_FOUND', message: 'PDF index not built yet. Please reimport the paper.' },
    }
  }

  const keywords = query.split(/\s+/).filter(Boolean)
  const hits: PaperSearchHitDto[] = []

  for (const sentence of sentences) {
    const matchesAll = keywords.every((kw) =>
      sentence.normalizedText.includes(kw),
    )
    if (matchesAll) {
      const snippetStart = sentence.text.substring(0, 120)
      hits.push({
        sentenceId: sentence.sentenceId,
        page: sentence.page,
        snippet: snippetStart + (sentence.text.length > 120 ? '...' : ''),
        rects: sentence.rects,
      })
    }

    if (hits.length >= 100) break
  }

  return { ok: true, data: { hits } }
}

async function jumpToCitation(
  projectId: string,
  citationId: string,
): Promise<ApiResult<CitationJumpTargetDto>> {
  const found = findCitationInSessions(projectId, citationId)
  if (!found) {
    return { ok: false, error: { code: 'NOT_FOUND', message: `Citation ${citationId} not found in any session` } }
  }

  const citation = found.citation

  if (citation.resolvedLocation) {
    return {
      ok: true,
      data: {
        page: citation.resolvedLocation.page,
        rects: citation.resolvedLocation.rects,
        sentenceId: citation.resolvedLocation.sentenceId,
      },
    }
  }

  if (citation.quoteText) {
    const resolved = resolveCitation(projectId, {
      quoteText: citation.quoteText,
      pageHint: citation.pageHint,
    })
    if (resolved.matchState === 'resolved' && resolved.resolvedLocation) {
      return {
        ok: true,
        data: {
          page: resolved.resolvedLocation.page,
          rects: resolved.resolvedLocation.rects,
          sentenceId: resolved.resolvedLocation.sentenceId,
        },
      }
    }
  }

  return {
    ok: false,
    error: { code: 'UNRESOLVED', message: 'Citation could not be matched to a location in the paper' },
  }
}

export const searchHandlers = {
  [CHANNELS.SEARCH_PAPER]: searchInPaper,
  [CHANNELS.SEARCH_JUMP_CITATION]: jumpToCitation,
}
