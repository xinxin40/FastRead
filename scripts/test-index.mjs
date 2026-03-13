import fs from 'fs'
import path from 'path'

async function main() {
  try {
    const canvas = await import('canvas')
    if (typeof globalThis.DOMMatrix === 'undefined' && canvas.DOMMatrix) {
      globalThis.DOMMatrix = canvas.DOMMatrix
    }
    if (typeof globalThis.ImageData === 'undefined' && canvas.ImageData) {
      globalThis.ImageData = canvas.ImageData
    }
    if (typeof globalThis.Path2D === 'undefined' && canvas.Path2D) {
      globalThis.Path2D = canvas.Path2D
    }
    console.log('[OK] canvas polyfills loaded')
  } catch (e) {
    console.log('[WARN] canvas not available:', e.message)
  }

  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
    console.log('[OK] pdfjs-dist loaded')

    const pdfPath = 'D:\\VibeCoding\\FastRead\\Reading\\SkillRL [2602.08234]\\SkillRL [2602.08234].pdf'
    const data = new Uint8Array(fs.readFileSync(pdfPath))
    console.log(`[OK] PDF read, ${data.length} bytes`)

    const doc = await pdfjs.getDocument({ data }).promise
    console.log(`[OK] PDF opened, ${doc.numPages} pages`)

    const page = await doc.getPage(1)
    const viewport = page.getViewport({ scale: 1.0 })
    const textContent = await page.getTextContent()
    console.log(`[OK] Page 1: ${textContent.items.length} text items, viewport ${viewport.width}x${viewport.height}`)

    doc.destroy()
    console.log('[OK] All good - pdfjs works in Node')
  } catch (e) {
    console.error('[ERROR]', e.message)
    console.error(e.stack)
  }
}

main()
