import type { Recipe } from '../connection/panelApi'
import type { RecipeRunDisplay, ServerConnectionSnapshot } from '../serverConnectionStore'
import { PanelCard, PanelSection } from '../components/PanelSection'
import { TouchButton } from '../components/TouchButton'
import { PanelGrid } from '../layout/PanelGrid'

const runLabels: Record<RecipeRunDisplay, string> = {
  running: '실행 중',
  paused: '일시정지',
  streamPaused: '스트림 일시정지',
  breakpointPaused: '중단점 일시정지',
  stopRequested: '정지 처리 중',
  stopFailed: '정지 실패',
  restarting: '다시 시작 중',
  finishing: '종료 처리 중',
  completed: '완료',
  stopped: '정지됨',
  failed: '실행 실패',
}

type MonitorPanelProps = {
  connection: ServerConnectionSnapshot
  favorites: Recipe[]
  selectedRecipe: Recipe | null
  onSelectRecipe: (recipeId: string) => void
}

export function MonitorPanel({ connection, favorites, selectedRecipe, onSelectRecipe }: MonitorPanelProps) {
  const selectedId = selectedRecipe?.recipeId
  const run = selectedId ? connection.runs?.get(selectedId) : undefined
  const modeLabel = connection.mode === 'manual' ? '수동제어' : '운전준비'
  const proxyReady = connection.proxy === 'connected'
  const online = connection.state === 'connected'
  const executionMessage = online
    ? connection.runtimeError ?? (connection.hubState === 'connected' ? '실행 상태를 실시간으로 표시합니다.' : connection.hubMessage)
    : connection.message
  const runLabel = !connection.runs ? '확인 대기' : !selectedRecipe ? '레시피 미선택' : run ? runLabels[run] ?? '상태 확인 필요' : '대기'

  return (
    <PanelGrid panel="monitor" blocks={{
      'monitor-controls': <div className="column-stack">
        <PanelSection className="mode-panel" title="제어 모드" titleLevel={1}>
          <div className="mode-switch">
            {(['운전준비', '수동제어'] as const).map((item) => (
              <TouchButton key={item} disabled className="mode-button" selected={connection.mode !== null && modeLabel === item}>
                {item}<small>{item === '운전준비' ? '상위 PLC 자동 실행' : '패널 앱 수동 실행'}</small>
              </TouchButton>
            ))}
          </div>
        </PanelSection>
        <PanelSection className="favorites-panel" title="즐겨찾기 레시피" detail={<span className="counter-badge">{favorites.length} / 4</span>}>
          {favorites.length ? <div className="recipe-grid compact">
            {favorites.map(({ recipeId, name }) => (
              <TouchButton key={recipeId} disabled={!online} className="recipe-button" selected={selectedId === recipeId}
                onClick={() => onSelectRecipe(recipeId)}>{name}</TouchButton>
            ))}
          </div> : <div className="empty-note">{online ? '설정에서 자주 쓰는 레시피를 등록해 주세요.' : '서버 연결 후 즐겨찾기를 확인할 수 있습니다.'}</div>}
        </PanelSection>
        <PanelSection className="execution-panel" title="실행 제어" detail={<span className="run-state" role="status"><i />{runLabel}</span>}>
          <div className="run-actions">
            <TouchButton variant="primary" disabled>실행<span>RUN</span></TouchButton>
            <TouchButton disabled>일시정지</TouchButton>
            <TouchButton disabled>재개</TouchButton>
            <TouchButton variant="danger-outline" disabled>정지</TouchButton>
          </div>
          <p className="helper-text">{executionMessage}</p>
        </PanelSection>
      </div>,
      'monitor-production': <div className="column-stack right-column">
        <PanelSection className="summary-panel" title="생산 모니터">
          <div className="selected-recipe-strip"><span>선택 레시피</span><strong>{selectedRecipe?.name ?? '—'}</strong></div>
          <div className="metric-grid">
            <Metric label="오늘 생산량" unit="개" icon="↗" />
            <Metric label="오늘 에러 발생량" unit="건" icon="!" alert />
            <Metric label="최근 사이클 타임" unit="초" icon="◷" />
          </div>
          <div className="data-placeholder"><div><b>생산 통계 준비 중</b><small>집계 API 확인 후 데이터를 표시합니다.</small></div></div>
        </PanelSection>
        <PanelSection className="manual-panel" title="수동 조작"
          description="수동제어 모드 · 레시피 대기 상태에서만 사용할 수 있습니다."
          detail={<span className="lock-badge">{proxyReady ? '로봇 프록시 연결됨' : '로봇 프록시 연결 확인 필요'}</span>}>
          <div className="guided-control">
            <div><b>핸드가이디드</b><span>전체 관절 수동 이동 허용</span></div>
            <TouchButton disabled>핸드가이디드 켜기 <span className="arrow">→</span></TouchButton>
          </div>
          <div className="magnet-grid">{['왼팔 자력', '오른팔 자력'].map((arm) => (
            <PanelCard className="magnet-card" key={arm}><b>{arm}</b><div><TouchButton disabled>켜기</TouchButton><TouchButton disabled>끄기</TouchButton></div></PanelCard>
          ))}</div>
        </PanelSection>
      </div>,
    }} />
  )
}

function Metric({ label, unit, icon, alert = false }: { label: string; unit: string; icon: string; alert?: boolean }) {
  return <PanelCard className={`metric-card ${alert ? 'alert' : ''}`}><span className="metric-icon">{icon}</span><small>{label}</small><div><strong>—</strong><span>{unit}</span></div><i className="metric-line" /></PanelCard>
}
