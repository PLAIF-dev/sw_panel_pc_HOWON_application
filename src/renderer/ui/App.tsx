import { HubConnectionBuilder, type HubConnection } from '@microsoft/signalr'
import { useEffect, useMemo, useState } from 'react'
import { MainLayout } from './layout/MainLayout'
import { gnbItems, type PanelId } from './layout/panelLayoutConfig'
import { useServerConnectionStore } from './serverConnectionStore'
import { MonitorPanel } from './panels/MonitorPanel'
import { ParameterPanel, initialParams } from './panels/ParameterPanel'
import { SettingsPanel } from './panels/SettingsPanel'
import { StatisticsPanel } from './panels/StatisticsPanel'
import { recipes } from './panels/panelData'

type InputTarget = 'ip' | 'port' | null

function readList(key: string, fallback: string[]) {
  try {
    const saved = localStorage.getItem(key)
    return saved ? (JSON.parse(saved) as string[]) : fallback
  } catch {
    return fallback
  }
}

export default function App() {
  const [tab, setTab] = useState<PanelId>('monitor')
  const [selectedRecipe, setSelectedRecipe] = useState(() => localStorage.getItem('selected-recipe') || recipes[0])
  const [favorites, setFavorites] = useState(() => readList('favorite-recipes', []))
  const [ip, setIp] = useState(() => localStorage.getItem('server-ip') || '127.0.0.1')
  const [port, setPort] = useState(() => localStorage.getItem('server-port') || '3001')
  const [connectionMessage, setConnectionMessage] = useState('로봇 상태 스트림 연결 대기')
  const connectionState = useServerConnectionStore((state) => state.state)
  const setConnectionState = useServerConnectionStore((state) => state.setState)
  const isServerConnected = connectionState === 'connected'
  const [attemptedServerAddress, setAttemptedServerAddress] = useState('')
  const [streamMessage, setStreamMessage] = useState('수신 데이터 없음')
  const [testingConnection, setTestingConnection] = useState(false)
  const [hubConnection, setHubConnection] = useState<HubConnection | null>(null)
  const [params, setParams] = useState(initialParams)
  const [appliedParams, setAppliedParams] = useState(initialParams)
  const [keyboardParam, setKeyboardParam] = useState('float-a')
  const [keyboardValue, setKeyboardValue] = useState('12.75')
  const [inputTarget, setInputTarget] = useState<InputTarget>(null)
  const [showKeyboard, setShowKeyboard] = useState(false)
  const changedCount = useMemo(() => params.filter((param, index) => param.value !== appliedParams[index]?.value).length, [params, appliedParams])

  useEffect(() => () => { void hubConnection?.stop() }, [hubConnection])

  const chooseRecipe = (recipe: string) => {
    setSelectedRecipe(recipe)
    localStorage.setItem('selected-recipe', recipe)
  }

  const updateFavorites = (next: string[]) => {
    setFavorites(next)
    localStorage.setItem('favorite-recipes', JSON.stringify(next))
  }

  const updateParam = (id: string, value: string) => {
    setParams((current) => current.map((param) => param.id === id ? { ...param, value } : param))
  }

  const keypad = (key: string) => {
    if (inputTarget === 'ip') {
      setIp((value) => key === '⌫' ? value.slice(0, -1) : value + key)
      return
    }
    if (inputTarget === 'port') {
      setPort((value) => key === '⌫' ? value.slice(0, -1) : value + key)
      return
    }
    setKeyboardValue((value) => {
      if (key === '완료') {
        updateParam(keyboardParam, value)
        setShowKeyboard(false)
        return value
      }
      if (key === '지우기') return ''
      if (key === '±') return value.startsWith('-') ? value.slice(1) : `-${value}`
      if (key === '⌫') return value.slice(0, -1)
      if (key === '.' && value.includes('.')) return value
      return value + key
    })
  }

  const chooseKeyboardParam = (id: string, value: string) => {
    setKeyboardParam(id)
    setKeyboardValue(value)
    setInputTarget(null)
    setShowKeyboard(true)
  }

  const saveServer = () => {
    localStorage.setItem('server-ip', ip)
    localStorage.setItem('server-port', port)
    setConnectionState('disconnected')
    setHubConnection(null)
    setConnectionMessage(ip && port ? '저장됨 · SignalR 테스트를 실행해 주세요' : 'IP와 포트를 입력해 주세요')
  }

  const testSignalR = async () => {
    if (!ip || !port) {
      setConnectionMessage('IP와 포트를 입력해 주세요')
      return
    }
    setAttemptedServerAddress(`${ip}:${port}`)
    setTestingConnection(true)
    setConnectionState('connecting')
    setConnectionMessage('로봇 상태 허브 연결 중…')
    setStreamMessage('수신 대기 중')
    try {
      await hubConnection?.stop()
      const connection = new HubConnectionBuilder()
        .withUrl(`http://${ip}:${port}/hubs/robot-state`)
        .withAutomaticReconnect({
          nextRetryDelayInMilliseconds: (context) => context.elapsedMilliseconds < 60_000 ? 2_000 : 10_000,
        })
        .build()
      connection.on('StreamStateResponse', (payload: unknown) => {
        setStreamMessage(JSON.stringify(payload))
      })
      connection.onreconnecting(() => {
        setConnectionState('connecting')
        setConnectionMessage('연결이 끊겨 재연결 중…')
      })
      connection.onreconnected(async () => {
        await connection.invoke('Subscribe')
        setConnectionState('connected')
        setConnectionMessage('연결됨 · 로봇 상태 스트림 구독 중')
      })
      connection.onclose((error) => {
        setConnectionState('disconnected')
        setConnectionMessage(error ? `연결 종료 · ${error.message}` : 'SignalR 연결이 종료되었습니다')
      })
      await connection.start()
      await connection.invoke('Subscribe')
      setHubConnection(connection)
      setConnectionState('connected')
      setConnectionMessage('연결됨 · 로봇 상태 스트림 구독 중')
      localStorage.setItem('server-ip', ip)
      localStorage.setItem('server-port', port)
    } catch (error) {
      setConnectionState('disconnected')
      setConnectionMessage(`연결 실패 · ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      setTestingConnection(false)
    }
  }

  return (
    <MainLayout
      navItems={gnbItems}
      activeNavItem={tab}
      connectionState={connectionState}
      serverAddress={attemptedServerAddress}
      onNavigate={setTab}
    >
      <div className="page-content">
        {tab === 'monitor' && <MonitorPanel connected={isServerConnected} favorites={favorites} selectedRecipe={selectedRecipe} onSelectRecipe={chooseRecipe} />}
        {tab === 'parameters' && <ParameterPanel
          connected={isServerConnected}
          selectedRecipe={selectedRecipe}
          params={params}
          appliedParams={appliedParams}
          changedCount={changedCount}
          keyboardParam={keyboardParam}
          keyboardValue={keyboardValue}
          onUpdateParam={updateParam}
          onChooseKeyboardParam={chooseKeyboardParam}
          onKeypad={keypad}
          onCancelChanges={() => setParams(appliedParams)}
          onApplyChanges={() => setAppliedParams(params)}
        />}
        {tab === 'statistics' && <StatisticsPanel connected={isServerConnected} selectedRecipe={selectedRecipe} />}
        {tab === 'settings' && <SettingsPanel
          connected={isServerConnected}
          favorites={favorites}
          recipes={recipes}
          connectionState={connectionState}
          connectionMessage={connectionMessage}
          streamMessage={streamMessage}
          ip={ip}
          port={port}
          testingConnection={testingConnection}
          onUpdateFavorites={updateFavorites}
          onOpenKeyboard={(target) => { setInputTarget(target); setShowKeyboard(true) }}
          onSaveServer={saveServer}
          onTestConnection={() => { void testSignalR() }}
        />}
      </div>

      {showKeyboard && (inputTarget !== null || isServerConnected) && <div className="keyboard-overlay" onClick={() => { setShowKeyboard(false); setInputTarget(null) }}><div className="floating-keyboard" onClick={(event) => event.stopPropagation()}><div className="keyboard-title"><span>{inputTarget === 'ip' ? '서버 IP 주소 입력' : inputTarget === 'port' ? '서버 포트 입력' : '숫자 값 입력'}</span><button onClick={() => { setShowKeyboard(false); setInputTarget(null) }}>×</button></div><div className="keyboard-grid">{(inputTarget === 'ip' ? ['1','2','3','4','5','6','7','8','9','.','0','⌫'] : ['7','8','9','4','5','6','1','2','3','-','0','⌫']).map((key) => <button key={key} onClick={() => keypad(key)}>{key}</button>)}</div><button className="touch-button primary keyboard-done" onClick={() => { if (inputTarget === null) updateParam(keyboardParam, keyboardValue); setInputTarget(null); setShowKeyboard(false) }}>입력 완료</button></div></div>}
    </MainLayout>
  )
}
