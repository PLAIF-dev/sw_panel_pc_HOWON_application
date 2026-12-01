import { PanelCard, PanelSection } from '../../../../components/PanelSection'
import { MonitorCardBody } from '../../MonitorCardBody'

const metrics = [
  { label: '오늘 생산량', unit: '개', icon: '↗' },
  { label: '오늘 에러 발생량', unit: '건', icon: '!', alert: true },
  { label: '최근 사이클 타임', unit: '초', icon: '◷' },
]

export function ProductionSummaryCard({ recipeName }: { recipeName?: string }) {
  return (
    <PanelSection className="summary-panel" title="생산 모니터">
      <div className="selected-recipe-strip"><span>선택 레시피</span><strong>{recipeName ?? '미선택'}</strong></div>
      <MonitorCardBody overlay={{ title: '생산 통계 집계 연동 대기 중', reason: '집계 데이터가 들어오면 표시합니다.' }}>
        <div className="metric-grid">
          {metrics.map(({ label, unit, icon, alert }) => (
            <PanelCard key={label} className={`metric-card${alert ? ' alert' : ''}`}>
              <span className="metric-icon" aria-hidden="true">{icon}</span>
              <small>{label}</small>
              <div><strong>—</strong><span>{unit}</span></div>
              <i className="metric-line" />
            </PanelCard>
          ))}
        </div>
      </MonitorCardBody>
    </PanelSection>
  )
}
