import { HubConnectionBuilder, type HubConnection } from '@microsoft/signalr'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { MainLayout } from './layout/MainLayout'
import { useServerConnectionStore } from './serverConnectionStore'

type Tab = 'monitor' | 'parameters' | 'statistics' | 'settings'
type Param = { id: string; name: string; type: '불린' | '정수' | '실수'; value: string }
const tabs: { id: Tab; label: string }[] = [
  { id: 'monitor', label: '모니터 및 제어' },
  { id: 'parameters', label: '파라미터 변경' },
  { id: 'statistics', label: '통계' },
  { id: 'settings', label: '설정' },
]
const recipes = Array.from({ length: 9 }, (_, i) => `레시피 ${i + 1}`)
const initialParams: Param[] = [
  { id: 'bool-a', name: '불린 파라미터 A', type: '불린', value: '켜기' },
  { id: 'bool-b', name: '불린 파라미터 B', type: '불린', value: '켜기' },
  { id: 'int-a', name: '정수 파라미터 A', type: '정수', value: '3' },
  { id: 'int-b', name: '정수 파라미터 B', type: '정수', value: '0' },
  { id: 'float-a', name: '실수 파라미터 A', type: '실수', value: '12.75' },
  { id: 'float-b', name: '실수 파라미터 B', type: '실수', value: '0.8' },
]

function readList(key: string, fallback: string[]) {
  try {
    const saved = localStorage.getItem(key)
    return saved ? (JSON.parse(saved) as string[]) : fallback
  } catch {
    return fallback
  }
}

export default function App() {
  const [tab, setTab] = useState<Tab>('monitor')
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
  const [mode, setMode] = useState<'운전준비' | '수동제어'>('운전준비')
  const [params, setParams] = useState(initialParams)
  const [appliedParams, setAppliedParams] = useState(initialParams)
  const [keyboardParam, setKeyboardParam] = useState('float-a')
  const [keyboardValue, setKeyboardValue] = useState('12.75')
  const [inputTarget, setInputTarget] = useState<'ip' | 'port' | null>(null)
  const [showKeyboard, setShowKeyboard] = useState(false)
  const changedCount = useMemo(() => params.filter((p, i) => p.value !== appliedParams[i]?.value).length, [params, appliedParams])

  useEffect(() => () => { void hubConnection?.stop() }, [hubConnection])
  const chooseRecipe = (recipe: string) => {
    setSelectedRecipe(recipe)
    localStorage.setItem('selected-recipe', recipe)
  }
  const updateFavorites = (next: string[]) => {
    setFavorites(next)
    localStorage.setItem('favorite-recipes', JSON.stringify(next))
  }
  const updateParam = (id: string, value: string) => setParams((current) => current.map((p) => p.id === id ? { ...p, value } : p))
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
      if (key === '완료') { updateParam(keyboardParam, value); setShowKeyboard(false); return value }
      if (key === '지우기') return ''
      if (key === '±') return value.startsWith('-') ? value.slice(1) : `-${value}`
      if (key === '⌫') return value.slice(0, -1)
      if (key === '.' && value.includes('.')) return value
      return value + key
    })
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
      navItems={tabs}
      activeNavItem={tab}
      connectionState={connectionState}
      serverAddress={attemptedServerAddress}
      onNavigate={(id) => setTab(id as Tab)}
    >
      <main className="page-content">
        {tab === 'monitor' && <ConnectionGate connected={isServerConnected}><section className="monitor-layout">
          <div className="column-stack">
            <section className="panel mode-panel">
              <div className="section-heading"><div><h1>제어 모드</h1></div></div>
              <div className="mode-switch">
                {(['운전준비', '수동제어'] as const).map((item) => <button key={item} disabled className={`touch-button mode-button ${mode === item ? 'selected' : ''}`} onClick={() => setMode(item)}>{item}<small>{item === '운전준비' ? '상위 PLC 자동 실행' : '패널 앱 수동 실행'}</small></button>)}
              </div>
            </section>
            <section className="panel favorites-panel">
              <div className="section-heading"><div><h2>즐겨찾기 레시피</h2></div><span className="counter-badge">{favorites.length} / 4</span></div>
              {favorites.length ? <div className="recipe-grid compact">{favorites.map((recipe) => <button key={recipe} disabled className={`touch-button recipe-button ${selectedRecipe === recipe ? 'selected' : ''}`} onClick={() => chooseRecipe(recipe)}>{recipe}</button>)}</div> : <div className="empty-note">즐겨찾기 레시피가 없습니다.<br />설정에서 자주 쓰는 레시피를 등록해 주세요.</div>}
            </section>
            <section className="panel execution-panel">
              <div className="section-heading"><div><h2>실행 제어</h2></div><span className="run-state"><i />대기</span></div>
              <div className="run-actions">
                <button className="touch-button primary" disabled>실행<span>RUN</span></button>
                <button className="touch-button" disabled>일시정지</button>
                <button className="touch-button" disabled>재개</button>
                <button className="touch-button danger-outline" disabled>정지</button>
              </div>
              <p className="helper-text">서버 연결 후 실행할 수 있습니다.</p>
            </section>
          </div>
          <div className="column-stack right-column">
            <section className="panel summary-panel">
              <div className="section-heading"><div><h2>생산 모니터</h2></div></div>
              <div className="selected-recipe-strip"><span>선택 레시피</span><strong>{selectedRecipe}</strong></div>
              <div className="metric-grid">
                <Metric label="오늘 생산량" value="—" unit="개" icon="↗" />
                <Metric label="오늘 에러 발생량" value="—" unit="건" icon="!" alert />
                <Metric label="최근 사이클 타임" value="—" unit="초" icon="◷" />
              </div>
              <div className="data-placeholder"><span className="placeholder-orbit">↻</span><div><b>실시간 데이터를 기다리고 있습니다</b><small>서버에 연결하면 선택한 레시피의 현황이 표시됩니다.</small></div></div>
            </section>
            <section className="panel manual-panel">
              <div className="section-heading"><div><h2>수동 조작</h2></div><span className="lock-badge">연결 후 사용 가능</span></div>
              <p className="panel-description">수동제어 모드 · 레시피 대기 상태에서만 사용할 수 있습니다.</p>
              <div className="guided-control"><div><b>핸드가이디드</b><span>전체 관절 수동 이동 허용</span></div><button disabled className="touch-button">핸드가이디드 켜기 <span className="arrow">→</span></button></div>
              <div className="magnet-grid">{['왼팔 자력', '오른팔 자력'].map((arm) => <div className="magnet-card" key={arm}><b>{arm}</b><div><button disabled className="touch-button">켜기</button><button disabled className="touch-button">끄기</button></div></div>)}</div>
            </section>
          </div>
        </section></ConnectionGate>}

        {tab === 'parameters' && <ConnectionGate connected={isServerConnected}><section className="parameter-layout">
          <section className="panel parameter-panel">
            <div className="section-heading"><div><h1>런타임 파라미터</h1></div><span className="recipe-tag">{selectedRecipe}</span></div>
            <p className="panel-description">레시피 파라미터를 수정하고 적용합니다. 실행 중에도 변경 사항을 적용할 수 있습니다.</p>
            <div className="parameter-table">
              <div className="parameter-head"><span>파라미터 이름</span><span>형식</span><span>값</span><span>상태</span></div>
              {params.map((param, index) => <div className="parameter-row" key={param.id}>
                <strong>{param.name}</strong><span className="type-label">{param.type}</span>
                <div className="parameter-value">
                  {param.type === '불린' ? <div className="toggle-group"><button disabled className={param.value === '켜기' ? 'chosen' : ''} onClick={() => updateParam(param.id, '켜기')}>켜기</button><button disabled className={param.value === '끄기' ? 'chosen' : ''} onClick={() => updateParam(param.id, '끄기')}>끄기</button></div> : param.type === '정수' ? <div className="stepper"><button disabled onClick={() => updateParam(param.id, String(Number(param.value) - 1))}>−</button><button disabled className="value-field" onClick={() => { setKeyboardParam(param.id); setKeyboardValue(param.value); setInputTarget(null); setShowKeyboard(true) }}>{param.value}</button><button disabled onClick={() => updateParam(param.id, String(Number(param.value) + 1))}>＋</button></div> : <button disabled className={`value-field decimal ${keyboardParam === param.id ? 'focus' : ''}`} onClick={() => { setKeyboardParam(param.id); setKeyboardValue(param.value); setInputTarget(null); setShowKeyboard(true) }}>{param.value}</button>}
                </div>
                <span className={`change-state ${param.value !== appliedParams[index]?.value ? 'changed' : ''}`}>{param.value !== appliedParams[index]?.value ? '변경됨' : '—'}</span>
              </div>)}
            </div>
            <div className="parameter-footer"><span>적용 전 변경 <b>{changedCount}개</b><small> · 적용 전까지 반영되지 않음</small></span><div><button className="touch-button" disabled onClick={() => setParams(appliedParams)}>취소</button><button className="touch-button primary" disabled onClick={() => setAppliedParams(params)}>적용 <span>→</span></button></div></div>
          </section>
          <aside className="panel keypad-panel"><div className="section-heading"><div><h2>가상 키보드</h2></div><span className="keypad-icon">⌗</span></div><div className="keypad-label">{params.find((p) => p.id === keyboardParam)?.name ?? '숫자 입력'}</div><div className="keypad-display">{keyboardValue || '0'}</div><div className="keypad-grid">{['7','8','9','4','5','6','1','2','3','±','0','.'].map((key) => <button key={key} className="key-button" onClick={() => keypad(key)}>{key}</button>)}</div><div className="keypad-bottom"><button className="touch-button" onClick={() => keypad('지우기')}>지우기</button><button className="touch-button primary" onClick={() => keypad('완료')}>입력 완료</button></div></aside>
        </section></ConnectionGate>}

        {tab === 'statistics' && <ConnectionGate connected={isServerConnected}><section className="panel statistics-panel">
          <div className="section-heading"><div><h1>일자별 통계</h1></div><span className="range-chip">최근 30일</span></div>
          <p className="panel-description">레시피별 생산량과 사이클 타임을 확인합니다. 에러로 종료된 사이클은 생산량과 사이클 타임에서 제외됩니다.</p>
          <div className="stats-summary"><div><small>대상 레시피</small><strong>{selectedRecipe}</strong></div><div><small>조회 기간</small><strong>최근 30일 <span>↘</span></strong></div><div><small>데이터 상태</small><strong className="muted-value">서버 연결 대기</strong></div></div>
          <div className="table-scroll"><table><thead><tr><th>날짜</th><th>생산량 <small>(개)</small></th><th>에러 발생량 <small>(건)</small></th><th>평균 사이클 타임 <small>(초)</small></th><th>최소 사이클 타임 <small>(초)</small></th><th>최대 사이클 타임 <small>(초)</small></th></tr></thead><tbody>{Array.from({ length: 30 }, (_, i) => <tr key={i}><td>{formatDate(i)}{i === 0 && <em>오늘</em>}</td><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td></tr>)}</tbody></table></div>
          <div className="table-foot"><span>최근 30일 기록</span><span><i className="status-dot" /> 연결 시 데이터가 자동으로 갱신됩니다</span></div>
        </section></ConnectionGate>}

        {tab === 'settings' && <section className="settings-layout">
          <ConnectionGate connected={isServerConnected}><section className="panel favorites-settings">
            <div className="section-heading"><div><h1>즐겨찾기 레시피</h1></div><span className="counter-badge">{favorites.length} / 4</span></div>
            <p className="panel-description">모니터 화면에 표시할 레시피를 최대 4개까지 등록할 수 있습니다.</p>
            <div className="favorite-slots">{Array.from({ length: 4 }, (_, i) => favorites[i] ? <div className="favorite-slot filled" key={favorites[i]}><b>{favorites[i]}</b><button className="remove-button" onClick={() => updateFavorites(favorites.filter((recipe) => recipe !== favorites[i]))}>빼기</button><span className="slot-number">0{i + 1}</span></div> : <div className="favorite-slot empty" key={`empty-${i}`}><span>비어 있음</span><span className="slot-number">0{i + 1}</span></div>)}</div>
            <div className="section-subhead"><div><h2>등록된 레시피</h2><span>눌러서 즐겨찾기에 추가</span></div><small>{favorites.length < 4 ? `${4 - favorites.length}개 더 등록 가능` : '최대 등록 수에 도달했습니다'}</small></div>
            <div className="recipe-grid all-recipes">{recipes.map((recipe) => <button key={recipe} disabled={favorites.includes(recipe) || favorites.length >= 4} className={`touch-button recipe-button ${favorites.includes(recipe) ? 'in-favorites' : ''}`} onClick={() => updateFavorites([...favorites, recipe])}>{recipe}<span>{favorites.includes(recipe) ? '등록됨' : '＋'}</span></button>)}</div>
          </section></ConnectionGate>
          <aside className="panel server-settings">
            <div className="section-heading"><div><h2>서버 연결</h2></div><span className="connection-icon">⌁</span></div>
            <div className="server-status-card"><i className="status-dot" /><div><b>{connectionState === 'connected' ? '연결됨' : connectionState === 'connecting' ? '연결 중' : '연결되지 않음'}</b><small>{connectionMessage}</small></div></div>
            <label className="input-label" htmlFor="server-ip">서버 IP 주소</label><button id="server-ip" className="server-input" onClick={() => { setInputTarget('ip'); setShowKeyboard(true) }}>{ip || '예: 192.168.0.10'}<span>⌨</span></button>
            <label className="input-label" htmlFor="server-port">포트</label><button id="server-port" className="server-input" onClick={() => { setInputTarget('port'); setShowKeyboard(true) }}>{port || '예: 8080'}<span>⌨</span></button>
            <button className="touch-button save-connect" onClick={saveServer}>주소 저장</button>
            <button className="touch-button primary save-connect" disabled={testingConnection} onClick={testSignalR}>{testingConnection ? '연결 중…' : '상태 스트림 연결 테스트'} <span>→</span></button>
            <div className="server-footnote"><span>i</span><p>FE와 같은 robot-state 허브에 연결해 StreamStateResponse 수신을 확인합니다.</p></div>
            <div className="api-notice"><span>최근 수신 데이터</span><b>{streamMessage}</b></div>
          </aside>
        </section>}
      </main>

      <footer className="app-footer"><span><b>PLAiF</b> PANEL OPERATOR</span><span>작업 앱 <i /> {tabs.findIndex((t) => t.id === tab) + 1} / 4</span><span>작업자 모드 <i /></span></footer>

      {showKeyboard && (inputTarget !== null || isServerConnected) && <div className="keyboard-overlay" onClick={() => { setShowKeyboard(false); setInputTarget(null) }}><div className="floating-keyboard" onClick={(e) => e.stopPropagation()}><div className="keyboard-title"><span>{inputTarget === 'ip' ? '서버 IP 주소 입력' : inputTarget === 'port' ? '서버 포트 입력' : '숫자 값 입력'}</span><button onClick={() => { setShowKeyboard(false); setInputTarget(null) }}>×</button></div><div className="keyboard-grid">{(inputTarget === 'ip' ? ['1','2','3','4','5','6','7','8','9','.','0','⌫'] : ['7','8','9','4','5','6','1','2','3','-','0','⌫']).map((key) => <button key={key} onClick={() => keypad(key)}>{key}</button>)}</div><button className="touch-button primary keyboard-done" onClick={() => { if (inputTarget === null) { updateParam(keyboardParam, keyboardValue) }; setInputTarget(null); setShowKeyboard(false) }}>입력 완료</button></div></div>}
    </MainLayout>
  )
}

function Metric({ label, value, unit, icon, alert = false }: { label: string; value: string; unit: string; icon: string; alert?: boolean }) {
  return <div className={`metric-card ${alert ? 'alert' : ''}`}><span className="metric-icon">{icon}</span><small>{label}</small><div><strong>{value}</strong><span>{unit}</span></div><i className="metric-line" /></div>
}

function ConnectionGate({ connected, children }: { connected: boolean; children: ReactNode }) {
  return (
    <div className={`connection-gate ${connected ? 'is-connected' : 'is-dimmed'}`} aria-disabled={!connected} inert={!connected}>
      {children}
    </div>
  )
}

function formatDate(offset: number) {
  const date = new Date()
  date.setDate(date.getDate() - offset)
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`
}
