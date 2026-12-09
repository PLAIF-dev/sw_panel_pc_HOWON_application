import { messages } from '../shared/ko-KR'
import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'
import { loadReactDevTools } from './reactDevTools'

function createWindow() {
  const rendererUrl = process.env.ELECTRON_RENDERER_URL
  const isReviewBuild = import.meta.env.MODE === 'windows-dev'
  const window = new BrowserWindow({
    title: isReviewBuild ? `${messages.windowTitle} (개발자 확인용)` : messages.windowTitle,
    ...(rendererUrl
      ? { width: 1280, height: 800 }
      : isReviewBuild
        ? { width: 1920, height: 1080, resizable: true }
        : {
            width: 1920,
            height: 1080,
            minWidth: 1920,
            minHeight: 1080,
            maxWidth: 1920,
            maxHeight: 1080,
            resizable: false,
            fullscreen: true,
            kiosk: true,
          }),
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (isReviewBuild) window.on('page-title-updated', (event) => event.preventDefault())

  if (rendererUrl) {
    window.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown' || !['F11', 'F12'].includes(input.key)) return

      event.preventDefault()
      if (input.isAutoRepeat) return

      if (input.key === 'F12') {
        window.webContents.toggleDevTools()
      } else {
        window.setFullScreen(!window.isFullScreen())
      }
    })

    void window.loadURL(rendererUrl)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(async () => {
  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) await loadReactDevTools()

  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
