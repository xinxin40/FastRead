import { CHANNELS } from '@shared/contracts/channels'
import type { ApiResult } from '@shared/types/common'
import type { ChatSessionRecord, ChatAttachment } from '@shared/types/chat'
import type {
  ListChatSessionsOutput,
  GetChatSessionOutput,
  SendChatMessageInput,
  RegenerateChatInput,
  RenameChatInput,
  PinChatInput,
  DeleteChatInput,
  GenerateTitleInput,
  UploadAttachmentIpcPayload,
  UploadAttachmentOutput,
  SearchChatHistoryInput,
  SearchChatHistoryOutput,
  CorrectCitationInput,
} from '@shared/contracts/ipc-types'
import type { ChatSearchGroupDto, ChatSearchHitDto } from '@shared/types/search'
import { getSettingsSync } from '../../services/config/settingsService'
import { sendChatToAI, clearChatSession, generateChatTitle } from '../../services/ai/chatClient'
import type { ChatAIAttachment } from '../../services/ai/chatClient'
import { resolveCitations } from '../../services/citation/citationService'
import { randomUUID } from 'crypto'
import fs from 'fs'
import path from 'path'

function getChatsDir(projectId: string): string | null {
  const settings = getSettingsSync()
  if (!settings?.internalDataRootDir) return null
  return path.join(settings.internalDataRootDir, projectId, 'chats')
}

function readSessions(projectId: string): ChatSessionRecord[] {
  const dir = getChatsDir(projectId)
  if (!dir) return []
  const sessionsPath = path.join(dir, 'sessions.json')
  if (!fs.existsSync(sessionsPath)) return []
  try {
    return JSON.parse(fs.readFileSync(sessionsPath, 'utf-8')).sessions ?? []
  } catch {
    return []
  }
}

function writeSessions(projectId: string, sessions: ChatSessionRecord[]) {
  const dir = getChatsDir(projectId)
  if (!dir) return
  const data = { schemaVersion: 1, projectId, sessions, updatedAt: new Date().toISOString() }
  fs.writeFileSync(path.join(dir, 'sessions.json'), JSON.stringify(data, null, 2), 'utf-8')
}

async function listSessions(projectId: string): Promise<ApiResult<ListChatSessionsOutput>> {
  return { ok: true, data: { sessions: readSessions(projectId) } }
}

async function createSession(projectId: string): Promise<ApiResult<ChatSessionRecord>> {
  const sessions = readSessions(projectId)
  const num = sessions.length + 1
  const chatId = `chat_${String(num).padStart(3, '0')}`
  const now = new Date().toISOString()

  const session: ChatSessionRecord = {
    chatId,
    title: `New Chat ${num}`,
    messageCount: 0,
    createdAt: now,
    updatedAt: now,
  }
  sessions.push(session)
  writeSessions(projectId, sessions)

  const settings = getSettingsSync()
  const detail = {
    schemaVersion: 1,
    projectId,
    chatId,
    title: session.title,
    context: {
      pdfMode: 'upload-each-session',
      pdfUploaded: true,
      model: settings?.chatModel || settings?.defaultModel || '',
    },
    messages: [],
    createdAt: now,
    updatedAt: now,
  }

  const dir = getChatsDir(projectId)
  if (dir) {
    fs.writeFileSync(path.join(dir, `${chatId}.json`), JSON.stringify(detail, null, 2), 'utf-8')
  }

  return { ok: true, data: session }
}

async function getSession(projectId: string, chatId: string): Promise<ApiResult<GetChatSessionOutput>> {
  const dir = getChatsDir(projectId)
  if (!dir) return { ok: false, error: { code: 'NOT_FOUND', message: 'Chats directory not found' } }

  const chatPath = path.join(dir, `${chatId}.json`)
  if (!fs.existsSync(chatPath)) {
    return { ok: false, error: { code: 'NOT_FOUND', message: `Chat ${chatId} not found` } }
  }

  const session = JSON.parse(fs.readFileSync(chatPath, 'utf-8'))
  return { ok: true, data: { session } }
}

async function uploadAttachment(
  projectId: string,
  _chatId: string,
  input: UploadAttachmentIpcPayload,
): Promise<ApiResult<UploadAttachmentOutput>> {
  const dir = getChatsDir(projectId)
  if (!dir) return { ok: false, error: { code: 'NOT_FOUND', message: 'Chats directory not found' } }

  const id = randomUUID().slice(0, 8)
  const ext = input.fileName.split('.').pop() || 'bin'
  const relPath = `attachments/${id}.${ext}`
  const isImage = input.mimeType.startsWith('image/')

  const attDir = path.join(dir, 'attachments')
  if (!fs.existsSync(attDir)) fs.mkdirSync(attDir, { recursive: true })
  const fullPath = path.join(dir, relPath)

  try {
    const buffer = fs.readFileSync(input.tmpPath)
    fs.writeFileSync(fullPath, buffer)
    console.log('[uploadAttachment] Saved:', fullPath, 'size:', buffer.length, 'bytes')
    fs.unlinkSync(input.tmpPath)
  } catch (err) {
    console.error('[uploadAttachment] Failed to read/write temp file:', input.tmpPath, err)
    return { ok: false, error: { code: 'IO_ERROR', message: `Failed to process upload: ${err}` } }
  }

  const attachment: ChatAttachment = {
    attachmentId: id,
    type: isImage ? 'image' : 'file',
    fileName: input.fileName,
    mimeType: input.mimeType,
    storagePath: relPath,
  }

  const metaPath = path.join(attDir, `${id}.meta.json`)
  fs.writeFileSync(metaPath, JSON.stringify(attachment), 'utf-8')

  return { ok: true, data: { attachment, dataUrl: '' } }
}

function loadAttachmentsForAI(projectId: string, attachmentIds: string[]): ChatAIAttachment[] {
  const dir = getChatsDir(projectId)
  if (!dir) return []

  const attDir = path.join(dir, 'attachments')
  const result: ChatAIAttachment[] = []

  for (const id of attachmentIds) {
    const metaPath = path.join(attDir, `${id}.meta.json`)
    if (!fs.existsSync(metaPath)) {
      console.error('[loadAttachmentsForAI] meta not found:', metaPath)
      continue
    }
    let meta: ChatAttachment
    try {
      meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
    } catch {
      console.error('[loadAttachmentsForAI] failed to parse meta:', metaPath)
      continue
    }
    const filePath = path.join(dir, meta.storagePath)
    if (!fs.existsSync(filePath)) {
      console.error('[loadAttachmentsForAI] file not found:', filePath)
      continue
    }
    const buffer = fs.readFileSync(filePath)
    result.push({
      fileName: meta.fileName,
      mimeType: meta.mimeType,
      base64: buffer.toString('base64'),
    })
    console.log('[loadAttachmentsForAI] Loaded:', meta.fileName, buffer.length, 'bytes')
  }
  return result
}

function findPendingAttachments(chatsDir: string, attachmentIds: string[]): ChatAttachment[] {
  if (attachmentIds.length === 0) return []
  const attDir = path.join(chatsDir, 'attachments')
  if (!fs.existsSync(attDir)) return []

  const result: ChatAttachment[] = []
  for (const id of attachmentIds) {
    const metaPath = path.join(attDir, `${id}.meta.json`)
    if (!fs.existsSync(metaPath)) {
      console.error('[findPendingAttachments] meta not found:', metaPath)
      continue
    }
    try {
      const meta: ChatAttachment = JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
      result.push(meta)
    } catch (err) {
      console.error('[findPendingAttachments] failed to read meta:', metaPath, err)
    }
  }
  return result
}

async function sendMessage(
  projectId: string,
  chatId: string,
  input: SendChatMessageInput,
): Promise<ApiResult<GetChatSessionOutput>> {
  const dir = getChatsDir(projectId)
  if (!dir) return { ok: false, error: { code: 'NOT_FOUND', message: 'Chats directory not found' } }

  const chatPath = path.join(dir, `${chatId}.json`)
  if (!fs.existsSync(chatPath)) {
    return { ok: false, error: { code: 'NOT_FOUND', message: `Chat ${chatId} not found` } }
  }

  const session = JSON.parse(fs.readFileSync(chatPath, 'utf-8'))
  const now = new Date().toISOString()
  const userMsgNum = session.messages.length + 1

  const attachmentIds = input.attachmentIds ?? []
  console.log('[sendMessage] attachmentIds:', attachmentIds.length, attachmentIds)

  const pendingAtts = findPendingAttachments(dir, attachmentIds)

  const userMsg: any = {
    messageId: `msg_${String(userMsgNum).padStart(3, '0')}`,
    role: 'user',
    text: input.text,
    linkedQuestionId: input.linkedQuestionId,
    createdAt: now,
  }
  if (pendingAtts.length > 0) {
    userMsg.attachments = pendingAtts
  }
  session.messages.push(userMsg)

  let aiAttachments: ChatAIAttachment[] | undefined
  if (attachmentIds.length > 0) {
    aiAttachments = loadAttachmentsForAI(projectId, attachmentIds)
    console.log('[sendMessage] loaded', aiAttachments.length, 'attachment(s) for AI')
  }

  try {
    const existingMessages = session.messages
      .filter((m: any) => m.role === 'user' || m.role === 'assistant')
      .slice(0, -1)
      .map((m: any) => ({ role: m.role, text: m.text }))

    const isFirstMessage = session.messages.length === 1
    const aiResponse = await sendChatToAI(projectId, chatId, input.text, existingMessages, aiAttachments, isFirstMessage)

    const resolvedCitations = resolveCitations(projectId, aiResponse.citations)

    const citations = resolvedCitations.map((rc, idx) => ({
      citationId: `cite_${chatId}_${String(userMsgNum + 1).padStart(3, '0')}_${String(idx + 1).padStart(2, '0')}`,
      quoteText: rc.quoteText,
      pageHint: rc.pageHint,
      matchState: rc.matchState,
      resolvedLocation: rc.resolvedLocation,
      userCorrected: false,
    }))

    const aiMsgNum = session.messages.length + 1
    session.messages.push({
      messageId: `msg_${String(aiMsgNum).padStart(3, '0')}`,
      role: 'assistant',
      text: aiResponse.answer,
      citations,
      createdAt: new Date().toISOString(),
    })

    if (session.context) {
      session.context.model = aiResponse.model
      session.context.pdfUploaded = true
    }

    if (isFirstMessage && aiResponse.title) {
      session.title = aiResponse.title
    }
  } catch (err: any) {
    const aiMsgNum = session.messages.length + 1
    session.messages.push({
      messageId: `msg_${String(aiMsgNum).padStart(3, '0')}`,
      role: 'assistant',
      text: `Error: ${err.message || 'Failed to get AI response'}`,
      citations: [],
      createdAt: new Date().toISOString(),
    })
  }

  session.updatedAt = new Date().toISOString()
  if (session.messages.length === 2 && session.title?.startsWith('New Chat') && input.text.length > 0) {
    session.title = input.text.substring(0, 50)
  }

  fs.writeFileSync(chatPath, JSON.stringify(session, null, 2), 'utf-8')

  const sessions = readSessions(projectId)
  const idx = sessions.findIndex((s: ChatSessionRecord) => s.chatId === chatId)
  if (idx >= 0) {
    sessions[idx].messageCount = session.messages.length
    sessions[idx].updatedAt = session.updatedAt
    sessions[idx].title = session.title
    writeSessions(projectId, sessions)
  }

  return { ok: true, data: { session } }
}

async function searchHistory(
  projectId: string,
  input: SearchChatHistoryInput,
): Promise<ApiResult<SearchChatHistoryOutput>> {
  const query = input.query.trim().toLowerCase()
  if (!query) return { ok: true, data: { groups: [] } }

  const dir = getChatsDir(projectId)
  if (!dir) return { ok: true, data: { groups: [] } }

  const keywords = query.split(/\s+/).filter(Boolean)
  const groups: ChatSearchGroupDto[] = []

  const files = fs.readdirSync(dir).filter(f => f.startsWith('chat_') && f.endsWith('.json'))
  for (const file of files) {
    try {
      const session = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf-8'))
      const hits: ChatSearchHitDto[] = []

      for (const msg of session.messages ?? []) {
        const textLower = (msg.text || '').toLowerCase()
        const matchesAll = keywords.every((kw: string) => textLower.includes(kw))
        if (!matchesAll) continue

        const firstIdx = textLower.indexOf(keywords[0])
        const start = Math.max(0, firstIdx - 40)
        const end = Math.min(msg.text.length, firstIdx + keywords[0].length + 80)
        const snippet = (start > 0 ? '...' : '') + msg.text.slice(start, end) + (end < msg.text.length ? '...' : '')

        hits.push({
          chatId: session.chatId,
          messageId: msg.messageId,
          snippet,
          score: keywords.length,
        })
      }

      if (hits.length > 0) {
        groups.push({
          chatId: session.chatId,
          chatTitle: session.title || 'Untitled',
          hits,
        })
      }
    } catch { /* skip corrupt files */ }
  }

  return { ok: true, data: { groups } }
}

async function correctCitation(
  projectId: string,
  chatId: string,
  input: CorrectCitationInput,
): Promise<ApiResult<GetChatSessionOutput>> {
  const dir = getChatsDir(projectId)
  if (!dir) return { ok: false, error: { code: 'NOT_FOUND', message: 'Chats directory not found' } }

  const chatPath = path.join(dir, `${chatId}.json`)
  if (!fs.existsSync(chatPath)) {
    return { ok: false, error: { code: 'NOT_FOUND', message: `Chat ${chatId} not found` } }
  }

  const session = JSON.parse(fs.readFileSync(chatPath, 'utf-8'))
  let found = false

  for (const msg of session.messages ?? []) {
    if (!msg.citations) continue
    for (const c of msg.citations) {
      if (c.citationId === input.citationId) {
        c.resolvedLocation = {
          page: input.page,
          sentenceId: input.sentenceId,
          rects: input.rects,
        }
        c.matchState = 'corrected'
        c.userCorrected = true
        c.correctedAt = new Date().toISOString()
        c.correctedBy = 'user'
        found = true
        break
      }
    }
    if (found) break
  }

  if (!found) {
    return { ok: false, error: { code: 'NOT_FOUND', message: `Citation ${input.citationId} not found` } }
  }

  session.updatedAt = new Date().toISOString()
  fs.writeFileSync(chatPath, JSON.stringify(session, null, 2), 'utf-8')

  return { ok: true, data: { session } }
}

async function regenerate(
  projectId: string,
  chatId: string,
  input: RegenerateChatInput,
): Promise<ApiResult<GetChatSessionOutput>> {
  const dir = getChatsDir(projectId)
  if (!dir) return { ok: false, error: { code: 'NOT_FOUND', message: 'Chats directory not found' } }

  const chatPath = path.join(dir, `${chatId}.json`)
  if (!fs.existsSync(chatPath)) {
    return { ok: false, error: { code: 'NOT_FOUND', message: `Chat ${chatId} not found` } }
  }

  const session = JSON.parse(fs.readFileSync(chatPath, 'utf-8'))
  const msgIdx = session.messages.findIndex((m: any) => m.messageId === input.messageId)
  if (msgIdx === -1) {
    return { ok: false, error: { code: 'NOT_FOUND', message: `Message ${input.messageId} not found` } }
  }

  session.messages = session.messages.slice(0, msgIdx)

  clearChatSession(projectId, chatId)

  const attachmentIds = input.attachmentIds ?? []
  const pendingAtts = findPendingAttachments(dir, attachmentIds)

  let aiAttachments: ChatAIAttachment[] | undefined
  if (attachmentIds.length > 0) {
    aiAttachments = loadAttachmentsForAI(projectId, attachmentIds)
  }

  const now = new Date().toISOString()
  const userMsgNum = session.messages.length + 1
  const userMsg: any = {
    messageId: `msg_${String(userMsgNum).padStart(3, '0')}`,
    role: 'user',
    text: input.newText,
    createdAt: now,
  }
  if (pendingAtts.length > 0) {
    userMsg.attachments = pendingAtts
  }
  session.messages.push(userMsg)

  try {
    const existingMessages = session.messages
      .filter((m: any) => m.role === 'user' || m.role === 'assistant')
      .slice(0, -1)
      .map((m: any) => ({ role: m.role, text: m.text }))

    const aiResponse = await sendChatToAI(projectId, chatId, input.newText, existingMessages, aiAttachments)

    const resolvedCitations = resolveCitations(projectId, aiResponse.citations)
    const citations = resolvedCitations.map((rc, idx) => ({
      citationId: `cite_${chatId}_${String(userMsgNum + 1).padStart(3, '0')}_${String(idx + 1).padStart(2, '0')}`,
      quoteText: rc.quoteText,
      pageHint: rc.pageHint,
      matchState: rc.matchState,
      resolvedLocation: rc.resolvedLocation,
      userCorrected: false,
    }))

    const aiMsgNum = session.messages.length + 1
    session.messages.push({
      messageId: `msg_${String(aiMsgNum).padStart(3, '0')}`,
      role: 'assistant',
      text: aiResponse.answer,
      citations,
      createdAt: new Date().toISOString(),
    })

    if (session.context) {
      session.context.model = aiResponse.model
    }
  } catch (err: any) {
    const aiMsgNum = session.messages.length + 1
    session.messages.push({
      messageId: `msg_${String(aiMsgNum).padStart(3, '0')}`,
      role: 'assistant',
      text: `Error: ${err.message || 'Failed to get AI response'}`,
      citations: [],
      createdAt: new Date().toISOString(),
    })
  }

  session.updatedAt = new Date().toISOString()
  fs.writeFileSync(chatPath, JSON.stringify(session, null, 2), 'utf-8')

  const sessions = readSessions(projectId)
  const idx = sessions.findIndex((s: ChatSessionRecord) => s.chatId === chatId)
  if (idx >= 0) {
    sessions[idx].messageCount = session.messages.length
    sessions[idx].updatedAt = session.updatedAt
    writeSessions(projectId, sessions)
  }

  return { ok: true, data: { session } }
}

async function readAttachment(
  projectId: string,
  storagePath: string,
): Promise<ApiResult<{ filePath: string; mimeType: string }>> {
  console.log('[readAttachment] projectId:', projectId, 'storagePath:', storagePath)
  const dir = getChatsDir(projectId)
  if (!dir) {
    console.error('[readAttachment] chats dir not found for project:', projectId)
    return { ok: false, error: { code: 'NOT_FOUND', message: 'Chats directory not found' } }
  }

  const filePath = path.join(dir, storagePath)
  if (!fs.existsSync(filePath)) {
    console.error('[readAttachment] file not found:', filePath)
    return { ok: false, error: { code: 'NOT_FOUND', message: `Attachment file not found: ${filePath}` } }
  }

  const ext = path.extname(filePath).toLowerCase()
  const mimeMap: Record<string, string> = {
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
    '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
    '.pdf': 'application/pdf', '.txt': 'text/plain',
  }
  const mimeType = mimeMap[ext] || 'application/octet-stream'
  console.log('[readAttachment] OK, returning filePath:', filePath)
  return { ok: true, data: { filePath, mimeType } }
}

async function renameSession(
  projectId: string,
  input: RenameChatInput,
): Promise<ApiResult<void>> {
  const dir = getChatsDir(projectId)
  if (!dir) return { ok: false, error: { code: 'NOT_FOUND', message: 'Chats directory not found' } }

  const sessions = readSessions(projectId)
  const idx = sessions.findIndex((s: ChatSessionRecord) => s.chatId === input.chatId)
  if (idx === -1) return { ok: false, error: { code: 'NOT_FOUND', message: 'Session not found' } }

  sessions[idx].title = input.title
  sessions[idx].updatedAt = new Date().toISOString()
  writeSessions(projectId, sessions)

  const chatPath = path.join(dir, `${input.chatId}.json`)
  if (fs.existsSync(chatPath)) {
    const detail = JSON.parse(fs.readFileSync(chatPath, 'utf-8'))
    detail.title = input.title
    detail.updatedAt = sessions[idx].updatedAt
    fs.writeFileSync(chatPath, JSON.stringify(detail, null, 2), 'utf-8')
  }

  return { ok: true, data: undefined }
}

async function pinSession(
  projectId: string,
  input: PinChatInput,
): Promise<ApiResult<void>> {
  const sessions = readSessions(projectId)
  const idx = sessions.findIndex((s: ChatSessionRecord) => s.chatId === input.chatId)
  if (idx === -1) return { ok: false, error: { code: 'NOT_FOUND', message: 'Session not found' } }

  sessions[idx].pinned = input.pinned
  writeSessions(projectId, sessions)

  return { ok: true, data: undefined }
}

async function deleteSession(
  projectId: string,
  input: DeleteChatInput,
): Promise<ApiResult<void>> {
  const dir = getChatsDir(projectId)
  if (!dir) return { ok: false, error: { code: 'NOT_FOUND', message: 'Chats directory not found' } }

  const sessions = readSessions(projectId)
  const filtered = sessions.filter((s: ChatSessionRecord) => s.chatId !== input.chatId)
  writeSessions(projectId, filtered)

  const chatPath = path.join(dir, `${input.chatId}.json`)
  if (fs.existsSync(chatPath)) {
    fs.unlinkSync(chatPath)
  }

  return { ok: true, data: undefined }
}

async function handleGenerateTitle(
  projectId: string,
  input: GenerateTitleInput,
): Promise<ApiResult<{ title: string }>> {
  try {
    const title = await generateChatTitle(input.userMessage, input.aiResponse)
    const dir = getChatsDir(projectId)
    if (dir) {
      const chatPath = path.join(dir, `${input.chatId}.json`)
      if (fs.existsSync(chatPath)) {
        const session = JSON.parse(fs.readFileSync(chatPath, 'utf-8'))
        session.title = title
        fs.writeFileSync(chatPath, JSON.stringify(session, null, 2), 'utf-8')
      }
      const sessions = readSessions(projectId)
      const idx = sessions.findIndex((s: ChatSessionRecord) => s.chatId === input.chatId)
      if (idx >= 0) {
        sessions[idx].title = title
        writeSessions(projectId, sessions)
      }
    }
    return { ok: true, data: { title } }
  } catch (err: any) {
    console.error('[generateTitle] failed:', err.message)
    return { ok: true, data: { title: input.userMessage.slice(0, 30) } }
  }
}

export const chatsHandlers = {
  [CHANNELS.CHATS_LIST_SESSIONS]: listSessions,
  [CHANNELS.CHATS_CREATE_SESSION]: createSession,
  [CHANNELS.CHATS_GET_SESSION]: getSession,
  [CHANNELS.CHATS_SEND_MESSAGE]: sendMessage,
  [CHANNELS.CHATS_SEARCH_HISTORY]: searchHistory,
  [CHANNELS.CHATS_CORRECT_CITATION]: correctCitation,
  [CHANNELS.CHATS_REGENERATE]: regenerate,
  [CHANNELS.CHATS_UPLOAD_ATTACHMENT]: uploadAttachment,
  [CHANNELS.CHATS_READ_ATTACHMENT]: readAttachment,
  [CHANNELS.CHATS_RENAME_SESSION]: renameSession,
  [CHANNELS.CHATS_PIN_SESSION]: pinSession,
  [CHANNELS.CHATS_DELETE_SESSION]: deleteSession,
  [CHANNELS.CHATS_GENERATE_TITLE]: handleGenerateTitle,
}
