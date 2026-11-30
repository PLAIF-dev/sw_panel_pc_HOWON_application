import type { ReactNode } from 'react'
import panelLogo from '../../assets/panel-logo.png'
import type { ServerConnectionState } from '../serverConnectionStore'

export type MainNavItem = {
  id: string
  label: string
}

type MainLayoutProps = {
  children: ReactNode
  navItems: MainNavItem[]
  activeNavItem: string
  connectionState: ServerConnectionState
  serverAddress: string
  onNavigate: (id: string) => void
}

const connectionLabels: Record<ServerConnectionState, string> = {
  disconnected: '연결 끊김',
  connecting: '연결 중',
  connected: '연결됨',
}

export function MainLayout({
  children,
  navItems,
  activeNavItem,
  connectionState,
  serverAddress,
  onNavigate,
}: MainLayoutProps) {
  return (
    <div className="main-layout" data-connection-state={connectionState}>
      <header className="topbar">
        <div className="brand"><img src={panelLogo} alt="PLAiF" /></div>
        <nav className="main-nav" aria-label="주요 메뉴">
          {navItems.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${activeNavItem === item.id ? 'active' : ''}`}
              aria-current={activeNavItem === item.id ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className={`connection-pill connection-${connectionState}`}>
          <i className="status-dot" />
          <span>{connectionLabels[connectionState]}</span>
          <small>{serverAddress || '서버 미설정'}</small>
        </div>
      </header>

      <div className="main-layout-body">{children}</div>

      {/* TODO(alarm-host): Toast와 알림 UI는 요구사항에 따라 Electron main 프로세스로 이관할 수 있다. */}
      {/* Connection state is rendered from Zustand; all content outside server settings is gated. */}
    </div>
  )
}
