import fs from 'fs'
import path from 'path'

interface TextItem {
  str: string
  dir: string
  transform: number[]
  width: number
  height: number
  hasEOL: boolean
}

interface PdfRect {
  x: number
  y: number
  width: number
  height: number
}

interface BlockRecord {
  blockId: string
  text: string
  rects: PdfRect[]
}

interface PageTextRecord {
  page: number
  blocks: BlockRecord[]
}

interface SentenceRecord {
  sentenceId: string
  page: number
  blockId: string
  orderInPage: number
  text: string
  normalizedText: string
  rects: PdfRect[]
}

function ensureNodePolyfills() {
  try {
    const canvas = require('canvas')
    if (typeof (globalThis as any).DOMMatrix === 'undefined' && canvas.DOMMatrix) {
      ;(globalThis as any).DOMMatrix = canvas.DOMMatrix
    }
    if (typeof (globalThis as any).ImageData === 'undefined' && canvas.ImageData) {
      ;(globalThis as any).ImageData = canvas.ImageData
    }
    if (typeof (globalThis as any).Path2D === 'undefined' && canvas.Path2D) {
      ;(globalThis as any).Path2D = canvas.Path2D
    }
  } catch {
    /* canvas not available, non-critical for text extraction */
  }
}

async function loadPdfjsNode() {
  ensureNodePolyfills()
  try {
    const pdfjs = require('pdfjs-dist/legacy/build/pdf.js')
    return pdfjs
  } catch {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
    return pdfjs
  }
}

function mergeItemsIntoBlocks(
  items: TextItem[],
  pageNumber: number,
  pageHeight: number,
): BlockRecord[] {
  const blocks: BlockRecord[] = []
  let currentBlock: { texts: string[]; rects: PdfRect[]; lastY: number; lastRight: number } | null = null
  let blockCounter = 0

  for (const item of items) {
    if (!item.str || item.str.trim() === '') {
      if (item.hasEOL && currentBlock) {
        currentBlock = null
      }
      continue
    }

    const tx = item.transform
    const fontSize = Math.sqrt(tx[0] * tx[0] + tx[1] * tx[1])
    const x = tx[4]
    const y = pageHeight - tx[5] - fontSize
    const w = item.width
    const h = fontSize

    const rect: PdfRect = { x, y, width: w, height: h }

    if (!currentBlock) {
      blockCounter++
      currentBlock = {
        texts: [item.str],
        rects: [rect],
        lastY: y,
        lastRight: x + w,
      }
    } else {
      const yDiff = Math.abs(y - currentBlock.lastY)
      const isSameLine = yDiff < fontSize * 0.5

      if (isSameLine) {
        currentBlock.texts.push(item.str)
        currentBlock.rects.push(rect)
        currentBlock.lastRight = x + w
        currentBlock.lastY = y
      } else {
        const yJump = yDiff > fontSize * 2.5
        if (yJump) {
          flushBlock(blocks, currentBlock, blockCounter, pageNumber)
          blockCounter++
          currentBlock = {
            texts: [item.str],
            rects: [rect],
            lastY: y,
            lastRight: x + w,
          }
        } else {
          currentBlock.texts.push(item.str)
          currentBlock.rects.push(rect)
          currentBlock.lastY = y
          currentBlock.lastRight = x + w
        }
      }
    }

    if (item.hasEOL && currentBlock) {
      // Continue the block across lines within the same paragraph
    }
  }

  if (currentBlock) {
    flushBlock(blocks, currentBlock, blockCounter, pageNumber)
  }

  return blocks
}

function flushBlock(
  blocks: BlockRecord[],
  block: { texts: string[]; rects: PdfRect[] },
  counter: number,
  pageNumber: number,
) {
  const text = block.texts.join(' ').replace(/\s+/g, ' ').trim()
  if (!text) return

  const allRects = block.rects
  const mergedRect: PdfRect = {
    x: Math.min(...allRects.map((r) => r.x)),
    y: Math.min(...allRects.map((r) => r.y)),
    width: 0,
    height: 0,
  }
  mergedRect.width =
    Math.max(...allRects.map((r) => r.x + r.width)) - mergedRect.x
  mergedRect.height =
    Math.max(...allRects.map((r) => r.y + r.height)) - mergedRect.y

  blocks.push({
    blockId: `blk_${String(pageNumber).padStart(2, '0')}_${String(counter).padStart(3, '0')}`,
    text,
    rects: [mergedRect],
  })
}

function splitSentences(text: string): string[] {
  const sentences: string[] = []
  const pattern = /[^.!?]*[.!?]+(?:\s+|$)|[^.!?]+$/g
  let match: RegExpExecArray | null

  while ((match = pattern.exec(text)) !== null) {
    const s = match[0].trim()
    if (s.length > 0) {
      sentences.push(s)
    }
  }

  if (sentences.length === 0 && text.trim()) {
    sentences.push(text.trim())
  }

  return sentences
}

function buildSentencesFromBlocks(
  blocks: BlockRecord[],
  pageNumber: number,
): SentenceRecord[] {
  const sentences: SentenceRecord[] = []
  let orderInPage = 0

  for (const block of blocks) {
    const parts = splitSentences(block.text)
    for (const part of parts) {
      orderInPage++
      sentences.push({
        sentenceId: `sent_${String(pageNumber).padStart(2, '0')}_${String(orderInPage).padStart(4, '0')}`,
        page: pageNumber,
        blockId: block.blockId,
        orderInPage,
        text: part,
        normalizedText: part.toLowerCase().replace(/\s+/g, ' ').trim(),
        rects: block.rects,
      })
    }
  }

  return sentences
}

export interface BuildPdfIndexResult {
  pageCount: number
  blockCount: number
  sentenceCount: number
}

export async function buildPdfIndex(
  pdfFilePath: string,
  indexDir: string,
  projectId: string,
): Promise<BuildPdfIndexResult> {
  const pdfjs = await loadPdfjsNode()

  if (!fs.existsSync(indexDir)) {
    fs.mkdirSync(indexDir, { recursive: true })
  }

  const data = new Uint8Array(fs.readFileSync(pdfFilePath))
  const doc = await pdfjs.getDocument({ data }).promise

  const allPages: PageTextRecord[] = []
  const allSentences: SentenceRecord[] = []
  let totalBlockCount = 0

  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const viewport = page.getViewport({ scale: 1.0 })
    const textContent = await page.getTextContent()

    const items = textContent.items
      .filter((item) => 'str' in item && typeof (item as any).str === 'string')
      .map((item) => {
        const ti = item as any
        return {
          str: ti.str,
          dir: ti.dir ?? 'ltr',
          transform: ti.transform ?? [1, 0, 0, 1, 0, 0],
          width: ti.width ?? 0,
          height: ti.height ?? 0,
          hasEOL: ti.hasEOL ?? false,
        } as TextItem
      })

    const blocks = mergeItemsIntoBlocks(items, i, viewport.height)
    totalBlockCount += blocks.length

    allPages.push({ page: i, blocks })

    const sentences = buildSentencesFromBlocks(blocks, i)
    allSentences.push(...sentences)
  }

  doc.destroy()

  const documentIndex = {
    schemaVersion: 1,
    projectId,
    pdf: {
      fileName: path.basename(pdfFilePath),
      pageCount: doc.numPages,
      textExtracted: true,
    },
    indexState: {
      status: 'ready',
      builtAt: new Date().toISOString(),
    },
    stats: {
      pageCount: doc.numPages,
      blockCount: totalBlockCount,
      sentenceCount: allSentences.length,
    },
    updatedAt: new Date().toISOString(),
  }

  const pageTextMap = {
    schemaVersion: 1,
    projectId,
    pages: allPages,
  }

  const sentenceIndex = {
    schemaVersion: 1,
    projectId,
    sentences: allSentences,
    updatedAt: new Date().toISOString(),
  }

  fs.writeFileSync(
    path.join(indexDir, 'document-index.json'),
    JSON.stringify(documentIndex, null, 2),
    'utf-8',
  )

  fs.writeFileSync(
    path.join(indexDir, 'page-text-map.json'),
    JSON.stringify(pageTextMap, null, 2),
    'utf-8',
  )

  fs.writeFileSync(
    path.join(indexDir, 'sentence-index.json'),
    JSON.stringify(sentenceIndex, null, 2),
    'utf-8',
  )

  return {
    pageCount: doc.numPages,
    blockCount: totalBlockCount,
    sentenceCount: allSentences.length,
  }
}
