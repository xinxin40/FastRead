import { app, BrowserWindow, protocol, net, Menu } from 'electron'
import path from 'path'
import { pathToFileURL } from 'url'
import { registerIpcHandlers } from './ipc/registerIpcHandlers'
import { getSettingsSync } from './services/config/settingsService'
import { applyProxy } from './ipc/handlers/settings.handlers'

let mainWindow: BrowserWindow | null = null

function createMainWindow() {
  // 图标路径：编译后 __dirname 为 dist/main，需回退到项目根目录
  const iconPath = path.join(__dirname, '../../build/icon.png')
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
    show: false,
    titleBarStyle: 'default',
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  mainWindow.webContents.setVisualZoomLevelLimits(1, 1)
  mainWindow.webContents.on('zoom-changed', (e) => {
    e.preventDefault()
    mainWindow?.webContents.setZoomLevel(0)
  })

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'fastread-file',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      bypassCSP: true,
      stream: true,
    },
  },
])

app.whenReady().then(() => {
  protocol.handle('fastread-file', (request) => {
    const parsed = new URL(request.url)
    const filePath = decodeURIComponent(parsed.pathname.slice(1))
    const fileUrl = pathToFileURL(filePath).href
    return net.fetch(fileUrl)
  })

  Menu.setApplicationMenu(null)
  registerIpcHandlers()

  const settings = getSettingsSync()
  applyProxy(settings?.proxyUrl)

  createMainWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow()
    }
  })
})

app.on('window-all-closed', () => {
  app.quit()
})
