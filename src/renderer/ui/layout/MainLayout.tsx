import { messages } from '../../../shared/ko-KR'
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import panelLogo from '../../assets/panel-logo.png'
import { TouchButton } from '../components/TouchButton'
import type { RobotProxyStatus } from '../robotProxyStatus'
import { signalLabels, type FieldSignals, type SignalState } from '../connection/fieldSignals'
import type { RobotConnectionState, ServerConnectionState } from '../serverConnection'
import { sampleAlarmBits, type SampleAlarmMasks } from '../connection/sampleAlarmMasks'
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
  testAlarms?: SampleAlarmMasks
  fieldSignals: FieldSignals
  runStartError: string | null
  onDismissRunStartError: () => void
  onTabChange: (id: PanelId) => void
}

function useAlarm(signal: SignalState) {
  const [state, setState] = useState<'clear' | 'visible' | 'recovered' | 'acknowledged'>('clear')
  if (signal === 'normal' && state === 'acknowledged') setState('clear')
  if (signal === 'normal' && state === 'visible') setState('recovered')
  if (signal === 'emergency' && (state === 'clear' || state === 'recovered')) setState('visible')
  return {
    visible: state === 'visible' || state === 'recovered',
    acknowledge() {
      if (state === 'visible') setState('acknowledged')
      if (state === 'recovered') setState('clear')
    },
  }
}

function usePendingBits(mask: number) {
  const [previous, setPrevious] = useState(0)
  const [pending, setPending] = useState(0)
  if (previous !== mask) {
    setPrevious(mask)
    setPending(pending | (mask & ~previous))
  }
  return { pending, acknowledge: () => setPending(0) }
}

export function MainLayout({
  items,
  activeTab,
  connectionState,
  proxy,
  robotConnection,
  fieldSignals,
  runStartError,
  onDismissRunStartError,
  testAlarms,
  onTabChange,
}: MainLayoutProps) {
  const activeItem = items.find(({ id }) => id === activeTab)
  const statuses = [
    [messages.serverConnection, proxy, 'connection', proxy === 'connected' ? messages.connected : messages.proxyDisconnected],
    [messages.robotConnection, robotConnection, 'connection', signalLabels[robotConnection]],
    [messages.carriageConnection, fieldSignals.carriageConnection, 'connection', signalLabels[fieldSignals.carriageConnection]],
    [messages.operationState, fieldSignals.operation, 'operation', signalLabels[fieldSignals.operation]],
  ] as const
  const robotAlarm = useAlarm(fieldSignals.robotAlarm)
  const carriageAlarm = useAlarm(fieldSignals.carriageAlarm)
  const testRobot = usePendingBits(testAlarms?.robot ?? 0)
  const testCarriage = usePendingBits(testAlarms?.carriage ?? 0)
  const alarmSources: string[] = []
  if (robotAlarm.visible) alarmSources.push(messages.robotDevice)
  if (carriageAlarm.visible) alarmSources.push(messages.carriageDevice)
  if (import.meta.env.DEV) {
    for (const { bit, message } of sampleAlarmBits.robot) {
      if (testRobot.pending & bit) alarmSources.push(message)
    }
    for (const { bit, message } of sampleAlarmBits.carriage) {
      if (testCarriage.pending & bit) alarmSources.push(message)
    }
  }
  const dialogRef = useRef<HTMLDialogElement>(null)
  const showAlarm = alarmSources.length > 0
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || !showAlarm) return
    dialog.showModal()
    return () => dialog.close()
  }, [showAlarm])

  const runErrorDialogRef = useRef<HTMLDialogElement>(null)
  const runErrorId = useId()
  const showRunStartError = runStartError !== null && !showAlarm
  useLayoutEffect(() => {
    const dialog = runErrorDialogRef.current
    if (!dialog || !showRunStartError) return
    dialog.showModal()
    return () => dialog.close()
  }, [showRunStartError])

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
        </ul>
      </header>

      <main className="main-layout-body">
        <div className="page-content" key={activeTab}>{activeItem?.content}</div>
      </main>
      <dialog ref={runErrorDialogRef} className="run-start-error-dialog" role="alertdialog"
        aria-labelledby={runErrorId} aria-describedby={`${runErrorId}-detail`}
        onCancel={(event) => { event.preventDefault(); onDismissRunStartError() }}>
        <h2 id={runErrorId}>{messages.runStartErrorTitle}</h2>
        <p id={`${runErrorId}-detail`}>
          {messages.runStartFailed}
          {runStartError && <span className="run-start-error-detail">{runStartError}</span>}
        </p>
        <TouchButton variant="primary" onClick={onDismissRunStartError}>{messages.confirm}</TouchButton>
      </dialog>
      <dialog ref={dialogRef} className="alarm-dialog" role="alertdialog"
        aria-labelledby="alarm-title" aria-describedby="alarm-sources" onCancel={(event) => event.preventDefault()}>
        <h2 id="alarm-title">{messages.emergencyAlarm}</h2>
        <ul id="alarm-sources" aria-live="polite">
          {alarmSources.map((source) => <li key={source}>{source}</li>)}
        </ul>
        <button className="touch-button primary" type="button" onClick={() => {
          robotAlarm.acknowledge()
          carriageAlarm.acknowledge()
          testRobot.acknowledge()
          testCarriage.acknowledge()
        }}>{messages.acknowledgeAlarm}</button>
      </dialog>
    </div>
  )
}
