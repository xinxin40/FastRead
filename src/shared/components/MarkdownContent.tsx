import { useMemo, useState, useRef, useEffect, isValidElement, cloneElement, Fragment } from 'react'
import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkMath from 'remark-math'
import remarkGfm from 'remark-gfm'
import rehypeKatex from 'rehype-katex'

interface CitationInfo {
  quoteText: string
  pageHint?: number
  matchState: 'resolved' | 'unresolved' | 'corrected'
}

interface MarkdownContentProps {
  content: string
  className?: string
  citations?: CitationInfo[]
  onCitationClick?: (index: number) => void
}

function InlineCitation({
  citation, index, onClick,
}: { citation: CitationInfo; index: number; onClick?: () => void }) {
  const [hover, setHover] = useState(false)
  const [pos, setPos] = useState<{ x: number; y: number; above: boolean } | null>(null)
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (hover && ref.current) {
      const rect = ref.current.getBoundingClientRect()
      const above = rect.top > 140
      setPos({
        x: rect.left + rect.width / 2,
        y: above ? rect.top - 8 : rect.bottom + 8,
        above,
      })
    } else {
      setPos(null)
    }
  }, [hover])

  const stateColor =
    citation.matchState === 'resolved'
      ? 'bg-blue-100 text-blue-700 hover:bg-blue-200'
      : citation.matchState === 'corrected'
        ? 'bg-green-100 text-green-700 hover:bg-green-200'
        : 'bg-slate-200 text-slate-500'

  return (
    <span
      ref={ref}
      className="inline-flex align-baseline"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <button
        onClick={onClick}
        className={`inline-flex items-center px-0.5 py-0 rounded text-[11px] font-medium transition-colors cursor-pointer leading-none ${stateColor}`}
        disabled={citation.matchState === 'unresolved'}
      >
        [{index + 1}]
      </button>
      {hover && pos && citation.quoteText && createPortal(
        <div
          className="fixed z-[9999] w-64 p-2.5 rounded-lg bg-white shadow-lg border border-slate-200 text-xs text-slate-600 leading-relaxed pointer-events-none"
          style={{
            left: pos.x,
            top: pos.above ? undefined : pos.y,
            bottom: pos.above ? `calc(100vh - ${pos.y}px)` : undefined,
            transform: 'translateX(-50%)',
          }}
        >
          <p className="italic line-clamp-5">&ldquo;{citation.quoteText}&rdquo;</p>
          {citation.pageHint != null && (
            <p className="mt-1.5 text-[10px] text-slate-400 font-medium">Page {citation.pageHint}</p>
          )}
          <div
            className={`absolute left-1/2 -translate-x-1/2 w-2 h-2 bg-white border-slate-200 rotate-45 ${
              pos.above
                ? 'top-full -mt-1 border-b border-r'
                : 'bottom-full -mb-1 border-t border-l'
            }`}
          />
        </div>,
        document.body,
      )}
    </span>
  )
}

function processTextNode(
  text: string,
  citations: CitationInfo[],
  onCitationClick?: (index: number) => void,
): ReactNode {
  const parts = text.split(/(\[\d+\])/)
  if (parts.length === 1) return text
  return parts.map((part, i) => {
    const m = part.match(/^\[(\d+)\]$/)
    if (m) {
      const idx = parseInt(m[1], 10) - 1
      if (idx >= 0 && idx < citations.length) {
        return (
          <InlineCitation
            key={`c${i}`}
            citation={citations[idx]}
            index={idx}
            onClick={onCitationClick ? () => onCitationClick(idx) : undefined}
          />
        )
      }
    }
    return part || null
  })
}

function injectCitations(
  node: ReactNode,
  citations: CitationInfo[],
  onCitationClick?: (index: number) => void,
): ReactNode {
  if (typeof node === 'string') {
    return processTextNode(node, citations, onCitationClick)
  }
  if (typeof node === 'number') return node
  if (node == null || typeof node === 'boolean') return node
  if (Array.isArray(node)) {
    return node.map((child, i) => (
      <Fragment key={i}>{injectCitations(child, citations, onCitationClick)}</Fragment>
    ))
  }
  if (isValidElement(node)) {
    const el = node as React.ReactElement<any>
    if (el.type === 'code' || el.type === 'pre') return node
    if (el.props?.children != null) {
      return cloneElement(el, {}, injectCitations(el.props.children, citations, onCitationClick))
    }
  }
  return node
}

export function MarkdownContent({ content, className, citations, onCitationClick }: MarkdownContentProps) {
  const processed = useMemo(() => normalizeLatex(content), [content])

  const wrapChildren = citations && citations.length > 0
    ? (children: ReactNode) => injectCitations(children, citations, onCitationClick)
    : (children: ReactNode) => children

  return (
    <div className={`markdown-body overflow-hidden min-w-0 ${className ?? ''}`}>
      <ReactMarkdown
        remarkPlugins={[remarkMath, remarkGfm]}
        rehypePlugins={[rehypeKatex]}
        components={{
          p: ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed">{wrapChildren(children)}</p>,
          h1: ({ children }) => <h1 className="text-lg font-bold mt-4 mb-2">{wrapChildren(children)}</h1>,
          h2: ({ children }) => <h2 className="text-base font-bold mt-3 mb-1.5">{wrapChildren(children)}</h2>,
          h3: ({ children }) => <h3 className="text-sm font-bold mt-2 mb-1">{wrapChildren(children)}</h3>,
          ul: ({ children }) => <ul className="list-disc pl-5 mb-2 space-y-0.5">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal pl-5 mb-2 space-y-0.5">{children}</ol>,
          li: ({ children }) => <li className="leading-relaxed">{wrapChildren(children)}</li>,
          strong: ({ children }) => <strong className="font-semibold">{wrapChildren(children)}</strong>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-3 border-primary/40 pl-3 my-2 text-slate-600 italic">
              {wrapChildren(children)}
            </blockquote>
          ),
          code: ({ className: codeClassName, children, ...props }) => {
            const isInline = !codeClassName
            if (isInline) {
              return (
                <code className="bg-slate-200/60 text-slate-800 px-1 py-0.5 rounded text-[0.85em] font-mono">
                  {children}
                </code>
              )
            }
            return (
              <pre className="bg-slate-800 text-slate-100 rounded-lg p-3 my-2 overflow-x-auto text-xs">
                <code className={codeClassName} {...props}>{children}</code>
              </pre>
            )
          },
          table: ({ children }) => (
            <div className="overflow-x-auto my-2">
              <table className="min-w-full text-xs border border-slate-200">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-slate-100">{children}</thead>,
          th: ({ children }) => <th className="border border-slate-200 px-2 py-1 text-left font-semibold">{wrapChildren(children)}</th>,
          td: ({ children }) => <td className="border border-slate-200 px-2 py-1">{wrapChildren(children)}</td>,
          hr: () => <hr className="my-3 border-slate-200" />,
          a: ({ href, children }) => (
            <a href={href} className="text-primary underline hover:text-primary/80" target="_blank" rel="noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {processed}
      </ReactMarkdown>
    </div>
  )
}

function normalizeLatex(text: string): string {
  return text
    .replace(/\\\(/g, '$')
    .replace(/\\\)/g, '$')
    .replace(/\\\[/g, '$$')
    .replace(/\\\]/g, '$$')
}
