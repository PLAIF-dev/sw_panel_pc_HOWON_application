import { messages } from '../../../shared/ko-KR'
import type { ReactNode } from 'react'
import panelLogo from '../../assets/panel-logo.png'
import type { RobotProxyStatus } from '../robotProxyStatus'
import { signalLabels, type FieldSignals } from '../connection/fieldSignals'
import type { RobotConnectionState, ServerConnectionState } from '../serverConnection'
import type { PanelId } from './panelLayoutConfig'

export type MainTabItem = {
  id: PanelId
  label: string
  content: ReactNode
}

type MainLayoutProps = {
  items: readonly MainTabItem[]
  activeTab: PanelId
  connectionState: ServerConnectionState
  proxy: RobotProxyStatus
  robotConnection: RobotConnectionState
  fieldSignals: FieldSignals
  onTabChange: (id: PanelId) => void
}

export function MainLayout({
  items,
  activeTab,
  connectionState,
  proxy,
  robotConnection,
  fieldSignals,
  onTabChange,
}: MainLayoutProps) {
  const activeItem = items.find(({ id }) => id === activeTab)
  const statuses = [
    [messages.serverConnection, proxy, 'connection', proxy === 'connected' ? messages.connected : messages.proxyDisconnected],
    [messages.robotConnection, robotConnection, 'connection', signalLabels[robotConnection]],
    [messages.carriageConnection, fieldSignals.carriageConnection, 'connection', signalLabels[fieldSignals.carriageConnection]],
    [messages.operationState, fieldSignals.operation, 'operation', signalLabels[fieldSignals.operation]],
  ] as const
  const alarmSignals = [
    [messages.robotDevice, fieldSignals.robotAlarm],
    [messages.carriageDevice, fieldSignals.carriageAlarm],
  ] as const
  const alarmSources = alarmSignals.filter(([, state]) => state === 'emergency').map(([source]) => source)
  const alarmStatus = alarmSources.length > 0 ? 'emergency'
    : alarmSignals.every(([, state]) => state === 'normal') ? 'normal'
      : alarmSignals.every(([, state]) => state === 'runOnly') ? 'runOnly' : 'unknown'

  return (
    <div className="main-layout" data-connection-state={connectionState}>
      <header className="topbar">
        <div className="brand"><img src={panelLogo} alt={messages.brandName} /></div>
        <nav className="main-nav" aria-label={messages.mainNavigation}>
          {items.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
              aria-current={activeTab === item.id ? 'page' : undefined}
              type="button"
              onClick={() => onTabChange(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <ul className="connection-statuses" role="list" aria-label={messages.gnbStatuses} aria-live="polite">
          {statuses.map(([label, state, kind, description]) => (
            <li key={label} data-status={state} data-kind={kind}>
              <span className="gnb-status-indicator" aria-hidden="true" />
              {label}
              <span className="gnb-status-description">
                {description}
              </span>
            </li>
          ))}
          <li className="gnb-alarm" data-status={alarmStatus}>
            <span className="gnb-status-indicator" aria-hidden="true" />
            <span>{messages.alarm}</span>
            <span className="gnb-alarm-value">
              {alarmStatus === 'emergency' ? alarmSources.join(' · ') : alarmStatus === 'runOnly' ? '—' : signalLabels[alarmStatus]}
            </span>
          </li>
        </ul>
      </header>

      <main className="main-layout-body">
        <div className="page-content" key={activeTab}>{activeItem?.content}</div>
      </main>
    </div>
  )
}
