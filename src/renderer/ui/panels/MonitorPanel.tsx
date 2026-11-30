import { useState } from 'react'
import { ConnectionGate } from './ConnectionGate'
import { PanelGrid } from '../layout/PanelGrid'

type MonitorPanelProps = {
  connected: boolean
  favorites: string[]
  selectedRecipe: string
  onSelectRecipe: (recipe: string) => void
}

export function MonitorPanel({ connected, favorites, selectedRecipe, onSelectRecipe }: MonitorPanelProps) {
  const [mode, setMode] = useState<'운전준비' | '수동제어'>('운전준비')

  return (
    <ConnectionGate connected={connected}>
      <PanelGrid panel="monitor" blocks={{
        'monitor-controls': <div className="column-stack">
          <section className="panel mode-panel">
            <div className="section-heading"><div><h1>제어 모드</h1></div></div>
            <div className="mode-switch">
              {(['운전준비', '수동제어'] as const).map((item) => <button key={item} disabled className={`touch-button mode-button ${mode === item ? 'selected' : ''}`} onClick={() => setMode(item)}>{item}<small>{item === '운전준비' ? '상위 PLC 자동 실행' : '패널 앱 수동 실행'}</small></button>)}
            </div>
          </section>
          <section className="panel favorites-panel">
            <div className="section-heading"><div><h2>즐겨찾기 레시피</h2></div><span className="counter-badge">{favorites.length} / 4</span></div>
            {favorites.length ? <div className="recipe-grid compact">{favorites.map((recipe) => <button key={recipe} disabled className={`touch-button recipe-button ${selectedRecipe === recipe ? 'selected' : ''}`} onClick={() => onSelectRecipe(recipe)}>{recipe}</button>)}</div> : <div className="empty-note">즐겨찾기 레시피가 없습니다.<br />설정에서 자주 쓰는 레시피를 등록해 주세요.</div>}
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
        </div>,
        'monitor-production': <div className="column-stack right-column">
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
        </div>,
      }} />
    </ConnectionGate>
  )
}

function Metric({ label, value, unit, icon, alert = false }: { label: string; value: string; unit: string; icon: string; alert?: boolean }) {
  return <div className={`metric-card ${alert ? 'alert' : ''}`}><span className="metric-icon">{icon}</span><small>{label}</small><div><strong>{value}</strong><span>{unit}</span></div><i className="metric-line" /></div>
}
