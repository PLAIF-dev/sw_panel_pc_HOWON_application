import type { ServerConnectionState } from '../serverConnectionStore'
import { PanelGrid } from '../layout/PanelGrid'
import { ConnectionGate } from './ConnectionGate'

type SettingsPanelProps = {
  connected: boolean
  favorites: string[]
  recipes: string[]
  connectionState: ServerConnectionState
  connectionMessage: string
  streamMessage: string
  ip: string
  port: string
  testingConnection: boolean
  onUpdateFavorites: (favorites: string[]) => void
  onOpenKeyboard: (target: 'ip' | 'port') => void
  onSaveServer: () => void
  onTestConnection: () => void
}

export function SettingsPanel(props: SettingsPanelProps) {
  const { connected, favorites, recipes, connectionState, connectionMessage, streamMessage, ip, port, testingConnection, onUpdateFavorites, onOpenKeyboard, onSaveServer, onTestConnection } = props

  return (
    <PanelGrid panel="settings" blocks={{
      'favorite-settings': <ConnectionGate connected={connected}><section className="panel favorites-settings">
        <div className="section-heading"><div><h1>즐겨찾기 레시피</h1></div><span className="counter-badge">{favorites.length} / 4</span></div>
        <p className="panel-description">모니터 화면에 표시할 레시피를 최대 4개까지 등록할 수 있습니다.</p>
        <div className="favorite-slots">{Array.from({ length: 4 }, (_, index) => favorites[index] ? <div className="favorite-slot filled" key={favorites[index]}><b>{favorites[index]}</b><button className="remove-button" onClick={() => onUpdateFavorites(favorites.filter((recipe) => recipe !== favorites[index]))}>빼기</button><span className="slot-number">0{index + 1}</span></div> : <div className="favorite-slot empty" key={`empty-${index}`}><span>비어 있음</span><span className="slot-number">0{index + 1}</span></div>)}</div>
        <div className="section-subhead"><div><h2>등록된 레시피</h2><span>눌러서 즐겨찾기에 추가</span></div><small>{favorites.length < 4 ? `${4 - favorites.length}개 더 등록 가능` : '최대 등록 수에 도달했습니다'}</small></div>
        <div className="recipe-grid all-recipes">{recipes.map((recipe) => <button key={recipe} disabled={favorites.includes(recipe) || favorites.length >= 4} className={`touch-button recipe-button ${favorites.includes(recipe) ? 'in-favorites' : ''}`} onClick={() => onUpdateFavorites([...favorites, recipe])}>{recipe}<span>{favorites.includes(recipe) ? '등록됨' : '＋'}</span></button>)}</div>
      </section></ConnectionGate>,
      'server-settings': <aside className="panel server-settings">
        <div className="section-heading"><div><h2>서버 연결</h2></div><span className="connection-icon">⌁</span></div>
        <div className="server-status-card"><i className="status-dot" /><div><b>{connectionState === 'connected' ? '연결됨' : connectionState === 'connecting' ? '연결 중' : '연결되지 않음'}</b><small>{connectionMessage}</small></div></div>
        <label className="input-label" htmlFor="server-ip">서버 IP 주소</label><button id="server-ip" className="server-input" onClick={() => onOpenKeyboard('ip')}>{ip || '예: 192.168.0.10'}<span>⌨</span></button>
        <label className="input-label" htmlFor="server-port">포트</label><button id="server-port" className="server-input" onClick={() => onOpenKeyboard('port')}>{port || '예: 8080'}<span>⌨</span></button>
        <button className="touch-button save-connect" onClick={onSaveServer}>주소 저장</button>
        <button className="touch-button primary save-connect" disabled={testingConnection} onClick={onTestConnection}>{testingConnection ? '연결 중…' : '상태 스트림 연결 테스트'} <span>→</span></button>
        <div className="server-footnote"><span>i</span><p>FE와 같은 robot-state 허브에 연결해 StreamStateResponse 수신을 확인합니다.</p></div>
        <div className="api-notice"><span>최근 수신 데이터</span><b>{streamMessage}</b></div>
      </aside>,
    }} />
  )
}
