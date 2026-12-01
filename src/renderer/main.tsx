import { locale, messages } from '../shared/ko-KR'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './ui/App'
import { createMockPanelTransport } from './ui/connection/transports/mockPanelTransport'
import { serverPanelTransport } from './ui/connection/transports/serverPanelTransport'
import './ui/styles.css'

document.documentElement.lang = locale
document.title = messages.windowTitle

const mockMode = import.meta.env.VITE_PANEL_TRANSPORT === 'mock'
const transport = mockMode ? createMockPanelTransport() : serverPanelTransport

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App transport={transport} storagePrefix={mockMode ? 'mock:' : undefined} />
  </StrictMode>,
)
