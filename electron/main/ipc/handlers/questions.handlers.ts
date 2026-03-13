import { CHANNELS } from '@shared/contracts/channels'
import type { ApiResult, ProjectId, QuestionId } from '@shared/types/common'
import type { QuestionRecord } from '@shared/types/question'
import type {
  ListQuestionsOutput,
  GetQuestionDetailOutput,
  CreateQuestionInput,
  UpdateQuestionAnswerInput,
  SendChatMessageInput,
  SaveQuestionCaptureInput,
  SaveQuestionCaptureOutput,
} from '@shared/contracts/ipc-types'
import { getSettingsSync } from '../../services/config/settingsService'
import fs from 'fs'
import path from 'path'

function getProjectMeta(projectId: string) {
  const settings = getSettingsSync()
  if (!settings?.internalDataRootDir) return null
  const metaPath = path.join(settings.internalDataRootDir, projectId, 'metadata', 'project.json')
  if (!fs.existsSync(metaPath)) return null
  return JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
}

function getQuestionsFilePath(projectId: string): string | null {
  const settings = getSettingsSync()
  if (!settings?.readingRootDir) return null
  const meta = getProjectMeta(projectId)
  if (!meta) return null
  return path.join(settings.readingRootDir, meta.paths.readingDirRelative, meta.paths.questionsFileName)
}

function getCapturesDir(projectId: string): string | null {
  const settings = getSettingsSync()
  if (!settings?.internalDataRootDir) return null
  return path.join(settings.internalDataRootDir, projectId, 'captures', 'images')
}

async function saveQuestionCapture(projectId: string, input: SaveQuestionCaptureInput): Promise<ApiResult<SaveQuestionCaptureOutput>> {
  try {
    const capturesDir = getCapturesDir(projectId)
    if (!capturesDir) {
      return { ok: false, error: { code: 'NOT_FOUND', message: 'Captures directory not found' } }
    }
    if (!fs.existsSync(capturesDir)) {
      fs.mkdirSync(capturesDir, { recursive: true })
    }
    const existing = fs.readdirSync(capturesDir).filter((f) => f.startsWith('cap_q_') && f.endsWith('.png'))
    const nextNum = existing.length + 1
    const captureId = `cap_q_${String(nextNum).padStart(3, '0')}`
    const capFile = path.join(capturesDir, `${captureId}.png`)
    fs.writeFileSync(capFile, Buffer.from(input.captureBase64, 'base64'))
    return { ok: true, data: { captureId } }
  } catch (error: any) {
    return { ok: false, error: { code: 'CAPTURE_SAVE_ERROR', message: error.message } }
  }
}

function parseQuestionsMarkdown(content: string): QuestionRecord[] {
  const questions: QuestionRecord[] = []
  const blocks = content.split(/\n---\s*\n/)

  for (const block of blocks) {
    const idMatch = block.match(/^id:\s*(.+)$/m)
    if (!idMatch) continue

    const createdAtMatch = block.match(/^createdAt:\s*(.+)$/m)
    const pageRefsMatch = block.match(/^pageRefs:\s*\[([^\]]*)\]$/m)
    const contextTextMatch = block.match(/^contextText:\s*(.*)$/m)
    const questionMatch = block.match(/^question:\s*(.+)$/m)
    const answerMatch = block.match(/^answer:\s*(.*)$/m)

    const imageRefs: string[] = []
    const imgBlock = block.match(/imageRefs:\s*\n((?:\s+-\s+.+\n?)*)/)
    if (imgBlock) {
      const capIdRe = /cap_q_\d{3}/
      const lines = imgBlock[1].split('\n')
      for (const line of lines) {
        const m = line.match(/^\s+-\s+(.+)/)
        if (m) {
          const raw = m[1].trim()
          // 兼容旧数据：若被误拼接到 question（如 "cap_q_008question: 搜索"），提取有效 captureId
          const capMatch = raw.match(capIdRe)
          if (capMatch) imageRefs.push(capMatch[0])
        }
      }
    }

    const pageRefs = pageRefsMatch
      ? pageRefsMatch[1].split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n))
      : []

    let question = questionMatch?.[1]?.trim() ?? ''
    if (!question && imgBlock) {
      // 兼容旧数据：question 可能被拼接到 imageRef 行（如 "  - cap_q_008question: 搜索"）
      const fallbackMatch = block.match(/cap_q_\d{3}question:\s*(.+?)(?:\n|$)/)
      if (fallbackMatch) question = fallbackMatch[1].trim()
    }

    questions.push({
      id: idMatch[1].trim(),
      createdAt: createdAtMatch?.[1]?.trim() ?? new Date().toISOString(),
      pageRefs,
      imageRefs,
      contextText: contextTextMatch?.[1]?.trim() || undefined,
      question,
      answer: answerMatch?.[1]?.trim() ?? '',
    })
  }
  return questions
}

async function listQuestions(projectId: string): Promise<ApiResult<ListQuestionsOutput>> {
  try {
    const filePath = getQuestionsFilePath(projectId)
    if (!filePath || !fs.existsSync(filePath)) {
      return { ok: true, data: { items: [] } }
    }
    const content = fs.readFileSync(filePath, 'utf-8')
    const records = parseQuestionsMarkdown(content)
    const items = records.map(r => ({
      id: r.id,
      title: r.question.length > 60 ? r.question.substring(0, 60) + '...' : r.question,
      createdAt: r.createdAt,
      pageRefs: r.pageRefs,
      imageCount: r.imageRefs.length,
      hasAnswer: r.answer.trim().length > 0,
      answerStatus: r.answer.trim().length > 0 ? 'answered' as const : 'pending' as const,
    }))
    return { ok: true, data: { items } }
  } catch (error: any) {
    return { ok: false, error: { code: 'QUESTIONS_READ_ERROR', message: error.message } }
  }
}

async function getQuestionDetail(projectId: string, questionId: string): Promise<ApiResult<GetQuestionDetailOutput>> {
  try {
    const filePath = getQuestionsFilePath(projectId)
    if (!filePath || !fs.existsSync(filePath)) {
      return { ok: false, error: { code: 'NOT_FOUND', message: 'Questions file not found' } }
    }
    const content = fs.readFileSync(filePath, 'utf-8')
    const records = parseQuestionsMarkdown(content)
    const question = records.find(r => r.id === questionId)
    if (!question) {
      return { ok: false, error: { code: 'NOT_FOUND', message: `Question ${questionId} not found` } }
    }

    const imageDataUrls: string[] = []
    const capturesDir = getCapturesDir(projectId)
    if (capturesDir && fs.existsSync(capturesDir) && question.imageRefs.length > 0) {
      for (const capId of question.imageRefs) {
        const capFile = path.join(capturesDir, `${capId}.png`)
        if (fs.existsSync(capFile)) {
          const buf = fs.readFileSync(capFile)
          imageDataUrls.push(`data:image/png;base64,${buf.toString('base64')}`)
        }
      }
    }

    return { ok: true, data: { question, captures: [], imageDataUrls } }
  } catch (error: any) {
    return { ok: false, error: { code: 'QUESTIONS_READ_ERROR', message: error.message } }
  }
}

async function createQuestion(projectId: string, input: CreateQuestionInput): Promise<ApiResult<QuestionRecord>> {
  try {
    const filePath = getQuestionsFilePath(projectId)
    if (!filePath) {
      return { ok: false, error: { code: 'NOT_FOUND', message: 'Questions file not found' } }
    }

    const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf-8') : '# Questions\n\n'
    const records = parseQuestionsMarkdown(existing)
    const nextNum = records.length + 1
    const id = `q_${String(nextNum).padStart(3, '0')}`
    const now = new Date().toISOString()

    const imageRefsStr = input.imageRefs.length > 0
      ? `\nimageRefs:\n${input.imageRefs.map(r => `  - ${r}`).join('\n')}\n`
      : '\nimageRefs:\n'
    const contextTextStr = input.contextText ? `\ncontextText: ${input.contextText.replace(/\n/g, ' ')}\n` : ''

    const entry = `\n## 问题 ${String(nextNum).padStart(3, '0')}\n\nid: ${id}\ncreatedAt: ${now}\npageRefs: [${input.pageRefs.join(', ')}]${imageRefsStr}${contextTextStr}question: ${input.question}\nanswer: \n\n---\n`

    fs.appendFileSync(filePath, entry, 'utf-8')

    const record: QuestionRecord = {
      id,
      createdAt: now,
      pageRefs: input.pageRefs,
      imageRefs: input.imageRefs,
      contextText: input.contextText,
      question: input.question,
      answer: '',
    }
    return { ok: true, data: record }
  } catch (error: any) {
    return { ok: false, error: { code: 'QUESTIONS_WRITE_ERROR', message: error.message } }
  }
}

async function updateQuestionAnswer(projectId: string, input: UpdateQuestionAnswerInput): Promise<ApiResult<QuestionRecord>> {
  try {
    const filePath = getQuestionsFilePath(projectId)
    if (!filePath || !fs.existsSync(filePath)) {
      return { ok: false, error: { code: 'NOT_FOUND', message: 'Questions file not found' } }
    }

    let content = fs.readFileSync(filePath, 'utf-8')
    const answerPattern = new RegExp(`(id:\\s*${input.questionId}[\\s\\S]*?answer:\\s*)(.*)`, 'm')
    if (!answerPattern.test(content)) {
      return { ok: false, error: { code: 'NOT_FOUND', message: `Question ${input.questionId} not found` } }
    }
    content = content.replace(answerPattern, `$1${input.answer}`)
    fs.writeFileSync(filePath, content, 'utf-8')

    const records = parseQuestionsMarkdown(content)
    const updated = records.find(r => r.id === input.questionId)
    if (!updated) {
      return { ok: false, error: { code: 'NOT_FOUND', message: 'Question not found after update' } }
    }
    return { ok: true, data: updated }
  } catch (error: any) {
    return { ok: false, error: { code: 'QUESTIONS_WRITE_ERROR', message: error.message } }
  }
}

async function deleteQuestion(projectId: string, questionId: string): Promise<ApiResult<void>> {
  try {
    const filePath = getQuestionsFilePath(projectId)
    if (!filePath || !fs.existsSync(filePath)) {
      return { ok: false, error: { code: 'NOT_FOUND', message: 'Questions file not found' } }
    }

    const content = fs.readFileSync(filePath, 'utf-8')
    const blocks = content.split(/\n---\s*\n/)
    const remaining = blocks.filter((block) => {
      const idMatch = block.match(/^id:\s*(.+)$/m)
      if (!idMatch) return true
      return idMatch[1].trim() !== questionId
    })

    if (remaining.length === blocks.length) {
      return { ok: false, error: { code: 'NOT_FOUND', message: `Question ${questionId} not found` } }
    }

    const trimmed = remaining.map((b) => b.trim()).filter(Boolean)
    let newContent = trimmed.join('\n---\n')
    if (!trimmed.length || !newContent.startsWith('#')) {
      newContent = '# Questions\n\n' + (trimmed.length ? newContent : '')
    }
    fs.writeFileSync(filePath, newContent, 'utf-8')

    const question = parseQuestionsMarkdown(content).find((r) => r.id === questionId)
    if (question?.imageRefs?.length && question.imageRefs.length > 0) {
      const capturesDir = getCapturesDir(projectId)
      if (capturesDir && fs.existsSync(capturesDir)) {
        for (const capId of question.imageRefs) {
          const capFile = path.join(capturesDir, `${capId}.png`)
          if (fs.existsSync(capFile)) fs.unlinkSync(capFile)
        }
      }
    }

    return { ok: true, data: undefined }
  } catch (error: any) {
    return { ok: false, error: { code: 'QUESTIONS_WRITE_ERROR', message: error.message } }
  }
}

async function sendQuestionToChat(projectId: string, questionId: string): Promise<ApiResult<SendChatMessageInput>> {
  try {
    const filePath = getQuestionsFilePath(projectId)
    if (!filePath || !fs.existsSync(filePath)) {
      return { ok: false, error: { code: 'NOT_FOUND', message: 'Questions file not found' } }
    }
    const content = fs.readFileSync(filePath, 'utf-8')
    const records = parseQuestionsMarkdown(content)
    const question = records.find(r => r.id === questionId)
    if (!question) {
      return { ok: false, error: { code: 'NOT_FOUND', message: `Question ${questionId} not found` } }
    }
    return { ok: true, data: { text: question.question, linkedQuestionId: questionId } }
  } catch (error: any) {
    return { ok: false, error: { code: 'READ_ERROR', message: error.message } }
  }
}

export const questionsHandlers = {
  [CHANNELS.QUESTIONS_LIST]: listQuestions,
  [CHANNELS.QUESTIONS_GET_DETAIL]: getQuestionDetail,
  [CHANNELS.QUESTIONS_CREATE]: createQuestion,
  [CHANNELS.QUESTIONS_UPDATE_ANSWER]: updateQuestionAnswer,
  [CHANNELS.QUESTIONS_DELETE]: deleteQuestion,
  [CHANNELS.QUESTIONS_SEND_TO_CHAT]: sendQuestionToChat,
  [CHANNELS.QUESTIONS_SAVE_CAPTURE]: saveQuestionCapture,
}
