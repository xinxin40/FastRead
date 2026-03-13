import { useEffect, useState, useCallback } from 'react'
import { PanelHeader, Badge, Button, EmptyState, type DragHandleProps } from '@/shared/ui'
import { unwrapResult, getApi } from '@/shared/api/client'
import { useReaderWorkspaceStore } from '@/app/store/useReaderWorkspaceStore'
import type { QuestionListItemDto, QuestionRecord } from '@shared/types/question'

interface QuestionPanelProps {
  projectId: string
  dragHandleProps?: DragHandleProps
}

interface QuestionDetail {
  question: QuestionRecord
  imageDataUrls: string[]
}

export function QuestionPanel({ projectId, dragHandleProps }: QuestionPanelProps) {
  const [questions, setQuestions] = useState<QuestionListItemDto[]>([])
  const [detailsMap, setDetailsMap] = useState<Record<string, QuestionDetail>>({})
  const [loading, setLoading] = useState(false)
  const [sectionCollapsed, setSectionCollapsed] = useState<Record<string, { ref: boolean; question: boolean; answer: boolean }>>({})
  const [editingAnswerId, setEditingAnswerId] = useState<string | null>(null)
  const [answerDraft, setAnswerDraft] = useState('')
  const [savingAnswer, setSavingAnswer] = useState(false)
  const { setPanelMode, setChatPrefill } = useReaderWorkspaceStore()

  const isSectionCollapsed = useCallback(
    (qId: string, section: 'ref' | 'question' | 'answer', hasAnswer?: boolean) => {
      if (section === 'answer' && hasAnswer !== undefined) {
        return sectionCollapsed[qId]?.answer ?? !hasAnswer
      }
      return sectionCollapsed[qId]?.[section] ?? false
    },
    [sectionCollapsed],
  )
  const toggleSection = useCallback((e: React.MouseEvent, qId: string, section: 'ref' | 'question' | 'answer') => {
    e.stopPropagation()
    setSectionCollapsed((prev) => ({
      ...prev,
      [qId]: {
        ref: section === 'ref' ? !(prev[qId]?.ref ?? false) : (prev[qId]?.ref ?? false),
        question: section === 'question' ? !(prev[qId]?.question ?? false) : (prev[qId]?.question ?? false),
        answer: section === 'answer' ? !(prev[qId]?.answer ?? false) : (prev[qId]?.answer ?? false),
      },
    }))
  }, [])

  const loadQuestions = useCallback(async () => {
    setLoading(true)
    try {
      const data = await unwrapResult(getApi().questions.listQuestions(projectId))
      setQuestions(data.items)

      const details: Record<string, QuestionDetail> = {}
      await Promise.all(
        data.items.map(async (q) => {
          try {
            const res = await unwrapResult(
              getApi().questions.getQuestionDetail(projectId, q.id),
            )
            details[q.id] = {
              question: res.question,
              imageDataUrls: res.imageDataUrls ?? [],
            }
          } catch { /* ignore */ }
        }),
      )
      setDetailsMap(details)
    } catch { /* ignore */ }
    setLoading(false)
  }, [projectId])

  useEffect(() => {
    loadQuestions()
  }, [loadQuestions])

  useEffect(() => {
    const onRefresh = () => loadQuestions()
    window.addEventListener('fastread:questionsRefresh', onRefresh)
    return () => window.removeEventListener('fastread:questionsRefresh', onRefresh)
  }, [loadQuestions])

  const handleDelete = async (e: React.MouseEvent, questionId: string) => {
    e.stopPropagation()
    try {
      await unwrapResult(getApi().questions.deleteQuestion(projectId, questionId))
      loadQuestions()
    } catch { /* ignore */ }
  }

  const handleSaveAnswer = async () => {
    if (!editingAnswerId) return
    setSavingAnswer(true)
    try {
      await unwrapResult(
        getApi().questions.updateQuestionAnswer(projectId, {
          questionId: editingAnswerId,
          answer: answerDraft,
        }),
      )
      setDetailsMap((prev) => {
        const d = prev[editingAnswerId]
        if (!d) return prev
        return {
          ...prev,
          [editingAnswerId]: {
            ...d,
            question: { ...d.question, answer: answerDraft },
          },
        }
      })
      loadQuestions()
      setEditingAnswerId(null)
    } catch { /* ignore */ }
    setSavingAnswer(false)
  }

  const handleJumpToAI = useCallback(
    (e: React.MouseEvent, q: QuestionListItemDto) => {
      e.stopPropagation()
      const detail = detailsMap[q.id]
      if (!detail) return

      const { contextText, question } = detail.question
      const imageDataUrls = detail.imageDataUrls ?? []
      const questionText = q.title || question || ''

      let text: string
      if (contextText?.trim()) {
        text = `引用\n\n${contextText.trim()}\n\n问题\n\n${questionText}`
      } else {
        text = questionText
      }

      setChatPrefill({ text: text.trim() || '请帮我分析', imageDataUrls: imageDataUrls.length > 0 ? imageDataUrls : undefined })
      setPanelMode('chat')
    },
    [detailsMap, setChatPrefill, setPanelMode],
  )

  const handleStartEditAnswer = useCallback(
    (e: React.MouseEvent, qId: string) => {
      e.stopPropagation()
      const detail = detailsMap[qId]
      setAnswerDraft(detail?.question?.answer ?? '')
      setEditingAnswerId(qId)
    },
    [detailsMap],
  )

  return (
    <div className="flex flex-col h-full">
      <PanelHeader title="Questions" icon="quiz" dragHandleProps={dragHandleProps} />

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex justify-center py-8">
            <span className="material-symbols-outlined text-2xl text-primary animate-spin">
              progress_activity
            </span>
          </div>
        ) : questions.length === 0 ? (
          <EmptyState
            icon="help_outline"
            title="No questions yet"
            description="在 PDF 页面按住 Alt 拖动框选，或在翻译面板按住 Alt 选中文字，即可快速记录问题"
          />
        ) : (
          <div className="space-y-3 px-2 py-2">
            {questions.map((q) => {
              const detail = detailsMap[q.id]
              const hasAnswer = !!detail?.question?.answer?.trim()
              const refCollapsed = isSectionCollapsed(q.id, 'ref')
              const questionCollapsed = isSectionCollapsed(q.id, 'question')
              const answerCollapsed = isSectionCollapsed(q.id, 'answer', hasAnswer)
              const isEditingAnswer = editingAnswerId === q.id
              const hasRef = (detail?.imageDataUrls?.length ?? 0) > 0 || !!detail?.question?.contextText

              return (
                <div key={q.id} className="px-4 py-4 mx-2 my-2 rounded-lg border border-slate-100 bg-white hover:bg-slate-50/80 hover:border-slate-200 transition-colors">
                  {/* 引用 */}
                  {hasRef && (
                    <div className="mb-2">
                      <button
                        type="button"
                        className="flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700 w-full text-left"
                        onClick={(e) => toggleSection(e, q.id, 'ref')}
                      >
                        <span className="material-symbols-outlined text-sm transition-transform" style={{ transform: refCollapsed ? 'rotate(-90deg)' : undefined }}>
                          expand_more
                        </span>
                        引用
                      </button>
                      {!refCollapsed && (
                        <>
                          {(detail?.imageDataUrls?.length ?? 0) > 0 && (
                            <div className="flex flex-col gap-1.5 mt-1 mb-1.5">
                              {detail!.imageDataUrls.slice(0, 3).map((url, i) => (
                                <img
                                  key={i}
                                  src={url}
                                  alt=""
                                  className="w-full max-w-full max-h-40 rounded border border-slate-200 object-contain"
                                />
                              ))}
                            </div>
                          )}
                          {detail?.question?.contextText && (
                            <div className="text-sm font-medium text-slate-800 bg-slate-50 rounded px-2 py-1 mt-1 whitespace-pre-wrap break-words">
                              {detail.question.contextText}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* 问题 */}
                  <div className="mb-2">
                    <button
                      type="button"
                      className="flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700 w-full text-left"
                      onClick={(e) => toggleSection(e, q.id, 'question')}
                    >
                      <span className="material-symbols-outlined text-sm transition-transform" style={{ transform: questionCollapsed ? 'rotate(-90deg)' : undefined }}>
                        expand_more
                      </span>
                      问题
                    </button>
                    {!questionCollapsed && (
                      <p className="text-sm font-medium text-slate-800 mt-1 pl-2">
                        {q.title}
                      </p>
                    )}
                  </div>

                  {/* 回答 */}
                  <div className="mb-2">
                    <button
                      type="button"
                      className="flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700 w-full text-left"
                      onClick={(e) => toggleSection(e, q.id, 'answer')}
                    >
                      <span className="material-symbols-outlined text-sm transition-transform" style={{ transform: answerCollapsed ? 'rotate(-90deg)' : undefined }}>
                        expand_more
                      </span>
                      回答
                    </button>
                    {!answerCollapsed && (
                      <div className="mt-1">
                        {isEditingAnswer ? (
                          <div onClick={(e) => e.stopPropagation()}>
                            <textarea
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary min-h-[80px] resize-none"
                              placeholder="输入回答..."
                              value={answerDraft}
                              onChange={(e) => setAnswerDraft(e.target.value)}
                              autoFocus
                            />
                            <div className="mt-2 flex justify-end gap-2">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setEditingAnswerId(null)}
                              >
                                取消
                              </Button>
                              <Button
                                size="sm"
                                onClick={handleSaveAnswer}
                                loading={savingAnswer}
                              >
                                保存
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div
                            className="text-sm font-medium text-slate-800 min-h-[1.5em] rounded pl-2 pr-2 py-1 hover:bg-slate-100 cursor-text"
                            onDoubleClick={(e) => handleStartEditAnswer(e, q.id)}
                            title="双击修改或写入回答"
                          >
                            {detail?.question?.answer?.trim() || (
                              <span className="text-slate-400 italic">双击添加回答</span>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 元信息 */}
                  <div className="flex items-center gap-3 mt-2 pt-2 border-t border-slate-100">
                    {q.pageRefs.length > 0 && (
                      <span className="text-xs text-slate-400">
                        p.{q.pageRefs.join(', ')}
                      </span>
                    )}
                    <span className="text-xs text-slate-400">
                      {new Date(q.createdAt).toLocaleString(undefined, {
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                      <Badge variant={q.hasAnswer ? 'success' : 'warning'} className="shrink-0">
                        {q.answerStatus === 'answered' ? 'Answered' : 'Pending'}
                      </Badge>
                      <button
                        className="ml-auto p-1 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-600 shrink-0"
                        onClick={(e) => handleJumpToAI(e, q)}
                        title="跳转 AI"
                      >
                        <span className="material-symbols-outlined text-base">smart_toy</span>
                      </button>
                      <button
                        className="p-1 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-600 shrink-0"
                        onClick={(e) => handleDelete(e, q.id)}
                        title="Delete"
                      >
                        <span className="material-symbols-outlined text-base">delete</span>
                      </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
