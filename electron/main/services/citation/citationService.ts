import fs from 'fs'
import path from 'path'
import { getSettingsSync } from '../config/settingsService'
import type { CitationResolvedLocation } from '@shared/types/citation'
import type { SentenceIndexRecord } from '@shared/types/search'
import type { RawCitation } from '../ai/chatClient'

export interface ResolvedCitation {
  quoteText: string
  pageHint?: number
  matchState: 'resolved' | 'unresolved'
  resolvedLocation?: CitationResolvedLocation
}

function loadSentenceIndex(projectId: string): SentenceIndexRecord[] | null {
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

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim()
}

function levenshteinSimilarity(a: string, b: string): number {
  if (a === b) return 1
  const longer = a.length > b.length ? a : b
  const shorter = a.length > b.length ? b : a
  if (longer.length === 0) return 1
  if (longer.length > 500) {
    return substringOverlapScore(a, b)
  }

  const costs: number[] = []
  for (let i = 0; i <= longer.length; i++) {
    let lastValue = i
    for (let j = 0; j <= shorter.length; j++) {
      if (i === 0) {
        costs[j] = j
      } else if (j > 0) {
        let newValue = costs[j - 1]
        if (longer[i - 1] !== shorter[j - 1]) {
          newValue = Math.min(Math.min(newValue, lastValue), costs[j]) + 1
        }
        costs[j - 1] = lastValue
        lastValue = newValue
      }
    }
    if (i > 0) costs[shorter.length] = lastValue
  }
  return 1 - costs[shorter.length] / longer.length
}

function substringOverlapScore(query: string, target: string): number {
  const words = query.split(/\s+/).filter(w => w.length > 2)
  if (words.length === 0) return 0
  let matched = 0
  for (const w of words) {
    if (target.includes(w)) matched++
  }
  return matched / words.length
}

function exactSubstringMatch(
  sentences: SentenceIndexRecord[],
  quoteNorm: string,
  filterPage?: number,
): SentenceIndexRecord | null {
  const filtered = filterPage != null
    ? sentences.filter(s => s.page === filterPage)
    : sentences

  for (const sent of filtered) {
    if (sent.normalizedText.includes(quoteNorm) || quoteNorm.includes(sent.normalizedText)) {
      return sent
    }
  }
  return null
}

function fuzzyMatch(
  sentences: SentenceIndexRecord[],
  quoteNorm: string,
  threshold: number,
  filterPage?: number,
): SentenceIndexRecord | null {
  const filtered = filterPage != null
    ? sentences.filter(s => s.page === filterPage)
    : sentences

  let bestMatch: SentenceIndexRecord | null = null
  let bestScore = threshold

  for (const sent of filtered) {
    const score = levenshteinSimilarity(quoteNorm, sent.normalizedText)
    if (score > bestScore) {
      bestScore = score
      bestMatch = sent
    }
  }
  return bestMatch
}

export function resolveCitation(
  projectId: string,
  rawCitation: RawCitation,
): ResolvedCitation {
  const sentences = loadSentenceIndex(projectId)
  if (!sentences || sentences.length === 0) {
    return { quoteText: rawCitation.quoteText, pageHint: rawCitation.pageHint, matchState: 'unresolved' }
  }

  const quoteNorm = normalize(rawCitation.quoteText)
  if (!quoteNorm) {
    return { quoteText: rawCitation.quoteText, pageHint: rawCitation.pageHint, matchState: 'unresolved' }
  }

  // Strategy 1: same-page exact substring match
  if (rawCitation.pageHint != null) {
    const match = exactSubstringMatch(sentences, quoteNorm, rawCitation.pageHint)
    if (match) return buildResolved(rawCitation, match)
  }

  // Strategy 2: same-page fuzzy match
  if (rawCitation.pageHint != null) {
    const match = fuzzyMatch(sentences, quoteNorm, 0.7, rawCitation.pageHint)
    if (match) return buildResolved(rawCitation, match)
  }

  // Strategy 3: global exact substring match
  const globalExact = exactSubstringMatch(sentences, quoteNorm)
  if (globalExact) return buildResolved(rawCitation, globalExact)

  // Strategy 4: global fuzzy match
  const globalFuzzy = fuzzyMatch(sentences, quoteNorm, 0.65)
  if (globalFuzzy) return buildResolved(rawCitation, globalFuzzy)

  return { quoteText: rawCitation.quoteText, pageHint: rawCitation.pageHint, matchState: 'unresolved' }
}

function buildResolved(rawCitation: RawCitation, match: SentenceIndexRecord): ResolvedCitation {
  return {
    quoteText: rawCitation.quoteText,
    pageHint: rawCitation.pageHint,
    matchState: 'resolved',
    resolvedLocation: {
      page: match.page,
      sentenceId: match.sentenceId,
      rects: match.rects,
    },
  }
}

export function resolveCitations(
  projectId: string,
  rawCitations: RawCitation[],
): ResolvedCitation[] {
  return rawCitations.map(c => resolveCitation(projectId, c))
}

export function findCitationInSessions(
  projectId: string,
  citationId: string,
): { chatId: string; citation: any } | null {
  const settings = getSettingsSync()
  if (!settings?.internalDataRootDir) return null
  const chatsDir = path.join(settings.internalDataRootDir, projectId, 'chats')
  if (!fs.existsSync(chatsDir)) return null

  const files = fs.readdirSync(chatsDir).filter(f => f.startsWith('chat_') && f.endsWith('.json'))
  for (const file of files) {
    try {
      const session = JSON.parse(fs.readFileSync(path.join(chatsDir, file), 'utf-8'))
      for (const msg of session.messages ?? []) {
        if (msg.citations) {
          for (const c of msg.citations) {
            if (c.citationId === citationId) {
              return { chatId: session.chatId, citation: c }
            }
          }
        }
      }
    } catch { /* skip corrupt files */ }
  }
  return null
}
