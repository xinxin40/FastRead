import { net, BrowserWindow } from 'electron'
import { CHANNELS } from '@shared/contracts/channels'
import { getSettingsSync } from '../config/settingsService'
import fs from 'fs'
import path from 'path'

export interface RawCitation {
  quoteText: string
  pageHint?: number
}

export interface ChatAIAttachment {
  fileName: string
  mimeType: string
  base64: string
}

export interface ChatAIResponse {
  answer: string
  citations: RawCitation[]
  model: string
  title?: string
}

const SYSTEM_PROMPT = `You are an expert research assistant helping a user understand an academic paper. The user has attached the paper as a PDF file.

When answering questions:
1. Provide clear, accurate, and detailed explanations based on the paper content.
2. ALWAYS cite the specific sentences from the paper that support your answer.
3. Your response MUST be valid JSON with this exact structure:
{
  "answer": "Your detailed answer in **Markdown format**. Use [1], [2] etc. to mark citation positions.",
  "citations": [
    {"quoteText": "The exact sentence or phrase from the paper", "pageHint": 3},
    {"quoteText": "Another supporting quote", "pageHint": 5}
  ]
}
4. The "answer" field MUST use Markdown formatting for readability:
   - Use **bold** for key terms and emphasis.
   - Use headings (## or ###) to organize long answers into sections.
   - Use bullet lists (- item) or numbered lists (1. item) for enumerations.
   - Use \`code\` for technical identifiers, variable names, or function names.
   - Use > blockquote for important notes.
   - Use blank lines to separate paragraphs.
5. Mathematical expressions in the answer should use LaTeX: inline $...$ or display $$...$$.
6. The "quoteText" must be a verbatim quote from the paper.
7. The "pageHint" is the page number where the quote appears (1-indexed).
8. Return ONLY the JSON object, no markdown fences, no extra text.`

const SYSTEM_PROMPT_WITH_TITLE = `You are an expert research assistant helping a user understand an academic paper. The user has attached the paper as a PDF file.

When answering questions:
1. Provide clear, accurate, and detailed explanations based on the paper content.
2. ALWAYS cite the specific sentences from the paper that support your answer.
3. Your response MUST be valid JSON with this exact structure:
{
  "title": "A concise title (max 15 chars) summarizing the conversation topic, in the same language as user message",
  "answer": "Your detailed answer in **Markdown format**. Use [1], [2] etc. to mark citation positions.",
  "citations": [
    {"quoteText": "The exact sentence or phrase from the paper", "pageHint": 3},
    {"quoteText": "Another supporting quote", "pageHint": 5}
  ]
}
4. The "title" field is REQUIRED. It MUST appear first in the JSON. It should be a short, descriptive summary of what this conversation is about. Examples: "论文方法介绍", "实验结果分析", "SKILLRL框架".
5. The "answer" field MUST use Markdown formatting for readability:
   - Use **bold** for key terms and emphasis.
   - Use headings (## or ###) to organize long answers into sections.
   - Use bullet lists (- item) or numbered lists (1. item) for enumerations.
   - Use \`code\` for technical identifiers, variable names, or function names.
   - Use > blockquote for important notes.
   - Use blank lines to separate paragraphs.
6. Mathematical expressions in the answer should use LaTeX: inline $...$ or display $$...$$.
7. The "quoteText" must be a verbatim quote from the paper.
8. The "pageHint" is the page number where the quote appears (1-indexed).
9. Return ONLY the JSON object, no markdown fences, no extra text.`

interface ConversationMessage {
  role: 'system' | 'user' | 'assistant'
  content: any
}

const chatSessions = new Map<string, ConversationMessage[]>()

function sessionKey(projectId: string, chatId: string) {
  return `${projectId}::${chatId}`
}

export function clearChatSession(projectId: string, chatId: string) {
  chatSessions.delete(sessionKey(projectId, chatId))
}

function getPdfFilePath(projectId: string): string | null {
  const settings = getSettingsSync()
  if (!settings?.internalDataRootDir || !settings?.readingRootDir) return null
  const metaPath = path.join(settings.internalDataRootDir, projectId, 'metadata', 'project.json')
  if (!fs.existsSync(metaPath)) return null
  try {
    const raw = JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
    const pdfPath = path.join(settings.readingRootDir, raw.paths.readingDirRelative, raw.paths.pdfFileName)
    return fs.existsSync(pdfPath) ? pdfPath : null
  } catch {
    return null
  }
}

function buildInitMessages(pdfFilePath: string): ConversationMessage[] {
  const pdfBytes = fs.readFileSync(pdfFilePath)
  const base64 = pdfBytes.toString('base64')
  const fileName = path.basename(pdfFilePath)

  console.log(`[chat-ai] PDF loaded: ${fileName}, ${(pdfBytes.length / 1024 / 1024).toFixed(1)} MB`)

  return [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: [
        {
          type: 'text',
          text: 'I have attached the research paper PDF. Please read it carefully. I will ask questions about it.',
        },
        {
          type: 'file',
          file: {
            filename: fileName,
            file_data: `data:application/pdf;base64,${base64}`,
          },
        },
      ],
    },
    {
      role: 'assistant',
      content: '{"answer": "I have read the paper. Please go ahead and ask your questions.", "citations": []}',
    },
  ]
}

function getOrCreateSession(
  projectId: string,
  chatId: string,
  existingMessages: { role: 'user' | 'assistant'; text: string }[],
): ConversationMessage[] {
  const key = sessionKey(projectId, chatId)
  let session = chatSessions.get(key)
  if (session) return session

  const pdfPath = getPdfFilePath(projectId)
  if (!pdfPath) throw new Error('PDF file not found for this project.')

  session = buildInitMessages(pdfPath)

  for (const msg of existingMessages) {
    session.push({ role: msg.role, content: msg.text })
  }

  chatSessions.set(key, session)
  return session
}

function sendChunkToRenderer(projectId: string, chatId: string, chunk: string, done: boolean) {
  const wins = BrowserWindow.getAllWindows()
  if (wins.length > 0) {
    wins[0].webContents.send(CHANNELS.EVENT_CHAT_CHUNK, {
      projectId,
      chatId,
      chunk,
      done,
    })
  }
}

function buildUserContent(text: string, attachments?: ChatAIAttachment[]): any {
  if (!attachments || attachments.length === 0) return text

  const parts: any[] = []
  for (const att of attachments) {
    if (att.mimeType.startsWith('image/')) {
      parts.push({
        type: 'image_url',
        image_url: { url: `data:${att.mimeType};base64,${att.base64}` },
      })
    } else {
      parts.push({
        type: 'file',
        file: {
          filename: att.fileName,
          file_data: `data:${att.mimeType};base64,${att.base64}`,
        },
      })
    }
    console.log(`[chat-ai] Attachment: ${att.fileName} (${att.mimeType}, ${(att.base64.length * 3 / 4 / 1024).toFixed(1)} KB)`)
  }
  parts.push({ type: 'text', text })
  return parts
}

export async function sendChatToAI(
  projectId: string,
  chatId: string,
  userText: string,
  existingMessages: { role: 'user' | 'assistant'; text: string }[],
  attachments?: ChatAIAttachment[],
  isFirstMessage = false,
): Promise<ChatAIResponse> {
  const settings = getSettingsSync()
  if (!settings) throw new Error('Settings not configured')

  const { baseUrl, apiKey, chatModel, defaultModel } = settings
  if (!baseUrl || !apiKey) throw new Error('API base URL and API key must be configured in Settings')

  const model = chatModel || defaultModel
  if (!model) throw new Error('No chat model configured in Settings')

  const session = getOrCreateSession(projectId, chatId, existingMessages)

  if (isFirstMessage && session.length > 0 && session[0].role === 'system') {
    session[0].content = SYSTEM_PROMPT_WITH_TITLE
  }

  session.push({ role: 'user', content: buildUserContent(userText, attachments) })

  const endpoint = `${baseUrl.replace(/\/+$/, '')}/chat/completions`

  const body = {
    model,
    messages: session,
    max_tokens: 4096,
    temperature: 0.3,
    stream: true,
  }

  console.log(`[chat-ai] Streaming call to ${endpoint}, model=${model}, msgs=${session.length}`)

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
            sendChunkToRenderer(projectId, chatId, delta.content, false)
          }
          if (json.model) responseModel = json.model
        } catch { /* skip malformed chunks */ }
      }
    }

    sendChunkToRenderer(projectId, chatId, '', true)

    session.push({ role: 'assistant', content: fullText })

    if (isFirstMessage && session.length > 0 && session[0].role === 'system') {
      session[0].content = SYSTEM_PROMPT
    }

    console.log(`[chat-ai] Streaming complete, ${fullText.length} chars`)

    const parsed = parseStructuredResponse(fullText)

    return {
      answer: parsed.answer,
      citations: parsed.citations,
      model: responseModel,
      title: parsed.title,
    }
  } catch (err: any) {
    session.pop()
    sendChunkToRenderer(projectId, chatId, '', true)
    if (err.name === 'AbortError') throw new Error('AI chat request timed out (180s)')
    throw err
  } finally {
    clearTimeout(timer)
  }
}

function parseStructuredResponse(raw: string): { answer: string; citations: RawCitation[]; title?: string } {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()

  try {
    const obj = JSON.parse(cleaned)
    const answer = typeof obj.answer === 'string' ? obj.answer : raw
    const title = typeof obj.title === 'string' ? obj.title.trim() : undefined
    const citations: RawCitation[] = []
    if (Array.isArray(obj.citations)) {
      for (const c of obj.citations) {
        if (typeof c.quoteText === 'string' && c.quoteText.trim()) {
          citations.push({
            quoteText: c.quoteText.trim(),
            pageHint: typeof c.pageHint === 'number' ? c.pageHint : undefined,
          })
        }
      }
    }
    return { answer, citations, title }
  } catch {
    const result = extractWithLandmarks(cleaned)
    const titleMatch = cleaned.match(/"title"\s*:\s*"([^"]*)"/)
    return { ...result, title: titleMatch?.[1]?.trim() }
  }
}

function extractWithLandmarks(raw: string): { answer: string; citations: RawCitation[] } {
  const answerStart = raw.match(/"answer"\s*:\s*"/)
  if (!answerStart || answerStart.index === undefined) {
    return { answer: raw, citations: [] }
  }

  const contentStart = answerStart.index + answerStart[0].length
  const afterAnswer = raw.slice(contentStart)

  // Use "citations" : [ as a landmark to find where the answer ends
  const citLandmark = afterAnswer.search(/"\s*,\s*"citations"\s*:\s*\[/)
  let answerText: string
  if (citLandmark !== -1) {
    answerText = afterAnswer.slice(0, citLandmark)
  } else {
    // No citations section found, strip trailing JSON artifacts
    answerText = afterAnswer.replace(/"\s*,?\s*\}\s*$/, '').replace(/"\s*$/, '')
  }

  answerText = unescapeJsonString(answerText)

  // Try to extract citations from the remaining text
  const citations: RawCitation[] = []
  const citSection = citLandmark !== -1 ? afterAnswer.slice(citLandmark) : ''
  if (citSection) {
    const quotePattern = /"quoteText"\s*:\s*"([^"]*(?:\\.[^"]*)*)"/g
    const pagePattern = /"pageHint"\s*:\s*(\d+)/g
    const quotes: string[] = []
    const pages: (number | undefined)[] = []
    let m: RegExpExecArray | null
    while ((m = quotePattern.exec(citSection)) !== null) {
      quotes.push(unescapeJsonString(m[1]))
    }
    while ((m = pagePattern.exec(citSection)) !== null) {
      pages.push(parseInt(m[1], 10))
    }
    for (let i = 0; i < quotes.length; i++) {
      if (quotes[i].trim()) {
        citations.push({ quoteText: quotes[i].trim(), pageHint: pages[i] })
      }
    }
  }

  return { answer: answerText, citations }
}

function unescapeJsonString(s: string): string {
  return s
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\')
}

export async function generateChatTitle(userMessage: string, aiResponse: string): Promise<string> {
  const settings = getSettingsSync()
  if (!settings) throw new Error('Settings not configured')
  const { baseUrl, apiKey, chatModel, defaultModel } = settings
  if (!baseUrl || !apiKey) throw new Error('API not configured')
  const model = chatModel || defaultModel
  if (!model) throw new Error('No model configured')

  const endpoint = `${baseUrl.replace(/\/+$/, '')}/chat/completions`
  const body = {
    model,
    messages: [
      {
        role: 'system',
        content: 'Generate a short title (max 20 characters, in the same language as the user message) for a conversation that starts with the following exchange. Return ONLY the title text, nothing else.',
      },
      { role: 'user', content: `User: ${userMessage.slice(0, 200)}\nAssistant: ${aiResponse.slice(0, 300)}` },
    ],
    max_tokens: 60,
    temperature: 0.5,
  }

  const response = await net.fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(body),
  } as any)

  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const json = await response.json() as any
  const title = (json.choices?.[0]?.message?.content ?? '').trim().replace(/^["']|["']$/g, '')
  return title || userMessage.slice(0, 30)
}

export function loadPdfFullText(projectId: string): string | null {
  const settings = getSettingsSync()
  if (!settings?.internalDataRootDir) return null
  const mapPath = path.join(settings.internalDataRootDir, projectId, 'index', 'page-text-map.json')
  if (!fs.existsSync(mapPath)) return null
  try {
    const raw = JSON.parse(fs.readFileSync(mapPath, 'utf-8'))
    const pages: { page: number; blocks: { text: string }[] }[] = raw.pages ?? []
    const parts: string[] = []
    for (const pg of pages) {
      parts.push(`[Page ${pg.page}]`)
      for (const block of pg.blocks) {
        parts.push(block.text)
      }
      parts.push('')
    }
    return parts.join('\n')
  } catch {
    return null
  }
}
