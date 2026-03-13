import fs from 'fs'
import path from 'path'
import { createCanvas, DOMMatrix as CanvasDOMMatrix, ImageData as CanvasImageData } from 'canvas'

function ensureNodePolyfills() {
  if (typeof (globalThis as any).DOMMatrix === 'undefined') {
    ;(globalThis as any).DOMMatrix = CanvasDOMMatrix
  }
  if (typeof (globalThis as any).ImageData === 'undefined') {
    ;(globalThis as any).ImageData = CanvasImageData
  }
  if (typeof (globalThis as any).Path2D === 'undefined') {
    const { Path2D: CanvasPath2D } = require('canvas')
    ;(globalThis as any).Path2D = CanvasPath2D
  }
}

async function loadPdfjsNode() {
  ensureNodePolyfills()
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  return pdfjs
}

export interface CaptureRect {
  page: number
  x: number
  y: number
  width: number
  height: number
}

export interface CaptureResult {
  captureId: string
  filePath: string
  width: number
  height: number
}

const RENDER_SCALE = 2

export async function capturePdfRect(
  pdfPath: string,
  rect: CaptureRect,
  captureId: string,
  outputDir: string,
): Promise<CaptureResult> {
  const pdfjs = await loadPdfjsNode()

  const data = new Uint8Array(fs.readFileSync(pdfPath))
  const doc = await pdfjs.getDocument({ data }).promise

  try {
    const page = await doc.getPage(rect.page)
    const viewport = page.getViewport({ scale: RENDER_SCALE })

    const fullCanvas = createCanvas(Math.floor(viewport.width), Math.floor(viewport.height))
    const ctx = fullCanvas.getContext('2d')

    await page.render({
      canvasContext: ctx as any,
      viewport,
    }).promise

    const sx = Math.floor(rect.x * RENDER_SCALE)
    const sy = Math.floor(rect.y * RENDER_SCALE)
    const sw = Math.floor(rect.width * RENDER_SCALE)
    const sh = Math.floor(rect.height * RENDER_SCALE)

    const clampedSw = Math.min(sw, Math.floor(viewport.width) - sx)
    const clampedSh = Math.min(sh, Math.floor(viewport.height) - sy)

    const cropCanvas = createCanvas(clampedSw, clampedSh)
    const cropCtx = cropCanvas.getContext('2d')

    const imageData = ctx.getImageData(sx, sy, clampedSw, clampedSh)
    cropCtx.putImageData(imageData, 0, 0)

    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true })
    }

    const fileName = `${captureId}.png`
    const filePath = path.join(outputDir, fileName)

    const pngBuffer = cropCanvas.toBuffer('image/png')
    fs.writeFileSync(filePath, pngBuffer)

    return {
      captureId,
      filePath,
      width: clampedSw,
      height: clampedSh,
    }
  } finally {
    await doc.destroy()
  }
}

export async function capturePdfRects(
  pdfPath: string,
  rects: { captureId: string; rect: CaptureRect }[],
  outputDir: string,
): Promise<CaptureResult[]> {
  if (rects.length === 0) return []

  const pdfjs = await loadPdfjsNode()
  const data = new Uint8Array(fs.readFileSync(pdfPath))
  const doc = await pdfjs.getDocument({ data }).promise

  const pageCache = new Map<number, any>()
  const canvasCache = new Map<number, any>()

  const results: CaptureResult[] = []

  try {
    for (const { captureId, rect } of rects) {
      if (!pageCache.has(rect.page)) {
        const page = await doc.getPage(rect.page)
        const viewport = page.getViewport({ scale: RENDER_SCALE })
        const fullCanvas = createCanvas(Math.floor(viewport.width), Math.floor(viewport.height))
        const ctx = fullCanvas.getContext('2d')

        await page.render({ canvasContext: ctx as any, viewport }).promise
        pageCache.set(rect.page, viewport)
        canvasCache.set(rect.page, ctx)
      }

      const viewport = pageCache.get(rect.page)!
      const ctx = canvasCache.get(rect.page)!

      const sx = Math.floor(rect.x * RENDER_SCALE)
      const sy = Math.floor(rect.y * RENDER_SCALE)
      const sw = Math.floor(rect.width * RENDER_SCALE)
      const sh = Math.floor(rect.height * RENDER_SCALE)

      const clampedSw = Math.min(sw, Math.floor(viewport.width) - sx)
      const clampedSh = Math.min(sh, Math.floor(viewport.height) - sy)

      if (clampedSw <= 0 || clampedSh <= 0) continue

      const cropCanvas = createCanvas(clampedSw, clampedSh)
      const cropCtx = cropCanvas.getContext('2d')

      const imageData = ctx.getImageData(sx, sy, clampedSw, clampedSh)
      cropCtx.putImageData(imageData, 0, 0)

      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true })
      }

      const fileName = `${captureId}.png`
      const filePath = path.join(outputDir, fileName)
      fs.writeFileSync(filePath, cropCanvas.toBuffer('image/png'))

      results.push({ captureId, filePath, width: clampedSw, height: clampedSh })
    }

    return results
  } finally {
    await doc.destroy()
  }
}
