import { useEffect, useState, useRef, useCallback } from 'react'
import { Button, EmptyState, type DragHandleProps } from '@/shared/ui'
import { unwrapResult, getApi } from '@/shared/api/client'
import { MarkdownContent } from '@/shared/components/MarkdownContent'
import type { ChatSessionRecord, ChatSessionDetailRecord, ChatMessageRecord, ChatAttachment } from '@shared/types/chat'
import { useReaderWorkspaceStore } from '@/app/store/useReaderWorkspaceStore'

interface ChatPanelProps {
  projectId: string
  dragHandleProps?: DragHandleProps
}

interface PendingAttachment {
  fileName: string
  mimeType: string
  base64: string
  previewUrl?: string
  attachmentId?: string
  uploaded?: boolean
}

async function readFileAsAttachment(file: File): Promise<PendingAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = reader.result as string
      const base64 = dataUrl.split(',')[1]
      resolve({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64,
        previewUrl: file.type.startsWith('image/') ? dataUrl : undefined,
      })
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

// ── Lightbox ──────────────────────────────────────────────
function Lightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[999] bg-white/95 flex flex-col cursor-zoom-out"
      onClick={onClose}
    >
      <div className="flex items-center gap-3 h-12 px-4 shrink-0" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-100 transition-colors">
          <span className="material-symbols-outlined text-xl text-slate-600">arrow_back</span>
        </button>
        <span className="material-symbols-outlined text-lg text-slate-400">image</span>
        <span className="text-sm text-slate-600 truncate">{alt}</span>
      </div>
      <div className="flex-1 flex items-center justify-center">
        <img
          src={src} alt={alt}
          className="max-w-[70vw] max-h-[70vh] object-contain rounded-lg shadow-lg"
          onClick={(e) => e.stopPropagation()}
        />
      </div>
    </div>
  )
}

// ── Attachment image loader (from disk via IPC) ───────────
function AttachmentImage({
  projectId,
  attachment,
  className,
  onClick,
}: {
  projectId: string
  attachment: ChatAttachment
  className?: string
  onClick?: () => void
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (attachment.type !== 'image') return
    let cancelled = false
    setFailed(false)
    unwrapResult(getApi().chats.readAttachment(projectId, attachment.storagePath))
      .then((res) => { if (!cancelled) setDataUrl(res.dataUrl) })
      .catch((err) => {
        console.error('[AttachmentImage] Failed to load:', attachment.storagePath, err)
        if (!cancelled) setFailed(true)
      })
    return () => { cancelled = true }
  }, [projectId, attachment.storagePath, attachment.type])

  if (attachment.type !== 'image' || failed || !dataUrl) {
    return (
      <div className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-white/20 text-xs ${className ?? ''}`}>
        <span className="material-symbols-outlined text-sm">{failed ? 'broken_image' : 'description'}</span>
        <span className="truncate max-w-[120px]">{attachment.fileName}</span>
      </div>
    )
  }

  return (
    <img
      src={dataUrl}
      alt={attachment.fileName}
      className={`rounded-lg object-cover cursor-pointer hover:opacity-90 transition-opacity ${className ?? ''}`}
      onClick={onClick}
    />
  )
}

// ── Message attachments (in sent messages) ────────────────
function MessageAttachments({
  attachments, projectId, imageCache,
}: { attachments: ChatAttachment[]; projectId: string; imageCache: Map<string, string> }) {
  const [lightboxSrc, setLightboxSrc] = useState<{ src: string; alt: string } | null>(null)
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({})
  const [failedIds, setFailedIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    const images = attachments.filter(a => a.type === 'image')
    if (images.length === 0) return
    let cancelled = false
    for (const img of images) {
      const cached = imageCache.get(img.attachmentId)
      if (cached) {
        if (!cancelled) setImageUrls(prev => ({ ...prev, [img.attachmentId]: cached }))
        continue
      }
      unwrapResult(getApi().chats.readAttachment(projectId, img.storagePath))
        .then((res) => {
          if (!cancelled) {
            imageCache.set(img.attachmentId, res.dataUrl)
            setImageUrls(prev => ({ ...prev, [img.attachmentId]: res.dataUrl }))
          }
        })
        .catch((err) => {
          console.error('[MessageAttachments] Failed to load:', img.storagePath, err)
          if (!cancelled) setFailedIds(prev => new Set(prev).add(img.attachmentId))
        })
    }
    return () => { cancelled = true }
  }, [attachments, projectId, imageCache])

  if (!attachments || attachments.length === 0) return null

  return (
    <>
      {lightboxSrc && (
        <Lightbox src={lightboxSrc.src} alt={lightboxSrc.alt} onClose={() => setLightboxSrc(null)} />
      )}
      <div className="flex flex-wrap gap-2 mb-2">
        {attachments.map((att) => {
          if (att.type === 'image') {
            const url = imageUrls[att.attachmentId]
            const failed = failedIds.has(att.attachmentId)
            if (url) {
              return (
                <img
                  key={att.attachmentId}
                  src={url}
                  alt={att.fileName}
                  className="w-[120px] h-[120px] rounded-lg object-cover cursor-pointer hover:brightness-90 transition"
                  onClick={() => setLightboxSrc({ src: url, alt: att.fileName })}
                />
              )
            }
            if (failed) {
              return (
                <div key={att.attachmentId} className="w-[120px] h-[120px] rounded-lg bg-white/20 flex items-center justify-center">
                  <span className="material-symbols-outlined text-2xl text-white/60">broken_image</span>
                </div>
              )
            }
            return (
              <div key={att.attachmentId} className="w-[120px] h-[120px] rounded-lg bg-white/30 animate-pulse flex items-center justify-center">
                <span className="material-symbols-outlined text-white/60 text-lg">image</span>
              </div>
            )
          }
          return (
            <div key={att.attachmentId} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/20 text-xs">
              <span className="material-symbols-outlined text-sm">description</span>
              <span className="truncate max-w-[120px]">{att.fileName}</span>
            </div>
          )
        })}
      </div>
    </>
  )
}

// ── Assistant message ─────────────────────────────────────
function AssistantMessage({ msg, projectId }: { msg: ChatMessageRecord; projectId: string }) {
  const { setScrollToPage, setCitationHighlight } = useReaderWorkspaceStore()

  const handleCitationClick = useCallback(async (index: number) => {
    const citation = msg.citations?.[index]
    if (!citation || citation.matchState === 'unresolved') return
    try {
      const target = await unwrapResult(
        getApi().search.jumpToCitation(projectId, citation.citationId),
      )
      setScrollToPage(target.page)
      setCitationHighlight(target.page, target.rects)
      setTimeout(() => setCitationHighlight(undefined, []), 4000)
    } catch { /* ignore */ }
  }, [msg.citations, projectId, setScrollToPage, setCitationHighlight])

  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] min-w-0 overflow-hidden rounded-2xl px-4 py-2.5 bg-slate-100 text-slate-800 rounded-bl-md">
        <div className="text-sm font-[450]">
          <MarkdownContent
            content={msg.text}
            citations={msg.citations}
            onCitationClick={handleCitationClick}
          />
        </div>
      </div>
    </div>
  )
}

// ── User message ──────────────────────────────────────────
function UserMessage({
  msg, isLastUser, sending, onEdit, projectId, imageCache,
}: {
  msg: ChatMessageRecord; isLastUser: boolean; sending: boolean
  onEdit: (msg: ChatMessageRecord) => void; projectId: string; imageCache: Map<string, string>
}) {
  return (
    <div className="flex justify-end group">
      <div className="max-w-[85%] rounded-2xl px-4 py-2.5 bg-primary text-white rounded-br-md relative">
        {msg.attachments && msg.attachments.length > 0 && (
          <MessageAttachments attachments={msg.attachments} projectId={projectId} imageCache={imageCache} />
        )}
        <p className="text-sm font-[450] whitespace-pre-wrap">{msg.text}</p>
        {isLastUser && !sending && !msg.messageId.startsWith('temp_') && (
          <button
            onClick={() => onEdit(msg)}
            className="absolute -left-11 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-all w-9 h-9 rounded-full bg-slate-50 hover:bg-slate-200 flex items-center justify-center"
            title="Edit and regenerate"
          >
            <span className="material-symbols-outlined text-[20px] text-slate-600">edit</span>
          </button>
        )}
      </div>
    </div>
  )
}

// ── Streaming bubble ──────────────────────────────────────
function isStreamPastAnswer(raw: string): boolean {
  return /"\s*,\s*"citations"\s*:\s*\[/.test(raw)
}

function extractTitleFromStream(raw: string): string | null {
  const match = raw.match(/"title"\s*:\s*"([^"]*)"/)
  return match ? match[1].trim() : null
}

function extractAnswerFromStream(raw: string): string {
  const match = raw.match(/"answer"\s*:\s*"/)
  if (!match || match.index === undefined) return ''
  const startIdx = match.index + match[0].length
  let content = raw.slice(startIdx)
  const citIdx = content.search(/"\s*,\s*"citations"\s*:\s*\[/)
  if (citIdx !== -1) {
    content = content.slice(0, citIdx)
  } else {
    content = content.replace(/"\s*,?\s*\}\s*$/, '').replace(/"\s*$/, '')
  }
  return content
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\')
}

function StreamingBubble({ text, done }: { text: string; done?: boolean }) {
  const displayText = text ? extractAnswerFromStream(text) : ''
  const answerComplete = done || isStreamPastAnswer(text)
  if (!text) {
    return (
      <div className="flex justify-start">
        <div className="max-w-[85%] rounded-2xl px-4 py-3 bg-slate-100 rounded-bl-md">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <span className="material-symbols-outlined text-base animate-spin">progress_activity</span>
            Thinking...
          </div>
        </div>
      </div>
    )
  }
  if (!displayText) {
    return (
      <div className="flex justify-start">
        <div className="max-w-[85%] rounded-2xl px-4 py-3 bg-slate-100 rounded-bl-md">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <span className="material-symbols-outlined text-base animate-spin">progress_activity</span>
            Reading paper...
          </div>
        </div>
      </div>
    )
  }
  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] min-w-0 overflow-hidden rounded-2xl px-4 py-2.5 bg-slate-100 text-slate-800 rounded-bl-md">
        <div className="text-sm font-[450]">
          <MarkdownContent content={displayText} />
          {!answerComplete && (
            <span className="inline-block w-1.5 h-4 bg-primary/60 animate-pulse ml-0.5 align-middle rounded-sm" />
          )}
        </div>
      </div>
    </div>
  )
}

// ── Pending attachment preview bar ────────────────────────
function PendingAttachmentBar({
  attachments, onRemove, onPreview,
}: {
  attachments: PendingAttachment[]
  onRemove: (idx: number) => void
  onPreview: (src: string, alt: string) => void
}) {
  if (attachments.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2 px-3 pt-3 pb-1">
      {attachments.map((att, i) => (
        <div key={i} className="relative group">
          {att.previewUrl ? (
            <div
              className="w-16 h-16 rounded-lg overflow-hidden cursor-pointer border border-slate-200 hover:border-primary transition-colors shrink-0"
              onClick={() => att.previewUrl && onPreview(att.previewUrl, att.fileName)}
            >
              <img src={att.previewUrl} alt={att.fileName} className="w-full h-full object-cover" />
            </div>
          ) : (
            <div className="w-16 h-16 rounded-lg border border-slate-200 bg-slate-50 flex flex-col items-center justify-center cursor-default shrink-0">
              <span className="material-symbols-outlined text-xl text-slate-400">description</span>
              <span className="text-[9px] text-slate-500 truncate max-w-[56px] mt-0.5">{att.fileName.split('.').pop()}</span>
            </div>
          )}
          <button
            onClick={() => onRemove(i)}
            className="absolute -top-1.5 -right-0.5 w-5 h-5 rounded-full bg-slate-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-sm z-20"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 12 }}>close</span>
          </button>
        </div>
      ))}
    </div>
  )
}

// ── Edit box (for regenerate) ─────────────────────────────
interface EditAttachment {
  attachmentId?: string
  fileName: string
  mimeType: string
  isExisting: boolean
  pendingBase64?: string
}

function EditBox({
  initialText, initialAttachments, projectId, chatId, onConfirm, onCancel, imageCache,
}: {
  initialText: string; initialAttachments: ChatAttachment[]
  projectId: string; chatId: string
  onConfirm: (text: string, attachmentIds: string[]) => void
  onCancel: () => void
  imageCache: Map<string, string>
}) {
  const [text, setText] = useState(initialText)
  const [attachments, setAttachments] = useState<EditAttachment[]>(
    initialAttachments.map((a) => ({
      attachmentId: a.attachmentId,
      fileName: a.fileName,
      mimeType: a.mimeType,
      isExisting: true,
    })),
  )
  const [uploading, setUploading] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    textareaRef.current?.focus()
    textareaRef.current?.select()
  }, [])

  const collectIds = async (): Promise<string[]> => {
    const ids: string[] = []
    for (const att of attachments) {
      if (att.isExisting && att.attachmentId) {
        ids.push(att.attachmentId)
      } else if (att.pendingBase64) {
        setUploading(true)
        try {
          const res = await unwrapResult(
            getApi().chats.uploadAttachment(projectId, chatId, {
              fileName: att.fileName, mimeType: att.mimeType, base64: att.pendingBase64,
            }),
          )
          ids.push(res.attachment.attachmentId)
          const cacheUrl = `data:${att.mimeType};base64,${att.pendingBase64}`
          imageCache.set(res.attachment.attachmentId, cacheUrl)
        } catch (err) {
          console.error('[EditBox] upload failed:', err)
        }
      }
    }
    setUploading(false)
    return ids
  }

  const handleConfirm = async () => {
    if (!text.trim()) return
    const ids = await collectIds()
    onConfirm(text.trim(), ids)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleConfirm()
    }
    if (e.key === 'Escape') onCancel()
  }

  const handlePaste = async (e: React.ClipboardEvent) => {
    const files = Array.from(e.clipboardData.files).filter(f => f.type.startsWith('image/'))
    if (files.length === 0) return
    e.preventDefault()
    const newAtts = await Promise.all(files.map(async (f) => {
      const pa = await readFileAsAttachment(f)
      return { fileName: pa.fileName, mimeType: pa.mimeType, isExisting: false, pendingBase64: pa.base64 } as EditAttachment
    }))
    setAttachments(prev => [...prev, ...newAtts])
  }

  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] w-full rounded-2xl bg-primary/10 border border-primary/30 p-3">
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2">
            {attachments.map((att, i) => (
              <div key={i} className="flex items-center gap-1 px-2 py-1 rounded bg-white text-xs group relative">
                <span className="material-symbols-outlined text-sm text-slate-500">
                  {att.mimeType.startsWith('image/') ? 'image' : 'description'}
                </span>
                <span className="truncate max-w-[80px]">{att.fileName}</span>
                <button
                  onClick={() => setAttachments(prev => prev.filter((_, j) => j !== i))}
                  className="ml-1 text-slate-400 hover:text-red-500"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 12 }}>close</span>
                </button>
              </div>
            ))}
          </div>
        )}
        <textarea
          ref={textareaRef}
          className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 min-h-[60px] max-h-[120px]"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
        />
        <div className="flex justify-end gap-2 mt-2">
          <button onClick={onCancel} className="px-3 py-1 text-xs rounded-lg text-slate-600 hover:bg-slate-200 transition-colors" disabled={uploading}>
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            className="px-3 py-1 text-xs rounded-lg bg-primary text-white hover:bg-primary/90 transition-colors"
            disabled={!text.trim() || uploading}
          >
            {uploading ? 'Uploading...' : 'Regenerate'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Main ChatPanel ────────────────────────────────────────
export function ChatPanel({ projectId, dragHandleProps }: ChatPanelProps) {
  const [sessions, setSessions] = useState<ChatSessionRecord[]>([])
  const [activeChatId, setActiveChatId] = useState<string | null>(null)
  const [activeSession, setActiveSession] = useState<ChatSessionDetailRecord | null>(null)
  const [inputText, setInputText] = useState('')
  const [sendingChatIds, setSendingChatIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(false)
  const [streamingText, setStreamingText] = useState('')
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([])
  const [dragging, setDragging] = useState(false)
  const [editingMessage, setEditingMessage] = useState<ChatMessageRecord | null>(null)
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true)
  const [newlyAddedChatId, setNewlyAddedChatId] = useState<string | null>(null)
  const [streamDone, setStreamDone] = useState(false)
  const [unreadChatIds, setUnreadChatIds] = useState<Set<string>>(new Set())
  const streamingDataRef = useRef<Map<string, { text: string; done: boolean; titleExtracted: boolean; session?: ChatSessionDetailRecord | null }>>(new Map())
  const activeChatIdRef = useRef<string | null>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const shouldScrollOnLoadRef = useRef(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const dragCounterRef = useRef(0)
  const imageCacheRef = useRef<Map<string, string>>(new Map())
  const { pendingQuestionDraft, setPendingQuestionDraft, chatPrefill, setChatPrefill } = useReaderWorkspaceStore()

  const scrollToBottom = useCallback((smooth = true) => {
    const el = scrollContainerRef.current
    if (!el) return
    if (smooth) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    } else {
      el.scrollTop = el.scrollHeight
    }
  }, [])

  const sending = activeChatId ? sendingChatIds.has(activeChatId) : false

  useEffect(() => {
    activeChatIdRef.current = activeChatId
    if (activeChatId) {
      const data = streamingDataRef.current.get(activeChatId)
      if (data) {
        setStreamingText(data.text)
        setStreamDone(data.done)
      } else {
        setStreamingText('')
        setStreamDone(false)
      }
      setUnreadChatIds((prev) => {
        if (!prev.has(activeChatId)) return prev
        const next = new Set(prev)
        next.delete(activeChatId)
        return next
      })
    } else {
      setStreamingText('')
      setStreamDone(false)
    }
  }, [activeChatId])

  useEffect(() => { loadSessions() }, [projectId])

  useEffect(() => {
    if (pendingQuestionDraft) {
      setInputText(pendingQuestionDraft)
      setPendingQuestionDraft(undefined)
    }
  }, [pendingQuestionDraft])

  useEffect(() => {
    if (!chatPrefill) return
    setActiveChatId('__new__')
    setActiveSession(null)
    setInputText(chatPrefill.text)
    setStreamingText('')
    setStreamDone(false)
    setEditingMessage(null)
    if (chatPrefill.imageDataUrls?.length) {
      const atts: PendingAttachment[] = chatPrefill.imageDataUrls.map((dataUrl, i) => {
        const [header, base64] = dataUrl.split(',')
        const mimeType = header?.match(/data:([^;]+)/)?.[1] || 'image/png'
        return {
          fileName: `question-ref-${i + 1}.png`,
          mimeType,
          base64: base64 || '',
          previewUrl: dataUrl,
        }
      })
      setPendingAttachments(atts)
    } else {
      setPendingAttachments([])
    }
    setChatPrefill(null)
  }, [chatPrefill, setChatPrefill])

  const lastMessageCountRef = useRef(0)
  useEffect(() => {
    const msgs = activeSession?.messages ?? []
    const prevCount = lastMessageCountRef.current
    lastMessageCountRef.current = msgs.length
    if (shouldScrollOnLoadRef.current) {
      shouldScrollOnLoadRef.current = false
      requestAnimationFrame(() => scrollToBottom(false))
      return
    }
    if (msgs.length > prevCount) {
      const lastMsg = msgs[msgs.length - 1]
      if (lastMsg?.role === 'user') scrollToBottom(true)
    }
  }, [activeSession?.messages])

  useEffect(() => {
    if (streamingText && !isStreamPastAnswer(streamingText)) scrollToBottom(false)
  }, [streamingText])

  useEffect(() => {
    const unsubscribe = getApi().chats.onChatChunk((event) => {
      if (event.projectId !== projectId) return
      const cid = event.chatId
      const curActive = activeChatIdRef.current
      const isActive = curActive === cid

      let entry = streamingDataRef.current.get(cid)
      if (!entry) {
        entry = { text: '', done: false, titleExtracted: false }
        streamingDataRef.current.set(cid, entry)
      }

      if (event.done) {
        entry.done = true
        if (isActive) {
          setStreamDone(true)
        } else {
          setUnreadChatIds((prev) => new Set(prev).add(cid))
        }
      } else {
        entry.text += event.chunk
        if (isActive) {
          setStreamingText(entry.text)
        }

        if (!entry.titleExtracted) {
          const title = extractTitleFromStream(entry.text)
          if (title) {
            entry.titleExtracted = true
            if (isActive) {
              setActiveSession((prev) => prev ? { ...prev, title } : prev)
            }
            setNewlyAddedChatId(cid)
            setSessions((prev) => {
              const exists = prev.some((s) => s.chatId === cid)
              if (exists) {
                return prev.map((s) => s.chatId === cid ? { ...s, title } : s)
              }
              return [...prev, {
                chatId: cid,
                title,
                messageCount: 1,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              }]
            })
            setTimeout(() => setNewlyAddedChatId(null), 600)
          }
        }
      }
    })
    return unsubscribe
  }, [projectId])

  const [contextMenu, setContextMenu] = useState<{ chatId: string; x: number; y: number } | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameText, setRenameText] = useState('')
  const renameInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (renamingId && renameInputRef.current) {
      renameInputRef.current.focus()
      renameInputRef.current.select()
    }
  }, [renamingId])

  useEffect(() => {
    if (!contextMenu) return
    const close = () => setContextMenu(null)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [contextMenu])

  const loadSessions = async () => {
    try {
      const data = await unwrapResult(getApi().chats.listSessions(projectId))
      setSessions(data.sessions)
    } catch { /* ignore */ }
  }

  const loadSession = async (chatId: string) => {
    if (chatId === activeChatId) return
    const cached = streamingDataRef.current.get(chatId)
    if (cached?.session && sendingChatIds.has(chatId)) {
      shouldScrollOnLoadRef.current = true
      setActiveSession(cached.session)
      setActiveChatId(chatId)
      return
    }
    setLoading(true)
    try {
      const data = await unwrapResult(getApi().chats.getSession(projectId, chatId))
      shouldScrollOnLoadRef.current = true
      setActiveSession(data.session)
      setActiveChatId(chatId)
    } catch { /* ignore */ }
    setLoading(false)
  }

  const handleRename = async (chatId: string, title: string) => {
    const trimmed = title.trim()
    if (!trimmed) { setRenamingId(null); return }
    try {
      await unwrapResult(getApi().chats.renameSession(projectId, { chatId, title: trimmed }))
      loadSessions()
      if (activeSession && activeSession.chatId === chatId) {
        setActiveSession({ ...activeSession, title: trimmed })
      }
    } catch { /* ignore */ }
    setRenamingId(null)
  }

  const handlePin = async (chatId: string, pinned: boolean) => {
    try {
      await unwrapResult(getApi().chats.pinSession(projectId, { chatId, pinned }))
      loadSessions()
    } catch { /* ignore */ }
  }

  const handleDelete = async (chatId: string) => {
    try {
      await unwrapResult(getApi().chats.deleteSession(projectId, { chatId }))
      loadSessions()
      if (activeChatId === chatId) {
        setActiveChatId(null)
        setActiveSession(null)
      }
    } catch { /* ignore */ }
  }

  const addSending = (id: string) => setSendingChatIds((prev) => new Set(prev).add(id))
  const removeSending = (id: string) => setSendingChatIds((prev) => { const n = new Set(prev); n.delete(id); return n })

  const handleNewChat = () => {
    setActiveChatId('__new__')
    setActiveSession(null)
    setInputText('')
    setPendingAttachments([])
    setEditingMessage(null)
    setStreamingText('')
    setStreamDone(false)
  }

  const handleSend = async () => {
    const currentSending = activeChatId ? sendingChatIds.has(activeChatId) : false
    if ((!inputText.trim() && pendingAttachments.length === 0) || currentSending) return
    const text = inputText.trim()
    const atts = [...pendingAttachments]
    setInputText('')
    setPendingAttachments([])

    let chatId = activeChatId || '__new__'
    const isNew = chatId === '__new__'
    let newSessionBase: ChatSessionDetailRecord | null = null
    if (isNew) {
      try {
        const session = await unwrapResult(getApi().chats.createSession(projectId))
        chatId = session.chatId
        setActiveChatId(chatId)
        newSessionBase = {
          chatId, title: session.title,
          context: { pdfMode: 'upload-each-session', pdfUploaded: true, model: '' },
          messages: [], createdAt: session.createdAt, updatedAt: session.updatedAt,
        }
      } catch {
        setInputText(text)
        setPendingAttachments(atts)
        return
      }
    }

    addSending(chatId)
    streamingDataRef.current.set(chatId, { text: '', done: false, titleExtracted: false })
    setStreamingText('')
    setStreamDone(false)

    const uploadedIds: string[] = []
    const uploadedAtts: ChatAttachment[] = []
    try {
      for (const att of atts) {
        const res = await unwrapResult(
          getApi().chats.uploadAttachment(projectId, chatId, {
            fileName: att.fileName,
            mimeType: att.mimeType,
            base64: att.base64,
          }),
        )
        uploadedIds.push(res.attachment.attachmentId)
        uploadedAtts.push(res.attachment)
        const cacheUrl = att.previewUrl || `data:${att.mimeType};base64,${att.base64}`
        imageCacheRef.current.set(res.attachment.attachmentId, cacheUrl)
      }
    } catch {
      removeSending(chatId)
      streamingDataRef.current.delete(chatId)
      setInputText(text)
      setPendingAttachments(atts)
      return
    }

    const tempUserMsg = {
      messageId: `temp_user_${Date.now()}`, role: 'user', text, createdAt: new Date().toISOString(),
      attachments: uploadedAtts.length > 0 ? uploadedAtts : undefined,
    } as ChatMessageRecord

    let sessionSnapshot: ChatSessionDetailRecord | null = null
    if (isNew && newSessionBase) {
      sessionSnapshot = { ...newSessionBase, messages: [tempUserMsg] }
    } else if (activeSession) {
      sessionSnapshot = { ...activeSession, messages: [...activeSession.messages, tempUserMsg] }
    }
    if (sessionSnapshot) {
      setActiveSession(sessionSnapshot)
      const entry = streamingDataRef.current.get(chatId)
      if (entry) entry.session = sessionSnapshot
    }

    const sendChatId = chatId
    try {
      const input: any = { text }
      if (uploadedIds.length > 0) {
        input.attachmentIds = uploadedIds
      }
      const data = await unwrapResult(getApi().chats.sendMessage(projectId, sendChatId, input))
      if (activeChatIdRef.current === sendChatId) {
        setActiveSession(data.session)
        setStreamingText('')
        setStreamDone(false)
      }
      loadSessions()
    } catch {
      if (activeChatIdRef.current === sendChatId) {
        setActiveSession((prev) => prev ? {
          ...prev,
          messages: prev.messages.filter(m => !m.messageId.startsWith('temp_')),
        } : prev)
        setInputText(text)
        setPendingAttachments(atts)
      }
    }
    streamingDataRef.current.delete(sendChatId)
    removeSending(sendChatId)
  }

  const handleRegenerate = async (messageId: string, newText: string, attachmentIds: string[]) => {
    if (!activeChatId || sending) return
    const regenChatId = activeChatId
    setEditingMessage(null)
    addSending(regenChatId)
    streamingDataRef.current.set(regenChatId, { text: '', done: false, titleExtracted: false, session: activeSession })
    setStreamingText('')
    setStreamDone(false)
    try {
      const input: any = { messageId, newText }
      if (attachmentIds.length > 0) {
        input.attachmentIds = attachmentIds
      }
      const data = await unwrapResult(getApi().chats.regenerate(projectId, regenChatId, input))
      if (activeChatIdRef.current === regenChatId) {
        setActiveSession(data.session)
        setStreamingText('')
        setStreamDone(false)
      }
      loadSessions()
    } catch { /* ignore */ }
    streamingDataRef.current.delete(regenChatId)
    removeSending(regenChatId)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() }
  }

  const handlePaste = async (e: React.ClipboardEvent) => {
    const files = Array.from(e.clipboardData.files).filter(f => f.type.startsWith('image/'))
    if (files.length === 0) return
    e.preventDefault()
    const newAtts = await Promise.all(files.map(readFileAsAttachment))
    setPendingAttachments(prev => [...prev, ...newAtts])
  }

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation()
    dragCounterRef.current++
    if (e.dataTransfer.types.includes('Files')) setDragging(true)
  }
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation()
    dragCounterRef.current--
    if (dragCounterRef.current === 0) setDragging(false)
  }
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation() }
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation()
    dragCounterRef.current = 0
    setDragging(false)
    const files = Array.from(e.dataTransfer.files)
    if (files.length === 0) return
    const newAtts = await Promise.all(files.map(readFileAsAttachment))
    setPendingAttachments(prev => [...prev, ...newAtts])
  }

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return
    const newAtts = await Promise.all(files.map(readFileAsAttachment))
    setPendingAttachments(prev => [...prev, ...newAtts])
    e.target.value = ''
  }

  const lastUserMsgIdx = activeSession?.messages
    ? [...activeSession.messages].reverse().findIndex(m => m.role === 'user')
    : -1
  const lastUserMsgRealIdx = lastUserMsgIdx !== -1 && activeSession
    ? activeSession.messages.length - 1 - lastUserMsgIdx
    : -1

  const sortedSessions = [...sessions].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1
    if (!a.pinned && b.pinned) return 1
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  })

  return (
    <div className="flex h-full overflow-hidden">
      {lightbox && <Lightbox src={lightbox.src} alt={lightbox.alt} onClose={() => setLightbox(null)} />}
      {/* ── Left side: conversation area ── */}
      <div className="flex-1 flex flex-col h-full overflow-hidden relative min-w-0"
        onDragEnter={handleDragEnter} onDragLeave={handleDragLeave}
        onDragOver={handleDragOver} onDrop={handleDrop}>

        {dragging && (
          <div className="absolute inset-0 z-50 bg-primary/10 border-2 border-dashed border-primary rounded-xl flex items-center justify-center pointer-events-none">
            <div className="text-center">
              <span className="material-symbols-outlined text-4xl text-primary">upload_file</span>
              <p className="text-sm text-primary font-medium mt-2">Drop files here</p>
            </div>
          </div>
        )}

        {(!activeChatId || (activeChatId === '__new__' && (!activeSession || activeSession.messages.length === 0) && !sending)) ? (
          <div className="flex-1 flex flex-col items-center justify-center px-8"
            draggable={dragHandleProps?.draggable}
            onDragStart={dragHandleProps?.onDragStart}
            onDragEnd={dragHandleProps?.onDragEnd}
            onDragEnter={handleDragEnter} onDragLeave={handleDragLeave}
            onDragOver={handleDragOver} onDrop={handleDrop}>
            <div className="mb-6 text-center">
              <span className="material-symbols-outlined text-4xl text-primary mb-2">auto_awesome</span>
              <h2 className="text-xl font-semibold text-slate-800">Ask about this paper</h2>
            </div>
            <div className="w-full max-w-[520px]" draggable={false}>
              <PendingAttachmentBar
                attachments={pendingAttachments}
                onRemove={(i) => setPendingAttachments(prev => prev.filter((_, j) => j !== i))}
                onPreview={(src, alt) => setLightbox({ src, alt })}
              />
              <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white shadow-sm px-2 py-1">
                <input ref={fileInputRef} type="file" className="hidden" multiple
                  accept="image/*,.pdf,.doc,.docx,.txt,.csv,.json,.md"
                  onChange={handleFileSelect} />
                <button onClick={() => fileInputRef.current?.click()}
                  className="shrink-0 p-1 rounded-lg hover:bg-slate-100 transition-colors text-slate-400"
                  title="Attach files" disabled={sending}>
                  <span className="material-symbols-outlined text-lg">attach_file</span>
                </button>
                <textarea
                  className="flex-1 resize-none bg-transparent px-1 py-0.5 text-sm placeholder:text-slate-400 focus:outline-none min-h-[28px] max-h-[120px]"
                  placeholder="Ask about this paper..."
                  value={inputText} onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={handleKeyDown} onPaste={handlePaste}
                  rows={1} disabled={sending} autoFocus />
                <Button size="sm" onClick={handleSend} loading={sending}
                  disabled={(!inputText.trim() && pendingAttachments.length === 0) || sending}
                  icon="send" />
              </div>
            </div>
          </div>
        ) : (
          <>
            <div
              className={`flex items-center gap-2 px-4 py-2.5 border-b border-slate-200 shrink-0 select-none ${dragHandleProps ? 'cursor-grab active:cursor-grabbing' : ''}`}
              draggable={dragHandleProps?.draggable}
              onDragStart={dragHandleProps?.onDragStart}
              onDragOver={dragHandleProps?.onDragOver}
              onDrop={dragHandleProps?.onDrop}
              onDragEnd={dragHandleProps?.onDragEnd}
            >
              <span className="material-symbols-outlined text-primary text-lg shrink-0">chat_bubble</span>
              {activeSession?.title?.startsWith('New Chat') ? (
                <div className="flex-1 min-w-0 h-5 rounded-md overflow-hidden">
                  <div className="h-full w-32 rounded-md bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200 animate-[shimmer_1.5s_ease-in-out_infinite]" />
                </div>
              ) : (
                <h3 className="text-sm font-semibold text-slate-900 truncate flex-1">{activeSession?.title || 'Chat'}</h3>
              )}
            </div>

            <div ref={scrollContainerRef} className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
              {loading ? (
                <div className="flex justify-center py-8">
                  <span className="material-symbols-outlined text-2xl text-primary animate-spin">progress_activity</span>
                </div>
              ) : (
                <>
                  {activeSession?.messages.map((msg, idx) => (
                    <div key={msg.messageId}>
                      {msg.role === 'user' ? (
                        editingMessage?.messageId === msg.messageId ? (
                          <EditBox initialText={msg.text} initialAttachments={msg.attachments ?? []}
                            projectId={projectId} chatId={activeChatId!}
                            onConfirm={(newText, attIds) => handleRegenerate(msg.messageId, newText, attIds)}
                            onCancel={() => setEditingMessage(null)}
                            imageCache={imageCacheRef.current} />
                        ) : (
                          <UserMessage msg={msg} isLastUser={idx === lastUserMsgRealIdx}
                            sending={sending} onEdit={setEditingMessage} projectId={projectId}
                            imageCache={imageCacheRef.current} />
                        )
                      ) : (
                        <AssistantMessage msg={msg} projectId={projectId} />
                      )}
                    </div>
                  ))}
                  {sending && <StreamingBubble text={streamingText} done={streamDone} />}
                </>
              )}
            </div>

            <div className="border-t border-slate-200 shrink-0">
              <PendingAttachmentBar
                attachments={pendingAttachments}
                onRemove={(i) => setPendingAttachments(prev => prev.filter((_, j) => j !== i))}
                onPreview={(src, alt) => setLightbox({ src, alt })}
              />
              <div className="flex items-end gap-2 p-3">
                <input ref={fileInputRef} type="file" className="hidden" multiple
                  accept="image/*,.pdf,.doc,.docx,.txt,.csv,.json,.md"
                  onChange={handleFileSelect} />
                <button onClick={() => fileInputRef.current?.click()}
                  className="shrink-0 p-2 rounded-lg hover:bg-slate-100 transition-colors text-slate-500"
                  title="Attach files" disabled={sending}>
                  <span className="material-symbols-outlined text-xl">attach_file</span>
                </button>
                <textarea
                  className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary min-h-[40px] max-h-[120px]"
                  placeholder="Ask about this paper..."
                  value={inputText} onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={handleKeyDown} onPaste={handlePaste}
                  rows={1} disabled={sending} />
                <Button size="sm" onClick={handleSend} loading={sending}
                  disabled={(!inputText.trim() && pendingAttachments.length === 0) || sending}
                  icon="send" />
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Right sidebar: session list ── */}
      <div className={`shrink-0 border-l border-slate-200 flex flex-col h-full bg-slate-50/50 transition-all duration-200 ${
        sidebarCollapsed ? 'w-[52px]' : 'w-[220px]'
      }`}>
        <div className={`flex items-center px-2 pt-2.5 pb-1.5 ${sidebarCollapsed ? 'flex-col gap-1' : 'justify-between'}`}>
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="w-10 h-10 rounded-full hover:bg-slate-200/80 flex items-center justify-center transition-colors shrink-0"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <span className="material-symbols-outlined text-xl text-slate-600">menu</span>
          </button>
          <button
            onClick={handleNewChat}
            className="w-10 h-10 rounded-full hover:bg-slate-200/80 flex items-center justify-center transition-colors shrink-0"
            title="New Chat"
          >
            <span className="material-symbols-outlined text-xl text-slate-600">edit_square</span>
          </button>
        </div>
        {!sidebarCollapsed && (
          <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-2 space-y-0.5">
            {sortedSessions.filter((s) => !s.title.startsWith('New Chat')).map((s) => (
              <div
                key={s.chatId}
                className={`group relative flex items-center gap-1.5 px-2.5 py-2 rounded-xl cursor-pointer transition-all duration-300 ${
                  newlyAddedChatId === s.chatId ? 'animate-[slideIn_0.35s_ease-out]' : ''
                } ${
                  activeChatId === s.chatId ? 'bg-primary/10 text-primary' : 'hover:bg-slate-100 text-slate-700'
                }`}
                onClick={() => { if (renamingId !== s.chatId) loadSession(s.chatId) }}
                onContextMenu={(e) => { e.preventDefault(); if (!sendingChatIds.has(s.chatId)) setContextMenu({ chatId: s.chatId, x: e.clientX, y: e.clientY }) }}
              >
                {s.pinned && (
                  <span className="material-symbols-outlined text-sm text-slate-500 shrink-0" style={{ fontVariationSettings: "'wght' 500" }}>keep</span>
                )}
                <div className="flex-1 min-w-0">
                  {renamingId === s.chatId ? (
                    <input
                      ref={renameInputRef}
                      className="w-full text-sm bg-white border border-primary rounded px-1.5 py-0.5 outline-none"
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRename(s.chatId, renameText)
                        if (e.key === 'Escape') setRenamingId(null)
                      }}
                      onBlur={() => handleRename(s.chatId, renameText)}
                      onClick={(e) => e.stopPropagation()}
                    />
                  ) : (
                    <p className="text-sm font-medium truncate">{s.title}</p>
                  )}
                </div>
                {unreadChatIds.has(s.chatId) && (
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0" />
                )}
                {sendingChatIds.has(s.chatId) ? (
                  <span className="material-symbols-outlined text-sm text-primary animate-spin shrink-0">progress_activity</span>
                ) : (
                  <button
                    className="shrink-0 p-0.5 rounded opacity-0 group-hover:opacity-100 hover:bg-slate-200 transition-all"
                    onClick={(e) => { e.stopPropagation(); setContextMenu({ chatId: s.chatId, x: e.clientX, y: e.clientY }) }}
                  >
                    <span className="material-symbols-outlined text-base text-slate-500">more_vert</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Context menu ── */}
      {contextMenu && (
        <div
          className="fixed z-[100] bg-white rounded-lg shadow-lg border border-slate-200 py-1 min-w-[140px]"
          style={{ top: contextMenu.y, left: contextMenu.x, transform: 'translateX(-100%)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            className="w-full flex items-center gap-2.5 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 transition-colors"
            onClick={() => {
              const s = sessions.find(s => s.chatId === contextMenu.chatId)
              if (s) { setRenamingId(s.chatId); setRenameText(s.title) }
              setContextMenu(null)
            }}
          >
            <span className="material-symbols-outlined text-base">edit</span>
            Rename
          </button>
          <button
            className="w-full flex items-center gap-2.5 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 transition-colors"
            onClick={() => {
              const s = sessions.find(s => s.chatId === contextMenu.chatId)
              if (s) handlePin(s.chatId, !s.pinned)
              setContextMenu(null)
            }}
          >
            <span className="material-symbols-outlined text-base">{sessions.find(s => s.chatId === contextMenu.chatId)?.pinned ? 'keep_off' : 'keep'}</span>
            {sessions.find(s => s.chatId === contextMenu.chatId)?.pinned ? 'Unpin' : 'Pin'}
          </button>
          <div className="my-0.5 border-t border-slate-100" />
          <button
            className="w-full flex items-center gap-2.5 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 transition-colors"
            onClick={() => { handleDelete(contextMenu.chatId); setContextMenu(null) }}
          >
            <span className="material-symbols-outlined text-base">delete</span>
            Delete
          </button>
        </div>
      )}
    </div>
  )
}
