import { ipcMain } from 'electron'
import { CHANNELS } from '@shared/contracts/channels'
import { settingsHandlers } from './handlers/settings.handlers'
import { libraryHandlers } from './handlers/library.handlers'
import { projectHandlers } from './handlers/project.handlers'
import { questionsHandlers } from './handlers/questions.handlers'
import { annotationsHandlers } from './handlers/annotations.handlers'
import { chatsHandlers } from './handlers/chats.handlers'
import { summaryHandlers } from './handlers/summary.handlers'
import { searchHandlers } from './handlers/search.handlers'

type HandlerMap = Record<string, (...args: any[]) => Promise<any>>

function registerHandlers(handlers: HandlerMap) {
  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, async (_event, ...args) => {
      try {
        return await handler(...args)
      } catch (error: any) {
        return {
          ok: false,
          error: {
            code: 'INTERNAL_ERROR',
            message: error?.message ?? 'Unknown error',
          },
        }
      }
    })
  }
}

export function registerIpcHandlers() {
  registerHandlers(settingsHandlers)
  registerHandlers(libraryHandlers)
  registerHandlers(projectHandlers)
  registerHandlers(questionsHandlers)
  registerHandlers(annotationsHandlers)
  registerHandlers(chatsHandlers)
  registerHandlers(summaryHandlers)
  registerHandlers(searchHandlers)
}
