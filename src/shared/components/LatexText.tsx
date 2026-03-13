import { useMemo } from 'react'
import katex from 'katex'

interface LatexTextProps {
  text: string
  className?: string
}

interface Segment {
  type: 'text' | 'inline-math' | 'display-math'
  content: string
}

const DELIMITED_RE = new RegExp(
  '(\\$\\$[\\s\\S]+?\\$\\$|\\\\\\[[\\s\\S]+?\\\\\\]|\\$[^$]+?\\$|\\\\\\([\\s\\S]+?\\\\\\))',
  'g',
)

const BARE_LATEX_RE = new RegExp(
  [
    '(?:[A-Za-z0-9]+(?:_\\{[^}]+\\}|_[A-Za-z0-9]|\\^\\{[^}]+\\}|\\^[A-Za-z0-9]){1,}(?:\\([^)]*\\))?)',
    '(?:\\\\(?:frac|sqrt|sum|prod|int|lim|max|min|sup|inf|log|exp|sin|cos|tan|mathcal|mathrm|mathbb|text|left|right|cdot|ldots|cdots|le|ge|ne|approx|sim|in|notin|subset|subseteq|cup|cap|forall|exists|nabla|partial|infty|alpha|beta|gamma|delta|epsilon|theta|lambda|mu|pi|sigma|tau|phi|psi|omega|Theta|Lambda|Sigma|Omega|Pi)(?:\\{[^}]*\\}|\\([^)]*\\)|[^\\s,;.，。；])*)',
    '(?:[A-Za-z]\\^[\\{\\-]?[A-Za-z0-9*+\\-]+\\}?)',
    '(?:[A-Za-z]_[\\{]?[A-Za-z0-9\\\\]+[\\}]?)',
  ].join('|'),
  'g',
)

function tokenize(text: string): Segment[] {
  const segments: Segment[] = []
  let cursor = 0

  let match: RegExpExecArray | null
  while ((match = DELIMITED_RE.exec(text)) !== null) {
    if (match.index > cursor) {
      segments.push({ type: 'text', content: text.slice(cursor, match.index) })
    }

    const raw = match[0]
    if (raw.startsWith('$$') || raw.startsWith('\\[')) {
      const inner = raw.startsWith('$$') ? raw.slice(2, -2) : raw.slice(2, -2)
      segments.push({ type: 'display-math', content: inner.trim() })
    } else {
      const inner = raw.startsWith('$') ? raw.slice(1, -1) : raw.slice(2, -2)
      segments.push({ type: 'inline-math', content: inner.trim() })
    }

    cursor = match.index + raw.length
  }

  if (cursor < text.length) {
    segments.push({ type: 'text', content: text.slice(cursor) })
  }

  return segments
}

function autoWrapBareLatex(segments: Segment[]): Segment[] {
  const result: Segment[] = []

  for (const seg of segments) {
    if (seg.type !== 'text') {
      result.push(seg)
      continue
    }

    let text = seg.content
    let cursor = 0
    let match: RegExpExecArray | null
    BARE_LATEX_RE.lastIndex = 0

    while ((match = BARE_LATEX_RE.exec(text)) !== null) {
      const raw = match[0]
      if (raw.length < 2) continue

      if (match.index > cursor) {
        result.push({ type: 'text', content: text.slice(cursor, match.index) })
      }
      result.push({ type: 'inline-math', content: raw })
      cursor = match.index + raw.length
    }

    if (cursor < text.length) {
      result.push({ type: 'text', content: text.slice(cursor) })
    } else if (cursor === 0) {
      result.push(seg)
    }
  }

  return result
}

function renderKatex(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      trust: true,
      strict: false,
    })
  } catch {
    return latex
  }
}

function promoteLineMath(segments: Segment[]): Segment[] {
  const result: Segment[] = []

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]
    if (seg.type !== 'inline-math') {
      result.push(seg)
      continue
    }

    const prevText = i > 0 && segments[i - 1].type === 'text' ? segments[i - 1].content : ''
    const nextText = i < segments.length - 1 && segments[i + 1].type === 'text' ? segments[i + 1].content : ''

    const prevIsLineStart = prevText.length === 0 || /\n\s*$/.test(prevText)
    const nextIsLineEnd = nextText.length === 0 || /^\s*(\(\d+\)\s*)?\n/.test(nextText) || /^\s*(\(\d+\)\s*)?$/.test(nextText)

    if (prevIsLineStart && nextIsLineEnd) {
      const eqNum = nextText.match(/^\s*(\(\d+\))\s*/)
      const mathContent = eqNum ? `${seg.content} \\tag{${eqNum[1].slice(1, -1)}}` : seg.content
      result.push({ type: 'display-math', content: mathContent })

      if (eqNum && i + 1 < segments.length) {
        const remaining = nextText.slice(eqNum[0].length)
        segments[i + 1] = { type: 'text', content: remaining }
      }
    } else {
      result.push(seg)
    }
  }

  return result
}

export function LatexText({ text, className }: LatexTextProps) {
  const rendered = useMemo(() => {
    const raw = tokenize(text)
    const withBare = autoWrapBareLatex(raw)
    const segments = promoteLineMath(withBare)

    return segments.map((seg, i) => {
      if (seg.type === 'display-math') {
        return (
          <span
            key={i}
            className="block my-3 overflow-x-auto text-center"
            dangerouslySetInnerHTML={{ __html: renderKatex(seg.content, true) }}
          />
        )
      }
      if (seg.type === 'inline-math') {
        return (
          <span
            key={i}
            dangerouslySetInnerHTML={{ __html: renderKatex(seg.content, false) }}
          />
        )
      }
      return <span key={i}>{seg.content}</span>
    })
  }, [text])

  return <span className={className}>{rendered}</span>
}
