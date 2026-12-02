import { app, session } from 'electron'
import { existsSync, readdirSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

const extensionId = 'fmkadmapgofadopljbjfkapdkoienihi'

function findChromeExtension() {
  const home = app.getPath('home')
  let chromeProfiles: string

  switch (process.platform) {
    case 'win32':
      chromeProfiles = join(
        process.env.LOCALAPPDATA || join(home, 'AppData', 'Local'),
        'Google',
        'Chrome',
        'User Data',
      )
      break
    case 'darwin':
      chromeProfiles = join(home, 'Library', 'Application Support', 'Google', 'Chrome')
      break
    default:
      chromeProfiles = join(
        process.env.CHROME_CONFIG_HOME || process.env.XDG_CONFIG_HOME || join(home, '.config'),
        'google-chrome',
      )
  }

  if (!existsSync(chromeProfiles)) return

  const extensions = readdirSync(chromeProfiles, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((profile) => join(chromeProfiles, profile.name, 'Extensions', extensionId))
    .filter((directory) => existsSync(directory))
    .flatMap((directory) => readdirSync(directory).map((version) => join(directory, version)))
    .filter((directory) => existsSync(join(directory, 'manifest.json')))

  extensions.sort((a, b) => basename(b).localeCompare(basename(a), 'en', { numeric: true }))
  return extensions[0]
}

export async function loadReactDevTools() {
  try {
    const override = process.env.REACT_DEVTOOLS_PATH
    const extensionPath = override ? resolve(override) : findChromeExtension()
    if (!extensionPath) {
      console.warn(
        'React Developer Tools was not found. Install it in Chrome or set REACT_DEVTOOLS_PATH.',
      )
      return
    }

    await session.defaultSession.extensions.loadExtension(extensionPath)
  } catch (error) {
    console.warn('Could not load React Developer Tools.', error)
  }
}
