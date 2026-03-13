import { useState, useRef, useEffect } from 'react'

interface QuickQuestionPopupProps {
  anchorX: number
  anchorY: number
  contextPreview?: string
  screenshotDataUrl?: string
  onSubmit: (question: string) => void
  onCancel: () => void
}

export function QuickQuestionPopup({
  anchorX,
  anchorY,
  contextPreview,
  screenshotDataUrl,
  onSubmit,
  onCancel,
}: QuickQuestionPopupProps) {
  const [text, setText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onCancel])

  useEffect(() => {
    const el = popupRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    if (rect.right > vw) el.style.left = `${Math.max(8, vw - rect.width - 8)}px`
    if (rect.bottom > vh) el.style.top = `${Math.max(8, vh - rect.height - 8)}px`
  }, [anchorX, anchorY])

  const handleSubmit = async () => {
    if (!text.trim()) return
    setSubmitting(true)
    await onSubmit(text.trim())
    setSubmitting(false)
  }

  return (
    <div
      ref={popupRef}
      className="fixed z-[100] w-80 bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden"
      style={{ left: anchorX, top: anchorY }}
    >
      {screenshotDataUrl && (
        <div className="px-3 pt-3">
          <img
            src={screenshotDataUrl}
            alt="Selection"
            className="w-full max-h-32 object-contain rounded-md border border-slate-100 bg-slate-50"
          />
        </div>
      )}

      {contextPreview && (
        <div className="px-3 pt-3">
          <div className="text-xs text-slate-500 mb-1">Selected text</div>
          <div className="text-sm text-slate-700 bg-slate-50 rounded-md px-2.5 py-1.5 max-h-20 overflow-y-auto border border-slate-100 line-clamp-4">
            {contextPreview}
          </div>
        </div>
      )}

      <div className="p-3">
        <textarea
          ref={inputRef}
          className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary min-h-[60px]"
          placeholder="Type your question..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              handleSubmit()
            }
          }}
          rows={2}
        />
        <div className="flex justify-end gap-2 mt-2">
          <button
            className="px-3 py-1 text-xs rounded-md text-slate-600 hover:bg-slate-100 transition-colors"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            className="px-3 py-1 text-xs rounded-md bg-primary text-white hover:bg-primary/90 transition-colors disabled:opacity-50"
            onClick={handleSubmit}
            disabled={!text.trim() || submitting}
          >
            {submitting ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}
