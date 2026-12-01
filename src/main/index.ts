import { messages } from '../shared/ko-KR'
import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'

function createWindow() {
  const rendererUrl = process.env.ELECTRON_RENDERER_URL
  const isDev = Boolean(rendererUrl)
  const window = new BrowserWindow({
    title: messages.windowTitle,
    ...(isDev
      ? { width: 1280, height: 800 }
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
      preload: join(__dirname, '../preload/index.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (rendererUrl) {
    window.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown' || input.key !== 'F11') return

      event.preventDefault()
      if (!input.isAutoRepeat) window.setFullScreen(!window.isFullScreen())
    })

    void window.loadURL(rendererUrl)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
