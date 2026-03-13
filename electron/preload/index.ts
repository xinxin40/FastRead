import { contextBridge, ipcRenderer } from 'electron'
import { CHANNELS } from '@shared/contracts/channels'
import type { FastreadAPI } from '@shared/contracts/api'
import fs from 'fs'
import path from 'path'
import os from 'os'

const settingsApi: FastreadAPI['settings'] = {
  getSettings: () => ipcRenderer.invoke(CHANNELS.SETTINGS_GET),
  saveSettings: (input) => ipcRenderer.invoke(CHANNELS.SETTINGS_SAVE, input),
  validateSettings: (input) => ipcRenderer.invoke(CHANNELS.SETTINGS_VALIDATE, input),
}

const libraryApi: FastreadAPI['library'] = {
  listProjects: () => ipcRenderer.invoke(CHANNELS.LIBRARY_LIST),
  searchProjects: (query) => ipcRenderer.invoke(CHANNELS.LIBRARY_SEARCH, query),
  importFromArxiv: (input) => ipcRenderer.invoke(CHANNELS.LIBRARY_IMPORT_ARXIV, input),
}

const projectApi: FastreadAPI['project'] = {
  getProject: (projectId) => ipcRenderer.invoke(CHANNELS.PROJECT_GET, projectId),
  openProject: (projectId) => ipcRenderer.invoke(CHANNELS.PROJECT_OPEN, projectId),
  getPdfPath: (projectId) => ipcRenderer.invoke(CHANNELS.PROJECT_GET_PDF_PATH, projectId),
}

const questionsApi: FastreadAPI['questions'] = {
  listQuestions: (projectId) => ipcRenderer.invoke(CHANNELS.QUESTIONS_LIST, projectId),
  getQuestionDetail: (projectId, questionId) =>
    ipcRenderer.invoke(CHANNELS.QUESTIONS_GET_DETAIL, projectId, questionId),
  createQuestion: (projectId, input) =>
    ipcRenderer.invoke(CHANNELS.QUESTIONS_CREATE, projectId, input),
  updateQuestionAnswer: (projectId, input) =>
    ipcRenderer.invoke(CHANNELS.QUESTIONS_UPDATE_ANSWER, projectId, input),
  deleteQuestion: (projectId, questionId) =>
    ipcRenderer.invoke(CHANNELS.QUESTIONS_DELETE, projectId, questionId),
  sendQuestionToChat: (projectId, questionId) =>
    ipcRenderer.invoke(CHANNELS.QUESTIONS_SEND_TO_CHAT, projectId, questionId),
  saveQuestionCapture: (projectId, input) =>
    ipcRenderer.invoke(CHANNELS.QUESTIONS_SAVE_CAPTURE, projectId, input),
  onQuestionsFileChanged: (callback) => {
    const handler = (_event: any, payload: any) => callback(payload)
    ipcRenderer.on(CHANNELS.EVENT_QUESTIONS_CHANGED, handler)
    return () => ipcRenderer.removeListener(CHANNELS.EVENT_QUESTIONS_CHANGED, handler)
  },
}

const annotationsApi: FastreadAPI['annotations'] = {
  getAnnotationGroups: (projectId) =>
    ipcRenderer.invoke(CHANNELS.ANNOTATIONS_GET_GROUPS, projectId),
  startAnnotationSession: (projectId) =>
    ipcRenderer.invoke(CHANNELS.ANNOTATIONS_START_SESSION, projectId),
  addRect: (projectId, input) =>
    ipcRenderer.invoke(CHANNELS.ANNOTATIONS_ADD_RECT, projectId, input),
  nextGroup: (projectId) => ipcRenderer.invoke(CHANNELS.ANNOTATIONS_NEXT_GROUP, projectId),
  undoCurrentSession: (projectId) =>
    ipcRenderer.invoke(CHANNELS.ANNOTATIONS_UNDO, projectId),
  deleteLastGroup: (projectId) =>
    ipcRenderer.invoke(CHANNELS.ANNOTATIONS_DELETE_LAST, projectId),
  clearAll: (projectId) =>
    ipcRenderer.invoke(CHANNELS.ANNOTATIONS_CLEAR_ALL, projectId),
  translateNew: (projectId) =>
    ipcRenderer.invoke(CHANNELS.ANNOTATIONS_TRANSLATE_NEW, projectId),
  translateAll: (projectId) =>
    ipcRenderer.invoke(CHANNELS.ANNOTATIONS_TRANSLATE_ALL, projectId),
  clearSession: (projectId) =>
    ipcRenderer.invoke(CHANNELS.ANNOTATIONS_CLEAR_SESSION, projectId),
  onTranslationChunk: (callback) => {
    const handler = (_event: any, payload: any) => callback(payload)
    ipcRenderer.on(CHANNELS.EVENT_TRANSLATION_CHUNK, handler)
    return () => ipcRenderer.removeListener(CHANNELS.EVENT_TRANSLATION_CHUNK, handler)
  },
}

const chatsApi: FastreadAPI['chats'] = {
  listSessions: (projectId) => ipcRenderer.invoke(CHANNELS.CHATS_LIST_SESSIONS, projectId),
  createSession: (projectId) =>
    ipcRenderer.invoke(CHANNELS.CHATS_CREATE_SESSION, projectId),
  getSession: (projectId, chatId) =>
    ipcRenderer.invoke(CHANNELS.CHATS_GET_SESSION, projectId, chatId),
  sendMessage: (projectId, chatId, input) =>
    ipcRenderer.invoke(CHANNELS.CHATS_SEND_MESSAGE, projectId, chatId, input),
  searchHistory: (projectId, input) =>
    ipcRenderer.invoke(CHANNELS.CHATS_SEARCH_HISTORY, projectId, input),
  correctCitation: (projectId, chatId, input) =>
    ipcRenderer.invoke(CHANNELS.CHATS_CORRECT_CITATION, projectId, chatId, input),
  regenerate: (projectId, chatId, input) =>
    ipcRenderer.invoke(CHANNELS.CHATS_REGENERATE, projectId, chatId, input),
  uploadAttachment: async (projectId, chatId, input) => {
    const tmpName = `fastread-${Date.now()}-${Math.random().toString(36).slice(2)}.tmp`
    const tmpPath = path.join(os.tmpdir(), tmpName)
    fs.writeFileSync(tmpPath, Buffer.from(input.base64, 'base64'))
    return ipcRenderer.invoke(CHANNELS.CHATS_UPLOAD_ATTACHMENT, projectId, chatId, {
      fileName: input.fileName,
      mimeType: input.mimeType,
      tmpPath,
    })
  },
  readAttachment: async (projectId, storagePath) => {
    const result = await ipcRenderer.invoke(CHANNELS.CHATS_READ_ATTACHMENT, projectId, storagePath)
    if (result && result.ok && result.data) {
      try {
        const buffer = fs.readFileSync(result.data.filePath)
        const dataUrl = `data:${result.data.mimeType};base64,${buffer.toString('base64')}`
        return { ok: true, data: { dataUrl } }
      } catch (err) {
        return { ok: false, error: { code: 'IO_ERROR', message: `Failed to read file: ${err}` } }
      }
    }
    return result
  },
  renameSession: (projectId, input) =>
    ipcRenderer.invoke(CHANNELS.CHATS_RENAME_SESSION, projectId, input),
  pinSession: (projectId, input) =>
    ipcRenderer.invoke(CHANNELS.CHATS_PIN_SESSION, projectId, input),
  deleteSession: (projectId, input) =>
    ipcRenderer.invoke(CHANNELS.CHATS_DELETE_SESSION, projectId, input),
  generateTitle: (projectId, input) =>
    ipcRenderer.invoke(CHANNELS.CHATS_GENERATE_TITLE, projectId, input),
  onChatChunk: (callback) => {
    const handler = (_event: any, payload: any) => callback(payload)
    ipcRenderer.on(CHANNELS.EVENT_CHAT_CHUNK, handler)
    return () => ipcRenderer.removeListener(CHANNELS.EVENT_CHAT_CHUNK, handler)
  },
}

const summaryApi: FastreadAPI['summary'] = {
  getSummary: (projectId) => ipcRenderer.invoke(CHANNELS.SUMMARY_GET, projectId),
  generateSummary: (projectId) => ipcRenderer.invoke(CHANNELS.SUMMARY_GENERATE, projectId),
}

const searchApi: FastreadAPI['search'] = {
  searchInPaper: (projectId, input) =>
    ipcRenderer.invoke(CHANNELS.SEARCH_PAPER, projectId, input),
  jumpToCitation: (projectId, citationId) =>
    ipcRenderer.invoke(CHANNELS.SEARCH_JUMP_CITATION, projectId, citationId),
}

const api: FastreadAPI = {
  settings: settingsApi,
  library: libraryApi,
  project: projectApi,
  questions: questionsApi,
  annotations: annotationsApi,
  chats: chatsApi,
  summary: summaryApi,
  search: searchApi,
}

contextBridge.exposeInMainWorld('fastreadAPI', api)
