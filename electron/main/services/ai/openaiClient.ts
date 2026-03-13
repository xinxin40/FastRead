import { net, BrowserWindow } from 'electron'
import { CHANNELS } from '@shared/contracts/channels'
import { getSettingsSync } from '../config/settingsService'

export interface ImageInput {
  base64: string
  mimeType: string
}

export interface TranslationResult {
  text: string
  model: string
  promptTokens?: number
  completionTokens?: number
}

const SYSTEM_PROMPT = `You are a professional academic paper translator. Translate the content in the provided image(s) from English to Chinese.

Rules:
1. Return only the translated text in **Markdown format**. Do not include any explanation or commentary.
2. Use Markdown formatting to preserve and enhance readability:
   - Use **bold** for emphasis and key terms.
   - Use headings (## or ###) if the original content has section titles.
   - Use bullet lists (- item) or numbered lists (1. item) where the original has list structures.
   - Preserve paragraph breaks with blank lines.
3. CRITICAL — Every mathematical expression MUST be wrapped in LaTeX delimiters:
   - Inline math (within a sentence): use $...$ (e.g. $x^2$, $S_{\\text{ret}}$, $\\pi_\\theta(a_t | o_{\\le t})$)
   - Display/block math (standalone formulas on their own line): use $$...$$ on a separate line (e.g. $$\\mathcal{J}(\\theta) = \\frac{1}{2} \\sum_{i=1}^{n} r_i$$)
   - If a formula in the original paper is displayed as a standalone centered equation, always use $$...$$ for it.
   - This includes ALL variables (e.g. $x$, $S_g$), subscripts/superscripts ($s^-$, $a_t$), Greek letters ($\\theta$, $\\pi$), operators, equation numbers, and any symbol from the paper.
   - NEVER output bare LaTeX commands like \\frac, ^, _ outside of $ delimiters.
4. Keep variable names, function names, and technical terms in their original English form when appropriate.`

interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: any
}

const projectSessions = new Map<string, ChatMessage[]>()

export function getSession(projectId: string): ChatMessage[] {
  if (!projectSessions.has(projectId)) {
    projectSessions.set(projectId, [{ role: 'system', content: SYSTEM_PROMPT }])
  }
  return projectSessions.get(projectId)!
}

export function clearSession(projectId: string) {
  projectSessions.delete(projectId)
}

function sendChunkToRenderer(projectId: string, groupId: string, chunk: string, done: boolean) {
  const wins = BrowserWindow.getAllWindows()
  if (wins.length > 0) {
    wins[0].webContents.send(CHANNELS.EVENT_TRANSLATION_CHUNK, {
      projectId,
      groupId,
      chunk,
      done,
    })
  }
}

export async function translateImagesStreaming(
  projectId: string,
  groupId: string,
  images: ImageInput[],
  customPrompt?: string,
): Promise<TranslationResult> {
  const settings = getSettingsSync()
  if (!settings) throw new Error('Settings not configured')

  const { baseUrl, apiKey, translationModel, defaultModel } = settings
  if (!baseUrl || !apiKey) throw new Error('API base URL and API key must be configured in Settings')

  const model = translationModel || defaultModel
  if (!model) throw new Error('No translation model configured in Settings')

  const endpoint = `${baseUrl.replace(/\/+$/, '')}/chat/completions`

  const contentParts: any[] = [
    {
      type: 'text',
      text: customPrompt || 'Please translate the content in the following image(s) from English to Chinese.',
    },
  ]
  for (const img of images) {
    contentParts.push({
      type: 'image_url',
      image_url: { url: `data:${img.mimeType};base64,${img.base64}` },
    })
  }

  const session = getSession(projectId)
  session.push({ role: 'user', content: contentParts })

  const body = {
    model,
    messages: session,
    max_tokens: 4096,
    temperature: 0.3,
    stream: true,
  }

  console.log(`[ai] Streaming call to ${endpoint}, model=${model}, ${images.length} image(s), session msgs=${session.length}`)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 180_000)

  try {
    const response = await net.fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    } as any)

    if (!response.ok) {
      const errText = await response.text().catch(() => '')
      session.pop()
      throw new Error(`API returned HTTP ${response.status}: ${errText.slice(0, 500)}`)
    }

    let fullText = ''
    let responseModel = model

    const reader = response.body?.getReader()
    if (!reader) {
      session.pop()
      throw new Error('No response body reader available')
    }

    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })

      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed || !trimmed.startsWith('data:')) continue
        const data = trimmed.slice(5).trim()
        if (data === '[DONE]') continue

        try {
          const json = JSON.parse(data)
          const delta = json.choices?.[0]?.delta
          if (delta?.content) {
            fullText += delta.content
            sendChunkToRenderer(projectId, groupId, delta.content, false)
          }
          if (json.model) responseModel = json.model
        } catch { /* skip malformed chunks */ }
      }
    }

    sendChunkToRenderer(projectId, groupId, '', true)

    session.push({ role: 'assistant', content: fullText })

    console.log(`[ai] Streaming complete, ${fullText.length} chars, session msgs=${session.length}`)

    return {
      text: fullText.trim(),
      model: responseModel,
    }
  } catch (err: any) {
    session.pop()
    if (err.name === 'AbortError') throw new Error('AI translation request timed out (180s)')
    throw err
  } finally {
    clearTimeout(timer)
  }
}
