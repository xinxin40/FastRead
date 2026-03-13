import { CHANNELS } from '@shared/contracts/channels'
import type { ApiResult } from '@shared/types/common'
import type { AnnotationGroupRecord } from '@shared/types/annotation'
import type {
  AddAnnotationRectInput,
  GetAnnotationGroupsOutput,
  TranslateAllAnnotationGroupsOutput,
} from '@shared/contracts/ipc-types'
import { getSettingsSync } from '../../services/config/settingsService'
import { translateImagesStreaming, clearSession as clearAiSession } from '../../services/ai/openaiClient'
import fs from 'fs'
import path from 'path'

function getAnnotationsPath(projectId: string): string | null {
  const settings = getSettingsSync()
  if (!settings?.internalDataRootDir) return null
  return path.join(settings.internalDataRootDir, projectId, 'annotations', 'annotation-groups.json')
}

function getCapturesDir(projectId: string): string | null {
  const settings = getSettingsSync()
  if (!settings?.internalDataRootDir) return null
  return path.join(settings.internalDataRootDir, projectId, 'captures', 'images')
}

function readGroups(projectId: string): AnnotationGroupRecord[] {
  const filePath = getAnnotationsPath(projectId)
  if (!filePath || !fs.existsSync(filePath)) return []
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'))
    return raw.groups ?? []
  } catch {
    return []
  }
}

function writeGroups(projectId: string, groups: AnnotationGroupRecord[]) {
  const filePath = getAnnotationsPath(projectId)
  if (!filePath) return
  const dir = path.dirname(filePath)
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  const data = {
    schemaVersion: 1,
    projectId,
    groups,
    updatedAt: new Date().toISOString(),
  }
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8')
}

function makeColorToken(order: number): string {
  return `color_${order}`
}

async function getAnnotationGroups(projectId: string): Promise<ApiResult<GetAnnotationGroupsOutput>> {
  return { ok: true, data: { groups: readGroups(projectId) } }
}

async function startAnnotationSession(projectId: string): Promise<ApiResult<void>> {
  return { ok: true, data: undefined }
}

async function addRect(projectId: string, input: AddAnnotationRectInput): Promise<ApiResult<AnnotationGroupRecord>> {
  const groups = readGroups(projectId)
  let activeGroup = groups.filter(g => g.status === 'active').pop()

  if (!activeGroup) {
    const order = groups.length + 1
    activeGroup = {
      groupId: `ag_${String(order).padStart(3, '0')}`,
      order,
      colorToken: makeColorToken(order),
      status: 'active',
      createdAt: new Date().toISOString(),
      rects: [],
      translation: { status: 'idle', resultBlocks: [], displayText: '' },
    }
    groups.push(activeGroup)
  }

  const rectId = `rect_${String(groups.reduce((c, g) => c + g.rects.length, 0) + 1).padStart(3, '0')}`
  const captureId = `cap_${rectId.replace('rect_', '')}`

  activeGroup.rects.push({
    rectId,
    page: input.page,
    x: input.x,
    y: input.y,
    width: input.width,
    height: input.height,
    selectionOrder: activeGroup.rects.length + 1,
    captureId,
  })

  writeGroups(projectId, groups)

  if (input.captureBase64) {
    const capturesDir = getCapturesDir(projectId)
    if (capturesDir) {
      if (!fs.existsSync(capturesDir)) fs.mkdirSync(capturesDir, { recursive: true })
      const capFile = path.join(capturesDir, `${captureId}.png`)
      fs.writeFileSync(capFile, Buffer.from(input.captureBase64, 'base64'))
      console.log(`[capture] Saved ${captureId} from renderer (page ${input.page})`)
    }
  }

  return { ok: true, data: activeGroup }
}

async function nextGroup(projectId: string): Promise<ApiResult<AnnotationGroupRecord>> {
  const groups = readGroups(projectId)
  const order = groups.length + 1
  const newGroup: AnnotationGroupRecord = {
    groupId: `ag_${String(order).padStart(3, '0')}`,
    order,
    colorToken: makeColorToken(order),
    status: 'active',
    createdAt: new Date().toISOString(),
    rects: [],
    translation: { status: 'idle', resultBlocks: [], displayText: '' },
  }
  groups.push(newGroup)
  writeGroups(projectId, groups)
  return { ok: true, data: newGroup }
}

async function undoCurrentSession(projectId: string): Promise<ApiResult<GetAnnotationGroupsOutput>> {
  const groups = readGroups(projectId)
  const capturesDir = getCapturesDir(projectId)

  const activeGroups = groups.filter(g => g.status === 'active')
  if (activeGroups.length === 0) {
    return { ok: true, data: { groups } }
  }

  const lastGroup = activeGroups[activeGroups.length - 1]

  if (lastGroup.rects.length > 0) {
    const removed = lastGroup.rects.pop()
    if (removed && capturesDir) {
      const capFile = path.join(capturesDir, `${removed.captureId}.png`)
      if (fs.existsSync(capFile)) fs.unlinkSync(capFile)
    }
  } else {
    const idx = groups.indexOf(lastGroup)
    if (idx >= 0) {
      groups.splice(idx, 1)
    }

    if (activeGroups.length >= 2) {
      const prevGroup = activeGroups[activeGroups.length - 2]
      if (prevGroup.rects.length > 0) {
        const removed = prevGroup.rects.pop()
        if (removed && capturesDir) {
          const capFile = path.join(capturesDir, `${removed.captureId}.png`)
          if (fs.existsSync(capFile)) fs.unlinkSync(capFile)
        }
      }
    }
  }

  writeGroups(projectId, groups)
  return { ok: true, data: { groups } }
}

async function deleteLastGroup(projectId: string): Promise<ApiResult<GetAnnotationGroupsOutput>> {
  const groups = readGroups(projectId)
  const lastActive = [...groups].reverse().findIndex(g => g.status === 'active')
  if (lastActive >= 0) {
    groups[groups.length - 1 - lastActive].status = 'deleted'
  }
  writeGroups(projectId, groups)
  return { ok: true, data: { groups } }
}

async function clearAll(projectId: string): Promise<ApiResult<void>> {
  writeGroups(projectId, [])

  const capturesDir = getCapturesDir(projectId)
  if (capturesDir && fs.existsSync(capturesDir)) {
    const files = fs.readdirSync(capturesDir)
    for (const f of files) {
      try { fs.unlinkSync(path.join(capturesDir, f)) } catch { /* ignore */ }
    }
  }

  console.log(`[annotations] Cleared all annotations for project ${projectId}`)
  return { ok: true, data: undefined }
}

async function translateGroups(
  projectId: string,
  shouldTranslate: (g: AnnotationGroupRecord) => boolean,
): Promise<ApiResult<TranslateAllAnnotationGroupsOutput>> {
  const groups = readGroups(projectId)
  const capturesDir = getCapturesDir(projectId)

  for (const g of groups) {
    if (!shouldTranslate(g)) continue
    if (g.rects.length === 0) continue

    g.translation.status = 'processing'
    g.translation.requestedAt = new Date().toISOString()
    writeGroups(projectId, groups)

    try {
      const images: { base64: string; mimeType: string }[] = []

      for (const rect of g.rects) {
        if (!capturesDir) continue
        const capFile = path.join(capturesDir, `${rect.captureId}.png`)
        if (fs.existsSync(capFile)) {
          const buf = fs.readFileSync(capFile)
          images.push({ base64: buf.toString('base64'), mimeType: 'image/png' })
        }
      }

      if (images.length === 0) {
        g.translation.status = 'failed'
        g.translation.displayText = 'No capture images found for this group.'
        writeGroups(projectId, groups)
        continue
      }

      console.log(`[translate] Group ${g.groupId}: sending ${images.length} image(s) to AI (streaming)`)

      const result = await translateImagesStreaming(projectId, g.groupId, images)

      g.translation.status = 'completed'
      g.translation.displayText = result.text
      g.translation.model = result.model
      g.translation.completedAt = new Date().toISOString()
      g.translation.resultBlocks = [
        {
          blockId: `tb_${g.groupId}_1`,
          order: 1,
          sourceCaptureIds: g.rects.map((r) => r.captureId),
          text: result.text,
        },
      ]

      console.log(`[translate] Group ${g.groupId}: translation completed (${result.text.length} chars)`)
    } catch (err: any) {
      console.error(`[translate] Group ${g.groupId} failed:`, err.message)
      g.translation.status = 'failed'
      g.translation.displayText = `Translation failed: ${err.message}`
    }

    writeGroups(projectId, groups)
  }

  return { ok: true, data: { groups: readGroups(projectId) } }
}

async function translateNew(projectId: string): Promise<ApiResult<TranslateAllAnnotationGroupsOutput>> {
  return translateGroups(projectId, (g) =>
    g.status === 'active' && (g.translation.status === 'idle' || g.translation.status === 'failed'),
  )
}

async function translateAll(projectId: string): Promise<ApiResult<TranslateAllAnnotationGroupsOutput>> {
  const groups = readGroups(projectId)
  for (const g of groups) {
    if (g.status !== 'active' || g.rects.length === 0) continue
    g.translation = { status: 'idle', resultBlocks: [], displayText: '' }
  }
  writeGroups(projectId, groups)

  clearAiSession(projectId)

  return translateGroups(projectId, (g) =>
    g.status === 'active' && g.translation.status === 'idle',
  )
}

async function handleClearSession(projectId: string): Promise<ApiResult<void>> {
  clearAiSession(projectId)
  console.log(`[annotations] Cleared AI session for project ${projectId}`)
  return { ok: true, data: undefined }
}

export const annotationsHandlers = {
  [CHANNELS.ANNOTATIONS_GET_GROUPS]: getAnnotationGroups,
  [CHANNELS.ANNOTATIONS_START_SESSION]: startAnnotationSession,
  [CHANNELS.ANNOTATIONS_ADD_RECT]: addRect,
  [CHANNELS.ANNOTATIONS_NEXT_GROUP]: nextGroup,
  [CHANNELS.ANNOTATIONS_UNDO]: undoCurrentSession,
  [CHANNELS.ANNOTATIONS_DELETE_LAST]: deleteLastGroup,
  [CHANNELS.ANNOTATIONS_CLEAR_ALL]: clearAll,
  [CHANNELS.ANNOTATIONS_TRANSLATE_NEW]: translateNew,
  [CHANNELS.ANNOTATIONS_TRANSLATE_ALL]: translateAll,
  [CHANNELS.ANNOTATIONS_CLEAR_SESSION]: handleClearSession,
}
